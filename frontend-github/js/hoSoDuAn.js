const HoSoDuAnModule = (function () {
  const PAGE_SIZE = 50;
  const MAX_SCAN_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
  const DEFAULT_LOAI_HO_SO = [
    'Hợp đồng',
    'Phụ lục',
    'Biên bản thanh lý',
    'Biên bản xác nhận công việc',
    'Khác'
  ];
  const TRANG_THAI_OPTIONS = ['Đang soạn thảo', 'Đã ký'];

  const EXT_MIME_MAP = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  };

  let containerEl = null;
  let loaiHoSoOptions = null;

  // Trạng thái điều hướng 3 màn hình: 'projects' | 'project' | 'detail'
  let currentView = 'projects';
  let projectsOverview = [];
  let projectSearch = '';
  let projectStatusFilter = 'Đang thực hiện';

  // Dữ liệu dự án đang chọn
  let currentProject = null;
  let projectRecords = [];
  let relatedKHDT = [];
  let allKHDT = [];
  let currentTab = 'Mua vào'; // 'Mua vào' | 'Bán ra'
  let filters = {
    search: '',
    status: 'ALL',
    ngayKyFrom: '',
    ngayKyTo: '',
    ngayHetHanFrom: '',
    ngayHetHanTo: ''
  };
  let currentPage = 1;

  // Hồ sơ đang xem chi tiết toàn trang
  let currentDetailRecord = null;
  let detailPreviewMode = 'scan'; // 'scan' | 'mem'

  // Quản lý blob URL đang active trong popup để tránh rò rỉ bộ nhớ
  let modalObjectUrl = null;

  function revokeModalObjectUrl() {
    if (modalObjectUrl) {
      URL.revokeObjectURL(modalObjectUrl);
      modalObjectUrl = null;
    }
  }

  function inferMimeType(file) {
    const raw = String((file && file.type) || '').trim().toLowerCase();
    if (raw && raw !== 'application/octet-stream') return raw;
    const match = String((file && file.name) || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    if (match && EXT_MIME_MAP[match[1]]) return EXT_MIME_MAP[match[1]];
    return raw || 'application/octet-stream';
  }

  function resetFilters() {
    filters = {
      search: '',
      status: 'ALL',
      ngayKyFrom: '',
      ngayKyTo: '',
      ngayHetHanFrom: '',
      ngayHetHanTo: ''
    };
    currentPage = 1;
  }

  /**
   * Đọc danh mục Loại hồ sơ dự án từ file DS_DuAn_LoaiHoSoDuAn.txt
   */
  async function ensureLoaiHoSoOptions() {
    if (loaiHoSoOptions) return loaiHoSoOptions;
    try {
      const res = await fetch('./DS_DuAn_LoaiHoSoDuAn.txt', { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        const lines = text
          .split(/\r?\n/)
          .map(function (l) { return l.trim(); })
          .filter(function (l) { return l !== ''; });
        if (lines.length > 0) {
          loaiHoSoOptions = lines;
          return loaiHoSoOptions;
        }
      }
    } catch (e) {
      // Dùng danh sách mặc định nếu không đọc được file txt
    }
    loaiHoSoOptions = DEFAULT_LOAI_HO_SO.slice();
    return loaiHoSoOptions;
  }

  function compareNatural(a, b) {
    return String(a || '').localeCompare(String(b || ''), 'vi', { numeric: true, sensitivity: 'base' });
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  /**
   * Tính nhãn cảnh báo đếm ngược NgayHetHieuLuc (<= 30 ngày: cảnh báo; <= 0 ngày: hết hạn màu đỏ)
   */
  function getExpiryAlert(ngayHetHieuLuc) {
    const iso = Utils.ddmmyyyyToIso(ngayHetHieuLuc);
    if (!iso) return null;

    const parts = iso.split('-');
    const targetUtc = Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((targetUtc - todayUtc) / 86400000);

    if (diffDays < 0) {
      return {
        label: 'Hết hạn ' + Math.abs(diffDays) + ' ngày',
        cls: 'badge-danger'
      };
    }
    if (diffDays === 0) {
      return {
        label: 'Hết hạn hôm nay',
        cls: 'badge-danger'
      };
    }
    if (diffDays <= 30) {
      return {
        label: 'Còn ' + diffDays + ' ngày',
        cls: 'badge-orange'
      };
    }
    return null;
  }

  function getStatusBadgeClass(status) {
    return status === 'Đã ký' ? 'badge-success' : 'badge-warning';
  }

  function getLoaiKHDTBadge(loai) {
    if (loai === 'Khách hàng') return 'badge-info';
    if (loai === 'Đối tác') return 'badge-orange';
    return 'badge-warning';
  }

  /**
   * Chuẩn hoá URL Google Drive / Google Docs / Ảnh / PDF sang URL Preview
   */
  function buildUrlPreviewInfo(rawUrl) {
    const cleanUrl = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(cleanUrl)) return null;

    const driveFileMatch = cleanUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (driveFileMatch) {
      return {
        type: 'iframe',
        embedUrl: 'https://drive.google.com/file/d/' + driveFileMatch[1] + '/preview',
        openUrl: cleanUrl
      };
    }

    const driveIdMatch = cleanUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
    if (driveIdMatch) {
      return {
        type: 'iframe',
        embedUrl: 'https://drive.google.com/file/d/' + driveIdMatch[1] + '/preview',
        openUrl: cleanUrl
      };
    }

    const gDocsMatch = cleanUrl.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i);
    if (gDocsMatch) {
      return {
        type: 'iframe',
        embedUrl: 'https://docs.google.com/' + gDocsMatch[1] + '/d/' + gDocsMatch[2] + '/preview',
        openUrl: cleanUrl
      };
    }

    if (/\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?(#.*)?$/i.test(cleanUrl)) {
      return {
        type: 'image',
        embedUrl: cleanUrl,
        openUrl: cleanUrl
      };
    }

    return {
      type: 'iframe',
      embedUrl: cleanUrl,
      openUrl: cleanUrl
    };
  }

  function renderPreviewIntoStage(stageEl, openTabEl, labelEl, previewObj, labelText) {
    if (!stageEl) return;
    if (labelEl) labelEl.textContent = labelText || 'Chưa có tệp';

    stageEl.innerHTML = '';

    if (!previewObj) {
      if (openTabEl) {
        openTabEl.classList.add('hidden');
        openTabEl.removeAttribute('href');
      }
      stageEl.innerHTML = '<div class="preview-empty">Chưa có tệp hoặc liên kết hợp lệ để xem trước.</div>';
      return;
    }

    if (openTabEl) {
      if (previewObj.openUrl && /^https?:\/\//i.test(previewObj.openUrl)) {
        openTabEl.href = previewObj.openUrl;
        openTabEl.classList.remove('hidden');
      } else {
        openTabEl.classList.add('hidden');
        openTabEl.removeAttribute('href');
      }
    }

    if (previewObj.type === 'image') {
      const wrap = document.createElement('div');
      wrap.className = 'preview-img-wrap';
      const img = document.createElement('img');
      img.className = 'preview-img';
      img.src = previewObj.embedUrl;
      img.alt = labelText || 'Preview';
      wrap.appendChild(img);
      stageEl.appendChild(wrap);
      return;
    }

    if (previewObj.type === 'iframe') {
      const iframe = document.createElement('iframe');
      iframe.className = 'preview-iframe';
      iframe.src = previewObj.embedUrl;
      iframe.title = labelText || 'Preview';
      iframe.setAttribute('loading', 'lazy');
      iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
      stageEl.appendChild(iframe);
      return;
    }

    const box = document.createElement('div');
    box.className = 'hsda-preview-fallback';
    const title = document.createElement('strong');
    title.textContent = previewObj.fileName || 'Tệp đính kèm';
    const meta = document.createElement('span');
    meta.textContent = (previewObj.sizeText ? previewObj.sizeText + ' • ' : '') + 'Định dạng này không xem trước trực tiếp trước khi tải lên.';
    const note = document.createElement('span');
    note.className = 'muted-note';
    note.textContent = 'Sau khi lưu, hệ thống sẽ tải lên Google Drive và hỗ trợ xem trước trực tiếp.';
    box.appendChild(title);
    box.appendChild(meta);
    box.appendChild(note);
    stageEl.appendChild(box);
  }

  function render(targetEl) {
    containerEl = targetEl;
    currentView = 'projects';
    projectSearch = '';
    projectStatusFilter = 'Đang thực hiện';
    currentProject = null;
    currentDetailRecord = null;
    resetFilters();
    ensureLoaiHoSoOptions();

    renderProjectsView();
    loadProjectsOverview();
  }

  /* =========================================================
   * MÀN HÌNH 1: DANH SÁCH DỰ ÁN
   * ========================================================= */
  async function loadProjectsOverview() {
    const gridEl = document.getElementById('hsda-project-grid');
    if (gridEl) gridEl.innerHTML = '<div class="table-card"><div class="table-state">Đang tải danh sách Dự án...</div></div>';

    try {
      const res = await ApiClient.request('hoSoDuAn.overview', {});
      if (!res.ok) {
        if (gridEl) gridEl.innerHTML = '<div class="table-card"><div class="table-state error">' + Utils.escapeHTML(res.message) + '</div></div>';
        return;
      }
      projectsOverview = res.data || [];
      paintProjectCards();
    } catch (err) {
      if (gridEl) gridEl.innerHTML = '<div class="table-card"><div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div></div>';
    }
  }

  function renderProjectsView() {
    currentView = 'projects';
    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="hsda-proj-search" class="input-control search-input" value="' + Utils.escapeHTML(projectSearch) + '" placeholder="Tìm theo Mã dự án hoặc Tên dự án..." />' +
            '<select id="hsda-proj-status" class="input-control select-control">' +
              '<option value="ALL" ' + (projectStatusFilter === 'ALL' ? 'selected' : '') + '>Tất cả trạng thái</option>' +
              '<option value="Đang thực hiện" ' + (projectStatusFilter === 'Đang thực hiện' ? 'selected' : '') + '>Đang thực hiện</option>' +
              '<option value="Đã hoàn thành" ' + (projectStatusFilter === 'Đã hoàn thành' ? 'selected' : '') + '>Đã hoàn thành</option>' +
            '</select>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="hsda-proj-refresh" class="btn-secondary">Làm mới</button>' +
          '</div>' +
        '</div>' +
        '<div id="hsda-project-grid"></div>' +
      '</div>';

    document.getElementById('hsda-proj-search').addEventListener('input', function (e) {
      projectSearch = e.target.value;
      paintProjectCards();
    });
    document.getElementById('hsda-proj-status').addEventListener('change', function (e) {
      projectStatusFilter = e.target.value;
      paintProjectCards();
    });
    document.getElementById('hsda-proj-refresh').addEventListener('click', loadProjectsOverview);

    if (projectsOverview.length > 0) paintProjectCards();
  }

  function paintProjectCards() {
    const gridWrap = document.getElementById('hsda-project-grid');
    if (!gridWrap) return;

    const q = Utils.removeVietnameseTones(projectSearch);
    const filtered = projectsOverview.filter(function (p) {
      if (projectStatusFilter !== 'ALL' && p.TrangThai !== projectStatusFilter) return false;
      if (!q) return true;
      return (
        Utils.removeVietnameseTones(p.MaDuAn).indexOf(q) !== -1 ||
        Utils.removeVietnameseTones(p.TenDuAn).indexOf(q) !== -1
      );
    });

    if (filtered.length === 0) {
      gridWrap.innerHTML = '<div class="table-card"><div class="table-state">Không tìm thấy dự án nào phù hợp.</div></div>';
      return;
    }

    gridWrap.innerHTML =
      '<div class="hsda-project-grid">' +
        filtered.map(function (p) {
          const badgeCls = p.TrangThai === 'Đã hoàn thành' ? 'badge-success' : 'badge-info';
          return (
            '<div class="hsda-project-card" data-open-project="' + Utils.escapeHTML(p.MaDuAn) + '">' +
              '<div class="hsda-project-card-top">' +
                '<strong class="code-text">' + Utils.escapeHTML(p.MaDuAn) + '</strong>' +
                '<span class="badge ' + badgeCls + '">' + Utils.escapeHTML(p.TrangThai) + '</span>' +
              '</div>' +
              '<h4>' + Utils.escapeHTML(p.TenDuAn) + '</h4>' +
              '<div class="hsda-project-metrics">' +
                '<div class="hsda-metric-box">' +
                  '<span>Khách hàng</span>' +
                  '<strong>' + Utils.escapeHTML(p.soKhachHang) + '</strong>' +
                '</div>' +
                '<div class="hsda-metric-box">' +
                  '<span>Đối tác</span>' +
                  '<strong>' + Utils.escapeHTML(p.soDoiTac) + '</strong>' +
                '</div>' +
              '</div>' +
              '<div class="hsda-project-substats">' +
                '<span>Mua vào: <strong>' + Utils.escapeHTML(p.soHoSoMuaVao) + '</strong></span>' +
                '<span>Bán ra: <strong>' + Utils.escapeHTML(p.soHoSoBanRa) + '</strong></span>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
      '</div>';

    gridWrap.querySelectorAll('[data-open-project]').forEach(function (card) {
      card.addEventListener('click', function () {
        const maDuAn = card.getAttribute('data-open-project');
        currentTab = 'Mua vào';
        resetFilters();
        openProjectWorkspace(maDuAn);
      });
    });
  }

  /* =========================================================
   * MÀN HÌNH 2: TRANG RIÊNG CỦA DỰ ÁN (KHDT LIÊN QUAN + 2 TAB)
   * ========================================================= */
  async function openProjectWorkspace(maDuAn, reopenDetailCode) {
    currentView = 'project';
    if (!reopenDetailCode) {
      containerEl.innerHTML =
        '<div class="module-shell">' +
          '<div class="hsda-header-bar">' +
            '<button type="button" class="hsda-back-btn" id="hsda-loading-back">← Danh sách dự án</button>' +
          '</div>' +
          '<div class="table-card"><div class="table-state">Đang tải hồ sơ dự án ' + Utils.escapeHTML(maDuAn) + '...</div></div>' +
        '</div>';
      document.getElementById('hsda-loading-back').addEventListener('click', function () {
        renderProjectsView();
        loadProjectsOverview();
      });
    }

    try {
      const res = await ApiClient.request('hoSoDuAn.getProjectWorkspace', { MaDuAn: maDuAn });
      if (!res.ok) {
        containerEl.innerHTML =
          '<div class="module-shell">' +
            '<div class="hsda-header-bar">' +
              '<button type="button" class="hsda-back-btn" id="hsda-err-back">← Danh sách dự án</button>' +
            '</div>' +
            '<div class="table-card"><div class="table-state error">' + Utils.escapeHTML(res.message) + '</div></div>' +
          '</div>';
        document.getElementById('hsda-err-back').addEventListener('click', function () {
          renderProjectsView();
          loadProjectsOverview();
        });
        return;
      }

      const d = res.data || {};
      currentProject = d.project;
      projectRecords = d.records || [];
      relatedKHDT = d.relatedKHDT || [];
      allKHDT = d.allKHDT || [];

      if (reopenDetailCode) {
        const found = projectRecords.find(function (r) { return r.MaHoSoDuAn === reopenDetailCode; });
        if (found) {
          openRecordDetailPage(found);
          return;
        }
      }

      renderProjectWorkspaceUI();
    } catch (err) {
      Utils.showToast('Lỗi tải dữ liệu dự án: ' + err.message, 'error');
    }
  }

  function renderProjectWorkspaceUI() {
    currentView = 'project';
    const p = currentProject;
    const statusBadge = p.TrangThai === 'Đã hoàn thành' ? 'badge-success' : 'badge-info';

    const muaCount = projectRecords.filter(function (r) { return r.MuaVaoBanRa === 'Mua vào'; }).length;
    const banCount = projectRecords.filter(function (r) { return r.MuaVaoBanRa === 'Bán ra'; }).length;

    const khdtHtml = relatedKHDT.length === 0
      ? '<p class="muted-note">Chưa có khách hàng / đối tác nào phát sinh hồ sơ trong dự án này.</p>'
      : '<div class="hsda-khdt-grid">' +
          relatedKHDT.map(function (k) {
            return (
              '<button type="button" class="hsda-khdt-card" data-khdt-code="' + Utils.escapeHTML(k.MaKhachHangDoiTac) + '">' +
                '<div class="hsda-khdt-meta">' +
                  '<span class="badge ' + getLoaiKHDTBadge(k.LoaiKHDT) + '">' + Utils.escapeHTML(k.LoaiKHDT) + '</span>' +
                  '<span>' + Utils.escapeHTML(k.LoaiPhapNhap) + '</span>' +
                '</div>' +
                '<div class="hsda-khdt-name">' + Utils.escapeHTML(k.TenKhachHangDoiTac) + '</div>' +
                '<div class="hsda-khdt-meta">' +
                  '<span>MST: <strong class="code-text">' + Utils.escapeHTML(k.MaSoThue || '-') + '</strong></span>' +
                  '<span style="color:var(--primary-600);font-weight:600;">Xem chi tiết →</span>' +
                '</div>' +
              '</button>'
            );
          }).join('') +
        '</div>';

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="hsda-header-bar">' +
          '<button type="button" class="hsda-back-btn" id="hsda-ws-back">← Danh sách dự án</button>' +
          '<button type="button" class="btn-secondary" id="hsda-ws-refresh">Làm mới</button>' +
        '</div>' +

        '<div class="hsda-project-hero">' +
          '<div class="hsda-project-hero-info">' +
            '<div class="hsda-project-hero-meta">' +
              '<strong class="code-text">' + Utils.escapeHTML(p.MaDuAn) + '</strong>' +
              '<span class="badge ' + statusBadge + '">' + Utils.escapeHTML(p.TrangThai) + '</span>' +
              '<span class="count-pill">' + relatedKHDT.length + ' KH/ĐT liên quan</span>' +
              '<span class="count-pill">' + projectRecords.length + ' hồ sơ</span>' +
            '</div>' +
            '<h3>' + Utils.escapeHTML(p.TenDuAn) + '</h3>' +
            '<p>' + Utils.escapeHTML(p.MoTa || 'Chưa có mô tả dự án.') + '</p>' +
          '</div>' +
        '</div>' +

        '<div class="hsda-section-card">' +
          '<div class="hsda-section-title-row">' +
            '<h4>Khách hàng - Đối tác liên quan dự án</h4>' +
            '<span class="muted-note">Bấm vào từng thẻ để xem thông tin chi tiết</span>' +
          '</div>' +
          khdtHtml +
        '</div>' +

        '<div class="tabs-bar">' +
          '<button type="button" class="tab-btn ' + (currentTab === 'Mua vào' ? 'active' : '') + '" data-tab="Mua vào">' +
            'Mua vào <span class="tab-count">' + muaCount + '</span>' +
          '</button>' +
          '<button type="button" class="tab-btn ' + (currentTab === 'Bán ra' ? 'active' : '') + '" data-tab="Bán ra">' +
            'Bán ra <span class="tab-count">' + banCount + '</span>' +
          '</button>' +
        '</div>' +

        '<div class="hsda-filter-box">' +
          '<div class="hsda-filter-row">' +
            '<div class="toolbar-left">' +
              '<input type="text" id="hsda-f-search" class="input-control search-input" style="min-width:300px;" value="' + Utils.escapeHTML(filters.search) + '" placeholder="Tìm Mã số hồ sơ, Loại hồ sơ, Mô tả..." />' +
              '<select id="hsda-f-status" class="input-control select-control">' +
                '<option value="ALL" ' + (filters.status === 'ALL' ? 'selected' : '') + '>Tất cả trạng thái</option>' +
                '<option value="Đang soạn thảo" ' + (filters.status === 'Đang soạn thảo' ? 'selected' : '') + '>Đang soạn thảo</option>' +
                '<option value="Đã ký" ' + (filters.status === 'Đã ký' ? 'selected' : '') + '>Đã ký</option>' +
              '</select>' +
            '</div>' +
            '<div class="toolbar-right">' +
              '<button type="button" id="hsda-btn-clear-filter" class="btn-secondary">Xoá lọc</button>' +
              '<button type="button" id="hsda-btn-add" class="btn-primary">+ Thêm hồ sơ ' + Utils.escapeHTML(currentTab) + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="hsda-filter-row" style="justify-content:flex-start;">' +
            '<div class="hsda-date-filter-group">' +
              '<span>Ngày ký:</span>' +
              '<input type="date" id="hsda-f-nk-from" value="' + Utils.escapeHTML(filters.ngayKyFrom) + '" title="Từ ngày ký" />' +
              '<span>→</span>' +
              '<input type="date" id="hsda-f-nk-to" value="' + Utils.escapeHTML(filters.ngayKyTo) + '" title="Đến ngày ký" />' +
            '</div>' +
            '<div class="hsda-date-filter-group">' +
              '<span>Hết hiệu lực:</span>' +
              '<input type="date" id="hsda-f-nhh-from" value="' + Utils.escapeHTML(filters.ngayHetHanFrom) + '" title="Từ ngày hết hiệu lực" />' +
              '<span>→</span>' +
              '<input type="date" id="hsda-f-nhh-to" value="' + Utils.escapeHTML(filters.ngayHetHanTo) + '" title="Đến ngày hết hiệu lực" />' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="table-card">' +
          '<div id="hsda-table-wrap" class="table-responsive"></div>' +
          '<div id="hsda-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    document.getElementById('hsda-ws-back').addEventListener('click', function () {
      renderProjectsView();
      loadProjectsOverview();
    });
    document.getElementById('hsda-ws-refresh').addEventListener('click', function () {
      openProjectWorkspace(currentProject.MaDuAn, null);
    });

    containerEl.querySelectorAll('[data-khdt-code]').forEach(function (card) {
      card.addEventListener('click', function () {
        const code = card.getAttribute('data-khdt-code');
        const khdt = relatedKHDT.find(function (k) { return k.MaKhachHangDoiTac === code; });
        if (khdt) openKHDTDetailModal(khdt);
      });
    });

    containerEl.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        currentTab = btn.getAttribute('data-tab');
        currentPage = 1;
        renderProjectWorkspaceUI();
      });
    });

    document.getElementById('hsda-f-search').addEventListener('input', function (e) {
      filters.search = e.target.value;
      currentPage = 1;
      paintRecordsTable();
    });
    document.getElementById('hsda-f-status').addEventListener('change', function (e) {
      filters.status = e.target.value;
      currentPage = 1;
      paintRecordsTable();
    });
    document.getElementById('hsda-f-nk-from').addEventListener('change', function (e) {
      filters.ngayKyFrom = e.target.value;
      currentPage = 1;
      paintRecordsTable();
    });
    document.getElementById('hsda-f-nk-to').addEventListener('change', function (e) {
      filters.ngayKyTo = e.target.value;
      currentPage = 1;
      paintRecordsTable();
    });
    document.getElementById('hsda-f-nhh-from').addEventListener('change', function (e) {
      filters.ngayHetHanFrom = e.target.value;
      currentPage = 1;
      paintRecordsTable();
    });
    document.getElementById('hsda-f-nhh-to').addEventListener('change', function (e) {
      filters.ngayHetHanTo = e.target.value;
      currentPage = 1;
      paintRecordsTable();
    });
    document.getElementById('hsda-btn-clear-filter').addEventListener('click', function () {
      resetFilters();
      renderProjectWorkspaceUI();
    });
    document.getElementById('hsda-btn-add').addEventListener('click', function () {
      openRecordFormModal(null, false);
    });

    paintRecordsTable();
  }

  function getFilteredRecords() {
    const q = Utils.removeVietnameseTones(filters.search);

    const list = projectRecords.filter(function (r) {
      if (r.MuaVaoBanRa !== currentTab) return false;
      if (filters.status !== 'ALL' && r.TrangThaiHoSoDuAn !== filters.status) return false;

      if (q) {
        const matchSearch =
          Utils.removeVietnameseTones(r.MaSoHoSo).indexOf(q) !== -1 ||
          Utils.removeVietnameseTones(r.LoaiHoSoDuAn).indexOf(q) !== -1 ||
          Utils.removeVietnameseTones(r.MoTaHoSoDuAn).indexOf(q) !== -1;
        if (!matchSearch) return false;
      }

      if (filters.ngayKyFrom || filters.ngayKyTo) {
        const nkIso = Utils.ddmmyyyyToIso(r.NgayKy);
        if (!nkIso) return false;
        if (filters.ngayKyFrom && nkIso < filters.ngayKyFrom) return false;
        if (filters.ngayKyTo && nkIso > filters.ngayKyTo) return false;
      }

      if (filters.ngayHetHanFrom || filters.ngayHetHanTo) {
        const nhhIso = Utils.ddmmyyyyToIso(r.NgayHetHieuLuc);
        if (!nhhIso) return false;
        if (filters.ngayHetHanFrom && nhhIso < filters.ngayHetHanFrom) return false;
        if (filters.ngayHetHanTo && nhhIso > filters.ngayHetHanTo) return false;
      }

      return true;
    });

    list.sort(function (a, b) {
      const cmp = compareNatural(a.MaSoHoSo, b.MaSoHoSo);
      if (cmp !== 0) return cmp;
      return compareNatural(a.MaHoSoDuAn, b.MaHoSoDuAn);
    });

    return list;
  }

  function paintRecordsTable() {
    const wrap = document.getElementById('hsda-table-wrap');
    const pagBar = document.getElementById('hsda-pagination');
    if (!wrap) return;

    const filtered = getFilteredRecords();
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      wrap.innerHTML = '<div class="table-state">Chưa có hồ sơ "' + Utils.escapeHTML(currentTab) + '" phù hợp bộ lọc.</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (r) {
      const exp = getExpiryAlert(r.NgayHetHieuLuc);
      const expBadgeHtml = exp
        ? '<span class="badge badge-expiry ' + exp.cls + '">' + Utils.escapeHTML(exp.label) + '</span>'
        : '';
      const khdtLabel = r.TenKhachHangDoiTac || r.MaKhachHangDoiTac || '-';

      return (
        '<tr class="clickable-row" data-record-code="' + Utils.escapeHTML(r.MaHoSoDuAn) + '">' +
          '<td>' +
            '<div style="font-weight:700;color:var(--primary-700);">' + Utils.escapeHTML(r.MaSoHoSo) + '</div>' +
            '<div class="code-text" style="font-size:11.5px;color:var(--text-muted);">' + Utils.escapeHTML(r.MaHoSoDuAn) + '</div>' +
          '</td>' +
          '<td>' + Utils.escapeHTML(r.LoaiHoSoDuAn || '-') + '</td>' +
          '<td>' + Utils.escapeHTML(khdtLabel) + '</td>' +
          '<td><span class="badge ' + getStatusBadgeClass(r.TrangThaiHoSoDuAn) + '">' + Utils.escapeHTML(r.TrangThaiHoSoDuAn) + '</span></td>' +
          '<td style="white-space:nowrap;">' + Utils.escapeHTML(r.NgayKy || '-') + '</td>' +
          '<td>' +
            '<div class="hsda-expiry-wrap">' +
              '<span style="white-space:nowrap;">' + Utils.escapeHTML(r.NgayHetHieuLuc || '-') + '</span>' +
              expBadgeHtml +
            '</div>' +
          '</td>' +
          '<td class="cell-no-click" style="width:120px;">' +
            '<div class="hsda-row-actions">' +
              '<button type="button" class="btn-sm-outline" data-edit-rec="' + Utils.escapeHTML(r.MaHoSoDuAn) + '">Sửa</button>' +
              '<button type="button" class="btn-sm-danger" data-del-rec="' + Utils.escapeHTML(r.MaHoSoDuAn) + '">Xoá</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Mã số hồ sơ</th>' +
            '<th>Loại hồ sơ</th>' +
            '<th>Khách hàng / Đối tác</th>' +
            '<th>Trạng thái</th>' +
            '<th>Ngày ký</th>' +
            '<th>Ngày hết hiệu lực</th>' +
            '<th>Thao tác</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-record-code');
        const found = projectRecords.find(function (r) { return r.MaHoSoDuAn === code; });
        if (found) openRecordDetailPage(found);
      });
    });

    wrap.querySelectorAll('td.cell-no-click').forEach(function (td) {
      td.addEventListener('click', function (e) { e.stopPropagation(); });
    });

    wrap.querySelectorAll('[data-edit-rec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-edit-rec');
        const found = projectRecords.find(function (r) { return r.MaHoSoDuAn === code; });
        if (found) openRecordFormModal(found, false);
      });
    });

    wrap.querySelectorAll('[data-del-rec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const code = btn.getAttribute('data-del-rec');
        const found = projectRecords.find(function (r) { return r.MaHoSoDuAn === code; });
        if (found) confirmDeleteRecord(found);
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' hồ sơ</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="hsda-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="hsda-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('hsda-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; paintRecordsTable(); }
      });
      document.getElementById('hsda-next').addEventListener('click', function () {
        if (currentPage < totalPages) { currentPage++; paintRecordsTable(); }
      });
    }
  }

  /* =========================================================
   * MÀN HÌNH 3: TRANG RIÊNG XEM CHI TIẾT HỒ SƠ (LAYOUT 2 PHẦN)
   * ========================================================= */
  function openRecordDetailPage(record) {
    currentView = 'detail';
    currentDetailRecord = record;

    if (record.FileScanHoSoDuAn) detailPreviewMode = 'scan';
    else if (record.FileMemHoSoDuAn) detailPreviewMode = 'mem';
    else detailPreviewMode = 'scan';

    const exp = getExpiryAlert(record.NgayHetHieuLuc);
    const expHtml = exp
      ? ' <span class="badge badge-expiry ' + exp.cls + '">' + Utils.escapeHTML(exp.label) + '</span>'
      : '';

    const khdtObj = allKHDT.find(function (k) { return k.MaKhachHangDoiTac === record.MaKhachHangDoiTac; });
    const khdtLabel = record.TenKhachHangDoiTac
      ? record.MaKhachHangDoiTac + ' - ' + record.TenKhachHangDoiTac
      : (record.MaKhachHangDoiTac || '-');

    const safeScanUrl = Utils.sanitizeUrl(record.FileScanHoSoDuAn);
    const safeMemUrl = Utils.sanitizeUrl(record.FileMemHoSoDuAn);

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="hsda-header-bar">' +
          '<button type="button" class="hsda-back-btn" id="hsda-dt-back">← Quay lại dự án ' + Utils.escapeHTML(currentProject.MaDuAn) + '</button>' +
          '<div class="toolbar-right">' +
            '<button type="button" class="btn-outline-danger" id="hsda-dt-delete">Xoá hồ sơ</button>' +
            '<button type="button" class="btn-primary" id="hsda-dt-edit">Chỉnh sửa hồ sơ</button>' +
          '</div>' +
        '</div>' +

        '<div class="hsda-detail-split">' +
          '<div class="hsda-detail-info-card">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--border-light);">' +
              '<div>' +
                '<div class="code-text" style="font-size:12px;">' + Utils.escapeHTML(record.MaHoSoDuAn) + '</div>' +
                '<h3 style="font-size:20px;color:var(--text-main);">' + Utils.escapeHTML(record.MaSoHoSo) + '</h3>' +
              '</div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
                '<span class="badge ' + (record.MuaVaoBanRa === 'Bán ra' ? 'badge-info' : 'badge-orange') + '">' + Utils.escapeHTML(record.MuaVaoBanRa) + '</span>' +
                '<span class="badge ' + getStatusBadgeClass(record.TrangThaiHoSoDuAn) + '">' + Utils.escapeHTML(record.TrangThaiHoSoDuAn) + '</span>' +
              '</div>' +
            '</div>' +

            '<div class="hsda-info-grid">' +
              '<div class="hsda-info-item full">' +
                '<span class="hsda-info-label">Dự án</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(currentProject.MaDuAn + ' - ' + currentProject.TenDuAn) + '</span>' +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">Loại hồ sơ</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(record.LoaiHoSoDuAn || '-') + '</span>' +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">Khách hàng / Đối tác</span>' +
                (khdtObj
                  ? '<button type="button" class="hsda-info-link" id="hsda-dt-khdt">' + Utils.escapeHTML(khdtLabel) + ' ↗</button>'
                  : '<span class="hsda-info-value">' + Utils.escapeHTML(khdtLabel) + '</span>') +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">Ngày ký</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(record.NgayKy || '-') + '</span>' +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">Ngày hết hiệu lực</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(record.NgayHetHieuLuc || '-') + expHtml + '</span>' +
              '</div>' +
              '<div class="hsda-info-item full">' +
                '<span class="hsda-info-label">Mô tả hồ sơ</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(record.MoTaHoSoDuAn || '-') + '</span>' +
              '</div>' +
              '<div class="hsda-info-item full">' +
                '<span class="hsda-info-label">Ghi chú</span>' +
                '<span class="hsda-info-value">' + Utils.escapeHTML(record.GhiChu || '-') + '</span>' +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">File scan</span>' +
                (safeScanUrl
                  ? '<a class="hsda-info-link" href="' + safeScanUrl + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Mở file scan ↗</a>'
                  : '<span class="muted-note">Chưa tải lên</span>') +
              '</div>' +
              '<div class="hsda-info-item">' +
                '<span class="hsda-info-label">File mềm (Google Drive)</span>' +
                (safeMemUrl
                  ? '<a class="hsda-info-link" href="' + safeMemUrl + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Mở link file mềm ↗</a>'
                  : '<span class="muted-note">Chưa gắn link</span>') +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="hsda-preview-card">' +
            '<div class="preview-header">' +
              '<div class="hsda-preview-tabs">' +
                '<button type="button" class="hsda-preview-tab ' + (detailPreviewMode === 'scan' ? 'active' : '') + '" data-pv-tab="scan">File scan</button>' +
                '<button type="button" class="hsda-preview-tab ' + (detailPreviewMode === 'mem' ? 'active' : '') + '" data-pv-tab="mem">File mềm</button>' +
              '</div>' +
              '<a id="hsda-dt-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
            '</div>' +
            '<div id="hsda-dt-preview-stage" class="preview-body"></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('hsda-dt-back').addEventListener('click', function () {
      renderProjectWorkspaceUI();
    });
    document.getElementById('hsda-dt-edit').addEventListener('click', function () {
      openRecordFormModal(record, true);
    });
    document.getElementById('hsda-dt-delete').addEventListener('click', function () {
      confirmDeleteRecord(record);
    });

    const khdtBtn = document.getElementById('hsda-dt-khdt');
    if (khdtBtn && khdtObj) {
      khdtBtn.addEventListener('click', function () {
        openKHDTDetailModal(khdtObj);
      });
    }

    function updateDetailPreview() {
      const stage = document.getElementById('hsda-dt-preview-stage');
      const openTab = document.getElementById('hsda-dt-open-tab');
      const url = detailPreviewMode === 'scan' ? record.FileScanHoSoDuAn : record.FileMemHoSoDuAn;
      const label = detailPreviewMode === 'scan' ? 'File scan' : 'File mềm';
      renderPreviewIntoStage(stage, openTab, null, buildUrlPreviewInfo(url), label);
    }

    containerEl.querySelectorAll('[data-pv-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        detailPreviewMode = btn.getAttribute('data-pv-tab');
        containerEl.querySelectorAll('[data-pv-tab]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        updateDetailPreview();
      });
    });

    updateDetailPreview();
  }

  /* =========================================================
   * POPUP CHI TIẾT KHÁCH HÀNG - ĐỐI TÁC
   * ========================================================= */
  function closeMainModal() {
    revokeModalObjectUrl();
    const root = document.getElementById('dynamic-modal-root');
    if (root) root.innerHTML = '';
    closeOverlayModal();
  }

  function closeOverlayModal() {
    const overlay = document.getElementById('picker-modal-root');
    if (overlay) overlay.innerHTML = '';
  }

  function openKHDTDetailModal(khdt) {
    const root = document.getElementById('dynamic-modal-root');
    const isActive = khdt.TrangThai === 'Đang sử dụng';

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>Thông tin Khách hàng - Đối tác</h3>' +
            '<button type="button" class="modal-x-btn" id="hsda-kh-x">✕</button>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">' +
            '<span class="code-text" style="font-weight:700;">' + Utils.escapeHTML(khdt.MaKhachHangDoiTac) + '</span>' +
            '<span class="badge ' + getLoaiKHDTBadge(khdt.LoaiKHDT) + '">' + Utils.escapeHTML(khdt.LoaiKHDT) + '</span>' +
            '<span class="badge ' + (isActive ? 'badge-success' : 'badge-muted') + '">' + Utils.escapeHTML(khdt.TrangThai) + '</span>' +
          '</div>' +
          '<div class="hsda-kv-list">' +
            '<div class="hsda-info-item full">' +
              '<span class="hsda-info-label">Tên khách hàng - đối tác</span>' +
              '<span class="hsda-info-value" style="font-weight:700;">' + Utils.escapeHTML(khdt.TenKhachHangDoiTac) + '</span>' +
            '</div>' +
            '<div class="hsda-info-item">' +
              '<span class="hsda-info-label">Loại pháp nhân</span>' +
              '<span class="hsda-info-value">' + Utils.escapeHTML(khdt.LoaiPhapNhap || '-') + '</span>' +
            '</div>' +
            '<div class="hsda-info-item">' +
              '<span class="hsda-info-label">Mã số thuế</span>' +
              '<span class="hsda-info-value code-text">' + Utils.escapeHTML(khdt.MaSoThue || '-') + '</span>' +
            '</div>' +
            '<div class="hsda-info-item">' +
              '<span class="hsda-info-label">Người đại diện</span>' +
              '<span class="hsda-info-value">' + Utils.escapeHTML(khdt.NguoiDaiDien || '-') + '</span>' +
            '</div>' +
            '<div class="hsda-info-item">' +
              '<span class="hsda-info-label">Số điện thoại</span>' +
              '<span class="hsda-info-value">' + Utils.escapeHTML(khdt.SoDienThoai || '-') + '</span>' +
            '</div>' +
            '<div class="hsda-info-item full">' +
              '<span class="hsda-info-label">Email</span>' +
              '<span class="hsda-info-value">' + Utils.escapeHTML(khdt.Email || '-') + '</span>' +
            '</div>' +
            '<div class="hsda-info-item full">' +
              '<span class="hsda-info-label">Địa chỉ giao dịch</span>' +
              '<span class="hsda-info-value">' + Utils.escapeHTML(khdt.DiaChiGiaoDich || '-') + '</span>' +
            '</div>' +
            '<div class="hsda-info-item full">' +
              '<span class="hsda-info-label">Ghi chú</span>' +
              '<span class="hsda-info-value">' + Utils.escapeHTML(khdt.GhiChu || '-') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="modal-footer" style="margin-top:20px;">' +
            '<button type="button" class="btn-primary" id="hsda-kh-close">Đóng</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('hsda-kh-x').addEventListener('click', closeMainModal);
    document.getElementById('hsda-kh-close').addEventListener('click', closeMainModal);
  }

  /* =========================================================
   * POPUP THÊM MỚI / CHỈNH SỬA HỒ SƠ (LAYOUT 2 PHẦN + UPLOAD & PREVIEW)
   * ========================================================= */
  function readFileAsBase64(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result || ''));
      };
      reader.onerror = function () {
        reject(new Error('Không thể đọc file đã chọn.'));
      };
      reader.readAsDataURL(file);
    });
  }

  function renderChoiceBtns(groupName, options, activeVal, extraCls) {
    return (
      '<div class="choice-group ' + (extraCls || '') + '" data-choice-group="' + groupName + '">' +
        options.map(function (opt) {
          const active = opt === activeVal;
          return '<button type="button" class="choice-btn ' + (active ? 'active' : '') + '" data-value="' + Utils.escapeHTML(opt) + '">' + Utils.escapeHTML(opt) + '</button>';
        }).join('') +
      '</div>'
    );
  }

  async function openRecordFormModal(record, stayInDetailOnSave) {
    const isEdit = !!record;
    const baseLoaiOptions = await ensureLoaiHoSoOptions();
    const loaiList = baseLoaiOptions.slice();
    if (isEdit && record.LoaiHoSoDuAn && loaiList.indexOf(record.LoaiHoSoDuAn) === -1) {
      loaiList.push(record.LoaiHoSoDuAn);
    }

    const maVal = isEdit ? record.MaHoSoDuAn : 'Tự động sinh (HS...)';
    const maSoVal = isEdit ? record.MaSoHoSo : '';
    const moTaVal = isEdit ? record.MoTaHoSoDuAn : '';
    let selectedLoai = isEdit ? (record.LoaiHoSoDuAn || 'Hợp đồng') : (loaiList.indexOf('Hợp đồng') !== -1 ? 'Hợp đồng' : loaiList[0]);
    let selectedKHDT = isEdit ? (record.MaKhachHangDoiTac || '') : '';
    let selectedKHDTName = isEdit ? (record.TenKhachHangDoiTac || '') : '';
    let selectedMuaBan = isEdit ? record.MuaVaoBanRa : currentTab;
    const fileMemVal = isEdit ? record.FileMemHoSoDuAn : '';
    let selectedStatus = isEdit && TRANG_THAI_OPTIONS.indexOf(record.TrangThaiHoSoDuAn) !== -1
      ? record.TrangThaiHoSoDuAn
      : 'Đang soạn thảo';
    const ngayKyIso = isEdit ? Utils.ddmmyyyyToIso(record.NgayKy) : '';
    const ngayHHIso = isEdit ? Utils.ddmmyyyyToIso(record.NgayHetHieuLuc) : '';
    const ghiChuVal = isEdit ? record.GhiChu : '';

    const existingScanUrl = isEdit ? (record.FileScanHoSoDuAn || '') : '';
    let pendingScanFile = null;
    let removeExistingScan = false;
    let modalPreviewTab = 'scan';

    const root = document.getElementById('dynamic-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-xl" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between" style="margin-bottom:12px;">' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
              '<h3 style="margin:0;">' + (isEdit ? 'Chỉnh sửa Hồ sơ dự án' : 'Thêm mới Hồ sơ dự án') + '</h3>' +
              '<span id="hsda-m-mvbr-badge" class="badge ' + (selectedMuaBan === 'Bán ra' ? 'badge-info' : 'badge-orange') + '">' + Utils.escapeHTML(selectedMuaBan) + '</span>' +
            '</div>' +
            '<button type="button" class="modal-x-btn" id="hsda-m-x">✕</button>' +
          '</div>' +

          '<div id="hsda-m-alert" class="alert alert-error hidden"></div>' +

          '<!-- Input chọn File scan dùng chung cho cả 2 cột -->' +
          '<input type="file" id="hsda-f-scan" class="hidden" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx" />' +

          '<div class="pdcp-split-layout">' +
            '<!-- CỘT TRÁI: NHẬP THÔNG TIN -->' +
            '<form id="hsda-record-form" class="pdcp-left-pane">' +
              '<div class="form-row-2">' +
                '<div class="form-group">' +
                  '<label>Mã hồ sơ dự án</label>' +
                  '<input type="text" value="' + Utils.escapeHTML(maVal) + '" disabled class="input-disabled" />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label>Dự án</label>' +
                  '<input type="text" value="' + Utils.escapeHTML(currentProject.MaDuAn + ' - ' + currentProject.TenDuAn) + '" disabled class="input-disabled" />' +
                '</div>' +
              '</div>' +

              '<div class="form-row-2">' +
                '<div class="form-group">' +
                  '<label for="hsda-f-masohoso">Mã số hồ sơ <span class="req">*</span></label>' +
                  '<input type="text" id="hsda-f-masohoso" value="' + Utils.escapeHTML(maSoVal) + '" placeholder="Ví dụ: 01/2026/HĐKT" required />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label>Loại Mua vào / Bán ra</label>' +
                  (isEdit
                    ? renderChoiceBtns('muaVaoBanRa', ['Mua vào', 'Bán ra'], selectedMuaBan, '')
                    : '<input type="text" value="' + Utils.escapeHTML(selectedMuaBan) + '" disabled class="input-disabled" />') +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label>Loại hồ sơ dự án <span class="req">*</span></label>' +
                renderChoiceBtns('loaiHoSo', loaiList, selectedLoai, 'hsda-choice-wrap') +
              '</div>' +

              '<div class="form-group">' +
                '<label>Khách hàng / Đối tác <span class="req">*</span></label>' +
                '<div class="picker-trigger" id="hsda-pick-khdt">' +
                  '<span id="hsda-khdt-display">' + (selectedKHDT ? Utils.escapeHTML(selectedKHDT + (selectedKHDTName ? ' - ' + selectedKHDTName : '')) : 'Bấm để chọn Khách hàng - Đối tác...') + '</span>' +
                  '<span class="picker-arrow">Chọn</span>' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label for="hsda-f-mota">Mô tả hồ sơ</label>' +
                '<textarea id="hsda-f-mota" rows="2" class="textarea-control" placeholder="Nội dung tóm tắt của hồ sơ/hợp đồng">' + Utils.escapeHTML(moTaVal) + '</textarea>' +
              '</div>' +

              '<div class="form-row-2">' +
                '<div class="form-group">' +
                  '<label for="hsda-f-ngayky">Ngày ký</label>' +
                  '<input type="date" id="hsda-f-ngayky" value="' + Utils.escapeHTML(ngayKyIso) + '" />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="hsda-f-ngayhh">Ngày hết hiệu lực</label>' +
                  '<input type="date" id="hsda-f-ngayhh" value="' + Utils.escapeHTML(ngayHHIso) + '" />' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label>Trạng thái hồ sơ <span class="req">*</span></label>' +
                renderChoiceBtns('trangThaiHoSo', TRANG_THAI_OPTIONS, selectedStatus, '') +
              '</div>' +

              '<div class="form-group">' +
                '<label for="hsda-f-filemem">Link File mềm (Google Drive)</label>' +
                '<input type="url" id="hsda-f-filemem" value="' + Utils.escapeHTML(fileMemVal) + '" placeholder="https://docs.google.com/... hoặc https://drive.google.com/..." />' +
              '</div>' +

              '<div class="form-group">' +
                '<label>File scan hồ sơ <span class="muted-note">(Tối đa 10 MB; thay thế/xoá sẽ xoá file cũ trên Drive)</span></label>' +
                '<div class="hsda-upload-box">' +
                  '<div class="hsda-upload-actions">' +
                    '<button type="button" id="hsda-btn-pick-scan-left" class="hsda-upload-btn">Tải lên File scan</button>' +
                    '<button type="button" id="hsda-btn-clear-scan-left" class="btn-sm-danger hidden">Xoá file scan</button>' +
                  '</div>' +
                  '<div id="hsda-scan-meta-left" class="hsda-file-name"></div>' +
                '</div>' +
              '</div>' +

              '<div class="form-group" style="margin-bottom:4px;">' +
                '<label for="hsda-f-ghichu">Ghi chú</label>' +
                '<textarea id="hsda-f-ghichu" rows="2" class="textarea-control" placeholder="Ghi chú thêm (nếu có)">' + Utils.escapeHTML(ghiChuVal) + '</textarea>' +
              '</div>' +
            '</form>' +

            '<!-- CỘT PHẢI: UPLOAD & PREVIEW TRỰC TIẾP -->' +
            '<div class="pdcp-right-pane">' +
              '<div class="preview-header">' +
                '<div class="hsda-preview-tabs">' +
                  '<button type="button" class="hsda-preview-tab active" data-mpv-tab="scan">File scan</button>' +
                  '<button type="button" class="hsda-preview-tab" data-mpv-tab="mem">File mềm</button>' +
                '</div>' +
                '<a id="hsda-m-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
              '</div>' +

              '<!-- Thanh thao tác File scan luôn hiển thị ngay đầu cột phải -->' +
              '<div id="hsda-scan-toolbar" class="hsda-scan-toolbar">' +
                '<span id="hsda-scan-meta-right" class="hsda-scan-toolbar-info"></span>' +
                '<div class="hsda-scan-toolbar-btns">' +
                  '<button type="button" id="hsda-btn-pick-scan-right" class="btn-sm-primary">Tải lên File scan</button>' +
                  '<button type="button" id="hsda-btn-clear-scan-right" class="btn-sm-danger hidden">Xoá file scan</button>' +
                '</div>' +
              '</div>' +

              '<div id="hsda-m-preview-stage" class="preview-body"></div>' +
            '</div>' +
          '</div>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;flex-wrap:wrap;">' +
            (isEdit
              ? '<button type="button" id="hsda-m-delete" class="btn-outline-danger">Xoá hồ sơ</button>'
              : '<span></span>') +
            '<div class="modal-actions">' +
              '<button type="button" id="hsda-m-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="hsda-m-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Tạo hồ sơ') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('hsda-m-alert');
    const scanInput = document.getElementById('hsda-f-scan');
    const pickBtnLeft = document.getElementById('hsda-btn-pick-scan-left');
    const clearBtnLeft = document.getElementById('hsda-btn-clear-scan-left');
    const metaLeft = document.getElementById('hsda-scan-meta-left');
    const scanToolbar = document.getElementById('hsda-scan-toolbar');
    const pickBtnRight = document.getElementById('hsda-btn-pick-scan-right');
    const clearBtnRight = document.getElementById('hsda-btn-clear-scan-right');
    const metaRight = document.getElementById('hsda-scan-meta-right');
    const fileMemInput = document.getElementById('hsda-f-filemem');
    const stageEl = document.getElementById('hsda-m-preview-stage');
    const openTabEl = document.getElementById('hsda-m-open-tab');
    const mvbrBadgeEl = document.getElementById('hsda-m-mvbr-badge');

    function showAlert(msg) {
      if (!msg) { alertEl.classList.add('hidden'); return; }
      alertEl.textContent = msg;
      alertEl.classList.remove('hidden');
    }

    function openFileDialog() {
      scanInput.value = '';
      scanInput.click();
    }

    function handleSelectedFile(file) {
      showAlert('');
      if (!file) return;

      if (file.size > MAX_SCAN_FILE_BYTES) {
        scanInput.value = '';
        showAlert('Dung lượng file "' + file.name + '" (' + formatBytes(file.size) + ') vượt quá giới hạn 10 MB.');
        return;
      }

      revokeModalObjectUrl();
      pendingScanFile = file;
      removeExistingScan = false;
      modalObjectUrl = URL.createObjectURL(file);
      modalPreviewTab = 'scan';
      updateScanStatusAndPreview();
    }

    function handleClearOrUndoScan() {
      revokeModalObjectUrl();
      scanInput.value = '';
      if (pendingScanFile) {
        pendingScanFile = null;
      } else if (existingScanUrl && !removeExistingScan) {
        removeExistingScan = true;
      } else if (existingScanUrl && removeExistingScan) {
        removeExistingScan = false;
      }
      updateScanStatusAndPreview();
    }

    function renderEmptyScanDropzone() {
      openTabEl.classList.add('hidden');
      openTabEl.removeAttribute('href');

      const subtitle = removeExistingScan && existingScanUrl
        ? 'File scan cũ đang chờ xoá khỏi Google Drive khi lưu. Bạn có thể chọn file khác thay thế hoặc bấm Hoàn tác.'
        : 'Hỗ trợ PDF, JPG, PNG, WEBP, Word, Excel (tối đa 10 MB). Xem trước trực tiếp ngay tại đây.';

      stageEl.innerHTML =
        '<div id="hsda-dropzone" class="hsda-dropzone">' +
          '<div class="hsda-dropzone-icon">↑</div>' +
          '<h4>' + (removeExistingScan && existingScanUrl ? 'Đã đánh dấu xoá File scan cũ' : 'Tải lên File scan hồ sơ') + '</h4>' +
          '<p>' + Utils.escapeHTML(subtitle) + '</p>' +
          '<button type="button" id="hsda-dz-pick-btn" class="btn-primary" style="height:38px;margin-top:4px;">Chọn file từ máy</button>' +
        '</div>';

      const dz = document.getElementById('hsda-dropzone');
      const dzBtn = document.getElementById('hsda-dz-pick-btn');
      if (dzBtn) dzBtn.addEventListener('click', openFileDialog);

      if (dz) {
        dz.addEventListener('dragover', function (e) {
          e.preventDefault();
          dz.classList.add('drag-over');
        });
        dz.addEventListener('dragleave', function () {
          dz.classList.remove('drag-over');
        });
        dz.addEventListener('drop', function (e) {
          e.preventDefault();
          dz.classList.remove('drag-over');
          const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (file) handleSelectedFile(file);
        });
      }
    }

    function updateScanStatusAndPreview() {
      let pickText = 'Tải lên File scan';
      let clearText = 'Xoá file scan';
      let clearClass = 'btn-sm-danger hidden';
      let statusMsg = 'Chưa có file scan (PDF, Ảnh, Word, Excel - tối đa 10 MB).';
      let isWarn = false;

      if (pendingScanFile) {
        pickText = 'Chọn file khác';
        clearText = 'Huỷ file mới';
        clearClass = 'btn-sm-danger';
        statusMsg = 'File mới: ' + pendingScanFile.name + ' (' + formatBytes(pendingScanFile.size) + ')' +
          (existingScanUrl ? ' — sẽ thay thế & xoá file cũ khi lưu' : '');
      } else if (existingScanUrl && !removeExistingScan) {
        pickText = 'Thay file scan';
        clearText = 'Xoá file scan';
        clearClass = 'btn-sm-danger';
        statusMsg = 'Đã có file scan trên Google Drive.';
      } else if (removeExistingScan && existingScanUrl) {
        pickText = 'Tải file mới';
        clearText = 'Hoàn tác';
        clearClass = 'btn-sm-outline';
        statusMsg = 'File scan cũ sẽ bị xoá khỏi Google Drive khi bấm Lưu thay đổi.';
        isWarn = true;
      }

      pickBtnLeft.textContent = pickText;
      pickBtnRight.textContent = pickText;

      clearBtnLeft.textContent = clearText;
      clearBtnLeft.className = clearClass;
      clearBtnRight.textContent = clearText;
      clearBtnRight.className = clearClass;

      metaLeft.textContent = statusMsg;
      metaLeft.className = 'hsda-file-name' + (isWarn ? ' is-warning' : '');
      metaRight.textContent = statusMsg;
      metaRight.title = statusMsg;
      metaRight.className = 'hsda-scan-toolbar-info' + (isWarn ? ' is-warning' : '');

      // Cập nhật tab preview
      root.querySelectorAll('[data-mpv-tab]').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-mpv-tab') === modalPreviewTab);
      });

      scanToolbar.classList.toggle('hidden', modalPreviewTab !== 'scan');

      if (modalPreviewTab === 'mem') {
        renderPreviewIntoStage(stageEl, openTabEl, null, buildUrlPreviewInfo(fileMemInput.value.trim()), 'File mềm');
        return;
      }

      if (pendingScanFile) {
        const mime = inferMimeType(pendingScanFile);
        const nameLower = (pendingScanFile.name || '').toLowerCase();
        if (mime.indexOf('image/') === 0) {
          renderPreviewIntoStage(stageEl, openTabEl, null, {
            type: 'image',
            embedUrl: modalObjectUrl,
            openUrl: ''
          }, pendingScanFile.name);
        } else if (mime === 'application/pdf' || /\.pdf$/i.test(nameLower)) {
          renderPreviewIntoStage(stageEl, openTabEl, null, {
            type: 'iframe',
            embedUrl: modalObjectUrl,
            openUrl: ''
          }, pendingScanFile.name);
        } else {
          renderPreviewIntoStage(stageEl, openTabEl, null, {
            type: 'fallback',
            fileName: pendingScanFile.name,
            sizeText: formatBytes(pendingScanFile.size)
          }, pendingScanFile.name);
        }
        return;
      }

      if (existingScanUrl && !removeExistingScan) {
        renderPreviewIntoStage(stageEl, openTabEl, null, buildUrlPreviewInfo(existingScanUrl), 'File scan hiện tại');
        return;
      }

      renderEmptyScanDropzone();
    }

    pickBtnLeft.addEventListener('click', openFileDialog);
    pickBtnRight.addEventListener('click', openFileDialog);
    clearBtnLeft.addEventListener('click', handleClearOrUndoScan);
    clearBtnRight.addEventListener('click', handleClearOrUndoScan);

    scanInput.addEventListener('change', function () {
      const file = scanInput.files && scanInput.files[0];
      if (file) handleSelectedFile(file);
    });

    fileMemInput.addEventListener('input', function () {
      if (modalPreviewTab === 'mem') {
        updateScanStatusAndPreview();
      }
    });

    root.querySelectorAll('[data-mpv-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        modalPreviewTab = btn.getAttribute('data-mpv-tab');
        updateScanStatusAndPreview();
      });
    });

    root.querySelectorAll('[data-choice-group="loaiHoSo"] .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedLoai = btn.getAttribute('data-value');
        root.querySelectorAll('[data-choice-group="loaiHoSo"] .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    root.querySelectorAll('[data-choice-group="trangThaiHoSo"] .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedStatus = btn.getAttribute('data-value');
        root.querySelectorAll('[data-choice-group="trangThaiHoSo"] .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    root.querySelectorAll('[data-choice-group="muaVaoBanRa"] .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedMuaBan = btn.getAttribute('data-value');
        root.querySelectorAll('[data-choice-group="muaVaoBanRa"] .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        if (mvbrBadgeEl) {
          mvbrBadgeEl.textContent = selectedMuaBan;
          mvbrBadgeEl.className = 'badge ' + (selectedMuaBan === 'Bán ra' ? 'badge-info' : 'badge-orange');
        }
      });
    });

    document.getElementById('hsda-pick-khdt').addEventListener('click', function () {
      openKHDTPickerPopup(selectedKHDT, selectedMuaBan, function (picked) {
        selectedKHDT = picked.MaKhachHangDoiTac;
        selectedKHDTName = picked.TenKhachHangDoiTac;
        document.getElementById('hsda-khdt-display').textContent = picked.MaKhachHangDoiTac + ' - ' + picked.TenKhachHangDoiTac;
      });
    });

    document.getElementById('hsda-m-x').addEventListener('click', closeMainModal);
    document.getElementById('hsda-m-cancel').addEventListener('click', closeMainModal);

    if (isEdit) {
      document.getElementById('hsda-m-delete').addEventListener('click', function () {
        confirmDeleteRecord(record);
      });
    }

    document.getElementById('hsda-m-save').addEventListener('click', async function () {
      showAlert('');

      const maSoHoSo = document.getElementById('hsda-f-masohoso').value.trim();
      const moTa = document.getElementById('hsda-f-mota').value.trim();
      const ngayKyVal = document.getElementById('hsda-f-ngayky').value;
      const ngayHHVal = document.getElementById('hsda-f-ngayhh').value;
      const fileMem = fileMemInput.value.trim();
      const ghiChu = document.getElementById('hsda-f-ghichu').value.trim();

      if (!maSoHoSo) {
        showAlert('Vui lòng nhập Mã số hồ sơ.');
        return;
      }
      if (!selectedKHDT) {
        showAlert('Vui lòng chọn Khách hàng - Đối tác.');
        return;
      }
      if (fileMem && !/^https?:\/\//i.test(fileMem)) {
        showAlert('Link File mềm phải bắt đầu bằng http:// hoặc https://.');
        return;
      }
      if (ngayKyVal && ngayHHVal && ngayHHVal < ngayKyVal) {
        showAlert('Ngày hết hiệu lực không được nhỏ hơn Ngày ký.');
        return;
      }

      const btn = this;
      btn.disabled = true;
      btn.textContent = pendingScanFile ? 'Đang tải file & lưu...' : 'Đang lưu...';

      try {
        let scanFilePayload = null;
        if (pendingScanFile) {
          const dataUrl = await readFileAsBase64(pendingScanFile);
          scanFilePayload = {
            name: pendingScanFile.name,
            mimeType: inferMimeType(pendingScanFile),
            base64: dataUrl
          };
        }

        const action = isEdit ? 'hoSoDuAn.update' : 'hoSoDuAn.create';
        const payload = {
          MaDuAn: currentProject.MaDuAn,
          MaSoHoSo: maSoHoSo,
          MoTaHoSoDuAn: moTa,
          LoaiHoSoDuAn: selectedLoai,
          MaKhachHangDoiTac: selectedKHDT,
          MuaVaoBanRa: selectedMuaBan,
          FileMemHoSoDuAn: fileMem,
          TrangThaiHoSoDuAn: selectedStatus,
          NgayKy: ngayKyVal ? Utils.isoToDdmmyyyy(ngayKyVal) : '',
          NgayHetHieuLuc: ngayHHVal ? Utils.isoToDdmmyyyy(ngayHHVal) : '',
          GhiChu: ghiChu,
          scanFile: scanFilePayload
        };

        if (isEdit) {
          payload.MaHoSoDuAn = record.MaHoSoDuAn;
          payload.removeScanFile = removeExistingScan;
        }

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          showAlert(res.message || 'Lưu hồ sơ thất bại.');
          return;
        }

        closeMainModal();
        Utils.showToast(res.message, 'success');
        currentTab = selectedMuaBan;

        if (isEdit && stayInDetailOnSave) {
          openProjectWorkspace(currentProject.MaDuAn, record.MaHoSoDuAn);
        } else {
          openProjectWorkspace(currentProject.MaDuAn, null);
        }
      } catch (err) {
        showAlert('Lỗi kết nối: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo hồ sơ';
      }
    });

    updateScanStatusAndPreview();
  }

  /* =========================================================
   * PICKER CHỌN KHÁCH HÀNG - ĐỐI TÁC & POPUP XÁC NHẬN XOÁ
   * ========================================================= */
  function openKHDTPickerPopup(currentCode, muaBanMode, onSelect) {
    const overlay = document.getElementById('picker-modal-root');
    let q = '';

    const sorted = allKHDT.slice().sort(function (a, b) {
      const activeA = a.TrangThai === 'Đang sử dụng' ? 0 : 1;
      const activeB = b.TrangThai === 'Đang sử dụng' ? 0 : 1;
      if (activeA !== activeB) return activeA - activeB;

      const preferLoai = muaBanMode === 'Bán ra' ? 'Khách hàng' : 'Đối tác';
      const matchA = (a.LoaiKHDT === preferLoai || a.LoaiKHDT === 'Cả hai') ? 0 : 1;
      const matchB = (b.LoaiKHDT === preferLoai || b.LoaiKHDT === 'Cả hai') ? 0 : 1;
      if (matchA !== matchB) return matchA - matchB;

      return compareNatural(a.TenKhachHangDoiTac, b.TenKhachHangDoiTac);
    });

    function renderList() {
      const listEl = document.getElementById('hsda-kp-list');
      const normQ = Utils.removeVietnameseTones(q);
      const filtered = sorted.filter(function (k) {
        if (!normQ) return true;
        return (
          Utils.removeVietnameseTones(k.MaKhachHangDoiTac).indexOf(normQ) !== -1 ||
          Utils.removeVietnameseTones(k.TenKhachHangDoiTac).indexOf(normQ) !== -1 ||
          Utils.removeVietnameseTones(k.MaSoThue).indexOf(normQ) !== -1 ||
          Utils.removeVietnameseTones(k.LoaiKHDT).indexOf(normQ) !== -1
        );
      });

      if (filtered.length === 0) {
        listEl.innerHTML = '<div class="table-state">Không tìm thấy Khách hàng - Đối tác phù hợp.</div>';
        return;
      }

      listEl.innerHTML = filtered.map(function (k) {
        const isSelected = k.MaKhachHangDoiTac === currentCode;
        const inactiveNote = k.TrangThai !== 'Đang sử dụng' ? ' • ' + k.TrangThai : '';
        return (
          '<button type="button" class="picker-item ' + (isSelected ? 'selected' : '') + '" data-pick-khdt="' + Utils.escapeHTML(k.MaKhachHangDoiTac) + '">' +
            '<div class="picker-item-top" style="justify-content:space-between;">' +
              '<span><strong class="code-text">' + Utils.escapeHTML(k.MaKhachHangDoiTac) + '</strong> ' + Utils.escapeHTML(k.TenKhachHangDoiTac) + '</span>' +
              '<span class="badge ' + getLoaiKHDTBadge(k.LoaiKHDT) + '">' + Utils.escapeHTML(k.LoaiKHDT) + '</span>' +
            '</div>' +
            '<div class="picker-item-sub">' +
              Utils.escapeHTML(k.LoaiPhapNhap + ' • MST: ' + (k.MaSoThue || '-') + inactiveNote) +
            '</div>' +
          '</button>'
        );
      }).join('');

      listEl.querySelectorAll('[data-pick-khdt]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const code = btn.getAttribute('data-pick-khdt');
          const picked = sorted.find(function (i) { return i.MaKhachHangDoiTac === code; });
          if (picked) onSelect(picked);
          closeOverlayModal();
        });
      });
    }

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>Chọn Khách hàng - Đối tác</h3>' +
            '<button type="button" class="modal-x-btn" id="hsda-kp-x">✕</button>' +
          '</div>' +
          '<input type="text" id="hsda-kp-search" class="input-control" style="width:100%;margin-bottom:12px;" placeholder="Tìm theo Tên, Mã, MST hoặc Loại KH/ĐT..." />' +
          '<div id="hsda-kp-list" class="picker-list"></div>' +
          '<div class="modal-footer" style="margin-top:12px;">' +
            '<button type="button" id="hsda-kp-cancel" class="btn-secondary">Đóng</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('hsda-kp-x').addEventListener('click', closeOverlayModal);
    document.getElementById('hsda-kp-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('hsda-kp-search').addEventListener('input', function (e) {
      q = e.target.value;
      renderList();
    });

    renderList();
  }

  function confirmDeleteRecord(record) {
    const overlay = document.getElementById('picker-modal-root');
    const fileWarning = record.FileScanHoSoDuAn
      ? ' File scan đính kèm trên Google Drive cũng sẽ bị xoá vào thùng rác.'
      : '';

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="text-danger">Xác nhận xoá Hồ sơ dự án</h3>' +
          '</div>' +
          '<p class="modal-desc">' +
            Utils.escapeHTML('Bạn có chắc chắn muốn xoá hồ sơ "' + record.MaSoHoSo + ' (' + record.MaHoSoDuAn + ')" không?' + fileWarning) +
          '</p>' +
          '<div id="hsda-cf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="hsda-cf-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="hsda-cf-ok" class="btn-danger">Xác nhận xoá</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('hsda-cf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('hsda-cf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('hsda-cf-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xoá...';

      try {
        const res = await ApiClient.request('hoSoDuAn.delete', {
          MaHoSoDuAn: record.MaHoSoDuAn
        });
        if (!res.ok) {
          alertEl.textContent = res.message || 'Không thể xoá hồ sơ.';
          alertEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Xác nhận xoá';
          return;
        }
        closeMainModal();
        Utils.showToast(res.message, 'success');
        openProjectWorkspace(currentProject.MaDuAn, null);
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