#!/usr/bin/env node
/* 音樂：純邏輯（不開瀏覽器）。node tools/music-test/unit.mjs */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ROOT, ok, report } from './lib.mjs';
const req = createRequire(import.meta.url), F = req(ROOT + '/os/music-feel.js');

console.log('\n聽得出節奏（os/music-feel.js）');
const SR = 11025, make = (sec, f) => { const x = new Float32Array(sec * SR); for (let i = 0; i < x.length; i++) x[i] = f(i / SR); return x; };
for (const bpm of [72, 96, 120, 140]) {
  const r = F.analyze(make(60, (t) => Math.sin(2 * Math.PI * 180 * t) * Math.exp(-(t % (60 / bpm)) * 10) * 0.6), SR);
  ok(r.bpm && Math.min(Math.abs(r.bpm - bpm), Math.abs(r.bpm * 2 - bpm), Math.abs(r.bpm - bpm * 2)) <= 3, `每分鐘 ${bpm} 拍量得出來（${r.bpm}）`, r.bpm);
}
const grow = F.analyze(make(48, (t) => Math.sin(2 * Math.PI * 440 * t) * (0.05 + 0.6 * t / 48)), SR);
ok(/越後面越強/.test(F.words(grow)) && grow.peakAt > 40, '越來越強聽得出來', [F.words(grow), grow.peakAt]);
ok(grow.bpm === 0 && /沒有明顯的拍子/.test(F.words(grow)), '沒有拍子就說沒有，不編一個數字', grow.bpm);
const bright = F.analyze(make(12, (t) => Math.sin(2 * Math.PI * 4000 * t) * 0.4), SR), dark = F.analyze(make(12, (t) => Math.sin(2 * Math.PI * 90 * t) * 0.4), SR);
ok(/明亮/.test(F.words(bright)) && /偏暗/.test(F.words(dark)) && /低音厚/.test(F.words(dark)), '高音多＝明亮、低音多＝偏暗低音厚', [F.words(bright), F.words(dark)]);
ok(F.words(F.analyze(make(6, () => 0), SR)) === '幾乎沒有聲音' && F.analyze(new Float32Array(100), SR) === null, '無聲與太短照實說');
ok(/最強/.test(F.nowAt(grow, 47)) && /安靜/.test(F.nowAt(grow, 2)), '現在這一段跟整首比');

console.log('\n本機編號、收藏（os/music-local.js、os/music-shelf.js）');
const store = {}; const win = { addEventListener() {}, __ywAudio: { tracks: [{ id: 'tr_a', name: '甲', artist: '我', source: 'local', blob: { size: 9 }, lyricsText: '[00:01.0]嗨' }, { id: 'tr_b', name: '乙', source: 'qq' }] } }; win.top = win; win.window = win; win.URL = { createObjectURL: () => 'blob:x' };
const ctx = vm.createContext({ window: win, document: { addEventListener() {} }, localStorage: { getItem: (k) => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }, Math, Date, JSON, Promise, URL: win.URL });
for (const f of ['music-shelf', 'music-local']) vm.runInContext(readFileSync(ROOT + '/os/' + f + '.js', 'utf8'), ctx);
const L = win.WarmthLocalMusic, S = win.WarmthShelf, id = L.idOf('tr_a');
ok(Number.isSafeInteger(id) && L.isLocal(id) && L.isLocal(-id) && !L.isLocal(1901371647) && id === L.idOf('tr_a'), '編號安全、固定、不會跟網易雲撞', id);
ok(new Set(Array.from({ length: 20000 }, (_, i) => L.idOf('tr_' + i.toString(36) + 'x'))).size === 20000, '兩萬首不撞號');
ok(L.list().length === 1 && L.list()[0].id === id, '只列有音檔的歌');
const a = await L.answer('/api/playurl', { id }), b = await L.answer('/api/playurl', { id: id + 1 }), ly = await L.answer('/api/lyric', { id });
ok(a.url === 'blob:x' && !b.url && /找不到/.test(b.message) && /嗨/.test(ly.lrc), '播放位址與歌詞在本機回答；檔案不在就說找不到', [a, b, ly]);
ok(S.like({ id: 5, t: '歌', a: '人' }, true, 'c1').ok && S.isLiked(-5) && S.read().liked[0].by === 'c1', '紅心記得是誰加的');
const li = S.addList('夜裡聽'); S.addTo(li.id, { id: 5, t: '歌' }, 'me');
ok(S.addTo(li.id, { id: 5, t: '歌' }).same && S.read().lists[0].songs.length === 1, '同一首不會加兩次');
store['warmth.music.shelf.v1'] = '{"v":9}'; const w = S.like({ id: 6, t: '歌' }, true);
ok(!w.ok && store['warmth.music.shelf.v1'] === '{"v":9}', '讀不懂的收藏不會被蓋掉', w);
process.exitCode = report() ? 1 : 0;
