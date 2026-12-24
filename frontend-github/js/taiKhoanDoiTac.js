const TaiKhoanDoiTacModule = (function () {
  const PAGE_SIZE = 20;
  const STATUS_OPTIONS = ['Đang hoạt động', 'Ngừng hoạt động', 'Tạm khoá'];

  let allAccounts = [];
  let searchQuery = '';
  let statusFilter = 'ALL';
  let currentPage = 1;
  let containerEl = null;

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function isValidPassword(pwd) {
    const s = String(pwd || '');
    return s.length >= 8 && /[A-Za-z]/.test(s) && /\d/.test(s);
  }

  /**
   * Tự sinh mật khẩu 10 ký tự an toàn (gồm chữ hoa, chữ thường, số; loại bỏ ký tự dễ nhầm O/0/l/1/I)
   */
  function generatePartnerPassword() {
    const uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lowers = 'abcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const all = uppers + lowers + digits;

    function randomIndex(max) {
      if (window.crypto && window.crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return arr[0] % max;
      }
      return Math.floor(Math.random() * max);
    }

    const chars = [
      uppers.charAt(randomIndex(uppers.length)),
      uppers.charAt(randomIndex(uppers.length)),
      lowers.charAt(randomIndex(lowers.length)),
      lowers.charAt(randomIndex(lowers.length)),
      digits.charAt(randomIndex(digits.length)),
      digits.charAt(randomIndex(digits.length))
    ];

    while (chars.length < 10) {
      chars.push(all.charAt(randomIndex(all.length)));
    }

    // Xáo trộn Fisher-Yates
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }

    return chars.join('');
  }

  /**
   * Chuyển mọi dạng link Drive về link ảnh hiển thị được trong <img>
   */
  function resolveAvatarSrc(url) {
    const clean = String(url || '').trim();
    if (!clean) return '';
    if (/^data:image\//i.test(clean)) return clean;

    const m1 = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (m1) return 'https://drive.google.com/thumbnail?id=' + m1[1] + '&sz=w400';

    const m2 = clean.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
    if (m2) return 'https://drive.google.com/thumbnail?id=' + m2[1] + '&sz=w400';

    return Utils.sanitizeUrl(clean);
  }

  function getStatusBadgeClass(status) {
    if (status === 'Đang hoạt động') return 'badge-success';
    if (status === 'Tạm khoá') return 'badge-danger';
    return 'badge-muted';
  }

  function renderAvatarHtml(url, name, extraCls) {
    const initial = Utils.escapeHTML((String(name || 'D').trim().charAt(0) || 'D').toUpperCase());
    const src = resolveAvatarSrc(url);
    const cls = extraCls || 'tkdt-avatar';
    if (!src) {
      return '<div class="' + cls + '">' + initial + '</div>';
    }
    return '<img class="' + cls + '" src="' + src + '" alt="Avatar" referrerpolicy="no-referrer" />';
  }

  function render(targetEl) {
    containerEl = targetEl;
    searchQuery = '';
    statusFilter = 'ALL';
    currentPage = 1;

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="tkdt-search" class="input-control search-input" style="min-width:300px;" placeholder="Tìm theo Tên đối tác hoặc Email..." />' +
            '<select id="tkdt-filter-status" class="input-control select-control">' +
              '<option value="ALL">Tất cả trạng thái</option>' +
              '<option value="Đang hoạt động">Đang hoạt động</option>' +
              '<option value="Ngừng hoạt động">Ngừng hoạt động</option>' +
              '<option value="Tạm khoá">Tạm khoá</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="tkdt-btn-refresh" class="btn-secondary">Làm mới</button>' +
            '<button type="button" id="tkdt-btn-add" class="btn-primary">+ Thêm tài khoản đối tác</button>' +
          '</div>' +
        '</div>' +

        '<div class="table-card">' +
          '<div id="tkdt-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải danh sách Tài khoản đối tác...</div>' +
          '</div>' +
          '<div id="tkdt-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    document.getElementById('tkdt-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('tkdt-filter-status').addEventListener('change', function (e) {
      statusFilter = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('tkdt-btn-refresh').addEventListener('click', loadData);
    document.getElementById('tkdt-btn-add').addEventListener('click', function () {
      openFormModal(null);
    });

    loadData();
  }

  async function loadData() {
    const wrap = document.getElementById('tkdt-table-wrap');
    if (wrap) wrap.innerHTML = '<div class="table-state">Đang tải dữ liệu...</div>';

    try {
      const res = await ApiClient.request('taiKhoanDoiTac.list', {});
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }
      allAccounts = res.data || [];
      renderTable();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function getFilteredAccounts() {
    const q = Utils.removeVietnameseTones(searchQuery);

    return allAccounts.filter(function (acc) {
      if (statusFilter !== 'ALL' && acc.TrangThaiHoatDong !== statusFilter) return false;
      if (!q) return true;

      return (
        Utils.removeVietnameseTones(acc.TenDoiTac).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(acc.Email).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(acc.MaDoiTac).indexOf(q) !== -1
      );
    });
  }

  function renderTable() {
    const wrap = document.getElementById('tkdt-table-wrap');
    const pagBar = document.getElementById('tkdt-pagination');
    if (!wrap) return;

    const filtered = getFilteredAccounts();
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      wrap.innerHTML = '<div class="table-state">Không có tài khoản đối tác nào phù hợp.</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (acc) {
      const failNum = Number(acc.SoLanDangNhapSai) || 0;
      const failCls = failNum >= 5 ? 'is-max' : (failNum > 0 ? 'has-fail' : '');
      const showResetBtn = failNum > 0 || acc.TrangThaiHoatDong === 'Tạm khoá';

      return (
        '<tr class="clickable-row" data-code="' + Utils.escapeHTML(acc.MaDoiTac) + '">' +
          '<td>' +
            '<div class="tkdt-user-cell">' +
              renderAvatarHtml(acc.HinhAnhDaiDien, acc.TenDoiTac, 'tkdt-avatar') +
              '<div>' +
                '<div style="font-weight:600;color:var(--text-main);">' + Utils.escapeHTML(acc.TenDoiTac) + '</div>' +
                '<div class="code-text" style="font-size:11.5px;">' + Utils.escapeHTML(acc.MaDoiTac) + '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td>' + Utils.escapeHTML(acc.Email) + '</td>' +
          '<td style="width:155px;"><span class="badge ' + getStatusBadgeClass(acc.TrangThaiHoatDong) + '">' + Utils.escapeHTML(acc.TrangThaiHoatDong) + '</span></td>' +
          '<td style="white-space:nowrap;">' + Utils.escapeHTML(acc.DangNhapLanCuoi || '-') + '</td>' +
          '<td class="cell-no-click" style="width:155px;">' +
            '<div class="tkdt-fail-cell">' +
              '<span class="tkdt-fail-num ' + failCls + '">' + failNum + '</span>' +
              (showResetBtn
                ? '<button type="button" class="btn-sm-outline" data-reset-fail="' + Utils.escapeHTML(acc.MaDoiTac) + '" title="Đặt lại số lần đăng nhập sai về 0">Reset về 0</button>'
                : '') +
            '</div>' +
          '</td>' +
          '<td class="cell-no-click" style="width:125px;">' +
            '<div class="hsda-row-actions">' +
              '<button type="button" class="btn-sm-outline" data-edit-acc="' + Utils.escapeHTML(acc.MaDoiTac) + '">Sửa</button>' +
              '<button type="button" class="btn-sm-danger" data-del-acc="' + Utils.escapeHTML(acc.MaDoiTac) + '">Xoá</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Tên đối tác</th>' +
            '<th>Email</th>' +
            '<th>Trạng thái hoạt động</th>' +
            '<th>Đăng nhập lần cuối</th>' +
            '<th>Số lần đăng nhập sai</th>' +
            '<th>Thao tác</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    // Nếu ảnh Drive bị lỗi tải -> thay bằng chữ cái đầu
    wrap.querySelectorAll('img.tkdt-avatar').forEach(function (img) {
      img.addEventListener('error', function () {
        const parent = img.parentElement;
        const nameEl = parent && parent.querySelector('div > div');
        const initial = (nameEl ? nameEl.textContent.trim().charAt(0) : 'D').toUpperCase();
        const fallback = document.createElement('div');
        fallback.className = 'tkdt-avatar';
        fallback.textContent = initial;
        img.replaceWith(fallback);
      });
    });

    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-code');
        const found = allAccounts.find(function (a) { return a.MaDoiTac === code; });
        if (found) openFormModal(found);
      });
    });

    wrap.querySelectorAll('td.cell-no-click').forEach(function (td) {
      td.addEventListener('click', function (e) { e.stopPropagation(); });
    });

    wrap.querySelectorAll('[data-reset-fail]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-reset-fail');
        const found = allAccounts.find(function (a) { return a.MaDoiTac === code; });
        if (found) openResetFailModal(found, false);
      });
    });

    wrap.querySelectorAll('[data-edit-acc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-edit-acc');
        const found = allAccounts.find(function (a) { return a.MaDoiTac === code; });
        if (found) openFormModal(found);
      });
    });

    wrap.querySelectorAll('[data-del-acc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-del-acc');
        const found = allAccounts.find(function (a) { return a.MaDoiTac === code; });
        if (found) openDeleteConfirmModal(found);
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' tài khoản</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="tkdt-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="tkdt-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('tkdt-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; renderTable(); }
      });
      document.getElementById('tkdt-next').addEventListener('click', function () {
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
   * Modal Thêm mới / Chỉnh sửa Tài khoản đối tác
   */
  function openFormModal(acc) {
    const isEdit = !!acc;
    const root = document.getElementById('dynamic-modal-root');

    const maVal = isEdit ? acc.MaDoiTac : 'Tự động sinh (TKDT...)';
    const tenVal = isEdit ? acc.TenDoiTac : '';
    const emailVal = isEdit ? acc.Email : '';
    const initialPwd = isEdit ? '' : generatePartnerPassword();
    let selectedStatus = isEdit ? (acc.TrangThaiHoatDong || 'Đang hoạt động') : 'Đang hoạt động';

    const existingAvatarUrl = isEdit ? (acc.HinhAnhDaiDien || '') : '';
    let croppedAvatarFile = null; // { name, mimeType, base64 }
    let removeExistingAvatar = false;

    const statusControlHtml = !isEdit
      ? '<div style="height:44px;display:flex;align-items:center;">' +
          '<label class="toggle-wrap">' +
            '<input type="checkbox" id="tkdt-f-toggle" checked />' +
            '<span class="toggle-slider"></span>' +
            '<span id="tkdt-f-toggle-label" class="toggle-text">Đang hoạt động</span>' +
          '</label>' +
        '</div>'
      : '<div class="choice-group" id="tkdt-status-group">' +
          STATUS_OPTIONS.map(function (st) {
            return '<button type="button" class="choice-btn ' + (st === selectedStatus ? 'active' : '') + '" data-st="' + Utils.escapeHTML(st) + '">' + Utils.escapeHTML(st) + '</button>';
          }).join('') +
        '</div>';

    const editAuditHtml = isEdit
      ? '<div class="tkdt-audit-box">' +
          '<div class="tkdt-audit-meta">' +
            '<span>Đăng nhập lần cuối: <strong>' + Utils.escapeHTML(acc.DangNhapLanCuoi || 'Chưa đăng nhập') + '</strong></span>' +
            '<span>Số lần sai: <strong id="tkdt-m-fail-count">' + (Number(acc.SoLanDangNhapSai) || 0) + '</strong></span>' +
          '</div>' +
          ((Number(acc.SoLanDangNhapSai) > 0 || acc.TrangThaiHoatDong === 'Tạm khoá')
            ? '<button type="button" id="tkdt-m-reset-fail" class="btn-sm-outline">Reset số lần sai về 0</button>'
            : '') +
        '</div>'
      : '';

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-lg" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + (isEdit ? 'Chi tiết & Chỉnh sửa Tài khoản đối tác' : 'Thêm mới Tài khoản đối tác') + '</h3>' +
            '<button type="button" class="modal-x-btn" id="tkdt-m-x">✕</button>' +
          '</div>' +

          '<div id="tkdt-m-alert" class="alert alert-error hidden"></div>' +

          '<input type="file" id="tkdt-f-avatar-input" class="hidden" accept="image/*" />' +

          '<form id="tkdt-form" class="modal-scroll-body" autocomplete="off">' +
            '<!-- KHU VỰC ẢNH ĐẠI DIỆN (CROP 1:1, ĐỔI / XOÁ ẢNH) -->' +
            '<div class="tkdt-avatar-editor">' +
              '<div id="tkdt-avatar-preview" class="tkdt-avatar-preview"></div>' +
              '<div class="tkdt-avatar-controls">' +
                '<div style="font-size:13.5px;font-weight:700;color:var(--text-main);">Ảnh đại diện đối tác</div>' +
                '<div id="tkdt-avatar-note" class="muted-note"></div>' +
                '<div class="tkdt-avatar-btns">' +
                  '<button type="button" id="tkdt-btn-pick-avatar" class="btn-sm-primary">Chọn & cắt ảnh</button>' +
                  '<button type="button" id="tkdt-btn-clear-avatar" class="btn-sm-danger hidden">Xoá ảnh</button>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label>Mã đối tác</label>' +
                '<input type="text" value="' + Utils.escapeHTML(maVal) + '" disabled class="input-disabled" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="tkdt-f-email">Email đăng nhập <span class="req">*</span></label>' +
                '<input type="email" id="tkdt-f-email" value="' + Utils.escapeHTML(emailVal) + '" placeholder="Ví dụ: doitac@congty.vn" required />' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="tkdt-f-ten">Tên đối tác <span class="req">*</span></label>' +
              '<input type="text" id="tkdt-f-ten" value="' + Utils.escapeHTML(tenVal) + '" placeholder="Nhập tên đối tác / tổ chức" required />' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="tkdt-f-pwd">' +
                (isEdit ? 'Đặt lại mật khẩu mới <span class="muted-note">(Để trống nếu giữ nguyên mật khẩu hiện tại)</span>' : 'Mật khẩu khởi tạo <span class="req">*</span> <span class="muted-note">(Tối thiểu 8 ký tự, gồm chữ và số — tự động mã hoá MD5)</span>') +
              '</label>' +
              '<div class="tkdt-pwd-row">' +
                '<input type="text" id="tkdt-f-pwd" value="' + Utils.escapeHTML(initialPwd) + '" placeholder="' + (isEdit ? 'Nhập mật khẩu mới hoặc bấm Tạo MK mới...' : 'Nhập mật khẩu hoặc bấm Đổi mật khẩu') + '" autocomplete="new-password" ' + (isEdit ? '' : 'required') + ' />' +
                '<button type="button" id="tkdt-btn-gen-pwd" class="tkdt-pwd-btn">' + (isEdit ? 'Tạo MK mới' : 'Đổi mật khẩu') + '</button>' +
                '<button type="button" id="tkdt-btn-copy-pwd" class="tkdt-pwd-btn">Sao chép</button>' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label>Trạng thái hoạt động <span class="req">*</span></label>' +
              statusControlHtml +
            '</div>' +

            editAuditHtml +
          '</form>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;flex-wrap:wrap;">' +
            (isEdit
              ? '<button type="button" id="tkdt-m-delete" class="btn-outline-danger">Xoá tài khoản</button>'
              : '<span></span>') +
            '<div class="modal-actions">' +
              '<button type="button" id="tkdt-m-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="tkdt-m-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('tkdt-m-alert');
    const avatarInput = document.getElementById('tkdt-f-avatar-input');
    const avatarPreviewEl = document.getElementById('tkdt-avatar-preview');
    const avatarNoteEl = document.getElementById('tkdt-avatar-note');
    const pickAvatarBtn = document.getElementById('tkdt-btn-pick-avatar');
    const clearAvatarBtn = document.getElementById('tkdt-btn-clear-avatar');
    const tenInput = document.getElementById('tkdt-f-ten');
    const pwdInput = document.getElementById('tkdt-f-pwd');

    function showAlert(msg) {
      if (!msg) { alertEl.classList.add('hidden'); return; }
      alertEl.textContent = msg;
      alertEl.classList.remove('hidden');
    }

    function refreshAvatarUI() {
      const displayName = tenInput.value.trim() || tenVal || 'D';
      const initial = displayName.charAt(0).toUpperCase();

      if (croppedAvatarFile) {
        avatarPreviewEl.innerHTML = '<img src="' + croppedAvatarFile.base64 + '" alt="Avatar preview" />';
        pickAvatarBtn.textContent = 'Đổi ảnh khác';
        clearAvatarBtn.textContent = 'Huỷ ảnh mới';
        clearAvatarBtn.className = 'btn-sm-danger';
        avatarNoteEl.textContent = existingAvatarUrl
          ? 'Ảnh mới đã cắt — sẽ thay thế và xoá ảnh cũ trên Drive khi lưu.'
          : 'Ảnh đại diện mới đã cắt sẵn sàng tải lên.';
      } else if (existingAvatarUrl && !removeExistingAvatar) {
        const src = resolveAvatarSrc(existingAvatarUrl);
        avatarPreviewEl.innerHTML = '<img src="' + src + '" alt="Avatar" referrerpolicy="no-referrer" />';
        const imgEl = avatarPreviewEl.querySelector('img');
        if (imgEl) {
          imgEl.addEventListener('error', function () {
            avatarPreviewEl.textContent = initial;
          });
        }
        pickAvatarBtn.textContent = 'Đổi ảnh đại diện';
        clearAvatarBtn.textContent = 'Xoá ảnh';
        clearAvatarBtn.className = 'btn-sm-danger';
        avatarNoteEl.textContent = 'Đang dùng ảnh đại diện đã lưu trên Google Drive.';
      } else if (removeExistingAvatar && existingAvatarUrl) {
        avatarPreviewEl.textContent = initial;
        pickAvatarBtn.textContent = 'Chọn ảnh mới';
        clearAvatarBtn.textContent = 'Hoàn tác';
        clearAvatarBtn.className = 'btn-sm-outline';
        avatarNoteEl.textContent = 'Ảnh đại diện cũ sẽ bị xoá khỏi Google Drive khi lưu.';
      } else {
        avatarPreviewEl.textContent = initial;
        pickAvatarBtn.textContent = 'Chọn & cắt ảnh';
        clearAvatarBtn.className = 'btn-sm-danger hidden';
        avatarNoteEl.textContent = 'Hỗ trợ JPG, PNG, WEBP. Ảnh sẽ được cắt vuông 1:1 gọn nhẹ.';
      }
    }

    tenInput.addEventListener('input', function () {
      if (!croppedAvatarFile && (!existingAvatarUrl || removeExistingAvatar)) {
        refreshAvatarUI();
      }
    });

    pickAvatarBtn.addEventListener('click', function () {
      avatarInput.value = '';
      avatarInput.click();
    });

    avatarInput.addEventListener('change', function () {
      const file = avatarInput.files && avatarInput.files[0];
      if (!file) return;
      AvatarCropper.open(file, function (croppedObj) {
        croppedAvatarFile = croppedObj;
        removeExistingAvatar = false;
        refreshAvatarUI();
      });
    });

    clearAvatarBtn.addEventListener('click', function () {
      avatarInput.value = '';
      if (croppedAvatarFile) {
        croppedAvatarFile = null;
      } else if (existingAvatarUrl && !removeExistingAvatar) {
        removeExistingAvatar = true;
      } else if (existingAvatarUrl && removeExistingAvatar) {
        removeExistingAvatar = false;
      }
      refreshAvatarUI();
    });

    // Tự sinh lại mật khẩu & Sao chép
    document.getElementById('tkdt-btn-gen-pwd').addEventListener('click', function () {
      pwdInput.value = generatePartnerPassword();
    });

    document.getElementById('tkdt-btn-copy-pwd').addEventListener('click', async function () {
      const val = pwdInput.value.trim();
      if (!val) {
        Utils.showToast('Chưa có mật khẩu để sao chép.', 'error');
        return;
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(val);
          Utils.showToast('Đã sao chép mật khẩu vào bộ nhớ tạm.', 'success');
        } else {
          pwdInput.select();
          document.execCommand('copy');
          Utils.showToast('Đã sao chép mật khẩu.', 'success');
        }
      } catch (e) {
        Utils.showToast('Không thể tự động sao chép, vui lòng copy thủ công.', 'error');
      }
    });

    // Trạng thái hoạt động (Bật/Tắt khi thêm mới; Bấm chọn 3 trạng thái khi chỉnh sửa)
    if (!isEdit) {
      const toggleEl = document.getElementById('tkdt-f-toggle');
      const toggleLbl = document.getElementById('tkdt-f-toggle-label');
      toggleEl.addEventListener('change', function () {
        selectedStatus = toggleEl.checked ? 'Đang hoạt động' : 'Ngừng hoạt động';
        toggleLbl.textContent = selectedStatus;
      });
    } else {
      root.querySelectorAll('#tkdt-status-group .choice-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          selectedStatus = btn.getAttribute('data-st');
          root.querySelectorAll('#tkdt-status-group .choice-btn').forEach(function (b) {
            b.classList.toggle('active', b === btn);
          });
        });
      });

      const resetBtn = document.getElementById('tkdt-m-reset-fail');
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          openResetFailModal(acc, true);
        });
      }

      document.getElementById('tkdt-m-delete').addEventListener('click', function () {
        openDeleteConfirmModal(acc);
      });
    }

    document.getElementById('tkdt-m-x').addEventListener('click', closeMainModal);
    document.getElementById('tkdt-m-cancel').addEventListener('click', closeMainModal);

    document.getElementById('tkdt-m-save').addEventListener('click', async function () {
      showAlert('');

      const ten = tenInput.value.trim();
      const email = document.getElementById('tkdt-f-email').value.trim().toLowerCase();
      const password = pwdInput.value.trim();

      if (!ten) {
        showAlert('Vui lòng nhập Tên đối tác.');
        return;
      }
      if (!email || !isValidEmail(email)) {
        showAlert('Vui lòng nhập địa chỉ Email đúng định dạng.');
        return;
      }
      if (!isEdit && !isValidPassword(password)) {
        showAlert('Mật khẩu phải có tối thiểu 8 ký tự, bao gồm cả chữ và số.');
        return;
      }
      if (isEdit && password && !isValidPassword(password)) {
        showAlert('Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm cả chữ và số.');
        return;
      }

      const btn = this;
      btn.disabled = true;
      btn.textContent = croppedAvatarFile ? 'Đang tải ảnh & lưu...' : 'Đang lưu...';

      try {
        const action = isEdit ? 'taiKhoanDoiTac.update' : 'taiKhoanDoiTac.create';
        const payload = {
          TenDoiTac: ten,
          Email: email,
          TrangThaiHoatDong: selectedStatus,
          MatKhau: password,
          avatarFile: croppedAvatarFile
        };

        if (isEdit) {
          payload.MaDoiTac = acc.MaDoiTac;
          payload.removeAvatar = removeExistingAvatar;
        }

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          showAlert(res.message || 'Lưu tài khoản thất bại.');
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
        btn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản';
      }
    });

    refreshAvatarUI();
  }

  /**
   * Popup xác nhận Reset số lần đăng nhập sai về 0
   */
  function openResetFailModal(acc, closeMainOnDone) {
    const overlay = document.getElementById('picker-modal-root');
    const isLocked = acc.TrangThaiHoatDong === 'Tạm khoá';

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3>Reset số lần đăng nhập sai</h3>' +
          '</div>' +
          '<p class="modal-desc">' +
            Utils.escapeHTML('Đặt lại số lần đăng nhập sai của tài khoản "' + acc.TenDoiTac + ' (' + acc.Email + ')" từ ' + (Number(acc.SoLanDangNhapSai) || 0) + ' về 0?') +
          '</p>' +
          (isLocked
            ? '<label class="tkdt-unlock-check">' +
                '<input type="checkbox" id="tkdt-rf-unlock" checked />' +
                '<span>Đồng thời mở khoá tài khoản sang "Đang hoạt động"</span>' +
              '</label>'
            : '') +
          '<div id="tkdt-rf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="tkdt-rf-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="tkdt-rf-ok" class="btn-primary">Xác nhận Reset</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('tkdt-rf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('tkdt-rf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('tkdt-rf-alert');
      const unlockCb = document.getElementById('tkdt-rf-unlock');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xử lý...';

      try {
        const res = await ApiClient.request('taiKhoanDoiTac.resetFailCount', {
          MaDoiTac: acc.MaDoiTac,
          unlockIfLocked: !!(unlockCb && unlockCb.checked)
        });
        if (!res.ok) {
          alertEl.textContent = res.message || 'Không thể đặt lại số lần sai.';
          alertEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Xác nhận Reset';
          return;
        }
        if (closeMainOnDone) closeMainModal();
        else closeOverlayModal();
        Utils.showToast(res.message, 'success');
        loadData();
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Xác nhận Reset';
      }
    });
  }

  /**
   * Popup xác nhận xoá Tài khoản đối tác
   */
  function openDeleteConfirmModal(acc) {
    const overlay = document.getElementById('picker-modal-root');
    const avatarNote = acc.HinhAnhDaiDien
      ? ' Ảnh đại diện trên Google Drive cũng sẽ bị xoá để tiết kiệm dung lượng.'
      : '';

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="text-danger">Xác nhận xoá Tài khoản đối tác</h3>' +
          '</div>' +
          '<p class="modal-desc">' +
            Utils.escapeHTML('Bạn có chắc chắn muốn xoá tài khoản "' + acc.TenDoiTac + ' (' + acc.Email + ')" không?' + avatarNote) +
          '</p>' +
          '<div id="tkdt-del-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="tkdt-del-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="tkdt-del-ok" class="btn-danger">Xác nhận xoá</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('tkdt-del-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('tkdt-del-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('tkdt-del-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xoá...';

      try {
        const res = await ApiClient.request('taiKhoanDoiTac.delete', {
          MaDoiTac: acc.MaDoiTac
        });
        if (!res.ok) {
          alertEl.textContent = res.message || 'Không thể xoá tài khoản.';
          alertEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Xác nhận xoá';
          return;
        }
        closeMainModal();
        Utils.showToast(res.message, 'success');
        loadData();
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