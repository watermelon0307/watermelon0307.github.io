// 圖表先在畫面外畫好，存成一段 SVG。縮圖、播放、列印、匯出都貼同一張，不會每個地方各畫一次。
import { html, render, signal } from '../../core/lib.mjs';
import { Chart } from '../../charts/index.mjs';
import { chartToSVG } from '../../charts/export.mjs';
import { stackOf } from './paint.mjs';
import { mix } from './kit.mjs';
import { hasNumbers } from './model.mjs';

const done = new Map(), doing = new Map();
/** 畫好一張就加一，等著的畫面會自己更新 */
export const chartsReady = signal(0);
const keyOf = (e, sc) => JSON.stringify([e.rows, e.chart, Math.round(e.w), Math.round(e.h), e.textSize, sc.C.series, sc.bg, sc.C.ink, sc.F.body]);
const note = (e, sc, t) => `<div style="height:100%;display:flex;align-items:center;justify-content:center;text-align:center;background:${mix(sc.C.bg, sc.C.ink, 0.045)};color:${sc.C.sub};border-radius:12px;font:400 ${Math.round(e.textSize * 1.1)}px/1.6 ${stackOf(sc.F.body)};padding:24px;box-sizing:border-box">${t}</div>`;

/** 已經畫好就直接給，還沒就先空著、背景開始畫 */
export function chartNow(e, sc) {
  if (!hasNumbers(e.rows)) return note(e, sc, '這張圖還沒有數字');
  const key = keyOf(e, sc); if (done.has(key)) return done.get(key);
  chartSvg(e, sc).then(() => { chartsReady.value++; }, () => {}); return '';
}
export function chartSvg(e, sc) {
  if (!hasNumbers(e.rows)) return Promise.resolve(note(e, sc, '這張圖還沒有數字'));
  const key = keyOf(e, sc); if (done.has(key)) return Promise.resolve(done.get(key));
  if (!doing.has(key)) doing.set(key, draw(e, sc).catch(() => note(e, sc, '這張圖畫不出來，檢查一下表格裡的數字')).then((svg) => { if (done.size > 120) done.clear(); done.set(key, svg); doing.delete(key); return svg; }));
  return doing.get(key);
}
const wait = () => new Promise((ok) => { const t = setTimeout(ok, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); ok(); })); });
async function draw(e0, sc) {
  // 圓環圖自己有最大的尺寸，在投影片上太小：畫小一點的框再整張放大
  const Z = e0.chart?.type === 'donut' ? 1.6 : 1, e = Z === 1 ? e0 : { ...e0, w: e0.w / Z, h: e0.h / Z, textSize: e0.textSize / Z }, C = sc.C, face = stackOf(sc.F.body), host = document.createElement('div'), line = mix(sc.bg, C.ink, 0.14), t = e.chart?.type || 'bar', many = (e.rows[0]?.length || 0) > 2;
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${e.w}px;height:${e.h}px;font-family:${face};color:${C.ink};background:${sc.bg};--surface:${sc.bg};--chart-surface:${sc.bg};--surface-2:${sc.bg};--ink:${C.ink};--ink-2:${C.ink};--ink-3:${C.sub};--line:${line};--line-2:${line};--f-ui:${face};--f-num:${face};${C.series.map((x, i) => `--chart-${i + 1}:${x}`).join(';')};`;
  document.body.append(host);
  try {
    render(html`<${Chart} type=${t} data=${e.rows} bare table=${false} animate=${false} legend=${many || t === 'donut'} textSize=${e.textSize} height=${e.h - (many ? e.textSize * 2.6 : 0)} unit=${e.chart?.unit || ''} tone=${C.dark ? 'dark' : 'light'} valueLabels=${e.rows.length <= 9 && !many ? 'all' : undefined} />`, host);
    for (let i = 0, h = -1; i < 12; i++) { await wait(); const now = host.scrollHeight; if (now === h && i > 1) break; h = now; }
    await document.fonts?.ready;
    const svg = await chartToSVG(host, { background: 'transparent', padding: 0, fonts: false }), size = /width="([\d.]+)" height="([\d.]+)"/.exec(svg);
    return svg.replace(/^<svg /, `<svg role="img" aria-label="圖表" style="display:block;width:100%;height:100%" preserveAspectRatio="xMidYMid meet" `).replace(size ? size[0] : '', '');
  } finally { render(null, host); host.remove(); }
}
