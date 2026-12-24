const IdleWatcher = (function () {
  let timeoutSeconds = APP_CONFIG.IDLE_TIMEOUT_SECONDS;
  let lastActivityTimestamp = Date.now();
  let intervalId = null;
  let onTimeoutCallback = null;

  const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];

  function recordActivity() {
    lastActivityTimestamp = Date.now();
  }

  function formatMMSS(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function start(customTimeoutSec, onTimeout) {
    stop();
    timeoutSeconds = customTimeoutSec || APP_CONFIG.IDLE_TIMEOUT_SECONDS;
    onTimeoutCallback = onTimeout;
    lastActivityTimestamp = Date.now();

    ACTIVITY_EVENTS.forEach(function (evt) {
      window.addEventListener(evt, recordActivity, { passive: true });
    });

    const countdownEl = document.getElementById('idle-countdown');

    intervalId = window.setInterval(function () {
      const elapsedSec = Math.floor((Date.now() - lastActivityTimestamp) / 1000);
      const remainingSec = Math.max(0, timeoutSeconds - elapsedSec);

      if (countdownEl) {
        countdownEl.textContent = formatMMSS(remainingSec);
      }

      if (remainingSec <= 0) {
        stop();
        if (typeof onTimeoutCallback === 'function') {
          onTimeoutCallback();
        }
      }
    }, 1000);
  }

  function stop() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    ACTIVITY_EVENTS.forEach(function (evt) {
      window.removeEventListener(evt, recordActivity);
    });
  }

  return {
    start: start,
    stop: stop,
    reset: recordActivity
  };
})();