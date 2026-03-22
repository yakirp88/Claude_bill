/**
 * app.js
 * Main application controller.
 * Wires AlertService events to the DOM overlay.
 */

(function () {
  'use strict';

  /* ── DOM references ── */
  var overlay        = document.getElementById('alert-overlay');
  var alertTitle     = document.getElementById('alert-title');
  var alertInstruct  = document.getElementById('alert-instruction');
  var areasList      = document.getElementById('areas-list');
  var countdownEl    = document.getElementById('countdown');
  var countdownWrap  = document.getElementById('countdown-wrap');
  var statusDot      = document.getElementById('status-dot');

  /* ── Countdown state ── */
  var countdownTimer = null;
  var countdownValue = 0;

  /* ────────────────────────────────────────────────────────────
     Show alert overlay
  ──────────────────────────────────────────────────────────── */
  function showAlert(alert) {
    // Update text
    alertTitle.textContent    = alert.title;
    alertInstruct.textContent = alert.instruction;

    // Build areas marquee (duplicate for seamless scroll)
    var chips = alert.areas.map(function (a) {
      return '<span class="area-chip">' + escapeHtml(a) + '</span>';
    }).join('');
    areasList.innerHTML = chips + chips; // doubled for marquee loop

    // Countdown
    if (alert.countdown > 0) {
      countdownWrap.style.display = 'flex';
      startCountdown(alert.countdown);
    } else {
      countdownWrap.style.display = 'none';
    }

    // Show overlay with animation
    overlay.classList.remove('hidden', 'leaving');
    overlay.classList.add('entering');
    setTimeout(function () { overlay.classList.remove('entering'); }, 400);

    // Sound + webOS keep-alive
    WebOSBridge.playAlertSound();
    WebOSBridge.setAlwaysOnTop();
    WebOSBridge.keepAlive();

    console.log('[App] Alert shown:', alert.title, alert.areas);
  }

  /* ────────────────────────────────────────────────────────────
     Hide alert overlay
  ──────────────────────────────────────────────────────────── */
  function hideAlert() {
    stopCountdown();
    overlay.classList.remove('entering');
    overlay.classList.add('leaving');
    setTimeout(function () {
      overlay.classList.add('hidden');
      overlay.classList.remove('leaving');
    }, 500);
    console.log('[App] Alert cleared');
  }

  /* ────────────────────────────────────────────────────────────
     Countdown
  ──────────────────────────────────────────────────────────── */
  function startCountdown(seconds) {
    stopCountdown();
    countdownValue = seconds;
    updateCountdownDisplay();

    countdownTimer = setInterval(function () {
      countdownValue--;
      updateCountdownDisplay();
      if (countdownValue <= 0) stopCountdown();
    }, 1000);
  }

  function stopCountdown() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
  }

  function updateCountdownDisplay() {
    countdownEl.textContent = Math.max(0, countdownValue);
    // Turn red when under 15 seconds
    if (countdownValue <= 15) {
      countdownEl.style.color = '#ff4444';
      countdownEl.style.animation = 'errorBlink 0.4s ease-in-out infinite alternate';
    } else {
      countdownEl.style.color = '#ffffff';
      countdownEl.style.animation = '';
    }
  }

  /* ────────────────────────────────────────────────────────────
     Status dot
  ──────────────────────────────────────────────────────────── */
  function setStatus(state) {
    statusDot.className = 'status-dot status-' + state;
  }

  /* ────────────────────────────────────────────────────────────
     Utility
  ──────────────────────────────────────────────────────────── */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ────────────────────────────────────────────────────────────
     Wire events
  ──────────────────────────────────────────────────────────── */
  AlertService.on('alert',  showAlert);
  AlertService.on('clear',  hideAlert);
  AlertService.on('status', function (s) { setStatus(s === 'ok' ? 'ok' : 'error'); });
  AlertService.on('error',  function (msg) {
    setStatus('error');
    console.error('[App] Service error:', msg);
  });

  /* ────────────────────────────────────────────────────────────
     Boot
  ──────────────────────────────────────────────────────────── */
  function init() {
    console.log('[App] Pikud HaOref Overlay starting…');

    // Indicate connecting state
    setStatus('connecting');

    // Set overlay window properties on webOS
    WebOSBridge.setAlwaysOnTop();
    WebOSBridge.keepAlive();

    // Determine proxy URL from URL params (useful for dev/testing)
    // e.g.  index.html?proxy=http://192.168.1.100:3456/api/alerts
    var params = new URLSearchParams(window.location.search);
    var proxyParam = params.get('proxy');

    AlertService.start(proxyParam || null);

    console.log('[App] Ready. Use AlertService._testAlert() to test.');
  }

  // Wait for DOM + webOS SDK ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
