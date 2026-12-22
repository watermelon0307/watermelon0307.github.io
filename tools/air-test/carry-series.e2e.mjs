// Full OS player. Play the actual end of each MP3, then load the next
// approved recording in the same element. All speed changes are real.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';
const media=storyServer();
await withAngel(async page=>{
  const sheet=page.locator('#wos-fm');
  const get=key=>sheet.locator('[data-'+key+']'),tap=key=>get(key).tap();
  const audio=sheet.locator('audio');
  const start=async (id='tide1',ms=190500)=>{
    await page.evaluate(({id,ms})=>WarmthOS.music.openRadio(id,()=>({ms,rate:1.15})),{id,ms});
    await sheet.waitFor();
    assert.equal(await audio.evaluate(el=>el.hasAttribute('src')),false);
    assert.equal(await get('through').inputValue(),id);
  };
  const wait=async id=>{
    await page.waitForFunction(id=>{
      const el=document.querySelector('#wos-fm audio'),m=WarmthOS.music.state;
      return m.playing&&m.radio===id&&el?.dataset.station===id&&!el.paused&&!el.muted&&el.currentTime>.08;
    },id,{timeout:12000});
    assert(Math.abs(await audio.evaluate(el=>el.playbackRate)-1.15)<.01);
  };
  const finish=async()=>{
    await sheet.waitFor({state:'detached',timeout:11000});
    assert.equal(await page.evaluate(()=>WarmthOS.music.state.song),null);
  };
  const skip=async (to=190.8)=>{
    await audio.evaluate((el,to)=>{el.currentTime=to;},to);
  };
  const verify=async tag=>{
    const bad=await sheet.evaluate(el=>[el,...el.querySelectorAll('header,select,button,label,footer')]
      .filter(node=>node.clientWidth&&(node.scrollWidth>node.clientWidth+2||node.getBoundingClientRect().right>innerWidth+1))
      .map(node=>[node.tagName,node.className,node.scrollWidth,node.clientWidth]));
    assert.deepEqual(bad,[]);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'chain-'+width+'-'+tag+'.png'),scale:'css'});
  };
  const editions=()=>[...new Set(media.editions)];
  try{
    await start();
    assert.equal(await get('through').locator('option').count(),3);
    await get('through').selectOption('tide3');
    await get('end').selectOption('180');
    await verify('queue');
    assert.deepEqual(media.requests,[]);
    await tap('toggle');await wait('tide1');
    assert.deepEqual(editions(),['tide1']);
    await tap('hide');
    await wait('tide2');
    assert.equal(await sheet.isVisible(),false);
    assert.deepEqual(editions(),['tide1','tide2']);
    await page.evaluate(()=>WarmthOS.music.open());
    await sheet.waitFor();
    assert.equal(await get('through').inputValue(),'tide3');
    assert.equal(await get('end').inputValue(),'180');
    assert.equal(await sheet.locator('h2').innerText(),'三點，山頂有海');
    await verify('second');
    await skip();await wait('tide3');
    assert.equal(await get('queue').isVisible(),false);
    assert.equal(await sheet.locator('h2').innerText(),'開往下一頁');
    assert.equal(await get('end').inputValue(),'180');
    await skip();await finish();
    assert.deepEqual(editions(),['tide1','tide2','tide3']);

    media.editions.length=0;
    await start();await tap('toggle');await finish();
    assert.deepEqual(editions(),['tide1']);
    await start();await get('through').selectOption('tide3');
    await get('end').selectOption('chapter');await tap('toggle');await finish();
    assert.deepEqual(editions(),['tide1']);
    await start();await get('through').selectOption('tide2');await tap('toggle');
    await wait('tide2');await skip();await finish();
    assert.deepEqual(editions(),['tide1','tide2']);

    await page.evaluate(async()=>{
      const {saveEpisode}=await import('./os/air/offline-story.mjs');
      for(const id of ['tide1','tide2','tide3'])await saveEpisode(id);
    });
    media.editions.length=0;
    await page.context().setOffline(true);
    await start();await get('through').selectOption('tide3');await tap('toggle');
    await wait('tide2');await skip();await wait('tide3');
    assert(await audio.evaluate(a=>a.src.startsWith('data:audio/mpeg;base64,')));
    await tap('stop');await finish();
    assert.deepEqual(editions(),[]);
    console.log('Opt-in three-episode mobile OS playlist, stop after two, timer and chapter precedence, offline, real MP3',width);
  }catch(e){
    const info=await page.evaluate(()=>{
      const el=document.querySelector('#wos-fm audio');
      return {id:el?.dataset.station,at:el?.currentTime,paused:el?.paused,ended:el?.ended,muted:el?.muted,
        state:el?.readyState,status:document.querySelector('#wos-fm [role=status]')?.textContent};
    });
    console.log('Radio state',info,editions());
    throw e;
  }finally{await page.context().setOffline(false);}
},viewport,null,media);
