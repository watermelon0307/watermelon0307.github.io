/* NeonScene（os/neon/scene.js）的規則測試：node tools/neon-test/rules.js scene
   也可以單獨跑：node tools/neon-test/rules/scene.test.js（沒有 rules.js 時用檔案最後面的小執行器）
   範圍（不用瀏覽器的部分）：能在沒有 document 的環境載入、尋路（八方向、不切角、走不到、花費最少）、
   自動排位（結果固定、不重疊、都走得到、存檔位置、範圍、每一種 sprite 名稱）、遮擋順序（多格家具與走動的人）、
   佔地與互動格、顏色與外觀的小工具。畫面與互動在 tools/neon-test/scene.e2e.mjs。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = async function (t) {
  const ROOT = t.root || path.join(__dirname, '../../..');
  const j = (v) => JSON.parse(JSON.stringify(v));
  const SRC = 'os/neon/scene.js';
  const KINDS = 'bed sofa chair bench table desk counter shelf rack cabinet fridge stove sink machine vending screen tv pc terminal piano drum instrument easel plant tree flowerbed lamp streetlamp sign board door gate elevator stairs window bath toilet washer tank ride stall stage booth car train boat statue fountain mailbox bin crate rug mirror wardrobe toy pet book misc'.split(' ');
  function load() {
    const logs = [], win = { console: { log() {}, info() {}, warn(m) { logs.push('warn: ' + m); }, error(m) { logs.push('error: ' + m); } } };
    win.window = win;
    vm.createContext(win);
    vm.runInContext(fs.readFileSync(path.join(ROOT, SRC), 'utf8'), win, { filename: SRC });
    return { win, logs, NS: win.NeonScene };
  }
  const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };

  // ---------------------------------------------------------------- 原始碼與載入
  t.section('原始碼與載入');
  t.lint(SRC); t.lint('tools/neon-test/rules/scene.test.js');
  {
    const src = t.read(SRC), code = src.replace(/\/\/.*$/gm, '');
    t.ok(!/=>/.test(code), 'scene.js 不用箭頭函式（ES5 風格）');
    t.ok(!/\b(let|const)\s/.test(code.replace(/'[^'\n]*'/g, "''")), 'scene.js 只用 var');
    t.ok(!/claude|gpt|openai|anthropic|playwright/i.test(src), 'scene.js 裡沒有模型或工具的名字');
    t.ok(!/AI ?生成|人工智慧生成/.test(src), '文字裡沒有提到生成');
    t.ok(!/戀愛|曖昧|約會|心動|情人|告白/.test(src), '沒有戀愛向的文字');
    t.ok(!/<img|new Image\(|\.png|\.jpg|\.webp|\.mp3|\.woff|https?:\/\//.test(src), '不用任何外部圖片、字型、音檔或網址');
    ['tools/neon-test/scene-harness.html', 'tools/neon-test/scene.e2e.mjs'].forEach((f) => {
      const s = t.read(f);
      t.ok(!s.split(/\r?\n/).some((l) => l === '======='), f + ' 沒有整行 ======= 的行');
      t.eq(t.simp(s), [], f + ' 沒有簡體字');
    });
    t.ok(/<script src="\.\.\/\.\.\/os\/neon\/scene\.js"><\/script>/.test(t.read('tools/neon-test/scene-harness.html')) && (t.read('tools/neon-test/scene-harness.html').match(/<script src=/g) || []).length === 1, '測試頁只載 scene.js 一個檔案');
    const L = load(), NS = L.NS;
    t.ok(NS && NS.v === 1, '沒有 document 的環境載得起來（window.NeonScene.v＝1）');
    t.eq(typeof L.win.document, 'undefined', '假 window 沒有 document（檔案頂層不能碰 document）');
    t.eq(L.logs, [], '載入沒有警告或錯誤');
    t.eq(['mount', 'layout', 'path', 'thumb', 'order', 'colorOf', 'varTone'].map((k) => typeof NS[k]), ['function', 'function', 'function', 'function', 'function', 'function', 'function'], 'mount／layout／path／thumb／order／colorOf／varTone 都在');
    t.eq(j(NS.KINDS), KINDS, 'sprite 名稱照合約（58 種、順序一樣）');
    t.eq(j(NS.FLOORS), ['wood', 'tile', 'grass', 'sand', 'stone', 'metal', 'carpet'], '七種地板');
    t.eq(NS.mount({}, { w: 7, h: 7, objs: [] }, {}), null, '沒有 canvas（沒有 document）時 mount 回傳 null');
    t.eq(NS.thumb(64, 'sofa', {}), null, '沒有 document 時 thumb 回傳 null');
    const again = (function () { const before = L.win.NeonScene; vm.runInContext(fs.readFileSync(path.join(ROOT, SRC), 'utf8'), L.win, { filename: SRC }); return L.win.NeonScene === before; })();
    t.ok(again, '重複載入不會換掉已經在的 NeonScene');
    if (t.fake && t.fake.makeWorld) {
      const w = t.fake.makeWorld(); w.load(SRC);
      t.ok(w.window.NeonScene && w.window.NeonScene.v === 1 && w.mods.length === 0, '在假本體裡也載得起來，而且不登記成本體模組');
      t.eq(w.warns.concat(w.errors), [], '假本體裡載入沒有警告或錯誤');
    }
  }
  const NS = load().NS, R = NS.R;

  // ---------------------------------------------------------------- 尋路
  t.section('尋路：path(grid, from, to)');
  {
    const G = (rows) => rows;                                   // 用字串畫格子：'.' 可以走、'#' 擋住
    const empty5 = ['.....', '.....', '.....', '.....', '.....'];
    t.eq(j(NS.path(empty5, [0, 0], [4, 0])), [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], '直線：一格一格走，頭尾都在');
    t.eq(j(NS.path(empty5, [0, 0], [3, 3])), [[0, 0], [1, 1], [2, 2], [3, 3]], '斜線：可以斜著走（八方向）');
    t.eq(R.cost(NS.path(empty5, [0, 0], [3, 3])), 42, '斜走一步算 14');
    t.eq(R.cost(NS.path(empty5, [0, 0], [4, 0])), 40, '直走一步算 10');
    t.eq([NS.path(empty5, [0, 0], [3, 1]).length, R.cost(NS.path(empty5, [0, 0], [3, 1]))], [4, 34], '(0,0)→(3,1)：一斜兩直，花費 34');
    t.eq(j(NS.path(empty5, [2, 2], [2, 2])), [[2, 2]], '起點就是終點 → 只有那一格');
    t.eq(j(NS.path(G(['.#', '..']), [0, 0], [1, 1])), [[0, 0], [0, 1], [1, 1]], '不切角：旁邊有東西時不能斜著擦過去，要繞一步');
    t.eq(j(NS.path(G(['..', '#.']), [0, 0], [1, 1])), [[0, 0], [1, 0], [1, 1]], '不切角：另一邊也一樣');
    t.eq(j(NS.path(G(['.#', '#.']), [0, 0], [1, 1])), [], '兩邊都擋住：斜對角走不過去 → []');
    t.eq(j(NS.path(G(['..#..', '..#..', '..#..', '..#..', '..#..']), [0, 0], [4, 4])), [], '被一整道牆隔開 → []');
    t.eq(NS.path(G(['..#..', '..#..', '.....', '..#..', '..#..']), [0, 0], [4, 0]).length, 7, '牆上有一個缺口：從缺口繞過去');
    t.eq(j(NS.path(empty5, [0, 0], [5, 0])), [], '終點在格子外面 → []');
    t.eq(j(NS.path(empty5, [-1, 0], [2, 2])), [], '起點在格子外面 → []');
    t.eq(j(NS.path(G(['..', '.#']), [0, 0], [1, 1])), [], '終點被擋住 → []');
    t.eq(j(NS.path(G(['#.', '..']), [0, 0], [1, 1])), [[0, 0], [1, 1]], '起點那一格被擋住（人剛好站在家具的位置）還是可以走出來');
    t.eq(j(NS.path(null, [0, 0], [1, 1])), [], '沒有格子 → []');
    t.eq(j(NS.path(empty5, null, [1, 1])), [], '沒有起點 → []');
    // 三種格子的寫法結果一樣
    const g1 = { w: 3, h: 3, b: new Uint8Array([0, 1, 0, 0, 1, 0, 0, 0, 0]) }, g2 = [[0, 1, 0], [0, 1, 0], [0, 0, 0]], g3 = ['.#.', '.#.', '...'];
    const p1 = j(NS.path(g1, [0, 0], [2, 0]));
    t.eq([j(NS.path(g2, [0, 0], [2, 0])), j(NS.path(g3, [0, 0], [2, 0]))], [p1, p1], '{ w, h, b }、二維陣列、字串三種格子寫法結果一樣');
    t.eq(p1, [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [2, 0]], '繞過一道牆的下面（轉角不切角）');
    t.eq(Array.from(g1.b), [0, 1, 0, 0, 1, 0, 0, 0, 0], 'path 不會改到傳進去的格子');
    t.eq(j(NS.path(g3, [0, 0], [2, 0])), j(NS.path(g3, [0, 0], [2, 0])), '同樣的輸入每次結果一樣');
    // 隨機格子：每一步合法、不切角、花費和窮舉（Dijkstra）一樣、走不到的判斷一樣
    const rr = rnd(20261212); let bad = [], n = 0, reach = 0;
    for (let k = 0; k < 400 && bad.length < 5; k++) {
      const w = 3 + Math.floor(rr() * 12), h = 3 + Math.floor(rr() * 10), b = new Uint8Array(w * h), dens = 0.1 + rr() * 0.35;
      for (let i = 0; i < w * h; i++) b[i] = rr() < dens ? 1 : 0;
      const s = [Math.floor(rr() * w), Math.floor(rr() * h)], e = [Math.floor(rr() * w), Math.floor(rr() * h)];
      b[s[1] * w + s[0]] = 0;
      // 參考答案
      const dist = new Array(w * h).fill(Infinity), done = new Array(w * h).fill(false); dist[s[1] * w + s[0]] = 0;
      for (;;) {
        let c = -1; for (let i = 0; i < w * h; i++) if (!done[i] && dist[i] < Infinity && (c < 0 || dist[i] < dist[c])) c = i;
        if (c < 0) break; done[c] = true; const cx = c % w, cy = (c - cx) / w;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h || b[ny * w + nx]) continue;
          if (dx && dy && (b[cy * w + nx] || b[ny * w + cx])) continue;
          const nd = dist[c] + (dx && dy ? 14 : 10); if (nd < dist[ny * w + nx]) dist[ny * w + nx] = nd;
        }
      }
      const want = b[e[1] * w + e[0]] ? Infinity : dist[e[1] * w + e[0]], p = NS.path({ w, h, b }, s, e); n++;
      if (want === Infinity) { if (p.length) bad.push('第 ' + k + ' 組：應該走不到，卻回傳了路'); continue; }
      reach++;
      if (!p.length) { bad.push('第 ' + k + ' 組：應該走得到，卻回傳 []'); continue; }
      if (p[0][0] !== s[0] || p[0][1] !== s[1] || p[p.length - 1][0] !== e[0] || p[p.length - 1][1] !== e[1]) bad.push('第 ' + k + ' 組：頭尾不對');
      for (let i = 1; i < p.length; i++) {
        const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1];
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (!dx && !dy)) bad.push('第 ' + k + ' 組：一步跨了不只一格');
        if (b[p[i][1] * w + p[i][0]]) bad.push('第 ' + k + ' 組：走進擋住的格子');
        if (dx && dy && (b[p[i - 1][1] * w + p[i][0]] || b[p[i][1] * w + p[i - 1][0]])) bad.push('第 ' + k + ' 組：切角');
      }
      if (R.cost(p) !== want) bad.push('第 ' + k + ' 組：花費 ' + R.cost(p) + '，最少應該是 ' + want);
    }
    t.eq(bad, [], '隨機 ' + n + ' 組格子（其中 ' + reach + ' 組走得到）：每一步合法、不切角、花費最少、走不到的判斷正確');
    // flood 和 path 的花費一致
    const fg = { w: 6, h: 5, b: new Uint8Array(30) }; fg.b[8] = fg.b[14] = fg.b[20] = 1;
    const fl = R.flood(fg, [0, 0]); let same = true;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const p = NS.path(fg, [0, 0], [x, y]); if ((p.length ? R.cost(p) : -1) !== fl[y * 6 + x]) same = false; }
    t.ok(same, 'R.flood 算出來的距離和 path 的花費一致（走不到是 -1）');
    const big = { w: 16, h: 14, b: new Uint8Array(224) }; for (let i = 0; i < 224; i++) big.b[i] = (i * 7919) % 11 === 0 ? 1 : 0; big.b[0] = 0; big.b[223] = 0;
    const t0 = Date.now(); for (let i = 0; i < 2000; i++) NS.path(big, [0, 0], [15, 13]);
    t.ok(Date.now() - t0 < 2000, '16×14 的房間尋路 2000 次不到 2 秒（實際 ' + (Date.now() - t0) + ' 毫秒）');
  }

  // ---------------------------------------------------------------- 佔地
  t.section('佔地、擋不擋路、可以互動的格子');
  {
    t.eq([R.fw({ w: 2, h: 1, rot: 0 }), R.fd({ w: 2, h: 1, rot: 0 }), R.fw({ w: 2, h: 1, rot: 1 }), R.fd({ w: 2, h: 1, rot: 1 }), R.fw({ w: 2, h: 1, rot: 2 }), R.fw({ w: 2, h: 1, rot: 3 })], [2, 1, 1, 2, 2, 1], 'w、h 是沒轉之前的大小；轉 90／270 度時寬深對調');
    t.eq([R.kindOf({ sprite: 'sofa' }), R.kindOf({ sprite: 'nope' }), R.kindOf({})], ['sofa', 'misc', 'misc'], '不認得的 sprite 當成 misc');
    t.eq([R.blocks({ sprite: 'rug', x: 2, y: 2 }, true), R.blocks({ sprite: 'sofa', x: 2, y: 2 }, true)], [false, true], '地毯不擋路，沙發擋路');
    t.eq([R.isFlat({ sprite: 'window', x: 3, y: 0, rot: 0 }, true), R.isFlat({ sprite: 'window', x: 0, y: 3, rot: 1 }, true), R.isFlat({ sprite: 'window', x: 3, y: 3, rot: 0 }, true), R.isFlat({ sprite: 'window', x: 3, y: 0, rot: 0 }, false), R.isFlat({ sprite: 'sofa', x: 3, y: 0, rot: 0 }, true)],
      [true, true, false, false, false], '窗戶貼著它面對的牆才算掛在牆上（不擋路）；戶外沒有牆、沙發不算');
    const model = { w: 6, h: 5, wall: true, objs: [{ code: 'A', sprite: 'sofa', x: 1, y: 1, w: 2, h: 1, rot: 0 }, { code: 'B', sprite: 'desk', x: 4, y: 1, w: 2, h: 1, rot: 1 }, { code: 'C', sprite: 'rug', x: 1, y: 3, w: 2, h: 2, rot: 0 }, { code: 'D', sprite: 'window', x: 3, y: 0, w: 1, h: 1, rot: 0 }] };
    const G = R.gridOf(model, null), rows = []; for (let y = 0; y < 5; y++) { let s = ''; for (let x = 0; x < 6; x++) s += G.b[y * 6 + x] ? '#' : '.'; rows.push(s); }
    t.eq(rows, ['......', '.##.#.', '....#.', '......', '......'], 'R.gridOf：沙發兩格、轉過的書桌直的兩格；地毯和牆上的窗不算');
    t.eq(Array.from(R.gridOf(model, 'A').b).reduce((a, b) => a + b, 0), 2, 'R.gridOf(model, 代號)：略過那一件');
    t.eq(j(R.access(G, model.objs[0], true)), [[1, 2], [2, 2], [3, 1], [0, 1], [1, 0], [2, 0]], '沙發可以互動的格子：貼著四邊的空格（正面那一排排最前面）');
    t.eq(j(R.access(G, model.objs[2], true)), [[1, 3], [2, 3], [1, 4], [2, 4]], '地毯：就是它自己那幾格');
    t.eq(j(R.access(G, model.objs[3], true)), [[3, 0]], '牆上的窗：站在它那一格');
  }

  // ---------------------------------------------------------------- 遮擋順序
  t.section('遮擋順序：order(items)');
  {
    const B = (x0, y0, x1, y1, z) => ({ x0, y0, x1, y1, z: z || 0 }), P = (x, y, z) => B(x - 0.3, y - 0.3, x + 0.3, y + 0.3, z);
    const before = (items, a, b) => { const o = Array.from(NS.order(items)); return o.indexOf(a) < o.indexOf(b); };
    t.eq([R.cmp(B(0, 0, 1, 1), B(1, 1, 2, 2)), R.cmp(B(1, 1, 2, 2), B(0, 0, 1, 1)), R.cmp(B(0, 2, 1, 3), B(2, 0, 3, 1))], [-1, 1, 0], 'R.cmp：-1＝先畫（在後面）、1＝後畫、0＝畫面上左右錯開');
    const sofa = B(0, 2, 4, 3);
    t.ok(before([sofa, P(3.5, 1.5)], 1, 0), '長沙發（4 格）後面靠右端的人：中心點比沙發「近」，還是先畫人（被沙發擋住）');
    t.ok(before([sofa, P(0.5, 3.5)], 0, 1), '長沙發前面靠左端的人：中心點比沙發「遠」，還是後畫人（蓋在沙發上）');
    t.ok(before([P(3.5, 1.5), sofa, P(0.5, 3.5)], 0, 1) && before([P(3.5, 1.5), sofa, P(0.5, 3.5)], 1, 2), '同時有前後兩個人：後面的人 → 沙發 → 前面的人');
    const tall = B(2, 0, 3, 4), low = B(0, 3.5, 2, 4.5);
    t.ok(before([tall, low], 1, 0), '直的長櫃和它左邊（x 比較小）的矮櫃：矮櫃中心點比較近，還是先畫矮櫃');
    const table = B(2, 2, 3, 3), chairN = B(2, 1, 3, 2), chairS = B(2, 3, 3, 4), chairW = B(1, 2, 2, 3), chairE = B(3, 2, 4, 3);
    const set = [chairS, chairE, table, chairW, chairN], o5 = Array.from(NS.order(set));
    t.ok(o5.indexOf(4) < o5.indexOf(2) && o5.indexOf(3) < o5.indexOf(2) && o5.indexOf(2) < o5.indexOf(0) && o5.indexOf(2) < o5.indexOf(1), '桌子和四張椅子：後面兩張 → 桌子 → 前面兩張（不管傳進來的順序）');
    // 人繞著桌子走一圈：跟桌子的先後只在「左右錯開」的時候才換
    let flips = 0, last = null, wrong = 0;
    for (let i = 0; i <= 80; i++) {
      const a = i / 80 * Math.PI * 2, px = 2.5 + Math.cos(a) * 1.05, py = 2.5 + Math.sin(a) * 1.05, pb = P(px, py), c = R.cmp(pb, table), o = Array.from(NS.order([table, pb]));
      if (c < 0 && o[0] !== 1) wrong++; if (c > 0 && o[0] !== 0) wrong++;
      const front = px - 0.3 >= 3 - 0.001 || py - 0.3 >= 3 - 0.001, back = px + 0.3 <= 2 + 0.001 || py + 0.3 <= 2 + 0.001;
      if (front && !back && c !== 1) wrong++; if (back && !front && c !== -1) wrong++;
      const cur = c; if (cur !== 0) { if (last !== null && cur !== last) flips++; last = cur; }
    }
    t.eq([wrong, flips], [0, 2], '人繞桌子走一圈：在前面就蓋住桌子、在後面就被擋住，整圈只換兩次，不會忽前忽後');
    const chair = B(2, 2, 3, 3);
    t.ok(before([chair, P(2.5, 2.6, 1)], 0, 1) && before([P(2.5, 2.6, -1), chair], 0, 1) && before([chair, P(2.5, 2.6, -1)], 1, 0), '坐在椅子上的人（佔地重疊）：看層次 z，朝外坐畫在椅子前面、背對坐畫在椅背後面');
    t.eq(Array.from(NS.order([])), [], '沒有東西 → []');
    t.eq(Array.from(NS.order([B(0, 0, 1, 1)])), [0], '只有一個');
    const outArr = []; t.ok(NS.order([sofa, P(1, 1)], outArr) === outArr && outArr.length === 2, '可以傳自己的陣列進去重複使用（不用每次配置）');
    // 隨機：不重疊的家具＋站在空格上的人，所有「畫面上有重疊」的兩兩關係都要對
    const rr = rnd(77); let bad = 0, pairs = 0, perm = 0;
    for (let k = 0; k < 300; k++) {
      const W = 10, H = 9, occ = new Uint8Array(W * H), items = [];
      for (let i = 0; i < 14; i++) {
        const w = 1 + Math.floor(rr() * 3), d = rr() < 0.5 ? 1 : 1 + Math.floor(rr() * 3), x = Math.floor(rr() * (W - w + 1)), y = Math.floor(rr() * (H - d + 1)); let free = true;
        for (let yy = y; yy < y + d; yy++) for (let xx = x; xx < x + w; xx++) if (occ[yy * W + xx]) free = false;
        if (!free) continue;
        for (let yy = y; yy < y + d; yy++) for (let xx = x; xx < x + w; xx++) occ[yy * W + xx] = 1;
        items.push(B(x, y, x + w, y + d));
      }
      for (let i = 0; i < 6; i++) { const x = Math.floor(rr() * W), y = Math.floor(rr() * H); if (!occ[y * W + x]) items.push(P(x + 0.5, y + 0.5)); }
      const o = Array.from(NS.order(items)), pos = []; o.forEach((idx, at) => { pos[idx] = at; });
      if (o.slice().sort((a, b) => a - b).join(',') !== items.map((_, i) => i).join(',')) perm++;
      for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
        const A = items[a], Bx = items[b];
        if (A.x1 - A.y0 <= Bx.x0 - Bx.y1 + 1e-6 || Bx.x1 - Bx.y0 <= A.x0 - A.y1 + 1e-6) continue;           // 畫面上沒有重疊
        const ab = A.x1 <= Bx.x0 + 1e-6 || A.y1 <= Bx.y0 + 1e-6, ba = Bx.x1 <= A.x0 + 1e-6 || Bx.y1 <= A.y0 + 1e-6;
        if (ab === ba) continue;
        pairs++; if (ab ? pos[a] > pos[b] : pos[b] > pos[a]) bad++;
      }
    }
    t.eq([bad, perm], [0, 0], '隨機 300 個房間（' + pairs + ' 組有遮擋關係的家具／人）：順序全部正確，而且每個東西剛好畫一次');
    const many = []; for (let i = 0; i < 80; i++) many.push(B(i % 10, Math.floor(i / 10), i % 10 + 1, Math.floor(i / 10) + 1));
    const t0 = Date.now(); for (let i = 0; i < 300; i++) NS.order(many, outArr);
    t.ok(Date.now() - t0 < 1500, '80 個東西排 300 次不到 1.5 秒（實際 ' + (Date.now() - t0) + ' 毫秒）');
  }

  // ---------------------------------------------------------------- 自動排位
  t.section('自動排位：layout(venue, roomKey, saved)');
  // 檢查一個排好的房間：回傳問題清單（空的才對）
  function problems(L, opt) {
    const out = [], occ = new Map(), rug = new Map(); opt = opt || {};
    if (!(L.w >= 7 && L.h >= 7)) out.push('房間比 7×7 小：' + L.w + '×' + L.h);
    if (!opt.huge && (L.w > 16 || L.h > 14)) out.push('房間比 16×14 大：' + L.w + '×' + L.h);
    if (!Array.isArray(L.exits) || L.exits.length !== 1) { out.push('沒有出口'); return out; }
    const ex = L.exits[0];
    if (ex.x < 0 || ex.y < 0 || ex.x >= L.w || ex.y >= L.h) out.push('出口在房間外面');
    L.objs.forEach((o) => {
      const w = R.fw(o), d = R.fd(o);
      if (!Number.isInteger(o.x) || !Number.isInteger(o.y) || [0, 1, 2, 3].indexOf(o.rot) < 0) out.push(o.code + ' 座標或方向不是整數');
      if (o.x < 0 || o.y < 0 || o.x + w > L.w || o.y + d > L.h) out.push(o.code + ' 超出房間');
      const m = o.sprite === 'rug' ? rug : occ;
      for (let y = o.y; y < o.y + d; y++) for (let x = o.x; x < o.x + w; x++) { const k = x + ',' + y; if (m.has(k)) out.push(o.code + ' 和 ' + m.get(k) + ' 重疊在 ' + k); m.set(k, o.code); }
      if (o.sprite !== 'rug' && R.blocks(o, L.wall) && ex.x >= o.x && ex.x < o.x + w && ex.y >= o.y && ex.y < o.y + d) out.push(o.code + ' 壓在出口上');
    });
    const G = R.gridOf(L, null);
    if (G.b[ex.y * L.w + ex.x]) out.push('出口被擋住');
    if (!Array.isArray(L.entry) || G.b[L.entry[1] * L.w + L.entry[0]]) out.push('進門站的位置被擋住');
    else if (!NS.path(G, [ex.x, ex.y], L.entry).length) out.push('從出口走不到進門站的位置');
    L.objs.forEach((o) => { const acc = R.access(G, o, L.wall); if (!acc.some((a) => NS.path(G, [ex.x, ex.y], a).length)) out.push(o.code + '（' + o.sprite + '）從入口走不到'); });
    return out;
  }
  const obj = (code, sprite, more) => Object.assign({ code, name: sprite, art: '', sprite, room: 'main' }, more || {});
  const bedroom = () => ({ id: 'home', name: '我的家', rooms: [['main', '臥室']], objs: [
    obj('HM-101', 'bed', { size: [2, 2], seats: 1 }), obj('HM-102', 'wardrobe', { size: [2, 1] }), obj('HM-103', 'desk', { size: [2, 1] }), obj('HM-104', 'chair', { seats: 1 }),
    obj('HM-105', 'lamp', { st: { on: true } }), obj('HM-106', 'rug', { size: [2, 2] }), obj('HM-107', 'plant'), obj('HM-108', 'shelf'), obj('HM-109', 'window'), obj('HM-110', 'mirror'), obj('HM-111', 'table'), obj('HM-112', 'tv', { size: [2, 1] })] });
  {
    const v = bedroom(), frozen = JSON.stringify(v), L = NS.layout(v, 'main', null), L2 = NS.layout(bedroom(), 'main', null), by = {};
    L.objs.forEach((o) => { by[o.code] = o; });
    t.eq(JSON.stringify(L), JSON.stringify(L2), '同樣的輸入排兩次，結果一模一樣');
    t.eq(JSON.stringify(v), frozen, '不會改到傳進去的場所資料');
    t.eq(problems(L), [], '臥室：都在房間裡、不重疊、出口留著、每一件都從入口走得到');
    t.eq([L.w >= 7 && L.w <= 16, L.h >= 7 && L.h <= 14, L.objs.length, L.wall, L.floor], [true, true, 12, true, 'wood'], '房間 ' + L.w + '×' + L.h + '（7×7 到 16×14 之間）、12 件、有牆、木地板');
    t.eq(L.objs.map((o) => o.code), v.objs.map((o) => o.code), 'objs 的順序和資料一樣');
    t.eq(Object.keys(L.objs[0]).sort(), ['art', 'code', 'h', 'name', 'on', 'rot', 'seats', 'sprite', 'tint', 'tone', 'w', 'x', 'y'].sort(), '每個物件有 mount 要的欄位');
    t.eq([by['HM-101'].w, by['HM-101'].h, by['HM-103'].w, by['HM-103'].h, by['HM-104'].w, by['HM-105'].on, by['HM-104'].seats], [2, 2, 2, 1, 1, true, 1], 'w／h 來自 size（沒轉之前的大小）、on 來自 st.on、seats 照抄');
    t.eq([L.exits[0].x, L.exits[0].y, L.exits[0].to, L.exits[0].n, j(L.entry)], [L.w >> 1, L.h - 1, 'out', '出口', [L.w >> 1, L.h - 2]], '出口在最前面那一排的中間，進門站在它前面一格');
    const onWall = (o) => (o.y === 0 && o.rot === 0) || (o.x === 0 && o.rot === 1);
    t.eq(['HM-102', 'HM-108', 'HM-109', 'HM-110', 'HM-112'].filter((c) => !onWall(by[c])), [], '衣櫃、書櫃、窗、鏡子、電視靠著後面兩面牆，正面朝房間裡');
    t.ok(R.isFlat(by['HM-109'], true) && R.isFlat(by['HM-110'], true), '窗和鏡子掛在牆上（不擋路）');
    const gap = (a, b) => Math.max(Math.max(0, a.x - (b.x + R.fw(b)), b.x - (a.x + R.fw(a))), Math.max(0, a.y - (b.y + R.fd(b)), b.y - (a.y + R.fd(a))));
    t.ok(gap(by['HM-104'], by['HM-103']) === 0 || gap(by['HM-104'], by['HM-111']) === 0, '椅子貼著書桌或桌子');
    t.ok(gap(by['HM-105'], by['HM-101']) === 0 || gap(by['HM-105'], by['HM-103']) === 0, '立燈貼著床或書桌');
    t.ok(by['HM-111'].x >= 1 && by['HM-111'].y >= 1 && by['HM-111'].x + 1 < L.w && by['HM-111'].y + 1 < L.h, '桌子在房間裡面，四周留得出走道');
    t.ok(!R.blocks(by['HM-106'], true), '地毯是地板那一層，不擋路');
    // 書桌的椅子在正面那一側、面向書桌
    const dk = NS.layout({ objs: [obj('A-1', 'desk', { size: [2, 1] }), obj('A-2', 'chair')] }, null, null), d = dk.objs[0], c = dk.objs[1];
    const front = d.rot === 0 ? (c.y === d.y + 1 && c.x >= d.x && c.x < d.x + 2 && c.rot === 2) : d.rot === 1 ? (c.x === d.x + 1 && c.y >= d.y && c.y < d.y + 2 && c.rot === 3) : false;
    t.ok(front, '書桌配的椅子放在書桌正面那一側、面向書桌（書桌 ' + [d.x, d.y, d.rot] + '、椅子 ' + [c.x, c.y, c.rot] + '）');
  }
  {
    // 每一種 sprite 名稱
    const all = { id: 'mall', name: '霓虹國際百貨', rooms: [['1f', '一樓']], objs: KINDS.map((k, i) => ({ code: 'NC-ML-' + String(i + 1).padStart(3, '0'), room: '1f', name: k, sprite: k, size: NS.DEF_SIZE[k] || [1, 1] })) };
    const L = NS.layout(all, '1f', null);
    t.eq(L.objs.map((o) => o.sprite), KINDS, '58 種 sprite 名稱全部排得進去（一種一件）');
    t.eq(problems(L), [], '58 件：都在房間裡、不重疊、都走得到');
    t.ok(L.w <= 16 && L.h <= 14, '58 件還是排在 16×14 以內（' + L.w + '×' + L.h + '）');
    t.eq(L.floor, 'tile', '百貨 → 磁磚地板');
    t.eq(JSON.stringify(NS.layout(all, '1f', null)), JSON.stringify(L), '58 件排兩次結果一樣');
    KINDS.forEach((k) => { const one = NS.layout({ objs: [{ code: 'X-1', sprite: k }] }, null, null); if (one.objs.length !== 1 || one.objs[0].sprite !== k || problems(one).length) t.ok(false, '單獨一件 ' + k + ' 排不好：' + problems(one).join('；')); });
    t.ok(true, '58 種各自單獨放一件也都排得好');
    const odd = NS.layout({ objs: [{ code: 'X-1', sprite: 'no-such' }, { code: 'X-2' }, { code: 'X-3', sprite: 'sofa', size: [99, 0] }, null, { sprite: 'bed' }, { code: 'X-1', sprite: 'bed' }] }, null, null);
    t.eq([odd.objs.map((o) => o.sprite), odd.objs[2].w, odd.objs[2].h, problems(odd)], [['misc', 'misc', 'sofa'], 6, 1, []], '不認得的名稱當成 misc；size 夾在 1 到 6；沒有代號或代號重複的略過');
    t.eq([NS.layout(null, null, null).objs.length, NS.layout({}, null, null).w, NS.layout({}, null, null).h, problems(NS.layout({}, null, null))], [0, 7, 7, []], '沒有物件 → 7×7 的空房間');
  }
  {
    // 房間、座標、戶外
    const v = { rooms: [['1f', '一樓'], ['2f', '二樓']], objs: [obj('A-1', 'sofa', { room: '1f' }), obj('A-2', 'bed', { room: '2f' }), { code: 'A-3', sprite: 'plant' }, obj('A-4', 'lamp', { room: '2f' })] };
    t.eq([NS.layout(v, '1f', null).objs.map((o) => o.code), NS.layout(v, '2f', null).objs.map((o) => o.code), NS.layout(v, null, null).objs.map((o) => o.code)], [['A-1', 'A-3'], ['A-2', 'A-4'], ['A-1', 'A-3']], '只排這個房間的物件；沒寫 room 的算第一個房間；沒給房間鍵就是第一個房間');
    const fx = NS.layout({ objs: [obj('B-1', 'sofa', { size: [2, 1], x: 3, y: 2, rot: 1 }), obj('B-2', 'plant'), obj('B-3', 'table', { x: 1, y: 4 })] }, null, null);
    t.eq([[fx.objs[0].x, fx.objs[0].y, fx.objs[0].rot], [fx.objs[2].x, fx.objs[2].y], problems(fx)], [[3, 2, 1], [1, 4], []], '資料裡已經寫好座標的照著放，其他的自動排');
    const park = { name: '舊巷小公園', objs: [obj('P-1', 'tree'), obj('P-2', 'tree'), obj('P-3', 'bench'), obj('P-4', 'fountain'), obj('P-5', 'streetlamp'), obj('P-6', 'flowerbed'), obj('P-7', 'bin')] };
    const pk = NS.layout(park, null, null);
    t.eq([pk.wall, pk.floor, problems(pk)], [false, 'grass', []], '樹、路燈、噴泉為主的場所 → 戶外（沒有牆）、草地');
    t.eq([NS.layout(Object.assign({}, park, { wall: true }), null, null).wall, NS.layout({ outdoor: true, name: '海月沙灘', objs: [obj('S-1', 'bench')] }, null, null).floor, NS.layout({ floor: 'metal', objs: [] }, null, null).floor], [true, 'sand', 'metal'], '場所自己寫了 wall／outdoor／floor 就照它的');
    const many = { objs: [] }; for (let i = 0; i < 30; i++) many.objs.push(obj('M-' + String(i).padStart(2, '0'), i % 3 ? 'crate' : 'table'));
    const few = NS.layout({ objs: [obj('F-1', 'chair')] }, null, null), mm = NS.layout(many, null, null);
    t.ok(few.w === 7 && few.h === 7 && mm.w * mm.h > 49 && problems(mm).length === 0, '房間大小跟著東西多寡：1 件 7×7、30 件 ' + mm.w + '×' + mm.h);
  }
  {
    // 存檔的位置
    const base = NS.layout(bedroom(), 'main', null), by = {}; base.objs.forEach((o) => { by[o.code] = o; });
    const G = R.gridOf(base, null), free = [];
    for (let y = 1; y < base.h - 2; y++) for (let x = 1; x < base.w - 1; x++) if (!G.b[y * base.w + x] && !base.objs.some((o) => o.sprite !== 'rug' && x >= o.x && x < o.x + R.fw(o) && y >= o.y && y < o.y + R.fd(o))) free.push([x, y]);
    const spot = free.filter((p) => { const L = NS.layout(bedroom(), 'main', { 'HM-104': [p[0], p[1], 2] }); return problems(L).length === 0; })[0];
    const L1 = NS.layout(bedroom(), 'main', { 'HM-104': [spot[0], spot[1], 2] }), o1 = L1.objs.filter((o) => o.code === 'HM-104')[0];
    t.eq([o1.x, o1.y, o1.rot], [spot[0], spot[1], 2], '存檔說椅子在 (' + spot + ')、方向 2 → 就在那裡');
    t.eq(L1.objs.filter((o) => o.code !== 'HM-104').map((o) => [o.x, o.y, o.rot]), base.objs.filter((o) => o.code !== 'HM-104').map((o) => [o.x, o.y, o.rot]), '其他家具不受影響');
    t.eq(problems(L1), [], '套用存檔後一樣不重疊、都走得到');
    const P = by['HM-107'], L2 = NS.layout(bedroom(), 'main', { 'HM-104': [P.x, P.y, 0] }), c2 = L2.objs.filter((o) => o.code === 'HM-104')[0], p2 = L2.objs.filter((o) => o.code === 'HM-107')[0];
    t.ok(c2.x === P.x && c2.y === P.y && (p2.x !== P.x || p2.y !== P.y) && problems(L2).length === 0, '存檔的位置上原本有自動排的盆栽：照存檔放，盆栽讓到旁邊（' + [p2.x, p2.y] + '），一樣不重疊');
    const same = (saved) => JSON.stringify(NS.layout(bedroom(), 'main', saved)) === JSON.stringify(base);
    t.ok(same({ 'HM-104': [99, 99, 0] }) && same({ 'HM-104': [-1, 2, 0] }), '存檔的位置超出房間 → 略過，用自動排的');
    t.ok(same({ 'HM-104': [base.exits[0].x, base.exits[0].y, 0] }), '存檔把東西放在出口上 → 略過');
    t.ok(same({ 'NO-SUCH': [2, 2, 0] }) && same({}) && same(null) && same({ 'HM-104': 'oops' }) && same({ 'HM-104': [by['HM-104'].x, by['HM-104'].y, by['HM-104'].rot] }), '沒有這個代號、格式不對、或跟自動排的一樣 → 結果不變');
    const bedAt = NS.layout(bedroom(), 'main', { 'HM-101': [by['HM-102'].x, by['HM-102'].y, 0], 'HM-102': [by['HM-101'].x, by['HM-101'].y, by['HM-101'].rot] }), b1 = bedAt.objs[0], w1 = bedAt.objs[1];
    t.ok(problems(bedAt).length === 0 && ((b1.x === by['HM-102'].x && b1.y === by['HM-102'].y) || (w1.x === by['HM-101'].x && w1.y === by['HM-101'].y)), '兩件都有存檔而且互相卡到：至少照得到的那一件照存檔，結果還是合理（不重疊、走得到）');
    const rot5 = NS.layout(bedroom(), 'main', { 'HM-104': [spot[0], spot[1], 7] }).objs.filter((o) => o.code === 'HM-104')[0];
    t.eq([rot5.x, rot5.y, rot5.rot], [spot[0], spot[1], 0], '方向不是 0–3 → 當成 0');
    const rugSpot = NS.layout(bedroom(), 'main', { 'HM-106': [by['HM-111'].x, by['HM-111'].y, 0] }), rg = rugSpot.objs.filter((o) => o.code === 'HM-106')[0];
    t.ok(rg.x === by['HM-111'].x && rg.y === by['HM-111'].y && problems(rugSpot).length === 0, '地毯可以存在桌子底下（地板那一層，不算重疊）');
    const front = [base.entry[0], base.entry[1]], L5 = NS.layout(bedroom(), 'main', { 'HM-107': [front[0], front[1], 0] }), p5 = L5.objs.filter((o) => o.code === 'HM-107')[0];
    t.ok(problems(L5).length === 0 && (p5.x !== front[0] || p5.y !== front[1] || (L5.entry[0] === L5.exits[0].x && L5.entry[1] === L5.exits[0].y)), '玩家把盆栽搬到門口正前方：進門改站在出口那一格（或這個位置被略過），不會站在家具裡');
    const sv = { 'HM-104': [spot[0], spot[1], 2] };
    t.eq(JSON.stringify(NS.layout(bedroom(), 'main', sv)), JSON.stringify(NS.layout(bedroom(), 'main', sv)), '有存檔時排兩次結果也一樣');
  }
  {
    // 隨機場所：怎麼排都要合理
    const rr = rnd(4242), sizes = [[1, 1], [1, 1], [1, 1], [2, 1], [1, 2], [2, 2], [3, 1], [3, 2]]; let bad = [], maxW = 0, maxH = 0, n = 0, det = 0, ms = 0;
    for (let k = 0; k < 120 && bad.length < 6; k++) {
      const cnt = 3 + Math.floor(rr() * 28), objs = [];
      for (let i = 0; i < cnt; i++) { const kind = KINDS[Math.floor(rr() * KINDS.length)], o = { code: 'R' + k + '-' + String(i).padStart(2, '0'), sprite: kind }; if (rr() < 0.5) o.size = NS.DEF_SIZE[kind] || [1, 1]; else if (rr() < 0.4) o.size = sizes[Math.floor(rr() * sizes.length)]; objs.push(o); }
      const t0 = Date.now(), L = NS.layout({ objs }, null, null); ms = Math.max(ms, Date.now() - t0); n++;
      const pr = problems(L); if (pr.length) bad.push('第 ' + k + ' 組（' + cnt + ' 件，' + L.w + '×' + L.h + '）：' + pr.slice(0, 3).join('；'));
      if (L.objs.length !== cnt) bad.push('第 ' + k + ' 組：少了物件');
      if (JSON.stringify(NS.layout({ objs }, null, null)) !== JSON.stringify(L)) det++;
      maxW = Math.max(maxW, L.w); maxH = Math.max(maxH, L.h);
      // 隨便搬三件再排一次，也要合理
      const saved = {}; for (let i = 0; i < 3; i++) { const o = L.objs[Math.floor(rr() * L.objs.length)]; saved[o.code] = [Math.floor(rr() * L.w), Math.floor(rr() * L.h), Math.floor(rr() * 4)]; }
      const L2 = NS.layout({ objs }, null, saved), pr2 = problems(L2); if (pr2.length) bad.push('第 ' + k + ' 組套用存檔 ' + JSON.stringify(saved) + '：' + pr2.slice(0, 3).join('；'));
      if (L2.w !== L.w || L2.h !== L.h) bad.push('第 ' + k + ' 組：套用存檔後房間大小變了');
    }
    t.eq(bad, [], '隨機 ' + n + ' 個場所（3–30 件、各種大小），再各自亂搬三件：都在房間裡、不重疊、每一件都走得到（最大 ' + maxW + '×' + maxH + '、最慢一次 ' + ms + ' 毫秒）');
    t.eq(det, 0, '隨機場所重排一次，結果都一樣');
    t.ok(maxW <= 16 && maxH <= 14, '30 件以內都排在 16×14 以內');
  }

  // ---------------------------------------------------------------- 顏色與外觀
  t.section('顏色、款式、人物外觀');
  {
    t.eq([NS.colorOf('#AABBCC', '#000000'), NS.colorOf('#abc', '#000000'), NS.colorOf(null, '#123456'), NS.colorOf('', '#123456')], ['#aabbcc', '#aabbcc', '#123456', '#123456'], '色碼照用（統一小寫）；沒給就用預設');
    t.eq([NS.colorOf('霧藍', null), NS.colorOf('奶油白', null), NS.colorOf('櫻花粉', null), NS.colorOf('b', null), NS.colorOf('red', null)].map((c) => /^#[0-9a-f]{6}$/.test(c)), [true, true, true, true, true], '中文色名、代號、英文色名都對得到顏色');
    t.ok(NS.colorOf('霧藍', null) === NS.colorOf('藍', null) && NS.colorOf('奶油白', null) !== NS.colorOf('白', null), '「霧藍」是藍色系；「奶油白」先對到奶油色');
    t.ok(NS.colorOf('看不懂的款式', null) === NS.colorOf('看不懂的款式', null) && /^#[0-9a-f]{6}$/.test(NS.colorOf('看不懂的款式', null)), '看不懂的字固定對到同一個顏色');
    const o = { vars: { color: [['w', '奶油白'], ['b', '霧藍']], wood: [['oak', '原木'], ['wal', '胡桃']] }, st: { color: 'b' } };
    t.eq(j(NS.varTone(o, null)), { tone: NS.colorOf('霧藍', null), tint: NS.colorOf('原木', null) }, 'varTone：第一組款式是主色（照目前選的）、第二組是配色（沒選就第一個）');
    t.eq(j(NS.varTone(o, { color: 'w', wood: 'wal' })), { tone: NS.colorOf('奶油', null), tint: NS.colorOf('胡桃', null) }, 'varTone：存檔裡的狀態優先');
    t.eq(j(NS.varTone({}, null)), {}, '沒有款式 → 沒有顏色（用家具自己的預設色）');
    const lay = NS.layout({ objs: [{ code: 'V-1', sprite: 'sofa', vars: o.vars, st: o.st }, { code: 'V-2', sprite: 'sofa', tone: '#112233' }] }, null, null);
    t.eq([lay.objs[0].tone, lay.objs[0].tint, lay.objs[1].tone], [NS.colorOf('霧藍', null), NS.colorOf('原木', null), '#112233'], 'layout 會把款式換成 tone／tint；物件自己寫的 tone 優先');
    const a = R.mkLook(null, 'npc-1', []), b = R.mkLook(null, 'npc-1', []), c = R.mkLook(null, 'npc-2', []);
    t.ok(a.key === b.key && ['skin', 'hair', 'top', 'bot'].every((k) => /^#[0-9a-f]{6}$/i.test(a[k])), '沒給外觀的 NPC：用 id 固定配出一套（每次一樣）');
    t.ok([1, 2, 3, 4, 5, 6, 7, 8].map((i) => R.mkLook(null, 'npc-' + i, []).key).filter((k, i, arr) => arr.indexOf(k) === i).length >= 5 && c.key.length > 0, '不同的 NPC 長得不一樣');
    const lk = R.mkLook({ skin: '#f6d2b8', hair: '#4a3a5c', top: '#5fb7d9', tone: '#ffffff', style: 'bob' }, 'me', ['bag', '帽子', { k: 'umbrella', c: '#d9584f' }, '吉他']);
    t.eq([lk.skin, lk.hair, lk.top, lk.trim, lk.style, !!lk.bag, !!lk.hat, lk.umb, !!lk.inst], ['#f6d2b8', '#4a3a5c', '#5fb7d9', '#ffffff', 'mid', true, true, '#d9584f', true], 'look { skin, hair, top, tone, style }＋隨身物品（包、帽、傘、樂器）都反映在外觀上（bob 算中長髮）');
    t.eq(['short', 'mid', 'long', 'pony', 'bun', 'buzz'].map((s) => R.mkLook({ style: s }, 'x', []).style), ['short', 'mid', 'long', 'pony', 'bun', 'buzz'], '六種髮型');
    const av = R.mkLook({ skin: 1, hc: 2, outfit: 3, hb: 1, acc: 6 }, 'me', []);
    t.ok(/^#/.test(av.skin) && /^#/.test(av.top) && !!av.hat && av.key !== lk.key, '本體的捏臉資料（skin／hc／outfit／hb／acc 的編號）也吃');
    t.eq([R.emoteOf('看書'), R.emoteOf('喝咖啡'), R.emoteOf('work'), R.emoteOf('發呆中的某種狀態'), R.emoteOf(''), R.emoteOf('🎣')], ['📖', '☕', '💼', '', '', '🎣'], 'NPC 正在做的事對到頭上的小符號；看不懂就不顯示；本身是符號就照用');
  }

  // ---------------------------------------------------------------- 審查補強：奇怪的名字、很大的格子
  t.section('審查補強：奇怪的名字與很大的格子');
  {
    const { NS } = load();
    // sprite 或代號剛好叫 constructor／toString／hasOwnProperty／valueOf（物件內建的名字）：一律當成 misc、照樣排得進去
    const odd = ['constructor', 'toString', 'hasOwnProperty', 'valueOf'];
    let L = null, err = '';
    try {
      L = NS.layout({ objs: odd.map((k, i) => ({ code: 'ODD-' + i, sprite: k })).concat([{ code: 'constructor', sprite: 'chair' }, { code: 'toString', sprite: 'table' }, { code: 'hasOwnProperty', sprite: 'plant' }]) }, null, null);
    } catch (e) { err = String(e); }
    t.eq(err, '', 'layout：sprite 或代號叫 constructor／toString／hasOwnProperty／valueOf 也不會出錯');
    t.eq(L ? L.objs.length : -1, 7, '那七件全部排進去（代號叫 constructor 的不會被當成「已經看過」而漏掉）');
    t.ok(!!L && L.objs.every((o) => Number.isInteger(o.x) && Number.isInteger(o.y) && Number.isInteger(o.w) && Number.isInteger(o.h) && o.w >= 1 && o.h >= 1 && o.x >= 0 && o.y >= 0 && o.x < L.w && o.y < L.h), '每一件的位置和大小都是正常的整數');
    t.ok(!!L && odd.every((k, i) => { const o = L.objs.filter((x) => x.code === 'ODD-' + i)[0]; return !!o && o.w === 1 && o.h === 1; }), '看不懂的 sprite 名稱（含內建名字）＝1×1 的雜物');
    t.eq(odd.map((k) => NS.KINDS.indexOf(k)), [-1, -1, -1, -1], '這些名字不在 sprite 清單裡');
    // 超過 65536 格的格子：尋路的排序鍵不能把格子編號擠壞
    const W = 300, H = 300, b = new Uint8Array(W * H);
    for (let y = 0; y < H - 1; y++) b[y * W + 150] = 1;                     // 中間一道牆，只有最下面一格可以過
    const p = NS.path({ w: W, h: H, b }, [2, 2], [297, 3]);
    let good = p.length > 0 && p[0][0] === 2 && p[0][1] === 2 && p[p.length - 1][0] === 297 && p[p.length - 1][1] === 3, through = false;
    for (let i = 0; i < p.length && good; i++) {
      if (b[p[i][1] * W + p[i][0]]) good = false;
      if (i && (Math.abs(p[i][0] - p[i - 1][0]) > 1 || Math.abs(p[i][1] - p[i - 1][1]) > 1)) good = false;
      if (p[i][0] === 150 && p[i][1] === H - 1) through = true;
    }
    t.ok(good && through, '300×300 的格子（90,000 格）：找得到路、每一步都相鄰、從牆上唯一的缺口過去（' + p.length + ' 步）');
    const far = NS.path({ w: W, h: H, b: new Uint8Array(W * H) }, [0, 0], [299, 299]);
    t.eq(far.length, 300, '300×300 空地：對角線直直走 300 步');
  }
};

// ---------------------------------------------------------------- 單獨執行（沒有 rules.js 時也跑得起來）
if (require.main === module) {
  const ROOT = path.join(__dirname, '../../..');
  const st = { pass: 0, fail: 0, failures: [], section: '' };
  const SIMP = '这们个来时说对过还为发会经样点进现开关买卖门问间东车话让给从电视厅创边写见觉读认识选择单钱币账务员体动态应该吗亲爱师无报纸级练习库节约饭团鸡鲜坏维换装饰颜层专长绘画乐语园艺设计线图灯记录书馆历产网页众实尽听机处订议请谁谢题调证据结档钟';
  const SIMP_SET = new Set(SIMP);
  const simp = (s) => { const out = new Set(); for (const ch of String(s || '')) if (SIMP_SET.has(ch)) out.add(ch); return [...out]; };
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  let fake = null; try { fake = require('../fakehost.js'); } catch (e) { fake = null; }
  const t = {
    st, root: ROOT, fake, read, simp,
    section(n) { st.section = String(n); console.log('  · ' + n); },
    ok(c, msg) { if (c) st.pass++; else { st.fail++; st.failures.push('〔' + st.section + '〕 ' + msg); } return !!c; },
    eq(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) { st.pass++; return true; } st.fail++; st.failures.push('〔' + st.section + '〕 ' + msg + '\n      實際：' + x + '\n      應該：' + y); return false; },
    throws(fn, msg) { let threw = false; try { fn(); } catch (e) { threw = true; } return t.ok(threw, msg); },
    lint(rel) { const src = read(rel), body = src.replace(/const SIMP = '[^']*';/, ''); t.ok(/'use strict'/.test(src), rel + " 有 'use strict'"); t.ok(!src.split(/\r?\n/).some((l) => l === '======='), rel + ' 沒有整行 ======= 的行'); t.eq(simp(body), [], rel + ' 沒有簡體字'); }
  };
  Promise.resolve(module.exports(t)).catch((e) => { st.fail++; st.failures.push('測試檔丟錯：' + ((e && e.stack) || e)); }).then(() => {
    console.log((st.fail ? '✗ ' : '✓ ') + 'scene.test.js  ' + st.pass + ' 過' + (st.fail ? '、' + st.fail + ' 失敗' : ''));
    st.failures.forEach((x) => console.log('    ' + x));
    process.exit(st.fail ? 1 : 0);
  });
}
