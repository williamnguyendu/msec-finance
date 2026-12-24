const TienDoThanhToanModule = (function () {
  let containerEl = null;
  let overviewList = [];
  let searchQuery = '';

  let detailData = null;
  let activeMainTab = 'revenue'; // 'revenue' | 'cost'
  let activeSubTab = 'timeline'; // 'timeline' | 'registered'

  function formatMoney(num) {
    return (Number(num) || 0).toLocaleString('vi-VN') + ' ₫';
  }

  function calcPercent(part, total) {
    const t = Number(total) || 0;
    const p = Number(part) || 0;
    if (t <= 0 || p <= 0) return 0;
    return Math.round((p / t) * 1000) / 10;
  }

  function formatPct(pct) {
    return (Number.isInteger(pct) ? String(pct) : pct.toFixed(1)) + '%';
  }

  function computeBarWidths(paid, pending, total) {
    const t = Number(total) || 0;
    if (t <= 0) return { paidW: 0, pendingW: 0 };
    const rawPaid = Math.max(0, (Number(paid) || 0) / t * 100);
    const rawPending = Math.max(0, (Number(pending) || 0) / t * 100);

    const paidW = Math.min(100, rawPaid);
    const pendingW = Math.min(Math.max(0, 100 - paidW), rawPending);
    return { paidW: paidW, pendingW: pendingW };
  }

  function render(targetEl) {
    containerEl = targetEl;
    searchQuery = '';
    detailData = null;
    activeMainTab = 'revenue';
    activeSubTab = 'timeline';

    renderOverviewShell();
    loadOverview();
  }

  /* =========================================================
   * MÀN HÌNH 1: DANH SÁCH DỰ ÁN ĐANG THỰC HIỆN
   * ========================================================= */
  function renderOverviewShell() {
    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="tdtt-search" class="input-control search-input" value="' + Utils.escapeHTML(searchQuery) + '" placeholder="Tìm theo Mã dự án hoặc Tên dự án..." />' +
            '<span class="badge badge-info">Hiển thị dự án: Đang thực hiện</span>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="tdtt-btn-refresh" class="btn-secondary">Làm mới</button>' +
          '</div>' +
        '</div>' +
        '<div id="tdtt-overview-wrap"></div>' +
      '</div>';

    document.getElementById('tdtt-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      paintOverviewCards();
    });
    document.getElementById('tdtt-btn-refresh').addEventListener('click', loadOverview);

    if (overviewList.length > 0) paintOverviewCards();
  }

  async function loadOverview() {
    const wrap = document.getElementById('tdtt-overview-wrap');
    if (wrap) wrap.innerHTML = '<div class="table-card"><div class="table-state">Đang tải tiến độ thanh toán các dự án...</div></div>';

    try {
      const res = await ApiClient.request('tienDoThanhToan.overview', {});
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-card"><div class="table-state error">' + Utils.escapeHTML(res.message) + '</div></div>';
        return;
      }
      overviewList = res.data || [];
      paintOverviewCards();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-card"><div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div></div>';
    }
  }

  function buildProgressBoxHtml(type, total, paid, pending) {
    const isRev = type === 'revenue';
    const paidPct = calcPercent(paid, total);
    const pendingPct = calcPercent(pending, total);
    const widths = computeBarWidths(paid, pending, total);

    return (
      '<div class="tdtt-metric-panel">' +
        '<div class="tdtt-metric-head">' +
          '<span class="tdtt-metric-label">' +
            '<span class="tdtt-icon-circle ' + (isRev ? 'revenue' : 'cost') + '">' + (isRev ? '↑' : '↓') + '</span>' +
            '<span>' + (isRev ? 'Doanh thu' : 'Chi phí') + '</span>' +
          '</span>' +
          '<span class="tdtt-metric-total">Tổng: <strong>' + Utils.escapeHTML(formatMoney(total)) + '</strong></span>' +
        '</div>' +
        '<div class="tdtt-bar-track">' +
          '<div class="tdtt-bar-seg paid" style="width:' + widths.paidW.toFixed(2) + '%"></div>' +
          '<div class="tdtt-bar-seg pending" style="width:' + widths.pendingW.toFixed(2) + '%"></div>' +
        '</div>' +
        '<div class="tdtt-metric-foot">' +
          '<span class="tdtt-legend-item paid">' +
            '<span class="tdtt-dot paid"></span>' +
            (isRev ? 'Đã thu: ' : 'Đã chi: ') + Utils.escapeHTML(formatMoney(paid)) + ' (' + formatPct(paidPct) + ')' +
          '</span>' +
          '<span class="tdtt-legend-item pending">' +
            '<span class="tdtt-dot pending"></span>' +
            (isRev ? 'Chờ thu: ' : 'Chờ chi: ') + Utils.escapeHTML(formatMoney(pending)) + ' (' + formatPct(pendingPct) + ')' +
          '</span>' +
        '</div>' +
      '</div>'
    );
  }

  function paintOverviewCards() {
    const wrap = document.getElementById('tdtt-overview-wrap');
    if (!wrap) return;

    const q = Utils.removeVietnameseTones(searchQuery);
    const filtered = overviewList.filter(function (p) {
      if (!q) return true;
      return (
        Utils.removeVietnameseTones(p.MaDuAn).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(p.TenDuAn).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(p.MoTa).indexOf(q) !== -1
      );
    });

    if (filtered.length === 0) {
      wrap.innerHTML = '<div class="table-card"><div class="table-state">Không có dự án đang thực hiện nào phù hợp.</div></div>';
      return;
    }

    wrap.innerHTML =
      '<div class="tdtt-project-grid">' +
        filtered.map(function (p) {
          return (
            '<div class="tdtt-project-card" data-open-tdtt="' + Utils.escapeHTML(p.MaDuAn) + '">' +
              '<div class="tdtt-card-top">' +
                '<span class="tdtt-code-pill">' + Utils.escapeHTML(p.MaDuAn) + '</span>' +
                '<span class="badge badge-info">' + Utils.escapeHTML(p.TrangThai) + '</span>' +
              '</div>' +
              '<div>' +
                '<div class="tdtt-project-title">' + Utils.escapeHTML(p.TenDuAn) + '</div>' +
                (p.MoTa ? '<div class="tdtt-project-desc">' + Utils.escapeHTML(p.MoTa) + '</div>' : '') +
              '</div>' +
              buildProgressBoxHtml('revenue', p.doanhThuDangKy, p.daThu, p.choThu) +
              buildProgressBoxHtml('cost', p.chiPhiDangKy, p.daChi, p.choChi) +
              '<div class="tdtt-card-footer">' +
                '<span class="tdtt-card-link">Xem chi tiết tiến độ thu / chi →</span>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>';

    wrap.querySelectorAll('[data-open-tdtt]').forEach(function (card) {
      card.addEventListener('click', function () {
        const maDuAn = card.getAttribute('data-open-tdtt');
        activeMainTab = 'revenue';
        activeSubTab = 'timeline';
        openProjectDetail(maDuAn);
      });
    });
  }

  /* =========================================================
   * MÀN HÌNH 2: CHI TIẾT TIẾN ĐỘ THU / CHI CỦA 1 DỰ ÁN
   * ========================================================= */
  async function openProjectDetail(maDuAn, silentRefresh) {
    if (!silentRefresh) {
      containerEl.innerHTML =
        '<div class="module-shell">' +
          '<div class="hsda-header-bar">' +
            '<button type="button" class="hsda-back-btn" id="tdtt-load-back">← Danh sách dự án</button>' +
          '</div>' +
          '<div class="table-card"><div class="table-state">Đang tải tiến độ thanh toán dự án ' + Utils.escapeHTML(maDuAn) + '...</div></div>' +
        '</div>';
      document.getElementById('tdtt-load-back').addEventListener('click', function () {
        renderOverviewShell();
        loadOverview();
      });
    }

    try {
      const res = await ApiClient.request('tienDoThanhToan.getProjectDetail', { MaDuAn: maDuAn });
      if (!res.ok) {
        containerEl.innerHTML =
          '<div class="module-shell">' +
            '<div class="hsda-header-bar">' +
              '<button type="button" class="hsda-back-btn" id="tdtt-err-back">← Danh sách dự án</button>' +
            '</div>' +
            '<div class="table-card"><div class="table-state error">' + Utils.escapeHTML(res.message) + '</div></div>' +
          '</div>';
        document.getElementById('tdtt-err-back').addEventListener('click', function () {
          renderOverviewShell();
          loadOverview();
        });
        return;
      }

      detailData = res.data;
      renderProjectDetailUI();
    } catch (err) {
      Utils.showToast('Lỗi tải chi tiết tiến độ: ' + err.message, 'error');
    }
  }

  function openHoSoByCode(maHoSoDuAn) {
    if (!maHoSoDuAn || !detailData) return;
    const found = (detailData.hoSoList || []).find(function (h) {
      return h.MaHoSoDuAn === maHoSoDuAn;
    });
    if (!found) {
      Utils.showToast('Không tìm thấy thông tin chi tiết của hồ sơ ' + maHoSoDuAn + '.', 'error');
      return;
    }
    TienDoThanhToanModals.openHoSoDetailModal(found, detailData.project);
  }

  function renderProjectDetailUI() {
    if (!detailData || !detailData.project) return;

    const p = detailData.project;
    const isRev = activeMainTab === 'revenue';

    const dkList = isRev ? (detailData.doanhThuDangKy || []) : (detailData.chiPhiDangKy || []);
    const ttList = isRev ? (detailData.doanhThuThucThu || []) : (detailData.chiPhiThucChi || []);

    const revCount = (detailData.doanhThuThucThu || []).length;
    const costCount = (detailData.chiPhiThucChi || []).length;

    const totalDK = dkList.reduce(function (sum, item) {
      return sum + (Number(isRev ? item.DoanhThuDangKy : item.ChiPhiDangKy) || 0);
    }, 0);

    let totalPaid = 0;
    let totalPending = 0;
    ttList.forEach(function (item) {
      const amt = Number(isRev ? item.SoTienThucThu : item.SoTienThucChi) || 0;
      const st = isRev ? item.TrangThaiThu : item.TrangThaiChi;
      if (st === (isRev ? 'Đã thu tiền' : 'Đã thanh toán')) totalPaid += amt;
      else if (st === (isRev ? 'Chờ thu tiền' : 'Chờ thanh toán')) totalPending += amt;
    });

    const paidPct = calcPercent(totalPaid, totalDK);
    const pendingPct = calcPercent(totalPending, totalDK);
    const remainingAmt = totalDK - totalPaid - totalPending;
    const remainingPct = totalDK > 0 ? Math.max(0, Math.round((remainingAmt / totalDK) * 1000) / 10) : 0;
    const widths = computeBarWidths(totalPaid, totalPending, totalDK);

    const paidLabel = isRev ? 'Đã thu tiền' : 'Đã thanh toán';
    const pendingLabel = isRev ? 'Chờ thu tiền' : 'Chờ thanh toán';
    const remainLabel = isRev ? 'Chưa lập đợt thu' : 'Chưa lập đợt chi';
    const remainSub = remainingAmt < 0
      ? 'Vượt ' + formatMoney(Math.abs(remainingAmt))
      : formatPct(remainingPct) + ' còn lại';

    const subContentHtml = activeSubTab === 'timeline'
      ? buildTimelineHtml(ttList, isRev)
      : buildDangKyTableHtml(dkList, isRev);

    const addBtnLabel = activeSubTab === 'timeline'
      ? (isRev ? '+ Thêm doanh thu thực thu' : '+ Thêm chi phí thực chi')
      : (isRev ? '+ Thêm doanh thu đăng ký' : '+ Thêm chi phí đăng ký');

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="tdtt-detail-header">' +
          '<div class="tdtt-detail-header-left">' +
            '<button type="button" class="hsda-back-btn" id="tdtt-dt-back">← Danh sách dự án</button>' +
            '<div>' +
              '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">' +
                '<span class="tdtt-code-pill">' + Utils.escapeHTML(p.MaDuAn) + '</span>' +
                '<span class="badge ' + (p.TrangThai === 'Đã hoàn thành' ? 'badge-success' : 'badge-info') + '">' + Utils.escapeHTML(p.TrangThai) + '</span>' +
              '</div>' +
              '<div class="tdtt-project-title">' + Utils.escapeHTML(p.TenDuAn) + '</div>' +
              (p.MoTa ? '<div class="tdtt-project-desc">' + Utils.escapeHTML(p.MoTa) + '</div>' : '') +
            '</div>' +
          '</div>' +

          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
            '<div class="tdtt-mode-switch">' +
              '<button type="button" class="tdtt-mode-btn revenue ' + (isRev ? 'active' : '') + '" data-main-tab="revenue">' +
                '<span>↗ Tiến độ thu</span>' +
                '<span class="tdtt-mode-count">' + revCount + '</span>' +
              '</button>' +
              '<button type="button" class="tdtt-mode-btn cost ' + (!isRev ? 'active' : '') + '" data-main-tab="cost">' +
                '<span>↘ Tiến độ chi</span>' +
                '<span class="tdtt-mode-count">' + costCount + '</span>' +
              '</button>' +
            '</div>' +
            '<button type="button" class="btn-secondary" id="tdtt-dt-refresh">Làm mới</button>' +
          '</div>' +
        '</div>' +

        '<div class="tdtt-summary-card">' +
          '<div class="tdtt-summary-top">' +
            '<div class="tdtt-summary-title">' +
              '<span class="tdtt-summary-icon ' + (isRev ? '' : 'cost') + '">' + (isRev ? '$' : '₫') + '</span>' +
              '<span>' + (isRev ? 'Tổng quan tiến độ thu doanh thu' : 'Tổng quan tiến độ chi phí') + '</span>' +
            '</div>' +
            '<div class="tdtt-summary-legend">' +
              '<span class="tdtt-legend-item paid"><span class="tdtt-dot paid"></span>' + paidLabel + ' (' + formatPct(paidPct) + ')</span>' +
              '<span class="tdtt-legend-item pending"><span class="tdtt-dot pending"></span>' + pendingLabel + ' (' + formatPct(pendingPct) + ')</span>' +
            '</div>' +
          '</div>' +

          '<div class="tdtt-bar-track lg">' +
            '<div class="tdtt-bar-seg paid" style="width:' + widths.paidW.toFixed(2) + '%">' +
              (widths.paidW >= 8 ? formatPct(paidPct) : '') +
            '</div>' +
            '<div class="tdtt-bar-seg pending" style="width:' + widths.pendingW.toFixed(2) + '%">' +
              (widths.pendingW >= 8 ? formatPct(pendingPct) : '') +
            '</div>' +
          '</div>' +

          '<div class="tdtt-kpi-grid">' +
            '<div class="tdtt-kpi-box">' +
              '<span class="tdtt-kpi-label">' + (isRev ? 'Tổng doanh thu đăng ký' : 'Tổng chi phí đăng ký') + '</span>' +
              '<span class="tdtt-kpi-value">' + Utils.escapeHTML(formatMoney(totalDK)) + '</span>' +
              '<span class="tdtt-kpi-sub">100% kế hoạch (' + dkList.length + ' khoản)</span>' +
            '</div>' +
            '<div class="tdtt-kpi-box paid">' +
              '<span class="tdtt-kpi-label">' + paidLabel + '</span>' +
              '<span class="tdtt-kpi-value">' + Utils.escapeHTML(formatMoney(totalPaid)) + '</span>' +
              '<span class="tdtt-kpi-sub">' + formatPct(paidPct) + ' tổng giá trị</span>' +
            '</div>' +
            '<div class="tdtt-kpi-box pending">' +
              '<span class="tdtt-kpi-label">' + pendingLabel + '</span>' +
              '<span class="tdtt-kpi-value">' + Utils.escapeHTML(formatMoney(totalPending)) + '</span>' +
              '<span class="tdtt-kpi-sub">' + formatPct(pendingPct) + ' tổng giá trị</span>' +
            '</div>' +
            '<div class="tdtt-kpi-box remaining">' +
              '<span class="tdtt-kpi-label">' + remainLabel + '</span>' +
              '<span class="tdtt-kpi-value">' + Utils.escapeHTML(formatMoney(Math.max(0, remainingAmt))) + '</span>' +
              '<span class="tdtt-kpi-sub">' + Utils.escapeHTML(remainSub) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="tdtt-section-panel">' +
          '<div class="tdtt-subtab-bar">' +
            '<div class="tabs-bar" style="border-bottom:none;padding-bottom:0;">' +
              '<button type="button" class="tab-btn ' + (activeSubTab === 'timeline' ? 'active' : '') + '" data-sub-tab="timeline">' +
                (isRev ? 'Timeline các đợt thu tiền' : 'Timeline các đợt chi tiền') +
                ' <span class="tab-count">' + ttList.length + '</span>' +
              '</button>' +
              '<button type="button" class="tab-btn ' + (activeSubTab === 'registered' ? 'active' : '') + '" data-sub-tab="registered">' +
                (isRev ? 'Doanh thu đăng ký' : 'Chi phí đăng ký') +
                ' <span class="tab-count">' + dkList.length + '</span>' +
              '</button>' +
            '</div>' +
            '<button type="button" id="tdtt-btn-add" class="btn-primary">' + Utils.escapeHTML(addBtnLabel) + '</button>' +
          '</div>' +

          subContentHtml +
        '</div>' +
      '</div>';

    document.getElementById('tdtt-dt-back').addEventListener('click', function () {
      renderOverviewShell();
      loadOverview();
    });

    document.getElementById('tdtt-dt-refresh').addEventListener('click', function () {
      openProjectDetail(p.MaDuAn, true);
    });

    containerEl.querySelectorAll('[data-main-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextTab = btn.getAttribute('data-main-tab');
        if (nextTab === activeMainTab) return;
        activeMainTab = nextTab;
        activeSubTab = 'timeline';
        renderProjectDetailUI();
      });
    });

    containerEl.querySelectorAll('[data-sub-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeSubTab = btn.getAttribute('data-sub-tab');
        renderProjectDetailUI();
      });
    });

    document.getElementById('tdtt-btn-add').addEventListener('click', function () {
      if (activeSubTab === 'timeline') {
        openThucTeForm(null);
      } else {
        openDangKyForm(null);
      }
    });

    // Bấm vào Hồ sơ dự án (trên Timeline hoặc bảng Đăng ký) -> mở popup chi tiết Hồ sơ dự án
    containerEl.querySelectorAll('[data-view-hs]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        openHoSoByCode(btn.getAttribute('data-view-hs'));
      });
    });

    containerEl.querySelectorAll('[data-tl-code]').forEach(function (card) {
      card.addEventListener('click', function () {
        const code = card.getAttribute('data-tl-code');
        const pkCol = isRev ? 'MaDoanhThuThucThu' : 'MaChiPhiThucChi';
        const found = ttList.find(function (item) { return item[pkCol] === code; });
        if (found) openThucTeForm(found);
      });
    });

    containerEl.querySelectorAll('tr[data-dk-code]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-dk-code');
        const pkCol = isRev ? 'MaDoanhThu' : 'MaChiPhi';
        const found = dkList.find(function (item) { return item[pkCol] === code; });
        if (found) openDangKyForm(found);
      });
    });

    containerEl.querySelectorAll('td.cell-no-click').forEach(function (td) {
      td.addEventListener('click', function (e) { e.stopPropagation(); });
    });

    containerEl.querySelectorAll('[data-edit-dk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-edit-dk');
        const pkCol = isRev ? 'MaDoanhThu' : 'MaChiPhi';
        const found = dkList.find(function (item) { return item[pkCol] === code; });
        if (found) openDangKyForm(found);
      });
    });

    containerEl.querySelectorAll('[data-del-dk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-del-dk');
        const pkCol = isRev ? 'MaDoanhThu' : 'MaChiPhi';
        const amtCol = isRev ? 'DoanhThuDangKy' : 'ChiPhiDangKy';
        const found = dkList.find(function (item) { return item[pkCol] === code; });
        if (!found) return;

        const delAction = isRev ? 'tienDoThanhToan.deleteDoanhThuDangKy' : 'tienDoThanhToan.deleteChiPhiDangKy';
        const delPayload = {};
        delPayload[pkCol] = found[pkCol];

        TienDoThanhToanModals.openConfirmDelete(
          isRev ? 'Xác nhận xoá Doanh thu đăng ký' : 'Xác nhận xoá Chi phí đăng ký',
          'Bạn có chắc chắn muốn xoá bản ghi "' + found[pkCol] + '" (' + formatMoney(found[amtCol]) + ')?',
          async function () {
            const res = await ApiClient.request(delAction, delPayload);
            if (!res.ok) return res.message || 'Xoá thất bại.';
            const overlay = document.getElementById('picker-modal-root');
            if (overlay) overlay.innerHTML = '';
            Utils.showToast(res.message, 'success');
            openProjectDetail(p.MaDuAn, true);
            return null;
          }
        );
      });
    });
  }

  function buildTimelineHtml(list, isRev) {
    if (!list || list.length === 0) {
      return '<div class="table-state">Chưa có ' + (isRev ? 'đợt thu tiền' : 'đợt chi tiền') + ' nào. Bấm nút "+ Thêm" ở góc phải để tạo đợt mới.</div>';
    }

    const pkCol = isRev ? 'MaDoanhThuThucThu' : 'MaChiPhiThucChi';
    const invCol = isRev ? 'MaHoaDonBanRa' : 'MaHoaDonMuaVao';
    const amtCol = isRev ? 'SoTienThucThu' : 'SoTienThucChi';
    const statusCol = isRev ? 'TrangThaiThu' : 'TrangThaiChi';
    const dateCol = isRev ? 'NgayThuTien' : 'NgayChiTien';
    const paidStatus = isRev ? 'Đã thu tiền' : 'Đã thanh toán';

    return (
      '<div class="muted-note" style="margin-top:-6px;">Sắp xếp theo thời gian mới nhất trên cùng • Bấm vào từng đợt để chỉnh sửa, hoặc bấm vào chip Hồ sơ để xem chi tiết hồ sơ</div>' +
      '<div class="tdtt-timeline">' +
        list.map(function (item) {
          const isPaid = item[statusCol] === paidStatus;
          const stateCls = isPaid ? 'paid' : 'pending';
          const badgeCls = isPaid ? 'badge-success' : 'badge-warning';

          const hsLabel = item.MaHoSoDuAn
            ? ('HS: ' + item.MaHoSoDuAn + (item.MaSoHoSo ? ' (' + item.MaSoHoSo + ')' : ''))
            : 'HS: --';

          const hsChipHtml = item.MaHoSoDuAn
            ? '<button type="button" class="tdtt-ref-chip active tdtt-ref-clickable" data-view-hs="' + Utils.escapeHTML(item.MaHoSoDuAn) + '" title="Xem chi tiết hồ sơ dự án">' + Utils.escapeHTML(hsLabel) + ' ↗</button>'
            : '<span class="tdtt-ref-chip">' + Utils.escapeHTML(hsLabel) + '</span>';

          const hdCode = item[invCol];
          const hdPrefix = isRev ? 'HĐ bán ra: ' : 'HĐ mua vào: ';
          const hdLabel = hdCode
            ? (hdPrefix + hdCode + (item.MaSoHoaDon ? ' (' + item.MaSoHoaDon + ')' : ''))
            : (hdPrefix + '--');

          return (
            '<div class="tdtt-tl-item">' +
              '<span class="tdtt-tl-dot ' + stateCls + '"></span>' +
              '<div class="tdtt-tl-card" data-tl-code="' + Utils.escapeHTML(item[pkCol]) + '">' +
                '<div class="tdtt-tl-top">' +
                  '<div class="tdtt-tl-meta">' +
                    '<span class="tdtt-date-pill">📅 ' + Utils.escapeHTML(item[dateCol] || 'Chưa có ngày') + '</span>' +
                    '<span class="code-text">' + Utils.escapeHTML(item[pkCol]) + '</span>' +
                  '</div>' +
                  '<span class="badge ' + badgeCls + '">' + Utils.escapeHTML(item[statusCol]) + '</span>' +
                '</div>' +
                '<div class="tdtt-tl-main">' +
                  '<div>' +
                    '<div class="tdtt-tl-amount-label">' + (isRev ? 'SỐ TIỀN THỰC THU' : 'SỐ TIỀN THỰC CHI') + '</div>' +
                    '<div class="tdtt-tl-amount ' + stateCls + '">' + Utils.escapeHTML(formatMoney(item[amtCol])) + '</div>' +
                  '</div>' +
                  '<div class="tdtt-tl-refs">' +
                    hsChipHtml +
                    '<span class="tdtt-ref-chip ' + (hdCode ? 'active' : '') + '">' + Utils.escapeHTML(hdLabel) + '</span>' +
                  '</div>' +
                '</div>' +
                (item.GhiChu ? '<div class="tdtt-tl-note">' + Utils.escapeHTML(item.GhiChu) + '</div>' : '') +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>'
    );
  }

  function buildDangKyTableHtml(list, isRev) {
    if (!list || list.length === 0) {
      return '<div class="table-state">Chưa có khoản ' + (isRev ? 'doanh thu đăng ký' : 'chi phí đăng ký') + ' nào cho dự án này.</div>';
    }

    const pkCol = isRev ? 'MaDoanhThu' : 'MaChiPhi';
    const amtCol = isRev ? 'DoanhThuDangKy' : 'ChiPhiDangKy';

    const rowsHtml = list.map(function (item) {
      const hsDisplay = item.MaHoSoDuAn
        ? (item.MaHoSoDuAn + (item.MaSoHoSo ? ' (' + item.MaSoHoSo + ')' : ''))
        : '';

      const hsCellHtml = item.MaHoSoDuAn
        ? '<button type="button" class="tdtt-hs-link" data-view-hs="' + Utils.escapeHTML(item.MaHoSoDuAn) + '" title="Xem chi tiết hồ sơ dự án">' + Utils.escapeHTML(hsDisplay) + ' ↗</button>'
        : '-';

      return (
        '<tr class="clickable-row" data-dk-code="' + Utils.escapeHTML(item[pkCol]) + '">' +
          '<td style="width:130px;"><strong class="code-text">' + Utils.escapeHTML(item[pkCol]) + '</strong></td>' +
          '<td style="width:120px;white-space:nowrap;">' + Utils.escapeHTML(item.NgayDangKy || '-') + '</td>' +
          '<td>' + hsCellHtml + '</td>' +
          '<td class="money-cell money-cell-strong">' + Utils.escapeHTML(formatMoney(item[amtCol])) + '</td>' +
          '<td>' + Utils.escapeHTML(item.GhiChu || '-') + '</td>' +
          '<td class="cell-no-click" style="width:125px;">' +
            '<div class="hsda-row-actions">' +
              '<button type="button" class="btn-sm-outline" data-edit-dk="' + Utils.escapeHTML(item[pkCol]) + '">Sửa</button>' +
              '<button type="button" class="btn-sm-danger" data-del-dk="' + Utils.escapeHTML(item[pkCol]) + '">Xoá</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="table-responsive">' +
        '<table class="data-table">' +
          '<thead>' +
            '<tr>' +
              '<th>' + (isRev ? 'Mã doanh thu' : 'Mã chi phí') + '</th>' +
              '<th>Ngày đăng ký</th>' +
              '<th>Hồ sơ liên quan</th>' +
              '<th>' + (isRev ? 'Doanh thu đăng ký' : 'Chi phí đăng ký') + '</th>' +
              '<th>Ghi chú</th>' +
              '<th>Thao tác</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function openDangKyForm(record) {
    TienDoThanhToanModals.openDangKyModal({
      kind: activeMainTab,
      record: record,
      project: detailData.project,
      hoSoList: detailData.hoSoList,
      onSaved: function () {
        openProjectDetail(detailData.project.MaDuAn, true);
      }
    });
  }

  function openThucTeForm(record) {
    const isRev = activeMainTab === 'revenue';
    TienDoThanhToanModals.openThucTeModal({
      kind: activeMainTab,
      record: record,
      project: detailData.project,
      hoSoList: detailData.hoSoList,
      invoiceList: isRev ? detailData.hoaDonBanRaList : detailData.hoaDonMuaVaoList,
      onSaved: function () {
        openProjectDetail(detailData.project.MaDuAn, true);
      }
    });
  }

  return {
    render: render
  };
})();