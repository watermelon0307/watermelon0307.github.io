// Use independent real browser key pairs and IndexedDB. No cloud session needed.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
import release from '../../yw-release.js';
import demo from '../../os/developer/example.mjs';

const width=Number(process.env.SDK_WIDTH||360),lang=process.env.SDK_LANG||'zh-Hant';
const issuer=await release.issuer('first'),other=await release.issuer('second');
const signed=await release.sign(demo,issuer,'licensed',await release.newKey());
await withAngel(async page=>{
  const calls=[];
  page.on('request',r=>{if(r.url().includes('/market/'))calls.push(r.url());});
  await page.evaluate(lang=>{localStorage.setItem('warmth.lang',lang);WarmthOS.nav('Developer.html');},lang);
  const f=page.frameLocator('iframe[src*="Developer.html"]').last();
  const el=q=>f.locator(q),btn=k=>el('[data-do="'+k+'"]');
  await btn('sample').waitFor();
  const readKeys=()=>el('#developer').evaluate(async(_,{issuer,other})=>{
    const {signingKey,knownKey,candidateKey,publishingKey}=await import('./developer/keys.mjs');
    const pub=async id=>{const pair=await signingKey(id,()=>true);return {key:await YWRelease.publicKey(pair),exportable:pair.privateKey.extractable};};
    const all=await Promise.all([pub(issuer),pub(issuer),pub(issuer),pub(other)]);
    const app='me.example.notes',active=()=>true;
    const initial={issuer,app,history:[],key:all[0].key};
    const keys=await Promise.all([initial,initial,{...initial,app:'me.example.board'},{...initial,issuer:other}]
      .map(async state=>{
        const pair=await candidateKey(state,active);
        if(pair.privateKey.extractable)throw Error('unprotected key');
        return YWRelease.publicKey(pair);
      }));
    const pending={...initial,pending:{record:{replacement:keys[0]}}};
    const later={...initial,history:[{}],key:keys[0]};
    const selected=await Promise.all([knownKey(pending,active,true),publishingKey(initial,active),
      publishingKey(later,active),publishingKey({...initial,app:'me.example.board'},active),
      candidateKey(later,active)].map(async pair=>YWRelease.publicKey(await pair)));
    const rejected=async task=>task.catch(e=>e.message);
    const missing=await rejected(publishingKey({...later,key:all[3].key},active));
    const denied=await rejected(candidateKey(later,()=>false));
    let stale;
    try{await signingKey(issuer,()=>false);}catch(e){stale=e.message;}
    return {all,stale,keys,selected,missing,denied,lang:WarmthI18n.lang(),publicInStorage:Object.values(localStorage).some(row=>row.includes(all[0].key))};
  },{issuer,other});
  const result=await readKeys();
  assert.equal(result.lang,lang);
  assert.equal(result.stale,'profile_changed');
  const [first,second,third,fourth]=result.all;
  assert.deepEqual(first,second);assert.deepEqual(second,third);
  assert.notEqual(first.key,fourth.key);
  assert(result.all.every(r=>r.exportable===false));
  assert.equal(result.publicInStorage,false);
  const [key,concurrent,another,foreign]=result.keys;
  assert.equal(key,concurrent);
  assert.equal(new Set([key,another,foreign,first.key,fourth.key,result.selected[4]]).size,6);
  assert.deepEqual(result.selected.slice(0,4),[key,first.key,key,first.key]);
  assert.equal(result.denied,'profile_changed');
  assert.equal(result.missing,'signer_missing');
  const upload=doc=>el('#upload').setInputFiles({name:'source.warmth-release.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(doc))});
  await upload({...signed,pkg:{...demo,html:'<h1>changed</h1>'}});
  await el('#status:not([hidden])').waitFor();
  assert.equal(await el('dialog[open]').count(),0);
  await upload(signed);await btn('copy-source').waitFor();
  assert.equal(await el('#sheet .code').textContent(),demo.html);
  assert.equal(await btn('approve').count(),0);
  for(const sel of ['#developer','#tabs','#sheet']){
    const [w,h,scroll]=await el(sel).evaluate(e=>[e.clientWidth,e.clientHeight,e.scrollWidth]);
    assert(w>0&&h>0&&scroll<=w+1,sel+' overflow '+[w,h,scroll]);
  }
  await btn('copy-source').click();await el('#source').waitFor();
  assert.equal(await el('#source').inputValue(),demo.html);
  await btn('sdk-submit').click();await el('#issue:not([hidden])').waitFor();
  assert.deepEqual(calls,[]);assert.equal(await el('#content').evaluate(()=>YWApps.list().length),0);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  // Closing a frame cannot cause a key to be regenerated next time.
  const frame=page.frames().find(x=>x.url().includes('/os/Developer.html'));
  assert(frame);
  const reloaded=frame.waitForNavigation({waitUntil:'domcontentloaded'});
  await frame.evaluate(()=>location.reload());
  await reloaded;await btn('sample').waitFor();
  assert.deepEqual(await readKeys(),result);
  console.log('Local-only signed import, account isolation, concurrent initialization and persisted key passed',width,lang);
},{width,height:760});
