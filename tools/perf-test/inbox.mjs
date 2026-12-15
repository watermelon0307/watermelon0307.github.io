// PERF_ONLY=inbox node tools/perf-test/perf.mjs
// Runs in a disposable DB. The initial conversation is created with the actual UI.
import assert from 'node:assert/strict';
export async function verifyInbox({p,mf,cid,ch,errs}) {
  const seeded=await p.evaluate(({cid,source})=>{
    const db=window.YWVecMemApp.db;
    const base=Date.now()-60000;
    db.tx(()=>{
      for(let i=1;i<=24;i++){
        const character='perf_char_'+i, conversation='perf_room_'+i;
        db.run('INSERT INTO characters(id,name,data,created_at,updated_at) SELECT ?,?,data,?,? FROM characters WHERE id=?',
          character,'角色 '+i,base,base,source);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          conversation,JSON.stringify([character]),base+i*500+150,base+i*500+149,base+i*500);
        for(let j=1;j<=150;j++) {
          db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
            'perf_item_'+i+'_'+j,conversation,character,'角色 '+i+' 的第 '+j+' 則對話',base+i*500+j);
        }
      }
      // Later server time, but a superseded variant must not enter the preview or unread badge.
      db.run("INSERT INTO turns(id,conversation_id,created_at,active_variant) VALUES('inactive','perf_room_2',?,1)",base);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,turn_id) VALUES('superseded','perf_room_2','perf_char_2','text','過去的版本',?,'inactive')",base+30000);
      // Same actor, different timeline. Activity there is private to the branch.
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,created_at) VALUES('perf_fork','direct','平行時間線',?,?,?,?)",
        JSON.stringify([source]),JSON.stringify({branchOf:cid}),base,base);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('fork_text','perf_fork',?,'text','平行世界的藍色森林只有月光',?)",source,base);
    });
    return db.get("SELECT COUNT(*) AS n FROM messages WHERE conversation_id LIKE 'perf_room_%'").n;
  },{cid,source:ch.id});
  assert.equal(seeded,3601);
  const verify=await p.evaluate(async()=>{
    const rows=await fetch('/api/conversations?latest=1').then(r=>r.json());
    const row=rows.find(r=>r.id==='perf_room_2');
    const legacy=await fetch('/api/conversations').then(r=>r.json());
    return [row.title,row.latest.content,row.unread,legacy.some(r=>Object.hasOwn(r,'latest'))];
  });
  assert.deepEqual(verify,['角色 2','角色 2 的第 150 則對話',1,false]);
  const reads=await p.evaluate(async()=>{
    const db=YWVecMemApp.db, cid='perf_room_1';
    const mark=async()=>{
      const res=await fetch('/api/conversations/'+cid+'/read',{method:'POST',body:'{}'});
      if (!res.ok || !(await res.json()).ok) throw Error('沒有標記已讀');
    };
    const current=()=>db.get('SELECT last_read_at AS stamp FROM conversations WHERE id=?',cid).stamp;
    const stamp=db.get('SELECT MAX(created_at) AS latest FROM messages WHERE conversation_id=?',cid).latest;
    db.run('UPDATE conversations SET last_read_at=? WHERE id=?',stamp,cid);
    await mark();await mark();
    const first=current();
    const time=Date.now()+1000;
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
      'perf_unread',cid,'perf_char_1','匯入的未讀訊息',time);
    const count=async()=> (await fetch('/api/conversations').then(r=>r.json())).find(c=>c.id===cid).unread;
    const unread=await count();
    await mark();
    const after=await count();
    const advanced=current()>=time;
    db.run("DELETE FROM messages WHERE id='perf_unread'");
    db.run('UPDATE conversations SET last_read_at=? WHERE id=?',stamp-1,cid);
    return [first===stamp,unread,after,advanced];
  });
  assert.deepEqual(reads,[true,1,0,true]);
  console.log('✓ 重複閱讀保留時間，匯入時間晚於時鐘、對話摘要落後時仍正確標記未讀與已讀');
  const initial=await mf.evaluate(async()=>{
    const i=WOS.instance(), original=WOS.api;
    const calls=[];
    WOS.api=function(path,...args){if(path.includes('/messages?limit='))calls.push(path);return original.call(WOS,path,...args)};
    await i.__live.reload();
    WOS.api=original;
    const threads=Object.values(i.state.threads);
    return {reads:calls.length,count:threads.length,mounted:threads.reduce((s,a)=>s+a.length,0),
      previews:threads.filter(t=>t.length===1 && t[0].text.includes('的第 150 則對話')).length};
  });
  console.log('收件匣',initial);
  assert.equal(initial.previews,24);
  assert.ok(initial.reads<=4 && initial.count>=26 && initial.mounted<=90);
  const change=async n=>{
    await mf.evaluate(n=>WOS.instance().__openConv('perf_room_'+n),n);
    await mf.waitForFunction(n=>{
      const i=WOS.instance(), t=i.state.threads[i.state.who];
      return i.__viewingConv()==='perf_room_'+n && t.length>=60 && t.at(-1).text==='角色 '+n+' 的第 150 則對話';
    },n,{timeout:7000});
  };
  await change(1);
  // Delay a history response until the next room is visible.
  await mf.evaluate(()=>{
    const i=WOS.instance(), original=WOS.api;
    WOS.api=(path,...args)=>{
      const res=original.call(WOS,path,...args);
      if(!path.includes('&before='))return res;
      WOS.api=original;
      return new Promise(ok=>{window.__unjam=()=>ok(res)});
    };
    window.__search=i.__loadUntil(i.state.who,'perf_item_1_1');
  });
  await change(2);
  const stale=await mf.evaluate(async()=>{
    __unjam();
    const result=await __search;
    const i=WOS.instance();
    return [result,i.state.threads[i.state.who].every(m=>m.text.startsWith('角色 2 '))];
  });
  assert.deepEqual(stale,[false,true]);
  const retained=await mf.evaluate(async()=>{
    const i=WOS.instance(), who=i.state.who;
    const live=i.state.threads[who];
    const lastId=live.at(-1).id;
    await i.__loadThread(who);
    const id=i.state.threads[who].at(-1).id;
    const found=await i.__loadUntil(who,'perf_item_2_3');
    const draft={id:9999999,text:'未送出',failed:true,from:'me'};
    i.setState({threads:{...i.state.threads,[who]:[draft,...i.state.threads[who]]}});
    i.__trimThread(who,60);
    return [lastId===id,found,i.state.threads[who].includes(draft)];
  });
  assert.deepEqual(retained,[true,true,true]);
  for(let n=3;n<=22;n++) await change(n);
  const end=await mf.evaluate(()=>{
    const i=WOS.instance(),all=Object.values(i.state.threads);
    return [all.filter(l=>l.length>=60).length,all.some(l=>l.some(m=>m.failed && m.text==='未送出'))];
  });
  assert.deepEqual(end,[4,true]);
  console.log('✓ 首次只讀取必要對話、舊版排除、20 次切換、對話快取上限、保留失敗重送、過時歷史隔離');
  const memory=await p.evaluate(async({source,cid})=>{
    const v=YWVecMem;
    v.setCfg({mode:'local'});
    await v.rebuild(source);
    const q='平行世界的藍色森林只有月光';
    const run=opts=>v.search(source,q,{types:['msg'],...opts}).then(h=>h.some(x=>x.id==='fork_text'));
    const before=await run({conversation:'perf_fork'});
    const outside=await run({conversation:cid});
    const sealed=await run({conversation:'perf_fork',after:Date.now()});
    const ctl=new AbortController();ctl.abort();
    const cancelled=await run({signal:ctl.signal});
    const app=YWVecMemApp;
    app.db.run("UPDATE messages SET deleted_at=? WHERE id='fork_text'",Date.now());
    const deleted=await run({conversation:'perf_fork'});
    return [before,outside,sealed,cancelled,deleted];
  },{source:ch.id,cid});
  assert.deepEqual(memory,[true,false,false,false,false]);
  assert.deepEqual(errs,[]);
  console.log('✓ 相同角色平行分支、封存線、取消及刪除後的向量召回');
}
