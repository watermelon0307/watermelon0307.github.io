// 舊版社團搬到新版（K4b）：真的瀏覽器裡，「社群」分頁最下面列出你在舊版 ANGEL.NET 建立的社團 → 按「搬到新版」→ 打開搬來的社團頁
// （說明卡、群聊紀錄照原本的時間、居民的話標「AI 生成」）→ 清單改寫「已搬到新版」；舊版的 /api/angel/clubs 照樣讀得到、舊版畫面標「已搬到新版」，
// 從舊版按「在新版打開」回到這個社團；「移除帶入的紀錄」只刪新版的、舊表不動。
// 由 tools/perf-test/angel.mjs 的 verifyAngel 呼叫（PERF_ONLY=angel node tools/perf-test/perf.mjs）。
// 手機 390×844、平板 820×1180 截圖；按鈕至少 44px、沒有橫向捲動、文字沒有他／她（「其他」不算）。
import assert from 'node:assert/strict';

export async function verifyV1({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')); await wait(350); await shot(p,name); };
  const close=()=>f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const db=(sql,...a)=>p.evaluate(([sql,a])=>YWVecMemApp.db.all(sql,...a),[sql,a]);
  const fit=sel=>f.evaluate(sel=>{
    const b=document.querySelector(sel), d=document.documentElement;
    const small=[...b.querySelectorAll('button, input, textarea')].filter(x=>x.offsetParent && (x.offsetHeight<44 || (x.tagName==='BUTTON' && x.offsetWidth<44)) && !x.closest('.an-post, .an-c'))
      .map(x=>(x.textContent||x.id||x.getAttribute('aria-label')||'').trim().slice(0,20)+' '+x.offsetWidth+'×'+x.offsetHeight);
    return {small,over:b.scrollWidth>b.clientWidth+1,page:d.scrollWidth>d.clientWidth+1,he:/[他她]/.test(b.innerText.replace(/其他/g,''))};
  },sel);
  const ok=async(sel,label)=>{ const m=await fit(sel); assert.deepEqual(m.small,[],label+'：按鈕至少 44px'); assert.ok(!m.over && !m.page,label+'：沒有橫向捲動'); assert.ok(!m.he,label+'：沒有他／她'); };
  const sheet='#ansheet:not([hidden]) .an-sh-b';

  // 舊版的社團：你建立的「夜市小吃研究會」，群聊 3 句（你、兩位舊版居民）
  const old=(await api(p,'/api/angel/clubs')).body;
  const ids=[...new Set(old.flatMap(c=>c.residents||[]))].slice(0,2);
  assert.equal(ids.length,2,'舊版有居民可以當社團成員');
  const T=Date.now()-3*864e5;
  await p.evaluate(([ids,T])=>{ const db=YWVecMemApp.db;
    db.tx(()=>{
      db.run("INSERT OR IGNORE INTO angel_clubs(id, data, joined, builtin, created_at) VALUES('club_e2e_v1', ?, 1, 0, ?)",JSON.stringify({name:'夜市小吃研究會',desc:'每週挑一個夜市，交換好吃的攤位',emoji:'夜',color:'#B9A6FF',members:ids,tags:['美食']}),T-864e5);
      [['user','user','這週去饒河街，有人要一起嗎'],['netizen',ids[0],'我推胡椒餅，排隊也值得'],['netizen',ids[1],'藥燉排骨一定要喝']].forEach((l,i)=>
        db.run('INSERT OR IGNORE INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)','cmsg_e2e_v1_'+i,'club_e2e_v1',l[0],l[1],l[2],T+i*6e4));
    }); },[ids,T]);
  const oldRows=()=>db("SELECT id, club_id, author_type, author_id, content, created_at FROM angel_club_msgs WHERE club_id='club_e2e_v1' ORDER BY id");
  const before=JSON.stringify([await oldRows(),await db("SELECT * FROM angel_clubs WHERE id='club_e2e_v1'")]);

  const lst=await api(p,'/api/an/v1clubs');
  assert.ok(lst.status===200 && lst.body.clubs.some(c=>c.id==='club_e2e_v1' && !c.moved && c.msgs===3),'GET /api/an/v1clubs 列出舊版社團：'+JSON.stringify(lst).slice(0,300));
  await close();
  await f.click('[data-a=tab][data-tab=comm]');
  await f.evaluate(()=>AN.reload(true));   // 前面的段落可能已經停在「社群」分頁：重畫一次
  await f.waitForSelector('#anmain .an-v1 [data-v1=club_e2e_v1]');
  const row0=await f.evaluate(()=>{ const r=document.querySelector('#anmain [data-v1=club_e2e_v1]'); return {t:r.innerText,btn:[...r.querySelectorAll('button')].map(b=>b.textContent)}; });
  assert.match(row0.t,/夜市小吃研究會/); assert.match(row0.t,/群聊 3 則/); assert.match(row0.t,/你在舊版建立的/);
  assert.deepEqual(row0.btn,['搬到新版']);
  assert.match(await f.evaluate(()=>document.querySelector('#anmain .an-v1').innerText),/舊版社團和它的紀錄都不會被改動/);
  await ok('#anmain','舊版社團清單');
  await f.evaluate(()=>document.querySelector('#anmain .an-v1').scrollIntoView({block:'start'}));
  await snap('angel-v1-list');

  // 搬：打開搬來的社團頁
  await f.click('#anmain [data-v1=club_e2e_v1] [data-a=v1import]');
  await f.waitForFunction(()=>/夜市小吃研究會/.test(document.querySelector('#ansheet .an-page-t h3')?.textContent||'') && !!document.querySelector('#ansheet .an-v1-card'));
  const [cm]=await db("SELECT * FROM an_communities WHERE id LIKE 'cm_v1_club_e2e_v1%'");
  assert.ok(cm && cm.owner==='me' && cm.name==='夜市小吃研究會' && cm.topic==='美食','新版社團：'+JSON.stringify(cm));
  const [post]=await db("SELECT * FROM an_posts WHERE community=? AND kind='v1'",cm.id);
  assert.ok(post && post.vis==='private' && post.basis.indexOf('{"from":"v1",')===0,'紀錄串：只有你看得到、basis.from = v1');
  const cs=await db('SELECT author, text, gen, created_at FROM an_comments WHERE post=? ORDER BY created_at',post.id);
  assert.equal(cs.length,3,'搬移後訊息筆數一致');
  assert.deepEqual(cs.map(c=>c.created_at),[T,T+6e4,T+12e4],'時間照原本');
  const pg=await f.evaluate(()=>({h:document.querySelector('#ansheet .an-page-t h3').innerText,card:document.querySelector('#ansheet .an-v1-card').innerText,mem:document.querySelector('#ansheet .an-ptabs [data-tab=members]').innerText}));
  assert.match(pg.h,/從舊版帶入/); assert.match(pg.card,/群聊紀錄 3 則/); assert.match(pg.card,/只有你看得到，不會交給模型/); assert.match(pg.card,/虛構居民/);
  assert.match(pg.mem,/1/,'成員只有你');
  await ok(sheet,'搬來的社團頁');
  await snap('angel-v1-page');

  // 看群聊紀錄：居民的話標 AI 生成，你的話不標
  await f.click(sheet+' .an-v1-card [data-a=open]');
  await f.waitForFunction(()=>document.querySelectorAll('.an-thread .an-c').length===3);
  const th=await f.evaluate(()=>[...document.querySelectorAll('.an-thread .an-c')].map(c=>({t:c.innerText,gen:c.querySelector('.an-gen')?.textContent||''})));
  assert.deepEqual(th.map(x=>x.gen),['','AI 生成','AI 生成'],'標示：'+JSON.stringify(th));
  assert.ok(th.slice(1).every(x=>!/已經不在的居民/.test(x.t)),'居民有名字');
  assert.match(await f.evaluate(()=>document.querySelector('.an-thread').closest('.an-sh-b, .an-aside').querySelector('.an-post').innerText),/依資料整理/);
  await snap('angel-v1-thread');

  // 清單改寫「已搬到新版」；再搬一次不重複
  await close();
  await f.evaluate(()=>AN.reload(true));
  await f.waitForSelector('#anmain [data-v1=club_e2e_v1] .an-tag');
  const row1=await f.evaluate(()=>{ const r=document.querySelector('#anmain [data-v1=club_e2e_v1]'); return {t:r.innerText,btn:[...r.querySelectorAll('button')].map(b=>b.textContent)}; });
  assert.match(row1.t,/已搬到新版/); assert.deepEqual(row1.btn,['打開']);
  const again=await api(p,'/api/an/v1clubs/club_e2e_v1/import',{body:{}});
  assert.ok(again.status===200 && again.body.duplicate && again.body.added===0,'再搬一次：'+JSON.stringify(again.body));
  assert.equal((await db('SELECT COUNT(*) n FROM an_comments WHERE post=?',post.id))[0].n,3,'再搬一次不會重複');

  // 舊路由、舊畫面
  const oc=(await api(p,'/api/angel/clubs')).body.find(c=>c.id==='club_e2e_v1');
  assert.ok(oc && oc.moved && oc.moved.id===cm.id,'舊路由 /api/angel/clubs 照樣讀得到，標已搬');
  const od=(await api(p,'/api/angel/clubs/club_e2e_v1')).body;
  assert.equal(od.chat.length,3,'舊路由 /api/angel/clubs/:id 的群聊照樣 3 則');
  assert.equal(JSON.stringify([await oldRows(),await db("SELECT * FROM angel_clubs WHERE id='club_e2e_v1'")]),before,'舊表一個字都沒變');
  await p.evaluate(()=>WarmthOS.openApp('#/feed/clubs'));
  const legacy=p.locator('section.an-group').filter({hasText:'夜市小吃研究會'});
  await legacy.waitFor();
  assert.match(await legacy.innerText(),/已搬到新版/);
  const lb=legacy.getByRole('button',{name:'在新版打開'});
  assert.ok((await lb.boundingBox()).height>=44,'舊版的「在新版打開」至少 44px');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1),false,'舊版畫面沒有橫向捲動');
  await legacy.scrollIntoViewIfNeeded();
  await wait(300); await shot(p,'angel-v1-legacy');
  await lb.click();
  await f.waitForFunction(()=>/夜市小吃研究會/.test(document.querySelector('#ansheet .an-page-t h3, #anaside .an-page-t h3')?.textContent||''),null,{timeout:15000})
    .catch(async e=>{ throw new Error('在新版打開：'+JSON.stringify(await p.evaluate(()=>({legacy:WarmthOS.legacy,cur:WarmthOS.current,open:sessionStorage.getItem('an:open')}))) + ' ' + e.message); });
  assert.equal(await p.evaluate(()=>WarmthOS.legacy),false,'離開舊版畫面，回到新版的這個社團');

  // 平板
  await p.setViewportSize({width:820,height:1180});
  await wait(900);
  await close();
  await f.evaluate(()=>AN.reload(true));
  await f.waitForSelector('#anmain [data-v1=club_e2e_v1]');
  await ok('#anmain','平板舊版社團清單');
  await f.evaluate(()=>document.querySelector('#anmain .an-v1').scrollIntoView({block:'start'}));
  await snap('angel-v1-list-tablet');
  await f.evaluate(id=>AN.openComm(id),cm.id);
  await f.waitForSelector('#ansheet .an-v1-card, #anaside .an-v1-card');
  const host=await f.evaluate(()=>document.querySelector('#anaside:not([hidden]) .an-v1-card')?'#anaside .an-sh-b':'#ansheet .an-sh-b');
  await ok(host,'平板搬來的社團頁');
  await snap('angel-v1-page-tablet');

  // 移除帶入的紀錄：新版的拿掉，舊表不動，清單回到「搬到新版」
  await p.setViewportSize({width:390,height:844});
  await wait(700);
  await close();
  await f.evaluate(id=>AN.openComm(id),cm.id);
  await f.waitForSelector(sheet+' .an-v1-card [data-a=v1undo]');
  await f.click(sheet+' .an-v1-card [data-a=v1undo]');
  await f.waitForSelector(sheet+' [data-ok]');
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet .an-sh-b').innerText),/舊版社團和它的紀錄不會被動/);
  // 確認框是共用的 AN.confirm（an-core.js，按鈕 40px），不在這一包改
  await snap('angel-v1-undo-confirm');
  await f.click(sheet+' [data-ok]');
  await f.waitForFunction(()=>!document.querySelector('#ansheet:not([hidden]) .an-v1-card'),null,{timeout:8000});
  assert.equal((await db('SELECT COUNT(*) n FROM an_communities WHERE id=?',cm.id))[0].n,0,'社團拿掉了（裡面沒有後來的貼文）');
  assert.equal((await db("SELECT COUNT(*) n FROM an_posts WHERE id=?",post.id))[0].n,0,'紀錄串拿掉了');
  assert.equal(JSON.stringify([await oldRows(),await db("SELECT * FROM angel_clubs WHERE id='club_e2e_v1'")]),before,'舊表還是一個字都沒變');
  await f.waitForFunction(()=>/搬到新版/.test(document.querySelector('#anmain [data-v1=club_e2e_v1]')?.innerText||''),null,{timeout:8000});
  console.log('✓ 舊版社團搬到新版：清單、搬、社團頁、紀錄的標示、再搬不重複、舊路由和舊畫面、在新版打開、平板、移除帶入的紀錄');
}
