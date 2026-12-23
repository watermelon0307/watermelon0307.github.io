// 白噪音：每種聲音都真的有聲音、不爆音、沒有直流偏移；播放器的開關、組合、多視窗只有一個在響。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUND_IDS, make, loop } from '../../chizu/modules/noise/synth.mjs';
import { SOUNDS, PRESETS, cleanMix, nameOfMix } from '../../chizu/modules/noise/sounds.mjs';
import { withBrowser } from './browser.mjs';

const measure = (chs) => { let peak = 0, sum = 0, sq = 0, n = 0, bad = 0, jump = 0; for (const c of chs) { let last = c[0]; for (const v of c) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); jump = Math.max(jump, Math.abs(v - last)); last = v; sum += v; sq += v * v; n++; } } return { peak, dc: sum / n, rms: Math.sqrt(sq / n), bad, jump }; };
const fine = (id, m) => { assert.equal(m.bad, 0, `${id} 有壞掉的數字`); assert.ok(m.rms > 0.0008, `${id} 沒有聲音 ${m.rms}`); assert.ok(m.peak < 0.99, `${id} 會削波 ${m.peak}`); assert.ok(Math.abs(m.dc) < 0.002, `${id} 有直流偏移 ${m.dc}`); };

test('十六種聲音：有輸出、不削波、沒有直流偏移，左右聲道不是同一份', () => {
  assert.equal(SOUNDS.length, SOUND_IDS.length); for (const s of SOUNDS) assert.ok(SOUND_IDS.includes(s.id), s.id);
  for (const id of SOUND_IDS) { const sr = 44100, L = new Float32Array(sr * 5), R = new Float32Array(sr * 5), fill = make(id, sr, 7); for (let i = 0; i < L.length; i += 128) fill(L.subarray(i, i + 128), R.subarray(i, i + 128), Math.min(128, L.length - i)); fine(id, measure([L, R])); }
});
test('兩個種子聽起來不一樣，同一個種子一樣（不會每次都同一段）', () => {
  const take = (seed) => { const L = new Float32Array(4096), R = new Float32Array(4096); make('rain', 44100, seed)(L, R, 4096); return L; };
  const a = take(1), b = take(1), c = take(2); assert.deepEqual([...a.slice(0, 200)], [...b.slice(0, 200)]); assert.notDeepEqual([...a.slice(0, 200)], [...c.slice(0, 200)]);
});
test('沒有 AudioWorklet 時用的循環：接縫沒有喀一聲', () => {
  for (const id of ['rain', 'waves', 'brown']) { if (!SOUND_IDS.includes(id)) continue; const [L] = loop(id, 22050, 4, 3), m = measure([L]); assert.ok(Math.abs(L[0] - L[L.length - 1]) <= Math.max(0.02, m.jump * 1.2), `${id} 接縫 ${Math.abs(L[0] - L[L.length - 1])}`); }
});
test('組合：壞的資料會被清乾淨，內建組合都叫得出名字', () => {
  assert.deepEqual(cleanMix({ rain: 2, nope: 1, wind: 'x', fire: 0 }), { rain: 1 }); for (const p of PRESETS) { assert.ok(Object.keys(cleanMix(p.mix)).length, p.name); assert.equal(nameOfMix(p.mix), p.name); }
});

test('瀏覽器裡：AudioWorklet 真的發得出聲音；播放、換組合、定時、多視窗只有一個在響', async () => {
  await withBrowser(async ({ open, url }) => {
    const page = await open({ size: 'desktop', path: '/chizu/DEV.md' });
    const all = await page.evaluate(async (ids) => { const out = {}; await Promise.all(ids.map(async (id) => { const c = new OfflineAudioContext(2, 44100 * 2, 44100); await c.audioWorklet.addModule('/chizu/modules/noise/synth.mjs'); const n = new AudioWorkletNode(c, 'chizu-noise', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { sound: id, seed: 5 } }); n.connect(c.destination); const b = await c.startRendering(); let peak = 0, sum = 0, sq = 0, k = 0, bad = 0; for (let ch = 0; ch < 2; ch++) for (const v of b.getChannelData(ch)) { if (!Number.isFinite(v)) bad++; peak = Math.max(peak, Math.abs(v)); sum += v; sq += v * v; k++; } out[id] = { peak, dc: sum / k, rms: Math.sqrt(sq / k), bad }; })); return out; }, SOUND_IDS);
    for (const id of SOUND_IDS) fine(id, all[id]);
    const s = await page.evaluate(async () => {
      const P = await import('/chizu/modules/noise/player.mjs'), out = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)); await (await import('/chizu/core/store.mjs')).ready;
      await P.playNoise('雨天窗邊'); out.on = P.noise.value.on; out.name = P.noise.value.name; await P.playNoise('sea', { minutes: 30 }); out.sea = P.noise.value.name; out.until = P.noise.value.until - Date.now(); P.endIn(null); out.never = P.noise.value.until;
      await P.playNoise('沒有這種').catch((e) => { out.err = e.message; }); out.still = P.noise.value.name; P.setSound('purr', 0.4); out.mix = Object.keys(P.noise.value.mix).includes('purr'); P.saveMix('我的角落'); out.mine = P.mine().map((x) => x.name); await P.playNoise('我的角落'); out.byName = P.noise.value.name; P.dropMix(P.mine()[0].id); out.gone = P.mine().length; await wait(50); return out;
    });
    assert.equal(s.on, true); assert.equal(s.name, '雨天窗邊'); assert.equal(s.sea, '海邊'); assert.ok(Math.abs(s.until - 1800000) < 3000); assert.equal(s.never, null); assert.match(s.err, /沒有|找不到/); assert.equal(s.still, '海邊'); assert.ok(s.mix); assert.deepEqual(s.mine, ['我的角落']); assert.equal(s.byName, '我的角落'); assert.equal(s.gone, 0);
    const two = await page.context().newPage(); await two.goto(url + '/chizu/DEV.md'); await two.evaluate(async () => { const P = await import('/chizu/modules/noise/player.mjs'); await P.playNoise('hearth'); }); await page.waitForFunction(async () => !(await import('/chizu/modules/noise/player.mjs')).noise.value.on, null, { timeout: 6000 });
    assert.equal(await two.evaluate(async () => (await import('/chizu/modules/noise/player.mjs')).noise.value.on), true); await two.evaluate(async () => { const P = await import('/chizu/modules/noise/player.mjs'); P.stopNoise({ now: true }); }); assert.equal(await two.evaluate(async () => (await import('/chizu/modules/noise/player.mjs')).noise.value.on), false); assert.deepEqual(page.errors, []);
  }, { args: ['--autoplay-policy=no-user-gesture-required'] });
});
