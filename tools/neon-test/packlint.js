/* 新霓市・資料包檢查（不用瀏覽器）
 *
 *   node tools/neon-test/packlint.js                    檢查 os/neon/w/ 底下全部的資料包
 *   node tools/neon-test/packlint.js os/neon/w/street.js [更多檔案…]   只檢查指定的（其他資料包照樣載入，用來對照 go 的目的地、物品代號）
 *   加 -q 只印錯誤與總數；加 --json 最後多印一行 JSON（給別的工具讀）
 *
 * 做法：在假本體（fakehost.js）裡載入真的 world.js、lib.js 與資料包，把每一包交給 W.pack 的內容攔下來，照 docs/neon-city/world.md
 * 第 3 節逐項檢查。錯誤（✗）一定要修；注意（△）是建議。有任何錯誤就以 1 結束。
 * 檢查的項目：
 *   - W.pack 自己登記時發現的問題（W.problems：id／代號重複、dist／near／type／sprite／room 不認得、ui 掛點或小遊戲不在表上…）
 *   - 場所：id 格式與區、near 只用 §3.4 的地點、hours、rooms、ticket、jobs（時薪、班別、tasks）、npcs、至少 6 個物件
 *   - 物件：代號格式「區碼-場所碼-三位數」且區碼跟場所的區相符、全城唯一、type／sprite、size、seats、st、vars（2–6 個選項）、goods、至少 1 個動作
 *   - 動作：欄位都是引擎認得的、needs 的寫法、技能與能力名稱、fx 不超過本體的單次上限（含 min、ap、needs.coin 乘上最高物價倍率、needs.inv）、
 *     ui 掛點（§6）、小遊戲與模式（§5）、tiers、pick 對到 vars、shop 的商品、box、read 的 txt、go 的場所、room 的房間、photo、coll、memo、
 *     when、處理函式（CAN DYN POST VIS LAB OST）有登記、talk 的角色在場所的 npcs 裡、時間與價錢合理、文字長度
 *   - 物品：代號以區名或資料包名稱開頭、n、cat、p、keep、use（use 也要在本體上限內）
 *   - 全部的文字：沒有戀愛向的字眼、沒有常見的簡體字
 * 最後印出每一包的場所數、物件數、動作數、外觀變體數（每個物件 vars 選項數相乘，再全部加起來）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const fake = require('./fakehost.js');

const ROOT = fake.ROOT;
const args = process.argv.slice(2);
const QUIET = args.includes('-q');
const JSONOUT = args.includes('--json');
const fileArgs = args.filter((a) => a[0] !== '-');
const ALL = fs.readdirSync(path.join(ROOT, 'os/neon/w')).filter((f) => /\.js$/.test(f)).sort().map((f) => 'os/neon/w/' + f);
const rel = (f) => { const a = path.resolve(ROOT, f); return path.relative(ROOT, a).split(path.sep).join('/'); };
const TARGET = (fileArgs.length ? fileArgs : ALL).map(rel);
TARGET.forEach((f) => { if (!fs.existsSync(path.join(ROOT, f))) { console.log('✗ 找不到檔案：' + f); process.exit(1); } });

// 簡體字表：跟 rules.js 用同一份
const SIMP = (fs.readFileSync(path.join(__dirname, 'rules.js'), 'utf8').match(/const SIMP = '([^']*)'/) || [])[1] || '';
const SIMP_SET = new Set(SIMP);
const ROMANCE = ['曖昧', '戀人', '約會', '告白', '親吻', '情侶', '心動', '戀愛', '男朋友', '女朋友', '交往', '求婚', '暗戀'];

// 引擎認得的欄位（docs/neon-city/world.md §3；venue.js 的實作）
const VENUE_KEYS = 'id dist near only name en cat blurb hours power ticket rooms objs jobs biz npcs when whenWhy icon floor wall outdoor decor pack'.split(' ');
const OBJ_KEYS = 'code k room name aka art type sprite size seats power needPower hours desc st vars stText goods actions when ost lock lockWhy fixWhy x y rot tone tint v'.split(' ');
const ACT_KEYS = 'id label sub min ap needs fx cool cap hours always aux vis can dyn post lab soon log lockWhy role set toggle pick shop box read mini arg tiers ui talk photo coll memo go room sit emit when busy power needPower fixAct'.split(' ');
const NEED_KEYS = 'coin inv flag skill st item adult'.split(' ');
const WHEN_KEYS = 'season m d fest wx hrs'.split(' ');
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const WXS = ['clear', 'rain', 'fog', 'storm', 'neon', 'cloud', 'snow'];
const SKILLS = fake.SKILLS.map((x) => x[0]);
const ATTRS = Object.keys({ cha: 0, int: 0, phy: 0, eq: 0, cre: 0, fin: 0, hp: 0 });
const HKINDS = ['CAN', 'DYN', 'POST', 'VIS', 'LAB', 'OST'];
const STAR_CODES = ['HM', 'ST', 'TR', 'PT', 'FS', 'MO', 'CR'];
const DIST_CODE = { core: 'NC', alley: 'OL', port: 'SP', academy: 'BC', green: 'GL', sea: 'SS' };
const MAXMULT = 1.8;   // 最高的物價倍率（霓虹中心）

// —— 假的新霓市：world.js + lib.js，攔下每一次 W.pack ——
const w = fake.makeWorld({ coin: 30000, dist: 'core', packs: false });
w.load('os/neon/world.js'); w.load('os/neon/lib.js');
const W = w.W, C = w.window.NeonCatalog, L = w.window.NeonLib;
const CAPT = [];
let curFile = '';
const origPack = W.pack;
W.pack = function (id, def) { const p0 = W.problems.length; const ok = origPack.call(W, id, def); CAPT.push({ id: String(id), def, file: curFile, ok, problems: W.problems.slice(p0) }); return ok; };
const loadErr = {};
// 全部的資料包都載（對照 go、物品代號用）；只報告指定的那幾個檔案
ALL.concat(TARGET.filter((f) => ALL.indexOf(f) < 0)).forEach((f) => {
  curFile = f;
  try { w.load(f); } catch (e) { loadErr[f] = (e && e.stack) || String(e); }
});
curFile = '';

// —— 檢查 ——
let ERR = 0, WARN = 0;
const report = {};
function bucket(file) { return report[file] || (report[file] = { errs: [], warns: [], tot: { venues: 0, objs: 0, acts: 0, variants: 0 } }); }
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isInt = (v) => typeof v === 'number' && isFinite(v) && Math.round(v) === v;
const len = (s) => [...String(s == null ? '' : s)].length;
// 顯示寬度：中文一格、英數與空白半格（手機上按鈕排不排得下看這個）
const wid = (s) => [...String(s == null ? '' : s)].reduce((n, ch) => n + (ch.charCodeAt(0) < 0x2000 ? 0.5 : 1), 0);

function lintPack(P) {
  const B = bucket(P.file), def = P.def || {}, pid = P.id;
  const err = (m) => { B.errs.push(m); ERR++; };
  const warn = (m) => { B.warns.push(m); WARN++; };
  P.problems.forEach((m) => err('登記時的問題：' + m));
  if (!P.ok) return;
  if (!/^[a-z][a-z0-9-]{1,23}$/.test(pid)) err('資料包名稱要是小寫英數與 -：' + pid);
  const root = pid.split('-')[0];
  const DISTS = W.DIST;
  const knownKey = (k, list, where) => { if (list.indexOf(k) < 0) err(where + ' 不認得的欄位：' + k); };
  // 所有文字：戀愛向字眼、簡體字
  (function walk(v, at) {
    if (typeof v === 'string') {
      ROMANCE.forEach((x) => { if (v.indexOf(x) >= 0) err(at + ' 有不能用的字眼「' + x + '」'); });
      const sp = [...new Set([...v].filter((ch) => SIMP_SET.has(ch)))]; if (sp.length) err(at + ' 有簡體字：' + sp.join(''));
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, at + '[' + i + ']'));
    else if (isObj(v)) Object.keys(v).forEach((k) => { if (typeof v[k] !== 'function') walk(v[k], at + '.' + k); });
  })(def, pid);

  // —— 物品 ——
  const items = isObj(def.items) ? def.items : {};
  Object.keys(items).forEach((id) => {
    const it = items[id] || {}, tag = '物品 ' + id, pre = id.split('.')[0];
    if (DISTS.indexOf(pre) < 0 && pre !== pid && pre !== root) err(tag + ' 的代號要用區名（' + DISTS.join(' ') + '）或資料包名稱（' + root + '）開頭');
    if (!it.n || len(it.n) > 24) err(tag + ' 的 n 要有、24 字以內');
    if (!it.cat) warn(tag + ' 沒有 cat（分類）');
    if (!(typeof it.p === 'number' && it.p >= 0 && it.p <= 200000)) err(tag + ' 的 p（基準價）要是 0–200000 的數字');
    if (it.keep != null && !(isInt(it.keep) && it.keep >= 0)) err(tag + ' 的 keep 要是 0 以上的整數（0＝不會過期）');
    if (it.use != null) { const e = fake.fxErr(it.use); if (e) err(tag + ' 的 use 超過本體上限：' + e); }
    if (it.desc && len(it.desc) > 140) warn(tag + ' 的 desc 超過 140 字（會被截掉）');
  });
  // —— 閱讀內容 ——
  const txt = isObj(def.txt) ? def.txt : {};
  Object.keys(txt).forEach((k) => { const n = len(txt[k]); if (!n) err('txt ' + k + ' 是空的'); else if (n < 40) warn('txt ' + k + ' 只有 ' + n + ' 字，閱讀內容建議 80–250 字'); });
  // —— 處理函式 ——
  const hs = isObj(def.handlers) ? def.handlers : {};
  Object.keys(hs).forEach((kind) => { if (HKINDS.indexOf(kind) < 0) return; Object.keys(hs[kind] || {}).forEach((n) => { if (n.split('.')[0] !== root && n.split('.')[0] !== pid && DISTS.indexOf(n.split('.')[0]) < 0) warn('處理函式 ' + kind + '.' + n + ' 的名稱建議用資料包名稱或區名開頭'); }); });
  const usedTxt = {};

  (Array.isArray(def.venues) ? def.venues : []).forEach((v) => {
    if (!isObj(v) || !W.venue(v.id) || W.venue(v.id) !== v) return;   // 沒登記成功的（登記時的問題已經報了）
    const tag = '場所 ' + v.id;
    B.tot.venues++;
    Object.keys(v).forEach((k) => knownKey(k, VENUE_KEYS, tag));
    const vpre = String(v.id).split('.')[0];
    if (!/^[a-z][a-z0-9_-]*(\.[a-z0-9_-]+)+$/.test(v.id)) err(tag + ' 的 id 要寫成「區名.名稱」（小寫英數）');
    else if (v.dist !== '*' && vpre !== v.dist) err(tag + ' 的 id 要用所在的區（' + v.dist + '.）開頭');
    else if (v.dist === '*' && vpre !== root && vpre !== pid && vpre !== 'home') warn(tag + ' 是到處都有的場所，id 建議用資料包名稱（' + root + '.）開頭');
    if (!v.en) warn(tag + ' 沒有英文名稱 en');
    if (!v.cat) err(tag + ' 沒有 cat（這一帶的清單照它分組）');
    if (!v.blurb) warn(tag + ' 沒有 blurb（一句介紹）');
    if (len(v.name) > 12) warn(tag + ' 的名稱超過 12 字：' + v.name);
    if (v.hours != null && Array.isArray(v.hours) && !(v.hours[0] >= 0 && v.hours[0] <= 24 && v.hours[1] >= 0 && v.hours[1] <= 24 && v.hours[0] !== v.hours[1])) err(tag + ' 的 hours 要是 0–24 的 [開, 關]（可以跨午夜，例如 [18, 2]）');
    if (v.ticket != null) {
      if (!isObj(v.ticket) || !(typeof v.ticket.price === 'number' && v.ticket.price > 0)) err(tag + ' 的 ticket 要寫成 { price, n }');
      else { if (v.ticket.price > 2000) warn(tag + ' 的門票基準價 ' + v.ticket.price + ' 偏高（參考 80–300）'); if (!v.ticket.n) warn(tag + ' 的 ticket 沒有 n（票名）'); }
    }
    if (v.when != null) lintWhen(v.when, tag, err);
    const rooms = Array.isArray(v.rooms) ? v.rooms.filter((r) => Array.isArray(r) && r[0]).map((r) => r[0]) : [];
    const roomSeen = {}; rooms.forEach((r) => { if (roomSeen[r]) err(tag + ' 的 rooms 鍵重複：' + r); roomSeen[r] = 1; });
    const objs = Array.isArray(v.objs) ? v.objs : [];
    if (objs.length < 6) err(tag + ' 只有 ' + objs.length + ' 個物件（每個場所至少 6 個）');
    if (rooms.length) rooms.forEach((r) => { if (!objs.some((o) => (o.room != null ? o.room : rooms[0]) === r)) err(tag + ' 的房間 ' + r + ' 裡沒有任何物件'); });
    const npcRoles = (Array.isArray(v.npcs) ? v.npcs : []).map((p) => p && p.role).filter(Boolean);
    (Array.isArray(v.npcs) ? v.npcs : []).forEach((p) => { if (!isObj(p) || !p.role || !(isInt(p.n) && p.n >= 1 && p.n <= 30)) err(tag + ' 的 npcs 每一項要寫成 { role, n }'); });
    (Array.isArray(v.jobs) ? v.jobs : []).forEach((j) => {
      const jt = tag + ' 的工作 ' + ((j && j.id) || '?');
      if (!isObj(j) || !j.id || !j.n) { err(jt + ' 要有 id、n'); return; }
      if (!(typeof j.pay === 'number' && j.pay > 0)) err(jt + ' 要有 pay（時薪 NC）');
      else if (j.pay < 60 || j.pay > 400) warn(jt + ' 的時薪 ' + j.pay + ' 不在常見範圍（打工 70–140）');
      if (!Array.isArray(j.shifts) || !j.shifts.length || j.shifts.some((s) => !Array.isArray(s) || !(s[0] >= 0 && s[1] <= 24 && s[1] > s[0] && s[1] - s[0] <= 4))) err(jt + ' 的 shifts 要是 [[開始, 結束]]，一班最多 4 小時（一次結算不超過 240 分）');
      if (!Array.isArray(j.tasks) || !j.tasks.length) err(jt + ' 要有 tasks（[小遊戲, 模式]）');
    });
    if (v.biz != null && !(isObj(v.biz) && v.biz.kind)) err(tag + ' 的 biz 要寫成 { kind, n }');
    const codes = {}, names = {};
    objs.forEach((o) => {
      if (!isObj(o) || W.obj(o.code) !== o) return;
      const ot = tag + ' ' + o.code;
      B.tot.objs++;
      Object.keys(o).forEach((k) => knownKey(k, OBJ_KEYS, ot));
      const m = /^([A-Z]{2})-([A-Z]{2,3})-(\d{3})$/.exec(o.code);
      if (!m) err(ot + ' 的代號要寫成「區碼-場所碼-三位數」');
      else {
        if (v.dist !== '*' && m[1] !== DIST_CODE[v.dist]) err(ot + ' 的區碼要是 ' + DIST_CODE[v.dist] + '（' + v.dist + ' 區）');
        if (v.dist === '*' && STAR_CODES.indexOf(m[1]) < 0) err(ot + ' 是到處都有的場所，區碼要是 ' + STAR_CODES.join(' ') + ' 其中一個');
        codes[m[1] + '-' + m[2]] = 1;
      }
      if (names[o.name]) warn(ot + ' 跟 ' + names[o.name] + ' 同名：' + o.name); names[o.name] = o.code;
      if (len(o.name) > 12) warn(ot + ' 的名稱超過 12 字：' + o.name);
      if (!o.art) warn(ot + ' 沒有 art（emoji 或 inline SVG）');
      if (!o.type) err(ot + ' 沒有 type'); if (!o.sprite) err(ot + ' 沒有 sprite（場景要畫成什麼）');
      if (!o.desc) warn(ot + ' 沒有 desc');
      if (o.size != null && !(Array.isArray(o.size) && o.size.length === 2 && o.size.every((n) => isInt(n) && n >= 1 && n <= 6))) err(ot + ' 的 size 要是 [寬, 深]，1–6 的整數');
      if (o.seats != null && !(isInt(o.seats) && o.seats >= 0 && o.seats <= 12)) err(ot + ' 的 seats 要是 0–12 的整數');
      if (o.st != null && !isObj(o.st)) err(ot + ' 的 st 要是物件');
      if (o.when != null) lintWhen(o.when, ot, err);
      if (o.hours != null && !(Array.isArray(o.hours) && o.hours.length === 2)) err(ot + ' 的 hours 要寫成 [開, 關]');
      if (o.ost != null && !W.handler('OST', o.ost)) err(ot + ' 的 ost 處理函式沒有登記：' + o.ost);
      let combos = 1;
      if (o.vars != null) {
        if (!isObj(o.vars)) err(ot + ' 的 vars 要是 { 鍵: [[值, 名稱], …] }');
        else Object.keys(o.vars).forEach((k) => {
          const a = o.vars[k];
          if (!Array.isArray(a) || a.length < 2 || a.length > 8 || a.some((x) => !Array.isArray(x) || x[0] == null || !x[1])) { err(ot + ' 的 vars.' + k + ' 要有 2–8 個 [值, 名稱]'); return; }
          const vs = {}; a.forEach((x) => { if (vs[x[0]]) err(ot + ' 的 vars.' + k + ' 值重複：' + x[0]); vs[x[0]] = 1; });
          combos *= a.length;
          if (o.st && o.st[k] != null && !vs[o.st[k]]) err(ot + ' 的 st.' + k + ' 初始值不在 vars 裡');
        });
      }
      if (o.vars != null && isObj(o.vars) && Object.keys(o.vars).length) B.tot.variants += combos;
      if (o.goods != null) { if (!Array.isArray(o.goods)) err(ot + ' 的 goods 要是陣列'); else lintGoods(o.goods, ot, err); }
      const acts = Array.isArray(o.actions) ? o.actions : [];
      if (!acts.length) err(ot + ' 沒有任何動作');
      let local = 0;
      acts.forEach((a) => { if (isObj(a)) { B.tot.acts++; if (lintAct(v, o, a, ot + ':' + a.id, err, warn, rooms, npcRoles, usedTxt)) local++; } });
      if (acts.length && !local) warn(ot + ' 的動作全部都要靠別的系統（ui／mini／talk），系統還沒做好時這個物件只會顯示「開發中」');
    });
    if (Object.keys(codes).length > 1) warn(tag + ' 的物件用了不只一個場所碼：' + Object.keys(codes).join('、'));
  });
  Object.keys(txt).forEach((k) => { if (!usedTxt[k]) warn('txt ' + k + ' 沒有被任何 read 用到'); });
}
function lintWhen(wh, tag, err) {
  if (!isObj(wh)) { err(tag + ' 的 when 要是物件'); return; }
  Object.keys(wh).forEach((k) => { if (WHEN_KEYS.indexOf(k) < 0) err(tag + ' 的 when 不認得：' + k); });
  if (wh.season != null && !(Array.isArray(wh.season) && wh.season.every((s) => SEASONS.indexOf(s) >= 0))) err(tag + ' 的 when.season 要是 ' + SEASONS.join(' ') + ' 的陣列');
  if (wh.m != null && !(Array.isArray(wh.m) && wh.m.every((n) => isInt(n) && n >= 1 && n <= 12))) err(tag + ' 的 when.m 要是 1–12 的陣列');
  if (wh.d != null && !(Array.isArray(wh.d) && wh.d.length === 2 && wh.d.every((n) => isInt(n) && n >= 1 && n <= 31))) err(tag + ' 的 when.d 要是 [從, 到]');
  if (wh.wx != null && !(Array.isArray(wh.wx) && wh.wx.every((s) => WXS.indexOf(s) >= 0))) err(tag + ' 的 when.wx 要是 ' + WXS.join(' ') + ' 的陣列');
  if (wh.hrs != null && !(Array.isArray(wh.hrs) && wh.hrs.length === 2 && wh.hrs.every((n) => n >= 0 && n <= 24))) err(tag + ' 的 when.hrs 要是 [開, 關]');
  if (wh.fest != null && typeof wh.fest !== 'string') err(tag + ' 的 when.fest 要是節慶的鍵（字串）');
}
function lintGoods(list, tag, err) {
  list.forEach((g) => { const id = isObj(g) ? g.id : g; if (!C.get(id)) err(tag + ' 的商品不在物品目錄裡：' + id); if (isObj(g) && g.p != null && !(typeof g.p === 'number' && g.p >= 0)) err(tag + ' 的商品 ' + id + ' 價錢不對'); });
}
const isLocal = (a) => a.mini == null && a.ui == null && a.talk == null && !a.soon;
// 一個動作；回傳這個動作是不是不靠別的系統也能做
function lintAct(v, o, a, at, err, warn, rooms, npcRoles, usedTxt) {
  Object.keys(a).forEach((k) => { if (ACT_KEYS.indexOf(k) < 0) err(at + ' 不認得的欄位：' + k); });
  if (!a.id || !/^[a-z][a-z0-9_]{0,23}$/.test(String(a.id))) err(at + ' 的 id 要是小寫英數（例如 look、buy）');
  if (!a.label && !a.lab) err(at + ' 沒有 label');
  if (wid(a.label) > 16) err(at + ' 的 label 超過 16 個字寬：' + a.label); else if (wid(a.label) > 12) warn(at + ' 的 label 超過 12 個字寬（手機上會換行）：' + a.label);
  if (wid(a.sub) > 40) err(at + ' 的 sub 超過 40 個字寬'); else if (wid(a.sub) > 24) warn(at + ' 的 sub 超過 24 個字寬');
  if (a.log != null && len(a.log) > 120) warn(at + ' 的 log 超過 120 字');
  if (a.min != null && !(isInt(a.min) && a.min >= 0 && a.min <= 240)) err(at + ' 的 min 要是 0–240 的整數');
  if (a.ap != null && !(isInt(a.ap) && a.ap >= 0 && a.ap <= 3)) err(at + ' 的 ap 要是 0–3 的整數');
  if (a.cool != null && a.cool !== 'day' && !(isInt(a.cool) && a.cool > 0 && a.cool <= 10080)) err(at + ' 的 cool 要是 \'day\' 或分鐘數');
  if (a.cap != null && !(isInt(a.cap) && a.cap >= 1 && a.cap <= 50)) err(at + ' 的 cap 要是每天幾次（1–50）');
  if (a.hours != null && !(Array.isArray(a.hours) && a.hours.length === 2 && a.hours.every((n) => n >= 0 && n <= 24))) err(at + ' 的 hours 要寫成 [開, 關]');
  if (a.role != null && ['staff', 'owner', 'visitor'].indexOf(a.role) < 0) err(at + ' 的 role 要是 staff、owner 或 visitor');
  if (a.when != null) lintWhen(a.when, at, err);
  ['vis', 'can', 'dyn', 'post', 'lab'].forEach((k) => { if (a[k] != null && !W.handler(k.toUpperCase(), a[k])) err(at + ' 的 ' + k + ' 處理函式沒有登記：' + a[k]); });
  const kinds = ['shop', 'box', 'mini', 'ui', 'talk', 'read', 'pick'].filter((k) => a[k] != null && a[k] !== false);
  if (kinds.length > 1) err(at + ' 同時寫了 ' + kinds.join('、') + '：一個動作只能是一種行為（照這個順序只會用第一個）');
  // needs
  const n = a.needs;
  let price = 0;
  if (n != null) {
    if (!isObj(n)) err(at + ' 的 needs 要是物件');
    else {
      Object.keys(n).forEach((k) => { if (NEED_KEYS.indexOf(k) < 0) err(at + ' 的 needs 不認得：' + k); });
      if (n.coin != null) { if (!(typeof n.coin === 'number' && n.coin > 0)) err(at + ' 的 needs.coin 要是正數（基準價）'); else { price = Math.round(n.coin * MAXMULT); if (n.coin > 5000) warn(at + ' 的 needs.coin ' + n.coin + ' 偏高'); } }
      if (n.inv != null) { if (!isObj(n.inv)) err(at + ' 的 needs.inv 要是 { 物品代號: 數量 }'); else Object.keys(n.inv).forEach((id) => { if (!C.get(id)) err(at + ' 的 needs.inv 物品不在目錄裡：' + id); if (!(isInt(n.inv[id]) && n.inv[id] >= 1 && n.inv[id] <= 30)) err(at + ' 的 needs.inv 數量要是 1–30'); }); }
      if (n.skill != null) { if (!isObj(n.skill)) err(at + ' 的 needs.skill 要是 { 技能: 等級 }'); else Object.keys(n.skill).forEach((k) => { if (SKILLS.indexOf(k) < 0) err(at + ' 的 needs.skill 不認得的技能：' + k + '（可以用 ' + SKILLS.join(' ') + '）'); if (!(isInt(n.skill[k]) && n.skill[k] >= 1 && n.skill[k] <= 100)) err(at + ' 的 needs.skill 等級要是 1–100'); }); }
      if (n.st != null) { if (!isObj(n.st)) err(at + ' 的 needs.st 要是 { 狀態: 值 }'); else Object.keys(n.st).forEach((k) => { if (!(o.st && k in o.st) && !(o.vars && k in o.vars)) warn(at + ' 的 needs.st.' + k + ' 不在物件的 st／vars 初始值裡（第一次會是 undefined）'); }); }
      if (n.item != null && !(typeof n.item === 'string' || (Array.isArray(n.item) && n.item.length === 2 && n.item[0]))) err(at + ' 的 needs.item 要寫成 \'收藏代號\' 或 [代號, 名稱]');
      if (n.item != null && typeof n.item === 'string' && !a.lockWhy) warn(at + ' 的 needs.item 建議寫成 [代號, 名稱] 或加 lockWhy，玩家才知道缺什麼');
      if (n.adult != null && n.adult !== true) err(at + ' 的 needs.adult 只能寫 true');
      if (n.flag != null && typeof n.flag !== 'string') err(at + ' 的 needs.flag 要是旗標名稱');
    }
  }
  // fx 與一次結算的上限（plain／read／pick 照 fx＋min＋ap＋needs 算；mini 的 tiers 各自檢查）
  if (a.fx != null && !isObj(a.fx)) err(at + ' 的 fx 要是物件');
  const plan = JSON.parse(JSON.stringify(isObj(a.fx) ? a.fx : {}));
  if (a.min) plan.min = (plan.min || 0) + a.min;
  if (a.ap) plan.ap = (plan.ap || 0) + a.ap;
  if (price) plan.coin = (plan.coin || 0) - price;
  if (isObj(n) && isObj(n.inv)) { plan.inv = plan.inv || {}; Object.keys(n.inv).forEach((id) => { plan.inv[id] = (plan.inv[id] || 0) - n.inv[id]; }); }
  if (a.mini == null) { const e = fake.fxErr(plan); if (e) err(at + ' 的效果超過本體的單次上限：' + e); }
  if (isObj(a.fx)) {
    if (a.fx.coin > 0) err(at + ' 的 fx.coin 是正的：動作不能憑空給霓幣（收入要從工作、販售、獎金來，走系統的流程）');
    if (isObj(a.fx.inv)) Object.keys(a.fx.inv).forEach((id) => { if (!C.get(id)) err(at + ' 的 fx.inv 物品不在目錄裡：' + id); });
    if (a.fx.min != null) warn(at + ' 把時間寫在 fx.min：建議寫在動作的 min');
    ['en', 'mood'].forEach((k) => { if (Math.abs(a.fx[k] || 0) > 20) warn(at + ' 的 fx.' + k + ' = ' + a.fx[k] + ' 偏大（一般動作 1–10）'); });
  }
  // 各種行為
  if (a.ui != null && W.HOOKS.indexOf(a.ui) < 0) err(at + ' 的 ui 掛點不在 world.md §6 的表上：' + a.ui);
  if (a.mini != null) {
    const modes = W.MINIS[a.mini], mode = a.arg && a.arg.mode;
    if (!modes) err(at + ' 的小遊戲不在 world.md §5 的表上：' + a.mini);
    else if (modes.length && (mode == null || modes.indexOf(mode) < 0)) err(at + ' 的小遊戲 ' + a.mini + ' 要在 arg.mode 寫一個表上的模式（' + modes.join(' ') + '）');
    if (a.tiers != null) {
      if (!Array.isArray(a.tiers) || a.tiers.some((t) => !Array.isArray(t) || typeof t[0] !== 'number' || !isObj(t[1]))) err(at + ' 的 tiers 要寫成 [[分數門檻, fx], …]');
      else a.tiers.forEach((t) => { const e = fake.fxErr(t[1]); if (e) err(at + ' 的 tiers（' + t[0] + ' 分）超過上限：' + e); if (t[1].coin > 0) err(at + ' 的 tiers 不能給霓幣（獎金要有來源，走系統）'); });
    } else warn(at + ' 的小遊戲沒有 tiers（分數不會換成任何獎勵，只有小遊戲自己的經驗）');
  }
  if (a.talk != null && npcRoles.indexOf(a.talk) < 0) warn(at + ' 的 talk「' + a.talk + '」不在場所的 npcs 角色裡（' + (npcRoles.join('、') || '沒有 npcs') + '）');
  if (a.read != null) { usedTxt[a.read] = 1; if (!W.txt(a.read)) err(at + ' 的 read 找不到閱讀內容：' + a.read); }
  if (a.pick != null && !(o.vars && Array.isArray(o.vars[a.pick]) && o.vars[a.pick].length >= 2)) err(at + ' 的 pick 對不到物件的 vars.' + a.pick);
  if (a.shop != null) {
    const goods = isObj(a.shop) && Array.isArray(a.shop.goods) ? a.shop.goods : o.goods;
    if (a.shop !== true && !isObj(a.shop)) err(at + ' 的 shop 要是 true 或 { title, goods }');
    if (!Array.isArray(goods) || !goods.length) err(at + ' 的 shop 沒有商品（物件的 goods 或 shop.goods）'); else lintGoods(goods, at, err);
    if (Array.isArray(goods) && goods.length > 24) warn(at + ' 的貨架上有 ' + goods.length + ' 樣商品，建議分成幾個貨架');
  }
  if (a.box != null) { if (!isObj(a.box) || !(isInt(a.box.cap) && a.box.cap >= 1 && a.box.cap <= 200)) err(at + ' 的 box 要寫成 { cap: 1–200, cats: [分類] }'); else if (a.box.cats != null && !Array.isArray(a.box.cats)) err(at + ' 的 box.cats 要是陣列'); }
  if (a.go != null && !W.venue(a.go)) err(at + ' 的 go 找不到場所：' + a.go + '（要在某個資料包裡）');
  if (a.go != null && W.venue(a.go) && W.venue(a.go).dist !== '*' && v.dist !== '*' && W.venue(a.go).dist !== v.dist) warn(at + ' 的 go 走到別的區（' + W.venue(a.go).dist + '），只有那一區的地點才看得到這條路');
  if (a.room != null && rooms.indexOf(String(a.room)) < 0) err(at + ' 的 room 不在場所的 rooms 裡：' + a.room);
  if (a.photo != null && !(isObj(a.photo) && (a.photo.n || o.name))) err(at + ' 的 photo 要寫成 { n: 照片名稱, tone }');
  if (isObj(a.photo) && a.photo.n && len(a.photo.n.replace(/\{(loc|distName)\}/g, '霓虹國際百貨')) > 20) warn(at + ' 的照片名稱可能超過 20 字（會被截掉）');
  if (a.coll != null) {
    const c = a.coll;
    if (!isObj(c) || !c.id || !c.n) err(at + ' 的 coll 要寫成 { id, n, cat, rare, story }');
    else {
      const id = String(c.id).replace(/\{dist\}/g, 'academy').replace(/\{li\}/g, '6');
      if (!/^[a-z0-9][a-z0-9_.:-]{0,47}$/i.test(id) || /[{}]/.test(id)) err(at + ' 的 coll.id 不合格式（小寫英數與 . _ : -，可以用 {dist} {li}）：' + c.id);
      if (L && c.cat && L.CATS && L.CATS.indexOf(c.cat) < 0) err(at + ' 的 coll.cat 不認得：' + c.cat + '（' + L.CATS.join(' ') + '）');
      if (L && c.rare && L.RARES && L.RARES.indexOf(c.rare) < 0) err(at + ' 的 coll.rare 不認得：' + c.rare + '（' + L.RARES.join(' ') + '）');
      if (c.story && len(c.story) > 100) warn(at + ' 的 coll.story 超過 100 字');
    }
  }
  if (a.memo != null && !(Array.isArray(a.memo) && a.memo.length >= 2 && a.memo[0] && a.memo[1] && len(a.memo[1]) <= 60)) err(at + ' 的 memo 要寫成 [只記一次的鍵, 文字（60 字內）, 種類]');
  if (Array.isArray(a.memo) && a.memo[2] && L && L.LIFE && L.LIFE.indexOf(a.memo[2]) < 0) warn(at + ' 的 memo 種類不認得（會歸到「城市」）：' + a.memo[2]);
  if (a.set != null && !isObj(a.set)) err(at + ' 的 set 要是 { 狀態: 值 }');
  if (a.toggle != null && typeof a.toggle !== 'string') err(at + ' 的 toggle 要是狀態的鍵');
  if (a.emit != null && !/^[a-z][a-z0-9_.-]{1,40}$/.test(String(a.emit))) err(at + ' 的 emit 事件名稱不對：' + a.emit);
  if (a.emit != null && ['enter', 'leave', 'use', 'buy', 'spend', 'earn', 'mini', 'pack', 'packs', 'make', 'coll', 'memo', 'stat', 'tick', 'arrive', 'act', 'day', 'life', 'load', 'apply'].indexOf(String(a.emit)) >= 0) err(at + ' 的 emit 不能用引擎或本體的事件名稱：' + a.emit);
  if (a.sit && !(o.seats > 0)) warn(at + ' 寫了 sit，但物件的 seats 是 0（NPC 不會把它當座位）');
  // 沒有任何效果的動作（假按鈕）
  const effect = a.min || a.ap || isObj(a.fx) && Object.keys(a.fx).length || a.set || a.toggle != null || a.pick || a.shop || a.box || a.mini != null || a.ui != null || a.talk != null || a.read != null || a.photo || a.coll || a.memo || a.go != null || a.room != null || a.emit || a.post || a.dyn || (n && (n.coin || n.inv));
  if (!effect && !a.soon) err(at + ' 按了不會改變任何東西（假按鈕）：至少要花時間、有 fx、改狀態或開一個畫面');
  if (a.soon) warn(at + ' 標成開發中（soon）');
  return isLocal(a);
}

CAPT.filter((P) => TARGET.indexOf(P.file) >= 0).forEach(lintPack);
TARGET.forEach((f) => {
  const B = bucket(f);
  if (loadErr[f]) { B.errs.push('載入時出錯：' + loadErr[f]); ERR++; }
  else if (!CAPT.some((P) => P.file === f)) { B.errs.push('這個檔案沒有呼叫 NeonWorld.pack'); ERR++; }
  if (/^=======$/m.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))) { B.errs.push('原始碼有整行只有 ======= 的行'); ERR++; }
  if (!/'use strict'/.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))) { B.errs.push('沒有 \'use strict\''); ERR++; }
});
// 載入時印出來的警告（例如別人的資料包）不算在這裡；資料包自己丟出的錯誤已經在 loadErr

const TOT = { venues: 0, objs: 0, acts: 0, variants: 0 };
TARGET.forEach((f) => {
  const B = bucket(f), t = B.tot;
  Object.keys(TOT).forEach((k) => { TOT[k] += t[k]; });
  console.log((B.errs.length ? '✗ ' : '✓ ') + f + '  場所 ' + t.venues + '、物件 ' + t.objs + '、動作 ' + t.acts + '、外觀變體 ' + t.variants + (B.errs.length ? '、錯誤 ' + B.errs.length : '') + (B.warns.length ? '、注意 ' + B.warns.length : ''));
  B.errs.forEach((m) => console.log('    ✗ ' + m));
  if (!QUIET) B.warns.forEach((m) => console.log('    △ ' + m));
});
console.log('\n共 ' + TARGET.length + ' 個檔案：場所 ' + TOT.venues + '、物件 ' + TOT.objs + '、動作 ' + TOT.acts + '、外觀變體 ' + TOT.variants + '；錯誤 ' + ERR + '、注意 ' + WARN);
if (JSONOUT) console.log(JSON.stringify({ files: TARGET, total: TOT, errors: ERR, warnings: WARN, per: Object.fromEntries(TARGET.map((f) => [f, { tot: bucket(f).tot, errs: bucket(f).errs, warns: bucket(f).warns }])) }));
process.exit(ERR ? 1 : 0);
