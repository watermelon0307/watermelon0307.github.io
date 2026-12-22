// Upgrade from the old Avatar and Theater pages. Open a genuine VRM
// through the production viewer before upgrading. Its bytes stay in IDB.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {robot} from './stage-model.mjs';

const viewer='vendor/three-vrm/three-vrm.bundle.min.js';
const files=['os/Avatar.html','os/Theater.html','os/Stage.html','os/avatar-stage.html',
  'os/avatar.js?v=20261221looks','os/avatar.css?v=20261221looks','os/avatar-store.js?v=20261221looks',
  'os/avatar-stage.js?v=20261221role','os/l2d-emotion.js','os/wardrobe.js?v=20261221looks',
  'os/theater.js?v=20261218b','os/theater.css?v=20261207a','yw-stage.js','yw-files.js','os/Files.html',
  'os/shared/markup.mjs','os/shared/uuid.mjs','os/album-store.js',
  ...['app.mjs','views.mjs','backdrop.mjs','media.mjs','cast.mjs','strings.mjs','stage.css',
    'cues.mjs','cues.css','story.mjs','story.css','ambience.mjs','picture.mjs','direction.mjs','routes.mjs','sample.mjs','figures.mjs'].map(x=>'os/stage/'+x)];
async function frame(page,name){
  const el=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe');
  return (await el.elementHandle({timeout:16000})).contentFrame();
}
async function app(page,name){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{ if (WarmthOS.depth) WarmthOS.home(); });
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(name=>WarmthOS.nav(name+'.html',{}),name);
  return frame(page,name);
}
export async function prepare(page,old){
  const theater=await app(page,'Theater');
  await theater.locator('#thview').waitFor();
  const av=await app(page,'Avatar');
  await av.locator('[data-t=pick][data-id=offline_char]').waitFor();
  const data=await av.evaluate(async encoded=>{
    const file=new File([Uint8Array.from(atob(encoded),x=>x.charCodeAt(0))],'vega.vrm');
    const meta=await YWAvatars.importVRM(file);
    const b=YWAvatars.bind('offline_char',meta,{scale:1.1});
    // Create the wardrobe entry with the original build, before the
    // interrupted upgrade. Keep its stable id through the new editor.
    const shelf=await YWAvatars.changeLook('offline_char',0,'capture',{name:'星星',expected:JSON.stringify(b)});
    return {look:shelf.items[0].id,id:meta.id,gl:!!document.createElement('canvas').getContext('webgl2')};
  },robot().toString('base64'));
  await av.locator('[data-t=pick][data-id=offline_char]').click();
  if(data.gl)await av.waitForFunction(()=>document.querySelector('#avpv iframe')?.contentWindow?.YWAvatarStage?.state.state==='ready',null,{timeout:24000});
  await page.waitForFunction(async({paths,old})=>{
    const c=await caches.open('yw-shell-'+old);
    const p=await caches.open('yw-pages-'+old);
    return (await Promise.all(paths.map(async path=>!!(await c.match('/'+path)||await p.match('/'+path))))).every(Boolean);
  },{paths:['os/Theater.html','os/Avatar.html',...(data.gl?[viewer]:[])],old},{timeout:18000});
  return data;
}
export async function verify(page,build,data,restart){
  const hashes=await page.evaluate(async({build,all})=>{
    const c=await caches.open('yw-shell-'+build),result={};
    for(const path of all) {
      const asset=await c.match('/'+path);
      if(!asset?.ok)throw Error('Missing '+path);
      const bytes=await crypto.subtle.digest('SHA-256',await asset.arrayBuffer());
      result[path]=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
    }
    if(await c.match('/vendor/live2d/live2dcubismcore.min.js'))throw Error('unused renderer');
    return result;
  },{build,all:[...files,...(data.gl?[viewer]:[])]});
  for(const [path,hash] of Object.entries(hashes)) {
    const expected=createHash('sha256').update(await readFile(new URL('../../'+path,import.meta.url))).digest('hex');
    assert.equal(hash,expected,path);
  }
  const av=await app(page,'Avatar');
  await av.locator('[data-t=pick][data-id=offline_char]').click();
  const details=await av.evaluate(async()=>{
    const a=YWAvatars,b=a.binding('offline_char');
    const shelf=await a.looks('offline_char');
    const old=shelf.items[0],expected=JSON.stringify(a.update('offline_char',{scale:.83}));
    const next=await a.changeLook('offline_char',shelf.rev,'update',{id:old.id,expected});
    return {model:b.model,scale:b.scale,look:next.items[0].id,previous:!!next.items[0].previousAt};
  });
  assert.deepEqual(details,{model:data.id,scale:1.1,look:data.look,previous:true});
  const enter=async()=>{
    const th=await app(page,'Theater');
    await th.locator('[data-t=stage]').click();
    return frame(page,'Stage');
  };
  const t=await enter();
  await t.locator('[data-op=new]').click();
  await t.locator('[data-key=project]').fill('車站');
  await t.locator('[data-op=add-role]').click();
  await t.locator('[data-key=name]').fill('燈塔守衛');
  await t.locator('[data-key=cast]').selectOption('offline_char');
  await t.locator('[data-key=look]').selectOption(details.look);
  await t.locator('[data-op=write]').click();
  await t.locator('[data-key=title]').fill('旅程');
  await t.locator('[data-key=role]').selectOption({index:1});
  await t.locator('[data-key=feeling]').selectOption('think');
  await t.locator('[data-key=text]').fill('下一站，就是我們的目的地。');
  // Verify that the editor applied the last input before entering the
  // player. Do not mistake a skipped tab click for a missing renderer.
  assert.equal(await t.locator('[data-key=feeling]').inputValue(),'think');
  await t.locator('[data-op=run]').click();
  await t.locator('[data-op=run].active').waitFor();
  await t.locator('[data-op=save]').click();
  await t.locator('#status').filter({hasText:'已儲存'}).waitFor();
  await t.locator('[data-op=begin]').click();
  const rendered=async fr=>{
    if (!data.gl)return;
    await fr.waitForFunction(()=>document.querySelector('#person iframe')?.contentWindow?.YWAvatarStage?.state.state==='ready',null,{timeout:25000});
    const state=await fr.evaluate(()=>{
      const {emotion,cfg,id}=document.querySelector('#person iframe').contentWindow.YWAvatarStage.state;
      return {emotion,scale:cfg.scale,id};
    });
    assert.deepEqual(state,{emotion:'think',scale:.83,id:data.id});
  };
  await rendered(t);
  // Other offline applications also create scripts. Reopen the specific
  // rehearsal we started, independent of shelf order and other test data.
  const selected=await t.evaluate(async()=>{
    const {items}=await WOS.api('/api/core/stage?q='+encodeURIComponent('車站'));
    return items.filter(x=>x.title==='車站').map(x=>x.id);
  });
  assert.equal(selected.length,1);
  await page.evaluate(()=>window.__yuwenLocal.flush());
  await restart();
  const again=await enter();
  assert.equal(await again.evaluate(()=>navigator.onLine),false);
  await again.locator('[data-op=open][data-k="'+selected[0]+'"]').click();
  await again.locator('[data-op=resume]').click();
  await again.getByText('下一站，就是我們的目的地。',{exact:true}).waitFor();
  await rendered(again);
  // A genuine offline reload must preserve both versions and their
  // stage reference. Restoring does not rewrite the call or the script.
  const roll=await again.evaluate(async look=>{
    const a=YWAvatars,cid='offline_char';
    const review=await WOS.api('/api/core/stage/looks/usage',{body:{cid,look,roleStamp:a.ticket(cid).scope}});
    const shelf=await a.looks(cid);
    await a.changeLook(cid,shelf.rev,'restore',{id:look});
    return {titles:review.titles,old:(await a.look(cid,look)).cfg.scale,
      previous:(await a.look(cid,look,{previous:true})).cfg.scale,call:a.binding(cid).scale};
  },data.look);
  assert.deepEqual(roll,{titles:['車站'],old:1.1,previous:.83,call:.83});
  await again.locator('[data-op=advance]').click();
  await again.getByText('演出結束',{exact:true}).waitFor();
  await again.locator('#nav [data-op=finish]').click();
  await again.locator('#back').click();
  await again.locator('[data-op=sample]').click();
  await again.locator('select[data-key=figure][data-i="0"]').selectOption('cat');
  await again.locator('[data-op=save]').click();
  await again.locator('#status').filter({hasText:'已儲存'}).waitFor();
  await again.locator('[data-op=run]').click();
  await again.locator('[data-op=begin]').click();
  await again.locator('[data-op=advance]').click();
  await again.locator('[data-op=advance]').click();
  await again.locator('#person .actor-art').waitFor();
  await again.locator('[data-op=marks]').click();
  page.once('dialog',d=>d.accept('回音'));
  await again.locator('[data-op=mark]').first().click();
  await again.locator('#status').filter({hasText:'已記下'}).waitFor();
  await again.locator('[data-op=choose]').last().click();
  await again.locator('[data-op=advance]').waitFor();
  const story=await again.evaluate(async()=>{
    const {items}=await WOS.api('/api/core/stage?q='+encodeURIComponent('零號月台'));
    return items.find(x=>x.title==='零號月台').id;
  });
  await page.evaluate(()=>window.__yuwenLocal.flush());
  await restart();
  const reader=await enter();
  await reader.locator('[data-op=open][data-k="'+story+'"]').click();
  await reader.locator('[data-op=marks]').click();
  page.once('dialog',d=>d.accept());
  await reader.locator('[data-op=recall]').click();
  await reader.locator('[data-op=choose]').last().waitFor();
  await reader.locator('#person .actor-art').waitFor();
  const row=await reader.evaluate(id=>WOS.api('/api/core/stage/'+id),story);
  assert.equal(row.slots[0].name,'回音');
  assert.equal(row.position.scene,0);assert.equal(row.position.line,2);
  assert.equal(row.visual.find(x=>x.id==='zero').figures.find(x=>x.role==='light').figure,'cat');
  await restart();
  return {files:Object.keys(hashes).length,renderer:data.gl,offline:true,resumed:true,bookmark:true,lookRestored:true};
}
