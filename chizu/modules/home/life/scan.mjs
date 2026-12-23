// 用鏡頭讀條碼或 QR。瀏覽器自己會讀就用它；不會的（iPhone、iPad）商品條碼自己讀，QR 交給 ocr/codes.mjs；都不行就手動輸入。
//   const code = await scanCode({ title:'掃條碼', kind:'item'|'qr', manual:'輸入條碼數字' })  → 文字；取消回 undefined
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Btn, Input, pickFiles, sheet, loadCSS } from '../../../core/ui.mjs';
import { readEan } from './ean.mjs';
import { canvasOf, openImage } from './photo.mjs';

loadCSS(new URL('./life.css', import.meta.url).href);
const FORMATS = { item: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'], qr: ['qr_code'] };
async function builtIn(kind) {
  if (!('BarcodeDetector' in globalThis)) return null;
  try { const can = await BarcodeDetector.getSupportedFormats(), use = FORMATS[kind].filter((f) => can.includes(f)); return use.length ? new BarcodeDetector({ formats: use }) : null; } catch { return null; }
}
function grayOf(canvas) { const { width: w, height: h } = canvas, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, out = new Uint8Array(w * h); for (let i = 0, p = 0; p < out.length; i += 4, p++) out[p] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; return { gray: out, w, h }; }
/** 回傳一個會讀 canvas 的函式；這台裝置讀不了這種碼就回 null */
export async function makeReader(kind = 'item') {
  const own = await builtIn(kind); if (own) return async (canvas) => (await own.detect(canvas))[0]?.rawValue || null;
  if (kind === 'item') return async (canvas) => { const g = grayOf(canvas); return readEan(g.gray, g.w, g.h); };
  const read = await import('../../../ocr/codes.mjs').then((m) => m.readCodes, () => null);
  return read && (async (canvas) => (await read(canvas))[0]?.text || null);
}
export const scanCode = (o = {}) => sheet(({ close }) => html`<${Scanner} ...${o} close=${close} />`, { title: o.title || '掃條碼', size: 's' }).done;

function Scanner({ kind = 'item', manual = '輸入條碼數字', hint = '對準條碼，讀到會自己關掉', close }) {
  const video = useRef(), [state, set] = useState('open'), [text, setText] = useState(''), [err, setErr] = useState('');
  useEffect(() => {
    let live = true, stream = null, timer = 0;
    (async () => {
      const read = await makeReader(kind); if (!live) return;
      if (!read) { set('no'); setErr('這個瀏覽器讀不了 QR，請用手機的相機掃。'); return; }
      if (!navigator.mediaDevices?.getUserMedia) { set('no'); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { if (live) { set('no'); setErr('沒有拿到相機。可以拍一張，或自己輸入。'); } return; }
      if (!live) { stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current; v.srcObject = stream; await v.play().catch(() => {}); set('on');
      const c = canvasOf(960, 320);
      const look = async () => {
        if (!live) return; const vw = v.videoWidth, vh = v.videoHeight;
        if (vw) { const h = kind === 'item' ? Math.round(vw / 3) : vw; c.height = kind === 'item' ? 320 : 960; c.getContext('2d').drawImage(v, 0, Math.max(0, (vh - h) / 2), vw, Math.min(vh, h), 0, 0, c.width, c.height); const code = await read(c).catch(() => null); if (code && live) { navigator.vibrate?.(12); close(code); return; } }
        timer = setTimeout(look, 160);
      };
      look();
    })();
    return () => { live = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  const fromPhoto = async () => {
    const [f] = await pickFiles({ accept: 'image/*', capture: 'environment' }); if (!f) return; setErr('');
    try { const bmp = await openImage(f), read = await makeReader(kind), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = canvasOf(bmp.width * k, bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); const code = read && await read(c); if (code) close(code); else setErr('這張照片讀不出來。靠近一點、不要反光，再拍一次。'); } catch (e) { setErr(e.message); }
  };
  return html`<div class="lf-scan">${state !== 'no' && html`<div class=${'lf-cam is-' + kind}><video ref=${video} playsinline muted /><i /></div>`}
    <p class="cz-dim">${err || (state === 'no' ? '這台裝置沒有相機，自己輸入就好。' : hint)}</p>
    ${manual && html`<${Input} value=${text} inputmode=${kind === 'item' ? 'numeric' : 'text'} placeholder=${manual} aria-label=${manual} onInput=${setText} onEnter=${(v) => v.trim() && close(v.trim())} end=${html`<${Btn} size="s" disabled=${!text.trim()} onClick=${() => close(text.trim())}>用這個</${Btn}>`} />`}
    <${Btn} icon="camera" onClick=${fromPhoto}>改用拍照</${Btn}></div>`;
}
