// Real local database and vector index. All rows are synthetic.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser();
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/\/embeddings(?:[?#]|$)/.test(r.url()))requests.push(r.method());});
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_candidates',login:'local-strict',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMem?._app(),null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    const V=YWVecMem, {db}=V._app(), stamp=Date.now()-1e6;
    const room='test-room',cid='test-reader';
    const provider=await fetch('/api/providers',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({kind:'openai',name:'Local fixture',baseUrl:'https://vectors.test/v1',
        apiKey:'local-fixture',model:'fixture',makeDefault:true})});
    if(!provider.ok)throw Error('Test provider was not stored');
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      cid,'測試',JSON.stringify({proactiveOff:true}),stamp,stamp);
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      room,JSON.stringify([cid]),stamp+3,stamp+3,stamp);
    const query='植物園裡的黃花風鈴木開花了';
    const hist=[1,2,3].map(n=>({id:'card'+n,content:query+'。第'+n+'次。',sender:'user',kind:'text',createdAt:stamp+n}));
    for(const m of hist)db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,?,?,?)',
      m.id,room,m.sender,m.kind,m.content,m.createdAt);
    // Never hand a query to the network. The local double only emits a
    // deterministic vector for these three disposable test messages.
    const calls=[];
    window.ywFx=async function(url,init){
      if(url!=='https://vectors.test/v1/embeddings')throw Error('unexpected route');
      calls.push(JSON.parse(init.body).input.length);
      const data=Array.from({length:calls.at(-1)},(_,index)=>({index,embedding:[1,.5,.25]}));
      return new Response(JSON.stringify({data}),{headers:{'Content-Type':'application/json'}});
    };
    await V.rebuild(cid);
    const indexed=await V.count(cid);
    const indexedRequests=calls.splice(0);
    const searches=[
      {before:stamp+1}, {after:stamp+3}, {before:stamp+3,after:stamp+1,exclude:{card2:true}},
      {exclude:{card1:true,card2:true,card3:true}}, {from:stamp+4},{to:stamp+1},
      {conversation:'different-room'},{types:['mem']},
    ];
    const results=[];
    for(const filters of searches) results.push((await V.search(cid,query,filters)).length);
    const conv={type:'direct',id:room,settings:{}};
    const note=await V.note(V._app(),{id:cid},conv,hist,{});
    const skipped=calls.splice(0);
    const settings={after:stamp+1,before:stamp+3};
    const hits=await V.search(cid,query,settings);
    const used=calls.splice(0);
    const second=await V.search(cid,query,{localOnly:true,...settings});
    const abort=new AbortController();abort.abort();
    const cancelled=await V.search(cid,query,{signal:abort.signal});
    // A provider can reject with a normal network error on abort. Changing
    // mode must stop its request without marking this provider unavailable.
    const fast=window.ywFx;
    let aborted=false,started;
    const pending=new Promise(done=>{started=done});
    window.ywFx=(url,init)=>new Promise((resolve,reject)=>{
      init.signal.addEventListener('abort',()=>{aborted=true;reject(Error('cancel'));},{once:true});
      started();
    });
    const running=V.search(cid,query,settings);
    await Promise.race([pending,new Promise((_,no)=>setTimeout(()=>no(Error('pending timeout')),4000))]);
    V.setCfg({mode:'local'});
    const fallback=await running;
    window.ywFx=fast;
    const afterSwitch=await V.search(cid,query,settings);
    const disabled=calls.splice(0);
    V.setCfg({mode:'auto'});
    const resumed=await V.search(cid,query,settings);
    const restored=calls.splice(0);

    // Local-only rows must still be ranked if all API-backed rows are excluded.
    V.setCfg({mode:'local'});
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,'user','text',?,?)",
      'card4',room,query+'。第四次。',stamp+4);
    await V.rebuild(cid);
    V.setCfg({mode:'auto'});
    const mixed=await V.search(cid,query,{after:stamp+3});
    const summary=rows=>rows.map(h=>[h.via,h.id]);
    const privacy={aborted,disabled,restored,fallback:summary(fallback),afterSwitch:summary(afterSwitch),
      resumed:summary(resumed),mixed:summary(mixed)};
    // Exercise both kinds of sources with an already loaded local index. The
    // source check must stay current even when an indexing event was missed.
    V.setCfg({mode:'local'});
    const phrases=['鳥類攝影展在附近的木屋','花店買了六枝白玫瑰','森林步道遇見了小松鼠',
      '寫生用的紙張放在畫板下','社團旅行訂好了旅館','做了新的蘋果派食譜','一張明信片寄給研究室',
      '修剪枝葉需要特別的工具','爺爺教我認識香草','記得澆水和換盆','河岸騎腳踏車','新的園藝筆記本'];
    const otherRoom='secondary';
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'group','',?,?,?,?)",
      otherRoom,JSON.stringify([cid]),stamp+9,stamp+9,stamp);
    for (const [i,text] of phrases.entries()) {
      const content=query+'，'+text;
      if(i<8)db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,'user','text',?,?)",
        'x'+i,i===5?otherRoom:room,content,stamp+10+i);
      else db.run("INSERT INTO memories(id,character_id,content,source,created_at) VALUES(?,?,?,'user',?)",
        'x'+i,cid,content,stamp+10+i);
    }
    db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES('xt',?,0,2,?)",room,stamp);
    db.run("UPDATE messages SET turn_id='xt',variant=0 WHERE id='x4'");
    await V.rebuild(cid);
    const reads=[];
    const opts={localOnly:true,from:stamp+10,limit:15};
    const get=db.get,all=db.all;
    function track(method) {
      return function(sql,...params) {
        const src=/FROM\s+(messages|memories|conversations)\b/i.exec(sql);
        if (src) reads.push(src[1]);
        return method.call(db,sql,...params);
      };
    }
    db.all=track(all);db.get=track(get);
    const before=(await V.search(cid,query,opts)).map(h=>h.id);
    db.all=all;db.get=get;
    db.run("UPDATE messages SET deleted_at=? WHERE id='x0'",stamp);
    db.run("UPDATE messages SET sender='someone' WHERE id='x1'");
    db.run("UPDATE messages SET content='edited' WHERE id='x2'");
    db.run("UPDATE messages SET meta=? WHERE id='x3'",JSON.stringify({noMem:true}));
    db.run("UPDATE turns SET active_variant=1 WHERE id='xt'");
    db.run("UPDATE conversations SET members='[]' WHERE id=?",otherRoom);
    db.run("UPDATE memories SET kind='dream' WHERE id='x8'");
    db.run("UPDATE memories SET state='待你同意' WHERE id='x9'");
    db.run("UPDATE memories SET character_id='someone' WHERE id='x10'");
    const after=(await V.search(cid,query,opts)).map(h=>h.id);
    const bulk={reads,before,after};
    // One valid memory remains. Automatic recall must observe the same
    // character-specific cooldown as the keyword path, including a warm index.
    const key='mem:cool:'+cid;
    const at=V._app().now().getTime();
    const read=async()=>{
      let select;
      const text=await V.note(V._app(),{id:cid},conv,hist,{onReady:(_,pick)=>{select=pick;}});
      return [text.includes(phrases[11]),!!V.lastNote(cid)?.lines.some(line=>line.includes(phrases[11])),
        select?.()?.evidence.some(item=>item.id==='x11')??false];
    };
    db.setSetting('mem:cool:another-reader',{x11:at+864e5});
    const visible=await read();
    db.setSetting(key,{x11:at+864e5});
    const muted=await read();
    const manual=(await V.search(cid,query,opts)).some(h=>h.id==='x11');
    db.setSetting(key,{x11:at-1});
    const expired=await read();
    db.setSetting(key,{});
    const restoredNote=await read();
    const cooldown={visible,muted,manual,expired,restoredNote};
    return {cooldown,bulk,privacy,indexed,indexedRequests,skipped,results,note,used,
      hits:hits.map(h=>[h.via,h.id]),local:second.map(h=>[h.via,h.id]),cancelled,other:calls};
  });
  console.log('Embedding query counts',JSON.stringify(result));
  const included=[true,true,true];
  assert.deepEqual(result.cooldown,{visible:included,muted:[false,false,false],manual:true,expired:included,restoredNote:included});
  assert.equal(result.indexed.msg,3);
  assert.equal(result.indexed.api,3);
  assert.deepEqual(result.results,Array(8).fill(0));
  assert.equal(result.note,'');
  assert.deepEqual(result.used,[1]);
  assert.deepEqual(result.hits,[['api','card2']]);
  assert.deepEqual(result.local,[['local','card2']]);
  assert.deepEqual(result.cancelled,[]);
  assert.deepEqual(result.other,[]);
  assert.deepEqual(result.skipped,[]);
  assert.deepEqual(result.privacy,{
    aborted:true,disabled:[],restored:[1],fallback:[['local','card2']],afterSwitch:[['local','card2']],
    resumed:[['api','card2']],mixed:[['local','card4']]
  });
  const {reads,before,after}=result.bulk;
  assert.deepEqual(before.slice().sort(),Array.from({length:12},(_,i)=>'x'+i).sort());
  assert.deepEqual(after,before.filter(id=>['x6','x7','x11'].includes(id)));
  assert.deepEqual(reads.sort(),['memories','messages']);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}
