import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleDecision } from '../ui/offer-preview.mjs';

test('a higher offer always reopens the price question ahead of the checklist',()=>{
  assert.deepEqual(exampleDecision(2100000, [true,true,true]),{gap:-100000,step:'price'});
});
test('a price at the limit leaves zero headroom',()=>{
  assert.deepEqual(exampleDecision(2000000,[false,false,false]),{gap:0,step:'limit'});
});
test('an affordable sample still needs checks, including out of order changes',()=>{
  assert.deepEqual(exampleDecision(1850000,[false,true,false]),{gap:150000,step:'report'});
  assert.equal(exampleDecision(1850000,[true,false,true]).step,'title');
  assert.equal(exampleDecision(1850000,[true,true,false]).step,'cover');
  assert.equal(exampleDecision(1850000,[true,true,true]).step,'review');
});
test('invalid amounts cannot silently produce a result',()=>{
  for(const price of [NaN,-1,0,1.2,'1900000'])assert.throws(()=>exampleDecision(price,[]), RangeError);
});
