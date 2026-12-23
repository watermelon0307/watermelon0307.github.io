// 自訂小程式的沙盒。別人（或 AI）寫的程式一律在這裡面跑：
//   · 兩層 iframe，都是 sandbox="allow-scripts"（沒有 allow-same-origin）：來源是空的，讀不到帳號、localStorage、IndexedDB、Cookie，也摸不到外面的畫面。
//   · CSP 不准連任何網路：不能 fetch、不能載圖、不能送表單。外層另外不准內層換到別的網址，所以「把資料放在網址裡帶出去」也不行。
//   · 沒有 allow-popups、allow-modals、allow-top-navigation、allow-downloads；相機、麥克風、位置一律沒有給。
//   · 跟外面只有一條路：下面 OPS 列出來的幾個動作。外面每一則都檢查是誰送的、格式、大小、次數，而且只碰得到這個小程式自己存的資料。
//   · 裡面看得到的人只有「公開暱稱」和一個只在這個小程式裡有意義的編號：我幫朋友取的備註不會進去，編號也對不回真正的帳號。
// 擋不掉的（寫在 notes）：故意寫的無窮迴圈會讓這一頁卡住（下次打開會先問）；有些瀏覽器的 WebRTC 不歸 CSP 管，這裡把它的入口拿掉。
//
//   const box = run(el, { html, data, error, ready })   data＝memory() 或 room(app, 小程式)；box.stop()
import { SHIM, BASE } from './forge-in.mjs';
import { pid } from '../social/net.mjs';

export const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; manifest-src 'none'; form-action 'none'; base-uri 'none'";
const NAME = /^[a-z][a-z0-9_]{0,23}$/, MAX = 6000, ID = /^[0-9a-f-]{36}$/;
const safe = (x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const TINT = ['ink', 'ink2', 'ink3', 'line', 'solid', 'surface2', 'acc', 'acc-soft', 'sel', 'bad', 'btn', 'btn-ink'];

/** 程式碼 → 內層的整份文件。別人寫的 <meta http-equiv>、<base> 拿掉（只會更嚴，不會更鬆，但會讓東西壞掉） */
export function page(html) {
  const s = String(html || '').replace(/<meta\b[^>]*http-equiv[^>]*>/gi, '').replace(/<base\b[^>]*>/gi, '').replace(/<\/?(?:!doctype|html|head|body)\b[^>]*>/gi, '');
  return '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + CSP + '"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + BASE + '</style><script>' + SHIM + '</script></head><body>' + s + '</body></html>';
}
const shell = (inner) => '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + CSP + '"><style>html,body{margin:0;height:100%;background:transparent}iframe{display:block;width:100%;height:100%;border:0;color-scheme:light}</style></head><body><script>'
  + '(function(){var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");f.setAttribute("allow","");f.setAttribute("referrerpolicy","no-referrer");f.srcdoc=' + safe(inner) + ';'
  + 'addEventListener("message",function(e){if(e.source===parent)f.contentWindow.postMessage(e.data,"*");else if(e.source===f.contentWindow)parent.postMessage(e.data,"*")});document.body.appendChild(f)})()</' + 'script></body></html>';

const tint = () => { const c = getComputedStyle(document.querySelector('.so') || document.documentElement), o = { night: document.documentElement.classList.contains('wk-night') }; for (const k of TINT) o[k] = c.getPropertyValue('--' + k).trim(); return o; };

export function run(el, { html, data, error, ready, toast }) {
  const f = document.createElement('iframe'); f.className = 'mk-box'; f.title = '自訂小程式'; f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('allow', ''); f.setAttribute('referrerpolicy', 'no-referrer');
  let dead = false, on = false, timer = 0, calls = [], writes = [], said = 0;
  const post = (m) => { if (!dead) f.contentWindow?.postMessage({ room: 1, ...m }, '*'); };
  const push = () => { clearTimeout(timer); timer = setTimeout(() => on && post({ t: 'state', ...data.state() }), 40); };
  const few = (list, most, ms) => { const t = Date.now(); while (list.length && t - list[0] > ms) list.shift(); if (list.length >= most) return false; list.push(t); return true; };
  const plain = (x) => { if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('資料要是一個物件'); const s = JSON.stringify(x); if (s.length > MAX) throw new Error('一筆資料太大了'); return JSON.parse(s); };
  const OPS = {
    add: (n, x) => { if (!NAME.test(n)) throw new Error('分類名稱只能用小寫英文、數字和底線'); return data.add(n, plain(x)); },
    set: (id, x) => { if (!ID.test(id)) throw new Error('沒有這一筆'); return data.set(id, plain(x)); },
    del: (id) => { if (!ID.test(id)) throw new Error('沒有這一筆'); return data.del(id); }
  };
  const hear = async (e) => {
    if (dead || e.source !== f.contentWindow) return; const m = e.data; if (!m || typeof m !== 'object' || m.app !== 1) return;
    if (!few(calls, 240, 10000)) return;
    if (m.t === 'ready') { on = true; post({ t: 'look', look: tint() }); post({ t: 'state', ...data.state() }); ready?.(); return; }
    if (m.t === 'error') { if (said++ < 5) error?.(String(m.text || '').slice(0, 300)); return; }
    if (m.t === 'toast') { toast?.(String(m.text || '').replace(/\s+/g, ' ').slice(0, 80)); return; }
    const fn = m.t === 'do' && Object.hasOwn(OPS, m.op) && Number.isSafeInteger(m.n) && OPS[m.op]; if (!fn) return;
    try { if (!few(writes, 40, 10000)) throw new Error('動作太快了，等一下再試'); const r = await fn(...(Array.isArray(m.args) ? m.args.slice(0, 2) : [])); post({ t: 'done', n: m.n, r: r ?? null }); } catch (x) { post({ t: 'done', n: m.n, e: String(x?.message || '沒有成功').slice(0, 120) }); }
  };
  addEventListener('message', hear); const off = data.on(push), eyes = new MutationObserver(() => post({ t: 'look', look: tint() })); eyes.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-wos-tone', 'style'] });
  f.srcdoc = shell(page(html)); el.replaceChildren(f);
  return { stop() { if (dead) return; dead = true; clearTimeout(timer); removeEventListener('message', hear); off(); eyes.disconnect(); f.remove(); }, frame: f };
}

// ---------- 給它的資料 ----------
/** 帳號編號 → 只在這個小程式裡有意義的代號 */
function mask(app, id) { let a = 2166136261, b = 5381; const s = app + ':' + id; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b, 33) ^ s.charCodeAt(i); } return 'p' + (a >>> 0).toString(36) + (b >>> 0).toString(36); }
const face = (m) => String(m.nick || m.nickname || '').slice(0, 24);

/** 真的在聊天室裡：存進 forge/store，只看得到掛在這個小程式底下的 */
export function room(app, item) {
  const s = app.store, id = item.id, hide = (p) => (p ? mask(id, p) : ''), own = (x) => { const r = s.get(x); if (!r || r.kind !== 'store' || r.parent !== id) throw new Error('這一筆已經不在了'); return r; };
  return {
    state: () => ({ me: hide(app.me), people: app.room.people.map((p) => ({ id: hide(p.id), name: face(p) })), now: s.now(), rows: s.list('store', { parent: id }).map((x) => ({ ...x.data, id: x.id, in: x.slot, by: hide(x.author), at: x.made, mine: x.author === app.me })) }),
    add: async (n, x) => { delete x.id; const r = await s.add('store', { parent: id, slot: n, data: x }); return r.id; },
    set: async (x, patch) => { own(x); for (const k of ['id', 'in', 'by', 'at', 'mine']) delete patch[k]; await s.save(x, { data: patch }, { force: true }); },
    del: async (x) => { own(x); await s.drop(x); },
    on: (fn) => s.on(fn)
  };
}
/** 預覽：只有我，存在記憶體裡，關掉就沒了 */
export function memory(name = '我') {
  let rows = [], subs = new Set(), n = 0; const tell = () => subs.forEach((f) => f()), uid = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
  return {
    state: () => ({ me: 'me', people: [{ id: 'me', name }, { id: 'p1', name: '小雨' }, { id: 'p2', name: '阿晴' }], now: Date.now(), rows: rows.map((r) => ({ ...r })) }),
    add: async (k, x) => { const id = uid(); rows.push({ ...x, ...(k.startsWith('luck_') ? { luck: Math.random() } : {}), id, in: k, by: 'me', at: Date.now(), mine: true }); tell(); return id; },
    set: async (id, x) => { const r = rows.find((q) => q.id === id); if (!r) throw new Error('這一筆已經不在了'); for (const k in x) if (!['id', 'in', 'by', 'at', 'mine'].includes(k)) { if (x[k] == null) delete r[k]; else r[k] = x[k]; } tell(); },
    del: async (id) => { rows = rows.filter((q) => q.id !== id); tell(); },
    on: (fn) => { subs.add(fn); return () => subs.delete(fn); }
  };
}
export const isMe = (id) => id === pid();
