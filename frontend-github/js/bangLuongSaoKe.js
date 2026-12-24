const BangLuongSaoKeModule = (function () {
  const PAGE_SIZE = 20;

  let containerEl = null;
  let currentKind = 'bangLuong'; // 'bangLuong' | 'saoKe'
  let allRecords = [];
  let txtBankAccounts = null;
  let activeBankTab = '';

  let searchQuery = '';
  let yearFilter = 'ALL';
  let monthFilter = 'ALL';
  let fileFilter = 'ALL';
  let currentPage = 1;

  async function loadBankAccountsFromTxt() {
    if (Array.isArray(txtBankAccounts)) return txtBankAccounts;
    try {
      const res = await fetch('./DS_TaiKhoanNganHang.txt', { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        const lines = text
          .split(/\r?\n/)
          .map(function (l) { return l.trim(); })
          .filter(function (l) { return l !== ''; });
        if (lines.length > 0) {
          txtBankAccounts = lines;
          return txtBankAccounts;
        }
      }
    } catch (e) {
      // Bỏ qua nếu không đọc được file txt
    }
    txtBankAccounts = [];
    return txtBankAccounts;
  }

  function getMergedBankAccounts() {
    const list = Array.isArray(txtBankAccounts) ? txtBankAccounts.slice() : [];
    allRecords.forEach(function (r) {
      const b = String(r.TaiKhoanNganHang || '').trim();
      if (b && list.indexOf(b) === -1) {
        list.push(b);
      }
    });
    return list;
  }

  function extractMonthYearParts(myStr) {
    const m = String(myStr || '').match(/^(\d{2})\/(\d{4})$/);
    if (!m) return { month: '', year: '', sortVal: 0 };
    return {
      month: m[1],
      year: m[2],
      sortVal: parseInt(m[2], 10) * 100 + parseInt(m[1], 10)
    };
  }

  function getAvailableYears() {
    const yearSet = {};
    yearSet[String(new Date().getFullYear())] = true;
    allRecords.forEach(function (r) {
      const parts = extractMonthYearParts(r.MonthYear);
      if (parts.year) yearSet[parts.year] = true;
    });
    return Object.keys(yearSet).sort(function (a, b) {
      return parseInt(b, 10) - parseInt(a, 10);
    });
  }

  async function render(targetEl, kind) {
    containerEl = targetEl;
    currentKind = kind === 'saoKe' ? 'saoKe' : 'bangLuong';
    allRecords = [];
    activeBankTab = '';

    searchQuery = '';
    yearFilter = 'ALL';
    monthFilter = 'ALL';
    fileFilter = 'ALL';
    currentPage = 1;

    if (currentKind === 'saoKe') {
      await loadBankAccountsFromTxt();
    }

    renderShell();
    loadData(null);
  }

  async function loadData(preferredBankTab) {
    const wrap = document.getElementById('blsk-table-wrap');
    if (wrap) {
      wrap.innerHTML = '<div class="table-state">Đang tải danh sách ' +
        (currentKind === 'bangLuong' ? 'Bảng lương' : 'Sao kê ngân hàng') + '...</div>';
    }

    try {
      const res = await ApiClient.request('bangLuongSaoKe.list', { kind: currentKind });
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }

      allRecords = res.data || [];

      if (currentKind === 'saoKe') {
        const banks = getMergedBankAccounts();
        if (preferredBankTab && banks.indexOf(preferredBankTab) !== -1) {
          activeBankTab = preferredBankTab;
        } else if (!activeBankTab || banks.indexOf(activeBankTab) === -1) {
          activeBankTab = banks[0] || '';
        }
      }

      renderShell();
      paintTable();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function renderShell() {
    const isPayroll = currentKind === 'bangLuong';
    const years = getAvailableYears();
    const banks = isPayroll ? [] : getMergedBankAccounts();

    const bankTabsHtml = !isPayroll
      ? '<div class="tabs-bar blsk-tabs-scroll">' +
          (banks.length === 0
            ? '<div class="muted-note" style="padding:8px 0;">Chưa có tài khoản ngân hàng trong DS_TaiKhoanNganHang.txt</div>'
            : banks.map(function (b) {
                const cnt = allRecords.filter(function (r) { return r.TaiKhoanNganHang === b; }).length;
                const isAct = b === activeBankTab;
                return (
                  '<button type="button" class="tab-btn ' + (isAct ? 'active' : '') + '" data-bank-tab="' + Utils.escapeHTML(b) + '">' +
                    '<span>' + Utils.escapeHTML(b) + '</span>' +
                    '<span class="tab-count">' + cnt + '</span>' +
                  '</button>'
                );
              }).join('')) +
        '</div>'
      : '';

    const yearOptsHtml =
      '<option value="ALL" ' + (yearFilter === 'ALL' ? 'selected' : '') + '>Tất cả các năm</option>' +
      years.map(function (y) {
        return '<option value="' + Utils.escapeHTML(y) + '" ' + (yearFilter === y ? 'selected' : '') + '>Năm ' + Utils.escapeHTML(y) + '</option>';
      }).join('');

    const monthOptsHtml =
      '<option value="ALL" ' + (monthFilter === 'ALL' ? 'selected' : '') + '>Tất cả các tháng</option>' +
      Array.from({ length: 12 }, function (_, idx) {
        const mm = String(idx + 1).padStart(2, '0');
        return '<option value="' + mm + '" ' + (monthFilter === mm ? 'selected' : '') + '>Tháng ' + mm + '</option>';
      }).join('');

    containerEl.innerHTML =
      '<div class="module-shell">' +
        bankTabsHtml +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="blsk-search" class="input-control search-input" style="min-width:290px;" value="' + Utils.escapeHTML(searchQuery) + '" placeholder="' + (isPayroll ? 'Tìm Mã bảng lương, Tháng/Năm, Ghi chú...' : 'Tìm Mã sao kê, Tháng/Năm, Ghi chú...') + '" />' +
            '<select id="blsk-filter-year" class="input-control select-control" style="min-width:135px;">' + yearOptsHtml + '</select>' +
            '<select id="blsk-filter-month" class="input-control select-control" style="min-width:140px;">' + monthOptsHtml + '</select>' +
            '<select id="blsk-filter-file" class="input-control select-control" style="min-width:165px;">' +
              '<option value="ALL" ' + (fileFilter === 'ALL' ? 'selected' : '') + '>Tất cả chứng từ</option>' +
              '<option value="BOTH" ' + (fileFilter === 'BOTH' ? 'selected' : '') + '>Đủ File mềm & File scan</option>' +
              '<option value="MISSING" ' + (fileFilter === 'MISSING' ? 'selected' : '') + '>Còn thiếu tệp</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="blsk-btn-refresh" class="btn-secondary">Làm mới</button>' +
            '<button type="button" id="blsk-btn-add" class="btn-primary">' + (isPayroll ? '+ Thêm bảng lương' : '+ Thêm sao kê') + '</button>' +
          '</div>' +
        '</div>' +

        '<div class="table-card">' +
          '<div id="blsk-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải dữ liệu...</div>' +
          '</div>' +
          '<div id="blsk-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    containerEl.querySelectorAll('[data-bank-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeBankTab = btn.getAttribute('data-bank-tab');
        currentPage = 1;
        containerEl.querySelectorAll('[data-bank-tab]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        paintTable();
      });
    });

    document.getElementById('blsk-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('blsk-filter-year').addEventListener('change', function (e) {
      yearFilter = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('blsk-filter-month').addEventListener('change', function (e) {
      monthFilter = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('blsk-filter-file').addEventListener('change', function (e) {
      fileFilter = e.target.value;
      currentPage = 1;
      paintTable();
    });
    document.getElementById('blsk-btn-refresh').addEventListener('click', function () {
      loadData(activeBankTab);
    });
    document.getElementById('blsk-btn-add').addEventListener('click', function () {
      openFormModal(null);
    });
  }

  function getFilteredRecords() {
    const isPayroll = currentKind === 'bangLuong';
    const q = Utils.removeVietnameseTones(searchQuery);

    const list = allRecords.filter(function (r) {
      if (!isPayroll && activeBankTab && r.TaiKhoanNganHang !== activeBankTab) return false;

      const parts = extractMonthYearParts(r.MonthYear);
      if (yearFilter !== 'ALL' && parts.year !== yearFilter) return false;
      if (monthFilter !== 'ALL' && parts.month !== monthFilter) return false;

      const hasBoth = !!(r.FileMem && r.FileScan);
      if (fileFilter === 'BOTH' && !hasBoth) return false;
      if (fileFilter === 'MISSING' && hasBoth) return false;

      if (!q) return true;
      return (
        Utils.removeVietnameseTones(r.MaRecord).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(r.MonthYear).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(r.TuNgay).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(r.DenNgay).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(r.GhiChu).indexOf(q) !== -1
      );
    });

    // Sắp xếp theo NamThangTinhLuong / ThangSaoKe mới nhất lên đầu
    list.sort(function (a, b) {
      const pA = extractMonthYearParts(a.MonthYear);
      const pB = extractMonthYearParts(b.MonthYear);
      if (pA.sortVal !== pB.sortVal) return pB.sortVal - pA.sortVal;
      return String(b.MaRecord || '').localeCompare(String(a.MaRecord || ''));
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
    const wrap = document.getElementById('blsk-table-wrap');
    const pagBar = document.getElementById('blsk-pagination');
    if (!wrap) return;

    const isPayroll = currentKind === 'bangLuong';
    const filtered = getFilteredRecords();
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      wrap.innerHTML = '<div class="table-state">Chưa có ' + (isPayroll ? 'bảng lương' : 'sao kê') + ' nào phù hợp bộ lọc.</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (r) {
      return (
        '<tr class="clickable-row" data-code="' + Utils.escapeHTML(r.MaRecord) + '">' +
          '<td><strong class="code-text">' + Utils.escapeHTML(r.MaRecord) + '</strong></td>' +
          '<td><span class="blsk-month-pill">' + Utils.escapeHTML(r.MonthYear || '-') + '</span></td>' +
          '<td style="white-space:nowrap;">' + Utils.escapeHTML(r.TuNgay || '-') + '</td>' +
          '<td style="white-space:nowrap;">' + Utils.escapeHTML(r.DenNgay || '-') + '</td>' +
          '<td class="cell-no-click">' + renderFileBadgesHtml(r) + '</td>' +
          '<td class="blsk-note-cell" title="' + Utils.escapeHTML(r.GhiChu || '') + '">' + Utils.escapeHTML(r.GhiChu || '-') + '</td>' +
          '<td class="cell-no-click" style="width:125px;">' +
            '<div class="hsda-row-actions">' +
              '<button type="button" class="btn-sm-outline" data-edit-rec="' + Utils.escapeHTML(r.MaRecord) + '">Sửa</button>' +
              '<button type="button" class="btn-sm-danger" data-del-rec="' + Utils.escapeHTML(r.MaRecord) + '">Xoá</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>' + (isPayroll ? 'Mã bảng lương' : 'Mã sao kê') + '</th>' +
            '<th>' + (isPayroll ? 'Tháng tính lương' : 'Tháng sao kê') + '</th>' +
            '<th>Từ ngày</th>' +
            '<th>Đến ngày</th>' +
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
        const found = allRecords.find(function (r) { return r.MaRecord === code; });
        if (found) openFormModal(found);
      });
    });

    wrap.querySelectorAll('td.cell-no-click').forEach(function (td) {
      td.addEventListener('click', function (e) { e.stopPropagation(); });
    });

    wrap.querySelectorAll('[data-edit-rec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-edit-rec');
        const found = allRecords.find(function (r) { return r.MaRecord === code; });
        if (found) openFormModal(found);
      });
    });

    wrap.querySelectorAll('[data-del-rec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-del-rec');
        const found = allRecords.find(function (r) { return r.MaRecord === code; });
        if (found) {
          BangLuongSaoKeModals.confirmDelete({
            kind: currentKind,
            record: found,
            onDeleted: function () { loadData(activeBankTab); }
          });
        }
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' bản ghi</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="blsk-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="blsk-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('blsk-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; paintTable(); }
      });
      document.getElementById('blsk-next').addEventListener('click', function () {
        if (currentPage < totalPages) { currentPage++; paintTable(); }
      });
    }
  }

  function openFormModal(record) {
    BangLuongSaoKeModals.openFormModal({
      kind: currentKind,
      record: record,
      bankAccounts: currentKind === 'saoKe' ? getMergedBankAccounts() : [],
      defaultBankAccount: activeBankTab,
      onSaved: function (savedBank) {
        if (!record) currentPage = 1;
        loadData(savedBank || activeBankTab);
      },
      onDeleted: function () {
        loadData(activeBankTab);
      }
    });
  }

  return {
    render: render
  };
})();