import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {stations} from './partners-fixture.mjs';
import assert from 'node:assert/strict';

const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async(page,base)=>{
  const {ids,id,other,path}=await stations(page);
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=selector=>frame.locator(selector);
  const pick=who=>q('[data-cast="'+who+'"]');
  const enter=async room=>{
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    await q('#annav [data-tab=live]').tap();
    await q('#anmain [data-sub=fm]').tap();
    await q('[data-a=fm-open][data-id="'+room+'"]').tap();
    await q('.an-fm [data-a=band-open]').tap();
    await pick(ids[0]).waitFor();
  };
  const block=q('.an-partners');
  const act=(name,row=0)=>block.locator((row?'[data-key="'+row+'"] ':'')+'[data-team="'+name+'"]');
  const tap=(...args)=>act(...args).tap();
  const open=async()=>{
    await q('[data-a=band-partners]').tap();
    await block.locator('[data-team=refresh]:enabled').waitFor();
    assert.equal(await block.locator('[data-failure]:visible').count(),0);
  };
  const check=async name=>{
    const issues=await block.evaluate(el=>[el,...el.querySelectorAll('button,p,[data-current],[data-list]')]
      .filter(b=>b.clientWidth&&(b.scrollWidth>b.clientWidth+2||b.getBoundingClientRect().right>innerWidth+1||
      b.matches('button')&&b.clientHeight<42)).map(b=>[b.tagName,b.textContent.slice(0,20),b.clientWidth,b.scrollWidth,b.clientHeight]));
    assert.deepEqual(issues,[],name);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'partners-'+width+'-'+name+'.png'),scale:'css'});
  };
  const state=()=>page.evaluate(()=>YWVecMemApp.db.getSetting('an:fm.partners',null));
  const notice=matcher=>block.locator('[data-notice]').filter({hasText:matcher}).waitFor();
  const error=matcher=>block.locator('[data-failure]').filter({hasText:matcher}).waitFor();
  try{
    await enter(id);
    await open();
    assert(await act('save').isDisabled());
    assert.equal(await state(),null);
    await tap('back');
    await pick(ids[1]).tap();await pick(ids[2]).tap();
    await open();
    await tap('save');await notice('已記住');
    assert.equal((await state()).rev,1);
    await tap('save');await notice('已經在名單');
    await check('saved');
    await tap('remove',1);
    await act('confirm',1).waitFor();
    await check('remove');
    await tap('cancel',1);
    assert.equal((await state()).rev,1);
    await page.evaluate(([path,ids])=>api(path,{op:'save',v:1,rev:1,cast:ids.slice(3,6)}),[path,ids]);
    await tap('use',1);
    await error('已更新');
    assert.equal(await block.locator('[data-team=use]').count(),0);
    await tap('refresh');await act('use',2).waitFor();
    await tap('use',2);
    for(const [i,who] of ids.entries())assert.equal(await pick(who).getAttribute('aria-checked'),String(i>=3));
    await q('[data-a=band-original]').tap();
    assert.equal(await q('[data-budget]').inputValue(),'0');
    assert.equal(await q('[data-memory]').inputValue(),'0');
    assert(await q('[data-ensemble=review]').isDisabled());
    assert.match(await q('[data-ensemble-root]').innerText(),/朝凪、波音、山岫/);
    await q('[data-ensemble=back]').tap();
    await open();
    await page.evaluate(who=>YWVecMemApp.db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES(?,'block',?)",who,sim.now),ids[4]);
    await tap('use',2);await error('無法使用');
    await tap('refresh');await act('use',2).waitFor();
    assert(await act('use',2).isDisabled());
    assert(!(await block.locator('[data-key="2"]').innerText()).includes(ids[4]));
    await check('stale');
    await tap('remove',2);
    await tap('confirm',2);await notice('已移除');
    assert.equal((await state()).rev,3);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    assert.equal((await page.evaluate(k=>api('an/rooms/'+k+'/band'),id)).session.on,false);
    const time=await page.evaluate(()=>sim.now);
    await page.evaluate(()=>__yuwenLocal.flush());
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:45000});
    // Re-opening the profile creates a new app instance. Keep the same
    // synthetic afternoon so the test never depends on the host time zone.
    await page.evaluate(time=>{YWVecMemApp.now=()=>new Date(time);},time);
    await enter(other);
    await open();
    assert.equal((await state()).rev,3);
    assert.equal(await act('use',2).count(),0);
    if(await act('use',1).isDisabled())console.log('Unavailable',await page.evaluate(async path=>{
      const read=async url=>(await fetch('/api/'+url)).json();
      return [(await read(path.slice(0,-9))).mine?.map(p=>[p.name,p.ok,p.why]),await read(path)];
    },path.replace(id,other)));
    await tap('use',1);
    assert.equal(await pick(ids[2]).getAttribute('aria-checked'),'true');
    console.log('Partners',width,'reopen in second station, no settings copied, opt-in, conflicts, revocation, confirmation');
  }catch(e){
    console.log('Desk',(await q('#ansheet').innerText({timeout:800}).catch(()=>'-')).slice(0,455));
    throw e;
  }
},{width,height:width>500?1040:840},null,{mobileTouch:true});
