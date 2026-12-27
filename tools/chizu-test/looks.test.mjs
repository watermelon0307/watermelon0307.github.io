// 介面風格與個人化中心：四種風格共用同一套頁面；密度、圓角、文字、高對比、吉祥物馬上生效，重新整理還在，換風格可以復原。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/settings/style' }); await page.waitForSelector('.lk-styles', { timeout: 30000 });
  const run = (fn, arg) => page.evaluate(fn, arg), M = { theme: '/chizu/core/theme.mjs', set: '/chizu/core/settings.mjs', ui: '/chizu/core/ui.mjs' };
  const now = () => run(() => { const d = document.documentElement.dataset, c = getComputedStyle(document.documentElement); return { style: d.style || 'cream', theme: d.theme, mode: d.mode, density: d.density || 'cozy', contrast: d.contrast || '', r: c.getPropertyValue('--r').trim(), row: c.getPropertyValue('--row').trim(), bg: getComputedStyle(document.body).backgroundColor }; });
  const pick = (name) => page.locator('.lk-styles button', { hasText: name }).click();

  await test('四種風格點了就換，底色各不相同；復原會整套換回去', async () => {
    const first = await now(), seen = new Set([first.bg]); assert.equal(first.style, 'cream');
    for (const [name, id] of [['日系極簡', 'zen'], ['生活手帳', 'journal'], ['沉浸工作台', 'desk']]) { await pick(name); await page.waitForFunction((x) => document.documentElement.dataset.style === x, id); await page.waitForTimeout(400); seen.add((await now()).bg); }
    assert.equal(seen.size, 4, '四種風格要看得出不同'); assert.equal((await now()).mode, 'dark', '工作台是深色'); await page.locator('.cz-toast button', { hasText: '復原' }).last().click(); await page.waitForFunction(() => document.documentElement.dataset.style === 'journal');
    await pick('奶油起司'); await page.waitForFunction(() => !document.documentElement.dataset.style || document.documentElement.dataset.style === 'cream'); await page.waitForTimeout(400); assert.deepEqual(await now(), first, '換一圈回來要和一開始一樣');
  });

  await test('換風格不會動到資料與頁面', async () => {
    const r = await run(async (m) => { const { store } = await import('/chizu/core/store.mjs'), T = await import(m.theme), t = store.create('task', { title: '還在' }), n = store.all ? store.all().length : 0; for (const s of T.STYLES) await T.pickStyle(s.id); const same = store.peek(t.id)?.title === '還在' && (!store.all || store.all().length === n); await T.pickStyle('cream'); store.remove(t.id); return same; }, M); assert.equal(r, true); assert.equal(await run(() => location.hash), '#/settings/style');
  });

  await test('密度、圓角、文字大小、高對比：拉了就變，重新整理一打開就是新的', async () => {
    const a = await now(); await page.locator('.lk-form').getByText('緊湊', { exact: true }).click(); await page.waitForFunction(() => document.documentElement.dataset.density === 'compact'); assert.notEqual((await now()).row, a.row);
    const slide = (label, v) => page.locator(`.lk-form input[type=range][aria-label=${label}]`).evaluate((el, x) => { el.value = x; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, String(v));
    await slide('卡片圓角', 4); await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--r').trim() === '4px'); const f0 = await run(() => parseFloat(getComputedStyle(document.documentElement).fontSize)); await slide('文字大小', 18); await page.waitForFunction((x) => parseFloat(getComputedStyle(document.documentElement).fontSize) > x, f0);
    await page.getByRole('switch', { name: '高對比' }).click(); await page.waitForFunction(() => document.documentElement.dataset.contrast === 'more'); const b = await now(); await page.waitForTimeout(700); await page.reload(); const c = await now(); assert.deepEqual([c.density, c.r, c.contrast], [b.density, b.r, b.contrast], '畫面載入前就要是選好的樣子'); await page.waitForSelector('.lk-styles');
    await page.getByRole('button', { name: /恢復預設/ }).click(); await page.waitForFunction(() => !document.documentElement.dataset.density && !document.documentElement.dataset.contrast);
  });

  await test('即時預覽跟著變，而且不會被點到或唸出來', async () => {
    const r = await run(() => { const e = document.querySelector('.lk-pv'); return { inert: e.inert, hidden: e.getAttribute('aria-hidden') }; }); assert.deepEqual(r, { inert: true, hidden: 'true' });
    const col = () => run(() => getComputedStyle(document.querySelector('.lk-pv .cz-btn')).backgroundColor), a = await col(); await page.locator('.lk-dots button', { hasText: '松林' }).click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'pine'); await page.waitForFunction(before => getComputedStyle(document.querySelector('.lk-pv .cz-btn')).backgroundColor !== before, a);
    assert.notEqual(await col(), a); await page.locator('.lk-dots button', { hasText: '奶油起司' }).click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'origin');
  });

  await test('關掉吉祥物：整個介面都沒有貓，換成圖示，空白頁還是說得清楚', async () => {
    await page.getByRole('switch', { name: '顯示芝芝吉祥物' }).click(); await page.waitForTimeout(200);
    try {
      for (const [h, root] of Object.entries({ today: '.td', notes: '.nt', inbox: '.ib', projects: '.pr' })) {
        await run((x) => { location.hash = '#/' + x; }, h);
        await page.waitForSelector(root);
        assert.equal(await page.locator('.sh-main svg.mz').count(), 0, h + ' 還有貓');
        if (h !== 'today') assert.ok(await page.locator(root + ' .cz-empty .cz-empty-ic svg').count(), h + ' 的空白頁要有圖示');
      }
    } finally {
      await run(async (m) => { (await import(m.set)).settings.set('mascot.show', undefined); }, M);
    }
    await run(() => { location.hash = '#/notes'; }); await page.waitForSelector('.nt .cz-empty svg.mz');
  });

  await test('情境：完成、失敗會換上對的那一張；關掉動畫就不動', async () => {
    const r = await run(async (m) => { const { toast } = await import(m.ui); toast('完成「買牛奶」', { scene: 'done', undo: true }); toast('沒有存成功：空間不夠', { tone: 'bad', action: { label: '再試一次', run() {} } }); await new Promise((r) => setTimeout(r, 700)); return [...document.querySelectorAll('.cz-toast')].map((t) => [t.querySelector('.cz-art')?.dataset.s, t.innerText.replace(/\s+/g, ' ').trim()]); }, M); assert.deepEqual(r.slice(-2).map((x) => x[0]), ['done', 'oops']); assert.match(r.at(-1)[1], /空間不夠.*再試一次/);
    const still = await run(async (m) => { const { settings } = await import(m.set); settings.set('pet.scenes', false); await new Promise((r) => setTimeout(r, 100)); const out = [...document.querySelectorAll('svg.mz *')].every((e) => getComputedStyle(e).animationName === 'none'); settings.set('pet.scenes', undefined); return out; }, M); assert.equal(still, true);
  });

  await test('四種風格 × 手機、平板、電腦：首頁、待辦、個人化都沒有左右超出，也沒有錯誤', async () => {
    for (const [size, dark] of [['small', false], ['tablet', true], ['desktop', false]]) {
      const p = await open({ size, dark, path: '/chizu/#/today' }); await p.waitForSelector('.td', { timeout: 30000 });
      for (const s of ['cream', 'zen', 'journal', 'desk']) { await p.evaluate(async ([m, x]) => { await (await import(m)).pickStyle(x); }, [M.theme, s]); for (const [h, root] of Object.entries({ today: '.td', tasks: '.ts', 'settings/style': '.lk-styles' })) { await p.evaluate((x) => { location.hash = '#/' + x; }, h); await p.waitForSelector(root); await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime < 1e4).map((a) => a.finished.catch(() => 0)))); assert.deepEqual(await overflow(p), [], `${size} ${s} ${h}`); } }
      assert.deepEqual(p.errors.filter((e) => !/404/.test(e)), []); await p.context().close();
    }
  });
});
