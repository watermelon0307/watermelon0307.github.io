import test from 'node:test';
import assert from 'node:assert/strict';
import '../yw-stage.js';
import {readBook,recall} from '../os/stage/journal.mjs';
import {turnContent,writeTurn} from '../os/stage/turn-model.mjs';

const valid={text:'「要一起去東棟屋頂看看嗎？」',feeling:'think',set:'twilight',choices:['哪一棟？','我想留在這裡']};
function setup(result={},after=()=>{}){
  const controller=new AbortController(),calls=[];
  const actor={id:'actor',name:'岑',createdAt:3,actorKey:'key',excerpt:'sensitive persona'};
  const route={mode:'own',char:'ok',provider:'selected',model:'model-1'};
  const W={async api(path,req){
    calls.push({path,...req});
    assert.equal(req.signal,controller.signal);
    if(path==='/api/ai/design'){
      after(actor,controller);
      return {text:JSON.stringify(valid),route,...result};
    }
    assert.equal(path,'/api/core/stage/actors/actor/review?style=1');
    return actor;
  }};
  const settings={length:1000,locale:'zh-Hant',pace:'micro',detail:80,initiative:90,locked:true,view:'external',choices:true};
  const scene={feeling:'surprised',title:'舊照片',set:'library',role:'林岑',part:'寡言',player:'小理',notes:'舊校舍',time:'16:00',secret:'future'};
  const history=[{who:'林岑',text:'照片正面有水塔。',future:'背面的名字'}];
  const options={W,p:{cid:actor.id,name:actor.name,created:3,actorKey:'key'},preview:{route,excerpt:actor.excerpt},
    signal:controller.signal,current:()=>true,settings,scene,history,input:'去哪裡？',operation:'reply'};
  return {options,calls,controller,actor};
}
test('reviewed identity, prompt scope, single request, micro stage lock and no choice execution',async()=>{
  const {options,calls}=setup();
  const out=await writeTurn(options);
  assert.deepEqual(out,{...valid,set:'library'});
  assert.equal(calls.length,3);
  const body=calls[1].body;
  assert.deepEqual(body.stageActor,{created:3,actorKey:'key'});
  assert.deepEqual(body.expectedRoute,options.preview.route);
  assert.equal(body.long,true);
  assert(body.maxTokens>2000&&body.maxTokens<=6000);
  assert(!/sensitive persona|背面的名字|future/.test(body.prompt));
  assert.equal(JSON.parse(body.prompt).scene.player,'小理');
  assert.equal(JSON.parse(body.prompt).scene.feeling,'surprised');
  assert.equal(JSON.parse(body.prompt).input,'去哪裡？');
  assert.equal(options.history.length,1);
});
test('settings, fenced JSON, locked edit endpoint, optional choices',async()=>{
  const {options}=setup({text:'```json\n'+JSON.stringify(valid)+'\n```'});
  Object.assign(options.settings,{locked:false,pace:'natural',choices:false,locale:'ja'});
  const out=await writeTurn(options);
  assert.deepEqual(out,{...valid,choices:[]});
  assert.match(turnContent(options).system,/日本語/);
  options.source='原文';
  for(const op of ['tone','expand','rewrite']){
    options.operation=op;
    assert.equal((await writeTurn(options)).set,'library');
    assert.equal(JSON.parse(turnContent(options).prompt).source,'原文');
  }
});
test('bounded context retained in chronological order, no hidden history metadata',()=>{
  const {options}=setup();
  options.history=Array.from({length:15},(_,i)=>({who:'ABC',text:'line'+i,hidden:'private'}));
  let p=JSON.parse(turnContent(options).prompt);
  assert.equal(p.history.length,12);
  assert.deepEqual(p.history[0],{who:'ABC',text:'line3'});
  options.history=options.history.map(x=>({...x,text:'a'.repeat(2000)}));
  assert(JSON.parse(turnContent(options).prompt).history.length<6);
  options.scene.notes='a'.repeat(31000);
  assert.throws(()=>turnContent(options),/too_large/);
});
test('abort before and during model generation, stale branch',async()=>{
  const {controller,options,calls}=setup();
  controller.abort();
  await assert.rejects(writeTurn(options),/position_changed/);
  assert.equal(calls.length,0);
  await assert.rejects(writeTurn(setup({},(_,c)=>c.abort()).options),/position_changed/);
  await assert.rejects(writeTurn({...setup().options,current:()=>false}),/position_changed/);
});
test('actor replacement, profile changes and route changes discard draft',async()=>{
  const {options,actor,calls}=setup();
  actor.actorKey='new-key';
  await assert.rejects(writeTurn(options),/role_permission/);
  assert.equal(calls.length,1);
  await assert.rejects(writeTurn(setup({},a=>{a.excerpt='edited'}).options),/role_permission/);
  await assert.rejects(writeTurn(setup({route:{mode:'official'}}).options),/role_permission/);
});
test('malformed, truncated, unknown stage, unknown feeling, malformed choices all fail closed',async()=>{
  for(const result of [{truncated:true},{text:'partial'},...[
    {set:'../other'},{feeling:'unknown'},{text:' '},{text:'\u0000'},{text:'a'.repeat(5001)},
    {choices:['a','b','c','d']},{choices:[{op:'save'}]},{choices:['a\nb']}
  ].map(v=>({text:JSON.stringify({...valid,...v})}))]){
    await assert.rejects(writeTurn(setup(result).options),/ai_empty/);
  }
});


test('UTF-8 TXT only, bounded import, no invalid control data',async()=>{
  const valid=await readBook(new File(['\uFEFF東棟\r\n圖書館  '],'案卷.TXT'));
  assert.deepEqual(valid,{name:'案卷.TXT',text:'東棟\n圖書館'});
  for(const [data,name] of [['','a.txt'],['bad','config.js'],['content','../a.txt'],
    ['\u0000binary','file.txt'],[Uint8Array.of(0xff,0xfa),'bad.txt']]){
    await assert.rejects(readBook(new File([data],name)),/bad_book/);
  }
  await assert.rejects(readBook(new File([new Uint8Array(262145)],'large.txt')),/too_large/);
});
test('local recall searches only supplied text, switches branches without shared state',()=>{
  const book={name:'map.txt',text:'圖書館與東棟相連。\n圖書館只有一層。\nMoon tower is closed.'};
  const lines=[{who:'林岑',text:'東棟有水塔。',hidden:'別的東棟線索'}];
  const result=recall({book,lines,query:'我們到東棟看看'});
  assert.equal(result,'[前情] 林岑　東棟有水塔。\n[世界書] 圖書館與東棟相連。');
  assert.equal(recall({book,lines:[],query:'東棟'}),'[世界書] 圖書館與東棟相連。');
  assert.equal(recall({book,query:'moon'}),'[世界書] Moon tower is closed.');
  assert.equal(recall({book,query:'☁'}),'');
  assert.equal(recall({book,query:'Moonlight'}),'');
  assert.equal(recall({book,query:'圖書館 東棟',limit:16}),'[世界書] 圖書館與東棟相連。');
});
test('recall deduplicates and respects UTF-16 bounds; 2600-char notes fit',()=>{
  const line={who:'秋',text:'圖書館📷'};
  const lines=[line,line];
  const full='[前情] 秋　圖書館📷';
  assert.equal(recall({lines,query:'圖書館'}),full);
  assert.equal(recall({lines,query:'圖書館',limit:full.length-1}),full.slice(0,-2));
  const {options}=setup();
  options.scene.notes='圖書館'.repeat(866)+'東棟';
  assert.equal(JSON.parse(turnContent(options).prompt).scene.notes,options.scene.notes);
});
test('scene dates and dialogue style survive the prompt without guessing unknown dates',()=>{
  const {options}=setup();
  options.scene.time='10月1日';
  options.history=[{time:'9月18日',who:'音',text:'上場。'},{time:'某個夏天',who:'音',text:'？'},{time:'10月1日',who:'音',text:'回來了。'}];
  options.settings.locale='yue';
  const {system,prompt}=turnContent(options);
  assert.deepEqual(JSON.parse(prompt).history.map(e=>e.daysAgo),[13,undefined,0]);
  assert.match(system,/粵語/);
  assert.match(recall({query:'上場',lines:options.history}),/9月18日/);
});
test('trust is optional, bounded and must be grounded in a reason',async()=>{
  async function result(trust,delta,reason){
    const {options}=setup({text:JSON.stringify({...valid,trustDelta:delta,reason})});
    options.scene.trust=trust;
    return (await writeTurn(options)).trust;
  }
  assert.equal(await result(undefined,1,'守約'),undefined);
  assert.equal(await result(8,1,'準時抵達'),9);
  assert.equal(await result(10,1,'守約'),undefined);
  assert.equal(await result(-10,-1,'失約'),undefined);
  assert.equal(await result(0,-4,'失約'),undefined);
  assert.equal(await result(-1,1,''),undefined);
});
