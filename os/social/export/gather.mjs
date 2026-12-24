// 匯出：一頁一頁把自己看得到的內容拿下來，邊拿邊裝進壓縮檔。全部走畫面平常用的 RPC，伺服器沒有為這裡另外開門。
// 一次要拿很多，所以每次讀取之間停一下；網路斷了就停在那一頁，接著裝不用重來；拿不到的記下來，寫在第一頁。
import { rpc, uid, pid, me, maybe } from '../net.mjs';
import { nameOf, okImg, face, time } from '../kit.mjs';
import { vault } from '../media.mjs';
import { bytes, sticker } from '../chatkit.mjs';
import { CARDS } from '../../link/cards.mjs';
import { APPS, kindName } from '../../mini/apps.mjs';
import { w, say, path, head, TAIL } from './paper.mjs';

const STOP = Symbol('stop'), GAP = 40, SLOW = 15000, SPLIT = 8e6, MANY = 5000;   // SPLIT、MANY：一頁網頁寫到這麼大、或有這麼多則，就分成下一份，不然手機打不開
const IDS = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'audio/mp4': '.m4a', 'audio/mpeg': '.mp3', 'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/aac': '.aac', 'audio/wav': '.wav', 'application/pdf': '.pdf', 'application/zip': '.zip' };
/** 副檔名照伺服器驗過的種類決定。檔名是朋友取的：寫著「.html」的純文字，在電腦上點兩下會變成網頁跑起來 */
const dotOf = (mime, name) => EXT[mime.split(';')[0]] || /\.(txt|md|csv|tsv|json|log|srt|ass|lrc|vtt|ics|tex|ini|ya?ml)$/i.exec(name)?.[0].toLowerCase() || '.txt';
const PACKED = /\.(jpg|png|webp|gif|mp4|mov|webm|m4a|mp3|ogg|aac|pdf|zip)$/;
const two = (n) => String(n).padStart(2, '0'), num = (n) => Number(n || 0).toLocaleString('en-US'), join = (...x) => x.flat().filter(Boolean).join('，');
const clock = (t) => { const d = new Date(t); return `${time.dayKey(d)} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`; };   // 檔名不能有冒號
const month = (t) => time.fullDate(t).replace(/ \d+ 日$/, '');
/** 拿來當檔名：各家系統不收的符號換掉，太長的切短 */
export const clean = (s, max = 40) => { const t = [...String(s ?? '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').replace(/^\.+|[. ]+$/g, ''); return !t ? '未命名' : /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(t) ? t + '_' : t; };
const blobOf = (data, mime = '') => { const at = data.indexOf(','), bin = atob(data.slice(at + 1).replace(/\s+/g, '')), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: mime || /^data:([^;,]+)/.exec(data)?.[1] || '' }); };
/** 沒有專門寫法的內容：挑出看得懂的字（中文、句子、網址）。編號、顏色、代號留在原始資料裡 */
const words = (v, out = []) => { if (out.length > 24) return out; if (typeof v === 'string') { const s = v.trim(); if (s.length < 4000 && (/[^\x00-\x7f]/.test(s) || /^https?:\/\//.test(s) || /[a-z] [a-z]/i.test(s)) && !/^data:/.test(s) && !out.includes(s)) out.push(s); } else if (v && typeof v === 'object') for (const x of Object.values(v)) words(x, out); return out; };
const WHY = { MISSING: '伺服器上還沒有這一項', LINK_FORBIDDEN: '已經不在裡面了', LINK_NOT_FOUND: '已經刪掉了', HTTP: '伺服器那邊出錯了' };

let loading = null;
const zipper = () => (window.fflate ? Promise.resolve(window.fflate) : (loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../../vendor/fflate/fflate.umd.js', import.meta.url).href; s.onload = () => ok(window.fflate); s.onerror = () => { loading = null; no(new Error('打包的工具沒有載入，檢查網路再試一次')); }; document.head.append(s); })));

/** 寫到一半的檔案：寫滿一段就交給瀏覽器收著（Blob），不一直佔記憶體 */
class Doc {
  bits = []; buf = []; n = 0; size = 0;
  add(...list) { for (const x of list) { const s = String(x); this.buf.push(s); this.n += s.length; this.size += s.length; } if (this.n > 1e6) this.flush(); return this; }
  flush() { if (this.n) this.bits.push(new Blob(this.buf)); this.buf = []; this.n = 0; return this.bits; }
}
/** 一長串的 JSON，一筆一筆接上去 */
class Raw extends Doc { k = 0; constructor(top) { super(); this.add(JSON.stringify(top).slice(0, -1).replace(/^\{$/, '{"v":1'), ',"items":['); } item(x) { this.add((this.k++ ? ',\n' : '\n') + JSON.stringify(x)); } end() { this.add('\n]}\n'); return this.flush(); } }
/** 壓縮檔。照片本來就壓過了，原樣放進去 */
class Box {
  done = []; hold = []; n = 0; size = 0; names = new Set();
  constructor(F) { this.F = F; this.zip = new F.Zip((e, chunk) => { if (e) { this.bad = e; return; } this.hold.push(chunk); this.n += chunk.length; this.size += chunk.length; if (this.n > 4e6) this.pour(); }); }
  pour() { if (this.n) this.done.push(new Blob(this.hold)); this.hold = []; this.n = 0; }
  /** 名字已經用過就加編號（大小寫不同也算同一個：很多電腦分不出來） */
  name(to) { const [, a, b] = /^(.*?)(\.[a-z0-9]{1,5})?$/i.exec(to); let out = to; for (let i = 2; this.names.has(out.toLowerCase()); i++) out = `${a} ${i}${b || ''}`; this.names.add(out.toLowerCase()); return out; }
  async add(to, parts, at) {
    const name = this.name(to), f = PACKED.test(name) ? new this.F.ZipPassThrough(name) : new this.F.ZipDeflate(name, { level: 6 }), list = [].concat(parts), t = new Date(at || Date.now());
    f.mtime = t.getFullYear() > 1980 && t.getFullYear() < 2099 ? t : new Date(); this.zip.add(f);
    for (let i = 0; i < list.length; i++) f.push(new Uint8Array(await new Blob([list[i]]).arrayBuffer()), i === list.length - 1);
    if (this.bad) throw this.bad; return name;
  }
  end() { this.zip.end(); this.pour(); return new Blob(this.done, { type: 'application/zip' }); }
}

/** 一次打包。plan：{ parts:[{ key, name, of }], rooms, sizes, pics 要不要放原檔 }；有變化就叫 tell() */
export class Job {
  state = 'run'; why = ''; say = ''; slow = false; lack = []; files = []; photos = 0; owner = uid(); mine = new Map(); seen = new Map(); waits = 0; dead = false; started = Date.now();
  constructor(plan, tell) { this.plan = plan; this.tell = tell; this.lines = plan.parts.map((p) => ({ ...p, done: 0, state: '' })); }
  /** 0 到 1。照筆數算，一項裝完就算滿 */
  get part() { let a = 0, b = 0; for (const l of this.lines) { const of = Math.max(1, l.of || 0, l.done); b += of; a += l.state === 'ok' || l.state === 'miss' ? of : Math.min(of, l.done); } return b ? a / b : 1; }
  check() { if (this.dead) throw STOP; if (uid() !== this.owner) throw Object.assign(new Error('換了帳號，剛剛裝的已經丟掉'), { code: 'AUTH' }); }
  /** 這種錯整件事都不能再做下去：停了、換帳號了、登入過期了 */
  over(e) { if (e === STOP || this.dead || /^(AUTH|LINK_AUTH|LINK_MFA)$/.test(e?.code)) throw e; }
  miss(what, e) { this.lack.push({ what, why: WHY[e?.code] || (/[\u4e00-\u9fff]/.test(e?.message || '') ? e.message : '沒有讀到') }); }
  /** 讀一次。斷線就停著等，伺服器說太快就慢下來；其他的錯交給叫的人決定要不要跳過 */
  async ask(name, args) {
    for (let n = 0; ; n++) {
      this.check(); if (this.hold) { await this.rest(); this.check(); }
      try { const r = await rpc(name, args); this.check(); this.waits = 0; await nap(GAP); return r; } catch (e) {
        this.over(e); this.check();
        if (e.code === 'LINK_RATE' && this.waits++ < 20) { this.slow = true; this.tell(); await nap(SLOW); this.slow = false; n--; continue; }
        if (e.code !== 'NET' && e.code !== 'HTTP') throw e;
        if (n < 3 && navigator.onLine !== false) { await nap(700 * 2 ** n); continue; }
        if (e.code === 'HTTP') throw e;
        addEventListener('online', () => this.resume(), { once: true }); this.pause('網路斷了，連上就能接著裝'); await this.rest(); n = -1;
      }
    }
  }
  /** 先停著：正在讀的這一筆讀完就等，按「接著裝」或網路自己回來再從下一筆開始 */
  pause(why = '停在這裡了，接著裝不用重來') { if (this.state !== 'run') return; this.hold = true; this.state = 'wait'; this.why = why; this.lock?.release?.().catch(() => {}); this.lock = null; this.tell(); }
  resume() { if (this.state !== 'wait') return; this.hold = false; this.state = 'run'; this.awake(); this.go?.(); this.tell(); }
  rest() { return new Promise((ok) => { this.go = () => { this.go = null; ok(); }; }); }
  stop() { this.dead = true; this.state = 'off'; this.box = this.blob = null; this.go?.(); this.sleep(); }
  /** 打包的時候螢幕不要自己關掉：手機一鎖，網頁就停了 */
  async awake() { try { if (!document.hidden && this.state === 'run') this.lock = await navigator.wakeLock?.request('screen'); } catch { /* 省電模式不給，照樣打包 */ } }
  sleep() { document.removeEventListener('visibilitychange', this.see); this.lock?.release?.().catch(() => {}); this.lock = null; }
  async run() {
    this.see = () => this.awake(); document.addEventListener('visibilitychange', this.see); this.awake();
    try {
      this.box = new Box(await zipper());
      for (const f of (await maybe(this.ask('media_mine'), { files: [] })).files) this.mine.set(f.id, f);
      for (const line of this.lines) {
        line.state = 'run'; this.at = line; this.say = ''; this.tell();
        try { await PARTS[line.key](this, line); line.state = 'ok'; } catch (e) { this.over(e); this.miss(line.name, e); line.state = 'miss'; }
      }
      this.check(); this.say = ''; await index(this); this.check(); this.blob = this.box.end(); this.size = this.blob.size; this.name = '餘溫-' + time.dayKey() + '.zip'; this.state = 'done';
    } catch (e) { if (e !== STOP && !this.dead) { this.state = 'lost'; this.why = e?.message || '打包到一半停了'; } } finally { this.box = null; this.seen.clear(); this.cv = null; this.sleep(); if (this.state !== 'off') this.tell(); }
  }
  /** 網頁裡的小圖。共用一張畫布：手機一次開太多張會被系統收回去 */
  async small(blob, side, { clear = false, square = false } = {}) {
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image(); im.src = url; await im.decode(); const nw = im.naturalWidth, nh = im.naturalHeight, m = Math.min(nw, nh), k = Math.min(1, side / (square ? m : Math.max(nw, nh))), W = Math.max(1, Math.round((square ? m : nw) * k)), H = Math.max(1, Math.round((square ? m : nh) * k));
      const c = (this.cv ||= document.createElement('canvas')), g = c.getContext('2d'); c.width = W; c.height = H; if (!clear) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); } g.imageSmoothingQuality = 'high';
      if (square) g.drawImage(im, (nw - m) / 2, (nh - m) / 2, m, m, 0, 0, W, H); else g.drawImage(im, 0, 0, W, H);
      return { src: c.toDataURL(clear ? 'image/png' : 'image/jpeg', .74), w: W, h: H };
    } catch { return null; } finally { URL.revokeObjectURL(url); }
  }
  /** 原檔放進壓縮檔（有選的話），圖片再做一張小的。回傳 { small, path, mime, size, name } */
  async keep(blob, to, { at, side = 480, name = '' } = {}) {
    const pic = /^image\//.test(blob.type), small = pic ? await this.small(blob, side) : null, dot = dotOf(blob.type, name);
    const put = this.plan.pics ? await this.box.add(to + dot, blob, at) : null; if (put) this.photos++; return { small, path: put, mime: blob.type, size: blob.size, name };
  }
  /** 個人媒體的一個檔案（動態、主頁、名片、周邊）。用在好幾個地方也只放一次；拿不到就記一筆，不擋住其他的 */
  async media(id, to, o) {
    if (this.seen.has(id)) return this.seen.get(id);
    let x = null;
    try {
      let b = (await vault.get('blob', id))?.b;
      if (!b) { const r = await this.ask('media', { p_id: id }), bits = [blobOf(r.data)]; for (let i = 1; i < r.parts; i++) bits.push(blobOf((await this.ask('media', { p_id: id, p_part: i })).data)); b = new Blob(bits, { type: r.mime }); }
      x = await this.keep(b, to, { ...o, name: this.mine.get(id)?.name });
    } catch (e) { this.over(e); this.gone = (this.gone || 0) + 1; }
    this.seen.set(id, x); return x;
  }
  async page(part, to, title, doc, { lead, more, css, n, label = title } = {}) { const at = await this.box.add(to + '.html', [head(title, lead, more, css), ...doc.flush(), TAIL]); this.files.push({ part, path: at, label, n }); }
  json(to, parts) { return this.box.add('原始資料/' + to + '.json', Array.isArray(parts) ? parts : JSON.stringify(parts, null, 1) + '\n'); }
}

/** 網頁裡的一個檔案：圖就是小圖，點了開原檔；其他的寫檔名 */
const show = (x, from, alt = '') => {
  if (!x) return w`<small>這個檔案拿不到了</small>`;
  const body = x.small ? w`<img src="${x.small.src}" width="${x.small.w}" height="${x.small.h}" alt="${alt}" loading="lazy">` : join(x.name || (/^video/.test(x.mime) ? '影片' : /^audio/.test(x.mime) ? '錄音' : '檔案'), bytes(x.size));
  return x.path ? w`<a href="${path(from, x.path)}">${body}</a>` : x.small ? body : w`<span>${body}</span>`;
};
/** 頭像和表情在同一頁會出現很多次：圖只寫一次，放在樣式裡 */
class Faces {
  css = ''; map = new Map();
  constructor(job) { this.job = job; }
  async put(key, img, side, o) { if (!this.map.has(key)) { const s = okImg(img) && /^data:/.test(img) ? await this.job.small(blobOf(img), side, o) : null; this.map.set(key, s && 'i' + this.map.size); if (s) this.css += `.i${this.map.size - 1}{background-image:url(${s.src})}`; } return this.map.get(key); }
  async of(p, cls = 'a') { const c = await this.put('p' + (p.id || nameOf(p)), p.avatar, 88, { square: true }); return w`<i class="${cls} ${c || ''}">${c ? '' : face(nameOf(p))}</i>`; }
  async emo(m) { const t = m.meta || {}, e = sticker(t.id); if (e) return w`<p class="e">${e}</p>`; const c = await this.put('s' + (t.id || m.id), t.img, 240, { clear: true }); return c ? w`<i class="k ${c}" role="img" aria-label="表情"></i>` : w`<p>${t.name || '表情'}</p>`; }
}
const dl = (rows) => { const list = rows.filter(([, v]) => v != null && v !== '' && v !== false); return list.length ? w`<dl>${list.map(([k, v]) => w`<dt>${k}</dt><dd class="t">${v}</dd>`)}</dl>` : null; };
const none = (text) => w`<p class="none">${text}</p>`;
/** 一則卡片（坑單、動態、主頁…）縮成兩行 */
const cardText = (c) => w`<p><b>${join((CARDS[c.t]?.[0] || '卡片') + '：' + (c.title || c.name || ''))}</b></p>${c.sub && w`<p class="s">${c.sub}</p>`}`;

// ---------- 聊天 ----------
async function talk(job, line, r, c) {
  const z = job.plan.sizes.rooms[c.id]; if (!z?.n) return;
  const info = await job.ask('room', { p_room: c.id }), me = pid(), title = c === r ? r.name : r.name + ' ' + c.name, file = clean(title), people = new Map(info.members.map((m) => [m.id, m])), bots = new Map((info.guests || []).map((g) => [g.key, g]));
  const raw = new Raw({ name: title, kind: info.kind, members: info.members.map((m) => ({ id: m.id, name: nameOf(m) })) }); let doc = new Doc(), faces = new Faces(job), after = z.after, prev = null, months = [], from = 0, n = 0, total = 0, book = 1;
  /** 寫完一份。分成好幾份的，目錄上寫每一份是哪幾個月 */
  const close = async (last) => { const many = !last || book > 1, a = n && month(from), b = n && month(prev.at); if (n) await job.page('chats', '聊天/' + file, title + (many ? '（' + book + '）' : ''), doc, { n, css: faces.css, label: many ? title + '，' + a + (a === b ? '' : '到 ' + (a.slice(0, 7) === b.slice(0, 7) ? b.slice(7) : b)) : title, lead: join(time.dayKey(from) === time.dayKey(prev.at) ? time.fullDate(from) : time.fullDate(from) + '到 ' + time.fullDate(prev.at), num(n) + ' 則'), more: months.length > 1 && w`<nav class="mon">${months.map(([y, m], i) => w`${y !== months[i - 1]?.[0] && w`<b>${y}</b>`}<a href="#m${y}-${m}">${m} 月</a>`)}</nav>` }); doc = new Doc(); faces = new Faces(job); months = []; n = 0; book++; prev = null; };
  const inner = async (m) => {
    const t = m.meta || {}, at = '聊天/' + file + '.html';
    if (m.kind === 'sticker') { const el = await faces.emo(m); m.meta = { ...t, img: undefined }; return { bare: true, el }; }   // 同一張會貼很多次，原始資料裡只留名字
    if (m.kind === 'image' || m.kind === 'asset') {
      const pic = m.kind === 'image' || /^image\//.test(t.mime), name = t.secs ? '語音 ' + time.track(t.secs) : t.name; let x = null;
      try { x = m.kind === 'image' ? await job.keep(blobOf(t.img), '照片/聊天/' + file + '/' + clock(m.at), { at: m.at }) : pic || job.plan.pics ? await job.keep(await job.ask('asset', { p_id: m.id }).then((a) => blobOf(a.data, a.mime || t.mime)), (pic ? '照片' : '檔案') + '/聊天/' + file + '/' + (pic ? clock(m.at) : t.secs ? clock(m.at) + ' 語音' : clean((t.name || '檔案').replace(/\.[a-z0-9]{1,5}$/i, ''), 60)), { at: m.at, name }) : { mime: t.mime || '', size: t.size, name }; } catch (e) { job.over(e); job.gone = (job.gone || 0) + 1; }
      if (x?.path) m.meta = { ...t, img: undefined, file: x.path }; else if (t.img) m.meta = { ...t, img: undefined };
      return { bare: !!x?.small, el: w`${show(x, at)}${m.body && w`<p class="t">${say(m.body)}</p>`}` };
    }
    if (m.kind === 'voice') return { el: w`<p class="t">${say(m.body)}</p><p class="s">語音${t.dur ? ' ' + time.track(t.dur) : ''}</p>` };
    if (m.kind === 'redpacket' || m.kind === 'transfer') return { el: w`<p>${join((m.kind === 'transfer' ? '轉帳 ' : '紅包 ') + num((t.amount || 0) / 10) + ' 虹幣', t.to_name && '給' + t.to_name, t.note)}</p>` };
    if (m.kind === 'card' && t.card) return { el: cardText(t.card) };
    if (m.kind === 'activity') return { el: w`<p>${join(APPS[t.app]?.name, m.body.replace(/^\[[^\]]*\]\s*/, '') || kindName(t.app, t.kind))}</p>` };
    return { el: w`<p class="t">${say(m.body || '［訊息］')}</p>` };
  };
  for (let more = true; more;) {
    const p = await job.ask('messages', { p_room: c.id, p_after: after, p_limit: 100 });
    for (const m of p.messages) {
      const d = time.dayKey(m.at), fresh = !prev || time.dayKey(prev.at) !== d, [y, mo] = d.split('-').map(Number), mine = m.sender === me && m.kind !== 'bot'; from = n ? from : m.at; n++; total++; line.done++;
      if (fresh) { const top = months.at(-1), first = !top || top[0] !== y || top[1] !== mo; if (first) months.push([y, mo]); doc.add(w`<h2 class="d"${first && w` id="m${y}-${mo}"`}>${time.fullDate(m.at)} ${time.weekday(m.at)}</h2>`); }
      if (m.kind === 'system') doc.add(w`<p class="y">${m.body}</p>`);
      else if (!m.recalled) {   // 撤回的那一則不寫，後面跟著一行「撤回了一則訊息」，跟聊天室裡一樣
        const who = m.kind === 'bot' ? { ...bots.get(m.meta?.key), id: 'bot' + (m.meta?.key || ''), nick: m.meta?.name || '角色' } : people.get(m.sender) || { id: m.sender || 'gone', nick: m.sender ? '群友' : '已離開的成員' }, run = !fresh && prev.kind !== 'system' && !prev.recalled && prev.who === who.id && Date.parse(m.at) - Date.parse(prev.at) < 5 * 60e3, { el, bare } = await inner(m);
        doc.add(w`<div class="m${mine && ' me'}${!run && ' n'}">${!run && !mine && [await faces.of(who), w`<p class="w">${nameOf(who)}${m.kind === 'bot' && '（AI）'}</p>`]}<div class="x"><div class="b${bare && ' bare'}">${m.ref && w`<p class="q">${nameOf(people.get(m.ref.sender) || { nick: m.ref.name })}：${m.ref.text}</p>`}${el}</div><time>${time.clock(m.at)}${m.edited && ' 改過'}</time></div>${m.reactions?.length > 0 && w`<p class="r">${m.reactions.map((x) => x.emoji + (x.n > 1 ? ' ' + x.n : '')).join('　')}</p>`}</div>\n`);
        m.who = who.id;
      }
      prev = m; const { who, cid, room, ...slim } = m; void who; void cid; void room; raw.item(slim);
    }
    after = p.messages.at(-1)?.id ?? after; more = p.more && p.messages.length > 0; if (prev) job.say = '「' + title + '」' + month(prev.at); job.tell(); if (more && (doc.size > SPLIT || n >= MANY)) await close(false);
  }
  await close(true); if (total) await job.json('聊天/' + file, raw.end());
}

const WHO = { all: '所有人', friends: '好友', tags: '有這些標籤的好友', except: '沒有這些標籤的好友', me: '只有自己' };
const PARTS = {
  async people(job, line) {
    const r = await job.ask('contacts', { p_known: {} }), { days } = await job.ask('days'), faces = new Faces(job), doc = new Doc(), from = await import('../person.mjs').then((m) => m.sourceText, () => () => ''), by = new Map(r.friends.map((f) => [f.id, f])), tags = new Map(r.tags.map((t) => [t.id, t.name])), boxes = new Map(r.folders.map((f) => [f.id, f.name]));
    for (const f of r.friends) {
      const other = nameOf(f) !== f.nickname && '暱稱 ' + f.nickname, tag = f.tags.map((t) => tags.get(t)).filter(Boolean);
      doc.add(w`<div class="who">${await faces.of(f)}<div><h3>${nameOf(f)}</h3>${(other || f.handle) && w`<p class="s">${join(other, f.handle && '虹信號 ' + f.handle)}</p>`}<p class="s">${join(time.fullDate(f.since) + '成為好友', from(f.source), boxes.get(f.folder) && '放在「' + boxes.get(f.folder) + '」')}</p>${tag.length > 0 && w`<p class="s">標籤：${tag.join('、')}</p>`}${f.memo && w`<p class="t">${say(f.memo)}</p>`}</div></div>\n`); line.done++;
    }
    if (!r.friends.length) doc.add(none('還沒有好友。'));
    if (r.tags.length) { doc.add(w`<h2>標籤</h2>`); for (const t of r.tags) { doc.add(w`<div class="p"><h3>${t.name}</h3><p>${r.friends.filter((f) => f.tags.includes(t.id)).map(nameOf).join('、') || '還沒有人'}</p></div>`); } }
    if (days.length) { doc.add(w`<h2>記得的日子</h2>`); for (const d of days) { doc.add(w`<div class="p"><h3>${d.title}</h3><p class="s">${join(time.fullDate(time.fromKey(d.day)) + (d.yearly ? '，每年' : ''), by.has(d.friend) && '跟' + nameOf(by.get(d.friend)))}</p>${d.body && w`<p class="t">${say(d.body)}</p>`}</div>`); } }
    await job.page('people', '好友', '好友', doc, { lead: r.friends.length + ' 位', css: faces.css, n: r.friends.length }); const bare = ({ avatar, face: _, ...f }) => { void avatar; void _; return f; };
    await job.json('好友', { me: bare(r.me || {}), friends: r.friends.map(bare), tags: r.tags, folders: r.folders, days });
  },

  async chats(job, line) {
    for (const r of job.plan.rooms) for (const c of [r, ...r.channels]) try { await talk(job, line, r, c); } catch (e) { job.over(e); job.miss('「' + (c === r ? r.name : r.name + ' ' + c.name) + '」的聊天', e); }
  },

  async moments(job, line) {
    const doc = new Doc(), raw = new Raw({ kind: 'moments' }), mood = await import('../person.mjs').then((m) => m.moodText, () => (m) => m.text || ''), me = pid(), people = {}, file = '動態.html'; let before = null, n = 0, year = 0;
    do {
      const r = await job.ask('moments', { p_opts: { user: me, limit: 30, ...(before && { before }) }, p_known: {} }); Object.assign(people, r.people);
      for (const p of r.posts) {
        const at = '照片/動態/' + clock(p.at).slice(0, 10), who = (id) => (id === me ? '我' : nameOf(people[id] || { nick: '一位朋友' })), pics = [];
        for (const x of p.photos || []) pics.push(show(await job.media(x.id, at, { at: p.at }), file, x.alt));
        if (p.video) pics.push(show(await job.media(p.video.id, at, { at: p.at }), file)); if (p.voice) pics.push(show(await job.media(p.voice.id, at + ' 錄音', { at: p.at }), file));
        if (p.talks > (p.said?.length || 0)) try { let said = await job.ask('moment', { p_id: p.id }); Object.assign(people, said.people); said = said.post.said || []; for (let more = p.talks > said.length; more && said.length;) { const old = await job.ask('moment_talk', { p_id: p.id, p_before: said[0].n }); Object.assign(people, old.people); said = [...old.said, ...said]; more = old.said.length >= 40; } p.said = said; } catch (e) { job.over(e); }
        const d = new Date(p.at), one = pics.length === 1; if (d.getFullYear() !== year) { year = d.getFullYear(); doc.add(w`<h2>${year}</h2>`); }
        const note = join(p.place, p.tagged?.length > 0 && '跟' + p.tagged.map((x) => who(x.id)).join('、') + '一起', p.topics?.map((t) => '#' + t).join(' '), p.who !== 'friends' && '給' + (WHO[p.who] || '好友') + '看', p.state === 'later' && '還沒到發布時間');
        doc.add(w`<article class="post"><div class="dt"><b>${d.getDate()}</b>${d.getMonth() + 1} 月<br>${time.clock(d)}</div><div>${p.mood && w`<p>${mood(p.mood)}</p>`}${p.anon && w`<p class="c">匿名提問：${p.anon.ask}</p>`}${p.text && w`<p class="t">${say(p.text)}</p>`}${pics.length > 0 && w`<div class="g${one && ' one'}">${pics}</div>`}${p.card && w`<div class="c">${cardText(p.card)}</div>`}${p.poll && w`<ul class="c">${p.poll.options.map((o, i) => w`<li>${o}${p.poll.sums && '，' + p.poll.sums[i] + ' 票'}</li>`)}</ul>`}${note && w`<p class="s">${note}</p>`}${p.reacts?.length > 0 && w`<p class="s">回應的人：${[...new Set(p.reacts.flatMap((x) => x.who || []))].map(who).join('、')}</p>`}${p.said?.length > 0 && w`<ul class="c">${p.said.map((c) => w`<li><b>${who(c.who)}</b>${c.to && ' 回覆 ' + who(c.to)}：${say(c.text)}</li>`)}</ul>`}</div></article>\n`);
        raw.item({ ...p, said: p.said?.map((c) => ({ ...c, name: who(c.who) })) }); n++; line.done++;
      }
      before = r.next; if (r.posts.length) job.say = '動態，' + month(r.posts.at(-1).at); job.tell();
    } while (before);
    if (!n) doc.add(none('還沒有發過動態。')); await job.page('moments', '動態', '動態', doc, { lead: num(n) + ' 則', n }); await job.json('動態', raw.end());
  },

  async cards(job, line) {
    const { cards } = await job.ask('cards'), doc = new Doc(), kept = [], { purposeOf } = await import('../../profile/cards/words.mjs').catch(() => ({ purposeOf: () => ({ name: '' }) })), file = '名片.html', WEEK = '日一二三四五六';
    const value = (f) => (Array.isArray(f.v) ? (f.k === 'rows' ? f.v.map((r) => r.join('　')).join('\n') : f.v.join('、')) : f.k === 'bar' ? `${f.v.t} ${f.v.n}${f.v.of ? '／' + f.v.of : ''} ${f.v.u}`.trim() : f.k === 'when' ? [...f.v.d].map((x, i) => x === '1' && WEEK[i]).filter(Boolean).join('、') + ` ${two(f.v.a)}:00 到 ${two(f.v.b % 24)}:00` : f.k === 'link' ? say(join(f.v.t, f.v.u)) : say(f.v));
    const draw = async (c, more) => w`<article class="o">${c.photo && w`<div class="g one">${show(await job.media(c.photo, '照片/名片/' + clean(c.title), { at: c.at }), file)}</div>`}<div><h3>${c.title || '未命名'}${c.alt && w` <small>${c.alt}</small>`}</h3><p class="s">${join(purposeOf(c.purpose).name, more)}</p></div>${c.line && w`<p class="t">${say(c.line)}</p>`}${dl((c.fields || []).map((f) => [f.l, value(f)]))}</article>\n`;
    for (const c of cards) { doc.add(await draw(c, '給' + (WHO[c.who] || '好友') + '看')); line.done++; job.tell(); }
    if (!cards.length) doc.add(none('還沒有做過名片。'));
    for (let before = null, more = true; more;) { const r = await job.ask('kept', { p_before: before }); if (r.cards.length && !kept.length) doc.add(w`<h2>收藏的名片</h2>`); for (const k of r.cards) { kept.push(k); const note = join(k.by && k.by + '的', time.fullDate(k.at) + '收藏', k.folder && '放在「' + k.folder + '」'); doc.add(k.card ? await draw(k.card, note) : w`<article class="o"><h3>${k.name || '名片'}</h3><p class="s">${join('對方收起來了', note)}</p></article>`, k.note ? w`<p class="c t">${say(k.note)}</p>` : ''); line.done++; } before = r.cards.at(-1)?.n; more = r.more && !!before; job.tell(); }
    await job.page('cards', '名片', '名片', doc, { lead: join(cards.length + ' 張', kept.length > 0 && '收藏了 ' + kept.length + ' 張'), n: cards.length + kept.length }); await job.json('名片', { cards, kept });
  },

  async home(job, line) {
    const r = await job.ask('home', { p_user: null, p_known: {} }), { factName, factText } = await import('../../profile/home/page.mjs').catch(() => ({ factName: (f) => f.t || '', factText: (f) => f.v })), doc = new Doc(), file = '主頁.html', to = (n) => '照片/主頁/' + n, book = [], people = {}, gifts = []; line.done++;
    if (r.cover?.id) doc.add(w`<div class="g one" style="margin-top:28px">${show(await job.media(r.cover.id, to('封面'), { side: 900 }), file)}</div>`);
    if (r.facts?.length) doc.add(w`<div class="o" style="border:0">${dl(r.facts.map((f) => [factName(f), factText(f)]))}</div>`);
    for (const b of r.blocks || []) {
      const d = b.data || {}, list = d.items || []; if (!b.data) continue; const out = [];
      if (b.type === 'photos') { const g = []; for (const x of list) g.push(w`<div>${show(await job.media(x.id, to('照片')), file, x.cap)}${x.cap && w`<small>${x.cap}</small>`}</div>`); out.push(w`<div class="g">${g}</div>`); }
      else if (b.type === 'dates') out.push(dl(list.map((x) => [x.t, join(x.d && time.fullDate(time.fromKey(x.d)), x.y && '每年')])));
      else if (b.type === 'now') for (const x of list) out.push(w`<div class="f">${x.img && (await job.media(x.img, to(clean(x.t))))?.small && w`<img src="${job.seen.get(x.img).small.src}" alt="">`}<div><h3>${x.t}</h3><p class="s">${join({ watch: '在看', listen: '在聽', play: '在玩', read: '在讀' }[x.k], x.by)}</p></div></div>`);
      else if (b.type === 'links') out.push(w`<ul>${list.map((x) => w`<li>${x.t} ${say(x.u)}</li>`)}</ul>`);
      else if (d.text) out.push(w`<p class="t${d.look === 'quote' && ' c'}">${say(d.text)}${d.by && '\n——' + d.by}</p>`);
      if (out.length) doc.add(w`<h2>${b.title || { text: '文字', photos: '照片', dates: '日子', now: '正在', links: '連結' }[b.type] || '內容'}</h2>${out}`);
    }
    for (let before = null, more = true; more;) { const g = await job.ask('guestbook', { p_user: null, p_before: before, p_known: {} }); for (const p of g.people || []) people[p.id] = p; for (const x of [...(g.pinned || []), ...(g.notes || [])]) { if (!book.length) doc.add(w`<h2>留言板</h2>`); const who = x.by === pid() ? '我' : nameOf(people[x.by]); book.push({ ...x, name: who }); doc.add(w`<div class="p"><p class="s"><b>${who}</b>，${time.fullDate(x.at)}${x.secret && '，悄悄話'}</p><p class="t">${say(x.body)}</p>${x.photo && show(await job.media(x.photo, to('留言 ' + clean(who))), file)}${x.reply && w`<p class="c">我回：${say(x.reply)}</p>`}</div>`); line.done++; } before = g.notes?.at(-1)?.id; more = g.more && !!before; job.tell(); }
    try { for (const part of ['', 'hidden']) for (let before = null, more = true; more;) { const g = await job.ask('gifts', { p_user: null, p_before: before, p_limit: 60, p_part: part }); for (const x of g.items || []) { if (!gifts.length) doc.add(w`<h2>收到的禮物</h2>`); const full = (await maybe(job.ask('gift', { p_id: x.id }), {})).gift || x; gifts.push(full); doc.add(w`<div class="p"><h3>${full.name || '禮物'}</h3><p class="s">${join((full.from?.name || '一位朋友') + '送的', time.fullDate(full.at))}</p>${full.note && w`<p class="t">${say(full.note)}</p>`}</div>`); line.done++; } before = g.next; more = !!before; job.tell(); } } catch (e) { job.over(e); if (e.code !== 'MISSING') job.miss('收到的禮物', e); }
    await job.page('home', '主頁', '主頁和留言', doc, { n: book.length + gifts.length, lead: join(r.person?.sign, book.length > 0 && book.length + ' 張留言', gifts.length > 0 && gifts.length + ' 份禮物') }); await job.json('主頁', { home: r, guestbook: book, gifts });
  },

  async den(job, line) {
    const B = await import('../../den/lib/base.mjs').catch(() => ({ stateName: (s) => s, kindName: () => '作品', UNITS: [] })), money = await import('../../den/goods/money.mjs').then((m) => m.money, () => (n) => n), typeName = await import('../../den/goods/things.mjs').then((m) => m.typeName, () => () => '周邊'), units = new Map(B.UNITS), row = (cover, title, sub, right, more) => w`<div class="f">${cover?.small && w`<img src="${cover.small.src}" alt="">`}<div><h3>${title}</h3>${sub && w`<p class="s">${sub}</p>`}${more}</div>${right && w`<b>${right}</b>`}</div>\n`;
    const part = async (title, fn) => { try { await fn(); } catch (e) { job.over(e); if (e.code !== 'MISSING') job.miss(title, e); } };
    await part('坑單', async () => {
      const works = [], doc = new Doc(), full = []; for (let since = 0, more = true, all = false; more;) { const r = await job.ask('works', { p_since: since, p_all: all }); works.push(...r.works.filter((x) => !x.gone)); more = r.more; since = r.rev; all = true; }
      for (const [s, label] of [['doing', '正在看'], ['done', '看完'], ['want', '想看'], ['hold', '擱置'], ['drop', '棄坑']]) {
        const list = works.filter((x) => x.state === s); if (!list.length) continue; doc.add(w`<h2>${label} <small>${list.length}</small></h2>`);
        for (const x of list) {
          const unit = x.unit === 'custom' ? x.unit_name || '' : units.get(x.unit) || '集', got = x.progress > 0 && (s === 'doing' || s === 'hold' || s === 'drop') && (x.unit === 'hour' ? `${x.progress} 小時` : `第 ${x.progress}${x.total ? '／' + x.total : ''} ${unit}`), cover = x.cover && await job.media(x.cover, '照片/坑單/' + clean(x.title), { side: 200 });
          let notes = []; if (x.notes) try { notes = (await job.ask('work', { p_id: x.id })).notes; } catch (e) { job.over(e); } full.push({ ...x, notes });
          doc.add(row(cover, x.title, join(B.kindName(x.kind), x.year, x.creator, got, x.finished && x.finished.replace(/-/g, '.') + ' 完成', x.again > 0 && '重看 ' + x.again + ' 次'), x.rating > 0 && (x.rating / 2).toFixed(1), w`${x.say && w`<p class="t">${say(x.say)}</p>`}${notes.map((n) => w`<p class="c t">${n.day && n.day + ' '}${say(n.body)}</p>`)}`)); line.done++;
        }
        job.say = '坑單'; job.tell();
      }
      const lists = []; for (const l of (await job.ask('lists', { p_user: null })).lists) { const one = await job.ask('list', { p_id: l.id }); lists.push(one); doc.add(w`<h2>${l.title}</h2>${l.intro && w`<p class="t">${say(l.intro)}</p>`}<ul>${one.items.map((x) => w`<li class="p"><b>${x.title}</b> <small>${join(B.kindName(x.kind), x.year)}</small>${x.line && w`<br>${say(x.line)}`}</li>`)}</ul>`); line.done++; }
      if (!works.length && !lists.length) return; await job.page('den', '坑單', '坑單', doc, { lead: join(works.length + ' 部', lists.length > 0 && lists.length + ' 張清單'), n: works.length }); await job.json('坑單', { works: full, lists });
    });
    await part('周邊', async () => {
      const rows = [], doc = new Doc(); for (let since = 0, more = true, next = false; more;) { const r = await job.ask('goods_sync', { p_since: since, p_zone: null, p_more: next }); rows.push(...r.rows.filter((x) => !x.gone)); more = r.more; since = r.rev; next = true; }
      const of = (t) => rows.filter((x) => x.t === t), oshi = of('oshi'), goods = of('goods'), who = new Map(oshi.map((o) => [o.id, o.name])), pages = [];
      for (const o of oshi) {
        const pics = []; for (const id of [...new Set([o.cover, ...(o.photos || [])].filter(Boolean))]) pics.push(show(await job.media(id, '照片/推角/' + clean(o.name)), '周邊.html', o.name));
        doc.add(w`<article class="o"><div><h3>${o.name}${o.alt && w` <small>${o.alt}</small>`}</h3><p class="s">${join(o.work, o.since && time.fullDate(time.fromKey(o.since)) + '入坑')}</p></div>${pics.length > 0 && w`<div class="g${pics.length === 1 && ' one'}">${pics}</div>`}${o.why && w`<p class="t">${say(o.why)}</p>`}${(o.quotes || []).map((q) => w`<p class="c">${q.t || q}${q.from && w`<br><small>${q.from}</small>`}</p>`)}${of('note').filter((n) => n.oshi === o.id).map((n) => w`<p class="s">${join(n.day && time.fullDate(time.fromKey(n.day)), n.title, n.place)}${n.note && w`<br>${say(n.note)}`}</p>`)}</article>\n`); line.done++; job.say = '推角，' + o.name; job.tell();
      }
      if (goods.length) doc.add(w`<h2>周邊 <small>${goods.length}</small></h2><div class="h">`);
      for (const g of goods) { const pics = []; for (const id of g.photos || []) pics.push(await job.media(id, '照片/周邊/' + clean(g.name), { side: 360 })); doc.add(w`<div>${pics.find((x) => x?.small) && show(pics.find((x) => x?.small), '周邊.html', g.name)}<h3>${g.name}</h3><p class="s">${join(typeName(g.type), who.get(g.oshi) || g.chara, g.work)}</p><p class="s">${join({ pre: '預購中', way: '在路上', want: '想要', sell: '想出' }[g.state], g.qty > 1 && g.qty + ' 件', g.price != null && String(money(g.price, g.cur)), g.shop, g.bought && g.bought.replace(/-/g, '.'))}</p>${g.note && w`<p class="t">${say(g.note)}</p>`}</div>\n`); line.done++; job.say = '周邊，' + g.name; job.tell(); }
      if (goods.length) doc.add('</div>');
      for (const v of of('page')) { const full = await job.ask('vault_one', { p_id: v.id }).catch((e) => { job.over(e); return v; }); pages.push(full); if (pages.length === 1) doc.add(w`<h2>收藏冊</h2>`); doc.add(w`<article class="o"><h3>${v.title || '未命名'}</h3><p class="s">${join({ bag: '痛包', shelf: '書櫃', ticket: '票根簿', stamp: '郵票冊' }[v.kind], v.n && v.n + ' 件')}</p>${v.cover && w`<div class="g one">${show(await job.media(v.cover, '照片/收藏冊/' + clean(v.title)), '周邊.html')}</div>`}${words(full.body?.items || []).length > 0 && w`<p class="t s">${words(full.body.items).join('\n')}</p>`}</article>`); line.done++; }
      if (!rows.length) return; await job.page('den', '周邊', '推角和周邊', doc, { lead: join(oshi.length > 0 && oshi.length + ' 位', goods.length > 0 && goods.length + ' 件'), n: goods.length }); await job.json('周邊', { oshi, notes: of('note'), sets: of('suite'), goods, pages });
    });
    await part('收藏', async () => {
      const favs = [], doc = new Doc(), marks = [], at = '收藏.html';
      for (let before = null, more = true; more;) {
        const r = await job.ask('favs', { p_opts: {}, p_before: before });
        for (const f of r.favs) {
          const t = f.meta || {}, pic = f.kind === 'image' || f.sort === 'image'; let x = null;
          if (f.has && (pic || job.plan.pics)) try { const d = await job.ask('fav_file', { p_id: f.id }); x = await job.keep(blobOf(d.data, /^data:/.test(d.data) ? '' : t.mime || (pic ? 'image/jpeg' : '')), (pic ? '照片' : '檔案') + '/收藏/' + (pic ? clock(f.said) : clean((t.name || '檔案').replace(/\.[a-z0-9]{1,5}$/i, ''), 60)), { at: f.said, name: t.name }); } catch (e) { job.over(e); job.gone = (job.gone || 0) + 1; }
          const inside = f.kind === 'card' && t.card ? cardText(t.card) : f.kind === 'sticker' ? w`<p>${sticker(t.id) || '表情'}</p>` : x ? show(x, at) : w`<p class="t">${say(f.body || t.name || '')}</p>`;
          doc.add(w`<div class="p">${inside}<p class="s">${join(f.by, f.place, time.fullDate(f.said))}</p>${f.note && w`<p class="c t">${say(f.note)}</p>`}${f.tags?.length > 0 && w`<p class="s">${f.tags.map((x) => '#' + x).join(' ')}</p>`}</div>\n`); favs.push({ ...f, file: x?.path || undefined }); line.done++;
        }
        before = r.favs.at(-1)?.at; more = r.more && !!before; job.say = '收藏'; job.tell();
      }
      if (job.plan.sizes.n.marks) for (const r of job.plan.all) for (const c of [r, ...r.channels]) { const got = (await job.ask('bookmarks', { p_room: c.id }).catch((e) => { job.over(e); return { marks: [] }; })).marks; if (!got.length) continue; if (!marks.length) doc.add(w`<h2>書籤</h2>`); doc.add(w`<h3 style="margin:20px 0 10px">${c === r ? r.name : r.name + ' ' + c.name}</h3>`); for (const m of got) { marks.push({ ...m, room: c.id }); doc.add(w`<div class="p">${m.label && w`<b>${m.label}</b>`}<p class="t">${m.text}</p><p class="s">${join(m.by, time.fullDate(m.said))}</p></div>`); line.done++; } }
      if (!favs.length && !marks.length) return; await job.page('den', '收藏', '收藏和書籤', doc, { lead: join(favs.length > 0 && favs.length + ' 則收藏', marks.length > 0 && marks.length + ' 個書籤'), n: favs.length + marks.length }); await job.json('收藏', { favs, marks });
    });
  },

  async mini(job, line) {
    for (const r of job.plan.all) {
      if (!job.plan.sizes.mini[r.id]) continue;
      try {
        const info = await job.ask('room', { p_room: r.id }), names = new Map(info.members.map((m) => [m.id, m.me ? '我' : nameOf(m)])), items = [], file = clean(r.name), at = '小程式/' + file + '.html', doc = new Doc(); job.say = r.name + '的小程式';
        for (let since = 0, more = true; more;) { const p = await job.ask('mini', { p_room: r.id, p_app: null, p_since: since }); items.push(...p.items.filter((x) => !x.gone)); more = p.more; since = p.rev; job.tell(); }
        const ids = new Set([...items.map((x) => x.id), ...names.keys(), r.id]), kids = new Map(); for (const x of items) { const k = ids.has(x.parent) ? x.parent : ''; kids.set(k, [...(kids.get(k) || []), x]); }
        const files = async (x) => { const out = []; for (const id of new Set(JSON.stringify([x.data, x.body]).match(IDS) || [])) { if (ids.has(id)) continue; if (!job.seen.has(id)) { let got = null; try { const b = await job.ask('mini_blob', { p_id: id }); got = await job.keep(blobOf(b.data, b.mime), '照片/小程式/' + file + '/' + clean(b.name.replace(/\.[a-z0-9]{1,5}$/i, '') || APPS[x.app]?.name), { at: x.made, name: b.name }); } catch (e) { job.over(e); } job.seen.set(id, got); } if (job.seen.get(id)) out.push(job.seen.get(id)); } return out; };
        let quiet = 0;
        const draw = async (x, depth) => {
          const got = await files(x), pics = got.filter((g) => g.small), text = words(x.data).filter((s) => s !== x.title && s !== x.body && !x.body?.includes(s)), said = (Array.isArray(x.marks) ? x.marks : []).map((m) => [names.get(m.p) || '已離開的成員', words(m.v).join('，')]).filter(([, t]) => t), below = []; for (const k of kids.get(x.id) || []) below.push(await draw(k, depth + 1)); line.done++;
          if (!x.title && !x.body && !text.length && !got.length && !said.length && !below.some(Boolean)) { if (!x.sealed) quiet++; return x.sealed ? w`<div class="p"><p class="s">${join(kindName(x.app, x.kind), '還沒打開', x.opens && time.fullDate(x.opens) + '才能看')}</p></div>` : null; }
          return w`<div class="p">${x.title && w`<h3>${x.title}</h3>`}${x.body && w`<p class="t">${say(x.body.length > 20000 ? x.body.slice(0, 20000) + '…（全文在原始資料裡）' : x.body)}</p>`}${text.length > 0 && w`<p class="t">${say(text.join('\n'))}</p>`}${pics.length > 0 && w`<div class="g${pics.length === 1 && ' one'}">${(pics.length > 1 && pics[0].small.w === pics[1].small.w && pics[0].small.h === pics[1].small.h && pics.length === 2 ? pics.slice(0, 1) : pics).map((g) => show(g, at))}</div>`}${got.filter((g) => !g.small).map((g) => w`<p>${show(g, at)}</p>`)}${said.map(([n, t]) => w`<p class="s">${n}：${t}</p>`)}<p class="s">${join(depth === 0 && kindName(x.app, x.kind), names.get(x.author) || '已離開的成員', time.fullDate(x.made), x.due && '時間 ' + time.fullDate(x.due) + ' ' + time.clock(x.due))}</p>${below}</div>\n`;
        };
        for (const [app, a] of Object.entries(APPS)) { const list = (kids.get('') || []).filter((x) => x.app === app); if (!list.length) continue; const out = []; for (const x of list) out.push(await draw(x, 0)); if (out.some(Boolean)) doc.add(w`<h2>${a.name}</h2>${out}`); job.tell(); }
        if (quiet) doc.add(none(`還有 ${quiet} 筆沒有文字的紀錄（例如畫的筆畫、田裡的格子），放在原始資料裡。`));
        await job.page('mini', '小程式/' + file, r.name + '的小程式', doc, { lead: items.length + ' 筆', n: items.length, label: r.name }); await job.json('小程式/' + file, { room: r.name, people: Object.fromEntries(names), items });
      } catch (e) { job.over(e); job.miss('「' + r.name + '」的小程式', e); }
    }
  }
};

/** 第一頁：裝了什麼、哪幾樣沒有裝到 */
async function index(job) {
  const doc = new Doc(), row = (l, r) => w`<div class="l">${l}<i></i><b>${num(r)}</b></div>`;
  if (job.gone) job.lack.push({ what: job.gone + ' 個檔案', why: '已經刪掉了，或是沒有讀到' });
  doc.add(w`<ul class="slip">`);
  for (const l of job.lines) {
    const files = job.files.filter((f) => f.part === l.key); if (!files.length) continue; const one = files.length === 1 && l.key !== 'chats' && l.key !== 'mini';
    doc.add(w`<li>${row(one ? w`<a href="${path('', files[0].path)}">${l.name}</a>` : w`<span>${l.name}</span>`, l.done)}${!one && w`<div class="in">${files.map((f) => row(w`<a href="${path('', f.path)}">${f.label}</a>`, f.n))}</div>`}</li>`);
  }
  if (job.photos) doc.add(w`<li>${row(w`<span>照片和檔案的原檔</span>`, job.photos)}<p class="s">在「照片」和「檔案」資料夾，照日期取名</p></li>`);
  doc.add(w`</ul>`);
  if (job.lack.length) doc.add(w`<h2>沒有裝到的</h2><ul>${job.lack.map((x) => w`<li class="p"><b>${x.what}</b><br><small>${x.why}</small></li>`)}</ul>`);
  doc.add(w`<h2>怎麼看</h2><p>點上面的名字就會打開。手機上點了沒反應的話，直接去資料夾打開那一份。</p><p style="margin-top:12px">「原始資料」是給程式讀的，欄位最完整。角色、設定和雲端存檔不在這裡，要從「帳號與安全」另外備份。</p><h2>收好它</h2><p>檔案沒有加密，拿到的人都打得開，裡面也有朋友說的話。</p>`);
  await job.page('', '先看這裡', (me()?.nickname || '我') + '的餘溫', doc, { lead: time.fullDate(Date.now()) + '打包' });
}
