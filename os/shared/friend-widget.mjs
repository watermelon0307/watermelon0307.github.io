// 三個真人好友小組件（好友約定、好友紀念日、共同寵物）的內容與樣子。主畫面（os/link-widget.mjs）和聊天室的「共同小組件」（os/mini/widget.mjs）用同一份。
//   只讀這台裝置上的那一份（plans.mjs），不連網路。朋友的名字和標題一律是文字節點。
//   同意與「顯示哪一位」存在 warmth.acct.link.widget = { v, u:登入編號, on:{種類:true}, who:{小組件編號:聊天室或朋友} }，換帳號就要重新同意。
import { read, rowsOf, why } from './plans.mjs';
import { clock } from '../mini/calendar-core.mjs';
import { dayGap, dayKey, fromKey, weekShort } from '../social/time.mjs';
export const CFG = 'warmth.acct.link.widget', NAME = { plan: '好友約定', day: '好友紀念日', pet: '共同寵物' }, ASK = { plan: '允許顯示約定', day: '允許顯示紀念日', pet: '允許顯示寵物' };
const DAY = 864e5, NONE = { plan: ['還沒有約定', '在聊天室說好就會出現'], day: ['還沒有紀念日', '從朋友的關係卡新增'], pet: ['還沒有寵物', '在聊天室的小程式領養'] };
export const J = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
export const uid = () => { const s = J('yowen_supabase_auth_v1'); return (s?.currentSession || s)?.user?.id || ''; };
export const cfg = () => { const c = J(CFG), u = uid(); return c?.v === 1 && u && c.u === u ? c : { v: 1, u, on: {}, who: {} }; };
export const save = (c) => { try { localStorage.setItem(CFG, JSON.stringify(c)); return true; } catch { return false; } };
const when = (g) => (g === 0 ? '今天' : g === 1 ? '明天' : g === 2 ? '後天' : g + ' 天後');

const CSS = `.wlk{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;color:var(--wi,#27313D);font-family:var(--wf,inherit)}
.wlk-in{position:absolute;inset:0;box-sizing:border-box;padding:14px 15px;display:flex;flex-direction:column;min-width:0}
.wlk b{font-weight:600}.wlk small{font-size:12px;line-height:1.4;color:var(--ws,#5D6B7B)}.wlk .cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.wlk .k{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12.5px;line-height:1.3;color:var(--ws,#5D6B7B)}.wlk .k>b{font-size:14px;color:var(--wi,#27313D)}.wlk .k>span{flex:none}
.wlk .big{margin-top:auto;display:flex;align-items:baseline;gap:6px}.wlk .big b{font-size:32px;line-height:1;font-weight:400;font-variant-numeric:lining-nums tabular-nums}.wlk .big b.w{font-size:25px;line-height:1.25}.wlk .big small{font-size:13px}
.wlk .t{margin-top:7px;font-size:14px;line-height:1.38;overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.wlk .mid{flex:1;min-height:0;display:flex;gap:15px;align-items:stretch}.wlk .lead{width:66px;flex:none;display:flex;flex-direction:column;justify-content:center;padding-right:14px;border-right:1px solid var(--wl,rgba(60,84,110,.16))}
.wlk .lead b{font-size:40px;line-height:1.08;font-weight:300;font-variant-numeric:lining-nums tabular-nums}.wlk .lead b.w{font-size:23px;line-height:1.5}
.wlk ul{list-style:none;margin:0;padding:0;flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}.wlk li{display:flex;flex-direction:column;justify-content:center;min-height:46px;min-width:0}.wlk li+li{border-top:1px solid var(--wl,rgba(60,84,110,.1))}.wlk li>span{font-size:14px;line-height:1.4}
.wlk li.one>.cut:first-child{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;margin-bottom:3px}
.wlk canvas{display:block;flex:none;image-rendering:pixelated;margin:-40px -24px -8px}.wlk .pet{flex:1;min-height:0;display:flex;align-items:flex-end;justify-content:center;margin-bottom:6px}.wlk .pn{display:flex;align-items:baseline;justify-content:space-between;gap:8px}.wlk .pn b{font-size:14px}
.wlk .pm{flex:1;display:flex;align-items:center;gap:16px;min-width:0}.wlk .pm>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.wlk .pm canvas{margin:-60px -24px 0}.wlk .pm b{font-size:18px;line-height:1.4}
.wlk .st{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:3px;min-width:0}.wlk .st>b{font-size:14.5px;line-height:1.4}.wlk[data-lk-size="s"] .st{justify-content:flex-start}
.wlk button{pointer-events:auto;position:relative;z-index:2;min-height:48px;margin-top:auto;padding:0 20px;border:0;border-radius:24px;font-family:inherit;font-size:13.5px;font-weight:600;line-height:1.2;color:var(--wi,#27313D);background:var(--wl,rgba(60,84,110,.12));cursor:pointer}
.wlk[data-lk-size="s"] button{width:100%;padding:0 4px}.wlk button:focus-visible{outline:2px solid var(--wa,#557DA6);outline-offset:2px}.jig .wlk button,.jig2 .wlk button{pointer-events:none}
.wlk-dlg{box-sizing:border-box;width:min(340px,calc(100vw - 40px));padding:22px 22px 18px;border:0;border-radius:24px;color:var(--wk-ink,#27313D);background:var(--wk-surface-solid,#fff);box-shadow:0 24px 60px -24px rgba(20,32,48,.55);font:400 14px/1.65 var(--wk-sans,sans-serif)}.wlk-dlg::backdrop{background:rgba(22,30,42,.38)}
.wlk-dlg h2{margin:0 0 8px;font:700 19px/1.35 var(--wk-serif,serif)}.wlk-dlg p{margin:0 0 10px;color:var(--wk-ink-2,#5D6B7B)}.wlk-dlg>div{display:flex;gap:10px;margin-top:16px}
.wlk-dlg button{flex:1;min-height:46px;border:0;border-radius:23px;font:600 14.5px/1 inherit;font-family:inherit;color:var(--wk-ink,#27313D);background:var(--wk-surface-2,rgba(84,110,140,.1));cursor:pointer}.wlk-dlg button.go{color:var(--wk-btn-ink,#fff);background:var(--wk-btn,#557DA6)}
.wlk-cfg small{display:block;font-size:12px;line-height:1.5;color:var(--wk-ink-2,#5D6B7B)}`;
export const css = () => { if (document.getElementById('wlk-css')) return; const s = document.createElement('style'); s.id = 'wlk-css'; s.textContent = CSS; document.head.append(s); };

/** 這一種有哪些可以選、現在顯示哪些。約定與寵物跟著聊天室，紀念日跟著朋友 */
export function items(kind, d, now) {
  const rooms = new Map((d.rooms || []).map((r) => [r.id, r])), by = new Map((d.rooms || []).filter((r) => r.peer).map((r) => [r.peer, r]));
  if (kind === 'plan') { const seen = new Set(); return rowsOf(d, now).filter((r) => { const over = r.day ? r.at + DAY <= now : (r.end || r.at) <= now; if (over || seen.has(r.event)) return false; seen.add(r.event); return true; }).map((r) => ({ key: r.room, name: rooms.get(r.room)?.name || '好友', title: r.title, at: r.at, allDay: !!r.day, item: r.event, room: r.room, stale: r.stale })); }
  if (kind === 'day') return (d.days || []).filter((x) => x.kind === 'day').map((x) => { const y = new Date(now).getFullYear(), at = (n) => { const [, m, dd] = x.day.split('-').map(Number), e = new Date(n, m, 0).getDate(); return new Date(n, m - 1, Math.min(dd, e)).getTime(); }; let t = fromKey(x.day); if (x.yearly && dayGap(t, now) < 0) { t = at(y); if (dayGap(t, now) < 0) t = at(y + 1); } return { key: x.friend, name: by.get(x.friend)?.name || '好友', title: x.title, at: t, n: x.yearly ? new Date(t).getFullYear() - +x.day.slice(0, 4) : 0, past: dayGap(t, now) < 0 }; }).sort((a, b) => a.past - b.past || (a.past ? b.at - a.at : a.at - b.at));
  return (d.pets || []).filter((x) => rooms.has(x.room)).map((x) => ({ key: x.room, name: rooms.get(x.room).name, title: x.title, room: x.room, pet: x }));
}
/** 現在要顯示什麼。who＝只看這一個聊天室（紀念日是這一位朋友），不給就是最近的 */
export function now(kind, who, u = uid()) {
  const p = read(u); if (!p) return { k: 'st', t: [NAME[kind], why.code === 'MISSING' ? '這個版本還沒有' : why.code ? '連上網路就看得到' : '讀取中…'] };
  const t = Date.now(), all = items(kind, p.d, t), L = who ? all.filter((x) => x.key === who) : all;
  if (L.length) return { k: kind, L, now: t };
  // 指定的那一位（那一間）已經不在清單上：不是好友了、離開了，不能再叫人去新增
  const here = !who || (p.d.rooms || []).some((r) => (kind === 'day' ? r.peer : r.id) === who);
  return { k: 'st', none: true, t: here ? NONE[kind] : [NAME[kind], '目前沒有內容'] };
}

/** el('b.cut', '字', 節點, { 屬性 })：字一律變成文字節點 */
const el = (name, ...kids) => {
  const [tag, ...cls] = name.split('.'), e = document.createElement(tag); if (cls.length) e.className = cls.join(' ');
  for (const k of kids.flat()) { if (k == null || k === false || k === '') continue; if (k.nodeType || typeof k !== 'object') e.append(k); else for (const a in k) e.setAttribute(a, k[a]); }
  return e;
};
let pets = null;
/** 寵物的畫法用到才載入；第一次載好會叫 then */
export async function needPet(then) { if (pets) return; const [a, b] = await Promise.all([import('../mini/pet-draw.mjs'), import('../mini/pet-state.mjs')]); pets = { ...a, ...b }; then?.(); }
function view(v, kind, size) {
  if (v.k === 'st' || v.k === 'ask') return [el('div.st', el('b', v.t[0]), v.t[1] && el('small', v.t[1]), v.k === 'ask' && el('button', { type: 'button', 'data-nog': '1', 'data-lk-ask': kind }, size === 's' ? '允許顯示' : ASK[kind]))];
  // late：昨晚開始、現在還沒結束的約定，算今天
  const one = v.L[0], late = (x) => v.k === 'plan' && dayGap(x.at, v.now) < 0, at = late(one) ? v.now : one.at, g = at != null ? dayGap(at, v.now) : 0, d = new Date(at || 0), md = (t) => { const x = new Date(t); return x.getMonth() + 1 + ' 月 ' + x.getDate() + ' 日'; };
  const big = (n) => (n <= 2 && n >= 0 ? [el('b.w', when(n))] : [el('b', String(Math.abs(n))), el('small', n < 0 ? '天前' : '天後')]);
  if (v.k === 'plan') {
    const t = (x) => (x.stale ? '時間改了，請再確認' : x.allDay ? '整天' : late(x) ? '進行中' : clock(x.at));
    if (size === 's') return [el('div.k', el('b.cut', one.name), el('span', g <= 2 ? '' : when(g))), el('div.big', g <= 2 ? big(g) : [el('b', d.getMonth() + 1 + '/' + d.getDate()), el('small', '週' + weekShort(at))]), el('div.t', one.title), el('small.cut', t(one))];
    return [el('div.mid', el('div.lead', el('small', g <= 2 ? md(at).replace(/ /g, '') : d.getMonth() + 1 + ' 月'), g <= 2 ? el('b.w', when(g)) : el('b', String(d.getDate())), el('small', '星期' + weekShort(at))),
      el('ul', v.L.slice(0, 2).map((x, i) => el(v.L[1] ? 'li' : 'li.one', el('span.cut', x.title), el('small.cut', (i && !late(x) && dayKey(x.at) !== dayKey(at) ? md(x.at) + '・' : '') + t(x) + '・' + x.name)))))];
  }
  if (v.k === 'day') {
    const sub = (x) => md(x.at) + (x.n > 0 ? '・滿 ' + x.n + ' 年' : '');
    if (size === 's') return [el('div.k', el('b.cut', one.name)), el('div.big', big(g)), el('div.t', one.title), el('small.cut', sub(one))];
    return [el('div.mid', el('div.lead', big(g)), el('ul', v.L.slice(0, 2).map((x) => el(v.L[1] ? 'li' : 'li.one', el('span.cut', x.title), el('small.cut', sub(x) + '・' + x.name)))))];
  }
  const p = one.pet, mood = pets ? pets.petMood(p.data, v.now) : { line: '', face: 'open' }, days = p.data.born ? Math.max(1, Math.floor((v.now - (Number(p.data.born) || Date.parse(p.data.born))) / DAY) + 1) : 0;
  const cv = el('canvas', { 'data-spec': JSON.stringify([pets?.petSpec(p) || {}, mood.face]), width: 56, height: 56, role: 'img', 'aria-label': p.title });
  if (size === 's') return [el('div.pet', cv), el('div.pn', el('b.cut', p.title), el('small.cut', mood.line))];
  return [el('div.pm', cv, el('span', el('b.cut', p.title), el('small.cut', mood.line), el('small.cut', '和' + one.name + '一起養' + (days ? '・第 ' + days + ' 天' : ''))))];
}
/** 畫進 host（.wlk）裡自己的一格；內容沒變就不動 */
export function fill(host, v, kind, size) {
  let box = host.querySelector('.wlk-in'); if (!box) { box = document.createElement('div'); box.className = 'wlk-in'; host.append(box); }
  const next = document.createElement('div'); next.append(...view(v, kind, size)); const key = next.innerHTML; if (box.__k === key) return; box.__k = key; box.replaceChildren(...next.childNodes);
  const cv = pets && box.querySelector('canvas'); if (!cv) return;
  try { const [spec, face] = JSON.parse(cv.dataset.spec); pets.drawPet(cv, spec, 1200, { act: face === 'sleep' ? 'sleep' : face === 'sad' ? 'sad' : 'idle', css: 3 }); } catch { cv.remove(); }
}
