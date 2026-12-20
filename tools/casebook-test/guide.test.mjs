import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID,createHash} from 'node:crypto';
import {open} from '../../os/casebook/guide.mjs';
import {languages,dossier,clock} from '../../os/casebook/casefiles.mjs';

function scope(){
  const review={op:'review',game:randomUUID(),user:randomUUID(),rev:4,lang:'zh-Hant',style:'hint'};
  const initial={story:0,phase:'search',evidence:[{id:0,stamp:2,mark:4}],interviews:[]};
  const s={n:0,user:review.user,time:100,key:'a'.repeat(64),calls:0,valid:true,review,data:initial};
  const task=open({current:()=>s.valid,account:()=>s.user,clock:()=>s.time,uuid:randomUUID,
    route:()=>({key:s.key,model:'test',provider:'test',mode:'own'}),
    hash:text=>createHash('sha256').update(text).digest('hex'),
    async board(body,signal){
      assert.deepEqual(body,{game:review.game,user:review.user,rev:review.rev});
      s.n++;
      await s.onRead?.(s.n,signal);
      return structuredClone(s.data);
    },
    async generate(input,r,signal){
      s.calls++;
      await s.during?.(signal);
      return JSON.stringify(input);
    }
  });
  s.run=(b,c)=>Promise.resolve().then(()=>task.request(b,c));
  s.ticket=async()=>{
    const {ticket,proof,prompt,system}=await s.run(review);
    s.preview={system,prompt};
    return {op:'ask',ticket,proof,confirm:true};
  };
  return s;
}

test('all original files across five locales provide complete, distinct candidate sets',()=>{
  for(let i=0;i<3;i++)for(const l of languages){
    const d=dossier(i,l);
    for(const [list,n] of [[d.objects,6],[d.sites.map(s=>s.name),8],[d.sites.map(s=>s.traits.join('/')),8],
      [d.questions,12],[d.answers,3],[d.reasons,3],[d.endings,3]]){
      assert.equal(list.length,n);assert.equal(new Set(list).size,n);
      assert(list.every(x=>x.length>0&&!x.includes('|')));
    }
    const times=d.objects.map((_,j)=>clock(i,j));
    assert.equal(new Set(times).size,6);assert.deepEqual([...times].sort(),times);
  }
});
test('a single exact approval covers only the reviewed prompt and the same board before and after inference',async()=>{
  const s=scope(),auth=await s.ticket();
  const out=await s.run(auth);
  assert.deepEqual(JSON.parse(out.text),s.preview);
  assert.deepEqual(JSON.parse(s.preview.prompt).shared,[['郵袋內襯','06:34',4]]);
  for(const secret of [s.user,s.review.game,'錨邊浮標','退潮書鋪','q1','雙胞胎'])assert(!out.text.includes(secret));
  assert.equal(s.n,3);
  await assert.rejects(s.run(auth),/approval_ended/);
  assert.equal(s.calls,1);
});
test('questions exposed to AI have been asked, no ballot, secret or solution',async()=>{
  const s=scope();
  s.data={story:2,phase:'radio',evidence:[],interviews:[{id:6,reply:0},{id:8,reply:1}]};
  s.review.lang='en';
  const d=dossier(2,'en');
  const out=await s.run(await s.ticket());
  const {prompt}=JSON.parse(out.text);
  assert.deepEqual(JSON.parse(prompt).heard,[[d.questions[6],'No'],[d.questions[8],'Yes']]);
  assert(!prompt.includes(d.questions[7]));
  d.endings.forEach(t=>assert(!prompt.includes(t)));
});
test('unreviewed fields, synthetic style names and unrecognized server fields fail closed',async()=>{
  for(const changes of [{style:'__proto__'},{lang:'bad'},{user:null},{game:['bad']},{name:'any'},{prompt:'x'},{rev:0}]){
    const s=scope();
    await assert.rejects(s.run({...s.review,...changes}),/case_input/);
    assert.equal(s.n,0);
  }
  for(const data of [{solution:{}},{phase:'solved'},{story:5},{interviews:[{id:0,reply:1}]},
    {evidence:[{id:6,stamp:0,mark:7}]},{evidence:[{id:3,stamp:0,mark:7,owner:'x'}]},
    {evidence:[{id:0,stamp:2,mark:3},{id:1,stamp:2,mark:0}]}]){
    const s=scope();Object.assign(s.data,data);
    await assert.rejects(s.ticket(),/case_consent/);assert.equal(s.calls,0);
  }
});
test('revocation, destination or owner change during checks denies request and discards late answers',async()=>{
  for(const moment of [2,3]){
    for(const [code,change] of [
      ['case_consent',()=>{throw Error('case_consent');}],
      ['model_changed',s=>{s.key='c'.repeat(64);}],
      ['profile_changed',s=>{s.user=randomUUID();}],
      ['approval_ended',s=>{s.data.evidence[0].mark=3;}]
    ]){
      const s=scope();s.onRead=n=>{if(n===moment)change(s);};
      const auth=await s.ticket();
      await assert.rejects(s.run(auth),new RegExp(code));assert.equal(s.calls,moment-2);
      await assert.rejects(s.run(auth),/approval_ended/);
    }
  }
});
test('lifetime, no concurrent tasks, cancellation and quota',async()=>{
  const s=scope();
  s.onRead=n=>{if(n===2)s.time+=120000;};
  await assert.rejects(s.run(await s.ticket()),/approval_ended/);
  assert.equal(s.calls,0);
  const started=Promise.withResolvers(),pending=Promise.withResolvers();
  s.during=()=>{started.resolve();return pending.promise;};
  const controller=new AbortController(),job=s.run(await s.ticket(),controller.signal);
  await started.promise;
  await assert.rejects(s.run(await s.ticket()),/model_busy/);
  controller.abort();
  await assert.rejects(job,/stopped/);
  pending.resolve();s.during=null;
  for(let i=0;i<11;i++)await s.run(await s.ticket());
  await assert.rejects(s.run(await s.ticket()),/model_limit/);
  s.time+=600000;
  await s.run(await s.ticket());assert.equal(s.calls,13);
});
