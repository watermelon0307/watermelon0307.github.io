// Real local shell and SQLite. No microphone, audio upload or cloud calls.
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

  const flags=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const create=async(name)=>{
      const r=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,data:{opening:'你好。'}})});
      if(!r.ok)throw Error('fixture '+r.status);
      const id=(await r.json()).character.id;
      const row=db.get("SELECT id FROM conversations WHERE type='direct' AND members=?",JSON.stringify([id]));
      if(row)return {id,room:row.id};
      const direct=await fetch('/api/conversations',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({type:'direct',members:[id]})});
      return {id,room:(await direct.json()).id};
    };
    const a=await create('舒晴'),b=await create('若林'),side='asr_room';
    const addRoom=(id,type,settings={})=>db.run('INSERT INTO conversations(id,type,members,settings,created_at) VALUES (?,?,?,?,1)',
      id,type,JSON.stringify([a.id]),JSON.stringify(settings));
    addRoom(side,'direct',{branchOf:a.room});
    addRoom('asr_group','group');
    let at=Date.now();
    const say=(room,text,meta={},sender=a.id,turn=null,variant=0)=>{
      const id='asr_'+(++at);
      db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,content,meta,created_at) VALUES (?,?,?,?,?,?,?,?)',
        id,room,turn,variant,sender,text,typeof meta==='string'?meta:JSON.stringify(meta),at);
      return id;
    };
    const memory=(name,content,origin=null,scope=null)=>db.run('INSERT INTO memories(id,character_id,content,source_message_id,scope,created_at) VALUES (?,?,?,?,?,1)',
      name,a.id,content,origin,scope);
    say(a.room,'讀了《主線故事》。');
    say(side,'讀了《封存小說》。');
    const seal=at;
    const visible=say(side,'讀了《分支小說》。');
    db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES ('turn_hint',?,1,2,?)",side,at);
    say(side,'讀了《舊版本》。',{},a.id,'turn_hint',0);
    say(side,'讀了《新版本》。',{},a.id,'turn_hint',1);
    say(side,'讀了《其他人物》。',{},b.id);
    say(b.room,'讀了《另外一本》。',{},b.id);
    say(side,'我的朋友叫「家裡名字」。');
    say(side,'住址是「個人資訊」。');
    say(side,'秘密名字「私人稱呼」。');
    say(side,'喜歡《角色暱稱》。');
    say(side,'讀了《正式書名》。');
    memory('asr_private','私人稱呼');
    memory('asr_friend','同事角色暱稱');
    memory('asr_title','真的很喜歡正式書名。');
    memory('asr_only','從未在聊天室說過的詞');
    memory('asr_origin','備忘',say(side,'讀了《只給自己》。'),'me');
    const deleted=say(side,'讀了《已經刪除》。');
    db.run('UPDATE messages SET deleted_at=1 WHERE id=?',deleted);
    for(const key of ['noMem','recalled','forgot','error','visit','hidden','rejected','imported','branchCopy','crisis'])
      say(side,'不應帶出「排除'+key+'」。',{[key]:1});
    const room=extra=>db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({branchOf:a.room,sealAt:seal,...extra}),side);
    room({});
    const settings=path=>db.run('UPDATE characters SET data=json_set(data,?,json(\'false\')) WHERE id=?',path,a.id);
    const get=async(id,conv)=>{
      const r=await fetch('/api/characters/'+encodeURIComponent(id)+'/asr-hints'+(conv===undefined?'':'?conversationId='+encodeURIComponent(conv)));
      return {status:r.status,cache:r.headers.get('cache-control'),hints:(await r.json()).hints};
    };
    const original=window.fetch.bind(window),requests=[];
    let held=null,ready=Promise.resolve();
    window.fetch=async(url,...args)=>{
      if(!String(url).includes('/asr-hints'))return original(url,...args);
      const packet={url,signal:args[0]?.signal};
      requests.push(packet);
      const r=await original(url,...args);
      if(held){
        const wait=held;
        held=null;
        await new Promise(done=>{packet.done=done;wait()});
      }
      return r;
    };
    const pause=()=>{ready=new Promise(done=>held=done)};
    const until=async test=>{
      for(let i=0;i<150;i++){
        if(test())return;
        await new Promise(done=>setTimeout(done,10));
      }
      throw Error('missing result '+JSON.stringify(requests.map(r=>r.url).slice(-3)));
    };
    window.hTest={a,b,side,visible,say,room,get,settings,memory,requests,pause,until,held:()=>ready};
    return {side:await get(a.id,side),legacy:await get(a.id),other:await get(a.id,b.room),
      group:await get(a.id,'asr_group'),missing:await get(a.id,'no-room'),blank:await get(a.id,'')};
  });
  const checked=flags.side.hints;
  assert.equal(flags.side.status,200);
  assert.match(flags.side.cache,/no-store/);
  for(const word of ['舒晴','分支小說','新版本','正式書名'])assert(checked.includes(word),JSON.stringify(checked));
  for(const word of ['主線故事','封存小說','舊版本','其他人物','另外一本','家裡名字','個人資訊','私人稱呼','角色暱稱','從未在聊天室說過的詞','只給自己','已經刪除','排除'])
    assert(!checked.some(s=>s.includes(word)),word+' '+JSON.stringify(checked));
  assert(flags.legacy.hints.includes('主線故事')&&!flags.legacy.hints.includes('分支小說'));
  for(const key of ['other','group','missing','blank']) assert.equal(flags[key].status,404,key);
  console.log('✓ 聽寫只取同一位角色、同一頻道、封存線後、目前版本且可用的文字');

  const cache=await page.evaluate(async()=>{
    const {a,side,visible,room,requests,pause,held,until,memory}=hTest;
    const {db}=YWVecMemApp;
    requests.length=0;
    const forRoom=()=>YWSTT.hints(a.id,null,side);
    const list=forRoom(), duplicate=forRoom();
    await until(()=>list().includes('分支小說'));
    const result={hits:requests.length,again:duplicate()};
    list().push('mutated');
    result.copy=list();
    db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({recalled:true}),visible);
    result.revoke=list();
    await until(()=>list().includes('舒晴'));
    result.after=list();
    db.run("UPDATE turns SET active_variant=0 WHERE id='turn_hint'");
    await until(()=>list().includes('舊版本'));
    result.previous=list();
    memory('late','朋友是舊版本');
    result.memory=list();
    await until(()=>list().includes('舒晴'));
    result.corrected=list();
    const main=YWSTT.hints(a.id,null,a.room);
    await until(()=>main().includes('主線故事'));
    result.main=main();
    room({quiet:true});
    await until(()=>list().includes('舒晴'));
    result.quiet=list();
    room({});
    pause();
    const stale=forRoom();
    await held();
    const pending=requests.at(-1);
    room({noRecall:true});
    result.empty=stale();
    result.aborted=pending.signal.aborted;
    pending.done();
    await until(()=>list().includes('舒晴'));
    result.late=stale();
    return result;
  });
  assert.equal(cache.hits,1);
  assert(cache.again.includes('分支小說')&&!cache.copy.includes('mutated'));
  assert.deepEqual(cache.revoke,[]);
  assert(!cache.after.includes('分支小說'));
  assert(!cache.previous.includes('新版本'));
  assert.deepEqual(cache.memory,[]);
  assert(!cache.corrected.includes('舊版本'));
  assert(!cache.main.includes('正式書名'));
  assert.deepEqual(cache.quiet,['舒晴']);
  assert.deepEqual(cache.empty,[]);
  assert.equal(cache.aborted,true);
  assert.deepEqual(cache.late,['舒晴']);
  console.log('✓ 同一查詢合併，撤回、切版本、變更記憶或權限後立即失效，不復用遲到的提示');

  const last=await page.evaluate(async()=>{
    const {a,b,side,room,get,settings,requests,until,pause,held}=hTest;
    room({});
    settings('$.memoryPrefs.longTerm');
    const off=await get(a.id,side);
    settings('$.rel.restrict.voice');
    const deny=await get(a.id,side);
    const x=YWSTT.hints(b.id,['附加提示'],b.room);
    await until(()=>x().includes('若林'));
    pause();
    const y=YWSTT.hints(b.id,null,'other');
    await held();
    const p=requests.at(-1);
    document.dispatchEvent(new Event('yw:owner-leaving'));
    p.done();
    return {off,deny,aborted:p.signal.aborted,after:x(),late:y()};
  });
  assert.deepEqual(last.off.hints,['舒晴']);
  assert.equal(last.deny.status,404);
  assert(last.aborted);
  assert.deepEqual(last.after,[]);
  assert.deepEqual(last.late,[]);
  assert.deepEqual(errors,[]);
  console.log('✓ 長期記憶關閉、限制語音、切換帳號及取消讀取');
} finally {
  await context.close();await browser.close();srv.close();
}
