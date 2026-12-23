// 訂閱整理：大量寄來的信照寄件人算一算，不想收的自己按退訂。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { dateOf, diffDays, fmtRelDay, today } from '../../core/time.mjs';
import { Avatar, Btn, Empty, IconBtn, Page, Seg, menu, toast } from '../../core/ui.mjs';
import { openLink } from './body.mjs';
import { lastIn, nameOf, setArchived, threads } from './data.mjs';
import { openCompose } from './compose.mjs';

/** 同一個寄件人的大量信收成一筆 → [{ email, name, list, n, last, gap, unread, unsub }] */
export function senders(all, now = today()) {
  const by = new Map(); for (const t of all) { if (!t.bulk || t.cls === 'bill') continue; const m = lastIn(t); if (!m.from?.email) continue; (by.get(m.from.email) || by.set(m.from.email, []).get(m.from.email)).push(t); }
  return [...by].map(([email, list]) => { const l = list.sort((a, b) => (a.at < b.at ? 1 : -1)), days = diffDays(dateOf(l[l.length - 1].at), now) || 1; return { email, name: lastIn(l[0]).from.name || nameOf(lastIn(l[0]).from), list: l, n: l.length, last: l[0].at, gap: l.length > 1 ? days / l.length : 0, unread: l.filter((t) => t.unread).length, unsub: l.find((t) => t.unsub)?.unsub || null }; }).sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1));
}
const oftenText = (x) => (x.gap ? (x.gap < 1.5 ? '幾乎每天' : x.gap < 5 ? `每 ${Math.round(x.gap)} 天` : x.gap < 10 ? '每週' : x.gap < 40 ? '每個月' : '偶爾') : '收過一封');
/** 退訂只幫忙把門打開：網頁先給看真的網址，要寄信的先寫好放在草稿 */
export function leave(x) {
  settings.set('mail.left', (o) => ({ ...o, [x.email]: today() })); if (x.unsub.url) return openLink(x.unsub.url, ''); const u = new URL(x.unsub.mail), p = new URLSearchParams(u.search); return openCompose({ to: [{ name: '', email: decodeURIComponent(u.pathname).toLowerCase() }], subject: p.get('subject') || 'unsubscribe', body: p.get('body') || 'unsubscribe' });
}
export function Subs() {
  const pane = usePane(), all = threads(), list = useMemo(() => senders(all), [all]), keep = settings.get('mail.keep', {}), left = settings.get('mail.left', {}), [tab, setTab] = useState('all'), rows = list.filter((x) => (tab === 'keep' ? keep[x.email] : !keep[x.email])), setKeep = (x, on) => settings.set('mail.keep', (o) => ({ ...o, [x.email]: on || undefined }));
  const away = async (x) => { const l = x.list.filter((t) => !t.archived); try { await setArchived(l); toast(`封存了 ${l.length} 封`, { action: { label: '復原', run: () => setArchived(l, false).catch(() => {}) } }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<${Page} title="訂閱整理" back=${() => pane.go('#/mail')} tabs=${list.some((x) => keep[x.email]) && html`<${Seg} value=${tab} label="看哪些" options=${[{ v: 'all', label: '還沒決定' }, { v: 'keep', label: '想留著的' }]} onChange=${setTab} />`}><div class="ml-subs">${rows.map((x) => html`<div key=${x.email} class="ml-sub"><${Avatar} name=${x.name} size=${38} /><button type="button" onClick=${() => pane.go('#/mail?q=' + encodeURIComponent(x.email))}><b>${x.name}</b><small>${[`${x.n} 封`, oftenText(x), x.unread === x.n && x.n > 1 ? '都沒打開過' : `上次${fmtRelDay(dateOf(x.last))}`].join('・')}</small></button>${left[x.email] ? html`<span class="ml-left">${diffDays(left[x.email], dateOf(x.last)) > 3 ? '退過，還在寄' : '按過退訂了'}</span>` : x.unsub && html`<${Btn} size="s" onClick=${() => leave(x)}>退訂</${Btn}>`}<${IconBtn} n="dots-three" label=${`${x.name}的選項`} onClick=${(e) => menu(e.currentTarget, [{ label: keep[x.email] ? '不留了' : '想留著', icon: 'star', run: () => setKeep(x, !keep[x.email]) }, { label: '都封存', icon: 'archive', run: () => away(x) }, left[x.email] && x.unsub && { label: '再退一次', icon: 'arrow-clockwise', run: () => leave(x) }], { title: x.name })} /></div>`)}</div>
    ${!rows.length && html`<${Empty} small icon="newspaper" title=${tab === 'keep' ? '還沒有標成想留著的' : '沒有訂閱信'} text=${tab === 'keep' ? '' : '電子報、廣告、通知信會照寄件人列在這裡。'} />`}</${Page}>`;
}
