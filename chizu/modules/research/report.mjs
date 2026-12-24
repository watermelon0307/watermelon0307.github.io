// 從證據排成報告草稿，也排成心智圖的大綱：每一句後面附來源；沒有來源的句子標出來。純函式，不碰畫面、不用模型，不會多寫資料裡沒有的話。
import { makeCiter, asMd } from './cite/cite.mjs';
import { clashesOf } from './clash.mjs';
import { sortEvents, whenText } from './events.mjs';

const esc = (s) => String(s || '').replace(/([\\*_`[\]~=$])/g, '\\$1'), END = /[。．.！!？?」』”"）)]$/, stop = (s) => (END.test(s) ? s : s + '。'), grams = (s) => { const t = String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), g = new Set(); for (let i = 0; i + 1 < t.length; i++) g.add(t.slice(i, i + 2)); return g; };
export const alike = (a, b) => { const x = grams(a), y = grams(b); if (!x.size || !y.size) return 0; let n = 0; for (const g of y) if (x.has(g)) n++; return n / Math.min(x.size, y.size); };
export const sentences = (s) => String(s || '').match(/[^。！？!?\n]+[。！？!?」』”]*/g)?.map((x) => x.trim()).filter(Boolean) || [];
export const NEED = '還沒有來源';
/** → { blocks:[{ type, content, … }], used:[來源 id], bare:沒有來源的句數, refs:[文字] } */
export function buildReport({ room, sources, evidence, style = 'apa', zhEmph = 'bold', link = (id) => '#/research/s/' + id }) {
  const have = new Set(sources.map((s) => s.id)), ev = evidence.filter((e) => have.has(e.sourceId)), of = (c) => ev.filter((e) => e.claimId === c.id), cells = room.table?.cells || {}, events = sortEvents(room.events || []), used = [], use = (id) => { if (have.has(id) && !used.includes(id)) used.push(id); }; events.forEach((e) => use(e.sourceId)); for (const c of room.claims || []) for (const s of ['for', 'part', 'against']) of(c).filter((e) => e.stance === s).forEach((e) => use(e.sourceId)); Object.values(cells).forEach((c) => use(c.sourceId));
  const c = makeCiter(used.map((id) => sources.find((s) => s.id === id)), { style, zhEmph }), cite = (list) => { const ids = list.filter((x) => used.includes(x.id)); return ids.length ? `[${asMd(c.citeMany(ids)) || ''}](${link(ids[0].id)})` : ''; }, blocks = [], put = (type, content, more) => blocks.push({ type, content, ...more }), flag = (t) => `==${esc(t)}==〔${NEED}〕`; let bare = 0;
  const says = (e) => { const t = e.note ? esc(e.note.replace(/[。.]$/, '')) : `「${esc(e.quote.replace(/[。.]$/, ''))}」`; return `${t}${cite([{ id: e.sourceId, at: e.at }])}。`; };
  if (room.why) { put('heading', '背景', { level: 2 }); room.why.split(/\n{1,}/).filter((x) => x.trim()).forEach((p) => put('paragraph', esc(p.trim()))); }
  if (events.length) { put('heading', '時間軸', { level: 2 }); for (const e of events) { const t = `**${esc(whenText(e))}**　`, from = cite([{ id: e.sourceId, at: e.at }]); if (!from) bare++; put('bullet', t + (from ? `${esc(e.text.replace(/[。.]$/, ''))}${from}。` : flag(stop(e.text)))); } }
  if (room.claims?.length) put('heading', '發現', { level: 2 });
  for (const claim of room.claims || []) {
    const list = of(claim), pick = (s) => list.filter((e) => e.stance === s); put('heading', esc(claim.text), { level: 3 }); if (!list.length) { bare++; put('paragraph', flag(stop(claim.text))); continue; } if (pick('for').length) put('paragraph', pick('for').map(says).join('')); if (pick('part').length) put('paragraph', '部分支持的說法是：' + pick('part').map(says).join('')); if (pick('against').length) put('paragraph', (pick('for').length ? '不過，也有不同的說法：' : '找到的來源並不支持這個說法：') + pick('against').map(says).join(''));
    for (const x of clashesOf(list)) if (x.type === 'number') put('paragraph', `各來源的數字並不一致：${x.items.map((i) => `${esc(i.text)}${cite([{ id: i.sourceId }])}`).join('、')}。`);
  }
  const t = room.table; if (t?.items?.length && t.fields?.length && Object.values(cells).some((x) => x.text)) { put('heading', '比較', { level: 2 }); blocks.push({ type: 'table', content: '', rows: [['', ...t.items.map((i) => esc(i.name))], ...t.fields.filter((f) => t.items.some((i) => cells[i.id + ':' + f.id]?.text)).map((f) => [esc(f.name), ...t.items.map((i) => { const x = cells[i.id + ':' + f.id]; return x?.text ? esc(x.text) + (x.sourceId ? cite([{ id: x.sourceId }]) : '') : ''; })])] }); }
  if (room.conclusion?.trim()) { put('heading', '結論', { level: 2 }); for (const p of room.conclusion.split(/\n+/).filter((x) => x.trim())) put('paragraph', sentences(p).map((s) => { const best = (room.claims || []).map((q) => ({ q, n: alike(s, q.text) })).sort((a, b) => b.n - a.n)[0], from = best?.n >= 0.45 ? of(best.q).filter((e) => e.stance !== 'against') : []; const ids = [...new Set(from.map((e) => e.sourceId))].slice(0, 3); if (!ids.length) { bare++; return flag(s); } return `${esc(s.replace(/[。.]$/, ''))}${cite(ids.map((id) => ({ id })))}。`; }).join('')); }
  const refs = c.list().map((r) => asMd(r.parts, { bold: r.bold })); if (refs.length) { put('heading', '參考書目', { level: 2 }); refs.forEach((r) => put('paragraph', r)); } return { blocks, used, bare, refs };
}
/** 有沒有東西可以排：只寫了背景、什麼都還沒整理，排出來就是一則空的筆記 */
export const hasFindings = (room) => !!(room.claims?.length || room.events?.length || room.conclusion?.trim() || Object.values(room.table?.cells || {}).some((c) => c?.text));

const SIDES = [['for', '支持'], ['part', '部分'], ['against', '反對']], short = (s, n = 60) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };
/** 心智圖的大綱：第一行是中心，往下用兩個空白縮排。nameOf(sourceId) 給出處的短名字 */
export function outlineOf({ room, evidence, nameOf = () => '' }) {
  const out = [short(room.title, 40)], add = (depth, text) => { const t = short(text); if (t) out.push('  '.repeat(depth) + t); }, by = (id) => { const n = id && nameOf(id); return n ? `（${n}）` : ''; }, t = room.table, group = (title, list, each) => { if (!list.length) return; add(1, title); list.forEach(each); };
  group('時間軸', sortEvents(room.events || []), (e) => add(2, `${whenText(e)}：${short(e.text, 40)}${by(e.sourceId)}`));
  group('發現', room.claims || [], (c) => { add(2, c.text); for (const [k, label] of SIDES) for (const e of evidence.filter((x) => x.claimId === c.id && x.stance === k)) add(3, `${label}：${short(e.note || e.quote, 40)}${by(e.sourceId)}`); });
  group('比較', (t?.items || []).filter((i) => t.fields.some((f) => t.cells[`${i.id}:${f.id}`]?.text)), (i) => { add(2, i.name); for (const f of t.fields) add(3, t.cells[`${i.id}:${f.id}`]?.text ? `${f.name}：${short(t.cells[`${i.id}:${f.id}`].text, 40)}` : ''); });
  group('結論', sentences(room.conclusion), (s) => add(2, s)); return out.join('\n');
}
