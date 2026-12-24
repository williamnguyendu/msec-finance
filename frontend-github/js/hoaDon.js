const HoaDonModule = (function () {
  const PAGE_SIZE = 20;

  let containerEl = null;
  let currentKind = 'banRa'; // 'banRa' | 'muaVao'
  let allInvoices = [];
  let hoSoList = [];
  let hoSoMap = {};

  // Bộ lọc danh sách
  let selectedYear = String(new Date().getFullYear());
  let searchQuery = '';
  let statusFilter = 'ALL';
  let typeFilter = 'ALL';
  let currentPage = 1;

  // Trang chi tiết hoá đơn đang mở (null = đang ở màn hình danh sách)
  let detailInvoiceCode = null;

  function formatMoney(num) {
    return (Number(num) || 0).toLocaleString('vi-VN') + ' ₫';
  }

  function extractYear(dateVN) {
    const m = String(dateVN || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? m[3] : '';
  }

  function getStatusBadgeClass(status) {
    if (status === 'Đã phát hành') return 'badge-success';
    if (status === 'Đã huỷ') return 'badge-danger';
    return 'badge-warning';
  }

  function getTypeBadgeClass(type) {
    if (type === 'Hoá đơn điều chỉnh') return 'badge-orange';
    if (type === 'Hoá đơn thay thế') return 'badge-info';
    return 'badge-muted';
  }

  function getKindLabel() {
    return currentKind === 'banRa' ? 'Hoá đơn bán ra' : 'Hoá đơn mua vào';
  }

  function render(targetEl, kind) {
    containerEl = targetEl;
    currentKind = kind === 'muaVao' ? 'muaVao' : 'banRa';
    allInvoices = [];
    hoSoList = [];
    hoSoMap = {};

    selectedYear = String(new Date().getFullYear());
    searchQuery = '';
    statusFilter = 'ALL';
    typeFilter = 'ALL';
    currentPage = 1;
    detailInvoiceCode = null;

    renderListShell();
    loadData(null);
  }

  async function loadData(reopenDetailCode) {
    const wrap = document.getElementById('hd-table-wrap');
    if (wrap && !reopenDetailCode) {
      wrap.innerHTML = '<div class="table-state">Đang tải danh sách ' + Utils.escapeHTML(getKindLabel()) + '...</div>';
    }

    try {
      const res = await ApiClient.request('hoaDon.list', { kind: currentKind });
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }

      const d = res.data || {};
      allInvoices = d.items || [];
      hoSoList = d.hoSoList || [];
      hoSoMap = {};
      hoSoList.forEach(function (h) {
        hoSoMap[h.MaHoSoDuAn] = h;
      });

      if (reopenDetailCode) {
        const found = allInvoices.find(function (i) { return i.MaHoaDon === reopenDetailCode; });
        if (found) {
          openDetailPage(found);
          return;
        }
      }

      detailInvoiceCode = null;
      renderListShell();
      paintListContent();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function getAvailableYears() {
    const curYear = String(new Date().getFullYear());
    const yearSet = {};
    yearSet[curYear] = true;

    allInvoices.forEach(function (inv) {
      const y = extractYear(inv.NgayXuatHoaDon);
      if (y) yearSet[y] = true;
    });

    return Object.keys(yearSet).sort(function (a, b) {
      return parseInt(b, 10) - parseInt(a, 10);
    });
  }

  function openHoSoPopup(maHoSoDuAn) {
    const hs = hoSoMap[maHoSoDuAn];
    if (!hs) {
      Utils.showToast('Không tìm thấy thông tin Hồ sơ dự án ' + maHoSoDuAn + '.', 'error');
      return;
    }
    HoaDonModals.openHoSoDetailModal(hs);
  }

  /* =========================================================
   * MÀN HÌNH 1: DANH SÁCH HOÁ ĐƠN
   * ========================================================= */
  function renderListShell() {
    const years = getAvailableYears();
    const yearOptionsHtml =
      '<option value="ALL" ' + (selectedYear === 'ALL' ? 'selected' : '') + '>Tất cả các năm</option>' +
      years.map(function (y) {
        return '<option value="' + Utils.escapeHTML(y) + '" ' + (selectedYear === y ? 'selected' : '') + '>Năm ' + Utils.escapeHTML(y) + '</option>';
      }).join('');

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div id="hd-kpi-strip" class="hd-kpi-strip"></div>' +

        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="hd-search" class="input-control search-input" style="min-width:310px;" value="' + Utils.escapeHTML(searchQuery) + '" placeholder="Tìm Mã số HĐ, Mã hồ sơ dự án, Tổng tiền sau thuế..." />' +
            '<select id="hd-filter-year" class="input-control select-control" style="min-width:135px;">' +
              yearOptionsHtml +
            '</select>' +
            '<select id="hd-filter-status" class="input-control select-control" style="min-width:155px;">' +
              '<option value="ALL" ' + (statusFilter === 'ALL' ? 'selected' : '') + '>Tất cả trạng thái</option>' +
              '<option value="Hoá đơn nháp" ' + (statusFilter === 'Hoá đơn nháp' ? 'selected' : '') + '>Hoá đơn nháp</option>' +
              '<option value="Đã phát hành" ' + (statusFilter === 'Đã phát hành' ? 'selected' : '') + '>Đã phát hành</option>' +
              '<option value="Đã huỷ" ' + (statusFilter === 'Đã huỷ' ? 'selected' : '') + '>Đã huỷ</option>' +
            '</select>' +
            '<select id="hd-filter-type" class="input-control select-control" style="min-width:160px;">' +
              '<option value="ALL" ' + (typeFilter === 'ALL' ? 'selected' : '') + '>Tất cả loại hoá đơn</option>' +
              '<option value="Hoá đơn gốc" ' + (typeFilter === 'Hoá đơn gốc' ? 'selected' : '') + '>Hoá đơn gốc</option>' +
              '<option value="Hoá đơn điều chỉnh" ' + (typeFilter === 'Hoá đơn điều chỉnh' ? 'selected' : '') + '>Hoá đơn điều chỉnh</option>' +
              '<option value="Hoá đơn thay thế" ' + (typeFilter === 'Hoá đơn thay thế' ? 'selected' : '') + '>Hoá đơn thay thế</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="hd-btn-refresh" class="btn-secondary">Làm mới</button>' +
            '<button type="button" id="hd-btn-add" class="btn-primary">+ Thêm ' + Utils.escapeHTML(getKindLabel().toLowerCase()) + '</button>' +
          '</div>' +
        '</div>' +

        '<div class="table-card">' +
          '<div id="hd-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải dữ liệu...</div>' +
          '</div>' +
          '<div id="hd-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    document.getElementById('hd-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      currentPage = 1;
      paintListContent();
    });

    document.getElementById('hd-filter-year').addEventListener('change', function (e) {
      selectedYear = e.target.value;
      currentPage = 1;
      paintListContent();
    });

    document.getElementById('hd-filter-status').addEventListener('change', function (e) {
      statusFilter = e.target.value;
      currentPage = 1;
      paintListContent();
    });

    document.getElementById('hd-filter-type').addEventListener('change', function (e) {
      typeFilter = e.target.value;
      currentPage = 1;
      paintListContent();
    });

    document.getElementById('hd-btn-refresh').addEventListener('click', function () {
      loadData(null);
    });

    document.getElementById('hd-btn-add').addEventListener('click', function () {
      openFormModal(null, false);
    });
  }

  function getFilteredInvoices() {
    const q = Utils.removeVietnameseTones(searchQuery);
    const qDigits = searchQuery.replace(/[^\d]/g, '');

    return allInvoices.filter(function (inv) {
      if (selectedYear !== 'ALL') {
        const y = extractYear(inv.NgayXuatHoaDon);
        if (y !== selectedYear) return false;
      }
      if (statusFilter !== 'ALL' && inv.TrangThaiHoaDon !== statusFilter) return false;
      if (typeFilter !== 'ALL' && inv.LoaiHoaDon !== typeFilter) return false;

      if (!q) return true;

      const maHD = Utils.removeVietnameseTones(inv.MaHoaDon);
      const maSo = Utils.removeVietnameseTones(inv.MaSoHoaDon);
      const maHS = Utils.removeVietnameseTones(inv.MaHoSoDuAn);
      const maSoHS = Utils.removeVietnameseTones(inv.MaSoHoSo);
      const sauThueStr = String(inv.TongGiaTriHoaDonSauThue || '');

      return (
        maSo.indexOf(q) !== -1 ||
        maHS.indexOf(q) !== -1 ||
        maSoHS.indexOf(q) !== -1 ||
        maHD.indexOf(q) !== -1 ||
        (qDigits.length > 0 && sauThueStr.indexOf(qDigits) !== -1)
      );
    });
  }

  function paintListContent() {
    const kpiEl = document.getElementById('hd-kpi-strip');
    const wrap = document.getElementById('hd-table-wrap');
    const pagBar = document.getElementById('hd-pagination');
    if (!wrap) return;

    const filtered = getFilteredInvoices();
    const totalItems = filtered.length;
    const sumTruocThue = filtered.reduce(function (s, i) { return s + (Number(i.GiaTriTruocThue) || 0); }, 0);
    const sumSauThue = filtered.reduce(function (s, i) { return s + (Number(i.TongGiaTriHoaDonSauThue) || 0); }, 0);

    if (kpiEl) {
      const yearText = selectedYear === 'ALL' ? 'Tất cả các năm' : ('Năm ' + selectedYear);
      kpiEl.innerHTML =
        '<div class="hd-kpi-card">' +
          '<span class="hd-kpi-label">Số lượng hoá đơn (' + Utils.escapeHTML(yearText) + ')</span>' +
          '<span class="hd-kpi-val">' + totalItems + ' hoá đơn</span>' +
        '</div>' +
        '<div class="hd-kpi-card">' +
          '<span class="hd-kpi-label">Tổng giá trị trước thuế</span>' +
          '<span class="hd-kpi-val">' + Utils.escapeHTML(formatMoney(sumTruocThue)) + '</span>' +
        '</div>' +
        '<div class="hd-kpi-card highlight">' +
          '<span class="hd-kpi-label">Tổng giá trị sau thuế</span>' +
          '<span class="hd-kpi-val">' + Utils.escapeHTML(formatMoney(sumSauThue)) + '</span>' +
        '</div>';
    }

    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      const emptyNote = selectedYear === 'ALL'
        ? 'Chưa có hoá đơn nào phù hợp bộ lọc.'
        : 'Không có hoá đơn nào trong năm ' + selectedYear + ' phù hợp bộ lọc.';
      wrap.innerHTML = '<div class="table-state">' + Utils.escapeHTML(emptyNote) + '</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (inv) {
      const hsBtnHtml = inv.MaHoSoDuAn
        ? '<button type="button" class="hd-hs-btn" data-open-hs="' + Utils.escapeHTML(inv.MaHoSoDuAn) + '" title="Xem chi tiết Hồ sơ dự án">' +
            Utils.escapeHTML(inv.MaHoSoDuAn + (inv.MaSoHoSo ? ' (' + inv.MaSoHoSo + ')' : '')) + ' ↗' +
          '</button>'
        : '<span class="muted-note">-</span>';

      return (
        '<tr class="clickable-row" data-open-inv="' + Utils.escapeHTML(inv.MaHoaDon) + '">' +
          '<td>' +
            '<div style="font-weight:700;color:var(--primary-700);">' + Utils.escapeHTML(inv.MaSoHoaDon) + '</div>' +
            '<div class="code-text" style="font-size:11.5px;color:var(--text-muted);">' + Utils.escapeHTML(inv.MaHoaDon) + '</div>' +
          '</td>' +
          '<td style="white-space:nowrap;">' + Utils.escapeHTML(inv.NgayXuatHoaDon || '-') + '</td>' +
          '<td class="cell-no-click">' + hsBtnHtml + '</td>' +
          '<td class="money-cell">' + Utils.escapeHTML(formatMoney(inv.GiaTriTruocThue)) + '</td>' +
          '<td class="money-cell money-cell-strong">' + Utils.escapeHTML(formatMoney(inv.TongGiaTriHoaDonSauThue)) + '</td>' +
          '<td><span class="badge ' + getTypeBadgeClass(inv.LoaiHoaDon) + '">' + Utils.escapeHTML(inv.LoaiHoaDon) + '</span></td>' +
          '<td><span class="badge ' + getStatusBadgeClass(inv.TrangThaiHoaDon) + '">' + Utils.escapeHTML(inv.TrangThaiHoaDon) + '</span></td>' +
          '<td class="cell-no-click" style="width:120px;">' +
            '<div class="hsda-row-actions">' +
              '<button type="button" class="btn-sm-outline" data-edit-inv="' + Utils.escapeHTML(inv.MaHoaDon) + '">Sửa</button>' +
              '<button type="button" class="btn-sm-danger" data-del-inv="' + Utils.escapeHTML(inv.MaHoaDon) + '">Xoá</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Mã số hoá đơn</th>' +
            '<th>Ngày xuất HĐ</th>' +
            '<th>Hồ sơ dự án</th>' +
            '<th>Giá trị trước thuế</th>' +
            '<th>Tổng giá trị sau thuế</th>' +
            '<th>Loại hoá đơn</th>' +
            '<th>Trạng thái</th>' +
            '<th>Thao tác</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-open-inv');
        const found = allInvoices.find(function (i) { return i.MaHoaDon === code; });
        if (found) openDetailPage(found);
      });
    });

    wrap.querySelectorAll('td.cell-no-click').forEach(function (td) {
      td.addEventListener('click', function (e) { e.stopPropagation(); });
    });

    wrap.querySelectorAll('[data-open-hs]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        openHoSoPopup(btn.getAttribute('data-open-hs'));
      });
    });

    wrap.querySelectorAll('[data-edit-inv]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-edit-inv');
        const found = allInvoices.find(function (i) { return i.MaHoaDon === code; });
        if (found) openFormModal(found, false);
      });
    });

    wrap.querySelectorAll('[data-del-inv]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-del-inv');
        const found = allInvoices.find(function (i) { return i.MaHoaDon === code; });
        if (found) openDeleteConfirm(found);
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' hoá đơn</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="hd-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="hd-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('hd-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; paintListContent(); }
      });
      document.getElementById('hd-next').addEventListener('click', function () {
        if (currentPage < totalPages) { currentPage++; paintListContent(); }
      });
    }
  }

  /* =========================================================
   * MÀN HÌNH 2: TRANG CHI TIẾT HOÁ ĐƠN (LAYOUT 50/50 + PREVIEW PHẢI)
   * ========================================================= */
  function openDetailPage(inv) {
    detailInvoiceCode = inv.MaHoaDon;
    const isBanRa = currentKind === 'banRa';
    const safeFileUrl = Utils.sanitizeUrl(inv.FileHoaDon);
    const hsObj = inv.MaHoSoDuAn ? hoSoMap[inv.MaHoSoDuAn] : null;
    const hsLabel = inv.MaHoSoDuAn
      ? (inv.MaHoSoDuAn + (inv.MaSoHoSo ? ' (' + inv.MaSoHoSo + ')' : ''))
      : '';

    const vatDiff = (Number(inv.TongGiaTriHoaDonSauThue) || 0) - (Number(inv.GiaTriTruocThue) || 0);

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="hsda-header-bar">' +
          '<button type="button" class="hsda-back-btn" id="hd-dt-back">← Danh sách ' + Utils.escapeHTML(getKindLabel().toLowerCase()) + '</button>' +
          '<div class="toolbar-right">' +
            '<button type="button" class="btn-outline-danger" id="hd-dt-del">Xoá hoá đơn</button>' +
            '<button type="button" class="btn-primary" id="hd-dt-edit">Chỉnh sửa hoá đơn</button>' +
          '</div>' +
        '</div>' +

        '<div class="hd-detail-split">' +
          '<!-- NỬA BÊN TRÁI: THÔNG TIN CHI TIẾT HOÁ ĐƠN -->' +
          '<div class="hsda-detail-info-card">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--border-light);">' +
              '<div>' +
                '<div class="code-text" style="font-size:12px;">' + Utils.escapeHTML(inv.MaHoaDon) + '</div>' +
                '<h3 style="font-size:20px;color:var(--text-main);">Số HĐ: ' + Utils.escapeHTML(inv.MaSoHoaDon) + '</h3>' +
              '</div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                '<span class="badge ' + (isBanRa ? 'badge-info' : 'badge-orange') + '">' + (isBanRa ? 'Bán ra' : 'Mua vào') + '</span>' +
                '<span class="badge ' + getStatusBadgeClass(inv.TrangThaiHoaDon) + '">' + Utils.escapeHTML(inv.TrangThaiHoaDon) + '</span>' +
              '</div>' +
            '</div>' +

            '<!-- Cụm giá trị hoá đơn -->' +
            '<div class="hd-detail-money-grid">' +
              '<div class="hd-detail-money-item">' +
                '<span>Giá trị trước thuế</span>' +
                '<strong>' + Utils.escapeHTML(formatMoney(inv.GiaTriTruocThue)) + '</strong>' +
              '</div>' +
              '<div class="hd-detail-money-item primary">' +
                '<span>Tổng giá trị sau thuế</span>' +
                '<strong>' + Utils.escapeHTML(formatMoney(inv.TongGiaTriHoaDonSauThue)) + '</strong>' +
              '</div>' +
            '</div>' +

            '<div class="hsda-info-grid">' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">' + (isBanRa ? 'Mã hoá đơn bán ra' : 'Mã hoá đơn mua vào') + '</span>' +
                '<span class="hsda-info-value code-text">' + Utils.escapeHTML(inv.MaHoaDon) + '</span>' +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">Ngày xuất hoá đơn</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(inv.NgayXuatHoaDon || '-') + '</span>' +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">Loại hoá đơn</span>' +
                '<span class="hsda-info-value"><span class="badge ' + getTypeBadgeClass(inv.LoaiHoaDon) + '">' + Utils.escapeHTML(inv.LoaiHoaDon) + '</span></span>' +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">Chênh lệch thuế (Ước tính)</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(formatMoney(Math.max(0, vatDiff))) + '</span>' +
              '</div>' +
              '<div class="hsda-info-item full">' +
                '<span class="hsda-info-label">Hồ sơ dự án liên quan</span>' +
                (hsObj
                  ? '<div><button type="button" class="hd-hs-btn" id="hd-dt-open-hs">' + Utils.escapeHTML(hsLabel) + ' ↗</button></div>'
                  : '<span class="hsda-info-value">' + Utils.escapeHTML(hsLabel || 'Chưa liên kết hồ sơ dự án') + '</span>') +
              '</div>' +
              (inv.MaDuAn
                ? '<div class="hsda-info-item full">' +
                    '<span class="hsda-info-label">Dự án</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(inv.MaDuAn + (inv.TenDuAn ? ' - ' + inv.TenDuAn : '')) + '</span>' +
                  '</div>'
                : '') +
              (inv.TenKhachHangDoiTac
                ? '<div class="hsda-info-item full">' +
                    '<span class="hsda-info-label">Khách hàng / Đối tác (theo hồ sơ)</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(inv.TenKhachHangDoiTac) + '</span>' +
                  '</div>'
                : '') +
              '<div class="hsda-info-item full">' +
                '<span class="hsda-info-label">Tệp hoá đơn đính kèm</span>' +
                (safeFileUrl
                  ? '<a class="hsda-info-link" href="' + safeFileUrl + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Mở File hoá đơn trên Google Drive ↗</a>'
                  : '<span class="muted-note">Chưa tải lên file hoá đơn</span>') +
              '</div>' +
            '</div>' +
          '</div>' +

          '<!-- NỬA BÊN PHẢI: PREVIEW FILE HOÁ ĐƠN -->' +
          '<div class="hsda-preview-card">' +
            '<div class="preview-header">' +
              '<div class="preview-title-wrap">' +
                '<span class="preview-badge">XEM TRƯỚC FILE HOÁ ĐƠN</span>' +
                '<strong>' + Utils.escapeHTML(inv.MaSoHoaDon || inv.MaHoaDon) + '</strong>' +
              '</div>' +
              '<a id="hd-dt-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
            '</div>' +
            '<div id="hd-dt-preview-stage" class="preview-body"></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('hd-dt-back').addEventListener('click', function () {
      detailInvoiceCode = null;
      renderListShell();
      paintListContent();
    });

    document.getElementById('hd-dt-edit').addEventListener('click', function () {
      openFormModal(inv, true);
    });

    document.getElementById('hd-dt-del').addEventListener('click', function () {
      openDeleteConfirm(inv);
    });

    const hsBtn = document.getElementById('hd-dt-open-hs');
    if (hsBtn && hsObj) {
      hsBtn.addEventListener('click', function () {
        openHoSoPopup(inv.MaHoSoDuAn);
      });
    }

    const stageEl = document.getElementById('hd-dt-preview-stage');
    const openTabEl = document.getElementById('hd-dt-open-tab');
    HoaDonModals.renderPreviewIntoStage(
      stageEl,
      openTabEl,
      HoaDonModals.buildUrlPreviewInfo(inv.FileHoaDon),
      inv.MaSoHoaDon || inv.MaHoaDon
    );
  }

  function openFormModal(record, stayInDetail) {
    HoaDonModals.openInvoiceFormModal({
      kind: currentKind,
      record: record,
      hoSoList: hoSoList,
      onSaved: function (savedCode) {
        loadData(stayInDetail ? savedCode : null);
      },
      onDeleted: function () {
        loadData(null);
      }
    });
  }

  function openDeleteConfirm(record) {
    HoaDonModals.confirmDeleteInvoice({
      kind: currentKind,
      record: record,
      onDeleted: function () {
        loadData(null);
      }
    });
  }

  return {
    render: render
  };
})(); 