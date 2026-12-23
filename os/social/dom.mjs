// 社交功能共用的畫面工具：h() 建節點、paint() 只改有變的地方。
// 朋友寫的字一律當純文字放進節點，這裡沒有任何「把字串當 HTML」的入口，所以不會被塞進標籤或程式。
//
//   paint(box, () => h('button.so-btn', { onclick: save }, '儲存'), list.map(x => h('li', { key: x.id }, x.name)))
//
// 重畫時沿用舊節點（同 key，或同一種標籤與第一個類別），所以捲動位置、輸入到一半的字、正在播放的影片都還在。
const SVG = 'http://www.w3.org/2000/svg';
const node = (x) => !!x && typeof x === 'object' && typeof x.nodeType === 'number';
const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && !node(x);
const PROP = new Set(['value', 'checked', 'disabled', 'selected', 'indeterminate', 'muted', 'srcObject', 'scrollTop', 'inert', 'open']);
const ONCE = new Set(['value', 'checked', 'scrollTop', 'open', 'srcObject']);   // 使用者會自己改的：給的值有變才寫進去，不會蓋掉正在打的字
const rec = (el) => (el.__p ||= { at: {}, prop: {}, on: {}, cls: '', sty: null, key: null });

function fire(e) { const fn = this.__p?.on[e.type]; return fn ? fn.call(this, e) : undefined; }
function listen(el, on) {
  const p = rec(el), had = (el.__types ||= new Set());
  p.on = on;
  for (const type in on) if (!had.has(type)) { had.add(type); el.addEventListener(type, fire, type === 'touchmove' || type === 'wheel' ? { passive: false } : undefined); }
}
const classes = (c) => (Array.isArray(c) ? c.flat(9).filter(Boolean).join(' ') : c && typeof c === 'object' ? Object.keys(c).filter((k) => c[k]).join(' ') : c || '');
function setClass(el, next) {
  const p = rec(el), a = new Set(p.cls.split(/\s+/).filter(Boolean)), b = new Set(next.split(/\s+/).filter(Boolean));
  for (const c of a) if (!b.has(c)) el.classList.remove(c);
  for (const c of b) if (!a.has(c)) el.classList.add(c);
  p.cls = [...b].join(' ');
}
function setStyle(el, next) {
  const p = rec(el), a = p.sty || {}, b = next || {};
  for (const k in a) if (!(k in b)) el.style.removeProperty(k);
  for (const k in b) if (a[k] !== b[k]) el.style.setProperty(k, String(b[k]));
  p.sty = b;
}
const dash = (k) => (k.startsWith('--') ? k : k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()));
function setAttr(el, k, v) { if (v == null || v === false) el.removeAttribute(k); else el.setAttribute(k, v === true ? '' : String(v)); }

function apply(el, props) {
  const p = rec(el), on = {};
  for (const k in props) {
    const v = props[k];
    if (v === undefined) continue;
    if (k === 'class') p.want = (p.want || '') + ' ' + classes(v);
    else if (k === 'style') { if (typeof v === 'string') throw new TypeError('style 請給物件'); const o = {}; for (const s in v) if (v[s] != null && v[s] !== false) o[dash(s)] = v[s]; setStyle(el, o); }
    else if (k === 'key') p.key = v;
    else if (k === 'keep') p.keep = !!v;
    else if (k === 'ref') p.ref = v;
    else if (k === 'gone') { p.gone = v; watching = true; }
    else if (k.startsWith('on') && (typeof v === 'function' || v == null)) { if (v) on[k.slice(2).toLowerCase()] = v; }
    else if (k === 'data') for (const d in v) { const name = 'data-' + dash(d), val = v[d] == null || v[d] === false ? null : String(v[d]); if (val != null) { p.at[name] = val; el.setAttribute(name, val); } }
    else if (PROP.has(k)) p.prop[k] = v;
    else { const val = k.startsWith('aria-') && typeof v === 'boolean' ? String(v) : v; if (val == null || val === false) continue; p.at[k] = val === true ? '' : String(val); setAttr(el, k, val); }
  }
  listen(el, on);
}
function build(el, m, props, kids) {
  const p = rec(el);
  if (!plain(props)) { kids.unshift(props); props = null; }
  p.want = (m || '').replace(/#[\w-]+/g, '').replace(/\./g, ' ');
  const id = /#([\w-]+)/.exec(m || ''); if (id) { el.id = id[1]; p.at.id = id[1]; }
  if (props) { const { text, ...rest } = props; if (text != null) kids.push(text); apply(el, rest); }
  setClass(el, p.want.trim()); delete p.want;
  for (const n of flat(kids)) el.append(n);
  for (const k in p.prop) el[k] = p.prop[k];   // 放在孩子後面：select 的 value 要等選項都在
  p.ref?.(el);
  return el;
}
/** h('button.so-btn#id', {屬性}, ...孩子)。孩子可以是節點、字、陣列；null/false/true 會略過。 */
export function h(sel, props, ...kids) {
  const [, tag, rest] = /^([a-zA-Z][\w-]*)?(.*)$/.exec(sel), el = document.createElement(tag || 'div');
  if (tag === 'button') { el.type = 'button'; }
  if (tag === 'img') { el.decoding = 'async'; el.alt = ''; el.draggable = false; }
  return build(el, rest, props, kids);
}
/** svg('circle', {cx:12,…})：同一套寫法，畫圖用。 */
export function svg(sel, props, ...kids) {
  const [, tag, rest] = /^([a-zA-Z][\w-]*)?(.*)$/.exec(sel);
  return build(document.createElementNS(SVG, tag || 'svg'), rest, props, kids);
}
function flat(kids, out = []) {
  for (const k of kids) {
    if (k == null || k === false || k === true || k === '') continue;
    if (Array.isArray(k)) flat(k, out);
    else if (node(k)) {
      if (k.nodeType === 11) { flat([...k.childNodes], out); continue; }
      if (k.nodeType === 3) k.__t ??= k.nodeValue; else if (!k.__p) rec(k).raw = true;   // 別處做好的節點：整顆放進來，不拆開比對
      out.push(k);
    }
    else if (typeof k === 'function') flat([k()], out);
    else { const t = document.createTextNode(String(k)); t.__t = t.nodeValue; out.push(t); }
  }
  return out;
}

let watching = false;
function drop(n) {
  if (watching && n.nodeType === 1) { n.__p?.gone?.(n); for (const x of n.querySelectorAll('*')) x.__p?.gone?.(x); }
  n.remove();
}
const mine = (n) => n.__p !== undefined || n.__t !== undefined;
const kind = (n) => (n.nodeType === 3 ? '#' : n.nodeName + '.' + (n.__p?.cls.split(' ')[0] || ''));

function morph(a, b) {
  if (a === b) return a;
  if (a.nodeType === 3) { if (a.__t !== b.__t) { a.nodeValue = b.nodeValue; a.__t = b.__t; } return a; }   // 跟「我們上次寫的字」比：簡體轉換改過的字不會每次又被寫回來
  const p = a.__p, q = b.__p;
  for (const k in p.at) if (!(k in q.at)) a.removeAttribute(k);
  for (const k in q.at) if (p.at[k] !== q.at[k]) a.setAttribute(k, q.at[k]);
  p.at = q.at;
  setClass(a, q.cls); setStyle(a, q.sty);
  listen(a, q.on); p.key = q.key; p.gone = q.gone; p.ref = q.ref;
  if (!(p.keep && q.keep)) place(a, [...b.childNodes]);
  p.keep = q.keep;
  for (const k in p.prop) if (!(k in q.prop) && typeof p.prop[k] === 'boolean') a[k] = false;
  for (const k in q.prop) { const v = q.prop[k]; if ((!ONCE.has(k) || p.prop[k] !== v) && a[k] !== v) a[k] = v; }
  p.prop = q.prop;
  p.ref?.(a);
  return a;
}
function place(box, next) {
  const olds = [...box.childNodes].filter(mine), keyed = new Map(), pool = [];
  for (const o of olds) { const k = o.__p?.key; if (o.__p?.raw) continue; if (k != null && !keyed.has(k)) keyed.set(k, o); else if (k == null) pool.push(o); }
  const used = new Set(next.filter((n) => n.parentNode === box)), pairs = [];
  let at = 0;
  for (const n of next) {
    let m = null; const k = n.__p?.key;
    if (n.parentNode === box) m = n;
    else if (n.__p?.raw) m = null;
    else if (k != null) { const o = keyed.get(k); if (o && !used.has(o) && o.nodeName === n.nodeName) m = o; }
    else for (let i = at; i < pool.length; i++) if (!used.has(pool[i]) && kind(pool[i]) === kind(n)) { m = pool[i]; at = i + 1; break; }
    if (m) used.add(m);
    pairs.push([m, n]);
  }
  for (const o of olds) if (!used.has(o)) drop(o);
  let cur = box.firstChild; const step = () => { while (cur && !mine(cur)) cur = cur.nextSibling; };
  step();
  for (const [m, n] of pairs) {
    const el = m ? morph(m, n) : n;
    if (el === cur) { cur = cur.nextSibling; step(); } else box.insertBefore(el, cur);
  }
}
/** 把 box 的內容換成這些節點，但沿用能沿用的舊節點。第三方自己加進來的節點（例如選取膠囊）不會被動到。 */
export function paint(box, ...kids) {
  const act = document.activeElement, inside = act && act !== box && box.contains(act);
  let from = null, to = null; if (inside) try { from = act.selectionStart; to = act.selectionEnd; } catch { /* 不是文字欄位 */ }
  place(box, flat(kids));
  if (inside && document.activeElement !== act && act.isConnected) { act.focus({ preventScroll: true }); try { if (from != null) act.setSelectionRange(from, to); } catch { /* 不是文字欄位 */ } }
  return box;
}
/** 回傳 redraw()：很多地方同時叫它，下一個畫格只畫一次。redraw.now() 立刻畫。 */
export function live(box, draw) {
  let raf = 0, late = 0, dead = false;
  const run = () => { cancelAnimationFrame(raf); clearTimeout(late); raf = late = 0; if (!dead) paint(box, draw()); };
  const redraw = () => { if (!late && !dead) { raf = requestAnimationFrame(run); late = setTimeout(run, 120); } };
  redraw.now = run; redraw.stop = () => { dead = true; cancelAnimationFrame(raf); clearTimeout(late); };
  run();
  return redraw;
}
export const isNode = node;

// ---------- 用到才載入的樣式 ----------
const sheets = new Map();
/** await css(import.meta.url, './profile.css')：同一份只載一次，載不到也不擋畫面 */
export const css = (base, file) => {
  const href = new URL(file, base).href;
  if (!sheets.has(href)) sheets.set(href, [...document.styleSheets].some((s) => s.href === href) ? Promise.resolve() : new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = () => ok(); document.head.append(l); }));
  return sheets.get(href);
};
