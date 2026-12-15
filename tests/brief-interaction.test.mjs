import assert from 'node:assert/strict';
import test from 'node:test';
import { mountGuest } from '../ui/guest.mjs';
import { agentMessage } from '../ui/buyer-brief.mjs';

class Control extends EventTarget {
  constructor(id){super();this.id=id;this.classList={toggle(){},add(){},remove(){}};this.style={};this.dataset={};this.value='';this.textContent='';this.hidden=false;this.checked=false;this.open=false;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  setAttribute(name,value){this[name]=value;}
  removeAttribute(name){delete this[name];}
  focus(){}
  select(){}
  click(){this.dispatchEvent(new Event('click'));}
}

test('editing the offer preserves ticks, switching homes clears them, clipboard denial cannot remove the message',async t=>{
  const nodes=new Map();
  function get(id){if(!nodes.has(id))nodes.set(id,new Control(id));return nodes.get(id);}
  const root={getElementById:get,createElement:tag=>new Control(tag),body:new Control('body')};
  const boxes=['report','title','cover'].map(get);
  get('guest-result').querySelectorAll=()=>boxes;
  get('guest-result').querySelector=()=>get('save');
  get('guest-form').reset=()=>{for(const key of ['address','price','budget'])get('guest-'+key).value='';};
  const calls=[];
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>{calls.push(text);throw Error('Denied');}}}});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'navigator',original);else delete globalThis.navigator;});
  mountGuest(root);
  get('guest-start').click();
  const submit=()=>get('guest-form').dispatchEvent(new Event('submit',{cancelable:true}));
  get('guest-address').value='Private 12345';
  get('guest-price').value='1,850,000';
  get('guest-budget').value='1,800,000';
  submit();
  assert.equal(get('guest-count').textContent,'0 / 3');
  assert.doesNotMatch(get('guest-question').textContent,/1,800,000|1800000/);
  const view=()=>[...nodes.values()].find(el=>el.textContent===agentMessage(boxes.map(b=>b.checked))||el.value===agentMessage(boxes.map(b=>b.checked)));
  assert.ok(view());
  assert.equal(calls.length,0);
  const copy=get('guest-copy');
  const status=get('guest-copy-status');
  assert.equal(status.textContent,'');
  assert.ok(copy);
  copy.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[agentMessage([false,false,false])]);
  assert.ok(view());
  assert.match(status.textContent,/manual|select|highlight/i);
  const nextTurn=()=>new Promise(resolve=>setImmediate(resolve));
  navigator.clipboard.writeText=async()=>{};
  copy.click();
  await nextTurn();
  assert.match(status.textContent,/copied/i);
  let finish;
  navigator.clipboard.writeText=()=>new Promise(resolve=>{finish=resolve;});
  copy.click();
  await nextTurn();
  boxes[0].checked=true;
  boxes[0].dispatchEvent(new Event('change'));
  assert.equal(status.textContent,'');
  finish();
  await nextTurn();
  assert.equal(status.textContent,'');
  assert.ok(view());
  get('guest-edit').click();
  get('guest-price').value='1,750,000';submit();
  assert.equal(get('guest-count').textContent,'1 / 3');
  get('guest-edit').click();
  get('guest-address').value='Second home';submit();
  assert.equal(get('guest-count').textContent,'0 / 3');
  const reminder=get('guest-insurance-reminder');
  assert.equal(reminder.hidden,false);
  boxes[2].checked=true;
  boxes[2].dispatchEvent(new Event('change'));
  assert.equal(reminder.hidden,true);
  assert.ok(view());
  const message=get('guest-agent-text');
  get('guest-clear').click();
  assert.equal(get('guest-form').hidden,false);
  assert.equal(get('guest-total').textContent,'');
  assert.equal(message.textContent+message.value,'');
  assert.equal(calls.length,1);
});
