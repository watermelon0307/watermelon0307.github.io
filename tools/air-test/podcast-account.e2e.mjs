// The radio list exposes a public address, with no automatic subscription.
// Test it with an isolated app profile and with networking disabled.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';
const service=storyServer(),feed='https://watermelon0307.github.io/docs/angel-fm-tide.xml';
await withAngel(async(page,base)=>{
  const requested=[];
  page.context().on('request',r=>{
    const u=new URL(r.url());
    // Home may still be booting its weather widget. The fixture blocks it
    // at the network boundary. Never exempt requests by the ANGEL frame.
    if(u.origin==='https://api.open-meteo.com'&&u.pathname==='/v1/forecast'&&
       /^\/os\/Home(?:\.dc)?\.html$/.test(new URL(r.frame().url()).pathname))return;
    if(u.pathname.endsWith('.mp3')||u.pathname.includes('angel-fm-tide')||u.origin!==base&&/^https?:$/.test(u.protocol))requested.push(u.pathname);
  });
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const angel=page.frameLocator('iframe[src*="Angel.html"]').last();
  await angel.locator('#annav [data-tab=live]').tap();
  await angel.locator('#anmain [data-sub=fm]').tap();
  const panel=angel.locator('#anmain [data-podcast]');
  await panel.locator('summary').tap();
  const field=panel.locator('textarea[readonly]');
  const copy=panel.locator('button'),status=panel.locator('[role=status]');
  assert.equal(await field.inputValue(),feed);
  assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const measurements=await field.evaluate(el=>[el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]);
  assert(measurements.every(n=>n<=1),JSON.stringify(measurements));
  await panel.evaluate(el=>{
    el.scrollIntoView({block:'center'});
    window.received=[];
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async value=>{if(window.refuse)throw Error('denied');received.push(value);}
    }});
  });
  assert.deepEqual(await panel.evaluate(()=>received),[]);
  await page.context().setOffline(true);
  await copy.tap();await status.getByText(/已複製公開網址/).waitFor();
  assert.deepEqual(await panel.evaluate(()=>received),[feed]);
  await panel.evaluate(()=>{window.refuse=true;});
  await copy.tap();await status.getByText(/長按上方網址/).waitFor();
  assert.deepEqual(await field.evaluate(el=>[el.selectionStart,el.selectionEnd]),[0,feed.length]);
  assert(await copy.isEnabled());
  assert.deepEqual(await panel.evaluate(()=>received),[feed]);
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'podcast-angel-'+width+'.png'),scale:'css'});
  await panel.locator('summary').tap();
  assert(!await field.isVisible());
  assert.deepEqual(service.requests,[]);
  assert.deepEqual(requested,[]);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  assert(await page.evaluate(s=>![localStorage,sessionStorage].some(o=>JSON.stringify(o).includes(s)),feed));
  await page.context().setOffline(false);
  console.log('Podcast inside ANGEL',width,'offline copy and denied fallback, full address visible, no subscription, model call or media transfer.');
},viewport,null,service);
