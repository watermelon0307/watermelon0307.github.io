// 遊戲大廳：目錄與檔案對得上、每一個入口都打得開並回得來、只列真的存檔、跑團能直接接著玩、舊桌面的三個圖示換成一個
// 跑法：node tools/games-test/hub.e2e.mjs
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {withAngel} from '../check/angel-fixture.mjs';
import {GAMES} from '../../os/games/catalog.mjs';
const os=p=>new URL('../../os/'+p,import.meta.url);
for (const g of GAMES) for (const f of [g.page+'.html','games/covers/'+g.page+'.webp']) assert.ok(existsSync(os(f)),f);
await withAngel(async page=>{
  const frame=async name=>{for (let i=0;i<150;i++) {const f=page.frames().find(x=>x.url().includes('/'+name));if (f) return f;await page.waitForTimeout(100);}throw Error('沒有打開 '+name);};
  const top=()=>page.evaluate(()=>{const f=document.querySelector('.wos-win.top iframe');return f?new URL(f.contentWindow.location.href).pathname.split('/').pop():'';});
  const until=async(want,why)=>{for (let i=0;i<120;i++) {if (await top()===want) return;await page.waitForTimeout(100);}assert.equal(await top(),want,why);};
  await page.evaluate(()=>WarmthOS.nav('Games.html'));
  const f=await frame('Games.html');await f.waitForSelector('.gm-tile');
  assert.equal(await f.locator('.gm-last').count(),0,'沒玩過就沒有「接著玩」');
  assert.equal(await f.locator('.gm-tile').count(),GAMES.length);
  await f.click('[data-kind=card]');assert.equal(await f.locator('.gm-tile').count(),GAMES.filter(x=>x.kinds.includes('card')).length);
  // 每一個入口（不重複）都開得起來，返回後回到遊戲
  const links=new Set(GAMES.map(x=>x.page+'.html'));
  for (const t of ['quest','riddle','party','make']) {
    await f.click('#gt-'+t);await f.waitForSelector('#gt-'+t+'[aria-selected=true]');
    for (const x of await f.$$eval('#gm-main [data-go]',l=>l.map(b=>b.dataset.go))) links.add(x);
    assert.ok(await f.$$eval('#gm-main img',l=>Promise.all(l.map(i=>{i.loading='eager';return i.decode().then(()=>true,()=>false);})).then(r=>r.every(Boolean))),t+' 的封面');
  }
  const part=process.argv[2]?.split('/').map(Number);   // node hub.e2e.mjs 1/3：入口分幾批，同時跑
  for (const [i,u] of [...links].entries()) {
    const file=u.split('#')[0];if (part&&i%part[1]!==part[0]-1) continue;
    await f.evaluate(h=>WOS.go(h),u);await until(file,u);
    await page.waitForTimeout(500);
    for (let i=0;i<4&&await top()!=='Games.html';i++) {await page.evaluate(()=>WarmthOS.back());await page.waitForTimeout(700);}
    await until('Games.html','從 '+u+' 回來');
  }
  if (!part||part[0]===1) {
    // 真的開一團，再從大廳接回來
    await f.evaluate(()=>WOS.go('TrpgClub.html'));const t=await frame('TrpgClub.html');await t.waitForSelector('[data-a=quick]');await t.click('[data-a=quick]');
    await t.waitForFunction(()=>window.__tr?.SAVES().length||document.querySelector('[data-a=start]'),null,{timeout:15000});
    if (await t.evaluate(()=>!__tr.SAVES().length)) {await t.click('[data-a=start]');await t.waitForFunction(()=>__tr.SAVES().length);}
    const id=await t.evaluate(()=>__tr.SAVES()[0].id);
    await page.evaluate(()=>WarmthOS.home());await page.waitForTimeout(800);await page.evaluate(()=>WarmthOS.nav('Games.html#quest'));
    const g=await frame('Games.html');await g.waitForSelector('#gt-quest[aria-selected=true]');await g.waitForSelector('.gm-last');
    assert.equal(await g.getAttribute('.gm-last','data-go'),'TrpgClub.html#run='+id);
    await g.click('.gm-last');await until('TrpgClub.html','接著玩');const r=await frame('TrpgClub.html');
    await r.waitForFunction(x=>window.__tr?.G?.s.id===x,id,{timeout:15000});
  }
  if (!part||part[0]===part[1]) {   // 舊桌面的三個圖示只留一個新的
    await page.evaluate(()=>{WarmthOS.home();localStorage.setItem('warmth.home.layout',JSON.stringify({v:1,L:{pages:[['gamecreator','notes','mystery']],dock:['chat','boardclub']},F:{},lib:[],fseq:0}));});
    const home=await frame('Home.dc.html');await home.evaluate(()=>location.reload()).catch(()=>{});await page.waitForTimeout(1500);
    const h=await frame('Home.dc.html');await h.waitForSelector('[data-app=games]');
    assert.deepEqual(await h.evaluate(()=>['games','gamecreator','mystery','boardclub'].map(k=>document.querySelectorAll('[data-app='+k+']').length)),[1,0,0,0]);
  }
},{width:390,height:844});
console.log('games hub e2e ok');
