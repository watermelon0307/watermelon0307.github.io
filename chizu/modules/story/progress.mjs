// 動畫做到哪了：進度條、階段選單，還有放在作品頁與專案頁的那一行。
import { html } from '../../core/lib.mjs';
import { Icon, Progress, cx, loadCSS, menu } from '../../core/ui.mjs';
import { STAGES, percent, progress, sayStages, stageName } from './stage.mjs';
import { list, setStage } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);                                   // 專案頁也用這一行
export const stageItems = (now, pick) => STAGES.map(([id, label]) => ({ label, checked: (now || '') === id, run: () => pick(id) }));
export const StageButton = ({ value, onPick }) => html`<button type="button" class=${cx('ju-state is-stage', value && 'is-' + value)} aria-label=${`做到${stageName(value)}，按一下可以改`} onClick=${(e) => menu(e.currentTarget, stageItems(value, onPick), { title: '做到哪了' })}>${stageName(value)}<${Icon} n="chevron-down" /></button>`;
/** 分鏡上面那一條。按下去可以全部標成同一個階段 */
export function BoardMeter({ b }) {
  const p = progress(b); if (!p.total) return null;
  return html`<button type="button" class="ju-meter" aria-label=${`做好 ${percent(p)}%，按一下可以全部一起標`} title=${sayStages(p)} onClick=${(e) => menu(e.currentTarget, STAGES.map(([id, label], i) => ({ label, hint: p.by[i][2] ? `${p.by[i][2]} 格` : '', run: () => setStage(b, id) })), { title: '全部標成' })}><${Progress} value=${p.part} label="製作進度" /><b>${percent(p)}%</b></button>`;
}
/** 清單卡片底下的細線：標過才畫 */
export const Line = ({ o }) => { const p = progress(o); return p.moved ? html`<${Progress} class="ju-line-p" value=${p.part} label=${`做好 ${percent(p)}%`} />` : null; };
/** 一個作品的分鏡和動畫總共做到哪。還沒開始標階段的時候不佔位置 */
export function Making({ workId, href }) {
  const p = progress([...list('shots', workId), ...list('motion', workId)]); if (!p.moved) return null;
  return html`<a class="ju-making" href=${href || `#/creator/w/${workId}/story`}><${Icon} n="film" /><b>動畫製作</b><${Progress} value=${p.part} label="動畫製作進度" /><strong>${percent(p)}%</strong><small>${p.done}/${p.total} 個鏡頭完成</small></a>`;
}
