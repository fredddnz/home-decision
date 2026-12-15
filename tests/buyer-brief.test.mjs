import assert from 'node:assert/strict';
import test from 'node:test';
import {agentMessage,privateBrief} from '../ui/buyer-brief.mjs';

const flags = n => [1,2,4].map(bit => Boolean(n & bit));
const noDisclosure = /[\d$]|\b(?:NZD?|budget|offer|price|limit|afford|insurance|insurer|cover|mortgage|ceiling|quote|loan|deposit)\b/i;

test('the selling agent gets only pending document requests, across every combination',()=>{
  for(let i=0;i<8;i++){
    const checked=flags(i);
    const message=agentMessage(checked);
    assert.equal(typeof message,'string');
    assert.doesNotMatch(message,noDisclosure);
    assert.equal(/report/i.test(message),!checked[0]);
    assert.equal(/title/i.test(message),!checked[1]);
    assert.equal(message,agentMessage([checked[0],checked[1],!checked[2]]));
    assert.equal(message.trim()==='',checked[0]&&checked[1]);
    assert.deepEqual(checked,flags(i));
  }
});

test('agent wording cannot be changed by price or arbitrary guest strings',()=>{
  let x=437;
  for(let i=0;i<128;i++){
    x=(x*48271)%2147483647;
    const price=1+x%97000000;
    const checked=flags(i);
    const before=agentMessage(checked);
    for(const budget of [null,price-1,price,price+1]){
      const address='MySecret '+x+' <b>Budget</b>\r\nSentinel';
      const draft={address,price,budget,checked};
      const local=privateBrief(draft);
      assert.match(local,/private|personal|only for you/i);
      assert.match(local,/MySecret/);
      assert.doesNotMatch(local,/\nSentinel/);
      assert.ok(local.replaceAll(',','').includes(String(price)));
      if(budget!==null)assert.ok(local.replaceAll(',','').includes(String(budget)));
      const message=agentMessage(checked);
      assert.equal(message,before);
      assert.doesNotMatch(message,/Sentinel|MySecret|<b>/i);
      assert.doesNotMatch(message,noDisclosure);
    }
  }
});

test('private checklist keeps unresolved insurance separate and reflects progress',()=>{
  const base={address:'Long Bay',price:1850000,budget:2000000};
  const all=Array.from({length:8},(_,i)=>privateBrief({...base,checked:flags(i)}));
  assert.equal(new Set(all).size,8);
  for(const text of all) {
    assert.match(text,/150,?000/);
    assert.match(text,/insurance|insurer/i);
    assert.match(text,/title/i);
    assert.match(text,/report/i);
    assert.doesNotMatch(text,/undefined|NaN|approved to buy|safe to buy/i);
  }
  assert.match(all[3],/insurer|insurance provider|insurance company/i);
  assert.match(all[7],/professional|lawyer|adviser/i);
});
test('budget direction is explicit and Unicode text survives without injected lines',()=>{
  const base={address:'Ōrewa 海景 🏠\nSecond',price:1850000,checked:[false,false,false]};
  for(const [budget,wording] of [[null,/no budget set/i],['',/no budget set/i],[1850000,/at (?:your )?budget/i],[1800000,/over|above/i],[1900000,/below/i]]){
    const text=privateBrief({...base,budget});
    assert.match(text,wording);
    assert.match(text,/Ōrewa 海景 🏠/u);
    assert.doesNotMatch(text,/\nSecond/);
  }
});
