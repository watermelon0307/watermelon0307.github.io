/* 心象美術館 INNER GALLERY — 美化工坊 ATELIER＋光影實驗室 LIGHT LAB
 *
 * 只改呈現、不改數值：材質、光影、背景展廳、展台、粒子、排版、動畫，以及方案管理（存成方案、套用、改名、複製、刪除、分享 JSON）。
 * 不改 gallery-3d.js：在 ig3d-ready 之後包住 IG3D.mount／update／set——先呼叫原本的函式，再把這裡的設定套上去；
 * 每一幀的微調掛在 scene.onBeforeRender，渲染完在 onAfterRender 還原，不會和展館自己的動畫互相累加。
 * 設定存在 localStorage：warmth.gallery.atelier（目前的樣子）、warmth.gallery.atelier.schemes（方案）、warmth.gallery.atelier.ui（上次停在哪一頁）。
 * 分享方案只匯出美化設定，不含角色名、數值、聊天或任何私人資料。
 * 畫面上的數值是角色模擬參數，不是心理診斷，也不代表 AI 有真實的情緒。
 */
(function () {
  'use strict';
  const IGX = window.IGX;
  const root = document.getElementById('igroot');
  const sheetWrap = document.getElementById('igsheet');
  if (!IGX || !root || !sheetWrap) return;

  const KEY = 'warmth.gallery.atelier';
  const REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const LOW = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const esc = IGX.esc;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const num = (x, a, b, d) => (typeof x === 'number' && isFinite(x)) ? clamp(x, a, b) : d;
  const oneOf = (x, list, d) => list.indexOf(x) >= 0 ? x : d;
  const toast = (m) => IGX.toast(m);

  if (!document.querySelector('link[data-atl-css]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'gallery-atelier.css'; l.setAttribute('data-atl-css', ''); document.head.appendChild(l);
  }
  root.classList.add('atl');

  // ---------- 顏色小工具 ----------
  function hex2rgb(h) { h = String(h).replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgb2hex(a) { return '#' + a.map((v) => ('0' + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2)).join(''); }
  function mix(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v, i) => v + (y[i] - v) * t)); }
  function lum(h) { const c = hex2rgb(h); return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; }
  // 色溫 → RGB（Tanner Helland 近似）
  function kelvinRGB(K) {
    const t = clamp(K, 1000, 40000) / 100; let r, g, b;
    if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
    else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
    return [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)];
  }
  const GELS = { none: null, rose: '#F2A7C3', amber: '#F3B562', jade: '#8FD3B6', cyan: '#8FE3F0', ice: '#9DB8E8', violet: '#B9A3FF' };
  const GEL_ZH = { none: '無濾片', rose: '玫瑰', amber: '琥珀', jade: '翡翠', cyan: '青藍', ice: '冰晶', violet: '紫羅蘭' };
  function lampHex(lp) { let h = rgb2hex(kelvinRGB(lp.k)); if (lp.gel && GELS[lp.gel]) h = mix(h, GELS[lp.gel], 0.65); return h; }

  // ================= 目錄 =================
  // 材質：每座展館只開放合理的材質；tint／amt 是往哪個顏色靠多少（保留一點情緒色），其餘是物理材質參數
  const MATS = {
    midnight: [
      { k: 'factory', zh: '原廠水晶', en: 'ORIGINAL', kind: 'glass', sw: '#95B9E7' },
      { k: 'clear', zh: '透明水晶', en: 'CLEAR', kind: 'glass', sw: '#E6F1FF', tint: '#EAF3FF', amt: .5, rough: .02, irid: .45, clear: 1, env: 2.8, op: .82 },
      { k: 'frost', zh: '磨砂冰晶', en: 'FROSTED', kind: 'matte', sw: '#D6E4F2', tint: '#DCE9F5', amt: .55, rough: .5, irid: .08, clear: .25, env: 1.3, op: 1.3 },
      { k: 'smoke', zh: '煙霧玻璃', en: 'SMOKE', kind: 'glass', sw: '#6A7182', tint: '#555D6E', amt: .62, rough: .1, irid: .2, env: 2, op: 1.08 },
      { k: 'irid', zh: '虹彩玻璃', en: 'IRIDESCENT', kind: 'irid', sw: '#D9CCFF', tint: '#EEE8FF', amt: .3, rough: .04, irid: 1, iior: 1.9, env: 2.8 },
      { k: 'champagne', zh: '香檳玻璃', en: 'CHAMPAGNE', kind: 'glass', sw: '#E8D1A4', tint: '#E8C98E', amt: .62, rough: .05, irid: .3, env: 2.4 },
      { k: 'sapphire', zh: '藍寶石玻璃', en: 'SAPPHIRE', kind: 'glass', sw: '#3558B8', tint: '#2C4FAE', amt: .7, rough: .03, irid: .25, env: 2.6, op: 1.15 },
      { k: 'amber', zh: '琥珀玻璃', en: 'AMBER', kind: 'glass', sw: '#C9822F', tint: '#C77A2A', amt: .68, rough: .05, irid: .15, env: 2.2, op: 1.12 },
      { k: 'black', zh: '黑玻璃', en: 'BLACK GLASS', kind: 'glass', sw: '#181B22', tint: '#0E1016', amt: .85, rough: .02, metal: .15, irid: .35, env: 3, op: 1.5 }
    ],
    sculpture: [
      { k: 'factory', zh: '跟隨展館', en: 'ORIGINAL', kind: 'stone', sw: '#18181C' },
      { k: 'obsidian', zh: '亮面黑曜石', en: 'OBSIDIAN', kind: 'stone', sw: '#141418', tint: '#101012', amt: 1, rough: .14, metal: .15, clear: 1, env: 1.3 },
      { k: 'porcelain', zh: '霧面黑瓷', en: 'MATTE PORCELAIN', kind: 'matte', sw: '#1F1F24', tint: '#18181C', amt: 1, rough: .62, metal: 0, clear: .25, env: .9 },
      { k: 'graphite', zh: '石墨', en: 'GRAPHITE', kind: 'metal', sw: '#3A3C42', tint: '#2E3036', amt: 1, rough: .7, metal: .45, clear: 0, env: 1 },
      { k: 'marble', zh: '黑色大理石', en: 'NERO MARBLE', kind: 'marble', sw: '#18181C', tint: '#FFFFFF', amt: 1, tex: 'marble', rough: .2, metal: 0, clear: 1, env: 1.2 },
      { k: 'titanium', zh: '鈦金屬', en: 'TITANIUM', kind: 'metal', sw: '#6B6F78', tint: '#5E636D', amt: 1, rough: .32, metal: 1, clear: .2, env: 1.4 },
      { k: 'silver', zh: '磨砂銀', en: 'BRUSHED SILVER', kind: 'metal', sw: '#B8BCC4', tint: '#AEB2BA', amt: 1, rough: .42, metal: 1, clear: 0, env: 1.3 },
      { k: 'smokeglass', zh: '煙灰玻璃', en: 'SMOKED GLASS', kind: 'glass', sw: '#4A4E58', tint: '#3A3E48', amt: 1, rough: .06, metal: .1, clear: 1, irid: .2, env: 2, op: .5 },
      { k: 'wood', zh: '黑色木紋', en: 'EBONY', kind: 'wood', sw: '#2A211B', tint: '#FFFFFF', amt: 1, tex: 'wood', rough: .55, metal: 0, clear: .4, env: .9 },
      { k: 'ceramic', zh: '白色陶瓷', en: 'WHITE CERAMIC', kind: 'matte', sw: '#ECE8E1', tint: '#E9E5DE', amt: 1, rough: .32, metal: 0, clear: .8, env: 1.1 }
    ],
    galaxy: [
      { k: 'factory', zh: '原廠流體', en: 'ORIGINAL', kind: 'metal', sw: '#CBD5E5' },
      { k: 'silver', zh: '液態銀', en: 'LIQUID SILVER', kind: 'metal', sw: '#CBD5E5', tint: '#CBD5E5', amt: .8, rough: .08, metal: 1, env: 1.6 },
      { k: 'gold', zh: '液態金', en: 'LIQUID GOLD', kind: 'metal', sw: '#E3C07A', tint: '#E3C07A', amt: .8, rough: .12, metal: 1, env: 1.6 },
      { k: 'rosegold', zh: '玫瑰金', en: 'ROSE GOLD', kind: 'metal', sw: '#E2A994', tint: '#E2A994', amt: .8, rough: .15, metal: 1, env: 1.5 },
      { k: 'platinum', zh: '液態鉑金', en: 'PLATINUM', kind: 'metal', sw: '#E5E4E2', tint: '#E5E4E2', amt: .85, rough: .05, metal: 1, env: 1.8 },
      { k: 'iridmetal', zh: '虹彩金屬', en: 'IRIDESCENT', kind: 'irid', sw: '#C9C2E8', tint: '#C9C2E8', amt: .7, rough: .1, metal: 1, irid: 1, env: 1.8 },
      { k: 'blackmetal', zh: '黑色液態金屬', en: 'BLACK METAL', kind: 'metal', sw: '#1A1C22', tint: '#1A1C22', amt: .85, rough: .1, metal: 1, env: 2 },
      { k: 'clear', zh: '透明銀河', en: 'CLEAR GALAXY', kind: 'glass', sw: '#84A5DF', tint: '#84A5DF', amt: .6, rough: .02, metal: 0, irid: .5, env: 2.4, op: .6 },
      { k: 'stardust', zh: '星塵流體', en: 'STARDUST', kind: 'irid', sw: '#365F9E', tint: '#365F9E', amt: .7, rough: .3, metal: .6, irid: .6, env: 1.6 },
      { k: 'pearl', zh: '珍珠流體', en: 'PEARL', kind: 'matte', sw: '#F4E8DC', tint: '#F4E8DC', amt: .8, rough: .25, metal: 0, irid: .6, env: 1.4 },
      { k: 'bluemirror', zh: '藍色鏡面金屬', en: 'BLUE MIRROR', kind: 'metal', sw: '#5B7FC0', tint: '#5B7FC0', amt: .8, rough: .04, metal: 1, env: 2 }
    ],
    conservatory: [
      { k: 'factory', zh: '原廠鑲邊', en: 'ORIGINAL', kind: 'metal', sw: '#B08D57' },
      { k: 'brass', zh: '古董黃銅', en: 'ANTIQUE BRASS', kind: 'metal', sw: '#B08D57', tint: '#B08D57', amt: 1, rough: .35, metal: 1, env: 1.3 },
      { k: 'rosegold', zh: '玫瑰金', en: 'ROSE GOLD', kind: 'metal', sw: '#D9A08B', tint: '#D9A08B', amt: 1, rough: .25, metal: 1, env: 1.4 },
      { k: 'silver', zh: '純銀', en: 'STERLING', kind: 'metal', sw: '#D5D8DE', tint: '#D5D8DE', amt: 1, rough: .2, metal: 1, env: 1.5 },
      { k: 'iron', zh: '黑鐵', en: 'WROUGHT IRON', kind: 'metal', sw: '#24262B', tint: '#24262B', amt: 1, rough: .55, metal: .8, env: 1 },
      { k: 'platinum', zh: '白金', en: 'PLATINUM', kind: 'metal', sw: '#E9E6DD', tint: '#E9E6DD', amt: 1, rough: .15, metal: 1, env: 1.6 }
    ],
    _: [
      { k: 'factory', zh: '原廠', en: 'ORIGINAL', kind: 'glass', sw: '#95B9E7' },
      { k: 'gloss', zh: '高光澤', en: 'GLOSS', kind: 'glass', sw: '#DCE6F2', rough: .04, clear: 1, env: 2.4 },
      { k: 'matte', zh: '霧面', en: 'MATTE', kind: 'matte', sw: '#9AA3B0', rough: .7, clear: .1, env: .9 },
      { k: 'metal', zh: '金屬感', en: 'METALLIC', kind: 'metal', sw: '#B8BCC4', rough: .25, metal: .9, env: 1.6 },
      { k: 'irid', zh: '虹彩', en: 'IRIDESCENT', kind: 'irid', sw: '#D9CCFF', irid: 1, iior: 1.8, env: 2.2 }
    ]
  };
  const TUNE = {
    op: { zh: '透明度', en: 'TRANSPARENCY', min: 0, max: 1, step: .01 },
    rough: { zh: '粗糙度', en: 'ROUGHNESS', min: 0, max: 1, step: .01 },
    metal: { zh: '金屬度', en: 'METALNESS', min: 0, max: 1, step: .01 },
    clear: { zh: '光澤', en: 'CLEARCOAT', min: 0, max: 1, step: .01 },
    irid: { zh: '虹彩', en: 'IRIDESCENCE', min: 0, max: 1, step: .01 },
    env: { zh: '反射', en: 'REFLECTION', min: 0, max: 4, step: .05 },
    ior: { zh: '折射率', en: 'IOR', min: 1, max: 2.33, step: .01 },
    disp: { zh: '色散程度', en: 'DISPERSION', min: 0, max: 1, step: .01 },
    thick: { zh: '晶體粗細', en: 'THICKNESS', min: .6, max: 1.8, step: .01 },
    edge: { zh: '邊線光', en: 'EDGE LINES', min: 0, max: 1, step: .01 }
  };
  const TUNE_BY = { midnight: ['op', 'rough', 'irid', 'clear', 'env', 'ior', 'disp', 'thick', 'edge'], sculpture: ['rough', 'metal', 'clear', 'env', 'edge'], galaxy: ['rough', 'metal', 'irid', 'env', 'ior'], conservatory: ['rough', 'metal', 'clear', 'env'], _: ['rough', 'metal', 'clear', 'irid', 'env'] };
  const matList = (h) => MATS[h] || MATS._;
  const tuneList = (h) => TUNE_BY[h] || TUNE_BY._;
  const tuneTxt = (k, v) => (k === 'env' || k === 'ior') ? v.toFixed(2) : k === 'thick' ? '×' + v.toFixed(2) : pct(v / TUNE[k].max);
  // 表面紋理（次級材質）：map＝顏色貼圖、bump＝表面起伏（黑色材質上也看得出來）
  const TEXS = [
    { k: 'none', zh: '無紋理', en: 'PLAIN' },
    { k: 'marble', zh: '大理石紋', en: 'MARBLE', ch: 'map' },
    { k: 'wood', zh: '木紋', en: 'WOOD GRAIN', ch: 'map' },
    { k: 'brushed', zh: '拉絲', en: 'BRUSHED', ch: 'bump' },
    { k: 'grain', zh: '石材顆粒', en: 'STONE GRAIN', ch: 'bump' },
    { k: 'ripple', zh: '水波紋', en: 'RIPPLE', ch: 'bump' }
  ];
  const TEX_BY = { sculpture: true, galaxy: true };

  // 光影：最多三盞燈（主光／輪廓光／補光），方位 az（0＝正前方、90＝右）、高度 el（0＝水平、90＝正上方）、色溫 K、強度倍率 i
  const LP = (az, el, k, i, gel, soft) => ({ on: true, az, el, k, i, gel: gel || 'none', soft: soft == null ? .5 : soft, beam: .47 });
  const OFF = (az, el) => ({ on: false, az, el, k: 6500, i: 1, gel: 'none', soft: .5, beam: .47 });
  const LIGHTS = [
    { k: 'factory', zh: '展館原廠', en: 'ORIGINAL' },
    { k: 'midnight', zh: '午夜冷光', en: 'MIDNIGHT COOL', lamps: [LP(35, 55, 9000, 1.05), LP(205, 14, 12000, 1.4, 'ice'), OFF(270, 20)], amb: .75, exp: 1 },
    { k: 'champagne', zh: '香檳金光', en: 'CHAMPAGNE', lamps: [LP(330, 48, 3200, 1.15), LP(160, 24, 4300, 1, 'amber'), LP(90, 10, 2700, .6)], amb: .9, exp: 1.05 },
    { k: 'dawn', zh: '晨曦柔光', en: 'DAWN', lamps: [LP(70, 18, 4200, .95, 'rose', .9), LP(235, 30, 6800, .8), LP(0, 62, 7200, .5)], amb: 1.45, exp: 1.12 },
    { k: 'rain', zh: '雨夜藍光', en: 'RAINY NIGHT', lamps: [LP(150, 40, 11000, .9, 'ice'), LP(215, 10, 12000, 1.6, 'cyan'), LP(20, 6, 9000, .45)], amb: .6, exp: .95 },
    { k: 'candle', zh: '古典燭光', en: 'CANDLELIGHT', lamps: [LP(40, 12, 1900, 1.25, null, .8), LP(210, 22, 2300, .7), OFF(300, 20)], amb: .45, exp: .98 },
    { k: 'white', zh: '純白展覽光', en: 'GALLERY WHITE', lamps: [LP(0, 76, 5600, 1.25, null, .7), LP(180, 34, 6000, .8), LP(270, 28, 5600, .55)], amb: 1.5, exp: 1.1 },
    { k: 'side', zh: '極簡側光', en: 'RAKING SIDE', lamps: [LP(90, 10, 5200, 1.55, null, .25), LP(265, 6, 6500, .3), OFF(0, 40)], amb: .35, exp: 1 },
    { k: 'prism', zh: '虹彩散射光', en: 'PRISM SCATTER', lamps: [LP(300, 40, 6500, 1, 'rose'), LP(60, 30, 6500, 1.1, 'cyan'), LP(180, 55, 6500, 1, 'violet')], amb: .9, exp: 1.05 }
  ];
  const LBY = {}; LIGHTS.forEach((x) => { LBY[x.k] = x; });
  const LAMP_NAMES = [['主光', 'KEY'], ['輪廓光', 'RIM'], ['補光', 'FILL']];

  // 背景展廳：.ig-bg 的底色（CSS）＋疊在上面的細節圖層（SVG）＋場景環境光（env）
  const BGS = [
    { k: 'factory', zh: '展館原廠', en: 'ORIGINAL' },
    { k: 'arches', zh: '古典拱門美術館', en: 'CLASSICAL ARCADE', env: ['#E8D1A4', '#100C08', '#F4DDBA'], c: ['#2E271E', '#0B0907'] },
    { k: 'void', zh: '黑色無限空間', en: 'INFINITE BLACK', env: ['#45474F', '#000000', '#9A9AA2'], c: ['#141519', '#000000'] },
    { k: 'whitebox', zh: '現代白盒展館', en: 'WHITE CUBE', env: ['#FFFFFF', '#CFCAC2', '#FFF3E2'], c: ['#F3F1EC', '#D9D4CB'], light: true },
    { k: 'pool', zh: '鏡面水池', en: 'MIRROR POOL', env: ['#84A5DF', '#060B16', '#CBD5E5'], c: ['#12223F', '#050A14'] },
    { k: 'starry', zh: '深藍星空', en: 'DEEP STARFIELD', env: ['#42699D', '#05080F', '#E2EFFF'], c: ['#13244A', '#04070F'] },
    { k: 'greenhouse', zh: '植物溫室', en: 'CONSERVATORY', env: ['#CFE3C8', '#142019', '#F4DDBA'], c: ['#22352E', '#0C130F'] },
    { k: 'stone', zh: '石材展廳', en: 'STONE HALL', env: ['#C9C0B2', '#1E1C19', '#E4D4B9'], c: ['#38342F', '#161513'] },
    { k: 'glass', zh: '透明玻璃房', en: 'GLASS PAVILION', env: ['#F2F8FF', '#2A3846', '#FFFFFF'], c: ['#33465A', '#121A22'] },
    { k: 'fog', zh: '霧氣空間', en: 'MIST ROOM', env: ['#B4BBC6', '#2A2F38', '#D0C9BD'], c: ['#5A616E', '#1B1F26'], fog: '#3A404B' },
    { k: 'studio', zh: '純色攝影棚', en: 'COLOUR STUDIO', env: null, c: null }
  ];
  const BBY = {}; BGS.forEach((x) => { BBY[x.k] = x; });
  const STUDIO = [['#17181C', '墨黑'], ['#3A3C43', '石墨'], ['#4E6380', '霧藍'], ['#6F8676', '鼠尾草'], ['#8E6F7A', '乾燥玫瑰'], ['#A88E6E', '駝色'], ['#DDD6C9', '象牙'], ['#EEEDEA', '純白']];

  const PEDS = [
    { k: 'factory', zh: '展館原廠', en: 'ORIGINAL' },
    { k: 'glass', zh: '圓形玻璃基座', en: 'GLASS DISC' },
    { k: 'obsidian', zh: '黑曜石底座', en: 'OBSIDIAN' },
    { k: 'pool', zh: '鏡面水池', en: 'MIRROR POOL' },
    { k: 'column', zh: '白色石柱', en: 'COLUMN' },
    { k: 'halo', zh: '懸浮光環', en: 'HALO' },
    { k: 'metal', zh: '金屬圓台', en: 'METAL DAIS' },
    { k: 'cube', zh: '透明方台', en: 'CLEAR PLINTH' },
    { k: 'optical', zh: '光學平台', en: 'OPTICAL' },
    { k: 'none', zh: '無基座', en: 'NONE' }
  ];
  const PTCS = [
    { k: 'factory', zh: '展館原廠', en: 'ORIGINAL' },
    { k: 'stardust', zh: '星塵', en: 'STARDUST' },
    { k: 'orbs', zh: '光球', en: 'BOKEH' },
    { k: 'shards', zh: '透明碎晶', en: 'SHARDS' },
    { k: 'droplets', zh: '銀色液滴', en: 'DROPLETS' },
    { k: 'pearls', zh: '珍珠', en: 'PEARLS' },
    { k: 'rain', zh: '細雨', en: 'RAIN' },
    { k: 'glimmer', zh: '微光碎片', en: 'GLIMMER' },
    { k: 'petals', zh: '花瓣', en: 'PETALS' },
    { k: 'goldleaf', zh: '金箔', en: 'GOLD LEAF' },
    { k: 'mist', zh: '霧氣', en: 'MIST' },
    { k: 'none', zh: '無粒子', en: 'NONE' }
  ];
  const LAYOUTS = [['bottom', '底部數值', 'BOTTOM'], ['left', '左側數值', 'LEFT'], ['right', '右側數值', 'RIGHT'], ['orbit', '環繞式', 'ORBIT'], ['full', '全屏藝術品', 'FULL ART']];
  const INKS = [['default', '預設', ''], ['ivory', '象牙', '#EDE6D8'], ['gold', '香檳金', '#E8D1A4'], ['ice', '冰藍', '#DCEBFF'], ['mist', '霧灰', '#B9C0CC'], ['rose', '乾燥玫瑰', '#E6C3CF']];
  // 節奏：呼吸的幅度相近，快慢跟著旋轉速度（舒緩＝慢而深，動態＝快而明顯）
  const PACES = { still: { zh: '靜態', rot: 0, breath: 0, float: 0, ptc: .15, auto: false }, calm: { zh: '舒緩', rot: .5, breath: .16, float: .3, ptc: .6, auto: true }, standard: { zh: '標準', rot: 1, breath: .12, float: 0, ptc: 1, auto: true }, lively: { zh: '動態', rot: 2.1, breath: .3, float: .45, ptc: 2, auto: true } };

  // 策展方案（內建，可以直接套用；不改排版）
  const CURATED = [
    { id: 'silent', zh: '無聲的午夜', en: 'SILENT MIDNIGHT', d: { mat: { midnight: 'clear', sculpture: 'obsidian' }, light: 'midnight', bg: 'starry', ped: 'optical', ptc: 'stardust', pace: 'calm' } },
    { id: 'whitecube', zh: '白盒研究', en: 'WHITE CUBE STUDY', d: { mat: { midnight: 'smoke', sculpture: 'obsidian' }, light: 'white', bg: 'whitebox', ped: 'column', ptc: 'none', pace: 'standard' } },
    { id: 'rain', zh: '雨夜', en: 'RAIN AT NIGHT', d: { mat: { midnight: 'sapphire', sculpture: 'smokeglass' }, light: 'rain', bg: 'pool', ped: 'pool', ptc: 'rain', pace: 'calm' } },
    { id: 'soiree', zh: '香檳晚宴', en: 'CHAMPAGNE SOIRÉE', d: { mat: { midnight: 'champagne', sculpture: 'titanium' }, light: 'champagne', bg: 'arches', ped: 'metal', ptc: 'goldleaf', pace: 'calm' } },
    { id: 'afternoon', zh: '玻璃花房的午後', en: 'GREENHOUSE AFTERNOON', d: { mat: { midnight: 'irid', sculpture: 'ceramic' }, light: 'dawn', bg: 'greenhouse', ped: 'glass', ptc: 'petals', pace: 'calm' } },
    { id: 'blackform', zh: '黑色形體研究', en: 'STUDY IN BLACK', d: { mat: { midnight: 'black', sculpture: 'marble' }, light: 'side', bg: 'stone', ped: 'obsidian', ptc: 'mist', pace: 'still' } },
    { id: 'prism', zh: '霧中虹彩', en: 'PRISM IN MIST', d: { mat: { midnight: 'irid', sculpture: 'smokeglass' }, light: 'prism', bg: 'fog', ped: 'halo', ptc: 'glimmer', pace: 'lively' } },
    { id: 'winter', zh: '銀河中的冬日', en: 'WINTER IN THE GALAXY', d: { mat: { midnight: 'frost', sculpture: 'silver' }, light: 'midnight', bg: 'glass', ped: 'cube', ptc: 'pearls', pace: 'calm' } }
  ];

  // ================= 設定（目前的樣子） =================
  function DEF() {
    return {
      v: 1, mat: {}, tune: {}, tex: {},
      light: { preset: 'factory', lamps: null, amb: 1, exp: 1, link: true },
      bg: 'factory', studio: '#3A3C43', ped: 'factory', ptc: 'factory', amt: 'm',
      lay: { mode: 'bottom', size: 'm', tfont: 'serif', nfont: 'mono', sfont: 'mono', track: 'normal', lead: 'normal', dens: 'standard', ink: 'default', title: 'full', cap: 'full', guide: 'solid' },
      anim: { pace: 'standard', auto: true, rot: 1, breath: .12, float: 0, ptc: 1, morph: 0, bounce: 1 }
    };
  }
  // 只留白名單裡的欄位與合法值：讀檔、匯入、套用都會經過這裡
  function clean(d) {
    const o = DEF();
    if (!d || typeof d !== 'object') return o;
    const halls = Object.keys(MATS);
    if (d.mat && typeof d.mat === 'object') halls.forEach((h) => { const v = d.mat[h]; if (typeof v === 'string' && matList(h).some((m) => m.k === v)) o.mat[h] = v; });
    if (d.tune && typeof d.tune === 'object') halls.forEach((h) => {
      const t = d.tune[h]; if (!t || typeof t !== 'object') return;
      const r = {}; tuneList(h).forEach((k) => { if (typeof t[k] === 'number' && isFinite(t[k])) r[k] = clamp(t[k], TUNE[k].min, TUNE[k].max); });
      if (Object.keys(r).length) o.tune[h] = r;
    });
    if (d.tex && typeof d.tex === 'object') halls.forEach((h) => { const v = d.tex[h]; if (TEX_BY[h] && TEXS.some((t) => t.k === v)) o.tex[h] = v; });
    const L = d.light;
    if (L && typeof L === 'object') {
      o.light.preset = (L.preset === 'custom' || LBY[L.preset]) ? L.preset : 'factory';
      if (Array.isArray(L.lamps)) o.light.lamps = [0, 1, 2].map((i) => cleanLamp(L.lamps[i], i));
      if (o.light.preset !== 'factory' && !o.light.lamps) o.light.preset = 'factory';
      o.light.amb = num(L.amb, 0, 3, 1); o.light.exp = num(L.exp, .5, 1.8, 1); o.light.link = L.link !== false;
    }
    o.bg = BBY[d.bg] ? d.bg : 'factory';
    if (typeof d.studio === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.studio)) o.studio = d.studio.toUpperCase();
    o.ped = PEDS.some((p) => p.k === d.ped) ? d.ped : 'factory';
    o.ptc = PTCS.some((p) => p.k === d.ptc) ? d.ptc : 'factory';
    o.amt = oneOf(d.amt, ['s', 'm', 'l'], 'm');
    const y = d.lay || {};
    o.lay = {
      mode: oneOf(y.mode, LAYOUTS.map((x) => x[0]), 'bottom'), size: oneOf(y.size, ['s', 'm', 'l'], 'm'),
      tfont: oneOf(y.tfont, ['serif', 'sans', 'latin'], 'serif'), nfont: oneOf(y.nfont, ['mono', 'latin', 'sans'], 'mono'), sfont: oneOf(y.sfont, ['mono', 'latin', 'sans'], 'mono'),
      track: oneOf(y.track, ['tight', 'normal', 'wide'], 'normal'), lead: oneOf(y.lead, ['tight', 'normal', 'loose'], 'normal'), dens: oneOf(y.dens, ['compact', 'standard', 'airy'], 'standard'),
      ink: oneOf(y.ink, INKS.map((x) => x[0]), 'default'),
      title: oneOf(y.title, ['full', 'zh', 'en'], 'full'), cap: oneOf(y.cap, ['full', 'compact', 'hide'], 'full'), guide: oneOf(y.guide, ['solid', 'dash', 'none'], 'solid')
    };
    const a = d.anim || {};
    o.anim = { pace: oneOf(a.pace, Object.keys(PACES).concat('custom'), 'standard'), auto: a.auto !== false, rot: num(a.rot, 0, 3, 1), breath: num(a.breath, 0, 1, .12), float: num(a.float, 0, 1, 0), ptc: num(a.ptc, 0, 3, 1), morph: num(a.morph, 0, 1, 0), bounce: num(a.bounce, 0, 2, 1) };
    return o;
  }
  function cleanLamp(l, i) {
    const f = i === 2 ? OFF(270, 20) : LP(i ? 220 : 35, i ? 12 : 50, 6500, 1);
    if (!l || typeof l !== 'object') return f;
    return { on: l.on !== false, az: ((num(l.az, -720, 720, f.az) % 360) + 360) % 360, el: num(l.el, 0, 90, f.el), k: num(l.k, 1800, 12000, 6500), i: num(l.i, 0, 2.5, 1), gel: GELS.hasOwnProperty(l.gel) ? l.gel : 'none', soft: num(l.soft, 0, 1, .5), beam: num(l.beam, 0, 1, .47) };
  }
  const store = {
    get(k, d) { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  let cur = clean(store.get(KEY, null));
  let ui = Object.assign({ tab: 'scheme', lamp: 0, active: null, dirty: false, tall: false }, store.get(KEY + '.ui', {}) || {});
  let saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { store.set(KEY, cur); store.set(KEY + '.ui', { tab: ui.tab, lamp: ui.lamp, active: ui.active, dirty: ui.dirty, tall: !!ui.tall }); }, 180); }
  // 套用方案後又微調：標成「已調整」，自己的方案會出現「更新此方案」
  function touched() {
    if (ui.active && !ui.dirty) {
      ui.dirty = true;
      const sh = panelEl();
      if (sh && sh.getAttribute('data-panel') !== 'lab' && ui.tab === 'scheme') renderBody(false);
      else { const n = document.getElementById('atlcurnote'); if (n) n.textContent = curLabel(); }
    }
    save();
  }
  function schemes() { const l = store.get(KEY + '.schemes', []); return Array.isArray(l) ? l.filter((x) => x && x.id && x.data) : []; }
  function setSchemes(l) { if (store.set(KEY + '.schemes', l.slice(0, 24))) return true; l.forEach((x, i) => { if (i > 4) x.thumb = null; }); return store.set(KEY + '.schemes', l.slice(0, 24)); }

  // ================= 3D：包住 IG3D =================
  let T = null, A = null, dragging = false;
  const hallNow = () => (A ? A.hall : (IGX.S && IGX.S.hall) || 'midnight');
  const C = (h) => new T.Color(h);

  function hook() {
    const G = window.IG3D;
    if (!G || G.__atl) return;
    G.__atl = true; T = G.T;
    const om = G.mount, ou = G.update, os = G.set, oun = G.unmount;
    G.unmount = function () {
      if (A) { try { restoreAll(); } catch (e) { /* 略過 */ } }
      A=null;
      dragging=false;
      clearTimeout(envT);
      try { return oun.apply(G,arguments); }
      finally {
        for (const target of envCache.values()) target.dispose();
        envCache.clear();
      }
    };
    G.mount = function () {
      if (A) { try { restoreAll(); } catch (e) { /* 舊場景要被拆掉了 */ } }
      A = null;
      dragging=false;
      clearTimeout(envT);
      const ok = om.apply(G, arguments);
      if (ok) {
        try { attach(); } catch (e) { console.warn('[atelier] attach', e); }
        if (!cur.anim.auto && IGX.S && IGX.S.tools) { IGX.S.tools.auto = false; setTimeout(() => { if (window.IG3D) os.call(G, 'auto', false); IGX.paint(); }, 0); }
      }
      return ok;
    };
    G.update = function (s) {
      if (!A) return ou.call(G, s);
      restoreAll(); const r = ou.call(G, s); snapAll(); applyMats(); applyLights(); placePed(); return r;
    };
    G.set = function (k, v) {
      if (k === 'auto' && !!v !== cur.anim.auto) {
        // 工具列的「旋轉」和動畫分頁的「自動旋轉」雙向同步
        cur.anim.auto = !!v; cur.anim.pace = 'custom'; touched();
        const sh = panelEl(); if (sh && sh.getAttribute('data-panel') !== 'lab' && ui.tab === 'anim') setTimeout(refreshPanel, 0);
      }
      if (!A || k === 'auto' || k === 'xray' || k === 'light' || k === 'freeze') return os.call(G, k, v);
      if (k === 'material') {
        const h = A.hall;
        if (cur.mat[h] && cur.mat[h] !== 'factory') { cur.mat[h] = 'factory'; delete cur.tune[h]; touched(); setTimeout(refreshPanel, 0); }
      }
      restoreAll(); const r = os.call(G, k, v); snapAll(); applyMats(); applyLights(); return r;
    };
    // 匯出與收藏：換了背景展廳時，把展廳（漸層＋細節圖層）和 3D 作品合成同一張圖
    const oc = G.capture;
    G.capture = function (w, h) {
      if (!A) return oc.call(G, w, h);
      if (cur.bg === 'factory') return withCaptureCam(() => oc.call(G, w, h));
      try { return composeSync(w, h); } catch (e) { console.warn('[atelier] capture', e); return oc.call(G, w, h); }
    };
    if (G.ctx()) attach();
  }

  function attach() {
    const c = window.IG3D.ctx(); if (!c) return;
    const itemSet = new Set(); c.items.forEach((it) => it.obj && it.obj.traverse((o) => itemSet.add(o)));
    A = {
      c, hall: c.hall, baseY: c.world.position.y, baseFov: c.cam.fov, fov: c.cam.fov,
      mb: new Map(), lb: new Map(), exp: c.r.toneMappingExposure, posManaged: false, opMul: 1,
      extra: new T.DirectionalLight(0xffffff, 0), baseMesh: null, ped: null, ptc: null, pedTop: -2, comp: 1, lift: 0,
      time: 0, pt: 0, last: performance.now(), q: new T.Quaternion(), v: new T.Vector3(), err: 0, dustSave: null,
      mode: c.state.mode, vx: 0, vy: 0, tvx: 0, tvy: 0, vw: 0, vh: 0, tint: null, tintK: 0, glassy: c.hall === 'midnight',
      em: [], save: [], pos: [], capturing: false, orbitT: 0, thick: 1, edge: null, lvx: 0, lvy: 0
    };
    A.extra.position.set(-6, 3, 4); c.scene.add(A.extra);
    A.core = c.world.children.find((o) => o.isMesh && !itemSet.has(o) && o.geometry && o.geometry.type === 'IcosahedronGeometry') || null;
    A.baseMesh = c.world.children.find((o) => o.isMesh && !itemSet.has(o) && o.geometry && o.geometry.type === 'CylinderGeometry') || null;
    /* 只接手「一般材質」的地板；液態銀河的鏡面水池、玻璃花房的投影地面是 shader 材質（沒有 color），交給展館自己處理 */
    A.floor = c.scene.children.find((o) => o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry' && o.material && o.material.color && o.material.color.isColor) || null;
    if (A.floor) A.floorBase = { color: A.floor.material.color.clone(), op: A.floor.material.opacity };
    const dom = c.r.domElement;
    if (!dom.__atl) {
      dom.__atl = true;
      dom.addEventListener('pointerdown', () => { if (A && !A.c.paused) dragging = true; });
      const up = () => { dragging = false; };
      dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up); dom.addEventListener('pointerleave', up);
      dom.addEventListener('lostpointercapture',up);
    }
    snapAll();
    const pb = Object.prototype.hasOwnProperty.call(c.scene, 'onBeforeRender') ? c.scene.onBeforeRender : null;
    const pa = Object.prototype.hasOwnProperty.call(c.scene, 'onAfterRender') ? c.scene.onAfterRender : null;
    c.scene.onBeforeRender = function () { tick(); if (pb) pb.apply(this, arguments); };
    c.scene.onAfterRender = function () { if (pa) pa.apply(this, arguments); after(); };
    applyMats(); applyLights(); applyEnv(); buildPed(); buildPtc(); compose(); modeChanged();
  }

  // ---------- 材質 ----------
  function targetMats(c) {
    const out = new Set();
    if (c.hall === 'conservatory') {
      const itemSet = new Set(); c.items.forEach((it) => it.obj && it.obj.traverse((o) => itemSet.add(o)));
      c.world.traverse((o) => { if (o.isMesh && !itemSet.has(o)) [].concat(o.material).forEach((m) => { if (m && m.metalness >= .5) out.add(m); }); });
    } else {
      c.items.forEach((it) => {
        if (it.mats && it.mats.length) it.mats.forEach((m) => m && m.isMeshStandardMaterial && out.add(m));
        else if (it.obj) it.obj.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach((m) => m && m.isMeshStandardMaterial && out.add(m)); });
      });
    }
    return [...out];
  }
  function snapMats() {
    A.mb.clear();
    targetMats(A.c).forEach((m) => A.mb.set(m, { color: m.color.clone(), rough: m.roughness, metal: m.metalness, clear: m.clearcoat || 0, irid: m.iridescence || 0, iior: m.iridescenceIOR || 1.3, ior: m.ior || 1.5, disp: m.dispersion || 0, env: m.envMapIntensity == null ? 1 : m.envMapIntensity, map: m.map || null, bump: m.bumpMap || null, bs: m.bumpScale == null ? 1 : m.bumpScale, dw: m.depthWrite }));
  }
  function restoreMats() {
    A.mb.forEach((b, m) => {
      m.color.copy(b.color); m.roughness = b.rough; m.metalness = b.metal;
      if (m.isMeshPhysicalMaterial) { m.clearcoat = b.clear; m.iridescence = b.irid; m.iridescenceIOR = b.iior; m.ior = b.ior; if (typeof m.dispersion === 'number') m.dispersion = b.disp; }
      m.envMapIntensity = b.env; m.depthWrite = b.dw; m.bumpScale = b.bs;
      if (m.map !== b.map || m.bumpMap !== b.bump) { m.map = b.map; m.bumpMap = b.bump; m.needsUpdate = true; }
    });
    if (A.thick !== 1) { setThick(1); }
    A.opMul = 1;
  }
  // 晶體粗細：只改橫向比例（長度仍由數值決定）
  function setThick(k) {
    A.thick = k;
    if (A.hall !== 'midnight') return;
    A.c.items.forEach((it) => { [it.mesh, it.edges].concat(it.sec || []).forEach((o) => { if (o) o.scale.set(k, 1, k); }); });
  }
  const texOf = (h, P) => (cur.tex[h] != null ? cur.tex[h] : (P.tex || 'none'));
  function matPreset(h) { const l = matList(h); return l.find((m) => m.k === (cur.mat[h] || 'factory')) || l[0]; }
  function applyMats() {
    if (!A) return;
    restoreMats();
    const h = A.hall, P = matPreset(h), tu = cur.tune[h] || {}, tk = TEX_BY[h] ? texOf(h, P) : 'none';
    A.edge = tu.edge != null ? tu.edge : null;
    if (P.k === 'factory' && !Object.keys(tu).length && tk === 'none') return;
    const pick = (k, b) => tu[k] != null ? tu[k] : (P[k] != null ? P[k] : b);
    const tint = P.tint ? C(P.tint) : null;
    const TX0 = TEXS.find((t) => t.k === tk);
    A.mb.forEach((b, m) => {
      if (tint) m.color.copy(b.color).lerp(tint, P.amt == null ? .6 : P.amt);
      m.roughness = pick('rough', b.rough); m.metalness = pick('metal', b.metal);
      if (m.isMeshPhysicalMaterial) { m.clearcoat = pick('clear', b.clear); m.iridescence = pick('irid', b.irid); if (P.iior) m.iridescenceIOR = P.iior; m.ior = pick('ior', b.ior); if (typeof m.dispersion === 'number') m.dispersion = pick('disp', b.disp); }
      m.envMapIntensity = pick('env', b.env);
      if (TX0 && TX0.ch) {
        const tx = texture(tk);
        if (TX0.ch === 'map') { if (m.map !== tx || m.bumpMap !== b.bump) { m.map = tx; m.bumpMap = b.bump; m.needsUpdate = true; } if (!P.tex) m.color.lerp(C('#FFFFFF'), .6); }
        else { if (m.bumpMap !== tx || m.map !== b.map) { m.bumpMap = tx; m.map = b.map; m.needsUpdate = true; } m.bumpScale = tk === 'ripple' ? 2.2 : 4.5; }
      }
    });
    if (tu.thick != null && tu.thick !== 1) setThick(tu.thick);
    const opT = tu.op != null ? tu.op : null;
    A.opMul = opT != null ? 1.6 - opT * 1.25 : (P.op || 1);
    if (A.opMul < .95) A.mb.forEach((b, m) => { m.depthWrite = false; });
  }
  function baseVal(k) {
    if (k === 'thick') return 1;
    if (k === 'edge') return hallNow() === 'sculpture' ? .5 : 0;
    if (A && A.mb.size) { const b = A.mb.values().next().value; return k === 'op' ? .48 : b[k]; }
    return { op: .48, rough: .1, metal: 0, clear: 1, irid: .5, env: 1.5, ior: 1.5 }[k];
  }
  function effTune(k) {
    const h = hallNow(), P = matPreset(h), tu = cur.tune[h] || {};
    if (tu[k] != null) return tu[k];
    if (k === 'op') return P.op ? (1.6 - P.op) / 1.25 : .48;
    return P[k] != null ? P[k] : baseVal(k);
  }

  // ---------- 光影 ----------
  function snapLights() {
    const L = A.c.lights; A.lb.clear();
    [L.key, L.rim, L.amb, L.spot, A.extra].forEach((l) => { if (l) A.lb.set(l, { color: l.color.clone(), i: l.intensity, pos: l.position.clone(), pen: l.penumbra, ang: l.angle }); });
    A.exp = A.c.r.toneMappingExposure;
  }
  function restoreLights() {
    A.lb.forEach((b, l) => {
      l.color.copy(b.color); l.intensity = b.i;
      if (A.posManaged) l.position.copy(b.pos);
      if (l.isSpotLight) { l.penumbra = b.pen; l.angle = b.ang; }
    });
    A.c.r.toneMappingExposure = A.exp; A.posManaged = false;
  }
  function snapAll() { snapMats(); snapLights(); }
  function restoreAll() { restoreMats(); restoreLights(); }
  const slots = () => { const L = A.c.lights; return [L.spot || L.key, L.rim, A.extra]; };
  const spotTarget = (l) => (l.isSpotLight && l.target ? l.target.position : null);
  function dirOf(az, el) { const a = az * D2R, e = el * D2R; return new T.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); }
  function lampColor(lp) { const k = kelvinRGB(lp.k); const col = new T.Color().setRGB(k[0] / 255, k[1] / 255, k[2] / 255, T.SRGBColorSpace); if (lp.gel && GELS[lp.gel]) col.lerp(C(GELS[lp.gel]), .65); return col; }
  function normCol(c) { const m = Math.max(c.r, c.g, c.b, 1e-3); return c.clone().multiplyScalar(1 / m); }
  // 讓燈色在反光裡更飽和一點（白光不受影響），晶體的切面才保有明暗層次
  function satur(c, k) { const l = (c.r + c.g + c.b) / 3; c.r = Math.max(0, l + (c.r - l) * k); c.g = Math.max(0, l + (c.g - l) * k); c.b = Math.max(0, l + (c.b - l) * k); return c; }
  // 燈色（含「保留愉悅度色溫」）：場景燈、環境貼圖、晶體自發光都用同一個顏色
  function litColor(lp) {
    const col = lampColor(lp);
    if (cur.light.link && A && A.lb.has(A.c.lights.key)) col.multiply(normCol(A.lb.get(A.c.lights.key).color));
    return col;
  }
  const lampsLit = () => cur.light.preset !== 'factory' && Array.isArray(cur.light.lamps) && cur.light.lamps.some((l) => l.on && l.i > .01);
  function applyLights() {
    paintSpill();
    if (!A) return;
    restoreLights();
    const S = cur.light, c = A.c, L = c.lights;
    A.tint = null; A.tintK = 0;
    if (S.preset !== 'factory' && S.lamps) {
      A.posManaged = true;
      // 玻璃晶體的顏色主要來自環境反光與自發光：方向光在玻璃館要加倍，燈才真的「打」得到作品上
      const sl = slots(), gain = A.glassy ? 1.6 : 1;
      const tint = new T.Color(0, 0, 0); let wsum = 0;
      S.lamps.forEach((lp, i) => {
        const li = sl[i]; if (!li) return;
        const b = A.lb.get(li);
        const baseI = i === 2 ? (L.spot ? 1.1 : 1.5) : b.i;
        li.intensity = lp.on ? baseI * lp.i * (li.isSpotLight ? 1 : gain) : 0;
        const col = litColor(lp);
        li.color.copy(col);
        const tg = spotTarget(li), r = i === 2 ? 8 : Math.max(4, tg ? b.pos.distanceTo(tg) : b.pos.length());
        const d = dirOf(lp.az, lp.el);
        if (tg) li.position.copy(tg).addScaledVector(d, r); else li.position.copy(d).multiplyScalar(r);
        if (li.isSpotLight) { li.penumbra = .1 + lp.soft * .9; li.angle = .22 + lp.beam * .6; }
        if (lp.on) { const w = lp.i * [1.5, 1, .7][i]; tint.r += col.r * w; tint.g += col.g * w; tint.b += col.b * w; wsum += w; }
      });
      if (wsum > 0) { A.tint = normCol(tint.multiplyScalar(1 / wsum)); A.tintK = clamp(wsum / 2.2, .3, 1.3); const mx = Math.max(A.tint.r, A.tint.g, A.tint.b), mn = Math.min(A.tint.r, A.tint.g, A.tint.b); A.tintS = mx > 0 ? (mx - mn) / mx : 0; }
      if (L.spot && L.key) L.key.intensity = A.lb.get(L.key).i * S.amb;
    }
    L.amb.intensity = A.lb.get(L.amb).i * S.amb;
    c.r.toneMappingExposure = A.exp * S.exp;
    scheduleEnv();
  }
  // 拖曳燈點時，環境反光最多每 0.2 秒重烘一次，放開後再烘一次
  let envT = 0, envLast = 0;
  function scheduleEnv() {
    clearTimeout(envT);
    const busy = !!(discDrag || vDrag), now = performance.now();
    if (!busy || now - envLast > 200) { envLast = now; applyEnv(); return; }
    envT = setTimeout(() => { envLast = performance.now(); applyEnv(); }, 200);
  }
  // 原廠燈位換算成光源盤上的方位／高度（光影實驗室第一次拖動時用）
  function factoryLamps() {
    const out = [LP(35, 50, 6500, 1), LP(230, 12, 11000, 1), OFF(300, 25)];
    if (!A) return out;
    slots().forEach((l, i) => {
      if (i > 1 || !l) return;
      const b = A.lb.get(l), tg = spotTarget(l), p = b.pos.clone(); if (tg) p.sub(tg);
      const r = p.length() || 1;
      out[i].el = Math.round(clamp(Math.asin(clamp(p.y / r, -1, 1)) / D2R, 0, 90));
      out[i].az = Math.round(((Math.atan2(p.x, p.z) / D2R) + 360) % 360);
      if (l.isSpotLight) { out[i].soft = clamp((b.pen - .1) / .9, 0, 1); out[i].beam = clamp((b.ang - .22) / .6, 0, 1); }
    });
    return out;
  }

  // ---------- 背景與環境光 ----------
  // 環境反光：背景展廳的天地漸層＋燈板。套用光影預設時，燈板改成每盞燈的顏色、放在燈的方位，
  // 玻璃晶體的反光才會跟著燈走（午夜序曲的顏色主要來自這裡）。
  const envCache = new Map();
  function lampKey(S) { return S.lamps.map((l) => l.on ? [Math.round(l.az / 5), Math.round(l.el / 5), l.gel, Math.round(l.k / 100), Math.round(l.i * 20)].join('.') : '-').join('|') + (S.link ? 'L' : ''); }
  function envFor(top, bottom, warm, S) {
    const mode=window.IG3D.perf().mode;
    const size=mode==='eco' || (mode==='auto' && window.W3D?.Q?.tier==='low') ? 128 : 256;
    const key = size+':'+top + bottom + warm + (S ? lampKey(S) : '');
    if (envCache.has(key)) {
      const t=envCache.get(key);
      envCache.delete(key);
      envCache.set(key,t);
      return t.texture;
    }
    let skyTop = top;
    if (S) { const k0 = S.lamps.find((l) => l.on); if (k0) skyTop = mix(top, '#' + litColor(k0).getHexString(T.SRGBColorSpace), .12); }
    const r = A.c.r, pm = new T.PMREMGenerator(r), sc = new T.Scene();
    sc.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, uniforms: { a: { value: C(skyTop) }, b: { value: C(bottom) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 vP; void main(){ float h = normalize(vP).y*0.5+0.5; gl_FragColor = vec4(mix(b, a, pow(h, 1.4)), 1.0); }'
    })));
    const panel = (col, p, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: col, side: T.DoubleSide })); m.position.copy(p); m.lookAt(0, 0, 0); sc.add(m); };
    if (S) {
      // 每盞燈一塊發光板（HDR：顏色乘上亮度），主光最大
      S.lamps.forEach((lp, i) => {
        if (!lp.on || lp.i <= .01) return;
        const s = [1.25, 1, .8][i] * (.75 + lp.i * .35);
        panel(satur(litColor(lp), 1.35).multiplyScalar(.7 + lp.i * 1.1), dirOf(lp.az, Math.max(4, lp.el)).multiplyScalar(7), 3.3 * s, 2.3 * s);
      });
    } else {
      panel(C('#FFFFFF'), new T.Vector3(0, 7, -3), 5, 2.4); panel(C(warm), new T.Vector3(-7, 2, 3), 3, 4); panel(C(mix(top, '#FFFFFF', .4)), new T.Vector3(6, 1, 4), 2, 5);
    }
    // A PMREM owns a render target with framebuffer attachments. Evict the
    // whole target and keep the texture in use during this background switch.
    let target;
    try {
      target=pm.fromScene(sc,0.03,0.1,100,{size});
    } finally {
      pm.dispose();
      sc.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    }
    envCache.set(key,target);
    for (const [k0,t0] of envCache) {
      if (envCache.size<=(size===128?3:6)) break;
      if (t0===target || A?.c.scene.environment===t0.texture) continue;
      envCache.delete(k0);
      t0.dispose();
    }
    return target.texture;
  }
  function studioEnv() { const s = cur.studio; return [mix(s, '#FFFFFF', .55), mix(s, '#000000', .55), mix(s, '#FFFFFF', .8)]; }
  const HALL_ENV = { midnight: ['#95B9E7', '#080E1C', '#E8D1A4'], sculpture: ['#737781', '#101012', '#E4D4B9'] };
  function applyEnv() {
    if (!A) return;
    const c = A.c, B = BBY[cur.bg];
    if (A.floor) {
      const fm = A.floor.material, fb = A.floorBase;
      if (!B || B.k === 'factory') { fm.color.copy(fb.color); fm.opacity = fb.op; }
      else if (isLight()) { fm.color.set(B.k === 'studio' ? mix(cur.studio, '#000000', .25) : '#B9B2A6'); fm.opacity = .5; }
      else { const base = B.k === 'studio' ? mix(cur.studio, '#000000', .5) : (B.c ? B.c[1] : '#0A0A0C'); fm.color.set(mix(base, '#000000', .2)); fm.opacity = .9; }
    }
    if (A.hall === 'midnight' && c.mod && c.mod.stage) c.mod.stage(!B || B.k === 'factory');
    const lit = lampsLit() ? cur.light : null;
    const e = (!B || B.k === 'factory') ? (lit ? HALL_ENV[A.hall] : null) : (B.k === 'studio' ? studioEnv() : B.env);
    c.scene.environment = e ? envFor(e[0], e[1], e[2], lit) : c.env;
    const fogC = B && B.fog ? B.fog : null;
    if (!fogC) c.scene.fog = null;
    else if (!c.scene.fog || c.scene.fog.__atl !== fogC) { c.scene.fog = new T.Fog(C(fogC), 8.5, 21); c.scene.fog.__atl = fogC; }
  }
  const isLight = () => { const B = BBY[cur.bg]; return !!(B && (B.light || (B.k === 'studio' && lum(cur.studio) > .55))); };

  // ---------- 程序化貼圖 ----------
  const TX = {};
  function rng(seed) { let s = (seed >>> 0) || 7; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
  function texture(k) {
    if (TX[k]) return TX[k];
    const cv = document.createElement('canvas'), n = k === 'glow' ? 128 : 512; cv.width = cv.height = n;
    const x = cv.getContext('2d'), R = rng(k === 'marble' ? 77 : 31);
    if (k === 'glow') {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, n, n);
    } else if (k === 'marble') {
      x.fillStyle = '#121216'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 46; i++) { const cx = R() * n, cy = R() * n, rr = 40 + R() * 140, g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, R() > .5 ? 'rgba(40,40,48,.35)' : 'rgba(4,4,6,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); }
      for (let v = 0; v < 16; v++) {
        let px = R() * n, py = -20, ang = Math.PI / 2 + (R() - .5) * 1.2; const w = .5 + R() * 1.8, a = .25 + R() * .55;
        x.beginPath(); x.moveTo(px, py);
        for (let s = 0; s < 60; s++) { ang += (R() - .5) * .5; px += Math.cos(ang) * 12; py += Math.sin(ang) * 12; x.lineTo(px, py); }
        x.strokeStyle = 'rgba(232,228,220,' + a + ')'; x.lineWidth = w; x.shadowColor = 'rgba(220,215,205,.6)'; x.shadowBlur = 6; x.stroke();
      }
      x.shadowBlur = 0;
    } else if (k === 'cloud') {
      x.clearRect(0, 0, n, n);
      for (let i = 0; i < 26; i++) {
        const a = R() * TAU, rr = R() * 120, cx = 256 + Math.cos(a) * rr, cy = 256 + Math.sin(a) * rr * .7, r0 = 60 + R() * 110, g = x.createRadialGradient(cx, cy, 0, cx, cy, r0);
        g.addColorStop(0, 'rgba(255,255,255,' + (.16 + R() * .16) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n);
      }
      x.globalCompositeOperation = 'destination-in';
      const m = x.createRadialGradient(256, 256, 60, 256, 256, 256); m.addColorStop(0, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, n, n);
      x.globalCompositeOperation = 'source-over';
    } else if (k === 'wood') {
      x.fillStyle = '#1A130D'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 150; i++) {
        const y0 = R() * n, amp = 2 + R() * 9, fr = .004 + R() * .012, ph = R() * TAU;
        x.beginPath(); for (let px = 0; px <= n; px += 8) { const yy = y0 + Math.sin(px * fr + ph) * amp + Math.sin(px * .05 + ph) * 1.2; px ? x.lineTo(px, yy) : x.moveTo(px, yy); }
        x.strokeStyle = R() > .45 ? 'rgba(70,50,34,' + (.15 + R() * .35) + ')' : 'rgba(6,4,3,' + (.2 + R() * .4) + ')'; x.lineWidth = .6 + R() * 2.4; x.stroke();
      }
    } else if (k === 'brushed') {
      // 拉絲：細長的水平刮痕（當作表面起伏）
      x.fillStyle = '#808080'; x.fillRect(0, 0, n, n);
      for (let i = 0; i < 520; i++) { const y = R() * n, l = 80 + R() * 420, x0 = R() * n - 60; x.fillStyle = 'rgba(' + (R() > .5 ? '255,255,255' : '0,0,0') + ',' + (.16 + R() * .3).toFixed(3) + ')'; x.fillRect(x0, y, l, 1.5 + R() * 3.5); }
    } else if (k === 'grain' || k === 'ripple') {
      const id = x.createImageData(n, n), D = id.data;
      const blobs = []; for (let i = 0; i < 40; i++) blobs.push([R() * n, R() * n, 20 + R() * 70, (R() - .5) * 50]);
      for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
        let v = 128;
        if (k === 'grain') { v += (R() - .5) * 120 + Math.sin(px * .09 + Math.sin(py * .05) * 2) * 22; for (let b = 0; b < 6; b++) { const q = blobs[(px >> 6) * 5 + b + (py >> 7) & 31]; const d = Math.hypot(px - q[0], py - q[1]); if (d < q[2]) v += q[3] * (1 - d / q[2]); } }
        else { const d = Math.hypot(px - n * .5, py - n * .42); v += Math.sin(d * .16 + Math.sin(px * .021) * 1.4 + Math.cos(py * .017) * 1.2) * 52 + (R() - .5) * 10; }
        const i4 = (py * n + px) * 4; D[i4] = D[i4 + 1] = D[i4 + 2] = clamp(v, 0, 255); D[i4 + 3] = 255;
      }
      x.putImageData(id, 0, 0);
    }
    const t = new T.CanvasTexture(cv); t.colorSpace = (k === 'brushed' || k === 'grain' || k === 'ripple') ? T.NoColorSpace : T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    TX[k] = t; return t;
  }

  // ---------- 展台 ----------
  function pal() {
    const h = hallNow();
    const P = { midnight: { acc: '#95B9E7', hi: '#E2EFFF', gold: '#E8D1A4' }, sculpture: { acc: '#D0C9BD', hi: '#E4E5E8', gold: '#D0C9BD' }, galaxy: { acc: '#84A5DF', hi: '#F4E8DC', gold: '#E3C07A' }, conservatory: { acc: '#A7C7AC', hi: '#F4DDBA', gold: '#D9C3A0' } }[h] || { acc: '#95B9E7', hi: '#E2EFFF', gold: '#E8D1A4' };
    P.light = isLight(); return P;
  }
  const phys = (o) => new T.MeshPhysicalMaterial(o);
  const basic = (col, op, add) => new T.MeshBasicMaterial({ color: C(col), transparent: true, opacity: op, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, side: T.DoubleSide });
  function flat(m) { m.rotation.x = -Math.PI / 2; return m; }
  function glowDisc(size, col, op, light) { const m = flat(new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map: texture('glow'), color: C(light ? '#000000' : col), transparent: true, opacity: light ? op * .35 : op, depthWrite: false, blending: light ? T.NormalBlending : T.AdditiveBlending }))); m.renderOrder = -1; return m; }
  function ring(r, tube, col, op, add) { const m = new T.Mesh(new T.TorusGeometry(r, tube, 6, 160), basic(col, op, add)); m.rotation.x = Math.PI / 2; return m; }
  function shadowy(g, on) { g.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = on; o.receiveShadow = on; } }); }
  const PEDB = {
    glass(p) {
      const g = new T.Group();
      const disc = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, .14, 96), phys({ color: C('#DCE8F6'), roughness: .04, metalness: 0, transparent: true, opacity: .26, clearcoat: 1, iridescence: .5, iridescenceIOR: 1.4, envMapIntensity: 2.4, depthWrite: false }));
      disc.position.y = -.07; g.add(disc);
      const r1 = ring(1.5, .012, p.light ? '#7C8696' : p.hi, .8); g.add(r1);
      const r2 = ring(1.5, .008, p.light ? '#7C8696' : p.hi, .3); r2.position.y = -.14; g.add(r2);
      const r3 = flat(new T.Mesh(new T.RingGeometry(.92, .926, 128), basic(p.light ? '#8A94A4' : p.hi, .35))); r3.position.y = .002; g.add(r3);
      const gl = glowDisc(4.6, p.acc, .5, p.light); gl.position.y = -.17; g.add(gl);
      return { g };
    },
    obsidian(p) {
      const g = new T.Group(), m = phys({ color: C('#0D0D10'), roughness: .12, metalness: .25, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.6 });
      const a = new T.Mesh(new T.CylinderGeometry(1.22, 1.28, .3, 96), m); a.position.y = -.15; g.add(a);
      const b = new T.Mesh(new T.CylinderGeometry(1.5, 1.56, .16, 96), m); b.position.y = -.38; g.add(b);
      const l1 = ring(1.222, .006, p.gold, .85); l1.position.y = -.002; g.add(l1);
      const l2 = ring(1.5, .005, p.gold, .35); l2.position.y = -.302; g.add(l2);
      const gl = glowDisc(4.4, p.gold, .22, p.light); gl.position.y = -.47; g.add(gl);
      return { g };
    },
    pool(p) {
      const g = new T.Group();
      const w = flat(new T.Mesh(new T.CircleGeometry(2.25, 128), phys({ color: C(p.light ? '#9AA5B4' : '#08101E'), metalness: 1, roughness: .06, clearcoat: 1, envMapIntensity: 1.9, transparent: true, opacity: .94 })));
      w.position.y = -.24; g.add(w);
      const rim = new T.Mesh(new T.TorusGeometry(2.25, .026, 10, 180), new T.MeshStandardMaterial({ color: C('#1D2533'), metalness: .8, roughness: .3 })); rim.rotation.x = Math.PI / 2; rim.position.y = -.24; g.add(rim);
      const rings = [0, 1, 2].map(() => { const m = flat(new T.Mesh(new T.RingGeometry(1, 1.008, 160), basic(p.light ? '#56606E' : p.hi, 0, !p.light))); m.position.y = -.235; g.add(m); return m; });
      const gl = glowDisc(5, p.acc, .3, p.light); gl.position.y = -.26; g.add(gl);
      return { g, tick(t) { rings.forEach((m, k) => { const ph = (t * .16 + k / 3) % 1; m.scale.setScalar(.3 + ph * 1.9); m.material.opacity = Math.sin(ph * Math.PI) * .32; }); } };
    },
    column(p) {
      const g = new T.Group(), m = new T.MeshStandardMaterial({ color: C('#ECE7DE'), roughness: .55, metalness: 0, envMapIntensity: 1 });
      const geo = new T.CylinderGeometry(.9, .98, 6, 96, 1, false), pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
        if (r > .5 && Math.abs(pos.getY(i)) < 2.999) { const a = Math.atan2(z, x), k = 1 - .045 * Math.pow(.5 + .5 * Math.cos(a * 20), 3); pos.setX(i, x * k); pos.setZ(i, z * k); }
      }
      geo.computeVertexNormals();
      const shaft = new T.Mesh(geo, m); shaft.position.y = -.38 - 3; g.add(shaft);
      const aba = new T.Mesh(new T.BoxGeometry(2.25, .14, 2.25), m); aba.position.y = -.07; g.add(aba);
      const ech = new T.Mesh(new T.CylinderGeometry(1.1, .94, .24, 96), m); ech.position.y = -.26; g.add(ech);
      const gl = glowDisc(3.6, p.hi, .18, p.light); gl.position.y = .004; g.add(gl);
      return { g };
    },
    halo(p) {
      const g = new T.Group();
      const R = [[1.78, .014, p.gold, .9, -.12], [1.4, .009, p.hi, .65, -.32], [2.12, .006, p.acc, .45, -.04]].map((d, k) => {
        const m = new T.Mesh(new T.TorusGeometry(d[0], d[1], 6, 180), basic(p.light ? mix(d[2], '#202530', .7) : d[2], d[3], !p.light));
        m.position.y = d[4]; m.rotation.order = 'YXZ'; m.userData.k = k; g.add(m); return m;
      });
      const gl = glowDisc(4.8, p.acc, .32, p.light); gl.position.y = -.4; g.add(gl);
      return { g, tick(t) { R.forEach((m, k) => { m.rotation.set(Math.PI / 2 + Math.sin(t * .35 + k * 2) * .1, t * (k % 2 ? -.12 : .16), Math.cos(t * .3 + k) * .06); }); } };
    },
    metal(p) {
      const g = new T.Group();
      const m = phys({ color: C('#D2BC8E'), metalness: 1, roughness: .28, clearcoat: .4, envMapIntensity: 1.5 });
      const m2 = phys({ color: C('#9C8660'), metalness: 1, roughness: .42, envMapIntensity: 1.2 });
      const top = new T.Mesh(new T.CylinderGeometry(1.42, 1.46, .2, 96), m); top.position.y = -.1; g.add(top);
      const bev = new T.Mesh(new T.TorusGeometry(1.43, .026, 8, 140), m); bev.rotation.x = Math.PI / 2; bev.position.y = -.006; g.add(bev);
      const st = new T.Mesh(new T.CylinderGeometry(1.62, 1.66, .08, 96), m2); st.position.y = -.24; g.add(st);
      const gl = glowDisc(4.6, p.gold, .25, p.light); gl.position.y = -.29; g.add(gl);
      return { g };
    },
    cube(p) {
      const g = new T.Group();
      const geo = new T.BoxGeometry(2.3, 1.15, 2.3);
      const box = new T.Mesh(geo, phys({ color: C('#EAF2FF'), roughness: .03, metalness: 0, transparent: true, opacity: p.light ? .3 : .2, clearcoat: 1, iridescence: .35, envMapIntensity: 2.6, depthWrite: false }));
      box.position.y = -.575; g.add(box);
      const e = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: C(p.light ? '#6B7585' : p.hi), transparent: true, opacity: .75, depthWrite: false })); e.position.y = -.575; g.add(e);
      const top = glowDisc(2.6, p.acc, .3, p.light); top.position.y = .003; g.add(top);
      return { g };
    },
    optical(p) {
      const g = new T.Group();
      const d = new T.Mesh(new T.CylinderGeometry(1.65, 1.68, .06, 128), phys({ color: C(p.light ? '#C9CED6' : '#0A1222'), metalness: .7, roughness: .22, clearcoat: 1, envMapIntensity: 1.4 })); d.position.y = -.03; g.add(d);
      const lc = p.light ? '#4F5B6E' : p.acc;
      [.62, 1.04, 1.46].forEach((r, k) => { const m = flat(new T.Mesh(new T.RingGeometry(r, r + .009, 160), basic(lc, .7 - k * .12, !p.light))); m.position.y = .002; g.add(m); });
      const tk = []; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r0 = i % 6 ? 1.53 : 1.5, r1 = 1.6; tk.push(Math.cos(a) * r0, .003, Math.sin(a) * r0, Math.cos(a) * r1, .003, Math.sin(a) * r1); }
      const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(tk, 3));
      g.add(new T.LineSegments(tg, new T.LineBasicMaterial({ color: C(p.light ? '#4F5B6E' : p.hi), transparent: true, opacity: .5, depthWrite: false })));
      const cone = new T.Mesh(new T.CylinderGeometry(1.75, 1.46, 2.6, 96, 1, true), new T.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uC: { value: C(p.light ? '#7F8CA3' : p.acc) }, uO: { value: p.light ? .1 : .16 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: p.light ? T.NormalBlending : T.AdditiveBlending,
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform float uT; uniform vec3 uC; uniform float uO; varying vec2 vU; void main(){ float f = pow(1.0 - vU.y, 2.2); float s = 0.88 + 0.12*sin(vU.x*6.2831*18.0 + uT*0.6); float b = 0.75 + 0.25*sin(vU.y*14.0 - uT*1.2); gl_FragColor = vec4(uC, f*s*b*uO); }'
      }));
      cone.position.y = 1.3; g.add(cone);
      return { g, tick(t) { cone.material.uniforms.uT.value = t; } };
    },
    none() { return null; }
  };
  function buildPed() {
    if (!A) return;
    if (A.ped) { A.c.world.remove(A.ped.g); A.ped.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); A.ped = null; }
    const k = cur.ped;
    if (k !== 'factory' && PEDB[k]) {
      const pp = pal(), p = PEDB[k](pp);
      if (p) {
        // 午夜序曲：作品懸浮在展台上方，台面映出一圈柔光，暗示「浮著」而不是插在台上
        const TOPY = { glass: .004, obsidian: .004, metal: .026, cube: .004, optical: .006, pool: -.232 };
        if (A.hall === 'midnight' && TOPY[k] != null) { const cg = glowDisc(2.3, pp.hi, pp.light ? .5 : .28, pp.light); cg.position.y = TOPY[k]; p.g.add(cg); }
        A.ped = p; p.g.traverse((o) => { if (o.isMesh || o.isLine) o.renderOrder = o.renderOrder === -1 ? 1 : 2; }); shadowy(p.g, !!A.c.lights.spot); A.c.world.add(p.g);
      }
    }
    placePed();
  }
  // 作品最低點（世界座標、不含旋轉），用來把展台放在作品正下方
  function artMinY() {
    const c = A.c, w = c.world, r = w.rotation.clone(), s = w.scale.clone(), p = w.position.clone();
    w.rotation.set(0, 0, 0); w.scale.setScalar(1); w.position.set(0, 0, 0);
    const box = new T.Box3(), keep = [];
    if (A.hall === 'midnight') {
      // 用晶體（含次級結晶）的真實幾何量最低點；位置取「完整」模式，縮放取 1，避開動畫中的暫時值
      c.items.forEach((it) => { if (it.target) { keep.push([it.obj, it.obj.position.clone(), it.obj.scale.x]); it.obj.position.copy(it.target).multiplyScalar(.32); it.obj.scale.setScalar(1); } });
      w.updateMatrixWorld(true);
      c.items.forEach((it) => { [it.mesh].concat(it.sec || []).forEach((m) => { if (m && m.visible !== false) box.expandByObject(m, true); }); });
      keep.forEach((k) => { k[0].position.copy(k[1]); k[0].scale.setScalar(k[2]); });
    } else {
      w.updateMatrixWorld(true);
      c.items.forEach((it) => it.obj && box.expandByObject(it.obj));
    }
    w.rotation.copy(r); w.scale.copy(s); w.position.copy(p); w.updateMatrixWorld(true);
    if (box.isEmpty()) return -2;
    if (A.hall !== 'midnight') return box.min.y;
    // 低穩定度時晶體會擺動（最多 0.08 倍方向長度），再留一段懸浮間隙
    const v = (c.snap && c.snap.values) || [], stab = (v[23] == null ? 50 : v[23]) / 100;
    return box.min.y - (1 - stab) * .1 - .26;
  }
  function placePed() {
    if (!A) return;
    if (A.baseMesh) A.baseMesh.visible = cur.ped === 'factory';
    A.comp = 1; A.lift = 0;
    if (!A.ped) return;
    if (A.baseMesh) { const h = A.baseMesh.geometry.parameters ? A.baseMesh.geometry.parameters.height : .34; A.pedTop = A.baseMesh.position.y + h / 2; return; }
    const top = artMinY() - (A.hall === 'midnight' ? 0 : .1);
    A.comp = cur.ped === 'column' ? .8 : .84;
    A.lift = clamp(-1.86 - A.comp * top, 0, 1.15);
    A.pedTop = top;
  }

  // ---------- 粒子 ----------
  const PV = 'attribute float aS; attribute vec3 aC; uniform float uT; uniform float uSize; uniform float uFall; uniform float uH; uniform float uDrift; uniform float uTw; varying float vA; varying vec3 vC;' +
    'void main(){ vec3 p = position; float ph = aS*37.0;' +
    ' if (uFall > 0.0) { p.y = mod(p.y - uT*uFall*(0.6+aS*0.7) + uH*0.5, uH) - uH*0.5; p.x += sin(uT*0.7 + ph)*0.05; }' +
    ' p.x += sin(uT*0.23 + ph)*uDrift; p.y += cos(uT*0.19 + ph*1.3)*uDrift*0.6; p.z += sin(uT*0.17 + ph*0.7)*uDrift*0.5;' +
    ' vec4 mv = modelViewMatrix*vec4(p,1.0); float tw = 0.5 + 0.5*sin(uT*(1.2 + aS*2.0) + ph); vA = mix(1.0, pow(tw, 3.0)*0.9 + 0.1, uTw); vC = aC;' +
    ' gl_PointSize = uSize*(0.45 + aS*0.9) / -mv.z; gl_Position = projectionMatrix*mv; }';
  const PF = {
    dot: 'float a = smoothstep(1.0, 0.0, d); a *= a;',
    orb: 'float a = smoothstep(1.0, 0.86, d) * (0.28 + 0.72*smoothstep(0.35, 0.95, d)) * 0.8 + smoothstep(1.0, 0.0, d)*0.12;',
    star: 'float a = max(exp(-abs(q.x)*16.0)*exp(-abs(q.y)*2.6), exp(-abs(q.y)*16.0)*exp(-abs(q.x)*2.6)) + exp(-d*d*10.0)*0.7;',
    streak: 'float a = exp(-abs(q.x)*22.0) * smoothstep(1.0, 0.1, abs(q.y)) * (0.4 + 0.6*smoothstep(-1.0, 0.6, q.y));'
  };
  function pointsMat(shape, o, light) {
    return new T.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uSize: { value: o.size * (A ? A.c.r.getPixelRatio() : 1) }, uFall: { value: o.fall || 0 }, uH: { value: o.h || 8 }, uDrift: { value: o.drift || 0 }, uTw: { value: o.tw || 0 }, uO: { value: o.op } },
      vertexShader: PV,
      fragmentShader: 'uniform float uO; varying float vA; varying vec3 vC; void main(){ vec2 q = gl_PointCoord*2.0-1.0; q.y = -q.y; float d = length(q); if (d > 1.0) discard; ' + PF[shape] + ' gl_FragColor = vec4(vC, a*vA*uO); }',
      transparent: true, depthWrite: false, blending: (light || o.normal) ? T.NormalBlending : T.AdditiveBlending
    });
  }
  function pointsGeo(n, place, colors, R) {
    const P = new Float32Array(n * 3), S = new Float32Array(n), Cc = new Float32Array(n * 3), v = new T.Vector3(), col = new T.Color();
    for (let i = 0; i < n; i++) { place(v, i, R); P.set([v.x, v.y, v.z], i * 3); S[i] = R(); col.set(colors[Math.floor(R() * colors.length)]); Cc.set([col.r, col.g, col.b], i * 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aS', new T.BufferAttribute(S, 1)); g.setAttribute('aC', new T.BufferAttribute(Cc, 3)); return g;
  }
  function shell(r0, r1) { return (v, i, R) => { const u = R() * 2 - 1, th = R() * TAU, s = Math.sqrt(1 - u * u), r = r0 + (r1 - r0) * Math.pow(R(), .7); v.set(Math.cos(th) * s * r, u * r * .8, Math.sin(th) * s * r); }; }
  function box(x, y, z0, z1) { return (v, i, R) => v.set((R() - .5) * 2 * x, (R() - .5) * 2 * y, z0 + (z1 - z0) * R()); }
  // 淺色展廳：不用深色小點（看起來像螢幕上的灰塵），改成低透明度的香檳金、暖灰柔光點
  const LIGHT_PTC = ['#C2A673', '#D8C49B', '#B8AE9E', '#CDB58A'];
  function pts(n, shape, place, colors, o, light) {
    const R = rng(n * 13 + shape.length);
    let cols = colors, sh = shape, op = o;
    if (light) {
      cols = shape === 'streak' ? ['#9AA3B2', '#B5BCC8'] : LIGHT_PTC;
      if (shape === 'star') sh = 'dot';
      op = Object.assign({}, o, { op: shape === 'streak' ? .34 : shape === 'orb' ? .26 : .3, size: shape === 'star' ? o.size * .55 : o.size * (shape === 'dot' ? 1.25 : 1) });
    }
    const m = new T.Points(pointsGeo(n, place, cols, R), pointsMat(sh, op, light)); m.frustumCulled = false;
    return { obj: m, tick(t) { m.material.uniforms.uT.value = t; } };
  }
  function inst(geo, mat, n, init, upd) {
    const m = new T.InstancedMesh(geo, mat, n), R = rng(n * 7 + 3), D = [], o = new T.Object3D();
    for (let i = 0; i < n; i++) D.push(init(i, R));
    m.frustumCulled = false;
    const tick = (t) => { for (let i = 0; i < n; i++) { upd(D[i], t, o); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; };
    tick(0);
    return { obj: m, tick };
  }
  const AMT = { s: .55, m: 1, l: 1.6 };
  const PTB = {
    stardust(p, k) { return pts(Math.round(420 * k), 'dot', shell(1.5, 5), [p.hi, p.hi, p.gold, p.acc], { size: 30, op: .95, tw: .8, drift: .08 }, p.light); },
    orbs(p, k) { return pts(Math.round(42 * k), 'orb', shell(2.2, 6), [p.gold, p.hi, p.acc], { size: 230, op: .3, drift: .35 }, p.light); },
    glimmer(p, k) { return pts(Math.round(220 * k), 'star', shell(1.7, 5), [p.hi, p.gold, '#FFFFFF'], { size: 70, op: .95, tw: 1, drift: .05 }, p.light); },
    rain(p, k) { return pts(Math.round(520 * k), 'streak', box(5.5, 4.2, -5, 3), [p.light ? '#7F8CA0' : '#BFD3EE', '#DCE8F6'], { size: 120, op: .5, fall: 3.4, h: 8.4 }, p.light); },
    mist(p, k) {
      // 霧：面向鏡頭的柔軟雲片（不用超大的點精靈，手機上點的大小有上限）
      // 效能：片數少、尺寸小（大片半透明平面會讓整個畫面重複繪製）；手機低階裝置再減少
      const mat = new T.MeshBasicMaterial({ map: texture('cloud'), color: C(p.light ? '#C3C7CF' : '#A9B4C6'), transparent: true, opacity: p.light ? .4 : .26, depthWrite: false, fog: false });
      const cam = A.c.cam;
      return inst(new T.PlaneGeometry(1, 1), mat, Math.max(4, Math.round(7 * Math.min(k, 1.15))), (i, R) => ({ x: (R() - .5) * 8, y: -2 + R() * 4, z: -3 + R() * 4.5, s: 2.3 + R() * 1.9, w: (.06 + R() * .1) * (R() > .5 ? 1 : -1), ph: R() * TAU, rz: R() * TAU }),
        (d, t, o) => { o.position.set(((d.x + t * d.w + 4.5) % 9 + 9) % 9 - 4.5, d.y + Math.sin(t * .2 + d.ph) * .25, d.z); o.quaternion.copy(cam.quaternion); o.rotateZ(d.rz + t * .02); o.scale.set(d.s, d.s * .62, 1); });
    },
    shards(p, k) {
      const mat = phys({ color: C(p.light ? '#C8D2E0' : p.hi), roughness: .05, metalness: 0, transparent: true, opacity: .6, iridescence: .9, iridescenceIOR: 1.6, clearcoat: 1, envMapIntensity: 2.6, flatShading: true, depthWrite: false });
      return inst(new T.OctahedronGeometry(1, 0), mat, Math.round(90 * k), (i, R) => ({ r: 2.3 + R() * 2.2, a: R() * TAU, y: (R() - .5) * 3.6, w: (.04 + R() * .08) * (R() > .5 ? 1 : -1), s: .03 + R() * .05, rx: R() * TAU, ry: R() * TAU, sp: .2 + R() * .6 }),
        (d, t, o) => { const a = d.a + t * d.w; o.position.set(Math.cos(a) * d.r, d.y + Math.sin(t * .4 + d.a) * .15, Math.sin(a) * d.r); o.rotation.set(d.rx + t * d.sp, d.ry + t * d.sp * .7, 0); o.scale.set(d.s, d.s * 2.6, d.s); });
    },
    droplets(p, k) {
      const mat = phys({ color: C('#D9DEE7'), metalness: 1, roughness: .06, clearcoat: 1, envMapIntensity: 2.1 });
      return inst(new T.SphereGeometry(1, 12, 8), mat, Math.round(70 * k), (i, R) => ({ r: 1.9 + R() * 1.9, a: R() * TAU, y: (R() - .5) * 3, w: (.05 + R() * .07), s: .03 + R() * .05, ph: R() * TAU }),
        (d, t, o) => { const a = d.a + t * d.w, b = Math.sin(t * .8 + d.ph); o.position.set(Math.cos(a) * d.r, d.y + b * .22, Math.sin(a) * d.r); o.rotation.set(0, 0, 0); o.scale.set(d.s, d.s * (1.15 + b * .12), d.s); });
    },
    pearls(p, k) {
      const mat = phys({ color: C('#D9CFC2'), roughness: .3, metalness: .05, sheen: 1, sheenColor: C('#FFD3E2'), sheenRoughness: .35, iridescence: .8, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 600], clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: 1.3 });
      const n = Math.round(54 * k);
      return inst(new T.SphereGeometry(1, 14, 10), mat, n, (i, R) => { const strand = i % 3; return { st: strand, a: (i / n) * TAU * 3, r: [2.25, 2.85, 3.4][strand], tilt: [.35, -.28, .12][strand], s: .028 + R() * .022, w: [.07, -.05, .04][strand] }; },
        (d, t, o) => { const a = d.a + t * d.w; const x = Math.cos(a) * d.r, z = Math.sin(a) * d.r; o.position.set(x, z * Math.sin(d.tilt) - .2, z * Math.cos(d.tilt)); o.rotation.set(0, 0, 0); o.scale.setScalar(d.s); });
    },
    petals(p, k) {
      const sh = new T.Shape(); sh.moveTo(0, -.55); sh.bezierCurveTo(.48, -.25, .42, .38, 0, .6); sh.bezierCurveTo(-.42, .38, -.48, -.25, 0, -.55);
      const mat = new T.MeshStandardMaterial({ color: C('#F0BFCB'), roughness: .55, metalness: 0, emissive: C('#5A2A36'), emissiveIntensity: .25, side: T.DoubleSide, transparent: true, opacity: .94 });
      return inst(new T.ShapeGeometry(sh, 10), mat, Math.round(56 * k), (i, R) => ({ x: (R() - .5) * 8, y: R() * 8.4, z: -3.5 + R() * 6, v: .35 + R() * .35, s: .09 + R() * .06, ph: R() * TAU, rs: .6 + R() * 1.2 }),
        (d, t, o) => { const y = ((d.y - t * d.v) % 8.4 + 8.4) % 8.4 - 4.2; o.position.set(d.x + Math.sin(t * .7 + d.ph) * .5, y, d.z + Math.cos(t * .5 + d.ph) * .3); o.rotation.set(d.ph + t * d.rs, t * d.rs * .6, Math.sin(t + d.ph) * .8); o.scale.setScalar(d.s); });
    },
    goldleaf(p, k) {
      const mat = new T.MeshStandardMaterial({ color: C('#D8B46A'), metalness: 1, roughness: .28, emissive: C('#3A2A0A'), emissiveIntensity: .35, side: T.DoubleSide, envMapIntensity: 1.6 });
      return inst(new T.PlaneGeometry(1, .72), mat, Math.round(64 * k), (i, R) => ({ x: (R() - .5) * 7.6, y: R() * 8.4, z: -3 + R() * 5.5, v: .45 + R() * .45, s: .06 + R() * .07, ph: R() * TAU, rs: 1.2 + R() * 2 }),
        (d, t, o) => { const y = ((d.y - t * d.v) % 8.4 + 8.4) % 8.4 - 4.2; o.position.set(d.x + Math.sin(t * 1.1 + d.ph) * .35, y, d.z); o.rotation.set(t * d.rs + d.ph, Math.sin(t * .8 + d.ph) * 1.2, t * d.rs * .5); o.scale.setScalar(d.s); });
    }
  };
  function buildPtc() {
    if (!A) return;
    const c = A.c;
    if (A.ptc) { c.scene.remove(A.ptc.obj); A.ptc.obj.geometry.dispose(); A.ptc.obj.material.dispose(); A.ptc = null; }
    if (c.dust) c.dust.visible = cur.ptc === 'factory';
    const b = PTB[cur.ptc];
    if (b) { A.ptc = b(pal(), AMT[cur.amt] * (LOW ? .7 : 1)); A.ptc.obj.renderOrder = 2; c.scene.add(A.ptc.obj); }
  }

  // ---------- 構圖：依排版調整視角，讓作品大小合適 ----------
  // 左／右側：畫布保持全寬（不裁窄，就不會切出接縫），用相機視窗偏移 vx／vy（px）把作品推到另一側
  const LAYF = { bottom: { H: 470, W: 390, s: 1 }, left: { H: 560, W: 318, s: 1, vx: 50, vy: -14 }, right: { H: 560, W: 318, s: 1, vx: -50, vy: -14 }, orbit: { H: 590, W: 390, s: .62 }, full: { H: 620, W: 390, s: 1 } };
  function editing() { const s = sheetWrap.querySelector('.atl-sheet'); return !!(s && !sheetWrap.hidden && !sheetWrap.classList.contains('out') && !s.classList.contains('peek')); }
  function compose() {
    if (!A) return;
    if (editing()) { A.fov = A.baseFov; A.tvx = 0; A.tvy = 0; return; }
    const L = LAYF[cur.lay.mode] || LAYF.bottom, t0 = Math.tan(A.baseFov / 2 * D2R);
    // 環繞式在「解構／重組」時改回一般大小：銘牌才排得開，環繞節點會先淡出讓位
    const s = cur.lay.mode === 'orbit' && A.mode !== 'whole' ? 1 : L.s;
    const t = Math.max(t0 * L.H / 470, t0 * (390 / 470) * L.H / L.W) / s;
    A.fov = 2 * Math.atan(t) / D2R;
    A.tvx = L.vx || 0; A.tvy = L.vy || 0;
  }
  function modeChanged() {
    const m = A ? A.mode : 'whole';
    root.setAttribute('data-atl-mode', m || 'whole');
    compose();
  }

  // ---------- 每一幀 ----------
  function tick() {
    if (!A) return;
    try {
      const c = A.c, now = performance.now(), dt = Math.min(.05, Math.max(0, (now - A.last) / 1000)); A.last = now;
      if (c.state.mode !== A.mode) { A.mode = c.state.mode; modeChanged(); }
      const an = cur.anim, M = REDUCE ? .25 : 1, v = (c.snap && c.snap.values) || [], aro = (v[22] == null ? 50 : v[22]) / 100;
      const tempo = clamp(.5 + an.rot * .5, .5, 1.6);
      A.time += dt;
      if (c.state.auto && !dragging && !c.state.freeze && an.rot !== 1) { const sp = (.25 + aro * 1.4) * (REDUCE ? .2 : 1); c.state.ry += .0016 * sp * (an.rot - 1); c.world.rotation.y = c.state.ry; }
      const br = REDUCE ? 0 : an.breath, fl = REDUCE ? 0 : an.float;
      const bf = 1 + br * .045 * Math.sin(A.time * (1.1 + aro * 1.3) * tempo);
      const fy = fl * .17 * Math.sin(A.time * .72 * tempo + 1.3);
      const s = A.comp * bf;
      c.world.scale.setScalar(s);
      c.world.position.y = A.baseY + A.lift + fy;
      if (A.ped) {
        A.q.copy(c.world.quaternion).invert();
        A.v.set(0, -fy, 0).applyQuaternion(A.q).divideScalar(s);
        A.ped.g.position.set(A.v.x, A.v.y + A.pedTop / bf, A.v.z);
        A.ped.g.scale.setScalar(1 / bf);
        if (A.ped.tick) A.ped.tick(A.time * M);
      }
      A.pt += dt * an.ptc * M;
      if (A.ptc) A.ptc.tick(A.pt);
      if (c.dust && c.dust.material.uniforms && c.dust.material.uniforms.uSpeed && an.ptc !== 1) { A.dustSave = c.dust.material.uniforms.uSpeed.value; c.dust.material.uniforms.uSpeed.value *= an.ptc; } else A.dustSave = null;
      if (A.opMul !== 1) A.mb.forEach((b, m) => { m.__atlO = m.opacity; m.opacity = Math.min(1, m.opacity * A.opMul); });
      A.save.length = 0; A.pos.length = 0; A.em.length = 0;
      const items = c.items, edge = A.edge, mor = REDUCE ? 0 : an.morph, bo = an.bounce;
      if (A.hall === 'midnight') {
        items.forEach((it, i) => {
          // 位置與縮放每一幀都由展館重算，這裡直接疊上去即可
          if (mor > 0 && it.target) it.obj.position.addScaledVector(it.target, Math.sin(A.time * 1.25 * tempo + (it.wob || 0) * 3) * mor * .16);
          if (bo !== 1) { const p = c.state.pulse[i] || 0; if (p > .002) it.obj.scale.setScalar(1 + .25 * p * bo * Math.cos((1 - p) * Math.max(0, bo - 1) * 14)); }
          if (edge != null && it.edges && !c.state.xray) { const m = it.edges.material; A.save.push(m, m.opacity); m.opacity = Math.max(m.opacity, edge * .75); }
        });
      } else if (A.hall === 'sculpture') {
        const em = (edge != null ? edge * 2 : 1) * (isLight() ? 1.7 : 1);
        items.forEach((it, i) => {
          if (it.edges && em !== 1) { const m = it.edges.material; A.save.push(m, m.opacity); m.opacity = Math.min(1, m.opacity * em); }
          if ((mor > 0 || bo > 1) && it.obj) {
            const p = c.state.pulse[i] || 0;
            A.pos.push(it.obj, it.obj.position.x, it.obj.position.y);
            it.obj.position.x += mor * .07 * Math.sin(A.time * .9 * tempo + i * .8);
            it.obj.position.y += mor * .05 * Math.sin(A.time * 1.4 * tempo + i * .55) + (bo > 1 ? (bo - 1) * .16 * p * Math.abs(Math.sin((1 - p) * 11)) : 0);
          }
          if (bo !== 1 && it.mats && it.mats[0].emissive) it.mats[0].emissive.multiplyScalar(bo);
        });
      }
      // 玻璃館：燈色以低比例混進晶體與核心的自發光（渲染完還原）
      if (A.glassy && A.tint) {
        const k = A.tintK;
        A.mb.forEach((b, m) => { if (m.emissive) { A.em.push(m, m.emissive.r, m.emissive.g, m.emissive.b, m.emissiveIntensity); m.emissive.lerp(A.tint, .5); m.emissiveIntensity += .14 * k * A.tintS; } });
        if (A.core) { const m = A.core.material; A.em.push(m, m.emissive.r, m.emissive.g, m.emissive.b, m.emissiveIntensity); m.emissive.lerp(A.tint, .7); m.emissiveIntensity *= .8 + .4 * k; }
      }
      if (!A.capturing) {
        if (Math.abs(c.cam.fov - A.fov) > .02) { c.cam.fov += (A.fov - c.cam.fov) * (REDUCE ? 1 : .16); c.cam.updateProjectionMatrix(); }
        const f = REDUCE ? 1 : .14;
        A.vx = Math.abs(A.tvx - A.vx) < .3 ? A.tvx : A.vx + (A.tvx - A.vx) * f;
        A.vy = Math.abs(A.tvy - A.vy) < .3 ? A.tvy : A.vy + (A.tvy - A.vy) * f;
        const W = c.el.clientWidth, H = c.el.clientHeight;
        if (A.vx || A.vy) { if (W && H && (W !== A.vw || H !== A.vh || A.vx !== A.lvx || A.vy !== A.lvy)) { c.cam.setViewOffset(W, H, -A.vx, -A.vy, W, H); A.vw = W; A.vh = H; A.lvx = A.vx; A.lvy = A.vy; } }
        else if (c.cam.view && c.cam.view.enabled) { c.cam.clearViewOffset(); A.lvx = A.lvy = 0; }
      }
      c.scene.updateMatrixWorld();
      if (orbitNodes.length && !A.capturing && (++A.orbitT & 1)) trackGuides();
    } catch (e) { if (!A.err) { A.err = 1; console.warn('[atelier] tick', e); } }
  }
  function after() {
    if (!A) return;
    if (A.opMul !== 1) A.mb.forEach((b, m) => { if (m.__atlO != null) { m.opacity = m.__atlO; m.__atlO = null; } });
    if (A.dustSave != null && A.c.dust) { A.c.dust.material.uniforms.uSpeed.value = A.dustSave; A.dustSave = null; }
    const S = A.save, P = A.pos, E = A.em;
    for (let i = 0; i < S.length; i += 2) S[i].opacity = S[i + 1];
    for (let i = 0; i < P.length; i += 3) { P[i].position.x = P[i + 1]; P[i].position.y = P[i + 2]; }
    for (let i = 0; i < E.length; i += 5) { E[i].emissive.setRGB(E[i + 1], E[i + 2], E[i + 3]); E[i].emissiveIntensity = E[i + 4]; }
    S.length = 0; P.length = 0; E.length = 0;
  }

  // ================= DOM：背景、排版 =================
  let fxEl = null, guideEl = null, fxKey = '', spillEl = null;
  if (LOW) root.setAttribute('data-atl-low', '1');
  function applyBg() {
    const B = BBY[cur.bg] || BGS[0];
    root.setAttribute('data-atl-bg', B.k);
    root.setAttribute('data-atl-tone', isLight() ? 'light' : 'dark');
    const bg = root.querySelector('.ig-bg');
    if (!fxEl) { fxEl = document.createElement('div'); fxEl.className = 'atl-bgfx'; fxEl.setAttribute('aria-hidden', 'true'); if (bg) bg.insertAdjacentElement('afterend', fxEl); else root.prepend(fxEl); }
    const key = B.k + (B.k === 'studio' ? cur.studio : '');
    if (key !== fxKey) { fxKey = key; fxEl.innerHTML = B.k === 'factory' ? '' : FX[B.k]('fx', 'live'); prepRoom(); }
    if (bg) bg.style.background = B.k === 'studio' ? studioCss(cur.studio) : '';
    applyEnv(); paintSpill();
    if (A && (A.ped || A.ptc)) { buildPed(); buildPtc(); }
  }
  function studioCss(c) { return 'radial-gradient(110% 62% at 50% 40%, ' + mix(c, '#FFFFFF', .16) + ' 0%, ' + c + ' 56%, ' + mix(c, '#000000', .42) + ' 100%)'; }
  // 燈光灑在展廳牆面上的柔光（光影預設在背景上也看得出來；淺色展廳用相乘，像色光照在白牆上）
  function rgba(h, a) { const c = hex2rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (+a).toFixed(3) + ')'; }
  function spillSpec() {
    if (!lampsLit()) return [];
    return cur.light.lamps.map((lp, i) => {
      if (!lp.on || lp.i <= .02) return null;
      const a = lp.az * D2R;
      return { x: 50 + Math.sin(a) * 36, y: 35 - (lp.el / 90) * 17 + (Math.cos(a) < 0 ? -5 : 3), rx: 40 + lp.i * 9, ry: 26 + lp.i * 6, col: lampHex(lp), a: clamp([.12, .085, .06][i] * lp.i, 0, .2) };
    }).filter(Boolean);
  }
  function paintSpill() {
    if (!fxEl) return;
    if (!spillEl) { spillEl = document.createElement('div'); spillEl.className = 'atl-spill'; spillEl.setAttribute('aria-hidden', 'true'); fxEl.insertAdjacentElement('afterend', spillEl); }
    const sp = spillSpec(), light = isLight();
    spillEl.classList.toggle('light', light);
    spillEl.style.background = sp.length ? sp.map((s) => 'radial-gradient(' + s.rx.toFixed(0) + '% ' + s.ry.toFixed(0) + '% at ' + s.x.toFixed(1) + '% ' + s.y.toFixed(1) + '%, ' + rgba(light ? mix(s.col, '#FFFFFF', .2) : s.col, light ? s.a * 1.3 : s.a) + ' 0%, ' + rgba(s.col, 0) + ' 100%)').join(',') : 'none';
  }
  function applyLayout() {
    const y = cur.lay;
    root.setAttribute('data-atl-lay', y.mode); root.setAttribute('data-atl-title', y.title); root.setAttribute('data-atl-cap', y.cap); root.setAttribute('data-atl-guide', y.guide);
    root.setAttribute('data-atl-nf', y.nfont); root.setAttribute('data-atl-dens', y.dens);
    const st = root.style;
    st.setProperty('--atl-fs', { s: .88, m: 1, l: 1.16 }[y.size]);
    st.setProperty('--atl-tf', { serif: 'var(--serif)', sans: 'var(--sans)', latin: 'var(--latin), var(--serif)' }[y.tfont]);
    st.setProperty('--atl-nf', { mono: 'var(--mono)', latin: 'var(--latin), var(--serif)', sans: '"WarmthSans", var(--sans)' }[y.nfont]);
    st.setProperty('--atl-sf', { mono: 'var(--mono)', latin: 'var(--latin), var(--serif)', sans: 'var(--sans)' }[y.sfont]);
    st.setProperty('--atl-tr', { tight: '-.03em', normal: '0em', wide: '.09em' }[y.track]);
    st.setProperty('--atl-lh', { tight: .86, normal: 1, loose: 1.24 }[y.lead]);
    const ink = INKS.find((x) => x[0] === y.ink);
    if (ink && ink[2]) st.setProperty('--atl-ink', ink[2]); else st.removeProperty('--atl-ink');
    orbit(); compose();
  }
  // 環繞式：數值節點排在作品四周，引導線指向對應的晶簇／切層（跟著作品轉動）
  let orbitNodes = [], tmpV = null, tmpC = null;
  const NODE_R = { compact: 37, standard: 41, airy: 46 };
  function orbit() {
    const box = document.getElementById('igvals'); if (!box) return;
    const vals = [...box.querySelectorAll('.ig-val')];
    if (!guideEl) { guideEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); guideEl.setAttribute('class', 'atl-guides'); guideEl.setAttribute('aria-hidden', 'true'); box.insertAdjacentElement('beforebegin', guideEl); }
    orbitNodes = [];
    if (cur.lay.mode !== 'orbit') { vals.forEach((v) => { v.style.left = ''; v.style.top = ''; }); guideEl.innerHTML = ''; return; }
    const W = 390, H = 590, cx = W / 2, cy = H / 2 + 6, rx = 148, ry = 212, n = vals.length, nr = NODE_R[cur.lay.dens] || 41;
    const start = n === 4 ? -135 : -90;
    // 避開左上的角色名牌（含 SIMULATED 標籤）：量實際大小，撞到就往右讓
    const cap = document.getElementById('igcap'), capR = cap && cap.offsetWidth ? cap.offsetLeft + cap.offsetWidth + 8 : 0, capB = cap && cap.offsetHeight ? cap.offsetTop + cap.offsetHeight + 6 - 64 : 0;
    let lines = '';
    vals.forEach((el, k) => {
      const a = (start + k * 360 / n) * D2R;
      let x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      if (capR && x - nr < capR && y - nr < capB) { if (x < capR) y = capB + nr + 2; else x = Math.min(W - nr - 4, capR + nr); }
      el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px';
      const dx = cx - x, dy = cy - y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const r2 = clamp(L - 66, 70, 116), x1 = x + ux * (nr + 4), y1 = y + uy * (nr + 4), x2 = cx - ux * r2, y2 = cy - uy * r2;
      const col = el.style.getPropertyValue('--c') || '#fff';
      lines += '<line x1="' + x1.toFixed(1) + '" y1="' + (y1 + 64).toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + (y2 + 64).toFixed(1) + '" stroke="' + col + '"/><circle cx="' + x2.toFixed(1) + '" cy="' + (y2 + 64).toFixed(1) + '" r="2" fill="' + col + '"/>';
      orbitNodes.push({ i: +el.getAttribute('data-v'), x, y: y + 64, r: nr });
    });
    guideEl.innerHTML = lines;
    const ls = guideEl.querySelectorAll('line'), ds = guideEl.querySelectorAll('circle');
    orbitNodes.forEach((o, k) => { o.line = ls[k]; o.dot = ds[k]; });
  }
  function trackGuides() {
    if (!A || !T || cur.lay.mode !== 'orbit' || A.mode !== 'whole' || editing()) return;
    const c = A.c, W = c.el.clientWidth, H = c.el.clientHeight, top = c.el.offsetTop;
    if (!W || !H) return;
    if (!tmpV) { tmpV = new T.Vector3(); tmpC = new T.Vector3(); }
    tmpC.set(0, 0, 0).applyMatrix4(c.world.matrixWorld).project(c.cam);
    orbitNodes.forEach((o) => {
      const it = c.items[o.i]; if (!it || !o.line) return;
      if (A.hall === 'midnight' && it.target) tmpV.copy(it.target).multiplyScalar(.32 + (it.off || 0) + (it.len || 1) * .62).applyMatrix4(c.world.matrixWorld);
      else if (it.mesh) tmpV.set(o.x < 195 ? -.5 : .5, 0, 0).applyMatrix4(it.mesh.matrixWorld);
      else return;
      const z = tmpV.project(c.cam).z;
      const sx = (tmpV.x * .5 + .5) * W, sy = (-tmpV.y * .5 + .5) * H + top;
      const dx = sx - o.x, dy = sy - o.y, L = Math.hypot(dx, dy);
      if (L < o.r + 18) { o.line.style.display = o.dot.style.display = 'none'; return; }
      const ux = dx / L, uy = dy / L;
      o.line.style.display = o.dot.style.display = '';
      o.line.setAttribute('x1', (o.x + ux * (o.r + 4)).toFixed(1)); o.line.setAttribute('y1', (o.y + uy * (o.r + 4)).toFixed(1));
      o.line.setAttribute('x2', (sx - ux * 5).toFixed(1)); o.line.setAttribute('y2', (sy - uy * 5).toFixed(1));
      o.dot.setAttribute('cx', (sx - ux * 3).toFixed(1)); o.dot.setAttribute('cy', (sy - uy * 3).toFixed(1));
      // 轉到作品後面的那一側：線變淡
      const d = z > tmpC.z ? '.35' : '1';
      if (o.d !== d) { o.d = d; o.line.style.setProperty('--d', d); o.dot.style.opacity = d; }
    });
  }
  const valsBox = document.getElementById('igvals');
  if (valsBox && window.MutationObserver) new MutationObserver(() => { if (cur.lay.mode === 'orbit') orbit(); }).observe(valsBox, { childList: true });
  if (window.MutationObserver) new MutationObserver(() => { compose(); }).observe(sheetWrap, { childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });

  // ================= 背景細節圖層（SVG） =================
  function starsSvg(p, n, seed, y0, y1, big) {
    const R = rng(seed); let s = '';
    for (let i = 0; i < n; i++) { const x = R() * 390, y = y0 + R() * (y1 - y0), r = .35 + Math.pow(R(), 3) * 1.3, o = .25 + R() * .7; s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r.toFixed(2) + '" fill="#fff" opacity="' + o.toFixed(2) + '"/>'; }
    for (let i = 0; i < (big || 0); i++) { const x = R() * 390, y = y0 + R() * (y1 - y0) * .8, z = 3 + R() * 4; s += '<path d="M' + x + ' ' + (y - z) + 'L' + (x + .7) + ' ' + (y - .7) + 'L' + (x + z) + ' ' + y + 'L' + (x + .7) + ' ' + (y + .7) + 'L' + x + ' ' + (y + z) + 'L' + (x - .7) + ' ' + (y + .7) + 'L' + (x - z) + ' ' + y + 'L' + (x - .7) + ' ' + (y - .7) + 'Z" fill="#fff" opacity=".8"/>'; }
    return s;
  }
  // 會閃的星星另外放成小元素（只動 opacity，交給合成器，不會整張背景重畫）
  function twinkles(n, seed, y0, y1) {
    const R = rng(seed); let s = '';
    for (let i = 0; i < n; i++) s += '<i class="atl-star" style="left:' + (R() * 100).toFixed(1) + '%;top:' + (y0 + R() * (y1 - y0)).toFixed(0) + 'px;--s:' + (1.4 + R() * 1.6).toFixed(1) + 'px;animation-delay:-' + (R() * 6).toFixed(1) + 's;animation-duration:' + (3.5 + R() * 3).toFixed(1) + 's"></i>';
    return s;
  }
  const svgOpen = '<svg class="atl-fxsvg" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">';
  let fxSeq = 0;
  const FX = {
    arches(p) {
      const id = p + (++fxSeq);
      let fl = ''; for (let i = -6; i <= 6; i++) fl += 'M' + (195 + i * 22) + ' 540L' + (195 + i * 120) + ' 844';
      return svgOpen + '<defs><radialGradient id="' + id + 'n" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#4C3E2B"/><stop offset=".6" stop-color="#21190F"/><stop offset="1" stop-color="#120E09"/></radialGradient>' +
        '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2C2319"/><stop offset="1" stop-color="#080605"/></linearGradient>' +
        '<radialGradient id="' + id + 'l" cx=".5" cy=".05" r=".75"><stop offset="0" stop-color="#F4DDBA" stop-opacity=".3"/><stop offset="1" stop-color="#F4DDBA" stop-opacity="0"/></radialGradient></defs>' +
        '<path d="M80 540V300a115 115 0 0 1 230 0V540Z" fill="url(#' + id + 'n)"/>' +
        '<path d="M126 540V326a69 69 0 0 1 138 0V540Z" fill="#2E2419" opacity=".75"/><path d="M126 540V326a69 69 0 0 1 138 0V540" fill="none" stroke="#E8D1A4" stroke-opacity=".12"/>' +
        '<path d="M156 540V350a39 39 0 0 1 78 0V540Z" fill="#3D3021" opacity=".6"/>' +
        '<path d="M80 540V300a115 115 0 0 1 230 0V540" fill="none" stroke="#E8D1A4" stroke-opacity=".26" stroke-width="1.2"/><path d="M64 540V300a131 131 0 0 1 262 0V540" fill="none" stroke="#E8D1A4" stroke-opacity=".1"/>' +
        '<path d="M186 166h18l-3 22h-12z" fill="#E8D1A4" fill-opacity=".16"/>' +
        '<g fill="#E8D1A4" fill-opacity=".05"><rect x="14" y="150" width="34" height="390"/><rect x="342" y="150" width="34" height="390"/></g>' +
        '<g stroke="#E8D1A4" stroke-opacity=".09"><path d="M22 158v376M31 158v376M40 158v376M350 158v376M359 158v376M368 158v376"/></g>' +
        '<path d="M6 150h50M334 150h50M0 120h390M0 126h390" stroke="#E8D1A4" stroke-opacity=".13"/>' +
        '<rect width="390" height="540" fill="url(#' + id + 'l)"/>' +
        '<rect y="540" width="390" height="304" fill="url(#' + id + 'f)"/><path d="M0 540H390" stroke="#E8D1A4" stroke-opacity=".2"/>' +
        '<path d="' + fl + 'M0 580H390M0 640H390M0 735H390" stroke="#E8D1A4" stroke-opacity=".05"/>' +
        '<ellipse cx="195" cy="600" rx="150" ry="26" fill="#F4DDBA" opacity=".05"/></svg>';
    },
    void(p) {
      const id = p + (++fxSeq);
      return svgOpen + '<defs><radialGradient id="' + id + 'g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="' + id + 'h" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
        '<ellipse cx="195" cy="555" rx="230" ry="44" fill="url(#' + id + 'g)"/><rect x="0" y="554" width="390" height="1" fill="url(#' + id + 'h)"/>' +
        '<ellipse cx="195" cy="300" rx="190" ry="250" fill="url(#' + id + 'g)" opacity=".5"/></svg>';
    },
    whitebox(p, mode) {
      const id = p + (++fxSeq), still = mode === 'still';
      // 天花軌道藏在頂列後方（y≈60），只留兩盞避開左上名牌的軌道燈，光錐斜斜打向作品
      let cones = '';
      [[172, 166], [252, 222], [318, 256]].forEach((f, k) => {
        const x = f[0], bx = f[1], w = 72 - k * 6;
        cones += '<path d="M' + (x - 5) + ' 74L' + (bx - w) + ' 520H' + (bx + w) + 'L' + (x + 5) + ' 74Z" fill="url(#' + id + 'c)" opacity="' + (k === 2 ? .55 : .9) + '"/>' +
          (still ? '' : '<path d="M' + (x - 1) + ' 61h2v4h-2z" fill="#2A2C31" opacity=".6"/><rect x="' + (x - 5) + '" y="64" width="10" height="11" rx="2.5" fill="#2A2C31" opacity=".72" transform="rotate(' + ((bx - x) / 6).toFixed(1) + ' ' + x + ' 64)"/>');
      });
      return svgOpen + '<defs><linearGradient id="' + id + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF7" stop-opacity=".9"/><stop offset="1" stop-color="#FFFDF7" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D7D2C9"/><stop offset="1" stop-color="#C7C1B6"/></linearGradient>' +
        '<linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".07"/></linearGradient>' +
        '<radialGradient id="' + id + 'o" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>' +
        (still ? '' : '<rect x="140" y="61" width="250" height="1" fill="#2A2C31" opacity=".2"/>') + cones +
        '<rect y="470" width="390" height="50" fill="url(#' + id + 's)"/><rect y="512" width="390" height="8" fill="#E4E0D8"/>' +
        '<rect y="520" width="390" height="324" fill="url(#' + id + 'f)"/><path d="M0 520H390" stroke="#000" stroke-opacity=".08"/>' +
        '<ellipse cx="195" cy="566" rx="150" ry="22" fill="url(#' + id + 'o)"/></svg>';
    },
    pool(p, mode) {
      const id = p + (++fxSeq);
      let sh = ''; const R = rng(5);
      for (let i = 0; i < 30; i++) { const y = 478 + Math.pow(i, 1.45) * 4.6, w = 10 + i * 4.2 + R() * 18; sh += '<rect x="' + (195 - w / 2 + (R() - .5) * 20).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (1 + i * .05).toFixed(2) + '" rx="1" fill="#E2EFFF" opacity="' + (.18 - i * .0045).toFixed(3) + '"/>'; }
      return svgOpen + '<defs><linearGradient id="' + id + 'w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#10203B"/><stop offset="1" stop-color="#03070F"/></linearGradient>' +
        '<radialGradient id="' + id + 'm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#E2EFFF" stop-opacity=".35"/><stop offset="1" stop-color="#E2EFFF" stop-opacity="0"/></radialGradient></defs>' +
        starsSvg(p, 40, 21, 80, 440) +
        '<circle cx="300" cy="150" r="70" fill="url(#' + id + 'm)"/><circle cx="300" cy="150" r="15" fill="#EAF2FF" opacity=".55"/>' +
        '<path d="M0 470 C60 462 110 466 160 460 S260 458 300 464 390 462 390 462V472H0Z" fill="#050A14" opacity=".9"/>' +
        '<rect y="471" width="390" height="373" fill="url(#' + id + 'w)"/><path d="M0 471H390" stroke="#CBD5E5" stroke-opacity=".22"/>' + sh +
        '<g fill="none" stroke="#CBD5E5" stroke-opacity=".08"><ellipse cx="195" cy="600" rx="70" ry="9"/><ellipse cx="195" cy="600" rx="140" ry="18"/><ellipse cx="195" cy="600" rx="210" ry="28"/></g></svg>' + (mode === 'live' && !LOW ? twinkles(8, 31, 80, 430) : '');
    },
    starry(p, mode) {
      const id = p + (++fxSeq);
      return svgOpen + '<defs><radialGradient id="' + id + 'm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#9EB4E6" stop-opacity=".26"/><stop offset=".5" stop-color="#6F86C2" stop-opacity=".1"/><stop offset="1" stop-color="#6F86C2" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + id + 'd" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#04070F" stop-opacity=".5"/><stop offset="1" stop-color="#04070F" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="' + id + 'h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#42699D" stop-opacity="0"/><stop offset="1" stop-color="#42699D" stop-opacity=".28"/></linearGradient></defs>' +
        '<g transform="rotate(-28 195 330)"><ellipse cx="195" cy="330" rx="460" ry="90" fill="url(#' + id + 'm)"/><ellipse cx="215" cy="336" rx="300" ry="18" fill="url(#' + id + 'd)"/></g>' +
        starsSvg(p, 170, 9, 0, 844, 7) + '<rect y="620" width="390" height="224" fill="url(#' + id + 'h)"/></svg>' + (mode === 'live' && !LOW ? twinkles(16, 17, 40, 500) : '');
    },
    greenhouse(p) {
      const id = p + (++fxSeq);
      const arcY = (x) => 250 - Math.sqrt(Math.max(0, 155 * 155 - (x - 195) * (x - 195)));
      let mull = ''; [118, 195, 272].forEach((x) => { mull += 'M' + x + ' 600V' + arcY(x).toFixed(1); });
      let spokes = ''; for (let i = 1; i < 8; i++) { const a = Math.PI + i * Math.PI / 8; spokes += 'M195 250L' + (195 + Math.cos(a) * 155).toFixed(1) + ' ' + (250 + Math.sin(a) * 155).toFixed(1); }
      const leaf = (x, y, r, s, f) => '<path transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(' + s + ')" d="M0 0C14 -18 40 -22 64 -6C40 6 14 10 0 0Z" fill="' + f + '"/>';
      let L = ''; const R = rng(4);
      for (let i = 0; i < 16; i++) L += leaf(-10 + R() * 70, 620 + R() * 240, -80 + R() * 70, .9 + R() * .9, i % 3 ? '#0D1912' : '#163024');
      for (let i = 0; i < 16; i++) L += leaf(400 - R() * 70, 620 + R() * 240, -170 + R() * 70, .9 + R() * .9, i % 3 ? '#0D1912' : '#163024');
      let vine = '<path d="M0 90C40 120 52 170 44 230S70 320 60 360" fill="none" stroke="#2B4A39" stroke-width="1.4" opacity=".8"/>';
      for (let i = 0; i < 9; i++) vine += leaf(44 + Math.sin(i) * 12, 110 + i * 28, (i % 2 ? 20 : 150), .32, '#24402F');
      return svgOpen + '<defs><radialGradient id="' + id + 'l" cx=".5" cy=".2" r=".7"><stop offset="0" stop-color="#F4DDBA" stop-opacity=".2"/><stop offset="1" stop-color="#F4DDBA" stop-opacity="0"/></radialGradient></defs>' +
        '<rect width="390" height="844" fill="url(#' + id + 'l)"/>' +
        '<path d="M40 600V250a155 155 0 0 1 310 0V600Z" fill="#A7C7AC" fill-opacity=".045"/>' +
        '<g fill="none" stroke="#CFE3C8" stroke-opacity=".2"><path d="M40 600V250a155 155 0 0 1 310 0V600" stroke-width="2"/><path d="' + mull + 'M40 380H350M40 490H350' + spokes + '"/><circle cx="195" cy="250" r="30"/><circle cx="195" cy="250" r="12"/></g>' +
        '<path d="M0 600H390V844H0Z" fill="#0A110D" opacity=".6"/><path d="M0 600H390" stroke="#CFE3C8" stroke-opacity=".12"/>' + vine + L + '</svg>';
    },
    stone(p, mode) {
      const thumb = mode === 'thumb';
      const id = p + (++fxSeq), R = rng(12);
      let b = '';
      for (let y = 0, row = 0; y < 540; y += 48, row++) {
        let x = -(R() * 60);
        while (x < 390) { const w = 70 + R() * 70, sh = (R() - .5) * .05; b += '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + (w - 2).toFixed(1) + '" height="46" fill="' + (sh > 0 ? '#FFF4E4' : '#000') + '" fill-opacity="' + Math.abs(sh).toFixed(3) + '"/>'; x += w; }
      }
      let joints = ''; for (let y = 46; y < 540; y += 48) joints += 'M0 ' + y + 'H390';
      let fl = ''; for (let i = -5; i <= 5; i++) fl += 'M' + (195 + i * 40) + ' 540L' + (195 + i * 150) + ' 844';
      return svgOpen + '<defs><radialGradient id="' + id + 'l" cx=".5" cy=".12" r=".62"><stop offset="0" stop-color="#F7E8D0" stop-opacity=".26"/><stop offset="1" stop-color="#F7E8D0" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A2724"/><stop offset="1" stop-color="#0F0E0D"/></linearGradient>' +
        (thumb ? '' : '<filter id="' + id + 'n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .47  0 0 0 0 .43  0 0 0 .5 0"/></filter>') + '</defs>' +
        b + '<path d="' + joints + '" stroke="#0E0D0B" stroke-opacity=".55" stroke-width="2"/>' +
        (thumb ? '' : '<rect width="390" height="844" filter="url(#' + id + 'n)" opacity=".22"/>') +
        '<rect width="390" height="540" fill="url(#' + id + 'l)"/>' +
        '<rect y="540" width="390" height="304" fill="url(#' + id + 'f)"/><path d="M0 540H390" stroke="#E4D4B9" stroke-opacity=".14"/>' +
        '<path d="' + fl + 'M0 600H390M0 700H390" stroke="#E4D4B9" stroke-opacity=".05"/></svg>';
    },
    glass(p) {
      const id = p + (++fxSeq);
      let g = '';
      for (let i = 1; i < 4; i++) { const x = 80 + i * 57.5; g += 'M' + x + ' 170V500'; }
      for (let i = 1; i < 4; i++) { const y = 170 + i * 82.5; g += 'M80 ' + y + 'H310'; }
      for (let i = 1; i < 3; i++) { const t = i / 3; g += 'M' + (80 * t) + ' ' + (40 + 130 * t) + 'V' + (640 - 140 * t) + 'M' + (390 - 80 * t) + ' ' + (40 + 130 * t) + 'V' + (640 - 140 * t); }
      for (let i = 1; i < 4; i++) { const y = 170 + i * 82.5, k = (y - 170) / 330; g += 'M0 ' + (40 + 600 * k) + 'L80 ' + y + 'M390 ' + (40 + 600 * k) + 'L310 ' + y; }
      return svgOpen + '<defs><linearGradient id="' + id + 's" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".09"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
        '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1E2A36"/><stop offset="1" stop-color="#0B1117"/></linearGradient>' +
        '<radialGradient id="' + id + 'k" cx=".5" cy=".3" r=".6"><stop offset="0" stop-color="#E2EFFF" stop-opacity=".16"/><stop offset="1" stop-color="#E2EFFF" stop-opacity="0"/></radialGradient></defs>' +
        '<rect x="80" y="170" width="230" height="330" fill="url(#' + id + 'k)"/>' +
        '<path d="M0 640L80 500H310L390 640V844H0Z" fill="url(#' + id + 'f)"/>' +
        '<g fill="none" stroke="#E2EFFF" stroke-opacity=".2"><path d="M80 170H310V500H80ZM0 40L80 170M390 40L310 170M0 640L80 500M390 640L310 500" stroke-width="1.3"/><path d="' + g + '" stroke-opacity=".12"/></g>' +
        '<path d="M120 170L60 500H110L170 170Z M250 170L200 500H222L272 170Z" fill="url(#' + id + 's)"/>' +
        '<path d="M80 500H310" stroke="#E2EFFF" stroke-opacity=".3"/><path d="M110 560H280M60 620H330" stroke="#E2EFFF" stroke-opacity=".05"/></svg>';
    },
    fog(p, mode) {
      const id = p + (++fxSeq);
      const blobs = [[90, 220, 220, 90, .55, 'a'], [320, 380, 240, 80, .45, 'b'], [160, 560, 300, 110, .6, 'c'], [260, 690, 260, 90, .5, 'a']];
      // 效能：只有數值卡上方（y < 470）的霧會漂移；卡片、工具列底下有毛玻璃，下面的霧改成靜態，低階裝置全部靜態
      const moving = (b) => mode === 'live' && !LOW && b[1] + b[3] < 470;
      const svgBlobs = blobs.filter((b) => !moving(b)).map((b) => '<ellipse cx="' + b[0] + '" cy="' + b[1] + '" rx="' + b[2] + '" ry="' + b[3] + '" fill="url(#' + id + 'b)" opacity="' + b[4] + '"/>').join('');
      const divs = blobs.filter(moving).map((b) => '<i class="atl-mist ' + b[5] + '" style="left:' + (b[0] - b[2]) + 'px;top:' + (b[1] - b[3]) + 'px;width:' + (b[2] * 2) + 'px;height:' + (b[3] * 2) + 'px;opacity:' + b[4] + '"></i>').join('');
      return svgOpen + '<defs><radialGradient id="' + id + 'b" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#C4CBD6" stop-opacity=".55"/><stop offset=".6" stop-color="#9AA3B0" stop-opacity=".18"/><stop offset="1" stop-color="#9AA3B0" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B1F26" stop-opacity="0"/><stop offset="1" stop-color="#14171C" stop-opacity=".85"/></linearGradient></defs>' +
        svgBlobs + '<rect y="560" width="390" height="284" fill="url(#' + id + 'g)"/></svg>' + divs;
    },
    studio(p) {
      const id = p + (++fxSeq);
      return svgOpen + '<defs><linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".07"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>' +
        '<radialGradient id="' + id + 'v" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></radialGradient>' +
        '<radialGradient id="' + id + 'o" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>' +
        '<rect y="430" width="390" height="414" fill="url(#' + id + 's)"/><ellipse cx="195" cy="572" rx="160" ry="24" fill="url(#' + id + 'o)"/><rect width="390" height="844" fill="url(#' + id + 'v)"/></svg>';
    }
  };

  // ================= 匯出與收藏：把美化後的展廳一起畫進圖裡 =================
  // .ig-bg 的 CSS 漸層在畫布上的等價畫法（座標＝390×844 的手機畫面；透明色用同色 alpha 0，避免灰邊）
  const BASE = {
    arches: [['lin', [[0, '#30281E'], [.6, '#1B160F'], [1, '#0B0907']]]],
    void: [['fill', '#000000'], ['rad', .7, .42, .5, .36, [[0, '#17181C'], [.72, '#050506']]]],
    whitebox: [['lin', [[0, '#F5F3EF'], [.56, '#EFECE6'], [1, '#E7E3DC']]]],
    pool: [['lin', [[0, '#091227'], [.46, '#12223F'], [.56, '#1E3A62'], [.57, '#0A1324'], [1, '#0A1324']]], ['rad', .9, .4, .72, .16, [[0, '#1D3560'], [.7, '#1D356000']]]],
    starry: [['lin', [[0, '#0B1633'], [.55, '#070D1F'], [1, '#04070F']]], ['rad', 1.2, .6, .28, .08, [[0, '#1D3466'], [.62, '#1D346600']]]],
    greenhouse: [['lin', [[0, '#20322B'], [.6, '#15221C'], [1, '#0B120E']]], ['rad', .8, .48, .5, .3, [[0, '#2E483D'], [.72, '#2E483D00']]]],
    stone: [['lin', [[0, '#3D3833'], [.55, '#2C2925'], [1, '#171614']]]],
    glass: [['lin', [[0, '#304354'], [.55, '#1E2934'], [1, '#121A22']]], ['rad', .9, .5, .5, .3, [[0, '#4C6379'], [.72, '#4C637900']]]],
    fog: [['lin', [[0, '#4A515D'], [.58, '#30353E'], [1, '#1B1F26']]], ['rad', .8, .5, .5, .4, [[0, '#737B89'], [.72, '#737B8900']]]]
  };
  function paintBase(x, k) {
    const L = k === 'studio' ? [['rad', 1.1, .62, .5, .4, [[0, mix(cur.studio, '#FFFFFF', .16)], [.56, cur.studio], [1, mix(cur.studio, '#000000', .42)]]]] : BASE[k];
    if (!L) return;
    L.forEach((g) => {
      if (g[0] === 'fill') { x.fillStyle = g[1]; x.fillRect(-3000, -3000, 6390, 6844); return; }
      if (g[0] === 'lin') { const gr = x.createLinearGradient(0, 0, 0, 844); g[1].forEach((s) => gr.addColorStop(s[0], s[1])); x.fillStyle = gr; x.fillRect(-3000, -3000, 6390, 6844); return; }
      x.save(); x.translate(g[3] * 390, g[4] * 844); x.scale(g[1] * 390, g[2] * 844);
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, 1); g[5].forEach((s) => gr.addColorStop(s[0], s[1])); x.fillStyle = gr; x.fillRect(-60, -60, 120, 120);
      x.restore();
    });
  }
  // 細節圖層（SVG）→ 點陣圖。動態的閃爍星與霧改用靜態版本
  function fxCanvas(s) {
    const B = BBY[cur.bg];
    if (!B || B.k === 'factory' || !FX[B.k]) return Promise.resolve(null);
    const w = Math.round(390 * s), h = Math.round(844 * s);
    const svg = FX[B.k]('cap', 'still').replace('<svg class="atl-fxsvg"', '<svg width="' + w + '" height="' + h + '" fill="none" stroke="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"');
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => { try { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h); res(cv); } catch (e) { res(null); } };
      img.onerror = () => res(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  // 收藏是同步的：換背景時先把細節圖層烘好備用
  let ROOM = { key: '', cv: null };
  function prepRoom() {
    const key = cur.bg + (cur.bg === 'studio' ? cur.studio : '');
    if (ROOM.key === key) return;
    ROOM = { key, cv: null };
    if (cur.bg === 'factory') return;
    setTimeout(() => { if (ROOM.key !== key) return; fxCanvas(1.5).then((cv) => { if (ROOM.key === key) ROOM.cv = cv; }); }, 60);
  }
  // 把展廳畫在 (ox, oy)、縮放 k（1 單位＝手機畫面 1px）；展廳比圖窄時，細節圖層左右淡出到底色
  function drawRoom(x, k, ox, oy, fx, H) {
    const B = BBY[cur.bg]; if (!B || B.k === 'factory') return;
    const day = IGX.S && IGX.S.day, light = isLight();
    const filt = day ? (light ? 'brightness(1.04)' : 'brightness(1.22) saturate(1.05)') : 'none';
    x.save(); x.setTransform(k, 0, 0, k, ox, oy); x.filter = filt; paintBase(x, B.k); x.restore();
    if (fx) {
      let src = fx;
      const fadeTop = oy > .5, fadeBot = H && oy + 844 * k < H - .5;
      if (ox > .5 || fadeTop || fadeBot) {
        src = document.createElement('canvas'); src.width = fx.width; src.height = fx.height;
        const t = src.getContext('2d'); t.drawImage(fx, 0, 0); t.globalCompositeOperation = 'destination-in';
        if (ox > .5) { const g = t.createLinearGradient(0, 0, fx.width, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.17, '#000'); g.addColorStop(.83, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); t.fillStyle = g; t.fillRect(0, 0, fx.width, fx.height); }
        if (fadeTop || fadeBot) { const g = t.createLinearGradient(0, 0, 0, fx.height); g.addColorStop(0, fadeTop ? 'rgba(0,0,0,0)' : '#000'); g.addColorStop(.1, '#000'); g.addColorStop(.9, '#000'); g.addColorStop(1, fadeBot ? 'rgba(0,0,0,0)' : '#000'); t.fillStyle = g; t.fillRect(0, 0, fx.width, fx.height); }
      }
      x.save(); x.filter = filt; x.drawImage(src, ox, oy, 390 * k, 844 * k); x.restore();
    }
    const sp = spillSpec();
    if (sp.length) {
      x.save(); x.setTransform(k, 0, 0, k, ox, oy); x.globalCompositeOperation = light ? 'multiply' : 'screen';
      sp.forEach((s) => {
        x.save(); x.translate(s.x / 100 * 390, s.y / 100 * 844); x.scale(s.rx / 100 * 390, s.ry / 100 * 844);
        const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, rgba(light ? mix(s.col, '#FFFFFF', .2) : s.col, light ? s.a * 1.3 : s.a)); g.addColorStop(1, rgba(s.col, 0));
        x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
      });
      x.restore();
    }
  }
  // 截圖時用標準構圖（不帶左右版面的偏移、不帶排版的視角），渲染完立刻還原
  function withCaptureCam(fn) {
    const c = A.c, cam = c.cam, fov = cam.fov, view = cam.view && cam.view.enabled ? Object.assign({}, cam.view) : null;
    A.capturing = true;
    try { if (view) cam.clearViewOffset(); cam.fov = A.baseFov; cam.updateProjectionMatrix(); return fn(); }
    finally {
      cam.fov = fov;
      if (view) cam.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX, view.offsetY, view.width, view.height); else cam.updateProjectionMatrix();
      A.capturing = false;
    }
  }
  function render3D(w, h) {
    const c = A.c, r = c.r, cam = c.cam, el = c.el;
    const ow = el.clientWidth || 390, oh = el.clientHeight || 470, pr = r.getPixelRatio();
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    withCaptureCam(() => {
      try {
        r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
        r.render(c.scene, cam);
        out.getContext('2d').drawImage(r.domElement, 0, 0, w, h);
      } finally { r.setPixelRatio(pr); r.setSize(ow, oh, false); cam.aspect = ow / oh; }
    });
    return out;
  }
  // 和原本的 capture(w, h) 同樣構圖：作品置中、作品大小 h/470；展廳的舞台中心（y≈299）對齊圖的中心
  function composeSync(w, h) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d'), k = h / 470, ox = (w - 390 * k) / 2, oy = h / 2 - 299 * k;
    const key = cur.bg + (cur.bg === 'studio' ? cur.studio : '');
    drawRoom(x, k, ox, oy, ROOM.key === key ? ROOM.cv : null, h);
    x.drawImage(render3D(w, h), 0, 0);
    return cv.toDataURL('image/jpeg', .9);
  }
  // 匯出 PNG（換了背景展廳時由這裡處理；構圖、文字位置與展館原本的匯出一致，淺色展廳改用深色字）
  let exporting = false;
  async function exportCard() {
    if (exporting || !A) return; exporting = true;
    try {
      const q = (s) => sheetWrap.querySelector(s), S = IGX.S, HH = IGX.HBY[S.hall] || IGX.HALLS[0], DEFS = IGX.DEFS;
      const fb = q('[data-g="cap-fmt"].on'), fmt = fb ? fb.getAttribute('data-v') : 'card';
      const showName = !S.hideName && !!q('[data-g="cap-name"].on'), showVals = !!q('[data-g="cap-vals"].on');
      const size = fmt === 'wall' ? [1080, 2340] : fmt === 'square' ? [2048, 2048] : [1080, 1350];
      const W = size[0], Hh = size[1], u = W / 1080;
      const artH = Math.round(Hh * (fmt === 'wall' ? .6 : fmt === 'square' ? .7 : .66)), top = fmt === 'wall' ? Math.round(Hh * .16) : 0;
      const k = artH / 470, ox = (W - 390 * k) / 2, oy = top + artH / 2 - 299 * k;
      const fx = await fxCanvas(k);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
      const x = cv.getContext('2d'), light = isLight();
      drawRoom(x, k, ox, oy, fx, Hh);
      const art = render3D(W, artH), ax = art.getContext('2d');
      ax.globalCompositeOperation = 'destination-in';
      const mg = ax.createLinearGradient(0, 0, 0, artH); mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(.05, '#000'); mg.addColorStop(.8, '#000'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      ax.fillStyle = mg; ax.fillRect(0, 0, W, artH);
      x.drawImage(art, 0, top);
      // 文字區塊不和底部的聲明重疊（方形格式原本會擠在一起）
      const y0 = Math.min(top + artH + 40 * u, Hh - (showVals ? 330 : 200) * u);
      // 文字下方加一層柔和的底，任何展廳上都讀得清楚
      const tone = light ? '248,246,242' : '5,7,11', sg = x.createLinearGradient(0, y0 - 200 * u, 0, Hh);
      sg.addColorStop(0, 'rgba(' + tone + ',0)'); sg.addColorStop(.4, 'rgba(' + tone + ',' + (light ? .55 : .5) + ')'); sg.addColorStop(1, 'rgba(' + tone + ',' + (light ? .82 : .78) + ')');
      x.fillStyle = sg; x.fillRect(0, y0 - 200 * u, W, Hh - y0 + 200 * u);
      x.textAlign = 'left';
      x.fillStyle = light ? '#7A5C2E' : HH.sw[4]; x.font = '500 ' + Math.round(22 * u) + 'px "JetBrains Mono", monospace';
      x.fillText('INNER GALLERY · ' + HH.en.toUpperCase(), 80 * u, y0);
      x.fillStyle = light ? '#1D2027' : '#F2F4F8'; x.font = '600 ' + Math.round(52 * u) + 'px "Noto Serif TC", "Songti TC", serif';
      x.fillText(showName && S.ch ? S.ch.name + ' · ' + HH.zh : HH.zh, 80 * u, y0 + 72 * u);
      if (showVals && S.snap) {
        x.font = '500 ' + Math.round(24 * u) + 'px "JetBrains Mono", monospace';
        const vv = S.snap.values, idx = vv.map((v, i) => i).filter((i) => i < 21).sort((a, b) => vv[b] - vv[a]).slice(0, 3);
        idx.forEach((i, n) => { x.fillStyle = light ? mix(DEFS[i].c, '#000000', .42) : DEFS[i].c; x.fillText(DEFS[i].en + '  ' + (vv[i] / 100).toFixed(2), 80 * u, y0 + (130 + n * 40) * u); });
      }
      x.fillStyle = light ? 'rgba(29,32,39,.55)' : 'rgba(255,255,255,.45)'; x.font = '400 ' + Math.round(20 * u) + 'px "Noto Sans TC", sans-serif';
      x.fillText('角色模擬參數，不是心理診斷 · ' + (S.snap ? IGX.fmt(S.snap.at) : ''), 80 * u, Hh - 60 * u);
      await new Promise((res) => cv.toBlob((b) => {
        try {
          const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '心象-' + (showName && S.ch ? S.ch.name + '-' : '') + HH.zh + '.png';
          document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        } catch (e) { /* 略過 */ }
        res();
      }, 'image/png'));
      IGX.closeSheet(); toast('已匯出 ' + W + '×' + Hh + '（含美化背景）');
    } catch (e) { console.warn('[atelier] export', e); toast('匯出失敗，請再試一次'); }
    finally { exporting = false; }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-g="cap-go"]');
    if (!b || !A || cur.bg === 'factory') return;
    e.stopPropagation(); e.preventDefault(); exportCard();
  }, true);

  // ================= 小圖示 =================
  const I = (d, extra) => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (extra || '') + '>' + d + '</svg>';
  const ICON = {
    scheme: '<path d="M6.5 3.5h11v17l-5.5-3.6-5.5 3.6z"/>',
    material: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    bg: '<path d="M5 20.5V11a7 7 0 0 1 14 0v9.5"/><path d="M2.5 20.5h19M9 20.5v-6a3 3 0 0 1 6 0v6"/>',
    ped: '<ellipse cx="12" cy="8" rx="7.5" ry="2.6"/><path d="M4.5 8v7.5c0 1.5 3.4 2.6 7.5 2.6s7.5-1.1 7.5-2.6V8"/>',
    ptc: '<path d="M12 3.5l1.3 3.2 3.2 1.3-3.2 1.3L12 12.5l-1.3-3.2L7.5 8l3.2-1.3z"/><circle cx="18" cy="16" r="1.3"/><circle cx="7" cy="17.5" r="1"/><circle cx="13" cy="19.5" r=".8"/>',
    type: '<path d="M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6"/>',
    anim: '<path d="M2.5 12c2.2-5.2 4.4-5.2 6.4 0s4.2 5.2 6.2 0 4.2-5.2 6.4 0"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    share: '<path d="M12 3.5v11M7.5 8L12 3.5 16.5 8"/><path d="M5 12.5v6.5h14v-6.5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lab: '<path d="M9 3.5h6M10 3.5v6L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9.5v-6"/><path d="M7.2 15h9.6"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/>',
    import: '<path d="M12 14.5v-11M7.5 10L12 14.5 16.5 10"/><path d="M5 12.5v6.5h14v-6.5"/>'
  };
  // 展台小圖
  const PEDI = {
    factory: '<circle cx="24" cy="24" r="13" fill="none" stroke="currentColor" stroke-dasharray="2 3" opacity=".7"/><path d="M24 18.5l1.6 3.9 3.9 1.6-3.9 1.6-1.6 3.9-1.6-3.9-3.9-1.6 3.9-1.6z" fill="currentColor"/>',
    glass: '<ellipse cx="24" cy="25" rx="16" ry="4.6" fill="#DCE8F6" fill-opacity=".14" stroke="currentColor"/><path d="M8 25v3.5c0 2.6 7.2 4.6 16 4.6s16-2 16-4.6V25" fill="none" stroke="currentColor" opacity=".6"/><ellipse cx="24" cy="25" rx="9.5" ry="2.6" fill="none" stroke="currentColor" opacity=".35"/>',
    obsidian: '<path d="M12 21c0-2 5.4-3.4 12-3.4S36 19 36 21v6c0 2-5.4 3.4-12 3.4S12 29 12 27z" fill="#0B0B0E" stroke="currentColor" stroke-opacity=".5"/><path d="M8 29.5c0-2 7.2-3.6 16-3.6s16 1.6 16 3.6v3c0 2-7.2 3.6-16 3.6S8 34.5 8 32.5z" fill="#0B0B0E" stroke="currentColor" stroke-opacity=".4"/><ellipse cx="24" cy="21" rx="12" ry="3.4" fill="none" stroke="#E8D1A4" stroke-opacity=".9"/>',
    pool: '<ellipse cx="24" cy="29" rx="19" ry="5.4" fill="#0A1426" stroke="currentColor" stroke-opacity=".5"/><ellipse cx="24" cy="29" rx="11" ry="3" fill="none" stroke="currentColor" opacity=".55"/><ellipse cx="24" cy="29" rx="5" ry="1.4" fill="none" stroke="currentColor" opacity=".8"/>',
    column: '<path d="M14 15h20v3H14z" fill="#ECE7DE" fill-opacity=".9"/><path d="M16.5 18h15l-1.5 2.5h-12z" fill="#ECE7DE" fill-opacity=".7"/><path d="M18 20.5h12V42H18z" fill="#ECE7DE" fill-opacity=".55"/><path d="M20.5 21v21M24 21v21M27.5 21v21" stroke="#000" stroke-opacity=".25"/>',
    halo: '<ellipse cx="24" cy="26" rx="17" ry="5" fill="none" stroke="#E8D1A4" stroke-width="1.4"/><ellipse cx="24" cy="29" rx="12" ry="3.4" fill="none" stroke="currentColor" opacity=".7" transform="rotate(-6 24 29)"/><ellipse cx="24" cy="24" rx="20.5" ry="6" fill="none" stroke="currentColor" opacity=".35" transform="rotate(5 24 24)"/>',
    metal: '<path d="M9 24c0-2.4 6.7-4.3 15-4.3s15 1.9 15 4.3v3.5c0 2.4-6.7 4.3-15 4.3S9 29.9 9 27.5z" fill="#D2BC8E" fill-opacity=".9"/><ellipse cx="24" cy="24" rx="15" ry="4.3" fill="#EAD9B4"/><path d="M7 31c0 2.6 7.6 4.6 17 4.6s17-2 17-4.6" fill="none" stroke="#9C8660" stroke-width="2"/>',
    cube: '<path d="M24 13l13 6.5v13L24 39l-13-6.5v-13z" fill="#DCE8F6" fill-opacity=".1" stroke="currentColor"/><path d="M11 19.5l13 6.5 13-6.5M24 26v13" fill="none" stroke="currentColor" opacity=".5"/>',
    optical: '<path d="M12 9l-4 20M36 9l4 20" stroke="currentColor" opacity=".3"/><ellipse cx="24" cy="30" rx="17" ry="5" fill="#0A1222" stroke="currentColor" stroke-opacity=".6"/><ellipse cx="24" cy="30" rx="11" ry="3.2" fill="none" stroke="currentColor"/><ellipse cx="24" cy="30" rx="5" ry="1.5" fill="none" stroke="currentColor"/>',
    none: '<ellipse cx="24" cy="29" rx="16" ry="4.6" fill="none" stroke="currentColor" stroke-dasharray="2.5 3" opacity=".6"/><path d="M15 37L33 19" stroke="currentColor" opacity=".55"/>'
  };
  // 粒子小圖
  function ptcIcon(k) {
    const R = rng(k.length * 31 + 7); let s = '';
    const dots = (n, f) => { for (let i = 0; i < n; i++) s += f(6 + R() * 36, 6 + R() * 36, R()); };
    switch (k) {
      case 'factory': return PEDI.factory;
      case 'stardust': dots(26, (x, y, r) => '<circle cx="' + x + '" cy="' + y + '" r="' + (.5 + r * 1.1) + '" fill="currentColor" opacity="' + (.35 + r * .65) + '"/>'); break;
      case 'orbs': [[16, 18, 8, '#E8D1A4'], [31, 26, 10, '#95B9E7'], [21, 34, 5, '#E2EFFF']].forEach((o) => { s += '<circle cx="' + o[0] + '" cy="' + o[1] + '" r="' + o[2] + '" fill="' + o[3] + '" fill-opacity=".18" stroke="' + o[3] + '" stroke-opacity=".7"/>'; }); break;
      case 'shards': dots(9, (x, y, r) => '<path d="M' + x + ' ' + (y - 4 - r * 3) + 'l2.4 ' + (4 + r * 3) + 'L' + x + ' ' + (y + 4 + r * 3) + 'l-2.4 -' + (4 + r * 3) + 'z" fill="#DCE8F6" fill-opacity=".25" stroke="currentColor" stroke-width=".8" transform="rotate(' + (r * 60 - 30) + ' ' + x + ' ' + y + ')"/>'); break;
      case 'droplets': dots(9, (x, y, r) => '<path d="M' + x + ' ' + (y - 4 - r * 2) + 'c2.4 3 3.2 4.6 3.2 6a3.2 3.2 0 0 1-6.4 0c0-1.4.8-3 3.2-6z" fill="#D9DEE7" opacity="' + (.5 + r * .5) + '"/>'); break;
      case 'pearls': dots(10, (x, y, r) => '<circle cx="' + x + '" cy="' + y + '" r="' + (2 + r * 2) + '" fill="#F3ECE2"/><circle cx="' + (x - .8) + '" cy="' + (y - .8) + '" r="' + (.6 + r * .5) + '" fill="#fff"/>'); break;
      case 'rain': dots(16, (x, y, r) => '<path d="M' + x + ' ' + (y - 4) + 'l-1.4 ' + (6 + r * 4) + '" stroke="#BFD3EE" stroke-width="1" opacity="' + (.4 + r * .6) + '"/>'); break;
      case 'glimmer': dots(8, (x, y, r) => { const z = 2.5 + r * 3.5; return '<path d="M' + x + ' ' + (y - z) + 'L' + (x + .6) + ' ' + (y - .6) + 'L' + (x + z) + ' ' + y + 'L' + (x + .6) + ' ' + (y + .6) + 'L' + x + ' ' + (y + z) + 'L' + (x - .6) + ' ' + (y + .6) + 'L' + (x - z) + ' ' + y + 'L' + (x - .6) + ' ' + (y - .6) + 'Z" fill="#F4E8C8"/>'; }); break;
      case 'petals': dots(8, (x, y, r) => '<path d="M' + x + ' ' + (y + 4) + 'c3-2 3.4-6 0-9-3.4 3-3 7 0 9z" fill="#F0BFCB" opacity="' + (.6 + r * .4) + '" transform="rotate(' + (r * 140 - 70) + ' ' + x + ' ' + y + ')"/>'); break;
      case 'goldleaf': dots(9, (x, y, r) => '<rect x="' + (x - 2.5) + '" y="' + (y - 2) + '" width="' + (4 + r * 3) + '" height="' + (3 + r * 2) + '" fill="#D8B46A" opacity="' + (.6 + r * .4) + '" transform="rotate(' + (r * 90) + ' ' + x + ' ' + y + ')"/>'); break;
      case 'mist': s = '<ellipse cx="18" cy="20" rx="14" ry="6" fill="currentColor" opacity=".18"/><ellipse cx="30" cy="28" rx="15" ry="6" fill="currentColor" opacity=".24"/><ellipse cx="22" cy="35" rx="16" ry="5" fill="currentColor" opacity=".14"/>'; break;
      case 'none': s = '<circle cx="24" cy="24" r="13" fill="none" stroke="currentColor" stroke-dasharray="2.5 3" opacity=".6"/><path d="M15 33L33 15" stroke="currentColor" opacity=".55"/>'; break;
    }
    return s;
  }
  // 排版小圖（手機線框）
  function layIcon(k) {
    const f = 'fill="currentColor"';
    const frame = '<rect x="13" y="3" width="22" height="42" rx="4" fill="none" stroke="currentColor" opacity=".45"/>';
    const art = (cx, cy, r) => '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M' + cx + ' ' + (cy - r * .6) + 'v' + (r * 1.2) + 'M' + (cx - r * .6) + ' ' + cy + 'h' + (r * 1.2) + '" stroke="currentColor" opacity=".6"/>';
    let s = frame;
    if (k === 'bottom') s += art(24, 16, 6) + '<rect x="16" y="29" width="4" height="6" rx="1" ' + f + ' opacity=".7"/><rect x="22" y="29" width="4" height="6" rx="1" ' + f + ' opacity=".7"/><rect x="28" y="29" width="4" height="6" rx="1" ' + f + ' opacity=".7"/><rect x="16" y="38" width="16" height="3" rx="1.5" ' + f + ' opacity=".35"/>';
    if (k === 'left') s += art(27, 21, 6) + '<rect x="15.5" y="12" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/><rect x="15.5" y="17" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/><rect x="15.5" y="22" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/><rect x="15.5" y="27" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/>';
    if (k === 'right') s += art(21, 21, 6) + '<rect x="27.5" y="12" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/><rect x="27.5" y="17" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/><rect x="27.5" y="22" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/><rect x="27.5" y="27" width="5" height="3.5" rx="1" ' + f + ' opacity=".7"/>';
    if (k === 'orbit') s += art(24, 22, 4.5) + [[24, 10], [31.5, 18], [29.5, 30], [18.5, 30], [16.5, 18]].map((p) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.6" ' + f + '/>').join('');
    if (k === 'full') s += art(24, 22, 8.5);
    return s;
  }
  function glyph(hall) {
    if (hall === 'sculpture') { let s = ''; for (let i = 0; i < 8; i++) { const w = 12 + Math.sin(i * 1.7) * 5 + 4; s += '<rect x="' + (24 - w / 2 + Math.sin(i) * 1.5).toFixed(1) + '" y="' + (12 + i * 3.2) + '" width="' + w.toFixed(1) + '" height="2.4" rx=".4" fill="#0E0E11" stroke="#D0C9BD" stroke-opacity=".5" stroke-width=".5"/>'; } return s; }
    let s = ''; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + .3, l = 7 + (i % 3) * 3.4; s += '<path d="M24 24L' + (24 + Math.cos(a) * l).toFixed(1) + ' ' + (24 + Math.sin(a) * l).toFixed(1) + '" stroke="#E2EFFF" stroke-width="' + (1.8 - (i % 3) * .3) + '" stroke-linecap="round" opacity=".85"/>'; }
    return s + '<circle cx="24" cy="24" r="2.2" fill="#fff"/>';
  }
  function thumb(bg, ped, extraCls) {
    const B = BBY[bg] || BGS[0], hall = hallNow();
    const bgStyle = B.k === 'studio' ? ' style="background:' + studioCss(cur.studio) + '"' : '';
    const fx = B.k === 'factory' ? '' : FX[B.k]('th', 'thumb');
    const pedSvg = ped && ped !== 'factory' && PEDI[ped] ? '<svg class="atl-th-ped" viewBox="0 0 48 48" aria-hidden="true">' + PEDI[ped] + '</svg>' : '';
    return '<span class="atl-th ' + (extraCls || '') + '" data-bg="' + B.k + '" data-hall="' + esc(hall) + '"' + bgStyle + '>' + fx + '<svg class="atl-th-art" viewBox="0 0 48 48" aria-hidden="true">' + glyph(hall) + '</svg>' + pedSvg + '</span>';
  }
  function matSwatch(m) {
    const c1 = mix(m.sw, '#FFFFFF', .6), c2 = m.sw, c3 = mix(m.sw, '#000000', .62);
    return '<span class="atl-sw k-' + m.kind + '" style="--c1:' + c1 + ';--c2:' + c2 + ';--c3:' + c3 + '"></span>';
  }
  function lightSwatch(x) {
    if (!x.lamps) return '<span class="atl-lsw factory"></span>';
    const pos = [['30%', '28%'], ['76%', '34%'], ['48%', '78%']];
    const g = x.lamps.map((lp, i) => lp.on ? 'radial-gradient(circle at ' + pos[i][0] + ' ' + pos[i][1] + ', ' + lampHex(lp) + ' 0%, ' + lampHex(lp) + '00 ' + (38 + lp.i * 18) + '%)' : '').filter(Boolean);
    return '<span class="atl-lsw" style="background:' + g.join(',') + ', radial-gradient(circle at 50% 50%, #1B2232, #07090E)"></span>';
  }

  // ================= 面板 =================
  ICON.back = '<path d="M14.5 5.5L8 12l6.5 6.5"/>';
  const TABS = [['scheme', '方案'], ['material', '材質'], ['light', '光影'], ['bg', '背景'], ['ped', '展台'], ['ptc', '粒子'], ['type', '排版'], ['anim', '動畫']];
  function panelEl() { return sheetWrap.hidden ? null : sheetWrap.querySelector('.atl-sheet'); }
  function openPanel(kind) {
    let sh = panelEl();
    if (!sh) { IGX.openSheet('<div></div>', kind === 'lab' ? '光影實驗室' : '美化工坊', true); sh = sheetWrap.querySelector('.ig-sheet'); sh.classList.add('atl-sheet'); }
    sh.classList.remove('peek'); sh.classList.toggle('tall', !!ui.tall);
    sh.setAttribute('data-panel', kind);
    sh.setAttribute('aria-label', kind === 'lab' ? '光影實驗室' : '美化工坊');
    wireDim(); wireSheet(sh); closePop();
    return sh;
  }
  // 標題列：拖曳把手（點一下展開／縮小，往上拖展開、往下拖收起）＋標題＋收起＋完成
  function head(k, t, extra) {
    return '<button class="atl-grab" data-atl="grow" aria-label="' + (ui.tall ? '縮小面板，作品放大' : '展開面板，看更多選項') + '"><i></i></button>' +
      '<header class="atl-head">' + (extra || '') + '<div class="atl-ttl"><b>' + t + '</b><small>' + k + '</small></div>' +
      '<button class="atl-icb" data-atl="peek" aria-label="收起面板，全畫面預覽">' + I(ICON.eye) + '</button><button class="atl-done" data-g="close">完成</button></header>';
  }
  const footNote = '<p class="atl-foot">角色模擬參數 · 不是心理診斷 · 美化只改呈現，不改數值</p>';
  const peekBar = '<button class="atl-peekbar" data-atl="unpeek" aria-label="打開面板繼續編輯">' + I(ICON.up) + '<span>繼續編輯</span><small>角色模擬參數 · 不是心理診斷</small></button>';
  function openAtelier(tab) {
    if (tab) ui.tab = tab;
    if (!TABS.some((t) => t[0] === ui.tab)) ui.tab = 'scheme';
    const sh = openPanel('atelier');
    sh.innerHTML = head('ATELIER', '美化工坊') +
      '<nav class="atl-tabs" role="tablist" aria-label="美化分類">' + TABS.map((t) => '<button class="atl-tab' + (ui.tab === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (ui.tab === t[0]) + '" data-atl="tab" data-v="' + t[0] + '">' + I(ICON[t[0]]) + '<span>' + t[1] + '</span></button>').join('') + '</nav>' +
      '<div class="atl-body" id="atlbody"></div>' + footNote + peekBar;
    renderBody(true);
    compose();
  }
  function renderBody(reset) {
    const body = document.getElementById('atlbody'); if (!body) return;
    const top = reset ? 0 : body.scrollTop;
    body.innerHTML = ({ scheme: tabScheme, material: tabMaterial, light: tabLight, bg: tabBg, ped: tabPed, ptc: tabPtc, type: tabType, anim: tabAnim }[ui.tab] || tabScheme)();
    body.scrollTop = top;
    document.querySelectorAll('.atl-tab').forEach((b) => { const on = b.getAttribute('data-v') === ui.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  }
  function refreshPanel() {
    const sh = panelEl(); if (!sh) return;
    if (sh.getAttribute('data-panel') === 'lab') renderLab(); else renderBody(false);
  }
  function sec(en, zh, note) { return '<div class="atl-sec"><small>' + en + '</small><h3>' + zh + '</h3>' + (note ? '<p>' + note + '</p>' : '') + '</div>'; }
  function tile(act, k, on, vis, zh, en, extra) {
    return '<button class="atl-tile' + (on ? ' on' : '') + (extra || '') + '" data-atl="' + act + '" data-v="' + k + '" aria-pressed="' + on + '">' + vis + '<b>' + esc(zh) + '</b>' + (en ? '<small>' + en + '</small>' : '') + '</button>';
  }
  function seg(act, key, opts, val, label) {
    return '<div class="atl-row"><span class="atl-lbl">' + label + '</span><div class="atl-seg" role="radiogroup" aria-label="' + esc(label) + '">' + opts.map((o) => '<button role="radio" aria-checked="' + (val === o[0]) + '" class="' + (val === o[0] ? 'on' : '') + '" data-atl="' + act + '" data-k="' + key + '" data-v="' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>';
  }
  function slider(act, key, label, val, min, max, step, txt, cls, en) {
    return '<label class="atl-sl' + (cls ? ' ' + cls : '') + '"><span class="atl-slh"><span>' + label + (en ? '<small>' + en + '</small>' : '') + '</span><output data-out="' + act + key + '">' + txt + '</output></span>' +
      '<input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-atl-in="' + act + '" data-k="' + key + '" style="--p:' + ((val - min) / (max - min) * 100).toFixed(1) + '%" aria-label="' + esc(label) + '"></label>';
  }
  function toggle(act, label, on, note) {
    return '<button class="atl-tog" role="switch" aria-checked="' + on + '" data-atl="' + act + '"><span class="atl-togt">' + label + (note ? '<small>' + note + '</small>' : '') + '</span><span class="atl-sw2' + (on ? ' on' : '') + '"><i></i></span></button>';
  }
  const pct = (x) => Math.round(x * 100) + '%';
  const hallZh = () => { const H = IGX.HBY && IGX.HBY[hallNow()]; return H ? H.zh : '這座展館'; };

  // ----- 方案 -----
  const ownActive = () => ui.active ? schemes().find((x) => x.id === ui.active) : null;
  function curLabel() {
    if (!ui.active) return '尚未套用方案';
    const s = ownActive() || CURATED.find((x) => x.id === ui.active);
    if (!s) return '尚未套用方案';
    return '目前套用：' + (s.name || s.zh) + (ui.dirty ? '（已調整）' : '');
  }
  function summary(d) {
    const h = hallNow(), m = matList(h).find((x) => x.k === (d.mat[h] || 'factory'));
    const parts = [m && m.k !== 'factory' ? m.zh : '', d.light.preset === 'custom' ? '自訂光影' : (d.light.preset !== 'factory' && LBY[d.light.preset] ? LBY[d.light.preset].zh : ''),
      d.bg !== 'factory' ? '背景 ' + BBY[d.bg].zh : '', d.ped !== 'factory' ? '展台 ' + PEDS.find((x) => x.k === d.ped).zh : '', d.ptc !== 'factory' ? PTCS.find((x) => x.k === d.ptc).zh : ''].filter(Boolean);
    return parts.length ? parts.join(' · ') : '展館原廠樣式';
  }
  let schemeUi = { renaming: null, confirmDel: null, importing: false };
  const okThumb = (t) => typeof t === 'string' && t.length < 60000 && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(t);
  function curatedRow() {
    return '<div class="atl-cur">' + CURATED.map((c) => '<button class="atl-cc' + (ui.active === c.id ? ' on' : '') + '" data-atl="curated" data-v="' + c.id + '" aria-pressed="' + (ui.active === c.id) + '">' + thumb(c.d.bg, c.d.ped) + '<b>' + c.zh + '</b><small>' + c.en + '</small></button>').join('') + '</div>';
  }
  function tabScheme() {
    const list = schemes(), own = ownActive();
    const nowCard = '<div class="atl-now">' + thumb(cur.bg, cur.ped, 'big') + '<div class="atl-nowt"><small>NOW · 目前的樣子</small><b>' + esc(summary(cur)) + '</b><span id="atlcurnote">' + esc(curLabel()) + '</span>' +
      (own && ui.dirty ? '<button class="atl-mini pri atl-upd" data-atl="update" data-v="' + own.id + '">' + I(ICON.check) + '更新「' + esc(own.name) + '」</button>' : '') + '</div></div>';
    const saveRow = '<div class="atl-save"><input id="atlname" maxlength="24" placeholder="幫這組美化取個名字" aria-label="方案名稱" autocomplete="off"><button class="ig-btn pri" data-atl="save">存成方案</button></div>';
    const curated = sec('CURATED · 策展方案', '直接套用的展覽', '只換材質、光影、背景、展台、粒子與節奏，不動你的排版。套用後可以一鍵復原。') + curatedRow();
    let mine = sec('MY SCHEMES · 我的方案', list.length ? list.length + ' 組' : '還沒有方案', list.length ? '' : '調好喜歡的樣子後，在下面取個名字存起來，之後一鍵套用。') + saveRow;
    if (list.length) mine += '<div class="atl-schemes">' + list.map((s) => {
      const on = ui.active === s.id;
      const name = schemeUi.renaming === s.id ? '<span class="atl-ren"><input id="atlren" maxlength="24" value="' + esc(s.name) + '" aria-label="新名稱"><button class="atl-mini pri" data-atl="ren-ok" data-v="' + s.id + '">確定</button></span>' : '<b>' + esc(s.name) + '</b>';
      const del = schemeUi.confirmDel === s.id;
      return '<div class="atl-sc' + (on ? ' on' : '') + '">' +
        '<button class="atl-sc-th" data-atl="apply" data-v="' + s.id + '" aria-label="套用 ' + esc(s.name) + '">' + (okThumb(s.thumb) ? '<img src="' + s.thumb + '" alt="">' : thumb(s.data.bg, s.data.ped)) + (on ? '<span class="atl-badge">使用中</span>' : '') + '</button>' +
        '<div class="atl-sc-m">' + name + '<small>' + esc(IGX.fmt(s.at)) + '</small><p>' + esc(summary(clean(s.data))) + '</p>' +
        '<div class="atl-sc-a"><button class="atl-mini' + (on ? '' : ' pri') + '" data-atl="apply" data-v="' + s.id + '">' + (on ? '重新套用' : '套用') + '</button>' +
        '<button class="atl-ib" data-atl="ren" data-v="' + s.id + '" aria-label="改名">' + I(ICON.edit) + '</button>' +
        '<button class="atl-ib" data-atl="dup" data-v="' + s.id + '" aria-label="複製">' + I(ICON.copy) + '</button>' +
        '<button class="atl-ib" data-atl="share" data-v="' + s.id + '" aria-label="分享（匯出 JSON）">' + I(ICON.share) + '</button>' +
        '<button class="atl-ib' + (del ? ' warn' : '') + '" data-atl="del" data-v="' + s.id + '" aria-label="' + (del ? '再按一次確定刪除' : '刪除') + '">' + (del ? '<span>確定刪除</span>' : I(ICON.trash)) + '</button></div></div></div>';
    }).join('') + '</div>';
    // 沒有自己的方案時，策展方案放最上面；有方案時先看自己的
    let h = list.length ? nowCard + mine + curated : curated + nowCard + mine;
    h += '<div class="atl-acts"><button class="ig-btn" data-atl="import">' + I(ICON.import) + '匯入方案</button><button class="ig-btn" data-atl="share-cur">' + I(ICON.share) + '分享目前</button><button class="ig-btn" data-atl="reset">' + I(ICON.reset) + '恢復預設</button></div>';
    if (schemeUi.importing) h += '<div class="atl-imp"><textarea id="atlimp" rows="4" placeholder="把方案 JSON 貼在這裡，或選擇檔案" aria-label="方案 JSON"></textarea><div class="atl-imp-a"><label class="ig-btn">選擇檔案<input type="file" id="atlfile" hidden></label><button class="ig-btn pri" data-atl="import-go">匯入並套用</button></div></div>';
    h += '<p class="ig-note">分享方案只匯出美化設定（JSON），不含角色名、數值、聊天或任何私人資料。美化只改呈現，不改角色的模擬參數。</p>';
    return h;
  }
  // ----- 材質 -----
  function texSwatch(k) { return '<span class="atl-tx t-' + k + '"></span>'; }
  function tabMaterial() {
    const h = hallNow(), list = matList(h), sel = cur.mat[h] || 'factory', P = matPreset(h);
    const lightNote = isLight() ? '淺色展廳建議搭配深色材質，輪廓會更清楚（切層邊線已自動加深）。' : '';
    let s = sec('MATERIAL · 主材質', hallZh() + '的材質', ({ conservatory: '花房開放的是鑲邊金屬；玻璃的顏色仍由數值決定。', sculpture: '切層邊緣的情緒色線不會被換掉。', midnight: '每簇晶體會保留一點自己的情緒色。' }[h] || '情緒的顏色會保留一點在材質裡。') + (lightNote ? '<br>' + lightNote : ''));
    s += '<div class="atl-grid">' + list.map((m) => tile('mat', m.k, sel === m.k, matSwatch(m), m.zh, m.en)).join('') + '</div>';
    if (TEX_BY[h]) {
      const tk = texOf(h, P);
      s += sec('SURFACE · 表面紋理', '次級材質', '疊在主材質上的紋理；拉絲、顆粒、水波是表面起伏，黑色材質上也看得出來。');
      s += '<div class="atl-grid g3">' + TEXS.map((t) => tile('tex', t.k, tk === t.k, texSwatch(t.k), t.zh, t.en, ' sm')).join('') + '</div>';
    }
    s += sec('TUNE · 微調', '開放的參數', h === 'midnight' ? '折射率改變玻璃邊緣的反光強弱；粗細只改晶體的橫向比例，長度仍由數值決定。' : '每座展館只開放合理的參數。');
    s += tuneList(h).map((k) => { const v = effTune(k), d = TUNE[k]; return slider('tune', k, d.zh, v, d.min, d.max, d.step, tuneTxt(k, v), '', d.en); }).join('');
    s += '<button class="atl-link" data-atl="tune-reset">' + I(ICON.reset) + '重設微調</button>';
    return s;
  }
  // ----- 光影（簡版；細調在光影實驗室） -----
  function tabLight() {
    const L = cur.light;
    let s = sec('LIGHTING · 光影預設', '八種展覽光', '燈色會打在作品上、反映在玻璃裡，也灑在展廳牆面。套用後可以到光影實驗室拖曳燈位。');
    s += '<div class="atl-grid">' + LIGHTS.map((x) => tile('lpreset', x.k, L.preset === x.k, lightSwatch(x), x.zh, x.en)).join('') + (L.preset === 'custom' ? tile('lab', 'custom', true, lightSwatch({ lamps: L.lamps }), '自訂光影', 'CUSTOM') : '') + '</div>';
    s += '<button class="atl-cta" data-atl="lab">' + I(ICON.lab) + '<span><b>打開光影實驗室</b><small>拖曳光源盤上的燈，調方位、高度、色溫與強度</small></span></button>';
    s += sec('GLOBAL · 全局', '環境與曝光');
    s += slider('lglob', 'amb', '環境光', L.amb, 0, 3, .05, pct(L.amb), '', 'AMBIENT');
    s += slider('lglob', 'exp', '曝光', L.exp, .5, 1.8, .01, pct(L.exp), '', 'EXPOSURE');
    s += toggle('llink', '保留愉悅度色溫', L.link, '燈光的冷暖仍會跟著愉悅度微調');
    return s;
  }
  // ----- 背景 -----
  function tabBg() {
    let s = sec('BACKDROP · 背景展廳', '十種展廳', '換的是作品身後的空間與反光，不是作品本身。匯出與收藏的圖片也會帶著展廳。');
    s += '<div class="atl-grid g3">' + BGS.map((b) => tile('bg', b.k, cur.bg === b.k, thumb(b.k, null), b.zh, b.en, ' tall')).join('') + '</div>';
    if (cur.bg === 'studio') s += sec('BACKDROP COLOUR · 背景紙顏色', '攝影棚底色') + '<div class="atl-swrow">' + STUDIO.map((c) => '<button class="atl-dot' + (cur.studio === c[0] ? ' on' : '') + '" data-atl="studio" data-v="' + c[0] + '" style="--d:' + c[0] + '" aria-label="' + c[1] + '" aria-pressed="' + (cur.studio === c[0]) + '"><i></i><span>' + c[1] + '</span></button>').join('') + '</div>';
    return s;
  }
  function tabPed() {
    let s = sec('PLINTH · 展台', '九種展台', hallNow() === 'sculpture' ? '換掉雕塑原本的黑色底座。' : '作品懸浮在展台上方，台面會映出一圈柔光。');
    s += '<div class="atl-grid">' + PEDS.map((p) => tile('ped', p.k, cur.ped === p.k, '<svg class="atl-ic" viewBox="0 0 48 48" aria-hidden="true">' + PEDI[p.k] + '</svg>', p.zh, p.en)).join('') + '</div>';
    return s;
  }
  function tabPtc() {
    let s = sec('PARTICLES · 粒子', '十一種粒子', '取代展館原本的星塵。淺色展廳會自動改成柔和的香檳色光點。');
    s += '<div class="atl-grid">' + PTCS.map((p) => tile('ptc', p.k, cur.ptc === p.k, '<svg class="atl-ic" viewBox="0 0 48 48" aria-hidden="true">' + ptcIcon(p.k) + '</svg>', p.zh, p.en)).join('') + '</div>';
    s += seg('amt', 'amt', [['s', '少'], ['m', '中'], ['l', '多']], cur.amt, '粒子數量');
    s += '<p class="ig-note">粒子數量會依裝置效能自動限制，手機上維持流暢。</p>';
    return s;
  }
  function tabType() {
    const y = cur.lay;
    let s = sec('LAYOUT · 數值位置', '版面', '環繞式在「解構」時會先收起節點，讓銘牌排得開。');
    s += '<div class="atl-grid g5">' + LAYOUTS.map((l) => tile('lay', l[0], y.mode === l[0], '<svg class="atl-ic lay" viewBox="0 0 48 48" aria-hidden="true">' + layIcon(l[0]) + '</svg>', l[1], '', ' sm')).join('') + '</div>';
    s += seg('lay', 'dens', [['compact', '緊湊'], ['standard', '標準'], ['airy', '寬鬆']], y.dens, '顯示密度');
    s += sec('TYPE · 字體', '文字樣式');
    s += seg('lay', 'size', [['s', '小'], ['m', '標準'], ['l', '大']], y.size, '文字大小');
    s += seg('lay', 'tfont', [['serif', '明體'], ['sans', '黑體'], ['latin', '襯線']], y.tfont, '標題字體');
    s += seg('lay', 'nfont', [['mono', '等寬'], ['latin', '古典'], ['sans', '無襯線']], y.nfont, '數值字體');
    s += seg('lay', 'sfont', [['mono', '等寬'], ['latin', '斜襯線'], ['sans', '無襯線']], y.sfont, '英文副標');
    s += seg('lay', 'track', [['tight', '緊'], ['normal', '標準'], ['wide', '寬']], y.track, '字距');
    s += seg('lay', 'lead', [['tight', '緊'], ['normal', '標準'], ['loose', '鬆']], y.lead, '行距');
    s += '<div class="atl-row"><span class="atl-lbl">文字顏色</span><div class="atl-inks">' + INKS.map((x) => '<button class="atl-ink' + (y.ink === x[0] ? ' on' : '') + '" data-atl="lay" data-k="ink" data-v="' + x[0] + '" style="--d:' + (x[2] || 'var(--ink)') + '" aria-label="' + x[1] + '" aria-pressed="' + (y.ink === x[0]) + '"><i></i></button>').join('') + '</div></div>';
    s += sec('TITLES · 標題', '標題與名牌');
    s += seg('lay', 'title', [['full', '中英'], ['zh', '只中文'], ['en', '只英文']], y.title, '展館標題');
    s += seg('lay', 'cap', [['full', '完整'], ['compact', '精簡'], ['hide', '隱藏']], y.cap, '角色名牌');
    if (y.mode === 'orbit') s += seg('lay', 'guide', [['solid', '細線'], ['dash', '虛線'], ['none', '無']], y.guide, '引導線');
    s += '<p class="ig-note">「角色模擬參數 · 不是心理診斷」的標示在每一種版面都會保留。按右上角的眼睛可以收起面板看完整畫面。</p>';
    return s;
  }
  function tabAnim() {
    const a = cur.anim;
    let s = sec('MOTION · 展示節奏', '動畫');
    s += '<div class="atl-seg big" role="radiogroup" aria-label="展示節奏">' + Object.keys(PACES).map((k) => '<button role="radio" aria-checked="' + (a.pace === k) + '" class="' + (a.pace === k ? 'on' : '') + '" data-atl="pace" data-v="' + k + '">' + PACES[k].zh + '</button>').join('') + '</div>';
    s += toggle('auto', '自動旋轉', a.auto, '和工具列的「旋轉」同步');
    s += slider('anim', 'rot', '旋轉速度', a.rot, 0, 3, .05, pct(a.rot), '', 'ROTATION');
    s += slider('anim', 'breath', '呼吸幅度', a.breath, 0, 1, .01, pct(a.breath), '', 'BREATH');
    s += slider('anim', 'float', '浮動程度', a.float, 0, 1, .01, pct(a.float), '', 'FLOAT');
    s += slider('anim', 'morph', '形變幅度', a.morph, 0, 1, .01, pct(a.morph), '', 'MORPH');
    s += slider('anim', 'bounce', '觸摸回彈', a.bounce, 0, 2, .05, pct(a.bounce), '', 'TOUCH BOUNCE');
    s += slider('anim', 'ptc', '粒子速度', a.ptc, 0, 3, .05, pct(a.ptc), '', 'PARTICLES');
    s += '<p class="ig-note">呼吸的快慢仍跟著喚醒度。形變只是作品的展示動作，回彈是點一下晶體／切層時的彈性；都不改寫原始的模擬狀態。系統開啟「減少動態」時會自動放慢。</p>';
    return s;
  }

  // ----- 光影實驗室 -----
  function labLamps() { return cur.light.preset !== 'factory' && cur.light.lamps ? cur.light.lamps : factoryLamps(); }
  function openLab() {
    const sh = openPanel('lab');
    sh.innerHTML = head('LIGHT LAB', '光影實驗室', '<button class="atl-back" data-atl="to-atelier" aria-label="回到美化工坊">' + I(ICON.back) + '<span>工坊</span></button>') + '<div class="atl-body ll-body" id="atlbody"></div>' + footNote + peekBar;
    renderLab(true);
    compose();
  }
  // 直式短滑桿（色溫、強度），放在光源盤右邊，邊看作品邊調
  function vslider(key, label, val, min, max, txt, cls) {
    const p = clamp((val - min) / (max - min), 0, 1) * 100;
    return '<div class="ll-v' + (cls ? ' ' + cls : '') + '" role="slider" tabindex="0" aria-label="' + label + '" aria-orientation="vertical" aria-valuemin="' + min + '" aria-valuemax="' + max + '" aria-valuenow="' + val + '" aria-valuetext="' + txt + '" data-vk="' + key + '" data-min="' + min + '" data-max="' + max + '">' +
      '<span class="ll-vt"><i class="ll-vf" style="height:' + p.toFixed(1) + '%"></i><i class="ll-vh" style="bottom:' + p.toFixed(1) + '%"></i></span><b>' + txt + '</b><small>' + label + '</small></div>';
  }
  function renderLab(reset) {
    const body = document.getElementById('atlbody'); if (!body) return;
    const top = reset ? 0 : body.scrollTop;
    const L = cur.light, lamps = labLamps(), sel = clamp(ui.lamp | 0, 0, 2), lp = lamps[sel], fac = L.preset === 'factory';
    const isSpot = sel === 0 && A && A.c.lights.spot;
    let s = '<div class="ll-presets">' + LIGHTS.map((x) => '<button class="ll-pre' + (L.preset === x.k ? ' on' : '') + '" data-atl="lpreset" data-v="' + x.k + '" aria-pressed="' + (L.preset === x.k) + '">' + lightSwatch(x) + '<span>' + x.zh + '</span></button>').join('') + (L.preset === 'custom' ? '<button class="ll-pre on" data-atl="noop" aria-pressed="true">' + lightSwatch({ lamps: L.lamps }) + '<span>自訂</span></button>' : '') + '</div>';
    s += '<div class="ll-main"><div class="ll-disc" id="lldisc" role="group" aria-label="光源盤：拖曳燈點改變方位與高度">' + discSvg(lamps, sel) +
      lamps.map((l, i) => '<button class="ll-lamp' + (i === sel ? ' on' : '') + (l.on ? '' : ' off') + '" data-i="' + i + '" style="' + lampPos(l) + ';--c:' + lampHex(l) + '" aria-label="' + LAMP_NAMES[i][0] + '：拖曳或用方向鍵調整方位與高度">' + 'ABC'[i] + '</button>').join('') + '</div>';
    s += '<div class="ll-side"><div class="ll-abc" role="radiogroup" aria-label="選擇燈">' + lamps.map((l, i) => '<button class="ll-ab' + (i === sel ? ' on' : '') + (l.on ? '' : ' off') + '" role="radio" aria-checked="' + (i === sel) + '" data-atl="ll-sel" data-v="' + i + '" style="--c:' + lampHex(l) + '"><i>' + 'ABC'[i] + '</i><small>' + LAMP_NAMES[i][0] + '</small></button>').join('') + '</div>';
    s += '<div class="ll-vs' + (lp.on ? '' : ' dis') + '">' + vslider('k', '色溫', lp.k, 1800, 12000, fac ? '原廠' : lp.k + 'K', 'kelvin') + vslider('i', '強度', lp.i, 0, 2.5, fac ? '原廠' : pct(lp.i)) + '</div></div></div>';
    s += '<div class="ll-read"><p id="llread">' + readout(lp, sel) + '</p><button class="atl-sw2 mini' + (lp.on ? ' on' : '') + '" role="switch" aria-checked="' + lp.on + '" aria-label="' + LAMP_NAMES[sel][0] + '開關" data-atl="ll-on" data-v="' + sel + '"><i></i></button></div>';
    s += '<p class="ll-tip">點燈點選取、拖曳移動；長按光源盤空白處，把選取的燈放到那裡。</p>';
    s += '<div class="ll-ctl' + (lp.on ? '' : ' dis') + '">';
    s += '<div class="atl-row"><span class="atl-lbl">濾色片</span><div class="ll-gels">' + Object.keys(GELS).map((g) => '<button class="ll-gel' + (lp.gel === g && !fac ? ' on' : '') + '" data-atl="ll-gel" data-v="' + g + '" style="--d:' + (GELS[g] || 'transparent') + '" aria-label="' + GEL_ZH[g] + '" title="' + GEL_ZH[g] + '"><i></i></button>').join('') + '</div></div>';
    if (isSpot) { s += slider('lamp', 'soft', '光圈柔和', lp.soft, 0, 1, .01, pct(lp.soft), '', 'PENUMBRA'); s += slider('lamp', 'beam', '光束寬度', lp.beam, 0, 1, .01, pct(lp.beam), '', 'BEAM'); }
    s += '</div>';
    s += sec('GLOBAL · 全局', '環境與曝光');
    s += slider('lglob', 'amb', '環境光', L.amb, 0, 3, .05, pct(L.amb), '', 'AMBIENT');
    s += slider('lglob', 'exp', '曝光', L.exp, .5, 1.8, .01, pct(L.exp), '', 'EXPOSURE');
    s += toggle('llink', '保留愉悅度色溫', L.link, '燈光的冷暖仍會跟著愉悅度微調');
    s += '<div class="atl-acts"><button class="ig-btn" data-atl="lpreset" data-v="factory">' + I(ICON.reset) + '回到展館原廠光</button></div>';
    s += '<p class="ig-note">光源盤是俯視圖：中心是正上方，外圈是水平，下方是你站的位置。最多三盞燈，即時打在目前的展館；只改呈現，不改數值。</p>';
    body.innerHTML = s; body.scrollTop = top;
    wireDisc();
  }
  function readout(lp, i) { return '<b>' + LAMP_NAMES[i][0] + '</b><span>' + LAMP_NAMES[i][1] + '</span>方位 ' + Math.round(lp.az) + '° · 高度 ' + Math.round(lp.el) + '°' + (lp.on ? '' : ' · 已關閉'); }
  function lampXY(l) { const r = (90 - l.el) / 90, a = l.az * D2R; return [Math.sin(a) * r, Math.cos(a) * r]; }
  function lampPos(l) { const p = lampXY(l); return 'left:' + (50 + p[0] * 50).toFixed(2) + '%;top:' + (50 + p[1] * 50).toFixed(2) + '%'; }
  function discSvg(lamps, sel) {
    let g = '<svg class="ll-svg" viewBox="-100 -100 200 200" aria-hidden="true"><defs>';
    lamps.forEach((l, i) => { const p = lampXY(l); g += '<radialGradient id="llg' + i + '" gradientUnits="userSpaceOnUse" cx="' + (p[0] * 100).toFixed(1) + '" cy="' + (p[1] * 100).toFixed(1) + '" r="' + (70 + l.i * 30).toFixed(0) + '"><stop offset="0" stop-color="' + lampHex(l) + '" stop-opacity="' + (l.on ? .55 : 0) + '"/><stop offset="1" stop-color="' + lampHex(l) + '" stop-opacity="0"/></radialGradient>'; });
    g += '</defs><circle r="99" class="ll-base"/>' + lamps.map((l, i) => '<circle r="99" fill="url(#llg' + i + ')" style="mix-blend-mode:screen"/>').join('');
    g += '<g class="ll-grid"><circle r="33"/><circle r="66"/><circle r="99"/><path d="M-99 0H99M0 -99V99"/></g>';
    g += '<g class="ll-lab"><text x="0" y="-84">後</text><text x="0" y="92">前 · 你</text><text x="-88" y="3.5">左</text><text x="88" y="3.5">右</text><text x="5" y="-36" class="e">60°</text><text x="5" y="-69" class="e">30°</text></g>';
    lamps.forEach((l, i) => { if (!l.on) return; const p = lampXY(l); g += '<path d="M' + (p[0] * 100).toFixed(1) + ' ' + (p[1] * 100).toFixed(1) + 'L0 0" stroke="' + lampHex(l) + '" stroke-opacity="' + (i === sel ? .7 : .3) + '" stroke-dasharray="2 3"/>'; });
    g += '<g class="ll-art">' + (hallNow() === 'sculpture' ? '<rect x="-9" y="-9" width="18" height="18" rx="2" fill="#0E0E11" stroke="#D0C9BD" stroke-opacity=".7"/>' : '<path d="M0 -12L3 -3 12 0 3 3 0 12 -3 3 -12 0 -3 -3Z" fill="#E2EFFF" opacity=".9"/>') + '</g></svg>';
    return g;
  }
  function ensureCustom() {
    const L = cur.light;
    if (L.preset === 'factory' || !L.lamps) { L.lamps = factoryLamps(); }
    L.preset = 'custom';
  }
  // 光源盤：點燈點只選取（不改數值、不轉成自訂）；拖超過 4px 才移動；空白處長按才把燈放過去。
  // 盤面保留上下捲動（touch-action: pan-y），只有燈點本身是 touch-action: none。
  let discDrag = null, discHold = null;
  function wireDisc() {
    const d = document.getElementById('lldisc'); if (!d || d.__w) return; d.__w = 1;
    const at = (e) => { const r = d.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1; const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } return [x, y]; };
    const place = (e, i) => {
      const [x, y] = at(e), rr = Math.min(1, Math.hypot(x, y));
      ensureCustom();
      const lp = cur.light.lamps[i];
      lp.el = Math.round(90 * (1 - rr)); lp.az = Math.round(((Math.atan2(x, y) / D2R) + 360) % 360);
      if (!lp.on) lp.on = true;
      applyLights(); paintDisc();
    };
    const select = (i) => { if (ui.lamp === i) return; ui.lamp = i; save(); renderLab(); };
    d.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.ll-lamp');
      if (b) {
        discDrag = { i: +b.getAttribute('data-i'), id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, el: b };
        try { b.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
        e.preventDefault();
        return;
      }
      clearTimeout(discHold && discHold.t);
      const ev = { clientX: e.clientX, clientY: e.clientY };
      discHold = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t: setTimeout(() => { if (!discHold) return; place(ev, clamp(ui.lamp | 0, 0, 2)); touched(); discHold = null; renderLab(); toast('已把' + LAMP_NAMES[ui.lamp | 0][0] + '放到這裡'); }, 520) };
    });
    d.addEventListener('pointermove', (e) => {
      if (discHold && discHold.id === e.pointerId && Math.hypot(e.clientX - discHold.x0, e.clientY - discHold.y0) > 8) { clearTimeout(discHold.t); discHold = null; }
      if (!discDrag || discDrag.id !== e.pointerId) return;
      if (!discDrag.moved && Math.hypot(e.clientX - discDrag.x0, e.clientY - discDrag.y0) < 4) return;
      if (!discDrag.moved) { discDrag.moved = true; if (ui.lamp !== discDrag.i) { ui.lamp = discDrag.i; } }
      place(e, discDrag.i);
    });
    const end = (e) => {
      if (discHold && discHold.id === e.pointerId) { clearTimeout(discHold.t); discHold = null; }
      if (!discDrag || discDrag.id !== e.pointerId) return;
      const dd = discDrag; discDrag = null;
      if (dd.moved) { touched(); applyEnv(); renderLab(); } else select(dd.i);
    };
    d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
  }
  let discRaf = 0;
  function paintDisc() {
    if (discRaf) return;
    discRaf = requestAnimationFrame(() => {
      discRaf = 0;
      const d = document.getElementById('lldisc'); if (!d) return;
      const lamps = labLamps(), sel = ui.lamp;
      const svg = d.querySelector('.ll-svg'); if (svg) svg.outerHTML = discSvg(lamps, sel);
      d.querySelectorAll('.ll-lamp').forEach((b, i) => { b.setAttribute('style', lampPos(lamps[i]) + ';--c:' + lampHex(lamps[i])); b.classList.toggle('on', i === sel); b.classList.toggle('off', !lamps[i].on); });
      sheetWrap.querySelectorAll('.ll-ab').forEach((b, i) => { b.style.setProperty('--c', lampHex(lamps[i])); b.classList.toggle('off', !lamps[i].on); });
      const r = document.getElementById('llread'); if (r) r.innerHTML = readout(lamps[sel], sel);
    });
  }
  // 直式滑桿的拖曳與鍵盤
  let vDrag = null, vRaf = 0;
  function vApply(el, val) {
    const k = el.getAttribute('data-vk'), min = +el.getAttribute('data-min'), max = +el.getAttribute('data-max');
    val = clamp(val, min, max); val = k === 'k' ? Math.round(val / 50) * 50 : Math.round(val * 100) / 100;
    ensureCustom();
    const lp = cur.light.lamps[clamp(ui.lamp | 0, 0, 2)]; lp[k] = val; lp.on = true;
    const p = ((val - min) / (max - min) * 100).toFixed(1), txt = k === 'k' ? val + 'K' : pct(val);
    const f = el.querySelector('.ll-vf'), hnd = el.querySelector('.ll-vh'), b = el.querySelector('b');
    if (f) f.style.height = p + '%'; if (hnd) hnd.style.bottom = p + '%'; if (b) b.textContent = txt;
    el.setAttribute('aria-valuenow', val); el.setAttribute('aria-valuetext', txt);
    paintDisc();
    if (!vRaf) vRaf = requestAnimationFrame(() => { vRaf = 0; applyLights(); });
  }
  function vFromEvent(el, e) {
    const t = el.querySelector('.ll-vt').getBoundingClientRect(), min = +el.getAttribute('data-min'), max = +el.getAttribute('data-max');
    vApply(el, min + clamp((t.bottom - e.clientY) / t.height, 0, 1) * (max - min));
  }
  sheetWrap.addEventListener('pointerdown', (e) => {
    const v = e.target.closest && e.target.closest('.ll-v'); if (!v) return;
    vDrag = { el: v, id: e.pointerId }; try { v.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
    e.preventDefault(); vFromEvent(v, e);
  });
  sheetWrap.addEventListener('pointermove', (e) => { if (vDrag && vDrag.id === e.pointerId) vFromEvent(vDrag.el, e); });
  const vEnd = (e) => { if (vDrag && vDrag.id === e.pointerId) { vDrag = null; touched(); applyLights(); renderLab(); } };
  sheetWrap.addEventListener('pointerup', vEnd); sheetWrap.addEventListener('pointercancel', vEnd);

  // ----- 編輯中：預覽區、把手、頂列 -----
  // 點預覽區＝收起面板看全畫面（不會直接關掉編輯器）；拖曳＝轉動作品
  function wireDim() {
    const dim = sheetWrap.querySelector('.ig-dim'); if (!dim || dim.__atl) return; dim.__atl = 1;
    let st = null;
    dim.addEventListener('pointerdown', (e) => { st = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, id: e.pointerId }; try { dim.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } });
    dim.addEventListener('pointermove', (e) => {
      if (!st || st.id !== e.pointerId) return;
      const dx = e.clientX - st.lx, dy = e.clientY - st.ly; st.lx = e.clientX; st.ly = e.clientY;
      if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6) st.moved = true;
      if (st.moved && A) { const s = A.c.state; s.ry += dx * .009; s.rx = clamp(s.rx + dy * .005, -.9, 1); }
    });
    const end = () => { if (st) { dim.__moved = st.moved; } st = null; };
    dim.addEventListener('pointerup', end); dim.addEventListener('pointercancel', end);
    dim.addEventListener('click', (e) => {
      if (!panelEl()) return;
      e.stopPropagation(); e.preventDefault();
      if (dim.__moved) { dim.__moved = false; return; }
      if (Date.now() - popClosedAt < 600) return;   // 這一下只是關掉小選單
      setPeek(true);
    });
  }
  function setPeek(on) { const sh = panelEl(); if (!sh) return; sh.classList.toggle('peek', on); closePop(); compose(); }
  function setTall(on) {
    ui.tall = !!on; save();
    const sh = panelEl(); if (!sh) return;
    sh.classList.toggle('tall', ui.tall);
    const g = sh.querySelector('.atl-grab'); if (g) g.setAttribute('aria-label', ui.tall ? '縮小面板，作品放大' : '展開面板，看更多選項');
  }
  // 拖曳把手／標題列：往上拖展開成約 75% 高，往下拖縮回或收起
  function wireSheet(sh) {
    if (sh.__atlw) return; sh.__atlw = 1;
    let g = null;
    sh.addEventListener('pointerdown', (e) => {
      if (sh.classList.contains('peek')) return;
      const hd = e.target.closest('.atl-grab, .atl-head'); if (!hd) return;
      if (e.target.closest('.atl-head button')) return;
      g = { id: e.pointerId, y0: e.clientY, done: false };
    });
    sh.addEventListener('pointermove', (e) => {
      if (!g || g.id !== e.pointerId || g.done) return;
      const dy = e.clientY - g.y0;
      if (dy < -26) { g.done = true; setTall(true); }
      else if (dy > 26) { g.done = true; if (ui.tall) setTall(false); else setPeek(true); }
    });
    const end = (e) => { if (g && g.id === e.pointerId) { if (g.done) sh.__atlSkipClick = Date.now(); g = null; } };
    sh.addEventListener('pointerup', end); sh.addEventListener('pointercancel', end);
  }
  // 編輯中也能用頂列：日夜直接切換；展館與角色改成小選單，切換後面板保持打開
  let popEl = null;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
  function openPop(kind) {
    if (popEl && popEl.getAttribute('data-kind') === kind) { closePop(); return; }
    closePop();
    const S = IGX.S || {};
    let h = '';
    if (kind === 'halls') {
      h = '<small>EXHIBITIONS · 切換展館</small>' + (IGX.HALLS || []).filter((x) => x.open).map((x) => '<button class="atl-popi' + (S.hall === x.k ? ' on' : '') + '" data-atl="pop-hall" data-v="' + x.k + '" role="menuitemradio" aria-checked="' + (S.hall === x.k) + '"><i style="background:linear-gradient(135deg,' + x.sw[3] + ',' + x.sw[1] + ' 60%,' + x.sw[0] + ')"></i><span><b>' + esc(x.zh) + '</b><em>' + esc(x.en) + '</em></span></button>').join('');
    } else {
      const list = (IGX.chars && IGX.chars()) || [];
      h = '<small>GALLERIES · 誰的展館</small><div class="atl-popl">' + list.map((c,index) => '<button class="atl-popi' + (c.id === S.cid ? ' on' : '') + '" data-atl="pop-char" data-v="' + esc(c.id) + '" role="menuitemradio" aria-checked="' + (c.id === S.cid) + '"><img src="' + esc(c.avatar || '') + '" alt=""><span><b>' + esc(S.hideName?'角色 '+(index+1):c.name) + '</b></span></button>').join('') + '</div>';
    }
    popEl = document.createElement('div');
    popEl.className = 'atl-pop ' + kind; popEl.setAttribute('role', 'menu'); popEl.setAttribute('data-kind', kind);
    popEl.setAttribute('aria-label', kind === 'halls' ? '切換展館' : '選擇角色');
    popEl.innerHTML = h + '<p>美化設定會保留，面板不會關閉</p>';
    root.appendChild(popEl);
    const f = popEl.querySelector('.atl-popi'); if (f) f.focus({ preventScroll: true });
  }
  let popClosedAt = 0;
  document.addEventListener('pointerdown', (e) => { if (popEl && !popEl.contains(e.target) && !(e.target.closest && e.target.closest('[data-g="halls"], [data-g="who"]'))) { closePop(); popClosedAt = Date.now(); } }, true);
  root.addEventListener('click', (e) => {
    if (!panelEl()) return;
    const b = e.target.closest && e.target.closest('[data-g="halls"], [data-g="who"]');
    if (!b || !root.contains(b)) return;
    e.stopPropagation(); e.preventDefault();
    openPop(b.getAttribute('data-g'));
  }, true);
  function switchHall(k) {
    const S = IGX.S; closePop();
    if (!S || S.hall === k || !IGX.HBY[k] || !IGX.HBY[k].open) return;
    S.hall = k;
    try { const o = JSON.parse(localStorage.getItem('warmth.gallery') || '{}') || {}; o.hall = k; localStorage.setItem('warmth.gallery', JSON.stringify(o)); } catch (e) { /* 略過 */ }
    S.mode = 'whole'; S.tools = { auto: true };
    IGX.paint(); IGX.mount();
    setTimeout(refreshPanel, 40);
    toast('切換到「' + IGX.HBY[k].zh + '」，美化設定都保留');
  }

  // ----- 套用後可以復原一次 -----
  let undoSnap = null, undoT = 0;
  function remember() { undoSnap = { cur: JSON.parse(JSON.stringify(cur)), active: ui.active, dirty: ui.dirty }; }
  function showUndo(msg) {
    const sh = panelEl(); if (!sh || !undoSnap) { toast(msg); return; }
    let u = sh.querySelector('.atl-undo');
    if (!u) { u = document.createElement('div'); u.className = 'atl-undo'; u.setAttribute('role', 'status'); sh.appendChild(u); }
    u.innerHTML = '<span>' + esc(msg) + '</span><button data-atl="undo">' + I(ICON.reset) + '復原</button>';
    if (!u.classList.contains('on')) { void u.offsetWidth; u.classList.add('on'); }
    clearTimeout(undoT); undoT = setTimeout(() => { u.classList.remove('on'); }, 6500);
  }
  function hideUndo() { const u = sheetWrap.querySelector('.atl-undo'); if (u) u.classList.remove('on'); clearTimeout(undoT); }

  // ================= 動作 =================
  function setLightPreset(k) {
    const L = cur.light;
    if (k === 'factory') { L.preset = 'factory'; L.lamps = null; L.amb = 1; L.exp = 1; }
    else if (LBY[k] && LBY[k].lamps) { L.preset = k; L.lamps = LBY[k].lamps.map((x) => Object.assign({}, x)); L.amb = LBY[k].amb; L.exp = LBY[k].exp; }
    applyLights();
  }
  function setPace(k) { const P = PACES[k]; if (!P) return; Object.assign(cur.anim, { pace: k, rot: P.rot, breath: P.breath, float: P.float, ptc: P.ptc, auto: P.auto }); applyAuto(); }
  function applyAuto() {
    if (!IGX.S || !IGX.S.tools) return;
    if (IGX.S.tools.auto !== cur.anim.auto) { IGX.S.tools.auto = cur.anim.auto; if (window.IG3D) window.IG3D.set('auto', cur.anim.auto); IGX.paint(); }
  }
  function applyEverything() {
    applyLayout(); applyBg();
    if (A) { applyMats(); applyLights(); applyEnv(); buildPed(); buildPtc(); compose(); }
    else paintSpill();
    applyAuto(); save();
  }
  function applyCurated(c) {
    remember();
    const d = c.d, n = clean(cur);
    Object.keys(d.mat).forEach((h) => { n.mat[h] = d.mat[h]; delete n.tune[h]; delete n.tex[h]; });
    cur = n; cur.bg = d.bg; cur.ped = d.ped; cur.ptc = d.ptc;
    setLightPreset(d.light); setPace(d.pace);
    ui.active = c.id; ui.dirty = false;
    applyEverything();
    showUndo('已套用策展方案「' + c.zh + '」');
  }
  function exportTheme(name, data) {
    const out = { format: 'warmth.inner-gallery.theme', version: 1, name: String(name || '我的美化方案').slice(0, 24), exportedAt: new Date().toISOString().slice(0, 10), note: '心象美術館美化方案：只含呈現設定，不含角色名、數值、聊天或私人資料。', theme: clean(data) };
    const txt = JSON.stringify(out, null, 2);
    const fname = '心象美術館方案-' + out.name.replace(/[\\/:*?"<>|\s]+/g, '_') + '.json';
    try {
      const blob = typeof File === 'function' ? new File([txt], fname, { type: 'application/json' }) : new Blob([txt], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    } catch (e) { /* 略過 */ }
    const done = (clip) => toast(clip ? '已匯出「' + out.name + '」並複製到剪貼簿（不含角色資料）' : '已匯出「' + out.name + '」的方案 JSON（不含角色資料）');
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => done(true), () => done(false)); else done(false); } catch (e) { done(false); }
  }
  function importTheme(txt) {
    let o; try { o = JSON.parse(txt); } catch (e) { toast('看不懂這段內容，請貼上方案 JSON'); return false; }
    if (!o || typeof o !== 'object') { toast('看不懂這段內容'); return false; }
    const data = o.theme && typeof o.theme === 'object' ? o.theme : o;
    if (!('mat' in data || 'light' in data || 'bg' in data || 'lay' in data)) { toast('這不是心象美術館的方案'); return false; }
    const name = String(o.name || '匯入的方案').replace(/[\u0000-\u001f<>]/g, '').slice(0, 24) || '匯入的方案';
    const sc = { id: 's' + Date.now().toString(36), name, at: Date.now(), data: clean(data), thumb: null };
    const list = schemes(); list.unshift(sc); setSchemes(list);
    remember();
    cur = clean(data); ui.active = sc.id; ui.dirty = false; schemeUi.importing = false;
    applyEverything(); renderBody(false);
    showUndo('已匯入並套用「' + name + '」');
    makeThumb().then((t) => { if (!t) return; const l = schemes(), x = l.find((y) => y.id === sc.id); if (x) { x.thumb = t; setSchemes(l); if (ui.tab === 'scheme' && panelEl()) renderBody(false); } });
    return true;
  }
  function makeThumb() {
    return new Promise((res) => {
      if (!window.IG3D || !A) return res(null);
      let url; try { url = window.IG3D.capture(144, 180); } catch (e) { return res(null); }
      if (!url) return res(null);
      const img = new Image();
      img.onload = () => {
        try {
          const cv = document.createElement('canvas'); cv.width = 144; cv.height = 180;
          const x = cv.getContext('2d'), B = BBY[cur.bg];
          const cc = B && B.c ? B.c : (B && B.k === 'studio' ? [mix(cur.studio, '#FFFFFF', .12), mix(cur.studio, '#000000', .4)] : (hallNow() === 'sculpture' ? ['#292B31', '#101012'] : ['#192D4E', '#080E1C']));
          const g = x.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, cc[0]); g.addColorStop(1, cc[1]); x.fillStyle = g; x.fillRect(0, 0, 144, 180);
          x.drawImage(img, 0, 0, 144, 180);
          res(cv.toDataURL('image/jpeg', .8));
        } catch (e) { res(null); }
      };
      img.onerror = () => res(null);
      img.src = url;
    });
  }
  function rethumb(id) { makeThumb().then((t) => { if (!t) return; const l = schemes(), x = l.find((y) => y.id === id); if (x) { x.thumb = t; setSchemes(l); if (ui.tab === 'scheme' && panelEl()) renderBody(false); } }); }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-atl]'); if (!b || !root.contains(b)) return;
    const sh0 = panelEl();
    if (sh0 && sh0.__atlSkipClick && Date.now() - sh0.__atlSkipClick < 400 && b.closest('.atl-grab, .atl-head')) return;
    const a = b.getAttribute('data-atl'), v = b.getAttribute('data-v'), k = b.getAttribute('data-k');
    const h = hallNow();
    if (a !== 'undo') hideUndo();
    switch (a) {
      case 'tab': ui.tab = v; save(); renderBody(true); break;
      case 'grow': setTall(!ui.tall); break;
      case 'peek': setPeek(true); break;
      case 'unpeek': setPeek(false); break;
      case 'pop-hall': switchHall(v); break;
      case 'pop-char': { closePop(); const c = (IGX.chars() || []).find((x) => x.id === v); if (c && (!IGX.S || c.id !== IGX.S.cid)) Promise.resolve(IGX.setChar(c)).then(() => setTimeout(refreshPanel, 40)); break; }
      case 'undo': {
        if (!undoSnap) break;
        cur = clean(undoSnap.cur); ui.active = undoSnap.active; ui.dirty = undoSnap.dirty; undoSnap = null;
        applyEverything(); hideUndo(); refreshPanel(); toast('已復原到套用前的樣子'); break;
      }
      case 'mat': cur.mat[h] = v; delete cur.tune[h]; applyMats(); touched(); renderBody(false); break;
      case 'tex': cur.tex[h] = v; applyMats(); touched(); renderBody(false); break;
      case 'tune-reset': delete cur.tune[h]; applyMats(); touched(); renderBody(false); break;
      case 'lpreset': setLightPreset(v); touched(); refreshPanel(); break;
      case 'lab': openLab(); break;
      case 'to-atelier': ui.tab = 'light'; openAtelier(); break;
      case 'llink': cur.light.link = !cur.light.link; applyLights(); touched(); refreshPanel(); break;
      case 'bg': cur.bg = v; applyBg(); touched(); renderBody(false); break;
      case 'studio': cur.studio = v; applyBg(); touched(); renderBody(false); break;
      case 'ped': cur.ped = v; buildPed(); touched(); renderBody(false); break;
      case 'ptc': cur.ptc = v; buildPtc(); touched(); renderBody(false); break;
      case 'amt': cur.amt = v; buildPtc(); touched(); renderBody(false); break;
      case 'lay': cur.lay[k || 'mode'] = v; applyLayout(); touched(); renderBody(false); break;
      case 'pace': setPace(v); touched(); renderBody(false); break;
      case 'auto': cur.anim.auto = !cur.anim.auto; cur.anim.pace = 'custom'; applyAuto(); touched(); renderBody(false); break;
      case 'll-sel': if (ui.lamp !== +v) { ui.lamp = +v; save(); renderLab(); } break;
      case 'll-on': { ensureCustom(); const lp = cur.light.lamps[+v]; lp.on = !lp.on; ui.lamp = +v; applyLights(); touched(); renderLab(); break; }
      case 'll-gel': { ensureCustom(); const lp = cur.light.lamps[ui.lamp]; lp.gel = v; lp.on = true; applyLights(); touched(); renderLab(); break; }
      case 'save': {
        const inp = document.getElementById('atlname');
        const list = schemes();
        const name = ((inp && inp.value) || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) || ('我的方案 ' + (list.length + 1));
        const sc = { id: 's' + Date.now().toString(36), name, at: Date.now(), data: clean(cur), thumb: null };
        list.unshift(sc); setSchemes(list); ui.active = sc.id; ui.dirty = false; save();
        renderBody(false); toast('已存成方案「' + name + '」');
        rethumb(sc.id);
        break;
      }
      case 'update': {
        const l = schemes(), x = l.find((y) => y.id === v); if (!x) break;
        x.data = clean(cur); x.at = Date.now(); setSchemes(l); ui.active = x.id; ui.dirty = false; save();
        renderBody(false); toast('已更新方案「' + x.name + '」'); rethumb(x.id);
        break;
      }
      case 'apply': { const s = schemes().find((x) => x.id === v); if (!s) break; remember(); cur = clean(s.data); ui.active = s.id; ui.dirty = false; applyEverything(); renderBody(false); showUndo('已套用方案「' + s.name + '」'); break; }
      case 'ren': schemeUi.renaming = v; schemeUi.confirmDel = null; renderBody(false); { const i2 = document.getElementById('atlren'); if (i2) { i2.focus(); i2.select(); } } break;
      case 'ren-ok': { const i2 = document.getElementById('atlren'), l = schemes(), x = l.find((y) => y.id === v); if (x && i2) { x.name = i2.value.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) || x.name; setSchemes(l); } schemeUi.renaming = null; renderBody(false); break; }
      case 'dup': { const l = schemes(), x = l.find((y) => y.id === v); if (!x) break; const c2 = JSON.parse(JSON.stringify(x)); c2.id = 's' + Date.now().toString(36); c2.name = (x.name + ' 副本').slice(0, 24); c2.at = Date.now(); l.splice(l.indexOf(x) + 1, 0, c2); setSchemes(l); renderBody(false); toast('已複製「' + x.name + '」'); break; }
      case 'share': { const x = schemes().find((y) => y.id === v); if (x) exportTheme(x.name, x.data); break; }
      case 'share-cur': { const o = ownActive(), c = CURATED.find((x) => x.id === ui.active); exportTheme(o ? o.name : c ? c.zh : '我的美化方案', cur); break; }
      case 'del': {
        if (schemeUi.confirmDel !== v) { schemeUi.confirmDel = v; schemeUi.renaming = null; renderBody(false); break; }
        const l = schemes().filter((y) => y.id !== v); setSchemes(l); if (ui.active === v) { ui.active = null; ui.dirty = false; } schemeUi.confirmDel = null; save(); renderBody(false); toast('已刪除方案'); break;
      }
      case 'curated': { const c = CURATED.find((x) => x.id === v); if (c) { applyCurated(c); renderBody(false); } break; }
      case 'import': schemeUi.importing = !schemeUi.importing; renderBody(false); if (schemeUi.importing) { const ta = document.getElementById('atlimp'); if (ta) ta.focus(); } break;
      case 'import-go': { const ta = document.getElementById('atlimp'); if (ta) importTheme(ta.value); break; }
      case 'reset': remember(); cur = DEF(); ui.active = null; ui.dirty = false; applyEverything(); renderBody(false); showUndo('已恢復展館原廠樣式'); break;
    }
  });
  let inRaf = 0, pendingIn = null;
  sheetWrap.addEventListener('input', (e) => {
    const t = e.target; if (!t.matches || !t.matches('input[type=range][data-atl-in]')) return;
    const a = t.getAttribute('data-atl-in'), k = t.getAttribute('data-k'), v = parseFloat(t.value), min = parseFloat(t.min), max = parseFloat(t.max);
    t.style.setProperty('--p', ((v - min) / (max - min) * 100).toFixed(1) + '%');
    const out = sheetWrap.querySelector('output[data-out="' + a + k + '"]');
    const h = hallNow();
    if (a === 'tune') { (cur.tune[h] = cur.tune[h] || {})[k] = v; if (out) out.textContent = tuneTxt(k, v); }
    else if (a === 'lglob') { cur.light[k] = v; if (out) out.textContent = pct(v); }
    else if (a === 'anim') { cur.anim[k] = v; if (k !== 'morph' && k !== 'bounce') { cur.anim.pace = 'custom'; sheetWrap.querySelectorAll('[data-atl="pace"]').forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); }); } if (out) out.textContent = pct(v); }
    else if (a === 'lamp') {
      ensureCustom(); const lp = cur.light.lamps[ui.lamp]; lp[k] = v; if (!lp.on) lp.on = true;
      if (out) out.textContent = pct(v);
      paintDisc();
    }
    pendingIn = a;
    if (!inRaf) inRaf = requestAnimationFrame(() => { inRaf = 0; const p = pendingIn; pendingIn = null; if (p === 'tune') applyMats(); else if (p === 'lglob' || p === 'lamp') applyLights(); touched(); });
  });
  sheetWrap.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'atlfile' && t.files && t.files[0]) { const f = t.files[0]; if (f.size > 200000) { toast('檔案太大，不像是方案 JSON'); return; } f.text().then((txt) => importTheme(txt)); }
    if (t.matches && t.matches('input[type=range][data-atl-in="lamp"]')) renderLab();
  });
  sheetWrap.addEventListener('keydown', (e) => {
    const lampBtn = e.target.closest && e.target.closest('.ll-lamp');
    if (lampBtn && /^Arrow/.test(e.key)) {
      e.preventDefault(); ensureCustom();
      const i = +lampBtn.getAttribute('data-i'), lp = cur.light.lamps[i]; ui.lamp = i; lp.on = true;
      if (e.key === 'ArrowLeft') lp.az = (lp.az + 355) % 360; if (e.key === 'ArrowRight') lp.az = (lp.az + 5) % 360;
      if (e.key === 'ArrowUp') lp.el = clamp(lp.el + 5, 0, 90); if (e.key === 'ArrowDown') lp.el = clamp(lp.el - 5, 0, 90);
      applyLights(); touched(); paintDisc(); return;
    }
    const vs = e.target.closest && e.target.closest('.ll-v');
    if (vs && /^(Arrow|Page|Home|End)/.test(e.key)) {
      e.preventDefault();
      const k = vs.getAttribute('data-vk'), min = +vs.getAttribute('data-min'), max = +vs.getAttribute('data-max'), lp = labLamps()[clamp(ui.lamp | 0, 0, 2)];
      const step = k === 'k' ? 100 : .05, big = k === 'k' ? 1000 : .25;
      let v = lp[k];
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') v += step; else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') v -= step;
      else if (e.key === 'PageUp') v += big; else if (e.key === 'PageDown') v -= big; else if (e.key === 'Home') v = min; else if (e.key === 'End') v = max;
      vApply(vs, v); touched(); return;
    }
    if (e.key === 'Escape' && popEl) { closePop(); e.stopPropagation(); return; }
    if (e.key !== 'Enter') return;
    if (e.target.id === 'atlname') { e.preventDefault(); const b = sheetWrap.querySelector('[data-atl="save"]'); if (b) b.click(); }
    if (e.target.id === 'atlren') { e.preventDefault(); const b = sheetWrap.querySelector('[data-atl="ren-ok"]'); if (b) b.click(); }
  });

  // ================= 註冊到「更多」 =================
  IGX.register({ key: 'atelier', en: 'ATELIER', zh: '美化工坊', desc: '材質、光影、十種背景展廳、九種展台、十一種粒子、排版與動畫；存成自己的方案，也能匯出分享。只改呈現，不改數值。', open: () => openAtelier() });
  IGX.register({ key: 'lightlab', en: 'LIGHT LAB', zh: '光影實驗室', desc: '在光源盤上拖曳最多三盞燈，調方位、高度、色溫與強度，八種展覽光一鍵套用，即時打在目前的展館。', open: () => openLab() });

  // 啟動：先套 DOM 的部分（背景、排版），3D 的部分等展館掛上去
  applyLayout(); applyBg();
  if (window.IG3D) hook(); else window.addEventListener('ig3d-ready', hook, { once: true });
  window.IGAtelier = { open: openAtelier, openLab, get: () => clean(cur), apply: (d) => { cur = clean(d); applyEverything(); }, state: () => A };
})();
