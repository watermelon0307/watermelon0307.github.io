// 圖中間的大數字：數字大、單位小。太長就整組縮小到放得下，數字不截斷。
import { html } from '../core/lib.mjs';
import { splitUnits } from './format.mjs';
import { fitText } from './measure.mjs';
import { f2 } from './scale.mjs';

const SMALL = 0.46, GAP = 3;

// 沒有數字的字（「很好」）當成一個詞，用內文字體，不用數字那套
function partsOf(text) { const q = splitUnits(text); return q.some((t) => t.big) ? q : [{ s: String(text), word: true }]; }

/** 一百像素時量一次再等比例換算：單位有最小字級，所以分兩段算 */
function sizeOf(ctx, parts, room, max) {
  const wide = (big) => parts.filter((q) => !!(q.big || q.word) === big).reduce((s, q) => s + (q.big ? ctx.hero(q.s, 100) : ctx.width(q.s, 100, q.word ? 600 : 500)) / 100, 0), B = Math.max(0.1, wide(true)), S = wide(false), free = room - GAP * (parts.length - 1);
  const px = Math.min(max, free / (B + S * SMALL));
  return px * SMALL >= ctx.fs ? px : Math.min(max, (free - S * ctx.fs) / B);
}

/** x、y 是文字底線的中點；room 最寬多少；max 數字最大幾像素 */
export function Hero({ ctx, text, x, y, room, max }) {
  const parts = partsOf(text), least = ctx.fs * 1.15, px = sizeOf(ctx, parts, room, parts[0].word ? max * 0.72 : max), small = f2(Math.max(ctx.fs, px * SMALL)) + 'px';
  if (px < least) return html`<text class="cht-big word" x=${f2(x)} y=${f2(y)} text-anchor="middle" style=${{ fontSize: f2(least) + 'px' }}>${fitText(text, room, (t) => ctx.width(t, least, 600))}</text>`;
  return html`<text class=${'cht-big' + (parts[0].word ? ' word' : '')} x=${f2(x)} y=${f2(y)} text-anchor="middle" style=${{ fontSize: f2(px) + 'px' }}>${parts.map((q, i) => html`<tspan key=${i} class=${q.big || q.word ? '' : 'unit'} dx=${i ? GAP : undefined} style=${q.big || q.word ? undefined : { fontSize: small }}>${q.s}</tspan>`)}</text>`;
}
