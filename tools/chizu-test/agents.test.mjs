// AI 中心：權限真的擋得住、紀錄能復原、憑證看不到內容、技能匯入匯出、MCP 試用與錯誤說明
import test from 'node:test'; import assert from 'node:assert/strict'; import { withBrowser } from './browser.mjs';

const TOOLS = [{ name: 'search_docs', title: '搜尋文件', description: '找關鍵字', inputSchema: { type: 'object', properties: { keyword: { type: 'string', title: '關鍵字' }, limit: { type: 'integer', title: '幾筆', minimum: 1, maximum: 5, default: 3 } }, required: ['keyword'] }, annotations: { readOnlyHint: true } }];
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/agents/perms' }), go = async (hash, sel) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForSelector(sel, { timeout: 8000 }); }, sent = [];
  // 欄位是一組（標籤＋輸入框），照標籤找到那一組再拿裡面的輸入框
  const box = (d, name) => d.getByRole('group', { name, exact: true }).locator('input, textarea').first();
  await page.route('https://mcp.mock.test/**', async (r) => {
    const q = r.request(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    const b = q.postDataJSON(), ok = (result) => r.fulfill({ status: 200, headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: b.id, result }) });
    if (b.method === 'initialize') return ok({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'docs', version: '1' } }); if (b.id === undefined) return r.fulfill({ status: 202, headers: h, body: '' });
    if (b.method === 'tools/list') return ok({ tools: TOOLS }); if (b.method === 'tools/call') { sent.push(b.params); return ok({ content: [{ type: 'text', text: '找到兩筆' }] }); } return r.fulfill({ status: 404, headers: h, body: '' });
  });
  await page.route('https://nowhere.mock.test/**', (r) => r.abort('failed')); await page.waitForSelector('.ag-mx');
  const ai = (name, args) => page.evaluate(async ([n, a]) => { const { runTool } = await import('/chizu/core/registry.mjs'); let asked = false; return runTool(n, a, { source: 'ai', who: '芝芝', confirm: async () => { asked = true; return true; } }).then((r) => ({ ok: true, asked, ids: r.ids }), (e) => ({ ok: false, asked, why: e.message })); }, [name, args]);
  const kept = (key) => page.evaluate(async (k) => (await import('/chizu/core/settings.mjs')).settings.peek(k), key);

  await test('授權表：選「不允許」之後，芝芝真的做不了', async () => {
    assert.equal((await ai('create_agent', { title: '甲' })).ok, true); await page.getByRole('radio', { name: '建立：不允許' }).click(); const r = await ai('create_agent', { title: '乙' }); assert.equal(r.ok, false); assert.equal(r.asked, false, '不允許就不該再問');
    await page.getByRole('radio', { name: '建立：先問我' }).click(); assert.equal((await ai('create_agent', { title: '丙' })).asked, true);
  });
  await test('授權表：方向鍵可以換，螢幕閱讀器讀得到目前選哪個', async () => {
    const at = page.getByRole('radio', { name: '讀取：直接做' }); await at.focus(); await page.keyboard.press('ArrowRight'); assert.equal(await page.getByRole('radio', { name: '讀取：先問我' }).getAttribute('aria-checked'), 'true'); await page.keyboard.press('ArrowLeft'); assert.equal((await kept('perm.class')).read, 'allow');
  });
  await test('芝芝不能自己改權限：一定要使用者同意', async () => { const r = await page.evaluate(async () => { const { runTool } = await import('/chizu/core/registry.mjs'); return runTool('set_permission', { perm: 'delete', level: 'allow' }, { source: 'ai', who: '芝芝', confirm: async () => false }).then(() => 'ok', (e) => e.message); }); assert.notEqual(r, 'ok'); assert.notEqual((await kept('perm.class')).delete, 'allow'); });
  await test('全部收回：先說會發生什麼，按了才做；自動化會暫停、可以復原', async () => {
    const id = await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.create('flow', { title: '早報', enabled: true, granted: ['tasks.read', 'network.request:api.example.com'], nodes: [], trigger: { type: 'manual' } }).id);
    await page.getByRole('button', { name: '全部收回' }).first().click(); await page.getByText(/1 條自動化暫停/).waitFor(); await page.getByRole('dialog').getByRole('button', { name: '全部收回' }).click(); await page.waitForTimeout(500);
    assert.deepEqual(await kept('perm.class'), {}); const f = await page.evaluate(async (i) => { const { store } = await import('/chizu/core/store.mjs'); return store.peek(i); }, id); assert.equal(f.enabled, false); assert.deepEqual(f.granted, []);
  });
  await test('健康這類私密資料預設不給 AI 看，打開前會再問一次', async () => {
    const see = () => page.evaluate(async () => { const { canShareWithAI, defineKind } = await import('/chizu/core/registry.mjs'); defineKind({ kind: 'testhealth', name: '測試健康', private: true }); return canShareWithAI({ kind: 'testhealth' }); }); assert.equal(await see(), false);
  });
  await test('紀錄：看得到誰做了什麼，按復原真的復原；匯出不會被當成公式', async () => {
    const r = await ai('create_agent', { title: '=cmd()' }); await go('#/agents/log', '.ag-le'); const row = page.locator('.ag-le').first(); assert.match(await row.innerText(), /新增助手/); assert.match(await row.innerText(), /芝芝/);
    const csv = await page.evaluate(async () => { const [{ toCSV }, { toolLog }] = await Promise.all([import('/chizu/modules/agents/log.mjs'), import('/chizu/core/registry.mjs')]); return toCSV([{ ...toolLog.value[0], message: '=1+1' }]); }); assert.match(csv, /"'=1\+1"/);
    await row.getByRole('button', { name: '復原' }).click(); await page.waitForTimeout(150); assert.equal(await page.evaluate(async (i) => { const o = (await import('/chizu/core/store.mjs')).store.peek(i); return !o || !!o.deletedAt; }, r.ids[0]), true);
  });
  await test('憑證：只看得到末四碼，主機寫錯會說，誰在用列得出來', async () => {
    await go('#/agents/keys', '.cz-empty, .ag-keys'); await page.getByRole('button', { name: /^新增/ }).first().click(); const d = page.getByRole('dialog'); await box(d, '名稱').fill('天氣'); await box(d, '內容').fill('super-secret-value-9876'); await d.getByPlaceholder('api.example.com').fill('不是主機'); await d.getByRole('button', { name: '存起來' }).click(); await d.getByText(/不像主機名稱/).waitFor();
    await d.getByPlaceholder('api.example.com').fill('https://api.weather.test/v1'); await d.getByRole('button', { name: '存起來' }).click(); await page.waitForSelector('.ag-key'); const t = await page.locator('.ag-key').innerText(); assert.match(t, /9876/); assert.match(t, /api\.weather\.test/); assert.doesNotMatch(await page.content(), /super-secret/);
    await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.create('flow', { title: '查天氣', nodes: [{ id: 'a', type: 'web.request', params: { headers: { key: '{{secret:天氣}}' } } }] })); await page.locator('.ag-key').getByText('查天氣').waitFor();
  });
  await test('技能：zip 裡有幾份就匯入幾份、附檔跟著來；內建的改過能還原', async () => {
    const r = await page.evaluate(async () => { const { zip } = await import('/chizu/fmt/zip.mjs'), { fromZip, addSkills } = await import('/chizu/modules/agents/skill-io.mjs'), S = await import('/chizu/ai/skills.mjs'); const l = await fromZip(zip({ 'a/SKILL.md': '---\nname: 寫信\ndescription: 要寫信的時候\n---\n# 寫信\n先問對象', 'a/範本.txt': '您好', 'b/SKILL.md': '# 打招呼\n說早安', 'b/evil.exe': 'x' })); const made = addSkills(l, 'zip'), id = S.allSkills().find((s) => s.builtin).id; S.saveSkill(id, { desc: '改過' }); const changed = S.skillOf(id).changed; S.resetSkill(id); return { n: l.length, files: l[0].files, exe: l[1].files, title: made[0].title, desc: made[0].desc, changed, back: S.skillOf(id).changed, bad: await fromZip(zip({ 'x.txt': '1' })).then(() => '', (e) => e.message) }; });
    assert.equal(r.n, 2); assert.deepEqual(r.files, [{ name: '範本.txt', text: '您好' }]); assert.deepEqual(r.exe, []); assert.equal(r.title, '寫信'); assert.equal(r.desc, '要寫信的時候'); assert.ok(r.changed); assert.ok(!r.back); assert.match(r.bad, /沒有 SKILL\.md/);
  });
  await test('MCP：連不上會分辨原因，每一種都有下一步', async () => {
    const r = await page.evaluate(async () => { const { diagnose } = await import('/chizu/modules/agents/mcp.mjs'); return ['HTTP 401', 'HTTP 404', 'HTTP 429', 'HTTP 502', '逾時', '回應不是 JSON-RPC', '無法連線至 MCP，請檢查網路與跨來源存取設定'].map((m) => diagnose(new Error(m), { url: 'https://a.test/mcp' })); });
    assert.equal(new Set(r.map((x) => x.why)).size, 7); assert.ok(r.every((x) => x.steps.length)); assert.equal(r.at(-1).relay, true);
  });
  await test('MCP：停著時可以當場恢復、先看會送什麼再送出、緊急停止之後就送不出去', async () => {
    await go('#/agents/mcp', '.ag-halt'); await page.getByRole('button', { name: '加服務' }).first().click(); await page.getByPlaceholder('https://example.com/mcp').fill('https://nowhere.mock.test/mcp'); await page.getByRole('button', { name: '連上', exact: true }).click();
    // 前面按過「全部收回」，MCP 是停著的：要說清楚，而且可以當場恢復
    await page.getByText('MCP 現在全部停止中').waitFor(); await page.getByRole('button', { name: '恢復並再試一次' }).click(); await page.getByText('對方沒有允許網頁直接連線，或網址打錯了').waitFor();
    await page.getByPlaceholder('https://example.com/mcp').fill('https://mcp.mock.test/mcp'); await page.getByRole('button', { name: '連上', exact: true }).click(); await page.waitForSelector('.ag-tools', { timeout: 9000 }); await page.getByText('搜尋文件').click(); await page.getByRole('button', { name: /^開放「/ }).click(); await page.getByRole('button', { name: '先看會送出什麼' }).click(); await page.getByText('這一格要填').waitFor(); assert.equal(sent.length, 0);
    await page.getByRole('dialog').locator('input').first().fill('特休'); await page.getByRole('button', { name: '先看會送出什麼' }).click(); await page.locator('.ag-send').waitFor(); assert.equal(sent.length, 0, '還沒按送出就不能送'); await page.getByRole('button', { name: '送出', exact: true }).click(); await page.getByText('找到兩筆').waitFor(); assert.deepEqual(sent[0].arguments, { limit: 3, keyword: '特休' });
    await page.keyboard.press('Escape'); await go('#/agents/mcp', '.ag-halt'); await page.getByRole('button', { name: '緊急停止' }).click(); await page.getByText('全部停止了').waitFor(); const e = await page.evaluate(() => { const s = WMCP.servers().find((x) => x.name === 'mcp.mock.test'); return WMCP.run(s.id, 'search_docs', { keyword: 'x' }, { confirmed: true }).then(() => 'ok', (x) => x.message); }); assert.notEqual(e, 'ok'); assert.equal(sent.length, 1); await page.getByRole('button', { name: '恢復' }).click();
  });
  // 這一行曾經被同一行中間的註解吃掉後半：流程默默建好，畫面不動、沒有提示，再按一次又多一條
  await test('小隊「做成自動化」：多一條流程、換到編輯頁、有提示可以復原；執行方式看步驟決定', async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const id = await page.evaluate(async () => { const [{ store }, T] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/ai/team.mjs')]); return store.create('team', { title: '寫稿小隊', mode: 'order', perms: T.DEFAULT_PERMS, limits: T.DEFAULT_LIMITS, roles: ['planner', 'writer'].map((x) => T.makeRole(x)) }).id; });
    const flows = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('flow').map((f) => ({ id: f.id, title: f.title, mode: f.executionMode, set: f.modeSet, steps: f.nodes.map((n) => [n.type, n.params.teamId]) })));
    await go('#/agents/team/' + id, '.ag-team-p'); const before = (await flows()).length;
    await page.getByRole('button', { name: '更多', exact: true }).first().click(); await page.getByRole('menuitem', { name: /做成自動化/ }).click();
    await page.waitForFunction(() => location.hash.startsWith('#/flow/edit/'), null, { timeout: 8000 }); const list = await flows(), made = list.find((f) => f.title === '寫稿小隊');
    assert.equal(list.length, before + 1); assert.ok(made, '流程的名字照小隊'); assert.equal(await page.evaluate(() => location.hash), '#/flow/edit/' + made.id); assert.deepEqual(made.steps, [['ai.team', id]]);
    assert.deepEqual([made.mode, made.set], ['approval', false], '小隊會動到你的東西，所以先給你看；沒有人挑過，之後換步驟會跟著變');
    const tip = page.locator('.cz-toast', { hasText: '做成自動化了' }); await tip.waitFor({ timeout: 5000 }); await tip.getByRole('button', { name: '復原' }).click(); await page.waitForFunction(async (n) => (await import('/chizu/core/store.mjs')).store.all('flow').length === n, before);
  });
  await test('AI 中心每一頁都打得開，手機寬度也不會左右捲', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); for (const [h, sel] of [['', '.ag-men'], ['/persona/teacher', '.ag-hi'], ['/models', '.ag-spec'], ['/skills', '.ag-sk'], ['/perms', '.ag-mx'], ['/log', '.ag-day, .cz-empty'], ['/nodes', '.ag-ex'], ['/keys', '.ag-key']]) { await go('#/agents' + h, sel); await page.waitForTimeout(150); const w = await page.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 391, `${h || '入口'} 寬 ${w}`); }
  });
});
