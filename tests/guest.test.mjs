import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDollars, takeDraft, stageDraft, guestSummary } from '../ui/guest.mjs';

test('guest amounts accept NZ grouping and reject destructive edits',()=>{
  assert.equal(parseDollars('1,850,000'),1850000);
  for(const invalid of ['','0','1.5','12,00','2m','-12','100000001'])assert.throws(()=>parseDollars(invalid));
});
test('guest limits come from the buyer, never from the sample',()=>{
  assert.equal(guestSummary(1850000,1700000,[]).step,'price');
  assert.equal(guestSummary(1850000,null,[]).gap,null);
  assert.equal(guestSummary(1850000,1900000,[true]).step,'title');
  assert.equal(guestSummary(1850000,1850000,[true]).step,'limit');
});
test('explicit handoff is short lived, single use and carries only address and price',()=>{
  const map = new Map(), store={setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k),removeItem:k=>map.delete(k)};
  const data={address:'12 Example Street, Auckland',price:1550000,budget:1900000,checked:[true]};
  stageDraft(store,data,500);
  assert.ok(!JSON.stringify([...map]).includes('1900000'));
  assert.deepEqual(takeDraft(store,700),{address:data.address,price:data.price});
  assert.equal(takeDraft(store,701),null);
  stageDraft(store,data,900);
  assert.equal(takeDraft(store,601000),null);
  map.set('home-decision-transfer','{');
  assert.equal(takeDraft(store,0),null);
});
