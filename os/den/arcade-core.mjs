// 二次元小遊戲的題庫、出題、判定、計分。沒有畫面，單人與聊天室共用；測試直接跑這一支。
//   await ready()                              // 載題庫與作品對照表（第一次玩才載）
//   deal('roles', { seed, n, only })           // 同一個 seed 每台裝置出同一組題（聊天室一起玩靠這個）
//   judge(猜的字, 作品編號或 { title, alt })    // 'yes' | 'near' | 'no'
//   dna(items) → { n, parts, labels, facts }   // 成分鑑定：全部是算出來的，每個標籤都說得出理由
// 一定要成立的事：題目自己寫、答案是作品設定；每題都帶出處作品；同一題不會有兩個對的選項。
import { loadWorks, workById, norm, find, works } from './works.mjs';
import { STATES, catName } from './kinds.mjs';

/** 代碼 → [名稱, 一句話, 成績單位, 朋友圈與聊天用的] */
export const GAMES = {
  riddle: { name: '動漫猜謎', sub: '線索一條一條給', unit: '分' }, roles: { name: '角色知識王', sub: '每題 15 秒', unit: '題' }, world: { name: '世界觀競賽', sub: '只考你看過的', unit: '題' },
  scene: { name: '意境猜番', sub: '看畫面猜作品', unit: '題' }, shadow: { name: '剪影猜角色', sub: '看輪廓猜是誰', unit: '題' }, years: { name: '年代挑戰', sub: '排出先後', unit: '部' },
  dna: { name: '成分鑑定', sub: '坑單變成成分表', unit: '' }, type: { name: '推角問卷', sub: '你會喜歡哪種人', unit: '' }, hundred: { name: '百題問答', sub: '寫出興趣報告', unit: '題' }, bingo: { name: '主題賓果', sub: '圈起來，連成線', unit: '條線' }
};
const FILES = { roles: 'quiz-roles', world: 'quiz-world', riddle: 'quiz-riddles', scene: 'quiz-scenes', years: 'quiz-years', shadow: 'quiz-shadows', dna: 'dna-labels', type: 'oshi-quiz', hundred: 'ask-hundred', bingo: 'bingo', swap: 'ask-swap' };
const box = new Map();
/** 一份題庫（{ src, row, rows, … }） */
export const bank = (id) => { if (!box.has(id)) box.set(id, (async () => { const url = new URL('./data/' + FILES[id] + '.json', import.meta.url); if (url.protocol === 'file:') return JSON.parse(await (await import('node:fs/promises')).readFile(url, 'utf8')); const r = await fetch(url); if (!r.ok) throw Object.assign(new Error('題庫載不到，連上網路再試一次。'), { code: 'NET' }); return r.json(); })().catch((e) => { box.delete(id); throw e; })); return box.get(id); };
export const ready = (...ids) => Promise.all([loadWorks(), ...ids.map(bank)]);

/** 固定種子的亂數與洗牌 */
export function rng(seed) { let a = 2166136261; for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function shuffle(list, r = Math.random) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const seed = () => Math.random().toString(36).slice(2, 10);
const title = (id) => workById(id)?.title || id;
const mix = (right, wrong, r) => { const opts = shuffle([right, ...wrong], r); return { opts, a: opts.indexOf(right) }; };

/** 出一組題。only＝只從這些作品出（世界觀競賽）；回傳陣列，題目不重複、同一部作品盡量不連續 */
export async function deal(game, { seed: s = seed(), n = 10, only } = {}) {
  await ready(game); const r = rng(game + s), { rows } = await bank(game);
  if (game === 'roles' || game === 'world') {
    const pool = shuffle(only ? rows.filter((x) => only.includes(x[0])) : rows, r), used = new Map(), first = [], more = [];
    for (const x of pool) { const k = used.get(x[0]) || 0; used.set(x[0], k + 1); (k ? more : first).push(x); }
    return [...first, ...more].slice(0, n).map(([w, q, a, x]) => ({ w, q, ...mix(a, x, r), from: title(w) }));
  }
  if (game === 'scene') return shuffle(rows, r).slice(0, n).map(([q, w, x]) => ({ w, q, ...mix(title(w), x.map(title), r), from: title(w) }));
  if (game === 'shadow') {   // 七成是人物的輪廓，其他是隨身的東西；錯的選項從同一類裡挑
    const [man, its] = [1, 0].map((k) => shuffle(rows.filter((y) => !!y[4] === !!k), r)), k = Math.min(man.length, Math.ceil(n * .7));
    return shuffle([...man.slice(0, k), ...its.slice(0, n - k)], r).map(([who, w, what, art, body]) => ({ w, art, what, body: !!body, ...mix(who, shuffle((body ? man : its).filter((y) => y[0] !== who), r).slice(0, 3).map((y) => y[0]), r), from: title(w) }));
  }
  if (game === 'riddle') return shuffle(rows, r).slice(0, n).map(([w, clues]) => ({ w, clues, answer: title(w), from: title(w) }));
  if (game === 'years') return shuffle(rows, r).slice(0, n).map((id) => { const w = workById(id); return { w: id, title: w.title, cat: w.cat, year: w.year }; });
  throw new Error('沒有這個遊戲');
}

// ---------- 從坑單或共同作品出題：線索都是事實，照規則產生，不花錢 ----------
const CJK = /[\u3400-\u9fff]/u;
/** 作品 { title, year, cat, sub, topic } → 由難到易的線索；資料太少回 null */
export function clues(it) {
  const hit = it.work ? workById(it.work) : find(it.title, it.cat)?.work, w = { ...hit, ...Object.fromEntries(Object.entries(it).filter(([, v]) => v)) }, out = [], name = hit?.title || it.title, chars = [...name.replace(/[\s「」『』《》【】（）()・:：！!？?。，,.～~\-－☆★×△]/gu, '')];
  if (w.year) out.push('年代是 ' + Math.floor(w.year / 10) * 10 + ' 年代'); if (w.topic) out.push('題材是' + w.topic); if (w.cat) { const t = (w.sub && w.cat !== 'film' && w.sub !== '其他' ? w.sub + ' ' : '') + catName(w.cat); out.push('它是' + (/^[A-Za-z]/.test(t) ? ' ' : '') + t); } if (w.year) out.push(w.year + ' 年推出');
  if (chars.length > 1) { out.push('名稱去掉符號有 ' + chars.length + ' 個字'); out.push((CJK.test(chars[0]) ? '第一個字是「' : '開頭是「') + chars[0] + '」'); }
  return out.length < 4 ? null : { w: hit?.id || '', title: name, answer: name, alt: hit ? [it.title] : [], clues: out.slice(-5), from: name };
}

const lev = (a, b) => { const x = [...a], y = [...b]; if (Math.abs(x.length - y.length) > 1) return 9; let p = y.map((_, i) => i + 1); p.unshift(0); for (let i = 1; i <= x.length; i++) { const c = [i]; for (let j = 1; j <= y.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); p = c; } return p[y.length]; };
/** 猜得對不對。同系列的別部、只寫了一半是 near */
export function judge(guess, of) {
  const g = norm(guess); if (!g) return 'no';
  const w = typeof of === 'string' ? workById(of) : of.w ? workById(of.w) : null, names = [...new Set([...(w ? [w.title, w.ja, w.en, ...w.alt] : []), ...(typeof of === 'object' ? [of.title, of.answer, ...(of.alt || [])] : [])].filter(Boolean).flatMap((x) => [x, x.split(/[～~:：【\-－]/u)[0]]).map(norm).filter((x) => x.length > 1))];
  if (names.includes(g)) return 'yes';
  if (g.length >= 4 && names.some((x) => x.length >= 4 && !/\d/.test(x + g) && lev(x, g) <= 1)) return 'yes';
  const other = find(guess)?.work; if (w?.series && other && other.series === w.series) return 'near';
  return g.length >= 2 && names.some((x) => x.includes(g) && g.length * 2 >= x.length || g.includes(x) && x.length > 2) ? 'near' : 'no';
}

// ---------- 年代 ----------
/** 放進時間線 line（已照年份排好）的第 at 個空隙對不對；同一年放兩邊都算對 */
export const fits = (line, at, card) => (at === 0 || line[at - 1].year <= card.year) && (at === line.length || line[at].year >= card.year);
export const slot = (line, card) => { let i = 0; while (i < line.length && line[i].year <= card.year) i++; return i; };

// ---------- 賓果 ----------
/** marks：25 個 0/1（中間那格固定是 1）→ 連成的線（每條是五個格子編號） */
export function lines(m) {
  const all = []; for (let i = 0; i < 5; i++) { all.push([0, 1, 2, 3, 4].map((x) => i * 5 + x)); all.push([0, 1, 2, 3, 4].map((x) => x * 5 + i)); } all.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return all.filter((l) => l.every((i) => m[i]));
}

// ---------- 成分鑑定 ----------
const STATE = Object.fromEntries(STATES), LIVE = new Set(['done', 'doing', 'hold', 'again', 'in', 'fade', 'want', 'drop', 'out']), SEEN = new Set(['done', 'doing', 'hold', 'again', 'in', 'fade']);
// 題材很細（校園戀愛、奇幻戰鬥…），成分表上歸成十幾種；一個題材可以算進兩種，各一半
const FAMILY = [['異世界', /異世界|虛擬遊戲/], ['魔法少女', /魔法少女/], ['推理懸疑', /推理|懸疑|犯罪/], ['黑暗', /黑暗|復仇|末日|生存/], ['恐怖怪談', /恐怖|怪談|靈異|驚悚|怪異|吸血鬼/], ['機器人', /機器人$|機甲/], ['科幻', /科幻|賽博/], ['運動', /運動|賽車|競技|格鬥|棋/], ['音樂偶像', /音樂|樂團|偶像|歌曲|歌姬|音遊|街機/], ['戀愛', /戀愛|愛情|乙女|百合|BL/], ['校園青春', /校園|青春|學園/], ['喜劇', /喜劇|搞笑/], ['日常療癒', /日常|治癒|療癒|家庭|家族|料理/], ['奇幻', /奇幻|冒險|魔法$|魔術/], ['歷史古風', /歷史|時代劇|武俠|仙俠|古風/], ['熱血戰鬥', /戰鬥|動作|英雄|異能/], ['心理', /心理|人生/]];
export const family = (topic) => { const t = String(topic || ''), hit = FAMILY.filter((f) => f[1].test(t)).map((f) => f[0]); return hit.length ? hit.slice(0, 2) : t ? ['其他'] : []; };
const how = { topic: (k, n) => '題材有「' + k.split(',').join('、') + '」的作品達到 ' + n + ' 部', cat: (k, n) => k.split(',').map(catName).join('、') + '有 ' + n + ' 部以上', catpct: (k, n) => k.split(',').map(catName).join('、') + '佔了 ' + n + '% 以上', sub: (k, n) => k + '有 ' + n + ' 部以上', era: (k, n) => (k.startsWith('0-') ? k.slice(2) + ' 年以前' : k.endsWith('2099') ? k.slice(0, 4) + ' 年以後' : k.replace('-', '–') + ' 年') + '的作品有 ' + n + ' 部以上', span: (_, n) => '最早和最新的作品差了 ' + n + ' 年以上', state: (k, n) => '標成' + k.split(',').map((x) => '「' + STATE[x] + '」').join('或') + '的有 ' + n + ' 部以上', donepct: (_, n) => '看過的作品裡，' + n + '% 以上都看完了', low: (_, n) => '平均分數在 ' + n + ' 分以下', high: (_, n) => '平均分數在 ' + n + ' 分以上', series: (_, n) => '同一個系列收了 ' + n + ' 部以上', total: (_, n) => '坑單裡有 ' + n + ' 部以上', few: (_, n) => '坑單還不到 ' + n + ' 部' };
/** items：坑單的作品 [{ title, cat, sub, topic, state, year, score, series }]；rows：dna-labels 的規則 */
export function dna(items, rows) {
  const all = items.filter((x) => x.title && LIVE.has(x.state)), n = all.length, sum = new Map(); let tagged = 0;
  for (const x of all) { const f = family(x.topic); if (!f.length || x.state === 'drop' || x.state === 'out') continue; tagged++; for (const k of f) sum.set(k, (sum.get(k) || 0) + 1 / f.length); }
  let parts = [...sum].sort((a, b) => b[1] - a[1]); const tail = parts.filter((p, i) => i >= 6 || p[0] === '其他' || p[1] / tagged < .03), rest = tail.reduce((s, p) => s + p[1], 0); parts = parts.filter((p) => !tail.includes(p)); if (rest) parts.push(['其他', rest]);
  // 四捨五入之後要剛好 100：餘數給小數最大的
  const raw = parts.map((p) => p[1] / tagged * 100), pct = raw.map(Math.floor); let left = 100 - pct.reduce((a, b) => a + b, 0); if (tagged) for (const [i] of raw.map((v, i) => [i, v - pct[i]]).sort((a, b) => b[1] - a[1])) { if (left-- <= 0) break; pct[i]++; }
  const years = all.map((x) => +x.year).filter((y) => y > 1900), scores = all.map((x) => x.score).filter((x) => typeof x === 'number'), seen = all.filter((x) => SEEN.has(x.state)), done = seen.filter((x) => x.state === 'done' || x.state === 'again'), series = new Map(); for (const x of all) { const s = x.series || find(x.title, x.cat)?.work?.series; if (s) series.set(s, (series.get(s) || 0) + 1); }
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null, inCats = (k) => all.filter((x) => k.split(',').includes(x.cat)).length;
  const value = { topic: (k) => { const ks = k.split(','); return all.filter((x) => ks.some((t) => String(x.topic || '').includes(t))).length; }, cat: inCats, catpct: (k) => (n >= 10 ? inCats(k) / n * 100 : 0), sub: (k) => all.filter((x) => x.sub === k).length, era: (k) => { const [a, b] = k.split('-').map(Number); return years.filter((y) => y >= a && y <= b).length; }, span: () => (years.length > 1 ? Math.max(...years) - Math.min(...years) : 0), state: (k) => all.filter((x) => k.split(',').includes(x.state)).length, donepct: () => (seen.length >= 10 ? done.length / seen.length * 100 : 0), low: (_, m) => (scores.length >= 5 && avg <= m ? m : 0), high: (_, m) => (scores.length >= 5 && avg >= m ? m : 0), series: () => Math.max(0, ...series.values()), total: () => n, few: (_, m) => (n && n < m ? m : 0) };
  const labels = rows.map(([name, kind, key, min]) => ({ name, why: how[kind](key, min), over: value[kind](key, min) / min })).filter((x) => x.over >= 1 && Number.isFinite(x.over)).sort((a, b) => b.over - a.over);
  return { n, tagged, parts: parts.map((p, i) => [p[0], pct[i]]).filter((p) => p[1] > 0), labels, facts: { done: done.length, want: all.filter((x) => x.state === 'want').length, avg, from: years.length ? Math.min(...years) : 0, to: years.length ? Math.max(...years) : 0 } };
}

// ---------- 百題：個人興趣報告 ----------
const LINES = [['第一名', /^人生第一名/], ['最推', /^現在最推/], ['入坑作', /開始掉進二次元/], ['想去', /去一個作品的世界/], ['期待', /最期待的新作/]], cut = (t) => String(t).split(/[\n、，,;；。！!？?]|\s{2,}/).map((x) => x.trim()).filter(Boolean);
/** a：{ 題號: 答案 }、q：題目 → [[標題, 內容]…]。只從寫下來的字整理：題材來自自己寫的題材與認得出的作品，不認得的照原文放 */
export function interest(a, q) {
  const hit = new Map(), sum = new Map(), out = [], add = (t, n) => family(t).forEach((k) => k !== '其他' && sum.set(k, (sum.get(k) || 0) + n)), say = (re) => q.flatMap((x, i) => (re.test(x[1]) && a[i]?.trim() && !/^(不知道|沒有|還沒有?|無|都可以|[\p{P}\p{S}\s]*)$/u.test(a[i].trim()) ? [a[i].trim().split('\n')[0]] : []));
  q.forEach((x, i) => { if (a[i]?.trim() && /作品|看什麼|動畫|漫畫|遊戲|電影版|哪一部/.test(x[1])) for (const s of [a[i], ...cut(a[i])]) { const w = find(s)?.work; if (w) hit.set(w.id, w); } });
  for (const w of hit.values()) add(w.topic, 1); for (const t of say(/^喜歡的題材/)) cut(t).forEach((x) => add(x, 2));
  const top = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4).map((x) => x[0]), names = [...hit.values()].map((w) => w.title);
  if (top.length) out.push(['題材', top.join('、')]); for (const [k, re] of LINES) { const t = [...new Set(say(re))].join('、'); if (t) out.push([k, t]); }
  if (names.length > 1) out.push(['提到', names.slice(0, 5).join('、') + (names.length > 5 ? ' 等 ' + names.length + ' 部' : '')]); return out;
}

/** 推角問卷：十二個 0/1 → 四軸各看多數（每軸三題，不會平手） */
export const typeOf = (picks, rows) => { const s = [0, 0, 0, 0]; picks.forEach((p, i) => { s[rows[i][3]] += p ? 1 : -1; }); return s.map((x) => (x > 0 ? 1 : 0)).join(''); };
export { works, workById, norm };
