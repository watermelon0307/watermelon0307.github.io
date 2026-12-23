// WebSocket 伺服端需要的那一點點：握手、拆封包、組封包。只收瀏覽器送來的（一定有遮罩），一則最多 24 MB。
import { createHash } from 'node:crypto';

const MAX = 24 << 20;
export const acceptOf = (key) => createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
export function frame(op, data = Buffer.alloc(0)) {
  const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); } return Buffer.concat([head, data]);
}
/** 包住一條 socket → { send(文字), close(碼), onText, onClose } */
export function wrap(socket, first) {
  const me = { onText: null, onClose: null, open: true, send(t) { if (me.open) socket.write(frame(1, Buffer.from(t))); }, close(code = 1000) { if (!me.open) return; const b = Buffer.alloc(2); b.writeUInt16BE(code); socket.write(frame(8, b)); end(); } };
  let buf = first?.length ? Buffer.from(first) : Buffer.alloc(0), parts = [], size = 0, alive = true; const beat = setInterval(() => { if (!alive) return end(); alive = false; socket.write(frame(9)); }, 25000); beat.unref();
  function end() { if (!me.open) return; me.open = false; clearInterval(beat); socket.end(); setTimeout(() => socket.destroy(), 500).unref(); me.onClose?.(); }
  function read() {
    while (buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80; let n = buf[1] & 127, at = 2; if (!masked || buf[0] & 0x70) return me.close(1002); if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; const big = buf.readBigUInt64BE(2); if (big > BigInt(MAX)) return me.close(1009); n = Number(big); at = 10; }
      if (n + size > MAX) return me.close(1009); if (buf.length < at + 4 + n) return; const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) data[i] ^= mask[i & 3]; buf = buf.subarray(at + 4 + n); alive = true;
      if (op === 8) return me.close(1000); if (op === 9) { socket.write(frame(10, data)); continue; } if (op === 10) continue; if (op !== 0 && op !== 1) return me.close(1003); parts.push(data); size += n; if (fin) { const t = Buffer.concat(parts).toString('utf8'); parts = []; size = 0; me.onText?.(t); }
    }
  }
  socket.on('data', (d) => { buf = Buffer.concat([buf, d]); read(); }); socket.on('close', end); socket.on('error', end); if (buf.length) setImmediate(read); return me;
}
