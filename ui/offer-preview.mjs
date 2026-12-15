// This illustrative checklist never touches account, project or provider state.
const budget = 2_000_000;
const keys = ['report', 'title', 'cover'];
export const prompts = {
  price: ['Check your offer', 'How far would the price need to fall to stay within my limit?'],
  limit: ['Allow for other costs', 'Which one-off costs are still outside this offer price?'],
  report: ['Plan an inspection', 'Which areas did the inspector not cover?'],
  title: ['Check the title', 'What should I ask my lawyer to explain?'],
  cover: ['Ask your insurer', 'Ask your insurer for a quote and confirm exclusions.'],
  review: ['Ask a professional', 'Ask a professional to review the documents.']
};
export function exampleDecision(offer, checked) {
  if (!Number.isSafeInteger(offer) || offer <= 0) throw new RangeError('Enter a whole NZ dollar amount.');
  const gap = budget - offer;
  const step = gap < 0 ? 'price' : gap === 0 ? 'limit' : keys.find((_,i) => !checked[i]) || 'review';
  return {gap, step};
}

import { mountBrief } from './buyer-brief.mjs';

export function mountExample(root) {
  const find = id => root.getElementById(id);
  const brief = mountBrief(root, 'sample');
  const dialog = find('sample-dialog');
  const sliders = [find('sample-price'),find('detail-price')];
  const checks = keys.map(key => find('check-' + key));
  const money = n => 'NZ$' + Math.abs(n).toLocaleString('en-NZ');
  function update(price) {
    const checked = checks.map(box => box.checked);
    const {gap,step} = exampleDecision(price,checked);
    brief.update({step, address: 'Fictional Long Bay home', price, budget, checked});
    const difference = gap === 0 ? 'At budget' : money(gap) + (gap > 0 ? ' below budget' : ' over budget');
    for (const slider of sliders) {
      slider.value = String(price);
      slider.style.setProperty('--position', ((price-slider.min)/(slider.max-slider.min))*100 + '%');
      slider.setAttribute('aria-valuetext',money(price) + ', ' + difference);
      const panel = slider.closest('.offer-panel');
      panel.querySelector('output').textContent = money(price);
      panel.querySelector('.offer-gap').textContent = difference;
      panel.dataset.over = String(gap < 0);
    }
    find('next-title').textContent = prompts[step][0];
    find('next-question').textContent = prompts[step][1];
    find('check-count').textContent = checks.filter(box => box.checked).length + ' / 3';
  }
  sliders.forEach(slider => slider.addEventListener('input', () => update(slider.valueAsNumber)));
  checks.forEach(box => box.addEventListener('change', () => update(sliders[0].valueAsNumber)));
  for(const trigger of root.querySelectorAll('[data-try-offer]')) {
    trigger.addEventListener('click', () => dialog.showModal());
  }
  find('reset-example').addEventListener('click', () => {
    brief.clear();
    checks.forEach(box => box.checked = false);
    update(Number(sliders[0].defaultValue));
  });
  find('close-example').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  });
  update(sliders[0].valueAsNumber);
  const hero = find('entry');
  const canMove = matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)');
  hero.addEventListener('pointermove', e => {
    if (!canMove.matches) return;
    const rect = hero.getBoundingClientRect();
    hero.style.setProperty('--pan-x', (0.5-(e.clientX-rect.left)/rect.width)*14+'px');
    hero.style.setProperty('--pan-y', (0.5-(e.clientY-rect.top)/rect.height)*10+'px');
  });
  root.addEventListener('keydown', e => {
    const team = find('consumer-team');
    if (e.key === 'Escape' && team.open && !root.querySelector('dialog[open]')) {
      team.open = false;
      team.querySelector('summary').focus();
    }
  });
  root.addEventListener('click', e => {
    const team = find('consumer-team');
    if (team.open && !team.contains(e.target) && !e.target.closest('dialog')) team.open = false;
  });
}

if (typeof document !== 'undefined') mountExample(document);
