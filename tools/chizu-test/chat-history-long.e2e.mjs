import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p = await open({ path: '/chizu/#/chat', reduced: true, size: 'small' });
  p.setDefaultTimeout(30000);
  const btn = name => p.getByRole('button', { name, exact:true }).first();
  const feed = p.locator('.ch-b'), input = p.locator('.ch-in textarea');
  const present = num => feed.locator('[data-msg="m' + num + '"]');
  const history = p.locator('.ch-history'), query = history.locator('input');
  const geometry = num => present(num).evaluate(node => {
    const frame = node.closest('.ch-b').getBoundingClientRect(), row = node.getBoundingClientRect();
    return { top:row.top-frame.top, bottom:frame.bottom-row.bottom, height:frame.height };
  });
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await p.evaluate(async () => {
    const { store } = await import('./core/store.mjs');
    const { openChat } = await import('./modules/chat/session.mjs');
    const messages = Array.from({length:1000}, (_,i) => {
      const text = '回顧第 ' + i + ' 則 ' + (i === 371 ? '燈塔和海星 <標記>' : i === 0 ? '最初的紙船' : '海岸散步。'.repeat(i%8+1));
      const extra = i%2 ? {role:'ai', state:'ok', who:'chizu', saved:i===371,
        parts:[{id:'p'+i,t:'text',text}]} : {role:'user',text};
      return {id:'m'+i,at:new Date().toISOString(),...extra};
    });
    const c = store.create('chat', {title:'海邊考察', messages});
    store.create('chat', {title:'鎖住的內容',locked:true,messages});
    store.create('chat', {title:'不公開的內容',secret:true,messages});
    openChat(c.id);
  });
  await present(999).waitFor();
  assert.ok(await feed.locator('[data-msg]').count() <= 60);
  assert.ok((await geometry(999)).bottom >= -1);
  const draft = '未送出的潮汐表\n明天再做ＡＩ筆記';
  await input.fill(draft);
  await btn('之前的對話').click();
  await query.fill('潮汐表');
  assert.equal(await history.locator('.ch-record').count(), 0);
  await history.getByRole('button', {name:'草稿', exact:true}).click();
  await history.locator('.ch-record').filter({hasText:'未送出的潮汐表'}).waitFor();
  await query.fill('ai笔记');
  await history.locator('mark').filter({hasText:'ＡＩ筆記'}).waitFor();
  await history.getByRole('button', {name:'草稿', exact:true}).click();
  await query.fill('海岸');
  await history.locator('.ch-record').first().waitFor();
  assert.equal(await history.locator('.ch-record').count(), 60);
  await history.locator('.ch-record').last().scrollIntoViewIfNeeded();
  await history.locator('.ch-record').nth(60).waitFor();
  await query.fill('灯塔');
  await history.locator('mark').filter({hasText:'燈塔'}).first().waitFor();
  assert.equal(await history.locator('.ch-record').count(),1);
  assert.equal(await history.locator('.ch-excerpt 標記').count(),0);
  await btn('收藏的回答').click();
  await history.locator('.ch-record button').first().click();
  await present(371).waitFor();
  await history.waitFor({state:'detached'});
  const hit = await geometry(371);
  assert.ok(hit.top > 0 && hit.bottom > 0,JSON.stringify(hit));
  assert.equal(await input.inputValue(),draft);
  console.log('✓ 搜尋只逐頁列出可讀紀錄，草稿另查，收藏跳回上千則中的原始回覆');

  // 往前、往後讀，不讓瀏覽器預設的捲動錨點和手動補償各移動一次。
  for (const earlier of [true,true,true,false,false,false]) {
    const action = btn(earlier ? '較早的訊息' : '較新的訊息');
    await action.scrollIntoViewIfNeeded();
    const rows = feed.locator('[data-msg]');
    const edge = earlier ? rows.first() : rows.last();
    const id = Number((await edge.getAttribute('data-msg')).slice(1));
    const before = await geometry(id);
    await action.click();
    await present(id + (earlier ? -1 : 1)).waitFor();
    const after = await geometry(id);
    assert.ok(Math.abs(before.top-after.top)<3, JSON.stringify({id, before, after}));
    assert.ok(await rows.count() <= 180);
  }
  await btn('回到最新').click();
  await present(999).waitFor();
  assert.ok((await geometry(999)).bottom >= -1);
  await btn('之前的對話').click();
  await query.fill('最初的紙船');
  await history.locator('.ch-record button').first().click();
  await present(0).waitFor();
  await history.waitFor({state:'detached'});
  assert.equal(await input.inputValue(),draft);
  await btn('送出').click();
  await feed.locator('.ch-u').filter({hasText:'未送出的潮汐表'}).waitFor();
  assert.equal(await p.evaluate(async () => (await import('./modules/chat/session.mjs')).session().messages.peek().length),1002);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 前後翻閱保持目前位置，回到最新及送出時都能接回對話尾端，完整訊息保留');
});
