// Real Main composer, SQLite and message service. A delayed speech device
// and network response are injected only into this loopback browser.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(15000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db &&
    window.YWSTT?.hints);


  await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    for(const n of [1,2]){
      const at=Date.now()+n;
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'voice_'+n,'讀者'+n,JSON.stringify({proactiveOff:true}),at,at);
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
        'room_'+n,JSON.stringify(['voice_'+n]),at,at,at);
    }
    await __yuwenLocal.flush();
    const native=YWSTT.hints;
    window.voiceProbe={calls:[],hints:[],ready:0,transcripts:0};
    window.YWSTT={use:()=>true,canListen:true,canClip:false,configured:true,
      hints(...args) {voiceProbe.hints.push(args);return native(...args)},
      dictate(){
        return {level:()=>0,parts:[],audio:()=>null,cancel(){},
          stop(){voiceProbe.ready++;return new Promise((resolve,reject)=>Object.assign(voiceProbe,{resolve,reject}))}};
      }
    };
    WarmthOS.nav('Main.dc.html',{});
  });
  await page.waitForFunction(()=>{
    const w=document.querySelector('.wos-win.top[data-page="Main"] iframe')?.contentWindow;
    const inst=w?.WOS?.instance?.();
    return inst?.__live?.keyOfConv.room_1 && inst?.__live?.keyOfConv.room_2 && !!inst.__xpVoice;
  });
  const step=fn=>page.evaluate(fn);
  await step(()=>{
    const frame=document.querySelector('.wos-win.top[data-page="Main"] iframe').contentWindow;
    const i=frame.WOS.instance(), p=voiceProbe, request=frame.WOS.api.bind(frame.WOS);
    const doc=frame.document;
    p.i=i;
    p.doc=doc;
    p.open=n=>i.__openConv('room_'+n);
    p.thread=()=>i.state.threads[i.state.who]||[];
    p.press=(action='send')=>{
      const before=p.ready, mic=doc.querySelector('.xp-mic');
      if(!mic)throw Error('missing recording button');
      const opts={pointerId:62,clientX:44,clientY:120,bubbles:true,pointerType:'touch'};
      mic.dispatchEvent(new frame.PointerEvent('pointerdown',opts));
      mic.dispatchEvent(new frame.PointerEvent('pointerup',opts));
      const el=Array.from(doc.querySelectorAll('.xp-micov')).at(-1);
      if(!el)throw Error('missing recorder');
      el.querySelector('[data-x="'+action+'"]').click();
      el.querySelector('[data-x="'+action+'"]').click();
      if(action!=='cancel' && p.ready!==before+1)throw Error('recording finished more or less than once');
    };
    frame.WOS.api=async(path,opts)=>{
      if(!path.endsWith('/messages') || opts?.body?.kind!=='voice')return request(path,opts);
      p.calls.push({path,body:structuredClone(opts.body)});
      if(p.drop==='before'){p.drop=null;throw Error('測試斷網')}
      const r=await request(path,opts);
      if(p.drop==='after'){
        p.drop=null;
        await new Promise(done=>p.finish=done);
        throw Error('測試遺失確認')
      }
      return r;
    };
    p.open(1);
  });
  const until=fn=>page.waitForFunction(fn,null,{timeout:12000});
  await until(()=>voiceProbe.doc.querySelector('.xp-mic'));
  const state=()=>step(()=>[voiceProbe.i.state.who,voiceProbe.i.state.draft,voiceProbe.calls.length]);
  const first=await step(()=>{
    const p=voiceProbe;
    p.press('text');
    p.i.setState({draft:'原文'});
    const first=p.i.state.who;
    p.open(2);
    p.i.setState({draft:'第二間的文字'});
    p.resolve({parts:['晚到的第一句']});
    return first;
  });
  await until(()=>voiceProbe.i.state.who!==voiceProbe.i.__live.keyOfConv.room_1);
  const second=(await state())[0];
  assert.notEqual(first,second);
  assert.deepEqual(await state(),[second,'第二間的文字',0]);
  await step(()=>voiceProbe.open(1));
  assert.deepEqual(await state(),[first,'原文 晚到的第一句。',0]);
  assert.deepEqual(await step(()=>voiceProbe.hints[0]),['voice_1',null,'room_1']);
  await step(()=>voiceProbe.i.setState({draft:''}));
  await until(()=>voiceProbe.doc.querySelector('.xp-mic'));
  await step(()=>{
    const p=voiceProbe;
    p.press();
    p.i.setState({draft:'另一句'});
    p.open(2);
    p.reject({code:'partial',parts:['剩下的內容']});
  });
  assert.deepEqual(await state(),[second,'第二間的文字',0]);
  await step(()=>voiceProbe.open(1));
  assert.deepEqual(await state(),[first,'另一句 剩下的內容。',0]);
  console.log('✓ 固定對話和角色，晚到的聽寫與部分結果各保留一次，不覆蓋另一間草稿');

  await step(()=>voiceProbe.i.setState({draft:''}));
  await until(()=>voiceProbe.doc.querySelector('.xp-mic'));
  await step(()=>{
    const p=voiceProbe;
    p.drop='before';
    p.press();
    p.resolve({parts:['明天讀書']});
  });
  await until(()=>voiceProbe.thread().some(m=>m.voice && m.failed));
  const sent=await step(async()=>{
    const p=voiceProbe,m=p.thread().find(m=>m.voice && m.failed);
    await Promise.all([p.i.__resend(p.i.state.who,m.id),p.i.__resend(p.i.state.who,m.id)]);
    return {calls:p.calls,op:m.operationId,rows:p.thread().filter(m=>m.voice&&m.from==='me').map(m=>[m.failed,!!m.sid])};
  });
  assert.equal(sent.calls.length,2);
  assert.equal(sent.calls[0].path,'/api/conversations/room_1/messages');
  assert.match(sent.op,/^[a-z0-9_-]{12,80}$/i);
  assert.equal(sent.calls[0].body.operationId,sent.op);
  assert.deepEqual(sent.calls[1],sent.calls[0]);
  assert.deepEqual(sent.rows,[[false,true]]);
  console.log('✓ 斷網「只留文字」語音可重送，雙擊只重試一次，沿用識別碼並對應原氣泡');
  await until(()=>voiceProbe.doc.querySelector('.xp-mic'));
  await step(()=>{
    const p=voiceProbe;
    p.drop='after';
    p.press();
    p.resolve({parts:['明天讀書']});
  });
  await until(()=>voiceProbe.finish && voiceProbe.thread().filter(m=>m.voice && m.from==='me' && m.srv).length===2);
  await step(()=>voiceProbe.finish());
  const receipt=await step(()=>{
    const p=voiceProbe,db=YWVecMemApp.db;
    const rows=db.all("SELECT id,conversation_id AS room,json_extract(meta,'$.operationId') AS op FROM messages WHERE kind='voice' AND sender='user'");
    const shown=p.thread().filter(m=>m.voice&&m.from==='me');
    return {rows,visible:shown.filter(m=>m.sid && !m.failed).length,count:shown.length,posted:p.calls.length};
  });
  assert.equal(receipt.rows.length,2);
  assert.equal(new Set(receipt.rows.map(r=>r.op)).size,2);
  assert(receipt.rows.every(r=>r.room==='room_1'));
  assert.deepEqual([receipt.count,receipt.visible,receipt.posted],[2,2,3]);
  console.log('✓ 收到事件後遺失請求回執不重複送，兩次相同內容仍是不同操作');

  // Silent PCM is used solely to exercise the local voice attachment store.
  await until(()=>voiceProbe.doc.querySelector('.xp-mic'));
  await step(()=>{
    const p=voiceProbe, raw=new Uint8Array(44+32000);
    raw.set([82,73,70,70,36,125,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,
      128,62,0,0,0,125,0,0,2,0,16,0,100,97,116,97,0,125,0,0]);
    const record=new Blob([raw],{type:'audio/wav'});
    const frame=p.doc.defaultView;
    const create=frame.URL.createObjectURL.bind(frame.URL), revoke=frame.URL.revokeObjectURL.bind(frame.URL);
    p.urls=new Set();
    frame.URL.createObjectURL=b=>{
      const url=create(b);
      if(b?.type==='audio/wav')p.urls.add(url);
      return url;
    };
    frame.URL.revokeObjectURL=url=>{p.urls.delete(url);revoke(url)};
    p.i.__voiceKeep(true);
    const native=YWSTT.dictate;
    YWSTT.dictate=()=>({...native(),audio:()=>record});
    YWSTT.transcribe=()=>{p.transcripts++;return new Promise(done=>p.doneText=done)};
    const orig=window.fetch.bind(window);
    p.rawRequests=0;
    window.fetch=async(url,opts)=>{
      if(String(url).startsWith('/api/upload/audio?for=voice')){
        p.rawRequests++;
        if (p.rawRequests===1)throw Error('測試寫入失敗');
      }
      if(String(url).endsWith('/transcript') && opts?.method==='PUT'){
        const response=await orig(url,opts);
        p.saved=response.status;
        return response;
      }
      return orig(url,opts);
    };
    p.press();
    p.reject({code:'partial',parts:[]});
  });
  await until(()=>voiceProbe.doc.querySelector('.xm-sheet.in [data-xm="vsend"]'));
  await step(()=>voiceProbe.doc.querySelector('.xm-sheet.in [data-xm="vsend"]').click());
  await until(()=>voiceProbe.thread().some(m=>m.voice?.noText && m.failed));
  const audio=await step(async()=>{
    const p=voiceProbe,before=p.urls.size;
    const raw=p.thread().find(m=>m.voice?.noText && m.failed);
    await p.i.__resend(p.i.state.who,raw.id);
    const after=p.thread().find(m=>m.id===raw.id);
    p.rawId=raw.id;
    p.rawSid=after.sid;
    p.rawUrl=after.voice.audio;
    return {before,failed:after.failed,url:p.rawUrl,sid:p.rawSid,uploads:p.rawRequests,pending:p.urls.has(raw.voice.audio)};
  });
  assert(audio.before>=1);
  assert.equal(audio.uploads,2);
  assert.equal(audio.pending,false);
  assert(audio.sid && !audio.failed);
  assert.match(audio.url,/^\/uploads\/va_/);
  console.log('✓ 純錄音保存失敗後原氣泡可再送，儲存後換成本機檔案並回收暫存網址');
  await until(()=>voiceProbe.doc.querySelector('.xp-vtt[data-xmid="'+voiceProbe.rawId+'"]'));
  await step(()=>{
    const p=voiceProbe;
    p.doc.querySelector('.xp-vtt[data-xmid="'+p.rawId+'"]').click();
  });
  await until(()=>voiceProbe.transcripts===1);
  await step(()=>{
    const db=YWVecMemApp.db,p=voiceProbe;
    db.run("UPDATE characters SET data=json_set(data,'$.rel.restrict.voice',json('false')) WHERE id='voice_1'");
    p.doneText('權限已撤銷');
  });
  await until(()=>voiceProbe.saved);
  const changed=await step(async()=>{
    const p=voiceProbe,db=YWVecMemApp.db;
    const row=db.get("SELECT content,meta FROM messages WHERE id=?",p.rawSid);
    db.run("UPDATE characters SET data=json_remove(data,'$.rel.restrict.voice') WHERE id='voice_1'");
    const send=async body=>(await fetch('/api/messages/'+p.rawSid+'/transcript',{method:'PUT',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'來源不同',...body})})).status;
    const results=[p.saved,await send({conversationId:'room_2'}),await send({audio:'/uploads/va_different.wav'}),
      await send({characterId:'voice_2'})];
    const url='/api/conversations/room_1/messages',copy={...p.calls.at(-1).body};
    const post=async body=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const dup=await (await post(copy)).json();
    const mismatch=await post({...copy,voiceCharacterId:'voice_2'});
    const newer=await post({...copy,text:row.content,noText:false,audio:undefined});
    return {results,held:!!JSON.parse(row.meta).noText,content:row.content,dup:dup.dup,
      same:dup.id===p.rawSid,mismatch:mismatch.status,conflict:newer.status};
  });
  assert(changed.held && !changed.content.includes('權限已撤銷'));
  assert.deepEqual(changed.results,[409,409,409,409]);
  assert(changed.dup && changed.same);
  assert.equal(changed.mismatch,409);
  assert.equal(changed.conflict,409);
  console.log('✓ 補轉時撤銷授權、換聊天室、錄音或角色均無法寫回，同一編號不得換音檔');
  await until(()=>voiceProbe.urls.size===0);
  const memory=await step(async()=>{
    const p=voiceProbe,doc=p.doc,frame=doc.defaultView, played={},native=window.fetch;
    // Fetches must be bound to live bubbles in this room. Detached objects
    // and stale menu snapshots should not initiate a media read.
    const who=p.i.state.who;
    const rows=new Map(['first','flaky','large','pending'].map(name=>{
      const [m]=p.i.push(who,[{from:'me',text:'',voice:{audio:'/uploads/va_qa_'+name+'.wav',sec:1},
        sid:'m_voice_cache_'+name,srv:true}]);
      return [name,m];
    }));
    const read=name=>p.i.__xpVoice.blob(rows.get(name),who);
    window.fetch=async(url,opts)=>{
      const name=/^\/uploads\/va_qa_(\w+)\.wav$/.exec(String(url))?.[1];
      if (!name)return native(url,opts);
      played[name]=(played[name]||0)+1;
      if(name==='flaky' && played[name]===1)throw Error('讀取中斷');
      if(name==='pending')return new Promise((resolve,reject)=>{
        p.pending=()=>resolve(new Response(new Uint8Array(24)));
        p.signal=opts.signal;
      });
      return new Response(new Uint8Array(name==='large'?9*1024*1024:2000));
    };
    try{
      const m=rows.get('first');
      if (await p.i.__xpVoice.blob(m,'different')!==null ||
          await p.i.__xpVoice.blob({...m,id:-1},who)!==null ||
          await p.i.__xpVoice.blob({...m,voice:{audio:'/uploads/va_qa_stale.wav'}},who)!==null ||
          Object.keys(played).length) throw Error('Detached audio was fetched');
      const [left,right]=await Promise.all([read('first'),read('first')]);
      const first=left===right && left.type==='audio/wav';
      await read('flaky').catch(()=>{});
      await read('flaky');
      await read('large');
      await read('large');
      await read('first');
      const before=played.first;
      try {
        Object.defineProperty(doc,'hidden',{value:true,configurable:true});
        doc.dispatchEvent(new frame.Event('visibilitychange'));
      } finally {
        delete doc.hidden;
        doc.dispatchEvent(new frame.Event('visibilitychange'));
      }
      await read('first');
      await read('first');
      p.delayed=read('pending').then(()=>false,()=>true);
      return {first,before,played};
    }finally{window.fetch=native}
  });
  assert(memory.first);
  assert.equal(memory.before,1);
  assert.equal(memory.played.first,2);
  assert.equal(memory.played.flaky,2);
  assert.equal(memory.played.large,2);
  console.log('✓ 同一錄音併讀，不保留大檔或失敗結果，離開前景即釋放播放快取');

  await step(()=>{voiceProbe.i.__voiceKeep(false)});

  await until(()=>voiceProbe.doc.querySelector('.xp-mic'));
  await step(()=>{
    const p=voiceProbe;
    p.press();
    document.dispatchEvent(new Event('yw:owner-leaving'));
    p.resolve({parts:['屬於前一位']});
    p.pending();
  });
  assert.deepEqual(await state(),[first,'',4]);
  assert(await step(()=>voiceProbe.signal.aborted && voiceProbe.delayed));
  assert.deepEqual(errors,[]);
  console.log('✓ 帳號交接不送出前一位的語音');
} finally {
  await context.close();await browser.close();srv.close();
}
