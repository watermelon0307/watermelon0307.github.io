#!/usr/bin/env node
/* 快捷面板（聊天室右上角的魔法棒）：PLAYWRIGHT_MODULE=… [VIEW=pad] node tools/quick-test/quick-panel.e2e.mjs */
import assert from 'node:assert/strict';
import { start, sleep } from '../look-test/rig.mjs';
const pad = process.env.VIEW === 'pad', W = pad ? 820 : 390, H = pad ? 1180 : 844;
const r = await start({ width: W, height: H }), { page } = r, ok = (t) => console.log('✓ ' + t);
const until = async (fn, what, n = 50) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(120); } assert.fail(what); };
try {
  await page.addStyleTag({ content: '#wos-island{display:none!important}' });
  const m = await r.chatWith(0); await m.waitForFunction(() => window.YWQuickChat); await sleep(1500);
  const wand = m.locator('.cr-room .cr-look'), tiles = () => m.evaluate(() => [...document.querySelectorAll('.yq-s.in .qp-t')].map((b) => b.dataset.v)), open = () => m.locator('.yq-s.qp.in').count();
  const list = () => m.evaluate(() => { const b = document.getElementById('msglist').getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); });
  const edit = '.yq-s.in [data-s="b"]', shell = () => page.locator(edit).count(), cfg = () => page.evaluate(() => YWQuick.cfg().bar);

  await m.evaluate((id) => { YWQuick.setSig(id, '咖啡廳店員'); WOS.instance().setState({}); }, r.ids[0].id); await sleep(400);
  assert.match(await m.locator('.cr-who-s').textContent(), /· 咖啡廳店員$/, '簽名接在名字下面');
  assert.equal(await m.locator('.yqs, .yqb').count(), 0); assert.equal(await wand.getAttribute('aria-label'), '快捷面板');
  ok('頂端只有一行：沒有另外的簽名列和八顆功能鈕');

  // The room slides from 104% on entry. WebKit may defer the animation's
  // first frame beyond an arbitrary sleep, especially in the tablet layout.
  // Compare two *resting* positions. Still require a visible, on-screen room.
  await m.waitForFunction(() => {
    const room = document.querySelector('.cr-room[data-cr-visibility="visible"]');
    const list = document.getElementById('msglist');
    return room && list && getComputedStyle(room).transform === 'none' &&
      Math.abs(list.getBoundingClientRect().left)<1 && list.clientWidth>0;
  }, null, {timeout:6000});
  const l0 = await list(); await wand.click(); await until(open, '單擊展開');
  // Measure the resting layout. The card alone transitions for 360 ms,
  // and a busy WebKit renderer can also defer the very first frame.
  await m.waitForFunction(() => {
    const el = document.querySelector('.yq-s.qp.in .yq-card');
    return el && getComputedStyle(el).transform === 'none' && getComputedStyle(el).opacity === '1';
  }, null, { timeout: 3000 });
  assert.deepEqual(await tiles(), ['theme', 'memory', 'model', 'note', 'voice', 'world', 'search', 'fav']);
  const b = await m.locator('.yq-s.qp .yq-card').boundingBox(), w = await wand.boundingBox();
  if (pad) { assert.ok(b.y >= w.y + w.height && b.y < w.y + w.height + 40 && b.width < 400 && b.x > W / 2 - 40 && b.x + b.width <= W && b.height < 480, '右上角懸浮 ' + JSON.stringify(b)); } else assert.ok(Math.abs(b.y + b.height - H) < 3 && Math.round(b.width) === W && b.height < H * .6, '底部彈出 ' + JSON.stringify(b));
  assert.equal(await list(), l0, '聊天內容沒有被推動');
  assert.deepEqual(await m.evaluate(() => [...document.querySelectorAll('.yq-s.qp button')].filter((x) => { const q = x.getBoundingClientRect(); return q.width && (q.height < 43.5 || q.width < 43.5); }).map((x) => x.textContent)), [], '按鈕至少 44');
  await page.mouse.click(40, H * .3); await until(async () => !(await open()), '點空白處收合'); ok('單擊展開、位置對、不推擠聊天、點空白處收合');

  await wand.click({ delay: 700 }); await until(shell, '長按開編輯'); await sleep(300); assert.equal(await open(), 0, '長按不會同時跳出面板');
  await page.locator('[data-q="pin"][data-v="search"]').click(); await page.locator('[data-q="hide"][data-v="model"]').click(); await page.locator('[data-q="add"][data-v="look"]').click();
  await page.locator('[data-i="note"] .yq-hd2').focus(); await page.keyboard.press('ArrowUp'); await sleep(250);
  const c = await cfg(); assert.deepEqual(c.pins, ['search']); assert.deepEqual(c.hide, ['model']); assert.ok(c.items.indexOf('note') < c.items.indexOf('model'), '排序'); assert.ok(c.items.includes('look'));
  await page.locator('.yq-s.in [data-q="ok"]').click(); await until(open, '按完成回到面板'); await sleep(300);
  assert.deepEqual(await tiles(), ['search', 'theme', 'memory', 'note', 'voice', 'world', 'fav', 'look']); assert.match(await m.locator('.yq-s.qp').textContent(), /已釘選/); ok('長按編輯：釘選到頂部、隱藏、加入、排序');

  await m.locator('.qp-t[data-v="look"]').click(); await until(() => m.evaluate(() => { const d = document.querySelector('[role="dialog"][aria-label="快速美化"]'); return d && getComputedStyle(d).visibility !== 'hidden'; }), '快速美化'); await m.evaluate(() => WOS.instance().setState({ lkOn: false })); await sleep(300);
  await m.evaluate(() => YWQuickChat.quick()); await until(open, '面板'); await sleep(300); await m.locator('.qp-t[data-v="theme"]').click(); await until(() => m.locator('.yq-strip').count(), '主題長條'); await m.evaluate(() => YWQuick.sheets().forEach((s) => s.close())); await sleep(400);
  await m.evaluate(() => YWQuickChat.quick()); await until(open, '面板'); await sleep(300); await m.locator('.qp-t[data-v="theme"]').click({ delay: 700 }); await until(shell, '長按面板裡的圖示也是編輯'); assert.equal(await m.locator('.yq-strip').count(), 0, '長按不會執行功能');
  await page.locator('.yq-s.in [data-q="def"]').click(); await sleep(200); assert.deepEqual((await cfg()).pins, []); assert.equal((await cfg()).items.length, 8); ok('每一項打得開；恢復預設');
  assert.deepEqual(r.errs, []); console.log('快捷面板（' + W + '×' + H + '）：全部通過');
} catch (e) { await page.screenshot({ path: process.env.SHOT || '/tmp/quick-panel-fail.png' }).catch(() => {}); throw e; } finally { await r.close(); }
