const Utils = (function () {
  function escapeHTML(input) {
    if (input === null || input === undefined) return '';
    return String(input)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(url) {
    if (!url) return '';
    const trimmed = String(url).trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return escapeHTML(trimmed);
    }
    return '';
  }

  /**
   * Chuẩn hoá chuỗi tiếng Việt không dấu để tìm kiếm
   */
  function removeVietnameseTones(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  /**
   * Chuyển dd/MM/yyyy -> yyyy-MM-dd (cho <input type="date">)
   */
  function ddmmyyyyToIso(str) {
    const s = String(str || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const match = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match) return '';
    return match[3] + '-' + match[2].padStart(2, '0') + '-' + match[1].padStart(2, '0');
  }

  /**
   * Chuyển yyyy-MM-dd -> dd/MM/yyyy
   */
  function isoToDdmmyyyy(iso) {
    const s = String(iso || '').trim();
    const match = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return s;
    return match[3] + '/' + match[2] + '/' + match[1];
  }

  async function getBrowserFingerprint() {
    const rawTraits = [
      navigator.userAgent || '',
      navigator.language || '',
      navigator.platform || '',
      screen.colorDepth || '',
      screen.width + 'x' + screen.height,
      Intl.DateTimeFormat().resolvedOptions().timeZone || '',
      navigator.hardwareConcurrency || ''
    ].join('||');

    if (window.crypto && window.crypto.subtle) {
      const msgBuffer = new TextEncoder().encode(rawTraits);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }

    let hash = 0;
    for (let i = 0; i < rawTraits.length; i++) {
      hash = ((hash << 5) - hash) + rawTraits.charCodeAt(i);
      hash |= 0;
    }
    return 'fp_fallback_' + Math.abs(hash) + '_' + rawTraits.length;
  }

  function showModal(title, message) {
    const backdrop = document.getElementById('modal-backdrop');
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').textContent = message;
    backdrop.classList.remove('hidden');
  }

  function hideModal() {
    document.getElementById('modal-backdrop').classList.add('hidden');
  }

  function showToast(message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast toast-' + (type || 'info');
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(function () {
      toast.classList.add('toast-hide');
      setTimeout(function () { toast.remove(); }, 250);
    }, 3500);
  }

  return {
    escapeHTML: escapeHTML,
    sanitizeUrl: sanitizeUrl,
    removeVietnameseTones: removeVietnameseTones,
    ddmmyyyyToIso: ddmmyyyyToIso,
    isoToDdmmyyyy: isoToDdmmyyyy,
    getBrowserFingerprint: getBrowserFingerprint,
    showModal: showModal,
    hideModal: hideModal,
    showToast: showToast
  };
})();