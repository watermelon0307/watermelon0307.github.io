// 打開一串信：先說一句話、列出要做的事，再看信的內容。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { addDays, atISO, dateOf, diffDays, fmtDate, fmtRange, fmtRelDay, timeOf, today } from '../../core/time.mjs';
import { Avatar, Btn, Check, Chip, DateField, Empty, Icon, IconBtn, Note, ObjChip, Page, addLink, cx, download, lightbox, menu, prompt, sheet, toast, useAsync } from '../../core/ui.mjs';
import { aiReady } from '../../ai/agent.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { usePlace } from '../../ai/context.mjs';
import { CLASSES, asksBack, bossyIn, noReply, splitBody } from './rules.mjs';
import { oddSender } from './safe.mjs';
import { addLabel, addressOf, can, fileBlob, filesOf, keepFile, lastIn, lastOf, mailbox, nameOf, partner, personOf, setArchived, setClass, setDone, setRead, setSnooze, setStar, setWaiting, sizeText, snoozed, threadText, waitingOn } from './data.mjs';
import { asksIn, canLog, inviteIn, takeAsks, takeBill, takeInvite } from './turn.mjs';
import { digest, isForeign } from './reply.mjs';
import { leave } from './subs.mjs';
import { replyTo } from './outbox.mjs';
import { openCompose } from './compose.mjs';
import { MailBody, inspect } from './body.mjs';

const fail = (e) => toast(e.message, { tone: 'bad', ms: 6000 });
export const reply = (t, opt = {}) => { const m = lastIn(t); openCompose({ ...replyTo(t, m, opt), follow: 0, write: opt.write }); };
const many = (t) => { const box = mailbox(t.account), mine = addressOf(box).toLowerCase(), m = lastIn(t); return [...m.to, ...m.cc].filter((a) => a.email && a.email !== mine).length > 0; };
const archive = async (t, pane) => { const on = !t.archived; pane.go('#/mail'); try { const where = await setArchived([t], on); toast(on ? '封存了' : '放回收件匣', { action: { label: '復原', run: () => setArchived([store.peek(t.id)], !on).catch(fail) }, ...(where === 'here' && { icon: 'archive' }) }); } catch (e) { fail(e); } };
const LATER = () => { const t = today(), h = new Date().getHours(); return [h < 18 && ['今晚', atISO(t, '20:00')], ['明天早上', atISO(addDays(t, 1), '09:00')], ['這個週末', atISO(addDays(t, ((6 - (new Date().getDay() || 7)) % 7 + 7) % 7 || 7), '10:00')], ['下週一', atISO(addDays(t, ((8 - (new Date().getDay() || 7)) % 7) || 7), '09:00')]].filter(Boolean); };
export const snoozeMenu = (t, at) => menu(at, [...LATER().map(([label, v]) => ({ label, hint: `${fmtRelDay(v)} ${timeOf(v)}`, icon: 'clock', run: () => { setSnooze(t, v); toast(`${label}再提醒你`, { undo: true }); } })), snoozed(t) && { label: '不等了，放回來', icon: 'arrow-counter-clockwise', run: () => setSnooze(t, null) }], { title: '晚點再看' });
export const classMenu = (t, at) => menu(at, Object.entries(CLASSES).map(([k, c]) => ({ label: c.name, icon: c.icon, checked: t.cls === k, run: () => setClass(t, k) })), { title: '這封是' });
const waitMenu = (t, at) => menu(at, [[1, '明天還沒回'], [3, '三天沒回'], [7, '一週沒回']].map(([n, label]) => ({ label: label + '就提醒我', icon: 'bell', checked: t.waiting?.days === n, run: () => { setWaiting(t, n); toast('等對方回覆，到時候提醒你', { undo: true }); } })).concat(t.waiting ? [{ label: '不等了', icon: 'x', run: () => setWaiting(t, 0) }] : []), { title: '等對方回覆' });

/** 列表長按和信件頁的「更多」共用 */
export function threadMenu(t, pane, { page = false } = {}) {
  const box = t.account && mailbox(t.account); return [
    !page && { label: '回覆', icon: 'arrow-bend-up-left', run: () => reply(t) }, { label: t.done ? '放回要處理的' : '處理好了', icon: 'check', run: () => { setDone([t], !t.done); toast(t.done ? '放回來了' : '處理好了', { undo: true }); } }, { label: t.archived ? '放回收件匣' : '封存', icon: 'archive', run: () => archive(t, pane) }, '-',
    { label: t.starred ? '拿掉星號' : '加星號', icon: 'star', run: () => setStar(t, !t.starred).catch(fail) }, { label: t.unread ? '標成已讀' : '標成未讀', icon: 'envelope-simple', run: () => { setRead([t], t.unread); if (page) pane.go('#/mail'); } }, { label: '晚點再看', icon: 'clock', run: () => snoozeMenu(t) }, { label: '改分類', icon: 'tag', run: () => classMenu(t) }, lastOf(t).mine && { label: '等對方回覆', icon: 'bell', run: () => waitMenu(t) }, '-',
    page && { label: '翻譯', icon: 'translate', run: () => translateThread(t) }, box && can(box, 'update') && { label: '加 Gmail 標籤', icon: 'tag', run: async () => { const l = (await prompt({ title: '標籤名稱', placeholder: '例如 學校', ok: '加上' }))?.trim(); if (l) addLabel(t, l).then(() => toast(`加上「${l}」了`), fail); } }, page && { label: '連到其他內容', icon: 'link', run: () => addLink(t.id) }, lastOf(t).url && { label: '在 Gmail 打開', icon: 'arrow-square-out', run: () => open(lastOf(t).url, '_blank', 'noopener') }, { label: t.account ? '刪掉這裡的副本' : '移到垃圾桶', icon: 'trash', danger: true, run: () => { store.remove(t.id, { label: `刪除「${titleOf(t)}」` }); if (page) pane.go('#/mail'); toast(t.account ? '芝芝裡的刪掉了，信箱裡的還在' : '移到垃圾桶了', { undo: true }); } }
  ].filter(Boolean);
}
async function translateThread(t) {
  const m = lastIn(t), text = splitBody(m.text).main; return sheet(() => html`<${Translated} text=${text} />`, { title: '翻譯', size: 'm' });
}
function Translated({ text }) {
  const [out, err] = useAsync(async () => { const { translate } = await import('../translate/engine.mjs'), zh = (text.match(/[\u4e00-\u9fff]/g) || []).length > text.length * 0.2, r = await translate({ text, to: zh ? 'en' : 'zh-Hant' }); return typeof r === 'string' ? r : r.text || r.result; }, [text]);
  return err ? html`<${Empty} small icon="translate" title="翻不了" text=${err.message} />` : html`<div class="ml-text">${out || '正在翻譯…'}</div>`;
}

// ---------- 芝芝看過了 ----------
const dueText = (due) => (due ? `${fmtRelDay(due.date)}${due.time ? ' ' + due.time : ''}前` : '');
function Ask({ a, on, put }) {
  const pane = usePane(), o = a.had && store.get(a.had); if (o && !o.deletedAt) return html`<li class="is-had"><${Icon} n="check" /><span>${titleOf(o)}</span><button type="button" onClick=${() => pane.go(o.kind === 'event' ? `#/calendar/${dateOf(o.startAt)}/${o.id}` : '#/tasks/' + o.id)}>${o.kind === 'event' ? '在日程裡' : '在待辦裡'}</button></li>`;
  return html`<li><${Check} on=${on} onChange=${(v) => put({ on: v })} label=${`選取${a.title}`} /><div><input value=${a.title} aria-label="要做的事" onInput=${(e) => put({ title: e.target.value })} /><span><${DateField} size="s" value=${a.due} placeholder="沒有期限" icon=${a.kind === 'event' ? 'calendar-blank' : 'flag'} onChange=${(due) => put({ due, ...(!due && { dueTime: null, kind: 'task' }) })} />${a.dueTime && html`<small>${a.dueTime}</small>`}</span></div></li>`;
}
function Brief({ t, risky }) {
  const [asks] = useAsync(() => asksIn(t), [t.msgs.length, t.brief?.at, t.taken?.length]), [edit, setEdit] = useState({}), [busy, setBusy] = useState(false), list = (risky ? [] : asks || []).map((a) => ({ ...a, on: true, ...edit[a.key] })), left = list.filter((a) => !a.had), use = left.filter((a) => a.on && a.title.trim()), brief = t.brief?.n === lastOf(t).id ? t.brief : null, smart = aiReady('extract') && canShareWithAI(t) && !brief && !t.bulk, foreign = isForeign(splitBody(lastIn(t).text).main);
  const add = () => { takeAsks(t, use); toast(use.length > 1 ? `加了 ${use.length} 件事` : `「${use[0].title}」加進${use[0].kind === 'event' ? '日程' : '待辦'}了`, { undo: true }); setEdit({}); };
  const read = async () => { setBusy(true); try { const r = await digest(t); if (r) store.update(t.id, { brief: r }, { keepTime: true, label: '細讀信件' }); } catch (e) { fail(e); } finally { setBusy(false); } };
  return html`<section class="ml-brief"><h2><${Icon} n="sparkles" />芝芝看過</h2><p>${brief?.gist || t.gist.replace(/^你：/, '')}</p>${brief?.points?.length > 0 && html`<ul class="ml-points">${brief.points.map((p) => html`<li key=${p}>${p}</li>`)}</ul>`}
    ${list.length > 0 && html`<ul class="ml-asks">${list.map((a) => html`<${Ask} key=${a.key} a=${a} on=${a.on} put=${(p) => setEdit((x) => ({ ...x, [a.key]: { ...x[a.key], ...p } }))} />`)}</ul>`}
    ${(left.length > 0 || smart || foreign) && html`<footer>${left.length > 0 && html`<${Btn} size="s" icon="plus" disabled=${!use.length} onClick=${add}>${use.length > 1 ? `加這 ${use.length} 件` : use[0]?.kind === 'event' ? '加進日程' : '加進待辦'}</${Btn}>`}${smart && html`<${Btn} size="s" kind="plain" icon="sparkles" busy=${busy} onClick=${read}>細讀一次</${Btn}>`}${foreign && html`<${Btn} size="s" kind="plain" icon="translate" onClick=${() => translateThread(t)}>翻成中文</${Btn}>`}</footer>`}</section>`;
}
function Invite({ t }) {
  const pane = usePane(), v = useMemo(() => { try { return inviteIn(t); } catch { return null; } }, [t.msgs.length, store.all('event').length]); if (!v) return null; const { ev, had, state } = v, when = ev.allDay ? fmtDate(ev.startAt) : `${fmtDate(ev.startAt)} ${fmtRange(ev.startAt, ev.endAt)}`;
  const go = () => pane.go(`#/calendar/${dateOf(had.startAt)}/${had.id}`), take = () => { const id = takeInvite(t); toast(state === 'off' ? '從日程拿掉了' : state === 'moved' ? '時間更新了' : '加進日程了', { undo: true, ...(id && { icon: 'calendar-check' }) }); };
  return html`<section class="ml-card"><${Icon} n="calendar-blank" size=${22} /><div><b>${ev.title}</b><span>${when}</span>${ev.location && html`<span>${ev.location}</span>`}${state === 'off' && html`<em>對方取消了</em>`}${state === 'moved' && html`<em>時間或地點改了</em>`}</div>${state === 'same' ? html`<${Btn} size="s" kind="plain" onClick=${go}>已在日程</${Btn}>` : state === 'off' && !had ? null : html`<${Btn} size="s" onClick=${take}>${state === 'off' ? '從日程拿掉' : state === 'moved' ? '更新日程' : '加進日程'}</${Btn}>`}</section>`;
}
function Bill({ t }) {
  const made = store.linksOf(t.id).map((l) => store.get(l.id)).find((o) => o?.kind === 'expense' && !o.deletedAt); if (!t.amount || t.cls !== 'bill' || !canLog()) return null;
  return html`<section class="ml-card"><${Icon} n="receipt" size=${22} /><div><b>${t.amount.text}</b>${t.deadline && html`<span>${dueText(t.deadline)}</span>`}</div>${made ? html`<${Btn} size="s" kind="plain" disabled>已經記帳</${Btn}>` : html`<${Btn} size="s" onClick=${() => takeBill(t).then(() => toast('記成花費了', { undo: true }), fail)}>記成花費</${Btn}>`}</section>`;
}
function Warnings({ t, look }) {
  const m = lastIn(t), odd = oddSender(m.from), lies = look?.lies || [], bossy = useMemo(() => bossyIn(splitBody(m.text).main, look?.hidden || ''), [m.id, look]);
  return html`${(odd || lies.length > 0) && html`<${Note} tone="bad">${odd ? `${odd}。` : `信裡的連結和寫的不一樣，按下去會到 ${lies[0]}。`}先不要點，也不要給資料。</${Note}>`}${bossy.length > 0 && html`<${Note} tone="warn" icon="shield-check"><b>這封信想指揮 AI</b><br />「${bossy[0].text}」${bossy[0].hidden ? '，而且藏起來不讓你看到' : ''}。芝芝不會照做。</${Note}>`}`;
}

// ---------- 一封一封 ----------
function FileTile({ t, m, f }) {
  const pane = usePane(), [busy, setBusy] = useState(false), kept = f.mediaId && store.get(f.mediaId), ok = kept && !kept.deletedAt, run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const keep = () => run(async () => { await keepFile(t, m.id, f); toast('收進檔案了', { undo: true }); }), see = () => run(async () => { const b = await fileBlob(t, m.id, f), u = URL.createObjectURL(b); if (/^image\//.test(b.type || f.mime)) lightbox([{ url: u, caption: f.name }]); else open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 12e4); }), save = () => run(async () => download(await fileBlob(t, m.id, f), f.name, f.mime));
  return html`<div class="ml-file"><button type="button" onClick=${/^(image|application\/pdf|text\/plain)/.test(f.mime) ? see : save}><${Icon} n=${/^image\//.test(f.mime) ? 'image' : /pdf/.test(f.mime) ? 'file-pdf' : /calendar/.test(f.mime) ? 'calendar-blank' : 'file'} /><span><b>${f.name}</b><small>${busy ? '正在拿' : ok ? '已收進檔案' : sizeText(f.size)}</small></span></button><${IconBtn} n="dots-three" size="s" label=${`${f.name}的選項`} onClick=${(e) => menu(e.currentTarget, [ok ? { label: '在檔案裡打開', icon: 'folder-open', run: () => pane.go('#/files/' + f.mediaId) } : { label: '收進檔案', icon: 'folder-plus', run: keep }, { label: '下載', icon: 'download', run: save }], { title: f.name })} /></div>`;
}
async function whoMenu(e, a) { const p = personOf(a.email), pane = await import('../../core/router.mjs'); menu(e, [p ? { label: '打開他的名片', icon: 'address-book', run: () => pane.go('#/contacts/' + p.id) } : { label: '加進名片夾', icon: 'user-plus', run: async () => (await import('../contacts/form.mjs')).openPerson(null, { title: a.name, emails: [{ label: '個人', value: a.email }] }) }, { label: '看他寄的信', icon: 'magnifying-glass', run: () => pane.go('#/mail?q=' + encodeURIComponent(a.email)) }, { label: '寫信給他', icon: 'pencil-simple', run: () => openCompose({ to: [a] }) }], { title: a.email }); }
function Message({ t, m, open: first }) {
  const [open, setOpen] = useState(first), [more, setMore] = useState(false), files = m.files.filter((f) => !f.inline && !(f.cid && /^image\//.test(f.mime))), who = m.mine ? '你' : nameOf(m.from), when = `${fmtDate(m.at, { week: false })} ${timeOf(m.at)}`;
  if (!open) return html`<button type="button" class="ml-shut" onClick=${() => setOpen(true)}><${Avatar} name=${who} size=${28} /><b>${who}</b><span>${splitBody(m.text).main.replace(/\s+/g, ' ').slice(0, 80)}</span><time>${fmtDate(m.at, { week: false })}</time></button>`;
  const names = (l) => l.map((a) => a.name || a.email).join('、');
  return html`<article class="ml-msg"><header><button type="button" class="ml-face" aria-label=${`${who}的選項`} onClick=${(e) => m.from?.email && whoMenu(e.currentTarget, m.from)}><${Avatar} name=${who} src=${personOf(m.from?.email)?.avatar} size=${38} /></button><div><b>${who}</b><button type="button" class="ml-to-line" onClick=${() => setMore(!more)}>${more ? m.from?.email : `給 ${m.to.length ? names(m.to.slice(0, 2)) + (m.to.length > 2 ? ` 等 ${m.to.length} 人` : '') : '你'}`}<${Icon} n="caret-down" size=${13} /></button></div><time>${when}</time></header>
    ${more && html`<dl class="ml-heads"><div><dt>寄件人</dt><dd>${m.from?.name} ${m.from?.email}</dd></div><div><dt>收件人</dt><dd>${m.to.map((a) => a.email).join('、') || '沒有寫'}</dd></div>${m.cc.length > 0 && html`<div><dt>副本</dt><dd>${m.cc.map((a) => a.email).join('、')}</dd></div>`}${m.replyTo && m.replyTo.email !== m.from?.email && html`<div><dt>回信會到</dt><dd>${m.replyTo.email}</dd></div>`}</dl>`}
    <${MailBody} t=${t} m=${m} />${files.length > 0 && html`<div class="ml-tiles">${files.map((f) => html`<${FileTile} key=${f.id} t=${t} m=${m} f=${f} />`)}</div>`}</article>`;
}

export function Reader({ id }) {
  const pane = usePane(), t = store.get(id), narrow = pane.size === 'narrow', ok = t && !t.deletedAt && t.kind === 'mail' && t.msgs?.length > 0, made = ok ? store.linksOf(id).map((l) => l.id).filter((x) => { const o = store.get(x); return o && !o.deletedAt && o.kind !== 'maildraft'; }) : [], seen = useRef(''), [look] = useAsync(async () => (ok ? inspect(lastIn(t)) : null), [id, t?.msgs?.length]), risky = !!look?.lies.length || (ok && !!oddSender(lastIn(t).from)), talk = ok && !noReply(t) && !risky;
  usePlace(ok ? { title: `信件：${titleOf(t)}`, ids: [id] } : null);
  // 停一下才算讀過，滑過去不算
  useEffect(() => { if (!ok || !t.unread || seen.current === t.at) return; const x = setTimeout(() => { seen.current = t.at; setRead([store.peek(id)]); }, 900); return () => clearTimeout(x); }, [id, t?.unread]);
  if (!ok) return html`<${Page} title="信件" back=${narrow}><${Empty} icon="envelope-simple" title="找不到這封信" action=${t?.deletedAt && html`<${Btn} onClick=${() => store.restore(id)}>放回來</${Btn}>`} /></${Page}>`;
  const c = CLASSES[t.cls], n = t.msgs.length, last = lastOf(t), files = filesOf(t), wait = waitingOn(t) && diffDays(dateOf(t.waiting.since), today());
  return html`<${Page} title=${null} class="ml-page" back=${narrow} actions=${html`<${IconBtn} n="check" label=${t.done ? '放回要處理的' : '處理好了'} on=${t.done} onClick=${() => { setDone([t], !t.done); toast(t.done ? '放回來了' : '處理好了', { undo: true }); }} /><${IconBtn} n="archive" label=${t.archived ? '放回收件匣' : '封存'} onClick=${() => archive(t, pane)} />`} more=${() => [!talk && { label: '回覆', icon: 'arrow-bend-up-left', run: () => reply(t) }, ...threadMenu(t, pane, { page: true })].filter(Boolean)} foot=${talk && html`<div class="ml-foot"><${Btn} kind="primary" size="l" icon="arrow-bend-up-left" onClick=${() => reply(t)}>回覆</${Btn}>${many(t) && html`<${Btn} size="l" onClick=${() => reply(t, { all: true })}>全部回覆</${Btn}>`}<${Btn} size="l" icon="sparkles" class="is-ai" onClick=${() => reply(t, { write: true })}>${asksBack(last.text) || t.cls === 'reply' ? '幫我回' : '擬草稿'}</${Btn}></div>`}>
    <h1 class="ml-h">${t.starred && html`<${Icon} n="star" class="ml-star" />`}${titleOf(t)}</h1><div class="ml-meta"><${Chip} tone=${c.tone} icon=${c.icon} onClick=${(e) => classMenu(t, e.currentTarget)}>${c.name}</${Chip}>${t.deadline && html`<${Chip} icon="clock">${dueText(t.deadline)}</${Chip}>`}${wait !== false && t.waiting && html`<${Chip} icon="bell" onClick=${(e) => waitMenu(t, e.currentTarget)}>等回覆${wait > 0 ? ` ${wait} 天` : ''}</${Chip}>`}${snoozed(t) && html`<${Chip} icon="clock" onClick=${(e) => snoozeMenu(t, e.currentTarget)}>${fmtRelDay(t.snooze)}再看</${Chip}>`}${t.unsub && t.bulk && html`<${Chip} icon="bell-slash" onClick=${() => leave({ email: lastIn(t).from.email, unsub: t.unsub })}>退訂</${Chip}>`}${files.length > 1 && html`<${Chip} icon="folder-plus" onClick=${async () => { try { let k = 0; for (const f of files) { await keepFile(store.peek(id), f.msg, f); k++; } toast(`${k} 個附件收進檔案了`); } catch (e) { fail(e); } }}>附件都收進檔案</${Chip}>`}</div>
    <div class="ml-top"><${Warnings} t=${t} look=${look} />${!last.mine && html`<${Brief} key=${id + n} t=${t} risky=${risky} />`}<${Invite} t=${t} /><${Bill} t=${t} /></div>
    <div class="ml-list">${t.msgs.map((m, i) => html`<${Message} key=${m.id} t=${t} m=${m} open=${i === n - 1 || (i === n - 2 && last.mine)} />`)}</div>
    ${made.length > 0 && html`<div class="ml-made"><small>從這封信來的</small><div class="cz-chips">${made.map((x) => html`<${ObjChip} key=${x} id=${x} />`)}</div></div>`}</${Page}>`;
}
