// No microphone, user files or music downloads. Test a returning visitor
// with soundtrack disabled, including both known small images and a complete
// 3D dependency set that the previous release has already served.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const settings=['os/ost.js','os/OST.html','os/ost-page.js','os/ost-page.css','os/skin/OST.css'];
const local=['icons/icon-96.png','icons/apple-touch-icon.png','os/dream-wall/abyss.webp','os/dream-wall/vapor-tab.webp',
  'os/weather-bottle/wb-3d.js','os/weather-bottle/wb-3d-glsl.js','os/weather-bottle/wb-3d-parts.js','vendor/three/three.min.js'];
const paths=[...settings,...local].map(p=>'/'+p);
export const interrupted=['os/ost.js','os/ost-page.js'];

// One second of unsigned, 8-bit mono silence, generated in the test process.
// The imported track belongs in IndexedDB only, even during an offline update.
const sample=Buffer.alloc(8044,128);
sample.write('RIFF');sample.writeUInt32LE(8036,4);sample.write('WAVEfmt ',8);
sample.writeUInt32LE(16,16);sample.writeUInt16LE(1,20);sample.writeUInt16LE(1,22);
sample.writeUInt32LE(8000,24);sample.writeUInt32LE(8000,28);
sample.writeUInt16LE(1,32);sample.writeUInt16LE(8,34);
sample.write('data',36);sample.writeUInt32LE(8000,40);
const digest=createHash('sha256').update(sample).digest('hex');
const marker='warmth-local-fixture';
async function checkLocal(page,id){
  const actual=await page.evaluate(async({id,marker})=>{
    await WarmthOST.localReady;
    const t=WarmthOST.track(id);
    if(!t||!WarmthOST.isLocal(id)||!t.url.startsWith('blob:'))return null;
    const bytes=await (await fetch(t.url)).arrayBuffer();
    const sha=await crypto.subtle.digest('SHA-256',bytes);
    let cached=0;
    for(const key of await caches.keys()){
      for(const req of await (await caches.open(key)).keys()){
        if(req.url.includes(id)||req.url.includes(marker))cached++;
      }
    }
    return {id:WarmthOST.trackFor('Main'),name:t.name,size:bytes.byteLength,cached,
      digest:Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join('')};
  },{id,marker});
  assert.deepEqual(actual,{id,name:marker,size:sample.length,cached:0,digest});
  return actual;
}
async function open(page){
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>WarmthOS.nav('OST.html'));
  const top=page.locator('.wos-win.top.ready[data-page="OST"] iframe');
  const frame=await (await top.elementHandle({timeout:16000})).contentFrame();
  await frame.locator('#cOn').waitFor({state:'attached',timeout:15000});
  assert.equal(await frame.locator('#cOn').isChecked(),false);
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  return frame;
}
async function home(page){
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
}
const snapshot=page=>page.evaluate(()=>{
  const {on,vol,mode,resume}=WarmthOST.config;
  return {on,vol,mode,resume,online:navigator.onLine};
});
export async function prepare(page,old){
  await page.evaluate(async()=>{
    await WarmthOST.localReady;
    WarmthOST.setConfig({on:false,mode:'loop',vol:0.36,resume:false});
  });
  const id=await page.evaluate(async({data,marker})=>{
    const file=new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],marker+'.wav',{type:'audio/wav'});
    const result=await WarmthOST.addLocal([file]);
    if(!result.added.length)throw new Error(JSON.stringify(result.skipped));
    const id=result.added[0].id;
    WarmthOST.set('Main',id);
    return id;
  },{data:sample.toString('base64'),marker});
  const imported=await checkLocal(page,id);
  const frame=await open(page);
  await frame.locator('[data-act="mode"][data-v="once"]').click();
  const before=await snapshot(page);
  assert.deepEqual(before,{on:false,vol:0.36,mode:'once',resume:false,online:true});
  await home(page);
  // Normal browser GETs through the old worker, never synthetic Cache.puts.
  await page.evaluate(async local=>{
    for(const file of local){
      const r=await fetch('/'+file);
      if(!r.ok)throw new Error(file);
      await r.arrayBuffer();
    }
  },local);
  await page.waitForFunction(async({old,paths})=>{
    const names=['yw-shell-'+old,'yw-pages-'+old];
    for(const path of paths){
      const hits=await Promise.all(names.map(cacheName=>caches.match(path,{cacheName})));
      if(!hits.some(r=>r?.ok))return false;
    }
    return true;
  },{old,paths},{timeout:15000});
  return {...before,imported};
}
export function checkDownloads(log){
  const extra=log.filter(req=>local.includes(req.name));
  const path='os/weather-bottle/wb-3d.js';
  const old=process.env.OFFLINE_BASE && readFileSync(resolve(process.env.OFFLINE_BASE,path));
  const current=readFileSync(new URL('../../'+path,import.meta.url));
  const replace=old && !old.equals(current) &&
    createHash('sha256').update(old).digest('hex')==='dee77b730499b9d9fbeefb4f93ffea56c023d84c8179d6c27a227976b0973db7';
  assert.deepEqual(extra,replace?[{name:path,status:200,bytes:current.length}]:[],
    'only the previously cached document-only renderer can need a new download');
  for(const name of settings)assert.equal(log.filter(req=>req.name===name).length,1,name);
}
export async function verify(page,auditCache,prepared){
  const imported=await checkLocal(page,prepared.imported.id);
  const files=await auditCache(paths);
  assert.deepEqual(files.absent,[]);
  assert.deepEqual(files.skipped,[]);
  assert.equal(Object.keys(files.hashes).length,paths.length);
  const before=await snapshot(page);
  assert.deepEqual(before,{on:false,vol:0.36,mode:'once',resume:false,online:false});
  const frame=await open(page);
  assert.equal(await frame.locator('[data-act="mode"][data-v="once"]').getAttribute('aria-pressed'),'true');
  await frame.locator('[data-act="mode"][data-v="loop"]').click();
  const after=await snapshot(page);
  assert.deepEqual(after,{...before,mode:'loop'});
  assert.equal(await page.evaluate(()=>WarmthOST.state.waiting),true);
  await home(page);
  const copied=await page.evaluate(async local=>{
    const report={};
    for(const path of local){
      const r=await fetch('/'+path);
      if(!r.ok)throw new Error('Offline '+path);
      const bytes=await r.arrayBuffer();
      const sha=await crypto.subtle.digest('SHA-256',bytes);
      report['/'+path]={digest:Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join(''),bytes:bytes.byteLength};
    }
    return report;
  },local);
  for(const path of local)assert.equal(copied['/'+path].digest,files.hashes['/'+path]);
  return {before,after,hashes:files.hashes,copied,imported};
}
