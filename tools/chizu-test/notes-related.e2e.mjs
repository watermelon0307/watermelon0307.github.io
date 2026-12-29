// 同一份比對可以從所有筆記、目前搜尋結果或勾選範圍開啟。結果只在確認時寫入。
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
  const page = await open({size:'phone',path:'/chizu/#/today'});
  page.setDefaultTimeout(25000);
  await page.locator('html[data-ready]').waitFor({state:'attached'});
  const ids = await seedNotes(page);
  const request = name => page.locator('.nt button[aria-label="更多"]').first().click().then(() =>
    page.locator('.cz-menu').getByText(name, {exact:true}).click());
  const box = page.locator('.nt-related');
  const row = id => page.locator('[data-nid="' + id + '"]').first();
  const counts = () => page.evaluate(async keys => {
    const {store} = await import('/chizu/core/store.mjs');
    return keys.map(k => store.linksOf(k).length);
  }, [ids.a,ids.b,ids.c,ids.d]);
  const flush = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).flush());
  let peer;
  const change = async (id, patch) => {
    await flush();
    if (!peer) {
      peer = await page.context().newPage();
      await peer.goto(page.url().split('#')[0] + '#/notes', {waitUntil:'domcontentloaded'});
      await peer.locator('html[data-ready]').waitFor({state:'attached'});
      await page.bringToFront();
    }
    await peer.waitForFunction(async id => !!(await import('/chizu/core/store.mjs')).store.peek(id), id);
    await peer.evaluate(async ([id, patch]) => {
      const {store, flush} = await import('/chizu/core/store.mjs');
      store.update(id, patch);
      await flush();
    }, [id, patch]);
    await page.waitForFunction(async ([id, patch]) => {
      const note = (await import('/chizu/core/store.mjs')).store.peek(id);
      return Object.keys(patch).every(key => note?.[key] === patch[key]);
    }, [id, patch]);
  };
  const check = async n => {
    await box.locator('li').nth(n-1).waitFor();
    assert.equal(await box.locator('li').count(), n);
    assert.doesNotMatch(await box.innerText(), /不可顯示/);
    assert.equal(await box.getByRole('button',{name:/建立關聯/}).isDisabled(), true);
    assert.deepEqual(await overflow(page), []);
  };
  await page.evaluate(() => {
    const Native = window.Worker;
    window.relatedTrace = [];
    window.Worker = class extends Native {
      constructor(url, opts) {
        super(url, opts);
        this.related = opts?.name === 'chizu-notes';
      }
      postMessage(data, ...args) {
        if (this.related) window.relatedTrace.push(data.nodes.map(n => n.id));
        super.postMessage(data, ...args);
      }
    };
    location.hash = '#/notes';
  });
  await row(ids.a).waitFor();
  await request('找出相關筆記');
  await check(2);
  const inputs = await page.evaluate(() => window.relatedTrace);
  assert.equal(inputs.length, 1);
  assert.deepEqual(inputs[0].sort(), [ids.a,ids.b,ids.c,ids.d].sort());
  await box.getByRole('checkbox').first().click();
  await box.getByRole('checkbox').last().click();
  assert.deepEqual(await counts(), [0,0,0,0]);
  await box.getByRole('button', {name:'建立關聯 · 2 組'}).click();
  await box.waitFor({state:'hidden'});
  assert.deepEqual(await counts(), [1,1,1,1]);
  await page.locator('.cz-toasts').getByRole('button',{name:'復原',exact:true}).last().click();
  assert.deepEqual(await counts(), [0,0,0,0]);
  console.log('✓ 背景只收到四篇符合條件的筆記，核對、寫入、復原都不改動其他筆記');

  await request('選取多篇');
  await row(ids.c).click();
  await row(ids.d).click();
  const bulk = page.locator('.nt-bulk');
  await bulk.getByRole('button',{name:'找出相關筆記'}).click();
  await check(1);
  assert.match(await box.innerText(), /扦插/);
  assert.doesNotMatch(await box.innerText(), /陶藝/);
  assert.deepEqual((await page.evaluate(() => window.relatedTrace.at(-1))).sort(), [ids.c,ids.d].sort());
  await box.getByRole('checkbox').click();
  await change(ids.d, {locked:true});
  await page.getByText('筆記已變動。請回到清單重新比對。').waitFor();
  assert.equal(await box.count(), 0);
  assert.deepEqual(await counts(), [0,0,0,0]);
  await page.locator('.cz-sheet').getByRole('button',{name:'關閉', exact:true}).last().click();
  await bulk.getByText('結束選取').click();
  await change(ids.d, {locked:false});
  console.log('✓ 只比對勾選的筆記，另一分頁設為唯讀時停止顯示舊資料');

  await page.evaluate(() => { window.Worker = undefined; });
  await page.getByPlaceholder('搜尋筆記').fill('薄荷');
  await row(ids.a).waitFor({state:'hidden'});
  await row(ids.c).waitFor();
  await request('找出相關筆記');
  await check(1);
  assert.match(await box.innerText(), /本機比對 2 篇/);
  await box.getByText('花園裡的薄荷',{exact:true}).click();
  await box.waitFor({state:'hidden'});
  await page.waitForFunction(id => location.hash.startsWith('#/notes/' + id), ids.c);
  assert.deepEqual(await counts(), [0,0,0,0]);
  console.log('✓ 不支援背景執行時也能比對搜尋範圍，打開原文不會寫入關聯');

  const ref = await page.evaluate(async () => {
    const { makeNote } = await import('/chizu/modules/notes/data.mjs');
    const { newBlock } = await import('/chizu/fmt/blocks.mjs');
    return makeNote({title:'筆記中的段落', blocks:[newBlock('paragraph',{content:'花園裡的薄荷，記得翻到下一頁。'})]}).id;
  });
  const mention = page.locator('.nt-end').getByText('筆記中的段落', {exact:true}).first();
  await mention.waitFor();
  await change(ref, {secret:true});
  await mention.waitFor({state:'hidden'});
  assert.doesNotMatch(await page.locator('.nt-end').innerText(), /記得翻到下一頁/);
  console.log('✓ 另一分頁上鎖，筆記下方已顯示的舊段落也會隱藏');
  await page.context().close();
});
