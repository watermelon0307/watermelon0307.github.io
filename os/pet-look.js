/* WARMTH 桌寵「自訂捏人」的外形：在 PetRig 上加一種畫法。
   精靈帶著 spec.look（捏好的造型）時，PetRig.draw 會改用這裡畫一個 Q 版小人（頭、身體、手腳、頭髮、衣服、配件、上傳的圖片），
   姿勢照樣吃 PetAnims 每一格給的 pose（眼睛、嘴、手、腳、耳朵、尾巴、翅膀、跳、轉身…），所以 300 種動作都能播。
   設計座標跟原本一樣：512×512，腳底在 (256, 448)。
   PetLook.OPT：每一項的預設選項；PetLook.make()：預設造型；PetLook.clean(o)：檢查欄位（不合法的丟掉，回傳 { look, dropped }）；
   PetLook.random()：隨機一個；PetLook.draw(ctx, spec, pose, t, opt)：畫一格（PetRig 會呼叫）；PetLook.headXf(ctx, c)：把「戴在頭上」的道具對到頭的位置。 */
(function () {
  'use strict';
  if (window.PetLook) return;
  var TAU = Math.PI * 2, RAD = Math.PI / 180;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hex(c) { c = String(c || '#000').replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); var n = parseInt(c.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgba(c, a) { var h = hex(c); return 'rgba(' + h[0] + ',' + h[1] + ',' + h[2] + ',' + (a == null ? 1 : a) + ')'; }
  function mix(c1, c2, t) { var a = hex(c1), b = hex(c2); return '#' + [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t).toString(16).padStart(2, '0'); }).join(''); }
  function shade(c, k) { return k >= 0 ? mix(c, '#FFFFFF', k) : mix(c, '#000000', -k); }
  function lum(c) { var h = hex(c); return (0.2126 * h[0] + 0.7152 * h[1] + 0.0722 * h[2]) / 255; }
  function ell(x, cx, cy, rx, ry, rot) { x.beginPath(); x.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); }
  function starPath(x, cx, cy, ro, ri, n) { x.beginPath(); for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + Math.PI * i / n, r = i % 2 ? ri : ro; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); }
  function heartPath(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy + s * 0.85); x.bezierCurveTo(cx - s * 1.3, cy + s * 0.05, cx - s * 0.95, cy - s * 0.95, cx, cy - s * 0.3); x.bezierCurveTo(cx + s * 0.95, cy - s * 0.95, cx + s * 1.3, cy + s * 0.05, cx, cy + s * 0.85); x.closePath(); }
  function dropPath(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy - s * 1.4); x.bezierCurveTo(cx + s, cy - s * 0.2, cx + s, cy + s, cx, cy + s); x.bezierCurveTo(cx - s, cy + s, cx - s, cy - s * 0.2, cx, cy - s * 1.4); x.closePath(); }
  function rr(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  // 填色＋描邊
  function fs(x, fill, line, lw) { if (fill) { x.fillStyle = fill; x.fill(); } if (line) { x.lineWidth = lw || 4; x.lineJoin = 'round'; x.lineCap = 'round'; x.strokeStyle = line; x.stroke(); } }
  // 上亮下暗的布料／皮膚漸層
  function soft(x, c, y0, y1, k) { var g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, shade(c, k == null ? 0.12 : k)); g.addColorStop(1, shade(c, -(k == null ? 0.08 : k * 0.7))); return g; }
  function ink(c) { return rgba(shade(c, lum(c) > 0.35 ? -0.55 : -0.25), 0.9); }

  // ---------------------------------------------------------------- 選項（[id, 名稱]）
  var OPT = {
    face: [['round', '圓臉'], ['oval', '鵝蛋臉'], ['square', '方圓臉'], ['heart', '瓜子臉'], ['mochi', '麻糬臉']],
    eyes: [['round', '圓圓眼'], ['almond', '杏眼'], ['droopy', '下垂眼'], ['sharp', '上挑眼'], ['sleepy', '慵懶眼'], ['sparkle', '星星眼'], ['bean', '豆豆眼']],
    brows: [['soft', '柔和眉'], ['straight', '平直眉'], ['thick', '粗眉'], ['arched', '挑眉'], ['short', '麻呂眉'], ['none', '不畫']],
    mouth: [['smile', '微笑'], ['cat', '貓嘴 ω'], ['small', '小小嘴'], ['fang', '小虎牙'], ['open', '開心張嘴'], ['neutral', '淡定']],
    blush: [['soft', '暈染'], ['lines', '斜線'], ['round', '圓圓'], ['heart', '愛心'], ['none', '不要']],
    front: [['straight', '齊瀏海'], ['side', '旁分'], ['center', '中分'], ['messy', '亂翹'], ['short', '短碎髮'], ['none', '露額頭']],
    back: [['bob', '鮑伯頭'], ['short', '短髮'], ['long', '長直髮'], ['wavy', '大波浪'], ['twin', '雙馬尾'], ['pony', '馬尾'], ['buns', '包包頭'], ['none', '不要']],
    ears: [['human', '一般'], ['elf', '精靈耳'], ['cat', '貓耳'], ['bunny', '兔耳'], ['fox', '狐耳'], ['bear', '熊耳'], ['dog', '垂耳狗']],
    horns: [['none', '沒有'], ['nub', '小角'], ['demon', '惡魔角'], ['unicorn', '獨角'], ['antler', '鹿角'], ['crystal', '水晶角']],
    tail: [['none', '沒有'], ['cat', '貓尾'], ['fox', '狐尾'], ['bunny', '兔尾球'], ['devil', '惡魔尾'], ['dragon', '龍尾']],
    wings: [['none', '沒有'], ['angel', '天使翅膀'], ['devil', '蝙蝠翅膀'], ['fairy', '妖精翅膀']],
    top: [['tee', 'T 恤'], ['hoodie', '帽T'], ['shirt', '襯衫'], ['sailor', '水手服'], ['sweater', '毛衣'], ['dress', '洋裝'], ['jacket', '外套'], ['kimono', '浴衣']],
    bottom: [['shorts', '短褲'], ['pants', '長褲'], ['skirt', '短裙'], ['pleated', '百褶裙'], ['long', '長裙']],
    shoes: [['sneakers', '球鞋'], ['boots', '靴子'], ['maryjane', '瑪莉珍'], ['slippers', '毛毛拖'], ['none', '光腳']],
    hat: [['none', '不戴'], ['beret', '貝雷帽'], ['cap', '棒球帽'], ['beanie', '毛帽'], ['witch', '巫師帽'], ['ribbon', '大蝴蝶結'], ['flowers', '花圈'], ['tiara', '小皇冠']],
    acc: [['glasses', '圓眼鏡'], ['clip', '星星髮夾'], ['scarf', '圍巾'], ['necklace', '項鍊'], ['bag', '斜背包'], ['phones', '耳機'], ['choker', '頸圈']]
  };
  var IDS = {}; Object.keys(OPT).forEach(function (k) { IDS[k] = OPT[k].map(function (o) { return o[0]; }); });
  // 色票
  var SWATCH = {
    skin: ['#FFEDE2', '#FFE0CC', '#F9D2B8', '#EDBB98', '#D99E78', '#B97B56', '#8E5A3C', '#5E3A26', '#E8F2FF', '#D9F2E6'],
    hair: ['#2A2230', '#4A3328', '#7A4E36', '#B4794D', '#E9C27D', '#F6E3B8', '#F2F2F2', '#9AA0B5', '#E46A8E', '#FFB3CF', '#9A7BE0', '#6C8CF2', '#5FC7C0', '#8FD18A', '#E8574E', '#F5A35C'],
    eye: ['#3A2A4A', '#6B4BA8', '#3E7BD6', '#2FA6B5', '#3D9A5E', '#C98A2B', '#D9534F', '#E46A8E', '#8A5A3A', '#9AA0B5'],
    cloth: ['#FFFFFF', '#F4EDE4', '#2E2A3A', '#5B6B8C', '#8FB3E8', '#BFE3F2', '#C9EDB0', '#7FC39A', '#FFE38A', '#F5B36A', '#FFC4D6', '#E8758F', '#C2416B', '#B49CFF', '#7E5BD0', '#9A6B4A'],
    blush: ['#FF9DB0', '#FF8FA3', '#FFB59A', '#F27C9B', '#E8A0FF', '#FFC0CB']
  };
  var LIM = { layers: 8, img: 320 * 1024, total: 1400 * 1024 };

  function make() {
    return {
      v: 1,
      face: { shape: 'round', skin: '#FFE0CC' },
      eyes: { shape: 'round', color: '#6B4BA8', size: 1, gap: 1 },
      brows: { shape: 'soft', color: '' },
      mouth: { shape: 'smile' },
      blush: { shape: 'soft', color: '#FF9DB0' },
      hair: { front: 'straight', back: 'bob', color: '#4A3328', color2: '#B4794D', grad: true, ahoge: false },
      ears: { kind: 'human', color: '' },
      horns: { kind: 'none', color: '#FFF3D6' },
      tail: { kind: 'none', color: '' },
      wings: { kind: 'none', color: '#FFFFFF' },
      top: { kind: 'sailor', color: '#FFFFFF', color2: '#5B6B8C' },
      bottom: { kind: 'pleated', color: '#5B6B8C' },
      shoes: { kind: 'maryjane', color: '#2E2A3A' },
      hat: { kind: 'none', color: '#E8758F' },
      acc: { list: [], color: '#FFE38A' },
      body: { height: 1, ratio: 2.2, build: 1 },
      layers: []
    };
  }

  // ---------------------------------------------------------------- 檢查欄位：只留合法的，回傳丟掉了哪些
  var NUM = { 'eyes.size': [0.6, 1.5], 'eyes.gap': [0.7, 1.35], 'body.height': [0.82, 1.18], 'body.ratio': [1.7, 3.2], 'body.build': [0.8, 1.25] };
  var PICK = { 'face.shape': 'face', 'eyes.shape': 'eyes', 'brows.shape': 'brows', 'mouth.shape': 'mouth', 'blush.shape': 'blush', 'hair.front': 'front', 'hair.back': 'back',
    'ears.kind': 'ears', 'horns.kind': 'horns', 'tail.kind': 'tail', 'wings.kind': 'wings', 'top.kind': 'top', 'bottom.kind': 'bottom', 'shoes.kind': 'shoes', 'hat.kind': 'hat' };
  var COL = ['face.skin', 'eyes.color', 'blush.color', 'hair.color', 'hair.color2', 'horns.color', 'wings.color', 'top.color', 'top.color2', 'bottom.color', 'shoes.color', 'hat.color', 'acc.color'];
  var COL_OPT = ['brows.color', 'ears.color', 'tail.color'];   // 可以留空＝跟著髮色／膚色
  var BOOL = ['hair.grad', 'hair.ahoge'];
  function isHex(v) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()); }
  function normHex(v) { if (typeof v !== 'string') return null; v = v.trim(); if (/^#[0-9a-fA-F]{3}$/.test(v)) v = '#' + v.slice(1).replace(/./g, '$&$&'); return isHex(v) ? v.toUpperCase() : null; }
  var IMG_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
  function cleanLayer(L, dropped, i) {
    if (!L || typeof L !== 'object' || typeof L.src !== 'string' || !IMG_RE.test(L.src)) { dropped.push('layers[' + i + ']：不是支援的圖片'); return null; }
    if (L.src.length > LIM.img * 1.37) { dropped.push('layers[' + i + ']：圖片太大'); return null; }
    var n = function (v, a, b, d) { v = Number(v); return isFinite(v) ? clamp(v, a, b) : d; };
    return { id: String(L.id || ('L' + Math.random().toString(36).slice(2, 8))).replace(/[^\w-]/g, '').slice(0, 24) || 'L' + i, name: String(L.name || '圖片').slice(0, 20),
      src: L.src, x: n(L.x, -300, 300, 0), y: n(L.y, -460, 60, -200), s: n(L.s, 0.05, 4, 1), r: n(L.r, -180, 180, 0), z: Math.round(n(L.z, 0, 3, 2)), flip: !!L.flip, a: n(L.a, 0.1, 1, 1) };
  }
  // partial＝AI 給的建議（沒寫到的欄位就不動）；否則補成完整的造型
  function clean(o, partial) {
    var out = partial ? {} : make(), dropped = [], applied = 0;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { look: out, dropped: ['不是造型資料'], applied: 0 };
    function get(path) { var p = path.split('.'), v = o[p[0]]; return v && typeof v === 'object' ? v[p[1]] : undefined; }
    function set(path, v) { var p = path.split('.'); out[p[0]] = out[p[0]] || {}; out[p[0]][p[1]] = v; applied++; }
    Object.keys(PICK).forEach(function (k) { var v = get(k); if (v === undefined) return; if (typeof v === 'string' && IDS[PICK[k]].indexOf(v) >= 0) set(k, v); else dropped.push(k + '＝' + String(v).slice(0, 20)); });
    Object.keys(NUM).forEach(function (k) { var v = get(k); if (v === undefined) return; v = Number(v); if (isFinite(v)) set(k, Math.round(clamp(v, NUM[k][0], NUM[k][1]) * 100) / 100); else dropped.push(k); });
    COL.forEach(function (k) { var v = get(k); if (v === undefined) return; var h = normHex(v); if (h) set(k, h); else dropped.push(k + '＝' + String(v).slice(0, 12)); });
    COL_OPT.forEach(function (k) { var v = get(k); if (v === undefined) return; if (v === '' || v === null) { set(k, ''); return; } var h = normHex(v); if (h) set(k, h); else dropped.push(k); });
    BOOL.forEach(function (k) { var v = get(k); if (v === undefined) return; if (typeof v === 'boolean') set(k, v); else dropped.push(k); });
    if (o.acc && o.acc.list !== undefined) {
      if (Array.isArray(o.acc.list)) { var l = []; o.acc.list.forEach(function (a) { if (IDS.acc.indexOf(a) >= 0 && l.indexOf(a) < 0 && l.length < 5) l.push(a); else dropped.push('acc.list：' + String(a).slice(0, 12)); }); set('acc.list', l); }
      else dropped.push('acc.list');
    }
    if (!partial) {
      var tot = 0, ls = [];
      (Array.isArray(o.layers) ? o.layers : []).slice(0, LIM.layers).forEach(function (L, i) { var c = cleanLayer(L, dropped, i); if (c && tot + c.src.length <= LIM.total * 1.37) { tot += c.src.length; ls.push(c); } else if (c) dropped.push('layers[' + i + ']：圖片總量超過上限'); });
      if (Array.isArray(o.layers) && o.layers.length > LIM.layers) dropped.push('圖片超過 ' + LIM.layers + ' 張，多的沒放進來');
      out.layers = ls;
    }
    return { look: out, dropped: dropped, applied: applied };
  }
  // 把部分建議疊到完整造型上
  function merge(base, part) { var o = JSON.parse(JSON.stringify(base)); Object.keys(part || {}).forEach(function (k) { if (part[k] && typeof part[k] === 'object' && !Array.isArray(part[k])) o[k] = Object.assign({}, o[k] || {}, part[k]); }); return o; }

  // ---------------------------------------------------------------- 隨機
  function random(rnd) {
    rnd = rnd || Math.random;
    var pk = function (a) { return a[Math.floor(rnd() * a.length)]; }, id = function (k) { return pk(OPT[k])[0]; };
    var L = make(), hc = pk(SWATCH.hair);
    L.face = { shape: id('face'), skin: pk(SWATCH.skin.slice(0, 8)) };
    L.eyes = { shape: id('eyes'), color: pk(SWATCH.eye), size: Math.round((0.85 + rnd() * 0.4) * 100) / 100, gap: Math.round((0.88 + rnd() * 0.25) * 100) / 100 };
    L.brows = { shape: pk(['soft', 'soft', 'straight', 'thick', 'arched', 'short']), color: '' };
    L.mouth = { shape: id('mouth') };
    L.blush = { shape: pk(['soft', 'soft', 'lines', 'round', 'heart']), color: pk(SWATCH.blush) };
    L.hair = { front: id('front'), back: id('back'), color: hc, color2: rnd() < 0.5 ? shade(hc, 0.35) : pk(SWATCH.hair), grad: rnd() < 0.55, ahoge: rnd() < 0.3 };
    L.ears = { kind: rnd() < 0.55 ? 'human' : id('ears'), color: '' };
    L.horns = { kind: rnd() < 0.75 ? 'none' : id('horns'), color: pk(['#FFF3D6', '#E8E0FF', '#2E2A3A', '#FFC0E3']) };
    L.tail = { kind: L.ears.kind === 'human' || L.ears.kind === 'elf' ? (rnd() < 0.85 ? 'none' : id('tail')) : pk(['cat', 'fox', 'bunny', 'none']), color: '' };
    if (L.ears.kind === 'cat') L.tail.kind = 'cat'; if (L.ears.kind === 'fox') L.tail.kind = 'fox'; if (L.ears.kind === 'bunny') L.tail.kind = 'bunny';
    L.wings = { kind: rnd() < 0.8 ? 'none' : id('wings'), color: '#FFFFFF' };
    var c1 = pk(SWATCH.cloth), c2 = pk(SWATCH.cloth.filter(function (c) { return c !== c1; }));
    L.top = { kind: id('top'), color: c1, color2: c2 };
    L.bottom = { kind: id('bottom'), color: pk([c2, '#2E2A3A', '#5B6B8C', '#F4EDE4', '#9A6B4A']) };
    L.shoes = { kind: id('shoes'), color: pk(['#2E2A3A', '#FFFFFF', '#9A6B4A', '#E8758F', c2]) };
    L.hat = { kind: rnd() < 0.55 ? 'none' : id('hat'), color: pk(SWATCH.cloth) };
    var acc = []; OPT.acc.forEach(function (a) { if (rnd() < 0.14) acc.push(a[0]); });
    L.acc = { list: acc.slice(0, 3), color: pk(['#FFE38A', '#E8758F', '#8FB3E8', '#B49CFF']) };
    L.body = { height: Math.round((0.92 + rnd() * 0.16) * 100) / 100, ratio: Math.round((1.95 + rnd() * 0.7) * 100) / 100, build: Math.round((0.9 + rnd() * 0.2) * 100) / 100 };
    return L;
  }

  // ---------------------------------------------------------------- 上傳的圖片（先載入、畫的時候載好了才畫）
  var IMG = new Map();
  function img(src) { var m = IMG.get(src); if (!m) { m = new Image(); m.decoding = 'async'; m.src = src; IMG.set(src, m); if (IMG.size > 40) IMG.delete(IMG.keys().next().value); } return m.complete && m.naturalWidth ? m : null; }
  function preload(L) { (L && L.layers || []).forEach(function (l) { img(l.src); }); }

  // ---------------------------------------------------------------- 尺寸
  var FACE = { round: { w: 1.1, b1: 0.56, c1: 0.56, c2: 0 }, oval: { w: 0.97, b1: 0.6, c1: 0.5, c2: 0.04 }, square: { w: 1.08, b1: 0.86, c1: 0.78, c2: 0.03 }, heart: { w: 1.04, b1: 0.38, c1: 0.32, c2: 0.18 }, mochi: { w: 1.2, b1: 0.74, c1: 0.74, c2: 0 } };
  function scaleOf(L) { return clamp(((L && L.body && L.body.height) || 1), 0.82, 1.18); }
  function geo(L, W, H) {
    var b = L.body || {}, ratio = clamp(b.ratio || 2.2, 1.7, 3.2), build = clamp(b.build || 1, 0.8, 1.25), fc = FACE[(L.face || {}).shape] || FACE.round;
    var Ht = H * 1.04, headH = Ht / ratio * 1.04, headW = headH * fc.w;
    var top = -Ht, hcY = top + headH / 2, chin = top + headH, yn = chin - headH * 0.04;
    var bodyLen = -yn, legH = bodyLen * 0.44, hipY = -legH, torsoH = bodyLen - legH;
    var bw = clamp(headW * 0.5, 44, 74) * build, aw = clamp(bw * 0.27, 11, 20), lw = clamp(bw * 0.3, 12, 22);
    var ey = hcY + headH * 0.12, es = clamp((L.eyes || {}).size || 1, 0.6, 1.5), eg = clamp((L.eyes || {}).gap || 1, 0.7, 1.35);
    var er = headW * 0.088 * es;
    return { W: W, H: H, Ht: Ht, headH: headH, headW: headW, hx: headW / 2, hh: headH / 2, top: top, hcY: hcY, chin: chin, yn: yn, hipY: hipY, legH: legH, torsoH: torsoH,
      bw: bw, aw: aw, lw: lw, La: torsoH * 1.02 + 6, ey: ey, ex: headW * 0.215 * eg, er: er, my: ey + headH * 0.205 + er * 0.2, fc: fc };
  }

  // ---------------------------------------------------------------- 頭（臉型）
  function headPath(x, g, grow) {
    var k = 0.5523, rx = g.hx + (grow || 0), ry = g.hh + (grow || 0), cy = g.hcY, top = cy - ry, bot = cy + ry, f = g.fc;
    x.beginPath();
    x.moveTo(-rx, cy);
    x.bezierCurveTo(-rx, cy - ry * k, -rx * k, top, 0, top);
    x.bezierCurveTo(rx * k, top, rx, cy - ry * k, rx, cy);
    x.bezierCurveTo(rx, cy + ry * f.b1, rx * f.c1, bot - ry * f.c2, 0, bot);
    x.bezierCurveTo(-rx * f.c1, bot - ry * f.c2, -rx, cy + ry * f.b1, -rx, cy);
    x.closePath();
  }

  // ---------------------------------------------------------------- 主畫法
  function draw(x, spec, pose, t, opt) {
    opt = opt || {};
    var RIG = window.PetRig, L = spec.look;
    pose = Object.assign({}, RIG ? RIG.POSE0 : {}, pose || {});
    var sc = scaleOf(L), W = 292 * sc, H = 250 * sc, g = geo(L, W, H);
    var C = colors(L);
    var c = { x: x, L: L, g: g, C: C, p: pose, t: t, W: W, H: H, P: (RIG && RIG.resolve ? RIG.resolve(Object.assign({}, spec, { look: null })).P : {}) };
    c.headXf = function (cx) { headXf(cx, c); };
    x.save();
    x.translate(256, 448);
    x.globalAlpha *= pose.alpha == null ? 1 : pose.alpha;
    if (pose.shadow > 0 && !opt.noShadow) {
      var lift = clamp(-pose.y / 120, 0, 0.8);
      x.save(); ell(x, pose.x * 0.6, 2, g.bw * 1.35 * (1 - lift * 0.4), 13 * (1 - lift * 0.4), 0); x.fillStyle = rgba('#140C24', 0.18 * pose.shadow * (1 - lift * 0.6)); x.fill(); x.restore();
    }
    x.translate(pose.x || 0, pose.y || 0);
    if (pose.facing < 0) x.scale(-1, 1);
    x.rotate((pose.rot || 0) * RAD);
    x.scale(pose.sx || 1, pose.sy || 1);
    if (pose.glow > 0) { x.save(); var ag = x.createRadialGradient(0, -H / 2, H * 0.2, 0, -H / 2, H * 0.95); ag.addColorStop(0, rgba(c.P.glow || '#FFE6F2', 0.35 * pose.glow)); ag.addColorStop(1, rgba(c.P.glow || '#FFE6F2', 0)); x.fillStyle = ag; x.fillRect(-W, -H * 1.6, W * 2, H * 2); x.restore(); }
    layers(c, 0);
    wings(c);
    hairBack(c, 'far');
    tail(c);
    if (opt.under) { x.save(); opt.under(x, c); x.restore(); }
    legs(c);
    torso(c);
    if (opt.held) { x.save(); opt.held(x, c); x.restore(); }   // 拿在手上的道具、戴在頭上的帽子（帽子會自己用 headXf 對到頭）
    arms(c);
    layers(c, 1);
    // 頭：微微跟著視線轉
    x.save();
    x.translate(clamp(pose.lookX || 0, -1, 1) * 2.5, 0);
    hairBack(c, 'near');
    earsSide(c);
    if (L.top && L.top.kind === 'hoodie') hood(c);
    headPath(x, g); fs(x, soft(x, C.skin, g.top, g.chin, 0.06), C.skinLine, 4.2);
    faceFeatures(c);
    hairFront(c);
    brows(c);
    earsTop(c);
    horns(c);
    hat(c);
    accHead(c);
    x.restore();
    layers(c, 2);
    if (opt.over) { x.save(); opt.over(x, c); x.restore(); }
    layers(c, 3);
    x.restore();
  }
  function colors(L) {
    var skin = (L.face && L.face.skin) || '#FFE0CC', h1 = (L.hair && L.hair.color) || '#4A3328', h2 = (L.hair && L.hair.grad && L.hair.color2) || h1;
    var hairLine = ink(mix(h1, h2, 0.3));
    return { skin: skin, skinLine: rgba(shade(skin, -0.48), 0.85), h1: h1, h2: h2, hairLine: hairLine, eye: (L.eyes && L.eyes.color) || '#6B4BA8', ink: '#3A2540',
      brow: (L.brows && L.brows.color) || shade(h1, lum(h1) > 0.6 ? -0.35 : -0.45), blush: (L.blush && L.blush.color) || '#FF9DB0',
      ear: (L.ears && L.ears.color) || h1, tail: (L.tail && L.tail.color) || h1 };
  }
  // 頭髮的漸層（從頭頂往下）
  function hairFill(c, y1) { var x = c.x, g = c.g, gr = x.createLinearGradient(0, g.top - 10, 0, y1); gr.addColorStop(0, shade(c.C.h1, 0.1)); gr.addColorStop(0.45, c.C.h1); gr.addColorStop(1, c.C.h2 === c.C.h1 ? shade(c.C.h1, -0.08) : c.C.h2); return gr; }

  // ---------------------------------------------------------------- 上傳的圖片圖層
  function layers(c, z) {
    var ls = c.L.layers; if (!ls || !ls.length) return;
    var x = c.x;
    ls.forEach(function (l) {
      if ((l.z | 0) !== z) return;
      var im = img(l.src); if (!im) return;
      var k = 200 / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
      x.save(); x.translate(l.x, l.y); x.rotate((l.r || 0) * RAD); x.scale((l.flip ? -1 : 1) * l.s, l.s); x.globalAlpha *= l.a == null ? 1 : l.a;
      x.drawImage(im, -w / 2, -h / 2, w, h); x.restore();
    });
  }

  // ---------------------------------------------------------------- 腳、鞋、下身
  function legPos(c, s) { var p = c.p, lift = Math.max(0, Math.sin((p.feet || 0) * TAU + (s > 0 ? Math.PI : 0))) * 11; return { x: s * c.g.bw * 0.24, y: -lift }; }
  function legs(c) {
    var x = c.x, g = c.g, L = c.L, C = c.C, bt = (L.bottom || {}).kind || 'shorts', bc = (L.bottom || {}).color || '#5B6B8C', sk = (L.shoes || {}).kind || 'sneakers', shc = (L.shoes || {}).color || '#2E2A3A';
    var dress = L.top && (L.top.kind === 'dress' || L.top.kind === 'kimono');
    var lineB = ink(bc);
    [-1, 1].forEach(function (s) {
      var f = legPos(c, s), x0 = s * g.bw * 0.22, y0 = g.hipY - 4, y1 = f.y - 9;
      // 腿
      x.save(); x.lineCap = 'round';
      x.beginPath(); x.moveTo(x0, y0); x.lineTo(f.x, y1); x.lineWidth = g.lw + 7; x.strokeStyle = C.skinLine; x.stroke(); x.lineWidth = g.lw; x.strokeStyle = C.skin; x.stroke();
      // 褲管
      if (!dress && (bt === 'pants' || bt === 'shorts')) {
        var k = bt === 'pants' ? 0.86 : 0.42, yy = y0 + (y1 - y0) * k, xx = x0 + (f.x - x0) * k;
        x.beginPath(); x.moveTo(x0, y0); x.lineTo(xx, yy); x.lineCap = bt === 'pants' ? 'butt' : 'round'; x.lineWidth = g.lw + 12; x.strokeStyle = lineB; x.stroke(); x.lineWidth = g.lw + 5; x.strokeStyle = bc; x.stroke();
      }
      x.restore();
      // 鞋
      shoe(c, f.x, f.y, s, sk, shc);
    });
    if (!dress) bottomGarment(c, bt, bc, lineB);
  }
  function shoe(c, fx, fy, s, k, col) {
    var x = c.x, g = c.g, w = g.lw * 0.95 + 4, h = g.lw * 0.62 + 2, line = ink(col);
    x.save(); x.translate(fx + s * 2, fy - h * 0.55);
    if (k === 'none') { ell(x, s * 2, 0, w * 0.85, h * 0.8, 0); fs(x, c.C.skin, c.C.skinLine, 3.5); x.restore(); return; }
    if (k === 'boots') { rr(x, -w * 0.62, -h * 2.3, w * 1.24, h * 2.3, 6); fs(x, soft(x, col, -h * 2.3, 0), line, 3.5); }
    if (k === 'slippers') { ell(x, s * 3, 0, w * 1.05, h * 1.05, 0); fs(x, shade(col, 0.15), line, 3.5); ell(x, s * 3, -h * 0.4, w * 0.8, h * 0.6, 0); x.fillStyle = 'rgba(255,255,255,.55)'; x.fill(); x.restore(); return; }
    x.scale(s < 0 ? -1 : 1, 1);
    x.beginPath(); x.moveTo(-w * 0.7, h * 0.55); x.lineTo(-w * 0.7, -h * 0.2); x.quadraticCurveTo(-w * 0.6, -h * 0.9, 0, -h * 0.9); x.quadraticCurveTo(w * 0.95, -h * 0.8, w * 0.95, h * 0.1); x.lineTo(w * 0.95, h * 0.55); x.closePath();
    fs(x, soft(x, col, -h, h * 0.6), line, 3.5);
    if (k === 'sneakers') { x.fillStyle = '#FFFFFF'; x.fillRect(-w * 0.7, h * 0.12, w * 1.65, h * 0.43); x.beginPath(); x.moveTo(-w * 0.7, h * 0.12); x.lineTo(w * 0.95, h * 0.12); x.lineWidth = 2.5; x.strokeStyle = line; x.stroke(); }
    if (k === 'maryjane') { x.beginPath(); x.moveTo(-w * 0.45, -h * 0.75); x.quadraticCurveTo(w * 0.1, -h * 1.25, w * 0.4, -h * 0.6); x.lineWidth = 3; x.strokeStyle = line; x.stroke(); ell(x, w * 0.35, -h * 0.25, 2.6, 2.6, 0); x.fillStyle = '#FFE38A'; x.fill(); }
    x.restore();
  }
  function bottomGarment(c, k, col, line) {
    var x = c.x, g = c.g, hw = g.bw * 0.5 + 3, y0 = g.hipY - g.torsoH * 0.18, y1 = g.hipY + g.legH * (k === 'long' ? 0.7 : 0.36);
    if (k === 'pants' || k === 'shorts') {   // 褲頭（蓋住腿的上緣）
      x.beginPath(); x.moveTo(-hw, y0); x.lineTo(hw, y0); x.lineTo(hw * 1.02, g.hipY + 6); x.quadraticCurveTo(0, g.hipY + 2, -hw * 1.02, g.hipY + 6); x.closePath(); fs(x, soft(x, col, y0, g.hipY + 6), line, 3.5);
      return;
    }
    var flare = k === 'long' ? 1.45 : k === 'pleated' ? 1.55 : 1.4;
    x.beginPath(); x.moveTo(-hw * 0.95, y0); x.lineTo(hw * 0.95, y0);
    x.quadraticCurveTo(hw * flare * 0.95, (y0 + y1) / 2, hw * flare, y1);
    if (k === 'pleated') { for (var i = 1; i <= 6; i++) { var xx = hw * flare - (2 * hw * flare) * i / 6; x.lineTo(xx + hw * flare / 6, y1 + 4); x.lineTo(xx, y1); } }
    else x.quadraticCurveTo(0, y1 + 8, -hw * flare, y1);
    x.quadraticCurveTo(-hw * flare * 0.95, (y0 + y1) / 2, -hw * 0.95, y0); x.closePath();
    fs(x, soft(x, col, y0, y1), line, 3.5);
    if (k === 'pleated') { x.save(); x.strokeStyle = rgba(shade(col, -0.35), 0.5); x.lineWidth = 2; for (var j = 1; j < 6; j++) { var px = -hw * flare + (2 * hw * flare) * j / 6; x.beginPath(); x.moveTo(px * 0.62, y0 + 4); x.lineTo(px, y1); x.stroke(); } x.restore(); }
  }

  // ---------------------------------------------------------------- 身體與上衣
  function torsoPath(x, g, grow) {
    var e = grow || 0, sw = g.bw * 0.5 + e, ww = g.bw * 0.42 + e, hp = g.bw * 0.5 + e, y0 = g.yn - e, y1 = g.hipY + 2 + e;
    x.beginPath(); x.moveTo(-sw * 0.55, y0);
    x.lineTo(sw * 0.55, y0); x.quadraticCurveTo(sw, y0, sw, y0 + g.torsoH * 0.22);
    x.quadraticCurveTo(ww, (y0 + y1) / 2, hp, y1);
    x.lineTo(-hp, y1); x.quadraticCurveTo(-ww, (y0 + y1) / 2, -sw, y0 + g.torsoH * 0.22);
    x.quadraticCurveTo(-sw, y0, -sw * 0.55, y0); x.closePath();
  }
  function sleeveOf(k) { return k === 'tee' || k === 'sailor' ? 'short' : k === 'dress' ? 'puff' : k === 'kimono' ? 'wide' : 'long'; }
  function torso(c) {
    var x = c.x, g = c.g, L = c.L, T = L.top || {}, k = T.kind || 'tee', c1 = T.color || '#FFFFFF', c2 = T.color2 || '#5B6B8C', line = ink(c1), y0 = g.yn, y1 = g.hipY + 2;
    // 脖子
    rr(x, -g.bw * 0.13, g.chin - 14, g.bw * 0.26, 22, 6); fs(x, shade(c.C.skin, -0.06), c.C.skinLine, 3);
    if (k === 'dress' || k === 'kimono') {   // 一件式：裙擺蓋住下身
      var hw = g.bw * 0.5 + 3, sy0 = g.hipY - g.torsoH * 0.25, sy1 = g.hipY + g.legH * (k === 'kimono' ? 0.78 : 0.42), fl = k === 'kimono' ? 1.12 : 1.6;
      x.beginPath(); x.moveTo(-hw * 0.9, sy0); x.lineTo(hw * 0.9, sy0); x.quadraticCurveTo(hw * fl * 0.92, (sy0 + sy1) / 2, hw * fl, sy1); x.quadraticCurveTo(0, sy1 + 9, -hw * fl, sy1); x.quadraticCurveTo(-hw * fl * 0.92, (sy0 + sy1) / 2, -hw * 0.9, sy0); x.closePath();
      fs(x, soft(x, c1, sy0, sy1), line, 3.5);
      if (k === 'dress') { x.beginPath(); x.moveTo(-hw * fl * 0.96, sy1 - 7); x.quadraticCurveTo(0, sy1 + 2, hw * fl * 0.96, sy1 - 7); x.lineWidth = 4; x.strokeStyle = rgba(c2, 0.9); x.stroke(); }
    }
    torsoPath(x, g); fs(x, soft(x, c1, y0, y1), line, 3.8);
    x.save(); torsoPath(x, g); x.clip();
    var cx = 0;
    if (k === 'tee') { ell(x, cx, y0 - 2, g.bw * 0.16, 9, 0); fs(x, c.C.skin, line, 3); if (c2) { x.save(); x.globalAlpha = 0.9; starPath(x, 0, (y0 + y1) / 2 + 2, 8, 3.6, 5); x.fillStyle = c2; x.fill(); x.restore(); } }
    else if (k === 'hoodie') { rr(x, -g.bw * 0.26, y1 - g.torsoH * 0.38, g.bw * 0.52, g.torsoH * 0.28, 7); fs(x, shade(c1, -0.06), line, 2.5); x.lineWidth = 2.5; x.strokeStyle = rgba(c2, 1); [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(s * 6, y0 + 2); x.lineTo(s * 7, y0 + g.torsoH * 0.36); x.stroke(); ell(x, s * 7, y0 + g.torsoH * 0.38, 2.6, 2.6, 0); x.fillStyle = c2; x.fill(); }); }
    else if (k === 'shirt') { x.beginPath(); x.moveTo(0, y0 + 6); x.lineTo(0, y1); x.lineWidth = 2; x.strokeStyle = rgba(shade(c1, -0.4), 0.6); x.stroke(); [0.3, 0.55, 0.8].forEach(function (q) { ell(x, 4, y0 + g.torsoH * q, 2.2, 2.2, 0); x.fillStyle = rgba(shade(c1, -0.45), 0.8); x.fill(); }); }
    else if (k === 'sweater') { x.strokeStyle = rgba(shade(c1, -0.25), 0.55); x.lineWidth = 2; for (var i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(i * g.bw * 0.13, y1 - 10); x.lineTo(i * g.bw * 0.13, y1); x.stroke(); } x.beginPath(); x.moveTo(-g.bw, y1 - 11); x.lineTo(g.bw, y1 - 11); x.stroke(); for (var j = -1; j <= 1; j += 2) { x.beginPath(); x.moveTo(j * g.bw * 0.16, y0 + 12); for (var q = 0; q < 5; q++) x.lineTo(j * g.bw * 0.16 + (q % 2 ? 4 : -4), y0 + 16 + q * 7); x.stroke(); } }
    else if (k === 'jacket') { x.beginPath(); x.moveTo(-g.bw * 0.16, y0); x.lineTo(-g.bw * 0.08, y1); x.lineTo(g.bw * 0.08, y1); x.lineTo(g.bw * 0.16, y0); x.closePath(); x.fillStyle = c2; x.fill(); [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(s * g.bw * 0.14, y0); x.lineTo(s * g.bw * 0.3, y0 + g.torsoH * 0.32); x.lineTo(s * g.bw * 0.1, y0 + g.torsoH * 0.42); x.lineWidth = 2.5; x.strokeStyle = line; x.stroke(); }); }
    else if (k === 'dress') { x.fillStyle = c2; x.fillRect(-g.bw, g.hipY - g.torsoH * 0.3, g.bw * 2, 8); ell(x, 0, y0 - 1, g.bw * 0.2, 8, 0); fs(x, c.C.skin, line, 2.5); }
    else if (k === 'kimono') { x.beginPath(); x.moveTo(-g.bw * 0.3, y0); x.lineTo(g.bw * 0.12, y0 + g.torsoH * 0.55); x.moveTo(g.bw * 0.3, y0); x.lineTo(-g.bw * 0.02, y0 + g.torsoH * 0.42); x.lineWidth = 5; x.strokeStyle = shade(c1, -0.2); x.stroke(); x.fillStyle = c2; x.fillRect(-g.bw, g.hipY - g.torsoH * 0.36, g.bw * 2, g.torsoH * 0.22); x.beginPath(); x.moveTo(-g.bw, g.hipY - g.torsoH * 0.36); x.lineTo(g.bw, g.hipY - g.torsoH * 0.36); x.moveTo(-g.bw, g.hipY - g.torsoH * 0.14); x.lineTo(g.bw, g.hipY - g.torsoH * 0.14); x.lineWidth = 2.5; x.strokeStyle = ink(c2); x.stroke(); }
    else if (k === 'sailor') { x.beginPath(); x.moveTo(-g.bw * 0.62, y0 - 2); x.lineTo(g.bw * 0.62, y0 - 2); x.lineTo(g.bw * 0.5, y0 + g.torsoH * 0.24); x.lineTo(0, y0 + g.torsoH * 0.5); x.lineTo(-g.bw * 0.5, y0 + g.torsoH * 0.24); x.closePath(); fs(x, c2, ink(c2), 2.5); x.beginPath(); x.moveTo(-g.bw * 0.44, y0 + g.torsoH * 0.18); x.lineTo(0, y0 + g.torsoH * 0.4); x.lineTo(g.bw * 0.44, y0 + g.torsoH * 0.18); x.lineWidth = 2.5; x.strokeStyle = '#FFFFFF'; x.stroke(); x.beginPath(); x.moveTo(-g.bw * 0.16, y0); x.lineTo(0, y0 + g.torsoH * 0.26); x.lineTo(g.bw * 0.16, y0); x.closePath(); fs(x, c.C.skin, null); }
    x.restore();
    if (k === 'sailor') { x.save(); x.translate(0, y0 + g.torsoH * 0.46); [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(0, 0); x.lineTo(s * 13, -8); x.lineTo(s * 13, 8); x.closePath(); fs(x, '#E8455C', '#7A1F33', 2.5); }); x.beginPath(); x.moveTo(-3, 2); x.lineTo(-7, 18); x.moveTo(3, 2); x.lineTo(7, 18); x.lineWidth = 5; x.strokeStyle = '#E8455C'; x.stroke(); ell(x, 0, 0, 4.5, 4.5, 0); fs(x, '#E8455C', '#7A1F33', 2); x.restore(); }
    if (k === 'shirt') { [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(0, y0 + 1); x.lineTo(s * g.bw * 0.3, y0 - 3); x.lineTo(s * g.bw * 0.16, y0 + 13); x.closePath(); fs(x, c2, ink(c2), 2.5); }); }
    if (k === 'sweater') { rr(x, -g.bw * 0.22, y0 - 8, g.bw * 0.44, 13, 6); fs(x, shade(c1, -0.04), line, 2.5); }
    accBody(c);
  }
  // 帽T 的帽子：在頭後面
  function hood(c) { var x = c.x, g = c.g, T = c.L.top, c1 = T.color || '#FFFFFF'; ell(x, 0, g.hcY + g.hh * 0.32, g.hx * 1.12, g.hh * 0.92, 0); fs(x, soft(x, shade(c1, -0.08), g.top, g.chin), ink(c1), 3.5); }

  // ---------------------------------------------------------------- 手：跟原本桌寵一樣吃 pawL／pawR
  function handAt(c, s, k) {
    var g = c.g, t = c.t, sx = s * (g.bw * 0.5 - g.aw * 0.25), sy = g.yn + 9, La = g.La, out = g.bw * 0.5;
    var px = s * (out + 10), py = sy + La * 0.92;
    switch (k) {
      case 'wave': px = s * (out + La * 0.55); py = sy - La * 0.55 + Math.sin(t * 10) * 9; break;
      case 'up': px = s * (out + La * 0.28); py = sy - La * 0.92; break;
      case 'clap': var cl = Math.abs(Math.sin(t * 8)); px = s * (6 + cl * 18); py = sy + La * 0.42; break;
      case 'hold': px = s * g.bw * 0.34; py = sy + La * 0.6; break;
      case 'type': px = s * g.bw * 0.36; py = sy + La * 0.72 + (Math.sin(t * 16 + (s > 0 ? 1.6 : 0)) > 0 ? -5 : 0); break;
      case 'cover': px = s * g.ex; py = g.ey + 4; break;
      case 'point': px = s * (out + La * 0.95); py = sy + La * 0.12; break;
      case 'hug': px = s * g.bw * 0.16; py = sy + La * 0.4; break;
      case 'salute': px = s * g.ex * 1.25; py = g.ey - g.er * 1.6; break;
      case 'chin': px = s * g.hx * 0.22; py = g.chin - 2; break;
      case 'rub': px = s * g.hx * 0.5 + Math.sin(t * 10) * 5; py = g.hcY + g.hh * 0.25; break;
      case 'fist': px = s * (out + La * 0.45); py = sy + La * 0.18 + Math.sin(t * 7) * 6; break;
      case 'side': px = s * (out + La * 0.72); py = sy + La * 0.45; break;
      case 'heart': px = s * 12; py = g.top - 12; break;
      case 'swing': px = s * (out + 12); py = sy + La * 0.8 + Math.sin(t * 9 + (s > 0 ? Math.PI : 0)) * 12; break;
      default: if (k && typeof k === 'object') { px = clamp(k.x, -200, 200); py = clamp(k.y, -400, 20); }
    }
    return { sx: sx, sy: sy, px: px, py: py };
  }
  function arms(c) {
    var x = c.x, g = c.g, p = c.p, T = c.L.top || {}, sl = sleeveOf(T.kind || 'tee'), c1 = T.color || '#FFFFFF', line = ink(c1);
    [-1, 1].forEach(function (s) {
      var k = s < 0 ? p.pawL : p.pawR; if (k === 'none') return;
      var a = handAt(c, s, k), mx = (a.sx + a.px) / 2 + s * 6, my = (a.sy + a.py) / 2 + 4;
      x.save(); x.lineCap = 'round'; x.lineJoin = 'round';
      var path = function () { x.beginPath(); x.moveTo(a.sx, a.sy); x.quadraticCurveTo(mx, my, a.px, a.py); };
      path(); x.lineWidth = g.aw + 7; x.strokeStyle = c.C.skinLine; x.stroke(); x.lineWidth = g.aw; x.strokeStyle = c.C.skin; x.stroke();
      // 袖子
      var part = sl === 'short' || sl === 'puff' ? 0.42 : 0.86;
      x.save();
      x.beginPath(); x.moveTo(a.sx, a.sy);
      var qx = a.sx + (mx - a.sx) * part * 2 * 0.5, qy = a.sy + (my - a.sy) * part, ex = (1 - part) * (1 - part) * a.sx + 2 * (1 - part) * part * mx + part * part * a.px, ey = (1 - part) * (1 - part) * a.sy + 2 * (1 - part) * part * my + part * part * a.py;
      x.quadraticCurveTo(qx, qy, ex, ey);
      var sw = sl === 'wide' ? g.aw + 14 : sl === 'puff' ? g.aw + 10 : g.aw + 4;
      x.lineCap = sl === 'wide' ? 'square' : 'round'; x.lineWidth = sw + 6; x.strokeStyle = line; x.stroke(); x.lineWidth = sw; x.strokeStyle = shade(c1, 0.04); x.stroke();
      if (sl === 'long' && (T.kind === 'sweater' || T.kind === 'hoodie')) { ell(x, ex, ey, sw * 0.5, sw * 0.5, 0); x.fillStyle = shade(c1, -0.08); x.fill(); }
      x.restore();
      // 手
      ell(x, a.px, a.py, g.aw * 0.62, g.aw * 0.6, 0); fs(x, c.C.skin, c.C.skinLine, 3.2);
      x.restore();
    });
  }

  // ---------------------------------------------------------------- 頭髮
  // 後髮：far＝在身體後面（長髮、馬尾、雙馬尾）；near＝貼著頭的那一圈（在頭後面、身體前面）
  function hairBack(c, layer) {
    var x = c.x, g = c.g, L = c.L, k = (L.hair || {}).back || 'bob', t = c.t, line = c.C.hairLine, hx = g.hx, cy = g.hcY, top = g.top;
    if (k === 'none') return;
    var sw = Math.sin(t * 2.2) * 3;
    if (layer === 'far') {
      if (k === 'long' || k === 'wavy') {
        var yb = g.hipY + g.legH * 0.05;
        x.beginPath(); x.moveTo(-hx * 1.06, cy);
        if (k === 'wavy') { for (var i = 0; i <= 6; i++) { var q = i / 6; x.lineTo(-hx * (1.06 + q * 0.18) + Math.sin(q * 9 + t * 2) * 6, cy + (yb - cy) * q); } }
        else x.quadraticCurveTo(-hx * 1.24, (cy + yb) / 2, -hx * 1.18 + sw, yb);
        for (var j = 0; j <= 5; j++) { var u = j / 5; x.quadraticCurveTo(-hx * 1.18 + u * hx * 2.36 - hx * 0.2, yb + 12, -hx * 1.18 + u * hx * 2.36 + sw, yb - (j % 2 ? 8 : 0)); }
        if (k === 'wavy') { for (var i2 = 6; i2 >= 0; i2--) { var q2 = i2 / 6; x.lineTo(hx * (1.06 + q2 * 0.18) + Math.sin(q2 * 9 + t * 2 + 1) * 6, cy + (yb - cy) * q2); } }
        else x.quadraticCurveTo(hx * 1.24, (cy + yb) / 2, hx * 1.06, cy);
        x.closePath(); fs(x, hairFill(c, yb), line, 4);
      } else if (k === 'twin') {
        [-1, 1].forEach(function (s) {
          x.save(); x.translate(s * hx * 0.92, top + g.hh * 0.55); x.rotate(-s * (0.12 + Math.sin(t * 2 + s) * 0.06));
          var len = g.headH * 1.45 + g.torsoH * 0.3, wd = hx * 0.5;
          x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(s * wd * 1.6, len * 0.1, s * wd * 1.4, len * 0.75, s * wd * 0.3, len); x.bezierCurveTo(s * wd * 0.6, len * 0.7, s * wd * 0.1, len * 0.3, -s * wd * 0.2, len * 0.06); x.closePath();
          fs(x, hairFill(c, top + len), line, 4);
          x.restore();
        });
      } else if (k === 'pony') {
        x.save(); x.translate(hx * 0.55, top + g.hh * 0.35); x.rotate(-0.35 + Math.sin(t * 2.4) * 0.1);
        var ln = g.headH * 1.2, wd2 = hx * 0.48;
        x.beginPath(); x.moveTo(-wd2 * 0.3, 0); x.bezierCurveTo(wd2 * 2.2, ln * 0.05, wd2 * 1.6, ln * 0.7, wd2 * 0.9, ln); x.bezierCurveTo(wd2 * 0.7, ln * 0.6, wd2 * 0.2, ln * 0.3, -wd2 * 0.3, 0); x.closePath();
        fs(x, hairFill(c, top + ln), line, 4); x.restore();
      } else if (k === 'buns') {
        [-1, 1].forEach(function (s) { ell(x, s * hx * 0.66, top + g.hh * 0.12, hx * 0.36, hx * 0.34, 0); fs(x, hairFill(c, top + g.hh * 0.5), line, 4); x.beginPath(); x.arc(s * hx * 0.66, top + g.hh * 0.12, hx * 0.2, -2.6, -0.6); x.lineWidth = 2.5; x.strokeStyle = rgba(shade(c.C.h1, -0.3), 0.6); x.stroke(); });
      }
      return;
    }
    // near：貼著頭的後髮（比頭大一圈、往下到下巴附近）
    // 短髮、包包頭、馬尾、雙馬尾：後腦勺一圈到耳朵下面；鮑伯頭到下巴；長髮：到下巴下面一點（再下面的在身體後面那層）
    var shortish = k === 'short' || k === 'buns' || k === 'pony' || k === 'twin';
    var yb2 = shortish ? cy + g.hh * 0.5 : k === 'bob' ? g.chin + g.headH * 0.08 : g.chin + g.headH * 0.12;
    var wx = hx * (k === 'bob' ? 1.16 : shortish ? 1.07 : 1.1);
    x.beginPath(); x.moveTo(-wx, cy + g.hh * 0.05);
    x.bezierCurveTo(-wx * 1.02, top - g.hh * 0.18, wx * 1.02, top - g.hh * 0.18, wx, cy + g.hh * 0.05);
    if (k === 'bob') { x.quadraticCurveTo(wx * 1.06, yb2 - 10, wx * 0.92, yb2); x.quadraticCurveTo(0, yb2 + 8, -wx * 0.92, yb2); x.quadraticCurveTo(-wx * 1.06, yb2 - 10, -wx, cy + g.hh * 0.05); }
    else if (shortish) { x.quadraticCurveTo(wx * 1.02, yb2, wx * 0.7, yb2 + g.hh * 0.1); x.quadraticCurveTo(0, yb2 + g.hh * 0.3, -wx * 0.7, yb2 + g.hh * 0.1); x.quadraticCurveTo(-wx * 1.02, yb2, -wx, cy + g.hh * 0.05); }
    else { x.quadraticCurveTo(wx * 1.04, (cy + yb2) / 2, wx * 0.96, yb2); x.quadraticCurveTo(0, yb2 + 10, -wx * 0.96, yb2); x.quadraticCurveTo(-wx * 1.04, (cy + yb2) / 2, -wx, cy + g.hh * 0.05); }
    x.closePath(); fs(x, hairFill(c, yb2), line, 4);
    if (k === 'twin' || k === 'pony') { [-1, 1].forEach(function (s) { if (k === 'pony' && s < 0) return; x.save(); x.translate(s * hx * (k === 'pony' ? 0.6 : 0.95), top + g.hh * (k === 'pony' ? 0.32 : 0.55)); ell(x, 0, 0, 7, 7, 0); fs(x, (c.L.hat && c.L.hat.color) || '#E8758F', 'rgba(60,30,50,.6)', 2.5); x.restore(); }); }
  }
  // 前髮（瀏海）＋兩側鬢角
  function hairFront(c) {
    var x = c.x, g = c.g, L = c.L, H = L.hair || {}, k = H.front || 'straight', line = c.C.hairLine, hx = g.hx, top = g.top, cy = g.hcY;
    var eyeTop = g.ey - g.er * 1.45, wx = hx * 1.06, fill = hairFill(c, g.chin);
    var side = function (s, yb, w) {   // 鬢角
      x.beginPath(); x.moveTo(s * wx, cy - g.hh * 0.2); x.quadraticCurveTo(s * wx * 1.04, (cy + yb) / 2, s * (wx - w * 0.2), yb); x.quadraticCurveTo(s * (wx - w * 0.7), yb - 10, s * (wx - w), cy - g.hh * 0.05); x.closePath(); fs(x, fill, line, 3.5);
    };
    if (k !== 'none' && k !== 'short') { side(-1, g.chin + (k === 'center' ? 8 : -4), hx * 0.32); side(1, g.chin + (k === 'center' ? 8 : -4), hx * 0.32); }
    var pts;   // 瀏海下緣（從右到左），[u, y]
    if (k === 'straight') pts = [[1, cy - g.hh * 0.05], [0.75, eyeTop + 2], [0.5, eyeTop - 4], [0.25, eyeTop + 3], [0, eyeTop - 3], [-0.25, eyeTop + 3], [-0.5, eyeTop - 4], [-0.75, eyeTop + 2], [-1, cy - g.hh * 0.05]];
    else if (k === 'side') pts = [[1, cy], [0.72, eyeTop + 6], [0.4, eyeTop - 2], [0.1, eyeTop - 12], [-0.2, top + g.hh * 0.5], [-0.55, top + g.hh * 0.62], [-0.85, top + g.hh * 0.75], [-1, cy - g.hh * 0.15]];
    else if (k === 'center') pts = [[1, cy + g.hh * 0.1], [0.75, eyeTop - 2], [0.4, top + g.hh * 0.62], [0.08, top + g.hh * 0.3], [0, top + g.hh * 0.24], [-0.08, top + g.hh * 0.3], [-0.4, top + g.hh * 0.62], [-0.75, eyeTop - 2], [-1, cy + g.hh * 0.1]];
    else if (k === 'messy') pts = [[1, cy - g.hh * 0.05], [0.82, eyeTop + 4], [0.6, eyeTop - 14], [0.4, eyeTop + 6], [0.18, eyeTop - 16], [-0.05, eyeTop + 8], [-0.3, eyeTop - 14], [-0.52, eyeTop + 4], [-0.76, eyeTop - 12], [-1, cy - g.hh * 0.05]];
    else if (k === 'short') pts = [[1, cy - g.hh * 0.25], [0.7, top + g.hh * 0.6], [0.45, top + g.hh * 0.48], [0.2, top + g.hh * 0.62], [-0.05, top + g.hh * 0.46], [-0.3, top + g.hh * 0.6], [-0.6, top + g.hh * 0.45], [-1, cy - g.hh * 0.25]];
    else pts = [[1, cy - g.hh * 0.3], [0.5, top + g.hh * 0.38], [0, top + g.hh * 0.3], [-0.5, top + g.hh * 0.38], [-1, cy - g.hh * 0.3]];
    x.beginPath();
    x.moveTo(-wx, pts[pts.length - 1][1]);
    x.bezierCurveTo(-wx * 1.02, top - g.hh * 0.16, wx * 1.02, top - g.hh * 0.16, wx, pts[0][1]);
    var sharp = k === 'messy' || k === 'short';
    for (var i = 1; i < pts.length; i++) {
      var p0 = pts[i - 1], p1 = pts[i], X0 = p0[0] * wx, X1 = p1[0] * wx;
      if (sharp) x.quadraticCurveTo((X0 + X1) / 2 + 3, Math.min(p0[1], p1[1]) - 2, X1, p1[1]);
      else x.quadraticCurveTo((X0 + X1) / 2, Math.max(p0[1], p1[1]) + (k === 'straight' ? 2 : 4), X1, p1[1]);
    }
    x.closePath(); fs(x, fill, line, 4);
    // 髮絲與光澤
    x.save(); x.clip();
    x.strokeStyle = rgba(shade(c.C.h1, -0.35), 0.35); x.lineWidth = 2.2; x.lineCap = 'round';
    for (var j = 1; j < pts.length - 1; j += 2) { var px = pts[j][0] * wx; x.beginPath(); x.moveTo(px * 0.4, top + g.hh * 0.12); x.quadraticCurveTo(px * 0.9, (top + pts[j][1]) / 2, px, pts[j][1] - 3); x.stroke(); }
    x.beginPath(); x.ellipse(-hx * 0.1, top + g.hh * 0.42, hx * 0.62, g.hh * 0.16, -0.08, Math.PI * 1.08, Math.PI * 1.92); x.lineWidth = 5; x.strokeStyle = 'rgba(255,255,255,.45)'; x.stroke();
    x.restore();
    if (H.ahoge) { x.save(); x.translate(hx * 0.05, top + 2); x.rotate(Math.sin(c.t * 3) * 0.12); x.beginPath(); x.moveTo(-3, 2); x.bezierCurveTo(-6, -26, 18, -30, 14, -14); x.bezierCurveTo(10, -22, 2, -16, 4, 2); x.closePath(); fs(x, shade(c.C.h1, 0.05), line, 3); x.restore(); }
  }

  // ---------------------------------------------------------------- 耳朵
  function earsSide(c) {   // 一般耳朵、精靈耳：在頭的兩側（先畫，頭會蓋住一半）
    var x = c.x, g = c.g, k = (c.L.ears || {}).kind || 'human';
    if (k !== 'human' && k !== 'elf') return;
    [-1, 1].forEach(function (s) {
      x.save(); x.translate(s * g.hx * 0.96, g.ey + 2);
      if (k === 'elf') { x.rotate(s * (-0.35 + (s < 0 ? c.p.earL : c.p.earR) * RAD * 0.3)); x.beginPath(); x.moveTo(0, -10); x.quadraticCurveTo(s * 30, -22, s * 40, -34); x.quadraticCurveTo(s * 22, 4, 0, 12); x.closePath(); }
      else ell(x, s * 4, 0, 10, 13, 0);
      fs(x, shade(c.C.skin, -0.03), c.C.skinLine, 3.5);
      ell(x, s * (k === 'elf' ? 10 : 4), k === 'elf' ? -4 : 0, 4.5, 7, s * 0.3); x.fillStyle = rgba(shade(c.C.skin, -0.18), 0.6); x.fill();
      x.restore();
    });
  }
  function earsTop(c) {   // 動物耳朵：從頭頂冒出來（壓在前髮上面）
    var x = c.x, g = c.g, k = (c.L.ears || {}).kind || 'human', col = c.C.ear, line = ink(col), inner = mix(c.C.blush, '#FFFFFF', 0.25), p = c.p;
    if (k === 'human' || k === 'elf') return;
    [-1, 1].forEach(function (s) {
      var ang = ((s < 0 ? p.earL : p.earR) || 0) * RAD, tw = Math.sin(c.t * 2.2 + s) * 2 * RAD;
      x.save();
      if (k === 'dog') {
        x.translate(s * g.hx * 0.86, g.top + g.hh * 0.35); x.rotate(s * (0.25 + ang * 0.5) + tw);
        x.beginPath(); x.moveTo(-s * 6, -6); x.bezierCurveTo(s * 26, -10, s * 30, g.hh * 0.9, s * 14, g.hh * 1.0); x.bezierCurveTo(s * 2, g.hh * 0.95, -s * 6, g.hh * 0.4, -s * 6, -6); x.closePath(); fs(x, soft(x, col, 0, g.hh), line, 3.8);
        x.restore(); return;
      }
      x.translate(s * g.hx * (k === 'bunny' ? 0.36 : k === 'bear' ? 0.7 : 0.58), g.top + g.hh * (k === 'bear' ? 0.2 : 0.16));
      x.rotate(s * (k === 'bunny' ? 0.16 : 0.34) + s * ang + tw);
      var eh = k === 'bunny' ? g.headH * 0.62 : k === 'fox' ? g.headH * 0.4 : g.headH * 0.3, ew = k === 'bunny' ? g.hx * 0.26 : k === 'fox' ? g.hx * 0.36 : g.hx * 0.3;
      if (k === 'bear') { ell(x, 0, -ew * 0.4, ew * 0.85, ew * 0.8, 0); fs(x, col, line, 3.8); ell(x, 0, -ew * 0.35, ew * 0.45, ew * 0.42, 0); x.fillStyle = inner; x.fill(); x.restore(); return; }
      if (k === 'bunny') { x.beginPath(); x.moveTo(-ew, 6); x.bezierCurveTo(-ew * 1.3, -eh * 0.6, -ew * 0.5, -eh, 0, -eh); x.bezierCurveTo(ew * 0.5, -eh, ew * 1.3, -eh * 0.6, ew, 6); x.closePath(); fs(x, soft(x, col, -eh, 0), line, 3.8); x.beginPath(); x.moveTo(-ew * 0.45, 0); x.bezierCurveTo(-ew * 0.7, -eh * 0.55, -ew * 0.3, -eh * 0.85, 0, -eh * 0.85); x.bezierCurveTo(ew * 0.3, -eh * 0.85, ew * 0.7, -eh * 0.55, ew * 0.45, 0); x.closePath(); x.fillStyle = inner; x.fill(); x.restore(); return; }
      x.beginPath(); x.moveTo(-ew, eh * 0.25); x.quadraticCurveTo(-ew * 0.55, -eh * 0.6, 0, -eh); x.quadraticCurveTo(ew * 0.55, -eh * 0.6, ew, eh * 0.25); x.closePath(); fs(x, soft(x, col, -eh, 0), line, 3.8);
      x.beginPath(); x.moveTo(-ew * 0.55, eh * 0.15); x.quadraticCurveTo(-ew * 0.3, -eh * 0.45, 0, -eh * 0.72); x.quadraticCurveTo(ew * 0.3, -eh * 0.45, ew * 0.55, eh * 0.15); x.closePath(); x.fillStyle = k === 'fox' ? 'rgba(255,255,255,.85)' : inner; x.fill();
      if (k === 'fox') { x.beginPath(); x.moveTo(-ew * 0.18, -eh * 0.82); x.lineTo(0, -eh); x.lineTo(ew * 0.18, -eh * 0.82); x.closePath(); x.fillStyle = rgba(shade(col, -0.35), 0.9); x.fill(); }
      x.restore();
    });
  }
  // ---------------------------------------------------------------- 角
  function horns(c) {
    var x = c.x, g = c.g, H = c.L.horns || {}, k = H.kind || 'none', col = H.color || '#FFF3D6', line = ink(col);
    if (k === 'none') return;
    if (k === 'unicorn') { x.save(); x.translate(0, g.top + 6); x.beginPath(); x.moveTo(-9, 4); x.lineTo(0, -g.headH * 0.42); x.lineTo(9, 4); x.closePath(); var gg = x.createLinearGradient(-9, 0, 9, -40); gg.addColorStop(0, '#FFFFFF'); gg.addColorStop(1, col); fs(x, gg, line, 3); x.save(); x.clip(); x.strokeStyle = rgba(shade(col, -0.3), 0.5); x.lineWidth = 2; for (var i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-10, -i * 9); x.lineTo(10, -i * 9 - 6); x.stroke(); } x.restore(); x.restore(); return; }
    [-1, 1].forEach(function (s) {
      x.save(); x.translate(s * g.hx * 0.42, g.top + g.hh * 0.18); x.rotate(s * 0.3);
      var hh = k === 'nub' ? g.headH * 0.14 : k === 'crystal' ? g.headH * 0.3 : g.headH * 0.34, hw = g.hx * 0.15;
      x.beginPath();
      if (k === 'demon') { x.moveTo(-hw, 6); x.bezierCurveTo(-hw, -hh * 0.6, s * hw * 2.4, -hh * 0.9, s * hw * 2.2, -hh * 1.05); x.bezierCurveTo(s * hw * 1.2, -hh * 0.7, hw * 0.6, -hh * 0.3, hw, 6); }
      else if (k === 'antler') { x.moveTo(-hw * 0.4, 6); x.lineTo(-hw * 0.3, -hh); x.lineTo(hw * 0.1, -hh * 0.62); x.lineTo(s * hw * 1.4, -hh * 0.85); x.lineTo(hw * 0.4, -hh * 0.35); x.lineTo(hw * 0.4, 6); }
      else { x.moveTo(-hw, 6); x.lineTo(-hw * 0.35, -hh * 0.7); x.lineTo(0, -hh); x.lineTo(hw * 0.35, -hh * 0.7); x.lineTo(hw, 6); }
      x.closePath();
      var g2 = x.createLinearGradient(-hw, -hh, hw, 0); g2.addColorStop(0, '#FFFFFF'); g2.addColorStop(0.45, col); g2.addColorStop(1, shade(col, -0.25));
      fs(x, g2, line, 3.2);
      if (k === 'crystal') { x.beginPath(); x.moveTo(-hw * 0.2, 0); x.lineTo(0, -hh * 0.85); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.8)'; x.stroke(); }
      x.restore();
    });
  }
  // ---------------------------------------------------------------- 尾巴、翅膀
  function tail(c) {
    var x = c.x, g = c.g, k = (c.L.tail || {}).kind || 'none', col = c.C.tail, line = ink(col), t = c.t, wag = Math.sin(t * 3) * 10 + (c.p.tail || 0);
    if (k === 'none') return;
    x.save(); x.translate(g.bw * 0.32, g.hipY - 6); x.rotate(wag * RAD * 0.35);
    if (k === 'bunny') { ell(x, 8, 0, 17, 16, 0); fs(x, soft(x, shade(col, 0.4), -16, 16), line, 3.5); }
    else if (k === 'fox') { x.beginPath(); x.moveTo(0, 4); x.bezierCurveTo(30, 10, 70, -20, 62, -70); x.bezierCurveTo(48, -50, 30, -40, 2, -10); x.closePath(); fs(x, soft(x, col, -70, 10), line, 3.8); x.beginPath(); x.moveTo(62, -70); x.bezierCurveTo(58, -56, 52, -50, 46, -46); x.bezierCurveTo(52, -60, 56, -64, 62, -70); x.fillStyle = '#FFFFFF'; x.fill(); }
    else if (k === 'cat' || k === 'devil') {
      x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(30, 8, 50, -30, 34, -62); x.lineWidth = 14; x.strokeStyle = line; x.stroke(); x.lineWidth = 9; x.strokeStyle = k === 'devil' ? '#2E2A3A' : col; x.stroke();
      if (k === 'devil') { x.save(); x.translate(34, -64); x.rotate(-0.4); x.beginPath(); x.moveTo(0, -14); x.quadraticCurveTo(12, -2, 0, 6); x.quadraticCurveTo(-12, -2, 0, -14); fs(x, '#E8455C', '#5A1426', 3); x.restore(); }
    } else if (k === 'dragon') { x.beginPath(); x.moveTo(-4, -14); x.quadraticCurveTo(40, -18, 70, -42); x.quadraticCurveTo(44, 6, -4, 14); x.closePath(); fs(x, soft(x, col, -42, 14), line, 3.8); for (var q = 0; q < 3; q++) { x.save(); x.translate(18 + q * 17, -15 - q * 8); x.beginPath(); x.moveTo(-5, 3); x.lineTo(0, -10); x.lineTo(5, 3); x.closePath(); fs(x, shade(col, 0.4), line, 2.2); x.restore(); } }
    x.restore();
  }
  function wings(c) {
    var x = c.x, g = c.g, W = c.L.wings || {}, k = W.kind || 'none', col = W.color || '#FFFFFF', p = c.p;
    if (k === 'none') return;
    var flap = Math.sin((p.wing || 0) * TAU) * 0.3 + Math.sin(c.t * 2) * 0.05;
    [-1, 1].forEach(function (s) {
      x.save(); x.translate(s * g.bw * 0.3, g.yn + g.torsoH * 0.3); x.rotate(s * (-0.2 - flap));
      var ww = g.bw * 1.25, wh = g.torsoH * 1.05;
      x.beginPath();
      if (k === 'angel') { x.moveTo(0, 0); x.bezierCurveTo(s * ww * 0.4, -wh * 1.1, s * ww * 1.1, -wh * 0.9, s * ww, -wh * 0.2); for (var f = 0; f < 4; f++) { var q = f / 3; x.quadraticCurveTo(s * ww * (1 - q * 0.3), wh * (0.1 + q * 0.12), s * ww * (0.75 - q * 0.25), wh * (0.05 + q * 0.18)); } x.closePath(); fs(x, soft(x, col, -wh, wh), rgba(shade(col, -0.45), 0.6), 3); }
      else if (k === 'devil') { x.moveTo(0, 0); x.lineTo(s * ww * 0.35, -wh); x.lineTo(s * ww, -wh * 0.55); x.quadraticCurveTo(s * ww * 0.8, -wh * 0.2, s * ww * 0.82, wh * 0.05); x.quadraticCurveTo(s * ww * 0.6, wh * 0.05, s * ww * 0.55, wh * 0.28); x.quadraticCurveTo(s * ww * 0.4, wh * 0.1, s * ww * 0.3, wh * 0.12); x.closePath(); fs(x, col === '#FFFFFF' ? '#3A2B56' : col, '#140E22', 3); }
      else { ell(x, s * ww * 0.5, -wh * 0.4, ww * 0.55, wh * 0.42, s * -0.5); x.fillStyle = rgba(col === '#FFFFFF' ? '#BFF3FF' : col, 0.45); x.fill(); x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke(); ell(x, s * ww * 0.35, wh * 0.15, ww * 0.32, wh * 0.24, s * 0.5); x.fillStyle = rgba(col === '#FFFFFF' ? '#FFC6E8' : col, 0.4); x.fill(); x.stroke(); }
      x.restore();
    });
  }

  // ---------------------------------------------------------------- 帽子、配件
  function hat(c) {
    var x = c.x, g = c.g, H = c.L.hat || {}, k = H.kind || 'none', col = H.color || '#E8758F', line = ink(col), hx = g.hx, top = g.top, t = c.t;
    if (k === 'none') return;
    x.save();
    if (k === 'beret') { x.translate(-hx * 0.08, top + g.hh * 0.18); x.rotate(-0.12); ell(x, 0, 0, hx * 0.92, g.hh * 0.34, 0); fs(x, soft(x, col, -g.hh * 0.3, g.hh * 0.3), line, 3.8); x.beginPath(); x.moveTo(0, -g.hh * 0.34); x.lineTo(2, -g.hh * 0.48); x.lineWidth = 4; x.strokeStyle = line; x.stroke(); }
    else if (k === 'cap') { x.translate(0, top + g.hh * 0.32); x.beginPath(); x.moveTo(-hx * 1.02, 4); x.bezierCurveTo(-hx * 1.02, -g.hh * 0.75, hx * 1.02, -g.hh * 0.75, hx * 1.02, 4); x.closePath(); fs(x, soft(x, col, -g.hh * 0.6, 4), line, 3.8); x.beginPath(); x.moveTo(-hx * 0.2, 2); x.quadraticCurveTo(hx * 0.55, -6, hx * 1.35, 10); x.quadraticCurveTo(hx * 0.6, 14, -hx * 0.2, 8); x.closePath(); fs(x, shade(col, -0.12), line, 3.5); ell(x, 0, -g.hh * 0.56, 5, 3.5, 0); x.fillStyle = line; x.fill(); }
    else if (k === 'beanie') { x.translate(0, top + g.hh * 0.36); x.beginPath(); x.moveTo(-hx * 1.04, 6); x.bezierCurveTo(-hx * 1.04, -g.hh * 0.85, hx * 1.04, -g.hh * 0.85, hx * 1.04, 6); x.closePath(); fs(x, soft(x, col, -g.hh * 0.7, 6), line, 3.8); rr(x, -hx * 1.06, -6, hx * 2.12, 16, 8); fs(x, shade(col, -0.08), line, 3.2); x.save(); x.strokeStyle = rgba(shade(col, -0.3), 0.45); x.lineWidth = 2; for (var i = -5; i <= 5; i++) { x.beginPath(); x.moveTo(i * hx * 0.19, -4); x.lineTo(i * hx * 0.19, 8); x.stroke(); } x.restore(); ell(x, 0, -g.hh * 0.66, 13, 12, 0); fs(x, '#FFFFFF', line, 3); }
    else if (k === 'witch') { x.translate(hx * 0.05, top + g.hh * 0.22); x.rotate(-0.1); ell(x, 0, 0, hx * 1.4, 12, 0); fs(x, '#2C2140', '#140E22', 3.5); x.beginPath(); x.moveTo(-hx * 0.62, -2); x.quadraticCurveTo(-hx * 0.1, -g.headH * 0.55, hx * 0.62, -g.headH * 0.72 + Math.sin(t * 2) * 3); x.quadraticCurveTo(hx * 0.2, -g.headH * 0.3, hx * 0.62, -2); x.closePath(); fs(x, '#3A2B56', '#140E22', 3.5); x.fillStyle = col; x.fillRect(-hx * 0.6, -12, hx * 1.22, 9); }
    else if (k === 'ribbon') { x.translate(hx * 0.5, top + g.hh * 0.2); x.rotate(0.2); [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(s * 30, -26, s * 44, -6, s * 38, 10); x.bezierCurveTo(s * 26, 16, s * 10, 8, 0, 0); x.closePath(); fs(x, soft(x, col, -20, 14), line, 3.2); }); ell(x, 0, 2, 7, 8, 0); fs(x, shade(col, -0.1), line, 3); }
    else if (k === 'flowers') { x.translate(0, top + g.hh * 0.24); for (var f = -3; f <= 3; f++) { var fx = f * hx * 0.3, fy = Math.abs(f) * 4 - 2; x.save(); x.translate(fx, fy); for (var p2 = 0; p2 < 5; p2++) { x.save(); x.rotate(p2 * TAU / 5); ell(x, 0, -7, 5, 7, 0); x.fillStyle = f % 2 ? '#FFFFFF' : col; x.fill(); x.restore(); } ell(x, 0, 0, 3.5, 3.5, 0); x.fillStyle = '#FFD34D'; x.fill(); x.restore(); if (f < 3) { ell(x, fx + hx * 0.15, fy + 6, 5, 2.5, 0.4); x.fillStyle = '#7FC35A'; x.fill(); } } }
    else if (k === 'tiara') { x.translate(0, top + g.hh * 0.16); x.beginPath(); x.moveTo(-hx * 0.5, 6); x.lineTo(-hx * 0.52, -10); x.lineTo(-hx * 0.25, -2); x.lineTo(0, -22); x.lineTo(hx * 0.25, -2); x.lineTo(hx * 0.52, -10); x.lineTo(hx * 0.5, 6); x.quadraticCurveTo(0, 0, -hx * 0.5, 6); x.closePath(); x.shadowColor = '#FFE38A'; x.shadowBlur = 10; fs(x, '#FFD34D', '#A87B1A', 3); x.shadowBlur = 0; ell(x, 0, -8, 4.5, 4.5, 0); x.fillStyle = col; x.fill(); }
    x.restore();
  }
  function has(c, a) { var l = c.L.acc && c.L.acc.list; return !!(l && l.indexOf(a) >= 0); }
  function accHead(c) {
    var x = c.x, g = c.g, col = (c.L.acc && c.L.acc.color) || '#FFE38A';
    if (has(c, 'glasses')) { x.save(); x.lineWidth = 3.5; x.strokeStyle = '#3A2B3E'; [-1, 1].forEach(function (s) { ell(x, s * g.ex, g.ey, g.er * 1.55, g.er * 1.45, 0); x.fillStyle = 'rgba(220,240,255,.18)'; x.fill(); x.stroke(); }); x.beginPath(); x.moveTo(-g.ex + g.er * 1.55, g.ey - 2); x.quadraticCurveTo(0, g.ey - 8, g.ex - g.er * 1.55, g.ey - 2); x.stroke(); x.restore(); }
    if (has(c, 'clip')) { x.save(); x.translate(-g.hx * 0.62, g.top + g.hh * 0.62); x.rotate(-0.3); starPath(x, 0, 0, 10, 4.5, 5); fs(x, col, ink(col), 2.5); x.restore(); }
    if (has(c, 'phones')) { x.save(); x.lineWidth = 8; x.lineCap = 'round'; x.strokeStyle = '#3A3F52'; x.beginPath(); x.arc(0, g.hcY, g.hx * 1.08, Math.PI * 1.06, Math.PI * 1.94); x.stroke(); [-1, 1].forEach(function (s) { ell(x, s * g.hx * 1.04, g.hcY + 4, 12, 17, 0); fs(x, col, '#2A2E3E', 3.5); }); x.restore(); }
  }
  function accBody(c) {
    var x = c.x, g = c.g, col = (c.L.acc && c.L.acc.color) || '#FFE38A';
    if (has(c, 'choker')) { rr(x, -g.bw * 0.15, g.chin - 6, g.bw * 0.3, 7, 3); fs(x, '#2E2A3A', null); ell(x, 0, g.chin + 3, 3.5, 3.5, 0); x.fillStyle = col; x.fill(); }
    if (has(c, 'necklace')) { x.beginPath(); x.moveTo(-g.bw * 0.2, g.yn + 1); x.quadraticCurveTo(0, g.yn + g.torsoH * 0.32, g.bw * 0.2, g.yn + 1); x.lineWidth = 2; x.strokeStyle = '#C9A36B'; x.stroke(); heartPath(x, 0, g.yn + g.torsoH * 0.24, 6); fs(x, col, ink(col), 2); }
    if (has(c, 'scarf')) { rr(x, -g.bw * 0.36, g.yn - 7, g.bw * 0.72, 15, 7); fs(x, col, ink(col), 3); rr(x, g.bw * 0.08, g.yn + 2, 12, g.torsoH * 0.5, 5); fs(x, col, ink(col), 3); }
    if (has(c, 'bag')) { x.beginPath(); x.moveTo(-g.bw * 0.42, g.yn + 4); x.lineTo(g.bw * 0.36, g.hipY - g.torsoH * 0.12); x.lineWidth = 3.5; x.strokeStyle = '#6B4A3A'; x.stroke(); rr(x, g.bw * 0.22, g.hipY - g.torsoH * 0.22, g.bw * 0.4, g.torsoH * 0.32, 6); fs(x, col, ink(col), 3); }
  }

  // ---------------------------------------------------------------- 臉（眼睛、眉毛、腮紅、嘴、汗、淚）
  function eyePath(x, cx, cy, rx, ry, s, shape, topOnly) {
    if (shape === 'round' || shape === 'sparkle' || shape === 'bean') { x.beginPath(); if (topOnly) x.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92); else x.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); return; }
    var oy = shape === 'sharp' ? -ry * 0.35 : shape === 'droopy' ? ry * 0.32 : shape === 'almond' ? -ry * 0.08 : 0, iy = shape === 'sharp' ? ry * 0.18 : shape === 'droopy' ? -ry * 0.12 : 0;
    var ox = cx + s * rx * 1.08, ix = cx - s * rx * 1.02, tt = shape === 'sleepy' ? cy - ry * 0.45 : cy - ry * 1.2;
    x.beginPath(); x.moveTo(ix, cy + iy);
    x.bezierCurveTo(ix, tt, ox - s * rx * 0.3, tt - (shape === 'sharp' ? ry * 0.1 : 0), ox, cy + oy);
    if (topOnly) return;
    x.bezierCurveTo(ox - s * rx * 0.1, cy + ry * 1.15, ix + s * rx * 0.2, cy + ry * 1.2, ix, cy + iy);
    x.closePath();
  }
  function faceFeatures(c) {
    var x = c.x, g = c.g, L = c.L, p = c.p, C = c.C, E = L.eyes || {}, shape = E.shape || 'round';
    var er = g.er, lx = clamp(p.lookX || 0, -1.5, 1.5) * er * 0.3, ly = clamp(p.lookY || 0, -1.5, 1.5) * er * 0.25, open = clamp(1 - (p.blink || 0), 0, 1);
    var dark = shade(C.eye, -0.62);
    function eye(s) {
      var cx = s * g.ex + lx * 0.5, cy = g.ey + ly * 0.3, kind = p.eyes || 'open';
      if (kind === 'wink') kind = s < 0 ? 'open' : 'happy';
      x.save();
      var openish = { open: 1, wide: 1, sleepy: 1, sad: 1, angry: 1, teary: 1 };
      if (openish[kind] && open > 0.28) {
        var rx = er * (kind === 'wide' ? 1.08 : 0.95), ry = er * (shape === 'bean' ? 0.95 : 1.22) * (kind === 'wide' ? 1.12 : 1) * (kind === 'sleepy' ? 0.6 : 1) * Math.max(0.1, open);
        if (shape === 'bean') { ell(x, cx, cy, rx * 0.55, ry * 0.7, 0); x.fillStyle = dark; x.fill(); ell(x, cx - rx * 0.18, cy - ry * 0.25, rx * 0.16, ry * 0.18, 0); x.fillStyle = 'rgba(255,255,255,.9)'; x.fill(); }
        else {
          eyePath(x, cx, cy, rx, ry, s, shape); x.fillStyle = '#FFFFFF'; x.fill();
          x.save(); eyePath(x, cx, cy, rx, ry, s, shape); x.clip();
          var ix = cx + lx, iy = cy + ly + ry * 0.08, ir = rx * 0.82;
          var ig = x.createLinearGradient(0, iy - ry, 0, iy + ry); ig.addColorStop(0, shade(C.eye, -0.45)); ig.addColorStop(0.55, C.eye); ig.addColorStop(1, shade(C.eye, 0.45));
          ell(x, ix, iy, ir, ry * 1.05, 0); x.fillStyle = ig; x.fill();
          ell(x, ix, iy - ry * 0.12, ir * 0.48, ry * 0.5, 0); x.fillStyle = rgba(dark, 0.85); x.fill();
          ell(x, ix - ir * 0.35, iy - ry * 0.42, ir * 0.36, ry * 0.3, -0.3); x.fillStyle = 'rgba(255,255,255,.95)'; x.fill();
          ell(x, ix + ir * 0.38, iy + ry * 0.42, ir * 0.16, ry * 0.12, 0); x.fillStyle = 'rgba(255,255,255,.85)'; x.fill();
          if (shape === 'sparkle') { starPath(x, ix + ir * 0.2, iy + ry * 0.1, ir * 0.36, ir * 0.14, 4); x.fillStyle = 'rgba(255,255,255,.95)'; x.fill(); }
          x.restore();
          // 上睫毛線
          eyePath(x, cx, cy, rx, ry, s, shape, true); x.lineWidth = shape === 'sleepy' ? 4 : 4.8; x.lineCap = 'round'; x.strokeStyle = dark; x.stroke();
          if (shape === 'sharp' || shape === 'almond') { x.beginPath(); x.moveTo(cx + s * rx * 1.05, cy + (shape === 'sharp' ? -ry * 0.35 : -ry * 0.08)); x.lineTo(cx + s * rx * 1.4, cy - ry * (shape === 'sharp' ? 0.72 : 0.45)); x.lineWidth = 3.5; x.stroke(); }
        }
        if (kind === 'sleepy' || kind === 'sad' || kind === 'angry') { x.lineWidth = 4.5; x.strokeStyle = dark; x.lineCap = 'round'; var tilt = kind === 'angry' ? s * 0.35 : kind === 'sad' ? -s * 0.3 : 0; x.beginPath(); x.moveTo(cx - rx * 1.05, cy - ry * 0.75 + rx * tilt); x.lineTo(cx + rx * 1.05, cy - ry * 0.75 - rx * tilt); x.stroke(); }
        if (kind === 'teary') { ell(x, cx, cy + ry * 0.9, rx * 0.95, ry * 0.3, 0); x.fillStyle = 'rgba(160,220,255,.75)'; x.fill(); }
      } else if (kind === 'heart') { heartPath(x, cx, cy, er * 1.05); x.fillStyle = '#FF6F9F'; x.fill(); }
      else if (kind === 'star') { starPath(x, cx, cy, er * 1.1, er * 0.48, 5); x.fillStyle = '#FFD34D'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = rgba(dark, 0.6); x.stroke(); }
      else if (kind === 'spiral') { x.lineWidth = 3.5; x.strokeStyle = dark; x.beginPath(); for (var a = 0; a < 12; a += 0.3) { var r = er * 0.08 * a; x.lineTo(cx + Math.cos(a + c.t * 6) * r, cy + Math.sin(a + c.t * 6) * r); } x.stroke(); }
      else if (kind === 'dot') { ell(x, cx, cy, er * 0.3, er * 0.36, 0); x.fillStyle = dark; x.fill(); }
      else if (kind === 'line') { x.lineWidth = 4.5; x.lineCap = 'round'; x.strokeStyle = dark; x.beginPath(); x.moveTo(cx - er * 0.75, cy); x.lineTo(cx + er * 0.75, cy); x.stroke(); }
      else if (kind === 'x') { x.lineWidth = 4.5; x.lineCap = 'round'; x.strokeStyle = dark; x.beginPath(); x.moveTo(cx - er * 0.5, cy - er * 0.5); x.lineTo(cx + er * 0.5, cy + er * 0.5); x.moveTo(cx + er * 0.5, cy - er * 0.5); x.lineTo(cx - er * 0.5, cy + er * 0.5); x.stroke(); }
      else if (kind === 'focus') { x.lineWidth = 4.5; x.lineCap = 'round'; x.strokeStyle = dark; x.beginPath(); x.moveTo(cx - s * er * 0.7, cy - er * 0.45); x.lineTo(cx + s * er * 0.2, cy); x.lineTo(cx - s * er * 0.7, cy + er * 0.45); x.stroke(); }
      else {   // closed／happy／sleep／眨眼中
        x.lineWidth = 4.8; x.lineCap = 'round'; x.strokeStyle = dark; x.beginPath();
        if (kind === 'happy') x.arc(cx, cy + er * 0.5, er * 0.78, Math.PI * 1.15, Math.PI * 1.85);
        else x.arc(cx, cy - er * 0.2, er * 0.78, Math.PI * 0.15, Math.PI * 0.85);
        x.stroke();
        if (shape === 'sharp' || shape === 'almond') { x.beginPath(); x.moveTo(cx + s * er * 0.72, cy + (kind === 'happy' ? -er * 0.05 : er * 0.15)); x.lineTo(cx + s * er * 1.05, cy - er * 0.2); x.lineWidth = 3; x.stroke(); }
      }
      x.restore();
    }
    eye(-1); eye(1);
    // 腮紅
    var bs = (L.blush || {}).shape || 'soft', bk2 = clamp((p.blush == null ? 0.6 : p.blush) / 0.6, 0, 2);
    if (bs !== 'none' && bk2 > 0) {
      x.save();
      [-1, 1].forEach(function (s) {
        var bx = s * g.hx * 0.56, by2 = g.ey + er * 1.45;
        if (bs === 'soft') { var bg = x.createRadialGradient(bx, by2, 0, bx, by2, er * 1.3); bg.addColorStop(0, rgba(C.blush, Math.min(0.85, 0.55 * bk2))); bg.addColorStop(1, rgba(C.blush, 0)); x.fillStyle = bg; x.fillRect(bx - er * 1.4, by2 - er * 1.4, er * 2.8, er * 2.8); }
        else if (bs === 'round') { ell(x, bx, by2, er * 0.82, er * 0.5, 0); x.fillStyle = rgba(C.blush, Math.min(0.8, 0.5 * bk2)); x.fill(); }
        else if (bs === 'lines') { x.strokeStyle = rgba(shade(C.blush, -0.2), Math.min(0.9, 0.7 * bk2)); x.lineWidth = 2.5; x.lineCap = 'round'; for (var i = -1; i <= 1; i++) { x.beginPath(); x.moveTo(bx + i * 6 - 2, by2 + 4); x.lineTo(bx + i * 6 + 3, by2 - 4); x.stroke(); } }
        else if (bs === 'heart') { heartPath(x, bx, by2, er * 0.45); x.fillStyle = rgba(C.blush, Math.min(0.9, 0.6 * bk2)); x.fill(); }
      });
      x.restore();
    }
    mouth(c, lx * 0.4, g.my);
    if (p.sweat > 0) { x.save(); x.globalAlpha *= p.sweat; dropPath(x, g.hx * 0.78, g.hcY - g.hh * 0.35, 10); x.fillStyle = '#9ED8FF'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = 'rgba(60,120,180,.6)'; x.stroke(); x.restore(); }
    if (p.tears > 0) { x.save(); x.globalAlpha *= p.tears; [-1, 1].forEach(function (s) { var yy = g.ey + er * 1.2 + ((c.t * 60) % 36); dropPath(x, s * (g.ex + er * 0.3), yy, 7); x.fillStyle = 'rgba(140,210,255,.9)'; x.fill(); }); x.restore(); }
  }
  // 眉毛：畫在瀏海上面（動漫常見的透出來的眉毛），才看得到表情
  function brows(c) {
    var x = c.x, g = c.g, L = c.L, p = c.p, C = c.C, er = g.er, shape = (L.eyes || {}).shape || 'round', lx = clamp(p.lookX || 0, -1.5, 1.5) * er * 0.3;
    var bk = (L.brows || {}).shape || 'soft';
    if (bk !== 'none') {
      x.save(); x.globalAlpha *= 0.92; x.lineCap = 'round'; x.strokeStyle = C.brow; x.fillStyle = C.brow;
      var by = g.ey - er * 1.95 + (shape === 'sleepy' ? er * 0.35 : 0), bl = er * (bk === 'short' ? 0.35 : 0.95), tilt = (p.brow || 0);
      [-1, 1].forEach(function (s) {
        var cx = s * g.ex + lx * 0.3;
        if (bk === 'short') { ell(x, cx - s * er * 0.2, by - 3 + tilt * 3, er * 0.36, er * 0.22, -s * tilt * 0.3); x.fill(); return; }
        var lw = bk === 'thick' ? 6.5 : bk === 'straight' ? 4 : 3.6, inner = -s, a = tilt * er * 0.42, arch = bk === 'arched' ? er * 0.55 : bk === 'straight' ? 0 : er * 0.28;
        x.lineWidth = lw; x.beginPath();
        x.moveTo(cx + inner * bl, by + a * 1 + (bk === 'arched' ? 2 : 0));
        x.quadraticCurveTo(cx, by - arch, cx - inner * bl, by - a * 0.6 + (bk === 'arched' ? -1 : 2));
        x.stroke();
      });
      x.restore();
    }
  }
  function mouth(c, mx, my) {
    var x = c.x, p = c.p, g = c.g, s = g.headW * 0.042, kind = p.mouth || 'smile', o = clamp(p.mouthOpen || 0, 0, 1), base = (c.L.mouth || {}).shape || 'smile', line = '#5A2A3A';
    x.save(); x.lineWidth = 3.8; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = line;
    if ((kind === 'smile' || kind === 'cat') && o < 0.05) kind = base === 'smile' && kind === 'cat' ? 'cat' : base;
    if (kind === 'smile') { x.beginPath(); x.moveTo(mx - s * 1.1, my - s * 0.1); x.quadraticCurveTo(mx, my + s * 1.1, mx + s * 1.1, my - s * 0.1); x.stroke(); if (o > 0.05) { x.beginPath(); x.moveTo(mx - s * 0.8, my + s * 0.2); x.quadraticCurveTo(mx, my + s * (0.5 + o * 1.8), mx + s * 0.8, my + s * 0.2); x.closePath(); x.fillStyle = '#B8405E'; x.fill(); } }
    else if (kind === 'cat') { x.beginPath(); x.moveTo(mx - s * 1.3, my - s * 0.15); x.quadraticCurveTo(mx - s * 0.65, my + s * 0.9, mx, my); x.quadraticCurveTo(mx + s * 0.65, my + s * 0.9, mx + s * 1.3, my - s * 0.15); x.stroke(); }
    else if (kind === 'small') { x.beginPath(); x.moveTo(mx - s * 0.5, my + s * 0.1); x.quadraticCurveTo(mx, my + s * 0.55, mx + s * 0.5, my + s * 0.1); x.stroke(); }
    else if (kind === 'fang') { x.beginPath(); x.moveTo(mx - s * 1.1, my - s * 0.1); x.quadraticCurveTo(mx, my + s * 1.1, mx + s * 1.1, my - s * 0.1); x.stroke(); x.beginPath(); x.moveTo(mx + s * 0.35, my + s * 0.36); x.lineTo(mx + s * 0.55, my + s * 0.95); x.lineTo(mx + s * 0.78, my + s * 0.26); x.closePath(); x.fillStyle = '#FFFFFF'; x.fill(); x.lineWidth = 2; x.stroke(); }
    else if (kind === 'neutral' || kind === 'flat') { x.beginPath(); x.moveTo(mx - s * 0.6, my + s * 0.3); x.lineTo(mx + s * 0.6, my + s * 0.3); x.stroke(); }
    else if (kind === 'open' || kind === 'laugh') { x.beginPath(); x.moveTo(mx - s * 1.1, my); x.quadraticCurveTo(mx, my + s * (1.3 + o * 1.4), mx + s * 1.1, my); x.closePath(); x.fillStyle = '#9C2F4D'; x.fill(); x.stroke(); x.save(); x.clip(); ell(x, mx, my + s * (1.1 + o * 1.2), s * 0.7, s * 0.5, 0); x.fillStyle = '#FF7F9A'; x.fill(); x.restore(); }
    else if (kind === 'o') { ell(x, mx, my + s * 0.4, s * (0.42 + o * 0.25), s * (0.5 + o * 0.5), 0); x.fillStyle = '#9C2F4D'; x.fill(); x.stroke(); }
    else if (kind === 'yawn') { ell(x, mx, my + s * 0.6, s * 0.75, s * (0.7 + o * 1.1), 0); x.fillStyle = '#9C2F4D'; x.fill(); x.stroke(); }
    else if (kind === 'pout') { x.beginPath(); x.moveTo(mx - s * 0.7, my + s * 0.6); x.quadraticCurveTo(mx, my - s * 0.05, mx + s * 0.7, my + s * 0.6); x.stroke(); }
    else if (kind === 'wavy') { x.beginPath(); for (var i = 0; i <= 8; i++) { x.lineTo(mx - s + i * s * 0.25, my + s * 0.3 + (i % 2 ? s * 0.22 : -s * 0.04)); } x.stroke(); }
    else if (kind === 'tongue') { x.beginPath(); x.moveTo(mx - s, my); x.quadraticCurveTo(mx, my + s * 0.7, mx + s, my); x.stroke(); ell(x, mx + s * 0.25, my + s * 0.75, s * 0.4, s * 0.5, 0); x.fillStyle = '#FF7F9A'; x.fill(); x.lineWidth = 2.5; x.stroke(); }
    else if (kind === 'chew') { var ph = Math.sin(c.t * 14); x.beginPath(); x.moveTo(mx - s * 0.8, my + s * 0.2); x.quadraticCurveTo(mx, my + s * (0.6 + ph * 0.4), mx + s * 0.8, my + s * 0.2); x.stroke(); }
    else if (kind === 'grin') { x.beginPath(); x.moveTo(mx - s * 1.3, my); x.quadraticCurveTo(mx, my + s * 1.5, mx + s * 1.3, my); x.closePath(); x.fillStyle = '#FFFFFF'; x.fill(); x.stroke(); }
    else if (kind === 'frown') { x.beginPath(); x.moveTo(mx - s * 0.9, my + s * 0.7); x.quadraticCurveTo(mx, my - s * 0.15, mx + s * 0.9, my + s * 0.7); x.stroke(); }
    else if (kind === 'kiss') { x.beginPath(); x.arc(mx, my + s * 0.2, s * 0.3, -1.6, 1.6); x.stroke(); x.beginPath(); x.arc(mx, my + s * 0.8, s * 0.3, -1.6, 1.6); x.stroke(); }
    else { x.beginPath(); x.moveTo(mx - s, my); x.quadraticCurveTo(mx, my + s, mx + s, my); x.stroke(); }
    x.restore();
  }

  // 原本桌寵的「頭」就是整顆身體（頂端 -H、眼睛 -0.46H、寬 W）；把戴在頭上的道具從那個位置對到小人的頭
  function headXf(x, c) {
    var g = c.g, H = c.H, W = c.W, sy = (g.ey - g.top) / (0.54 * H) * 0.98, sx = g.headW / W * 1.06;
    x.translate(clamp(c.p.lookX || 0, -1, 1) * 2.5, g.top + sy * H - 4); x.scale(sx, sy);
  }

  window.PetLook = {
    OPT: OPT, IDS: IDS, SWATCH: SWATCH, LIM: LIM,
    make: make, clean: clean, merge: merge, random: random, draw: draw, geo: geo, scaleOf: scaleOf, headXf: headXf, preload: preload,
    size: function (L) { try { return JSON.stringify(L).length; } catch (e) { return 0; } }
  };
})();
