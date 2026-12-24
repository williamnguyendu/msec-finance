const HoaDonModals = (function () {
  const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
  const STATUS_OPTIONS = ['Hoá đơn nháp', 'Đã phát hành', 'Đã huỷ'];
  const TYPE_OPTIONS = ['Hoá đơn gốc', 'Hoá đơn điều chỉnh', 'Hoá đơn thay thế'];

  const EXT_MIME_MAP = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    xml: 'application/xml',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  };

  let modalObjectUrl = null;

  function revokeModalObjectUrl() {
    if (modalObjectUrl) {
      URL.revokeObjectURL(modalObjectUrl);
      modalObjectUrl = null;
    }
  }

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

  function formatNumberWithDots(val) {
    const digits = String(val === null || val === undefined ? '' : val).replace(/[^\d]/g, '');
    if (!digits) return '';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function parseFormattedNumber(val) {
    const digits = String(val === null || val === undefined ? '' : val).replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function todayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function inferMimeType(file) {
    const raw = String((file && file.type) || '').trim().toLowerCase();
    if (raw && raw !== 'application/octet-stream') return raw;
    const match = String((file && file.name) || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    if (match && EXT_MIME_MAP[match[1]]) return EXT_MIME_MAP[match[1]];
    return raw || 'application/octet-stream';
  }

  function readFileAsBase64(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('Không thể đọc file đã chọn.')); };
      reader.readAsDataURL(file);
    });
  }

  function attachMoneyInputBehavior(inputEl) {
    if (!inputEl) return;
    inputEl.addEventListener('input', function () {
      const oldVal = inputEl.value;
      const selStart = inputEl.selectionStart || 0;
      const digitsBefore = oldVal.slice(0, selStart).replace(/[^\d]/g, '').length;

      const formatted = formatNumberWithDots(oldVal);
      inputEl.value = formatted;

      let newPos = 0;
      let count = 0;
      while (newPos < formatted.length && count < digitsBefore) {
        if (/\d/.test(formatted.charAt(newPos))) count++;
        newPos++;
      }
      inputEl.setSelectionRange(newPos, newPos);
    });
  }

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

  function renderPreviewIntoStage(stageEl, openTabEl, previewObj, labelText) {
    if (!stageEl) return;
    stageEl.innerHTML = '';

    if (!previewObj) {
      if (openTabEl) {
        openTabEl.classList.add('hidden');
        openTabEl.removeAttribute('href');
      }
      stageEl.innerHTML = '<div class="preview-empty">Chưa có tệp hoá đơn để xem trước.</div>';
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
    title.textContent = previewObj.fileName || 'File hoá đơn';
    const meta = document.createElement('span');
    meta.textContent = (previewObj.sizeText ? previewObj.sizeText + ' • ' : '') + 'Định dạng này không xem trước trực tiếp trước khi tải lên.';
    const note = document.createElement('span');
    note.className = 'muted-note';
    note.textContent = 'Sau khi lưu, file sẽ được tải lên Google Drive và có thể xem trực tiếp hoặc tải xuống.';
    box.appendChild(title);
    box.appendChild(meta);
    box.appendChild(note);
    stageEl.appendChild(box);
  }

  function getHoSoExpiryAlert(ngayHetHieuLuc) {
    const iso = Utils.ddmmyyyyToIso(ngayHetHieuLuc);
    if (!iso) return null;

    const parts = iso.split('-');
    const targetUtc = Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((targetUtc - todayUtc) / 86400000);

    if (diffDays < 0) return { label: 'Hết hạn ' + Math.abs(diffDays) + ' ngày', cls: 'badge-danger' };
    if (diffDays === 0) return { label: 'Hết hạn hôm nay', cls: 'badge-danger' };
    if (diffDays <= 30) return { label: 'Còn ' + diffDays + ' ngày', cls: 'badge-orange' };
    return null;
  }

  function buildHoSoOptions(hoSoList, kind) {
    const prefer = kind === 'banRa' ? 'Bán ra' : 'Mua vào';
    return (hoSoList || []).slice().sort(function (a, b) {
      const mA = a.MuaVaoBanRa === prefer ? 0 : 1;
      const mB = b.MuaVaoBanRa === prefer ? 0 : 1;
      if (mA !== mB) return mA - mB;
      return String(b.MaHoSoDuAn || '').localeCompare(String(a.MaHoSoDuAn || ''));
    }).map(function (h) {
      const title = h.MaHoSoDuAn + (h.MaSoHoSo ? ' (' + h.MaSoHoSo + ')' : '');
      const subParts = [
        h.MuaVaoBanRa,
        h.MaDuAn ? (h.MaDuAn + (h.TenDuAn ? ' - ' + h.TenDuAn : '')) : '',
        h.TenKhachHangDoiTac
      ].filter(Boolean);
      return {
        code: h.MaHoSoDuAn,
        display: title,
        sub: subParts.join(' • '),
        searchBlob: [h.MaHoSoDuAn, h.MaSoHoSo, h.MaDuAn, h.TenDuAn, h.TenKhachHangDoiTac, h.LoaiHoSoDuAn].join(' ')
      };
    });
  }

  function wireHoSoCombo(cfg) {
    const inputEl = document.getElementById(cfg.inputId);
    const clearBtn = document.getElementById(cfg.clearBtnId);
    const listBtn = document.getElementById(cfg.listBtnId);
    const dropdownEl = document.getElementById(cfg.dropdownId);

    let selectedCode = cfg.initialCode || '';

    function syncDisplay() {
      const opts = cfg.getOptions();
      const found = opts.find(function (o) { return o.code === selectedCode; });
      inputEl.value = found ? found.display : selectedCode;
      clearBtn.classList.toggle('hidden', !selectedCode);
    }

    function setSelected(code) {
      selectedCode = code || '';
      syncDisplay();
      dropdownEl.classList.add('hidden');
    }

    function renderSuggestions(query) {
      const opts = cfg.getOptions();
      const normQ = Utils.removeVietnameseTones(query);
      const matched = opts.filter(function (o) {
        if (!normQ) return true;
        return Utils.removeVietnameseTones(o.searchBlob).indexOf(normQ) !== -1;
      }).slice(0, 12);

      if (matched.length === 0) {
        dropdownEl.innerHTML = '<div class="combo-empty">Không có hồ sơ dự án nào phù hợp.</div>';
      } else {
        dropdownEl.innerHTML = matched.map(function (o) {
          return (
            '<button type="button" class="combo-option" data-combo-code="' + Utils.escapeHTML(o.code) + '">' +
              '<span class="combo-option-main">' + Utils.escapeHTML(o.display) + '</span>' +
              (o.sub ? '<span class="combo-option-sub">' + Utils.escapeHTML(o.sub) + '</span>' : '') +
            '</button>'
          );
        }).join('');

        dropdownEl.querySelectorAll('.combo-option').forEach(function (btn) {
          btn.addEventListener('mousedown', function (e) {
            e.preventDefault();
            setSelected(btn.getAttribute('data-combo-code'));
          });
        });
      }
      dropdownEl.classList.remove('hidden');
    }

    inputEl.addEventListener('focus', function () {
      renderSuggestions(inputEl.value);
    });

    inputEl.addEventListener('input', function () {
      const val = inputEl.value.trim();
      if (!val) {
        selectedCode = '';
        clearBtn.classList.add('hidden');
      } else {
        const exact = cfg.getOptions().find(function (o) {
          return o.code.toLowerCase() === val.toLowerCase();
        });
        selectedCode = exact ? exact.code : '';
        clearBtn.classList.remove('hidden');
      }
      renderSuggestions(val);
    });

    inputEl.addEventListener('blur', function () {
      window.setTimeout(function () {
        dropdownEl.classList.add('hidden');
        syncDisplay();
      }, 150);
    });

    clearBtn.addEventListener('click', function () {
      setSelected('');
    });

    listBtn.addEventListener('click', function () {
      openHoSoPickerModal(cfg.getOptions(), selectedCode, function (pickedCode) {
        setSelected(pickedCode);
      });
    });

    syncDisplay();

    return {
      getValue: function () { return selectedCode; }
    };
  }

  function openHoSoPickerModal(options, currentCode, onSelect) {
    const overlay = document.getElementById('picker-modal-root');
    let q = '';

    function renderList() {
      const listEl = document.getElementById('hd-pk-list');
      const normQ = Utils.removeVietnameseTones(q);
      const filtered = options.filter(function (o) {
        if (!normQ) return true;
        return Utils.removeVietnameseTones(o.searchBlob).indexOf(normQ) !== -1;
      });

      if (filtered.length === 0) {
        listEl.innerHTML = '<div class="table-state">Không tìm thấy hồ sơ dự án phù hợp.</div>';
        return;
      }

      listEl.innerHTML = filtered.map(function (o) {
        const isSel = o.code === currentCode;
        return (
          '<button type="button" class="picker-item ' + (isSel ? 'selected' : '') + '" data-pk-code="' + Utils.escapeHTML(o.code) + '">' +
            '<div class="picker-item-top">' + Utils.escapeHTML(o.display) + '</div>' +
            (o.sub ? '<div class="picker-item-sub">' + Utils.escapeHTML(o.sub) + '</div>' : '') +
          '</button>'
        );
      }).join('');

      listEl.querySelectorAll('[data-pk-code]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          onSelect(btn.getAttribute('data-pk-code'));
          closeOverlayModal();
        });
      });
    }

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>Chọn Hồ sơ dự án</h3>' +
            '<button type="button" class="modal-x-btn" id="hd-pk-x">✕</button>' +
          '</div>' +
          '<input type="text" id="hd-pk-search" class="input-control" style="width:100%;margin-bottom:12px;" placeholder="Tìm theo Mã HS, Số hồ sơ, Dự án, Khách hàng/Đối tác..." />' +
          '<div id="hd-pk-list" class="picker-list"></div>' +
          '<div class="modal-footer" style="margin-top:12px;">' +
            '<button type="button" id="hd-pk-cancel" class="btn-secondary">Đóng</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('hd-pk-x').addEventListener('click', closeOverlayModal);
    document.getElementById('hd-pk-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('hd-pk-search').addEventListener('input', function (e) {
      q = e.target.value;
      renderList();
    });

    renderList();
  }

  /**
   * POPUP CHI TIẾT HỒ SƠ DỰ ÁN (2 CỘT: THÔNG TIN + PREVIEW FILE SCAN / FILE MỀM)
   */
  function openHoSoDetailModal(hoSo) {
    if (!hoSo) return;
    const root = document.getElementById('dynamic-modal-root');

    let previewMode = hoSo.FileScanHoSoDuAn ? 'scan' : (hoSo.FileMemHoSoDuAn ? 'mem' : 'scan');
    const isSigned = hoSo.TrangThaiHoSoDuAn === 'Đã ký' || hoSo.TrangThaiHoSoDuAn === 'Hoàn thành ký';
    const statusBadgeCls = isSigned ? 'badge-success' : 'badge-warning';
    const mvbrBadgeCls = hoSo.MuaVaoBanRa === 'Bán ra' ? 'badge-info' : 'badge-orange';

    const exp = getHoSoExpiryAlert(hoSo.NgayHetHieuLuc);
    const expHtml = exp
      ? ' <span class="badge badge-expiry ' + exp.cls + '">' + Utils.escapeHTML(exp.label) + '</span>'
      : '';

    const projDisplay = hoSo.MaDuAn ? (hoSo.MaDuAn + (hoSo.TenDuAn ? ' - ' + hoSo.TenDuAn : '')) : '-';
    const khdtLabel = hoSo.TenKhachHangDoiTac
      ? (hoSo.MaKhachHangDoiTac ? hoSo.MaKhachHangDoiTac + ' - ' + hoSo.TenKhachHangDoiTac : hoSo.TenKhachHangDoiTac)
      : (hoSo.MaKhachHangDoiTac || '-');

    const safeScanUrl = Utils.sanitizeUrl(hoSo.FileScanHoSoDuAn);
    const safeMemUrl = Utils.sanitizeUrl(hoSo.FileMemHoSoDuAn);

    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-xl" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between" style="margin-bottom:12px;">' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
              '<h3 style="margin:0;">Chi tiết Hồ sơ dự án</h3>' +
              '<span class="tdtt-code-pill">' + Utils.escapeHTML(hoSo.MaHoSoDuAn) + '</span>' +
              (hoSo.MuaVaoBanRa ? '<span class="badge ' + mvbrBadgeCls + '">' + Utils.escapeHTML(hoSo.MuaVaoBanRa) + '</span>' : '') +
              '<span class="badge ' + statusBadgeCls + '">' + Utils.escapeHTML(hoSo.TrangThaiHoSoDuAn || 'Đang soạn thảo') + '</span>' +
            '</div>' +
            '<button type="button" class="modal-x-btn" id="hd-hs-x">✕</button>' +
          '</div>' +

          '<div class="pdcp-split-layout">' +
            '<div class="pdcp-left-pane">' +
              '<div class="hsda-detail-info-card" style="border:none;padding:4px 0;">' +
                '<div class="hsda-info-grid">' +
                  '<div class="hsda-info-item">' +
                    '<span class="hsda-info-label">Mã hồ sơ dự án</span>' +
                    '<span class="hsda-info-value code-text" style="font-weight:700;">' + Utils.escapeHTML(hoSo.MaHoSoDuAn) + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item">' +
                    '<span class="hsda-info-label">Mã số hồ sơ</span>' +
                    '<span class="hsda-info-value" style="font-weight:700;color:var(--primary-700);">' + Utils.escapeHTML(hoSo.MaSoHoSo || '-') + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item full">' +
                    '<span class="hsda-info-label">Dự án</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(projDisplay) + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item">' +
                    '<span class="hsda-info-label">Loại hồ sơ</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(hoSo.LoaiHoSoDuAn || '-') + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item">' +
                    '<span class="hsda-info-label">Khách hàng / Đối tác</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(khdtLabel) + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item">' +
                    '<span class="hsda-info-label">Ngày ký</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(hoSo.NgayKy || '-') + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item">' +
                    '<span class="hsda-info-label">Ngày hết hiệu lực</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(hoSo.NgayHetHieuLuc || '-') + expHtml + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item full">' +
                    '<span class="hsda-info-label">Mô tả hồ sơ</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(hoSo.MoTaHoSoDuAn || '-') + '</span>' +
                  '</div>' +
                  '<div class="hsda-info-item full">' +
                    '<span class="hsda-info-label">Ghi chú</span>' +
                    '<span class="hsda-info-value">' + Utils.escapeHTML(hoSo.GhiChu || '-') + '</span>' +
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
                      ? '<a class="hsda-info-link" href="' + safeMemUrl + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">Mở file mềm ↗</a>'
                      : '<span class="muted-note">Chưa gắn link</span>') +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="pdcp-right-pane">' +
              '<div class="preview-header">' +
                '<div class="hsda-preview-tabs">' +
                  '<button type="button" class="hsda-preview-tab ' + (previewMode === 'scan' ? 'active' : '') + '" data-hd-hs-pv="scan">File scan</button>' +
                  '<button type="button" class="hsda-preview-tab ' + (previewMode === 'mem' ? 'active' : '') + '" data-hd-hs-pv="mem">File mềm</button>' +
                '</div>' +
                '<a id="hd-hs-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
              '</div>' +
              '<div id="hd-hs-preview-stage" class="preview-body"></div>' +
            '</div>' +
          '</div>' +

          '<div class="modal-footer" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;">' +
            '<button type="button" id="hd-hs-close" class="btn-primary">Đóng</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    function paintPreview() {
      const stageEl = document.getElementById('hd-hs-preview-stage');
      const openTabEl = document.getElementById('hd-hs-open-tab');
      const url = previewMode === 'scan' ? hoSo.FileScanHoSoDuAn : hoSo.FileMemHoSoDuAn;
      renderPreviewIntoStage(stageEl, openTabEl, buildUrlPreviewInfo(url), hoSo.MaSoHoSo || hoSo.MaHoSoDuAn);
    }

    root.querySelectorAll('[data-hd-hs-pv]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        previewMode = btn.getAttribute('data-hd-hs-pv');
        root.querySelectorAll('[data-hd-hs-pv]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        paintPreview();
      });
    });

    document.getElementById('hd-hs-x').addEventListener('click', closeMainModal);
    document.getElementById('hd-hs-close').addEventListener('click', closeMainModal);

    paintPreview();
  }

  /**
   * POPUP XÁC NHẬN XOÁ HOÁ ĐƠN
   */
  function confirmDeleteInvoice(cfg) {
    const rec = cfg.record;
    const isBanRa = cfg.kind === 'banRa';
    const label = isBanRa ? 'Hoá đơn bán ra' : 'Hoá đơn mua vào';
    const fileWarning = rec.FileHoaDon
      ? ' File hoá đơn đính kèm trên Google Drive cũng sẽ bị xoá vào thùng rác để tiết kiệm dung lượng.'
      : '';

    const overlay = document.getElementById('picker-modal-root');
    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="text-danger">Xác nhận xoá ' + Utils.escapeHTML(label) + '</h3>' +
          '</div>' +
          '<p class="modal-desc">' +
            Utils.escapeHTML('Bạn có chắc chắn muốn xoá hoá đơn "' + rec.MaSoHoaDon + ' (' + rec.MaHoaDon + ')" không?' + fileWarning) +
          '</p>' +
          '<div id="hd-cf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="hd-cf-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="hd-cf-ok" class="btn-danger">Xác nhận xoá</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('hd-cf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('hd-cf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('hd-cf-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xoá...';

      try {
        const res = await ApiClient.request('hoaDon.delete', {
          kind: cfg.kind,
          MaHoaDon: rec.MaHoaDon
        });
        if (!res.ok) {
          alertEl.textContent = res.message || 'Không thể xoá hoá đơn.';
          alertEl.classList.remove('hidden');
          btn.disabled = false;
          btn.textContent = 'Xác nhận xoá';
          return;
        }
        closeMainModal();
        Utils.showToast(res.message, 'success');
        if (typeof cfg.onDeleted === 'function') cfg.onDeleted();
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Xác nhận xoá';
      }
    });
  }

  /**
   * POPUP THÊM MỚI / CHỈNH SỬA HOÁ ĐƠN (LAYOUT 2 PHẦN: FORM TRÁI + UPLOAD & PREVIEW PHẢI)
   */
  function openInvoiceFormModal(cfg) {
    const isBanRa = cfg.kind === 'banRa';
    const isEdit = !!cfg.record;
    const rec = cfg.record || {};

    const title = isEdit
      ? (isBanRa ? 'Chỉnh sửa Hoá đơn bán ra' : 'Chỉnh sửa Hoá đơn mua vào')
      : (isBanRa ? 'Thêm mới Hoá đơn bán ra' : 'Thêm mới Hoá đơn mua vào');

    const maLabel = isBanRa ? 'Mã hoá đơn bán ra' : 'Mã hoá đơn mua vào';
    const maVal = isEdit ? rec.MaHoaDon : (isBanRa ? 'Tự động sinh (HDBR...)' : 'Tự động sinh (HDMV...)');
    const maSoVal = isEdit ? (rec.MaSoHoaDon || '') : '';
    const ngayIso = isEdit ? Utils.ddmmyyyyToIso(rec.NgayXuatHoaDon) : todayIso();
    const truocThueStr = isEdit ? formatNumberWithDots(rec.GiaTriTruocThue) : '';
    const sauThueStr = isEdit ? formatNumberWithDots(rec.TongGiaTriHoaDonSauThue) : '';
    let selectedStatus = isEdit && STATUS_OPTIONS.indexOf(rec.TrangThaiHoaDon) !== -1 ? rec.TrangThaiHoaDon : 'Hoá đơn nháp';
    let selectedType = isEdit && TYPE_OPTIONS.indexOf(rec.LoaiHoaDon) !== -1 ? rec.LoaiHoaDon : 'Hoá đơn gốc';

    const existingFileUrl = isEdit ? (rec.FileHoaDon || '') : '';
    let pendingFile = null;
    let removeExistingFile = false;

    const root = document.getElementById('dynamic-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-xl" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between" style="margin-bottom:12px;">' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
              '<h3 style="margin:0;">' + Utils.escapeHTML(title) + '</h3>' +
              '<span class="badge ' + (isBanRa ? 'badge-info' : 'badge-orange') + '">' + (isBanRa ? 'Bán ra' : 'Mua vào') + '</span>' +
            '</div>' +
            '<button type="button" class="modal-x-btn" id="hd-m-x">✕</button>' +
          '</div>' +

          '<div id="hd-m-alert" class="alert alert-error hidden"></div>' +

          '<input type="file" id="hd-f-file" class="hidden" accept=".pdf,image/*,.xml,.doc,.docx,.xls,.xlsx" />' +

          '<div class="pdcp-split-layout">' +
            '<!-- CỘT TRÁI: NHẬP THÔNG TIN -->' +
            '<form id="hd-form" class="pdcp-left-pane">' +
              '<div class="form-row-2">' +
                '<div class="form-group">' +
                  '<label>' + Utils.escapeHTML(maLabel) + '</label>' +
                  '<input type="text" value="' + Utils.escapeHTML(maVal) + '" disabled class="input-disabled" />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="hd-f-ngay">Ngày xuất hoá đơn <span class="req">*</span></label>' +
                  '<input type="date" id="hd-f-ngay" value="' + Utils.escapeHTML(ngayIso) + '" required />' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label for="hd-f-maso">Mã số hoá đơn <span class="req">*</span></label>' +
                '<input type="text" id="hd-f-maso" value="' + Utils.escapeHTML(maSoVal) + '" placeholder="Ví dụ: 0000123 hoặc 1C26TAA-0000123" required />' +
              '</div>' +

              '<!-- CỤM THÔNG TIN GIÁ TRỊ HOÁ ĐƠN -->' +
              '<div class="hd-value-cluster">' +
                '<div class="cluster-title">Giá trị hoá đơn</div>' +
                '<div class="form-row-2">' +
                  '<div class="form-group" style="margin-bottom:0;">' +
                    '<label for="hd-f-truocthue">Giá trị trước thuế</label>' +
                    '<div class="money-input-wrap">' +
                      '<input type="text" inputmode="numeric" id="hd-f-truocthue" class="money-input-lg hd-money-input-md" value="' + Utils.escapeHTML(truocThueStr) + '" placeholder="0" />' +
                      '<span class="money-suffix">VNĐ</span>' +
                    '</div>' +
                  '</div>' +
                  '<div class="form-group" style="margin-bottom:0;">' +
                    '<label for="hd-f-sauthue">Tổng giá trị hoá đơn sau thuế</label>' +
                    '<div class="money-input-wrap">' +
                      '<input type="text" inputmode="numeric" id="hd-f-sauthue" class="money-input-lg hd-money-input-md" value="' + Utils.escapeHTML(sauThueStr) + '" placeholder="0" />' +
                      '<span class="money-suffix">VNĐ</span>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label>Trạng thái hoá đơn <span class="req">*</span></label>' +
                '<div class="choice-group" id="hd-status-group">' +
                  STATUS_OPTIONS.map(function (st) {
                    return '<button type="button" class="choice-btn ' + (st === selectedStatus ? 'active' : '') + '" data-st="' + Utils.escapeHTML(st) + '">' + Utils.escapeHTML(st) + '</button>';
                  }).join('') +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label>Loại hoá đơn <span class="req">*</span></label>' +
                '<div class="choice-group" id="hd-type-group">' +
                  TYPE_OPTIONS.map(function (tp) {
                    return '<button type="button" class="choice-btn ' + (tp === selectedType ? 'active' : '') + '" data-tp="' + Utils.escapeHTML(tp) + '">' + Utils.escapeHTML(tp) + '</button>';
                  }).join('') +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label for="hd-hs-input">Hồ sơ dự án liên quan</label>' +
                '<div class="combo-wrap">' +
                  '<div class="combo-row">' +
                    '<div class="combo-input-box">' +
                      '<input type="text" id="hd-hs-input" placeholder="Gõ để tìm mã/số hồ sơ hoặc bấm Danh sách..." autocomplete="off" />' +
                      '<button type="button" id="hd-hs-clear" class="combo-clear-btn hidden" title="Xoá chọn">✕</button>' +
                    '</div>' +
                    '<button type="button" id="hd-hs-list" class="btn-secondary">Danh sách</button>' +
                  '</div>' +
                  '<div id="hd-hs-drop" class="combo-dropdown hidden"></div>' +
                '</div>' +
              '</div>' +

              '<div class="form-group" style="margin-bottom:4px;">' +
                '<label>File hoá đơn <span class="muted-note">(Tối đa 10 MB; thay thế/xoá sẽ xoá file cũ trên Drive)</span></label>' +
                '<div class="hsda-upload-box">' +
                  '<div class="hsda-upload-actions">' +
                    '<button type="button" id="hd-btn-pick-left" class="hsda-upload-btn">Tải lên File hoá đơn</button>' +
                    '<button type="button" id="hd-btn-clear-left" class="btn-sm-danger hidden">Xoá file</button>' +
                  '</div>' +
                  '<div id="hd-file-meta-left" class="hsda-file-name"></div>' +
                '</div>' +
              '</div>' +
            '</form>' +

            '<!-- CỘT PHẢI: UPLOAD & PREVIEW FILE HOÁ ĐƠN -->' +
            '<div class="pdcp-right-pane">' +
              '<div class="preview-header">' +
                '<div class="preview-title-wrap">' +
                  '<span class="preview-badge">FILE HOÁ ĐƠN</span>' +
                  '<strong id="hd-preview-title">Xem trước trực tiếp</strong>' +
                '</div>' +
                '<a id="hd-m-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
              '</div>' +

              '<div class="hsda-scan-toolbar">' +
                '<span id="hd-file-meta-right" class="hsda-scan-toolbar-info"></span>' +
                '<div class="hsda-scan-toolbar-btns">' +
                  '<button type="button" id="hd-btn-pick-right" class="btn-sm-primary">Tải lên File hoá đơn</button>' +
                  '<button type="button" id="hd-btn-clear-right" class="btn-sm-danger hidden">Xoá file</button>' +
                '</div>' +
              '</div>' +

              '<div id="hd-m-preview-stage" class="preview-body"></div>' +
            '</div>' +
          '</div>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;flex-wrap:wrap;">' +
            (isEdit
              ? '<button type="button" id="hd-m-delete" class="btn-outline-danger">Xoá hoá đơn</button>'
              : '<span></span>') +
            '<div class="modal-actions">' +
              '<button type="button" id="hd-m-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="hd-m-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Tạo hoá đơn') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('hd-m-alert');
    const fileInput = document.getElementById('hd-f-file');
    const truocThueInput = document.getElementById('hd-f-truocthue');
    const sauThueInput = document.getElementById('hd-f-sauthue');
    const pickLeft = document.getElementById('hd-btn-pick-left');
    const clearLeft = document.getElementById('hd-btn-clear-left');
    const metaLeft = document.getElementById('hd-file-meta-left');
    const pickRight = document.getElementById('hd-btn-pick-right');
    const clearRight = document.getElementById('hd-btn-clear-right');
    const metaRight = document.getElementById('hd-file-meta-right');
    const stageEl = document.getElementById('hd-m-preview-stage');
    const openTabEl = document.getElementById('hd-m-open-tab');
    const previewTitleEl = document.getElementById('hd-preview-title');

    attachMoneyInputBehavior(truocThueInput);
    attachMoneyInputBehavior(sauThueInput);

    function showAlert(msg) {
      if (!msg) { alertEl.classList.add('hidden'); return; }
      alertEl.textContent = msg;
      alertEl.classList.remove('hidden');
    }

    function openFileDialog() {
      fileInput.value = '';
      fileInput.click();
    }

    function handleSelectedFile(file) {
      showAlert('');
      if (!file) return;
      if (file.size > MAX_FILE_BYTES) {
        fileInput.value = '';
        showAlert('Dung lượng file "' + file.name + '" (' + formatBytes(file.size) + ') vượt quá giới hạn 10 MB.');
        return;
      }

      revokeModalObjectUrl();
      pendingFile = file;
      removeExistingFile = false;
      modalObjectUrl = URL.createObjectURL(file);
      updateFileStatusAndPreview();
    }

    function handleClearOrUndoFile() {
      revokeModalObjectUrl();
      fileInput.value = '';
      if (pendingFile) {
        pendingFile = null;
      } else if (existingFileUrl && !removeExistingFile) {
        removeExistingFile = true;
      } else if (existingFileUrl && removeExistingFile) {
        removeExistingFile = false;
      }
      updateFileStatusAndPreview();
    }

    function renderDropzone() {
      openTabEl.classList.add('hidden');
      openTabEl.removeAttribute('href');

      const subtitle = removeExistingFile && existingFileUrl
        ? 'File hoá đơn cũ đang chờ xoá khỏi Google Drive khi lưu. Bạn có thể tải file thay thế hoặc bấm Hoàn tác.'
        : 'Hỗ trợ PDF, JPG, PNG, XML, Word, Excel (tối đa 10 MB). Xem trước trực tiếp ngay tại đây.';

      stageEl.innerHTML =
        '<div id="hd-dropzone" class="hsda-dropzone">' +
          '<div class="hsda-dropzone-icon">↑</div>' +
          '<h4>' + (removeExistingFile && existingFileUrl ? 'Đã đánh dấu xoá File hoá đơn cũ' : 'Tải lên File hoá đơn') + '</h4>' +
          '<p>' + Utils.escapeHTML(subtitle) + '</p>' +
          '<button type="button" id="hd-dz-pick" class="btn-primary" style="height:38px;margin-top:4px;">Chọn file từ máy</button>' +
        '</div>';

      const dz = document.getElementById('hd-dropzone');
      const dzBtn = document.getElementById('hd-dz-pick');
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

    function updateFileStatusAndPreview() {
      let pickText = 'Tải lên File hoá đơn';
      let clearText = 'Xoá file';
      let clearClass = 'btn-sm-danger hidden';
      let statusMsg = 'Chưa có file hoá đơn (PDF, Ảnh, XML, Word, Excel - tối đa 10 MB).';
      let isWarn = false;

      if (pendingFile) {
        pickText = 'Chọn file khác';
        clearText = 'Huỷ file mới';
        clearClass = 'btn-sm-danger';
        statusMsg = 'File mới: ' + pendingFile.name + ' (' + formatBytes(pendingFile.size) + ')' +
          (existingFileUrl ? ' — sẽ thay thế & xoá file cũ khi lưu' : '');
        previewTitleEl.textContent = pendingFile.name;
      } else if (existingFileUrl && !removeExistingFile) {
        pickText = 'Thay file hoá đơn';
        clearText = 'Xoá file';
        clearClass = 'btn-sm-danger';
        statusMsg = 'Đã có file hoá đơn lưu trên Google Drive.';
        previewTitleEl.textContent = 'File hoá đơn hiện tại';
      } else if (removeExistingFile && existingFileUrl) {
        pickText = 'Tải file mới';
        clearText = 'Hoàn tác';
        clearClass = 'btn-sm-outline';
        statusMsg = 'File hoá đơn cũ sẽ bị xoá khỏi Google Drive khi bấm Lưu thay đổi.';
        previewTitleEl.textContent = 'Chờ xoá file cũ';
        isWarn = true;
      } else {
        previewTitleEl.textContent = 'Chưa chọn tệp';
      }

      pickLeft.textContent = pickText;
      pickRight.textContent = pickText;
      clearLeft.textContent = clearText;
      clearLeft.className = clearClass;
      clearRight.textContent = clearText;
      clearRight.className = clearClass;

      metaLeft.textContent = statusMsg;
      metaLeft.className = 'hsda-file-name' + (isWarn ? ' is-warning' : '');
      metaRight.textContent = statusMsg;
      metaRight.title = statusMsg;
      metaRight.className = 'hsda-scan-toolbar-info' + (isWarn ? ' is-warning' : '');

      if (pendingFile) {
        const mime = inferMimeType(pendingFile);
        const lower = (pendingFile.name || '').toLowerCase();
        if (mime.indexOf('image/') === 0) {
          renderPreviewIntoStage(stageEl, openTabEl, { type: 'image', embedUrl: modalObjectUrl, openUrl: '' }, pendingFile.name);
        } else if (mime === 'application/pdf' || /\.pdf$/i.test(lower)) {
          renderPreviewIntoStage(stageEl, openTabEl, { type: 'iframe', embedUrl: modalObjectUrl, openUrl: '' }, pendingFile.name);
        } else {
          renderPreviewIntoStage(stageEl, openTabEl, {
            type: 'fallback',
            fileName: pendingFile.name,
            sizeText: formatBytes(pendingFile.size)
          }, pendingFile.name);
        }
        return;
      }

      if (existingFileUrl && !removeExistingFile) {
        renderPreviewIntoStage(stageEl, openTabEl, buildUrlPreviewInfo(existingFileUrl), 'File hoá đơn');
        return;
      }

      renderDropzone();
    }

    pickLeft.addEventListener('click', openFileDialog);
    pickRight.addEventListener('click', openFileDialog);
    clearLeft.addEventListener('click', handleClearOrUndoFile);
    clearRight.addEventListener('click', handleClearOrUndoFile);

    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      if (file) handleSelectedFile(file);
    });

    root.querySelectorAll('#hd-status-group .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedStatus = btn.getAttribute('data-st');
        root.querySelectorAll('#hd-status-group .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    root.querySelectorAll('#hd-type-group .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedType = btn.getAttribute('data-tp');
        root.querySelectorAll('#hd-type-group .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    const hoSoCombo = wireHoSoCombo({
      inputId: 'hd-hs-input',
      clearBtnId: 'hd-hs-clear',
      listBtnId: 'hd-hs-list',
      dropdownId: 'hd-hs-drop',
      initialCode: isEdit ? (rec.MaHoSoDuAn || '') : '',
      getOptions: function () { return buildHoSoOptions(cfg.hoSoList, cfg.kind); }
    });

    document.getElementById('hd-m-x').addEventListener('click', closeMainModal);
    document.getElementById('hd-m-cancel').addEventListener('click', closeMainModal);

    if (isEdit) {
      document.getElementById('hd-m-delete').addEventListener('click', function () {
        confirmDeleteInvoice({
          kind: cfg.kind,
          record: rec,
          onDeleted: cfg.onDeleted
        });
      });
    }

    document.getElementById('hd-m-save').addEventListener('click', async function () {
      showAlert('');

      const maSoHoaDon = document.getElementById('hd-f-maso').value.trim();
      const ngayVal = document.getElementById('hd-f-ngay').value;
      const truocThue = parseFormattedNumber(truocThueInput.value);
      const sauThue = parseFormattedNumber(sauThueInput.value);

      if (!maSoHoaDon) {
        showAlert('Vui lòng nhập Mã số hoá đơn.');
        return;
      }
      if (!ngayVal) {
        showAlert('Vui lòng chọn Ngày xuất hoá đơn.');
        return;
      }

      const btn = this;
      btn.disabled = true;
      btn.textContent = pendingFile ? 'Đang tải file & lưu...' : 'Đang lưu...';

      try {
        let filePayload = null;
        if (pendingFile) {
          const dataUrl = await readFileAsBase64(pendingFile);
          filePayload = {
            name: pendingFile.name,
            mimeType: inferMimeType(pendingFile),
            base64: dataUrl
          };
        }

        const action = isEdit ? 'hoaDon.update' : 'hoaDon.create';
        const payload = {
          kind: cfg.kind,
          MaSoHoaDon: maSoHoaDon,
          NgayXuatHoaDon: Utils.isoToDdmmyyyy(ngayVal),
          GiaTriTruocThue: truocThue,
          TongGiaTriHoaDonSauThue: sauThue,
          TrangThaiHoaDon: selectedStatus,
          LoaiHoaDon: selectedType,
          MaHoSoDuAn: hoSoCombo.getValue(),
          invoiceFile: filePayload
        };

        if (isEdit) {
          payload.MaHoaDon = rec.MaHoaDon;
          payload.removeInvoiceFile = removeExistingFile;
        }

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          showAlert(res.message || 'Lưu hoá đơn thất bại.');
          return;
        }

        closeMainModal();
        Utils.showToast(res.message, 'success');
        if (typeof cfg.onSaved === 'function') {
          cfg.onSaved(isEdit ? rec.MaHoaDon : (res.data && res.data.MaHoaDon));
        }
      } catch (err) {
        showAlert('Lỗi kết nối: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Lưu thay đổi' : 'Tạo hoá đơn';
      }
    });

    updateFileStatusAndPreview();
  }

  return {
    openInvoiceFormModal: openInvoiceFormModal,
    confirmDeleteInvoice: confirmDeleteInvoice,
    openHoSoDetailModal: openHoSoDetailModal,
    buildUrlPreviewInfo: buildUrlPreviewInfo,
    renderPreviewIntoStage: renderPreviewIntoStage
  };
})();