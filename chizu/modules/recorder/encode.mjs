// 把聲音存成檔案：WAV 每個瀏覽器都行；壓縮的格式用瀏覽器自己的編碼器，有哪些就列哪些。
//   const enc = await encoder('opus', { rate })；await enc.push(Float32Array)…；const blob = await enc.finish()
import { oops, joinBytes } from '../media/engine/bytes.mjs';

export const FORMATS = {
  opus: { id: 'opus', name: 'WebM', note: '檔案小，電腦和安卓都能放', ext: 'webm', mime: 'audio/webm', codec: 'opus', bps: 64000, rate: 48000 },
  aac: { id: 'aac', name: 'AAC', note: '檔案小，蘋果的裝置也能放', ext: 'aac', mime: 'audio/aac', codec: 'mp4a.40.2', bps: 96000, rate: 48000 },
  wav: { id: 'wav', name: 'WAV', note: '沒有壓縮，剪接軟體都收，檔案最大', ext: 'wav', mime: 'audio/wav', bps: 48000 * 16, rate: 48000 }
};
const works = async (f) => { try { return !!(await AudioEncoder.isConfigSupported({ codec: f.codec, sampleRate: f.rate, numberOfChannels: 1, bitrate: f.bps })).supported; } catch { return false; } };
let known = null;
/** 這個瀏覽器做得出哪些 → [FORMATS…]，一定有 WAV */
export const formats = () => (known ||= Promise.all([works(FORMATS.opus), works(FORMATS.aac)]).then(([o, a]) => [o && FORMATS.opus, a && FORMATS.aac, FORMATS.wav].filter(Boolean)));
/** 存回資料庫用哪一種：要小、而且這個瀏覽器自己放得出來 */
export async function best() { const a = new Audio(), can = { opus: a.canPlayType('audio/webm;codecs=opus'), aac: a.canPlayType('audio/aac'), wav: 'yes' }; return (await formats()).find((f) => can[f.id]); }
export const sizeFor = (f, seconds) => Math.round((f.bps / 8) * seconds * 1.03);

export async function encoder(id, { rate = 48000, bps } = {}) { return id === 'wav' ? wavFile(rate) : squeeze({ ...FORMATS[id], ...(bps && { bps }) }, rate, id === 'opus' ? webmFile(rate) : adtsFile(rate)); }

// ---------- WAV：一塊一塊收，長錄音才不會一次吃光記憶體 ----------
function wavFile(rate) {
  const parts = []; let n = 0;
  return {
    async push(data) { const out = new Int16Array(data.length); for (let i = 0; i < data.length; i++) { const s = Math.max(-1, Math.min(1, data[i])); out[i] = s < 0 ? s * 32768 : s * 32767; } parts.push(new Blob([out])); n += out.length; },
    async finish() { const h = new DataView(new ArrayBuffer(44)), word = (at, s) => [...s].forEach((c, i) => h.setUint8(at + i, c.charCodeAt(0))); word(0, 'RIFF'); h.setUint32(4, 36 + n * 2, true); word(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); word(36, 'data'); h.setUint32(40, n * 2, true); return new Blob([h.buffer, ...parts], { type: 'audio/wav' }); }
  };
}

// ---------- 壓縮：聲音交給瀏覽器的編碼器，包裝檔案自己寫 ----------
async function squeeze(f, rate, file) {
  let bad = null, at = 0; const enc = new AudioEncoder({ output: (c, meta) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); file.add(b, c.timestamp / 1000, meta?.decoderConfig?.description); }, error: (e) => { bad = e; } }), check = () => { if (bad) throw oops('壓縮到一半出錯了。改存成 WAV 試試。', 'encode', { detail: String(bad) }); };
  enc.configure({ codec: f.codec, sampleRate: rate, numberOfChannels: 1, bitrate: f.bps });
  return {
    async push(data) { for (let i = 0; i < data.length; i += rate) { const part = data.slice(i, i + rate), a = new AudioData({ format: 'f32', sampleRate: rate, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((at / rate) * 1e6), data: part }); enc.encode(a); a.close(); at += part.length; while (enc.encodeQueueSize > 16 && !bad) await new Promise((ok) => setTimeout(ok, 4)); check(); } },
    async finish() { await enc.flush().catch((e) => { bad ||= e; }); check(); enc.close(); return file.done(at / rate); }
  };
}

// AAC：每一小塊前面加七個位元組的標頭（ADTS），接起來就是一般播放器認得的 .aac
const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];
export function adtsFile(rate) {
  const parts = [], r = AAC_RATES.indexOf(rate), head = (n) => Uint8Array.of(0xff, 0xf1, (1 << 6) | (r << 2), (1 << 6) | (n >> 11), (n >> 3) & 255, ((n & 7) << 5) | 0x1f, 0xfc);
  return { add(b) { if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) parts.push(b); else parts.push(head(b.length + 7), b); }, async done() { return new Blob(parts, { type: 'audio/aac' }); } };
}

// WebM：一層包一層的盒子。盒子 = 名稱 + 大小 + 內容
const idBytes = (n) => { const out = []; for (; n > 0; n = Math.floor(n / 256)) out.unshift(n % 256); return Uint8Array.from(out); };
const number = (n, size) => { const out = new Uint8Array(size); for (let i = size - 1; i >= 0; i--) { out[i] = n % 256; n = Math.floor(n / 256); } return out; };
const box = (id, ...body) => { const data = joinBytes(...body.map((b) => (typeof b === 'string' ? new TextEncoder().encode(b) : typeof b === 'number' ? number(b, b > 0xffffffff ? 8 : b > 0xffff ? 4 : 2) : b))), size = number(data.length, 8); size[0] = 1; return joinBytes(idBytes(id), size, data); };
const float = (n) => { const v = new DataView(new ArrayBuffer(8)); v.setFloat64(0, n); return new Uint8Array(v.buffer); };
const opusHead = (rate) => { const b = new Uint8Array(19), v = new DataView(b.buffer); b.set(new TextEncoder().encode('OpusHead')); b[8] = 1; b[9] = 1; v.setUint16(10, 312, true); v.setUint32(12, rate, true); return b; };
export function webmFile(rate) {
  const clusters = []; let head = null, now = [], start = 0;
  const close = () => { if (now.length) clusters.push(box(0x1F43B675, box(0xE7, start), ...now)); now = []; };
  return {
    add(b, ms, desc) { ms = Math.round(ms); if (desc && !head) head = new Uint8Array(ArrayBuffer.isView(desc) ? desc.buffer.slice(desc.byteOffset, desc.byteOffset + desc.byteLength) : desc.slice(0)); if (now.length && ms - start > 5000) close(); if (!now.length) start = ms; const h = number(ms - start, 2); now.push(box(0xA3, Uint8Array.of(0x81, h[0], h[1], 0x80), b)); },
    async done(seconds) {
      close(); const ebml = box(0x1A45DFA3, box(0x4286, 1), box(0x42F7, 1), box(0x42F2, 4), box(0x42F3, 8), box(0x4282, 'webm'), box(0x4287, 4), box(0x4285, 2)), info = box(0x1549A966, box(0x2AD7B1, 1000000), box(0x4489, float(seconds * 1000)), box(0x4D80, 'CHIZU'), box(0x5741, 'CHIZU'));
      const track = box(0x1654AE6B, box(0xAE, box(0xD7, 1), box(0x73C5, 1), box(0x9C, 0), box(0x86, 'A_OPUS'), box(0x56AA, 6500000), box(0x56BB, 80000000), box(0x83, 2), box(0xE1, box(0xB5, float(48000)), box(0x9F, 1)), box(0x63A2, head || opusHead(rate))));
      const raw = new Blob([ebml, box(0x18538067, info, track, ...clusters)], { type: 'audio/webm' });
      // 補上目錄，長的錄音才能直接跳到後面
      try { const { openMkv, cutMkv } = await import('../media/engine/mkv.mjs'), x = await cutMkv(await openMkv(raw), { video: false }); return new Blob([x.blob], { type: 'audio/webm' }); } catch { return raw; }
    }
  };
}
