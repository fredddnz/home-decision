import test from 'node:test';
import assert from 'node:assert/strict';
import { mountPropertyWorkspace } from '../ui/property-workspace.mjs';

test('account failure survives a screen refresh and a retry restores access',async()=>{
  const items = new Map();
  const document = {body:{dataset:{}},getElementById(id) {
    if (!items.has(id)) items.set(id, {addEventListener(){},removeEventListener(){}});
    return items.get(id);
  }};
  let attempts=0;
  const workspace=mountPropertyWorkspace({document,getProject:()=>null,request:async()=>{
    if (!attempts++) throw new Error('Temporarily unavailable');
    return {authenticated:false};
  }});
  await workspace.initialize();
  workspace.syncAccess();
  assert.equal(document.body.dataset.authState,'error');
  assert.equal(items.get('account-retry').hidden,false);
  assert.equal(items.get('entry-fields').disabled,true);
  assert.doesNotMatch(items.get('entry-account-status').textContent,/Checking/);
  await workspace.initialize();
  assert.equal(document.body.dataset.authState,'signed-out');
  assert.equal(items.get('account-retry').hidden,true);
});
