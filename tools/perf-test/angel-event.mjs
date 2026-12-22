// 社團活動（K2）：真的瀏覽器裡在社團的「活動」分頁發起活動（名稱、開始時間、說明）、按自己的表態、改時間（第 2 版）、
// 舊版本的改時間被擋下；角色的表態標「AI 生成」、改期前的表態標「改期前」；有開始時間的活動排進 GET /api/life/calendar。
// 由 tools/perf-test/angel.mjs 的 verifyAngel 呼叫（PERF_ONLY=angel node tools/perf-test/perf.mjs）。
// 角色的留言＋表態在這裡直接寫進測試資料庫（真的生成路徑由 tools/device-test/angel.test.js 的 K2 段落驗）。
// 手機 390×844、平板 820×1180 截圖；按鈕和輸入框至少 44px、沒有橫向捲動、文字沒有他／她（「其他」不算）。
import assert from 'node:assert/strict';

export async function verifyEvents({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')); await wait(350); await shot(p,name); };
  const close=()=>f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const db=(sql,...a)=>p.evaluate(([sql,a])=>YWVecMemApp.db.all(sql,...a),[sql,a]);
  const fit=sel=>f.evaluate(sel=>{
    const b=document.querySelector(sel), d=document.documentElement;
    // 勾選框點整列都算（label 包著），量那一列；沒有 label 的照量勾選框本身
    const small=[...b.querySelectorAll('button, input, textarea')].map(x=>/^(checkbox|radio)$/.test(x.type)&&x.closest('label')||x).filter(x=>x.offsetParent && (x.offsetHeight<44 || (x.tagName==='BUTTON' && x.offsetWidth<44)) && !x.closest('.an-post'))
      .map(x=>(x.textContent||x.id||x.getAttribute('aria-label')||'').trim().slice(0,20)+' '+x.offsetWidth+'×'+x.offsetHeight);
    return {small,over:b.scrollWidth>b.clientWidth+1,page:d.scrollWidth>d.clientWidth+1,he:/[他她]/.test(b.innerText.replace(/其他/g,''))};
  },sel);
  const ok=async(sel,label)=>{ const m=await fit(sel); assert.deepEqual(m.small,[],label+'：按鈕、輸入框至少 44px'); assert.ok(!m.over && !m.page,label+'：沒有橫向捲動'); assert.ok(!m.he,label+'：沒有他／她'); };
  const sheet='#ansheet:not([hidden]) .an-sh-b';
  const p2=n=>String(n).padStart(2,'0');
  const local=t=>{ const d=new Date(t); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+'T'+p2(d.getHours())+':'+p2(d.getMinutes()); };
  const day=t=>{ const d=new Date(t); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); };

  // 兩位角色成員（K1 已經補過 e2e_k1a／e2e_k1b）
  const people=(await api(p,'/api/an/people')).body.people.filter(a=>!a.sys && a.block!=='block');
  assert.ok(people.length>=2,'有角色可以邀請');
  const pick=people.slice(0,2);
  const mk=await api(p,'/api/an/community',{body:{name:'河堤夜跑社',topic:'跑步',about:'晚上沿著河堤慢跑',members:pick.map(a=>a.id)}});
  assert.equal(mk.status,200,'建立社團：'+JSON.stringify(mk.body));
  const cm=mk.body.id;

  await close();
  await f.evaluate(id=>AN.openComm(id),cm);
  await f.waitForSelector('#ansheet .an-ptabs button[data-tab=events]');
  const tabs=await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-ptabs button')].map(b=>b.textContent));
  assert.ok(tabs[0]==='討論' && /^活動/.test(tabs[1]) && /^成員/.test(tabs[2]),'三個分頁：'+tabs);
  await f.click('#ansheet .an-ptabs button[data-tab=events]');
  const empty=await f.evaluate(()=>document.querySelector('#ansheet .an-ppanel[data-tab=events]').innerText);
  assert.match(empty,/還沒有活動/);
  assert.match(empty,/表態來源分為本人、AI 生成留言和規則模擬/,'照實說表態從哪裡來');
  await ok(sheet,'活動分頁（空）');
  await snap('angel-event-empty');

  // 發起：明天 19:30
  const at=new Date(); at.setDate(at.getDate()+1); at.setHours(19,30,0,0);
  await f.click('#ansheet .an-ppanel[data-tab=events] [data-ev=new]');
  await f.waitForSelector(sheet+' #an-ev-at');
  assert.ok(await f.evaluate(()=>document.querySelector('#ansheet [data-save]').disabled),'還沒填：按鈕停用');
  await f.fill('#an-ev-n','明晚河堤夜跑');
  await f.fill('#an-ev-at',local(at.getTime()));
  await f.fill('#an-ev-d','七點半在橋下集合，跑五公里');
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet [data-nc]').textContent),/6 \/ 40/);
  await ok(sheet,'發起活動');
  await snap('angel-event-new');
  await f.click(sheet+' [data-save]');
  await f.waitForFunction(()=>!!document.querySelector('#ansheet .an-ppanel[data-tab=events] .an-ev'));
  const [ev]=await db("SELECT * FROM an_events WHERE community=? AND title='明晚河堤夜跑'",cm);
  assert.ok(ev && ev.starts_at===at.getTime() && ev.ver===1 && ev.ref,'寫進資料庫：'+JSON.stringify(ev));
  assert.deepEqual((await db('SELECT account,state,gen,ver FROM an_rsvp WHERE event=?',ev.id)),[{account:'me',state:'yes',gen:'user',ver:1}],'發起的人自己算「會到」');

  // 角色在活動貼文下的留言＋表態（測試資料；真的生成路徑見 angel.test.js）
  await p.evaluate(([ev,post,a])=>{ const db=YWVecMemApp.db, now=Date.now();
    db.tx(()=>{ db.run("INSERT INTO an_comments(id, post, author, text, gen, stance, created_at) VALUES(?,?,?,?,'ai','agree',?)",'ac_e2e_k2',post,a,'好啊，我帶水過去',now);
      db.run("INSERT INTO an_rsvp(event, account, state, gen, ver, ref, text, told, remind, updated_at) VALUES(?,?,'yes','ai',1,'ac_e2e_k2','好啊，我帶水過去',1,0,?)",ev,a,now); }); },[ev.id,ev.ref,pick[0].id]);
  await f.evaluate(id=>AN.openComm(id),cm);
  await f.waitForSelector('#ansheet .an-ptabs button[data-tab=events]');
  await f.click('#ansheet .an-ptabs button[data-tab=events]');
  const card=()=>f.evaluate(()=>{ const c=document.querySelector('#ansheet .an-ppanel[data-tab=events] .an-ev');
    return {t:c.innerText,rows:[...c.querySelectorAll('.an-ev-p')].map(r=>({t:r.innerText,ai:!!r.querySelector('.an-gen'),stale:r.classList.contains('stale')})),
      pressed:[...c.querySelectorAll('[data-ev=rsvp][aria-pressed=true]')].map(b=>b.dataset.v),time:!!c.querySelector('[data-ev=time]')}; });
  let c1=await card();
  assert.match(c1.t,/明晚河堤夜跑/); assert.match(c1.t,/19:30 開始 · 60 分鐘 · 尚未開始/);
  assert.deepEqual(c1.pressed,['yes']);
  const ai=c1.rows.find(r=>/好啊，我帶水過去/.test(r.t));
  assert.ok(ai && ai.ai && /AI 生成/.test(ai.t) && /會到/.test(ai.t),'角色的表態標 AI 生成：'+JSON.stringify(c1.rows));
  assert.ok(c1.rows.some(r=>/發起時預設/.test(r.t) && !r.ai),'你的表態不標 AI：'+JSON.stringify(c1.rows));
  assert.match(c1.t,/會到 2/); assert.match(c1.t,/還沒回覆 1/);
  await ok(sheet,'活動卡片');
  await f.evaluate(()=>document.querySelector('#ansheet .an-ppanel[data-tab=events] .an-ev').scrollIntoView({block:'start'}));
  await snap('angel-event-card');

  // 你的表態：還不確定
  await f.click('#ansheet .an-ppanel[data-tab=events] [data-ev=rsvp][data-v=maybe]');
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-ppanel[data-tab=events] [data-ev=rsvp][data-v=maybe]')?.getAttribute('aria-pressed')==='true');
  assert.equal((await db("SELECT state FROM an_rsvp WHERE event=? AND account='me'",ev.id))[0].state,'maybe');

  // 改時間：明天 21:00 → 第 2 版，角色之前的表態變成「改期前」
  const at2=at.getTime()+90*60e3;
  await f.click('#ansheet .an-ppanel[data-tab=events] [data-ev=time]');
  await f.waitForSelector(sheet+' #an-ev-at');
  assert.equal(await f.inputValue('#an-ev-at'),local(at.getTime()),'帶入現在的時間');
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet .an-sh-b').innerText),/每位成員只會收到最新時間的一則通知/);
  await f.fill('#an-ev-at',local(at2));
  await ok(sheet,'改時間');
  await snap('angel-event-time');
  await f.click(sheet+' [data-save]');
  await f.waitForFunction(()=>/第 2 版/.test(document.querySelector('#ansheet .an-ppanel[data-tab=events] .an-ev')?.innerText||''));
  const [ev2]=await db('SELECT starts_at,ver FROM an_events WHERE id=?',ev.id);
  assert.deepEqual(ev2,{starts_at:at2,ver:2});
  c1=await card();
  assert.match(c1.t,/21:00 開始/);
  assert.ok(c1.rows.some(r=>r.ai && r.stale && /改期前：會到/.test(r.t)),'改期前的表態照實標出：'+JSON.stringify(c1.rows));
  assert.deepEqual(c1.pressed,[],'你之前的表態是改期前的，要重新按');
  assert.match(c1.t,/表態是改期前的，按一下新的/);
  await ok(sheet,'改過時間的活動');
  await f.evaluate(()=>document.querySelector('#ansheet .an-ppanel[data-tab=events] .an-ev').scrollIntoView({block:'start'}));
  await snap('angel-event-moved');

  // 舊版本（別的分頁還停在第 1 版）再改：409，資料不動；同一個時間再送一次：不會多一版
  const stale=await api(p,'/api/an/event/'+ev.id+'/time',{body:{startsAt:at.getTime()+3*3600e3,ver:1}});
  assert.equal(stale.status,409,'舊版本被擋下：'+JSON.stringify(stale.body));
  assert.equal(stale.body.ver,2);
  const dup=await api(p,'/api/an/event/'+ev.id+'/time',{body:{startsAt:at2,ver:1}});
  assert.ok(dup.status===200 && dup.body.duplicate,'同一次改期重送：'+JSON.stringify(dup.body));
  assert.equal((await db('SELECT ver FROM an_events WHERE id=?',ev.id))[0].ver,2,'沒有多一版');
  const sr=await api(p,'/api/an/event/'+ev.id+'/rsvp',{body:{state:'yes',ver:1}});
  assert.equal(sr.status,409,'用舊版本表態被擋下');
  // 改期通知：角色成員各一則（AI 的通知記在 an_log），不會因為再 tick 一次變兩則
  await api(p,'/api/an/tick',{body:{}});
  await api(p,'/api/an/tick',{body:{}});
  const told=await db("SELECT actor,COUNT(*) n FROM an_log WHERE act='event_notice' AND target=? GROUP BY actor",ev.id);
  assert.ok(told.every(x=>x.n<=1),'每位成員最多一則改期通知：'+JSON.stringify(told));

  // 行事曆
  const cal=await api(p,'/api/life/calendar?from='+day(at2)+'&to='+day(at2)+'&src=event');
  assert.equal(cal.status,200);
  const it=(cal.body.items||[]).find(x=>x.ref && x.ref.event===ev.id || x.id.indexOf(ev.id)>=0);
  assert.ok(it && it.at===at2 && /河堤夜跑社/.test(it.note||''),'社團活動排進行事曆：'+JSON.stringify(cal.body.items));

  // 平板
  await p.setViewportSize({width:820,height:1180});
  await wait(900);
  await f.evaluate(id=>AN.openComm(id),cm);
  await f.waitForSelector('#ansheet .an-ptabs button[data-tab=events]');
  await f.click('#ansheet .an-ptabs button[data-tab=events]');
  await ok(sheet,'平板活動分頁');
  await f.evaluate(()=>document.querySelector('#ansheet .an-ppanel[data-tab=events] .an-ev').scrollIntoView({block:'start'}));
  await snap('angel-event-card-tablet');
  await f.click('#ansheet .an-ppanel[data-tab=events] [data-ev=new]');
  await f.waitForSelector(sheet+' #an-ev-n');
  await ok(sheet,'平板發起活動');
  await snap('angel-event-new-tablet');
  await close();
  await p.setViewportSize({width:390,height:844});
  await wait(600);
  console.log('✓ 社團活動：發起（開始時間）、你的表態、角色表態標 AI 生成、改時間第 2 版（舊版本被擋、重送不多一版）、排進行事曆；手機和平板 44px、沒有橫向捲動');
}
