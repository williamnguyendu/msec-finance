const TopProgress = (function () {
  let activeCount = 0;
  let currentPercent = 0;
  let trickleTimer = null;
  let finishTimer = null;
  let resetTimer = null;

  function getElements() {
    return {
      globalBar: document.getElementById('global-progress-bar'),
      globalFill: document.getElementById('global-progress-fill'),
      topbarTrack: document.getElementById('topbar-progress-bar'),
      topbarFill: document.getElementById('topbar-progress-fill'),
      syncStatus: document.getElementById('topbar-sync-status'),
      syncText: document.getElementById('topbar-sync-text')
    };
  }

  function resolveLabel(action) {
    const act = String(action || '').toLowerCase();
    if (act === 'login') return 'Đang xác thực đăng nhập...';
    if (act === 'logout') return 'Đang đăng xuất...';
    if (act === 'checksession') return 'Đang kiểm tra phiên...';
    if (act.indexOf('delete') !== -1 || act.indexOf('remove') !== -1) return 'Đang xoá dữ liệu...';
    if (act.indexOf('create') !== -1 || act.indexOf('add') !== -1) return 'Đang thêm dữ liệu...';
    if (act.indexOf('update') !== -1 || act.indexOf('change') !== -1 || act.indexOf('toggle') !== -1) {
      return 'Đang cập nhật dữ liệu...';
    }
    if (act.indexOf('list') !== -1 || act.indexOf('get') !== -1) return 'Đang tải dữ liệu...';
    return 'Đang đồng bộ dữ liệu...';
  }

  function applyWidth(percent) {
    currentPercent = percent;
    const els = getElements();
    const w = percent.toFixed(1) + '%';
    if (els.globalFill) els.globalFill.style.width = w;
    if (els.topbarFill) els.topbarFill.style.width = w;
  }

  function setActiveState(isActive) {
    const els = getElements();
    if (els.globalBar) els.globalBar.classList.toggle('active', isActive);
    if (els.topbarTrack) els.topbarTrack.classList.toggle('active', isActive);
    if (els.syncStatus) els.syncStatus.classList.toggle('hidden', !isActive);
  }

  function start(action) {
    clearTimeout(finishTimer);
    clearTimeout(resetTimer);

    const els = getElements();
    if (els.syncText) {
      els.syncText.textContent = resolveLabel(action);
    }

    activeCount++;
    if (activeCount > 1) {
      setActiveState(true);
      return;
    }

    // Khởi tạo từ 0% rồi trượt nhanh lên 18% và nhích dần tới 92% trong lúc chờ GAS phản hồi
    if (els.globalFill) els.globalFill.style.transition = 'none';
    if (els.topbarFill) els.topbarFill.style.transition = 'none';
    applyWidth(0);

    setActiveState(true);

    // Force reflow để kích hoạt animation mượt từ 0%
    if (els.globalFill) void els.globalFill.offsetWidth;

    if (els.globalFill) els.globalFill.style.transition = '';
    if (els.topbarFill) els.topbarFill.style.transition = '';
    applyWidth(18);

    clearInterval(trickleTimer);
    trickleTimer = window.setInterval(function () {
      if (currentPercent >= 92) return;
      const step = Math.max(0.6, (92 - currentPercent) * 0.14);
      applyWidth(Math.min(92, currentPercent + step));
    }, 240);
  }

  function done() {
    activeCount = Math.max(0, activeCount - 1);
    if (activeCount > 0) return;

    clearInterval(trickleTimer);
    trickleTimer = null;

    applyWidth(100);

    finishTimer = window.setTimeout(function () {
      setActiveState(false);
      resetTimer = window.setTimeout(function () {
        if (activeCount === 0) applyWidth(0);
      }, 260);
    }, 220);
  }

  return {
    start: start,
    done: done
  };
})();