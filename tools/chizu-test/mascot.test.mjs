// 桌寵：衣櫃、摸摸、換房間、走出來（說話、拖動、慶祝、回去）、用說的。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', R: 'core/registry.mjs', G: 'core/settings.mjs', L: 'ai/rules.mjs', Y: 'modules/mascot/life.mjs' };
await withBrowser(async ({ open }) => {
  const start = async (size = 'desktop', seed, hash = '#/today') => {
    const p = await open({ size, path: '/chizu/#/today', clock: '10:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.locator('html[data-ready]').waitFor({ state:'attached', timeout:30000 });
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    p.hash = () => p.evaluate(() => location.hash); p.go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(500); }; if (seed) p.id = await p.S(seed); await p.go(hash); return p;
  };
  const wait = (p, ms = 400) => p.waitForTimeout(ms), btn = (p, name, o = {}) => p.getByRole('button', { name, ...o });
  await Promise.all([
    T('房間：換衣服可以復原、摸摸會回應、換一間；手機不超出', async () => {
      const p = await start('phone', null, '#/mascot'), look = () => p.S(({ G }) => G.peek('mascot.look') || null); await p.getByRole('radio', { name: '貝雷帽' }).click(); await p.getByRole('radio', { name: '蝴蝶結' }).click(); await wait(p, 200); assert.deepEqual(await look(), { hat: 'beret', neck: 'bow' }); await btn(p, '復原').last().click(); await wait(p); assert.deepEqual(await look(), { hat: 'beret' }); await btn(p, '摸摸芝芝').click(); await wait(p, 200); assert.match(await p.locator('.mt-say').innerText(), /呼嚕/); await btn(p, '換回原本的樣子').click(); await wait(p, 200); assert.equal(await look(), null); await btn(p, '客廳').click(); await wait(p); await p.getByText('臥室').last().click(); await wait(p); assert.equal(await p.S(({ G }) => G.peek('pet.room')), 'rest'); assert.deepEqual(await overflow(p), []); assert.deepEqual(p.errors, []);
    }),
    T('走出來：說的是真的、拖到別處會記得、做完事會慶祝、回去休息', async () => {
      const p = await start('desktop', ({ S, G }) => { G.set('pet.on', true); return S.create('task', { title: '寄包裹', due: null, plannedAt: null, priority: 'high' }).id; }), pet = p.locator('.mt-pet > button'); await p.S(({ S, a }) => { const d = new Date(), t = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); S.update(a, { due: t }); }, p.id); await pet.click(); await wait(p, 200); assert.match(await p.locator('.mt-bub').innerText(), /今天還有 1 件事，先做「寄包裹」/); await btn(p, '去看看').click(); await wait(p); assert.match(await p.hash(), /#\/tasks\//);
      const b = await pet.boundingBox(); await p.mouse.move(b.x + 30, b.y + 30); await p.mouse.down(); await p.mouse.move(b.x - 200, b.y + 30, { steps: 5 }); await p.mouse.move(b.x - 400, b.y + 30, { steps: 5 }); await p.mouse.up(); await wait(p, 200); const x = await p.S(({ G }) => G.peek('pet.x')); assert.ok(x < 0.7, '位置 ' + x); assert.equal(await p.locator('.mt-bub').count(), 0, '拖動不算按一下'); await p.S(({ R, a }) => R.runTool('complete_task', { id: a, task: a }, { source: 'user' }), p.id).catch(() => p.S(({ S, a }) => S.update(a, { status: 'done' }), p.id)); await wait(p, 200); assert.match(await p.locator('.mt-bub').innerText(), /「寄包裹」做完了/); await wait(p, 3700); await pet.click(); await btn(p, '回去休息').click(); await wait(p); assert.equal(await pet.count(), 0); assert.deepEqual(p.errors, []);
    }),
    T('用說的：換裝、出來、回去；一起做過的事照真的算', async () => {
      const p = await start('desktop', ({ S }) => { S.create('task', { title: '甲', status: 'done' }); S.create('session', { type: 'focus', minutes: 40 }); }), say = (t) => p.S(async ({ L, a }) => { const r = (await L.plan(a))[0]; return r && [r.tool.name, r.args]; }, t); assert.deepEqual(await say('幫芝芝戴草帽'), ['dress_mascot', { hat: 'straw' }]); assert.deepEqual(await say('讓芝芝出來'), ['show_mascot', { on: true }]); assert.deepEqual(await say('芝芝回去休息吧'), ['show_mascot', { on: false }]); assert.deepEqual(await p.S(({ Y }) => Y.together().map((x) => x[0])), [1, 1, 40, 0]);
    })
  ]);
});
