// 家裡的事：Wi-Fi 卡、重要電話、其他要讓一起住的人和客人知道的。Wi-Fi 密碼只在密碼保管處，要看才拿出來。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { secrets, secretsSig } from '../../core/secrets.mjs';
import { Btn, Empty, Icon, IconBtn, Page, confirm, copyText, cx, menu, toast } from '../../core/ui.mjs';
import { printHTML } from '../../fmt/print.mjs';
import { qrCells, qrPath, qrSVG } from '../toolbox/logic/qr.mjs';
import { wifiText } from '../toolbox/logic/small.mjs';
import { openForm } from './life/form.mjs';
import { attempt } from './life/kit.mjs';
import { INFO, byKind, dropInfo, info, keyOf, saveInfo } from './data.mjs';

const tel = (n) => 'tel:' + String(n).replace(/[^\d+#*,]/g, '');
export const openInfo = ({ id, kind = 'wifi' } = {}) => { const x = id ? info.peek(id) : null; return openForm({
  title: x ? '修改' : '記一件家裡的事', size: 's', ok: x ? '儲存' : '記下來', remove: x && (async () => { if (await confirm({ title: `刪除「${x.title}」？`, text: x.kind === 'wifi' ? '存著的密碼也會一起刪掉。' : '會移到垃圾桶。', ok: '刪除', danger: true })) attempt(() => dropInfo(id), '刪掉了'); }), value: x || { kind, guest: kind === 'wifi' }, fields: [
    !x && { id: 'kind', type: 'opts', options: INFO }, { id: 'ssid', label: 'Wi-Fi 名稱', when: (d) => d.kind === 'wifi', required: '寫上 Wi-Fi 的名稱' }, { id: 'pass', label: '密碼', when: (d) => d.kind === 'wifi', placeholder: x ? '不改就留空白' : '沒有密碼就空著', hint: '加密存在這台裝置，不會跟著筆記同步或匯出' },
    { id: 'title', label: (x?.kind || kind) === 'phone' ? '誰的電話' : '標題', when: (d) => d.kind !== 'wifi', required: '寫個標題', placeholder: '管理室、垃圾車時間' }, { id: 'phone', label: '電話', when: (d) => d.kind === 'phone', required: '寫上電話', inputmode: 'tel' }, { id: 'note', label: '內容', type: 'area', rows: 3, when: (d) => d.kind !== 'wifi', placeholder: '週一二四五六，晚上 7:20 在巷口' }, { id: 'guest', label: '放進給客人看的卡片', type: 'toggle' }].filter(Boolean),
  save: (d) => saveInfo(id, d)
}); };
/** 密碼只在按下去的時候才拿出來 */
function useWifi(x) {
  const [have, setHave] = useState(null), [qr, setQr] = useState(''), sig = secretsSig.value;
  useEffect(() => { let live = true; secrets.has(keyOf(x.ssid)).then(async (ok) => { if (!live) return; setHave(ok); const pass = ok ? await secrets.use(keyOf(x.ssid)) : '', svg = qrSVG(qrPath(await qrCells(wifiText({ ssid: x.ssid, pass })), 2)); if (live) setQr(svg); }).catch(() => live && setHave(false)); return () => { live = false; }; }, [x.ssid, sig]);
  return { have, qr, pass: () => secrets.use(keyOf(x.ssid)) };
}
function Wifi({ x, big }) {
  const w = useWifi(x), [show, setShow] = useState('');
  const see = () => (show ? setShow('') : attempt(w.pass, null).then((p) => typeof p === 'string' && setShow(p))), copy = async () => { const p = await attempt(w.pass, null); if (typeof p === 'string') toast(await copyText(p) ? '密碼複製了' : '複製不了，按「看密碼」自己抄'); };
  return html`<article class=${cx('hm-wifi', big && 'is-big')}><span class="hm-qr" role="img" aria-label=${`${x.ssid} 的 QR，用手機相機掃就能連`} dangerouslySetInnerHTML=${{ __html: w.qr }}></span><div><small>Wi-Fi</small><b>${x.ssid}</b>${w.have ? html`<code>${show || '••••••••'}</code><p><${Btn} size="s" onClick=${see}>${show ? '藏起來' : '看密碼'}</${Btn}><${Btn} size="s" icon="copy" onClick=${copy}>複製</${Btn}></p>` : html`<em>${w.have === false ? '這台裝置沒有存密碼' : ''}</em>${w.have === false && !big && html`<p><${Btn} size="s" onClick=${() => openInfo({ id: x.id })}>填密碼</${Btn}></p>`}`}</div>${!big && html`<${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, [{ label: '修改', icon: 'pencil', run: () => openInfo({ id: x.id }) }])} />`}</article>`;
}
export function InfoPage({ id, tabs }) {
  const pane = usePane(), wifi = byKind('wifi'), phones = byKind('phone'), notes = byKind('note'), any = wifi.length + phones.length + notes.length;
  useEffect(() => { if (id && info.peek(id)) openInfo({ id }); }, [id]);
  const add = (size) => html`<${Btn} kind="primary" size=${size} icon="plus" onClick=${() => openInfo({ kind: wifi.length ? 'phone' : 'wifi' })}>記一件</${Btn}>`;
  return html`<${Page} title="家" tabs=${tabs} actions=${any > 0 && add('s')} more=${() => [{ label: '給客人看的卡片', icon: 'door-open', run: () => pane.go('#/home/guest') }]}>${!any ? html`<${Empty} icon="wifi" title="客人又在問 Wi-Fi 密碼？" text="做一張卡，掃一下就連上。管理室、水電師傅的電話也一起放這裡。" action=${add('m')} />` : html`
    ${wifi.length > 0 && html`<div class="hm-wifis">${wifi.map((x) => html`<${Wifi} key=${x.id} x=${x} />`)}</div>`}
    ${phones.length > 0 && html`<section class="hm-sec"><h2>電話</h2><ul class="hm-phones">${phones.map((x) => html`<li key=${x.id}><a href=${tel(x.phone)}><${Icon} n="phone" /><span><b>${x.title}</b><small>${x.phone}${x.note ? `・${x.note}` : ''}</small></span></a><${IconBtn} n="pencil" label=${`修改${x.title}`} onClick=${() => openInfo({ id: x.id })} /></li>`)}</ul></section>`}
    ${notes.length > 0 && html`<section class="hm-sec"><h2>要記得的</h2><ul class="hm-notes">${notes.map((x) => html`<li key=${x.id}><button type="button" onClick=${() => openInfo({ id: x.id })}><b>${x.title}</b><p>${x.note}</p></button></li>`)}</ul></section>`}`}</${Page}>`;
}
/** 給客人看的：字大、只放勾過的 */
export function Guest() {
  const pane = usePane(), list = info.all().filter((x) => x.guest), wifi = list.filter((x) => x.kind === 'wifi'), rest = list.filter((x) => x.kind !== 'wifi'), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const print = () => attempt(async () => { const cards = await Promise.all(wifi.map(async (x) => { const pass = await secrets.has(keyOf(x.ssid)) ? await secrets.use(keyOf(x.ssid)) : ''; return `<div style="display:flex;gap:8mm;align-items:center;margin:8mm 0"><div style="width:52mm">${qrSVG(qrPath(await qrCells(wifiText({ ssid: x.ssid, pass })), 2))}</div><div><p style="margin:0;font-size:12pt">Wi-Fi</p><p style="margin:0;font-size:22pt;font-weight:700">${esc(x.ssid)}</p>${pass ? `<p style="margin:2mm 0 0;font:16pt monospace">${esc(pass)}</p>` : ''}</div></div>`; })); await printHTML(`<h1>歡迎</h1>${cards.join('')}${rest.map((x) => `<h2>${esc(x.title)}</h2><p style="white-space:pre-wrap;font-size:13pt">${esc([x.phone, x.note].filter(Boolean).join('\n'))}</p>`).join('')}`, '給客人', { footer: false }); }, null);
  return html`<${Page} title="歡迎" back=${() => pane.go('#/home/info')} actions=${list.length > 0 && html`<${Btn} size="s" icon="printer" onClick=${print}>列印</${Btn}>`}>${!list.length ? html`<${Empty} icon="door-open" title="還沒有要給客人看的" text="在 Wi-Fi 或家裡的事打開「放進給客人看的卡片」，就會出現在這裡。" />` : html`<div class="hm-guest">${wifi.map((x) => html`<${Wifi} key=${x.id} x=${x} big />`)}${rest.map((x) => html`<section key=${x.id}><h2>${x.title}</h2>${x.phone && html`<a href=${tel(x.phone)}>${x.phone}</a>`}<p>${x.note}</p></section>`)}</div>`}</${Page}>`;
}
