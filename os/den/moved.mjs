// 把舊版次元小窩（IndexedDB「anima」）的東西放進新的小窩：門口、推角、周邊、OC。
// 只複製，原本的一件都不刪；搬過的記在 anima 的 kv「moved」，之後在新的那邊刪掉也不會又跑回來。
// 同好筆記不在這裡：那是私人筆記，永遠只留在這台裝置。
//   await move() → { goods, ocs, oshi, door } 這次搬了多少；沒有東西要搬回 null
import { shrink } from '../social/media.mjs';
import { den } from './store.mjs';
import { home, people } from './made.mjs';
import { old } from './anima-db.mjs';
import { nestList, room, setPart } from './room.mjs';
import { blank, pack, ocHome, putPast } from './ocs.mjs';

const arr = (x) => (Array.isArray(x) ? x : []), str = (x) => String(x ?? '').trim(), cut = (s, n) => [...str(s)].slice(0, n).join('');
const day = (s) => { const m = /^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2}))?/.exec(s || ''); return m ? m[1] + '-' + m[2].padStart(2, '0') + (m[3] ? '-' + m[3].padStart(2, '0') : '') : null; };
/** 圖片複製一份；同一張只存一次。圖檔本身壞掉就跳過；伺服器一時不收（太頻繁、空間滿）就停下來，下次打開再接著搬 */
const photos = () => { const done = new Map(); const one = async (id, side, bytes) => { const raw = await old.pic(id); if (!raw) return null; let small; try { small = await shrink(raw, { side, bytes }); } catch (e) { console.warn('[nest] 這張圖打不開', e?.message || e); return null; } return den.saveImage(small.data); };
  return (id, side = 1100, bytes = 300000) => { if (!id) return Promise.resolve(null); if (!done.has(id)) done.set(id, one(id, side, bytes)); return done.get(id); }; };
const ST = { 已收藏: 'done', 願望清單: 'want', 預購中: 'hold', 待到貨: 'doing', 已交換: 'out', 已轉讓: 'out' }, TY = { 吧唧: '徽章' };

async function goodsOf(items, pic) {
  const l = await home('goods'), have = new Set(den.items(l.id).map((i) => i.x.src).filter(Boolean)), add = [];
  for (const g of items) {
    if (!g?.id || have.has('anima:' + g.id)) continue;
    const pics = (await Promise.all(arr(g.imgs).map((i) => pic(i)))).filter(Boolean);
    add.push({ list: l.id, born: +g.created || undefined, title: cut(g.name, 120) || '沒有名字', state: ST[g.status] || 'done', series: cut(g.series, 80) || null, topic: cut(g.work, 40) || null, note: cut([g.story, g.note, g.status === '已交換' && '已交換'].map((x) => (x ? str(x) : '')).filter(Boolean).join('\n'), 1000) || null, since: day(g.date), cover: pics[0] || null, tags: g.fav ? ['最愛'] : [],
      'x.src': 'anima:' + g.id, 'x.who': cut(g.chara, 40) || null, 'x.pics': pics.length > 1 ? pics.slice(1, 20) : null, f: { type: TY[g.cat] || g.cat || '其他', num: g.qty > 1 ? +g.qty : null, cost: g.price > 0 ? +g.price : null } });
  }
  for (const x of add) if (!x.born) delete x.born; if (add.length) await den.put(add); return add.length;
}
const turn = (o, cover) => ({ ...blank(), name: cut(o.name, 40) || '未命名', cover: cover || '', age: str(o.age), race: str(o.species), world: str(o.world), nature: str(o.personality), like: str(o.likes), hate: str(o.dislikes), story: String(o.story || ''), wear: str(o.outfits),
  rel: arr(o.rel).map((r) => ({ n: str(r.to), k: str(r.kind) })).filter((r) => r.n), line: arr(o.timeline).map((t) => ({ d: str(t.date), t: str(t.text) })).filter((t) => t.t || t.d), pay: arr(o.commissions).map((c) => ({ a: str(c.artist), p: +c.price || 0, due: day(c.due) || '', use: str(c.license), ok: !!c.done })) });
async function ocsOf(list, pic) {
  const l = await ocHome(), have = new Set(den.items(l.id).map((i) => i.x.src).filter(Boolean)); let n = 0;
  for (const o of list) {
    if (!o?.id || have.has('anima:' + o.id)) continue;
    const d = turn(o, await pic(o.img, 1200, 380000)); let p; for (;;) { try { p = pack(d); break; } catch { if (d.line.length > 2) d.line = [...d.line.slice(0, Math.floor(d.line.length * .7)), { d: '', t: '後面的在備份頁的「搬家前的資料」裡' }]; else d.story = cut(d.story, Math.floor([...d.story].length * .8)); } }
    const rec = await den.put({ ...p, list: l.id, 'x.src': 'anima:' + o.id, ...(+o.created ? { born: +o.created } : {}) }); n++;
    for (const v of arr(o.versions).slice(0, 20)) if (v?.data) await putPast({ ...turn(v.data, v.data.img === o.img ? d.cover : await pic(v.data.img)), id: rec.id }, +v.at || Date.now());
  }
  return n;
}
async function doorOf(p, pic, force) {
  const r = room(), d = r.door; let n = 0; await nestList();
  if ((force || !d.name) && (p.name || p.bio || p.avatar || p.cover || arr(p.tags).length)) { const [face, sky] = await Promise.all([pic(p.avatar, 640, 160000), pic(p.cover, 1280, 340000)]); await setPart('door', { name: cut(p.name, 24), handle: cut(str(p.handle).replace(/^@/, ''), 30), sign: cut(p.bio, 120), mbti: cut(p.mbti, 12), tags: arr(p.tags).map((t) => cut(t, 16)).filter(Boolean).slice(0, 12), face: (!force && d.face) || face, sky: (!force && d.sky) || sky }); n = 1; }
  if (day(p.birthday) && !r.birth?.x.d) { await setPart('birth', { d: day(p.birthday) }); n = 1; }
  const put = async (t, x, had) => { if (!had && Object.values(x).some(Boolean)) { await setPart(t, x); n = 1; } };
  const part = (t) => r.parts.find((x) => x.t === t); await put('music', { a: cut(p.music?.title, 60), b: cut(p.music?.artist, 60) }, part('music').x.a); await put('notice', { text: cut(p.notice, 300) }, part('notice').x.text);
  const MAP = { oshi: 'oshi', music: 'music', items: 'cabinet', ocs: 'oc', notice: 'notice' };   // 以前關掉的那幾塊，搬過來還是關著
  for (const s of arr(p.sections)) if (s && s.on === false && MAP[s.id] && !part(MAP[s.id]).raw) await setPart(MAP[s.id], { off: true });
  return n;
}
async function oshiOf(list) {
  const l = await home('oshi'), have = new Set(people().map((p) => p.name.toLowerCase())), add = [];
  for (const o of list) { const name = cut(o?.name, 60); if (!name || have.has(name.toLowerCase())) continue; have.add(name.toLowerCase()); add.push({ list: l.id, title: name, state: add.length || people().length ? 'doing' : 'in', 'x.src': 'anima', f: { work: cut(o.work, 60) || null } }); }
  if (add.length) await den.put(add); return add.length;
}
/** again＝剛從備份還原：備份裡有、這裡沒有的再補一次 */
export async function move({ again = false, door = false } = {}) {
  const run = async () => {
    const [profile, items, ocs, had] = await Promise.all(['profile', 'items', 'ocs', 'moved'].map((k) => old.get(k))), m = again || !had ? { door: 0, goods: [], ocs: [], oshi: [] } : had; if (!profile && !arr(items).length && !arr(ocs).length) return null;
    const p = profile || {}, g = arr(items).filter((x) => x?.id && !m.goods.includes(x.id)), o = arr(ocs).filter((x) => x?.id && !m.ocs.includes(x.id)), s = arr(p.oshi).filter((x) => x?.name && !m.oshi.includes(x.name)); if (m.door && !g.length && !o.length && !s.length) return null;
    await den.ready(); await den.sync().catch(() => {});   // 別台裝置可能已經搬過同一份
    const pic = photos(), out = { door: 0, goods: 0, ocs: 0, oshi: 0 }, mark = () => old.set('moved', m);
    if (!m.door) { out.door = await doorOf(p, pic, door); m.door = Date.now(); await mark(); }
    if (s.length) { out.oshi = await oshiOf(s); m.oshi.push(...s.map((x) => x.name)); await mark(); }
    for (const x of [...o].reverse()) { out.ocs += await ocsOf([x], pic); m.ocs.push(x.id); await mark(); }
    for (let n = 0; n < g.length; n += 12) { const some = g.slice(n, n + 12); out.goods += await goodsOf(some, pic); m.goods.push(...some.map((x) => x.id)); await mark(); }
    return out;
  };
  return navigator.locks ? navigator.locks.request('warmth-nest-move', run) : run();
}
