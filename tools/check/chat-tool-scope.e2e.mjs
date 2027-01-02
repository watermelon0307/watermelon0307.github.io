import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(30000);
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
    window.WarmthExtras?.local);

  const summary=await page.evaluate(async benchmark=>{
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
    const E=WarmthExtras, T=WarmthToolbox, ok=(v,why)=>{if(!v)throw Error(why);};
    const rejects=async promise=>{try {await promise;return false;}catch{return true;}};
    const cfg={branchOf:a.room,sealAt:at+1,customBackground:'private'};
    say(side,'線索封存');
    db.run("UPDATE conversations SET title=?,settings=?,members=? WHERE id=?",
      '別冊',JSON.stringify(cfg),'[ '+JSON.stringify(a.id)+' ]',side);
    say(side,'線索葉子',{sub:'書籤'},'user');
    say(side,'<think>無法顯示</think>線索樹蔭');
    say(side,'線索河岸<thinking>無法顯示');
    say(side,'記在這裡<reasoning>隱藏答案</reasoning>');
    const photo=say(side,'照片原檔',{src:'private',caption:'線索'});
    db.run("UPDATE messages SET kind='image' WHERE id=?",photo);
    const turn='t_variant';
    db.run('INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES (?,?,1,2,?)',turn,side,++at);
    say(side,'線索初稿',{},a.id,turn,0);
    const finalId=say(side,'線索定稿',{},a.id,turn,1);
    say(side,'線索其他人',{},b.id);
    say(side,'線索系統',{},'system');
    say(side,'線索撤回',{recalled:true});
    say(side,'線索隱藏',{hidden:true});
    say(side,'線索文字旗標',{hidden:'true'});
    say(side,'線索欄位錯誤','{invalid');
    say(side,'線索格式錯誤','[]');
    const erased=say(side,'線索已刪除');
    db.run('UPDATE messages SET deleted_at=? WHERE id=?',++at,erased);
    say(a.room,'線索主線');
    say('asr_group','線索群聊');
    addRoom('bad_members','direct');
    db.run("UPDATE conversations SET members='broken' WHERE id='bad_members'");
    const before=db.get('SELECT count(*) AS n FROM messages').n;
    const sent=[],orig=window.fetch;
    window.fetch=(input,init)=>{
      const url=new URL(input.url||input,location.origin);
      if (url.pathname.startsWith('/api/conversations')||url.pathname==='/api/core/direct-rooms')
        sent.push(url.pathname+url.search);
      return orig(input,init);
    };
    const titles=await E.rooms();
    ok(titles.some(c=>c.id===a.room&&c.title==='舒晴')&&titles.some(c=>c.id===b.room),'main rooms');
    ok(titles.every(c=>Object.keys(c).sort().join()==='actor,id,title'&&
       ![side,'asr_group','bad_members'].includes(c.id)),'picker included extra data');
    const arms=await E.chats(a.id);
    ok(arms.map(c=>c.id).join()===[a.room,side].join()&&arms[1].title==='別冊','branch order');
    ok(!(await E.rooms(b.id,side)).length,'foreign branch');
    ok(await rejects(E.chats(''))&&await rejects(E.rooms(undefined,side)),'missing actor');
    for (const query of ['?actor=','?id='+side,'?actor='+a.id+'&id='])
      ok((await fetch('/api/core/direct-rooms'+query)).status===400,'invalid query');
    for (const [actor,room] of [[a.id,'asr_group'],[b.id,side],[a.id,'bad_members'],[a.id,b.room],['',side]])
      ok(await rejects(E.history(actor,room)),'foreign or broken room');
    const ex='/api/conversations/'+side+'/excerpts';
    ok((await fetch(ex)).status===404,'excerpts require role');
    ok((await fetch(ex+'?actor='+a.id)).headers.get('cache-control')?.includes('no-store'),'cache');
    const latest=await E.history(a.id,side);
    ok(latest.every(r=>Object.keys(r).sort().join()==='at,text,who'&&Number.isInteger(r.at)),'projection');
    ok(latest.map(r=>r.text).join('|')==='線索葉子|線索樹蔭|線索河岸|記在這裡|〔圖片〕|線索定稿','visible set '+JSON.stringify(latest));
    ok(latest[0].who==='我'&&latest[1].who==='AI','speakers');
    const searchModule=WarmthSearch.indexModule;
    let indexStarts=0;
    WarmthSearch.indexModule=function(...args){indexStarts++;return searchModule.apply(this,args)};
    for(let i=0;i<2;i++){
      const found=await E.history(a.id,side,'線索');
      ok(found.map(r=>r.text).join('|')==='線索定稿|線索河岸|線索樹蔭|線索葉子（書籤）','indexed set '+JSON.stringify(found));
    }
    ok((await E.history(a.id,side,'書籤')).length===1,'subtitle');
    ok(!(await E.history(a.id,side,'隱藏答案')).length,'internal only');
    WarmthSearch.indexModule=searchModule;
    ok(!indexStarts,'small private search requested the index helper '+indexStarts+' times');
    ok((await fetch('/api/conversations/'+side+'/search?visibleOnly=1&q=線索')).ok,'malformed metadata');
    ok(db.get('SELECT count(*) AS n FROM messages').n===before,'read changed originals');
    ok(await rejects(E.history(b.id,side,'','rename','別人的標題')),'wrong actor rename');
    for (const ifDirect of [{actor:b.id,title:'別冊'},{actor:a.id,title:'錯誤名稱'}])
      ok(await rejects(E.local('/api/conversations/'+side,{title:'不應儲存',ifDirect},'PUT')),'stale rename');
    ok(db.get('SELECT title FROM conversations WHERE id=?',side).title==='別冊','rename stale title');
    const ctrl=new AbortController();
    ctrl.abort();
    const sentBefore=sent.length;
    ok(await rejects(E.local('/api/conversations/'+side,{title:'不應寫入'},'PUT',ctrl.signal)),'pre-cancel write');
    ok(sent.length===sentBefore,'aborted request reached storage');
    ok(await rejects(E.history(a.id,side,'線索','read','',null,ctrl.signal)),'pre-cancel');
    sent.length=0;
    await T.open({role:a.id,id:side});
    const box=document.querySelector('#yw-toolbox');
    const next=async f=>{
      const limit=performance.now()+6500;
      while(!f()){
        if(performance.now()>limit)throw Error('tool timeout '+box.innerText.slice(-120));
        await new Promise(r=>setTimeout(r,16));
      }
    };
    const buttons=()=>[...box.querySelectorAll('button')];
    const picker=()=>box.querySelector('.tx-body select');
    ok(box.open&&box.querySelector('select').disabled&&box.querySelector('select').options.length===1,
      'picker did not bind to branch');
    box.querySelector('button[aria-label="角色對話"]').click();
    await next(picker);
    ok(picker().value===side,'wrong branch');
    const [byTitle,query]=box.querySelectorAll('input[type=search]');
    const read=buttons().find(b=>b.textContent==='讀取對話');
    query.value='線索';read.click();
    await next(()=>box.innerText.includes('線索定稿'));
    ok(!box.innerText.includes('線索主線'),'wrong visible excerpts');
    YWVecMemApp.bus.publish({type:'messages_removed',conversationId:b.room,ids:['other']});
    await new Promise(r=>setTimeout(r,45));
    ok(box.innerText.includes('線索定稿'),'foreign event');
    const reads=()=>sent.filter(s=>s.startsWith(ex)).length;
    const edit=(room,meta={})=>YWVecMemApp.bus.publish({type:'message_update',
      message:{id:finalId,conversationId:room,kind:'voice',meta}});
    edit(b.room);
    await new Promise(r=>setTimeout(r,45));
    ok(box.innerText.includes('線索定稿')&&reads()===1,'foreign update cleared results');
    db.run("UPDATE messages SET content='線索新版' WHERE id=?",finalId);
    for(let i=0;i<8;i++)edit(side,{durationSec:i});
    await next(()=>!box.innerText.includes('線索定稿'));
    await next(()=>box.innerText.includes('線索新版'));
    ok(reads()===2&&!box.innerText.includes('線索主線'),'burst should run one scoped refresh');
    db.run("UPDATE messages SET content='線索定稿',meta=? WHERE id=?",JSON.stringify({recalled:true}),finalId);
    edit(side,{recalled:true});
    await next(()=>!box.innerText.includes('線索新版'));
    await new Promise(r=>setTimeout(r,250));
    ok(reads()===2&&!box.innerText.includes('線索定稿'),'recall should close excerpts');
    db.run("UPDATE messages SET meta='{}' WHERE id=?",finalId);
    read.click();
    await next(()=>box.innerText.includes('線索定稿'));
    edit(side,{durationSec:4});
    await next(()=>!box.innerText.includes('線索定稿'));
    YWVecMemApp.bus.publish({type:'messages_removed',conversationId:side,ids:['removed']});
    await next(()=>!box.innerText.includes('線索定稿'));
    await new Promise(r=>setTimeout(r,250));
    ok(reads()===3&&!box.innerText.includes('線索定稿'),'queued refresh survived removal');
    const intercept=window.fetch;
    let signal,release;
    window.fetch=async(input,init)=>{
      const response=await intercept(input,init);
      if (String(input).includes('/excerpts?')){
        signal=init.signal;
        await new Promise(r=>{release=r;});
      }
      return response;
    };
    for(const change of [()=>query.dispatchEvent(new Event('input')),()=>byTitle.dispatchEvent(new Event('input')),()=>T.close()]){
      release=signal=null;
      picker().value=side;
      read.click();
      await next(()=>release);
      change();
      ok(signal?.aborted,'stale query not cancelled');
      release();
      await next(()=>!read.disabled);
      ok(!box.innerText.includes('線索定稿'),'late excerpts');
    }
    await T.open();
    ok([...box.querySelector('select').options].some(c=>c.value===a.id)&&!box.innerText.includes('別冊'),'global picker');
    T.close();
    window.fetch=orig;
    ok(sent.every(s=>s.startsWith('/api/core/direct-rooms')||s.startsWith(ex+'?actor=')),'broad request '+sent.join(' '));
    ok(sent.filter(s=>s.startsWith(ex)).length===6,'request count');
    await E.history(a.id,side,'','rename','晴日');
    ok((await E.rooms(a.id,side))[0].title==='晴日','rename');
    db.tx(()=>{
      for(let k=0;k<125;k++)say(side,'第'+k+'則');
      for(let k=0;k<1600;k++)say(side,'不可見'+k,{hidden:true});
    });
    const tail=await E.history(a.id,side);
    ok(tail.length===100&&tail[0].text==='第25則'&&tail[99].text==='第124則','limit before visibility');
    const initial=await E.history(a.id,side,'線索');
    ok(initial.length===4&&await db.raw.chatIndex?.ready,'history worker did not finish');
    ok(JSON.stringify(initial)===JSON.stringify(await E.history(a.id,side,'線索')),'worker & scan disagree');
    if (!benchmark)return {queries:sent.length};
    db.run("DELETE FROM conversations WHERE id='bad_members'");
    const many=500;
    db.tx(()=>{
      for (let n=0;n<many;n++) {
        const id='room_'+n;
        addRoom(id,'direct',{note:'春'.repeat(1024)});
        db.run("UPDATE conversations SET title=?,members=? WHERE id=?",'對話 '+n,JSON.stringify(['actor_'+n]),id);
        for(let k=0;k<10;k++)say(id,'測試'.repeat(32),{attachment:'x'.repeat(2048)},'user');
      }
    });
    const paths=['/api/conversations','/api/core/direct-rooms','/api/core/direct-rooms?actor='+a.id+'&id='+side];
    const data=[];
    for(const path of paths){
      const body=await (await fetch(path)).text();
      const v=JSON.parse(body);
      data.push({bytes:new TextEncoder().encode(body).length,rows:(v.rooms||v).length,ms:[]});
    }
    for(let k=0;k<12;k++)for(const j of k%2?[0,1,2]:[2,1,0]){
      const start=performance.now();
      await E.local(paths[j]);
      data[j].ms.push(performance.now()-start);
    }
    ok(data[0].rows>=many&&data[1].rows>=many&&data[2].rows===1,'sample sizes');
    return data.map(({bytes,rows,ms})=>({bytes,rows,p50:ms.sort((a,b)=>a-b)[5]}));
  },process.env.TOOL_SCOPE_BENCH==='1');
  assert.deepEqual(errors,[]);
  console.log('✓ scoped picker, sealed history, visible variants, cancellations, edits and limits',JSON.stringify(summary));
} finally {
  await context.close();await browser.close();srv.close();
}
