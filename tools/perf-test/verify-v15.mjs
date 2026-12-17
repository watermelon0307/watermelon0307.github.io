// Offline consistency check of the archived V1.5 evidence. This does not run
// commands from JSON, exercise the app, or turn a timing target into a pass.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(process.argv[2] ?? 'docs/verification/warmth-v1.5');
const read = file => JSON.parse(readFileSync(join(root, file), 'utf8'));
const compare = (tool, ...args) => JSON.parse(execFileSync(process.execPath,
  [fileURLToPath(new URL('./' + tool + '.mjs', import.meta.url)), ...args], {encoding:'utf8'}));
const checks = read('checks.json');
const extra = read('supplement.json');
const study = read('study.json');
const browser = checks.runtime.chromium;
assert.equal(checks.build, '2026-12-17-v15-qa2');
assert.equal(checks.control, '1481c19ba77de5e8c49d85c8186211b81965ddad');
const primary = checks.groups.flatMap(group => group.items);
assert.deepEqual([primary.length, checks.total, checks.passed, checks.firstRun.failed, extra.additional.length],
  [97, 97, 97, [], 9]);
const commands = [...primary, ...extra.additional];
assert.equal(new Set(commands.map(row => row.id)).size, commands.length, 'Repeated check ID');
assert.ok(commands.every(r => r.id && r.command && r.exit === 0 && Number.isInteger(r.seconds) && r.seconds >= 0));

const {pages, combinations, entry, readings} = extra.matrix;
const expected = new Set();
assert.equal(new Set(pages).size, 10);
for (const page of pages) for (const language of ['zh-Hant', 'zh-Hans']) {
  for (const theme of ['mist', 'night', 'deep', 'graphite', 'sakura', 'mint']) {
    for (const width of [390, 820, 1280]) expected.add([page, language, theme, width].join(' · '));
  }
}
assert.deepEqual([readings.length, combinations, entry], [360, 360, 7]);
for (const {pg, run, peak} of readings) {
  assert.ok(expected.delete(pg + ' · ' + run), 'Missing or duplicate UI configuration');
  assert.ok(Number.isFinite(peak) && peak >= 0);
}
assert.equal(expected.size, 0);
assert.equal(study.browser, browser);
assert.deepEqual(study.errors, []);
assert.deepEqual(study.scenarios.map(s => [s.divergent,s.action,s.stale,s.commits,s.retries,s.rev]),
  [[false,'restored','error',2,1,2],[true,'wait','error',2,1,2]]);
const g = study.gateway;
assert.deepEqual([g.clientRequests,g.correctContexts,g.holds,g.adjustments,g.status,g.backup,g.pending],
  [1,2,1,1,200,true,0]);
assert.deepEqual([g.held,g.returned,g.net,g.remaining,g.receipts], [5,4,1,0,1]);
assert.deepEqual(g.reopened, {question:1,answer:1});
assert.deepEqual(g.resumed, {n:1,mode:'manual',until:0});
for (const group of [extra.offline, extra.offlineSend]) {
  assert.deepEqual(group.map(row => [row.realPrevious,row.browser]), [[false,browser],[true,browser]]);
}
for (const row of extra.offline) {
  assert.equal(row.previousFiles, row.retained);
  assert.deepEqual([row.activatedCore,row.extensions.matching], [84,8]);
}
for (const {states} of extra.offlineSend) {
  for (const phase of ['before','reopened','reconnected']) assert.deepEqual(states[phase],
    {mode:'manual',n:1,until:0,stored:1,visible:1,history:2,cleared:true}, 'Offline send at ' + phase);
}
assert.deepEqual(extra.quota.responses, {passed:153,failed:0,failures:[]});
assert.deepEqual(extra.quota.monthBoundary, {blocked:true,accepted:false,month:99});
assert.equal(extra.quota.parallel.length, 4);
for (const row of extra.quota.parallel) {
  assert.deepEqual([row.accepted,row.duplicates,row.declined,row.databaseErrors], [12,11,0,[]]);
}
const recovered = extra.recovery;
assert.deepEqual([recovered.drafts,recovered.reading,recovered.saved,recovered.inputs,recovered.savedBeforeReturn],
  [20,20,20,131,131]);
assert.deepEqual(recovered.rendererCrashes.map(r => [r.local,r.localCopies,r.latest,r.groupLatest,r.consistent]),
  [[false,0,true,true,true],[true,1,true,true,true]]);
for (const cpu of [1,4]) {
  const {readings,initialLayoutMs,initialVisibleMs} = extra.phases[cpu];
  assert.deepEqual(readings.map(batch => batch.length), [5,5,5]);
  assert.deepEqual(readings.map(batch => batch[0].visible), initialVisibleMs);
  assert.deepEqual(readings.map(batch => batch[0].phases.find(p => p.phase === 'layout').ms), initialLayoutMs);
  for (const item of readings.flat()) {
    const frames = item.phases.filter(p => p.phase === 'rAF');
    assert.equal(item.frames, frames.length);
    assert.equal(frames.at(-1).fits, true);
  }
}

const direct = compare('compare-v15', root);
const library = compare('compare-library', join(root, 'library.json'));
const touch = compare('compare-touch', join(root, 'touch.json'));
assert.equal(read('touch.json').engine, browser);
assert.equal(library.engine, browser);
const sides = ['before','after'];
for (const side of sides) {
  assert.equal(direct[side].engine, browser);
  assert.equal(library[side].all.all.n, 1000);
  for (const cpu of [1,4]) {
    assert.equal(touch[side][cpu].fromRelease.n, 150);
    const group = direct[side].chat[cpu];
    const {first,later} = extra.split[side][cpu];
    assert.deepEqual([group.visible.n,first.visible.n,later.visible.n], [150,3,147]);
    assert.equal(group.over100, first.over100 + later.over100);
    assert.equal(group.extraFrame, first.extraFrame + later.extraFrame);
    assert.equal(group.visible.max, Math.max(first.visible.max, later.visible.max));
  }
}
function streams(folder) {
  const files = sides.map(side => [1,2,3].map(i => side + '-' + i + '.json'));
  const dir = join(root, folder);
  assert.deepEqual(readdirSync(dir).filter(f => f.endsWith('.json')).sort(), files.flat().sort());
  for (const file of files.flat()) assert.equal(read(join(folder, file)).completed, 55);
  const [before, after] = files.map(names => names.map(file => join(dir, file)));
  const data = compare('stream-compare', ...before, '--', ...after);
  for (const side of sides) assert.deepEqual(data[side].environment, {browser,cpuThrottle:4,gesturesMode:'touch'});
  return data.after.frames;
}
const series = ['stream', 'recheck'].map(streams);
console.log('歷史資料核對完成 · ' + checks.build + ' · Chromium ' + browser);
console.log('主回歸 97 組、補充 9 組、畫面 360 組、入口 7 項。只檢查既有紀錄，不會連線或重測應用。');
console.log('候選版 P95（毫秒） · 括號內為超過 100 毫秒的訊息數');
for (const cpu of [1,4]) {
  const click = direct.after.chat[cpu], tap = touch.after[cpu];
  console.log('CPU ×%d · 點擊 %d（%d/150） · 觸控放開 %d（%d/150）',
    cpu, click.visible.p95, click.over100, tap.fromRelease.p95, tap.over100);
}
console.log('圖示點擊至可操作 %d · 直接開窗 %d · 目標 ≤150',
  library.after.all.all.p95, direct.after.windows.all.interactive.p95);
console.log('串流幀間隔 %d · 複測 %d · 實機更新率和正式可用性仍需另測', series[0].p95, series[1].p95);
