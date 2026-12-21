// Exercise the real OS route over enough saved history to span the old 50-row cap.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

const width=Number(process.env.TODO_WIDTH)||320;
await withAngel(async page=>{
  page.setDefaultTimeout(9500);
  await page.evaluate(()=>{
    YWVecMemApp.db.run("WITH RECURSIVE t(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM t WHERE i<137) "+
      "INSERT INTO todos(id,title,note,created_by,created_at,done_at) SELECT 'td_p_'||i,"+
      "CASE WHEN i=123 THEN '領取書籤' WHEN i=64 THEN '歸還詩集' ELSE '書單第'||i||'本' END,"+
      "CASE WHEN i IN (3,64) THEN 'Shelf%_A' ELSE '' END,'user',?+i,CASE WHEN i>63 THEN ?+i ELSE NULL END FROM t",sim.now,sim.now);
    YWVecMemApp.db.run("UPDATE todos SET due_at=? WHERE id='td_p_64'",sim.now);
    WarmthOS.openApp('#/life/todos');
  });
  const doc=page.locator('.wos-win.top.ready iframe[src*="Settings.dc.html"]').last();
  const f=await (await doc.elementHandle()).contentFrame();
  const input=f.locator('#st-task-search'),rows=f.locator('[data-todo]');
  const search=f.locator('[data-act=task-search]'),clear=f.locator('[data-act=task-clear]');
  const pick=n=>f.locator('[data-todo="td_p_'+n+'"]');
  const nav=kind=>f.locator('[data-pages='+kind+']');
  const next=kind=>nav(kind).getByText('下一頁',{exact:true});
  const prev=kind=>nav(kind).getByText('上一頁',{exact:true});
  const result=text=>f.locator('.td-results').filter({hasText:text}).waitFor();
  const calendar=f.locator('[data-life=events] .ev[data-src=todo]').filter({hasText:'歸還詩集'});
  const days=f.locator('[data-wk-capsule="st-days"] [data-day]');
  const day=f.locator('[data-day][aria-pressed="true"]');
  await day.scrollIntoViewIfNeeded();
  const hit=await day.boundingBox();
  await page.mouse.move(hit.x+hit.width/2,hit.y+hit.height/2);
  await page.mouse.down();
  // Sample the full press, not just the settled layout after release.
  const sizes=await days.evaluateAll(async nodes=>{
    const samples=[],start=performance.now();
    do {
      samples.push(...nodes.map(el=>{
        const b=el.getBoundingClientRect();
        return [b.width,b.height,b.left,b.right,innerWidth];
      }));
      await new Promise(requestAnimationFrame);
    }while(performance.now()-start<160);
    return {days:nodes.length,min:Math.min(...samples.map(([w,h])=>Math.min(w,h))),
      inside:samples.every(([, ,left,right,vw])=>left>=-1&&right<=vw+1)};
  });
  await page.mouse.up();
  assert.equal(sizes.days,7);
  assert(sizes.inside&&sizes.min>=44,JSON.stringify(sizes));
  console.log('✓ All seven day controls keep a full target during press',width,sizes.min);
  await calendar.locator('[data-life=open-event]').click();
  const panel=f.locator('.yw-td-editor');
  assert.equal(await panel.getByLabel('備註').inputValue(),'Shelf%_A');
  await panel.getByText('清除時間').click();
  await panel.getByText('儲存',{exact:true}).click();
  await calendar.waitFor({state:'detached'});
  assert(await page.evaluate(async()=> (await api('todos/query',{view:'record',id:'td_p_64'})).todos[0].doneAt!=null));
  await pick(1).waitFor();
  assert.equal(await rows.count(),20);
  assert(await prev('open').isDisabled());
  for(const n of [21,41,61]){
    await next('open').click();
    await pick(n).waitFor();
    assert(await rows.count()<=20);
  }
  assert(await next('open').isDisabled());
  await prev('open').click();
  await pick(41).waitFor();
  await f.locator('[data-act=done-toggle]').click();
  for(const n of [137,117,97,77]){
    if(n!==137)await next('done').click();
    await pick(n).waitFor();
    assert(await rows.count()<=40);
    assert.equal(await nav('done').locator('[aria-live=polite]').innerText(),(1+(137-n)/20)+' / 4 頁');
    assert.equal(await nav('open').locator('[aria-live=polite]').innerText(),'3 / 4 頁');
    assert.match(await f.locator('[data-act=done-toggle]').innerText(),/收起做完的 74 件/);
    assert(await pick(41).isVisible());
  }
  assert(await next('done').isDisabled());
  await pick(64).locator('.tdn').click();
  const edit=f.locator('.yw-td-editor');
  assert.equal(await edit.getByLabel('備註').inputValue(),'Shelf%_A');
  await edit.getByLabel('標題').fill('歸還詩集與書籤');
  await edit.getByText('儲存',{exact:true}).click();
  await pick(64).filter({hasText:'書籤'}).waitFor();
  console.log('✓ Independent open and completed pages, edited the 74th completed item');
  await input.fill('shelf%_');
  await input.press('Enter');
  await result('1 件待辦、1 件已完成');
  assert.equal(await rows.count(),2);
  assert(await pick(64).isVisible()&&await pick(3).isVisible());
  assert.equal(await nav('open').count(),0);
  await input.fill('書籤');
  await search.click();
  await result('0 件待辦、2 件已完成');
  assert(await pick(123).isVisible()&&await pick(64).isVisible());
  await input.fill('a'.repeat(120));
  await search.click();
  await result('0 件待辦、0 件已完成');
  assert.equal(await rows.count(),0);
  const fit=await f.evaluate(async()=>{
    const box=document.querySelector('[data-life=todos]');
    const buttons=[...box.querySelectorAll('.td-search button')];
    const samples=[],start=performance.now();
    do{
      samples.push(...buttons.map(el=>{
        const b=el.getBoundingClientRect();
        return Math.min(b.width,b.height);
      }));
      await new Promise(requestAnimationFrame);
    }while(performance.now()-start<200);
    return {count:buttons.length,min:Math.min(...samples),overflow:box.scrollWidth-box.clientWidth,
      outside:box.getBoundingClientRect().right-innerWidth};
  });
  assert(fit.count===2&&fit.min>=44&&fit.overflow<=1&&fit.outside<=1,JSON.stringify(fit));
  await clear.click();
  await pick(1).waitFor();
  assert.equal(await input.inputValue(),'');
  assert.equal(await rows.count(),20);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Local note/title search, literal wildcards, keyboard, clear, long empty state fit',width);
},{width,height:width===320?640:844},undefined,{mobileTouch:true,timezoneId:'Asia/Taipei'});
