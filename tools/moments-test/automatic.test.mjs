// Run with node --test tools/moments-test/automatic.test.mjs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const sources=['moments-feed','char-alts'].map(name=>readFileSync(new URL('../../os/'+name+'.js',import.meta.url),'utf8'));
test('independent changes survive a privacy update, overlapping edits never restore an old audience',()=>{
  const window={};
  vm.runInNewContext(sources[0],{window});
  const {mergePending}=window.WarmthMomentsFeed;
  const a={id:1,by:'me',vis:0,likes:[]},b={id:2,by:'yan',vis:0,likes:[]};
  const base={posts:[a,b],saved:{1:true},cfg:{bg:true,mode:0},foot:[],drafts:[],seq:2};
  const local={...base,posts:[a,{...b,likes:['me']}],saved:{},cfg:{bg:true,mode:1},foot:[{post:2}]};
  const own={...a,vis:2};
  const latest=structuredClone({...base,posts:[b,own],drafts:[{id:'peer'}],cfg:{bg:false,mode:0},saved:{1:true,2:true}});
  const original=JSON.stringify([base,local,latest]);
  const result=mergePending(base,local,latest);
  assert.ok(result.dirty&&!result.conflict);
  assert.deepEqual(JSON.parse(JSON.stringify(result.data)),{...latest,posts:[local.posts[1],own],
    saved:{2:true},foot:[{post:2}],cfg:{bg:false,mode:1}});
  assert.equal(JSON.stringify([base,local,latest]),original);
  for(const posts of [[own,b],[b],[{...own,by:'other'},b],[own,own,b]]){
    const remote={...latest,posts};
    const held=mergePending(base,{...base,posts:[{...a,likes:['yan']},b],foot:[{post:1}]},remote);
    assert.ok(held.conflict&&!held.dirty);
    assert.equal(held.data,remote);
  }
  const cancelled=mergePending(base,{...base,sched:[{id:4}],seq:4},{...latest,removedMirrors:['a']});
  assert.ok(cancelled.conflict&&!cancelled.dirty&&!cancelled.data.sched);
  const collision=mergePending(base,{...base,posts:[...base.posts,{id:3}]},{...base,posts:[{id:3,by:'bai'},b,a]});
  assert.ok(collision.conflict&&!collision.dirty);
  assert.equal(collision.data.posts[0].by,'bai');
});

function make({enabled=true,shell=false}={}) {
  const local=new Map(), localStorage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)};
  function background(bg) {
    localStorage.setItem('warmth.moments',JSON.stringify({cfg:{bg},posts:[]}));
    win.YWMomentsFeed?.refreshBackground();
  }
  const win=new EventTarget(), document=new EventTarget();
  win.top=win;
  win.localStorage=localStorage;
  let permission=true;
  background(enabled);
  const calls=[];
  let finish,start;
  const pending=new Promise(resolve=>{start=resolve;});
  async function api(path,options) {
    calls.push([path,options]);
    if(path==='/api/providers')return {active:{provider:'controlled'}};
    if(path==='/api/characters')return [{id:'writer',name:'編輯',kind:'custom',data:{}}];
    if(path==='/api/conversations')return [];
    if(path==='/api/characters/writer/memories')return [];
    if(path==='/api/ai/design')return new Promise(resolve=>{finish=resolve;start(options);});
    throw Error('Unexpected request '+path);
  }
  if(shell) {
    win.setTimeout=win.setInterval=()=>1;
    win.WarmthOS={fetch:async(path,options)=>Response.json(await api(path,{signal:options.signal,body:options.body&&JSON.parse(options.body)}))};
  } else win.WOS={api,isCurrentProfile:()=>true};
  const sandbox=vm.createContext({window:win,document,localStorage,DOMException,AbortController,CustomEvent});
  for(const s of sources)vm.runInContext(s,sandbox);
  const gate=win.YWMomentsFeed=win.WarmthMomentsFeed.install({db:{}},null,null,id=>permission&&id==='writer');
  const A=win.YWCharAlts;
  const a={id:'alt1',cid:'writer',nick:'編輯手記',where:{moments:true,world:false},at:Date.now()-7200000};
  A.save({v:1,alts:[a],queue:[]});
  return {A,a,gate,background,calls,document,localStorage,pending,finish:()=>finish({text:'今天的校刊'}),deny:()=>{permission=false;}};
}

test('a disabled timeline neither contacts a provider nor consumes scheduling allowance',async()=>{
  const {A,background,deny,calls}=make({enabled:false});
  assert.equal(await A.bgTick(),null);
  assert.equal(A.load().bg,undefined);
  background(true);
  deny();
  assert.equal(await A.bgTick(),null);
  assert.equal(calls.length,0);
});

for(const event of ['toggle','permission','remove','per-alt','logout'])test('late shell result after '+event,async()=>{
  const {A,a,background,deny,document,pending,finish}=make({shell:true});
  const run=A.bgTick(),request=await pending;
  assert.equal(request.body.priority,'low');
  assert.equal(request.body.timeoutMs,120000);
  assert.equal(request.signal.aborted,false);
  if(event==='toggle'){background(false);background(true);}
  if(event==='logout')document.dispatchEvent(new Event('yowen:logout'));
  if(event==='permission')deny();
  if(event==='remove')A.del(a.id);
  if(event==='per-alt') {
    const db=A.load();
    db.alts[0].where.moments=false;
    A.save(db);
  }
  if(event==='toggle'||event==='logout')assert.equal(request.signal.aborted,true);
  finish();
  assert.equal(await run,null);
  assert.equal(A.load().queue.length,0);
  assert.equal(A.BG.busy,false);
  assert.equal(A.BG.back,0);
});

test('a delayed automatic post can pause without blocking an explicit post',async()=>{
  const {A,a,background,pending,finish}=make();
  const run=A.bgTick();
  await pending;
  finish();
  assert.equal((await run).text,'今天的校刊');
  background(false);
  assert.equal(A.enqueue(a.id,'使用者手動送出'),true);
  const accepted=[];
  const drain=()=>A.takeQueue(batch=>{accepted.push(...batch.map(x=>x.text));return true;});
  assert.equal(drain().length,1);
  assert.deepEqual(accepted,['使用者手動送出']);
  assert.equal(A.load().queue.length,1);
  background(true);
  assert.equal(drain().length,1);
  assert.equal(drain().length,0);
  assert.deepEqual(accepted,['使用者手動送出','今天的校刊']);
  assert.equal(A.get(a.id).log.length,2);
});

test('a manually requested draft remains available when background posts are off',async()=>{
  const {A,a,pending,finish}=make({enabled:false});
  const run=A.writePost(a,'編輯手記');
  const request=await pending;
  assert.equal(request.body.priority,undefined);
  finish();
  assert.equal(await run,'今天的校刊');
  assert.equal(A.load().queue.length,0);
});

test('a late automatic comment is discarded even if its provider ignores cancellation',async()=>{
  const {A,a,pending,finish,background}=make();
  const run=A.writeComment(a,'午安',undefined,false,A.automaticPost(a));
  await pending;
  background(false);
  finish();
  await assert.rejects(run,{name:'AbortError'});
});

test('invalid storage fails closed, logout is terminal, local pause survives reconciliation',()=>{
  const {gate,document,localStorage,background}=make();
  const first=gate.backgroundSignal();
  localStorage.setItem('warmth.moments','{');
  gate.reconcile();
  assert.equal(first.aborted,true);
  assert.equal(gate.backgroundEnabled(),false);
  background(true);
  assert.notEqual(gate.backgroundSignal(),first);
  gate.pauseBackground();
  gate.reconcile();
  assert.equal(gate.backgroundEnabled(),false);
  document.dispatchEvent(new Event('yowen:logout'));
  background(true);
  assert.equal(gate.backgroundEnabled(),false);
});
