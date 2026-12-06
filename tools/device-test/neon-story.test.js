/* 新霓市・互動劇情（os/neon/story.js ＋ os/neon/story-data.js）的資料與規則測試——不用瀏覽器：
   事件 id 不重複、各分類數量夠、每則 2–3 個（門鈴最多 4 個）真的不一樣的選項、效果都在新霓市允許的範圍內、
   物品代碼存在、旗標名稱合法、後續事件真的存在、聲望解鎖與隱藏地點都對得上、沒有戀愛向字詞與簡體字，
   以及規則函式（時段、日期、節慶、設定開關、冷卻、每年一次、安全事件間隔、每日上限、代入文字、未成年保護）的邊界情況。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// 在一個假的 window 裡載入物品目錄、劇情模組、劇情資料（沒有 document，也沒有新霓市本體）
function load() {
  const win = { console, setTimeout, clearTimeout };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(win);
  ['os/neon/catalog.js', 'os/neon/story.js', 'os/neon/story-data.js'].forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
  return win;
}

// 新霓市 H.apply 的限制（docs/neon-city/modules.md）
const FX_KEYS = ['coin', 'en', 'food', 'mood', 'fans', 'clues', 'ap', 'min', 'attr', 'ta', 'rep', 'flags', 'items', 'itemsDel', 'inv'];
const RANGE = { coin: [-20000, 20000], en: [-40, 40], food: [-40, 40], mood: [-40, 40], fans: [-5000, 50000], clues: [0, 3], ap: [0, 3], min: [0, 240] };
const ATTR = ['cha', 'int', 'phy', 'eq', 'cre', 'fin', 'hp'], TA = ['yan', 'bai', 'zhou'], DIST = ['core', 'alley', 'academy', 'port', 'green', 'sea'];
const FLAG_RE = /^[a-z][a-z0-9_.:-]{0,47}$/;
const ROMANCE = ['戀愛', '約會', '曖昧', '心動', '告白', '男朋友', '女朋友', '男友', '女友', '交往', '親吻', '接吻', '擁抱', '愛你', '喜歡你', '暗戀', '情侶', '求婚', '結婚', '臉紅', '吃醋', '撩', '戀人', '愛心'];
const BODY = ['減肥', '體重', '節食', '卡路里', '變瘦', '瘦身', '身材'];

module.exports = async function (t) {
  const W = load();
  const S = W.NeonStory, D = W.NeonStoryData, C = W.NeonCatalog;

  t.section('互動劇情 · 載入');
  t.ok(!!S && !!S.M && S.M.id === 'story', '模組載入，id 是 story');
  t.ok(!!D && Array.isArray(D.events), '劇情資料載入');
  t.ok(Array.isArray(W.NeonMods) && W.NeonMods.indexOf(S.M) >= 0, '模組推進 window.NeonMods');
  t.ok(typeof S.M.on === 'function' && typeof S.M.acts === 'function', '有 on 與 acts');
  const E = D.events, BY = {};
  E.forEach((e) => { BY[e.id] = (BY[e.id] || 0) + 1; });
  const dup = Object.keys(BY).filter((k) => BY[k] > 1);
  t.eq(dup.join(','), '', '事件 id 不重複');
  t.ok(E.length >= 150, '事件總數 ≥ 150（' + E.length + '）');
  const sz = fs.statSync(path.join(ROOT, 'os/neon/story.js')).size;
  t.ok(sz < 150 * 1024, '主程式 story.js 一開始就載入，要小於 150KB（' + Math.round(sz / 1024) + 'KB）；大資料放在 story-data.js 延遲載入');
  t.ok(/story-data\.js/.test(read('os/neon/story.js')) && /createElement\('script'\)/.test(read('os/neon/story.js')), '劇情資料第一次需要時才載入');

  t.section('互動劇情 · 分類數量');
  const cnt = (f) => E.filter(f).length;
  const main = (cat) => E.filter((e) => e.cat === cat && !e.follow);
  S.APT.forEach((k) => t.ok(cnt((e) => e.cat === k) >= 6, '公寓日常「' + S.CAT[k] + '」≥ 6 則（' + cnt((e) => e.cat === k) + '）'));
  t.ok(E.filter((e) => e.cat === 'pet').every((e) => e.when && e.when.pet === true), '寵物日常只在有養寵物時出現');
  t.ok(E.filter((e) => e.cat === 'mate').every((e) => e.when && (e.when.dorm || e.when.lucid)), '隊友故事只在加入 LUCID 後出現');
  t.eq(main('dorm').length, 12, 'LUCID 宿舍事件 12 則');
  t.ok(main('dorm').every((e) => e.choices.every((c) => c.then)), '每則宿舍事件的每個選項都有後續');
  t.ok(E.filter((e) => e.cat === 'dorm').every((e) => e.when && e.when.dorm), '宿舍事件只在加入 LUCID 後出現');
  const who = {};
  E.filter((e) => e.door).forEach((e) => { const k = e.id.split('.')[1]; who[k] = (who[k] || 0) + 1; });
  t.eq(Object.keys(who).length, 11, '門鈴訪客 11 種（' + Object.keys(who).join('、') + '）');
  t.ok(Object.keys(who).every((k) => who[k] >= 2), '每種訪客至少 2 則');
  t.ok(E.filter((e) => e.door).every((e) => e.when.atHome === true), '門鈴事件只在家裡觸發');
  t.ok(E.filter((e) => e.id.indexOf('door.stranger') === 0).every((e) => e.sw), '陌生訪客受安全開關控制');
  const food = E.filter((e) => e.id === 'door.food.1')[0];
  t.eq(food && food.choices.map((c) => c.n.slice(0, 4)).join('／'), '確認配送／請放置於／透過門鈴／聯絡物業', '外賣門鈴照企劃的四個選項');
  t.eq(main('safety').length, 8, '藝人安全事件 8 種');
  t.ok(E.filter((e) => e.cat === 'safety').every((e) => e.safety), '安全事件都標成 safety（受開關、7 天間隔控制）');
  t.ok(main('safety').every((e) => (e.weight || 3) <= 2), '安全事件權重低');
  DIST.forEach((k) => t.ok(cnt((e) => e.cat === k) >= 8, S.CAT[k] + ' ≥ 8 則（' + cnt((e) => e.cat === k) + '）'));
  t.ok(DIST.every((k) => E.filter((e) => e.cat === k).every((e) => e.when.dist === k && e.when.atHome === false)), '地區事件只在該區、而且不在家裡');
  t.ok(cnt((e) => e.cat === 'trans') >= 5, '交通途中 ≥ 5 則');
  t.ok(E.filter((e) => e.cat === 'trans').every((e) => e.when.trans), '交通途中只在抵達時觸發');
  t.eq(cnt((e) => e.cat === 'work' && !e.follow), 10, '職場隨機事件 10 則');
  t.ok(E.filter((e) => e.cat === 'work').every((e) => e.when.locType === '工作'), '職場事件只在工作類地點');
  const plaza = E.filter((e) => e.cat === 'plaza').map((e) => e.when.hours.join('-')).sort().join(',');
  t.eq(plaza, ['12-14', '14-17', '17-20', '20-22', '22-6', '6-9', '9-12'].sort().join(','), '霓虹中心廣場七個時段各一則');
  S.FEST.forEach((f) => t.ok(E.some((e) => e.when && [].concat(e.when.fest || []).indexOf(f.id) >= 0), '節慶「' + f.n + '」有事件'));
  t.eq(S.XMAS.map((x) => x[0]).filter((id) => BY[id]).length, 10, '聖誕節事件鏈 10 步都存在');
  t.ok(E.some((e) => e.id === 'festival.nye' && e.when.dist === 'core'), '12/31 跨年倒數在霓虹中心');

  t.section('互動劇情 · 選項與效果');
  const ids = new Set(E.map((e) => e.id));
  const bad = [];
  const flagOk = (k) => FLAG_RE.test(k) && (/^(story|place|mist|mini)\./.test(k) || S.SHARED_FLAGS.indexOf(k) >= 0);
  const invOk = (id) => !!(C.get(id) || S.INV[id]);
  const chkFx = (fx, where) => {
    Object.keys(fx).forEach((k) => {
      if (FX_KEYS.indexOf(k) < 0) return bad.push(where + ' 不認得的效果 ' + k);
      const v = fx[k];
      if (RANGE[k] && (typeof v !== 'number' || v < RANGE[k][0] || v > RANGE[k][1])) bad.push(where + ' ' + k + ' 超出範圍 ' + v);
      if (k === 'attr') Object.keys(v).forEach((a) => { if (ATTR.indexOf(a) < 0 || Math.abs(v[a]) > 3) bad.push(where + ' attr ' + a); });
      if (k === 'ta') Object.keys(v).forEach((a) => { if (TA.indexOf(a) < 0 || Math.abs(v[a]) > 10) bad.push(where + ' ta ' + a); });
      if (k === 'rep') Object.keys(v).forEach((a) => { if (DIST.indexOf(a) < 0 || Math.abs(v[a]) > 10) bad.push(where + ' rep ' + a); });
      if (k === 'flags') Object.keys(v).forEach((f) => { if (!flagOk(f)) bad.push(where + ' 旗標名稱 ' + f); });
      if (k === 'items') { if (!Array.isArray(v) || v.length > 5) bad.push(where + ' items'); else v.forEach((it) => { if (!it.id || !FLAG_RE.test(it.id.replace(/\{y\}/g, '2026')) || !it.n || it.n.replace(/\{y\}/g, '2026').length > 24) bad.push(where + ' 物品 ' + it.id); }); }
      if (k === 'inv') { const ks = Object.keys(v); if (ks.length > 12) bad.push(where + ' inv 太多'); ks.forEach((i) => { if (!invOk(i)) bad.push(where + ' 物品代碼不存在 ' + i); if (Math.abs(v[i]) > 30) bad.push(where + ' inv 數量 ' + i); }); }
    });
  };
  E.forEach((e) => {
    const n = e.choices.length, max = e.door ? 4 : 3;
    if (n < 2 || n > max) bad.push(e.id + ' 選項數 ' + n);
    if (new Set(e.choices.map((c) => c.n)).size !== n) bad.push(e.id + ' 選項文字重複');
    if (new Set(e.choices.map((c) => JSON.stringify(c.fx) + (c.then ? JSON.stringify(c.then) : '') + (c.flow || '') + JSON.stringify(c.set || {}) + JSON.stringify(c.lucid || {}))).size < 2) bad.push(e.id + ' 選項結果都一樣');
    if (!e.title || !e.text || !e.cat) bad.push(e.id + ' 缺標題或內文');
    e.choices.forEach((c, i) => {
      const w = e.id + '#' + i;
      if (!c.log) bad.push(w + ' 沒有結果文字');
      chkFx(c.fx || {}, w);
      if (c.set) Object.keys(c.set).forEach((f) => { if (!flagOk(f)) bad.push(w + ' set 旗標 ' + f); });
      if (c.alt) { chkFx(c.alt.fx || {}, w + ' alt'); if (!(c.alt.p > 0 && c.alt.p < 1)) bad.push(w + ' alt.p'); }
      if (c.alt && c.alt.then) { const id = typeof c.alt.then === 'string' ? c.alt.then : c.alt.then.id; if (!ids.has(id)) bad.push(w + ' alt 後續不存在 ' + id); }
      if (c.then) { const id = typeof c.then === 'string' ? c.then : c.then.id; if (!ids.has(id)) bad.push(w + ' 後續不存在 ' + id); }
      if (c.flow && !/^(pet|lucid|book|hidden:(garden|zero|museum|award|dream|deepsea|capsule|film|snow|fashion))$/.test(c.flow)) bad.push(w + ' flow ' + c.flow);
      if (c.lucid) Object.keys(c.lucid).forEach((k) => { if (k !== 'all' && !S.LUCID.some((m) => m.k === k)) bad.push(w + ' 隊友 ' + k); });
      if (c.feed && (!Array.isArray(c.feed) || c.feed.length < 2)) bad.push(w + ' feed');
    });
    const wf = e.when || {};
    [].concat(wf.flags ? Object.keys(wf.flags) : [], wf.notFlags || []).forEach((f) => { if (!FLAG_RE.test(f)) bad.push(e.id + ' 條件旗標 ' + f); });
    if (wf.inv) Object.keys(wf.inv).forEach((i) => { if (!invOk(i)) bad.push(e.id + ' 條件物品 ' + i); });
    if (wf.dist) [].concat(wf.dist).forEach((d) => { if (DIST.indexOf(d) < 0) bad.push(e.id + ' 地區 ' + d); });
  });
  t.eq(bad.slice(0, 8).join(' ｜ '), '', '所有選項的效果、旗標、物品、後續都合法');
  const refd = new Set();
  E.forEach((e) => e.choices.forEach((c) => { [c.then, c.alt && c.alt.then].forEach((th) => { if (th) refd.add(typeof th === 'string' ? th : th.id); }); }));
  const orphan = E.filter((e) => e.follow && !refd.has(e.id)).map((e) => e.id);
  t.eq(orphan.join(','), '', '每一則「後續」都有前一則接過來');
  t.ok(E.filter((e) => refd.has(e.id)).every((e) => e.follow), '被當成後續的事件不會自己隨機跳出');
  // PART 13：玩家主動邀約時，NPC 可能婉拒或改期（被婉拒不扣分）
  const INVITE = /(約|邀|一起去)/;
  const declines = [];
  E.forEach((e) => e.choices.forEach((c) => { if (INVITE.test(c.n) && !/^(改天|婉拒)/.test(c.n) && c.alt) declines.push({ e, c }); }));
  t.ok(declines.length >= 6, '邀約類選項至少 6 個有 NPC 婉拒／改期的分支（' + declines.length + '）');
  t.ok(declines.every(({ c }) => !Object.keys(c.alt.fx || {}).some((k) => k === 'coin' || ((typeof c.alt.fx[k] === 'number') && c.alt.fx[k] < 0))), '被婉拒時不扣霓幣、不扣分');
  t.ok(declines.every(({ c }) => !!c.alt.hint), '被婉拒的可能性有提示');
  t.ok(declines.filter(({ c }) => c.alt.then).length >= 5, '至少 5 個改期會真的排出後續事件');

  t.section('互動劇情 · 聲望解鎖與隱藏地點');
  const unl = [];
  Object.keys(S.REP).forEach((k) => S.REP[k].un.forEach((u) => { if (!ids.has(u.ev)) unl.push(u.ev); if (u.hid && !S.HIDDEN.some((h) => h.id === u.hid)) unl.push(u.hid); }));
  t.eq(unl.join(','), '', '每個聲望解鎖都對應到真的事件（與隱藏地點）');
  t.ok(Object.keys(S.REP).every((k) => S.REP[k].un.every((u) => { const e = E.filter((x) => x.id === u.ev)[0]; return e && ((e.when.rep || {})[k] || 0) >= u.r; })), '解鎖事件真的要達到聲望才會出現');
  t.eq(S.HIDDEN.length, 10, '隱藏地點 10 個');
  t.eq(Object.keys(S.REP).sort().join(','), DIST.slice().sort().join(','), '六區聲望，不增不減');
  const zero = S.HIDDEN.filter((h) => h.id === 'zero')[0];
  t.ok(zero && zero.mist && zero.open({ flags: { 'hidden.zero_station': true } }) && !zero.open({ flags: { 'hidden.zero_station': 1 } }), '零號記憶車站只看 flags[hidden.zero_station] === true（場景屬於迷霧事件簿）');
  const hs = (id, s) => S.HIDDEN.filter((h) => h.id === id)[0].open(Object.assign({ flags: {}, rep: {}, items: [], date: { y: 2026, m: 6, d: 1 }, fans: 0 }, s));
  t.ok(hs('garden', { home: 'core' }) && hs('garden', { flags: { 'story.inv_garden': true } }) && !hs('garden', { home: 'alley' }), '空中花園：高級住宅或邀請');
  t.ok(hs('snow', { date: { y: 2026, m: 12, d: 6 } }) && hs('snow', { date: { y: 2027, m: 2, d: 1 } }) && !hs('snow', { date: { y: 2026, m: 3, d: 1 } }), '雪國臨時小鎮：12–2 月');
  const archs = new Set();
  E.forEach((e) => e.choices.forEach((c) => ((c.fx || {}).items || []).forEach((it) => { if (/^story\.arch\./.test(it.id)) archs.add(it.id); })));
  t.ok(archs.size >= 5, '城市歷史檔案至少 5 份拿得到（' + archs.size + ' 份）');
  t.ok(hs('capsule', { items: [1, 2, 3, 4, 5].map((i) => ({ id: 'story.arch.' + i })) }) && !hs('capsule', { items: [1, 2, 3, 4].map((i) => ({ id: 'story.arch.' + i })) }), '舊城時間膠囊：5 份檔案才開');
  t.ok(hs('film', { flags: { 'story.film': 10 }, day: 11 }) && !hs('film', { flags: { 'story.film': 10 }, day: 14 }) && hs('film', { date: { y: 2026, m: 11, d: 3 } }), '天空影城：影展開幕後 3 天內或 11/1–11/10');
  t.ok(E.some((e) => e.choices.some((c) => (c.set || {})['story.film'] === '$day')), '有事件會讓天空影展開幕');

  t.section('互動劇情 · 內容安全');
  const txt = (e) => [e.title, e.text].concat(e.choices.map((c) => c.n + ' ' + c.log + ' ' + ((c.alt && c.alt.log) || ''))).join(' ');
  const rom = E.filter((e) => ROMANCE.some((w) => txt(e).indexOf(w) >= 0)).map((e) => e.id + ':' + ROMANCE.filter((w) => txt(e).indexOf(w) >= 0).join('/'));
  t.eq(rom.join(','), '', '沒有戀愛向或曖昧字詞');
  const body = E.filter((e) => BODY.some((w) => txt(e).indexOf(w) >= 0)).map((e) => e.id);
  t.eq(body.join(','), '', '不把體重、節食、身材當目標');
  t.ok(E.filter((e) => e.cat === 'safety').every((e) => !/(開鎖|撬|破解|偷拍|跟蹤方法|翻牆)/.test(txt(e))), '安全事件不寫入侵方法');
  t.ok(main('safety').every((e) => e.choices.every((c) => (c.fx.fans || 0) <= 0)), '安全事件不會換來粉絲（不把侵犯隱私當成名代價）');
  const home = E.filter((e) => e.id === 'safety.home.3')[0];
  t.ok(home && home.choices.every((c) => (c.fx.mood || 0) > 0), '闖入事件的結尾是被照顧的（心情回升）');
  // 簡體字：用倉庫的 yw-hans.js 對照表（A 繁體 → B 簡體）。B 裡有些字繁體也在用（舍、才、里…），
  // 所以出現在新霓市繁體文件裡的字、以及下面這幾個台灣常用字，不算簡體。
  const hans = read('yw-hans.js');
  const A = (hans.match(/var A = '([^']*)'/) || [])[1] || '', B = (hans.match(/var B = '([^']*)'/) || [])[1] || '';
  const corpus = ['docs/neon-city/gdd-v2.md', 'docs/neon-city/story-spec.md', 'docs/neon-city/modules.md', 'os/NeonCity.dc.html'].map(read).join('');
  const OK_TW = '么栗泛戚沾咽娘恤台';
  const simp = new Set([...B].filter((ch) => A.indexOf(ch) < 0 && corpus.indexOf(ch) < 0 && OK_TW.indexOf(ch) < 0));
  t.ok(['门', '说', '们', '这', '来'].every((ch) => simp.has(ch)), '簡體字偵測有效（门、说、们、这、来 會被抓到）');
  const all = read('os/neon/story.js') + read('os/neon/story-data.js');
  const hit = [...new Set([...all].filter((ch) => simp.has(ch)))];
  t.ok(B.length > 100, '找到簡繁對照表');
  t.eq(hit.join(''), '', '程式與資料裡沒有簡體字');

  t.section('互動劇情 · 規則函式');
  t.ok(S.hourIn(23 * 60, 22, 6) && S.hourIn(5 * 60 + 59, 22, 6) && !S.hourIn(6 * 60, 22, 6) && S.hourIn(9 * 60, 9, 12) && !S.hourIn(12 * 60, 9, 12), '時段：跨午夜、左閉右開');
  t.ok(S.dateIn(1, 2, [12, 20], [1, 5]) && S.dateIn(12, 31, [12, 20], [1, 5]) && !S.dateIn(2, 1, [12, 20], [1, 5]), '日期區間：跨年');
  t.ok(S.festIds({ y: 2026, m: 12, d: 25 }).indexOf('xmas') >= 0 && S.festIds({ y: 2026, m: 12, d: 31 }).join() === 'nye' && S.festIds({ y: 2026, m: 3, d: 1 }).length === 0, '節慶表：聖誕、跨年、平常日');
  t.ok(S.festIds({ y: 2026, m: 12, d: 26 }).indexOf('xmas') >= 0 && S.festIds({ y: 2026, m: 12, d: 27 }).indexOf('xmas') < 0, '聖誕季到 12/26 為止');
  t.ok(!S.adult({ me: { age: 17 } }) && !S.adult({ me: { age: '22' } }) && !S.adult({}) && S.adult({ me: { age: 18 } }), '年齡不是數字或未滿 18 一律當未成年');
  const st0 = S.norm(null);
  t.ok(st0.log.length === 0 && st0.q.length === 0 && st0.sf < -50 && st0.lucid === null, '壞掉的存檔會被整理成空白進度');
  const st1 = S.norm({ log: Array(50).fill([1, '08:00', 'x', 'y', 0]), q: 'bad', seen: [] });
  t.ok(st1.log.length === 30 && Array.isArray(st1.q) && !Array.isArray(st1.seen), '紀錄只留 30 筆、型別錯會修正');
  const base = (o) => Object.assign({ scr: 'city', virt: false, day: 10, min: 600, dist: 'alley', loc: 7, atHome: true, night: false, wx: 'clear', season: 'winter', date: { y: 2026, m: 12, d: 6 }, flags: {}, rep: {}, items: [], inv: {}, fans: 0, coin: 1000, en: 80, me: { name: '測試', age: 22 } }, o || {});
  const ctx = (s, st, opt, type) => S.mkctx(s, st || S.norm({}), type || 'tick', {}, opt || {});
  const evs = (id) => E.filter((e) => e.id === id)[0];
  const sx = evs('safety.call'), sh = evs('safety.home.2'), ng = E.filter((e) => e.neg)[0], dr = evs('door.stranger.1');
  t.ok(!S.gate(sx, ctx(base({ flags: { 'story.lucid': true } }), null, { safety: false }), false), '安全開關關掉：安全事件不出現');
  t.ok(!S.gate(dr, ctx(base(), null, { safety: false }), false) && S.gate(dr, ctx(base(), null, {}), false), '安全開關關掉：陌生訪客門鈴也不出現');
  t.ok(!S.gate(sx, ctx(base(), null, {}), false), '沒加入 LUCID、粉絲不到 5000：安全事件不出現');
  t.ok(S.gate(sx, ctx(base({ fans: 5000 }), null, {}), false), '粉絲 5000：安全事件可能出現');
  const stSf = S.norm({ sf: 6 });
  t.ok(!S.gate(sx, ctx(base({ fans: 9000 }), stSf, {}), false) && S.gate(sx, ctx(base({ fans: 9000, day: 13 }), stSf, {}), false), '安全事件每 7 天最多一次');
  t.ok(S.gate(sh, ctx(base({ fans: 9000 }), stSf, {}), true), '安全事件的後續不受 7 天間隔限制（才能好好收尾）');
  t.ok(!S.gate(sh, ctx(base({ fans: 9000, day: 30 }), S.norm({}), {}), false), '後續不會自己隨機跳出');
  t.ok(ng && !S.gate(ng, ctx(base(), null, { easy: true }), false) && S.gate(ng, ctx(base(), null, {}), false), '輕鬆模式：不出負面生活事件');
  const once = E.filter((e) => e.once && !e.follow)[0];
  t.ok(!S.gate(once, ctx(base({ day: 99 }), S.norm({ seen: { [once.id]: 1 } }), {}), false), 'once 事件看過就不再出現');
  // 一次性事件被跳過／沒拿到城市歷史檔案：只算冷卻，之後還會再出現（舊城時間膠囊才一定達成得了）
  const ca = evs('core.arch'), stSk = S.norm({});
  t.ok(S.retryable(ca, null, true) && S.retryable(ca, ca.choices[2], false) && !S.retryable(ca, ca.choices[0], false), '城市歷史檔案事件：跳過或婉拒不算完成，拿到檔案才算');
  t.ok(!S.retryable(evs('keep.coin'), evs('keep.coin').choices[1], false) && S.retryable(evs('keep.coin'), null, true), '一般一次性事件：選了就完成，只有跳過會再出現');
  stSk.sk['core.arch'] = 28;
  t.ok(!S.gate(ca, ctx(base({ day: 29 }), stSk, {}), false), '跳過後冷卻還沒到：不出現');
  t.ok(S.gate(ca, ctx(base({ day: 28 + (ca.cool == null ? 3 : ca.cool) }), stSk, {}), false), '跳過一次性事件後，冷卻結束會再出現');
  const archEv = E.filter((e) => e.once && e.choices.some(S.givesArch));
  t.ok(archEv.length >= 8, '城市歷史檔案的一次性來源至少 8 則', archEv.length);
  t.ok(archEv.every((e) => e.choices.every((c) => S.givesArch(c) || S.retryable(e, c, false))), '檔案事件裡沒給檔案的選項都不會鎖住事件');
  const cool = evs('life.laundry');
  t.ok(!S.gate(cool, ctx(base({ day: 11 }), S.norm({ seen: { 'life.laundry': 10 } }), {}), false) && S.gate(cool, ctx(base({ day: 10 + (cool.cool || 3) }), S.norm({ seen: { 'life.laundry': 10 } }), {}), false), '冷卻天數到了才會再出現');
  const x1 = evs('xmas.01');
  t.ok(!S.gate(x1, ctx(base(), S.norm({ y: { 'xmas.01': 2026 } }), {}), false) && S.gate(x1, ctx(base({ date: { y: 2027, m: 12, d: 6 } }), S.norm({ y: { 'xmas.01': 2026 } }), {}), false), '聖誕事件鏈每年一次');
  t.ok(!S.gate(evs('life.clean'), ctx(base({ min: 1400 }), null, {}), false), '來不及在午夜前做完的事件不出現');
  // match：門鈴只在家、宿舍要 LUCID、地區事件不在家
  t.ok(S.match(evs('door.friend.1'), ctx(base({ atHome: true }))) && !S.match(evs('door.friend.1'), ctx(base({ atHome: false, loc: 2 }))), '門鈴只在家裡');
  t.ok(!S.match(evs('dorm.fridge'), ctx(base({ dist: 'port', atHome: false, loc: 2 }))) && S.match(evs('dorm.fridge'), ctx(base({ dist: 'port', atHome: false, loc: 2, flags: { 'story.lucid': true } }))), '宿舍事件要先加入 LUCID');
  t.ok(S.match(evs('xmas.01'), ctx(base(), null, {}, 'day')) && !S.match(evs('xmas.01'), ctx(base({ date: { y: 2026, m: 11, d: 30 } }), null, {}, 'day')), '聖誕公告只在聖誕季');
  t.ok(S.match(evs('festival.nye'), ctx(base({ dist: 'core', atHome: false, loc: 1, min: 22 * 60, night: true, date: { y: 2026, m: 12, d: 31 } }))), '12/31 晚上在霓虹中心會有跨年倒數');
  t.ok(!S.match(evs('trans.seat'), ctx(base({ atHome: false, loc: 1 }), null, {}, 'tick')) && S.match(evs('trans.seat'), ctx(base({ atHome: false, loc: 1 }), null, {}, 'arrive')), '交通途中只在抵達時');
  t.ok(!S.match(evs('alley.pet'), ctx(base({ atHome: false, loc: 4, flags: { 'pet.has': true } }))) && S.match(evs('alley.pet'), ctx(base({ atHome: false, loc: 4 }))), '寵物屋領養：還沒養寵物、在舊巷 4 號地點');
  // decide：每日上限與間隔
  const sDay = base({ dist: 'core', atHome: false, loc: 1 });
  const full = S.norm({ d: 10, n: 4, lm: 0 });
  t.eq(S.decide(sDay, full, 'arrive', {}, 0, { freq: 'mid' }), null, '一天到上限（一般 4 則）就不再出現');
  t.eq(S.decide(sDay, S.norm({ d: 10, n: 1, lm: 570 }), 'arrive', {}, 0, {}), null, '兩則之間至少隔 60 遊戲分鐘');
  t.ok(S.lim('low') === 2 && S.lim('mid') === 4 && S.lim('high') === 6 && S.lim('x') === 4, '頻率設定 2／4／6');
  const r1 = S.decide(sDay, S.norm({}), 'arrive', {}, 0, {}, { force: true }), r2 = S.decide(sDay, S.norm({}), 'arrive', {}, 0, {}, { force: true });
  t.ok(r1 && r2 && r1.ev.id === r2.ev.id, '同一天同一時刻的結果可重現（種子隨機）');
  const q = S.norm({ q: [{ id: 'xmas.02', d: 10, dist: 'core', loc: null, home: false, x: 40 }] });
  const rq = S.decide(sDay, q, 'arrive', {}, 0, {}, { force: true });
  t.ok(rq && rq.ev.id === 'xmas.02' && rq.q, '有後續在等時，先出後續');
  // buildFx／fill
  const fxa = S.buildFx({ fx: { min: 10, ta: { yan: 4 } }, set: { 'story.film': '$day', 'story.x': '$y' } }, base({ me: { age: 16 } }), S.norm({}));
  t.ok(!fxa.ta && fxa.flags['story.film'] === 10 && fxa.flags['story.x'] === 2026, '未成年不動 TA 關係；$day／$y 換成數字');
  t.ok(S.buildFx({ fx: { ta: { yan: 4 } } }, base(), S.norm({})).ta.yan === 4, '成年才會改 TA 關係');
  const it = S.buildFx({ fx: { items: [{ id: 'story.xmas{y}.album', n: '{y} 聖誕節慶相冊' }] } }, base(), S.norm({})).items[0];
  t.ok(it.id === 'story.xmas2026.album' && it.n === '2026 聖誕節慶相冊', '物品名稱代入年份');
  t.eq(S.fill('{name}在{dist}', base({ distName: '舊巷市集' }), S.norm({})), '測試在舊巷市集', '文字代入名字與地區');
  t.ok(S.repTier('alley', 76).n === '社區熟人' && S.repTier('port', 42).n === '熟面孔', '聲望稱號（例：舊巷 76「社區熟人」）');
  const lp = S.lucidNow(8 * 60 + 30);
  t.ok(Array.isArray(lp) && lp.length === 5 && lp.every((m) => m.where && m.doing), 'LUCID 五位隊友此刻在哪裡、在做什麼');
};
