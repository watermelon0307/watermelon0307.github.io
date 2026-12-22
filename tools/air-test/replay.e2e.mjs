import assert from 'node:assert/strict';
import {running} from '../link-test/isolated.mjs';
import {peers,inspect} from './desk-web.mjs';
import {archiveFixture} from './replay-fixture.mjs';
import {watch,trace} from './score-trace.mjs';

async function run(){
  const width=Number(process.env.AIR_WIDTH||390);
  const {g,c,state,post,first}=await archiveFixture({many:true,width});
  const q=g.q,tap=g.tap;
  const has=(where,text)=>q(where).filter({hasText:text}).first().waitFor({timeout:12000});
  const seek=()=>q('#replaySeek').inputValue().then(Number);
  const enter=async (filter,word)=>{
    await tap('replayLookup');
    await q('#replayFilter').selectOption(filter);
    await q('#replayQuery').fill(word);
  };
  const waitTrace=async check=>{
    const start=Date.now();
    let rows;
    do{
      rows=await trace(g);
      if(check(rows))return rows;
      await g.p.waitForTimeout(90);
    }while(Date.now()<start+6500);
    assert.fail('Missing audio observation '+JSON.stringify(rows.slice(-3)));
  };
  assert.ok((await state()).more);
  await watch(g);
  await tap('replay');
  await has('#currentLine','開始直播');
  await inspect(g,'review-open-'+width);
  const leaks=[];
  g.p.on('request',r=>{
    if([r.url(),r.postData()].some(value=>value?.includes('晴羽')||value?.includes(encodeURIComponent('晴羽'))))leaks.push(r.method());
  });
  await enter('roles','候鳥 晴羽');
  await has('#replayResults','時間像候鳥');
  assert.equal(await q('.replayHit').count(),1);
  await q('.replayHit').tap();
  await has('#currentLine','時間像候鳥');
  await q('#replayRate').selectOption('2');
  await tap('replayMode','stage');
  await has('#currentLine','時間像候鳥');
  await enter('hosts','回信');
  assert.equal(await q('.replayHit').count(),8);
  await tap('replayPage',1);await has('#replayResults','島嶼回信 10');
  await inspect(g,'review-index-'+width);
  await tap('replayPage',2);
  await q('.replayHit').last().tap();
  await has('#currentLine','島嶼回信 19');
  await enter('questions','回信');
  await q('.replayHit').tap();
  await has('#currentLine','會有回信嗎？');
  assert.equal(await g.b('replayMode','all').getAttribute('aria-pressed'),'true');
  await enter('music','海岸訊號');await has('#replayResults','找不到符合的段落');
  await q('#replayFilter').selectOption('requests');await has('#replayResults','海岸訊號');
  await tap('replayLookup');
  await tap('replayMode','music');
  await has('#currentLine','紙飛機');
  assert.equal((await trace(g)).length,0);
  await tap('rolling');
  await waitTrace(rows=>rows.some(x=>x.track==='paper'&&x.peak>0));
  await g.p.waitForTimeout(750);await tap('rolling');
  const a=await seek();assert(a>500);
  await waitTrace(rows=>rows.at(-1)?.ended);
  await g.p.waitForTimeout(420);assert.equal(await seek(),a);
  await tap('rolling');
  await waitTrace(rows=>rows.at(-1)?.offset>=a-15&&rows.at(-1).peak>0);
  await inspect(g,'review-music-'+width);
  const range=q('#replaySeek');
  await range.focus();
  await range.press('ArrowRight');
  assert((await seek())>=a+990);
  await waitTrace(rows=>rows.at(-1)?.ended);
  await tap('rolling');await waitTrace(rows=>!rows.at(-1)?.ended&&rows.at(-1)?.peak>0);
  await post(g,'erase',{seq:first.rev});
  await q('#currentLine').waitFor({state:'detached',timeout:25000});
  const rows=await waitTrace(items=>items.at(-1)?.ended);
  assert(rows.every(e=>!e.liveOutputs||e.liveOutputs===1));
  await tap('replay');await enter('questions','');
  await has('#replayResults','找不到符合的段落');
  await q('#replayFilter').selectOption('requests');
  await has('#replayResults','這首當作回信');
  await g.rpc('block',{p_user:c.me.id});
  await q('#replayQuery').waitFor({state:'detached',timeout:25000});
  await tap('replay');await enter('requests','');
  await has('#replayResults','找不到符合的段落');
  await tap('close');
  assert.deepEqual(leaks,[]);
  assert(!g.errors);
  console.log('Paged review, private search, stage, real audio, pause, seek, erasure and block',width);
}
try{await run();}
catch(e){
  for(const u of peers)console.log(await u.q?.('#air').innerText({timeout:1700}).then(x=>x.slice(-430)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
