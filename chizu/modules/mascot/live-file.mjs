// 讀使用者自己的 Live2D 模型：一個 zip，或整個資料夾的檔案。只認 Cubism 3 以上匯出的檔案（model3.json＋moc3＋貼圖）。
// 先檢查缺了什麼，再挑出模型真的用到的檔案，包成一包存在這台裝置。這裡只看檔案，不畫圖、不碰畫面。
//
//   readLive(files) → { title, bytes, motions:[名稱], exps:[名稱], map, lost, more }　壞的、缺的會丟出白話錯誤
//   openPack(bytes) → { settings, files:[{ path, type, bytes }] }　交給畫圖那一頁
//   partOf(body, 芝芝的姿勢) → { motion, exp }
import { zip, unzip, toText } from '../../fmt/zip.mjs';

const BIG = 120e6, HEAD = 'chizu-live2d.json', WHOLE = '把整個模型資料夾壓成一個 zip，再放一次。', AGAIN = '重新下載或匯出一次再試。';
const USE = /\.(json|moc3|png|jpe?g|webp)$/i, TYPE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', json: 'application/json' };
const nameOf = (p) => p.split('/').pop(), folderOf = (p) => p.slice(0, p.lastIndexOf('/') + 1), junk = (p) => /(^|\/)(__MACOSX|\.[^/]+|thumbs\.db|desktop\.ini)(\/|$)/i.test(p);
const flat = (p) => p.replace(/\\/g, '/').split('/').reduce((a, s) => (s === '..' ? a.slice(0, -1) : !s || s === '.' ? a : [...a, s]), []).join('/').normalize('NFC');
const fail = (text) => { throw new Error(text); }, heavy = (n) => n > BIG && fail('這個模型超過 120 MB，手機會跑不動。先把貼圖縮小再放進來。');
export const isLive = (f) => /\.(zip|rar|7z|moc3?|model3\.json|cmo3|can3)$/i.test(f.name);

// ---------- 讀檔 ----------
// 用不到的種類只記名字、不讀內容，等一下才說得出「你放的是什麼」
export async function gather(files) {
  const list = [...files], got = new Map(); let size = 0; if (!list.length) fail('沒有選到檔案。');
  if (list.length === 1 && !USE.test(list[0].name)) return fromZip(list[0]);
  if (list.every((f) => /\.zip$/i.test(f.name))) fail('一次放一個模型就好。');
  for (const f of list) { const p = flat(f.webkitRelativePath || f.name); if (junk(p)) continue; if (!USE.test(p)) { got.set(p, null); continue; } heavy(size += f.size); got.set(p, new Uint8Array(await f.arrayBuffer())); }
  return got;
}
async function fromZip(f) {
  heavy(f.size); const b = new Uint8Array(await f.arrayBuffer()), got = new Map(); let size = 0;
  if ((b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72) || (b[0] === 0x37 && b[1] === 0x7A)) fail('這是 RAR 或 7z，這裡只讀得懂 zip。解開後重新壓成 zip，再放一次。');
  if (b[0] !== 0x50 || b[1] !== 0x4B) fail(/\.zip$/i.test(f.name) ? `「${f.name}」不是完整的 zip。${AGAIN}` : otherKind([f.name]));
  const out = unzip(b, { maxBytes: Infinity, filter: (e) => { if (e.dir || junk(e.name)) return false; if (!USE.test(e.name)) { got.set(flat(e.name), null); return false; } heavy(size += e.size); return true; } });
  for (const [p, v] of Object.entries(out)) got.set(flat(p), v); return got;
}
// 沒有 model3.json：看看裡面有什麼，直接說該怎麼辦
function otherKind(paths) {
  const has = (re) => paths.some((p) => re.test(p));
  if (has(/\.(cmo3|can3)$/i)) return '這是 Cubism Editor 的工程檔。在 Editor 裡匯出成 moc3，再把匯出的資料夾放進來。';
  if (has(/\.moc3$/i)) return `少了 model3.json，它要和 moc3 放在一起。${WHOLE}`;
  if (has(/\.moc$|\.model\.json$/i)) return '這是 Cubism 2 的舊格式。用 Cubism Editor 打開，重新匯出成 Cubism 3 以上再放進來。';
  if (has(/\.(vrm|glb)$/i)) return '這是 3D 模型，請用「3D 模型」那一顆放。';
  if (has(/\.(zip|rar|7z)$/i)) return '壓縮檔裡面還有壓縮檔。先解開，放裡面那一個。';
  return `這裡面沒有 Live2D 模型。要有 model3.json、moc3 和貼圖。`;
}

// ---------- 檢查 ----------
// 模型裡寫的路徑和實際的檔名常常大小寫不同、多一層資料夾，或只選到檔案沒有資料夾：照這個順序找
function finder(got, root) {
  const low = new Map(), base = new Map(); for (const p of got.keys()) if (got.get(p)) { low.set(p.toLowerCase(), p); const b = nameOf(p).toLowerCase(); base.set(b, base.has(b) ? null : p); }
  return (ref) => { if (typeof ref !== 'string' || !ref) return null; let r = ref; try { r = decodeURIComponent(ref); } catch { /* 檔名裡本來就有 % */ } for (const t of [root + ref, root + r, ref, r]) { const p = low.get(flat(t).toLowerCase()); if (p) return p; } return base.get(nameOf(flat(r)).toLowerCase()) || null; };
}
const fresh = (list, name) => { let n = name, i = 2; while (list.includes(n)) n = `${name} ${i++}`; return n; }, short = (s) => [...s].slice(0, 24).join('');
export function check(got) {
  const paths = [...got.keys()], heads = paths.filter((p) => got.get(p) && /\.model3\.json$/i.test(p)).sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length); if (!heads.length) fail(otherKind(paths));
  const head = heads[0], root = folderOf(head); let json = null; try { json = JSON.parse(toText(got.get(head))); } catch { fail(`「${nameOf(head)}」讀不懂，檔案可能壞了。${AGAIN}`); }
  const R = json?.FileReferences; if (typeof R?.Moc !== 'string' || !Array.isArray(R.Textures) || !R.Textures.length) fail(`「${nameOf(head)}」的內容不完整，沒寫模型或貼圖在哪裡。${AGAIN}`);
  const find = finder(got, root), keep = new Map(), need = [R.Moc, ...R.Textures], gone = need.filter((r) => !find(r)).map((r) => `「${nameOf(flat(String(r)))}」`); if (gone.length) fail(`少了${gone.slice(0, 3).join('')}${gone.length > 3 ? `等 ${gone.length} 個檔案` : ''}。${WHOLE}`);
  const take = (ref) => { const p = find(ref); if (p) keep.set(p, got.get(p)); return p; }, moc = got.get(find(R.Moc)); if (toText(moc.slice(0, 4)) !== 'MOC3') fail(`「${nameOf(find(R.Moc))}」不是正確的模型檔，可能壞了或有加密。${AGAIN}`);
  const refs = { Moc: take(R.Moc), Textures: R.Textures.map(take) }, motions = [], exps = [], M = {}, E = []; let lost = 0;
  for (const k of ['Physics', 'Pose']) if (R[k]) { const p = take(R[k]); if (p) refs[k] = p; else lost++; }
  const addMotion = (name, p, m = {}) => { const n = fresh(motions, short(name)); motions.push(n); M[n] = [{ File: p, ...(m.FadeInTime >= 0 && { FadeInTime: +m.FadeInTime }), ...(m.FadeOutTime >= 0 && { FadeOutTime: +m.FadeOutTime }) }]; };      // 動作附的聲音不帶，桌寵不出聲
  const addExp = (name, p) => { const n = fresh(exps, short(name)); exps.push(n); E.push({ Name: n, File: p }); }, bare = (p, re) => nameOf(p).replace(re, '');
  for (const [g, l] of Object.entries(R.Motions || {})) for (const [i, m] of (Array.isArray(l) ? l : []).entries()) { const p = take(m?.File); if (p) addMotion(!g ? bare(p, /(\.motion3)?\.json$/i) : l.length > 1 ? `${g} ${i + 1}` : g, p, m); else lost++; }
  for (const x of Array.isArray(R.Expressions) ? R.Expressions : []) { const p = take(x?.File); if (p) addExp(String(x.Name || bare(p, /(\.exp3)?\.json$/i)), p); else lost++; }
  // 直播用的模型常常只把動作、表情放在資料夾裡，沒寫進 model3.json：一起收
  for (const p of paths) if (got.get(p) && p.startsWith(root) && !keep.has(p)) { if (/\.motion3\.json$/i.test(p)) addMotion(bare(p, /\.motion3\.json$/i), take(p.slice(root.length))); else if (/\.exp3\.json$/i.test(p)) addExp(bare(p, /\.exp3\.json$/i), take(p.slice(root.length))); }
  const own = bare(head, /\.model3\.json$/i), title = [.../^(model|index|main)?$/i.test(own) && root ? nameOf(root.slice(0, -1)) : own].slice(0, 16).join('') || '我的 Live2D';
  const settings = { Version: 3, FileReferences: { ...refs, ...(E.length && { Expressions: E }), ...(motions.length && { Motions: M }) }, Groups: (Array.isArray(json.Groups) ? json.Groups : []).filter((g) => Array.isArray(g?.Ids)), HitAreas: [] };
  return { title, settings, keep, motions, exps, map: guess(motions, exps), lost, more: heads.length - 1 };
}
export async function readLive(files) { const { settings, keep, ...rest } = check(await gather(files)); return { ...rest, bytes: zip({ [HEAD]: JSON.stringify(settings), ...Object.fromEntries(keep) }, { level: 0 }) }; }

export function openPack(bytes) {
  const out = unzip(bytes), head = out[HEAD]; if (!head) fail('這個角色的檔案不完整，請重新放一次。');
  return { settings: JSON.parse(toText(head)), files: Object.entries(out).filter(([p]) => p !== HEAD).map(([path, b]) => ({ path, type: TYPE[path.split('.').pop().toLowerCase()] || 'application/octet-stream', bytes: b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer })) };
}

// ---------- 芝芝的姿勢 ↔ 模型的動作、表情 ----------
export const PARTS = ['idle', 'rest', 'read', 'work', 'cheese', 'music', 'create', 'remind', 'tap'];
const LIKE = { idle: /idle|stand|breath|loop|待機|站/i, rest: /sleep|rest|nap|doze|睡|休/i, read: /read|book|讀|書/i, work: /work|typing|think|study|工作|思考/i, cheese: /eat|food|drink|snack|cheese|吃|喝/i, music: /music|sing|dance|song|歌|舞/i, create: /draw|paint|creat|畫|創/i, remind: /call|notice|hello|wave|surpris|提醒|揮|驚/i, tap: /tap|touch|poke|flick|smile|happy|joy|點|摸|笑|開心/i };
// 名字看得懂的先配好，其他的使用者自己選
export function guess(motions, exps) { return Object.fromEntries(PARTS.map((k) => { const motion = motions.find((n) => LIKE[k].test(n)) || ''; return [k, { motion, exp: (!motion && k !== 'idle' && exps.find((n) => LIKE[k].test(n))) || '' }]; })); }
const SAME = { run: 'work', think: 'work', wait: 'remind', happy: 'tap', done: 'tap', wave: 'tap' };
export function partOf(body, state) { const one = body.map?.[SAME[state] || state] || {}, idle = body.map?.idle || {}; return { motion: one.motion || idle.motion || '', exp: one.exp || idle.exp || '' }; }
