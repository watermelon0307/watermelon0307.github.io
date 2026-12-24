// 素材箱的資料：每個素材是資料庫裡的一筆，作者、來源、授權、用在哪裡都跟著它。
import { defineBook, field as F, option as O } from '../home/life/book.mjs';
import { typeOf, extFor } from '../files/types.mjs';
import { LICENSES } from './licenses.mjs';

export const KINDS = [
  { id: 'pic', name: '圖片', icon: 'image' }, { id: 'texture', name: '材質', icon: 'grid-2x2' }, { id: 'model', name: '3D 模型', icon: 'box' }, { id: 'music', name: '音樂', icon: 'music' }, { id: 'sound', name: '音效', icon: 'audio-lines' }, { id: 'font', name: '字體', icon: 'type' }, { id: 'brush', name: '筆刷', icon: 'brush' },
  { id: 'palette', name: '色票', icon: 'palette' }, { id: 'ui', name: '介面', icon: 'layout-template' }, { id: 'video', name: '影片', icon: 'film' }, { id: 'other', name: '其他', icon: 'file' }
];
export const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS.at(-1);
export const assets = defineBook({
  system: 'assets', part: 'asset', title: '素材', icon: 'shapes', color: 'taro', home: '#/assets',
  fields: [F('kind', '種類', 'select', { options: KINDS.map((k) => O(k.id, k.name)) }), F('photo', '預覽', 'image'), F('author', '作者', 'text'), F('source', '來源', 'text'), F('license', '授權', 'select', { options: LICENSES.map((l) => O(l.id, l.name)) }), F('commercial', '可以商用', 'select', { options: [O('yes', '可以', 'matcha'), O('no', '不行', 'strawberry')] }), F('works', '用在哪些作品', 'relation', { relation: { kind: 'project', many: true } }), F('price', '買多少', 'currency'), F('bought', '哪天拿到', 'date'), F('note', '筆記', 'longtext')]
});
const EXT = { model: ['glb', 'gltf', 'obj', 'stl', 'fbx', 'blend', 'vrm', 'pmx', 'dae', '3ds', 'max', 'c4d', 'usdz'], font: ['ttf', 'otf', 'woff', 'woff2', 'ttc'], brush: ['abr', 'sut', 'brush', 'brushset', 'kpp', 'myb', 'tpl'], palette: ['ase', 'aco', 'gpl', 'act', 'swatches'] };
export const SHOWN_3D = ['glb', 'gltf', 'obj', 'stl', 'vrm'];
/** 看檔名猜種類；猜錯可以改 */
export function guessKind(name, mime = '') { const ext = extFor(name, mime); for (const [k, list] of Object.entries(EXT)) if (list.includes(ext)) return k; const t = typeOf(name, mime); return t === 'image' || t === 'design' ? 'pic' : t === 'audio' ? 'sound' : t === 'video' ? 'video' : 'other'; }
export const fileOf = (a) => a?.files?.[0] || null;
export const extOf = (a) => { const f = fileOf(a); return f ? extFor(f.name, f.mime) : ''; };
/** 拿來分類的格式：同一種東西的兩種寫法算一種 */
const SAME = { jpeg: 'jpg', tif: 'tiff', mpeg: 'mpg', htm: 'html' };
export const formatOf = (a) => { const e = extOf(a).toLowerCase(); return SAME[e] || e; };
/** 真的有的格式，多的排前面 → [[ext, 幾個]] */
export function formatsIn(list) { const n = new Map(); for (const a of list) { const e = formatOf(a); if (e) n.set(e, (n.get(e) || 0) + 1); } return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); }
/** GIMP 色票檔（.gpl）→ [{ hex, name }]；Adobe .ase 也讀得懂 */
export function readGpl(text) { return String(text).split('\n').map((l) => /^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})\s*(.*)$/.exec(l)).filter(Boolean).map((m) => ({ hex: '#' + [1, 2, 3].map((i) => Math.min(255, +m[i]).toString(16).padStart(2, '0')).join(''), name: m[4].trim() })); }
export function readAse(buf) {
  const v = new DataView(buf), out = []; if (v.byteLength < 12 || v.getUint32(0) !== 0x41534546) return out; let at = 12; const n = v.getUint32(8), hex = (r, g, b) => '#' + [r, g, b].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('');
  for (let i = 0; i < n && at + 6 <= v.byteLength; i++) { const type = v.getUint16(at), len = v.getUint32(at + 2); let p = at + 6; at = p + len; if (type !== 1 || at > v.byteLength) continue; const chars = v.getUint16(p); p += 2; let name = ''; for (let k = 0; k < chars - 1; k++) name += String.fromCharCode(v.getUint16(p + k * 2)); p += chars * 2; const model = String.fromCharCode(...new Uint8Array(buf, p, 4)).trim(); p += 4; const f = (k) => v.getFloat32(p + k * 4); if (model === 'RGB') out.push({ hex: hex(f(0), f(1), f(2)), name }); else if (model === 'Gray') out.push({ hex: hex(f(0), f(0), f(0)), name }); else if (model === 'CMYK') out.push({ hex: hex((1 - f(0)) * (1 - f(3)), (1 - f(1)) * (1 - f(3)), (1 - f(2)) * (1 - f(3))), name }); }
  return out;
}
