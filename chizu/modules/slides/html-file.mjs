// 單一網頁檔：圖片、字體、換頁動畫都在裡面，傳給別人用瀏覽器打開就能播。備註不會放進去。
import { escapeHtml, escapeText } from '../../fmt/chars.mjs';
import { assetsOf, scenesOf, fontCss } from './ready.mjs';
import { paint } from './paint.mjs';

// 這一段會整段寫進檔案裡
function player() {
  const pages = [...document.querySelectorAll('.s')], stage = document.querySelector('.stage'), no = document.querySelector('.no'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, W = +stage.dataset.w, H = +stage.dataset.h, auto = +stage.dataset.auto || 0; let at = Math.max(0, Math.min(pages.length - 1, (parseInt(location.hash.slice(1), 10) || 1) - 1)), step = 0, cur = null, timer = 0;
  const fit = () => stage.style.setProperty('--k', Math.min(innerWidth / W, innerHeight / H)), steps = (i) => Math.max(0, ...[...pages[i].content.querySelectorAll('[data-b]')].map((e) => +e.dataset.b));
  const show = (i, n, dir) => { const was = cur, page = pages[i], layer = document.createElement('div'); layer.className = 'layer'; layer.append(page.content.cloneNode(true)); settle(stage, was); stage.append(layer); cur = layer; at = i; step = n; showStep(layer.firstElementChild, n, true); if (was) swapLayers(was, layer, calm ? 'none' : (dir > 0 ? page : pages[i + 1] || page).dataset.t, dir); no.textContent = `${i + 1} / ${pages.length}`; history.replaceState(null, '', '#' + (i + 1)); wait(); };
  const go = (d) => { const n = steps(at); if (d > 0) { if (step < n) { step++; showStep(cur.firstElementChild, step, calm); wait(); } else if (at < pages.length - 1) show(at + 1, 0, 1); else if (stage.dataset.loop) show(0, 0, 1); } else if (step > 0) { step--; showStep(cur.firstElementChild, step, true); } else if (at > 0) show(at - 1, steps(at - 1), -1); };
  const wait = () => { clearTimeout(timer); if (auto) timer = setTimeout(() => go(1), auto / (steps(at) + 1)); }, full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}));
  addEventListener('resize', fit); addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1 }[e.key]; if (d) { e.preventDefault(); go(d); } else if (e.key === 'Home') show(0, 0, -1); else if (e.key === 'End') show(pages.length - 1, 0, 1); else if (e.key === 'f') full(); });
  let x = null; addEventListener('pointerdown', (e) => { x = e.pointerType === 'mouse' ? null : e.clientX; }); addEventListener('pointerup', (e) => { if (x === null) return; const d = e.clientX - x; if (Math.abs(d) > 40) go(d < 0 ? 1 : -1); }); addEventListener('click', (e) => { if (e.target.closest('a, button') || x !== null) return; go(e.clientX < innerWidth * 0.2 ? -1 : 1); });
  document.querySelector('.prev').onclick = () => go(-1); document.querySelector('.next').onclick = () => go(1); document.querySelector('.full').onclick = full; fit(); show(at, 0, 1);
}
export async function deckToHtml(deck) {
  const scenes = scenesOf(deck), a = await assetsOf(scenes, { embed: true }), [fonts, motion] = await Promise.all([fontCss(scenes), fetch(new URL('./motion.mjs', import.meta.url)).then((r) => r.text())]), { W, H } = scenes[0], auto = deck.auto?.on ? (deck.auto.sec || 8) * 1000 : 0;
  const pages = scenes.map((sc) => `<template class="s" data-t="${escapeHtml(sc.slide.trans || deck.trans || 'fade')}"><div class="p" style="background:${sc.bg};color:${sc.C.ink}">${paint(sc, { ...a, links: true })}</div></template>`).join('\n');
  return `<!DOCTYPE html>
<html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escapeText(deck.title || '簡報')}</title>
<style>${fonts}html,body{margin:0;height:100%;background:#000;overflow:hidden;touch-action:none;-webkit-text-size-adjust:100%}.stage{position:fixed;left:50%;top:50%;width:calc(${W}px*var(--k));height:calc(${H}px*var(--k));transform:translate(-50%,-50%);overflow:hidden}.layer{position:absolute;inset:0;overflow:hidden}.p{position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;transform:scale(var(--k));transform-origin:0 0;font-kerning:normal}nav{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);display:flex;align-items:center;gap:4px;padding:4px;border-radius:14px;background:rgba(26,23,20,.88);color:#f6f1ea;font:500 14px/1 system-ui,sans-serif;opacity:0;transition:opacity .2s}body:hover nav,nav:focus-within{opacity:1}@media(hover:none){nav{opacity:.75}}nav button{min-width:44px;height:40px;border:0;border-radius:10px;background:none;color:inherit;font:inherit;cursor:pointer}nav button:hover{background:rgba(255,255,255,.14)}.no{min-width:64px;text-align:center}noscript{color:#fff}@media print{nav{display:none}}</style></head>
<body><div class="stage" data-w="${W}" data-h="${H}"${auto ? ` data-auto="${auto}"${deck.auto.loop ? ' data-loop="1"' : ''}` : ''}></div>
${pages}
<nav aria-label="播放工具"><button class="prev" aria-label="上一張">←</button><span class="no"></span><button class="next" aria-label="下一張">→</button><button class="full">全螢幕</button></nav>
<script>${motion.replace(/^export /gm, '')}
(${player.toString()})();</script></body></html>`;
}
