import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';
import {letters} from '../../os/air/letters.mjs';

const service=storyServer();
await withAngel(async page=>{
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const sheet=page.locator('#wos-fm'),fd=frame.locator('.af-dial'),dial=sheet.locator('.af-dial');
  const touch=key=>fd.locator('[data-dial-'+key+']').tap();
  const tap=key=>dial.locator('[data-dial-'+key+']').tap();
  const go=key=>page.evaluate(key=>WarmthOS.music[key](),key);
  const state=()=>page.evaluate(()=>WarmthOS.music.state);
  const playing=()=>page.waitForFunction(()=>{
    const m=WarmthOS.music.state;
    if(!m.playing||m.radio!=='dial'||window.radioProbe?.context.state!=='running')return false;
    const data=new Float32Array(radioProbe.fftSize);
    radioProbe.getFloatTimeDomainData(data);
    return data.some(v=>Math.abs(v)>.0001);
  });
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await frame.locator('#annav [data-tab=live]').waitFor();
    if(await frame.locator('#ansheet.on .an-sh-h [data-a=close]').count())
      await frame.locator('#ansheet .an-sh-h [data-a=close]').tap();
    await frame.locator('#annav [data-tab=live]').tap();
    await frame.locator('#anmain [data-sub=fm]').tap();
    await frame.locator('#anmain [data-a=fm-dial]').tap();
    await fd.waitFor();
  };
  const inspect=async label=>{
    const bad=await sheet.evaluate(el=>[el,...el.querySelectorAll('button,h2,select,input,summary,div,label')].filter(e=>
      e.clientWidth&&(e.scrollWidth>e.clientWidth+2||e.getBoundingClientRect().right>innerWidth+1||
      e.matches('button,select,input,summary')&&e.getBoundingClientRect().height<43.5))
      .map(e=>[e.tagName,e.textContent.slice(0,16),e.clientWidth,e.scrollWidth]));
    assert.deepEqual(bad,[]);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'dial-carry-'+width+'-'+label+'.png'),scale:'css'});
  };
  const ready=async()=>{
    await sheet.waitFor();await dial.waitFor();
    await page.waitForFunction(()=>WarmthOS.music.state.radio==='dial');
    assert.equal((await state()).playing,false);
    assert.equal(await page.evaluate(()=>WarmthOS.music.takeBack()),null);
  };
  try{
    await page.evaluate(()=>{
      // Pass-through analyser on the OS graph, never a fake media event.
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(to,...rest){
        if(to===this.context.destination){
          const meter=window.radioProbe=this.context.createAnalyser();
          connect.call(this,meter);
          connect.call(meter,to);
          return to;
        }
        return connect.call(this,to,...rest);
      };
    });
    await open();
    assert.equal(service.requests.length,0);
    await fd.locator('[data-dial-timer]').selectOption('8');
    await fd.locator('[data-dial-volume]').fill('37');
    await touch('start');
    await page.waitForFunction(()=>document.querySelector('iframe[src*="Angel.html"]').contentDocument
      .querySelector('[data-dial-progress]')?.value>1350);
    await touch('ride');await ready();
    assert.equal(await dial.locator('[data-dial-volume]').inputValue(),'37');
    assert.equal(await dial.locator('[data-dial-timer]').inputValue(),'8');
    assert.match(await dial.locator('[data-dial-remaining]').textContent(),/7:5/);
    const pos=await fd.locator('[data-dial-progress]').evaluate(b=>b.value);
    assert(Math.abs((await state()).at*1000-pos)<350&&pos>1300);
    await tap('toggle');await playing();await inspect('music');
    const m=await state();
    assert(m.at*1000>=pos-350&&m.duration===48);
    await sheet.locator('[data-hide]').tap();
    await sheet.waitFor({state:'hidden'});
    await page.evaluate(()=>WarmthOS.nav('Notes.dc.html',{}));
    await page.locator('iframe[src*="Notes.dc.html"]').last().waitFor();
    await page.waitForFunction(prior=>WarmthOS.music.state.at>prior+.5,m.at);
    await playing();
    assert.equal(service.requests.length,0);
    await page.evaluate(()=>WarmthOS.music.control('toggle'));
    assert.equal((await state()).playing,false);
    await go('open');await sheet.waitFor();
    await tap('now');await playing();
    assert.equal(await dial.locator('[data-dial-now]').isVisible(),false);
    // A rejected target must leave the existing OS graph intact.
    assert(await page.evaluate(async()=>{
      try{
        await WarmthOS.music.openRadio('dial',()=>({band:'https://example.invalid',ms:null,
          until:null,minutes:24,volume:50}));
        return false;
      }catch{return true;}
    }));
    await playing();
    await page.evaluate(()=>advance(8*60000));
    await sheet.waitFor({state:'detached'});
    assert.equal((await state()).song,null);
    await open();
    // Exercise ANGEL's opted-in recording, with the transport failing.
    await fd.evaluate(async()=>{
      const {saveEpisode}=await import('./air/offline-story.mjs');
      await saveEpisode('tide1');
      resetTime();
      top.resetTime();
    });
    service.fail=true;
    await fd.locator('[data-band=tide]').tap();
    await touch('ride');await ready();
    assert.deepEqual(service.editions,['tide1']);
    assert.equal((await state()).song.name,letters.title);
    await tap('toggle');await playing();await inspect('story');
    assert.deepEqual(service.editions,['tide1']);
    await sheet.locator('[data-hide]').tap();
    await page.evaluate(()=>document.dispatchEvent(new Event('yowen:logout')));
    await sheet.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>[WarmthOS.music.state.song,window.radioProbe.context.state]),[null,'closed']);
    console.log('OS radio carries position, volume, deadline, saved audio and native output across apps; logout closes graph',width);
  }catch(err){
    console.error('handoff',await state(),service.editions,await sheet.innerText({timeout:450}).catch(()=>'-'),
      await fd.locator('[data-dial-receipt]').innerText({timeout:550}).catch(()=>'-'));
    throw err;
  }
},viewport,async page=>{
  await page.addInitScript(()=>{
    const now=Date.now;
    let offset=0;
    window.advance=ms=>{offset+=ms;};
    window.resetTime=()=>{offset=Date.UTC(2026,11,21)+4500-now();};
    Date.now=()=>now()+offset;
  });
},service);
