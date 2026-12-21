// Two genuine, separately signed-in browsers for the same local user.
// The only network intervention is losing or delaying a committed response.
import assert from 'node:assert/strict';
import {running} from '../link-test/isolated.mjs';
import {peers,open,inspect} from './desk-web.mjs';
import {archiveFixture} from './replay-fixture.mjs';
import {watch,trace} from './score-trace.mjs';

const seen=(u,selector,re)=>u.q(selector).filter({hasText:re}).first().waitFor({timeout:20000});
const row=(u,re)=>seen(u,'#replayMarks',re);
const selectQuestion=async u=>{
  await u.tap('replayLookup');
  await u.q('#replayFilter').selectOption('questions');
  await u.q('.replayHit').tap();
  await seen(u,'#currentLine','會有回信嗎');
};
const selectTime=async(u,at)=>{
  await u.tap('replayMode','music');
  await u.q('#replaySeek').evaluate((el,value)=>{
    el.value=String(value);el.dispatchEvent(new Event('input',{bubbles:true}));
  },at);
  await seen(u,'#currentLine','紙飛機');
};
async function run(){
  const width=Number(process.env.AIR_WIDTH||390);
  const {g,h,state,post,first,title,id}=await archiveFixture({width,second:true});
  const another=await g.signInAgain();
  await open(another,width<700?768:390);
  await another.q('.slot').filter({hasText:title}).tap();
  await another.b('replay').waitFor();
  await watch(another);
  const writes=[],reads=[];
  let delayed,release;
  const held=new Promise(resolve=>{release=resolve;});
  await g.ctx.route('**/rpc/warmth_link_air_bookmarks',async route=>{
    const args=route.request().postDataJSON();
    if(args.p_op==='read'){
      reads.push(args);
      if(delayed){
        const response=await route.fetch();
        assert(response.ok());delayed();delayed=null;
        await held;
        await route.fulfill({response});return;
      }
    }else{
      writes.push(args);
      if(writes.length===1){
        const response=await route.fetch();
        assert.equal(response.status(),200);
        assert.equal((await response.json()).used,1);
        await route.abort();return;
      }
    }
    await route.continue();
  });
  const initial=await state(h);
  for(const u of [g,another])await u.tap('replay');
  await selectQuestion(g);
  await selectTime(another,3275);
  assert.deepEqual([reads.length,writes.length],[0,0]);
  for(const u of [g,another]){
    await u.tap('replayMarks');
    await row(u,'還沒有書籤');
  }
  assert.equal(writes.length,0);
  await g.tap('markPut');
  await row(g,'還不能確認');
  await g.tap('markRetry');
  await row(g,'書籤已同步');
  assert.equal(writes.length,2);assert.deepEqual(writes[0],writes[1]);
  assert.deepEqual(writes[0].p_target,{seq:first.rev,slot:0,ms:0});
  assert.doesNotMatch(JSON.stringify([...reads,...writes]),/時間像候鳥|晴羽|葉枝|會有回信/);
  assert.equal(await g.q('.savedSpot').count(),1);
  await another.tap('markPut');
  await row(another,'另一台裝置');
  assert.equal(await another.q('.savedSpot').count(),0);
  await another.tap('markReload');await row(another,'會有回信嗎');
  await another.tap('markPut');await row(another,'書籤已同步');
  assert.equal(await another.q('.savedSpot').count(),2);
  await g.tap('markReload');await row(g,'0:03.275');
  await inspect(g,'marks-list-'+width);
  await g.tap('markJump',0);
  await seen(g,'#currentLine','紙飛機');
  assert.equal(await g.q('#replaySeek').inputValue(),'3275');
  assert.equal(await g.b('replayMode','music').getAttribute('aria-pressed'),'true');
  await g.q('#replaySeek').press('ArrowRight');
  await g.tap('replayMarks');
  await row(g,'更新書籤到這裡');
  await g.tap('markPut');
  await row(g,'書籤已同步');assert.equal(await g.q('.savedSpot').count(),2);
  await another.tap('markReload');
  await seen(another,'.markJump','0:04.275');
  await another.tap('markJump',0);
  assert.equal(await another.q('#replaySeek').inputValue(),'4275');
  assert.equal((await trace(another)).length,0);
  await another.tap('rolling');
  for(let i=0;i<32&&!(await trace(another)).some(x=>x.peak>0);i++)await another.p.waitForTimeout(100);
  const played=(await trace(another))[0];
  assert(played?.offset>=4275&&played.offset<5400&&played.peak>0);
  await another.tap('replayMarks');await row(another,'更新書籤到這裡');
  await another.tap('markRemove',1);
  await row(another,'移除這個私人書籤');
  await another.tap('markCancel');
  assert.equal(await another.q('.savedSpot').count(),2);
  const privateHost=await h.rpc('air_bookmarks',{p_show:id,p_me:h.me.id,p_cursor:initial.cursor,
    p_op:'read',p_target:{},p_version:null,p_nonce:null});
  assert.equal(privateHost.used,0);assert.deepEqual(privateHost.items,[]);
  assert.equal(initial.cursor,(await state(h)).cursor);
  const blocked=new Promise(resolve=>{delayed=resolve;});
  await g.tap('markReload');
  await blocked;
  await g.tap('markBack');
  await g.tap('close');
  release();
  await g.tap('replay');
  await seen(g,'#currentLine','開始直播');
  assert.equal(await g.q('.savedSpot').count(),0);
  await g.tap('replayMarks');
  await row(g,'會有回信嗎');
  await post(g,'erase',{seq:first.rev});
  for(const u of [g,another])await u.q('#replayMarks').waitFor({state:'detached',timeout:26000});
  await g.tap('replay');await g.tap('replayMarks');await row(g,'1 / 12');
  assert.doesNotMatch(await g.q('#replayMarks').innerText(),/會有回信/);
  await g.tap('markClear');await row(g,'移除這場全部');
  await g.tap('markCancel');assert.equal(await g.q('.savedSpot').count(),1);
  await g.tap('markRemove',0);await g.tap('markConfirm');
  await row(g,'還沒有書籤');
  await g.tap('markBack');
  await selectTime(g,701);
  await g.tap('replayMarks');await g.tap('markPut');await row(g,'書籤已同步');
  await g.tap('markClear');await g.tap('markConfirm');await row(g,'還沒有書籤');
  await another.tap('replay');await another.tap('replayMarks');await row(another,'還沒有書籤');
  assert(peers.every(u=>!u.errors));
  console.log('Isolated bookmarks, second session, lost reply, manual retry, conflicts, measured score, erase and clear',width);
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-440)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
