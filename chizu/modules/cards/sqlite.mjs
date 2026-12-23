// 只讀的小型 SQLite 讀取器：為了打開 Anki 的牌組檔，不需要整套資料庫。
//   const db = openSqlite(bytes)   db.has('notes')   db.columns('notes')   for (const row of db.rows('notes')) row.flds
// 看得懂一般資料表、WITHOUT ROWID 資料表、放不下而接到別頁的長內容；不支援索引查詢、檢視表、加密。
// 格式說明：https://www.sqlite.org/fileformat2.html
export class SqliteError extends Error { constructor(m) { super(m); this.name = 'SqliteError'; } }
const MAGIC = 'SQLite format 3\u0000', utf8 = new TextDecoder(), latin = (b) => String.fromCharCode(...b);
export const isSqlite = (b) => b?.length > 100 && latin(b.subarray(0, 16)) === MAGIC;

export function openSqlite(bytes) {
  if (!isSqlite(bytes)) throw new SqliteError('這不是 SQLite 資料庫檔');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), u16 = (o) => view.getUint16(o), u32 = (o) => view.getUint32(o);
  const size = u16(16) === 1 ? 65536 : u16(16), usable = size - bytes[20], enc = [null, 'utf-8', 'utf-16le', 'utf-16be'][u32(56)] || 'utf-8', text = enc === 'utf-8' ? utf8 : new TextDecoder(enc);
  if (size < 512 || usable < 480) throw new SqliteError('檔案開頭壞掉了，讀不出頁面大小');
  const pages = Math.floor(bytes.length / size), at = (p) => { if (!(p >= 1 && p <= pages)) throw new SqliteError('檔案不完整，有一部分讀不到。請重新匯出一次再試'); return (p - 1) * size; };
  // 變動長度的整數（最多 9 個位元組）。Anki 的編號是毫秒時間，一般數字就放得下
  let pos = 0; const varint = (o) => { let n = 0; for (let i = 0; i < 8; i++) { const b = bytes[o + i]; n = n * 128 + (b & 127); if (b < 128) { pos = o + i + 1; return n; } } n = n * 256 + bytes[o + 8]; pos = o + 9; return n; };

  // 一格的內容：放得下的直接切，放不下的照著鏈結一頁一頁接起來
  const payload = (o, len, index) => {
    const max = index ? Math.floor(((usable - 12) * 64) / 255) - 23 : usable - 35, min = Math.floor(((usable - 12) * 32) / 255) - 23;
    if (len <= max) return bytes.subarray(o, o + len);
    const k = min + ((len - min) % (usable - 4)), first = k <= max ? k : min, out = new Uint8Array(len); out.set(bytes.subarray(o, o + first)); let got = first, next = u32(o + first), guard = 0;
    while (got < len) { const p = at(next), n = Math.min(len - got, usable - 4); out.set(bytes.subarray(p + 4, p + 4 + n), got); got += n; next = u32(p); if (++guard > pages) throw new SqliteError('檔案裡的連結繞成一圈，讀不下去'); }
    return out;
  };
  const values = (b) => {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = []; let i = 0;
    const read = () => { let n = 0; for (let k = 0; k < 9; k++) { const x = b[i++]; if (k === 8) return n * 256 + x; n = n * 128 + (x & 127); if (x < 128) return n; } return n; };
    const head = read(), types = []; while (i < head) types.push(read()); let o = head;
    for (const t of types) {
      if (t >= 12) { const n = (t - (t % 2 ? 13 : 12)) / 2, part = b.subarray(o, o + n); out.push(t % 2 ? text.decode(part) : part); o += n; continue; }
      switch (t) {
        case 0: out.push(null); break; case 8: out.push(0); break; case 9: out.push(1); break;
        case 1: out.push(v.getInt8(o)); o += 1; break; case 2: out.push(v.getInt16(o)); o += 2; break;
        case 3: out.push(((v.getInt8(o) << 16) | v.getUint16(o + 1))); o += 3; break; case 4: out.push(v.getInt32(o)); o += 4; break;
        case 5: out.push(v.getInt16(o) * 4294967296 + v.getUint32(o + 2)); o += 6; break; case 6: out.push(Number(v.getBigInt64(o))); o += 8; break;
        case 7: out.push(v.getFloat64(o)); o += 8; break; default: throw new SqliteError('有一格的格式不認得');
      }
    }
    return out;
  };
  function* walk(page, seen = new Set()) {
    if (seen.has(page)) throw new SqliteError('檔案裡的連結繞成一圈，讀不下去'); seen.add(page);
    const base = at(page), o = base + (page === 1 ? 100 : 0), kind = bytes[o], n = u16(o + 3), inner = kind === 5 || kind === 2, list = o + (inner ? 12 : 8);
    if (![2, 5, 10, 13].includes(kind)) throw new SqliteError('有一頁讀不出來，檔案可能壞了。請重新匯出一次再試');
    for (let i = 0; i < n; i++) {
      let c = base + u16(list + i * 2);
      if (inner) { yield* walk(u32(c), seen); c += 4; if (kind === 5) continue; }
      const len = varint(c); let row = null, s = pos; if (kind === 13) { row = varint(s); s = pos; }
      yield { row, values: values(payload(s, len, kind !== 13)) };
    }
    if (inner) yield* walk(u32(o + 8), seen);
  }
  const tables = new Map(); for (const { values: [type, name, , root, sql] } of walk(1)) if (type === 'table' && root) tables.set(name, { root, ...columnsOf(sql) });
  const need = (name) => { const t = tables.get(name); if (!t) throw new SqliteError(`資料庫裡沒有「${name}」這張表`); return t; };
  return {
    has: (name) => tables.has(name), names: () => [...tables.keys()], columns: (name) => need(name).cols.slice(),
    *rows(name) { const t = need(name); for (const { row, values: v } of walk(t.root)) { const o = {}; t.stored.forEach((c, i) => { o[c] = v[i] ?? null; }); if (t.rowid) o[t.rowid] = row; yield o; } }
  };
}

// 從 CREATE TABLE 讀出欄位名稱與實際存放的順序
export function columnsOf(sql) {
  const s = String(sql || '').replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' '), from = s.indexOf('('), end = s.lastIndexOf(')'), parts = []; let deep = 0, buf = '', q = '';
  for (const c of s.slice(from + 1, end)) { if (q) { buf += c; if (c === q) q = ''; continue; } if ('"\'`['.includes(c)) { q = c === '[' ? ']' : c; buf += c; continue; } if (c === '(') deep++; if (c === ')') deep--; if (c === ',' && !deep) { parts.push(buf); buf = ''; } else buf += c; }
  if (buf.trim()) parts.push(buf);
  const bare = (x) => x.trim().replace(/^["'`[]|["'`\]]$/g, ''), cols = [], keys = []; let rowid = null; const without = /without\s+rowid/i.test(s.slice(end));
  for (const p of parts.map((x) => x.trim()).filter(Boolean)) {
    const pk = /^(?:constraint\s+\S+\s+)?primary\s+key\s*\(([^)]*)\)/i.exec(p); if (pk) { keys.push(...pk[1].split(',').map((x) => bare(x.trim().split(/\s+/)[0]))); continue; }
    if (/^(?:constraint|unique|check|foreign)\b/i.test(p)) continue;
    const m = /^("[^"]*"|'[^']*'|`[^`]*`|\[[^\]]*\]|\S+)([\s\S]*)$/.exec(p), name = bare(m[1]); cols.push(name);
    if (/\bprimary\s+key\b/i.test(m[2])) { if (/^\s*integer\s/i.test(m[2]) && !without) rowid = name; else keys.push(name); }
  }
  return { cols, rowid, stored: without ? [...keys, ...cols.filter((c) => !keys.includes(c))] : cols };
}
