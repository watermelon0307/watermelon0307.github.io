// OC 的資料。角色在 kind='oc' 的坑單（一位一筆），以前的版本在 kind='ocpast'（永遠僅自己可見）。
//   ocs() oc(id) asOc(item)      → { id, name, cover, age, race, world, nature, like, hate, story, wear, rel:[{ n, k, id }], line:[{ d, t }], pay:[…], pics:[圖片編號] }
//   await saveOc(d, { keep })    → 存；keep＝把現在的樣子留成一個版本（最多 20 個）
//   await pasts(id) restore(id, 版本)
// 委託的價格、繪師、期限（x.pay）放在坑單的 priv，伺服器不會給別人。
import { den } from './store.mjs';
const size = (x) => new TextEncoder().encode(JSON.stringify(x)).length, KEEP = 20;
/** 一段長字切成伺服器一格放得下的幾段 */
export function chop(s, max = 7300) { const out = []; let line = '', n = 2; for (const ch of String(s || '')) { const w = ch === '\n' || ch === '"' || ch === '\\' || ch === '\t' || ch === '\r' ? 2 : ch < ' ' ? 6 : ch < '\x80' ? 1 : ch < '\u0800' ? 2 : ch.length > 1 ? 4 : 3; if (n + w > max) { out.push(line); line = ''; n = 2; } line += ch; n += w; } if (line) out.push(line); return out; }
const parts = (rows, max = 7300) => { const out = []; let a = []; for (const r of rows) { if (a.length && size([...a, r]) > max) { out.push(a); a = []; } a.push(r); } if (a.length) out.push(a); return out; };
const making = {};
const home = async (kind, o) => { await den.ready(); return den.lists({ kind })[0] || (making[kind] ||= den.putList({ kind, rate: 'off', fields: [], ...o }).finally(() => { delete making[kind]; })); };
export const ocHome = () => home('oc', { title: 'OC 圖鑑', priv: ['x.pay', 'x.src'] });
const pastHome = () => home('ocpast', { title: 'OC 以前的版本' });

const PLAIN = ['age', 'race', 'world', 'nature', 'like', 'hate', 'wear'], join = (x, k) => [0, 1, 2, 3].map((n) => x[k + n]).filter(Boolean);
export const asOc = (i) => { const x = i.x || {}, o = { id: i.id, name: i.title, cover: i.cover || '', hide: !!i.hide, story: join(x, 's').join(''), rel: x.rel || [], line: join(x, 'l').flat(), pay: x.pay || [], pics: x.pics || [], src: x.src || '', born: i.born, at: i.at, raw: i }; for (const k of PLAIN) o[k] = x[k] || ''; return o; };
export const ocs = () => den.lists({ kind: 'oc' }).flatMap((l) => den.items(l.id, { sort: 'born' })).map(asOc);
export const oc = (id) => { const i = den.item(id); return i ? asOc(i) : null; };
export const blank = () => ({ name: '', cover: '', story: '', rel: [], line: [], pay: [], pics: [], ...Object.fromEntries(PLAIN.map((k) => [k, ''])) });
/** 放得進伺服器的樣子。太多就丟出一句看得懂的話 */
export function pack(d) {
  const p = { title: d.name.trim(), cover: d.cover || null, state: 'done', 'x.rel': d.rel?.length ? d.rel : null, 'x.pay': d.pay?.length ? d.pay : null, 'x.pics': d.pics?.length ? d.pics : null };
  for (const k of PLAIN) p['x.' + k] = (d[k] || '').trim() || null;
  const s = chop(d.story || ''), l = parts(d.line || []); if (s.length > 4 || l.length > 4) throw Object.assign(new Error('這一位的內容太多了，刪掉一些再存。'), { code: 'LOCAL' });
  for (let n = 0; n < 4; n++) { p['x.s' + n] = s[n] || null; p['x.l' + n] = l[n] || null; }
  if (size(p) > 22000 || ['x.rel', 'x.pay', 'x.pics'].some((k) => p[k] && size(p[k]) > 7800)) throw Object.assign(new Error('這一位的內容太多了，刪掉一些再存。'), { code: 'LOCAL' });
  return p;
}
const bare = (d) => { const o = { name: d.name, cover: d.cover, story: d.story, rel: d.rel, line: d.line, pay: d.pay, pics: d.pics }; for (const k of PLAIN) o[k] = d[k]; return o; };
export async function saveOc(d, { keep = true } = {}) {
  const p = pack(d), was = d.id ? oc(d.id) : null;
  if (was && keep && JSON.stringify(bare(was)) !== JSON.stringify(bare({ ...blank(), ...d }))) await putPast(was, Date.now());
  return asOc(await den.put({ ...(was ? { id: d.id } : { list: (await ocHome()).id, ...(d.born ? { born: d.born } : {}) }), ...(d.src ? { 'x.src': d.src } : {}), ...(d.hide !== undefined ? { hide: !!d.hide } : {}), ...p }));
}
export async function putPast(d, at) {
  const l = await pastHome(), c = chop(JSON.stringify(bare(d))); if (c.length > 4) return;
  await den.put({ list: l.id, title: d.name || '未命名', state: 'done', cover: d.cover || null, born: at, 'x.of': d.id, 'x.at': at, ...Object.fromEntries(c.map((t, n) => ['x.c' + n, t])) });
  const more = pasts(d.id).slice(KEEP); if (more.length) await den.drop(more.map((x) => x.id));
}
export const pasts = (id) => den.lists({ kind: 'ocpast' }).flatMap((l) => den.items(l.id)).filter((i) => i.x.of === id).map((i) => { let d = null; try { d = JSON.parse(join(i.x, 'c').join('')); } catch { /* 少了一段：不列出來 */ } return { id: i.id, at: i.x.at, d }; }).filter((x) => x.d).sort((a, b) => b.at - a.at);
export const restore = (id, past) => saveOc({ ...blank(), ...past.d, id });
export async function dropOc(id) { const undo = await den.drop([id, ...pasts(id).map((x) => x.id)]); return undo; }
