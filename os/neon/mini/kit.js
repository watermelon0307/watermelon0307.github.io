// 新霓市・小遊戲共用工具（NeonMini.kit）與載入器（NeonMini.load）
// 每個小遊戲檔（os/neon/mini/<名>.js）只要寫「模式的說明＋玩法控制器」，其餘（選模式、說明卡、開始前檢查、暫停、離開、
// 結算卡、唯一一次結算、最佳紀錄）都由這裡的外殼處理。完整說明與範例見 docs/neon-city/minigames.md「新的小遊戲工具 kit.js」。
//
//   NeonMini.load(name) → Promise           已經有就立刻回傳；沒有就載 os/neon/mini/<name>.js；檔案不存在就 reject
//   NeonMini.has(name, mode)                已載入的小遊戲有沒有這個模式
//   kit.define(name, def)                   登記 NeonMini[name] = { v, modes, open, R }
//   kit.run(name, def, o) → { close, state, ctl }
//
// 規則：改數值只在最後結算做一次（NeonWorld.apply，沒有就 H.apply），失敗就整筆不生效；中途離開什麼都不扣。
// 自己的紀錄（最佳分數、次數、解鎖、自訂成品）存在 store／ext 的 'mini2'（舊的烤吐司、飲品仍然用 'mini'）。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;
  var NM = W.NeonMini = W.NeonMini || {};
  if (NM.kit) return;
  var K = NM.kit = { v: 1 };
  var HAS_DOC = typeof document !== 'undefined';
  var BASE = 'neon/mini/';
  if (HAS_DOC) { try { var cs0 = document.currentScript || document.querySelector('script[src*="mini/kit.js"]'); if (cs0 && cs0.src) BASE = cs0.src.replace(/[^\/]*$/, ''); } catch (e0) {} }
  var TAG = '[新霓市小遊戲]';
  function warn() { try { if (W.console && console.warn) console.warn.apply(console, [TAG].concat([].slice.call(arguments))); } catch (e) {} }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function cp(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function arr(x) { return x == null ? [] : Array.isArray(x) ? x : [x]; }

  // ===================== 基本工具 =====================
  K.clamp = function (v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; };
  K.hashN = function (s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
  K.hash = function (s) { return ('0000000' + K.hashN(s).toString(36)).slice(-7); };
  function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // 有種子的亂數：同一個種子每次都一樣。回傳函式 r() → 0–1，另外有 r.int(a, b)、r.pick(arr)、r.shuffle(arr)（回傳新陣列）、r.sample(arr, n)、r.chance(p)
  K.seq = function (seed) {
    var f = null, Wd = W.NeonWorld;
    if (Wd && typeof Wd.rng === 'function') { try { f = Wd.rng(String(seed)); } catch (e) { f = null; } }
    if (typeof f !== 'function') f = mulberry(K.hashN(String(seed)));
    var r = function () { var v = f(); return v >= 0 && v < 1 ? v : 0; };
    r.int = function (a, b) { return a + Math.floor(r() * (b - a + 1)); };
    r.pick = function (list) { return list[Math.floor(r() * list.length)]; };
    r.shuffle = function (list) { var o = list.slice(); for (var i = o.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = o[i]; o[i] = o[j]; o[j] = t; } return o; };
    r.sample = function (list, n) { return r.shuffle(list).slice(0, n); };
    r.chance = function (p) { return r() < p; };
    return r;
  };
  K.reduced = function () { try { return !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  function host() { return K.H || (W.NeonWorld && W.NeonWorld.H) || W.NeonHost || null; }
  function now() { return W.performance && performance.now ? performance.now() : Date.now(); }

  // ===================== 純規則（Node 測試也能跑） =====================
  var R = K.R = {};
  R.SKILLS = { cook: '料理', paint: '繪畫', music: '音樂', dance: '舞蹈', act: '演技', code: '程式', biz: '商業', photo: '攝影', lang: '語言', garden: '園藝', design: '設計', craft: '手作' };
  R.ATTRS = { cha: '魅力', int: '智力', phy: '體能', eq: '情商', cre: '創意', fin: '理財', hp: '健康' };
  R.DISTS = { core: '霓虹中心', alley: '舊巷', academy: '瀾核', port: '星港', green: '灰線', sea: '海堤' };
  R.lv = function (xp) { xp = Math.max(0, Number(xp) || 0); return Math.max(1, Math.min(100, 1 + Math.floor(Math.sqrt(xp / 12)))); };
  R.skillKeys = function (skill) { if (!skill) return {}; var o = {}; if (typeof skill === 'string') o[skill] = 1; else if (Array.isArray(skill)) skill.forEach(function (k) { o[k] = 1; }); else if (isObj(skill)) Object.keys(skill).forEach(function (k) { o[k] = Number(skill[k]) || 0; }); Object.keys(o).forEach(function (k) { if (!R.SKILLS[k] || !(o[k] > 0)) delete o[k]; }); return o; };
  R.skillLv = function (snap, skill) { var ks = Object.keys(R.skillKeys(skill)); if (!ks.length) return 1; return R.lv(((snap && snap.skill) || {})[ks[0]] || 0); };
  // 評語：S ≥ 90、A ≥ 75、B ≥ 55、C ≥ 35、其餘 D
  R.grade = function (score) { score = Number(score) || 0; return score >= 90 ? { k: 'S', n: '太厲害了' } : score >= 75 ? { k: 'A', n: '做得很好' } : score >= 55 ? { k: 'B', n: '還不錯' } : score >= 35 ? { k: 'C', n: '再練練就會更順' } : { k: 'D', n: '辛苦了，下次慢慢來' }; };
  // 快速完成的分數：40 ＋ 4 × 技能等級（最高 75）；精力低於 30 扣 10、低於 15 再扣 10；最低 20
  R.quickScore = function (lv, en) { var s = Math.min(75, 40 + 4 * Math.max(1, Math.round(Number(lv) || 1))); en = Number(en); if (isFinite(en)) { if (en < 30) s -= 10; if (en < 15) s -= 10; } return Math.max(20, Math.round(s)); };
  // 技能經驗：滿分拿 xp（沒寫就照分鐘數：分鐘 × 0.4，4–40）；照分數打折（0 分 40% → 100 分 100%）；快速完成減半；難度每高一級多 15%；不到 5 分沒有
  R.xpBase = function (mode) { if (mode && mode.xp != null) return K.clamp(Math.round(mode.xp), 0, 60); return K.clamp(Math.round(((mode && mode.min) || 0) * 0.4), 4, 40); };
  R.xpFor = function (mode, score, quick, level) {
    var ks = R.skillKeys(mode && mode.skill), out = {}, base = R.xpBase(mode);
    if (!(score >= 5) || !base) return out;
    var mul = (0.4 + 0.6 * K.clamp(score, 0, 100) / 100) * (quick ? 0.5 : 1) * (1 + 0.15 * Math.max(0, (Number(level) || 1) - 1));
    Object.keys(ks).forEach(function (k) { var v = K.clamp(Math.round(base * mul * ks[k]), 1, 60); out[k] = v; });
    return out;
  };
  // 分數門檻：[[80, fx], [50, fx], [0, fx]] → 拿「分數達到的最高那一檔」
  R.tierFx = function (tiers, score) {
    if (!Array.isArray(tiers)) return null; var best = null, bt = -1;
    tiers.forEach(function (t) { if (!Array.isArray(t) || !isObj(t[1])) return; var th = Number(t[0]) || 0; if (score >= th && th > bt) { bt = th; best = t[1]; } });
    return best ? cp(best) : null;
  };
  var NUMK = ['coin', 'en', 'food', 'mood', 'fans', 'clues', 'ap', 'min'], MAPK = ['attr', 'ta', 'rep', 'skill', 'inv'];
  // 把好幾份 fx 合成一份（數字相加、flags 後面的蓋前面、items 接在一起）；不改到傳進來的物件
  R.mergeFx = function () {
    var out = {};
    [].slice.call(arguments).forEach(function (fx) {
      if (!isObj(fx)) return;
      NUMK.forEach(function (k) { if (typeof fx[k] === 'number' && isFinite(fx[k]) && fx[k] !== 0) out[k] = (out[k] || 0) + fx[k]; });
      MAPK.forEach(function (k) { if (!isObj(fx[k])) return; out[k] = out[k] || {}; Object.keys(fx[k]).forEach(function (id) { var v = Number(fx[k][id]) || 0; if (v) out[k][id] = (out[k][id] || 0) + v; }); });
      if (isObj(fx.flags)) { out.flags = out.flags || {}; Object.keys(fx.flags).forEach(function (id) { out.flags[id] = fx.flags[id]; }); }
      if (Array.isArray(fx.items)) { out.items = out.items || []; fx.items.forEach(function (it) { if (it && it.id && !out.items.some(function (x) { return x.id === it.id; })) out.items.push(cp(it)); }); }
      if (Array.isArray(fx.itemsDel)) { out.itemsDel = (out.itemsDel || []).concat(fx.itemsDel.map(String)); }
    });
    NUMK.forEach(function (k) { if (!out[k]) delete out[k]; });
    MAPK.forEach(function (k) { if (!out[k]) return; Object.keys(out[k]).forEach(function (id) { if (!out[k][id]) delete out[k][id]; }); if (!Object.keys(out[k]).length) delete out[k]; });
    return out;
  };
  // 「拿到的」夾在本體的單次上限內（技能 60、精力飽食心情 ±40、時間 240…）；扣的不動（扣太多就讓本體拒絕並說原因）
  R.clampFx = function (fx) {
    var o = cp(fx) || {};
    if (o.coin != null) { o.coin = Math.round(o.coin); if (o.coin > 20000) o.coin = 20000; }
    ['en', 'food', 'mood'].forEach(function (k) { if (o[k] != null) o[k] = K.clamp(o[k], -40, 40); });
    if (o.fans != null) o.fans = K.clamp(Math.round(o.fans), -5000, 50000);
    if (o.clues != null) o.clues = K.clamp(Math.round(o.clues), 0, 3);
    if (o.min != null) o.min = K.clamp(Math.round(o.min), 0, 240);
    if (o.ap != null) o.ap = K.clamp(Math.round(o.ap), 0, 3);
    if (o.skill) Object.keys(o.skill).forEach(function (k) { o.skill[k] = K.clamp(Math.round(o.skill[k]), 0, 60); if (!o.skill[k]) delete o.skill[k]; });
    if (o.attr) Object.keys(o.attr).forEach(function (k) { o.attr[k] = K.clamp(Math.round(o.attr[k]), -3, 3); });
    if (o.rep) Object.keys(o.rep).forEach(function (k) { o.rep[k] = K.clamp(Math.round(o.rep[k]), -10, 10); });
    if (o.ta) Object.keys(o.ta).forEach(function (k) { o.ta[k] = K.clamp(Math.round(o.ta[k]), -10, 10); });
    if (o.inv) Object.keys(o.inv).forEach(function (k) { o.inv[k] = Math.round(o.inv[k]); if (o.inv[k] > 30) o.inv[k] = 30; if (!o.inv[k]) delete o.inv[k]; });
    if (o.items && o.items.length > 5) o.items = o.items.slice(0, 5);
    ['skill', 'attr', 'rep', 'ta', 'inv'].forEach(function (k) { if (o[k] && !Object.keys(o[k]).length) delete o[k]; });
    NUMK.forEach(function (k) { if (!o[k]) delete o[k]; });
    return o;
  };
  // 本體單次上限的本機檢查（跟 hostCheck 同一套；給測試和 kit.lint 用，正式結算仍然由本體把關）
  var FK = /^[a-z][a-z0-9_.:-]{0,47}$/i, IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i;
  R.fxErr = function (fx) {
    var int = function (v) { return typeof v === 'number' && isFinite(v) && Math.round(v) === v; }, k, ks, i;
    var OKK = ['coin', 'en', 'food', 'mood', 'fans', 'clues', 'ap', 'min', 'attr', 'ta', 'rep', 'flags', 'items', 'itemsDel', 'inv', 'skill'];
    if (!isObj(fx)) return '不是物件';
    ks = Object.keys(fx); for (i = 0; i < ks.length; i++) if (OKK.indexOf(ks[i]) < 0) return '不認得的變化：' + ks[i];
    if (fx.coin != null && (!int(fx.coin) || Math.abs(fx.coin) > 20000)) return '霓幣變化超出範圍';
    for (i = 0; i < 3; i++) { k = ['en', 'food', 'mood'][i]; if (fx[k] != null && (typeof fx[k] !== 'number' || !isFinite(fx[k]) || Math.abs(fx[k]) > 40)) return '數值變化超出範圍：' + k; }
    if (fx.fans != null && (!int(fx.fans) || fx.fans < -5000 || fx.fans > 50000)) return '粉絲變化超出範圍';
    if (fx.clues != null && (!int(fx.clues) || fx.clues < 0 || fx.clues > 3)) return '線索變化超出範圍';
    if (fx.ap != null && (!int(fx.ap) || fx.ap < 0 || fx.ap > 3)) return '行動力消耗超出範圍';
    if (fx.min != null && (!int(fx.min) || fx.min < 0 || fx.min > 240)) return '時間超出範圍';
    if (fx.attr != null) { if (!isObj(fx.attr)) return '能力格式不對'; for (k in fx.attr) if (!R.ATTRS[k] || !int(fx.attr[k]) || Math.abs(fx.attr[k]) > 3) return '能力變化超出範圍'; }
    if (fx.rep != null) { if (!isObj(fx.rep)) return '聲望格式不對'; for (k in fx.rep) if (!R.DISTS[k] || !int(fx.rep[k]) || Math.abs(fx.rep[k]) > 10) return '聲望變化超出範圍'; }
    if (fx.ta != null) { if (!isObj(fx.ta)) return '關係格式不對'; for (k in fx.ta) if (!int(fx.ta[k]) || Math.abs(fx.ta[k]) > 10) return '關係變化超出範圍'; }
    if (fx.flags != null) { if (!isObj(fx.flags)) return '旗標格式不對'; for (k in fx.flags) { var v = fx.flags[k]; if (!FK.test(k)) return '旗標名稱不對：' + k; if (!(v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)) || (typeof v === 'string' && v.length <= 40))) return '旗標的值不對：' + k; } }
    if (fx.items != null) { if (!Array.isArray(fx.items) || fx.items.length > 5) return '物品格式不對'; for (i = 0; i < fx.items.length; i++) { var it = fx.items[i]; if (!it || !IK.test(String(it.id || '')) || !it.n || String(it.n).length > 24) return '物品資料不對'; } }
    if (fx.itemsDel != null && (!Array.isArray(fx.itemsDel) || fx.itemsDel.some(function (x) { return !IK.test(String(x)); }))) return '物品格式不對';
    if (fx.skill != null) { if (!isObj(fx.skill)) return '技能格式不對'; for (k in fx.skill) { if (!R.SKILLS[k]) return '不認得的技能：' + k; if (!int(fx.skill[k]) || fx.skill[k] < 0 || fx.skill[k] > 60) return '技能經驗超出範圍'; } }
    if (fx.inv != null) { if (!isObj(fx.inv)) return '背包格式不對'; ks = Object.keys(fx.inv); if (ks.length > 12) return '一次改太多樣東西'; for (i = 0; i < ks.length; i++) { if (!IK.test(ks[i])) return '物品代號不對：' + ks[i]; if (!int(fx.inv[ks[i]]) || Math.abs(fx.inv[ks[i]]) > 30) return '物品數量超出範圍'; } }
    return '';
  };
  // 模式的花費：{ min, ap, coin: −, inv: { 代號: −n } }；over＝呼叫端蓋掉的 { min, ap, cost }
  R.costFx = function (mode, over, ctx) {
    mode = mode || {}; over = over || {};
    var fx = {}, min = over.min != null ? over.min : mode.min, ap = over.ap != null ? over.ap : mode.ap, cost = over.cost != null ? over.cost : mode.cost;
    if (typeof cost === 'function') { try { cost = cost(ctx || {}); } catch (e) { cost = null; } }
    min = K.clamp(Math.round(Number(min) || 0), 0, 240); ap = K.clamp(Math.round(Number(ap) || 0), 0, 3);
    if (min) fx.min = min; if (ap) fx.ap = ap;
    if (isObj(cost)) {
      var c = Math.max(0, Math.round(Number(cost.coin) || 0)); if (c) fx.coin = -c;
      if (isObj(cost.inv)) Object.keys(cost.inv).forEach(function (id) { var n = Math.max(0, Math.round(Number(cost.inv[id]) || 0)); if (n) { fx.inv = fx.inv || {}; fx.inv[id] = -n; } });
    }
    return fx;
  };
  // 成品：result.item（或陣列）→ 背包 inv（預設）或收藏 items（unique: true）
  R.itemFx = function (item, from) {
    var fx = {};
    arr(item).slice(0, 4).forEach(function (it) {
      if (!it || !it.id) return;
      if (it.unique) { fx.items = fx.items || []; fx.items.push({ id: String(it.id), n: String(it.name || (it.def && it.def.n) || it.id).slice(0, 24), cat: String(it.cat || (it.def && it.def.cat) || '收藏').slice(0, 8), from: String(it.from || from || '').slice(0, 24), note: String(it.note || '').slice(0, 140), rare: String(it.rare || '').slice(0, 8) }); }
      else { var n = K.clamp(Math.round(Number(it.n) || 1), 1, 30); fx.inv = fx.inv || {}; fx.inv[it.id] = (fx.inv[it.id] || 0) + n; }
    });
    return fx;
  };
  // 一次結算要套用的 fx：花費 ＋ 成品 ＋ 技能經驗 ＋ 呼叫端的 reward(score) ＋ 門檻獎勵（模式的、呼叫端的）
  // a：{ mode, over, ctx, score, quick, level, result, reward, tiers, from }
  R.buildFx = function (a) {
    a = a || {}; var mode = a.mode || {}, res = a.result || {}, score = K.clamp(Math.round(Number(a.score) || 0), 0, 100);
    var cost = R.costFx(mode, a.over, a.ctx), prod = R.itemFx(res.item, a.from), xp = R.xpFor(mode, score, !!a.quick, a.level), rw = null, t1, t2;
    if (typeof a.reward === 'function') { try { rw = a.reward(score, { quick: !!a.quick, level: a.level || 0, mode: a.modeKey || '' }); } catch (e) { rw = null; warn('reward(score) 出錯', e); } }
    t1 = R.tierFx(mode.tiers, score); t2 = R.tierFx(a.tiers, score);
    var gain = R.mergeFx(prod, Object.keys(xp).length ? { skill: xp } : null, isObj(rw) ? rw : null, t1, t2, isObj(res.fx) ? res.fx : null);
    return { fx: R.clampFx(R.mergeFx(cost, gain)), cost: cost, gain: R.clampFx(gain) };
  };
  function sign(n) { return (n > 0 ? '+' : '−') + Math.abs(n); }
  // 把 fx 變成結算卡上的一行一行：[{ k, id, v, label, text, tone }]（tone：up 拿到／down 花掉）
  R.fxLines = function (fx, nameOf) {
    var out = []; fx = fx || {}; nameOf = nameOf || function () { return ''; };
    if (fx.min) out.push({ k: 'min', id: '', v: fx.min, label: '花的時間', text: fx.min + ' 分鐘', tone: 'down' });
    if (fx.ap) out.push({ k: 'ap', id: '', v: fx.ap, label: '行動力', text: '−' + fx.ap, tone: 'down' });
    if (fx.coin) out.push({ k: 'coin', id: '', v: fx.coin, label: '霓幣', text: sign(fx.coin) + ' NC', tone: fx.coin > 0 ? 'up' : 'down' });
    if (fx.inv) Object.keys(fx.inv).forEach(function (id) { var n = fx.inv[id]; if (n) out.push({ k: 'inv', id: id, v: n, label: nameOf(id) || id, text: (n > 0 ? '+' : '−') + Math.abs(n), tone: n > 0 ? 'up' : 'down' }); });
    (fx.items || []).forEach(function (it) { out.push({ k: 'items', id: it.id, v: 1, label: String(it.n || it.id), text: '收藏 +1', tone: 'up' }); });
    if (fx.skill) Object.keys(fx.skill).forEach(function (id) { out.push({ k: 'skill', id: id, v: fx.skill[id], label: (R.SKILLS[id] || id) + '經驗', text: '+' + fx.skill[id], tone: 'up' }); });
    [['en', '精力'], ['food', '飽食'], ['mood', '心情']].forEach(function (p) { if (fx[p[0]]) out.push({ k: p[0], id: '', v: fx[p[0]], label: p[1], text: sign(Math.round(fx[p[0]])), tone: fx[p[0]] > 0 ? 'up' : 'down' }); });
    if (fx.fans) out.push({ k: 'fans', id: '', v: fx.fans, label: '粉絲', text: sign(fx.fans), tone: fx.fans > 0 ? 'up' : 'down' });
    if (fx.clues) out.push({ k: 'clues', id: '', v: fx.clues, label: '線索', text: '+' + fx.clues, tone: 'up' });
    if (fx.rep) Object.keys(fx.rep).forEach(function (id) { out.push({ k: 'rep', id: id, v: fx.rep[id], label: (R.DISTS[id] || id) + '聲望', text: sign(fx.rep[id]), tone: fx.rep[id] > 0 ? 'up' : 'down' }); });
    if (fx.attr) Object.keys(fx.attr).forEach(function (id) { out.push({ k: 'attr', id: id, v: fx.attr[id], label: R.ATTRS[id] || id, text: sign(fx.attr[id]), tone: fx.attr[id] > 0 ? 'up' : 'down' }); });
    return out;
  };
  // 花費的短說明（選模式的清單、說明卡用）：['⏱ 30 分鐘', '行動力 1', '50 NC', '白吐司 ×1']
  R.costText = function (cost, nameOf) {
    var out = []; cost = cost || {}; nameOf = nameOf || function () { return ''; };
    if (cost.min) out.push('⏱ ' + cost.min + ' 分鐘'); if (cost.ap) out.push('行動力 ' + cost.ap); if (cost.coin) out.push(Math.abs(cost.coin) + ' NC');
    if (cost.inv) Object.keys(cost.inv).forEach(function (id) { out.push((nameOf(id) || id) + ' ×' + Math.abs(cost.inv[id])); });
    return out;
  };
  // —— 分數小工具 ——
  R.accuracy = function (hit, total) { total = Number(total) || 0; if (total <= 0) return 0; return K.clamp((Number(hit) || 0) / total, 0, 1); };
  // 時機：delta 是離目標多遠（毫秒或任何單位），windows＝[[誤差上限, 得分 0–1], …]（由小到大）；都沒中就是 0
  R.timing = function (delta, windows) { delta = Math.abs(Number(delta) || 0); var w = windows || [[40, 1], [90, 0.7], [160, 0.4]]; for (var i = 0; i < w.length; i++) if (delta <= w[i][0]) return w[i][1]; return 0; };
  // 速度：用時 ≤ par 是 1，≥ slow 是 0，中間線性
  R.speed = function (used, par, slow) { used = Number(used) || 0; par = Number(par) || 0; slow = Number(slow) || par * 2 || 1; if (used <= par) return 1; if (used >= slow) return 0; return K.clamp(1 - (used - par) / (slow - par), 0, 1); };
  // 總分：正確率為主（w，預設 0.8），速度加成其餘的 → 0–100 的整數
  R.blend = function (acc, speed, w) { w = w == null ? 0.8 : K.clamp(w, 0, 1); return Math.round(100 * K.clamp(acc, 0, 1) * (w + (1 - w) * K.clamp(speed == null ? 1 : speed, 0, 1))); };
  // 自動測試用：品質 q（0–1）時 n 題裡「做對」幾題（四捨五入：0.9 × 3 題 → 3 題、0.3 × 3 題 → 1 題）
  R.nGood = function (q, n) { n = Math.max(0, Math.round(Number(n) || 0)); return K.clamp(Math.round(K.clamp(q, 0, 1) * n), 0, n); };
  function normKey(v) { v = String(v == null ? '' : v).trim().toLowerCase(); var i = v.lastIndexOf('.'); return i >= 0 ? v.slice(i + 1) : v; }
  // 對單：order＝{ want: '給玩家看的一句話', spec: { 鍵: 值 或 陣列 } }；made＝玩家做的 { 鍵: 值 }
  // 只比 spec 裡有寫的鍵（null／undefined 不比）。字串不分大小寫、可帶「前綴.」；陣列要整組一樣（opt.loose 裡的鍵＝有包含就好）；數字可以給 opt.tol[鍵] 容許誤差。
  // 回傳 { match, ratio, rows: [[名稱, 客人要, 你做的, 對不對]] }；沒有 spec 或沒有可以比的鍵 → null
  R.orderMatch = function (order, made, opt) {
    var spec = order && order.spec; if (!isObj(spec)) return null;
    opt = opt || {}; made = isObj(made) ? made : {};
    var labels = opt.labels || {}, loose = opt.loose || [], tol = opt.tol || {}, rows = [];
    var txt = function (k, v) { if (typeof opt.text === 'function') { var t = opt.text(k, v); if (t != null && t !== '') return String(t); } if (Array.isArray(v)) return v.length ? v.join('、') : '不加'; if (v === '' || v == null) return '不要'; return String(v); };
    Object.keys(spec).forEach(function (k) {
      var want = spec[k], got = made[k], ok;
      if (want === undefined || want === null) return;
      if (Array.isArray(want)) {
        var g = arr(got).map(normKey), w = want.map(normKey);
        ok = w.every(function (x) { return g.indexOf(x) >= 0; }) && (loose.indexOf(k) >= 0 || g.every(function (x) { return w.indexOf(x) >= 0; }));
      } else if (typeof want === 'number') { ok = got !== '' && got != null && Math.abs(Number(got) - want) <= (Number(tol[k]) || 0); }
      else if (typeof want === 'boolean') ok = !!got === want;
      else ok = normKey(got) === normKey(want);
      rows.push([labels[k] || k, txt(k, want), txt(k, got), !!ok]);
    });
    if (!rows.length) return null;
    var hit = rows.filter(function (r) { return r[3]; }).length;
    return { match: hit === rows.length, ratio: hit / rows.length, rows: rows };
  };
  // 有單時的總分：手藝 ×(1−w) ＋ 符合比例 × 100 × w（w 預設 0.5）；m 是 null 就只看手藝
  R.orderScore = function (craft, m, w) { craft = K.clamp(Math.round(Number(craft) || 0), 0, 100); if (!m) return craft; w = w == null ? 0.5 : K.clamp(w, 0, 1); return Math.round(craft * (1 - w) + m.ratio * 100 * w); };
  K.score = { accuracy: R.accuracy, timing: R.timing, speed: R.speed, blend: R.blend, grade: R.grade, orderMatch: R.orderMatch, order: R.orderScore, quick: R.quickScore };
  K.orderMatch = R.orderMatch;

  // ===================== 存檔（'mini2'） =====================
  // { v: 1, g: { '遊戲.模式': { b 最佳, n 次數, q 快速完成次數, d 最後一次第幾天 } }, u: { '遊戲.鍵': 1 }, m: { 遊戲: 自己的小資料 }, p: [自訂成品] }
  var SID = 'mini2', PCAP = 50, MCAP = 1200, SAVECAP = 38000;
  function blank() { return { v: 1, g: {}, u: {}, m: {}, p: [] }; }
  R.blank = blank;
  R.cleanUse = function (u) { var o = {}; if (!isObj(u)) return o; ['food', 'mood', 'en'].forEach(function (k) { var v = Math.round(Number(u[k]) || 0); if (v) o[k] = K.clamp(v, -40, 40); }); var m = Math.round(Number(u.min) || 0); if (m > 0) o.min = Math.min(60, m); return o; };
  // 把讀到的資料修成合法的樣子（舊存檔、壞掉的資料都不會讓遊戲壞掉）
  R.norm = function (x) {
    var d = blank(); if (!isObj(x)) return d;
    if (isObj(x.g)) Object.keys(x.g).slice(0, 400).forEach(function (k) { var e = x.g[k]; if (!/^[a-z][a-z0-9]{0,15}\.[a-z][a-z0-9_]{0,23}$/.test(k) || !isObj(e)) return; d.g[k] = { b: K.clamp(Math.round(e.b), 0, 100), n: K.clamp(Math.round(e.n), 0, 99999), q: K.clamp(Math.round(e.q), 0, 99999), d: K.clamp(Math.round(e.d), 0, 999999) }; });
    if (isObj(x.u)) Object.keys(x.u).slice(0, 400).forEach(function (k) { if (/^[a-z][a-z0-9]{0,15}\.[a-z0-9_.-]{1,31}$/.test(k) && x.u[k]) d.u[k] = 1; });
    if (isObj(x.m)) Object.keys(x.m).slice(0, 40).forEach(function (k) { if (!/^[a-z][a-z0-9]{0,15}$/.test(k) || !isObj(x.m[k])) return; try { if (JSON.stringify(x.m[k]).length <= MCAP) d.m[k] = x.m[k]; } catch (e) {} });
    if (Array.isArray(x.p)) x.p.forEach(function (p) { if (isObj(p) && typeof p.i === 'string' && /^[a-z0-9]+\.[a-z0-9_.-]{1,40}$/i.test(p.i) && typeof p.n === 'string' && p.n) d.p.push({ i: p.i, n: p.n.slice(0, 24), c: String(p.c || '其他').slice(0, 8), p: Math.max(0, Math.round(Number(p.p) || 0)), k: K.clamp(Math.round(Number(p.k) || 0), 0, 30), u: R.cleanUse(p.u), ds: String(p.ds || '').slice(0, 140), a: Math.max(0, Math.round(Number(p.a) || 0)) }); });
    d.p = d.p.slice(-PCAP);
    return d;
  };
  function wstore() { var Wd = W.NeonWorld; if (Wd && typeof Wd.store === 'function') { try { var s = Wd.store(SID, blank); if (s && typeof s.get === 'function' && typeof s.save === 'function') return s; } catch (e) {} } return null; }
  function readData() {
    var s = wstore(), x = null;
    try { if (s) x = s.get(); else { var H = host(); x = H && H.ext ? H.ext(SID) : null; } } catch (e) { x = null; }
    return R.norm(x);
  }
  function writeData(d) {
    try { while (JSON.stringify(d).length > SAVECAP && d.p.length) d.p.shift(); } catch (e) {}
    var s = wstore();
    try {
      if (s) { var o = s.get(); if (isObj(o)) { Object.keys(o).forEach(function (k) { delete o[k]; }); Object.keys(d).forEach(function (k) { o[k] = d[k]; }); s.save(); return true; } }
      var H = host(); if (H && H.setExt) { H.setExt(SID, d); return true; }
    } catch (e) { warn('存檔失敗', e); }
    return false;
  }
  K.data = function () { return readData(); };
  K.rec = function (name, mode) { var e = readData().g[name + '.' + mode]; return e ? cp(e) : { b: 0, n: 0, q: 0, d: 0 }; };
  K.best = function (name, mode) { return K.rec(name, mode).b; };
  K.plays = function (name, mode) { return K.rec(name, mode).n; };
  // 記一次成績（外殼在結算成功後自己呼叫）→ { best, isBest, plays }
  R.record = function (d, name, mode, score, quick, day) {
    var k = name + '.' + mode, e = d.g[k] || { b: 0, n: 0, q: 0, d: 0 }, was = e.b;
    e.n++; if (quick) e.q++; e.d = Math.max(0, Math.round(Number(day) || 0)); if (score > e.b) e.b = K.clamp(Math.round(score), 0, 100);
    d.g[k] = e; return { best: e.b, isBest: e.n > 0 && score > was, plays: e.n };
  };
  K.unlock = function (name, key) { var d = readData(), k = name + '.' + key; if (d.u[k]) return false; d.u[k] = 1; writeData(d); return true; };
  K.unlocked = function (name, key) { return !!readData().u[name + '.' + key]; };
  // 小遊戲自己的小資料（JSON 最多 1,200 字元）：kit.mem('garden').get() → 物件（複本）；.set(物件) → 有沒有存成功
  K.mem = function (name) {
    return {
      get: function () { var m = readData().m[name]; return isObj(m) ? cp(m) : {}; },
      set: function (obj) { if (!isObj(obj)) return false; var s; try { s = JSON.stringify(obj); } catch (e) { return false; } if (s.length > MCAP) { warn(name + ' 的資料太大（' + s.length + '／' + MCAP + '），沒存'); return false; } var d = readData(); d.m[name] = JSON.parse(s); return writeData(d); }
    };
  };
  // 自訂成品：登記到物品目錄，結算成功後記進存檔，重新整理後名字、效果才不會不見
  function regProduct(p) { var C = W.NeonCatalog; if (!C || !p || !p.i) return false; if (C.get(p.i)) return true; return C.add(p.i, { n: p.n, cat: p.c, p: p.p, keep: p.k, use: R.cleanUse(p.u), desc: p.ds }); }
  R.productOf = function (id, def, day) { def = def || {}; return { i: String(id), n: String(def.n || id).slice(0, 24), c: String(def.cat || '其他').slice(0, 8), p: Math.max(0, Math.round(Number(def.p) || 0)), k: K.clamp(Math.round(Number(def.keep) || 0), 0, 30), u: R.cleanUse(def.use), ds: String(def.desc || '').slice(0, 140), a: Math.max(0, Math.round(Number(day) || 0)) }; };
  R.remember = function (d, p, inv) {
    inv = inv || {}; d.p = d.p.filter(function (x) { return x.i !== p.i; }); d.p.push(p);
    while (d.p.length > PCAP) { var best = -1, bs = Infinity; d.p.forEach(function (x, j) { if (x.i === p.i) return; var s = ((inv[x.i] || 0) > 0 ? 1e6 : 0) + x.a * 10 + j * 1e-3; if (s < bs) { bs = s; best = j; } }); if (best < 0) break; d.p.splice(best, 1); }
    return d;
  };
  K.restore = function () { var d = readData(); d.p.forEach(regProduct); return d.p.length; };

  // ===================== 載入器 =====================
  var loading = {}, RESERVED = { kit: 1, load: 1, has: 1, open: 1 };
  function ready(name) { var g = NM[name]; return !!(g && typeof g.open === 'function'); }
  NM.load = function (name) {
    name = String(name == null ? '' : name);
    var miss = function () { return new Error('沒有這個小遊戲：' + name); };
    if (!/^[a-z][a-z0-9]{0,15}$/.test(name) || RESERVED[name]) return Promise.reject(miss());
    if (ready(name)) return Promise.resolve(NM[name]);
    if (loading[name]) return loading[name];
    var p = new Promise(function (ok, no) {
      var fin = function () { delete loading[name]; if (ready(name)) ok(NM[name]); else no(miss()); };
      var Wd = W.NeonWorld, q = null;
      if (Wd && typeof Wd.load === 'function') { try { q = Wd.load('mini/' + name + '.js'); } catch (e) { q = null; } if (q && typeof q.then === 'function') { q.then(fin, fin); return; } }
      if (!HAS_DOC) { fin(); return; }
      var sc = document.createElement('script'); sc.src = BASE + name + '.js'; sc.async = true;
      sc.onload = fin; sc.onerror = function () { try { sc.remove(); } catch (e) {} fin(); };
      document.head.appendChild(sc);
    });
    loading[name] = p; return p;
  };
  NM.has = function (name, mode) { if (RESERVED[name] || !ready(name)) return false; if (mode == null || mode === '') return true; var g = NM[name]; return !!(g.modes && g.modes[mode]); };
  // 載入後直接開：kit.open('work', { mode: 'cashier', … }) → Promise（開不了就 reject）
  K.open = function (name, o) { return NM.load(name).then(function (g) { var h = g.open(o || {}); if (!h) throw new Error('小遊戲現在打不開'); return h; }); };

  // ===================== 聲音（WebAudio 合成；第一次操作後才建立；出錯就安靜） =====================
  var AC = null, gest = false, gestHooked = false, beeps = [];
  function gestHook() { if (gestHooked || !HAS_DOC) return; gestHooked = true; var g = function () { gest = true; }; document.addEventListener('pointerdown', g, true); document.addEventListener('keydown', g, true); }
  // 聲音開關：手機（NeonPhone）有靜音設定就照它；不然看本機設定 mini.sound（預設開）
  K.sound = function (on) {
    var H = host();
    if (on !== undefined) { try { if (H && H.setOpt) H.setOpt('mini.sound', !!on); } catch (e) {} K._snd = !!on; return !!on; }
    try {
      var P = W.NeonPhone;
      if (P) {
        if (typeof P.sound === 'function') { if (P.sound() === false) return false; } else if (P.sound === false || P.muted === true || P.mute === true) return false;
        var st = typeof P.settings === 'function' ? P.settings() : P.settings; if (st && (st.sound === false || st.mute === true || st.muted === true)) return false;
      }
      if (H && H.opt) { var v = H.opt('mini.sound'); if (v === false) return false; if (v === true) return true; }
    } catch (e) {}
    return K._snd !== false;
  };
  function tone(f, t0, dur, type, vol) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AC.destination); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  // kit.beep('tap' | 'ok' | 'bad' | 'tick' | 'win')；kit.beep('note', 頻率 Hz, 秒數)；回傳有沒有真的發出聲音
  K.beep = function (kind, a, b) {
    beeps.push(String(kind)); if (beeps.length > 40) beeps.shift();
    if (!HAS_DOC || !gest || !K.sound()) return false;
    try {
      var Ctx = W.AudioContext || W.webkitAudioContext; if (!Ctx) return false;
      if (!AC) AC = new Ctx(); if (AC.state === 'suspended' && AC.resume) AC.resume();
      var t = AC.currentTime + 0.005;
      if (kind === 'tap') tone(640, t, 0.06, 'triangle', 0.09);
      else if (kind === 'tick') tone(1040, t, 0.03, 'square', 0.04);
      else if (kind === 'ok') { tone(660, t, 0.09, 'sine', 0.11); tone(990, t + 0.08, 0.14, 'sine', 0.11); }
      else if (kind === 'bad') { tone(196, t, 0.16, 'sawtooth', 0.07); tone(156, t + 0.1, 0.2, 'sawtooth', 0.07); }
      else if (kind === 'win') { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, t + i * 0.09, 0.22, 'triangle', 0.1); }); }
      else if (kind === 'note') tone(K.clamp(Number(a) || 440, 40, 8000), t, K.clamp(Number(b) || 0.25, 0.02, 3), 'triangle', 0.11);
      else return false;
      return true;
    } catch (e) { return false; }
  };
  K.beep.log = beeps;

  // ===================== 介面元件 =====================
  var CSS = [
    '.nk-sheet.play .nui-hd{padding:12px 16px 4px;align-items:center;gap:8px}.nk-sheet.play .nui-k,.nk-sheet.play .nui-s{display:none}.nk-sheet.play .nui-h{font-size:17px;line-height:24px;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.nk-sheet .nui-x{width:44px;height:44px}.nui-sh.nk-solid{background:#120E2C}',
    '.nk-hud{display:flex;align-items:center;gap:8px;margin:0 0 6px}.nk-hud.slim{margin:0 0 5px}',
    '.nk-hud .tx{flex:1;min-width:0;text-align:center;font-size:13.5px;line-height:19px;font-weight:700;color:#DDE2FF;word-break:break-word}',
    '.nk-ib{flex:none;width:44px;height:44px;padding:0;border-radius:14px;border:0;font:inherit;font-size:18px;line-height:44px;text-align:center;color:#E6E9FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.18);cursor:pointer}',
    '.nk-prog{height:5px;border-radius:3px;margin:0 0 8px;background:rgba(255,255,255,.08);overflow:hidden}.nk-prog i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#FF4FD8,#41E8FF)}.nk-prog.low i{background:#FFB0A0}',
    '.nk-say{min-height:21px;margin:0 2px 8px;font-size:13.5px;line-height:21px;color:#A9B3D8;text-align:center}.nk-say.bad{color:#FFB0A0}.nk-say.ok{color:#9BE38B}',
    '.nk-play{position:relative;min-height:120px}',
    '.nk-veil{position:absolute;left:-4px;right:-4px;top:-4px;bottom:-4px;z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;border-radius:18px;background:rgba(12,9,32,.92);text-align:center}.nk-veil b{font-size:18px}.nk-veil span{font-size:13px;color:#A9B3D8}',
    '.nk-stage{position:relative;margin:0 auto 10px;border-radius:18px;overflow:hidden;background:#131129;box-shadow:inset 0 0 0 1px rgba(190,200,255,.14),0 12px 30px -18px rgba(0,0,0,.7);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}',
    '.nk-stage-in{position:absolute;left:0;top:0;transform-origin:0 0}',
    '.nk-cv{position:absolute;left:0;top:0;display:block;touch-action:none}',
    '.nk-pop{position:absolute;z-index:30;pointer-events:none;white-space:nowrap;font-weight:900;font-size:17px;color:#9BE38B;text-shadow:0 1px 4px rgba(0,0,0,.85);transform:translate(-50%,-50%);animation:nkPop .75s ease-out forwards}.nk-pop.bad{color:#FFB0A0}.nk-pop.info{color:#8FF6FF}',
    '@keyframes nkPop{from{opacity:1;transform:translate(-50%,-50%)}to{opacity:0;transform:translate(-50%,-170%)}}',
    '.nk-shake{animation:nkShake .3s}@keyframes nkShake{20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(3px)}}',
    '.nk-flash{animation:nkFlash .45s}@keyframes nkFlash{from{box-shadow:inset 0 0 0 3px #9BE38B,0 0 18px -2px #9BE38B}to{box-shadow:inset 0 0 0 1px rgba(190,200,255,.14)}}',
    '.nk-hero{display:flex;gap:12px;align-items:center;margin:2px 2px 10px}.nk-hero .ic{flex:none;width:60px;height:60px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:32px;background:radial-gradient(circle at 35% 30%,rgba(155,107,255,.55),rgba(65,232,255,.18) 70%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}',
    '.nk-hero b{display:block;font-size:19px;line-height:26px;font-weight:900}.nk-hero span{display:block;font-size:13px;line-height:19px;color:#A9B3D8}',
    '.nk-how{margin:8px 0;padding:10px 12px 10px 30px;border-radius:16px;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}.nk-how li{font-size:14px;line-height:22px;color:#DDE2FF;margin:2px 0}',
    '.nk-sec{margin:14px 2px 6px;font-size:12px;line-height:16px;letter-spacing:.06em;color:#8F98BE;font-weight:700}',
    '.nk-tags{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.nk-tag{display:inline-flex;align-items:center;min-height:28px;padding:2px 10px;border-radius:14px;font-size:12.5px;line-height:18px;color:#DDE2FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14)}.nk-tag.up{color:#B8F0C0}.nk-tag.warn{color:#FFD86B}',
    '.nk-warn{margin:10px 0 0;padding:10px 12px;border-radius:14px;font-size:13.5px;line-height:20px;color:#FFB0A0;background:rgba(255,140,140,.1)}',
    '.nk-order{display:flex;gap:10px;align-items:flex-start;border-radius:16px;padding:10px 12px;margin:2px 0 10px;background:linear-gradient(110deg,rgba(65,232,255,.10),rgba(155,107,255,.08));box-shadow:inset 0 0 0 1px rgba(65,232,255,.28)}.nk-order .k{flex:none;font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:10px;letter-spacing:.2em;color:#8FF6FF;padding-top:4px}.nk-order .w{font-size:14px;line-height:21px;font-weight:700;word-break:break-word}',
    '.nk-chips{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.nk-chip{min-height:44px;min-width:44px;padding:0 16px;border-radius:22px;border:0;font:inherit;font-size:14px;color:#B7BEDA;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}.nk-chip[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.5),rgba(65,232,255,.38));box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}.nk-chip[disabled]{opacity:.42;cursor:default}',
    '.nk-pal{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.nk-sw{width:44px;height:44px;border-radius:22px;border:0;padding:0;cursor:pointer;box-shadow:inset 0 0 0 2px rgba(255,255,255,.22)}.nk-sw[aria-pressed="true"]{box-shadow:inset 0 0 0 3px #fff,0 0 0 2px #8FF6FF}',
    '.nk-grid{display:grid;gap:6px;margin:8px 0}.nk-cell{min-height:44px;min-width:0;padding:2px;border:0;border-radius:10px;font:inherit;font-size:15px;font-weight:700;color:#F2F4FF;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);cursor:pointer}.nk-cell[aria-pressed="true"]{background:linear-gradient(120deg,rgba(255,79,216,.32),rgba(65,232,255,.2));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55)}.nk-cell[disabled]{opacity:.5;cursor:default}',
    '.nk-meter{margin:8px 0}.nk-meter .lb{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;line-height:18px;color:#A9B3D8}.nk-meter .lb b{color:#F2F4FF}.nk-meter .tr{position:relative;height:12px;border-radius:6px;margin-top:4px;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}.nk-meter .fl{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:linear-gradient(90deg,#FF4FD8,#41E8FF)}.nk-meter .tg{position:absolute;top:-4px;bottom:-4px;width:3px;margin-left:-1.5px;border-radius:2px;background:#fff;box-shadow:0 0 8px #8FF6FF}',
    '.nk-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden}.nk-bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,#FF4FD8,#41E8FF)}',
    '.nk-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0}.nk-pad .nk-cell{min-height:48px;font-size:18px}',
    '.nk-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px;margin:8px 0}.nk-opt{position:relative;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:2px;min-height:54px;min-width:0;padding:8px 12px;border:0;border-radius:14px;font:inherit;text-align:left;color:#E6E9FF;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);cursor:pointer}.nk-opt b{display:block;max-width:100%;font-size:14px;font-weight:800;line-height:19px;word-break:break-word}.nk-opt span{display:block;max-width:100%;font-size:11.5px;line-height:15px;color:#9AA3C6}.nk-opt[aria-pressed="true"]{color:#fff;background:linear-gradient(120deg,rgba(255,79,216,.32),rgba(65,232,255,.2));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55)}.nk-opt[disabled]{opacity:.42;cursor:default}.nk-opt[disabled] span{color:#FFB0A0}',
    '.nk-res{text-align:center;margin:4px 0 8px}.nk-res .sc{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:54px;line-height:60px;font-weight:900;color:#8FF6FF;text-shadow:0 0 24px rgba(65,232,255,.45)}.nk-res .sc small{font-size:15px;color:#A9B3D8;font-family:"Noto Sans TC",sans-serif;margin-left:4px}',
    '.nk-res .gr{display:inline-flex;align-items:center;gap:8px;margin-top:2px;font-size:15px;font-weight:800}.nk-res .gr i{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:15px;font-style:normal;font-family:Orbitron,sans-serif;font-size:15px;color:#120E2C;background:linear-gradient(120deg,#FF9CEB,#8FF6FF)}',
    '.nk-res .nt{margin-top:6px;font-size:12.5px;color:#A9B3D8}.nk-res .nb{color:#FFD86B;font-weight:800}',
    '.nk-res.in{animation:nkIn .35s cubic-bezier(.2,.8,.2,1)}@keyframes nkIn{from{transform:scale(.9);opacity:0}to{transform:none;opacity:1}}',
    '.nk-gots{margin:6px 0}.nk-got{display:flex;justify-content:space-between;gap:10px;align-items:center;min-height:36px;padding:6px 12px;margin:4px 0;border-radius:12px;font-size:14px;line-height:20px;background:rgba(255,255,255,.04)}.nk-got b{font-weight:800}.nk-got.up b{color:#9BE38B}.nk-got.down b{color:#C9CFEE}',
    '.nk-parts{display:grid;grid-template-columns:1fr auto;gap:4px 12px;margin:8px 4px;font-size:13px;line-height:19px;color:#A9B3D8}.nk-parts b{color:#F2F4FF;text-align:right}',
    '.nk-name{display:flex;gap:8px;margin:6px 0}.nk-name input{flex:1;min-width:0;min-height:44px;padding:0 12px;border-radius:14px;border:0;font:inherit;font-size:15px;color:#F2F4FF;background:rgba(0,0,0,.3);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2)}.nk-name .nui-b{flex:none}',
    '.nk-sheet [data-drag]{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;cursor:grab}.nk-ghost{position:fixed;z-index:9990;pointer-events:none;margin:0;opacity:.92;transform:translate(-50%,-50%) scale(1.06);box-shadow:0 14px 30px -10px rgba(0,0,0,.8),inset 0 0 0 2px #8FF6FF}',
    '.nk-dragging{opacity:.35}.nk-over{box-shadow:inset 0 0 0 2px #8FF6FF,0 0 18px -4px #41E8FF !important}.nk-sel{box-shadow:inset 0 0 0 2px #FF9CEB,0 0 16px -4px #FF4FD8 !important}',
    '@media (prefers-reduced-motion:reduce){.nk-pop{animation-duration:.01s}.nk-shake,.nk-flash,.nk-res.in{animation:none}}'
  ].join('\n');
  // 加一段樣式（同一個 id 只加一次）；小遊戲自己的樣式也用這個
  K.style = function (id, text) { if (!HAS_DOC || document.getElementById(id)) return; var s = document.createElement('style'); s.id = id; s.textContent = text; document.head.appendChild(s); };
  K.css = function () { K.style('nui-mini2', CSS); };
  // 建元素：el('div', { class, text, html, style: {…}, onClick: fn, 'data-k': … }, [子元素或字串])
  K.el = function (tag, a, kids) {
    var e = document.createElement(tag); a = a || {};
    Object.keys(a).forEach(function (k) {
      var v = a[k]; if (v == null || v === false) return;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { e.style[s] = v[s]; });
      else if (/^on[A-Z]/.test(k)) e.addEventListener(k.slice(2).toLowerCase(), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    });
    arr(kids).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return e;
  };
  var el = K.el;
  K.sec = function (t) { return el('div', { class: 'nk-sec', text: t }); };
  K.tags = function (list) { return el('div', { class: 'nk-tags' }, arr(list).map(function (t) { return Array.isArray(t) ? el('span', { class: 'nk-tag ' + (t[1] || ''), text: t[0] }) : el('span', { class: 'nk-tag', text: t }); })); };
  // 按鈕（NeonUI.btn ＋ data-k）：o＝{ k, primary, dis, why, once }；結帳類的預設按一次就鎖住，要能連按傳 once: false
  K.btn = function (label, run, o) { o = o || {}; var b = W.NeonUI.btn(label, run, o); if (o.k) b.setAttribute('data-k', o.k); return b; };
  // 小方塊圖示按鈕（44×44）
  K.ibtn = function (icon, label, run, k) { var b = el('button', { class: 'nk-ib', type: 'button', 'aria-label': label, title: label, 'data-k': k || null, text: icon }); b.addEventListener('click', function () { if (!b.disabled) run(b); }); return b; };
  // 一排膠囊（≥44px）：list＝[[鍵, 文字], …] 或 [{ k, n, dis }]；pick(鍵)；回傳的元素有 .set(鍵)
  K.chips = function (list, cur, pick, o) {
    o = o || {}; var pre = o.k || 'chip', w = el('div', { class: 'nk-chips', role: 'group', 'aria-label': o.label || null }), bs = {};
    w.set = function (key) { cur = key; Object.keys(bs).forEach(function (k) { bs[k].setAttribute('aria-pressed', String(k === String(key))); }); };
    arr(list).forEach(function (it) {
      var key = Array.isArray(it) ? it[0] : it.k, n = Array.isArray(it) ? it[1] : it.n, b = el('button', { class: 'nk-chip', type: 'button', 'aria-pressed': String(key === cur), 'data-k': pre + '.' + key, text: n });
      if (!Array.isArray(it) && it.dis) b.disabled = true;
      b.addEventListener('click', function () { if (b.disabled) return; if (o.toggle !== false) w.set(key); if (pick) pick(key, b); });
      bs[String(key)] = b; w.appendChild(b);
    });
    return w;
  };
  // 選項磚（≥54px）：{ k, title, sub, on, dis, why, run }
  K.opt = function (o) {
    var b = el('button', { class: 'nk-opt', type: 'button', 'aria-pressed': String(!!o.on), 'data-k': o.k || null }, [o.icon ? el('span', { text: o.icon, style: { fontSize: '22px', lineHeight: '26px' }, 'aria-hidden': 'true' }) : null, el('b', { text: o.title }), (o.dis ? o.why : o.sub) ? el('span', { text: o.dis ? o.why : o.sub }) : null]);
    if (o.dis) { b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
    b.addEventListener('click', function () { if (b.disabled) return; if (o.run) o.run(b); });
    return b;
  };
  K.opts = function (list) { return el('div', { class: 'nk-opts' }, list); };
  // 調色盤：colors＝['#FF4FD8', …] 或 [['#FF4FD8', '桃紅'], …]；pick(色碼)；.set(色碼)
  K.palette = function (colors, cur, pick, o) {
    o = o || {}; var pre = o.k || 'col', w = el('div', { class: 'nk-pal', role: 'group', 'aria-label': o.label || '顏色' }), bs = [];
    w.set = function (c) { cur = c; bs.forEach(function (x) { x[1].setAttribute('aria-pressed', String(x[0].toLowerCase() === String(c).toLowerCase())); }); };
    arr(colors).forEach(function (c) {
      var hex = Array.isArray(c) ? c[0] : c, nm = Array.isArray(c) ? c[1] : hex, b = el('button', { class: 'nk-sw', type: 'button', 'aria-label': nm, title: nm, 'aria-pressed': String(String(hex).toLowerCase() === String(cur).toLowerCase()), 'data-k': pre + '.' + String(hex).replace('#', '').toLowerCase(), style: { background: hex } });
      b.addEventListener('click', function () { w.set(hex); if (pick) pick(hex, b); });
      bs.push([String(hex), b]); w.appendChild(b);
    });
    return w;
  };
  // 格子：{ cols, rows, cell(i, r, c) → 字串 或 { text, on, dis, label, cls, style, k }, tap(i, r, c, btn), k 前綴 }；.upd(i)／.updAll() 重畫；每格是 ≥44px 的按鈕，data-k="前綴.r.c"
  K.grid = function (o) {
    var pre = o.k || 'cell', g = el('div', { class: 'nk-grid', role: 'grid', style: { gridTemplateColumns: 'repeat(' + o.cols + ',minmax(0,1fr))' } }), cells = [];
    function paint(i) {
      var r = Math.floor(i / o.cols), c = i % o.cols, d = o.cell ? o.cell(i, r, c) : '', b = cells[i];
      if (!isObj(d)) d = { text: d == null ? '' : String(d) };
      b.textContent = d.text == null ? '' : String(d.text); b.className = 'nk-cell' + (d.cls ? ' ' + d.cls : '');
      b.setAttribute('aria-pressed', String(!!d.on)); b.disabled = !!d.dis; if (d.label) b.setAttribute('aria-label', d.label);
      b.setAttribute('data-k', d.k || (pre + '.' + r + '.' + c));
      b.removeAttribute('style'); if (o.size) b.style.minHeight = o.size + 'px'; if (d.style) Object.keys(d.style).forEach(function (s) { b.style[s] = d.style[s]; });
    }
    for (var i = 0; i < o.cols * o.rows; i++) (function (i) { var b = el('button', { type: 'button', class: 'nk-cell' }); b.addEventListener('click', function () { if (!b.disabled && o.tap) o.tap(i, Math.floor(i / o.cols), i % o.cols, b); }); cells.push(b); g.appendChild(b); })(i);
    g.cells = cells; g.upd = paint; g.updAll = function () { for (var j = 0; j < cells.length; j++) paint(j); }; g.updAll();
    return g;
  };
  // 量表：{ label, v, min, max, target, fmt(v) → 文字, k }；.set(v)
  K.meter = function (o) {
    o = o || {}; var mn = o.min || 0, mx = o.max == null ? 1 : o.max, val = el('b'), fl = el('i', { class: 'fl' });
    var tr = el('div', { class: 'tr', role: 'meter', 'aria-label': o.label || '量表', 'aria-valuemin': String(mn), 'aria-valuemax': String(mx) }, [fl, o.target != null ? el('i', { class: 'tg', style: { left: K.clamp((o.target - mn) / (mx - mn || 1), 0, 1) * 100 + '%' } }) : null]);
    var m = el('div', { class: 'nk-meter', 'data-k': o.k || 'meter' }, [el('div', { class: 'lb' }, [el('span', { text: o.label || '' }), val]), tr]);
    m.set = function (v) { v = K.clamp(v, mn, mx); m.v = v; fl.style.width = (v - mn) / (mx - mn || 1) * 100 + '%'; tr.setAttribute('aria-valuenow', String(Math.round(v * 1000) / 1000)); m.setAttribute('data-v', (Math.round(v * 1000) / 1000).toFixed(3)); val.textContent = o.fmt ? o.fmt(v) : Math.round((v - mn) / (mx - mn || 1) * 100) + '%'; };
    m.set(o.v || mn); return m;
  };
  // 進度條：kit.bar(百分比) → 元素，.set(百分比)
  K.bar = function (pct, o) { var i = el('i'), b = el('div', { class: 'nk-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'data-k': (o && o.k) || null }, [i]); b.set = function (p) { p = K.clamp(p, 0, 100); i.style.width = p + '%'; b.setAttribute('aria-valuenow', String(Math.round(p))); }; b.set(pct || 0); return b; };
  // 數字鍵盤：{ onKey(鍵), keys, k 前綴 }；預設 1–9、⌫、0、OK（鍵值 '0'–'9'、'del'、'ok'）
  K.keypad = function (o) {
    o = o || {}; var pre = o.k || 'key', keys = o.keys || ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'], lab = { del: '⌫', ok: '確定' };
    return el('div', { class: 'nk-pad', role: 'group', 'aria-label': '數字鍵盤' }, keys.map(function (k) { var b = el('button', { type: 'button', class: 'nk-cell', 'data-k': pre + '.' + k, 'aria-label': k === 'del' ? '刪掉一位' : k === 'ok' ? '確定' : k, text: lab[k] || k }); b.addEventListener('click', function () { if (o.onKey) o.onKey(k, b); }); return b; }));
  };
  // 可縮放的舞台：邏輯大小固定 w×h（預設 360×280），照容器寬度（最寬 o.maxW，預設 480）和 o.maxH 等比例縮放。
  // 回傳 { el 放東西的那一層（用邏輯座標排版）, box 外框, w, h, scale, fit(), toLocal(evt) → { x, y }, pop(x, y, 文字, 'ok'|'bad'|'info'), shake(), off() }
  K.stage = function (hostEl, w, h, o) {
    o = o || {}; w = w || 360; h = h || 280;
    var inn = el('div', { class: 'nk-stage-in', style: { width: w + 'px', height: h + 'px' } }), box = el('div', { class: 'nk-stage' + (o.cls ? ' ' + o.cls : ''), 'data-k': o.k || 'stage' }, [inn]);
    hostEl.appendChild(box);
    var st = { el: inn, box: box, w: w, h: h, scale: 1, onfit: null }, red = K.reduced();
    st.fit = function () {
      var cw = hostEl.clientWidth || w, s = Math.min(cw, o.maxW || 480) / w;
      if (o.maxH && h * s > o.maxH) s = o.maxH / h;
      if (!(s > 0)) s = 1;
      st.scale = s; box.style.width = (w * s).toFixed(2) + 'px'; box.style.height = (h * s).toFixed(2) + 'px'; inn.style.transform = 'scale(' + s.toFixed(4) + ')';
      if (st.onfit) st.onfit(s);
      return s;
    };
    st.toLocal = function (e) { var r = box.getBoundingClientRect(), s = (r.width / w) || 1; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };
    st.pop = function (x, y, text, tn) { var p = el('div', { class: 'nk-pop' + (tn && tn !== 'ok' ? ' ' + tn : ''), text: text, style: { left: x + 'px', top: y + 'px' }, 'aria-hidden': 'true' }); inn.appendChild(p); setTimeout(function () { try { p.remove(); } catch (e) {} }, red ? 400 : 760); return p; };
    st.shake = function () { if (red) return; box.classList.remove('nk-shake'); void box.offsetWidth; box.classList.add('nk-shake'); };
    var onRz = function () { if (!box.isConnected) { W.removeEventListener('resize', onRz); return; } st.fit(); };
    W.addEventListener('resize', onRz);
    st.off = function () { W.removeEventListener('resize', onRz); };
    st.fit();
    return st;
  };
  // 舞台上的畫布（照縮放和裝置像素比調解析度）：c.begin() → 2D context（已經清空、座標就是邏輯座標）；c.pt(evt) → 邏輯座標
  K.canvas = function (stage, o) {
    o = o || {};
    var cv = el('canvas', { class: 'nk-cv', role: 'img', 'aria-label': o.label || '遊戲畫面', 'data-k': o.k || 'canvas', style: { width: stage.w + 'px', height: stage.h + 'px' } });
    if (stage.el.firstChild) stage.el.insertBefore(cv, stage.el.firstChild); else stage.el.appendChild(cv);
    var c = { el: cv, ctx: cv.getContext('2d'), w: stage.w, h: stage.h, sc: 0 };
    c.fit = function () { var sc = K.clamp(stage.scale * Math.min(3, W.devicePixelRatio || 1), 1, 3); if (Math.abs(sc - c.sc) > 0.01) { c.sc = sc; cv.width = Math.round(stage.w * sc); cv.height = Math.round(stage.h * sc); return true; } return false; };
    c.begin = function () { c.fit(); c.ctx.setTransform(c.sc, 0, 0, c.sc, 0, 0); c.ctx.clearRect(0, 0, c.w, c.h); return c.ctx; };
    c.pt = stage.toLocal;
    c.fit();
    return c;
  };
  // 霓虹台面背景（深色、細格線、上方燈條）：畫在 canvas 的 2D context 上
  K.backdrop = function (g, w, h) {
    w = w || 360; h = h || 280;
    g.fillStyle = '#131129'; g.fillRect(0, 0, w, h);
    var gr = g.createRadialGradient(w / 2, -40, 20, w / 2, 60, Math.max(w, h)); gr.addColorStop(0, 'rgba(155,107,255,.20)'); gr.addColorStop(1, 'rgba(155,107,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(143,246,255,.05)'; g.lineWidth = 1; g.beginPath();
    for (var x = 0; x <= w; x += 40) { g.moveTo(x + 0.5, 6); g.lineTo(x + 0.5, h); }
    for (var y = 46; y <= h; y += 40) { g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); }
    g.stroke();
    var lg = g.createLinearGradient(0, 0, w, 0); lg.addColorStop(0, 'rgba(255,79,216,.75)'); lg.addColorStop(0.5, 'rgba(155,107,255,.75)'); lg.addColorStop(1, 'rgba(65,232,255,.75)');
    g.fillStyle = lg; g.fillRect(0, 0, w, 3);
  };
  // 指標拖曳（滑鼠、觸控、筆都一樣）：cb＝{ start(p, e)（回傳 false＝不處理）, move(p, e), end(p, e), cancel(p, e) }
  // p＝{ x, y（有給 o.stage 就是舞台邏輯座標，不然是螢幕座標）, cx, cy 螢幕座標, dx, dy 從起點算, sx, sy 這一步, dist 累計距離, tap（幾乎沒動） }
  K.drag = function (target, cb, o) {
    o = o || {}; cb = cb || {}; var id = null, p0 = null, last = null, dist = 0;
    target.style.touchAction = 'none';
    function pt(e) { var p = o.stage ? o.stage.toLocal(e) : { x: e.clientX, y: e.clientY }; p.cx = e.clientX; p.cy = e.clientY; return p; }
    function fill(p) { p.dx = p.x - p0.x; p.dy = p.y - p0.y; p.sx = p.x - last.x; p.sy = p.y - last.y; dist += Math.sqrt(p.sx * p.sx + p.sy * p.sy); p.dist = dist; p.tap = dist < 6; return p; }
    function down(e) {
      if (id !== null || (e.button != null && e.button > 0)) return;
      var p = pt(e); p.dx = p.dy = p.sx = p.sy = 0; p.dist = 0; p.tap = true;
      if (cb.start && cb.start(p, e) === false) return;
      id = e.pointerId; p0 = p; last = p; dist = 0;
      try { target.setPointerCapture(id); } catch (x) {}
      if (o.prevent !== false) e.preventDefault();
    }
    function move(e) { if (e.pointerId !== id) return; var p = fill(pt(e)); last = p; if (cb.move) cb.move(p, e); if (o.prevent !== false) e.preventDefault(); }
    function up(e) { if (e.pointerId !== id) return; var p = fill(pt(e)); id = null; if (cb.end) cb.end(p, e); }
    function cancel(e) { if (e.pointerId !== id) return; var p = fill(pt(e)); id = null; if (cb.cancel) cb.cancel(p, e); else if (cb.end) cb.end(p, e); }
    target.addEventListener('pointerdown', down); target.addEventListener('pointermove', move); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', cancel);
    return { off: function () { target.removeEventListener('pointerdown', down); target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', cancel); } };
  };
  // 「把東西拖到目標」＋「點一下選取、再點目標」兩種操作一次做好（鍵盤用 Tab＋Enter 也走點選那條路）。
  // o＝{ root, item: '[data-drag]', zone: '[data-zone]', drop(itemKey, zoneKey, itemEl, zoneEl), pick(itemKey, itemEl) }
  // 可以拖的元素寫 data-drag="鍵"（建議用 <button>），目標寫 data-zone="鍵"。回傳 { sel(), select(鍵), clear(), off() }
  // 目標裡面如果還有自己的按鈕（「拿下來」「轉正」），在那顆按鈕寫 data-nodrop，點它就不會被當成「放到這個目標」。
  K.dnd = function (o) {
    var root = o.root, IS = o.item || '[data-drag]', ZS = o.zone || '[data-zone]', sel = null, selEl = null, dr = null, eatClick = 0;
    function itemOf(t) { var e = t && t.closest ? t.closest(IS) : null; return e && root.contains(e) && !e.disabled ? e : null; }
    function zoneOf(t) { var e = t && t.closest ? t.closest(ZS) : null; return e && root.contains(e) && !e.disabled ? e : null; }
    function keyI(e) { return e.getAttribute('data-drag'); }
    function clearSel() { if (selEl) { selEl.classList.remove('nk-sel'); selEl.setAttribute('aria-pressed', 'false'); } sel = null; selEl = null; }
    function setSel(e) { clearSel(); if (!e) return; sel = keyI(e); selEl = e; e.classList.add('nk-sel'); e.setAttribute('aria-pressed', 'true'); if (o.pick) o.pick(sel, e); }
    function over(z) { if (dr.over === z) return; if (dr.over) dr.over.classList.remove('nk-over'); dr.over = z; if (z) z.classList.add('nk-over'); }
    function endDrag() { if (!dr) return; if (dr.ghost) dr.ghost.remove(); if (dr.over) dr.over.classList.remove('nk-over'); dr.el.classList.remove('nk-dragging'); try { root.releasePointerCapture(dr.id); } catch (x) {} dr = null; }
    function down(e) { if (dr || (e.button != null && e.button > 0)) return; var it = itemOf(e.target); if (!it) return; dr = { id: e.pointerId, el: it, key: keyI(it), x: e.clientX, y: e.clientY, on: false, ghost: null, over: null }; }
    function move(e) {
      if (!dr || e.pointerId !== dr.id) return;
      if (!dr.on) {
        if (Math.abs(e.clientX - dr.x) + Math.abs(e.clientY - dr.y) < 8) return;
        dr.on = true; clearSel();
        var r = dr.el.getBoundingClientRect(), g = dr.el.cloneNode(true);
        g.classList.add('nk-ghost'); g.removeAttribute('data-drag'); g.removeAttribute('data-k'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
        document.body.appendChild(g); dr.ghost = g; dr.el.classList.add('nk-dragging');
        try { root.setPointerCapture(dr.id); } catch (x) {}
      }
      dr.ghost.style.left = e.clientX + 'px'; dr.ghost.style.top = e.clientY + 'px';
      over(zoneOf(document.elementFromPoint(e.clientX, e.clientY)));
      e.preventDefault();
    }
    function up(e) {
      if (!dr || e.pointerId !== dr.id) return;
      if (!dr.on) { dr = null; return; }
      var z = zoneOf(document.elementFromPoint(e.clientX, e.clientY)), key = dr.key, it = dr.el;
      endDrag(); eatClick = Date.now();
      if (z && o.drop) o.drop(key, z.getAttribute('data-zone'), it, z);
    }
    function cancel(e) { if (dr && e.pointerId === dr.id) endDrag(); }
    function click(e) {
      if (Date.now() - eatClick < 80) { eatClick = 0; e.preventDefault(); e.stopPropagation(); return; }
      if (e.target && e.target.closest && e.target.closest('[data-nodrop]')) return;   // 目標裡面自己有按鈕（例如「拿下來」）：不當成放下
      var it = itemOf(e.target), z;
      if (it) { if (selEl === it) clearSel(); else setSel(it); return; }
      z = zoneOf(e.target);
      // 選了東西再點目標＝放下；目標自己的 click（例如「直接點資料夾」）這一次不要再跑，免得放兩次
      if (z && sel != null) { var k = sel, se = selEl; clearSel(); e.preventDefault(); e.stopPropagation(); if (o.drop) o.drop(k, z.getAttribute('data-zone'), se, z); }
    }
    root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', cancel); root.addEventListener('click', click, true);
    return {
      sel: function () { return sel; }, clear: clearSel,
      select: function (key) { var list = root.querySelectorAll(IS); for (var i = 0; i < list.length; i++) if (keyI(list[i]) === String(key)) { setSel(list[i]); return true; } return false; },
      off: function () { endDrag(); root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', cancel); root.removeEventListener('click', click, true); }
    };
  };
  // 倒數計時：onTick(剩下毫秒, 用掉毫秒) 約每 0.1 秒一次，時間到呼叫 onEnd()。分頁藏起來會自動停、回來再走。
  // 回傳 { pause(原因), resume(原因), stop(), left(), used(), add(毫秒), running() }
  K.timer = function (ms, onTick, onEnd, o) {
    o = o || {}; var total = Math.max(0, Number(ms) || 0), left = total, last = now(), ended = false, holds = {}, step = o.step || 100, id = null;
    var T = {};
    function running() { return !ended && !Object.keys(holds).length; }
    function tick() {
      if (!running()) { last = now(); return; }
      var t = now(), d = t - last; last = t; if (d > 1500) d = step;
      left -= d;
      if (left <= 0) { left = 0; ended = true; stopIv(); if (onTick) onTick(0, total); if (onEnd) onEnd(); return; }
      if (onTick) onTick(left, total - left);
    }
    function stopIv() { if (id != null) { clearInterval(id); id = null; } if (HAS_DOC) document.removeEventListener('visibilitychange', vis); }
    function vis() { if (document.hidden) T.pause('hidden'); else T.resume('hidden'); }
    T.pause = function (why) { holds[why || 'user'] = 1; };
    T.resume = function (why) { delete holds[why || 'user']; last = now(); };
    T.stop = function () { ended = true; stopIv(); };
    T.left = function () { return left; }; T.used = function () { return total - left; };
    T.add = function (d) { left = Math.max(0, left + d); total = Math.max(total, left); };
    T.running = running; T.tick = tick;
    id = setInterval(tick, step);
    if (HAS_DOC) document.addEventListener('visibilitychange', vis);
    return T;
  };

  // 遊戲面板：NeonUI 底部面板（最寬 560px）＋小遊戲外框。o＝{ k, kick, title, sub, guard() → 要不要先問「要離開嗎？」, onPause(是否暫停), onClose(原因), leaveText }
  // 回傳 G：{ h NeonUI 把手, el, body, on(目標, 事件, fn, opt), after(毫秒, fn), loop(fn(dt 秒, t 毫秒)) → 停止函式, timer(…), setPaused(bool), paused(), close() 不問直接關, alive }
  // 用 G.on／G.after／G.loop／G.timer 註冊的東西，面板關掉時會自動清掉、暫停時會自動停。
  K.sheet = function (o) {
    o = o || {}; var UI = W.NeonUI; K.css(); gestHook();
    var G = { alive: true, asking: false, offs: [], tms: [], loops: [], timers: [], isPaused: false };
    var h = UI.open({
      kick: o.kick, title: o.title, sub: o.sub, tapOut: false, closeLabel: '離開',
      onClose: function (why) {
        G.alive = false;
        G.tms.forEach(function (t) { clearTimeout(t); }); G.tms = [];
        G.loops.forEach(function (l) { l.stop(); }); G.loops = [];
        G.timers.forEach(function (t) { t.stop(); }); G.timers = [];
        G.offs.forEach(function (f) { try { f(); } catch (e) {} }); G.offs = [];
        if (o.onClose) try { o.onClose(why); } catch (e) { warn(e); }
      }
    });
    h.el.classList.add('nk-sheet'); if (o.k) h.el.setAttribute('data-nk', o.k);
    var close0 = h.close;
    h.close = function (why) {
      if (why === 'all' || why === 'force' || !o.guard || !o.guard()) return close0.call(h, why);
      if (G.asking) return; G.asking = true;
      if (o.onPause) o.onPause(true);
      var back = function () { G.asking = false; if (o.onPause) o.onPause(false); };
      var ask = UI.choice({
        kick: 'LEAVE', title: '要離開嗎？', text: o.leaveText || '現在離開不會結算：時間、行動力、霓幣和材料都不會扣。\n這一局做到一半的進度不會留下來。',
        choices: [{ n: '離開', hint: '什麼都不扣', run: function () { G.asking = false; close0.call(h, 'x'); } }, { n: '繼續玩', hint: '回到剛剛的地方', run: back }],
        onClose: function (w) { if (w !== 'pick') back(); }
      });
      if (ask && ask.el) { ask.el.classList.add('nk-solid'); ask.el.setAttribute('data-nk', 'leave'); var rows = ask.el.querySelectorAll('.nui-row'); if (rows[0]) rows[0].setAttribute('data-k', 'leave.yes'); if (rows[1]) rows[1].setAttribute('data-k', 'leave.no'); }
    };
    G.h = h; G.el = h.el; G.body = h.body;
    G.on = function (t, type, fn, opt) { t.addEventListener(type, fn, opt); var off = function () { t.removeEventListener(type, fn, opt); }; G.offs.push(off); return off; };
    G.after = function (ms, fn) { var id = setTimeout(function () { var i = G.tms.indexOf(id); if (i >= 0) G.tms.splice(i, 1); if (G.alive) fn(); }, ms); G.tms.push(id); return id; };
    G.loop = function (fn) {
      var L = { on: true, id: 0, last: 0 };
      var raf = W.requestAnimationFrame || function (f) { return setTimeout(function () { f(now()); }, 16); }, caf = W.cancelAnimationFrame || clearTimeout;
      function fr(ts) { if (!L.on || !G.alive) return; var dt = L.last ? Math.min(0.1, (ts - L.last) / 1000) : 0; L.last = ts; if (!G.isPaused && dt >= 0) { try { fn(dt, ts); } catch (e) { warn(e); L.on = false; return; } } L.id = raf(fr); }
      L.stop = function () { L.on = false; caf(L.id); };
      L.id = raf(fr); G.loops.push(L); return L.stop;
    };
    G.timer = function (ms, onTick, onEnd) { var t = K.timer(ms, onTick, onEnd); if (G.isPaused) t.pause('shell'); G.timers.push(t); return t; };
    G.setPaused = function (on) { G.isPaused = !!on; G.timers.forEach(function (t) { if (on) t.pause('shell'); else t.resume('shell'); }); G.loops.forEach(function (l) { l.last = 0; }); };
    G.paused = function () { return G.isPaused; };
    // 把目前登記的計時器、迴圈、延後呼叫全部停掉（面板還開著；外殼在一局結束時會呼叫）
    G.stopAll = function () { G.tms.forEach(function (t) { clearTimeout(t); }); G.tms = []; G.loops.forEach(function (l) { l.stop(); }); G.loops = []; G.timers.forEach(function (t) { t.stop(); }); G.timers = []; };
    G.close = function () { close0.call(h, 'done'); };
    return G;
  };

  // 結算卡：畫進 o.body（會先清空）。o＝{ body, ok, score, quick, err, title, text, parts: [[名稱, 文字]], lines（R.fxLines 的結果）, best, isBest, notes: [文字] }
  K.finish = function (o) {
    var box = el('div', { class: 'nk-fin', 'data-k': 'result', 'data-ok': String(!!o.ok), 'data-score': o.ok ? String(o.score) : '' });
    if (!o.ok) {
      box.appendChild(el('div', { class: 'nk-hero' }, [el('div', { class: 'ic', text: '🌙', 'aria-hidden': 'true' }), el('div', null, [el('b', { text: '這次沒有結算' }), el('span', { text: '時間、行動力、霓幣和材料都沒有扣。' })])]));
      box.appendChild(el('div', { class: 'nk-warn', role: 'alert', 'data-k': 'err', text: '原因：' + (o.err || '沒辦法完成') }));
    } else {
      var g = R.grade(o.score);
      box.appendChild(el('div', { class: 'nk-res' + (K.reduced() ? '' : ' in') }, [
        el('div', { class: 'sc', 'data-k': 'score' }, [String(o.score), el('small', { text: '分' })]),
        el('div', { class: 'gr', 'data-k': 'grade', 'data-grade': g.k }, [el('i', { text: g.k }), g.n]),
        el('div', { class: 'nt' }, [o.quick ? '快速完成（沒有實際操作，分數照技能和精力算）' : o.isBest ? el('span', { class: 'nb', text: '★ 新紀錄！' }) : o.best ? '最佳紀錄 ' + o.best + ' 分' : ''])
      ]));
      if (o.text) box.appendChild(el('p', { class: 'nui-p', 'data-k': 'text', text: o.text }));
      if (o.parts && o.parts.length) { var pg = el('div', { class: 'nk-parts', 'data-k': 'parts' }); o.parts.forEach(function (p) { pg.appendChild(el('span', { text: String(p[0]) })); pg.appendChild(el('b', { text: p.length > 2 ? p[1] + '／' + p[2] : String(p[1]) })); }); box.appendChild(pg); }
      if (o.lines && o.lines.length) {
        box.appendChild(K.sec('這次的結算'));
        var gs = el('div', { class: 'nk-gots' });
        o.lines.forEach(function (l) { gs.appendChild(el('div', { class: 'nk-got ' + (l.tone || ''), 'data-got': l.k, 'data-id': l.id || null, 'data-v': String(l.v) }, [el('span', { text: l.label }), el('b', { text: l.text })])); });
        box.appendChild(gs);
      }
      (o.notes || []).forEach(function (n) { box.appendChild(el('p', { class: 'nui-note', text: n })); });
    }
    if (o.body) { o.body.textContent = ''; o.body.appendChild(box); }
    return box;
  };

  // ===================== 外殼：選模式 → 說明卡 → 玩 → 結算 =====================
  function can(H, fx) { var Wd = W.NeonWorld; try { if (Wd && Wd.H && typeof Wd.can === 'function') return Wd.can(fx) || { ok: false, err: '沒辦法檢查' }; return H.check(fx); } catch (e) { return { ok: false, err: '沒辦法檢查' }; } }
  function applyFx(H, fx, memo) { var Wd = W.NeonWorld; try { if (Wd && Wd.H && typeof Wd.apply === 'function') return Wd.apply(fx, memo, 'mini') || { ok: false, err: '沒辦法結算' }; return H.apply(fx, 'mini'); } catch (e) { warn(e); return { ok: false, err: '沒辦法結算' }; } }
  function nameOf(id) { var C = W.NeonCatalog; return (C && C.name && C.name(id)) || ''; }
  K.live = function () { return K._live || null; };

  // o＝{ H, mode, where, order, arg: { mode, level, … }, reward(score) → fx, tiers, onDone(res), min, ap, cost（蓋掉模式的花費）, memo, seed, stack, quiet }
  K.run = function (name, def, o) {
    o = o || {};
    var H = o.H || host(), UI = W.NeonUI;
    if (!H || !UI || !HAS_DOC || !def || !isObj(def.modes)) return null;
    if (K._live && o.stack !== true) return null;
    var arg = isObj(o.arg) ? o.arg : {}, keys = Object.keys(def.modes), want = String(o.mode || arg.mode || ''), reduced = K.reduced();
    var S = { name: name, mode: '', phase: '', level: 0, paused: false, quick: false, score: null, res: null, fx: null, err: '', settled: 0, applies: 0, seed: '', closed: false };
    var handle = { close: function () { if (!S.closed) G.h.close('force'); }, state: S, ctl: null };
    var ctl = null, api = null, doneCalled = false, locked = false, picked = false, playEl = null, rootEl = null, playOffs = [], hdBtns = [], pauseBtn = null, veil = null, hudTx = null, progEl = null, sayEl = null, t0 = 0, pausedAt = 0, pausedSum = 0, lvPick = 0;
    var over = { min: o.min, ap: o.ap, cost: o.cost };
    var G = K.sheet({
      k: name, kick: def.kick || 'NEON MINI · 小遊戲', title: def.title || '小遊戲',
      guard: function () { return S.phase === 'play' && !locked; },
      onPause: function (on) { setPaused(on); },
      onClose: function () {
        S.closed = true; killCtl(); hdBtns = []; pauseBtn = null; if (K._live === handle) K._live = null; S.phase = 'closed';
        if (!doneCalled) { doneCalled = true; if (typeof o.onDone === 'function') { try { o.onDone(S.res && S.res.ok ? cp(S.res) : { ok: false }); } catch (e) { warn(e); } } }
      }
    });
    var h = G.h;
    K._live = handle;

    function snapNow() { try { return H.snap() || {}; } catch (e) { return {}; } }
    // 離開「玩」的畫面：拿掉標題列上的暫停／聲音按鈕、恢復一般的標題
    function unplay() { h.el.classList.remove('play'); hdBtns.forEach(function (b) { try { b.remove(); } catch (e) {} }); hdBtns = []; pauseBtn = null; }
    function mkCtx(key) {
      var m = def.modes[key], sn = snapNow(), rec = K.rec(name, key);
      var c = { name: name, mode: key, def: m, arg: arg, level: 0, where: String(o.where || ''), order: isObj(o.order) ? o.order : null, H: H, snap: sn, skill: R.skillLv(sn, m.skill), en: Number(sn.en) || 0, best: rec.b, plays: rec.n, reduced: reduced, kit: K, seed: '', rnd: null };
      var lv = K.clamp(Math.round(Number(arg.level) || 0), 0, 9);
      if (!lv && lvPick) lv = lvPick;
      if (!lv && typeof m.lv === 'function') { try { lv = K.clamp(Math.round(Number(m.lv(c)) || 0), 0, 9); } catch (e) { lv = 0; } }
      if (!lv && m.levels) lv = 1;
      if (m.levels) lv = K.clamp(lv, 1, m.levels);
      c.level = lv;
      c.seed = o.seed != null ? String(o.seed) : [name, key, sn.day || 0, sn.min || 0, rec.n, lv].join('.');
      c.rnd = K.seq(c.seed);
      return c;
    }
    function lockWhy(key, c) { var m = def.modes[key]; if (typeof m.lock !== 'function') return ''; try { return String(m.lock(c) || ''); } catch (e) { return ''; } }
    function orderBox() { if (!isObj(o.order)) return null; return el('div', { class: 'nk-order', role: 'note', 'data-k': 'order' }, [el('div', { class: 'k', text: 'ORDER' }), el('div', { class: 'w', text: '客人的單：' + String(o.order.want || '照單製作').slice(0, 60) })]); }

    // —— 選模式 ——
    function pick() {
      S.phase = 'pick'; S.mode = ''; picked = true; unplay(); h.clear(); h.setTitle(def.title || '小遊戲', def.sub || '選一個想玩的');
      var ob = orderBox(); if (ob) h.body.appendChild(ob);
      var box = el('div', { class: 'nui-acts', 'data-k': 'modes' });
      keys.forEach(function (key) {
        var m = def.modes[key], c = mkCtx(key), why = lockWhy(key, c), ct = R.costText(R.costFx(m, over, c), nameOf), rec = K.rec(name, key);
        var r = UI.row({ icon: m.icon || def.icon || '🎮', title: m.n || key, sub: [m.sub || ''].concat(ct).filter(Boolean).join(' · '), right: rec.n ? '最佳 ' + rec.b : '›', dis: !!why, why: why, run: function () { intro(key); } });
        r.setAttribute('data-k', 'mode.' + key); box.appendChild(r);
      });
      h.body.appendChild(box);
    }

    // —— 說明卡 ——
    function intro(key) {
      var m = def.modes[key]; S.phase = 'intro'; S.mode = key; S.quick = false; unplay(); h.clear(); h.setTitle(def.title || '小遊戲', m.sub || '');
      var c = mkCtx(key), cost = R.costFx(m, over, c), why = lockWhy(key, c), ck = why ? { ok: false, err: why } : can(H, cost), rec = K.rec(name, key), b = h.body;
      S.level = c.level;
      var ob = orderBox(); if (ob) b.appendChild(ob);
      b.appendChild(el('div', { class: 'nk-hero', 'data-k': 'intro', 'data-mode': key }, [el('div', { class: 'ic', text: m.icon || def.icon || '🎮', 'aria-hidden': 'true' }), el('div', { style: { minWidth: '0' } }, [el('b', { text: m.n || key }), el('span', { text: rec.n ? '玩過 ' + rec.n + ' 次 · 最佳 ' + rec.b + ' 分' : '第一次玩' })])]));
      // 不能開始的原因放最上面（不用往下捲才看得到）
      if (!ck.ok) b.appendChild(el('div', { class: 'nk-warn', role: 'alert', 'data-k': 'why', style: { margin: '0 0 10px' }, text: '現在不能開始：' + (ck.err || '條件不夠') }));
      var how = arr(m.how).filter(Boolean);
      if (how.length) { b.appendChild(K.sec('怎麼玩')); b.appendChild(el('ol', { class: 'nk-how', 'data-k': 'how' }, how.map(function (t) { return el('li', { text: t }); }))); }
      if (m.levels && m.levels > 1) {
        b.appendChild(K.sec('難度'));
        var names = m.levelNames || ['輕鬆', '普通', '進階'], list = []; for (var i = 1; i <= m.levels; i++) list.push([i, names[i - 1] || ('第 ' + i + ' 級')]);
        if (arg.level) b.appendChild(K.tags([[list[c.level - 1][1] + '（這次指定的難度）', 'warn']]));
        else b.appendChild(K.chips(list, c.level, function (v) { lvPick = v; S.level = v; }, { k: 'lv', label: '難度' }));
      }
      b.appendChild(K.sec('會花掉'));
      var ct = R.costText(cost, nameOf), tg = K.tags(ct.length ? ct : ['不花時間也不花錢']); tg.setAttribute('data-k', 'cost'); tg.setAttribute('data-cost', JSON.stringify(cost)); b.appendChild(tg);
      var gains = [];
      Object.keys(R.skillKeys(m.skill)).forEach(function (k) { gains.push([R.SKILLS[k] + '經驗', 'up']); });
      arr(m.gain).forEach(function (t) { if (t) gains.push([String(t), 'up']); });
      var top = null; try { top = R.buildFx({ mode: { tiers: m.tiers }, score: 100, reward: o.reward, tiers: o.tiers, level: c.level, modeKey: key }).gain; } catch (e) { top = null; }
      R.fxLines(top || {}, nameOf).forEach(function (l) { if (l.tone === 'up' && l.k !== 'skill') gains.push(['最多 ' + l.label + ' ' + l.text, 'up']); });
      if (gains.length) { b.appendChild(K.sec('可能拿到（表現越好越多）')); var gg = K.tags(gains); gg.setAttribute('data-k', 'gain'); b.appendChild(gg); }
      var full = worksFull(m.work);
      if (full) b.appendChild(el('div', { class: 'nk-warn', 'data-k': 'works-full', text: '作品集的這一類已經放滿了，這次做的作品不會留下來。想留就先到作品集刪掉舊的。' }));
      var qs = quickBase(c);
      b.appendChild(UI.note('快速完成：不用操作，照你的技能和精力直接結算，大約 ' + qs + ' 分；技能經驗減半，拿得比認真玩少。'));
      var bq = K.btn('快速完成', function () { quick(key); }, { k: 'quick', dis: !ck.ok }), bs = K.btn('開始', function () { start(key); }, { k: 'start', primary: true, dis: !ck.ok });
      var kids = [bq, bs];
      if (picked && keys.length > 1) kids.unshift(K.btn('‹ 換一個', function () { pick(); }, { k: 'back', once: false }));
      h.foot(kids);
    }
    function worksFull(kind) { var L = W.NeonLib; if (!kind || !L || !L.works) return false; try { if (typeof L.works.full === 'function') return !!L.works.full(kind); if (typeof L.works.list !== 'function') return false; return (L.works.list(kind) || []).length >= 30; } catch (e) { return false; } }
    function quickBase(c) { return R.quickScore(c.skill, c.en); }

    // —— 玩 ——
    function clock() { if (!t0) return 0; return Math.max(0, now() - t0 - pausedSum - (pausedAt ? now() - pausedAt : 0)); }
    function setPaused(on) {
      on = !!on; if (S.phase !== 'play' || S.paused === on) return;
      S.paused = on; G.setPaused(on);
      if (on) pausedAt = now(); else { pausedSum += now() - pausedAt; pausedAt = 0; }
      if (veil) veil.style.display = on && !G.asking ? '' : 'none';
      if (pauseBtn) { pauseBtn.textContent = on ? '▶' : '⏸'; pauseBtn.setAttribute('aria-label', on ? '繼續' : '暫停'); pauseBtn.title = on ? '繼續' : '暫停'; }
      if (ctl && typeof ctl.pause === 'function') { try { ctl.pause(on); } catch (e) { warn(e); } }
    }
    function killCtl() { var c = ctl; ctl = null; if (c && typeof c.destroy === 'function') { try { c.destroy(); } catch (e) { warn(e); } } }
    function start(key) {
      var m = def.modes[key], c = mkCtx(key);
      S.phase = 'play'; S.mode = key; S.quick = false; S.seed = c.seed; S.level = c.level; locked = false; t0 = 0; pausedSum = 0; pausedAt = 0; S.paused = false;
      h.clear(); h.el.classList.add('play'); h.setTitle((m.icon ? m.icon + ' ' : '') + (m.n || key), '');
      hudTx = el('div', { class: 'tx', 'data-k': 'hud', role: 'status' });
      var snd = K.ibtn(K.sound() ? '🔊' : '🔇', '聲音開關', function (b) { var on = !K.sound(); K.sound(on); b.textContent = on ? '🔊' : '🔇'; if (on) K.beep('tap'); }, 'sound');
      pauseBtn = K.ibtn('⏸', '暫停', function () { if (S.phase === 'play' && !locked) setPaused(!S.paused); }, 'pause');
      // 暫停和聲音放在標題列（關閉鈕的左邊），直的空間留給遊戲；標題列長得不一樣時退回放在 HUD 那一列
      var hd = h.el.querySelector('.nui-hd'), hx = hd && hd.querySelector('.nui-x');
      hdBtns.forEach(function (b) { try { b.remove(); } catch (e) {} }); hdBtns = [];
      if (hd && hx && hx.parentNode === hd) { hd.insertBefore(pauseBtn, hx); hd.insertBefore(snd, hx); hdBtns = [pauseBtn, snd]; h.body.appendChild(el('div', { class: 'nk-hud slim' }, [hudTx])); }
      else h.body.appendChild(el('div', { class: 'nk-hud' }, [pauseBtn, hudTx, snd]));
      progEl = el('div', { class: 'nk-prog', 'data-k': 'prog', style: { display: 'none' } }, [el('i')]); h.body.appendChild(progEl);
      sayEl = el('p', { class: 'nk-say', role: 'status', 'aria-live': 'polite', 'data-k': 'say' }); h.body.appendChild(sayEl);
      rootEl = el('div', { class: 'nk-root', 'data-k': 'root' });
      playEl = el('div', { class: 'nk-play', 'data-k': 'play', 'data-mode': key }, [rootEl]);
      h.body.appendChild(playEl);
      var maxSheet = Math.min((W.innerHeight || 800) * 0.86, 760), availH = Math.max(220, Math.round(maxSheet - (h.el.offsetHeight - playEl.offsetHeight) - 8)), availW = playEl.clientWidth || 328;
      veil = el('div', { class: 'nk-veil', style: { display: 'none' }, 'data-k': 'veil' }, [el('b', { text: '暫停中' }), el('span', { text: '時間停住了，準備好再繼續。' }), K.btn('繼續', function () { setPaused(false); }, { k: 'resume', primary: true, once: false })]);
      api = {
        done: function (result) { finishPlay(result); },
        setHud: function (t) { if (hudTx) hudTx.textContent = t == null ? '' : String(t); },
        say: function (t, tn) { if (sayEl) { sayEl.textContent = t || ''; sayEl.className = 'nk-say' + (tn ? ' ' + tn : ''); } },
        progress: function (v, low) { if (!progEl) return; progEl.style.display = ''; progEl.firstChild.style.width = K.clamp(v, 0, 1) * 100 + '%'; progEl.classList.toggle('low', !!low); },
        beep: function (kind, a, b2) { return K.beep(kind, a, b2); },
        rnd: c.rnd, reduced: reduced, w: availW, h: availH, ctx: c, kit: K,
        on: function (t, type, fn, opt) { var off = G.on(t, type, fn, opt); playOffs.push(off); return off; },
        after: G.after, loop: G.loop, timer: G.timer, clock: clock, paused: function () { return S.paused; }
      };
      try {
        ctl = m.make(c);
        if (!ctl || typeof ctl.mount !== 'function') throw new Error('模式 ' + key + ' 的 make() 沒有回傳 { mount }');
        playEl.appendChild(veil);
        ctl.mount(rootEl, api);
        handle.ctl = ctl; t0 = now();
      } catch (e) {
        warn('小遊戲開不起來：', name, key, e); killCtl(); handle.ctl = null; locked = true; unplay(); S.phase = 'result'; S.res = { ok: false }; S.err = '這個小遊戲現在打不開';
        result({ ok: false, err: S.err }); return;
      }
      G.on(document, 'keydown', onKey);
      G.on(document, 'visibilitychange', function () { if (document.hidden) setPaused(true); });
    }
    function onKey(e) {
      if (S.phase !== 'play' || S.paused || G.asking || locked || !ctl || !ctl.keys || e.altKey || e.ctrlKey || e.metaKey || e.key === 'Escape') return;
      var t = e.target, tn = t && t.tagName;
      if (tn === 'INPUT' || tn === 'TEXTAREA' || tn === 'SELECT') return;
      if ((e.key === 'Enter' || e.key === ' ') && (tn === 'BUTTON' || tn === 'A')) return;
      var k = e.key.length === 1 ? e.key.toLowerCase() : e.key, f = null, r;
      if (typeof ctl.keys === 'function') r = ctl.keys(k, e);
      else { f = ctl.keys[k] || (k === ' ' ? ctl.keys.Space : null); if (typeof f !== 'function') { if (typeof ctl.keys['*'] === 'function') r = ctl.keys['*'](k, e); else return; } else r = f(e); }
      if (r !== false) e.preventDefault();
    }
    function finishPlay(result0) {
      if (S.phase !== 'play' || locked) return; locked = true;
      var used = clock(); G.setPaused(false); S.paused = false;
      killCtl(); G.stopAll(); playOffs.forEach(function (f) { try { f(); } catch (e) {} }); playOffs = [];
      var r0 = isObj(result0) ? result0 : { score: Number(result0) || 0 };
      settle(S.mode, r0, false, used);
    }
    function quick(key) {
      if (locked) return; locked = true;
      var m = def.modes[key], c = mkCtx(key), base = quickBase(c), r0 = { score: base };
      S.mode = key; S.quick = true; S.seed = c.seed; S.level = c.level;
      try { var q = m.make(c); if (q && typeof q.quick === 'function') { var v = q.quick(c, base); if (isObj(v)) { r0 = v; if (r0.score == null) r0.score = base; } else if (typeof v === 'number' && isFinite(v)) r0 = { score: v }; } if (q && typeof q.destroy === 'function') q.destroy(); } catch (e) { warn('quick() 出錯，改用預設分數', e); r0 = { score: base }; }
      r0.score = Math.min(K.clamp(Math.round(Number(r0.score) || 0), 0, 100), 75);
      settle(key, r0, true, 0);
    }

    // —— 唯一的一次結算 ——
    function settle(key, r0, isQuick, usedMs) {
      var m = def.modes[key], c = mkCtx(key), sn = c.snap, score = K.clamp(Math.round(Number(r0.score) || 0), 0, 100);
      S.phase = 'result'; S.score = score; unplay();
      if (S.settled) return;
      var from = String(def.title || name).slice(0, 24);
      var built = R.buildFx({ mode: m, over: over, ctx: c, score: score, quick: isQuick, level: S.level, result: r0, reward: o.reward, tiers: o.tiers, from: from, modeKey: key });
      var items = arr(r0.item).filter(function (it) { return it && it.id; }).slice(0, 4), prods = [];
      items.forEach(function (it) { if (isObj(it.def) && !it.unique) { var p = R.productOf(it.id, it.def, sn.day); regProduct(p); prods.push(p); } });
      var fx = built.fx, ck = can(H, fx);
      if (!ck.ok) { S.err = ck.err || '沒辦法結算'; S.res = { ok: false }; emit(false, score, null); result({ ok: false, err: S.err }); return; }
      S.applies++;
      var ap = applyFx(H, fx, String(o.memo || ((def.title || name) + '・' + (m.n || key))).slice(0, 40));
      if (!ap || !ap.ok) { S.err = (ap && ap.err) || '沒辦法結算'; S.res = { ok: false }; emit(false, score, null); result({ ok: false, err: S.err }); return; }
      S.settled++; S.fx = cp(fx);
      // 結算成功之後：最佳紀錄、自訂成品、作品、圖鑑、計數（這些不會再動到數值）
      var d = readData(), rc = R.record(d, name, key, score, isQuick, sn.day), sn2 = snapNow();
      prods.forEach(function (p) { R.remember(d, p, sn2.inv || {}); });
      writeData(d);
      var L = W.NeonLib, workId = null, workName = '', notes = [];
      if (isObj(r0.work) && r0.work.kind) {
        workName = String(r0.work.n || m.n || '作品').slice(0, 24);
        if (L && L.works && typeof L.works.add === 'function') {
          try { workId = L.works.add(String(r0.work.kind), { n: workName, data: r0.work.data == null ? null : r0.work.data, score: score, where: String(o.where || sn.locName || '') }) || null; } catch (e) { warn('作品沒存成', e); workId = null; }
          notes.push(workId ? '作品「' + workName + '」已經收進作品集。' : '作品集放不下了，這件作品沒有留下來（' + String((L.works.err) || '這一類已經滿了') + '）。');
        } else notes.push('作品集還在開發中，這件作品這次沒有留下來。');
      }
      arr(r0.coll).forEach(function (cl) { if (!isObj(cl) || !cl.id || !L || !L.coll || typeof L.coll.add !== 'function') return; try { if (L.coll.add(String(cl.id), { n: cl.n, cat: cl.cat, rare: cl.rare, from: cl.from || from, story: cl.story })) notes.push('圖鑑新增：' + String(cl.n || cl.id)); } catch (e) { warn('圖鑑沒加成', e); } });
      try { if (L && L.stat && typeof L.stat.inc === 'function') { L.stat.inc('mini.plays', 1); L.stat.inc('mini.' + name + '.' + key, 1); } } catch (e) {}
      var prodId = items.length ? String(items[0].id) : null, prodName = items.length ? String(items[0].name || (items[0].def && items[0].def.n) || nameOf(items[0].id) || '') : '';
      S.res = { ok: true, score: score, mode: key, work: workId, id: prodId, n: prodName || workName || String(m.n || key), name: name, quick: isQuick, level: S.level, grade: R.grade(score).k, ms: Math.round(usedMs || 0) };
      if (isObj(r0.out)) S.res.out = cp(r0.out);
      emit(true, score, workId);
      if (!o.quiet) { try { H.log((isQuick ? '你快速完成了「' : '你完成了「') + String(m.n || key) + '」，' + score + ' 分。', 'act'); } catch (e) {} }
      K.beep(score >= 55 ? 'win' : 'ok');
      result({ ok: true, score: score, quick: isQuick, text: r0.text ? String(r0.text) : '', parts: Array.isArray(r0.parts) ? r0.parts : null, lines: R.fxLines(fx, nameOf), best: rc.best, isBest: rc.isBest && rc.plays > 1, notes: notes, workId: workId, workName: workName });
    }
    function emit(ok, score, work) { var Wd = W.NeonWorld; if (!Wd || typeof Wd.emit !== 'function') return; try { Wd.emit('mini', { name: name, mode: S.mode, score: score, ok: !!ok, work: work || null }); } catch (e) { warn(e); } }
    function result(r) {
      h.clear(); h.setTitle(r.ok ? '完成！' : '沒有結算', r.ok ? (def.modes[S.mode].n || '') : '');
      var card = K.finish({ body: h.body, ok: r.ok, score: r.score, quick: r.quick, err: r.err, text: r.text, parts: r.parts, lines: r.lines, best: r.best, isBest: r.isBest, notes: r.notes });
      card.setAttribute('data-fx', JSON.stringify(S.fx || {})); card.setAttribute('data-mode', S.mode); card.setAttribute('data-quick', String(!!r.quick));
      var L = W.NeonLib;
      if (r.ok && r.workId && L && L.works && typeof L.works.rename === 'function') {
        var inp = el('input', { type: 'text', maxlength: '24', value: r.workName, 'aria-label': '作品名稱', 'data-k': 'work-name' });
        var sv = K.btn('改名', function () { var v = String(inp.value || '').trim().slice(0, 24); if (!v) { inp.value = r.workName; return; } try { L.works.rename(r.workId, v); r.workName = v; S.res.n = v; sv.textContent = '已改名'; } catch (e) { warn(e); } }, { k: 'work-rename', once: false });
        card.appendChild(K.sec('幫作品取個名字')); card.appendChild(el('div', { class: 'nk-name' }, [inp, sv]));
      }
      h.foot([K.btn(r.ok ? '完成' : '離開', function () { G.close(); }, { k: 'done', primary: true })]);
      try { h.body.scrollTop = 0; } catch (e) {}
    }

    if (want && def.modes[want]) intro(want); else if (keys.length === 1) intro(keys[0]); else pick();
    return handle;
  };

  // 檢查一份 def 有沒有寫錯（回傳問題清單；define 時會印在主控台，測試也會檢查）
  K.lint = function (name, def) {
    var out = []; def = def || (NM[name] && NM[name].def);
    if (!/^[a-z][a-z0-9]{0,15}$/.test(String(name)) || RESERVED[name]) out.push('名稱要是小寫英數（最多 16 字）：' + name);
    if (!def || !isObj(def.modes) || !Object.keys(def.modes).length) { out.push('沒有 modes'); return out; }
    if (!def.title) out.push('沒有 title');
    Object.keys(def.modes).forEach(function (k) {
      var m = def.modes[k], p = k + '：';
      if (!/^[a-z][a-z0-9_]{0,23}$/.test(k)) out.push(p + '模式鍵要是小寫英數');
      if (!isObj(m)) { out.push(p + '不是物件'); return; }
      if (!m.n) out.push(p + '沒有名稱 n');
      if (typeof m.make !== 'function') out.push(p + '沒有 make(ctx)');
      if (!arr(m.how).length) out.push(p + '沒有玩法說明 how');
      if (m.min != null && !(m.min >= 0 && m.min <= 240 && Math.round(m.min) === m.min)) out.push(p + 'min 要是 0–240 的整數');
      if (m.ap != null && !(m.ap >= 0 && m.ap <= 3 && Math.round(m.ap) === m.ap)) out.push(p + 'ap 要是 0–3 的整數');
      if (m.skill && !Object.keys(R.skillKeys(m.skill)).length) out.push(p + 'skill 不是 12 種技能之一');
      if (m.tiers != null && (!Array.isArray(m.tiers) || m.tiers.some(function (t) { return !Array.isArray(t) || typeof t[0] !== 'number' || !isObj(t[1]) || R.fxErr(t[1]); }))) out.push(p + 'tiers 格式要是 [[分數, fx], …]，fx 要在單次上限內');
      if (typeof m.cost !== 'function') { var e = R.fxErr(R.costFx(m)); if (e) out.push(p + '花費超出單次上限（' + e + '）'); }
    });
    return out;
  };
  // 登記一個小遊戲：NeonMini[name] = { v, title, modes: { 鍵: { n, sub, icon, min, ap, skill } }, open(o), R, def }
  K.define = function (name, def) {
    var probs = K.lint(name, def); probs.forEach(function (p) { warn(name + ' 的設定有問題：' + p); });
    if (!def || !isObj(def.modes) || RESERVED[name]) return null;
    var modes = {};
    Object.keys(def.modes).forEach(function (k) { var m = def.modes[k] || {}; modes[k] = { n: m.n || k, sub: m.sub || '', icon: m.icon || def.icon || '', min: m.min || 0, ap: m.ap || 0, skill: m.skill || null, levels: m.levels || 0 }; });
    NM[name] = { v: 1, title: def.title || name, modes: modes, open: function (o) { return K.run(name, def, o); }, R: def.R || {}, def: def };
    return NM[name];
  };

  // 「mini2」模組：讀檔、開新人生時把玩家做過的自訂成品重新登記到物品目錄
  K.mod = {
    id: 'mini2',
    init: function (H) { K.H = H; try { K.restore(); } catch (e) { warn(e); } },
    on: function (type) { if (type === 'load' || type === 'life') { try { K.restore(); } catch (e) {} } return false; }
  };
  (W.NeonMods = W.NeonMods || []).push(K.mod);
  if (W.NeonHost && W.NeonHost.register) W.NeonHost.register(K.mod);
})();
