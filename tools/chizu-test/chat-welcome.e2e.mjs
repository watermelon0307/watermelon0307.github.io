import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p = await open({ path: '/chizu/#/chat', reduced:true, size:'small', fixedTime:'2026-12-30T14:15:00+08:00' });
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const action = name => p.locator('.ch-start').getByRole('button',{name,exact:true});
  const cap = p.locator('.sh-cap'), text = cap.locator('textarea'), draft = p.locator('.ch-in textarea');
  const save = cap.getByRole('button',{name:'存成筆記'});
  const close = async () => {
    await cap.getByRole('button',{name:'關閉'}).click();
    await cap.waitFor({state:'detached'});
  };
  const snapshot = () => p.evaluate(async () => {
    const {store} = await import('./core/store.mjs');
    const {blobs} = await import('./core/blobs.mjs');
    const {textOf} = await import('./modules/notes/data.mjs');
    return {
      counts:['expense','event','task','chat'].map(k=>store.count(k)),
      files:(await blobs.all()).map(f=>[f.name, !!f.private]),
      notes:store.all('note').map(n=>[n.title,textOf(n)])
    };
  });
  const first = await snapshot();
  await action('記一筆').click();
  await p.locator('.cz-sheet.is-le').getByText('記下來',{exact:true}).waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.cz-sheet.is-le').waitFor({state:'detached'});
  assert.deepEqual(await snapshot(),first);
  await p.evaluate(async()=>(await import('./core/registry.mjs')).setOn('ledger',false));
  await action('記一筆').waitFor({state:'detached'});
  await p.evaluate(async()=>(await import('./core/registry.mjs')).setOn('ledger',true));
  await action('記一筆').waitFor();
  console.log('✓ 首頁可直接開啟起司錢包，取消不記帳，入口隨應用開關更新');

  const idea = '週末讀書會\n\n明天 3 點先去書店\n買書 250 元';
  const file = {name:'讀書清單.txt', mimeType:'text/plain',buffer:Buffer.from('第一本書')};
  const attach = async () => {
    const [picker] = await Promise.all([p.waitForEvent('filechooser'),cap.locator('[aria-label="檔案"]').first().click()]);
    await picker.setFiles(file);
    await cap.locator('.sh-cap-fs').filter({hasText:file.name}).waitFor();
  };
  await action('寫筆記').click();
  await text.fill(idea);
  await attach();
  assert.deepEqual(await snapshot(),first);
  await close();
  assert.equal(await draft.inputValue(),idea);
  assert.deepEqual(await snapshot(),first);
  await action('寫筆記').click();
  assert.equal(await text.inputValue(),idea);
  assert.equal(await cap.locator('.sh-cap-fs').count(),0);
  await attach();
  await p.evaluate(async()=>{
    const {tools}=await import('./core/registry.mjs');
    const tool=tools.get('create_note'), run=tool.run;
    tool.run = (...args) => { tool.run=run; throw Error('模擬筆記寫入失敗'); };
  });
  await save.click();
  await p.getByText('模擬筆記寫入失敗',{exact:false}).first().waitFor();
  assert.deepEqual(await snapshot(),first);
  assert.equal(await text.inputValue(),idea);
  await save.click();
  await cap.waitFor({state:'detached'});
  const after = await snapshot();
  assert.deepEqual(after.counts,[0,0,0,0]);
  assert.deepEqual(after.files,[[file.name,false]]);
  assert.equal(after.notes.length,1);
  assert.equal(after.notes[0][0],'週末讀書會');
  assert.match(after.notes[0][1],/明天 3 點先去書店[\s\S]*買書 250 元/);
  assert.equal(await draft.inputValue(),'');
  console.log('✓ 未儲存的附件不落地，取消保留原文，筆記寫入失敗會撤回附件，重試只存一次');

  await action('整理清單').click();
  await text.fill('待辦 明天早上九點開會，下午兩點看牙醫，晚上七點跟小美吃飯\n1. 領包裹\n2. 今天18:00 去書店');
  await cap.getByText('已選 5 項').waitFor();
  assert.equal(await cap.locator('.sh-plan-pick input').count(),3);
  await cap.locator('.sh-plan-pick input').first().uncheck();
  await cap.getByText('已選 2 項').waitFor();
  await cap.getByRole('button',{name:'建立 2 項'}).click();
  await p.waitForFunction(()=>document.querySelector('.sh-cap textarea')?.value==='待辦 明天早上九點開會，下午兩點看牙醫，晚上七點跟小美吃飯');
  await cap.getByText('看牙醫',{exact:true}).waitFor();
  await cap.locator('footer button').last().click();
  await cap.waitFor({state:'detached'});
  const times=await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    return store.all('task').map(t=>[t.title,t.dueTime||'']);
  });
  assert.deepEqual(times,[['領包裹',''],['開會','09:00'],['看牙醫','14:00'],['跟小美吃飯','19:00']]);
  assert.deepEqual((await snapshot()).counts,[0,1,4,0]);
  await p.clock.setFixedTime(new Date('2026-12-31T00:45:00+08:00'));
  await action('整理清單').click();
  await text.fill('待辦 明天早上九點開會，下午兩點看牙醫，晚上七點跟小美吃飯\n待辦 明天下午五點寄信');
  await cap.getByText('已選 4 項').waitFor();
  await cap.locator('.sh-plan-pick input').last().uncheck();
  const rows=cap.locator('.sh-plan'), create=cap.locator('footer button').last();
  assert.equal(await create.isDisabled(),true);
  await rows.first().locator('button').filter({hasText:'12/31'}).click();
  assert.equal(await create.isEnabled(),true);
  for (const i of [0,1,2]) assert.match(await rows.nth(i).locator('small').innerText(),/今天/);
  assert.match(await rows.last().locator('small').innerText(),/明天/);
  await create.click();
  await p.waitForFunction(()=>document.querySelector('.sh-cap textarea')?.value==='待辦 明天下午五點寄信');
  await cap.getByText('寄信',{exact:true}).waitFor();
  assert.equal(await create.isDisabled(),true);
  const due=await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    return store.all('task').slice(-3).map(t=>[t.due,t.dueTime]);
  });
  assert.deepEqual(due,[['2026-12-31','09:00'],['2026-12-31','14:00'],['2026-12-31','19:00']]);
  await close();
  assert.equal(await draft.inputValue(),'待辦 明天下午五點寄信');
  await draft.fill('');
  console.log('✓ 凌晨一行多件待辦一起改日期，省略的行繼續留在草稿且不沿用前次答案');
  await action('今天的安排').click();
  await p.locator('.ch-u').filter({hasText:'今天有什麼事'}).waitFor();
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 一行多個時間完整保留，行首編號不作為金額，安排查詢可接回對話');
});
