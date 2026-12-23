// 閱讀的外觀：紙色、字級、字體、版面、亮度。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { FONTS, userFonts, fontOf, ensureFont } from '../../core/fonts.mjs';
import { Seg, Slider, Stepper, Toggle, Row, popover, cx, loadCSS } from '../../core/ui.mjs';
import { lookOf, setLook, bookOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const PAPERS = [['auto', '主題'], ['white', '白紙'], ['cream', '奶油'], ['kraft', '牛皮'], ['mint', '薄荷'], ['night', '夜色']];
/** 排版要用的（紙色、亮度不影響排版，不必重排） */
export const layoutOf = (l) => ({ mode: l.mode, size: l.size, line: l.line, gap: l.gap, margin: l.margin, spread: l.spread, indent: l.indent, justify: l.justify, writing: l.writing, family: fontOf(l.font).stack });
export const awake = () => settings.get('reader.look', {}).awake !== false;

export const openLook = (id, anchor, o) => popover(anchor, () => html`<${Look} id=${id} ...${o} />`, { width: 348 });
function Look({ id, noMode }) {
  const b = bookOf(id), l = lookOf(b), fonts = [...FONTS, ...userFonts.value], [more, setMore] = useState(false), row = useRef(), own = (writing) => store.update(id, { look: { ...(b.look || {}), writing } }, { undo: false, keepTime: true, label: '換方向' });
  useEffect(() => { fonts.forEach((f) => ensureFont(f.id)); const on = row.current?.querySelector('.is-on'); if (on) row.current.scrollLeft = on.offsetLeft - 24; }, []);
  return html`<div class="rd-look">
    <div class="rd-papers" role="radiogroup" aria-label="紙色">${PAPERS.map(([v, n]) => html`<button type="button" key=${v} role="radio" aria-checked=${l.paper === v} class=${cx('p-' + v, l.paper === v && 'is-on')} onClick=${() => setLook({ paper: v })}><i>文</i><span>${n}</span></button>`)}</div>
    <div class="rd-look-r"><span>字級</span><${Stepper} value=${l.size} min=${13} max=${40} step=${1} label="字級" onChange=${(size) => setLook({ size })} /></div>
    <div class="rd-fonts" ref=${row} role="radiogroup" aria-label="字體">${fonts.map((f) => html`<button type="button" key=${f.id} role="radio" aria-checked=${l.font === f.id} class=${l.font === f.id ? 'is-on' : ''} style=${{ fontFamily: f.stack }} onClick=${() => setLook({ font: f.id })}>${f.name}</button>`)}</div>
    <div class="rd-look-r"><span>行距</span><${Seg} size="s" label="行距" value=${l.line} onChange=${(line) => setLook({ line })} options=${[{ v: 1.6, label: '緊' }, { v: 1.85, label: '剛好' }, { v: 2.15, label: '鬆' }]} /></div>
    <div class="rd-look-r"><span>邊界</span><${Seg} size="s" label="邊界" value=${l.margin} onChange=${(margin) => setLook({ margin })} options=${[{ v: 's', label: '窄' }, { v: 'm', label: '剛好' }, { v: 'l', label: '寬' }]} /></div>
    ${!noMode && html`<div class="rd-look-r"><span>翻法</span><${Seg} size="s" label="翻法" value=${l.mode} onChange=${(mode) => setLook({ mode })} options=${[{ v: 'page', label: '翻頁' }, { v: 'scroll', label: '捲動' }]} /></div>
    <div class="rd-look-r"><span>方向</span><${Seg} size="s" label="方向" value=${l.writing || 'auto'} onChange=${own} options=${[{ v: 'auto', label: '照原書' }, { v: 'horizontal', label: '橫' }, { v: 'vertical', label: '直' }]} /></div>`}
    <div class="rd-look-r"><span>調暗</span><${Slider} label="調暗" value=${Math.round((l.dim || 0) * 100)} min=${0} max=${75} onChange=${(v) => setLook({ dim: v / 100 })} /></div>
    ${more ? html`<div class="rd-look-m">
      <${Row} title="段落之間空一點" end=${html`<${Toggle} label="段落之間空一點" on=${l.gap > .1} onChange=${(on) => setLook({ gap: on ? .5 : 0 })} />`} /><${Row} title="段首空兩格" end=${html`<${Toggle} label="段首空兩格" on=${l.indent} onChange=${(indent) => setLook({ indent })} />`} /><${Row} title="左右對齊" end=${html`<${Toggle} label="左右對齊" on=${l.justify !== false} onChange=${(justify) => setLook({ justify })} />`} />
      ${!noMode && html`<${Row} title="畫面寬的時候排兩頁" end=${html`<${Toggle} label="畫面寬的時候排兩頁" on=${l.spread !== 'one'} onChange=${(on) => setLook({ spread: on ? 'auto' : 'one' })} />`} />`}<${Row} title="讀的時候螢幕不要自己關" end=${html`<${Toggle} label="讀的時候螢幕不要自己關" on=${l.awake !== false} onChange=${(on) => setLook({ awake: on })} />`} />
      ${!noMode && html`<${Row} title="畫線自動收進筆記" end=${html`<${Toggle} label="畫線自動收進筆記" on=${settings.get('reader.autoNote', true)} onChange=${(v) => settings.set('reader.autoNote', v)} />`} />`}</div>` : html`<button type="button" class="rd-look-x" onClick=${() => setMore(true)}>更多設定</button>`}
  </div>`;
}
/** 讀的時候不讓螢幕關掉；做不到的瀏覽器就照系統的設定 */
export function useAwake(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return; let lock = null, off = false; const ask = async () => { if (off || document.visibilityState !== 'visible') return; try { lock = await navigator.wakeLock.request('screen'); if (off) lock.release(); } catch { /* 省電模式會拒絕 */ } };
    ask(); document.addEventListener('visibilitychange', ask); return () => { off = true; document.removeEventListener('visibilitychange', ask); lock?.release?.().catch?.(() => {}); };
  }, [on]);
}
