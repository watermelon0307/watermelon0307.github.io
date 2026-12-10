/* 餘溫卡牌俱樂部 · 虹色失序 —— 卡面（os/chroma-cards.js）→ window.ChromaCards
 * 卡面用 DOM＋內嵌 SVG 畫（字清楚、iPad 上不用重畫 canvas）；外觀皮膚由外層的 data-cskin 換 CSS（cardclub.css）。
 * 每個顏色都有自己的圖形符號（色覺辨識）：緋紅＝火焰、蒼藍＝沙漏、翠綠＝葉、琥珀＝光芒。
 *   html(card, { size, sel, dim, lift }) → 字串     card = { id, c, k, n }；card 是 null 或 { back:true } 時畫牌背
 *   back(opts) → 牌背字串；sym(color) → 顏色符號 SVG；icon(kind) → 功能符號 SVG；name(card) → 中文名
 */
(function () {
  'use strict';
  var ZH = { crimson: '緋紅', azure: '蒼藍', verdant: '翠綠', amber: '琥珀', rev: '時序逆流', seal: '靜默結界', mirror: '鏡面折射', swap: '色彩交換', double: '雙重幻彩', rift: '虹色裂隙', echo: '虹色共鳴' };
  var EN = { crimson: 'CRIMSON', azure: 'AZURE', verdant: 'VERDANT', amber: 'AMBER', rev: 'REVERSE', seal: 'SEAL', mirror: 'MIRROR', swap: 'EXCHANGE', double: 'DOUBLE', rift: 'RIFT', echo: 'RESONANCE' };
  var SYM = {
    crimson: '<path d="M12 2.2c1.6 3.2 6 5.6 6 10.6a6 6 0 0 1-12 0c0-2.6 1.4-4.3 2.6-5.4.1 1.9.9 3.1 2.2 3.8-.4-3.5.2-6.5 1.2-9z" fill="currentColor"/><path d="M12 13.2c.9 1.2 2.2 2 2.2 3.6a2.2 2.2 0 0 1-4.4 0c0-1.5 1.2-2.4 2.2-3.6z" fill="rgba(255,255,255,.55)"/>',
    azure: '<path d="M6.5 3h11M6.5 21h11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M8 3c0 5.2 8 5.6 8 9s-8 3.8-8 9M16 3c0 5.2-8 5.6-8 9s8 3.8 8 9" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/><path d="M9.6 19.6c.6-2 4.2-2 4.8 0z" fill="currentColor"/>',
    verdant: '<path d="M4.5 19.5C4.2 10 10.5 4 20 3.6c.3 9.6-5.6 16-15.5 15.9z" fill="currentColor"/><path d="M5.5 18.5 15 9" stroke="rgba(255,255,255,.6)" stroke-width="1.3" stroke-linecap="round"/>',
    amber: '<path d="M12 1.8l2.3 7.9 7.9 2.3-7.9 2.3L12 22.2l-2.3-7.9L1.8 12l7.9-2.3z" fill="currentColor"/><circle cx="12" cy="12" r="2.1" fill="rgba(255,255,255,.7)"/>'
  };
  var ICON = {
    rev: '<path d="M4.2 11.2A8 8 0 0 1 18 6.3M19.8 12.8A8 8 0 0 1 6 17.7" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round"/><path d="M18.6 2.6v4.3h-4.3M5.4 21.4v-4.3h4.3" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
    seal: '<path d="M12 2.4l8.3 4.8v9.6L12 21.6l-8.3-4.8V7.2z" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/><circle cx="12" cy="12" r="4.3" stroke="currentColor" stroke-width="1.7" fill="none"/><path d="M9 15l6-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    mirror: '<path d="M10.6 4 3.4 19h7.2z" fill="currentColor"/><path d="M13.4 4l7.2 15h-7.2z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/><path d="M12 2v20" stroke="currentColor" stroke-width="1" stroke-dasharray="1.6 1.6"/>',
    swap: '<path d="M4 8.2h14.2M14.6 4.6l3.6 3.6-3.6 3.6M20 15.8H5.8M9.4 12.2l-3.6 3.6 3.6 3.6" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    double: '<path d="M8.6 3.4l5 8.6-5 8.6-5-8.6z" fill="currentColor" opacity=".55"/><path d="M15.4 3.4l5 8.6-5 8.6-5-8.6z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/>',
    rift: '<path d="M12 2.6 21.4 20H2.6z" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round"/><path d="M12.6 7.4 10.4 12l3 2-2.2 4.6" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    echo: '<circle cx="12" cy="12" r="2.4" fill="currentColor"/><circle cx="12" cy="12" r="5.8" stroke="currentColor" stroke-width="1.5" fill="none"/><circle cx="12" cy="12" r="9.4" stroke="currentColor" stroke-width="1.2" fill="none" stroke-dasharray="2.4 2"/>'
  };
  function svg(inner, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>'; }
  function sym(c) { return SYM[c] ? svg(SYM[c], 'cc-sym') : ''; }
  function icon(k) { return ICON[k] ? svg(ICON[k], 'cc-ico') : ''; }
  function name(card) {
    if (!card) return '牌背';
    if (card.k === 'num') return ZH[card.c] + ' ' + card.n;
    return (card.c ? ZH[card.c] + '・' : '') + ZH[card.k];
  }
  function back(o) {
    o = o || {};
    return '<div class="cc-card back' + (o.cls ? ' ' + o.cls : '') + '"' + (o.style ? ' style="' + o.style + '"' : '') + ' aria-label="牌背"><div class="cc-face"><i class="cc-bk"></i><i class="cc-bkm">' + svg('<path d="M12 2.5l8.2 9.5L12 21.5 3.8 12z" stroke="currentColor" stroke-width="1.1" fill="none"/><path d="M12 6.4l4.8 5.6L12 17.6 7.2 12z" fill="currentColor" opacity=".5"/>') + '</i></div></div>';
  }
  function html(card, o) {
    o = o || {};
    if (!card || card.back) return back(o);
    var wild = !card.c, mid, corner;
    if (card.k === 'num') { mid = '<b class="cc-num">' + card.n + '</b>'; corner = '<b>' + card.n + '</b>'; }
    else { mid = icon(card.k); corner = icon(card.k); }
    var cls = 'cc-card' + (wild ? ' wild' : '') + (card.k !== 'num' ? ' fn' : '') + (o.sel ? ' sel' : '') + (o.dim ? ' dim' : '') + (o.lift ? ' can' : '') + (o.cls ? ' ' + o.cls : '');
    return '<div class="' + cls + '" data-c="' + (card.c || 'wild') + '" data-k="' + card.k + '"' + (card.id ? ' data-id="' + card.id + '"' : '') + (o.style ? ' style="' + o.style + '"' : '') +
      ' role="img" aria-label="' + name(card) + '"><div class="cc-face"><i class="cc-glow"></i><i class="cc-sheen"></i>' +
      '<span class="cc-cn tl">' + corner + (card.c ? sym(card.c) : '') + '</span>' +
      '<span class="cc-mid">' + mid + '</span>' +
      '<span class="cc-cn br">' + corner + (card.c ? sym(card.c) : '') + '</span>' +
      (card.k !== 'num' ? '<span class="cc-tag">' + ZH[card.k] + '</span>' : '<span class="cc-tag sm">' + EN[card.c] + '</span>') +
      '</div></div>';
  }
  window.ChromaCards = { html: html, back: back, sym: sym, icon: icon, name: name, ZH: ZH, EN: EN, svg: svg };
})();
