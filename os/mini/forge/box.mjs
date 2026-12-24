// 自訂小程式的盒子：把聊天室裡的人寫的（或 AI 寫的）程式碼關起來跑。
//
// 兩層框。外層的殼只有我們的程式碼，帶一條「不准載入任何網址」的規則；內層才是小程式。
//   一個框想把自己導到別的網站時，瀏覽器看的是「外面那一層」的規則。Mini.html 沒有這條規則，所以要自己包一層，
//   不然 location.href = 'https://…?偷到的東西' 就出得去。
// 兩層都是 sandbox="allow-scripts"、沒有 allow-same-origin：各自是不透明的來源，讀不到登入狀態、localStorage、IndexedDB，也碰不到彼此的畫面。
// 說話只走一條私人的 MessagePort。信一律是字串，這裡每一封都重新檢查：種類、大小、頻率、那一筆是不是這個小程式的。
// 小程式看得到什麼，全部由這裡交給它：名字、代號、它自己存過的東西、顏色、時間。沒有帳號編號，沒有訊息，沒有別的小程式。
import { h } from '../../social/kit.mjs';
import { cache, uuid } from '../../social/net.mjs';

export const MAX_CODE = 150000, MAX_ROWS = 300, MAX_DATA = 6000, WRITES = 60;   // 字、筆、每筆的字、一分鐘寫幾次
const LETTER = 30000, CROWD = 160, SPAN = 1e4, GAP = 1000;   // 一封信最長、十秒內最多幾封；同一筆至少隔多久才再寫一次（拖滑桿不會一直存）
const RULES = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; child-src 'none'; fenced-frame-src 'none'; worker-src 'none'; object-src 'none'; manifest-src 'none'; form-action 'none'; base-uri 'none'";
const DENY = ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'serial', 'bluetooth', 'midi', 'clipboard-read', 'clipboard-write', 'display-capture', 'publickey-credentials-get', 'screen-wake-lock', 'accelerometer', 'gyroscope'].map((k) => k + " 'none'").join('; ');
const js = (x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/** 在小程式的程式碼之前先跑的那一段：準備 window.mini，把出得去的門關上。寫成函式再轉成字串，才會被語法檢查到 */
function before(B) {
  const P = window.parent, say = P.postMessage.bind(P), wait = new Map(), subs = new Set(), going = new Map(), J = JSON.stringify, R = JSON.parse;
  let port = null, line = [], n = 0, items = B.items, said = 0;
  // CSP 管不到的連線方式。拿不到真正的來源也沒有東西可偷，但是名字和這裡存的內容也不該送出去
  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCSessionDescription', 'RTCIceCandidate', 'WebTransport', 'WebSocket', 'WebSocketStream', 'EventSource', 'XMLHttpRequest', 'BroadcastChannel', 'SharedWorker', 'Worker', 'open']) { try { Object.defineProperty(window, k, { value: undefined, writable: true, configurable: true }); } catch { /* 這個瀏覽器本來就沒有 */ } }   // 可以改寫：原本的已經拿不回來，而程式碼常常自己取名叫 open
  try { Navigator.prototype.sendBeacon = () => false; } catch { /* 沒有就算了 */ }   // CSP 會擋，但是有的瀏覽器照樣回「送出了」
  // 框裡再開一個框會是全新的 window，剛剛關掉的又回來了：放進來就拿掉（比它載入還早）
  const deep = { childList: true, subtree: true }, FRAMES = 'iframe,frame,object,embed,fencedframe,portal', eye = new MutationObserver((l) => { for (const m of l) for (const x of m.addedNodes) if (x.nodeType === 1) { if (x.matches(FRAMES)) x.remove(); else for (const y of x.querySelectorAll(FRAMES)) y.remove(); } });
  eye.observe(document, deep); const shade = Element.prototype.attachShadow; Element.prototype.attachShadow = function (o) { const r = shade.call(this, o); eye.observe(r, deep); return r; };
  for (const [o, k] of [[Document.prototype, 'write'], [Document.prototype, 'writeln'], [Element.prototype, 'setHTMLUnsafe'], [ShadowRoot.prototype, 'setHTMLUnsafe'], [Document, 'parseHTMLUnsafe']]) if (o[k]) o[k] = undefined;
  // 盒子不准送表單，有的瀏覽器連 submit 事件都不發。按鈕和 Enter 在這裡轉成剛好一次 submit，用 onsubmit 寫的程式才會動；真的送出去永遠不會發生
  const hand = (f, by) => { if (f.noValidate || by?.formNoValidate || f.reportValidity()) f.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: by || null })); }, sends = (x) => (x.type === 'submit' || x.type === 'image') && !x.disabled;
  window.addEventListener('click', (e) => { const b = e.composedPath()[0]?.closest?.('button,input'); if (e.defaultPrevented || !b?.form || !sends(b)) return; e.preventDefault(); hand(b.form, b); });
  window.addEventListener('keydown', (e) => { const x = e.composedPath()[0], f = e.key === 'Enter' && !e.isComposing && !e.defaultPrevented && x?.localName === 'input' && x.form; if (!f || [...f.elements].some(sends) || [...f.elements].filter((y) => y.localName === 'input' && !/^(?:hidden|checkbox|radio|range|color|file|button|reset)$/.test(y.type)).length > 1) return; e.preventDefault(); hand(f); });
  HTMLFormElement.prototype.requestSubmit = function (by) { hand(this, by); };
  const send = (m) => { const s = J(m); if (port) port.postMessage(s); else line.push(s); };
  const ask = (m) => new Promise((ok, no) => { const id = ++n; wait.set(id, [ok, no]); send([m[0], id, ...m.slice(1)]); });
  const ready = new Promise((ok) => { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => ok(), { once: true }); else ok(); });
  const tell = () => { for (const f of [...subs]) f(items.slice()); };
  const paint = (t) => { for (const k in t) if (typeof t[k] === 'string') document.documentElement.style.setProperty('--' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()), t[k]); document.documentElement.classList.toggle('night', !!t.night); };
  const theme = { ...B.theme };
  const mini = {
    me: Object.freeze(B.me), people: Object.freeze(B.people.map(Object.freeze)), theme,
    items: () => items.slice(),
    save(data, id) {
      const s = J(data === undefined ? null : data); if (s.length > B.max) return Promise.reject(new Error('這一筆太長了，最多 ' + B.max + ' 字'));
      if (!id) return ask(['save', null, s]);
      // 同一筆還在存的時候又改了：只記最後一次，等前一次存完再送
      const g = going.get(id); if (g) { g.s = s; return (g.next ||= g.now.then(() => 0, () => 0).then(() => { going.delete(id); return mini.save(R(g.s), id); })); }
      const x = { s }; going.set(id, x);
      return (x.now = ask(['save', id, s]).finally(() => { if (!x.next) going.delete(id); }));
    },
    drop: (id) => ask(['drop', id]),
    on(fn) { subs.add(fn); ready.then(() => { if (subs.has(fn)) fn(items.slice()); }); return () => subs.delete(fn); },
    toast(t) { const now = Date.now(); if (now - said > 1200) { said = now; send(['toast', String(t).slice(0, 80)]); } },
    now: () => Date.now() + B.skew
  };
  Object.freeze(mini); Object.defineProperty(window, 'mini', { get: () => mini, set() {}, configurable: true });   // 寫 const mini = window.mini 的程式也要能跑；不小心寫成 mini = … 也不會把它弄丟
  window.alert = (t) => mini.toast(t);
  paint(theme);
  // 字型檔由外面交進來：這裡沒有網路，自己拿不到
  for (const [w, b] of B.fonts || []) { try { const f = new FontFace('WarmthLatin', Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), { weight: w }); f.load().then(() => document.fonts.add(f), () => {}); } catch { /* 沒有就用系統的襯線字 */ } }
  window.addEventListener('message', (e) => {
    if (e.source !== P || !e.ports[0]) return; e.stopImmediatePropagation();
    port = e.ports[0]; for (const s of line) port.postMessage(s); line = [];
    port.onmessage = (m) => {
      const [t, a, b, c] = R(m.data);
      if (t === 'items') { items = a; tell(); } else if (t === 'theme') { Object.assign(theme, a); paint(a); } else if (t === 'ping') send(['pong']);
      else if (t === 'done') { const w = wait.get(a); wait.delete(a); if (w) { if (c) w[1](new Error(c)); else w[0](b); } }
    };
  });
  const oops = (x) => send(['err', String((x && x.message) || x || '').slice(0, 300)]);
  window.addEventListener('error', (e) => oops(e.message + (e.lineno ? '（第 ' + Math.max(1, e.lineno - B.line) + ' 行）' : '')));
  window.addEventListener('unhandledrejection', (e) => oops(e.reason));
  say('hi', '*');
}
/** 外層的殼：放進內層，把內層打的招呼轉給 host，再把 host 給的線轉交進去 */
function shell(K, doc, deny) {
  const host = window.parent, f = document.createElement('iframe'); let hi = 0, seen = 0;
  f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('allow', deny); f.setAttribute('referrerpolicy', 'no-referrer'); f.title = document.title;
  window.addEventListener('message', (e) => {
    if (e.source === host && e.data && e.data.k === K && e.ports[0]) f.contentWindow.postMessage('line', '*', [e.ports[0]]);
    else if (e.source === f.contentWindow && e.data === 'hi') { hi++; host.postMessage({ k: K, t: 'hi' }, '*'); }
  });
  // 換了一頁卻沒有打招呼：它想把自己導到別的地方，被擋下來了。招呼和載入完成走不同的路，等一下再比
  f.onload = () => setTimeout(() => { if (hi === seen) host.postMessage({ k: K, t: 'away' }, '*'); seen = hi; }, 400);
  f.srcdoc = doc; document.body.append(f);
}
const HEAD = '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + RULES + '">';
const BASE = ':root{--serif:WarmthLatin,"Cormorant Garamond","Songti TC","Noto Serif TC",Georgia,serif;--sans:-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif}*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;overflow-x:hidden}body{margin:0;color:var(--ink);background:transparent;font:16px/1.6 var(--sans);-webkit-font-smoothing:antialiased;overflow-wrap:anywhere}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;touch-action:manipulation}';
/** 小程式自己帶的 CSP、跳頁、base 一律拿掉：規則只有上面那一份 */
export function inner(code, boot) {
  const body = String(code).slice(0, MAX_CODE).replace(/<meta\b[^>]*http-equiv[^>]*>/gi, '').replace(/<base\b[^>]*>/gi, '').replace(/\bshadowrootmode\b/gi, 'data-x').replace(/^\s*<!doctype[^>]*>/i, '');
  const front = '<!doctype html>' + HEAD + '<meta name="viewport" content="width=device-width,initial-scale=1"><style>' + BASE + '</style><script>(' + before + ')(' + js({ line: 0, ...boot }) + ')</scr' + 'ipt>';
  return front.replace('"line":0', '"line":' + (front.split('\n').length - 1)) + body;
}
const outer = (K, doc, title) => '<!doctype html><html lang="zh-Hant">' + HEAD + '<title>' + title.replace(/[<&]/g, '') + '</title><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;display:block;overflow:hidden;background:transparent}</style><body><script>(' + shell + ')(' + js(K) + ',' + js(doc) + ',' + js(DENY) + ')</scr' + 'ipt>';

/** 這個小程式裡的代號：每台裝置算出來都一樣，換一個小程式就不一樣，也看不出是哪個帳號 */
export function alias(app, pid) { let a = 0x811c9dc5, b = 0x9e3779b9; for (const c of app + ':' + pid) { a = Math.imul(a ^ c.charCodeAt(0), 0x01000193); b = Math.imul(b ^ c.charCodeAt(0), 0x5bd1e995) + (b >>> 13) | 0; } return 'p' + (a >>> 0).toString(36) + (b >>> 0).toString(36); }

/** 跑一個小程式。
 *  el 放在哪裡、code 程式碼、title 名字、me people（代號與名字）、theme 顏色、skew 伺服器時間差、fonts
 *  desk：{ list() → [{ id, by, at, data }], save(id|null, data) → Promise<那一筆>, drop(id) → Promise }
 *  ontoast(text)、onerror(text)、onstop(why)：why 是 'crowd' 太吵、'away' 想離開、'still' 沒有回應 */
const LOG = cache('forge-log', 20000);   // 哪個小程式一分鐘內寫過幾次：按「重新開始」、離開再進來都不會重新算起
export class Box {
  constructor(o) {
    this.o = o; this.key = uuid(); this.count = 0; this.foul = 0; this.ports = 0; this.wrote = new Map(); this.off = [];
    const doc = inner(o.code, { me: o.me, people: o.people, items: o.desk.list(), theme: o.theme, skew: o.skew || 0, max: MAX_DATA, fonts: o.fonts || [] });
    this.frame = h('iframe.forge-frame', { sandbox: 'allow-scripts', allow: DENY, referrerpolicy: 'no-referrer', title: o.title || '小程式' });
    const hear = (e) => { if (e.source !== this.frame.contentWindow || e.data?.k !== this.key) return; if (e.data.t === 'hi') this.#line(); else if (e.data.t === 'away') this.stop('away'); };
    window.addEventListener('message', hear); this.off.push(() => window.removeEventListener('message', hear));
    this.frame.srcdoc = outer(this.key, doc, o.title || ''); o.el.replaceChildren(this.frame);
    const beat = setInterval(() => { this.count = 0; if (document.hidden || !this.port) return; if (this.quiet && ++this.quiet > 2) { this.stop('still'); return; } this.quiet ||= 1; this.#post(['ping']); }, SPAN);   // lint-ok 只有小程式開著的時候才有；看不見就不問
    this.off.push(() => clearInterval(beat));
  }
  #line() {
    if (this.dead || ++this.ports > 8) { this.stop('crowd'); return; }
    this.port?.close(); const c = new MessageChannel(); this.port = c.port1; this.quiet = 0;
    c.port1.onmessage = (e) => this.#hear(e.data); this.frame.contentWindow.postMessage({ k: this.key }, '*', [c.port2]); this.last = null; this.tell();
  }
  #post(m) { try { this.port?.postMessage(JSON.stringify(m)); } catch { /* 剛好關掉 */ } }
  /** 內容變了：重新給一次 */
  tell() { const list = this.o.desk.list(), s = JSON.stringify(list); if (s === this.last) return; this.last = s; this.#post(['items', list]); }
  theme(t) { this.#post(['theme', t]); }
  #hear(s) {
    if (this.dead) return;
    if (++this.count > CROWD) { this.stop('crowd'); return; }
    let m = null; if (typeof s === 'string' && s.length <= LETTER) try { m = JSON.parse(s); } catch { /* 不是我們的格式 */ }
    if (!Array.isArray(m)) { if (++this.foul > 5) this.stop('crowd'); return; }
    const [t, n, a, b] = m;
    if (t === 'pong') this.quiet = 0;
    else if (t === 'toast') { const now = Date.now(); if (typeof n === 'string' && n.trim() && now - (this.said || 0) > 1200) { this.said = now; this.o.ontoast?.(n.trim().slice(0, 60)); } }
    else if (t === 'err') { if (typeof n === 'string') this.o.onerror?.(n.slice(0, 200)); }
    else if ((t === 'save' || t === 'drop') && Number.isSafeInteger(n)) this.#write(t, a, b).then((r) => this.#post(['done', n, r || null]), (e) => this.#post(['done', n, null, String(e?.message || '沒有存成功').slice(0, 120)]));
    else if (++this.foul > 5) this.stop('crowd');
  }
  async #write(t, id, s) {
    const bad = (x) => { throw new Error(x); }, soon = id === null ? 0 : (this.wrote.get(id) || 0) + GAP - Date.now();
    if (soon > 0) { await new Promise((r) => setTimeout(r, soon)); if (this.dead) bad('已經關掉了'); }
    const now = Date.now(), all = this.o.desk.list();
    const book = LOG.get() || {}, log = (book[this.o.id] || []).filter((x) => now - x < 6e4 && x <= now); if (log.length >= WRITES) bad('存得太快了，等一下再試'); LOG.set({ ...Object.fromEntries(Object.entries(book).filter(([, l]) => now - l.at(-1) < 6e4)), [this.o.id]: [...log, now] }); if (id !== null) this.wrote.set(id, now);
    if (id !== null && !all.some((x) => x.id === id)) bad('找不到這一筆，可能已經刪掉了');
    if (t === 'drop') { if (id === null) bad('要說是哪一筆'); await this.o.desk.drop(id); return null; }
    if (typeof s !== 'string' || s.length > MAX_DATA) bad('這一筆太長了，最多 ' + MAX_DATA + ' 字');
    if (id === null && all.length >= MAX_ROWS) bad('最多存 ' + MAX_ROWS + ' 筆，先刪掉舊的');
    let data; try { data = JSON.parse(s); } catch { bad('內容的格式不對'); }
    return this.o.desk.save(id, data);
  }
  stop(why) { if (this.dead) return; this.dead = true; this.port?.close(); this.off.splice(0).forEach((f) => f()); this.frame.remove(); if (why) this.o.onstop?.(why); }
}

/** 只在這台裝置上的桌子：試玩用，關掉就沒了 */
export function scratch(me, seed = []) {
  const rows = seed.map((x, i) => ({ id: x.id || uuid(), by: x.by || me, at: x.at || Date.now() - (seed.length - i) * 6e4, data: x.data })), subs = new Set(), tell = () => { for (const f of subs) f(); };
  return {
    list: () => rows.map((x) => ({ ...x })), on(f) { subs.add(f); return () => subs.delete(f); },
    async save(id, data) { let x = rows.find((r) => r.id === id); if (x) x.data = data; else rows.push(x = { id: uuid(), by: me, at: Date.now(), data }); queueMicrotask(tell); return { ...x }; },
    async drop(id) { const i = rows.findIndex((r) => r.id === id); if (i >= 0) rows.splice(i, 1); queueMicrotask(tell); }
  };
}

/** 看一眼程式碼會不會在盒子裡壞掉。只是提醒，不擋：真的擋的是上面的規則 */
export function review(code) {
  const c = String(code), out = [];
  if (!c.trim()) return [{ bad: true, text: '還沒有程式碼' }];
  if (c.length > MAX_CODE) out.push({ bad: true, text: '太長了：' + Math.ceil(c.length / 1000) + ' KB，最多 ' + MAX_CODE / 1000 + ' KB' });
  if (!/<[a-z!]/i.test(c)) out.push({ bad: true, text: '這看起來不是一份網頁（HTML）' });
  if (/\b(?:src|href)\s*=\s*["']?https?:|url\(\s*["']?https?:|@import/i.test(c)) out.push({ text: '用到網路上的檔案，在這裡載不到' });
  if (/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource/.test(c)) out.push({ text: '想連網路，在這裡連不到' });
  if (/\b(?:localStorage|sessionStorage|indexedDB|document\.cookie)\b/.test(c)) out.push({ text: '用 localStorage 之類的地方存東西，在這裡存不住；要改用 mini.save' });
  if (/<(?:iframe|object|embed)\b/i.test(c)) out.push({ text: '裡面又放了別的網頁框，在這裡會被拿掉' });
  if (/document\.write(?:ln)?\s*\(/.test(c)) out.push({ bad: true, text: '用了 document.write，在這裡不能用；要改用 append 之類的寫法' });   // lint-ok 這是在檢查貼進來的字，不是在用
  if (/\b(?:confirm|prompt)\s*\(/.test(c)) out.push({ text: '用 confirm 或 prompt 問問題，在這裡不會跳出來' });
  if (/<form\b[^>]*\baction\s*=/i.test(c)) out.push({ text: '表單送到別的網站會被擋下來，要用 mini.save 存' });
  return out;
}
