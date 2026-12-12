(() => {
  const startedAt = Date.now();
  const LABELS = {
    1: '1/5 ★ — Needs Attention',
    2: '2/5 ★ — Below Expectations',
    3: '3/5 ★ — Could Be Better',
    4: '4/5 ★ — Loved It!',
    5: '5/5 ★ — Exceptional Visit!',
  };

  let currentRating = 0;
  const selectedFixTags = new Set();
  const selectedGoodTags = new Set(['clean & calming vibe']);

  const stars = Array.from(document.querySelectorAll('.star'));
  const hint = document.getElementById('rating-hint');
  const goodPanel = document.getElementById('good-panel');
  const fixPanel = document.getElementById('fix-panel');
  const praisePreview = document.getElementById('praise-preview');
  const goodStatus = document.getElementById('good-status');

  function buildPraiseSentence() {
    const items = Array.from(selectedGoodTags);
    if (items.length === 0) {
      return 'Wonderful visit at NOVA Unisex Salon, Vrindavan Colony, Lucknow. Truly relaxing atmosphere and thoughtful hospitality!';
    }
    const joined = items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
    return `Wonderful visit at NOVA Unisex Salon, Vrindavan Colony — ${joined}. Truly recommended!`;
  }

  function updatePraisePreview() {
    if (praisePreview) {
      praisePreview.textContent = buildPraiseSentence();
    }
  }

  stars.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentRating = Number(btn.getAttribute('data-star') || '0');
      stars.forEach((s) => {
        s.classList.toggle('active', Number(s.getAttribute('data-star') || '0') <= currentRating);
      });
      hint.textContent = LABELS[currentRating] || '';

      if (currentRating >= 4) {
        goodPanel.classList.add('show');
        fixPanel.classList.remove('show');
        updatePraisePreview();
      } else {
        fixPanel.classList.add('show');
        goodPanel.classList.remove('show');
      }
    });
  });

  // 4-5 Star Good Compliment Chips
  document.querySelectorAll('.good-tag').forEach((tagBtn) => {
    tagBtn.addEventListener('click', () => {
      const value = tagBtn.getAttribute('data-good') || '';
      if (!value) return;
      if (selectedGoodTags.has(value)) {
        selectedGoodTags.delete(value);
        tagBtn.classList.remove('selected');
      } else {
        selectedGoodTags.add(value);
        tagBtn.classList.add('selected');
      }
      updatePraisePreview();
    });
  });

  // 1-Tap Submit In-Studio Praise (Zero Google Maps Hassle)
  document.getElementById('btn-submit-studio').addEventListener('click', async () => {
    const btn = document.getElementById('btn-submit-studio');
    const guestName = document.getElementById('good-name').value.trim() || 'Appreciative Guest';
    const text = buildPraiseSentence();

    btn.disabled = true;
    btn.textContent = 'Saving Your Praise...';
    const res = await window.NOVA_QR.submitLead(
      {
        referenceCode: `NOVA-PR-${currentRating || 5}S`,
        clientName: guestName,
        clientPhone: '',
        ritualName: `Studio Rating (${currentRating || 5}/5 ★)`,
        notes: text,
        status: 'studio_praise',
      },
      startedAt
    );

    btn.disabled = false;
    btn.textContent = 'Submitted to NOVA Studio ✓';
    goodStatus.hidden = false;
    if (res.ok) {
      goodStatus.style.color = 'var(--green)';
      goodStatus.textContent = 'Thank you! Shared privately with Hershita & the NOVA team — done!';
    } else {
      goodStatus.style.color = 'var(--crimson)';
      goodStatus.textContent = res.error || 'Could not save right now.';
    }
  });

  // Optional 1-Tap Copy & Open Google Review
  document.getElementById('btn-copy-google').addEventListener('click', async () => {
    const text = buildPraiseSentence();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
    goodStatus.hidden = false;
    goodStatus.style.color = 'var(--green)';
    goodStatus.textContent = '✓ Praise copied! Opening Google Reviews — just paste & tap Post.';
    window.setTimeout(() => {
      window.open(window.NOVA_QR.GOOGLE_MAPS_URL, '_blank', 'noopener,noreferrer');
    }, 350);
  });

  // 1-3 Star Fix Tags & Private Feedback Submit
  document.querySelectorAll('.fix-tag').forEach((tagBtn) => {
    tagBtn.addEventListener('click', () => {
      const value = tagBtn.getAttribute('data-tag') || '';
      if (!value) return;
      if (selectedFixTags.has(value)) {
        selectedFixTags.delete(value);
        tagBtn.classList.remove('selected');
      } else {
        selectedFixTags.add(value);
        tagBtn.classList.add('selected');
      }
    });
  });

  document.getElementById('feedback-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('fb-submit');
    const doneEl = document.getElementById('fb-done');
    const name = document.getElementById('fb-name').value.trim() || 'Anonymous Guest';
    const rawPhone = document.getElementById('fb-phone').value.trim();
    const note = document.getElementById('fb-note').value.trim();
    const areas = selectedFixTags.size ? Array.from(selectedFixTags).join(', ') : 'General Visit Feedback';

    btn.disabled = true;
    btn.textContent = 'Saving Privately...';

    const res = await window.NOVA_QR.submitLead(
      {
        referenceCode: `NOVA-FB-${currentRating || 3}S`,
        clientName: name,
        clientPhone: rawPhone,
        ritualName: `Private Rating (${currentRating || 3}/5 ★)`,
        notes: `Areas: ${areas}${note ? ` · Note: ${note}` : ''}`,
        status: 'private_feedback',
      },
      startedAt
    );

    btn.disabled = false;
    btn.textContent = 'Send Privately to Owner Log →';
    doneEl.hidden = false;
    if (res.ok) {
      doneEl.style.color = 'var(--green)';
      doneEl.textContent = 'Thank you. Saved privately in Hershita’s Airtable log for immediate follow-up.';
      document.getElementById('feedback-form').reset();
    } else {
      doneEl.style.color = 'var(--crimson)';
      doneEl.textContent = res.error || 'Could not save feedback right now.';
    }
  });
})();
