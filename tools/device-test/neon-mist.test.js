/* 新霓市・迷霧事件簿（os/neon/mist.js、os/neon/mist-data.js）的資料與規則測試——不用瀏覽器（Node vm）
   驗：資料完整（代號不重複、線索數、地點名稱跟 NeonCity 一致）、每個效果都在 modules.md 的單次上限內、
   物品代號都在 NeonCatalog 或模組自己 add 的清單裡、旗標名稱合法；
   每個案件都「可解」（線索依賴沒有循環、每條線索都拿得到、每個謎題只有一個正解、每個結局都到得了）；
   規則函式的邊界（時段跨午夜、人物出沒時間、地點、鎖定、關聯板、地圖點擊、模組的行動按鈕）；全部文字沒有簡體字。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function boot() {
  const win = { console, Math, JSON, Object, Array, String, Number, Date, RegExp, Error, setTimeout, clearTimeout };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  for (const rel of ['os/neon/catalog.js', 'os/neon/mist-data.js', 'os/neon/mist.js']) vm.runInContext(read(rel), ctx, { filename: rel });
  return win;
}

// modules.md 的單次上限（跟 NeonCity.dc.html 的 hostCheck 一致）
const DISTS = ['core', 'alley', 'academy', 'port', 'green', 'sea'];
const ATTRS = ['cha', 'int', 'phy', 'eq', 'cre', 'fin', 'hp'];
const FK = /^[a-z][a-z0-9_.:-]{0,47}$/i, IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i;
function fxErr(fx, cat) {
  const int = (v) => typeof v === 'number' && isFinite(v) && Math.round(v) === v;
  const OK = ['coin', 'en', 'food', 'mood', 'fans', 'clues', 'ap', 'min', 'attr', 'ta', 'rep', 'flags', 'items', 'itemsDel', 'inv'];
  for (const k of Object.keys(fx)) if (!OK.includes(k)) return '不認得的變化 ' + k;
  if (fx.coin != null && (!int(fx.coin) || Math.abs(fx.coin) > 20000)) return 'coin';
  for (const k of ['en', 'food', 'mood']) if (fx[k] != null && (typeof fx[k] !== 'number' || Math.abs(fx[k]) > 40)) return k;
  if (fx.fans != null && (!int(fx.fans) || fx.fans < -5000 || fx.fans > 50000)) return 'fans';
  if (fx.clues != null && (!int(fx.clues) || fx.clues < 0 || fx.clues > 3)) return 'clues';
  if (fx.ap != null && (!int(fx.ap) || fx.ap < 0 || fx.ap > 3)) return 'ap';
  if (fx.min != null && (!int(fx.min) || fx.min < 0 || fx.min > 240)) return 'min';
  if (fx.attr) for (const k of Object.keys(fx.attr)) if (!ATTRS.includes(k) || !int(fx.attr[k]) || Math.abs(fx.attr[k]) > 3) return 'attr ' + k;
  if (fx.rep) for (const k of Object.keys(fx.rep)) if (!DISTS.includes(k) || !int(fx.rep[k]) || Math.abs(fx.rep[k]) > 10) return 'rep ' + k;
  if (fx.flags) for (const k of Object.keys(fx.flags)) { const v = fx.flags[k]; if (!FK.test(k)) return 'flag 名稱 ' + k; if (!(v === null || typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && v.length <= 40))) return 'flag 值 ' + k; }
  if (fx.items) { if (!Array.isArray(fx.items) || fx.items.length > 5) return 'items'; for (const it of fx.items) if (!it || !IK.test(String(it.id || '')) || !it.n || String(it.n).length > 24) return 'item ' + (it && it.id); }
  if (fx.inv) { const ks = Object.keys(fx.inv); if (ks.length > 12) return 'inv 太多'; for (const k of ks) { if (!IK.test(k) || !int(fx.inv[k]) || Math.abs(fx.inv[k]) > 30) return 'inv ' + k; if (!cat.get(k)) return 'inv 不在目錄 ' + k; } }
  return '';
}
// 旗標命名：模組名開頭，或是大家約定的共用旗標
const flagOk = (k) => /^mist\./.test(k) || k === 'hidden.zero_station';

// 常見的簡體字（繁體中文裡不會出現的字形）
const SIMP = '这们说时个为来对会发过还开关门问间车东号线图灯电记录书馆画报纸历样让应该无与专业产网页从众实现节么尽听写读机处见觉认语设订议请谁谢题调证据结谜档钟钢乐谱鸣岚华兴学习买卖级尔气广场张长闭头体动风飞鱼鸟马龙爱战绝给红绿蓝银铁钱计讯话详诉进远运边达选递适遗释导轨厅观览讲声响摆盘镜邮梦复剧旧库顾闻砚静温黄宫铃帘楼层阶厨卫灭烟饮饭条汤鸡猪锅碗筷类别终于够觉吗里';
function simpHits(str) { const out = new Set(); for (const ch of str) if (SIMP.includes(ch)) out.add(ch); return [...out]; }
function allStrings(o, out) { if (typeof o === 'string') out.push(o); else if (Array.isArray(o)) o.forEach((x) => allStrings(x, out)); else if (o && typeof o === 'object') Object.keys(o).forEach((k) => allStrings(o[k], out)); return out; }

// 從 NeonCity.dc.html 讀出六區的地點名稱
function cityPlaces() {
  const html = read('os/NeonCity.dc.html'), out = {};
  const re = /\{ k: '(\w+)', n: '[^']+',[\s\S]*?locs: \[((?:\['[^']+', '[^']+'\],? ?)+)\] \}/g;
  let m;
  while ((m = re.exec(html))) { const names = [...m[2].matchAll(/\['([^']+)', '([^']+)'\]/g)].map((x) => x[1]); out[m[1]] = names; }
  return out;
}

module.exports = async function (t) {
  const win = boot();
  const D = win.NeonMistData, R = win.NeonMist && win.NeonMist.R, CAT = win.NeonCatalog;
  const M = (win.NeonMods || []).find((m) => m.id === 'mist');
  t.section('迷霧事件簿・載入');
  t.ok(!!D && !!R && !!M && !!CAT, '資料、規則、模組、物品目錄都載入了');
  if (!D || !R || !M) return;

  // 假的新霓市（只給規則與行動按鈕用；不會真的改數值）
  let ext = null, applied = [];
  const S = (o) => Object.assign({ scr: 'city', day: 1, min: 600, dist: 'green', loc: 2, virt: '', locName: '', flags: {}, inv: {}, items: [], rep: {}, coin: 5000, ap: 10 }, o);
  let cur = S({});
  const H = { snap: () => cur, ext: () => (ext ? JSON.parse(JSON.stringify(ext)) : null), setExt: (id, v) => { ext = JSON.parse(JSON.stringify(v)); }, apply: (fx) => { applied.push(fx); return { ok: true }; }, check: () => ({ ok: true }), log() {}, feed() {}, toast() {}, refresh() {}, dists: () => null, opt() {}, setOpt() {}, busy: () => false };
  M.init(H);

  t.section('資料完整');
  t.eq(D.cases.map((c) => c.id), ['gl001', 'gl002', 'gl003', 'gl004'], '四個案件 GL-001～GL-004');
  t.eq(D.cases.map((c) => c.clues.length), [8, 6, 5, 6], '線索數：8、6、5、6');
  const ids = [];
  D.cases.forEach((c) => { ids.push(c.id); c.clues.forEach((x) => ids.push(x.id)); c.puzzles.forEach((z) => ids.push(z.id)); c.links.forEach((L) => ids.push(L.id)); });
  t.eq(ids.length, new Set(ids).size, '案件、線索、謎題、推論的代號全部不重複');
  t.ok(Object.keys(D.npcs).every((k) => !ids.includes(k)), '人物代號不跟線索撞名');
  const itemIds = [];
  D.cases.forEach((c) => c.endings.forEach((e) => itemIds.push(e.item.id)));
  D.cases.forEach((c) => c.puzzles.forEach((z) => { if (z.item) itemIds.push(z.item.id); }));
  D.station.areas.forEach((a) => { if (a.gift) itemIds.push(a.gift.id); (a.shop || []).forEach((s) => { if (s.kind === 'item') itemIds.push(s.id); }); });
  t.eq(itemIds.length, new Set(itemIds).size, '收藏物品代號不重複（借展的木框跟收藏的木框是同一件，只會拿到其中一個）');
  t.ok(itemIds.every((id) => /^mist\./.test(id) && IK.test(id)), '收藏物品代號都是「mist.」開頭且合法');
  D.cases.forEach((c) => {
    const cl = c.clues.map((x) => x.id), pz = c.puzzles.map((z) => z.id), lk = c.links.map((L) => L.id);
    c.clues.forEach((x) => {
      t.ok(x.n && x.n.length <= 24 && x.txt && x.log && x.s && x.s.length <= 10, c.code + ' ' + x.id + ' 名稱、內容、日誌、簡稱都有（簡稱 ≤10 字，按鈕放得下）');
      t.ok(['search', 'talk', 'puzzle'].includes(x.how), c.code + ' ' + x.id + ' 取得方式合法');
      if (x.how === 'search') {
        t.ok(x.at && DISTS.includes(x.at.d) && x.at.l >= -1 && x.at.l <= 6, c.code + ' ' + x.id + ' 有取得地點（區＋地點）');
        t.ok(x.win === null || (Array.isArray(x.win) && x.win[0] >= 0 && x.win[0] < 1440 && x.win[1] > 0 && x.win[1] <= 1440 && x.win[0] !== x.win[1]), c.code + ' ' + x.id + ' 時間條件合法');
        t.ok(x.act && x.min > 0 && x.min <= 60 && (x.ap || 0) <= 1, c.code + ' ' + x.id + ' 調查動作、時間、行動力合理');
        t.ok((x.need || []).every((n) => cl.includes(n) || pz.includes(n) || lk.includes(n)), c.code + ' ' + x.id + ' 需要的東西都在同一個案件裡');
      }
      if (x.how === 'puzzle') t.ok(pz.includes(x.puzzle) && c.puzzles.find((z) => z.id === x.puzzle).gives === x.id, c.code + ' ' + x.id + ' 由謎題 ' + x.puzzle + ' 給');
      if (x.how === 'talk') {
        const givers = Object.keys(D.npcs).filter((k) => Object.values(D.npcs[k].topics).some((tp) => tp.gives === x.id));
        t.eq(givers, [x.npc], c.code + ' ' + x.id + ' 只有 ' + x.npc + ' 會給');
        t.ok(c.npcs.includes(x.npc), c.code + ' ' + x.id + ' 給的人有列在案件人物裡');
      }
    });
    c.puzzles.forEach((z) => {
      t.ok(['mapdiff', 'pipes', 'order', 'melody', 'beam', 'clean'].includes(z.kind) && z.n && z.intro && z.hints && z.hints.length >= 2 && z.log, c.code + ' ' + z.id + ' 謎題資料完整（含至少 2 則提示）');
      t.ok(z.at === null || (DISTS.includes(z.at.d) && z.at.l >= 0 && z.at.l <= 6), c.code + ' ' + z.id + ' 地點合法');
      t.ok((z.need || []).every((n) => cl.includes(n) || pz.includes(n)), c.code + ' ' + z.id + ' 需要的線索都在同一個案件裡');
      t.ok(!z.gives || cl.includes(z.gives), c.code + ' ' + z.id + ' 給的線索存在');
    });
    const pairs = c.links.map((L) => [L.a, L.b].sort().join('+'));
    t.eq(pairs.length, new Set(pairs).size, c.code + ' 關聯板：每一對線索只有一個推論');
    t.ok(c.links.every((L) => cl.includes(L.a) && cl.includes(L.b) && L.a !== L.b && L.n && L.txt), c.code + ' 關聯板：推論都連兩條不同的線索');
    t.ok(c.links.filter((L) => L.core).length >= 2, c.code + ' 至少兩個關鍵推論');
    t.ok(c.final.need.every((n) => cl.includes(n) || pz.includes(n) || lk.includes(n) || /^t:[a-z]+\.[a-z0-9:.]+$/.test(n)), c.code + ' 結案條件都指向存在的東西');
    t.ok(c.links.filter((L) => L.core).every((L) => c.final.need.includes(L.id)), c.code + ' 關鍵推論都是結案條件');
    t.ok(c.endings.length >= 2 && new Set(c.endings.map((e) => e.id)).size === c.endings.length && c.endings.every((e) => e.id.length <= 40 && e.n && e.d && e.txt && e.feed && e.news && e.item), c.code + ' 結局（至少 2 個）資料完整、代號不重複');
    t.ok(new Set(c.endings.map((e) => e.feed)).size === c.endings.length && new Set(c.endings.map((e) => e.news)).size === c.endings.length, c.code + ' 每個結局的城市動態都不一樣');
    t.ok(c.npcs.every((k) => D.npcs[k] && D.npcs[k].cases[c.id]), c.code + ' 列出的人物都有在這個案件出現的設定');
  });
  t.eq(D.cases.find((c) => c.id === 'gl002').steps.length, 10, 'GL-002 照企劃書是十步');
  t.eq(D.cases.find((c) => c.id === 'gl002').clues.map((x) => x.n).sort(), ['舊音樂會海報', '歷史報紙', '匿名明信片', '店員的證詞', '未完成的樂譜', '空白唱片'].sort(), 'GL-002 的六張線索板跟企劃書一樣');
  t.eq(D.cases.find((c) => c.id === 'gl001').endings.map((e) => e.n), ['公開研究成果', '製作紀念展覽', '保存為個人收藏'], 'GL-001 三個結局');
  t.eq(D.cases.find((c) => c.id === 'gl002').endings.map((e) => e.n), ['舉辦紀念展', '發行復刻作品', '收藏檔案'], 'GL-002 三個結局');
  t.eq(D.cases.find((c) => c.id === 'gl004').lock, { any: 2, of: ['gl001', 'gl002', 'gl003'] }, 'GL-004 要完成任兩件才解鎖');

  t.section('人物');
  Object.keys(D.npcs).forEach((k) => {
    const n = D.npcs[k];
    t.ok(n.n && n.call && n.role && n.look && n.greet && n.deflect.length >= 1, k + ' 資料完整（含婉拒／岔開的台詞）');
    t.ok(n.where.length >= 1 && n.where.every((w) => DISTS.includes(w.d) && w.l >= 0 && w.l <= 6 && w.win && w.win[0] !== w.win[1] && w.doing), k + ' 有出現的時段與地點');
    Object.keys(n.cases).forEach((cid) => { const tok = n.cases[cid]; t.ok(tok === 'start' || !!R.get(D, tok), k + ' 在 ' + cid + ' 的出現條件存在'); });
    Object.keys(n.topics).forEach((key) => { t.ok(/^r:gl00\d$/.test(key) || !!R.get(D, key), k + ' 的話題 ' + key + ' 是傳聞或線索'); t.ok(!!n.topics[key].a, k + ' 的話題 ' + key + ' 有回答'); });
  });

  t.section('地點名稱跟新霓市本體一致');
  const city = cityPlaces();
  t.eq(Object.keys(city).sort(), DISTS.slice().sort(), '讀得到 NeonCity 的六區');
  Object.keys(D.places).forEach((k) => { const [d, l] = k.split(':'); t.eq(D.places[k], (city[d] || [])[+l], '地點 ' + k + ' 叫「' + D.places[k] + '」'); });
  const usedAt = [];
  D.cases.forEach((c) => { c.clues.forEach((x) => x.at && x.at.l >= 0 && usedAt.push(x.at.d + ':' + x.at.l)); c.puzzles.forEach((z) => z.at && usedAt.push(z.at.d + ':' + z.at.l)); });
  Object.values(D.npcs).forEach((n) => n.where.forEach((w) => usedAt.push(w.d + ':' + w.l)));
  t.ok(usedAt.every((k) => D.places[k]), '用到的地點都有名稱');
  t.eq(city.green[2], '無名書庫', 'GL-001 的「歷史檔案館」＝地下灰線的無名書庫（green 2）');
  t.eq(city.green[4], '灰線電台', 'GL-002 的「復古唱片館」＝灰線電台（green 4）的唱片角');
  t.eq(city.academy[1], '記憶檔案館', 'GL-003 的失落檔案在瀾核的記憶檔案館（academy 1）');

  t.section('效果都在單次上限內、旗標與物品合法');
  D.cases.forEach((c) => {
    c.clues.forEach((x) => { if (x.how === 'search') t.eq(fxErr(R.clueFx(x), CAT), '', c.code + ' 調查 ' + x.id + ' 的效果合法'); });
    c.puzzles.forEach((z) => t.eq(fxErr(R.puzFx(D, z), CAT), '', c.code + ' 謎題 ' + z.id + ' 的效果合法'));
    c.endings.forEach((e) => {
      const fx = R.endFx(c, e);
      t.eq(fxErr(fx, CAT), '', c.code + ' 結局 ' + e.id + ' 的效果合法');
      t.ok(Object.keys(fx.flags).every(flagOk), c.code + ' 結局 ' + e.id + ' 的旗標名稱合法（mist. 開頭或共用旗標）');
      t.eq(fx.flags['mist.' + c.id], e.id, c.code + ' 結局 ' + e.id + ' 設 mist.' + c.id + ' = 結局代號');
      t.eq(fx.flags['hidden.zero_station'], c.id === 'gl001' ? true : undefined, c.code + ' 結局 ' + e.id + (c.id === 'gl001' ? ' 解鎖零號記憶車站' : ' 不動零號記憶車站'));
      t.ok(!fx.coin || fx.coin > 0, c.code + ' 結局只給霓幣、不扣');
    });
  });
  Object.values(D.npcs).forEach((n) => Object.values(n.topics).forEach((tp) => t.eq(fxErr(R.talkFx(D, tp), CAT), '', '訪談的效果合法')));
  t.ok(!!CAT.get('mist.soda') && CAT.get('mist.soda').n === '灰線汽水', '灰線汽水用 NeonCatalog.add 註冊了（重新整理後名字還在）');
  D.station.areas.forEach((a) => {
    (a.acts || []).forEach((x) => t.eq(fxErr({ min: x.min }, CAT), '', '零號記憶車站 ' + a.id + ' 的互動時間合法'));
    if (a.gift) t.eq(fxErr({ min: 5, items: [Object.assign({ from: '零號記憶車站' }, a.gift)] }, CAT), '', '零號記憶車站 ' + a.id + ' 的紀念收藏合法');
    (a.shop || []).forEach((s) => { const fx = { coin: -R.price(s.p) }; if (s.kind === 'item') fx.items = [{ id: s.id, n: s.n, cat: s.cat, note: s.note }]; else fx.inv = { [s.id]: 1 }; t.eq(fxErr(fx, CAT), '', '紀念品商店 ' + s.id + ' 合法（背包的東西都在物品目錄裡）'); });
  });
  t.eq(D.station.areas.map((a) => a.n), ['舊售票大堂', '失物招領室', '舊月台', '展示車廂', '歷史檔案館', '訊號展示室', '紀念品商店', '參觀服務站'], '零號記憶車站八個區域');
  t.ok(D.station.areas.every((a) => a.gift || a.shop) && D.station.areas.some((a) => (a.acts || []).some((x) => x.start === 'gl002')), '每區都有紀念收藏或商品，參觀服務站可以接 GL-002 委託');
  t.eq(R.price(120), 78, '灰線物價：120 × 0.65 = 78 霓幣');

  t.section('每個案件都可解：依賴沒有循環、線索都拿得到、結局都到得了');
  // 依賴圖：線索／謎題 → 需要的東西；談話線索 → 出示的線索＋那個人出現的條件
  const dep = {};
  D.cases.forEach((c) => {
    c.clues.forEach((x) => {
      if (x.how === 'search') dep[x.id] = (x.need || []).slice();
      else if (x.how === 'puzzle') dep[x.id] = [x.puzzle];
      else { const n = D.npcs[x.npc], key = Object.keys(n.topics).find((k) => n.topics[k].gives === x.id), rv = n.cases[c.id]; dep[x.id] = (key.startsWith('r:') ? [] : [key]).concat(rv === 'start' ? [] : [rv]); }
    });
    c.puzzles.forEach((z) => { dep[z.id] = (z.need || []).slice(); });
  });
  const color = {}; let cyc = '';
  const visit = (v, stack) => { if (color[v] === 2) return; if (color[v] === 1) { cyc = stack.concat(v).join(' → '); return; } color[v] = 1; (dep[v] || []).forEach((u) => visit(u, stack.concat(v))); color[v] = 2; };
  Object.keys(dep).forEach((v) => visit(v, []));
  t.eq(cyc, '', '線索依賴沒有循環');
  // 模擬一個玩家：只用合法的方式（調查、解謎、出示線索、連關聯板）一路做到結案
  function playAll(order) {
    const P = R.blank(); let day = 1;
    const done = [];
    for (const cid of order) {
      const c = R.caseOf(D, cid);
      if (R.state(D, P, cid) === 'lock') return { stuck: cid + ' 還鎖著', P };
      R.startCase(P, cid, [day, 600]);
      const p = P.c[cid];
      for (let round = 0; round < 50; round++) {
        let moved = false;
        c.clues.forEach((x) => { if (x.how === 'search' && !p.k[x.id] && R.needOk(D, P, cid, x.need)) { p.k[x.id] = [day, 600]; moved = true; } });
        c.puzzles.forEach((z) => { if (!p.p[z.id] && R.needOk(D, P, cid, z.need)) { p.p[z.id] = [day, 610]; if (z.gives) p.k[z.gives] = [day, 610]; if (z.kind === 'melody') p.x.heard = 1; moved = true; } });
        c.npcs.forEach((nid) => {
          if (!R.npcKnown(D, P, nid, cid)) return;
          const n = D.npcs[nid];
          ['r:' + cid].concat(c.clues.filter((x) => p.k[x.id]).map((x) => x.id)).forEach((key) => {
            if (p.q[nid + '.' + key]) return;
            const tp = R.topic(n, key); p.q[nid + '.' + key] = tp ? 1 : 2; moved = true;
            if (tp && tp.gives && !p.k[tp.gives]) p.k[tp.gives] = [day, 620];
          });
        });
        c.links.forEach((L) => { if (!p.i[L.id] && p.k[L.a] && p.k[L.b]) { p.i[L.id] = [day, 630]; moved = true; } });
        if (!moved) break;
      }
      const rd = R.ready(D, P, cid);
      if (!rd.ok) return { stuck: cid + ' 缺 ' + rd.miss.join('、'), P };
      p.s = 2; p.e = c.endings[0].id; p.te = [day, 700]; done.push(cid); day++;
    }
    return { stuck: '', P, done };
  }
  const run1 = playAll(['gl001', 'gl002', 'gl003', 'gl004']);
  t.eq(run1.stuck, '', '照順序 GL-001 → GL-004 全部做得完');
  t.eq(playAll(['gl004']).stuck, 'gl004 還鎖著', 'GL-004 一開始是鎖著的');
  t.eq(playAll(['gl002', 'gl003', 'gl004']).stuck, '', '不做 GL-001、只做 GL-002 和 GL-003 也能解鎖並完成 GL-004');
  t.eq(playAll(['gl003', 'gl001', 'gl004']).stuck, '', 'GL-003、GL-001 之後做 GL-004 也行');
  D.cases.forEach((c) => t.ok(c.clues.every((x) => run1.P.c[c.id].k[x.id]), c.code + ' 每一條線索都拿得到'));
  D.cases.forEach((c) => t.ok(c.links.every((L) => run1.P.c[c.id].i[L.id]), c.code + ' 每一個推論都連得出來'));
  const g2 = run1.P.c.gl002, c2 = R.caseOf(D, 'gl002');
  t.ok(c2.steps.every((s) => s.done.every((tok) => R.has(D, run1.P, 'gl002', tok))), 'GL-002 十步流程每一步都會完成');
  t.ok(!!g2.q['lin.b4'], 'GL-002 要跟退休音樂人談過');
  // 每個結局都到得了：在結案前一刻換成每一個結局
  D.cases.forEach((c) => c.endings.forEach((e) => { const fx = R.endFx(c, e); t.ok(R.ready(D, run1.P, c.id).ok && fxErr(fx, CAT) === '', c.code + ' 結局「' + e.n + '」到得了'); }));
  // 結案後的進度大小（存在 H.ext，上限約 60KB）
  const P1 = run1.P; P1.z = { in: [5, 600], g: { hall: [5, 610], lost: [5, 620], platform: [5, 630], car: [5, 640], archive: [5, 650], signal: [5, 660], desk: [5, 670] }, d: { ticket: 1, book: 1, bell: 1, note: 1, year: 1, replay: 1, visit: 1, gl002: 1 }, b: { 'mist.z.badge': 1 } }; P1.r = { 'end.gl001': 1, 'end.gl002': 1, 'end.gl003': 1, 'end.gl004': 1, 'n.gl001': 1 };
  t.ok(JSON.stringify(P1).length < 8000, '全部做完的進度只有 ' + JSON.stringify(P1).length + ' 字元（遠低於 60KB）');

  t.section('謎題都只有一個正解');
  const Z = (id) => R.get(D, id);
  // 地圖比對
  const map = Z('a.map').map;
  t.ok(map.diffs.length >= map.need && map.need >= 5, '地圖比對：至少要找 5 處，資料裡有 ' + map.diffs.length + ' 處');
  const st = (w, id) => map[w].st.find((x) => x[0] === id);
  const seg = (w, ref) => map[w].lines.some((L) => L.dash.includes(ref));
  map.diffs.forEach((d) => {
    let real = false, near = true;
    if (d.kind === 'old') { real = !!st('old', d.ref) && !st('now', d.ref); near = Math.hypot(st('old', d.ref)[2] - d.x, st('old', d.ref)[3] - d.y) < 6; }
    if (d.kind === 'now') { real = !!st('now', d.ref) && !st('old', d.ref); near = Math.hypot(st('now', d.ref)[2] - d.x, st('now', d.ref)[3] - d.y) < 6; }
    if (d.kind === 'name') { real = !!st('old', d.ref) && !!st('now', d.ref) && st('old', d.ref)[1] !== st('now', d.ref)[1]; near = Math.hypot(st('old', d.ref)[2] - d.x, st('old', d.ref)[3] - d.y) < 6; }
    if (d.kind === 'line') { const [a, b] = d.ref.split('-'); real = seg('old', d.ref) !== seg('now', d.ref); near = Math.hypot((st('old', a)[2] + st('old', b)[2]) / 2 - d.x, (st('old', a)[3] + st('old', b)[3]) / 2 - d.y) < 6; }
    if (d.kind === 'title') real = map.old.title !== map.now.title;
    t.ok(real && near && d.r >= 18, '地圖比對：' + d.n + '（真的不一樣、圈的位置對、點擊範圍夠大）');
  });
  for (let i = 0; i < map.diffs.length; i++) for (let j = i + 1; j < map.diffs.length; j++) { const a = map.diffs[i], b = map.diffs[j]; t.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r - 8, '地圖比對：' + a.id + ' 和 ' + b.id + ' 的點擊範圍不重疊'); }
  const same = map.old.st.filter((x) => { const y = st('now', x[0]); return y && y[1] === x[1] && y[2] === x[2] && y[3] === x[3]; });
  t.ok(same.every((x) => map.diffs.every((d) => Math.hypot(d.x - x[2], d.y - x[3]) > d.r || d.ref === x[0])), '地圖比對：兩張圖都一樣的站，不在任何圈圈裡（點那裡不會算對）');
  t.eq(R.mapHit(map, 176, 96, []), 0, '點鐘塔站 → 第一處');
  t.eq(R.mapHit(map, 176, 96, [0]), -2, '已經找到的再點 → 不重複算');
  t.eq(R.mapHit(map, 34, 150, []), -1, '點中央站（兩張圖一樣）→ 不算');
  t.eq(R.mapHit(map, 176 + 21, 96, []), 0, '在圈圈邊緣內 → 算');
  t.eq(R.mapHit(map, 176 + 23, 96, []), -1, '超出圈圈 → 不算');
  // 訊號面板
  const g = Z('a.sig').grid;
  t.eq(R.pipesSolutions(g).length, 1, '訊號面板：只有一種接法');
  t.ok(R.pipesOk(g, g.tiles), '訊號面板：資料裡的正解接得通');
  t.ok(!R.pipesOk(g, R.pipeMasks(g, g.start)), '訊號面板：一開始不是解開的');
  t.eq(Object.keys(R.pipeLit(g, g.tiles)).length, g.w * g.h, '訊號面板：正解時每一格都亮');
  t.eq(R.rot(12, 1), 9, '轉一次：左＋下 → 上＋左');
  t.eq(R.rot(5, 2), 5, '直的轉兩次一樣');
  // 鏡子與光
  const bg = Z('d.beam').grid, bs = R.beamSolutions(bg);
  t.eq(bs.length, 1, '鏡子與光：只有一種擺法');
  t.ok(!R.beam(bg, bg.start).hit, '鏡子與光：一開始光沒照到');
  t.ok(bg.mirrors.every((m) => R.beam(bg, bs[0]).path.some((q) => q[0] === m[0] && q[1] === m[1])), '鏡子與光：正解用到每一面鏡子');
  t.ok(R.beam(bg, [0, 0, 0, 0, 0, 0]).path.length >= 1, '鏡子與光：碰到柱子會停下來');
  // 時間軸
  D.cases.forEach((c) => c.puzzles.filter((z) => z.kind === 'order').forEach((z) => {
    const ys = z.events.map((e) => e.y);
    t.eq(new Set(ys).size, ys.length, c.code + ' ' + z.id + ' 年份都不同（排序只有一個正解）');
    t.eq(z.start.slice().sort(), z.events.map((e, i) => i), c.code + ' ' + z.id + ' 一開始的順序是完整的排列');
    t.ok(!R.orderOk(z, z.start), c.code + ' ' + z.id + ' 一開始不是排好的');
    const ok = z.events.map((e, i) => i).sort((a, b) => z.events[a].y - z.events[b].y);
    t.ok(R.orderOk(z, ok), c.code + ' ' + z.id + ' 照年份排就對');
    t.eq(R.orderRight(z, ok), z.events.length, c.code + ' ' + z.id + ' 排對時每一張都在對的位置');
    t.ok(!R.orderOk(z, ok.slice(0, -1)) && !R.orderOk(z, ok.map((x, i) => (i === 1 ? ok[0] : x))), c.code + ' ' + z.id + ' 少一張或重複都不算');
  }));
  // 旋律
  const mz = Z('b.mel'), ans = R.melAnswer(mz);
  t.eq(new Set(mz.mel.words).size, 7, '旋律：七個唱名對到七個不同的詞（翻譯只有一種）');
  t.ok(mz.mel.notes.every((n) => n[0] >= 0 && n[0] <= 6 && n[1] > 0 && n[1] <= 4), '旋律：每個音都在 Do–Si、拍數合理');
  t.eq(R.melText(mz, ans), '我們還在老地方等你回來唱完', '旋律翻出來的句子');
  t.ok(mz.result.includes(R.melText(mz, ans)), '旋律：解開時顯示的句子跟資料一致');
  t.ok(R.melOk(mz, ans) && !R.melOk(mz, ans.slice().reverse()) && !R.melOk(mz, ans.slice(0, 6)), '旋律：只有原本的順序算對');
  t.ok(new Set(ans).size === ans.length, '旋律：不是單純的上行音階');
  // 古董
  const cz = Z('d.clean');
  t.ok(!R.fragOk(cz.frag.start) && R.fragOk([0, 4, 8, 0]), '古董修復：一開始圖紋是歪的，轉回原位才算');
  t.ok(R.dustDone([0, 0]) && !R.dustDone([0, 1]), '古董清潔：每一塊都要擦乾淨');

  t.section('規則邊界');
  t.ok(!R.inWin([1260, 240], 1259) && R.inWin([1260, 240], 1260) && R.inWin([1260, 240], 0) && R.inWin([1260, 240], 239) && !R.inWin([1260, 240], 240), '跨午夜的時段 21:00–04:00');
  t.ok(R.inWin([1380, 1440], 1439) && !R.inWin([1380, 1440], 1379) && !R.inWin([1380, 1440], 0), '23:00–24:00 只有最後一小時');
  t.ok(R.inWin(null, 0) && R.inWin(null, 1439), '沒有時間條件＝任何時間');
  t.eq(R.fmtWin([1260, 240]), '21:00–04:00', '時段顯示');
  t.eq(R.fmtWin([1380, 1440]), '23:00–24:00', '到午夜顯示 24:00');
  const wei = D.npcs.wei;
  t.ok(!!R.npcHere(wei, S({ dist: 'green', loc: 3, min: 780 })) && !R.npcHere(wei, S({ dist: 'green', loc: 3, min: 1080 })) && !R.npcHere(wei, S({ dist: 'green', loc: 3, min: 779 })), '魏伯 13:00–18:00 在舊時光遊戲廳');
  t.ok(!!R.npcHere(wei, S({ dist: 'green', loc: 0, min: 1300 })) && !R.npcHere(wei, S({ dist: 'green', loc: 3, min: 1300 })), '魏伯晚上在灰線舊車站，不在遊戲廳');
  t.ok(!R.npcHere(wei, S({ dist: 'green', loc: 3, min: 800, virt: 'circle' })), '在靈網裡碰不到人');
  const P0 = R.blank();
  t.eq(D.cases.map((c) => R.state(D, P0, c.id)), ['new', 'new', 'new', 'lock'], '一開始：三件未開始、GL-004 未解鎖');
  R.startCase(P0, 'gl001', [1, 600]);
  t.ok(!R.startCase(P0, 'gl001', [1, 610]), '同一件案子不會開始兩次');
  t.eq(R.state(D, P0, 'gl001'), 'open', '開始後是調查中');
  let L0 = R.leads(D, P0, S({ dist: 'green', loc: 5, min: 600 }));
  t.eq(L0.map((x) => x.id), ['a1'], '灰線任何地點都能看論壇（第一條線索）');
  t.eq(R.leads(D, P0, S({ dist: 'alley', loc: 0, min: 600 })).length, 0, '不在灰線就看不到論壇');
  t.eq(R.leads(D, R.blank(), S({ dist: 'green', loc: 5, min: 600 })).length, 0, '還沒開始的案件不會出現可調查的事');
  P0.c.gl001.k.a1 = [1, 620];
  t.eq(R.leads(D, P0, S({ dist: 'green', loc: 2, min: 600 })).map((x) => x.id), ['a2'], '有了論壇貼文，無名書庫才找得到舊路線圖');
  const late = R.leads(D, P0, S({ dist: 'green', loc: 2, min: 1390 }));
  t.ok(late.length === 1 && !late[0].ok && /09:00–23:00/.test(late[0].why), '無名書庫 23:00 以後：看得到但不能調查，告訴你什麼時候來');
  Object.assign(P0.c.gl001.k, { a2: [1, 650], a3: [1, 700], a4: [1, 800] }); P0.c.gl001.p['a.map'] = [1, 700];
  const nightL = R.leads(D, P0, S({ dist: 'green', loc: 0, min: 1300 }));
  t.ok(nightL.some((x) => x.id === 'a6' && x.ok) && nightL.some((x) => x.t === 'npc' && x.id === 'wei'), '夜裡的灰線舊車站：售票口的車票、魏伯都在');
  t.ok(R.leads(D, P0, S({ dist: 'green', loc: 0, min: 700 })).some((x) => x.id === 'a6' && !x.ok), '白天的舊車站：車票找不到（只有夜裡）');
  t.ok(R.has(D, P0, 'gl001', 'a.map') && !R.has(D, P0, 'gl001', 'a.sig') && R.has(D, P0, 'gl001', 'start') && !R.has(D, P0, 'gl001', 'end'), '條件判斷：謎題、開始、結案');
  t.ok(R.npcKnown(D, P0, 'wei', 'gl001') && !R.npcKnown(D, P0, 'wei', 'gl002') && !R.npcKnown(D, P0, 'lin', 'gl002'), '人物要在對的案件、拿到對的線索後才知道');
  const c1 = R.caseOf(D, 'gl001');
  t.eq(R.linkFind(c1, 'a6', 'a4').id, 'a.i2', '關聯板：兩條線索哪一條先選都一樣');
  t.eq(R.linkFind(c1, 'a1', 'a8'), null, '關聯板：沒有關係的兩條 → 沒有推論');
  t.ok(!R.ready(D, P0, 'gl001').ok, '還沒找齊不能結案');
  t.eq(R.clueFx(R.get(D, 'a6')), { min: 30, ap: 1, clues: 1 }, '關鍵證據：花時間、行動力，城市線索 +1');
  t.eq(R.clueFx(R.get(D, 'a2')), { min: 30 }, '一般線索只花時間');
  t.eq(R.puzFx(D, R.get(D, 'a.map')), { min: 20, clues: 1 }, '地圖比對給出關鍵證據 → 城市線索 +1');
  t.eq(R.talkFx(D, D.npcs.wei.topics.a3), { min: 10 }, '問魏伯 10 分鐘');
  t.ok(R.zeroOpen(R.blank(), S({ flags: { 'hidden.zero_station': true } })) && !R.zeroOpen(R.blank(), S({})), '零號記憶車站：看共用旗標 hidden.zero_station');
  t.eq(R.norm({ v: 1, c: { gl001: { s: 1 } } }).c.gl001.k, {}, '讀到不完整的進度會補齊欄位');
  t.eq(R.norm('壞掉的資料'), R.blank(), '讀到壞掉的進度會從頭開始，不會出錯');

  t.section('時間軸：每個案件都有');
  D.cases.forEach((c) => {
    const hasOrder = c.puzzles.some((z) => z.kind === 'order');
    t.ok(hasOrder || (Array.isArray(c.chron) && c.chron.length >= 4), c.code + ' 有時間軸（排序謎題或唯讀時間軸）');
    (c.chron || []).forEach((e, i) => {
      t.ok(c.clues.some((x) => x.id === e.need), c.code + ' 時間軸第 ' + (i + 1) + ' 格對應的線索存在：' + e.need);
      t.ok(typeof e.y === 'string' && e.y.length > 0 && e.y.length <= 12 && typeof e.t === 'string' && e.t.length > 4, c.code + ' 時間軸第 ' + (i + 1) + ' 格有年代與內容');
    });
    if (c.chron) {
      t.ok(c.clues.every((x) => c.chron.some((e) => e.need === x.id)), c.code + ' 每條線索都會點亮至少一格時間軸');
    }
  });
  {
    const c2 = R.caseOf(D, 'gl002'), Pc = R.blank();
    t.eq(R.chron(Pc, c2).filter((e) => e.on).length, 0, '還沒開始：時間軸全是空格');
    R.startCase(Pc, 'gl002', [1, 600]); Pc.c.gl002.k.b1 = [1, 610]; Pc.c.gl002.k.b3 = [1, 620];
    t.eq(R.chron(Pc, c2).map((e) => e.on), [true, false, true, false, false, false], '拿到唱片與報紙：只亮對應的兩格');
    c2.clues.forEach((x) => { Pc.c.gl002.k[x.id] = [1, 700]; });
    t.ok(R.chron(Pc, c2).every((e) => e.on), '線索找齊：時間軸全部亮起');
  }

  t.section('模組的行動按鈕');
  const acts = (o) => M.acts(S(o)).map((a) => a.n);
  ext = null; M.on('load', S({}));
  t.eq(acts({ dist: 'green', loc: 3 }), ['迷霧事件簿'], '灰線任何地點都有「迷霧事件簿」');
  t.eq(acts({ dist: 'alley', loc: 0 }), [], '其他區沒有可調查的線索時不出現');
  t.eq(acts({ dist: 'green', loc: 3, virt: 'circle' }), [], '在靈網裡不出現');
  ext = JSON.parse(JSON.stringify(P0)); M.on('load', S({}));
  t.eq(acts({ dist: 'green', loc: 0, min: 1300 }), ['迷霧事件簿', '調查：這裡有 2 件事'], '一個地點有兩件事 → 一顆「這裡有 2 件事」');
  t.eq(acts({ dist: 'green', loc: 1, min: 700 }), ['迷霧事件簿', '調查：這裡有 2 件事'], '古董店：票根盒＋梅姨');
  const p3 = R.blank(); R.startCase(p3, 'gl003', [1, 600]); p3.c.gl003.k = { c1: [1, 610], c2: [1, 1390] };
  ext = p3; M.on('load', S({}));
  t.eq(acts({ dist: 'academy', loc: 1, min: 600 }), ['迷霧事件簿', '調查：節目紀錄'], '瀾核記憶檔案館有線索時，其他區也出現（迷霧事件簿＋調查）');
  t.eq(acts({ dist: 'academy', loc: 0, min: 600 }), [], '瀾核其他地點沒有');
  ext = JSON.parse(JSON.stringify(run1.P)); M.on('load', S({}));
  t.eq(acts({ dist: 'green', loc: 0, flags: { 'hidden.zero_station': true } }), ['迷霧事件簿', '前往：零號記憶車站'], 'GL-001 完成後，灰線舊車站出現「前往：零號記憶車站」');
  t.eq(acts({ dist: 'green', loc: 1, flags: { 'hidden.zero_station': true } }), ['迷霧事件簿'], '其他地點不會出現零號記憶車站入口');
  M.on('life', S({}));
  t.eq(acts({ dist: 'green', loc: 0 }), ['迷霧事件簿'], '開新人生：進度清空');
  const allActs = [];
  [P0, p3, run1.P].forEach((pp) => { ext = JSON.parse(JSON.stringify(pp)); M.on('load', S({})); ['green', 'academy', 'alley'].forEach((d) => { for (let l = 0; l < 7; l++) for (let m = 0; m < 1440; m += 60) M.acts(S({ dist: d, loc: l, min: m, flags: { 'hidden.zero_station': true } })).forEach((a) => allActs.push(a)); }); });
  t.ok(allActs.length > 0 && allActs.every((a) => a.n.length <= 14 && String(a.sub || '').length <= 24 && typeof a.run === 'function'), '所有行動按鈕：名稱 ≤14 字、說明 ≤24 字、按了有動作（共 ' + allActs.length + ' 次）');
  // tick 要很快
  const t0 = process.hrtime.bigint(); let took = 0;
  for (let i = 0; i < 2000; i++) if (M.on('tick', S({ dist: i % 2 ? 'green' : 'alley' }))) took++;
  const perTick = Number(process.hrtime.bigint() - t0) / 1e6 / 2000;
  t.ok(perTick < 0.5, '世界時鐘 tick 每次 ' + perTick.toFixed(4) + ' ms（< 2ms）');
  t.ok(took > 0 && took < 1000, '灰線偶爾出現都市傳說動態，其他區不會（2000 次裡 ' + took + ' 次）');

  t.section('文字：台灣繁體中文');
  const texts = allStrings(D, []).join('\n');
  t.eq(simpHits(texts), [], '劇情資料裡沒有簡體字');
  t.eq(simpHits(read('os/neon/mist.js')), [], 'mist.js（畫面文字與註解）裡沒有簡體字');
  t.eq(simpHits(read('tools/device-test/neon-mist.test.js').replace(/const SIMP = '[^']*';/, '')), [], '這個測試檔沒有簡體字');
  t.ok(!/\bAI\b|ChatGPT|OpenAI|fetch\(/.test(read('os/neon/mist.js').replace(/不用 AI/g, '')), 'mist.js 不呼叫 AI、不連網路（資料檔用 <script> 載入）');
  t.ok(!/localStorage|warmth\.neon\.save/.test(read('os/neon/mist.js')), 'mist.js 不直接碰存檔');
  t.ok(!/戀|曖昧|約會對象|告白/.test(texts), '沒有戀愛／曖昧內容');
};
