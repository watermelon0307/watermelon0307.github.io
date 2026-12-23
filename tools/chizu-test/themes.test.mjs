// 主題與外觀切換：每一套主題的字都要看得清楚；換主題、日夜分開、自己做一套、匯入匯出、用說的換。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/themes' }); await page.waitForSelector('.thm .cz-themes', { timeout: 30000 });
  const run = (fn, arg) => page.evaluate(fn, arg), M = { theme: '/chizu/core/theme.mjs', check: '/chizu/modules/themes/check.mjs', color: '/chizu/core/color.mjs', tools: '/chizu/modules/themes/tools.mjs', words: '/chizu/modules/themes/words.mjs', reg: '/chizu/core/registry.mjs', set: '/chizu/core/settings.mjs', store: '/chizu/core/store.mjs' };
  const now = () => run(() => ({ theme: document.documentElement.dataset.theme, mode: document.documentElement.dataset.mode, bg: getComputedStyle(document.body).backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() }));

  await test('十二套主題 × 日夜：內文、小字、按鈕、色調、分類、狀態的對比都夠', async () => {
    const bad = await run(async (m) => { const { BUILTIN } = await import(m.theme), { measure, PAIRS, MORE } = await import(m.check), out = []; for (const t of BUILTIN) for (const mode of ['light', 'dark']) for (const r of measure(t, mode, [...PAIRS, ...MORE])) if (!r.ok) out.push(`${t.name}／${mode === 'dark' ? '夜' : '日'}／${r.name}：${r.ratio}（要 ${r.need}，底 ${r.bg}）`); return { n: BUILTIN.length, out }; }, M);
    assert.equal(bad.n, 12); assert.deepEqual(bad.out, []);
  });

  await test('隨便挑一個顏色，做出來的主題也都看得清楚', async () => {
    const bad = await run(async (m) => { const { themeFrom, fromLch, contrast } = await import(m.color), { mend, score } = await import(m.check), out = []; const list = ['#000000', '#ffffff', '#808080', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#123456']; for (let h = 0; h < 360; h += 30) list.push(fromLch([0.75, 0.12, h]), fromLch([0.45, 0.14, h])); for (const c of list) { const t = mend({ id: 'draft', name: c, k: themeFrom(c) }); for (const r of score(t)) if (!r.ok) out.push(`${c}／${r.mode}／${r.name}：${r.ratio}`); } void contrast; return { n: list.length, out }; }, M);
    assert.ok(bad.n > 30); assert.deepEqual(bad.out, []);
  });

  await test('故意配得很糟，「幫我調整」之後會變清楚', async () => {
    const r = await run(async (m) => { const { mend, score } = await import(m.check), t = { id: 'draft', name: 'x', k: { paper: '#e8d8d8', cream: '#e0c8c8', main: '#6a4fd0', rind: '#c9b8f5', ink: '#9a8a8a', night: '#5a5060' } }; return { before: score(t).filter((x) => !x.ok).length, after: score(mend(t)).filter((x) => !x.ok).map((x) => `${x.mode} ${x.name} ${x.ratio}`), hue: mend(t).k.main }; }, M);
    assert.ok(r.before > 4, '一開始就沒問題，這個測試沒有意義'); assert.deepEqual(r.after, []);
  });

  await test('換過的主題記得最近八套，首頁的外觀小工具先列出來', async () => {
    const r = await run(async (m) => { const { pickTheme, BUILTIN } = await import(m.theme), { settings } = await import(m.set); for (const id of ['taro', 'sea', 'taro']) await pickTheme(id); const a = settings.peek('theme.recent').slice(0, 2); for (const t of BUILTIN) await pickTheme(t.id); const n = settings.peek('theme.recent').length; await pickTheme('origin'); return { a, n, has: BUILTIN.some((t) => t.id === 'taro') && BUILTIN.some((t) => t.id === 'sea') }; }, M);
    assert.ok(r.has); assert.deepEqual(r.a, ['taro', 'sea']); assert.equal(r.n, 8);
  });

  await test('點一下主題，整個介面馬上換，重新整理還在', async () => {
    const a = await now(); await page.locator('.thm .cz-themes button', { hasText: '抹茶' }).first().click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'matcha'); const b = await now(); assert.notEqual(a.bg, b.bg);
    await page.waitForTimeout(700); await page.reload(); assert.equal((await now()).theme, 'matcha', '畫面還沒載入完就該是抹茶，不能先閃一下原味'); await page.waitForSelector('.thm .cz-themes'); assert.equal((await now()).theme, 'matcha');
  });

  await test('夜晚用另一套：選夜晚那一格時先變成夜晚的樣子，離開這頁就變回來', async () => {
    await page.locator('.thm-mode .cz-tg').click(); await page.waitForFunction(() => !!document.querySelector('.thm-two')); await page.locator('.thm-two button').nth(1).click(); await page.waitForFunction(() => document.documentElement.dataset.mode === 'dark');
    await page.locator('.thm .cz-themes button', { hasText: '芋泥' }).first().click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'taro');
    await run(() => { location.hash = '#/apps'; }); await page.waitForFunction(() => document.documentElement.dataset.mode === 'light' && document.documentElement.dataset.theme === 'matcha');
    await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForFunction(() => document.documentElement.dataset.theme === 'taro' && document.documentElement.dataset.mode === 'dark'); await page.emulateMedia({ colorScheme: 'light' });
    await run(async (m) => { await (await import(m.theme)).setLook({ night: null }); }, M); await page.waitForFunction(() => document.documentElement.dataset.mode === 'light' && document.documentElement.dataset.theme === 'matcha'); await run(() => { location.hash = '#/themes'; }); await page.waitForSelector('.thm .cz-themes');
  });

  await test('做一套自己的：邊改邊看、取消就變回來、儲存後可以編輯和刪除', async () => {
    const before = await now(); await page.locator('.cz-ph .is-primary').click(); await page.waitForSelector('.thm-make'); await page.locator('.thm-dots > button').nth(5).click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'draft'); assert.notEqual((await now()).bg, before.bg);
    await page.locator('.thm-make footer button', { hasText: '取消' }).click(); await page.waitForFunction(() => document.documentElement.dataset.theme !== 'draft'); assert.deepEqual(await now(), before);
    await page.locator('.cz-toast button', { hasText: '接著編輯' }).click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'draft'); await page.locator('.thm-make .cz-in input[aria-label=主題名稱]').fill('晴天'); await page.locator('.thm-make footer .is-primary').click();
    await page.waitForFunction(() => /^my_/.test(document.documentElement.dataset.theme)); const mine = await now(); await page.waitForTimeout(700); await page.reload(); const boot = await now(); assert.equal(boot.bg, mine.bg, '重新整理時自己的主題不能先閃成別的顏色'); await page.waitForSelector('.thm-own'); assert.equal(await page.locator('.thm-own b').innerText(), '晴天');
    await page.locator('.thm-own .cz-ib').click(); await page.getByText('刪除', { exact: true }).click(); await page.waitForFunction(() => document.documentElement.dataset.theme === 'origin'); await page.locator('.cz-toast button', { hasText: '復原' }).click(); await page.waitForFunction(() => /^my_/.test(document.documentElement.dataset.theme)); assert.equal((await now()).bg, mine.bg);
  });

  await test('用說的換外觀：聽得懂，也不會把別的句子誤認成換外觀', async () => {
    const r = await run(async (m) => { const { matchLook, matchMake } = await import(m.words), say = (s) => { const x = matchLook(s); return x && x.score >= 0.45 ? x.args : null; };
      return { a: ['換成抹茶主題', '幫我換成草莓', '開深色', '關掉深色模式', '切換成白天模式', '外觀跟著系統', '字大一點', '關掉毛玻璃', '介面圓一點', '背景換成星星', '外觀恢復預設', '換成液態玻璃主題', '字體改成明體'].map(say), b: ['買抹茶粉', '明天下午三點去看海', '草莓要換盆', '提醒我關燈', '把報告的字數改成兩千字', '下週換工作', '寫一篇關於星空的筆記', '抹茶蛋糕食譜', '明天換冬天的衣服', '晚上八點讀黑糖論文', '用明體的歷史寫一份報告'].map(say), c: matchMake('幫我做一套雨天咖啡店的主題')?.args, d: matchMake('做一套 #8fb8a8 的主題')?.args, e: matchMake('幫我設計一個早餐計畫') }; }, M);
    assert.deepEqual(r.a.slice(0, 6), [{ theme: '抹茶' }, { theme: '草莓' }, { mode: 'dark' }, { mode: 'light' }, { mode: 'light' }, { mode: 'auto' }]); assert.equal(r.a[6].scale, 1.1); assert.deepEqual(r.a[7], { glass: false }); assert.equal(r.a[8].round, 'soft'); assert.equal(r.a[9].live, 'stars'); assert.deepEqual(r.a[10], { reset: true }); assert.equal(r.a[11].theme, '液態玻璃'); assert.equal(r.a[12].font, 'serif');
    assert.deepEqual(r.b, r.b.map(() => null)); assert.equal(r.c.feel, '雨天咖啡店'); assert.equal(r.d.color, '#8fb8a8'); assert.equal(r.e, null);
  });

  await test('芝芝換的外觀可以復原；名字不存在會說有哪些', async () => {
    const r = await run(async (m) => { const { runTool } = await import(m.reg), { settings } = await import(m.set), { store } = await import(m.store), { setLook } = await import(m.theme); await setLook({ id: 'sea', mode: 'light' }); const x = await runTool('change_look', { theme: '草莓起司', mode: 'dark', scale: 1.1 }, { source: 'user' }), mid = [settings.peek('theme.id'), settings.peek('theme.mode'), settings.peek('theme.scale')], label = store.undoStep(x.undoId), back = [settings.peek('theme.id'), settings.peek('theme.mode'), settings.peek('theme.scale')]; let err = ''; try { await runTool('change_look', { theme: '鳳梨' }, { source: 'user' }); } catch (e) { err = e.message; } return { msg: x.message, hasUndo: 'undo' in x, mid, label, back, twice: store.undoStep(x.undoId), err }; }, M);
    assert.deepEqual(r.mid, ['berry', 'dark', 1.1]); assert.deepEqual(r.back, ['sea', 'light', undefined].map((v) => v ?? null).map((v, i) => (i === 2 ? r.back[2] : v))); assert.ok(r.back[2] === undefined || r.back[2] === null || r.back[2] === 1); assert.match(r.msg, /草莓.*夜晚.*110%/); assert.equal(r.hasUndo, false); assert.ok(r.label); assert.equal(r.twice, null); assert.match(r.err, /沒有「鳳梨」.*抹茶/);
  });

  await test('沒有模型時，用一句話也做得出主題', async () => {
    const r = await run(async (m) => { const { runTool } = await import(m.reg), x = await runTool('make_theme', { feel: '雨天的咖啡店' }, { source: 'user' }), y = await runTool('make_theme', { color: '#8fb8a8', name: '青苔' }, { source: 'user' }); let err = ''; try { await runTool('make_theme', { feel: '嗯' }, { source: 'user' }); } catch (e) { err = e.message; } return { x: x.data, xm: x.message, y: y.data, err }; }, M);
    assert.equal(r.x.name, '雨天的咖啡店'); assert.match(r.xm, /沒有連上模型/); assert.equal(r.y.name, '青苔'); assert.match(r.err, /一個顏色或一種感覺/); assert.equal((await now()).theme, r.y.id);
  });

  await test('匯出再匯入是同一套；別人的 CSS 要自己打開，連外的部分會移除', async () => {
    const r = await run(async (m) => { const T = await import(m.tools), { settings } = await import(m.set), { setLook, themeOf, themeNow } = await import(m.theme); await setLook({ round: 'soft', css: '.a { background: url("https://evil.test/x.png"); }\n@import "https://evil.test/y.css";\n.b { background: url(data:image/png;base64,AA) }' }); const me = themeOf(themeNow.peek()), j = JSON.stringify(T.packLook()), p = T.readPack(j), had = settings.peek('theme.css'); await setLook({ round: 'normal', css: '' }); const id = await T.applyPack(p, { css: false }), noCss = settings.peek('theme.css'); await T.applyPack(p, { css: true }); const css = settings.peek('theme.css'); await setLook({ css: '' });
      let e1 = '', e2 = ''; try { T.readPack('哈囉'); } catch (e) { e1 = e.message; } try { T.readPack('{"a":1}'); } catch (e) { e2 = e.message; } const odd = T.readPack({ chizu: 'look', theme: { name: 'x', k: { paper: 'javascript:alert(1)', main: '#abc' }, vars: { '--x': 'url(https://evil.test)', '--ok': '#fff', 'bad;': '1' } }, look: { round: 'soft', nope: 1, mode: 5 } }); return { same: JSON.stringify(themeOf(id).k) === JSON.stringify(me.k), round: settings.peek('theme.round'), out: T.goesOutside(had), noCss: noCss || '', css, e1, e2, odd: { k: odd.theme.k, vars: odd.theme.vars, look: odd.look } }; }, M);
    assert.ok(r.same); assert.equal(r.round, 'soft'); assert.ok(r.out); assert.equal(r.noCss, ''); assert.doesNotMatch(r.css, /evil/); assert.match(r.css, /data:image/); assert.match(r.e1, /讀不懂/); assert.match(r.e2, /不是芝芝/); assert.match(r.odd.k.paper, /^#[0-9a-f]{6}$/); assert.equal(r.odd.k.main, '#aabbcc'); assert.deepEqual(r.odd.vars, { '--ok': '#fff' }); assert.deepEqual(r.odd.look, { round: 'soft' });
  });

  await test('CSS 少一個括號會說在哪一行；?safe 打開就不套用', async () => {
    const r = await run(async () => { const { checkCSS } = await import('/chizu/modules/themes/code.mjs'); return [checkCSS('.a { color: red; }'), checkCSS('.a {\n color: red;\n.b { }'), checkCSS('.a { }\n}'), checkCSS('/* } */ .a::before { content: "}"; }'), checkCSS('.a { content: "x\n }')]; });
    assert.equal(r[0], null); assert.equal(r[1].line, 1); assert.equal(r[2].line, 2); assert.equal(r[3], null); assert.equal(r[4].line, 1);
    await run(async (m) => { await (await import(m.theme)).setLook({ css: 'body { display: none !important; }' }); }, M); await page.waitForTimeout(700); await page.goto(page.url().replace('/chizu/', '/chizu/?safe')); await page.waitForSelector('.thm'); assert.equal(await run(() => getComputedStyle(document.body).display === 'none'), false); await run(async (m) => { await (await import(m.theme)).setLook({ css: '' }); }, M);
  });

  await test('四個分頁在手機、平板、電腦、日夜都沒有左右捲動，也沒有錯誤', async () => {
    for (const [size, dark] of [['small', false], ['phone', true], ['tablet', false], ['desktop', true]]) {
      const p = await open({ size, dark, path: '/chizu/#/themes' }); await p.waitForSelector('.thm .cz-themes', { timeout: 30000 });
      for (const h of ['', '/ui', '/back', '/code']) { await p.evaluate((x) => { location.hash = '#/themes' + x; }, h); await p.waitForTimeout(350); assert.deepEqual(await overflow(p), [], `${size} ${h}`); const cut = await p.evaluate(() => [...document.querySelectorAll('.thm .cz-pb')].filter((e) => e.scrollWidth > e.clientWidth + 1).length); assert.equal(cut, 0, `${size} ${h} 內容被切掉`); }
      assert.deepEqual(p.errors.filter((e) => !/404|mascot|float\.mjs/.test(e)), []); await p.context().close();
    }
  });
});
