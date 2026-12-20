import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer,inspect,waitPosition} from './story-fixture.mjs';
const server=storyServer();
await withAngel(async page=>{
  const key='an/fm/story/tide1';
  const read=()=>page.evaluate(k=>api(k),key);
  const write=x=>page.evaluate(([k,value])=>api(k,value),[key,x]);
  const empty={v:1,rev:0,point:null,marks:[]};
  assert.deepEqual(await read(),empty);
  const invalid=await page.evaluate(async([key,p])=>{
    const send=async body=>(await fetch('/api/'+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status;
    const list=[];
    for(const x of [{point:-1},{point:192000},{point:9.5},{marks:[0,0]},{marks:[1,0]},{marks:[-1]},{marks:[12]},
      {v:2},{marks:['1']},{text:'private'},{rev:99}])list.push(await send({...p,...x}));
    const stale={db:YWVecMemApp.db,current:()=>false};
    list.push(YWAngelRoom.fmNarratedMarks(stale).status,YWAngelRoom.fmNarratedMarks(stale,p).status);
    return list;
  },[key,empty]);
  assert.deepEqual(invalid,[...Array(10).fill(400),409,409,409]);
  assert.deepEqual(await read(),empty);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=s=>f.locator(s),button=k=>q('[data-story="'+k+'"]');
  const tap=k=>button(k).tap();
  const enter=async()=>{
    await q('#anmain [data-a=fm-narrated]').tap();
    await q('[data-mark="0"]:enabled').waitFor();
  };
  const exit=async()=>{
    await q('#ansheet .an-sh-h [data-a=close]').tap();
    await q('.af-story').waitFor({state:'detached'});
  };
  try{
    await q('#annav [data-tab=live]').tap();
    await q('#anmain [data-sub=fm]').tap();
    await enter();
    assert.equal(server.requests.length,0);
    await inspect(page,f,'account');
    await tap('play');await waitPosition(f,.19);
    await q('[data-cue="7"]').tap();await waitPosition(f,111.61);
    await tap('play');
    const clock=await q('.af-story audio').evaluate(el=>Math.round(el.currentTime*1000));
    assert.deepEqual(await read(),empty);
    await tap('pin');
    await button('recall').waitFor();
    const saved=await read();
    assert.equal(saved.rev,1);
    assert(saved.point>=111570&&saved.point<116600,JSON.stringify({saved,clock}));
    assert(Math.abs(saved.point-clock)<50,JSON.stringify({saved,clock}));
    const external=await write({...saved,marks:[2,7]});
    await q('[data-mark="4"]').tap();
    await button('reload').waitFor();
    assert.deepEqual(await read(),external);
    await tap('reload');
    await q('[data-mark="7"][aria-pressed=true]').waitFor();
    await q('[data-mark="2"]').tap();
    await q('[data-mark="2"][aria-pressed=false]').waitFor();
    assert.deepEqual(await read(),{...saved,rev:3,marks:[7]});
    await exit();
    await enter();
    await tap('recall');await waitPosition(f,saved.point/1000-.06);
    await q('.af-story').evaluate(el=>window.savedPlayer=el.querySelector('audio'));
    await exit();
    await page.waitForTimeout(300);
    assert.equal(await q('body').evaluate(()=>savedPlayer.paused&&!savedPlayer.hasAttribute('src')),true);
    await enter();
    await tap('forget');
    await button('recall').waitFor({state:'hidden'});
    assert.deepEqual(await read(),{...empty,rev:4,marks:[7]});
    await tap('play');await waitPosition(f,.09);
    await q('body').evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
    await q('[data-story="play"][aria-pressed=false]').waitFor();
    assert.equal(await page.evaluate(()=>sim.calls),0);
    console.log('Story account',width,'verified real playback, identity, revision conflict, clear, suspended and closed audio, no model calls');
  }catch(e){
    console.log('Sheet',(await q('#ansheet').innerText({timeout:1000}).catch(()=>'-')).slice(0,320));
    throw e;
  }
},viewport,null,server);
