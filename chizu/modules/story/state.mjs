// 草稿還是定稿、存一版、改過的紀錄。劇情、分鏡、動畫、企劃書都用這一組，留的是全站共用的版本。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { snapshot } from '../../core/versions.mjs';
import { nowISO } from '../../core/time.mjs';
import { Icon, cx, loadCSS, menu, prompt, toast } from '../../core/ui.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);                                   // 素材庫、創作工坊也會放這顆草稿／定稿的按鈕

export const openPast = (id) => import('../history/index.mjs').then((m) => m.openHistory(id));
export const isFinal = (o) => !!o?.final;
/** 定稿之後又動過：照實寫出來，不要還掛著定稿。時間只記到秒，標定稿那一下最多差 1 秒；差到 2 秒就是後來又改了 */
export const finalText = (o) => (!o?.final ? '草稿' : Date.parse(o.updatedAt) - Date.parse(o.final) >= 2000 ? '定稿後改過' : '定稿');
export const keepVersion = (id, label) => snapshot(id, '自己留的', { label: label || '自己留的', force: true });
/** 標成定稿時一起留一版，之後怎麼改都回得來 */
export async function setFinal(id, on) { store.update(id, { final: on ? nowISO() : null }, { label: on ? '標成定稿' : '改回草稿' }); if (on) await keepVersion(id, '定稿'); }
export async function askVersion(id) {
  const t = await prompt({ title: '存一版', text: '取個名字，之後比較好找。空著也可以。', placeholder: '例如：第一次送審', ok: '存起來' }); if (t === null || t === undefined || t === false) return;
  await keepVersion(id, String(t).trim()); toast('存好了', { action: { label: '看紀錄', run: () => openPast(id) } });
}
const mark = async (o, on) => { await setFinal(o.id, on); toast(on ? '標成定稿，也留了一版' : '改回草稿了', { undo: true }); };
export const pastItems = (id) => [{ label: '存一版', icon: 'bookmark', run: () => askVersion(id) }, { label: '改過的紀錄', icon: 'clock', run: () => openPast(id) }];
/** 放進「更多」選單的那三項 */
export const stateItems = (o) => [{ label: isFinal(o) ? '改回草稿' : '標成定稿', icon: isFinal(o) ? 'pencil-line' : 'circle-check', run: () => mark(o, !isFinal(o)) }, ...pastItems(o.id)];
export const StatePill = ({ o }) => html`<button type="button" class=${cx('ju-state', isFinal(o) && 'is-final')} aria-label=${`現在是${finalText(o)}，按一下可以改`} onClick=${(e) => menu(e.currentTarget, [{ label: '草稿', checked: !isFinal(o), run: () => isFinal(o) && mark(o, false) }, { label: '定稿', checked: isFinal(o), run: () => mark(o, true) }, '-', ...pastItems(o.id)])}>${finalText(o)}<${Icon} n="chevron-down" /></button>`;
