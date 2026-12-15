import { prompts } from './offer-preview.mjs';
import { mountBrief } from './buyer-brief.mjs';

const key='home-decision-transfer';
const dollars=n=>'NZ$'+Math.abs(n).toLocaleString('en-NZ');

export function parseDollars(value) {
  const s=String(value).trim();
  if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s))throw Error('Use whole NZ dollars, for example 1,850,000.');
  const n=Number(s.replaceAll(',',''));
  if(!Number.isSafeInteger(n)||n<1||n>100000000)throw Error('Enter a price between NZ$1 and NZ$100 million.');
  return n;
}

export function guestSummary(offer,budget,checked) {
  const gap=budget==null?null:budget-offer;
  const step=gap!==null&&gap<0?'price':gap===0?'limit':['report','title','cover'].find((_,i)=>!checked[i])||'review';
  return {gap,step};
}

export function stageDraft(store,{address,price},now=Date.now()) {
  store.setItem(key,JSON.stringify({address,price,now}));
}

export function takeDraft(store,now=Date.now()) {
  try {
    const value=store.getItem(key);
    if(!value)return null;
    store.removeItem(key);
    const data=JSON.parse(value);
    if(!Number.isFinite(data.now)||now<data.now||now-data.now>600000)return null;
    if(typeof data.address!=='string'||!data.address.trim()||data.address.length>300)return null;
    return {address:data.address,price:parseDollars(data.price)};
  }catch{return null;}
}

export function mountGuest(root) {
  const find=id=>root.getElementById(id);
  const brief = mountBrief(root, 'guest');
  const dialog=find('guest-dialog'), form=find('guest-form'), result=find('guest-result');
  const boxes=Array.from(result.querySelectorAll('input[type=checkbox]'));
  let draft=null;
  function render(){
    const {price,address,budget}=draft;
    const {gap,step}=guestSummary(price,budget,boxes.map(b=>b.checked));
    brief.update({step, address, price, budget, checked: boxes.map(b=>b.checked)});
    find('guest-heading').textContent=address;
    find('guest-total').textContent=dollars(price);
    find('guest-diff').textContent=gap===null?'Proposed offer · No budget set':gap===0?'At your budget':dollars(gap)+(gap>0?' below your budget':' over your budget');
    find('guest-diff').classList.toggle('over',gap!==null&&gap<0);
    find('guest-step').textContent=prompts[step][0];
    find('guest-question').textContent=prompts[step][1];
    find('guest-count').textContent=boxes.filter(b=>b.checked).length+' / 3';
  }
  function edit(){
    form.hidden=false;result.hidden=true;
    find('guest-heading').textContent='Which home are you considering?';
    find('guest-address').focus();
  }
  find('guest-start').addEventListener('click',()=>{
    dialog.showModal();
    if(!draft)edit();
  });
  find('guest-close').addEventListener('click',()=>dialog.close());
  find('guest-edit').addEventListener('click',edit);
  find('guest-clear').addEventListener('click',()=>{
    brief.clear();
    form.reset();draft=null;result.querySelector('details').open=false;find('guest-transfer-error').textContent='';
    boxes.forEach(b=>b.checked=false);
    for(const id of ['guest-error','guest-total','guest-diff','guest-step','guest-question'])find(id).textContent='';
    edit();
  });
  boxes.forEach(b=>b.addEventListener('change',render));
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const address=find('guest-address').value.trim();
    let field=find('guest-address');
    try {
      if(!/\p{L}/u.test(address))throw Error('Enter a street name or a nickname for this home.');
      field=find('guest-price');
      const price=parseDollars(field.value);
      field=find('guest-budget');
      const budget=field.value.trim()?parseDollars(field.value):null;
      if(draft?.address!==address){boxes.forEach(b=>b.checked=false);result.querySelector('details').open=false;}
      draft={address,price,budget};
      find('guest-error').textContent='';
      form.hidden=true;result.hidden=false;render();
      find('guest-heading').focus();
    }catch(err){find('guest-error').textContent=err.message;field.focus();}
  });
  find('guest-login').addEventListener('click',e=>{
    e.preventDefault();
    if(!draft)return;
    try{stageDraft(window.sessionStorage,draft);}
    catch{find('guest-transfer-error').textContent='This tab cannot keep the draft. You can sign in from Settings and re-enter it.';return;}
    window.location.assign(find('entry-signin').href);
  });
}

// Consume only on the first authenticated entry. Never submit on the buyer’s behalf.
export function restoreGuest(root,entryPrice) {
  if(root.body.dataset.authState!=='signed-in'||root.body.dataset.page!=='entry')return;
  let draft;
  try{draft=takeDraft(window.sessionStorage);}catch{return;}
  if(!draft)return;
  root.getElementById('property-address').value=draft.address;
  entryPrice.reset(String(draft.price));
  root.getElementById('entry-test-notice').dataset.transferred='true';
  root.getElementById('entry-test-notice').textContent='Review your address and offer, then select Check this home to save. Your guest budget and ticks were not transferred.';
}
