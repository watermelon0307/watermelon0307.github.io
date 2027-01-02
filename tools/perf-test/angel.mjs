// PERF_ONLY=angel node tools/perf-test/perf.mjs
// This uses a disposable local database. The account cannot send anything externally.
import assert from 'node:assert/strict';
export async function verifyAngel({p,api,page,errs,shot}) {
  // 書架回到角色社團不再依賴其他安裝項目。
  for(const [path,body] of [['tick',{sync:true,syncOnly:true}],['cfg',{freq:'off',ai:false}]]) {
    const res=await api(p,'/api/an/'+path,{body});
    assert.equal(res.status,200,JSON.stringify(res.body));
  }
  await p.evaluate(()=>{
    const db=YWVecMemApp.db, at=Date.now()-120000;
    db.tx(()=>{
      for(let i=0;i<74;i++)db.run("INSERT INTO an_posts(id,author,kind,text,gen,vis,created_at) VALUES(?,'me','post',?,'user','public',?)",
        'stress_'+i,'午後的散步日記 '+i+'。'+'今天沿著河堤走了一段路。'.repeat(1+i%3),at);
    });
  });
  const f=await page(p,'Angel.html');
  const cards='#anmain > .an-list > .an-post';
  const more='#anmain [data-a="more"]';
  await f.waitForSelector(cards);
  assert.equal(await f.locator(cards).count(),20);
  // A network response can arrive after a switch to another tab.
  await f.evaluate(()=>{
    const original=AN.api;
    AN.api=(path,...args)=>{
      const r=original(path,...args);
      if(!path.includes('&before='))return r;
      AN.api=original;
      return new Promise(resolve=>{window.__complete=()=>resolve(r)});
    };
    AN.main.querySelector('[data-a=more]').click();
  });
  await f.click('[data-tab=follow]');
  await f.waitForSelector(cards);
  await f.evaluate(()=>__complete());
  await f.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await f.locator(cards).count(),20);
  await f.click('[data-tab=feed]');
  for(const count of [40,60,74]) {
    await f.click(more);
    await f.waitForFunction(({cards,count})=>document.querySelectorAll(cards).length===count,{cards,count});
  }
  assert.equal(await f.locator(more).count(),0);
  await f.waitForFunction(()=>document.querySelectorAll('#anmain [data-paused]').length>=35);
  const saved=await f.evaluate(()=>{
    const main=AN.main;
    main.scrollTop=Math.floor(main.scrollHeight/2);
    return {top:main.scrollTop,n:new Set(Array.from(main.querySelectorAll('.an-post'),x=>x.dataset.post)).size};
  });
  assert.equal(saved.n,74);
  await f.click('[data-tab=events]');
  await f.click('[data-tab=feed]');
  assert.equal(await f.locator(cards).count(),74);
  assert.ok(Math.abs(await f.evaluate(()=>AN.main.scrollTop)-saved.top)<5);
  await f.evaluate(()=>{AN.main.scrollTop=0;});
  await f.waitForSelector(cards+':first-child [data-a=like]');
  console.log('✓ 同毫秒動態 74 則全部讀取，切分頁保存位置、過期請求不混入，離屏卸載後恢復');
  const reaction=await f.evaluate(async()=>{
    const original=AN.api, post=AN.main.querySelector('[data-post]'), id=post.dataset.post;
    const like=post.querySelector('[data-a=like]'), fav=post.querySelector('[data-a=fav]');
    let reject;
    AN.api=(path,body,...args)=>body?.kind==='like'?new Promise((_,no)=>{reject=no}):original(path,body,...args);
    like.click();
    const optimistic=like.getAttribute('aria-pressed');
    fav.click();
    const frame=()=>new Promise(r=>requestAnimationFrame(r));
    await frame();
    reject(new Error('測試斷線'));
    await frame();
    AN.api=original;
    const failed=[like.getAttribute('aria-pressed'),fav.getAttribute('aria-pressed')];
    like.click();like.click();like.click();
    await frame();await frame();
    const stored=await original('/api/an/post/'+id);
    return [optimistic,...failed,stored.liked,stored.likes,stored.faved];
  });
  assert.deepEqual(reaction,['true','false','true',true,1,true]);
  console.log('✓ 按讚失敗只還原該欄位，收藏獨立保留，連點後 UI 與資料庫一致');
  await f.click('[data-a=compose]');
  await f.fill('#an-c-t','今天的私人筆記');
  await f.click('button[data-vis=private]');
  await f.click('[data-kind=event]');
  await f.fill('#an-ev-t','閱讀小組');
  await f.click('[data-kind=post]');
  await f.evaluate(()=>AN.closeSheet(true));
  await f.click('[data-a=compose]');
  assert.equal(await f.inputValue('#an-c-t'),'今天的私人筆記');
  assert.equal(await f.inputValue('#an-ev-t'),'閱讀小組');
  assert.equal(await f.getAttribute('button[data-vis=private]','aria-pressed'),'true');
  // Simulate the loss of a successful response. Retry with the exact same post key.
  await f.evaluate(()=>{
    const original=AN.api;
    AN.api=async(path,...args)=>{
      const r=await original(path,...args);
      if(path==='/api/an/post'){
        AN.api=original;
        window.__published=r.id;
        throw new Error('傳輸中斷');
      }
      return r;
    };
  });
  await f.click('[data-send]');
  await f.waitForFunction(()=>window.__published && !document.querySelector('[data-send]').disabled);
  assert.equal(await f.inputValue('#an-c-t'),'今天的私人筆記');
  await f.click('[data-send]');
  await f.waitForFunction(()=>!AN.sheetOpen());
  const posts=await p.evaluate(()=>YWVecMemApp.db.all("SELECT vis FROM an_posts WHERE text='今天的私人筆記'"));
  assert.deepEqual(posts,[{vis:'private'}]);
  await f.click('[data-a=compose]');
  assert.equal(await f.inputValue('#an-c-t'),'');
  await f.evaluate(()=>AN.closeSheet(true));
  console.log('✓ 隱私、活動名稱、內容隨草稿恢復，重送不重複發文，成功才清空');
  const follow=await f.evaluate(async()=>{
    const target=(await AN.api('/api/an/people')).people.find(a=>a.id!=='me' && a.id);
    if (!target) throw Error('缺少測試帳號');
    const initial=await AN.api('/api/an/account/'+encodeURIComponent(target.id));
    const frame=()=>new Promise(r=>requestAnimationFrame(r));
    async function wait(ready) { const start=performance.now(); while(!ready()) { if(performance.now()-start>4000) throw Error('追蹤未結束'); await frame(); } }
    AN.openProfile(target.id);
    const button=()=>document.querySelector('[data-op=follow]');
    await wait(button);
    const original=AN.api, btn=button(), count=document.querySelector('[data-followers]');
    let fail;
    AN.api=(path,...args)=>path==='/api/an/follow'?new Promise((ok,no)=>{fail=no}):original(path,...args);
    btn.click();
    const optimistic=btn.getAttribute('aria-pressed')===String(!initial.followed) && Number(count.textContent)===initial.followers+(initial.followed?-1:1);
    fail(new Error('測試中斷')); await frame();
    const restored=btn.getAttribute('aria-pressed')===String(initial.followed) && Number(count.textContent)===initial.followers;
    AN.api=original;
    btn.click(); btn.click(); btn.click();
    await wait(()=>btn.getAttribute('aria-busy')==='false');
    const end=await AN.api('/api/an/account/'+encodeURIComponent(target.id));
    const settled=end.followed!==initial.followed && btn.isConnected && Number(count.textContent)===end.followers;
    AN.closeSheet(true,true); AN.closeAside();
    return [optimistic,restored,settled];
  });
  assert.deepEqual(follow,[true,true,true]);
  console.log('✓ 追蹤即時更新、失敗復原和連點狀態通過');
  await f.evaluate(()=>AN.openPost('stress_3'));
  await f.fill('.an-reply textarea','留言不重複');
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();AN.openPost('stress_3');});
  assert.equal(await f.inputValue('.an-reply textarea'),'留言不重複');
  await f.evaluate(()=>{
    const api=AN.api;
    AN.api=async(path,...args)=>{
      const r=await api(path,...args);
      if(path.endsWith('/comment')){AN.api=api; window.sentComment=r.id; throw Error('失去回應');}
      return r;
    };
  });
  await f.click('.an-reply button');
  await f.waitForFunction(()=>window.sentComment && !document.querySelector('.an-reply button').disabled);
  await f.click('.an-reply button');
  await f.waitForFunction(()=>document.querySelector('.an-reply textarea')?.value==='' && document.querySelector('.an-c'));
  assert.equal(await p.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM an_comments WHERE post='stress_3' AND author='me'").n),1);
  await f.evaluate(()=>{AN.closeSheet(true,true); AN.closeAside();});
  console.log('✓ 逐文恢復留言草稿，遺失回執後重送只寫一次');
  const story=await f.evaluate(()=>{
    const now=Date.now(), who={id:'me',name:'測試'}, items=[{text:'已過期',expires:now-1,at:now-1000},{text:'有效',expires:now+20000,at:now}];
    const block=document.createElement('div');
    block.innerHTML=AN.storiesHTML([{who,items}]); AN.main.append(block);
    block.querySelector('.an-story').click();
    const shown=document.querySelector('.an-sv-text')?.textContent;
    document.dispatchEvent(new Event('wos:hidden'));
    items[1].expires=Date.now()-1;
    document.dispatchEvent(new Event('wos:shown'));
    const closed=!AN.sheetOpen();
    block.remove();
    return [shown,closed];
  });
  assert.deepEqual(story,['有效',true]);
  console.log('✓ 限時動態跳過過期項目，隱藏後恢復會重新檢查時間');
  await verifyPaging({p,api,f,shot});
  const f2=await verifyNav({p,api,f,shot});
  await (await import('./angel-space.mjs')).verifySpace({p,api,f:f2,shot});   // 我的空間：自訂資料、封面、主題色、從舊版帶入（N4）
  await (await import('./angel-club.mjs')).verifyClubs({p,api,f:f2,shot});   // 社團：建立、邀請角色、編輯、封存後照樣讀得到（K1）
  await (await import('./angel-prof.mjs')).verifyProf({p,api,f:f2,shot});   // 角色主頁：生命檔案、TA 的手機（上鎖先問）、聊天、精選、封面（N7）
  await (await import('./angel-event.mjs')).verifyEvents({p,api,f:f2,shot});   // 社團活動：開始時間、表態、改時間一次通知、行事曆（K2）
  await (await import('./angel-v1.mjs')).verifyV1({p,api,f:f2,shot});   // 舊版社團搬到新版：按了才搬、再搬不重複、舊路由照樣讀得到、移除帶入的紀錄（K4b）
  await verifyBanner({p,api,f:f2,shot});
  await (await import('./angel-book.mjs')).verifyBooks({p,api,f:f2,shot});   // 讀書會：只讀你帶過來的書、章節排程進行事曆、討論每一句附根據、關掉就停（K3）
  await shot(p,'angel');
  assert.deepEqual(errs,[]);
}

// 橫幅：角色為什麼沒寫成（沒有模型、額度用完、連不上）。模型的回應由這個瀏覽器自己攔下來回（不連外），按鈕都真的能用、至少 44px。
async function verifyBanner({p,api,f,shot}) {
  const host='llm.chatops.invalid', wait=ms=>new Promise(r=>setTimeout(r,ms));
  const state=()=>f.evaluate(()=>{
    const b=document.getElementById('anbanner');
    return {hidden:b.hidden,text:b.innerText.replace(/\s+/g,' ').trim(),over:b.scrollWidth>b.clientWidth+1,
      page:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,
      buttons:[...b.querySelectorAll('button')].map(x=>({t:x.textContent.trim(),w:x.offsetWidth,h:x.offsetHeight}))};
  });
  // 按下去會去哪一頁（攔下換頁，留在 ANGEL.NET 繼續測）
  const target=sel=>f.evaluate(sel=>{
    const W=window.WOS, go=W.go; let to=null;
    W.go=x=>{to=x;};
    try { document.querySelector(sel).click(); } finally { W.go=go; }
    return to;
  },sel);
  const fit=(b,label)=>{
    assert.ok(!b.hidden && !b.over && !b.page,label+' 版面沒有溢出：'+JSON.stringify(b));
    assert.ok(b.buttons.every(x=>x.w>=44 && x.h>=44),label+' 按鈕至少 44px：'+JSON.stringify(b.buttons));
  };
  assert.equal((await api(p,'/api/an/cfg',{body:{freq:'normal',ai:true}})).status,200);
  await f.evaluate(()=>AN.reload(true));
  await f.waitForFunction(()=>/還沒有可用的模型/.test(document.getElementById('anbanner').textContent));
  let b=await state();
  assert.deepEqual(b.buttons.map(x=>x.t),['去設定 AI']);
  fit(b,'沒有模型');
  assert.equal(await target('#anbanner [data-a="fix-ai"]'),'AI.html');
  await shot(p,'angel-no-model');
  console.log('✓ 沒有模型：橫幅說明原因，「去設定 AI」開 AI 設定');

  const prov=await api(p,'/api/providers',{body:{kind:'openai',name:'測試用模型',baseUrl:'https://'+host+'/v1',apiKey:'perf-dummy',model:'perf-model',makeDefault:true}});
  assert.equal(prov.status,200,JSON.stringify(prov.body));
  let mode='quota', calls=0;
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  const route=r=>{
    const req=r.request();
    if(req.method()==='OPTIONS') return r.fulfill({status:204,headers:cors});
    if(!/\/chat\/completions/.test(req.url())) return r.fallback();
    calls++;
    if(mode==='network') return r.abort('failed');
    return r.fulfill({status:402,headers:{'content-type':'application/json',...cors},
      body:JSON.stringify({error:{message:'今天的「其他背景工作」額度（100 次）用完了，明天 0 點（台北時間）重置。',type:'quota',code:'quota'}})});
  };
  await p.route('**/'+host+'/**',route);
  // 同一位角色和同一則貼文，分別驗證未授權、允許主動聯絡兩種情況。
  await p.evaluate(()=>{
    const db=YWVecMemApp.db, now=Date.now();
    db.tx(()=>{
      // 自有角色要同時有有效角色檔及發文權限。其餘角色可能已進入休息時段，不能依賴他們幫測試回覆。
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('e2e_char','測試角色','custom',?,?,?)",
        JSON.stringify({growth:{enabled:false},persona:'喜歡自然觀察',likes:['散步']}),now,now);
      db.run("INSERT INTO an_posts(id,author,kind,text,gen,vis,created_at) VALUES('banner_fixture','me','post','今天在河畔看到了兩隻白鷺鷥。','user','public',?)",now);
      db.run("INSERT OR REPLACE INTO an_accounts(id,kind,tag,name,handle,avatar,bio,interests,style,habit,ai,mine,family,active,created_at,updated_at) VALUES('e2e_char','char','你的角色','測試角色','e2echar',NULL,'','[]','','{}',1,1,0,1,?,?)",now,now);
      db.run("INSERT OR REPLACE INTO an_ties(a,b,follow,fam,trust,coop,friction,src,note,updated_at) VALUES('e2e_char','me',1,0.8,0.6,0,0,'bond','',?)",now);
      const s=db.getSetting('an:st',{})||{}; s.syncAt=now; db.setSetting('an:st',s);
    });
  });
  await f.evaluate(()=>AN.reload(true));
  await f.waitForFunction(()=>!/還沒有可用的模型/.test(document.getElementById('anbanner').textContent));
  await f.waitForFunction(()=>!AN.S.ticking);
  const initial=await api(p,'/api/proactive');
  assert.equal(initial.status,200);
  assert.equal(initial.body.mode,'none');
  const denied=await f.evaluate(()=>AN.tick({force:true}));
  assert.equal(denied?.why,'nothing');
  assert.equal(denied.ai,0);
  assert.equal(calls,0,'還沒允許主動聯絡，即使按重新整理也不請求模型');
  const consent=await api(p,'/api/proactive',{method:'PUT',body:{mode:'all'}});
  assert.equal(consent.status,200);
  assert.equal(consent.body.mode,'all');
  assert.ok(consent.body.chars.some(row=>row.id==='e2e_char' && row.ok));
  console.log('✓ 主動聯絡預設關閉，不生成角色回覆；測試帳號明確開啟後才模擬模型額度不足');
  await f.waitForFunction(()=>!AN.S.ticking);
  const tick=await f.evaluate(()=>AN.tick({force:true}));
  assert.ok(calls>0,'額度情境應發出測試請求，這次 '+JSON.stringify({why:tick?.why,slots:tick?.slots,skip:tick==null}));
  await f.waitForFunction(()=>/其他背景工作/.test(document.getElementById('anbanner').textContent),null,{timeout:45000});
  b=await state();
  assert.match(b.text,/角色沒有寫成新內容/);
  assert.match(b.text,/今天的「其他背景工作」額度（100 次）用完了，明天 0 點（台北時間）重置。/);
  assert.deepEqual(b.buttons.map(x=>x.t),['查看額度','去設定 AI','再試一次']);
  fit(b,'額度用完');
  assert.equal(await target('#anbanner [data-a="fix-quota"]'),'Store.html#usage');
  assert.equal(await target('#anbanner [data-a="fix-ai"]'),'AI.html');
  assert.ok(calls>=1);
  const sent=await p.evaluate(()=>YWVecMemApp.db.get("SELECT value FROM settings WHERE key='an:st'"));
  assert.equal(JSON.parse(sent.value).fail.cat,'其他背景工作');
  await shot(p,'angel-quota');
  console.log('✓ 額度用完：照登後端寫的類別，「查看額度」「去設定 AI」「再試一次」都能按');

  mode='network';
  const before=calls;
  await f.click('#anbanner [data-a="tick"]');
  // 送出後連線被切斷：直接連或經過餘溫轉送服務都一樣，照實說「不確定有沒有送到」，不自己重送
  await f.waitForFunction(()=>/連線中斷，不確定服務商有沒有收到這次請求|連不上這家服務商/.test(document.getElementById('anbanner').textContent),null,{timeout:60000});
  b=await state();
  assert.deepEqual(b.buttons.map(x=>x.t),['再試一次','去設定 AI']);
  fit(b,'連不上');
  assert.ok(calls>before,'按「再試一次」才又呼叫模型');
  // 自動更新不會再打一次（要你自己按；剛呼叫過所以先是間隔沒到，過了間隔也是 held，見 angel.test.js）
  const held=calls, auto=(await api(p,'/api/an/tick',{body:{}})).body;
  assert.ok(['gap','held'].includes(auto.why),JSON.stringify(auto.why));
  assert.equal(calls,held,'自動更新沒有再呼叫模型');
  await shot(p,'angel-network');
  await p.setViewportSize({width:820,height:1180});
  await wait(900);
  fit(await state(),'平板');
  await shot(p,'angel-network-tablet');
  await p.setViewportSize({width:390,height:844});
  await wait(600);
  await p.unroute('**/'+host+'/**',route);
  console.log('✓ 連線中斷：照實說不確定有沒有送到，不自動重送，「再試一次」由你按；手機和平板版面都沒有溢出');
}

// 個人頁、社群討論的「載入更早的」：共用 more／moreId 游標，分頁途中有新貼文也不重複、不漏；「最近」寫社群名字；
// 設定頁說明。手機 390×844、平板 820×1180 截圖，按鈕至少 44px，沒有橫向捲動。
async function verifyPaging({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  // 截圖前收掉前一段留下的提示
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')); await wait(250); await shot(p,name); };
  const box='#ansheet .an-sh-b, #anaside .an-sh-b';
  const posts=box.split(', ').map(x=>x+' .an-list > .an-post').join(', ');
  const btn=box.split(', ').map(x=>x+' [data-a="page"]').join(', ');
  const seeded=await p.evaluate(()=>{
    const db=YWVecMemApp.db, now=Date.now();
    db.tx(()=>{
      db.run("INSERT OR REPLACE INTO an_accounts(id,kind,tag,name,handle,avatar,bio,interests,style,habit,ai,mine,family,active,created_at,updated_at) VALUES('e2e_pg','char','你的角色','白楊','e2epg',NULL,'','[]','','{}',1,1,0,1,?,?)",now,now);
      db.run("INSERT OR REPLACE INTO an_communities(id,name,topic,about,last_thread,created_at) VALUES('cm_e2e','攝影同好','photo','依帳號的職業、介紹和喜好整理出來的「攝影」主題社群',?,?)",now,now);
      db.run("INSERT OR IGNORE INTO an_members(community,account,how,created_at) VALUES('cm_e2e','e2e_pg','auto',?)",now);
      db.run("INSERT OR IGNORE INTO an_members(community,account,how,created_at) VALUES('cm_e2e','me','user',?)",now);
      // 45 則討論：前 20 則擠在同一毫秒
      for(let i=0;i<45;i++) db.run("INSERT OR REPLACE INTO an_posts(id,author,kind,text,community,gen,basis,vis,created_at) VALUES(?,?,'post',?,'cm_e2e','ai','{}','public',?)",
        'cmp_'+String(i).padStart(2,'0'),'e2e_pg','底片第 '+(i+1)+' 卷：今天的光線剛好。',now-600000-(i<20?0:(i-19)*60000));
      const L=(id,act,target,at)=>db.run("INSERT OR REPLACE INTO an_log(id,actor,act,target,note,created_at) VALUES(?,'me',?,?,'',?)",id,act,target,at);
      L('e2e_l1','join','cm_e2e',now-50000); L('e2e_l2','leave','cm_e2e',now-40000); L('e2e_l3','join','cm_e2e',now-30000); L('e2e_l4','follow','e2e_pg',now-20000); L('e2e_l5','unfollow','e2e_pg',now-10000);
    });
    return db.get("SELECT COUNT(*) n FROM an_posts WHERE author='me' AND deleted=0 AND kind<>'story'").n;
  });
  assert.ok(seeded>60,'你有 '+seeded+' 則貼文可以翻');
  const layout=()=>f.evaluate(sel=>{
    const b=[...document.querySelectorAll(sel)].map(x=>({w:x.offsetWidth,h:x.offsetHeight}));
    const d=document.documentElement;
    return {btn:b,page:d.scrollWidth>d.clientWidth+1,sheet:[...document.querySelectorAll('#ansheet .an-sh-b,#anaside .an-sh-b')].some(x=>x.scrollWidth>x.clientWidth+1)};
  },btn);
  async function readAll(open,label) {
    await f.evaluate(open);
    await f.waitForFunction(({posts,btn})=>document.querySelectorAll(posts).length===20 && document.querySelector(btn),{posts,btn});
    const l=await layout();
    assert.ok(l.btn.every(x=>x.h>=44) && !l.page && !l.sheet,label+' 按鈕至少 44px、沒有橫向捲動：'+JSON.stringify(l));
    return l;
  }
  async function more(expect) {
    // 不直接 click：Playwright 會等按鈕在畫面裡；這裡模擬使用者捲到底按下去
    await f.evaluate(btn=>{const b=document.querySelector(btn); b.scrollIntoView({block:'center'}); b.click();},btn);
    await f.waitForFunction(({posts,n})=>document.querySelectorAll(posts).length===n,{posts,n:expect});
  }
  const ids=()=>f.evaluate(posts=>[...document.querySelectorAll(posts)].map(x=>x.dataset.post),posts);

  // 個人頁（你的 74 則以上，同一毫秒的有 74 則）
  await readAll(()=>AN.openProfile('me'),'個人頁');
  await f.evaluate(btn=>document.querySelector(btn).scrollIntoView({block:'end'}),btn);
  await snap('angel-profile-paging');
  // 讀第二頁之前，你又發了一則新貼文
  const fresh=await api(p,'/api/an/post',{body:{text:'翻頁途中的新貼文',vis:'public'}});
  assert.equal(fresh.status,200,JSON.stringify(fresh.body));
  let n=20;
  while(n<seeded) { n=Math.min(seeded,n+20); await more(n); }
  await f.waitForSelector(box.split(', ').map(x=>x+' .an-end').join(', '));
  let got=await ids();
  assert.equal(got.length,seeded,'個人頁全部讀完');
  assert.equal(new Set(got).size,seeded,'沒有重複');
  assert.ok(!got.includes(fresh.body.id),'翻頁途中的新貼文不會插進更早的頁');
  assert.equal(await f.locator(btn).count(),0,'讀完了就沒有按鈕');
  // 「最近」：加入／退出寫社群名字、取消追蹤是中文
  const recent=await f.evaluate(()=>[...document.querySelectorAll('.an-log li span')].map(x=>x.textContent));
  for(const t of ['加入社群「攝影同好」','退出社群「攝影同好」','取消追蹤 白楊','追蹤了 白楊']) assert.ok(recent.includes(t),t+' 在「最近」裡：'+recent.join('／'));
  assert.ok(recent.every(x=>!/unfollow|join|leave/.test(x)),'沒有英文代號');
  await f.evaluate(()=>document.querySelector('.an-log').scrollIntoView({block:'center'}));
  await snap('angel-profile-recent');
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  console.log('✓ 個人頁 '+seeded+' 則分頁讀完，途中的新貼文不重複不插隊；「最近」寫出社群名字和「取消追蹤」');

  // 社群討論 45 則：20＋20＋5
  await readAll(()=>AN.openComm('cm_e2e'),'社群');
  await more(40);
  await p.evaluate(()=>YWVecMemApp.db.run("INSERT INTO an_posts(id,author,kind,text,community,gen,basis,vis,created_at) VALUES('cmp_new','e2e_pg','post','新的一串','cm_e2e','ai','{}','public',?)",Date.now()));
  await more(45);
  got=await ids();
  assert.ok(got.length===45 && new Set(got).size===45 && !got.includes('cmp_new'),'社群 45 則讀完，不重複，新的一串不插進舊的頁');
  await f.waitForSelector(box.split(', ').map(x=>x+' .an-end').join(', '));
  await f.evaluate(()=>document.querySelector('.an-sh-b .an-end').scrollIntoView({block:'end'}));
  await snap('angel-comm-paging');
  // 被竄改的游標：後端回 400，畫面說原因，不會重頭再讀一次
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();AN.openComm('cm_e2e');});
  await f.waitForFunction(btn=>document.querySelector(btn),btn);
  const bad=await f.evaluate(async btn=>{
    const b=document.querySelector(btn), list=b.closest('section').querySelector('.an-list'), n=list.children.length;
    b.setAttribute('data-cursor',"x' OR 1=1");
    b.click();
    const t0=performance.now(); while(b.getAttribute('aria-busy')==='true' && performance.now()-t0<5000) await new Promise(r=>setTimeout(r,50));
    return {n:list.children.length-n,toast:document.getElementById('antoast').textContent};
  },btn);
  assert.equal(bad.n,0,'游標不對時不加任何貼文');
  assert.match(bad.toast,/位置資料不對/);
  const raw=await api(p,'/api/an/feed?community=cm_e2e&before=abc&beforeId=cmp_01');
  assert.equal(raw.status,400,'後端拒絕不合格的游標');
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  console.log('✓ 社群 45 則分三頁讀完不重複；不合格的游標後端回 400、畫面照實說');

  // 等待中疊上別的抽屜（打開一則貼文）：晚到的回應不塞進看不到的頁，回來後按鈕恢復，再按一次照常
  await readAll(()=>AN.openProfile('me'),'個人頁（疊抽屜）');
  const stacked=await f.evaluate(async btn=>{
    const original=AN.api, frame=()=>new Promise(r=>requestAnimationFrame(r));
    let release;
    AN.api=(path,...args)=>{
      if(!path.startsWith('/api/an/feed?author='))return original(path,...args);
      AN.api=original;
      const r=original(path,...args);
      return new Promise(ok=>{release=()=>ok(r);});
    };
    const b=document.querySelector(btn);
    b.click();
    const busy=b.getAttribute('aria-busy')==='true' && b.textContent==='載入中…';
    AN.openPost('stress_3');
    await frame();
    release(); await new Promise(r=>setTimeout(r,300));
    AN.closeSheet();
    await frame();
    const back=document.querySelector(btn);
    return {busy,same:back===b,text:back.textContent,busyAfter:back.getAttribute('aria-busy'),n:back.closest('section').querySelectorAll('.an-list > .an-post').length};
  },btn);
  assert.deepEqual(stacked,{busy:true,same:true,text:'載入更早的貼文',busyAfter:null,n:20});
  await more(40);
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  console.log('✓ 載入中疊上別的抽屜：回來後按鈕恢復、沒有塞進看不到的頁，再按一次照常載入');

  // 設定頁的說明
  await f.evaluate(()=>AN.openSettings());
  await f.waitForSelector('[data-k="ctx"]');
  const ctx=await f.evaluate(()=>document.getElementById('an-s-ctx').textContent);
  assert.match(ctx,/TA 自己最近發的貼文/);
  assert.ok(!/你的公開貼文|他參加/.test(ctx),'不再說會帶你的公開貼文');
  await f.evaluate(()=>document.querySelector('[data-k="ctx"]').scrollIntoView({block:'center'}));
  await snap('angel-settings-ctx');
  await f.evaluate(()=>AN.closeSheet(true,true));

  // 平板
  await p.setViewportSize({width:820,height:1180});
  await wait(900);
  await readAll(()=>AN.openProfile('me'),'平板個人頁');
  await more(40);
  await snap('angel-profile-paging-tablet');
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();AN.openComm('cm_e2e');});
  await f.waitForFunction(btn=>document.querySelector(btn),btn);
  await f.evaluate(btn=>document.querySelector(btn).scrollIntoView({block:'center'}),btn);
  await snap('angel-comm-tablet');
  await f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();AN.openSettings();});
  await f.waitForSelector('[data-k="ctx"]');
  await f.evaluate(()=>document.querySelector('[data-k="ctx"]').scrollIntoView({block:'center'}));
  await snap('angel-settings-tablet');
  await f.evaluate(()=>AN.closeSheet(true,true));
  await p.setViewportSize({width:390,height:844});
  await wait(600);
  console.log('✓ 平板：個人頁、社群、設定都截圖，按鈕至少 44px');
}

// 導覽（N3）：分頁列在手機上可以左右滑、字不被切、按鈕 44px、選中的捲進來；「直播」分頁沒有子頁時不出現；
// 頂部頭像和「帳號」第一列打開我的空間（AN.page 骨架）；深連結 ?u=／?c=／?r=（新開）和 an:open＋wos:shown（已經開著）；
// 找不到、格式不對、直播還沒開放都照實說；返回先收抽屜再離開。手機 390×844、平板 820×1180 截圖。回傳最後用的 ANGEL.NET 畫面。
async function verifyNav({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')); await wait(300); await shot(p,name); };
  const close=()=>f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const box='#ansheet:not([hidden]) .an-sh-b, #anaside:not([hidden]) .an-sh-b';
  // 分頁列量測：每顆字有沒有被切、高寬、有沒有超出、有沒有橫向捲動
  const navState=()=>f.evaluate(()=>{
    const nav=document.getElementById('annav'), d=document.documentElement, r=nav.getBoundingClientRect();
    const tabs=[...nav.querySelectorAll('[role=tab]')].map(b=>{
      const s=b.querySelector('span'), q=b.getBoundingClientRect();
      return {id:b.dataset.tab,t:s.textContent,w:Math.round(q.width),h:Math.round(q.height),clip:s.scrollWidth>s.clientWidth+1 || b.scrollWidth>b.clientWidth+1,
        inView:q.left>=r.left-1 && q.right<=r.right+1,on:b.getAttribute('aria-selected')==='true'};
    });
    const me=document.getElementById('anme').getBoundingClientRect();
    const publish=document.querySelector('.an-fab').getBoundingClientRect();
    const covers=b=>b.left<publish.right-1 && b.right>publish.left+1 && b.top<publish.bottom-1 && b.bottom>publish.top+1;
    const clear=publish.width>=44 && publish.height>=44 && !covers(r) && !covers(AN.main.getBoundingClientRect());
    return {tabs,clear,scrolls:nav.scrollWidth>nav.clientWidth+1,left:nav.scrollLeft,page:d.scrollWidth>d.clientWidth+1,
      me:[Math.round(me.width),Math.round(me.height)],ic:[...document.querySelectorAll('.an-top .an-ic')].every(x=>x.offsetWidth>=44 && x.offsetHeight>=44)};
  });
  const fit=(n,label)=>{
    assert.ok(!n.page,label+'：沒有橫向捲動');
    assert.ok(n.clear,label+'：發文入口至少 44px，沒有蓋住分頁或貼文');
    assert.ok(n.tabs.every(x=>!x.clip),label+'：分頁的字沒有被切掉 '+JSON.stringify(n.tabs));
    assert.ok(n.tabs.every(x=>x.h>=44 && x.w>=44),label+'：分頁按鈕至少 44px '+JSON.stringify(n.tabs));
    assert.ok(n.ic && n.me[0]>=44 && n.me[1]>=44,label+'：頂部按鈕和頭像至少 44px '+JSON.stringify(n.me));
    assert.ok(n.tabs.find(x=>x.on)?.inView,label+'：選中的分頁看得到 '+JSON.stringify(n.tabs));
  };
  await close();
  await f.click('[data-tab=feed]');
  // 直播（RL2，an-room.js）、電台（F1，an-fm.js）已經登記「直播」「電台」子頁：先暫時拿掉，看沒有子頁時的樣子，最後再登記回去
  let n=await navState();
  assert.deepEqual(n.tabs.map(x=>x.t),['動態','追蹤','社群','直播','事件','帳號'],'直播子頁登記了：「直播」分頁出現');
  await f.evaluate(()=>{ AN.addSub('live','live',null); AN.addSub('live','fm',null); });
  n=await navState();
  assert.deepEqual(n.tabs.map(x=>x.t),['動態','追蹤','社群','事件','帳號'],'沒有子頁時「直播」分頁不出現');
  fit(n,'手機五個分頁');
  await snap('angel-nav-phone');
  console.log('✓ 手機：五個分頁不切字、44px、沒有「直播」（還沒有子頁）');

  // 「直播」登記兩個子頁（測試用，結束就拿掉）：六個分頁在手機放不下 → 可以滑；只放登記了的子頁按鈕
  await f.evaluate(()=>{
    AN.addSub('live','fm',{render:el=>{el.innerHTML='<p class="an-hint" data-test-sub="fm">測試用電台子頁</p>';}});
    AN.addSub('live','night',{render:el=>{el.innerHTML='<p class="an-hint" data-test-sub="night">測試用深夜故事子頁</p>';}});
  });
  n=await navState();
  assert.deepEqual(n.tabs.map(x=>x.t),['動態','追蹤','社群','直播','事件','帳號']);
  fit(n,'手機六個分頁');
  assert.ok(!n.scrolls && n.tabs.every(x=>x.inView),'390 寬時不必捲動就能使用六個分頁：'+JSON.stringify(n));
  await snap('angel-nav-phone-six');
  await p.setViewportSize({width:320,height:680});
  await f.waitForFunction(()=>innerWidth===320);
  n=await navState();
  assert.ok(n.scrolls,'320 寬放不下六個分頁時可以左右滑：'+JSON.stringify(n));
  fit(n,'窄螢幕六個分頁');
  assert.equal(n.left,0);
  await f.evaluate(()=>document.querySelector('#annav [data-tab=people]').click());
  await f.waitForFunction(()=>document.getElementById('annav').scrollLeft>0);
  await wait(500);
  n=await navState();
  fit(n,'選最後一個分頁');
  assert.ok(n.tabs.find(x=>x.id==='people').inView && n.left>0,'選中的「帳號」自己捲進來');
  await snap('angel-nav-phone-scrolled');
  await p.setViewportSize({width:390,height:844});
  await f.waitForFunction(()=>innerWidth===390);
  fit(await navState(),'恢復寬度後仍看得到「帳號」');
  await f.evaluate(()=>document.querySelector('#annav [data-tab=live]').click());
  await f.waitForSelector('#anmain [data-test-sub=fm]');
  const subs=await f.evaluate(()=>[...document.querySelectorAll('#anmain .an-subs button')].map(b=>({t:b.textContent,h:b.offsetHeight})));
  assert.deepEqual(subs.map(x=>x.t),['電台','深夜故事'],'只放登記了的子頁（「直播」子頁還沒登記就沒有按鈕）');
  assert.ok(subs.every(x=>x.h>=44));
  await f.click('#anmain [data-sub=night]');
  await f.waitForSelector('#anmain [data-test-sub=night]');
  // 鍵盤：左右鍵只在看得到的分頁之間走
  await f.focus('#annav [data-tab=live]');
  await p.keyboard.press('ArrowRight');
  assert.equal(await f.evaluate(()=>AN.S.tab),'events');
  await f.evaluate(()=>{ AN.addSub('live','fm',null); AN.addSub('live','night',null); });
  await f.click('#annav [data-tab=live]').catch(()=>{});
  n=await navState();
  assert.deepEqual(n.tabs.map(x=>x.t),['動態','追蹤','社群','事件','帳號'],'子頁拿掉後「直播」分頁不見');
  await f.click('[data-tab=feed]');
  // 登記回真的「直播」子頁（只有一個子頁：沒有子頁按鈕，直接是直播列表），再登記回真的「電台」子頁（兩個：有子頁按鈕）
  await f.evaluate(()=>AN.addSub('live','live',AN.room.sub));
  n=await navState();
  assert.deepEqual(n.tabs.map(x=>x.t),['動態','追蹤','社群','直播','事件','帳號']);
  await f.click('#annav [data-tab=live]');
  await f.waitForSelector('#anmain .an-lv-head');
  assert.equal(await f.evaluate(()=>document.querySelectorAll('#anmain .an-subs').length),0,'只有一個子頁時沒有子頁按鈕');
  await f.evaluate(()=>AN.addSub('live','fm',AN.fm.sub));
  await f.waitForSelector('#anmain .an-subs [data-sub=fm]');
  const real=await f.evaluate(()=>[...document.querySelectorAll('#anmain .an-subs button')].map(b=>({t:b.textContent,h:b.offsetHeight})));
  assert.deepEqual(real.map(x=>x.t),['直播','電台'],'真的子頁：直播、電台');
  assert.ok(real.every(x=>x.h>=44));
  await f.click('[data-tab=feed]');
  console.log('✓ 六個分頁時手機可以左右滑，選中的捲進來；「直播」只放登記了的子頁；拿掉後分頁消失');

  // 頂部頭像 → 我的空間
  await f.click('#anme');
  await f.waitForSelector('#ansheet .an-page .an-ppanel .an-list > .an-post');
  const space=await f.evaluate(sel=>{
    const b=document.querySelector(sel), d=document.documentElement;
    return {title:document.querySelector('#ansheet .an-sh-h h2').textContent,cover:!!b.querySelector('.an-cover'),
      tabs:[...b.querySelectorAll('.an-ptabs [role=tab]')].map(x=>({t:x.firstChild.textContent,h:x.offsetHeight,on:x.getAttribute('aria-selected')})),
      posts:b.querySelectorAll('.an-ppanel:not([hidden]) .an-list > .an-post').length,more:!!b.querySelector('.an-ppanel:not([hidden]) [data-a=page]'),
      acts:[...b.querySelectorAll('.an-page-acts button')].map(x=>({t:x.textContent,h:x.offsetHeight,a:x.dataset.op})),
      over:b.scrollWidth>b.clientWidth+1,page:d.scrollWidth>d.clientWidth+1,ai:!!b.querySelector('.an-page-h .an-ai'),n:b.querySelector('.an-stats b').textContent};
  },box);
  assert.equal(space.title,'我的空間');
  assert.ok(space.cover && !space.ai,'有封面、你自己不標 AI');
  assert.deepEqual(space.tabs.map(x=>x.t),['貼文','關係','最近']);
  assert.ok(space.tabs.every(x=>x.h>=44),'分頁 44px');
  assert.ok(space.posts===20 && space.more,'貼文第一頁 20 則，可以載入更早的');
  assert.deepEqual(space.acts.map(x=>[x.t,x.a]),[['編輯','edit'],['發一則動態','compose']],'兩個動作都是真的：編輯我的空間（N4）、發文');
  assert.ok(space.acts.every(x=>x.h>=44) && !space.over && !space.page,'按鈕 44px、沒有橫向捲動 '+JSON.stringify(space));
  await snap('angel-space-phone');
  await f.click('#ansheet .an-ptabs [data-tab=log]');
  assert.ok(await f.evaluate(()=>!document.querySelector('#ansheet .an-ppanel[data-tab=log]').hidden && document.querySelector('#ansheet .an-ppanel[data-tab=posts]').hidden));
  assert.ok((await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-ppanel[data-tab=log] .an-log li span')].map(x=>x.textContent))).includes('加入社群「攝影同好」'));
  await snap('angel-space-phone-recent');
  // 發一則動態：疊上發文抽屜，返回回到我的空間
  await f.click('#ansheet .an-page-acts [data-op=compose]');
  await f.waitForSelector('#an-c-t');
  await f.fill('#an-c-t','從我的空間發的');
  await f.click('[data-send]');
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent==='我的空間' && document.querySelector('#ansheet .an-ppanel[data-tab=posts] .an-post .an-txt')?.textContent==='從我的空間發的');
  assert.equal(await f.evaluate(()=>document.querySelector('#ansheet .an-stats b').textContent),String(Number(space.n)+1),'發完回到我的空間，新貼文和數字馬上更新');
  await f.click('#ansheet .an-page-acts [data-op=compose]');
  await f.waitForSelector('#an-c-t');
  await p.evaluate(()=>WarmthOS.back()); await wait(500);   // 手機的返回：先收發文抽屜，回到我的空間
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent==='我的空間');
  await close();
  console.log('✓ 頂部頭像打開我的空間：封面、頭像、數字、貼文／關係／最近分頁、載入更早的、發一則動態');

  // 「帳號」第一列 → 我的空間
  await f.click('[data-tab=people]');
  await f.waitForSelector('#anmain .an-mine .an-row');
  assert.equal(await f.evaluate(()=>document.querySelector('#anmain .an-row').dataset.id),'me','帳號分頁第一列是我的空間');
  await snap('angel-people-mine');
  await f.click('#anmain .an-mine .an-row');
  await f.waitForSelector('#ansheet .an-page[data-key=me]');
  await close();
  await f.click('[data-tab=feed]');
  console.log('✓「帳號」第一列打開我的空間');

  // 已經開著：an:open ＋ wos:shown（回到主畫面再打開 ANGEL.NET，外殼留著同一頁）
  await f.evaluate(()=>{ window.__sameDoc=1; });
  const reopen=async raw=>{
    await f.evaluate(raw=>sessionStorage.setItem('an:open',raw),raw);
    await p.evaluate(()=>WarmthOS.home()); await wait(900);
    await p.evaluate(()=>WarmthOS.nav('Angel.html',{})); await wait(900);
  };
  await reopen(JSON.stringify({account:'e2e_pg',t:Date.now()}));
  await f.waitForFunction(()=>/白楊/.test(document.querySelector('#ansheet .an-prof h3')?.textContent||''));
  assert.equal(await f.evaluate(()=>window.__sameDoc && sessionStorage.getItem('an:open')),null,'同一頁（沒有重新載入），an:open 用過就清掉');
  assert.equal(await f.evaluate(()=>window.__sameDoc),1);
  await close();
  await reopen(JSON.stringify({community:'cm_e2e'}));
  await f.waitForFunction(()=>/攝影同好/.test(document.querySelector('#ansheet .an-page-t h3')?.textContent||''));   // 社團頁用 AN.page（K1）
  await close();
  // 別的登入帳號寫的、太舊的：不開
  await reopen(JSON.stringify({account:'e2e_pg',owner:'someone-else'}));
  await reopen(JSON.stringify({account:'e2e_pg',t:Date.now()-3600000}));
  assert.ok(await f.evaluate(()=>!AN.sheetOpen() && sessionStorage.getItem('an:open')===null),'換了帳號、太舊的 an:open 不開，也清掉');
  // 蓋在上面的畫面關掉時（wos:uncovered）也接
  await f.evaluate(()=>{ sessionStorage.setItem('an:open',JSON.stringify({account:'me'})); document.dispatchEvent(new Event('wos:uncovered')); });
  await f.waitForSelector('#ansheet .an-page[data-key=me]');
  await close();
  console.log('✓ ANGEL.NET 已經開著：an:open＋wos:shown／wos:uncovered 打開帳號、社群；別的帳號寫的、太舊的不開');

  // 第一次打開：?u=／?c=／?r=（回到主畫面後用不同網址打開，外殼會換成新的一頁）
  async function fresh(url,ready) {
    await f.evaluate(()=>{ window.__old=1; }).catch(()=>{});
    await p.evaluate(()=>WarmthOS.home()); await wait(900);
    await p.evaluate(u=>WarmthOS.nav(u,{}),url);
    let g=null;
    for(let i=0;i<120 && !g;i++){
      for(const fr of p.frames()){
        if(fr.url().indexOf('/os/Angel.html')<0) continue;
        try { if(await fr.evaluate(()=>!!window.AN && !window.__old)) g=fr; } catch(e) { /* 換頁中 */ }
      }
      if(!g) await wait(100);
    }
    if(!g) throw new Error('沒有打開 '+url);
    f=g;
    await f.waitForFunction(ready,null,{timeout:20000});
    return f;
  }
  const sheetText=()=>f.evaluate(()=>{const b=document.querySelector('#ansheet:not([hidden]), #anaside:not([hidden])'); return b?b.innerText.replace(/\s+/g,' '):'';});
  await fresh('Angel.html?u=e2e_pg',()=>/白楊/.test(document.querySelector('#ansheet .an-prof h3, #anaside .an-prof h3')?.textContent||''));
  assert.ok(!/[?&]u=/.test(await f.evaluate(()=>location.search)),'讀完就從網址拿掉（重新整理不會又開）');
  assert.ok(await f.evaluate(()=>document.querySelectorAll('#anmain .an-post').length>0),'下面照常是動態');
  await snap('angel-deeplink-phone');
  // 返回：先收起個人頁，ANGEL.NET 還在
  await p.evaluate(()=>WarmthOS.back()); await wait(700);
  assert.ok(await f.evaluate(()=>!AN.sheetOpen()),'返回先收起深連結打開的個人頁');
  assert.equal(await p.evaluate(()=>document.querySelector('.wos-win.top')?.getAttribute('data-page')),'Angel','還在 ANGEL.NET');
  console.log('✓ ?u= 直接打開帳號，網址清掉；返回先收起個人頁');

  await fresh('Angel.html?u=nobody_here',()=>!!document.querySelector('#ansheet .an-gone[data-gone=account]'));
  assert.match(await sheetText(),/找不到這個帳號/);
  assert.equal(await f.evaluate(()=>document.querySelectorAll('#ansheet .an-sh-b button').length),0,'找不到的頁面沒有多餘的按鈕');
  await snap('angel-deeplink-missing');
  await fresh('Angel.html?u=%3Cimg%3E',()=>!!document.querySelector('#ansheet .an-gone[data-gone=bad]'));
  assert.match(await sheetText(),/這個連結打不開/);
  await fresh('Angel.html?c=cm_e2e',()=>/攝影同好/.test(document.querySelector('#ansheet .an-page-t h3')?.textContent||''));
  await fresh('Angel.html?c=cm_nope',()=>!!document.querySelector('#ansheet .an-gone[data-gone=community]'));
  await fresh('Angel.html?r=room_1',()=>!!document.querySelector('#ansheet .an-gone[data-gone=room]'));
  assert.match(await sheetText(),/找不到這個直播間/);   // RL2 之後 ?r= 由 AN.openRoom 打開；找不到的照實說
  assert.equal(await f.evaluate(()=>document.querySelectorAll('#ansheet .an-sh-b button').length),0,'找不到的直播間：沒有假的按鈕');
  await snap('angel-deeplink-room');
  console.log('✓ 找不到的帳號、社群、直播間，格式不對的代號：都照實說');

  // 平板
  await p.setViewportSize({width:820,height:1180});
  await fresh('Angel.html?u=e2e_pg',()=>/白楊/.test(document.querySelector('#ansheet .an-prof h3, #anaside .an-prof h3')?.textContent||''));
  await wait(500);
  n=await navState();
  assert.ok(!n.scrolls && !n.page,'平板是左側欄，不用滑');
  assert.ok(n.tabs.every(x=>!x.clip && x.h>=44),'平板分頁 44px、不切字');
  await snap('angel-deeplink-tablet');
  await close();
  await snap('angel-nav-tablet');
  await f.click('#anme');
  await f.waitForSelector('#ansheet .an-page .an-ppanel .an-list > .an-post');
  const tab=await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b'); return {over:b.scrollWidth>b.clientWidth+1,tabs:[...b.querySelectorAll('.an-ptabs [role=tab]')].every(x=>x.offsetHeight>=44)};});
  assert.ok(!tab.over && tab.tabs);
  await snap('angel-space-tablet');
  await close();
  await p.setViewportSize({width:390,height:844});
  await wait(600);
  console.log('✓ 平板：左側欄、深連結、我的空間截圖');
  return f;
}
