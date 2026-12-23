// 看一筆。每一種長得像它本來的樣子：信用卡是卡、Wi-Fi 是一張可以掃的牌子、筆記是一張紙。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, today, dateOf } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Empty, Note, Chip, toast, cx, loadCSS } from '../../core/ui.mjs';
import * as safe from './safe.mjs';
import { fieldsOf, nameOf, titleOf, hostOf, siteURL, show, slash, expiry, wifiText, brandOf, digits } from './kinds.mjs';
import { sharedWith, passAge } from './health.mjs';
import { copyOut } from './clip.mjs';
import { Avatar, ValueRow, OtpRow, Strength, Code, Letters, usePeek, openSheet, bigText, toneFor, tried } from './parts.mjs';
import { ageText } from './pages.mjs';
import { FileRow } from './files.mjs';
import { IdCard } from '../idcards/face.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// ---------- 各種東西本來的樣子 ----------
export function CardFace({ it }) {
  const f = it.f, [on, peek] = usePeek(), number = { k: 'number', tail: true };
  return html`<div class=${cx('vt-cc', 't-' + toneFor(it))}><b>${f.bank || titleOf(it)}</b><span class="vt-cc-k">${brandOf(f.number)}</span><i class="vt-cc-chip" /><button type="button" class="vt-cc-n num" aria-label="按住看卡號" aria-pressed=${on} ...${peek}>${on ? show(number, f.number) : f.number ? `••••  ••••  ••••  ${digits(f.number).slice(-4)}` : ''}</button><small>${f.holder && html`持卡人<b>${f.holder}</b>`}</small><small class="vt-cc-u">${f.until && html`有效期限<b class="num">${show({ type: 'month' }, f.until)}</b>`}</small></div>`;
}
const wifiBig = (it) => openSheet(() => html`<div class="vt-sign is-big"><${Code} text=${wifiText(it.f)} label=${`${it.f.ssid} 的 QR`} /><b>${it.f.ssid}</b><p>打開相機對著掃，就會連上</p></div>`, { title: 'Wi-Fi', size: 'm', center: true });
const Sign = ({ it }) => it.f.ssid && html`<div class="vt-sign"><button type="button" aria-label="放大 QR" onClick=${() => wifiBig(it)}><${Code} text=${wifiText(it.f)} label=${`${it.f.ssid} 的 QR`} /></button><b>${it.f.ssid}</b><p>用相機掃一下就能連</p></div>`;
const Paper = ({ it }) => html`<div class="vt-paper">${it.f.body || '這張還是空白的'}</div>`;
function IdHero({ it }) { const [back, flip] = useState(false); return html`<div class="vt-idh"><${IdCard} it=${it} back=${back} onFlip=${() => flip(!back)} /></div>`; }
const HERO = { card: CardFace, wifi: Sign, note: Paper, id: IdHero };

// ---------- 關於這組密碼 ----------
const pastSheet = (it) => openSheet(() => html`<div class="cz-card no-pad vt-vs">${it.past.map((p, i) => html`<${ValueRow} key=${i} field=${{ k: 'pass', label: `用到 ${fmtDate(dateOf(p.until))}`, type: 'pass', secret: true }} value=${p.pass} />`)}</div>`, { title: '用過的密碼', size: 's' });
function AboutPass({ it }) {
  const pane = usePane(), twins = sharedWith(it, safe.live.value), days = passAge(it, Date.now());
  return html`<section class="vt-ab"><${Strength} password=${it.f.pass} tip /><small>${ageText(days)}${it.past.length > 0 && html`<button type="button" class="cz-link" onClick=${() => pastSheet(it)}>用過的 ${it.past.length} 組</button>`}</small>
    ${twins.length > 0 && html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => pane.go(`#/vault/${it.id}/edit`)}>換一組</${Btn}>`}>跟${twins.slice(0, 3).map((t) => `「${titleOf(t)}」`).join('')}${twins.length > 3 ? `等 ${twins.length} 個帳號` : ''}用同一組密碼</${Note}>`}</section>`;
}
const bankText = (it) => [it.f.bank, it.f.branch, it.f.account && `帳號 ${it.f.account}`, it.f.holder && `戶名 ${it.f.holder}`].filter(Boolean).join('\n');
const asField = (c) => ({ k: c.id, label: c.label || '欄位', type: siteURL(c.value) && /^https?:/i.test(c.value) && !c.secret ? 'url' : c.secret ? 'pass' : c.value.includes('\n') ? 'area' : 'text', secret: c.secret });

// 這一筆的欄位，密碼箱和證件夾共用
export function Fields({ it }) {
  const list = fieldsOf(it).filter((x) => it.f[x.k] && x.type !== 'flag' && !(it.type === 'note' && x.k === 'body') && !(it.type === 'wifi' && x.k === 'sec')), custom = it.custom.filter((c) => c.value), due = expiry(it, today());
  return html`${(list.length > 0 || custom.length > 0 || it.files.length > 0) && html`<div class="cz-card no-pad vt-vs">${list.map((x) => (x.type === 'otp' ? html`<${OtpRow} key=${x.k} value=${it.f.otp} it=${it} />` : html`<${ValueRow} key=${x.k} field=${x} value=${it.f[x.k]} it=${it} />`))}${custom.map((c) => html`<${ValueRow} key=${c.id} field=${asField(c)} value=${c.value} it=${it} />`)}${it.files.map((f) => html`<${FileRow} key=${f.id} it=${it} file=${f} />`)}</div>`}
    ${due && due.state !== 'fine' && html`<${Note} tone=${due.state === 'gone' ? 'bad' : 'warn'} icon="calendar-x">${due.state === 'gone' ? `${show({ type: 'date' }, due.until)} 就過期了` : `${due.text}${due.days > 0 && due.days <= 60 ? '到期' : ''}，記得去換新的`}</${Note}>`}
    ${it.type === 'login' && it.f.pass && html`<${AboutPass} it=${it} />`}
    ${it.note && html`<section class="vt-note"><h2>備註</h2><p>${it.note}</p></section>`}${it.tags.length > 0 && html`<div class="cz-chips">${it.tags.map((t) => html`<${Chip} key=${t}>${t}</${Chip}>`)}</div>`}
    <p class="vt-when">${slash(dateOf(it.createdAt))} 放進來${dateOf(it.updatedAt) !== dateOf(it.createdAt) ? `，${slash(dateOf(it.updatedAt))} 改過` : ''}</p>`;
}
// 不寫是哪一筆：上鎖之後提示可能還在畫面上
export const removeItem = (it, after) => tried(async () => { await safe.remove(it.id); after?.(); toast('刪掉了', { icon: 'trash-2', action: { label: '復原', run: () => tried(() => safe.restore(it.id)) } }); });

export function Detail({ id }) {
  const pane = usePane(), narrow = pane.size === 'narrow', it = safe.find(id), home = () => pane.go('#/vault');
  if (!it || it.deletedAt || it.type === 'draft') return html`<${Page} title="找不到這一筆" back=${narrow && home}><${Empty} icon="search" title="這一筆不在了" text="可能已經刪掉，30 天內還在「最近刪除」。" action=${html`<${Btn} onClick=${() => pane.go('#/vault/trash')}>最近刪除</${Btn}>`} /></${Page}>`;
  const f = it.f, Hero = HERO[it.type], host = it.type === 'login' && siteURL(f.url), secret = fieldsOf(it).find((x) => x.secret && !x.tail && x.type !== 'otp' && f[x.k]);
  const star = { label: it.fav ? '從常用拿掉' : '放到常用', icon: 'star', checked: it.fav, run: () => tried(() => safe.star(it.id, !it.fav)) };
  const more = () => [narrow && star, secret && { label: `放大看${secret.label}`, icon: 'zoom-in', run: () => bigText(f[secret.k], titleOf(it)) }, f.url && { label: '複製網址', icon: 'link', run: () => copyOut(f.url, '網址') }, it.type === 'id' && { label: '在證件夾看', icon: 'id-card', run: () => pane.go(`#/idcards/${it.id}`) },
    { label: '照這筆再做一筆', icon: 'copy', run: () => tried(async () => { const { id: _, past, usedAt, passAt, photos, files, ...rest } = it, c = await safe.save({ ...rest, title: `${titleOf(it)} 2`, createdAt: undefined, fav: false }); pane.go(`#/vault/${c.id}/edit`); }) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => removeItem(it, home) }].filter(Boolean);
  const main = it.type === 'login' && f.pass ? ['複製密碼', () => { copyOut(f.pass, '密碼', { secret: true }); safe.used(it.id); }] : it.type === 'bank' && f.account ? ['複製整段給別人', () => copyOut(bankText(it), '帳戶資料')] : it.type === 'wifi' && f.ssid ? ['放大給朋友掃', () => wifiBig(it)] : it.type === 'card' && f.number ? ['複製卡號', () => { copyOut(digits(f.number), '卡號', { secret: true }); safe.used(it.id); }] : null;
  const acts = main && html`<div class="vt-acts">${it.type === 'login' && f.user && html`<${Btn} size="l" onClick=${() => copyOut(f.user, '帳號')}>複製帳號</${Btn}>`}<${Btn} kind="primary" size="l" onClick=${main[1]}>${main[0]}</${Btn}></div>`;
  return html`<${Page} class="vt-d" title=${html`<h1 class=${cx('vt-t', titleOf(it).length > 16 && 'is-long')}>${titleOf(it)}</h1>`} back=${narrow && home} more=${more} foot=${narrow && acts} actions=${html`${!narrow && html`<${IconBtn} n="star" label=${star.label} on=${it.fav} onClick=${star.run} />`}<${IconBtn} n="pencil" label="編輯" onClick=${() => pane.go(`#/vault/${it.id}/edit`)} />`}>
    <div class="vt-db">${Hero ? html`<${Hero} it=${it} />` : html`<div class="vt-hero"><${Avatar} it=${it} size=${56} /><span><b>${nameOf(it)}</b>${host && html`<a href=${host.href} target="_blank" rel="noopener noreferrer">${hostOf(f.url)}<${Icon} n="external-link" /></a>`}</span>${!narrow && acts}</div>`}${Hero && !narrow && acts}<${Fields} it=${it} /></div></${Page}>`;
}
