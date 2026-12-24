// 空間：每一間房記得自己的分頁、分割畫面、側欄、外觀、今日頁、助手。離開時自動記住，回來就是走之前的樣子。
import { batch } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { LOOK, fade } from '../../core/theme.mjs';
import { tabs, activeTab, split, go, savePanes, loadPanes, HOME } from '../../core/router.mjs';
import { nowISO } from '../../core/time.mjs';
import { SPACES, USUAL } from './presets.mjs';
import { under, putUnder } from './context.mjs';
import { isShut, shut, belongs, within, HOLDERS } from './guard.mjs';

const LOOKS = Object.keys(LOOK), PLAIN = { nav: ['nav.pins', 'nav.bar'], today: ['today.layout', 'today.auto'] };
export const nowId = () => settings.get('space', null);
const alive = (o) => o && !o.deletedAt, preset = (id) => SPACES.find((p) => p.id === id);
const merge = (p, o) => ({ ...p, ...o, title: o?.title || p.title, icon: o?.icon || p.icon, color: o?.color || p.color });

/** 全部的空間：七個預設加自己新增的。還沒進去過的預設也在，進去才會真的建立 */
export function spaces({ all = false } = {}) {
  const mine = store.all('space'), by = new Map(mine.map((o) => [o.id, o]));
  return [...SPACES.map((p) => merge(p, by.get(p.id))).filter((s) => all || !s.off), ...mine.filter((o) => !preset(o.id)).sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt))];
}
export const spaceOf = (id) => { if (!id) return null; const o = store.get(id), p = preset(id); return p ? merge(p, alive(o) ? o : null) : alive(o) && o.kind === 'space' ? o : null; };
export const nowSpace = () => spaceOf(nowId()) || USUAL;
export const findSpace = (q) => { const t = String(q || '').trim().replace(/(?:的)?空間$/, ''); if (!t || /^(?:平常|原本|一般|預設)$/.test(t)) return USUAL; return spaces().find((s) => s.id === t || s.title === t) || spaces().find((s) => s.title.includes(t) || t.includes(s.title)) || null; };
/** 真的要存東西時才建立預設空間的物件；編號固定，兩台裝置各自進去過也是同一個 */
export function ensure(id) { const o = store.peek(id), p = preset(id); if (o) return o; return p ? store.create('space', { id, title: p.title, icon: p.icon, color: p.color, home: {}, keys: {}, lock: false, saved: null }, { undo: false, source: 'chizu' }) : null; }
export const setSpace = (id, patch, label = '改空間', opts) => { ensure(id); return store.update(id, patch, { label, ...opts }); };
export function newSpace({ title, icon = 'door-open', color = '#FFD66B', keep = true }) { return store.create('space', { title: title.trim(), icon, color, home: {}, keys: {}, lock: false, saved: keep ? snapshot() : null, order: Date.now() }, { label: `新增空間「${title.trim()}」` }); }
/** 刪掉空間：裡面的東西都留著，只是不再分到這裡 */
export async function dropSpace(id) { if (settings.peek('space') === id) await switchTo(null, { say: false }); return store.tx('刪除空間', () => { store.everything().filter((o) => o.spaceId === id).forEach((o) => store.update(o.id, { spaceId: null }, { keepTime: true })); store.remove(id); }); }
/** 這個空間裡最外層的東西。裝在別的東西裡面的（專案裡的待辦、牌組裡的卡）不另外列 */
export const things = (s) => {
  const mine = belongs(s), { folderId, projectId } = s.home || {}, boxed = (o) => HOLDERS.some((k) => o[k] && o[k] !== folderId && o[k] !== projectId && mine(store.peek(o[k])));
  return store.everything().filter((o) => !['session', 'space', 'calendar', 'chat'].includes(o.kind) && mine(o) && !boxed(o)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};
/** 放進或拿出空間。裡面標著同一個空間的跟著走，不然專案拿出來了、待辦還鎖著 */
export const bring = (ids, spaceId) => store.tx('放進空間', () => [].concat(ids).forEach((id) => {
  const from = store.peek(id)?.spaceId || null, along = from ? store.everything().filter((o) => o.id !== id && o.spaceId === from && within(o, (x) => x.id === id)) : [];
  for (const x of [id, ...along.map((o) => o.id)]) store.update(x, { spaceId }, { keepTime: true });
}));

// ---------- 現在的樣子 ----------
let place = HOME;                                                                   // 走到「空間」這一頁之前在哪裡；存樣子時記的是那裡，不是這一頁
export const seen = (hash) => { if (hash && !hash.startsWith('#/spaces')) place = hash; };
export function snapshot() {
  const fix = (h) => (h?.startsWith('#/spaces') ? place : h), look = Object.fromEntries(LOOKS.map((k) => [k, under(k)]).filter(([, v]) => v !== undefined)), get = (keys, read) => Object.fromEntries(keys.map((k) => [k, read(k)]).filter(([, v]) => v !== undefined)), rows = savePanes();
  if (rows) for (const k of Object.keys(rows.side)) rows.side[k] = fix(rows.side[k]);
  return { at: nowISO(), tabs: tabs.peek().map((t) => ({ ...t, hash: fix(t.hash) })), tab: activeTab.peek(), split: split.peek() ? fix(split.peek()) : null, splitR: settings.peek('split.r'), panes: rows, look, nav: get(PLAIN.nav, settings.peek), today: get(PLAIN.today, under), persona: settings.peek('ai.persona', 'chizu'), chat: settings.peek('ai.chat', null) };
}
/** 第一次進去的樣子：預設空間有自己的配色、側欄和第一頁；自己新增的從現在的樣子開始 */
function first(s) {
  const now = snapshot(); if (!s?.first) return { ...now, tabs: [{ id: 't1', hash: HOME }], tab: 't1', split: null, panes: null, chat: null };
  return { tabs: [{ id: 't1', hash: s.first }], tab: 't1', split: null, panes: null, look: { ...now.look, 'theme.id': s.theme, 'theme.night': null }, nav: { ...now.nav, 'nav.pins': s.pins }, today: { 'today.layout': s.today, 'today.auto': false }, persona: s.persona, chat: null };
}
const lasts = () => settings.peek('space.last', {}), slot = (id) => id || 'usual';
const keepLast = (id) => settings.set('space.last', { ...lasts(), [slot(id)]: snapshot() });
const savedOf = (id) => (id ? store.peek(id)?.saved : settings.peek('space.saved', null));

function apply(snap, to) {
  const list = snap.tabs?.length ? snap.tabs : [{ id: 't1', hash: HOME }], cur = list.find((t) => t.id === snap.tab) || list[0];
  batch(() => {
    settings.set('ai.persona', snap.persona || 'chizu'); settings.set('ai.chat', chatOf(snap)?.id || null);
    for (const k of LOOKS) putUnder(k, snap.look?.[k]); for (const k of PLAIN.nav) settings.set(k, snap.nav?.[k]); for (const k of PLAIN.today) putUnder(k, snap.today?.[k]);
    tabs.value = list; activeTab.value = cur.id; settings.set('tabs', list); settings.set('tab', cur.id); if (snap.splitR !== undefined) settings.set('split.r', snap.splitR); loadPanes(snap.panes || snap.split, snap.splitR);   // 以前存的只有旁邊那一格的網址
  });
  go(to || cur.hash, { replace: true, pane: 'main' });
}
const chatOf = (snap) => { const c = snap.chat && store.peek(snap.chat); return alive(c) ? c : null; };
/** 芝芝面板裡的那一段對話也換過去 */
async function talk(snap) { const m = await import('../chat/session.mjs'), c = chatOf(snap); if (c) m.openChat(c.id); else m.newChat(snap.persona || 'chizu'); }

/** 換到另一個空間。上鎖的會先問密碼；回傳 false 是沒有換 */
export async function switchTo(id, { to, say = true, back = false } = {}) {
  const from = settings.peek('space', null), s = id ? spaceOf(id) : USUAL; if (!s) throw new Error('找不到這個空間。');
  if (id && isShut(s)) { const { askCode } = await import('./unlock.mjs'); if (!(await askCode(s))) return false; }
  if ((id || null) === from) { if (to) go(to); return true; }
  if (from && !spaceOf(from)) { /* 原本那間已經刪掉了，不用記 */ } else keepLast(from); if (id) ensure(id);
  const snap = lasts()[slot(id)] || savedOf(id) || (id ? first(s) : { ...first(null), look: {}, nav: {}, today: {} });
  await fade(() => batch(() => { settings.set('space', id || null); settings.set('space.keys', id && Object.keys(s.keys || {}).length ? s.keys : undefined); apply(snap, to); }));
  if (from) shut(from); await talk(snap).catch(() => {});
  if (say) { const { toast } = await import('../../core/ui.mjs'); toast(id ? `到「${titleOf(s)}」了` : '回到平常了', { icon: s.icon, ...(!back && { action: { label: '回去', run: () => switchTo(from, { back: true }) } }) }); }
  return true;
}
/** 把現在的樣子存成這個空間 */
export function saveHere(id = settings.peek('space', null)) {
  const snap = snapshot(); if (id) { setSpace(id, { saved: snap }, `存下「${titleOf(spaceOf(id))}」的樣子`); return store.lastTx; }
  const before = settings.peek('space.saved', undefined); settings.set('space.saved', snap); return store.addUndo('存下平常的樣子', () => settings.set('space.saved', before));
}
export const savedAt = (id) => (id ? spaceOf(id)?.saved?.at : settings.get('space.saved', null)?.at) || null;
/** 回到上次存好的樣子；沒存過的預設空間回到一開始。回傳復原的編號 */
export async function restoreSaved(id = settings.peek('space', null)) {
  const s = id ? spaceOf(id) : null, snap = savedOf(id) || (s?.first ? first(s) : null); if (!snap) throw new Error('還沒有存過樣子。先把畫面排好，再按「把現在的樣子存起來」。');
  const before = snapshot(); await fade(() => apply(snap)); await talk(snap).catch(() => {}); return store.addUndo('還原空間的樣子', () => { fade(() => apply(before)); talk(before).catch(() => {}); });
}
