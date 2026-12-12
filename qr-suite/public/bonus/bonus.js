(() => {
  const startedAt = Date.now();
  let voucherAmount = 500;

  const claimStage = document.getElementById('claim-stage');
  const passStage = document.getElementById('pass-stage');
  const redeemedStage = document.getElementById('redeemed-stage');
  const errorEl = document.getElementById('bonus-error');
  const submitBtn = document.getElementById('bonus-submit');
  const codeEl = document.getElementById('issued-code');
  const phoneDisplayEl = document.getElementById('issued-phone');
  const passLabelEl = document.getElementById('pass-status-label');
  const bonusTitleEl = document.getElementById('bonus-title');

  window.NOVA_QR.fetchSettings().then((s) => {
    if (s && s.voucherAmount) {
      voucherAmount = s.voucherAmount;
      if (bonusTitleEl) bonusTitleEl.textContent = `The ₹${voucherAmount} Welcome Bonus`;
      if (submitBtn) submitBtn.textContent = `Unlock Personal ₹${voucherAmount} Pass →`;
    }
  });

  function showStage(stageName) {
    claimStage.hidden = stageName !== 'claim';
    passStage.hidden = stageName !== 'pass';
    redeemedStage.hidden = stageName !== 'redeemed';
  }

  document.getElementById('bonus-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawName = document.getElementById('bonus-name').value.trim();
    const rawPhone = document.getElementById('bonus-phone').value.trim();
    const phoneCheck = window.NOVA_QR.formatIndianPhone(rawPhone);

    errorEl.hidden = true;
    if (!phoneCheck.valid) {
      errorEl.hidden = false;
      errorEl.textContent = 'Please enter a valid 10-digit mobile number.';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Verifying Mobile Number...';

    const res = await window.NOVA_QR.submitLead(
      {
        referenceCode: `NOVA-VIP${voucherAmount}`,
        clientName: rawName || 'Sanctuary Guest',
        clientPhone: phoneCheck.formatted,
        ritualName: 'Signature Facial',
        examplePrice: `₹${voucherAmount} Credit`,
        notes: `Claimed ₹${voucherAmount} Welcome Pass via QR 03 Bonus Vault`,
        status: 'vip_privilege_claimed',
      },
      startedAt
    );

    submitBtn.disabled = false;
    submitBtn.textContent = `Unlock Personal ₹${voucherAmount} Pass →`;

    if (res.alreadyRedeemed) {
      document.getElementById('redeemed-copy').textContent =
        res.error || `This ₹${voucherAmount} welcome bonus has already been redeemed on ${phoneCheck.formatted}.`;
      showStage('redeemed');
      return;
    }

    if (!res.ok || !res.voucherCode) {
      errorEl.hidden = false;
      errorEl.textContent = res.error || 'Unable to verify right now. Please try again.';
      return;
    }

    codeEl.textContent = res.voucherCode;
    phoneDisplayEl.textContent = `Linked to ${phoneCheck.formatted}`;
    passLabelEl.textContent = res.alreadyActive
      ? 'Existing Active Pass Retrieved (Still Valid)'
      : 'Personal Pass Activated';
    showStage('pass');
  });

  document.getElementById('btn-another-num').addEventListener('click', () => {
    document.getElementById('bonus-phone').value = '';
    showStage('claim');
  });
  document.getElementById('btn-retry-redeemed').addEventListener('click', () => {
    document.getElementById('bonus-phone').value = '';
    showStage('claim');
  });
})();
