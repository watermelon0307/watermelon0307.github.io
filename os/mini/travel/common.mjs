// 旅行手帳各分頁共用的東西：日子怎麼算、誰一起去、存檔時別蓋掉對方剛改的、打到一半的草稿、打開地圖。
//
// 行程記的是「第幾天」不是日期：出發日一改，整趟自動跟著移。時間是當地牆上的鐘（'14:30'），到了國外也不用換算。
import { h, icon, btn, textBtn, time, name } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { save } from '../../social/media.mjs';

export const KINDS = [['see', '景點', 'camera'], ['eat', '吃飯', 'utensils'], ['cafe', '喝的', 'coffee'], ['shop', '買東西', 'shopping-bag'], ['stay', '住宿', 'bed'], ['nature', '戶外', 'tree'], ['show', '看演出', 'ticket'], ['move', '車站', 'train']];
export const kindOf = (k) => KINDS.find((x) => x[0] === k) || ['', '其他', 'map-pin'];
export const WAYS = [['walk', '走路', 'footprints'], ['metro', '地鐵', 'tram'], ['train', '火車', 'train'], ['bus', '巴士', 'bus'], ['car', '開車', 'car'], ['bike', '單車', 'bike'], ['plane', '飛機', 'plane'], ['boat', '船', 'ship']];
export const wayOf = (k) => WAYS.find((x) => x[0] === k) || WAYS[0];
export const MOST_DAYS = 60;

// ---------- 日子 ----------
const start = (t) => time.fromKey(t.data.from), finish = (t) => time.fromKey(t.data.to);
export const dated = (t) => start(t) <= finish(t);
export const dayCount = (t) => Math.max(1, Math.min(MOST_DAYS, dated(t) ? time.dayGap(finish(t), start(t)) + 1 : +t.data.n || 1));
/** 第 d 天是哪一天（毫秒）；還沒定日期回 null */
export const dayMs = (t, d) => { if (!dated(t)) return null; const x = new Date(start(t)); x.setDate(x.getDate() + d - 1); return x.getTime(); };
/** 今天是這趟的第幾天；不在旅途中回 0 */
export const todayOf = (t, now) => { if (!dated(t) || t.state === 'done') return 0; const d = time.dayGap(now, start(t)) + 1; return d >= 1 && d <= dayCount(t) ? d : 0; };
export const phase = (t, now) => (t.state === 'done' ? 'over' : !dated(t) ? 'idea' : time.dayGap(finish(t), now) < 0 ? 'over' : time.dayGap(start(t), now) > 0 ? 'soon' : 'now');
export const whenText = (t, now) => { const p = phase(t, now); if (p === 'idea') return '日期還沒定'; if (p === 'now') return '第 ' + todayOf(t, now) + ' 天'; if (p === 'over') return '旅行結束了'; const g = time.dayGap(start(t), now); return g === 1 ? '明天出發' : '還有 ' + g + ' 天'; };
const md = (ms) => { const d = new Date(ms); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; };
export const datesText = (t) => {
  if (!dated(t)) return dayCount(t) > 1 ? '打算去 ' + dayCount(t) + ' 天' : '哪天去再決定';
  const a = new Date(start(t)), b = new Date(finish(t)), y = a.getFullYear() !== new Date().getFullYear() ? a.getFullYear() + ' 年 ' : '';
  return y + md(a) + (+a === +b ? '' : '到 ' + (a.getFullYear() !== b.getFullYear() ? b.getFullYear() + ' 年 ' : '') + (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? b.getDate() + ' 日' : md(b)));
};
const CN = '〇一二三四五六七八九'; const cn = (n) => (n < 11 ? (n === 10 ? '十' : CN[n]) : n < 20 ? '十' + CN[n - 10] : CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : ''));
export { cn };
/** 題簽上的直式日期：六月十二日至十六日 */
export const slipDates = (t) => { if (!dated(t)) return ''; const a = new Date(start(t)), b = new Date(finish(t)), f = (d) => cn(d.getMonth() + 1) + '月' + cn(d.getDate()) + '日'; return f(a) + (+a === +b ? '' : '至' + (a.getMonth() === b.getMonth() ? cn(b.getDate()) + '日' : f(b))); };
/** '14:30' ↔ 從零點起的分鐘 */
export const mins = (at) => { const m = /^(\d{1,2}):(\d{2})$/.exec(at || ''); return m ? +m[1] * 60 + +m[2] : null; };
export const clockOf = (m) => { const x = ((m % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
export const lasts = (m) => (m < 60 ? m + ' 分' : Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + (m % 60) + ' 分' : ''));

// ---------- 內容 ----------
const kids = (s, t, kind) => s.list(kind, { parent: t.id });
export const stopsOf = (s, t) => kids(s, t, 'stop').filter((x) => x.data.d > 0);
export const ideasOf = (s, t) => kids(s, t, 'stop').filter((x) => !(x.data.d > 0));
export const onDay = (s, t, d) => kids(s, t, 'stop').filter((x) => x.data.d === d);
export const costsOf = (s, t) => kids(s, t, 'cost');
export const photosOf = (s, t) => kids(s, t, 'photo');
export const dayOf = (s, t, d) => kids(s, t, 'day').find((x) => x.data.d === d) || null;
/** 從一個編號推出另一個：兩個人同時開同一天、同時按同一個提議，拿到的是同一份，不會變成兩份 */
export const kin = (id, salt) => id.slice(0, -6) + ((parseInt(id.slice(-6), 16) ^ salt) >>> 0).toString(16).padStart(6, '0').slice(-6);
/** 這一天的手帳頁：沒有就先開一頁，再把 patch 存進去 */
export async function putDay(s, t, d, patch) {
  let x = dayOf(s, t, d);
  if (!x) { let k = 0; while (s.get(kin(t.id, 0x5d0000 + d + k * 100))) k++; x = await s.add('day', { parent: t.id, slot: 'd' + d, ...patch, data: { d, ...patch?.data } }, kin(t.id, 0x5d0000 + d + k * 100)); }
  const late = Object.keys(patch || {}).some((k) => (k === 'data' ? Object.entries(patch.data).some(([q, v]) => JSON.stringify(x.data[q] ?? null) !== JSON.stringify(v ?? null)) : x[k] !== patch[k]));
  return late ? s.save(x.id, patch) : x;
}

// ---------- 人 ----------
/** 一起去的人（還在這個聊天室裡的） */
export const goers = (app, t) => { const all = app.room.people.map((p) => p.id), who = (t.data.who || []).filter((id) => all.includes(id)); return who.length ? who : all; };
export const call = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
export const callName = (app, id) => name(call(app, id));

// ---------- 存檔 ----------
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const FIELD = new Set(['title', 'body', 'state', 'due', 'duty', 'pos', 'parent']);
const at = (x, k) => (FIELD.has(k) ? x[k] : x.data[k]);
export const patchOf = (o) => { const p = {}; for (const k in o) if (FIELD.has(k)) p[k] = o[k]; else (p.data ||= {})[k] = o[k] === undefined || o[k] === '' ? null : o[k]; return p; };
/** 把打開面板之後改過的欄位存起來。base＝打開時的樣子；這段時間對方改了同一欄，就問要留誰的 */
export async function commit(app, id, base, next, labels = {}) {
  const s = app.store, mine = Object.keys(next).filter((k) => !same(next[k], base[k])); if (!mine.length) return true;
  const ask = async (now, keys) => {
    const who = now.editor && now.editor !== app.me ? app.room.nameOf(now.editor) : '別人', show = (v) => (v == null || v === '' ? '（空白）' : typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '改過了');
    return app.stage.choose({ title: '「' + (labels[keys[0]] || '這裡') + '」要留哪一個', text: who + '剛剛也改了同一個地方。', items: [{ id: 'theirs', title: show(at(now, keys[0])), sub: who + '寫的', icon: 'users' }, { id: 'mine', title: show(next[keys[0]]), sub: '我寫的', icon: 'pen' }] });
  };
  let keep = mine, now = s.get(id); if (!now) throw Object.assign(new Error('這個已經被刪掉了'), { code: 'LINK_GONE' });
  for (let i = 0; i < 3; i++) {
    const clash = keep.filter((k) => !same(at(now, k), base[k]) && !same(at(now, k), next[k])); let force = false;
    if (clash.length) { const r = await ask(now, clash); if (!r) return false; if (r === 'theirs') { keep = keep.filter((k) => !clash.includes(k)); if (!keep.length) return true; } else force = true; }
    try { await s.save(id, patchOf(Object.fromEntries(keep.map((k) => [k, next[k]]))), { force }); return true; } catch (e) { if (e.code !== 'CONFLICT' || !e.item) throw e; now = e.item; }
  }
  throw new Error('大家同時在改，等一下再存一次。');
}
/** 刪掉，給六秒反悔 */
export async function toss(app, x, text = '刪掉了') { try { await app.store.drop(x.id); app.toast(text, { action: { label: '復原', run: () => app.store.restore(x.id).catch((e) => app.stage.fail(e)) } }); return true; } catch (e) { app.stage.fail(e); return false; } }

/** 有草稿的面板：關掉時還沒存的先留著，下次打開接著寫。
    fields(f, l, set) 回傳欄位；set({…}, true) 改值（第二個給 true 就重畫）；save(f) 存好才關 */
export function form(app, { key, title, base, fields, save, extra, ok = '儲存', focus }) {
  const K = 'draft:travel:' + key, old = prefs.peek(K), f = { ...base, ...(old || {}) }; let dirty = !!old, note = !!old, saved = false;
  const keep = () => { const d = {}; for (const k in f) if (!same(f[k], base[k])) d[k] = f[k] ?? null; dirty = !!Object.keys(d).length; prefs.set(K, dirty ? d : null, 1200); };
  const set = (o, draw) => { Object.assign(f, o); keep(); if (draw) l.redraw(); };
  const l = app.stage.sheet({
    title, focus, body: (l) => [note && h('p.trip-draft', { key: 'draft' }, '上次沒存完，接著寫。', h('button', { onclick: () => { Object.keys(f).forEach((k) => delete f[k]); Object.assign(f, base); note = false; keep(); l.redraw(); } }, '不要了')), fields(f, l, set)],
    foot: (l) => [...(extra?.(l) || []), btn(ok, app.run(async () => { if (await save(f, base) === false) return; saved = true; prefs.set(K, null); l.close(true); }), { kind: 'main' })],
    onClose: () => { if (dirty && !saved && prefs.peek(K)) app.toast('還沒存，先幫你留著'); }
  });
  l.el.classList.add('trip-form'); l.forget = () => { saved = true; prefs.set(K, null); };
  return l;
}

// ---------- 把畫好的圖交出去 ----------
/** 手機：能一次分享很多張就一次給（存進相簿、傳給別人都在那一張選單裡）；電腦：一張一張下載 */
export async function hand(app, files, text) {
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files })) {
    app.toast(text); try { await navigator.share({ files }); return; } catch (e) { if (e?.name === 'AbortError') return; }
    const l = app.stage.sheet({ title: text, body: h('p.so-lead', '系統要再按一次才讓網頁分享。'), foot: [btn('存下來', async () => { l.close(); try { await navigator.share({ files }); } catch (e) { if (e?.name !== 'AbortError') for (const f of files) await save(f, f.name, f.type); } }, { kind: 'main' })] }); return;
  }
  for (const [i, f] of files.entries()) { if (i) await new Promise((r) => setTimeout(r, 300)); await save(f, f.name, f.type); } app.toast(text);
}

// ---------- 地圖 ----------
const apple = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent);
const go = (url) => { try { window.open(url, '_blank', 'noopener,noreferrer'); } catch { location.href = url; } };
export const placeQuery = (t, x) => (x.data.addr || [x.title, t.data.dest].filter(Boolean).join(' ')).slice(0, 200);
/** 用手機的地圖找這個地方。蘋果的裝置問一次要用哪一個，之後記得 */
export async function openMap(app, q) {
  let how = apple() ? prefs.peek('travel:map') : 'google';
  if (!how) { how = await app.stage.choose({ title: '用哪個地圖打開', items: [{ id: 'apple', title: 'Apple 地圖', icon: 'map' }, { id: 'google', title: 'Google 地圖', icon: 'map-pin' }] }); if (!how) return; prefs.set('travel:map', how); }
  go(how === 'apple' ? 'https://maps.apple.com/?q=' + encodeURIComponent(q) : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q));
}
/** 一整天照順序走的路線：最多十站（地圖的上限） */
export function openRoute(t, stops) {
  const q = stops.slice(0, 10).map((x) => encodeURIComponent(placeQuery(t, x))); if (q.length < 2) return;
  go('https://www.google.com/maps/dir/?api=1&origin=' + q[0] + '&destination=' + q.at(-1) + (q.length > 2 ? '&waypoints=' + q.slice(1, -1).join('%7C') : '') + (stops.every((x, i) => !i || x.data.go?.by === 'walk') ? '&travelmode=walking' : ''));
}
/** 網址才給點：只收 http／https */
export const webURL = (u) => { try { const x = new URL(/^[a-z]+:/i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') ? x.href : ''; } catch { return ''; } };
export const visit = (u) => { const x = webURL(u); if (x) go(x); };

/** 畫面寬度變了（轉成橫的、分割視窗）就重畫：封面、書架和手帳的大小都是照寬度算的 */
export function onWidth(v) { let w = v.body.clientWidth; const o = new ResizeObserver(() => { const n = v.body.clientWidth; if (n && n !== w) { w = n; v.redraw(); } }); o.observe(v.body); v.on(() => o.disconnect()); }
/** 每到整分鐘叫一次（倒數、「現在在哪一站」）；畫面看不到就停 */
export function everyMinute(v, fn) {
  let t = 0; const plan = () => { clearTimeout(t); t = document.hidden ? 0 : setTimeout(() => { fn(); plan(); }, 60200 - Date.now() % 60000); }, wake = () => { if (!document.hidden) fn(); plan(); };
  document.addEventListener('visibilitychange', wake); plan(); v.on(() => { clearTimeout(t); document.removeEventListener('visibilitychange', wake); });
}
const NOTE = { NET: ['cloud-off', '現在連不上，先看上次存的'], LINK_FORBIDDEN: ['door', '你已經不在這個聊天裡了，這些是離開前的樣子'] };
/** 連不上、或已經不在聊天室裡的時候，最上面那一句 */
export const netNote = (s) => { const n = NOTE[s.error?.code]; return n ? h('p.trip-net', { key: 'net', role: 'status' }, icon(n[0], 15), n[1]) : null; };

/** 直排的字：一個字一格自己疊（有些字型的直排寬度是壞的，存成圖片也會跑掉）。連著的英文數字兩個以內站著、更長就躺著 */
export const tall = (text, o = {}) => h('span.trip-tall', { ...o, 'aria-hidden': 'true', 'data-no-hans': '' }, (String(text).match(/[\x21-\x7e]+|\s+|./gu) || []).map((c) => (/^\s/.test(c) ? h('i.sp') : h('i', { class: /^[\x21-\x7e]{3,}$/.test(c) && 'lay' }, c))));
export { textBtn };
