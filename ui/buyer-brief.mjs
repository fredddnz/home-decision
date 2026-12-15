export function agentMessage(checked) {
  const lines = [];
  if (!checked[0]) lines.push('Is a recent building report available?');
  if (!checked[1]) lines.push('Could you send the current record of title?');
  return lines.join('\n');
}

export function privateBrief({ address, price, budget, checked }) {
  const safeAddress = String(address || '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').trim();
  const hasBudget = budget !== null && budget !== undefined && budget !== '';
  const budgetNum = hasBudget ? Number(budget) : null;
  const priceNum = Number(price);

  let gapText = 'No budget set';
  if (hasBudget && !isNaN(budgetNum) && !isNaN(priceNum)) {
    const gap = budgetNum - priceNum;
    const absGap = Math.abs(gap).toLocaleString('en-NZ');
    if (gap > 0) gapText = `NZ$${absGap} below budget`;
    else if (gap < 0) gapText = `NZ$${absGap} over budget`;
    else gapText = 'At budget';
  }

  const progress = [
    checked[0] ? '[x]' : '[ ]',
    checked[1] ? '[x]' : '[ ]',
    checked[2] ? '[x]' : '[ ]'
  ];

  let nextSteps = [];
  if (!checked[0]) nextSteps.push('Ask the agent for the building report.');
  if (!checked[1]) nextSteps.push('Ask the agent for the record of title.');
  if (!checked[2]) nextSteps.push('Ask your insurer for a quote.');
  if (checked[0] && checked[1] && checked[2]) nextSteps.push('Refer to professional review.');

  return `PRIVATE - For your eyes only
Home: ${safeAddress}
Proposed Offer: NZ$${priceNum.toLocaleString('en-NZ')}
Budget: ${hasBudget ? 'NZ$' + budgetNum.toLocaleString('en-NZ') : 'Not set'}
Gap: ${gapText}

Progress:
${progress[0]} Building report
${progress[1]} Record of title
${progress[2]} Insurance quote

Next Steps:
${nextSteps.join('\n')}

Based on your entries only. No property records checked.`;
}

export function mountBrief(root, prefix) {
  const agentText = root.getElementById(`${prefix}-agent-text`);
  const copyBtn = root.getElementById(`${prefix}-copy`);
  const copyStatus = root.getElementById(`${prefix}-copy-status`);
  const downloadBtn = root.getElementById(`${prefix}-download`);
  const insuranceReminder = root.getElementById(`${prefix}-insurance-reminder`);

  let currentDraft = null;
  let copySequence = 0;

  function update(draft) {
    currentDraft = draft;
    copySequence++;
    copyStatus.textContent = '';

    const msg = agentMessage(draft.checked);
    if (msg.trim() === '') {
      if (agentText.textContent !== 'No outstanding questions for the agent') {
        agentText.textContent = 'No outstanding questions for the agent';
      }
      copyBtn.hidden = true;
    } else {
      if (agentText.textContent !== msg) {
        agentText.textContent = msg;
      }
      copyBtn.hidden = false;
    }
    if (insuranceReminder) {
      insuranceReminder.hidden = draft.checked[2] || draft.step === 'cover';
    }
  }

  function clear() {
    currentDraft = null;
    copySequence++;
    agentText.textContent = '';
    copyBtn.hidden = true;
    copyStatus.textContent = '';
    if (insuranceReminder) {
      insuranceReminder.hidden = true;
    }
  }

  copyBtn.addEventListener('click', async () => {
    if (!currentDraft) return;
    const msg = agentMessage(currentDraft.checked);
    if (msg.trim() === '') return;

    const seq = ++copySequence;
    copyStatus.textContent = 'Copying...';

    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(msg);
      if (seq === copySequence) {
        copyStatus.textContent = 'Copied to clipboard';
      }
    } catch (err) {
      if (seq === copySequence) {
        copyStatus.textContent = 'Copy failed. Please select the text manually.';
      }
    }
  });

  downloadBtn.addEventListener('click', () => {
    if (!currentDraft) return;
    const content = privateBrief(currentDraft);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'home-decision-private.txt';
    const container = downloadBtn.closest('dialog') || document.body;
    container.appendChild(a);
    a.click();
    container.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });

  return { update, clear };
}
