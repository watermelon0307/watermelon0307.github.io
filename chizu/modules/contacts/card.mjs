// 自己的電子名片：挑版型、顏色、要給別人看的欄位，然後讓人掃、分享或存成圖片。
import { html, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Chip, Empty, Field, Page, copyText, cx, removeObject, toast, useAsync } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { qrCells } from '../toolbox/logic/qr.mjs';
import { listOf, mine } from './data.mjs';
import { openPerson } from './form.mjs';
import { giveFile, openQR } from './sheets.mjs';
import { toVCard } from './vcard.mjs';
import { SHOW, STYLES, TONES, cardData, drawCard, shared, sizeOf } from './cardart.mjs';

const FIRST = { style: 'plain', tone: 'cheese', show: ['role', 'phones', 'emails', 'socials', 'qr'] };
export const make = () => openPerson(null, { title: settings.peek('me.name', '') || '', avatar: settings.peek('me.avatar', null) }, { me: true, title: '我的名片' });
const png = (canvas) => new Promise((ok) => canvas.toBlob(ok, 'image/png'));

function Art({ data, style, tone, k = 1, label }) {
  const r = useRef(), { w, h } = sizeOf(style); useEffect(() => { if (r.current) drawCard(r.current, { data, style, tone, k }); }, [data, style, tone, k]);
  return html`<canvas ref=${r} class="ct-art" width=${w * k} height=${h * k} style=${{ aspectRatio: `${w} / ${h}` }} role=${label ? 'img' : undefined} aria-label=${label} aria-hidden=${label ? undefined : 'true'} />`;
}
export function MyCard() {
  const pane = usePane(), me = mine();
  if (!me) return html`<${Page} title="我的名片" back=${() => pane.go('#/contacts')}><${Empty} art=${html`<${Chizu} state="wave" size=${132} label="" />`} title="做一張自己的名片" text="別人用相機掃一下，就能把你加進通訊錄。要放哪些資料由你決定。" action=${html`<${Btn} kind="primary" icon="pencil-simple" onClick=${make}>開始做</${Btn}>`} /></${Page}>`;
  return html`<${CardPage} me=${me} />`;
}
function CardPage({ me }) {
  const pane = usePane(), opt = { ...FIRST, ...settings.get('contacts.card', {}) }, set = (p) => settings.set('contacts.card', { ...opt, ...p }), have = SHOW.filter(([k]) => k === 'qr' || (k === 'role' ? me.role || me.company : k === 'note' ? me.note : listOf(me[k]).length)), sig = JSON.stringify([me.title, me.role, me.company, me.note, me.phones, me.emails, me.socials, me.addresses, opt.show]);
  const [cells] = useAsync(() => qrCells(toVCard(shared(me, opt.show), { brief: true }), 'L').catch(() => null), [sig]), [face] = useAsync(async () => { const b = me.avatar && await blobs.blob(me.avatar); return b ? createImageBitmap(b) : null; }, [me.avatar]);
  const data = useMemo(() => ({ ...cardData(me, opt.show), face, qr: opt.show.includes('qr') ? cells : null }), [sig, face, cells]);
  const save = async () => { const c = await drawCard(document.createElement('canvas'), { data, style: opt.style, tone: opt.tone, k: 2 }); await giveFile(await png(c), `${titleOf(me)}的名片.png`, titleOf(me)); };
  const vcf = () => giveFile(new Blob([toVCard(shared(me, opt.show))], { type: 'text/vcard' }), `${titleOf(me)}.vcf`, titleOf(me));
  const words = async () => { const d = cardData(me, opt.show); if (await copyText([d.name, d.role, ...d.lines].filter(Boolean).join('\n'))) toast('已複製'); };
  return html`<${Page} title="我的名片" back=${() => pane.go('#/contacts')} actions=${html`<${Btn} icon="pencil-simple" onClick=${() => openPerson(me.id, {}, { me: true, title: '我的名片' })}>改資料</${Btn}>`} more=${[{ label: '存成聯絡人檔', icon: 'address-book', run: vcf }, { label: '複製文字', icon: 'copy', run: words }, '-', { label: '刪掉這張名片', icon: 'trash', danger: true, run: () => removeObject(me) }]}><div class="ct-me">
    <div class=${cx('ct-stage', opt.style === 'tall' && 'is-tall')}><${Art} data=${data} style=${opt.style} tone=${opt.tone} k=${2} label=${`${titleOf(me)}的名片`} /></div>
    <div class="ct-set"><${Field} label="版型"><div class="ct-styles" role="radiogroup" aria-label="版型">${STYLES.map((s) => html`<button type="button" key=${s.v} role="radio" aria-checked=${opt.style === s.v} class=${opt.style === s.v ? 'is-on' : ''} onClick=${() => set({ style: s.v })}><i><${Art} data=${data} style=${s.v} tone=${opt.tone} k=${0.4} /></i><span>${s.label}</span></button>`)}</div></${Field}>
      <${Field} label="顏色"><div class="ct-tones" role="radiogroup" aria-label="顏色">${TONES.map(([v, n]) => html`<button type="button" key=${v} role="radio" aria-checked=${opt.tone === v} aria-label=${n} title=${n} class=${cx('t-' + v, opt.tone === v && 'is-on')} onClick=${() => set({ tone: v })} />`)}</div></${Field}>
      <${Field} label="放哪些資料"><div class="cz-chips">${have.map(([k, n]) => html`<${Chip} key=${k} on=${opt.show.includes(k)} onClick=${() => set({ show: opt.show.includes(k) ? opt.show.filter((x) => x !== k) : [...opt.show, k] })}>${n}</${Chip}>`)}</div></${Field}>
      <div class="ct-me-b"><${Btn} kind="primary" size="l" icon="qr-code" onClick=${() => openQR(shared(me, opt.show))}>讓人掃</${Btn}><${Btn} size="l" icon="download" onClick=${save}>存成圖片</${Btn}></div></div></div></${Page}>`;
}
