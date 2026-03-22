/**
 * webos-bridge.js
 * Thin wrapper around webOS Luna services and window APIs.
 * Falls back gracefully when running outside a real webOS device
 * (e.g., during development in a browser).
 */

(function (global) {
  'use strict';

  var WebOSBridge = {};

  /* ── Detect environment ── */
  var isWebOS = !!(
    global.PalmSystem ||
    global.webOSSystem ||
    global.webOS ||
    (typeof navigator !== 'undefined' && /Web0S|webOS/i.test(navigator.userAgent))
  );

  WebOSBridge.isWebOS = isWebOS;

  /* ── Luna service call helper ── */
  WebOSBridge.lunaCall = function (uri, params, onSuccess, onFailure) {
    if (!isWebOS) {
      console.warn('[WebOSBridge] Luna call skipped (not on webOS):', uri);
      return;
    }

    var webOSLib = global.webOS || global.PalmSystem;

    if (global.webOS && global.webOS.service) {
      // webOS 3.x+ SDK style
      global.webOS.service.request(uri, {
        method: params._method || '',
        parameters: params,
        onSuccess: onSuccess || function () {},
        onFailure: onFailure || function (e) { console.error('[Luna] failure', uri, e); }
      });
    } else if (global.PalmSystem) {
      // Legacy Palm/webOS 1-2 style
      try {
        var req = new global.PalmServiceBridge();
        req.onservicecallback = function (msg) {
          try {
            var res = JSON.parse(msg);
            if (res.returnValue === false) {
              (onFailure || function () {})(res);
            } else {
              (onSuccess || function () {})(res);
            }
          } catch (err) {
            console.error('[Luna] parse error', err);
          }
        };
        req.call(uri, JSON.stringify(params));
      } catch (e) {
        console.error('[Luna] PalmServiceBridge error', e);
      }
    }
  };

  /* ── Set this window as always-on-top overlay ── */
  WebOSBridge.setAlwaysOnTop = function () {
    if (!isWebOS) return;

    // webOS 4.x / 5.x (newer LG TVs)
    if (global.webOSSystem && global.webOSSystem.setWindowProperty) {
      try {
        global.webOSSystem.setWindowProperty('_WEBOS_WINDOW_TYPE', 'OVERLAY');
        global.webOSSystem.setWindowProperty('displayAffinity', '0');
      } catch (e) { console.warn('[WebOSBridge] setWindowProperty error', e); }
    }

    // Legacy PalmSystem
    if (global.PalmSystem && global.PalmSystem.setWindowProperty) {
      try {
        global.PalmSystem.setWindowProperty('setKeepAlive', 'true');
      } catch (e) { console.warn('[WebOSBridge] PalmSystem.setWindowProperty error', e); }
    }

    // Request system overlay permission via Luna
    WebOSBridge.lunaCall(
      'luna://com.webos.service.applicationmanager/getForegroundAppInfo',
      { subscribe: false },
      null,
      null
    );
  };

  /* ── Keep the app alive (prevent system from suspending it) ── */
  WebOSBridge.keepAlive = function () {
    if (!isWebOS) return;
    WebOSBridge.lunaCall(
      'luna://com.webos.service.applicationmanager/registerApp',
      {},
      function () { console.log('[WebOSBridge] App registered as keep-alive'); },
      null
    );
  };

  /* ── Play system alert sound ── */
  WebOSBridge.playAlertSound = function () {
    // Try Web Audio API beep first (works everywhere)
    try {
      var ctx = new (global.AudioContext || global.webkitAudioContext)();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.0);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1.0);
    } catch (e) {
      console.warn('[WebOSBridge] AudioContext error', e);
    }
  };

  /* ── Vibrate / physical feedback (future use) ── */
  WebOSBridge.notify = function (title, body) {
    if (global.Notification && Notification.permission === 'granted') {
      new Notification(title, { body: body });
    }
  };

  global.WebOSBridge = WebOSBridge;
})(window);
