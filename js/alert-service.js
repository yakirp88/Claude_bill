/**
 * alert-service.js
 * Polls the Pikud HaOref (Israel Home Front Command) API for active alerts.
 *
 * Endpoints used:
 *   Active alerts : https://www.oref.org.il/WarningMessages/alert/alerts.json
 *   History       : https://alerts-history.oref.org.il/Shared/Ajax/GetAlarmsHistory.aspx
 *
 * The active-alerts endpoint returns either:
 *   • An empty body / empty JSON when there are no active alerts.
 *   • A JSON object:
 *     {
 *       "id":    "133413399870000000",
 *       "cat":   "1",
 *       "title": "ירי רקטות וטילים",
 *       "data":  ["תל אביב - דרום", "רמת גן"],
 *       "desc":  "היכנסו למרחב מוגן מיד"
 *     }
 */

(function (global) {
  'use strict';

  /* ────────────────────────────────────────────────────────────
     Configuration
  ──────────────────────────────────────────────────────────── */
  var CONFIG = {
    // Primary: direct Pikud HaOref endpoint (may require CORS proxy on TV)
    DIRECT_URL: 'https://www.oref.org.il/WarningMessages/alert/alerts.json',

    // Fallback proxy – set to your own proxy server if needed
    // e.g. 'http://192.168.1.100:3456/api/alerts'
    PROXY_URL: null,

    POLL_INTERVAL_MS: 3000,      // poll every 3 seconds
    ERROR_RETRY_MS:   8000,      // back-off on error
    REQUEST_TIMEOUT_MS: 5000,

    HEADERS: {
      'Referer':          'https://www.oref.org.il/',
      'X-Requested-With': 'XMLHttpRequest',
      'Accept':           'application/json'
    }
  };

  /* ────────────────────────────────────────────────────────────
     Category → countdown seconds mapping
  ──────────────────────────────────────────────────────────── */
  var CATEGORY_COUNTDOWN = {
    '1':  90,   // ירי רקטות וטילים
    '2':  30,   // חדירת כלי טיס עוין
    '3':  30,   // חדירת מחבלים
    '4':  60,   // רעידת אדמה
    '5':   0,   // חשש לצונאמי
    '6':  60,   // חומרים מסוכנים
    '7':  10,   // טיל בליסטי
    '8':  30,   // תרגיל (drill)
    '13': 30,   // אירוע חומ"ס
    '101': 0    // אזהרה
  };

  /* ────────────────────────────────────────────────────────────
     Internal state
  ──────────────────────────────────────────────────────────── */
  var _pollTimer    = null;
  var _lastAlertId  = null;
  var _listeners    = { alert: [], clear: [], error: [], status: [] };

  /* ────────────────────────────────────────────────────────────
     Event emitter helpers
  ──────────────────────────────────────────────────────────── */
  function on(event, cb) {
    if (_listeners[event]) _listeners[event].push(cb);
  }

  function emit(event, data) {
    (_listeners[event] || []).forEach(function (cb) {
      try { cb(data); } catch (e) { console.error('[AlertService] listener error', e); }
    });
  }

  /* ────────────────────────────────────────────────────────────
     HTTP fetch with timeout
  ──────────────────────────────────────────────────────────── */
  function fetchWithTimeout(url, options, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error('Request timed out'));
      }, timeoutMs);

      fetch(url, options)
        .then(function (res) { clearTimeout(timer); resolve(res); })
        .catch(function (err) { clearTimeout(timer); reject(err); });
    });
  }

  /* ────────────────────────────────────────────────────────────
     Poll logic
  ──────────────────────────────────────────────────────────── */
  function poll() {
    var url = CONFIG.PROXY_URL || CONFIG.DIRECT_URL;

    fetchWithTimeout(url, {
      method: 'GET',
      headers: CONFIG.HEADERS,
      cache: 'no-store'
    }, CONFIG.REQUEST_TIMEOUT_MS)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) {
        emit('status', 'ok');
        parseAndDispatch(text);
        scheduleNext(CONFIG.POLL_INTERVAL_MS);
      })
      .catch(function (err) {
        console.error('[AlertService] fetch error:', err.message);
        emit('error', err.message);
        emit('status', 'error');
        scheduleNext(CONFIG.ERROR_RETRY_MS);
      });
  }

  function scheduleNext(delay) {
    clearTimeout(_pollTimer);
    _pollTimer = setTimeout(poll, delay);
  }

  /* ────────────────────────────────────────────────────────────
     Parse response and fire events
  ──────────────────────────────────────────────────────────── */
  function parseAndDispatch(text) {
    // Empty response = no active alert
    if (!text || text.trim() === '' || text.trim() === '{}' || text.trim() === '[]') {
      if (_lastAlertId !== null) {
        _lastAlertId = null;
        emit('clear', null);
      }
      return;
    }

    var alert;
    try {
      alert = JSON.parse(text);
    } catch (e) {
      console.warn('[AlertService] JSON parse error, ignoring:', text);
      return;
    }

    // Normalise: sometimes wrapped in array
    if (Array.isArray(alert)) {
      if (alert.length === 0) {
        if (_lastAlertId !== null) { _lastAlertId = null; emit('clear', null); }
        return;
      }
      alert = alert[0];
    }

    // No data field or empty = clear
    if (!alert || !alert.data || alert.data.length === 0) {
      if (_lastAlertId !== null) { _lastAlertId = null; emit('clear', null); }
      return;
    }

    // Same alert still active – don't re-fire unless id changes
    var alertId = alert.id || JSON.stringify(alert.data);
    if (alertId === _lastAlertId) return;

    _lastAlertId = alertId;

    var normalised = {
      id:          alert.id   || String(Date.now()),
      category:    alert.cat  || '1',
      title:       alert.title || 'אזעקה',
      areas:       alert.data  || [],
      instruction: alert.desc  || 'היכנסו למרחב מוגן מיד',
      countdown:   CATEGORY_COUNTDOWN[alert.cat] || 90,
      timestamp:   new Date()
    };

    emit('alert', normalised);
  }

  /* ────────────────────────────────────────────────────────────
     Public API
  ──────────────────────────────────────────────────────────── */
  var AlertService = {
    on: on,

    start: function (proxyUrl) {
      if (proxyUrl) CONFIG.PROXY_URL = proxyUrl;
      console.log('[AlertService] Starting polling every', CONFIG.POLL_INTERVAL_MS, 'ms');
      poll();
    },

    stop: function () {
      clearTimeout(_pollTimer);
      console.log('[AlertService] Stopped');
    },

    setProxyUrl: function (url) {
      CONFIG.PROXY_URL = url;
    },

    // Simulate an alert for testing (call from browser console)
    _testAlert: function (areas) {
      parseAndDispatch(JSON.stringify({
        id:    'TEST-' + Date.now(),
        cat:   '1',
        title: 'ירי רקטות וטילים (בדיקה)',
        data:  areas || ['תל אביב', 'רמת גן', 'גבעתיים'],
        desc:  'היכנסו למרחב מוגן מיד'
      }));
    },

    _testClear: function () {
      _lastAlertId = 'dummy'; // force clear event
      parseAndDispatch('');
    }
  };

  global.AlertService = AlertService;
})(window);
