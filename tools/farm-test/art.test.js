/* 小小田園 · 像素美術檢查（node tools/farm-test/art.test.js）
 *
 * os/farm-art.js 是在 <canvas> 上畫圖的，Node 自己畫不出來，所以用 playwright 開 tools/farm-test/art-preview.html，
 * 在頁面裡逐項檢查：每個物品有圖示、每種作物每一階段有圖、圖塊的 key 都在、物件都畫得出來、人物是分層畫的、沒有洋紅色的缺圖。
 * 找不到 playwright 就只做語法和介面的靜態檢查（會明講略過了哪些）。
 */
'use strict';
var path = require('path');
var fs = require('fs');
var ROOT = path.resolve(__dirname, '..', '..');
var failed = 0, passed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('✓ ' + name); }
  else { failed++; console.log('✗ ' + name + (detail ? '  → ' + detail : '')); }
}
function loadPlaywright() {
  var tries = ['playwright', '/opt/node-tools/node_modules/playwright', 'playwright-core'];
  for (var i = 0; i < tries.length; i++) { try { return require(tries[i]); } catch (e) { /* 換下一個 */ } }
  try {
    var g = require('child_process').execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return require(path.join(g, 'playwright'));
  } catch (e2) { return null; }
}

/* 這一段會整個丟進頁面裡跑，回傳 [{ ok, name, detail }] */
function inPage() {
  var A = window.FarmArt, D = window.FarmData, out = [], T = 32;
  var warns = window.__artWarns || [];
  function t(cond, name, detail) { out.push({ ok: !!cond, name: name, detail: detail || '' }); }
  function pixels(cv) { return cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; }
  function stats(cv) {
    var d = pixels(cv), n = 0, mag = 0, i;
    for (i = 0; i < d.length; i += 4) { if (d[i + 3] > 0) n++; if (d[i + 3] === 255 && d[i] === 255 && d[i + 1] === 0 && d[i + 2] === 255) mag++; }
    return { filled: n, magenta: mag };
  }
  function same(a, b) {
    if (a.width !== b.width || a.height !== b.height) return false;
    var x = pixels(a), y = pixels(b), i;
    for (i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }
  var SEASONS = ['spring', 'summer', 'fall', 'winter'], bad, missing;

  t(A && A.T === 32, 'FarmArt.T 是 32');
  t(A.PALETTE && Object.keys(A.PALETTE).length >= 40, '有色盤（' + Object.keys(A.PALETTE || {}).length + ' 色）');

  /* 圖塊 */
  var keys = [];
  ['grass.0', 'grass.1', 'grass.2', 'grass.3', 'dirt.0', 'dirt.1', 'sand.0', 'sand.1', 'floor.0', 'tatami.0', 'void.0', 'wall.0', 'wall.top',
    'water.0', 'water.1', 'water.2', 'water.3', 'sea.0', 'sea.1', 'sea.2', 'sea.3', 'cliff.0', 'cliff.top', 'bridge.h', 'bridge.v', 'cursor', 'cursor.bad'].forEach(function (k) { keys.push(k); });
  ['path', 'bank', 'sandbank', 'dirtedge', 'soil', 'soilwet'].forEach(function (p) { for (var i = 0; i < 16; i++) keys.push(p + '.' + i); });
  SEASONS.forEach(function (s) {
    var ts = A.tileset(s);
    missing = keys.filter(function (k) { return typeof ts.index[k] !== 'number'; });
    t(!missing.length, '圖塊 ' + s + '：' + keys.length + ' 個 key 都在', missing.join(' '));
    t(ts.canvas.width === ts.cols * T && ts.canvas.height % T === 0, '圖塊 ' + s + '：圖集尺寸是 32 的倍數');
    t(A.tileset(s) === ts, '圖塊 ' + s + '：有快取');
    var g = ts.canvas.getContext('2d'), opaqueBad = [], emptyBad = [];
    function tile(k) { var i = ts.index[k]; return g.getImageData((i % ts.cols) * T, ((i / ts.cols) | 0) * T, T, T).data; }
    function count(k) { var d = tile(k), n = 0, i; for (i = 3; i < d.length; i += 4) if (d[i] === 255) n++; return n; }
    keys.forEach(function (k) {
      if (missing.indexOf(k) >= 0) return;
      var n = count(k), pre = k.split('.')[0];
      var mustFull = ['grass', 'dirt', 'sand', 'floor', 'tatami', 'void', 'wall', 'water', 'sea', 'cliff', 'bridge', 'path'].indexOf(pre) >= 0;
      if (mustFull && n !== T * T) opaqueBad.push(k);
      if (!mustFull && k !== 'bank.0' && k !== 'sandbank.0' && k !== 'dirtedge.0' && n === 0) emptyBad.push(k);
    });
    t(!opaqueBad.length, '圖塊 ' + s + '：地面圖塊都不透明', opaqueBad.join(' '));
    t(!emptyBad.length, '圖塊 ' + s + '：疊加圖塊都有畫東西', emptyBad.join(' '));
    t(count('bank.0') === 0, '圖塊 ' + s + '：bank.0 全透明');
    t(count('soil.15') > 900 && count('soil.0') < count('soil.15'), '圖塊 ' + s + '：田 soil.15 幾乎鋪滿、soil.0 有邊');
    t(stats(ts.canvas).magenta === 0, '圖塊 ' + s + '：沒有洋紅缺圖');
  });
  (function () {
    var a = A.tileset('spring'), b = A.tileset('winter');
    function tile(ts, k) { var i = ts.index[k]; return ts.canvas.getContext('2d').getImageData((i % ts.cols) * T, ((i / ts.cols) | 0) * T, T, T).data; }
    var x = tile(a, 'grass.0'), y = tile(b, 'grass.0'), diff = 0, i;
    for (i = 0; i < x.length; i++) if (x[i] !== y[i]) diff++;
    t(diff > 1000, '春天和冬天的草不一樣（差 ' + diff + ' 個值）');
    x = tile(a, 'water.0'); y = tile(a, 'water.1'); diff = 0;
    for (i = 0; i < x.length; i++) if (x[i] !== y[i]) diff++;
    t(diff > 0, '水有動畫（water.0 和 water.1 不同）');
    // 草的每一種都要自己無縫：左右、上下邊緣不能有只出現在一邊的草叢被切斷（這裡只檢查四個角的底色一致）
    x = tile(a, 'grass.0'); y = tile(a, 'grass.3');
    t(x[0] === y[0] && x[1] === y[1] && x[2] === y[2], '草的各個變化底色相同');
  })();

  /* 物件 */
  var objKeys = [];
  Object.keys(D.OBJECTS).forEach(function (k) { objKeys.push(k); });
  ['weed.0', 'weed.1', 'weed.2', 'flower.0', 'flower.1', 'flower.2', 'flower.3', 'house.night', 'shop_seed.night', 'shop_tackle.night', 'lantern.night', 'lamp.night'].forEach(function (k) { objKeys.push(k); });
  SEASONS.forEach(function (s) {
    bad = [];
    objKeys.forEach(function (k) {
      var o = A.object(k, s), st;
      if (!o || !o.canvas || typeof o.ax !== 'number' || typeof o.ay !== 'number') { bad.push(k + '(沒有回傳)'); return; }
      st = stats(o.canvas);
      if (!st.filled) bad.push(k + '(空的)'); else if (st.magenta > 8) bad.push(k + '(缺圖)');
      var def = D.OBJECTS[k.split('.')[0]] || {}, w = (def.w || 1) * T;
      if (o.canvas.width - o.ax < w - 16 && k.indexOf('npc') < 0) bad.push(k + '(比佔地窄)');
    });
    t(!bad.length, '物件 ' + s + '：' + objKeys.length + ' 個都畫得出來', bad.join(' '));
  });
  t(!same(A.object('house', 'spring').canvas, A.object('house.night', 'spring').canvas), '房子晚上的燈和白天不同');
  t(!same(A.object('tree', 'spring').canvas, A.object('tree', 'fall').canvas) && !same(A.object('tree', 'summer').canvas, A.object('tree', 'winter').canvas), '樹四季不同');
  t(!same(A.object('sakuratree', 'spring').canvas, A.object('sakuratree', 'summer').canvas), '櫻花樹春夏不同');
  (function () { var h = A.object('house', 'spring'); t(h.canvas.width === 160 && h.ax === 0 && h.ay === h.canvas.height, '房子 160 寬、錨點在佔地左下'); var tr = A.object('tree', 'spring'); t(tr.ax === 32 && tr.canvas.width === 96, '樹 96 寬、錨點 ax=32'); })();

  /* 作物 */
  bad = []; var sameBad = [];
  Object.keys(D.CROPS).forEach(function (id) {
    var n = D.CROPS[id].regrow ? 6 : 5, i, c;
    for (i = 0; i < n; i++) { c = A.crop(id, i); var st = stats(c); if (c.width !== 32 || c.height !== 48) bad.push(id + '.' + i + '(尺寸)'); else if (!st.filled) bad.push(id + '.' + i + '(空的)'); else if (st.magenta > 8) bad.push(id + '.' + i + '(缺圖)'); }
    if (same(A.crop(id, 3), A.crop(id, 4))) sameBad.push(id + ' 3=4');
    if (same(A.crop(id, 2), A.crop(id, 3))) sameBad.push(id + ' 2=3');
    if (D.CROPS[id].regrow && same(A.crop(id, 4), A.crop(id, 5))) sameBad.push(id + ' 4=5');
  });
  t(!bad.length, '作物：' + Object.keys(D.CROPS).length + ' 種每一階段都有圖（32×48）', bad.join(' '));
  t(!sameBad.length, '作物：成熟（4）和成株（3）、剛採完（5）看得出差別', sameBad.join(' '));
  (function () {
    var ids = Object.keys(D.CROPS), dup = [], i, j;
    for (i = 0; i < ids.length; i++) for (j = i + 1; j < ids.length; j++) if (same(A.crop(ids[i], 4), A.crop(ids[j], 4))) dup.push(ids[i] + '=' + ids[j]);
    t(!dup.length, '作物：成熟的樣子兩兩不同', dup.join(' '));
  })();

  /* 圖示 */
  bad = [];
  var iconIds = Object.keys(D.ITEMS);
  iconIds.forEach(function (id) {
    var c = A.icon(id), st = stats(c), d, corner;
    if (c.width !== 32 || c.height !== 32) { bad.push(id + '(尺寸)'); return; }
    if (st.filled < 60) bad.push(id + '(空的)'); else if (st.magenta > 8) bad.push(id + '(缺圖)');
    d = pixels(c); corner = d[3] + d[(31) * 4 + 3] + d[(31 * 32) * 4 + 3] + d[(32 * 32 - 1) * 4 + 3];
    if (corner !== 0) bad.push(id + '(四角不透明)');
  });
  t(!bad.length, '圖示：' + iconIds.length + ' 個物品都有 32×32 透明底圖示', bad.join(' '));
  (function () {
    var dup = [], seen = {}, i;
    iconIds.forEach(function (id) { var d = pixels(A.icon(id)), h = 0; for (i = 0; i < d.length; i++) h = (h * 31 + d[i]) | 0; if (seen[h]) dup.push(seen[h] + '=' + id); else seen[h] = id; });
    t(!dup.length, '圖示：沒有兩個物品共用同一張圖', dup.join(' '));
  })();

  /* 人物 */
  var base = { skin: 1, hair: 0, hairColor: 2, eyes: 1, top: 0, topColor: 6, bottom: 0, bottomColor: 0, hat: 0, hatColor: 0 };
  function mk(o) { var r = {}, k; for (k in base) r[k] = base[k]; for (k in o) r[k] = o[k]; return r; }
  var sheet = A.character(base);
  t(sheet.width === 432 && sheet.height === 512, '人物圖是 432×512（9 欄 × 8 列，每格 48×64）', sheet.width + '×' + sheet.height);
  t(A.character(mk({})) === sheet, '人物：同樣的外觀有快取');
  t(Array.isArray(A.layers) && A.layers.length >= 6 && A.layers.indexOf('hairFront') >= 0 && A.layers.indexOf('top') >= 0, '人物：分層（' + (A.layers || []).join('、') + '）');
  (function () {
    var g = sheet.getContext('2d'), empty = [], r, c, low = [];
    for (r = 0; r < 8; r++) for (c = 0; c < 9; c++) {
      var d = g.getImageData(c * 48, r * 64, 48, 64).data, n = 0, i, bottom = 0;
      for (i = 3; i < d.length; i += 4) if (d[i]) { n++; bottom = Math.max(bottom, ((i >> 2) / 48) | 0); }
      if (n < 400) empty.push(r + ',' + c);
      if (bottom > 60 || bottom < 57) low.push(r + ',' + c + ':' + bottom);
    }
    t(!empty.length, '人物：72 格每一格都有畫', empty.join(' '));
    t(!low.length, '人物：腳底在 y≈60，下面留給影子', low.join(' '));
    function frame(cv, r, c) { return cv.getContext('2d').getImageData(c * 48, r * 64, 48, 64).data; }
    function differ(a, b) { for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return true; return false; }
    t(differ(frame(sheet, 0, 0), frame(sheet, 4, 0)) && differ(frame(sheet, 0, 0), frame(sheet, 2, 0)) && differ(frame(sheet, 0, 0), frame(sheet, 1, 0)) && differ(frame(sheet, 3, 0), frame(sheet, 4, 0)), '人物：正面、斜前、側面、斜後、背面各不相同');
    t(differ(frame(sheet, 0, 2), frame(sheet, 0, 4)) && differ(frame(sheet, 0, 0), frame(sheet, 0, 1)) && differ(frame(sheet, 0, 6), frame(sheet, 0, 7)) && differ(frame(sheet, 2, 2), frame(sheet, 2, 3)), '人物：待機、走路、揮動的格子有在動');
    // 左右鏡射
    var a = frame(sheet, 2, 0), b = frame(sheet, 6, 0), mir = true, x, y;
    for (y = 0; y < 64 && mir; y++) for (x = 0; x < 48; x++) if (a[(y * 48 + x) * 4 + 3] !== b[(y * 48 + 47 - x) * 4 + 3]) { mir = false; break; }
    t(mir, '人物：朝左是朝右的鏡射');
  })();
  function allDiffer(list, key) {
    var sheets = list.map(function (_, i) { var o = {}; o[key] = i; return A.character(mk(o)); }), dup = [], i, j;
    for (i = 0; i < sheets.length; i++) for (j = i + 1; j < sheets.length; j++) if (same(sheets[i], sheets[j])) dup.push(list[i] + '=' + list[j]);
    return dup;
  }
  ['hair', 'top', 'bottom', 'hat', 'skin', 'hairColor', 'eyes', 'topColor', 'bottomColor'].forEach(function (key) {
    var dup = allDiffer(D.LOOKS[key], key);
    t(!dup.length, '人物：' + D.LOOKS[key].length + ' 種 ' + key + ' 畫出來都不一樣', dup.join(' '));
  });
  t(!same(A.character(mk({ hat: 1, hatColor: 0 })), A.character(mk({ hat: 1, hatColor: 1 }))), '人物：帽子顏色有作用');
  t(!same(A.character(mk({ hairColor: '#12ab56' })), sheet) && stats(A.character(mk({ hairColor: '#12ab56' }))).magenta === 0, '人物：髮色可以給自訂的 #rrggbb');
  t(stats(sheet).magenta === 0, '人物：沒有洋紅缺圖');
  (function () { var p = A.portrait(base), st = stats(p); t(p.width === 48 && p.height === 48 && st.filled > 500, '頭像 48×48'); })();
  (function () {
    var t0 = performance.now(), i;
    for (i = 0; i < 10; i++) A.character(mk({ hair: i, hairColor: 15 - i, top: i % 6, hat: i % 7, eyes: 7 - (i % 8), skin: 5 - (i % 6) }));
    var per = (performance.now() - t0) / 10;
    t(per < 60, '人物：畫一張約 ' + per.toFixed(1) + ' ms（要 < 60）');
  })();

  /* 特效 */
  var fxSizes = { shadow: [28, 10], rain: [2, 10], snow: [4, 4], petal: [6, 6], leaf: [6, 6], firefly: [8, 8], 'splash.0': [16, 16], 'splash.1': [16, 16], 'splash.2': [16, 16], 'splash.3': [16, 16], bobber: [10, 12], 'star.1': [10, 10], 'star.2': [10, 10], 'star.3': [10, 10], drop: [8, 10], heart: [12, 12], note: [12, 12], zzz: [16, 12], 'sparkle.0': [12, 12], 'sparkle.1': [12, 12], 'sparkle.2': [12, 12], light: [128, 128] };
  bad = [];
  Object.keys(fxSizes).forEach(function (k) { var c = A.fx(k), st = stats(c); if (c.width !== fxSizes[k][0] || c.height !== fxSizes[k][1]) bad.push(k + '(' + c.width + '×' + c.height + ')'); else if (!st.filled) bad.push(k + '(空的)'); else if (st.magenta) bad.push(k + '(缺圖)'); });
  t(!bad.length, '特效：' + Object.keys(fxSizes).length + ' 個都有、尺寸對', bad.join(' '));
  t(!same(A.fx('star.1'), A.fx('star.2')) && !same(A.fx('star.2'), A.fx('star.3')), '特效：銀星、金星、虹星不同');

  /* 缺圖的處理 */
  var before = warns.length, ph = A.icon('__沒有這個__'), ph2 = A.object('__沒有這個__', 'spring'), ph3 = A.crop('__沒有這個__', 2), ph4 = A.fx('__沒有這個__');
  A.icon('__沒有這個__');
  t(stats(ph).magenta > 0 && stats(ph2.canvas).magenta > 0 && stats(ph3).magenta > 0 && stats(ph4).magenta > 0, '不認得的 key 不會丟錯，回傳洋紅色的缺圖');
  t(warns.length - before === 4, '缺圖只警告一次（每個 key 一次）', '多了 ' + (warns.length - before) + ' 次');
  t(before === 0, '正常使用時沒有任何缺圖警告', warns.slice(0, 5).join(' | '));

  /* 預覽頁本身 */
  t(window.PREVIEW_READY === true, '預覽頁跑完了');
  ['tiles', 'scene', 'objects', 'crops', 'icons', 'chars', 'fx'].forEach(function (id) {
    var el = document.getElementById(id), cvs = el ? el.querySelectorAll('canvas') : [], mag = 0, i;
    for (i = 0; i < cvs.length; i++) mag += stats(cvs[i]).magenta;
    t(el && cvs.length > 0 && mag === 0, '預覽頁 #' + id + '：有 ' + cvs.length + ' 張圖、沒有缺圖', mag ? mag + ' 個洋紅像素' : '');
  });
  return out;
}

(async function main() {
  var artPath = path.join(ROOT, 'os', 'farm-art.js'), src = fs.readFileSync(artPath, 'utf8');
  ok(/^\s*\/\*[\s\S]*?\*\/\s*\(function \(root\) \{\s*'use strict';/.test(src), "farm-art.js 是單一檔案的一般腳本（IIFE、'use strict'）");
  ok(!/\b(createLinearGradient|createRadialGradient|filter\s*=|shadowBlur|Math\.random)\b/.test(src), '沒有用漸層、模糊、Math.random');
  ok(!/\bimport\s|\brequire\(/.test(src), '沒有相依套件');
  var pw = loadPlaywright();
  if (!pw) {
    console.log('… 找不到 playwright，略過需要真的畫出來的檢查（圖塊、物件、作物、圖示、人物、特效）');
  } else {
    var browser = await pw.chromium.launch(), page = await browser.newPage(), errors = [];
    // Use the same HTTP loading rules as the app. Managed browsers can
    // disallow file: pages. Serve only the preview and its two scripts.
    var files = new Map([
      ['/tools/farm-test/art-preview.html', 'text/html'],
      ['/os/farm-data.js', 'text/javascript'],
      ['/os/farm-art.js', 'text/javascript']
    ]);
    var preview = require('node:http').createServer(function (req, res) {
      if (!files.has(req.url)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': files.get(req.url) + '; charset=utf-8' });
      res.end(fs.readFileSync(path.join(ROOT, req.url)));
    });
    try {
      page.on('pageerror', function (e) { errors.push(e.message); });
      await page.addInitScript(function () { window.__artWarns = []; var w = console.warn; console.warn = function () { window.__artWarns.push(Array.prototype.join.call(arguments, ' ')); return w.apply(console, arguments); }; });
      await new Promise(function (resolve, reject) {
        preview.once('error', reject);
        preview.listen(0, '127.0.0.1', resolve);
      });
      await page.goto('http://127.0.0.1:' + preview.address().port + '/tools/farm-test/art-preview.html');
      await page.waitForFunction('window.PREVIEW_READY === true', null, { timeout: 30000 }).catch(function () {});
      ok(errors.length === 0, '預覽頁沒有錯誤', errors.join(' | '));
      var times = await page.evaluate(function () {
        // 另外量一次「第一次畫」的時間：清不掉快取，所以開新的季節組合量不到；這裡用預覽頁記下來的數字
        return document.getElementById('stats').textContent;
      });
      var m = /tileset spring：([\d.]+)/.exec(times);
      ok(m && +m[1] < 150, '第一次畫圖塊約 ' + (m ? m[1] : '?') + ' ms（要 < 150）');
      var results = await page.evaluate(inPage);
      results.forEach(function (r) { ok(r.ok, r.name, r.detail); });
    } finally { preview.close(); await browser.close(); }
  }
  console.log('\n' + passed + ' 過、' + failed + ' 沒過');
  process.exit(failed ? 1 : 0);
})().catch(function (e) { console.error('✗ 測試本身出錯：', e); process.exit(1); });
