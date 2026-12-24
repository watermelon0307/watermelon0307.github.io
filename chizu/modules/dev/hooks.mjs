// Webhook：這台裝置上有東西新增、改動、完成或刪掉時，通知另一個服務。網址常常就是鑰匙（Slack、Discord 都是），所以放在 Secret Manager，這裡只記名字。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { secrets } from '../../core/secrets.mjs';
import { canShareWithAI, kindInfo, kinds, titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';

export const EVENTS = { create: '新增', update: '改動', done: '完成', delete: '刪掉' }, FORMATS = { json: '完整資料', slack: 'Slack 訊息', discord: 'Discord 訊息' };
export const hooks = () => settings.get('dev.hooks', []);
export const hookLog = signal(settings.peek('log.hooks', []));
export const sendable = () => [...kinds.values()].filter((k) => !k.private && k.kind !== 'plugin' && k.linkable !== false);
const secretOf = (h) => `Webhook ${h.id}`, keep = (e) => { hookLog.value = [e, ...hookLog.peek()].slice(0, 60); settings.set('log.hooks', hookLog.peek()); };
export async function saveHook(h, url) {
  if (url) { let u; try { u = new URL(url.trim()); } catch { throw new Error('網址的寫法不對，要從 https:// 開始。'); } if (u.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) throw new Error('只能送到 https 的網址。'); h = { ...h, id: h.id || shortId(6), host: u.hostname }; await secrets.set(secretOf(h), u.href, { hosts: [u.hostname], note: h.name || 'Webhook' }); }
  if (!h.id || !h.host) throw new Error('要填送去哪個網址。'); const l = settings.peek('dev.hooks', []); settings.set('dev.hooks', l.some((x) => x.id === h.id) ? l.map((x) => (x.id === h.id ? h : x)) : [...l, h]); return h;
}
export async function dropHook(h) { settings.set('dev.hooks', settings.peek('dev.hooks', []).filter((x) => x.id !== h.id)); await secrets.remove(secretOf(h)); }
const words = (e, o) => `${EVENTS[e]}${kindInfo(o.kind).name}：${titleOf(o)}`;
export function bodyOf(h, event, o) {
  if (h.format === 'slack') return { text: words(event, o) }; if (h.format === 'discord') return { content: words(event, o).slice(0, 1900), allowed_mentions: { parse: [] } };
  const { secret: _s, ...x } = o; return { event, kind: o.kind, at: nowISO(), object: x };
}
export async function send(h, event, o) {
  const base = { id: shortId(6), hook: h.id, name: h.name || h.host, event, title: titleOf(o), kind: o.kind, at: nowISO() }, t = performance.now(), end = (r) => { const e = { ...base, ms: Math.round(performance.now() - t), ...r }; keep(e); return e; };
  if (settings.peek('ai.localOnly', false)) return end({ ok: false, note: '純本機模式開著，沒有送出去' }); let url; try { url = await secrets.use(secretOf(h), h.host); } catch { return end({ ok: false, note: '找不到網址，請重新填一次' }); }
  const body = JSON.stringify(bodyOf(h, event, o)), opt = { method: 'POST', body, credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: body.length < 60000 };
  // Slack 不讓網頁先詢問，只能送簡單格式
  if (h.format !== 'slack') try { const r = await fetch(url, { ...opt, headers: { 'content-type': 'application/json' } }); return end({ ok: r.ok, status: r.status, note: r.ok ? '' : `對方回應 ${r.status}` }); } catch { if (navigator.onLine === false) return end({ ok: false, note: '沒有網路' }); }
  try { await fetch(url, { ...opt, mode: 'no-cors', headers: { 'content-type': 'text/plain' } }); return end({ ok: true, blind: true, note: '送出去了，但對方不讓網頁看到回應' }); } catch { return end({ ok: false, note: `連不到 ${h.host}` }); }
}
/** 前後對照 → 是哪一種事件；沒有要通知的回 null */
export function eventOf({ before: b, after: a }) { if (!a) return null; if (!b) return a.deletedAt ? null : 'create'; if (a.deletedAt) return b.deletedAt ? null : 'delete'; if (b.deletedAt) return 'create'; return a.status === 'done' && b.status !== 'done' ? 'done' : 'update'; }
// 打字時一直在存，同一個東西停下來兩秒才送一次；新增後馬上改名仍算新增
const wait = new Map(), RANK = { update: 0, done: 1, create: 2, delete: 3 };
export function bootHooks() {
  store.on((e) => {
    if (e.type !== 'change' || e.source === 'undo') return; const l = settings.peek('dev.hooks', []).filter((h) => h.on !== false); if (!l.length) return;
    for (const c of e.changes || []) { const ev = eventOf(c); if (!ev || !canShareWithAI(c.after) || kindInfo(c.after.kind).private || c.after.sample) continue; const w = wait.get(c.id) || {}; clearTimeout(w.t); if (w.ev === 'create' && ev === 'delete') { wait.delete(c.id); continue; } const best = w.ev && RANK[w.ev] > RANK[ev] ? w.ev : ev; wait.set(c.id, { ev: best, t: setTimeout(() => { wait.delete(c.id); const o = store.peek(c.id) || c.after; for (const h of l) if ((!h.kinds?.length || h.kinds.includes(o.kind)) && (!h.events?.length || h.events.includes(best))) send(h, best, o); }, 2000) }); }
  });
}
