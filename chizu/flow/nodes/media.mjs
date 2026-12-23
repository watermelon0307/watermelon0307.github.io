// 圖片、聲音、影片：全部在這台裝置上處理，原本的檔案不會動，結果另存新檔。
// 瀏覽器做不到的（存成 MP3、剪影片、開某些相機格式）會直接說，不會給一個壞掉的檔案。
import { defineNode } from '../registry.mjs';
import { dropFiles, baseName, fileOf, saveFile } from './files.mjs';
import { bullets, clampNum, clip, fail, joinParts, num, show, sizeText, stopped, toText } from './util.mjs';

const IMG = { id: 'blob_sample_img', name: '照片（縮小）.jpg', mime: 'image/jpeg', kind: 'image', size: 214800 }, WAVE = { id: 'blob_sample_wav', name: '會議（剪輯）.wav', mime: 'audio/wav', kind: 'audio', size: 5292044 };
const many = (v) => (Array.isArray(v) ? v : [v]).filter((x) => x !== null && x !== undefined && x !== ''), fileName = (v) => (typeof v === 'object' && v && !Array.isArray(v) ? clip(v.name || '', 16) : Array.isArray(v) ? `${v.length} 個檔案` : '');
const undoFiles = (out) => dropFiles(out?.files || (out?.file ? [out.file] : [])), EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// ---------- 圖片 ----------
const PIXELS = 16.7e6;                                                               // iPhone 的畫布上限，超過會變成空白
async function openImage(f) {
  if (!/^image\//.test(f.mime || '')) throw fail(`「${clip(f.name, 24)}」不是圖片。`, 'unsupported');
  try { return await createImageBitmap(f.blob); } catch { /* 向量圖與少數格式要用 <img> 開 */ }
  const url = URL.createObjectURL(f.blob), img = new Image(); try { img.src = url; await img.decode(); const w = img.naturalWidth || 1200, h = img.naturalHeight || Math.round(w * 0.75), c = Object.assign(document.createElement('canvas'), { width: w, height: h }); c.getContext('2d').drawImage(img, 0, 0, w, h); return c; } catch { throw fail(`這個瀏覽器打不開「${clip(f.name, 24)}」${/hei[cf]/i.test(f.mime + f.name) ? '。HEIC 照片請先在手機或電腦轉成 JPG' : '，檔案可能壞了或格式太特別'}。`, 'unsupported'); } finally { URL.revokeObjectURL(url); }
}
function draw(src, w, h, { crop, gray, back } = {}) {
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }), g = c.getContext('2d', { willReadFrequently: !!gray }); if (back) { g.fillStyle = back; g.fillRect(0, 0, c.width, c.height); }
  g.imageSmoothingQuality = 'high'; const { x, y, sw, sh } = crop || { x: 0, y: 0, sw: src.width, sh: src.height }; g.drawImage(src, x, y, sw, sh, 0, 0, c.width, c.height);
  // 不用 filter：Safari 沒有。照人眼對三原色的敏感度算亮度
  if (gray) { const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = p[i] * 0.2126 + p[i + 1] * 0.7152 + p[i + 2] * 0.0722; g.putImageData(d, 0, 0); } return c;
}
const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(fail('這張圖太大，這台裝置處理不了。先選「改尺寸」縮小一點。', 'limit'))), type, q));
const fitIn = (w, h) => { const k = Math.min(1, Math.sqrt(PIXELS / (w * h))); return [w * k, h * k]; };
function sizeFor(src, p) {
  const W = num(p.width), H = num(p.height); if (!(W > 0) && !(H > 0)) throw fail('寬和高至少要填一個。');
  if (W > 0 && H > 0 && p.fit === 'cover') { const k = Math.max(W / src.width, H / src.height), sw = W / k, sh = H / k; return { w: W, h: H, crop: { x: (src.width - sw) / 2, y: (src.height - sh) / 2, sw, sh } }; }
  const k = Math.min(W > 0 ? W / src.width : Infinity, H > 0 ? H / src.height : Infinity, 1); return { w: src.width * k, h: src.height * k };   // 只縮小：放大只會變模糊
}
// 壓到指定大小以內：先降品質，還是太大再縮尺寸
async function squeeze(src, type, quality, maxKB) {
  let c = draw(src, ...fitIn(src.width, src.height), { back: type === 'image/jpeg' ? '#fff' : null }), q = quality, b = await toBlob(c, type, q); if (!(maxKB > 0)) return { blob: b, c };
  for (let i = 0; i < 14 && b.size > maxKB * 1024; i++) { if (q > 0.45) q = Math.max(0.42, q - 0.12); else c = draw(c, c.width * 0.82, c.height * 0.82); b = await toBlob(c, type, q); } return { blob: b, c };
}
const OPS = { resize: '改尺寸', convert: '轉成別的格式', compress: '壓縮', gray: '變成灰階', palette: '取出主要顏色' }, SUFFIX = { resize: '縮小', convert: '轉檔', compress: '壓縮', gray: '灰階' };
async function imageOne(f, p, ctx) {
  const src = await openImage(f), op = p.op || 'resize', keep = EXT[f.mime] ? f.mime : 'image/png'; if (/gif/.test(f.mime) && op !== 'palette') ctx.log?.(`「${clip(f.name, 24)}」是動圖，只會留第一格`, 'warn');
  try {
    if (op === 'palette') { const { colorsOf, nameOf } = await import('../../core/color.mjs'), l = await colorsOf(f.blob, Math.round(clampNum(p.count, 6, 1, 12))).catch(() => colorsOf(src, Math.round(clampNum(p.count, 6, 1, 12)))); return { colors: l.map((c) => ({ hex: c.hex.toUpperCase(), name: nameOf?.(c.hex) || '', share: Math.round(c.share * 100) / 100 })) }; }
    let type = keep, c, blob; const q = clampNum(p.quality, 80, 1, 100) / 100;
    if (op === 'convert') { const to = String(p.format || 'jpeg').toLowerCase().replace(/^image\//, '').replace('jpg', 'jpeg'); type = 'image/' + to; if (!EXT[type]) throw fail(`沒辦法轉成「${clip(p.format, 12)}」，可以選 JPG、PNG 或 WebP。`); } if (op === 'compress' && type === 'image/png') type = 'image/webp';                 // PNG 沒有品質可以調，壓不下來
    if (op === 'compress') ({ blob, c } = await squeeze(src, type, q, num(p.maxKB)));
    else { const s = op === 'resize' ? sizeFor(src, p) : {}, [w, h] = op === 'resize' ? [s.w, s.h] : fitIn(src.width, src.height); c = draw(src, w, h, { crop: s.crop, gray: op === 'gray', back: type === 'image/jpeg' ? '#fff' : null }); blob = await toBlob(c, type, op === 'convert' ? q : 0.92); }
    if (blob.type !== type) ctx.log?.(`這個瀏覽器不能存成 ${EXT[type].toUpperCase()}，改存成 ${(EXT[blob.type] || 'png').toUpperCase()}`, 'warn');
    if (op === 'compress' && blob.size >= f.size) { ctx.log?.(`「${clip(f.name, 24)}」已經很小了，再壓也不會更小，沿用原本的`); return { file: { id: f.id, name: f.name, mime: f.mime, kind: 'image', size: f.size }, same: true, w: src.width, h: src.height }; }
    return { file: await saveFile(blob, `${baseName(f.name)}（${SUFFIX[op]}）.${EXT[blob.type] || 'png'}`), w: c.width, h: c.height, was: f.size };
  } finally { src.close?.(); }
}
defineNode({
  type: 'image.process', name: '處理圖片', desc: '改尺寸、轉檔、壓縮、變灰階，或取出主要顏色', icon: 'image', group: 'action', keywords: '圖片 照片 縮小 壓縮 轉檔 灰階 色卡 配色 hex 參考圖',
  fields: [
    { id: 'file', label: '哪張圖', type: 'file', required: true, vars: true, hint: '也可以放好幾張。' }, { id: 'op', label: '要做什麼', type: 'select', default: 'resize', options: Object.entries(OPS).map(([v, label]) => ({ v, label })) },
    { id: 'width', label: '寬（像素）', type: 'number', default: 1600, min: 1, max: 12000, when: (p) => (p.op || 'resize') === 'resize', hint: '寬和高填一個就好，另一邊照比例。' }, { id: 'height', label: '高（像素）', type: 'number', min: 1, max: 12000, when: (p) => (p.op || 'resize') === 'resize' },
    { id: 'fit', label: '比例不合時', type: 'select', default: 'inside', options: [{ v: 'inside', label: '整張放進去，不裁切' }, { v: 'cover', label: '裁掉多的，填滿' }], when: (p) => (p.op || 'resize') === 'resize' && p.width > 0 && p.height > 0 },
    { id: 'format', label: '轉成', type: 'select', default: 'jpeg', options: [{ v: 'jpeg', label: 'JPG' }, { v: 'png', label: 'PNG' }, { v: 'webp', label: 'WebP' }], when: (p) => p.op === 'convert' },
    { id: 'quality', label: '品質', type: 'number', default: 80, min: 1, max: 100, when: (p) => ['compress', 'convert'].includes(p.op) && !(p.op === 'convert' && p.format === 'png') }, { id: 'maxKB', label: '壓到幾 KB 以內', type: 'number', min: 10, when: (p) => p.op === 'compress', hint: '不填就只照品質壓。' },
    { id: 'count', label: '幾個顏色', type: 'number', default: 6, min: 1, max: 12, when: (p) => p.op === 'palette' }
  ],
  outputs: [{ id: 'file', name: '處理好的圖', type: 'file', sample: IMG }, { id: 'files', name: '全部的圖', type: 'list', sample: [IMG] }, { id: 'colors', name: '主要顏色', type: 'list', sample: [{ hex: '#FFD66B', name: '起司黃', share: 0.42 }, { hex: '#A4D2EA', name: '天空藍', share: 0.18 }] }, { id: 'text', name: '說明', type: 'longtext', sample: '照片（縮小）.jpg：1600 × 1067，210 KB（原本 3.2 MB）' }],
  perm: 'media.process', level: 'create', summary: (p) => joinParts([OPS[p.op || 'resize'], (p.op || 'resize') === 'resize' && (p.width || p.height) ? [p.width && `寬 ${show(p.width)}`, p.height && `高 ${show(p.height)}`].filter(Boolean).join(' × ') : p.op === 'convert' ? (p.format || 'jpeg').toUpperCase().replace('JPEG', 'JPG') : '', fileName(p.file)], '・'),
  preview: async ({ params: p }) => { const l = many(p.file); if (!l.length) throw fail('還沒選圖片。'); const names = []; for (const x of l.slice(0, 20)) names.push((await fileOf(x, '圖片')).name); return p.op === 'palette' ? `會取出 ${names.length} 張圖的主要顏色，不會存新檔案。` : `會把 ${l.length} 張圖${OPS[p.op || 'resize']}，另存新檔，原本的不動：\n${bullets(names)}`; },
  run: async (ctx) => {
    const p = ctx.params, l = many(p.file); if (!l.length) throw fail('還沒選圖片。'); const files = [], lines = [], colors = [], made = []; if (l.length > 100) throw fail(`一次有 ${l.length} 張圖，太多了。先篩選，或用「每一筆都做」分批處理。`, 'limit');
    for (const [i, x] of l.entries()) {
      stopped(ctx.signal); const f = await fileOf(x, '圖片'), r = await imageOne(f, p, ctx); ctx.progress?.((i + 1) / l.length);
      if (r.colors) { for (const c of r.colors) if (!colors.some((y) => y.hex === c.hex)) colors.push(c); lines.push(`${l.length > 1 ? clip(f.name, 24) + '：' : ''}${r.colors.map((c) => `${c.hex}${c.name ? `（${c.name}）` : ''}`).join('、')}`); continue; }
      files.push(r.file); if (!r.same) made.push(r.file); lines.push(`${r.file.name}：${r.w} × ${r.h}，${sizeText(r.file.size)}${r.was ? `（原本 ${sizeText(r.was)}）` : ''}`);
    }
    return { file: files[0] || null, files, made, colors, text: lines.join('\n') };
  },
  undo: (out) => dropFiles(out?.made || [])
});

// ---------- 聲音 ----------
const MAX_DECODE = 480e6;
const decode = async (f, rate = 44100) => {
  if (f.size > MAX_DECODE) throw fail(`「${clip(f.name, 24)}」有 ${sizeText(f.size)}，太大了，瀏覽器放不下。先分成幾段再處理。`, 'limit'); const Ctx = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; if (!Ctx) throw fail('這個瀏覽器不能處理聲音。', 'unsupported');
  try { return await new Ctx(1, 1, rate).decodeAudioData(await f.blob.arrayBuffer()); } catch { throw fail(/^video\//.test(f.mime) ? `「${clip(f.name, 24)}」沒有聲音，或這個瀏覽器解不開它的聲音格式。` : `這個瀏覽器解不開「${clip(f.name, 24)}」的聲音格式。先轉成 MP3、M4A 或 WAV 再試。`, 'unsupported'); }
};
const channelsOf = (buf) => Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), mono = (ch) => { if (ch.length < 2) return ch[0]; const out = new Float32Array(ch[0].length); for (const c of ch) for (let i = 0; i < out.length; i++) out[i] += c[i] / ch.length; return out; };
/** 聲音 → 16 位元 WAV */
export function wav(channels, rate) {
  const n = channels[0].length, k = channels.length, buf = new ArrayBuffer(44 + n * k * 2), v = new DataView(buf), word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); v.setUint32(4, 36 + n * k * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true); v.setUint32(24, rate, true); v.setUint32(28, rate * k * 2, true); v.setUint16(32, k * 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, n * k * 2, true);
  const out = new Int16Array(buf, 44); for (let i = 0, at = 0; i < n; i++) for (let c = 0; c < k; c++) { const s = Math.max(-1, Math.min(1, channels[c][i])); out[at++] = s < 0 ? s * 32768 : s * 32767; } return new Blob([buf], { type: 'audio/wav' });
}
// 「90」「1:30」「1:02:03」→ 秒
export const secondsOf = (v) => { const s = toText(v).trim(); if (!s) return null; const m = /^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(s); if (!m) throw fail(`「${clip(s, 16)}」不是時間，請寫秒數或 1:30 這種樣子。`); const l = [m[1], m[2], m[3]].filter((x) => x !== undefined).map(Number); return l.reduce((a, b) => a * 60 + b, 0); };
const len = (s) => { s = Math.round(s); return s >= 60 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : `${s} 秒`; };
// 頭尾小聲的部分。用 20 毫秒一格的音量看，門檻跟著整段的最大聲走
function voiced(data, rate) { const w = Math.round(rate * 0.02); let peak = 0; const v = []; for (let i = 0; i < data.length; i += w) { let s = 0; const e = Math.min(data.length, i + w); for (let k = i; k < e; k++) s += data[k] ** 2; const r = Math.sqrt(s / (e - i)); v.push(r); if (r > peak) peak = r; } const min = Math.max(0.0015, peak * 0.03), a = v.findIndex((x) => x > min), b = v.findLastIndex ? v.findLastIndex((x) => x > min) : v.length - 1 - [...v].reverse().findIndex((x) => x > min); return a < 0 ? null : [Math.max(0, (a * w) / rate - 0.15), Math.min(data.length / rate, ((b + 1) * w) / rate + 0.25)]; }
const AUDIO = { trim: '剪掉頭尾', normalize: '調整音量', convert: '轉成 WAV' };
defineNode({
  type: 'audio.process', name: '處理聲音', desc: '剪一段、把音量調到剛好，或轉成 WAV', icon: 'audio-waveform', group: 'action', keywords: '錄音 音訊 剪輯 音量 轉檔 wav 靜音',
  fields: [
    { id: 'file', label: '哪個檔案', type: 'file', required: true, vars: true, hint: '影片也可以，會只留聲音。' }, { id: 'op', label: '要做什麼', type: 'select', default: 'trim', options: Object.entries(AUDIO).map(([v, label]) => ({ v, label })) },
    { id: 'start', label: '從哪裡開始', type: 'text', vars: true, placeholder: '0:00', when: (p) => (p.op || 'trim') === 'trim', hint: '秒數，或 1:30 這種寫法。開始和結束都不填，就自動剪掉頭尾沒有聲音的部分。' }, { id: 'end', label: '到哪裡結束', type: 'text', vars: true, placeholder: '最後', when: (p) => (p.op || 'trim') === 'trim' },
    { id: 'mono', label: '合成單聲道', type: 'toggle', default: false, advanced: true, hint: '人聲錄音用單聲道就夠，檔案小一半。' }
  ],
  outputs: [{ id: 'file', name: '處理好的聲音', type: 'file', sample: WAVE }, { id: 'seconds', name: '多長（秒）', type: 'number', sample: 60 }, { id: 'text', name: '說明', type: 'text', sample: '會議（剪輯）.wav：1 分 0 秒，5.0 MB' }],
  perm: 'media.process', level: 'create', summary: (p) => joinParts([AUDIO[p.op || 'trim'], (p.op || 'trim') === 'trim' && (p.start || p.end) ? `${show(p.start, '0:00')} 到 ${show(p.end, '最後')}` : '', fileName(p.file)], '・'),
  preview: async ({ params: p }) => { const f = await fileOf(p.file, '聲音檔'); return `會把「${f.name}」${AUDIO[p.op || 'trim']}，另存成 WAV，原本的不動。`; },
  run: async (ctx) => {
    const p = ctx.params, op = p.op || 'trim', f = await fileOf(p.file, '聲音檔'); if (!/^(audio|video)\//.test(f.mime || '')) throw fail(`「${clip(f.name, 24)}」不是聲音檔。`, 'unsupported');
    const buf = await decode(f), rate = buf.sampleRate; stopped(ctx.signal); ctx.progress?.(0.5); let ch = channelsOf(buf); if (p.mono) ch = [mono(ch)];
    if (op === 'trim') {
      const own = secondsOf(p.start) !== null || secondsOf(p.end) !== null, [a, b] = own ? [secondsOf(p.start) ?? 0, Math.min(secondsOf(p.end) ?? buf.duration, buf.duration)] : voiced(mono(ch), rate) || [0, 0]; if (!own && !b) throw fail('整段都沒有聲音，沒有東西可以留下。', 'empty'); if (a >= b) throw fail(`開始的時間要早於結束的時間，這段聲音長 ${len(buf.duration)}。`); ch = ch.map((c) => c.slice(Math.floor(a * rate), Math.ceil(b * rate)));
    }
    if (op === 'normalize') { let peak = 0, sum = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const x = Math.abs(c[i]); if (x > peak) peak = x; sum += x * x; } if (peak < 1e-4) throw fail('整段都沒有聲音，沒有東西可以調。', 'empty'); const rms = Math.sqrt(sum / (ch[0].length * ch.length)), gain = Math.min(0.126 / rms, 0.89 / peak); ch = ch.map((c) => c.map((x) => x * gain)); }
    const file = await saveFile(wav(ch, rate), `${baseName(f.name)}（${{ trim: '剪輯', normalize: '音量', convert: '轉檔' }[op]}）.wav`), seconds = Math.round((ch[0].length / rate) * 10) / 10; return { file, files: [file], seconds, text: `${file.name}：${len(seconds)}，${sizeText(file.size)}` };
  },
  undo: undoFiles
});
/** 太大的錄音切成一段一段（16 kHz 單聲道），在比較安靜的地方切，不會把字切成兩半 */
export async function speechParts(f, ctx, minutes = 10) {
  const buf = await decode(f, 16000), rate = buf.sampleRate, d = mono(channelsOf(buf)), size = Math.floor(minutes * 60 * rate), look = Math.floor(rate * 8), step = Math.floor(rate * 0.1), out = []; stopped(ctx?.signal);
  for (let from = 0; from < d.length;) { let to = Math.min(d.length, from + size); if (to < d.length) { let low = Infinity, at = to; for (let i = to - look; i < to; i += step) { let s = 0; for (let k = i; k < i + step; k++) s += Math.abs(d[k]); if (s < low) { low = s; at = i + step / 2; } } to = Math.floor(at); } out.push({ blob: wav([d.subarray(from, to)], rate), name: `${baseName(f.name)}-${out.length + 1}.wav`, from: from / rate, seconds: (to - from) / rate }); from = to; } return out;
}

// ---------- 影片 ----------
const once = (el, ok, ms, signal) => new Promise((yes, no) => { const off = () => { clearTimeout(t); el.removeEventListener(ok, good); el.removeEventListener('error', bad); signal?.removeEventListener('abort', quit); }, good = () => { off(); yes(); }, bad = () => { off(); no(fail('這個瀏覽器播不了這種影片。先轉成 MP4（H.264）再試。', 'unsupported')); }, quit = () => { off(); no(Object.assign(new Error('已停止'), { name: 'AbortError', code: 'abort' })); }, t = setTimeout(() => { off(); no(fail('這段影片讀太久沒有反應，檔案可能壞了。', 'timeout')); }, ms); el.addEventListener(ok, good); el.addEventListener('error', bad); signal?.addEventListener('abort', quit); });
async function openVideo(f, signal) {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }), url = URL.createObjectURL(f.blob), close = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
  try { const loaded = once(v, 'loadeddata', 20000, signal); v.src = url; await loaded; if (!Number.isFinite(v.duration)) { const s = once(v, 'durationchange', 10000, signal); v.currentTime = 1e7; await s; v.currentTime = 0; await once(v, 'seeked', 10000, signal).catch(() => {}); } if (!v.videoWidth) throw fail(`「${clip(f.name, 24)}」沒有畫面。`, 'unsupported'); return { v, close }; } catch (e) { close(); throw e; }   // 直接錄下來的影片沒有寫長度，要先跳到最後才知道
}
const VIDEO = { frames: '擷取畫面', audio: '取出聲音' };
defineNode({
  type: 'video.process', name: '處理影片', desc: '每隔一段擷取一張畫面，或把聲音取出來', icon: 'film', group: 'action', keywords: '影片 截圖 影格 畫面 聲音 音軌 字幕',
  fields: [
    { id: 'file', label: '哪段影片', type: 'file', required: true, vars: true }, { id: 'op', label: '要做什麼', type: 'select', default: 'frames', options: Object.entries(VIDEO).map(([v, label]) => ({ v, label })), hint: '剪接、壓縮、轉檔這類，瀏覽器做不到，要用影片軟體。' },
    { id: 'everySeconds', label: '每隔幾秒一張', type: 'number', default: 10, min: 0.2, max: 3600, when: (p) => (p.op || 'frames') === 'frames' }, { id: 'max', label: '最多幾張', type: 'number', default: 12, min: 1, max: 60, when: (p) => (p.op || 'frames') === 'frames', hint: '影片很長時會平均分配，不會只有開頭。' }, { id: 'width', label: '畫面寬度', type: 'number', default: 1280, min: 160, max: 3840, advanced: true, when: (p) => (p.op || 'frames') === 'frames' }
  ],
  outputs: [{ id: 'files', name: '做好的檔案', type: 'list', sample: [{ ...IMG, name: '課程（00-10）.jpg', at: 10 }] }, { id: 'count', name: '幾個', type: 'number', sample: 1 }, { id: 'seconds', name: '影片多長（秒）', type: 'number', sample: 120 }, { id: 'text', name: '說明', type: 'text', sample: '從「課程.mp4」擷取了 12 張畫面' }],
  perm: 'media.process', level: 'create', summary: (p) => joinParts([VIDEO[p.op || 'frames'], (p.op || 'frames') === 'frames' ? `每 ${show(p.everySeconds ?? 10)} 秒一張` : '', fileName(p.file)], '・'),
  preview: async ({ params: p }) => { const f = await fileOf(p.file, '影片'); return (p.op || 'frames') === 'frames' ? `會從「${f.name}」每隔 ${show(p.everySeconds ?? 10)} 秒擷取一張，最多 ${show(p.max ?? 12)} 張，存成圖片。` : `會把「${f.name}」的聲音另存成 WAV。`; },
  run: async (ctx) => {
    const p = ctx.params, f = await fileOf(p.file, '影片'); if (!/^video\//.test(f.mime || '')) throw fail(`「${clip(f.name, 24)}」不是影片。`, 'unsupported');
    if (p.op === 'audio') { const buf = await decode(f), file = await saveFile(wav(channelsOf(buf), buf.sampleRate), `${baseName(f.name)}（聲音）.wav`); return { files: [file], file, count: 1, seconds: Math.round(buf.duration), text: `從「${f.name}」取出 ${len(buf.duration)}的聲音，${sizeText(file.size)}` }; }
    const { v, close } = await openVideo(f, ctx.signal), files = []; try {
      const max = Math.round(clampNum(p.max, 12, 1, 60)), every = clampNum(p.everySeconds, 10, 0.2, 3600), all = Math.floor(v.duration / every) + 1, n = Math.min(max, all), gap = all > max ? v.duration / n : every, k = Math.min(1, clampNum(p.width, 1280, 160, 3840) / v.videoWidth); if (all > max) ctx.log?.(`影片長 ${len(v.duration)}，每 ${every} 秒一張會有 ${all} 張，改成平均取 ${n} 張`);
      for (let i = 0; i < n; i++) { stopped(ctx.signal); const t = Math.min(i * gap, Math.max(0, v.duration - 0.05)); if (Math.abs(v.currentTime - t) > 0.01) { const s = once(v, 'seeked', 15000, ctx.signal); v.currentTime = t; await s; } const c = draw(Object.assign(v, { width: v.videoWidth, height: v.videoHeight }), v.videoWidth * k, v.videoHeight * k), m = `${String(Math.floor(t / 60)).padStart(2, '0')}-${String(Math.floor(t % 60)).padStart(2, '0')}${gap < 1 ? `.${Math.floor((t * 10) % 10)}` : ''}`; files.push({ ...(await saveFile(await toBlob(c, 'image/jpeg', 0.86), `${baseName(f.name)}（${m}）.jpg`)), at: Math.round(t * 10) / 10 }); ctx.progress?.((i + 1) / n); }
      return { files, file: files[0] || null, count: files.length, seconds: Math.round(v.duration), text: `從「${f.name}」擷取了 ${files.length} 張畫面` };
    } catch (e) { await dropFiles(files); throw e; } finally { close(); }
  },
  undo: undoFiles
});
