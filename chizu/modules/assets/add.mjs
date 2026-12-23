// 放素材進來：先收檔案、猜種類、做預覽，再一次問清楚這一批是哪裡來的。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { html } from '../../core/lib.mjs';
import { colorsOf, nameOf } from '../../core/color.mjs';
import { pickFiles, toast, loadCSS } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { attempt } from '../home/life/kit.mjs';
import { canvasOf, keep, savePhoto, toBlob } from '../home/life/photo.mjs';
import { splitName, extFor } from '../files/types.mjs';
import { works } from '../creator/data.mjs';
import { KINDS, SHOWN_3D, assets, guessKind, readAse, readGpl } from './data.mjs';
import { LICENSES, licenseOf } from './licenses.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MAX = 200e6;
/** 3D 模型沒有縮圖，先在看不到的地方轉一下拍一張 */
async function shoot3d(file, ext) { const { show3d } = await import('../../editor/blocks/model3d-view.mjs'), v = await show3d(canvasOf(640, 480), await file.arrayBuffer(), ext); try { v.resize(640, 480); return await v.shot(); } finally { v.stop(); } }
async function fromPsd(file) { const m = await import('../files/bits.mjs'), p = await m.readPsd(file); if (p.thumb) return p.thumb; const x = await m.psdPixels(file, p, 720); if (!x) return null; const c = canvasOf(x.w, x.h); c.getContext('2d').putImageData(new ImageData(x.data, x.w, x.h), 0, 0); return toBlob(c, 'image/png'); }
async function frame(file) { const v = document.createElement('video'), url = URL.createObjectURL(file); v.muted = true; v.playsInline = true; try { await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 8000); v.src = url; }); v.currentTime = Math.min(1, (v.duration || 2) / 3); await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 3000); }); const k = Math.min(1, 720 / v.videoWidth), c = canvasOf(v.videoWidth * k, v.videoHeight * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return await toBlob(c); } finally { URL.revokeObjectURL(url); } }
/** 做預覽失敗不影響收檔案，只是沒有小圖 */
async function preview(file, kind, saved) {
  const ext = extFor(file.name, file.type); try {
    if (/^image\//.test(file.type)) return { photo: [file.size < 400e3 || /svg|gif/.test(file.type) ? saved : await savePhoto(file, { max: 800 })] }; const shot = /^ps[db]$/.test(ext) ? await fromPsd(file) : SHOWN_3D.includes(ext) ? await shoot3d(file, ext) : kind === 'video' ? await frame(file) : null; if (shot) return { photo: [await keep(shot, splitName(file.name)[0] + ' 預覽')] };
    if (ext === 'gpl') return { colors: readGpl(await file.text()) }; if (ext === 'ase') return { colors: readAse(await file.arrayBuffer()) };
  } catch (e) { console.warn('做不出預覽', file.name, e); } return {};
}
export async function takeFiles(files, { workId = null } = {}) {
  const list = [...files], big = list.filter((f) => f.size > MAX), made = []; if (big.length) toast(`「${big[0].name}」超過 200 MB，放在原本的地方、這裡只記資料會比較好`, { tone: 'warn' });
  for (const f of list.filter((x) => x.size <= MAX)) { const saved = await keep(f, f.name), kind = guessKind(f.name, f.type); made.push({ title: splitName(f.name)[0] || f.name, kind, files: [saved], ...(await preview(f, kind, saved)) }); }
  return store.tx(made.length > 1 ? `放了 ${made.length} 個素材` : '放素材', () => made.map((d) => assets.add({ ...d, works: workId ? [workId] : [] })));
}
/** 選檔案 → 收進來 → 問這一批的來源與授權 */
export async function addFiles({ workId, files } = {}) {
  const list = files || (await pickFiles({ multiple: true })); if (!list?.length) return []; const made = await attempt(() => takeFiles(list, { workId })); if (!made?.length) return []; await askRights(made, { fresh: true }); return made;
}
const FIELDS = () => [
  { id: 'license', label: '授權', type: 'pick', placeholder: '還不知道', options: LICENSES.map((l) => ({ v: l.id, label: l.name })) }, { id: 'say', label: '', type: 'node', when: (d) => licenseOf(d.license), render: ({ d }) => html`<p class="az-say">${licenseOf(d.license)?.say}</p>` },
  { id: 'author', label: '作者', half: true, when: (d) => d.license !== 'own', placeholder: '名字或帳號' }, { id: 'source', label: '來源', half: true, when: (d) => d.license !== 'own', placeholder: '網址、店名、書名' },
  { id: 'commercial', label: '可以商用嗎', type: 'seg', when: (d) => ['paid', 'hire', 'unknown'].includes(d.license), options: [{ v: '', label: '不確定' }, { v: 'yes', label: '可以' }, { v: 'no', label: '不行' }] }
];
const WORKS = () => ({ id: 'works', label: '用在', type: 'multi', options: works().map((w) => ({ v: w.id, label: w.title })) });
/** 一批素材一起填：同一包下載的通常來源和授權都一樣 */
export async function askRights(items, { fresh } = {}) {
  const many = items.length > 1, first = items[0], same = (k) => (items.every((x) => JSON.stringify(x[k] ?? null) === JSON.stringify(first[k] ?? null)) ? first[k] : undefined), start = Object.fromEntries(['license', 'author', 'source', 'commercial', 'works', 'tags'].map((k) => [k, same(k)]));
  const d = await openForm({ title: fresh ? (many ? `這 ${items.length} 個是哪裡來的` : `「${first.title}」是哪裡來的`) : `一起改 ${items.length} 個`, sub: many ? '同一包的一次填好，之後可以分開改' : undefined, value: start, fields: [...FIELDS(), ...(works().length ? [WORKS()] : []), { id: 'tags', label: '標籤', type: 'tags' }], save: ({ say, ...x }) => x }); if (!d) return null;
  const patch = Object.fromEntries(Object.entries(d).filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(start[k] ?? null))); if (!Object.keys(patch).length) return items;
  store.tx(`改 ${items.length} 個素材`, () => items.forEach((a) => assets.save(a.id, { ...patch, ...(patch.tags && !fresh && { tags: [...new Set([...(a.tags || []), ...patch.tags])] }) }))); toast(many ? `${items.length} 個都記好了` : '記好了', { undo: true }); return items;
}
export const editAsset = (a, start = {}) => openForm({
  title: a ? '編輯素材' : '只記資料', sub: a ? undefined : '檔案放在別的地方，這裡記得它是什麼、能不能用', value: a || { kind: 'pic', ...start }, fields: [
    { id: 'title', label: '名稱', required: '素材要有名字' }, { id: 'kind', label: '種類', type: 'pick', half: true, options: KINDS.map((k) => ({ v: k.id, label: k.name })) }, { id: 'tags', label: '標籤', type: 'tags', half: true }, ...FIELDS(), { id: 'needCredit', label: '一定要標示作者', type: 'toggle', when: (d) => d.license && d.license !== 'own' }, { id: 'creditText', label: '標示要寫成', when: (d) => d.needCredit || licenseOf(d.license)?.credit, placeholder: '作者有指定寫法才填' },
    ...(works().length ? [WORKS()] : []), { id: 'photo', label: '預覽圖', type: 'photo', more: true }, { id: 'price', label: '買多少', type: 'money', more: true, half: true }, { id: 'bought', label: '哪天拿到', type: 'date', more: true, half: true }, ...(store.all('prompt').length ? [{ id: 'prompt', label: '用的提示詞', type: 'pick', more: true, placeholder: '沒有', options: store.all('prompt').map((p) => ({ v: p.id, label: p.title })) }] : []), { id: 'note', label: '筆記', type: 'area', auto: true, more: true }
  ], save: ({ say, ...d }) => (a ? assets.save(a.id, d, { label: '編輯素材' }) : assets.add(d))
});
/** 從圖片抓一組色票 */
export async function paletteFrom({ workId } = {}) { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (!f) return null; return attempt(async () => { const colors = (await colorsOf(f, 6)).map((c) => ({ hex: c.hex, name: nameOf(c.hex) })); if (!colors.length) throw new Error('這張圖抓不到顏色，換一張試試。'); return assets.add({ title: `${splitName(f.name)[0]} 色票`, kind: 'palette', license: 'own', colors, works: workId ? [workId] : [] }); }, '抓好一組色票'); }
/** 檔案櫃按「收進素材箱」：用同一份檔案，不另外存一份 */
export async function fromCabinet(blobId, name) {
  const b = await blobs.blob(blobId); if (!b) { toast('檔案不在這台裝置上，等同步完再試', { tone: 'warn' }); return '#/assets'; } const old = assets.all().find((a) => a.files?.some((f) => f.blobId === blobId)); if (old) return '#/assets/' + old.id;
  const file = new File([b], name || '素材', { type: b.type }), kind = guessKind(file.name, b.type), saved = { blobId, name: file.name, size: b.size, mime: b.type }, a = assets.add({ title: splitName(file.name)[0], kind, files: [saved], ...(await preview(file, kind, saved)) }); return '#/assets/' + a.id;
}
