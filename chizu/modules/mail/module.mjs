import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';
import { timeOf } from '../../core/time.mjs';

const mails = () => store.all('mail').filter((t) => t.msgs?.length), last = (t) => t.msgs[t.msgs.length - 1], who = (a) => a?.name || a?.email || '';
// 和 data.mjs 的 isMine 同一個意思；側欄的數字不值得把整套信件程式載進來
const waits = (t, now) => ['reply', 'todo', 'bill'].includes(t.cls) && !t.done && !t.archived && !(Date.parse(t.snooze) > now) && !last(t).mine;

/** 對方太久沒回、說好晚點看的、過了時間還沒寄的 */
function reminders({ from, to }) {
  const out = [], put = (key, iso, title, body, id, icon) => { const at = Date.parse(iso); if (at >= from && at <= to) out.push({ key: `mail:${key}`, at, title, body, icon, open: id }); };
  for (const t of mails()) { if (t.waiting && last(t).mine && !t.archived) put(`wait:${t.id}:${t.waiting.until}`, t.waiting.until, `${who(last(t).to?.[0])}還沒回信`, t.title, '#/mail/' + t.id, 'bell'); if (t.snooze) put(`later:${t.id}:${t.snooze}`, t.snooze, '說好晚點看的信', t.title, '#/mail/' + t.id, 'envelope-simple'); }
  for (const d of store.all('maildraft')) if (d.state === 'late') put(`late:${d.id}`, d.updatedAt, `本來要 ${timeOf(d.sendAt)} 寄的信還沒寄`, d.subject, '#/mail/draft/' + d.id, 'clock'); return out;
}
let tried = 0;                                                                     // 收不到（授權到期）時也要等十五分鐘再試，不能每半分鐘敲一次門
function background() {
  if (store.all('maildraft').some((d) => d.state === 'queued' && Date.parse(d.sendAt) <= Date.now())) import('./outbox.mjs').then((m) => m.tick());
  const seen = Object.values(settings.peek('mail.state', {})).map((s) => s?.at || 0); if (seen.length && settings.peek('mail.auto', true) && !document.hidden && navigator.onLine && Date.now() - Math.max(tried, ...seen) > 15 * 6e4) { tried = Date.now(); import('./data.mjs').then((m) => m.sync({ quiet: true })); }
}

export default defineModule({
  id: 'mail', name: '信件', en: 'Mail', icon: 'envelope-simple', tint: 'caramel', group: 'ai', order: 7, base: import.meta.url, desc: '讀信、摘要、轉待辦、草稿與追蹤', keywords: '郵件 email 信箱 gmail 寄信 退訂 訂閱',
  kinds: [
    { kind: 'mail', name: '信件', icon: 'envelope-simple', color: 'caramel', recent: false, route: (o) => '#/mail/' + o.id, when: (o) => o.at, sub: (o) => who(o.msgs?.find((m) => !m.mine)?.from || o.msgs?.[0]?.to?.[0]), text: (o) => [o.title, ...(o.msgs || []).slice(-6).flatMap((m) => [m.from?.name, m.from?.email, String(m.text || '').slice(0, 3000), ...(m.files || []).map((f) => f.name)])].filter(Boolean).join('\n') },
    { kind: 'maildraft', name: '信件草稿', icon: 'pencil-simple', color: 'caramel', recent: false, linkable: false, route: (o) => '#/mail/draft/' + o.id, sub: (o) => who(o.to?.[0]), text: (o) => [o.subject, o.body].filter(Boolean).join('\n') }
  ],
  badge: () => { const now = Date.now(); return mails().filter((t) => waits(t, now)).length || null; },
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'mail.new', title: '寫信', icon: 'pencil-simple', keywords: 'email 郵件 寄', run: async () => (await import('./compose.mjs')).openCompose() }, { id: 'mail.import', title: '匯入信件檔', icon: 'upload', keywords: 'eml mbox outlook', run: async () => (await import('./import.mjs')).openImport() }, { id: 'mail.subs', title: '整理訂閱信', icon: 'newspaper', keywords: '退訂 電子報 廣告', run: () => go('#/mail/subs') }],
  widgets: [{ id: 'mail.mine', title: '要處理的信', desc: '要回的、要做的、要繳的', icon: 'envelope-simple', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs') }],
  settings: [{ id: 'mail', title: '信件', icon: 'envelope-simple', order: 45, load: () => import('./settings.mjs') }],
  onBoot() { addReminders('mail', async (range) => reminders(range)); setInterval(background, 3e4); setTimeout(background, 8000); }
});
