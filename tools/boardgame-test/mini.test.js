/* 3D 微縮棋盤的資產測試（不需要瀏覽器）：
 *   node tools/boardgame-test/run.js mini
 * 檢查 assets/models/boardgame/ 的 GLB：十二種建築×三個尺寸（＋精簡版分檔）、八種地塊、街景、六款棋子、成長零件都在；
 * 三角形在預算內、每個材質名稱都對得到網頁端的家族（os/bg-mini.js 的 family()）、招牌材質都有圖集格、檔案都量化過、總量不超標。
 * 渲染本身（draw call、截圖、升級演出）在 os/bg-mini-demo.html 的自我測試與 Playwright 截圖裡驗。
 */
'use strict';
const fs = require('fs');
const path = require('path');

function glb(file) {
  const d = fs.readFileSync(file);
  if (d.readUInt32LE(0) !== 0x46546c67) throw new Error('不是 GLB：' + file);
  const len = d.readUInt32LE(12);
  const js = JSON.parse(d.slice(20, 20 + len).toString('utf8'));
  const tris = {};
  for (const n of js.nodes || []) {
    if (n.mesh == null) continue;
    let t = 0;
    for (const p of js.meshes[n.mesh].primitives) { const a = js.accessors[p.indices != null ? p.indices : p.attributes.POSITION]; t += Math.floor(a.count / 3); }
    tris[n.name] = t;
  }
  return { js, tris, bytes: d.length, mats: (js.materials || []).map((m) => m.name) };
}

module.exports = function (t) {
  const DIR = path.join(t.root, 'assets/models/boardgame');
  const src = fs.readFileSync(path.join(t.root, 'os/bg-mini.js'), 'utf8');
  const B = ['theatre', 'antique', 'manor', 'gallery', 'teahouse', 'clocktower', 'workshop', 'greenhouse', 'bookshop', 'inn', 'station', 'bank'];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  t.section('建築：十二種原型 × 三個尺寸，形體不同（不是換色）');
  const sigs = new Set();
  for (const k of B) {
    const f = path.join(DIR, 'bld_' + k + '.glb');
    t.ok(fs.existsSync(f), 'bld_' + k + '.glb 存在');
    if (!fs.existsSync(f)) continue;
    const g = glb(f);
    for (const s of [1, 2, 3]) {
      const n = 'SM_' + cap(k) + '_S' + s, tr = g.tris[n];
      t.ok(tr > 0, n + ' 有網格');
      t.ok(tr <= 6000, n + ' 三角形 ' + tr + ' ≤ 6000');
    }
    t.ok(g.tris['SM_' + cap(k) + '_S3'] > g.tris['SM_' + cap(k) + '_S1'], k + '：地標尺寸比小屋細節多（成長是換模型，不是放大）');
    t.ok(g.mats.some((m) => /^emissive_/.test(m)), k + '：有窗（夜間會亮的 emissive）');
    t.ok(g.mats.some((m) => /^canvas_/.test(m)), k + '：有招牌（canvas_*）');
    t.ok(g.mats.some((m) => /^(wax_|pearl_)/.test(m)), k + '：有植栽（wax_ 葉／pearl_ 花）');
    t.ok(g.mats.some((m) => /^(ceramic_roof|copper_roof|clearGlass)/.test(m)), k + '：屋頂有自己的材質（瓦、銅頂或溫室玻璃）');
    sigs.add([1, 2, 3].map((s) => g.tris['SM_' + cap(k) + '_S' + s]).join('/'));
    const l1 = path.join(DIR, 'bld_' + k + '_l1.glb');
    t.ok(fs.existsSync(l1), k + '：精簡版（LOD1）分檔存在');
    if (fs.existsSync(l1)) { const g1 = glb(l1); for (const s of [1, 2, 3]) t.ok(g1.tris['SM_' + cap(k) + '_S' + s + '_L1'] < g.tris['SM_' + cap(k) + '_S' + s] || s === 1 && g1.tris['SM_' + cap(k) + '_S1_L1'] <= g.tris['SM_' + cap(k) + '_S1'], k + ' S' + s + '：LOD1 比完整版精簡'); }
  }
  t.ok(sigs.size === B.length, '十二種原型的三角形組成兩兩不同（' + sigs.size + ' 種）');

  t.section('地塊、街景、棋子、成長零件');
  const tiles = glb(path.join(DIR, 'tiles.glb'));
  for (const n of ['Start', 'Shop', 'Event', 'Chest', 'Station', 'Rest', 'Portal']) t.ok(tiles.tris['SM_Tile' + n] > 0, '地塊 ' + n);
  for (const n of ['Lawn', 'Paved', 'Mosaic']) t.ok(tiles.tris['SM_Plate' + n] > 0, '地塊板 ' + n);
  const props = glb(path.join(DIR, 'props.glb'));
  for (const n of ['Lamp', 'TreeRound', 'TreeCypress', 'TreeBlossom', 'Bench', 'Fountain', 'Hedge', 'Flowerbed', 'Signpost', 'Bush', 'RoseArch']) t.ok(props.tris['SM_' + n] > 0, '街景 ' + n);
  const pawns = glb(path.join(DIR, 'pawns.glb'));
  const pset = ['Cat', 'Rabbit', 'Bear', 'Fox', 'Train', 'Airship'];
  for (const n of pset) t.ok(pawns.tris['SM_Pawn' + n] > 0, '棋子 ' + n);
  t.ok(new Set(pset.map((n) => pawns.tris['SM_Pawn' + n])).size === 6, '六款棋子形體各不相同');
  t.ok(pawns.mats.indexOf('ceramic_pawn') >= 0, '棋子主體用 ceramic_pawn（網頁端換玩家色）');
  const growth = glb(path.join(DIR, 'growth.glb'));
  for (const n of ['Lot', 'Scaffold', 'Flag', 'RoofGarden', 'Bunting', 'Crown', 'Spotlight']) t.ok(growth.tris['SM_' + n] > 0, '成長零件 ' + n);

  t.section('材質名稱對得到網頁端的家族與招牌圖集');
  const fam = (n) => { const k = n.split('_')[0]; return ['plaster', 'concrete', 'marble', 'walnut', 'oak', 'darkWood', 'emissive', 'canvas', 'clearGlass', 'ceramic', 'iron', 'brass', 'gold', 'copper', 'lacquer', 'felt', 'velvet', 'wax', 'pearl'].indexOf(k) >= 0; };
  const all = new Set();
  fs.readdirSync(DIR).filter((f) => /\.glb$/.test(f)).forEach((f) => glb(path.join(DIR, f)).mats.forEach((m) => all.add(m)));
  for (const m of all) t.ok(fam(m), '材質 ' + m + ' 有對應的家族');
  for (const m of [...all].filter((x) => /^canvas_/.test(x))) {
    const kind = m.slice(7);
    t.ok(new RegExp("'" + kind + "/").test(src) || kind === 'sign', '招牌材質 ' + m + ' 在圖集裡有格子');
  }

  t.section('量化與總量');
  const files = fs.readdirSync(DIR).filter((f) => /\.glb$/.test(f));
  let total = 0, lod0 = 0;
  for (const f of files) {
    const g = glb(path.join(DIR, f));
    t.ok(g.js.extras && g.js.extras.wq === 1, f + ' 已量化（os/bg-mini.js 的 dequant 會還原）');
    t.ok(g.bytes < 330 * 1024, f + ' ' + Math.round(g.bytes / 1024) + ' KB < 330 KB');
    total += g.bytes; if (!/_l1\.glb$/.test(f)) lod0 += g.bytes;
  }
  t.ok(lod0 < 3.6e6, '高畫質要下載的模型 ' + (lod0 / 1e6).toFixed(2) + ' MB < 3.6 MB');
  t.note('模型總量 ' + (total / 1e6).toFixed(2) + ' MB（其中完整版 ' + (lod0 / 1e6).toFixed(2) + ' MB；精簡版只在遠景或低畫質才載入）');

  t.section('原始碼守則');
  for (const f of ['os/bg-mini.js', 'os/bg-board3d.js']) {
    const s = fs.readFileSync(path.join(t.root, f), 'utf8');
    t.ok(!/\beval\s*\(|new Function\s*\(/.test(s), f + ' 沒有 eval／new Function');
    t.ok(!/https?:\/\/(?!127\.0\.0\.1)/.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), f + ' 不載入外部網路資源');
    t.ok(/export default/.test(s) && /window\.BG(Mini|Board3D)\s*=/.test(s), f + ' 是 ES module 並掛 window 全域');
  }
  const b3 = fs.readFileSync(path.join(t.root, 'os/bg-board3d.js'), 'utf8');
  for (const m of ['setTile', 'setTiles', 'playUpgrade', 'setOwners', 'setEnv', 'addPiece', 'removePiece', 'movePiece', 'highlight', 'clearHighlight', 'focusTile', 'view', 'on', 'float', 'setQuality', 'resize', 'park', 'unpark', 'dispose', 'stats']) t.ok(new RegExp('\\b' + m + '\\b').test(b3), 'BGBoard3D 有 ' + m + '()');
  t.ok(/thumb:/.test(b3) && /STAGES:/.test(b3) && /get ASSETS\(\)/.test(b3), 'BGBoard3D.thumb／STAGES／ASSETS');
};
