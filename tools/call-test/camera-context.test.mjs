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
const cameraChanges=['stable','hidden','paused','muted','disabled','ended','reopened','switched','settings','model','storage','noTrack'];
const displayChanges=['stable','hidden','stale','minimized','differentOwner','model','cut','noDisplay'];
for(const display of [false,true])for(const change of display?displayChanges:cameraChanges){
  let captured=0;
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
    zA:()=>character,ywTurnUser:()=>({}),Zl:none,mr:()=>[],dc:none,ywCallFeedback:none,ywTone:{add:none},
    GtA:none,ywToneOk:none,oi:none,Lg:none,fAA:none,st:()=>({}),ywMainRow:none,ywRecallRows:()=>[],
    ywResident:()=>({ids:new Set()}),SJ:[],y$:none,Gm:none,ywMP:()=>({}),ywRecallTop:0,
    QJ:none,CiA:none,ywChCall:none,ywCallRules:none,ywNL:{code:none,alt:none},ywCallClean:x=>x
  };
  const turn=runInNewContext(app.slice(a,b)+'\nOJ',world);
  const options=display?{display:10}:{};
  if(display&&change!=='noDisplay')world.YWCall.screenFrame=(id,turn)=>{
    captured++;
    assert.equal(id,'call');
    return turn===10&&change!=='stale'?{data:'consented-pixels'}:undefined;
  };
  const call=turn({llm:context,now:()=>new Date()},entry,'今天的天氣',options);
  if(display)assert.equal(drawn,undefined);
  else assert.deepEqual(drawn,[320,180,'image/jpeg',.48]);
  assert.equal(captured,0);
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
  if(change==='minimized')world.YWCall.viewHidden=true;
  if(change==='differentOwner')world.YWIdn={isCurrent:()=>false};
  if(change==='cut')options.cut=true;
  resume('');
  if(options.cut) {
    assert.equal(await call,'');assert.equal(captured,0);assert.equal(sent,undefined);
    continue;
  }
  assert.equal(await call,'ok');
  if(display){
    assert.equal(drawn,undefined,'a lost display cannot fall through to the camera');
    assert.equal(JSON.stringify(entry).includes('consented-pixels'),false);
    if(change==='stable') {
      assert.equal(captured,1);
      assert.deepEqual([sent[0].mime,sent[0].data],['image/jpeg','consented-pixels']);
      assert.match(options.screenRules,/驗證碼/);
    } else {
      assert.equal(options.screenRules,undefined);
      assert.doesNotMatch(JSON.stringify(sent),/consented-pixels/);
    }
  }
  if(change==='stable')assert.equal(sent[0].type,'image');
  else {
    assert.equal(typeof sent,'string',change);
    assert.match(sent,/今天的天氣/);
    assert.doesNotMatch(sent,/對方這一刻的畫面|000000/);
  }
}
console.log('✓ Camera/display scope, permission revocation and text-only fallback during context lookup');
