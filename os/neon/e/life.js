/* 新霓市（NeonEntry）・人生系統
   正職（求職、面試、上班、升遷、請假、退休）、進修（上課、結業考、證照）、人生檔案（年齡與生日、人生志向、特質、年表）、
   帳本與帳單、感冒與看診、霓圈（城市新聞與居民的生活）。
   資料在 neon/e/life-data.js；存檔全部放在 life.lf。說明見 docs/neon-city/entry-life.md。
   接口：NeonEntry 的 passTime 每次走時間都呼叫 NEON_LIFE.tick()；場所引擎（venue.js）把場所卡片上的額外選項、
   居民說的話、玩家做的事交給 venueActs／npcSay／acted；手機的「工作」「進修」「人生」「霓圈」由 panel()／feedEl() 畫。 */
(() => {
  'use strict';
  const D = window.NEON_LIFE_DATA || {};
  const N = () => window.NNC, NV = () => window.NEON_VENUES, ST = () => window.NEON_STORY, MINI = () => window.NEON_MINI;
  const L = () => N().life();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad2 = v => String(v).padStart(2, '0');
  const money = v => 'N¥ ' + Math.round(v).toLocaleString('en-US');
  const num = v => Math.round(v).toLocaleString('en-US');
  const short = n => String(n || '').split('・')[0];
  const STAT = { energy: '體力', hunger: '飽足', mood: '心情', hygiene: '清潔' };
  const SKILL = { music: '音樂', dance: '舞蹈', act: '演技', cook: '料理', art: '美術', photo: '攝影', code: '程式', biz: '商業', read: '學識', garden: '園藝', craft: '手作', work: '工作', style: '時尚', sport: '運動' };
  const DNAME = { center: '中央區', alley: '舊巷區', academy: '學院區', harbor: '星港娛樂區', green: '綠帶住宅區', seawall: '海堤區' };
  const WD = '一二三四五六日';
  const TRACKS = D.TRACKS || [], COURSES = D.COURSES || [], ASPS = D.ASPS || [], PERKS = D.PERKS || [];
  const TR = {}, CO = {}, ASP = {}, PK = {};
  for (const t of TRACKS) TR[t.id] = t; for (const c of COURSES) CO[c.id] = c; for (const a of ASPS) ASP[a.id] = a; for (const p of PERKS) PK[p.id] = p;
  /* 房子的價值（買下來才算進淨資產）：跟 NeonEntry 房產的基本價、行政區倍率一致 */
  const HBUY = { A01: 60000, A02: 150000, A03: 350000, A04: 700000, A05: 1500000, A06: 5000000, A07: 15000000 };
  const HFAC = { center: 1.5, alley: 0.5625, academy: 0.8125, harbor: 1.1875, green: 0.75, seawall: 0.55 };
  const HSIZE = { A01: 0, A02: 1, A03: 2, A04: 3, A05: 4, A06: 5, A07: 6 };
  const STAGES = [[18, '青春', '剛踏進社會，什麼都想試試看。'], [30, '而立', '開始知道自己想要什麼。'], [40, '不惑', '日子穩了，心也定了。'], [50, '知命', '更懂得珍惜身邊的人。'], [60, '耳順', '聽得進不同的聲音，也活出自己的節奏。'], [70, '從心', '想做的事，就去做吧。']];
  const LEAVE_N = { paid: '特休', unpaid: '事假', sick: '病假' };
  const TOPIC = ['基礎觀念', '實際操作', '案例討論', '分組練習', '進階技巧', '總複習'];
  const TOPIC_M = ['研究方法', '文獻回顧', '資料蒐集', '統計分析', '專題討論', '田野調查', '論文寫作', '期中發表', '論文修改', '口試準備'];
  const ITEMS = { 'lf.cake': { n: '生日蛋糕', eat: { hunger: 20, mood: 25 } } };

  /* ---------- 小工具 ---------- */
  function h(tag, attrs, kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) { const v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v; else if (k === 'class') e.className = v; else if (k === 'style') e.setAttribute('style', v);
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
    if (kids != null) for (const c of [].concat(kids)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : String(c)); }
    return e;
  }
  const hashS = s => { let x = 2166136261; for (const ch of String(s)) { x ^= ch.codePointAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const sfx = k => { try { N().sfx(k); } catch (e) { /* 沒有聲音也沒關係 */ } };
  const toast = t => { try { N().toast(t); } catch (e) { /* 略過 */ } };
  const msg = (f, t) => { try { N().msg(f, t); } catch (e) { /* 略過 */ } };
  const reduced = () => { try { return N().reduced(); } catch (e) { return false; } };
  const fmtMin = m => { try { return N().fmtMin(((Math.round(m) % 1440) + 1440) % 1440); } catch (e) { return pad2(Math.floor(m / 60) % 24) + ':' + pad2(Math.floor(m % 60)); } };
  const hh = x => pad2(Math.floor(x) % 24) + ':' + pad2(Math.round((x % 1) * 60));
  const fmtM = m => (m >= 60 ? Math.floor(m / 60) + ' 小時' : '') + (m % 60 ? (m % 60) + ' 分' : '');
  const fill = (t, o) => String(t || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] != null ? o[k] : m));
  const skillText = sk => Object.keys(sk || {}).map(k => SKILL[k] + ' +' + sk[k]).join('、');
  const daysText = ds => { const a = ds.slice().sort((x, y) => x - y); let run = true; for (let i = 1; i < a.length; i++) if (a[i] !== a[i - 1] + 1) run = false; return run && a.length > 2 ? '週' + WD[a[0]] + '～' + WD[a[a.length - 1]] : a.map(d => '週' + WD[d]).join('、'); };
  const lvT = (t, lv) => (t.lv[lv] || t.lv[0]).t;
  const payOf = (t, lv) => (t.lv[lv] || t.lv[0]).pay;
  const vName = q => { try { const v = (NV().list(q.did) || []).find(x => x.id === q.vid); return v ? v.n : q.n; } catch (e) { return q.n; } };
  const closePhone = () => { const p = document.getElementById('phone'); if (p) p.hidden = true; };
  const save = () => { try { N().save(); N().hud(); } catch (e) { /* 略過 */ } };

  /* ---------- 季節曆（跟劇情引擎同一套：一季 14 天、一年 56 天） ---------- */
  const cal = d => { const s = ST(); if (s && s.cal) return s.cal(d); const d0 = Math.max(1, (d == null ? L().day : d) | 0) - 1, si = Math.floor(d0 / 14) % 4; return { y: Math.floor(d0 / 56) + 1, si, s: ['spring', 'summer', 'autumn', 'winter'][si], sn: '春夏秋冬'[si], dn: d0 % 14 + 1, wd: d0 % 7 }; };
  const dayLabel = d => { const c = cal(d); return c.sn + ' ' + c.dn + ' 日・週' + WD[c.wd]; };
  const fullDate = d => '第 ' + cal(d).y + ' 年・' + dayLabel(d);
  const nowAbs = () => { const l = L(); return l.day * 1440 + l.min; };

  /* ---------- 存檔：全部放在 life.lf ---------- */
  function S() {
    const l = L(); if (!l.lf || typeof l.lf !== 'object' || Array.isArray(l.lf)) l.lf = {}; const s = l.lf;
    for (const k of ['apply', 'edu', 'certs', 'tiers', 'perks', 'dy', 'c', 'fest', 'likes', 'rem']) if (!s[k] || typeof s[k] !== 'object' || Array.isArray(s[k])) s[k] = {};
    for (const k of ['hist', 'ms', 'led']) if (!Array.isArray(s[k])) s[k] = [];
    if (s.job && (typeof s.job !== 'object' || !TR[s.job.id])) s.job = null;
    if (s.job && (!s.job.off || typeof s.job.off !== 'object')) s.job.off = {};
    if (s.iv && (typeof s.iv !== 'object' || !TR[s.iv.id])) s.iv = null;
    for (const k of Object.keys(s.edu)) if (!CO[k] || !s.edu[k] || typeof s.edu[k] !== 'object') delete s.edu[k];
    if (typeof s.pts !== 'number' || !(s.pts >= 0)) s.pts = 0;
    if (s.asp && !ASP[s.asp]) s.asp = '';
    return s;
  }
  const ready = () => { try { const l = N() && N().life(); return !!(l && l.entered); } catch (e) { return false; } };
  const cnt = (k, n) => { const c = S().c; c[k] = (c[k] || 0) + (n == null ? 1 : n); };
  const has = id => !!S().perks[id];
  function mile(t, k, d) { const s = S(), l = L(); s.ms.push({ d: d || l.day, m: l.min, t, k: k || 'life' }); if (s.ms.length > 400) s.ms.splice(0, s.ms.length - 400); try { N().log(t); } catch (e) { /* 略過 */ } }

  /* ---------- 帳本：每次存檔、走時間時看錢包變了多少，記在當時所在的地方 ---------- */
  let vctx = '';
  function ctxLabel() {
    const nv = NV(); if (nv && nv.active() && vctx) return vctx;
    if (document.body && document.body.dataset.travel === '1') return '交通';
    const l = L(); if (l.loc === 'home') return '居家';
    return (DNAME[String(l.loc).split(':')[1]] || '城市') + '・街上';
  }
  function rec(v, t) {
    if (!v) return; const s = S(), l = L(); s.led.push({ d: l.day, m: l.min, v, t }); if (s.led.length > 240) s.led.splice(0, s.led.length - 240);
    const b = s.dy[l.day] || (s.dy[l.day] = [0, 0]); if (v > 0) b[0] += v; else b[1] -= v;
  }
  function sample(label) {
    const s = S(), l = L(); if (typeof s.lm !== 'number') { s.lm = Math.round(l.money); return; }
    const dv = Math.round(l.money - s.lm); if (!dv) return; s.lm = Math.round(l.money);
    let t = label || ctxLabel(); const m = l.msgs[l.msgs.length - 1];
    if (dv < 0 && m && m.f === 'NEON ESTATE' && m.d === l.day && /房租/.test(m.t)) t = '房租';
    rec(dv, t);
  }
  /* 人生系統自己的收支：先把不明的差額記掉，再記這一筆 */
  function flow(v, t) { sample(); const l = L(), s = S(), b = l.money; l.money = Math.max(0, Math.round(l.money + v)); const real = l.money - b; s.lm = Math.round(l.money); rec(real, t); return real; }

  /* ---------- 年齡、生日、人生階段 ---------- */
  const look = () => { try { return N().look() || {}; } catch (e) { return {}; } };
  /* 真實的月／日對到遊戲季節曆：3～5 月春、6～8 月夏、9～11 月秋、12～2 月冬，季內依日期排到 1～14 日 */
  function bday() {
    const a = look(), m = clamp(a.bMonth | 0 || 1, 1, 12), d = clamp(a.bDay | 0 || 1, 1, 31);
    const si = m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3, mi = si === 3 ? (m === 12 ? 0 : m) : m - (3 + si * 3);
    return { si, dn: clamp(1 + Math.floor((mi * 31 + d - 1) / 93 * 14), 1, 14) };
  }
  const age = () => clamp(Math.round(look().age) || 22, 18, 99);
  const stageOf = a => { let s = STAGES[0]; for (const q of STAGES) if (a >= q[0]) s = q; return s; };
  function birthday(d) {
    const s = S(), c = cal(d), b = bday(); if (c.si !== b.si || c.dn !== b.dn || s.bdY === c.y) return;
    s.bdY = c.y; const a = look(), n = clamp((Math.round(a.age) || 22) + 1, 18, 99); a.age = n;
    const l = L(); l.inv['lf.cake'] = (l.inv['lf.cake'] || 0) + 1;
    mile(n + ' 歲生日', 'bday', d); cnt('bdays');
    const nv = NV(), friends = nv ? nv.npcNames().filter(x => nv.frOf(x) >= 3).sort((x, y) => nv.frOf(y) - nv.frOf(x)).slice(0, 3) : [];
    const lines = ['生日快樂！今天要開開心心的。', '生日快樂～下次見面請你喝飲料！', '聽說今天是你生日？生日快樂，新的一歲也要順順利利。'];
    friends.forEach((x, i) => msg(short(x), lines[i % lines.length]));
    msg('人生手帳', '今天是你的生日，' + n + ' 歲了。背包裡多了一個生日蛋糕。');
    toast('生日快樂！今天 ' + n + ' 歲');
  }

  /* ---------- 正職：班表 ---------- */
  function shiftInfo(day) {
    const s = S(), j = s.job; if (!j) return { k: 'none' }; const t = TR[j.id], l = L(); day = day == null ? l.day : day;
    const st = day * 1440 + t.hours[0] * 60, en = day * 1440 + t.hours[1] * 60, now = nowAbs(), from = Math.max(st - 60, day * 1440 + vOpen(t) * 60), o = { st, en, from };
    if (day < (j.start || 0)) return Object.assign(o, { k: 'pre', why: dayLabel(j.start) + '才開始上班' });
    if (!t.days.includes(cal(day).wd)) return Object.assign(o, { k: 'rest', why: '今天不用上班（' + daysText(t.days) + '）' });
    const off = j.off[day]; if (off) return Object.assign(o, { k: 'leave', why: '今天請了' + LEAVE_N[off] });
    if (j.done === day) return Object.assign(o, { k: 'done', why: '今天的班已經結束了' });
    if (j.md === day) return Object.assign(o, { k: 'missed', why: '今天沒去上班，記了曠職' });
    if (day < l.day) return Object.assign(o, { k: 'past' });
    if (now < from) return Object.assign(o, { k: 'before', why: hh(t.hours[0]) + ' 上班，' + fmtMin(from) + ' 起可以打卡' });
    if (now < st) return Object.assign(o, { k: 'early' });
    if (now <= st + 15) return Object.assign(o, { k: 'open' });
    if (now <= st + 120) return Object.assign(o, { k: 'late' });
    return Object.assign(o, { k: 'over', why: '打卡時間過了' });
  }
  const canClock = k => k === 'early' || k === 'open' || k === 'late';
  const vOpen = q => { try { const v = (NV().list(q.did) || []).find(x => x.id === q.vid); return v && v.open ? v.open[0] : 0; } catch (e) { return 0; } };
  const dayWord = d => (d === L().day ? '今天' : d === L().day + 1 ? '明天' : dayLabel(d));
  function nextShiftDay(from) {
    const j = S().job; if (!j) return 0; const t = TR[j.id];
    for (let d = Math.max(from, j.start || 0); d < from + 21; d++) {
      if (!t.days.includes(cal(d).wd) || j.off[d] || j.done === d || j.md === d) continue;
      if (d === L().day && !['before', 'early', 'open', 'late'].includes(shiftInfo(d).k)) continue;
      return d;
    }
    return 0;
  }
  function needList(t, lv, j) {
    const nx = t.lv[lv + 1]; if (!nx) return null; const nd = nx.need || {}, l = L(), s = S(), out = [];
    if (j && nd.shifts) out.push({ t: '這一級上滿 ' + nd.shifts + ' 班', cur: Math.min(j.n, nd.shifts), n: nd.shifts, ok: j.n >= nd.shifts });
    if (j) out.push({ t: '績效 ' + (nd.perf || 70) + ' 以上', cur: Math.round(j.perf), n: nd.perf || 70, ok: j.perf >= (nd.perf || 70) });
    for (const k of Object.keys(nd.skill || {})) { const v = (l.skill || {})[k] || 0; out.push({ t: SKILL[k] + '經驗 ' + nd.skill[k], cur: Math.min(v, nd.skill[k]), n: nd.skill[k], ok: v >= nd.skill[k] }); }
    for (const id of [nd.cert, nd.degree].filter(Boolean)) out.push({ t: '「' + CO[id].cert + '」', cur: s.certs[id] ? 1 : 0, n: 1, ok: !!s.certs[id], cert: id });
    return out;
  }
  const qualifies = (t, lv) => { const nl = needList(t, lv - 1, null); return !!nl && nl.every(q => q.ok); };

  /* ---------- 正職：求職、錄取、離職 ---------- */
  function apply(id) {
    const s = S(), l = L(), t = TR[id]; if (!t) return;
    if (s.job && s.job.id === id) { toast('你已經在' + t.n + '上班了'); return; }
    if ((s.apply[id] || 0) > l.day) { sfx('error'); toast(dayLabel(s.apply[id]) + '以後才能再應徵' + t.n); return; }
    s.iv = { id, until: l.day + 3, at: l.day }; sfx('confirm');
    msg(short(t.boss), '收到你的履歷了！請在' + dayLabel(l.day + 3) + '前，到' + DNAME[t.did] + '的' + vName(t) + '找我面試（營業時間內都可以）。');
    toast('已投出履歷：' + t.n + '・三天內去面試'); save();
  }
  function leaveJob(why) {
    const s = S(), l = L(), j = s.job; if (!j) return; const t = TR[j.id];
    s.hist.push({ id: j.id, lv: j.lv, from: j.since, to: l.day, why, tot: j.tot || 0 }); if (s.hist.length > 30) s.hist.shift();
    s.job = null;
    if (why === 'quit') mile('離開' + t.n + '（' + lvT(t, j.lv) + '）', 'job');
    else if (why === 'fired') mile('被' + t.n + '請走了（' + lvT(t, j.lv) + '）', 'job');
    else if (why === 'retire') mile('從' + t.n + '退休（' + lvT(t, j.lv) + '）', 'job');
    else if (why === 'switch') mile('從' + t.n + '離職，準備換跑道', 'job');
  }
  function hire(t) {
    const s = S(), l = L(); if (s.job) leaveJob('switch');
    let lv = 0; while (lv < 2 && qualifies(t, lv + 1)) lv++;
    s.job = { id: t.id, lv, perf: 50, since: l.day, start: l.day + 1, n: 0, tot: 0, miss: 0, leave: 3, leaveS: cal().si, off: {} };
    s.iv = null; s.retired = false; cnt('hired'); s.maxlv = Math.max(s.maxlv || 0, lv + 1); s.topPay = Math.max(s.topPay || 0, payOf(t, lv));
    const first = nextShiftDay(l.day + 1);
    mile('錄取' + t.n + '，職位是' + lvT(t, lv), 'job');
    msg(short(t.boss), '恭喜錄取！' + (lv ? '你的證照和經驗很夠，直接從「' + lvT(t, lv) + '」做起。' : '') + (first ? dayLabel(first) + ' ' + hh(t.hours[0]) + ' 開始上班，' : '') + '記得準時打卡喔。');
    return { lv, first };
  }
  function fire(why) {
    const s = S(), l = L(), j = s.job, t = TR[j.id];
    msg(short(t.boss), why + '……很抱歉，我們只好請你離開了。之後想回來，一週後可以再應徵。');
    leaveJob('fired'); s.apply[t.id] = l.day + 7; toast('被' + t.n + '請走了'); save();
  }
  function quit() { const s = S(); if (!s.job) return; const t = TR[s.job.id]; msg(short(t.boss), '辭職的事我收到了。謝謝你這段時間的幫忙，有空回來坐坐。'); leaveJob('quit'); sfx('confirm'); save(); }
  function retire() {
    const s = S(), had = s.job; if (had) { const t = TR[had.id]; msg(short(t.boss), '恭喜退休！這些年辛苦了，記得常回來喝茶。'); leaveJob('retire'); } else mile('正式退休，開始過自己的節奏', 'job');
    s.retired = true; sfx('confirm'); toast(s.topPay ? '退休了：每週一會收到退休金 ' + money(pension()) : '退休了'); save();
  }
  const pension = () => Math.round((S().topPay || 0) * 2 / 10) * 10;
  function takeLeave(day) {
    const s = S(), j = s.job; if (!j) return ''; const t = TR[j.id];
    const kind = s.sick ? 'sick' : j.leave > 0 ? 'paid' : 'unpaid';
    j.off[day] = kind; if (kind === 'paid') j.leave--; if (kind === 'unpaid') j.perf = clamp(j.perf - 2, 0, 100); j.miss = 0;
    msg(short(t.boss), kind === 'sick' ? '收到，好好養病，不用擔心工作。' : kind === 'paid' ? '收到，' + dayWord(day) + '的特休幫你登記好了。' : '特休用完了，這次算事假喔。');
    sfx('confirm'); save(); return kind;
  }
  function missed(day) {
    const s = S(), j = s.job; if (!j || j.md === day || j.done === day || j.off[day]) return; const t = TR[j.id];
    if (s.sick) { j.off[day] = 'sick'; msg(short(t.boss), '聽說你感冒了，今天算你病假，好好休息。'); return; }
    j.md = day; j.miss = (j.miss || 0) + 1; j.perf = clamp(j.perf - 10, 0, 100); cnt('missed');
    if (j.miss >= 3) { fire('連續三次沒來上班，也沒有請假'); return; }
    msg(short(t.boss), j.miss === 2 ? '今天又沒看到你……再這樣下去，我們只好請你離開了。有事一定要先請假。' : '今天沒看到你來上班，還好嗎？有事記得先請假喔。');
  }

  /* ---------- 共用的大面板（上班、面試、上課、考試、看診） ---------- */
  let OV = null, busy = false;
  function ovOpen(cls) {
    ovClose(); const nvEl = NV() && NV().active() ? document.querySelector('.nv') : null, host = nvEl || document.getElementById('s-city') || document.body;
    const el = h('div', { class: 'lf-ov ' + (cls || ''), role: 'dialog', 'aria-modal': 'true' }), box = h('div', { class: 'lf-box px' }); el.append(box); host.append(el);
    OV = { el, box, back: document.activeElement, closable: true }; return OV;
  }
  function ovClose() { if (!OV) return; const o = OV; OV = null; o.el.remove(); try { if (o.back && o.back.isConnected && o.back.focus) o.back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  function ovFill(kids) { if (!OV) return; const box = OV.box; box.textContent = ''; for (const k of kids) if (k) box.append(k); box.scrollTop = 0; const f = box.querySelector('.lf-opt:not([aria-disabled="true"]), .lf-done, button'); if (f) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 30); }
  document.addEventListener('keydown', e => {
    if (!OV || !OV.el.isConnected || document.querySelector('.nm-game')) return;
    const st = ST(); if (st && st.busy && st.busy()) return;                                  // 劇情對話蓋在上面時讓它先處理
    if (e.key === 'Escape') { if (OV.closable && !busy) { ovClose(); refresh(); } e.preventDefault(); }
    else if (/^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) { const b = OV.box.querySelectorAll('.lf-opt')[+e.key - 1]; if (b) { e.preventDefault(); b.click(); } }
    e.stopPropagation();                                                                      // 場所的走路、互動鍵、手機快捷鍵都先不要動；按鈕的 Enter／空白鍵照常
  }, true);
  const head = (kicker, title, sub) => h('div', { class: 'lf-hd' }, [h('small', { text: kicker }), h('b', { text: title }), sub ? h('span', { text: sub }) : null]);
  function opt(k, t, sub, fn, why) {
    return h('button', { class: 'lf-opt px', 'aria-disabled': why ? 'true' : 'false', onclick: () => { if (busy && !OV) return; if (why) { sfx('error'); toast(why); return; } sfx('click'); fn(); } },
      [h('kbd', { text: k, 'aria-hidden': 'true' }), h('span', null, [h('b', { text: t }), sub ? h('small', { text: sub }) : null, why ? h('em', { text: why }) : null])]);
  }
  const doneBtn = (t, fn) => h('button', { class: 'btn primary px lf-done', text: t, onclick: () => { sfx('click'); ovClose(); if (fn) fn(); refresh(); } });
  function statLine() { const l = L(); return h('div', { class: 'lf-stats' }, Object.keys(STAT).map(k => { const v = Math.round(l.st[k]); return h('span', { class: v < 25 ? 'low' : '' }, [h('em', { text: STAT[k] }), h('i', { style: '--v:' + v + '%' }), h('small', { text: v })]); })); }
  function working(title, from, mins) {
    return new Promise(res => {
      const ms = reduced() ? 0 : clamp(700 + mins * 2, 900, 1700), clock = h('b', { text: fmtMin(from) });
      ovFill([head('IN PROGRESS', title, null), h('div', { class: 'lf-busy', role: 'status' }, [h('div', { class: 'lf-bar' }, [h('i', { style: '--ms:' + ms + 'ms' })]), h('p', null, [clock, ' → ', h('b', { text: fmtMin(from + mins) }), '（' + fmtM(mins) + '）'])])]);
      if (!ms) return res(); const t0 = performance.now();
      const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); clock.textContent = fmtMin(from + mins * k); if (k < 1 && OV) requestAnimationFrame(step); else res(); };
      requestAnimationFrame(step);
    });
  }
  function confirmOv(kicker, title, text, yes, no) {
    return new Promise(res => { ovOpen('lf-ask'); ovFill([head(kicker, title, null), h('p', { class: 'lf-p', text }), h('div', { class: 'lf-opts' }, [opt(1, yes, null, () => { ovClose(); res(true); }), opt(2, no, null, () => { ovClose(); res(false); })])]); });
  }
  const delta = (a, b) => { const d = Math.round(b) - Math.round(a); return d > 0 ? '+' + d : d < 0 ? '−' + Math.abs(d) : '±0'; };
  function sumRow(t, v, cls) { return h('div', { class: 'lf-row ' + (cls || '') }, [h('span', { text: t }), h('b', { text: v })]); }
  function statDelta(before) { const l = L(); return h('div', { class: 'lf-chg' }, Object.keys(STAT).map(k => { const a = Math.round(before[k]), b = Math.round(l.st[k]); return h('span', { class: b < a ? 'bad' : b > a ? 'good' : '' }, [STAT[k] + ' ', h('b', { text: a + '→' + b })]); })); }
  function bar(v, cls) { return h('div', { class: 'lf-meter ' + (cls || '') }, [h('i', { style: '--v:' + clamp(Math.round(v), 0, 100) + '%' })]); }
  function confetti() { if (reduced()) return null; const box = h('div', { class: 'lf-confetti', 'aria-hidden': 'true' }); for (let i = 0; i < 18; i++) box.append(h('i', { style: '--x:' + ((i * 37) % 100) + '%;--d:' + ((i * 53) % 900) + 'ms;--c:' + ['#FCEE0A', '#3FF6FF', '#FF3D94', '#6FF2B0'][i % 4] })); return box; }
  function banner(kicker, title, sub) { return h('div', { class: 'lf-banner' }, [confetti(), h('small', { text: kicker }), h('b', { text: title }), sub ? h('span', { text: sub }) : null]); }

  /* ---------- 上班 ---------- */
  function pickEvent(t, before) {
    if (Math.random() > 0.6) return null; const l = L();
    const ok = e => !e.when || (e.when === 'rain' ? l.weather === 'rain' : e.when === 'tired' ? before.energy < 40 : true);
    const own = ((D.TEVENTS || {})[t.id] || []).filter(ok), gen = (D.EVENTS || []).filter(ok);
    const pool = own.length && Math.random() < 0.5 ? own : gen; return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
  }
  function eventStep(E, ctx) {
    return new Promise(res => ovFill([head('WORK / EVENT', '工作中的小插曲', null), h('p', { class: 'lf-ev', text: fill(E.t, ctx) }),
      h('div', { class: 'lf-opts' }, E.ch.map((c, i) => opt(i + 1, fill(c.t, ctx), null, () => res(c))))]));
  }
  function shiftBrief() {
    const s = S(), j = s.job; if (!j) return; const t = TR[j.id], l = L(), info = shiftInfo();
    if (!canClock(info.k)) { sfx('error'); toast(info.why || '現在不能打卡'); return; }
    const now = nowAbs(), late = info.k === 'late', early = info.k === 'early', task = t.tasks[(l.day + hashS(t.id)) % t.tasks.length];
    const tired = l.st.energy < 20 ? '太累了（體力低於 20），今天就穩穩做吧' : s.sick && !s.sick.med ? '感冒中，今天別太勉強' : '';
    ovOpen('lf-work');
    ovFill([head('WORK / ' + DNAME[t.did] + '・' + t.n, '上班打卡 ' + fmtMin(l.min), lvT(t, j.lv) + '　' + hh(t.hours[0]) + '～' + hh(t.hours[1]) + '・每班 ' + money(payOf(t, j.lv))),
      h('div', { class: 'lf-brief' }, [h('p', null, ['今天的工作：', h('b', { text: task })]),
        late ? h('p', { class: 'warn', text: '遲到了 ' + (now - info.st) + ' 分鐘：績效 −3，薪水照實際上班的時間算。' }) : null,
        early ? h('p', { text: '提早到了，先換好衣服，' + hh(t.hours[0]) + ' 開工。' }) : null,
        s.sick && !s.sick.med ? h('p', { class: 'warn', text: '你還在感冒。今天也可以請病假，不會扣績效。' }) : null, statLine()]),
      h('p', { class: 'lf-q', text: '今天打算怎麼做？' }),
      h('div', { class: 'lf-opts' }, [
        opt(1, '全力以赴', '玩「' + (t.game.label || '工作') + '」，表現越好，績效和獎金越多・比較累', () => runShift('focus', task), tired),
        opt(2, '穩穩完成', '照平常的步調做完・績效 +2', () => runShift('steady', task)),
        opt(3, '放輕鬆一點', '心情 +6、比較不累・績效 −1', () => runShift('easy', task)),
        opt(4, s.sick ? '今天請病假' : '今天請假', s.sick ? '不扣績效' : j.leave > 0 ? '用一天特休（剩 ' + j.leave + ' 天）' : '特休用完了，算事假・績效 −2', () => { takeLeave(l.day); ovClose(); refresh(); toast('今天請了' + LEAVE_N[j.off[l.day]]); })]),
      h('button', { class: 'lf-link', text: '等一下再打卡', onclick: () => { ovClose(); refresh(); } })]);
  }
  async function runShift(mode, task) {
    if (busy || !OV) return; const s = S(), j = s.job; if (!j) return; const t = TR[j.id];
    busy = true; OV.closable = false;
    try {
      let score = null;
      if (mode === 'focus') {
        const r = await MINI().play(Object.assign({ pass: 60 }, t.game), { host: OV.el, title: (t.game.label || '工作') + '・' + t.n });
        if (!r) { busy = false; OV.closable = true; shiftBrief(); return; }
        score = r.score;
      }
      const l = L(), info = shiftInfo(), now = nowAbs();
      if (!canClock(info.k)) { ovClose(); toast(info.why || '現在不能打卡'); return; }
      const day0 = l.day; j.on = day0; const before = Object.assign({}, l.st), ctx = { boss: short(t.boss), co: short(t.co[(Math.random() * t.co.length) | 0] || t.boss) };
      const E = pickEvent(t, before), evc = E ? await eventStep(E, ctx) : null, fx = (evc && evc.fx) || {};
      const lateMin = Math.max(0, now - info.st), worked = info.en - Math.max(now, info.st), full = info.en - info.st, extra = fx.late || 0, span = info.en - now + extra;
      await working('上班中・' + task, l.min, span);
      j.done = day0; N().pass(span);
      let perf = 0, mood = 0, energy = 0, hunger = 0, bonus = 0; const notes = [];
      if (mode === 'focus') { perf += 2 + Math.round(5 * score / 100); bonus += 0.25 * score / 100; energy -= 6; notes.push('「' + (t.game.label || '工作') + '」' + score + ' 分'); }
      else if (mode === 'steady') perf += 2; else { perf -= 1; mood += 6; energy += 6; }
      if (has('pro')) perf += 2;
      if (lateMin > 15) { perf -= 3; notes.push('遲到 ' + lateMin + ' 分鐘'); }
      if (before.hunger < 20 || before.energy < 20) { perf -= 1; notes.push('狀態不太好'); }
      if (s.sick && !s.sick.med) { perf -= 1; if (!has('iron')) energy -= 4; notes.push('帶著感冒上班'); }
      const meal = worked >= 300 ? [12, 18].find(x => Math.max(now, info.st) < day0 * 1440 + x * 60 && info.en > day0 * 1440 + x * 60) : null;
      if (meal) { hunger += 22; mood += 2; notes.push(meal === 12 ? '午休吃了員工餐' : '晚餐時間吃了員工餐'); }
      perf += fx.perf || 0; mood += fx.mood || 0; energy += fx.energy || 0; hunger += fx.hunger || 0; bonus += fx.pay || 0;
      l.st.energy = clamp(l.st.energy + energy, 0, 100); l.st.mood = clamp(l.st.mood + mood, 0, 100); l.st.hunger = clamp(l.st.hunger + hunger, 0, 100);
      const pay = Math.round(payOf(t, j.lv) * (worked / full) * (1 + bonus) * ((full + extra) / full) / 10) * 10;
      flow(pay, t.n + '・薪水');
      const p0 = j.perf; j.perf = clamp(j.perf + perf, 0, 100); j.n++; j.tot = (j.tot || 0) + 1; j.done = day0; j.miss = 0; cnt('shifts'); cnt('earned', pay);
      /* 技能經驗：主要技能 +2（全力以赴又過關再 +1）、第二技能 +1，加上事件給的 */
      const gain = {}; const add = (k, v) => { if (!SKILL[k] || !v) return; gain[k] = (gain[k] || 0) + v; };
      add(t.skill[0], 2 + (score != null && score >= 60 ? 1 : 0)); add(t.skill[1], 1);
      for (const k of Object.keys(fx.skill || {})) add(k === 'main' ? t.skill[0] : k, fx.skill[k]);
      l.skill = l.skill || {}; for (const k of Object.keys(gain)) l.skill[k] = (l.skill[k] || 0) + gain[k];
      /* 熟悉度：主管每班 +1，同事有一半機會 +1；事件指定的人再 +1 */
      const nv = NV(), frs = [];
      if (nv && nv.frAdd) { const bump = (name, n) => { if (!name) return; nv.frAdd(name, n); frs.push(short(name)); };
        bump(t.boss, 1 + (fx.fr === 'boss' ? 1 : 0)); const co = t.co.find(x => short(x) === ctx.co); if (co && (fx.fr === 'co' || Math.random() < 0.5)) bump(co, 1); }
      s.topPay = Math.max(s.topPay || 0, payOf(t, j.lv));
      /* 升職 */
      let promo = null; const nl = needList(t, j.lv, j);
      if (nl && nl.every(q => q.ok)) { j.lv++; j.n = 0; j.perf = 55; s.maxlv = Math.max(s.maxlv || 0, j.lv + 1); s.topPay = Math.max(s.topPay || 0, payOf(t, j.lv)); cnt('promos'); s.c.promoD = l.day;
        promo = lvT(t, j.lv); mile('升任' + t.n + '的' + promo, 'promo');
        msg(short(t.boss), '恭喜你！從明天起，你就是我們的「' + promo + '」了。每班 ' + money(payOf(t, j.lv)) + '，繼續加油。'); }
      if (j.perf <= 0) { save(); ovFill([head('WORK / CLOCK OUT', '下班了', t.n), h('p', { class: 'lf-p warn', text: '這陣子的表現實在太低了。' + short(t.boss) + '把你叫進辦公室……' }), doneBtn('離開', () => fire('最近的表現一直沒有起色'))]); return; }
      checkAsp(); save(); refresh();
      const nd = nextShiftDay(day0 + 1), nl2 = needList(t, j.lv, j), miss = nl2 ? nl2.filter(q => !q.ok) : [];
      sfx(promo ? 'ring' : 'coin');
      ovFill([head('WORK / CLOCK OUT', promo ? '升職了！' : '下班了，今天辛苦了', t.n + '・' + lvT(t, j.lv)),
        promo ? banner('PROMOTION', promo, '每班 ' + money(payOf(t, j.lv)) + '・' + (j.lv + 1) + '／' + t.lv.length + ' 級') : null,
        evc ? h('div', { class: 'lf-evr' }, [h('small', { text: fill(E.t, ctx) + '　▸ ' + fill(evc.t, ctx) }), h('span', { text: fill(evc.r, ctx) })]) : null,
        h('div', { class: 'lf-sum' }, [sumRow('今天的薪水', money(pay), 'good'),
          h('div', { class: 'lf-row' }, [h('span', { text: '績效' }), h('b', { text: Math.round(p0) + ' → ' + Math.round(j.perf) + '（' + delta(p0, promo ? p0 + perf : j.perf) + '）' })]), bar(j.perf, j.perf >= 70 ? 'ok' : j.perf < 30 ? 'low' : ''),
          Object.keys(gain).length ? sumRow('技能經驗', Object.keys(gain).map(k => SKILL[k] + ' +' + gain[k]).join('、')) : null,
          frs.length ? sumRow('熟悉度', frs.map(n => n + ' +1').join('、')) : null,
          notes.length ? h('p', { class: 'lf-note', text: notes.join('・') }) : null, statDelta(before)]),
        miss.length && !promo ? h('p', { class: 'lf-p', text: '升職到「' + lvT(t, j.lv + 1) + '」還差：' + miss.map(q => q.t + (q.n > 1 ? '（' + q.cur + '/' + q.n + '）' : '')).join('、') }) : null,
        h('p', { class: 'lf-p dim', text: nd ? '下一班：' + dayLabel(nd) + ' ' + hh(t.hours[0]) + '～' + hh(t.hours[1]) : '' }),
        doneBtn('下班')]);
    } finally { busy = false; if (OV) OV.closable = true; }
  }

  /* ---------- 面試 ---------- */
  async function interview() {
    const s = S(), l = L(), iv = s.iv; if (!iv || busy) return; const t = TR[iv.id];
    if (iv.until < l.day) { s.iv = null; save(); toast('面試時間已經過了'); refresh(); return; }
    if (s.job && s.job.id !== t.id) { const ok = await confirmOv('INTERVIEW / ' + t.n, '要換工作嗎？', '你現在在' + TR[s.job.id].n + '當' + lvT(TR[s.job.id], s.job.lv) + '。這裡錄取的話，就會辭掉那邊的工作。', '繼續面試', '先不要'); if (!ok) return; }
    busy = true;
    try {
      ovOpen('lf-work'); OV.closable = false;
      ovFill([head('INTERVIEW / ' + t.n, '面試', short(t.boss) + '：「請坐，我們聊聊。」'), h('p', { class: 'lf-p', text: '回答 3 個問題，答對 2 題就錄取。' })]);
      const r = await MINI().play({ id: 'quiz', qs: t.iv, pick: 3, pass: 60 }, { host: OV.el, title: '面試・' + t.n });
      if (!r) { ovClose(); toast('面試先暫停了，' + dayLabel(iv.until) + '前都可以再來'); return; }
      N().pass(30); cnt('iv');
      if (r.score >= 60) {
        const res = hire(t); checkAsp(); save(); sfx('ring');
        ovFill([head('INTERVIEW / ' + t.n, '錄取了！', null), banner('HIRED', lvT(t, res.lv), t.n + '・每班 ' + money(payOf(t, res.lv))),
          h('p', { class: 'lf-evr', text: short(t.boss) + '：「歡迎加入！」' }),
          h('div', { class: 'lf-sum' }, [sumRow('上班時間', daysText(t.days) + ' ' + hh(t.hours[0]) + '～' + hh(t.hours[1])), sumRow('第一天', res.first ? dayLabel(res.first) : '—'), sumRow('特休', '每季 3 天')]),
          h('p', { class: 'lf-p dim', text: '上班時間前一小時到這裡打卡。有事不能來，記得先在手機「工作」請假。' }), doneBtn('好')]);
      } else {
        s.iv = null; s.apply[t.id] = l.day + 2; save(); sfx('error');
        msg(short(t.boss), '謝謝你來面試。這次先不錄取，兩天後歡迎再試一次。');
        ovFill([head('INTERVIEW / ' + t.n, '這次沒有錄取', null), h('p', { class: 'lf-p', text: short(t.boss) + '：「謝謝你今天來。我們覺得還可以再多了解一點，過兩天歡迎再試一次。」' }), h('p', { class: 'lf-p dim', text: dayLabel(l.day + 2) + '以後可以重新應徵。' }), doneBtn('好')]);
      }
    } finally { busy = false; if (OV) OV.closable = true; }
  }

  /* ---------- 進修 ---------- */
  const feeOf = c => Math.round(c.fee * (has('thrift') ? 0.8 : 1) / 10) * 10;
  const certCount = () => Object.keys(S().certs).filter(id => CO[id] && !CO[id].degree).length;
  function enrollWhy(c) {
    const s = S(), l = L();
    if (s.certs[c.id]) return '已經取得這張證照了'; if (s.edu[c.id]) return '已經在上這門課了';
    if (Object.keys(s.edu).length >= 2) return '同時最多上兩門課';
    if (c.needCert && certCount() < c.needCert) return '要先取得 ' + c.needCert + ' 張證照';
    if (l.money < feeOf(c)) return '錢不夠（學費 ' + money(feeOf(c)) + '）';
    return '';
  }
  function enroll(id) {
    const c = CO[id], s = S(), l = L(), why = enrollWhy(c); if (why) { sfx('error'); toast(why); return; }
    flow(-feeOf(c), c.n + '・學費'); s.edu[id] = { n: 0, last: 0, since: l.day }; cnt('enroll');
    msg(short(c.teacher), '歡迎報名「' + c.n + '」！' + hh(c.hours[0]) + '～' + hh(c.hours[1]) + '到' + DNAME[c.did] + '的' + vName(c) + '上課，一天一堂，一共 ' + c.sessions + ' 堂。');
    mile('報名「' + c.n + '」', 'edu'); sfx('confirm'); toast('報名好了：' + c.n); save();
  }
  function classWhy(c, e) {
    const l = L(), hr = l.min / 60;
    if (e.last === l.day) return '今天上過了，明天再來';
    if (hr < c.hours[0] || hr > c.hours[1] - c.len / 60) return '上課時間 ' + hh(c.hours[0]) + '～' + hh(c.hours[1]) + '（最後一堂 ' + hh(c.hours[1] - c.len / 60) + ' 開始）';
    if (l.st.energy < 10) return '太累了，先休息一下';
    return '';
  }
  async function attend(id) {
    const c = CO[id], s = S(), e = s.edu[id], l = L(); if (!c || !e || busy) return; const why = classWhy(c, e); if (why) { sfx('error'); toast(why); return; }
    busy = true;
    try {
      ovOpen('lf-class'); OV.closable = false; const before = Object.assign({}, l.st), topic = (c.degree ? TOPIC_M : TOPIC)[Math.min(e.n, (c.degree ? TOPIC_M : TOPIC).length - 1)];
      await working(c.n + '・第 ' + (e.n + 1) + ' 堂：' + topic, l.min, c.len);
      N().pass(c.len);
      const gain = {}; for (const k of Object.keys(c.skill)) gain[k] = Math.round(c.skill[k] * (has('scholar') ? 1.5 : 1));
      l.skill = l.skill || {}; for (const k of Object.keys(gain)) l.skill[k] = (l.skill[k] || 0) + gain[k];
      l.st.energy = clamp(l.st.energy - 6, 0, 100); l.st.mood = clamp(l.st.mood + 2, 0, 100);
      e.n++; e.last = l.day; cnt('classes');
      const nv = NV(); if (nv && nv.frAdd) nv.frAdd(c.teacher, 1);
      if (e.n >= c.sessions) msg(short(c.teacher), '「' + c.n + '」的課都上完了！準備好就來' + vName(c) + '考結業考吧。');
      checkAsp(); save(); sfx('confirm');
      ovFill([head('CLASS / ' + vName(c), '下課了', c.n + '・第 ' + e.n + '/' + c.sessions + ' 堂'),
        h('p', { class: 'lf-evr', text: short(c.teacher) + '：「' + (e.n >= c.sessions ? '這是最後一堂了，大家辛苦了。結業考加油！' : ['今天的重點回去記得複習。', '問得很好，下次我們再深入一點。', '大家越來越上手了。'][e.n % 3]) + '」' }),
        h('div', { class: 'lf-sum' }, [sumRow('今天學了', topic), sumRow('技能經驗', Object.keys(gain).map(k => SKILL[k] + ' +' + gain[k]).join('、'), 'good'), sumRow('熟悉度', short(c.teacher) + ' +1'),
          h('div', { class: 'lf-row' }, [h('span', { text: '進度' }), h('b', { text: e.n + ' / ' + c.sessions + ' 堂' })]), bar(e.n / c.sessions * 100, 'ok'), statDelta(before)]),
        e.n >= c.sessions ? h('p', { class: 'lf-p', text: '可以參加結業考了，考過就拿到「' + c.cert + '」。' }) : h('p', { class: 'lf-p dim', text: '明天 ' + hh(c.hours[0]) + '～' + hh(c.hours[1] - c.len / 60) + ' 之間可以上下一堂。' }),
        doneBtn('好')]);
    } finally { busy = false; if (OV) OV.closable = true; }
  }
  async function exam(id) {
    const c = CO[id], s = S(), e = s.edu[id], l = L(); if (!c || !e || busy) return;
    if (e.fail === l.day) { sfx('error'); toast('今天考過了，明天再來'); return; }
    busy = true;
    try {
      ovOpen('lf-class'); OV.closable = false;
      ovFill([head('EXAM / ' + vName(c), '結業考', c.n), h('p', { class: 'lf-p', text: '4 題問答，答對 3 題就及格。' })]);
      const r = await MINI().play({ id: 'quiz', qs: c.qs, pick: 4, pass: 60 }, { host: OV.el, title: '結業考・' + c.n });
      if (!r) { ovClose(); toast('考試先暫停了，準備好再來'); return; }
      N().pass(40); cnt('exams');
      if (r.score >= 60) {
        s.certs[id] = l.day; delete s.edu[id]; mile('取得「' + c.cert + '」', 'edu');
        msg(short(c.teacher), '恭喜通過結業考！「' + c.cert + '」已經寄到你的手機證照夾了。');
        const uses = TRACKS.flatMap(t => t.lv.map((q, i) => ({ t, q, i })).filter(x => x.q.need && (x.q.need.cert === id || x.q.need.degree === id)).map(x => x.t.n + '「' + x.q.t + '」'));
        checkAsp(); save(); sfx('ring');
        ovFill([head('EXAM / ' + vName(c), '及格了！', null), banner('CERTIFIED', c.cert, '分數 ' + r.score), uses.length ? h('p', { class: 'lf-p', text: '這張證照可以用在：' + uses.join('、') + '。' }) : null, doneBtn('收下')]);
      } else {
        e.fail = l.day; save(); sfx('error');
        ovFill([head('EXAM / ' + vName(c), '差一點點', null), h('p', { class: 'lf-p', text: short(c.teacher) + '：「這次差一點，回去複習一下，明天可以再考一次。」' }), doneBtn('好')]);
      }
    } finally { busy = false; if (OV) OV.closable = true; }
  }

  /* ---------- 健康：感冒、看診 ---------- */
  async function clinic() {
    const s = S(), l = L(); if (!s.sick || s.sick.med || busy) return; if (l.money < 300) { sfx('error'); toast('看診要 ' + money(300)); return; }
    busy = true;
    try {
      ovOpen('lf-class'); OV.closable = false; await working('看診中', l.min, 30); N().pass(30);
      flow(-300, '社區診所・看診'); s.sick.med = 1; s.sick.until = l.day; l.st.mood = clamp(l.st.mood + 4, 0, 100); save(); sfx('confirm');
      ovFill([head('CLINIC / 綠帶社區診所', '看完醫生了', null), h('p', { class: 'lf-evr', text: '溫護理師：「藥要按時吃，今天早點睡，明天就會好多了。」' }), h('p', { class: 'lf-p dim', text: '吃了藥，體力不會再掉得特別快；睡一覺就會好起來。（遊戲裡的虛構情節，不是醫療建議）' }), doneBtn('謝謝')]);
    } finally { busy = false; if (OV) OV.closable = true; }
  }

  /* ---------- 場所卡片上的額外選項 ---------- */
  function venueActs(v) {
    if (!ready()) return null; const s = S(), l = L(), out = [], j = s.job, t = j && TR[j.id];
    if (t && t.did === v.did && t.vid === v.id) {
      const info = shiftInfo();
      if (canClock(info.k)) out.push({ tag: 'WORK', cls: 'lf-sact lf-work', t: info.k === 'late' ? '上班打卡（遲到了！）' : '上班打卡', sub: t.n + '・' + lvT(t, j.lv) + '｜' + hh(t.hours[0]) + '～' + hh(t.hours[1]) + '・每班 ' + money(payOf(t, j.lv)), run: shiftBrief });
      else if (info.k !== 'none' && info.k !== 'past') out.push({ tag: 'WORK', cls: 'lf-sact lf-work', t: t.n + '・' + lvT(t, j.lv), sub: info.k === 'rest' || info.k === 'done' || info.k === 'leave' ? (nextShiftDay(l.day + 1) ? '下一班：' + dayLabel(nextShiftDay(l.day + 1)) + ' ' + hh(t.hours[0]) : '') : '', why: info.why, run: () => {} });
    }
    if (s.iv && TR[s.iv.id].did === v.did && TR[s.iv.id].vid === v.id) { const q = TR[s.iv.id];
      out.push({ tag: 'INTERVIEW', cls: 'lf-sact lf-iv', t: '參加面試：' + q.n, sub: short(q.boss) + '・回答 3 個問題・約 30 分', why: s.iv.until < l.day ? '面試時間已經過了' : '', run: interview }); }
    for (const id of Object.keys(s.edu)) { const c = CO[id], e = s.edu[id]; if (c.did !== v.did || c.vid !== v.id) continue;
      if (e.n >= c.sessions) out.push({ tag: 'EXAM', cls: 'lf-sact lf-edu', t: '結業考：' + c.n, sub: '4 題問答・及格拿到「' + c.cert + '」', why: e.fail === l.day ? '今天考過了，明天再來' : '', run: () => exam(id) });
      else out.push({ tag: 'CLASS', cls: 'lf-sact lf-edu', t: '上課：' + c.n + '（' + (e.n + 1) + '/' + c.sessions + '）', sub: fmtM(c.len) + '・' + skillText(c.skill), why: classWhy(c, e), run: () => attend(id) }); }
    if (s.sick && !s.sick.med && v.did === 'green' && v.id === 'clinic') out.push({ tag: 'CLINIC', cls: 'lf-sact lf-care', t: '看診拿藥', sub: '30 分・' + money(300) + '・睡一覺就會好', why: l.money < 300 ? '錢不夠（要 ' + money(300) + '）' : '', run: clinic });
    const jobs = TRACKS.filter(q => q.did === v.did && q.vid === v.id && !(j && j.id === q.id) && !(s.iv && s.iv.id === q.id));
    const crs = COURSES.filter(c => c.did === v.did && c.vid === v.id && !s.edu[c.id] && !s.certs[c.id]);
    if (jobs.length || crs.length) out.push({ tag: jobs.length ? 'HIRING' : 'COURSE', cls: 'lf-sact lf-info', t: [jobs.length ? '這裡在徵人' : '', crs.length ? '這裡有進修課' : ''].filter(Boolean).join('・'),
      sub: jobs.map(q => q.n + '：' + q.lv[0].t + '（每班 ' + money(q.lv[0].pay) + '）').concat(crs.map(c => c.n)).join('、'), run: () => infoHere(v, jobs, crs) });
    return out.length ? out : null;
  }
  function infoHere(v, jobs, crs) {
    ovOpen('lf-info');
    const draw = () => { const s = S();
      ovFill([head(DNAME[v.did] + '・' + v.n, jobs.length ? '職缺與課程' : '進修課程', null),
        ...jobs.map(t => trackCard(t, () => { draw(); refresh(); }, true)),
        ...crs.map(c => courseCard(c, () => { draw(); refresh(); })),
        s.iv && jobs.some(t => t.id === s.iv.id) ? h('p', { class: 'lf-p', text: '履歷投出去了，現在就可以在這裡面試。' }) : null,
        doneBtn('關閉')]); };
    draw();
  }

  /* ---------- 時間流逝 ---------- */
  let ticking = false, lastAsp = -1;
  function tick(o) {
    if (ticking || !ready()) return; ticking = true;
    try {
      const s = S(), l = L(), now = nowAbs();
      if (!s.v) adopt();
      if (window.__lifeOff) { s.lastMin = now; s.day = l.day; return; }   // 測試開關：只對時鐘，不扣帳單、不判缺勤（給只量別的系統的測試用）
      sample();
      const prev = typeof s.lastMin === 'number' ? s.lastMin : now; s.lastMin = now; effects(prev, now, o && o.sleep);
      if (!s.day) s.day = l.day;
      while (s.day < l.day) { s.day++; newDay(s.day); }
      if (!busy) checkShift();
      checkLife(now);
    } catch (e) { console.error('[life]', e); }
    finally { ticking = false; }
  }
  function adopt() {
    const s = S(), l = L(); s.v = 1; s.day = l.day; s.lm = Math.round(l.money); s.lastMin = nowAbs(); s.res = l.residence || '';
    mile('來到新霓市，住進' + (DNAME[l.district] || '城裡') + '的' + (l.residence || '新家'), 'life', 1);
    if (l.home && l.home.owned) s.own = 1;
    s.bdY = cal().y - (((cal().si * 14 + cal().dn) > (bday().si * 14 + bday().dn)) ? 0 : 1);   // 今年的生日如果已經過了，就不補過
  }
  function effects(a, b, sleep) {
    const s = S(), l = L(), span = b - a; if (span <= 0 || span > 2880) return;
    if (has('early') && !sleep) { let ov = 0; for (let d = Math.floor(a / 1440); d <= Math.floor(b / 1440); d++) ov += Math.max(0, Math.min(b, d * 1440 + 720) - Math.max(a, d * 1440 + 360)); if (ov > 0) l.st.energy = clamp(l.st.energy + ov / 60 * 0.96, 0, 100); }
    if (s.sick && !s.sick.med && !has('iron')) { l.st.energy = clamp(l.st.energy - span / 60, 0, 100); l.st.mood = clamp(l.st.mood - span / 120, 0, 100); }
    if (Object.keys(STAT).some(k => l.st[k] < 12)) s.c.lowD = l.day;
  }
  function newDay(d) {
    const s = S(), l = L(), c = cal(d);
    if (s.job) { const p = shiftInfo(d - 1); if (p.k === 'past') missed(d - 1); }
    if (s.job && s.job.leaveS !== c.si) { s.job.leave = 3; s.job.leaveS = c.si; }
    if (s.job) for (const k of Object.keys(s.job.off)) if (+k < d - 30) delete s.job.off[k];
    if (s.iv && s.iv.until < d) { const t = TR[s.iv.id]; msg(short(t.boss), '面試的時間過了，之後有興趣再投一次履歷吧。'); s.iv = null; }
    s.c.good = Object.keys(STAT).every(k => l.st[k] >= 50) ? (s.c.good || 0) + 1 : 0; s.c.goodMax = Math.max(s.c.goodMax || 0, s.c.good);
    if (s.sick && s.sick.until < d) { s.sick = null; toast('感冒好了！'); msg('人生手帳', '感冒好了，身體輕鬆多了。'); }
    else if (!s.sick) { let p = 0.012;                                                      // 每天有一點機率感冒（window.__lifeCalm：測試用，關掉）
      if (s.c.lowD >= d - 1) p += 0.12; if (l.weather === 'rain' && l.st.hygiene < 40) p += 0.04; if (has('iron')) p *= 0.3;
      if (!window.__lifeCalm && Math.random() < p) { s.sick = { d, until: d + 2 }; cnt('colds'); msg('人生手帳', '喉嚨有點痛、頭也昏昏的……好像感冒了。多休息，或去綠帶社區診所看看。' + (s.job ? '上班日可以在手機「工作」請病假。' : '')); toast('好像感冒了……'); } }
    if (c.wd === 0) weekly(d);
    birthday(d);
    s.likes = {};
    for (const k of Object.keys(s.dy)) if (+k < d - 28) delete s.dy[k];
    if (s.rem.w && s.rem.w < d - 1) s.rem = {};
  }
  function weekly(d) {
    const s = S(), l = L(), hm = l.home || {}, fac = HFAC[l.district] || 1;
    let bill = Math.round((180 + 120 * (HSIZE[hm.type] || 0)) * fac / 10) * 10; if (has('thrift')) bill = Math.round(bill * 0.7 / 10) * 10;
    let inc = 0, out = 0; for (let k = d - 7; k < d; k++) { const b = s.dy[k]; if (b) { inc += b[0]; out += b[1]; } }
    const paid = -flow(-bill, '水電網路費');
    let extra = '';
    if (has('saver')) { const it = Math.min(800, Math.round(l.money * 0.004)); if (it > 0) { flow(it, '存款利息'); extra += '存款利息 ' + money(it) + ' 已入帳。'; } }
    if (s.retired && s.topPay) { const p = pension(); flow(p, '退休金'); extra += '退休金 ' + money(p) + ' 已入帳。'; }
    const net = inc - out;
    msg('NEON BANK', '上週收入 ' + money(inc) + '、支出 ' + money(out) + '，' + (net >= 0 ? '結餘 +' : '透支 −') + num(Math.abs(net)) + '。本週水電網路費 ' + money(paid) + (paid < bill ? '（餘額不足，只扣到 ' + money(paid) + '）' : '') + ' 已自動扣款。' + extra);
  }
  function checkShift() {
    const s = S(), j = s.job; if (!j) return; const t = TR[j.id], l = L(), info = shiftInfo();
    if (info.k === 'over') missed(l.day);
    if ((info.k === 'before' || info.k === 'early') && s.rem.w !== l.day && nowAbs() >= info.st - 90) { s.rem.w = l.day; msg(short(t.boss), '今天 ' + hh(t.hours[0]) + ' 上班，' + DNAME[t.did] + '的' + vName(t) + '見。'); }
  }
  function checkLife(now) {
    const s = S(), l = L();
    if ((l.residence || '') !== (s.res || '')) { if (s.res) mile('搬到' + (DNAME[l.district] || '') + '的' + l.residence, 'home'); s.res = l.residence || ''; }
    if (l.home && l.home.owned && !s.own) { s.own = 1; mile('買下了自己的房子：' + (l.residence || ''), 'home'); }
    const st = ST(); if (st && st.festToday) { const ft = st.festToday(), key = ft && ft.id + ':' + cal().y; if (ft && st.state().e[ft.id] && !s.fest[key]) { s.fest[key] = 1; mile('參加了「' + ft.n + '」', 'fest'); } }
    if (now - lastAsp >= 20 || lastAsp < 0) { lastAsp = now; checkAsp(); }
  }

  /* ---------- 人生志向 ---------- */
  function homeValue() { const l = L(), hm = l.home; if (!hm || !hm.owned) return 0; return Math.round((HBUY[hm.type] || 0) * (HFAC[l.district] || 1) / 1000) * 1000; }
  const netWorth = () => Math.round(L().money + homeValue());
  function totalVenues() { try { const all = NV().all(); return Object.values(all).reduce((n, a) => n + a.length, 0); } catch (e) { return 0; } }
  function metric(k) {
    const l = L(), s = S(), nv = NV(), st = ST(), vv = (l.vs && l.vs.v) || {};
    switch (k) {
      case 'hired': return s.c.hired || 0;
      case 'maxlv': return s.maxlv || 0;
      case 'shifts': return s.c.shifts || 0;
      case 'certs': return certCount();
      case 'degree': return s.certs.master ? 1 : 0;
      case 'sk15': return Object.values(l.skill || {}).filter(v => v >= 15).length;
      case 'sk30': return Object.values(l.skill || {}).filter(v => v >= 30).length;
      case 'met': return nv && nv.metNames ? nv.metNames().length : 0;
      case 'fr6': case 'fr10': { if (!nv) return 0; const th = k === 'fr6' ? 6 : 10; return nv.npcNames().filter(n => nv.frOf(n) >= th).length; }
      case 'gift': return s.c.gift || 0;
      case 'money': return Math.round(l.money);
      case 'net': return netWorth();
      case 'owned': return l.home && l.home.owned ? 1 : 0;
      case 'venues': return Object.keys(vv).length;
      case 'allv': { const tot = totalVenues(); return tot && Object.keys(vv).length >= tot ? 1 : 0; }
      case 'dists': return new Set(Object.keys(vv).map(x => x.split('/')[0])).size;
      case 'stories': { if (!st || !st._stories) return 0; const e = st.state().e; return st._stories().filter(x => x.kind !== 'festival' && e[x.id]).length; }
      case 'recipes': return (l.recipes || []).length;
      case 'album': return (l.album || []).length;
      case 'fests': return Object.keys(s.fest).length;
      case 'good': return s.c.goodMax || 0;
      case 'plant': return (l.plant && l.plant.grow) || 0;
    }
    return 0;
  }
  function goalView(g) {
    if (g[0] === 'allv') { const tot = totalVenues(), cur = Object.keys((L().vs && L().vs.v) || {}).length; return { t: g[2], cur: Math.min(cur, tot), n: tot || 1, ok: !!tot && cur >= tot }; }
    const cur = metric(g[0]); return { t: g[2], cur: Math.min(cur, g[1]), n: g[1], ok: cur >= g[1] };
  }
  function checkAsp() {
    const s = S(), A = ASP[s.asp]; if (!A) return; let t = s.tiers[s.asp] || 0, got = 0;
    while (t < A.tiers.length && A.tiers[t].g.every(g => goalView(g).ok)) {
      const pts = (D.TIER_PTS || [])[t] || 100; s.pts += pts; t++; s.tiers[s.asp] = t; got++;
      mile('人生志向「' + A.n + '」第 ' + t + ' 階：' + A.tiers[t - 1].n, 'goal');
      msg('人生手帳', '達成「' + A.tiers[t - 1].n + '」！拿到 ' + pts + ' 人生點數，可以在手機「人生」裡換成特質。'); toast('人生志向達成：' + A.tiers[t - 1].n + '（+' + pts + ' 點）');
    }
    if (got) { sfx('ring'); save(); }
  }
  function setAsp(id) { const s = S(); if (!ASP[id]) return; const first = !s.asp; s.asp = id; mile((first ? '立下人生志向：' : '把人生志向改成：') + ASP[id].n, 'goal'); sfx('confirm'); checkAsp(); save(); }
  function buyPerk(id) { const s = S(), p = PK[id]; if (!p || s.perks[id]) return; if (s.pts < p.cost) { sfx('error'); toast('人生點數不夠（要 ' + p.cost + ' 點）'); return; } s.pts -= p.cost; s.perks[id] = L().day; mile('獲得特質「' + p.n + '」', 'perk'); sfx('ring'); toast('獲得特質：' + p.n); save(); }

  /* ---------- 場所引擎回報玩家做的事 ---------- */
  function acted(o) {
    if (!ready() || !o) return; const s = S(), l = L(), nv = NV();
    if (o.open) vctx = o.open.n;
    if (o.v && o.v.n) vctx = o.v.n;
    sample();
    if (o.talk) { cnt('talk'); if (has('warm') && nv && nv.frAdd) { if (s.c.talkD !== l.day) { s.c.talkD = l.day; s.c.talkN = 0; } if (s.c.talkN < 3) { s.c.talkN++; nv.frAdd(o.talk, 1); } } }
    if (o.gift) { cnt('gift'); if (has('giver') && nv && nv.frAdd) nv.frAdd(o.gift, 1); }
    if (o.frUp && o.lv >= 4) mile('和' + short(o.frUp) + '成為朋友', 'friend');
    if (o.talk || o.gift || o.frUp) checkAsp();
  }

  /* ---------- 居民說的話：跟你的工作、上課、身體有關，或他們這週的小事 ---------- */
  function lifeEvent(name, day) { const wk = Math.floor((day - 1) / 7), r = rng(hashS(name + '|wk' + wk)); if (r() > 0.22) return null; return (D.LIFE_EV || [])[(r() * (D.LIFE_EV || []).length) | 0] || null; }
  function npcSay(name) {
    if (!ready()) return ''; const s = S(), l = L(), j = s.job, t = j && TR[j.id];
    if (t && (name === t.boss || t.co.includes(name))) {
      const info = shiftInfo(), boss = name === t.boss;
      if (s.c.promoD && l.day - s.c.promoD <= 1) return boss ? '升職的事恭喜你，這是你自己努力來的。' : '聽說你升職了！今天要請大家喝飲料嗎？';
      if (info.k === 'before' || info.k === 'early' || info.k === 'open') return boss ? '今天 ' + hh(t.hours[0]) + ' 開工，準備好就去打卡吧。' : '早啊！今天也一起加油。';
      if (info.k === 'late') return boss ? '遲到了喔，快去打卡。' : '主管剛剛在找你！';
      if (info.k === 'done') return boss ? (j.perf >= 75 ? '今天做得很好，回去好好休息。' : '辛苦了，明天見。') : '下班啦，今天好累喔。';
      if (info.k === 'leave') return boss ? '今天不是請假嗎？好好休息啦。' : '你今天請假還跑來？';
      return boss ? (j.perf >= 75 ? '最近表現很穩定，繼續保持。' : j.perf < 40 ? '最近是不是有點累？有困難可以跟我說。' : '工作還習慣嗎？') : '休假也來這裡，你真的很喜歡這裡耶。';
    }
    for (const id of Object.keys(s.edu)) { const c = CO[id], e = s.edu[id]; if (c.teacher !== name) continue; return e.n >= c.sessions ? '準備好就來考結業考吧，你沒問題的。' : e.last === l.day ? '今天的課辛苦了，回去記得複習。' : '今天要上課嗎？第 ' + (e.n + 1) + ' 堂在等你。'; }
    if (s.iv && TR[s.iv.id].boss === name) return '你是來面試的吧？準備好了就跟我說。';
    const nv = NV(), fr = nv ? nv.frOf(name) : 0;
    if (fr >= 3) { const ev = lifeEvent(name, l.day); if (ev && hashS(name + '|' + l.day) % 3 === 0) return ev[1]; }
    if (s.sick && !s.sick.med && hashS(name + '|sick' + l.day) % 2 === 0) return '你臉色不太好，是不是感冒了？要多休息喔。';
    if (fr >= 6 && t && hashS(name + '|job' + l.day) % 4 === 0) return '聽說你在' + t.n + '上班？' + (j.lv >= 3 ? '已經是' + lvT(t, j.lv) + '了，好厲害。' : '加油喔！');
    if (fr >= 3 && hashS(name + '|bd' + l.day) % 2 === 0) { const b = bday(), c = cal(); if (b.si === c.si && b.dn === c.dn) return '今天是你生日吧？生日快樂！'; }
    return '';
  }

  /* ---------- 霓圈：城市新聞、居民的貼文 ---------- */
  function posts(day) {
    const s = S(), l = L(), a = look(), r = rng(hashS('feed|' + day + '|' + (a.cid || ''))), c = cal(day), out = [], nv = NV();
    const pick = arr => arr[(r() * arr.length) | 0];
    const news = (t, m, who, k) => out.push({ id: day + ':' + k, kind: 'news', who: who || '新霓日報', t, m });
    news(pick((D.NEWS || {})[c.s] || ['今天的城市很平靜。']), 7 * 60 + ((r() * 50) | 0), '新霓日報', 's');
    news((D.WDNEWS || [])[c.wd] || '', 9 * 60 + ((r() * 80) | 0), '新霓日報', 'w');
    if (day === l.day && (D.WXNEWS || {})[l.weather]) news(D.WXNEWS[l.weather], 6 * 60 + 30, '城市氣象台', 'x');
    const st = ST(); if (st && st.festToday && day === l.day) { const ft = st.festToday(); if (ft) news('今天是「' + ft.n + '」！' + DNAME[ft.fest.did] + '有特別活動，' + hh(ft.fest.hour[0]) + ' 開始。', 8 * 60, '霓圈官方', 'f'); }
    const tr = pick(TRACKS); if (tr) news(tr.n + '正在徵「' + tr.lv[0].t + '」（' + DNAME[tr.did] + '），每班 ' + money(tr.lv[0].pay) + '。想試試的人，打開手機「工作」看看。', 10 * 60 + 20, '人才招聘中心', 'j');
    const me = a.name || '新市民';
    for (const e of s.ms.filter(x => x.d === day)) {
      let t = '';
      if (e.k === 'promo') t = '【職場】' + me + e.t + '，同事們說：「實至名歸。」';
      else if (e.k === 'edu' && /^取得/.test(e.t)) t = '【進修】本期結業名單公布，' + me + e.t + '。';
      else if (e.k === 'job' && /^錄取/.test(e.t)) t = '【職場】歡迎新同事！' + me + e.t + '。';
      else if (e.k === 'job' && /退休/.test(e.t)) t = '【生活】' + me + e.t + '，大家祝福退休生活愉快。';
      else if (e.k === 'home') t = '【生活】' + me + e.t + '，鄰居們都來打招呼。';
      else if (e.k === 'bday') t = '【生日】今天是 ' + me + ' 的 ' + e.t + '，朋友們紛紛送上祝福。';
      if (t) out.push({ id: day + ':me:' + hashS(e.t), kind: 'news', who: '霓圈熱議', t, m: e.m != null ? e.m : 12 * 60, me: 1 });
    }
    if (nv) {
      const met = nv.metNames(), all = nv.npcNames(), authors = [];
      for (let i = 0; i < 7 && authors.length < 4; i++) { const pool = met.length && r() < 0.75 ? met : all, n = pick(pool); if (n && !authors.includes(n)) authors.push(n); }
      const j = s.job, job = j && TR[j.id];
      for (const n of authors) {
        const info = nv.npc(n); if (!info) continue; const lev = lifeEvent(n, day), vk = info.did + '/' + info.vid;
        let t;
        if (lev && r() < 0.6) t = lev[0];
        else { const mine = (job && job.did === info.did && job.vid === info.vid) || ((l.vs && l.vs.v && l.vs.v[vk]) && r() < 0.5);
          const pool = mine && r() < 0.45 ? (D.POSTS.me || []).filter(x => job || !/\{job\}/.test(x)) : (D.POSTS.any || []).concat((D.POSTS || {})[l.weather] || []);
          t = pick(pool.length ? pool : D.POSTS.any); }
        out.push({ id: day + ':p:' + hashS(n), kind: 'post', who: n, t: fill(t, { v: info.vn, season: c.sn, me: a.name || '新市民', job: job ? job.n : '' }), m: 8 * 60 + ((r() * 14 * 60) | 0), likes: 2 + ((r() * 40) | 0) });
      }
    }
    return out.filter(p => p.t && (day < l.day || p.m <= l.min)).sort((x, y) => y.m - x.m);
  }
  function feedEl() {
    const box = h('div', { class: 'lf lf-feed' }), l = L(), s = S(), nv = NV();
    const list = posts(l.day).concat(l.day > 1 ? posts(l.day - 1).map(p => Object.assign(p, { y: 1 })) : []);
    if (!list.length) { box.append(h('p', { class: 'lf-empty', text: '一大早，城市還在睡。晚一點再來看看。' })); return box; }
    for (const p of list) {
      const liked = !!s.likes[p.id], info = p.kind === 'post' && nv ? nv.npc(p.who) : null;
      let face = null; if (info && nv.npcFace) { try { face = nv.npcFace(info.p); } catch (e) { face = null; } }
      const likeBtn = p.kind === 'post' ? h('button', { class: 'lf-like' + (liked ? ' on' : ''), 'aria-pressed': String(liked), onclick: ev => { s.likes[p.id] = liked ? 0 : 1; if (!s.likes[p.id]) delete s.likes[p.id]; sfx('click'); N().save(); const b = ev.currentTarget, on = !!s.likes[p.id]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.querySelector('b').textContent = p.likes + (on ? 1 : 0); } }, ['讚 ', h('b', { text: p.likes + (liked ? 1 : 0) })]) : null;
      box.append(h('article', { class: 'lf-post ' + p.kind + (p.me ? ' me' : '') }, [
        face ? h('div', { class: 'lf-pface' }, [face]) : h('div', { class: 'lf-pface news', 'aria-hidden': 'true', text: p.kind === 'news' ? 'NEWS' : '' }),
        h('div', { class: 'lf-pb' }, [h('div', { class: 'lf-pw' }, [h('b', { text: short(p.who) }), h('small', { text: (p.kind === 'post' && p.who.includes('・') ? p.who.split('・').slice(1).join('・') + '・' : '') + (p.y ? '昨天 ' : '') + fmtMin(p.m) })]), h('p', { text: p.t }), likeBtn])]));
    }
    box.append(h('p', { class: 'lf-note', text: '遊戲內虛構的城市動態。認識的人越多，霓圈裡越熱鬧。' }));
    return box;
  }

  /* ---------- 手機畫面 ---------- */
  const TAB0 = { work: 'mine', school: 'mine', life: 'me' }, TAB = Object.assign({}, TAB0);      // 每次從手機首頁點進來，都從第一頁開始
  let TFILT = 'all', OPEN_TR = '';
  function tabs(kind, list, draw) {
    return h('div', { class: 'lf-tabs', role: 'tablist' }, list.map(([k, n]) => h('button', { role: 'tab', 'aria-selected': String(TAB[kind] === k), onclick: () => { TAB[kind] = k; sfx('click'); draw(); } }, [n])));
  }
  const chip = (t, cls) => h('span', { class: 'lf-chip ' + (cls || ''), text: t });
  function needRows(list) { return h('ul', { class: 'lf-need' }, list.map(q => h('li', { class: q.ok ? 'ok' : '' }, [h('i', { text: q.ok ? '✓' : '·', 'aria-hidden': 'true' }), h('span', { text: q.t }), q.n > 1 ? h('small', { text: q.cur + '/' + q.n }) : null]))); }
  function trackCard(t, redraw, compact) {
    const s = S(), l = L(), j = s.job, mine = j && j.id === t.id, ivNow = s.iv && s.iv.id === t.id, cool = (s.apply[t.id] || 0) > l.day, dream = (t.dream || []).includes(l.career) && l.career !== 'free';
    const open = compact || OPEN_TR === t.id;
    let btn;
    if (mine) btn = h('span', { class: 'lf-chip on', text: '你在這裡工作' });
    else if (ivNow) btn = h('span', { class: 'lf-chip lf-hot', text: '面試：' + dayLabel(s.iv.until) + '前' });
    else if (cool) btn = h('span', { class: 'lf-chip', text: dayLabel(s.apply[t.id]) + '後可再應徵' });
    else btn = h('button', { class: 'btn-s px primary', text: '應徵', onclick: () => { apply(t.id); redraw(); } });
    const start = (() => { let lv = 0; while (lv < 2 && qualifies(t, lv + 1)) lv++; return lv; })();
    return h('div', { class: 'lf-card track' + (mine ? ' mine' : '') }, [
      h('div', { class: 'lf-ct' }, [chip(t.field), dream ? chip('夢想職業', 'lf-hot') : null, h('small', { text: DNAME[t.did] + '・' + vName(t) })]),
      h('b', { class: 'lf-cn', text: t.n }), h('p', { class: 'lf-cd', text: t.desc }),
      h('div', { class: 'lf-kv' }, [h('span', null, ['班表 ', h('b', { text: daysText(t.days) + ' ' + hh(t.hours[0]) + '～' + hh(t.hours[1]) })]), h('span', null, ['起薪 ', h('b', { text: lvT(t, start) + '・每班 ' + money(payOf(t, start)) })]), h('span', null, ['最高 ', h('b', { text: t.lv[t.lv.length - 1].t + '・' + money(t.lv[t.lv.length - 1].pay) })])]),
      start ? h('p', { class: 'lf-tip', text: '你的證照和經驗夠，錄取後直接從「' + lvT(t, start) + '」做起。' }) : null,
      open ? h('ol', { class: 'lf-ladder' }, t.lv.map((q, i) => { const nd = q.need || {}, req = []; if (nd.shifts) req.push('上滿 ' + nd.shifts + ' 班'); for (const k of Object.keys(nd.skill || {})) req.push(SKILL[k] + ' ' + nd.skill[k]); for (const id of [nd.cert, nd.degree].filter(Boolean)) req.push((s.certs[id] ? '✓' : '') + CO[id].cert); if (nd.perf) req.push('績效 ' + nd.perf);
        return h('li', { class: (mine && j.lv === i ? 'now' : '') + (mine && j.lv > i ? ' past' : '') }, [h('b', { text: q.t }), h('span', { text: money(q.pay) }), req.length ? h('small', { text: req.join('・') }) : h('small', { text: '不用經驗' })]); })) : null,
      h('div', { class: 'lf-cf' }, [compact ? null : h('button', { class: 'lf-link', text: open ? '收起職涯階梯' : '看職涯階梯', 'aria-expanded': String(open), onclick: () => { OPEN_TR = open ? '' : t.id; sfx('click'); redraw(); } }), btn])]);
  }
  function courseCard(c, redraw) {
    const s = S(), why = enrollWhy(c), e = s.edu[c.id], done = s.certs[c.id];
    const uses = TRACKS.flatMap(t => t.lv.filter(q => q.need && (q.need.cert === c.id || q.need.degree === c.id)).map(q => t.n + '「' + q.t + '」'));
    let btn; if (done) btn = h('span', { class: 'lf-chip on', text: '已取得・' + dayLabel(done) }); else if (e) btn = h('span', { class: 'lf-chip lf-hot', text: '上課中 ' + e.n + '/' + c.sessions });
    else btn = h('button', { class: 'btn-s px primary', text: '報名・' + money(feeOf(c)), 'aria-disabled': why ? 'true' : 'false', title: why || null, onclick: () => { if (why) { sfx('error'); toast(why); return; } enroll(c.id); redraw(); } });
    return h('div', { class: 'lf-card course' + (done ? ' mine' : '') }, [
      h('div', { class: 'lf-ct' }, [chip(c.degree ? '學位' : '證照'), h('small', { text: DNAME[c.did] + '・' + vName(c) })]),
      h('b', { class: 'lf-cn', text: c.n }),
      h('div', { class: 'lf-kv' }, [h('span', null, ['課程 ', h('b', { text: c.sessions + ' 堂 × ' + fmtM(c.len) + '・一天一堂' })]), h('span', null, ['時間 ', h('b', { text: hh(c.hours[0]) + '～' + hh(c.hours[1]) + '（最後一堂 ' + hh(c.hours[1] - c.len / 60) + ' 開始）' })]), h('span', null, ['每堂 ', h('b', { text: skillText(Object.fromEntries(Object.entries(c.skill).map(([k, v]) => [k, Math.round(v * (has('scholar') ? 1.5 : 1))]))) })]), h('span', null, ['結業 ', h('b', { text: '「' + c.cert + '」' })])]),
      uses.length ? h('p', { class: 'lf-tip', text: '升職用得到：' + uses.join('、') }) : null,
      c.needCert ? h('p', { class: 'lf-tip', text: '報名條件：先取得 ' + c.needCert + ' 張證照' }) : null,
      why && !done && !e ? h('p', { class: 'lf-why', text: why }) : null,
      h('div', { class: 'lf-cf' }, [btn])]);
  }
  function goBtn(did, vid, label) {
    return h('button', { class: 'btn-s px', text: label || (curDist() === did ? '走進去' : '搭車去'), onclick: () => goTo(did, vid) });
  }
  const curDist = () => { const l = L(); return l.loc === 'home' ? '' : String(l.loc).split(':')[1]; };
  function goTo(did, vid) {
    closePhone();
    if (curDist() === did) { if (NV() && NV().open) NV().open(did, vid); }
    else { try { N().transit(did); } catch (e) { toast('先搭車到' + DNAME[did]); } }
  }

  const PANELS = {
    work(box, draw) {
      const s = S(), l = L(), j = s.job, t = j && TR[j.id];
      box.append(tabs('work', [['mine', '我的工作'], ['board', '招聘中心']], draw));
      if (TAB.work === 'board') {
        const ds = ['all', 'dream'].concat(Object.keys(DNAME));
        box.append(h('div', { class: 'lf-filt' }, ds.map(k => h('button', { 'aria-pressed': String(TFILT === k), onclick: () => { TFILT = k; sfx('click'); draw(); } }, [k === 'all' ? '全部' : k === 'dream' ? '夢想職業' : DNAME[k].replace('娛樂', '').replace('住宅', '')]))));
        if (['idol', 'singer', 'streamer', 'composer'].includes(l.career) && window.STARLIGHT && (TFILT === 'all' || TFILT === 'dream' || TFILT === 'harbor'))
          box.append(h('div', { class: 'lf-card star' }, [h('div', { class: 'lf-ct' }, [chip('星途', 'lf-hot'), h('small', { text: '星港娛樂區・星港經紀公司' })]), h('b', { class: 'lf-cn', text: 'STARLIGHT 星途' }), h('p', { class: 'lf-cd', text: '想當偶像、歌手、主播？到星港經紀公司試鏡，或直接打開 STARLIGHT，從練習生開始出道。' }), h('div', { class: 'lf-cf' }, [h('button', { class: 'btn-s px primary', text: '打開 STARLIGHT', onclick: () => { closePhone(); window.STARLIGHT.open(); } })])]));
        const list = TRACKS.filter(q => TFILT === 'all' || (TFILT === 'dream' ? (q.dream || []).includes(l.career) && l.career !== 'free' : q.did === TFILT));
        if (!list.length) box.append(h('p', { class: 'lf-empty', text: TFILT === 'dream' ? '登記時選的夢想職業，城裡暫時沒有對應的正職。看看其他工作吧。' : '這一區暫時沒有正職職缺。' }));
        for (const q of list) box.append(trackCard(q, draw));
        box.append(h('p', { class: 'lf-note', text: '應徵後三天內，到那個場所面試。錄取後照班表上班：上班前一小時起可以打卡，晚到兩小時就算曠職。各場所的打工（每天有次數上限）照常可以做。' }));
        return;
      }
      if (s.iv) { const q = TR[s.iv.id]; box.append(h('div', { class: 'lf-card lf-hot' }, [h('div', { class: 'lf-ct' }, [chip('面試', 'lf-hot'), h('small', { text: DNAME[q.did] + '・' + vName(q) })]), h('b', { class: 'lf-cn', text: q.n + '・' + q.lv[0].t }), h('p', { class: 'lf-cd', text: dayLabel(s.iv.until) + '前，營業時間內到' + vName(q) + '找' + short(q.boss) + '面試：回答 3 個問題，答對 2 題就錄取。' }), h('div', { class: 'lf-cf' }, [h('button', { class: 'lf-link', text: '取消應徵', onclick: () => { s.iv = null; save(); draw(); } }), goBtn(q.did, q.vid)])])); }
      if (t) {
        const info = shiftInfo(), nl = needList(t, j.lv, j), nd = nextShiftDay(l.day);
        const stTxt = { pre: info.why, rest: '今天休息', leave: info.why, done: '今天的班結束了', missed: info.why, before: hh(t.hours[0]) + ' 上班', early: '快開工了，可以打卡', open: '現在可以打卡', late: '遲到了！快去打卡', over: info.why }[info.k] || '';
        box.append(h('div', { class: 'lf-card job mine' }, [
          h('div', { class: 'lf-ct' }, [chip(t.field), h('small', { text: DNAME[t.did] + '・' + vName(t) })]),
          h('div', { class: 'lf-jt' }, [h('b', { text: lvT(t, j.lv) }), h('span', { text: t.n + '・' + (j.lv + 1) + '／' + t.lv.length + ' 級' })]),
          h('div', { class: 'lf-kv' }, [h('span', null, ['班表 ', h('b', { text: daysText(t.days) + ' ' + hh(t.hours[0]) + '～' + hh(t.hours[1]) })]), h('span', null, ['每班 ', h('b', { text: money(payOf(t, j.lv)) })]), h('span', null, ['特休 ', h('b', { text: '剩 ' + j.leave + ' 天（每季補滿 3 天）' })]), h('span', null, ['累計 ', h('b', { text: '上班 ' + (j.tot || 0) + ' 天・到職 ' + (l.day - j.since) + ' 天' })])]),
          h('div', { class: 'lf-row' }, [h('span', { text: '績效' }), h('b', { text: Math.round(j.perf) })]), bar(j.perf, j.perf >= 70 ? 'ok' : j.perf < 30 ? 'low' : ''),
          h('div', { class: 'lf-now' + (['early', 'open', 'late'].includes(info.k) ? ' lf-hot' : '') }, [h('span', { text: '今天：' + stTxt }), ['before', 'early', 'open', 'late'].includes(info.k) ? goBtn(t.did, t.vid) : null]),
          nl ? h('div', { class: 'lf-next' }, [h('small', { text: '升職到「' + lvT(t, j.lv + 1) + '」（每班 ' + money(payOf(t, j.lv + 1)) + '）' }), needRows(nl)]) : h('p', { class: 'lf-tip', text: '已經是這個職涯的最高職位了。' }),
          h('div', { class: 'lf-cf' }, [
            h('button', { class: 'btn-s px', text: '請假', 'aria-disabled': nd ? 'false' : 'true', onclick: () => { if (!nd) return; const k = takeLeave(nd); toast(dayWord(nd) + '請了' + LEAVE_N[k]); draw(); refresh(); } }),
            h('button', { class: 'btn-s px', text: '辭職', onclick: async () => { closePhone(); const ok = await confirmOv('WORK / ' + t.n, '確定要辭職嗎？', '辭掉' + t.n + '的「' + lvT(t, j.lv) + '」。之後想回來，要重新應徵、從頭做起。', '確定辭職', '再想想'); if (ok) { quit(); toast('辭職了'); } refresh(); } }),
            age() >= 60 ? h('button', { class: 'btn-s px', text: '退休', onclick: async () => { closePhone(); const ok = await confirmOv('LIFE / RETIRE', '要退休了嗎？', '退休後每週一會收到退休金（' + money(Math.round(Math.max(s.topPay || 0, payOf(t, j.lv)) * 2 / 10) * 10) + '），可以慢慢過自己的生活。', '退休', '再做一陣子'); if (ok) retire(); refresh(); } }) : null]),
          nd ? h('p', { class: 'lf-note', text: '請假會用在下一班：' + dayWord(nd) + (s.sick ? '（感冒中，算病假）' : j.leave > 0 ? '（用特休）' : '（特休用完，算事假）') }) : null]));
      } else if (s.retired) {
        box.append(h('div', { class: 'lf-card mine' }, [h('b', { class: 'lf-cn', text: '退休生活' }), h('p', { class: 'lf-cd', text: s.topPay ? '每週一會收到 ' + money(pension()) + ' 退休金。想再工作的話，招聘中心隨時歡迎。' : '想再工作的話，招聘中心隨時歡迎。' })]));
      } else {
        box.append(h('div', { class: 'lf-card' }, [h('b', { class: 'lf-cn', text: '還沒有正職' }), h('p', { class: 'lf-cd', text: '城裡十二個職涯在徵人：上班、升職、領固定薪水。也可以繼續在各場所打工。' }),
          h('div', { class: 'lf-cf' }, [age() >= 60 && !s.retired ? h('button', { class: 'btn-s px', text: '直接退休', onclick: () => { retire(); draw(); } }) : null, h('button', { class: 'btn-s px primary', text: '去招聘中心', onclick: () => { TAB.work = 'board'; sfx('click'); draw(); } })])]));
      }
      if (s.hist.length) { box.append(h('h4', { text: '工作紀錄' })); for (const q of s.hist.slice().reverse()) { const tt = TR[q.id]; if (!tt) continue; box.append(h('div', { class: 'lf-hist' }, [h('b', { text: tt.n + '・' + lvT(tt, q.lv) }), h('small', { text: fullDate(q.from) + ' ～ ' + fullDate(q.to) + '・上班 ' + (q.tot || 0) + ' 天・' + ({ quit: '辭職', fired: '被請走', retire: '退休', switch: '換工作' }[q.why] || '') })])); } }
    },
    school(box, draw) {
      const s = S();
      box.append(tabs('school', [['mine', '我的課程'], ['list', '課程目錄'], ['certs', '證照夾']], draw));
      if (TAB.school === 'list') { for (const c of COURSES) box.append(courseCard(c, draw)); box.append(h('p', { class: 'lf-note', text: '報名後到上課的地方，每天可以上一堂。上完全部的課就能考結業考，及格拿到證照。證照是很多職位升職的條件。' })); return; }
      if (TAB.school === 'certs') {
        const ids = Object.keys(s.certs).filter(id => CO[id]);
        if (!ids.length) box.append(h('p', { class: 'lf-empty', text: '證照夾還是空的。去「課程目錄」挑一門課吧。' }));
        for (const id of ids.sort((a, b) => s.certs[a] - s.certs[b])) { const c = CO[id]; box.append(h('div', { class: 'lf-cert' }, [h('small', { text: c.degree ? 'DEGREE' : 'CERTIFICATE' }), h('b', { text: c.cert }), h('span', { text: '新霓市・' + vName(c) + '・' + fullDate(s.certs[id]) })])); }
        return;
      }
      const ids = Object.keys(s.edu); const l = L();
      if (!ids.length) box.append(h('div', { class: 'lf-card' }, [h('b', { class: 'lf-cn', text: '目前沒有在上課' }), h('p', { class: 'lf-cd', text: '進修可以拿證照、累積技能經驗，很多職位升職都要證照。同時最多上兩門。' }), h('div', { class: 'lf-cf' }, [h('button', { class: 'btn-s px primary', text: '看課程目錄', onclick: () => { TAB.school = 'list'; sfx('click'); draw(); } })])]));
      for (const id of ids) { const c = CO[id], e = s.edu[id], why = e.n >= c.sessions ? (e.fail === l.day ? '今天考過了，明天再來' : '') : classWhy(c, e);
        box.append(h('div', { class: 'lf-card course mine' }, [h('div', { class: 'lf-ct' }, [chip(e.n >= c.sessions ? '結業考' : '上課中', 'lf-hot'), h('small', { text: DNAME[c.did] + '・' + vName(c) })]), h('b', { class: 'lf-cn', text: c.n }),
          h('div', { class: 'lf-row' }, [h('span', { text: '進度' }), h('b', { text: e.n + ' / ' + c.sessions + ' 堂' })]), bar(e.n / c.sessions * 100, 'ok'),
          h('p', { class: 'lf-cd', text: e.n >= c.sessions ? '課都上完了，到' + vName(c) + '考結業考，及格拿到「' + c.cert + '」。' : '到' + vName(c) + '上課：每天 ' + hh(c.hours[0]) + '～' + hh(c.hours[1] - c.len / 60) + ' 之間開始，一堂 ' + fmtM(c.len) + '。' }),
          why ? h('p', { class: 'lf-why', text: why }) : null, h('div', { class: 'lf-cf' }, [goBtn(c.did, c.vid)])])); }
    },
    life(box, draw) {
      const s = S(), l = L(), a = look();
      box.append(tabs('life', [['me', '檔案'], ['goal', '志向'], ['money', '收支'], ['time', '年表']], draw));
      if (TAB.life === 'goal') return lifeGoal(box, draw);
      if (TAB.life === 'money') return lifeMoney(box);
      if (TAB.life === 'time') return lifeTime(box);
      const ag = age(), sg = stageOf(ag), b = bday(), j = s.job, t = j && TR[j.id];
      let face = null; try { face = N().face(null, 'smile'); } catch (e) { face = null; }
      const nv = NV(), fr10 = nv ? nv.npcNames().filter(n => nv.frOf(n) >= 10).length : 0, met = nv ? nv.metNames().length : 0;
      box.append(h('div', { class: 'lf-prof' }, [face ? h('div', { class: 'lf-face' }, [face]) : null, h('div', null, [h('small', { text: 'CITIZEN LIFE' }), h('b', { text: a.name || '新市民' }), h('span', { text: ag + ' 歲・' + sg[1] }), h('em', { text: sg[2] })])]));
      box.append(h('div', { class: 'lf-kv grid' }, [
        h('span', null, ['生日 ', h('b', { text: '春夏秋冬'[b.si] + ' ' + b.dn + ' 日（' + (a.bMonth || 1) + '/' + (a.bDay || 1) + '）' })]),
        h('span', null, ['來到新霓市 ', h('b', { text: '第 ' + l.day + ' 天・第 ' + cal().y + ' 年' })]),
        h('span', null, ['住在 ', h('b', { text: (DNAME[l.district] || '') + '・' + (l.residence || '我的公寓') + (l.home && l.home.owned ? '（自有）' : '') })]),
        h('span', null, ['工作 ', h('b', { text: t ? t.n + '・' + lvT(t, j.lv) : s.retired ? '已退休' : '還沒有正職' })]),
        h('span', null, ['證照 ', h('b', { text: certCount() + ' 張' + (s.certs.master ? '・碩士' : '') })]),
        h('span', null, ['朋友 ', h('b', { text: fr10 + ' 位・認識 ' + met + ' 人' })]),
        h('span', null, ['淨資產 ', h('b', { text: money(netWorth()) })]),
        h('span', { class: s.sick && !s.sick.med ? 'warn' : '' }, ['身體 ', h('b', { text: s.sick ? (s.sick.med ? '吃過藥，明天會好' : '感冒中・多休息') : '健康' })])]));
      const td = todayEl(); if (td) box.append(td);
      box.append(h('h4', null, ['人生特質', h('small', { text: '　人生點數 ' + s.pts })]));
      box.append(h('p', { class: 'lf-note', text: '完成人生志向的每一階都會拿到人生點數。' }));
      for (const p of PERKS) { const own = !!s.perks[p.id];
        box.append(h('div', { class: 'lf-perk' + (own ? ' on' : '') }, [h('div', null, [h('b', { text: p.n }), h('small', { text: p.d })]), own ? h('span', { class: 'lf-chip on', text: '已擁有' }) : h('button', { class: 'btn-s px', 'aria-disabled': s.pts < p.cost ? 'true' : 'false', text: p.cost + ' 點', onclick: () => { buyPerk(p.id); draw(); } })])); }
    }
  };
  function lifeGoal(box, draw) {
    const s = S(), l = L(), A = ASP[s.asp];
    if (!A) { const sug = (D.DREAM_ASP || {})[l.career] || 'explorer'; box.append(h('p', { class: 'lf-p', text: '選一個人生志向。達成每一階會拿到人生點數，可以換成特質。之後隨時可以換，已經完成的不會消失。' }));
      for (const q of ASPS) box.append(h('div', { class: 'lf-card asp' + (q.id === sug ? ' lf-hot' : '') }, [q.id === sug ? h('div', { class: 'lf-ct' }, [chip('推薦', 'lf-hot')]) : null, h('b', { class: 'lf-cn', text: q.n }), h('p', { class: 'lf-cd', text: q.d }), h('p', { class: 'lf-tip', text: q.tiers.map(x => x.n).join(' → ') }), h('div', { class: 'lf-cf' }, [h('button', { class: 'btn-s px primary', text: '就是這個', onclick: () => { setAsp(q.id); draw(); } })])])); return; }
    const done = s.tiers[A.id] || 0;
    box.append(h('div', { class: 'lf-card asp mine' }, [h('div', { class: 'lf-ct' }, [chip('人生志向', 'lf-hot'), h('small', { text: '人生點數 ' + s.pts })]), h('b', { class: 'lf-cn', text: A.n }), h('p', { class: 'lf-cd', text: A.d }),
      h('div', { class: 'lf-pips' }, A.tiers.map((x, i) => h('span', { class: i < done ? 'ok' : i === done ? 'now' : '' }, [h('i', { text: i + 1 }), h('small', { text: x.n })]))),
      done < A.tiers.length ? h('div', { class: 'lf-next' }, [h('small', { text: '第 ' + (done + 1) + ' 階「' + A.tiers[done].n + '」・完成拿 ' + ((D.TIER_PTS || [])[done] || 100) + ' 點' }), needRows(A.tiers[done].g.map(goalView))]) : h('p', { class: 'lf-tip', text: '這個志向已經全部完成了！可以換一個新的志向繼續。' })]));
    box.append(h('h4', { text: '換一個志向' }));
    for (const q of ASPS) { if (q.id === A.id) continue; const dn = s.tiers[q.id] || 0;
      box.append(h('div', { class: 'lf-perk' }, [h('div', null, [h('b', { text: q.n + (dn ? '（已完成 ' + dn + ' 階）' : '') }), h('small', { text: q.d })]), h('button', { class: 'btn-s px', text: '換成這個', onclick: () => { setAsp(q.id); draw(); } })])); }
  }
  function lifeMoney(box) {
    const s = S(), l = L(), days = []; for (let d = l.day - 6; d <= l.day; d++) days.push(d);
    const vals = days.map(d => (d >= 1 && s.dy[d]) || [0, 0]), mx = Math.max(1, ...vals.map(v => Math.max(v[0], v[1])));
    const inc = vals.reduce((n, v) => n + v[0], 0), out = vals.reduce((n, v) => n + v[1], 0);
    box.append(h('div', { class: 'lf-kv grid' }, [h('span', null, ['錢包 ', h('b', { text: money(l.money) })]), h('span', null, ['淨資產 ', h('b', { text: money(netWorth()) })]), h('span', { class: 'good' }, ['七天收入 ', h('b', { text: money(inc) })]), h('span', { class: 'bad' }, ['七天支出 ', h('b', { text: money(out) })])]));
    box.append(h('div', { class: 'lf-chart', role: 'img', 'aria-label': '最近七天的收入與支出' }, days.map((d, i) => h('div', { class: 'lf-col' + (d === l.day ? ' today' : '') + (d < 1 ? ' lf-pre' : '') }, [h('div', { class: 'lf-bars' }, [h('i', { class: 'in', style: '--h:' + Math.round(vals[i][0] / mx * 100) + '%', title: '收入 ' + money(vals[i][0]) }), h('i', { class: 'out', style: '--h:' + Math.round(vals[i][1] / mx * 100) + '%', title: '支出 ' + money(vals[i][1]) })]), h('small', { text: d < 1 ? '·' : d === l.day ? '今天' : '週' + WD[cal(d).wd] })]))));
    box.append(h('p', { class: 'lf-legend' }, [h('i', { class: 'in' }), '收入　', h('i', { class: 'out' }), '支出']));
    const hm = l.home || {}, bill = Math.round(Math.round((180 + 120 * (HSIZE[hm.type] || 0)) * (HFAC[l.district] || 1) / 10) * 10 * (has('thrift') ? 0.7 : 1) / 10) * 10;
    box.append(h('div', { class: 'lf-bills' }, [h('b', { text: '固定開銷' }), h('span', { text: '水電網路：每週一 ' + money(bill) }), hm.rent ? h('span', { text: '房租：每 30 天 ' + money(hm.rent) }) : h('span', { text: hm.owned ? '房子是自己的，不用付房租' : '房租：見房產' }), s.job ? h('span', { text: '薪水：每次下班入帳（' + TR[s.job.id].n + '每班 ' + money(payOf(TR[s.job.id], s.job.lv)) + '）' }) : null, s.retired && s.topPay ? h('span', { text: '退休金：每週一 ' + money(pension()) }) : null]));
    box.append(h('h4', { text: '收支明細' }));
    const rows = s.led.slice(-30).reverse(); if (!rows.length) box.append(h('p', { class: 'lf-empty', text: '還沒有收支紀錄。' }));
    for (const r of rows) box.append(h('div', { class: 'lf-led ' + (r.v > 0 ? 'in' : 'out') }, [h('small', { text: dayLabel(r.d).split('・')[0] + ' ' + fmtMin(r.m) }), h('span', { text: r.t }), h('b', { text: (r.v > 0 ? '+' : '−') + num(Math.abs(r.v)) })]));
  }
  function lifeTime(box) {
    const s = S(); if (!s.ms.length) { box.append(h('p', { class: 'lf-empty', text: '人生年表還是空白的。' })); return; }
    const KN = { life: '生活', job: '工作', promo: '升職', edu: '進修', home: '住家', friend: '朋友', bday: '生日', goal: '志向', perk: '特質', fest: '節慶' };
    let y = 0; const ol = h('ol', { class: 'lf-time' });
    for (const e of s.ms.slice().reverse()) { const cy = cal(e.d).y; if (cy !== y) { y = cy; ol.append(h('li', { class: 'yr' }, [h('b', { text: '第 ' + y + ' 年' })])); }
      ol.append(h('li', { class: 'k-' + e.k }, [h('i', { text: KN[e.k] || '生活' }), h('div', null, [h('span', { text: e.t }), h('small', { text: dayLabel(e.d) })])])); }
    box.append(ol);
  }
  function panel(kind, tab) {
    const box = h('div', { class: 'lf lf-p-' + kind }); TAB[kind] = tab || TAB0[kind];
    const draw = () => { box.textContent = ''; try { (PANELS[kind] || (() => {}))(box, draw); } catch (e) { console.error('[life]', e); box.append(h('p', { class: 'lf-empty', text: '這個畫面出了點問題，關掉再打開試試。' })); } };
    if (ready()) { tick(); draw(); } else box.append(h('p', { class: 'lf-empty', text: '入城之後就可以用了。' }));
    return box;
  }

  /* ---------- 今天的行程（城市畫面、手機首頁） ---------- */
  function todayEl() {
    if (!ready()) return null; const s = S(), l = L(), rows = [], j = s.job, t = j && TR[j.id];
    if (t) { const info = shiftInfo();
      const st = { before: hh(t.hours[0]) + ' 上班', early: '快開工了，可以打卡', open: '現在可以打卡', late: '遲到了！快去打卡', done: '今天的班結束了', leave: info.why, missed: info.why, over: info.why, pre: info.why }[info.k];
      if (info.k === 'rest' || info.k === 'pre') { const nd = nextShiftDay(l.day + 1); rows.push({ tag: 'WORK', t: info.k === 'pre' ? t.n + '・即將到職' : '今天不用上班', s: nd ? '下一班：' + dayLabel(nd) + ' ' + hh(t.hours[0]) : '' }); }
      else if (st) rows.push({ tag: 'WORK', t: t.n + '・' + lvT(t, j.lv), s: hh(t.hours[0]) + '～' + hh(t.hours[1]) + '｜' + st, did: t.did, vid: t.vid, hot: canClock(info.k), go: ['before', 'early', 'open', 'late'].includes(info.k) });
    }
    if (s.iv) { const q = TR[s.iv.id]; rows.push({ tag: 'INTERVIEW', t: q.n + '面試', s: dayLabel(s.iv.until) + '前・' + DNAME[q.did] + '・' + vName(q), did: q.did, vid: q.vid, go: true, hot: true }); }
    for (const id of Object.keys(s.edu)) { const c = CO[id], e = s.edu[id]; if (e.last === l.day && e.n < c.sessions) continue;
      rows.push({ tag: e.n >= c.sessions ? 'EXAM' : 'CLASS', t: c.n + (e.n >= c.sessions ? '・結業考' : '・第 ' + (e.n + 1) + '/' + c.sessions + ' 堂'), s: DNAME[c.did] + '・' + vName(c) + '｜' + hh(c.hours[0]) + '～' + hh(c.hours[1] - c.len / 60) + ' 之間開始上課', did: c.did, vid: c.vid, go: true }); }
    if (s.sick) rows.push({ tag: 'HEALTH', t: s.sick.med ? '吃過藥了，明天會好起來' : '感冒中', s: s.sick.med ? '今天早點睡' : '多休息，或去綠帶社區診所看診', did: s.sick.med ? '' : 'green', vid: 'clinic', go: !s.sick.med });
    if (!rows.length) return null;
    const box = h('div', { class: 'lf-today' }, [h('span', { class: 'lbl', text: '今天的行程' })]);
    for (const r of rows) box.append(h('div', { class: 'lf-trow' + (r.hot ? ' lf-hot' : '') }, [h('i', { text: r.tag }), h('div', null, [h('b', { text: r.t }), r.s ? h('small', { text: r.s }) : null]), r.go && r.did ? goBtn(r.did, r.vid) : null]));
    return box;
  }
  const badge = k => { if (!ready()) return false; const s = S(), l = L(); if (k === 'work') return !!(s.iv || (s.job && canClock(shiftInfo().k))); if (k === 'school') return Object.keys(s.edu).some(id => s.edu[id].n >= CO[id].sessions && s.edu[id].fail !== l.day); if (k === 'life') return !s.asp; return false; };
  function refresh() { try { const nv = NV(); if (nv && nv.active() && nv.refresh) nv.refresh(); else if (N().refresh) N().refresh(); } catch (e) { /* 略過 */ } }

  /* ---------- 啟動：登記背包物品、把存檔包起來好記帳 ---------- */
  function boot() {
    const nv = NV(); if (nv && nv.items) Object.assign(nv.items(), ITEMS);
    const n = N(); if (n && n.item) for (const k of Object.keys(ITEMS)) n.item(k, ITEMS[k].n);
    if (n && n.save && !n.save.__lf) { const sv = n.save; n.save = function () { try { if (ready()) sample(); } catch (e) { /* 略過 */ } return sv.apply(this, arguments); }; n.save.__lf = 1; }
  }
  boot();

  window.NEON_LIFE = {
    tick, venueActs, npcSay, acted, panel, feedEl, todayEl, badge,
    state: S, age, bday, netWorth, shiftInfo, needList,
    _apply: apply, _hire: hire, _enroll: enroll, _setAsp: setAsp, _buyPerk: buyPerk, _newDay: newDay, _checkAsp: checkAsp, _metric: metric, _posts: posts, _flow: flow,
    _shift: shiftBrief, _interview: interview, _attend: attend, _exam: exam, _clinic: clinic, _quit: quit, _leave: takeLeave, _busy: () => busy, _ov: () => (OV ? OV.box : null)
  };
})();
