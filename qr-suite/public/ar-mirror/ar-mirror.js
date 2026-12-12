(() => {
  const SHADES = {
    espresso: { label: 'Rich Espresso', base: '#2D1D17', mid: '#4A3127', hi: '#825D4B' },
    caramel: { label: 'Caramel Balayage', base: '#5E381E', mid: '#9C6231', hi: '#E4AA68' },
    chestnut: { label: 'Burgundy Chestnut', base: '#451A1C', mid: '#6E2D30', hi: '#B05358' },
    ash: { label: 'Ash Mocha', base: '#544B42', mid: '#8C7E6E', hi: '#C9B9A6' },
    noir: { label: 'Jet Noir', base: '#121217', mid: '#23232C', hi: '#4E5060' },
  };

  const HAIRCUTS = {
    none: { label: 'Original Hair' },
    layers: { label: 'Butterfly Layers' },
    bob: { label: 'Keratin Silk Bob' },
    bangs: { label: 'Curtain Waves' },
    crop: { label: 'French Crop' },
    pomp: { label: 'Taper Pompadour' },
    beard: { label: 'Beard Frame' },
  };

  const PRESETS = {
    hydraboost: {
      label: 'HydraBoost Dewy',
      ritual: 'HydraBoost Skin Therapy',
      filter: (s) => `brightness(${1 + 0.13 * s}) contrast(${1 + 0.06 * s}) saturate(${1 + 0.08 * s})`,
      tint: 'rgba(225, 240, 255, 0.14)',
      blend: 'screen',
      glow: 'rgba(255, 250, 240, 0.24)',
    },
    caramel: {
      label: 'Warm Gold Glow',
      ritual: 'Honey Radiance & Glow Facial',
      filter: (s) => `brightness(${1 + 0.08 * s}) contrast(${1 + 0.12 * s}) sepia(${0.22 * s}) saturate(${1 + 0.24 * s})`,
      tint: 'rgba(218, 152, 82, 0.16)',
      blend: 'soft-light',
      glow: 'rgba(246, 200, 140, 0.22)',
    },
    bridal: {
      label: 'Bridal Glass-Skin',
      ritual: 'Casmara / O3+ Bridal Glow Prep',
      filter: (s) => `brightness(${1 + 0.15 * s}) contrast(${1 + 0.09 * s}) saturate(${1 + 0.12 * s})`,
      tint: 'rgba(255, 232, 238, 0.18)',
      blend: 'screen',
      glow: 'rgba(255, 245, 245, 0.28)',
    },
    editorial: {
      label: 'Rosy Sculpt',
      ritual: 'Soft Glam / Editorial Finish',
      filter: (s) => `brightness(${1 + 0.06 * s}) contrast(${1 + 0.18 * s}) saturate(${1 + 0.22 * s})`,
      tint: 'rgba(195, 110, 130, 0.16)',
      blend: 'soft-light',
      glow: 'rgba(245, 210, 215, 0.18)',
    },
    natural: {
      label: 'Natural Studio',
      ritual: 'Personal Sanctuary Consultation',
      filter: (s) => `brightness(${1 + 0.05 * s}) contrast(${1 + 0.04 * s}) saturate(${1 + 0.05 * s})`,
      tint: 'rgba(197, 179, 147, 0.12)',
      blend: 'soft-light',
      glow: 'rgba(251, 249, 245, 0.14)',
    },
  };

  const MAKEUP_TONES = {
    off: null,
    rose: { blush: 'rgba(220, 112, 128, 0.28)', lip: 'rgba(182, 74, 96, 0.42)' },
    nude: { blush: 'rgba(228, 142, 108, 0.26)', lip: 'rgba(176, 98, 82, 0.38)' },
    bridal: { blush: 'rgba(205, 86, 104, 0.30)', lip: 'rgba(156, 28, 48, 0.48)' },
  };

  const LIGHTS = {
    sanctuary: { tint: 'rgba(240, 208, 152, 0.18)', edge: 'rgba(24, 34, 75, 0.26)', ring: true },
    ring: { tint: 'rgba(235, 246, 255, 0.22)', edge: 'rgba(14, 24, 48, 0.18)', ring: true },
    sunset: { tint: 'rgba(242, 160, 92, 0.24)', edge: 'rgba(48, 22, 14, 0.28)', ring: false },
    off: { tint: 'rgba(0,0,0,0)', edge: 'rgba(0,0,0,0)', ring: false },
  };

  const canvas = document.getElementById('ar-canvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('ar-stage');
  const splitLine = document.getElementById('ar-split-line');
  const faceGuide = document.getElementById('ar-face-guide');
  const videoEl = document.getElementById('ar-video');
  const badgeEl = document.getElementById('active-filter-badge');
  const statusEl = document.getElementById('cam-status');
  const shadeLabelEl = document.getElementById('shade-label');

  let activePresetKey = 'hydraboost';
  let activeCutKey = 'layers';
  let activeShadeKey = 'espresso';
  let activeMakeupKey = 'off';
  let activeLightKey = 'sanctuary';
  let sparklesOn = false;
  let intensity = 0.8;
  let splitRatio = 0.52;
  let cutScale = 1.0;
  let cutOffsetX = 0;
  let cutOffsetY = 0;
  let cutTiltDeg = 0;
  let dragMode = 'split';
  let sourceMode = 'sample';
  let activeStream = null;

  const activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartScale = 1.0;
  let dragStartX = 0;
  let dragStartY = 0;
  let baseOffsetX = 0;
  let baseOffsetY = 0;
  const startedAt = Date.now();

  const fallbackImg = new Image();
  fallbackImg.src = '/images/ar-sample-portrait.jpg';
  let uploadedImg = null;

  const auraSparkles = Array.from({ length: 16 }, () => ({
    x: 0.15 + Math.random() * 0.7,
    y: 0.15 + Math.random() * 0.7,
    phase: Math.random() * Math.PI * 2,
    size: 4 + Math.random() * 6,
  }));

  function getFaceAnchor(w, h) {
    // Sample model portrait is centered slightly higher in the frame
    const baseCx = 0.5;
    const baseCy = sourceMode === 'sample' ? 0.345 : 0.445;
    const baseRx = sourceMode === 'sample' ? 0.195 : 0.245;
    const baseRy = sourceMode === 'sample' ? 0.215 : 0.27;
    return {
      cx: w * (baseCx + cutOffsetX),
      cy: h * (baseCy + cutOffsetY),
      rx: w * baseRx * cutScale,
      ry: h * baseRy * cutScale,
    };
  }

  function updateBadge() {
    if (!badgeEl) return;
    if (activeCutKey === 'none') {
      badgeEl.textContent = `After · ${PRESETS[activePresetKey]?.label || 'Glow'}`;
    } else {
      badgeEl.textContent = `After · ${HAIRCUTS[activeCutKey]?.label || 'Style'}`;
    }
  }

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(360, Math.round(rect.width * dpr));
    canvas.height = Math.max(480, Math.round(rect.height * dpr));
  }

  function drawCover(targetCtx, source, w, h, mirrorHorizontal) {
    const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
    if (!sw || !sh) return;

    const scale = Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;

    targetCtx.save();
    if (mirrorHorizontal) {
      targetCtx.translate(w, 0);
      targetCtx.scale(-1, 1);
    }
    targetCtx.drawImage(source, dx, dy, dw, dh);
    targetCtx.restore();
  }

  function drawCosmeticsOverlay(targetCtx, anchor) {
    const tone = MAKEUP_TONES[activeMakeupKey];
    if (!tone) return;
    const { cx, cy, rx, ry } = anchor;

    targetCtx.save();
    targetCtx.translate(cx, cy);
    targetCtx.rotate((cutTiltDeg * Math.PI) / 180);

    // Subtle soft cheek blush arches
    [-1, 1].forEach((side) => {
      const bx = side * rx * 0.44;
      const by = ry * 0.18;
      const grad = targetCtx.createRadialGradient(bx, by, rx * 0.04, bx, by, rx * 0.3);
      grad.addColorStop(0, tone.blush);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      targetCtx.globalCompositeOperation = 'multiply';
      targetCtx.fillStyle = grad;
      targetCtx.beginPath();
      targetCtx.arc(bx, by, rx * 0.3, 0, Math.PI * 2);
      targetCtx.fill();
    });

    // Sculpted soft velvet lip stain
    targetCtx.globalCompositeOperation = 'multiply';
    targetCtx.filter = 'blur(1.5px)';
    targetCtx.fillStyle = tone.lip;
    targetCtx.beginPath();
    targetCtx.moveTo(-rx * 0.23, ry * 0.44);
    targetCtx.quadraticCurveTo(-rx * 0.1, ry * 0.38, 0, ry * 0.42);
    targetCtx.quadraticCurveTo(rx * 0.1, ry * 0.38, rx * 0.23, ry * 0.44);
    targetCtx.quadraticCurveTo(0, ry * 0.56, -rx * 0.23, ry * 0.44);
    targetCtx.closePath();
    targetCtx.fill();
    targetCtx.restore();
  }

  function drawHairOrBeardOverlay(targetCtx, anchor) {
    if (activeCutKey === 'none') return;
    const shade = SHADES[activeShadeKey] || SHADES.espresso;
    const { cx, cy, rx, ry } = anchor;

    targetCtx.save();
    targetCtx.translate(cx, cy);
    targetCtx.rotate((cutTiltDeg * Math.PI) / 180);

    const grad = targetCtx.createLinearGradient(0, -ry * 1.15, 0, ry * 1.45);
    grad.addColorStop(0, shade.hi);
    grad.addColorStop(0.45, shade.mid);
    grad.addColorStop(1, shade.base);

    const drawVolumeShape = (pathFn, alpha, strokeAlpha) => {
      targetCtx.save();
      targetCtx.globalAlpha = alpha * 0.32;
      targetCtx.filter = 'blur(6px)';
      targetCtx.fillStyle = '#080608';
      targetCtx.beginPath();
      pathFn();
      targetCtx.fill();
      targetCtx.restore();

      targetCtx.save();
      targetCtx.globalAlpha = alpha;
      targetCtx.filter = 'blur(0.75px)';
      targetCtx.fillStyle = grad;
      targetCtx.beginPath();
      pathFn();
      targetCtx.fill();

      targetCtx.filter = 'none';
      targetCtx.strokeStyle = shade.hi;
      targetCtx.globalAlpha = strokeAlpha;
      targetCtx.lineWidth = Math.max(1.2, rx * 0.016);
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        targetCtx.beginPath();
        targetCtx.moveTo(i * rx * 0.14, -ry * 0.92);
        targetCtx.quadraticCurveTo(i * rx * 0.34, -ry * 0.1, i * rx * 0.44, ry * 0.46);
        targetCtx.stroke();
      }
      targetCtx.restore();
    };

    if (activeCutKey === 'layers') {
      drawVolumeShape(() => {
        targetCtx.moveTo(0, -ry * 1.05);
        targetCtx.bezierCurveTo(rx * 1.15, -ry * 1.02, rx * 1.5, ry * 0.46, rx * 1.16, ry * 1.4);
        targetCtx.quadraticCurveTo(rx * 0.85, ry * 0.96, rx * 0.82, ry * 0.15);
        targetCtx.bezierCurveTo(rx * 0.72, -ry * 0.56, rx * 0.28, -ry * 0.74, 0, -ry * 0.62);
        targetCtx.bezierCurveTo(-rx * 0.28, -ry * 0.74, -rx * 0.72, -ry * 0.56, -rx * 0.82, ry * 0.15);
        targetCtx.quadraticCurveTo(-rx * 0.85, ry * 0.96, -rx * 1.16, ry * 1.4);
        targetCtx.bezierCurveTo(-rx * 1.5, ry * 0.46, -rx * 1.15, -ry * 1.02, 0, -ry * 1.05);
        targetCtx.closePath();
      }, 0.87, 0.32);
    } else if (activeCutKey === 'bob') {
      drawVolumeShape(() => {
        targetCtx.moveTo(0, -ry * 0.98);
        targetCtx.bezierCurveTo(rx * 1.18, -ry * 0.95, rx * 1.28, ry * 0.42, rx * 0.92, ry * 0.68);
        targetCtx.lineTo(rx * 0.68, ry * 0.52);
        targetCtx.bezierCurveTo(rx * 0.82, -ry * 0.1, rx * 0.68, -ry * 0.62, 0, -ry * 0.64);
        targetCtx.bezierCurveTo(-rx * 0.68, -ry * 0.62, -rx * 0.82, -ry * 0.1, -rx * 0.68, ry * 0.52);
        targetCtx.lineTo(-rx * 0.92, ry * 0.68);
        targetCtx.bezierCurveTo(-rx * 1.28, ry * 0.42, -rx * 1.18, -ry * 0.95, 0, -ry * 0.98);
        targetCtx.closePath();
      }, 0.9, 0.36);
    } else if (activeCutKey === 'bangs') {
      drawVolumeShape(() => {
        targetCtx.moveTo(0, -ry * 1.04);
        targetCtx.bezierCurveTo(rx * 1.12, -ry * 1.0, rx * 1.38, ry * 0.38, rx * 1.05, ry * 1.18);
        targetCtx.quadraticCurveTo(rx * 0.78, ry * 0.75, rx * 0.78, ry * 0.05);
        targetCtx.bezierCurveTo(rx * 0.55, -ry * 0.35, rx * 0.16, -ry * 0.42, 0, -ry * 0.54);
        targetCtx.bezierCurveTo(-rx * 0.16, -ry * 0.42, -rx * 0.55, -ry * 0.35, -rx * 0.78, ry * 0.05);
        targetCtx.quadraticCurveTo(-rx * 0.78, ry * 0.75, -rx * 1.05, ry * 1.18);
        targetCtx.bezierCurveTo(-rx * 1.38, ry * 0.38, -rx * 1.12, -ry * 1.0, 0, -ry * 1.04);
        targetCtx.closePath();
      }, 0.85, 0.3);
    } else if (activeCutKey === 'crop') {
      drawVolumeShape(() => {
        targetCtx.moveTo(0, -ry * 0.96);
        targetCtx.bezierCurveTo(rx * 0.98, -ry * 0.92, rx * 1.02, -ry * 0.28, rx * 0.84, -ry * 0.14);
        targetCtx.lineTo(rx * 0.74, -ry * 0.42);
        targetCtx.lineTo(rx * 0.45, -ry * 0.48);
        targetCtx.lineTo(rx * 0.22, -ry * 0.38);
        targetCtx.lineTo(0, -ry * 0.48);
        targetCtx.lineTo(-rx * 0.22, -ry * 0.38);
        targetCtx.lineTo(-rx * 0.45, -ry * 0.48);
        targetCtx.lineTo(-rx * 0.74, -ry * 0.42);
        targetCtx.lineTo(-rx * 0.84, -ry * 0.14);
        targetCtx.bezierCurveTo(-rx * 1.02, -ry * 0.28, -rx * 0.98, -ry * 0.92, 0, -ry * 0.96);
        targetCtx.closePath();
      }, 0.88, 0.24);
    } else if (activeCutKey === 'pomp') {
      drawVolumeShape(() => {
        targetCtx.moveTo(0, -ry * 1.18);
        targetCtx.bezierCurveTo(rx * 0.88, -ry * 1.15, rx * 1.04, -ry * 0.55, rx * 0.84, -ry * 0.22);
        targetCtx.quadraticCurveTo(rx * 0.56, -ry * 0.65, 0, -ry * 0.64);
        targetCtx.quadraticCurveTo(-rx * 0.56, -ry * 0.65, -rx * 0.84, -ry * 0.22);
        targetCtx.bezierCurveTo(-rx * 1.04, -ry * 0.55, -rx * 0.88, -ry * 1.15, 0, -ry * 1.18);
        targetCtx.closePath();
      }, 0.88, 0.3);
    } else if (activeCutKey === 'beard') {
      targetCtx.save();
      targetCtx.globalAlpha = 0.72;
      targetCtx.filter = 'blur(1.4px)';
      targetCtx.fillStyle = shade.base;
      targetCtx.beginPath();
      targetCtx.moveTo(-rx * 0.72, ry * 0.14);
      targetCtx.quadraticCurveTo(-rx * 0.76, ry * 0.86, 0, ry * 0.98);
      targetCtx.quadraticCurveTo(rx * 0.76, ry * 0.86, rx * 0.72, ry * 0.14);
      targetCtx.quadraticCurveTo(rx * 0.58, ry * 0.52, rx * 0.24, ry * 0.58);
      targetCtx.quadraticCurveTo(0, ry * 0.64, -rx * 0.24, ry * 0.58);
      targetCtx.quadraticCurveTo(-rx * 0.58, ry * 0.52, -rx * 0.72, ry * 0.14);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.beginPath();
      targetCtx.moveTo(-rx * 0.34, ry * 0.42);
      targetCtx.quadraticCurveTo(0, ry * 0.3, rx * 0.34, ry * 0.42);
      targetCtx.quadraticCurveTo(0, ry * 0.4, -rx * 0.34, ry * 0.42);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.restore();
    }

    targetCtx.restore();
  }

  function renderComposite(targetCtx, w, h, splitPct, nowMs) {
    const src =
      sourceMode === 'camera' && videoEl.readyState >= 2
        ? videoEl
        : sourceMode === 'upload' && uploadedImg
          ? uploadedImg
          : fallbackImg;

    const isMirror = sourceMode === 'camera';
    if (!src || (!(src instanceof HTMLVideoElement) && !src.complete)) return;

    const splitX = Math.round(w * splitPct);
    targetCtx.clearRect(0, 0, w, h);

    // BEFORE side
    if (splitX > 0) {
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(0, 0, splitX, h);
      targetCtx.clip();
      targetCtx.filter = 'none';
      drawCover(targetCtx, src, w, h, isMirror);
      targetCtx.restore();
    }

    // AFTER side
    if (splitX < w) {
      const preset = PRESETS[activePresetKey] || PRESETS.hydraboost;
      const light = LIGHTS[activeLightKey] || LIGHTS.sanctuary;
      const anchor = getFaceAnchor(w, h);

      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.rect(splitX, 0, w - splitX, h);
      targetCtx.clip();

      targetCtx.filter = preset.filter(intensity);
      drawCover(targetCtx, src, w, h, isMirror);
      targetCtx.filter = 'none';

      targetCtx.globalCompositeOperation = preset.blend;
      targetCtx.globalAlpha = intensity;
      targetCtx.fillStyle = preset.tint;
      targetCtx.fillRect(splitX, 0, w - splitX, h);

      const rad = targetCtx.createRadialGradient(anchor.cx, anchor.cy, w * 0.05, anchor.cx, anchor.cy, w * 0.55);
      rad.addColorStop(0, preset.glow);
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      targetCtx.globalCompositeOperation = 'screen';
      targetCtx.fillStyle = rad;
      targetCtx.fillRect(splitX, 0, w - splitX, h);

      drawCosmeticsOverlay(targetCtx, anchor);
      drawHairOrBeardOverlay(targetCtx, anchor);

      // Lighting Halo
      if (light.ring) {
        const halo = targetCtx.createRadialGradient(w * 0.5, h * 0.42, w * 0.2, w * 0.5, h * 0.42, w * 0.72);
        halo.addColorStop(0, light.tint);
        halo.addColorStop(1, light.edge);
        targetCtx.fillStyle = halo;
        targetCtx.fillRect(splitX, 0, w - splitX, h);
      } else if (activeLightKey !== 'off') {
        targetCtx.fillStyle = light.tint;
        targetCtx.fillRect(splitX, 0, w - splitX, h);
      }

      // Optional Sparkle Aura Glints
      if (sparklesOn) {
        const t = (nowMs || performance.now()) * 0.003;
        targetCtx.fillStyle = '#E8D5B5';
        for (const sp of auraSparkles) {
          const sx = sp.x * w;
          if (sx < splitX) continue;
          const sy = sp.y * h;
          const pulse = (0.5 + 0.5 * Math.sin(t + sp.phase)) * sp.size;
          targetCtx.globalAlpha = 0.75;
          targetCtx.beginPath();
          targetCtx.arc(sx, sy, Math.max(1.2, pulse * 0.35), 0, Math.PI * 2);
          targetCtx.fill();
        }
      }

      targetCtx.restore();
    }
  }

  function renderFrame(nowMs) {
    renderComposite(ctx, canvas.width, canvas.height, splitRatio, nowMs);
    window.requestAnimationFrame(renderFrame);
  }

  function pointerDistance(pts) {
    const [a, b] = pts;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (dragMode === 'fit' && activePointers.size === 2) {
      pinchStartDist = pointerDistance(Array.from(activePointers.values()));
      pinchStartScale = cutScale;
      return;
    }

    const rect = stage.getBoundingClientRect();
    if (dragMode === 'split') {
      const raw = (e.clientX - rect.left) / Math.max(1, rect.width);
      splitRatio = Math.max(0.05, Math.min(0.95, raw));
      splitLine.style.left = `${(splitRatio * 100).toFixed(1)}%`;
    } else {
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      baseOffsetX = cutOffsetX;
      baseOffsetY = cutOffsetY;
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (dragMode === 'fit' && activePointers.size === 2 && pinchStartDist > 10) {
      const dist = pointerDistance(Array.from(activePointers.values()));
      cutScale = Math.max(0.65, Math.min(1.45, pinchStartScale * (dist / pinchStartDist)));
      const scaleSlider = document.getElementById('cut-scale');
      const scaleVal = document.getElementById('cut-scale-val');
      if (scaleSlider) scaleSlider.value = String(Math.round(cutScale * 100));
      if (scaleVal) scaleVal.textContent = `${Math.round(cutScale * 100)}%`;
      return;
    }

    const rect = stage.getBoundingClientRect();
    if (dragMode === 'split') {
      const raw = (e.clientX - rect.left) / Math.max(1, rect.width);
      splitRatio = Math.max(0.05, Math.min(0.95, raw));
      splitLine.style.left = `${(splitRatio * 100).toFixed(1)}%`;
    } else if (activePointers.size === 1) {
      cutOffsetX = Math.max(-0.28, Math.min(0.28, baseOffsetX + (e.clientX - dragStartX) / Math.max(1, rect.width)));
      cutOffsetY = Math.max(-0.28, Math.min(0.28, baseOffsetY + (e.clientY - dragStartY) / Math.max(1, rect.height)));
      const ySlider = document.getElementById('cut-y');
      const yVal = document.getElementById('cut-y-val');
      if (ySlider) ySlider.value = String(Math.round(cutOffsetY * 100));
      if (yVal) yVal.textContent = `${Math.round(cutOffsetY * 100)}%`;
    }
  });

  const releasePointer = (e) => { activePointers.delete(e.pointerId); };
  stage.addEventListener('pointerup', releasePointer);
  stage.addEventListener('pointercancel', releasePointer);

  // Drag Mode Toggles
  const modeSplitBtn = document.getElementById('mode-split');
  const modeFitBtn = document.getElementById('mode-fit');
  const setDragMode = (m) => {
    dragMode = m;
    modeSplitBtn.classList.toggle('active', m === 'split');
    modeFitBtn.classList.toggle('active', m === 'fit');
    statusEl.textContent =
      m === 'split'
        ? 'Split View: slide left/right across the mirror to compare Before & After.'
        : 'Fit Mode: drag 1 finger to move cut, or pinch with 2 fingers to resize!';
  };
  modeSplitBtn.addEventListener('click', () => setDragMode('split'));
  modeFitBtn.addEventListener('click', () => setDragMode('fit'));

  // Guide & Reset Buttons
  document.getElementById('btn-toggle-guide').addEventListener('click', (e) => {
    faceGuide.classList.toggle('hidden-guide');
    e.currentTarget.classList.toggle('active', !faceGuide.classList.contains('hidden-guide'));
  });
  document.getElementById('btn-reset-fit').addEventListener('click', () => {
    cutScale = 1.0;
    cutOffsetX = 0;
    cutOffsetY = 0;
    cutTiltDeg = 0;
    document.getElementById('cut-scale').value = '100';
    document.getElementById('cut-scale-val').textContent = '100%';
    document.getElementById('cut-y').value = '0';
    document.getElementById('cut-y-val').textContent = '0%';
    document.getElementById('cut-tilt').value = '0';
    document.getElementById('cut-tilt-val').textContent = '0°';
  });

  // Tabs switching
  document.querySelectorAll('.ar-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-tab') || 'haircuts';
      document.querySelectorAll('.ar-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('tab-haircuts').hidden = target !== 'haircuts';
      document.getElementById('tab-glow').hidden = target !== 'glow';
      document.getElementById('tab-lighting').hidden = target !== 'lighting';
    });
  });

  document.querySelectorAll('[data-cut]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCutKey = btn.getAttribute('data-cut') || 'none';
      document.querySelectorAll('[data-cut]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updateBadge();
    });
  });

  document.querySelectorAll('[data-shade]').forEach((dot) => {
    dot.addEventListener('click', () => {
      activeShadeKey = dot.getAttribute('data-shade') || 'espresso';
      document.querySelectorAll('[data-shade]').forEach((d) => d.classList.remove('active'));
      dot.classList.add('active');
      if (shadeLabelEl && SHADES[activeShadeKey]) shadeLabelEl.textContent = SHADES[activeShadeKey].label;
      updateBadge();
    });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activePresetKey = btn.getAttribute('data-preset') || 'hydraboost';
      document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updateBadge();
    });
  });

  document.querySelectorAll('[data-makeup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMakeupKey = btn.getAttribute('data-makeup') || 'off';
      document.querySelectorAll('[data-makeup]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  document.querySelectorAll('[data-light]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeLightKey = btn.getAttribute('data-light') || 'sanctuary';
      document.querySelectorAll('[data-light]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  document.getElementById('btn-aura-sparkle').addEventListener('click', (e) => {
    sparklesOn = !sparklesOn;
    e.currentTarget.classList.toggle('active', sparklesOn);
    e.currentTarget.textContent = sparklesOn
      ? '✨ Sanctuary Aura Sparkles (Active)'
      : '✨ Toggle Sanctuary Aura Sparkles (Off)';
  });

  // Sliders
  document.getElementById('cut-scale').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    cutScale = val / 100;
    document.getElementById('cut-scale-val').textContent = `${val}%`;
  });
  document.getElementById('cut-y').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    cutOffsetY = val / 100;
    document.getElementById('cut-y-val').textContent = `${val}%`;
  });
  document.getElementById('cut-tilt').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    cutTiltDeg = val;
    document.getElementById('cut-tilt-val').textContent = `${val}°`;
  });
  document.getElementById('ar-intensity').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    intensity = val / 100;
    document.getElementById('ar-intensity-val').textContent = `${val}%`;
  });

  // Surprise Me
  document.getElementById('btn-surprise').addEventListener('click', () => {
    const cutKeys = Object.keys(HAIRCUTS).filter((k) => k !== 'none');
    const shadeKeys = Object.keys(SHADES);
    const glowKeys = Object.keys(PRESETS);
    activeCutKey = cutKeys[Math.floor(Math.random() * cutKeys.length)];
    activeShadeKey = shadeKeys[Math.floor(Math.random() * shadeKeys.length)];
    activePresetKey = glowKeys[Math.floor(Math.random() * glowKeys.length)];

    document.querySelectorAll('[data-cut]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-cut') === activeCutKey));
    document.querySelectorAll('[data-shade]').forEach((d) => d.classList.toggle('active', d.getAttribute('data-shade') === activeShadeKey));
    document.querySelectorAll('[data-preset]').forEach((p) => p.classList.toggle('active', p.getAttribute('data-preset') === activePresetKey));
    if (shadeLabelEl && SHADES[activeShadeKey]) shadeLabelEl.textContent = SHADES[activeShadeKey].label;
    updateBadge();
    statusEl.textContent = `Try this look: ${HAIRCUTS[activeCutKey].label} (${SHADES[activeShadeKey].label}) + ${PRESETS[activePresetKey].label}!`;
  });

  // Live Camera & Upload
  document.getElementById('btn-live-cam').addEventListener('click', async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      statusEl.textContent = 'Live camera requires HTTPS. Tap "Upload Selfie" to try on your own photo.';
      return;
    }
    try {
      if (activeStream) activeStream.getTracks().forEach((t) => t.stop());
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      videoEl.srcObject = activeStream;
      await videoEl.play();
      sourceMode = 'camera';
      faceGuide.classList.remove('hidden-guide');
      statusEl.textContent = 'Camera Active — align face inside oval, then use Fit & Pinch Hair!';
    } catch {
      statusEl.textContent = 'Camera blocked or unavailable — tap "Upload Selfie" instead.';
    }
  });

  document.getElementById('ar-upload').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        uploadedImg = img;
        sourceMode = 'upload';
        statusEl.textContent = 'Selfie loaded — tap "Fit & Pinch Hair" to align cut & tilt.';
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

  function downloadCard(mode) {
    const out = document.createElement('canvas');
    const pw = mode === 'duo' ? 1240 : 900;
    const ph = mode === 'duo' ? 1060 : 1320;
    out.width = pw;
    out.height = ph;
    const octx = out.getContext('2d');

    octx.fillStyle = '#FBF9F5';
    octx.fillRect(0, 0, pw, ph);
    octx.strokeStyle = '#C5B393';
    octx.lineWidth = 4;
    octx.strokeRect(24, 24, pw - 48, ph - 48);

    if (mode === 'duo') {
      const leftC = document.createElement('canvas');
      leftC.width = 540;
      leftC.height = 720;
      renderComposite(leftC.getContext('2d'), leftC.width, leftC.height, 1.0, performance.now());
      const rightC = document.createElement('canvas');
      rightC.width = 540;
      rightC.height = 720;
      renderComposite(rightC.getContext('2d'), rightC.width, rightC.height, 0.0, performance.now());
      octx.drawImage(leftC, 54, 54);
      octx.drawImage(rightC, 646, 54);
      octx.fillStyle = '#18224B';
      octx.font = '600 18px sans-serif';
      octx.fillText('BEFORE', 54, 804);
      octx.fillText('AFTER · NOVA STUDIO AR', 646, 804);
      octx.font = '400 38px Georgia, serif';
      octx.fillText('N O V A   S T U D I O   L U C K N O W', 54, 900);
      octx.fillStyle = '#9B7B49';
      octx.font = '600 20px sans-serif';
      const cutLabel = HAIRCUTS[activeCutKey]?.label || 'Original';
      octx.fillText(`${cutLabel.toUpperCase()} · ${SHADES[activeShadeKey].label.toUpperCase()} · ${PRESETS[activePresetKey].label.toUpperCase()}`, 54, 944);
    } else {
      const frameC = document.createElement('canvas');
      frameC.width = 804;
      frameC.height = 1072;
      renderComposite(frameC.getContext('2d'), frameC.width, frameC.height, splitRatio, performance.now());
      octx.drawImage(frameC, 48, 48);
      const sx = 48 + Math.round(804 * splitRatio);
      octx.fillStyle = '#E8D5B5';
      octx.fillRect(sx - 1, 48, 2, 1072);
      octx.fillStyle = '#18224B';
      octx.font = '400 38px Georgia, serif';
      octx.fillText('N O V A   S T U D I O', 52, 1185);
      octx.fillStyle = '#9B7B49';
      octx.font = '600 20px sans-serif';
      octx.fillText(`${HAIRCUTS[activeCutKey].label.toUpperCase()} · ${SHADES[activeShadeKey].label.toUpperCase()}`, 52, 1226);
      octx.fillStyle = '#464E6B';
      octx.font = '400 18px sans-serif';
      octx.fillText('Kingship by Kahlon · Sector 16, Vrindavan Colony, Lucknow', 52, 1262);
    }

    const link = document.createElement('a');
    link.download = `nova-${mode}-${activeCutKey}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    statusEl.textContent = mode === 'duo' ? 'Saved Before | After Side-by-Side Card PNG!' : 'Saved Split Polaroid PNG!';
  }

  document.getElementById('btn-export-split').addEventListener('click', () => downloadCard('split'));
  document.getElementById('btn-export-duo').addEventListener('click', () => downloadCard('duo'));

  // Direct Airtable Booking
  document.getElementById('ar-book-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('ar-book-btn');
    const msgEl = document.getElementById('ar-book-msg');
    const guestName = document.getElementById('ar-guest-name').value.trim();
    const rawPhone = document.getElementById('ar-guest-phone').value.trim();
    const phoneCheck = window.NOVA_QR.formatIndianPhone(rawPhone);

    msgEl.hidden = false;
    if (!guestName) {
      msgEl.style.color = 'var(--crimson)';
      msgEl.textContent = 'Please enter your name.';
      return;
    }
    if (!phoneCheck.valid) {
      msgEl.style.color = 'var(--crimson)';
      msgEl.textContent = 'Please enter a valid 10-digit mobile number.';
      return;
    }

    const cutName = HAIRCUTS[activeCutKey]?.label || 'Consultation';
    const shadeName = SHADES[activeShadeKey]?.label || '';
    const glowName = PRESETS[activePresetKey]?.label || '';

    btn.disabled = true;
    btn.textContent = 'Saving Style to Desk...';
    const res = await window.NOVA_QR.submitLead(
      {
        referenceCode: `NOVA-AR-${Math.floor(1000 + Math.random() * 9000)}`,
        clientName: guestName,
        clientPhone: phoneCheck.formatted,
        ritualName: activeCutKey === 'none' ? PRESETS[activePresetKey].ritual : `${cutName} (${shadeName})`,
        notes: `AR Selection — Cut: ${cutName}, Shade: ${shadeName}, Glow: ${glowName}, Makeup: ${activeMakeupKey}`,
        status: 'confirmed_on_site',
      },
      startedAt
    );

    btn.disabled = false;
    btn.textContent = 'Lock Style for My Chair →';
    if (res.ok) {
      msgEl.style.color = 'var(--green)';
      msgEl.textContent = `Style locked for ${guestName}! Your NOVA stylist can view exact details.`;
    } else {
      msgEl.style.color = 'var(--crimson)';
      msgEl.textContent = res.error || 'Could not reach server. Please tell reception directly.';
    }
  });

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  updateBadge();
  window.requestAnimationFrame(renderFrame);
})();
