// 新霓市（NeonEntry）場所資料包檢查：node tools/neon-test/entry-packlint.mjs os/neon/e/p-*.js
// 規格：docs/neon-city/entry-venues.md
import fs from 'node:fs';
import vm from 'node:vm';

export const FLOOR_KINDS = {
  counter: [90, 52], register: [70, 56], shelf: [70, 110], bookcase: [70, 120], case: [70, 100], fridge: [46, 110],
  vending: [44, 104], atm: [40, 92], kiosk: [34, 84], arcade: [46, 100], claw: [52, 110], booth: [60, 120], gate: [60, 56],
  table: [70, 34], desk: [80, 46], chair: [22, 40], stool: [18, 30], sofa: [96, 44], bench: [80, 28], bed: [110, 40],
  piano: [80, 56], drum: [60, 50], guitar: [20, 56], mic: [16, 70], speaker: [30, 60], stage: [160, 20], lightrig: [30, 110], camera: [30, 80],
  rack: [70, 80], mannequin: [30, 100], mirror: [34, 100], easel: [40, 80], plant: [28, 56], tree: [60, 150], flowers: [70, 26], tank: [100, 80],
  stove: [60, 50], oven: [46, 60], sink: [54, 50], washer: [46, 56], locker: [60, 110], crate: [40, 36], cart: [50, 44],
  robot: [36, 70], server: [46, 120], telescope: [36, 70], lamp: [16, 150], fountain: [110, 60], statue: [40, 110], board: [60, 90],
  umbrella: [70, 100], swing: [70, 100], slide: [90, 80], boat: [140, 50]
,
  ferris: [140, 200], carousel: [130, 110], lighthouse: [70, 210], clocktower: [70, 210], mailbox: [30, 62], container: [140, 100], sandcastle: [50, 40]
};
export const WALL_KINDS = { screen: [120, 60, 40], poster: [34, 46, 50], window: [90, 70, 40], wshelf: [70, 30, 60], clock: [24, 24, 30], neon: [100, 24, 24], painting: [60, 44, 50], map: [80, 54, 46], menu: [70, 44, 40] };
export const DIDS = ['center', 'alley', 'academy', 'harbor', 'green', 'seawall'];
export const PREFIX = { center: 'ce', alley: 'al', academy: 'ac', harbor: 'hb', green: 'gr', seawall: 'sw' };
export const SKILLS = ['music', 'dance', 'act', 'cook', 'art', 'photo', 'code', 'biz', 'read', 'garden', 'craft', 'work', 'style', 'sport'];
const STATS = ['energy', 'hunger', 'mood', 'hygiene'];
const FLOORS = ['wood', 'tile', 'carpet', 'concrete', 'stone', 'grass', 'sand', 'metal', 'water'];
const LIGHTS = ['warm', 'cool', 'neon', 'dim'];
const DECOS = ['plain', 'stripe', 'brick', 'panel', 'tile', 'wood', 'glass'];
const GOS = ['wear', 'photo', 'starlight', 'estate', 'transit'];
const BASE_ITEMS = ['snack', 'ingredient', 'ticket', 'drink'];
const HEX = /^#[0-9A-Fa-f]{6}$/, ID = /^[a-z0-9_]+$/;

export function loadPacks(files) {
  const window = { NEON_PACKS: [] };
  const ctx = vm.createContext({ window, console });
  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  return window.NEON_PACKS;
}

export function lint(packs) {
  const errs = [], warns = [];
  const E = (w, m) => errs.push(w + '：' + m), W = (w, m) => warns.push(w + '：' + m);
  const itemsAll = new Set(BASE_ITEMS);
  for (const p of packs) for (const k of Object.keys(p.items || {})) itemsAll.add(k);
  const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
  const seenD = new Set();
  let nV = 0, nO = 0, nA = 0, nG = 0;
  for (const p of packs) {
    if (!DIDS.includes(p.did)) { E('資料包', '區代號錯誤 ' + p.did); continue; }
    if (seenD.has(p.did)) E(p.did, '同一區有兩個資料包'); seenD.add(p.did);
    for (const [k, it] of Object.entries(p.items || {})) {
      if (!new RegExp('^' + PREFIX[p.did] + '\\.[a-z0-9_]+$').test(k)) E(p.did + ' 物品 ' + k, '代號要用 ' + PREFIX[p.did] + '. 開頭');
      if (!it || typeof it.n !== 'string' || !it.n) E(p.did + ' 物品 ' + k, '缺名稱');
      if (it && it.eat) for (const [s, v] of Object.entries(it.eat)) if (!STATS.includes(s) || !num(v, -40, 40)) E(p.did + ' 物品 ' + k, 'eat 錯誤 ' + s);
    }
    if (!Array.isArray(p.venues) || !p.venues.length) { E(p.did, '沒有場所'); continue; }
    const vids = new Set();
    for (const v of p.venues) {
      nV++; const vw = p.did + '/' + v.id;
      if (!ID.test(v.id || '')) E(vw, '場所 id 格式'); if (vids.has(v.id)) E(vw, '場所 id 重複'); vids.add(v.id);
      for (const f of ['n', 'en', 'sub', 'desc']) if (typeof v[f] !== 'string' || !v[f]) E(vw, '缺 ' + f);
      if (v.sub && v.sub.length > 34) W(vw, 'sub 太長');
      if (!Array.isArray(v.open) || v.open.length !== 2 || !num(v.open[0], 0, 24) || !num(v.open[1], 1, 30) || v.open[1] <= v.open[0]) E(vw, 'open 錯誤');
      if (v.fee != null && !num(v.fee, 0, 5000)) E(vw, 'fee 範圍');
      const w = v.w == null ? 640 : v.w; if (!num(w, 480, 1000)) E(vw, 'w 範圍 480～1000');
      const t = v.theme || {};
      if (!t.outdoor && (!HEX.test(t.wall || '') || !HEX.test(t.wall2 || ''))) E(vw, 'theme.wall/wall2');
      if (!FLOORS.includes(t.floor)) E(vw, 'theme.floor'); if (!HEX.test(t.fc || '')) E(vw, 'theme.fc'); if (!HEX.test(t.trim || '')) E(vw, 'theme.trim');
      if (!LIGHTS.includes(t.light)) E(vw, 'theme.light'); if (t.deco && !DECOS.includes(t.deco)) E(vw, 'theme.deco');
      if (v.sign != null && (typeof v.sign !== 'string' || !/^[A-Z0-9 .&'!-]{1,12}$/.test(v.sign))) E(vw, 'sign 要英文大寫 12 字內');
      if (v.npc) { if (!Array.isArray(v.npc) || v.npc.length > 3) E(vw, 'npc 最多 3 位'); else for (const q of v.npc) { if (!q.n || !Array.isArray(q.lines) || !q.lines.length || !num(q.x, 0, w - 20)) E(vw, 'npc 欄位 ' + (q.n || '')); if (q.hours && (!Array.isArray(q.hours) || q.hours.length !== 2)) E(vw, 'npc hours'); if (/約會|戀愛|親吻|曖昧/.test(q.lines.join(''))) E(vw, 'npc 不寫戀愛'); } }
      if (!Array.isArray(v.objs) || v.objs.length < 4 || v.objs.length > 10) E(vw, '物件要 5～9 個（現在 ' + (v.objs || []).length + '）');
      const oids = new Set(), spans = [];
      for (const o of v.objs || []) {
        nO++; const ow = vw + '/' + o.id;
        if (!ID.test(o.id || '')) E(ow, 'id 格式'); if (oids.has(o.id)) E(ow, 'id 重複'); oids.add(o.id);
        for (const f of ['n', 'code', 'desc']) if (typeof o[f] !== 'string' || !o[f]) E(ow, '缺 ' + f);
        const fk = FLOOR_KINDS[o.k], wk = WALL_KINDS[o.k];
        if (!fk && !wk) { E(ow, '素材種類不存在 ' + o.k); continue; }
        const d = fk || wk, ww = o.w == null ? d[0] : o.w, hh = o.h == null ? d[1] : o.h;
        if (!num(ww, d[0] * 0.5, d[0] * 2) || !num(hh, d[1] * 0.5, d[1] * 2)) E(ow, '大小超出預設 0.5～2 倍');
        if (!num(o.x, 0, w - ww)) E(ow, 'x 超出場所（0～' + (w - ww) + '）');
        if (wk) { const y = o.y == null ? wk[2] : o.y; if (!num(y, 0, 214 - hh)) E(ow, '牆面物件 y 超出牆'); }
        else if (o.y != null) W(ow, '地上物件不用 y');
        if (o.c != null && !HEX.test(o.c)) E(ow, 'c 色碼'); if (o.c2 != null && !HEX.test(o.c2)) E(ow, 'c2 色碼');
        if (o.txt != null && (typeof o.txt !== 'string' || o.txt.length > 10)) E(ow, 'txt 10 字內');
        if (o.states != null && (!Array.isArray(o.states) || o.states.length < 2 || o.states.length > 5)) E(ow, 'states 2～5 個');
        if (!wk) spans.push([o.x, o.x + ww, o.id]);
        if (!Array.isArray(o.acts) || o.acts.length < 1 || o.acts.length > 5) { E(ow, '動作要 2～4 個'); continue; }
        if (o.acts.length < 2) W(ow, '只有 1 個動作');
        let hasClean = false;
        const tset = new Set();
        for (const a of o.acts) {
          nA++; const aw = ow + '「' + a.t + '」';
          if (typeof a.t !== 'string' || !a.t) E(ow, '動作缺 t'); if (tset.has(a.t)) E(aw, '動作名稱重複'); tset.add(a.t);
          if (a.m != null && !num(a.m, 0, 240)) E(aw, 'm 0～240');
          if (a.cost != null && !num(a.cost, 0, 20000)) E(aw, 'cost'); if (a.earn != null && !num(a.earn, 0, 3000)) E(aw, 'earn 0～3000');
          if (a.earn && !a.daily) E(aw, '賺錢的動作要 daily');
          if (a.give && !a.daily && !a.cost && !(a.take && Object.keys(a.take).length)) W(aw, '免費拿東西最好加 daily');
          if (a.fx) for (const [s, x] of Object.entries(a.fx)) if (!STATS.includes(s) || !(num(x, -40, 40) || x === 100)) E(aw, 'fx ' + s);
          for (const bag of ['take', 'give']) if (a[bag]) for (const [k, n] of Object.entries(a[bag])) { if (!itemsAll.has(k)) E(aw, bag + ' 物品沒登記 ' + k); if (!num(n, 1, 20)) E(aw, bag + ' 數量'); }
          if (a.skill) for (const [s, x] of Object.entries(a.skill)) { if (!SKILLS.includes(s)) E(aw, '技能代號 ' + s); if (!num(x, 1, 5)) E(aw, '技能經驗 1～5'); }
          if (a.flag) for (const [f, x] of Object.entries(a.flag)) { if (!ID.test(f)) E(aw, 'flag 名稱'); if (typeof x !== 'number') E(aw, 'flag 值要數字'); }
          if (a.set != null && a.set !== 'toggle' && !(o.states && num(a.set, 0, o.states.length - 1))) E(aw, 'set 沒有對應的 states');
          if (a.set === 'toggle' && !(o.states && o.states.length === 2)) E(aw, 'toggle 要剛好 2 個 states');
          if (a.clean) hasClean = true;
          if (a.daily != null && !num(a.daily, 1, 10)) E(aw, 'daily 1～10');
          if (a.go != null && !GOS.includes(a.go)) E(aw, 'go ' + a.go);
          if (a.msg != null && !(typeof a.msg === 'string' || (Array.isArray(a.msg) && a.msg.length && a.msg.every(x => typeof x === 'string')))) E(aw, 'msg');
          const n = a.need || {};
          if (n.st) for (const [s, x] of Object.entries(n.st)) if (!STATS.includes(s) || !num(x, 1, 100)) E(aw, 'need.st');
          if (n.item) for (const [k, x] of Object.entries(n.item)) if (!itemsAll.has(k) || !num(x, 1, 20)) E(aw, 'need.item ' + k);
          if (n.skill) for (const [s, x] of Object.entries(n.skill)) if (!SKILLS.includes(s) || !num(x, 1, 50)) E(aw, 'need.skill');
          if (n.hour && (!Array.isArray(n.hour) || !num(n.hour[0], 0, 24) || !num(n.hour[1], 0, 30))) E(aw, 'need.hour');
          if (n.state != null && !(o.states && num(n.state, 0, o.states.length - 1))) E(aw, 'need.state 沒有對應的 states');
          for (const f of ['flag', 'noflag']) if (n[f] != null && !ID.test(n[f])) E(aw, 'need.' + f);
          if (a.game) { nG++; gameLint(a.game, aw, E); }
          const does = (a.m > 0) || a.cost || a.earn || a.fx || a.give || a.take || a.skill || a.flag || a.set != null || a.clean || a.game || a.go;
          if (!does) E(aw, '這個動作什麼都沒改（至少要花時間、改數值、改狀態、給拿物品、或開小遊戲）');
        }
        if (o.dirt && !hasClean) E(ow, 'dirt 物件要有 clean 動作');
      }
      spans.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < spans.length; i++) { const ov = spans[i - 1][1] - spans[i][0], mn = Math.min(spans[i - 1][1] - spans[i - 1][0], spans[i][1] - spans[i][0]); if (ov > mn * 0.6) W(vw, '地上物件重疊太多：' + spans[i - 1][2] + ' / ' + spans[i][2]); }
    }
  }
  return { errs, warns, count: { venues: nV, objs: nO, acts: nA, games: nG } };
}

function gameLint(g, aw, E) {
  const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b, arr = (v, a, b) => Array.isArray(v) && v.length >= a && v.length <= b;
  switch (g.id) {
    case 'rhythm': if (!num(g.bpm, 80, 150) || !num(g.len, 15, 40) || ![3, 4].includes(g.lanes)) E(aw, 'rhythm 設定'); break;
    case 'timing': if (!num(g.rounds, 3, 5) || !num(g.zone, 0.08, 0.25) || !num(g.speed, 0.6, 1.6) || !g.label) E(aw, 'timing 設定'); break;
    case 'claw': if (!arr(g.prizes, 3, 6) || !num(g.tries, 2, 4)) E(aw, 'claw 設定'); break;
    case 'cashier': if (!arr(g.goods, 4, 8) || !g.goods.every(x => Array.isArray(x) && typeof x[0] === 'string' && num(x[1], 1, 5000)) || !num(g.customers, 2, 4)) E(aw, 'cashier 設定'); break;
    case 'quiz': if (!arr(g.qs, 5, 40) || !g.qs.every(q => Array.isArray(q) && typeof q[0] === 'string' && arr(q[1], 2, 4) && num(q[2], 0, q[1].length - 1)) || !num(g.pick, 3, 5)) E(aw, 'quiz 設定'); break;
    case 'simon': if (!arr(g.pads, 4, 4) || !num(g.rounds, 3, 7)) E(aw, 'simon 設定'); break;
    case 'memory': if (!num(g.pairs, 4, 8)) E(aw, 'memory 設定'); break;
    case 'sort': if (!arr(g.bins, 2, 4) || !arr(g.items, 8, 40) || !g.items.every(x => Array.isArray(x) && typeof x[0] === 'string' && num(x[1], 0, g.bins.length - 1)) || !num(g.n, 6, 12)) E(aw, 'sort 設定'); break;
    case 'craft': if (!arr(g.steps, 2, 5) || !g.steps.every(s => Array.isArray(s) && typeof s[0] === 'string' && arr(s[1], 2, 6)) || typeof g.order !== 'boolean' || !g.name) E(aw, 'craft 設定'); break;
    case 'puzzle': if (!g.title) E(aw, 'puzzle 設定'); break;
    default: E(aw, '小遊戲不存在 ' + g.id);
  }
  if (g.pass != null && !num(g.pass, 20, 95)) E(aw, 'game.pass');
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const files = process.argv.slice(2);
  if (!files.length) { console.log('用法：node tools/neon-test/entry-packlint.mjs os/neon/e/p-*.js'); process.exit(2); }
  let packs; try { packs = loadPacks(files); } catch (e) { console.log('✗ 載入失敗：' + e.message); process.exit(1); }
  const r = lint(packs);
  for (const w of r.warns) console.log('  △ ' + w);
  for (const e of r.errs) console.log('  ✗ ' + e);
  console.log(`場所 ${r.count.venues}、物件 ${r.count.objs}、動作 ${r.count.acts}、小遊戲 ${r.count.games}；錯誤 ${r.errs.length}、提醒 ${r.warns.length}`);
  process.exit(r.errs.length ? 1 : 0);
}
