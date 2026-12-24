const AvatarCropper = (function () {
  const OUTPUT_SIZE = 400;

  function open(file, onCropped) {
    if (!file || String(file.type || '').indexOf('image/') !== 0) {
      Utils.showToast('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).', 'error');
      return;
    }

    const overlay = document.getElementById('picker-modal-root');
    if (!overlay) return;

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onerror = function () {
      URL.revokeObjectURL(objectUrl);
      Utils.showToast('Không thể đọc tệp hình ảnh này.', 'error');
    };

    img.onload = function () {
      URL.revokeObjectURL(objectUrl);

      overlay.innerHTML =
        '<div class="modal-backdrop overlay-top">' +
          '<div class="modal-box modal-md" role="dialog" aria-modal="true">' +
            '<div class="modal-header modal-header-between">' +
              '<h3>Cắt ảnh đại diện</h3>' +
              '<button type="button" class="modal-x-btn" id="crop-btn-x">✕</button>' +
            '</div>' +
            '<div class="cropper-stage-wrap">' +
              '<div class="cropper-stage" id="crop-stage">' +
                '<canvas id="crop-canvas" class="cropper-canvas" width="' + OUTPUT_SIZE + '" height="' + OUTPUT_SIZE + '"></canvas>' +
                '<div class="cropper-circle-mask"></div>' +
              '</div>' +
              '<div class="cropper-controls">' +
                '<span>Thu phóng</span>' +
                '<input type="range" id="crop-zoom" min="1" max="3" step="0.02" value="1" />' +
                '<span id="crop-zoom-val" style="min-width:42px;text-align:right;">100%</span>' +
              '</div>' +
              '<p class="cropper-hint">Kéo ảnh trong khung để căn chỉnh vị trí, kéo thanh trượt hoặc cuộn chuột để phóng to.</p>' +
            '</div>' +
            '<div class="modal-footer" style="margin-top:16px;">' +
              '<div class="modal-actions">' +
                '<button type="button" id="crop-btn-cancel" class="btn-secondary">Huỷ</button>' +
                '<button type="button" id="crop-btn-apply" class="btn-primary">Áp dụng ảnh</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';

      const stage = document.getElementById('crop-stage');
      const canvas = document.getElementById('crop-canvas');
      const ctx = canvas.getContext('2d');
      const zoomInput = document.getElementById('crop-zoom');
      const zoomValEl = document.getElementById('crop-zoom-val');

      const minScale = Math.max(OUTPUT_SIZE / img.naturalWidth, OUTPUT_SIZE / img.naturalHeight);
      let zoom = 1;
      let offsetX = 0;
      let offsetY = 0;
      let isDragging = false;
      let startX = 0;
      let startY = 0;
      let startOffsetX = 0;
      let startOffsetY = 0;

      function clampOffsets() {
        const scale = minScale * zoom;
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const maxX = Math.max(0, (drawW - OUTPUT_SIZE) / 2);
        const maxY = Math.max(0, (drawH - OUTPUT_SIZE) / 2);
        offsetX = Math.max(-maxX, Math.min(maxX, offsetX));
        offsetY = Math.max(-maxY, Math.min(maxY, offsetY));
      }

      function draw() {
        clampOffsets();
        const scale = minScale * zoom;
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const x = (OUTPUT_SIZE - drawW) / 2 + offsetX;
        const y = (OUTPUT_SIZE - drawH) / 2 + offsetY;

        ctx.clearRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, x, y, drawW, drawH);
      }

      function getPoint(e) {
        if (e.touches && e.touches.length > 0) {
          return { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
        return { x: e.clientX, y: e.clientY };
      }

      function onPointerDown(e) {
        e.preventDefault();
        const pt = getPoint(e);
        isDragging = true;
        startX = pt.x;
        startY = pt.y;
        startOffsetX = offsetX;
        startOffsetY = offsetY;
      }

      function onPointerMove(e) {
        if (!isDragging) return;
        const pt = getPoint(e);
        const ratio = OUTPUT_SIZE / (stage.clientWidth || 300);
        offsetX = startOffsetX + (pt.x - startX) * ratio;
        offsetY = startOffsetY + (pt.y - startY) * ratio;
        draw();
      }

      function onPointerUp() {
        isDragging = false;
      }

      function cleanupAndClose() {
        window.removeEventListener('mousemove', onPointerMove);
        window.removeEventListener('mouseup', onPointerUp);
        window.removeEventListener('touchmove', onPointerMove);
        window.removeEventListener('touchend', onPointerUp);
        overlay.innerHTML = '';
      }

      stage.addEventListener('mousedown', onPointerDown);
      stage.addEventListener('touchstart', onPointerDown, { passive: false });
      window.addEventListener('mousemove', onPointerMove);
      window.addEventListener('mouseup', onPointerUp);
      window.addEventListener('touchmove', onPointerMove, { passive: false });
      window.addEventListener('touchend', onPointerUp);

      stage.addEventListener('wheel', function (e) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        zoom = Math.max(1, Math.min(3, zoom + delta));
        zoomInput.value = zoom.toFixed(2);
        zoomValEl.textContent = Math.round(zoom * 100) + '%';
        draw();
      }, { passive: false });

      zoomInput.addEventListener('input', function () {
        zoom = parseFloat(zoomInput.value) || 1;
        zoomValEl.textContent = Math.round(zoom * 100) + '%';
        draw();
      });

      document.getElementById('crop-btn-x').addEventListener('click', cleanupAndClose);
      document.getElementById('crop-btn-cancel').addEventListener('click', cleanupAndClose);
      document.getElementById('crop-btn-apply').addEventListener('click', function () {
        draw();
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        cleanupAndClose();
        if (typeof onCropped === 'function') {
          onCropped({
            name: 'avatar.jpg',
            mimeType: 'image/jpeg',
            base64: dataUrl
          });
        }
      });

      draw();
    };

    img.src = objectUrl;
  }

  return {
    open: open
  };
})();