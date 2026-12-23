// 小應用的算法：日子、抽籤、思考、心情、字體檔、網址與個資提醒。不開瀏覽器
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
console.error = () => {};                                                          // 這裡沒有資料庫，會改用暫存並提醒一次
const M = '../../chizu/modules/', [{ store }, , { canShareWithAI }, { contrast }] = await Promise.all(['store', 'kinds', 'registry', 'color'].map((x) => import(`../../chizu/core/${x}.mjs`)));
const T = await import('../../chizu/core/time.mjs');
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));             // 同步用的廣播頻道會讓程式停不下來

test('倒數：每年一次、2 月 29 日、農曆、從那天起第幾天', async () => {
  const { look, nextDate } = await import(M + 'countdown/days.mjs'), leap = { mode: 'yearly', date: '2024-02-29' }, moon = { mode: 'yearly', date: '2025-10-06', lunar: { year: 2025, month: 8, day: 15 } };
  assert.equal(nextDate(leap, '2026-03-01'), '2027-02-28'); assert.equal(nextDate(leap, '2028-02-01'), '2028-02-29'); assert.equal(nextDate(moon, '2026-01-01'), '2026-09-25'); assert.equal(look(moon, '2026-09-25').dir, 'today');
  assert.deepEqual(look({ mode: 'until', date: '2026-12-31' }, '2026-12-23'), { dir: 'left', days: 8, target: '2026-12-31', years: null }); assert.equal(look({ mode: 'since', date: '2026-01-01', first: true }, '2026-01-10').days, 10); assert.equal(look({ mode: 'until', date: '2026-01-01' }, '2026-01-10').dir, 'past');
});

test('靈感瓶：越久沒見到的越容易被搖出來，剛抽過的先不出現', async () => {
  const { pick } = await import(M + 'bottle/draw.mjs'), now = Date.parse('2026-12-23'), ago = (d) => new Date(now - d * 864e5).toISOString(), list = [{ id: 'a', createdAt: ago(300) }, { id: 'b', createdAt: ago(2) }, { id: 'c', createdAt: ago(400), drawnAt: ago(1), draws: 3 }], hit = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 100; i++) hit[pick(list, { now, rnd: () => i / 100 }).id]++; assert.ok(hit.a > 90, JSON.stringify(hit)); assert.equal(pick(list, { now, not: ['a', 'c'] }).id, 'b'); assert.equal(pick([list[1]], { now, not: ['b'] }).id, 'b', '只有一張時還是抽得到'); assert.equal(pick([], { now }), null);
});

test('思考室：下一題會接著上一題的回答問；收成筆記後看得到問題與回答', async () => {
  const W = await import(M + 'thinking/ways.mjs'), t = W.begin('一直拖稿', 'why5'); assert.match(W.questionAt(t, 0), /一直拖稿/); t.steps[0].a = '因為不知道從哪裡開始'; assert.match(W.questionAt(t, 1), /那為什麼「不知道從哪裡開始」/);
  store.update(t.id, { steps: t.steps, gist: '先寫最爛的第一版' }); const n = W.toNote(store.peek(t.id)); assert.deepEqual(n.blocks.map((b) => b.type), ['callout', 'heading', 'paragraph']); assert.equal(store.peek(t.id).noteId, n.id); assert.equal(n.links[0].to, t.id);
  let rows = W.treeOf('甲\n乙'); rows = W.plant(rows, 0, '甲一'); assert.equal(W.treeText(rows), '甲\n  甲一\n乙'); assert.equal(W.treeText(W.prune(rows, 0)), '乙');
});

test('心情盒：連續三天低落才問一次，按過先不用就安靜；芝芝預設讀不到', async () => {
  const D = await import(M + 'mood/data.mjs'), day = (n) => T.addDays(T.today(), -n); assert.throws(() => D.addMood(6), /1 到 5/); assert.throws(() => D.addMood(3, { date: day(-1) }), /還沒到/);
  const [a, b, c] = [1, 2, 3].map((n) => D.addMood(n === 2 ? 1 : 2, { date: day(n) })); assert.equal(D.lowDays(D.allMoods()), 3); assert.equal(D.shouldAsk(D.allMoods()), true); assert.equal(canShareWithAI(a), false); assert.ok(b && c);
  D.addMood(4, { date: day(2) }); assert.equal(D.lowDays(D.allMoods()), 1, '同一天有好一點的，就不算連續'); store.remove([D.allMoods().find((m) => m.value === 4).id]); D.stayQuiet(); assert.equal(D.shouldAsk(D.allMoods()), false);
});

// 做一個最小的字體檔：只有名稱、字元表、粗細
const u16 = (...v) => v.flatMap((n) => [(n >> 8) & 255, n & 255]), u32 = (n) => [...u16(n >>> 16), ...u16(n & 65535)];
function tinyFont(name, chars) {
  const codes = [...chars].map((c) => c.codePointAt(0)).sort((x, y) => x - y), seg = [...codes.map((c, i) => [c, i + 1]), [0xffff, 0]], n = seg.length, fmt4 = [...u16(4, 16 + n * 8, 0, n * 2, 0, 0, 0), ...seg.flatMap(([c]) => u16(c)), 0, 0, ...seg.flatMap(([c]) => u16(c)), ...seg.flatMap(([c, g]) => u16(c === 0xffff ? 1 : (g - c) & 65535)), ...seg.flatMap(() => u16(0))];
  const text = u16(...[...name].map((c) => c.charCodeAt(0))), names = [...u16(0, 2, 30), ...u16(3, 1, 0x404, 1, text.length, 0), ...u16(3, 1, 0x409, 1, text.length, 0), ...text], os2 = [...u16(4, 500, 700, 5, 0), ...new Array(86).fill(0)], tables = [['OS/2', os2], ['cmap', [...u16(0, 1, 3, 1), ...u32(12), ...fmt4]], ['fvar', [...u16(1, 0, 16, 2, 1, 20, 0, 8), ...[...'wght'].map((c) => c.charCodeAt(0)), ...u16(100, 0, 400, 0, 900, 0, 0, 1)]], ['name', names]];
  let at = 12 + tables.length * 16; const dir = [], body = []; for (const [tag, d] of tables) { while (d.length % 4) d.push(0); dir.push(...[...tag].map((c) => c.charCodeAt(0)), ...u32(0), ...u32(at), ...u32(d.length)); body.push(...d); at += d.length; }
  return new Uint8Array([...u32(0x00010000), ...u16(tables.length, 0, 0, 0), ...dir, ...body]);
}
test('字體庫：讀得出名稱、粗細、有哪些字；不是字體的檔案說清楚', async () => {
  const { readFont } = await import(M + 'fonts/sfnt.mjs'), { missingIn } = await import(M + 'fonts/glyphs.mjs'), f = readFont(tinyFont('起司體', '今天風A')); assert.equal(f.family, '起司體'); assert.equal(f.weight, 700); assert.deepEqual(f.axes.map((a) => [a.tag, a.min, a.max]), [['wght', 100, 900]]); const has = (cp) => (f.glyphs.has ? f.glyphs.has(cp) : false); assert.deepEqual(missingIn('今天的風 A', has), ['的']);
  assert.throws(() => readFont(new TextEncoder().encode('hello world, not a font')), /不是字體檔/); assert.throws(() => readFont(tinyFont('壞', '今').slice(0, 40)), /壞掉|不完整/);
});

test('個人網站：網址用英數、不重複；像個資的會提醒；每一組配色都讀得清楚', async () => {
  const D = await import(M + 'site/data.mjs'), { privateBits } = await import(M + 'site/check.mjs'), { colorsFor } = await import(M + 'site/build.mjs'), { DESIGNS } = await import(M + 'site/design/index.mjs'), used = new Set();
  assert.deepEqual(['Hello, World!', 'hello world', '慢慢走', '慢慢走', 'A 罩'].map((t) => D.slugFor(t, '2026-12-10T10:00:00', used)), ['hello-world', 'hello-world-2', '2026-12-10', '2026-12-10-2', '2026-12-10-3']);
  assert.deepEqual(privateBits('打 0912-345-678 或寄 me@a.tw', 'me@a.tw'), ['電話號碼']); assert.deepEqual(privateBits('台北市信義區松仁路 7 號'), ['住址']); assert.deepEqual(privateBits('A123456789，卡號 4111 1111 1111 1111'), ['身分證字號', '卡號']); assert.deepEqual(privateBits('2026 年走了 12345 步，看了 3 本書，第 1234567890123 號展品'), []);
  for (const d of DESIGNS) for (const accent of [null, '#ffee00', '#112233']) for (const p of d.palettes) { const c = colorsFor({ design: d.id, palette: p.id, accent }); assert.ok(contrast(c.ink, c.bg) > 7, `${d.id} ${p.id}`); assert.ok(contrast(c.sub, c.bg) > 4.4 && contrast(c.accText, c.bg) > 4.4, `${d.id} ${p.id} ${accent}`); }
});
