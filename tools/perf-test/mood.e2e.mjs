// 心情日曆：你的紀錄會存起來（warmth.mood.v1，依身分分開），過去沒有紀錄的日子是空的，
// TA 那一欄只放真的資料（現在的心情＋這台裝置的狀態快照），照角色的「顯示心情」設定，沒有寫死的 TA 回話。
// 用真的 SQLite（本機後端）和一個隔離的帳號；不連網、不需要 AI 服務。
//   PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/perf-test/mood.e2e.mjs
//   MOOD_SHOTS=<資料夾>：另外存 390×844、820×1180 的截圖（空的月份、有資料的月份、某一天、統計、TA 不顯示心情／沒開情緒引擎）
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {boot,openApp,putSnaps,IDS,NAMES,USER,snapValues} from './mood-fixture.mjs';

const SHOTS=process.env.MOOD_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS,{recursive:true});
const KEY='warmth.mood.v1';
// 舊版寫死的 TA 回話（CMT）：一句都不能再出現
const OLD_LINES=['看你開心，我也是。','……是因為誰？','這樣就很好。','我也是。','早點睡，別硬撐。','要不要打給我？','誰惹你了，說。','出來走走，我陪你。'];
const now=new Date(), Y=now.getFullYear(), M=now.getMonth(), D=now.getDate();
const p2=n=>String(n).padStart(2,'0');
const dayKey=(y,m,d)=>y+'-'+p2(m+1)+'-'+p2(d);
const result={};
// The store accepts real calendar dates only. Use the local calendar at
// noon, including on month boundaries and across DST, never a day zero.
function yesterday(y,m,d){
  const date=new Date(y,m,d-1,12);
  return [date.getFullYear(),date.getMonth(),date.getDate()];
}
assert.deepEqual(yesterday(2027,0,1),[2026,11,31]);
assert.deepEqual(yesterday(2024,2,1),[2024,1,29]);
assert.deepEqual(yesterday(2025,2,1),[2025,1,28]);
assert.deepEqual(yesterday(2026,4,1),[2026,3,30]);

// 舊程式的亂數歷史、寫死的回話都拿掉了
{
  const src=readFileSync(new URL('../../os/Mood.dc.html',import.meta.url),'utf8');
  for (const line of OLD_LINES) assert.ok(!src.includes("'"+line+"'"),'Mood.dc.html 不能再有寫死的 TA 回話：'+line);
  assert.ok(!/\bCMT\b|\bHIS\b|rnd\(n/.test(src),'Mood.dc.html 不能再有 CMT／HIS／亂數歷史');
}

async function shot(page,name) {
  if (!SHOTS) return;
  await page.waitForTimeout(700);
  await page.screenshot({path:join(SHOTS,name+'.png')});
}
const cellsOf=frame=>frame.evaluate(()=>[...document.querySelectorAll('button[aria-label]')].map(b=>b.getAttribute('aria-label')).filter(a=>/^\d+ 月 \d+ 日/.test(a)));
const cellOf=async(frame,d)=>(await cellsOf(frame)).find(a=>a.startsWith((M+1)+' 月 '+d+' 日'))||'';
const settle=frame=>frame.waitForFunction(()=>{ const s=WOS.instance().state; return s.ta.st!=='loading' && s.sim.st!=='loading' && !s.anim; },null,{timeout:15000});
async function pin(page,frame,k) {
  await frame.evaluate(id=>{ localStorage.setItem('warmth.home.duo.cfg',JSON.stringify({cid:id})); WOS.instance().loadTa(); },IDS[k]);
  await frame.waitForFunction(id=>WOS.instance().state.ta.id===id && WOS.instance().state.ta.st!=='loading',IDS[k],{timeout:15000});
  await settle(frame);
  // A role change can reach the component before WebKit presents the new line.
  await frame.waitForFunction(()=>{
    const line=document.querySelector('[data-ta-line]'), app=WOS.instance();
    return line?.dataset.taLine===app.state.ta.st && line.innerText.includes(app.taLine());
  });
}
async function pickMood(frame,name,note) {
  await frame.locator('button[aria-label="'+name+'"]').click();
  if (note!=null) { await frame.locator('#mnote').fill(note); await frame.locator('#mnote').dispatchEvent('change'); }
  await frame.getByRole('button',{name:'記下來',exact:true}).click();
}
// textContent：收起來的面板（visibility 動畫中）也算在內
const textOf=frame=>frame.locator('#dc-root').evaluate(e=>e.textContent);
const tc=loc=>loc.evaluate(e=>e.textContent);
function noOldLines(text,where) { for (const line of OLD_LINES.filter(l=>l.length>4)) assert.ok(!text.includes(line),where+'不能出現寫死的 TA 回話：'+line); }

// ---------- 手機：存檔、空的月份、TA 那一欄 ----------
const past=D>3 ? D-3 : 0, past2=D>4 ? D-4 : 0;   // 這個月已經過去的兩天（月初前三天就只測今天）
{
  const {browser,context,page,base,srv,errors,ready}=await boot({width:390,height:844});
  try {
    let mood=await openApp(page,'Mood','Mood.dc.html');
    // 林知夏在「三天前」有一筆狀態快照（喜悅最高）；上個月沒有
    if (past) await putSnaps(mood,[{cid:IDS.a,at:new Date(Y,M,past,21,40).getTime(),v:snapValues('delight')},{cid:IDS.a,at:new Date(Y,M,past,9,10).getTime(),v:snapValues('sadness')}]);
    await mood.evaluate(()=>WOS.instance().loadTa());
    await mood.waitForFunction(()=>WOS.instance().state.ta.st==='ok',null,{timeout:15000});
    await settle(mood);
    const label=await page.evaluate(async id=>(await (await fetch('/api/characters/'+id+'/state')).json()).label,IDS.a);
    const line=await mood.locator('[data-ta-line]').innerText();
    assert.match(line,/方塊是林知夏的模擬心情/); assert.match(line,/依資料整理/);
    assert.match(await cellOf(mood,D),new RegExp('還沒記錄，林知夏：'+label+'$'),'今天：TA 現在的心情');
    if (past) {
      assert.match(await cellOf(mood,past),/林知夏（模擬）：喜悅$/,'有快照的日子：當天最後一筆（21:40 的喜悅，不是 9:10 的悲傷）');
      assert.ok(!(await cellOf(mood,past2)).includes('林知夏'),'沒有快照的日子沒有方塊');
    }
    // 還沒記錄：過去的日子都是空的，沒有亂數心情
    const before=await cellsOf(mood);
    assert.ok(before.every(a=>!a.includes('，我：')),'還沒記錄時沒有任何一天有你的心情：'+before.filter(a=>a.includes('我：')));
    noOldLines(await textOf(mood),'打開時');
    // 記今天：開心＋一句話
    await mood.getByRole('button',{name:'記錄今天的心情'}).click();
    await pickMood(mood,'開心','今天去看了海');
    await mood.waitForFunction(()=>/今天的心情記下來了/.test(WOS.instance().state.bub.text));
    const raw=await mood.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
    assert.deepEqual({mood:raw.days[dayKey(Y,M,D)].mood,note:raw.days[dayKey(Y,M,D)].note,lock:raw.days[dayKey(Y,M,D)].lock},{mood:0,note:'今天去看了海',lock:false});
    assert.equal(raw.v,1);
    // 補記之前的一天（難過，上鎖）
    if (past2) {
      await mood.locator('button[aria-label^="'+(M+1)+' 月 '+past2+' 日"]').click();
      await mood.getByRole('switch',{name:'日記上鎖'}).click();
      await pickMood(mood,'難過','有點累');
      await mood.waitForFunction(d=>!!WOS.instance().state.mine[d],past2);
    }
    if (past) {
      await mood.locator('button[aria-label^="'+(M+1)+' 月 '+past+' 日"]').click();
      await pickMood(mood,'平靜',null);
      await mood.waitForFunction(d=>!!WOS.instance().state.mine[d],past);
    }
    // 記完不會冒出 TA 的回話；泡泡是系統的一句
    const after=await textOf(mood);
    noOldLines(after,'記錄之後');
    assert.ok(!/林知夏：/.test(after.replace(/\n/g,' ')),'泡泡不是 TA 說的話');
    await shot(page,'mood-seeded-390');
    // 某一天：今天的 TA 是「現在」；有快照的那天寫快照的時間；上鎖的日記要點了才顯示
    await mood.locator('button[aria-label^="'+(M+1)+' 月 '+D+' 日"]').click();
    await mood.waitForFunction(()=>WOS.instance().state.kind==='day' && WOS.instance().state.sheet);
    let card=mood.locator('[data-ta-card]');
    assert.equal(await card.getAttribute('data-ta-card'),'ok-now');
    assert.match(await tc(card),new RegExp('心情「'+label+'」')); assert.match(await tc(card),/依資料整理/);
    assert.match(await textOf(mood),/今天去看了海/);
    await shot(page,'mood-day-390');
    await mood.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    if (past) {
      await mood.locator('button[aria-label^="'+(M+1)+' 月 '+past+' 日"]').click();
      await mood.waitForFunction(()=>WOS.instance().state.kind==='day' && WOS.instance().state.sheet);
      assert.equal(await card.getAttribute('data-ta-card'),'ok-sim');
      assert.match(await tc(card),/喜悅 82/); assert.match(await tc(card),/21:40/);
      await mood.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    }
    if (past2) {
      await mood.locator('button[aria-label^="'+(M+1)+' 月 '+past2+' 日"]').click();
      await mood.waitForFunction(()=>WOS.instance().state.kind==='day' && WOS.instance().state.sheet);
      assert.ok(!(await textOf(mood)).includes('有點累'),'上鎖的日記先不顯示');
      await mood.getByRole('button',{name:'顯示上鎖的日記'}).click();
      await mood.waitForFunction(()=>document.body.innerText.includes('有點累'));
      assert.match(await tc(card),/這天沒有林知夏的狀態快照/);
      await mood.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    }
    // 統計：只算真的紀錄
    await mood.getByRole('button',{name:'心情統計'}).click();
    await mood.waitForFunction(()=>WOS.instance().state.kind==='stats' && WOS.instance().state.sheet);
    const stats=await textOf(mood);
    assert.match(stats,/這個月你最常「/); assert.match(stats,/共記了 \d+ 天/);
    result.stats=stats.split('\n').filter(l=>/最常|共記了/.test(l));
    await shot(page,'mood-stats-390');
    await mood.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    // 重新整理：今天的紀錄還在
    await ready();
    mood=await openApp(page,'Mood','Mood.dc.html');
    card=mood.locator('[data-ta-card]');
    await settle(mood);
    assert.match(await cellOf(mood,D),/，我：開心/,'重新整理後今天的心情還在');
    assert.equal(await mood.evaluate((d)=>YWMoodStore.get(d[0],d[1],d[2]).note,[Y,M,D]),'今天去看了海');
    // 上個月：沒有紀錄就是空的（舊版會用亂數畫滿 84% 的日子）
    await mood.getByRole('button',{name:'上個月'}).click();
    await mood.waitForFunction(m=>WOS.instance().state.m===m && !WOS.instance().state.anim,(M+11)%12);
    await settle(mood);
    const prev=await cellsOf(mood);
    result.prevMonth=prev.length;
    assert.ok(prev.length>=28,'上個月的格子都在');
    assert.ok(prev.every(a=>/，還沒記錄$/.test(a)),'上個月沒有資料的格子是空的：'+prev.filter(a=>!/，還沒記錄$/.test(a)));
    const beans=await mood.evaluate(()=>WOS.instance().renderVals().cells.filter(c=>c.hid==='false').map(c=>[c.me.c,c.hisOp]));
    assert.ok(beans.every(([c,op])=>c==='none' && op===0),'上個月沒有任何上色的心情');
    assert.match(await tc(mood.locator('[data-empty-month]')),/沒有你的紀錄。點哪一天都可以補記/,'空的月份說原因');
    await shot(page,'mood-empty-390');
    await mood.getByRole('button',{name:'下個月'}).click();
    await mood.waitForFunction(m=>WOS.instance().state.m===m && !WOS.instance().state.anim,M);
    // 周未眠：設定不顯示心情 → 沒有方塊、說原因、連到角色設定
    if (past) await putSnaps(mood,[{cid:IDS.b,at:new Date(Y,M,past,20,0).getTime(),v:snapValues('anger')}]);
    await pin(page,mood,'b');
    assert.match(await mood.locator('[data-ta-line]').innerText(),/周未眠設定不顯示心情，沒有方塊/);
    const hiddenCells=await cellsOf(mood);
    assert.ok(hiddenCells.every(a=>!a.includes('周未眠')),'不顯示心情時一個方塊都沒有（快照也不畫）');
    await shot(page,'mood-hidden-390');
    await mood.locator('button[aria-label^="'+(M+1)+' 月 '+D+' 日"]').click();
    await mood.waitForFunction(()=>WOS.instance().state.kind==='day' && WOS.instance().state.sheet);
    assert.equal(await card.getAttribute('data-ta-card'),'hidden');
    assert.match(await tc(card),/周未眠設定不顯示心情/);
    assert.ok(!(await tc(card)).includes('依資料整理'));
    await mood.getByRole('button',{name:'打開周未眠的角色設定 ›'}).waitFor();
    await mood.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    // 許星河：情緒引擎關掉
    await pin(page,mood,'c');
    assert.match(await mood.locator('[data-ta-line]').innerText(),/許星河沒有開啟情緒引擎，沒有方塊/);
    assert.ok((await cellsOf(mood)).every(a=>!a.includes('許星河')));
    await shot(page,'mood-off-390');
    // 打開角色設定是真的：記下要開哪一位，打開角色創建頁
    await mood.locator('button[aria-label^="'+(M+1)+' 月 '+D+' 日"]').click();
    await mood.getByRole('button',{name:'打開許星河的角色設定 ›'}).click();
    // Create consumes and removes the one-shot navigation request on
    // startup. Assert the actual loaded record, even on a fast device.
    const editor=page.frameLocator('.wos-win.top.ready[data-page="Create"] iframe');
    await editor.getByText(NAMES.c,{exact:true}).first().waitFor({timeout:20000});
    const loaded=await editor.locator('body').evaluate(el=>{
      const state=el.ownerDocument.defaultView.YWCreate.S;
      return {view:state.view,status:state.cs?.st,id:state.cs?.id,character:state.edit?.ch?.id};
    });
    assert.deepEqual(loaded,{view:'cset',status:'ready',id:IDS.c,character:IDS.c});
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.charset.open')),null);
    noOldLines(await textOf(mood),'最後');
    assert.deepEqual(errors,[]);

    // ---------- 切換身分：小號看不到主身分的紀錄，反過來也一樣 ----------
    const raw2=await context.newPage();
    await raw2.route(base+'/raw-storage',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>raw</title>'}));
    raw2.on('pageerror',e=>errors.push(e.message));
    assert.equal((await raw2.goto(base+'/raw-storage'))?.status(),200);   // 這一頁沒有 yw-idn：看得到真正的鍵
    const asIdn=active=>raw2.evaluate(({user,active})=>{
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:user},access_token:'x'}));
      localStorage.setItem('yw.idn',JSON.stringify({acct:user,active,origin:'main',list:[{identity_id:'main',status:'active',is_origin:true},{identity_id:'side',status:'active'}]}));
    },{user:USER,active});
    const standalone=async()=>{
      const p=await context.newPage();
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(base+'/os/Mood.dc.html',{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>window.WOS?.instance?.()?.state?.ta?.st==='demo',null,{timeout:20000});
      return p;
    };
    await asIdn('side');
    let side=await standalone();
    assert.equal(await side.evaluate(()=>YWIdn.scope),'side');
    assert.match((await cellsOf(side.mainFrame())).find(a=>a.startsWith((M+1)+' 月 '+D+' 日')),/，還沒記錄$/,'小號看不到主身分今天的紀錄');
    assert.ok((await cellsOf(side.mainFrame())).every(a=>!a.includes('我：')),'小號一筆都看不到');
    await side.getByRole('button',{name:'記錄今天的心情'}).click();
    await pickMood(side.mainFrame(),'生氣','小號的心情');
    await side.waitForFunction(d=>!!WOS.instance().state.mine[d],D);
    assert.match(await side.locator('[data-ta-line]').innerText(),/預覽模式/);
    await side.close();
    const keys=await raw2.evaluate(k=>({main:JSON.parse(localStorage.getItem(k)),side:JSON.parse(localStorage.getItem('idn:side:'+k))}),KEY);
    assert.equal(keys.main.days[dayKey(Y,M,D)].mood,0,'主身分的紀錄沒被動到');
    assert.equal(keys.side.days[dayKey(Y,M,D)].mood,6,'小號的紀錄存在自己的鍵');
    assert.equal(Object.keys(keys.side.days).length,1);
    await asIdn('main');
    const main=await standalone();
    assert.equal(await main.evaluate(()=>YWIdn.scope),'');
    assert.match((await cellsOf(main.mainFrame())).find(a=>a.startsWith((M+1)+' 月 '+D+' 日')),/，我：開心/,'回到主身分：看到自己的紀錄，看不到小號的');
    await main.close();
    await raw2.evaluate(()=>{ localStorage.removeItem('yw.idn'); localStorage.removeItem('yowen_supabase_auth_v1'); });

    // ---------- 上限：滿了不默默丟掉舊的，照實說；刪掉一天就能再記 ----------
    const MAX=1500, first=new Date(Y,M,D-MAX);
    await raw2.evaluate(({k,first,MAX})=>{
      const days={}, d=new Date(first);
      for (let i=0;i<MAX;i++) { days[d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')]={mood:i%8,note:'',lock:false,at:1}; d.setDate(d.getDate()+1); }
      localStorage.setItem(k,JSON.stringify({v:1,days}));
    },{k:KEY,first:first.getTime(),MAX});
    const firstKey=dayKey(first.getFullYear(),first.getMonth(),first.getDate());
    let full=await standalone();
    await full.getByRole('button',{name:'記錄今天的心情'}).click();
    await pickMood(full.mainFrame(),'心動',null);
    await full.getByRole('alert').filter({hasText:'最多存 1500 天'}).waitFor();
    let count=await raw2.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
    assert.equal(Object.keys(count.days).length,MAX,'滿了：一筆都沒少');
    assert.ok(count.days[firstKey],'最舊的那一天還在（沒有默默刪掉）');
    assert.ok(!count.days[dayKey(Y,M,D)],'今天沒有偷偷擠進去');
    // 已經有的日子照樣可以改
    const prior=yesterday(Y,M,D);
    const [py,pm,pd]=prior;
    const priorKey=dayKey(...prior);
    assert.ok(count.days[priorKey]);
    assert.equal(await full.evaluate(d=>YWMoodStore.set(...d,{mood:2,note:'改過'}).ok,prior),true);
    // The receiver's WebKit process can see the previous localStorage
    // value briefly even after setItem returned in the writing tab.
    await raw2.waitForFunction(([k,day])=>JSON.parse(localStorage.getItem(k)).days[day]?.note==='改過',[KEY,priorKey]);
    const updated=await raw2.evaluate(k=>JSON.parse(localStorage.getItem(k)).days,KEY);
    assert.equal(updated[priorKey].note,'改過');
    assert.deepEqual(Object.keys(updated).sort(),Object.keys(count.days).sort());
    await full.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    await full.getByRole('button',{name:'心情統計'}).click();
    await full.getByText('到上限 1500 天').waitFor();
    await full.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    // 刪掉昨天（要按兩次），今天就記得進去
    const showMonth=async(name,y,m)=>{
      await full.getByRole('button',{name,exact:true}).click();
      await full.waitForFunction(([y,m])=>{
        const s=WOS.instance().state;
        return s.y===y && s.m===m && !s.anim;
      },[y,m]);
    };
    if (pm!==M) await showMonth('上個月',py,pm);
    await full.locator('button[aria-label^="'+(pm+1)+' 月 '+pd+' 日"]').click();
    await full.getByRole('button',{name:'刪除這天的紀錄'}).click();
    const confirm=full.getByRole('button',{name:'再按一次，刪掉這天的紀錄'});
    await confirm.waitFor();
    assert.ok(await full.evaluate(d=>!!YWMoodStore.get(...d),prior));
    await confirm.click();
    await full.waitForFunction(d=>!WOS.instance().state.mine[d],pd);
    if (pm!==M) await showMonth('下個月',Y,M);
    await full.getByRole('button',{name:'記錄今天的心情'}).click();
    await pickMood(full.mainFrame(),'心動',null);
    await full.waitForFunction(d=>WOS.instance().state.mine[d]?.mood===1,D);
    await raw2.waitForFunction(([k,day])=>JSON.parse(localStorage.getItem(k)).days[day]?.mood===1,[KEY,dayKey(Y,M,D)]);
    count=await raw2.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
    assert.equal(Object.keys(count.days).length,MAX);
    assert.equal(count.days[dayKey(Y,M,D)].mood,1);
    assert.equal(count.days[priorKey],undefined);
    // Only yesterday was explicitly removed. Leave every other day intact.
    delete updated[priorKey];
    delete count.days[dayKey(Y,M,D)];
    assert.deepEqual(count.days,updated);
    await full.close();
    // 讀不懂的舊資料：先另存 .bak 再寫
    await raw2.evaluate(k=>localStorage.setItem(k,'{broken'),KEY);
    const bak=await standalone();
    await bak.getByRole('button',{name:'記錄今天的心情'}).click();
    await pickMood(bak.mainFrame(),'想念',null);
    await bak.waitForFunction(d=>WOS.instance().state.mine[d]?.mood===3,D);
    await raw2.waitForFunction(k=>localStorage.getItem(k+'.bak')==='{broken' && localStorage.getItem(k)!=='{broken',KEY);
    assert.equal(await raw2.evaluate(k=>localStorage.getItem(k+'.bak'),KEY),'{broken');
    assert.equal(Object.keys(await raw2.evaluate(k=>JSON.parse(localStorage.getItem(k)).days,KEY)).length,1);
    await bak.close();
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); srv.close(); }
}

// ---------- iPad：820×1180 ----------
if (SHOTS) {
  const {browser,page,srv,errors}=await boot({width:820,height:1180});
  try {
    const mood=await openApp(page,'Mood','Mood.dc.html');
    if (past) await putSnaps(mood,[{cid:IDS.a,at:new Date(Y,M,past,21,40).getTime(),v:snapValues('delight')},{cid:IDS.a,at:new Date(Y,M,Math.max(1,past-5),20,0).getTime(),v:snapValues('serenity')}]);
    await mood.evaluate(()=>WOS.instance().loadTa());
    await mood.waitForFunction(()=>WOS.instance().state.ta.st==='ok',null,{timeout:15000});
    await settle(mood);
    const wide=await mood.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    assert.ok(wide<=0,'沒有橫向捲動');
    await mood.evaluate(()=>WOS.instance().setState({bub:{text:'',on:false}}));
    await shot(page,'mood-empty-month-820');
    await mood.getByRole('button',{name:'記錄今天的心情'}).click();
    await pickMood(mood,'心動','下班一起吃了晚餐');
    if (past) { await mood.locator('button[aria-label^="'+(M+1)+' 月 '+past+' 日"]').click(); await pickMood(mood,'平靜',null); }
    await shot(page,'mood-seeded-820');
    await mood.locator('button[aria-label^="'+(M+1)+' 月 '+D+' 日"]').click();
    await shot(page,'mood-day-820');
    await mood.getByRole('button',{name:'關閉'}).click({position:{x:20,y:20}});
    await mood.getByRole('button',{name:'上個月'}).click();
    await shot(page,'mood-empty-820');
    await mood.getByRole('button',{name:'下個月'}).click();
    await pin(page,mood,'b');
    await shot(page,'mood-hidden-820');
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); srv.close(); }
}
console.log(JSON.stringify(result));
await import('./mood-sync.e2e.mjs');
console.log('mood ok');
