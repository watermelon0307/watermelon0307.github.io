// Validate the interrupted-install HTTP contract with the current build's
// public manifest. An arbitrary 304 must never count as a recovered file.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
process.env.OFFLINE_STARTUP='inbox';
const {setup,requests}=await import('./offline-startup.mjs');
const files={...setup(readFileSync(new URL('../../sw.js',import.meta.url),'utf8')),unusedPanel:[]};
for(const weight of [300,400]){
  const path='os/fonts/warmth-serif-'+weight+'.woff2';
  assert.ok(files.paths.includes(path));
  assert.ok(!files.regular.includes(path),'never require a large fallback for a cold launch');
  assert.ok(files.regular.includes('os/fonts/warmth-gate-'+weight+'.woff2'));
}
const viewer='os/emoji.js',inbox='os/wx.js';
const before={cached:['os/mcp-chat.js','os/shop-chat.js','os/snoop-chat.js'],
  replacePanel:[],replaceInbox:[inbox],replaceSound:[],replaceCity:[],replaceViewers:[viewer]};
const cached=name=>({name,status:304,bytes:0,revalidated:'"'+files.hashes[name]+'"'});
const run=(...log)=>requests(log,files,before);
const fresh=name=>({name,status:200,bytes:10});
assert.equal(run(fresh(viewer),fresh(inbox)).length,2);
assert.equal(run(cached(viewer),cached(inbox)).length,2);
for (const file of [inbox,viewer]) {
  const other=fresh(file===inbox?viewer:inbox);
  for(const bad of [{revalidated:undefined},{revalidated:'"old"'},{bytes:1},{status:503}]){
    assert.throws(()=>run({...cached(file),...bad},other),assert.AssertionError);
  }
  assert.throws(()=>run(other),assert.AssertionError);
  assert.throws(()=>run(cached(file),other,other),assert.AssertionError);
}
// A failed topic upgrade can populate the HTTP cache before the service
// worker publishes its shell. Never accept a 304 without proof of exactly
// this build, and require just one request even when two features need it.
for (const [name,key] of [['yowen-id.css','replaceIdentity'],['os/shop-agent.js','replaceCheckout'],['yw-hans.js','replaceConverter']]) {
  const prior={...before,replaceInbox:[],replaceViewers:[],[key]:true};
  const audit=(...log)=>requests(log,files,prior);
  assert.equal(audit(cached(name)).length,1);
  assert.equal(audit(fresh(name)).length,1);
  for (const bad of [{revalidated:undefined},{revalidated:'"old"'},{bytes:1},{status:503}])
    assert.throws(()=>audit({...cached(name),...bad}),assert.AssertionError);
  assert.throws(()=>audit(),assert.AssertionError);
  assert.throws(()=>audit(fresh(name),cached(name)),assert.AssertionError);
}
console.log('✓ An interrupted inbox upgrade needs the exact release tag and prior delivery for each revalidated module');
