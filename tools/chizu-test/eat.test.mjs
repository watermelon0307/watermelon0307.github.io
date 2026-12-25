// 吃什麼：清單是自己加的、選的時候避開最近吃過的、條件太嚴會放寬並說出來、記帳是另外按的、工具不會編店家。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const wait = (p, ms = 350) => p.waitForTimeout(ms);
  const run = (p, fn, arg) => p.evaluate(`(async () => { const [D, T, { store }, R] = await Promise.all(['modules/eat/data', 'core/time', 'core/store', 'core/registry'].map((f) => import('/chizu/' + f + '.mjs'))); return (${fn})({ D, T, store, R }, ${JSON.stringify(arg ?? null)}); })()`);
  const start = async (size = 'desktop') => { const p = await open({ size, path: '/chizu/#/eat' }); await p.waitForSelector('.et', { timeout: 30000 }); return p; };

  await test('一開始是空的；從常見的挑，只加勾的', async () => {
    const p = await start(); assert.equal(await run(p, ({ D }) => D.all().length), 0); await p.getByRole('button', { name: '從常見的挑' }).click(); for (const t of ['牛肉麵', '蛋餅']) await p.getByRole('button', { name: t, exact: true }).click(); await p.getByRole('button', { name: '加入 2 個' }).click(); await wait(p);
    assert.deepEqual(await run(p, ({ D }) => D.all().map((d) => [d.title, d.meals]).sort((a, b) => a[1].length - b[1].length)), [['牛肉麵', []], ['蛋餅', ['早餐']]]); await p.close();
  });

  await test('一行加：價格、哪一餐、怎麼吃、標籤都看得懂；重複的不加', async () => {
    const p = await start(), i = p.getByRole('textbox', { name: '加一個想吃的' }); await i.fill('巷口乾麵 60 午餐 外食 #麵、壽司 外送 280元'); await i.press('Enter'); await wait(p); assert.deepEqual(await run(p, ({ D }) => D.all().map((d) => [d.title, d.price, d.meals, d.way, d.tags]).sort((a, b) => a[1] - b[1])), [['巷口乾麵', 60, ['午餐'], 'out', ['麵']], ['壽司', 280, [], 'order', []]]);
    await i.fill('壽司'); await i.press('Enter'); await wait(p); assert.equal(await run(p, ({ D }) => D.all().length), 2); await p.close();
  });

  await test('避開最近吃過的；都吃過了會說；預算不會被放寬', async () => {
    const p = await start(), r = await run(p, ({ D, T, store }) => { D.add(['甲 100', '乙 100', '丙 900', '丁 100 早餐']); const id = (t) => store.all('dish').find((d) => d.title === t).id, names = (f) => { const { list, loose } = D.pool(f); return [list.map((d) => d.title).sort(), loose]; }, out = []; D.eat(id('甲'), { date: T.addDays(T.today(), -1), meal: '午餐' }); out.push(names({ meal: '午餐', max: 200, days: 3 })); D.eat(id('乙'), { date: T.today(), meal: '早餐' }); out.push(names({ meal: '午餐', max: 200, days: 3 })); out.push(names({ meal: '午餐', max: 50, days: 0 })); out.push(names({ meal: '早餐', way: 'out', max: 200, days: 3 })); return out; });
    assert.deepEqual(r, [[['乙'], null], [['乙', '甲'].sort(), 'days'], [[], null], [['丁'], null]]); await p.close();
  });

  await test('幫我選 → 換一個 → 就吃這個：記一次、可以復原、記帳要自己按', async () => {
    const p = await start(); await run(p, ({ D }) => { D.add(['甲 100', '乙 120']); }); await wait(p); await p.getByRole('button', { name: '幫我選' }).click(); await p.getByRole('button', { name: '就吃這個' }).waitFor(); const a = await p.locator('.et-say strong').innerText(); await p.getByRole('button', { name: '換一個' }).click(); await p.getByRole('button', { name: '就吃這個' }).waitFor(); const b = await p.locator('.et-say strong').innerText(); assert.notEqual(a, b);
    await p.getByRole('button', { name: '就吃這個' }).click(); await wait(p); const eaten = () => run(p, ({ D }) => D.all().filter((d) => d.eaten.length).map((d) => d.title)); assert.deepEqual(await eaten(), [b]); assert.equal(await run(p, ({ store }) => store.all('expense').length), 0); await p.getByRole('button', { name: '記一筆帳' }).click(); await p.locator('.cz-sheet').waitFor(); await wait(p); assert.equal(await p.locator('.cz-sheet').getByRole('textbox').evaluateAll((l, t) => l.some((x) => x.value === t), b), true); await p.keyboard.press('Escape'); await wait(p); await p.keyboard.press('Control+z'); await wait(p); assert.deepEqual(await eaten(), []); await p.close();
  });

  await test('先不要選、兩個選一個', async () => {
    const p = await start(); await run(p, ({ D, store }) => { D.add(['甲', '乙', '丙']); store.update(store.all('dish').find((d) => d.title === '丙').id, { off: true }); }); await wait(p); assert.deepEqual(await run(p, ({ D }) => D.pool({}).list.map((d) => d.title).sort()), ['乙', '甲']); await p.locator('.cz-ph').getByRole('button', { name: '更多' }).click(); await p.getByRole('menuitem', { name: '兩個選一個' }).click(); const w = await p.locator('.et-duel b').first().innerText(); await p.locator('.et-duel button').first().click(); assert.equal(await p.locator('.et-win strong').innerText(), w); await p.close();
  });

  await test('工具：空的時候不編、選、記；一句話看得懂', async () => {
    const p = await start(), r = await run(p, async ({ R, D }) => { const go = (n, a) => R.runTool(n, a, { source: 'user' }), tool = (n) => R.tools.get(n), out = [(await go('pick_meal', {})).message]; await go('add_dishes', { items: ['牛肉麵 120'] }); out.push((await go('pick_meal', { meal: '晚餐' })).message); await go('log_meal', { dish: '牛肉麵' }); out.push(D.all()[0].eaten.length, tool('pick_meal').match('晚餐吃什麼'), tool('pick_meal').match('我想知道他吃什麼藥')); return out; });
    assert.match(r[0], /還是空的/); assert.equal(r[1], '晚餐吃牛肉麵'); assert.equal(r[2], 1); assert.equal(r[3].args.meal, '晚餐'); assert.equal(r[4], null); await p.close();
  });

  await test('手機不超出；名字不會被貓蓋住', async () => {
    const p = await start('phone'); await run(p, ({ D }) => { D.add(['一家名字特別特別長的巷口老麵店招牌綜合乾麵 120 午餐 外食', '乙']); }); await wait(p); assert.deepEqual(await overflow(p), []); const [w, t] = [await p.locator('.et-who .cz-art, .et-who .cz-empty-ic').boundingBox(), await p.locator('.et-say').boundingBox()]; assert.ok(w.x + w.width <= t.x + 1, `${w.x + w.width} <= ${t.x}`); await p.close();
  });
});
