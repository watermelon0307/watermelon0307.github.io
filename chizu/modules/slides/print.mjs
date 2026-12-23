// 列印與 PDF：一頁一張、附備註、一頁六張。字是真的字，放大不會糊、也能搜尋。
import { escapeText } from '../../fmt/chars.mjs';
import { assetsOf, scenesOf, fontLinks } from './ready.mjs';
import { paintPage } from './paint.mjs';
const MM = 25.4 / 96, r2 = (v) => Math.round(v * 100) / 100, NOTE = "font:400 11.5pt/1.75 'Inter','Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif;color:#222;white-space:pre-wrap;overflow-wrap:anywhere";
const small = (sc, a, w) => `<div style="width:${w}px;height:${r2((w * sc.H) / sc.W)}px;overflow:hidden;contain:strict;border:1px solid #d8d4cc;box-sizing:content-box"><div style="width:${sc.W}px;height:${sc.H}px;transform:scale(${w / sc.W});transform-origin:0 0">${paintPage(sc, a)}</div></div>`;
/** how：'slides' | 'notes' | 'six' → { html, opts }，交給 printHTML */
export async function deckToPrint(deck, how = 'slides') {
  const scenes = scenesOf(deck), a = { ...(await assetsOf(scenes)), links: true }, { W, H } = scenes[0], tall = H > W; let body;
  if (how === 'notes') { const w = tall ? 330 : 660; body = scenes.map((sc) => `<section class="pg" style="padding:52px 66px;height:auto;min-height:900px">${small(sc, a, w)}<p style="margin:26px 0 0;${NOTE}">${escapeText(sc.slide.notes || '')}</p><b class="no">${sc.n}</b></section>`).join(''); }
  else if (how === 'six') { const w = tall ? 196 : 320, per = 6; body = Array.from({ length: Math.ceil(scenes.length / per) }, (_, k) => `<section class="pg six" style="height:1121px">${scenes.slice(k * per, k * per + per).map((sc) => `<figure>${small(sc, a, w)}<figcaption>${sc.n}</figcaption></figure>`).join('')}</section>`).join(''); }
  else body = scenes.map((sc) => `<section class="pg" style="width:${W}px;height:${H - 0.6}px">${paintPage(sc, a)}</section>`).join('');
  const css = `*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;background:#fff}.pg{position:relative;overflow:hidden;box-sizing:border-box;break-after:page;break-inside:avoid}.pg:last-child{break-after:auto}.no{position:absolute;right:66px;top:22px;font:500 9pt/1 system-ui,sans-serif;color:#8a8278}.six{display:grid;grid-template-columns:repeat(${tall ? 3 : 2},max-content);gap:34px 34px;justify-content:center;align-content:start;padding:60px 0 0}.six figure{margin:0}.six figcaption{font:500 9pt/1 system-ui,sans-serif;color:#8a8278;padding-top:6px}`;
  return { html: `<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>${escapeText(deck.title || '簡報')}</title>${fontLinks(scenes)}<style>${css}</style></head><body>${body}</body></html>`, opts: { paper: how === 'slides' ? [r2(W * MM), r2(H * MM)] : 'A4', margin: 0, header: false, footer: false } };
}
