// 關係圖的「平面｜立體」：同一份節點、連線和設定，切過去就好。立體打不開時留在平面，說清楚原因。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Btn, Empty, Seg, Spinner, cx, loadCSS, useAsync } from '../../core/ui.mjs';

const VIEW = [{ v: 'flat', label: '平面' }, { v: 'space', label: '立體' }], THREE = new URL('../../../vendor/three/three.min.js', import.meta.url).href, NO_GL = '這個瀏覽器沒有開啟 3D 繪圖，先用平面看。';
/** 這台能不能畫立體的。試完馬上放掉，瀏覽器同時只給少少幾個 */
function canDraw() { try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } }
async function openSpace() {
  if (!canDraw()) return { why: NO_GL };
  try { const [m, T] = await Promise.all([import('./space.mjs'), import(THREE)]); return { m, T }; } catch { return { why: navigator.onLine === false ? '第一次看立體圖要有網路，先用平面看。' : '立體圖沒有載入成功，先用平面看。' }; }
}

/**
 * space 現在是不是立體；onSpace(是或否)；locked 只能看平面（回放的時候）。其他照 graph/view.mjs 的 GraphView 給。
 * 外層要有高度。
 */
export function MapBox({ space, onSpace, locked, children, ...graph }) {
  const [why, setWhy] = useState(''), solid = !!space && !locked && !why, [flat, err, again] = useAsync(() => import('../../graph/view.mjs'), []), [deep] = useAsync(() => (solid ? openSpace() : null), [solid]);
  useEffect(() => { loadCSS(new URL('./style.css', import.meta.url).href); }, []); useEffect(() => { if (deep?.why) setWhy(deep.why); }, [deep]);
  if (err) return html`<${Empty} icon="wifi-off" title="圖沒有載入成功" text="檢查一下網路再試一次。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />`;
  const turn = (v) => { setWhy(''); onSpace(v === 'space'); }, tools = graph.options?.tools;
  const bar = !locked && html`<div class="br-flat"><${Seg} size="s" value=${solid ? 'space' : 'flat'} onChange=${turn} label="平面或立體" options=${VIEW} />${why && html`<p role="status">${why}</p>`}</div>`, View = solid ? deep?.m?.SpaceView : flat?.GraphView;
  return html`<div class=${cx('br-map', (!Array.isArray(tools) || tools.includes('search')) && 'has-find')}>${View ? html`<${View} key=${solid ? 'space' : 'flat'} T=${deep?.T} ...${graph} onFail=${() => setWhy(NO_GL)}>${bar}${children}</${View}>` : html`<div class="br-map-wait">${bar}<${Spinner} label="正在打開圖" /></div>`}</div>`;
}
