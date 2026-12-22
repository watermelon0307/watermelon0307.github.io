import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {AirSession,fault} from '../../os/air/session.mjs';
import {archive,calendar,castList,hostCopy,write,review,roundup} from '../../os/air/program.mjs';
import {bar,lengthMs,scores} from '../../os/air/music.mjs';
import {t} from '../../os/air/strings.mjs';
import * as view from '../../os/air/views.mjs';

const now=new Date().toISOString();
const live={id:'demo',host:true,room:'group',owner:'host',me:'host',cursor:'c1',scope:'old',phase:'live',feed:[],edition:4,now};
function client(rpc) {
  const notices=[],commands=[];
  let id='owner',off=0;
  const s=new AirSession({
    rpc:(name,p)=>{commands.push({name,p});return rpc(name,p);},
    session:()=>({id}),
    ready:async()=>({state:'ok',me:{id:'host',nickname:'M'}}),
    listen:fn=>{s.pulse=fn;return ()=>{off++;};}
  },()=>true,reason=>notices.push(reason));
  s.resume();
  return {s,notices,commands,switchUser:()=>id='other',count:()=>off};
}
test('per-frame account retirement clears projections, receipts and subsequent callbacks',async()=>{
  let finish;
  const {s,notices,count,switchUser}=client(name=>name==='air_state'?live:new Promise(resolve=>{finish=resolve;}));
  await s.open(live.id);
  const t=s.change('hand');
  assert.ok(s.pending);
  switchUser();
  finish({id:live.id,rev:10});
  await assert.rejects(t,/AUTH/);
  assert.equal(s.alive,false);
  for(const k of ['target','show','earlier','pending','me','lobby'])assert.equal(s[k],null);
  assert.ok(notices.at(-1)==='closed'&&count()===1);
  s.pulse('air');s.resume();
  assert.equal(s.timer,0);
});
test('confirm on manual retry only, reuse nonce, no redelivery if the next state read fails',async()=>{
  let finish,n=0,ack=false;
  const {s,notices,commands}=client(name=>{
    if (name==='air_state') {
      if (ack)throw fault('NET');
      return live;
    }
    if (++n===1)return new Promise(resolve=>{finish=resolve;});
    ack=true;
    return {id:live.id,rev:15,duplicate:true};
  });
  try {
    await s.open(live.id);
    const body={text:'title'};
    const t=s.change('note',body);
    body.text='changed';
    await assert.rejects(s.change('note',body),/PENDING/);
    s.pause();
    finish({id:live.id,rev:15});
    await assert.rejects(t,/RETIRED/);
    assert.equal(s.pending.args.p_body.text,'title');
    s.resume();await s.refresh();
    assert.equal(n,1);
    const r=await s.retrySend();
    assert.equal(r.duplicate,true);
    assert.equal(s.pending,null);
    assert.equal(s.show,null);
    assert.equal(s.error.code,'NET');
    const calls=commands.filter(c=>c.name==='air_action');
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0].p,calls[1].p);
    assert.equal(calls[0].p.p_edition,4);
    assert.ok(notices.includes('fault'));
  } finally {s.close();}
});
test('no stale history merge or cached access on membership change',async()=>{
  let removed=false;
  const {s}=client((name,p)=>{
    if (removed)throw fault('LINK_AIR_ACCESS');
    if (p.p_before)return {...live,cursor:'hidden',feed:[{seq:1}]};
    return {...live,more:true,feed:[{seq:2}]};
  });
  try{
    await s.open(live.id);
    await assert.rejects(s.older(),/LINK_AIR_STALE/);
    assert.equal(s.earlier,null);
    await assert.rejects(s.change('question',{}, {...live,scope:'different'}),/LINK_AIR_STALE/);
    removed=true;
    await assert.rejects(s.refresh(),/LINK_AIR_ACCESS/);
    assert.equal(s.show,null);
    assert.equal(s.timer,0);
    assert.equal(s.pending,null);
  }finally{s.close();}
});
test('static assets and both mobile feeds always escape text and announce actual access',()=>{
  const entry={seq:2,at:now,kind:'chat',text:'<script>alert(1)</script>',name:'</b><img src=x>'};
  const line=view.line(entry).html;
  assert.doesNotMatch(line,/<script|<img/);
  assert.match(line,/&lt;script/);
  assert.equal(view.composer({...live,muted:true}),'');
  assert.equal(view.composer({...live,phase:'ended'}),'');
  assert.doesNotMatch(view.composer({...live,host:false}).html,/value="note"/);
  assert.doesNotMatch(view.speech({...live,voice:false},null,true).html,/data-act="(listen|speak|hand)"/);
  assert.doesNotMatch(view.story({...live,host:false,title:'ok'}).html,/data-act="(end|roster|cast)"/);
});
test('one personal calendar key per show and export of the reviewed presenter fields only',async()=>{
  const writes=[],W={api:(p,{body})=>writes.push({p,body})};
  const show={...live,title:'Open',number:1,phase:'planned',due:now};
  for(const title of ['One','Two'])await calendar(W,show,title,()=>true);
  await calendar(W,{...show,id:'other'},'New',()=>true);
  await assert.rejects(calendar(W,show,'New',()=>false));
  assert.match(writes[0].body.eventKey,/^[0-9a-f]{32}$/);
  assert.equal(writes[0].body.eventKey,writes[1].body.eventKey);
  assert.notEqual(writes[0].body.eventKey,writes[2].body.eventKey);
  assert.deepEqual(Object.keys(writes[0].body).sort(),['due','eventKey','title']);
  const doc=archive({...show,phase:'ended',entries:[
    {kind:'note',author:'host',text:'notes',name:'PRIVATE'},
    {kind:'play',author:'host',track:'song',text:'PRIVATE'},
    {kind:'cast',author:'host',artist:'Maple',text:'script'},
    ...['note','chat','question','cast','song'].map(kind=>({kind,author:'PRIVATE',text:'PRIVATE'}))
  ]},{date:'today',track:()=> 'Song'});
  assert.equal(doc.text,'Open\n\ntoday\n\nnotes\n\n♫ Song\n\nAI · Maple\nscript');
  assert.doesNotMatch(JSON.stringify(doc),/PRIVATE|host|demo|group/);
});
test('model draft denied on stale host seat, revoked actor or changed model',async()=>{
  const actor={id:'maple',name:'Maple',createdAt:11,excerpt:'quiet',secrets:'PRIVATE'};
  const route={provider:'test',model:'one',char:'ok',mode:'own'};
  let result=route,seat=live,profile=actor,calls=0;
  const W={api:async(p,{body})=>{
    if(p==='/api/core/stage/actors')return [actor];
    if(p.startsWith('/api/core/stage/actors/'))return profile;
    assert.equal(p,'/api/ai/design');calls++;
    assert.equal(body.maxTokens,300);
    assert.equal(body.distinctRoutes,true);
    assert.doesNotMatch(JSON.stringify(body),/PRIVATE|hostName|listenerId/);
    return {route:result,text:'Hello'};
  }};
  const person=(await castList(W))[0];
  assert.deepEqual(person,{cid:'maple',name:'Maple',created:11});
  const content=hostCopy({...person,listenerId:'PRIVATE'},'Sky','','en');
  const opts={W,s:{show:live,call:()=>seat},show:live,actor:person,content,preview:{route,excerpt:actor.excerpt},
    signal:new AbortController().signal,current:()=>true};
  seat={...live,host:false};await assert.rejects(write(opts));
  seat={...live,edition:5};await assert.rejects(write(opts));
  seat=live;profile={...actor,createdAt:12};await assert.rejects(write(opts));
  assert.equal(calls,0);
  profile=actor;
  const d=await write(opts);assert.equal(d.text,'Hello');
  profile={...actor,excerpt:'changed'};await assert.rejects(review(W,d));
  profile=actor;result={...route,model:'two'};await assert.rejects(write(opts));
});
test('inconsistent or cancelled replay cannot create a reviewed copy',async()=>{
  const show={...live,phase:'ended',feed:[{seq:1}],more:true};
  await assert.rejects(roundup({show,call:async()=>show},show,()=>true,()=>{}),/POSITION/);
  await assert.rejects(roundup({show},show,()=>false,()=>{}),/POSITION/);
});
test('original scores fit the clock and all supported languages resolve every label',()=>{
  for(const name of Object.keys(scores)) {
    const notes=Array.from({length:16},(_,i)=>bar(name,i)).flat();
    assert.ok(notes.length>=160);
    assert.ok(notes.every(n=>n.hz>=32&&n.hz<=2000&&n.at>=0&&n.at<lengthMs/1000&&n.hold>0));
  }
  const script=f=>readFileSync(new URL('../../os/air/'+f+'.mjs',import.meta.url),'utf8');
  const rows=script('strings').split('\n').map(r=>r.split('|')).filter(r=>r.length===5);
  assert.ok(rows.length>=200);
  assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
  const keys=new Set(rows.map(r=>r[0]));
  for(const k of (script('app')+'\n'+script('views')+'\n'+script('poll')+'\n'+script('replay')+'\n'+script('bookmarks')+'\n'+script('questions')).matchAll(/\bt\('([^']+)'\)/g))assert.ok(keys.has(k[1]),k[1]);
  for(const [i,lang] of ['zh-Hant','zh-Hans','ja','ko','en'].entries()){
    globalThis.WarmthI18n={lang:()=>lang};
    for(const row of rows){assert.ok(row[i]?.trim());assert.equal(t(row[0]),row[i]);}
  }
  delete globalThis.WarmthI18n;
});
