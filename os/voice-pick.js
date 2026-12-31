/* 挑聲音與調聲（window.YWVoicePick）——「建立角色」和「聲音與通話」共用的同一個元件

   聲音從哪裡來（分頁；版面與用字照使用者 2026-12-24 的指定）
     精選　推薦聲音（有角色設定時，最像 TA 的三個）→ 篩選（聲線、年齡感、語言）→ os/voice-lib.js 的精選聲音庫。
     　　　「AI 服務」裡有 SiliconFlow 的金鑰時，它的 8 個聲音也在這裡（畫面上不提是哪一家）
     我的　使用者自己帳號裡的聲音（GET /api/voices）、用聲音代碼加入、這台裝置內建的聲音
     搜尋　供應商的公開聲音庫（GET /api/voices/search，要先連上那一家）
     描述　寫一段描述，ElevenLabs 做三個試聽，挑一個存進帳號（POST /api/voices/design、/design/save；會用掉額度）
     錄音　錄一段或上傳錄音，做成自己的聲音（POST /api/voices/clone；要勾「這是我自己的聲音，或已經得到同意」）

   調聲（tune）：語速（全部）、音高（裝置的聲音；雲端聲音還沒連上時是「裝置代替時的音高」）、
     ElevenLabs 的說話方式（自然／反應快／有表情）＋穩定度、像原聲、風格強度；
     聽得懂說明的聲音（SiliconFlow，以及以前選過的 OpenAI）的「說話的樣子」；Fish、SiliconFlow 的音量。
     都存在角色的 data.voice，後端合成時真的會用到（index.app.js 的 synthesize）。

   規則（跟 voice.js 一樣）
   ・任何識別碼都不進畫面：聲音代碼、模型代號、供應商的內部代號只在 JS 變數裡；每一列用陣列索引（data-vpi）對回去。
     試聽檔網址裡帶著代碼，所以只用 new Audio(url) 播，不放進 DOM。
   ・供應商的錯誤原文不給人看：後端只回原因代號，這裡換成人話。
   ・雲端聲音還沒連上時：清單照樣能看、能聽試聽檔（不花額度）；選了之後，角色先用這台裝置最接近的聲音說話
     （存一組由音色推出來的語速、音高），連上之後就自動換成選的那一個。

   用法
     YWVoicePick.open({ api, voice, persona, name, sample, characterId, mode:'main'|'ja', onPick(voice, info), toast, onServices })
     YWVoicePick.picker(el, 同上)　　嵌在頁面裡（選了就套用，沒有「使用這個聲音」）
     YWVoicePick.tune(el, { api, voice, persona, sample, characterId, onChange(voice), toast, keyNote })　調聲面板（會直接改 voice；
                                         keyNote:false＝頁面自己說了「還沒連上」，這裡不再說一次）
     YWVoicePick.openTune(同上)　　　調聲面板放在底部抽屜
     YWVoicePick.match(persona, 3, pool(keys))、fromLib(entry, base)、entryOf(voice)、label(voice)、personaOf(character)、caps(api)
     YWVoicePick.pool(keys)　　　　　現在能用的精選聲音（連上了哪幾家就只拿那幾家的；一家都沒有就是整份精選）
     YWVoicePick.isOpen()／close()　 頁面的「返回」先關這個
     YWVoicePick.reset()　　　　　　 換了金鑰之後，清掉記住的清單 */
(function () {
  'use strict';
  var LIB = window.YWVoiceLib || { list: [], presets: {}, TAGS: [] };
  var TOP = (function () { try { void window.top.document; return window.top; } catch (e) { return window; } })();
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function unlock() { try { if (TOP.YWAudioUnlock) TOP.YWAudioUnlock(); } catch (e) { /* 略過 */ } }

  // 用「AI 服務」金鑰的聲音不提是哪一家（使用者的決定）；OpenAI 的不再列出來，已經在用的角色照常說話
  var PROV = { elevenlabs: 'ElevenLabs', fish: 'Fish Audio', siliconflow: 'AI 服務', openai: 'AI 服務', browser: '這台裝置' };
  var GONE = { bailian: 1 };   // 拿掉的那一家：以前選過的角色改用這台裝置的聲音，畫面請他換一個
  function gone(v) { return !!(v && GONE[v.provider]); }
  var CLOUD = LIB.cloud || [], ALL = LIB.list.concat(CLOUD);
  function noKeys() { return { elevenlabs: false, fish: false, openai: false, siliconflow: false }; }
  /** 現在能用的精選聲音。一家都沒連上：整份精選（先挑起來，連上之後就會用） */
  function pool(keys) {
    var l = keys ? ALL.filter(function (e) { return keys[e.p]; }) : [];
    return l.length ? l : LIB.list;
  }
  /** 聽不聽得懂「說話的樣子」（判斷在外殼的 yw-voice-api.js） */
  function acts(v) { try { return !!(TOP.YWVoiceAPI && TOP.YWVoiceAPI.acts && TOP.YWVoiceAPI.acts(v)); } catch (e) { return false; } }
  var OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'];
  var GN = { f: '女聲', m: '男聲', n: '中性' };
  var AN = { teen: '少年少女', young: '青年', adult: '成熟' };
  var LN = { 'zh-TW': '國語・台灣口音', 'zh-CN': '普通話', 'zh-HK': '粵語', 'ja-JP': '日語', 'en-US': '英語', 'en-GB': '英式英語', 'ko-KR': '韓語' };
  // 說話方式（ElevenLabs）：畫面上只有名字；選了會順便把三個滑桿放到適合的位置
  var STYLES = [
    { k: 'natural', label: '自然', model: '', set: { stability: 0.45, similarity: 0.8, style: 0.2 }, hint: '平常最穩。通話開著低延遲時，會自動換成反應快的。' },
    { k: 'fast', label: '反應快', model: 'eleven_flash_v2_5', set: { stability: 0.5, similarity: 0.8, style: 0 }, hint: '回得最快，細節少一點。' },
    { k: 'lively', label: '有表情', model: 'eleven_v3', set: { stability: 0.5, similarity: 0.8, style: 0.45 }, hint: '會笑、會嘆氣；通話時要多等一下。' }
  ];
  var EL_DEF = { stability: 0.45, similarity: 0.8, style: 0.2 };
  var SAMPLE = { zh: '今天過得怎麼樣？我一直在等你回來。', en: 'How was your day? I was waiting for you.', ja: '今日はどうだった？ずっと待ってたよ。', ko: '오늘 하루 어땠어? 계속 기다리고 있었어.', yue: '今日過成點呀？我一直等緊你返嚟。' };
  function sampleFor(lang) { lang = String(lang || 'zh-TW'); return /^ja/.test(lang) ? SAMPLE.ja : /^ko/.test(lang) ? SAMPLE.ko : /^en/.test(lang) ? SAMPLE.en : /HK|yue/.test(lang) ? SAMPLE.yue : SAMPLE.zh; }
  function langNorm(l) { l = String(l || 'zh-TW'); return { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zh: 'zh-TW', 'yue-HK': 'zh-HK', 'yue-Hant-HK': 'zh-HK', 'cmn-Hans-CN': 'zh-CN' }[l] || l; }
  function fam(l) { l = langNorm(l); return /HK/.test(l) ? 'yue' : l.slice(0, 2); }

  var I = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg class="vp-ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18.5a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 9.5a4.5 4.5 0 0 1 .5 9z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4"/></svg>',
    alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4.5M12 16.6v.4M10.3 4.6 3.2 17a2 2 0 0 0 1.7 3h14.2a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0z"/></svg>',
    chev: '<svg class="vp-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 19h14"/></svg>'
  };

  // ============================================================
  // 精選聲音庫：AI 自動匹配
  // ============================================================
  // 角色的個性標籤（建立角色那一組）→ 聲音的音色標籤（加權）
  var PT = {
    '溫柔': { '溫柔': 3 }, '清冷': { '清冷': 3, '低沉': 1 }, '傲嬌': { '甜': 1.5, '清冷': 1.5, '清亮': 1 }, '活潑': { '元氣': 3, '清亮': 1 }, '天然呆': { '甜': 2, '元氣': 1.5 },
    '毒舌': { '清亮': 2, '少年感': 1, '清冷': 1 }, '腹黑': { '低沉': 2, '磁性': 2 }, '陰鬱': { '低沉': 2, '憂鬱': 3 }, '神秘': { '低沉': 2, '磁性': 2, '清冷': 1 },
    '理性': { '知性': 3 }, '內向': { '溫柔': 1.5, '清冷': 1.5 }, '幽默': { '元氣': 2, '清亮': 1 }, '慵懶': { '慵懶': 3 }, '認真': { '知性': 2, '成熟': 1 },
    '優雅': { '知性': 2, '成熟': 2 }, '叛逆': { '沙啞': 2, '少年感': 2 }, '天真': { '甜': 2, '少年感': 1.5 }, '沉穩': { '低沉': 2, '成熟': 2 }, '黏人': { '甜': 3 }, '直球': { '元氣': 2, '清亮': 2 }
  };
  var ST = { '溫柔細膩': { '溫柔': 2 }, '冷淡簡短': { '清冷': 2 }, '活潑多話': { '元氣': 2 }, '毒舌吐槽': { '清亮': 1.5 }, '文藝詩意': { '知性': 1.5, '溫柔': 1 }, '古風雅致': { '知性': 1.5, '清冷': 1 }, '元氣中二': { '元氣': 2, '少年感': 1 }, '撒嬌黏人': { '甜': 2 }, '沉穩可靠': { '低沉': 1.5, '成熟': 1.5 } };
  function genderOf(g) { g = String(g || '').trim(); if (!g || g === '未設定') return ''; if (/女|^f(emale)?$/i.test(g)) return 'f'; if (/男|^m(ale)?$/i.test(g)) return 'm'; return 'n'; }
  function bandOf(age, text) {
    var n = parseInt(String(age || '').replace(/[^\d]/g, ''), 10);
    if (n > 0) return n <= 19 ? 'teen' : n <= 30 ? 'young' : 'adult';
    var t = String(age || '') + ' ' + String(text || '');
    if (/少年|少女|高中|國中|初中|中學生/.test(t)) return 'teen';
    if (/大叔|中年|長輩|老|阿姨|伯/.test(t)) return 'adult';
    return '';
  }
  var BANDS = ['teen', 'young', 'adult'];
  /** 角色資料（已建立的角色）→ 匹配用的人設 */
  function personaOf(c) {
    c = c || {}; var d = c.data || {}, tags = [];
    var core = d.tags && Array.isArray(d.tags.core) ? d.tags.core : Array.isArray(d.tags) ? d.tags : [];
    core.forEach(function (t) { if (typeof t === 'string') tags.push(t); });
    var text = [d.persona, d.speech && d.speech.notes, d.occupation].filter(function (x) { return typeof x === 'string'; }).join(' ');
    return { name: c.name || '', gender: d.gender || '', age: d.age || '', tags: tags, style: '', text: text, lang: (d.voice && d.voice.language) || 'zh-TW' };
  }
  function hasPersona(p) { return !!(p && (genderOf(p.gender) || bandOf(p.age, p.text) || (p.tags && p.tags.length) || (p.style && p.style !== '自然日常'))); }
  /** 照人設替精選聲音打分數，回傳前 n 個：[{ e, i, score, why:[角色的標籤…] }] */
  function match(p, n, list) {
    p = p || {}; list = list || LIB.list;
    var g = genderOf(p.gender), band = bandOf(p.age, p.text), lang = p.lang ? langNorm(p.lang) : '', want = {}, src = {};
    var add = function (map, from) { Object.keys(map).forEach(function (k) { want[k] = (want[k] || 0) + map[k]; (src[k] = src[k] || []).push(from); }); };
    (p.tags || []).forEach(function (t) { if (PT[t]) add(PT[t], t); });
    if (p.style && ST[p.style]) add(ST[p.style], p.style);
    (LIB.TAGS || []).forEach(function (t) { var o = {}; o[t] = 1; if (p.text && String(p.text).indexOf(t) >= 0 && (p.tags || []).indexOf(t) < 0) add(o, t); });
    var out = list.map(function (e, i) {
      var s = 0, why = [];
      if (g) s += g === 'n' ? (e.g === 'n' ? 6 : 0) : e.g === g ? 6 : e.g === 'n' ? 1 : -12;
      if (band) { var d = Math.abs(BANDS.indexOf(e.a) - BANDS.indexOf(band)); s += d === 0 ? 3 : d === 1 ? 1 : -1.5; }
      if (lang) s += langNorm(e.l) === lang ? 4 : fam(e.l) === fam(lang) ? 2.5 : -8;
      // 帶方言的聲音不隨便配給人：設定裡寫了講那種話（四川話、天津腔）才考慮
      if (e.w) { if (new RegExp(e.w.slice(0, 2) + '(?:話|话|腔|口音|方言|語|语)').test(String(p.text || ''))) { s += 3; why.push(e.w); } else s -= 6; }
      (e.t || []).forEach(function (t) { if (want[t]) { s += want[t]; (src[t] || []).forEach(function (w) { if (why.indexOf(w) < 0) why.push(w); }); } });
      return { e: e, i: i, score: s - i * 0.01, why: why };
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, n || 3);
  }
  /** 雲端聲音還沒連上時，裝置聲音要用的語速、音高（由性別、年齡感、音色推出來） */
  function fallbackOf(e) {
    e = e || {}; var t = e.t || [], has = function (x) { return t.indexOf(x) >= 0; };
    var pitch = e.g === 'f' ? 1.15 : e.g === 'm' ? 0.85 : 1.02, rate = 1;
    if (e.a === 'teen') { pitch += 0.1; rate += 0.03; } else if (e.a === 'adult') { pitch -= 0.07; rate -= 0.03; }
    if (has('低沉')) pitch -= 0.1;
    if (has('磁性')) pitch -= 0.05;
    if (has('沙啞')) pitch -= 0.05;
    if (has('甜')) pitch += 0.08;
    if (has('清亮')) pitch += 0.04;
    if (has('少年感')) pitch += 0.03;
    if (has('元氣')) { rate += 0.06; pitch += 0.03; }
    if (has('慵懶')) rate -= 0.08;
    if (has('清冷')) rate -= 0.03;
    if (has('成熟')) rate -= 0.02;
    return { rate: r2(clamp(rate, 0.8, 1.15)), pitch: r2(clamp(pitch, 0.6, 1.4)) };
  }
  /** 精選的一個聲音 → 角色的 data.voice（保留 base 裡的語言與調聲） */
  function fromLib(e, base) {
    var v = clone(base || {});
    v.provider = e.p; v.voiceId = e.id; v.voiceName = e.n; v.desc = e.d; v.lib = e.k;
    var fb = fallbackOf(e);
    v.fallback = fb; v.pitch = fb.pitch;
    if (typeof v.rate !== 'number') v.rate = 1;
    if (!v.language) v.language = langNorm(e.l);
    delete v.browserVoice; delete v.clonedLabel;
    if (e.p !== 'elevenlabs') { delete v.model; delete v.voiceIdJa; }
    return v;
  }
  function entryOf(v) {
    if (!v) return null;
    var L = ALL;
    for (var i = 0; i < L.length; i++) if ((v.lib && L[i].k === v.lib) || (v.voiceId && L[i].id === v.voiceId && L[i].p === (v.provider || ''))) return L[i];
    return null;
  }
  var FAM = { zh: '國語', yue: '粵語', ja: '日語', ko: '韓語', en: '英語' };
  /** 青年女聲／少女／成熟男聲 */
  function kindOf(e) { return e.a === 'teen' ? (e.g === 'm' ? '少年' : e.g === 'f' ? '少女' : '少年少女') : (AN[e.a] || '') + (GN[e.g] || ''); }
  function langOf(e) { var l = langNorm(e.l); return e.w || (l === 'zh-CN' ? '國語' : LN[l]) || ''; }
  function entryLine(e) { return [kindOf(e), langOf(e)].filter(Boolean).join('・'); }
  /** 一句短特色 */
  function short(e) { return e.s || (e.t || []).join('・'); }
  /** 這個聲音會不會演情緒（跟後端實際會用的模型一致：ElevenLabs 沒選模型時，中文走 v3） */
  function canAct(e, base) {
    if (e.p === 'siliconflow' || e.p === 'fish') return true;
    if (e.p !== 'elevenlabs') return false;
    var b = base || {}, m = b.provider === 'elevenlabs' ? String(b.model || '') : '', l = fam(b.language || e.l);
    return l === 'yue' || (m ? /^eleven_v[3-9]/.test(m) : l === 'zh');
  }
  function deviceName(n) {
    var s = String(n || '').replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s*Online\s*\(Natural\)/i, '').replace(/\s+-\s+.*$/, '').replace(/\s*\((Enhanced|Premium|增強|優質|高品質)[^)]*\)\s*$/i, '').trim();
    return s || '這台裝置的聲音';
  }
  /** 畫面上怎麼稱呼這個聲音：{ name, tags, src } */
  function label(v) {
    v = v || {}; var p = v.provider || 'browser', e = entryOf(v);
    if (p === 'browser') return { name: v.browserVoice ? deviceName(v.browserVoice) : '這台裝置的聲音', tags: [], src: '這台裝置', entry: null };
    if (gone(v)) return { name: v.voiceName || '停用的聲音', tags: [], src: '已停用', entry: null };
    if (p === 'openai') { var id = String(v.voiceId || OPENAI_VOICES[0]).toLowerCase(); return { name: v.voiceName || (OPENAI_VOICES.indexOf(id) >= 0 ? id.charAt(0).toUpperCase() + id.slice(1) : '雲端聲音'), tags: [], src: '雲端聲音', entry: null }; }
    if (e) return { name: v.voiceName || e.n, tags: e.t.slice(), src: CLOUD.indexOf(e) >= 0 ? '精選' : '精選・' + PROV[e.p], entry: e };
    return { name: v.voiceName || (v.clonedLabel ? '用錄音做的聲音' : '自訂聲音'), tags: [], src: PROV[p] || '雲端聲音', entry: null };
  }

  // ============================================================
  // 連上了哪幾家
  // ============================================================
  var capsP = null, capsAt = 0;
  function caps(api, fresh) {
    if (!api) return Promise.resolve({ ok: false, keys: noKeys(), openaiInstruct: false });
    if (!fresh && capsP && Date.now() - capsAt < 60000) return capsP;
    capsAt = Date.now();
    capsP = api('/api/voices/caps').then(function (r) { if (r && r.ok && r.keys) return r; throw new Error('old'); }).catch(function () {
      // 沒有 /api/voices/caps 的舊版：照「聲音服務」的金鑰判斷
      return api('/api/settings/voice').then(function (k) { k = k || {}; var env = k.env || {}; return { ok: true, keys: Object.assign(noKeys(), { elevenlabs: !!(k.elevenlabsKey || env.elevenlabs), fish: !!(k.fishKey || env.fish) }), openaiInstruct: false }; });
    }).catch(function () { return { ok: false, keys: noKeys(), openaiInstruct: false }; });
    return capsP;
  }

  // ============================================================
  // 試聽（整頁同一時間只播一個）
  // ============================================================
  var playing = null;   // { key, st:'load'|'play', audio, url, speech }
  function stop() {
    if (!playing) return;
    var p = playing; playing = null;
    clearTimeout(p.timeout);
    p.controller?.abort();
    try {
      if (p.audio) {
        if (window.YWVoiceStream?.release) window.YWVoiceStream.release(p.audio);
        else {
          p.audio.onended=p.audio.onerror=p.audio.onplaying=null;
          p.audio.pause(); p.audio.removeAttribute('src');
          if (p.audio.readyState) p.audio.load();
        }
      }
    } catch { /* released */ }
    try { if (p.url) URL.revokeObjectURL(p.url); } catch (e) { /* 略過 */ }
    try { if (p.speech && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    paint();
  }
  function paint() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-vpk]'), function (el) {
      var st = playing && playing.key === el.getAttribute('data-vpk') ? playing.st : '';
      if (el.getAttribute('data-st') !== st) el.setAttribute('data-st', st);
    });
  }
  function playAudio(key, src, isBlob, onErr) {
    unlock(); stop();
    var me = playing = { key: key, st: 'load' };
    if (isBlob) me.url = URL.createObjectURL(src);
    me.audio = new Audio(isBlob ? me.url : src);
    me.audio.onended = function () { if (playing === me) stop(); };
    me.audio.onerror = function () { if (playing === me) { stop(); if (onErr) onErr('這個試聽放不出來。'); } };
    me.audio.onplaying = function () { if (playing === me && me.st !== 'play') { me.st = 'play'; paint(); } };
    paint();
    var pr = me.audio.play();
    if (pr && pr.catch) pr.catch(function () { if (playing === me) { stop(); if (onErr) onErr('瀏覽器擋住了播放，再按一次。'); } });
  }
  function voicesFor(lang) {
    if (!window.speechSynthesis) return [];
    var all = window.speechSynthesis.getVoices() || [], pre = fam(lang) === 'yue' ? 'zh' : String(langNorm(lang)).slice(0, 2).toLowerCase();
    return all.filter(function (x) { return String(x.lang || '').toLowerCase().indexOf(pre) === 0; });
  }
  /** 用這台裝置唸（雲端聲音沒連上時也走這裡：用推出來的語速、音高） */
  function sayDevice(key, text, v, who, onErr) {
    if (!window.speechSynthesis) { if (onErr) onErr('這個瀏覽器沒有內建的朗讀聲音。'); return; }
    stop();
    var cloud = (v.provider || 'browser') !== 'browser', fb = cloud && v.fallback ? v.fallback : null;
    var u = new SpeechSynthesisUtterance(text);
    u.lang = langNorm(v.language) === 'zh-HK' ? 'zh-HK' : langNorm(v.language);
    u.rate = clamp(+v.rate || 1, 0.5, 2); u.pitch = clamp(+v.pitch || (fb ? fb.pitch : 1), 0, 2);
    var all = window.speechSynthesis.getVoices() || [];
    var vv = !cloud && v.browserVoice ? all.filter(function (x) { return x.name === v.browserVoice; })[0] : null;
    if (vv) u.voice = vv;
    else { var N = null; try { N = TOP.YWSay || null; } catch (e) { N = null; } if (N && N.fit) try { N.fit(u, { who: who || {}, voices: all }); } catch (e) { /* 略過 */ } }
    var me = playing = { key: key, st: 'play', speech: true };
    u.onend = u.onerror = function () { if (playing === me) stop(); };
    try { window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch (e) { playing = null; if (onErr) onErr('這個瀏覽器現在唸不出來，再試一次。'); }
    paint();
  }
  /** 放進中文句子裡的名字：英文名前後留一格，中文名不留；start＝句子開頭 */
  function pad(s) { s = String(s); return (/^[\x21-\x7e]/.test(s) ? ' ' : '') + s + (/[\x21-\x7e]$/.test(s) ? ' ' : ''); }
  function nm(k, start) { var s = pad(PROV[k] || '聲音服務'); return start ? s.replace(/^ /, '') : s; }
  function ttsWhy(kind, prov) {
    var n = nm(prov, true), ai = prov === 'siliconflow' || prov === 'openai';
    if (kind === 402) return n + '的額度用完了，儲值後就能繼續。';
    if (kind === 403 && ai) return 'AI 服務的金鑰還不能用語音，可能要先完成實名認證。';
    if (kind === 401 || kind === 403) return n + '不接受這把金鑰，重新連接一次。';
    if (kind === 404 || kind === 400 || kind === 422) return '找不到這個聲音，換一個試試。';
    if (kind === 429) return n + '太忙或額度用完了，等一下再試。';
    if (kind === 'network') return '連不上，檢查網路後再試。';
    return '這次沒有唸成功，再試一次。';
  }
  /** 用雲端聲音唸一句（會用到一點額度）。沒連上或後端說沒辦法（204）：用裝置的聲音代替 */
  function sayCloud(key, text, v, o) {
    unlock(); stop();
    var me = playing = { key: key, st: 'load', controller:new AbortController() }; paint();
    me.timeout=setTimeout(function () {
      if (playing!==me) return;
      stop(); if (o.toast) o.toast('試聽等太久了，請再試一次。');
    },30000);
    const stream=window.YWVoiceStream;
    var body = { text:text, voice:v };
    if (stream?.preview && stream.supported()) body.stream=true;
    function playFile(blob) {
      if (!blob || playing!==me) return;
      clearTimeout(me.timeout);
      playing=null;
      playAudio(key,blob,true,o.toast);
    }
    if (o.characterId) body.characterId = o.characterId;
    var F = o.fetch || (TOP.fetch ? TOP.fetch.bind(TOP) : fetch);
    Promise.resolve().then(function () {
      if (playing!==me) return null;
      return F('/api/tts', { method:'POST', signal:me.controller.signal, headers:{'content-type':'application/json'}, body:JSON.stringify(body) });
    }).then(function (res) {
      if (playing !== me) {
        res?.body?.cancel?.().catch(() => {});
        return null;
      }
      if (res.status === 200) {
        if (!body.stream) return stream?.readClip ? stream.readClip(res,me.controller.signal) : res.blob();
        return stream.preview(me,res,{
          current:()=>playing===me, started:paint, fallback:playFile, stop, error:o.toast
        });
      }
      if (res.status === 204) throw { kind: 'empty' };
      return res.json().then(function (j) { var er = String(j && j.error || ''), m = /錯誤\s*(\d{3})/.exec(er); throw { kind: m ? Number(m[1]) : /Failed to fetch|NetworkError|Load failed|aborted|timed? ?out/i.test(er) ? 'network' : 'fail' }; }, function () { throw { kind: 'fail' }; });
    }, function () { throw { kind: 'network' }; }).then(playFile).catch(function (e) {
      if (playing !== me) return;
      stop();
      if (e && e.kind === 'empty') { sayDevice(key, text, v, o.who, o.toast); if (o.toast) o.toast('雲端聲音現在用不了，先用裝置的聲音。'); return; }
      if (o.toast) o.toast(ttsWhy(e && e.kind, v.provider));
    });
  }
  /** 摘要上的試聽：精選聲音放供應商的試聽檔（不花額度），其他的照 say() */
  function hear(key, v, text, o) {
    o = o || {};
    if (playing && playing.key === key) { stop(); return; }
    var e = entryOf(v);
    if (e && e.pv && (v.provider || 'browser') !== 'browser') { playAudio(key, e.pv, false, o.toast); return; }
    say(key, text, v, o);
  }
  /** 用這個聲音唸一句：裝置的聲音直接唸；雲端聲音有連上就合成，沒連上就用裝置代替 */
  function say(key, text, v, o) {
    o = o || {};
    if (playing && playing.key === key) { stop(); return; }
    text = String(text || '').trim() || sampleFor(v.language);
    var p = v.provider || 'browser', keyed = p === 'browser' || !!(o.keys && o.keys[p]);
    if (p === 'browser' || !keyed || (p !== 'openai' && !v.voiceId)) { sayDevice(key, text, v, o.who, o.toast); return; }
    sayCloud(key, text, v, o);
  }

  // ============================================================
  // 小元件
  // ============================================================
  function chip(label, on, act, i, extra) { return '<button type="button" class="vp-chip" data-vp="' + act + '" data-vpi="' + i + '" aria-pressed="' + !!on + '"' + (extra || '') + '>' + esc(label) + '</button>'; }
  function seg(act, items, cur) {
    var idx = -1; items.forEach(function (it, i) { if (i === cur) idx = i; });
    return '<div class="vp-seg" role="group" style="--n:' + items.length + ';--i:' + Math.max(0, idx) + '"' + (idx < 0 ? ' data-none' : '') + '>' + items.map(function (it, i) {
      return '<button type="button" data-vp="' + act + '" data-vpi="' + i + '" aria-pressed="' + (i === cur) + '">' + esc(it) + '</button>';
    }).join('') + '</div>';
  }
  function playIcon(key) { return '<span class="vp-pl" data-vpk="' + esc(key) + '" aria-hidden="true">' + I.play + '<span class="vp-spin"></span><span class="vp-eq"><i></i><i></i><i></i></span></span>'; }
  function note(cls, icon, html) { return '<div class="vp-note ' + cls + '">' + (icon || '') + '<span>' + html + '</span></div>'; }
  function servicesBtn() { return '<button type="button" class="vp-link" data-vp="services">去連接</button>'; }
  function emptyState(title, body, withBtn) { return '<div class="vp-empty">' + I.cloud + '<b>' + esc(title) + '</b><p>' + body + '</p>' + (withBtn ? '<button type="button" class="vp-btn" data-vp="services">去連接</button>' : '') + '</div>'; }
  function rangeHTML(name, title, val, min, max, step, lo, hi, fmt) {
    return '<div class="vp-blk"><div class="vp-lab"><span id="vpl-' + name + '">' + esc(title) + '</span><output>' + esc(fmt(val)) + '</output></div>' +
      '<div class="vp-rw"><i>' + esc(lo) + '</i><input type="range" class="vp-range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-vpr="' + name + '" aria-labelledby="vpl-' + name + '"><i>' + esc(hi) + '</i></div></div>';
  }
  function paintRange(el) { var mn = Number(el.min || 0), mx = Number(el.max || 100), v = Number(el.value); el.style.setProperty('--p', (mx > mn ? clamp((v - mn) / (mx - mn) * 100, 0, 100) : 0).toFixed(1) + '%'); }
  var fx = function (n) { return Number(n).toFixed(2) + '×'; };
  var pct = function (n) { return Math.round(Number(n) * 100) + '%'; };
  var db = function (n) { n = Number(n) || 0; return n === 0 ? '原本' : (n > 0 ? '+' : '') + n; };

  // ============================================================
  // 挑聲音
  // ============================================================
  var TABS = [{ k: 'lib', n: '精選' }, { k: 'mine', n: '我的' }, { k: 'search', n: '搜尋' }, { k: 'design', n: '描述' }, { k: 'clone', n: '錄音' }];
  var FG = [['', '全部'], ['f', '女聲'], ['m', '男聲'], ['n', '中性']];
  var FA = [['', '全部'], ['teen', '少年少女'], ['young', '青年'], ['adult', '成熟']];
  var FL = [['', '全部'], ['zh', '國語'], ['yue', '粵語'], ['ja', '日語'], ['ko', '韓語'], ['en', '英語']];
  var SL = [['zh-TW', '國語（台灣）'], ['zh-CN', '普通話'], ['zh-HK', '粵語'], ['ja-JP', '日語'], ['en-US', '英語'], ['ko-KR', '韓語']];
  var RECORD_MAX = 120, RECORD_MIN = 10;

  function Picker(o) {
    this.o = o; this.mode = o.mode === 'ja' ? 'ja' : 'main';
    this.v = clone(o.voice || { provider: 'browser', rate: 1, pitch: 1 });
    this.keys = Object.assign(noKeys(), o.keys || {}); this.instruct = false; this.ready = false;
    var cur = this.v, p = cur.provider || 'browser';
    this.tab = this.mode === 'ja' || gone(cur) ? 'lib' : p === 'browser' ? (cur.browserVoice ? 'mine' : 'lib') : entryOf(cur) ? 'lib' : 'mine';
    this.f = { g: '', a: '', l: '' };
    this.choice = null; this.rows = []; this.mine = {}; this.code = newCode();
    this.sr = { prov: '', q: '', g: '', a: '', l: this.mode === 'ja' ? 'ja-JP' : langNorm(cur.language || (o.persona && o.persona.lang) || 'zh-TW'), st: 'idle', voices: [], more: false, page: 0, why: '' };
    this.ds = { text: '', st: 'idle', previews: [], name: '', why: '', aiBusy: false };
    this.cl = { prov: '', consent: false, blob: null, fname: '', secs: 0, st: 'idle', name: '', why: '', rec: null };
    this.rank();
  }
  function newCode() { return { open: false, prov: '', busy: false, msg: null, needName: false, held: null, draft: '' }; }
  var PP = Picker.prototype;
  PP.toast = function (t) { if (this.o.toast) this.o.toast(t); };
  /** 最像 TA 的三個：連上了哪幾家，就只從那幾家挑 */
  PP.rank = function () { this.top3 = this.mode === 'main' && hasPersona(this.o.persona) ? match(this.o.persona, 3, pool(this.keys)) : []; };
  /** 嵌在頁面裡的那一個：人設、目前的聲音改了（例如建立角色時改了性別）就跟著更新 */
  PP.setPersona = function (p, name) { this.o.persona = p; if (name != null) this.o.name = name; this.rank(); };
  PP.setVoice = function (v) { this.v = clone(v || { provider: 'browser', rate: 1, pitch: 1 }); };
  /** 帳號裡有清單、能搜尋、能做聲音的那兩家 */
  PP.provs = function () { var k = this.keys; return (this.mode === 'ja' ? ['elevenlabs'] : ['elevenlabs', 'fish']).filter(function (p) { return k[p]; }); };
  PP.who = function () { var g = genderOf(this.o.persona && this.o.persona.gender); return { gender: g === 'f' ? '女' : g === 'm' ? '男' : '' }; };
  PP.tabs = function () { return this.mode === 'ja' ? TABS.slice(0, 3) : TABS; };
  function same(a, b) { return !!a && !!b && (a === b || (a.kind === b.kind && a.prov === b.prov && a.id === b.id && a.bv === b.bv && a.tok === b.tok)); }
  PP.isCur = function (r) {
    var v = this.v, p = v.provider || 'browser';
    if (r.tok) return false;
    if (this.mode === 'ja') return r.kind !== 'device' && r.id === String(v.voiceIdJa || '');
    if (r.kind === 'lib') { var e = entryOf(v); return !!e && e === r.e; }
    if (r.kind === 'device') return p === 'browser' && String(v.browserVoice || '') === r.bv;
    if (r.prov === 'openai') return p === 'openai' && String(v.voiceId || OPENAI_VOICES[0]).toLowerCase() === r.id;
    return p === r.prov && String(v.voiceId || '') === r.id;
  };
  PP.load = function () {
    var me = this;
    return caps(this.o.api, true).then(function (c) {
      me.keys = Object.assign(noKeys(), c.keys || {}, me.o.keys || {});
      me.instruct = !!c.openaiInstruct; me.ready = true; me.rank();
      var ps = me.provs();
      me.sr.prov = ps[0] || ''; me.cl.prov = (me.mode === 'main' ? ps : [])[0] || '';
      me.render(true);
    });
  };
  PP.loadMine = function () {
    var me = this;
    this.provs().concat(this.mode !== 'ja' && this.keys.siliconflow ? ['siliconflow'] : []).forEach(function (pv) {
      var hit = listCache[pv];
      if (hit && Date.now() - hit.at < 5 * 60 * 1000) { me.mine[pv] = { st: 'ok', voices: hit.voices }; return; }
      if (me.mine[pv] && me.mine[pv].st !== 'err') return;
      me.mine[pv] = { st: 'load' };
      me.o.api('/api/voices?provider=' + pv).then(function (r) { return r || { ok: false, reason: 'network' }; }, function (e) { return { ok: false, reason: e && e.status === 404 ? 'old' : 'network' }; }).then(function (r) {
        if (r.ok) listCache[pv] = { at: Date.now(), voices: r.voices || [] };
        me.mine[pv] = r.ok ? { st: 'ok', voices: r.voices || [] } : { st: 'err', reason: r.reason || 'network' };
        if (!r.ok && r.reason !== 'denied' && r.reason !== 'nokey' && pv !== 'siliconflow') me.code.open = true;
        if (me.tab === 'mine') me.render(true);
      });
    });
  };
  var listCache = {};

  // ---------- 每一列 ----------
  PP.row = function (r, sub) {
    var i = this.rows.push(r) - 1, cur = this.isCur(r), ch = this.choice;
    var on = ch ? same(ch, r) : cur;
    return '<button type="button" class="vp-row" role="radio" aria-checked="' + on + '" data-vp="row" data-vpi="' + i + '">' + playIcon('r:' + i) +
      '<span class="vp-t"><b>' + esc(r.name) + (cur ? '<em>使用中</em>' : '') + '</b>' + (sub || (r.desc ? '<small>' + esc(r.desc) + '</small>' : '')) + '</span>' + I.check + '</button>';
  };
  /** more＝推薦裡這一列跟別列不一樣的地方；沒給就寫完整的「青年女聲・國語」 */
  PP.libRow = function (e, more) {
    var rec = more != null;
    return this.row({ kind: 'lib', prov: e.p, id: e.id, e: e, name: e.n, desc: e.d, preview: e.pv },
      '<small>' + (e.o && !rec ? '<span class="vp-own">原創</span>' : '') + esc([short(e), rec ? more : entryLine(e)].filter(Boolean).join('・')) + '</small>');
  };

  // ---------- 精選 ----------
  /** 三個都一樣的特徵寫在標題下面一次，不一樣的才寫在各自那一列 */
  PP.recHTML = function () {
    var me = this, es = this.top3.map(function (m) { return m.e; });
    var all = function (f) { return es.every(function (e) { return f(e) === f(es[0]); }); };
    var k = all(kindOf), l = all(function (e) { return fam(e.l); }) && !es.some(function (e) { return e.w; });
    var line = [k ? kindOf(es[0]) : '', l ? FAM[fam(es[0].l)] : '', es.every(function (e) { return canAct(e, me.v); }) ? '可表達情緒' : ''].filter(Boolean).join('・');
    return '<section class="vp-match" aria-labelledby="vpRec"><h4 id="vpRec">推薦聲音</h4>' + (line ? '<p>' + esc(line) + '</p>' : '') +
      '<div class="vp-rows" role="radiogroup" aria-labelledby="vpRec">' + es.map(function (e) { return me.libRow(e, [k ? '' : kindOf(e), l ? '' : langOf(e)].filter(Boolean).join('・')); }).join('') + '</div>' +
      '<div class="vp-best">' + this.bestBtn() + '</div></section>';
  };
  /** 按「使用推薦音色」會用哪一個：點過其中一個就用那個，不然用最像的 */
  PP.bestOf = function () { var c = this.choice; return (c && c.e && this.top3.filter(function (m) { return m.e === c.e; })[0] || this.top3[0]).e; };
  PP.bestBtn = function () {
    var e = this.bestOf(), on = this.isCur({ kind: 'lib', prov: e.p, id: e.id, e: e });
    return '<button type="button" class="vp-btn p" data-vp="best"' + (on ? ' disabled' : '') + '>' + (on ? '使用中' : '使用推薦音色') + '</button>';
  };
  PP.libHTML = function () {
    var me = this, h = '', f = this.f, ja = this.mode === 'ja', keys = this.keys, using = entryOf(this.v);
    if (this.top3.length && !ja) h += this.recHTML();
    if (!ja) h += '<h4 class="vp-sub">篩選</h4><div class="vp-filt">' + this.filt('聲線', FG, f.g, 'fg') + this.filt('年齡感', FA, f.a, 'fa') + this.filt('語言', FL, f.l, 'fl') + '</div>';
    var list = ALL.filter(function (e) {
      if (CLOUD.indexOf(e) >= 0 && !keys[e.p] && e !== using) return false;   // 沒有試聽檔：有金鑰才列
      if (ja) return e.p === 'elevenlabs' && fam(e.l) === 'ja';
      return (!f.g || e.g === f.g) && (!f.a || e.a === f.a) && (!f.l || fam(e.l) === f.l);
    });
    var now = list.filter(function (e) { return keys[e.p]; }), later = list.filter(function (e) { return !keys[e.p]; });
    var rows = function (l, name) { return '<div class="vp-rows" role="radiogroup" aria-label="' + esc(name) + '">' + l.map(function (e) { return me.libRow(e); }).join('') + '</div>'; };
    if (!list.length) return h + '<div class="vp-none"><p>沒有符合的聲音</p><button type="button" class="vp-link" data-vp="fclear">清除篩選</button></div>';
    if (now.length) h += '<h4 class="vp-sub">' + now.length + ' 個聲音' + (now.every(function (e) { return e.pv; }) ? '' : now.some(function (e) { return e.pv; }) ? '・部分試聽會用一點額度' : '・試聽會用一點額度') + '</h4>' + rows(now, '精選聲音');
    if (later.length) {
      var need = later.reduce(function (a, e) { if (a.indexOf(PROV[e.p]) < 0) a.push(PROV[e.p]); return a; }, []);
      h += '<h4 class="vp-sub">' + later.length + ' 個聲音・要連接 ' + esc(need.join('、')) + servicesBtn() + '</h4>' + rows(later, '還沒連接的聲音');
    }
    return h;
  };
  PP.filt = function (name, opts, cur, act) {
    return '<div class="vp-fr"><span>' + name + '</span><div class="vp-chips" role="group" aria-label="' + name + '">' + opts.map(function (x, i) { return chip(x[1], cur === x[0], act, i); }).join('') + '</div></div>';
  };

  // ---------- 我的 ----------
  function listWhy(pv, reason) {
    var n = PROV[pv];
    if (reason === 'noperm') return '這把金鑰讀不到聲音清單。到 ' + n + ' 打開「聲音」讀取權限，或用代碼加入。';
    if (reason === 'denied') return n + ' 不接受這把金鑰。';
    if (reason === 'busy') return n + ' 太忙，等一下再試。';
    if (reason === 'old') return '這個版本讀不到清單，先用代碼加入。';
    return '讀不到 ' + n + ' 的聲音，檢查網路後再試。';
  }
  PP.mineHTML = function () {
    var me = this, ja = this.mode === 'ja', v = this.v, provs = this.provs(), h = '', sf = me.mine.siliconflow;
    var curProv = v.provider || 'browser', curId = String((ja ? v.voiceIdJa : v.voiceId) || ''), inLists = false;
    Object.keys(me.mine).forEach(function (pv) { var L = me.mine[pv]; if (L.st === 'ok' && L.voices.some(function (x) { return x.id === curId && (ja || pv === curProv); })) inLists = true; });
    var top = [];
    if (this.code.pasted) top.push(this.code.pasted);
    if (curId && !inLists && !gone(v) && (ja || (curProv !== 'browser' && !entryOf(v))) && !(this.code.pasted && this.code.pasted.id === curId)) top.push({ kind: 'cloud', prov: ja ? 'elevenlabs' : curProv, id: curId, name: ja ? '目前的聲音' : label(v).name, desc: '', preview: '', keep: true });
    if (top.length) h += '<div class="vp-rows" role="radiogroup" aria-label="目前的聲音">' + top.map(function (r) { return me.row(r); }).join('') + '</div>';
    if (sf && sf.st === 'ok' && sf.voices.length) h += '<h4 class="vp-sub">自己做的</h4><div class="vp-rows" role="radiogroup" aria-label="自己做的">' + sf.voices.map(function (x) { return me.row({ kind: 'cloud', prov: 'siliconflow', id: x.id, name: x.name, desc: '', preview: '' }); }).join('') + '</div>';
    provs.forEach(function (pv) {
      var L = me.mine[pv] || { st: 'load' };
      h += '<h4 class="vp-sub">' + esc(PROV[pv]) + '</h4>';
      if (L.st === 'load') { h += '<div class="vp-load" role="status"><i></i>讀取中…</div>'; return; }
      if (L.st === 'err') { h += note('warn', I.alert, esc(listWhy(pv, L.reason)) + (L.reason === 'denied' ? servicesBtn() : '')); return; }
      var ls = L.voices.filter(function (x) { return !(me.code.pasted && me.code.pasted.id === x.id); });
      if (!ls.length) { h += '<p class="vp-p">還沒有聲音</p>'; return; }
      h += '<div class="vp-rows" role="radiogroup" aria-label="' + esc(PROV[pv]) + '">' + ls.map(function (x) { return me.row({ kind: 'cloud', prov: pv, id: x.id, name: x.name, desc: x.desc || (x.mine ? '你的聲音' : ''), preview: x.preview || '' }); }).join('') + '</div>';
    });
    if (provs.length) h += this.codeHTML(provs);
    else h += '<p class="vp-p">連接 ' + (ja ? 'ElevenLabs' : 'ElevenLabs 或 Fish Audio') + '，你的聲音會出現在這裡。' + servicesBtn() + '</p>';
    return h + (ja ? '' : this.deviceHTML());
  };
  PP.codeHTML = function (provs) {
    var cd = this.code, prov = cd.prov && provs.indexOf(cd.prov) >= 0 ? cd.prov : provs[0];
    cd.prov = prov;
    return '<div class="vp-code"><button type="button" class="vp-fold-h" data-vp="code-toggle" aria-expanded="' + !!cd.open + '"><span>用代碼加入</span>' + I.chev + '</button>' + (cd.open ? '<div class="vp-fold">' +
      '<p class="vp-p">從 ' + esc(provs.map(function (k) { return PROV[k]; }).join(' 或 ')) + ' 的聲音頁面複製代碼。</p>' +
      (provs.length > 1 ? seg('codeprov', provs.map(function (k) { return PROV[k]; }), provs.indexOf(prov)) : '') +
      (cd.needName
        ? '<label class="vp-fld"><span>幫這個聲音取個名字</span><input type="text" class="vp-in" data-vpin="codeName" maxlength="24" placeholder="例如：清亮女聲" autocomplete="off"></label>'
        : '<label class="vp-fld"><span>聲音代碼</span><input type="password" class="vp-in" data-vpin="code" placeholder="貼上聲音代碼" autocomplete="off" autocapitalize="off" spellcheck="false"></label>') +
      (cd.msg ? note(cd.msg.k, cd.msg.k === 'ok' ? '' : I.alert, esc(cd.msg.t)) : '') +
      '<div class="vp-acts"><button type="button" class="vp-btn" data-vp="code-ok"' + (cd.busy ? ' disabled' : '') + '>' + (cd.busy ? '查詢中…' : cd.needName ? '加入這個聲音' : '查這個聲音') + '</button>' + (cd.needName ? '<button type="button" class="vp-btn ghost" data-vp="code-cancel">取消</button>' : '') + '</div></div>' : '') + '</div>';
  };
  PP.codeOk = function () {
    var me = this, cd = this.code;
    if (cd.busy) return;
    var host = this.host();
    if (cd.needName) {
      var ni = host.querySelector('[data-vpin="codeName"]'), nm = String(ni && ni.value || '').trim();
      if (!nm) { cd.msg = { k: 'bad', t: '先幫它取個名字。' }; this.render(true); return; }
      this.codeChoose(cd.held, nm, ''); return;
    }
    var inp = host.querySelector('[data-vpin="code"]'), val = String(inp && inp.value || '').trim();
    if (inp) inp.value = '';
    if (!val) { cd.msg = { k: 'bad', t: '先貼上聲音代碼。' }; this.render(true); return; }
    if (val.length > 120 || /[\s/?#]/.test(val)) { cd.msg = { k: 'bad', t: '這不像聲音代碼，只複製代碼那一段。' }; this.render(true); return; }
    var prov = cd.prov, n = PROV[prov];
    cd.busy = true; cd.msg = null; this.render(true);
    this.o.api('/api/voices/resolve', { body: { provider: prov, voiceId: val } }).then(function (r) { return r || { ok: false, reason: 'network' }; }, function (e) { return { ok: false, reason: e && e.status === 404 ? 'old' : 'network' }; }).then(function (r) {
      cd.busy = false;
      if (r.ok && r.name) { me.codeChoose({ prov: prov, id: val }, r.name, r.preview || ''); return; }
      if (r.ok || r.reason === 'old' || r.reason === 'noperm' || r.reason === 'network' || r.reason === 'busy') {
        cd.held = { prov: prov, id: val }; cd.needName = true;
        cd.msg = { k: 'warn', t: r.ok || r.reason === 'old' || r.reason === 'noperm' ? '讀不到名字，幫它取一個。' : '連不上 ' + n + '。先取個名字加入，再試聽確認。' };
      } else if (r.reason === 'notfound') cd.msg = { k: 'bad', t: '找不到這個聲音，確認代碼完整、這個帳號能用。' };
      else if (r.reason === 'denied') cd.msg = { k: 'bad', t: n + ' 不接受這把金鑰，重新連接一次。' };
      else cd.msg = { k: 'bad', t: '還沒連上 ' + n + '。' };
      me.render(true);
    });
  };
  PP.codeChoose = function (held, name, preview) {
    var row = { kind: 'cloud', prov: held.prov, id: held.id, name: name, desc: '剛用代碼加入的', preview: preview || '' };
    this.code = newCode(); this.code.pasted = row; this.choice = row;
    this.render(false); this.toast('找到了：' + name);
    if (this.inline) this.apply();
  };

  // ---------- 搜尋 ----------
  PP.searchHTML = function () {
    var me = this, s = this.sr, provs = this.provs(), ja = this.mode === 'ja', h = '';
    if (!provs.length) return emptyState('搜尋公開聲音庫', '先連接 ' + (ja ? 'ElevenLabs' : 'ElevenLabs 或 Fish Audio') + '。搜尋和試聽免費。', true);
    if (provs.length > 1) h += seg('sprov', provs.map(function (k) { return PROV[k]; }), provs.indexOf(s.prov));
    h += '<div class="vp-sbar">' + I.search + '<input type="search" class="vp-in" data-vpin="sq" placeholder="名字或特色" aria-label="搜尋公開的聲音" autocomplete="off" enterkeyhint="search"><button type="button" class="vp-btn" data-vp="sgo">搜尋</button></div>';
    h += '<div class="vp-filt">';
    if (s.prov === 'elevenlabs') {
      h += this.filt('聲線', FG, s.g, 'sg') + this.filt('年齡感', FA, s.a, 'sa');
    }
    if (!ja) h += this.filt('語言', SL, s.l, 'sl');
    h += '</div>';
    if (s.st === 'idle') h += '<p class="vp-p">搜尋和試聽免費</p>';
    else if (s.st === 'load' && !s.voices.length) h += '<div class="vp-load" role="status"><i></i>搜尋中…</div>';
    else if (s.st === 'err') h += note('warn', I.alert, esc(listWhy(s.prov, s.why).replace(/，(?:或|先)用代碼加入/, '')));
    else if (!s.voices.length) h += '<p class="vp-p">沒有找到，換個條件試試。</p>';
    if (s.voices.length) {
      h += '<div class="vp-rows" role="radiogroup" aria-label="搜尋結果">' + s.voices.map(function (x) { return me.row({ kind: 'cloud', prov: s.prov, id: x.id, name: x.name, desc: x.desc, preview: x.preview, g: x.g, a: x.a }); }).join('') + '</div>';
      if (s.more) h += '<button type="button" class="vp-btn ghost vp-wide" data-vp="smore"' + (s.st === 'load' ? ' disabled' : '') + '>' + (s.st === 'load' ? '讀取中…' : '再多一些') + '</button>';
    }
    return h;
  };
  PP.search = function (more) {
    var me = this, s = this.sr, host = this.host(), qi = host.querySelector('[data-vpin="sq"]');
    if (qi) s.q = qi.value;
    if (!s.prov) return;
    if (!more) { s.page = 0; s.voices = []; } else s.page++;
    s.st = 'load'; this.render(true);
    var q = '/api/voices/search?provider=' + encodeURIComponent(s.prov) + '&q=' + encodeURIComponent(s.q.trim()) + '&gender=' + encodeURIComponent(s.g) + '&age=' + encodeURIComponent(s.a) + '&lang=' + encodeURIComponent(s.l) + '&page=' + s.page;
    var mine = s;
    this.o.api(q).then(function (r) { return r || { ok: false, reason: 'network' }; }, function (e) { return { ok: false, reason: e && e.status === 404 ? 'old' : 'network' }; }).then(function (r) {
      if (me.sr !== mine) return;
      if (r.ok) { s.st = 'ok'; s.voices = s.voices.concat(r.voices || []); s.more = !!r.more; }
      else { s.st = 'err'; s.why = r.reason || 'network'; }
      me.render(true);
    });
  };

  // ---------- 描述一個（ElevenLabs） ----------
  function designWhy(r) {
    return { nokey: '還沒連接 ElevenLabs。', denied: 'ElevenLabs 不接受這把金鑰。', noperm: '這把金鑰沒有做聲音的權限。', plan: '你的 ElevenLabs 方案不能用這個功能。', quota: 'ElevenLabs 的額度用完了。', busy: 'ElevenLabs 太忙，等一下再試。', baddesc: '描述再具體一點：年齡、性別、音色、語速。', expired: '試聽過期了，再做一次。', old: '這個版本還不能用描述做聲音。' }[r] || '沒有做成功，檢查網路後再試。';
  }
  PP.designHTML = function () {
    var me = this, d = this.ds, h = '';
    if (!this.keys.elevenlabs) return emptyState('用文字描述聲音', '先連接 ElevenLabs，做的時候會用到額度。', true);
    h += '<label class="vp-fld"><span>想要的聲音</span><textarea class="vp-in vp-ta" data-vpin="dtext" maxlength="600" rows="4" placeholder="例如：二十出頭的女生，輕柔慵懶，說話慢慢的">' + esc(d.text) + '</textarea></label>';
    h += '<div class="vp-acts"><button type="button" class="vp-btn ghost" data-vp="dai"' + (d.aiBusy ? ' disabled' : '') + '>' + I.spark + (d.aiBusy ? '寫寫看…' : '照' + esc(this.o.name || 'TA') + '的設定寫') + '</button></div>';
    h += note('info', '', '會用到 ElevenLabs 額度，存下的聲音放進你的帳號。不要描述真實的人。');
    h += '<button type="button" class="vp-btn p vp-wide" data-vp="dgo"' + (d.st === 'load' ? ' disabled' : '') + '>' + (d.st === 'load' ? '製作中，約半分鐘…' : d.previews.length ? '再做三個' : '做出試聽') + '</button>';
    if (d.st === 'err') h += note('warn', I.alert, esc(designWhy(d.why)) + (d.why === 'denied' || d.why === 'nokey' ? servicesBtn() : ''));
    if (d.previews.length) {
      h += '<h4 class="vp-sub">挑一個</h4><div class="vp-rows" role="radiogroup" aria-label="做出來的試聽">' + d.previews.map(function (p, k) { return me.row({ kind: 'design', prov: 'elevenlabs', id: '', tok: p.token, blob: p.blob, name: '試聽' + ['一', '二', '三'][k], desc: '' }); }).join('') + '</div>';
      h += '<label class="vp-fld"><span>名字</span><input type="text" class="vp-in" data-vpin="dname" maxlength="24" placeholder="' + esc((this.o.name || '') + '的聲音') + '" value="' + esc(d.name) + '"></label>';
    }
    return h;
  };
  PP.designAI = function () {
    var me = this, d = this.ds, p = this.o.persona || {};
    var local = localDesc(p);
    if (!this.o.api) { d.text = local; this.render(true); return; }
    d.aiBusy = true; this.render(true);
    var info = [p.name && '名字：' + p.name, p.gender && '性別：' + p.gender, p.age && '年齡：' + p.age, p.tags && p.tags.length && '個性：' + p.tags.join('、'), p.style && '說話風格：' + p.style, p.text && '設定：' + String(p.text).slice(0, 300), '語言：' + (LN[langNorm(p.lang)] || '國語')].filter(Boolean).join('\n');
    this.o.api('/api/ai/design', { body: { system: '你是配音導演。用一段 40 到 120 字的繁體中文，描述一個虛構角色的說話聲音：年齡感、性別、音色、音高、語速、情緒、口音。只描述聲音本身，不提任何真實人物或名人，不加引號，不寫別的。', prompt: info, maxTokens: 300 } }).then(function (r) {
      var t = String(r && r.text || '').replace(/^["「『]|["」』]$/g, '').trim();
      d.text = t && t.length >= 12 ? t.slice(0, 600) : local;
    }, function () { d.text = local; }).then(function () { d.aiBusy = false; me.render(true); });
  };
  function localDesc(p) {
    var g = genderOf(p.gender), b = bandOf(p.age, p.text), words = [];
    (p.tags || []).forEach(function (t) { Object.keys(PT[t] || {}).forEach(function (k) { if (words.indexOf(k) < 0) words.push(k); }); });
    var who = (b === 'teen' ? '十幾歲的' : b === 'adult' ? '三四十歲的' : '二十多歲的') + (g === 'f' ? '女生' : g === 'm' ? '男生' : '人');
    return who + '，聲音' + (words.length ? words.slice(0, 3).join('、') : '自然、溫暖') + '，說話' + (words.indexOf('元氣') >= 0 ? '輕快有精神' : words.indexOf('慵懶') >= 0 ? '慢慢的、有點懶洋洋' : '不疾不徐') + '，' + (LN[langNorm(p.lang)] || '國語') + '。';
  }
  PP.design = function () {
    var me = this, d = this.ds, host = this.host(), ti = host.querySelector('[data-vpin="dtext"]');
    if (ti) d.text = ti.value;
    if (String(d.text).trim().length < 8) { this.toast('先寫幾句想要的聲音。'); return; }
    d.st = 'load'; d.why = ''; this.render(true);
    var p = this.o.persona || {};
    this.o.api('/api/voices/design', { body: { description: d.text.trim(), text: this.o.sample || '', lang: langNorm(this.v.language || p.lang) } }).then(function (r) { return r || { ok: false, reason: 'network' }; }, function (e) { return { ok: false, reason: e && e.status === 404 ? 'old' : 'network' }; }).then(function (r) {
      if (!r.ok) { d.st = 'err'; d.why = r.reason; me.render(true); return; }
      d.st = 'ok';
      d.previews = (r.previews || []).map(function (x) {
        var bin = atob(String(x.audio || '')), arr = new Uint8Array(bin.length);
        for (var k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
        return { token: x.token, blob: new Blob([arr], { type: x.mime || 'audio/mpeg' }) };
      });
      me.choice = null; me.render(true);
    });
  };

  // ---------- 用錄音做 ----------
  function cloneWhy(r) {
    return { nokey: '還沒連接聲音服務。', denied: '金鑰沒有被接受，重新連接一次。', noperm: '這把金鑰沒有做聲音的權限。', plan: 'ElevenLabs 要付費方案才能用。', quota: '額度或聲音數量用完了。', busy: '服務太忙，等一下再試。', badaudio: '這段錄音用不了，換一段 30 秒以上、只有一個人說話的。', consent: '要先勾選同意。', old: '這個版本還不能用錄音做聲音。' }[r] || '沒有做成功，檢查網路後再試。';
  }
  function fmtSec(x) { x = Math.max(0, Math.round(x || 0)); return Math.floor(x / 60) + ':' + ('0' + (x % 60)).slice(-2); }
  PP.cloneHTML = function () {
    var c = this.cl, provs = this.provs(), h = '';
    if (!provs.length) return emptyState('用錄音做聲音', '先連接 ElevenLabs（付費方案）或 Fish Audio。', true);
    h += '<p class="vp-p">30 秒到 2 分鐘，安靜、只有一個人說話。</p>';
    h += note('warn', I.alert, '只能用自己的，或本人同意的聲音。不能用名人的聲音。');
    if (provs.length > 1) h += '<div class="vp-fld"><span>做在哪一家</span>' + seg('cprov', provs.map(function (k) { return PROV[k]; }), provs.indexOf(c.prov)) + '</div>';
    var rec = c.rec;
    h += '<div class="vp-recbox">';
    if (rec && !rec.r) h += '<button type="button" class="vp-btn vp-rec" data-vp="cancel-rec">取消等待麥克風</button>';
    else if (rec) h += '<button type="button" class="vp-btn p vp-rec on" data-vp="crec">' + I.stop + '停止（' + fmtSec(rec.secs) + ' / ' + fmtSec(RECORD_MAX) + '）</button>';
    else h += '<button type="button" class="vp-btn vp-rec" data-vp="crec">' + I.mic + (c.blob ? '重新錄一段' : '開始錄音') + '</button><label class="vp-btn ghost vp-up">' + I.up + '上傳錄音檔<input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.webm,.aac" data-vpin="cfile" hidden></label>';
    h += '</div>';
    if (c.blob && !rec) h += '<div class="vp-rows"><button type="button" class="vp-row" data-vp="cplay" aria-checked="false">' + playIcon('clone-src') + '<span class="vp-t"><b>' + esc(c.fname || '剛錄的') + '</b><small>' + (c.secs ? fmtSec(c.secs) + '・' : '') + '點一下聽聽看</small></span></button></div>';
    h += '<label class="vp-fld"><span>名字</span><input type="text" class="vp-in" data-vpin="cname" maxlength="24" placeholder="' + esc((this.o.name || '我') + '的聲音') + '" value="' + esc(c.name) + '"></label>';
    h += '<label class="vp-consent"><input type="checkbox" data-vpin="consent"' + (c.consent ? ' checked' : '') + '><span>這是我自己的聲音，或我已經得到這個人的同意</span></label>';
    h += '<p class="vp-p sm">' + (c.prov === 'elevenlabs' ? '要 ElevenLabs 付費方案，做好放進你的帳號。' : '做好放進你的 Fish Audio 帳號，不公開。') + '</p>';
    h += '<button type="button" class="vp-btn p vp-wide" data-vp="cgo"' + (!c.blob || !c.consent || c.st === 'load' || rec ? ' disabled' : '') + '>' + (c.st === 'load' ? '正在做…' : '做這個聲音') + '</button>';
    if (c.st === 'err') h += note('warn', I.alert, esc(cloneWhy(c.why)));
    if (c.made) h += '<h4 class="vp-sub">做好了</h4><div class="vp-rows" role="radiogroup">' + this.row(c.made) + '</div>';
    return h;
  };
  // A permission dialog can outlive a sheet, a draft, or the entire app.
  // A late grant must be released even if the browser ignored cancellation.
  var capture = null, retired = false, inlinePicker = null;
  function releaseTracks(stream) {
    if (!stream) return;
    for (const track of stream.getTracks()) {
      try { track.stop(); } catch { /* already ended */ }
    }
  }
  function endCapture(item, options={}) {
    if (!item || item!==capture) return;
    const {picker, r, stream, watch}=item;
    const c=picker.cl;
    capture=c.rec=null;
    watch?.disconnect();
    clearInterval(item.timer);
    clearTimeout(item.watchdog);
    if (r) {
      r.onstop=r.ondataavailable=r.onerror=null;
      if (!item.stopping && r.state!=='inactive') {
        try { r.stop(); } catch { /* the stream still has to be released */ }
      }
    }
    releaseTracks(stream);
    if (options.save) {
      const secs = Math.floor(((item.finished??performance.now())-item.started)/1000);
      if (secs<RECORD_MIN) options.message='太短了，至少 '+RECORD_MIN+' 秒。';
      else if (!item.chunks.length) options.message='沒有錄到聲音，請再試一次。';
      else {
        c.blob=new Blob(item.chunks,{type:r.mimeType||item.chunks[0].type||'audio/webm'});
        c.file=null; c.fname='剛錄的一段'; c.secs=secs; c.consent=false;
      }
    }
    // An interruption, failed start or short take leaves the previous
    // recording/file and its duration untouched.
    item.chunks.length=0;
    if (options.quiet || picker.destroyed || picker.el!==item.el || !item.el?.isConnected) return;
    if (options.message) picker.toast(options.message);
    picker.render(true);
  }
  function canCapture(item) {
    const p=item.picker;
    return !retired && capture===item && !p.destroyed && p.tab==='clone' && p.el===item.el &&
      p.el?.isConnected && !p.el.closest('[hidden],[inert]') && !document.hidden &&
      captureVisible && window.WOS?.isCurrentProfile?.()!==false &&
      item.owner===window.WOS?.draftOwner?.();
  }
  function finishCapture(item) {
    if (capture!==item || !item.r || item.stopping) return;
    if (!canCapture(item)) { endCapture(item); return; }
    item.stopping=true; item.finished=performance.now();
    clearInterval(item.timer);
    // Some webviews never dispatch a final data or stop event.
    item.watchdog=setTimeout(()=>endCapture(item,{message:'錄音沒有完成，請再試一次。'}),2000);
    try { item.r.stop(); }
    catch { endCapture(item,{message:'錄音沒有完成，請再試一次。'}); }
  }
  function pauseCapture() { stop(); endCapture(capture); }
  var captureVisible = !document.hidden;
  if (window.WOS?.onVisibility) {
    window.WOS.onVisibility(active=>{
      captureVisible=active;
      if (!active) pauseCapture();
    });
  } else {
    document.addEventListener('visibilitychange',()=>{
      captureVisible=!document.hidden;
      if (!captureVisible) pauseCapture();
    });
    for (const type of ['wos:hidden','wos:covered']) document.addEventListener(type,pauseCapture);
  }
  function retireCapture() {
    if (retired) return;
    retired=true;
    stop();
    endCapture(capture,{quiet:true});
    if (ov) closeOverlay(true);
    if (inlinePicker) {
      const picker=inlinePicker;
      picker.destroy();
      picker.el?.replaceChildren();
    }
    capsP=null;
  }
  document.addEventListener('wos:before-update',event=>{ if (capture) event.preventDefault(); });
  window.addEventListener('pagehide',pauseCapture);
  window.addEventListener('wos:discard',retireCapture);
  window.WOS?.onOwnerChange?.(retireCapture);
  window.WOS?.bindHost?.(()=>{
    TOP.document.addEventListener('yw:owner-leaving',retireCapture);
    return ()=>TOP.document.removeEventListener('yw:owner-leaving',retireCapture);
  });
  PP.record = function () {
    const me=this, c=me.cl;
    if (c.rec) { finishCapture(c.rec); return; }
    if (retired || capture || me.destroyed || c.st==='load') return;
    let md, Recorder;
    try { md=TOP.navigator.mediaDevices; Recorder=TOP.MediaRecorder; } catch { /* use this frame */ }
    if (!md?.getUserMedia) md=navigator.mediaDevices;
    Recorder=Recorder||window.MediaRecorder;
    if (!md?.getUserMedia || !Recorder) { me.toast('這個瀏覽器不能錄音，改用上傳。'); return; }
    stop();
    const item=capture=c.rec={picker:me,el:me.el,owner:window.WOS?.draftOwner?.(),chunks:[],secs:0};
    if (!canCapture(item)) { endCapture(item,{quiet:true}); return; }
    // Inline character creation can replace the entire step. Observe only
    // the ancestor chain and only while this particular take exists.
    item.watch=new MutationObserver(()=>{ if (!canCapture(item)) endCapture(item); });
    for (let el=item.el;el;el=el.parentElement) item.watch.observe(el,{
      childList:true,attributes:true,attributeFilter:['hidden','inert']
    });
    const denied=()=>endCapture(item,{message:'無法使用麥克風，請檢查權限或改用上傳。'});
    const failed=()=>endCapture(item,{message:'錄音失敗，請再試一次或改用上傳。'});
    me.render(true);
    let pending;
    try { pending=md.getUserMedia({audio:true}); } catch { denied(); return; }
    Promise.resolve(pending).then(stream=>{
      if (!canCapture(item)) { releaseTracks(stream); endCapture(item); return; }
      item.stream=stream;
      try {
        const r=item.r=new Recorder(stream);
        r.ondataavailable=e=>{ if (item===capture && e.data?.size) item.chunks.push(e.data); };
        r.onstop=()=>endCapture(item,{save:canCapture(item)});
        r.onerror=failed;
        item.started=performance.now();
        r.start();
        if (item!==capture) return;
        item.timer=setInterval(()=>{
          if (!canCapture(item)) { endCapture(item); return; }
          const secs=Math.floor((performance.now()-item.started)/1000);
          if (secs>=RECORD_MAX) { finishCapture(item); return; }
          if (item.secs===secs) return;
          item.secs=secs;
          const btn=me.host().querySelector('[data-vp="crec"]');
          if (btn?.lastChild) btn.lastChild.textContent='停止（'+fmtSec(secs)+' / '+fmtSec(RECORD_MAX)+'）';
        },500);
        me.render(true);
      } catch { failed(); }
    },denied);
  };
  PP.cloneGo = function () {
    var me = this, c = this.cl, host = this.host(), ni = host.querySelector('[data-vpin="cname"]');
    if (ni) c.name = ni.value.trim();
    if (retired || this.destroyed || c.rec || !c.blob || !c.consent || c.st === 'load') return;
    c.st = 'load'; c.why = ''; this.render(true);
    var FD = TOP.FormData || FormData, fd = new FD(), nm = c.name || ((this.o.name || '我') + '的聲音');
    var ext = /mp4|m4a|aac/.test(c.blob.type) ? 'm4a' : /mpeg|mp3/.test(c.blob.type) ? 'mp3' : /wav/.test(c.blob.type) ? 'wav' : /ogg/.test(c.blob.type) ? 'ogg' : 'webm';
    fd.append('file', c.blob, c.file && c.file.name ? c.file.name : 'voice.' + ext); fd.append('provider', c.prov); fd.append('consent', 'true'); fd.append('name', nm);
    var F = this.o.fetch || (TOP.fetch ? TOP.fetch.bind(TOP) : fetch);
    Promise.resolve(F('/api/voices/clone', { method: 'POST', body: fd })).then(function (res) { return res.status === 404 ? { ok: false, reason: 'old' } : res.json(); }).catch(function () { return { ok: false, reason: 'network' }; }).then(function (r) {
      if (retired || me.destroyed) return;
      if (!r || !r.ok || !r.voiceId) { c.st = 'err'; c.why = (r && r.reason) || 'network'; me.render(true); return; }
      c.st = 'ok';
      c.made = { kind: 'cloud', prov: r.provider || c.prov, id: String(r.voiceId), name: nm, desc: '用你的錄音做的', preview: '', cloned: true };
      me.choice = c.made; me.render(true); me.toast('做好了：' + nm);
      if (me.inline) me.apply();
    });
  };

  // ---------- 這台裝置（在「我的」最下面） ----------
  PP.deviceHTML = function () {
    var me = this, lang = langNorm(this.v.language || (this.o.persona && this.o.persona.lang)), vs = voicesFor(lang);
    var list = [{ kind: 'device', bv: '', name: '自動', desc: '' }].concat(vs.map(function (x) { return { kind: 'device', bv: x.name, name: deviceName(x.name), desc: x.localService === false ? '需要網路' : '' }; }));
    return '<h4 class="vp-sub">這台裝置・免費</h4><div class="vp-rows" role="radiogroup" aria-label="這台裝置的聲音">' + list.map(function (r) { return me.row(r); }).join('') + '</div>';
  };

  // ---------- 畫出來 ----------
  PP.host = function () { return this.el || document.createElement('div'); };
  PP.bodyHTML = function () {
    this.rows = [];
    if (!this.ready) return '<div class="vp-load" role="status"><i></i>讀取中…</div>';
    if (this.tab === 'mine') { this.loadMine(); return this.mineHTML(); }
    if (this.tab === 'search') return this.searchHTML();
    if (this.tab === 'design') return this.designHTML();
    if (this.tab === 'clone') return this.cloneHTML();
    return this.libHTML();
  };
  PP.tabsHTML = function () {
    var me = this;
    return '<div class="vp-tabs" role="tablist" aria-label="聲音從哪裡來">' + this.tabs().map(function (t, i) { return '<button type="button" role="tab" class="vp-tab" data-vp="tab" data-vpi="' + i + '" aria-selected="' + (t.k === me.tab) + '">' + esc(t.n) + '</button>'; }).join('') + '</div>';
  };
  /** 還沒挑（或挑回原本那一個）就不佔位子 */
  PP.footHTML = function () {
    var ch = this.choice; if (!ch || (this.isCur(ch) && !ch.tok)) return '';
    var v = this.preview(ch), p = v.provider || 'browser', cost = ch.kind !== 'device' && p !== 'browser' && this.keys[p];
    var hear = this.mode === 'ja' || ch.tok ? '' : '<button type="button" class="vp-btn ghost vp-hear" data-vp="hear" data-vpk="line">' + I.play + '<span><b>用' + esc(this.o.name || 'TA') + '的話試聽</b>' + (cost ? '<small>會用一點額度</small>' : p === 'browser' ? '' : '<small>先用裝置的聲音代替</small>') + '</span></button>';
    return hear + '<button type="button" class="vp-btn p" data-vp="ok">' + (ch.tok ? '儲存並使用' : '使用這個聲音') + '</button>';
  };
  PP.render = function (keep) {
    if (retired || this.destroyed) return;
    var el = this.el; if (!el) return;
    var body = el.querySelector('.vp-body'), top = keep && body ? body.scrollTop : 0, ae = document.activeElement, focusQ = ae && ae.getAttribute && ae.getAttribute('data-vpin');
    var keepVals = {};
    Array.prototype.forEach.call(el.querySelectorAll('[data-vpin]'), function (x) { if (x.type !== 'file' && x.type !== 'checkbox' && x.type !== 'password') keepVals[x.getAttribute('data-vpin')] = x.value; });
    if (keepVals.dtext != null) this.ds.text = keepVals.dtext;
    if (keepVals.dname != null) this.ds.name = keepVals.dname;
    if (keepVals.cname != null) this.cl.name = keepVals.cname;
    if (keepVals.sq != null) this.sr.q = keepVals.sq;
    var html = this.bodyHTML();
    if (this.inline) el.innerHTML = this.tabsHTML() + '<div class="vp-body vp-inbody">' + html + '</div>';
    else {
      el.querySelector('.vp-tabw').innerHTML = this.tabsHTML();
      el.querySelector('.vp-body').innerHTML = html;
      el.querySelector('.vp-foot').innerHTML = this.footHTML();
    }
    var nb = el.querySelector('.vp-body'); if (nb) nb.scrollTop = top;
    var sq = el.querySelector('[data-vpin="sq"]'); if (sq) sq.value = this.sr.q;
    if (focusQ) { var f = el.querySelector('[data-vpin="' + focusQ + '"]'); if (f && f.type !== 'file') try { f.focus({ preventScroll: true }); if (f.setSelectionRange && f.type !== 'checkbox') f.setSelectionRange(f.value.length, f.value.length); } catch (e) { /* 略過 */ } }
    var tb = el.querySelector('.vp-tab[aria-selected="true"]'); if (tb && tb.scrollIntoView && !keep) try { tb.parentNode.scrollLeft = Math.max(0, tb.offsetLeft - 40); } catch (e) { /* 略過 */ }
    paint();
  };
  PP.sync = function () {
    var me = this, el = this.el; if (!el) return;
    Array.prototype.forEach.call(el.querySelectorAll('.vp-row[data-vpi]'), function (b) { var r = me.rows[Number(b.getAttribute('data-vpi'))]; b.setAttribute('aria-checked', String(me.choice ? same(me.choice, r) : !!(r && me.isCur(r)))); });
    var bb = el.querySelector('.vp-best'); if (bb && this.top3.length) bb.innerHTML = this.bestBtn();
    var f = el.querySelector('.vp-foot'); if (f && !this.inline) { f.innerHTML = this.footHTML(); paint(); }
  };

  // ---------- 選擇 ----------
  /** 這一列 → 角色的 voice（還沒存） */
  PP.preview = function (r) {
    var v = clone(this.v);
    if (this.mode === 'ja') { v.voiceIdJa = r.id; return v; }
    if (r.kind === 'lib') return fromLib(r.e, v);
    if (r.kind === 'device') {
      var wasCloud = (v.provider || 'browser') !== 'browser';
      v.provider = 'browser'; v.browserVoice = r.bv;
      ['voiceId', 'voiceName', 'lib', 'desc', 'clonedLabel', 'fallback', 'model', 'voiceIdJa'].forEach(function (k) { delete v[k]; });
      if (wasCloud && typeof v.pitch !== 'number') v.pitch = 1;
      return v;
    }
    v.provider = r.prov; v.voiceId = r.prov === 'elevenlabs' && r.tok ? '' : r.id;
    if (r.keep) return v;
    if (r.prov === 'openai') delete v.voiceName; else v.voiceName = r.name;
    if (r.desc && r.prov !== 'openai') v.desc = r.desc; else delete v.desc;
    delete v.lib; delete v.browserVoice;
    if (r.cloned) v.clonedLabel = r.name; else delete v.clonedLabel;
    if (r.prov !== 'elevenlabs') { delete v.model; delete v.voiceIdJa; }
    var fb = fallbackOf({ g: r.g || genderOf(this.o.persona && this.o.persona.gender), a: r.a || bandOf(this.o.persona && this.o.persona.age), t: [] });
    v.fallback = fb; v.pitch = fb.pitch;
    if (typeof v.rate !== 'number') v.rate = 1;
    return v;
  };
  PP.pick = function (i) {
    var r = this.rows[i]; if (!r) return;
    var key = 'r:' + i;
    this.choice = r; this.sync();
    if (playing && playing.key === key) { stop(); return; }
    var o = this.sayOpts(), text = this.mode === 'ja' ? SAMPLE.ja : (this.o.sample || sampleFor(this.v.language));
    if (r.kind === 'device') sayDevice(key, text, this.preview(r), o.who, o.toast);
    else if (r.blob) playAudio(key, r.blob, true, o.toast);
    else if (r.preview) playAudio(key, r.preview, false, o.toast);
    else if (!r.tok) say(key, text, this.preview(r), o);
    if (this.inline && !r.tok) this.apply();
  };
  PP.sayOpts = function () { return { keys: this.keys, who: this.who(), toast: this.o.toast, characterId: this.o.characterId, fetch: this.o.fetch }; };
  PP.hearLine = function () {
    var r = this.choice; if (!r) return;
    var text = this.o.sample || sampleFor(this.v.language), v = this.preview(r);
    if (r.tok) { this.toast('先存起來，才能用 TA 的話試聽。'); return; }
    say('line', text, v, this.sayOpts());
  };
  PP.best = function () { if (!this.top3.length) return; var e = this.bestOf(); this.choice = { kind: 'lib', prov: e.p, id: e.id, e: e, name: e.n }; this.apply(); };
  PP.apply = function () {
    var me = this, r = this.choice;
    if (!r) { if (!this.inline) this.close(); return; }
    if (r.tok) {
      // 描述做出來的：先存進 ElevenLabs 帳號
      var host = this.host(), ni = host.querySelector('[data-vpin="dname"]'), nm = String(ni && ni.value || '').trim() || ((this.o.name || '') + '的聲音');
      var ok = host.querySelector('[data-vp="ok"]'); if (ok) { ok.disabled = true; ok.textContent = '儲存中…'; }
      this.o.api('/api/voices/design/save', { body: { token: r.tok, name: nm, description: this.ds.text } }).then(function (x) { return x || { ok: false }; }, function () { return { ok: false, reason: 'network' }; }).then(function (x) {
        if (!x.ok || !x.voiceId) { me.ds.st = 'err'; me.ds.why = x.reason || 'network'; me.render(true); return; }
        listCache.elevenlabs = null;
        me.choice = { kind: 'cloud', prov: 'elevenlabs', id: String(x.voiceId), name: nm, desc: '照描述做的聲音', preview: '' };
        me.apply();
      });
      return;
    }
    var v = this.preview(r), info = { kind: r.kind, entry: r.kind === 'lib' ? r.e : null, keyed: (v.provider || 'browser') === 'browser' || !!this.keys[v.provider] };
    if (this.inline && this.isCur(r) && !r.keep) return;
    this.v = clone(v);
    if (this.o.onPick) this.o.onPick(clone(v), info);
    if (!this.inline) { stop(); this.close(); }
    else { this.rank(); this.sync(); }
    if (!info.keyed && this.o.toast) this.o.toast(PROV[v.provider] + ' 還沒連接，先用裝置的聲音。');
  };

  // ---------- 事件 ----------
  PP.onClick = function (e) {
    if (retired || this.destroyed) return;
    var t = e.target.closest ? e.target.closest('[data-vp]') : null;
    if (!t || !this.el || !this.el.contains(t) || t.disabled) return;
    var a = t.getAttribute('data-vp'), i = Number(t.getAttribute('data-vpi')), f = this.f, s = this.sr;
    if (a === 'close') { this.close(); return; }
    if (a === 'tab') {
      const tb=this.tabs()[i];
      if (tb && tb.k!==this.tab) {
        stop(); endCapture(this.cl.rec,{quiet:true});
        this.tab=tb.k; this.render(false);
      }
      return;
    }
    if (a === 'row') { this.pick(i); return; }
    if (a === 'best') { this.best(); return; }
    if (a === 'ok') { this.apply(); return; }
    if (a === 'hear') { this.hearLine(); return; }
    if (a === 'services') { this.services(); return; }
    if (a === 'fg') { f.g = FG[i][0]; this.render(true); return; }
    if (a === 'fa') { f.a = FA[i][0]; this.render(true); return; }
    if (a === 'fl') { f.l = FL[i][0]; this.render(true); return; }
    if (a === 'fclear') { this.f = { g: '', a: '', l: '' }; this.render(true); return; }
    if (a === 'code-toggle') { this.code.open = !this.code.open; this.render(true); return; }
    if (a === 'code-ok') { this.codeOk(); return; }
    if (a === 'code-cancel') { var op = this.code.prov, pa = this.code.pasted; this.code = newCode(); this.code.open = true; this.code.prov = op; this.code.pasted = pa; this.render(true); return; }
    if (a === 'codeprov') { this.code.prov = this.provs()[i] || this.code.prov; this.render(true); return; }
    if (a === 'sprov') { s.prov = this.provs()[i] || s.prov; s.voices = []; s.st = 'idle'; this.render(true); return; }
    if (a === 'sg') { s.g = FG[i][0]; this.search(false); return; }
    if (a === 'sa') { s.a = FA[i][0]; this.search(false); return; }
    if (a === 'sl') { s.l = SL[i][0]; this.search(false); return; }
    if (a === 'sgo') { this.search(false); return; }
    if (a === 'smore') { this.search(true); return; }
    if (a === 'dai') { this.designAI(); return; }
    if (a === 'dgo') { this.design(); return; }
    if (a === 'cprov') { this.cl.prov = this.provs()[i] || this.cl.prov; this.render(true); return; }
    if (a === 'crec') { this.record(); return; }
    if (a==='cancel-rec') { endCapture(this.cl.rec); return; }
    if (a === 'cplay') { if (playing && playing.key === 'clone-src') stop(); else if (this.cl.blob) playAudio('clone-src', this.cl.blob, true, this.o.toast); return; }
    if (a === 'cgo') { this.cloneGo(); return; }
  };
  PP.onChange = function (e) {
    if (retired || this.destroyed) return;
    var t = e.target, k = t.getAttribute && t.getAttribute('data-vpin');
    if (k === 'consent') { this.cl.consent = !!t.checked; var b = this.el.querySelector('[data-vp="cgo"]'); if (b) b.disabled = !this.cl.blob || !this.cl.consent || this.cl.st === 'load' || !!this.cl.rec; return; }
    if (k === 'cfile') {
      var file = t.files && t.files[0]; t.value = '';
      if (!file || this.cl.rec || this.destroyed) return;
      if (file.size > 20 * 1024 * 1024) { this.toast('錄音檔要在 20 MB 以內。'); return; }
      this.cl.consent = false; this.cl.blob = file; this.cl.file = file; this.cl.fname = file.name.replace(/\.[^.]+$/, '').slice(0, 30) || '上傳的錄音'; this.cl.secs = 0; this.render(true);
    }
  };
  PP.onKey = function (e) {
    var t = e.target, k = t.getAttribute && t.getAttribute('data-vpin');
    if (e.key === 'Enter' && !e.isComposing) { if (k === 'sq') { e.preventDefault(); this.search(false); } else if (k === 'code' || k === 'codeName') { e.preventDefault(); this.codeOk(); } }
  };
  PP.bind = function (el) {
    var me = this;
    if (el.__vp) return;
    el.__vp = true;
    el.addEventListener('click', function (e) { me.onClick(e); });
    el.addEventListener('change', function (e) { me.onChange(e); });
    el.addEventListener('keydown', function (e) { me.onKey(e); });
  };
  PP.services = function () {
    stop();
    if (this.o.onServices) { this.close(); this.o.onServices(); return; }
    this.close();
    try { if (window.WOS && window.WOS.go) { window.WOS.go('Voice.html#services'); return; } } catch (e) { /* 略過 */ }
    location.href = 'Voice.html#services';
  };
  PP.destroy = function () {
    stop();
    this.destroyed=true;
    if (inlinePicker===this) inlinePicker=null;
    endCapture(this.cl.rec,{quiet:true});
    this.cl.file=this.cl.blob=null; this.cl.consent=false; this.cl.fname=this.cl.name='';
  };
  PP.close = function () { if (this.inline) return; closeOverlay(); };

  // ============================================================
  // 底部抽屜
  // ============================================================
  var ov = null;   // { el, ctrl, opener, onKey }
  function rootOf(o) { return (o && o.root) || document.querySelector('[data-wos-root]') || document.body; }
  function overlay(o, title, cls) {
    closeOverlay(true);
    var el = document.createElement('div');
    el.className = 'vp vp-ov in' + (cls ? ' ' + cls : '');
    el.innerHTML = '<div class="vp-sheet" role="dialog" aria-modal="true" aria-labelledby="vpTitle"><div class="vp-grab" aria-hidden="true"></div>' +
      '<div class="vp-head"><h3 id="vpTitle">' + esc(title) + '</h3><button type="button" class="vp-x" data-vp="close" aria-label="關閉">' + I.x + '</button></div>' +
      '<div class="vp-tabw"></div><div class="vp-body"></div><div class="vp-foot"></div></div>';
    rootOf(o).appendChild(el);
    var st = { el: el, opener: document.activeElement };
    st.onKey = function (e) { if (e.key === 'Escape' && ov === st) { e.stopImmediatePropagation(); e.preventDefault(); closeOverlay(); } };
    window.addEventListener('keydown', st.onKey, true);
    el.addEventListener('click', function (e) { if (e.target === el) closeOverlay(); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.remove('in'); }); });
    ov = st;
    setTimeout(function () { var x = el.querySelector('.vp-x'); if (x && ov === st) try { x.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
    return st;
  }
  function closeOverlay(instant) {
    if (!ov) return;
    var st = ov; ov = null;
    window.removeEventListener('keydown', st.onKey, true);
    if (st.ctrl && st.ctrl.destroy) st.ctrl.destroy();
    stop();
    var el = st.el;
    if (instant) { el.remove(); }
    else { el.classList.add('in'); setTimeout(function () { el.remove(); }, 260); }
    if (st.onClose) try { st.onClose(); } catch (e) { /* 略過 */ }
    if (!instant && st.opener && st.opener.focus && document.contains(st.opener)) try { st.opener.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function open(o) {
    o = o || {};
    var ctrl = new Picker(o), st = overlay(o, o.mode === 'ja' ? '說日文時的聲音' : o.title || (o.name ? o.name + '的聲音' : '挑聲音'), 'vp-pick');
    ctrl.el = st.el.querySelector('.vp-sheet'); st.ctrl = ctrl; st.onClose = o.onClose;
    ctrl.bind(ctrl.el);
    ctrl.render(false);
    ctrl.load();
    return ctrl;
  }
  function picker(el, o) {
    var ctrl = new Picker(o || {});
    ctrl.inline = true;
    inlinePicker=ctrl;
    ctrl.attach = function (node) {
      if (node!==ctrl.el) endCapture(ctrl.cl.rec,{quiet:true});
      ctrl.el=node; node.classList.add('vp','vp-inline'); ctrl.bind(node); ctrl.render(false);
    };
    ctrl.attach(el);
    ctrl.load();
    return ctrl;
  }

  // ============================================================
  // 調聲
  // ============================================================
  function styleIndex(v) { var m = String(v.model || ''); for (var i = 0; i < STYLES.length; i++) if (STYLES[i].model === m) return i; return STYLES.length; }
  function Tuner(o) { this.o = o; this.v = o.voice; this.keys = noKeys(); this.instruct = false; }
  var TP = Tuner.prototype;
  TP.html = function () {
    var v = this.v, p = v.provider || 'browser', keyed = p === 'browser' || this.keys[p], h = '';
    if (!keyed && this.o.keyNote !== false) h += note('info', I.cloud, gone(v) ? '這個聲音停用了，先用裝置的聲音。換一個吧。' : esc(PROV[p] || '雲端聲音') + ' 還沒連接，先用裝置的聲音。' + (PROV[p] === 'AI 服務' ? '' : servicesBtn()));
    h += rangeHTML('rate', '語速', typeof v.rate === 'number' ? v.rate : 1, 0.7, p === 'elevenlabs' && keyed ? 1.2 : 1.3, 0.05, '慢', '快', fx);
    if (p === 'browser' || !keyed) h += rangeHTML('pitch', '音高', typeof v.pitch === 'number' ? v.pitch : 1, 0.5, 1.6, 0.05, '低', '高', fx);
    if (p === 'elevenlabs') {
      var si = styleIndex(v), items = STYLES.map(function (s) { return s.label; });
      if (si === STYLES.length) items.push('自訂');
      h += '<div class="vp-blk"><div class="vp-lab"><span>說話方式</span></div>' + seg('tstyle', items, si) + '<p class="vp-hint">' + esc(si < STYLES.length ? STYLES[si].hint : '原本的設定') + '</p></div>';
      h += rangeHTML('stability', '穩定度', v.stability == null ? EL_DEF.stability : v.stability, 0, 1, 0.05, '情緒起伏', '平穩', pct);
      h += rangeHTML('similarity', '像原聲', v.similarity == null ? EL_DEF.similarity : v.similarity, 0, 1, 0.05, '自由', '貼近原聲', pct);
      h += rangeHTML('style', '風格強度', v.style == null ? EL_DEF.style : v.style, 0, 1, 0.05, '平實', '誇張', pct);
    }
    if ((p === 'openai' && this.instruct) || (p === 'siliconflow' && acts(v))) h += '<label class="vp-fld"><span>說話的樣子</span><textarea class="vp-in vp-ta" rows="3" maxlength="300" data-vpt="instruct" placeholder="例如：輕聲、帶點笑意，句尾放慢">' + esc(v.instruct || '') + '</textarea></label>';
    if (p === 'fish' || p === 'siliconflow') h += rangeHTML('volume', '音量', typeof v.volume === 'number' ? v.volume : 0, -10, 10, 1, '小聲', '大聲', db);
    var cost = p !== 'browser' && keyed;
    h += '<div class="vp-tact"><button type="button" class="vp-btn ghost" data-vp="tplay" data-vpk="tune">' + I.play + '<span><b>試聽</b>' + (cost ? '<small>會用一點額度</small>' : '') + '</span></button>' +
      '<button type="button" class="vp-link" data-vp="treset">恢復預設</button></div>';
    return h;
  };
  TP.render = function () { if (!this.el) return; this.el.innerHTML = this.html(); Array.prototype.forEach.call(this.el.querySelectorAll('.vp-range'), paintRange); paint(); };
  TP.changed = function () { if (this.o.onChange) this.o.onChange(this.v); };
  TP.play = function () {
    say('tune', this.o.sample || sampleFor(this.v.language), this.v, { keys: this.keys, who: this.o.who, toast: this.o.toast, characterId: this.o.characterId, fetch: this.o.fetch });
  };
  TP.bind = function (el) {
    var me = this;
    if (el.__vt) return; el.__vt = true;
    el.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-vp]') : null; if (!t || !el.contains(t)) return;
      var a = t.getAttribute('data-vp'), i = Number(t.getAttribute('data-vpi'));
      if (a === 'tplay') { if (playing && playing.key === 'tune') stop(); else me.play(); return; }
      if (a === 'treset') {
        var v = me.v; v.rate = 1; v.pitch = v.fallback && (v.provider || 'browser') !== 'browser' ? v.fallback.pitch : 1;
        ['stability', 'similarity', 'style', 'model', 'instruct', 'volume'].forEach(function (k) { delete v[k]; });
        stop(); me.render(); me.changed(); return;
      }
      if (a === 'tstyle') { var s = STYLES[i]; if (!s) return; if (s.model) me.v.model = s.model; else delete me.v.model; Object.keys(s.set).forEach(function (k) { me.v[k] = s.set[k]; }); me.render(); me.changed(); return; }
      if (a === 'services') { stop(); if (me.o.onServices) me.o.onServices(); else { closeOverlay(true); try { window.WOS.go('Voice.html#services'); } catch (er) { location.href = 'Voice.html#services'; } } }
    });
    el.addEventListener('input', function (e) {
      var t = e.target;
      if (t.getAttribute('data-vpt') === 'instruct') { var x = String(t.value || '').trim(); if (x) me.v.instruct = x.slice(0, 300); else delete me.v.instruct; me.changed(); return; }
      var name = t.getAttribute('data-vpr'); if (!name) return;
      var val = Number(t.value); me.v[name] = val; paintRange(t);
      var out = t.closest('.vp-blk').querySelector('output'); if (out) out.textContent = (name === 'rate' || name === 'pitch' ? fx : name === 'volume' ? db : pct)(val);
      if (playing && playing.key === 'tune') stop();
      me.changed();
    });
    el.addEventListener('change', function (e) {
      var t = e.target; if (!t.getAttribute('data-vpr')) return;
      var p = me.v.provider || 'browser', keyed = p === 'browser' || me.keys[p];
      if (!keyed || p === 'browser') me.play();   // 裝置的聲音：放開滑桿就唸一句（不花額度）
    });
  };
  function tune(el, o) {
    o = o || {};
    var ctrl = new Tuner(o);
    ctrl.attach = function (node, voice) { if (voice) ctrl.v = voice; ctrl.el = node; node.classList.add('vp', 'vp-tune'); ctrl.bind(node); ctrl.render(); };
    ctrl.setVoice = function (voice) { ctrl.v = voice; ctrl.render(); };
    ctrl.attach(el);
    caps(o.api).then(function (c) { ctrl.keys = Object.assign(noKeys(), c.keys || {}, o.keys || {}); ctrl.instruct = !!c.openaiInstruct; ctrl.render(); });
    return ctrl;
  }
  function openTune(o) {
    o = o || {};
    var st = overlay(o, o.title || '調聲', 'vp-tuneov');
    var body = st.el.querySelector('.vp-body');
    var l = label(o.voice);
    st.el.querySelector('.vp-tabw').innerHTML = '<p class="vp-tsub">' + esc(l.name) + '<span class="vp-dot">・</span>' + esc(l.src) + '</p>';
    st.el.querySelector('.vp-foot').innerHTML = '<button type="button" class="vp-btn p" data-vp="close">好了</button>';
    st.el.querySelector('.vp-foot').addEventListener('click', function (e) { if (e.target.closest('[data-vp="close"]')) closeOverlay(); });
    st.el.querySelector('.vp-head').addEventListener('click', function (e) { if (e.target.closest('[data-vp="close"]')) closeOverlay(); });
    st.onClose = o.onClose;
    var ctrl = tune(body, o);
    st.ctrl = { destroy: function () { stop(); } };
    return ctrl;
  }

  // Chrome 第一次讀取時裝置的聲音清單是空的，要等 voiceschanged
  if (window.speechSynthesis && window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', function () { if (ov && ov.ctrl && ov.ctrl.tab === 'mine' && ov.ctrl.render) ov.ctrl.render(true); });

  window.YWVoicePick = {
    lib: LIB, PROV: PROV, nm: nm,
    match: match, pool: pool, acts: acts, personaOf: personaOf, hasPersona: hasPersona, fallbackOf: fallbackOf, fromLib: fromLib, entryOf: entryOf, label: label, entryLine: entryLine, short: short, gone: gone,
    caps: caps, open: open, picker: picker, tune: tune, openTune: openTune,
    say: say, hear: hear, stop: stop, paint: paint, sampleFor: sampleFor, langNorm: langNorm,
    isOpen: function () { return !!ov; }, close: function () { closeOverlay(); },
    /** 換了金鑰之後：記住的「我的聲音」清單和連上哪幾家都重新問 */
    reset: function () { listCache = {}; capsP = null; capsAt = 0; }
  };
})();
