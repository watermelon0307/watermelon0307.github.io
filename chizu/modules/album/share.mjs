// 分享照片：預設把地點、時間、相機資料都拿掉，要留的人自己打開。
import { html, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Btn, Seg, Toggle, download, sheet, toast } from '../../core/ui.mjs';
import { Foot, Hint, attempt } from '../home/life/kit.mjs';
import { stripJpeg } from './exif.mjs';
import { shrinkTo, Thumb } from './thumb.mjs';
import { dayOf, shownOf } from './data.mjs';

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/heic': 'heic' };
/** 一張 → 可以交出去的 File。side：長寬短邊縮到多少，0 是原尺寸 */
export async function cleanFile(o, { keep = false, side = 0, i = 0 } = {}) {
  const b = await blobs.blob(shownOf(o)); if (!b) throw new Error('這張照片不在這台裝置上，等同步完再分享。'); let out = b;
  if (side) out = (await shrinkTo(b, side, 0.9))?.blob || b;
  else if (!keep) { const j = b.type === 'image/jpeg' && stripJpeg(new Uint8Array(await b.arrayBuffer())); if (j) out = new Blob([j], { type: 'image/jpeg' }); else if (b.type !== 'image/gif') out = (await shrinkTo(b, Infinity, 0.94))?.blob || b; }
  return new File([out], keep && !side ? o.fileName || `${o.title}.${EXT[out.type] || 'jpg'}` : `照片${i ? ` ${i}` : ''}.${EXT[out.type] || 'jpg'}`, { type: out.type || 'image/jpeg', ...(keep && { lastModified: Date.parse(o.takenAt) || Date.now() }) });
}
function Panel({ list, close }) {
  const [keep, setKeep] = useState(false), [size, setSize] = useState('full'), [busy, set] = useState(''), has = list.filter((o) => o.spot?.lat !== undefined || o.takenAt || o.cam).length;
  const make = async () => { const out = []; for (const [i, o] of list.entries()) { set(`${i + 1}／${list.length}`); out.push(await cleanFile(o, { keep, side: size === 'mid' ? 1440 : 0, i: list.length > 1 ? i + 1 : 0 })); } return out; };
  const can = !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] });
  const run = async (how) => { await attempt(async () => { const files = await make(); if (how === 'share') { try { await navigator.share({ files }); } catch (e) { if (e.name !== 'AbortError') throw new Error('這台裝置分享不出去，改用下載。'); return true; } } else if (files.length === 1) download(files[0], files[0].name); else { const { zip } = await import('../../fmt/zip.mjs'), z = zip(Object.fromEntries(await Promise.all(files.map(async (f) => [f.name, new Uint8Array(await f.arrayBuffer())])))); download(new Blob([z], { type: 'application/zip' }), `照片 ${dayOf(list[0])}.zip`); } close(true); return true; }, null); set(''); };
  return html`<div class="al-share"><div class="al-share-p">${list.slice(0, 5).map((o) => html`<${Thumb} key=${o.id} o=${o} />`)}${list.length > 5 && html`<span>+${list.length - 5}</span>`}</div>
    <${Seg} block label="大小" value=${size} onChange=${setSize} options=${[{ v: 'full', label: '原尺寸' }, { v: 'mid', label: '小一點，好傳' }]} />
    ${size === 'full' && has ? html`<label class="al-keep"><span><b>連拍攝時間和地點一起給</b><small>${keep ? '收到的人看得到在哪裡拍的' : '現在會先拿掉，收到的人看不到'}</small></span><${Toggle} on=${keep} onChange=${setKeep} label="連拍攝時間和地點一起給" /></label>` : html`<${Hint} icon="map-pin-off">時間、地點和相機資料都會拿掉</${Hint}>`}
    <${Foot} ok=${busy ? `準備中 ${busy}` : can ? '分享' : '下載'} icon=${can ? 'share' : 'download'} busy=${!!busy} onOk=${() => run(can ? 'share' : 'save')} left=${can && html`<${Btn} size="l" disabled=${!!busy} onClick=${() => run('save')}>下載</${Btn}>`} /></div>`;
}
export function shareSheet(list) { const ok = list.filter(Boolean); if (!ok.length) { toast('先選照片'); return null; } return sheet(({ close }) => html`<${Panel} list=${ok} close=${close} />`, { title: ok.length > 1 ? `分享 ${ok.length} 張照片` : '分享這張照片', size: 's' }).done; }
