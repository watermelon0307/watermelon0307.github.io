// Exercise the real chat adapter, message events, SQLite and draft store.
// Interrupt only the caller's reply, before or after the message is accepted.
import assert from 'node:assert/strict';

export async function verifySendRecovery(page,frame) {
  await frame.evaluate(async()=>{
    await WOS.api('/api/conversations/room_1',{method:'PUT',body:{settings:{burst:'manual'}}});
    await WOS.instance().__threadReady(WOS.instance().state.who);
  });
  const result=await frame.evaluate(async()=>{
    const i=WOS.instance(), who=i.state.who, url='/api/conversations/room_1/messages', api=WOS.api;
    const posts=[], rows=()=>i.state.threads[who], row=op=>rows().find(m=>m.operationId===op);
    const outstanding=()=>WOS.draftRecovery().items.filter(m=>m.kind==='outgoing').length;
    const count=()=>rows().filter(m=>m.from==='sys' && m.failed).length;
    const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
    const inspect=op=>{
      const m=row(op);
      return [!!m?.sid,!!m?.srv,!!m?.failed,!!m?.failBody,count(),outstanding()];
    };
    const text='週三借書';
    let stage='response', done, started=0;
    WOS.api=async function(path,opts){
      if(path!==url || !opts?.body?.operationId) return api.call(this,path,opts);
      const body=opts.body, resolve=done?.resolve;
      posts.push(body);
      if(stage==='retry') started++;
      try {
        if(stage==='before') throw Error('尚未送出');
        const reply=await api.call(this,path,opts);
        if(stage==='response') throw Error('未收到回應');
        return reply;
      } finally { resolve?.(body.operationId); }
    };
    async function send(when) {
      stage=when;
      done=Promise.withResolvers();
      i.send(text);
      const id=await done.promise;
      await flush();
      return id;
    }
    try {
      const first=await send('response'), lost=inspect(first);
      const second=await send('before'), failed=inspect(second);
      const third=await send('before'), both=inspect(third);
      // Event arrives late while another send with identical content is still unresolved.
      await api.call(WOS,url,{body:posts[1]});
      await flush();
      const late=inspect(second), other=inspect(third);
      stage='retry';
      const id=row(third).id;
      const results=await Promise.allSettled([i.__resend(who,id),i.__resend(who,id)]);
      await flush();
      const succeeded=results.filter(r=>r.status==='fulfilled').length;
      const resent=inspect(third);
      const keys=[first,second,third];
      return {lost,failed,both,late,other,resent,started,succeeded,
        rows:rows().filter(m=>keys.includes(m.operationId)).length,
        ids:new Set(keys.map(k=>row(k)?.sid)).size};
    } finally { WOS.api=api; }
  });
  const stored=await page.evaluate(async()=>{
    await __yuwenLocal.flush();
    const {db}=YWVecMemApp;
    const {n,m}=db.get("SELECT COUNT(*) n,COUNT(DISTINCT json_extract(meta,'$.operationId')) m FROM messages WHERE conversation_id='room_1' AND sender='user' AND content='週三借書'");
    return [n,m];
  });
  const history=await frame.evaluate(async()=>{
    const i=WOS.instance(),key=i.state.who, api=WOS.api;
    const rows=()=>i.state.threads[key], pending=()=>WOS.draftRecovery().items.filter(m=>m.kind==='outgoing').length;
    const text='重新連線後讀回';
    try {
      WOS.api=(url,opts)=>opts?.body?.text===text ? Promise.reject(Error('暫時斷線')) : api(url,opts);
      i.send(text);
      await new Promise(r=>setTimeout(r,0));
    } finally { WOS.api=api; }
    const m=rows().find(m=>m.text===text);
    if (!m?.failed || !m.operationId || pending()!==1) throw Error('Missing unconfirmed row');
    const {db}=top.YWVecMemApp;
    // A message from the same operation was restored without a live event.
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES ('m_send_fixture','room_1','user','text',?,?,?)",
      text,JSON.stringify({operationId:m.operationId,cid:m.operationId}),Date.now());
    await i.__loadThread(key);
    const found=rows().filter(r=>r.text===text);
    return [found.length,found[0]?.id===m.id,found[0]?.sid,rows().filter(r=>r.failed).length,pending()];
  });
  const past=await frame.evaluate(async()=>{
    const i=WOS.instance(), key=i.state.who, api=WOS.api;
    const {db}=top.YWVecMemApp, text='這是同一句話';
    const rows=()=>i.state.threads[key], pending=()=>WOS.draftRecovery().items.filter(m=>m.kind==='outgoing').length;
    const inspect=m=>{
      const list=rows().filter(r=>r.operationId===m.operationId);
      return [list.length,list[0]?.id===m.id,!!list[0]?.srv,
        rows().filter(r=>r.deliveryFor===m.operationId).length,pending()];
    };
    async function fail(){
      const known=new Set(rows().map(m=>m.id));
      i.send(text);
      await new Promise(r=>setTimeout(r,0));
      const m=rows().find(m=>m.text===text && !known.has(m.id));
      if(!m?.failed || !m.operationId)throw Error('No failed operation');
      return m;
    }
    function restore(m,id,sender='user'){
      const t=rows().find(r=>r.srv && r.sid).ts-3;
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES (?,'room_1',?,'text',?,?,?)",
        id,sender,text,JSON.stringify({operationId:m.operationId,cid:m.operationId}),t);
    }
    const result={};
    WOS.api=(url,opts)=>opts?.body?.text===text ? Promise.reject(Error('暫時離線')) : api(url,opts);
    try {
      const a=await fail(), b=await fail();
      restore(b,'m_wrong_recovery','reader_1');
      restore(a,'m_scroll_recovery');
      await i.__loadOlder(key);
      result.scroll=inspect(a);
      result.other=inspect(b);
      // A deep refresh over-reads part of an earlier page.
      restore(b,'m_extra_recovery');
      await i.__loadThread(key);
      result.refresh=inspect(b);
      const c=await fail();
      restore(c,'m_quote_recovery');
      result.found=await i.__loadUntil(key,'m_quote_recovery',4);
      result.jump=inspect(c);
      result.ids=rows().length===new Set(rows().map(m=>m.id)).size;
      // An inactive conversation is only represented by its latest row.
      const room='room_20', who=i.__live.keyOfConv[room];
      const operationId=WOS.beginMessage(text);
      const [temp]=i.push(who,[{from:'me',operationId,text}]);
      await i.__postLocal(who,room,temp,{text,operationId,cid:operationId},WOS.draftOwner(),false);
      if(pending()!==1 || !i.state.threads[who].some(r=>r.failed)) throw Error('Missing inactive failed send');
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES ('m_inactive_receipt',?,'user','text',?,?,?)",
        room,text,JSON.stringify({operationId,cid:operationId}),Date.now());
      await i.__live.reload();
      const preview=i.state.threads[who];
      result.preview=[preview.length,preview[0]?.id===temp.id,preview[0]?.sid,pending()];
      return result;
    } finally {WOS.api=api;}
  });
  console.log('Earlier receipts',JSON.stringify(past));
  assert.deepEqual(past,{scroll:[1,true,true,0,1],other:[1,true,false,1,1],refresh:[1,true,true,0,0],
    found:true,jump:[1,true,true,0,0],ids:true,preview:[1,true,'m_inactive_receipt',0]});
  const files=await frame.evaluate(async()=>{
    const i=WOS.instance(),who=i.state.who, posts=[], op=crypto.randomUUID();
    const prefix='新年讀書會'.repeat(69);
    const file={name:'課表.txt',kind:'txt',size:1038,total:346,text:prefix+'甲'};
    const path='/api/conversations/room_1/messages',api=WOS.api,body={text:'',files:[file],operationId:op,cid:op};
    const [temp]=i.push(who,[{from:'me',operationId:op,text:'',files:[{name:file.name,kind:'txt',chars:346,total:346,head:prefix.slice(0,300)}]}]);
    if(!i.__postLocal)return null;
    let offline=true;
    WOS.api=async(url,opts)=>{
      if(url!==path || opts?.body?.operationId!==op) return api(url,opts);
      posts.push(op);
      if(offline) throw Error('暫時斷線');
      await api(url,opts);
      throw Error('未收到回應');
    };
    const find=()=>i.state.threads[who].find(m=>m.operationId===op);
    try {
      await i.__postLocal(who,'room_1',temp,body,WOS.draftOwner(),false);
      if(!find()?.failed)throw Error('Missing failed file bubble');
      offline=false;
      await Promise.all([i.__resend(who,temp.id),i.__resend(who,temp.id)]);
    }finally{WOS.api=api;}
    const ack=await api(path,{body});
    const check=async b=>{
      try{await api(path,{body:b});return 200;}
      catch(e){return e.status;}
    };
    const status=await Promise.all([
      check({...body,files:[{...file,text:prefix+'乙'}]}),
      check({...body,text:'［文件］《課表.txt》',files:undefined}),
      check({...body,files:[{...file,kind:'md'}]})
    ]);
    const m=find();
    const view=await api('/api/messages/'+encodeURIComponent(ack.id)+'/files');
    return {posts:posts.length,same:ack.dup===true && ack.id===m?.sid,
      original:view?.files?.[0]?.text===file.text,failed:i.state.threads[who].filter(m=>m.failed).length,status};
  });
  const batch=await page.evaluate(async()=>{
    const store=IDBObjectStore.prototype,add=store.add,ids=[],txs=new Set();
    const op=crypto.randomUUID(),files=Array.from({length:4},(_,n)=>({name:'講義'+n+'.txt',kind:'txt',text:'閱讀'+n,size:7,total:3}));
    const post=()=>fetch('/api/conversations/room_1/messages',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({operationId:op,files,replyAs:'text'})});
    let fail=true,db,name;
    store.add=function(bytes,path){
      if(typeof path==='string' && /\/fd_.*\.txt$/.test(path)){
        db=this.transaction.db; name=this.name; ids.push(path);txs.add(this.transaction);
        if(fail && ids.length===2) throw new DOMException('存檔空間不足','QuotaExceededError');
      }
      return add.apply(this,arguments);
    };
    const present=()=>Promise.all(ids.map(key=>new Promise((resolve,reject)=>{
      const req=db.transaction(name,'readonly').objectStore(name).get(key);
      req.onsuccess=()=>resolve(!!req.result);
      req.onerror=()=>reject(req.error);
    })));
    const prefs=()=>YWVecMemApp.db.get("SELECT settings FROM conversations WHERE id='room_1'").settings;
    const count=()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE json_extract(meta,'$.operationId')=?",op).n;
    try {
      const before=prefs(),error=await post();
      const rejected=[error.status,txs.size,await present(),count(),prefs()===before];
      fail=false; ids.length=0; txs.clear();
      const retry=await post(),ack=await retry.json();
      const sent=[retry.status,txs.size,await present(),count(),ack.meta?.files?.length];
      return {rejected,sent};
    } finally{store.add=add;}
  });
  // A direct conversation or the member list of a group can change while
  // the browser is decoding a request or IndexedDB is writing attachments.
  const destinations=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const path='/api/conversations/room_1/';
    const prev=db.get("SELECT members FROM conversations WHERE id='room_1'").members;
    const swap=()=>db.run("UPDATE conversations SET members=(SELECT members FROM conversations WHERE id='room_2') WHERE id='room_1'");
    const req=Request.prototype.text, add=IDBObjectStore.prototype.add;
    const replies=[];
    for (const phase of ['read','file']){
      const op=crypto.randomUUID();
      const body={text:'收件人已變更',operationId:op};
      let changed=0;
      try {
        if(phase==='read'){
          Request.prototype.text=async function(){
            const value=await req.call(this);
            if(new URL(this.url).pathname===path+'messages'){ changed++; swap(); }
            return value;
          };
        } else {
          body.files=[{name:'測試.txt',text:'收件人已變更'}];
          IDBObjectStore.prototype.add=function(value,key) {
            if(typeof key==='string' && /\/fd_.*\.txt$/.test(key)){ changed++;swap(); }
            return add.apply(this,arguments);
          };
        }
        const resp=await fetch(path+'messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        replies.push([resp.status,changed,db.get("SELECT COUNT(*) n FROM messages WHERE json_extract(meta,'$.operationId')=?",op).n]);
      } finally {
        Request.prototype.text=req;
        IDBObjectStore.prototype.add=add;
        db.run("UPDATE conversations SET members=? WHERE id='room_1'",prev);
      }
    }
    // Empty body is supported for a manual batch, malformed JSON must not
    // be treated as an instruction to call the model.
    for(const target of ['messages','typing','burst']){
      const r=await fetch(path+target,{method:'POST',headers:{'Content-Type':'application/json'},
        body:target==='messages'?JSON.stringify({text:42}):'{"on":'});
      replies.push(r.status);
    }
    return replies;
  });
  const stale=await page.evaluate(async()=>{
    const reports=[],path='/api/conversations/room_1/';
    const original=Request.prototype.text, session=localStorage.getItem('yowen_session');
    const {db}=YWVecMemApp;
    for(const why of ['abort','switch','pause']){
      for(const target of ['typing','messages','burst']){
        let reads=0;
        const ctrl=new AbortController();
        Request.prototype.text=async function(){
          const data=await original.call(this);
          if(new URL(this.url).pathname===path+target){
            reads++;
            if(why==='switch') localStorage.setItem('yowen_session',JSON.stringify({id:'u_retired'}));
            else if(why==='pause') document.dispatchEvent(new Event('yw:writer-paused'));
            else ctrl.abort();
          }
          return data;
        };
        try {
          const res=await fetch(path+target,{method:'POST',headers:{'Content-Type':'application/json'},
            signal:ctrl.signal,body:JSON.stringify(target==='messages'?{text:'中止後不得寫入',replyAs:'text'}:{on:true,batch:'not_a_current_batch'})});
          reports.push([res.status,reads]);
        } finally {
          Request.prototype.text=original;
          localStorage.setItem('yowen_session',session);
        }
      }
    }
    return {reports,writes:db.get("SELECT COUNT(*) n FROM messages WHERE content='中止後不得寫入'").n};
  });
  console.log('Send recovery',JSON.stringify({result,stored,history,files,batch,destinations,stale}));
  const delivered=[true,true,false,false,0,0], missing=[false,false,true,true,1,1];
  assert.deepEqual(result,{lost:delivered,failed:missing,both:[false,false,true,true,2,2],
    late:[true,true,false,false,1,1],other:missing,resent:delivered,started:1,succeeded:2,rows:3,ids:3});
  assert.deepEqual(stored,[3,3]);
  assert.deepEqual(history,[1,true,'m_send_fixture',0,0]);
  assert.deepEqual(files,{posts:2,same:true,original:true,failed:0,status:[409,409,409]});
  assert.deepEqual(batch,{rejected:[507,1,[false,false],0,true],sent:[200,1,[true,true,true,true],1,4]});
  assert.deepEqual(destinations,[[409,1,0],[409,1,0],400,400,400]);
  assert.deepEqual(stale,{reports:[499,409,409].flatMap(n=>Array.from({length:3},()=>[n,1])),writes:0});
  return {result,stored,history,past,files,batch,destinations,stale};
}
