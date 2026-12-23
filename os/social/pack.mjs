// 把一群檔案包成 zip（不壓縮，照片本來就壓過了）。沒有相依、不碰畫面，瀏覽器和測試都能用。
//   const z = new Pack(); await z.add('資料.json', '…'); await z.add('圖片/1.jpg', uint8); const blob = z.blob();
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export const crc = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const enc = new TextEncoder();
/** 可以當檔名的字：拿掉路徑符號與看不見的字，最多 60 字 */
export const safe = (s) => (String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60).trim()) || '未命名';
export class Pack {
  constructor(at = new Date()) { this.parts = []; this.dir = []; this.size = 0; this.names = new Set(); this.time = [(at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1), ((Math.max(1980, at.getFullYear()) - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate()]; }
  /** 放一個檔案；同名的自動加編號。回傳實際用的路徑 */
  add(path, data) {
    const u = typeof data === 'string' ? enc.encode(data) : data, dot = path.lastIndexOf('.'), [a, b] = dot > path.lastIndexOf('/') ? [path.slice(0, dot), path.slice(dot)] : [path, '']; let p = path;
    for (let n = 2; this.names.has(p.toLowerCase()); n++) p = `${a} (${n})${b}`; this.names.add(p.toLowerCase());
    const name = enc.encode(p), sum = crc(u), head = (sig, more) => { const v = new DataView(new ArrayBuffer(more ? 46 : 30)); let o = 0; const s = (x) => { v.setUint16(o, x, true); o += 2; }, l = (x) => { v.setUint32(o, x >>> 0, true); o += 4; };
      l(sig); if (more) s(20); s(20); s(0x800); s(0); s(this.time[0]); s(this.time[1]); l(sum); l(u.length); l(u.length); s(name.length); s(0); if (more) { s(0); s(0); s(0); l(0); l(this.size); } return new Uint8Array(v.buffer); };
    this.dir.push(head(0x02014b50, true), name); const h = head(0x04034b50); this.parts.push(h, name, new Blob([u])); this.size += h.length + name.length + u.length; return p;
  }
  blob() {
    const n = this.dir.length / 2, len = this.dir.reduce((a, x) => a + x.length, 0), v = new DataView(new ArrayBuffer(22));
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, n, true); v.setUint16(10, n, true); v.setUint32(12, len, true); v.setUint32(16, this.size, true);
    return new Blob([...this.parts, ...this.dir, v], { type: 'application/zip' });
  }
}
