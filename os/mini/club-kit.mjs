// 共同坑單、討論室、榜單、交換片單、問答區共用的零件：挑一部作品、和我自己的坑單來往、被進度蓋住的內容。
// 只有使用者自己按下去，才會動到他的坑單（os/den/store.mjs，存在他自己的裝置與帳號）。
import { h, css, icon, btn, finder, avatar, explain } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { den } from '../den/store.mjs';
import { loadWorks, suggest, find, keyOf, baseKey, norm, bare, workById } from '../den/works.mjs';
import { catName } from '../den/kinds.mjs';
import { face } from '../den/covers.mjs';
await css(import.meta.url, '../den/den.css'); await css(import.meta.url, './club.css');

/** 我自己寫「我」 */
export const namer = (app) => (id) => (id === app.me ? '我' : app.room.nameOf(id));
export const who = (app, id, size = 30) => avatar(app.room.person(id), size);
export const cover = (x, o) => face({ title: x.title, cat: x.cat ?? x.data?.cat }, o);
export const mini = (x) => h('span.dn-mini', { 'aria-hidden': 'true' }, cover(x, { mini: true }));
export const int = (t, hi = 9999) => Math.max(0, Math.min(hi, parseInt(String(t).normalize('NFKC'), 10) || 0));
/** 這一類怎麼數：漫畫是話、小說是卷，其他是集 */
export const unitOf = (cat) => (cat === 'manga' ? '話' : cat === 'novel' ? '卷' : '集');
/** 動作包一層：轉圈、不能連按、失敗照 fail 處理 */
export const actor = (app, fail) => (fn) => app.run(async (e) => { try { await fn(e); } catch (x) { fail(x); } });

// ---------- 我的坑單 ----------
// 人、地點、周邊不是作品，不拿來比對（跟伺服器 den_same 的想法一樣）
const NOT = new Set(['seiyuu', 'artist', 'oshi', 'cosplay', 'goods', 'event', 'cafe', 'place', 'vault']);
export const denLists = () => den.lists().filter((l) => !NOT.has(l.kind));
/** 可以分享的：收起來的、還沒確認看過沒有的都不算 */
export const denItems = (list) => (list ? [list] : denLists()).flatMap((l) => den.items(l.id).filter((i) => i.title && !i.hide && i.state && !['wait', 'unsure'].includes(i.state)));
export const inDen = (key) => { const k = baseKey(key); return k ? den.items(null).find((i) => i.key === key) || den.items(null).find((i) => baseKey(i.key) === k && !NOT.has(den.list(i.list)?.kind)) || null : null; };
/** 寫進我的坑單：已經有就改那一筆，沒有就放進動漫坑單 */
export async function toDen(x, patch) {
  await den.ready(); await loadWorks(); const key = x.data?.key || x.key, old = inDen(key); if (old) return den.put({ id: old.id, ...patch });
  const cat = x.data?.cat || x.cat || '', w = workById(baseKey(key).slice(2)) || null, m = await den.needMain();
  return den.put({ list: m.id, title: x.title, cat: cat && cat !== 'other' ? cat : null, topic: w?.topic || null, year: w?.year || null, series: w?.series || null, ...patch });
}

// ---------- 挑一部作品 ----------
const fromWork = (w) => ({ title: w.title, cat: w.cat, key: keyOf({ title: w.title, cat: w.cat, work: w.id }) });
export const fromText = (t) => { const title = bare(t).replace(/\s+/g, ' ').trim().slice(0, 120), hit = find(title)?.exact ? find(title).work : null; return title ? { title, cat: hit?.cat || '', key: keyOf({ title, cat: hit?.cat || '' }) } : null; };
/** 挑作品。pool＝先列出來的（{title,data:{key,cat}} 或 {title,key,cat}）；回傳 { title, cat, key } 或 null。skip＝已經選過的鍵 */
export async function pickWork(app, { title = '選作品', pool = [], poolName = '', skip = [] } = {}) {
  let q = '', ready = false; const no = new Set(skip), flat = (x) => ({ title: x.title, cat: x.data?.cat ?? x.cat ?? '', key: x.data?.key || x.key || keyOf(x) });
  Promise.all([loadWorks(), den.ready()]).then(() => { ready = true; if (l.open) l.redraw(); }, () => { ready = true; });
  const uniq = (list) => { const seen = new Set(no); return list.filter((x) => x.key && !seen.has(x.key) && seen.add(x.key)); };
  const line = (x) => h('button.cb-pick', { key: x.key, onclick: () => l.close(x) }, mini(x), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small', catName(x.cat) || '其他')));
  const l = app.stage.sheet({ title, full: true, body: () => {
    const k = norm(q), mine = ready ? denItems().sort((a, b) => (b.at || 0) - (a.at || 0)) : [], has = (x) => !k || norm(x.title).includes(k);
    const a = uniq(pool.map(flat).filter(has)).slice(0, k ? 6 : 24), b = uniq(mine.map(flat).filter(has)).filter((x) => !a.some((y) => y.key === x.key)).slice(0, k ? 6 : 24);
    const c = k && ready ? uniq(suggest(q, { limit: 14 }).map(fromWork)).filter((x) => ![...a, ...b].some((y) => y.key === x.key)).slice(0, 10) : [], own = k && ready ? fromText(q) : null, exact = own && [...a, ...b, ...c].some((x) => norm(x.title) === norm(own.title));
    const group = (name, list) => list.length > 0 && h('section.cb-group', { key: name }, h('h3', name), list.map(line));
    return [finder({ value: q, placeholder: '搜尋作品', oninput: (t) => { q = t; l.redraw(); }, onenter: () => {} }),
      group(poolName || '這裡的', a), group('我的坑單', b), group('作品', c),
      own && !exact && h('button.cb-pick.new', { key: 'own', onclick: () => (no.has(own.key) ? app.toast('已經選過了') : l.close(own)) }, h('span.dn-mini.add', icon('plus')), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, own.title), h('small', '直接用這個名字'))),
      !k && !a.length && !b.length && h('p.cb-hint', { key: 'hint' }, ready ? '輸入名稱就找得到' : '讀取中…')];
  } });
  return (await l.done) || null;
}

// ---------- 超過進度的內容 ----------
/** 伺服器沒有送內容過來，只知道在第幾集。按「先看」才去拿那一則 */
export const veil = (app, x, act, o = {}) => h('span.cb-veil', { key: 'veil' }, h('i', { 'aria-hidden': 'true' }), h('span', '還沒看到這裡'), h('button', { 'aria-label': '先看第 ' + x.data.at + ' ' + (o.unit || '集') + '的內容', onclick: act(() => peek(app, x.id)) }, o.label || '先看'));
export async function peek(app, id) { const r = await rpc('club_peek', { p_id: id }); app.store.absorb([r.item]); }

/** 還沒開通時（網站比伺服器先更新）給一句老實話 */
export const soon = (e) => (e?.code === 'MISSING' ? '伺服器更新後就能用' : explain(e));
