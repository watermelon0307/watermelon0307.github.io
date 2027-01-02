// Check live projections against the editor's complete seeded evaluation.
// Diagnostic denials remain in the editor, never in a live prompt.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../os/vecmem.js';
import {prepareTurn,evaluate,insert} from '../../os/world-engine.js';

const entry=(id,extra={})=>({id,title:id,enabled:true,keys:'星港',content:'碼頭 '+id,...extra});
const ctx={conversation:'room',character:'role'};
const messages=Array.from({length:49},(_,i)=>({
  source:i%2?'AI':'使用者',text:['星港','明天','喵星人','晚安','市集','渡船'][i%6],
  private:'omit this'
}));
const visible=result=>{
  const list=[{role:'user',content:'行程'},{role:'assistant',content:'星港'},{role:'user',content:'今天'}];
  insert(list,result.active);
  const {active,next,budget,used}=result;
  return {active,next,budget,used,list};
};
test('scoped windows preserve triggers, recursion, budgets, sticky timers and order',async()=>{
  for(let n=0;n<320;n++){
    const state={hidden:{left:2},sticky:{left:n%3},timer:{cool:n%4}};
    const entries=[
      entry('sticky',{keys:'展覽',sticky:3,cooldown:5,exclude:n%2?'明天':''}),
      entry('timer',{keys:'星港',cooldown:4,sticky:2,group:'weather'}),
      entry('anchor',{constant:true,recursive:true,content:'燈塔',priority:100,order:4,prob:n%100}),
      entry('link',{keys:'燈塔',recursive:true,noIncoming:n%3===1,content:'繪畫',order:2}),
      entry('fresh',{keys:'繪畫',recursive:true,content:'寫生',position:2,depth:1}),
      entry('end',{keys:'寫生',position:0}),
      entry('cat',{keys:'貓咪',semantic:true,threshold:41,scan:6}),
      entry('scene',{line:'main',weather:'晴',chapter:n%5,conditional:true,group:'weather',after:'12:30'}),
      entry('dream',{constant:true,dreamKind:'bay'}),
      entry('hidden',{constant:true,character:'other'}),
      entry('deleted',{deleted:true,constant:true}),
      entry('off',{enabled:false,constant:true}),
      ...Array.from({length:12},(_,j)=>entry('e'+j,{
        scan:(j+n)%45,keys:['明天','晚安','星港,市集','渡船'][j%4],order:j-6,
        position:j%3,depth:j,limit:j%4===2?10:500,priority:(n*j)%8,
        character:j%5===1?'elsewhere':'role',prob:(n+j)%101,
        logic:['AND ANY','AND ALL','NOT ANY','NOT ALL'][j%4],
        secondary:j%3?'市集,晚安':'',source:['全部','AI','使用者'][j%3],
        imported:j%3===0,content:j%4?'第'+j+'站':'碼頭',cooldown:j%3,sticky:j%4
      }))
    ];
    const c=n%13?ctx:{...ctx,dream:{id:'d',kind:'bay'}};
    const scene={line:'main',weather:'晴',time:'15:00',chapter:2};
    const data={budget:50+n%177,books:[
      {enabled:true,character:'role',...scene,entries},
      {enabled:true,conversation:n%7?'room':'elsewhere',entries:[
        entry('cross',{keys:'燈塔'}),entry('shared',{conditional:true,source:'AI',secondary:'市集'}),
        entry('same',{constant:true,content:'燈塔',title:'anchor',priority:n%2})]},
      {enabled:false,entries:[entry('draft',{constant:true})]}
    ]};
    const history=messages.slice(0,n%50);
    const original=JSON.stringify({data,history,state});
    const full=await evaluate(data,{...c,messages:history},state,n);
    const plan=prepareTurn(data,c,state);
    const actual=await plan.evaluate(history,n);
    assert.deepEqual(visible(actual),visible(full),'seed '+n);
    assert.equal(JSON.stringify({data,history,state}),original);
    assert.ok(!actual.rows.some(r=>['hidden','deleted','off','draft'].includes(r.id)));
  }
});

test('constant, sticky and cooling rules do not require chat history unless filtered',async()=>{
  const plan=(extra={},state={})=>prepareTurn({books:[{enabled:true,entries:[entry('a',extra)]}]},ctx,state);
  assert.equal(plan({constant:true}).scan,0);
  assert.equal(plan({conditional:true,secondary:'星期五'}).scan,4);
  assert.equal(plan({constant:true,exclude:'昨天',scan:6}).scan,6);
  assert.equal(plan({scan:80}).scan,40);
  assert.equal(plan({scan:0}).scan,1);
  const cool=plan({},{a:{cool:3}});
  assert.equal(cool.scan,0);
  assert.deepEqual((await cool.evaluate([])).next,{a:{cool:2}});
  assert.equal(plan({},{a:{left:2}}).scan,0);
  assert.equal(plan({character:'elsewhere'}).count,0);
});

test('sticky and recursive rules keep local source offsets without copying any text',async()=>{
  const data={books:[{enabled:true,entries:[
    entry('opening',{keys:'潮汐',scan:5,recursive:true,secondary:'木橋,燈塔',logic:'AND ALL',content:'島嶼'}),
    entry('nested',{keys:'島嶼',scan:1,sticky:3}),
    entry('regular',{keys:'燈塔',source:'使用者',scan:5,sticky:2}),
    entry('scene',{constant:true,sticky:2}),
    entry('early',{keys:'天文台',sticky:6})
  ]}]};
  const history=['skip','木橋','潮汐','燈塔','商店','出發'].map((text,i)=>({
    id:'private_'+i,text,source:i===2?'AI':'使用者'
  }));
  const context={...ctx,trackSources:true};
  const p=prepareTurn(data,context,{early:{left:4,refs:[['never sent','local']]}});
  const r=await p.evaluate(history,42);
  assert.deepEqual(r.next.nested,{left:2,via:[1,0,2]});
  assert.deepEqual(r.next.regular,{left:1,via:[2]});
  assert.deepEqual(r.next.scene,{left:1,via:[]});
  assert.deepEqual(r.next.early,{left:3,via:['early']});
  assert.ok(!/private_|never sent|潮汐/.test(JSON.stringify(r.next)));
  assert.equal(r.active.some(a=>Object.hasOwn(a,'via')),false);
});

test('only allowed rule inputs reach the disposable worker',async t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  t.after(()=>{if(before)Object.defineProperty(globalThis,'Worker',before);else delete globalThis.Worker});
  let payload,closed=0;
  globalThis.Worker=class{
    postMessage(msg){payload=structuredClone(msg);queueMicrotask(()=>this.onmessage({data:{}}))}
    terminate(){closed++}
  };
  const restricted='omit this';
  const data={backup:restricted,books:[{
    enabled:true,name:restricted,entries:[
      entry('ok',{keys:'碼頭',regex:true,scan:2,note:restricted,tags:restricted}),
      entry('locked',{content:restricted,chapter:3,scan:40}),
      entry('other',{content:restricted,dream:'d',scan:40})]
  }]};
  const plan=prepareTurn(data,{...ctx,private:restricted},{ok:{cool:0,left:0,original:restricted},other:{cool:5}});
  await plan.evaluate(messages,31);
  assert.equal(closed,1);
  assert.equal(plan.scan,2);
  assert.equal(payload[0].books[0].entries.length,1);
  assert.deepEqual(payload[1].messages,messages.slice(-2).map(({source,text})=>({source,text})));
  assert.deepEqual(Object.keys(payload[2]),['ok']);
  assert.ok(!JSON.stringify(payload).includes(restricted));
});
