// Real local API, deterministic tasks. Defer selected responses across view changes.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(22000);
  const today=await page.evaluate(()=>{
    const {db}=YWVecMemApp, d=new Date(sim.now);
    db.run("WITH RECURSIVE x(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM x WHERE i<2052) "+
      "INSERT INTO todos(id,title,note,created_by,created_at,due_at) SELECT 'td_win_'||printf('%04d',i),"+
      "'朗讀 '||printf('%04d',i),'私人備註'||i,'user',?+i,? FROM x",sim.now,sim.now);
    WarmthOS.nav('Settings.dc.html');
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  });
  const f=await (await page.waitForSelector('.wos-win.top.ready[data-page="Settings"] iframe')).contentFrame();
  await f.waitForFunction(()=>window.WOS?.instance()?.push);
  await f.evaluate(()=>{
    const q=window.readPanel={calls:[],legacy:false}, api=WOS.api;
    WOS.api=async function(path,...rest){
      if (!path.startsWith('/api/life/calendar?') || !path.includes('view=panel')) return api.call(this,path,...rest);
      const url=new URL(path,location.href);
      q.calls.push(url.searchParams.get('offset'));
      if(q.legacy) url.searchParams.delete('view');
      if(q.fail){q.fail=false;throw Object.assign(Error('Unreachable'),{status:503});}
      const reply=await api.call(this,url.pathname+url.search,...rest);
      if(q.hold){
        q.hold=false;
        await new Promise(r=>{q.resume=r;});
      }
      return reply;
    };
    WOS.instance().push('todo');
  });
  const ctrl=name=>f.locator('[data-life="'+name+'"]');
  const rows=ctrl('events').locator('.ev');
  const first=n=>rows.first().filter({hasText:'朗讀 '+String(n).padStart(4,'0')}).waitFor();
  await first(0);
  const diagnostic=await f.evaluate(()=>{
    const {items,total,panel}=WOS.instance().state.cal;
    return {total,size:panel.size,count:items.length,calls:readPanel.calls};
  });
  assert.deepEqual(diagnostic,{total:2053,size:20,count:20,calls:[null]});
  await f.evaluate(()=>{readPanel.fail=true;});
  await ctrl('day-next').click();
  await f.waitForFunction(()=>!!WOS.instance().state.cal.pageError);
  await first(0);
  await ctrl('week-retry').click();
  await first(20);
  assert.deepEqual(await f.evaluate(()=>readPanel.calls),[null,'20','20']);
  // Editing an event outside both first pages must re-read its actual source.
  await rows.first().getByRole('button').click();
  const dialog=f.locator('.yw-td-editor');
  await dialog.waitFor();
  assert.equal(await dialog.locator('input[type="text"]').first().inputValue(),'朗讀 0020');
  await dialog.getByRole('button',{name:'取消'}).click();
  await dialog.waitFor({state:'hidden'});
  await f.evaluate(()=>{readPanel.fail=true;});
  await ctrl('day-next').click();
  await f.waitForFunction(()=>!!WOS.instance().state.cal.pageError);
  await first(20);
  await ctrl('day-prev').click();
  await first(0);
  assert.equal(await ctrl('week-retry').isVisible(),false);
  await ctrl('day-next').click();
  await first(20);
  assert.equal(await ctrl('week-retry').isVisible(),false);
  await f.evaluate(()=>{readPanel.hold=true;});
  await ctrl('day-next').click();
  await f.waitForFunction(()=>!!readPanel.resume);
  assert.equal(await ctrl('day-next').isDisabled(),true);
  await first(20);
  await f.locator('button[data-day]:not([data-day="'+today+'"])').first().click();
  await ctrl('day-pages').waitFor({state:'detached'});
  await f.evaluate(()=>readPanel.resume());
  await f.waitForFunction(()=>!WOS.instance().state.cal.reading);
  assert.equal(await rows.count(),0);
  await f.locator('button[data-day="'+today+'"]').click();
  await first(0);
  // Jump to the same page as 102 Next gestures without 102 test taps.
  await f.evaluate(async today=>{
    const app=WOS.instance(), dayPage={scope:today+'|mine',start:2040};
    app.setState({dayPage});
    await app.calLoad(0,'mine',dayPage);
  },today);
  await first(2040);
  assert.equal(await rows.count(),13);
  assert.equal(await ctrl('day-next').isDisabled(),true);
  await page.evaluate(()=>YWVecMemApp.db.run("DELETE FROM todos WHERE id>='td_win_2035' AND id LIKE 'td_win_%'"));
  await f.evaluate(()=>WOS.instance().calLoad());
  await first(2020);
  assert.equal(await rows.count(),15);
  await f.evaluate(async()=>{
    const app=WOS.instance();
    readPanel.legacy=true;
    readPanel.calls=[];
    app.setState({dayPage:null});
    await app.calLoad(0,'mine',null);
  });
  await first(0);
  await ctrl('day-next').click();
  await first(20);
  assert.equal(await f.evaluate(()=>readPanel.calls.length),4);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Calendar window retry, edit, interrupted paging, 2,053 rows, deletion and legacy service');
},{width:390,height:844},undefined,{mobileTouch:true,timezoneId:'Asia/Taipei'});
