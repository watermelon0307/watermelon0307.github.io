import assert from 'node:assert/strict';
import {test} from 'node:test';
import {TableSession,fault} from '../../os/table/session.mjs';
import {promptFor,draft} from '../../os/table/performer.mjs';
import {h} from '../../os/table/ui.mjs';
import {parseStory,inspect} from '../../os/table/story.mjs';
import modules from '../../os/trpg-modules.js';
const two=`:: StoryTitle
葉子的旅行

:: 風口
看一看 [[小徑->山下]] [[後退->街角]]
:: 山下
紅色的葉子。
:: 街角
[[再看一次->風口]]`;

test('parse originals and static Twine / Twee, forward and cyclic links',()=>{
  for (const m of modules.LIST) {
    const doc=inspect(m,modules);
    const fromFile=parseStory(JSON.stringify({format:'warmth.table.module/1',module:doc}),modules);
    assert.equal(fromFile.scenes.length,m.scenes.length);
    assert.equal(fromFile.npcs.length,m.npcs.length);
    assert.equal(fromFile.truth,m.truth);
  }
  const a=parseStory(two,modules);
  assert.equal(a.title,'葉子的旅行');
  assert.equal(a.endings.length,1);
  assert.equal(a.scenes.length,2);
  assert.equal(a.scenes[1].exits[0].to,a.scenes[0].id);
  assert.equal(a.scenes[0].finale[0].ending,a.endings[0].id);
  const fromData=parseStory(JSON.stringify({startnode:2,passages:[
    {name:'抵達',pid:1,text:'到了'}, {name:'起點',pid:2,text:'[[抵達<-下車]]'}
  ]}),modules);
  assert.equal(fromData.scenes[0].name,'起點');
  assert.equal(fromData.scenes[0].finale[0].label,'下車');
});

test('reject scripts, bad references, duplicate IDs, oversized, unplayable or incompatible files',()=>{
  for (const bad of ['[]','{',':: a\n[[link]]',two.replace('紅色','<<link>>'),two.replace('山下]]','山上]]'),
    two.replace('紅色','(set: $a to 1)'),two.replace(':: 山下',':: 風口'), 'a'.repeat(192*1024+1)])
    assert.throws(()=>parseStory(bad,modules),{code:'STORY_INVALID'});
  for (const change of [m=>m.scenes.push(m.scenes[0]),m=>m.scenes[0].finale=[],
    m=>m.scenes[0].exits[0].need=['bad'],m=>m.scenes[0].spots=[{id:'a',label:'a',at:[1,-1],text:'b'}],
    m=>m.scenes[0].spots=[{id:'a',label:'a',check:{attr:'heart'}}],
    m=>m.rating='unknown',m=>m.scenes[0].read='z'.repeat(1501)]) {
    const m=parseStory(two,modules);
    change(m);
    assert.throws(()=>inspect(m,modules),{code:'STORY_INVALID'});
  }
});

test('no forged HTML fragments from remote data',()=>{
  const hostile='</button><img src=x onerror="bad()">';
  const tree=h`<button title="${hostile}">${['<b>',{html:hostile},h`<small>${hostile}</small>`]}</button>`;
  assert.doesNotMatch(tree.html,/<img|<b>/);
  assert.match(tree.html,/&lt;img/);
  assert.match(tree.html,/<small>/);
});

function guest() {
  return {
    state:{phase:'active',turn:1,rev:11,module:'題目',truth:'PRIVATE_TRUTH',
      scene:{name:'門口',read:'桌上有地圖',gm:'PRIVATE_SCENE',spots:[{label:'詢問',text:'PRIVATE_SPOT'}],
        npcs:[{name:'守衛',secret:'PRIVATE_SECRET'}]},clues:[]},
    seat:1,perspective:'player',notebook:{body:'PRIVATE_NOTE'},
    cast:[{name:'阿秋',seat:1,title:'林務員',ai:true,ownerName:'PRIVATE_USERNAME'}],
    history:[{op:'say',entry:{text:'PRIVATE_SAY'}},{op:'act',entry:{text:'一起看地圖嗎？',note:'PRIVATE'}}]
  };
}
test('an AI player cannot be handed a GM packet or see notebook/owner/hidden fields',()=>{
  const payload=guest();
  const a=promptFor(payload,11,1,'說話直率','zh-Hant');
  assert.doesNotMatch(a.prompt,/PRIVATE/);
  assert.match(a.prompt,/直率/);
  assert.match(a.prompt,/一起看/);
  payload.guide={truth:'PRIVATE_TRUTH',characters:[]};
  assert.throws(()=>promptFor(payload,11,1,'','en'));
  payload.perspective='gm';
  assert.throws(()=>promptFor(payload,11,1,'','en'));
  assert.match(promptFor(payload,11,0,'','en').prompt,/PRIVATE_TRUTH/);
  assert.throws(()=>promptFor(payload,10,0,'','en'));
});
test('a revoked user or late response must not display a draft or publish an AI action',async()=>{
  let requests=0,contexts=0;
  const route={mode:'own',model:'fixture',provider:'local'};
  const session={
    game:{game:'g',rev:11,readyAI:true},enabled:true,check(){},
    async call(name,args) {
      assert.equal(name,'context');assert.equal(args.p_seat,1);
      if (++contexts>1) throw fault('LINK_TABLE_CONSENT');
      return guest();
    }
  };
  const signal=new AbortController().signal;
  const W={async api(path,{body}) {
    requests++;
    assert.equal(path,'/api/ai/design');
    assert.doesNotMatch(JSON.stringify(body),/PRIVATE/);
    return {route,text:'only in the unit test'};
  }};
  const opts={W,session,seat:1,rev:11,style:'',expectedRoute:route,locale:'en',signal};
  await assert.rejects(draft(opts),{code:'LINK_TABLE_CONSENT'});
  assert.equal(requests,1);
  session.game.rev=12;
  await assert.rejects(draft(opts),{code:'LINK_TABLE_STALE'});
  assert.equal(requests,1);
});

function setup(rpc) {
  const owner={id:'me'};
  const events=[];
  const s=new TableSession({
    session:()=>owner,
    ready:async()=>({state:'ok',me:{id:'u',nickname:'name'}}),
    listen:()=>()=>{},
    rpc:async(name,args)=>name==='table_lobby'?{games:[],v:1}:rpc(name,args)
  },(type,data)=>events.push({type,data}));
  s.resume();
  return {s,owner,events};
}
test('lost acknowledgement retry repeats exactly the same nonce and expected revision',async()=>{
  const calls=[];
  const {s}=setup((name,args)=>{
    if (name==='table_change') {
      calls.push(structuredClone(args));
      if (calls.length===1) throw fault('NET');
      return {game:'g',rev:9,duplicate:true};
    }
    if (name==='table_state') return {game:'g',rev:calls.length?9:8,history:[]};
  });
  try {
    await s.connect();
    await s.open('g');
    await assert.rejects(s.change('pass',{seat:2}),{code:'NET'});
    await s.refresh(true);
    assert.equal(s.game.rev,9);
    await assert.rejects(s.change('pass',{seat:2}),{code:'PENDING'});
    await s.retryCommand();
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0],calls[1]);
    assert.equal(calls[1].p_rev,8);
  } finally {s.close();}
});
test('late results after account switch, reset, or access loss must not replace a room',async()=>{
  let release;
  const {s,owner}=setup((name,args)=>{
    assert.equal(name,'table_state');
    if (args.p_game==='lost') throw fault('LINK_TABLE_ACCESS');
    return new Promise(resolve=>{release=()=>resolve({game:args.p_game,rev:1,history:[]});});
  });
  try {
    await s.connect();
    const one=s.open('one');
    const finish=release;
    const two=s.open('two');
    release(); await two;
    finish(); await assert.rejects(one,{code:'RETIRED'});
    assert.equal(s.game.game,'two');
    await assert.rejects(s.open('lost'),{code:'LINK_TABLE_ACCESS'});
    assert.equal(s.game,null);
    const late=s.open('three');
    owner.id='other'; release();
    await assert.rejects(late,{code:'AUTH'});
    assert.equal(s.game,null);
    assert.equal(s.alive,false);
  } finally {s.close();}
});

test('discard retry only on explicit choice, never roll back a committed request',async()=>{
  let release,count=0;
  const {s,events}=setup(async name=>{
    if(name==='table_change') {
      count++;
      await new Promise(resolve=>{release=resolve;});
      throw fault('NET');
    }
    if(name==='table_state')return {game:'g',rev:count?3:2,history:[]};
  });
  try {
    await s.connect();
    await s.open('g');
    const first=s.change('check',{seat:1,attr:'heart'});
    assert.throws(()=>s.stopRetry(),{code:'PENDING'});
    release();
    await assert.rejects(first,{code:'NET'});
    assert.ok(s.pending);
    s.stopRetry();
    await s.refresh(true);
    assert.equal(s.pending,null);
    assert.equal(s.game.rev,3);
    await assert.rejects(s.retryCommand(),{code:'PENDING'});
    assert.equal(count,1);
    assert.deepEqual(events.filter(e=>e.type==='receipt').map(e=>e.data),[null,null]);
  } finally {s.close();}
});
test('canceling a microphone request frees the caller and stops a late stream before any signal',async t=>{
  const {VoiceRoom}=await import('../../os/table/voice.mjs');
  const update=()=>{};
  let grant,stopped=0;
  const media={getUserMedia:()=>new Promise(resolve=>{grant=resolve;})};
  for(const [name,value] of Object.entries({navigator:{mediaDevices:media},isSecureContext:true,RTCPeerConnection:class{}})){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else delete globalThis[name];});
    Object.defineProperty(globalThis,name,{value,configurable:true});
  }
  const session={game:{game:'test'},alive:true,enabled:true,check(){},L:{protectedMode:()=>false,rpc:async()=>({protected:false})},call(){assert.fail('canceled before join');}};
  const room=new VoiceRoom(session,null,update);
  const ready=room.enter();
  assert.equal(room.call.pending,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof grant,'function');
  room.leave();
  await ready;
  grant({getTracks:()=>[{stop(){stopped++;}}]});
  await Promise.resolve();
  assert.equal(stopped,1);
  assert.equal(room.call,null);
  assert.ok(!room.stream);
});
test('every TABLE label has a single five-language entry',async()=>{
  const {readFile,readdir}=await import('node:fs/promises');
  const dir=new URL('../../os/table/',import.meta.url);
  const sets=new Set();
  for (const line of (await readFile(new URL('strings.mjs',dir),'utf8')).split('\n').filter(l=>l.includes('|')&&!l.includes('||')&&!/split\(/.test(l))) {
    const row=line.split('|');
    assert.equal(row.length,5,line);
    assert.ok(row.every(v=>v.trim()),line);
    assert.equal(sets.has(row[0]),false,row[0]);
    sets.add(row[0]);
  }
  assert.ok(sets.size>=350);
  for(const name of (await readdir(dir)).filter(n=>n.endsWith('.mjs'))){
    const body=await readFile(new URL(name,dir),'utf8');
    for(const [,zh] of body.matchAll(/\bt\('([^']+)'\)/g))assert.ok(sets.has(zh),zh);
  }
});

test('library restoration is append-only, scoped, validated and repeatable',async t=>{
  const {mergeLibrary,prepareLibrary,libraryKey}=await import('../../os/table/portable.mjs');
  const old={...modules.clean(modules.LIST[0],'custom').mod,id:'shared',title:'原有書籍'};
  const edited={...old,title:'從檔案匯入',endpoint:'PRIVATE',script:'bad'};
  const copy=docs=>({format:'warmth.table.library/1',text:JSON.stringify(docs)});
  const previous=JSON.stringify([old]);
  const input=copy([edited]);
  const result=mergeLibrary(input,previous,modules);
  assert.deepEqual(JSON.parse(result).map(b=>b.title),['原有書籍','從檔案匯入']);
  assert.equal(mergeLibrary(input,result,modules),result);
  assert.doesNotMatch(result,/PRIVATE|script":"bad/);
  assert.throws(()=>mergeLibrary({...input,format:'bad'},previous,modules));
  assert.throws(()=>mergeLibrary(copy([{...old,id:'constructor'}]),previous,modules));
  assert.throws(()=>mergeLibrary(input,'{',modules));
  globalThis.TRPGModules=modules;
  t.after(()=>{delete globalThis.TRPGModules;});
  const store=new Map([[libraryKey,previous]]);
  const commit=prepareLibrary(input,{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)});
  store.set(libraryKey,'[]');
  assert.throws(commit,/其他視窗/);
  assert.deepEqual([...store.values()],['[]']);
});

test('an early lobby timer cannot suppress the next room refresh when no realtime notification arrives',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date'],now:100000});
  const seen=[];
  const {s}=setup(async(name,args)=>{
    assert.equal(name,'table_state');
    seen.push([args.p_game,args.p_known]);
    return {game:args.p_game,rev:args.p_known===null?1:2,history:[]};
  });
  const advance=async ms=>{
    t.mock.timers.tick(ms);
    if(s.refreshing)await s.refreshing;
    await Promise.resolve();
  };
  try {
    await s.connect();
    s.plan(170);
    await s.open('alpine');
    await advance(13600);
    assert.deepEqual(seen,[['alpine',null],['alpine',1]]);
    assert.equal(s.game.rev,2);
    s.plan(0);
    await s.open('dock');
    await advance(13600);
    assert.deepEqual(seen.slice(2),[['dock',null],['dock',1]]);
    s.pause();
    await advance(60000);
    assert.equal(seen.length,4);
    s.resume();
    await advance(20);
    assert.equal(seen.length,5);
  } finally {s.close();}
});
