const DuAnModule = (function () {
  const PAGE_SIZE = 20;

  let allProjects = [];
  let allEmployees = [];
  let employeeMap = {};
  let searchQuery = '';
  let statusFilter = 'ALL';
  let visibilityFilter = 'ALL';
  let currentPage = 1;
  let containerEl = null;

  function render(targetEl) {
    containerEl = targetEl;
    searchQuery = '';
    statusFilter = 'ALL';
    visibilityFilter = 'ALL';
    currentPage = 1;

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="da-search" class="input-control search-input" placeholder="Tìm theo Mã dự án hoặc Tên dự án..." />' +
            '<select id="da-filter-status" class="input-control select-control">' +
              '<option value="ALL">Tất cả trạng thái</option>' +
              '<option value="Đang thực hiện">Đang thực hiện</option>' +
              '<option value="Đã hoàn thành">Đã hoàn thành</option>' +
            '</select>' +
            '<select id="da-filter-vis" class="input-control select-control">' +
              '<option value="ALL">Tất cả hiển thị</option>' +
              '<option value="TRUE">Đang bật hiển thị</option>' +
              '<option value="FALSE">Đang tắt hiển thị</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="da-btn-refresh" class="btn-secondary">Làm mới</button>' +
            '<button type="button" id="da-btn-add" class="btn-primary">+ Thêm dự án</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-card">' +
          '<div id="da-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải danh sách Dự án...</div>' +
          '</div>' +
          '<div id="da-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    document.getElementById('da-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('da-filter-status').addEventListener('change', function (e) {
      statusFilter = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('da-filter-vis').addEventListener('change', function (e) {
      visibilityFilter = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('da-btn-refresh').addEventListener('click', function () {
      loadData(null);
    });

    document.getElementById('da-btn-add').addEventListener('click', openCreateModal);

    loadData(null);
  }

  /**
   * Tải dữ liệu Dự án & Nhân viên; tuỳ chọn mở lại modal chi tiết của một mã dự án sau khi tải xong
   */
  async function loadData(reopenProjectCode) {
    const wrap = document.getElementById('da-table-wrap');
    if (wrap && !reopenProjectCode) {
      wrap.innerHTML = '<div class="table-state">Đang tải dữ liệu...</div>';
    }

    try {
      const res = await ApiClient.request('duAn.list', {});
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }

      const d = res.data || {};
      allProjects = d.items || [];
      allEmployees = d.employees || [];
      employeeMap = {};
      allEmployees.forEach(function (emp) {
        employeeMap[emp.MaNhanVien] = emp;
      });

      renderTable();

      if (reopenProjectCode) {
        const refreshed = allProjects.find(function (p) { return p.MaDuAn === reopenProjectCode; });
        if (refreshed) openDetailModal(refreshed);
      }
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function getFilteredProjects() {
    const q = Utils.removeVietnameseTones(searchQuery);

    return allProjects.filter(function (item) {
      if (statusFilter !== 'ALL' && item.TrangThai !== statusFilter) return false;
      if (visibilityFilter === 'TRUE' && !item.TrangThaiHienThi) return false;
      if (visibilityFilter === 'FALSE' && item.TrangThaiHienThi) return false;

      if (!q) return true;
      const ma = Utils.removeVietnameseTones(item.MaDuAn);
      const ten = Utils.removeVietnameseTones(item.TenDuAn);
      return ma.indexOf(q) !== -1 || ten.indexOf(q) !== -1;
    });
  }

  function renderTable() {
    const wrap = document.getElementById('da-table-wrap');
    const pagBar = document.getElementById('da-pagination');
    if (!wrap) return;

    const filtered = getFilteredProjects();
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      wrap.innerHTML = '<div class="table-state">Không có dự án nào phù hợp.</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (item) {
      const statusBadge = item.TrangThai === 'Đã hoàn thành' ? 'badge-success' : 'badge-info';
      const checkedAttr = item.TrangThaiHienThi ? 'checked' : '';
      const visLabel = item.TrangThaiHienThi ? 'Bật' : 'Tắt';

      return (
        '<tr class="clickable-row" data-code="' + Utils.escapeHTML(item.MaDuAn) + '">' +
          '<td style="width:140px;"><strong class="code-text">' + Utils.escapeHTML(item.MaDuAn) + '</strong></td>' +
          '<td>' + Utils.escapeHTML(item.TenDuAn) + '</td>' +
          '<td style="width:170px;"><span class="badge ' + statusBadge + '">' + Utils.escapeHTML(item.TrangThai) + '</span></td>' +
          '<td style="width:160px;" class="cell-no-click">' +
            '<label class="toggle-wrap toggle-sm">' +
              '<input type="checkbox" class="da-row-vis-toggle" data-code="' + Utils.escapeHTML(item.MaDuAn) + '" ' + checkedAttr + ' />' +
              '<span class="toggle-slider"></span>' +
              '<span class="toggle-text">' + visLabel + '</span>' +
            '</label>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Mã dự án</th>' +
            '<th>Tên dự án</th>' +
            '<th>Trạng thái</th>' +
            '<th>Trạng thái hiển thị</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    // Click dòng -> mở modal Chi tiết & Quản lý quyền truy cập
    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-code');
        const found = allProjects.find(function (p) { return p.MaDuAn === code; });
        if (found) openDetailModal(found);
      });
    });

    // Ngăn sự kiện click ở cột công tắc Bật/Tắt làm mở modal
    wrap.querySelectorAll('td.cell-no-click').forEach(function (td) {
      td.addEventListener('click', function (e) {
        e.stopPropagation();
      });
    });

    // Bật/Tắt nhanh TrangThaiHienThi ngay trên bảng
    wrap.querySelectorAll('.da-row-vis-toggle').forEach(function (checkbox) {
      checkbox.addEventListener('change', async function () {
        const code = checkbox.getAttribute('data-code');
        const nextVal = checkbox.checked;
        const labelSpan = checkbox.parentElement.querySelector('.toggle-text');

        checkbox.disabled = true;
        if (labelSpan) labelSpan.textContent = nextVal ? 'Bật' : 'Tắt';

        try {
          const res = await ApiClient.request('duAn.toggleVisibility', {
            MaDuAn: code,
            TrangThaiHienThi: nextVal
          });
          if (!res.ok) {
            checkbox.checked = !nextVal;
            if (labelSpan) labelSpan.textContent = !nextVal ? 'Bật' : 'Tắt';
            Utils.showToast(res.message || 'Cập nhật hiển thị thất bại.', 'error');
            return;
          }
          const proj = allProjects.find(function (p) { return p.MaDuAn === code; });
          if (proj) proj.TrangThaiHienThi = nextVal;
          Utils.showToast(res.message, 'success');
          if (visibilityFilter !== 'ALL') renderTable();
        } catch (err) {
          checkbox.checked = !nextVal;
          if (labelSpan) labelSpan.textContent = !nextVal ? 'Bật' : 'Tắt';
          Utils.showToast('Lỗi kết nối: ' + err.message, 'error');
        } finally {
          checkbox.disabled = false;
        }
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' dự án</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="da-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="da-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('da-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; renderTable(); }
      });
      document.getElementById('da-next').addEventListener('click', function () {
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

  /**
   * Modal Thêm mới Dự án
   */
  function openCreateModal() {
    const root = document.getElementById('dynamic-modal-root');

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>Thêm mới Dự án</h3>' +
            '<button type="button" class="modal-x-btn" id="da-c-x">✕</button>' +
          '</div>' +
          '<div id="da-c-alert" class="alert alert-error hidden"></div>' +
          '<form id="da-create-form">' +
            '<div class="form-group">' +
              '<label>Mã dự án</label>' +
              '<input type="text" value="Tự động sinh (DA...)" disabled class="input-disabled" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label for="da-c-ten">Tên dự án <span class="req">*</span></label>' +
              '<input type="text" id="da-c-ten" placeholder="Nhập tên dự án" required />' +
            '</div>' +
            '<div class="form-group">' +
              '<label for="da-c-mota">Mô tả</label>' +
              '<textarea id="da-c-mota" rows="3" class="textarea-control" placeholder="Mô tả thông tin dự án (không bắt buộc)"></textarea>' +
            '</div>' +
            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label for="da-c-trangthai">Trạng thái <span class="req">*</span></label>' +
                '<select id="da-c-trangthai" class="input-control" style="width:100%;height:44px;" required>' +
                  '<option value="Đang thực hiện" selected>Đang thực hiện</option>' +
                  '<option value="Đã hoàn thành">Đã hoàn thành</option>' +
                '</select>' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Trạng thái hiển thị <span class="req">*</span></label>' +
                '<div style="height:44px;display:flex;align-items:center;">' +
                  '<label class="toggle-wrap">' +
                    '<input type="checkbox" id="da-c-hienthi" checked />' +
                    '<span class="toggle-slider"></span>' +
                    '<span id="da-c-hienthi-label" class="toggle-text">Bật</span>' +
                  '</label>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="modal-footer" style="margin-top:16px;">' +
              '<div class="modal-actions">' +
                '<button type="button" id="da-c-cancel" class="btn-secondary">Huỷ</button>' +
                '<button type="submit" id="da-c-save" class="btn-primary">Tạo dự án</button>' +
              '</div>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    const toggle = document.getElementById('da-c-hienthi');
    const toggleLabel = document.getElementById('da-c-hienthi-label');
    const alertEl = document.getElementById('da-c-alert');

    toggle.addEventListener('change', function () {
      toggleLabel.textContent = toggle.checked ? 'Bật' : 'Tắt';
    });

    document.getElementById('da-c-x').addEventListener('click', closeMainModal);
    document.getElementById('da-c-cancel').addEventListener('click', closeMainModal);

    document.getElementById('da-create-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      alertEl.classList.add('hidden');

      const ten = document.getElementById('da-c-ten').value.trim();
      const moTa = document.getElementById('da-c-mota').value.trim();
      const trangThai = document.getElementById('da-c-trangthai').value;
      const hienThi = toggle.checked;

      if (!ten) {
        alertEl.textContent = 'Vui lòng nhập Tên dự án.';
        alertEl.classList.remove('hidden');
        return;
      }

      const btn = document.getElementById('da-c-save');
      btn.disabled = true;
      btn.textContent = 'Đang tạo...';

      try {
        const res = await ApiClient.request('duAn.create', {
          TenDuAn: ten,
          MoTa: moTa,
          TrangThai: trangThai,
          TrangThaiHienThi: hienThi
        });
        if (!res.ok) {
          alertEl.textContent = res.message || 'Tạo dự án thất bại.';
          alertEl.classList.remove('hidden');
          return;
        }
        closeMainModal();
        Utils.showToast(res.message, 'success');
        currentPage = 1;
        loadData(null);
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Tạo dự án';
      }
    });
  }

  /**
   * Modal Chi tiết Dự án (2 cột):
   * - Cột trái: Chỉnh sửa thông tin dự án & Xoá dự án (kiểm tra ràng buộc HoSoDuAn)
   * - Cột phải: Danh sách nhân viên được cấp quyền xem dự án (DuAn_QuyenTruyCap) + Thêm / Xoá quyền
   */
  function openDetailModal(project) {
    const root = document.getElementById('dynamic-modal-root');
    const accessIds = Array.isArray(project.DanhSachQuyen) ? project.DanhSachQuyen : [];

    const accessRowsHtml = accessIds.length === 0
      ? '<div class="access-empty">Chưa có nhân viên nào được cấp quyền xem dự án này.</div>'
      : accessIds.map(function (maNV) {
          const emp = employeeMap[maNV];
          const hoTen = emp ? emp.HoTenNhanVien : '(Không tìm thấy tên)';
          const email = emp ? emp.Email : '';
          const status = emp ? emp.TrangThaiHoatDong : '';
          const inactiveTag = status && status !== 'Đang hoạt động'
            ? ' <span class="badge badge-muted">' + Utils.escapeHTML(status) + '</span>'
            : '';

          return (
            '<div class="access-item">' +
              '<div class="access-user-info">' +
                '<div>' +
                  '<strong class="code-text">' + Utils.escapeHTML(maNV) + '</strong> ' +
                  '<span class="access-user-name">' + Utils.escapeHTML(hoTen) + '</span>' +
                  inactiveTag +
                '</div>' +
                (email ? '<div class="access-user-email">' + Utils.escapeHTML(email) + '</div>' : '') +
              '</div>' +
              '<button type="button" class="btn-sm-danger" data-revoke-nv="' + Utils.escapeHTML(maNV) + '">Xoá</button>' +
            '</div>'
          );
        }).join('');

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-xl" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between" style="margin-bottom:12px;">' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
              '<h3 style="margin:0;">Chi tiết Dự án: ' + Utils.escapeHTML(project.MaDuAn) + '</h3>' +
              '<span class="badge ' + (project.TrangThai === 'Đã hoàn thành' ? 'badge-success' : 'badge-info') + '">' + Utils.escapeHTML(project.TrangThai) + '</span>' +
            '</div>' +
            '<button type="button" class="modal-x-btn" id="da-d-x">✕</button>' +
          '</div>' +

          '<div id="da-d-alert" class="alert alert-error hidden"></div>' +

          '<div class="da-split-layout">' +
            '<!-- CỘT TRÁI: THÔNG TIN DỰ ÁN -->' +
            '<form id="da-edit-form" class="da-left-pane">' +
              '<div class="pane-section-title">Thông tin chung</div>' +
              '<div class="form-group">' +
                '<label>Mã dự án</label>' +
                '<input type="text" value="' + Utils.escapeHTML(project.MaDuAn) + '" disabled class="input-disabled" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="da-e-ten">Tên dự án <span class="req">*</span></label>' +
                '<input type="text" id="da-e-ten" value="' + Utils.escapeHTML(project.TenDuAn) + '" required />' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="da-e-mota">Mô tả</label>' +
                '<textarea id="da-e-mota" rows="4" class="textarea-control">' + Utils.escapeHTML(project.MoTa) + '</textarea>' +
              '</div>' +
              '<div class="form-row-2">' +
                '<div class="form-group">' +
                  '<label for="da-e-trangthai">Trạng thái <span class="req">*</span></label>' +
                  '<select id="da-e-trangthai" class="input-control" style="width:100%;height:44px;" required>' +
                    '<option value="Đang thực hiện" ' + (project.TrangThai === 'Đang thực hiện' ? 'selected' : '') + '>Đang thực hiện</option>' +
                    '<option value="Đã hoàn thành" ' + (project.TrangThai === 'Đã hoàn thành' ? 'selected' : '') + '>Đã hoàn thành</option>' +
                  '</select>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label>Trạng thái hiển thị <span class="req">*</span></label>' +
                  '<div style="height:44px;display:flex;align-items:center;">' +
                    '<label class="toggle-wrap">' +
                      '<input type="checkbox" id="da-e-hienthi" ' + (project.TrangThaiHienThi ? 'checked' : '') + ' />' +
                      '<span class="toggle-slider"></span>' +
                      '<span id="da-e-hienthi-label" class="toggle-text">' + (project.TrangThaiHienThi ? 'Bật' : 'Tắt') + '</span>' +
                    '</label>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</form>' +

            '<!-- CỘT PHẢI: QUYỀN TRUY CẬP NHÂN VIÊN -->' +
            '<div class="da-right-pane">' +
              '<div class="access-panel-header">' +
                '<div>' +
                  '<div class="pane-section-title" style="margin-bottom:2px;">Nhân viên được xem dự án</div>' +
                  '<span class="muted-note">Hiện có <strong>' + accessIds.length + '</strong> nhân viên được cấp quyền</span>' +
                '</div>' +
                '<button type="button" id="da-btn-add-access" class="btn-sm-primary">+ Thêm nhân viên</button>' +
              '</div>' +
              '<div class="access-list">' + accessRowsHtml + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;flex-wrap:wrap;">' +
            '<button type="button" id="da-btn-delete" class="btn-outline-danger">Xoá dự án</button>' +
            '<div class="modal-actions">' +
              '<button type="button" id="da-d-close" class="btn-secondary">Đóng</button>' +
              '<button type="button" id="da-btn-save" class="btn-primary">Lưu thay đổi</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const toggle = document.getElementById('da-e-hienthi');
    const toggleLabel = document.getElementById('da-e-hienthi-label');
    const alertEl = document.getElementById('da-d-alert');

    function showAlert(msg) {
      if (!msg) { alertEl.classList.add('hidden'); return; }
      alertEl.textContent = msg;
      alertEl.classList.remove('hidden');
    }

    toggle.addEventListener('change', function () {
      toggleLabel.textContent = toggle.checked ? 'Bật' : 'Tắt';
    });

    document.getElementById('da-d-x').addEventListener('click', closeMainModal);
    document.getElementById('da-d-close').addEventListener('click', closeMainModal);

    // Lưu chỉnh sửa thông tin Dự án
    document.getElementById('da-btn-save').addEventListener('click', async function () {
      showAlert('');
      const ten = document.getElementById('da-e-ten').value.trim();
      const moTa = document.getElementById('da-e-mota').value.trim();
      const trangThai = document.getElementById('da-e-trangthai').value;
      const hienThi = toggle.checked;

      if (!ten) {
        showAlert('Vui lòng nhập Tên dự án.');
        return;
      }

      const btn = this;
      btn.disabled = true;
      btn.textContent = 'Đang lưu...';

      try {
        const res = await ApiClient.request('duAn.update', {
          MaDuAn: project.MaDuAn,
          TenDuAn: ten,
          MoTa: moTa,
          TrangThai: trangThai,
          TrangThaiHienThi: hienThi
        });
        if (!res.ok) {
          showAlert(res.message || 'Cập nhật dự án thất bại.');
          return;
        }
        Utils.showToast(res.message, 'success');
        loadData(project.MaDuAn);
      } catch (err) {
        showAlert('Lỗi kết nối: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Lưu thay đổi';
      }
    });

    // Xoá Dự án (Kiểm tra ràng buộc HoSoDuAn)
    document.getElementById('da-btn-delete').addEventListener('click', function () {
      openConfirmOverlay(
        'Xác nhận xoá Dự án',
        'Bạn có chắc chắn muốn xoá dự án "' + project.MaDuAn + ' - ' + project.TenDuAn + '" không?',
        'Xác nhận xoá',
        true,
        async function () {
          const res = await ApiClient.request('duAn.delete', { MaDuAn: project.MaDuAn });
          if (!res.ok) return res.message || 'Không thể xoá dự án.';
          closeMainModal();
          Utils.showToast(res.message, 'success');
          loadData(null);
          return null;
        }
      );
    });

    // Mở popup Thêm nhân viên xem dự án
    document.getElementById('da-btn-add-access').addEventListener('click', function () {
      openAddAccessPopup(project);
    });

    // Xoá quyền xem của từng nhân viên
    root.querySelectorAll('[data-revoke-nv]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const maNV = btn.getAttribute('data-revoke-nv');
        const emp = employeeMap[maNV];
        const empDisplay = maNV + (emp ? ' - ' + emp.HoTenNhanVien : '');

        openConfirmOverlay(
          'Xoá quyền truy cập dự án',
          'Thu hồi quyền xem dự án "' + project.MaDuAn + '" của nhân viên "' + empDisplay + '"?',
          'Xoá quyền',
          true,
          async function () {
            const res = await ApiClient.request('duAn.removeAccess', {
              MaDuAn: project.MaDuAn,
              MaNhanVien: maNV
            });
            if (!res.ok) return res.message || 'Không thể xoá quyền truy cập.';
            closeOverlayModal();
            Utils.showToast(res.message, 'success');
            loadData(project.MaDuAn);
            return null;
          }
        );
      });
    });
  }

  /**
   * Popup chọn một hoặc nhiều nhân viên để cấp quyền xem dự án
   */
  function openAddAccessPopup(project) {
    const overlay = document.getElementById('picker-modal-root');
    const existingSet = {};
    (project.DanhSachQuyen || []).forEach(function (m) { existingSet[m] = true; });

    const candidates = allEmployees.filter(function (e) { return !existingSet[e.MaNhanVien]; });
    const selectedMap = {};
    let q = '';

    function updateSubmitBtn() {
      const count = Object.keys(selectedMap).length;
      const btn = document.getElementById('da-ap-save');
      if (btn) {
        btn.disabled = count === 0;
        btn.textContent = count > 0 ? ('Cấp quyền (' + count + ')') : 'Cấp quyền';
      }
    }

    function renderCandidates() {
      const listEl = document.getElementById('da-ap-list');
      const normQ = Utils.removeVietnameseTones(q);
      const filtered = candidates.filter(function (emp) {
        if (!normQ) return true;
        return (
          Utils.removeVietnameseTones(emp.MaNhanVien).indexOf(normQ) !== -1 ||
          Utils.removeVietnameseTones(emp.HoTenNhanVien).indexOf(normQ) !== -1 ||
          Utils.removeVietnameseTones(emp.Email).indexOf(normQ) !== -1
        );
      });

      if (filtered.length === 0) {
        listEl.innerHTML = '<div class="table-state">Không còn nhân viên phù hợp để thêm.</div>';
        return;
      }

      listEl.innerHTML = filtered.map(function (emp) {
        const isChecked = !!selectedMap[emp.MaNhanVien];
        const statusNote = emp.TrangThaiHoatDong && emp.TrangThaiHoatDong !== 'Đang hoạt động'
          ? ' • ' + emp.TrangThaiHoatDong
          : '';
        return (
          '<label class="picker-check-item ' + (isChecked ? 'selected' : '') + '">' +
            '<input type="checkbox" class="da-ap-cb" value="' + Utils.escapeHTML(emp.MaNhanVien) + '" ' + (isChecked ? 'checked' : '') + ' />' +
            '<div class="picker-check-meta">' +
              '<div class="picker-item-top">' +
                '<strong class="code-text">' + Utils.escapeHTML(emp.MaNhanVien) + '</strong>' +
                '<span>' + Utils.escapeHTML(emp.HoTenNhanVien) + '</span>' +
              '</div>' +
              '<div class="picker-item-sub">' + Utils.escapeHTML((emp.Email || 'Chưa có email') + statusNote) + '</div>' +
            '</div>' +
          '</label>'
        );
      }).join('');

      listEl.querySelectorAll('.da-ap-cb').forEach(function (cb) {
        cb.addEventListener('change', function () {
          if (cb.checked) {
            selectedMap[cb.value] = true;
            cb.closest('.picker-check-item').classList.add('selected');
          } else {
            delete selectedMap[cb.value];
            cb.closest('.picker-check-item').classList.remove('selected');
          }
          updateSubmitBtn();
        });
      });
    }

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>Thêm nhân viên xem dự án ' + Utils.escapeHTML(project.MaDuAn) + '</h3>' +
            '<button type="button" class="modal-x-btn" id="da-ap-x">✕</button>' +
          '</div>' +
          '<div id="da-ap-alert" class="alert alert-error hidden"></div>' +
          '<input type="text" id="da-ap-search" class="input-control" style="width:100%;margin-bottom:12px;" placeholder="Tìm theo Mã NV, Họ tên hoặc Email..." />' +
          '<div id="da-ap-list" class="picker-list"></div>' +
          '<div class="modal-footer" style="margin-top:14px;">' +
            '<div class="modal-actions">' +
              '<button type="button" id="da-ap-cancel" class="btn-secondary">Đóng</button>' +
              '<button type="button" id="da-ap-save" class="btn-primary" disabled>Cấp quyền</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('da-ap-x').addEventListener('click', closeOverlayModal);
    document.getElementById('da-ap-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('da-ap-search').addEventListener('input', function (e) {
      q = e.target.value;
      renderCandidates();
    });

    document.getElementById('da-ap-save').addEventListener('click', async function () {
      const ids = Object.keys(selectedMap);
      if (ids.length === 0) return;

      const alertEl = document.getElementById('da-ap-alert');
      alertEl.classList.add('hidden');

      const btn = this;
      btn.disabled = true;
      btn.textContent = 'Đang lưu...';

      try {
        const res = await ApiClient.request('duAn.addAccess', {
          MaDuAn: project.MaDuAn,
          MaNhanVienList: ids
        });
        if (!res.ok) {
          alertEl.textContent = res.message || 'Không thể cấp quyền truy cập.';
          alertEl.classList.remove('hidden');
          updateSubmitBtn();
          return;
        }
        closeOverlayModal();
        Utils.showToast(res.message, 'success');
        loadData(project.MaDuAn);
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
        updateSubmitBtn();
      }
    });

    renderCandidates();
  }

  /**
   * Popup xác nhận dùng chung (Xoá dự án / Xoá quyền nhân viên)
   */
  function openConfirmOverlay(title, message, confirmLabel, isDanger, onConfirmAsync) {
    const overlay = document.getElementById('picker-modal-root');
    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="' + (isDanger ? 'text-danger' : '') + '">' + Utils.escapeHTML(title) + '</h3>' +
          '</div>' +
          '<p class="modal-desc">' + Utils.escapeHTML(message) + '</p>' +
          '<div id="da-cf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="da-cf-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="da-cf-ok" class="' + (isDanger ? 'btn-danger' : 'btn-primary') + '">' + Utils.escapeHTML(confirmLabel) + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('da-cf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('da-cf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('da-cf-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xử lý...';

      try {
        const errMsg = await onConfirmAsync();
        if (errMsg) {
          alertEl.textContent = errMsg;
          alertEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = confirmLabel;
        }
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = confirmLabel;
      }
    });
  }

  return {
    render: render
  };
})();