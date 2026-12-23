// 二次元小遊戲：題庫格式與出處、出題、答案判定、年代先後、賓果連線、成分鑑定的規則。純資料，不需要資料庫。
import { strict as assert } from 'node:assert'
import { bank, ready, deal, judge, clues, fits, slot, lines, dna, typeOf, interest, family, GAMES, workById, norm } from '../../os/den/arcade-core.mjs'

const ok = (t) => console.log('✓ ' + t), id = (w) => assert.ok(workById(w), '作品庫沒有 ' + w)
await ready('roles', 'world', 'riddle', 'scene', 'years', 'shadow', 'dna', 'type', 'hundred', 'bingo', 'swap')
const rows = async (k) => (await bank(k)).rows, text = (t, min, max) => { assert.equal(typeof t, 'string'); assert.ok([...t].length >= min && [...t].length <= max, t) }

let facts = 0
for (const k of ['roles', 'world']) { const seen = new Set(); for (const [w, q, a, x] of await rows(k)) { id(w); text(q, 6, 40); assert.ok(/[？?]$/.test(q), q); text(a, 1, 20); assert.equal(x.length, 3, q); assert.equal(new Set([a, ...x].map(norm)).size, 4, '選項重複：' + q); assert.ok(a.length < 2 || !norm(q).includes(norm(a)), '題目裡就有答案：' + q); assert.ok(!seen.has(q), q); seen.add(q); facts++ } }
for (const [w, c] of await rows('riddle')) { id(w); assert.equal(c.length, 4); const t = workById(w); c.forEach((x) => { text(x, 2, 40); for (const n of [t.title, t.ja, ...t.alt]) assert.ok(norm(n).length < 3 || !norm(x).includes(norm(n)), w + ' 的線索寫出了名字：' + x) }); facts++ }
for (const [t, w, x] of await rows('scene')) { id(w); x.forEach(id); text(t, 12, 60); assert.equal(new Set([w, ...x]).size, 4, t); assert.ok(!norm(t).includes(norm(workById(w).title)), t); facts++ }
const years = await rows('years'); assert.equal(new Set(years).size, years.length); for (const w of years) { id(w); const y = workById(w).year; assert.ok(y > 1950 && y < 2030, w); facts++ }
const shade = await rows('shadow'), men = new Set(shade.filter((x) => x[4]).map((x) => x[0])); assert.ok(shade.length >= 40 && men.size >= 24); for (const q of await deal('shadow', { seed: 'men' })) { assert.equal(q.body, men.has(q.opts[q.a])); assert.ok(q.opts.every((x) => men.has(x) === q.body), '錯的選項要跟答案同一類'); } assert.equal((await deal('shadow', { seed: 'men' })).filter((q) => q.body).length, 7); assert.equal(new Set(shade.map((x) => x[0])).size, shade.length); for (const [who, w, what, art] of shade) { id(w); text(who, 2, 10); text(what, 2, 12); assert.ok(art.length && art.every((d) => /^M[\d\s.,a-zA-Z-]+$/.test(d) && !/NaN/.test(d)), who); facts++ }
assert.ok(facts >= 300, '知識題要三百以上'); ok('知識題 ' + facts + ' 題，每題都有出處作品、答案不重複、線索沒有說溜嘴')
const swap = await rows('swap'), hundred = await rows('hundred'); assert.equal(swap.length, 80); assert.equal(hundred.length, 100); for (const l of [swap, hundred]) { assert.equal(new Set(l.map((x) => x[1])).size, l.length); l.forEach((x) => text(x[1], 5, 40)) }
for (const [t, c] of await rows('bingo')) { text(t, 3, 8); assert.ok(c.length >= 24, t); assert.equal(new Set(c).size, c.length); c.forEach((x) => text(x, 2, 14)) } ok('交換問題 80 題、百題 100 題、賓果五個主題')

// 同一個種子每台裝置一樣；答案位置對得上；沒有兩個對的
for (const k of ['roles', 'world', 'scene', 'shadow', 'riddle', 'years']) { const a = await deal(k, { seed: 'abc' }), b = await deal(k, { seed: 'abc' }), c = await deal(k, { seed: 'xyz' }); assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.equal(a.length, 10); if (a[0].opts) for (const q of a) { assert.equal(q.opts.length, 4); assert.equal(new Set(q.opts).size, 4) } }
const only = await deal('world', { seed: 's', only: ['eva', 'aot'], n: 10 }); assert.ok(only.length > 2 && only.length < 10 && only.every((q) => ['eva', 'aot'].includes(q.w)))
const bankOf = new Map((await rows('roles')).map((x) => [x[1], x[2]])); for (const q of await deal('roles', { seed: 'z', n: 60 })) assert.equal(q.opts[q.a], bankOf.get(q.q)); ok('同一個種子出同一組題；選了作品就只考那幾部')

// 判定
for (const [g, w, r] of [['孤獨搖滾', 'bocchi', 'yes'], ['孤独摇滚！', 'bocchi', 'yes'], ['ぼっち・ざ・ろっく！', 'bocchi', 'yes'], ['進撃の巨人', 'aot', 'yes'], ['Attack on Titan', 'aot', 'yes'], ['葬送的芙莉連', 'frieren', 'yes'], ['芙莉蓮', 'frieren', 'near'], ['冰菓', 'frieren', 'no'], ['', 'aot', 'no'], ['　', 'aot', 'no'], ['的', 'frieren', 'no']]) { const got = judge(g, w); assert.ok(got === r || (r === 'near' && got === 'yes'), g + ' → ' + got) }
assert.equal(judge('自己加的作品', { title: '自己加的作品' }), 'yes'); assert.equal(judge('別的', { title: '自己加的作品' }), 'no')
for (const [w] of await rows('riddle')) for (const [v] of await rows('riddle')) if (w !== v) assert.notEqual(judge(workById(v).title, w), 'yes', w + ' / ' + v)
const c = clues({ title: '孤獨搖滾！', cat: 'anime', topic: '音樂' }); assert.ok(c.clues.length >= 4 && c.clues.some((x) => x.includes('2022'))); assert.ok(c.clues.every((x) => !x.includes('孤獨搖滾'))); assert.equal(clues({ title: '只有名字' }), null, '資料太少不出題')
ok('猜測：繁簡日英都認得、錯一個字也算、只對一半會提示、別部不會算對；坑單出題只用事實')

// 年代、賓果
const L = [{ year: 1995 }, { year: 2006 }, { year: 2006 }, { year: 2011 }]; assert.ok(fits(L, 0, { year: 1990 })); assert.ok(!fits(L, 1, { year: 1990 })); for (const i of [1, 2, 3]) assert.ok(fits(L, i, { year: 2006 })); assert.ok(fits(L, 4, { year: 2011 })); assert.equal(slot(L, { year: 2000 }), 1); assert.equal(slot(L, { year: 2030 }), 4); for (let y = 1980; y < 2030; y++) assert.ok(fits(L, slot(L, { year: y }), { year: y }))
const m = Array(25).fill(0); m[12] = 1; assert.equal(lines(m).length, 0); [0, 6, 18, 24].forEach((i) => { m[i] = 1 }); assert.equal(lines(m).length, 1); [10, 11, 13, 14].forEach((i) => { m[i] = 1 }); assert.equal(lines(m).length, 2); assert.equal(lines(Array(25).fill(1)).length, 12); ok('同一年放兩邊都算對；賓果橫、直、斜')

// 成分鑑定
const labels = await rows('dna'); assert.ok(labels.length >= 50); assert.equal(new Set(labels.map((x) => x[0])).size, labels.length)
const it = (topic, state = 'done', more) => ({ title: 'x' + Math.random(), cat: 'anime', topic, state, year: 2012, ...more }), many = [...Array(6).fill('異世界'), ...Array(3).fill('校園戀愛'), '推理', '不認得的'].map((t) => it(t))
let d = dna(many, labels); assert.equal(d.parts.reduce((s, p) => s + p[1], 0), 100); assert.equal(d.parts[0][0], '異世界'); assert.ok(d.labels.some((x) => x.name === '異世界常駐居民' && x.why.includes('5 部')))
for (const n of [3, 7, 11, 13]) assert.equal(dna(Array.from({ length: n }, (_, i) => it(['奇幻', '科幻', '運動', '推理', '喜劇', '日常', '音樂', '歷史'][i % 8])), labels).parts.reduce((s, p) => s + p[1], 0), 100, n + ' 部加起來要是 100')
d = dna([], labels); assert.deepEqual([d.n, d.parts, d.labels, d.facts.avg], [0, [], [], null]); d = dna([it('奇幻', 'wait'), it('奇幻', 'heard')], labels); assert.equal(d.n, 0, '待確認與只是聽過不算')
const every = labels.map(([name, kind, key, min]) => { const n = Math.max(min, 10), mk = { topic: () => Array.from({ length: min }, () => it(key.split(',')[0])), cat: () => Array.from({ length: min }, () => it('', 'done', { cat: key.split(',')[0] })), catpct: () => Array.from({ length: 12 }, () => it('')), sub: () => Array.from({ length: min }, () => it('', 'done', { cat: 'game', sub: key })), era: () => Array.from({ length: min }, () => it('', 'done', { year: Math.max(1990, +key.split('-')[0]) })), span: () => [it('', 'done', { year: 1980 }), it('', 'done', { year: 2020 })], state: () => Array.from({ length: min }, () => it('', key.split(',')[0])), donepct: () => Array.from({ length: 12 }, () => it('')), low: () => Array.from({ length: 5 }, () => it('', 'done', { score: 40 })), high: () => Array.from({ length: 5 }, () => it('', 'done', { score: 95 })), series: () => Array.from({ length: min }, () => it('', 'done', { series: 's' })), total: () => Array.from({ length: n }, () => it('')), few: () => [it('')] }[kind](), got = dna(mk, labels).labels.find((x) => x.name === name); assert.ok(got, '這個標籤永遠拿不到：' + name); assert.ok(got.why && !/undefined/.test(got.why), name); return got })
assert.equal(every.length, labels.length); assert.deepEqual(family('校園戀愛'), ['戀愛', '校園青春']); ok(labels.length + ' 個成分標籤都拿得到、都說得出理由；比例加起來剛好 100')

// 百題的興趣報告：只從寫下來的字整理；名字題寫的「小圓」不會被當成作品；空的、只寫「不知道」就沒有那一行
{ const at = (re) => hundred.findIndex((x) => re.test(x[1])), a = { [at(/大家怎麼叫你/)]: '小圓', [at(/第一名的動畫/)]: '葬送的芙莉蓮', [at(/看過最多次/)]: '《CLANNAD》，看了四次', [at(/最推的角色/)]: '芙莉蓮', [at(/喜歡的題材/)]: '奇幻、推理', [at(/最期待的新作/)]: '不知道' }, r = Object.fromEntries(interest(a, hundred));
assert.match(r['題材'], /^奇幻、/); assert.ok(r['題材'].includes('推理懸疑')); assert.equal(r['第一名'], '葬送的芙莉蓮'); assert.equal(r['最推'], '芙莉蓮'); assert.equal(r['提到'], '葬送的芙莉蓮、CLANNAD'); assert.ok(!('期待' in r) && !JSON.stringify(r).includes('小圓')); assert.deepEqual(interest({}, hundred), []); ok('百題的興趣報告：題材、第一名、最推、提到的作品都從答案來') }

const T = await bank('type'); assert.equal(Object.keys(T.types).length, 16); assert.equal(T.rows.length, 12); for (let a = 0; a < 4; a++) assert.equal(T.rows.filter((x) => x[3] === a).length, 3); const hit = new Set(); for (let i = 0; i < 4096; i++) hit.add(typeOf([...Array(12)].map((_, j) => (i >> j) & 1), T.rows)); assert.equal(hit.size, 16); assert.equal(Object.keys(GAMES).length, 10); ok('推角問卷十六種結果都走得到')
