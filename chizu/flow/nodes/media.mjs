// 圖片、聲音、影片的處理：全部用瀏覽器內建的能力在這台裝置上做，檔案不會送出去；原本的檔案不動，另存一份。
import { defineNode } from '../registry.mjs';
import { fileOf } from './world.mjs';
import { saveFile } from './action.mjs';
import { undoOf, undoWrite, fail, clampNum, sizeText, stopped } from './util.mjs';

const FILE = (label) => ({ id: 'file', label, type: 'file', required: true, vars: true }), base = (n) => String(n || '未命名').replace(/\.[a-z0-9]{1,5}$/i, '');
const SAVED = (name) => ({ id: 'blob_sample', name, size: 182113 });

// ---------- 圖片 ----------
const OPS = [{ v: 'resize', label: '縮小尺寸' }, { v: 'compress', label: '壓縮檔案' }, { v: 'convert', label: '換格式' }, { v: 'palette', label: '取出主要顏色' }, { v: 'gray', label: '變成黑白' }], is = (...v) => (p) => v.includes(p.op || 'resize');
const FORMATS = [{ v: 'image/webp', label: 'WebP（檔案小）' }, { v: 'image/jpeg', label: 'JPEG（最通用）' }, { v: 'image/png', label: 'PNG（可透明）' }], EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const canvasOf = (w, h) => (typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
const toBlob = (c, type, quality) => (c.convertToBlob ? c.convertToBlob({ type, quality }) : new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('圖片轉不出來'))), type, quality)));
async function draw(blob, max) {
  let img; try { img = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { throw fail('這張圖打不開，瀏覽器不支援這種格式。', 'format'); }
  const k = max ? Math.min(1, max / Math.max(img.width, img.height)) : 1, w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k)), c = canvasOf(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); img.close?.(); return { c, g, w, h };
}
/** 主要顏色：先把顏色分成粗格子，挑最多而且彼此夠不像的 */
function palette({ g, w, h }, n = 5) {
  const d = g.getImageData(0, 0, w, h).data, by = new Map(); let total = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; total++; const k = (d[i] >> 4 << 8) | (d[i + 1] >> 4 << 4) | (d[i + 2] >> 4), b = by.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; by.set(k, b); }
  const list = [...by.values()].map(([r, gg, b, c]) => ({ rgb: [r / c, gg / c, b / c], c })).sort((a, b) => b.c - a.c), out = [], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const min of [70, 40, 18]) for (const x of list) { if (out.length >= n) break; if (!out.includes(x) && out.every((o) => far(o.rgb, x.rgb) > min)) out.push(x); }
  return out.map((x) => ({ hex: '#' + x.rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase(), percent: Math.round((x.c / Math.max(1, total)) * 100) }));
}
defineNode({
  type: 'image.process', name: '處理圖片', desc: '縮小、壓縮、換格式、取色、變黑白', icon: 'image', group: 'action', level: 'create', keywords: '圖片 縮圖 壓縮 轉檔 顏色 色票 webp',
  fields: [FILE('圖片'), { id: 'op', label: '要做什麼', type: 'select', default: 'resize', options: OPS }, { id: 'max', label: '長邊最多幾像素', type: 'number', default: 1600, min: 16, max: 8000, when: is('resize') }, { id: 'format', label: '存成', type: 'select', default: 'image/webp', options: FORMATS, when: is('convert', 'compress') }, { id: 'quality', label: '品質（1–100）', type: 'number', default: 80, min: 1, max: 100, when: is('compress', 'convert') }, { id: 'count', label: '幾個顏色', type: 'number', default: 5, min: 1, max: 12, when: is('palette') }],
  outputs: [{ id: 'file', name: '處理好的圖片', type: 'file', sample: SAVED('參考圖.webp') }, { id: 'colors', name: '主要顏色', type: 'list', sample: ['#F2C879', '#6B7F5A'] }, { id: 'text', name: '結果說明', type: 'text', sample: '1600×900，182 KB' }],
  perm: 'media.process', summary: (p) => OPS.find((o) => o.v === (p.op || 'resize'))?.label, preview: async ({ params: p }) => `會把「${(await fileOf(p.file)).name}」${OPS.find((o) => o.v === (p.op || 'resize'))?.label}，另存一份。`,
  run: async (ctx) => {
    const p = ctx.params, op = p.op || 'resize', b = await fileOf(p.file); if (!/^image\//.test(b.mime)) throw fail(`「${b.name}」不是圖片。`, 'format');
    if (op === 'palette') { const colors = palette(await draw(b.blob, 160), clampNum(p.count, 5, 1, 12)); return { file: null, colors: colors.map((c) => c.hex), text: colors.map((c) => `${c.hex}（${c.percent}%）`).join('、') }; }
    const pic = await draw(b.blob, op === 'resize' ? clampNum(p.max, 1600, 16, 8000) : 0); if (op === 'gray') { const d = pic.g.getImageData(0, 0, pic.w, pic.h); for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114; pic.g.putImageData(d, 0, 0); }
    const type = op === 'convert' || op === 'compress' ? p.format || 'image/webp' : EXT[b.mime] ? b.mime : 'image/png', out = await toBlob(pic.c, type, clampNum(p.quality, 80, 1, 100) / 100); stopped(ctx.signal); if (op === 'compress' && out.size >= b.blob.size) { ctx.log('壓縮之後沒有比較小，留著原本的檔案。'); return { file: { id: b.id, name: b.name, size: b.size, mime: b.mime }, colors: [], text: `原本就很小了，${sizeText(b.size)}` }; }
    const { file, undoId } = await saveFile(ctx, out, `${base(b.name)}.${EXT[out.type] || 'png'}`); return { file, colors: [], text: `${pic.w}×${pic.h}，${sizeText(out.size)}`, undoId, $undo: undoId };
  }, undo: undoOf
});

// ---------- 聲音 ----------
/** AudioBuffer → WAV（16 位元）。mono 併成單聲道，rate 換取樣率 */
async function wav(buf, { from: a = 0, to = buf.duration, mono = false, rate = buf.sampleRate, gain = 1 } = {}) {
  const len = Math.max(0.05, Math.min(buf.duration, to) - a), ch = mono ? 1 : Math.min(2, buf.numberOfChannels), off = new OfflineAudioContext(ch, Math.ceil(len * rate), rate), src = off.createBufferSource(), g = off.createGain(); src.buffer = buf; g.gain.value = gain; src.connect(g).connect(off.destination); src.start(0, a, len);
  const r = await off.startRendering(), n = r.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2)), put = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); }; put(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); put(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, rate, true); out.setUint32(28, rate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); put(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => r.getChannelData(i)); let o = 44; for (let i = 0; i < n; i++) for (const c of chans) { const v = Math.max(-1, Math.min(1, c[i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; } return new Blob([out.buffer], { type: 'audio/wav' });
}
async function decode(b) { const C = globalThis.AudioContext || globalThis.webkitAudioContext, c = new C(); try { return await c.decodeAudioData(await b.blob.arrayBuffer()); } catch { throw fail(`「${b.name}」裡讀不到聲音，可能沒有聲音，或瀏覽器不支援這種格式。`, 'format'); } finally { c.close?.(); } }
const SOUNDS = [{ v: 'trim', label: '剪一段' }, { v: 'normalize', label: '調整音量' }, { v: 'convert', label: '換成 WAV' }];
defineNode({
  type: 'audio.process', name: '處理聲音', desc: '剪一段、把音量調平、換成 WAV', icon: 'audio-waveform', group: 'action', level: 'create', keywords: '聲音 剪輯 音量 轉檔 wav',
  fields: [FILE('聲音檔'), { id: 'op', label: '要做什麼', type: 'select', default: 'normalize', options: SOUNDS }, { id: 'from', label: '從第幾秒', type: 'number', default: 0, min: 0, when: (p) => p.op === 'trim' }, { id: 'to', label: '到第幾秒', type: 'number', required: true, min: 0, when: (p) => p.op === 'trim' }, { id: 'small', label: '縮小檔案（單聲道、16 kHz）', type: 'toggle', default: false, hint: '說話的錄音聽起來差不多，拿去轉文字剛好。' }],
  outputs: [{ id: 'file', name: '處理好的聲音', type: 'file', sample: SAVED('錄音.wav') }, { id: 'seconds', name: '長度（秒）', type: 'number', sample: 62 }],
  perm: 'media.process', summary: (p) => SOUNDS.find((o) => o.v === (p.op || 'normalize'))?.label, preview: async ({ params: p }) => `會把「${(await fileOf(p.file)).name}」${SOUNDS.find((o) => o.v === (p.op || 'normalize'))?.label}，另存一份。`,
  run: async (ctx) => { const p = ctx.params, op = p.op || 'normalize', b = await fileOf(p.file), buf = await decode(b), a = op === 'trim' ? clampNum(p.from, 0, 0, buf.duration) : 0, to = op === 'trim' ? clampNum(p.to, buf.duration, 0, buf.duration) : buf.duration; if (to <= a) throw fail('結束的時間要比開始晚。'); let gain = 1; if (op === 'normalize') { let peak = 0; for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) if (Math.abs(v) > peak) peak = Math.abs(v); gain = peak > 0.001 ? Math.min(20, 0.89 / peak) : 1; } const out = await wav(buf, { from: a, to, gain, ...(p.small ? { mono: true, rate: 16000 } : {}) }); stopped(ctx.signal); const { file, undoId } = await saveFile(ctx, out, `${base(b.name)}.wav`); return { file, seconds: Math.round((to - a) * 10) / 10, undoId, $undo: undoId }; }, undo: undoOf
});

// ---------- 影片 ----------
const VIDEO = [{ v: 'audio', label: '取出聲音' }, { v: 'frames', label: '截幾張畫面' }];
async function frames(b, n, signal) {
  const v = document.createElement('video'), url = URL.createObjectURL(b.blob); v.muted = true; v.playsInline = true; v.preload = 'auto'; const once = (ev, ms = 15000) => new Promise((ok, no) => { const t = setTimeout(() => no(fail('影片太久沒有反應，可能格式不支援。', 'format')), ms); v.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(fail(`「${b.name}」打不開，瀏覽器不支援這種影片。`, 'format')); }, { once: true }); });
  try { const meta = once('loadeddata'); v.src = url; await meta; const len = Number.isFinite(v.duration) ? v.duration : 0, k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k), out = []; if (!w) throw fail(`「${b.name}」裡沒有畫面。`, 'format'); for (let i = 0; i < n; i++) { stopped(signal); const at = len ? (len * (i + 0.5)) / n : 0, s = once('seeked'); v.currentTime = at; await s; const c = canvasOf(w, h); c.getContext('2d').drawImage(v, 0, 0, w, h); out.push({ at, blob: await toBlob(c, 'image/jpeg', 0.86) }); } return out; } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
defineNode({
  type: 'video.process', name: '處理影片', desc: '取出聲音，或平均截幾張畫面', icon: 'film', group: 'action', level: 'create', keywords: '影片 截圖 畫面 聲音 分鏡',
  fields: [FILE('影片'), { id: 'op', label: '要做什麼', type: 'select', default: 'audio', options: VIDEO }, { id: 'count', label: '幾張', type: 'number', default: 6, min: 1, max: 60, when: (p) => p.op === 'frames' }],
  outputs: [{ id: 'files', name: '做好的檔案', type: 'list', sample: [SAVED('影片.wav')] }, { id: 'count', name: '幾個', type: 'number', sample: 1 }],
  perm: 'media.process', summary: (p) => (p.op === 'frames' ? `截 ${p.count || 6} 張畫面` : '取出聲音'), preview: async ({ params: p }) => `會從「${(await fileOf(p.file)).name}」${p.op === 'frames' ? `截 ${p.count || 6} 張畫面` : '取出聲音'}，另存成檔案。`,
  run: async (ctx) => { const p = ctx.params, b = await fileOf(p.file), files = [], ids = [], save = async (blob, name) => { const r = await saveFile(ctx, blob, name); files.push(r.file); ids.push(r.undoId); }; if (p.op === 'frames') { const list = await frames(b, clampNum(p.count, 6, 1, 60), ctx.signal); for (const [i, f] of list.entries()) await save(f.blob, `${base(b.name)}-${String(i + 1).padStart(2, '0')}.jpg`); } else await save(await wav(await decode(b), { mono: true, rate: 16000 }), `${base(b.name)}.wav`); return { files, count: files.length, undoIds: ids, $undo: ids }; }, undo: async (out) => { let n = 0; for (const id of out?.undoIds || []) n += await undoWrite(id); return n; }
});
