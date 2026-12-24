(function () {
  let currentUser = null;

  const PROJECT_GROUP_ROUTES = ['du-an', 'khach-hang-doi-tac', 'ho-so-du-an', 'tien-do-thanh-toan'];

  const els = {
    bootLoader: document.getElementById('boot-loader'),
    loginView: document.getElementById('login-view'),
    appView: document.getElementById('app-view'),
    loginForm: document.getElementById('login-form'),
    loginAlert: document.getElementById('login-alert'),
    btnLoginSubmit: document.getElementById('btn-login-submit'),
    usernameInput: document.getElementById('username'),
    passwordInput: document.getElementById('password'),
    togglePasswordBtn: document.getElementById('toggle-password'),
    forgotPasswordBtn: document.getElementById('btn-forgot-password'),
    logoutBtn: document.getElementById('btn-logout'),
    sidebar: document.getElementById('sidebar'),
    toggleSidebarBtn: document.getElementById('btn-toggle-sidebar'),
    navGroupHoSoThanhToan: document.getElementById('nav-group-ho-so-thanh-toan'),
    userProfileBox: document.getElementById('user-profile-box'),
    pageTitle: document.getElementById('page-title'),
    pageBreadcrumb: document.getElementById('page-breadcrumb'),
    workspaceContent: document.getElementById('workspace-content'),
    modalCloseBtn: document.getElementById('modal-close-btn')
  };

  const ROUTE_META = {
    'dashboard':          { group: 'Tổng quan', title: 'Bảng điều khiển' },
    'nam-tai-chinh':      { group: 'CÀI ĐẶT', title: 'Năm tài chính' },
    'nhom-chi-phi':       { group: 'CÀI ĐẶT', title: 'Nhóm chi phí' },
    'phe-duyet-chi-phi':  { group: 'GIẢI NGÂN CHI PHÍ', title: 'Phê duyệt chi phí' },
    'hoa-don-ban-ra':     { group: 'HOÁ ĐƠN', title: 'Hoá đơn bán ra' },
    'hoa-don-mua-vao':    { group: 'HOÁ ĐƠN', title: 'Hoá đơn mua vào' },
    'bang-luong':         { group: 'BẢNG LƯƠNG - SAO KÊ', title: 'Bảng lương' },
    'sao-ke-ngan-hang':   { group: 'BẢNG LƯƠNG - SAO KÊ', title: 'Sao kê ngân hàng' },
    'bc-thue-gtgt':       { group: 'BÁO CÁO TUÂN THỦ', title: 'Thuế Giá trị gia tăng' },
    'bc-thue-tncn':       { group: 'BÁO CÁO TUÂN THỦ', title: 'Thuế Thu nhập cá nhân' },
    'bc-thue-tndn':       { group: 'BÁO CÁO TUÂN THỦ', title: 'Thuế Thu nhập doanh nghiệp' },
    'tai-khoan-doi-tac':  { group: 'TÀI KHOẢN', title: 'Tài khoản đối tác' },
    'bao-cao-chi-phi':    { group: 'BÁO CÁO', title: 'Báo cáo chi phí' },
    'du-an':              { group: 'HỒ SƠ THANH TOÁN', title: 'Dự án' },
    'khach-hang-doi-tac': { group: 'HỒ SƠ THANH TOÁN', title: 'Khách hàng - Đối tác' },
    'ho-so-du-an':        { group: 'HỒ SƠ THANH TOÁN', title: 'Hồ sơ dự án' },
    'tien-do-thanh-toan': { group: 'HỒ SƠ THANH TOÁN', title: 'Tiến độ thanh toán' }
  };

  function hasPhanHeDuAn() {
    return !!(currentUser && currentUser.permissions && currentUser.permissions.phanHeDuAn === true);
  }

  function applyMenuPermissions() {
    if (els.navGroupHoSoThanhToan) {
      els.navGroupHoSoThanhToan.classList.toggle('hidden', !hasPhanHeDuAn());
    }
  }

  function showLoginError(msg) {
    if (!msg) {
      els.loginAlert.classList.add('hidden');
      els.loginAlert.textContent = '';
      return;
    }
    els.loginAlert.textContent = msg;
    els.loginAlert.classList.remove('hidden');
  }

  function renderUserProfile(user) {
    const safeName = Utils.escapeHTML(user.hoTen || user.email);
    const safeCode = Utils.escapeHTML(user.maNhanVien);
    const safeAvatarUrl = Utils.sanitizeUrl(user.hinhAnhDaiDien);

    let roleBadge = 'Kế toán viên';
    if (user.permissions && user.permissions.capAdmin) {
      roleBadge = 'Admin Kế toán';
    } else if (user.permissions && user.permissions.capQuanLy) {
      roleBadge = 'Quản lý Kế toán';
    }

    const initial = Utils.escapeHTML((user.hoTen || user.email || 'K').trim().charAt(0).toUpperCase());
    const avatarHtml = safeAvatarUrl
      ? '<img class="user-avatar" src="' + safeAvatarUrl + '" alt="Avatar" />'
      : '<div class="user-avatar">' + initial + '</div>';

    els.userProfileBox.innerHTML =
      avatarHtml +
      '<div class="user-meta">' +
        '<strong>' + safeName + ' (' + safeCode + ')</strong>' +
        '<span>' + Utils.escapeHTML(roleBadge) + '</span>' +
      '</div>';
  }

  function navigateTo(routeKey) {
    const meta = ROUTE_META[routeKey] || ROUTE_META['dashboard'];

    if (PROJECT_GROUP_ROUTES.indexOf(routeKey) !== -1 && !hasPhanHeDuAn()) {
      Utils.showToast('Tài khoản của bạn chưa được cấp quyền Phân hệ Dự án để truy cập nhóm Hồ sơ thanh toán.', 'error');
      els.pageTitle.textContent = meta.title;
      els.pageBreadcrumb.textContent = meta.group + ' / ' + meta.title;
      els.workspaceContent.innerHTML =
        '<div class="module-placeholder">' +
          '<h3 class="text-danger">Không có quyền truy cập</h3>' +
          '<p>Nhóm <strong>HỒ SƠ THANH TOÁN</strong> yêu cầu tài khoản có quyền <strong>PhanHe_DuAn = TRUE</strong>.</p>' +
        '</div>';
      return;
    }

    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-route') === routeKey);
    });

    els.pageTitle.textContent = meta.title;
    els.pageBreadcrumb.textContent = meta.group + ' / ' + meta.title;

    if (routeKey === 'dashboard') {
      DashboardModule.render(els.workspaceContent, currentUser, navigateTo);
      return;
    }

    if (routeKey === 'nam-tai-chinh') {
      NamTaiChinhModule.render(els.workspaceContent);
      return;
    }

    if (routeKey === 'nhom-chi-phi') {
      NhomChiPhiModule.render(els.workspaceContent);
      return;
    }

    if (routeKey === 'phe-duyet-chi-phi') {
      PheDuyetChiPhiModule.render(els.workspaceContent);
      return;
    }

    if (routeKey === 'hoa-don-ban-ra') {
      HoaDonModule.render(els.workspaceContent, 'banRa');
      return;
    }

    if (routeKey === 'hoa-don-mua-vao') {
      HoaDonModule.render(els.workspaceContent, 'muaVao');
      return;
    }

    if (routeKey === 'bang-luong') {
      BangLuongSaoKeModule.render(els.workspaceContent, 'bangLuong');
      return;
    }

    if (routeKey === 'sao-ke-ngan-hang') {
      BangLuongSaoKeModule.render(els.workspaceContent, 'saoKe');
      return;
    }

    if (routeKey === 'bc-thue-gtgt') {
      BaoCaoTuanThuModule.render(els.workspaceContent, 'BaoCaoQTThueGTGT');
      return;
    }

    if (routeKey === 'bc-thue-tncn') {
      BaoCaoTuanThuModule.render(els.workspaceContent, 'BaoCaoQTThueTNCN');
      return;
    }

    if (routeKey === 'bc-thue-tndn') {
      BaoCaoTuanThuModule.render(els.workspaceContent, 'BaoCaoQTThueTNDN');
      return;
    }

    if (routeKey === 'tai-khoan-doi-tac') {
      TaiKhoanDoiTacModule.render(els.workspaceContent);
      return;
    }

    if (routeKey === 'du-an') {
      DuAnModule.render(els.workspaceContent);
      return;
    }

    if (routeKey === 'khach-hang-doi-tac') {
      KhachHangDoiTacModule.render(els.workspaceContent);
      return;
    }

    if (routeKey === 'ho-so-du-an') {
      HoSoDuAnModule.render(els.workspaceContent);
      return;
    }

    if (routeKey === 'tien-do-thanh-toan') {
      TienDoThanhToanModule.render(els.workspaceContent);
      return;
    }

    els.workspaceContent.innerHTML =
      '<div class="module-placeholder">' +
        '<h3>Phân mục: ' + Utils.escapeHTML(meta.title) + '</h3>' +
        '<p>Khung giao diện đã sẵn sàng kết nối API cho nhóm <strong>' + Utils.escapeHTML(meta.group) + '</strong>.</p>' +
      '</div>';
  }

  function enterAuthenticatedApp(user, idleSeconds) {
    currentUser = user;
    renderUserProfile(user);
    applyMenuPermissions();

    els.loginForm.reset();
    showLoginError('');
    els.loginView.classList.add('hidden');
    els.appView.classList.remove('hidden');

    navigateTo('dashboard');

    IdleWatcher.start(idleSeconds || APP_CONFIG.IDLE_TIMEOUT_SECONDS, async function () {
      await performLogout('Phiên làm việc đã tự động đăng xuất do không có thao tác trong 1 giờ.');
    });
  }

  async function performLogout(reasonMessage) {
    IdleWatcher.stop();
    const existingToken = ApiClient.getToken();
    ApiClient.setToken('');
    currentUser = null;
    applyMenuPermissions();

    if (existingToken) {
      try {
        await ApiClient.request('logout', {});
      } catch (e) {
        // Bỏ qua lỗi mạng khi đăng xuất
      }
    }

    els.appView.classList.add('hidden');
    els.loginView.classList.remove('hidden');
    els.passwordInput.value = '';

    if (reasonMessage) {
      showLoginError(reasonMessage);
    }
  }

  async function bootstrapSession() {
    const token = ApiClient.getToken();
    if (!token) return;

    els.bootLoader.classList.remove('hidden');
    try {
      const res = await ApiClient.request('checkSession', {});
      if (res.ok && res.data && res.data.user) {
        enterAuthenticatedApp(res.data.user, res.data.idleTimeoutSeconds);
      } else {
        ApiClient.setToken('');
        showLoginError(res.message || 'Phiên đăng nhập không còn hiệu lực.');
      }
    } catch (err) {
      showLoginError('Không thể kiểm tra phiên làm việc: ' + err.message);
    } finally {
      els.bootLoader.classList.add('hidden');
    }
  }

  function bindEvents() {
    ApiClient.setUnauthorizedHandler(function (message) {
      IdleWatcher.stop();
      currentUser = null;
      applyMenuPermissions();
      els.appView.classList.add('hidden');
      els.loginView.classList.remove('hidden');
      showLoginError(message);
    });

    els.loginForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      showLoginError('');

      const email = els.usernameInput.value.trim().toLowerCase();
      const password = els.passwordInput.value;

      if (!email || !password) {
        showLoginError('Vui lòng nhập đầy đủ Email và mật khẩu.');
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        showLoginError('Vui lòng nhập đúng định dạng Email.');
        return;
      }

      els.btnLoginSubmit.disabled = true;
      els.btnLoginSubmit.querySelector('span').textContent = 'Đang xác thực...';

      try {
        const res = await ApiClient.request('login', {
          email: email,
          password: password
        });

        if (!res.ok) {
          showLoginError(res.message || 'Đăng nhập thất bại.');
          return;
        }

        ApiClient.setToken(res.data.token);
        enterAuthenticatedApp(res.data.user, res.data.idleTimeoutSeconds);
      } catch (err) {
        showLoginError('Lỗi kết nối máy chủ: ' + err.message);
      } finally {
        els.btnLoginSubmit.disabled = false;
        els.btnLoginSubmit.querySelector('span').textContent = 'Đăng nhập hệ thống';
      }
    });

    els.togglePasswordBtn.addEventListener('click', function () {
      const isPwd = els.passwordInput.type === 'password';
      els.passwordInput.type = isPwd ? 'text' : 'password';
      els.togglePasswordBtn.textContent = isPwd ? 'Ẩn' : 'Hiện';
    });

    els.forgotPasswordBtn.addEventListener('click', function () {
      Utils.showModal('Quên mật khẩu', 'Vui lòng thực hiện chức năng này tại MSEC One.');
    });

    els.modalCloseBtn.addEventListener('click', Utils.hideModal);

    els.logoutBtn.addEventListener('click', function () {
      performLogout('');
    });

    els.toggleSidebarBtn.addEventListener('click', function () {
      els.sidebar.classList.toggle('collapsed');
    });

    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const route = btn.getAttribute('data-route');
        navigateTo(route);
      });
    });
  }

  bindEvents();
  bootstrapSession();
})();