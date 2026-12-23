// 健康資料的底線：不外流、不蓋掉、刪得乾淨、帶得走；提醒不吵人、鎖定畫面看不出是什麼。在真的瀏覽器裡跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const CLOCK = `(()=>{const R=Date,off=R.parse('2026-12-23T10:00:00+08:00')-R.now();class D extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}globalThis.Date=D})()`;
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/DEV.md', init: CLOCK });
  await page.evaluate(async () => { const at = (p) => import('/chizu/' + p); const [s, d, r, m] = await Promise.all([at('core/store.mjs'), at('modules/health/data.mjs'), at('core/registry.mjs'), at('modules/health/module.mjs'), at('core/kinds.mjs')]); await s.ready; Object.assign(globalThis, { store: s.store, D: d, R: r, at, H: m.default, AI: { source: 'ai' } }); });
  const run = (fn, arg) => page.evaluate(fn, arg);

  await test('沒打開開關，芝芝只知道剛說的那一筆；打開後照細項給', async () => {
    const r = await run(async () => {
      D.addWater({ ml: 300 }); const said = await R.runTool('log_water', { ml: 250 }, AI), shut = await R.runTool('health_summary', { what: 'water' }, AI); D.setAI(true); const ok = await R.runTool('health_summary', { what: 'water' }, AI), cycle = await R.runTool('health_summary', { what: 'cycle' }, AI); D.setAI(false);
      const { quickFind } = await at('core/search.mjs'); D.newVisit({ name: '皮膚科' }); return { said: said.message, shut, ok: ok.message, cycle: cycle.message, share: R.canShareWithAI(D.lastOf('water')), found: quickFind('皮膚科').length, all: quickFind('').filter((o) => o.kind === 'health').length };
    });
    assert.match(r.said, /250 ml/); assert.doesNotMatch(r.said, /550/, '不能多說今天的總量'); assert.match(r.shut.message, /沒有開放/); assert.ok(!r.shut.data); assert.match(r.ok, /550/); assert.match(r.cycle, /沒有開放/, '週期要另外打開'); assert.equal(r.share, false); assert.deepEqual([r.found, r.all], [0, 0]);
  });
  await test('同步與備份預設不含健康紀錄，也不會出現在最近改過', async () => { const r = await run(async () => { const { isPrivate } = await at('sync/parts.mjs'); return [isPrivate(D.lastOf('water')), R.kindInfo('health').recent, R.kindInfo('health').text(D.lastOf('water'))]; }); assert.deepEqual(r, [true, false, '']); });
  await test('工具：睡眠、經期、量測、看診都記得進去；填錯有白話說明', async () => {
    const r = await run(async () => {
      const t = (n, a) => R.runTool(n, a, AI), out = [await t('log_sleep', { start: '23:40', end: '07:10', quality: 'good' }), await t('log_cycle', { what: 'start', symptoms: ['腹痛'], flow: 'light' }), await t('log_health', { type: 'bp', value: 118, value2: 76, pulse: 66 }), await t('prepare_visit', { name: '牙醫', date: '2026-12-28', time: '15:00', symptoms: [{ text: '牙齒酸', since: '2026-12-10' }], questions: ['要抽神經嗎'], calendar: true })].map((x) => x.message);
      const v = D.visits().find((x) => x.name === '牙醫'), ev = store.get(v.eventId), bad = await t('log_sleep', { start: '25:00', end: '07:00' }).then((x) => x.message || x.error, (e) => e.message); return { out, night: D.nightOn('2026-12-23').value, sym: D.dayNote('2026-12-23').symptoms, pulse: D.lastOf('pulse').value, title: ev.title, start: ev.startAt, words: JSON.stringify(ev), bad };
    });
    assert.equal(r.night, 450); assert.deepEqual(r.sym, ['cramp']); assert.equal(r.pulse, 66); assert.equal(r.start, '2026-12-28T15:00:00+08:00'); assert.equal(r.title, '回診'); assert.doesNotMatch(r.words, /牙/, '日程不是私密資料，不能把科別和症狀寫過去'); assert.match(r.bad, /HH:mm/);
  });
  await test('排下次回診：日程、兩張看診單互相連好，一次復原', async () => {
    const r = await run(async () => { const v = D.visits().find((x) => x.name === '牙醫'), n = D.planNext(v, { date: '2027-01-11', time: '15:30' }), ev = store.get(n.eventId), a = { next: D.get(v.id).nextId === n.id, from: n.fromId === v.id, at: ev.startAt, link: store.linked(n.id, 'event').length, ask: n.bring.length }; store.undo(); return { ...a, gone: !D.get(n.id) && !D.get(v.id).nextId, ev: !!store.get(ev.id) && !store.get(ev.id).deletedAt }; });
    assert.deepEqual([r.next, r.from, r.at, r.link, r.gone, r.ev], [true, true, '2027-01-11T15:30:00+08:00', 1, true, false]);
  });
  await test('提醒預設全關；開了有安靜時段和每天上限，喝夠就停，字面看不出內容', async () => {
    const r = await run(async () => {
      const M = await at('modules/health/remind.mjs'), day = { from: Date.parse('2026-12-24T00:00:00+08:00'), to: Date.parse('2026-12-24T23:59:00+08:00') }, off = M.list(day).length; D.saveMed(null, { name: '抗憂鬱劑', dose: '1 顆', times: ['07:30', '22:30'], stock: 10 });
      D.savePrefs({ goal: 1500, remind: { max: 4, quiet: { from: '20:00', to: '11:00' }, water: { on: true, from: '09:00', to: '21:00', every: 60 }, med: { on: true }, bed: { on: true, at: '23:00' }, cycle: { on: true } } }); const l = M.list(day), hh = (x) => new Date(x.at).toTimeString().slice(0, 5), water = l.filter((x) => x.icon === 'glass-water').map(hh), med = l.filter((x) => x.key.includes(':m:')).map(hh);
      const today = { from: Date.now(), to: Date.parse('2026-12-23T23:59:00+08:00') }, before = M.list(today).filter((x) => x.icon === 'glass-water').length; D.addWater({ ml: 1500 }); return { off, water, med, onTime: l.filter((x) => /:(m|bed):/.test(x.key)).map((x) => [hh(x), x.urgent]), text: l.map((x) => x.title + x.body).join(), before, after: M.list(today).filter((x) => x.icon === 'glass-water').length };
    });
    assert.equal(r.off, 0); assert.ok(r.water.length > 0 && r.water.length <= 4); assert.ok(r.water.every((t) => t >= '11:00' && t < '20:00'), r.water.join()); assert.deepEqual(r.med, ['07:30', '22:30'], '藥要準時'); assert.deepEqual(r.onTime, [['07:30', true], ['22:30', true], ['23:00', true]], '自己訂的時間不能被整個 App 的安靜時段留到隔天'); assert.doesNotMatch(r.text, /藥|經|月經|週期|診|憂鬱/); assert.ok(r.before > 0); assert.equal(r.after, 0);
  });
  await test('吃過打勾會扣剩下的量，取消會加回來', async () => { assert.deepEqual(await run(() => { const m = D.meds()[0], d = D.takeDose(m, { time: '07:30' }), a = D.get(m.id).stock; D.takeDose(m, { time: '07:30' }); const b = D.get(m.id).stock; D.untake(d); return [a, b, D.get(m.id).stock, D.daysLeft(D.get(m.id))]; }), [9, 9, 10, 5]); });
  await test('匯入不蓋掉自己記的；同一份再匯一次不會變兩份；一次復原', async () => {
    const r = await run(async () => {
      const { applyPlan } = await at('modules/health/plan.mjs'), w = (date, value) => ({ type: 'steps', date, at: null, value, note: '' }), night = (date) => ({ type: 'sleep', date, bed: null, up: null, start: '2026-12-22T01:00:00+08:00', end: '2026-12-22T06:00:00+08:00', value: 300, awake: 0, wakes: 0 }); D.addMeasure('steps', { value: 9999, date: '2026-12-20' });
      const plan = { source: 'apple', title: 'Apple 健康', groups: [{ id: 'steps', list: [w('2026-12-19', 4000), w('2026-12-20', 5000)] }, { id: 'sleep', list: [night('2026-12-22')] }] }, on = new Set(['steps', 'sleep']), a = applyPlan(plan, { on }), n = store.count('health'); plan.groups[0].list[0] = w('2026-12-19', 4321); const b = applyPlan(plan, { on }); const m = store.count('health');
      const out = { a, b, same: n === m, mine: D.onDay('steps', '2026-12-20')[0].value, upd: D.onDay('steps', '2026-12-19')[0].value }; store.undo(); store.undo(); return { ...out, back: D.onDay('steps', '2026-12-19').length };
    });
    assert.deepEqual(r.a, { added: 2, updated: 0, kept: 1 }); assert.deepEqual(r.b, { added: 0, updated: 1, kept: 2 }); assert.equal(r.same, true); assert.equal(r.mine, 9999); assert.equal(r.upd, 4321); assert.equal(r.back, 0);
  });
  await test('備份帶得走、放得回來；全部刪除後連垃圾桶、附件、復原都救不回來', async () => {
    const r = await run(async () => {
      const E = await at('modules/health/export.mjs'), B = (await at('core/blobs.mjs')).blobs, csv = E.csvText(); const [f] = await D.keepFiles([new File(['抽血數值'], '報告.txt', { type: 'text/plain' })]); D.savePaper('report', null, { name: '抽血', files: [f] }); const n = D.listOf('water').length, P = await at('modules/history/points.mjs'), note = store.create('note', { title: '別的內容' }), zip = await E.makeZip(); await P.makePoint('大整理之前'); const id = D.lastOf('water').id;
      D.savePrefs((x) => ({ cycle: { ...x.cycle, state: 'pregnant' } })); const had = JSON.stringify(D.prefs()).includes('pregnant'); D.drop(id); await D.wipe({ events: true, tools: ['log_water', 'log_sleep'] }); store.undo(); const left = [...store.everything(), ...store.everything({ trash: true })].filter((o) => o.kind === 'health').length, file = await B.get(f.id), log = R.toolLog.value.filter((e) => e.tool === 'log_water').length, ev = store.all('event').length; await store.destroy(note.id); const kept = [had, /pregnant/.test(JSON.stringify([D.prefs(), localStorage.getItem('chizu.settings')]))], inPoint = (await P.comparePoint((await P.listPoints())[0].id)).missing.map((o) => o.kind);
      const back = await E.restore(new File([zip], 'b.zip')), blob = await B.get(f.id); const again = await E.restore(new File([zip], 'b.zip')); return { kept, inPoint, csv, left, file: !!file, log, ev, n, water: D.listOf('water').length, back, again, text: await blob.blob.text() };
    });
    assert.ok(r.csv.charCodeAt(0) === 0xfeff && /喝水,2026-12-23/.test(r.csv)); assert.deepEqual([r.left, r.file, r.log, r.ev], [0, false, 0, 0]); assert.deepEqual(r.kept, [true, false], '懷孕這類設定也要清掉'); assert.deepEqual(r.inPoint.filter((k) => ['health', 'event'].includes(k)), [], '回到還原點也不能把健康紀錄帶回來'); assert.ok(r.inPoint.includes('note'), '還原點裡別的內容要留著'); assert.equal(r.water, r.n); assert.equal(r.text, '抽血數值'); assert.equal(r.again.added, 0);
  });
  await test('給醫生的一頁：有症狀天數、藥、量測，沒有的不出現；惡意字不會變成程式；放得進一頁才說一頁', async () => {
    const { r, one, long } = await run(async () => { const { buildReport, fit } = await at('modules/health/report.mjs'); D.savePaper('allergy', null, { name: '<img src=x onerror=1>盤尼西林' }); const v = D.visits().find((x) => x.name === '牙醫'); const r = buildReport({ visit: v, parts: ['visit', 'meds', 'body', 'measures', 'sleep', 'cycle', 'shots'] }), more = (n) => r.replace('</div>', '<p>再一行</p>'.repeat(n) + '</div>'); let n = 0, first; while ((first = await fit(more(n))) === 10.5 && n < 90) n += 2; return { r, one: await fit(r), long: [first, await fit(more(90))] }; }); assert.equal(one, 10.5); assert.ok(long[0] >= 9 && long[0] < 10.5, '有點多就縮小一點：' + long[0]); assert.equal(long[1], 0, '太多就不硬縮');
    assert.match(r, /牙齒酸.*13 天/s); assert.match(r, /抗憂鬱劑/); assert.match(r, /118\/76/); assert.match(r, /&lt;img/); assert.doesNotMatch(r, /<img/); assert.doesNotMatch(r, /<h2>疫苗/);
  });
  assert.deepEqual(page.errors.filter((e) => !/calc|404/.test(String(e))), []);
});
