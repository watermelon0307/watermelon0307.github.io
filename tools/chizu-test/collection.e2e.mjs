import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p = await open({ size: 'phone', path: '/chizu/#/collection' });
  p.setDefaultTimeout(60000);
  const el = s => p.locator(s);
  const button = name => p.getByRole('button', { name, exact: true });
  const current = () => p.evaluate(async () => (await import('/chizu/modules/collection/data.mjs')).works()[0]);
  await el('.cl-page .cz-empty').waitFor();
  assert.equal(await p.evaluate(async () => {
    const { saveWork, works } = await import('/chizu/modules/collection/data.mjs');
    const { store } = await import('/chizu/core/store.mjs');
    saveWork(null, { title: '第一部' });
    const step = store.lastTx;
    const second = saveWork(null, { title: '第二部' });
    store.undoStep(step);
    const ok = works().length === 1 && works()[0].id === second.id;
    store.undo();
    return ok && !works().length;
  }), true);
  await button('新增作品').tap();
  await el('.cl-edit input').first().fill('島嶼手記');
  await el('.cl-edit input[type=number]').nth(1).fill('32');
  await el('.cl-edit input[type=number]').first().fill('31');
  await el('.cl-edit [aria-label="4 星"]').tap();
  await el('.cl-edit textarea').fill('山上的黃昏');
  await el('.cl-edit input').last().fill('旅行, 旅行、散文');
  const picked = p.waitForEvent('filechooser');
  await button('選擇封面').tap();
  await (await picked).setFiles('chizu/icons/icon-192.png');
  await el('.cl-edit img').waitFor();
  await button('儲存').tap();
  await el('.cl-work img').waitFor();
  const first = await current();
  assert.deepEqual(first.tags, ['旅行','散文']);
  assert.equal(first.props.status, 'active');
  assert.equal(first.props.rating, 4);
  await el('.cl-work footer .cz-btn').tap();
  assert.equal((await current()).props.status, 'done');
  await el('.cl-open').tap();
  await el('.cl-edit input').first().fill('島嶼手記第二版');
  await el('.cl-edit input').first().press('Enter');
  await p.getByText('島嶼手記第二版', { exact: true }).waitFor();
  await p.evaluate(() => import('/chizu/core/store.mjs').then(s => s.flush()));
  await p.reload();
  await el('.cl-work img').waitFor();
  assert.equal((await current()).title, '島嶼手記第二版');
  await el('.cl-bar input').fill('黃昏 旅行');
  await el('.cl-work').waitFor();
  await el('.cl-bar input').fill('不存在');
  await button('清除篩選').tap();
  await el('.cl-open').tap();
  await el('.cl-edit footer button').first().tap();
  await el('.cz-ask .is-danger').tap();
  await el('.cl-page .cz-empty').waitFor();
  await el('.cz-toasts button').last().tap();
  await el('.cl-work').waitFor();
  assert.equal((await current()).id, first.id);
  console.log('✓ 手機新增、封面、評分、進度、鍵盤修改、重載、搜尋、刪除與復原');
  const result = await p.evaluate(async () => {
    const [d, { store: s }, r, { plan }, { search }] = await Promise.all([
      'modules/collection/data', 'core/store', 'core/registry', 'ai/rules', 'core/search'
    ].map(name => import('/chizu/' + name + '.mjs')));
    const [add] = await plan('收藏動畫《飛行日記》');
    const [find] = await plan('搜尋收藏館 飛行');
    const ctx = { source: 'ai', local: true, confirm: async () => true };
    const made = await r.runTool(add.tool.name, add.args, ctx);
    const id = made.ids[0], hits = await r.runTool(find.tool.name, find.args, ctx);
    let diff, denied = false;
    try { await r.runTool('list_works', {}, { source: 'ai', consent: async () => false }); }
    catch (e) { denied = e instanceof r.Denied; }
    await r.runTool('update_work', { id, progress: 3, total: 12 }, { ...ctx, confirm: async o => { diff = o.preview; return true; } });
    const changed = s.get(id), route = r.routeOf(changed);
    const [progress] = await plan('《飛行日記》看到第 4 集');
    const widget = await r.widgets.get('collection.current').load();
    const { h, render } = await import('/chizu/core/lib.mjs');
    const host = document.createElement('div');
    render(h(widget, { size: 's' }), host);
    const widgetOK = widget.line().to === route && host.textContent.includes('3/12');
    render(null, host);
    const indexed = (await search('飛行日記')).some(o => o.id === id);
    s.update(id, { locked: true });
    const hidden = !(await r.runTool('list_works', {}, ctx)).data.some(o => o.id === id);
    s.update(id, { locked: false });
    const removed = await r.runTool('remove_work', { id }, ctx);
    const deleted = !!s.get(id).deletedAt;
    s.undoStep(removed.undoId);
    return { id, widgetOK, progress: progress.args, denied, hidden, indexed, diff, route, hit: hits.data[0]?.id, deleted,
      restored: d.findWork(id).props.progress, count: s.all('collection').filter(c => c.system === 'collection').length };
  });
  assert.equal(result.hit, result.id);
  assert.equal(result.count, 1);
  assert.equal(result.widgetOK, true);
  assert.deepEqual(result.progress, { id: result.id, progress: 4 });
  assert.equal(result.route, '#/collection/' + result.id);
  assert.ok(result.hidden && result.denied && result.indexed && result.deleted, JSON.stringify(result));
  assert.equal(result.restored, 3);
  assert.ok(result.diff.some(x => x.after === '3'));
  console.log('✓ 助手離線規則、四個工具、預覽、隱私、搜尋索引與復原');
  await p.evaluate(route => { location.hash = route; }, result.route);
  await el('.cl-edit').waitFor();
  assert.equal(await el('.cl-edit input').first().inputValue(), '飛行日記');
  await button('取消').tap();
  await p.evaluate(async () => {
    const d = await import('/chizu/modules/collection/data.mjs');
    const { store } = await import('/chizu/core/store.mjs');
    store.tx('測試', () => {
      for (let i = 0; i < 110; i++) d.saveWork(null, { title: '長標題'.repeat(100) + i, review: 'x'.repeat(400) });
    });
  });
  await button('清單檢視').tap();
  await el('.cl-grid.is-list').waitFor();
  await el('.cl-bar input').fill('長標題109');
  await p.waitForFunction(() => document.querySelectorAll('.cl-work').length === 1);
  assert.deepEqual(await overflow(p), []);
  assert.deepEqual(p.errors, []);
  console.log('✓ 深層連結、112 筆資料、長標題與清單檢視');
});
