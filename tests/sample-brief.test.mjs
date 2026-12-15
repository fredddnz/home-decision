import assert from 'node:assert/strict';
import test from 'node:test';
import {mountExample} from '../ui/offer-preview.mjs';
class Element extends EventTarget {
  constructor(id) {
    super();this.id=id;this.textContent='';this.checked=false;this.hidden=false;
    this.value=this.defaultValue='1850000';this.min=1600000;this.max=2200000;
    this.dataset={};this.style={setProperty(){}};this.classList={toggle(){},add(){},remove(){}};
    this.nodes=new Map();
  }
  setAttribute(name,value){this[name]=value;}
  removeAttribute(name){delete this[name];}
  closest(){return this;}
  querySelector(selector){if(!this.nodes.has(selector))this.nodes.set(selector,new Element(selector));return this.nodes.get(selector);}
  querySelectorAll(){return [];}
  getElementById(id){return this.querySelector(id);}
  get valueAsNumber(){return Number(this.value);}
}
test('example price movement preserves selected checks and cannot change the outgoing text', t=>{
  const root=new Element('root'),get=id=>root.getElementById(id);
  const old=globalThis.matchMedia;
  globalThis.matchMedia=()=>({matches:false});
  t.after(()=>{if(old)globalThis.matchMedia=old;else delete globalThis.matchMedia;});
  mountExample(root);
  const check=get('check-report'),slider=get('sample-price'),body=get('sample-agent-text');
  check.checked=true;check.dispatchEvent(new Event('change'));
  const original=body.textContent;
  assert.match(original,/title/i);
  assert.doesNotMatch(original,/report/i);
  for(const price of [1800000,2000000,2100000,1900000]){
    slider.value=String(price);slider.dispatchEvent(new Event('input'));
    assert.equal(check.checked,true);
    assert.equal(body.textContent,original);
    assert.equal(get('detail-price').valueAsNumber,price);
  }
  get('reset-example').dispatchEvent(new Event('click'));
  assert.equal(check.checked,false);
  assert.match(body.textContent,/report/i);
});
