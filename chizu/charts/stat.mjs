// 數字磚：一個數字、跟之前比多了還是少了、最近的走勢。
import { html, useRef } from '../core/lib.mjs';
import { memo, Icon, fontSize } from './frame.mjs';
import { useTheme, useStyles, useWidth, paint, VEIL } from './theme.mjs';
import { makeFormat, isNum, toNumber, percent, withUnit, splitUnits } from './format.mjs';
import { clamp, f2 } from './scale.mjs';
import { Sparkline } from './spark.mjs';

const ARROW = { up: 'M5 9.4V1.6M1.7 4.9 5 1.6 8.3 4.9', down: 'M5 1.6V9.4M1.7 6.1 5 9.4 8.3 6.1' };

/**
 * 跟之前比。回傳 { dir:'up'|'down'|'same', tone:'ok'|'bad'|'', text } 或 null（沒得比）。
 * 之前是 0 的時候比例沒有意義，改寫相差多少。
 */
export function compare({ value, previous, delta, versus = '上次', good = 'up', format }, fmt) {
  const given = delta && typeof delta === 'object' ? delta : { value: delta }, diff = toNumber(given.value), before = toNumber(previous), now = toNumber(value);
  let change = diff, show = given.format === 'number' ? (v) => fmt.short(v) : (v) => percent(v);
  if (!isNum(change)) {
    if (!isNum(before) || !isNum(now)) return null;
    // 百分比之間直接講差幾個百分點，「50% 變 60%」寫「多 20%」會讀錯
    if (format === 'percent' || format?.type === 'percent') { change = now - before; show = (v) => percent(v).replace('%', ' 個百分點'); } else if (before === 0) { change = now; show = (v) => fmt.short(v); } else change = (now - before) / Math.abs(before);
  }
  const name = given.label || versus, text = show(Math.abs(change)), dir = change === 0 || /^(<|0(%|\s|$))/.test(text) ? 'same' : change > 0 ? 'up' : 'down';
  return { dir, tone: dir === 'same' || (good !== 'up' && good !== 'down') ? '' : dir === good ? 'ok' : 'bad', text: dir === 'same' ? `和${name}${change ? '差不多' : '一樣'}` : `比${name}${dir === 'up' ? '多' : '少'} ${text}` };
}

function Big({ parts, px, small }) {
  return parts.map((q, i) => (q.big ? html`<b key=${i} style=${{ fontSize: f2(px) + 'px' }}>${q.s}</b>` : html`<i key=${i} style=${{ fontSize: f2(small) + 'px' }}>${q.s}</i>`));
}

/** 數字磚。用法見 index.mjs。 */
export const StatTile = memo((p) => {
  const root = useRef(), theme = useTheme(root, p.tone), W = useWidth(root), fs = fontSize(p.textSize), fmt = makeFormat(p.format, p.unit), v = toNumber(p.value), empty = !isNum(v);
  useStyles();
  const text = empty ? '—' : withUnit(fmt.short(v), fmt.unit === '%' ? '%' : fmt.type === 'number' ? fmt.unit : ''), parts = splitUnits(text).length && !empty ? splitUnits(text) : [{ s: text, big: true }];
  const change = !empty && compare(p, fmt), trend = (p.trend || []).length > 1 ? p.trend : null, side = trend && W >= 230 && p.trendAt !== 'below', room = (W || 200) - (side ? 96 + 16 : 0);
  // 數字太長就一路縮小到放得下，不換行也不截斷
  const width = (px, small) => (theme ? parts.reduce((s, q) => s + (q.big ? theme.hero(q.s, px) : theme.width(q.s, small)) + 4, 0) : 0), max = (p.size === 'l' ? 3.6 : p.size === 's' ? 1.9 : 2.5) * fs, px = clamp(max * Math.min(1, room / Math.max(1, width(max, max * 0.46))), fs * 1.3, max);
  const goal = toNumber(p.target), done = isNum(goal) && goal > 0 && !empty ? v / goal : null, said = [p.label, fmt.value(v), change?.text, done == null ? '' : `目標 ${fmt.value(goal)}，完成 ${percent(done, 0)}`].filter(Boolean).join('，'), Tag = p.onClick ? 'button' : 'div';
  const spark = trend && html`<${Sparkline} class="trend" values=${trend} type=${p.trendType} y=${p.y} color=${p.color} width=${side ? 96 : 'fill'} height=${side ? 34 : 30} format=${p.format} unit=${p.unit} label=${(p.label || '') + '走勢'} area=${p.area} />`;
  return html`<${Tag} class=${'cht cht-stat ' + (side ? 'side ' : '') + (p.class || '')} ref=${root} type=${p.onClick ? 'button' : undefined} onClick=${p.onClick} aria-label=${p.onClick ? said : undefined} data-busy=${p.loading && !empty ? '' : undefined} style=${{ opacity: VEIL, '--cht-fs': fs + 'px', ...theme?.vars, ...p.style }}>
    <span class="cht-stat-main">
      <span class="lb">${p.icon && html`<${Icon} name=${p.icon} />`}${p.label}</span>
      ${p.loading && empty ? html`<span class="vl wait" role="status"><span class="cht-sr">載入中</span></span>` : html`<span class=${'vl' + (empty ? ' none' : '')}><${Big} parts=${parts} px=${px} small=${Math.max(fs, px * 0.46)} /></span>`}
      ${change ? html`<span class=${'dl ' + change.tone}>${change.dir !== 'same' && html`<svg width="10" height="11" viewBox="0 0 10 11" aria-hidden="true"><path d=${ARROW[change.dir]} /></svg>`}${change.text}</span>` : (p.hint || (empty && !p.loading)) && html`<span class="dl">${p.hint || '還沒有資料'}</span>`}
      ${done != null && html`<span class="cht-meter" role="img" aria-label=${`目標 ${fmt.value(goal)}，完成 ${percent(done, 0)}`}><i style=${{ width: clamp(done, 0, 1) * 100 + '%', background: theme && paint(theme, p.color, root.current) }} /></span><span class="dl goal"><span>目標 ${fmt.value(goal)}</span><b>${percent(done, 0)}</b></span>`}
    </span>${spark}
  </${Tag}>`;
});

/** 一排數字磚：放不下會自動換行，欄寬一致 */
export const StatRow = ({ children, min = 148, class: cls = '', style }) => html`<div class=${'cht-stats ' + cls} style=${{ '--cht-min': min + 'px', ...style }}>${children}</div>`;
