// 芝芝、自動化用的工具。和畫面上按的走同一套資料；板子正打開的話，畫面會自己跟上。
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { has } from '../../core/find.mjs';
import { colorsOf, nameOf } from '../../core/color.mjs';
import { shortId } from '../../core/id.mjs';
import { request } from '../../connect/index.mjs';
import { boards, lastBoard, newBoard, picsOf, kids, addTo, storePicture, fromBlob, savePalette, swatchUnder, opened } from './data.mjs';
import { cropped } from './soft.mjs';

const live = (o) => (o && !o.deletedAt ? o : null), hashOf = (o, at) => `#/board/${o.id}${at ? '?at=' + at : ''}`;
function findBoard(name) {
  if (!name) return opened.peek()?.obj || lastBoard();
  const all = boards(), got = all.find((o) => o.id === name) || all.find((o) => titleOf(o) === name) || all.find((o) => has(titleOf(o), name));
  if (!got) throw new Error(`沒有「${name}」這塊參考板。${all.length ? `現在有：${all.slice(0, 8).map(titleOf).join('、')}` : '還沒有任何板子'}`);
  return got;
}

export function create_board({ title, group = '' }) {
  const o = newBoard({ title: String(title || '').trim().slice(0, 120) || '新的參考板', group: String(group || '').trim().slice(0, 20) });
  return { message: `開了一塊參考板「${titleOf(o)}」`, ids: [o.id], data: { id: o.id }, open: hashOf(o) };
}

// ── 放圖 ──
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
export function add_preview(a) {
  const hosts = [...new Set((a.urls || []).map(hostOf).filter(Boolean))], o = findBoard(a.board), n = (a.urls?.length || 0) + (a.ids?.length || 0);
  return `放 ${n} 張圖到${o ? `「${titleOf(o)}」` : '一塊新的參考板'}${hosts.length ? `。會連到 ${hosts.join('、')} 把圖抓下來` : ''}`;
}
async function fetchPicture(url, info) {
  if (!/^https?:\/\//.test(url)) throw new Error('網址要從 https:// 開始');
  const { data: blob } = await request(url, { as: 'blob', timeout: 25 });
  if (!/^image\//.test(blob.type)) throw new Error('這個網址打開不是圖片');
  const name = decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() || '') || '網路圖片';
  return storePicture(new File([blob], name, { type: blob.type }), { ...info, from: info.from || url });
}
/** id 可以是檔案本身，也可以是裝著圖的東西（相片、收件箱項目、便利貼…） */
async function storedPictures(id, info) {
  const o = live(store.peek(id)), wanted = o ? [...blobIdsIn(o)] : [id], out = [];
  for (const b of wanted) if (/^image\//.test((await blobs.get(b))?.mime || '')) out.push(await fromBlob(b, { title: o && titleOf(o), ...info, from: info.from || o?.url }));
  if (!out.length) throw new Error(o ? `「${titleOf(o)}」裡沒有圖片` : '找不到這張圖');
  return out;
}
export async function add_reference({ board, urls = [], ids = [], source = '', author = '', note = '' }) {
  if (!urls.length && !ids.length) throw new Error('要放哪張圖？給圖片的網址，或芝芝裡的圖');
  const info = { from: /^https?:/.test(source) ? source : '', author, note }, nodes = [], bad = [];
  for (const url of urls) try { nodes.push(await fetchPicture(url, info)); } catch (e) { bad.push(`${hostOf(url) || url}：${e.message}`); }
  for (const id of ids) try { nodes.push(...await storedPictures(id, info)); } catch (e) { bad.push(e.message); }
  if (!nodes.length) throw new Error(`沒有放成功。${bad[0]}。有些網站不讓別的 App 拿圖，可以先複製圖片再到參考板貼上`);
  const o = findBoard(board) || newBoard(), made = addTo(o.id, nodes);
  return { message: `放了 ${made.length} 張到「${titleOf(o)}」${bad.length ? `，${bad.length} 張拿不到` : ''}`, ids: [o.id], data: { board: o.id, pictures: made.map((n) => n.id), failed: bad }, open: hashOf(o, made[0].id) };
}
/** 收件箱裡的圖：從找圖的網站來的，十之八九是參考圖 */
export async function fromInbox(item) {
  if (item.type !== 'image' || !item.files?.length) return null;
  const known = /pinterest|artstation|pixiv|behance|dribbble|unsplash|pexels|deviantart|cosmos\.so|savee/.test(item.url || ''), said = /參考|構圖|姿勢|配色|reference/i.test([item.title, item.content, ...(item.tags || [])].join(' '));
  if (!known && !said) return null;
  const o = lastBoard();
  return { score: known && said ? 0.92 : 0.78, args: { ids: item.files.map((f) => f.id || f.blobId).filter(Boolean), source: item.url || '', note: item.content || '' }, why: known ? '從找圖的網站存下來的' : '上面寫著參考', brief: `放到${o ? `「${titleOf(o)}」` : '新的參考板'}` };
}

// ── 抓顏色 ──
function findPicture(o, name) {
  const all = picsOf(o.doc);
  if (!all.length) throw new Error(`「${titleOf(o)}」上還沒有圖`);
  if (!name) { const s = opened.peek(), sel = s?.id.peek() === o.id && s.picked()[0]; return all.find((n) => n.id === sel) || all[0]; }
  const got = all.find((n) => n.id === name) || all.find((n) => n.data.alt === name) || all.find((n) => has(n.data.alt || '', name));
  if (!got) throw new Error(`「${titleOf(o)}」上找不到「${name}」這張圖`);
  return got;
}
export async function extract_palette({ board, picture, count = 6, place, save }) {
  const o = findBoard(board);
  if (!o) throw new Error('還沒有參考板。先放一張圖上去');
  const n = findPicture(o, picture), list = await colorsOf(await cropped(n), Math.max(5, Math.min(8, Math.round(count) || 6))), colors = list.map((c) => c.hex.toUpperCase()), name = n.data.alt || '圖片的顏色';
  if (place) {
    const card = { id: 'n_' + shortId(10), rot: 0, z: Math.max(0, ...kids(o.doc).nodes.map((x) => x.z || 0)) + 1, ...swatchUnder(n, colors, name) };
    store.update(o.id, (now) => ({ doc: { ...now.doc, nodes: [...now.doc.nodes, card] }, count: now.doc.nodes.length + 1 }), { label: '放一張色卡' });
  }
  if (save) savePalette(colors, name);
  const words = list.map((c, i) => `${colors[i]}（${nameOf(c.hex)}，${Math.round(c.share * 100)}%）`).join('、');
  return { message: `「${name}」的顏色：${words}${place ? '。色卡放在圖的下面' : ''}${save ? '。也存成色票了' : ''}`, data: { colors: list.map((c, i) => ({ hex: colors[i], share: Math.round(c.share * 1000) / 1000 })) }, ids: [o.id], open: hashOf(o, n.id) };
}
