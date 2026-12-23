// 讀外掛檔（.zip、單一 .json、單一 .js）和打包成 zip。這裡只看內容，不會執行。
//
//   zip   裡面有 manifest.json，其他檔案放旁邊（可以多一層資料夾）
//   json  整份就是說明書；程式寫在 code，其他檔案寫在 files:{ "skills/a.md":"…" }
//   js    開頭用 /* chizu { …說明書… } */，下面接程式
import { readManifest, needsCode } from './manifest.mjs';

export const LIMITS = { pack: 5 << 20, open: 20 << 20, files: 300, code: 2 << 20 };
const MB = (n) => `${Math.round(n / 1048576)} MB`;
export class PackError extends Error { constructor(message, list = []) { super(message); this.name = 'PackError'; this.list = list; } }
const enc = new TextEncoder(), dec = new TextDecoder();

export async function hashOf(bytes) { const h = await crypto.subtle.digest('SHA-256', bytes); return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
/** 檔名安不安全：不收絕對路徑、..、反斜線、磁碟代號和看不見的字，免得解開時寫到別的地方 */
export function badPath(name) {
  const s = String(name); if (!s || s.length > 200) return '檔名是空的或太長';
  if (/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e]/.test(s)) return '檔名裡有看不見的字'; if (s.includes('\\')) return '檔名裡有反斜線';
  if (/^[/~]/.test(s) || /^[a-z]:/i.test(s)) return '檔名是絕對路徑'; return s.split('/').some((p) => p === '..' || p === '.') ? '檔名想跳到別的資料夾' : '';
}

async function openZip(bytes) {
  const { unzip, listZip } = await import('../fmt/zip.mjs'); let list;
  try { list = listZip(bytes); } catch { throw new PackError('這個 zip 打不開，可能沒有下載完整'); }
  const files = list.filter((e) => !e.dir && !/\/$/.test(e.name)), junk = (n) => /(^|\/)(__MACOSX|\.DS_Store|\._)/.test(n);
  for (const e of files) { const why = badPath(e.odd || e.name); if (why) throw new PackError(`這個外掛檔不安全，沒有打開：${why}（${String(e.odd || e.name).slice(0, 60)}）`); }
  if (files.length > LIMITS.files) throw new PackError(`裡面有 ${files.length} 個檔案，最多 ${LIMITS.files} 個`);
  if (files.reduce((n, e) => n + (e.size || 0), 0) > LIMITS.open) throw new PackError(`解開後超過 ${MB(LIMITS.open)}，沒有打開`);
  let out; try { out = await unzip(bytes, { maxBytes: LIMITS.open }); } catch (e) { throw new PackError(/太大|超過/.test(e.message) ? e.message : '這個 zip 解不開，可能壞了'); }
  const map = new Map(); for (const [name, data] of out instanceof Map ? out : Object.entries(out)) if (!junk(name) && !name.endsWith('/')) map.set(name, data?.data || data);
  const at = [...map.keys()].filter((n) => /(^|\/)manifest\.json$/.test(n)).sort((a, b) => a.length - b.length)[0]; if (!at) throw new PackError('裡面沒有 manifest.json，這不是芝芝的外掛');
  const root = at.slice(0, -'manifest.json'.length); if (root.split('/').length > 3) throw new PackError('manifest.json 放得太裡面了，要在最外層或第一層資料夾');
  return { raw: json(dec.decode(map.get(at)), 'manifest.json'), files: new Map([...map].filter(([n]) => n.startsWith(root) && n !== at).map(([n, d]) => [n.slice(root.length), d])) };
}
function json(text, where) { try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { const at = /position (\d+)/.exec(e.message)?.[1], line = /line (\d+)/.exec(e.message)?.[1] || (at && text.slice(0, +at).split('\n').length); throw new PackError(`${where} 的 JSON 寫法有錯${line ? `，在第 ${line} 行附近` : ''}`); } }
function openJSON(text) {
  const o = json(text, '這個檔案'), raw = o.manifest && typeof o.manifest === 'object' ? o.manifest : o, files = new Map();
  for (const [n, v] of Object.entries(o.files && typeof o.files === 'object' ? o.files : {})) { const why = badPath(n); if (why) throw new PackError(`這個外掛檔不安全，沒有打開：${why}`); files.set(n, enc.encode(typeof v === 'string' ? v : JSON.stringify(v))); }
  if (typeof (o.code ?? raw.code) === 'string') files.set(raw.main || 'main.js', enc.encode(o.code ?? raw.code)); const { code, files: _f, ...rest } = raw; return { raw: rest, files };
}
const HEAD = /^\s*\/\*!?\s*chizu\s*(\{[\s\S]*?\})\s*\*\//;
export const isExtJS = (text) => HEAD.test(text);
function openJS(text) { const m = HEAD.exec(text); if (!m) throw new PackError('這個 .js 開頭沒有外掛的說明。要用 /* chizu { … } */ 寫上名稱和版本'); const raw = json(m[1], '開頭的說明'); return { raw, files: new Map([[raw.main || 'main.js', enc.encode(text)]]) }; }

/**
 * 讀一個外掛檔 → { manifest, files, code, hash, size, bytes }；有問題丟 PackError（message 可以直接給人看，list 是逐條的問題）
 * @param {Uint8Array|string} input
 */
export async function readPack(input) {
  const bytes = typeof input === 'string' ? enc.encode(input) : input instanceof Uint8Array ? input : new Uint8Array(input);
  if (!bytes.length) throw new PackError('這個檔案是空的'); if (bytes.length > LIMITS.pack) throw new PackError(`這個檔案有 ${(bytes.length / 1048576).toFixed(1)} MB，外掛最多 ${MB(LIMITS.pack)}`);
  const text = () => dec.decode(bytes), isZip = bytes[0] === 0x50 && bytes[1] === 0x4b, first = isZip ? '' : text().replace(/^\uFEFF/, '').trimStart()[0];
  if (!isZip && first !== '{' && first !== '/') throw new PackError('這不是芝芝的外掛。外掛是 .zip、.json 或 .js 檔');
  const { raw, files } = isZip ? await openZip(bytes) : first === '{' ? openJSON(text()) : openJS(text());
  if (!isZip && first === '{' && typeof raw.chizu === 'string' && !raw.id && /^(look|app|pet|persona|template|flow)$/.test(raw.chizu)) throw Object.assign(new PackError('這是芝芝的檔案，但不是外掛'), { other: raw.chizu });
  const { ok, manifest, errors } = readManifest(raw); if (!ok) throw new PackError(errors.length > 1 ? `說明書有 ${errors.length} 個地方要改` : errors[0], errors);
  let code = ''; if (needsCode(manifest)) { const f = files.get(manifest.main); if (!f) throw new PackError(`說明書說程式在 ${manifest.main}，可是裡面沒有這個檔案`); if (f.length > LIMITS.code) throw new PackError(`程式太大了，最多 ${MB(LIMITS.code)}`); code = dec.decode(f); }
  return { manifest: await inlineFiles(manifest, files), files, code, hash: await hashOf(bytes), size: bytes.length, bytes };
}
// 純資料的零件可以把內容放在旁邊的檔案（file:'skills/a.md'），先讀進來，後面就不用再管檔案
async function inlineFiles(m, files) {
  const out = { ...m };
  for (const key of ['skills', 'flows', 'templates', 'themes', 'languages', 'hats', 'canvas']) if (m[key]) out[key] = m[key].map((p) => {
    if (typeof p.file !== 'string') return p; const f = files.get(p.file); if (!f) throw new PackError(`${key} 的「${p.name}」說內容在 ${p.file}，可是裡面沒有這個檔案`);
    const t = dec.decode(f), { file, ...rest } = p; return { ...rest, ...(/\.json$/i.test(file) ? { data: json(t, file) } : { text: t }) };
  });
  return out;
}
/** 打包成 zip。files：{ 檔名: 文字或 Uint8Array } */
export async function makeZip(manifest, files = {}) { const { zip } = await import('../fmt/zip.mjs'); return zip({ 'manifest.json': JSON.stringify(manifest, null, 2), ...files }); }
