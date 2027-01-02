// The server in offline-upgrade.e2e.mjs only serves loopback files. Exercise
// two real releases and the application's own loader, never populate caches
// from the harness. "stale" mixes outdated bytes with a failed optional GET.
// "voice" changes the old playback module even in a single-checkout run.
import assert from 'node:assert/strict';
const mode=process.env.OFFLINE_STARTUP;
assert.ok(['1','visited','stale','voice','inbox','studio'].includes(mode));
const pet='os/pet.js';
const probe='os/w3d-gpu.js';
const callView=["yw-call-monitor.js","os/call-panel.js","os/call-singing.js","os/call-score.js","os/call-study.mjs","os/call-study.css","os/call-panel.css","os/call-rhythm.js","os/call-sense.js","os/call-language.js","os/call-stream.js","os/call-capture.js","os/call-screen.mjs","os/call-notes.mjs","os/call-scribe.js","os/call-webrtc.js","yw-call-monitor.css","yw-call-extras.js","yw-call-extras.css","yw-call-l2d.js","yw-call-l2d.css","yw-call-avatar.js"];
const liveVoice='yw-moss-live.js';
// The entry screen warms the compact character sets. The original
// typefaces remain available for text outside those sets on first use.
const fallbackFonts=['os/fonts/warmth-serif-300.woff2','os/fonts/warmth-serif-400.woff2'];
const onDemand=[...fallbackFonts,liveVoice,'yw-cohab.js','yw-cohab.css','os/pc-studio.mjs',...callView];
const viewers=['os/emoji.js','os/emoji-art.js','os/stk-plus.js','os/douyin-together.js','os/pinch-view.js','yw-discover.js','yw-pcstudio.js',probe,...onDemand];
const city=["neon-rpg.js","neon-rpg.css","neon-iso25d.css","neon-galgame.css","yw-closet.css","neon-upgrade.js","neon-iso25d.js","neon-galgame.js","yw-closet.js","neon-upgrade.css","yw-city3d-guard.js"];
const playback='yw-voice-out.js';
const sound=['yw-voice-api.js','yw-stt.js','yw-audio.js'];
const inbox=['os/wx.js','os/wx.css','os/wx-manage.js','os/friends.js'];
const checkout="os/shop-agent.js";
const converter="yw-hans.js";
const panel=['os/mcp-chat.js','os/shop-chat.js','os/snoop-chat.js'];
const identitySheet='yowen-id.css';
const identityClient='yowen-supabase.js';
const outdated='os/fx.css';
const stale=mode==='stale';
const changed=stale?[outdated,panel[0]]:[];
export const unavailable=stale?panel[0]:null;
export function oldVersion(path,bytes){
  return (changed.includes(path) || stale && (path===identitySheet || path===checkout || path===converter) || mode==='voice' && (path===playback||path===sound[0]||path==='yw-stt.js'||path==='yw-audio.js') ||
    mode==='inbox' && ['os/stk-plus.js','os/douyin-together.js','os/emoji.js','os/emoji-art.js'].includes(path) ||
    mode==='inbox' && inbox.includes(path) && path.endsWith('.js'))?Buffer.concat([bytes,Buffer.from('\n/* previous release */\n')]):bytes;
}
export function setup(source,previous=source){
  const raw=source.split('const STARTUP_COPIES = ')[1].split('; // startup copies')[0];
  const rows=JSON.parse(raw);
  const paths=rows.map(([name])=>name);
  // A release with inline WOFF2 subsets cannot have cached separate
  // font URLs. Check their exact bytes after the first online warm-up.
  const added=paths.filter(path=>path.startsWith('os/fonts/')&&!onDemand.includes(path)&&!previous.includes('"'+path+'"'));
  const regular=paths.filter(path=>path!==probe&&!onDemand.includes(path)&&!panel.includes(path)&&!added.includes(path));
  assert.ok(paths.length>=100 && paths.length===new Set(paths).size);
  assert.ok([...panel,outdated].every(path=>paths.includes(path)));
  const hashes=Object.fromEntries(rows.map(([path,,hash])=>[path,hash]));
  assert(inbox.every(path=>hashes[path]));
  const fallbackReady=previous.includes('"'+fallbackFonts[0]+'"');
  return {paths,added,regular,hashes,fallbackReady};
}

async function inspect(chat,missing){
  await chat.waitForFunction(missing=>window.__charPlus && window.__shopChat && window.__snoopChat &&
    (missing || window.__mcpChat),missing,{timeout:12000});
  const flags=await chat.evaluate(()=>({character:!!window.__charPlus,mcp:!!window.__mcpChat,
    shop:!!window.__shopChat,phone:!!window.__snoopChat,online:navigator.onLine}));
  assert.equal(flags.mcp,!missing);
  return flags;
}
const voiceFiles=['Voice.html','voice.css','voice-pick.css','voice-lib.js','voice-pick.js','voice.js'].map(p=>'/os/'+p);
async function visitVoice(page,offline) {
  await page.evaluate(()=>WarmthOS.nav('Voice.html'));
  await page.locator('.wos-win.top.ready iframe[src*="Voice.html"]').waitFor();
  const frame=page.frames().find(f=>f.url().includes('/os/Voice.html'));
  await frame.locator('#main [data-act=go-call]').waitFor();
  assert.equal(await frame.evaluate(()=>!navigator.onLine),offline);
  if(offline){
    assert.equal(await frame.evaluate(()=>!!window.YWVoicePick),true);
    await frame.locator('#main [data-act=char]').first().click();
    await frame.locator('#subMain [data-act=write]').waitFor();
    assert.equal(await frame.locator('#subFoot [data-act=save]').isDisabled(),true);
  }
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{ WarmthOS.home(); });
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
}
export async function voiceAfterUpgrade(page,audit){
  if(mode!=='voice')return;
  const checked=await audit(voiceFiles);
  assert.deepEqual(checked.absent,[]);
  assert.deepEqual(checked.skipped,[]);
  assert.equal(Object.keys(checked.hashes).length,voiceFiles.length);
  await visitVoice(page,true);
}
const studio='os/pc-studio.mjs';
async function visitStudio(frame){
  // No studio server is connected. The settings view itself must load from
  // the installed app, without running a job or providing a recording.
  await frame.evaluate(()=>window.top.YWPCStudio.open());
  await frame.waitForFunction(()=>window.top.YWPCStudio.state?.view==='setup');
  assert.equal(await frame.evaluate(()=>window.top.document.querySelectorAll('.ypc-root:not(.out)').length),1);
  await frame.evaluate(()=>window.top.YWPCStudio.close());
}
export async function prepare(page,open,old,files){
  if(mode==='studio')await visitStudio(page);
  if(mode==='voice')await visitVoice(page,false);
  if(mode==='visited'){
    // Request one optional font through the old worker. Unused fonts
    // must stay out of the download, used ones must also work offline.
    if(files.fallbackReady){
      assert.equal(await page.evaluate(async path=>{
        const face=new FontFace('fixture serif','url("/'+path+'") format("woff2")');
        return (await face.load()).status;
      },fallbackFonts[0]),'loaded');
    }
    // The probe is intentionally absent from background warm-up. Import it
    // through the old worker just as an online room would.
    assert.equal(await page.evaluate(async path=>typeof (await import('/'+path)).detectGPU,probe),'function');
    assert.equal((await inspect(await open(),false)).online,true);
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  }
  const known=await page.evaluate(async({old,paths})=>{
    const seen=new Set();
    for(const key of ['yw-shell-'+old,'yw-pages-'+old]){
      if(!await caches.has(key))continue;
      const cache=await caches.open(key);
      for(const path of paths)if((await cache.match('/'+path))?.ok)seen.add(path);
    }
    return paths.filter(path=>seen.has(path));
  },{old,paths:files.paths});
  assert.ok(files.regular.every(path=>known.includes(path)));
  files.roomVisited=known.includes(probe);
  if(mode==='visited'){
    assert.equal(files.roomVisited,true);
    if(files.fallbackReady)assert.ok(known.includes(fallbackFonts[0]),'explicit font use must populate the old cache');
  }
  if(!files.roomVisited)files.paths=files.paths.filter(path=>path!==probe);
  if(mode==='studio')assert.ok(known.includes(studio),'opening the studio should cache its editor');
  if(mode==='voice')assert.ok(known.includes(liveVoice),'voice settings should cache the live engine');
  files.unusedPanel=onDemand.filter(path=>!known.includes(path) &&
    !(callView.includes(path) && known.includes(callView[0])));
  files.paths=files.paths.filter(path=>!files.unusedPanel.includes(path));
  const cached=panel.filter(path=>known.includes(path));
  if(mode==='visited')assert.equal(cached.length,3);
  const previous=await page.evaluate(async({old,paths})=>{
    const out={};
    for(const key of ['yw-shell-'+old,'yw-pages-'+old]){
      if(!await caches.has(key))continue;
      const cache=await caches.open(key);
      for(const path of paths){
        if(out[path])continue;
        const file=await cache.match('/'+path);
        if(!file?.ok)continue;
        const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
        out[path]=[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
      }
    }
    return out;
  },{old,paths:[identitySheet,identityClient,playback,...sound,...inbox,...city,pet,...viewers,...cached,checkout,converter]});
  for(const path of [identityClient,playback,...sound,...inbox])assert.match(previous[path],/^[0-9a-f]{64}$/);
  // A previously opened role card can receive one changed extension.
  // Use the hashes of the actual old responses, not a fixed transfer list.
  const replacePanel=cached.filter(path=>previous[path]!==files.hashes[path]);
  for(const path of cached)assert.match(previous[path],/^[0-9a-f]{64}$/,path);
  if(stale && cached.includes(unavailable))assert.ok(replacePanel.includes(unavailable));
  assert.match(previous[checkout],/^[0-9a-f]{64}$/);
  const replaceCheckout=previous[checkout]!==files.hashes[checkout];
  assert.match(previous[converter],/^[0-9a-f]{64}$/);
  const replaceConverter=previous[converter]!==files.hashes[converter];
  if(stale)assert.ok(replaceConverter);
  const replaceIdentity=previous[identitySheet]!==files.hashes[identitySheet];
  if(stale)assert.ok(replaceIdentity);
  // Compare with the bytes the old login screen actually cached.
  // Identity CSS and the connection adapter can change independently.
  assert.match(files.hashes[identityClient],/^[0-9a-f]{64}$/);
  const replaceClient=previous[identityClient]!==files.hashes[identityClient];
  const replacePlayback=previous[playback]!==files.hashes[playback];
  const replaceInbox=inbox.filter(path=>previous[path]!==files.hashes[path]);
  // Reading from both of the old caches makes the expected list independent
  // of the new worker. An unused city bundle must not cause any downloads.
  const replaceCity=previous[city[0]] ? city.filter(path=>previous[path]!==files.hashes[path]) : [];
  const replaceViewers=viewers.filter(path=>(previous[path] ||
    callView.includes(path) && previous[callView[0]]) && previous[path]!==files.hashes[path]);
  const replacePet=!!previous[pet] && previous[pet]!==files.hashes[pet];
  const replaceSound=sound.filter(path=>previous[path]!==files.hashes[path]);
  if(mode==='voice'){
    assert.ok(replacePlayback);
    assert.ok(replaceSound.includes(sound[0]));
    assert.ok(replaceSound.includes('yw-stt.js'));
    assert.ok(replaceSound.includes('yw-audio.js'));
  }
  if(mode==='inbox')assert.equal(replaceInbox.filter(path=>path.endsWith('.js')).length,3);
  return {mode,cached,replacePanel,replaceCheckout,replaceConverter,files:known.length,replaceIdentity,replaceClient,replacePlayback,replaceSound,replaceInbox,replaceCity,replacePet,replaceViewers};
}
export function requests(log,files,before){
  // If the full topic library was used, yw-hans.js is a required request
  // and the optional warm-up pass must not overwrite its validated response.
  const topics=log.some(r=>r.name==='os/topics-data.js');
  if(!files.roomVisited)assert.ok(!log.some(r=>r.name===probe),'unvisited room started a GPU download');
  assert.ok(!log.some(r=>files.unusedPanel.includes(r.name)),'unopened panel downloaded');
  const hits=log.filter(r=>files.paths.includes(r.name));
  const wanted=panel.filter(path=>!before.cached.includes(path)||before.replacePanel.includes(path));
  if(before.replaceCheckout)wanted.push(checkout);
  if(topics||before.replaceConverter)wanted.push(converter);
  if(before.replaceIdentity)wanted.push(identitySheet);
  if(before.replaceClient)wanted.push(identityClient);
  if(before.replacePet) wanted.push(pet);
  wanted.push(...before.replaceViewers);
  wanted.push(...before.replaceInbox,...before.replaceSound,...before.replaceCity);
  if(before.replacePlayback && log.some(r=>['os/chat-voice.js','os/Angel.html'].includes(r.name)))
    wanted.push(playback);
  assert.deepEqual(hits.map(r=>r.name).sort(),wanted.sort());
  for(const hit of hits){
    if(hit.name===unavailable)assert.equal(hit.status,503);
    else if(hit.status===304 && (
      hit.name===identityClient && before.replaceClient ||
      hit.name===identitySheet && before.replaceIdentity ||
      hit.name===checkout && before.replaceCheckout ||
      hit.name===converter && before.replaceConverter ||
      before.replaceSound.includes(hit.name) ||
      mode==='inbox' && (inbox.includes(hit.name)||before.replaceViewers.includes(hit.name)))){
      // WebKit may keep a successful static fetch from the interrupted
      // update. Require both a prior 200 and this exact release's ETag.
      // verify() also checks the installed body while disconnected.
      assert.equal(hit.bytes,0,hit.name);
      assert.match(files.hashes[hit.name],/^[a-f0-9]{64}$/,hit.name);
      assert.equal(hit.revalidated,'"'+files.hashes[hit.name]+'"',hit.name);
    }
    else if(hit.name===checkout || hit.name===identitySheet || hit.name===identityClient || hit.name===pet || viewers.includes(hit.name) || city.includes(hit.name) || panel.includes(hit.name) || inbox.includes(hit.name) || hit.name===playback || sound.includes(hit.name))assert.equal(hit.status,200,hit.name);
    else assert.ok([200,304].includes(hit.status));
  }
  return hits;
}
async function searchWithoutNetwork(chat,audit){
  const path='/os/chat-search-worker.js';
  const {absent,skipped}=await audit([path]);
  assert.deepEqual({absent,skipped},{absent:[],skipped:[]});
  // Exercise both the worker and its importScripts dependency on the first
  // disconnected launch. The previous version may not have used search.
  const reply=await chat.evaluate(async path=>{
    const worker=new Worker(path);
    let timer;
    try{
      return await new Promise((resolve,reject)=>{
        timer=setTimeout(()=>reject(Error('offline search timeout')),10000);
        worker.onerror=event=>reject(Error(event.message||'offline worker load failed'));
        worker.onmessage=({data})=>{
          if(data.id===1&&data.value?.layout===2&&data.value.visible===1)
            worker.postMessage({id:2,needle:'離線'});
          else resolve(data);
        };
        worker.postMessage({id:1,buffers:[new TextEncoder().encode('T離線搜尋')],keys:['[93]']});
      });
    }finally{
      clearTimeout(timer);
      worker.terminate();
    }
  },path);
  assert.deepEqual(reply,{id:2,value:[93]});
}
export async function verify(chat,files,audit,online=false){
  const card=await inspect(chat,stale);
  assert.equal(card.online,online);
  await searchWithoutNetwork(chat,audit);
  await chat.waitForFunction(()=>typeof window.WarmthVN?.open==='function' && window.top.__ywDiscover?.entries?.length===3);
  await chat.waitForFunction(()=>window.WXM?.kit && window.WarmthFriends && document.querySelector('.wx-nav'));
  assert.equal(await chat.evaluate(()=>!!window.__stkPlus && !!WOS.instance()?.__stkp),true);
  // Opening the panel offline needs the actual text catalogue, not just
  // a cached URL or the still-visible sticker tab.
  await chat.waitForFunction(()=>window.__ywEmoji && window.YWKaomoji?.groups().some(group=>
    group.k!=='mine' && window.YWKaomoji.list(group.k).length>0));
  assert.equal(await chat.evaluate(()=>typeof window.top.YWVoiceOut?.speakLong),'function');
  assert.equal(await chat.evaluate(()=>typeof window.top.YWVoiceAPI?.builtinMap),'function');
  assert.equal(await chat.evaluate(()=>typeof window.top.YWSTT?.dictate),'function');
  const report=await audit(files.paths.map(path=>'/'+path));
  assert.equal(report.hashes['/'+identityClient],files.hashes[identityClient]);
  assert.equal(report.hashes['/'+identitySheet],files.hashes[identitySheet]);
  assert.equal(report.hashes['/'+checkout],files.hashes[checkout]);
  assert.equal(report.hashes['/'+converter],files.hashes[converter]);
  for(const path of sound)assert.equal(report.hashes['/'+path],files.hashes[path],path);
  assert.deepEqual(report.skipped,[]);
  assert.deepEqual(report.absent.slice().sort(),[...changed,...files.added].map(path=>'/'+path).sort());
  assert.equal(Object.keys(report.hashes).length,files.paths.length-changed.length-files.added.length);
  if(mode==='visited' && files.fallbackReady){
    assert.equal(report.hashes['/'+fallbackFonts[0]],files.hashes[fallbackFonts[0]]);
    assert.equal(await chat.evaluate(async path=>{
      const face=new FontFace('offline serif','url("/'+path+'") format("woff2")');
      return (await face.load()).status;
    },fallbackFonts[0]),'loaded');
  }
  if(files.roomVisited){
    assert.equal(report.hashes['/'+probe],files.hashes[probe]);
    assert.equal(await chat.evaluate(async path=>typeof (await import('/'+path)).detectGPU,probe),'function');
  }
  if(mode==='studio'){
    assert.equal(report.hashes['/'+studio],files.hashes[studio]);
    await visitStudio(chat);
  }
  return {...report,card};
}
export async function reconnected(files,audit){
  const report=await audit(files.paths.map(path=>'/'+path));
  assert.deepEqual(report.absent,[]);
  assert.equal(Object.keys(report.hashes).length,files.paths.length);
  return report;
}
