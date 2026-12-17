// PERF_ONLY=angel node tools/perf-test/perf.mjs
// This uses a disposable local database. The account cannot send anything externally.
import assert from 'node:assert/strict';
export async function verifyAngel({p,api,page,errs,shot}) {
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
  await verifyBanner({p,api,f,shot});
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
  // 一位自己的角色（有追蹤你），你最近的貼文就有人要回：這次 tick 一定會呼叫模型
  await p.evaluate(()=>{
    const db=YWVecMemApp.db, now=Date.now();
    db.tx(()=>{
      db.run("INSERT OR REPLACE INTO an_accounts(id,kind,tag,name,handle,avatar,bio,interests,style,habit,ai,mine,family,active,created_at,updated_at) VALUES('e2e_char','char','你的角色','測試角色','e2echar',NULL,'','[]','','{}',1,1,0,1,?,?)",now,now);
      db.run("INSERT OR REPLACE INTO an_ties(a,b,follow,fam,trust,coop,friction,src,note,updated_at) VALUES('e2e_char','me',1,0.8,0.6,0,0,'bond','',?)",now);
      const s=db.getSetting('an:st',{})||{}; s.syncAt=now; db.setSetting('an:st',s);
    });
  });
  await f.evaluate(()=>AN.reload(true));
  await f.waitForFunction(()=>!/還沒有可用的模型/.test(document.getElementById('anbanner').textContent));
  await f.evaluate(()=>AN.tick({force:true}));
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
