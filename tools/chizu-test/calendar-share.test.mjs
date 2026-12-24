// 「誰看得到」說到做到：設成「只有我」的，從每一條給別人看的出口拿到的都只有時間和「忙碌」；給自己用的那一份才是完整內容。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withBrowser } from './browser.mjs';
import { forOthers, isHidden } from '../../chizu/cal/share.mjs';
import { toICS, parseICS } from '../../chizu/cal/ics.mjs';

const SECRET = /心理諮商|安心診所|第三次|小美|帶健保卡|clinic|remind-me/, at = (t) => `2026-12-24T${t}:00+08:00`;
const secret = (more) => ({ id: 'event_a', uid: 'x1@clinic.example.com', title: '心理諮商', location: '安心診所', description: '第三次', url: 'https://clinic.example.com/a', category: 'health', priority: 'critical', tags: ['第三次'], participants: [{ name: '小美', email: 'mei@clinic.example.com' }], checklist: [{ title: '帶健保卡' }], reminders: [{ offsetMinutes: 30, text: 'remind-me' }], startAt: at('15:00'), endAt: at('16:00'), visibility: 'private', ...more });

test('規則：只有我一律遮起來；指定的人只有整批時遮；可以分享都不遮', () => {
  const table = [['private', true, true], ['people', false, true], ['shared', false, false], [undefined, false, false]];
  for (const [visibility, one, many] of table) assert.deepEqual([isHidden(secret({ visibility })), isHidden(secret({ visibility }), { many: true })], [one, many], String(visibility));
  const e = secret(), safe = forOthers(e); assert.doesNotMatch(JSON.stringify(safe), SECRET); assert.deepEqual([safe.title, safe.startAt, safe.endAt], ['忙碌', e.startAt, e.endAt]); assert.equal(e.title, '心理諮商', '原本的不能動到');
  assert.equal(forOthers(secret({ visibility: 'shared' })).location, '安心診所');
});
test('重複日程：改過的那幾次也遮；整串可以分享、只有一次設成只有我，就只遮那一次', () => {
  const weekly = { recurrence: { freq: 'weekly', interval: 1, byWeekday: [4] } }, moved = { '2026-12-31': { title: '心理諮商改期', location: '安心診所二樓', startAt: '2026-12-31T17:00:00+08:00', endAt: '2026-12-31T18:00:00+08:00' } };
  assert.doesNotMatch(toICS([secret({ ...weekly, overrides: moved })], { share: true, tz: 'Asia/Taipei' }), SECRET);
  const one = toICS([{ id: 'event_b', title: '讀書會', location: '圖書館', visibility: 'shared', startAt: at('15:00'), endAt: at('16:00'), ...weekly, overrides: { '2026-12-31': { ...moved['2026-12-31'], visibility: 'private' } } }], { share: true, tz: 'Asia/Taipei' });
  assert.match(one, /SUMMARY:讀書會/); assert.match(one, /SUMMARY:忙碌/); assert.doesNotMatch(one, SECRET);
});
test('.ics：給自己用的寫 CLASS:PRIVATE，讀回來還是「只有我」；給別人的不寫', () => {
  const own = toICS([secret()], { tz: 'Asia/Taipei' }), back = parseICS(own, { tz: 'Asia/Taipei' }).events[0]; assert.match(own, /\r\nCLASS:PRIVATE\r\n/); assert.deepEqual([back.title, back.location, back.visibility], ['心理諮商', '安心診所', 'private']);
  assert.equal(parseICS(toICS([secret({ visibility: 'people' })], { tz: 'Asia/Taipei' }), { tz: 'Asia/Taipei' }).events[0].visibility, 'people'); assert.doesNotMatch(toICS([secret({ visibility: 'shared' })], { share: true }), /CLASS|mei@|remind-me/);
});

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/calendar' }); page.setDefaultTimeout(8000); await page.waitForTimeout(500);
  await page.evaluate(async () => {
    const m = Object.fromEntries(await Promise.all(Object.entries({ S: 'core/store', T: 'core/time', A: 'core/agenda', R: 'core/registry', U: 'core/ui', I: 'modules/calendar/sync/ics', L: 'modules/calendar/extras/link', Q: 'modules/calendar/extras/qr', K: 'modules/calendar/extras/card', W: 'modules/calendar/extras/who', P: 'sync/pack', O: 'modules/calendar/open' }).map(async ([k, p]) => [k, await import(`/chizu/${p}.mjs`)]))); Object.assign(window, m, { S: m.S.store });
    window.copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { copied.push(t); }, write: async () => { throw new Error('no'); } } });
    // 圖上寫了什麼字
    const fill = CanvasRenderingContext2D.prototype.fillText; window.painted = []; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { painted.push(String(t)); return fill.call(this, t, ...a); };
    window.make = (visibility, more) => S.create('event', { title: '心理諮商', location: '安心診所', description: '第三次', url: 'https://clinic.example.com/a', participants: [{ name: '小美' }], checklist: [{ title: '帶健保卡' }], reminders: [{ offsetMinutes: 30, channel: 'notification' }], startAt: T.atISO(T.addDays(T.today(), 1), '15:00'), endAt: T.atISO(T.addDays(T.today(), 1), '16:00'), visibility, ...more });
    window.clear = () => { U.closeAll(); S.tx('清', () => ['event', 'calpoll'].forEach((k) => S.remove(S.all(k).map((o) => o.id)))); };
  });
  const outs = (visibility) => page.evaluate(async (v) => {
    clear(); const e = make(v), o = A.occurrences(T.addDays(T.today(), 1)).find((x) => x.event.id === e.id); make('shared', { title: '讀書會', location: '圖書館', description: '', url: null, participants: [], checklist: [] }); painted.length = 0; K.drawCard(document.createElement('canvas'), o, { extras: ['people', 'prep', 'text'] });
    const bulk = I.buildICS({}), own = I.buildICS({ full: true }), text = async (b) => new Response(b).text();
    return { link: JSON.stringify(L.packEvent(o)), qr: Q.qrText(o), card: painted.join('|'), copy: W.shareText(o, { include: ['participants', 'checklist', 'description'] }), one: I.buildICS({ event: o }), byId: I.buildICS({ id: e.id }), bulk, own, backup: await text((await P.packICS()).blob) };
  }, visibility);

  await test('只有我：分享卡、連結、QR、文字、單獨或整批的行事曆檔都看不到內容', async () => {
    const r = await outs('private'); for (const k of ['link', 'qr', 'card', 'copy']) { assert.doesNotMatch(r[k], SECRET, k); assert.match(r[k], /忙碌/, k); }
    for (const k of ['one', 'byId', 'bulk']) { assert.doesNotMatch(r[k].text + r[k].name, SECRET, k); assert.match(r[k].text, /SUMMARY:忙碌/, k); assert.doesNotMatch(r[k].text, /VALARM|CLASS/, k); }
    assert.match(r.bulk.text, /SUMMARY:讀書會/); assert.equal(r.bulk.hidden, '其中 1 個設成「只有我」，會寫成「忙碌」');
    // 自己用的、整份備份：完整內容，標成私人
    for (const t of [r.own.text, r.backup]) { assert.match(t, /SUMMARY:心理諮商/); assert.match(t, /LOCATION:安心診所/); assert.match(t, /CLASS:PRIVATE/); } assert.match(r.own.text, /VALARM/); assert.equal(r.own.hidden, '');
  });
  await test('指定的人：單獨傳有內容，整批匯出寫成忙碌；可以分享：都有內容', async () => {
    const p = await outs('people'); for (const k of ['link', 'qr', 'card', 'copy']) assert.match(p[k], /心理諮商/, k); assert.match(p.one.text, /LOCATION:安心診所/); assert.doesNotMatch(p.bulk.text, SECRET); assert.match(p.bulk.hidden, /1 個設成「只有我」或「指定的人」/);
    const s = await outs('shared'); assert.match(s.bulk.text, /SUMMARY:心理諮商/); assert.match(s.bulk.text, /DESCRIPTION:第三次/); assert.equal(s.bulk.hidden, ''); assert.doesNotMatch(s.bulk.text, /小美|VALARM/);
  });
  await test('畫面說得出來，按一下就讓對方看到；詳細的「複製文字」也照規則', async () => {
    await page.evaluate(() => { clear(); make('private'); O.openEvent(A.occurrences(T.addDays(T.today(), 1))[0]); }); await page.locator('.cm-card').waitFor(); await page.getByRole('button', { name: '更多' }).last().click(); await page.getByRole('menuitem', { name: /^分享/ }).click(); await page.getByRole('menuitem', { name: '複製文字' }).click();
    await page.getByText('只寫了時間和「忙碌」').waitFor(); assert.doesNotMatch((await page.evaluate(() => copied.at(-1))), SECRET);
    await page.evaluate(() => { U.closeAll(); O.openExtra('card', { event: A.occurrences(T.addDays(T.today(), 1))[0] }); }); const note = page.locator('.cz-note', { hasText: '這件設成「只有我」' }); await note.waitFor(); await page.getByRole('button', { name: '複製文字' }).click(); await page.waitForFunction(() => copied.length > 1); assert.doesNotMatch((await page.evaluate(() => copied.at(-1))), SECRET);
    await page.getByRole('button', { name: '讓對方看到' }).click(); await note.waitFor({ state: 'detached' }); await page.getByRole('button', { name: '複製文字' }).click(); await page.waitForFunction(() => copied.length > 2); assert.match((await page.evaluate(() => copied.at(-1))), /心理諮商[\s\S]*安心診所/); assert.equal(await page.evaluate(() => S.all('event')[0].visibility), 'people');
  });
  await test('投票不會先帶入「只有我」的名稱和地點', async () => {
    await page.evaluate(() => { clear(); make('private'); O.openExtra('vote', { event: A.occurrences(T.addDays(T.today(), 1))[0] }); }); await page.getByText('名稱和地點沒有帶過來').waitFor(); assert.deepEqual(await page.locator('.cm-panel input[type=text], .cm-panel input:not([type])').evaluateAll((l) => l.slice(0, 2).map((x) => x.value)), ['', '']);
  });
  await test('匯出畫面：先選給誰用；給別人看的會遮，我自己用的寫完整內容', async () => {
    await page.evaluate(() => { clear(); make('private'); make('private', { title: '看診', startAt: T.atISO(T.addDays(T.today(), 2), '09:00'), endAt: T.atISO(T.addDays(T.today(), 2), '10:00') }); make('shared', { title: '讀書會' }); O.openExtra('export'); }); await page.getByRole('button', { name: '先選給誰用' }).waitFor(); assert.equal(await page.getByRole('button', { name: '先選給誰用' }).isDisabled(), true);
    await page.getByRole('tab', { name: '給別人看' }).click(); await page.getByText('其中 2 個設成「只有我」，會寫成「忙碌」').waitFor();
    const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^下載 3 個日程/ }).click()]); return readFile(await d.path(), 'utf8'); }; const a = await save(); assert.doesNotMatch(a, /心理諮商|看診|VALARM/); assert.match(a, /讀書會/); assert.equal(await page.getByText('帶著鬧鐘').count(), 0);
    await page.getByRole('tab', { name: '我自己用' }).click(); await page.getByText('帶著鬧鐘').waitFor(); assert.equal(await page.getByText('會寫成「忙碌」').count(), 0); const b = await save(); assert.match(b, /心理諮商/); assert.match(b, /VALARM/);
  });
  await test('列印和存成圖片：平常照寫名稱；選「要給別人看」，每一種版面都只畫「忙碌」，連「只有一次」也遮', async () => {
    const r = await page.evaluate(async () => {
      clear(); make('private'); make('people', { title: '看診' }); make('shared', { title: '讀書會' }); const day = T.addDays(T.today(), 1), z = make('shared', { title: '瑜伽', startAt: T.atISO(day, '08:00'), endAt: T.atISO(day, '09:00'), recurrence: { freq: 'daily', interval: 1, count: 3 } }); S.update(z.id, { overrides: { [T.addDays(day, 1)]: { visibility: 'private', title: '瑜伽私人課' } } });
      const { paint } = await import('/chizu/modules/calendar/views/paint.mjs'), out = {}; for (const others of [true, false]) for (const [type, more] of [['month'], ['week'], ['list'], ['season'], ['year'], ['year', { grid: true }]]) { painted.length = 0; paint(type, day, { count: 2, ...more, others }); out[`${others ? '給別人' : '自己用'} ${type}${more ? ' 小月曆' : ''}`] = painted.join('|'); } return out;
    });
    for (const [k, words] of Object.entries(r)) if (k.startsWith('給別人')) assert.doesNotMatch(words, /心理諮商|看診|私人課/, k); for (const k of ['month', 'week', 'list']) assert.match(r['給別人 ' + k], /忙碌/, k);
    assert.match(r['自己用 list'], /心理諮商/); assert.match(r['自己用 list'], /私人課/); assert.doesNotMatch(r['自己用 list'], /忙碌/);
    await page.evaluate(async () => { painted.length = 0; (await import('/chizu/modules/calendar/views/print.mjs')).openPrint({ date: T.addDays(T.today(), 1), kind: 'list' }); }); await page.waitForFunction(() => painted.some((t) => /心理諮商/.test(t)));
    await page.evaluate(() => { painted.length = 0; }); await page.getByRole('switch', { name: '要給別人看' }).click(); await page.waitForFunction(() => painted.some((t) => /忙碌/.test(t))); assert.equal(await page.evaluate(() => painted.some((t) => /心理諮商|看診|私人課/.test(t))), false);
    await page.evaluate(() => { clear(); make('private'); make('private', { title: '看診', startAt: T.atISO(T.addDays(T.today(), 2), '09:00'), endAt: T.atISO(T.addDays(T.today(), 2), '10:00') }); make('shared', { title: '讀書會' }); });
  });
  await test('芝芝匯出也是同一份規則，說得出怎麼拿完整的', async () => {
    const run = async (args) => { const [d, r] = await Promise.all([page.waitForEvent('download'), page.evaluate((a) => R.runTool('export_calendar', a, { source: 'ai', confirm: async () => true }), args)]); return { r, text: await readFile(await d.path(), 'utf8') }; };
    const plan = await page.evaluate(async () => (await (await import('/chizu/ai/rules.mjs')).plan('匯出我的日程'))[0]).then((p) => ({ tool: p.tool.name, args: p.args, ask: p.ask?.[0]?.field })); assert.deepEqual(plan, { tool: 'export_calendar', args: {}, ask: 'full' });
    const a = await run({}); assert.doesNotMatch(a.text, /心理諮商|看診/); assert.match(a.r.message, /其中 2 個設成「只有我」.*給我自己用/); const b = await run({ full: true }); assert.match(b.text, /心理諮商/); assert.match(b.text, /CLASS:PRIVATE/);
  });
});
