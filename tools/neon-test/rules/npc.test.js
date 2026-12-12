// 市民系統 os/neon/sys/npc.js（NeonNPC）：名冊、日程、位置、員工、座位、關係、話題、送禮、邀約、合租、主動聯絡、存檔大小
'use strict';
const BANNED = ['曖昧', '戀人', '約會', '告白', '親吻', '情侶', '心動', '喜歡你', '愛你', '牽手', '擁抱', '同床'];
const FILE = 'os/neon/sys/npc.js';

// 測試用的場所資料包：咖啡館（有座位）、酒吧（高中生不能去）、到處都有的街角公園、八間辦公室（給「認識 150 人」用）
function testPack(W) {
  const act = [{ id: 'look', label: '看看', min: 1 }];
  const obj = (code, name, sprite, seats) => ({ code, name, art: '🪑', type: 'furn', sprite, seats: seats || 0, actions: act });
  const venues = [
    { id: 'alley.tcafe', dist: 'alley', near: ['薄荷咖啡館'], name: '薄荷咖啡館', cat: '咖啡', hours: [8, 22], npcs: [{ role: '店員', n: 2 }, { role: '顧客', n: 8 }],
      objs: [obj('OL-TC-001', '窗邊雙人桌', 'table', 2), obj('OL-TC-002', '沙發', 'sofa', 2), obj('OL-TC-003', '吧檯', 'counter', 0), obj('OL-TC-004', '單人椅', 'chair', 1), obj('OL-TC-005', '書架', 'shelf', 0), obj('OL-TC-006', '床', 'bed', 2)] },
    { id: 'core.tbar', dist: 'core', near: ['Sky Garden'], name: '花園酒吧', cat: '酒吧', blurb: '有花有酒的露台。', hours: [16, 26], npcs: [{ role: '調酒師', n: 1 }, { role: '顧客', n: 8 }],
      objs: [obj('NC-TB-001', '高腳椅', 'chair', 2)] },
    { id: 'core.tpark', dist: 'core', near: ['Sky Garden'], name: '空中花園步道', cat: '公園', hours: [6, 22], npcs: [{ role: '遊客', n: 8 }], objs: [obj('NC-TP-001', '長椅', 'bench', 3)] },
    { id: 'core.tshop', dist: 'core', near: ['霓虹國際百貨'], name: '測試服飾店', cat: '購物', hours: [10, 22], npcs: [{ role: '店員', n: 2 }, { role: '顧客', n: 5 }], objs: [obj('NC-TS-001', '試衣椅', 'chair', 1)] },
    { id: 'any.tcorner', dist: '*', near: ['*'], name: '街角小公園', cat: '公園', hours: [0, 24], npcs: [{ role: '路人', n: 3 }], objs: [obj('ST-TK-001', '街角長椅', 'bench', 2)] }
  ];
  for (let i = 1; i <= 8; i++) venues.push({ id: 'core.toffice' + i, dist: 'core', near: ['霓虹企業集團'], name: '測試辦公室' + i, cat: '辦公', hours: [9, 23], npcs: [{ role: '職員', n: 2 }], objs: [obj('NC-TO-00' + i, '辦公椅', 'chair', 1)] });
  return W.pack('npctest', { venues });
}
function mk(t, opts) {
  const w = t.world(Object.assign({ packs: false, files: ['os/neon/lib.js', FILE] }, opts || {}));
  testPack(w.W);
  return w;
}
const N = (w) => w.window.NeonNPC;
const J = (v) => JSON.parse(JSON.stringify(v));
// 直接寫關係（只用來準備情境）：[met, fam, trust, sync, close, last, 保底×4, 退的日子, 請教, 來訊]
function setRel(w, id, met, fam, trust, sync, close) {
  w.window.NeonNPC.known();
  const st = w.W.store('npc'), x = st.get(), d = w.H.snap().day;
  x.r[id] = [met, fam, trust, sync, close, d, 0, 0, 0, 0, d, 0, 0]; st.save();
}

module.exports = async function (t) {
  t.section('原始碼');
  t.lint(FILE);
  const src = t.read(FILE);
  t.ok(!/=>|\blet\s+[a-z_]|\bconst\s+[a-z_]|\bclass\s+[A-Z]|\basync\s+function|\bawait\s/i.test(src.replace(/\/\/.*$/gm, '')), '沒有 ES6 以後的語法（箭頭函式、let/const、class、async）');
  t.ok(!/^[^\n]*document\./m.test(src.split('\n').filter((l) => /^  var |^  [A-Z_]+ =|^  W\.|^  G\./.test(l)).join('\n')), '檔案頂層沒有用到 document');

  t.section('載入與名冊');
  const w = mk(t, { dist: 'alley', loc: 0, min: 600 });
  const P = N(w);
  t.ok(!!P && P.v === 1, 'NeonNPC 存在');
  t.eq(w.errors, [], '沒有 console.error');
  t.eq(w.warns.filter((x) => /市民|npc/i.test(x)), [], '沒有市民系統的警告');
  t.ok(w.W.sysList().indexOf('npc') >= 0, '用 W.sys 登記 id npc');
  ['npc.card', 'npc.list', 'npc.invite'].forEach((k) => t.ok(w.W.ui.has(k), '掛點 ' + k));
  const all = P.all();
  t.ok(all.length >= 110 && all.length <= 130, '大約 120 位市民（' + all.length + '）');
  t.eq(all.filter((p) => p.tier === 'core').length, 24, '24 位核心居民');
  const stu = all.filter((p) => p.student), adults = all.filter((p) => !p.student);
  t.ok(stu.length >= 10, '有一群高中生（' + stu.length + '）');
  t.ok(stu.every((p) => p.age >= 15 && p.age <= 17 && p.adult === false), '高中生 15–17 歲、adult false');
  t.ok(adults.every((p) => p.age >= 18 && p.age <= 75 && p.adult === true), '其他人 18–75 歲');
  t.eq(new Set(all.map((p) => p.id)).size, all.length, 'id 不重複');
  t.eq(new Set(all.map((p) => p.n)).size, all.length, '名字不重複');
  t.ok(all.every((p) => /^(c\.[a-z]+|r\d\d|s\d\d)$/.test(p.id)), 'id 格式：c.名、r01、s01');
  const g = P.get('c.mei');
  t.ok(g && ['id', 'n', 'age', 'adult', 'job', 'home', 'work', 'traits', 'likes', 'look', 'tier'].every((k) => k in g), 'get() 有合約上的欄位');
  t.eq(P.name('c.mei'), '林美雲', 'name()');
  const lk = P.look('r05');
  t.ok(lk && ['skin', 'hair', 'top', 'tone'].every((k) => k in lk), 'look() 有 skin hair top tone');
  t.eq(P.look('r05'), lk, 'look() 每次一樣');
  t.eq(P.get('nobody'), null, '不存在的 id 回傳 null');

  t.section('決定性：同樣的日子、時間、天氣，每次算出來一樣');
  const w2 = mk(t, { dist: 'alley', loc: 0, min: 600 });
  t.eq(J(N(w2).all()), J(all), '名冊一樣（另一個全新的 window）');
  let same = true;
  for (const day of [1, 2, 7, 30]) for (const p of all) if (JSON.stringify(P.R.plan(p.id, day, 'rain')) !== JSON.stringify(N(w2).R.plan(p.id, day, 'rain'))) same = false;
  t.ok(same, '每個人的日程一樣（4 天 × 全部）');
  const wh = all.map((p) => P.where(p.id)), wh2 = all.map((p) => N(w2).where(p.id));
  t.eq(J(wh), J(wh2), '位置一樣');
  const stS = w.W.store('npc').get();
  t.ok(!stS.pos && !stS.plan && !Object.keys(stS.r).length, '位置與日程不存檔');

  t.section('同一個人同一時間只在一個地方（全天 24 小時、所有場所）');
  const wa = t.world({ dist: 'core', loc: 3, min: 0, files: ['os/neon/lib.js', FILE] });   // 用真的資料包（街道等）＋測試包
  testPack(wa.W);
  await wa.flush();
  const PA = N(wa);
  let dup = 0, mismatch = 0, seen = 0, staffSeen = 0, nightBar = 0;
  for (const day of [1, 6]) {
    for (let h = 0; h < 24; h++) {
      wa.state.day = day; wa.setMin(h * 60 + 10);
      for (const loc of [['core', 3], ['core', 1], ['core', 0], ['alley', 2]]) {
        wa.state.dist = loc[0]; wa.state.loc = loc[1];
        const who = {};
        wa.W.venues().forEach((v) => {
          PA.at(v.id).forEach((p) => {
            seen++; if (/^v:/.test(p.id)) staffSeen++;
            if (who[p.id]) dup++; who[p.id] = v.id;
            const x = PA.where(p.id);
            if (!x || x.venue !== v.id) mismatch++;
          });
        });
      }
    }
  }
  t.ok(seen > 200, '場所裡真的有人（' + seen + ' 人次，員工 ' + staffSeen + '）');
  t.eq(dup, 0, '沒有人同時出現在兩個場所');
  t.eq(mismatch, 0, 'at() 列出的人，where() 也說在那裡');

  t.section('高中生只在學校、圖書館與白天的公共場所');
  const KID = new Set(P.R.SPOTS.filter((x) => x.kid).map((x) => x.d + '|' + x.s));
  let badSpot = 0, lateOut = 0, barKid = 0, schoolDays = 0;
  for (let day = 1; day <= 21; day++) for (const p of stu) {
    const pl = P.R.plan(p.id, day, day % 3 ? 'clear' : 'rain');
    pl.forEach((e, h) => {
      if (!e[2]) return;
      if (!KID.has(e[1] + '|' + e[2])) badSpot++;
      if (h < 7 || h >= 19) lateOut++;
      if (e[0] === 'school') schoolDays++;
    });
  }
  t.eq(badSpot, 0, '外出的地點都是允許的地點');
  t.eq(lateOut, 0, '早上 7 點前、晚上 7 點後都在家');
  t.ok(schoolDays > 0, '平日會去上學');
  for (const day of [1, 2, 6]) for (let h = 0; h < 24; h++) {
    wa.state.day = day; wa.setMin(h * 60 + 5); wa.state.dist = 'core'; wa.state.loc = 3;
    PA.at('core.tbar').forEach((p) => { if (!PA.get(p.id).adult) barKid++; });
  }
  t.eq(barKid, 0, '酒吧裡從來沒有高中生');
  const s1 = stu[0].id;
  const wk = mk(t, { dist: 'academy', loc: 0, min: 600, inv: { 'gift.flower': 3 } });
  setRel(wk, s1, 2, 90, 90, 90, 90);
  const PK = N(wk);
  t.eq(PK.invite(s1, 'walk').ok, false, '高中生：不能邀約');
  t.ok(PK.acts(s1).every((a) => true) && PK.R.busy(s1, 'walk') === 'student', '邀約的對象檢查會擋下高中生');
  t.eq(PK.gift(s1, 'gift.flower').ok, false, '高中生：不收禮物');
  t.eq(PK.swap(s1).ok, false, '高中生：不交換聯絡方式');
  t.eq(PK.teach(s1).ok, false, '高中生：不請教');
  t.eq(PK.room.propose(s1).ok, false, '高中生：不合租');
  t.ok(PK.topics(s1).every((x) => ['daily', 'here', 'school', 'hobby'].indexOf(x.k) >= 0), '高中生只有日常、這裡、校園、興趣的話題');
  wk.nextDay(); await wk.flush();
  t.ok(!PK.inbox().some((m) => m.npc === s1), '高中生不會主動傳訊息');

  t.section('場所的員工');
  const wt = mk(t, { dist: 'core', loc: 1, min: 11 * 60 });
  const PT = N(wt);
  const clerk = PT.staff('core.tshop', '店員');
  t.ok(clerk && /^v:core\.tshop:\d+:\d[abcx]$/.test(clerk.id), '營業時間有店員（' + (clerk && clerk.id) + '）');
  t.eq(clerk && clerk.role, '店員', '角色是店員');
  t.eq(PT.staff('core.tshop', '店員').id, clerk.id, '同一時間問兩次是同一個人');
  t.ok(PT.at('core.tshop').some((p) => p.id === clerk.id), 'at() 也列出這位店員');
  t.eq(PT.where(clerk.id).venue, 'core.tshop', 'where() 說在店裡');
  t.ok(PT.get(clerk.id) && PT.get(clerk.id).adult, '店員查得到、是成年人');
  t.eq(PT.staff('core.tshop', '顧客'), null, '顧客不是員工');
  wt.setMin(23 * 60);
  t.eq(PT.staff('core.tshop', '店員'), null, '打烊後沒有店員');
  t.ok(PT.where(clerk.id).venue !== 'core.tshop', '下班後不在店裡');
  t.eq(PT.staff('nope.venue', '店員'), null, '場所不存在時回傳 null');
  t.eq(PT.at('nope.venue'), [], '場所不存在時 at() 是空陣列');
  const roster = PT.byRole('core.tshop');
  t.ok(Array.isArray(roster['店員']) && roster['店員'].length >= 2, 'byRole() 列出店員班表');
  t.ok(roster['店員'].every((p) => p.shift === null || (Array.isArray(p.shift) && p.shift[0] >= 10)), '班別落在營業時間內（代班的 shift 是 null）');
  wt.setMin(12 * 60);
  const multi = PT.staff('any.tcorner', null);
  t.ok(multi === null || /@\d\d:/.test(multi.id), '到處都有的場所：每個地點各自的員工（id 帶地點）');

  t.section('座位占用');
  const wsx = mk(t, { dist: 'alley', loc: 2, min: 600 });
  const PS = N(wsx);
  let found = null, seatOk = true, sat = 0;
  for (let day = 1; day <= 14 && !found; day++) for (let h = 8; h < 22; h++) {
    wsx.state.day = day; wsx.setMin(h * 60 + 15);
    const ppl = PS.at('alley.tcafe'), seated = ppl.filter((p) => p.seat);
    sat += seated.length;
    if (seated.length > 6 - 1) seatOk = false;     // 一共 7 個座位（床不算），至少留一個
    seated.forEach((p) => { if (p.seat === 'OL-TC-006') seatOk = false; });
    ['OL-TC-001', 'OL-TC-002', 'OL-TC-004'].forEach((code) => {
      const seats = { 'OL-TC-001': 2, 'OL-TC-002': 2, 'OL-TC-004': 1 }[code], on = seated.filter((p) => p.seat === code);
      const who = PS.seatTaken(code, null, seats);
      if (on.length >= seats) { if (!who || on.every((p) => p.id !== who.id)) seatOk = false; else found = found || [day, h, code, who.id]; }
      else if (who) seatOk = false;
    });
  }
  t.ok(sat > 0, '有人坐下來（' + sat + ' 人次）');
  t.ok(!!found, '有座位被坐滿的時候（' + JSON.stringify(found) + '）');
  t.ok(seatOk, 'seatTaken() 跟場所裡坐著的人一致；不坐床；至少留一個空位');
  t.eq(PS.seatTaken('OL-TC-003', null, 0), null, '沒有座位的東西永遠不是被占用');
  t.eq(PS.seatTaken('XX-NO-001', null, 2), null, '不存在的物件回傳 null');

  t.section('關係：每日上限、保底、很久沒聯絡才慢慢變淡');
  const wr = mk(t, { dist: 'alley', loc: 0, min: 600 });
  const PR = N(wr), rid = 'r10';
  t.eq(J(PR.rel(rid)), J(Object.assign(PR.rel(rid), {})), 'rel() 可以問不認識的人');
  t.eq(PR.rel(rid).met, 0, '還沒認識');
  const met = [];
  wr.W.on('meet', (d) => met.push(d.npc));
  const g1 = PR.bump(rid, { fam: 50, trust: 50, sync: 50, close: 50 }, '測試');
  t.eq([g1.fam, g1.trust, g1.sync, g1.close], P.R.CAP, '一天最多加：熟悉 ' + P.R.CAP.join('、'));
  t.eq(PR.bump(rid, { fam: 5 }).fam, 0, '同一天再加也沒有');
  t.eq(met, [rid], '第一次互動發 meet');
  t.eq(PR.rel(rid).met, 1, '認識了');
  t.eq(PR.known(), [rid], 'known() 有這個人');
  for (let i = 0; i < 12; i++) { wr.nextDay(); PR.bump(rid, { fam: 9, trust: 9, sync: 9, close: 9 }); }
  const rTop = PR.rel(rid);
  t.ok(rTop.level >= 3, '每天互動，十幾天後成了朋友以上（' + rTop.levelName + '）');
  t.ok(rTop.fam <= 6 * 13 && rTop.fam > 50, '熟悉度照每日上限累積（' + rTop.fam + '）');
  const floorF = wr.W.store('npc').get().r[rid][6];
  t.ok(floorF > 0 && floorF <= rTop.fam, '升到新階段時記下保底（熟悉 ' + floorF + '）');
  PR.bump(rid, { fam: -90, close: -90 });
  t.eq([PR.rel(rid).fam, PR.rel(rid).level], [floorF, rTop.level], '扣分最多扣到保底，階段不會掉');
  const rLow = PR.rel(rid);
  for (let i = 0; i < 13; i++) wr.nextDay();
  t.eq(PR.rel(rid).fam, rLow.fam, '兩週內不會變淡');
  for (let i = 0; i < 40; i++) wr.nextDay();
  const rOld = PR.rel(rid);
  t.ok(rOld.fam <= rLow.fam, '很久沒聯絡：熟悉度不會變多（' + rTop.fam + ' → ' + rOld.fam + '）');
  t.eq(rOld.level, rTop.level, '階段不會掉');
  // 保底以上的部分才會退
  const xr = wr.W.store('npc').get().r[rid];
  xr[1] = Math.min(100, xr[6] + 10); xr[5] = wr.H.snap().day; wr.W.store('npc').save();
  for (let i = 0; i < 60; i++) wr.nextDay();
  const xr2 = wr.W.store('npc').get().r[rid];
  t.ok(xr2[1] < xr[6] + 10 && xr2[1] >= xr2[6], '退的是保底以上的部分，最多退到保底（' + xr2[1] + ' ≥ ' + xr2[6] + '）');

  t.section('聊天：話題每天第一次才有效果');
  const wc = mk(t, { dist: 'alley', loc: 0, min: 18 * 60 });
  const PC = N(wc);
  const s0 = wc.H.snap();
  const here = PC.all().filter((p) => { const x = PC.where(p.id); return !p.student && x.kind !== 'sleep' && x.dist === s0.dist && x.spot === s0.locName; });
  t.ok(here.length > 0, '這附近有人（' + here.map((p) => p.n).join('、') + '）');
  const cid = here[0].id;
  t.ok(PC.talk(cid, {}), 'talk() 開得起來');
  t.ok(/TALK/.test(wc.ui.text()) && wc.ui.title() === PC.name(cid), '聊天畫面');
  t.eq(PC.rel(cid).met, 1, '開口就認識了');
  const before = PC.rel(cid).fam, min0 = wc.H.snap().min;
  const tr = PC.topic(cid, 'daily');
  t.ok(tr.ok && !tr.again && tr.lines.length >= 2 && tr.lines[0].who === 'me', '日常：有問有答（' + tr.lines.map((l) => l.t).join(' / ') + '）');
  t.eq(PC.rel(cid).fam, before + 2, '熟悉 +2');
  t.eq(wc.H.snap().min, min0 + 5, '花了 5 分鐘（W.apply）');
  const tr2 = PC.topic(cid, 'daily');
  t.ok(tr2.ok && tr2.again && tr2.lines.length === 1, '同一個話題再聊：只有一句「剛剛聊過了」');
  t.eq([PC.rel(cid).fam, wc.H.snap().min], [before + 2, min0 + 5], '再聊沒有效果、不花時間');
  const tr3 = PC.topic(cid, 'here'), tr4 = PC.topic(cid, 'hobby'), tr5 = PC.topic(cid, 'city');
  t.ok(tr3.ok && tr4.ok && tr5.ok, '這裡、興趣、城市消息都可以聊');
  t.ok(PC.rel(cid).fam - before <= P.R.CAP[0], '熟悉度一天加不超過上限（' + (PC.rel(cid).fam - before) + '）');
  t.eq(PC.topic(cid, 'deep').ok, false, '深談要好友以後');
  wc.ui.click('城市消息');
  t.ok(/剛才|講第二次|聊過|重複|全部|先聊到|新的可以說/.test(wc.ui.text()), '畫面上的話題膠囊也能點（聊過的會回一句聊過了）');
  wc.ui.closeAll();

  t.section('對話材料：數量與用字');
  const texts = P.R.texts();
  t.ok(texts.length >= 300, '對話片段至少 300 句（' + texts.length + '）');
  const hits = texts.filter((x) => BANNED.some((b) => x.indexOf(b) >= 0));
  t.eq(hits, [], '沒有戀愛向的字（' + BANNED.join(' ') + '）');
  t.eq(t.simp(texts.join('')), [], '沒有簡體字');
  // 實際組出來的句子：每個人、每個話題
  const wg = mk(t, { dist: 'alley', loc: 0, min: 15 * 60, bday: [4, 8] });
  const PG = N(wg);
  let made = [], memo = 0;
  PG.all().concat([PG.get(PG.staff('alley.tcafe', '店員') ? PG.staff('alley.tcafe', '店員').id : 'c.mei')]).forEach((p) => {
    setRel(wg, p.id, 2, 90, 90, 90, 90);
    wg.setMin(15 * 60);
    PG.remember(p.id, '一起在海邊散步');
    PG.hello(p.id);
    PG.R.TOPICS.forEach((tp) => { const r = PG.topic(p.id, tp[0], { any: true }); if (r.ok) (r.lines || []).forEach((l) => made.push(l.t)); });
  });
  for (let i = 0; i < 3; i++) { wg.nextDay(); PG.inbox().forEach((m) => made.push(m.text)); }
  t.ok(made.length > 1000, '組出來的句子夠多（' + made.length + '）');
  t.eq(made.filter((x) => BANNED.some((b) => x.indexOf(b) >= 0)), [], '組出來的句子也沒有戀愛向的字');
  t.eq(made.filter((x) => /\{|\}|undefined|null|NaN/.test(x)), [], '沒有沒填好的空格');
  t.ok(new Set(made).size > 400, '句子不會都一樣（不同的有 ' + new Set(made).size + ' 句）');

  t.section('送禮：從背包拿掉、照喜好有不同反應');
  const wgf = mk(t, { dist: 'alley', loc: 0, min: 18 * 60, inv: { 'gift.flower': 2, 'tea.jasmine': 2, 'cvs.chips': 1 } });
  const PF = N(wgf), sF = wgf.H.snap();
  const hereF = PF.all().filter((p) => { const x = PF.where(p.id); return !p.student && x.kind !== 'sleep' && x.dist === sF.dist && x.spot === sF.locName; });
  const fid = hereF[0].id;
  t.eq(PF.gift(fid, 'gift.flower').ok, false, '還沒打招呼不能送');
  PF.hello(fid);
  const relB = PF.rel(fid);
  const gr = PF.gift(fid, 'gift.flower');
  t.ok(gr.ok && ['like', 'ok', 'no'].indexOf(gr.react) >= 0, '送出（' + gr.react + '：' + (gr.lines && gr.lines[1].t) + '）');
  t.eq(wgf.H.snap().inv['gift.flower'], 1, '背包裡少了一束花');
  t.ok(wgf.applied.some((a) => a.fx.inv && a.fx.inv['gift.flower'] === -1 && a.src === 'npc'), '用 fx.inv 扣（一次結算）');
  t.ok(PF.rel(fid).fam > relB.fam, '關係變好');
  const gr2 = PF.gift(fid, 'tea.jasmine');
  t.eq([gr2.ok, gr2.err], [false, '今天已經送過禮物了'], '一天只能送一次');
  t.eq(wgf.H.snap().inv['tea.jasmine'], 2, '沒送成就不扣');
  t.eq(PF.gift(hereF[hereF.length > 1 ? 1 : 0].id, 'gift.sheet').ok, false, '背包裡沒有的東西不能送');
  // 喜好：類別對得上就是喜歡，興趣對得上是喜歡，不感興趣的是不喜歡
  const lover = PF.all().find((p) => p.likes.indexOf('茶飲材料') >= 0);
  t.eq(PF.R.react(lover.id, 'tea.jasmine'), 'like', lover.n + ' 喜歡茶飲材料');
  if (gr.react === 'like') t.ok(PF.rel(fid).mem.indexOf('你送的小花束') >= 0, '送到喜歡的東西會記成共同回憶');
  else t.ok(true, '（這位對小花束不特別喜歡，不記回憶）');
  const ppl = PF.all().filter((p) => !p.student);
  const reacts = new Set(); ppl.forEach((p) => ['gift.flower', 'tea.jasmine', 'cvs.chips', 'daily.battery', 'gift.plush'].forEach((it) => reacts.add(PF.R.react(p.id, it))));
  t.eq([...reacts].sort(), ['like', 'no', 'ok'], '不同的人對禮物有喜歡、普通、不喜歡三種反應');

  t.section('邀約：一起做的事、共同回憶、重新整理後還在');
  const wi = mk(t, { dist: 'alley', loc: 0, min: 18 * 60, coin: 5000 });
  const PI = N(wi), sI = wi.H.snap();
  const hereI = PI.all().filter((p) => { const x = PI.where(p.id); return !p.student && x.kind !== 'sleep' && x.kind !== 'work' && x.dist === sI.dist && x.spot === sI.locName; });
  const iid = hereI[0].id;
  PI.hello(iid);
  t.eq(PI.invite(iid, 'eat').ok, false, '才剛認識：還不能邀約');
  setRel(wi, iid, 1, 40, 30, 10, 30);
  const okActs = PI.acts(iid).filter((a) => !a.why && a.need <= 3);
  t.ok(okActs.length > 0, '舊巷夜市晚上可以做：' + okActs.map((a) => a.n).join('、'));
  t.ok(PI.acts(iid).some((a) => a.k === 'show' && a.why), '這裡不能看演出（有寫原因）');
  let ir = null, ik = '';
  for (const a of okActs) { if (PI.R.busy(iid, a.k)) continue; ir = PI.invite(iid, a.k); ik = a.k; break; }
  t.ok(ir && ir.ok, '對方答應了（' + ik + '：' + (ir && ir.lines[0].t) + '）');
  t.eq(wi.H.snap().coin, 5000 - ir.cost, '付了 ' + ir.cost + ' NC（W.pay 一次）');
  t.ok(wi.W.ledger().some((l) => l.src === 'npc' && l.amt === -ir.cost) || ir.cost === 0, '記在帳本');
  t.ok(PI.rel(iid).mem.indexOf(ir.memo) >= 0, '記下共同回憶：' + ir.memo);
  t.ok(ir.memo.length <= 60, '回憶 60 字以內');
  t.ok(wi.L.life.list().some((e) => e.text.indexOf(PI.name(iid)) >= 0), '人生紀錄記了第一次');
  t.eq(PI.invite(iid, ik).refused, 'today', '同一天再約：對方說改天');
  const wi2 = wi.reload();
  t.ok(N(wi2).rel(iid).mem.indexOf(ir.memo) >= 0, '重新整理後回憶還在');
  t.eq(N(wi2).rel(iid).fam, PI.rel(iid).fam, '重新整理後關係還在');
  const busyWorker = PI.all().find((p) => p.adult && PI.where(p.id).kind === 'work');
  if (busyWorker) { setRel(wi, busyWorker.id, 2, 60, 60, 60, 60); const br = PI.invite(busyWorker.id, 'walk'); t.ok(!br.ok && br.refused === 'work', '正在上班的人會說走不開（' + br.err + '）'); }

  t.section('交換聯絡方式、請教');
  const wsw = mk(t, { dist: 'alley', loc: 0, min: 18 * 60 });
  const PW = N(wsw), sW = wsw.H.snap();
  const hereW = PW.all().filter((p) => { const x = PW.where(p.id); return !p.student && x.kind !== 'sleep' && x.dist === sW.dist && x.spot === sW.locName; });
  const wid = hereW[0].id;
  PW.hello(wid);
  const sw1 = PW.swap(wid);
  t.ok(!sw1.ok && sw1.refused === 'lv', '才剛認識：對方說再聊幾次');
  t.eq(PW.swap(wid).ok, false, '同一天不能一直問');
  const xw = wsw.W.store('npc').get(); xw.r[wid][1] = 40; xw.tp = [0, {}]; wsw.W.store('npc').save();   // 準備情境：熟悉度夠了、當作改天再問
  const sw2 = PW.swap(wid);
  t.ok(sw2.ok && PW.rel(wid).met === 2 && PW.rel(wid).contact, '熟了以後交換成功（rel().met === 2）');
  const teacher = hereW.find((p) => PW.get(p.id).skill) || null;
  if (teacher) {
    setRel(wsw, teacher.id, 1, 40, 30, 20, 30);
    const k = PW.get(teacher.id).skill, xp0 = wsw.H.snap().skill[k] || 0;
    const tr6 = PW.teach(teacher.id);
    t.ok(tr6.ok && (wsw.H.snap().skill[k] || 0) > xp0, '請教' + k + '：技能經驗增加 ' + tr6.xp);
    t.eq(PW.teach(teacher.id).ok, false, '一天一次');
  } else t.ok(true, '（這附近沒有有專長的人）');

  t.section('合租：只有成年的好友');
  const wro = mk(t, { dist: 'alley', loc: 0, min: 18 * 60, coin: 3000 });
  const PO = N(wro), sO = wro.H.snap();
  const cands = PO.all().filter((p) => { const x = PO.where(p.id); return p.adult && p.age < 65 && x.kind !== 'sleep' && x.dist === sO.dist && x.spot === sO.locName; });
  let roomed = null;
  for (const c of cands) { setRel(wro, c.id, 2, 90, 80, 80, 90); const r = PO.room.propose(c.id); if (r.ok) { roomed = c.id; break; } }
  t.ok(!!roomed, '好友答應合租');
  const st0 = PO.room.status();
  t.ok(st0 && st0.id === roomed, 'room.status()');
  t.eq(PO.rel(roomed).tags.indexOf('室友') >= 0, true, '關係標記有「室友」');
  t.eq(PO.room.chore().ok, false, '不在家不能做家事');
  wro.travel(sO.homeDist, 7);
  const ch = PO.room.chore();
  t.ok(ch.ok, '在家做家事');
  t.eq(PO.room.chore().ok, false, '家事一天一次');
  const coin0 = wro.H.snap().coin, sh = PO.room.share();
  t.ok(sh.ok && wro.H.snap().coin === coin0 - sh.cost && (wro.H.snap().inv['daily.tissue'] || 0) >= 1, '分攤生活用品：付一半、拿到日用品');
  t.eq(PO.room.share().ok, false, '一週一次');
  t.ok(PO.room.end().ok && PO.room.status() === null, '結束合租');
  const wminor = mk(t, { dist: 'alley', loc: 0, min: 18 * 60, age: null });
  const PM = N(wminor), sM = wminor.H.snap();
  const cm = PM.all().find((p) => { const x = PM.where(p.id); return p.adult && x.kind !== 'sleep' && x.dist === sM.dist && x.spot === sM.locName; });
  if (cm) { setRel(wminor, cm.id, 2, 90, 90, 90, 90); t.eq(PM.room.propose(cm.id).err, '成年以後才能合租', '玩家沒有年齡（可能未成年）：不能合租'); }

  t.section('主動聯絡（每天最多 2 則）');
  const wm = mk(t, { dist: 'alley', loc: 0, min: 600, bday: [4, 9] });
  const PMs = N(wm), msgs = [];
  wm.W.on('npc.msg', (d) => msgs.push(d));
  PMs.all().filter((p) => p.adult).slice(0, 30).forEach((p) => setRel(wm, p.id, 2, 70, 60, 50, 60));
  wm.nextDay();   // 第 2 天＝4 月 8 日
  t.ok(msgs.length >= 1 && msgs.length <= 2, '一天 1–2 則（' + msgs.length + '）');
  t.ok(msgs.every((m) => m.npc && m.text && m.kind), 'npc.msg 帶 { npc, text, kind }');
  msgs.length = 0; wm.nextDay();   // 4 月 9 日是玩家生日
  t.ok(msgs.length && msgs.every((m) => m.kind === 'bday'), '玩家生日：朋友傳來生日祝福');
  t.ok(PMs.inbox().length >= 2 && PMs.unread() >= 2, '自己的收件匣也留一份（沒有 NeonPhone 時在通訊錄看得到）');
  wm.fire('apply', { src: 'x', fx: { coin: 1 } }); wm.fire('tick'); wm.fire('act', { k: 'x' });
  t.ok(true, '不認得的事件（apply、tick、act）直接略過');

  t.section('存檔大小：認識 150 人、每人 8 則回憶');
  const wz = mk(t, { dist: 'core', loc: 0, min: 12 * 60 });
  const PZ = N(wz);
  const ids = PZ.all().map((p) => p.id);
  wz.W.venues().forEach((v) => { const ro = PZ.byRole(v.id); Object.keys(ro).forEach((k) => ro[k].forEach((p) => { if (/^v:/.test(p.id) && ids.indexOf(p.id) < 0) ids.push(p.id); })); });
  t.ok(ids.length >= 160, '可以認識的人超過 150（' + ids.length + '）');
  const long = '這是一則很長的共同回憶，用來測試存檔大小，一起在城裡走了好久好久，看了好多好多的風景，最後在路口道別';
  ids.forEach((id, i) => {
    PZ.bump(id, { fam: 3, trust: 2 });
    for (let k = 0; k < 8; k++) PZ.remember(id, (k + '號' + long).slice(0, 70));
  });
  const sz = PZ.R.stores();
  t.eq(PZ.known().length, 150, '最多記得 150 人（舊的、不熟的會被擠掉）');
  t.ok(sz.npc < 35000, '關係 npc 小於 35,000 字元（' + sz.npc + '）');
  t.ok(sz.mem < 35000, '回憶 npc.mem 小於 35,000 字元（' + sz.mem + '）');
  const ext = wz.state.ext;
  t.ok(ext.npc && JSON.stringify(ext.npc).length === sz.npc, '關係真的存進去了');
  t.ok(ext['npc.mem'] && JSON.stringify(ext['npc.mem']).length < 35000, '回憶真的存進去了');
  t.ok(PZ.known().every((id) => PZ.rel(id).mem.length >= 1 && PZ.rel(id).mem.every((m) => m.length <= 60)), '每個人至少留一則、每則 60 字以內');
  const wz2 = wz.reload();
  t.eq(N(wz2).known().length, 150, '重新整理後還記得');
  const stf = N(wz2).known().find((id) => /^v:/.test(id));
  t.ok(!stf || N(wz2).name(stf), '認識的員工名字還在');

  t.section('畫面：通訊錄、檔案卡、邀約');
  const wu = mk(t, { dist: 'alley', loc: 0, min: 18 * 60 });
  const PU = N(wu);
  t.ok(wu.W.ui.open('npc.list', {}), '開通訊錄');
  t.eq(wu.ui.title(), '認識的人', '標題');
  t.ok(/還沒有認識任何人/.test(wu.ui.text()), '一開始沒有人');
  t.ok(wu.ui.click('這附近'), '切到「這附近」');
  const nearRows = wu.ui.rows().filter((r) => /還沒說過話/.test(r.title));
  t.ok(nearRows.length > 0, '列出附近的人（' + nearRows.length + '）');
  nearRows[0].el.click();
  t.ok(/TALK/.test(wu.ui.text()), '點了開始聊天');
  t.eq(PU.known().length, 1, '認識了一個人');
  const uid = PU.known()[0];
  wu.ui.closeAll();
  t.ok(wu.W.ui.open('npc.card', { arg: uid }), '開檔案卡');
  t.ok(/關係/.test(wu.ui.text()) && /共同回憶/.test(wu.ui.text()) && /熟悉/.test(wu.ui.text()), '檔案卡有關係與共同回憶');
  t.ok(wu.ui.rows().some((r) => r.title === '邀請一起…' && r.dis), '還不熟：邀約是灰的');
  wu.ui.closeAll();
  t.ok(wu.W.ui.open('npc.invite', { arg: uid }), '開邀約');
  t.ok(wu.ui.rows().length > 5 && wu.ui.rows().every((r) => r.dis), '每個活動都列出來，還不熟所以都不能選');
  wu.ui.closeAll();
  t.ok(wu.W.ui.open('npc.card', { arg: 'nobody' }) && /找不到/.test(wu.ui.text()), '不存在的人：說明找不到');
  wu.ui.closeAll();
  t.eq(wu.errors, [], '畫面沒有錯誤');
};
