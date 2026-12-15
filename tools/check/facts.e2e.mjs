import { respondDialog } from './respond-dialog.mjs';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  // 首次開啟記憶頁的提示稍後才出現。照使用者操作關閉，保留真正的點擊及焦點檢查。
  await page.addLocatorHandler(page.locator('.ywt-hint.on'), async hint => {
    await hint.getByRole('button', { name: '知道了', exact: true }).click();
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()), path = resolve(root, '.' + url.pathname);
    if (url.origin !== 'https://warmth.test' || !path.startsWith(resolve(root) + sep)) return route.abort();
    if (url.pathname === '/index.app.js') {
      const source = await readFile(path, 'utf8');
      return route.fulfill({ contentType: 'text/javascript', body: source + '\nwindow.factProbe = { extract: lmA, prompt: QJ };' });
    }
    try { await route.fulfill({ path }); } catch { await route.abort(); }
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
    if (top !== window) return;
    for (const key of ['warmth.intro.v2', 'warmth.intro.seen', 'warmth.guide.offer.v1', 'warmth.beta.welcome.v1']) localStorage.setItem(key, '1');
    localStorage.setItem('warmth.create.auto', 'off');
    localStorage.setItem('yowen_session', JSON.stringify({ id: 'test', login: 'tester', nick: '測試' }));
    sessionStorage.setItem('warmth.intro.session', '1');
  });
  await page.goto('https://warmth.test/index.html?from=intro');
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS && window.YWCharGone);

  await page.waitForFunction(() => window.YWVecMem?._app() && window.factProbe);
  const result = await page.evaluate(async () => {
    const app = YWVecMem._app();
    async function create(name) {
      const response = await fetch('/api/characters', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, data: { age: 24, persona: '咖啡店店員', background: '在海邊長大', relation: '老同學' } })
      });
      return (await response.json()).character.id;
    }
    const firstId = await create('小澄'), secondId = await create('小海');
    sessionStorage.setItem('warmth.memory.char', firstId);
    const scope = '?characterId=' + encodeURIComponent(firstId);
    const write = value => fetch('/api/facts/location', {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value })
    }).then(r => r.json());
    const first = await write('高雄');
    factProbe.extract(app, { location: '台北', job: '翻譯員' }, firstId);
    factProbe.extract(app, { location: '花蓮', job: '設計師' }, secondId);
    const pending = await (await fetch('/api/facts' + scope)).json();
    const prompt = factProbe.prompt(app);
    await fetch('/api/facts/job' + scope + '&suggestion=1', { method: 'DELETE' });
    const dismissed = await (await fetch('/api/facts' + scope)).json();
    const other = await (await fetch('/api/facts?characterId=' + encodeURIComponent(secondId))).json();
    const shared = await (await fetch('/api/facts')).json();
    return { first, pending, prompt, dismissed, other, shared, firstId, secondId };
  });
  assert.doesNotMatch(JSON.stringify(result.shared), /台北|花蓮|翻譯員|設計師/);
  assert.doesNotMatch(JSON.stringify(result.other), /台北|翻譯員/);
  assert.equal(result.other.find(row => row.slot === 'job').suggestion, '設計師');
  const current = result.pending.find(r => r.slot === 'location');
  assert.equal(current.value, '高雄');
  assert.equal(current.updatedAt, result.first[0].updatedAt);
  assert.equal(current.suggestion, '台北');
  assert.match(result.prompt, /高雄/);
  assert.doesNotMatch(result.prompt, /台北|翻譯員/);
  assert.equal(result.dismissed.length, 1);
  await page.evaluate(() => WarmthOS.nav('Memory.html', {}));
  const frame = page.frameLocator('iframe[src*="Memory.html"]').first();
  await frame.locator('body').waitFor();
  const memory = page.frames().find(f => f.url().includes('/os/Memory.html'));
  await memory.waitForFunction(() => window.MM?.S.ch);
  await memory.evaluate(() => MM.go('control', false));
  const download = page.waitForEvent('download');
  await frame.locator('[data-m="exp-json"]').click();
  const archive = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.equal(archive.character.id, result.firstId);
  assert.doesNotMatch(JSON.stringify(archive), /花蓮|設計師/);
  assert.equal(archive.facts[0].suggestion, '台北');
  await frame.locator('[data-m="fact"][data-v="location"]').click();
  await frame.getByRole('button', { name: '填入建議' }).click();
  assert.match(await page.evaluate(() => factProbe.prompt(YWVecMem._app())), /高雄/);
  assert.equal(await frame.locator('#mf-scope').inputValue(), 'character');
  await frame.locator('[data-m="fact-save"]').click();
  await page.waitForFunction(id => factProbe.prompt(YWVecMem._app(), id)?.includes('台北'), result.firstId);
  const saved = await page.evaluate(async id => (await (await fetch('/api/facts?characterId=' + id)).json())[0], result.firstId);
  assert.equal(saved.scope, 'character');
  const scoped = await page.evaluate(async ({ firstId, secondId }) => {
    const app = YWVecMem._app();
    const other = factProbe.prompt(app, secondId);
    const shared = factProbe.prompt(app);
    const path = '/api/facts/location?characterId=' + firstId;
    const change = async (value, scope) => (await (await fetch(path, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value, scope })
    })).json())[0];
    const revised = await change('新竹', 'character');
    await fetch(path + '&scope=character', { method: 'DELETE' });
    const restored = factProbe.prompt(app, firstId);
    const updated = await change('台中', 'shared');
    return { other, shared, revised, restored, updated, after: factProbe.prompt(app, secondId) };
  }, result);
  assert.match(scoped.other, /高雄/);
  assert.doesNotMatch(scoped.other, /台北/);
  assert.equal(scoped.other, scoped.shared);
  assert.equal(scoped.revised.history[0].value, '台北');
  assert.match(scoped.restored, /高雄/);
  assert.equal(scoped.updated.history[0].value, '高雄');
  assert.doesNotMatch(JSON.stringify(scoped.updated), /新竹|台北/);
  assert.match(scoped.after, /台中/);
  const history = await page.evaluate(async ({ firstId, secondId }) => {
    const path = '/api/facts/location?characterId=' + firstId;
    async function save(value, scope) {
      const response = await fetch(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value, scope }) });
      return (await response.json())[0];
    }
    await save('宜蘭', 'character');
    await save('嘉義', 'character');
    const promoted = await save('台南', 'shared');
    const other = await (await fetch('/api/facts?characterId=' + secondId)).json();
    const shared = await (await fetch('/api/facts')).json();
    const prompt = factProbe.prompt(YWVecMem._app(), firstId);
    const restored = await save(promoted.privateHistory[0].value, 'character');
    return { promoted, other, shared, prompt, restored };
  }, result);
  assert.deepEqual(history.promoted.privateHistory.map(row => row.value), ['嘉義', '宜蘭']);
  assert.doesNotMatch(JSON.stringify([history.other, history.shared, history.prompt]), /嘉義|宜蘭/);
  assert.match(history.prompt, /台南/);
  assert.equal(history.restored.value, '嘉義');
  assert.equal(history.restored.scope, 'character');
  assert.equal(history.restored.privateHistory, undefined);
  assert.equal(saved.suggestion, undefined);
  const permission = frame.locator('[data-m="perm"][data-v="longTerm"]');
  await permission.click();
  await memory.waitForFunction(() => document.querySelector('[data-v="longTerm"]').getAttribute('aria-checked') === 'false');
  const disabled = await page.evaluate(async id => {
    const app = YWVecMem._app();
    const changed = factProbe.extract(app, { job: '花藝師' }, id);
    const response = await fetch('/api/facts/job?characterId=' + id, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ value: '教師', scope: 'character' })
    });
    return { changed, rows: await response.json() };
  }, result.firstId);
  assert.deepEqual(disabled.changed, []);
  assert.equal(disabled.rows.find(row => row.slot === 'job').value, '教師');
  await permission.click();
  await memory.waitForFunction(() => document.querySelector('[data-v="longTerm"]').getAttribute('aria-checked') === 'true');
  assert.deepEqual(await page.evaluate(id => factProbe.extract(YWVecMem._app(), { job: '花藝師' }, id), result.firstId), ['job']);
  const setup = await page.evaluate(async ({ firstId, secondId }) => {
    const db = YWVecMem._app().db;
    for (const id of [firstId, secondId]) {
      const response = await fetch('/api/characters/' + id + '/memories', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'event', content: '散步' })
      });
      if (!response.ok) throw Error('seed');
    }
    db.run("UPDATE memories SET superseded_by = 'missing' WHERE character_id = ?", firstId);
    const direct = db.get("SELECT id FROM conversations WHERE type = 'direct' AND members = ?", JSON.stringify([firstId])).id;
    db.run("INSERT INTO conversations(id,type,members,created_at) VALUES('test-group','group',?,1)", JSON.stringify([firstId, secondId]));
    for (const id of [direct, 'test-group']) db.run("INSERT OR REPLACE INTO settings(key,value) VALUES(?, '[]')", 'mind:ep:' + id);
    window.wipeState = () => [firstId, secondId].map(id => db.all("SELECT id FROM memories WHERE character_id = ?", id).length)
      .concat([direct, 'test-group'].map(id => !!db.get("SELECT key FROM settings WHERE key = ?", 'mind:ep:' + id)));
    const wrong = await fetch('/api/characters/' + firstId + '/memories/wipe', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: '小海' })
    });
    db.raw.exec("CREATE TRIGGER fail_wipe BEFORE DELETE ON settings WHEN OLD.key LIKE 'mind:ep:%' BEGIN SELECT RAISE(ABORT,'test'); END");
    return [wrong.status, wipeState()];
  }, result);
  assert.deepEqual(setup, [400, [1, 1, true, true]]);
  const wipe = frame.locator('[data-m="wipe"]');
  await respondDialog(page, () => wipe.click(), '小澄');
  await frame.getByText('無法確認清空結果，請重新整理後檢查').waitFor({ timeout: 4000 });
  assert.deepEqual(await page.evaluate(() => wipeState()), setup[1]);
  await page.evaluate(() => { YWVecMem._app().db.raw.exec('DROP TRIGGER fail_wipe'); });
  await respondDialog(page, () => wipe.click(), '小澄');
  await frame.getByText('清空了', { exact: true }).waitFor({ timeout: 4000 });
  assert.deepEqual(await page.evaluate(() => wipeState()), [0, 1, false, true]);
  const chain = await page.evaluate(async ({ firstId, secondId }) => {
    const db = YWVecMem._app().db;
    db.tx(() => {
      for (let i = 0; i < 75; i++) db.run("INSERT INTO memories(id,character_id,content,superseded_by,created_at) VALUES(?,?,?,?,1)",
        'ver' + i, firstId, '記憶' + i, 'ver' + ((i + 74) % 75));
      db.run("UPDATE memories SET superseded_by = 'ver0' WHERE character_id = ?", secondId);
    });
    const remove = (id, hard = 1) => fetch('/api/memories/ver0?hard=' + hard + '&characterId=' + id, { method: 'DELETE' });
    const wrong = (await remove(secondId)).status;
    const archive = await (await remove(firstId, 0)).json();
    const archived = !!db.get("SELECT retracted_at FROM memories WHERE id = 'ver0'").retracted_at;
    db.raw.exec("CREATE TRIGGER fail_version BEFORE DELETE ON memories WHEN OLD.id = 'ver40' BEGIN SELECT RAISE(ABORT,'test'); END");
    const failed = (await remove(firstId)).status, before = wipeState();
    db.raw.exec('DROP TRIGGER fail_version');
    const deleted = await (await remove(firstId)).json();
    return { wrong, archive, archived, failed, before, deleted, after: wipeState() };
  }, result);
  assert.deepEqual(chain, {
    wrong: 404, archive: { ok: true, affected: 1, indexed: true }, archived: true, failed: 500,
    before: [75, 1, false, true], deleted: { ok: true, affected: 75, indexed: true }, after: [0, 1, false, true]
  });
  const changes = await page.evaluate(async ({ firstId, secondId }) => {
    const app = YWVecMem._app(), db = app.db;
    for (const [key, owner, state, prior] of [
      ['private', firstId, '', null], ['shared', secondId, '', null],
      ['pending', secondId, '待你同意', null], ['old', secondId, '', 'shared']
    ]) {
      db.run("INSERT INTO memories(id,character_id,content,state,superseded_by,created_at) VALUES(?,?,?,?,?,1)",
        key, owner, '我現在住在台南', state, prior);
    }
    const response = await fetch('/api/facts/location?characterId=' + secondId, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ value: '高雄', scope: 'shared' })
    });
    return { status: response.status, resolved: db.all("SELECT id FROM memories WHERE resolved_at IS NOT NULL"),
      own: factProbe.prompt(app, firstId), shared: factProbe.prompt(app, secondId) };
  }, result);
  assert.equal(changes.status, 200);
  assert.deepEqual(changes.resolved, [{ id: 'shared' }]);
  assert.match(changes.own, /嘉義/);
  assert.match(changes.shared, /高雄/);
  const routing = await page.evaluate(async id => {
    const app = YWVecMem._app(), llm = app.llm;
    const providers = [
      { id: 'lab-a', name: 'A', model: 'one', apiKey: 'dummy', baseUrl: 'https://official.invalid' },
      { id: 'lab-b', name: 'B', model: 'two', apiKey: 'dummy', baseUrl: 'https://other.invalid' }
    ];
    window.YWOfficial = { ...window.YWOfficial, locked: () => true, v1: providers[0].baseUrl };
    llm.configs = () => providers;
    const restricted = await (await fetch('/api/ooc-lab/providers')).json();
    const denied = await fetch('/api/characters/' + id + '/ooc-lab', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmed: true, question: '測試', providerId: 'lab-b' })
    });
    YWOfficial.locked = () => false;
    const original = llm.build;
    llm.build = (p, model) => ({ id: p.id, model: model || p.model });
    const before = llm.defaultId();
    const selected = llm.ywGet0({ characterId: id, labProviderId: 'lab-b' });
    llm.build = original;
    return { restricted, denied: denied.status, selected, unchanged: before === llm.defaultId() };
  }, result.firstId);
  assert.deepEqual(routing, { restricted: { providers: [{ id: 'lab-a', name: 'A', model: 'one' }] },
    denied: 403, selected: { id: 'lab-b', model: 'two' }, unchanged: true });
  await frame.locator('[data-m="lab"]').click();
  await frame.locator('#lab-provider-B').selectOption('lab-b');
  assert.equal(await frame.locator('#lab-provider-A').inputValue(), '');
  assert.equal(await frame.locator('#lab-case option').count(), 8);
  await frame.locator('#lab-case').selectOption('5');
  await frame.locator('#lab-question').fill('我們上次約在哪裡？');
  for (const side of ['A', 'B']) {
    await frame.locator('#lab-version-' + side).fill('模型 ' + side + ' v1');
    await frame.locator('#lab-answer-' + side).fill(side === 'A' ? '書店' : '公園');
  }
  await frame.locator('#lab-verdict-B').selectOption({ label: '偏離' });
  await frame.locator('#lab-export').click();
  await frame.getByText('請補充偏離原因與改善建議').waitFor();
  await frame.locator('#lab-note-B').fill('地點錯誤，應核對原始約定。');
  const reportDownload = page.waitForEvent('download');
  await frame.locator('#lab-export').click();
  const report = JSON.parse(await readFile(await (await reportDownload).path(), 'utf8'));
  assert.equal(report.characterId, result.firstId);
  assert.equal(report.dimension, '記憶準確度');
  assert.equal(report.question, '我們上次約在哪裡？');
  assert.deepEqual(report.responses.map(r => r.answer), ['書店', '公園']);
  assert.equal(report.responses[1].review, '偏離');
  assert.match(report.responses[1].notes, /地點錯誤/);
  assert.equal(report.settingsSnapshot, undefined);
  await frame.locator('#lab-snapshot').check();
  const withSettings = page.waitForEvent('download');
  await frame.locator('#lab-export').click();
  const baseline = JSON.parse(await readFile(await (await withSettings).path(), 'utf8'));
  assert.equal(baseline.settingsSnapshot.persona, '咖啡店店員');
  assert.equal(Object.keys(baseline.settingsSnapshot).length, 9);
  const loadReport = data => frame.locator('#lab-import').setInputFiles({
    name: 'previous.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data))
  });
  await loadReport({ ...baseline, characterId: result.secondId });
  await frame.getByText('只能載入這位角色的報告').waitFor();
  assert.equal(await frame.locator('#lab-answer-A').inputValue(), '書店');
  baseline.responses[1].settingsSnapshot.persona = '<b>舊人設</b>';
  await respondDialog(page, () => loadReport(baseline));
  await frame.getByText('人設（上次 → 目前）', { exact: false }).waitFor();
  assert.match(await frame.locator('#lab-diff').textContent(), /<b>舊人設<\/b> → 咖啡店店員/);
  assert.equal(await frame.locator('#lab-diff b').count(), 0);
  assert.equal(await frame.locator('#lab-answer-A').inputValue(), '公園');
  assert.equal(await frame.locator('#lab-answer-B').inputValue(), '');
  assert.equal(await frame.locator('#lab-question').inputValue(), report.question);
  const beforeLab = await page.evaluate(() => {
    const app = YWVecMem._app();
    window.labState = () => ['messages', 'memories', 'conversations'].map(t => app.db.get('SELECT COUNT(*) AS n FROM ' + t).n);
    window.labCalls = [];
    app.llm.get = options => ({ name: 'offline', model: 'test', stream: async input => {
      labCalls.push({ options, input });
      if (labCalls.length > 1) throw Error('offline');
      return '我不確定，能提醒我嗎？';
    } });
    return labState();
  });
  const preview = frame.locator('#lab-preview'), context = frame.locator('#lab-context');
  await frame.locator('#lab-question').fill('api_key=TestCredential0123456789');
  await preview.click();
  await frame.getByText('含敏感內容，已隱藏整段', { exact: false }).waitFor();
  assert.doesNotMatch(await context.textContent(), /TestCredential/);
  await respondDialog(page, () => frame.locator('#lab-run-A').click());
  await memory.waitForFunction(() => document.querySelector('#lab-context').textContent === '「測試場景」含敏感資料，未送出。請移除後重試。');
  assert.equal(await frame.locator('#lab-answer-A').inputValue(), '公園');
  const blocked = await page.evaluate(async id => {
    const db = YWVecMem._app().db;
    const original = db.get('SELECT data FROM characters WHERE id = ?', id).data;
    const data = JSON.parse(original);
    data.persona = 'api_key=TestCredential0123456789';
    db.run('UPDATE characters SET data = ? WHERE id = ?', JSON.stringify(data), id);
    try {
      return await (await fetch('/api/characters/' + id + '/ooc-lab', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmed: true, question: '測試' })
      })).json();
    } finally {
      db.run('UPDATE characters SET data = ? WHERE id = ?', original, id);
    }
  }, result.firstId);
  assert.match(blocked.blocked, /角色設定/);
  assert.doesNotMatch(JSON.stringify(blocked), /TestCredential/);
  await frame.locator('#lab-question').fill(report.question);
  assert.equal(await context.textContent(), '');
  await preview.click();
  await frame.getByText('目前角色卡 · 提供人設', { exact: false }).waitFor();
  assert.match(await context.textContent(), /"speech"/);
  const listB = frame.locator('#lab-order-B');
  const background = listB.locator('[data-block="background"]');
  await background.dragTo(listB.locator('[data-block="relation"]'));
  assert.equal(await listB.locator('[data-block]').first().getAttribute('data-block'), 'relation');
  await listB.getByRole('button', { name: '上移背景' }).click();
  assert.equal(await listB.locator('[data-block]').first().getAttribute('data-block'), 'background');
  await listB.getByRole('button', { name: '上移關係' }).click();
  assert.equal(await listB.locator('[data-block]').first().getAttribute('data-block'), 'relation');
  await frame.locator('#lab-weight-relation-B').selectOption('high');
  await frame.locator('#lab-weight-background-B').selectOption('low');
  await frame.locator('#lab-weight-speech-B').selectOption('high');
  assert.equal(await frame.locator('#lab-weight-relation-A').inputValue(), 'normal');
  await frame.locator('#lab-speech-B').uncheck();
  assert.equal(await frame.locator('#lab-speech-A').isChecked(), true);
  await frame.locator('#lab-preview-B').click();
  await frame.getByText('B · 本機預覽', { exact: false }).waitFor();
  const previewText = await context.textContent();
  assert.doesNotMatch(previewText, /"speech"/);
  assert.match(previewText, /關係優先呈現、背景僅作參考/);
  assert.doesNotMatch(previewText, /說話方式優先呈現/);
  assert.match(previewText, /老同學.*在海邊長大/);
  assert.equal(previewText.match(/約 [1-9]\d* tokens/g).length, 3);
  assert.ok(previewText.includes(report.question));
  assert.match(previewText, /咖啡店店員/);
  assert.equal(await page.evaluate(() => labCalls.length), 0);
  const runB = frame.locator('#lab-run-B');
  await respondDialog(page, () => runB.click(), false);
  assert.equal(await page.evaluate(() => labCalls.length), 0);
  await respondDialog(page, () => runB.click());
  await memory.waitForFunction(() => document.querySelector('#lab-answer-B').value === '我不確定，能提醒我嗎？');
  assert.match(await frame.locator('#lab-version-B').inputValue(), /offline · test · Lab v1/);
  await respondDialog(page, () => runB.click());
  await frame.getByText('未取得回答，請檢查角色模型、連線與用量').waitFor();
  assert.equal(await frame.locator('#lab-answer-B').inputValue(), '我不確定，能提醒我嗎？');
  const calls = await page.evaluate(() => labCalls);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.labProviderId, 'lab-b');
  assert.equal(calls[0].options.characterId, result.firstId);
  assert.deepEqual(calls[0].input.messages, [{ role: 'user', content: report.question }]);
  assert.match(calls[0].input.system, /咖啡店店員/);
  assert.doesNotMatch(calls[0].input.system, /"speech"/);
  await frame.locator('#lab-speech-B').check();
  for (const line of calls[0].input.system.split('\n')) assert.ok(previewText.includes(line));
  assert.doesNotMatch(calls[0].input.system, /嘉義|教師|台南|小海/);
  assert.deepEqual(await page.evaluate(() => labState()), beforeLab);
  await frame.locator('#lab-question').fill('改過的題目');
  await frame.locator('#lab-export').click();
  await frame.getByText('A、B 的題目已變更', { exact: false }).waitFor();
  await frame.locator('#lab-question').fill(report.question);
  const comparison = page.waitForEvent('download');
  await frame.locator('#lab-export').click();
  const rerun = JSON.parse(await readFile(await (await comparison).path(), 'utf8'));
  assert.deepEqual(rerun.responses[1].weights, { relation: 'high', background: 'low', speech: 'high' });
  assert.deepEqual(rerun.responses[1].order, ['relation', 'background', 'speech']);
  await respondDialog(page, () => loadReport(rerun));
  await memory.waitForFunction(() => document.querySelector('#lab-order-A').firstChild.dataset.block === 'relation');
  assert.equal(await frame.locator('#lab-weight-relation-A').inputValue(), 'high');
  assert.equal(await frame.locator('#lab-speech-A').isChecked(), false);
  await frame.locator('#lab-answer-B').fill('新回答');
  await frame.locator('#lab-version-B').fill('新版');
  assert.deepEqual(rerun.responses[1].omitted, ['speech']);
  assert.deepEqual(rerun.responses.map(r => r.source), ['import', 'model']);
  assert.deepEqual(rerun.responses.map(r => r.settingsSnapshot.persona), ['<b>舊人設</b>', '咖啡店店員']);
  await frame.locator('#lab-snapshot').uncheck();
  const privateDownload = page.waitForEvent('download');
  await frame.locator('#lab-export').click();
  const privateReport = JSON.parse(await readFile(await (await privateDownload).path(), 'utf8'));
  assert.doesNotMatch(JSON.stringify(privateReport), /settingsSnapshot|舊人設|咖啡店店員/);
  await frame.getByText('配置範本庫', { exact: true }).click();
  const selected = name => memory.waitForFunction(n => document.querySelector('#lab-templates').value === n, name);
  await respondDialog(page, () => frame.locator('#lab-save-A').click(), '關係優先');
  await selected('關係優先');
  await respondDialog(page, () => frame.locator('#lab-duplicate').click(), '複製版');
  await selected('複製版');
  const templateFile = page.waitForEvent('download');
  await frame.locator('#lab-download-template').click();
  const template = JSON.parse(await readFile(await (await templateFile).path(), 'utf8'));
  assert.deepEqual(template, { format: 'warmth-lab-1', name: '複製版', order: rerun.responses[1].order,
    weights: rerun.responses[1].weights, omitted: ['speech'] });
  await respondDialog(page, () => frame.locator('#lab-remove').click());
  await selected('');
  assert.equal(await frame.locator('#lab-templates option').count(), 2);
  await respondDialog(page, () => frame.locator('#lab-upload-template').setInputFiles({ name: 'template.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...template, answer: '不應儲存' })) }), '重新匯入');
  await selected('重新匯入');
  await frame.locator('#lab-apply-B').click();
  assert.equal(await frame.locator('#lab-speech-B').isChecked(), false);
  assert.equal(await frame.locator('#lab-answer-B').inputValue(), '新回答');
  const stored = await page.evaluate(async () => (await fetch('/api/ooc-lab/templates')).json());
  assert.deepEqual(stored.items[1], { ...template, name: '重新匯入' });
  await frame.getByText('測試題變數', { exact: true }).click();
  await frame.locator('#lab-expand').check();
  await frame.locator('#lab-question').fill('{{character}} {{date}} {{user}} {{world}} {{scene}} {{language}} {{mode}}');
  await preview.click();
  await frame.getByText('請確認變數名稱並填寫引用的欄位').waitFor();
  for (const [key, value] of Object.entries({user:'旅人', world:'小島', scene:'碼頭', language:'繁中', mode:'簡答'})) {
    await frame.locator('#lab-var-' + key).fill(value);
  }
  await preview.click();
  await frame.getByText('旅人 小島 碼頭 繁中 簡答', { exact: false }).waitFor();
  const text55 = await context.textContent();
  assert.match(text55, /小澄 \d{4}-\d{2}-\d{2} 旅人 小島 碼頭 繁中 簡答/);
  await page.evaluate(() => { labCalls.length = 0; });
  await respondDialog(page, () => runB.click());
  await memory.waitForFunction(() => document.querySelector('#lab-answer-B').value === '我不確定，能提醒我嗎？');
  const sent = await page.evaluate(() => labCalls[0].input.messages[0].content);
  assert.ok(text55.endsWith(sent));
  await frame.locator('#lab-answer-A').fill('');
  await frame.locator('#lab-answer-A').fill('再確認時間');
  const resolvedDownload = page.waitForEvent('download');
  await frame.locator('#lab-export').click();
  const resolved = JSON.parse(await readFile(await (await resolvedDownload).path(), 'utf8'));
  assert.equal(resolved.question, sent);
  await frame.locator('#lab-var-scene').fill('山頂');
  await frame.locator('#lab-export').click();
  await frame.getByText('A、B 的題目已變更', { exact: false }).waitFor();
  await frame.locator('#lab-question').fill('只用繁中。請用英文。個性內向，性格外向。現在是2020年，故事發生在2025年。');
  await preview.click();
  await frame.getByText('時間線可能衝突', { exact: false }).waitFor();
  assert.match(await context.textContent(), /回覆語言可能衝突.*測試場景/);
  assert.match(await context.textContent(), /性格可能衝突/);
  await frame.locator('#lab-question').fill('只用繁中。請用繁體中文。請用中文。現在是2020年，回想2019年。');
  await preview.click();
  await frame.getByText('回想2019年', { exact: false }).waitFor();
  assert.doesNotMatch(await context.textContent(), /可能衝突/);
  assert.equal(await page.evaluate(() => labCalls.length), 1);
  await page.evaluate(id => {
    sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id, t: Date.now() }));
    WarmthOS.nav('Create.html', {});
  }, result.firstId);
  const creator = page.frameLocator('iframe[src*="Create.html"]').first();
  await creator.locator('body').waitFor();
  const editor = page.frames().find(f => f.url().includes('/os/Create.html'));
  await editor.waitForFunction(() => window.YWCreate?.S.edit?.d);
  const contradictory = '性格內向。個性外向。故事發生在1990年。現在是2026年。';
  const storedBackground = () => page.evaluate(id => JSON.parse(YWVecMem._app().db.get('SELECT data FROM characters WHERE id = ?', id).data).background, result.firstId);
  const previous = await storedBackground();
  const warning = await respondDialog(page, () => editor.evaluate(value => {
    YWCreate.S.edit.d.background = value;
    YWCreate.EXT.editSave();
  }, contradictory), false);
  assert.match(warning, /性格可能衝突/);
  assert.match(warning, /時間線可能衝突/);
  assert.equal(await storedBackground(), previous);
  assert.equal(await editor.evaluate(() => YWCreate.S.edit.d.background), contradictory);
  await respondDialog(page, () => editor.evaluate(() => YWCreate.EXT.editSave()));
  await page.waitForFunction(id => JSON.parse(YWVecMem._app().db.get('SELECT data FROM characters WHERE id = ?', id).data).background.includes('性格內向'), result.firstId);
  await editor.waitForFunction(() => !YWCreate.S.busy && YWCreate.S.view === "cset");
  await editor.evaluate(() => {
    const C = YWCreate;
    C.S.edit = null;
    C.start('adv', Object.assign(C.blank(), { name: '測試小青', age: '24', rel: 'friend',
      background: '性格內向。個性外向。', memories: ['喜歡在公園散步', 'api_key=TestCredential0123456789'], pub: false }));
  });
  const counts = () => page.evaluate(() => {
    const db = YWVecMem._app().db;
    return ['characters', 'conversations', 'memories'].map(table => db.get('SELECT COUNT(*) AS n FROM ' + table).n);
  });
  const draftCheck = await editor.evaluate(() => {
    const C = YWCreate, key = 'warmth.create.drafts';
    C.S.d.history = [
      { from: 'user', text: '週末去散步', at: 1234, extra: 'TestCredential' },
      { from: 'char', text: 'api_key=TestCredential0123456789', at: 1235 },
      { from: 'char', text: '電話 0912345678', at: 1236 }
    ];
    C.S.d.historyNote = 'password=TestCredential';
    C.S.d.historySource = 'paste';
    C.saveDraft(true);
    const saved = JSON.parse(localStorage.getItem(key)).find(d => d.id === C.S.d.id);
    const liveHistory = C.S.d.history[1].text;
    // Keep imported messages for the real creation path.

    const label = document.querySelector('[data-saved]').textContent;
    const setItem = Storage.prototype.setItem;
    try {
      Storage.prototype.setItem = function (k, v) {
        if (k === key) throw new DOMException('test', 'QuotaExceededError');
        return setItem.call(this, k, v);
      };
      C.goBack();
      return { history: saved.history, note: saved.historyNote, liveHistory, saved: saved.memories, label, live: C.S.d.memories[1], view: C.S.view,
        failed: document.querySelector('[data-saved]').textContent };
    } finally { Storage.prototype.setItem = setItem; }
  });
  assert.deepEqual(draftCheck.history, [
    { from: 'user', text: '週末去散步', at: 1234 },
    { from: 'char', text: '電話 （電話略）', at: 1236 }
  ]);
  assert.equal(draftCheck.note, '');
  assert.match(draftCheck.liveHistory, /TestCredential/);
  assert.deepEqual(draftCheck.saved, ['喜歡在公園散步', '']);
  assert.match(draftCheck.label, /遮蔽或略過/);
  assert.match(draftCheck.live, /TestCredential/);
  assert.equal(draftCheck.view, 'adv');
  assert.match(draftCheck.failed, /未儲存/);
  await editor.evaluate(() => {
    YWCreate.S.d.history.push({ from: 'user', text: '長'.repeat(3999) + '🌻結尾' });
    YWCreate.render();
  });
  const details = creator.locator('details.cr-warn');
  await details.locator('summary').click();
  const planText = await details.textContent();
  assert.match(planText, /預計匯入 3 \/ 4/);
  assert.match(planText, /第 2 則含敏感內容，略過/);
  assert.match(planText, /第 3 則遮蔽敏感內容/);
  assert.match(planText, /第 4 則超過長度限制，截短/);
  assert.doesNotMatch(planText, /TestCredential|0912345678/);
  const initial = await counts();
  const createButton = creator.locator('[data-act="create"]:visible').first();
  const createWarning = await respondDialog(page, () => createButton.evaluate(el => el.click()), false);
  assert.match(createWarning, /性格可能衝突/);
  assert.deepEqual(await counts(), initial);
  assert.equal(await editor.evaluate(() => YWCreate.S.d.name), '測試小青');
  await respondDialog(page, () => createButton.evaluate(el => el.click()));
  await creator.getByText('有 1 則初始記憶未確認寫入', { exact: false }).waitFor();
  assert.deepEqual(await counts(), initial.map(n => n + 1));
  assert.doesNotMatch(await creator.locator('.cr-done').textContent(), /TestCredential/);
  assert.doesNotMatch(await editor.evaluate(() => localStorage.getItem('warmth.char.src') || ''), /TestCredential|喜歡在公園散步/);
  await creator.getByText('聊天記錄略過 1 則，遮蔽敏感內容 1 則。').waitFor();
  await creator.getByText('聊天記錄截短 1 則。').waitFor();
  const conversation = await editor.evaluate(() => YWCreate.S.done.conv);
  const historyResult = await page.evaluate(async cid => {
    const db = YWVecMem._app().db;
    const imported = db.all('SELECT content, meta FROM messages WHERE conversation_id = ? ORDER BY created_at', cid);
    const target = (await (await fetch('/api/characters', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '小林', data: { age: 24, opening: '午安' } })
    })).json()).conversationId;
    const read = () => db.all('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at', target);
    const send = () => fetch('/api/conversations/' + target + '/history', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ from: 'char', text: '先前一' }, { from: 'char', text: '先前二' }] })
    });
    const before = read();
    db.raw.exec("CREATE TRIGGER stop_import BEFORE INSERT ON messages WHEN NEW.content = '先前二' BEGIN SELECT RAISE(ABORT,'test'); END");
    const failure = (await send()).status, rollback = read();
    db.raw.exec('DROP TRIGGER stop_import');
    const success = await (await send()).json(), after = read(), duplicate = (await send()).status;
    return { imported, before, failure, rollback, success, after, duplicate };
  }, conversation);
  assert.doesNotMatch(JSON.stringify(historyResult.imported), /TestCredential|0912345678/);
  assert.equal(historyResult.imported[0].content, '週末去散步');
  assert.equal(historyResult.imported[1].content, '電話 （電話略）');
  assert.equal(historyResult.imported[2].content, '長'.repeat(3999));
  assert.ok(historyResult.before.length);
  assert.equal(historyResult.failure, 500);
  assert.deepEqual(historyResult.rollback, historyResult.before);
  assert.equal(historyResult.success.count, 2);
  assert.deepEqual(historyResult.after.slice(3), historyResult.before);
  assert.equal(historyResult.duplicate, 400);
  await page.evaluate(() => {
    window.distillCalls = [];
    YWVecMem._app().llm.get = () => ({ stream: async input => {
      if (input.mock?.kind === 'persona' && input.purpose === 'task') distillCalls.push(input.messages);
      return '{"name":"小秋"}';
    } });
  });
  await editor.evaluate(() => {
    const C = YWCreate;
    C.EXT.acts.ds();
    Object.assign(C.S.ds, { step: 'conf', conv: {
      title: 'api_key=TestCredential0123456789', model: 'offline', names: ['小秋'],
      messages: [{ role: 'ai', text: '電話 0912345678' }, { role: 'ai', text: 'password=TestCredential' },
        { role: 'user', text: '下次公園見' }] } });
    C.render();
  });
  const distill = creator.locator('[data-act="dsgo"]');
  const distillWarning = /處理後的節錄送給 AI 整理/;
  const requestDistill = async accept => {
    // 確認頁切換時內容仍在滑入。先確認按鈕可按，再開始計算原生確認框的等待時間。
    await distill.evaluate(async el => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const panel = el.closest('.cr-fade');
      if (panel) await Promise.all(panel.getAnimations().map(a => a.finished));
    });
    await distill.click({ trial: true });
    return respondDialog(page, () => distill.click(), accept);
  };
  assert.match(await requestDistill(false), distillWarning);
  assert.equal(await editor.evaluate(() => YWCreate.S.ds.step), 'conf');
  assert.equal(await page.evaluate(() => distillCalls.length), 0);
  assert.match(await requestDistill(true), distillWarning);
  await editor.waitForFunction(() => YWCreate.S.ds.step === 'done');
  const distillInputs = await page.evaluate(() => distillCalls);
  assert.equal(distillInputs.length, 1);
  assert.match(JSON.stringify(distillInputs), /下次公園見/);
  assert.doesNotMatch(JSON.stringify(distillInputs), /TestCredential|0912345678/);
  const voiceExample = await editor.evaluate(() => YWCreate.S.ds.d.distilled);
  assert.match(voiceExample, /電話略/);
  assert.doesNotMatch(voiceExample, /TestCredential|0912345678/);
  const cards = [{ name: '甲', personality: '安靜' }, { spec: 'chara_card_v2', data: {
    name: '乙', personality: '善於觀察', creator: '小樹', character_version: '2.4',
    first_mes: '{{user}}好', scenario: '山中', system_prompt: '未套用指令', post_history_instructions: '未套用提醒',
    character_book: { entries: [{ content: '原始設定' }] }, customField: '保留內容'
  } }];
  await editor.evaluate(() => { YWCreate.S.view = 'import'; YWCreate.S.imp = null; YWCreate.render(); });
  await creator.locator('[data-imp]').fill(JSON.stringify(cards));
  await creator.locator('[data-act="imptext"]').click();
  await creator.locator('[data-card-index]').selectOption('1');
  await creator.getByText('欄位對照與來源').click();
  await creator.getByText('作者 · 小樹').waitFor();
  const mapped = await editor.evaluate(() => YWCreate.S.imp.parsed);
  assert.equal(mapped.name, '乙');
  assert.equal(mapped.opening, '你好');
  assert.match(mapped.background, /山中/);
  assert.doesNotMatch(JSON.stringify(mapped), /未套用|原始設定|保留內容/);
  const cardDownload = page.waitForEvent('download');
  await creator.locator('[data-act="impsource"]').click();
  assert.deepEqual(JSON.parse(await readFile(await (await cardDownload).path(), 'utf8')), cards);
  await creator.locator('[data-imp]').fill('{"name":');
  await creator.locator('[data-act="imptext"]').click();
  assert.equal(await creator.locator('[data-act="impgo"]').count(), 0);
  assert.equal(await page.evaluate(() => distillCalls.length), 1);
  const duplicates = [{ name: '小澄', personality: '喜歡閱讀' }, { char_name: ' 小澄 ' }];
  await creator.locator('[data-imp]').fill(JSON.stringify(duplicates));
  await creator.locator('[data-act="imptext"]').click();
  await creator.getByText('同一檔案的第 2 張卡也使用這個名稱。').waitFor();
  await creator.getByText('已有 1 位同名角色。', { exact: false }).waitFor();
  assert.equal(await editor.evaluate(() => YWCreate.S.imp.parsed.pub), false);
  const originalData = () => page.evaluate(id => YWVecMem._app().db.get('SELECT * FROM characters WHERE id = ?', id), result.firstId);
  const originalRow = await originalData(), originalCounts = await counts();
  const direct = creator.locator('[data-act="impgo"]');
  assert.match(await respondDialog(page, () => direct.click(), false), /原角色不會被覆蓋/);
  await editor.waitForFunction(() => !YWCreate.S.busy);
  assert.deepEqual(await counts(), originalCounts);
  assert.match(await respondDialog(page, () => direct.click()), /原角色不會被覆蓋/);
  await editor.waitForFunction(() => YWCreate.S.view === 'done');
  assert.equal((await counts())[0], originalCounts[0] + 1);
  assert.deepEqual(await originalData(), originalRow);
  const batch = [null, { name: '雲河', personality: '隨和', character_book: {
      name: '雲端', character: result.firstId, entries: [{ keys: ['山','河'], content: '白雲', enabled: true, regex: true }] } }, { name: ' 小澄 ' }, { name: '雲河' },
    { spec: 'chara_card_v2', data: { name: '晴空', first_mes: '早上好', character_book: {
        name: '晴日', entries: { x: { content: '晨光', constant: true } } } } }];
  await editor.evaluate(() => { YWCreate.S.view = 'import'; YWCreate.S.imp = null; YWCreate.render(); });
  await creator.locator('[data-imp]').fill(JSON.stringify(batch));
  await creator.locator('[data-act="imptext"]').click();
  assert.equal(await creator.locator('[data-import-books]').isChecked(), false);
  await creator.locator('[data-import-books]').check();
  const runBatch = creator.locator('[data-act="impbatch"]'), priorBatch = await counts();
  // 批次需先取得鎖、計算摘要才會 confirm。不能用 click 完成或資料列未變當作已取消。
  async function confirmBatch(accept) {
    const message = await respondDialog(page, () => runBatch.click(), accept);
    assert.match(message, /將逐張私人建立 5 張卡中的新角色/);
    assert.match(message, /世界書為停用草稿/);
    await editor.waitForFunction(() => !YWCreate.S.busy);
    assert.ok(await runBatch.isEnabled());
  }
  await confirmBatch(false);
  assert.deepEqual(await counts(), priorBatch);
  await confirmBatch(true);
  await creator.getByText('5 · 晴空 · 已建立，世界書草稿 1 條').waitFor();
  assert.equal((await counts())[0], priorBatch[0] + 2);
  const batchRows = creator.locator('[data-batch-results]');
  assert.equal(await batchRows.getByText('略過，同名角色', {exact:false}).count(), 2);
  assert.match(await batchRows.textContent(), /缺少名稱/);
  await confirmBatch(true);
  await creator.getByText('5 · 晴空 · 略過，同名角色').waitFor();
  assert.equal((await counts())[0], priorBatch[0] + 2);
  assert.deepEqual(await originalData(), originalRow);
  const bookResult = await page.evaluate(async () => {
    const db = YWVecMem._app().db;
    const books = (await (await fetch('/api/world-studio')).json()).books;
    return books.filter(b => ['雲端','晴日'].includes(b.title)).map(b => ({
      name: db.get('SELECT name FROM characters WHERE id = ?', b.character).name,
      title: b.title, enabled: b.enabled, entry: b.entries[0]
    }));
  });
  assert.deepEqual(bookResult.map(b => [b.name, b.title, b.entry.content]), [['雲河','雲端','白雲'],['晴空','晴日','晨光']]);
  assert.ok(bookResult.every(b => !b.enabled && !b.entry.enabled && !b.entry.regex && b.entry.imported));
  assert.equal(bookResult[0].entry.keys, '山,河');
  assert.equal(bookResult[1].entry.constant, true);
  const pngCard = { spec: 'chara_card_v2', data: { name: '星野', personality: '喜歡散步',
    character_book: { name: '星空', entries: [{ content: '星河映在湖面上', keys: ['湖面'] }] } } };
  const base = Buffer.from(await editor.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
  const textChunk = Buffer.from('tEXtchara\0' + Buffer.from(JSON.stringify(pngCard)).toString('base64'));
  const uint = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  const png = Buffer.concat([base.subarray(0,-12), uint(textChunk.length - 4), textChunk, uint(crc32(textChunk)), base.subarray(-12)]);
  const chooser = page.waitForEvent('filechooser');
  await creator.locator('[data-act="impfile"]').click();
  await (await chooser).setFiles({ name: '星野.png', mimeType: 'image/png', buffer: png });
  await creator.getByText('角色卡 PNG', { exact: false }).last().waitFor();
  await editor.waitForFunction(() => YWCreate.S.imp.parsed?.name === '星野' && !YWCreate.S.busy);
  await creator.locator('[data-import-books]').check();
  await creator.locator('[data-act="impedit"]').click();
  const pendingBook = creator.locator('[data-pending-book]');
  assert.equal(await pendingBook.isChecked(), true);
  await pendingBook.uncheck();
  await editor.evaluate(() => YWCreate.render());
  assert.equal(await pendingBook.isChecked(), false);
  await pendingBook.check();
  await editor.evaluate(() => YWCreate.saveDraft(true));
  assert.doesNotMatch(await editor.evaluate(() => localStorage.getItem('warmth.create.drafts')), /星河映在湖面上/);
  await createButton.evaluate(el => el.click());
  await creator.getByText('已匯入世界書草稿 1 條', { exact: false }).waitFor();
  const pngId = await editor.evaluate(() => YWCreate.S.done.id);
  const pngBook = await page.evaluate(async id => (await (await fetch('/api/world-studio')).json()).books.find(b => b.character === id), pngId);
  assert.equal(pngBook.title, '星空');
  assert.equal(pngBook.enabled, false);
  assert.equal(pngBook.entries[0].content, '星河映在湖面上');
  await creator.locator('.cr-done [data-act="cset"]').click();
  for (const format of ['v2', 'warmth']) {
    const button = creator.locator('[data-act="cs-' + format + '"]');
    await button.waitFor();
    const file = page.waitForEvent('download');
    if (format === 'warmth') {
      assert.match(await respondDialog(page, () => button.click()), /角色秘密/);
    } else await button.click();
    const card = JSON.parse(await readFile(await (await file).path(), 'utf8'));
    assert.doesNotMatch(JSON.stringify(card), /星河映在湖面上|TestCredential|data:image|warmth.chat/);
    if (format === 'v2') {
      assert.equal(card.spec, 'chara_card_v2');
      assert.equal(card.data.system_prompt, '');
      assert.deepEqual(card.data.extensions, {});
    } else {
      assert.equal(card.draft.pub, false);
      assert.equal(card.draft.memories, undefined);
      assert.equal(card.draft.prefs, undefined);
    }
    const roundTrip = await editor.evaluate(input => YWCreate.fromCard(input), card);
    assert.equal(roundTrip.name, '星野');
    assert.match(roundTrip.intro, /喜歡散步/);
  }
  assert.deepEqual(errors, []);
  console.log('聊天建議隔離、略過、確認、提示詞、變更歷史、清空與版本鏈刪除通過');
} finally {
  await browser.close();
}
