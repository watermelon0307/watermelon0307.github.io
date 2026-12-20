import assert from 'node:assert/strict';
import {test} from 'node:test';
import {program,forModel,identify,interpret,packet,direct,lines,requests,arrange,sample,validAir,selectable,seconds} from '../../os/festival/rill.mjs';
import {notes} from '../../os/festival/rill-score.mjs';
import {flight} from '../../os/festival/shoal.mjs';
import {pages} from '../../os/festival/copy.mjs';
import {combine} from '../../os/festival/session.mjs';

const now=new Date().toISOString(),id='236bc7d0-cae6-4e16-a766-c0017f99bd70';
const frame={set:'coast',speaker:'私人演員',title:'出航',text:'晚安',feeling:'happy',exit:'choose',pos:1,
  slot:1,choices:['秘密結局','家'],at:now};
const show={id,rev:7,phase:'live',pos:1,after:0,enrolled:true,now,work:{mine:true,id:'7',sha:'f'.repeat(64),title:'試映',summary:'私稿'},
  totals:{votes:[0,1,0,0,0,0],marks:[0,1,0,0],requests:[0,1,0,0,0,0,0,0]},
  frames:[frame],director:'private-id',mine:{vote:1}};
const route={mode:'official',provider:'test server',model:'test id',bound:false};
const answer='A';

test('Only reviewed numeric presets can become a public score',()=>{
  assert.equal(lines.length,24);assert.equal(requests.length,8);
  const options=selectable(show.totals.requests);
  assert.deepEqual(options,[0,1,2,3,4,5,6,7,10,11]);
  const menu=program(show);
  const plan=interpret(answer,menu);
  assert.equal(plan.line,10);assert.equal(plan.move,1);assert.equal(plan.ai,true);
  assert.equal(interpret('\nA\n',menu),plan);
  assert(Object.values(menu).every(p=>[10,11].includes(p.line)&&p.move===1));
  for(const text of ['',null,'a','Z','AB','A, B','A.','[A]','A=1','42','{}','not json',answer+'yes','constructor','__proto__'])
    assert.throws(()=>interpret(text,menu),/rill_empty/);
  for(let mask=0;mask<256;mask++){
    const counts=Array.from({length:8},(_,i)=>(mask>>i)&1);
    const entries=program({...show,totals:{requests:counts}});
    assert(Object.keys(entries).length<=16);
    for(const [k,v] of Object.entries(entries)){
      assert.equal(interpret(k,entries),v);
      assert(mask===0?v.line<8:v.line>=8&&counts[Math.floor((v.line-8)/2)]===1);
    }
  }
  for(let i=0;i<24;i++){
    const p=arrange(plan,i);
    assert.equal(p.ai,false);
    const body=packet(show,'tab','profile',{...p,...frame,line:i});
    assert.equal(body.p_line,i);assert.equal(body.p_ai,false);
    assert.equal(body.p_confirm,true);assert.equal(body.p_op,'cast');
    assert(!JSON.stringify(body).includes('私人'));
  }
  assert.throws(()=>packet(show,'tab','profile',8));
  assert.equal(packet(show,'tab','profile',-1).p_line,-1);
});

test('No identity, script, private notes or arbitrary text can reach the model',()=>{
  const payload=forModel(show);
  assert.doesNotMatch(JSON.stringify(payload),/私人演員|出航|晚安|秘密結局|試映|私稿|private-id|236bc7/);
  assert.deepEqual(JSON.parse(payload.prompt).requests,[[requests[1],1]]);
  for(const k of ['set','feeling','exit'])assert.throws(()=>forModel({...show,frames:[{...frame,[k]:'script'}]}));
  for(const s of [{work:{mine:false}},{phase:'ended'},{enrolled:false},{totals:{requests:['who']}}]){
    assert.throws(()=>forModel({...show,...s}));
  }
});

test('Cancellation, stale roles, truncated replies and provider changes cannot select a segment',async()=>{
  const signal=new AbortController();
  let calls=0,active=true;
  const W={api:async(path,args)=>{
    assert.equal(path,'/api/ai/design');
    if(args.body){
      calls++;
      assert.deepEqual(args.body.expectedRoute,route);assert.equal(args.body.maxTokens,200);assert.equal(args.body.distinctRoutes,true);
      assert.deepEqual(signal.signal,args.signal);
    }
    return {route:{...route,unknown:'do not copy'},text:answer};
  }};
  const select=()=>direct(W,show,route,signal.signal,()=>active);
  await assert.rejects(identify({api:async()=>({route:{mode:'demo'}})}),/rill_model/);
  assert.deepEqual(await identify(W),route);assert.equal(calls,0);
  assert.equal((await select()).line,10);assert.equal(calls,1);
  for(const field of [{truncated:true},{route:{...route,model:'changed'}},{route:null},{text:'declined'}]){
    await assert.rejects(direct({api:async()=>({route,text:answer,...field})},show,route,signal.signal,()=>true),/rill_empty/);
  }
  const waiting=select();active=false;
  await assert.rejects(waiting,/STALE/);
  active=true;signal.abort();await assert.rejects(select(),/STALE/);
  assert.equal(calls,2);
});

test('Incomplete or unknown broadcasts are rejected before display and export',()=>{
  const cue={...sample(),at:now};
  const view={...show,frames:[{...frame,signals:[cue]}]};
  assert(validAir(frame));assert(validAir(view.frames[0]));
  for(const changes of [{signals:[]},{signals:false},{signals:0},{signals:[{...cue,at:'???'}]},{signals:Array(5).fill(cue)},
    {requested:8},{signals:[{...cue,ai:1}]},{signals:[{...cue,score:-1}]}]){
    assert.throws(()=>combine(null,{...show,frames:[{...frame,...changes}]},id,0),/NET/);
  }
  assert.throws(()=>combine(null,{...show,totals:{...show.totals,requests:['']},frames:[frame]},id,0),/NET/);
  const text=pages({...view,number:1,phase:'ended'},{rights:'原創',date:now})[0].text;
  assert(text.includes(lines[0]));
  assert.doesNotMatch(text,/private-id|236bc7|秘密結局|request|mine/);
});

test('The same clip is deterministic at any playback offset and all PCM tracks have headroom',()=>{
  const data=[0,1,2].map(notes);
  for(const pcm of data){
    assert.equal(pcm.length,24000*seconds);
    assert(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<.65));
    assert(pcm.some(x=>Math.abs(x)>.09));
  }
  assert.notDeepEqual(data[0],data[1]);assert.notDeepEqual(data[1],data[2]);
  for(let move=0;move<4;move++)for(let frame=0;frame<=9*60;frame++){
    const t=frame/60,pose=flight(t,move);
    assert(Object.values(pose).every(Number.isFinite));
    assert.deepEqual(flight(t,move),pose);
    if(frame>0){
      const prev=flight(t-1/60,move);
      assert(Math.hypot(prev.x-pose.x,prev.y-pose.y,prev.z-pose.z)<6);
    }
  }
});
