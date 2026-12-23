// 把畫面上的一塊變成圖片：名片、長截圖、年度回顧、拼貼、海報、票根都用這一支。
//
//   const blob = await snap(節點, { scale: 3 });                 // PNG；背景透明就是透明
//   const blob = await snap(捲動區, { full: true, bg: true });   // 整段內容（不只看得到的），補上頁面的底色
//   await save(blob, '名片.png', 'image/png')                    // media.mjs：手機跳分享，電腦下載
//
// 不想出現在圖上的東西加 data-snap="off"。圖片、畫布、影片目前那一格、SVG、偽元素、內嵌字型都會一起帶進去。
// 做法是把算好的樣式寫進一份複本，包成 SVG 再畫到畫布上；跨網域又沒開放的圖片會變成空白。
const XHTML = 'http://www.w3.org/1999/xhtml', SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'OBJECT']);
const DROP = /^(animation|transition|will-change|cursor|pointer-events|user-select|-webkit-user|touch-action|scroll|overscroll|caret|contain|content-visibility|view-|timeline|interactivity)/;
const asData = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const got = new Map();
const inline = (url) => { if (url.startsWith('data:')) return Promise.resolve(url); if (!got.has(url)) { const p = fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('圖片讀不到')))).then(asData).catch(() => ''); got.set(url, p); setTimeout(() => got.delete(url), 60000); } return got.get(url); };
async function urls(value) {
  let out = value; for (const m of [...value.matchAll(/url\((["']?)(.*?)\1\)/g)]) if (!m[2].startsWith('#')) out = out.replace(m[0], 'url("' + (await inline(new URL(m[2], document.baseURI).href)) + '")'); return out;
}
/** 每種標籤沒有任何樣式時的樣子：只寫不一樣的，圖才不會大到畫不動 */
let blank = null; const plain = new Map();
function defaults(tag, ns) {
  const k = ns + tag; if (plain.has(k)) return plain.get(k);
  if (!blank) { blank = document.createElement('iframe'); blank.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden'; blank.setAttribute('aria-hidden', 'true'); document.body.append(blank); }
  const d = blank.contentDocument, el = d.createElementNS(ns, tag); d.body.append(el); const cs = d.defaultView.getComputedStyle(el), o = {}; for (const p of cs) o[p] = cs.getPropertyValue(p); el.remove(); plain.set(k, o); return o;
}
const styleOf = (cs, base) => { const out = []; for (const p of cs) { if (DROP.test(p)) continue; const v = cs.getPropertyValue(p); if (v !== base[p]) out.push([p, v]); } return out; };
const write = async (pairs) => { let s = ''; for (const [p, v] of pairs) s += p + ':' + (v.includes('url(') ? await urls(v) : v) + ';'; return s; };

const INHERIT = ['stroke', 'fill', 'stroke-width', 'color', 'font-weight', 'font-style', 'letter-spacing', 'text-align', 'text-anchor', 'text-indent', 'text-transform', 'white-space', 'line-height', 'word-break', 'font-variant-numeric', 'visibility'];
async function copy(el, ctx) {
  if (el.nodeType === 3) return document.createTextNode(el.data);
  if (el.nodeType !== 1 || SKIP.has(el.tagName) || el.dataset?.snap === 'off') return null;
  const cs = getComputedStyle(el); if (cs.display === 'none') return null;
  for (const f of cs.fontFamily.split(',')) ctx.fonts.add(f.trim().replace(/^["']|["']$/g, ''));
  let to, kids = true; const tag = el.localName;
  if (tag === 'canvas' || tag === 'video') {
    to = document.createElement('img'); kids = false; let src = '';
    try { if (tag === 'canvas') src = el.toDataURL(); else { const c = document.createElement('canvas'); c.width = el.videoWidth || 1; c.height = el.videoHeight || 1; c.getContext('2d').drawImage(el, 0, 0); src = c.toDataURL(); } } catch { /* 跨網域：留白 */ }
    to.setAttribute('src', src || 'data:,');
  } else if (tag === 'img') { to = el.cloneNode(false); for (const a of ['srcset', 'loading', 'sizes']) to.removeAttribute(a); to.setAttribute('src', (el.currentSrc || el.src) ? (await inline(el.currentSrc || el.src)) || 'data:,' : 'data:,'); kids = false; }
  else if (tag === 'input' || tag === 'textarea' || tag === 'select') { to = document.createElement('div'); to.textContent = tag === 'select' ? el.selectedOptions[0]?.textContent || '' : el.value || el.placeholder || ''; kids = false; }
  else to = el.cloneNode(false);
  for (const a of ['id', 'class', 'onclick', 'aria-describedby', 'name', 'contenteditable']) to.removeAttribute(a);
  for (const a of [...to.attributes]) if (a.name.startsWith('on')) to.removeAttribute(a.name);
  if (el.id && el.namespaceURI !== XHTML) to.setAttribute('id', el.id);   // SVG 的漸層要靠 id
  const pairs = styleOf(cs, defaults(tag === 'canvas' || tag === 'video' ? 'img' : tag, el.namespaceURI));
  // 會繼承的：值等於預設就不會寫出來，結果吃到上一層的（粗體裡的細字、有描邊的郵戳裡的字）。跟上一層不同就補寫
  if (el !== ctx.root && el.parentElement) { const up = getComputedStyle(el.parentElement), has = new Set(pairs.map((x) => x[0])); for (const k of INHERIT) { const v = cs.getPropertyValue(k); if (!has.has(k) && v !== up.getPropertyValue(k)) pairs.push([k, v]); } }
  if (cs.transform !== 'none' && !pairs.some((x) => x[0] === 'transform-origin')) pairs.push(['transform-origin', cs.transformOrigin]);   // 0 0 剛好等於空元素的預設值，不寫就會變回正中間
  if (tag === 'canvas' || tag === 'video') pairs.push(['width', cs.width], ['height', cs.height]);
  if (tag === 'input' || tag === 'select') pairs.push(['line-height', cs.height], ['white-space', 'nowrap']);
  to.setAttribute('style', await write(pairs));
  for (const side of ['::before', '::after']) {
    const ps = getComputedStyle(el, side); if (!ps.content || ps.content === 'none' || ps.content === 'normal' || ps.display === 'none' || el.namespaceURI !== XHTML) continue;
    const name = 'p' + ctx.rules.length; to.classList.add(name); ctx.rules.push('.' + name + side + '{' + (await write(styleOf(ps, defaults('span', XHTML)))).replace(/^/, 'content:' + ps.content + ';') + '}');
  }
  if (kids) for (const k of el.childNodes) { const c = await copy(k, ctx); if (c) to.append(c); }
  if (el.scrollTop || el.scrollLeft) { if (!(ctx.full && el === ctx.root)) { const inner = document.createElement('div'); inner.append(...to.childNodes); inner.style.cssText = 'transform:translate(' + -el.scrollLeft + 'px,' + -el.scrollTop + 'px)'; to.append(inner); } }
  return to;
}
/** 用到的內嵌字型（bridge.css 那幾套） */
async function fonts(used) {
  const out = [];
  for (const s of document.styleSheets) { let rules; try { rules = s.cssRules; } catch { continue; } for (const r of rules) if (r.type === 5 && used.has(r.style.getPropertyValue('font-family').replace(/["']/g, '').trim())) { const m = /url\((["']?)(.*?)\1\)/.exec(r.style.getPropertyValue('src')); if (m) { const d = await inline(new URL(m[2], s.href || document.baseURI).href); if (d) out.push(r.cssText.replace(/src:[^;}]+/, 'src:url("' + d + '")')); } } }
  return out;
}
const MAX = 16e6;   // iPhone 的畫布最多大約一千六百萬個點
/** 把節點畫成圖片。o：{ scale=2, full, bg:true|顏色, width, height, pad, type='image/png', quality, canvas:true 直接要畫布 } */
export async function snap(root, o = {}) {
  await document.fonts?.ready; const ctx = { rules: [], fonts: new Set(), full: !!o.full, root }, pad = o.pad || 0;
  const w = o.width || (o.full ? root.scrollWidth : root.offsetWidth || root.getBoundingClientRect().width), h = o.height || (o.full ? root.scrollHeight : root.offsetHeight || root.getBoundingClientRect().height);
  if (!w || !h) throw new Error('畫面還沒準備好，等一下再試。');
  const node = await copy(root, ctx); if (!node) throw new Error('沒有可以存的內容。');
  Object.assign(node.style, { margin: '0', position: 'relative', inset: 'auto', transform: 'none', width: w + 'px', height: h + 'px', maxWidth: 'none', maxHeight: 'none', flex: 'none' }); if (o.full) node.style.overflow = 'visible';
  let bg = typeof o.bg === 'string' ? o.bg : ''; if (o.bg === true) for (let n = root; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n), img = c.backgroundImage; if (img !== 'none') { bg = await urls(img); break; } if (!/rgba\(.*, 0\)|transparent/.test(c.backgroundColor)) { bg = c.backgroundColor; break; } }
  const W = Math.ceil(w + pad * 2), H = Math.ceil(h + pad * 2), wrap = document.createElement('div'); wrap.setAttribute('style', 'width:' + W + 'px;height:' + H + 'px;padding:' + pad + 'px;box-sizing:border-box;' + (bg ? 'background:' + bg.replace(/"/g, "'") + ';' : ''));
  const st = document.createElement('style'); st.textContent = [...(await fonts(ctx.fonts)), ...ctx.rules].join('\n'); wrap.append(st, node);
  const k = Math.min(o.scale || 2, Math.sqrt(MAX / (W * H))), xml = new XMLSerializer().serializeToString(wrap);
  const img = new Image(); img.decoding = 'sync'; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject x="0" y="0" width="100%" height="100%">' + xml + '</foreignObject></svg>');
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('這張圖做不出來，拿掉一兩張圖片再試。')); });
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const g = c.getContext('2d'), paint = () => { g.clearRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); };
  paint(); if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) for (const ms of [80, 240]) { await new Promise((r) => setTimeout(r, ms)); paint(); }   // Safari 第一次畫常常少了裡面的圖片
  if (o.canvas) return c;
  return new Promise((ok, no) => { try { c.toBlob((b) => (b ? ok(b) : no(new Error('這張圖太大了，做不出來。'))), o.type || 'image/png', o.quality); } catch { no(new Error('這個瀏覽器不讓網頁把畫面存成圖片，可以改用系統截圖。')); } });
}
