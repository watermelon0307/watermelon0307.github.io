// Local, deterministic synthetic strokes only. To compare every score,
// pass a trusted checkout of the earlier build as the first argument.
// node tools/ime/compare-hw.mjs [../warmth-before [256]]
// IME_COMPARE_ALL=1 also checks uncapped distances and all 240 candidates.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import L from '../device-test/ime-lib.js';

const require = createRequire(import.meta.url);
const exhaustive = process.env.IME_COMPARE_ALL === '1';
const samples = Number(process.argv[3] || 256);
if (exhaustive) assert.ok(process.argv[2], 'provide a trusted comparison checkout');
assert.ok(Number.isSafeInteger(samples) && samples >= 1 && samples <= 10000);
const data = L.data('hw');
function open(name, H) {
  const start = performance.now();
  const rec = H.open(data);
  return {name, rec, build: performance.now()-start, wall: [], cpu: [], candidates: 0};
}
const runs = [];
if (process.argv[2]) {
  const before = resolve(process.argv[2], 'os/ime/hw.js');
  assert.notEqual(before, require.resolve('../../os/ime/hw.js'));
  runs.push(open('before', require(before)));
}
runs.push(open('current', L.mod('hw')));

const warmup = 20;
for (let i = 0; i < samples + warmup; i++) {
  const idx = (i * 3041 + 31) % runs[0].rec.n;
  const raw = L.hwWrite(L.hwStrokes(data, idx), i + 2000, i % 3 === 0);
  if (i % 21 === 3) raw.length = Math.ceil(raw.length / 2);
  const opt = {script: i % 3 === 1 ? 'hans' : 'hant', limit: exhaustive || i % 7 === 1 ? 240 : 10, coarse: i % 17 === 0};
  let first, distances;
  for (const r of i % 2 ? runs.slice().reverse() : runs) {
    const cpu = process.cpuUsage(), start = performance.now();
    const a = r.rec.recognize(raw, opt);
    const elapsed = performance.now() - start, used = process.cpuUsage(cpu);
    if (first) assert.deepEqual(a, first, 'candidate order and all scores for sample ' + i + ', glyph ' + idx);
    else first = a;
    // Outside the timed region. Include a close match, a very different
    // glyph and the original, even if it missed the coarse shortlist.
    if (exhaustive) {
      const values = [a[0].i, a[a.length-1].i, idx].map(id => r.rec.align2(raw, id));
      if (distances) assert.deepEqual(values, distances, 'raw distances at sample ' + i);
      else distances = values;
    }
    if (i < warmup) continue;
    r.wall.push(elapsed);
    r.cpu.push((used.system + used.user)/1000);
    r.candidates += a.length;
  }
}
function stats(ms) {
  ms.sort((a,b)=>a-b);
  return [.5, .75, .95, .99, 1].map(p => +ms[Math.ceil(ms.length*p)-1].toFixed(2));
}
console.log('Synthetic samples', samples, 'excluding warm-up. Milliseconds [P50, P75, P95, P99, max]');
for (const r of runs) {
  console.log(r.name, 'open', r.build.toFixed(2), 'candidates', r.candidates,
    'wall', JSON.stringify(stats(r.wall)), 'process CPU', JSON.stringify(stats(r.cpu)));
}
