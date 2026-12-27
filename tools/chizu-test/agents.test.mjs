// AI 中心：接一個模型（金鑰只進保管處）、分配用途、規則、助手、技能、權限、上限；還沒做好的功能不會露出來。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const MODS = { G: 'core/settings.mjs', K: 'core/secrets.mjs', R: 'core/registry.mjs', P: 'ai/providers.mjs', A: 'ai/personas.mjs', L: 'ai/skills.mjs', S: 'core/store.mjs' };
await withBrowser(async ({ open }) => {
  const start = async (size, tab) => {
    const p = await open({ size, path: '/chizu/#/agents/' + tab }); p.setDefaultTimeout(6000); await p.waitForSelector('.ag'); await p.waitForTimeout(700);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import(location.origin + '/chizu/' + u))).then((l) => (${fn})(Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])), ${JSON.stringify(a ?? null)}))`);
    p.btn = (name, o = {}) => p.getByRole('button', { name, exact: true, ...o }); p.tab = async (h) => { await p.evaluate((x) => { location.hash = '#/agents/' + x; }, h); await p.waitForTimeout(500); }; return p;
  };
  await Promise.all([
    test('接一個模型：讀清單、測試、儲存；金鑰不在設定裡，網址換了要重填', async () => {
      const p = await start('phone', 'keys'), seen = [];
      await p.route('https://ai.example.com/**', (r) => { const q = r.request(); seen.push([q.method(), new URL(q.url()).pathname, q.headers().authorization]); const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h }); return r.fulfill({ status: 200, headers: h, json: q.url().endsWith('/models') ? { data: [{ id: 'big-1', context_length: 128000 }, { id: 'small-1' }] } : { choices: [{ message: { content: '好' }, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 1 } } }); });
      await p.btn('新增').first().click(); await p.getByText('OpenAI 相容服務').click(); await p.getByLabel('服務網址').last().fill('https://ai.example.com/v1'); assert.ok(await p.btn('讀取清單').isDisabled(), '沒有金鑰不能讀');
      await p.getByLabel('金鑰', { exact: true }).last().fill('sk-test-1234567890'); await p.btn('讀取清單').click(); await p.waitForFunction(() => /big-1/.test(document.querySelector('.ag-form').textContent)); await p.btn('測試').click(); await p.getByText(/^連上了/).waitFor();
      await p.btn('儲存').click(); await p.waitForTimeout(500); assert.ok(seen.every((x) => x[0] === 'OPTIONS' || x[2] === 'Bearer sk-test-1234567890')); const v = await p.S(async ({ G, K }) => ({ all: JSON.stringify(G.settings.peek('ai.providers')), main: G.settings.peek('ai.default'), keys: await K.secrets.list() }));
      assert.ok(!v.all.includes('1234567890') && /big-1/.test(v.all)); assert.equal(v.keys.length, 1); assert.deepEqual(v.keys[0].hosts, ['ai.example.com']); assert.ok(v.main, '官方的還不能用，新的就當預設');
      await p.getByText('OpenAI 相容服務').first().click(); await p.getByLabel('服務網址').last().fill('https://evil.example.net/v1'); await p.getByText('換了網址，金鑰要重新輸入').waitFor(); assert.ok(await p.btn('測試').isDisabled()); assert.deepEqual(await overflow(p), []);
      await p.getByRole('button', { name: '移除這個連線' }).click(); await p.btn('移除').click(); await p.waitForTimeout(600); assert.deepEqual(await p.S(async ({ G, K }) => [(await K.secrets.list()).length, G.settings.peek('ai.providers').length, G.settings.peek('ai.default') ?? null]), [0, 1, null]); assert.deepEqual(p.errors, []);
    }),
    test('助手：改內建的、還原、新增自己的、指定能用的功能', async () => {
      const p = await start('desktop', 'helpers'); await p.getByText('芝芝老師').click(); await p.getByLabel('個性', { exact: true }).last().fill('嚴格但公平'); await p.btn('儲存').click(); await p.waitForTimeout(400); assert.equal(await p.S(({ A }) => A.personaRaw('teacher').nature), '嚴格但公平');
      await p.getByText('芝芝老師').click(); await p.btn('還原').click(); await p.waitForTimeout(400); assert.ok(!(await p.S(({ A }) => A.personaRaw('teacher').nature)));
      await p.btn('新增').click(); await p.getByLabel('名字').last().fill('小幫手'); await p.getByRole('tab', { name: '指定' }).first().click(); await p.locator('.ag-chips').getByText('待辦').click(); await p.btn('儲存').click(); await p.waitForTimeout(400);
      const t = await p.S(({ A, R }) => { const x = A.personaList().find((y) => y.title === '小幫手'); return [x.tools, A.allowedTools(x, R.toolList()).some((y) => y.module === 'notes')]; }); assert.deepEqual([t[0].mode, t[0].modules, t[1]], ['pick', ['tasks'], false]); assert.deepEqual(p.errors, []);
    }),
    test('技能：匯入 SKILL.md、關掉、改內建的；權限與上限會真的生效', async () => {
      const p = await start('desktop', 'skills'), [f] = await Promise.all([p.waitForEvent('filechooser'), p.btn('匯入').click()]); await f.setFiles({ name: 'SKILL.md', mimeType: 'text/markdown', buffer: Buffer.from('---\nname: 寫感謝卡\ndescription: 要寫感謝卡時用\n---\n先問送給誰。') });
      await p.getByText('寫感謝卡', { exact: true }).waitFor(); assert.ok(await p.S(({ L }) => !!L.findSkill('寫感謝卡'))); await p.getByRole('switch', { name: '打開「寫感謝卡」' }).click(); await p.waitForTimeout(300); assert.ok(!(await p.S(({ L }) => !!L.findSkill('寫感謝卡'))));
      await p.getByText('週報').first().click(); await p.getByLabel('做法').last().fill('只寫三行。'); await p.btn('儲存').click(); await p.waitForTimeout(400); assert.equal(await p.S(({ L }) => L.skillOf('weekly-report').body), '只寫三行。');
      await p.tab('perms'); await p.getByRole('tablist', { name: '刪除' }).getByRole('tab', { name: '不行' }).click(); await p.waitForTimeout(200); assert.equal(await p.S(({ R }) => R.permFor(R.toolList().find((t) => t.perm === 'delete'), { source: 'ai' })), 'deny');
      await p.tab('usage'); await p.getByLabel('每日次數上限').fill('5'); await p.waitForTimeout(200); assert.equal(await p.S(({ G }) => G.settings.peek('ai.limits').day.calls), 5); assert.deepEqual(p.errors, []);
    }),
    test('還沒做好的功能不會出現在清單、搜尋與助手的說明裡', async () => {
      const p = await start('phone', 'connect'); await p.getByText('還沒有連接服務').waitFor(); const r = await p.S(({ R }) => { const off = [...R.modules.values()].filter((m) => m.hidden); return [off.length, off.filter((m) => R.isOn(m.id) || R.moduleList().includes(m)).length, off.filter((m) => m.tools || m.commands || m.widgets).length]; }); assert.deepEqual(r.slice(1), [0, 0]);
      await p.evaluate(() => { location.hash = '#/apps'; }); await p.waitForSelector('[data-app=ledger]'); const off = await p.S(({ R }) => [...R.modules.values()].filter((m) => m.hidden).map((m) => m.name)); for (const n of off) assert.equal(await p.getByText(n, { exact: true }).count(), 0, n); assert.ok(await p.locator('[data-app=ledger]').getByText('起司錢包', { exact: true }).count(), '做好的都在'); assert.deepEqual(p.errors, []);
    })
  ]);
});
