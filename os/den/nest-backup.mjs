// 小窩的備份：一個 JSON 檔，裝下門口、坑單、推角、周邊、收藏、OC（含圖片），加上只在這台裝置的主題、舊的自介卡、同好筆記。
// 檔案格式接著舊版的 { app:'ANIMA' } 走：舊的備份檔照樣還原得回來。還原只補上現在沒有的，不會刪掉任何東西。
//   exportAll() → 檔案的字；restoreAll(字) → { lists, items, notes, cards }
import { row, list, section, waiting, broken, css } from '../social/kit.mjs';
import { save, pick } from '../social/media.mjs';
import { den } from './store.mjs';
import { KINDS } from './kinds.mjs';
import { old } from './anima-db.mjs';
import { room, setPart, signedIn } from './room.mjs';
import { move } from './moved.mjs';
await css(import.meta.url, './nest.css');

const KEYS = ['profile', 'cards', 'items', 'friends', 'ocs', 'prefs', 'look', 'moved'], arr = (x) => (Array.isArray(x) ? x : []);
const EXTRA = ['nest', 'oc', 'ocpast', 'vault'], ONE = new Set(['nest', 'oc', 'ocpast', 'vault', 'oshi', 'goods']), UUID = /"([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})"/g;
const every = () => [...den.lists(), ...EXTRA.flatMap((k) => den.lists({ kind: k }))];
const LIST = ['title', 'note', 'cover', 'main', 'rate', 'fields', 'priv', 'ord', 'view'], ITEM = ['title', 'alt', 'cat', 'sub', 'topic', 'series', 'year', 'state', 'vers', 'since', 'last', 'times', 'progress', 'score', 'note', 'tags', 'hide', 'ord', 'cover', 'born'];
const thin = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] != null && !(Array.isArray(o[k]) && !o[k].length)).map((k) => [k, o[k]]));
const dataURL = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });

export async function exportAll(step = () => {}) {
  await den.ready(); const mine = Object.fromEntries(await Promise.all(KEYS.map(async (k) => [k, await old.get(k)]))), images = {}, ids = new Set();
  const p = mine.profile || {}; for (const id of [p.avatar, p.cover, ...arr(mine.cards).map((c) => c.avatar), ...arr(mine.items).flatMap((x) => arr(x.imgs)), ...arr(mine.friends).map((x) => x.avatar), ...arr(mine.ocs).flatMap((x) => [x.img, ...arr(x.versions).map((v) => v?.data?.img)])]) if (id && !images[id]) { const u = await old.pic(id); if (u) images[id] = u; }
  const lists = every().map((l) => ({ id: l.id, kind: l.kind, ...thin(l, LIST), items: den.items(l.id).map((i) => { const o = { id: i.id, ...thin(i, ITEM) }; if (Object.keys(i.f).length) o.f = i.f; if (Object.keys(i.x).length) o.x = i.x; return o; }) }));
  for (const m of JSON.stringify(lists).matchAll(UUID)) ids.add(m[1]); for (const l of lists) { ids.delete(l.id); for (const i of l.items) ids.delete(i.id); }
  const pics = {}; let n = 0; const queue = [...ids]; await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) { const id = queue.pop(); try { const u = await den.imageURL(id); pics[id] = u.startsWith('data:') ? u : await dataURL(await fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })); } catch { /* 不是圖片，或這張讀不到 */ } step(++n, ids.size); } }));
  return JSON.stringify({ app: 'ANIMA', version: 2, exported: new Date().toISOString(), profile: p, cards: arr(mine.cards), items: arr(mine.items), friends: arr(mine.friends), ocs: arr(mine.ocs), prefs: { theme: mine.prefs?.theme }, look: mine.look, images, den: { lists, images: pics } });
}
/** 檔案裡的那一份和現在的合起來：編號一樣的以檔案為準，現在才有的留著 */
const merge = (now, file) => { const got = new Set(file.map((x) => x.id)); return [...file, ...now.filter((x) => !got.has(x.id))]; };
export async function restoreAll(text) {
  let d = null; try { d = JSON.parse(text); } catch { d = null; } if (!d || typeof d !== 'object' || d.app !== 'ANIMA') throw Object.assign(new Error('這不是次元小窩的備份檔'), { code: 'LOCAL' });
  await den.ready(); const out = { lists: 0, items: 0, notes: 0, cards: 0 };
  for (const [id, u] of Object.entries(d.images || {})) if (/^data:image\/(png|jpe?g|webp|gif);/.test(u)) await old.setPic(id, u);
  if (d.profile && typeof d.profile === 'object') await old.set('profile', d.profile); if (d.look) await old.set('look', window.AnimaLook ? window.AnimaLook.norm(d.look) : d.look);
  for (const k of ['cards', 'items', 'friends', 'ocs']) { const file = arr(d[k]).filter((x) => x && typeof x === 'object' && x.id); if (!file.length) continue; await old.set(k, merge(arr(await old.get(k)), file)); if (k === 'friends') out.notes = file.length; if (k === 'cards') out.cards = file.length; }
  if (!d.den) { const m = await move({ again: true, door: true }); if (m) out.items = m.goods + m.ocs + m.oshi; return out; }
  // 新的備份：一份一份對。同一個帳號的編號還在就跳過；換了帳號或已經刪掉的，用新的編號放回去，並記住原本的編號（x.bk），再還原一次也不會重複
  const lists = arr(d.den.lists).filter((l) => l?.id && /^[a-z]{2,16}$/.test(l.kind || '')), pics = d.den.images || {}, seen = new Map();
  const pic = async (id) => { if (!seen.has(id)) seen.set(id, (async () => { try { const u = await den.imageURL(id); if (u.startsWith('data:') || (await fetch(u)).ok) return id; } catch { /* 這個帳號沒有這張 */ } try { return await den.saveImage(pics[id]); } catch { return id; } })()); return seen.get(id); };
  const swap = async (o) => { let s = JSON.stringify(o); for (const id of new Set([...s.matchAll(UUID)].map((m) => m[1]))) if (/^data:image\//.test(pics[id] || '')) { const n = await pic(id); if (n !== id) s = s.replaceAll(id, n); } return JSON.parse(s); };
  const ids = new Map(), later = [];
  for (const l of lists) {
    const now = every(), hit = now.find((x) => x.id === l.id) || (ONE.has(l.kind) && now.find((x) => x.kind === l.kind)) || (l.main && den.main()) || now.find((x) => x.kind === l.kind && x.title === l.title) || await den.putList({ kind: l.kind, ...(ONE.has(l.kind) ? { 'x.home': 1 } : {}), ...await swap(thin(l, LIST.filter((k) => k !== 'main' || !den.main()))) }); if (!now.some((x) => x.id === hit.id)) out.lists++;
    if (l.kind === 'nest') { const by = room().by; for (const i of arr(l.items)) if (i.x?.t) { const x = await swap(i.x), { t, off, ...rest } = x; delete rest.bk; if (t !== 'look' || !by.has('look')) await setPart(t, { ...rest, off: !!off, ord: i.ord, hide: !!i.hide }); } continue; }
    const have = new Set(den.items(hit.id).flatMap((i) => [i.id, i.x.bk, i.x.src]).filter(Boolean)); for (const i of arr(l.items)) if (i?.title && !have.has(i.id) && !(i.x?.src && have.has(i.x.src))) later.push([hit.id, i]);
  }
  const { uuid } = await import('../social/net.mjs'); for (const [, i] of later) ids.set(i.id, uuid());
  const add = []; for (const [to, i] of later) { const o = await swap(i), { x = {}, f, id, ...rest } = o; const p = { ...rest, id: ids.get(id), list: to, ...(f ? { f } : {}), 'x.bk': id }; for (const k in x) p['x.' + k] = x[k]; add.push(JSON.parse([...ids].reduce((s, [a, b]) => (s.includes(a) && a !== id ? s.replaceAll(a, b) : s), JSON.stringify(p)))); }
  for (let n = 0; n < add.length; n += 200) await den.put(add.slice(n, n + 200)); out.items = add.length; return out;
}

export function openBackup(stage, { way } = {}) {
  return stage.push((v) => {
    let ready = false, err = null, was = null; v.title('備份');
    const load = async () => { try { await den.ready(); const [items, ocs, cards] = await Promise.all(['items', 'ocs', 'cards'].map((k) => old.get(k))); was = { items: arr(items).length, ocs: arr(ocs).length, cards: arr(cards).length }; ready = true; } catch (e) { err = e; } if (v.alive) v.redraw(); };
    const out = async () => { const s = stage.sheet({ title: '整理中', body: () => waiting('把圖片放進去…') }); try { const t = await exportAll(), d = new Date(); await save(t, 'anima-備份-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.json', 'application/json'); } catch (e) { stage.fail(e); } finally { s.close(); } };
    const back = async () => {
      const [f] = await pick({ accept: 'application/json,.json', multi: false }); if (!f) return; const text = await f.text();
      if (!await stage.confirm({ title: '還原這份備份？', text: '門口和主題會換成備份裡的樣子。坑單、周邊、OC、筆記只補上現在沒有的，不會刪掉東西。', ok: '還原' })) return;
      const s = stage.sheet({ title: '還原中', body: () => waiting('一件一件放回去…') }); try { await restoreAll(text); stage.toast('已還原'); await load(); } catch (e) { stage.fail(e); } finally { s.close(); }
    };
    v.draw(() => {
      if (!ready) return err ? broken(err, load) : waiting(); const st = { ok: '已同步', busy: '同步中', offline: '離線，連上再同步', local: signedIn() ? '伺服器還沒開通' : '未登入，只在這台' }[den.state] || '';
      return [section(null, { key: 's', note: '同好筆記和舊的自介卡只在這台裝置，換手機前先匯出。備份檔包含私人筆記，請自己收好。' }, list(row({ icon: 'cloud', title: '帳號同步', value: st }), row({ icon: 'download', title: '匯出備份', onclick: stage.run(out) }), row({ icon: 'upload', title: '從備份還原', onclick: stage.run(back) }))),
        window.AnimaNest && was && (was.items || was.ocs || was.cards) ? section(null, { key: 'o' }, list(row({ icon: 'archive', title: '搬家前的資料', value: [was.items && was.items + ' 件周邊', was.ocs && was.ocs + ' 位 OC'].filter(Boolean).join('・'), onclick: () => window.AnimaNest.old('items') }))) : null];
    });
    v.on(den.on(() => ready && v.redraw())); load().then(() => { if (way === 'in' || way === 'out') { const w = way; way = ''; setTimeout(() => v.alive && (w === 'in' ? back() : out()).catch?.((e) => stage.fail(e)), 350); } });
  });
}
