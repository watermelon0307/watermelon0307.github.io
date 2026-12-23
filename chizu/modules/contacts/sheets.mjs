// 名片夾的小面板：記下聯絡過、禮物、QR、分享。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { atISO, nowISO, today } from '../../core/time.mjs';
import { Area, Btn, DateField, Empty, Field, IconBtn, Input, Options, Seg, Skeleton, download, sheet, toast, useAsync } from '../../core/ui.mjs';
import { qrCells, qrPath } from '../toolbox/logic/qr.mjs';
import { logContact, saveGift, vcfOf } from './data.mjs';
import { toVCard } from './vcard.mjs';

const HOW = [['見面', 'coffee'], ['電話', 'phone'], ['訊息', 'chat-circle'], ['視訊', 'video-camera'], ['寄信', 'envelope-simple'], ['其他', 'dots-three']].map(([v, icon]) => ({ v, label: v, icon }));
export function openLog(id) { const p = store.peek(id); return p && sheet(({ close }) => html`<${LogForm} p=${p} close=${close} />`, { title: `和${titleOf(p)}`, size: 's' }).done; }
function LogForm({ p, close }) {
  const [how, setHow] = useState('見面'), [note, setNote] = useState(''), [day, setDay] = useState(today()), [next, setNext] = useState(p.next || '');
  const save = () => { logContact(p.id, { how, note, next: next.trim(), at: day === today() ? nowISO() : atISO(day, '12:00') }); close(true); toast('記下來了', { undo: true }); };
  return html`<div class="cz-form"><${Options} value=${how} options=${HOW} onChange=${setHow} label="怎麼聯絡的" /><${Field} label="聊了什麼"><${Area} value=${note} onInput=${setNote} rows=${2} placeholder="可以不寫" /></${Field}><${Field} label="下次想聊"><${Area} value=${next} onInput=${setNext} rows=${1} /></${Field}><${Field} label="哪一天" row><${DateField} value=${day} onChange=${(d) => setDay(d && d <= today() ? d : today())} clear=${false} /></${Field}><${Btn} kind="primary" size="l" block onClick=${save}>記下來</${Btn}></div>`;
}

export function openGift(id, gift) { const p = store.peek(id); return p && sheet(({ close }) => html`<${GiftForm} p=${p} gift=${gift} close=${close} />`, { title: gift ? '禮物' : `給${titleOf(p)}的紀錄`, size: 's' }).done; }
function GiftForm({ p, gift, close }) {
  const [g, setG] = useState(() => ({ dir: 'out', what: '', date: today(), price: '', note: '', ...gift })), [err, setErr] = useState(''), put = (k) => (v) => setG((o) => ({ ...o, [k]: v }));
  const save = () => { const price = Number(String(g.price || '').replace(/[,\s$]/g, '')); if (!g.what.trim()) return setErr('先寫是什麼'); saveGift(p.id, { ...g, what: g.what.trim(), note: String(g.note || '').trim(), price: Number.isFinite(price) && price > 0 ? price : null }); close(true); toast('記下來了', { undo: true }); };
  const drop = () => { store.update(p.id, { gifts: (p.gifts || []).filter((x) => x.id !== gift.id) }, { label: `刪掉禮物「${gift.what}」` }); close(true); toast('刪掉了', { undo: true }); };
  return html`<div class="cz-form"><${Seg} block value=${g.dir} label="誰送的" options=${[{ v: 'out', label: '送他的' }, { v: 'in', label: '他送的' }]} onChange=${put('dir')} />${g.dir === 'out' && p.likes && html`<p class="ct-likes">他喜歡：${p.likes}</p>`}<${Field} label="是什麼" error=${err}><${Input} auto=${!gift} value=${g.what} onInput=${(v) => { put('what')(v); setErr(''); }} placeholder="例如 手沖壺" /></${Field}><div class="cz-form-2"><${Field} label="哪一天"><${DateField} value=${g.date} onChange=${put('date')} /></${Field}><${Field} label="多少錢"><${Input} value=${g.price || ''} onInput=${put('price')} inputmode="decimal" placeholder="可以不寫" /></${Field}></div><${Field} label="備註"><${Area} value=${g.note || ''} onInput=${put('note')} rows=${2} placeholder="場合、他的反應" /></${Field}><div class="ct-foot">${gift && html`<${IconBtn} n="trash" label="刪掉" onClick=${drop} />`}<${Btn} kind="primary" size="l" block onClick=${save}>存起來</${Btn}></div></div>`;
}

/** 畫出 QR。一定是淺底深字，深色主題也掃得到 */
export function Code({ text, label }) {
  const [cells, err] = useAsync(() => qrCells(text, 'L'), [text]); if (err) return html`<${Empty} small icon="qr-code" title="內容太多，QR 放不下" text="把一些欄位拿掉再試。" />`; if (!cells) return html`<div class="ct-code"><${Skeleton} lines=${4} /></div>`; const { d, size } = qrPath(cells, 2);
  return html`<svg class="ct-code" viewBox=${`0 0 ${size} ${size}`} role="img" aria-label=${label} shape-rendering="crispEdges"><path d=${d} /></svg>`;
}
export const openQR = (p) => sheet(() => html`<div class="ct-qr"><${Code} text=${toVCard(p, { brief: true })} label=${`${titleOf(p)}的 QR`} /><b>${titleOf(p)}</b><small>用相機掃一下，就能存進通訊錄</small></div>`, { title: '掃我加入通訊錄', size: 's', center: true });

/** 給檔案：能用系統分享就分享，不行就下載 */
export async function giveFile(blob, name, title) {
  const f = new File([blob], name, { type: blob.type }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  download(blob, name); toast('存好了'); return true;
}
export async function sharePerson(p) { return giveFile(new Blob([await vcfOf([p])], { type: 'text/vcard' }), `${titleOf(p)}.vcf`, titleOf(p)); }
