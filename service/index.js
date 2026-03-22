/**
 * service/index.js
 * webOS background service (JS Service).
 *
 * This service runs in the background on the TV and polls for alerts
 * independently of the foreground app. When an alert fires it:
 *   1. Sends a Luna signal that wakes the overlay app.
 *   2. (Optional) Can launch the overlay app if it was closed.
 *
 * To use this service, the TV must be developer-unlocked.
 * Deploy with: ares-install / ares-launch (LG webOS SDK tools)
 */

'use strict';

var Service = require('webos-service');
var https   = require('https');

var service = new Service('com.pikudhaoref.alertoverlay.service');

/* ── Config ── */
var OREF_URL      = 'https://www.oref.org.il/WarningMessages/alert/alerts.json';
var POLL_INTERVAL = 3000;   // ms
var lastAlertId   = null;

/* ── Poll Oref ── */
function fetchAlerts(cb) {
  var options = {
    hostname: 'www.oref.org.il',
    path:     '/WarningMessages/alert/alerts.json',
    method:   'GET',
    headers: {
      'Referer':          'https://www.oref.org.il/',
      'X-Requested-With': 'XMLHttpRequest',
      'Accept':           'application/json'
    }
  };

  var req = https.get(options, function (res) {
    var body = '';
    res.on('data', function (c) { body += c; });
    res.on('end', function () { cb(null, body); });
  });

  req.on('error', function (e) { cb(e); });
  req.setTimeout(5000, function () { req.destroy(); cb(new Error('timeout')); });
}

function handleBody(body) {
  if (!body || body.trim() === '' || body.trim() === '{}') {
    if (lastAlertId !== null) {
      lastAlertId = null;
      broadcastClear();
    }
    return;
  }

  var alert;
  try { alert = JSON.parse(body); } catch (e) { return; }
  if (Array.isArray(alert)) alert = alert[0];
  if (!alert || !alert.data || !alert.data.length) {
    if (lastAlertId !== null) { lastAlertId = null; broadcastClear(); }
    return;
  }

  var id = alert.id || JSON.stringify(alert.data);
  if (id === lastAlertId) return;
  lastAlertId = id;
  broadcastAlert(alert);
}

/* ── Luna broadcasts ── */
function broadcastAlert(alert) {
  service.activityManager.create('alert-poller', function () {});
  service.call(
    'luna://com.webos.notification/createAlert',
    {
      message:   alert.title + ': ' + (alert.data || []).join(', '),
      buttons:   [{ label: 'סגור', onclick: 'com.pikudhaoref.alertoverlay.close' }],
      type:      'confirm',
      isSysReq:  true
    },
    function (m) { console.log('[Service] createAlert result:', JSON.stringify(m.payload)); }
  );

  // Wake / bring overlay app to front
  service.call(
    'luna://com.webos.service.applicationmanager/launch',
    { id: 'com.pikudhaoref.alertoverlay', params: { alert: alert } },
    function (m) { console.log('[Service] launch result:', JSON.stringify(m.payload)); }
  );
}

function broadcastClear() {
  service.call(
    'luna://com.webos.service.applicationmanager/launch',
    { id: 'com.pikudhaoref.alertoverlay', params: { clear: true } },
    function () {}
  );
}

/* ── Polling loop ── */
function poll() {
  fetchAlerts(function (err, body) {
    if (err) {
      console.error('[Service] fetch error:', err.message);
    } else {
      handleBody(body);
    }
    setTimeout(poll, POLL_INTERVAL);
  });
}

/* ── Exposed Luna methods ── */
service.register('start', function (message) {
  console.log('[Service] start called');
  poll();
  message.respond({ returnValue: true, status: 'polling started' });
});

service.register('stop', function (message) {
  console.log('[Service] stop called');
  message.respond({ returnValue: true, status: 'stopped' });
});

service.register('status', function (message) {
  message.respond({ returnValue: true, lastAlertId: lastAlertId });
});

/* ── Auto-start polling ── */
poll();
console.log('[Service] Pikud HaOref background service started');
