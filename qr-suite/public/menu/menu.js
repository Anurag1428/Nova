(() => {
  const RITUALS = [
    {
      cat: 'facials',
      catLabel: 'Facials & Skin',
      name: 'O3+ Professional Facial',
      duration: '60 min',
      image: '/images/service-facial.jpg',
      summary: 'Targeted glow architecture using multi-stage O3+ botanical enzymes and lymphatic massage.',
      includes: ['Deep Enzyme Cleanse', 'Custom Peel', 'Glass-Skin Mask'],
    },
    {
      cat: 'facials',
      catLabel: 'Facials & Skin',
      name: 'HydraBoost Skin Therapy',
      duration: '50 min',
      image: '/images/service-consultation.jpg',
      summary: 'Non-invasive hydro-infusion saturating fatigued skin with hyaluronic and peptide serums.',
      includes: ['Vortex Exfoliation', 'Peptide Infusion', 'Cooling Cryo Finish'],
    },
    {
      cat: 'facials',
      catLabel: 'Facials & Skin',
      name: 'Casmara & Kanpeki Protocols',
      duration: '60 min',
      image: '/images/service-facial.jpg',
      summary: 'Sculpting peel-off algae masks and Japanese barrier restoration tailored for pre-event calm.',
      includes: ['Barrier Diagnostic', 'Peel-Off Algae Matrix', 'Shoulder Calm Massage'],
    },
    {
      cat: 'hair',
      catLabel: 'Hair & Men’s Craft',
      name: 'Keratin & Hair Botox Therapy',
      duration: '90–120 min',
      image: '/images/salon-wash-suite.jpg',
      summary: 'Frizz-eliminating silk alignment inside our reclined wash lounge with ultrasonic mist hydration.',
      includes: ['Silk Protein Infusion', 'Mist Hydration', 'Heat-Seal Blowout'],
    },
    {
      cat: 'hair',
      catLabel: 'Hair & Men’s Craft',
      name: 'Precision Haircut & Men’s Grooming',
      duration: '45 min',
      image: '/images/salon-styling-lounge.jpg',
      summary: 'Architectural cuts, clean fades, royal towel beard styling, and detox scalp wash.',
      includes: ['Consultation', 'Precision Cut / Taper', 'Revitalizing Scalp Wash'],
    },
    {
      cat: 'nails',
      catLabel: 'Nails & Spa',
      name: 'Pedicure Throne & Gel Nail Artistry',
      duration: '60 min',
      image: '/images/salon-pedicure-suite.jpg',
      summary: 'Cuticle-safe natural nail extensions, French overlays, and warm mineral foot soak.',
      includes: ['Cuticle Detailing', 'Mineral Soak', 'Breathable Gel Finish'],
    },
    {
      cat: 'makeup',
      catLabel: 'Bridal & Makeup',
      name: 'NOVA Luminous Bridal & Party Artistry',
      duration: '90 min',
      image: '/images/service-makeup.jpg',
      summary: 'Skin-first bridal & editorial makeup designed for photography without heavy caking.',
      includes: ['Hydration Primer Prep', 'Dimension Sculpting', '16-Hr Veil Setting'],
    },
    {
      cat: 'consultations',
      catLabel: 'Consultations',
      name: 'One-on-One Skin & Bridal Trial Direction',
      duration: '30 min',
      image: '/images/salon-chandelier.jpg',
      summary: 'Private roadmap planning for upcoming weddings, hair color transitions, or acne recovery.',
      includes: ['Undertone Analysis', 'Routine Mapping', 'Trial Scheduling'],
    },
  ];

  const startedAt = Date.now();
  const grid = document.getElementById('ritual-grid');
  const selectedInput = document.getElementById('menu-selected-ritual');
  let activeCat = 'all';
  let selectedName = 'O3+ Professional Facial (60 min)';

  function renderCards() {
    const items = activeCat === 'all' ? RITUALS : RITUALS.filter((r) => r.cat === activeCat);
    grid.innerHTML = items
      .map((item) => {
        const val = `${item.name} (${item.duration})`;
        const isSel = selectedName === val;
        const tagsHtml = item.includes
          .map((t) => `<span class="ritual-tag">${t}</span>`)
          .join('');
        return `
          <article class="ritual-card${isSel ? ' selected' : ''}">
            <img class="ritual-media" src="${item.image}" alt="${item.name}" loading="lazy" />
            <div class="ritual-body">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline;">
                <span class="eyebrow">${item.catLabel}</span>
                <span class="font-mono" style="font-size:11px;color:rgba(24,34,75,0.62);">${item.duration}</span>
              </div>
              <h3 class="font-editorial" style="font-size:21px;margin:2px 0;">${item.name}</h3>
              <p style="margin:0;font-size:12.5px;color:rgba(24,34,75,0.74);flex:1;">${item.summary}</p>
              <div class="ritual-tags">${tagsHtml}</div>
              <button
                type="button"
                class="btn-secondary pick-ritual"
                data-val="${val.replace(/"/g, '&quot;')}"
                style="margin-top:8px;width:100%;"
              >
                ${isSel ? '✓ Selected Below' : 'Reserve This Ritual →'}
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('.pick-ritual').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedName = btn.getAttribute('data-val') || selectedName;
        if (selectedInput) selectedInput.value = selectedName;
        renderCards();
        document.getElementById('reserve-box').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  document.querySelectorAll('#cat-strip button').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.getAttribute('data-cat') || 'all';
      document.querySelectorAll('#cat-strip button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderCards();
    });
  });

  document.getElementById('menu-book-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('menu-submit');
    const msgEl = document.getElementById('menu-msg');
    const guestName = document.getElementById('menu-name').value.trim();
    const rawPhone = document.getElementById('menu-phone').value.trim();
    const prefTime = document.getElementById('menu-time').value;
    const note = document.getElementById('menu-note').value.trim();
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

    const ref = `NOVA-MN-${Math.floor(1000 + Math.random() * 9000)}`;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving to Reception Registry...';

    const res = await window.NOVA_QR.submitLead(
      {
        referenceCode: ref,
        clientName: guestName,
        clientPhone: phoneCheck.formatted,
        ritualName: selectedName,
        preferredTime: prefTime,
        notes: note || 'Requested via QR 01 Interactive Sanctuary Menu',
        status: 'confirmed_on_site',
      },
      startedAt
    );

    submitBtn.disabled = false;
    submitBtn.textContent = 'Confirm in Reception Registry →';
    if (res.ok) {
      msgEl.style.color = 'var(--green)';
      msgEl.textContent = `Confirmed (${ref})! Reception now has your request in Airtable — zero WhatsApp needed.`;
    } else {
      msgEl.style.color = 'var(--crimson)';
      msgEl.textContent = res.error || 'Could not confirm right now. Please try again.';
    }
  });

  const urlCat = new URLSearchParams(window.location.search).get('category');
  if (urlCat && RITUALS.some((r) => r.cat === urlCat)) {
    activeCat = urlCat;
    document.querySelectorAll('#cat-strip button').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-cat') === urlCat);
    });
  }

  renderCards();
})();
