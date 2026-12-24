const DashboardModule = (function () {
  let containerEl = null;
  let currentUser = null;
  let navigateFn = null;
  let summaryData = null;

  // Trạng thái tab/lọc bên trong từng box
  let box2Tab = 'expiring';     // 'expiring' | 'draft'
  let box3Filter = 'ALL';       // 'ALL' | 'SCAN' | 'MEM'
  let box4Filter = 'ALL';       // 'ALL' | 'banRa' | 'muaVao'
  let box5Filter = 'ALL';       // 'ALL' | 'banRa' | 'muaVao'

  function formatMoney(num) {
    return (Number(num) || 0).toLocaleString('vi-VN') + ' ₫';
  }

  function render(targetEl, user, onNavigate) {
    containerEl = targetEl;
    currentUser = user;
    navigateFn = typeof onNavigate === 'function' ? onNavigate : function () {};

    box2Tab = 'expiring';
    box3Filter = 'ALL';
    box4Filter = 'ALL';
    box5Filter = 'ALL';

    renderLoadingState();
    loadSummary();
  }

  function renderLoadingState() {
    const safeName = Utils.escapeHTML(currentUser ? (currentUser.hoTen || currentUser.email) : '');
    containerEl.innerHTML =
      '<div class="dash-shell">' +
        '<div class="dash-welcome">' +
          '<div>' +
            '<h3>Xin chào, ' + safeName + '</h3>' +
            '<p>Đang tổng hợp dữ liệu cảnh báo và danh sách cần xử lý trên toàn hệ thống...</p>' +
          '</div>' +
        '</div>' +
        '<div class="table-card"><div class="table-state">Đang tải tổng quan Bảng điều khiển...</div></div>' +
      '</div>';
  }

  async function loadSummary() {
    try {
      const res = await ApiClient.request('dashboard.getSummary', {});
      if (!res.ok) {
        containerEl.innerHTML =
          '<div class="dash-shell">' +
            '<div class="table-card"><div class="table-state error">' + Utils.escapeHTML(res.message || 'Không thể tải tổng quan.') + '</div></div>' +
          '</div>';
        return;
      }
      summaryData = res.data || {};
      paintDashboard();
    } catch (err) {
      containerEl.innerHTML =
        '<div class="dash-shell">' +
          '<div class="table-card"><div class="table-state error">Lỗi tải tổng quan: ' + Utils.escapeHTML(err.message) + '</div></div>' +
        '</div>';
    }
  }

  function openHoSoPopup(rec) {
    if (!rec) return;
    if (typeof HoaDonModals !== 'undefined' && typeof HoaDonModals.openHoSoDetailModal === 'function') {
      HoaDonModals.openHoSoDetailModal(rec);
    } else {
      navigateFn('ho-so-du-an');
    }
  }

  function openHoaDonPopup(inv) {
    if (!inv) return;
    if (typeof TienDoThanhToanModals !== 'undefined' && typeof TienDoThanhToanModals.openHoaDonDetailModal === 'function') {
      const proj = inv.MaDuAn ? { MaDuAn: inv.MaDuAn, TenDuAn: inv.TenDuAn || '' } : null;
      TienDoThanhToanModals.openHoaDonDetailModal(inv, inv.kind, proj, []);
    } else {
      navigateFn(inv.kind === 'banRa' ? 'hoa-don-ban-ra' : 'hoa-don-mua-vao');
    }
  }

  function paintDashboard() {
    const d = summaryData || {};
    const safeName = Utils.escapeHTML(currentUser ? (currentUser.hoTen || currentUser.email) : '');

    const yctt = d.yctt || {
      choXemXetCount: 0,
      choXemXetAmount: 0,
      yeuCauDieuChinhCount: 0,
      yeuCauDieuChinhAmount: 0
    };
    const totalYcttCount = (yctt.choXemXetCount || 0) + (yctt.yeuCauDieuChinhCount || 0);
    const totalYcttAmount = (yctt.choXemXetAmount || 0) + (yctt.yeuCauDieuChinhAmount || 0);

    const showProjectBoxes = d.hasPhanHeDuAn === true;

    const projectRowHtml = showProjectBoxes
      ? '<div class="dash-grid-2">' +
          '<!-- BOX 2: HỒ SƠ DỰ ÁN CÒN 30 NGÀY HẾT HẠN & ĐANG SOẠN THẢO -->' +
          '<section class="dash-box">' +
            '<div class="dash-box-header">' +
              '<div class="dash-box-title-group">' +
                '<span class="dash-box-icon amber">⏱</span>' +
                '<div>' +
                  '<div class="dash-box-title">Hồ sơ dự án cần theo dõi</div>' +
                  '<div class="dash-box-sub">Sắp hết hiệu lực trong 30 ngày &amp; đang soạn thảo</div>' +
                '</div>' +
              '</div>' +
              '<div class="dash-box-actions">' +
                '<button type="button" class="btn-sm-outline" data-dash-jump="ho-so-du-an">Mở Hồ sơ dự án →</button>' +
              '</div>' +
            '</div>' +
            '<div id="dash-box2-subbar" class="dash-subbar"></div>' +
            '<div id="dash-box2-list" class="dash-list-scroll"></div>' +
          '</section>' +

          '<!-- BOX 3: HỒ SƠ DỰ ÁN CHƯA CÓ FILE SCAN / FILE MỀM -->' +
          '<section class="dash-box">' +
            '<div class="dash-box-header">' +
              '<div class="dash-box-title-group">' +
                '<span class="dash-box-icon red">📎</span>' +
                '<div>' +
                  '<div class="dash-box-title">Hồ sơ dự án thiếu FileScan / FileMem</div>' +
                  '<div class="dash-box-sub">Cần bổ sung bản mềm hoặc bản scan đã ký</div>' +
                '</div>' +
              '</div>' +
              '<div class="dash-box-actions">' +
                '<button type="button" class="btn-sm-outline" data-dash-jump="ho-so-du-an">Mở Hồ sơ dự án →</button>' +
              '</div>' +
            '</div>' +
            '<div id="dash-box3-subbar" class="dash-subbar"></div>' +
            '<div id="dash-box3-list" class="dash-list-scroll"></div>' +
          '</section>' +
        '</div>'
      : '';

    containerEl.innerHTML =
      '<div class="dash-shell">' +
        '<!-- BANNER CHÀO & LÀM MỚI -->' +
        '<div class="dash-welcome">' +
          '<div>' +
            '<h3>Xin chào, ' + safeName + '</h3>' +
            '<p>Tổng hợp các yêu cầu thanh toán, hồ sơ dự án và hoá đơn cần kiểm tra, hoàn thiện.</p>' +
          '</div>' +
          '<div class="dash-welcome-right">' +
            (d.generatedAt ? '<span class="dash-updated-pill">Cập nhật: ' + Utils.escapeHTML(d.generatedAt) + '</span>' : '') +
            '<button type="button" id="dash-btn-refresh" class="dash-refresh-btn">Làm mới số liệu</button>' +
          '</div>' +
        '</div>' +

        '<!-- BOX 1: THỐNG KÊ TỔNG SỐ YCTT CHỜ XEM XÉT & YÊU CẦU ĐIỀU CHỈNH -->' +
        '<section class="dash-box">' +
          '<div class="dash-box-header">' +
            '<div class="dash-box-title-group">' +
              '<span class="dash-box-icon blue">₫</span>' +
              '<div>' +
                '<div class="dash-box-title">Thống kê Yêu cầu thanh toán cần xử lý</div>' +
                '<div class="dash-box-sub">Tổng hợp các yêu cầu đang ở trạng thái Chờ xem xét và Yêu cầu điều chỉnh</div>' +
              '</div>' +
            '</div>' +
            '<div class="dash-box-actions">' +
              '<button type="button" class="btn-sm-primary" data-dash-jump="phe-duyet-chi-phi">Đi tới Phê duyệt chi phí →</button>' +
            '</div>' +
          '</div>' +
          '<div class="dash-yctt-grid">' +
            '<button type="button" class="dash-kpi-tile total" data-dash-jump="phe-duyet-chi-phi">' +
              '<div class="dash-kpi-top">' +
                '<span class="dash-kpi-name">Tổng YCTT cần chú ý</span>' +
                '<span class="badge badge-info">2 trạng thái</span>' +
              '</div>' +
              '<div class="dash-kpi-count">' + totalYcttCount + '</div>' +
              '<div class="dash-kpi-amount">Tổng giá trị: ' + Utils.escapeHTML(formatMoney(totalYcttAmount)) + '</div>' +
            '</button>' +

            '<button type="button" class="dash-kpi-tile review" data-dash-jump="phe-duyet-chi-phi">' +
              '<div class="dash-kpi-top">' +
                '<span class="dash-kpi-name">Chờ xem xét</span>' +
                '<span class="badge badge-warning">Cần duyệt</span>' +
              '</div>' +
              '<div class="dash-kpi-count">' + (yctt.choXemXetCount || 0) + '</div>' +
              '<div class="dash-kpi-amount">Tổng tiền: ' + Utils.escapeHTML(formatMoney(yctt.choXemXetAmount)) + '</div>' +
            '</button>' +

            '<button type="button" class="dash-kpi-tile adjust" data-dash-jump="phe-duyet-chi-phi">' +
              '<div class="dash-kpi-top">' +
                '<span class="dash-kpi-name">Yêu cầu điều chỉnh</span>' +
                '<span class="badge badge-orange">Chờ bổ sung</span>' +
              '</div>' +
              '<div class="dash-kpi-count">' + (yctt.yeuCauDieuChinhCount || 0) + '</div>' +
              '<div class="dash-kpi-amount">Tổng tiền: ' + Utils.escapeHTML(formatMoney(yctt.yeuCauDieuChinhAmount)) + '</div>' +
            '</button>' +
          '</div>' +
        '</section>' +

        projectRowHtml +

        '<!-- HÀNG 3: 2 BOX HOÁ ĐƠN (HOÁ ĐƠN NHÁP & CHƯA CÓ FILE HOÁ ĐƠN) -->' +
        '<div class="dash-grid-2">' +
          '<!-- BOX 4: HOÁ ĐƠN MUA VÀO / BÁN RA TRẠNG THÁI HOÁ ĐƠN NHÁP -->' +
          '<section class="dash-box">' +
            '<div class="dash-box-header">' +
              '<div class="dash-box-title-group">' +
                '<span class="dash-box-icon teal">✎</span>' +
                '<div>' +
                  '<div class="dash-box-title">Hoá đơn trạng thái Hoá đơn nháp</div>' +
                  '<div class="dash-box-sub">Tổng hợp cả Hoá đơn bán ra và Hoá đơn mua vào</div>' +
                '</div>' +
              '</div>' +
              '<div class="dash-box-actions">' +
                '<button type="button" class="btn-sm-outline" data-dash-jump="hoa-don-ban-ra">HĐ bán ra</button>' +
                '<button type="button" class="btn-sm-outline" data-dash-jump="hoa-don-mua-vao">HĐ mua vào</button>' +
              '</div>' +
            '</div>' +
            '<div id="dash-box4-subbar" class="dash-subbar"></div>' +
            '<div id="dash-box4-list" class="dash-list-scroll"></div>' +
          '</section>' +

          '<!-- BOX 5: HOÁ ĐƠN CHƯA CÓ FILE HOÁ ĐƠN -->' +
          '<section class="dash-box">' +
            '<div class="dash-box-header">' +
              '<div class="dash-box-title-group">' +
                '<span class="dash-box-icon red">📄</span>' +
                '<div>' +
                  '<div class="dash-box-title">Hoá đơn chưa có File hoá đơn</div>' +
                  '<div class="dash-box-sub">Các hoá đơn mua vào / bán ra chưa tải tệp đính kèm</div>' +
                '</div>' +
              '</div>' +
              '<div class="dash-box-actions">' +
                '<button type="button" class="btn-sm-outline" data-dash-jump="hoa-don-ban-ra">HĐ bán ra</button>' +
                '<button type="button" class="btn-sm-outline" data-dash-jump="hoa-don-mua-vao">HĐ mua vào</button>' +
              '</div>' +
            '</div>' +
            '<div id="dash-box5-subbar" class="dash-subbar"></div>' +
            '<div id="dash-box5-list" class="dash-list-scroll"></div>' +
          '</section>' +
        '</div>' +
      '</div>';

    document.getElementById('dash-btn-refresh').addEventListener('click', loadSummary);

    containerEl.querySelectorAll('[data-dash-jump]').forEach(function (el) {
      el.addEventListener('click', function () {
        navigateFn(el.getAttribute('data-dash-jump'));
      });
    });

    if (showProjectBoxes) {
      paintBox2();
      paintBox3();
    }
    paintBox4();
    paintBox5();
  }

  /* =========================================================
   * BOX 2: HỒ SƠ DỰ ÁN CÒN 30 NGÀY HẾT HẠN & ĐANG SOẠN THẢO
   * ========================================================= */
  function paintBox2() {
    const subEl = document.getElementById('dash-box2-subbar');
    const listEl = document.getElementById('dash-box2-list');
    if (!subEl || !listEl) return;

    const expiring = (summaryData && summaryData.hoSoExpiring30) || [];
    const drafts = (summaryData && summaryData.hoSoDraft) || [];

    subEl.innerHTML =
      '<div class="dash-pill-tabs">' +
        '<button type="button" class="dash-pill-tab ' + (box2Tab === 'expiring' ? 'active' : '') + '" data-b2-tab="expiring">' +
          'Còn ≤ 30 ngày hết hạn <span class="dash-pill-cnt">' + expiring.length + '</span>' +
        '</button>' +
        '<button type="button" class="dash-pill-tab ' + (box2Tab === 'draft' ? 'active' : '') + '" data-b2-tab="draft">' +
          'Đang soạn thảo <span class="dash-pill-cnt">' + drafts.length + '</span>' +
        '</button>' +
      '</div>';

    subEl.querySelectorAll('[data-b2-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        box2Tab = btn.getAttribute('data-b2-tab');
        paintBox2();
      });
    });

    const items = box2Tab === 'expiring' ? expiring : drafts;
    if (items.length === 0) {
      listEl.innerHTML = '<div class="dash-empty ok">' +
        (box2Tab === 'expiring'
          ? 'Không có hồ sơ dự án nào sắp hết hạn trong 30 ngày tới.'
          : 'Không có hồ sơ dự án nào đang ở trạng thái Đang soạn thảo.') +
      '</div>';
      return;
    }

    listEl.innerHTML = items.map(function (r, idx) {
      const mvbrCls = r.MuaVaoBanRa === 'Bán ra' ? 'badge-info' : 'badge-orange';
      const rightBadge = box2Tab === 'expiring'
        ? '<span class="badge ' + (r.daysLeft === 0 ? 'badge-danger' : 'badge-orange') + '">' +
            (r.daysLeft === 0 ? 'Hết hạn hôm nay' : ('Còn ' + r.daysLeft + ' ngày')) +
          '</span>'
        : '<span class="badge badge-warning">Đang soạn thảo</span>';

      const rightDate = box2Tab === 'expiring'
        ? ('Hết hạn: ' + (r.NgayHetHieuLuc || '-'))
        : ('Ngày ký: ' + (r.NgayKy || '-'));

      const subParts = [
        r.MaDuAn ? (r.MaDuAn + (r.TenDuAn ? ' - ' + r.TenDuAn : '')) : '',
        r.LoaiHoSoDuAn,
        r.TenKhachHangDoiTac
      ].filter(Boolean);

      return (
        '<div class="dash-row" data-b2-idx="' + idx + '">' +
          '<div class="dash-row-main">' +
            '<div class="dash-row-top">' +
              '<span class="dash-row-code">' + Utils.escapeHTML(r.MaSoHoSo || r.MaHoSoDuAn) + '</span>' +
              '<span class="code-text" style="font-size:11.5px;color:var(--text-muted);">' + Utils.escapeHTML(r.MaHoSoDuAn) + '</span>' +
              (r.MuaVaoBanRa ? '<span class="badge ' + mvbrCls + '">' + Utils.escapeHTML(r.MuaVaoBanRa) + '</span>' : '') +
            '</div>' +
            '<div class="dash-row-sub" title="' + Utils.escapeHTML(subParts.join(' • ')) + '">' + Utils.escapeHTML(subParts.join(' • ') || '-') + '</div>' +
          '</div>' +
          '<div class="dash-row-right">' +
            rightBadge +
            '<span class="dash-row-date">' + Utils.escapeHTML(rightDate) + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-b2-idx]').forEach(function (row) {
      row.addEventListener('click', function () {
        const idx = parseInt(row.getAttribute('data-b2-idx'), 10);
        openHoSoPopup(items[idx]);
      });
    });
  }

  /* =========================================================
   * BOX 3: HỒ SƠ DỰ ÁN CHƯA CÓ FILE SCAN / FILE MỀM
   * ========================================================= */
  function paintBox3() {
    const subEl = document.getElementById('dash-box3-subbar');
    const listEl = document.getElementById('dash-box3-list');
    if (!subEl || !listEl) return;

    const allMissing = (summaryData && summaryData.hoSoMissingFiles) || [];
    const missScanCount = allMissing.filter(function (r) { return r.missingScan; }).length;
    const missMemCount = allMissing.filter(function (r) { return r.missingMem; }).length;

    subEl.innerHTML =
      '<div class="dash-pill-tabs">' +
        '<button type="button" class="dash-pill-tab ' + (box3Filter === 'ALL' ? 'active' : '') + '" data-b3-f="ALL">' +
          'Tất cả <span class="dash-pill-cnt">' + allMissing.length + '</span>' +
        '</button>' +
        '<button type="button" class="dash-pill-tab ' + (box3Filter === 'SCAN' ? 'active' : '') + '" data-b3-f="SCAN">' +
          'Thiếu FileScan <span class="dash-pill-cnt">' + missScanCount + '</span>' +
        '</button>' +
        '<button type="button" class="dash-pill-tab ' + (box3Filter === 'MEM' ? 'active' : '') + '" data-b3-f="MEM">' +
          'Thiếu FileMem <span class="dash-pill-cnt">' + missMemCount + '</span>' +
        '</button>' +
      '</div>';

    subEl.querySelectorAll('[data-b3-f]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        box3Filter = btn.getAttribute('data-b3-f');
        paintBox3();
      });
    });

    const filtered = allMissing.filter(function (r) {
      if (box3Filter === 'SCAN') return r.missingScan;
      if (box3Filter === 'MEM') return r.missingMem;
      return true;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="dash-empty ok">Tất cả hồ sơ dự án đã có đầy đủ FileScan và FileMem.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (r, idx) {
      const subParts = [
        r.MaDuAn ? (r.MaDuAn + (r.TenDuAn ? ' - ' + r.TenDuAn : '')) : '',
        r.LoaiHoSoDuAn,
        r.TenKhachHangDoiTac
      ].filter(Boolean);

      const badges = [];
      if (r.missingScan) badges.push('<span class="badge badge-danger">Thiếu FileScan</span>');
      if (r.missingMem) badges.push('<span class="badge badge-orange">Thiếu FileMem</span>');

      return (
        '<div class="dash-row" data-b3-idx="' + idx + '">' +
          '<div class="dash-row-main">' +
            '<div class="dash-row-top">' +
              '<span class="dash-row-code">' + Utils.escapeHTML(r.MaSoHoSo || r.MaHoSoDuAn) + '</span>' +
              '<span class="code-text" style="font-size:11.5px;color:var(--text-muted);">' + Utils.escapeHTML(r.MaHoSoDuAn) + '</span>' +
            '</div>' +
            '<div class="dash-row-sub" title="' + Utils.escapeHTML(subParts.join(' • ')) + '">' + Utils.escapeHTML(subParts.join(' • ') || '-') + '</div>' +
          '</div>' +
          '<div class="dash-row-right">' +
            '<div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">' + badges.join('') + '</div>' +
            '<span class="dash-row-date">' + Utils.escapeHTML(r.TrangThaiHoSoDuAn || '') + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-b3-idx]').forEach(function (row) {
      row.addEventListener('click', function () {
        const idx = parseInt(row.getAttribute('data-b3-idx'), 10);
        openHoSoPopup(filtered[idx]);
      });
    });
  }

  /* =========================================================
   * BOX 4: HOÁ ĐƠN MUA VÀO / BÁN RA CÓ TRẠNG THÁI HOÁ ĐƠN NHÁP
   * ========================================================= */
  function paintBox4() {
    paintInvoiceBox({
      subbarId: 'dash-box4-subbar',
      listId: 'dash-box4-list',
      items: (summaryData && summaryData.draftInvoices) || [],
      activeFilter: box4Filter,
      onFilterChange: function (val) { box4Filter = val; paintBox4(); },
      emptyText: 'Không có hoá đơn nào đang ở trạng thái Hoá đơn nháp.',
      showStatusBadge: false
    });
  }

  /* =========================================================
   * BOX 5: HOÁ ĐƠN CHƯA CÓ FILE HOÁ ĐƠN
   * ========================================================= */
  function paintBox5() {
    paintInvoiceBox({
      subbarId: 'dash-box5-subbar',
      listId: 'dash-box5-list',
      items: (summaryData && summaryData.missingFileInvoices) || [],
      activeFilter: box5Filter,
      onFilterChange: function (val) { box5Filter = val; paintBox5(); },
      emptyText: 'Tất cả hoá đơn đều đã có File hoá đơn đính kèm.',
      showStatusBadge: true
    });
  }

  function paintInvoiceBox(cfg) {
    const subEl = document.getElementById(cfg.subbarId);
    const listEl = document.getElementById(cfg.listId);
    if (!subEl || !listEl) return;

    const all = cfg.items;
    const banRaCnt = all.filter(function (i) { return i.kind === 'banRa'; }).length;
    const muaVaoCnt = all.filter(function (i) { return i.kind === 'muaVao'; }).length;

    const filtered = all.filter(function (i) {
      if (cfg.activeFilter === 'banRa') return i.kind === 'banRa';
      if (cfg.activeFilter === 'muaVao') return i.kind === 'muaVao';
      return true;
    });

    const sumMoney = filtered.reduce(function (s, i) {
      return s + (Number(i.TongGiaTriHoaDonSauThue) || 0);
    }, 0);

    subEl.innerHTML =
      '<div class="dash-pill-tabs">' +
        '<button type="button" class="dash-pill-tab ' + (cfg.activeFilter === 'ALL' ? 'active' : '') + '" data-inv-f="ALL">' +
          'Tất cả <span class="dash-pill-cnt">' + all.length + '</span>' +
        '</button>' +
        '<button type="button" class="dash-pill-tab ' + (cfg.activeFilter === 'banRa' ? 'active' : '') + '" data-inv-f="banRa">' +
          'Bán ra <span class="dash-pill-cnt">' + banRaCnt + '</span>' +
        '</button>' +
        '<button type="button" class="dash-pill-tab ' + (cfg.activeFilter === 'muaVao' ? 'active' : '') + '" data-inv-f="muaVao">' +
          'Mua vào <span class="dash-pill-cnt">' + muaVaoCnt + '</span>' +
        '</button>' +
      '</div>' +
      '<span class="dash-sub-total">Tổng ST: <strong>' + Utils.escapeHTML(formatMoney(sumMoney)) + '</strong></span>';

    subEl.querySelectorAll('[data-inv-f]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        cfg.onFilterChange(btn.getAttribute('data-inv-f'));
      });
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="dash-empty ok">' + Utils.escapeHTML(cfg.emptyText) + '</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (inv, idx) {
      const isBanRa = inv.kind === 'banRa';
      const kindBadge = '<span class="badge ' + (isBanRa ? 'badge-info' : 'badge-orange') + '">' + (isBanRa ? 'Bán ra' : 'Mua vào') + '</span>';

      let statusHtml = '';
      if (cfg.showStatusBadge) {
        const stCls = inv.TrangThaiHoaDon === 'Đã phát hành'
          ? 'badge-success'
          : (inv.TrangThaiHoaDon === 'Đã huỷ' ? 'badge-danger' : 'badge-warning');
        statusHtml = '<span class="badge ' + stCls + '">' + Utils.escapeHTML(inv.TrangThaiHoaDon) + '</span>';
      }

      const subParts = [
        inv.MaHoaDon,
        inv.MaHoSoDuAn ? ('HS: ' + inv.MaHoSoDuAn + (inv.MaSoHoSo ? ' (' + inv.MaSoHoSo + ')' : '')) : 'Chưa gắn hồ sơ',
        inv.LoaiHoaDon
      ].filter(Boolean);

      return (
        '<div class="dash-row" data-inv-idx="' + idx + '">' +
          '<div class="dash-row-main">' +
            '<div class="dash-row-top">' +
              '<span class="dash-row-code">' + Utils.escapeHTML(inv.MaSoHoaDon || inv.MaHoaDon) + '</span>' +
              kindBadge +
              statusHtml +
            '</div>' +
            '<div class="dash-row-sub" title="' + Utils.escapeHTML(subParts.join(' • ')) + '">' + Utils.escapeHTML(subParts.join(' • ')) + '</div>' +
          '</div>' +
          '<div class="dash-row-right">' +
            '<span class="dash-row-money">' + Utils.escapeHTML(formatMoney(inv.TongGiaTriHoaDonSauThue)) + '</span>' +
            '<span class="dash-row-date">Ngày HĐ: ' + Utils.escapeHTML(inv.NgayXuatHoaDon || '-') + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.querySelectorAll('[data-inv-idx]').forEach(function (row) {
      row.addEventListener('click', function () {
        const idx = parseInt(row.getAttribute('data-inv-idx'), 10);
        openHoaDonPopup(filtered[idx]);
      });
    });
  }

  return {
    render: render
  };
})();