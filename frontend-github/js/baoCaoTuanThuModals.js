const BaoCaoTuanThuModals = (function () {
  const EXT_MIME_MAP = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    bmp: 'image/bmp',
    xml: 'application/xml',
    csv: 'text/csv',
    txt: 'text/plain',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xlsm: 'application/vnd.ms-excel.sheet.macroenabled.12',
    zip: 'application/zip'
  };

  const activeBlobUrls = { mem: null, scan: null };

  function revokeBlob(slot) {
    if (activeBlobUrls[slot]) {
      URL.revokeObjectURL(activeBlobUrls[slot]);
      activeBlobUrls[slot] = null;
    }
  }

  function revokeAllBlobs() {
    revokeBlob('mem');
    revokeBlob('scan');
  }

  function closeMainModal() {
    revokeAllBlobs();
    const root = document.getElementById('dynamic-modal-root');
    if (root) root.innerHTML = '';
    closeOverlayModal();
  }

  function closeOverlayModal() {
    const overlay = document.getElementById('picker-modal-root');
    if (overlay) overlay.innerHTML = '';
  }

  function todayIso() {
    const now = new Date();
    return now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0');
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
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
      reader.onerror = function () { reject(new Error('Không thể đọc tệp đã chọn.')); };
      reader.readAsDataURL(file);
    });
  }

  function buildUrlPreviewInfo(rawUrl) {
    const cleanUrl = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(cleanUrl)) return null;

    const m1 = cleanUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (m1) {
      return {
        type: 'iframe',
        embedUrl: 'https://drive.google.com/file/d/' + m1[1] + '/preview',
        openUrl: cleanUrl
      };
    }

    const m2 = cleanUrl.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
    if (m2) {
      return {
        type: 'iframe',
        embedUrl: 'https://drive.google.com/file/d/' + m2[1] + '/preview',
        openUrl: cleanUrl
      };
    }

    const m3 = cleanUrl.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i);
    if (m3) {
      return {
        type: 'iframe',
        embedUrl: 'https://docs.google.com/' + m3[1] + '/d/' + m3[2] + '/preview',
        openUrl: cleanUrl
      };
    }

    if (/\.(png|jpe?g|gif|webp|bmp|svg)(\?.*)?(#.*)?$/i.test(cleanUrl)) {
      return { type: 'image', embedUrl: cleanUrl, openUrl: cleanUrl };
    }

    return { type: 'iframe', embedUrl: cleanUrl, openUrl: cleanUrl };
  }

  function renderPreviewObject(stageEl, openTabEl, previewObj, labelText) {
    if (!stageEl) return;
    stageEl.innerHTML = '';

    if (!previewObj) {
      if (openTabEl) {
        openTabEl.classList.add('hidden');
        openTabEl.removeAttribute('href');
      }
      stageEl.innerHTML = '<div class="preview-empty">Chưa có tệp để xem trước.</div>';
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
    note.textContent = 'Sau khi lưu, tệp sẽ được tải lên Google Drive và có thể xem trực tiếp hoặc tải xuống.';
    box.appendChild(title);
    box.appendChild(meta);
    box.appendChild(note);
    stageEl.appendChild(box);
  }

  /**
   * Popup xác nhận xoá báo cáo tuân thủ
   */
  function confirmDelete(cfg) {
    const rec = cfg.record;
    const meta = cfg.meta;
    const fileCount = (rec.FileMem ? 1 : 0) + (rec.FileScan ? 1 : 0);
    const fileNote = fileCount > 0
      ? (' Đồng thời xoá ' + fileCount + ' tệp đính kèm trên Google Drive để tiết kiệm dung lượng.')
      : '';

    const overlay = document.getElementById('picker-modal-root');
    overlay.innerHTML =
      '<div class="modal-backdrop overlay-top">' +
        '<div class="modal-box" role="dialog" aria-modal="true">' +
          '<div class="modal-header">' +
            '<h3 class="text-danger">Xác nhận xoá báo cáo</h3>' +
          '</div>' +
          '<p class="modal-desc">' +
            Utils.escapeHTML('Bạn có chắc chắn muốn xoá ' + meta.shortTitle + ' "' + rec.MaBaoCao + '" (Kỳ: ' + (rec.KyBaoCao || '-') + ')?' + fileNote) +
          '</p>' +
          '<div id="bctt-cf-alert" class="alert alert-error hidden"></div>' +
          '<div class="modal-footer">' +
            '<div class="modal-actions">' +
              '<button type="button" id="bctt-cf-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="bctt-cf-ok" class="btn-danger">Xác nhận xoá</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('bctt-cf-cancel').addEventListener('click', closeOverlayModal);
    document.getElementById('bctt-cf-ok').addEventListener('click', async function () {
      const btn = this;
      const alertEl = document.getElementById('bctt-cf-alert');
      alertEl.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Đang xoá...';

      try {
        const res = await ApiClient.request('baoCaoTuanThu.delete', {
          reportKey: cfg.reportKey,
          MaBaoCao: rec.MaBaoCao
        });
        if (!res.ok) {
          alertEl.textContent = res.message || 'Không thể xoá báo cáo.';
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
   * Popup 2 cột: Thêm mới / Xem & Chỉnh sửa Báo cáo tuân thủ
   */
  function openFormModal(cfg) {
    const isEdit = !!cfg.record;
    const rec = cfg.record || {};
    const meta = cfg.meta;
    const maxFileBytes = cfg.maxFileBytes || (meta.maxFileMB * 1024 * 1024);
    const maxFileMB = Math.round(maxFileBytes / (1024 * 1024));

    const title = isEdit
      ? ('Chi tiết & Chỉnh sửa ' + meta.title)
      : ('Thêm mới ' + meta.title);

    const maVal = isEdit ? rec.MaBaoCao : ('Tự động sinh (' + meta.prefix + '-...)');
    const kyVal = isEdit ? (rec.KyBaoCao || '') : '';
    const ngayIso = isEdit ? Utils.ddmmyyyyToIso(rec.NgayBaoCao) : todayIso();
    const ghiChuVal = isEdit ? (rec.GhiChu || '') : '';

    const state = {
      mem: {
        existingUrl: isEdit ? (rec.FileMem || '') : '',
        pendingFile: null,
        removeExisting: false
      },
      scan: {
        existingUrl: isEdit ? (rec.FileScan || '') : '',
        pendingFile: null,
        removeExisting: false
      }
    };

    let activePreviewSlot = (!isEdit || state.scan.existingUrl || !state.mem.existingUrl) ? 'scan' : 'mem';

    const root = document.getElementById('dynamic-modal-root');
    root.innerHTML =
      '<div class="modal-backdrop">' +
        '<div class="modal-box modal-xl" role="dialog" aria-modal="true">' +
          '<div class="modal-header modal-header-between" style="margin-bottom:12px;">' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' +
              '<h3 style="margin:0;">' + Utils.escapeHTML(title) + '</h3>' +
              (isEdit ? '<span class="tdtt-code-pill">' + Utils.escapeHTML(rec.MaBaoCao) + '</span>' : '') +
            '</div>' +
            '<button type="button" class="modal-x-btn" id="bctt-m-x">✕</button>' +
          '</div>' +

          '<div id="bctt-m-alert" class="alert alert-error hidden"></div>' +

          '<input type="file" id="bctt-in-mem" class="hidden" accept=".pdf,.xls,.xlsx,.xlsm,.csv,.doc,.docx,image/*,.xml,.zip" />' +
          '<input type="file" id="bctt-in-scan" class="hidden" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.xml" />' +

          '<div class="pdcp-split-layout">' +
            '<!-- CỘT TRÁI: THÔNG TIN BÁO CÁO & UPLOAD 2 TỆP -->' +
            '<form id="bctt-form" class="pdcp-left-pane">' +
              '<div class="form-row-2">' +
                '<div class="form-group">' +
                  '<label>Mã báo cáo</label>' +
                  '<input type="text" value="' + Utils.escapeHTML(maVal) + '" disabled class="input-disabled" />' +
                '</div>' +
                '<div class="form-group">' +
                  '<label for="bctt-f-ngay">Ngày báo cáo</label>' +
                  '<input type="date" id="bctt-f-ngay" value="' + Utils.escapeHTML(ngayIso) + '" />' +
                '</div>' +
              '</div>' +

              '<div class="form-group">' +
                '<label for="bctt-f-ky">Kỳ báo cáo <span class="req">*</span></label>' +
                '<input type="text" id="bctt-f-ky" value="' + Utils.escapeHTML(kyVal) + '" placeholder="' + Utils.escapeHTML(meta.kyPlaceholder || 'Ví dụ: Quý 4/2026 hoặc Năm 2026') + '" required />' +
              '</div>' +

              '<div class="blsk-upload-grid">' +
                '<div class="blsk-slot-card" id="bctt-card-mem">' +
                  '<div class="blsk-slot-head">' +
                    '<span class="blsk-slot-title">File mềm <span class="muted-note">(Tối đa ' + maxFileMB + ' MB)</span></span>' +
                    '<div class="hsda-upload-actions">' +
                      '<button type="button" id="bctt-pick-mem" class="btn-sm-primary">Tải lên File mềm</button>' +
                      '<button type="button" id="bctt-clear-mem" class="btn-sm-danger hidden">Xoá</button>' +
                    '</div>' +
                  '</div>' +
                  '<div id="bctt-meta-mem" class="hsda-file-name"></div>' +
                '</div>' +

                '<div class="blsk-slot-card" id="bctt-card-scan">' +
                  '<div class="blsk-slot-head">' +
                    '<span class="blsk-slot-title">File scan <span class="muted-note">(Tối đa ' + maxFileMB + ' MB)</span></span>' +
                    '<div class="hsda-upload-actions">' +
                      '<button type="button" id="bctt-pick-scan" class="btn-sm-primary">Tải lên File scan</button>' +
                      '<button type="button" id="bctt-clear-scan" class="btn-sm-danger hidden">Xoá</button>' +
                    '</div>' +
                  '</div>' +
                  '<div id="bctt-meta-scan" class="hsda-file-name"></div>' +
                '</div>' +
              '</div>' +

              '<div class="form-group" style="margin-bottom:4px;">' +
                '<label for="bctt-f-ghichu">Ghi chú</label>' +
                '<textarea id="bctt-f-ghichu" rows="3" class="textarea-control" placeholder="Thông tin bổ sung, mã giao dịch nộp thuế...">' + Utils.escapeHTML(ghiChuVal) + '</textarea>' +
              '</div>' +
            '</form>' +

            '<!-- CỘT PHẢI: PREVIEW & KÉO THẢ TRỰC TIẾP -->' +
            '<div class="pdcp-right-pane">' +
              '<div class="preview-header">' +
                '<div class="hsda-preview-tabs">' +
                  '<button type="button" class="hsda-preview-tab" data-bctt-pv="mem">File mềm</button>' +
                  '<button type="button" class="hsda-preview-tab" data-bctt-pv="scan">File scan</button>' +
                '</div>' +
                '<a id="bctt-m-open-tab" class="btn-sm-outline hidden" target="_blank" rel="noopener noreferrer">Mở tab mới ↗</a>' +
              '</div>' +

              '<div class="hsda-scan-toolbar">' +
                '<span id="bctt-pv-meta" class="hsda-scan-toolbar-info"></span>' +
                '<div class="hsda-scan-toolbar-btns">' +
                  '<button type="button" id="bctt-pv-pick" class="btn-sm-primary">Tải lên</button>' +
                  '<button type="button" id="bctt-pv-clear" class="btn-sm-danger hidden">Xoá</button>' +
                '</div>' +
              '</div>' +

              '<div id="bctt-preview-stage" class="preview-body"></div>' +
            '</div>' +
          '</div>' +

          '<div class="modal-footer modal-footer-between" style="border-top:1px solid var(--border-light);padding-top:14px;margin-top:14px;flex-wrap:wrap;">' +
            (isEdit
              ? '<button type="button" id="bctt-m-delete" class="btn-outline-danger">Xoá báo cáo</button>'
              : '<span></span>') +
            '<div class="modal-actions">' +
              '<button type="button" id="bctt-m-cancel" class="btn-secondary">Huỷ</button>' +
              '<button type="button" id="bctt-m-save" class="btn-primary">' + (isEdit ? 'Lưu thay đổi' : 'Thêm mới') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const alertEl = document.getElementById('bctt-m-alert');
    const inMem = document.getElementById('bctt-in-mem');
    const inScan = document.getElementById('bctt-in-scan');
    const stageEl = document.getElementById('bctt-preview-stage');
    const openTabEl = document.getElementById('bctt-m-open-tab');
    const pvMetaEl = document.getElementById('bctt-pv-meta');
    const pvPickBtn = document.getElementById('bctt-pv-pick');
    const pvClearBtn = document.getElementById('bctt-pv-clear');

    function showAlert(msg) {
      if (!msg) { alertEl.classList.add('hidden'); return; }
      alertEl.textContent = msg;
      alertEl.classList.remove('hidden');
    }

    function openFileDialog(slot) {
      const inp = slot === 'mem' ? inMem : inScan;
      inp.value = '';
      inp.click();
    }

    function handleFilePicked(slot, file) {
      showAlert('');
      if (!file) return;
      if (file.size > maxFileBytes) {
        showAlert('Dung lượng tệp "' + file.name + '" (' + formatBytes(file.size) + ') vượt quá giới hạn tối đa ' + maxFileMB + ' MB.');
        return;
      }
      revokeBlob(slot);
      state[slot].pendingFile = file;
      state[slot].removeExisting = false;
      activeBlobUrls[slot] = URL.createObjectURL(file);
      activePreviewSlot = slot;
      refreshAllFileUI();
    }

    function handleClearOrUndo(slot) {
      revokeBlob(slot);
      const inp = slot === 'mem' ? inMem : inScan;
      inp.value = '';
      const s = state[slot];
      if (s.pendingFile) {
        s.pendingFile = null;
      } else if (s.existingUrl && !s.removeExisting) {
        s.removeExisting = true;
      } else if (s.existingUrl && s.removeExisting) {
        s.removeExisting = false;
      }
      activePreviewSlot = slot;
      refreshAllFileUI();
    }

    function describeSlot(slot) {
      const s = state[slot];
      const title = slot === 'mem' ? 'File mềm' : 'File scan';

      if (s.pendingFile) {
        return {
          pickText: 'Chọn tệp khác',
          clearText: 'Huỷ tệp mới',
          clearClass: 'btn-sm-danger',
          statusMsg: 'Tệp mới: ' + s.pendingFile.name + ' (' + formatBytes(s.pendingFile.size) + ')' +
            (s.existingUrl ? ' — sẽ thay thế & xoá tệp cũ trên Drive khi lưu' : ''),
          isWarn: false
        };
      }
      if (s.existingUrl && !s.removeExisting) {
        return {
          pickText: 'Thay ' + title,
          clearText: 'Xoá ' + title,
          clearClass: 'btn-sm-danger',
          statusMsg: 'Đã có ' + title + ' lưu trên Google Drive.',
          isWarn: false
        };
      }
      if (s.removeExisting && s.existingUrl) {
        return {
          pickText: 'Tải tệp mới',
          clearText: 'Hoàn tác',
          clearClass: 'btn-sm-outline',
          statusMsg: title + ' cũ sẽ bị xoá khỏi Google Drive khi bấm Lưu thay đổi.',
          isWarn: true
        };
      }
      return {
        pickText: 'Tải lên ' + title,
        clearText: 'Xoá',
        clearClass: 'btn-sm-danger hidden',
        statusMsg: 'Chưa có ' + title + ' (PDF, XML, Excel, Word, Ảnh - tối đa ' + maxFileMB + ' MB).',
        isWarn: false
      };
    }

    function renderDropzoneForSlot(slot) {
      const s = state[slot];
      const title = slot === 'mem' ? 'File mềm' : 'File scan';
      openTabEl.classList.add('hidden');
      openTabEl.removeAttribute('href');

      const subtitle = s.removeExisting && s.existingUrl
        ? (title + ' cũ đang chờ xoá khỏi Google Drive khi lưu. Bạn có thể chọn tệp thay thế hoặc bấm Hoàn tác.')
        : ('Kéo thả tệp vào đây hoặc bấm nút bên dưới để tải lên ' + title + ' (tối đa ' + maxFileMB + ' MB).');

      stageEl.innerHTML =
        '<div id="bctt-dropzone" class="hsda-dropzone">' +
          '<div class="hsda-dropzone-icon">↑</div>' +
          '<h4>' + (s.removeExisting && s.existingUrl ? ('Đã đánh dấu xoá ' + title + ' cũ') : ('Tải lên ' + title)) + '</h4>' +
          '<p>' + Utils.escapeHTML(subtitle) + '</p>' +
          '<button type="button" id="bctt-dz-pick" class="btn-primary" style="height:38px;margin-top:4px;">Chọn tệp từ máy</button>' +
        '</div>';

      const dz = document.getElementById('bctt-dropzone');
      const dzBtn = document.getElementById('bctt-dz-pick');
      if (dzBtn) dzBtn.addEventListener('click', function () { openFileDialog(slot); });

      if (dz) {
        dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('drag-over'); });
        dz.addEventListener('dragleave', function () { dz.classList.remove('drag-over'); });
        dz.addEventListener('drop', function (e) {
          e.preventDefault();
          dz.classList.remove('drag-over');
          const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (file) handleFilePicked(slot, file);
        });
      }
    }

    function refreshAllFileUI() {
      ['mem', 'scan'].forEach(function (slot) {
        const info = describeSlot(slot);
        document.getElementById('bctt-pick-' + slot).textContent = info.pickText;
        const clearEl = document.getElementById('bctt-clear-' + slot);
        clearEl.textContent = info.clearText;
        clearEl.className = info.clearClass;
        const metaEl = document.getElementById('bctt-meta-' + slot);
        metaEl.textContent = info.statusMsg;
        metaEl.className = 'hsda-file-name' + (info.isWarn ? ' is-warning' : '');
        document.getElementById('bctt-card-' + slot).classList.toggle('active-slot', slot === activePreviewSlot);
      });

      root.querySelectorAll('[data-bctt-pv]').forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-bctt-pv') === activePreviewSlot);
      });

      const activeInfo = describeSlot(activePreviewSlot);
      pvPickBtn.textContent = activeInfo.pickText;
      pvClearBtn.textContent = activeInfo.clearText;
      pvClearBtn.className = activeInfo.clearClass;
      pvMetaEl.textContent = activeInfo.statusMsg;
      pvMetaEl.title = activeInfo.statusMsg;
      pvMetaEl.className = 'hsda-scan-toolbar-info' + (activeInfo.isWarn ? ' is-warning' : '');

      const s = state[activePreviewSlot];
      if (s.pendingFile) {
        const mime = inferMimeType(s.pendingFile);
        const lower = (s.pendingFile.name || '').toLowerCase();
        if (mime.indexOf('image/') === 0) {
          renderPreviewObject(stageEl, openTabEl, { type: 'image', embedUrl: activeBlobUrls[activePreviewSlot], openUrl: '' }, s.pendingFile.name);
        } else if (mime === 'application/pdf' || /\.pdf$/i.test(lower)) {
          renderPreviewObject(stageEl, openTabEl, { type: 'iframe', embedUrl: activeBlobUrls[activePreviewSlot], openUrl: '' }, s.pendingFile.name);
        } else {
          renderPreviewObject(stageEl, openTabEl, {
            type: 'fallback',
            fileName: s.pendingFile.name,
            sizeText: formatBytes(s.pendingFile.size)
          }, s.pendingFile.name);
        }
        return;
      }

      if (s.existingUrl && !s.removeExisting) {
        renderPreviewObject(stageEl, openTabEl, buildUrlPreviewInfo(s.existingUrl), activePreviewSlot === 'mem' ? 'File mềm' : 'File scan');
        return;
      }

      renderDropzoneForSlot(activePreviewSlot);
    }

    document.getElementById('bctt-pick-mem').addEventListener('click', function () { openFileDialog('mem'); });
    document.getElementById('bctt-clear-mem').addEventListener('click', function () { handleClearOrUndo('mem'); });
    document.getElementById('bctt-pick-scan').addEventListener('click', function () { openFileDialog('scan'); });
    document.getElementById('bctt-clear-scan').addEventListener('click', function () { handleClearOrUndo('scan'); });

    document.getElementById('bctt-card-mem').addEventListener('click', function (e) {
      if (e.target.tagName === 'BUTTON') return;
      activePreviewSlot = 'mem';
      refreshAllFileUI();
    });
    document.getElementById('bctt-card-scan').addEventListener('click', function (e) {
      if (e.target.tagName === 'BUTTON') return;
      activePreviewSlot = 'scan';
      refreshAllFileUI();
    });

    pvPickBtn.addEventListener('click', function () { openFileDialog(activePreviewSlot); });
    pvClearBtn.addEventListener('click', function () { handleClearOrUndo(activePreviewSlot); });

    inMem.addEventListener('change', function () {
      const f = inMem.files && inMem.files[0];
      if (f) handleFilePicked('mem', f);
    });
    inScan.addEventListener('change', function () {
      const f = inScan.files && inScan.files[0];
      if (f) handleFilePicked('scan', f);
    });

    root.querySelectorAll('[data-bctt-pv]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activePreviewSlot = btn.getAttribute('data-bctt-pv');
        refreshAllFileUI();
      });
    });

    document.getElementById('bctt-m-x').addEventListener('click', closeMainModal);
    document.getElementById('bctt-m-cancel').addEventListener('click', closeMainModal);

    if (isEdit) {
      document.getElementById('bctt-m-delete').addEventListener('click', function () {
        confirmDelete({
          reportKey: cfg.reportKey,
          meta: meta,
          record: rec,
          onDeleted: cfg.onDeleted
        });
      });
    }

    document.getElementById('bctt-m-save').addEventListener('click', async function () {
      showAlert('');

      const kyBaoCao = document.getElementById('bctt-f-ky').value.trim();
      const ngayVal = document.getElementById('bctt-f-ngay').value;
      const ghiChu = document.getElementById('bctt-f-ghichu').value.trim();

      if (!kyBaoCao) {
        showAlert('Vui lòng nhập Kỳ báo cáo.');
        return;
      }

      const btn = this;
      const hasUpload = !!(state.mem.pendingFile || state.scan.pendingFile);
      btn.disabled = true;
      btn.textContent = hasUpload ? 'Đang tải tệp & lưu...' : 'Đang lưu...';

      try {
        let memPayload = null;
        if (state.mem.pendingFile) {
          const b64 = await readFileAsBase64(state.mem.pendingFile);
          memPayload = {
            name: state.mem.pendingFile.name,
            mimeType: inferMimeType(state.mem.pendingFile),
            base64: b64
          };
        }

        let scanPayload = null;
        if (state.scan.pendingFile) {
          const b64 = await readFileAsBase64(state.scan.pendingFile);
          scanPayload = {
            name: state.scan.pendingFile.name,
            mimeType: inferMimeType(state.scan.pendingFile),
            base64: b64
          };
        }

        const action = isEdit ? 'baoCaoTuanThu.update' : 'baoCaoTuanThu.create';
        const payload = {
          reportKey: cfg.reportKey,
          KyBaoCao: kyBaoCao,
          NgayBaoCao: ngayVal ? Utils.isoToDdmmyyyy(ngayVal) : '',
          GhiChu: ghiChu,
          fileMemUpload: memPayload,
          fileScanUpload: scanPayload
        };

        if (isEdit) {
          payload.MaBaoCao = rec.MaBaoCao;
          payload.removeFileMem = state.mem.removeExisting;
          payload.removeFileScan = state.scan.removeExisting;
        }

        const res = await ApiClient.request(action, payload);
        if (!res.ok) {
          showAlert(res.message || 'Lưu báo cáo thất bại.');
          return;
        }

        closeMainModal();
        Utils.showToast(res.message, 'success');
        if (typeof cfg.onSaved === 'function') cfg.onSaved();
      } catch (err) {
        showAlert('Lỗi kết nối: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = isEdit ? 'Lưu thay đổi' : 'Thêm mới';
      }
    });

    refreshAllFileUI();
  }

  return {
    openFormModal: openFormModal,
    confirmDelete: confirmDelete
  };
})();