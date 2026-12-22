import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Festival,combine,fault} from '../../os/festival/session.mjs';
import {reviewed,pages} from '../../os/festival/copy.mjs';
import {calendar} from '../../os/air/program.mjs';
import * as v from '../../os/festival/views.mjs';
import {t} from '../../os/festival/strings.mjs';
import {script} from './story.mjs';
import '../../yw-stage.js';

const uuid=randomUUID,id=uuid(),now=new Date().toISOString();
const work={title:'潮聲',credit:'藏書室',summary:'在黃昏靠岸',id:'512',sha:'f'.repeat(64),rights:'original',status:'approved'};
const totals={votes:[0,1,0,0,0,0],marks:[0,0,2,0]};
const frame=(pos,text='燈亮了')=>({pos,text,title:'遠方',at:now,speaker:'船夫',set:'coast',feeling:'happy',slot:2,choices:[],exit:'line'});
const live=(rev=1)=>({id,work,now,rev,phase:'live',after:0,pos:rev,totals,frames:Array.from({length:rev},(_,i)=>frame(i+1))});
function setup(rpc){
  const notices=[],commands=[];
  let user=uuid(),off=0,privacy=0;
  const s=new Festival({
    rpc:async(name,p)=>{commands.push({name,p});if(p.p_leave)return {left:true};return rpc(name,p);},
    session:()=>({id:user}),ready:async()=>({state:'ok',me:{id:'a'.repeat(8)+'-aabb-4321-8aa3-'+'b'.repeat(12)}}),
    protectedMode:()=>true,protect:async()=>{privacy++;},listen:fn=>{s.pulse=fn;return ()=>{off++;};}
  },()=>true,r=>notices.push(r));
  s.resume();
  return {s,notices,commands,retire:()=>{user=uuid();},counts:()=>[off,privacy]};
}
test('identity changes invalidate an in-flight read or write and remove the subscription',async()=>{
  let release;
  const {s,retire,counts,notices}=setup(()=>new Promise(resolve=>{release=resolve;}));
  assert.deepEqual(counts(),[0,0]);
  await s.connect();assert.deepEqual(counts(),[0,1]);
  const op=s.write('schedule',{p_work:work.id});
  retire();release({id,revision:1,duplicate:false});
  await assert.rejects(op,/AUTH/);
  assert(!s.alive);assert(!s.info&&!s.target&&!s.me&&!s.pending);
  assert.deepEqual(counts(),[1,1]);assert.equal(notices.at(-1),'closed');
  s.pulse('festival');assert(!s.queue.handle);
});
test('a delayed projection from an old visit cannot replace the current page',async()=>{
  let release;
  const {s,commands}=setup(name=>name==='festival_state'?new Promise(resolve=>{release=resolve;}):{items:[],next:null,now});
  await s.connect();
  const opening=s.open({id});
  const oldTab=s.tab;
  s.pause();s.resume();
  await s.open({catalog:true,filter:'browse',stack:[]});
  release(live());await opening;
  assert(!s.info.frames);assert.notEqual(s.tab,oldTab);
  assert(commands.some(c=>c.p.p_leave&&c.p.p_tab===oldTab));
  assert(s.queue.handle);
  s.close();
  assert(!s.queue.handle);
});
test('explicit retry retains an immutable request id and exact manuscript, with a fresh local permission check',async()=>{
  let attempts=0,checks=0;
  const {s,commands}=setup(()=>{
    attempts++;if(attempts===1)throw fault('NET');
    if(attempts===2)return {};
    return {id:'31',duplicate:true};
  });
  try{
    await s.connect();
    const data=script();
    const send=s.write('publish',{p_script:data},async()=>{checks++;});
    data.roles[0].name='changed';
    await assert.rejects(send,/NET/);
    await assert.rejects(s.open(null),/PENDING/);
    assert.equal(attempts,1);
    await assert.rejects(s.retry(),/NET/);
    assert.equal((await s.retry()).duplicate,true);
    assert.equal(s.pending,null);
    assert.deepEqual(commands[2].p,commands[0].p);
    assert.equal(new Set(commands.map(c=>c.p.p_nonce)).size,1);
    assert.deepEqual(commands[2].p.p_script,script());
    assert.equal(checks,3);
  }finally{s.close();}
});
test('denied refresh purges seats and partial reads fail closed',async()=>{
  let n=0;
  const {s}=setup(()=>{if(++n===1)return live();throw fault('LINK_FESTIVAL_ACCESS');});
  try{
    await s.connect();await s.open({id});
    assert.equal(s.info.pos,1);
    await assert.rejects(s.refresh(),/ACCESS/);
    assert(!s.info);assert(!s.queue.handle);
  }finally{s.close();}
  const first=live(2),second={...live(3),after:1,frames:[{...frame(2),counts:totals},frame(3)]};
  const final=combine(first,second,id,1);
  assert.equal(final.frames.length,3);assert.deepEqual(final.frames[1].counts,totals);
  for(const extra of [{pos:2},{id:uuid()},{rev:1},{frames:[frame(2),frame(2)]},
    {phase:'planned'},{phase:'cancelled'},{totals:null},{work:{...work,sha:'0'.repeat(64)}}]){
    assert.throws(()=>combine(first,{...second,...extra},id,1),/NET/);
  }
});
test('projection renumbers manuscript references, omits role notes and refuses stale revisions',async()=>{
  const original=script(),s=structuredClone(original);
  s.roles[0].part='SECRET_PROFILE';s.roles[0].id='SECRET_ID';
  s.scenes.forEach(scene=>{for(const line of scene.lines)if(line.role)line.role='SECRET_ID';});
  s.scenes[1].id=s.scenes[0].choices[0].to='SECRET_SCENE';
  const safe=YWStage.projection(s);
  assert.deepEqual(safe,original);
  assert.doesNotMatch(JSON.stringify(safe),/SECRET/);
  assert(s.roles[0].part);
  assert.throws(()=>YWStage.projection({...s,cast:[{cid:'private'}]}));
  const record={id,rev:2,title:'旅途',script:safe};
  await reviewed({api:async()=>structuredClone(record)},record);
  for(const diff of [{rev:3},{title:'別的稿'},{script:s},{id:uuid()}])
    await assert.rejects(reviewed({api:async()=>({...record,...diff})},record),/STALE/);
});

test('replays split on complete lines, remove participant identifiers and hidden options, and stay inside the file limit',()=>{
  const secret='hidden123';
  const x={...live(),phase:'ended',started:now,number:3,players:[secret],frames:Array.from({length:240},(_,i)=>({
    ...frame(i+1,'海'.repeat(583)+'-cue-'+(i+1)+'!'),title:'A'.repeat(60),speaker:'B'.repeat(32),
    votes:[secret],chosen:0,choices:['港口',secret]
  }))};
  const parts=pages(x,{date:now,narration:'旁白',rights:'原創作品'});
  assert(parts.length>1);
  assert.equal(new Set(parts.map(d=>d.id)).size,parts.length);
  for(const p of parts){
    assert(p.title.length<=100);
    assert(Buffer.byteLength(p.text)<=128*1024);
    assert(!JSON.stringify(p).includes(secret));
    assert.equal(p.op,'create');
    assert.equal(p.kind,'text');
  }
  const words=parts.map(p=>p.text).join(' ');
  assert.equal(words.match(/港口/g).length,240);
  assert.deepEqual([...words.matchAll(/-cue-(\d+)!/g)].map(m=>+m[1]),Array.from({length:240},(_,i)=>i+1));
  assert.throws(()=>pages(live(),{}),/STALE/);
});
test('group radio and public shows share the calendar writer without key collisions',async()=>{
  const entries=[];
  const w={api:async(path,{body})=>{assert.equal(path,'/api/todos');entries.push(body);}};
  const x={id,phase:'planned',due:now};
  await calendar(w,x,'A',()=>true);
  for(const label of ['B','C'])await calendar(w,x,label,()=>true,'angel-festival');
  assert.notEqual(entries[0].eventKey,entries[1].eventKey);
  assert.equal(entries[1].eventKey,entries[2].eventKey);
  await assert.rejects(calendar(w,x,'D',()=>false,'angel-festival'));
  assert.equal(entries.length,3);
});
test('markup escapes story text including the local preflight; all labels have five language entries',()=>{
  const malicious='</button><img src="x">';
  const s=script();
  s.roles[0].name=malicious;
  s.scenes[0].lines[0].text=malicious;
  const content=v.preview({title:malicious,script:s},true,false).html;
  const x=live();x.frames[0].text=malicious;x.work={...work,title:malicious};
  const html=v.show(x,0).html;
  for(const text of [content,html]){
    assert(!text.includes('<img'));assert(text.includes('&lt;img'));
  }
  const src=f=>readFileSync(new URL('../../os/festival/'+f+'.mjs',import.meta.url),'utf8');
  const terms=src('strings').split('\n').filter(line=>line.split('|').length===5&&!line.includes('||')).map(line=>line.split('|'));
  const dict=new Map(terms.map(r=>[r[0],r]));
  assert.equal(terms.length,dict.size);
  try{
    for(const [n,lang] of ['zh-Hant','zh-Hans','ja','ko','en'].entries()){
      globalThis.WarmthI18n={lang:()=>lang};
      for(const row of terms){assert(row[n]);assert.equal(t(row[0]),row[n]);}
    }
    for(const file of ['views','app','rill','rill-player','rill-control','rill-views','copy']){
      // Only the fixed model instruction is not UI. Keep the entire
      // caption, song, scene and request catalog under the locale check.
      const ui=file==='rill'?src(file).replace(/^    system:'[^'\\\n]+',$/m,''):src(file);
      for(const [,key] of ui.matchAll(/'([^'\\\n]*)'/g)){
        if(/\p{Script=Han}/u.test(key))assert(dict.has(key),key);
      }
    }
  }finally{delete globalThis.WarmthI18n;}
});
