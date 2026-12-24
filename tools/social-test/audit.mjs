// 在頁面裡跑的檢查：看得到的東西有沒有超出畫面、字被切掉、按不到、字太小、對比太低。
//   const bad = await audit(a.frame('Social.html'));   // 字串陣列，空的就是沒問題
// 只看現在畫面上最上面那一層（被蓋住的不算）。故意的例外在節點上加 data-audit="off"。
//   base：框自己沒有底色、透出外面那一頁的時候，外面是什麼顏色 [r, g, b]
export const audit = (frame, under = null) => frame.evaluate((under) => {
  const out = new Set(), W = innerWidth, H = innerHeight, D = document;
  const off = (el) => !!el.closest('[data-audit="off"]');
  const label = (el) => { const c = [...el.classList].slice(0, 3).join('.'); const t = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 18); return el.tagName.toLowerCase() + (c ? '.' + c : '') + (t ? '「' + t + '」' : ''); };
  const say = (what, el, more) => { if (!off(el)) out.add(what + '：' + label(el) + (more ? '（' + more + '）' : '')); };
  const seen = (el) => { if (!el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W; };
  // 有沒有被別層蓋住：量中心點（和左上、右下往內一點）
  const onTop = (el, r) => { const pts = [[.5, .5], [.15, .5], [.85, .5]]; return pts.some(([x, y]) => { const px = Math.min(W - 1, Math.max(0, r.left + r.width * x)), py = Math.min(H - 1, Math.max(0, r.top + r.height * y)); const t = D.elementFromPoint(px, py); return t && (t === el || el.contains(t) || t.contains(el)); }); };
  if (D.documentElement.scrollWidth > W + 1) out.add('整頁有橫向捲動：' + D.documentElement.scrollWidth + ' > ' + W);
  const style = new Map(), css = (el) => { let s = style.get(el); if (!s) style.set(el, s = getComputedStyle(el)); return s; };
  // ---- 顏色 ----
  const rgba = (c) => {
    let m = /^rgba?\(([^)]+)\)/.exec(c); if (m) { const v = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return [v[0], v[1], v[2], v[3] ?? 1]; }
    m = /^color\(srgb ([^)]+)\)/.exec(c); if (m) { const v = m[1].split(/[\s/]+/).filter(Boolean).map(parseFloat); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; } return null;
  };
  const over = (a, b) => { const k = a[3] + b[3] * (1 - a[3]); return k ? [0, 1, 2].map((i) => (a[i] * a[3] + b[i] * b[3] * (1 - a[3])) / k).concat(k) : [0, 0, 0, 0]; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const behind = (el) => { const stack = [], at = el.getBoundingClientRect(), cx = at.left + at.width / 2, cy = at.top + at.height / 2; let held = false; for (let n = el; n; n = n.parentElement) { held ||= n !== el && /auto|scroll|hidden|clip/.test(css(n).overflow); if (!held && n !== el && n !== D.body && n !== D.documentElement && at.width) { const q = n.getBoundingClientRect(); if (q.width && (cx < q.left || cx > q.right || cy < q.top || cy > q.bottom)) continue; }   /* 擺到外面去的字，底不是那一塊；在捲動的容器裡只是還沒捲到，不算 */
    const s = css(n), im = s.backgroundImage; const c = rgba(s.backgroundColor); if (/url\(/.test(im) && n !== D.body && n !== D.documentElement && !/svg/.test(im)) return null; const sizes = s.backgroundSize.split(','), thick = im.split(/,\s*(?=[a-z-]*gradient\(|none|url\()/).filter((q, i) => /gradient/.test(q) && !/(^| )[0-3](\.\d+)?px/.test((sizes[i % sizes.length] || '').trim())).join(' '), g = thick && thick.match(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g); if (g) { const k = rgba(g.at(-1)); if (k && k[3] > 0) stack.push(k); } if (c && c[3] > 0) stack.push(c); if (stack.length && stack.at(-1)[3] >= .995) break; if ([...n.children].some((k) => k !== el && (k.tagName === 'IMG' || k.tagName === 'CANVAS' || k.tagName === 'VIDEO') && css(k).position === 'absolute')) return null; }
    let base = under ? [...under, 1] : [255, 255, 255, 1]; for (const c of stack.reverse()) base = over(c, base); return base; };
  const ink3 = (() => { const p = D.createElement('i'); p.style.color = 'var(--wk-ink-3)'; D.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; })();
  for (const a of D.querySelectorAll('.so-av')) { const w = a.offsetWidth; if (w && seen(a) && [...a.childNodes].some((x) => x.nodeType === 3 && x.data.trim()) && parseFloat(css(a).fontSize) > Math.max(12, w * .62)) say('頭像的字被別的樣式放大了', a); }
  // ---- 文字 ----
  const walk = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT); let n;
  while ((n = walk.nextNode())) {
    const t = n.data.trim(), el = n.parentElement; if (!t || !el || /^(SCRIPT|STYLE|TITLE|OPTION|TEXTAREA)$/.test(el.tagName) || el.closest('svg,[hidden],.so-sr,.wos-sr') || !seen(el)) continue;
    const g = D.createRange(); g.selectNodeContents(n); const rects = [...g.getClientRects()].filter((r) => r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < H); if (!rects.length || !onTop(el, rects[0])) continue;
    const s = css(el), size = parseFloat(s.fontSize); if (size < 11) say('字小於 11', el, size.toFixed(1));
    const L = Math.min(...rects.map((r) => r.left)), R = Math.max(...rects.map((r) => r.right)), B = Math.max(...rects.map((r) => r.bottom));
    let soft = false, scroller = false;
    for (let p = el; p && p !== D.documentElement; p = p.parentElement) {
      const q = css(p), box = p.getBoundingClientRect(); if (q.textOverflow === 'ellipsis' || (q.webkitLineClamp && q.webkitLineClamp !== 'none')) soft = true;
      const x = /auto|scroll/.test(q.overflowX), y = /auto|scroll/.test(q.overflowY);
      if (!soft && !scroller && !x && /hidden|clip/.test(q.overflowX) && p.tagName !== 'BODY' && (R > box.right + 2 || L < box.left - 2)) { say('字被切掉（橫）', el); break; }
      if (!soft && !y && /hidden|clip/.test(q.overflowY) && p.tagName !== 'BODY' && box.height < H * .7 && B > box.bottom + 4 && rects[0].top < box.bottom) { say('字被切掉（直）', el); break; }
      if (x) scroller = true; if (y) break;
    }
    if (!scroller && !soft && (R > W + 1 || L < -1)) say('字超出畫面', el);
    if (!el.closest('[aria-disabled="true"],:disabled')) {
      const c = rgba(s.color), b = behind(el); let k = 1; for (let p = el; p; p = p.parentElement) k *= +css(p).opacity;
      if (c && b && k > .9) { const f = over(c, b), a1 = lum(f), a2 = lum(b), ratio = (Math.max(a1, a2) + .05) / (Math.min(a1, a2) + .05), big = size >= 18 || (size >= 15 && +s.fontWeight >= 700); if (ratio < 2.95) say('對比太低', el, ratio.toFixed(1)); else if (ratio < 4.4 && !big && s.color !== ink3) say('對比偏低', el, ratio.toFixed(1)); }
    }
  }
  // ---- 按得到 ----
  const HIT = 'button,a[href],input:not([type=hidden]):not([type=file]),select,textarea,summary,[role=button],[role=switch],[role=checkbox],[role=radio],[role=tab],[role=menuitem]';
  const boxes = [];
  for (const el of D.querySelectorAll(HIT)) {
    if (!seen(el) || off(el)) continue; const r = el.getBoundingClientRect(); if (!onTop(el, r)) continue; const s = css(el); if (s.pointerEvents === 'none') continue;   // 多選的時候大頭貼按不到，按的是整列
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(range|checkbox|radio|color|button|submit)$/.test(el.type) && parseFloat(s.fontSize) < 16) say('輸入框字小於 16，iPhone 會自動放大', el, s.fontSize);
    if (!(el.textContent || '').trim() && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.title && !el.getAttribute('placeholder') && !el.labels?.length && !el.querySelector('img[alt]:not([alt=""])')) say('按鈕沒有名字（讀屏念不出來）', el);
    if (el.type === 'range' || (el.tagName === 'A' && el.closest('p'))) continue;
    let { left, top, right, bottom } = r;
    for (const p of ['::before', '::after']) { const q = getComputedStyle(el, p); if (q.content === 'none' || q.position !== 'absolute' || q.pointerEvents === 'none') continue; const v = (x) => { const k = parseFloat(x); return Number.isFinite(k) ? k : 0; }; left = Math.min(left, r.left + v(q.left)); top = Math.min(top, r.top + v(q.top)); right = Math.max(right, r.right - v(q.right)); bottom = Math.max(bottom, r.bottom - v(q.bottom)); }
    const w = right - left, h = bottom - top; if (w < 43.5 || h < 43.5) { const wrap = el.closest('label'); if (wrap && wrap !== el) { const q = wrap.getBoundingClientRect(); if (q.width >= 43.5 && q.height >= 43.5) continue; } say('按的範圍小於 44', el, Math.round(w) + '×' + Math.round(h)); }
    let c = r; for (let p = el.parentElement; p && p !== D.body; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(css(p).overflowY)) { const q = p.getBoundingClientRect(); c = { left: Math.max(c.left, q.left), right: Math.min(c.right, q.right), top: Math.max(c.top, q.top), bottom: Math.min(c.bottom, q.bottom) }; }
    if (el.tagName === 'INPUT') { const s = css(el); c = { left: c.left, top: c.top, bottom: c.bottom, right: Math.min(c.right, r.right - (parseFloat(s.paddingRight) || 0) * (r.width / el.offsetWidth || 1)) }; }   // 右邊留白給「清除」那一顆，不算疊在一起；平板整頁放大的時候，留白也要跟著放大
    boxes.push([el, c]);   // 捲到一半、被捲動區切掉的部分看不到，不算和底下的按鈕疊在一起
  }
  // 黏在上面、底色不透明的那一條：內容捲過去本來就會被它蓋住
  const pinned = (el) => { for (let p = el; p && p !== D.body; p = p.parentElement) { const s = css(p); if (s.position === 'sticky' && s.top !== 'auto' && (rgba(s.backgroundColor)?.[3] ?? 0) > .95) return p; } return null; };
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, p] = boxes[i], [b, q] = boxes[j]; if (pinned(a) !== pinned(b) || a.contains(b) || b.contains(a) || !!a.closest('.so-toast') !== !!b.closest('.so-toast')) continue; const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 6 && y > 6) say('兩個按鈕疊在一起', a, label(b)); }   // 浮在上面幾秒就走的提示，不算疊到底下的清單
  // ---- 超出畫面的圖與框 ----
  for (const el of D.querySelectorAll('img,canvas,video,.so-card,.so-list,.so-btn')) { if (!seen(el) || off(el)) continue; const r = el.getBoundingClientRect(); if (r.right <= W + 1 && r.left >= -1) continue; let ok = false; for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(css(p).overflowX) && p !== D.body) { ok = true; break; } if (!ok) say('超出畫面', el); }
  for (const im of D.querySelectorAll('img')) if (seen(im) && im.complete && !im.naturalWidth && im.getAttribute('src')) say('圖破掉了', im, (im.getAttribute('src') || '').slice(0, 40));
  return [...out];
}, under);
