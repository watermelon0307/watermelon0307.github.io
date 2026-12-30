// ROOM_CASE=many node tools/perf-test/chat-recovery.e2e.mjs
// Same twenty conversation fixture and real drawer on either release.
// No session, contact, query or transcript from outside the fixture.
import assert from 'node:assert/strict';

export async function verifyMany(page,frame,baseline){
  await frame.waitForFunction(()=>typeof WOS.instance()?.__xmSearch==='function');
  const timing=await frame.evaluate(async baseline=>{
    const inst=WOS.instance(),api=WOS.api, calls=[];
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    let delay,notify;
    WOS.api=async (path,options)=>{
      if(path!=='/api/chat/previews'&&!path.includes('/search?'))return api(path,options);
      calls.push({group:path==='/api/chat/previews',signal:options?.signal});
      const result=await api(path,options);
      if(delay){const gate=delay;delay=null;notify();await gate;}
      return result;
    };
    const rows=[];
    try{
      inst.__xmSearch('');
      const sheet=inst.__xmApi.sheet();
      const field=sheet.querySelector('[data-in="q"]'), button=sheet.querySelector('[data-xm=go]');
      const box=sheet.querySelector('.xm-results');
      const type=q=>{field.value=q;field.dispatchEvent(new Event('input',{bubbles:true}));};
      const submit=async (q,n)=>{
        type(q);
        const start=performance.now(),before=calls.length;
        const shown=new Promise((resolve,reject)=>{
          const watch=new MutationObserver(()=>{
            if(box.querySelector('.xm-count,.xm-retry') || box.textContent.includes('沒有找到')){
              watch.disconnect();clearTimeout(timer);resolve(performance.now()-start);
            }
          });
          const timer=setTimeout(()=>{watch.disconnect();reject(Error('Search did not settle'));},20000);
          watch.observe(box,{childList:true,subtree:true});
        });
        button.click();button.click();
        field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
        const ms=await shown;
        const ids=[...box.querySelectorAll('.xm-hit')].map(el=>el.dataset.sid);
        if(ids.length!==n || new Set(ids).size!==n || box.querySelector('.xm-retry'))
          throw Error('Unexpected preview count '+ids.length+' '+box.querySelector('p')?.textContent);
        rows.push({ms:+ms.toFixed(1),requests:calls.length-before});
        return ids;
      };
      for (let i=0;i<3;i++) {
        const ids=await submit('號訊息',60);
        const times=ids.map(id=>Number(id.split('_').at(-1)));
        if(!times.every((x,j)=>x===150-Math.floor(j/20)))throw Error('Unexpected newest-first order');
        const rare=await submit('第 7 間 · 38 號',1);
        if(rare[0]!=='read_7_38')throw Error('Wrong room');
        await submit('清晨的小船',0);
      }
      if(!baseline){
        if(!calls.every(call=>call.group&&call.signal) || calls.length!==rows.length)throw Error('Duplicate request');
        let resume;
        delay=new Promise(r=>resume=r);
        const completed=new Promise(r=>notify=r);
        type('第 5 間 · 32 號');button.click();
        let timer;
        try{
          await Promise.race([completed,new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(Error('No batch in flight')),12000);
          })]);
        }finally{clearTimeout(timer);}
        const pending=calls.at(-1);
        const fresh=await submit('第 9 間 · 36 號',1);
        resume();await wait(50);
        if(!pending.signal.aborted || fresh[0]!=='read_9_36' ||
          box.querySelector('.xm-hit')?.dataset.sid!==fresh[0])throw Error('Stale room painted');
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const keep=field.value;
        dispatchEvent(new CustomEvent('wos:park'));
        try{
          if(box.childElementCount || field.value!==keep)throw Error('Parked search kept its private preview or lost the query');
        }finally{
          // bridge.js deliberately suspends frame callbacks while parked.
          dispatchEvent(new CustomEvent('wos:unpark'));
        }
      }
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      return rows;
    }finally{
      inst.__xmApi.closeSheet(true);
      WOS.api=api;
    }
  },baseline);
  console.log('Chat drawer',JSON.stringify(timing));
  assert.equal(timing.length,baseline?9:10);
  if(baseline)return timing;
  assert.ok(timing.every(row=>row.requests===1));
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const call=async (body,signal)=>{
      const res=await fetch('/api/chat/previews',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!/private/.test(res.headers.get('Cache-Control'))||!res.headers.get('Cache-Control').includes('no-store'))
        throw Error('Preview was cacheable');
      return [res.status,await res.json()];
    };
    const pair=n=>['room_'+n,'reader_'+n];
    const rooms=Array.from({length:20},(_,i)=>pair(i+1));
    const request={v:1,rooms,q:'僅測試',kind:''};
    const state=WarmthFluid.snapshot();
    // A single room can own the whole top 60. The normal conversation
    // API has its own 50-line limit. SQL must not apply that here.
    const [same,one]=await call({...request,q:'第 1 間 · '});
    if(same!==200 || one.failed || one.hits.length!==60 ||
        one.hits.some((h,i)=>h.slot!==0 || h.id!=='read_1_'+(150-i)))
      throw Error('One room should supply all sixty previews');
    const stamp=db.get('SELECT created_at FROM messages WHERE id=?','read_1_150').created_at+50;
    // Compare against a stable sort over visible fixture rows. Exercise
    // a buried cutoff, a 384-row tie, a newer item in the last slot,
    // reversal of slot order, a seal and an ineligible primary room.
    const choices=[];
    db.tx(()=>{
      for(let n=1;n<=4;n++){
        for(let i=0;i<870;i++){
          const at=stamp-2000+(n===1?100:n===2?i<450?90:100:n===3?i<399?101:50:i===869?120:100);
          const id='limit_'+n+'_'+i;
          const hidden=n===3&&i<366;
          const text=i%4!==0?'邊界樣本':'略過這行';
          db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,meta) VALUES(?,?,?,'text',?,?,?)",
            id,'room_'+n,'reader_'+n,text,at,hidden?'{"hidden":true}':'{}');
          if(!hidden&&i%4!==0&&!(n===4&&i!==869))choices.push({n,at,i,id});
        }
      }
      db.run("UPDATE conversations SET settings=? WHERE id='room_4'",JSON.stringify({sealAt:stamp-1900}));
    });
    for(const order of [[1,2,3,4],[4,3,2,1],[2,1,4,3]]){
      const expected=choices.slice().sort((a,b)=>b.at-a.at||order.indexOf(a.n)-order.indexOf(b.n)||b.i-a.i).slice(0,60);
      const [code,found]=await call({...request,rooms:order.map(pair),q:'邊界樣本'});
      if(code!==200||found.failed||found.hits.length!==expected.length||
         found.hits.some((h,i)=>h.id!==expected[i].id||order[h.slot]!==expected[i].n))
        throw Error('Incorrect time or room boundary');
    }
    db.tx(()=>{
      db.run("UPDATE conversations SET settings='{}' WHERE id='room_4'");
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,created_at) VALUES('covered','direct','',?,'{}',?,?)",
        JSON.stringify(['reader_1']),stamp-5000,stamp-5000);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('covered_line','covered','reader_1','text','蓋住的對話',?)",stamp-5000);
    });
    const [seen,shadow]=await call({...request,rooms:[['covered','reader_1']],q:'蓋住'});
    if(seen!==200 || shadow.failed!==1 || shadow.hits.length) throw Error('Shadowed room exposed');
    db.tx(()=>{
      for(let i=1;i<=20;i++) {
        db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,?,?,?)',
          'visible_'+i,'room_'+i,'reader_'+i,'text','僅測試',stamp);
      }
      for(const [n,flag] of [[2,{rel:{hidden:true}}],[3,{rel:{unfriend:true}}],[4,{blocked:{at:stamp}}],
          [5,{rel:{restrict:{dm:false}}}],[6,{sandbox:true}],[7,{rel:{pause:{autoResume:false}}}]]){
        db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify(flag),'reader_'+n);
      }
      for(const [n,flag] of [[8,{sealAt:stamp}],[9,{hidden:true}],[10,{locked:true}],[11,{archived:true}],
          [12,{deleted:true}],[13,{quiet:true}],[14,{sealAt:-1}]]){
        db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify(flag),'room_'+n);
      }
      db.run("UPDATE messages SET deleted_at=? WHERE id='visible_15'",stamp);
      db.run("UPDATE messages SET meta=? WHERE id='visible_16'",JSON.stringify({hidden:true}));
      db.run("UPDATE messages SET meta=? WHERE id='visible_17'",JSON.stringify({recalled:true}));
      db.run("UPDATE messages SET meta=? WHERE id='visible_18'",'{');
      db.run("UPDATE messages SET sender='reader_1' WHERE id='visible_19'");
      db.run("INSERT INTO turns(id,conversation_id,created_at) VALUES('other_turn','room_2',?)",stamp);
      db.run("UPDATE messages SET turn_id='other_turn' WHERE id='visible_20'");
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('clip_id','room_1','user','image',?,?,?)",
        'long'.repeat(8000),JSON.stringify({caption:'河邊的ＡＢＣ',private_note:'NEVER_INCLUDE'}),stamp+1);
    });
    const rev=db.raw.readRevision;
    const [status,part]=await call(request);
    if(status!==200)throw Error('Lookup failed: '+status);
    const [kind,photo]=await call({...request,rooms:[pair(1)],q:'abc',kind:'image',after:stamp+1,until:stamp+2});
    const [,empty]=await call({...request,rooms:[pair(1)],q:'abc',kind:'image',after:stamp,until:stamp+1});
    const [,wrong]=await call({...request,rooms:[['room_1','reader_9']]});
    const bad=[];
    for(const pick of [{rooms:[]},{rooms:[pair(1),pair(1)]},{rooms:[[1]]},{rooms:Array(257).fill(pair(1))},
        {kind:'unknown'},{after:stamp},{after:stamp,until:stamp},{q:''},{visibleOnly:false},{v:0}])
      bad.push((await call({...request,...pick}))[0]);
    // Pause a genuine asynchronous dependency, revoke the eligibility of
    // the previously visible role and then deliver that read.
    const saved=WarmthSearch.catalog;
    async function held(change){
      let begin,release;
      const waiting=new Promise(r=>begin=r);
      const task=new Promise(r=>release=r);
      WarmthSearch.catalog=async()=>{begin();await task;return saved();};
      try{
        const answer=call(request);
        await waiting;
        change();
        release();
        return await answer;
      }finally{WarmthSearch.catalog=saved;}
    }
    const readsOnly=db.raw.readRevision===rev;
    const stale=await held(()=>db.run("UPDATE characters SET data=? WHERE id='reader_1'",JSON.stringify({rel:{hidden:true}})));
    const epoch=await held(()=>{db.raw.chatSearchEpoch=(db.raw.chatSearchEpoch||0)+1;});
    const [fresh,revoked]=await call(request);
    const clean=!JSON.stringify(WarmthFluid.snapshot()).match(/清晨的小船|read_7_38|room_17|reader_9|NEVER_INCLUDE|僅測試/);
    return {part:part.hits, kind, photo:photo.hits, out:empty.hits.length, wrong:wrong.hits.length,
      bad, stale, epoch, fresh, revoked:revoked.hits.length, readsOnly, clean,
      reads:state['search-read']?.n,results:state['search-drawer']?.n};
  });
  assert.equal(result.readsOnly,true);
  assert.deepEqual(result.part.map(m=>[m.slot,m.id,m.text,m.sender]),[[0,'visible_1','僅測試','role']]);
  assert.equal(result.kind,200);
  assert.equal(result.photo.length,1);
  assert.equal(result.photo[0].id,'clip_id');
  assert.match(result.photo[0].text,/河邊的ＡＢＣ/);
  assert.ok(JSON.stringify(result.photo).length<420);
  assert.doesNotMatch(JSON.stringify(result.photo),/NEVER_INCLUDE|private_note/);
  assert.equal(result.out,0);
  assert.equal(result.wrong,0);
  assert.deepEqual(result.bad,Array(10).fill(400));
  assert.deepEqual(result.stale,[409,{error:'search_changed'}]);
  assert.deepEqual(result.epoch,result.stale);
  assert.deepEqual([result.fresh,result.revoked],[200,0]);
  assert.ok(result.reads>=10 && result.results>0 && result.clean);
  console.log('✓ Read-only, top 60 in one room, long-room ties, seals and older rooms, newest-first, dates, captions, rejected rooms, hidden and recalled lines, profile and edit guards, private metrics');
  return timing;
}
