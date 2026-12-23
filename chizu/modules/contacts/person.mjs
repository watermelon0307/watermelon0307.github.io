// 一個人：先看得到怎麼找他、上次聊到哪裡，再往下是和他有關的所有東西。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { dateOf, diffDays, fmtRelDay, today } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Area, Avatar, Btn, Chip, Empty, Icon, IconBtn, Img, Page, copyText, cx, lightbox, objectMenu, pickObject, toast } from '../../core/ui.mjs';
import { mapUrl, useRelations } from '../objects/data.mjs';
import { RelPanel } from '../objects/relations.mjs';
import { openLink } from '../objects/sheets.mjs';
import { openMerge } from '../objects/merge-page.mjs';
import { EVERY, birthdayLine, lastOf, listOf, nextOf, showPhone, smsUrl, telUrl, val } from './data.mjs';
import { openPerson } from './form.mjs';
import { socialUrl } from './vcard.mjs';
import { openGift, openLog, openQR, sharePerson } from './sheets.mjs';

async function mergeWith(p) { const t = await pickObject(['person'], { not: [p.id], title: '和誰是同一個人' }); if (t) openMerge(p.id, t.id); }
export const personMenu = (p) => objectMenu(p, { hide: ['rename', 'dup', 'link', 'copy'], extra: [{ label: '記下聯絡過', icon: 'chat-circle', run: () => openLog(p.id) }, { label: '記一份禮物', icon: 'gift', run: () => openGift(p.id) }, { label: '分享他的聯絡方式', icon: 'share-network', run: () => sharePerson(p) }, { label: '讓別人掃他的 QR', icon: 'qr-code', run: () => openQR(p) }, { label: '和另一位合併', icon: 'arrows-merge', run: () => mergeWith(p) }] });

/** 有接信箱就在芝芝裡寫，沒有就交給裝置的郵件 App */
export async function writeTo(p) {
  const to = val(listOf(p.emails)[0]), M = await import('../mail/data.mjs').catch(() => null);
  if (M?.mailbox?.()) return (await import('../mail/compose.mjs')).openCompose({ to: [{ name: titleOf(p), email: to }] });
  open('mailto:' + to, '_self');
}
function Reach({ p }) {
  const tel = val(listOf(p.phones)[0]), mail = val(listOf(p.emails)[0]), chat = listOf(p.socials).map((s) => ({ s, url: socialUrl(s) })).find((x) => x.url), none = !tel && !mail && !chat;
  if (none) return html`<${Btn} icon="phone" onClick=${() => openPerson(p.id)}>加電話或 Email</${Btn}>`;
  const one = (icon, label, props) => html`<a class="ct-act" ...${props}><${Icon} n=${icon} /><span>${label}</span></a>`;
  return html`<div class="ct-acts">${tel && one('phone', '打電話', { href: telUrl(tel) })}${tel && one('chat-circle', '傳簡訊', { href: smsUrl(tel) })}${mail && one('envelope-simple', '寫信', { href: 'mailto:' + mail, onClick: (e) => { e.preventDefault(); writeTo(p); } })}${chat && one('paper-plane-tilt', chat.s.label || '社群', { href: chat.url, target: '_blank', rel: 'noopener' })}</div>`;
}
const ago = (at) => { const n = diffDays(dateOf(at), today()); return n <= 0 ? '今天' : n === 1 ? '昨天' : n < 30 ? `${n} 天前` : n < 365 ? `${Math.round(n / 30)} 個月前` : `${Math.floor(n / 365)} 年前`; };
function Talk({ p }) {
  const last = lastOf(p.id), next = nextOf(p.id);
  return html`<section class="ct-talk"><dl><div><dt>上次</dt><dd>${last ? html`<b>${ago(last.at)}</b><small>${last.how}</small>` : html`<b class="is-none">還沒記過</b>`}</dd></div>${next && html`<div><dt>下次</dt><dd><b>${fmtRelDay(next)}</b><small>已經排進日程</small></dd></div>`}</dl>
    <label><span>下次想聊</span><${Area} value=${p.next || ''} rows=${1} max=${180} placeholder="想到什麼先寫在這裡" onInput=${(v) => store.update(p.id, { next: v }, { label: '下次想聊', merge: 'next' + p.id, keepTime: true })} /></label>
    <footer><${Btn} size="s" icon="check" onClick=${() => openLog(p.id)}>記下聯絡過</${Btn}><${Btn} size="s" icon="gift" onClick=${() => openGift(p.id)}>記禮物</${Btn}></footer></section>`;
}
const copy = async (v) => { if (await copyText(v)) toast('已複製'); };
function rowsOf(p) {
  const b = birthdayLine(p), every = EVERY.find(([n]) => n === p.every && n), map = (k, f) => listOf(p[k]).map(f);
  return [...map('phones', (x) => ({ icon: /傳真/.test(x.label) ? 'printer' : 'phone', label: x.label || '電話', value: showPhone(val(x)), href: telUrl(val(x)), copy: val(x) })), ...map('emails', (x) => ({ icon: 'envelope-simple', label: x.label || 'Email', value: val(x), href: 'mailto:' + val(x), copy: val(x) })), ...map('socials', (x) => ({ icon: 'at', label: x.label || '社群', value: val(x).replace(/^https?:\/\/(www\.)?/, ''), href: socialUrl(x), out: true, copy: val(x) })), ...map('addresses', (x) => ({ icon: 'map-pin', label: x.label || '地址', value: val(x), href: mapUrl({ address: val(x) }), out: true, copy: val(x) })),
    b && { icon: 'cake', label: '生日', value: b.main, sub: b.sub }, p.likes && { icon: 'heart', label: '喜好', value: p.likes }, p.met && { icon: 'handshake', label: '怎麼認識的', value: p.met }, p.note && { icon: 'note', label: '備註', value: p.note }, every && { icon: 'clock', label: '想多久聯絡一次', value: every[1] }].filter(Boolean);
}
function Info({ p }) {
  const rows = rowsOf(p); if (!rows.length) return null;
  return html`<div class="ct-info">${rows.map((r, i) => { const T = r.href ? 'a' : 'div'; return html`<div key=${r.label + i}><${T} href=${r.href || undefined} target=${r.out ? '_blank' : undefined} rel=${r.out ? 'noopener' : undefined}><${Icon} n=${r.icon} /><span><small>${r.label}</small><b>${r.value}</b>${r.sub && html`<em>${r.sub}</em>`}</span></${T}>${r.copy && html`<${IconBtn} n="copy" label=${`複製${r.label}`} onClick=${() => copy(r.copy)} />`}</div>`; })}</div>`;
}

export function PersonPage({ id }) {
  const pane = usePane(), p = store.get(id), groups = useRelations(id), narrow = pane.size === 'narrow', ok = p && !p.deletedAt && p.kind === 'person';
  usePlace(ok ? { title: `聯絡人：${titleOf(p)}`, ids: [id] } : null);
  if (!ok) return html`<${Page} title="名片夾" back=${narrow}><${Empty} icon="user" title="找不到這個人" text=${p?.deletedAt ? '已經移到垃圾桶了。' : '可能已經和另一位合併，或是刪掉了。'} action=${p?.deletedAt && html`<${Btn} onClick=${() => store.restore(id)}>放回來</${Btn}>`} /></${Page}>`;
  const cards = listOf(p.cards), line = [p.role, p.company].filter(Boolean).join('・');
  return html`<${Page} title=" " class="ct-p" back=${narrow} actions=${html`<${Btn} icon="pencil-simple" onClick=${() => openPerson(id)}>修改</${Btn}>`} more=${() => personMenu(p)}><div class="ct-wrap"><div class="ct-one"><div class="ct-side">
      <header class="ct-hero"><button type="button" class="ct-face" aria-label=${p.avatar ? '看照片' : '放照片'} onClick=${() => (p.avatar ? lightbox([{ id: p.avatar, title: titleOf(p) }]) : openPerson(id))}><${Avatar} name=${titleOf(p)} src=${p.avatar} size=${76} /></button><div><h1>${titleOf(p)}</h1>${(line || p.nick) && html`<p>${[p.nick && `「${p.nick}」`, line].filter(Boolean).join(' ')}</p>`}${p.tags?.length > 0 && html`<div class="cz-chips">${p.tags.map((t) => html`<${Chip} key=${t}>${t}</${Chip}>`)}</div>`}</div></header>
      <${Reach} p=${p} /><${Talk} p=${p} /><${Info} p=${p} />
      ${cards.length > 0 && html`<div class="ct-cards">${cards.map((c, i) => html`<button type="button" key=${val(c) || c} aria-label="看名片" onClick=${() => lightbox(cards.map((x) => ({ id: val(x) || x, title: '名片' })), i)}><${Img} id=${val(c) || c} alt="名片" /></button>`)}</div>`}
    </div><div class="ct-main"><${RelPanel} id=${id} o=${p} groups=${groups} onLink=${() => openLink(id)} onGift=${(g) => openGift(id, g)} /></div></div></div></${Page}>`;
}
