// Exercise the real chat adapters and the on-demand topic library while offline.
// These assertions run against local fixtures only. No speech or model calls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const features={
  'chat-call':'__kc','chat-gift':'__gf','chat-voice':'__ywcv','chat-more':'__xmo','chat-forms':'__fm',
  'chat-real':'__chatReal','chat-topics':'__tp','chat-whisper':'__xwh','chat-tidy':'__xz'
};
const scripts=Object.keys(features).map(name=>'os/'+name+'.js');
const styles=['chat-call','chat-gift','chat-voice','voice-skin','chat-more','chat-forms','chat-tidy'].map(name=>'os/'+name+'.css');
const library='os/topics-data.js';
const topics=process.env.OFFLINE_CHAT==='topics';
const support=['os/mood-store.js','os/state-engine.js','os/voice-skin.js','os/chat-scroll.js'];
export const interrupted=['os/chat-tidy.js','os/chat-voice.css',...(topics?[library]:[])];
export const ensure=scripts;
export const files=[...scripts,...styles,...support,...(topics?[library,'yw-hans.js']:[])];

export async function checkRequests(responses,previous){
  // Our fixture uses SHA-256 validators. Changed scripts must deliver bytes
  // and an unchanged, previously cached library should cost only a 304.
  const result={};
  for(const name of files){
    const hits=responses.filter(r=>r.name===name);
    assert.equal(hits.length,1,'one request for '+name);
    const [{status,bytes}]=hits;
    assert.ok([200,304].includes(status));
    if(status===304)assert.equal(bytes,0);
    else assert.equal(bytes,(await readFile(new URL('../../'+name,import.meta.url))).length);
    result[name]={status,bytes};
  }
  assert.equal(result['os/chat-tidy.js'].status,200);
  if(topics){
    const data=await readFile(new URL('../../'+library,import.meta.url));
    const prior=await readFile(previous+'/'+library);
    assert.equal(result[library].status,data.equals(prior)?304:200);
  }else assert.ok(!responses.some(x=>x.name===library),'unused library requested');
  return result;
}
export const marker='\nwindow.__previousTidy=true;\n';

export async function prepare(page,old){
  const cachesForOld=['yw-shell-'+old,'yw-pages-'+old];
  const cached=async path=>page.evaluate(async({names,path})=>{
    for(const name of names){
      if(await caches.match('/'+path,{cacheName:name}))return name;
    }
    return null;
  },{names:cachesForOld,path});
  assert.equal(await cached(library),null,'the initial warm-up must not download the topic library');
  for(const file of scripts)assert.ok(await cached(file),'previous script '+file);
  if(!topics)return {scripts:scripts.length,library:null};
  // Load through the previous worker. Its on-demand entries may be in
  // the ordinary pages cache. Do not seed the new cache from the harness.
  await page.evaluate(async path=>{
    const r=await fetch('/'+path);
    if(!r.ok)throw Error('Topic library '+r.status);
    await r.arrayBuffer();
  },library);
  await page.waitForFunction(async({names,path})=>{
    for(const name of names)if(await caches.match('/'+path,{cacheName:name}))return true;
    return false;
  },{names:cachesForOld,path:library});
  return {scripts:scripts.length,library:await cached(library)};
}

export async function inspect(chat,old,originStopped=false){
  const flags=Object.values(features);
  await chat.waitForFunction(names=>{
    const item=window.WOS?.instance?.();
    return item && names.every(name=>item[name]) && !!item.__topics?.open && !!item.__xzMemorize &&
      !!window.WOS?.chatScroll?.state && !!document.getElementById('msglist');
  },flags,{timeout:15000});
  const state=await chat.evaluate(names=>{
    const i=WOS.instance();
    return {online:navigator.onLine,previous:!!window.__previousTidy,
      ready:names.filter(key=>i[key]).length,room:i.__live?.convOf?.[i.state.who]?.id};
  },flags);
  assert.equal(new Set(flags).size,9,'exercise all distinct chat extensions');
  // A stopped loopback server does not change WebKit's navigator.onLine.
  assert.deepEqual(state,{online:originStopped,previous:old,ready:flags.length,room:'offline_room'});
  if(topics){
    await chat.evaluate(()=>WOS.instance().__topics.open());
    try {
      await chat.waitForFunction(()=>window.YWTopicData?.items?.length>0 &&
        WOS.instance().__topics.state().P && !!WOS.root().querySelector('.tp-ov .tp-tabs'),null,{timeout:15000});
      state.library=await chat.evaluate(()=>YWTopicData.items.length);
    } finally {
      await chat.evaluate(()=>WOS.instance().__topics.close());
    }
    await chat.waitForFunction(()=>!WOS.root().querySelector('.tp-ov'));
  }
  return state;
}

export async function verifyFiles(page,build){
  const names=files;
  const expected=await Promise.all(names.map(async name=>
    createHash('sha256').update(await readFile(new URL('../../'+name,import.meta.url))).digest('hex')));
  const copies=await page.evaluate(async({build,names,library})=>{
    const entry=await caches.open('yw-shell-'+build);
    const hashes=await Promise.all(names.map(async name=>{
      const file=await entry.match('/'+name);
      if(!file?.ok)return null;
      const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
    }));
    return {hashes,library:!!(await entry.match('/'+library))};
  },{build,names,library});
  assert.equal(copies.library,topics,'preserve the topic library only after it was fetched');
  assert.deepEqual(copies.hashes,expected,'chat resources must be from the active build');
  return Object.fromEntries(names.map((name,i)=>[name,copies.hashes[i]]));
}
