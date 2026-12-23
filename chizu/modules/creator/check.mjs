// 一致性檢查（純函式，離線）：只報算得出來的矛盾，不猜。
//   checkWorld({ now 現在是哪一年, people, lore, texts:[{ id, title, text }] }) → [{ key, level:'bad'|'warn', text, hint, ids }]
import { chineseNumber } from '../../nl/index.mjs';
import { mentioned, nameList } from './names.mjs';

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const plain = (t) => String(t || '').replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (m, a, b) => b || a);
/** 出生那年：有寫就用，沒寫就從「現在的年齡」推 */
export const birthOf = (p, now) => num(p.birth) ?? (num(p.age) !== null && num(now) !== null ? num(now) - num(p.age) : null);
const ELDER = { 母親: 14, 父親: 14, 祖母: 28, 祖父: 28, 姊姊: 0, 哥哥: 0 }, YOUNGER = { 孩子: 14, 兒子: 14, 女兒: 14, 妹妹: 0, 弟弟: 0 };

export function checkWorld({ now = null, people = [], lore = [], texts = [] } = {}) {
  const out = [], add = (level, key, text, ids, hint = '') => { if (!out.some((x) => x.key === key)) out.push({ level, key, text, ids, hint }); };
  const by = new Map([...people, ...lore].map((x) => [x.id, x])), born = new Map(people.map((p) => [p.id, birthOf(p, now)])), died = new Map(people.map((p) => [p.id, num(p.died?.year)])), year = num(now);

  for (const p of people) {
    const b = num(p.birth), age = num(p.age), end = died.get(p.id);
    if (b !== null && age !== null && year !== null && end === null && Math.abs(year - b - age) > 1) add('bad', `age:${p.id}`, `${p.title}寫著 ${age} 歲，但 ${b} 年出生、現在是 ${year} 年，應該是 ${year - b} 歲`, [p.id], '改年齡或出生那年');
    if (b !== null && end !== null && end < b) add('bad', `died:${p.id}`, `${p.title}在出生（${b} 年）之前就過世了（${end} 年）`, [p.id]);
    for (const s of p.story || []) {
      const y = num(s.year), a = num(s.age), from = born.get(p.id); if (y === null) continue;
      if (from !== null && y < from) add('bad', `early:${p.id}:${s.id}`, `${p.title}的經歷「${short(s.text)}」在 ${y} 年，可是 ${from} 年才出生`, [p.id]);
      else if (from !== null && a !== null && Math.abs(y - from - a) > 1) add('warn', `past:${p.id}:${s.id}`, `${p.title}的經歷「${short(s.text)}」寫 ${a} 歲，照年份算是 ${y - from} 歲`, [p.id]);
      if (end !== null && y > end && !s.after) add('bad', `ghost:${p.id}:${s.id}`, `${p.title} ${end} 年就過世了，${y} 年的經歷「${short(s.text)}」還有他`, [p.id], '如果是別人的回憶，把這一筆標成「身後」');
    }
    for (const l of p.links || []) {
      const q = by.get(l.to), a = born.get(p.id), c = born.get(l.to); if (!q || a === null || c === null || c === undefined) continue;
      // rel 是「對方是我的誰」：對方是母親，對方就該比我早出生
      if (l.rel in ELDER && a - c < ELDER[l.rel]) add(ELDER[l.rel] ? 'bad' : 'warn', `kin:${p.id}:${l.to}`, `${q.title}是${p.title}的${l.rel}，可是只差 ${a - c} 歲`, [p.id, l.to], '看看哪一個的出生那年寫錯了');
      if (l.rel in YOUNGER && c - a < YOUNGER[l.rel]) add(YOUNGER[l.rel] ? 'bad' : 'warn', `kin:${p.id}:${l.to}`, `${q.title}是${p.title}的${l.rel}，可是只小 ${c - a} 歲`, [p.id, l.to], '看看哪一個的出生那年寫錯了');
    }
  }
  for (const e of lore) {
    const y = num(e.year), to = num(e.until); if (y !== null && to !== null && to < y) add('bad', `span:${e.id}`, `「${e.title}」結束（${to} 年）比開始（${y} 年）早`, [e.id]);
    if (e.type !== 'event' || y === null) continue;
    for (const id of e.people || []) {
      const p = by.get(id); if (!p) continue; const from = born.get(id), end = died.get(id);
      if (end !== null && end !== undefined && y > end) add('bad', `dead:${e.id}:${id}`, `${p.title} ${end} 年已經過世，卻出現在 ${y} 年的「${e.title}」`, [e.id, id]);
      if (from !== null && from !== undefined && y < from) add('bad', `unborn:${e.id}:${id}`, `${p.title} ${from} 年才出生，卻出現在 ${y} 年的「${e.title}」`, [e.id, id]);
    }
    for (const id of [e.parent?.[0], ...(e.groups || [])].filter(Boolean)) { const g = by.get(id), a = num(g?.year), b = num(g?.until); if (g?.type !== 'event' && ((a !== null && y < a) || (b !== null && y > b))) add('warn', `gone:${e.id}:${id}`, `「${e.title}」在 ${y} 年，那時候「${g.title}」${a !== null && y < a ? '還沒出現' : '已經不在了'}`, [e.id, id]); }
  }
  // 同一個名字指到兩樣東西：自動連結會連錯
  const seen = new Map(); for (const x of [...people, ...lore]) for (const n of new Set([x.title, ...(x.aliases || [])].filter(Boolean))) { const k = n.trim().toLowerCase(), other = seen.get(k); if (other && other.id !== x.id) add('warn', `name:${k}`, `「${n}」同時是${other.title === n ? '一個設定' : `「${other.title}」的別名`}和「${x.title}」，名字會連錯`, [other.id, x.id], '換一個別名'); else seen.set(k, x); }
  readTexts({ out, add, by, born, died, year, texts, list: nameList([...people, ...lore]) });
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1));
}
const short = (t) => { const s = plain(t).replace(/\s+/g, ' ').trim(); return [...s].length > 14 ? [...s].slice(0, 14).join('') + '…' : s; };

// 文章裡寫的年齡、連到不存在的名字
function readTexts({ add, by, texts, list }) {
  const people = new Map([...by].filter(([, x]) => !x.type)), titles = new Set(list.map((n) => n.title));
  for (const t of texts) {
    for (const m of String(t.text || '').matchAll(/\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g)) if (!titles.has(m[1].trim())) add('warn', `link:${t.id}:${m[1]}`, `「${t.title}」提到 [[${m[1].trim()}]]，但還沒有這個設定`, [t.id], '建立它，或改成現有的名字');
    for (const s of plain(t.text).split(/[。！？\n]/)) {
      const m = /([0-9]{1,3}|[一二兩三四五六七八九十百]{1,5})\s*歲/.exec(s); if (!m) continue;
      const near = s.slice(Math.max(0, m.index - 14), m.index), who = mentioned(near, list).filter((id) => people.has(id)); if (who.length !== 1 || /時|那年|當年|以前|小時候|多|約|前/.test(near + s.slice(m.index + m[0].length, m.index + m[0].length + 2))) continue;   // 「十歲那年」說的是過去
      const p = people.get(who[0]), says = /^\d/.test(m[1]) ? +m[1] : chineseNumber(m[1]), age = num(p.age); if (age !== null && says !== null && Math.abs(says - age) > 1) add('warn', `text:${t.id}:${p.id}`, `「${t.title}」說${p.title} ${says} 歲，角色資料是 ${age} 歲`, [t.id, p.id]);
    }
  }
}
