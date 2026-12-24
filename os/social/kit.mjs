// 社交功能共用的元件與一整頁的舞台（樣式在 kit.css）。
//
//   import { Stage, h, row, list, btn } from './social/kit.mjs';
//   const stage = new Stage(document.getElementById('root'), { exit: () => WOS.back() });
//   stage.push((v) => {
//     v.title('新的朋友');
//     v.draw(() => list(people.map((p) => row({ key: p.id, person: p, title: nameOf(p), onclick: () => open(p) }))));
//   });
//
// 舞台負責：往前一頁／返回、面板、確認、輸入、選單、一句話提示、看圖。返回鍵與手勢都走 stage.back()。
import { ICONS } from './icons.mjs';
import { h, svg, paint, live, isNode, css, clone } from './dom.mjs';
export { h, svg, paint, live, isNode, css, clone };
export * as time from './time.mjs';

const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x) && !isNode(x);
const str = (x) => { try { return x == null || (typeof x === 'object' && !Array.isArray(x)) ? '' : String(x); } catch { return ''; } };   // 名字該是字：存成物件的當作沒有，不要讓整頁畫不出來

// ---------- 圖示、名字、頭像 ----------
/** icon('user-plus')；第二個參數可以是邊長（數字）、類別（字串）或屬性 */
export function icon(name, o) {
  const p = typeof o === 'number' ? { style: { '--i': o + 'px' } } : typeof o === 'string' ? { class: o } : o || {};
  if (!ICONS[name]) console.warn('[social] 沒有這個圖示：' + name);
  return svg('svg.so-i', { viewBox: '0 0 24 24', 'aria-hidden': 'true', 'data-so': '', ...p }, svg('path', { d: ICONS[name] || ICONS['circle-help'] }));
}
/** 人名、虹信號、代碼：不做簡繁轉換，也不讓右到左的字把整行弄亂 */
export const name = (text, props) => h('bdi', { 'data-no-hans': '', ...props }, str(text));
/** 顯示的名字：我給的備註 → 兩個人說好的暱稱 → 對方自己的暱稱 */
export const nameOf = (p) => (p && (p.remark || p.nick || p.nickname || p.name)) || '旅人';
const TONES = 8;
/** 同一個人永遠同一個色 */
export const tone = (seed) => { let n = 0; for (const c of str(seed)) n = (n * 31 + c.codePointAt(0)) >>> 0; return 't' + (n % TONES); };
const IMG = /^(data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+|blob:.+|(\.\.\/)*avatars\/[\w./%-]+)$/;
export const okImg = (u) => typeof u === 'string' && IMG.test(u);
/** avatar(人, 44, { dot:'online|busy|away', group:true })；人＝{id, nick, avatar}。沒有照片就用名字第一個字。
    頭像框由裝扮功能掛上來：avatar.wear = (人, 大小, 名片選的框) => 節點 或 null；plain＝不要框；frame＝他沒戴裝扮的框時用名片選的這個 */
export function avatar(p, size = 44, o = {}) {
  const who = p || {}, label = nameOf(who), first = [...label].find((c) => /[^\p{Cc}\p{Cf}\p{M}\p{Z}]/u.test(c)) || '？';   // 第一個看得見的字
  return h('span.so-av', { class: [tone(who.id || label), (o.group || who.group) && 'sq', o.class], style: { '--d': size + 'px' }, 'aria-hidden': 'true', 'data-no-hans': '' },
    okImg(who.avatar) ? h('img', { src: who.avatar, key: who.avatar.length + who.avatar.slice(-24) }) : o.group || who.group ? icon('users', Math.round(size * .46)) : who.gone ? icon('user', Math.round(size * .5)) : first.toUpperCase(), !o.plain && who.id && avatar.wear?.(who, size, o.frame), o.dot && h('i.st', { class: o.dot === 'busy' ? 'busy' : o.dot === 'away' ? 'away' : '' }));
}
export const avatars = (people, size = 28, max = 5) => h('span.so-avs', { style: { '--d': size + 'px' } }, people.slice(0, max).map((p) => avatar(p, size)), people.length > max && h('span.so-av.t7', { style: { '--d': size + 'px' } }, '+' + (people.length - max)));

// ---------- 按鈕 ----------
/** btn('送出', fn, { kind:'main|ghost|soft|bad|text', icon:'send', small, block, disabled })。一個畫面最多一顆 main */
export const btn = (label, onclick, o = {}) => h('button.so-btn', { key: o.key, class: [o.kind && o.kind !== 'ghost' && o.kind, o.small && 'sm', o.block && 'block', o.class], onclick, disabled: !!o.disabled, 'aria-label': o.label }, o.icon && icon(o.icon), label != null && h('span.so-clip', label));
export const iconBtn = (glyph, label, onclick, o = {}) => h('button.so-ib', { key: o.key || glyph, class: [o.on && 'on', o.class], onclick, 'aria-label': label, title: label, disabled: !!o.disabled }, icon(glyph, o.fill ? 'fill' : undefined), o.badge ? h('i.so-badge', { style: { position: 'absolute', right: '2px', top: '2px', fontStyle: 'normal' } }, o.badge > 99 ? '99+' : o.badge) : null);
export const textBtn = (label, onclick, o = {}) => h('button.so-tb', { onclick, disabled: !!o.disabled, key: o.key }, label);

// ---------- 清單 ----------
/** 一列。左邊：icon（圖示名）＋tone、person（頭像）或 lead（自己的節點）。右邊：value、badge、end（節點）、chevron。
    有 onclick 就是按鈕；checked 給 true/false 變成可以勾的一列。 */
export function row(o) {
  const lead = o.lead ?? (o.person ? avatar(o.person, o.size || 44, { dot: o.dot, group: o.group }) : o.icon ? h('span.so-tile', { class: o.tone }, icon(o.icon)) : null);
  const tag = o.onclick && !o.tag2 ? 'button' : 'div', chev = o.chevron ?? (!!o.onclick && o.checked == null && !o.end && !o.bad);
  return h(tag + '.so-row', { key: o.key, class: [!lead && 'bare', o.person && 'person', o.bad && 'bad', o.wrap && 'wrap', o.class], onclick: o.onclick, disabled: tag === 'button' ? !!o.disabled : undefined, oncontextmenu: o.menu && ((e) => { e.preventDefault(); o.menu(e.currentTarget); }), role: o.checked != null ? 'checkbox' : undefined, 'aria-checked': o.checked ?? undefined, 'aria-label': o.label },
    lead,
    h('span.so-row-x', h('b', h('span.so-clip', o.title), o.tag && h('span.so-tag', { class: o.tagTone || '' }, o.tag)), o.sub != null && o.sub !== '' && h('small', o.sub)),
    o.value != null && o.value !== '' && h('span.so-row-v', o.value), o.badge ? h('span.so-badge', o.badge > 99 ? '99+' : String(o.badge)) : null, o.end,
    o.checked != null && h('span.so-check', { class: o.square && 'sq' }, icon('check')), chev && icon('chevron-right', 'chev'));
}
export const list = (...rows) => h('div.so-list', { role: 'group' }, rows);
/** 一組：小標題＋內容＋一句說明。more: { label, onclick } 放在標題右邊 */
export const section = (title, o, ...kids) => {
  if (!plain(o)) { kids.unshift(o); o = {}; }
  return h('section.so-sec', { key: o.key, class: [o.tight && 'tight', o.class] }, title && h('header.so-h', h('h2', title), o.more && h('button', { onclick: o.more.onclick }, o.more.label)), kids, o.note && h('p.so-note', o.note));
};
export const card = (...kids) => h('div.so-card', ...kids);
export const tag = (text, o = {}) => h('span.so-tag', { class: [o.tone, o.quiet && 'quiet'], key: o.key }, o.icon && icon(o.icon), text);
export const badge = (n) => (n ? h('span.so-badge', n > 99 ? '99+' : String(n)) : null);
export const hair = () => h('hr.so-hair');
export const progress = (v, max = 1, o = {}) => h('span.so-prog', { class: o.tone, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round((max ? v / max : 0) * 100), 'aria-label': o.label || '進度' }, h('i', { style: { width: Math.max(0, Math.min(100, (max ? v / max : 0) * 100)) + '%' } }));

// ---------- 欄位 ----------
/** 欄位外框：標題、右上角字數、說明、錯誤 */
export function field(label, control, o = {}) {
  // 記進元件自己的紀錄：重畫時沿用舊的輸入框，編號才會跟標題一起換，點標題、讀屏都還對得到
  const put = (k, v) => { control.setAttribute?.(k, v); if (control.__p) control.__p.at[k] = v; };
  const id = control.id || 'so-f' + (++field.n), hint = o.error || o.hint; if (!control.id) put('id', id); if (hint) put('aria-describedby', id + '-h');
  return h('div.so-fld', { key: o.key }, label && h('label', { for: id }, h('span', label), o.count != null && h('i', { data: { count: '' } }, o.count)), control, hint && h('p', { class: o.error ? 'err' : 'hint', id: id + '-h', role: o.error ? 'alert' : undefined }, hint));
}
field.n = 0;
/** 單行輸入。oninput 收到 (字, 事件)；onenter 按下送出鍵 */
export const input = (o = {}) => h('input.so-in1', { id: o.id, key: o.key, type: o.type || 'text', value: str(o.value), placeholder: o.placeholder, maxlength: o.max, inputmode: o.mode, min: o.min, step: o.step, autocomplete: o.auto || 'off', autocapitalize: o.caps || 'off', spellcheck: 'false', enterkeyhint: o.enter || (o.onenter ? 'done' : undefined), 'aria-label': o.label, 'data-no-hans': o.raw ? '' : undefined, disabled: !!o.disabled,
  oninput: (e) => o.oninput?.(e.currentTarget.value, e), onchange: (e) => o.onchange?.(e.currentTarget.value, e), onblur: o.onblur, onfocus: o.onfocus, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing && o.onenter) { e.preventDefault(); o.onenter(e.currentTarget.value, e); } } });
const grow = (el) => { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 1, el.__max || 260) + 'px'; };
/** 多行輸入：會跟著內容長高 */
export const area = (o = {}) => h('textarea.so-area', { id: o.id, key: o.key, value: str(o.value), placeholder: o.placeholder, maxlength: o.max, rows: o.rows || 3, 'aria-label': o.label, disabled: !!o.disabled, ref: (el) => { el.__max = o.tall || 260; requestAnimationFrame(() => el.isConnected && grow(el)); },
  oninput: (e) => { grow(e.currentTarget); o.oninput?.(e.currentTarget.value, e); }, onblur: o.onblur, onfocus: o.onfocus });
export const select = (options, value, onchange, o = {}) => h('select.so-sel', { id: o.id, key: o.key, value: str(value), 'aria-label': o.label, onchange: (e) => onchange(e.currentTarget.value) }, options.map(([v, label]) => h('option', { value: v }, label)));
export const finder = (o) => h('div.so-find', { key: o.key || 'find' }, icon('search'), h('input', { type: 'search', value: str(o.value), placeholder: o.placeholder || '搜尋', 'aria-label': o.label || o.placeholder || '搜尋', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: (e) => o.oninput?.(e.currentTarget.value), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.currentTarget.blur(); o.onenter?.(e.currentTarget.value); } } }),
  o.value && h('button.so-ib', { 'aria-label': '清除', onclick: (e) => { const i = e.currentTarget.parentNode.querySelector('input'); i.value = ''; o.oninput?.(''); i.focus(); } }, icon('circle-x', 18)));
/** 開關。onchange(新值) 可以回傳 promise；失敗會自動撥回去 */
export const toggle = (on, onchange, label, off) => h('button.so-sw', { role: 'switch', 'aria-checked': !!on, 'aria-label': label, disabled: !!off, onclick: (e) => flip(e.currentTarget, onchange) });
async function flip(el, fn) {
  const next = el.getAttribute('aria-checked') !== 'true'; el.setAttribute('aria-checked', String(next)); if (el.__p) el.__p.at['aria-checked'] = String(next);
  try { await fn(next); } catch (e) { el.setAttribute('aria-checked', String(!next)); if (el.__p) el.__p.at['aria-checked'] = String(!next); stageOf(el)?.fail(e); }
}
/** 一整列的開關。disabled：不能改（例如受保護的帳號） */
export const switchRow = (o) => row({ ...o, onclick: undefined, wrap: o.wrap ?? true, end: toggle(o.on, o.onchange, o.label || str(o.title), o.disabled) });
/** 分段控制：options = [[值, 字], …] */
export const segmented = (options, value, onchange, o = {}) => h('div.so-seg', { role: 'tablist', key: o.key, 'data-wk-capsule': o.name || undefined, 'aria-label': o.label }, options.map(([v, label]) => h('button', { key: str(v), role: 'tab', 'aria-selected': v === value, onclick: () => v !== value && onchange(v) }, h('span', label))));
/** 一排標籤。multi 時 value 是陣列；line＝一行橫著捲 */
export const chips = (options, value, onchange, o = {}) => {
  const has = (v) => (o.multi ? (value || []).includes(v) : v === value);
  return h('div.so-chips', { class: [o.line && 'line'], role: o.multi ? 'group' : 'radiogroup', key: o.key, 'aria-label': o.label }, options.map(([v, label, glyph]) => h('button.so-chip', { key: str(v), role: o.multi ? undefined : 'radio', 'aria-pressed': o.multi ? has(v) : undefined, 'aria-checked': o.multi ? undefined : has(v), onclick: () => { if (o.multi) onchange(has(v) ? value.filter((x) => x !== v) : [...(value || []), v].slice(0, o.max || 99)); else if (!has(v) || o.off) onchange(has(v) ? null : v); } }, glyph && icon(glyph), h('span.so-clip', label))), o.tail);
};
export const stepper = (value, onchange, o = {}) => { const lo = o.min ?? 0, hi = o.max ?? 99, st = o.step || 1; return h('div.so-step', { key: o.key, role: 'group', 'aria-label': o.label }, h('button', { 'aria-label': '減少', disabled: value <= lo, onclick: () => onchange(Math.max(lo, value - st)) }, icon('minus')), h('output', String(value)), h('button', { 'aria-label': '增加', disabled: value >= hi, onclick: () => onchange(Math.min(hi, value + st)) }, icon('plus'))); };
const run = (v, o) => { const a = o.min ?? 0, b = o.max ?? 100; return Math.round(((+v - a) / (b - a || 1)) * 1000) / 10 + '%'; };   // 滑到哪裡，畫已經走過的那一段
export const range = (value, onchange, o = {}) => h('input.so-range', { type: 'range', key: o.key, min: o.min ?? 0, max: o.max ?? 100, step: o.step || 1, value: str(value), style: { '--v': run(value, o) }, 'aria-label': o.label, 'data-no-press': '', oninput: (e) => { e.currentTarget.style.setProperty('--v', run(e.currentTarget.value, o)); onchange(+e.currentTarget.value, false); }, onchange: (e) => onchange(+e.currentTarget.value, true) });

// ---------- 空的、讀取中、出錯 ----------
/** 空的時候：一句標題、一句話、最多一個動作 */
export const empty = (o) => h('div.so-empty', { key: o.key || 'empty', class: o.small && 'small' }, o.icon && icon(o.icon), o.title && h('h2', o.title), o.text && h('p', o.text), o.action && btn(o.action.label, o.action.onclick, { kind: o.action.kind || 'main', icon: o.action.icon }));
export const waiting = (text = '打開中…') => h('p.so-wait', { role: 'status', key: 'wait' }, text);
/** 連不上：伺服器回 NET；或這一頁第一次打開就斷線，瀏覽器抓不到程式檔（各家瀏覽器的說法不同） */
const lost = (e) => e?.code === 'NET' || /^(offline|Load failed|Failed to fetch|Importing a module script failed|error loading dynamically imported)/i.test(e?.message || '');
export const broken = (e, retry) => e?.code === 'LINK_HELD' ? empty({ key: 'broken', icon: 'ban', title: '好友功能已停用', text: explain(e).replace(/^好友功能已停用，?/, ''), action: { label: '查看處理結果', onclick: () => window.WOS?.go?.('Social.html#safety') } }) : empty({ key: 'broken', icon: lost(e) ? 'cloud-off' : e?.code === 'MISSING' ? 'hourglass' : 'circle-alert', title: lost(e) ? '連不上伺服器' : e?.code === 'MISSING' ? '這個功能還沒開通' : '沒有打開', text: lost(e) ? '請檢查網路' : explain(e), action: retry && e?.code !== 'MISSING' ? { label: '再試一次', onclick: retry, kind: 'ghost' } : null });
/** 任何錯誤 → 一句看得懂、知道怎麼辦的話 */
export function explain(e) {
  if (!e) return '沒有成功，等一下再試。';
  if (e.code === 'MISSING') return '伺服器還沒有這個功能，等更新之後就能用。';
  if (lost(e)) return '現在連不上伺服器。檢查網路，再試一次。';
  if (e.code === 'AUTH' || e.code === 'LINK_AUTH') return '登入過期了，請重新登入 WARMTH 帳號。';
  if (e.name === 'NotAllowedError') return '沒有權限。到系統設定允許之後再試一次。';
  const m = str(e.message || e).replace(/^LINK_[A-Z_]+:\s*/, '');
  return /[\u4e00-\u9fff]/.test(m) ? m : '沒有成功，等一下再試。';
}

// ---------- QR 碼、圖片 ----------
/** 白底深色的 QR；要先載入 vendor/qrcode-generator/qrcode.js（window.qrcode） */
export function qr(text, o = {}) {
  const q = window.qrcode(0, o.level || 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w - 1; }
  return h('span.so-qr', { role: 'img', 'aria-label': o.label || 'QR 碼', key: 'qr' + text }, svg('svg', { viewBox: `0 0 ${n} ${n}`, 'data-so': '', 'shape-rendering': 'crispEdges' }, svg('path', { d, fill: o.color || '#1F2A38' })));
}
/** 圖片框：src 可以是網址或回傳網址的 promise；看得到才讀 */
export function pic(src, o = {}) {
  const el = h(o.onclick ? 'button.so-pic' : 'span.so-pic', { key: o.key, class: o.class, style: o.ratio ? { aspectRatio: String(o.ratio) } : null, onclick: o.onclick, 'aria-label': o.alt || (o.onclick ? '看圖片' : undefined), keep: o.key != null });
  const img = h('img', { alt: o.alt || '', onload: (e) => e.currentTarget.classList.add('ok') }), put = () => Promise.resolve(typeof src === 'function' ? src() : src).then((u) => { if (u) img.src = u; }, () => { el.replaceChildren(h('span', { style: { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--ink3)' } }, icon('image'))); });
  el.append(img);
  if (typeof src === 'function' && 'IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); put(); } }, { rootMargin: '300px' }); io.observe(el); } else put();
  return el;
}

// ---------- 舞台 ----------
const stages = new WeakMap();
export const stageOf = (el) => { for (let n = el; n; n = n.parentNode) if (stages.has(n)) return stages.get(n); return null; };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const leave = (el, ms = 240) => { el.classList.add('out'); el.inert = true; const end = () => el.remove(); if (still()) end(); else { el.addEventListener('animationend', (e) => e.target === el && end()); setTimeout(end, ms); } };
const focusable = 'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],[tabindex="0"]';

/** 這一頁畫不出來時先問 v.mend(fn, e)：小程式會找出是哪一筆怪資料並收起來（os/mini/store.mjs 的 heal）。修不好就照原樣丟出去 */
const mended = (v, fn) => { try { return fn(); } catch (e) { const out = v?.mend?.(fn, e); if (out === undefined) throw e; return out; } };
class View {
  constructor(stage, make, params) {
    this.stage = stage; this.params = params || {}; this.offs = []; this.shows = []; this.hides = [];
    this.t = h('h1'); this.s = h('small', { hidden: true }); this.r = h('div.so-bar-r');
    this.backBtn = h('button.so-ib', { 'aria-label': '返回', onclick: () => stage.back() }, icon('chevron-left', 24));
    this.head = h('header.so-bar', this.backBtn, h('div.so-bar-t', this.t, this.s), this.r);
    this.inner = h('div.so-in'); this.body = h('div.so-body', this.inner);
    this.el = h('section.so-view', { tabindex: '-1' }, this.head, this.body);
    this.done = new Promise((r) => { this.settle = r; });
    // make() 裡呼叫 draw() 只是先登記，等 make 跑完才第一次畫：寫在 draw 後面的 const 也用得到
    this.redraw = Object.assign(() => {}, { now() {}, stop() {} }); this.making = true;
    make(this, this.params); this.making = false; if (this.first) this.draw(this.first);
  }
  /** v.title('通訊錄', { sub:'12 位', big:true })：big＝大標題，往上捲之後縮進頂列 */
  title(text, o = {}) {
    paint(this.t, text); this.el.setAttribute('aria-label', str(typeof text === 'string' ? text : this.t.textContent));
    paint(this.s, o.big ? null : o.sub); this.s.hidden = !!o.big || !o.sub;
    if (o.big) {
      this.big ||= h('div.so-big'); paint(this.big, h('h1', text), o.sub && h('small', o.sub));
      if (!this.big.isConnected) { this.body.prepend(this.big); this.el.classList.add('big'); this.body.addEventListener('scroll', () => this.el.classList.toggle('stuck', this.body.scrollTop > 40), { passive: true }); }
    }
    return this;
  }
  /** 右上角：最多兩個圖示，或一個文字按鈕 */
  right(...nodes) { paint(this.r, ...nodes); return this; }
  /** 給一個回傳內容的函式；資料變了叫 v.redraw() */
  draw(fn) { if (this.making) { this.first = fn; return this; } this.redraw.stop(); this.redraw = live(this.inner, () => mended(this, fn)); return this; }
  /** 固定在底下的按鈕列（不給就拿掉） */
  foot(...nodes) { const list = nodes.flat().filter(Boolean); if (!list.length) { this.f?.remove(); this.f = null; return this; } if (!this.f) this.el.append(this.f = h('footer.so-foot')); paint(this.f, list); return this; }
  /** 關掉這一頁時要停的東西（監聽、計時器…） */
  on(off) { if (off) this.offs.push(typeof off === 'function' ? off : () => off.stop?.()); return this; }
  onShow(fn) { this.shows.push(fn); return this; }
  onHide(fn) { this.hides.push(fn); return this; }
  /** 返回前問一下（例如還沒存）：回傳 false 就留在這頁 */
  guard(fn) { this.ask = fn; return this; }
  close(result) { this.stage.pop(this, result); }
  get alive() { return !this.dead; }
}

export class Stage {
  /** exit()：第一頁按返回時要做的事。embedded：疊在別的畫面上（不搶 WOS.handleBack） */
  constructor(root, { exit, embedded = false } = {}) {
    this.root = root; this.embedded = embedded; root.classList.add('so'); stages.set(root, this);
    this.exit = exit || (() => false); this.views = []; this.layers = [];
    this.toastEl = h('div.so-toast', { role: 'status', 'aria-live': 'polite' }); root.append(this.toastEl);
    if (!embedded && window.WOS) { const W = window.WOS, prev = W.handleBack, pull = W.nestDrag; W.handleBack = () => (prev && prev.call(W)) || this.back(true); W.nestDrag = () => (pull && pull.call(W)) || this.drag(); }
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && this.layers.length) { e.stopPropagation(); this.back(); } });
  }
  get top() { return this.views[this.views.length - 1] || null; }
  /** 開一頁。回傳那一頁；await v.done 拿到 close(result) 的結果 */
  push(make, params, { replace = false, instant = false } = {}) {
    const under = this.top, v = new View(this, make, params);
    if (under) under.hides.forEach((f) => f());
    this.views.push(v); this.root.insertBefore(v.el, this.toastEl);
    if (replace && under) { this.views.splice(this.views.indexOf(under), 1); this.#kill(under); under.el.remove(); }
    else if (under) { v.el.classList.add('in'); under.el.inert = true; const hide = () => { if (this.top !== under && this.views.includes(under)) under.el.style.visibility = 'hidden'; }; if (instant || still()) { v.el.classList.remove('in'); hide(); } else setTimeout(() => { v.el.classList.remove('in'); hide(); }, 320); }
    if (!('ontouchstart' in window) || under) v.el.focus({ preventScroll: true });
    this.changed?.(v);
    return v;
  }
  #kill(v) { v.dead = true; v.redraw?.stop?.(); v.offs.splice(0).forEach((f) => { try { f(); } catch (e) { console.warn('[social]', e); } }); v.settle(v.result); }
  pop(v = this.top, result) {
    const i = this.views.indexOf(v); if (i < 0) return false;
    v.result = result;
    if (this.views.length === 1) { this.#kill(v); this.views.length = 0; this.exit(result); return true; }
    this.views.splice(i, 1); this.#kill(v);
    const under = this.top; under.el.style.visibility = ''; under.el.inert = false;
    if (i === this.views.length) { leave(v.el, 220); under.shows.forEach((f) => f(result)); under.redraw?.(); this.changed?.(under); } else v.el.remove();
    return true;
  }
  /** 一次只退一層：看圖 → 選單 → 面板 → 上一頁 → 離開。fromShell＝外殼的返回鍵：最外層時交還給外殼 */
  back(fromShell = false) {
    const l = this.layers[this.layers.length - 1];
    if (l) { l.close(); return true; }
    const v = this.top;
    if (v?.ask) { Promise.resolve(v.ask()).then((ok) => { if (ok !== false) { v.ask = null; this.back(); } }); return true; }
    if (this.views.length > 1) { this.pop(); return true; }
    if (fromShell) return false;
    this.exit(); return true;
  }
  /** 外殼從左緣往右拖：拉的是最上面那一頁。有面板、有還沒存的內容，拉過頭就等於按一次返回；退到底了，疊在別的畫面上的拉整層，其他回 null 交給外殼拉視窗 */
  drag() {
    const over = (p, q) => p > .33 || q > .0009, v = this.top; if (this.pulled) return { move() {}, end() {} };
    if (this.layers.length || v?.ask) return { move() {}, end: (p, q) => { if (over(p, q)) this.back(true); } };
    const whole = this.views.length < 2; if (!v || (whole && !this.embedded)) return null;
    const el = whole ? this.root : v.el, under = whole ? null : this.views.at(-2).el; if (under) under.style.visibility = ''; el.classList.add('so-pull');
    return { move: (p) => { el.style.transform = `translate3d(${(Math.max(0, Math.min(1, p)) * 100).toFixed(2)}%,0,0)`; }, end: (p, q) => {
      const go = over(p, q); this.pulled = true; el.classList.add('let'); el.style.transform = go ? 'translate3d(100%,0,0)' : 'translate3d(0,0,0)';
      setTimeout(() => { this.pulled = false; if (go && this.top === v) { el.style.visibility = 'hidden'; this.back(); return; } el.classList.remove('so-pull', 'let', 'in'); if (whole) el.classList.add('stay'); el.style.transform = ''; if (under && this.top === v) under.style.visibility = 'hidden'; }, still() ? 0 : 210);
    } };
  }
  reset(n = 1) { while (this.layers.length) this.layers[this.layers.length - 1].close(); while (this.views.length > n) { const v = this.views.pop(); this.#kill(v); v.el.remove(); } const v = this.top; if (v) { v.el.style.visibility = ''; v.el.inert = false; } }
  /** 收起來又從同一個入口點進來（外殼的 wos:again）：回到網址說的那一頁（第 n 層），才不會點了甲、出來的是上次走到的乙。
      要收掉的那幾頁有打了字還沒存的就先留著；搜尋的字不算，不然點了這個人，出來的是上次找的那一頁。回傳 false＝那一頁已經返回掉了，要重新打開 */
  again(n = 0) {
    const stay = this.views.slice(0, n + 1), over = this.views.slice(n + 1);
    if (over.some((v) => v.ask) || [...this.root.querySelectorAll('textarea,input[type=text],input[type=tel]')].some((i) => i.value && !stay.some((v) => v.el.contains(i)))) return true;
    if (this.views.length <= n) return false;
    if (this.views.length > n + 1) { this.reset(n + 1); const v = this.top; v.shows.forEach((f) => f()); v.redraw?.(); this.changed?.(v); }
    return true;
  }
  destroy() { while (this.layers.length) this.layers[this.layers.length - 1].close(); for (const v of this.views.splice(0)) { this.#kill(v); v.el.remove(); } stages.delete(this.root); }

  #layer(el, { onClose, restore = true } = {}) {
    const from = document.activeElement, l = { el, open: true }, stage = this;
    l.done = new Promise((r) => { l.settle = r; });
    l.close = (result) => { if (!l.open) return; l.open = false; stage.layers.splice(stage.layers.indexOf(l), 1); leave(el); l.dim && leave(l.dim); l.catcher?.remove(); if (!stage.layers.length && stage.top) stage.top.el.inert = false; l.redraw?.stop?.(); onClose?.(result); l.settle(result); if (restore && from?.isConnected && stage.root.contains(from)) from.focus({ preventScroll: true }); };
    this.layers.push(l); return l;
  }
  /** 從底下推上來的面板。body 給節點或函式（函式可以 redraw）。回傳 { close, done, body, redraw, title } */
  sheet({ title, body, foot, full = false, onClose, focus = false, right } = {}) {
    const head = h('h2', { tabindex: '-1' }, title), box = h('div.so-sb'), el = h('section.so-sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': str(title), class: full && 'full' });
    const l = this.#layer(el, { onClose }), top = h('header.so-sh', head, right, h('button.so-ib', { 'aria-label': '關閉', onclick: () => l.close() }, icon('x')));
    el.append(top, box);
    l.body = box; l.title = (t) => paint(head, t);
    l.foot = (...n) => { const kids = n.flat().filter(Boolean); if (!kids.length) { l.f?.remove(); l.f = null; return; } if (!l.f) el.append(l.f = h('footer.so-sf')); paint(l.f, kids); };
    if (typeof body === 'function') { const inner = h('div.so-in'); box.append(inner); const at = this.top; l.redraw = live(inner, () => mended(at, () => body(l))); } else { l.redraw = () => {}; box.append(...[body].flat(9).filter(Boolean)); }
    if (foot) l.foot(typeof foot === 'function' ? foot(l) : foot);
    l.dim = h('div.so-dim', { onclick: () => l.close() });
    if (this.top) this.top.el.inert = true;
    this.root.insertBefore(l.dim, this.toastEl); this.root.insertBefore(el, this.toastEl);
    this.#drag(top, el, l);
    el.addEventListener('keydown', (e) => { if (e.key !== 'Tab') return; const f = [...el.querySelectorAll(focusable)].filter((x) => x.offsetParent); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === head)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } });
    const first = focus && box.querySelector(typeof focus === 'string' ? focus : 'input,textarea'); (first || head).focus({ preventScroll: true });
    return l;
  }
  #drag(handle, el, l) {   // 抓著標題往下拉就收起來
    let id = null, y0 = 0, dy = 0, t0 = 0;
    handle.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || e.button) return; id = e.pointerId; y0 = e.clientY; dy = 0; t0 = performance.now(); try { handle.setPointerCapture(id); } catch { /* 合成事件 */ } });
    handle.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; dy = Math.max(0, e.clientY - y0); if (dy > 4) { el.classList.add('drag'); el.style.transform = `translate3d(0,${dy / ((el.getBoundingClientRect().height / el.offsetHeight) || 1)}px,0)`; } });
    const up = (e) => { if (e.pointerId !== id) return; id = null; if (dy > el.offsetHeight * .28 || (dy > 24 && dy / (performance.now() - t0) > .55)) { el.classList.remove('drag'); l.close(); } else if (dy) { el.style.transition = 'transform .26s cubic-bezier(.2,.8,.2,1)'; el.style.transform = ''; setTimeout(() => { el.style.transition = ''; }, 280); } };
    handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  }
  /** 問一句要不要。回傳 true/false。danger＝會刪掉或收不回來 */
  async confirm({ title, text, ok = '確定', cancel = '取消', danger = false }) {
    const l = this.sheet({ title, body: h('p.so-lead', text), foot: (s) => [btn(cancel, () => s.close(false)), btn(ok, () => s.close(true), { kind: danger ? 'bad' : 'main' })] });
    return (await l.done) === true;
  }
  /** 要一段字。取消回 null。check(字) 回傳字串＝不能用的原因 */
  async ask({ title, value = '', label, placeholder, max = 60, multi = false, hint, ok = '儲存', check, allowEmpty = true, raw = false, type, mode }) {
    let v = str(value), err = '';
    const l = this.sheet({ title, focus: true, body: () => field(label, (multi ? area : input)({ id: 'so-ask', value: v, placeholder, max, raw, type, mode, tall: 320, label: label || title, oninput: (x) => { v = x; if (err) { err = ''; l.redraw(); } count(); }, onenter: multi ? null : () => save() }), { hint, error: err, count: max > 20 ? [...v].length + '/' + max : null }), foot: [btn(ok, () => save(), { kind: 'main' })] });
    const count = () => { const c = l.body.querySelector('[data-count]'); if (c) paint(c, [...v].length + '/' + max); };
    const save = () => { const t = multi ? v.trim() : v.replace(/\s+/g, ' ').trim(); err = (!t && !allowEmpty ? '還沒填。' : '') || (check && check(t)) || ''; if (err) { l.redraw.now(); return; } l.close(t); };
    const r = await l.done; return typeof r === 'string' ? r : null;
  }
  /** 從一張清單挑一個：items = [{ id, title, sub, icon, person, bad, disabled }]。回傳 id 或 null */
  async choose({ title, items, value, text }) {
    const l = this.sheet({ title, body: [text && h('p.so-lead', { style: { marginBottom: '14px' } }, text), list(items.filter(Boolean).map((x) => row({ ...x, key: x.id, chevron: false, end: value !== undefined && x.id === value ? icon('check', 'mark') : x.end, onclick: () => l.close(x.id), title: x.title ?? x.label })))] });
    return (await l.done) ?? null;
  }
  /** 貼著按鈕的小選單：items = [{ icon, label, sub, bad, run }] 或 '-'（分隔線） */
  menu(anchor, items) {
    const l = this.#layer(h('div.so-menu', { role: 'menu' }), {});
    paint(l.el, items.filter(Boolean).map((x) => (x === '-' ? h('hr') : h('button', { role: 'menuitem', class: x.bad && 'bad', disabled: !!x.disabled, onclick: () => { l.close(); x.run?.(); } }, x.icon && icon(x.icon), h('span', x.label, x.sub && h('small', x.sub)), x.on && icon('check', 17)))));
    l.catcher = h('div.so-catch', { onpointerdown: (e) => { e.preventDefault(); l.armed = true; }, onclick: () => l.armed && l.close(), onwheel: () => l.close() });   // 等 click 才收：手指按下就拿掉的話，這一下會點到底下的東西；長按叫出來的，放開的那一下不算
    this.root.insertBefore(l.catcher, this.toastEl); this.root.insertBefore(l.el, this.toastEl);
    const R = this.root.getBoundingClientRect(), k = R.width / this.root.offsetWidth || 1, a = anchor?.getBoundingClientRect?.() || { left: R.left + R.width / 2, right: R.left + R.width / 2, top: R.top + R.height / 2, bottom: R.top + R.height / 2 };
    const W = this.root.offsetWidth, H = this.root.offsetHeight, w = l.el.offsetWidth, hh = l.el.offsetHeight, right = (a.left + a.right) / 2 - R.left > R.width / 2;
    const x = Math.max(12, Math.min(W - w - 12, right ? (a.right - R.left) / k - w : (a.left - R.left) / k)), below = (a.bottom - R.top) / k + 6, up = below + hh > H - 24;
    l.el.style.left = x + 'px'; l.el.style.top = (up ? Math.max(12, (a.top - R.top) / k - hh - 6) : below) + 'px'; l.el.style.transformOrigin = (right ? '100%' : '0') + ' ' + (up ? '100%' : '0');
    l.el.querySelector('button')?.focus({ preventScroll: true });
    return l;
  }
  /** 一句話提示；undo 給「復原」：{ label:'復原', run } */
  toast(text, { action, ms } = {}) {
    clearTimeout(this.tt); paint(this.toastEl, h('span', text), action && h('button', { onclick: () => { this.toastEl.classList.remove('on'); action.run(); } }, action.label));
    this.toastEl.classList.toggle('so-act', !!action);   // 帶前綴：朋友圈那一頁自己有 .act、.pull，會把提示推出畫面、把頁首壓扁
    this.toastEl.classList.add('on');
    this.tt = setTimeout(() => this.toastEl.classList.remove('on'), ms || (action ? 6000 : Math.min(5000, 1800 + str(text).length * 60)));
  }
  fail(e) { if (e?.name === 'AbortError' || e?.code === 'CANCEL') return; if (!e?.code && !(e instanceof DOMException)) console.warn('[social]', e); this.toast(explain(e)); }
  /** 包一個按鈕動作：執行中轉圈、不能重複按，失敗跳提示。onclick: stage.run(async () => {…}) */
  run(fn) {
    return async (e) => {
      const b = e?.currentTarget?.closest?.('button') || null; if (b?.getAttribute('aria-busy') === 'true') return;
      const p = fn(e); if (!p?.then) return;
      b?.setAttribute('aria-busy', 'true');
      try { await p; } catch (x) { this.fail(x); } finally { b?.removeAttribute('aria-busy'); }
    };
  }
  /** 看大圖：images = [{ src, text }]（src 可以是回傳網址的函式） */
  viewer(images, start = 0, { actions = [] } = {}) {
    let i = start; const no = h('span'), cap = h('div.bot'), strip = h('div.strip', images.map((m) => h('div', h('img', { alt: m.text || '' }))));
    const l = this.#layer(h('div.so-viewer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '看圖片' }, strip, h('div.top', h('button.so-ib', { 'aria-label': '返回', onclick: () => l.close() }, icon('chevron-left', 24)), no, h('span', { style: { width: '44px', flex: 'none' } })), cap));
    const show = () => { paint(no, images.length > 1 ? i + 1 + ' / ' + images.length : ''); paint(cap, images[i]?.text && h('p', images[i].text), actions.map((x) => h('button.so-ib', { 'aria-label': x.label, onclick: () => x.run(images[i], i, l) }, icon(x.icon)))); for (const j of [i, i + 1, i - 1]) { const im = strip.children[j]?.firstChild, m = images[j]; if (im && !im.dataset.got) { im.dataset.got = '1'; Promise.resolve(typeof m.src === 'function' ? m.src() : m.src).then((u) => { im.src = u; }, () => { delete im.dataset.got; }); } } };
    strip.addEventListener('scroll', () => { const n = Math.round(strip.scrollLeft / strip.clientWidth); if (n !== i && images[n]) { i = n; show(); } }, { passive: true });
    if (this.top) this.top.el.inert = true;
    this.root.insertBefore(l.el, this.toastEl); strip.scrollLeft = start * strip.clientWidth; show(); l.el.querySelector('button').focus({ preventScroll: true });
    return l;
  }
}
/** 複製到剪貼簿；回傳有沒有成功 */
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 沒權限時改用舊方法 */ }
  const t = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } }); document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } t.remove(); return ok;
}
// 每個人穿的頭像框：掛在 avatar.wear 上，載不到就是一般頭像
import('../profile/wear.mjs').catch(() => {});
