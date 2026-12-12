(() => {
  const SUITES = [
    {
      eyebrow: 'Suite 01 · Main Floor',
      title: 'Main Styling Island',
      ritual: 'Styling Island Session (Haircut / Blowout)',
      desc: 'Bespoke double-sided styling stations with quilted camel chairs, fresh florals, and bright portrait lighting.',
      src: '/images/salon-styling-lounge.jpg',
      portals: [
        { target: 3, x: '50%', y: '19%', align: '-50%', label: 'Chandelier', icon: '↑' },
        { target: 1, x: '93%', y: '56%', align: '-100%', label: 'Wash Arch', icon: '→' },
        { target: 2, x: '7%', y: '58%', align: '0%', label: 'Pedicure', icon: '↙' },
      ],
    },
    {
      eyebrow: 'Suite 02 · Hydro Therapy',
      title: 'Hair Spa & Wash Lounge',
      ritual: 'Keratin & Mist Hydro Wash Session',
      desc: 'Deep-reclining camel leather wash lounge with overhead mist processor and backlit botanical formulas.',
      src: '/images/salon-wash-suite.jpg',
      portals: [
        { target: 0, x: '7%', y: '48%', align: '0%', label: 'Styling Island', icon: '←' },
        { target: 2, x: '93%', y: '46%', align: '-100%', label: 'Pedicure', icon: '→' },
      ],
    },
    {
      eyebrow: 'Suite 03 · Nail & Foot Care',
      title: 'Private Pedicure Throne',
      ritual: 'Pedicure & Gel Nail Artistry',
      desc: 'Plush ergonomic pedicure throne built for calm mineral foot rituals and breathable gel manicures.',
      src: '/images/salon-pedicure-suite.jpg',
      portals: [
        { target: 0, x: '93%', y: '44%', align: '-100%', label: 'Main Studio', icon: '→' },
        { target: 1, x: '7%', y: '44%', align: '0%', label: 'Wash Lounge', icon: '←' },
      ],
    },
    {
      eyebrow: 'Suite 04 · Architecture',
      title: 'Crescent Cove & Chandelier',
      ritual: 'Bridal & Private Studio Consultation',
      desc: 'Warm crystal chandelier inside sculpted blue crescent cove ceiling over fluted timber wall panels.',
      src: '/images/salon-chandelier.jpg',
      portals: [
        { target: 0, x: '50%', y: '60%', align: '-50%', label: 'Main Floor', icon: '↓' },
        { target: 1, x: '93%', y: '50%', align: '-100%', label: 'Wash Arch', icon: '→' },
      ],
    },
  ];

  const startedAt = Date.now();
  const stage = document.getElementById('vr-stage');
  const roomView = document.getElementById('vr-room-view');
  const atriumView = document.getElementById('vr-atrium-view');
  const scene = document.getElementById('vr-scene');
  const photo = document.getElementById('vr-photo');
  const portalsEl = document.getElementById('vr-portals');
  const eyebrow = document.getElementById('vr-suite-eyebrow');
  const title = document.getElementById('vr-suite-title');
  const desc = document.getElementById('vr-suite-desc');
  const compassEl = document.getElementById('vr-compass');
  const hint = document.getElementById('vr-hint');
  const cylinder = document.getElementById('vr-cylinder');
  const pCanvas = document.getElementById('vr-particles');
  const pCtx = pCanvas.getContext('2d');

  const btnModeRoom = document.getElementById('btn-mode-room');
  const btnModeOrbit = document.getElementById('btn-mode-orbit');
  const btnGyro = document.getElementById('btn-gyro');
  const btnFs = document.getElementById('btn-fs');
  const btnExitFs = document.getElementById('btn-exit-fs');

  let viewMode = 'room'; // 'room' | 'orbit'
  let activeSuiteIndex = 0;
  let panX = 0;
  let panY = 0;
  let orbitAngle = 0;
  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let gyroEnabled = false;
  let isDiving = false;

  // Gentle ambient warm light dust motes (60fps)
  const motes = Array.from({ length: 24 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 1 + Math.random() * 2.2,
    vy: 0.0004 + Math.random() * 0.0007,
    vx: (Math.random() - 0.5) * 0.0004,
    alpha: 0.25 + Math.random() * 0.45,
  }));

  function resizeParticleCanvas() {
    const rect = stage.getBoundingClientRect();
    pCanvas.width = Math.max(300, Math.round(rect.width));
    pCanvas.height = Math.max(300, Math.round(rect.height));
  }

  function animateScene(nowMs) {
    // 1. Dust motes inside room view
    if (viewMode === 'room' && pCtx) {
      const w = pCanvas.width;
      const h = pCanvas.height;
      pCtx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.y -= m.vy;
        m.x += m.vx + Math.sin(nowMs * 0.001 + m.y * 8) * 0.00018;
        if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
        if (m.x < 0) m.x = 1;
        if (m.x > 1) m.x = 0;
        pCtx.fillStyle = `rgba(232, 213, 181, ${m.alpha})`;
        pCtx.beginPath();
        pCtx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
        pCtx.fill();
      }
    }

    // 2. Smooth idle drift in Orbit Mode when not dragging or tilted
    if (viewMode === 'orbit' && !isDragging && !gyroEnabled) {
      orbitAngle = (orbitAngle + 0.16) % 360;
      applyOrbitTransform();
    }

    window.requestAnimationFrame(animateScene);
  }

  function updateCompass(deg, label) {
    const cleanDeg = ((Math.round(deg) % 360) + 360) % 360;
    compassEl.textContent = `${cleanDeg}° · ${label}`;
  }

  function applyRoomTransform(x, y) {
    if (isDiving) return;
    const cx = Math.max(-7, Math.min(7, x));
    const cy = Math.max(-5, Math.min(5, y));
    scene.style.transform = `translate3d(${cx}%, ${cy}%, 0) rotateY(${(-cx * 0.9).toFixed(2)}deg) rotateX(${(cy * 0.75).toFixed(2)}deg) scale(1.04)`;
    const suiteBaseAngle = activeSuiteIndex * 90;
    updateCompass(suiteBaseAngle + cx * 4, SUITES[activeSuiteIndex].title);
  }

  function applyOrbitTransform() {
    const zOffset = window.innerWidth <= 520 ? -240 : -290;
    cylinder.style.transform = `translateZ(${zOffset}px) rotateX(-4deg) rotateY(${orbitAngle.toFixed(2)}deg)`;
    const nearestIdx = Math.round((((-orbitAngle % 360) + 360) % 360) / 90) % 4;
    updateCompass(-orbitAngle, `${SUITES[nearestIdx].title} (360° Orbit)`);
  }

  function buildAtriumCylinder() {
    const radius = window.innerWidth <= 520 ? 185 : 225;
    cylinder.innerHTML = SUITES.map((s, idx) => {
      const deg = idx * 90;
      return `
        <div class="vr-face" data-face="${idx}" style="transform: rotateY(${deg}deg) translateZ(${radius}px);">
          <img src="${s.src}" alt="${s.title}" />
          <div class="vr-face-cap">
            <span class="eyebrow" style="color:var(--gold-light);font-size:8.5px;">Suite 0${idx + 1}</span>
            <div class="font-editorial" style="font-size:15px;">${s.title}</div>
          </div>
        </div>
      `;
    }).join('');

    cylinder.querySelectorAll('.vr-face').forEach((face) => {
      face.addEventListener('click', () => {
        const idx = Number(face.getAttribute('data-face') || '0');
        setViewMode('room');
        selectSuite(idx, false);
      });
    });
    applyOrbitTransform();
  }

  function renderPortals(index) {
    const suite = SUITES[index] || SUITES[0];
    portalsEl.innerHTML = suite.portals
      .map(
        (p) => `
          <button
            type="button"
            class="vr-portal"
            data-target="${p.target}"
            style="left:${p.x};top:${p.y};transform:translate(${p.align || '-50%'},-50%);"
          >
            <span class="vr-portal-dot">${p.icon}</span>
            <span>${p.label}</span>
          </button>
        `
      )
      .join('');

    portalsEl.querySelectorAll('.vr-portal').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const target = Number(btn.getAttribute('data-target') || '0');
        selectSuite(target, true);
      });
    });
  }

  function selectSuite(index, animateDive) {
    activeSuiteIndex = index;
    const suite = SUITES[index] || SUITES[0];
    document.querySelectorAll('.vr-tab').forEach((t, idx) => {
      t.classList.toggle('active', idx === index);
    });

    const applyNewRoom = () => {
      photo.src = suite.src;
      photo.alt = suite.title;
      eyebrow.textContent = suite.eyebrow;
      title.textContent = suite.title;
      desc.textContent = suite.desc;
      panX = 0;
      panY = 0;
      renderPortals(index);
      scene.classList.remove('diving');
      isDiving = false;
      applyRoomTransform(0, 0);
    };

    if (animateDive && !isDiving) {
      isDiving = true;
      scene.classList.add('diving');
      window.setTimeout(applyNewRoom, 280);
    } else {
      applyNewRoom();
    }
  }

  function setViewMode(mode) {
    viewMode = mode;
    btnModeRoom.classList.toggle('active', mode === 'room');
    btnModeOrbit.classList.toggle('active', mode === 'orbit');
    roomView.hidden = mode !== 'room';
    atriumView.hidden = mode !== 'orbit';
    if (mode === 'orbit') {
      buildAtriumCylinder();
      hint.textContent = 'Drag left or right to spin 360° around all 4 suites — tap any room panel to enter.';
    } else {
      applyRoomTransform(panX, panY);
      hint.textContent = 'Tap any glowing doorway portal inside the room to step straight into that suite.';
    }
  }

  btnModeRoom.addEventListener('click', () => setViewMode('room'));
  btnModeOrbit.addEventListener('click', () => setViewMode('orbit'));

  document.querySelectorAll('.vr-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const idx = Number(tab.getAttribute('data-suite') || '0');
      if (viewMode === 'orbit') {
        orbitAngle = -idx * 90;
        applyOrbitTransform();
      } else {
        selectSuite(idx, true);
      }
    });
  });

  stage.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && (e.target.closest('.vr-portal') || e.target.closest('.vr-face') || e.target.closest('.vr-exit-fs'))) {
      return;
    }
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dxPx = e.clientX - startX;
    const dyPx = e.clientY - startY;
    startX = e.clientX;
    startY = e.clientY;

    if (viewMode === 'orbit') {
      orbitAngle += (dxPx / Math.max(1, stage.clientWidth)) * 180;
      applyOrbitTransform();
    } else {
      panX = Math.max(-7, Math.min(7, panX + (dxPx / Math.max(1, stage.clientWidth)) * 16));
      panY = Math.max(-5, Math.min(5, panY + (dyPx / Math.max(1, stage.clientHeight)) * 12));
      applyRoomTransform(panX, panY);
    }
  });

  stage.addEventListener('pointerup', () => { isDragging = false; });
  stage.addEventListener('pointercancel', () => { isDragging = false; });

  function handleOrientation(ev) {
    if (!gyroEnabled || isDragging) return;
    const gamma = Number(ev.gamma || 0);
    const beta = Number(ev.beta || 45) - 45;
    if (viewMode === 'orbit') {
      orbitAngle = -activeSuiteIndex * 90 + gamma * 2.2;
      applyOrbitTransform();
    } else {
      applyRoomTransform(gamma * 0.22, beta * 0.16);
    }
  }

  btnGyro.addEventListener('click', async () => {
    try {
      if (
        typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function'
      ) {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') {
          hint.textContent = 'Motion permission declined — drag smoothly across the room instead.';
          return;
        }
      }
      gyroEnabled = !gyroEnabled;
      btnGyro.classList.toggle('active', gyroEnabled);
      btnGyro.textContent = gyroEnabled ? 'Gyroscope On' : 'Gyroscope';
      hint.textContent = gyroEnabled
        ? 'Tilt your phone gently left, right, up, or down to look around inside the studio.'
        : 'Drag across the room or tap doorway portals to explore suites.';
      window.addEventListener('deviceorientation', handleOrientation);
    } catch {
      hint.textContent = 'Gyroscope unavailable on desktop — drag smoothly with mouse or use 360° Atrium Spin.';
    }
  });

  function toggleFullscreen(forceExit) {
    const activeFs = forceExit === true ? false : !stage.classList.contains('is-fullscreen');
    stage.classList.toggle('is-fullscreen', activeFs);
    if (activeFs && stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    } else if (!activeFs && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    window.setTimeout(() => {
      resizeParticleCanvas();
      if (viewMode === 'orbit') buildAtriumCylinder();
    }, 60);
  }

  btnFs.addEventListener('click', () => toggleFullscreen());
  btnExitFs.addEventListener('click', () => toggleFullscreen(true));
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) {
      stage.classList.remove('is-fullscreen');
      resizeParticleCanvas();
    }
  });

  // Direct Airtable Chair Reservation from Tour
  document.getElementById('tour-book-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('tour-submit');
    const msgEl = document.getElementById('tour-msg');
    const guestName = document.getElementById('tour-name').value.trim();
    const rawPhone = document.getElementById('tour-phone').value.trim();
    const phoneCheck = window.NOVA_QR.formatIndianPhone(rawPhone);
    const activeSuite = SUITES[activeSuiteIndex] || SUITES[0];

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

    const ref = `NOVA-VR-${Math.floor(1000 + Math.random() * 9000)}`;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Reserving Suite...';
    const res = await window.NOVA_QR.submitLead(
      {
        referenceCode: ref,
        clientName: guestName,
        clientPhone: phoneCheck.formatted,
        ritualName: activeSuite.ritual,
        notes: `Reserved directly inside 360° Studio Tour (${activeSuite.title})`,
        status: 'confirmed_on_site',
      },
      startedAt
    );

    submitBtn.disabled = false;
    submitBtn.textContent = 'Reserve Suite Chair at Desk →';
    if (res.ok) {
      msgEl.style.color = 'var(--green)';
      msgEl.textContent = `Chair reserved in ${activeSuite.title} (Ref ${ref})! Saved quietly at reception.`;
    } else {
      msgEl.style.color = 'var(--crimson)';
      msgEl.textContent = res.error || 'Could not reach server. Please inform reception directly.';
    }
  });

  window.addEventListener('resize', () => {
    resizeParticleCanvas();
    if (viewMode === 'orbit') buildAtriumCylinder();
  });

  resizeParticleCanvas();
  renderPortals(0);
  applyRoomTransform(0, 0);
  window.requestAnimationFrame(animateScene);
})();
