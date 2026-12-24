const PheDuyetChiPhiModule = (function () {
  const PAGE_SIZE = 20;
  const PENDING_STATUSES = ['Chờ xem xét', 'Yêu cầu điều chỉnh', 'Đang xử lý'];
  const PROCESSED_STATUSES = ['Đã thanh toán', 'Đã huỷ', 'Không hợp lệ'];

  let allItems = [];
  let activeChiPhiChiTiet = [];
  let activeNamTaiChinh = [];
  let currentTab = 'pending'; // 'pending' | 'processed'
  let searchQuery = '';
  let currentPage = 1;
  let containerEl = null;

  function formatMoney(num) {
    const n = Number(num) || 0;
    return n.toLocaleString('vi-VN') + ' ₫';
  }

  function formatNumberWithDots(val) {
    const digits = String(val === null || val === undefined ? '' : val).replace(/[^\d]/g, '');
    if (!digits) return '';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function parseFormattedNumber(val) {
    const digits = String(val === null || val === undefined ? '' : val).replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  function getStatusBadgeClass(status) {
    switch (status) {
      case 'Chờ xem xét': return 'badge-warning';
      case 'Yêu cầu điều chỉnh': return 'badge-orange';
      case 'Đang xử lý': return 'badge-info';
      case 'Đã thanh toán': return 'badge-success';
      case 'Không hợp lệ': return 'badge-danger';
      default: return 'badge-muted';
    }
  }

  /**
   * Chuẩn hoá URL đính kèm sang dạng Preview trực tiếp (Google Drive, Google Docs, Ảnh, PDF/Web)
   */
  function buildPreviewInfo(rawUrl) {
    const cleanUrl = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(cleanUrl)) return null;

    // 1. Link Google Drive dạng /file/d/<ID>/...
    const driveFileMatch = cleanUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (driveFileMatch) {
      return {
        type: 'iframe',
        embedUrl: 'https://drive.google.com/file/d/' + driveFileMatch[1] + '/preview',
        openUrl: cleanUrl
      };
    }

    // 2. Link Google Drive dạng ?id=<ID> (open / uc)
    const driveIdMatch = cleanUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
    if (driveIdMatch) {
      return {
        type: 'iframe',
        embedUrl: 'https://drive.google.com/file/d/' + driveIdMatch[1] + '/preview',
        openUrl: cleanUrl
      };
    }

    // 3. Link Google Docs / Sheets / Slides
    const gDocsMatch = cleanUrl.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i);
    if (gDocsMatch) {
      return {
        type: 'iframe',
        embedUrl: 'https://docs.google.com/' + gDocsMatch[1] + '/d/' + gDocsMatch[2] + '/preview',
        openUrl: cleanUrl
      };
    }

    // 4. Link ảnh trực tiếp
    if (/\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?(#.*)?$/i.test(cleanUrl)) {
      return {
        type: 'image',
        embedUrl: cleanUrl,
        openUrl: cleanUrl
      };
    }

    // 5. PDF hoặc liên kết web khác
    return {
      type: 'iframe',
      embedUrl: cleanUrl,
      openUrl: cleanUrl
    };
  }

  function render(targetEl) {
    containerEl = targetEl;
    currentTab = 'pending';
    searchQuery = '';
    currentPage = 1;

    containerEl.innerHTML =
      '<div class="module-shell">' +
        '<div class="tabs-bar">' +
          '<button type="button" class="tab-btn active" data-tab="pending">' +
            'Chờ xử lý <span id="pdcp-count-pending" class="tab-count">0</span>' +
          '</button>' +
          '<button type="button" class="tab-btn" data-tab="processed">' +
            'Đã xử lý <span id="pdcp-count-processed" class="tab-count">0</span>' +
          '</button>' +
        '</div>' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<input type="text" id="pdcp-search" class="input-control search-input" style="min-width:340px;" placeholder="Tìm Mã YCTT, Mã NV, Số tiền hoặc Nội dung..." />' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<button type="button" id="pdcp-btn-refresh" class="btn-secondary">Làm mới</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-card">' +
          '<div id="pdcp-table-wrap" class="table-responsive">' +
            '<div class="table-state">Đang tải danh sách Yêu cầu thanh toán...</div>' +
          '</div>' +
          '<div id="pdcp-pagination" class="pagination-bar hidden"></div>' +
        '</div>' +
      '</div>';

    containerEl.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        currentTab = btn.getAttribute('data-tab');
        currentPage = 1;
        containerEl.querySelectorAll('.tab-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        renderTable();
      });
    });

    document.getElementById('pdcp-search').addEventListener('input', function (e) {
      searchQuery = e.target.value;
      currentPage = 1;
      renderTable();
    });

    document.getElementById('pdcp-btn-refresh').addEventListener('click', loadData);
    loadData();
  }

  async function loadData() {
    const wrap = document.getElementById('pdcp-table-wrap');
    if (wrap) wrap.innerHTML = '<div class="table-state">Đang tải dữ liệu...</div>';

    try {
      const res = await ApiClient.request('pheDuyetChiPhi.list', {});
      if (!res.ok) {
        if (wrap) wrap.innerHTML = '<div class="table-state error">' + Utils.escapeHTML(res.message) + '</div>';
        return;
      }
      const d = res.data || {};
      allItems = d.items || [];
      activeChiPhiChiTiet = d.activeChiPhiChiTiet || [];
      activeNamTaiChinh = d.activeNamTaiChinh || [];

      updateTabCounts();
      renderTable();
    } catch (err) {
      if (wrap) wrap.innerHTML = '<div class="table-state error">Lỗi tải dữ liệu: ' + Utils.escapeHTML(err.message) + '</div>';
    }
  }

  function updateTabCounts() {
    const pendingCount = allItems.filter(function (i) {
      return PENDING_STATUSES.indexOf(i.TrangThaiYeuCau) !== -1;
    }).length;
    const processedCount = allItems.filter(function (i) {
      return PROCESSED_STATUSES.indexOf(i.TrangThaiYeuCau) !== -1;
    }).length;

    const pEl = document.getElementById('pdcp-count-pending');
    const dEl = document.getElementById('pdcp-count-processed');
    if (pEl) pEl.textContent = pendingCount;
    if (dEl) dEl.textContent = processedCount;
  }

  function getFilteredItems() {
    const allowedStatuses = currentTab === 'pending' ? PENDING_STATUSES : PROCESSED_STATUSES;
    const q = Utils.removeVietnameseTones(searchQuery);
    const qDigits = searchQuery.replace(/[^\d]/g, '');

    return allItems.filter(function (item) {
      if (allowedStatuses.indexOf(item.TrangThaiYeuCau) === -1) return false;
      if (!q) return true;

      const ma = Utils.removeVietnameseTones(item.MaYeuCauThanhToan);
      const maNV = Utils.removeVietnameseTones(item.MaNhanVienYeuCau);
      const tenNV = Utils.removeVietnameseTones(item.HoTenNhanVienYeuCau);
      const noiDung = Utils.removeVietnameseTones(item.NoiDungYeuCau);
      const soTienStr = String(item.SoTienYeuCau || '');

      return (
        ma.indexOf(q) !== -1 ||
        maNV.indexOf(q) !== -1 ||
        tenNV.indexOf(q) !== -1 ||
        noiDung.indexOf(q) !== -1 ||
        (qDigits.length > 0 && soTienStr.indexOf(qDigits) !== -1)
      );
    });
  }

  function renderTable() {
    const wrap = document.getElementById('pdcp-table-wrap');
    const pagBar = document.getElementById('pdcp-pagination');
    if (!wrap) return;

    const filtered = getFilteredItems();
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    if (totalItems === 0) {
      wrap.innerHTML = '<div class="table-state">Không có yêu cầu thanh toán nào phù hợp.</div>';
      if (pagBar) pagBar.classList.add('hidden');
      return;
    }

    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    const rowsHtml = pageItems.map(function (item) {
      const nvLabel = item.HoTenNhanVienYeuCau
        ? Utils.escapeHTML(item.MaNhanVienYeuCau) + ' - ' + Utils.escapeHTML(item.HoTenNhanVienYeuCau)
        : Utils.escapeHTML(item.MaNhanVienYeuCau);

      return (
        '<tr class="clickable-row" data-code="' + Utils.escapeHTML(item.MaYeuCauThanhToan) + '">' +
          '<td><strong class="code-text">' + Utils.escapeHTML(item.MaYeuCauThanhToan) + '</strong></td>' +
          '<td>' + Utils.escapeHTML(item.NgayYeuCau || '-') + '</td>' +
          '<td>' + Utils.escapeHTML(item.NgayThanhToan || '-') + '</td>' +
          '<td>' + nvLabel + '</td>' +
          '<td class="money-cell money-cell-strong">' + Utils.escapeHTML(formatMoney(item.SoTienYeuCau)) + '</td>' +
          '<td><span class="badge ' + getStatusBadgeClass(item.TrangThaiYeuCau) + '">' + Utils.escapeHTML(item.TrangThaiYeuCau) + '</span></td>' +
        '</tr>'
      );
    }).join('');

    wrap.innerHTML =
      '<table class="data-table">' +
        '<thead>' +
          '<tr>' +
            '<th>Mã yêu cầu thanh toán</th>' +
            '<th>Ngày yêu cầu</th>' +
            '<th>Ngày thanh toán</th>' +
            '<th>Nhân viên yêu cầu</th>' +
            '<th>Số tiền yêu cầu</th>' +
            '<th>Trạng thái</th>' +
          '</tr>' +
        '</thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table>';

    wrap.querySelectorAll('tr.clickable-row').forEach(function (tr) {
      tr.addEventListener('click', function () {
        const code = tr.getAttribute('data-code');
        const found = allItems.find(function (i) { return i.MaYeuCauThanhToan === code; });
        if (found) openDetailModal(found);
      });
    });

    if (pagBar) {
      pagBar.classList.remove('hidden');
      const endNum = Math.min(startIdx + PAGE_SIZE, totalItems);
      pagBar.innerHTML =
        '<span class="pagination-info">Hiển thị ' + (startIdx + 1) + '–' + endNum + ' / ' + totalItems + ' yêu cầu</span>' +
        '<div class="pagination-controls">' +
          '<button type="button" id="pdcp-prev" class="btn-secondary" ' + (currentPage <= 1 ? 'disabled' : '') + '>Trước</button>' +
          '<span class="pagination-page">Trang ' + currentPage + ' / ' + totalPages + '</span>' +
          '<button type="button" id="pdcp-next" class="btn-secondary" ' + (currentPage >= totalPages ? 'disabled' : '') + '>Sau</button>' +
        '</div>';

      document.getElementById('pdcp-prev').addEventListener('click', function () {
        if (currentPage > 1) { currentPage--; renderTable(); }
      });
      document.getElementById('pdcp-next').addEventListener('click', function () {
        if (currentPage < totalPages) { currentPage++; renderTable(); }
      });
    }
  }

  function closeDetailModal() {
    const root = document.getElementById('dynamic-modal-root');
    if (root) root.innerHTML = '';
    closeOverlayModal();
  }

  function closeOverlayModal() {
    const overlay = document.getElementById('picker-modal-root');
    if (overlay) overlay.innerHTML = '';
  }

  /**
   * Modal chi tiết 2 cột: Trái (Thông tin & thao tác) - Phải (Preview tệp đính kèm trực tiếp)
   */
  function openDetailModal(item) {
    const root = document.getElementById('dynamic-modal-root');
    const isEditable = PENDING_STATUSES.indexOf(item.TrangThaiYeuCau) !== -1;
    const disabledAttr = isEditable ? '' : 'disabled class="input-disabled"';

    let selectedCPCT = item.MaNhomChiPhiChiTiet || '';
    let selectedCPCTName = item.TenNhomChiPhiChiTiet || '';
    let selectedNTC = item.MaNamTaiChinh || '';
    let selectedNTCName = item.TenNamTaiChinh || '';
    let activeFileIndex = null; // 1 | 2 | 3

    const nvDisplay = item.MaNhanVienYeuCau + (item.HoTenNhanVienYeuCau ? ' - ' + item.HoTenNhanVienYeuCau : '');
    const formattedMoney = formatNumberWithDots(item.SoTienYeuCau || 0);

    let transitionBtnsHtml = '';
    if (item.TrangThaiYeuCau === 'Chờ xem xét') {
      transitionBtnsHtml =
        '<button type="button" class="btn-warning-outline" data-transition="Yêu cầu điều chỉnh" data-confirm="1">Yêu cầu điều chỉnh</button>' +
        '<button type="button" class="btn-primary" data-transition="Đang xử lý" data-confirm="0">Tiếp nhận (Đang xử lý)</button>';
    } else if (item.TrangThaiYeuCau === 'Đang xử lý') {
      transitionBtnsHtml =
        '<button type="button" class="btn-outline-danger" data-transition="Không hợp lệ" data-confirm="1">Không hợp lệ</button>' +
        '<button type="button" class="btn-warning-outline" data-transition="Yêu cầu điều chỉnh" data-confirm="1">Yêu cầu điều chỉnh</button>' +
        '<button type="button" class="btn-success" data-transition="Đã thanh toán" data-confirm="1">Xác nhận Đã thanh toán</button>';
    } else if (item.TrangThaiYeuCau === 'Không hợp lệ' || item.TrangThaiYeuCau === 'Đã thanh toán') {
      transitionBtnsHtml =
        '<button type="button" class="btn-primary" data-transition="Đang xử lý" data-confirm="0">Chuyển lại Đang xử lý</button>';
    }

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-xl" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between" style="margin-bottom:12px;">' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
              '<h3 style="margin:0;">Chi tiết Yêu cầu thanh toán</h3>' +
              '<span class="badge ' + getStatusBadgeClass(item.TrangThaiYeuCau) + '">' + Utils.escapeHTML(item.TrangThaiYeuCau) + '</span>' +
            '</div>' +
            '<button type="button" class="modal-x-btn" id="pdcp-m-x">✕</button>' +
          '</div>' +

          '<div id="pdcp-m-alert" class="alert alert-error hidden"></div>' +

          '<div class="pdcp-split-layout">' +
            '<!-- CỘT TRÁI: THÔNG TIN YÊU CẦU -->' +
            '<form id="pdcp-detail-form" class="pdcp-left-pane">' +
              '<!-- Trường Số tiền nổi bật, to rõ, phân tách phần nghìn -->' +
              '<div class="form-group money-highlight-box">' +
                '<label for="pdcp-f-sotien">Số tiền yêu cầu</label>' +
                '<div class="money-input-wrap ' + (isEditable ? '' : 'is-readonly') + '">' +
                  '<input type="text" inputmode="numeric" id="pdcp-f-sotien" class="money-input-lg" value="' + Utils.escapeHTML(formattedMoney) + '" placeholder="0" ' + (isEditable ? '' : 'disabled') + ' />' +
                  '<span class="money-suffix">VNĐ</span>' +
                '</div>' +
              '</div>' +

              '<!-- Thông tin cố định (không thể chỉnh sửa ở mọi trạng thái) -->' +
              '<div class="form-row-3">' +
                '<div class="form-group">' +
                  '<label>Mã yêu cầu thanh toán</label>' +
                  '<input type="text" value="' + Utils.escapeHTML(item.MaYeuCauThanhToan) + '" disabled class="input-disabled" />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label>Ngày yêu cầu</label>' +
                  '<input type="text" value="' + Utils.escapeHTML(item.NgayYeuCau || '-') + '" disabled class="input-disabled" />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label>Ngày thanh toán</label>' +
                  '<input type="text" value="' + Utils.escapeHTML(item.NgayThanhToan || 'Tự động khi Đã thanh toán') + '" disabled class="input-disabled" />' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label>Nhân viên yêu cầu</label>' +
                '<input type="text" value="' + Utils.escapeHTML(nvDisplay) + '" disabled class="input-disabled" />' +
              '</div>' +

              '<div class="form-group">' +
                '<label for="pdcp-f-noidung">Nội dung yêu cầu</label>' +
                '<textarea id="pdcp-f-noidung" rows="2" class="textarea-control ' + (isEditable ? '' : 'input-disabled') + '" ' + (isEditable ? '' : 'disabled') + '>' + Utils.escapeHTML(item.NoiDungYeuCau) + '</textarea>' +
              '</div>' +

              '<!-- Phân loại Kế toán -->' +
              '<div class="form-row-2">' +
                '<div class="form-group">' +
                  '<label>Nhóm chi phí chi tiết ' + (item.TrangThaiYeuCau === 'Đang xử lý' ? '<span class="req">*</span>' : '') + '</label>' +
                  '<div class="picker-trigger ' + (isEditable ? '' : 'disabled') + '" id="pdcp-pick-cpct">' +
                    '<span id="pdcp-cpct-display">' + (selectedCPCT ? Utils.escapeHTML(selectedCPCT + (selectedCPCTName ? ' - ' + selectedCPCTName : '')) : 'Bấm để chọn Nhóm chi phí chi tiết...') + '</span>' +
                    '<span class="picker-arrow">Chọn</span>' +
                  '</div>' +
                '</div>' +
                '<div class="form-group">' +
                  '<label>Năm tài chính ' + (item.TrangThaiYeuCau === 'Đang xử lý' ? '<span class="req">*</span>' : '') + '</label>' +
                  '<div class="picker-trigger ' + (isEditable ? '' : 'disabled') + '" id="pdcp-pick-ntc">' +
                    '<span id="pdcp-ntc-display">' + (selectedNTC ? Utils.escapeHTML(selectedNTC + (selectedNTCName ? ' - ' + selectedNTCName : '')) : 'Bấm để chọn Năm tài chính...') + '</span>' +
                    '<span class="picker-arrow">Chọn</span>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<!-- Cụm thông tin tài khoản nhận thanh toán -->' +
              '<div class="bank-cluster">' +
                '<div class="cluster-title">Thông tin tài khoản nhận thanh toán</div>' +
                '<div class="form-row-3">' +
                  '<div class="form-group" style="margin-bottom:0;">' +
                    '<label for="pdcp-f-nganhang">Ngân hàng</label>' +
                    '<input type="text" id="pdcp-f-nganhang" value="' + Utils.escapeHTML(item.NganHang) + '" ' + disabledAttr + ' />' +
                  '</div>' +
                  '<div class="form-group" style="margin-bottom:0;">' +
                    '<label for="pdcp-f-stk">Số tài khoản</label>' +
                    '<input type="text" id="pdcp-f-stk" value="' + Utils.escapeHTML(item.SoTaiKhoan) + '" ' + disabledAttr + ' />' +
                  '</div>' +
                  '<div class="form-group" style="margin-bottom:0;">' +
                    '<label for="pdcp-f-ctk">Chủ tài khoản</label>' +
                    '<input type="text" id="pdcp-f-ctk" value="' + Utils.escapeHTML(item.ChuTaiKhoan) + '" ' + disabledAttr + ' />' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<!-- Tệp đính kèm (Bấm vào để Preview trực tiếp bên phải) -->' +
              '<div class="form-group" style="margin-top:14px;margin-bottom:4px;">' +
                '<label>Tệp đính kèm <span class="muted-note">(Bấm để xem trực tiếp bên phải)</span></label>' +
                '<div id="pdcp-file-chips" class="file-chips-row"></div>' +
                '<div class="form-row-3" style="margin-top:10px;">' +
                  '<input type="text" id="pdcp-f-file1" placeholder="Link File đính kèm 1" value="' + Utils.escapeHTML(item.FileDinhKem1) + '" ' + disabledAttr + ' />' +
                  '<input type="text" id="pdcp-f-file2" placeholder="Link File đính kèm 2" value="' + Utils.escapeHTML(item.FileDinhKem2) + '" ' + disabledAttr + ' />' +
                  '<input type="text" id="pdcp-f-file3" placeholder="Link File đính kèm 3" value="' + Utils.escapeHTML(item.FileDinhKem3) + '" ' + disabledAttr + ' />' +
                '</div>' +
              '</div>' +
            '</form>' +

            '<!-- CỘT PHẢI: KHUNG PREVIEW TỆP ĐÍNH KÈM -->' +
            '<div class="pdcp-right-pane">' +
              '<div class="preview-header">' +
                '<div class="preview-title-wrap">' +
                  '<span class="preview-badge">XEM TRƯỚC CHỨNG TỪ</span>' +
                  '<strong id="pdcp-preview-label">Chưa chọn tệp</strong>' +
                '</div>' +
                '<a id="pdcp-preview-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
              '</div>' +
              '<div id="pdcp-preview-stage" class="preview-body">' +
                '<div class="preview-empty">Bấm vào một tệp đính kèm bên trái để xem trực tiếp tại đây.</div>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;flex-wrap:wrap;">' +
            '<div class="modal-actions">' +
              '<button type="button" id="pdcp-m-close" class="btn-secondary">Đóng</button>' +
              (isEditable ? '<button type="button" id="pdcp-btn-save" class="btn-secondary">Lưu chỉnh sửa</button>' : '') +
            '</div>' +
            '<div class="modal-actions">' + transitionBtnsHtml + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('pdcp-m-alert');
    const moneyInput = document.getElementById('pdcp-f-sotien');
    const fileInputs = [
      document.getElementById('pdcp-f-file1'),
      document.getElementById('pdcp-f-file2'),
      document.getElementById('pdcp-f-file3')
    ];

    function showAlert(msg) {
      if (!msg) { alertEl.classList.add('hidden'); return; }
      alertEl.textContent = msg;
      alertEl.classList.remove('hidden');
    }

    // Tự động định dạng phân tách phần nghìn khi gõ số tiền
    if (isEditable && moneyInput) {
      moneyInput.addEventListener('input', function () {
        const oldVal = moneyInput.value;
        const selStart = moneyInput.selectionStart || 0;
        const digitsBeforeCursor = oldVal.slice(0, selStart).replace(/[^\d]/g, '').length;

        const formatted = formatNumberWithDots(oldVal);
        moneyInput.value = formatted;

        let newPos = 0;
        let digitCount = 0;
        while (newPos < formatted.length && digitCount < digitsBeforeCursor) {
          if (/\d/.test(formatted.charAt(newPos))) {
            digitCount++;
          }
          newPos++;
        }
        moneyInput.setSelectionRange(newPos, newPos);
      });
    }

    /**
     * Render danh sách nút chọn Tệp đính kèm & gắn sự kiện bấm Preview bên phải
     */
    function getAttachmentEntries() {
      return fileInputs.map(function (inp, idx) {
        const url = inp ? inp.value.trim() : '';
        return {
          index: idx + 1,
          label: 'Tệp đính kèm ' + (idx + 1),
          url: url,
          preview: buildPreviewInfo(url)
        };
      });
    }

    function showAttachmentPreview(index) {
      const stage = document.getElementById('pdcp-preview-stage');
      const labelEl = document.getElementById('pdcp-preview-label');
      const openTabEl = document.getElementById('pdcp-preview-open-tab');
      if (!stage || !labelEl || !openTabEl) return;

      const entries = getAttachmentEntries();
      const target = entries.find(function (e) { return e.index === index && e.preview; });

      activeFileIndex = target ? target.index : null;
      renderAttachmentChips();

      if (!target) {
        labelEl.textContent = 'Chưa có tệp đính kèm';
        openTabEl.classList.add('hidden');
        openTabEl.removeAttribute('href');
        stage.innerHTML = '<div class="preview-empty">Không có tệp đính kèm hợp lệ để xem trước.</div>';
        return;
      }

      labelEl.textContent = target.label;
      openTabEl.href = target.preview.openUrl;
      openTabEl.classList.remove('hidden');

      stage.innerHTML = '';
      if (target.preview.type === 'image') {
        const imgWrap = document.createElement('div');
        imgWrap.className = 'preview-img-wrap';
        const img = document.createElement('img');
        img.className = 'preview-img';
        img.src = target.preview.embedUrl;
        img.alt = target.label;
        imgWrap.appendChild(img);
        stage.appendChild(imgWrap);
      } else {
        const iframe = document.createElement('iframe');
        iframe.className = 'preview-iframe';
        iframe.src = target.preview.embedUrl;
        iframe.title = target.label;
        iframe.setAttribute('loading', 'lazy');
        iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
        stage.appendChild(iframe);
      }
    }

    function renderAttachmentChips() {
      const chipsWrap = document.getElementById('pdcp-file-chips');
      if (!chipsWrap) return;

      const validEntries = getAttachmentEntries().filter(function (e) { return !!e.preview; });
      if (validEntries.length === 0) {
        chipsWrap.innerHTML = '<p class="muted-note">Chưa có link tệp đính kèm hợp lệ (http/https).</p>';
        return;
      }

      chipsWrap.innerHTML = validEntries.map(function (e) {
        const isActive = e.index === activeFileIndex;
        return (
          '<button type="button" class="file-chip-btn ' + (isActive ? 'active' : '') + '" data-preview-idx="' + e.index + '">' +
            '<span>' + Utils.escapeHTML(e.label) + '</span>' +
          '</button>'
        );
      }).join('');

      chipsWrap.querySelectorAll('.file-chip-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = parseInt(btn.getAttribute('data-preview-idx'), 10);
          showAttachmentPreview(idx);
        });
      });
    }

    // Tự động hiển thị trước tệp đính kèm đầu tiên nếu có
    const firstValid = getAttachmentEntries().find(function (e) { return !!e.preview; });
    if (firstValid) {
      showAttachmentPreview(firstValid.index);
    } else {
      renderAttachmentChips();
    }

    // Khi người dùng sửa link tệp đính kèm -> cập nhật lại danh sách nút Preview
    fileInputs.forEach(function (inp, idx) {
      if (!inp) return;
      inp.addEventListener('change', function () {
        renderAttachmentChips();
        if (activeFileIndex === idx + 1) {
          showAttachmentPreview(idx + 1);
        }
      });
    });

    function collectEditableFields() {
      return {
        SoTienYeuCau: parseFormattedNumber(moneyInput ? moneyInput.value : 0),
        NoiDungYeuCau: document.getElementById('pdcp-f-noidung').value.trim(),
        NganHang: document.getElementById('pdcp-f-nganhang').value.trim(),
        SoTaiKhoan: document.getElementById('pdcp-f-stk').value.trim(),
        ChuTaiKhoan: document.getElementById('pdcp-f-ctk').value.trim(),
        FileDinhKem1: fileInputs[0].value.trim(),
        FileDinhKem2: fileInputs[1].value.trim(),
        FileDinhKem3: fileInputs[2].value.trim(),
        MaNhomChiPhiChiTiet: selectedCPCT,
        MaNamTaiChinh: selectedNTC
      };
    }

    document.getElementById('pdcp-m-x').addEventListener('click', closeDetailModal);
    document.getElementById('pdcp-m-close').addEventListener('click', closeDetailModal);

    if (isEditable) {
      document.getElementById('pdcp-pick-cpct').addEventListener('click', function () {
        openPickerPopup(
          'Chọn Nhóm chi phí chi tiết (Đang sử dụng)',
          activeChiPhiChiTiet.map(function (c) {
            return {
              code: c.MaNhomChiPhiChiTiet,
              title: c.TenNhomChiPhiChiTiet,
              sub: c.TenNhomChiPhi ? ('Nhóm: ' + c.MaNhomChiPhi + ' - ' + c.TenNhomChiPhi) : c.MaNhomChiPhi
            };
          }),
          selectedCPCT,
          function (picked) {
            selectedCPCT = picked.code;
            selectedCPCTName = picked.title;
            document.getElementById('pdcp-cpct-display').textContent = picked.code + ' - ' + picked.title;
          }
        );
      });

      document.getElementById('pdcp-pick-ntc').addEventListener('click', function () {
        openPickerPopup(
          'Chọn Năm tài chính (Đang sử dụng)',
          activeNamTaiChinh.map(function (n) {
            return {
              code: n.MaNamTaiChinh,
              title: n.TenNamTaiChinh,
              sub: 'Hiệu lực: ' + n.TuNgay + ' → ' + n.DenNgay
            };
          }),
          selectedNTC,
          function (picked) {
            selectedNTC = picked.code;
            selectedNTCName = picked.title;
            document.getElementById('pdcp-ntc-display').textContent = picked.code + ' - ' + picked.title;
          }
        );
      });

      document.getElementById('pdcp-btn-save').addEventListener('click', async function () {
        showAlert('');
        const btn = this;
        btn.disabled = true;
        btn.textContent = 'Đang lưu...';
        try {
          const fields = collectEditableFields();
          fields.MaYeuCauThanhToan = item.MaYeuCauThanhToan;
          const res = await ApiClient.request('pheDuyetChiPhi.update', fields);
          if (!res.ok) {
            showAlert(res.message || 'Cập nhật thất bại.');
            return;
          }
          closeDetailModal();
          Utils.showToast(res.message, 'success');
          loadData();
        } catch (err) {
          showAlert('Lỗi kết nối: ' + err.message);
        } finally {
          btn.disabled = false;
          btn.textContent = 'Lưu chỉnh sửa';
        }
      });
    }

    root.querySelectorAll('[data-transition]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showAlert('');
        const targetStatus = btn.getAttribute('data-transition');
        const needConfirm = btn.getAttribute('data-confirm') === '1';

        if (item.TrangThaiYeuCau === 'Đang xử lý' && targetStatus === 'Đã thanh toán') {
          if (!selectedCPCT || !selectedNTC) {
            showAlert('Bắt buộc phải chọn Nhóm chi phí chi tiết và Năm tài chính trước khi chuyển sang Đã thanh toán.');
            return;
          }
        }

        const runTransition = async function () {
          const payload = {
            MaYeuCauThanhToan: item.MaYeuCauThanhToan,
            targetStatus: targetStatus,
            fields: isEditable ? collectEditableFields() : null
          };
          const res = await ApiClient.request('pheDuyetChiPhi.changeStatus', payload);
          if (!res.ok) return res.message || 'Chuyển trạng thái thất bại.';
          closeDetailModal();
          Utils.showToast(res.message, 'success');
          loadData();
          return null;
        };

        if (needConfirm) {
          let desc = 'Xác nhận chuyển yêu cầu "' + item.MaYeuCauThanhToan + '" sang trạng thái "' + targetStatus + '"?';
          if (targetStatus === 'Đã thanh toán') {
            desc += ' Ngày thanh toán sẽ tự động ghi nhận ngày hôm nay và hệ thống sẽ gửi email thông báo (kèm dấu mộc Đã thanh toán) cho nhân viên yêu cầu.';
          } else if (targetStatus === 'Yêu cầu điều chỉnh' || targetStatus === 'Không hợp lệ') {
            desc += ' Hệ thống sẽ gửi email thông báo tới nhân viên yêu cầu.';
          }
          openConfirmOverlay('Xác nhận chuyển trạng thái', desc, targetStatus === 'Không hợp lệ', runTransition);
        } else {
          btn.disabled = true;
          runTransition().then(function (errMsg) {
            if (errMsg) {
              showAlert(errMsg);
              btn.disabled = false;
            }
          }).catch(function (err) {
            showAlert('Lỗi kết nối: ' + err.message);
            btn.disabled = false;
          });
        }
      });
    });
  }

  function openPickerPopup(title, items, currentCode, onSelect) {
    const overlay = document.getElementById('picker-modal-root');
    let q = '';

    function renderList() {
      const listEl = document.getElementById('pdcp-picker-list');
      const normQ = Utils.removeVietnameseTones(q);
      const filtered = items.filter(function (it) {
        if (!normQ) return true;
        return (
          Utils.removeVietnameseTones(it.code).indexOf(normQ) !== -1 ||
          Utils.removeVietnameseTones(it.title).indexOf(normQ) !== -1 ||
          Utils.removeVietnameseTones(it.sub).indexOf(normQ) !== -1
        );
      });

      if (filtered.length === 0) {
        listEl.innerHTML = '<div class="table-state">Không có danh mục Đang sử dụng nào phù hợp.</div>';
        return;
      }

      listEl.innerHTML = filtered.map(function (it) {
        const isSelected = it.code === currentCode;
        return (
          '<button type="button" class="picker-item ' + (isSelected ? 'selected' : '') + '" data-pick-code="' + Utils.escapeHTML(it.code) + '">' +
            '<div class="picker-item-top">' +
              '<strong class="code-text">' + Utils.escapeHTML(it.code) + '</strong>' +
              '<span>' + Utils.escapeHTML(it.title) + '</span>' +
            '</div>' +
            (it.sub ? '<div class="picker-item-sub">' + Utils.escapeHTML(it.sub) + '</div>' : '') +
          '</button>'
        );
      }).join('');

      listEl.querySelectorAll('.picker-item').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const code = btn.getAttribute('data-pick-code');
          const picked = items.find(function (i) { return i.code === code; });
          if (picked) onSelect(picked);
          closeOverlayModal();
        });
      });
    }

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + Utils.escapeHTML(title) + '</h3>' +
            '<button type="button" class="modal-x-btn" id="pdcp-p-x">✕</button>' +
          '</div>' +
          '<input type="text" id="pdcp-picker-search" class="input-control" style="width:100%;margin-bottom:12px;" placeholder="Tìm kiếm nhanh..." />' +
          '<div id="pdcp-picker-list" class="picker-list"></div>' +
          '<div class="modal-footer" style="margin-top:12px;">' +
            '<button type="button" id="pdcp-p-cancel" class="btn-secondary">Đóng</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('pdcp-p-x').addEventListener('click', closeOverlayModal);
    document.getElementById('pdcp-p-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('pdcp-picker-search').addEventListener('input', function (e) {
      q = e.target.value;
      renderList();
    });

    renderList();
  }

  function openConfirmOverlay(title, message, isDanger, onConfirmAsync) {
    const overlay = document.getElementById('picker-modal-root');
    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="' + (isDanger ? 'text-danger' : '') + '">' + Utils.escapeHTML(title) + '</h3>' +
          '</div>' +
          '<p class="modal-desc">' + Utils.escapeHTML(message) + '</p>' +
          '<div id="pdcp-cf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="pdcp-cf-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="pdcp-cf-ok" class="' + (isDanger ? 'btn-danger' : 'btn-primary') + '">Xác nhận</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('pdcp-cf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('pdcp-cf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('pdcp-cf-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xử lý...';

      try {
        const errMsg = await onConfirmAsync();
        if (errMsg) {
          alertEl.textContent = errMsg;
          alertEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Xác nhận';
        }
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Xác nhận';
      }
    });
  }

  return {
    render: render
  };
})();