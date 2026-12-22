// The base build must contain Voyage. For first release exercise the old
// cache name with the real current page and real persistent profile.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const files=['os/Voyage.html',...['app.mjs','views.mjs','art.mjs','home.mjs','stops.mjs','voyage.css','strings.mjs'].map(n=>'os/voyage/'+n)];
const coastFiles=[...['app','grid','engine','jobs','portrait','paper','view','panels','strings','workshop','controls','souvenir'].map(n=>'os/city/'+n+'.mjs'),'os/city/city.css'];
const streetFiles=[...['street','miniature','districts','commuter'].map(n=>'os/city/'+n+'.mjs'),'vendor/three/three.min.js'];
// The source version may predate the islands. Only require these files on the destination.
const tideFiles=['islands','tide-grid','tide-work','tide-engine','tide-journal','tide-art','tide-panels'].map(n=>'os/city/'+n+'.mjs');
const tideView='os/city/tide-street.mjs';
const companyFiles=[...['company','company-map','relay','outing','plan'].map(n=>'os/city/'+n+'.mjs'),'os/shared/live.mjs','os/shared/link-room.mjs'];
const meetings=['os/city/meet.mjs','os/city/meet-model.mjs','os/city/garden.mjs','os/city/garden-model.mjs'];
const harbor=['os/city/harbor.mjs','os/city/harbor-model.mjs'];
const panes=['os/city/glass.mjs','os/city/glass-grid.mjs'];
let visited=false,used3d=false,team=false;
const homePage=(f)=>f.locator('#tabs [data-act=tab][data-id=map]').click();
async function enter(f){
  await f.locator('[data-act=coast]').click();
  await f.locator('#voyage[aria-busy=false] #coast:not([hidden]):is([data-mode="3d"],[data-mode=flat])').waitFor();
  return f.locator('#coast').getAttribute('data-mode');
}
async function ride(f,id,rev){
  const a=key=>f.locator('#city-sheet [data-city="'+key+'"][data-key="'+id+'"]').click();
  await f.locator('.ct-dock [data-city=rail]').click();await a('line');await a('ride');
  await f.locator('#coast[data-revision="'+rev+'"]').waitFor();
  await f.locator('#city-motion').waitFor({state:'hidden'});
}
async function cityFromAlbum(f){
  await f.locator('#dialog [data-act=cancel]').click();
  await homePage(f);return enter(f);
}
export function partialFiles(){
  return ['os/voyage/views.mjs','os/city/engine.mjs','os/city/tide-engine.mjs','os/city/tide-journal.mjs',...(used3d?['os/city/districts.mjs',tideView]:[]),...(team?['os/city/outing.mjs',...panes,...harbor,...meetings]:[])];
}
const common=['os/album-store.js','yw-voyage.js','os/Dream.html','os/rating.js','os/shared/markup.mjs','os/shared/uuid.mjs'];
async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home()});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Voyage.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Voyage"] iframe');
  await f.locator('#main[data-view=shelf]').waitFor();
  return f;
}
export async function prepare(page,old){
  assert.equal(await page.evaluate(async old=>!!await(await caches.open('yw-shell-'+old)).match('/os/Voyage.html'),old),false);
  const f=await visit(page);
  if(await f.locator('[data-act=meet]').count()){
    team=true;
    await f.locator('[data-act=meet]').click();
    await f.locator('#city-sheet [role=alert]').waitFor();
    assert(!await f.locator('#city-view').count());
    await f.locator('#city-sheet [data-city=return]').click();
  }
  const action=x=>f.locator('[data-act="'+x+'"]').first().click();
  await action('new');
  await f.locator('#companion').selectOption('offline_char');
  await f.locator('#title').fill('斷線的月臺');
  await action('begin');
  await f.locator('[data-act=path][data-id=peak]').click();
  await action('choose');
  await f.locator('[data-act=card][data-id=peak00]').waitFor();
  await f.locator('#dialog [data-act=cancel]').click();
  await homePage(f);
  if(await f.locator('[data-act=coast]').count()){
    visited=true;
    used3d=(await enter(f))==='3d';
    await ride(f,1,2);
  }
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.waitForFunction(async({files,old})=>{
    const one=await caches.open('yw-shell-'+old),two=await caches.open('yw-pages-'+old);
    return (await Promise.all(files.map(async path=>!!(await one.match('/'+path)||await two.match('/'+path))))).every(Boolean);
  },{old,files:[...files,...(visited?coastFiles:[]),...(used3d?streetFiles:[]),...(team?companyFiles:[])]});
}
async function check(page,rev){
  const f=await visit(page);
  await f.locator('[data-act=open]').filter({hasText:'斷線的月臺'}).first().click();
  await f.locator('main[data-rev="'+rev+'"]').waitFor();
  await f.locator('[data-act=tab][data-id=album]').click();
  await f.locator('[data-act=card][data-id=peak00]').first().click();
  return f;
}
export async function rollback(page){
  const f=await check(page,visited?2:1);
  if(visited){
    await cityFromAlbum(f);
    await f.locator('#city-status [data-city=spot][data-key="8"]').waitFor();
  }
}
export async function verify(page,build,boot){
  const hashes=await page.evaluate(async({build,files,team})=>{
    const c=await caches.open('yw-shell-'+build),result={};
    if(await c.match('/os/voyage/room3d.mjs'))throw Error('Fetched a 3D preview before use');
    if(!team&&await c.match('/os/city/company.mjs'))throw Error('Fetched the outing before use');
    for(const key of await c.keys())assertPublic(key.url);
    function assertPublic(url){if(new URL(url).pathname.includes('/api/'))throw Error('private entry in cache')}
    for(const path of files){
      const r=await c.match('/'+path);
      if(!r)throw Error('missing asset '+path);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      result[path]=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{build,team,files:[...files,...common,...coastFiles,...tideFiles,...(used3d?[...streetFiles,tideView]:[]),...(team?[...companyFiles,...panes,...harbor,...meetings]:[])]});
  for(const [path,hash] of Object.entries(hashes)){
    const body=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hash,createHash('sha256').update(body).digest('hex'),path);
  }
  const rev=visited?2:1;
  const f=await check(page,rev);
  await f.locator('#dialog [data-act=cancel]').click();
  await homePage(f);
  await f.locator('[data-act=meet]').click();
  if(team){
    await f.locator('#city-sheet [role=alert]').waitFor();
    assert.equal(await f.locator('#city-view').count(),0);
    await f.locator('#city-sheet [data-city=return]').click();
  }else{
    await f.locator('#toast').waitFor();
    assert.equal(await f.locator('#coast').isVisible(),false);
  }
  await f.locator('[data-act=tab][data-id=album]').click();
  await f.locator('[data-act=card][data-id=peak00]').first().click();
  await f.locator('[data-act=edit]').click();
  await f.locator('#note').fill('旅途中離線寫下的短記');
  await f.locator('[data-act=note]').click();
  await f.locator('main[data-rev="'+(rev+1)+'"]').waitFor();
  const mode=await cityFromAlbum(f);
  if(used3d)assert.equal(mode,'3d');
  const start=visited?8:0;
  await f.locator('#city-status [data-city=spot][data-key="'+start+'"]').waitFor();
  await ride(f,5,rev+2);
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  const inland=await check(page,rev+2);
  assert.equal(await inland.locator('blockquote').textContent(),'旅途中離線寫下的短記');
  await cityFromAlbum(inland);
  await inland.locator('#city-status [data-city=spot][data-key="40"]').waitFor();
  const cross=async(view,open,confirm,to)=>{
    await view.locator('.ct-dock [data-city=rail]').click();
    for(const key of [open,confirm])await view.locator('#city-sheet [data-city="'+key+'"]').click();
    await view.locator('#voyage[aria-busy=false] #coast[data-region='+to+']:is([data-mode="3d"],[data-mode=flat])').waitFor();
    if(used3d)assert.equal(await view.locator('#coast').getAttribute('data-mode'),'3d');
  };
  // The islands were never opened online. Board, sail and reopen there on
  // another cold boot without losing the original coast, note or stamp.
  await cross(inland,'islands','tide-embark','islands');
  await ride(inland,2,rev+4);
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  const restored=await check(page,rev+4);
  assert.equal(await restored.locator('blockquote').textContent(),'旅途中離線寫下的短記');
  await cityFromAlbum(restored);
  await restored.locator('#coast[data-region=islands] #city-status [data-city=spot][data-key="16"]').waitFor();
  // Take one observation into the Dream review and decline it. The owner
  // still has the observation, but none of the dream memories may change.
  const tap=async(key,id)=>{
    const sel='[data-city="'+key+'"]'+(id==null?'':'[data-key="'+id+'"]');
    const source=await restored.locator('#city-sheet[open]').count()?'#city-sheet ':key==='spot'?'#city-status ':'';
    await restored.locator('#voyage[aria-busy=false] '+source+sel).first().click();
  };
  const stopped=async()=>{
    await restored.locator('#voyage[aria-busy=false] #city-motion[hidden]').waitFor({state:'attached'});
  };
  await tap('log');await tap('spot',18);await tap('walk',18);await stopped();
  await tap('spot',18);
  if(await restored.locator('#city-sheet [data-city=wait]').count())await tap('wait',0);
  await tap('tide-note',8);
  const memo=()=>page.evaluate(()=>YWVecMemApp.db.all('SELECT id,data FROM dl_lines ORDER BY id')
    .map(({id,data})=>[id,JSON.parse(data).saga?.text||'']));
  const prior=await memo();
  await tap('tide-dream',8);
  const dream=page.frameLocator('.wos-win.top.ready[data-page="Dream"] iframe');
  await dream.locator('[data-s=append-trip]').waitFor();
  assert.match(await dream.locator('#drTrip ~ .dr-cut').first().textContent(),/橙尾蝶/);
  await dream.locator('[data-s=x]').last().click();
  assert.deepEqual(await memo(),prior);
  await dream.locator('[data-t=menu]').first().click();
  await dream.locator('[data-s=voyage]').click();
  await restored.locator('main[data-view=map]').waitFor();
  await enter(restored);
  await tap('index');await tap('spot',16);await tap('walk',16);await stopped();
  await cross(restored,'return','tide-return','coast');
  await restored.locator('#city-status [data-city=spot][data-key="40"]').waitFor();
  await restored.locator('[data-city=exit]').click();
  await restored.locator('[data-act=tab][data-id=album]').click();
  await restored.locator('[data-act=card][data-id=peak00]').first().click();
  await restored.locator('[data-act=remember]').click();
  const d=page.frameLocator('.wos-win.top.ready[data-page="Dream"] iframe');
  await d.locator('[data-s=append-trip]').waitFor();
  // The cross-app preview leaves a cached Dream inside this specific
  // conversation. Decline the import and follow the real back stack so
  // the subsequent offline role audit starts in My Dreams as usual.
  const before=await memo();
  assert(before.length>0);
  await d.locator('[data-s="x"]').last().click();
  await d.locator('#drTrip').waitFor({state:'detached'});
  await d.locator('[data-t="back"]').first().click();
  await d.locator('[data-t="back"]').first().click();
  await d.locator('#drview [data-t="new"]').waitFor();
  assert.deepEqual(await memo(),before,'declined trip must not enter a dream');
  return {checked:Object.keys(hashes).length,visited,used3d,mode,team,islands:true,observation:true};
}
