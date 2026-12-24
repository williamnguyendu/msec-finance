const NamTaiChinhModule = (function () {
  let allRecords = [];
  let searchQuery = '';
  let statusFilter = 'ALL';
  let containerEl = null;

  function render(targetEl) {
    containerEl = targetEl;
    searchQuery = '';
    statusFilter = 'ALL';

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="ntc-search" class="input-control search-input" placeholder="Tìm theo Mã hoặc Tên năm tài chính..." />' +
            '<select id="ntc-filter-status" class="input-control select-control">' +
              '<option value="ALL">Tất cả trạng thái</option>' +
              '<option value="Đang sử dụng">Đang sử dụng</option>' +
              '<option value="Đang khoá">Đang khoá</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="ntc-btn-refresh" class="btn-secondary">Làm mới</button>' +
            '<button type="button" id="ntc-btn-add" class="btn-primary">+ Thêm năm tài chính</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-card">' +
          '<div id="ntc-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải dữ liệu Năm tài chính...</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('ntc-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      renderTable();
    });

    document.getElementById('ntc-filter-status').addEventListener('change', function (e) {
      statusFilter = e.target.value;
      renderTable();
    });

    document.getElementById('ntc-btn-refresh').addEventListener('click', loadData);
    document.getElementById('ntc-btn-add').addEventListener('click', function () {
      openFormModal(null);
    });

    loadData();
  }

  async function loadData() {
    const wrap = document.getElementById('ntc-table-wrap');
    if (wrap) wrap.innerHTML = '<div class="table-state">Đang tải dữ liệu...</div>';

    try {
      const res = await ApiClient.request('namTaiChinh.list', {});
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }
      allRecords = res.data || [];
      renderTable();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function renderTable() {
    const wrap = document.getElementById('ntc-table-wrap');
    if (!wrap) return;

    const q = Utils.removeVietnameseTones(searchQuery);
    const filtered = allRecords.filter(function (item) {
      const matchStatus = statusFilter === 'ALL' || item.TrangThaiSuDung === statusFilter;
      if (!matchStatus) return false;
      if (!q) return true;
      const ma = Utils.removeVietnameseTones(item.MaNamTaiChinh);
      const ten = Utils.removeVietnameseTones(item.TenNamTaiChinh);
      return ma.indexOf(q) !== -1 || ten.indexOf(q) !== -1;
    });

    if (filtered.length === 0) {
      wrap.innerHTML = '<div class="table-state">Không có dữ liệu năm tài chính phù hợp.</div>';
      return;
    }

    const rowsHtml = filtered.map(function (item) {
      const isActive = item.TrangThaiSuDung === 'Đang sử dụng';
      const badgeClass = isActive ? 'badge-success' : 'badge-muted';
      return (
        '<tr class="clickable-row" data-code="' + Utils.escapeHTML(item.MaNamTaiChinh) + '">' +
          '<td><strong class="code-text">' + Utils.escapeHTML(item.MaNamTaiChinh) + '</strong></td>' +
          '<td>' + Utils.escapeHTML(item.TenNamTaiChinh) + '</td>' +
          '<td>' + Utils.escapeHTML(item.TuNgay) + '</td>' +
          '<td>' + Utils.escapeHTML(item.DenNgay) + '</td>' +
          '<td><span class="badge ' + badgeClass + '">' + Utils.escapeHTML(item.TrangThaiSuDung) + '</span></td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Mã năm tài chính</th>' +
            '<th>Tên năm tài chính</th>' +
            '<th>Từ ngày</th>' +
            '<th>Đến ngày</th>' +
            '<th>Trạng thái sử dụng</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-code');
        const found = allRecords.find(function (r) { return r.MaNamTaiChinh === code; });
        if (found) openFormModal(found);
      });
    });
  }

  function closeDynamicModal() {
    const root = document.getElementById('dynamic-modal-root');
    if (root) root.innerHTML = '';
  }

  function openFormModal(record) {
    const isEdit = !!record;
    const root = document.getElementById('dynamic-modal-root');

    const maVal = isEdit ? Utils.escapeHTML(record.MaNamTaiChinh) : 'Tự động sinh (NTC...)';
    const tenVal = isEdit ? Utils.escapeHTML(record.TenNamTaiChinh) : '';
    const tuIso = isEdit ? Utils.ddmmyyyyToIso(record.TuNgay) : '';
    const denIso = isEdit ? Utils.ddmmyyyyToIso(record.DenNgay) : '';
    const isActive = isEdit ? (record.TrangThaiSuDung === 'Đang sử dụng') : true;

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + (isEdit ? 'Chi tiết & Chỉnh sửa Năm tài chính' : 'Thêm mới Năm tài chính') + '</h3>' +
            '<button type="button" class="modal-x-btn" id="ntc-modal-x">✕</button>' +
          '</div>' +
          '<div id="ntc-form-alert" class="alert alert-error hidden"></div>' +
          '<form id="ntc-form">' +
            '<div class="form-group">' +
              '<label>Mã năm tài chính</label>' +
              '<input type="text" value="' + maVal + '" disabled class="input-disabled" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label for="ntc-ten">Tên năm tài chính <span class="req">*</span></label>' +
              '<input type="text" id="ntc-ten" value="' + tenVal + '" placeholder="Ví dụ: Năm tài chính 2026" required />' +
            '</div>' +
            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label for="ntc-tungay">Từ ngày <span class="req">*</span></label>' +
                '<input type="date" id="ntc-tungay" value="' + tuIso + '" required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="ntc-denngay">Đến ngày <span class="req">*</span></label>' +
                '<input type="date" id="ntc-denngay" value="' + denIso + '" required />' +
              '</div>' +
            '</div>' +
            '<div class="form-group">' +
              '<label>Trạng thái sử dụng</label>' +
              '<label class="toggle-wrap">' +
                '<input type="checkbox" id="ntc-status-toggle" ' + (isActive ? 'checked' : '') + ' />' +
                '<span class="toggle-slider"></span>' +
                '<span id="ntc-status-label" class="toggle-text">' + (isActive ? 'Đang sử dụng' : 'Đang khoá') + '</span>' +
              '</label>' +
            '</div>' +
            '<div class="modal-footer modal-footer-between">' +
              (isEdit
                ? '<button type="button" id="ntc-btn-delete" class="btn-outline-danger">Xoá năm tài chính</button>'
                : '<span></span>') +
              '<div class="modal-actions">' +
                '<button type="button" id="ntc-btn-cancel" class="btn-secondary">Huỷ</button>' +
                '<button type="submit" id="ntc-btn-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Tạo mới') + '</button>' +
              '</div>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    const tuInput = document.getElementById('ntc-tungay');
    const denInput = document.getElementById('ntc-denngay');
    const toggle = document.getElementById('ntc-status-toggle');
    const statusLabel = document.getElementById('ntc-status-label');
    const formAlert = document.getElementById('ntc-form-alert');

    // Tự động gợi ý Đến ngày = 31/12/YYYY khi chọn Từ ngày
    tuInput.addEventListener('change', function () {
      const val = tuInput.value;
      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        const year = val.substring(0, 4);
        denInput.value = year + '-12-31';
      }
    });

    toggle.addEventListener('change', function () {
      statusLabel.textContent = toggle.checked ? 'Đang sử dụng' : 'Đang khoá';
    });

    document.getElementById('ntc-modal-x').addEventListener('click', closeDynamicModal);
    document.getElementById('ntc-btn-cancel').addEventListener('click', closeDynamicModal);

    if (isEdit) {
      document.getElementById('ntc-btn-delete').addEventListener('click', function () {
        openDeleteConfirmModal(record);
      });
    }

    document.getElementById('ntc-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      formAlert.classList.add('hidden');

      const ten = document.getElementById('ntc-ten').value.trim();
      const tuVal = tuInput.value;
      const denVal = denInput.value;
      const trangThai = toggle.checked ? 'Đang sử dụng' : 'Đang khoá';

      if (!ten) {
        formAlert.textContent = 'Vui lòng nhập Tên năm tài chính.';
        formAlert.classList.remove('hidden');
        return;
      }
      if (!tuVal || !denVal) {
        formAlert.textContent = 'Vui lòng chọn đầy đủ Từ ngày và Đến ngày.';
        formAlert.classList.remove('hidden');
        return;
      }
      if (denVal < tuVal) {
        formAlert.textContent = 'Đến ngày không được nhỏ hơn Từ ngày.';
        formAlert.classList.remove('hidden');
        return;
      }

      const saveBtn = document.getElementById('ntc-btn-save');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu...';

      try {
        const action = isEdit ? 'namTaiChinh.update' : 'namTaiChinh.create';
        const payload = {
          TenNamTaiChinh: ten,
          TuNgay: Utils.isoToDdmmyyyy(tuVal),
          DenNgay: Utils.isoToDdmmyyyy(denVal),
          TrangThaiSuDung: trangThai
        };
        if (isEdit) payload.MaNamTaiChinh = record.MaNamTaiChinh;

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          formAlert.textContent = res.message || 'Thao tác thất bại.';
          formAlert.classList.remove('hidden');
          return;
        }

        closeDynamicModal();
        Utils.showToast(res.message || 'Đã lưu thành công.', 'success');
        loadData();
      } catch (err) {
        formAlert.textContent = 'Lỗi kết nối: ' + err.message;
        formAlert.classList.remove('hidden');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo mới';
      }
    });
  }

  /**
   * Modal xác nhận xoá Năm tài chính bằng Mật khẩu tài khoản đang đăng nhập
   */
  function openDeleteConfirmModal(record) {
    const root = document.getElementById('dynamic-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3 class="text-danger">Xác nhận xoá Năm tài chính</h3>' +
            '<button type="button" class="modal-x-btn" id="ntc-del-x">✕</button>' +
          '</div>' +
          '<p class="modal-desc">Bạn sắp xoá năm tài chính <strong>' +
            Utils.escapeHTML(record.MaNamTaiChinh) + ' - ' + Utils.escapeHTML(record.TenNamTaiChinh) +
          '</strong>. Nhập mật khẩu tài khoản của bạn để xác nhận:</p>' +
          '<div id="ntc-del-alert" class="alert alert-error hidden"></div>' +
          '<form id="ntc-del-form">' +
            '<div class="form-group">' +
              '<label for="ntc-del-pwd">Mật khẩu xác nhận <span class="req">*</span></label>' +
              '<input type="password" id="ntc-del-pwd" placeholder="Nhập mật khẩu hiện tại" autocomplete="new-password" required />' +
            '</div>' +
            '<div class="modal-footer">' +
              '<div class="modal-actions">' +
                '<button type="button" id="ntc-del-cancel" class="btn-secondary">Quay lại</button>' +
                '<button type="submit" id="ntc-del-confirm" class="btn-danger">Xác nhận xoá</button>' +
              '</div>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    document.getElementById('ntc-del-x').addEventListener('click', closeDynamicModal);
    document.getElementById('ntc-del-cancel').addEventListener('click', function () {
      openFormModal(record);
    });

    document.getElementById('ntc-del-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const alertEl = document.getElementById('ntc-del-alert');
      alertEl.classList.add('hidden');

      const pwd = document.getElementById('ntc-del-pwd').value;
      if (!pwd) {
        alertEl.textContent = 'Vui lòng nhập mật khẩu.';
        alertEl.classList.remove('hidden');
        return;
      }

      const btn = document.getElementById('ntc-del-confirm');
      btn.disabled = true;
      btn.textContent = 'Đang xử lý...';

      try {
        const res = await ApiClient.request('namTaiChinh.delete', {
          MaNamTaiChinh: record.MaNamTaiChinh,
          password: pwd
        });

        if (!res.ok) {
          alertEl.textContent = res.message || 'Không thể xoá năm tài chính.';
          alertEl.classList.remove('hidden');
          return;
        }

        closeDynamicModal();
        Utils.showToast(res.message || 'Đã xoá thành công.', 'success');
        loadData();
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Xác nhận xoá';
      }
    });
  }

  return {
    render: render
  };
})();