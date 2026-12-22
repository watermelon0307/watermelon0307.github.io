import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer,path} from './story-fixture.mjs';

const radio=storyServer();
let hold,blocked;
const arrivals=[],outgoing=[],completed=[];
const server={mobileTouch:true,async serve(req,res,name){
  if(name!=='os/air/letters.mp3')return;
  const phase=hold?'held':'immediate';
  arrivals.push(phase);
  if(hold){
    blocked();
    await hold;
    if(res.destroyed)return true;
  }
  completed.push(phase);
  return radio.serve(req,res,name);
}};
await withAngel(async page=>{
  page.on('request',req=>{
    if(new URL(req.url()).pathname==='/os/air/letters.mp3')outgoing.push(req.headers().range||'whole');
  });
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=s=>f.locator(s),sheet=page.locator('#wos-fm');
  const key=k=>sheet.locator('[data-'+k+']'),tap=k=>key(k).tap();
  const ride=q('[data-ride]'),status=sheet.locator('[role=status]');
  const open=async()=>{
    await ride.tap();
    await sheet.waitFor();
    await key('part').selectOption('48000');
  };
  const closed=async()=>{
    await sheet.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>WarmthOS.music.state.song),null);
  };
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('#anmain [data-a=fm-narrated]').tap();
  await ride.waitFor();
  await ride.scrollIntoViewIfNeeded();
  const saved=await page.evaluate(()=>api('an/fm/story/tide1'));
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'ride-'+width+'.png'),scale:'css'});
  assert.equal(radio.requests.length,0);
  assert.equal(await page.evaluate(async()=>{
    try{await WarmthOS.music.openRadio('https://example.invalid/music',()=>({ms:0}));return false;}
    catch{return true;}
  }),true);
  await closed();
  radio.fail=true;
  await open();
  assert.equal(radio.requests.length,0);
  await tap('toggle');
  await key('toggle').getByText('重試').waitFor();
  assert.match(await status.textContent(),/連線|重試/);
  assert.equal(await page.evaluate(()=>WarmthOS.music.state.playing),false);
  radio.fail=false;
  await tap('toggle');
  await page.waitForFunction(()=>WarmthOS.music.state.playing&&WarmthOS.music.state.at>48.08);
  assert.equal(await sheet.locator('audio').evaluate(a=>a.muted||a.paused),false);
  await tap('stop');
  await closed();

  let release;
  const received=new Promise(resolve=>{blocked=resolve;});
  hold=new Promise(resolve=>{release=resolve;});
  try{
    await open();
    await tap('toggle');
    let timer;
    try{
      await Promise.race([received,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('MP3 not requested')),6500);})]);
    }finally{clearTimeout(timer);}
    await tap('stop');
    await closed();
  }finally{hold=null;release();}

  // Count when the browser requests the bytes, not when the delayed
  // response unblocks. It may finish after the dialog is gone.
  const before={browser:outgoing.length,server:arrivals.length,completed:completed.length};
  await q('.af-story input[type=file]').setInputFiles(path);
  await q('.af-story [data-source]').getByText(/正在使用你選的本機/).waitFor();
  assert(await ride.isHidden());
  await q('[data-story=play]').tap();
  await q('[data-phase]').getByText('播放中').waitFor();
  await q('#ansheet .an-sh-h [data-a=close]').tap();
  await q('.af-story').waitFor({state:'detached'});
  await closed();
  console.log('Before local file',before,'after',outgoing,arrivals,completed);
  assert.equal(outgoing.length,before.browser);
  assert.equal(arrivals.length,before.server);
  assert(completed.slice(before.completed).every(phase=>phase==='held'));
  assert.deepEqual(await page.evaluate(()=>api('an/fm/story/tide1')),saved);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log(width,'recovered from MP3 failure, cancelled a pending load, local file stayed inside sheet');
},viewport,null,server);
