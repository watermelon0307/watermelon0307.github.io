/* 新霓市・規則測試用的「假本體」——不用瀏覽器（Node vm），給 tools/neon-test/rules/*.test.js 用
 *
 *   const fake = require('./fakehost.js');            // 測試檔裡是 t.fake
 *   const w = fake.makeWorld({ coin: 500, dist: 'core', loc: 1, age: 24, skills: { cook: 5 } });
 *   w.load('os/neon/world.js'); w.load('os/neon/lib.js');   // 照順序把 repo 裡的檔案跑進這個假 window
 *   w.W.pay(120, '午餐', { food: 30 });                    // w.W＝window.NeonWorld、w.H＝window.NeonHost、w.state＝本體狀態（可直接改）
 *   w.fire('tick'); w.nextDay(); const w2 = w.reload();    // 送本體事件、睡到隔天、模擬重新整理（同一份存檔、全新的 window）
 *
 * 假 window 裡有：真的 NeonCatalog（os/neon/catalog.js）、真的 NeonUI（os/neon/ui.js，接在一棵假的 DOM 上——
 * 全域沒有 document，所以「檔案頂層不能碰 document」照樣測得到）、NeonHost（規則照 os/NeonCity.dc.html 的
 * hostCheck／hostApply／hostSnap 抄的：單次上限、全有或全無、夾值、24:00、背包與旗標上限）。
 * 每一筆成功的 H.apply 都會送一次 'apply' 事件（資料 { src, fx }；模組在處理時又結算的不再通知），跟本體一樣。
 * 跟真的本體不一樣的地方：沒有畫面與動畫；H.travel／H.sleep 立刻生效（arrive／day 事件在下一個微任務送出，
 * 用 await w.flush() 等它）；snap.date 跟本體一樣跟著 NeonWorld.cal 走（還沒載 world.js 時用 date 選項，預設 2026/12/12）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '../..');

// ---------- 本體的資料表（跟 os/NeonCity.dc.html 一樣；world.test.js 會拿真的檔案對一次） ----------
const DIST = [
  { k: 'core', n: '霓虹中心', s: '霓虹中心', en: 'NEON CENTRAL', a: '#7FB2FF', pos: [320, 312], locs: [['霓虹企業集團', '工作'], ['霓虹國際百貨', '生活'], ['雲端餐廳', '約會'], ['Sky Garden', '娛樂'], ['霓光設計館', '工作'], ['空橋咖啡', '生活'], ['頂樓天台', '隱藏']] },
  { k: 'alley', n: '舊巷市集', s: '舊巷', en: 'OLD LANE', a: '#E8B98A', pos: [186, 352], locs: [['舊巷夜市', '生活'], ['二手服裝店', '生活'], ['薄荷咖啡館', '工作'], ['轉角冰室', '約會'], ['毛茸茸寵物屋', '生活'], ['外送站', '工作'], ['生活診所', '生活']] },
  { k: 'academy', n: '瀾核', s: '瀾核', en: 'LAN CORE', a: '#5BD3EA', pos: [262, 190], locs: [['新霓科技大學', '學習'], ['記憶檔案館', '學習'], ['瀾核科技總部', '工作'], ['ZERO 仿生實驗室', '工作'], ['全息設計中心', '娛樂'], ['虛擬現實體驗館', '娛樂'], ['天穹觀測站', '隱藏']] },
  { k: 'port', n: '星港', s: '星港', en: 'STAR HARBOR', a: '#B798F0', pos: [446, 236], locs: [['星港劇院', '娛樂'], ['霓虹之星選秀館', '娛樂'], ['星港演唱會場', '娛樂'], ['Aurora 錄音室', '工作'], ['時尚秀場', '娛樂'], ['STARLIGHT 經紀公司', '工作'], ['藝人休息室', '隱藏']] },
  { k: 'green', n: '地下灰線', s: '灰線', en: 'GREY LINE', a: '#9A86C4', pos: [288, 452], locs: [['灰線舊車站', '隱藏'], ['午夜古董店', '生活'], ['無名書庫', '學習'], ['舊時光遊戲廳', '娛樂'], ['灰線電台', '娛樂'], ['謎語咖啡館', '約會'], ['鏡像迷宮', '隱藏']] },
  { k: 'sea', n: '海堤', s: '海堤', en: 'SEASIDE', a: '#8ACBDD', pos: [474, 398], locs: [['海月沙灘', '約會'], ['新霓水族館', '約會'], ['星海天文台', '約會'], ['浪花文創市集', '生活'], ['海堤度假酒店', '工作'], ['月光摩天輪', '約會'], ['海堤植物園', '生活']] }
];
const HOMES = [['attic', '舊巷閣樓', 'alley'], ['green', '青禾公寓', 'alley'], ['core', '天際高級公寓', 'core']];
const SKILLS = [['cook', '料理'], ['paint', '繪畫'], ['music', '音樂'], ['dance', '舞蹈'], ['act', '演技'], ['code', '程式'], ['biz', '商業'], ['photo', '攝影'], ['lang', '語言'], ['garden', '園藝'], ['design', '設計'], ['craft', '手作']];
const ATTRS = [['cha', '魅力'], ['int', '智力'], ['phy', '體能'], ['eq', '情商'], ['cre', '創意'], ['fin', '財商'], ['hp', '健康']];
const TAS = [['yan', '沈硯'], ['bai', '江逾白'], ['zhou', '顧聞舟']];
const WEATHER = [['clear', '晴', 35], ['rain', '雨', 22], ['fog', '霧', 14], ['storm', '雷雨', 9], ['neon', '霓虹夜', 20]];
const OUTFIT = ['光纖夾克', '連帽衫', '西裝', '學院制服', '街頭風', '針織毛衣', '白袍'];
const FX_KEYS = ['coin', 'en', 'food', 'mood', 'fans', 'clues', 'ap', 'min', 'attr', 'ta', 'rep', 'flags', 'items', 'itemsDel', 'inv', 'skill'];
const SAVE_KEYS = ['av', 'attr', 'me', 'day', 'min', 'ap', 'coin', 'en', 'food', 'mood', 'fans', 'clues', 'wx', 'dist', 'loc', 'home', 'ta', 'taMet', 'job', 'biz', 'ent', 'visited', 'today', 'ext', 'rep', 'flags', 'items', 'inv', 'skill'];

const cp = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const prng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hhmm = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const isNight = (min) => { const h = (min / 60) % 24; return h >= 19 || h < 5; };
const skillLv = (xp) => Math.max(1, Math.min(100, 1 + Math.floor(Math.sqrt(Math.max(0, xp || 0) / 12))));
const wxOf = (day) => { const R = prng(hash('wx' + day)), t = R() * 100; let acc = 0, out = 'clear'; WEATHER.forEach((w) => { if (t >= acc) out = w[0]; acc += w[2]; }); return day === 1 ? 'clear' : out; };
const wxN = (k) => (WEATHER.find((w) => w[0] === k) || WEATHER[0])[1];
const distOf = (k) => DIST.find((d) => d.k === k) || DIST[1];
const travelMin = (a, b) => { if (a === b) return 20; const A = distOf(a).pos, B = distOf(b).pos; return 30 + Math.round(Math.hypot(A[0] - B[0], A[1] - B[1]) / 12) * 5; };

// ---------- 規則檢查：照 hostCheck 抄的。limitsOnly＝只看格式與單次上限，不看目前狀態（給 fxErr 用） ----------
function hostCheck(s, fx, o) {
  const lim = !!(o && o.limitsOnly), name = (o && o.name) || ((k) => k);
  const bad = (m) => ({ ok: false, err: m }), num = (v) => typeof v === 'number' && isFinite(v), int = (v) => num(v) && Math.round(v) === v;
  fx = fx || {};
  const ks = Object.keys(fx), unk = ks.find((k) => FX_KEYS.indexOf(k) < 0); if (unk) return bad('不認得的變化：' + unk);
  const up = {}, today = cp(s.today || { ap: 0, cin: 0, cout: 0, attr: {}, met: [], acts: 0 });
  if (fx.coin != null) { if (!int(fx.coin) || Math.abs(fx.coin) > 20000) return bad('霓幣變化超出範圍'); if (!lim && s.coin + fx.coin < 0) return bad('霓幣不夠'); }
  for (const k of ['en', 'food', 'mood']) if (fx[k] != null && (!num(fx[k]) || Math.abs(fx[k]) > 40)) return bad('數值變化超出範圍：' + k);
  if (fx.fans != null && (!int(fx.fans) || fx.fans < -5000 || fx.fans > 50000)) return bad('粉絲變化超出範圍');
  if (fx.clues != null && (!int(fx.clues) || fx.clues < 0 || fx.clues > 3)) return bad('線索變化超出範圍');
  if (fx.ap != null) { if (!int(fx.ap) || fx.ap < 0 || fx.ap > 3) return bad('行動力消耗超出範圍'); if (!lim && s.ap < fx.ap) return bad('行動力不夠'); }
  if (fx.min != null) { if (!int(fx.min) || fx.min < 0 || fx.min > 240) return bad('時間超出範圍'); if (!lim && s.min + fx.min > 1440) return bad('太晚了，今天來不及'); }
  if (fx.attr != null) { if (typeof fx.attr !== 'object') return bad('能力格式不對'); for (const k of Object.keys(fx.attr)) { if (!(k in s.attr)) return bad('不認得的能力：' + k); if (!int(fx.attr[k]) || Math.abs(fx.attr[k]) > 3) return bad('能力變化超出範圍'); } }
  if (fx.ta != null) { if (typeof fx.ta !== 'object') return bad('關係格式不對'); for (const k of Object.keys(fx.ta)) { if (!TAS.some((t) => t[0] === k)) return bad('不認得的人：' + k); if (!int(fx.ta[k]) || Math.abs(fx.ta[k]) > 10) return bad('關係變化超出範圍'); } }
  if (fx.rep != null) { if (typeof fx.rep !== 'object') return bad('聲望格式不對'); for (const k of Object.keys(fx.rep)) { if (!DIST.some((d) => d.k === k)) return bad('不認得的地區：' + k); if (!int(fx.rep[k]) || Math.abs(fx.rep[k]) > 10) return bad('聲望變化超出範圍'); } }
  const FK = /^[a-z][a-z0-9_.:-]{0,47}$/i, IK = /^[a-z0-9][a-z0-9_.:-]{0,47}$/i;
  if (fx.flags != null) { if (typeof fx.flags !== 'object') return bad('旗標格式不對'); for (const k of Object.keys(fx.flags)) { const v = fx.flags[k]; if (!FK.test(k)) return bad('旗標名稱不對：' + k); if (!(v === null || typeof v === 'boolean' || num(v) || (typeof v === 'string' && v.length <= 40))) return bad('旗標的值不對：' + k); } }
  if (fx.items != null) { if (!Array.isArray(fx.items) || fx.items.length > 5) return bad('物品格式不對'); for (const it of fx.items) if (!it || !IK.test(String(it.id || '')) || !it.n || String(it.n).length > 24) return bad('物品資料不對'); }
  if (fx.itemsDel != null && (!Array.isArray(fx.itemsDel) || fx.itemsDel.some((x) => !IK.test(String(x))))) return bad('物品格式不對');
  if (fx.skill != null) { if (typeof fx.skill !== 'object' || Array.isArray(fx.skill)) return bad('技能格式不對'); for (const k of Object.keys(fx.skill)) { if (!SKILLS.some((x) => x[0] === k)) return bad('不認得的技能：' + k); if (!int(fx.skill[k]) || fx.skill[k] < 0 || fx.skill[k] > 60) return bad('技能經驗超出範圍'); } }
  if (fx.inv != null) {
    if (typeof fx.inv !== 'object' || Array.isArray(fx.inv)) return bad('背包格式不對');
    const iv = s.inv || {}, ks2 = Object.keys(fx.inv); if (ks2.length > 12) return bad('一次改太多樣東西');
    for (const k of ks2) { const d = fx.inv[k]; if (!IK.test(k)) return bad('物品代號不對：' + k); if (!int(d) || Math.abs(d) > 30) return bad('物品數量超出範圍'); if (lim) continue; if ((iv[k] || 0) + d < 0) return bad('缺少材料：' + (name(k) || k)); if ((iv[k] || 0) + d > 999) return bad('放不下了'); }
  }
  if (lim) return { ok: true, up: {} };
  // —— 全部合格，組出要套用的狀態 ——
  const mins = fx.min || 0, st = applyStats(s, { en: fx.en || 0, food: fx.food || 0, mood: fx.mood || 0 }, mins);
  if (mins || fx.en || fx.food || fx.mood) { up.en = st.en; up.food = st.food; up.mood = st.mood; }
  if (mins) up.min = s.min + mins;
  if (fx.coin) { up.coin = s.coin + fx.coin; if (fx.coin > 0) today.cin += fx.coin; else today.cout -= fx.coin; }
  if (fx.fans) up.fans = Math.max(0, s.fans + fx.fans);
  if (fx.clues) up.clues = (s.clues || 0) + fx.clues;
  if (fx.ap) { up.ap = s.ap - fx.ap; today.ap += fx.ap; }
  if (fx.attr && Object.keys(fx.attr).length) { const a = Object.assign({}, s.attr); Object.keys(fx.attr).forEach((k) => { const d = fx.attr[k]; if (!d) return; a[k] = cl(a[k] + d, 0, 99); today.attr[k] = (today.attr[k] || 0) + d; }); up.attr = a; }
  if (fx.ta && Object.keys(fx.ta).length) { const t = Object.assign({}, s.ta); Object.keys(fx.ta).forEach((k) => { t[k] = cl((t[k] || 0) + fx.ta[k], 0, 1000); }); up.ta = t; }
  if (fx.rep && Object.keys(fx.rep).length) { const r = Object.assign({}, s.rep); Object.keys(fx.rep).forEach((k) => { const d = fx.rep[k]; if (!d) return; r[k] = cl((r[k] || 0) + d, 0, 100); }); up.rep = r; }
  if (fx.flags && Object.keys(fx.flags).length) { const f = Object.assign({}, s.flags); Object.keys(fx.flags).forEach((k) => { if (fx.flags[k] === null) delete f[k]; else f[k] = fx.flags[k]; }); if (Object.keys(f).length > 600) return bad('旗標太多了'); up.flags = f; }
  if ((fx.items && fx.items.length) || (fx.itemsDel && fx.itemsDel.length)) {
    let it = (s.items || []).slice(); const del = fx.itemsDel || [];
    if (del.length) it = it.filter((x) => del.indexOf(x.id) < 0);
    (fx.items || []).forEach((x) => { if (it.some((y) => y.id === x.id)) return; it.push({ id: String(x.id), n: String(x.n).slice(0, 24), cat: String(x.cat || '收藏').slice(0, 8), from: String(x.from || '').slice(0, 24), note: String(x.note || '').slice(0, 140), rare: String(x.rare || '').slice(0, 8), day: s.day, back: int(x.back) ? x.back : 0 }); });
    if (it.length > 300) return bad('收藏已經滿了');
    up.items = it;
  }
  if (fx.inv && Object.keys(fx.inv).length) { const iv = Object.assign({}, s.inv); Object.keys(fx.inv).forEach((k) => { const d = fx.inv[k]; if (!d) return; const v = (iv[k] || 0) + d; if (v > 0) iv[k] = v; else delete iv[k]; }); if (Object.keys(iv).length > 400) return bad('背包滿了'); up.inv = iv; }
  if (fx.skill && Object.keys(fx.skill).length) { const sk = Object.assign({}, s.skill); Object.keys(fx.skill).forEach((k) => { const d = fx.skill[k]; if (!d) return; sk[k] = Math.min(120000, (sk[k] || 0) + d); }); up.skill = sk; }
  up.today = today;
  return { ok: true, up };
}
// 時間經過的消耗（每小時 精力 −3、飽食 −4.5；夜貓子晚上精力只扣一半；太餓心情也會掉），再加上這次的變化，夾在 0–100
function applyStats(s, fx, mins) {
  const out = { en: s.en, food: s.food, mood: s.mood };
  const hrs = (mins || 0) / 60, owl = s.me.talent === 'owl' && isNight(s.min);
  out.en = cl(out.en - hrs * (owl ? 1.5 : 3), 0, 100); out.food = cl(out.food - hrs * 4.5, 0, 100);
  if (out.food < 15) out.mood = cl(out.mood - hrs * 3, 0, 100);
  Object.keys(fx || {}).forEach((k) => { if (k in out) out[k] = cl(out[k] + fx[k], 0, 100); });
  return out;
}
const LIMIT_STATE = { attr: { cha: 0, int: 0, phy: 0, eq: 0, cre: 0, fin: 0, hp: 0 } };
// 只檢查格式與單次上限：合格回傳 ''，不合格回傳原因（跟本體的錯誤文字一樣）
function fxErr(fx) { const r = hostCheck(LIMIT_STATE, fx, { limitsOnly: true }); return r.ok ? '' : r.err; }

// ---------- 假的 DOM（只給 NeonUI 用；全域沒有 document） ----------
function camel(k) { return k.replace(/-([a-z])/g, (m, c) => c.toUpperCase()); }
function parseSel(sel) {
  // 支援：tag、#id、.class、[attr]、[attr="v"] 的組合；空白＝後代；逗號＝或
  return String(sel).split(',').map((part) => part.trim().split(/\s+/).map((c) => {
    const o = { tag: '', id: '', cls: [], attrs: [] };
    c.replace(/\[([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g, (m, k, a, b, d) => { o.attrs.push([k, a != null ? a : b != null ? b : d != null ? d : null]); return ''; })
      .replace(/([#.]?)([\w-]+|\*)/g, (m, p, v) => { if (p === '#') o.id = v; else if (p === '.') o.cls.push(v); else if (v !== '*') o.tag = v.toLowerCase(); return ''; });
    return o;
  }));
}
class TextNode {
  constructor(t) { this.nodeType = 3; this.textContent = String(t); this.parentNode = null; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
}
class El {
  constructor(tag, doc) {
    this.nodeType = 1; this.tag = String(tag).toLowerCase(); this.tagName = this.tag.toUpperCase(); this.ownerDocument = doc;
    this.childNodes = []; this.parentNode = null; this.attrs = {}; this.style = {}; this.dataset = {}; this._on = {};
    this._text = ''; this._html = ''; this.className = ''; this.id = ''; this.disabled = false; this.value = ''; this.scrollTop = 0; this.type = '';
  }
  get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get parentElement() { return this.parentNode; }
  get textContent() { return this.childNodes.length ? this.childNodes.map((c) => c.textContent).join('') : (this._text || this._html.replace(/<[^>]*>/g, '')); }
  set textContent(v) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; this._html = ''; this._text = v == null ? '' : String(v); }
  get innerText() { return this.textContent; }
  set innerText(v) { this.textContent = v; }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this.textContent = ''; this._html = String(v); }
  get classList() {
    const e = this, list = () => e.className.split(/\s+/).filter(Boolean);
    return { contains: (c) => list().indexOf(c) >= 0, add: (...c) => { const l = list(); c.forEach((x) => { if (l.indexOf(x) < 0) l.push(x); }); e.className = l.join(' '); }, remove: (...c) => { e.className = list().filter((x) => c.indexOf(x) < 0).join(' '); }, toggle: (c, on) => { const has = list().indexOf(c) >= 0, want = on == null ? !has : !!on; if (want && !has) e.className = list().concat([c]).join(' '); if (!want && has) e.className = list().filter((x) => x !== c).join(' '); return want; } };
  }
  setAttribute(k, v) { v = String(v); this.attrs[k] = v; if (k === 'class') this.className = v; else if (k === 'id') this.id = v; else if (k === 'value') this.value = v; else if (k === 'type') this.type = v; else if (k === 'disabled') this.disabled = true; else if (k.indexOf('data-') === 0) this.dataset[camel(k.slice(5))] = v; }
  getAttribute(k) { if (k === 'class') return this.className || null; if (k === 'id') return this.id || null; return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return this.getAttribute(k) != null; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'disabled') this.disabled = false; if (k === 'class') this.className = ''; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.childNodes.push(c); return c; }
  insertBefore(c, ref) { if (c.parentNode) c.parentNode.removeChild(c); const i = ref ? this.childNodes.indexOf(ref) : -1; c.parentNode = this; if (i < 0) this.childNodes.push(c); else this.childNodes.splice(i, 0, c); return c; }
  removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) { this.childNodes.splice(i, 1); c.parentNode = null; } return c; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  contains(n) { for (let p = n; p; p = p.parentNode) if (p === this) return true; return false; }
  addEventListener(t, f) { (this._on[t] = this._on[t] || []).push(f); }
  removeEventListener(t, f) { const a = this._on[t] || [], i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
  dispatchEvent(ev) { ev.target = ev.target || this; let stop = false; ev.stopPropagation = () => { stop = true; }; ev.preventDefault = ev.preventDefault || (() => {}); for (let p = this; p && !stop; p = p.parentNode) { ev.currentTarget = p; ((p._on && p._on[ev.type]) || []).slice().forEach((f) => f(ev)); } return true; }
  // 模擬點一下：跟瀏覽器一樣，disabled 的按鈕點了沒反應
  click() { if (this.disabled) return false; this.dispatchEvent({ type: 'click', target: this }); return true; }
  focus() { this.ownerDocument.activeElement = this; }
  blur() {}
  scrollIntoView() {}
  getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; }
  _is(c) {
    if (c.tag && c.tag !== this.tag) return false; if (c.id && c.id !== this.id) return false;
    const cls = this.className.split(/\s+/); if (c.cls.some((x) => cls.indexOf(x) < 0)) return false;
    return c.attrs.every(([k, v]) => { if (k === 'disabled') return this.disabled; const a = this.getAttribute(k); return a != null && (v == null || a === v); });
  }
  matches(sel) { return parseSel(sel).some((chain) => { if (!this._is(chain[chain.length - 1])) return false; let p = this.parentNode; for (let i = chain.length - 2; i >= 0; i--) { while (p && !(p.nodeType === 1 && p._is(chain[i]))) p = p.parentNode; if (!p) return false; p = p.parentNode; } return true; }); }
  closest(sel) { for (let p = this; p; p = p.parentNode) if (p.nodeType === 1 && p.matches(sel)) return p; return null; }
  querySelectorAll(sel) { const out = []; const walk = (n) => n.childNodes.forEach((c) => { if (c.nodeType !== 1) return; if (c.matches(sel)) out.push(c); walk(c); }); walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function makeDoc() {
  const doc = { activeElement: null, _on: {} };
  doc.createElement = (tag) => new El(tag, doc);
  doc.createTextNode = (t) => new TextNode(t);
  doc.documentElement = new El('html', doc); doc.head = new El('head', doc); doc.body = new El('body', doc);
  doc.documentElement.appendChild(doc.head); doc.documentElement.appendChild(doc.body);
  doc.getElementById = (id) => doc.documentElement.querySelectorAll('*').find((e) => e.id === id) || null;
  doc.querySelectorAll = (sel) => doc.documentElement.querySelectorAll(sel);
  doc.querySelector = (sel) => doc.documentElement.querySelector(sel);
  doc.addEventListener = (t, f) => { (doc._on[t] = doc._on[t] || []).push(f); };
  doc.removeEventListener = (t, f) => { const a = doc._on[t] || [], i = a.indexOf(f); if (i >= 0) a.splice(i, 1); };
  return doc;
}

// ---------- 做一個世界 ----------
function makeWorld(o) {
  o = o || {};
  const out = { opts: o, warns: [], errors: [], prints: [], logs: [], toasts: [], feeds: [], applied: [], refreshed: 0, files: [] };
  const say = (k) => (...a) => { const t = a.map((x) => (x && typeof x === 'object' && typeof x.message === 'string' && typeof x.stack === 'string' ? x.stack : typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch (e) { return String(x); } })())).join(' '); (k === 'warn' ? out.warns : k === 'error' ? out.errors : out.prints).push(t); if (o.verbose) console[k]('    [vm ' + k + ']', t); };
  const con = { log: say('log'), info: say('log'), debug: say('log'), warn: say('warn'), error: say('error') };
  const win = { console: con, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask };
  win.window = win; win.self = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  const VJ = vm.runInContext('JSON', ctx);
  const toVm = (v) => (v === undefined ? undefined : VJ.parse(JSON.stringify(v)));   // 交進 vm 的資料都做成 vm 裡的物件（跟瀏覽器一樣同一個世界）
  const run = (rel) => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });

  // NeonWorld 的測試接縫：W.load 從硬碟讀 os/neon/ 底下的檔案（不存在就失敗）；boot 預設關掉，只載測試自己指定的檔案
  const lazy = [], ran = {};
  const cfg = { load: (p) => { const rel = 'os/neon/' + p; if (ran[rel]) return true; if (o.packs === false && /^w\//.test(p)) return false;   // packs:false → 不載真的資料包（只測自己登記的）
    if (!fs.existsSync(path.join(ROOT, rel))) return false; ran[rel] = 1; lazy.push(rel); run(rel); return true; } };
  if (o.boot !== true) cfg.boot = Array.isArray(o.boot) ? o.boot.slice() : false;   // boot: true＝照 world.js 的清單全部載（lib、venue、kit、全部系統）
  win.NeonWorldCfg = cfg;

  run('os/neon/catalog.js');
  const doc = makeDoc();
  vm.runInContext('(function (document) {' + fs.readFileSync(path.join(ROOT, 'os/neon/ui.js'), 'utf8') + '\n})', ctx, { filename: 'os/neon/ui.js' })(doc);

  // ---- 本體狀態（預設值跟 startLife 一樣）----
  const homeOf = () => HOMES.find((h) => h[0] === st.home) || HOMES[1];
  const locsOf = (k) => { const L = distOf(k).locs.slice(); if (homeOf()[2] === k) L.push(['我的家', '生活']); return L; };
  const freshToday = () => ({ ap: 0, cin: 0, cout: 0, attr: {}, met: [], acts: 0 });
  const lifeState = () => ({ day: 1, min: 480, ap: 10, coin: 30000, en: 82, food: 70, mood: 62, fans: 0, clues: 0, wx: 'clear', dist: 'alley', loc: 7, home: 'green', virt: '', ta: { yan: 40, bai: 20, zhou: 10 }, taMet: { yan: true, bai: false, zhou: false }, job: 0, biz: '', ent: '', visited: { alley: 1 }, today: freshToday(), skill: {}, ext: {}, rep: {}, flags: {}, items: [], inv: {} });
  const st = Object.assign({ scr: 'city', busy: false, av: { face: 0, skin: 1, eyes: 1, iris: 2, brow: 0, mouth: 0, hb: 0, hf: 0, hc: 0, outfit: 0, acc: 0 }, attr: { cha: 10, int: 10, phy: 10, eq: 10, cre: 10, fin: 10, hp: 10 }, me: { name: '測試市民', pron: '她', origin: 'busker', talent: 'warm', age: 24, gk: 'f', bday: null }, opt: {} }, lifeState());
  function setup(p) {
    if (p.scr) st.scr = p.scr;
    ['day', 'min', 'ap', 'coin', 'en', 'food', 'mood', 'fans', 'clues', 'wx', 'home', 'virt', 'job', 'biz', 'ent'].forEach((k) => { if (p[k] != null) st[k] = p[k]; });
    ['attr', 'me', 'ta', 'taMet', 'visited', 'rep', 'flags', 'inv', 'ext', 'opt', 'av'].forEach((k) => { if (p[k] && typeof p[k] === 'object') Object.assign(st[k], cp(p[k])); });
    if (Array.isArray(p.items)) st.items = cp(p.items).map((x) => Object.assign({ cat: '收藏', from: '', note: '', rare: '', day: st.day, back: 0 }, x));
    if (p.skill) Object.assign(st.skill, cp(p.skill));
    if (p.skills) Object.keys(p.skills).forEach((k) => { const lv = Math.max(1, Math.floor(p.skills[k])); st.skill[k] = 12 * (lv - 1) * (lv - 1); });   // 等級 → 剛好到那一級的經驗值
    if ('age' in p) st.me.age = p.age;      // 年齡跟著這段人生存在 me 裡；null＝沒有年齡（一律當成未成年）
    if (p.gk != null) st.me.gk = p.gk;
    if (p.bday !== undefined) st.me.bday = p.bday;
    if (p.name) st.me.name = p.name;
    if (p.talent) st.me.talent = p.talent;
    if (p.origin) st.me.origin = p.origin;
    if (p.dist != null) { st.dist = p.dist; st.loc = p.loc == null ? 0 : p.loc; st.visited[p.dist] = 1; }
    if (p.loc != null) { if (typeof p.loc === 'string') { const i = locsOf(st.dist).findIndex((L) => L[0] === p.loc); if (i < 0) throw new Error('fakehost：' + st.dist + ' 沒有這個地點：' + p.loc); st.loc = i; } else st.loc = p.loc; }
  }
  setup(o);
  if (o._save) Object.assign(st, cp(o._save));
  const date = o.date || { y: 2026, m: 12, d: 12 };

  function snapRaw() {
    const D = distOf(st.dist), Hm = homeOf(), me = st.me || {}, L = locsOf(st.dist), loc = L[st.loc];
    // 日期與季節跟著遊戲日走（NeonWorld.cal）；世界模組還沒載入時才用固定的日期。市民元年記成 2049 年
    let dt = null, season = '';
    try { const W = win.NeonWorld, c = W && typeof W.cal === 'function' ? W.cal(st.day) : null; if (c && c.m >= 1 && c.m <= 12 && c.d >= 1 && /^(spring|summer|autumn|winter)$/.test(c.season)) { dt = { y: 2048 + (Math.round(c.y) || 1), m: c.m, d: c.d }; season = c.season; } } catch (e) { dt = null; }
    if (!dt) { const mo = date.m; dt = { y: date.y, m: date.m, d: date.d }; season = mo >= 3 && mo <= 5 ? 'spring' : mo >= 6 && mo <= 8 ? 'summer' : mo >= 9 && mo <= 11 ? 'autumn' : 'winter'; }
    return {
      scr: st.scr, day: st.day, min: st.min, hhmm: hhmm(st.min), night: isNight(st.min), ap: st.ap,
      dist: st.dist, distName: D.n, loc: st.loc, locName: st.virt ? '' : (loc ? loc[0] : D.locs[0][0]), locType: st.virt ? '靈網' : (loc ? loc[1] : '生活'), atHome: !st.virt && st.dist === Hm[2] && st.loc === L.length - 1, virt: st.virt || '',
      wx: st.wx, wxName: wxN(st.wx),
      date: dt, season, hubOn: !!st.hubOn, sheet: st.sheet || '',
      coin: st.coin, en: st.en, food: st.food, mood: st.mood, fans: st.fans, clues: st.clues || 0, attr: st.attr,
      me: { name: me.name, pron: me.pron, origin: me.origin, talent: me.talent, age: typeof me.age === 'number' && isFinite(me.age) ? me.age : null, gk: typeof me.gk === 'string' ? me.gk : '', bday: Array.isArray(me.bday) ? me.bday : null },
      home: st.home, homeName: Hm[1], homeDist: Hm[2], ent: st.ent || '', job: st.job, biz: st.biz || '',
      rep: st.rep, flags: st.flags, items: st.items, inv: st.inv, skill: st.skill, av: st.av, visited: st.visited, opt: st.opt,
      tas: TAS.map((t) => ({ k: t[0], n: t[1], aff: st.ta[t[0]] || 0, met: !!(st.taMet || {})[t[0]] }))
    };
  }
  const catName = (k) => (win.NeonCatalog && win.NeonCatalog.name(k)) || k;
  const mods = [];
  const LK = { sys: 1, act: 1, npc: 1, ta: 1, ai: 1 };
  const later = (fn) => Promise.resolve().then(fn).catch((e) => con.warn('[假本體] 事件處理出錯：', e));
  const busy = () => st.scr !== 'city' || !!(st.busy || st.sheet || st.hubOn);
  // 每一筆成功的結算都通知模組一次（'apply'）；模組在處理時又結算的那幾筆不再通知
  let applyDepth = 0;
  const applied = (fx, src) => { if (applyDepth) return; applyDepth = 1; try { fire('apply', { src: String(src || '').slice(0, 80), fx: cp(fx || {}) }); } finally { applyDepth = 0; } };

  const H = {
    v: 1,
    snap: () => toVm(snapRaw()),
    dists: () => toVm(DIST.map((d) => ({ k: d.k, n: d.n, en: d.en, s: d.s, a: d.a, locs: locsOf(d.k).map((L) => ({ n: L[0], type: L[1] })) }))),
    check: (fx) => { const r = hostCheck(st, fx || {}, { name: catName }); return toVm({ ok: r.ok, err: r.err || '' }); },
    apply: (fx, src) => {
      if (st.scr !== 'city') return toVm({ ok: false, err: '還沒進城' });
      const r = hostCheck(st, fx || {}, { name: catName });
      if (!r.ok) { con.warn('[新霓市] 模組的變化被拒絕：', src || '', r.err, fx); return toVm({ ok: false, err: r.err }); }
      Object.assign(st, r.up); out.applied.push({ fx: cp(fx || {}), src: src == null ? '' : String(src) });
      applied(fx, src);
      return toVm({ ok: true });
    },
    log: (txt, k) => { if (st.scr === 'city' && txt) out.logs.push({ k: LK[k] ? k : 'sys', t: String(txt).slice(0, 300) }); },
    toast: (t) => { if (t) out.toasts.push(String(t).slice(0, 80)); },
    feed: (cat, txt, dk) => { if (st.scr === 'city' && txt) out.feeds.push({ cat: String(cat || '城市').slice(0, 6), t: String(txt).slice(0, 200), dk: DIST.some((d) => d.k === dk) ? dk : '' }); },
    ext: (id) => toVm((st.ext || {})[id]),
    setExt: (id, v) => { const k = String(id || '').slice(0, 24); if (!k) return; const s0 = JSON.stringify(v == null ? null : v); if (s0.length > 60000) { con.warn('[新霓市] 模組資料太大，沒存：', k); return; } st.ext = Object.assign({}, st.ext, { [k]: JSON.parse(s0) }); },
    opt: (k) => toVm((st.opt || {})[k]),
    setOpt: (k, v) => { const kk = String(k || '').slice(0, 32); if (!kk) return; st.opt = Object.assign({}, st.opt, { [kk]: cp(v) }); },
    busy,
    // 走過去：跟本體一樣花 1 點行動力與時間；這裡立刻抵達，arrive 事件在下一個微任務送出
    travel: (dk, l, opt) => {
      if (busy() || !DIST.some((d) => d.k === dk) || !locsOf(dk)[l]) return false;
      if (st.dist === dk && st.loc === l && !st.virt) { H.toast('你已經在這裡了'); return false; }
      if (st.ap < 1) { H.toast('今天的行動力用完了，明天再出發吧'); return false; }
      if (locsOf(dk)[l][1] === '隱藏' && !(isNight(st.min) || (st.clues || 0) >= 2)) { H.toast('入口好像只在夜裡出現'); return false; }
      const m = opt && Math.round(opt.mins), mins = m >= 5 && m <= 240 ? m : travelMin(st.dist, dk);
      if (st.min + mins > 1440) { H.toast('太晚了，末班輕軌已經開走'); return false; }
      const s2 = applyStats(st, null, mins), today = cp(st.today); today.ap += 1;
      Object.assign(st, { dist: dk, loc: l, virt: '', ap: st.ap - 1, min: st.min + mins, en: s2.en, food: s2.food, mood: s2.mood, today, visited: Object.assign({}, st.visited, { [dk]: 1 }) });
      later(() => fire('arrive'));
      return true;
    },
    skills: () => toVm(SKILLS.map((x) => { const xp = (st.skill || {})[x[0]] || 0, lv = skillLv(xp); return { k: x[0], n: x[1], xp, lv, next: lv >= 100 ? 0 : 12 * lv * lv - xp }; })),
    avOpts: () => toVm({ hair: Array.from({ length: 22 }, (x, i) => '髮型 ' + (i + 1)), hairColor: Array.from({ length: 8 }, (x, i) => '#' + String(i).repeat(6)), outfit: OUTFIT.slice(), acc: Array.from({ length: 7 }, (x, i) => (i ? '配件 ' + i : '無')) }),
    setAvatar: (p) => {
      if (st.scr !== 'city' || !p || typeof p !== 'object') return toVm({ ok: false, err: '還沒進城' });
      const LIM = { outfit: 7, acc: 7, hb: 22, hf: 22, hc: 8 }, up = {};
      for (const k of Object.keys(p)) { if (!(k in LIM)) return toVm({ ok: false, err: '不能改這個：' + k }); const v = p[k]; if (typeof v !== 'number' || Math.round(v) !== v || v < 0 || v >= LIM[k]) return toVm({ ok: false, err: '沒有這個選項：' + k }); up[k] = v; }
      st.av = Object.assign({}, st.av, up); return toVm({ ok: true });
    },
    // 去睡覺：這裡立刻換日，day 事件在下一個微任務送出。opt.stay === true：睡在目前的地點（醒來不回家）
    sleep: (opt) => { if (st.scr !== 'city' || st.busy) return false; sleepCore(!!(opt && opt.stay === true)); later(() => fire('day')); return true; },
    refresh: () => { out.refreshed++; },
    register: (m) => {
      if (!m || !m.id || m._on) return; m._on = 1; mods.push(m);
      try { if (m.init) m.init(H); } catch (e) { con.warn('[新霓市] 模組啟動失敗：', m.id, e); }
    }
  };

  // 跟本體的 modEmit 一樣：tick／arrive／act 在 NeonUI 有畫面開著時不送；有模組回傳 true 就不再往下送（day／life／load／apply 全部都收得到）
  function fire(type, data) {
    if (!win.NeonHost) return false;
    if ((type === 'tick' || type === 'arrive' || type === 'act') && win.NeonUI && win.NeonUI.isOpen()) return false;
    const snap = H.snap(); let took = false;
    mods.forEach((m) => { if (took && type !== 'day' && type !== 'life' && type !== 'load' && type !== 'apply') return; try { if (m.on && m.on(type, snap, toVm(data || {})) === true) took = true; } catch (e) { con.warn('[新霓市] 模組出錯：', m.id, type, e); } });
    return took;
  }
  function sleepCore(stay) {
    const day = st.day + 1, Hm = homeOf();
    Object.assign(st, { day, min: 450, ap: 10, en: cl(st.en + 58, 0, 100), food: cl(st.food - 16, 0, 100), mood: cl(Math.round(st.mood * 0.6 + 26), 0, 100), wx: wxOf(day), dist: stay ? st.dist : Hm[2], loc: stay ? st.loc : 7, virt: '', today: freshToday() });
  }
  function mount() { if (win.NeonHost) return; win.NeonHost = H; (win.NeonMods || []).slice().forEach(H.register); }
  if (o.host !== 'late') mount();

  // 跟本體一樣的行動列與城市選單（每個模組最多 2 個行動、全部最多 8 個；選單每個模組最多 4 列、全部 16 列）
  function acts() {
    if (st.virt) return [];
    const snap = H.snap(), list = [];
    mods.forEach((m) => { if (!m.acts) return; try { (m.acts(snap) || []).slice(0, 2).forEach((a) => { if (a && a.n && typeof a.run === 'function' && list.length < 8) list.push({ k: 'm:' + m.id + ':' + String(a.k || list.length), n: String(a.n).slice(0, 14), sub: String(a.sub || '').slice(0, 24), run: a.run }); }); } catch (e) { con.warn('[新霓市] 模組出錯：', m.id, 'acts', e); } });
    if (mods.some((m) => typeof m.menu === 'function') && win.NeonUI) list.push({ k: 'm:host:menu', n: '城市選單', sub: '技能、導航、手帳…', run: () => {} });
    return list;
  }
  function menu() {
    const snap = H.snap(), rows = [];
    mods.forEach((m) => { if (typeof m.menu !== 'function') return; try { (m.menu(snap) || []).slice(0, 4).forEach((a) => { if (!a || !a.n || typeof a.run !== 'function' || rows.length >= 16) return; rows.push({ mod: m.id, icon: String(a.icon || '').slice(0, 4), n: String(a.n).slice(0, 14), sub: String(a.sub || '').slice(0, 40), run: a.run }); }); } catch (e) { con.warn('[新霓市] 模組出錯：', m.id, 'menu', e); } });
    return rows;
  }

  // ---- NeonUI 畫面的小幫手（畫面是真的 NeonUI 畫在假 DOM 上）----
  const ui = {
    doc,
    sheets: () => doc.body.querySelectorAll('.nui-sh'),
    top: () => { const a = ui.sheets(); return a[a.length - 1] || null; },
    count: () => ui.sheets().length,
    text: (el) => { const e = el || ui.top(); return e ? e.textContent : ''; },
    title: () => { const e = ui.top(), h = e && e.querySelector('.nui-h'); return h ? h.textContent : ''; },
    buttons: (el) => { const e = el || ui.top(); return e ? e.querySelectorAll('button') : []; },
    rows: (el) => { const e = el || ui.top(); return (e ? e.querySelectorAll('.nui-row') : []).map((r) => { const b = r.querySelector('b'), sp = r.querySelector('.rt span'), rr = r.querySelector('.rr'); return { title: b ? b.textContent : '', sub: sp ? sp.textContent : '', right: rr ? rr.textContent : '', dis: !!r.disabled, el: r }; }); },
    // 點最上層畫面裡第一顆文字含 text 的按鈕（列、按鈕、膠囊都算）；找不到或不能點回傳 false
    click: (text, el) => { const b = ui.buttons(el).find((x) => !x.matches('.nui-x') && x.textContent.indexOf(text) >= 0); return b ? b.click() : false; },
    close: () => { const e = ui.top(), x = e && e.querySelector('.nui-x'); return x ? x.click() : false; },
    closeAll: () => { if (win.NeonUI) win.NeonUI.closeAll(); }
  };

  function load(rel) { if (ran[rel]) return out; ran[rel] = 1; run(rel); out.files.push(rel); return out; }
  function saveData() { const sv = {}; SAVE_KEYS.forEach((k) => { sv[k] = cp(st[k]); }); sv.opt = cp(st.opt); return sv; }
  Object.assign(out, {
    window: win, ctx, H, state: st, ui, mods, lazy, mount, fire, acts, menu, load, saveData,
    loadAll: (list) => { list.forEach(load); return out; },
    flush: () => new Promise((r) => setTimeout(r, 0)),
    // 睡到隔天（規則跟本體的 sleepNow 一樣：07:30 在家醒來、行動力回滿、精力 +58、飽食 −16），然後送 day
    nextDay: (n) => { for (let i = 0; i < (n || 1); i++) { sleepCore(); fire('day'); } return out; },
    // 開始新人生（跟 startLife 一樣把進度清空；opt 與名字、年齡留著），然後送 life。over 可以再指定 coin、dist、age 之類的
    newLife: (over) => { Object.assign(st, lifeState(), { scr: 'city' }); setup(over || {}); fire('life'); return out; },
    // 直接站到某個地點（不花行動力與時間），然後送 arrive
    travel: (dk, l) => { setup({ dist: dk, loc: l == null ? 0 : l }); fire('arrive'); return out; },
    setMin: (m) => { st.min = m; return out; },
    // 模擬重新整理：同一份存檔放進全新的 window，照原本的順序再載一次同樣的檔案，然後送 load
    reload: (o2) => { const w2 = makeWorld(Object.assign({}, o, o2 || {}, { _save: saveData(), files: null, scr: 'city', host: '' })); out.files.forEach((f) => w2.load(f)); w2.fire('load'); return w2; }
  });
  Object.defineProperty(out, 'W', { get: () => win.NeonWorld });   // 載了 world.js 之後才有
  Object.defineProperty(out, 'L', { get: () => win.NeonLib });     // 載了 lib.js 之後才有
  (o.files || []).forEach(load);
  return out;
}

module.exports = { ROOT, makeWorld, fxErr, hostCheck, applyStats, DIST, HOMES, SKILLS, ATTRS, TAS, FX_KEYS, hhmm, isNight, skillLv, wxOf, travelMin };
