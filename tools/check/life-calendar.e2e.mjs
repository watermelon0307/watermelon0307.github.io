// 共用的行事曆在真的 App 裡（2026-12-17）：本機後端（真的 SQLite、瀏覽器裡的 Buffer）真的接上 GET /api/life/calendar 和 /api/calendar.ics。
// 不連網、不需要 AI 服務。邏輯細節在 tools/check/life-calendar.test.mjs；這裡只確認 App 裡的路徑通、讀的時候不寫行程。
//   PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/check/life-calendar.e2e.mjs
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
let code=0;
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off',yowen_session:JSON.stringify({id:'u_life_calendar',login:'tester',nick:'測試'})})) localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000}).catch(e=>{console.log(errors);throw e;});
  const r=await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp, at=now().getTime(), d=now(), p2=n=>String(n).padStart(2,'0'), today=d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      const add=(id,name,data)=>db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,name,
        JSON.stringify({proactiveOff:true,growth:{enabled:false},...data}),at,at);
      add('lc_a','林知夏',{birthday:'2000-'+today.slice(5)});
      add('lc_b','周未眠',{});
      db.run("INSERT INTO plans(id,character_id,title,repeat,time,active,created_at) VALUES('lc_plan','lc_b','睡前伸展','daily','23:59',1,?)",at-864e5);
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule','lc_a',?)",today,JSON.stringify([{time:'23:58',activity:'整理書架',place:'書房',inner:'不能給你看的內心話'}]));
    });
    const j=async(u,o)=>{ const x=await fetch(u,o), t=await x.text(); let b; try { b=JSON.parse(t); } catch { b={raw:t}; } return {status:x.status,body:b}; };
    const added=await j('/api/todos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title:'寄回借來的書',due:new Date(at+3*36e5).toISOString()})});
    const sched=()=>db.get("SELECT COUNT(*) n FROM daily WHERE kind='schedule'").n, before=sched();
    const cal=await j('/api/life/calendar'), a=await j('/api/life/calendar?char=lc_a'), b=await j('/api/life/calendar?char=lc_b');
    const bad=await j('/api/life/calendar?from=2026-02-30'), ghost=await j('/api/life/calendar?char=nobody');
    const todos=await j('/api/todos');
    const icsRes=todos.body.calendarUrl ? await fetch(todos.body.calendarUrl) : null, ics=icsRes ? await icsRes.text() : '';
    const q=todos.body.calendarUrl ? new URLSearchParams(ics.replace(/\r\n /g,'').match(/X-YUWEN-SOURCE:\/api\/life\/calendar\?([^\r]*)/)?.[1].replace(/\\,/g,',') || '') : null;
    const api=q ? await j('/api/life/calendar?'+q.toString()+'&limit=500') : null;
    const forbidden=(await fetch('/api/calendar.ics?k=wrong')).status;
    return {added:added.status, cal, a, b, bad:bad.status, ghost:ghost.status, todos:todos.status, url:todos.body.calendarUrl || '', icsStatus:icsRes?.status, ics, api, forbidden, before, after:sched()};
  });
  const line=(s,x)=>s.filter(i=>i.src===x).map(i=>[i.title,i.label]);
  assert.equal(r.added,200,'新增待辦');
  assert.equal(r.cal.status,200,'GET /api/life/calendar');
  assert.deepEqual(line(r.cal.body.items,'todo'),[['寄回借來的書','依資料整理']],'待辦：依資料整理');
  assert.deepEqual(line(r.cal.body.items,'birthday'),[['林知夏 的生日','作者設定']],'生日：作者設定');
  assert.deepEqual(line(r.cal.body.items,'schedule'),[['整理書架','AI 生成']],'排好的行程：AI 生成');
  assert.ok(r.cal.body.items.filter(i=>i.src==='plan').length>=6,'計畫照每天展開');
  assert.ok(r.cal.body.items.every(i=>['AI 生成','依資料整理','作者設定'].includes(i.label)),'每一筆都有來源標示');
  assert.ok(!JSON.stringify(r.cal.body).includes('內心話'),'不給 TA 的內心話');
  assert.equal(r.after,r.before,'讀行事曆不排行程（daily 的行程列數不變）');
  assert.ok(r.a.body.items.length && r.a.body.items.every(i=>i.char==='lc_a'),'char=lc_a 只給林知夏的');
  assert.ok(r.b.body.items.length && r.b.body.items.every(i=>i.char==='lc_b' && i.src==='plan'),'char=lc_b 只給周未眠幫你記的計畫');
  assert.equal(r.bad,400,'不存在的日期 400');
  assert.equal(r.ghost,404,'找不到角色 404');
  assert.equal(r.todos,200,'GET /api/todos（行事曆網址的鑰匙）在 App 裡不再 500');
  assert.match(r.url,/^\/api\/calendar\.ics\?k=[\w-]{24}$/,'訂閱網址');
  assert.equal(r.icsStatus,200,'GET /api/calendar.ics');
  assert.ok(r.ics.startsWith('BEGIN:VCALENDAR\r\n') && r.ics.includes('SUMMARY:寄回借來的書'),'.ics 有剛加的待辦');
  assert.ok(!/整理書架|生日/.test(r.ics),'.ics 不放 TA 的行程和生日');
  const uids=[...r.ics.replace(/\r\n /g,'').matchAll(/^UID:(.+?)@yuwen$/gm)].map(m=>m[1]);
  const want=r.api.body.items.map(i=>i.src==='todo'?i.ref.todo:i.src==='reminder'?i.ref.job:`${i.ref.plan}-${i.at}`);
  assert.equal(r.api.status,200,'.ics 寫的那一段 API 讀得到');
  assert.deepEqual(uids,want,'.ics 的每一筆＝它寫的那一段 API 的每一筆');
  assert.equal(r.forbidden,403,'鑰匙不對 403');
  assert.deepEqual(errors,[],'沒有頁面錯誤');
  console.log('✓ life-calendar.e2e：'+r.cal.body.total+' 筆、.ics '+uids.length+' 筆，都一致');
} catch (e) {
  console.error('✗',e?.message||e,errors);
  code=1;
} finally {
  await browser.close();
  srv.close();
}
process.exit(code);
