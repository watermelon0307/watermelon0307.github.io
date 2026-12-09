/* 人格香水瓶收藏系列（os/Persona.html 用）：六大系列 36 款瓶身，加上材質、瓶蓋、裝飾、液體、特效、標籤
 * window.PSBottles
 *   .SERIES / .LIST           系列與 36 款瓶身（id P001～P036、名稱、造型）
 *   .DEF[id]                  瓶身的形狀資料（140×200 的畫布座標）；3D（persona-3d.js）和這裡的 2D 備用圖都讀它
 *     body: { t:'ext', d:SVG 路徑, depth, bt, bs, seg } 擠出成有厚度、圓角的瓶身
 *           { t:'lathe', p:[[半徑, y]…], seg, flat }   旋轉成形（seg 少＋flat＝多角柱、鑽石切面）
 *           { t:'sphere', c:[x, y], r, s:[x, y, z 縮放] }
 *           { t:'disc', c:[x, y], r, depth, bt }       圓餅（懷錶）
 *     neck: [半徑, 頂 y, 底 y, x]   fill: 液面最高到哪   g: 原廠材質（挑這款瓶子時先換上，之後可以改）
 *   .GLASS / .CAPS / .DECOS / .LIQS / .FXS / .FIN / .FONTS / .PATS   可以換的外觀
 *   .layers(P, rc)            液體分層（由下往上：後調→中調→前調）
 *   .svg(P, rc, size)         2D 備用圖（3D 開不了，或 3D 縮圖還沒拍好時用）
 * 瓶身造型不限制人格配方：黑色哥德瓶也可以裝完全溫柔的人格。 */
(function () {
  'use strict';
  if (window.PSBottles) return;

  var SERIES = [
    { id: 1, n: '甜心童話', en: 'SWEET FAIRY', c: '#F6A9C0' },
    { id: 2, n: '黑粉哥德', en: 'GOTHIC DOLL', c: '#5B3550' },
    { id: 3, n: '水色夢境', en: 'AQUA DREAM', c: '#8CCFE6' },
    { id: 4, n: '星空魔法', en: 'CELESTIAL MAGIC', c: '#8E8BE8' },
    { id: 5, n: '復古奢華', en: 'ROYAL VINTAGE', c: '#C9A15A' },
    { id: 6, n: '森林花園', en: 'BOTANICAL GARDEN', c: '#8DBF8A' }
  ];
  var RAW = [
    ['P001', 1, '草莓心事', '愛心瓶'], ['P002', 1, '白兔夢境', '兔耳瓶'], ['P003', 1, '奶油小熊', '熊形瓶'], ['P004', 1, '草莓糖霜', '草莓瓶'], ['P005', 1, '甜蜜午茶', '蛋糕瓶'], ['P006', 1, '旋轉童話', '木馬瓶'],
    ['P007', 2, '午夜玫瑰', '黑粉愛心瓶'], ['P008', 2, '失落聖堂', '十字架瓶'], ['P009', 2, '永夜薔薇', '黑玫瑰瓶'], ['P010', 2, '沉睡人偶', '棺形瓶'], ['P011', 2, '秘密花園', '鎖形瓶'], ['P012', 2, '暗夜蝶影', '蝴蝶瓶'],
    ['P013', 3, '水母夢遊', '水母瓶'], ['P014', 3, '雨後透明', '水滴瓶'], ['P015', 3, '深海來信', '貝殼瓶'], ['P016', 3, '雲端失眠', '雲朵瓶'], ['P017', 3, '透明幻覺', '泡泡瓶'], ['P018', 3, '天使之淚', '羽翼瓶'],
    ['P019', 4, '月亮晚安', '新月瓶'], ['P020', 4, '星星墜落', '五芒星瓶'], ['P021', 4, '銀河預言', '水晶球瓶'], ['P022', 4, '時間魔法', '沙漏瓶'], ['P023', 4, '土星來信', '行星瓶'], ['P024', 4, '夢境入口', '鑰匙瓶'],
    ['P025', 5, '水晶宮殿', '鑽石瓶'], ['P026', 5, '舊日貴族', '復古方瓶'], ['P027', 5, '薔薇王冠', '皇冠瓶'], ['P028', 5, '昔日情書', '橢圓噴霧瓶'], ['P029', 5, '翡翠秘境', '寶石瓶'], ['P030', 5, '遺忘時刻', '懷錶瓶'],
    ['P031', 6, '白百合之詩', '百合瓶'], ['P032', 6, '春日絮語', '鬱金香瓶'], ['P033', 6, '森林精靈', '蘑菇瓶'], ['P034', 6, '薄荷晨露', '葉片瓶'], ['P035', 6, '微縮花園', '生態瓶'], ['P036', 6, '蜂蜜日記', '蜂巢瓶']
  ];
  var LIST = RAW.map(function (r) { return { id: r[0], s: r[1], n: r[2], k: r[3] }; });

  function f1(n) { return Math.round(n * 10) / 10; }
  function pt(cx, cy, r, deg) { var a = deg * Math.PI / 180; return [f1(cx + r * Math.cos(a)), f1(cy + r * Math.sin(a))]; }
  // 貝殼的扇形外緣
  var SHELL = (function () {
    var cx = 70, cy = 134, R = 46, a0 = 150, a1 = 390, N = 9, step = (a1 - a0) / N, p = pt(cx, cy, R, a0), d = 'M' + p.join(' '), valleys = [p];
    for (var i = 0; i < N; i++) { var m = pt(cx, cy, R * 1.17, a0 + step * (i + 0.5)), e = pt(cx, cy, R, a0 + step * (i + 1)); d += ' Q' + m.join(' ') + ' ' + e.join(' '); valleys.push(e); }
    return { d: d + ' Q96 180 70 189 Q44 180 30.2 157 Z', valleys: valleys };
  })();
  // 五芒星
  var STAR = (function () {
    var d = ''; for (var i = 0; i < 10; i++) { var r = i % 2 ? 25 : 56, p = pt(70, 134, r, -90 + i * 36); d += (i ? 'L' : 'M') + p.join(' ') + ' '; } return d + 'Z';
  })();

  var HEART = 'M70 96C58 74 18 76 18 112C18 142 52 162 70 184C88 162 122 142 122 112C122 76 82 74 70 96Z';
  var DEF = {
    P001: { body: { t: 'ext', d: HEART, depth: 22, bt: 9, bs: 6, seg: 7 }, neck: [7, 64, 98], fill: 104, g: 'clear' },
    P002: { body: { t: 'lathe', p: [[0, 186], [20, 185], [34, 176], [42, 160], [44, 142], [40, 124], [30, 110], [16, 101], [9, 97], [9, 90]] }, neck: [8, 78, 94], fill: 112, g: 'frost' },
    P003: { body: { t: 'lathe', p: [[0, 186], [18, 184], [30, 176], [36, 162], [37, 150], [35, 138], [28, 128], [21, 124], [22, 118], [25, 108], [24, 96], [19, 86], [10, 80], [7, 78]] }, neck: [6, 68, 80], fill: 100, g: 'frost' },
    P004: { body: { t: 'lathe', p: [[0, 190], [8, 186], [18, 176], [28, 160], [36, 140], [39, 124], [36, 110], [26, 100], [14, 95], [8, 94]] }, neck: [7, 82, 96], fill: 104, g: 'clear' },
    P005: { body: { t: 'lathe', p: [[0, 188], [40, 188], [42, 185], [42, 151], [40, 148], [30, 148], [30, 117], [28, 114], [10, 114], [8, 111]] }, neck: [8, 98, 114], fill: 120, g: 'frost' },
    P006: { body: { t: 'lathe', p: [[0, 184], [33, 184], [35, 181], [35, 112], [33, 108], [12, 104], [9, 100]] }, neck: [8, 88, 104], fill: 116, g: 'clear' },
    P007: { body: { t: 'ext', d: 'M70 100C60 78 22 72 20 108C19 134 50 154 70 188C90 154 121 134 120 108C118 72 80 78 70 100Z', depth: 20, bt: 8, bs: 5, seg: 6 }, neck: [7, 66, 100], fill: 106, g: 'obsidian' },
    P008: { body: { t: 'ext', d: 'M60 74H80V100H104L112 94V130L104 124H80V180L86 188H54L60 180V124H36L28 130V94L36 100H60Z', depth: 22, bt: 4, bs: 3, seg: 2, curve: 4 }, neck: [7, 60, 76], fill: 90, g: 'clear' },
    P009: { body: { t: 'lathe', p: [[0, 186], [22, 185], [36, 176], [44, 160], [46, 142], [42, 124], [32, 110], [18, 102], [10, 98], [9, 92]] }, neck: [8, 80, 96], fill: 108, g: 'obsidian' },
    P010: { body: { t: 'ext', d: 'M56 76H84L104 106L92 188H48L36 106Z', depth: 26, bt: 4, bs: 4, seg: 1, curve: 1 }, neck: [7, 62, 78], fill: 92, g: 'obsidian' },
    P011: { body: { t: 'ext', d: 'M36 112Q36 104 44 104H96Q104 104 104 112V178Q104 186 96 186H44Q36 186 36 178Z', depth: 24, bt: 6, bs: 4, seg: 4 }, neck: [7, 90, 106], fill: 116, g: 'sakura' },
    P012: { body: { t: 'ext', d: 'M70 100C64 84 46 70 30 74C14 78 18 102 34 114C22 120 20 142 36 150C50 156 64 142 70 128C76 142 90 156 104 150C120 142 118 120 106 114C122 102 126 78 110 74C94 70 76 84 70 100Z', depth: 14, bt: 6, bs: 3, seg: 5 }, neck: [6, 84, 102], fill: 84, g: 'pearl' },
    P013: { body: { t: 'lathe', p: [[0, 150], [30, 150], [40, 146], [46, 134], [46, 118], [40, 102], [28, 92], [14, 88], [8, 87], [7, 82]] }, neck: [6, 70, 86], fill: 100, g: 'pearl' },
    P014: { body: { t: 'lathe', p: [[0, 188], [22, 186], [36, 176], [44, 160], [44, 142], [38, 124], [28, 106], [18, 90], [10, 78], [7, 72]] }, neck: [6, 62, 76], fill: 100, g: 'clear' },
    P015: { body: { t: 'ext', d: SHELL.d, depth: 26, bt: 6, bs: 4, seg: 5 }, neck: [8, 62, 92], fill: 100, g: 'pearl' },
    P016: { body: { t: 'ext', d: 'M38 178C24 178 16 168 18 156C20 145 30 139 40 141C40 126 53 114 68 115C73 102 88 96 101 102C113 108 117 120 115 132C126 133 134 142 133 154C132 167 123 178 109 178Z', depth: 30, bt: 10, bs: 6, seg: 6 }, neck: [7, 82, 108, 86], fill: 116, g: 'frost' },
    P017: { body: { t: 'sphere', c: [70, 136], r: 46 }, neck: [7, 78, 94], fill: 104, g: 'pearl' },
    P018: { body: { t: 'lathe', p: [[0, 184], [18, 183], [28, 174], [32, 158], [32, 138], [28, 118], [18, 104], [9, 98], [8, 92]] }, neck: [7, 76, 96], fill: 108, g: 'clear' },
    P019: { body: { t: 'ext', d: 'M88 82C56 78 30 102 30 136C30 168 56 194 88 190C66 180 54 160 54 136C54 112 66 92 88 82Z', depth: 24, bt: 8, bs: 4, seg: 6 }, neck: [6, 66, 88, 84], fill: 100, g: 'galaxy' },
    P020: { body: { t: 'ext', d: STAR, depth: 22, bt: 8, bs: 5, seg: 3, curve: 1 }, neck: [6, 62, 84], fill: 96, g: 'clear' },
    P021: { body: { t: 'sphere', c: [70, 126], r: 44 }, neck: [7, 72, 86], fill: 96, g: 'clear' },
    P022: { body: { t: 'lathe', p: [[0, 176], [30, 176], [34, 172], [34, 160], [28, 146], [14, 136], [6, 130], [14, 124], [28, 114], [34, 100], [34, 88], [30, 84], [8, 84]] }, neck: [7, 64, 84], fill: 112, g: 'clear' },
    P023: { body: { t: 'sphere', c: [70, 132], r: 40 }, neck: [7, 80, 96], fill: 104, g: 'galaxy' },
    P024: { body: { t: 'ext', d: 'M70 76C82 76 90 86 88 96C98 94 108 102 108 114C108 126 98 134 88 132C90 142 82 152 70 152C58 152 50 142 52 132C42 134 32 126 32 114C32 102 42 94 52 96C50 86 58 76 70 76Z', depth: 20, bt: 7, bs: 4, seg: 5 }, neck: [6, 62, 80], fill: 92, g: 'clear' },
    P025: { body: { t: 'lathe', p: [[0, 176], [46, 110], [46, 106], [24, 92], [8, 92]], seg: 8, flat: true }, neck: [8, 78, 94], fill: 104, g: 'clear' },
    P026: { body: { t: 'ext', d: 'M38 98H102Q108 98 108 104V180Q108 186 102 186H38Q32 186 32 180V104Q32 98 38 98Z', depth: 56, bt: 3, bs: 3, seg: 2 }, neck: [9, 82, 100], fill: 108, g: 'clear' },
    P027: { body: { t: 'lathe', p: [[0, 186], [20, 186], [30, 182], [38, 170], [42, 150], [42, 120], [38, 104], [24, 98], [10, 96], [9, 90]] }, neck: [8, 78, 98], fill: 110, g: 'clear' },
    P028: { body: { t: 'sphere', c: [58, 140], r: 40, s: [1, 1.12, 0.72] }, neck: [6, 86, 104, 58], fill: 112, g: 'clear' },
    P029: { body: { t: 'ext', d: 'M50 96H90L104 110V172L90 186H50L36 172V110Z', depth: 34, bt: 6, bs: 6, seg: 1, curve: 1 }, neck: [8, 80, 98], fill: 108, g: 'emerald' },
    P030: { body: { t: 'disc', c: [70, 136], r: 46, depth: 18, bt: 8 }, neck: [7, 76, 92], fill: 104, g: 'clear' },
    P031: { body: { t: 'lathe', p: [[0, 188], [22, 187], [32, 178], [36, 160], [34, 138], [26, 118], [18, 104], [12, 96], [9, 90]] }, neck: [8, 76, 94], fill: 110, g: 'frost' },
    P032: { body: { t: 'lathe', p: [[0, 150], [16, 149], [30, 142], [38, 128], [40, 112], [38, 96], [30, 86], [14, 82], [8, 82]] }, neck: [7, 68, 84], fill: 96, g: 'sakura' },
    P033: { body: { t: 'lathe', p: [[0, 188], [28, 188], [30, 184], [26, 160], [22, 130], [22, 112], [18, 106], [9, 104]] }, neck: [8, 92, 108], fill: 118, g: 'frost' },
    P034: { body: { t: 'ext', d: 'M70 70C96 92 104 124 96 152C90 170 80 178 70 180C60 178 50 170 44 152C36 124 44 92 70 70Z', depth: 18, bt: 7, bs: 4, seg: 5 }, neck: [6, 56, 76], fill: 90, g: 'emerald' },
    P035: { body: { t: 'lathe', p: [[0, 186], [30, 186], [38, 180], [42, 164], [42, 124], [38, 112], [26, 104], [22, 100], [22, 94]] }, neck: [22, 86, 98], fill: 148, g: 'clear' },
    P036: { body: { t: 'lathe', p: [[0, 186], [40, 186], [42, 182], [42, 108], [40, 104], [14, 100], [9, 96]], seg: 6, flat: true }, neck: [8, 80, 98], fill: 112, g: 'clear' }
  };

  var GLASS = [
    { id: 'clear', n: '透明琉璃', c: ['#FFFFFF', '#E8F3FF'] }, { id: 'frost', n: '奶油磨砂', c: ['#FFF9F1', '#F1E4D6'] }, { id: 'pearl', n: '珍珠幻彩', c: ['#FFF4FA', '#C9E7FF'] },
    { id: 'obsidian', n: '黑曜水晶', c: ['#5B4458', '#1E1420'] }, { id: 'rosemetal', n: '玫瑰金屬', c: ['#F6C6B8', '#B9776A'] }, { id: 'emerald', n: '翡翠玻璃', c: ['#BDEFD4', '#3E9E72'] },
    { id: 'crackle', n: '冰裂水晶', c: ['#F5FCFF', '#BFDDF0'] }, { id: 'galaxy', n: '星河流沙', c: ['#7C88E8', '#251E66'] }, { id: 'sakura', n: '櫻花珠光', c: ['#FFE3EC', '#F5A9C2'] }
  ];
  var CAPS = [{ id: 'auto', n: '原廠瓶蓋' }, { id: 'crown', n: '皇冠' }, { id: 'rose', n: '玫瑰' }, { id: 'gem', n: '寶石' }, { id: 'bow', n: '蝴蝶結' }, { id: 'metal', n: '金屬' }];
  var DECOS = [{ id: 'none', n: '不加' }, { id: 'ribbon', n: '絲帶' }, { id: 'lace', n: '蕾絲' }, { id: 'chain', n: '鎖鏈' }, { id: 'pendant', n: '吊墜' }, { id: 'flower', n: '乾燥花' }];
  var LIQS = [{ id: 'grad', n: '漸層' }, { id: 'layer', n: '分層' }, { id: 'mix', n: '自動混色' }, { id: 'pearl', n: '珠光' }, { id: 'glitter', n: '細閃' }, { id: 'stars', n: '星砂' }];
  var FXS = [{ id: 'none', n: '無' }, { id: 'petals', n: '花瓣飄落' }, { id: 'stars', n: '星光' }, { id: 'butterfly', n: '蝴蝶' }, { id: 'bubbles', n: '氣泡' }, { id: 'magic', n: '魔法粒子' }];
  var FIN = [
    { id: 'gold', n: '古金', c: ['#FFF3CC', '#E0B55A', '#94681F'] }, { id: 'rose', n: '玫瑰金', c: ['#FFE8E0', '#DDA08F', '#97584C'] },
    { id: 'pearl', n: '珍珠銀', c: ['#FFFFFF', '#D3CFE0', '#7E7993'] }, { id: 'black', n: '黑鐵', c: ['#8A7E86', '#3A3236', '#151013'] }
  ];
  var FONTS = [{ id: 'serif', n: '古典襯線' }, { id: 'script', n: '花體手寫' }, { id: 'round', n: '圓體' }];
  var PATS = [{ id: 'none', n: '素面' }, { id: 'lace', n: '蕾絲' }, { id: 'floral', n: '花草' }, { id: 'stars', n: '星星' }];
  var BASE_TINT = '#D2C2E0';   // 原始人格那一層

  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; }
  function info(id) { var b = find(LIST, id), s = find(SERIES, b.s); return { id: b.id, n: b.n, k: b.k, s: s }; }

  // 液體分層（由下往上）：[{ c, pct, note }]
  function layers(P, rc) {
    var nt = P.notes(rc), out = [];
    ['b', 'h', 't'].forEach(function (k) { nt[k].forEach(function (x) { if (x.pct > 0) out.push({ c: x.id ? P.packColor(x.id) : BASE_TINT, pct: x.pct, note: k }); }); });
    return out;
  }

  // ---------- 2D 備用圖：照形狀資料畫剪影＋液體 ----------
  var uid = 0;
  function outline(b) {
    if (b.t === 'ext') return b.d;
    if (b.t === 'sphere' || b.t === 'disc') { var s = b.s || [1, 1], rx = b.r * s[0], ry = b.r * (s[1] || 1), cx = b.c[0], cy = b.c[1]; return 'M' + (cx - rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 1 1 ' + (cx + rx) + ' ' + cy + 'A' + rx + ' ' + ry + ' 0 1 1 ' + (cx - rx) + ' ' + cy + 'Z'; }
    var p = b.p, d = 'M' + (70 - p[0][0]) + ' ' + p[0][1];
    for (var i = 1; i < p.length; i++) d += 'L' + (70 - p[i][0]) + ' ' + p[i][1];
    for (var j = p.length - 1; j >= 0; j--) d += 'L' + (70 + p[j][0]) + ' ' + p[j][1];
    return d + 'Z';
  }
  function bounds(b) {
    if (b.t === 'sphere' || b.t === 'disc') { var s = b.s || [1, 1]; return [b.c[1] - b.r * (s[1] || 1), b.c[1] + b.r * (s[1] || 1)]; }
    if (b.t === 'lathe') { var ys = b.p.map(function (q) { return q[1]; }); return [Math.min.apply(0, ys), Math.max.apply(0, ys)]; }
    var nums = b.d.match(/-?\d+\.?\d*/g).map(Number), yy = nums.filter(function (n, i) { return i % 2 === 1; });
    return [Math.min.apply(0, yy), Math.max.apply(0, yy)];
  }
  function svg(P, rc, size, over) {
    rc = P.norm(rc); over = over || {};
    var id = over.bottle || rc.bottle, def = DEF[id] || DEF.P001, b = def.body, fin = find(FIN, over.finish || rc.finish).c, gl = find(GLASS, over.glass || rc.glass).c;
    var k = 'pb' + (++uid), d = outline(b), bb = bounds(b), top = Math.max(def.fill, bb[0]), bot = bb[1], level = P.fillOf(rc);
    var surf = bot - (bot - top) * level, H = bot - surf, y = bot, lay = '', tot = 0, L = layers(P, rc);
    L.forEach(function (x) { tot += x.pct; });
    L.forEach(function (x) { var h = H * x.pct / (tot || 1); y -= h; lay += '<rect x="0" y="' + f1(y) + '" width="140" height="' + f1(h + 0.6) + '" fill="' + x.c + '"/>'; });
    var nk = def.neck, nx = nk[3] || (b.t === 'sphere' ? b.c[0] : 70);
    return '<svg class="ps-bottle ' + (size || 'mid') + '" viewBox="0 0 140 200" aria-hidden="true"><defs><clipPath id="' + k + 'c"><path d="' + d + '"/></clipPath>' +
      '<linearGradient id="' + k + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + fin[0] + '"/><stop offset=".45" stop-color="' + fin[1] + '"/><stop offset=".7" stop-color="' + fin[2] + '"/><stop offset="1" stop-color="' + fin[0] + '"/></linearGradient>' +
      '<linearGradient id="' + k + 'w" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".3" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient></defs>' +
      '<rect x="' + (nx - nk[0]) + '" y="' + nk[1] + '" width="' + nk[0] * 2 + '" height="' + (nk[2] - nk[1]) + '" fill="' + gl[0] + '" fill-opacity=".7" stroke="rgba(96,66,84,.35)"/>' +
      '<g clip-path="url(#' + k + 'c)"><rect width="140" height="200" fill="' + gl[0] + '" fill-opacity=".55"/>' + lay + '<rect width="140" height="200" fill="' + gl[1] + '" fill-opacity=".18"/><rect width="140" height="200" fill="url(#' + k + 'w)"/></g>' +
      '<path d="' + d + '" fill="none" stroke="rgba(96,66,84,.4)" stroke-width="1.4"/>' +
      '<rect x="' + (nx - nk[0] - 3) + '" y="' + (nk[1] - 9) + '" width="' + (nk[0] * 2 + 6) + '" height="10" rx="3" fill="url(#' + k + 'g)"/>' +
      '<circle cx="' + nx + '" cy="' + (nk[1] - 16) + '" r="9" fill="url(#' + k + 'g)"/></svg>';
  }

  window.PSBottles = {
    SERIES: SERIES, LIST: LIST, DEF: DEF, SHELL_VALLEYS: SHELL.valleys, GLASS: GLASS, CAPS: CAPS, DECOS: DECOS, LIQS: LIQS, FXS: FXS, FIN: FIN, FONTS: FONTS, PATS: PATS,
    BASE_TINT: BASE_TINT, find: find, info: info, layers: layers, svg: svg
  };
})();
