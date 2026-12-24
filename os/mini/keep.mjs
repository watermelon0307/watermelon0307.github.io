// 共同記憶、交換日記、時間膠囊共用的小東西：草稿、還沒上傳的照片、印章、幾個日期的說法。
import { h, svg, icon, pic, btn, face, time } from '../social/kit.mjs';
import { prefs, uid } from '../social/net.mjs';
import { vault, pickPhotos, blobURL, putBlob } from '../social/media.mjs';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DIGIT = '零一二三四五六七八九';
/** 九、十二、二十三；超過 99 用數字。後面有單位就一起給：zh(2, '封信') 是「兩封信」 */
export const zh = (n, unit) => { const t = n < 0 || n > 99 || n % 1 ? String(n) : n < 10 ? DIGIT[n] : (n < 20 ? '' : DIGIT[Math.floor(n / 10)]) + '十' + (n % 10 ? DIGIT[n % 10] : ''); return unit === undefined ? t : n === 2 ? '兩' + unit : (/\d/.test(t) ? ` ${t} ` : t) + unit; };
/** 私聊已經不是好友：只能看 */
export const frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;
/** 我、小藍、已離開的成員 */
export const called = (app, id) => (id && id === app.me ? '我' : app.room.nameOf(id));
const LAT = /[A-Za-z0-9\u00C0-\u024F]/, HAN = /[\u3400-\u9fff]/, glue = (a, b) => (a && b && ((LAT.test(a.at(-1)) && HAN.test(b[0])) || (HAN.test(a.at(-1)) && LAT.test(b[0]))) ? a + ' ' + b : a + b);
/** say`等${名字}點頭`：英文名字、數字跟中文之間自己空一格 */
export const say = (s, ...v) => s.reduce((out, t, i) => (i ? glue(glue(out, String(v[i - 1] ?? '')), t) : t), '');
/** 小藍、阿哲和 Mina；太多人就「小藍、阿哲、Mina 等 12 個人」 */
export const join = (names, max = 50) => (names.length > max ? say`${names.slice(0, max).join('、')}等 ${names.length} 個人` : names.length < 2 ? names[0] || '' : say`${names.slice(0, -1).join('、')}和${names.at(-1)}`);

/** 等小藍和阿哲點頭；人多就「還差 5 個人點頭」 */
export const awaits = (names, what = '點頭') => (names.length > 2 ? say`還差 ${names.length} 個人${what}` : say`等${join(names)}${what}`);

// ---------- 草稿 ----------
// 兩份：這台裝置放完整的（含還沒上傳的照片），文字另外跟著帳號走，換一台還在。prefs 一份最多 32 KB，長文章切開放。
const CUT = 8000;
export function draft(name) {
  const key = 'draft:' + name, box = 'keep:' + uid() + ':' + key; let timer = 0, dirty = null;
  const send = (v) => {
    const { shots, voice, body = '', ...rest } = v, chars = [...body], n = Math.max(1, Math.ceil(chars.length / CUT));
    prefs.set(key, { ...rest, body: chars.slice(0, CUT).join(''), n, left: (shots || []).filter((s) => !s.id).length + (voice?.data ? 1 : 0) }, 1800);
    for (let i = 1; i < Math.max(n, 2); i++) { const part = chars.slice(i * CUT, (i + 1) * CUT).join(''); if (part || prefs.peek(key + ':' + i)) prefs.set(key + ':' + i, part || null, 1800); }
  };
  const flush = () => { clearTimeout(timer); timer = 0; if (!dirty) return; const v = dirty; dirty = null; vault.set('kv', box, v); send(v); };
  const hidden = () => { if (document.hidden) flush(); };
  document.addEventListener('visibilitychange', hidden);
  return {
    /** 上次寫到一半的；left＝有幾個檔案留在另一台裝置 */
    async load() {
      const near = await vault.get('kv', box), far = await Promise.race([prefs.get(key), wait(2500).then(() => prefs.peek(key))]);
      if (near && (!far || near.at >= far.at)) return { ...near, left: 0 };
      if (!far) return null;
      let body = far.body || ''; for (let i = 1; i < (far.n || 1); i++) body += prefs.peek(key + ':' + i) || '';
      return { ...far, body, shots: [], voice: null };
    },
    save(v) { dirty = { ...v, at: Date.now() }; clearTimeout(timer); timer = setTimeout(flush, 700); },
    flush, stop() { flush(); document.removeEventListener('visibilitychange', hidden); },
    clear() { clearTimeout(timer); dirty = null; vault.del('kv', box); prefs.set(key, null, 50); for (let i = 1; i < 3; i++) if (prefs.peek(key + ':' + i)) prefs.set(key + ':' + i, null, 50); }
  };
}

// ---------- 兩個人同時改 ----------
// 編輯畫面開著的時候，對方可能已經改過別的地方。整份送出去會把他的蓋回舊的，所以只送自己真的動過的那幾格。
// 資料庫回來的物件，鍵的順序會變，先排好再比
const flat = (v) => JSON.stringify(v ?? null, (_, o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))) : o)), eq = (a, b) => flat(a) === flat(b);
/** was＝打開編輯時的樣子，item＝現在表單裡的 → 只剩有改的 */
export function changed(was, item) {
  const out = {}, d = Object.entries(item.data || {}).filter(([k, t]) => !eq(was.data?.[k], t)); for (const k in item) if (k !== 'data' && !eq(was[k], item[k])) out[k] = item[k];
  if (d.length) out.data = Object.fromEntries(d); return out;
}
/** 我改了、對方也剛改過同一格，而且改得不一樣：['title', 'data.place'] */
export const crossed = (was, now, patch) => [...Object.keys(patch).filter((k) => k !== 'data' && !eq(was[k], now[k]) && !eq(now[k], patch[k])), ...Object.keys(patch.data || {}).filter((k) => !eq(was.data?.[k], now.data?.[k]) && !eq(now.data?.[k], patch.data[k])).map((k) => 'data.' + k)];
/** 兩邊都動過照片：各自加的都留著，各自拿掉的都拿掉 */
export function blend(was, mine, now) { const ids = (l) => new Set((l || []).map((p) => p.id)), w = ids(was), m = ids(mine), n = ids(now); return [...(now || []).filter((p) => !w.has(p.id) || m.has(p.id)), ...(mine || []).filter((p) => !w.has(p.id) && !n.has(p.id))]; }

// ---------- 照片 ----------
/** 一張照片的來源：已經放進聊天室的給編號，還沒的就是 data URL */
export const shotSrc = (s, url = blobURL) => (s.data ? s.data : () => url(s.id));
/** 還沒上傳的都放上去，回傳 [{ id, w, h, … }]。中途斷線可以再按一次：傳過的不會重傳 */
export async function sendShots(room, shots, put = (s) => putBlob(room, s.data, s.name)) {
  for (const s of shots) if (!s.id) { s.id = await put(s); }
  return shots.map(({ id, w, h: hh, t }) => ({ id, w, h: hh, ...(t ? { t } : {}) }));
}
/** 編輯時的一排照片：點一下看大圖或拿掉，最後一格加照片 */
export function shotRow(stage, shots, change, { max = 9, url, label = '放照片' } = {}) {
  const add = stage.run(async () => { const got = await pickPhotos({ max: max - shots.length, side: 1440 }); if (got.length) change([...shots, ...got.slice(0, max - shots.length)]); });
  return h('div.kp-shots', { key: 'shots' }, shots.map((s, i) => h('button.kp-shot', { key: s.id || s.data.length + s.data.slice(-20), 'aria-label': '第 ' + (i + 1) + ' 張照片', onclick: (e) => stage.menu(e.currentTarget, [
    { icon: 'eye', label: '看大圖', run: () => stage.viewer(shots.map((x) => ({ src: shotSrc(x, url) })), i) },
    i > 0 && { icon: 'arrow-left', label: '往前移', run: () => { const n = [...shots]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; change(n); } },
    { icon: 'x', label: '拿掉', bad: true, run: () => change(shots.filter((x) => x !== s)) }]) }, pic(shotSrc(s, url), { key: 'p' }))),
    shots.length < max && h('button.kp-shot.add', { key: 'add', onclick: add }, icon('image-plus'), shots.length ? h('span.so-sr', label) : h('span', label)));
}

// ---------- 日期 ----------
/** 看到的是「2026 年 8 月 12 日　星期三」，點下去是手機自己的選擇器。原生欄位沒填的時候在 iPhone 上一片空白，所以字自己寫 */
export const dateBox = (value, onchange, { label = '哪一天', empty = label, type = 'date', text, min, max } = {}) => h('label.kp-date', { key: 'd' + type, class: !value && 'none' }, h('span', !value ? empty : text || (type === 'date' ? time.fullDate(time.fromKey(value)) + '　' + time.weekday(time.fromKey(value)) : value)), icon(type === 'date' ? 'calendar' : 'clock'),
  h('input', { type, value: value || '', min, max, 'aria-label': label, onclick: (e) => { try { e.currentTarget.showPicker?.(); } catch { /* 有的瀏覽器不讓程式打開，點了會自己開 */ } }, onchange: (e) => onchange(e.currentTarget.value) }));

// ---------- 印章 ----------
// 每個人一方名字章：一半的人是紅底白字（白文），一半是紅框紅字（朱文）。邊不是直的，像真的刻出來的
const EDGE = ['M3 4.2C9 2.6 17 3.4 24 2.8c5-.4 10 .2 13 .8.7 5 .2 10 .5 16 .2 6 .6 11-.3 17-6 1-12 .2-18 .7-5 .4-11 .4-16-.5C2.500 31 3.200 25 2.800 20 2.500 14 2.200 9 3 4.200Z', 'M3.600 3c7 .6 13-.6 20 .1 4 .3 9-.4 13 .3 1 6-.4 11 .2 17 .3 6 .3 11 .1 16.400-6 .8-11-.3-17 .2-6 .4-11 .8-16.600-.1C2.700 31 3.500 26 3 20c-.4-6 .1-11 .6-17Z', 'M4 2.700c6-.5 13 .6 19 .1 5-.3 9 .3 13.700.7-.4 6 .7 11 .4 17-.3 5 .4 11-.5 16.300-6 .7-12-.4-18 .1-5 .4-10-.1-15.300-.3C2.600 31 3.400 25 3.100 19 2.900 13 3.300 8 4 2.700Z'];
const NICK = [[9, 7, 1.1], [31, 30, .9], [27, 5.500, .7], [6, 25, .8], [34, 14, .6]];
/** chop({ id, name }, { size, on, tilt })：on=false 是還沒蓋的位置 */
export function chop(p, { size = 28, on = true, fresh = false } = {}) {
  let n = 0; for (const c of String(p.id || p.name)) n = (n * 33 + c.charCodeAt(0)) >>> 0;
  const solid = n % 2 === 0, label = on ? p.name + '蓋過章了' : p.name + '還沒蓋章';
  return h('span.kp-chop', { key: 'chop' + p.id, class: [on ? 'on' : 'off', solid && 'solid', fresh && 'fresh'], role: 'img', 'aria-label': label, title: p.name, style: { '--s': size + 'px', '--turn': (n % 9) - 4 + 'deg' } },
    svg('svg', { viewBox: '0 0 40 40', 'data-so': '', 'aria-hidden': 'true' }, on ? [svg('path.box', { d: EDGE[n % 3] }), solid && svg('g.nick', NICK.slice(n % 2, 3 + (n % 3)).map(([cx, cy, r]) => svg('circle', { cx, cy, r }))), svg('text', { x: 20, y: 21, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, face(p.name))] : svg('path.box', { d: EDGE[0] })));
}

// ---------- 兩段字差在哪裡 ----------
/** diff('在河邊', '在橋上') → [[ '=', '在' ], [ '-', '河邊' ], [ '+', '橋上' ]]。太長就整段換 */
export function diff(a, b) {
  const x = [...a], y = [...b]; let s = 0, e = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const p = x.slice(s, x.length - e), q = y.slice(s, y.length - e), out = [], put = (k, t) => { if (!t) return; const l = out.at(-1); if (l && l[0] === k) l[1] += t; else out.push([k, t]); };
  put('=', x.slice(0, s).join(''));
  if (p.length * q.length > 400000 || !p.length || !q.length) { put('-', p.join('')); put('+', q.join('')); } else {
    const w = q.length + 1, t = new Uint16Array((p.length + 1) * w); for (let i = p.length - 1; i >= 0; i--) for (let j = q.length - 1; j >= 0; j--) t[i * w + j] = p[i] === q[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    for (let i = 0, j = 0; i < p.length || j < q.length;) if (i < p.length && j < q.length && p[i] === q[j]) { put('=', p[i++]); j++; } else if (j >= q.length || (i < p.length && t[(i + 1) * w + j] >= t[i * w + j + 1])) put('-', p[i++]); else put('+', q[j++]);
  }
  put('=', x.slice(x.length - e).join('')); return out;
}

/** 底下長出來的長清單：看到最後一個才再畫一批，一千件也不卡 */
export const moreBelow = (more) => h('div.kp-more', { key: 'more', ref: (el) => { if (el.__io || !('IntersectionObserver' in window)) return; el.__io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) more(); }, { rootMargin: '900px' }); el.__io.observe(el); }, gone: (el) => el.__io?.disconnect() }, btn('再往下看', more, { kind: 'text' }));
/** 平板：外殼會在 html 加 wos-wide。那時畫布大約六百多格寬，適合排兩欄 */
export const wide = () => document.documentElement.classList.contains('wos-wide');
/** 轉向、分割畫面，寬窄變了就重畫；回傳取消 */
export function onWide(fn) { let was = wide(); const mo = new MutationObserver(() => { if (wide() !== was) { was = wide(); fn(); } }); mo.observe(document.documentElement, { attributeFilter: ['class'] }); return () => mo.disconnect(); }
/** 把做好的圖卡縮到面板放得下的大小（只是預覽，存出去還是原來的大小） */
export function fitted(card, max = 0) {
  const box = h('div.kp-fit', card), fit = () => { if (!box.isConnected || !card.offsetHeight) return; const k = Math.min(1, box.parentNode.clientWidth / card.offsetWidth, (max || innerHeight * .58) / card.offsetHeight); card.style.transform = 'scale(' + k + ')'; box.style.height = card.offsetHeight * k + 'px'; box.style.width = card.offsetWidth * k + 'px'; };
  const ro = new ResizeObserver(fit); ro.observe(card); requestAnimationFrame(fit); return box;
}
