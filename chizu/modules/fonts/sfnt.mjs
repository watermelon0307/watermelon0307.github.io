// 讀字體檔：名稱、授權、粗細、可變軸、包含哪些字。看得懂 TTF、OTF、TTC（第一套）與 WOFF；
// WOFF2 用的壓縮法瀏覽器沒有開放，只能用畫的比對（見 glyphs.mjs）。
import * as umd from '../../../vendor/fflate/fflate.umd.js';
const { inflateSync } = umd.default || globalThis.fflate;

const dec16 = new TextDecoder('utf-16be'), tagAt = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
export function kindOf(bytes) { const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (v.byteLength < 12) return null; const t = tagAt(v, 0); return t === 'wOF2' ? 'woff2' : t === 'wOFF' ? 'woff' : t === 'OTTO' ? 'otf' : t === 'ttcf' ? 'ttc' : t === 'true' || v.getUint32(0) === 0x10000 ? 'ttf' : null; }
function tablesOf(bytes, kind) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = new Map(), get = (o, n) => new DataView(bytes.buffer, bytes.byteOffset + o, n);
  if (kind === 'woff') { const n = v.getUint16(12); for (let i = 0; i < n; i++) { const o = 44 + i * 20, at = v.getUint32(o + 4), comp = v.getUint32(o + 8), orig = v.getUint32(o + 12); out.set(tagAt(v, o), () => { if (comp >= orig) return get(at, orig); const raw = inflateSync(bytes.subarray(at + 2, at + comp), { out: new Uint8Array(orig) }); return new DataView(raw.buffer, raw.byteOffset, raw.byteLength); }); } return out; }
  const base = kind === 'ttc' ? v.getUint32(12) : 0, n = v.getUint16(base + 4);
  for (let i = 0; i < n; i++) { const o = base + 12 + i * 16, at = v.getUint32(o + 8), len = Math.min(v.getUint32(o + 12), v.byteLength - at); if (len > 0) out.set(tagAt(v, o), () => get(at, len)); }
  return out;
}
// 名稱：先找繁中，再找英文，再隨便一個
function namesOf(t) {
  const count = t.getUint16(2), base = t.getUint16(4), all = {};
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 12, p = t.getUint16(o), lang = t.getUint16(o + 4), id = t.getUint16(o + 6), len = t.getUint16(o + 8), at = base + t.getUint16(o + 10); if (at + len > t.byteLength) continue; const raw = new Uint8Array(t.buffer, t.byteOffset + at, len);
    let s = ''; if (p === 3 || p === 0) s = dec16.decode(raw); else if (p === 1 && lang === 0) s = String.fromCharCode(...raw.filter((c) => c < 128)); if (!s.trim()) continue;
    (all[id] ||= {})[p === 3 ? lang : p === 1 ? 'mac' : 'uni'] ||= s.replace(/\0/g, '').trim();
  }
  const en = (id) => all[id]?.[0x409] || all[id]?.mac || all[id]?.uni || Object.values(all[id] || {})[0] || '', zh = (id) => all[id]?.[0x404] || all[id]?.[0xc04] || ''; return { en, any: (id) => zh(id) || en(id), zh };
}
function axesOf(t, names) { const off = t.getUint16(4), n = t.getUint16(8), size = t.getUint16(10), fx = (o) => t.getInt32(o) / 65536; return Array.from({ length: n }, (_, i) => { const o = off + i * size; return { tag: tagAt(t, o), min: fx(o + 4), def: fx(o + 8), max: fx(o + 12), name: AXIS[tagAt(t, o)] || names.any(t.getUint16(o + 18)) || tagAt(t, o) }; }); }
const AXIS = { wght: '粗細', wdth: '寬度', slnt: '傾斜', ital: '斜體', opsz: '視覺大小', GRAD: '濃度', SOFT: '圓潤', ROND: '圓角' };

/** 字元表 → 一個可以問 has(字碼) 的東西 */
export class Glyphs {
  constructor() { this.bits = new Uint8Array(0x6000); this.count = 0; }                // 0x30000 個字碼，一個字一個位元
  add(cp) { if (cp >= 0x30000 || this.has(cp)) return; this.bits[cp >> 3] |= 1 << (cp & 7); this.count++; }
  has(cp) { return cp < 0x30000 && !!(this.bits[cp >> 3] & (1 << (cp & 7))); }
}
function cmapOf(t) {
  const n = t.getUint16(2), subs = Array.from({ length: n }, (_, i) => ({ p: t.getUint16(4 + i * 8), e: t.getUint16(6 + i * 8), at: t.getUint32(8 + i * 8) })).filter((s) => s.at < t.byteLength).map((s) => ({ ...s, f: t.getUint16(s.at) })), pick = subs.find((s) => s.f === 12 && s.p !== 1) || subs.find((s) => s.f === 4 && s.p === 3 && s.e === 1) || subs.find((s) => s.f === 4) || subs.find((s) => s.f === 6 || s.f === 0), g = new Glyphs(); if (!pick) return g; const a = pick.at;
  if (pick.f === 12) { const k = t.getUint32(a + 12); for (let i = 0; i < k; i++) { const o = a + 16 + i * 12, s = t.getUint32(o), e = Math.min(t.getUint32(o + 4), 0x2ffff), gid = t.getUint32(o + 8); for (let c = s; c <= e; c++) if (gid + c - s) g.add(c); } }
  else if (pick.f === 4) { const k = t.getUint16(a + 6) / 2, E = a + 14, B = E + k * 2 + 2, D = B + k * 2, R = D + k * 2; for (let i = 0; i < k; i++) { const e = t.getUint16(E + i * 2), s = t.getUint16(B + i * 2), d = t.getUint16(D + i * 2), r = t.getUint16(R + i * 2); for (let c = s; c <= e && c < 0xffff; c++) { let gid; if (!r) gid = (c + d) & 0xffff; else { const o = R + i * 2 + r + (c - s) * 2; gid = o + 1 < t.byteLength ? t.getUint16(o) : 0; } if (gid) g.add(c); } } }
  else if (pick.f === 6) { const s = t.getUint16(a + 6), k = t.getUint16(a + 8); for (let i = 0; i < k; i++) if (t.getUint16(a + 10 + i * 2)) g.add(s + i); } else for (let c = 0; c < 256; c++) if (t.getUint8(a + 6 + c)) g.add(c);
  return g;
}
/** 回傳 { kind, family, familyEn, style, weight, italic, axes, license…, glyphs }；woff2 只回 { kind } */
export function readFont(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer), kind = kindOf(bytes); if (!kind) throw new Error('這不是字體檔。可以放 TTF、OTF、WOFF 或 WOFF2'); if (kind === 'woff2') return { kind };
  let T; try { T = tablesOf(bytes, kind); } catch { throw new Error('這個字體檔壞掉了，打不開'); } const get = (n) => { try { return T.get(n)?.(); } catch { return null; } }, nt = get('name'), N = nt ? namesOf(nt) : { en: () => '', any: () => '', zh: () => '' }, os = get('OS/2'), fv = get('fvar'), cm = get('cmap'); if (!cm) throw new Error('這個字體檔不完整，少了字元表');
  const style = N.en(17) || N.en(2) || 'Regular';
  return { kind, family: N.zh(16) || N.zh(1) || N.en(16) || N.en(1), familyEn: N.en(16) || N.en(1), style, weight: os ? os.getUint16(4) || 400 : 400, italic: /italic|oblique/i.test(style), fsType: os ? os.getUint16(8) : 0, axes: fv ? axesOf(fv, N) : [], version: N.en(5), designer: N.any(9), license: N.any(13), licenseUrl: N.en(14), copyright: N.any(0), sample: N.any(19), glyphs: cmapOf(cm) };
}
