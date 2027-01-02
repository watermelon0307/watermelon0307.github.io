import test from 'node:test';
import assert from 'node:assert/strict';
import '../yw-stage.js';
import {parseOutline,draftOutline,outline} from '../os/stage/outline.mjs';
const D=globalThis.YWStage;
const roles=[{id:'a_private_key',name:'映',part:'hidden_role_notes'},{id:'other',name:'星',part:''}];
const scene=(title,speaker=1)=>({title,set:'library',lines:[{speaker,text:'台詞',feeling:'happy'}]});
const sample=()=>({opening:scene('開場'),branches:[
  {caption:'等待',scenes:[scene('茶屋',2),scene('暮色',0)]},
  {caption:'回家',scenes:[scene('回家')]}
]});
const parse=data=>parseOutline(JSON.stringify(data),roles,'station',2);

test('builds distinct reachable routes and retains only local stage role IDs',()=>{
  const script=parseOutline('```json\n'+JSON.stringify(sample())+'\n```',roles,'station',2);
  assert.equal(D.ready(script),null);
  assert.equal(script.scenes[0].set,'station');
  assert.deepEqual(script.scenes.map(x=>x.exit),['choose','next','end','end']);
  assert.equal(script.scenes[1].lines[0].role,'other');
  assert.equal(script.scenes[2].lines[0].role,'');
  const from=D.next(script,{version:0,endings:[]},'start');
  for (const [i,end] of [[0,2],[1,3]]){
    let at=D.next(script,from,'choose',i);
    while(!at.finished)at=D.next(script,at,'next');
    assert.deepEqual(at.endings,[end]);
  }
  const three=sample();
  three.branches.push({caption:'留在原地',scenes:[scene('等待')],to:'unknown'});
  const result=parseOutline(JSON.stringify(three),roles,'sky',3);
  assert.equal(result.scenes[0].choices[2].to,result.scenes[4].id);
});

test('rejects malformed, duplicate or invalid content, and ignores injected links',()=>{
  for (const change of [
    d=>d.branches.pop(),
    d=>d.branches[0].scenes=[],
    d=>d.branches[0].caption='回家',
    d=>d.opening.lines[0].speaker=8,
    d=>d.opening.lines[0].text='',
    d=>d.opening.lines[0].feeling='external',
    d=>d.branches[1].scenes[0].set='https://example.org',
  ]){
    const d=sample();change(d);assert.throws(()=>parse(d));
  }
  const d=sample();d.opening.choices=[{to:'my-private-id'}];d.opening.lines[0].url='private';
  assert.ok(!JSON.stringify(parse(d)).includes('my-private-id'));
  assert.ok(!JSON.stringify(parse(d)).includes('"url"'));
});

const opts=()=>({
  p:{name:'actor',cid:'cast-ref',created:5,actorKey:'1'.repeat(64)},
  preview:{route:{mode:'own',model:'model',provider:'provider',char:'ok'},excerpt:'hidden_excerpt'},
  signal:new AbortController().signal,current:()=>true,roles,idea:'premise',background:'sky',count:2,locale:'zh-Hant'
});
function mock(opt,mutate=()=>{}){
  const calls=[];
  const W={api:async(url,{body})=>{
    calls.push(url);
    if(url==='/api/ai/design'){
      assert.equal(body.characterId,opt.p.cid);
      assert.equal(body.stageActor.actorKey,opt.p.actorKey);
      assert.equal(body.expectedRoute,opt.preview.route);
      assert.deepEqual(JSON.parse(body.prompt),{
        premise:'premise',cast:[{speaker:1,name:'映'},{speaker:2,name:'星'}],background:'sky',endings:2
      });
      const reply={route:{...opt.preview.route},text:JSON.stringify(sample())};
      mutate(opt,reply);
      return reply;
    }
    return {id:opt.p.cid,name:opt.p.name,actorKey:opt.p.actorKey,createdAt:opt.p.created};
  }};
  return {W,calls};
}

test('requires actor recheck before and after a single request, excludes role notes',async()=>{
  const opt=opts(),{W,calls}=mock(opt);
  assert.equal(D.ready(await draftOutline({...opt,W})),null);
  assert.deepEqual(calls,['/api/core/stage/actors/cast-ref/review','/api/ai/design','/api/core/stage/actors/cast-ref/review']);
});
test('cancellation, stale consent, changed route and truncated responses never create drafts',async()=>{
  for(const mutate of [(o,r)=>r.truncated=true,(o,r)=>r.route.model='other',o=>o.active=false,o=>o.controller.abort()]){
    const opt=opts();opt.controller=new AbortController();opt.signal=opt.controller.signal;
    opt.current=()=>opt.active!==false;
    const {W}=mock(opt,mutate);
    await assert.rejects(draftOutline({...opt,W}));
  }
});

test('uncommitted edits and missing actor are flagged before requesting any data',async()=>{
  for (const dirty of [true,false]){
    let msg;
    await outline({s:{mode:'edit',row:{rev:1,cast:[],script:{roles}},dirty},live:()=>true,panel:(_,body)=>msg=body.html});
    assert.match(msg,dirty?/請先儲存/:/請先選/);
  }
});
