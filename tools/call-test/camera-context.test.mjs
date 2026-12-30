// Delay the real call turn between frame capture and model dispatch.
// Only the payload shape is inspected. No image is made or transmitted.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const app=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
const a=app.indexOf('async function OJ('), b=app.indexOf('function cv(e)',a);
assert.ok(a>0 && b>a);
const character={id:'role',data:{speech:{}}};
const entry={id:'call',characterId:'role',kind:'user',video:true,transcript:[{who:'user',text:'今天的天氣'}]};
const none=()=>'', sensor={videoWidth:960,videoHeight:540,readyState:4,hasAttribute:()=>false};
for(const change of ['stable','hidden','paused','muted','disabled','ended','reopened','switched','settings','model','storage','noTrack']){
  let sent, drawn, share=true, resume;
  const model={vision:true,stream({messages}){sent=messages.at(-1).content;return 'ok';}};
  const context={get:()=>model};
  const frame={on:true,id:entry.id,revision:0,track:{enabled:true,readyState:'live'}};
  const world={
    ywCam:frame,YWCall:{viewHidden:false},YWCallExtra:{cameraProfile:()=>({edge:320,quality:.48})},
    document:{
      hidden:false,querySelector:()=>sensor,createElement:()=>({
        getContext:()=>({drawImage(){}}),
        toDataURL(mime,q){drawn=[this.width,this.height,mime,q];return ','.padEnd(600,'0');}
      })
    },
    localStorage:{getItem:()=>{if(!share && change==='storage')throw Error('storage unavailable');return share?null:'off';}},
    Cc:()=>new Promise(resolve=>{resume=resolve;}),AJ:Error,
    zA:()=>character,ot:()=>({}),Zl:none,mr:()=>[],dc:none,ywCallFeedback:none,ywTone:{add:none},
    GtA:none,ywToneOk:none,oi:none,Lg:none,fAA:none,st:()=>({}),ywMainRow:none,ywRecallRows:()=>[],
    ywResident:()=>({ids:new Set()}),SJ:[],y$:none,Gm:none,ywMP:()=>({}),ywRecallTop:0,
    QJ:none,CiA:none,ywChCall:none,ywCallRules:none,ywNL:{code:none,alt:none},ywCallClean:x=>x
  };
  const turn=runInNewContext(app.slice(a,b)+'\nOJ',world);
  const call=turn({llm:context,now:()=>new Date()},entry,'今天的天氣',{});
  assert.deepEqual(drawn,[320,180,'image/jpeg',.48]);
  assert.equal(sent,undefined);
  if(change==='hidden')world.document.hidden=true;
  if(change==='paused')frame.suspended=true;
  if(change==='muted')frame.track.muted=true;
  if(change==='disabled')frame.track.enabled=false;
  if(change==='ended')frame.track.readyState='ended';
  if(change==='reopened')frame.revision+=2;
  if(change==='switched')world.ywCam={...frame};
  if(change==='settings'||change==='storage')share=false;
  if(change==='noTrack')frame.track=null;
  if(change==='model')model.vision=false;
  resume('');
  assert.equal(await call,'ok');
  if(change==='stable')assert.equal(sent[0].type,'image');
  else {
    assert.equal(typeof sent,'string',change);
    assert.match(sent,/今天的天氣/);
    assert.doesNotMatch(sent,/對方這一刻的畫面|000000/);
  }
}
console.log('✓ Current camera only, smaller frame, text survives eleven mid-turn changes');
