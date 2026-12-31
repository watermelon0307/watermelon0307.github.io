// ROOM_CASE=inbox node tools/perf-test/chat-recovery.e2e.mjs
// Only the isolated SQLite fixture created by chat-recovery is used.
import assert from 'node:assert/strict';

export async function inbox(page,frame,baseline){
  const input=frame.locator('#wx-q');
  await input.waitFor({state:'visible'});
  await frame.waitForFunction(()=>WOS.instance()?.__live?.keyOfConv?.room_20);
  await input.focus();
  const result=await frame.evaluate(async baseline=>{
    const field=document.getElementById('wx-q'),root=WOS.root(),api=WOS.api;
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const until=async(test,reason)=>{
      const limit=performance.now()+10000;
      while(!test()){
        if(performance.now()>limit)throw Error('Timed out '+reason);
        await wait(15);
      }
    };
    const seen=[], calls=[];
    const hits=()=>root.querySelectorAll('.wx-sres [data-wx=q-open]');
    const groups=()=>root.querySelectorAll('.wx-sgrp');
    const submit=(q,enter=true)=>{
      field.value=q;field.dispatchEvent(new Event('input',{bubbles:true}));
      if(enter)for(let i=0;i<3;i++)
        field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    };
    let hold,fail=false;
    WOS.api=async(path,opts)=>{
      if(path!=='/api/chat/previews'&&!path.includes('/search?'))return api(path,opts);
      const c={signal:opts?.signal,version:opts?.body?.v,count:opts?.body?.rooms?.length,
        expand:!!opts?.body?.expand};
      calls.push(c);
      if(fail){fail=false;throw Error('fixture failure');}
      const result=await api(path,opts);
      if(hold){const block=hold;hold=null;block.ready();await block.pending;}
      return result;
    };
    try{
      for(let i=0;i<3;i++){
        for(const [q,count] of [['號訊息',60],['第 7 間 · 38 號',1],['清晨的小船',0]]){
          const start=performance.now(),before=calls.length;
          const done=new Promise((resolve,reject)=>{
            const observer=new MutationObserver(()=>{
              if(calls.length===before||!root.querySelector('.wx-sres')||root.querySelector('.wx-snote'))return;
              if(hits().length===count && (count||root.querySelector('.wx-sres .wx-empty'))){
                observer.disconnect();clearTimeout(timer);resolve(performance.now()-start);
              }
            });
            const timer=setTimeout(()=>{observer.disconnect();reject(Error('Result count '+hits().length+' groups '+groups().length+' expected '+count+' calls '+(calls.length-before)));},17000);
            observer.observe(root.querySelector('.wx-sbox').parentElement,{childList:true,subtree:true});
          });
          submit(q);
          seen.push({ms:+(await done).toFixed(1),requests:calls.length-before});
          if(document.activeElement!==field)throw Error('Search lost input focus');
        }
      }
      if(baseline)return seen;
      if(calls.length!==9||calls.some(c=>c.count!==20||c.version!==2||!c.signal))
        throw Error('Repeated per-room request or missing signal');
      submit('號訊息');
      await until(()=>groups().length===20,'grouped');
      const more=root.querySelector('.wx-sgrp [data-wx=q-more]');
      more.click();more.click();
      await until(()=>hits().length===107,'more');
      if(calls.length!==11||calls[10].count!==1||!calls[10].expand)
        throw Error('Unexpected expansion');
      const seq=[...groups()[0].querySelectorAll('[data-wx=q-open]')].map(b=>Number(b.dataset.sid.split('_').at(-1)));
      if(seq.length!==50||seq.some((n,i)=>n!==150-i))throw Error('Result order');
      const before=calls.length;
      field.dispatchEvent(new Event('compositionstart',{bubbles:true}));
      submit('還沒有輸入完成');
      await wait(280);
      if(calls.length!==before||hits().length)throw Error('Search during composition');
      field.value='第 4 間 · 32 號';
      field.dispatchEvent(new Event('compositionend',{bubbles:true}));
      await until(()=>hits().length===1,'compositionend');
      if(calls.length!==before+1 || hits()[0].dataset.sid!=='read_4_32')throw Error('IME committed twice');
      let release,start;
      const ready=new Promise(r=>start=r);
      hold={ready:start,pending:new Promise(r=>release=r)};
      submit('第 6 間 · 35 號');
      await ready;
      const stale=calls.at(-1);
      submit('第 8 間 · 39 號');
      await until(()=>hits()[0]?.dataset.sid==='read_8_39','next');
      release();await wait(45);
      if(!stale.signal.aborted||hits()[0]?.dataset.sid!=='read_8_39')throw Error('Stale preview');
      const parked=calls.at(-1);
      WOS.chatTab('contacts');
      if(!parked.signal.aborted || hits().length || field.value!=='第 8 間 · 39 號')throw Error('Hidden pane');
      WOS.chatTab('inbox');
      await until(()=>hits()[0]?.dataset.sid==='read_8_39','resume');
      field.dispatchEvent(new Event('compositionstart',{bubbles:true}));
      submit('尚未提交的輸入');
      WOS.chatTab('contacts');
      WOS.chatTab('inbox');
      // A parked WebView can omit compositionend entirely.
      await until(()=>field.value==='第 8 間 · 39 號' && hits()[0]?.dataset.sid==='read_8_39','composition cancelled');
      const normal=calls.length;
      submit('晴'.repeat(60)+'天');
      if(calls.length!==normal||!root.querySelector('.wx-empty[role=status]')?.textContent.includes('60')||hits().length)
        throw Error('Overlong query returned prefix hits');
      submit('🌊'.repeat(60));
      await until(()=>root.querySelector('.wx-empty') && calls.length===normal+1,'complete code points');
      fail=true;
      submit('第 2 間 · 23 號');
      await until(()=>root.querySelector('[data-wx=q-retry]'),'failure');
      root.querySelector('[data-wx=q-retry]').click();
      await until(()=>hits()[0]?.dataset.sid==='read_2_23','retry');
      submit('');
      if(root.querySelector('.wx-sres'))throw Error('Results after clear');
      return seen;
    } finally{WOS.api=api;}
  },baseline);
  console.log('Inbox preview',JSON.stringify(result));
  assert.equal(result.length,9);
  if(baseline)return result;
  assert.ok(result.every(r=>r.requests===1));
  const checks=await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,t=now().getTime();
    const pair=i=>['room_'+i,'reader_'+i],rooms=Array.from({length:20},(_,i)=>pair(i+1));
    const call=async(args={})=>{
      const r=await fetch('/api/chat/previews',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({v:2,rooms,q:'海邊',kind:'',...args})});
      if(!r.headers.get('Cache-Control')?.includes('no-store'))throw Error('Missing no-store');
      return [r.status,await r.json()];
    };
    db.tx(()=>{
      // A long room with no hits must not fail every other conversation
      // in this request. Exercise both the paged SQL index and expansion.
      for(let n=1;n<=850;n++)db.run(
        'INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)',
        'paged_'+n,'room_20','reader_20','text',n===7?'早期內容':'沿途風景','{}',t+n);
      const put=(n,kind,content,meta,delta=n)=>{
        db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)',
          'grouped_'+n,'room_'+n,'reader_'+n,kind,content,JSON.stringify(meta),t+delta);
      };
      put(1,'text','private_body',{files:[{name:'海邊清單',url:'private_url'}],caption:'記事'});
      put(2,'image','private_file',{caption:'海邊相片',ocr:'private_ocr'});
      put(3,'voice','', {transcript:'海邊散步',audio:{url:'private_sound'}});
      put(4,'action','', {action:{type:'music',title:'海邊印象',artist:'海風',id:'private_key'}});
      put(5,'sticker','private_sticker',{sticker:{name:'海邊的樹',url:'private_url'}});
      put(6,'text','海邊',{hidden:true});
      put(7,'text','海邊',{recalled:true});
      put(8,'text','海邊',{});
      put(9,'text','海邊',{});
      put(10,'text','海邊',{});
      put(11,'text','海邊',{});
      put(12,'text','海邊',{});
      put(13,'text','海邊',{});
      put(14,'text','海邊',{});
      put(15,'text','普通訊息',{private_note:'海邊'});
      put(16,'text','海邊',{});
      db.run("UPDATE conversations SET settings=? WHERE id='room_8'",JSON.stringify({locked:true}));
      db.run("UPDATE conversations SET settings=? WHERE id='room_9'",JSON.stringify({sealAt:t+11}));
      db.run("UPDATE characters SET data=? WHERE id='reader_10'",JSON.stringify({rel:{hidden:true}}));
      db.run("UPDATE messages SET sender='reader_12' WHERE id='grouped_11'");
      db.run("UPDATE messages SET deleted_at=? WHERE id='grouped_12'",t);
      db.run("UPDATE conversations SET settings=? WHERE id='room_13'",JSON.stringify({archived:true}));
      db.run("UPDATE messages SET meta='{' WHERE id='grouped_14'");
      db.run("UPDATE messages SET sender='system' WHERE id='grouped_16'");
    });
    await __yuwenLocal.flush();
    const rev=db.raw.readRevision;
    const [zero,empty]=await call({q:'沒有這個關鍵字'});
    const [early,older]=await call({q:'早期內容'});
    const [many,expanded]=await call({q:'沿途風景',rooms:[pair(20)],expand:true});
    if(zero!==200||empty.groups?.length!==0||early!==200||older.groups?.length!==1||
       older.groups[0].hits[0].id!=='paged_7'||many!==200||expanded.groups[0]?.hits.length!==50||
       !expanded.groups[0]?.capped||expanded.groups[0].hits.at(-1).id!=='paged_801')
      throw Error('Paged inbox group shape '+[zero,early,many]);
    const [code,payload]=await call();
    const invalid=[];
    for(const arg of [{rooms:[]},{rooms:Array(33).fill(pair(1))},{expand:true},{expand:1},{q:''},{kind:'text'},{after:0},{seed:'no'}])
      invalid.push((await call(arg))[0]);
    const groups=payload.groups||[];
    return {code,ids:groups.map(g=>g.hits[0].id),valid:groups.every(g=>g.total===1&&!g.capped&&g.hits[0].text.includes('海邊')),
      clean:!JSON.stringify(payload).includes('private_'),unchanged:db.raw.readRevision===rev,invalid};
  });
  assert.deepEqual(checks,{code:200,ids:[1,2,3,4,5].map(i=>'grouped_'+i),valid:true,clean:true,unchanged:true,invalid:Array(8).fill(400)});
  await (await import('./search-inbox-small.mjs')).compareSmallRooms(page);
  // Reopen an imported row through the actual result and bubble. A byte
  // count bug used to hide the suffix even when SQLite still held it.
  await page.evaluate(async()=>{
    YWVecMemApp.db.run("UPDATE messages SET content='保留開頭'||char(0)||content WHERE id='read_7_38'");
    await __yuwenLocal.flush();
  });
  await input.fill('第 7 間 · 38 號');await input.press('Enter');
  const hit=frame.locator('[data-wx=q-open][data-sid=read_7_38]');
  assert.match(await hit.textContent(),/第 7 間 · 38 號/);
  await hit.click();
  await frame.waitForFunction(()=>{
    const inst=WOS.instance(),row=inst.state.threads?.[inst.state.who]?.find(row=>row.sid==='read_7_38');
    return inst.__viewingConv?.()==='room_7' && row && !!document.querySelector('[data-xmid="'+CSS.escape(row.id)+'"]');
  },null,{timeout:15000});
  assert.equal(await frame.locator('.wx-sres').count(),0);
  const bubble=frame.locator('#msglist .xp-bub[data-xmid]').filter({hasText:'保留開頭'}).first();
  await bubble.waitFor({state:'visible'});
  assert.match(await bubble.textContent(),/第 7 間 · 38 號訊息/);
  console.log('✓ inbox grouped reads, IME, cancellation, retry, no private metadata, read-only access and exact older message');
  return result;
}

// Bounded reads on a large live list using temporary data only.
export async function inboxMany(page,frame){
  const input=frame.locator('#wx-q');
  await input.waitFor({state:'visible'});
  await frame.waitForFunction(()=>Object.keys(WOS.instance().__live?.convOf||{}).length>=70);
  const result=await frame.evaluate(async()=>{
    const field=document.getElementById('wx-q'),root=WOS.root(),api=WOS.api;
    const batches=[],limits=[],labels=[];
    let defer,paused,returned,withhold,firstButton,laterRoom,checkLate;
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const until=async(test,why)=>{
      const end=performance.now()+15000;
      while(!test()){
        if(performance.now()>=end)throw Error(why+' — '+groups().length+' groups, '+batches.length+' calls');
        await wait(20);
      }
    };
    const groups=()=>root.querySelectorAll('.wx-sgrp');
    const enter=q=>{
      field.value=q;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    };
    const next=()=>root.querySelector('[data-wx=q-next]');
    const settled=()=>root.querySelector('.wx-sres[aria-busy=false]');
    const langs=['zh-Hant','zh-Hans','ja','ko','en'],lang=WarmthI18n.lang();
    WOS.api=async(path,options)=>{
      if(path!=='/api/chat/previews')return api(path,options);
      const size=options.body.rooms.length;
      if(!size||size>32||options.body.v!==2)throw Error('Not a limited read');
      batches.push(size);
      if(batches.length===2){
        laterRoom=options.body.rooms[0][0].replace('room_','');
        firstButton=root.querySelector('.wx-sres [data-wx=q-open]');
        firstButton?.focus({preventScroll:true});
      }
      if(checkLate && size<32){
        const first=root.querySelector('.wx-sres [data-wx=q-open]');
        checkLate=first?.dataset.sid==='read_'+laterRoom+'_42' && !settled()?'shown':'missing';
      }
      const data=await api(path,options);
      if(data.groups.some(g=>g.hits.length>3))throw Error('Too many excerpts returned');
      if(defer){paused=options.signal;defer=false;await withhold;}
      return data;
    };
    try{
      enter('第');
      await until(()=>settled()&&groups().length===24&&next(),'First page');
      if(!firstButton || firstButton!==root.querySelector('.wx-sres [data-wx=q-open]'))
        throw Error('Replaced identical visible results');
      if(root.querySelector('[data-wx-matches]')?.textContent!=='3500+')
        throw Error('Final match count');
      limits.push(groups().length);
      next().focus({preventScroll:true});
      next().click();limits.push(groups().length);
      if(document.activeElement!==groups()[24]?.querySelector('[data-wx=q-open]'))throw Error('Keyboard paging lost focus');
      next().click();limits.push(groups().length);
      if(next())throw Error('Extra result page');
      const last=groups()[69].querySelector('[data-wx=q-open]');
      if(!last || !last.querySelector('mark'))throw Error('Lost last match');
      // Scroll a real skipped card into view, not just its placeholder.
      const viewport=last.closest('.wx-scroll');
      const reveal=async el=>{
        el.scrollIntoView({block:'center',behavior:'instant'});
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        el.scrollIntoView({block:'nearest',behavior:'instant'});
        await new Promise(r=>requestAnimationFrame(r));
        const b=el.getBoundingClientRect(),v=viewport.getBoundingClientRect();
        if(b.height<10||b.width<10||b.top>v.bottom||b.bottom<v.top)throw Error('Unreachable card');
      };
      await reveal(last);
      if(viewport.scrollTop<100 || groups()[0].querySelector('[data-wx=q-open]')!==firstButton)
        throw Error('Paging replaced earlier matches');
      await reveal(firstButton);
      viewport.scrollTop=0;
      const slots=batches.slice();
      if(!slots.every((size,i)=>i>=2||size===32)||slots.length!==3)
        throw Error('Expected exactly three bounded requests, got '+slots.join(','));
      // Cut an in-flight page short. A late result must not schedule its tail.
      withhold=new Promise(r=>returned=r);
      defer=true;enter('第 6 間 · 57');
      await until(()=>paused,'First page in flight');
      enter('');
      returned();await wait(150);
      if(!paused.aborted||batches.length!==4||groups().length)throw Error('Excess work after cancellation');
      checkLate=true;
      enter('第 '+laterRoom+' 間 · 42 號');
      await until(()=>settled()&&groups().length===1,'Later batch');
      if(checkLate!=='shown')throw Error('Did not show first available hits');
      checkLate=false;
      for(const code of langs){
        WarmthI18n.setLang(code);
        enter('不存在的結果'+code);
        await until(()=>settled()&&root.querySelector('.wx-sres .wx-empty'),'Locale');
        const text=root.querySelector('.wx-sres .wx-empty').textContent;
        if(!text.includes('不存在的結果'+code))throw Error('Placeholder not filled');
        labels.push(text.replace('不存在的結果'+code,''));
      }
      if(new Set(labels).size!==5)throw Error('Missing translation');
      WarmthI18n.setLang(lang);
      enter('第 8 間 · 53 號');
      await until(()=>settled()&&groups().length===1,'Before profile change');
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const snap=top.WarmthFluid.snapshot();
      if(!snap['search-inbox']?.n||/不存在的結果|read_8_53|room_8|reader_8/.test(JSON.stringify(snap)))
        throw Error('Missing or identifying metric');
      // Access changes in another app need not emit a chat UI event.
      // Remove the stale groups before the next paint, including a
      // previously authorized response that arrives after revocation.
      const db=top.YWVecMemApp.db;
      const change=(sql,...args)=>db.run(sql,...args);
      const frame=()=>new Promise(done=>requestAnimationFrame(()=>done()));
      const none=()=>settled()&&!groups().length&&root.querySelector('.wx-sres .wx-empty');
      change("UPDATE characters SET data=json_set(data,'$.rel.hidden',1) WHERE id='reader_8'");
      await frame();
      if(groups().length)throw Error('Character hidden but excerpt retained');
      await until(none,'After character privacy change');
      change("UPDATE characters SET data=json_remove(data,'$.rel.hidden') WHERE id='reader_8'");
      await until(()=>settled()&&groups().length===1,'Unhidden result');
      change("UPDATE messages SET meta=json_set(COALESCE(meta,'{}'),'$.recalled',1) WHERE id='read_8_53'");
      await frame();
      if(groups().length)throw Error('Recalled message retained');
      await until(none,'After recall without app event');
      enter('');
      withhold=new Promise(r=>returned=r);
      paused=null;defer=true;enter('第 7 間 · 64 號');
      await until(()=>paused,'Before room seal');
      change("UPDATE conversations SET settings=? WHERE id='room_7'",JSON.stringify({sealAt:top.YWVecMemApp.now().getTime()+86400000}));
      returned();
      await frame();
      if(!paused.aborted || groups().length)throw Error('Accepted stale authorization');
      await until(none,'After room seal');
      enter('第 9 間 · 56 號');
      await until(()=>settled()&&groups().length===1,'Fresh result before profile change');
      top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'other_fixture'}}));
      if(field.value||groups().length||root.querySelector('.wx-sres'))throw Error('Old profile retained');
      if(db.raw.inboxObservers?.size)throw Error('Profile observer retained');
      return {limits,slots,languages:labels.length};
    }finally{
      if(returned)returned();
      WOS.api=api;
    }
  });
  assert.deepEqual(result.limits,[24,48,70]);
  assert.equal(result.languages,5);
  console.log('✓ visible group limit, cancel between pages, profile reset and anonymous metrics',result);
  return result;
}
