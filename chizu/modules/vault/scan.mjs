// 讀 QR：瀏覽器有內建的就用，沒有就用「掃描」那邊的解碼器。相機畫面只在這裡用，不存照片。
import { html, signal, useState, useEffect, useRef } from '../../core/lib.mjs';
import { Btn, sheet, menu, pickFiles, toast, loadCSS } from '../../core/ui.mjs';
import { during } from './safe.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const READER = new URL('../../ocr/codes.mjs', import.meta.url).href, ours = signal(null);
const builtIn = () => 'BarcodeDetector' in window;
export const canScan = () => !!ours.value || builtIn();
// 沒有內建的瀏覽器：看離線清單裡有沒有解碼器，沒有就不出現掃描的按鈕，免得按了才說不行
export async function findReader() { if (builtIn() || ours.peek()) return; try { const list = await (await fetch(new URL('../../files.js', import.meta.url))).text(); if (list.includes('"ocr/codes.mjs"')) ours.value = await import(READER); } catch { /* 離線或還沒有：就不提供掃描 */ } }
export async function readQr(source) {
  const mod = ours.peek(); if (mod) return (await mod.readCodes(source))[0]?.text || '';
  try { return (await new BarcodeDetector({ formats: ['qr_code'] }).detect(source))[0]?.rawValue || ''; } catch { return ''; }
}
function Camera({ close }) {
  const v = useRef(), [bad, setBad] = useState('');
  useEffect(() => {
    let on = true, stream, t; const look = async () => { if (!on) return; const text = v.current?.readyState >= 2 ? await readQr(v.current) : ''; if (text && on) return close(text); t = setTimeout(look, 180); };
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } }).then((s) => { stream = s; if (!on) return s.getTracks().forEach((x) => x.stop()); v.current.srcObject = s; v.current.play(); look(); }).catch(() => setBad('相機打不開。到瀏覽器的設定允許使用相機，或改選一張截圖。')); if (!navigator.mediaDevices) setBad('這個瀏覽器不能用相機，改選一張截圖。');
    return () => { on = false; clearTimeout(t); stream?.getTracks().forEach((x) => x.stop()); };
  }, []);
  return bad ? html`<p class="vt-hint">${bad}</p>` : html`<div class="vt-cam"><video ref=${v} playsinline muted /><i /></div><p class="vt-hint">把 QR 放進框裡</p>`;
}
const fromCamera = () => during(() => sheet(({ close }) => html`<${Camera} close=${close} />`, { title: '掃 QR', size: 's', cls: 'vt-sheet' }).done);
async function fromImage() {
  const [file] = await during(() => pickFiles({ accept: 'image/*' })); if (!file) return ''; const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); const text = await readQr(img); if (!text) toast('這張圖裡找不到 QR，截清楚一點再試'); return text; } catch { toast('這張圖打不開'); return ''; } finally { URL.revokeObjectURL(url); }
}
// → 讀到的文字；取消就是空字串
export function scanCode() { return new Promise((ok) => { const l = sheet(({ close }) => html`<div class="cz-form"><${Btn} size="l" block icon="camera" onClick=${() => close('camera')}>用相機掃</${Btn}><${Btn} size="l" block icon="image" onClick=${() => close('image')}>選一張截圖</${Btn}></div>`, { title: '掃 QR', size: 's' }); l.done.then((how) => ok(how === 'camera' ? fromCamera().then((t) => t || '') : how === 'image' ? fromImage() : '')); }); }
