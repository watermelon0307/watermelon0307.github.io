import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

const width=Number(process.env.AGENT_WIDTH||360);
await withAngel(async (page,base)=>{
  page.setDefaultTimeout(12000);
  const os=name=>page.frameLocator('iframe[src*="'+name+'.html"]').last();
  const flow=os('Flow'), modal=flow.locator('#modal[open]');
  const task=modal.locator('#taskFind');
  const shot=async name=>{if(process.env.AGENT_SHOTS)await page.screenshot({path:process.env.AGENT_SHOTS+'/'+name+'-'+width+'.png'});};
  async function open(source) {
    await task.waitFor();
    await modal.locator('[data-action=team]').waitFor();
    await modal.locator('[data-action=tableAgent]').waitFor();
    await modal.locator('[data-action=cloud]').waitFor();
    assert(await modal.evaluate(m=>m.scrollWidth<=m.clientWidth+1));
    assert.equal(await task.evaluate(b=>b.ownerDocument.location.hash),'');
    await shot('entry-'+source);
    if(source==='library'){
      await modal.locator('[data-action=cloud]').click();
      await modal.locator('[data-flow-cloud]').getByText(/需要使用原始身分/).waitFor();
      await modal.locator('[data-action=tasks]').click();
      await task.waitFor();
    }
    await modal.locator('[data-action=dismiss]').click();
    await modal.waitFor({state:'hidden'});
  }
  try{
    const home=os('Home.dc');
    await home.locator('.hl-btn[aria-label*="App"]').click();
    await home.locator('.hl-app[data-id=sc_agent]').click();
    await open('library');
    const first=await flow.locator('body').evaluate(()=>window.performance.timeOrigin);
    await page.evaluate(()=>WarmthOS.nav('Flow.html#tasks'));
    await open('cached');
    assert.equal(await flow.locator('body').evaluate(()=>window.performance.timeOrigin),first);
    await flow.locator('#name').fill('回到舊視窗時保留我的工作流');
    await flow.locator('[data-action=save]').first().click();
    await flow.locator('#saved',{hasText:'已儲存'}).waitFor();
    assert(await flow.locator('header').evaluate(h=>h.scrollWidth<=h.clientWidth+1));
    await shot('agent-editor');
    await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#companion'));
    const settings=os('Settings.dc');
    const row=settings.locator('[data-wos=agenthub]');
    await row.scrollIntoViewIfNeeded();
    await shot('agent-settings');
    await row.click();
    await open('settings');
    await page.evaluate(()=>WarmthOS.nav('Connect.html'));
    await os('Connect').locator('[data-a=go][data-p=agent]:visible').first().click();
    await open('connect');
    assert.equal(await flow.locator('body').evaluate(()=>window.performance.timeOrigin),first);
    assert.equal(await flow.locator('#name').inputValue(),'回到舊視窗時保留我的工作流');
    await page.waitForFunction(()=>history.state?.wos===1);
    await page.evaluate(()=>history.back());
    await page.waitForFunction(()=>WarmthOS.depth===0 && (history.state?.wos||0)===0);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    console.log('OS library, cached route, settings and Connect all open the task center at '+width+'px.');
  }catch(e){await shot('entry-error');console.error(page.frames().map(f=>f.url().replace(base,'')));throw e;}
},{width,height:800});
