import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stageDraft,takeDraft} from '../ui/guest.mjs';
import {prompts} from '../ui/offer-preview.mjs';

test('a money decision does not become a question containing buyer figures',()=>{
  for(const step of ['price','limit']){
    assert.doesNotMatch(prompts[step][1],/[0-9$]|NZD/);
  }
  assert.match(prompts.cover[0],/insurer/i);
  assert.match(prompts.review[0],/professional/i);
});

test('the two guest outputs have no transport, telemetry, or persistent store',()=>{
  const code=readFileSync(new URL('../ui/buyer-brief.mjs', import.meta.url),'utf8');
  assert.doesNotMatch(code,/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon|indexedDB|localStorage|sessionStorage|innerHTML|outerHTML|eval|postMessage|insertAdjacentHTML)\b|mailto:|https?:\/\//);
});

test('guest login carries no checklist, free text message or budget',()=>{
  let transfer;
  const store={setItem:(_,v)=>transfer=v,getItem:()=>transfer,removeItem:()=>transfer=null};
  const address='Long Bay',price=1800000;
  stageDraft(store,{address,price,budget:1900000,checked:[true,true,true],message:'internal only'},1500);
  assert.deepEqual(JSON.parse(transfer),{address,price,now:1500});
  assert.deepEqual(takeDraft(store,1600),{address,price});
  assert.equal(transfer,null);
});
