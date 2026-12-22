/* 餘溫 WARMTH OS · 角色卡（社群角色庫的公開版）
 *
 * 上傳與下載用同一種格式：{ app: 'warmth', kind: 'character', v: 1, name, data }，data 就是 POST /api/characters 收的 data
 * （角色創建 → 匯入讀 .json 也認得這種格式：create.js 的 fromCard 走「餘溫後端的格式」）。頭像另外放在資料列的 avatar（壓過的小圖）。
 *
 *   WarmthCard.eligible(ch)                  → { ok, code, msg }        這個角色能不能上傳（官方、紀念、虛擬自我、從社群認識的都不行）
 *   WarmthCard.rate(ch, relTrack)            → { ok, code, msg, track, band, age, minorLike, family, adult: [...] }   分級：能不能放進全年齡的公開角色庫
 *   WarmthCard.publicCard(ch, opt)           → { card, kept: [...], removed: [...], scrubbed }   用白名單做公開版（不在白名單的一律不帶）
 *     公開版的長度比角色本身短（資料庫一張卡最多 60KB）：人設 2000、背景 4000、補充設定 6000 字；標籤 10、口頭禪 100、秘密 10 個（每個 200 字）
 *   WarmthCard.checkText(card, meta)         → [{ field, label, why }]   公開文字的過濾：露骨／成人、網址、電話與聯絡帳號
 *   WarmthCard.importBody(row)               → { name, kind: 'custom', avatar, data }   「認識 TA」：用公開版建立一個新的、屬於自己的角色
 *   WarmthCard.shrinkAvatar(src, fetcher)    → Promise<dataURL>         頭像壓成 256px 的 webp（不支援就 jpeg），200KB 以內
 *   WarmthCard.guessCategory(ch) / CATS / REPORTS / LIMITS / fileCard(row)
 *
 * 分級規則（跟 rating.js 同一套，見 docs/community-library.md）：
 *   · 戀愛向只給「填了年齡、滿 18、看起來也不像未成年」的角色；未成年或像未成年的角色帶著戀愛設定 → 不能上傳（請先改成非戀愛關係）。
 *   · 設定裡有露骨、成人向的內容 → 不能上傳（公開角色庫是全年齡的，沒有成人專區）。18+ 模式是每個人自己的設定，不會跟著角色卡走。
 *   · 親情線（familyLock）的角色：認識 TA 之後照樣鎖在親情線。
 */
(function (root) {
  'use strict';
  var RT = root.WarmthRating || null;

  var CATS = [
    { k: 'urban', zh: '現代都市', c: '#9FC4FF' },
    { k: 'ancient', zh: '古風', c: '#E3C69A' },
    { k: 'fantasy', zh: '幻想', c: '#C7B3F5' },
    { k: 'scifi', zh: '科幻', c: '#7FE3E0' }
  ];
  var REPORTS = [
    ['minor', '涉及未成年人'], ['sexual', '色情或露骨'], ['real_person', '冒充真實存在的人'],
    ['copyright', '盜用別人的角色或圖片'], ['hate', '仇恨、騷擾或暴力'], ['spam', '廣告或垃圾內容'], ['other', '其他']
  ];
  var LIMITS = { name: 40, intro: 200, note: 300, fanNote: 80, credit: 20, tags: 8, tag: 12, avatarChars: 150000, avatarPx: 256 };

  // ---------- 小工具 ----------
  function chars(t) { return Array.from(String(t == null ? '' : t)); }
  function clip(t, n) { var c = chars(typeof t === 'string' ? t.trim() : t == null ? '' : String(t)); return c.length > n ? c.slice(0, n).join('') : c.join(''); }
  function arr(v, n, len) { return (Array.isArray(v) ? v : []).map(function (x) { return clip(x, len); }).filter(Boolean).slice(0, n); }
  function num(v, lo, hi) { var x = Number(v); return isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : undefined; }
  function ageNum(a) { if (RT && RT.ageNum) return RT.ageNum(a); var m = String(a == null ? '' : a).match(/\d{1,3}/); return m ? Number(m[0]) : null; }
  function band(a) { var n = ageNum(a); return n === null ? 'unknown' : n >= 18 ? 'adult' : 'minor'; }
  function drop(o) { Object.keys(o).forEach(function (k) { var v = o[k]; if (v === undefined || v === '' || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) delete o[k]; }); return o; }

  // ---------- 規則用的字 ----------
  var ROMANCE_RE = /男友|女友|男朋友|女朋友|戀人|情人|愛人|伴侶|交往|曖昧|暗戀|喜歡的人|老公|老婆|丈夫|妻子|夫妻|結婚|未婚夫|未婚妻|情侶|另一半|對象|初戀|戀愛|lover|girl ?friend|boy ?friend|wife|husband|darling/i;
  // 看起來像未成年：只看年齡、職業、外貌、簽名、標籤（背景故事裡寫「高中時期」不算）
  var MINOR_RE = /未成年|國中生|國小生|初中生|高中生|中學生|小學生|國[一二三]生|高[一二三]生|蘿莉|正太|loli|shota/i, MINOR_JK = /\b(JK|JC|JS)\b/;
  var MINOR_AGE_RE = /(外表|看起來|看上去|外貌|身體|心智|心理)[^，。,.]{0,6}(\d{1,2})\s*[歲岁]/;
  // 露骨、成人向：公開角色庫是全年齡的
  // （「上床睡覺」「調教機器」「露骨的嘲諷」這種日常用法很多，不列；英文字要整個字才算，smile、Sussex 不會被擋）
  var ADULT_RE = /R-?18|18\s*禁|十八禁|18\s*\+|NSFW|成人向|限制級|色情|情色|性愛|做愛|性交|性行為|性關係|性奴|性服務|性玩具|炮友|砲友|床伴|約炮|一夜情|援交|裸體|裸照|全裸|肉文|H文|高H|陰莖|陰道|肉棒|乳頭|自慰|口交|強暴|強姦|迷姦|亂倫|\b(sex|porn|hentai|erotic|nude|nsfw)\b/i, ADULT_CS = /\bSM\b/;
  // App 裡虛構的社群網站 ANGEL.NET 不算網址
  var URL_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]{2,}\.(com|net|org|cn|tw|hk|io|me|xyz|top|cc|co|app|link|ly)\b/i, FICTION_HOST = /ANGEL\.NET/gi;
  var PHONE_RE = /(?:\+?\d[\d\s-]{7,}\d)/;
  var CONTACT_RE = /(微信|wechat|vx|wx|qq|line|ig|instagram|telegram|tg|discord|推特|twitter|抖音|小紅書|微博)\s*(號|帳號|账号|id|ID)?\s*[:：]?\s*[A-Za-z0-9_.-]{5,}/i;

  // ---------- 能不能上傳 ----------
  function eligible(ch) {
    var d = (ch && ch.data) || {};
    if (!ch || !ch.id) return { ok: false, code: 'none', msg: '找不到這個角色' };
    if (ch.kind === 'official') return { ok: false, code: 'official', msg: '官方角色本來就在角色庫裡' };
    if (ch.kind === 'npc') return { ok: false, code: 'npc', msg: '這是世界裡的配角，不能單獨上傳' };
    if (ch.kind === 'memorial') return { ok: false, code: 'memorial', msg: '紀念角色是你私人的，不會放進角色庫' };
    if (d.virtualSelf) return { ok: false, code: 'self', msg: '虛擬自我是你自己，不會放進角色庫' };
    if (d.communitySource || d.libSource) return { ok: false, code: 'copy', msg: '這是從社群角色庫認識的角色，不是你做的，不能再上傳' };
    if (!String(ch.name || '').trim()) return { ok: false, code: 'name', msg: '角色要有名字' };
    return { ok: true, code: 'ok', msg: '' };
  }

  // ---------- 分級 ----------
  function textOf(d, keys) { return keys.map(function (k) { var v = d[k]; return Array.isArray(v) ? v.join(' ') : v && typeof v === 'object' ? JSON.stringify(v) : String(v == null ? '' : v); }).join(' '); }
  function minorLike(d) {
    if (d.schoolLock === true || band(d.age) === 'minor') return true;
    var t = textOf(d, ['age', 'occupation', 'appearance', 'tagline']) + ' ' + ((d.tags && d.tags.core) || []).join(' ');
    if (MINOR_RE.test(t) || MINOR_JK.test(t)) return true;
    var m = MINOR_AGE_RE.exec(t); return !!(m && Number(m[2]) < 18);
  }
  function wantsRomance(d, relTrack) {
    if (d.familyLock) return false;
    var tr = d.growth && (d.growth.track === 'romance' || d.growth.track === 'bond') ? d.growth.track : relTrack;
    return tr === 'romance' || ROMANCE_RE.test(String(d.relation || ''));
  }
  function isAdult(s) { return ADULT_RE.test(s) || ADULT_CS.test(s); }
  function hasUrl(s) { return URL_RE.test(String(s).replace(FICTION_HOST, ' ')); }
  function adultHits(card, meta) {
    var out = [];
    walk(card, meta, function (field, label, s) { if (isAdult(s)) out.push({ field: field, label: label }); });
    return out;
  }
  /** ch：GET /api/characters 的角色；relTrack：GET /api/characters/:id/relationship 的 track（可省略） */
  function rate(ch, relTrack) {
    var d = (ch && ch.data) || {}, b = band(d.age), ml = minorLike(d), fam = !!d.familyLock, want = wantsRomance(d, relTrack);
    var r = { ok: true, code: 'ok', msg: '', age: ageNum(d.age), band: b, minorLike: ml, family: fam, track: 'bond', adult: [] };
    if (want && b === 'unknown') return Object.assign(r, { ok: false, code: 'need_age', msg: 'TA 設定成戀愛向，但沒有填年齡。戀愛向的角色要填 18 歲以上的年齡才能上傳；或把關係改成朋友、家人這類非戀愛的關係。' });
    if (want && b === 'minor') return Object.assign(r, { ok: false, code: 'minor_romance', msg: 'TA 未滿 18 歲，卻設定成戀愛向。未成年的角色不能帶戀愛設定：請先把關係改成朋友、家人這類非戀愛的關係，再上傳。' });
    if (want && ml) return Object.assign(r, { ok: false, code: 'minor_like', msg: 'TA 的年齡、職業或外貌看起來像未成年（例如「高中生」「外表 15 歲」），卻設定成戀愛向。這樣的角色不能帶戀愛設定上傳：請改成非戀愛的關係，或把設定改清楚。' });
    r.track = want && b === 'adult' && !ml ? 'romance' : 'bond';
    var pc = publicCard(ch, { includeCallUser: true });
    r.adult = adultHits(pc.card, {});
    if (r.adult.length) return Object.assign(r, { ok: false, code: 'adult', msg: 'TA 的設定裡有成人、露骨的內容（在「' + uniq(r.adult.map(function (x) { return x.label; })).join('」「') + '」）。公開角色庫是全年齡的，沒有成人專區，所以不能上傳：改掉那些內容再試，或保留成私人角色。' });
    return r;
  }
  function stamp(track, age) {
    if (RT && RT.stamp) return RT.stamp({ track: track, age: age });
    return { v: 1, charBand: band(age), track: track === 'romance' && band(age) === 'adult' ? 'romance' : 'bond', romance: band(age) === 'adult' };
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

  // ---------- 公開版（白名單） ----------
  var LABEL = {
    name: '名字', gender: '性別', age: '年齡', occupation: '職業', birthday: '生日', zodiac: '星座', district: '住在哪', tagline: '一句話',
    persona: '個性', appearance: '外貌', background: '背景', relation: '你們的關係', opening: '開場白', systemExtra: '詳細設定（對話範例、世界觀、規則）',
    speech: '說話方式', tags: '標籤', likes: '喜歡', dislikes: '不喜歡', landmines: '雷點', neverDo: '絕不會做的事', circle: '身邊的人',
    secrets: '秘密', routine: '作息', economy: '收入與花錢習慣', homeStyle: '家的風格', personality: '性格數值', attachment: '依戀類型',
    voice: '聲音（只留語速、音高、語言）', growth: '養成模式', familyLock: '親情線'
  };
  // 一定不會公開的（偵測到才列出來，讓上傳者知道拿掉了什麼）
  var PRIVATE = [
    ['distilled', '從聊天紀錄節錄的原話（匯入時整理的）'], ['memoryPrefs', '記憶設定'], ['model', '模型與 API 設定'], ['llm', '模型與 API 設定'],
    ['provider', '模型與 API 設定'], ['voiceSamples', '錄音樣本'], ['anniversaries', '你們的紀念日'], ['diary', '日記'], ['cohabit', '同居設定'],
    ['privacyLock', '隱私鎖'], ['stage', '關係進度'], ['wallet', '錢包'], ['frame', '頭像框'], ['cover', '封面'], ['pronunciation', '你教 TA 的念法'],
    ['proactiveOff', '主動訊息的設定'], ['proactiveDailyCap', '主動訊息的設定'], ['proactiveCallOff', '主動訊息的設定'], ['proactiveVideoOff', '主動訊息的設定'], ['busyReplies', '忙碌時的回覆'],
    ['timezone', '時區'], ['nativeLang', '母語設定'], ['deepThinking', '深度思考設定'], ['toolsOff', '工具設定']
  ];
  var ALWAYS_OFF = ['聊天紀錄', '記憶與 TA 記得的關於你的事', '你們的關係進度與親密度', '錢包、紅包與物品', '手機、日記、相簿的內容', 'API 金鑰、模型與連線設定'];

  function scrubber(names) {
    var list = uniq((names || []).map(function (s) { return String(s || '').trim(); }).filter(function (s) { return chars(s).length >= 2 && !/^(你|我|TA|他|她)$/.test(s); }))
      .sort(function (a, b) { return b.length - a.length; });
    var count = 0;
    function fix(s) {
      if (typeof s !== 'string' || !list.length) return s;
      list.forEach(function (n) { var parts = s.split(n); if (parts.length > 1) { count += parts.length - 1; s = parts.join('你'); } });
      return s;
    }
    return { fix: fix, count: function () { return count; } };
  }

  /** opt：{ userNames: [...]（要換成「你」的名字與稱呼）, includeCallUser: 公開 TA 怎麼叫你 } */
  function publicCard(ch, opt) {
    opt = opt || {};
    var d = (ch && ch.data) || {}, sp = d.speech && typeof d.speech === 'object' ? d.speech : {};
    var callUser = String(sp.callUser || '').trim();
    var names = (opt.userNames || []).slice();
    if (callUser && !opt.includeCallUser) names.push(callUser);
    var S = scrubber(names), f = S.fix;
    var x = {
      gender: clip(d.gender, 20), age: clip(d.age, 20), occupation: f(clip(d.occupation, 60)),
      birthday: /^\d{2}-\d{2}$/.test(String(d.birthday || '')) ? d.birthday : undefined, zodiac: clip(d.zodiac, 10), district: f(clip(d.district, 40)),
      tagline: f(clip(d.tagline, 80)),
      persona: f(clip(d.persona, 2000)), appearance: f(clip(d.appearance, 1200)), background: f(clip(d.background, 4000)),
      relation: f(clip(d.relation, 60)), opening: f(clip(d.opening, 400)), systemExtra: f(clip(d.systemExtra, 6000)),
      attachment: /^[a-z]{3,16}$/.test(String(d.attachment || '')) ? d.attachment : undefined,
      homeStyle: clip(d.homeStyle, 20)
    };
    var speech = drop({
      catchphrases: arr(sp.catchphrases, 100, 20).map(f), emojis: arr(sp.emojis, 10, 8),
      length: /^(short|medium|long)$/.test(String(sp.length || '')) ? sp.length : undefined, notes: f(clip(sp.notes, 200)),
      callUser: opt.includeCallUser && callUser ? clip(callUser, 20) : undefined
    });
    if (Object.keys(speech).length) x.speech = speech;
    if (d.tags && typeof d.tags === 'object') { var tg = drop({ core: arr(d.tags.core, 10, 12).map(f), contrast: f(clip(d.tags.contrast, 40)) }); if (Object.keys(tg).length) x.tags = tg; }
    x.likes = arr(d.likes, 12, 20).map(f); x.dislikes = arr(d.dislikes, 12, 20).map(f); x.landmines = arr(d.landmines, 6, 30).map(f);
    x.neverDo = arr(d.neverDo, 3, 80).map(f);
    x.circle = (Array.isArray(d.circle) ? d.circle : []).filter(function (c) { return c && String(c.name || '').trim(); }).slice(0, 6)
      .map(function (c) { return drop({ name: f(clip(c.name, 20)), role: f(clip(c.role, 20)), personaLine: f(clip(c.personaLine || c.line, 80)) }); });
    x.secrets = (Array.isArray(d.secrets) ? d.secrets : []).map(function (s) { return f(clip(typeof s === 'string' ? s : s && s.text, 200)); }).filter(Boolean).slice(0, 10)
      .map(function (t) { return { text: t, revealed: false }; });
    if (d.personality && typeof d.personality === 'object') {
      var P = d.personality, pp = drop({ rational: num(P.rational, 0, 100), humor: num(P.humor, 0, 100), empathy: num(P.empathy, 0, 100), clingy: num(P.clingy, 0, 100), candor: num(P.candor, 0, 100) });
      if (Object.keys(pp).length) x.personality = pp;
    }
    var R = d.routine;
    if (R && ['wake', 'work', 'lunch', 'off', 'sleep'].every(function (k) { return /^\d{1,2}:\d{2}$/.test(String(R[k] || '')); })) x.routine = { wake: R.wake, work: R.work, lunch: R.lunch, off: R.off, sleep: R.sleep };
    if (d.economy && typeof d.economy === 'object') { var ec = drop({ incomeTier: clip(d.economy.incomeTier, 20), spending: clip(d.economy.spending, 20) }); if (Object.keys(ec).length) x.economy = ec; }
    if (d.familyLock === true) x.familyLock = true;
    if (d.schoolLock === true) x.schoolLock = true;   // 原作是高中生：分享出去的那一份也只走友情線
    if (d.growth && typeof d.growth === 'object') x.growth = drop({ enabled: d.growth.enabled !== false, startRelation: clip(d.growth.startRelation, 20) });
    var v = d.voice && typeof d.voice === 'object' ? d.voice : null;
    if (v) x.voice = drop({ provider: 'browser', rate: v.rate != null ? Math.max(0.5, Math.min(2, Number(v.rate) || 1)) : undefined, pitch: v.pitch != null ? Math.max(0.5, Math.min(2, Number(v.pitch) || 1)) : undefined, language: /^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(String(v.language || '')) ? v.language : undefined });
    drop(x);
    var removed = [];
    if (callUser && !opt.includeCallUser) removed.push('TA 怎麼叫你（「' + callUser + '」）');
    if (v && ((v.provider && v.provider !== 'browser') || v.voiceId || v.voiceIdJa || v.clonedLabel)) removed.push('TA 的聲音（' + (v.clonedLabel ? '用你的錄音做的聲線' : '你自己帳號裡的聲音代碼') + '）');
    PRIVATE.forEach(function (p) { if (d[p[0]] != null && d[p[0]] !== '' && removed.indexOf(p[1]) < 0) removed.push(p[1]); });
    var card = { app: 'warmth', kind: 'character', v: 1, name: f(clip(ch && ch.name, LIMITS.name)), data: x };
    return { card: card, kept: Object.keys(x).map(function (k) { return LABEL[k] || k; }), removed: uniq(removed), always: ALWAYS_OFF.slice(), scrubbed: S.count(), names: names };
  }

  // ---------- 公開文字的過濾 ----------
  function walk(card, meta, fn) {
    var d = (card && card.data) || {};
    fn('name', '名字', String((card && card.name) || ''));
    Object.keys(d).forEach(function (k) {
      var v = d[k], lab = LABEL[k] || k;
      if (typeof v === 'string') fn(k, lab, v);
      else if (v && typeof v === 'object') fn(k, lab, JSON.stringify(v));
    });
    meta = meta || {};
    if (meta.intro) fn('intro', '簡介', meta.intro);
    if (meta.tags && meta.tags.length) fn('tagsMeta', '標籤', meta.tags.join(' '));
    if (meta.note) fn('note', '創作說明', meta.note);
    if (meta.fanNote) fn('fanNote', '二創來源', meta.fanNote);
    if (meta.credit) fn('credit', '署名', meta.credit);
  }
  function checkText(card, meta) {
    var out = [];
    walk(card, meta, function (field, label, s) {
      if (isAdult(s)) out.push({ field: field, label: label, why: '有成人或露骨的字詞' });
      else if (hasUrl(s)) out.push({ field: field, label: label, why: '有網址' });
      else if (CONTACT_RE.test(s) || (PHONE_RE.test(s) && (s.match(PHONE_RE)[0].replace(/\D/g, '').length >= 9))) out.push({ field: field, label: label, why: '有電話號碼或聯絡帳號' });
    });
    return out;
  }

  // ---------- 分類 ----------
  function guessCategory(ch) {
    var d = (ch && ch.data) || {}, t = [ch && ch.name, textOf(d, ['occupation', 'persona', 'appearance', 'background', 'systemExtra', 'relation'])].join(' ');
    if (/古風|古代|宮廷|皇帝|皇上|王爺|公主|將軍|江湖|武俠|仙俠|修仙|殿下|書生|侍衛|朝代|太子|貴妃|俠客/.test(t)) return 'ancient';
    if (/仿生|機器人|人工智慧|賽博|義體|星際|太空|宇宙艦|未來世界|科幻|機甲|人造人|android|cyber/i.test(t)) return 'scifi';
    if (/魔法|精靈|吸血鬼|巨龍|龍族|妖怪|狐妖|神明|天使|惡魔|異世界|奇幻|獸人|魔王|巫師|女巫|魔女/.test(t)) return 'fantasy';
    return 'urban';
  }

  // ---------- 認識 TA：用公開版建立新角色 ----------
  function importBody(row) {
    var card = (row && row.card) || {}, src = { id: 'x', name: row.name || card.name, data: (card && card.data) || {} };
    var x = publicCard(src, { includeCallUser: true }).card.data;   // 再過一次白名單：資料庫裡有什麼都只拿公開的欄位
    var fam = !!(row.family || x.familyLock), b = band(x.age), ml = minorLike(x);
    var track = !fam && row.romance && b === 'adult' && !ml ? 'romance' : 'bond';
    if (fam) x.familyLock = true; else delete x.familyLock;
    x.growth = { enabled: !(x.growth && x.growth.enabled === false), track: track };
    if (src.data.growth && src.data.growth.startRelation) x.growth.startRelation = clip(src.data.growth.startRelation, 20);
    x.rating = stamp(track, x.age);
    if (track !== 'romance' && ROMANCE_RE.test(String(x.relation || ''))) x.relation = fam ? '家人' : '朋友';   // 不是戀愛向就不留戀愛的稱呼
    if (fam && !x.relation) x.relation = '家人';
    x.communitySource = { id: String(row.id || ''), v: Number(row.version) || 1, by: clip(row.author_name, 20) };
    return { name: clip(row.name || card.name, LIMITS.name), kind: 'custom', avatar: okAvatar(row.avatar) || null, data: x };
  }
  /** 下載成 .json 的角色卡（角色創建 → 匯入讀得懂） */
  function fileCard(row) {
    var c = JSON.parse(JSON.stringify((row && row.card) || {}));
    c.app = 'warmth'; c.kind = 'character'; c.v = 1; c.name = row.name || c.name;
    c.avatar = okAvatar(row.avatar) || '';
    c.meta = drop({ intro: row.intro, tags: row.tags, category: row.category, fan: row.fan || undefined, fanNote: row.fan_note, note: row.creator_note, credit: row.author_name, from: 'warmth-community', id: row.id, version: row.version });
    return c;
  }
  function okAvatar(a) { a = String(a || ''); return /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(a) && a.length <= 200000 ? a : ''; }

  // ---------- 頭像壓縮 ----------
  // src：網址、data URL 或 Blob；fetcher：讀 /uploads/ 這種頁內後端網址用的 fetch（WOS.host.fetch）
  function shrinkAvatar(src, fetcher) {
    if (!src) return Promise.resolve('');
    var blobP;
    if (typeof Blob !== 'undefined' && src instanceof Blob) blobP = Promise.resolve(src);
    else if (/^data:/.test(String(src))) blobP = Promise.resolve(null);
    else blobP = Promise.resolve((fetcher || fetch)(String(src))).then(function (r) { if (!r || !r.ok) throw new Error('讀不到頭像'); return r.blob(); });
    return blobP.then(function (b) {
      return new Promise(function (res, rej) {
        var url = b ? URL.createObjectURL(b) : String(src), im = new Image();
        im.onload = function () {
          try {
            var P = LIMITS.avatarPx, w = im.naturalWidth || 1, h = im.naturalHeight || 1, s = Math.min(w, h), c = document.createElement('canvas');
            c.width = P; c.height = P;
            var g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
            g.fillStyle = '#fff'; g.fillRect(0, 0, P, P);
            g.drawImage(im, (w - s) / 2, (h - s) / 2, s, s, 0, 0, P, P);
            if (b) URL.revokeObjectURL(url);
            var out = '', q = 0.86;
            for (var i = 0; i < 6; i++) {
              out = c.toDataURL('image/webp', q);
              if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/jpeg', q);
              if (out.length <= LIMITS.avatarChars) break;
              q -= 0.12;
            }
            if (out.length > LIMITS.avatarChars) { rej(new Error('頭像壓不到 200KB 以內，換一張簡單一點的圖')); return; }
            res(out);
          } catch (e) { rej(e); }
        };
        im.onerror = function () { if (b) URL.revokeObjectURL(url); rej(new Error('頭像讀不出來')); };
        im.src = url;
      });
    });
  }

  var API = {
    CATS: CATS, REPORTS: REPORTS, LIMITS: LIMITS, ALWAYS_OFF: ALWAYS_OFF,
    eligible: eligible, rate: rate, publicCard: publicCard, checkText: checkText, guessCategory: guessCategory,
    importBody: importBody, fileCard: fileCard, okAvatar: okAvatar, shrinkAvatar: shrinkAvatar, minorLike: minorLike, ageNum: ageNum, clip: clip
  };
  root.WarmthCard = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
