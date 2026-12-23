// 掃 QR 或貼上連線資料。瀏覽器不會讀 QR 的時候，貼上一樣可以連。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Field, Area, Note, toast, copyText } from './kit.mjs';
import { Qr } from '../flow/qr.mjs';

const isCode = (t) => /CZ1\.[\w-]{20,}/.test(t);
async function reader() {
  const own = await import('../../ocr/codes.mjs').then((m) => m.readCodes, () => null); if (own) return async (c) => (await own(c)).map((x) => x.text);
  if (!('BarcodeDetector' in globalThis)) return null; const d = new BarcodeDetector({ formats: ['qr_code'] }); return async (c) => (await d.detect(c)).map((x) => x.rawValue);
}
export function Scan({ onGot }) {
  const v = useRef(), [bad, setBad] = useState(''), [text, set] = useState('');
  useEffect(() => {
    let on = true, stream, timer; const stop = () => { on = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    (async () => {
      const read = await reader(); if (!on) return; if (!read) return setBad('這個瀏覽器不會讀 QR，改用貼上的。');
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { return on && setBad('沒有相機可以用，改用貼上的。'); } if (!on) return stop();
      v.current.srcObject = stream; await v.current.play().catch(() => {}); const c = document.createElement('canvas');
      const look = async () => { if (!on) return; const w = v.current?.videoWidth; if (w) { c.width = w; c.height = v.current.videoHeight; c.getContext('2d', { willReadFrequently: true }).drawImage(v.current, 0, 0); const hit = (await read(c).catch(() => [])).find(isCode); if (hit && on) { stop(); return onGot(hit); } } timer = setTimeout(look, 220); }; look();
    })(); return stop;
  }, []);
  return html`${bad ? html`<${Note} icon="camera-off">${bad}</${Note}>` : html`<div class="mt-cam"><video ref=${v} playsinline muted /></div>`}<${Field} label="或貼上另一台複製的文字"><${Area} value=${text} onInput=${set} rows=${3} placeholder="CZ1. 開頭" aria-label="連線資料" /></${Field}><${Btn} block disabled=${!isCode(text)} onClick=${() => onGot(text)}>用這一段</${Btn}>`;
}
export const Code = ({ code, label }) => html`<div class="mt-qr"><${Qr} text=${code} label=${label} /><${Btn} kind="plain" icon="copy" onClick=${async () => toast((await copyText(code)) ? '複製好了，傳給另一台貼上' : '複製不了，改用掃的')}>複製成文字</${Btn}></div>`;
