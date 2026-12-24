const NhomChiPhiModule = (function () {
  let groups = [];
  let details = [];
  let expandedGroups = {};
  let searchQuery = '';
  let statusFilter = 'ALL';
  let containerEl = null;

  function render(targetEl) {
    containerEl = targetEl;
    searchQuery = '';
    statusFilter = 'ALL';
    expandedGroups = {};

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="ncp-search" class="input-control search-input" placeholder="Tìm Mã/Tên nhóm chi phí hoặc chi phí chi tiết..." />' +
            '<select id="ncp-filter-status" class="input-control select-control">' +
              '<option value="ALL">Tất cả trạng thái</option>' +
              '<option value="Đang sử dụng">Đang sử dụng</option>' +
              '<option value="Ngừng sử dụng">Ngừng sử dụng</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="ncp-btn-refresh" class="btn-secondary">Làm mới</button>' +
            '<button type="button" id="ncp-btn-add-group" class="btn-primary">+ Thêm nhóm chi phí</button>' +
          '</div>' +
        '</div>' +
        '<div id="ncp-accordion-wrap" class="accordion-list">' +
          '<div class="table-state">Đang tải danh mục Nhóm chi phí...</div>' +
        '</div>' +
      '</div>';

    document.getElementById('ncp-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      renderAccordion();
    });

    document.getElementById('ncp-filter-status').addEventListener('change', function (e) {
      statusFilter = e.target.value;
      renderAccordion();
    });

    document.getElementById('ncp-btn-refresh').addEventListener('click', loadData);
    document.getElementById('ncp-btn-add-group').addEventListener('click', function () {
      openGroupModal(null);
    });

    loadData();
  }

  async function loadData() {
    const wrap = document.getElementById('ncp-accordion-wrap');
    if (wrap) wrap.innerHTML = '<div class="table-state">Đang tải dữ liệu...</div>';

    try {
      const res = await ApiClient.request('nhomChiPhi.listAll', {});
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }
      groups = (res.data && res.data.groups) ? res.data.groups : [];
      details = (res.data && res.data.details) ? res.data.details : [];
      renderAccordion();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function renderAccordion() {
    const wrap = document.getElementById('ncp-accordion-wrap');
    if (!wrap) return;

    const q = Utils.removeVietnameseTones(searchQuery);
    const hasSearch = q.length > 0;

    const visibleGroups = [];

    groups.forEach(function (g) {
      const children = details.filter(function (d) { return d.MaNhomChiPhi === g.MaNhomChiPhi; });

      const groupMatchSearch = !hasSearch ||
        Utils.removeVietnameseTones(g.MaNhomChiPhi).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(g.TenNhomChiPhi).indexOf(q) !== -1;

      const groupMatchStatus = statusFilter === 'ALL' || g.TrangThai === statusFilter;

      const matchedChildren = children.filter(function (d) {
        const cStatus = statusFilter === 'ALL' || d.TrangThai === statusFilter;
        const cSearch = !hasSearch ||
          Utils.removeVietnameseTones(d.MaNhomChiPhiChiTiet).indexOf(q) !== -1 ||
          Utils.removeVietnameseTones(d.TenNhomChiPhiChiTiet).indexOf(q) !== -1;
        return cStatus && cSearch;
      });

      // Hiển thị nhóm nếu chính nhóm khớp hoặc có chi tiết con khớp
      if ((groupMatchSearch && groupMatchStatus) || matchedChildren.length > 0) {
        const displayChildren = (groupMatchSearch && hasSearch)
          ? children.filter(function (d) { return statusFilter === 'ALL' || d.TrangThai === statusFilter; })
          : matchedChildren;

        visibleGroups.push({
          group: g,
          children: displayChildren,
          autoExpand: hasSearch
        });
      }
    });

    if (visibleGroups.length === 0) {
      wrap.innerHTML = '<div class="table-card"><div class="table-state">Không tìm thấy nhóm chi phí hoặc chi phí chi tiết phù hợp.</div></div>';
      return;
    }

    wrap.innerHTML = visibleGroups.map(function (entry) {
      const g = entry.group;
      const isExpanded = entry.autoExpand || !!expandedGroups[g.MaNhomChiPhi];
      const isGroupActive = g.TrangThai === 'Đang sử dụng';
      const badgeCls = isGroupActive ? 'badge-success' : 'badge-muted';

      let bodyHtml = '';
      if (entry.children.length === 0) {
        bodyHtml = '<div class="accordion-empty">Chưa có chi phí chi tiết nào thuộc nhóm này.</div>';
      } else {
        const childRows = entry.children.map(function (d) {
          const dActive = d.TrangThai === 'Đang sử dụng';
          return (
            '<tr class="clickable-row detail-row" data-detail-code="' + Utils.escapeHTML(d.MaNhomChiPhiChiTiet) + '">' +
              '<td style="width:160px;"><strong class="code-text">' + Utils.escapeHTML(d.MaNhomChiPhiChiTiet) + '</strong></td>' +
              '<td>' + Utils.escapeHTML(d.TenNhomChiPhiChiTiet) + '</td>' +
              '<td style="width:170px;"><span class="badge ' + (dActive ? 'badge-success' : 'badge-muted') + '">' + Utils.escapeHTML(d.TrangThai) + '</span></td>' +
            '</tr>'
          );
        }).join('');

        bodyHtml =
          '<table class="data-table sub-table">' +
            '<thead>' +
              '<tr>' +
                '<th>Mã chi phí chi tiết</th>' +
                '<th>Tên chi phí chi tiết</th>' +
                '<th>Trạng thái</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + childRows + '</tbody>' +
          '</table>';
      }

      return (
        '<div class="accordion-item ' + (isExpanded ? 'open' : '') + '" data-group-code="' + Utils.escapeHTML(g.MaNhomChiPhi) + '">' +
          '<div class="accordion-header">' +
            '<div class="accordion-toggle-area" data-toggle-group="' + Utils.escapeHTML(g.MaNhomChiPhi) + '">' +
              '<span class="accordion-chevron">' + (isExpanded ? '▾' : '▸') + '</span>' +
              '<strong class="code-text">' + Utils.escapeHTML(g.MaNhomChiPhi) + '</strong>' +
              '<span class="accordion-title">' + Utils.escapeHTML(g.TenNhomChiPhi) + '</span>' +
              '<span class="badge ' + badgeCls + '">' + Utils.escapeHTML(g.TrangThai) + '</span>' +
              '<span class="count-pill">' + entry.children.length + ' chi tiết</span>' +
            '</div>' +
            '<div class="accordion-actions">' +
              '<button type="button" class="btn-sm-outline" data-edit-group="' + Utils.escapeHTML(g.MaNhomChiPhi) + '">Sửa nhóm</button>' +
              '<button type="button" class="btn-sm-primary" data-add-detail="' + Utils.escapeHTML(g.MaNhomChiPhi) + '">+ Thêm chi tiết</button>' +
            '</div>' +
          '</div>' +
          '<div class="accordion-body ' + (isExpanded ? '' : 'hidden') + '">' +
            bodyHtml +
          '</div>' +
        '</div>'
      );
    }).join('');

    // Đóng / mở nhóm
    wrap.querySelectorAll('[data-toggle-group]').forEach(function (el) {
      el.addEventListener('click', function () {
        const code = el.getAttribute('data-toggle-group');
        expandedGroups[code] = !expandedGroups[code];
        renderAccordion();
      });
    });

    // Sửa nhóm chi phí
    wrap.querySelectorAll('[data-edit-group]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const code = btn.getAttribute('data-edit-group');
        const found = groups.find(function (g) { return g.MaNhomChiPhi === code; });
        if (found) openGroupModal(found);
      });
    });

    // Thêm chi tiết trực thuộc nhóm
    wrap.querySelectorAll('[data-add-detail]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const code = btn.getAttribute('data-add-detail');
        const found = groups.find(function (g) { return g.MaNhomChiPhi === code; });
        if (found) openDetailModal(null, found);
      });
    });

    // Click từng dòng chi phí chi tiết để xem & sửa
    wrap.querySelectorAll('tr.detail-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const dCode = tr.getAttribute('data-detail-code');
        const detail = details.find(function (d) { return d.MaNhomChiPhiChiTiet === dCode; });
        if (!detail) return;
        const parentGroup = groups.find(function (g) { return g.MaNhomChiPhi === detail.MaNhomChiPhi; });
        openDetailModal(detail, parentGroup);
      });
    });
  }

  function closeDynamicModal() {
    const root = document.getElementById('dynamic-modal-root');
    if (root) root.innerHTML = '';
  }

  /**
   * Modal Tạo mới / Chỉnh sửa Nhóm chi phí
   */
  function openGroupModal(group) {
    const isEdit = !!group;
    const root = document.getElementById('dynamic-modal-root');
    const maVal = isEdit ? Utils.escapeHTML(group.MaNhomChiPhi) : 'Tự động sinh (NP...)';
    const tenVal = isEdit ? Utils.escapeHTML(group.TenNhomChiPhi) : '';
    const isActive = isEdit ? (group.TrangThai === 'Đang sử dụng') : true;

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + (isEdit ? 'Chỉnh sửa Nhóm chi phí' : 'Thêm mới Nhóm chi phí') + '</h3>' +
            '<button type="button" class="modal-x-btn" id="ncp-g-x">✕</button>' +
          '</div>' +
          '<div id="ncp-g-alert" class="alert alert-error hidden"></div>' +
          '<form id="ncp-g-form">' +
            '<div class="form-group">' +
              '<label>Mã nhóm chi phí</label>' +
              '<input type="text" value="' + maVal + '" disabled class="input-disabled" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label for="ncp-g-ten">Tên nhóm chi phí <span class="req">*</span></label>' +
              '<input type="text" id="ncp-g-ten" value="' + tenVal + '" placeholder="Ví dụ: Chi phí vận hành văn phòng" required />' +
            '</div>' +
            '<div class="form-group">' +
              '<label>Trạng thái</label>' +
              '<label class="toggle-wrap">' +
                '<input type="checkbox" id="ncp-g-toggle" ' + (isActive ? 'checked' : '') + ' />' +
                '<span class="toggle-slider"></span>' +
                '<span id="ncp-g-status-label" class="toggle-text">' + (isActive ? 'Đang sử dụng' : 'Ngừng sử dụng') + '</span>' +
              '</label>' +
            '</div>' +
            '<div class="modal-footer modal-footer-between">' +
              (isEdit
                ? '<button type="button" id="ncp-g-delete" class="btn-outline-danger">Xoá nhóm</button>'
                : '<span></span>') +
              '<div class="modal-actions">' +
                '<button type="button" id="ncp-g-cancel" class="btn-secondary">Huỷ</button>' +
                '<button type="submit" id="ncp-g-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Tạo mới') + '</button>' +
              '</div>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    const toggle = document.getElementById('ncp-g-toggle');
    const statusLabel = document.getElementById('ncp-g-status-label');
    const alertEl = document.getElementById('ncp-g-alert');

    toggle.addEventListener('change', function () {
      statusLabel.textContent = toggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';
    });

    document.getElementById('ncp-g-x').addEventListener('click', closeDynamicModal);
    document.getElementById('ncp-g-cancel').addEventListener('click', closeDynamicModal);

    if (isEdit) {
      document.getElementById('ncp-g-delete').addEventListener('click', function () {
        openConfirmDialog(
          'Xác nhận xoá Nhóm chi phí',
          'Bạn có chắc chắn muốn xoá nhóm chi phí "' + group.MaNhomChiPhi + ' - ' + group.TenNhomChiPhi + '" không?',
          'Xác nhận xoá',
          true,
          async function () {
            const res = await ApiClient.request('nhomChiPhi.deleteGroup', { MaNhomChiPhi: group.MaNhomChiPhi });
            if (!res.ok) return res.message;
            closeDynamicModal();
            Utils.showToast(res.message, 'success');
            loadData();
            return null;
          },
          function () { openGroupModal(group); }
        );
      });
    }

    document.getElementById('ncp-g-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      alertEl.classList.add('hidden');

      const ten = document.getElementById('ncp-g-ten').value.trim();
      const newStatus = toggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';

      if (!ten) {
        alertEl.textContent = 'Vui lòng nhập Tên nhóm chi phí.';
        alertEl.classList.remove('hidden');
        return;
      }

      const executeSave = async function () {
        const action = isEdit ? 'nhomChiPhi.updateGroup' : 'nhomChiPhi.createGroup';
        const payload = { TenNhomChiPhi: ten, TrangThai: newStatus };
        if (isEdit) payload.MaNhomChiPhi = group.MaNhomChiPhi;

        const res = await ApiClient.request(action, payload);
        if (!res.ok) return res.message || 'Thao tác thất bại.';
        closeDynamicModal();
        Utils.showToast(res.message, 'success');
        loadData();
        return null;
      };

      // Nếu chuyển từ Đang sử dụng -> Ngừng sử dụng: mở hộp thoại xác nhận đồng bộ chi tiết con
      if (isEdit && group.TrangThai === 'Đang sử dụng' && newStatus === 'Ngừng sử dụng') {
        openConfirmDialog(
          'Xác nhận ngừng sử dụng Nhóm chi phí',
          'Khi chuyển nhóm "' + group.MaNhomChiPhi + '" sang Ngừng sử dụng, toàn bộ các Chi phí chi tiết trực thuộc nhóm này cũng sẽ tự động chuyển sang Ngừng sử dụng. Bạn có muốn tiếp tục?',
          'Đồng ý & Lưu',
          false,
          executeSave,
          function () { openGroupModal(group); }
        );
        return;
      }

      const saveBtn = document.getElementById('ncp-g-save');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu...';
      try {
        const errMsg = await executeSave();
        if (errMsg) {
          alertEl.textContent = errMsg;
          alertEl.classList.remove('hidden');
        }
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo mới';
      }
    });
  }

  /**
   * Modal Tạo mới / Chỉnh sửa Chi phí chi tiết
   */
  function openDetailModal(detail, parentGroup) {
    const isEdit = !!detail;
    const root = document.getElementById('dynamic-modal-root');
    const maVal = isEdit ? Utils.escapeHTML(detail.MaNhomChiPhiChiTiet) : 'Tự động sinh (CP...)';
    const tenVal = isEdit ? Utils.escapeHTML(detail.TenNhomChiPhiChiTiet) : '';
    const isActive = isEdit ? (detail.TrangThai === 'Đang sử dụng') : true;
    const parentLabel = parentGroup
      ? Utils.escapeHTML(parentGroup.MaNhomChiPhi + ' - ' + parentGroup.TenNhomChiPhi)
      : Utils.escapeHTML(detail ? detail.MaNhomChiPhi : '');

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + (isEdit ? 'Chỉnh sửa Chi phí chi tiết' : 'Thêm mới Chi phí chi tiết') + '</h3>' +
            '<button type="button" class="modal-x-btn" id="ncp-d-x">✕</button>' +
          '</div>' +
          '<div id="ncp-d-alert" class="alert alert-error hidden"></div>' +
          '<form id="ncp-d-form">' +
            '<div class="form-group">' +
              '<label>Thuộc nhóm chi phí</label>' +
              '<input type="text" value="' + parentLabel + '" disabled class="input-disabled" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label>Mã chi phí chi tiết</label>' +
              '<input type="text" value="' + maVal + '" disabled class="input-disabled" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label for="ncp-d-ten">Tên chi phí chi tiết <span class="req">*</span></label>' +
              '<input type="text" id="ncp-d-ten" value="' + tenVal + '" placeholder="Ví dụ: Tiền điện nước văn phòng" required />' +
            '</div>' +
            '<div class="form-group">' +
              '<label>Trạng thái</label>' +
              '<label class="toggle-wrap">' +
                '<input type="checkbox" id="ncp-d-toggle" ' + (isActive ? 'checked' : '') + ' />' +
                '<span class="toggle-slider"></span>' +
                '<span id="ncp-d-status-label" class="toggle-text">' + (isActive ? 'Đang sử dụng' : 'Ngừng sử dụng') + '</span>' +
              '</label>' +
            '</div>' +
            '<div class="modal-footer modal-footer-between">' +
              (isEdit
                ? '<button type="button" id="ncp-d-delete" class="btn-outline-danger">Xoá chi tiết</button>'
                : '<span></span>') +
              '<div class="modal-actions">' +
                '<button type="button" id="ncp-d-cancel" class="btn-secondary">Huỷ</button>' +
                '<button type="submit" id="ncp-d-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Tạo mới') + '</button>' +
              '</div>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    const toggle = document.getElementById('ncp-d-toggle');
    const statusLabel = document.getElementById('ncp-d-status-label');
    const alertEl = document.getElementById('ncp-d-alert');

    toggle.addEventListener('change', function () {
      statusLabel.textContent = toggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';
    });

    document.getElementById('ncp-d-x').addEventListener('click', closeDynamicModal);
    document.getElementById('ncp-d-cancel').addEventListener('click', closeDynamicModal);

    if (isEdit) {
      document.getElementById('ncp-d-delete').addEventListener('click', function () {
        openConfirmDialog(
          'Xác nhận xoá Chi phí chi tiết',
          'Bạn có chắc chắn muốn xoá chi phí chi tiết "' + detail.MaNhomChiPhiChiTiet + ' - ' + detail.TenNhomChiPhiChiTiet + '" không?',
          'Xác nhận xoá',
          true,
          async function () {
            const res = await ApiClient.request('nhomChiPhi.deleteDetail', {
              MaNhomChiPhiChiTiet: detail.MaNhomChiPhiChiTiet
            });
            if (!res.ok) return res.message;
            closeDynamicModal();
            Utils.showToast(res.message, 'success');
            loadData();
            return null;
          },
          function () { openDetailModal(detail, parentGroup); }
        );
      });
    }

    document.getElementById('ncp-d-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      alertEl.classList.add('hidden');

      const ten = document.getElementById('ncp-d-ten').value.trim();
      const trangThai = toggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';

      if (!ten) {
        alertEl.textContent = 'Vui lòng nhập Tên chi phí chi tiết.';
        alertEl.classList.remove('hidden');
        return;
      }

      const saveBtn = document.getElementById('ncp-d-save');
      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu...';

      try {
        const action = isEdit ? 'nhomChiPhi.updateDetail' : 'nhomChiPhi.createDetail';
        const payload = {
          TenNhomChiPhiChiTiet: ten,
          TrangThai: trangThai
        };
        if (isEdit) {
          payload.MaNhomChiPhiChiTiet = detail.MaNhomChiPhiChiTiet;
        } else {
          payload.MaNhomChiPhi = parentGroup.MaNhomChiPhi;
          expandedGroups[parentGroup.MaNhomChiPhi] = true;
        }

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          alertEl.textContent = res.message || 'Thao tác thất bại.';
          alertEl.classList.remove('hidden');
          return;
        }

        closeDynamicModal();
        Utils.showToast(res.message, 'success');
        loadData();
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo mới';
      }
    });
  }

  /**
   * Hộp thoại xác nhận dùng chung (Tắt nhóm đồng bộ / Xoá nhóm / Xoá chi tiết)
   */
  function openConfirmDialog(title, message, confirmLabel, isDanger, onConfirmAsync, onCancel) {
    const root = document.getElementById('dynamic-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="' + (isDanger ? 'text-danger' : '') + '">' + Utils.escapeHTML(title) + '</h3>' +
          '</div>' +
          '<p class="modal-desc">' + Utils.escapeHTML(message) + '</p>' +
          '<div id="ncp-confirm-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="ncp-cf-cancel" class="btn-secondary">Quay lại</button>' +
              '<button type="button" id="ncp-cf-ok" class="' + (isDanger ? 'btn-danger' : 'btn-primary') + '">' + Utils.escapeHTML(confirmLabel) + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('ncp-cf-cancel').addEventListener('click', function () {
      if (typeof onCancel === 'function') onCancel();
      else closeDynamicModal();
    });

    document.getElementById('ncp-cf-ok').addEventListener('click', async function () {
      const btn = document.getElementById('ncp-cf-ok');
      const alertEl = document.getElementById('ncp-confirm-alert');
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