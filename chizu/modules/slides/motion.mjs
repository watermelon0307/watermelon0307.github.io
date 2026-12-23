// 換頁和逐項出現。不依賴別的模組：播放畫面和匯出的單一網頁檔用同一份。
const EASE = 'cubic-bezier(.3,.7,.2,1)', num = (v) => Math.round(v * 100) / 100;
/** 前 n 步的東西看得到。剛出現的那一項輕輕浮上來 */
export function showStep(paper, n, still) {
  for (const el of paper.querySelectorAll('[data-b]')) {
    const on = +el.dataset.b <= n, was = el.style.visibility !== 'hidden'; el.style.visibility = on ? 'visible' : 'hidden';
    if (on && !was && !still && el.animate) el.animate({ opacity: [0, getComputedStyle(el).opacity], translate: ['0 14px', '0 0'] }, { duration: 340, easing: EASE });
  }
}
/** 換到一半又按下一張：先把還沒做完的收好 */
export function settle(host, keep) { for (const el of [...host.children]) if (el !== keep) el.remove(); keep?.getAnimations?.({ subtree: true }).forEach((a) => a.finish()); }

const seen = (el) => el.style.visibility !== 'hidden', isText = (key) => key.startsWith('t:'), spot = (paper) => { const p = paper.getBoundingClientRect(), k = p.width / paper.offsetWidth || 1; return (r) => ({ x: (r.left - p.left) / k, y: (r.top - p.top) / k, w: r.width / k, h: r.height / k }); };
const inkRect = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
/** 神奇移動：前後兩張有同一段字、同一張圖，就從舊的位置滑到新的位置，其他的淡出淡入 */
function morph(from, to, ms) {
  const A = from.firstElementChild, B = to.firstElementChild, atA = spot(A), atB = spot(B), old = new Map(), opt = { duration: ms, easing: EASE }, late = { duration: ms * 0.6, delay: ms * 0.4, easing: 'ease-out', fill: 'backwards' }, gone = new Set(), kept = new Set();
  for (const e of A.querySelectorAll('[data-k]')) if (seen(e)) { if (!old.has(e.dataset.k)) old.set(e.dataset.k, []); old.get(e.dataset.k).push(e); }
  const decos = new Map([...A.children].filter((e) => e.dataset.d).map((e) => [e.outerHTML, e]));
  for (const e of B.querySelectorAll('[data-k]')) {
    const o = seen(e) && old.get(e.dataset.k)?.shift(); if (!o) continue; kept.add(e); gone.add(o);
    if (isText(e.dataset.k)) {
      const a = atA(inkRect(o)), b = atB(inkRect(e)), c = atB(e.getBoundingClientRect()), ca = getComputedStyle(o), cb = getComputedStyle(e), s = parseFloat(ca.fontSize) / parseFloat(cb.fontSize), cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      e.animate({ translate: [`${num(a.x - cx - s * (b.x - cx))}px ${num(a.y - cy - s * (b.y - cy))}px`, '0 0'], scale: [String(num(s)), '1'], color: [ca.color, cb.color] }, opt);
    } else if (e.firstElementChild?.tagName === 'svg') { const a = atA(o.getBoundingClientRect()), b = atB(e.getBoundingClientRect()); e.animate({ translate: [`${num(a.x + a.w / 2 - b.x - b.w / 2)}px ${num(a.y + a.h / 2 - b.y - b.h / 2)}px`, '0 0'], scale: [`${num(a.w / b.w)} ${num(a.h / b.h)}`, '1 1'] }, opt); }
    else e.animate(Object.fromEntries(['left', 'top', 'width', 'height'].map((p) => [p, [o.style[p], e.style[p]]]).concat([['backgroundColor', [getComputedStyle(o).backgroundColor, getComputedStyle(e).backgroundColor]]])), opt);
  }
  const fadeIn = (e) => { if (kept.has(e)) return; const twin = e.dataset.d && decos.get(e.outerHTML); if (twin) { gone.add(twin); return; } if ([...kept].some((k) => e.contains(k))) { for (const c of e.children) fadeIn(c); return; } e.animate({ opacity: [0, getComputedStyle(e).opacity] }, late); };
  const fadeOut = (e) => { if (gone.has(e)) { e.style.visibility = 'hidden'; return; } if ([...gone].some((g) => e.contains(g))) for (const c of e.children) fadeOut(c); else e.animate({ opacity: [getComputedStyle(e).opacity, 0] }, { duration: ms * 0.45, fill: 'forwards' }); };
  for (const e of B.children) fadeIn(e); for (const e of A.children) fadeOut(e);
  B.animate({ backgroundColor: [getComputedStyle(A).backgroundColor, getComputedStyle(B).backgroundColor] }, opt); from.style.zIndex = 1; A.style.background = 'transparent';
}
/** from、to 是疊在一起的兩層。做完會把舊的拿掉 */
export function swapLayers(from, to, kind, dir) {
  const end = () => from.remove(); if (kind === 'none' || !to.animate) return end(); const ms = { fade: 360, push: 520, magic: 640 }[kind] || 360;
  if (kind === 'push') { from.animate({ translate: ['0 0', `${dir > 0 ? -100 : 100}% 0`] }, { duration: ms, easing: EASE, fill: 'forwards' }); to.animate({ translate: [`${dir > 0 ? 100 : -100}% 0`, '0 0'] }, { duration: ms, easing: EASE }); }
  else if (kind === 'magic') morph(from, to, ms); else to.animate({ opacity: [0, 1] }, { duration: ms, easing: 'ease' });
  setTimeout(end, ms + 30);
}
