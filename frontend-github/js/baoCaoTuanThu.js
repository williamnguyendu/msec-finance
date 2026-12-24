const BaoCaoTuanThuModule = (function () {
  const PAGE_SIZE = 20;

  const REPORT_META = {
    BaoCaoQTThueGTGT: {
      title: 'Báo cáo quyết toán Thuế Giá trị gia tăng',
      shortTitle: 'Thuế GTGT',
      prefix: 'BCQTTGTGT',
      maxFileMB: 20,
      kyPlaceholder: 'Ví dụ: Quý 4/2026 hoặc Tháng 12/2026'
    },
    BaoCaoQTThueTNCN: {
      title: 'Báo cáo quyết toán Thuế Thu nhập cá nhân',
      shortTitle: 'Thuế TNCN',
      prefix: 'BCQTTNCN',
      maxFileMB: 10,
      kyPlaceholder: 'Ví dụ: Quý 4/2026 hoặc Quyết toán năm 2026'
    },
    BaoCaoQTThueTNDN: {
      title: 'Báo cáo quyết toán Thuế Thu nhập doanh nghiệp',
      shortTitle: 'Thuế TNDN',
      prefix: 'BCQTTNDN',
      maxFileMB: 20,
      kyPlaceholder: 'Ví dụ: Tạm tính Quý 4/2026 hoặc Quyết toán năm 2026'
    }
  };

  let containerEl = null;
  let currentReportKey = 'BaoCaoQTThueGTGT';
  let allRecords = [];
  let maxFileBytes = 20 * 1024 * 1024;

  let searchQuery = '';
  let yearFilter = 'ALL';
  let fileFilter = 'ALL';
  let dateFrom = '';
  let dateTo = '';
  let currentPage = 1;

  function getMeta() {
    return REPORT_META[currentReportKey] || REPORT_META.BaoCaoQTThueGTGT;
  }

  function extractYear(dateVN) {
    const m = String(dateVN || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? m[3] : '';
  }

  function getAvailableYears() {
    const yearSet = {};
    yearSet[String(new Date().getFullYear())] = true;
    allRecords.forEach(function (r) {
      const y = extractYear(r.NgayBaoCao);
      if (y) yearSet[y] = true;
    });
    return Object.keys(yearSet).sort(function (a, b) {
      return parseInt(b, 10) - parseInt(a, 10);
    });
  }

  function resetFilters() {
    searchQuery = '';
    yearFilter = 'ALL';
    fileFilter = 'ALL';
    dateFrom = '';
    dateTo = '';
    currentPage = 1;
  }

  function render(targetEl, reportKey) {
    containerEl = targetEl;
    currentReportKey = REPORT_META[reportKey] ? reportKey : 'BaoCaoQTThueGTGT';
    allRecords = [];
    maxFileBytes = getMeta().maxFileMB * 1024 * 1024;
    resetFilters();

    renderShell();
    loadData();
  }

  async function loadData() {
    const wrap = document.getElementById('bctt-table-wrap');
    if (wrap) {
      wrap.innerHTML = '<div class="table-state">Đang tải danh sách ' + Utils.escapeHTML(getMeta().title) + '...</div>';
    }

    try {
      const res = await ApiClient.request('baoCaoTuanThu.list', { reportKey: currentReportKey });
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }

      const d = res.data || {};
      allRecords = d.items || [];
      if (d.maxFileBytes) maxFileBytes = d.maxFileBytes;

      renderShell();
      paintTable();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function renderShell() {
    const meta = getMeta();
    const years = getAvailableYears();
    const yearOptsHtml =
      '<option value="ALL" ' + (yearFilter === 'ALL' ? 'selected' : '') + '>Tất cả các năm</option>' +
      years.map(function (y) {
        return '<option value="' + Utils.escapeHTML(y) + '" ' + (yearFilter === y ? 'selected' : '') + '>Năm ' + Utils.escapeHTML(y) + '</option>';
      }).join('');

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="hsda-filter-box">' +
          '<div class="hsda-filter-row">' +
            '<div class="toolbar-left">' +
              '<input type="text" id="bctt-search" class="input-control search-input" style="min-width:300px;" value="' + Utils.escapeHTML(searchQuery) + '" placeholder="Tìm Mã báo cáo, Kỳ báo cáo, Ghi chú..." />' +
              '<select id="bctt-filter-year" class="input-control select-control" style="min-width:135px;">' + yearOptsHtml + '</select>' +
              '<select id="bctt-filter-file" class="input-control select-control" style="min-width:165px;">' +
                '<option value="ALL" ' + (fileFilter === 'ALL' ? 'selected' : '') + '>Tất cả chứng từ</option>' +
                '<option value="BOTH" ' + (fileFilter === 'BOTH' ? 'selected' : '') + '>Đủ File mềm & File scan</option>' +
                '<option value="MISSING" ' + (fileFilter === 'MISSING' ? 'selected' : '') + '>Còn thiếu tệp</option>' +
              '</select>' +
            '</div>' +
            '<div class="toolbar-right">' +
              '<button type="button" id="bctt-btn-refresh" class="btn-secondary">Làm mới</button>' +
              '<button type="button" id="bctt-btn-add" class="btn-primary">+ Thêm báo cáo</button>' +
            '</div>' +
          '</div>' +
          '<div class="hsda-filter-row" style="justify-content:space-between;">' +
            '<div class="hsda-date-filter-group">' +
              '<span>Ngày báo cáo:</span>' +
              '<input type="date" id="bctt-date-from" value="' + Utils.escapeHTML(dateFrom) + '" title="Từ ngày báo cáo" />' +
              '<span>→</span>' +
              '<input type="date" id="bctt-date-to" value="' + Utils.escapeHTML(dateTo) + '" title="Đến ngày báo cáo" />' +
            '</div>' +
            '<button type="button" id="bctt-btn-clear" class="btn-secondary" style="height:34px;padding:0 12px;font-size:12.5px;">Xoá lọc</button>' +
          '</div>' +
        '</div>' +

        '<div class="table-card">' +
          '<div id="bctt-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải dữ liệu...</div>' +
          '</div>' +
          '<div id="bctt-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    document.getElementById('bctt-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('bctt-filter-year').addEventListener('change', function (e) {
      yearFilter = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('bctt-filter-file').addEventListener('change', function (e) {
      fileFilter = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('bctt-date-from').addEventListener('change', function (e) {
      dateFrom = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('bctt-date-to').addEventListener('change', function (e) {
      dateTo = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('bctt-btn-clear').addEventListener('click', function () {
      resetFilters();
      renderShell();
      paintTable();
    });
    document.getElementById('bctt-btn-refresh').addEventListener('click', loadData);
    document.getElementById('bctt-btn-add').addEventListener('click', function () {
      openFormModal(null);
    });
  }

  function getFilteredRecords() {
    const q = Utils.removeVietnameseTones(searchQuery);

    const list = allRecords.filter(function (r) {
      const y = extractYear(r.NgayBaoCao);
      if (yearFilter !== 'ALL' && y !== yearFilter) return false;

      if (dateFrom || dateTo) {
        const iso = Utils.ddmmyyyyToIso(r.NgayBaoCao);
        if (!iso) return false;
        if (dateFrom && iso < dateFrom) return false;
        if (dateTo && iso > dateTo) return false;
      }

      const hasBoth = !!(r.FileMem && r.FileScan);
      if (fileFilter === 'BOTH' && !hasBoth) return false;
      if (fileFilter === 'MISSING' && hasBoth) return false;

      if (!q) return true;
      return (
        Utils.removeVietnameseTones(r.MaBaoCao).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(r.KyBaoCao).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(r.NgayBaoCao).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(r.GhiChu).indexOf(q) !== -1
      );
    });

    // Sắp xếp theo NgayBaoCao lớn nhất lên đầu
    list.sort(function (a, b) {
      const isoA = Utils.ddmmyyyyToIso(a.NgayBaoCao) || '0000-00-00';
      const isoB = Utils.ddmmyyyyToIso(b.NgayBaoCao) || '0000-00-00';
      const cmp = isoB.localeCompare(isoA);
      if (cmp !== 0) return cmp;
      return String(b.MaBaoCao || '').localeCompare(String(a.MaBaoCao || ''));
    });

    return list;
  }

  function renderFileBadgesHtml(rec) {
    const safeMem = Utils.sanitizeUrl(rec.FileMem);
    const safeScan = Utils.sanitizeUrl(rec.FileScan);

    const memBadge = safeMem
      ? '<a class="blsk-file-badge has-file" href="' + safeMem + '" target="_blank" rel="noopener noreferrer" title="Mở File mềm">File mềm ↗</a>'
      : '<span class="blsk-file-badge no-file">Thiếu mềm</span>';

    const scanBadge = safeScan
      ? '<a class="blsk-file-badge has-file" href="' + safeScan + '" target="_blank" rel="noopener noreferrer" title="Mở File scan">File scan ↗</a>'
      : '<span class="blsk-file-badge no-file">Thiếu scan</span>';

    return '<div class="blsk-file-badges">' + memBadge + scanBadge + '</div>';
  }

  function paintTable() {
    const wrap = document.getElementById('bctt-table-wrap');
    const pagBar = document.getElementById('bctt-pagination');
    if (!wrap) return;

    const filtered = getFilteredRecords();
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      wrap.innerHTML = '<div class="table-state">Chưa có báo cáo ' + Utils.escapeHTML(getMeta().shortTitle) + ' nào phù hợp bộ lọc.</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (r) {
      return (
        '<tr class="clickable-row" data-code="' + Utils.escapeHTML(r.MaBaoCao) + '">' +
          '<td><strong class="code-text">' + Utils.escapeHTML(r.MaBaoCao) + '</strong></td>' +
          '<td><span class="blsk-month-pill">' + Utils.escapeHTML(r.KyBaoCao || '-') + '</span></td>' +
          '<td style="white-space:nowrap;font-weight:600;">' + Utils.escapeHTML(r.NgayBaoCao || '-') + '</td>' +
          '<td class="cell-no-click">' + renderFileBadgesHtml(r) + '</td>' +
          '<td class="blsk-note-cell" title="' + Utils.escapeHTML(r.GhiChu || '') + '">' + Utils.escapeHTML(r.GhiChu || '-') + '</td>' +
          '<td class="cell-no-click" style="width:125px;">' +
            '<div class="hsda-row-actions">' +
              '<button type="button" class="btn-sm-outline" data-edit-rec="' + Utils.escapeHTML(r.MaBaoCao) + '">Sửa</button>' +
              '<button type="button" class="btn-sm-danger" data-del-rec="' + Utils.escapeHTML(r.MaBaoCao) + '">Xoá</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Mã báo cáo</th>' +
            '<th>Kỳ báo cáo</th>' +
            '<th>Ngày báo cáo</th>' +
            '<th>Chứng từ</th>' +
            '<th>Ghi chú</th>' +
            '<th>Thao tác</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-code');
        const found = allRecords.find(function (r) { return r.MaBaoCao === code; });
        if (found) openFormModal(found);
      });
    });

    wrap.querySelectorAll('td.cell-no-click').forEach(function (td) {
      td.addEventListener('click', function (e) { e.stopPropagation(); });
    });

    wrap.querySelectorAll('[data-edit-rec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-edit-rec');
        const found = allRecords.find(function (r) { return r.MaBaoCao === code; });
        if (found) openFormModal(found);
      });
    });

    wrap.querySelectorAll('[data-del-rec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-del-rec');
        const found = allRecords.find(function (r) { return r.MaBaoCao === code; });
        if (found) {
          BaoCaoTuanThuModals.confirmDelete({
            reportKey: currentReportKey,
            meta: getMeta(),
            record: found,
            onDeleted: loadData
          });
        }
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' báo cáo</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="bctt-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="bctt-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('bctt-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; paintTable(); }
      });
      document.getElementById('bctt-next').addEventListener('click', function () {
        if (currentPage < totalPages) { currentPage++; paintTable(); }
      });
    }
  }

  function openFormModal(record) {
    BaoCaoTuanThuModals.openFormModal({
      reportKey: currentReportKey,
      meta: getMeta(),
      maxFileBytes: maxFileBytes,
      record: record,
      onSaved: function () {
        if (!record) currentPage = 1;
        loadData();
      },
      onDeleted: loadData
    });
  }

  return {
    render: render
  };
})();