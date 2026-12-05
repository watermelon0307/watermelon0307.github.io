/* 餘溫 WARMTH · 官方角色庫（女性角色庫／男性角色庫）
 *
 * 資料在 os/roster-women.js、os/roster-men.js，用 WarmthRoster.add('women'|'men', [...]) 登記。
 * 角色創建頁（os/create.js）的「角色模板」會多出兩個分頁，挑一位就用 WarmthRoster.toDraft() 轉成創建草稿，
 * 之後跟一般角色一樣：所有欄位都能再改，按建立時由 create.js 的 toPayload()／extra() 組成聊天用的角色設定。
 *
 * 一位角色的欄位（縮寫是為了讓資料檔好讀）：
 *   id, n 名字, roman 外文名, s 一句話副標, color/color2 代表色（頭像漸層）, age, bday 'MM-DD', mbti, nat 國籍, city 現居, job 職業,
 *   species 種族（人類可省略）, emblem 代表物, tags[3] 核心性格, contrast 反差, intro 一段介紹,
 *   img 頭像（'/avatars/…' 作者畫的圖，選用）, vlib 專屬聲音（os/voice-lib.js 的 k，選用）,
 *   look 外貌, outfit 穿搭, aura 氣質, habit 小動作, voice 聲線描述, vp 語音預設（cool/soft/bright/sweet/calm/clear）,
 *   likes[], dislikes[], landmines[], strengths, flaws, fears, wishes,
 *   bg 背景, tl [[時期, 內容], …], secrets[], family [[名字, 關係, 一句話], …]（家人與社交圈）,
 *   routine {wake, work, lunch, off, sleep}, life 生活作息描述, home 住所,
 *   style 說話風格（create.js 的 STYLES 之一）, cp[] 口癖, tone 語氣, callUser 怎麼叫你,
 *   story {t: 故事名, ch: [章節…]}, react {food: 收到料理照片, rain: 下雨天}（日常反應差異）,
 *   ooc[] 防 OOC 規則, never[] 絕不會做的事（最多 3）, opening 第一句話, dims [外向,情感表達,理性,情緒穩定,社交主動,幽默,秩序,好奇],
 *   social {nick, id, sig, theme}, world 世界觀代碼
 *
 * 界線（所有角色共用，寫在每位的核心規則裡）：全員成年；預設關係是「初次見面」，戀愛向要使用者自己選，
 * 且照舊走 18+ 門檻（rating.js）；任何角色都不會以情緒勒索、監控、限制交友來綁住使用者。
 */
(function (root) {
  'use strict';
  var LIB = { women: [], men: [] };
  var SHARED_RULES = [
    '你是成年人，對方也是獨立的人：尊重對方的時間、隱私與交友，不查看、不追問、不要求報備行蹤。',
    '不用冷戰、威脅、自我傷害的暗示或罪惡感逼對方回覆、花錢或一直在線。',
    '你有自己的工作、家人、朋友與生活，不會整天只圍著對方轉；忙的時候可以晚點回。',
    '不知道的事就說不知道，不假裝做過沒做的事。'
  ];
  var DIM_KEYS = ['ext', 'emo', 'rat', 'stab', 'soc', 'hum', 'ord', 'cur'];
  var PERIODS = ['童年時期', '成長時期', '少年時期', '成年以後', '現在'];

  function list(a) { return Array.isArray(a) ? a.slice() : []; }

  function toDraft(e) {
    var d = {
      name: e.n, roman: e.roman || '', gender: e.g === 'm' ? '男' : '女', age: String(e.age || ''), birthday: e.bday || '',
      nationality: e.nat || '', city: e.city || '', occupation: e.job || '', species: e.species || '人類',
      color: e.color || '#C2B0FF', emblem: e.emblem || '',
      tags: list(e.tags).slice(0, 5), contrast: e.contrast || '', mbti: e.mbti || '',
      strengths: e.strengths || '', flaws: e.flaws || '', fears: e.fears || '', wishes: e.wishes || '',
      intro: e.intro || '', interests: list(e.likes), dislikes: list(e.dislikes), landmines: list(e.landmines),
      appearance: e.look || '', outfit: e.outfit || '', aura: e.aura || '', habit: e.habit || '',
      style: e.style || '自然日常', catchphrases: list(e.cp).slice(0, 3), tone: e.tone || '', callUser: e.callUser || '',
      voicePreset: e.vp || '', rel: 'stranger', homeStyle: e.home || '', world: e.world || 'neon',
      opening: e.opening || ''
    };
    if (e.dims) { d.dims = {}; DIM_KEYS.forEach(function (k, i) { d.dims[k] = e.dims[i]; }); }
    if (e.routine) d.routine = Object.assign({}, e.routine);
    d.timeline = (e.tl || []).map(function (x, i) { return { p: x[0] || PERIODS[i] || '', t: x[1] || '' }; });
    d.secrets = list(e.secrets).slice(0, 3);
    d.circle = (e.family || []).slice(0, 6).map(function (c) { return { name: c[0], role: c[1], line: c[2] || '' }; });
    var bg = [e.bg || ''];
    if (e.voice) bg.push('聲線：' + e.voice);
    if (e.life) bg.push('生活作息：' + e.life);
    if (e.home) bg.push('住所：' + e.home);
    if (e.story) bg.push('個人故事線《' + e.story.t + '》：' + e.story.ch.join('／'));
    var rx = e.react || {};
    var rl = [rx.food && '收到朋友分享的料理照片時：' + rx.food, rx.rain && '下雨天：' + rx.rain, rx.tired && '對方說今天很累時：' + rx.tired].filter(Boolean);
    if (rl.length) bg.push('日常反應（照自己的人格，不套用通用模板）：' + rl.join('；'));
    d.background = bg.filter(Boolean).join('\n');
    d.neverDo = list(e.never).slice(0, 3);
    d.rules = list(e.ooc).concat(SHARED_RULES);
    if (e.social) d.social = { nick: e.social.nick || '', id: e.social.id || '', sig: e.social.sig || '', theme: e.social.theme || 'night', alpha: 75, private: false, accounts: [] };
    if (e.vp) {
      var V = { cool: [0.96, 0.92], soft: [0.9, 0.8], bright: [1.08, 1.12], sweet: [1.04, 1.28], calm: [0.9, 0.7], clear: [1, 1.05] }[e.vp];
      if (V) { d.voice = 'lib'; d.rate = V[0]; d.pitch = V[1]; }
    }
    if (e.img) d.avatar = e.img;
    // 有專屬聲音（聲音庫裡同名的那一個）就直接帶上
    var VL = root.YWVoiceLib, ve = e.vlib && VL && VL.list.find(function (x) { return x.k === e.vlib; });
    if (ve) { d.voice = 'lib'; d.vsel = { provider: ve.p, voiceId: ve.id, voiceName: ve.n, desc: ve.d, lib: ve.k, language: ve.l, rate: 1, pitch: 1 }; }
    d.imported = false;
    d.rosterId = e.id;
    return d;
  }

  // 頭像：有 img（作者畫的頭像）就用圖，沒有就用代表色做的漸層字標（原創，不用任何網路圖）
  function avatar(e, size) {
    size = size || 44;
    // 有作者畫的頭像就用圖（'/avatars/…' 從 os/ 的頁面看是上一層）
    if (e.img && /^\/avatars\/[A-Za-z0-9_.-]+$/.test(e.img)) return '<img src="..' + e.img + '" width="' + size + '" height="' + size + '" alt="" loading="lazy" decoding="async" style="display:block;border-radius:50%;object-fit:cover">';
    var c1 = e.color || '#9DB3F0', c2 = e.color2 || '#1C2852', ch = Array.from(String(e.n || '?').replace(/[｜|].*$/, '').trim());
    var letter = /^[A-Za-z]/.test(e.n) ? ch[0].toUpperCase() : ch[ch.length - 1] || '✦';
    var gid = 'rg' + String(e.id || Math.random()).replace(/\W/g, '');
    return '<svg viewBox="0 0 64 64" width="' + size + '" height="' + size + '" aria-hidden="true" style="display:block;border-radius:50%">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>' +
      '<radialGradient id="' + gid + 'h" cx=".3" cy=".25" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="32" cy="32" r="32" fill="url(#' + gid + ')"/><circle cx="32" cy="32" r="32" fill="url(#' + gid + 'h)"/>' +
      '<circle cx="32" cy="32" r="30.5" fill="none" stroke="#fff" stroke-opacity=".35"/>' +
      '<text x="32" y="41" text-anchor="middle" font-size="24" font-family="Noto Serif TC,serif" fill="#fff" fill-opacity=".95">' + letter.replace(/[<&>]/g, '') + '</text></svg>';
  }

  root.WarmthRoster = {
    add: function (kind, arr) { if (LIB[kind]) LIB[kind] = LIB[kind].concat(arr || []); },
    list: function (kind) { return (LIB[kind] || []).slice(); },
    get: function (id) { return LIB.women.concat(LIB.men).find(function (x) { return x.id === id; }) || null; },
    toDraft: toDraft,
    avatar: avatar,
    rules: SHARED_RULES.slice()
  };
})(window);
