import assert from 'node:assert/strict';

export async function verifyAffection(page,frame,openMain,baseline) {
  const status=()=>frame.evaluate(()=>{
    const i=WOS.instance(), k=i.state.who, a=i.renderVals().af;
    return {p:i.state.aff[k],today:a.msgs,side:i.state.side,header:document.querySelector('.cr-aff')?.textContent.trim(),
      days:a.days,lv:a.lv,val:a.val,total:a.total,log:(i.state.alog[k]||[]).map(x=>x.n)};
  });
  // The opening 150 rows are from the character. Only my real messages count.
  await page.evaluate(()=>{
    const {db,now}=YWVecMemApp;
    const at=offset=>{const d=new Date(now()); d.setDate(d.getDate()+offset);d.setHours(12,0,0,0);return d.getTime();};
    const add=(key,room,day,meta={},kind='text',deleted=null)=>db.run(
      "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at) VALUES(?,?,'user',?,'test',?,?,?)",
      key,'room_'+room,kind,JSON.stringify(meta),day===0?now().getTime():at(day),deleted);
    db.tx(()=>{
      for(let i=0;i<8;i++)add('today_'+i,1,0);
      add('yesterday',1,-1);
      add('yesterday_again',1,-1,{},'sticker');
      add('voice',1,-18,{},'voice');
      add('photo',1,-87,{},'image');
      for(const [i,flag] of ['manual','imported','rejected','recalled','branchCopy','flowCommand','error'].entries())
        add('skip_'+i,1,-30-i,{[flag]:true});
      add('deleted',1,-24,{},'text',at(-22));
      add('action',1,-25,{},'action');
      add('other',2,-2);
    });
    localStorage.setItem('warmth.aff.reader_2',JSON.stringify({p:99,log:[{n:3,why:'通話',at:at(-5)}]}));
  });
  const enter=async n=>{
    await frame.evaluate(n=>WOS.instance().__openConv('room_'+n),n);
    await frame.waitForFunction(n=>WOS.instance().__viewingConv()==='room_'+n,n);
  };
  const waitFor=async(p,today)=>frame.waitForFunction(({p,today})=>{
    const i=WOS.instance(), k=i.state.who;
    return i.state.aff[k]===p && i.state.today[k]===today && !i.affTip(k).includes('核對中');
  },{p,today});
  const panel=async()=>{
    await frame.locator('.cr-aff').click();
    await frame.waitForFunction(()=>WOS.instance().state.side);
  };
  const close=async()=>frame.locator('#sidep .mn-bk').click();
  await enter(1);
  if(!baseline) await waitFor(4,8);
  await panel();
  if(baseline){ console.log('Eight sent today across four conversation days',await status());return; }
  const restored=await status();
  console.log('Affection restored',JSON.stringify(restored));
  assert.equal(restored.header,'4');
  assert.deepEqual(restored.log,[1,1,1,1]);
  // WebKit can apply visibility a frame after side=true. Read the label once the card is on screen.
  await frame.waitForFunction(()=>{
    const card=document.querySelector('#sidep .afc'),rect=card.getBoundingClientRect();
    return document.getElementById('sidep').getBoundingClientRect().left<1 &&
      card.contains(document.elementFromPoint(rect.right-22,rect.top+20));
  });
  assert.match(await frame.locator('#sidep .af-rule').innerText(),/今日已[計计]入/);
  if(process.env.AFF_SHOTS) {
    await page.screenshot({path:process.env.AFF_SHOTS+'/affection.png',animations:'disabled'});
  }
  await close();
  await enter(2);
  await waitFor(100,0);
  const legacy=await status();
  console.log('Legacy + earned day',JSON.stringify(legacy));
  assert.deepEqual(legacy.log,[1,3]);
  assert.equal(legacy.lv,1);
  assert.equal(legacy.val,0);
  assert.equal(legacy.header,'100');
  await enter(3);
  await waitFor(0,0);
  // Use the real composer and on-device API. The local fixture cannot reach an external model.
  // Hold the response past the event. Once the event's count has arrived,
  // an acknowledgement of that same ID must not scan the message history again.
  await frame.evaluate(()=>{
    const api=WOS.api,gate=Promise.withResolvers();
    window.releaseAck=gate.resolve;
    window.finishScan=()=>{ WOS.api=api; return receiptReads; };
    window.receiptReads=0;
    window.ackDone=false;
    WOS.api=async function(url,opts){
      if(url.startsWith('/api/conversations/room_3/days?view=affection'))receiptReads++;
      const response=await api.call(this,url,opts);
      if(url==='/api/conversations/room_3/messages' && opts?.body?.text==='測試一'){
        await gate.promise;
        setTimeout(()=>{window.ackDone=true;},0);
      }
      return response;
    };
    WOS.instance().send('測試一');
  });
  await waitFor(1,1);
  await frame.evaluate(()=>releaseAck());
  await frame.waitForFunction(()=>ackDone);
  const scans=await frame.evaluate(()=>new Promise(r=>setTimeout(()=>r(finishScan()),0)));
  assert.equal(scans,1);
  await frame.evaluate(()=>WOS.instance().send('測試二'));
  await waitFor(1,2);
  await panel();
  await frame.waitForFunction(()=>Array.from(document.querySelectorAll('#sidep b')).some(b=>
    b.textContent.trim()==='2' && /今天已[發发]/.test(b.parentElement.textContent)));
  await close();
  const resp=await frame.evaluate(async()=>{
    const url='/api/conversations/room_3/messages';
    const body={text:'一次測試',operationId:'affection_test_0001'};
    const a=await WOS.api(url,{body}),b=await WOS.api(url,{body});
    return [a.id===b.id,!!b.dup];
  });
  assert.deepEqual(resp,[true,true]);
  await waitFor(1,3);
  const after=await status();
  assert.deepEqual(after.log,[1]);
  console.log('Same day and replay',JSON.stringify(after));
  await enter(4);
  await waitFor(0,0);
  await frame.evaluate(()=>{
    const send=WOS.api;
    WOS.api=(url,opts)=>url.endsWith('/room_4/messages') && opts?.body
      ? Promise.reject(Error('offline')) : send(url,opts);
    WOS.instance().send('斷線');
    WOS.api=send;
  });
  await frame.waitForFunction(()=>{const i=WOS.instance();return i.state.threads[i.state.who].some(m=>m.failBody);});
  assert.equal((await status()).p,0);
  assert.equal((await status()).today,0);
  await frame.evaluate(()=>{
    const i=WOS.instance(),k=i.state.who;
    return i.__resend(k,i.state.threads[k].find(m=>m.failBody).id);
  });
  await waitFor(1,1);
  await enter(1);
  await waitFor(4,8);
  // More than two index pages with identical timestamps and a partial
  // last page. Include leading/imported rows and another timestamp after it.
  const crowded=await frame.evaluate(async()=>{
    const {db,now}=top.YWVecMemApp;
    const stamp=new Date(now()); stamp.setHours(11,0,0,0);
    const url='/api/conversations/room_8/days?view=affection&today=1';
    db.run(`WITH RECURSIVE n(v) AS (VALUES(0) UNION ALL SELECT v+1 FROM n WHERE v<6144)
      INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at)
      SELECT 'tie_'||v,'room_8','user','text','test',CASE WHEN v<4096 THEN '{"imported":true}' ELSE '{}' END,
        ?+CASE WHEN v=6144 THEN 1 ELSE 0 END FROM n`,+stamp);
    const get=db.get;
    let scanned=0;
    db.get=function(sql,...args){
      if (args[0]==='room_8' && /FROM messages m/.test(sql)) scanned++;
      return get.apply(this,arguments);
    };
    try {
      const small=await WOS.api(url+'&preview=1'), exact=await WOS.api(url);
      const reads=scanned;
      db.run("UPDATE messages SET content=? WHERE id=?","unrelated","read_9_1");
      const repeat=await WOS.api(url);
      const more=scanned-reads;
      db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({recalled:true}),"tie_4096");
      const recalled=await WOS.api(url);
      db.run("DELETE FROM messages WHERE id=?","tie_6144");
      const removed=await WOS.api(url);
      return {first:small.days[0]-stamp,preview:small.today,totals:[exact.today,repeat.today,recalled.today,removed.today],
        paged:reads>2,additional:more};
    } finally { db.get=get; }
  });
  assert.deepEqual(crowded,{first:0,preview:null,totals:[2049,2049,2048,2047],paged:true,additional:0});
  // The closed thread still needs the earliest eligible date. It must
  // never count excluded rows against its bound, or show a partial total.
  const busy=await frame.evaluate(async()=>{
    const {db,now}=top.YWVecMemApp, d=new Date(now());
    d.setHours(12,0,0,0);
    const url='/api/conversations/room_7/days?view=affection';
    const preview=()=>WOS.api(url+'&preview=1');
    db.tx(()=>{
      for(let n=0;n<150;n++) db.run(
        "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'room_7','user','text','sample',?,?)",
        'ignore_'+n,['{"branchCopy":true}','{"imported":2}','{"visit":"1"}','{"error":1}','{'][n%5],+d-150+n);
      db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES ('busy_turn','room_7',1,2,?)",+d);
      db.run("INSERT INTO messages(id,conversation_id,turn_id,sender,kind,content,created_at) VALUES ('alternative','room_7','busy_turn','user','voice','sample',?)",+d-1);
      for(let n=0;n<64;n++) db.run(
        "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'room_7','user','image','sample',?,?)",
        'busy_'+n,n%2?'{"recalled":false}':'{}',+d+n);
    });
    const small=await preview();
    db.run("UPDATE turns SET active_variant=0 WHERE id='busy_turn'");
    const pending=await preview();
    const exact=await WOS.api(url);
    db.run(`WITH RECURSIVE n(value) AS (VALUES(0) UNION ALL SELECT value+1 FROM n WHERE value<995)
      INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at)
      SELECT 'dense_'||value,'room_7','user','text','test','{}',?+value FROM n`, +d+64);
    return [small.today, small.days[0]-d, pending.today, pending.days[0]-d, exact.today, exact.days[0]-d];
  });
  assert.deepEqual(busy,[64,0,null,-1,65,-1]);
  await enter(7);
  await waitFor(1,null);
  assert.equal((await status()).today,'…');
  await panel();
  await waitFor(1,1061);
  assert.equal((await status()).today,1061);
  await close();
  await enter(1);
  await waitFor(4,8);
  console.log('Dense day and active variants verified. Closed thread defers total until requested.');
  // An old message outside the visible page is enough. Jump across a year
  // of days without reading the text or counting any copied branch twice.
  const stats=await frame.evaluate(async()=>{
    const app=top.YWVecMemApp, db=app.db, now=app.now();
    const first=new Date(now);first.setHours(0,0,0,0);
    const last=new Date(first);last.setDate(last.getDate()-1);last.setHours(12);
    db.run(`WITH RECURSIVE n(value) AS (VALUES(0) UNION ALL SELECT value+1 FROM n WHERE value<9999)
      INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at)
      SELECT 'older_'||value,'room_5','user','text','test','{}',?-CAST(value/25 AS INTEGER)*86400000-value FROM n`,+last);
    const url='/api/conversations/room_5/days?view=affection';
    const a=performance.now(),full=await WOS.api(url),b=performance.now(),one=await WOS.api(url+'&today=1');
    const result={history:full.days.length,today:one.today,historyMs:Math.round(b-a),todayMs:Math.round(performance.now()-b)};
    // Verify the active profile's local midnight including the exact boundary.
    for (let i=-1;i<=0;i++)db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?, 'room_6','user','text','test','{}',?)",'boundary_'+i,+first+i);
    const midnight=await WOS.api('/api/conversations/room_6/days?view=affection');
    return {...result,dates:midnight.days.length,current:midnight.today};
  });
  console.log('10,000 messages, 400 dates and midnight',stats);
  assert.equal(stats.history,400);
  assert.equal(stats.today,0);
  assert.equal(stats.dates,2);
  assert.equal(stats.current,1);
  // Home can recover the most recent character even before the chat has been opened.
  await page.evaluate(()=>{
    YWVecMemApp.db.run("UPDATE conversations SET last_message_at=? WHERE id='room_6'",Date.now()+3600000);
    WarmthOS.home();
  });
  const home=page.frames().find(f=>f.url().includes('Home.dc.html'));
  await home.waitForFunction(()=>!!window.WOS?.instance()?.wMk);
  await home.evaluate(()=>{
    const i=WOS.instance();
    i.setState({wl:[i.wMk('aff','m',0,'aff')]});
  });
  await home.waitForFunction(()=>WOS.instance().wosAff?.id==='reader_6' && WOS.instance().wosAff?.p===2);
  console.log('Home widget backfilled two days, including the midnight boundary.');
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp && window.WarmthOS?.nav,null,{timeout:45000});
  frame=await openMain();
  for(const [n,p,today] of [[1,4,8],[2,100,0],[3,1,3],[4,1,1],[6,2,1]]) {
    await enter(n);
    await waitFor(p,today);
    assert.equal((await status()).p,p);
  }
  console.log('Failed send, retry, account records and reload preserved. Five conversations independent.');
}
