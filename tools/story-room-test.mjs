import test from 'node:test';
import assert from 'node:assert/strict';
import '../yw-stage.js';
import {room} from '../os/stage/improv.mjs';
import {path,loadStory} from '../os/stage/turns.mjs';

// Exercise the same delegated controls as the stage. No network, usage charge,
// speech engine, private chat or camera is needed to replay these interactions.
function harness({slow=false,manual=false,row}={}){
  const controls={},files=[],cache=new Map(),requests=[],issues=[];
  let task=null,release;
  const element=()=>({
    innerHTML:'',value:'',isConnected:true,events:{},classList:{remove(){}},
    replaceChildren(){},focus(){},addEventListener(k,f){this.events[k]=f;},
    removeEventListener(k){delete this.events[k];},
    click(){if(this.download)files.push(this.download);},remove(){}
  });
  const $=k=>controls[k]??=element();
  const form=$('#im-config');
  form.querySelector=selector=>$(selector);
  form.querySelectorAll=()=>[];
  $('[name=look]').parentNode=$('#im-look');
  $('#im-book').files=[];
  const values={actor:'a',role:'音',player:'來客',trust:'3',relationship:'搭檔',title:'書屋',time:'10月1日',set:'library',
    part:'寡言',language:'yue',memes:'match',pace:'micro',length:'1000',view:'limited',locked:'yes',choices:'yes',detail:'85',initiative:'70'};
  for(const [key,val] of Object.entries({...globalThis.YWStage.visual('live'),...values}))$('[name='+key+']').value=val;
  globalThis.document={querySelector:$,getElementById:id=>$('#'+id),createElement:element,body:{append(){}}};
  globalThis.localStorage={getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
  globalThis.confirm=()=>true;
  const actor={name:'音',id:'a',createdAt:1,actorKey:'v1',excerpt:'秘密口吻'};
  const route={char:'ok',mode:'own',model:'stub',provider:'test'};
  const W={draftOwner:()=>W.owner,owner:'one',async api(url,opt){
    if(url.startsWith('/api/core/stage/actors/a/review'))return actor;
    if(url==='/api/core/stage/actors')return [actor];
    if(url==='/api/ai/design?characterId=a')return {route};
    assert.equal(url,'/api/ai/design');
    requests.push(JSON.parse(opt.body.prompt));
    if(slow)await new Promise(resolve=>{release=resolve;});
    return {route,text:JSON.stringify({text:'「哪一頁？」\n答案就在背面。',set:'sky',feeling:'think',choices:['翻頁'],trustDelta:1,reason:'守約'})};
  }};
  const close=()=>{task?.controller.abort();task=null;$('#sheet').innerHTML='';};
  const r=room({W,s:{mode:'improv',modeBefore:row?'show':'library'},live:()=>true,close,
    modal:()=>task,panel:(title,frag,data)=>{task=data;$('#sheet').innerHTML=frag.html;},
    notify:(info,bad)=>{if(bad)issues.push(info);},exit(){r.destroy();}});
  r.open({actors:manual?[]:[actor],cid:manual?'':'a',row,i:row?.position.scene});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  async function click(turn,id='',textContent=''){
    const el=task?$('#sheet'):$('#desk');
    assert.ok(el.innerHTML.includes('data-turn="'+turn+'"'),'missing '+turn);
    el.events.click({target:{closest:()=>({dataset:{turn,id},textContent})},stopPropagation(){}});
    await tick();
  }
  return {W,r,cache,issues,requests,click,files,tick,close,release:()=>release(),
    input:value=>$('#desk').events.input({target:{id:'im-player',value}}),
    note:value=>$('#im-note').value=value,el:$,desk:()=>$('#desk').innerHTML,sheet:()=>$('#sheet').innerHTML,
    saved:()=>loadStory([...cache.values()][0])};
}

test('review before sending, opt-in style, cut, replay, save and restore',async()=>{
  const x=harness();
  x.input('有線索嗎？');await x.click('reply');
  assert.doesNotMatch(x.sheet(),/秘密口吻/);
  await x.click('style');assert.match(x.sheet(),/秘密口吻/);
  assert.equal(x.requests.length,0);
  await x.click('generate');assert.match(x.sheet(),/背面/);
  assert.equal(x.requests[0].scene.style,'秘密口吻');
  assert.doesNotMatch(x.desk(),/背面/);
  await x.click('accept','「哪一頁？」\n'.length);
  assert.doesNotMatch(x.desk(),/背面|翻頁/);
  await x.click('history');await x.click('save');
  assert.deepEqual(path(x.saved()).map(e=>e.text),['有線索嗎？','「哪一頁？」\n']);
  assert.equal(path(x.saved()).at(-1).state.set,'library');
  assert.doesNotMatch(JSON.stringify(x.saved()),/秘密口吻|actorKey|背面/);
  await x.click('replay');assert.match(x.desk(),/有線索嗎/);
  await x.click('next');assert.match(x.desk(),/哪一頁/);
  await x.click('back');await x.click('manual');x.note('後來的事');await x.click('add');
  await x.click('history');await x.click('load');
  assert.doesNotMatch(x.desk(),/後來的事/);
  assert.deepEqual(x.issues,[]);x.r.destroy();
});

test('cancel generation or switch owners before response drops late data',async()=>{
  for(const cancel of [true,false]){
    const x=harness({slow:true});
    x.input('第一句');await x.click('reply');await x.click('generate');
    if(cancel)x.close();else x.W.owner='two';
    x.release();await x.tick();
    assert.doesNotMatch(x.sheet()+x.desk(),/背面/);
    assert.equal(x.cache.size,0);assert.deepEqual(x.issues,[]);x.r.destroy();
  }
});
test('manual authoring, sentence replay and non-destructive fork omit discarded text from playback',async()=>{
  const x=harness({manual:true});
  await x.click('ooc');x.note('不公開');await x.click('note');
  await x.click('manual');x.note('第一句。第二句！');await x.click('add');
  await x.click('replay');assert.doesNotMatch(x.desk(),/第二句|不公開/);
  await x.click('next');assert.match(x.desk(),/第二句/);
  await x.click('back');await x.click('cut',1);await x.click('fork',4);
  assert.doesNotMatch(x.desk(),/第二句/);
  await x.click('history');await x.click('save');
  assert.equal(x.saved().nodes[1].text,'第一句。第二句！');
  assert.equal(path(x.saved()).at(-1).text,'第一句。');
  assert.deepEqual(x.requests,[]);assert.deepEqual(x.issues,[]);x.r.destroy();
});
test('current path exports to a validated editable script and an offline novel',async()=>{
  const x=harness({manual:true});
  x.input('有人嗎？');await x.click('manual');x.note('快進來。');await x.click('add');
  await x.click('exports');
  const saveTimer=globalThis.setTimeout;
  globalThis.setTimeout=(fn,ms)=>ms===60000?fn():saveTimer(fn,ms);
  try{await x.click('script');await x.click('novel');}finally{globalThis.setTimeout=saveTimer;}
  assert.deepEqual(x.issues,[]);assert.deepEqual(x.files,['深夜書屋.stage.json','深夜書屋.html']);x.r.destroy();
});
test('previously read scenes seed the live room without revealing future lines',async()=>{
  const row={script:{roles:[{name:'音',id:'r',part:''}],scenes:[
    {title:'老家',id:'before',set:'sky',lines:[{role:'r',text:'原來的約定',feeling:'think'}]},
    {title:'書屋',id:'now',set:'library',lines:[{role:'r',text:'現在',feeling:'happy'},{role:'r',text:'未公開',feeling:'neutral'}]}
  ]},visual:[],position:{scene:1,line:0,started:true,path:[0,1]},cast:[]};
  const x=harness({row});
  await x.click('continue');
  assert.match(x.sheet(),/原來的約定/);assert.doesNotMatch(x.sheet(),/未公開/);
  assert.deepEqual(x.issues,[]);x.r.destroy();
});
test('consent is specific to a complete turn, partial drafts and unchecked trust changes have no effect',async()=>{
  for(const [all,consent,expected] of [[true,false,3],[true,true,4],[false,true,3]]){
    const x=harness();
    await x.click('settings');
    x.el('#im-book').files=[new File(['東棟有鐘樓。\n博物館的衣櫃。'],'map.txt')];
    await x.click('apply');
    x.input('東棟見。');await x.click('reply');
    assert.match(x.sheet(),/東棟有鐘樓/);
    assert.doesNotMatch(x.sheet(),/博物館/);
    await x.click('generate');
    assert.match(x.sheet(),/守約/);
    assert.equal(x.requests[0].scene.trust,3);
    x.el('#im-trust').checked=consent;
    await x.click('accept',all?'「哪一頁？」\n答案就在背面。'.length:'「哪一頁？」\n'.length);
    await x.click('history');await x.click('save');
    const log=x.saved();
    assert.equal(path(log).at(-1).state.trust,expected);
    assert.doesNotMatch(JSON.stringify(log),/有鐘樓|map.txt/);
    assert.deepEqual(x.issues,[]);x.r.destroy();
  }
});
