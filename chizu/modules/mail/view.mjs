// 信件：先看「要你處理」的，其他的收在下面。
//   #/mail 清單　/<編號> 一串信　/draft/<編號> 草稿　/subs 訂閱整理　?q= 帶著搜尋字
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { openSplit, usePane } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { dateOf, diffDays, fmtRelDay, fmtShort, timeOf, today } from '../../core/time.mjs';
import { Avatar, Btn, Chip, Duo, Empty, Icon, Note, Page, Search, Spinner, cx, menu, toast, useDebounced, useFileDrop, useMore, usePress } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { CLASSES } from './rules.mjs';
import { byTime, can, filesOf, hasOlder, isExpired, isMine, lastOf, lastSync, mailboxes, mineFirst, nameOf, partner, personOf, pullOlder, reauth, searchFar, snoozed, sync, syncing, takeBack, threads, waitingOn } from './data.mjs';
import { drafts, tick } from './outbox.mjs';
import { openCompose } from './compose.mjs';
import { Reader, threadMenu } from './reader.mjs';
import { openImport, openPaste } from './import.mjs';
import { Subs } from './subs.mjs';

const CONNECT = '#/agents/connect/gmail?need=read,create,update,external&back=' + encodeURIComponent('#/mail');
export default function Mail({ path, query }) {
  const [a, b] = path, pane = usePane(), empty = !threads().length && !drafts().length && !mailboxes().length;
  useEffect(() => { if (a === 'draft' && b) { pane.go('#/mail'); if (store.peek(b)) openCompose({ id: b }); } }, [a, b]);
  if (a === 'subs') return html`<${Subs} />`; if (empty && (!a || a === 'draft')) return html`<${First} />`; const id = a && a !== 'draft' ? a : '';
  return html`<${Duo} id="mail" width=${372} min=${300} open=${!!id} list=${html`<${Inbox} on=${id} q0=${query?.q || ''} key=${query?.q || ''} />`} detail=${id ? html`<${Reader} key=${id} id=${id} />` : html`<${Idle} />`} />`;
}
function First() {
  const pane = usePane(), box = useRef(); useFileDrop(box, ({ files }) => files.length && openImport(files));
  return html`<div class="ml-first" ref=${box}><${Page} title="信件"><${Empty} art=${html`<${Chizu} state="read" size=${132} label="" />`} title="把信箱接進來" text="芝芝幫你看出哪些要回、哪些有期限。" action=${html`<div class="ml-first-b"><${Btn} kind="primary" size="l" icon="envelope-simple" onClick=${() => pane.go(CONNECT)}>接 Gmail</${Btn}><${Btn} size="l" icon="upload" onClick=${() => openImport()}>匯入信件檔</${Btn}><${Btn} size="l" icon="textbox" onClick=${openPaste}>貼一封信</${Btn}></div>`} />
    <dl class="ml-others"><div><dt>Outlook、iCloud、學校信箱</dt><dd>瀏覽器連不到一般信箱的收信方式（IMAP）。到那個信箱設定自動轉寄到 Gmail，或把信存成 .eml、.mbox 匯進來。</dd></div></dl></${Page}></div>`;
}
/** 寬畫面還沒點信時的右半邊 */
function Idle() {
  const n = mineFirst(threads()).length, wait = threads().filter(waitingOn); return html`<${Page} title=${null} class="ml-idle"><${Empty} art=${html`<${Chizu} state=${n ? 'read' : 'done'} size=${120} label="" />`} title=${n ? `有 ${n} 封等你處理` : '都處理完了'} text=${wait.length ? `另外有 ${wait.length} 封在等對方回覆。` : n ? '從最急的開始看。' : ''} /></${Page}>`;
}

export const whenText = (at) => { const n = diffDays(dateOf(at), today()); return n === 0 ? timeOf(at) : n > 0 && n < 7 ? fmtRelDay(dateOf(at)) : fmtShort(at); };
export function MailRow({ t, on, full, onOpen }) {
  const pane = usePane(), who = partner(t), name = (lastOf(t).mine && t.msgs.every((m) => m.mine) ? '給 ' : '') + nameOf(who), href = '#/mail/' + t.id, c = CLASSES[t.cls], files = filesOf(t).length;
  const press = usePress((at) => menu(at, threadMenu(t, pane), { title: titleOf(t) }), (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (onOpen) onOpen(); if (e.altKey) openSplit(href); else pane.go(href); });
  return html`<a class=${cx('ml-row', on && 'is-on', t.unread && 'is-new', full && 'is-full')} href=${href} ...${press}><${Avatar} name=${name.replace(/^給 /, '')} src=${personOf(who?.email)?.avatar} size=${full ? 38 : 32} /><span><span class="ml-r1"><b>${name}</b>${t.msgs.length > 1 && html`<i>${t.msgs.length}</i>`}${t.starred && html`<${Icon} n="star" class="ml-star" />`}<time>${whenText(t.at)}</time></span><span class="ml-r2">${full || !t.title ? t.gist : html`${titleOf(t)}`}</span>${full && html`<span class="ml-r3"><em class=${'t-' + c.tone}>${c.name}</em>${t.amount && html`<span>${t.amount.text}</span>`}${t.deadline && html`<span class=${cx(t.deadline.date <= today() && 'is-late')}>${fmtRelDay(t.deadline.date)}前</span>`}${files > 0 && html`<span><${Icon} n="paperclip" size=${13} />${files}</span>`}</span>`}</span></a>`;
}
function DraftRow({ d }) { const state = d.state === 'queued' ? `${fmtRelDay(d.sendAt)} ${timeOf(d.sendAt)} 寄` : d.state === 'late' ? '過了時間，還沒寄' : d.state === 'failed' ? '沒有寄出' : '草稿'; return html`<button type="button" class="ml-row is-full" onClick=${() => openCompose({ id: d.id })}><span class="ml-pen"><${Icon} n=${d.state === 'queued' ? 'clock' : 'pencil-simple'} /></span><span><span class="ml-r1"><b>${d.to.map((a) => a.name || a.email).join('、') || '還沒填收件人'}</b><time>${whenText(d.updatedAt)}</time></span><span class="ml-r2">${d.subject || d.body.slice(0, 60) || '（沒有主旨）'}</span><span class="ml-r3"><em class=${d.state === 'failed' || d.state === 'late' ? 't-strawberry' : d.state === 'queued' ? 't-sea' : 't-cocoa'}>${state}</em></span></span></button>`; }

const textsOf = (t) => [titleOf(t), t.gist, ...t.msgs.flatMap((m) => [m.from?.name, m.from?.email, ...m.to.map((a) => a.email), m.text.slice(0, 4000), ...m.files.map((f) => f.name)])];
const VIEWS = { reply: (t) => t.cls === 'reply' && isMine(t), todo: (t) => t.cls === 'todo' && isMine(t), bill: (t) => t.cls === 'bill' && !t.archived, wait: waitingOn, later: (t) => t.cls === 'later' && !t.archived, notice: (t) => t.cls === 'notice' && !t.archived, news: (t) => t.cls === 'news' && !t.archived, snooze: (t) => snoozed(t), star: (t) => t.starred, away: (t) => t.archived };
const NAMES = { ...Object.fromEntries(Object.entries(CLASSES).map(([k, c]) => [k, c.name])), wait: '等回覆', snooze: '晚點再看', star: '星號', away: '已封存', draft: '草稿' };

function Inbox({ on, q0 }) {
  const pane = usePane(), all = threads(), notes = drafts(), box = useRef(), [q, setQ] = useState(q0), [slow, setSlow] = useState(q0), late = useDebounced(setSlow, 220), [view, setView] = useState(''), [far, setFar] = useState(null), [busy, setBusy] = useState(''), s = syncing.value, key = slow.trim(), boxes = mailboxes();
  useFileDrop(box, ({ files }) => files.length && openImport(files)); useEffect(() => { tick(); takeBack().then((back) => { if (boxes.length && (back || Date.now() - lastSync() > 18e4)) return sync({ quiet: true }); }).catch((e) => toast(e.message, { tone: 'bad' })); }, []);
  const again = () => reauth(s.error.conn).then(() => sync({ check: true })).catch((e) => e.code !== 'stopped' && toast(e.message, { tone: 'bad' }));
  const open = all.filter((t) => !t.archived && !snoozed(t)), mine = mineFirst(open), rest = byTime(open.filter((t) => !isMine(t))), news = rest.filter((t) => t.cls === 'news'), plain = rest.filter((t) => t.cls !== 'news');
  const found = useMemo(() => (key ? byTime(all.filter((t) => (far?.includes(t.id)) || has(textsOf(t), key))) : view && VIEWS[view] ? (isDueView(view) ? mineFirst(all.filter(VIEWS[view])).concat(byTime(all.filter((t) => VIEWS[view](t) && !isMine(t)))) : byTime(all.filter(VIEWS[view]))) : null), [all, key, view, far]), shown = found || plain, [n, mark] = useMore(shown.length, 40);
  const chips = ['reply', 'todo', 'bill', 'wait', 'draft', 'later', 'notice', 'news', 'snooze', 'star', 'away'].map((k) => [k, k === 'draft' ? notes.length : all.filter(VIEWS[k]).length]).filter(([k, c]) => c || k === view);
  const more = [{ label: '收新信', icon: 'arrow-clockwise', disabled: !boxes.length, run: () => sync({ check: true }).then((k) => !syncing.peek().error && toast(k ? `收到 ${k} 封` : '沒有新信')) }, { label: '整理訂閱', icon: 'newspaper', run: () => pane.go('#/mail/subs') }, '-', { label: '匯入信件檔', icon: 'upload', run: () => openImport() }, { label: '貼一封信進來', icon: 'textbox', run: openPaste }, '-', { label: '信件設定', icon: 'gear-six', run: () => pane.go('#/settings/mail') }];
  const askFar = async () => { setBusy('far'); try { const ids = await searchFar(key); setFar(ids); if (!ids.length) toast('Gmail 裡也沒有'); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(''); } }, older = async () => { setBusy('old'); try { const k = await pullOlder(); toast(k ? `多收了 ${k} 封` : '沒有更早的了'); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(''); } };
  return html`<div class="ml-l" ref=${box}><${Page} title="信件" actions=${html`<${Btn} kind=${on ? 'soft' : 'primary'} icon="pencil-simple" onClick=${() => openCompose()}>寫信</${Btn}>`} more=${more}>
    <${Search} value=${q} placeholder="找信、寄件人、附件" onInput=${(v) => { setQ(v); setFar(null); late(v); }} />
    ${chips.length > 0 && !key && html`<div class="ml-chips" role="group" aria-label="看哪些">${view && html`<${Chip} icon="x" on onClick=${() => setView('')}>${NAMES[view]}</${Chip}>`}${chips.filter(([k]) => k !== view).map(([k, c]) => html`<${Chip} key=${k} onClick=${() => setView(k)}>${NAMES[k]}${['news', 'notice', 'later', 'away', 'star'].includes(k) ? '' : ` ${c}`}</${Chip}>`)}</div>`}
    ${s.on ? html`<p class="ml-state"><${Spinner} size=${14} />正在收信${s.got ? `，${s.got} 封` : ''}</p>` : s.error && html`<${Note} tone=${s.error.code === 'offline' || isExpired(s.error) ? 'info' : 'bad'} action=${s.error.conn && (isExpired(s.error) ? html`<${Btn} size="s" onClick=${again}>重新授權</${Btn}>` : html`<${Btn} size="s" onClick=${() => pane.go('#/agents/connect/' + s.error.conn)}>看連線</${Btn}>`)}>${isExpired(s.error) ? 'Google 的授權到期了，按一次就能繼續收信' : s.error.message}</${Note}>`}
    ${boxes.length > 0 && !boxes.some((c) => can(c, 'read')) && html`<${Note} action=${html`<${Btn} size="s" onClick=${() => pane.go('#/agents/connect/' + boxes[0].id)}>看連線</${Btn}>`}>這個信箱只開了寄信，要收信得打開「讀取」。</${Note}>`}
    ${view === 'draft' && !key ? notes.map((d) => html`<${DraftRow} key=${d.id} d=${d} />`) : found ? html`${found.slice(0, n).map((t) => html`<${MailRow} key=${t.id} t=${t} on=${t.id === on} full=${isMine(t) || !!key} />`)}${mark}${!found.length && html`<${Empty} small icon="envelope-simple" title=${key ? `這裡沒有「${key}」` : '這裡是空的'} />`}${key && boxes.length > 0 && !far && html`<${Btn} block icon="magnifying-glass" busy=${busy === 'far'} onClick=${askFar}>到 Gmail 裡找</${Btn}>`}` : html`
      ${mine.length > 0 && html`<section class="ml-sec"><h2>要你處理<small>${mine.length}</small></h2>${mine.map((t) => html`<${MailRow} key=${t.id} t=${t} on=${t.id === on} full />`)}</section>`}
      ${!mine.length && plain.length > 0 && html`<p class="ml-clear"><${Icon} n="check" />要處理的都處理完了</p>`}
      ${(plain.length > 0 || news.length > 0) && html`<section class="ml-sec"><h2>其他</h2>${news.length > 0 && html`<button type="button" class="ml-row ml-news" onClick=${() => setView('news')}><span class="ml-pen t-matcha"><${Icon} n="newspaper" /></span><span><span class="ml-r1"><b>訂閱</b><i>${news.length}</i><time>${whenText(news[0].at)}</time></span><span class="ml-r2">${[...new Set(news.map((t) => nameOf(partner(t))))].slice(0, 4).join('、')}</span></span></button>`}${plain.slice(0, n).map((t) => html`<${MailRow} key=${t.id} t=${t} on=${t.id === on} />`)}${mark}</section>`}
      ${!open.length && html`<${Empty} small icon="tray" title="收件匣是空的" action=${boxes.length > 0 && html`<${Btn} icon="arrow-clockwise" onClick=${() => sync({ check: true })}>收新信</${Btn}>`} />`}${hasOlder() && open.length > 0 && html`<${Btn} kind="plain" block busy=${busy === 'old'} onClick=${older}>再收更早的信</${Btn}>`}`}
  </${Page}></div>`;
}
const isDueView = (v) => ['reply', 'todo', 'bill'].includes(v);
