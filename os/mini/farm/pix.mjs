// 把一張像素小圖放進畫面：一個點一定是整數個螢幕像素，放大也不會糊。
import { h } from '../../social/kit.mjs';
let k = 0, at = 0;
/** 畫面上一個 css 點等於幾個螢幕像素（外殼會把整支手機放大縮小，不能只看 devicePixelRatio） */
export function density() { const t = performance.now(); if (!k || t - at > 800) { const el = document.querySelector('.so'), w = el?.offsetWidth; k = (w ? el.getBoundingClientRect().width / w : 1) * (window.devicePixelRatio || 1) || 1; at = t; } return k; }
/** key 一樣就沿用同一張（重畫的時候不會閃）；want 是一個點要多大（css 點） */
export function pix(key, make, want = 2, o = {}) {
  const b = make(), d = density(), u = Math.max(1, Math.round(want * d)) / d;
  return h('canvas.farm-px', { key: 'px' + key + '@' + want, keep: true, width: b.w, height: b.h, 'aria-hidden': 'true', class: o.class, style: { width: b.w * u + 'px', height: b.h * u + 'px' }, ref: (el) => { if (el.__px === key) return; el.__px = key; const x = el.getContext('2d'), im = x.createImageData(b.w, b.h); new Uint32Array(im.data.buffer).set(b.d); x.putImageData(im, 0, 0); } });
}
