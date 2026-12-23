// 接力小說的計算：哪一段接哪一段、現在讀的是哪一條、輪到誰、章節、字數、存成文字。不碰畫面，Node 可以直接測。
//   一段＝part：body 內容、title 章名（有章名＝從這裡開始新的一章）、data.prev 接在哪一段後面；同一個 prev 有兩段以上＝同一段的不同寫法。
/** 不算空白的字數 */
export const count = (t) => [...String(t || '').replace(/\s/g, '')].length;
const votes = (p) => p.marks.filter((m) => m.k === 'pick').length;

/** 整理成一棵樹：Map(上一段的 id 或 '' → [寫法…])。上一段被刪掉的，接回它之前最近的一段，故事才不會斷 */
export function tree(parts) {
  const all = [...parts].sort((a, b) => a.made - b.made || (a.id < b.id ? -1 : 1)), at = new Map(all.map((p, i) => [p.id, i])), kids = new Map();
  all.forEach((p, i) => { let k = p.data.prev || ''; if (k && !(at.has(k) && at.get(k) < i)) k = i ? all[i - 1].id : ''; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(p); });
  return kids;
}
/** 現在讀的這一條：[{ p, alts:[同一個位置的所有寫法], i }]。chose：自己翻到哪一個（位置 → id）；沒翻過就看最多人選的，一樣多看先寫的 */
export function path(parts, chose = {}) {
  const kids = tree(parts), out = []; let k = '';
  for (let l = kids.get(k); l?.length && out.length <= parts.length; l = kids.get(k)) {
    let i = l.findIndex((p) => p.id === chose[k]); if (i < 0) { i = 0; l.forEach((p, n) => { if (votes(p) > votes(l[i])) i = n; }); }
    out.push({ p: l[i], alts: l, i, at: k }); k = l[i].id;
  }
  return out;
}
/** 接在 last 後面輪到誰；沒有約定輪流、或輪不下去（名單剩一個人）就是 null。跟伺服器 warmth_link__cowrite_next 同一套規則 */
export function next(work, last, here) {
  const who = (work.data.order === 'turn' && work.data.who || []).filter((p) => here.includes(p)); if (who.length < 2 || !last) return null;
  const t = work.data.turn; if (t?.at === last.id && who.includes(t.p)) return t.p;
  const i = who.indexOf(last.author); return i < 0 ? null : who[(i + 1) % who.length];
}
const CN = '零一二三四五六七八九';
export const cn = (n) => (n < 10 ? CN[n] : n < 20 ? '十' + (n % 10 ? CN[n % 10] : '') : n < 100 ? CN[n / 10 | 0] + '十' + (n % 10 ? CN[n % 10] : '') : String(n));
/** [{ no, title, from }]；一個章名都沒有就是空的 */
export const chapters = (line) => { const out = []; line.forEach((x, i) => { if (x.p.title) out.push({ no: out.length + 1, title: x.p.title, from: i, id: x.p.id }); }); return out; };
export const paras = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);

/** 存成純文字或 Markdown。by：[名字…] */
export function text(work, line, by, md = false) {
  const esc = (t) => (md ? t.replace(/([\\`*_[\]<>#])/g, '\\$1') : t), out = [(md ? '# ' : '') + esc(work.title || '未命名'), by.map(esc).join('、')]; let no = 0;
  if (work.body.trim()) out.push(paras(work.body).map((t) => (md ? '> ' + esc(t) : t)).join(md ? '\n>\n' : '\n'));
  if (md) out.push('---');
  for (const { p } of line) { if (p.title) out.push((md ? '## ' : '\n') + '第' + cn(++no) + '章　' + esc(p.title)); out.push(paras(p.body).map((t) => (md ? esc(t) : '　　' + t)).join(md ? '\n\n' : '\n')); }
  return out.join('\n\n') + '\n';
}
/** 設定稿存成文字。parts 是關係與小故事 */
export function sheetText(work, fields, rel, tales, md = true) {
  const h2 = (t) => (md ? '## ' : '') + t, out = [(md ? '# ' : '') + (work.title || '未命名')], short = fields.filter((f) => f[2] && work.data[f[0]]).map((f) => (md ? '- ' : '') + f[1] + '：' + work.data[f[0]]);
  if (short.length) out.push(short.join('\n')); if (work.data.pal?.length) out.push(h2('色票') + '\n\n' + work.data.pal.map((c) => (md ? '- ' : '') + [c.n, c.c].filter(Boolean).join(' ')).join('\n'));
  for (const f of fields) if (!f[2] && work.data[f[0]]) out.push(h2(f[1]) + '\n\n' + work.data[f[0]]);
  if (rel.length) out.push(h2('關係') + '\n\n' + rel.map((p) => (md ? '- ' : '') + p.title + (p.body ? '：' + p.body.replace(/\n+/g, ' ') : '')).join('\n'));
  if (tales.length) out.push(h2('小故事') + '\n\n' + tales.map((p) => (p.title ? (md ? '### ' : '') + p.title + '\n\n' : '') + p.body).join('\n\n'));
  return out.join('\n\n') + '\n';
}
