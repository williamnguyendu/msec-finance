const TienDoThanhToanModals = (function () {
  function formatNumberWithDots(val) {
    const digits = String(val === null || val === undefined ? '' : val).replace(/[^\d]/g, '');
    if (!digits) return '';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function parseFormattedNumber(val) {
    const digits = String(val === null || val === undefined ? '' : val).replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  function todayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function formatMoneyShort(num) {
    return (Number(num) || 0).toLocaleString('vi-VN') + ' ₫';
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
    const prefer = kind === 'revenue' ? 'Bán ra' : 'Mua vào';
    return (hoSoList || []).slice().sort(function (a, b) {
      const mA = a.MuaVaoBanRa === prefer ? 0 : 1;
      const mB = b.MuaVaoBanRa === prefer ? 0 : 1;
      if (mA !== mB) return mA - mB;
      return String(a.MaHoSoDuAn).localeCompare(String(b.MaHoSoDuAn));
    }).map(function (h) {
      const title = h.MaHoSoDuAn + (h.MaSoHoSo ? ' (' + h.MaSoHoSo + ')' : '');
      const subParts = [h.MuaVaoBanRa, h.LoaiHoSoDuAn, h.TenKhachHangDoiTac].filter(Boolean);
      return {
        code: h.MaHoSoDuAn,
        display: title,
        sub: subParts.join(' • '),
        searchBlob: [h.MaHoSoDuAn, h.MaSoHoSo, h.LoaiHoSoDuAn, h.MoTaHoSoDuAn, h.TenKhachHangDoiTac].join(' ')
      };
    });
  }

  function buildInvoiceOptions(list, pkCol, selectedHoSoCode) {
    return (list || []).slice().sort(function (a, b) {
      if (selectedHoSoCode) {
        const mA = a.MaHoSoDuAn === selectedHoSoCode ? 0 : 1;
        const mB = b.MaHoSoDuAn === selectedHoSoCode ? 0 : 1;
        if (mA !== mB) return mA - mB;
      }
      return String(b[pkCol] || '').localeCompare(String(a[pkCol] || ''));
    }).map(function (inv) {
      const code = inv[pkCol];
      const title = code + (inv.MaSoHoaDon ? ' (' + inv.MaSoHoaDon + ')' : '');
      const subParts = [
        inv.NgayXuatHoaDon ? ('Ngày: ' + inv.NgayXuatHoaDon) : '',
        inv.TongGiaTriHoaDonSauThue ? formatMoneyShort(inv.TongGiaTriHoaDonSauThue) : '',
        inv.MaHoSoDuAn ? ('HS: ' + inv.MaHoSoDuAn) : '',
        inv.TrangThaiHoaDon || ''
      ].filter(Boolean);
      return {
        code: code,
        display: title,
        sub: subParts.join(' • '),
        searchBlob: [code, inv.MaSoHoaDon, inv.MaHoSoDuAn, inv.NgayXuatHoaDon, inv.TrangThaiHoaDon].join(' ')
      };
    });
  }

  function wireSearchSuggestionCombo(cfg) {
    const inputEl = document.getElementById(cfg.inputId);
    const clearBtn = document.getElementById(cfg.clearBtnId);
    const listBtn = document.getElementById(cfg.listBtnId);
    const dropdownEl = document.getElementById(cfg.dropdownId);

    let selectedCode = cfg.initialCode || '';

    function syncDisplayFromCode() {
      const options = cfg.getOptions();
      const found = options.find(function (o) { return o.code === selectedCode; });
      inputEl.value = found ? found.display : selectedCode;
      clearBtn.classList.toggle('hidden', !selectedCode);
    }

    function setSelected(code) {
      selectedCode = code || '';
      syncDisplayFromCode();
      dropdownEl.classList.add('hidden');
      if (typeof cfg.onChange === 'function') cfg.onChange(selectedCode);
    }

    function renderSuggestions(query) {
      const options = cfg.getOptions();
      const normQ = Utils.removeVietnameseTones(query);
      const matched = options.filter(function (o) {
        if (!normQ) return true;
        return Utils.removeVietnameseTones(o.searchBlob).indexOf(normQ) !== -1;
      }).slice(0, 12);

      if (matched.length === 0) {
        dropdownEl.innerHTML = '<div class="combo-empty">Không có gợi ý phù hợp.</div>';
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
        if (typeof cfg.onChange === 'function') cfg.onChange('');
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
        syncDisplayFromCode();
      }, 150);
    });

    clearBtn.addEventListener('click', function () {
      setSelected('');
    });

    listBtn.addEventListener('click', function () {
      openPickerModal(cfg.pickerTitle, cfg.getOptions(), selectedCode, function (pickedCode) {
        setSelected(pickedCode);
      });
    });

    syncDisplayFromCode();

    return {
      getValue: function () { return selectedCode; }
    };
  }

  function openPickerModal(title, options, currentCode, onSelect) {
    const overlay = document.getElementById('picker-modal-root');
    let q = '';

    function renderList() {
      const listEl = document.getElementById('tdtt-pk-list');
      const normQ = Utils.removeVietnameseTones(q);
      const filtered = options.filter(function (o) {
        if (!normQ) return true;
        return Utils.removeVietnameseTones(o.searchBlob).indexOf(normQ) !== -1;
      });

      if (filtered.length === 0) {
        listEl.innerHTML = '<div class="table-state">Không có mục nào phù hợp.</div>';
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
          const code = btn.getAttribute('data-pk-code');
          onSelect(code);
          closeOverlayModal();
        });
      });
    }

    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + Utils.escapeHTML(title) + '</h3>' +
            '<button type="button" class="modal-x-btn" id="tdtt-pk-x">✕</button>' +
          '</div>' +
          '<input type="text" id="tdtt-pk-search" class="input-control" style="width:100%;margin-bottom:12px;" placeholder="Nhập mã hoặc từ khoá để tìm..." />' +
          '<div id="tdtt-pk-list" class="picker-list"></div>' +
          '<div class="modal-footer" style="margin-top:12px;">' +
            '<button type="button" id="tdtt-pk-cancel" class="btn-secondary">Đóng</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('tdtt-pk-x').addEventListener('click', closeOverlayModal);
    document.getElementById('tdtt-pk-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('tdtt-pk-search').addEventListener('input', function (e) {
      q = e.target.value;
      renderList();
    });

    renderList();
  }

  function openConfirmDelete(title, message, onConfirmAsync) {
    const overlay = document.getElementById('picker-modal-root');
    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="text-danger">' + Utils.escapeHTML(title) + '</h3>' +
          '</div>' +
          '<p class="modal-desc">' + Utils.escapeHTML(message) + '</p>' +
          '<div id="tdtt-cf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="tdtt-cf-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="tdtt-cf-ok" class="btn-danger">Xác nhận xoá</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('tdtt-cf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('tdtt-cf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('tdtt-cf-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xoá...';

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

  /**
   * POPUP CHI TIẾT HỒ SƠ DỰ ÁN (2 CỘT: THÔNG TIN + PREVIEW FILE SCAN / FILE MỀM)
   */
  function openHoSoDetailModal(hoSo, project) {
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

    const khdtLabel = hoSo.TenKhachHangDoiTac
      ? (hoSo.MaKhachHangDoiTac ? hoSo.MaKhachHangDoiTac + ' - ' + hoSo.TenKhachHangDoiTac : hoSo.TenKhachHangDoiTac)
      : (hoSo.MaKhachHangDoiTac || '-');

    const safeScanUrl = Utils.sanitizeUrl(hoSo.FileScanHoSoDuAn);
    const safeMemUrl = Utils.sanitizeUrl(hoSo.FileMemHoSoDuAn);
    const projDisplay = project ? (project.MaDuAn + ' - ' + project.TenDuAn) : (hoSo.MaDuAn || '-');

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
            '<button type="button" class="modal-x-btn" id="tdtt-hs-x">✕</button>' +
          '</div>' +

          '<div class="pdcp-split-layout">' +
            '<!-- CỘT TRÁI: THÔNG TIN CHI TIẾT -->' +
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

            '<!-- CỘT PHẢI: PREVIEW FILE SCAN & FILE MỀM -->' +
            '<div class="pdcp-right-pane">' +
              '<div class="preview-header">' +
                '<div class="hsda-preview-tabs">' +
                  '<button type="button" class="hsda-preview-tab ' + (previewMode === 'scan' ? 'active' : '') + '" data-hs-pv="scan">File scan</button>' +
                  '<button type="button" class="hsda-preview-tab ' + (previewMode === 'mem' ? 'active' : '') + '" data-hs-pv="mem">File mềm</button>' +
                '</div>' +
                '<a id="tdtt-hs-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
              '</div>' +
              '<div id="tdtt-hs-preview-stage" class="preview-body"></div>' +
            '</div>' +
          '</div>' +

          '<div class="modal-footer" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;">' +
            '<button type="button" id="tdtt-hs-close" class="btn-primary">Đóng</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    function paintPreview() {
      const stageEl = document.getElementById('tdtt-hs-preview-stage');
      const openTabEl = document.getElementById('tdtt-hs-open-tab');
      if (!stageEl || !openTabEl) return;

      const url = previewMode === 'scan' ? hoSo.FileScanHoSoDuAn : hoSo.FileMemHoSoDuAn;
      const pv = buildUrlPreviewInfo(url);

      stageEl.innerHTML = '';
      if (!pv) {
        openTabEl.classList.add('hidden');
        openTabEl.removeAttribute('href');
        stageEl.innerHTML = '<div class="preview-empty">Hồ sơ chưa có ' + (previewMode === 'scan' ? 'File scan' : 'link File mềm') + ' để xem trước.</div>';
        return;
      }

      openTabEl.href = pv.openUrl;
      openTabEl.classList.remove('hidden');

      if (pv.type === 'image') {
        const wrap = document.createElement('div');
        wrap.className = 'preview-img-wrap';
        const img = document.createElement('img');
        img.className = 'preview-img';
        img.src = pv.embedUrl;
        img.alt = hoSo.MaSoHoSo || hoSo.MaHoSoDuAn;
        wrap.appendChild(img);
        stageEl.appendChild(wrap);
      } else {
        const iframe = document.createElement('iframe');
        iframe.className = 'preview-iframe';
        iframe.src = pv.embedUrl;
        iframe.title = hoSo.MaSoHoSo || hoSo.MaHoSoDuAn;
        iframe.setAttribute('loading', 'lazy');
        iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
        stageEl.appendChild(iframe);
      }
    }

    root.querySelectorAll('[data-hs-pv]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        previewMode = btn.getAttribute('data-hs-pv');
        root.querySelectorAll('[data-hs-pv]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        paintPreview();
      });
    });

    document.getElementById('tdtt-hs-x').addEventListener('click', closeMainModal);
    document.getElementById('tdtt-hs-close').addEventListener('click', closeMainModal);

    paintPreview();
  }

  /**
   * MODAL THÊM / SỬA ĐĂNG KÝ (DoanhThuDuAn_DangKy | ChiPhiDuAn_DangKy)
   */
  function openDangKyModal(cfg) {
    const isRev = cfg.kind === 'revenue';
    const isEdit = !!cfg.record;
    const rec = cfg.record || {};
    const project = cfg.project;

    const pkCol = isRev ? 'MaDoanhThu' : 'MaChiPhi';
    const amtCol = isRev ? 'DoanhThuDangKy' : 'ChiPhiDangKy';
    const title = isEdit
      ? (isRev ? 'Chỉnh sửa Doanh thu đăng ký' : 'Chỉnh sửa Chi phí đăng ký')
      : (isRev ? 'Thêm mới Doanh thu đăng ký' : 'Thêm mới Chi phí đăng ký');

    const maVal = isEdit ? rec[pkCol] : (isRev ? 'Tự động sinh (DT...)' : 'Tự động sinh (CP...)');
    const amountStr = isEdit ? formatNumberWithDots(rec[amtCol]) : '';
    const dateIso = isEdit ? Utils.ddmmyyyyToIso(rec.NgayDangKy) : todayIso();
    const ghiChuVal = isEdit ? (rec.GhiChu || '') : '';

    const root = document.getElementById('dynamic-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + Utils.escapeHTML(title) + '</h3>' +
            '<button type="button" class="modal-x-btn" id="tdtt-dk-x">✕</button>' +
          '</div>' +

          '<div id="tdtt-dk-alert" class="alert alert-error hidden"></div>' +

          '<form id="tdtt-dk-form">' +
            '<div class="form-group money-highlight-box">' +
              '<label for="tdtt-dk-amt">' + (isRev ? 'Doanh thu đăng ký' : 'Chi phí đăng ký') + ' <span class="req">*</span></label>' +
              '<div class="money-input-wrap">' +
                '<input type="text" inputmode="numeric" id="tdtt-dk-amt" class="money-input-lg" value="' + Utils.escapeHTML(amountStr) + '" placeholder="0" required />' +
                '<span class="money-suffix">VNĐ</span>' +
              '</div>' +
            '</div>' +

            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label>' + (isRev ? 'Mã doanh thu' : 'Mã chi phí') + '</label>' +
                '<input type="text" value="' + Utils.escapeHTML(maVal) + '" disabled class="input-disabled" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Dự án</label>' +
                '<input type="text" value="' + Utils.escapeHTML(project.MaDuAn + ' - ' + project.TenDuAn) + '" disabled class="input-disabled" />' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="tdtt-dk-hs-input">Hồ sơ dự án liên quan</label>' +
              '<div class="combo-wrap">' +
                '<div class="combo-row">' +
                  '<div class="combo-input-box">' +
                    '<input type="text" id="tdtt-dk-hs-input" placeholder="Gõ để tìm mã/số hồ sơ hoặc bấm Danh sách..." autocomplete="off" />' +
                    '<button type="button" id="tdtt-dk-hs-clear" class="combo-clear-btn hidden" title="Xoá chọn">✕</button>' +
                  '</div>' +
                  '<button type="button" id="tdtt-dk-hs-list" class="btn-secondary">Danh sách</button>' +
                '</div>' +
                '<div id="tdtt-dk-hs-drop" class="combo-dropdown hidden"></div>' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="tdtt-dk-date">Ngày đăng ký</label>' +
              '<input type="date" id="tdtt-dk-date" value="' + Utils.escapeHTML(dateIso) + '" />' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="tdtt-dk-note">Ghi chú</label>' +
              '<textarea id="tdtt-dk-note" rows="3" class="textarea-control" placeholder="Diễn giải, căn cứ đăng ký...">' + Utils.escapeHTML(ghiChuVal) + '</textarea>' +
            '</div>' +

            '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;">' +
              (isEdit
                ? '<button type="button" id="tdtt-dk-del" class="btn-outline-danger">Xoá bản ghi</button>'
                : '<span></span>') +
              '<div class="modal-actions">' +
                '<button type="button" id="tdtt-dk-cancel" class="btn-secondary">Huỷ</button>' +
                '<button type="submit" id="tdtt-dk-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Thêm mới') + '</button>' +
              '</div>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('tdtt-dk-alert');
    const amtInput = document.getElementById('tdtt-dk-amt');
    attachMoneyInputBehavior(amtInput);

    const hoSoCombo = wireSearchSuggestionCombo({
      inputId: 'tdtt-dk-hs-input',
      clearBtnId: 'tdtt-dk-hs-clear',
      listBtnId: 'tdtt-dk-hs-list',
      dropdownId: 'tdtt-dk-hs-drop',
      pickerTitle: 'Chọn Hồ sơ dự án (' + project.MaDuAn + ')',
      initialCode: isEdit ? (rec.MaHoSoDuAn || '') : '',
      getOptions: function () { return buildHoSoOptions(cfg.hoSoList, cfg.kind); }
    });

    document.getElementById('tdtt-dk-x').addEventListener('click', closeMainModal);
    document.getElementById('tdtt-dk-cancel').addEventListener('click', closeMainModal);

    if (isEdit) {
      document.getElementById('tdtt-dk-del').addEventListener('click', function () {
        const delAction = isRev ? 'tienDoThanhToan.deleteDoanhThuDangKy' : 'tienDoThanhToan.deleteChiPhiDangKy';
        const delPayload = {};
        delPayload[pkCol] = rec[pkCol];

        openConfirmDelete(
          isRev ? 'Xác nhận xoá Doanh thu đăng ký' : 'Xác nhận xoá Chi phí đăng ký',
          'Bạn có chắc chắn muốn xoá bản ghi "' + rec[pkCol] + '" (' + formatMoneyShort(rec[amtCol]) + ')?',
          async function () {
            const res = await ApiClient.request(delAction, delPayload);
            if (!res.ok) return res.message || 'Xoá thất bại.';
            closeMainModal();
            Utils.showToast(res.message, 'success');
            if (typeof cfg.onSaved === 'function') cfg.onSaved();
            return null;
          }
        );
      });
    }

    document.getElementById('tdtt-dk-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      alertEl.classList.add('hidden');

      const amount = parseFormattedNumber(amtInput.value);
      const ngayVal = document.getElementById('tdtt-dk-date').value;
      const ghiChu = document.getElementById('tdtt-dk-note').value.trim();

      if (amount <= 0) {
        alertEl.textContent = 'Vui lòng nhập số tiền lớn hơn 0.';
        alertEl.classList.remove('hidden');
        return;
      }

      const btn = document.getElementById('tdtt-dk-save');
      btn.disabled = true;
      btn.textContent = 'Đang lưu...';

      try {
        const action = isRev
          ? (isEdit ? 'tienDoThanhToan.updateDoanhThuDangKy' : 'tienDoThanhToan.createDoanhThuDangKy')
          : (isEdit ? 'tienDoThanhToan.updateChiPhiDangKy' : 'tienDoThanhToan.createChiPhiDangKy');

        const payload = {
          MaDuAn: project.MaDuAn,
          MaHoSoDuAn: hoSoCombo.getValue(),
          NgayDangKy: ngayVal ? Utils.isoToDdmmyyyy(ngayVal) : '',
          GhiChu: ghiChu
        };
        payload[amtCol] = amount;
        if (isEdit) payload[pkCol] = rec[pkCol];

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          alertEl.textContent = res.message || 'Lưu thất bại.';
          alertEl.classList.remove('hidden');
          return;
        }

        closeMainModal();
        Utils.showToast(res.message, 'success');
        if (typeof cfg.onSaved === 'function') cfg.onSaved();
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Lưu thay đổi' : 'Thêm mới';
      }
    });
  }

  /**
   * MODAL THÊM / SỬA THỰC THU / THỰC CHI (DoanhThuDuAn_ThucThu | ChiPhiDuAn_ThucChi)
   */
  function openThucTeModal(cfg) {
    const isRev = cfg.kind === 'revenue';
    const isEdit = !!cfg.record;
    const rec = cfg.record || {};
    const project = cfg.project;

    const pkCol = isRev ? 'MaDoanhThuThucThu' : 'MaChiPhiThucChi';
    const invCol = isRev ? 'MaHoaDonBanRa' : 'MaHoaDonMuaVao';
    const amtCol = isRev ? 'SoTienThucThu' : 'SoTienThucChi';
    const statusCol = isRev ? 'TrangThaiThu' : 'TrangThaiChi';
    const dateCol = isRev ? 'NgayThuTien' : 'NgayChiTien';
    const statusOptions = isRev ? ['Chờ thu tiền', 'Đã thu tiền'] : ['Chờ thanh toán', 'Đã thanh toán'];

    const title = isEdit
      ? (isRev ? 'Chi tiết & Chỉnh sửa Đợt thực thu' : 'Chi tiết & Chỉnh sửa Đợt thực chi')
      : (isRev ? 'Thêm mới Doanh thu thực thu' : 'Thêm mới Chi phí thực chi');

    const maVal = isEdit ? rec[pkCol] : 'Tự động sinh (TT...)';
    const amountStr = isEdit ? formatNumberWithDots(rec[amtCol]) : '';
    let selectedStatus = isEdit && statusOptions.indexOf(rec[statusCol]) !== -1 ? rec[statusCol] : statusOptions[0];
    const dateIso = isEdit ? Utils.ddmmyyyyToIso(rec[dateCol]) : todayIso();
    const ghiChuVal = isEdit ? (rec.GhiChu || '') : '';
    let currentHoSoCode = isEdit ? (rec.MaHoSoDuAn || '') : '';

    const root = document.getElementById('dynamic-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-lg" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between">' +
            '<h3>' + Utils.escapeHTML(title) + '</h3>' +
            '<button type="button" class="modal-x-btn" id="tdtt-tt-x">✕</button>' +
          '</div>' +

          '<div id="tdtt-tt-alert" class="alert alert-error hidden"></div>' +

          '<form id="tdtt-tt-form" class="modal-scroll-body">' +
            '<div class="form-group money-highlight-box">' +
              '<label for="tdtt-tt-amt">' + (isRev ? 'Số tiền thực thu' : 'Số tiền thực chi') + ' <span class="req">*</span></label>' +
              '<div class="money-input-wrap">' +
                '<input type="text" inputmode="numeric" id="tdtt-tt-amt" class="money-input-lg" value="' + Utils.escapeHTML(amountStr) + '" placeholder="0" required />' +
                '<span class="money-suffix">VNĐ</span>' +
              '</div>' +
            '</div>' +

            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label>' + (isRev ? 'Mã doanh thu thực thu' : 'Mã chi phí thực chi') + '</label>' +
                '<input type="text" value="' + Utils.escapeHTML(maVal) + '" disabled class="input-disabled" />' +
              '</div>' +
              '<div class="form-group">' +
                '<label>Dự án</label>' +
                '<input type="text" value="' + Utils.escapeHTML(project.MaDuAn + ' - ' + project.TenDuAn) + '" disabled class="input-disabled" />' +
              '</div>' +
            '</div>' +

            '<div class="form-row-2">' +
              '<div class="form-group">' +
                '<label>' + (isRev ? 'Trạng thái thu' : 'Trạng thái thanh toán') + ' <span class="req">*</span></label>' +
                '<div class="choice-group" id="tdtt-tt-status-group">' +
                  statusOptions.map(function (st) {
                    return '<button type="button" class="choice-btn ' + (st === selectedStatus ? 'active' : '') + '" data-st="' + Utils.escapeHTML(st) + '">' + Utils.escapeHTML(st) + '</button>';
                  }).join('') +
                '</div>' +
              '</div>' +
              '<div class="form-group">' +
                '<label for="tdtt-tt-date">' + (isRev ? 'Ngày thu tiền' : 'Ngày chi tiền') + '</label>' +
                '<input type="date" id="tdtt-tt-date" value="' + Utils.escapeHTML(dateIso) + '" />' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="tdtt-tt-hs-input">Hồ sơ dự án liên quan</label>' +
              '<div class="combo-wrap">' +
                '<div class="combo-row">' +
                  '<div class="combo-input-box">' +
                    '<input type="text" id="tdtt-tt-hs-input" placeholder="Gõ để tìm mã/số hồ sơ hoặc bấm Danh sách..." autocomplete="off" />' +
                    '<button type="button" id="tdtt-tt-hs-clear" class="combo-clear-btn hidden" title="Xoá chọn">✕</button>' +
                  '</div>' +
                  '<button type="button" id="tdtt-tt-hs-list" class="btn-secondary">Danh sách</button>' +
                '</div>' +
                '<div id="tdtt-tt-hs-drop" class="combo-dropdown hidden"></div>' +
              '</div>' +
            '</div>' +

            '<div class="form-group">' +
              '<label for="tdtt-tt-hd-input">' + (isRev ? 'Hoá đơn bán ra liên quan' : 'Hoá đơn mua vào liên quan') + '</label>' +
              '<div class="combo-wrap">' +
                '<div class="combo-row">' +
                  '<div class="combo-input-box">' +
                    '<input type="text" id="tdtt-tt-hd-input" placeholder="Gõ để tìm mã/số hoá đơn hoặc bấm Danh sách..." autocomplete="off" />' +
                    '<button type="button" id="tdtt-tt-hd-clear" class="combo-clear-btn hidden" title="Xoá chọn">✕</button>' +
                  '</div>' +
                  '<button type="button" id="tdtt-tt-hd-list" class="btn-secondary">Danh sách</button>' +
                '</div>' +
                '<div id="tdtt-tt-hd-drop" class="combo-dropdown hidden"></div>' +
              '</div>' +
            '</div>' +

            '<div class="form-group" style="margin-bottom:4px;">' +
              '<label for="tdtt-tt-note">Ghi chú</label>' +
              '<textarea id="tdtt-tt-note" rows="2" class="textarea-control" placeholder="Nội dung đợt thanh toán, chứng từ chuyển khoản...">' + Utils.escapeHTML(ghiChuVal) + '</textarea>' +
            '</div>' +
          '</form>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;">' +
            (isEdit
              ? '<button type="button" id="tdtt-tt-del" class="btn-outline-danger">Xoá đợt này</button>'
              : '<span></span>') +
            '<div class="modal-actions">' +
              '<button type="button" id="tdtt-tt-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="tdtt-tt-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Thêm mới') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('tdtt-tt-alert');
    const amtInput = document.getElementById('tdtt-tt-amt');
    attachMoneyInputBehavior(amtInput);

    root.querySelectorAll('#tdtt-tt-status-group .choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedStatus = btn.getAttribute('data-st');
        root.querySelectorAll('#tdtt-tt-status-group .choice-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    const hoSoCombo = wireSearchSuggestionCombo({
      inputId: 'tdtt-tt-hs-input',
      clearBtnId: 'tdtt-tt-hs-clear',
      listBtnId: 'tdtt-tt-hs-list',
      dropdownId: 'tdtt-tt-hs-drop',
      pickerTitle: 'Chọn Hồ sơ dự án (' + project.MaDuAn + ')',
      initialCode: currentHoSoCode,
      getOptions: function () { return buildHoSoOptions(cfg.hoSoList, cfg.kind); },
      onChange: function (newCode) { currentHoSoCode = newCode; }
    });

    const invoiceCombo = wireSearchSuggestionCombo({
      inputId: 'tdtt-tt-hd-input',
      clearBtnId: 'tdtt-tt-hd-clear',
      listBtnId: 'tdtt-tt-hd-list',
      dropdownId: 'tdtt-tt-hd-drop',
      pickerTitle: isRev ? 'Chọn Hoá đơn bán ra' : 'Chọn Hoá đơn mua vào',
      initialCode: isEdit ? (rec[invCol] || '') : '',
      getOptions: function () {
        return buildInvoiceOptions(cfg.invoiceList, invCol, currentHoSoCode);
      }
    });

    document.getElementById('tdtt-tt-x').addEventListener('click', closeMainModal);
    document.getElementById('tdtt-tt-cancel').addEventListener('click', closeMainModal);

    if (isEdit) {
      document.getElementById('tdtt-tt-del').addEventListener('click', function () {
        const delAction = isRev ? 'tienDoThanhToan.deleteDoanhThuThucThu' : 'tienDoThanhToan.deleteChiPhiThucChi';
        const delPayload = {};
        delPayload[pkCol] = rec[pkCol];

        openConfirmDelete(
          isRev ? 'Xác nhận xoá Đợt thực thu' : 'Xác nhận xoá Đợt thực chi',
          'Bạn có chắc chắn muốn xoá đợt "' + rec[pkCol] + '" (' + formatMoneyShort(rec[amtCol]) + ')?',
          async function () {
            const res = await ApiClient.request(delAction, delPayload);
            if (!res.ok) return res.message || 'Xoá thất bại.';
            closeMainModal();
            Utils.showToast(res.message, 'success');
            if (typeof cfg.onSaved === 'function') cfg.onSaved();
            return null;
          }
        );
      });
    }

    document.getElementById('tdtt-tt-save').addEventListener('click', async function () {
      alertEl.classList.add('hidden');

      const amount = parseFormattedNumber(amtInput.value);
      const dateVal = document.getElementById('tdtt-tt-date').value;
      const ghiChu = document.getElementById('tdtt-tt-note').value.trim();

      if (amount <= 0) {
        alertEl.textContent = 'Vui lòng nhập số tiền lớn hơn 0.';
        alertEl.classList.remove('hidden');
        return;
      }

      const btn = this;
      btn.disabled = true;
      btn.textContent = 'Đang lưu...';

      try {
        const action = isRev
          ? (isEdit ? 'tienDoThanhToan.updateDoanhThuThucThu' : 'tienDoThanhToan.createDoanhThuThucThu')
          : (isEdit ? 'tienDoThanhToan.updateChiPhiThucChi' : 'tienDoThanhToan.createChiPhiThucChi');

        const payload = {
          MaDuAn: project.MaDuAn,
          MaHoSoDuAn: hoSoCombo.getValue(),
          GhiChu: ghiChu
        };
        payload[invCol] = invoiceCombo.getValue();
        payload[amtCol] = amount;
        payload[statusCol] = selectedStatus;
        payload[dateCol] = dateVal ? Utils.isoToDdmmyyyy(dateVal) : '';
        if (isEdit) payload[pkCol] = rec[pkCol];

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          alertEl.textContent = res.message || 'Lưu thất bại.';
          alertEl.classList.remove('hidden');
          return;
        }

        closeMainModal();
        Utils.showToast(res.message, 'success');
        if (typeof cfg.onSaved === 'function') cfg.onSaved();
      } catch (err) {
        alertEl.textContent = 'Lỗi kết nối: ' + err.message;
        alertEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Lưu thay đổi' : 'Thêm mới';
      }
    });
  }

  return {
    openHoSoDetailModal: openHoSoDetailModal,
    openDangKyModal: openDangKyModal,
    openThucTeModal: openThucTeModal,
    openConfirmDelete: openConfirmDelete
  };
})();