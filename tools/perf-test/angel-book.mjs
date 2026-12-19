// 讀書會（K3）：真的瀏覽器裡走一遍——沒有書不能建立（介面只說怎麼帶、後端 400）；在「一起看書」（os/Read.html）書架按「帶到讀書會」→「去建立讀書會」
// 回到 ANGEL.NET 打開建立表單（選好那本書）；建立後社團頁第一個分頁是「讀書會」（章節、排程、你的進度、我讀完了）；章節排程排進 GET /api/life/calendar；
// 討論室（kind 'book'）：你按「請成員聊聊這章」或說了話才請成員寫，每一句標「AI 生成」並寫出根據（哪一章的哪段摘錄）；寫到一半關掉 → 請求取消、一句都不寫；
// 「去讀這章」打開一起看書到那一章。
// 由 tools/perf-test/angel.mjs 的 verifyAngel 呼叫（PERF_ONLY=angel node tools/perf-test/perf.mjs）。模型的回應由這個瀏覽器自己攔下來回（不連外）。
// 手機 390×844、平板 820×1180 截圖；按鈕和輸入框至少 44px、沒有橫向捲動、文字沒有他／她（「其他」不算）。
import assert from 'node:assert/strict';

export async function verifyBooks({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')).catch(()=>{}); await wait(350); await shot(p,name); };
  const close=()=>f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const db=(sql,...a)=>p.evaluate(([sql,a])=>YWVecMemApp.db.all(sql,...a),[sql,a]);
  const fit=sel=>f.evaluate(sel=>{
    const b=document.querySelector(sel), d=document.documentElement;
    const small=[...b.querySelectorAll('button, input, textarea')].filter(x=>x.offsetParent && (x.offsetHeight<44 || (x.tagName==='BUTTON' && x.offsetWidth<44)) && !x.closest('.an-post'))
      .map(x=>(x.textContent||x.id||x.getAttribute('aria-label')||'').trim().slice(0,20)+' '+x.offsetWidth+'×'+x.offsetHeight);
    return {small,over:b.scrollWidth>b.clientWidth+1,page:d.scrollWidth>d.clientWidth+1,he:/[他她]/.test(b.innerText.replace(/其他/g,''))};
  },sel);
  const ok=async(sel,label)=>{ const m=await fit(sel); assert.deepEqual(m.small,[],label+'：按鈕、輸入框至少 44px'); assert.ok(!m.over && !m.page,label+'：沒有橫向捲動'); assert.ok(!m.he,label+'：沒有他／她'); };
  const sheet='#ansheet:not([hidden]) .an-sh-b';
  const p2=n=>String(n).padStart(2,'0');
  const day=t=>{ const d=new Date(t); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); };
  // 外殼換頁後重新找 ANGEL.NET／一起看書的那一頁
  const frameOf=async(name,test)=>{
    for(let i=0;i<150;i++){
      for(const fr of p.frames()){ if(fr.isDetached() || fr.url().indexOf('/os/'+name)<0) continue; try { if(await fr.evaluate(test)) return fr; } catch(e) { /* 換頁中 */ } }
      await wait(100);
    }
    throw new Error('沒有打開 '+name);
  };

  // ---- 1 沒有書：不能建立 ----
  assert.deepEqual((await api(p,'/api/an/books')).body.books,[],'一開始沒有書');
  const people=(await api(p,'/api/an/people')).body.people.filter(a=>!a.sys && a.block!=='block');
  // 沿用前一段角色主頁建立的成員，勿選到測試額度用的帳號或其他居民。
  const pick=people.filter(a=>a.mine && ['晚晴','書遠'].includes(a.name));
  assert.equal(pick.length,2,'這兩位讀書會成員都已建立');
  const nob=await api(p,'/api/an/bookclub',{body:{name:'空的讀書會',members:[],start:Date.now()+864e5,every:7}});
  assert.ok(nob.status===400 && nob.body.field==='book','沒有書：後端 400 field book：'+JSON.stringify(nob));
  await close();
  await f.click('[data-a=tab][data-tab=comm]');
  await f.waitForSelector('#anmain .an-bk-sec');
  const sec0=await f.evaluate(()=>document.querySelector('#anmain .an-bk-sec').innerText);
  assert.match(sec0,/讀書會/); assert.match(sec0,/一起看書/);
  await ok('#anmain','社群列表（讀書會：沒有書）');
  await f.evaluate(()=>document.querySelector('#anmain .an-bk-sec').scrollIntoView({block:'start'}));
  await snap('angel-book-none');
  await f.click('#anmain .an-bk-sec [data-a=newbookclub]');
  await f.waitForFunction(()=>/還沒有可以讀的書/.test(document.querySelector('#ansheet .an-sh-b')?.innerText||''));
  assert.equal(await f.evaluate(()=>document.querySelectorAll('#ansheet [data-save]').length),0,'沒有書：表單沒有建立鍵');
  assert.ok(await f.evaluate(()=>!!document.querySelector('#ansheet [data-goread]')),'沒有書：給「打開一起看書」');
  await ok(sheet,'建立讀書會（沒有書）');
  await snap('angel-book-empty-form');
  await close();

  // ---- 2 一起看書：書架「帶到讀書會」→「去建立讀書會」 ----
  const TXT='序\n寫在前面的幾句話。\n第一章 出發\n'+'海堤很長，風很軟，堤下的礁石上有人在釣魚，一動不動。'.repeat(20)+'\n第二章 燈塔\n'+'燈塔是白色的，比遠遠看著要高，門口的台階上趴著一隻貓。'.repeat(20)+'\n第三章 回程\n回去的路上，天慢慢暗了。\n';
  const BID='b_e2e_k3';
  await p.evaluate(([id,txt])=>{ let a=[]; try { a=JSON.parse(localStorage.getItem('warmth.books.v1')||'[]'); } catch(e) { a=[]; } if(!Array.isArray(a)) a=[];
    a=a.filter(b=>b.id!==id).concat([{id,title:'燈塔與貓',by:'我貼的',text:txt}]); localStorage.setItem('warmth.books.v1',JSON.stringify(a)); localStorage.setItem('warmth.read.last',id); },[BID,TXT]);
  await p.evaluate(()=>WarmthOS.nav('Read.html',{}));
  let rd=await frameOf('Read.html',()=>/燈塔與貓/.test(document.getElementById('rd-title')?.textContent||''));
  await rd.click('#rd-books');
  await rd.waitForSelector('[data-club]');
  await rd.click('[data-club]');
  await rd.waitForSelector('[data-clubsend]');
  const sub=await rd.evaluate(()=>document.getElementById('rd-cardbody').innerText);
  assert.match(sub,/最多 600 字/); assert.match(sub,/AI 生成/);
  await rd.click('[data-clubsend]');
  await rd.waitForSelector('[data-clubgo]');
  const done=await rd.evaluate(()=>document.getElementById('rd-cardbody').innerText);
  assert.match(done,/帶過去了/); assert.match(done,/切成 4 章/);
  const tall=await rd.evaluate(()=>[...document.querySelectorAll('[data-clubgo],[data-clubsend]')].every(b=>b.offsetHeight>=44 && b.offsetWidth>=44));
  assert.ok(tall,'一起看書的「去建立讀書會」至少 44px');
  await shot(p,'angel-book-read-sent');
  const [bk]=await db("SELECT id, title, ref, chars, community, src FROM an_books WHERE ref=?",BID);
  assert.ok(bk && bk.title==='燈塔與貓' && bk.src==='read' && bk.community==null && bk.chars===Array.from(TXT).length,'書的文字存進 an_books：'+JSON.stringify(bk));
  await rd.click('[data-clubgo]');
  f=await frameOf('Angel.html',()=>!!window.AN && !!document.querySelector('#ansheet #an-bk-n'));
  assert.equal(await f.evaluate(()=>document.querySelector('#ansheet [data-book][aria-checked=true]')?.dataset.book),bk.id,'回到 ANGEL.NET：建立表單選好那本書');
  assert.equal(await f.inputValue('#an-bk-n'),'《燈塔與貓》讀書會');

  // ---- 3 建立讀書會 ----
  for (const a of pick) await f.click(sheet+' .an-cl-o[data-acc="'+a.id+'"]');
  await f.click(sheet+' [data-every="3"]');
  await ok(sheet,'建立讀書會');
  await snap('angel-book-new');
  const start=Date.parse(await f.inputValue('#an-bk-at'));
  await f.click(sheet+' [data-save]');
  await f.waitForSelector('#ansheet .an-ptabs button[data-tab=book]');
  const tabs=await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-ptabs button')].map(b=>b.textContent));
  assert.ok(/^讀書會/.test(tabs[0]) && tabs[1]==='討論' && /^活動/.test(tabs[2]) && /^成員/.test(tabs[3]),'讀書會分頁在最前面：'+tabs);
  const [b1]=await db('SELECT community, plan FROM an_books WHERE id=?',bk.id);
  assert.ok(b1.community,'書連上社團');
  // 一起看書停在書的開頭就被外殼收起來：收起來時量不到版面，不能當成讀完（回報的是收起來之前的位置）
  const prog=JSON.parse((await db('SELECT progress FROM an_books WHERE id=?',bk.id))[0].progress||'{}');
  assert.ok(!(prog.far>100),'收起一起看書不會被當成讀到最後：'+JSON.stringify(prog));
  const plan=JSON.parse(b1.plan);
  assert.ok(plan.every===3 && plan.start===start,'排程照表單：'+JSON.stringify(plan));
  const panel='#ansheet .an-ppanel[data-tab=book]';
  const chs=await f.evaluate(sel=>[...document.querySelectorAll(sel+' .an-bk-ch')].map(li=>li.querySelector('b').textContent),panel);
  assert.equal(chs.length,4,'四章（開頭＋三章）：'+chs);
  assert.match(chs[0],/^開頭/); assert.match(chs[1],/第一章 出發/); assert.match(chs[1],/未開始/);
  assert.match(await f.evaluate(sel=>document.querySelector(sel).innerText,panel),/每 3 天一章/);
  await ok(sheet,'讀書會分頁');
  await snap('angel-book-club');

  // ---- 4 行事曆：每一章一則 ----
  const t3=start+3*3*864e5;   // 第四章（開頭算第一章）
  const cal=await api(p,'/api/life/calendar?from='+day(start)+'&to='+day(t3)+'&src=event');
  assert.equal(cal.status,200);
  const its=(cal.body.items||[]).filter(x=>x.ref && x.ref.book===bk.id);
  assert.equal(its.length,4,'每一章都排進行事曆：'+JSON.stringify(cal.body.items));
  assert.ok(its.some(x=>x.at===start && /燈塔與貓/.test(x.title)) && its.some(x=>x.at===t3),'第一章在開始時間、之後每 3 天一章');
  assert.ok(its.every(x=>x.gen==='data' && /ANGEL\.NET 讀書會/.test(x.note||'')),'照實寫出從哪裡來');

  // ---- 5 我讀完了 ----
  await f.click(panel+' .an-bk-ch[data-no="2"] [data-bk=done]');
  await f.waitForFunction(sel=>document.querySelector(sel+' .an-bk-ch[data-no="2"] [data-bk=done]')?.getAttribute('aria-pressed')==='true',panel);
  assert.deepEqual(JSON.parse((await db('SELECT progress FROM an_books WHERE id=?',bk.id))[0].progress).done,[2],'記下讀完第一章');

  // ---- 6 討論室：沒有模型時照實說；接上假模型後每一句 AI 生成、附根據 ----
  const host='llm.angelbook.invalid', cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  const LLM={calls:0,delay:0,aborted:0,sys:[]};
  const SAY=['釣魚的人一動不動，讓我想到暗房裡等顯影的那幾秒。','風很軟這三個字，像一首慢歌的開頭。','我好奇堤下那個人在等什麼。','讀到這裡我也想去海邊走走。','礁石上的人好像在等一個答案。','我會先注意到風，再注意到人。'];
  let said=0;
  const route=async r=>{
    const req=r.request();
    if(req.method()==='OPTIONS') return r.fulfill({status:204,headers:cors});
    if(/\/models/.test(req.url())) return r.fulfill({status:200,headers:{'content-type':'application/json',...cors},body:JSON.stringify({object:'list',data:[{id:'book-test',object:'model'}]})});
    if(!/\/chat\/completions/.test(req.url())) return r.fulfill({status:404,headers:cors,body:'{}'});
    let body={}; try { body=JSON.parse(req.postData()||'{}'); } catch(e) { body={}; }
    const sys=(body.messages||[]).map(m=>typeof m.content==='string'?m.content:JSON.stringify(m.content)).join('\n');
    let text='{}';
    if(/讀書會討論室/.test(sys)){
      LLM.calls++; LLM.sys.push(sys);
      const names=((sys.split('\n帳號：\n')[1]||'').split('\n\n')[0]).split('\n').map(l=>(l.match(/^- ([^（]+)（/)||[])[1]).filter(Boolean);
      const rep=(sys.match(/先由 (\S+) 回覆使用者剛才在讀書會說的/)||[])[1];
      const order=rep?[rep]:names;
      text=JSON.stringify({lines:order.map(who=>({who,text:SAY[(said++)%SAY.length]}))});
      if(LLM.delay) await wait(LLM.delay);
    }
    const sse=JSON.stringify({id:'x',object:'chat.completion.chunk',model:body.model,choices:[{index:0,delta:{content:text},finish_reason:null}]});
    const end=JSON.stringify({id:'x',object:'chat.completion.chunk',model:body.model,choices:[{index:0,delta:{},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}});
    try {
      if(body.stream) return await r.fulfill({status:200,headers:{'content-type':'text/event-stream; charset=utf-8',...cors},body:'data: '+sse+'\n\ndata: '+end+'\n\ndata: [DONE]\n\n'});
      return await r.fulfill({status:200,headers:{'content-type':'application/json; charset=utf-8',...cors},body:JSON.stringify({id:'x',object:'chat.completion',model:body.model,choices:[{index:0,message:{role:'assistant',content:text},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}})});
    } catch(e) { LLM.aborted++; }   // 請求已經被取消
  };
  await p.route('**/'+host+'/**',route);
  const prov=await api(p,'/api/providers',{body:{kind:'openai',name:'測試用模型（讀書會）',baseUrl:'https://'+host+'/v1',apiKey:'book-dummy',model:'book-model',makeDefault:true}});
  assert.equal(prov.status,200,JSON.stringify(prov.body));
  await p.evaluate(()=>{ YWAngelRoom.BOOK.gap=400; });   // 不等 15 秒（間隔的規則不變）
  await f.click(panel+' .an-bk-ch[data-no="2"] [data-bk=room]');
  await f.waitForSelector('#ansheet .an-bk-room [data-bkr=ask]');
  const rid=(await db("SELECT id FROM an_rooms WHERE kind='book' ORDER BY created_at DESC LIMIT 1"))[0].id;
  const rm=await f.evaluate(()=>document.querySelector('#ansheet .an-bk-room').innerText);
  assert.match(rm,/第一章 出發/); assert.match(rm,/成員這次只讀到/);
  assert.match(rm,/還沒有人說話/);
  assert.equal(LLM.calls,0,'打開討論室不會自己呼叫模型');
  assert.match(await f.textContent('#ansheet [data-cost]'),/這一章 0\/8 次 · 今天 0\/12 次/);
  await ok(sheet,'討論室（還沒有人說話）');
  await snap('angel-book-room-empty');

  // 兩位角色沿用真實作息。只在測試副本移動本機引擎的時鐘，
  // 將「都在休息」及「醒後交談」分開驗證，避免取決於 CI 執行的小時。
  const clock=await p.evaluateHandle(()=>{
    const app=YWVecMemApp, original=app.now, date=original.call(app);
    return {
      at(hour,minute,running=false){
        const instant=new Date(date).setHours(hour,minute,0,0), start=Date.now();
        app.now=()=>new Date(instant+(running?Date.now()-start:0));
      },
      restore(){app.now=original;}
    };
  });
  try {
    await clock.evaluate(c=>c.at(7,29));
    await f.click('#ansheet [data-bkr=ask]');
    await f.waitForFunction(()=>document.querySelector('#ansheet [data-wait]')?.hidden &&
      document.querySelector('#ansheet [data-note]')?.innerText.includes('沒有醒著的角色成員'));
    assert.equal(LLM.calls,0,'休息中的角色不呼叫模型');
    assert.equal((await db("SELECT COUNT(*) n FROM an_room_msgs WHERE room=? AND gen='ai'",rid))[0].n,0);
    assert.match(await f.textContent('#ansheet [data-cost]'),/這一章 0\/8 次 · 今天 0\/12 次/);
    console.log('✓ 讀書會 07:29 成員仍在休息，不發言、不占用額度');
    await clock.evaluate(c=>c.at(7,30,true));
    await f.click('#ansheet [data-bkr=ask]');
    await f.waitForFunction(()=>document.querySelectorAll('#ansheet .an-bk-room .an-lv-m').length>=2,null,{timeout:20000});
    const ai=await db("SELECT author, text, gen, basis FROM an_room_msgs WHERE room=? AND gen='ai'",rid);
    assert.ok(ai.length>=2 && ai.every(m=>m.gen==='ai'),'成員寫了心得：'+JSON.stringify(ai));
    assert.ok(ai.every(m=>{ const b=JSON.parse(m.basis||'{}'); return Array.isArray(b.facts) && b.facts.some(x=>/《燈塔與貓》「第一章 出發」/.test(x)) && b.facts.some(x=>/讀書會「《燈塔與貓》讀書會」的成員/.test(x)); }),'每一句都附根據（哪一章的哪段摘錄、讀書會的成員）：'+JSON.stringify(ai.map(m=>m.basis)));
    assert.deepEqual(ai.map(m=>m.author).sort(),pick.map(a=>a.id).sort(),'說話的是讀書會的角色成員');
    const ui=await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-bk-room .an-lv-m:not(.mine)')].map(m=>({gen:m.querySelector('.an-gen')?.textContent||'',why:m.querySelector('.an-lv-meta')?.innerText||''})));
    assert.ok(ui.length>=2 && ui.every(x=>x.gen==='AI 生成' && /《燈塔與貓》/.test(x.why)),'畫面上每一句標「AI 生成」並寫出根據：'+JSON.stringify(ui));
    assert.ok(LLM.sys.every(s=>s.indexOf('第二章')<0 && s.indexOf('回去的路上')<0),'模型只讀到這一章的摘錄（沒有後面的章節）');
    assert.ok(LLM.sys.every(s=>!/[他她]/.test(s.split('\n帳號：')[0].replace(/其他/g,''))),'提示的規則段沒有他／她');
    assert.match(await f.textContent('#ansheet [data-cost]'),/這一章 1\/8 次 · 今天 1\/12 次/);
    await ok(sheet,'討論室（成員說了話）');
    await snap('angel-book-room');

    // 你說一句：一位成員回你
    await f.fill('#an-bk-say','你們覺得釣魚的人在等什麼？');
    await f.click('#ansheet [data-bkr=say]');
    await f.waitForFunction(()=>!!document.querySelector('#ansheet .an-bk-room .an-lv-re'),null,{timeout:20000});
    const re=(await db("SELECT author, ref, basis FROM an_room_msgs WHERE room=? AND gen='ai' AND ref IS NOT NULL",rid));
    assert.ok(re.length===1 && JSON.parse(re[0].basis).facts.some(x=>/你在讀書會說的話/.test(x)),'回你的那一句根據寫上「你在讀書會說的話」：'+JSON.stringify(re));
    await snap('angel-book-room-reply');

    // 寫到一半關掉：請求取消、一句都不寫、之後不再呼叫
    const n0=(await db("SELECT COUNT(*) n FROM an_room_msgs WHERE room=? AND gen='ai'",rid))[0].n, c0=LLM.calls;
    LLM.delay=2500;
    await wait(500);
    await f.click('#ansheet [data-bkr=ask]');
    await f.waitForFunction(()=>!document.querySelector('#ansheet [data-wait]')?.hidden);
    for(let i=0;i<40 && LLM.calls===c0;i++) await wait(100);
    assert.equal(LLM.calls,c0+1,'模型正在寫');
    await close();
    await wait(3500);
    assert.equal((await db("SELECT COUNT(*) n FROM an_room_msgs WHERE room=? AND gen='ai'",rid))[0].n,n0,'關掉之後一句都沒寫進去');
    assert.equal(LLM.calls,c0+1,'關掉之後沒有再呼叫模型');
    LLM.delay=0;
  } finally {
    await clock.evaluate(c=>c.restore());
    await clock.dispose();
  }

  // ---- 7 去讀這章：打開一起看書到那一章 ----
  await f.evaluate(id=>AN.openComm(id),b1.community);
  await f.waitForSelector(panel+' .an-bk-ch[data-no="3"] [data-bk=read]');
  const st1=await f.evaluate(sel=>document.querySelector(sel+' .an-bk-ch[data-no="2"]').innerText,panel);
  assert.match(st1,/AI 心得 \d+ 則/);
  await f.click(panel+' .an-bk-ch[data-no="3"] [data-bk=read]');
  rd=await frameOf('Read.html',()=>/燈塔與貓/.test(document.getElementById('rd-title')?.textContent||'') && sessionStorage.getItem('warmth.read.goto')===null);
  await wait(400);
  const at=await rd.evaluate(()=>{ const sc=document.querySelector('.rd-body'), ps=[...document.querySelectorAll('.rd-body p')], top=sc.getBoundingClientRect().top+document.querySelector('.rd-top').offsetHeight;
    const p=ps.find(x=>x.getBoundingClientRect().bottom>top+4); return p ? p.textContent.slice(0,12) : ''; });
  assert.match(at,/燈塔|第二章/,'一起看書打開到第二章：'+at);
  await shot(p,'angel-book-read-goto');
  await p.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  f=await frameOf('Angel.html',()=>!!window.AN);
  await wait(600);

  // ---- 8 平板 ----
  await p.setViewportSize({width:820,height:1180});
  await wait(900);
  await close();
  await f.evaluate(id=>AN.openComm(id),b1.community);
  await f.waitForSelector(panel+' .an-bk-ch');
  await ok(sheet,'平板讀書會分頁');
  await snap('angel-book-club-tablet');
  await f.click(panel+' .an-bk-ch[data-no="2"] [data-bk=room]');
  await f.waitForSelector('#ansheet .an-bk-room .an-lv-m');
  await ok(sheet,'平板討論室');
  await snap('angel-book-room-tablet');
  await close();
  await f.click('[data-a=tab][data-tab=comm]');
  await f.waitForSelector('#anmain .an-bk-sec .an-cl-row');
  assert.match(await f.evaluate(()=>document.querySelector('#anmain .an-bk-sec').innerText),/《燈塔與貓》讀書會/);
  await ok('#anmain','平板社群列表（讀書會）');
  await snap('angel-book-list-tablet');
  await p.setViewportSize({width:390,height:844});
  await wait(600);
  await p.unroute('**/'+host+'/**',route);
  console.log('✓ 讀書會：沒有書不能建立；一起看書「帶到讀書會」→ 建立；章節排程排進行事曆；我讀完了；討論室每一句 AI 生成附根據、只讀這一章的摘錄、關掉就停；去讀這章；手機和平板 44px、沒有橫向捲動');
  return f;
}
