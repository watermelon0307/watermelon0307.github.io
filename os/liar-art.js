/* 餘溫桌遊俱樂部 · 謊言公館 LIAR'S MANOR —— 美術（os/liar-art.js）
 * 一般 <script>：window.LMArt。全部是內嵌 SVG（不下載圖片），顏色走 CSS 變數，四個主題共用同一套圖形。
 *   sym(k)          天體符號（sun 太陽｜moon 月亮｜star 星辰｜ill 幻象），64×64，currentColor
 *   card(k, cls)    一張牌（正面）HTML；back(cls) 卡背「謊言之眼」——所有卡背完全一樣
 *   badge(kind)     信譽：candle 燭火｜mask 假面｜crystal 靈魂結晶
 *   guestMask(hue)  沒有頭像的來賓：一張半臉面具
 *   icon(n)         線條圖示
 *   THEMES          午夜公館 manor｜白兔茶會 rabbit｜新霓市地下俱樂部 neon｜黑金假面宴 noir
 * iPad：不用 SVG 濾鏡；光暈用放射漸層。
 */
(function (G) {
  'use strict';
  var ZH = { sun: '太陽', moon: '月亮', star: '星辰', ill: '幻象' }, EN = { sun: 'SOL', moon: 'LUNA', star: 'ASTRA', ill: 'ILLUSIO' };
  var SYM = {
    sun: '<circle cx="32" cy="32" r="10.5" fill="currentColor"/><circle cx="32" cy="32" r="14.5" fill="none" stroke="currentColor" stroke-width="1.4"/>' +
      (function () { var h = ''; for (var i = 0; i < 16; i++) { var a = i * Math.PI / 8, l = i % 2 ? 22 : 28, w = i % 2 ? 1.4 : 2.4; h += '<path d="M' + (32 + Math.cos(a) * 17.5).toFixed(2) + ' ' + (32 + Math.sin(a) * 17.5).toFixed(2) + 'L' + (32 + Math.cos(a) * l).toFixed(2) + ' ' + (32 + Math.sin(a) * l).toFixed(2) + '" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round"/>'; } return h; })(),
    moon: '<path d="M40.5 8.5A24 24 0 1 0 40.5 55.5A19.5 19.5 0 1 1 40.5 8.5Z" fill="currentColor"/><circle cx="47" cy="17" r="1.6" fill="currentColor"/><circle cx="52" cy="27" r="1" fill="currentColor"/><circle cx="50" cy="44" r="1.3" fill="currentColor"/>',
    star: '<path d="M32 4C33.6 22 42 30.4 60 32C42 33.6 33.6 42 32 60C30.4 42 22 33.6 4 32C22 30.4 30.4 22 32 4Z" fill="currentColor"/><path d="M50 9C50.5 13 51.6 14 55.5 14.5C51.6 15 50.5 16 50 20C49.5 16 48.4 15 44.5 14.5C48.4 14 49.5 13 50 9Z" fill="currentColor"/><path d="M13 44C13.4 47 14.2 47.8 17 48.2C14.2 48.6 13.4 49.4 13 52.4C12.6 49.4 11.8 48.6 9 48.2C11.8 47.8 12.6 47 13 44Z" fill="currentColor"/>',
    ill: '<path d="M6 32C14 19 23 13.5 32 13.5S50 19 58 32C50 45 41 50.5 32 50.5S14 45 6 32Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><circle cx="32" cy="32" r="10.5" fill="currentColor"/><circle cx="32" cy="32" r="4.2" fill="var(--lm-card-bg,#111)"/><circle cx="35" cy="28.6" r="1.6" fill="currentColor" opacity=".9"/>' +
      '<path d="M32 4v5M32 55v5M12 12l3.5 3.5M52 12l-3.5 3.5M12 52l3.5-3.5M52 52l-3.5-3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
  };
  function sym(k) { return '<svg class="lm-sym" viewBox="0 0 64 64" aria-hidden="true">' + (SYM[k] || '') + '</svg>'; }
  // 牌框：雙線金框＋四角星芒＋上下的小法陣（100×140）
  var FRAME = '<svg class="lm-frame" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">' +
    '<rect x="4.5" y="4.5" width="91" height="131" rx="7" fill="none" stroke="var(--lm-gold)" stroke-width="1.2" opacity=".9"/>' +
    '<rect x="8.5" y="8.5" width="83" height="123" rx="4.5" fill="none" stroke="var(--lm-gold)" stroke-width=".6" opacity=".55"/>' +
    [[8.5, 8.5], [91.5, 8.5], [8.5, 131.5], [91.5, 131.5]].map(function (p) { return '<path d="M' + p[0] + ' ' + (p[1] - 4) + 'Q' + p[0] + ' ' + p[1] + ' ' + (p[0] + 4) + ' ' + p[1] + 'Q' + p[0] + ' ' + p[1] + ' ' + p[0] + ' ' + (p[1] + 4) + 'Q' + p[0] + ' ' + p[1] + ' ' + (p[0] - 4) + ' ' + p[1] + 'Q' + p[0] + ' ' + p[1] + ' ' + p[0] + ' ' + (p[1] - 4) + 'Z" fill="var(--lm-gold)"/>'; }).join('') +
    '<path d="M38 17h24M42 20h16M38 123h24M42 120h16" stroke="var(--lm-gold)" stroke-width=".7" opacity=".7"/>' +
    '<circle cx="50" cy="66" r="27" fill="none" stroke="var(--lm-gold)" stroke-width=".5" opacity=".45" stroke-dasharray="1.5 3"/>' +
    '<circle cx="50" cy="66" r="31" fill="none" stroke="var(--lm-gold)" stroke-width=".4" opacity=".3"/></svg>';
  function card(k, cls) {
    return '<span class="lm-card ' + (cls || '') + '" data-k="' + k + '"><span class="lm-face">' + FRAME + '<span class="lm-glow" aria-hidden="true"></span>' + sym(k) + '<b>' + (ZH[k] || '') + '</b><em>' + (EN[k] || '') + '</em></span></span>';
  }
  // 卡背「謊言之眼」：深黑底、古金幾何線、占星法陣、中央的眼
  var BACK = (function () {
    var h = '<svg class="lm-backart" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">';
    h += '<rect x="4.5" y="4.5" width="91" height="131" rx="7" fill="none" stroke="var(--lm-gold)" stroke-width="1.1"/>';
    h += '<rect x="8" y="8" width="84" height="124" rx="4.5" fill="none" stroke="var(--lm-gold)" stroke-width=".5" opacity=".6"/>';
    // 外圈刻度與占星法陣
    h += '<circle cx="50" cy="70" r="33" fill="none" stroke="var(--lm-gold)" stroke-width=".7" opacity=".8"/><circle cx="50" cy="70" r="29" fill="none" stroke="var(--lm-gold)" stroke-width=".45" opacity=".6"/>';
    for (var i = 0; i < 24; i++) { var a = i * Math.PI / 12, r1 = i % 2 ? 30 : 29, r2 = 33; h += '<path d="M' + (50 + Math.cos(a) * r1).toFixed(2) + ' ' + (70 + Math.sin(a) * r1).toFixed(2) + 'L' + (50 + Math.cos(a) * r2).toFixed(2) + ' ' + (70 + Math.sin(a) * r2).toFixed(2) + '" stroke="var(--lm-gold)" stroke-width=".5" opacity=".7"/>'; }
    // 兩個交疊的三角形（六芒）
    var tri = function (rot) { var p = []; for (var k = 0; k < 3; k++) { var b = rot + k * 2 * Math.PI / 3; p.push((50 + Math.cos(b) * 29).toFixed(2) + ' ' + (70 + Math.sin(b) * 29).toFixed(2)); } return '<path d="M' + p.join('L') + 'Z" fill="none" stroke="var(--lm-gold)" stroke-width=".55" opacity=".55"/>'; };
    h += tri(-Math.PI / 2) + tri(Math.PI / 2);
    // 上下兩道光芒、四角菱形
    h += '<path d="M50 14v18M50 108v18M18 70h-8M82 70h8" stroke="var(--lm-gold)" stroke-width=".6" opacity=".7"/>';
    [[16, 18], [84, 18], [16, 122], [84, 122]].forEach(function (p) { h += '<path d="M' + p[0] + ' ' + (p[1] - 4) + 'L' + (p[0] + 3) + ' ' + p[1] + 'L' + p[0] + ' ' + (p[1] + 4) + 'L' + (p[0] - 3) + ' ' + p[1] + 'Z" fill="none" stroke="var(--lm-gold)" stroke-width=".6"/>'; });
    // 眼睛
    h += '<path d="M28 70C34 60 42 56 50 56S66 60 72 70C66 80 58 84 50 84S34 80 28 70Z" fill="var(--lm-back2)" stroke="var(--lm-gold)" stroke-width="1.1"/>';
    h += '<circle cx="50" cy="70" r="9" fill="none" stroke="var(--lm-gold)" stroke-width="1"/><circle cx="50" cy="70" r="4.6" fill="var(--lm-gold)"/><circle cx="52" cy="67.6" r="1.3" fill="var(--lm-back)"/>';
    h += '<path d="M50 50v-4M42 52l-2-3.4M58 52l2-3.4M50 90v4" stroke="var(--lm-gold)" stroke-width=".8" stroke-linecap="round"/>';
    return h + '</svg>';
  })();
  function back(cls) { return '<span class="lm-card lm-back ' + (cls || '') + '"><span class="lm-bface">' + BACK + '</span></span>'; }
  /** 可以翻面的牌（前後兩面都畫好，翻牌只轉 transform） */
  function flip(k, cls) {
    return '<span class="lm-flip ' + (cls || '') + '" data-k="' + k + '"><span class="lm-fin"><span class="lm-side lm-sback">' + back() + '</span><span class="lm-side lm-sfront">' + card(k) + '</span></span></span>';
  }
  // 信譽圖示
  var BADGE = {
    candle: '<svg class="lm-badge-art" viewBox="0 0 24 40" aria-hidden="true"><path class="lm-flame" d="M12 2C15.5 7 16.5 10 16.5 12.6A4.5 4.5 0 0 1 7.5 12.6C7.5 10 9 7.5 12 2Z" fill="url(#lmFlame)"/><path class="lm-flame-core" d="M12 7.5C13.6 10 14 11.5 14 12.8A2 2 0 0 1 10 12.8C10 11.6 10.6 10 12 7.5Z" fill="#FFF6D8"/>' +
      '<rect x="8" y="17" width="8" height="18" rx="1.5" fill="var(--lm-wax,#EDE2C8)"/><path d="M8 19.5c1.2 1.8 2.2 2.6 2.2 4.4M16 19c-.8 1.4-1 2.6-1 3.6" stroke="rgba(0,0,0,.12)" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M12 13.5V17" stroke="#3a2a1a" stroke-width="1"/>' +
      '<path d="M4 35h16l-2 4H6z" fill="var(--lm-gold)"/></svg>',
    mask: '<svg class="lm-badge-art" viewBox="0 0 40 28" aria-hidden="true"><path d="M3 7C9 3.5 15 4 20 8C25 4 31 3.5 37 7C38 15 34 23 27 23C23 23 21.5 20 20 18C18.5 20 17 23 13 23C6 23 2 15 3 7Z" fill="var(--lm-gold)"/><path d="M9.5 12.5C11.5 10.5 14.5 10.5 16 12.6C14 14.6 11.2 14.6 9.5 12.5ZM30.5 12.5C28.5 10.5 25.5 10.5 24 12.6C26 14.6 28.8 14.6 30.5 12.5Z" fill="var(--lm-bg,#120a14)"/><path class="lm-crack" d="M20 8L18.4 13L21 16.4L19 22" stroke="var(--lm-bg,#120a14)" stroke-width="1.3" fill="none"/></svg>',
    crystal: '<svg class="lm-badge-art" viewBox="0 0 24 36" aria-hidden="true"><path d="M12 2L21 12L12 34L3 12Z" fill="var(--lm-crystal,#9fd8ff)"/><path d="M12 2L21 12H3Z" fill="#fff" opacity=".45"/><path d="M12 2V34M3 12L12 18L21 12" stroke="#fff" stroke-width=".7" opacity=".55" fill="none"/></svg>'
  };
  var DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><radialGradient id="lmFlame" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#FFF3C4"/><stop offset=".45" stop-color="#FFB547"/><stop offset="1" stop-color="#E8572A"/></radialGradient></defs></svg>';
  function badge(kind) { return BADGE[kind] || BADGE.candle; }
  function guestMask(hue) {
    return '<svg class="lm-gmask" viewBox="0 0 64 64" aria-hidden="true" style="--h:' + (hue | 0) + '"><circle cx="32" cy="32" r="32" fill="hsl(var(--h) 30% 18%)"/><path d="M32 12c-11 0-18 8-18 19 0 12 8 22 18 22s18-10 18-22c0-11-7-19-18-19z" fill="hsl(var(--h) 25% 32%)"/>' +
      '<path d="M9 29C17 24 25 24.5 32 30C39 24.5 47 24 55 29C56 37 51 43 43 43C38.6 43 35 40 32 37C29 40 25.4 43 21 43C13 43 8 37 9 29Z" fill="var(--lm-gold)"/><path d="M17 33.5C19.6 30.6 23.6 30.6 26 33.6C23.4 36.4 19.6 36.4 17 33.5ZM47 33.5C44.4 30.6 40.4 30.6 38 33.6C40.6 36.4 44.4 36.4 47 33.5Z" fill="hsl(var(--h) 30% 12%)"/>' +
      '<path d="M55 29c3-1 5 1 6 4" stroke="var(--lm-gold)" stroke-width="1.6" fill="none"/></svg>';
  }
  var IC = {
    back: '<path d="m15 5-7 7 7 7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M21.5 12h-3M5.5 12h-3M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1M18.7 18.7l-2.1-2.1M7.4 7.4 5.3 5.3"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>', eye: '<path d="M2 12c3-5 6.5-7.5 10-7.5S19 7 22 12c-3 5-6.5 7.5-10 7.5S5 17 2 12z"/><circle cx="12" cy="12" r="3.2"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.6 5.2"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 21h8M9.5 18h5"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.9 0-1.4-1.3-1.7-1.3-3 0-1 .8-1.6 1.9-1.6H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', sound: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="m17 9.5 5 5M22 9.5l-5 5"/>', pause: '<path d="M8 5v14M16 5v14"/>',
    crown: '<path d="M3.5 8 7 13l5-7 5 7 3.5-5-2 11h-13z"/><path d="M6 21h12"/>', mask: '<path d="M2.5 7.5C6.5 5 9.5 5.4 12 8c2.5-2.6 5.5-3 9.5-.5.6 6-2.4 10-6 10-1.7 0-2.6-1.3-3.5-2.6-.9 1.3-1.8 2.6-3.5 2.6-3.6 0-6.6-4-6-10z"/><path d="M6.5 11c1.2-1 2.6-1 3.5.2M17.5 11c-1.2-1-2.6-1-3.5.2"/>',
    dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    duel: '<path d="M4 4l9 9M4 8V4h4M20 4l-9 9M20 8V4h-4M8 15l-3 3M16 15l3 3M6.5 19.5l-2-2M17.5 19.5l2-2"/>', timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.3 2.4c-.6.3-.9.8-.9 1.5V14M12 17.2v.1"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    candle: '<path d="M12 3c1.8 2.4 2.4 3.6 2.4 4.8a2.4 2.4 0 0 1-4.8 0C9.6 6.6 10.2 5.4 12 3z"/><rect x="9" y="11" width="6" height="9" rx="1"/><path d="M6 21h12"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', moon: '<path d="M15 3.5a8.5 8.5 0 1 0 5.5 15A7 7 0 1 1 15 3.5z"/>', star: '<path d="M12 3c.6 5.4 3.6 8.4 9 9-5.4.6-8.4 3.6-9 9-.6-5.4-3.6-8.4-9-9 5.4-.6 8.4-3.6 9-9z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>'
  };
  function icon(n) { var d = IC[n]; return d ? '<svg class="lm-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>' : ''; }

  // 主題：只改美術與音色，不影響規則
  var THEMES = [
    { id: 'manor', zh: '午夜公館', en: 'Midnight Manor', note: '暗紅絨布、古董燭台、哥德式裝飾', dark: true,
      vars: { '--lm-bg': '#0E080C', '--lm-bg2': '#1A0E14', '--lm-felt': '#5A1020', '--lm-felt2': '#2A070F', '--lm-rim': '#3B2416', '--lm-rim2': '#6B4528', '--lm-gold': '#D9B26A', '--lm-gold2': '#F3DDA4', '--lm-ink': '#F2E6D2', '--lm-mute': '#B39E8A', '--lm-red': '#D23A3A', '--lm-silver': '#E4ECF5', '--lm-card-bg': '#17101A', '--lm-back': '#0B0709', '--lm-back2': '#1E1418', '--lm-line': 'rgba(217,178,106,.28)', '--lm-panel': 'rgba(30,16,22,.92)', '--lm-wax': '#EDE2C8' } },
    { id: 'rabbit', zh: '白兔茶會', en: 'White Rabbit Tea', note: '童話風格、懷錶、棋盤格與兔子面具', dark: true,
      vars: { '--lm-bg': '#141022', '--lm-bg2': '#211A36', '--lm-felt': '#2F5B4E', '--lm-felt2': '#143128', '--lm-rim': '#E9E1F2', '--lm-rim2': '#B8A8D6', '--lm-gold': '#E8C27A', '--lm-gold2': '#FFF0C8', '--lm-ink': '#F6F1FF', '--lm-mute': '#B9B0D2', '--lm-red': '#E2496A', '--lm-silver': '#F4F1FF', '--lm-card-bg': '#1D1830', '--lm-back': '#1A1530', '--lm-back2': '#2A2246', '--lm-line': 'rgba(232,194,122,.3)', '--lm-panel': 'rgba(33,26,54,.94)', '--lm-wax': '#FFF8EC' } },
    { id: 'neon', zh: '新霓市地下俱樂部', en: 'Neonia Underground', note: '霓虹燈、全息卡牌、賽博朋克', dark: true,
      vars: { '--lm-bg': '#05070D', '--lm-bg2': '#0B1020', '--lm-felt': '#0E2A3A', '--lm-felt2': '#041018', '--lm-rim': '#10161F', '--lm-rim2': '#21E6D2', '--lm-gold': '#2EF2DC', '--lm-gold2': '#B7FFF6', '--lm-ink': '#E6FBFF', '--lm-mute': '#86A6B4', '--lm-red': '#FF3D8B', '--lm-silver': '#D8F6FF', '--lm-card-bg': '#08121C', '--lm-back': '#060A12', '--lm-back2': '#0E1A28', '--lm-line': 'rgba(46,242,220,.3)', '--lm-panel': 'rgba(8,14,26,.94)', '--lm-wax': '#CFFAF4' } },
    { id: 'noir', zh: '黑金假面宴', en: 'Noir & Gold Masquerade', note: '金箔卡牌、黑色大理石、華麗面具', dark: true,
      vars: { '--lm-bg': '#070707', '--lm-bg2': '#121212', '--lm-felt': '#1C1C1E', '--lm-felt2': '#0A0A0B', '--lm-rim': '#1A1712', '--lm-rim2': '#A98745', '--lm-gold': '#E2C075', '--lm-gold2': '#FFF0C2', '--lm-ink': '#F5EEDC', '--lm-mute': '#A69A85', '--lm-red': '#C8343A', '--lm-silver': '#EEF0F3', '--lm-card-bg': '#0F0E0C', '--lm-back': '#080808', '--lm-back2': '#17150F', '--lm-line': 'rgba(226,192,117,.3)', '--lm-panel': 'rgba(18,18,18,.94)', '--lm-wax': '#F2EBDC' } }
  ];
  function theme(id) { return THEMES.filter(function (t) { return t.id === id; })[0] || THEMES[0]; }

  // 角色形象（3D 擬人動物 × 哥德式服裝）：只影響外觀、聲音與動畫，不影響規則與勝率。3D 模型在 liar-avatars.js。
  var LOOKS = [
    { id: 'rabbit', no: '01', zh: '拉比', sp: '白兔', en: 'RABI', note: '白色兔耳、黑色燕尾服、金色懷錶，優雅而狡黠。', idle: '查看懷錶', play: '優雅推牌', ch: '兔耳豎起', tint: '#E9E4EA' },
    { id: 'cat', no: '02', zh: '諾克斯', sp: '黑貓', en: 'NOX', note: '紫色眼睛、黑金禮服、銀色胸針，神秘慵懶。', idle: '搖晃尾巴', play: '單手滑牌', ch: '眯眼挑眉', tint: '#7B4FD0' },
    { id: 'fox', no: '03', zh: '雷恩', sp: '赤狐', en: 'RAYNE', note: '赤紅毛髮、酒紅西裝、金絲眼鏡，精明從容。', idle: '整理領帶', play: '扇形展牌', ch: '狡黠微笑', tint: '#D8642A' },
    { id: 'wolf', no: '04', zh: '沃爾夫', sp: '灰狼', en: 'WOLF', note: '灰色毛髮、深色大衣、皮革手套，沉默冷峻。', idle: '雙手抱胸', play: '俐落落牌', ch: '敲擊桌面', tint: '#7D838C' },
    { id: 'crow', no: '05', zh: '科爾', sp: '烏鴉', en: 'CORR', note: '漆黑羽毛、高禮帽、魔術師披風，充滿戲劇感。', idle: '整理羽毛', play: '魔術式翻牌', ch: '張開翅膀', tint: '#3A8C95' },
    { id: 'sheep', no: '06', zh: '米婭', sp: '綿羊', en: 'MIA', note: '奶白色捲毛、蕾絲洋裝、黑色蝴蝶結，甜美安靜。', idle: '撥弄蝴蝶結', play: '雙手推牌', ch: '歪頭疑惑', tint: '#F1E6D2' },
    { id: 'deer', no: '07', zh: '艾爾', sp: '白鹿', en: 'AEL', note: '金色鹿角、墨綠禮服、星辰配飾，古典高貴。', idle: '整理袖口', play: '輕放卡牌', ch: '優雅抬手', tint: '#3D7A5C' },
    { id: 'owl', no: '08', zh: '奧斯', sp: '夜梟', en: 'OSS', note: '圓框眼鏡、古董背心、深棕羽毛，睿智嚴肅。', idle: '推眼鏡', play: '仔細排列', ch: '睜大眼睛', tint: '#8A5A33' },
    { id: 'bear', no: '09', zh: '泰迪', sp: '玩偶熊', en: 'TEDDY', note: '縫線玩偶外觀、拼接外套、鈕扣眼睛，詭異可愛。', idle: '搖晃身體', play: '笨拙推牌', ch: '驚訝歪頭', tint: '#5B4BB0' },
    { id: 'raccoon', no: '10', zh: '洛奇', sp: '浣熊', en: 'ROCKY', note: '條紋尾巴、不對稱背心、俏皮表情，古靈精怪。', idle: '把玩卡牌', play: '快速滑牌', ch: '舉手抗議', tint: '#8E8A84' },
    { id: 'moth', no: '11', zh: '露娜', sp: '月蛾', en: 'LUNA', note: '銀白觸角、月光披肩、半透明翅膀，夢幻幽靜。', idle: '輕拍翅膀', play: '漂浮式落牌', ch: '觸角抖動', tint: '#BFB6F0' },
    { id: 'goat', no: '12', zh: '莫里斯', sp: '黑山羊', en: 'MORRIS', note: '彎曲羊角、黑紅禮服、金色飾品，威嚴神秘。', idle: '敲擊扶手', play: '沉穩落牌', ch: '緩慢抬頭', tint: '#A3242C' }
  ];
  var SKINS = [
    { id: 'classic', zh: '經典造型', note: '每個角色自己的招牌服裝' },
    { id: 'noble', zh: '黑金貴族', note: '黑色禮服、金色刺繡與肩章' },
    { id: 'astro', zh: '午夜占星師', note: '深藍星紋長袍、金色星辰配飾' },
    { id: 'jester', zh: '荒誕小丑', note: '紅黑菱格、白色縐領' },
    { id: 'tea', zh: '白兔茶會', note: '藍白條紋、蕾絲領口、銀色飾品' },
    { id: 'neon', zh: '霓虹幻夜', note: '黑色外套、紫青色發光滾邊' },
    { id: 'masq', zh: '假面盛宴', note: '金色花紋禮服、華麗半臉面具' }
  ];
  var ACCS = [['hat', '禮帽'], ['glasses', '眼鏡'], ['mask', '面具'], ['watch', '懷錶'], ['bow', '領結'], ['gloves', '手套']];
  function look(id) { return LOOKS.filter(function (x) { return x.id === id; })[0] || null; }

  var API = { ZH: ZH, EN: EN, sym: sym, card: card, back: back, flip: flip, badge: badge, guestMask: guestMask, icon: icon, THEMES: THEMES, theme: theme, DEFS: DEFS, LOOKS: LOOKS, SKINS: SKINS, ACCS: ACCS, look: look };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.LMArt = API;
})(typeof window !== 'undefined' ? window : this);
