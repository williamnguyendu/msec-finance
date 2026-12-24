const KhachHangDoiTacModule = (function () {
  const PAGE_SIZE = 20;
  const LOAI_KHDT_OPTIONS = ['Khách hàng', 'Đối tác', 'Cả hai'];
  const LOAI_PHAP_NHAN_OPTIONS = ['Doanh nghiệp', 'Cá nhân'];

  let allRecords = [];
  let searchQuery = '';
  let statusFilter = 'ALL';
  let loaiKHDTFilter = 'ALL';
  let loaiPhapNhanFilter = 'ALL';
  let currentPage = 1;
  let containerEl = null;

  function isValidPhone(phone) {
    const s = String(phone || '').trim();
    if (!s) return true;
    const compact = s.replace(/[\s.\-()]/g, '');
    return /^(0\d{9,10}|\+?84\d{9,10}|1[89]00\d{4,6}|\+\d{8,15})$/.test(compact);
  }

  function isValidEmail(email) {
    const s = String(email || '').trim();
    if (!s) return true;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  }

  function getLoaiKHDTBadge(loai) {
    if (loai === 'Khách hàng') return 'badge-info';
    if (loai === 'Đối tác') return 'badge-orange';
    return 'badge-warning';
  }

  function render(targetEl) {
    containerEl = targetEl;
    searchQuery = '';
    statusFilter = 'ALL';
    loaiKHDTFilter = 'ALL';
    loaiPhapNhanFilter = 'ALL';
    currentPage = 1;

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="khdt-search" class="input-control search-input" placeholder="Tìm theo Tên khách hàng/đối tác hoặc Mã số thuế..." />' +
            '<select id="khdt-filter-loai" class="input-control select-control">' +
              '<option value="ALL">Tất cả loại KH/ĐT</option>' +
              '<option value="Khách hàng">Khách hàng</option>' +
              '<option value="Đối tác">Đối tác</option>' +
              '<option value="Cả hai">Cả hai</option>' +
            '</select>' +
            '<select id="khdt-filter-phapnhan" class="input-control select-control">' +
              '<option value="ALL">Tất cả pháp nhân</option>' +
              '<option value="Doanh nghiệp">Doanh nghiệp</option>' +
              '<option value="Cá nhân">Cá nhân</option>' +
            '</select>' +
            '<select id="khdt-filter-status" class="input-control select-control">' +
              '<option value="ALL">Tất cả trạng thái</option>' +
              '<option value="Đang sử dụng">Đang sử dụng</option>' +
              '<option value="Ngừng sử dụng">Ngừng sử dụng</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="khdt-btn-refresh" class="btn-secondary">Làm mới</button>' +
            '<button type="button" id="khdt-btn-add" class="btn-primary">+ Thêm khách hàng - đối tác</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-card">' +
          '<div id="khdt-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải danh sách Khách hàng - Đối tác...</div>' +
          '</div>' +
          '<div id="khdt-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    document.getElementById('khdt-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('khdt-filter-loai').addEventListener('change', function (e) {
      loaiKHDTFilter = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('khdt-filter-phapnhan').addEventListener('change', function (e) {
      loaiPhapNhanFilter = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('khdt-filter-status').addEventListener('change', function (e) {
      statusFilter = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('khdt-btn-refresh').addEventListener('click', loadData);
    document.getElementById('khdt-btn-add').addEventListener('click', function () {
      openFormModal(null);
    });

    loadData();
  }

  async function loadData() {
    const wrap = document.getElementById('khdt-table-wrap');
    if (wrap) wrap.innerHTML = '<div class="table-state">Đang tải dữ liệu...</div>';

    try {
      const res = await ApiClient.request('khachHangDoiTac.list', {});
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

  function getFilteredRecords() {
    const q = Utils.removeVietnameseTones(searchQuery);

    return allRecords.filter(function (item) {
      if (statusFilter !== 'ALL' && item.TrangThai !== statusFilter) return false;
      if (loaiKHDTFilter !== 'ALL' && item.LoaiKHDT !== loaiKHDTFilter) return false;
      if (loaiPhapNhanFilter !== 'ALL' && item.LoaiPhapNhap !== loaiPhapNhanFilter) return false;

      if (!q) return true;
      const ten = Utils.removeVietnameseTones(item.TenKhachHangDoiTac);
      const mst = Utils.removeVietnameseTones(item.MaSoThue);
      return ten.indexOf(q) !== -1 || mst.indexOf(q) !== -1;
    });
  }

  function renderTable() {
    const wrap = document.getElementById('khdt-table-wrap');
    const pagBar = document.getElementById('khdt-pagination');
    if (!wrap) return;

    const filtered = getFilteredRecords();
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      wrap.innerHTML = '<div class="table-state">Không có khách hàng - đối tác nào phù hợp.</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (item) {
      const isActive = item.TrangThai === 'Đang sử dụng';
      return (
        '<tr class="clickable-row" data-code="' + Utils.escapeHTML(item.MaKhachHangDoiTac) + '">' +
          '<td>' +
            '<div style="font-weight:600;color:var(--text-main);">' + Utils.escapeHTML(item.TenKhachHangDoiTac) + '</div>' +
            '<div class="code-text" style="font-size:11.5px;margin-top:2px;">' + Utils.escapeHTML(item.MaKhachHangDoiTac) + '</div>' +
          '</td>' +
          '<td style="width:140px;"><span class="badge ' + getLoaiKHDTBadge(item.LoaiKHDT) + '">' + Utils.escapeHTML(item.LoaiKHDT) + '</span></td>' +
          '<td style="width:145px;">' + Utils.escapeHTML(item.LoaiPhapNhap) + '</td>' +
          '<td style="width:165px;"><span class="code-text">' + Utils.escapeHTML(item.MaSoThue || '-') + '</span></td>' +
          '<td style="width:150px;"><span class="badge ' + (isActive ? 'badge-success' : 'badge-muted') + '">' + Utils.escapeHTML(item.TrangThai) + '</span></td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Tên khách hàng - đối tác</th>' +
            '<th>Loại KH/ĐT</th>' +
            '<th>Loại pháp nhân</th>' +
            '<th>Mã số thuế</th>' +
            '<th>Trạng thái</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-code');
        const found = allRecords.find(function (r) { return r.MaKhachHangDoiTac === code; });
        if (found) openFormModal(found);
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' bản ghi</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="khdt-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="khdt-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('khdt-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; renderTable(); }
      });
      document.getElementById('khdt-next').addEventListener('click', function () {
        if (currentPage < totalPages) { currentPage++; renderTable(); }
      });
    }
  }

  function closeMainModal() {
    const root = document.getElementById('dynamic-modal-root');
    if (root) root.innerHTML = '';
    closeOverlayModal();
  }

  function closeOverlayModal() {
    const overlay = document.getElementById('picker-modal-root');
    if (overlay) overlay.innerHTML = '';
  }

  function renderChoiceButtons(groupName, options, activeVal) {
    return (
      '<div class="choice-group" data-choice-group="' + groupName + '">' +
        options.map(function (opt) {
          const isSelected = opt === activeVal;
          return (
            '<button type="button" class="choice-btn ' + (isSelected ? 'active' : '') + '" data-value="' + Utils.escapeHTML(opt) + '">' +
              Utils.escapeHTML(opt) +
            '</button>'
          );
        }).join('') +
      '</div>'
    );
  }

  /**
   * Modal Tạo mới / Xem chi tiết & Chỉnh sửa Khách hàng - Đối tác
   */
  function openFormModal(record) {
    const isEdit = !!record;
    const root = document.getElementById('dynamic-modal-root');

    const maVal = isEdit ? record.MaKhachHangDoiTac : 'Tự động sinh (KHDT...)';
    const tenVal = isEdit ? record.TenKhachHangDoiTac : '';
    let selectedLoaiKHDT = isEdit ? (record.LoaiKHDT || 'Khách hàng') : 'Khách hàng';
    let selectedLoaiPhapNhan = isEdit ? (record.LoaiPhapNhap || 'Doanh nghiệp') : 'Doanh nghiệp';
    const mstVal = isEdit ? record.MaSoThue : '';
    const diaChiVal = isEdit ? record.DiaChiGiaoDich : '';
    const daiDienVal = isEdit ? record.NguoiDaiDien : '';
    const sdtVal = isEdit ? record.SoDienThoai : '';
    const emailVal = isEdit ? record.Email : '';
    const ghiChuVal = isEdit ? record.GhiChu : '';
    const isActive = isEdit ? (record.TrangThai === 'Đang sử dụng') : true;

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-lg" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + (isEdit ? 'Chi tiết & Chỉnh sửa Khách hàng - Đối tác' : 'Thêm mới Khách hàng - Đối tác') + '</h3>' +
            '<button type="button" class="modal-x-btn" id="khdt-m-x">✕</button>' +
          '</div>' +

          '<div id="khdt-m-alert" class="alert alert-error hidden"></div>' +

          '<form id="khdt-form" class="modal-scroll-body">' +
            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label>Mã khách hàng - đối tác</label>' +
                '<input type="text" value="' + Utils.escapeHTML(maVal) + '" disabled class="input-disabled" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="khdt-f-mst">Mã số thuế</label>' +
                '<input type="text" id="khdt-f-mst" value="' + Utils.escapeHTML(mstVal) + '" placeholder="Ví dụ: 0312345678" />' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="khdt-f-ten">Tên khách hàng - đối tác <span class="req">*</span></label>' +
              '<input type="text" id="khdt-f-ten" value="' + Utils.escapeHTML(tenVal) + '" placeholder="Nhập tên công ty hoặc cá nhân" required />' +
            '</div>' +

            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label>Loại khách hàng - đối tác <span class="req">*</span></label>' +
                renderChoiceButtons('loaiKHDT', LOAI_KHDT_OPTIONS, selectedLoaiKHDT) +
              '</div>' +
              '<div class="form-group">' +
                '<label>Loại pháp nhân <span class="req">*</span></label>' +
                renderChoiceButtons('loaiPhapNhap', LOAI_PHAP_NHAN_OPTIONS, selectedLoaiPhapNhan) +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="khdt-f-diachi">Địa chỉ giao dịch</label>' +
              '<input type="text" id="khdt-f-diachi" value="' + Utils.escapeHTML(diaChiVal) + '" placeholder="Nhập địa chỉ giao dịch" />' +
            '</div>' +

            '<div class="form-row-3">' +
              '<div class="form-group">' +
                '<label for="khdt-f-daidien">Người đại diện</label>' +
                '<input type="text" id="khdt-f-daidien" value="' + Utils.escapeHTML(daiDienVal) + '" placeholder="Họ tên người đại diện" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="khdt-f-sdt">Số điện thoại</label>' +
                '<input type="text" id="khdt-f-sdt" value="' + Utils.escapeHTML(sdtVal) + '" placeholder="Ví dụ: 0901234567" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="khdt-f-email">Email</label>' +
                '<input type="email" id="khdt-f-email" value="' + Utils.escapeHTML(emailVal) + '" placeholder="Ví dụ: contact@congty.vn" />' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="khdt-f-ghichu">Ghi chú</label>' +
              '<textarea id="khdt-f-ghichu" rows="2" class="textarea-control" placeholder="Thông tin bổ sung (nếu có)">' + Utils.escapeHTML(ghiChuVal) + '</textarea>' +
            '</div>' +

            '<div class="form-group" style="margin-bottom:4px;">' +
              '<label>Trạng thái</label>' +
              '<label class="toggle-wrap">' +
                '<input type="checkbox" id="khdt-f-status" ' + (isActive ? 'checked' : '') + ' />' +
                '<span class="toggle-slider"></span>' +
                '<span id="khdt-f-status-label" class="toggle-text">' + (isActive ? 'Đang sử dụng' : 'Ngừng sử dụng') + '</span>' +
              '</label>' +
            '</div>' +
          '</form>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;flex-wrap:wrap;">' +
            (isEdit
              ? '<button type="button" id="khdt-btn-delete" class="btn-outline-danger">Xoá bản ghi</button>'
              : '<span></span>') +
            '<div class="modal-actions">' +
              '<button type="button" id="khdt-m-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="khdt-btn-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Tạo mới') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('khdt-m-alert');
    const statusToggle = document.getElementById('khdt-f-status');
    const statusLabel = document.getElementById('khdt-f-status-label');

    function showAlert(msg) {
      if (!msg) { alertEl.classList.add('hidden'); return; }
      alertEl.textContent = msg;
      alertEl.classList.remove('hidden');
    }

    // Xử lý bấm chọn LoaiKHDT & LoaiPhapNhap
    root.querySelectorAll('[data-choice-group="loaiKHDT"] .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedLoaiKHDT = btn.getAttribute('data-value');
        root.querySelectorAll('[data-choice-group="loaiKHDT"] .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    root.querySelectorAll('[data-choice-group="loaiPhapNhap"] .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedLoaiPhapNhan = btn.getAttribute('data-value');
        root.querySelectorAll('[data-choice-group="loaiPhapNhap"] .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    statusToggle.addEventListener('change', function () {
      statusLabel.textContent = statusToggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';
    });

    document.getElementById('khdt-m-x').addEventListener('click', closeMainModal);
    document.getElementById('khdt-m-cancel').addEventListener('click', closeMainModal);

    if (isEdit) {
      document.getElementById('khdt-btn-delete').addEventListener('click', function () {
        openConfirmOverlay(
          'Xác nhận xoá Khách hàng - Đối tác',
          'Bạn có chắc chắn muốn xoá "' + record.MaKhachHangDoiTac + ' - ' + record.TenKhachHangDoiTac + '" không?',
          async function () {
            const res = await ApiClient.request('khachHangDoiTac.delete', {
              MaKhachHangDoiTac: record.MaKhachHangDoiTac
            });
            if (!res.ok) return res.message || 'Không thể xoá bản ghi.';
            closeMainModal();
            Utils.showToast(res.message, 'success');
            loadData();
            return null;
          }
        );
      });
    }

    document.getElementById('khdt-btn-save').addEventListener('click', async function () {
      showAlert('');

      const ten = document.getElementById('khdt-f-ten').value.trim();
      const mst = document.getElementById('khdt-f-mst').value.trim();
      const diaChi = document.getElementById('khdt-f-diachi').value.trim();
      const daiDien = document.getElementById('khdt-f-daidien').value.trim();
      const sdt = document.getElementById('khdt-f-sdt').value.trim();
      const email = document.getElementById('khdt-f-email').value.trim();
      const ghiChu = document.getElementById('khdt-f-ghichu').value.trim();
      const trangThai = statusToggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';

      if (!ten) {
        showAlert('Vui lòng nhập Tên khách hàng - đối tác.');
        return;
      }
      if (!isValidPhone(sdt)) {
        showAlert('Số điện thoại không đúng định dạng hợp lệ (VD: 0901234567 hoặc 02838123456).');
        return;
      }
      if (!isValidEmail(email)) {
        showAlert('Địa chỉ Email không đúng định dạng hợp lệ.');
        return;
      }

      const btn = this;
      btn.disabled = true;
      btn.textContent = 'Đang lưu...';

      try {
        const action = isEdit ? 'khachHangDoiTac.update' : 'khachHangDoiTac.create';
        const payload = {
          TenKhachHangDoiTac: ten,
          LoaiKHDT: selectedLoaiKHDT,
          LoaiPhapNhap: selectedLoaiPhapNhan,
          MaSoThue: mst,
          DiaChiGiaoDich: diaChi,
          NguoiDaiDien: daiDien,
          SoDienThoai: sdt,
          Email: email,
          GhiChu: ghiChu,
          TrangThai: trangThai
        };
        if (isEdit) payload.MaKhachHangDoiTac = record.MaKhachHangDoiTac;

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          showAlert(res.message || 'Thao tác thất bại.');
          return;
        }

        closeMainModal();
        Utils.showToast(res.message, 'success');
        if (!isEdit) currentPage = 1;
        loadData();
      } catch (err) {
        showAlert('Lỗi kết nối: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo mới';
      }
    });
  }

  function openConfirmOverlay(title, message, onConfirmAsync) {
    const overlay = document.getElementById('picker-modal-root');
    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="text-danger">' + Utils.escapeHTML(title) + '</h3>' +
          '</div>' +
          '<p class="modal-desc">' + Utils.escapeHTML(message) + '</p>' +
          '<div id="khdt-cf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="khdt-cf-cancel" class="btn-secondary">Quay lại</button>' +
              '<button type="button" id="khdt-cf-ok" class="btn-danger">Xác nhận xoá</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('khdt-cf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('khdt-cf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('khdt-cf-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xử lý...';

      try {
        const errMsg = await onConfirmAsync();
        if (errMsg) {
          alertEl.textContent = errMsg;
          alertEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Xác nhận xoá';
        }
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Xác nhận xoá';
      }
    });
  }

  return {
    render: render
  };
})();