// Exercise the actual Settings export picker with a paginated local week.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';

const width=Number(process.env.ICS_WIDTH)||320;
await withAngel(async page=>{
  page.setDefaultTimeout(11000);
  const captured=[];
  page.on('download',d=>captured.push(d));
  await page.evaluate(()=>{
    YWVecMemApp.db.run("WITH RECURSIVE t(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM t WHERE i<53) "+
      "INSERT INTO todos(id,title,note,created_by,created_at,due_at) SELECT 'td_week_'||i,"+
      "CASE WHEN i=53 THEN '翻譯詩篇 %_ 南風' ELSE '整理手稿 '||printf('%02d',i) END,"+
      "'不帶出註解','user',?+i,?+i*60000 FROM t",sim.now,sim.now);
    WarmthOS.openApp('#/life/todos');
  });
  const doc=page.locator('.wos-win.top.ready iframe[src*="Settings.dc.html"]').last();
  const f=await (await doc.elementHandle()).contentFrame();
  const open=f.locator('[data-life=calendar-file]');
  await open.click();
  const panel=f.locator('.yw-ical');
  const by=label=>panel.getByRole('button',{name:label,exact:true});
  const list=panel.locator('.ic-list');
  const search=panel.locator('.ic-search');
  const save=panel.locator('[data-destination=browser]');
  const size=async n=>{
    await panel.getByText(new RegExp('已選 '+n+' / 50')).waitFor();
    assert.equal(await save.isEnabled(),n>0);
    assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  await size(0);
  await search.fill('整理手稿');
  await list.getByText('整理手稿 01',{exact:true}).click();
  await by('下一頁').click();
  await list.getByText('整理手稿 13',{exact:true}).click();
  await search.fill('%_');
  await list.getByText('翻譯詩篇 %_ 南風').click();
  await size(3);
  await search.fill('不帶出註解');
  await list.getByText('沒有符合的項目。').waitFor();
  await by('只看已選').click();
  assert(await search.isHidden());
  assert.equal(await list.locator('input:checked').count(),3);
  await list.getByText('整理手稿 13',{exact:true}).click();
  await size(2);
  assert.equal(await list.locator('input').count(),2);
  await by('回到清單').click();
  assert.equal(await search.inputValue(),'不帶出註解');
  await by('清除勾選').click();
  await search.fill('整理手稿');
  await size(0);
  for(let n=1;n<=4;n++){
    await by('選這頁').click();
    await size(12*n);
    await by('下一頁').click();
  }
  await by('選這頁').click();
  await panel.getByText(/這頁會超過/).waitFor();
  assert.equal(await list.locator('input:checked').count(),0);
  for(const num of [49,50,51])await list.getByText('整理手稿 '+num,{exact:true}).click();
  await panel.getByText(/每個檔案最多/).waitFor();
  assert.equal(await list.locator('input:checked').count(),2);
  await by('只看已選').click();
  await size(50);
  assert.equal(await list.locator('input:checked').count(),12);
  await by('下一頁').click();
  assert.equal(await list.locator('input:checked').count(),12);
  const [d]=await Promise.all([page.waitForEvent('download'),save.click()]);
  const text=(await readFile(await d.path(),'utf8')).replace(/\r\n /g,'');
  assert.equal(text.match(/^BEGIN:VEVENT$/gm)?.length,50);
  assert.equal(new Set(text.match(/^UID:.*$/gm)).size,50);
  assert.match(text,/SUMMARY:整理手稿 50/);
  assert.doesNotMatch(text,/手稿 5[12]|南風|不帶出|DESCRIPTION|VALARM|td_week|ATTENDEE|ORGANIZER/);
  await by('關閉').click();
  await open.click();
  await size(0);
  await search.fill('整理手稿 01');
  await by('選這頁').click();
  await by('只看已選').click();
  await list.getByText('整理手稿 01').click();
  await size(0);
  assert.equal(await search.inputValue(),'整理手稿 01');
  await by('選這頁').click();
  await by('關閉').click();
  assert.equal(captured.length,1);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Exact weekly selection across pages and filters, review, clear, atomic 50 cap and a new blank selection');
},{width,height:width<380?620:844},undefined,{mobileTouch:true,timezoneId:'Asia/Taipei'});
