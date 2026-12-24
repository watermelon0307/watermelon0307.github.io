// 房間：把一件事要用的東西放在一起。進去時換上那間房的樣子（上次的分頁、外觀、聲音、安不安靜），出來時外面原封不動。
import { batch, effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { modules, isOn, titleOf, runTool, kindInfo, iconOf } from '../../core/registry.mjs';
import { tabs, activeTab, split, go, parseHash, route } from '../../core/router.mjs';
import { nowISO, dateOf, atISO, addDays, weekday } from '../../core/time.mjs';
import { toast, menu } from '../../core/ui.mjs';

// 開房間時的幾種起點；都只是預設值，之後都能改
export const TYPES = [
  { id: 'study', name: '書房', desc: '上課、讀書、複習', color: 'sea', pages: ['#/notes', '#/cards'], set: { sound: { rain: 0.35 }, focus: 25 } },
  { id: 'create', name: '創作房', desc: '畫畫、寫東西、做作品', color: 'strawberry', pages: ['#/canvas', '#/assets'], set: {} },
  { id: 'work', name: '工作室', desc: '專案、待辦、日程', color: 'cheese', pages: ['#/projects', '#/tasks', '#/calendar'], set: {} },
  { id: 'life', name: '客廳', desc: '家裡的事和休閒', color: 'matcha', pages: ['#/kitchen', '#/ledger'], set: {} },
  { id: 'meet', name: '會議室', desc: '開會、上課，不被打斷', color: 'cocoa', pages: ['#/meeting', '#/notes'], set: { quiet: true } },
  { id: 'rest', name: '臥室', desc: '睡前寫幾句，放點聲音', color: 'taro', pages: ['#/journal'], set: { quiet: true, look: { mode: 'dark' }, sound: { waves: 0.35 } } },
  { id: 'blank', name: '空房間', desc: '自己慢慢擺', color: 'caramel', pages: [], set: {} }
];
export const typeOf = (s) => TYPES.find((t) => t.id === s?.art) || TYPES[TYPES.length - 1];
export const rooms = () => store.all('space').sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt));
export const here = () => { const id = settings.get('space', null), o = id && store.get(id); return o && !o.deletedAt ? o : null; };
const hereNow = () => { const id = settings.peek('space', null), o = id && store.peek(id); return o && !o.deletedAt ? o : null; };
export function build(art, more = {}) { const t = TYPES.find((x) => x.id === art) || TYPES[6], n = Math.max(0, ...rooms().map((x) => x.order || 0)) + 1; return store.create('space', { title: t.name, art: t.id, desc: '', color: t.color, pages: t.pages.filter((p) => modules.has(parseHash(p).id)), open: 'last', look: null, sound: null, quiet: false, focus: 0, when: null, last: null, order: n, ...structuredClone(t.set), ...more }, { label: `開一間${more.title || t.name}` }); }

// 不會放進房間的：跟著日期走的、還沒整理的、只是紀錄的
const NEVER = new Set(['journal', 'inbox', 'session', 'calendar', 'chat', 'tag', 'space']);
export const fits = (kind) => !NEVER.has(kind) && kindInfo(kind).linkable !== false;
export const inside = (id) => store.everything().filter((o) => o.spaceId === id && !o.archived && !NEVER.has(o.kind));
export const lenOf = (id) => inside(id).length;
export function putIn(ids, room) { const l = [].concat(ids).filter((id) => store.peek(id)?.spaceId !== (room?.id || null)); if (!l.length) return; store.updateMany(l, { spaceId: room?.id || null }, { label: room ? `放進${room.title}` : '拿出房間' }); toast(room ? `${l.length > 1 ? `${l.length} 樣東西` : `「${titleOf(store.peek(l[0]))}」`}放進${room.title}了` : '拿出來了', { undo: true, icon: 'door-open' }); }
export function pickRoom(ids, anchor = null) { const now = store.peek([].concat(ids)[0])?.spaceId; return menu(anchor, [...rooms().map((r) => ({ label: r.title, icon: ICON[r.art] || 'door-open', checked: r.id === now, run: () => putIn(ids, r) })), now && '-', now && { label: '拿出房間', icon: 'log-out', run: () => putIn(ids, null) }].filter(Boolean), { title: '放進哪一間房' }); }
export const ICON = { study: 'book-open', create: 'palette', work: 'briefcase', life: 'sofa', meet: 'users', rest: 'moon', blank: 'door-open' };

const LOOKS = ['id', 'night', 'mode'], snap = () => ({ tabs: tabs.peek().map((t) => ({ ...t })), tab: activeTab.peek(), split: split.peek() }), lookNow = () => Object.fromEntries(LOOKS.map((k) => [k, settings.peek('theme.' + k)])), same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
async function wear(look) { const { setLook } = await import('../../core/theme.mjs'); await setLook(look); }
function lay(v, hash) {
  const ts = v?.tabs?.length ? v.tabs : [{ id: 't1', hash: hash || '#/today' }], a = ts.find((t) => t.id === v?.tab) || ts[0], sp = v?.split || null;
  batch(() => { tabs.value = ts; activeTab.value = a.id; split.value = sp; }); settings.set('split', sp); settings.set('tabs', ts); settings.set('tab', a.id); go(hash && !v ? hash : a.hash, { replace: true });
}
let shut = null; const say = (text, o) => { shut?.(); shut = toast(text, o); };
// 真的在做事的那一頁：為了離開而翻到「空間」頁時，不能把它記成上次的畫面
const real = (v) => { const seen = settings.peek('space.seen', null); return parseHash(v.tabs.find((t) => t.id === v.tab)?.hash || '').id === 'spaces' && seen ? { ...v, tabs: v.tabs.map((t) => (t.id === v.tab ? { ...t, hash: seen } : t)) } : v; };
const sound = () => import('../focus/sound.mjs');
/** 離開前把這間房記下來；look 和聲音只有這間房自己有設定的才跟著改 */
async function keep(r) {
  const out = settings.peek('space.out', {}) || {}, s = await sound(), p = { last: { ...real(snap()), at: nowISO() } };
  if (r.look && out.look) { const n = lookNow(), was = out.on || {}; if (!same(n, was)) p.look = Object.fromEntries(Object.entries(n).filter(([k, v]) => !same(v, out.look[k])).map(([k, v]) => [k, v ?? null])); if (p.look && !Object.keys(p.look).length) p.look = null; }
  if (r.sound && s.playing.peek()) p.sound = { ...settings.peek('sound.mix', {}) };
  store.update(r.id, p, { undo: false, keepTime: true });
}
let busy = false;
export async function enter(id, { at } = {}) {
  const r = store.peek(id), old = hereNow(); if (!r || busy) return; if (old?.id === id) { go(at || '#/spaces/' + id); return; } busy = true;
  try {
    const s = await sound(), out = old ? settings.peek('space.out', {}) || {} : { ...snap(), look: lookNow(), mix: settings.peek('sound.mix', null) }; if (old) { await keep(old); if (out.snd) { s.stopSound(); settings.set('sound.mix', out.mix ?? undefined); } if (out.on) await wear(out.look); }
    settings.set('space', id); settings.set('space.seen', undefined); settings.set('remind.hush', r.quiet || undefined); if (r.look) await wear(r.look); settings.set('space.out', { ...out, on: r.look ? lookNow() : null, snd: !!r.sound });
    // 聲音要緊接在按下之後才放得出來，所以不等外觀換完
    if (r.sound && Object.values(r.sound).some((v) => v > 0)) { if (s.playing.peek()) s.stopSound(); settings.set('sound.mix', { ...r.sound }); s.playSound(); }
    const home = '#/spaces/' + id; if (at) lay(null, at); else if (r.open === 'room') lay(null, home); else if (r.open && r.open !== 'last') lay(null, r.open); else lay(r.last, home);
    if (r.focus && isOn('focus') && !settings.peek('focus.now')) await runTool('start_focus', { minutes: r.focus, title: r.title }, { source: 'user' });
    say(`進到${r.title}`, { icon: ICON[r.art] || 'door-open', action: { label: '離開', run: () => leave() } });
  } finally { busy = false; }
}
export async function leave({ quiet } = {}) {
  const r = hereNow(), out = settings.peek('space.out', null); if (busy) return; busy = true;
  try { const s = await sound(); if (r) await keep(r); settings.set('space', null); settings.set('remind.hush', undefined); if (out?.snd) { s.stopSound(); settings.set('sound.mix', out.mix ?? undefined); } if (out?.on && out.look) await wear(out.look); settings.set('space.out', null); if (out?.tabs) lay(out); if (!quiet && r) say(`離開${r.title}了`, { icon: 'log-out' }); } finally { busy = false; }
}
/** 開機：新增的東西放進現在這間房；人在的房間被刪掉就出來 */
export function boot() {
  store.placeOf = (kind, data) => (data.spaceId === undefined && !data.sample && !data.feed && fits(kind) && hereNow()?.catch !== false ? hereNow()?.id : null);
  effect(() => { const h = route.value; if (h.id !== 'spaces' && settings.peek('space', null) && !busy) settings.set('space.seen', h.hash); });
  store.on(() => { const id = settings.peek('space', null); if (id && !busy && !hereNow() && settings.peek('space.out')) leave({ quiet: true }); });
}
// 到了設定的時間，提醒進房間
export const reminders = ({ from, to }) => rooms().flatMap((r) => { if (!r.when?.time) return []; const out = []; for (let d = dateOf(new Date(from).toISOString()); Date.parse(atISO(d, '00:00')) <= to; d = addDays(d, 1)) if (!r.when.days?.length || r.when.days.includes(weekday(d))) out.push({ key: `space:${r.id}:${d}`, at: Date.parse(atISO(d, r.when.time)), title: `${r.title}的時間到了`, body: r.desc || '', icon: ICON[r.art] || 'door-open', tone: 'taro', open: '#/spaces/' + r.id, actions: [{ id: 'in', label: '進去', run: () => enter(r.id) }] }); return out; });
export const pageInfo = (hash) => { const r = parseHash(hash), m = modules.get(r.id), o = r.path.map((p) => store.get(p)).find(Boolean); return m && { hash, name: o ? titleOf(o) : m.name, icon: o ? iconOf(o) : m.icon, tint: m.tint }; };
export const nowHash = () => (tabs.peek().find((t) => t.id === activeTab.peek())?.hash || '#/today');
