// 從對話裡比對筆記時只使用畫面上的項目。這次同意不應跨越角色或權限變更。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const seedNotes = page => page.evaluate(async () => {
  const {makeNote} = await import('/chizu/modules/notes/data.mjs');
  const {store}=await import('/chizu/core/store.mjs');
  const {newBlock}=await import('/chizu/fmt/blocks.mjs');
  const folder=store.create("folder",{title:"週末練習"}).id;
  const note=(title, text, tags=[],rest={})=>makeNote({title,tags,folderId:folder,blocks:[newBlock("paragraph",{content:text})],...rest}).id;
  const a=note("陶藝課的釉色","上週試了三片色票，淺綠在白泥上特別好看。",["陶藝","釉色"]);
  const b=note("週末的陶藝練習","燒好後比較淺綠釉色，記得帶色票。",["陶藝","釉色"]);
  const c=note("花園裡的薄荷","窗台的第一支薄荷已經長出新的葉子。",["薄荷","扦插"]);
  const d=note("薄荷的扦插日記","剪下靠近葉節的一段，先用水培觀察。",["薄荷","扦插"]);
  const secret=note("不可顯示的金色私信","無法公開的內容",["薄荷","扦插","陶藝"],{secret:true});
  const lock=note("不可顯示的唯讀","陶藝課的釉色，收納。",["陶藝","釉色"],{locked:true});
  const archived=note("不可顯示的封存","薄荷的扦插日記",["薄荷","扦插"],{archived:true});
  return {a,b,c,d,secret,lock,archived,folder};
});

await withBrowser(async ({open}) => {
  const page = await open({size:'phone',path:'/chizu/#/chat'});
  page.setDefaultTimeout(40000);
  await page.locator('html[data-ready]').waitFor({state:'attached'});
  const ids = await seedNotes(page);
  await page.evaluate(async () => {
    const {makeNote} = await import('/chizu/modules/notes/data.mjs');
    for (const title of ['月末檢查表','散步路線','想看的書']) makeNote({title});
  });
  const permission = v => page.evaluate(async v => (await import('/chizu/core/settings.mjs')).settings.set('perm.tool',{list_notes:v}),v);
  const ask = async () => {
    await page.locator('.ch-in textarea').fill('最近有哪些筆記？');
    await page.locator('.ch-in [aria-label="送出"]').click();
  };
  const confirm = page.locator('.ch-step.is-ask').getByRole('button',{name:'讀取',exact:true});
  const list = page.locator('.ch-local-results').last();
  const hidden = list.getByText('已隱藏目前不能讀取的項目。',{exact:true});
  const box = page.locator('.nt-related');
  const close = () => page.locator('.cz-sheet').getByRole('button',{name:'關閉',exact:true}).last().click();
  const links = () => page.evaluate(async ids => {
    const {store} = await import('/chizu/core/store.mjs');
    return ids.map(id => store.linksOf(id).length);
  },[ids.a,ids.b,ids.c,ids.d]);
  await permission('ask');
  await ask();
  await confirm.waitFor();
  assert.equal(await page.locator('.ch-local-results').count(),0);
  assert.doesNotMatch(await page.locator('.ch-b').innerText(),/薄荷|陶藝|不可顯示/);
  await confirm.click();
  await list.getByText('7 篇筆記',{exact:true}).waitFor();
  assert.equal(await list.locator('[data-oid]').count(),5);
  assert.doesNotMatch(await list.innerText(),/不可顯示/);
  const first = await list.locator('[data-oid]').evaluateAll(rows=>rows.map(r=>r.getAttribute('data-oid')));
  await list.getByRole('button',{name:'比對前 5 篇'}).click();
  await box.getByText(/本機比對 5 篇/).waitFor();
  await box.getByText(/找到|還沒找到/).first().waitFor();
  for (const id of [ids.a,ids.b,ids.c,ids.d].filter(id=>!first.includes(id))) {
    const title=await page.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.peek(id).title,id);
    assert.equal(await box.getByText(title,{exact:true}).count(),0);
  }
  await close();
  await list.getByRole('button',{name:'再看 2 篇'}).click();
  assert.equal(await list.locator('[data-oid]').count(),7);
  console.log('✓ 每次詢問先取得同意，收起時只比對前五篇');
  await list.getByRole('button',{name:'找共同點'}).click();
  await box.getByText(/本機比對 7 篇/).waitFor();
  await box.locator('li').first().waitFor();
  assert.equal(await box.locator('li').count(),2);
  assert.deepEqual(await overflow(page),[]);
  await box.locator('[role="checkbox"]').first().click();
  await permission('deny');
  await box.waitFor({state:'hidden'});
  await page.getByText('筆記已變動。請回到清單重新比對。').waitFor();
  await hidden.waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/不可顯示|薄荷|陶藝/);
  assert.deepEqual(await links(),[0,0,0,0]);
  await close();
  await permission('ask');
  await hidden.waitFor();
  await ask();
  await confirm.click();
  await list.getByText('7 篇筆記',{exact:true}).waitFor();
  console.log('✓ 比對途中撤回授權時，關閉結果且沒有寫入，恢復詢問後重新確認');
  await page.evaluate(async () => (await import('/chizu/core/store.mjs')).flush());
  await page.reload();
  await page.locator('html[data-ready]').waitFor({state:'attached'});
  await hidden.waitFor();
  await permission('allow');
  await list.getByRole('button',{name:'再看 2 篇'}).click();
  await list.getByRole('button',{name:'找共同點'}).click();
  await box.locator('[role="checkbox"]').first().click();
  await box.getByRole('button',{name:/建立關聯/}).click();
  await box.waitFor({state:'hidden'});
  assert.deepEqual((await links()).sort(),[0,0,1,1]);
  console.log('✓ 重新載入不沿用上次同意，明確選取一組後只連起兩篇');
  await page.context().close();
});
