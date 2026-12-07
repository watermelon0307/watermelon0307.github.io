/* 桌寵的資料與規則（外殼的桌面桌寵和「桌寵小屋」頁面共用）。存在 localStorage：warmth.pet2（精靈）、warmth.pet2.cfg（桌面顯示設定）。
   陪伴值只會增加、離線不扣；每個來源每天有上限。四項狀態（飽食、心情、活力、清潔）會慢慢變化，離線時最低停在 20。
   成長方向（探索、創造、智慧，以及餵食、玩耍、作息、清潔的次數）決定分支進化能選哪些形態。 */
(function () {
  'use strict';
  if (window.PetStore) return;
  var KEY = 'warmth.pet2', CFG_KEY = 'warmth.pet2.cfg', MAX_PETS = 3;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function read(k) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  var STAGES = [
    { n: '蛋殼期', at: 0 }, { n: '初生期', at: 0 }, { n: '幼年期', at: 200 }, { n: '成長期', at: 1000 },
    { n: '成熟期', at: 3000 }, { n: '幻化期', at: 8000 }, { n: '覺醒期', at: 20000 }, { n: '永恆期', at: 50000 }
  ];
  // 陪伴值來源：amt 每次、cap 每天幾次；scope：'all' 每隻、'desk' 在桌面上的每隻、沒寫＝只有被照顧的那隻；wip＝還沒做
  var SRC = {
    login: { n: '每日首次登入', amt: 20, cap: 1, scope: 'all' },
    pat: { n: '摸頭', amt: 3, cap: 10 },
    feed: { n: '餵食', amt: 10, cap: 5 },
    music: { n: '一起聽音樂（連續 3 分鐘）', amt: 15, cap: 3, scope: 'desk' },
    focus: { n: '完成專注計時', amt: 30, cap: 4, scope: 'desk' },
    todo: { n: '完成待辦（備忘錄）', amt: 15, cap: 5, scope: 'desk' },
    diary: { n: '書寫電子手帳', amt: 20, cap: 1, scope: 'desk' },
    game: { n: '迷你遊戲', amt: 25, cap: 3 },
    find: { n: '發現新收藏品', amt: 30, cap: 3 },
    cook: { n: '製作桌寵料理', amt: 20, cap: 2 },
    special: { n: '特殊紀念日（生日、領養紀念日）', amt: 100, cap: 1, scope: 'self' },
    map: { n: '探索新地圖', amt: 40, wip: true },
    story: { n: '完成桌寵故事', amt: 50, wip: true }
  };
  var SRC_ORDER = ['login', 'pat', 'feed', 'music', 'focus', 'todo', 'diary', 'game', 'find', 'cook', 'special', 'map', 'story'];
  // 成長方向：顯示的三項 ＋ 決定分支的照顧次數
  var GROW = { explore: '探索值', create: '創造力', wisdom: '智慧值', food: '餵食', mood: '玩耍與音樂', energy: '作息', clean: '清潔' };
  var STAT = { full: '飽食度', mood: '心情值', energy: '活力值', clean: '清潔度' };
  var PERS = [
    ['lively', '活潑', '停不下來，最愛跑跳和玩球'], ['chill', '悠閒', '慢慢來，曬太陽、泡茶、發呆'], ['curious', '好奇', '什麼都想看看，常常歪頭'],
    ['shy', '害羞', '容易臉紅，喜歡躲在你旁邊'], ['tsun', '傲嬌', '嘴上說不要，其實很黏人'], ['foodie', '貪吃', '一天到晚想著點心'],
    ['artsy', '藝術', '喜歡畫畫、唱歌、做手帳'], ['scholar', '學者', '常常在看書、思考'], ['explorer', '探險', '想出門，喜歡地圖和寶物'],
    ['tidy', '愛乾淨', '常常整理毛、洗澡、掃地'], ['dreamer', '夢想家', '看星星、許願、魔法'], ['prank', '惡作劇', '戳你一下就跑，喜歡變魔術']
  ];
  // 收藏品（探險帶回來的）：每一個用不同的道具畫
  var ITEMS = [
    ['gem', '水晶碎片', '在溪邊撿到，裡面有一點點彩虹'], ['map', '古老地圖碎片', '畫著不存在的島'], ['letter', '花瓣信封', '沒有寄件人，聞起來像春天'],
    ['lantern', '螢火蟲燈', '晚上會自己亮起來'], ['crown', '迷你王冠', '剛好戴在耳朵中間'], ['wand', '流星魔杖', '揮一下會掉星屑'],
    ['orb', '預言水晶球', '裡面常常出現你的臉'], ['flask', '星砂藥水', '搖一搖會發光'], ['trophy', '探險獎盃', '頒給最勇敢的小精靈'],
    ['book', '魔法繪本', '每次翻開故事都不一樣'], ['carrot', '金色胡蘿蔔', '捨不得吃'], ['fishsnack', '銀色小魚乾', '夜影貓會偷偷多看兩眼'],
    ['gift', '神秘禮盒', '還沒打開，搖起來有叮噹聲'], ['camera', '古董相機', '拍出來的照片都有光暈'], ['guitar', '迷你吉他', '只有三根弦也彈得出歌'], ['kite', '彩虹風箏', '在山頂撿到的，線還在']
  ];
  var FOODS = [['cake', '草莓蛋糕'], ['onigiri', '飯糰'], ['strawberry', '草莓'], ['cookie', '巧克力餅乾'], ['fish', '烤魚'], ['icecream', '冰淇淋'], ['watermelon', '西瓜'], ['donut', '甜甜圈'], ['pudding', '布丁'], ['tea', '熱茶'], ['candy', '糖果'], ['mooncake', '月餅']];
  var WEAR = [['', '不戴'], ['bow', '蝴蝶結'], ['crown', '小王冠'], ['partyhat', '派對帽'], ['nightcap', '睡帽'], ['headband', '運動頭帶'], ['glasses', '圓框眼鏡'], ['sunglasses', '墨鏡'], ['scarf', '圍巾'], ['gradcap', '學士帽'], ['chefhat', '廚師帽'], ['santahat', '聖誕帽'], ['hardhat', '工地帽']];
  var PLATES = [['soft', '奶霜'], ['night', '夜幕'], ['glass', '玻璃'], ['tint', '跟著精靈的顏色']];
  var EGGS = {
    mimi: { n: '棉花蛋', colors: ['#FFE3EE', '#FFF1C9', '#E9E1FF', '#DFF5EA', '#FFFFFF'], patterns: ['dots', 'hearts', 'stripes'] },
    noir: { n: '幻影蛋', colors: ['#3D3566', '#2B2545', '#4A2E5E', '#1F2A4A', '#5A4A7A'], patterns: ['stars', 'zigzag', 'dots'] },
    lumi: { n: '虹晶蛋', colors: ['#BFF3EC', '#DCD0FF', '#CFE8FF', '#FFE0F0', '#E8FFD6'], patterns: ['crystal', 'stripes', 'stars'] }
  };
  var GLOSS = [['glossy', '亮面'], ['satin', '緞面'], ['pearl', '珍珠'], ['matte', '霧面']];

  // ---------------------------------------------------------------- 讀寫
  var subs = [];
  function load() {
    var d = read(KEY);
    if (!d || d.v !== 2 || !Array.isArray(d.pets)) d = { v: 2, pets: [], active: '', hatched: 0 };
    if (!Array.isArray(d.items)) d.items = [];
    d.pets.forEach(fix);
    return d;
  }
  function fix(p) {
    p.st = Object.assign({ full: 80, mood: 80, energy: 80, clean: 80 }, p.st || {});
    p.gr = Object.assign({ explore: 0, create: 0, wisdom: 0, food: 0, mood: 0, energy: 0, clean: 0 }, p.gr || {});
    p.forms = Array.isArray(p.forms) ? p.forms : [p.form];
    p.items = Array.isArray(p.items) ? p.items : [];
    p.log = Array.isArray(p.log) ? p.log : [];
    p.pal = p.pal && typeof p.pal === 'object' ? p.pal : {};
    p.day = p.day && p.day.d ? p.day : { d: today(), c: {} };
    p.stage = p.stage || 1;
    if (p.desk == null) p.desk = true;
    return p;
  }
  function save(d, why) { var ok = write(KEY, d); subs.forEach(function (f) { try { f(d, why); } catch (e) { /* 單一訂閱壞掉不影響其他 */ } }); return ok; }
  function mutate(fn, why) { var d = load(), r = fn(d); save(d, why); return r; }
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === CFG_KEY) subs.forEach(function (f) { try { f(load(), 'storage'); } catch (er) { /* 略過 */ } }); });

  var CFG0 = { size: 64, opacity: 1, plate: true, bubbles: true, stats: false, move: 'free', speed: 1, shadow: true, glow: true, fx: 1, avoidKb: true, avoidBtn: true, homeOnly: false, low: false, reduced: false, pos: {} };
  // 桌寵整體縮小（標準 96 → 64 px）：已經自己調過大小的，也一次縮成原本的三分之二
  (function shrinkOnce() { var c = read(CFG_KEY); if (!c || c.sz2) return; if (typeof c.size === 'number') c.size = Math.max(32, Math.round(c.size * 2 / 3)); c.sz2 = 1; write(CFG_KEY, c); })();
  function cfg() { return Object.assign({}, CFG0, read(CFG_KEY) || {}); }
  function setCfg(patch) { var c = Object.assign(read(CFG_KEY) || {}, patch); write(CFG_KEY, c); subs.forEach(function (f) { try { f(load(), 'cfg'); } catch (e) { /* 略過 */ } }); return c; }

  // ---------------------------------------------------------------- 衍生數值
  function lv(p) { return 1 + Math.floor((p.comp || 0) / 60); }
  function stageOf(p) { return p.stage || 1; }
  function nextAt(p) { var s = stageOf(p); return s >= 7 ? null : STAGES[s + 1].at; }
  // 狀態隨時間變化（離線也算，但最低 20；陪伴值不會扣）
  function tickStats(p, now) {
    now = now || Date.now();
    var last = p.seen || now, h = clamp((now - last) / 3600000, 0, 72);
    p.seen = now;
    if (h <= 0) return p;
    var hr = new Date(now).getHours(), night = hr < 7 || hr >= 23, floor = 20;
    p.st.full = clamp(p.st.full - 4 * h, floor, 100);
    p.st.clean = clamp(p.st.clean - 2.5 * h, floor, 100);
    p.st.mood = clamp(p.st.mood - 1.5 * h + (p.st.full > 60 && p.st.clean > 60 ? 0.8 * h : 0), floor, 100);
    p.st.energy = clamp(p.st.energy + (night ? 8 : -1.5) * h, floor, 100);
    return p;
  }
  function newDay(p) { var t = today(); if (p.day.d !== t) p.day = { d: t, c: {} }; return p.day; }
  function left(p, src) { var s = SRC[src]; if (!s || s.wip) return 0; newDay(p); return Math.max(0, s.cap - (p.day.c[src] || 0)); }

  // 拿陪伴值：回傳 [{ id, name, got }]；got＝0 代表今天這一項滿了
  function earn(src, petId, note) {
    var s = SRC[src]; if (!s || s.wip) return [];
    return mutate(function (d) {
      var list = s.scope === 'all' ? d.pets : s.scope === 'desk' ? d.pets.filter(function (p) { return p.desk && !p.away; }) : d.pets.filter(function (p) { return p.id === (petId || d.active); });
      return list.map(function (p) {
        var room = left(p, src), got = room > 0 ? s.amt : 0;
        if (got) {
          p.day.c[src] = (p.day.c[src] || 0) + 1;
          var before = p.comp || 0; p.comp = before + got;
          p.log.unshift({ t: Date.now(), src: src, amt: got, note: note || '' }); if (p.log.length > 80) p.log.length = 80;
          if (nextAt(p) != null && before < nextAt(p) && p.comp >= nextAt(p)) p.ready = 1;
        }
        return { id: p.id, name: p.name, got: got, ready: !!p.ready };
      });
    }, 'earn:' + src);
  }
  // 照顧動作對狀態與成長方向的影響（陪伴值另外用 earn 給）
  var CARE = {
    feed: { st: { full: 25, mood: 4 }, gr: { food: 1 } },
    bath: { st: { clean: 100, mood: 3 }, gr: { clean: 1 } },
    comb: { st: { clean: 12, mood: 4 }, gr: { clean: 1 } },
    play: { st: { mood: 20, energy: -10, full: -5 }, gr: { mood: 1 } },
    music: { st: { mood: 8 }, gr: { mood: 1 } },
    sleep: { st: { energy: 35 }, gr: { energy: 1 } },
    focus: { st: { energy: -6 }, gr: { wisdom: 1, energy: 1 } },
    todo: { gr: { wisdom: 1 } },
    diary: { st: { mood: 4 }, gr: { create: 1 } },
    cook: { st: { full: 15, mood: 6 }, gr: { create: 1, food: 1 } },
    explore: { st: { energy: -12, mood: 6 }, gr: { explore: 2 } },
    read: { gr: { wisdom: 1 } }, create: { gr: { create: 1 } }, wander: { gr: { explore: 1 } }, pat: { st: { mood: 3 } }
  };
  function care(kind, petId, opt) {
    var c = CARE[kind]; if (!c) return null;
    return mutate(function (d) {
      var list = opt && opt.desk ? d.pets.filter(function (p) { return p.desk && !p.away; }) : d.pets.filter(function (p) { return p.id === (petId || d.active); });
      list.forEach(function (p) {
        tickStats(p);
        Object.keys(c.st || {}).forEach(function (k) { p.st[k] = clamp(k === 'clean' && c.st[k] === 100 ? 100 : p.st[k] + c.st[k], 0, 100); });
        // 被動成長（在 App 裡做事）每天最多 12 次，避免掛著不動也一直長
        if (opt && opt.passive) { newDay(p); var n = p.day.c._pass || 0; if (n >= 12) return; p.day.c._pass = n + 1; }
        Object.keys(c.gr || {}).forEach(function (k) { p.gr[k] = (p.gr[k] || 0) + c.gr[k]; });
      });
      return list.length;
    }, 'care:' + kind);
  }

  // ---------------------------------------------------------------- 進化
  var BASE = { 4: 8, 5: 20, 6: 45 };
  function formsSeen(d) { var s = {}; d.pets.forEach(function (p) { p.forms.forEach(function (f) { s[f] = 1; }); }); return Object.keys(s).length; }
  // 下一階段可以選的形態：[{ f, ok, need:[{k,n,have,want}], score }]
  function options(p, d) {
    var R = window.PetRig; if (!R) return [];
    var ns = stageOf(p) + 1; if (ns > 7) return [];
    d = d || load();
    var list = R.FORMS[p.sp].filter(function (f) { return f.stage === ns; }).map(function (f) {
      var need = [], ok = true, score = 0;
      Object.keys(f.need || {}).forEach(function (k) {
        if (k === 'comp') return;
        var want = (f.need[k] || 1) * (BASE[ns] || 10), have = p.gr[k] || 0;
        need.push({ k: k, n: GROW[k] || k, have: have, want: want });
        if (have < want) ok = false;
        score += Math.min(1, have / want);
      });
      if (f.id === p.sp + '16') { var seen = formsSeen(d); need.push({ k: 'forms', n: '收集過的形態', have: seen, want: 10 }); if (seen < 10) ok = false; score += Math.min(1, seen / 10); }
      return { f: f, ok: ok, need: need, score: need.length ? score / need.length : 1 };
    });
    // 一個都沒達成：最接近的那個當預設路線，進化不會卡住
    if (list.length && !list.some(function (o) { return o.ok; })) { var best = list.slice().sort(function (a, b) { return b.score - a.score; })[0]; best.ok = true; best.fallback = true; }
    return list;
  }
  function canEvolve(p) { var at = nextAt(p); return at != null && (p.comp || 0) >= at; }
  function evolve(petId, formId) {
    return mutate(function (d) {
      var p = d.pets.filter(function (x) { return x.id === petId; })[0]; if (!p || !canEvolve(p)) return null;
      var o = options(p, d).filter(function (x) { return x.f.id === formId && x.ok; })[0]; if (!o) return null;
      p.stage = o.f.stage; p.form = o.f.id; if (p.forms.indexOf(o.f.id) < 0) p.forms.push(o.f.id);
      p.ready = 0; p.evos = (p.evos || []).concat([{ t: Date.now(), form: o.f.id }]);
      p.log.unshift({ t: Date.now(), src: 'evo', amt: 0, note: '進化成「' + o.f.n + '」' });
      return { pet: p, form: o.f };
    }, 'evolve');
  }

  // ---------------------------------------------------------------- 領養
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function adopt(o) {
    return mutate(function (d) {
      if (d.pets.length >= MAX_PETS) return null;
      var n = (d.hatched || 0) + 1; d.hatched = n;
      var p = fix({ id: uid(), sp: o.sp, name: o.name, nick: o.nick || '', bday: o.bday || today(), born: Date.now(), pers: o.pers || 'chill', form: o.sp + '01', forms: [o.sp + '01'], pal: o.pal || {}, egg: o.egg || null, comp: 0, stage: 1, desk: true, seen: Date.now(), cert: 'WP-' + String(new Date().getFullYear()).slice(2) + String(n).padStart(4, '0') + '-' + o.sp.toUpperCase() });
      p.log.unshift({ t: Date.now(), src: 'born', amt: 0, note: '在精靈領養中心孵化' });
      d.pets.push(p); d.active = p.id;
      return p;
    }, 'adopt');
  }
  function update(petId, patch) { return mutate(function (d) { var p = d.pets.filter(function (x) { return x.id === petId; })[0]; if (p) Object.assign(p, patch); return p; }, 'update'); }
  function release(petId) { return mutate(function (d) { d.pets = d.pets.filter(function (x) { return x.id !== petId; }); if (d.active === petId) d.active = d.pets[0] ? d.pets[0].id : ''; return true; }, 'release'); }

  // 探險：出門幾分鐘（這段時間不在桌面上），回來帶一樣收藏品；新的收藏品給陪伴值
  function explore(petId, mins) {
    return mutate(function (d) {
      var p = d.pets.filter(function (x) { return x.id === petId; })[0]; if (!p || p.away) return null;
      tickStats(p); if (p.st.energy < 25) return { tired: true };
      p.away = Date.now() + mins * 60000; p.awayAt = Date.now();
      p.log.unshift({ t: Date.now(), src: 'explore', amt: 0, note: '出門探險 ' + mins + ' 分鐘' });
      return { until: p.away };
    }, 'explore');
  }
  function settle() {
    var d = load(), now = Date.now(), due = d.pets.filter(function (p) { return p.away && now >= p.away; });
    if (!due.length) return [];
    var out = due.map(function (p) {
      var have = d.items.map(function (i) { return i.id; }), fresh = ITEMS.filter(function (it) { return have.indexOf(it[0]) < 0; });
      var pool = fresh.length && Math.random() < 0.8 ? fresh : ITEMS, it = pool[Math.floor(Math.random() * pool.length)], isNew = have.indexOf(it[0]) < 0;
      if (isNew) d.items.push({ id: it[0], t: now, by: p.id });
      p.away = 0; p.lastFind = { id: it[0], t: now, isNew: isNew };
      tickStats(p); p.st.energy = clamp(p.st.energy - 12, 0, 100); p.st.mood = clamp(p.st.mood + 6, 0, 100); p.gr.explore = (p.gr.explore || 0) + 2;
      p.log.unshift({ t: now, src: 'back', amt: 0, note: '探險回來，帶回「' + it[1] + '」' + (isNew ? '（新收藏）' : '') });
      return { id: p.id, name: p.name, item: it, isNew: isNew };
    });
    save(d, 'settle');
    out.forEach(function (r) { if (r.isNew) { var e = earn('find', r.id, r.item[1]); r.got = e[0] ? e[0].got : 0; } });
    return out;
  }

  // 每天第一次打開、紀念日
  function dailyLogin() {
    var d = load(), t = today(), md = t.slice(5), out = [];
    if (!d.pets.length || d.login === t) return out;
    d.login = t; save(d, 'login');
    out = out.concat(earn('login'));
    d = load();
    d.pets.forEach(function (p) {
      var bd = String(p.bday || '').slice(5), adopted = today(new Date(p.born)).slice(5), born = today(new Date(p.born));
      if (born !== t && ((bd && bd === md) || adopted === md)) { var r = earn('special', p.id, bd === md ? '生日' : '領養紀念日'); out = out.concat(r.map(function (x) { x.special = bd === md ? 'bday' : 'anniv'; return x; })); }
    });
    return out;
  }

  // 精靈的外觀（給 PetRig / PetAnims）
  function spec(p, form) { var lk = lookOf(p); return { sp: p.sp, form: form || p.form, pal: p.pal || {}, mat: p.mat || null, gloss: p.gloss == null ? 0.55 : p.gloss, look: lk }; }

  // ---------------------------------------------------------------- 自訂捏人的造型槽位（os/PetMaker.html 編輯；os/pet-look.js 畫）
  // 存在 localStorage：warmth.pet2.looks ＝ { v: 1, slots: [{ id, name, at, look }] }；精靈身上的 p.look ＝ 穿著哪一個槽位（空字串＝原本的樣子）
  var LOOK_KEY = 'warmth.pet2.looks', MAX_SLOTS = 12, lookCache = null;
  function looks() {
    if (lookCache) return lookCache;
    var d = read(LOOK_KEY);
    if (!d || d.v !== 1 || !Array.isArray(d.slots)) d = { v: 1, slots: [] };
    d.slots = d.slots.filter(function (x) { return x && x.id && x.look && typeof x.look === 'object'; });
    lookCache = d; return d;
  }
  function saveLooks(d) {
    var ok = write(LOOK_KEY, { v: 1, slots: (d.slots || []).slice(0, MAX_SLOTS).map(function (x) { return { id: x.id, name: x.name, at: x.at, look: x.look }; }) });
    lookCache = null;
    if (ok) subs.forEach(function (f) { try { f(load(), 'looks'); } catch (e) { /* 略過 */ } });
    return ok;
  }
  function lookOf(p) {
    if (!p || !p.look) return null;
    var sl = looks().slots.filter(function (x) { return x.id === p.look; })[0];
    if (!sl) return null;
    if (window.PetLook && !sl._pre) { sl._pre = 1; window.PetLook.preload(sl.look); }
    return sl.look;
  }
  window.addEventListener('storage', function (e) { if (e.key === LOOK_KEY || e.key === null) { lookCache = null; subs.forEach(function (f) { try { f(load(), 'storage'); } catch (er) { /* 略過 */ } }); } });

  window.PetStore = {
    KEY: KEY, MAX: MAX_PETS, STAGES: STAGES, SRC: SRC, SRC_ORDER: SRC_ORDER, GROW: GROW, STAT: STAT, PERS: PERS, ITEMS: ITEMS, FOODS: FOODS, WEAR: WEAR, PLATES: PLATES, EGGS: EGGS, GLOSS: GLOSS,
    load: load, save: save, mutate: mutate, cfg: cfg, setCfg: setCfg, today: today,
    lv: lv, stageOf: stageOf, nextAt: nextAt, tickStats: tickStats, left: left,
    earn: earn, care: care, options: options, canEvolve: canEvolve, evolve: evolve,
    adopt: adopt, update: update, release: release, dailyLogin: dailyLogin, spec: spec, explore: explore, settle: settle,
    LOOK_KEY: LOOK_KEY, MAX_SLOTS: MAX_SLOTS, looks: looks, saveLooks: saveLooks, lookOf: lookOf,
    pet: function (id) { var d = load(); return d.pets.filter(function (p) { return p.id === (id || d.active); })[0] || d.pets[0] || null; },
    subscribe: function (f) { subs.push(f); return function () { subs = subs.filter(function (g) { return g !== f; }); }; }
  };
})();
