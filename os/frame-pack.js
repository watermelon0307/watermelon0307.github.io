/* 頭像框素材包，載在 frame-lib.js 後面：
   1. 「素材包」：使用者提供的 16 個圓形頭像框與 12 張對話泡泡貼紙（圖在 frame-pack/，來源寫在 ../THIRD_PARTY_NOTICES.md）。
      每個框量好中間那個洞的圓心與半徑，套用時頭像會剛好對齊洞，框的線剛好蓋住頭像邊緣。
   2. 「粉色少女心」：參考使用者給的粉色頭像框風格（珍珠、格紋布邊、蕾絲蝴蝶結、點點花瓣、玫瑰花邊、小熊愛心、花朵珠鍊），
      用工坊自己的形狀、材質、框飾與裝飾重新組合的原創款，沒有用到參考圖的任何像素。 */
(function () {
  'use strict';
  var FK = window.FrameKit; if (!FK || !FK.MOT || FK.PACK) return;

  // cx, cy：洞的圓心（圖片像素）；r：框線中間的半徑；rin／rout：框線內緣／外緣；ring:false 表示沒有完整的圈（例如只有翅膀和光環）
  var PACK = FK.PACK = {
    frames: [
      { id: 'f01', n: '天使翅膀光環', w: 815, h: 492, cx: 407, cy: 400, r: 258, rin: 258, rout: 258, ring: false },
      { id: 'f02', n: '黑貓耳', w: 1001, h: 1024, cx: 499.3, cy: 524.4, r: 470.7, rin: 444, rout: 497.4, ring: true },
      { id: 'f03', n: '白貓耳', w: 999, h: 1024, cx: 498.2, cy: 524, r: 471.4, rin: 444.5, rout: 498.2, ring: true },
      { id: 'f04', n: '草莓格紋花邊', w: 1016, h: 1024, cx: 493.2, cy: 491.7, r: 414.8, rin: 331.1, rout: 498.5, ring: true },
      { id: 'f05', n: '白色蕾絲', w: 1022, h: 1024, cx: 509.1, cy: 514.9, r: 444.6, rin: 382, rout: 507.2, ring: true },
      { id: 'f06', n: '蕾絲貓耳', w: 910, h: 903, cx: 455.3, cy: 451.3, r: 401.5, rin: 356, rout: 447, ring: true },
      { id: 'f07', n: '離線中', w: 1012, h: 1024, cx: 506.7, cy: 458.1, r: 474.7, rin: 451.2, rout: 498.2, ring: true },
      { id: 'f08', n: '在線中', w: 1022, h: 1024, cx: 511.7, cy: 462, r: 479.3, rin: 455.6, rout: 503, ring: true },
      { id: 'f09', n: '賣萌中', w: 1022, h: 1024, cx: 510.8, cy: 463, r: 478.4, rin: 464.1, rout: 492.8, ring: true },
      { id: 'f10', n: '直播中', w: 1016, h: 1024, cx: 507.8, cy: 460.8, r: 477.2, rin: 453.6, rout: 500.7, ring: true },
      { id: 'f11', n: '蝴蝶結蕾絲', w: 896, h: 894, cx: 447, cy: 455.7, r: 391.5, rin: 345, rout: 438, ring: true },
      { id: 'f12', n: '點點表情泡泡', w: 947, h: 1024, cx: 476.5, cy: 552, r: 425.4, rin: 372.1, rout: 478.7, ring: true },
      { id: 'f13', n: '小狗垂耳', w: 1024, h: 786, cx: 510.8, cy: 392.3, r: 382.1, rin: 372.1, rout: 392.2, ring: true },
      { id: 'f14', n: '兔耳', w: 902, h: 1024, cx: 450.3, cy: 574.9, r: 429.5, rin: 410.9, rout: 448.1, ring: true },
      { id: 'f15', n: '天使光環小手', w: 1024, h: 968, cx: 509.9, cy: 550.5, r: 381, rin: 344, rout: 418, ring: true },
      { id: 'f16', n: '小熊', w: 1024, h: 1024, cx: 514.5, cy: 508.2, r: 477.9, rin: 443.4, rout: 512.4, ring: true }
    ],
    stickers: [
      { id: 's01', n: '笨蛋。', w: 512, h: 390 }, { id: 's02', n: '萌芽和「萌」', w: 512, h: 379 }, { id: 's03', n: '…只喜歡我 好嗎', w: 512, h: 259 },
      { id: 's04', n: '沒有你 誰在乎明天', w: 512, h: 180 }, { id: 's05', n: '我已投降', w: 512, h: 353 }, { id: 's06', n: '已退網。', w: 512, h: 143 },
      { id: 's07', n: '唉…西八人生…', w: 512, h: 219 }, { id: 's08', n: '我沒錢。', w: 180, h: 512 }, { id: 's09', n: '裝貨。', w: 333, h: 512 },
      { id: 's10', n: '問號', w: 385, h: 512 }, { id: 's11', n: '樂樂。', w: 512, h: 395 }, { id: 's12', n: '生氣', w: 432, h: 385 }
    ]
  };
  PACK.byId = {}; PACK.frames.concat(PACK.stickers).forEach(function (x) { PACK.byId[x.id] = x; });
  FK.packName = function (asset) { var x = asset && PACK.byId[String(asset).replace(/^pk:/, '')]; return x ? x.n : ''; };

  // 裝飾的大小跟著框半徑走：圖片最長邊 ＝ 0.62 × s × R（設計單位）。所以 s 與位置都和頭像半徑無關。
  FK.packFrame = function (f) {
    var c = FK.defaults();
    var ext = Math.max(f.cx, f.w - f.cx, f.cy, f.h - f.cy);       // 圖片離洞的圓心最遠多少像素
    var Ra = Math.max(120, Math.min(176, 248 * f.r / ext));        // 頭像半徑：整張圖要放得進 512 的畫布
    var u = Ra / f.r;                                              // 每像素幾個設計單位
    c.series = 'pack'; c.name = f.n; c.src = 'pack-' + f.id; c.kw = '素材包 ' + f.n;
    c.shape = { id: 'circle', R: Math.round(Ra), w: Math.max(4, Math.min(48, Math.round((f.rout - f.rin) * u))), round: 0, seed: 7 };
    c.pal = { a: '#F6B6CB', b: '#FFF3F7', c: '#E0739A', grad: 'solid', ang: 135 };
    c.mat = Object.assign({ id: 'flat' }, FK.MATS.flat.p);
    c.glow = { col: 'a', str: 0, size: 0.3 }; c.hl = { str: 0, ang: -135 };
    c.layers = { glow: 0, back: 1, avatar: 1, frame: 0, orn: 0, hl: 0, front: 1, fx: 1, text: 1 };
    c.decos = [{ id: 'pk' + f.id, asset: 'pk:' + f.id, name: f.n, layer: 'front', x: -(f.cx - f.w / 2) / f.r, y: -(f.cy - f.h / 2) / f.r, s: Math.max(f.w, f.h) / (0.62 * f.r), r: 0, mat: 'inherit' }];
    var n = FK.normalize(c); n.series = 'pack'; n.src = c.src; n.kw = c.kw; n.rarity = FK.rarity(n);
    return n;
  };
  // 貼紙：加在頭像右上角
  FK.packSticker = function (s) {
    var tall = s.h > s.w * 1.2;
    return { asset: 'pk:' + s.id, name: s.n, layer: 'front', x: tall ? 1.05 : 0.78, y: tall ? -0.25 : -0.92, s: tall ? 1.15 : 1.05, r: tall ? 0 : 6, mat: 'inherit' };
  };

  // ---------------------------------------------------------------- 粉色少女心（原創）
  function cfg(o) {
    var c = FK.defaults();
    c.series = 'girly'; c.name = o.n; c.src = 'girly-' + o.k; c.kw = o.kw || '';
    c.shape = Object.assign({ id: 'circle', R: 176, w: 22, round: 0.4, seed: 11 }, o.shape || {});
    c.pal = Object.assign({ grad: 'linear', ang: 135 }, o.pal);
    var mid = o.mat || 'pearl'; c.mat = Object.assign({ id: mid }, FK.MATS[mid].p, o.matp || {});
    c.orn = o.orn || []; c.pat = o.pat || { id: 'none', col: 'w', scale: 1, op: 0.5 };
    c.decos = (o.decos || []).map(function (d, i) { return Object.assign({ id: 'g' + i + (d.m || 'x'), layer: 'front', mat: 'inherit', r: 0, s: 1 }, d); });
    c.fx = (o.fx || []).map(function (id) { return { id: id, spd: 1, n: 0.5, amp: 0.5, dir: 1, delay: 0, dur: null, loop: 'loop', when: 'always', col: id === 'snow' ? 'w' : 'c' }; });
    c.glow = Object.assign({ col: 'a', str: 0.28, size: 0.45 }, o.glow || {});
    c.hl = Object.assign({ str: 0.5, ang: -135 }, o.hl || {});
    if (o.layers) c.layers = Object.assign({}, c.layers, o.layers);
    var n = FK.normalize(c); n.series = 'girly'; n.src = c.src; n.kw = c.kw; n.rarity = FK.rarity(n);
    return n;
  }
  var PINK = { a: '#F59BBE', b: '#FFE4EE', c: '#FFFFFF' }, BLUSH = { a: '#F7C6D6', b: '#FFF6F9', c: '#E77FA6' }, ROSE = { a: '#E96F98', b: '#FFD0DF', c: '#FFF7FA' };
  var PEACH = { a: '#F2B8A2', b: '#FFF1EA', c: '#D97B63' }, LILAC = { a: '#D7B8F0', b: '#F8F1FF', c: '#A57BD6' }, MILK = { a: '#F4EFEA', b: '#FFFFFF', c: '#E9A1BA' };
  function girly() {
    var L = [];
    // 1 粉點點泡泡圈：果凍質感的粗圓管，白色圓點
    L.push(cfg({ k: 'dotring', n: '粉點點泡泡圈', kw: '點點 泡泡 果凍', pal: Object.assign({ grad: 'radial' }, PINK), mat: 'jelly', shape: { w: 40 }, pat: { id: 'dots', col: 'w', scale: 1.35, op: 1 }, glow: { str: 0.42, size: 0.6 }, hl: { str: 0.7 }, fx: ['sequins'] }));
    L.push(cfg({ k: 'dotring2', n: '奶油點點圈', kw: '點點 奶油', pal: Object.assign({ grad: 'linear' }, BLUSH), mat: 'ceramic', shape: { w: 34 }, pat: { id: 'dots', col: 'c', scale: 1.2, op: 0.85 }, glow: { str: 0.3 }, fx: ['breath'] }));
    // 2 珍珠滿月：一圈大珍珠
    L.push(cfg({ k: 'pearlmoon', n: '珍珠滿月', kw: '珍珠 項鍊', pal: Object.assign({ grad: 'radial' }, MILK), mat: 'pearl', shape: { w: 12 }, orn: [{ id: 'pearls', col: 'pe', col2: 'c', n: 1.0, size: 3.4, side: 'on', arc: 'full', mat: 'inherit' }], glow: { str: 0.32, col: 'c' }, fx: ['bloom'] }));
    L.push(cfg({ k: 'pearlpink', n: '櫻粉珍珠', kw: '珍珠 粉色', pal: Object.assign({ grad: 'linear' }, ROSE), mat: 'pearl', shape: { w: 10 }, orn: [{ id: 'pearls', col: 'a', col2: 'b', n: 1.0, size: 3.1, side: 'on', arc: 'full', mat: 'pearl' }], glow: { str: 0.36 }, fx: ['sequins'] }));
    // 3 粉格紋布邊
    L.push(cfg({ k: 'gingham', n: '粉格紋布邊', kw: '格紋 布 野餐', pal: Object.assign({ grad: 'solid' }, { a: '#F4A9C4', b: '#FFFFFF', c: '#FFFFFF' }), mat: 'silk', shape: { w: 40 }, pat: { id: 'plaid', col: 'w', scale: 1.15, op: 0.78 }, orn: [{ id: 'dots', col: 'w', col2: 'c', n: 1.6, size: 0.55, side: 'in', arc: 'full', mat: 'inherit' }], glow: { str: 0.22 }, hl: { str: 0.35 } }));
    L.push(cfg({ k: 'gingham2', n: '草莓格紋', kw: '格紋 草莓', pal: Object.assign({ grad: 'solid' }, { a: '#F08DB0', b: '#FFF5F8', c: '#FFFFFF' }), mat: 'paper', shape: { id: 'cloud', w: 34 }, pat: { id: 'plaid', col: 'w', scale: 0.9, op: 0.7 }, decos: [{ m: 'strawberry', x: 0.72, y: 0.72, s: 0.85, r: -12 }, { m: 'strawberry', x: 0.92, y: 0.5, s: 0.62, r: 18 }], glow: { str: 0.2 } }));
    // 4 蕾絲蝴蝶結
    L.push(cfg({ k: 'lacebow', n: '蕾絲蝴蝶結', kw: '蕾絲 蝴蝶結 珍珠', pal: Object.assign({ grad: 'linear' }, { a: '#F6D3DF', b: '#FFFFFF', c: '#E98BAE' }), mat: 'lace', shape: { w: 14 }, orn: [{ id: 'lace', col: 'b', col2: 'c', n: 1.1, size: 1.25, side: 'out', arc: 'full', mat: 'inherit' }, { id: 'pearls', col: 'pe', col2: 'c', n: 1.6, size: 0.6, side: 'in', arc: 'full', mat: 'pearl' }], decos: [{ m: 'bow', x: 1.02, y: 0.06, s: 0.98, r: -24, mat: 'silk', col: { a: '#F39BBB', b: '#FFE3EC', c: '#D45D88' } }], glow: { str: 0.2 }, fx: ['petals'] }));
    L.push(cfg({ k: 'lacebow2', n: '奶白蕾絲', kw: '蕾絲 蝴蝶結 白', pal: Object.assign({ grad: 'linear' }, MILK), mat: 'lace', shape: { w: 12 }, orn: [{ id: 'lace', col: 'b', col2: 'c', n: 1.2, size: 1.35, side: 'out', arc: 'full', mat: 'inherit' }], decos: [{ m: 'bow', x: 0, y: -1.07, s: 0.95, mat: 'silk', col: { a: '#F5B5CB', b: '#FFF0F5', c: '#DA6E95' } }, { m: 'pearl_drop', x: 0, y: 1.08, s: 0.5, mat: 'pearl' }], glow: { str: 0.18 }, fx: ['breath'] }));
    // 5 點點花瓣：大花瓣形，咖啡色點點
    L.push(cfg({ k: 'flowerdot', n: '點點花瓣', kw: '花 點點 可可', pal: Object.assign({ grad: 'radial' }, { a: '#F7AFC6', b: '#FFE6EE', c: '#6E3F33' }), mat: 'ceramic', shape: { id: 'cloud', w: 40 }, pat: { id: 'dots', col: 'c', scale: 1.25, op: 1 }, glow: { str: 0.18 }, hl: { str: 0.42 }, fx: ['bounce'] }));
    L.push(cfg({ k: 'flowerdot2', n: '薄荷點點花', kw: '花 點點 薄荷', pal: Object.assign({ grad: 'solid' }, { a: '#BFE8D6', b: '#F2FFF9', c: '#F08DB0' }), mat: 'jelly', shape: { id: 'cloud', w: 38 }, pat: { id: 'dots', col: 'c', scale: 1.1, op: 0.95 }, glow: { str: 0.2 }, fx: ['bounce'] }));
    // 6 玫瑰花邊：波浪圓＋點點內緣＋小玫瑰
    var roses = [[0.72, -0.72, 0.5, 20], [1.0, 0.1, 0.42, -10], [0.5, 0.88, 0.46, 30], [-0.82, 0.58, 0.48, -20], [-0.92, -0.42, 0.4, 10], [-0.18, -1.02, 0.36, 0]].map(function (p) { return { m: 'rose', x: p[0], y: p[1], s: p[2], r: p[3], col: { a: '#F27FA6', b: '#FFD6E4', c: '#EE7FA4' } }; });
    L.push(cfg({ k: 'rosescallop', n: '玫瑰花邊', kw: '玫瑰 花邊 碎花', pal: Object.assign({ grad: 'linear' }, { a: '#FFF0F5', b: '#FFFFFF', c: '#EE8FB1' }), mat: 'ceramic', shape: { id: 'scallop', w: 26 }, orn: [{ id: 'dots', col: 'c', col2: 'b', n: 2, size: 0.5, side: 'in', arc: 'full', mat: 'inherit' }], decos: roses, glow: { str: 0.18, col: 'c' }, fx: ['petals'] }));
    L.push(cfg({ k: 'rosescallop2', n: '薔薇奶茶', kw: '玫瑰 奶茶 花邊', pal: Object.assign({ grad: 'linear' }, { a: '#F3DCCB', b: '#FFF8F2', c: '#C98B7A' }), mat: 'paper', shape: { id: 'scallop', w: 24 }, orn: [{ id: 'dots', col: 'c', col2: 'b', n: 2, size: 0.45, side: 'in', arc: 'full', mat: 'inherit' }], decos: roses.slice(0, 4).map(function (d) { return Object.assign({}, d, { col: { a: '#E39AA8', b: '#FBE3E2', c: '#DC8E9E' } }); }), glow: { str: 0.14 } }));
    // 7 小熊愛心
    L.push(cfg({ k: 'bearheart', n: '小熊愛心', kw: '小熊 愛心 蕾絲', pal: Object.assign({ grad: 'linear' }, { a: '#F7D6E0', b: '#FFFFFF', c: '#E58FB0' }), mat: 'lace', shape: { w: 12 }, orn: [{ id: 'lace', col: 'b', col2: 'c', n: 1, size: 1.1, side: 'out', arc: 'full', mat: 'inherit' }, { id: 'pearls', col: 'pe', col2: 'c', n: 1.4, size: 0.55, side: 'on', arc: 'full', mat: 'pearl' }], decos: [{ m: 'heart', x: 0.74, y: -0.74, s: 1.3, r: 14, mat: 'plush', col: { a: '#F8C9D7', b: '#FFEFF4', c: '#E890AF' } }, { m: 'bear_cookie', x: 0.74, y: -0.77, s: 0.66, r: 14, mat: 'plush' }, { m: 'heart', x: -0.76, y: 0.76, s: 1.2, r: -12, mat: 'plush', col: { a: '#F8C9D7', b: '#FFEFF4', c: '#E890AF' } }, { m: 'bear_cookie', x: -0.76, y: 0.73, s: 0.6, r: -12, mat: 'plush' }], glow: { str: 0.16 }, fx: ['bounce'] }));
    L.push(cfg({ k: 'bearheart2', n: '小熊糖霜', kw: '小熊 愛心 糖霜', pal: Object.assign({ grad: 'radial' }, BLUSH), mat: 'jelly', shape: { id: 'heart', w: 26 }, orn: [{ id: 'dots', col: 'w', col2: 'c', n: 1.5, size: 0.6, side: 'on', arc: 'full', mat: 'inherit' }], decos: [{ m: 'bear_cookie', x: 0.62, y: -0.84, s: 0.7, r: 16, mat: 'matte' }], glow: { str: 0.32 }, fx: ['sequins'] }));
    // 8 花朵珠鍊：細珠串＋三朵花
    var flw = [[0.62, -0.86, 1.0, 10], [0.95, -0.4, 0.82, -20], [-0.62, 0.86, 0.92, 0]].map(function (p) { return { m: 'flower', x: p[0], y: p[1], s: p[2], r: p[3], mat: 'enamel', col: { a: '#F3AE96', b: '#FFE6DB', c: '#FFFFFF' } }; });
    L.push(cfg({ k: 'flowerbeads', n: '花朵珠鍊', kw: '花 珠鍊 蜜桃', pal: Object.assign({ grad: 'linear' }, PEACH), mat: 'pearl', shape: { w: 6 }, orn: [{ id: 'pearls', col: 'b', col2: 'c', n: 1.0, size: 1.25, side: 'on', arc: 'full', mat: 'pearl' }], decos: flw, glow: { str: 0.16 }, layers: { frame: 0 }, fx: ['petals'] }));
    L.push(cfg({ k: 'flowerbeads2', n: '紫丁香珠鍊', kw: '花 珠鍊 紫', pal: Object.assign({ grad: 'linear' }, LILAC), mat: 'pearl', shape: { w: 6 }, orn: [{ id: 'pearls', col: 'b', col2: 'c', n: 1.0, size: 1.2, side: 'on', arc: 'full', mat: 'pearl' }], decos: flw.map(function (d) { return Object.assign({}, d, { col: { a: '#C9A6EC', b: '#F3E9FF', c: '#FFFFFF' } }); }), glow: { str: 0.2 }, layers: { frame: 0 }, fx: ['stardust'] }));
    // 9 珍珠＋絲緞
    L.push(cfg({ k: 'satin', n: '絲緞粉珍珠', kw: '絲緞 珍珠 蝴蝶結', pal: Object.assign({ grad: 'linear' }, ROSE), mat: 'silk', shape: { w: 24 }, orn: [{ id: 'pearls', col: 'pe', col2: 'c', n: 1.3, size: 0.8, side: 'out', arc: 'full', mat: 'pearl' }], decos: [{ m: 'bow', x: 0, y: 1.02, s: 0.9, mat: 'silk' }], glow: { str: 0.3 }, fx: ['sequins'] }));
    L.push(cfg({ k: 'satin2', n: '雲朵粉紗', kw: '雲朵 紗 粉色', pal: Object.assign({ grad: 'irid' }, { a: '#F7C3D8', b: '#E9F2FF', c: '#C9A7F2' }), mat: 'pearl', shape: { id: 'cloud', w: 30 }, orn: [{ id: 'sparkles', col: 'w', col2: 'c', n: 1, size: 0.9, side: 'out', arc: 'full', mat: 'inherit' }], glow: { str: 0.4, size: 0.6 }, fx: ['stardust'] }));
    return L;
  }

  // 書庫：素材包、粉色少女心放在最前面
  var base = FK.library, LIB = null;
  FK.library = function () {
    if (LIB) return LIB;
    var b = base();
    LIB = PACK.frames.map(FK.packFrame).concat(girly(), b);
    return LIB;
  };
  FK.SERIES = [{ id: 'pack', n: '素材包' }, { id: 'girly', n: '粉色少女心' }].concat(FK.SERIES.filter(function (s) { return s.id !== 'pack' && s.id !== 'girly'; }));
  // 「主題變換」與「換一款」用的系列資料
  var GIRLY = { id: 'girly', n: '粉色少女心', vn: ['奶霜', '櫻粉', '珍珠', '蕾絲'], shapes: ['circle', 'scallop', 'cloud', 'heart'], mats: ['pearl', 'lace', 'silk', 'jelly', 'ceramic', 'plush'],
    fx: ['sequins', 'petals', 'bloom', 'breath', 'bounce', 'stardust'],
    pals: [['#F59BBE', '#FFE4EE', '#FFFFFF', 'radial'], ['#F7C6D6', '#FFF6F9', '#E77FA6', 'linear'], ['#E96F98', '#FFD0DF', '#FFF7FA', 'linear'], ['#F2B8A2', '#FFF1EA', '#D97B63', 'linear'], ['#F4EFEA', '#FFFFFF', '#E9A1BA', 'radial']],
    kw: [{ n: '珍珠', m: ['pearl', 'bow'] }, { n: '蕾絲', m: ['bow', 'flower'] }, { n: '小熊', m: ['bear_cookie', 'heart'] }, { n: '玫瑰', m: ['rose', 'flower'] }] };
  var sd0 = FK.seriesData;
  FK.seriesData = function (id) { return id === 'girly' ? GIRLY : sd0 ? sd0(id) : null; };
})();
