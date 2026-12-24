const ApiClient = (function () {
  let cachedFingerprint = null;
  let onUnauthorizedHandler = null;

  function setUnauthorizedHandler(fn) {
    onUnauthorizedHandler = fn;
  }

  function getToken() {
    return sessionStorage.getItem(APP_CONFIG.SESSION_TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) {
      sessionStorage.setItem(APP_CONFIG.SESSION_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(APP_CONFIG.SESSION_TOKEN_KEY);
    }
  }

  async function request(action, payload) {
    const hasProgress = typeof TopProgress !== 'undefined';
    if (hasProgress) TopProgress.start(action);

    try {
      if (!cachedFingerprint) {
        cachedFingerprint = await Utils.getBrowserFingerprint();
      }

      const requestBody = {
        action: action,
        token: getToken(),
        fingerprint: cachedFingerprint,
        payload: payload || {}
      };

      const response = await fetch(APP_CONFIG.GAS_API_URL, {
        method: 'POST',
        headers: {
          // Dùng text/plain để không kích hoạt CORS OPTIONS preflight trên Google Apps Script
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error('Không thể kết nối máy chủ (' + response.status + ').');
      }

      const result = await response.json();

      // Nếu token bị thu hồi, hết hạn hoặc sai fingerprint trên thiết bị khác
      if (!result.ok && (result.code === 'UNAUTHORIZED' || result.code === 'SESSION_EXPIRED')) {
        setToken('');
        if (typeof onUnauthorizedHandler === 'function' && action !== 'login') {
          onUnauthorizedHandler(result.message || 'Phiên đăng nhập đã hết hạn.');
        }
      }

      return result;
    } finally {
      if (hasProgress) TopProgress.done();
    }
  }

  return {
    request: request,
    getToken: getToken,
    setToken: setToken,
    setUnauthorizedHandler: setUnauthorizedHandler
  };
})();