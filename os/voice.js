/* 聲音與通話（WARMTH OS：我的 → 通知與聲音 → 聲音與通話）

   一頁兩層：
   第一層　角色的聲音（每位角色現在用什麼聲音、可以直接試聽）＋通話／麥克風與聽寫／鈴聲／唱歌／聲音服務 五個入口
   第二層　#c=<角色 id>　某位角色的聲音：試聽、換聲音、說話的樣子、唱歌（唱法、歌手、歌長，存在這台裝置）、進階
   　　　　#call　　　　 通話：低延遲、打斷、等我說完、先應一聲、自己找話說（頻率、多久後道別）、通話後記住你說過的話
   　　　　#mic　　　　　麥克風與聽寫：狀態、測試、辨識方式、雲端服務、辨識語言、辨識時帶上名字
   　　　　#ring　　　　 鈴聲：回鈴／來電、十種系統鈴聲、自訂鈴聲、響鈴方式、角色專屬鈴聲（外殼的 yw-ring.js）
   　　　　#sing　　　　 唱歌：請 TA 唱一首（每位角色的唱法寫在頭像下面）、一起聽的歌單與播放器、AI 作曲、唱歌實驗（試唱實驗、家裡的錄音室）
   　　　　#services　　 聲音服務：ElevenLabs、Fish Audio 的金鑰（其他家不列在這裡，使用者 2026-12-24 的決定）；以前另外填過別家的，只留一列「移除」

   規則：任何識別碼都不進畫面
   ・聲音代碼（data.voice.voiceId／voiceIdJa）、模型代號（data.voice.model）、供應商的內部代號只留在 JS 變數裡，
     不寫進 DOM（文字、value、data-*、aria-*、title 都不行）。清單裡的每一列用陣列索引對回去。
   ・畫面上只有名字，格式是「聲音特色・來源」：voiceName／data.voice.desc 的短版 →「內建聲音」（官方角色原本的聲音）→「自訂聲音」。
   ・已存的代碼與金鑰不回顯；要換的時候才出現一個空的、遮罩的欄位，確認之後馬上清空。
   ・錯誤訊息不貼後端或供應商的原文（那段文字常含代碼、模型代號），一律換成人話。

   存檔
   ・角色的聲音是一組一起決定的設定：改了之後底部「儲存」才亮，離開前沒存會問一次。
     存的時候送完整的 voice 物件（後端是整包取代，少帶一個鍵就等於刪掉）。
   ・通話、麥克風、鈴聲的開關與選項是這台裝置的偏好：改了就存（localStorage／YWRing）。
   ・角色的唱歌設定（唱法、歌手、歌手描述、聊天與通話中的歌長）也是這台裝置的偏好：改了就存（外殼 yw-sing.js 的
     YWSing.settings／saveSettings，localStorage warmth.sing.cfg），不跟著「儲存」走，標題旁輕輕顯示「已套用」。

   資料
   ・角色：GET /api/characters、PUT /api/characters/:id { data:{ voice } }
   ・試音台詞：角色資料最上層的 data.voiceSamples（字串陣列）→ data.voice.previewText → 依語言的預設句
   ・用名字挑聲音：GET /api/voices?provider=…、POST /api/voices/resolve、POST /api/voices/check、
     GET /api/voices/builtin、POST /api/characters/:id/voice-reset（yw-voice-api.js；沒有這些路由的版本會退回「用聲音代碼加入」）
   ・金鑰：GET／PUT /api/settings/voice */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TOP = (function () { try { void window.top.document; return window.top; } catch (e) { return window; } })();
  var Y = function () { try { return TOP.YWSTT || null; } catch (e) { return null; } };
  var LS = (function () { try { return window.localStorage; } catch (e) { return null; } })();
  function lsGet(k) { try { return LS.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { if (v) LS.setItem(k, v); else LS.removeItem(k); } catch (e) { /* 略過 */ } }
  function hint(code) { try { if (TOP.YWVoiceHint) return TOP.YWVoiceHint(code); } catch (e) { /* 略過 */ } return { title: '聽寫發生問題', body: '請再試一次，或先改用打字。' }; }
  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function unlock() { try { if (TOP.YWAudioUnlock) TOP.YWAudioUnlock(); } catch (e) { /* 略過 */ } }

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var LANGS = [['zh-TW', '中文（台灣）'], ['cmn-Hans-CN', '普通話（簡體）'], ['yue-Hant-HK', '粵語'], ['en-US', 'English'], ['ja-JP', '日本語'], ['ko-KR', '한국어']];
  var VLANGS = [['zh-TW', '中文（台灣）'], ['zh-CN', '中文（中國大陸）'], ['zh-HK', '粵語（香港）'], ['en-US', 'English'], ['ja-JP', '日本語'], ['ko-KR', '한국어']];
  var BYES = [['7', '7 分鐘'], ['', '10 分鐘'], ['15', '15 分鐘'], ['30', '30 分鐘'], ['off', '不要自動掛斷']];
  // 用「AI 服務」金鑰的聲音不提是哪一家；bailian 已經拿掉（見 os/voice-pick.js 的 gone）
  var PROV = { elevenlabs: 'ElevenLabs', fish: 'Fish Audio', siliconflow: 'AI 服務', openai: 'AI 服務' };
  var OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'];
  var NAME_IDEAS = ['清冷青年', '溫柔姐姐', '元氣少年', '沉穩低音'];
  // 說話方式（ElevenLabs 的自然／反應快／有表情）與其他調聲：在 os/voice-pick.js
  var SAMPLE = { zh: '今天過得怎麼樣？我一直在等你回來。', en: 'How was your day? I was waiting for you.', ja: '今日はどうだった？ずっと待ってたよ。', ko: '오늘 하루 어땠어? 계속 기다리고 있었어.', yue: '今日過成點呀？我一直等緊你返嚟。' };
  function sampleFor(lang) { lang = String(lang || 'zh-TW'); return /^ja/.test(lang) ? SAMPLE.ja : /^ko/.test(lang) ? SAMPLE.ko : /^en/.test(lang) ? SAMPLE.en : /HK|yue/.test(lang) ? SAMPLE.yue : SAMPLE.zh; }

  var I = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>',
    chev: '<svg class="vchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg class="ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4.5M12 16.6v.4M10.3 4.6 3.2 17a2 2 0 0 0 1.7 3h14.2a2 2 0 0 0 1.7-3L13.7 4.6a2 2 0 0 0-3.4 0z"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM16 16l4 4"/></svg>',
    wave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 6.5v11M12 3.5v17M16 7.5v9M20 10.5v3"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h3l1.5 4-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4.5 6a2 2 0 0 1 2-2z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3.5"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>',
    note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
    cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18.5a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 9.5a4.5 4.5 0 0 1 .5 9z"/></svg>',
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h10M4.5 12h10M4.5 17h6M17 15.5V8l3-1"/><circle cx="15.3" cy="16.5" r="1.8"/></svg>',
    disc: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6zM18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/></svg>',
    pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1 10.5-10.5-3-3L5 16zM14 7l3 3"/></svg>',
    flask: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 14h9"/></svg>',
    desk: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="11" rx="1.5"/><path d="M9 19.5h6M12 15.5v4"/></svg>'
  };

  var state = { loading: true, perm: 'unknown', stt: null, keys: {}, own: {}, shared: {}, chars: [], npcs: [], builtin: null, showAll: false, showNpc: false, heard: '', bad: {} };   // bad：試聽時發現聲音找不到了的角色（換掉之前那一列一直標著）
  var toastT = 0;
  function toast(t) { if (!sameProfile()) return; var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 3400); }

  // ============================================================
  // 讀資料
  // ============================================================
  // This window owns its directory. Only a revision goes back on refresh.
  var voiceOwner = W?.draftOwner?.(), voiceClosed = false, voiceChange = 0;
  var voiceLife = new AbortController();
  var voiceActive = true, previewHandle = null, drawnHub = null, loadId = 0;
  function sameProfile() {
    return !voiceClosed && W?.isCurrentProfile?.() !== false && W?.draftOwner?.() === voiceOwner;
  }
  function expireVoices() {
    if (voiceClosed) return;
    voiceClosed = true;
    voiceLife.abort();
    ed?.read?.abort();
    pauseVoice();
    if (VPK()?.isOpen()) VPK().close();
    ed = tuner = svc = optCb = null;
    stack.length = 0;
    ring.custom = []; ring.ed = null; ring.pv = '';
    state.chars = []; state.npcs = []; state.builtin = state.byId = null;
    state.bad = {}; state.heard = '';
    clearTimeout(subT); clearTimeout(sheetT); clearTimeout(toastT); clearTimeout(singApplied.t);
    const info=document.createElement('p');
    info.role='status';
    info.className='gc vempty';
    info.textContent='已切換帳號，請重新開啟聲音設定。';
    document.body.replaceChildren(info);
  }
  async function readDirectory() {
    const since = state.revision;
    const data = await W.api('/api/characters?view=voice'+(since?'&since='+encodeURIComponent(since):''), {signal:voiceLife.signal});
    if (!sameProfile()) throw Error('profile');
    if (Array.isArray(data)) {
      // A still-active older shell ignores the view parameter.
      const flags = await W.api('/api/voices/builtin',{signal:voiceLife.signal}).catch(()=>null);
      return {rows:data,builtin:flags?.ok ? flags.chars : null};
    }
    if (data?.unchanged && since && data.revision===since) return data;
    if (!Array.isArray(data?.rows)) throw Error('directory');
    return data;
  }
  function load() {
    var revision = voiceChange, thisLoad = ++loadId;
    var y = Y();
    var pPerm = y && y.permission ? y.permission() : Promise.resolve('unknown');
    var pStt = y && y.check ? y.check(true).catch(function () { return null; }) : Promise.resolve(null);
    var pKeys = W.api('/api/settings/voice',{signal:voiceLife.signal}).catch(function () { return null; });
    var pChars = readDirectory().catch(()=>null);
    return Promise.all([pPerm,pStt,pKeys,pChars]).then(function (r) {
      if (!sameProfile() || thisLoad!==loadId) return;
      state.perm = r[0] || 'unknown';
      state.stt = r[1];
      var k = r[2] || {}, env = k.env || {};
      state.shared = k.shared || {};
      state.own = { elevenlabs: !!k.elevenlabsKey, fish: !!k.fishKey };
      state.oldKeys = !!k.old;
      state.keys = { elevenlabs: !!(k.elevenlabsKey || env.elevenlabs), fish: !!(k.fishKey || env.fish), openai: !!(r[1] && r[1].openai), siliconflow: !!(k.siliconflowKey || state.shared.siliconflow) };
      var directory = r[3];
      if (revision===voiceChange) {
        state.listError = !directory;
        if (directory && !directory.unchanged) {
          var all = directory.rows.filter(c=>c && c.id);
          // Keep the active editor separate. Never pin a selected
          // biography or unfinished edit in the cached directory.
          state.byId = new Map(all.map(c=>[c.id,c]));
          state.chars = all.filter(c=>c.kind !== 'npc');
          state.npcs = all.filter(c=>c.kind === 'npc');
          state.builtin = directory.builtin;
          state.compact = !!directory.revision;
          state.revision = directory.revision;
        }
      }
      state.loading = false;
    });
  }
  function charOf(id) { return state.byId?.get(id)||null; }
  function voiceOf(c) { return (c && c.data && c.data.voice) || { provider: 'browser', rate: 1, pitch: 1 }; }

  // ============================================================
  // 名字：畫面上只有名字，沒有代碼
  // ============================================================
  function langNorm(l) { l = String(l || 'zh-TW'); return { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zh: 'zh-TW' }[l] || l; }
  function nameIn(list, v, fb) { for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][1]; return fb; }
  function langName(l) { return nameIn(VLANGS, langNorm(l), '中文（台灣）'); }
  function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  /** 系統給的朗讀聲音名稱常帶一長串尾巴（Microsoft … Online (Natural) - Chinese (Taiwan)），只留名字 */
  function deviceName(n) {
    var s = String(n || '').replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s*Online\s*\(Natural\)/i, '').replace(/\s+-\s+.*$/, '').replace(/\s*\((Enhanced|Premium|增強|優質|高品質)[^)]*\)\s*$/i, '').trim();
    return s || '這台裝置的聲音';
  }
  function sameSaved(c, v) { var s = voiceOf(c); return (v.provider || 'browser') === (s.provider || 'browser') && String(v.voiceId || '') === String(s.voiceId || ''); }
  /** 這是不是官方角色沒改過的內建聲音（後端比對；沒有那條路由的版本用「官方角色＋沒取過名字」判斷） */
  function isBuiltin(c, v) {
    if (!c || c.kind !== 'official' || !v.voiceId || (v.provider || 'browser') === 'browser' || !sameSaved(c, v)) return false;
    var b = state.builtin && state.builtin[c.id];
    if (b) return !!(b.cloud && b.same);
    var s = voiceOf(c);
    return !s.voiceName && !s.clonedLabel;
  }
  /** 角色資料裡對聲音的描述（data.voice.desc）取短版：第一個分句，太長就不用（截一半的描述比沒有更難懂） */
  function shortDesc(d) {
    var s = String(d || '').split(/[，,。；;\n（(]/)[0].trim(), out = '';
    if (/[A-Za-z]{4}/.test(s)) return '';
    // 第一個分句太長：用頓號切，盡量多留幾段，總長不超過 14 個字（「清甜、偏幼的動漫少女音」）
    s.split('、').some(function (x) { var n = out ? out + '、' + x : x; if (Array.from(n).length > 14) return true; out = n; return false; });
    return out;
  }
  /** 聲音的「特色」：自己取的名字 → 描述的短版 →「內建聲音」／「自訂聲音」。整個 App 都叫「內建聲音」 */
  function voiceLabel(c, v) {
    v = v || voiceOf(c);
    var p = v.provider || 'browser';
    if (v.voiceName) return String(v.voiceName);
    if (p === 'browser') return v.browserVoice ? deviceName(v.browserVoice) : '這台裝置的聲音';
    if (p === 'openai') { var id = String(v.voiceId || OPENAI_VOICES[0]).toLowerCase(); return OPENAI_VOICES.indexOf(id) >= 0 ? cap(id) : '雲端聲音'; }
    if (!v.voiceId) return '還沒挑聲音';
    var d = shortDesc(v.desc);
    if (isBuiltin(c, v)) return d || '內建聲音';
    if (v.clonedLabel) return '用錄音做的聲音';
    return d || '自訂聲音';
  }
  /** 聲音的「來源」（短）：內建聲音／ElevenLabs／這台裝置 */
  function sourceName(c, v) {
    var p = v.provider || 'browser';
    if (p === 'browser') return '這台裝置';
    if (p !== 'openai' && !v.voiceId) return '';
    if (isBuiltin(c, v)) return '內建聲音';
    if (goneV(v)) return '已停用';
    if (libOf(v)) return '精選';
    return p === 'openai' ? '雲端聲音' : PROV[p] || '雲端聲音';
  }
  /** 第一層每位角色的副標：「聲音特色・來源」（兩個一樣就只寫一個） */
  function castLine(c, v) {
    var n = voiceLabel(c, v), s = sourceName(c, v);
    if (!s || n === s || n === '這台裝置的聲音') return n;
    return n + '・' + s;
  }
  /** 角色頁「聲音」那一列的小字 */
  function sourceLabel(c, v) {
    var p = v.provider || 'browser';
    if (p === 'browser') return v.browserVoice ? '這台裝置的聲音' : '跟著這台裝置，換一台聽起來會不一樣';
    if (p !== 'openai' && !v.voiceId) return '挑一個聲音，TA 才有自己的聲線';
    if (isBuiltin(c, v)) return (voiceLabel(c, v) === '內建聲音' ? '' : '內建聲音・') + '專門替' + c.name + '準備的';
    if (v.clonedLabel && !v.voiceName) return '用你上傳的錄音做的';
    var e = libOf(v);
    if (goneV(v)) return '已停用';
    if (e) return VPK().short(e) + '・' + VPK().entryLine(e);
    return p === 'openai' ? '雲端聲音' : PROV[p] || '雲端聲音';
  }
  /** 這個聲音在精選聲音庫裡：回傳那一筆（只在程式裡用，代碼不進畫面） */
  function libOf(v) { var P = window.YWVoicePick; return P && v && v.provider !== 'browser' ? P.entryOf(v) : null; }
  function goneV(v) { var P = VPK(); return !!(P && P.gone && P.gone(v)); }
  /** 設了雲端聲音，可是現在說不出來（服務沒連上／還沒挑／那個聲音已經拿掉）：實際上會用裝置的聲音 */
  function fallbackWhy(v) {
    var p = v.provider || 'browser';
    if (p === 'browser') return '';
    if (goneV(v)) return 'gone';
    if (!state.keys[p]) return 'nokey';
    if (p !== 'openai' && !v.voiceId) return 'novoice';
    return '';
  }

  // ============================================================
  // 小元件
  // ============================================================
  function sec(t) { return '<h3 class="sec">' + esc(t) + '<b></b></h3>'; }
  function avatar(c, cls, key) {
    var n = Array.from(String(c.name || '?').trim()).slice(-1)[0] || '?';
    return '<span class="vav' + (cls ? ' ' + cls : '') + '"' + (key ? ' data-av="' + esc(key) + '"' : '') + '>' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="" loading="lazy">' : esc(n)) + '</span>';
  }
  function playBtn(key, label, cls) {
    return '<button type="button" class="vpl' + (cls ? ' ' + cls : '') + '" data-play="' + esc(key) + '" aria-label="' + esc(label) + '">' + I.play + '<span class="spin" aria-hidden="true"></span><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span></button>';
  }
  function navRow(act, icon, title, sub, extra) {
    return '<button type="button" class="vrow" data-act="' + act + '"' + (extra || '') + '><span class="vtile">' + icon + '</span><span class="t"><b>' + esc(title) + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + I.chev + '</button>';
  }
  function valRow(act, title, val, sub) {
    return '<button type="button" class="vrow plain" data-act="' + act + '"><span class="t"><b>' + esc(title) + '</b>' + (sub ? '<small class="wrap">' + esc(sub) + '</small>' : '') + '</span><span class="val">' + esc(val) + '</span>' + I.chev + '</button>';
  }
  function swRow(name, title, sub, on) {
    return '<label class="vswr"><span><b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><input type="checkbox" class="sw" data-sw="' + name + '"' + (on ? ' checked' : '') + '></label>';
  }
  /** 分段選擇：items＝[[值, 字, 停用?]…]；滑塊的位置用 --i（不重畫就能滑過去） */
  function seg(name, items, cur) {
    var idx = -1;
    items.forEach(function (it, i) { if (it[0] === cur) idx = i; });
    return '<div class="vsg" role="group" data-seg="' + name + '" data-wk-capsule="vsg-' + name + '" style="--n:' + items.length + ';--i:' + Math.max(0, idx) + '"' + (idx < 0 ? ' data-none' : '') + '>' + items.map(function (it) {
      return '<button type="button" data-v="' + esc(it[0]) + '" aria-pressed="' + (it[0] === cur) + '"' + (it[2] ? ' disabled' : '') + '>' + esc(it[1]) + '</button>';
    }).join('') + '</div>';
  }
  function segSet(el, val) {
    var bs = $$('button', el), idx = -1;
    bs.forEach(function (b, i) { var on = b.getAttribute('data-v') === val; b.setAttribute('aria-pressed', String(on)); if (on) idx = i; });
    if (idx >= 0) { el.style.setProperty('--i', String(idx)); el.removeAttribute('data-none'); }
  }
  function slider(name, title, val, min, max, step, lo, hi, fmt) {
    return '<div class="vblock"><div class="lab"><span id="lab-' + name + '">' + esc(title) + '</span><output>' + esc(fmt(val)) + '</output></div>' +
      '<div class="vslw"><i>' + esc(lo) + '</i><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" data-rng="' + name + '" aria-labelledby="lab-' + name + '"><i>' + esc(hi) + '</i></div></div>';
  }
  function paintRange(el) {
    var min = Number(el.min || 0), max = Number(el.max || 100), v = Number(el.value);
    el.style.setProperty('--p', (max > min ? Math.max(0, Math.min(100, (v - min) / (max - min) * 100)) : 0).toFixed(1) + '%');
  }
  function paintRanges(root) { $$('input[type="range"]', root || document).forEach(paintRange); }
  var fx = function (n) { return Number(n).toFixed(2).replace(/0$/, '') + '×'; };
  var pct = function (n) { return Math.round(Number(n) * 100) + '%'; };

  // ============================================================
  // 底部抽屜（共用一個 #sheet）
  // ============================================================
  var sheetKind = '', sheetT = 0;
  function sheetOpen() { return !!$('#sheet') && !$('#sheet').hidden; }
  function openSheetEl(kind) {
    var sh = $('#sheet');
    clearTimeout(sheetT);
    sheetKind = kind || 'ring';
    if (!sh.hidden && !sh.classList.contains('in')) return;   // 已經開著：只換內容
    sh.hidden = false; sh.classList.add('in');
    requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.remove('in'); }); });
  }
  function closeSheetEl() {
    var sh = $('#sheet');
    if (!sh) return;
    if (sh.hidden) return;
    ring.ed = null; svc = null; optCb = null; sheetKind = '';
    sh.classList.add('in');
    clearTimeout(sheetT);
    sheetT = setTimeout(function () { sh.hidden = true; sh.innerHTML = ''; }, 280);
  }
  function sheet(kind, title, body, foot, cls) {
    if (!sameProfile()) return;
    $('#sheet').innerHTML = '<div class="card' + (cls ? ' ' + cls : '') + '" role="document"><div class="vhead"><h3 id="vs-title">' + esc(title) + '</h3>' +
      '<button type="button" class="x" data-act="sheet-close" aria-label="關閉">' + I.x + '</button></div><div class="vbody">' + body + '</div>' + (foot || '') + '</div>';
    openSheetEl(kind);
  }
  /** 選一個：opts＝[[值, 字, 說明?]…] */
  function optionSheet(kind, title, opts, cur) {
    sheet(kind, title, '<div class="vopts" role="radiogroup" aria-label="' + esc(title) + '">' + opts.map(function (o, i) {
      return '<button type="button" class="vopt" role="radio" aria-checked="' + (o[0] === cur) + '" data-opt="' + i + '"><span class="t"><b>' + esc(o[1]) + '</b>' + (o[2] ? '<small>' + esc(o[2]) + '</small>' : '') + '</span>' + I.check + '</button>';
    }).join('') + '</div>');
  }

  // ============================================================
  // 兩層畫面與返回
  // ============================================================
  var stack = [];   // 第二層的路徑，例：['c:official_x']、['c:official_x', 'services']、['ring']
  var subT = 0;
  function cur() { return stack.length ? stack[stack.length - 1] : ''; }
  function hashOf(r) { return r ? (r.slice(0, 2) === 'c:' ? '#c=' + encodeURIComponent(r.slice(2)) : '#' + r) : '#'; }
  function setHash() { try { history.replaceState(history.state, '', hashOf(cur()) === '#' ? location.pathname + location.search : hashOf(cur())); } catch (e) { /* 略過 */ } }
  function routeOfHash() {
    var h = String(location.hash || '').replace(/^#/, '');
    if (!h) return '';
    if (h.slice(0, 2) === 'c=') { var id = ''; try { id = decodeURIComponent(h.slice(2)); } catch (e) { id = ''; } return id && charOf(id) ? 'c:' + id : ''; }
    return ['call', 'mic', 'ring', 'sing', 'services'].indexOf(h) >= 0 ? h : '';
  }
  function titleOf(r) {
    if (r.slice(0, 2) === 'c:') { var c = charOf(r.slice(2)); return (c ? c.name : 'TA') + '的聲音'; }
    return { call: '通話', mic: '麥克風與聽寫', ring: '鈴聲', sing: '唱歌', services: '聲音服務' }[r] || '';
  }
  function showSub(instant) {
    var sub = $('#sub'), hub = $('#hub');
    clearTimeout(subT);
    sub.hidden = false;
    if (instant) { sub.classList.add('drag'); hub.classList.add('drag'); }
    void sub.offsetWidth;
    sub.classList.add('on'); hub.classList.add('under');
    hub.setAttribute('aria-hidden', 'true');
    if (instant) requestAnimationFrame(function () { sub.classList.remove('drag'); hub.classList.remove('drag'); });
  }
  function hideSub() {
    var sub = $('#sub'), hub = $('#hub');
    sub.classList.remove('on'); hub.classList.remove('under');
    hub.removeAttribute('aria-hidden');
    clearTimeout(subT);
    subT = setTimeout(function () { if (!stack.length) { sub.hidden = true; $('#subMain').innerHTML = ''; subDrawn = ''; setFoot(''); } }, 520);
  }
  /** 進到第二層的某個畫面 */
  function push(r, opt) {
    opt = opt || {};
    var was = stack.length;
    if (r.slice(0, 2) === 'c:' && (!ed || ed.c.id !== r.slice(2))) { if (!startEdit(r.slice(2))) return; }
    stopTest();
    stopPlay();
    stack.push(r);
    setHash();
    // 先讓第二層顯示出來再畫：藏著（display:none）的捲動區設 scrollTop 沒有作用，會停在上一位捲到的地方
    if (!was) { discardCast(); showSub(!!opt.instant); }
    $('#subMain').scrollTop = 0;
    renderSub(true);
    if (was) { var m = $('#subMain'); m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap'); }
    if (r === 'ring') loadCustom();
  }
  /** 回上一層（按返回、外殼的返回、從左緣右滑放開）。force＝不問沒存的改動 */
  function up(force) {
    if (!stack.length) return false;
    var r = cur();
    if (r.slice(0, 2) === 'c:' && !force && isDirty()) { askLeave(); return true; }
    stopTest(); stopPlay();
    stack.pop();
    if (r.slice(0, 2) === 'c:') {
      ed?.read?.abort();
      ed=null; tuner=null;
    }
    setHash();
    if (stack.length) { renderSub(true); var m = $('#subMain'); m.classList.remove('swap'); void m.offsetWidth; m.classList.add('swap'); }
    else { hideSub(); renderHub(); }
    return true;
  }
  function setFoot(html) {
    var f = $('#subFoot'), sub = $('#sub');
    f.hidden = !html; f.innerHTML = html || '';
    sub.classList.toggle('has-foot', !!html);
  }
  /** 重畫第二層；fresh＝換了畫面（捲回最上面），否則留在原本捲到的位置 */
  var subDrawn = '';   // 上一次畫的是哪個畫面（不同的畫面不沿用捲動位置）
  function renderSub(fresh) {
    if (!sameProfile()) return;
    var r = cur(), m = $('#subMain');
    if (!r) return;
    var top = fresh || subDrawn !== r ? 0 : m.scrollTop;
    subDrawn = r;
    $('#subTitle').textContent = titleOf(r);
    var out = r.slice(0, 2) === 'c:' ? detailHTML() : r === 'call' ? callHTML() : r === 'mic' ? micHTML() : r === 'ring' ? '<div id="ringsec">' + ringHTML() + '</div>' : r === 'sing' ? singHTML() : servicesHTML();
    m.innerHTML = out.html !== undefined ? out.html : out;
    setFoot(out.foot || '');
    m.scrollTop = top;
    paintRanges(m);
    paintPlay();
    if (r.slice(0, 2) === 'c:') { mountTune(); syncDirty(); }
    if (r === 'ring') liveWave();
    if (r === 'call') mossRefresh();
  }
  function rerender() { if (stack.length) renderSub(false); else renderHub(); }

  // 外殼按返回／從左緣右滑：先收抽屜，再回上一層，都沒有才真的離開這一頁
  if (W) {
    var origBack = W.handleBack, origDrag = W.nestDrag;
    try {
      W.handleBack = function () {
        if (VPK() && VPK().isOpen()) { VPK().close(); return true; }
        if (sheetOpen()) { closeSheetEl(); return true; }
        if (stack.length) { up(); return true; }
        return origBack ? origBack.apply(this, arguments) : false;
      };
      W.nestDrag = function () {
        if (sheetOpen() || (VPK() && VPK().isOpen()) || !stack.length) return origDrag ? origDrag.apply(this, arguments) : null;
        var sub = $('#sub'), hub = $('#hub'), wd = sub.getBoundingClientRect().width || 1, sc = wd / (sub.offsetWidth || 1);
        sub.classList.add('drag'); hub.classList.add('drag');
        return {
          move: function (p) {
            p = Math.max(0, Math.min(1, p));
            sub.style.transform = 'translate3d(' + (p * wd / sc).toFixed(1) + 'px,0,0)';
            hub.style.transform = 'translate3d(' + (-22 * (1 - p)).toFixed(2) + '%,0,0)'; hub.style.opacity = String(.35 + .65 * p);
          },
          end: function (p, v) {
            sub.classList.remove('drag'); hub.classList.remove('drag');
            sub.style.transform = ''; hub.style.transform = ''; hub.style.opacity = '';
            if (p > 0.33 || v > 0.0009) up();
          }
        };
      };
    } catch (e) { /* 單獨打開時沒有外殼 */ }
  }

  // ============================================================
  // 第一層
  // ============================================================
  /** 第一層的一位角色：頭像、名字、「聲音特色・來源」；整列點下去進角色頁，右邊一顆試聽。
      服務沒連上只是中性的灰字（上面已經有一句總的說明）；橘色只留給真的出錯的那一位（例如聲音找不到了） */
  function castRow(c, i) {
    var v = voiceOf(c), why = fallbackWhy(v), bad = state.bad[c.id];
    var own = (v.provider || 'browser') !== 'browser' && !why;   // 有自己的（雲端）聲音：名字前面一個小聲波，一眼分得出來
    var line = bad ? '找不到這個聲音' : why === 'nokey' ? voiceLabel(c, v) + '・還沒連接' : castLine(c, v);
    var sub = bad ? '<small class="warn">' + I.alert + '<span>' + esc(line) + '</span></small>'
      : '<small' + (own ? ' class="own"' : '') + '>' + (own ? I.wave : '') + '<span>' + esc(line) + '</span></small>';
    return '<div class="vc" data-id="' + esc(c.id) + '" data-speak="hub:' + i + '"><button type="button" class="vc-main" data-act="char" data-i="' + i + '" aria-label="' + esc(c.name) + '的聲音：' + esc(line) + '">' + avatar(c, '', 'hub:' + i) +
      '<span class="t"><b>' + esc(c.name) + '</b>' + sub + '</span></button>' + playBtn('hub:' + i, '試聽' + c.name + '的聲音') + '</div>';
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  /** 去連接：只缺「AI 服務」的就帶去那裡 */
  function connectBtn(miss, cls) { var ai = miss.every(function (k) { return PROV[k] === 'AI 服務'; }); return '<button type="button" class="' + cls + '" data-act="' + (ai ? 'go-ai' : 'go-services') + '">去連接</button>'; }
  function hubStatus() {
    var st = RG() ? RG().settings() : null;
    var route = sttRoute(), perm = permState();
    var conn = SVCS.concat('siliconflow').filter(function (k) { return state.keys[k]; }).map(function (k) { return PROV[k]; });
    return {
      call: lsGet('yw_call_fast') === 'off' ? '完整音色' + (lsGet('yw_call_barge') === 'off' ? '' : '，可以插話') : '回得快' + (lsGet('yw_call_barge') === 'off' ? '' : '，可以插話'),
      mic: perm.bad ? esc(perm.label) : route.bad ? esc(route.label) : esc(perm.label + '，' + route.label),
      ring: st && RG() ? '來電：' + esc(RG().toneName(st.inTone)) : '回鈴與來電鈴聲',
      sing: '請 TA 唱一首，或聽唱過的歌',
      services: conn.length ? '<i class="vdot ok"></i>' + esc(conn.join('、')) + ' 已連接' : '還沒連接'
    };
  }
  // Keep native scrolling. Only windows near the viewport contain live
  // buttons, images or play controls. The empty windows retain their height
  // and are keyboard-accessible, including when tabbing backwards.
  const voiceBatch = 12;
  let castObserver, castSize;
  function discardCast() {
    castObserver?.disconnect(); castSize?.disconnect();
    castObserver = castSize = null;
  }
  function voiceGroup(rows,start,count) {
    let html = '';
    for (let i=start;i<start+count;i++) html+=castRow(rows[i],i+(rows===state.npcs ? state.chars.length : 0));
    return html;
  }
  function voiceList(rows,npc) {
    if (rows.length<=48 || !window.IntersectionObserver) return voiceGroup(rows,0,rows.length);
    let html='';
    for(let i=0;i<rows.length;i+=voiceBatch){
      const count=Math.min(voiceBatch,rows.length-i);
      const label='第 '+(i+1)+' 到 '+(i+count)+' 位'+(npc?'其他人物':'角色')+'的聲音';
      html+='<div class="voice-window" role="group" aria-label="'+label+'" data-start="'+i+
        '" data-n="'+count+'" data-list="'+(npc?'npcs':'chars')+'" style="--count:'+count+'"'+
        (i===0?'':' tabindex="0"')+'>'+(i===0?voiceGroup(rows,0,count):'')+'</div>';
    }
    return html;
  }
  function fillCast(block) {
    if (block.childElementCount || !block.isConnected) return;
    const rows=state[block.dataset.list];
    block.innerHTML=voiceGroup(rows,+block.dataset.start,+block.dataset.n);
    block.removeAttribute('tabindex');
  }
  function freeCast(block) {
    if (!block.childElementCount || block.contains(document.activeElement)) return;
    block.tabIndex=0;
    block.replaceChildren();
  }
  function observeCast(main) {
    if (!voiceActive || !sameProfile() || cur() || !main) return;
    const blocks=main.querySelectorAll('.voice-window');
    if (!blocks.length) return;
    const observer=castObserver=new IntersectionObserver(entries=>{
      if (observer!==castObserver || !sameProfile()) return;
      for (const {target,isIntersecting} of entries) {
        target._near=isIntersecting;
        if (isIntersecting) fillCast(target);
        else freeCast(target);
      }
      if (playing) paintPlay();
    },{root:main,rootMargin:'720px 0px'});
    const syncSize=()=>{
      if (observer!==castObserver) return;
      const row=main.querySelector('.voice-window .vc');
      if (!row) return;
      const h=row.offsetHeight;
      if (h>=74) main.style.setProperty('--voice-row',h+'px');
    };
    syncSize();
    if (window.ResizeObserver) {
      castSize=new ResizeObserver(syncSize);
      castSize.observe(main);
    }
    blocks.forEach(block=>observer.observe(block));
  }
  function activateCast(event) {
    const target=event.target;
    if (!target.matches?.('.voice-window') || !sameProfile()) return;
    const back=event.relatedTarget && (target.compareDocumentPosition(event.relatedTarget)&Node.DOCUMENT_POSITION_FOLLOWING);
    fillCast(target);
    const controls=target.querySelectorAll('button');
    controls[back?controls.length-1:0]?.focus();
    paintPlay();
  }
  function releaseCast(event) {
    const block=event.target.closest?.('.voice-window');
    if (block && block._near===false) queueMicrotask(()=>freeCast(block));
  }
  function renderHub() {
    if (state.loading || !sameProfile()) return;
    var m = $('#main'), top = m.scrollTop, h = '';
    discardCast();
    var LIMIT = 8, list = state.chars, shown = state.showAll || list.length <= LIMIT ? list : list.slice(0, LIMIT - 1);
    // 問題只有一個（聲音服務沒連上）：最上面說一次、給一顆按鈕，不在每一列各警告一次
    var miss = [], waiting = list.filter(function (c) { var v = voiceOf(c), p = v.provider || 'browser'; if (fallbackWhy(v) !== 'nokey') return false; if (miss.indexOf(p) < 0) miss.push(p); return true; }).length;
    if (waiting) h += '<div class="gc vnotice"><span class="vtile">' + I.cloud + '</span><p>' + waiting + ' 位的聲音還沒連接（' + esc(uniq(miss.map(function (k) { return PROV[k] || '雲端聲音'; })).join('、')) + '），先用裝置的聲音。</p>' + connectBtn(miss, 'btn') + '</div>';
    h += sec('角色的聲音');
    if (state.listError) h+='<div class="gc vempty" role="alert">暫時讀不到聲音清單。<button type="button" class="btn" data-act="retry-list">重新讀取</button></div>';
    if (!list.length && !state.listError) {
      h += '<div class="gc vempty"><span class="vtile">' + I.wave + '</span><b>還沒有角色</b><p>建立角色之後，就能在這裡替 TA 挑聲音、試聽。</p><button type="button" class="btn p" data-act="create">建立角色</button></div>';
    } else {
      h += '<div class="gc vcast">' + voiceList(shown,false) +
        (shown.length < list.length ? '<button type="button" class="vmore" data-act="all">顯示全部 ' + list.length + ' 位</button>' : '') + '</div>';
    }
    if (state.npcs.length) {
      h += '<div class="gc" style="margin-top:12px"><button type="button" class="vadv-h" data-act="npc" aria-expanded="' + !!state.showNpc + '"><span>其他人物</span>' + I.chev + '</button>' +
        '<div class="vfold' + (state.showNpc ? ' open' : '') + '"><div>' + (state.showNpc ? voiceList(state.npcs,true) : '') + '</div></div></div>';
    }
    var s = hubStatus();
    h += '<div class="vgap"></div><div class="gc">' +
      navRow('go-call', I.phone, '通話', esc(s.call)) +
      navRow('go-mic', I.mic, '麥克風與聽寫', s.mic) +
      navRow('go-ring', I.bell, '鈴聲', s.ring) +
      navRow('go-sing', I.note, '唱歌', esc(s.sing)) +
      navRow('go-services', I.cloud, '聲音服務', s.services) + '</div>';
    m.innerHTML = h;
    drawnHub=hubKey();
    observeCast(m);
    m.scrollTop = top;
    paintPlay();
  }

  // ============================================================
  // 試聽
  // ============================================================
  var playing = null;   // { key, st:'load'|'play', audio, url, t0, dur }
  var printRaf = 0;
  // Same per-phrase shaping as a call. Only fixed text and a local
  // system voice. Previewing an unsaved preset must never start a call,
  // use a cloud speaker or write the preset to the character.
  function tryPace(button, role, panel, status) {
    if (panel.solo) return panel.solo.stop();
    if (!sameProfile() || !voiceActive || document.hidden) return;
    const syn = window.speechSynthesis, R = window.WarmthRhythm, L = window.WarmthPolyglot;
    const unavailable = '找不到可用的裝置音色。請先在系統的朗讀設定下載語音。';
    if (!syn || !window.SpeechSynthesisUtterance || !R?.delivery) return status(unavailable);
    const busy = () => test || TOP.YWCall?.state?.id || syn.speaking || syn.pending || syn.paused;
    if (busy()) return status('請在通話、收音或其他朗讀結束後試聽。');
    const v = role.data?.voice || {}, p = R.validate(panel.dna);
    const mode = R.resolve(panel.speedMode);
    const samples = {
      zh: ['明天要不要出去走走？', '我聽說河邊的花開了。'],
      yue: ['聽日去唔去行吓？', '聽講河邊啲花開咗喇。'],
      ja: ['明日、散歩しない？', '川沿いの花が咲いたんだって。'],
      ko: ['내일 산책할까?', '강가에 꽃이 피었대.'],
      en: ['Want to go for a walk tomorrow?', 'I heard the flowers are out by the river.'],
      fr: ['On se promène demain ?', 'Les fleurs ont éclos au bord de la rivière.'],
      de: ['Gehen wir morgen spazieren?', 'Am Fluss blühen schon die Blumen.'],
      es: ['¿Salimos a pasear mañana?', 'Me han dicho que ya hay flores junto al río.']
    };
    let timer, live, guard, selected, pair;
    const caption = button.lastChild, original = caption.nodeValue;
    const active = () => panel.solo === handle && button.isConnected && sameProfile() &&
      voiceActive && !document.hidden && !TOP.YWCall?.state?.id;
    const handle = panel.solo = previewHandle = {stop};
    function stop(reason) {
      if (panel.solo !== handle) return;
      panel.solo = null;
      if (previewHandle === handle) previewHandle = null;
      clearTimeout(timer);clearTimeout(guard);
      syn.removeEventListener?.('voiceschanged', choose);
      caption.nodeValue = original;
      button.setAttribute('aria-pressed','false');
      if (live) {
        live.onend = live.onerror = null;
        try { syn.cancel(); } catch {}
        live = null;
      }
      if (typeof reason === 'string') status(reason);
    }
    function line(i) {
      if (!active() || busy()) return stop();
      const text = pair[i], d = R.delivery(text, pair[i-1], {p});
      const u = new SpeechSynthesisUtterance(text);
      u.lang = selected.lang;
      u.rate = Number(v.rate) || 1;
      u.pitch = Number(v.pitch) || 1;
      if (selected.name !== v.browserVoice)
        TOP.YWSay?.fit?.(u, {who:role, voices:[selected]});
      u.voice = selected;
      u.rate = Math.max(.5, Math.min(2, u.rate*p.speed*d.rate));
      u.pitch = Math.max(.5, Math.min(1.8, u.pitch*d.lift));
      live = u;
      u.onend = () => {
        if (live !== u) return;
        live = null;
        if (!active() || i+1===pair.length) return stop();
        timer = setTimeout(()=>line(i+1), R.gap(text,0,p,mode,d.space));
      };
      u.onerror = () => { if (live === u) { live = null;stop('裝置無法播放這個音色。'); } };
      try { syn.speak(u); } catch { u.onerror(); }
    }
    function choose() {
      if (!active() || selected) return;
      const all = syn.getVoices();
      if (!all.length) return;
      const voices = all.filter(x=>x.localService===true);
      const mine = voices.find(x=>x.name===v.browserVoice);
      const lang = L.locale(v.language || mine?.lang) || 'zh-TW';
      const options = [lang, 'zh-TW', 'en-US', ...voices.map(v=>L.locale(v.lang))];
      for (const id of options) {
        pair = samples[L.root(id)];
        if (!pair) continue;
        selected = L.deviceVoice(id, v.browserVoice, voices, role);
        if (selected) break;
      }
      if (!selected) return stop(unavailable);
      syn.removeEventListener?.('voiceschanged', choose);
      clearTimeout(timer);
      status('裝置音色 · '+selected.name);
      line(0);
    }
    caption.nodeValue = '停止試聽';
    button.setAttribute('aria-pressed','true');
    timer = setTimeout(()=>stop(unavailable), 1800);
    guard = setTimeout(()=>stop('試聽已結束。'), 30000);
    syn.addEventListener?.('voiceschanged', choose);
    choose();
  }

  function stopPlay() {
    if (!playing) return;
    var p = playing; playing = null;
    if (p.controller) p.controller.abort();
    clearTimeout(p.timeout); cancelAnimationFrame(printRaf);
    try {
      if (p.audio) {
        if (window.YWVoiceStream?.release) window.YWVoiceStream.release(p.audio);
        else {
          p.audio.onended=p.audio.onerror=p.audio.onplaying=null;
          p.audio.pause(); p.audio.removeAttribute('src');
          if (p.audio.readyState) p.audio.load();
        }
      }
    } catch (e) { /* 略過 */ }
    try { if (p.url) URL.revokeObjectURL(p.url); } catch (e) { /* 略過 */ }
    try { if (p.speech && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    paintPlay();
  }
  /** 把「誰在播」畫到畫面上：試聽鈕的三種樣子、頭像外圈、角色頁的大按鈕與聲紋 */
  function paintPlay() {
    $$('[data-play]').forEach(function (b) {
      var st = playing && playing.key === b.getAttribute('data-play') ? playing.st : '';
      if (b.getAttribute('data-st') !== st) b.setAttribute('data-st', st);
      if (b.classList.contains('vlisten')) {
        var want = st === 'load' ? 'load' : st === 'play' ? 'play' : 'idle';
        if (b.getAttribute('data-face') !== want) {
          b.setAttribute('data-face', want);
          b.innerHTML = want === 'load' ? '<span class="spin" aria-hidden="true"></span>準備中' : want === 'play' ? I.stop + '停止' : I.play + '聽聽看';
        }
      } else if (b.tagName === 'BUTTON' && b.classList.contains('vpl')) {
        var base = b.getAttribute('data-label') || b.getAttribute('aria-label') || '';
        if (!b.getAttribute('data-label')) b.setAttribute('data-label', base);
        b.setAttribute('aria-label', st ? base.replace(/^試聽/, '停止試聽') : base);
      }
    });
    $$('[data-av]').forEach(function (a) { a.classList.toggle('speaking', !!(playing && playing.st === 'play' && playing.key === a.getAttribute('data-av'))); });
    var pr = $('#print');
    if (pr) {
      var mine = playing && playing.key === 'detail';
      pr.classList.toggle('wait', !!(mine && playing.st === 'load'));
      pr.classList.toggle('live', !!(mine && playing.st === 'play'));
      cancelAnimationFrame(printRaf);
      if (mine && playing.st === 'play') printLoop(); else printRest();
    }
  }
  function printRest() { $$('#print i').forEach(function (b) { b.className = ''; b.style.setProperty('--h', b.getAttribute('data-h')); }); }
  function printLoop() {
    var bars = $$('#print i'), n = bars.length, me = playing;
    if (!n || !me) return;
    (function tick() {
      if (playing !== me || me.st !== 'play' || !document.getElementById('print')) return;
      var now = performance.now(), t = (now - me.t0) / 1000, pos;
      if (me.audio && me.audio.duration > 0 && isFinite(me.audio.duration)) pos = me.audio.currentTime / me.audio.duration;
      else pos = Math.min(.98, t / Math.max(1, me.dur || 4));
      for (var i = 0; i < n; i++) {
        var x = i / n, base = Number(bars[i].getAttribute('data-h')), near = Math.abs(x - pos);
        // 沒辦法從這一頁量到真的音量（播放器在外殼那一層）：用兩個不同步的慢波讓它像在說話
        var wob = .62 + .38 * Math.sin(t * 7.3 + i * 1.7) * Math.sin(t * 3.1 + i * .6);
        var hgt = near < .05 ? Math.min(1, base * 1.25 + .18) : base * wob;
        bars[i].style.setProperty('--h', Math.max(.1, hgt).toFixed(3));
        var cls = near < .03 ? 'hi' : x < pos ? 'past' : '';
        if (bars[i].className !== cls) bars[i].className = cls;
      }
      printRaf = requestAnimationFrame(tick);
    })();
  }
  /** 每個聲音一個聲紋：由聲音的來源與名字算出來（看得出不一樣，但推不回任何代碼） */
  function printHTML(seedText) {
    var s = 2166136261, str = String(seedText || 'voice');
    for (var i = 0; i < str.length; i++) { s ^= str.charCodeAt(i); s = Math.imul(s, 16777619); }
    var rnd = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1000) / 1000; };
    var N = 38, a = rnd() * 6, b = rnd() * 6, f1 = 2 + rnd() * 3, f2 = 5 + rnd() * 6, out = '';
    for (var k = 0; k < N; k++) {
      var x = k / (N - 1), env = Math.pow(Math.sin(Math.PI * x), .7);
      var hgt = Math.max(.1, Math.min(1, env * (.28 + .42 * Math.abs(Math.sin(a + x * f1 * Math.PI)) + .3 * Math.abs(Math.sin(b + x * f2 * Math.PI))) + rnd() * .1));
      out += '<i data-h="' + hgt.toFixed(2) + '" style="--h:' + hgt.toFixed(2) + ';--k:' + k + '"></i>';
    }
    return out;
  }
  function voicesFor(lang) {
    if (!window.speechSynthesis) return [];
    var all = window.speechSynthesis.getVoices() || [], pre = String(langNorm(lang)).slice(0, 2).toLowerCase();
    return all.filter(function (v) { return String(v.lang || '').toLowerCase().indexOf(pre) === 0; });
  }
  function deviceSay(key, text, v) {
    if (!window.speechSynthesis) { toast('這個瀏覽器沒有內建的朗讀聲音。'); return; }
    var u = new SpeechSynthesisUtterance(text), lang = langNorm(v.language);
    u.lang = lang; u.rate = v.rate || 1; u.pitch = v.pitch || 1;
    var vv = (window.speechSynthesis.getVoices() || []).filter(function (x) { return x.name === v.browserVoice; })[0];
    if (vv) u.voice = vv;
    else if ((window.speechSynthesis.getVoices() || []).length && !voicesFor(lang).length) toast('這台裝置沒有「' + langName(lang) + '」的聲音，會用預設的聲音唸。');
    else { var N = null; try { N = TOP.YWSay || null; } catch (e) { N = null; } if (N && N.fit) N.fit(u, { who: ed && ed.c, voices: window.speechSynthesis.getVoices() || [] }); }   // 沒選：跟聊天時一樣挑，試聽到的就是之後聽到的
    var me = { key: key, st: 'play', speech: true, t0: performance.now(), dur: Math.max(1.5, Array.from(text).length * .2 / (u.rate || 1)) };
    stopPlay(); playing = me;
    u.onend = u.onerror = function () { if (playing === me) stopPlay(); };
    try { window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch (e) { playing = null; toast('這個瀏覽器現在唸不出來，再試一次。'); }
    paintPlay();
  }
  /** 放進中文句子裡的名字：英文名前後留一格，中文名不留；start＝句子開頭 */
  function pad(s) { s = String(s); return (/^[\x21-\x7e]/.test(s) ? ' ' : '') + s + (/[\x21-\x7e]$/.test(s) ? ' ' : ''); }
  function nm(k, start) { var s = pad(PROV[k] || '聲音服務'); return start ? s.replace(/^ /, '') : s; }
  /** 後端的錯誤原文不能給人看（裡面常有代碼）：只取狀態碼，換成人話 */
  function ttsMessage(kind, prov, who) {
    var name = nm(prov, true), ai = PROV[prov] === 'AI 服務';
    if (kind === 402) return name + '的額度用完了，儲值後就能繼續。';
    if (kind === 403 && ai) return 'AI 服務的金鑰還不能用語音，可能要先完成實名認證。';
    if (kind === 401 || kind === 403) return name + '不接受這把金鑰，重新連接一次。';
    if (kind === 404 || kind === 400 || kind === 422) return who && !ai ? who + '的聲音找不到了，換一個吧。' : '找不到這個聲音，換一個試試。';
    if (kind === 429) return name + '太忙或額度用完了，等一下再試。';
    if (kind === 'empty') return '這個聲音現在唸不出來，看看「聲音服務」有沒有連上。';
    if (kind === 'network') return '連不上，檢查網路後再試。';
    return '這次沒有唸成功，再試一次。';
  }
  function playBlob(me, blob) {
    me.url = URL.createObjectURL(blob);
    me.audio = new Audio(me.url);
    me.audio.onended = me.audio.onerror = function () { if (playing === me) stopPlay(); };
    return me.audio.play().then(function () {
      if (playing !== me) return;
      me.st = 'play'; me.t0 = performance.now(); paintPlay();
    }, function () { if (playing === me) { stopPlay(); toast('瀏覽器擋住了播放，再按一次。'); } });
  }
  /** 用角色的設定唸一句。v＝要試的聲音設定（還沒存的也可以，後端會蓋在已存的上面） */
  function hear(key, c, v, text) {
    unlock();
    if (playing && playing.key === key) { stopPlay(); return; }
    stopPlay();
    v = v || voiceOf(c);
    text = String(text || '').trim() || sampleFor(v.language);
    var p = v.provider || 'browser', why = fallbackWhy(v);
    if (p === 'browser') { deviceSay(key, text, v); return; }
    if (why) { toast((why === 'gone' ? '這個聲音停用了' : why === 'nokey' ? PROV[p] + ' 還沒連接' : '還沒挑聲音') + '，先用裝置的聲音。'); deviceSay(key, text, v); return; }
    var me = playing = { key: key, st: 'load', dur: Math.max(1.5, Array.from(text).length * .2) };
    paintPlay();
    me.controller = new AbortController();
    me.timeout = setTimeout(function () {
      if (playing!==me) return;
      stopPlay(); toast('試聽等太久了，請再試一次。');
    },30000);
    const stream=window.YWVoiceStream;
    const body={text,characterId:c.id,voice:v};
    if (stream?.preview && stream.supported()) body.stream=true;
    function playFile(blob) {
      if (!blob || playing!==me) return;
      clearTimeout(me.timeout);
      return playBlob(me,blob);
    }
    TOP.fetch('/api/tts', { method: 'POST', signal: me.controller.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
      if (playing !== me) {
        res?.body?.cancel?.().catch(() => {});
        return null;
      }
      if (res.status === 200) {
        if (!body.stream) return stream?.readClip ? stream.readClip(res,me.controller.signal) : res.blob();
        return stream.preview(me,res,{
          current:()=>playing===me, started:paintPlay, fallback:playFile, stop:stopPlay, error:toast
        });
      }
      if (res.status === 204) throw { kind: 'empty' };
      // 只取狀態碼換成人話；供應商連不上時後端回的是瀏覽器的「Failed to fetch」之類，沒有狀態碼
      return res.json().then(function (j) { var er = String(j && j.error || ''), m = /語音服務錯誤\s*(\d+)/.exec(er); throw { kind: m ? Number(m[1]) : /Failed to fetch|NetworkError|Load failed|aborted|timed? ?out/i.test(er) ? 'network' : 'fail' }; }, function () { throw { kind: 'fail' }; });
    }, function () { throw { kind: 'network' }; }).then(playFile).catch(function (e) {
      if (playing !== me) return;
      stopPlay();
      var k = e && e.kind, gone = p !== 'siliconflow' && (k === 404 || k === 400 || k === 422), mineSaved = key.slice(0, 5) !== 'pick:' && sameSaved(c, v);
      // 存好的聲音找不到了：那一列留著標記，直到換掉為止（吐司幾秒就不見了）
      if (gone && mineSaved) { state.bad[c.id] = 1; if (!stack.length) renderHub(); }
      toast(ttsMessage(k, p, mineSaved ? c.name : ''));
    });
  }
  /** 直接播供應商給的試聽檔（要在點下去的當下呼叫 play，iPhone／iPad 才出得了聲） */
  function hearUrl(key, url) {
    unlock();
    if (playing && playing.key === key) { stopPlay(); return; }
    stopPlay();
    var me = playing = { key: key, st: 'load', dur: 6 };
    me.audio = new Audio(url);
    me.audio.onended = function () { if (playing === me) stopPlay(); };
    me.audio.onerror = function () { if (playing === me) { stopPlay(); toast('這個聲音的試聽檔放不出來。'); } };
    me.audio.onplaying = function () { if (playing === me && me.st !== 'play') { me.st = 'play'; me.t0 = performance.now(); paintPlay(); } };
    paintPlay();
    var pr = me.audio.play();
    if (pr && pr.catch) pr.catch(function () { if (playing === me) { stopPlay(); toast('瀏覽器擋住了播放，再按一次。'); } });
  }
  function lineOf(c) {
    var v = voiceOf(c), s = c.data && Array.isArray(c.data.voiceSamples) ? c.data.voiceSamples.filter(function (x) { return typeof x === 'string' && x.trim(); }) : [];
    return String(v.previewText || '').trim() || s[0] || sampleFor(v.language);
  }

  // ============================================================
  // 鈴聲（外殼的 yw-ring.js：top.YWRing）——功能照舊，只是搬成自己一個畫面
  // ============================================================
  var RG = function () { try { return TOP.YWRing || null; } catch (e) { return null; } };
  document.addEventListener('keydown', function (e) { if (e.key === 'Tab') { var r = $('#airoot'); if (r) r.setAttribute('data-kbd', ''); } });
  document.addEventListener('pointerdown', function () { var r = $('#airoot'); if (r) r.removeAttribute('data-kbd'); });
  var ring = { target: 'in', custom: [], pv: '' };
  // 每種系統鈴聲的聲紋（手繪的節奏輪廓：28 格，高度 0～1），試聽時會跟著真的音量亮起
  var WAVES = {
    classic: [0,0,.7,.78,.78,.78,.78,.78,.78,.7,0,0,0,0,0,0,.7,.78,.78,.78,.78,.78,.78,.7,0,0,0,0],
    retro: [.9,.3,.9,.3,.9,.3,.9,.3,.9,.3,.9,.3,0,0,0,0,.85,.3,.85,.3,.85,.3,.85,.3,.85,.3,0,0],
    chime: [.95,.5,.3,.18,0,.7,.4,.22,0,0,.85,.5,.3,.16,0,.55,.3,.14,0,0,.8,.45,.26,.14,0,0,.4,.2],
    nocturne: [.28,.4,.52,.66,.8,.66,.52,.4,.3,.44,.58,.72,.88,.72,.58,.44,.34,.46,.6,.74,.6,.46,.34,.26,.2,.14,.1,.06],
    musicbox: [.9,.34,.62,.34,.78,.34,.5,.34,.86,.3,.56,.3,.7,.3,.44,.3,.8,.26,.5,.26,.62,.22,.4,.2,.5,.16,.3,.12],
    stardust: [1,.86,.74,.64,.55,.47,.4,.34,.29,.24,.2,.17,.5,.44,.38,.33,.28,.24,.2,.17,.14,.12,.1,.08,.06,.05,.04,.03],
    heartbeat: [0,.2,.62,.95,.5,.18,.5,.78,.4,.14,0,0,0,0,0,.2,.62,.95,.5,.18,.5,.78,.4,.14,0,0,0,0],
    marimba: [.8,.5,.3,.7,.46,.26,.76,.5,.28,.64,.42,.24,.8,.52,.3,.68,.44,.26,.74,.48,.28,.6,.4,.22,.66,.4,.22,.12],
    pulse: [.55,0,.55,0,.55,0,.55,0,.85,0,.85,0,.55,0,.55,0,.55,0,.55,0,.85,0,.85,0,.55,0,.55,0],
    harp: [.14,.2,.27,.34,.42,.5,.58,.66,.74,.82,.9,1,.86,.72,.6,.5,.42,.34,.28,.22,.17,.13,.1,.08,.06,.05,.04,.03]
  };
  function waveSVG(id, live) {
    var a = WAVES[id] || WAVES.classic, h = '<svg class="rwv" viewBox="0 0 84 28" aria-hidden="true">';
    for (var i = 0; i < a.length; i++) { var v = Math.max(.07, a[i]), ht = 3 + v * 22; h += '<rect x="' + (i * 3) + '" y="' + (14 - ht / 2).toFixed(1) + '" width="2" height="' + ht.toFixed(1) + '" rx="1" data-i="' + i + '"/>'; }
    return h + '</svg>';
  }
  function fmtSec(x) { x = Math.max(0, Math.round(x || 0)); return Math.floor(x / 60) + ':' + ('0' + (x % 60)).slice(-2); }
  function sw(name, label, sub, on) {
    return '<label class="rsw"><span><b>' + esc(label) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><input type="checkbox" class="sw" data-rsw="' + name + '"' + (on ? ' checked' : '') + '></label>';
  }
  function ringHTML() {
    var R = RG();
    var h = '';
    if (!R) return '<div class="gc vempty"><b>鈴聲要在 WARMTH OS 裡設定</b><p>從餘溫的「我的 → 通知與聲音 → 聲音與通話」進來，就能換鈴聲。</p></div>';
    var st = R.settings(), cur = ring.target === 'out' ? st.outTone : st.inTone;
    if (st.dndSilent && R.inDnd()) h += '<p class="rdnd" role="status">現在是勿擾時段，TA 打來時不會響鈴（叫你起床的電話照響）。</p>';
    h += '<div class="gc rslots" role="radiogroup" aria-label="要換哪一個鈴聲">' +
      '<button type="button" role="radio" class="rslot" data-rt="out" aria-checked="' + (ring.target === 'out') + '"><em>打給 TA 時</em><b>' + esc(R.toneName(st.outTone)) + '</b><small>回鈴音</small></button>' +
      '<button type="button" role="radio" class="rslot" data-rt="in" aria-checked="' + (ring.target === 'in') + '"><em>TA 打來時</em><b>' + esc(R.toneName(st.inTone)) + '</b><small>來電鈴聲</small></button></div>';
    h += '<div class="gc rtones" role="listbox" aria-label="' + (ring.target === 'out' ? '選回鈴音' : '選來電鈴聲') + '">' + R.tones.map(function (t) {
      var on = t.id === cur, pv = ring.pv === t.id;
      return '<div class="rtone' + (on ? ' on' : '') + (pv ? ' pv' : '') + '" role="option" aria-selected="' + on + '">' +
        '<button type="button" class="rpick" data-rpick="' + t.id + '"><span class="rwave" data-w="' + t.id + '">' + waveSVG(t.id) + '</span><span class="rt"><b>' + esc(t.name) + (on ? '<i class="rnow">使用中</i>' : '') + '</b><small>' + esc(t.desc) + '</small></span></button>' +
        '<button type="button" class="rplay" data-rpv="' + t.id + '" aria-label="' + (pv ? '停止試聽 ' : '試聽 ') + esc(t.name) + '">' + (pv ? '<svg viewBox="0 0 24 24"><path d="M7 7h10v10H7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>') + '</button></div>';
    }).join('') + '</div>';

    // 自訂鈴聲
    h += '<h4 class="rsub">自訂鈴聲</h4>';
    h += '<div class="gc rcus">' + (ring.custom.length ? ring.custom.map(function (c) {
      var on = c.id === cur, pv = ring.pv === c.id;
      return '<div class="rcu' + (on ? ' on' : '') + '"><button type="button" class="rplay' + (pv ? ' on' : '') + '" data-rpv="' + esc(c.id) + '" aria-label="' + (pv ? '停止試聽 ' : '試聽 ') + esc(c.name) + '">' + (pv ? '<svg viewBox="0 0 24 24"><path d="M7 7h10v10H7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>') + '</button>' +
        '<button type="button" class="rcu-t" data-rpick="' + esc(c.id) + '"><b>' + esc(c.name) + '</b><small>' + (c.src === 'track' ? '來自歌單，' : '') + '從 ' + fmtSec(c.start) + ' 起，循環 ' + Math.round(c.len) + ' 秒' + (on ? '，使用中' : '') + '</small></button>' +
        '<button type="button" class="rmore" data-redit="' + esc(c.id) + '" aria-label="編輯 ' + esc(c.name) + '"><svg viewBox="0 0 24 24"><path d="M4 20l4-1 10.5-10.5-3-3L5 16zM14 7l3 3"/></svg></button></div>';
    }).join('') : '<p class="rempty">還沒有自訂鈴聲。上傳一段音檔，或從「一起聽」的歌單挑一首。</p>') +
      '<div class="rrow2"><label class="btn rup"><input type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac" data-rfile hidden>上傳音檔</label><button type="button" class="btn" data-ract="tracks">從歌單挑</button></div>' +
      '<p class="note" style="margin:8px 4px 2px">10 MB 以內的 mp3、m4a、wav、ogg。存在這台裝置，不會上傳到任何地方。</p></div>';

    // 開關與音量
    h += '<h4 class="rsub">響鈴方式</h4>';
    h += '<div class="gc rset">' +
      sw('outOn', '打給 TA 時播回鈴', '接通前會響 3 到 6 秒', st.outOn) +
      sw('inOn', 'TA 打來時響鈴', '', st.inOn) +
      sw('vibrate', '來電震動', '有震動馬達的手機才會震（iPhone 的網頁不支援）', st.vibrate) +
      sw('dndSilent', '勿擾時段不響', '照「我的 › 通知與聲音 › 深夜勿擾」的時段；叫你起床的電話照響', st.dndSilent) +
      '<div class="rvol"><span>音量</span><input type="range" min="0" max="100" step="5" data-rvol value="' + Math.round(st.volume * 100) + '" aria-label="鈴聲音量"><output>' + Math.round(st.volume * 100) + '</output></div></div>';

    // 角色專屬
    h += '<h4 class="rsub">角色專屬鈴聲</h4>';
    if (!state.chars.length) h += '<div class="gc empty">還沒有角色。</div>';
    else h += '<div class="gc list">' + state.chars.map(function (c) {
      var cs = st.chars[c.id] || {};
      var t = (cs['in'] || cs.out) ? [cs['in'] ? '來電：' + R.toneName(cs['in']) : '', cs.out ? '回鈴：' + R.toneName(cs.out) : ''].filter(Boolean).join('　') : '跟著預設';
      return '<button type="button" class="rchar" data-rchar="' + esc(c.id) + '">' + avatar(c) + '<span class="t"><b>' + esc(c.name) + '</b><span>' + esc(t) + '</span></span><svg class="rchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
    }).join('') + '</div>';
    h += '<p class="note">iPhone 要先點過一次畫面才響得出來；網頁在背景時不能響鈴。之後做成 App，來電會改用系統的來電畫面。</p>';
    return h;
  }
  function renderRing() { if (!voiceActive || !sameProfile()) return; var el = $('#ringsec'); if (el) { el.innerHTML = ringHTML(); paintRanges(el); } liveWave(); }
  var liveRaf = 0;
  function liveWave() {
    cancelAnimationFrame(liveRaf);
    if (!ring.pv || !voiceActive) return;
    var R = RG(), t0 = performance.now();
    (function tick() {
      var w = document.querySelector('.rtone.pv .rwv');
      if (!w || !ring.pv || !R) return;
      var rects = w.querySelectorAll('rect'), n = rects.length, lv = R.level(), pos = ((performance.now() - t0) / 1000 / (ring.pv === 'classic' || ring.pv === 'heartbeat' || ring.pv === 'pulse' ? 6 : 3)) % 1;
      for (var i = 0; i < n; i++) { var near = Math.abs(i / n - pos); rects[i].setAttribute('class', near < .09 ? 'hi' : (i / n < pos ? 'past' : '')); }
      w.style.opacity = String(Math.min(1, .55 + lv * 14));
      liveRaf = requestAnimationFrame(tick);
    })();
  }
  function loadCustom() {
    var R=RG(); if (!R) return;
    R.custom.list().then(function(l) {
      if (!sameProfile()) return;
      ring.custom=l||[];
      renderRing();
    }).catch(()=>{ if (cur()==='ring') toast('暫時讀不到自訂鈴聲。'); });
  }
  function pickTone(id) {
    var R = RG(); if (!R) return;
    var o = {}; o[ring.target === 'out' ? 'outTone' : 'inTone'] = id;
    R.save(o);
    previewTone(id, true);
    toast((ring.target === 'out' ? '回鈴音' : '來電鈴聲') + '：' + R.toneName(id));
  }
  function previewTone(id, force) {
    var R = RG(); if (!R) return;
    try { TOP.YWAudioUnlock && TOP.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    if (force && ring.pv === id) return;
    var h = previewHandle = R.preview(id);
    ring.pv = h ? id : '';
    renderRing();
  }
  function trackSheet() {
    var A = AU();
    var list = (A && A.tracks ? A.tracks : []).filter(function (t) { return t.blob; });
    var sh = $('#sheet');
    sh.innerHTML = '<div class="card" role="document"><div class="vhead"><h3 id="vs-title">從歌單挑一首當鈴聲</h3><button type="button" class="x" data-act="rclose" aria-label="關閉">' + I.x + '</button></div><div class="vbody">' +
      (list.length ? '<div class="gc list">' + list.map(function (t) { return '<button type="button" class="prow" data-rtrack="' + esc(t.id) + '"><span class="t"><b>' + esc(t.name) + '</b><span class="s">' + esc(t.artist || '') + '</span></span></button>'; }).join('') + '</div>' :
        '<div class="gc empty">歌單裡還沒有存在裝置上的歌。可以先在「一起聽」匯入音檔，或直接上傳音檔當鈴聲。</div>') + '</div></div>';
    openSheetEl('ring');
  }
  function selPct(e) { var st = Math.min(e.start, Math.max(0, e.dur - 1)), ln = Math.min(e.len, e.dur - st); return { l: st / e.dur * 100, w: Math.max(1.5, ln / e.dur * 100) }; }
  function paintSel() {
    var e = ring.ed, el = $('.rsel'); if (!e || !el) return;
    var p = selPct(e); el.style.left = p.l.toFixed(2) + '%'; el.style.width = p.w.toFixed(2) + '%';
    var o1 = $('[data-rin="start"]'), o2 = $('[data-rin="len"]');
    if (o1) { o1.value = Math.floor(e.start); o1.parentNode.querySelector('output').textContent = fmtSec(e.start); }
    if (o2) { var mx = Math.max(2, Math.min(60, Math.floor(e.dur - e.start))); o2.max = String(mx); o2.value = Math.min(Math.round(e.len), mx); o2.parentNode.querySelector('output').textContent = Math.round(e.len) + ' 秒'; }
  }
  function drawPeaks(pk) {
    var host = $('.rwf'); if (!host || !pk) return;
    var h = '<svg viewBox="0 0 ' + (pk.length * 3) + ' 60" preserveAspectRatio="none" aria-hidden="true">';
    for (var i = 0; i < pk.length; i++) { var ht = 3 + pk[i] * 54; h += '<rect x="' + (i * 3) + '" y="' + (30 - ht / 2).toFixed(1) + '" width="2" height="' + ht.toFixed(1) + '" rx="1"/>'; }
    host.querySelector('.rpk').innerHTML = h + '</svg>';
  }
  function wireWave() {
    var host = $('.rwf'); if (!host) return;
    var drag = null;
    host.addEventListener('pointerdown', function (ev) {
      var e = ring.ed; if (!e) return;
      var r = host.getBoundingClientRect(), sc = r.width / host.offsetWidth || 1, x = (ev.clientX - r.left) / sc / host.offsetWidth * e.dur;
      var hd = ev.target.closest && ev.target.closest('[data-h]');
      var kind = hd ? hd.getAttribute('data-h') : (x > e.start && x < e.start + e.len ? 'move' : 'jump');
      if (kind === 'jump') { e.start = Math.max(0, Math.min(e.dur - 2, x - e.len / 2)); kind = 'move'; }
      drag = { kind: kind, x0: x, s0: e.start, l0: e.len };
      try { host.setPointerCapture(ev.pointerId); } catch (er) { /* 略過 */ }
      paintSel(); ev.preventDefault();
    });
    host.addEventListener('pointermove', function (ev) {
      var e = ring.ed; if (!drag || !e) return;
      var r = host.getBoundingClientRect(), sc = r.width / host.offsetWidth || 1, x = (ev.clientX - r.left) / sc / host.offsetWidth * e.dur, dx = x - drag.x0;
      if (drag.kind === 'move') e.start = Math.max(0, Math.min(e.dur - Math.min(e.len, e.dur), drag.s0 + dx));
      else if (drag.kind === 'l') { var s2 = Math.max(0, Math.min(drag.s0 + drag.l0 - 2, drag.s0 + dx)); e.len = drag.s0 + drag.l0 - s2; e.start = s2; }
      else if (drag.kind === 'r') e.len = Math.max(2, Math.min(60, e.dur - e.start, drag.l0 + dx));
      e.start = Math.round(e.start * 10) / 10; e.len = Math.round(e.len * 10) / 10;
      paintSel();
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { host.addEventListener(t, function () { drag = null; }); });
  }
  function editSheet(id) {
    var c = ring.custom.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    ring.ed = { id: id, name: c.name, start: c.start, len: c.len, dur: c.dur };
    var e = ring.ed, sh = $('#sheet'), p = selPct(e);
    sh.innerHTML = '<div class="card" role="document"><div class="vhead"><h3 id="vs-title">編輯鈴聲</h3><button type="button" class="rdel" data-act="rdel">刪除</button><button type="button" class="x" data-act="rclose" aria-label="關閉">' + I.x + '</button></div><div class="vbody">' +
      '<label class="fld"><span>名稱</span><div class="inp"><input type="text" data-rin="name" maxlength="24" value="' + esc(e.name) + '"></div></label>' +
      '<div class="fld"><span>要響哪一段<em>全長 ' + fmtSec(e.dur) + '，拖曳選取區或兩端的把手</em></span>' +
      '<div class="rwf" role="group" aria-label="鈴聲的波形，拖曳選取要循環的片段"><div class="rpk"></div><div class="rsel" style="left:' + p.l.toFixed(2) + '%;width:' + p.w.toFixed(2) + '%"><b data-h="l" class="rhl"></b><b data-h="r" class="rhr"></b></div></div></div>' +
      '<label class="fld"><span>從第幾秒開始</span><div class="vrange"><input type="range" min="0" max="' + Math.max(0, Math.floor(e.dur - 1)) + '" step="1" data-rin="start" value="' + Math.floor(e.start) + '"><output>' + fmtSec(e.start) + '</output></div></label>' +
      '<label class="fld"><span>循環長度</span><div class="vrange"><input type="range" min="2" max="' + Math.max(2, Math.min(60, Math.floor(e.dur - e.start))) + '" step="1" data-rin="len" value="' + Math.min(Math.round(e.len), Math.max(2, Math.min(60, Math.floor(e.dur - e.start)))) + '"><output>' + Math.round(e.len) + ' 秒</output></div></label>' +
      '</div><div class="vfootbar"><button type="button" class="btn" data-act="rtry">試聽</button><button type="button" class="btn p" data-act="rsave">儲存</button></div></div>';
    openSheetEl('ring');
    wireWave();
    var R = RG(); if (R && R.custom.peaks) R.custom.peaks(id, 84).then(drawPeaks).catch(function () { /* 沒有波形也能調 */ });
  }
  function saveEdit(then) {
    var R = RG(), e = ring.ed; if (!R || !e) return Promise.resolve();
    return R.custom.update(e.id, { name: e.name, start: e.start, len: e.len }).then(function (c) { ring.custom = R.custom.cached; renderRing(); if (then) then(c); }).catch(function (er) { toast(er && er.message || '沒有存成功'); });
  }
  try {
    W.listenHost('yw-ring-change', function () { var R = RG(); if (!voiceActive || !sameProfile()) return; if (R) ring.custom = R.custom.cached; var ae = document.activeElement; if (ae && ae.matches && ae.matches('[data-rvol]')) return; renderRing(); if (!stack.length) renderHub(); });
    W.bindHost(()=>RG()?.onState(function (st) { if (!sameProfile()) return; var was = ring.pv; ring.pv = st.kind === 'preview' && (st.playing || st.pending) ? st.tone : ''; if (was !== ring.pv) renderRing(); }));
  } catch (e) { /* 單獨打開時沒有外殼 */ }

  // ============================================================
  // 某位角色的聲音
  // ============================================================
  var ed = null;   // { c, orig（已存的）, v（畫面上正在改的）, lines, li, adv, saving }
  function linesFor(c, v) {
    var out = [], add = function (s) { s = String(s || '').trim(); if (s && out.indexOf(s) < 0) out.push(s); };
    add(v.previewText);
    (c.data && Array.isArray(c.data.voiceSamples) ? c.data.voiceSamples : []).forEach(function (s) { if (typeof s === 'string') add(s); });
    if (!out.length) add(sampleFor(v.language));
    return out.slice(0, 8);
  }
  function updateSummary(me,detail) {
    const saved=detail.data.voice;
    const row=charOf(detail.id);
    if(row && row.createdAt===detail.createdAt) {
      row.data={voice:clone(saved),voiceSamples:detail.data.voiceSamples,nativeLang:detail.data.nativeLang};
      row.name=detail.name;
      row.avatar=detail.avatar;
    }
    if (detail.builtin && state.builtin) state.builtin[detail.id]=detail.builtin;
    me.c=detail;
    me.orig=clone(saved);
    me.v=clone(saved);
    me.lines=linesFor(detail,me.v);
    me.li=Math.min(me.li,me.lines.length-1);
  }
  function startEdit(id) {
    var c = charOf(id);
    if (!c || !sameProfile()) return false;
    ed?.read?.abort();
    const orig = clone(Object.assign({provider:'browser',rate:1,pitch:1},voiceOf(c)));
    const me = ed = {c,orig,v:clone(orig),li:0,lines:[],adv:false,saving:false};
    me.lines = linesFor(c,me.v);
    if (state.compact) {
      // Only the selected role needs persona-based recommendations. A late
      // answer cannot fill the next editor, even after A → B → A.
      me.read=new AbortController();
      me.loading=true;
      W.api('/api/characters/'+encodeURIComponent(id)+'?view=voice',{signal:me.read.signal})
        .then(detail=>{
          if (ed!==me || !sameProfile()) return;
          if (detail?.id!==id || detail.createdAt!==c.createdAt || !detail.data?.voice) throw Error('stale role');
          updateSummary(me,detail);
        }).catch(()=>{
          if (ed===me && sameProfile()) me.loadFailed=true;
        }).finally(()=>{
          me.loading=false;
          me.read=null;
          if (ed===me && sameProfile() && cur()==='c:'+id) renderSub(false);
        });
    }
    // OpenAI 的語音模型會不會照指示演（換成 tts-1 就不會）：問一次後端，情緒那一段才寫得準
    if (state.oaIns == null) { state.oaIns = true; W.api('/api/voices/caps').then(function (r) { if (r && r.ok && r.openaiInstruct === false) { state.oaIns = false; if (ed && ed.v.provider === 'openai' && cur() === 'c:' + ed.c.id) renderSub(false); } }, function () { /* 問不到就照預設 */ }); }
    return true;
  }
  function tidy(v) { var o = {}; Object.keys(v).sort().forEach(function (k) { if (v[k] !== '' && v[k] != null) o[k] = v[k]; }); return o; }
  function isDirty() { return !!ed && JSON.stringify(tidy(ed.v)) !== JSON.stringify(tidy(ed.orig)); }
  function voiceChanged() { return !!ed && ((ed.v.provider || 'browser') !== (ed.orig.provider || 'browser') || String(ed.v.voiceId || '') !== String(ed.orig.voiceId || '') || String(ed.v.browserVoice || '') !== String(ed.orig.browserVoice || '')); }
  function syncDirty() {
    var b = $('#subFoot [data-act="save"]');
    if (b && ed) { b.disabled = ed.saving || !isDirty(); b.textContent = ed.saving ? '儲存中…' : '儲存'; }
  }
  function printSeed(c, v) { return (v.provider || 'browser') + '|' + (v.voiceId || '') + '|' + (v.browserVoice || '') + '|' + c.id; }
  function quoteHTML() {
    var many = ed.lines.length > 1, line = ed.lines[ed.li] || ed.lines[0] || '';
    return '<div class="vquote"><button type="button" class="arr" data-act="line-prev" aria-label="上一句"' + (many ? '' : ' hidden') + '>' + I.left + '</button>' +
      '<p class="vline" id="line" aria-live="polite"><span>' + esc(line) + '</span></p>' +
      '<button type="button" class="arr" data-act="line-next" aria-label="下一句"' + (many ? '' : ' hidden') + '>' + I.right + '</button></div>' +
      (many ? '<div class="vpips" id="pips" aria-hidden="true">' + ed.lines.map(function (x, i) { return '<i' + (i === ed.li ? ' class="on"' : '') + '></i>'; }).join('') + '</div>' : '');
  }
  function detailHTML() {
    if (ed.loading) return '<p class="vempty" role="status">正在讀取聲音設定…</p>';
    if (ed.loadFailed) return '<div class="gc vempty" role="alert">暫時讀不到角色的聲音。<button type="button" class="btn" data-act="retry-role">重新讀取</button></div>';
    var c = ed.c, v = ed.v, p = v.provider || 'browser', why = fallbackWhy(v), h = '';
    h += '<section class="vhero">' + avatar(c, 'lg', 'detail') +
      '<div class="vprint" id="print" aria-hidden="true">' + printHTML(printSeed(c, v)) + '</div>' + quoteHTML() +
      '<button type="button" class="btn p vlisten" data-play="detail" data-face="idle" data-act="listen">' + I.play + '聽聽看</button>' +
      '<button type="button" class="vtext" data-act="write">' + (String(v.previewText || '').trim() ? '改這一句' : '自己寫一句') + '</button></section>';

    h += sec('聲音');
    h += '<div class="gc"><button type="button" class="vrow" data-act="pick"><span class="vtile">' + I.wave + '</span><span class="t"><b>' + esc(voiceLabel(c, v)) + '</b><small>' +
      (voiceChanged() ? '<span class="vunsaved">換過了，還沒儲存</span>' : esc(sourceLabel(c, v))) + '</small></span><span class="val act">換一個</span>' + I.chev + '</button>';
    if ((p === 'elevenlabs' || p === 'fish') && v.voiceId) h += valRow('rename', '聲音的名字', v.voiceName ? String(v.voiceName) : '取一個');
    if (why) h += '<div class="vwarn">' + I.alert + '<span>' + (why === 'gone' ? '這個聲音停用了，先用裝置的聲音。按上面「換一個」。' : why === 'nokey' ? esc(nm(p, true)) + '還沒連接，先用裝置的聲音。' + connectBtn([p], 'vtext') : '還沒挑聲音，先用裝置的聲音。') + '</span></div>';
    else if (state.bad[c.id] && sameSaved(c, v)) h += '<div class="vwarn">' + I.alert + '<span>找不到這個聲音了，按上面「換一個」。</span></div>';
    h += '</div>';

    h += sec('說話的樣子');
    h += '<div class="gc">' + valRow('lang', '語言', langName(v.language)) + (VPK() ? '<div id="vtune" class="vtune"></div>' : slider('rate', '語速', v.rate || 1, 0.7, 1.3, 0.05, '慢', '快', fx)) + '</div>';

    if (p === 'elevenlabs') {
      h += '<div class="gc" style="margin-top:12px">' +
        (v.voiceIdJa
          ? '<div class="vrow plain"><span class="t"><b>說日文時換一個聲音</b><small>已設定</small></span><button type="button" class="vtext" data-act="ja-pick">更換</button><button type="button" class="vtext bad" data-act="ja-clear">移除</button></div>'
          : '<button type="button" class="vrow plain" data-act="ja-pick"><span class="t"><b>說日文時換一個聲音</b><small class="wrap">句子裡有假名時，改用另一個聲音唸</small></span><span class="val act">加入</span>' + I.chev + '</button>') +
        '</div>';
    }
    h += moodGroup();
    h += singGroup();
    var b = state.builtin && state.builtin[c.id];
    if (c.kind === 'official' && b && !b.same) h += '<div class="vcenter"><button type="button" class="vtext" data-act="reset">恢復內建聲音</button></div>';
    return { html: h, foot: '<button type="button" class="btn p" data-act="save" disabled>儲存</button>' };
  }

  // ---------- 情緒語氣（外殼 yw-vfx.js 的 18 種）：這個聲音聽得懂哪些、哪些只能用接近的，照實寫；點一個就用那種情緒唸 ----------
  function VF() { try { return TOP.YWVfx && TOP.YWVfx.moodNote ? TOP.YWVfx : null; } catch (e) { return null; } }
  /** 現在這份設定實際會用的標籤：中文沒選模型時後端走 eleven_v3 */
  function moodStyle(v) {
    var T0 = null; try { T0 = TOP.YWTurn; } catch (e) { T0 = null; }
    if (!T0 || !T0.tagStyle) return '';
    return T0.tagStyle(v.provider === 'elevenlabs' && (!v.model || /^(zh-HK|yue)/i.test(v.language || '')) && !/^(ja|ko|en)/i.test(v.language || '') ? Object.assign({}, v, { model: 'eleven_v3' }) : v);
  }
  function moodGroup() {
    var F = VF(), v = ed.v; if (!F) return '';
    var real = fallbackWhy(v) ? { provider: 'browser' } : v, n = F.moodNote(real, moodStyle(real), state.oaIns === false ? 'tts-1' : undefined), near = {};
    n.near.forEach(function (x) { near[x[0]] = 1; });
    return sec('情緒語氣') + '<div class="gc"><div class="vblock"><p class="hint" style="margin:0 0 10px">' + esc(n.text) + '點一個試聽' + (real.provider === 'browser' || !real.provider ? '。' : '，會用一點額度。') + '</p>' +
      '<div class="vchips vmoods">' + F.MOODS.map(function (m) { return '<button type="button" class="vchip' + (near[m[0]] ? ' near' : '') + '" data-mood="' + esc(m[0]) + '" data-play="mood:' + esc(m[0]) + '" data-act="mood" aria-label="用「' + esc(m[0]) + '」唸這一句' + (near[m[0]] ? '（這個聲音只能用接近的）' : '') + '" title="' + esc(m[1]) + '">' + esc(m[0]) + '</button>'; }).join('') + '</div>' +
      (n.near.length && n.full.length ? '<p class="hint" style="margin:10px 0 0">虛線框＝用接近的代替</p>' : '') + '</div></div>';
  }
  function moodHear(name) {
    var F = VF(); if (!F || !ed) return;
    var line = ed.lines[ed.li] || sampleFor(ed.v.language), v = ed.v;
    if ((v.provider || 'browser') === 'browser' || fallbackWhy(v)) { hear('mood:' + name, ed.c, F.moodVoice(name, Object.assign({}, v, { provider: 'browser' }), 'shape').voice, line); return; }
    hear('mood:' + name, ed.c, v, '〔' + name + '〕' + line);
  }

  // ---------- 角色的唱歌（外殼 yw-sing.js 的 YWSing.settings／saveSettings；存在這台裝置，改了就生效） ----------
  function YS() { try { return TOP.YWSing && TOP.YWSing.settings ? TOP.YWSing : null; } catch (e) { return null; } }
  /** TA 的聲音能不能清唱：要是 ElevenLabs 的聲音（看畫面上正在改的這一份） */
  function canSingOwn(v) { return (v.provider || 'browser') === 'elevenlabs' && !!v.voiceId; }
  function singModeHint(vm, cv) {
    return vm ? 'Eleven Music 生成原創人聲，再用 Voice Changer v2 換成角色音色。僅限已獲得歌唱授權的音色。'
      : 'TA 寫詞，ElevenLabs Music 作曲、由 AI 歌手演唱，不是 TA 本人的聲音。' + (cv ? '' : '想聽 TA 用自己的聲音清唱，TA 的聲音要選 ElevenLabs 的。');
  }
  function singCredit(vm) { return vm ? '清唱會使用作曲與歌唱換聲兩項額度，錄好的存在這台裝置，重聽不另計費。' : '作曲要 ElevenLabs 付費方案，每唱一首都會用掉額度；做好的歌存在這台裝置，重聽不用再花。'; }
  function singGroup() {
    var Ys = YS(); if (!Ys || !ed) return '';
    var cfg = Ys.settings(ed.c), cv = canSingOwn(ed.v), vm = cfg.mode === 'voice' && cv, sex = cfg.sex || cfg.sexAuto;
    var secs = function (list) { return list.map(function (x) { return [String(x), x + ' 秒']; }); };
    var h = '<h3 class="sec">唱歌<span class="vok" id="singOk" aria-live="polite"></span><b></b></h3><div class="gc">';
    h += '<div class="vblock"><div class="lab"><span>唱法</span></div>' + seg('singmode', [['song', '完整歌曲'], ['voice', 'TA 的聲音清唱', !cv]], vm ? 'voice' : 'song') + '<p class="hint" id="singHint">' + esc(singModeHint(vm, cv)) + '</p></div>';
    // 歌手與歌長只有「完整歌曲」用得到：清唱時收起來（不是擺著一排停用的控制項）
    h += '<div class="vfold' + (vm ? '' : ' open') + '" id="singMore"><div>' +
      '<div class="vblock"><div class="lab"><span>歌手</span><em>' + (cfg.sex ? '你選的' : cfg.sexKnown ? '照角色的性別' : '角色沒寫性別，先用女聲') + '</em></div>' + seg('singsex', [['male', '男聲'], ['female', '女聲']], sex) + '</div>' +
      '<div class="vblock"><div class="lab"><span>聊天裡的歌長</span></div>' + seg('singchat', secs(Ys.CHAT_SECS), String(cfg.chatSec)) + '</div>' +
      '<div class="vblock"><div class="lab"><span>通話中的歌長</span></div>' + seg('singcall', secs(Ys.CALL_SECS), String(cfg.callSec)) + '</div>' +
      valRow('singer', '歌手描述', cfg.singer ? '自己寫的' : '自動') +
      '</div></div>';
    h += '<div class="vblock vsingact"><button type="button" class="btn" data-act="sing">' + I.note + '請 TA 唱一首</button><p class="hint" id="singCredit">' + esc(singCredit(vm)) + '</p></div>';
    return h + '</div>';
  }
  /** 唱歌設定改了：標題旁輕輕顯示「已套用」（不用按儲存） */
  function singApplied() {
    var n = $('#singOk'); if (!n) return;
    n.textContent = '已套用'; n.classList.add('on');
    clearTimeout(singApplied.t); singApplied.t = setTimeout(function () { var m = $('#singOk'); if (m) m.classList.remove('on'); }, 1600);
  }
  function singerSheet() {
    var Ys = YS(); if (!Ys || !ed) return;
    var cfg = Ys.settings(ed.c);
    sheet('singer', '歌手描述', '<p>完整歌曲由 AI 歌手演唱，這一句決定歌手聽起來的樣子。留空就照角色的設定自動寫。不要寫真實歌手的名字（會被拒絕）。</p>' +
      '<textarea class="vta" id="singerIn" maxlength="80" aria-label="歌手描述" placeholder="' + esc(cfg.singerAuto) + '">' + esc(cfg.singer) + '</textarea>',
      '<div class="vfootbar">' + (cfg.singer ? '<button type="button" class="btn" data-act="singer-clear">改回自動</button>' : '') + '<button type="button" class="btn p" data-act="singer-ok">好了</button></div>');
  }
  function flipLine(d) {
    if (!ed || ed.lines.length < 2) return;
    stopPlay();
    ed.li = (ed.li + d + ed.lines.length) % ed.lines.length;
    var l = $('#line');
    if (l) { l.querySelector('span').textContent = ed.lines[ed.li]; l.classList.remove('flip'); void l.offsetWidth; l.classList.add('flip'); }
    $$('#pips i').forEach(function (x, i) { x.classList.toggle('on', i === ed.li); });
  }
  // Only the snapshot that was actually sent is acknowledged. If a slider,
  // preview text or picker changes before the response, retain that edit.
  async function commitVoice(restore,then) {
    const me=ed;
    if (!me || me.saving || me.loading || me.loadFailed || !sameProfile()) return;
    const c=me.c, sent=clone(me.v), voice=tidy(sent);
    const path='/api/characters/'+encodeURIComponent(c.id);
    const modern=state.compact;
    me.saving=true; syncDirty();
    try {
      const request=modern
        ? W.api(path+'?view=voice',{method:'PUT',signal:voiceLife.signal,
            body:{createdAt:c.createdAt,previousVoice:voiceOf(c),restoreVoice:restore,data:{voice}}})
        : restore
          ? W.api(path+'/voice-reset',{method:'POST',body:{},signal:voiceLife.signal})
          : W.api(path,{method:'PUT',body:{data:{voice}},signal:voiceLife.signal});
      const result=await request;
      if (!sameProfile()) return;
      if (result?.id!==c.id || result.createdAt!==c.createdAt || !result.data?.voice)
        throw Error('unconfirmed edit');
      ++voiceChange;
      state.revision=null;
      // A leave, a switched window or a new editor can finish first.
      // Keep the listing current without closing the next role's sheet.
      if (ed!==me) {
        if (!ed && !cur()) refresh();
        return;
      }
      const pending=me.v;
      updateSummary(me,result);
      for (const key of new Set([...Object.keys(sent),...Object.keys(pending)])) {
        if (JSON.stringify(sent[key])===JSON.stringify(pending[key])) continue;
        if (Object.hasOwn(pending,key)) me.v[key]=pending[key];
        else delete me.v[key];
      }
      if (!modern) {
        const flags=await W.api('/api/voices/builtin',{signal:voiceLife.signal}).catch(()=>null);
        if (ed!==me || !sameProfile()) return;
        if (flags?.ok) state.builtin=flags.chars;
      }
      delete state.bad[c.id];
      me.saving=false;
      me.lines=linesFor(me.c,me.v);
      me.li=Math.min(me.li,me.lines.length-1);
      if (restore) stopPlay();
      if (cur()==='c:'+c.id) renderSub(false);
      if (isDirty()) {
        toast('已儲存上一版，新的修改還沒儲存。');
        return;
      }
      toast(restore?c.name+'換回內建的聲音了':'已儲存'+c.name+'的聲音');
    } catch (err) {
      if (ed!==me || !sameProfile()) return;
      me.saving=false;
      syncDirty();
      toast(err?.status===409?'聲音已在其他地方修改，請重新開啟核對。':'沒有存成功，再試一次。');
      return;
    }
    if (then && ed===me && cur()==='c:'+c.id) then();
  }
  function saveVoice(then) { return commitVoice(false,then); }
  function askLeave() {
    sheet('leave', '還沒儲存', '<p>' + esc(ed.c.name) + '的聲音改過了，還沒儲存。</p>', '<div class="vstack"><button type="button" class="btn p" data-act="leave-save">儲存</button><button type="button" class="btn" data-act="leave-drop">不儲存</button><button type="button" class="btn" data-act="sheet-close">繼續調整</button></div>');
  }
  function writeSheet() {
    var cur0 = String(ed.v.previewText || '').trim();
    sheet('write', '寫一句讓 TA 唸', '<textarea class="vta" id="writeIn" maxlength="120" aria-label="試聽的句子" placeholder="' + esc(sampleFor(ed.v.language)) + '">' + esc(cur0) + '</textarea><p class="vnote">儲存之後，試聽都會先唸這一句。</p>',
      '<div class="vfootbar">' + (cur0 ? '<button type="button" class="btn" data-act="write-clear">不用這一句</button>' : '') + '<button type="button" class="btn p" data-act="write-ok">用這一句</button></div>');
    setTimeout(function () { var t = $('#writeIn'); if (t) try { t.focus(); } catch (e) { /* 略過 */ } }, 320);
  }
  function renameSheet() {
    var nm = String(ed.v.voiceName || '');
    sheet('rename', '聲音的名字', '<p>取一個自己記得住的名字，清單和這一頁都會用它。</p><div class="inp"><input type="text" id="nameIn" maxlength="24" value="' + esc(nm) + '" placeholder="' + esc(voiceLabel(ed.c, Object.assign({}, ed.v, { voiceName: '' }))) + '" aria-label="聲音的名字" autocomplete="off"></div>' +
      '<div class="vchips" data-wk-capsule="videa">' + NAME_IDEAS.map(function (n) { return '<button type="button" class="vchip" data-idea="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>',
      '<div class="vfootbar"><button type="button" class="btn p" data-act="rename-ok">好了</button></div>');
  }
  function resetSheet() {
    sheet('reset', '恢復內建聲音？', '<p>' + esc(ed.c.name) + '會換回原本替 TA 準備的聲音，語速這些設定也會一起回到原本的樣子。</p>', '<div class="vstack"><button type="button" class="btn p" data-act="reset-ok">恢復內建聲音</button><button type="button" class="btn" data-act="sheet-close">先不要</button></div>');
  }
  function doReset() {
    if (!ed || ed.saving) return;
    closeSheetEl();
    commitVoice(true);
  }

  // ============================================================
  // 挑聲音、調聲：共用元件 os/voice-pick.js（建立角色也用同一個）
  // ============================================================
  function VPK() { return window.YWVoicePick || null; }
  function personaFor(c, v) { var P = VPK(), p = P ? P.personaOf(c) : {}; p.lang = langNorm(v && v.language); return p; }
  function openPicker(mode) {
    if (!ed) return;
    var P = VPK();
    if (!P) { toast('挑聲音的元件沒有載入，關掉這一頁再打開一次。'); return; }
    stopPlay();
    var me = ed;
    P.open({
      api: W.api, voice: ed.v, persona: personaFor(ed.c, ed.v), name: ed.c.name, characterId: ed.c.id, mode: mode === 'ja' ? 'ja' : 'main',
      sample: mode === 'ja' ? SAMPLE.ja : (ed.lines[ed.li] || sampleFor(ed.v.language)), toast: toast, root: $('#airoot'), keys: state.keys,
      onPick: function (v) {
        if (ed !== me) return;
        // 換了聲音：整包換成新的（「換過了，還沒儲存」＋亮起來的「儲存」就夠了，不再跳吐司）
        if (mode === 'ja') me.v.voiceIdJa = v.voiceIdJa; else me.v = v;
        delete state.bad[me.c.id];
        if (cur() === 'c:' + me.c.id) renderSub(false);
      },
      onServices: function () { if (cur() !== 'services') push('services'); }
    });
  }
  /** 「說話的樣子」裡的調聲面板（語速、音高、ElevenLabs 的說話方式與三個滑桿、OpenAI 的說話的樣子、Fish 的音量）：直接改 ed.v */
  var tuner = null;
  function mountTune() {
    var el = $('#vtune'), P = VPK();
    if (!el || !P || !ed) return;
    var o = { api: W.api, voice: ed.v, name: ed.c.name, characterId: ed.c.id, sample: ed.lines[ed.li] || sampleFor(ed.v.language), toast: toast, keys: state.keys, who: ed.c, keyNote: false,   // 「還沒連上」在上面的聲音卡已經說了
      onChange: function () { if (playing && playing.key === 'detail') stopPlay(); syncDirty(); },
      onServices: function () { if (cur() !== 'services') push('services'); } };
    if (tuner) { tuner.o = Object.assign(tuner.o, o); tuner.keys = Object.assign({}, tuner.keys, state.keys); tuner.attach(el, ed.v); }
    else tuner = P.tune(el, o);
  }

  // ============================================================
  // 通話
  // ============================================================
  function byeVal() { var v = lsGet('yw_call_bye'); return v === 'off' || v === '7' || v === '15' || v === '30' ? v : ''; }
  function callMemory(want) {
    try {
      if (sameProfile()) {
        var status=TOP.WarmthCallContext?.memoryPreference?.(want);
        if (status) return status;
      }
    } catch {}
    return {on:false,saved:false};
  }
  function memoryStatus(status) {
    if (status.saved) return '';
    if (status.temporary) return valRow('mem-retry','此分頁已暫停自動記憶','重試關閉','關閉設定尚未儲存，請在離開前重試。');
    return '<div class="vblock"><p class="hint">無法確認設定，目前暫停自動記憶。請檢查此分頁的儲存權限後重試。</p></div>';
  }
  function syncCallMemory(want) {
    var input=$('#subMain [data-sw=mem]'), warning=$('#callMemWarning');
    if (!input || !warning || cur()!=='call') return;
    var status=callMemory(want);
    input.checked=status.on;
    var hint=memoryStatus(status);
    if (hint!==warning.innerHTML) warning.innerHTML=hint;
    if (want===false && !status.temporary && status.saved && document.activeElement===document.body) input.focus({preventScroll:true});
  }
  // Surface role defaults in the language picker link. The live caption
  // and translation choices still belong to the shared call panel.
  function roleSubtitles() {
    var who=[];
    try {
      for (var c of state.chars) {
        if (TOP.ywNL?.of(c)?.subs) who.push(c.name);
        if (who.length===4) break;
      }
    } catch {}
    return who.length ? '外語角色的字幕設定用在'+who.slice(0,3).join('、')+(who.length>3?'等角色':'')+'，通話時可另選顯示方式。' : '';
  }
  function callHTML() {
    var memory=callMemory();
    var idle = lsGet('yw_call_idle') === 'on';
    var prefs=window.WarmthVoiceSense.settings(),rhythm=window.WarmthRhythm;
    var names=rhythm.engines;
    return sec('智慧通話') + '<div class="gc">' +
      valRow('wcp-call','語音引擎',names[rhythm.engine()],rhythm.modes[rhythm.mode()].name+'模式')+
      valRow('wcp-sense','智慧聆聽',({fast:"快速",natural:"自然",patient:"耐心"})[prefs.sensitivity],'語意斷句、停頓與防搶話')+
      valRow('wcp-language','語言與字幕',window.WarmthPolyglot.modes[prefs.mode][0],roleSubtitles())+
      valRow('wcp-voice','角色聲音','Voice DNA')+
      valRow('wcp-music','原創演唱','Singing Voice DNA')+
      valRow('wcp-preview','聆聽預覽','文字測試')+'</div>' +
      mossHTML() + sec('通話中') + '<div class="gc">' +
      swRow('hum', '回答慢時先應一聲', '想比較久時先輕輕嗯一聲；雲端聲音的角色才有', lsGet('yw_call_hum') === 'on') +
      swRow('l2d', '會動的形象', '有會動形象的角色（像大肥魚），通話時換成她的半身：說話時嘴巴跟著動、表情跟著話、摸得到', lsGet('yw_call_l2d') !== 'off') +
      '</div>' + sec('視訊的時候') + '<div class="gc">' +
      swRow('see', '讓 TA 看見我', '鏡頭開著時，每次輪到 TA 說話會看一格你的畫面。關掉就不會傳任何畫面出去；通話畫面上也能隨時切換', lsGet('yw_call_see') !== 'off') +
      swRow('snap', '允許 TA 抓拍', 'TA 覺得這一刻值得留下時會自己拍一張，一通最多三張。照片在通話記錄和相簿，隨時能刪', lsGet('yw_call_snap') === 'on') +
      swRow('danmu', '說的話往上飄', '視訊時，TA 說的話像彈幕一樣一句一句往上飄。關掉就固定在下面', lsGet('yw_call_danmu') !== 'off') +
      '</div>' + sec('安靜的時候') + '<div class="gc">' +
      swRow('idle', 'TA 會自己找話說', '偶爾說一兩句，夜裡更少；會用到一點 AI 額度。你說「等一下」TA 就安靜等', idle) +
      '<div class="vblock' + (idle ? '' : ' off') + '" id="paceBlock"><div class="lab"><span>找話說的頻率</span></div>' + seg('pace', [['', '少一點'], ['more', '多一點']], lsGet('yw_call_idle_pace') === 'more' ? 'more' : '') + '</div>' +
      valRow('bye', '安靜多久後道別', nameIn(BYES, byeVal(), '10 分鐘'), 'TA 說完再見的 3 秒內，出聲或點一下就不會掛') +
      '</div>' + sec('掛斷之後') + '<div class="gc">' +
      swRow('mem', '記住你說過的話', '允許通話內容加入角色記憶。只看不記與完全隔離仍然有效。', memory.on) +
      '<div id="callMemWarning" role="status">'+memoryStatus(memory)+'</div>' +
      '</div>';
  }

  function ML() { return window.YWMossLive || null; }
  function mossHTML() {
    var M = ML(); if (!M || !M.enabled()) return '';
    var on=true;
    return sec(M.t('moss.engine')) + '<div class="gc"><div class="vblock">' +
      '<div id="mossMore"' + (on ? '' : ' hidden') + '>' +
        '<p id="mossSt" class="vnote" style="margin:8px 2px 0;font-size:12px;line-height:1.5">' + esc(M.t('moss.st.checking')) + '</p>' +
        '<label style="display:block;margin-top:14px"><b style="font-size:14px">' + esc(M.t('moss.voice')) + '</b>' +
          '<select data-moss-voice style="width:100%;margin-top:6px;padding:9px 10px;border-radius:12px;background:transparent;color:inherit;border:1px solid currentColor;border-color:color-mix(in srgb,currentColor 22%,transparent);font:inherit"><option value="">' + esc(M.t('moss.voice.default')) + '</option></select>' +
          '<small style="display:block;margin-top:6px;opacity:.7;font-size:12px">' + esc(M.t('moss.voice.sub')) + '</small></label>' +
        '<p class="vnote" style="margin:10px 2px 0;font-size:12px;opacity:.7;line-height:1.5">' + esc(M.t('moss.price')) + '</p>' +
      '</div></div></div>';
  }
  function mossRefresh() {
    var M = ML(), st = $('#mossSt'), sel = $('[data-moss-voice]');
    if (!M || !st || !M.enabled()) return;
    st.textContent = M.t('moss.st.checking');
    M.probe(true).then(function (p) {
      st.textContent = M.t(p.configured ? 'moss.st.ready' : p.deployed ? 'moss.st.nokey' : 'moss.st.down');
      if (!p.configured || !sel) return;
      M.voices().then(function (list) {
        var cur = lsGet('warmth.local.call.mossVoice') || lsGet('yw_moss_voice');
        sel.innerHTML = '<option value="">' + esc(M.t('moss.voice.default')) + '</option>' + list.map(function (v) { return '<option value="' + esc(v.id) + '"' + (v.id === cur ? ' selected' : '') + '>' + esc(v.name || v.id) + '</option>'; }).join('');
      });
    });
  }

  // ============================================================
  // 麥克風與聽寫
  // ============================================================
  function permState() {
    if (!window.isSecureContext) return { label: '這個網址不能用麥克風', bad: true };
    return { granted: { label: '麥克風已允許' }, denied: { label: '麥克風被擋住了', bad: true } }[state.perm] || { label: '麥克風用的時候會問' };
  }
  function cloudStt() { return !!(state.stt && (state.stt.elevenlabs || state.stt.openai)); }
  function sttRoute() {
    var y = Y(), mode = (y && y.mode) || 'auto';
    if (y && y.use && y.use()) return { label: '雲端聽寫' };
    if (mode === 'cloud') return { label: '雲端聽寫還沒連上', bad: true };
    if (SR) return { label: '瀏覽器聽寫' };
    return { label: '這個瀏覽器不能聽寫', bad: true };
  }
  function modeHint(mode) {
    if (mode === 'browser') return 'Chrome 會把聲音送到 Google 辨識，Safari 用 Siri 聽寫；不用金鑰。';
    if (mode === 'cloud') return cloudStt() ? '用你連上的聲音服務辨識，比較準，會算在你的額度裡。' : '還沒連接 ElevenLabs，選雲端會沒辦法聽寫。';
    return 'iPhone、iPad，或瀏覽器沒有內建聽寫時，連了聲音服務就用雲端；其他時候用瀏覽器內建的。';
  }
  function micHTML() {
    var y = Y(), mode = (y && y.mode) || 'auto', route = sttRoute(), perm = permState(), cloudOk = cloudStt();
    var title = perm.bad ? perm.label : route.bad ? '聽寫還沒準備好' : '聽得到你';
    var body = state.perm === 'denied' && window.isSecureContext ? hint('not-allowed').body : !window.isSecureContext ? hint('insecure').body
      : route.bad ? (mode === 'cloud' ? '選了雲端聽寫，可是還沒連上聲音服務。' : '這個瀏覽器沒有內建聽寫。連上聲音服務，就能用說的。') : '聊天的「按住說話」和通話，都靠這裡把你說的話變成字。';
    var h = '<div class="vstatus"><span class="vtile">' + I.mic + '</span><span class="t"><b>' + esc(title) + '</b><p>' + esc(body) + '</p></span></div>';
    h += '<div class="gc vtest"><div class="vmeter" id="meter" aria-hidden="true">' + new Array(33).join('<i></i>') + '</div>' +
      '<div class="vheard" id="heard" aria-live="polite">' + (state.heard || '<span class="ph">按下面的按鈕，說一句話。</span>') + '</div>' +
      '<button type="button" class="btn p" data-act="test" id="testBtn">測試麥克風</button></div>';
    h += sec('聽寫方式') + '<div class="gc">' +
      '<div class="vblock"><div class="lab"><span>用哪一種</span></div>' + seg('mode', [['auto', '自動'], ['browser', '瀏覽器', !SR], ['cloud', '雲端']], mode) + '<p class="hint" id="modeHint">' + esc(modeHint(mode)) + '</p></div>' +
      (state.stt && state.stt.elevenlabs && state.stt.openai ? '<div class="vblock"><div class="lab"><span>雲端用哪一家</span></div>' + seg('prov', [['', '自動'], ['el', 'ElevenLabs'], ['oa', 'AI 服務']], { elevenlabs: 'el', openai: 'oa' }[lsGet('yw_asr_provider')] || '') + '</div>' : '') +
      valRow('asrlang', '我說的語言', nameIn(LANGS, lsGet('yw_asr_lang') || 'zh-TW', '中文（台灣）')) +
      (state.stt && state.stt.elevenlabs ? swRow('kt', '聽寫時帶上名字', '角色的名字和你的暱稱比較不會聽錯；ElevenLabs 會另外計費', lsGet('yw_asr_keyterms') === 'on') : '') +
      '</div>';
    if (!cloudOk) h += '<div class="gc" style="margin-top:12px">' + navRow('go-services', I.cloud, '連接聲音服務', '雲端聽寫要用 ElevenLabs') + '</div>';
    return h;
  }

  // ============================================================
  // 唱歌
  // ============================================================
  function AU() { try { return TOP.__ywAudio || null; } catch (e) { return null; } }
  function singHTML() {
    var A = AU(), n = A && A.tracks ? A.tracks.length : 0, now = A && A.current ? A.current : null, h = '';
    var Ys = YS();
    h += '<p class="vlead">選一位，TA 會照你挑的主題寫一首原創的歌唱給你聽。通話中想聽歌，直接跟 TA 說就可以。</p>';
    if (!state.keys.elevenlabs) h += '<div class="gc vnotice"><span class="vtile">' + I.note + '</span><p>唱歌要用 ElevenLabs（作曲要付費方案）。還沒連上的時候，TA 會把寫好的歌詞給你看。</p><button type="button" class="btn" data-act="go-services">連接聲音服務</button></div>';
    if (!state.chars.length) h += '<div class="gc vempty"><span class="vtile">' + I.note + '</span><b>還沒有角色</b><p>建立角色之後，就能請 TA 唱歌。</p><button type="button" class="btn p" data-act="create">建立角色</button></div>';
    else h += '<div class="vstrip" role="list">' + state.chars.map(function (c, i) {
      // 頭像下面寫這位角色現在的唱法（在 TA 的聲音頁裡改）
      var own = !!(Ys && Ys.settings(c).mode === 'voice' && canSingOwn(voiceOf(c))), how = own ? 'TA 的聲音清唱' : '完整歌曲';
      return '<button type="button" class="vsing" role="listitem" data-act="sing-who" data-i="' + i + '" aria-label="請' + esc(c.name) + '唱一首，' + how + '">' + avatar(c) + '<b>' + esc(c.name) + '</b><small>' + how + '</small></button>';
    }).join('') + '</div>';
    h += sec('一起聽') + '<div class="gc">' +
      navRow('au-list', I.list, '歌單', esc(n ? n + ' 首，TA 唱過並存下來的歌也在這裡' : 'TA 唱完按「存進歌單」的歌會收在這裡')) +
      navRow('au-now', I.disc, '播放器', esc(now ? '正在聽：' + now.name : '邊聽邊聊，也能分享給 TA')) +
      navRow('au-compose', I.spark, 'AI 作曲', esc(state.keys.elevenlabs ? '描述想聽的音樂，生成後收進歌單' : '需要先連接 ElevenLabs')) + '</div>';
    // 唱歌實驗（原本是 sing-entry.js 接在舊頁面最下面的兩列；主畫面 App 沒有網址列，打不了 ?singlab、?pcstudio）
    var pc = false; try { pc = !!(TOP.YWPCStudio && TOP.YWPCStudio.open); } catch (e) { pc = false; }
    h += sec('唱歌實驗') + '<div class="gc">' +
      navRow('lab', I.flask, '試唱實驗', '先花一點額度，聽聽 TA 能不能唱') +
      (pc ? navRow('pcstudio', I.desk, '家裡的錄音室', '電腦開著時，把你的歌換成 TA 的聲音') : '') + '</div>';
    h += '<p class="vnote">歌詞由 TA 原創，不會翻唱現有的歌。「完整歌曲」由 ElevenLabs Music 作曲、AI 歌手演唱，不是 TA 本人的聲音；「TA 的聲音清唱」用 TA 自己的 ElevenLabs 聲音唱一段副歌。每位角色的唱法、歌手與歌長，點進 TA 的聲音頁就能改。</p>';
    return h;
  }
  function openAudio(tab, cid) {
    var A = AU();
    if (!A || !A.openPanel) { toast('一起聽要在 WARMTH OS 裡打開。'); return; }
    stopPlay(); unlock();
    A.openPanel(tab, { characterId: cid || '', from: 'settings' });
  }
  function whoSheet(title, act) {
    sheet('who', title, '<div class="vopts">' + state.chars.map(function (c, i) {
      return '<button type="button" class="vopt" data-act="' + act + '" data-i="' + i + '">' + avatar(c, 'sm') + '<span class="t"><b>' + esc(c.name) + '</b></span>' + I.chev + '</button>';
    }).join('') + '</div>');
  }

  // ============================================================
  // 聲音服務
  // ============================================================
  var SVCS = ['elevenlabs', 'fish'];
  var svc = null;   // 開著的那一家：{ k, busy, msg, confirm }；k＝'old' 是以前另外填過的別家金鑰，只能移除
  function servicesHTML() {
    var does = { elevenlabs: '聲音、聽寫、作曲', fish: '聲音' };
    return '<p class="vlead">連接後，TA 的聲音更像真人。</p><div class="gc">' + SVCS.map(function (k, i) {
      return '<button type="button" class="vrow" data-act="svc" data-i="' + i + '"><span class="t"><b>' + PROV[k] + '</b><small>' + does[k] + '</small></span><span class="val">' + (state.keys[k] ? '<i class="vdot ok"></i>已連接' : '未連接') + '</span>' + I.chev + '</button>';
    }).join('') + '</div>' + (state.oldKeys ? '<div class="gc" style="margin-top:12px"><button type="button" class="vrow" data-act="svc-old"><span class="t"><b>以前存的其他金鑰</b></span><span class="val act">移除</span>' + I.chev + '</button></div>' : '') + '<p class="vnote">金鑰加密保存，不會再顯示。</p>';
  }
  function svcSheet() {
    if (!svc) return;
    var k = svc.k, n = PROV[k], on = state.keys[k], own = !!state.own[k], old = k === 'old';
    if (svc.confirm) {
      sheet('svc', old ? '移除以前存的金鑰？' : '移除' + nm(k) + '的金鑰？', '<p>移除後，用到它的角色會改用裝置的聲音，設定不會動。</p>', '<div class="vstack"><button type="button" class="btn bad" data-act="key-remove-ok">移除金鑰</button><button type="button" class="btn" data-act="' + (old ? 'sheet-close' : 'key-remove-no') + '">留著</button></div>');
      return;
    }
    var m = svc.msg;
    sheet('svc', on ? n : ('連接' + nm(k)).trim(),
      '<p>' + (on ? (own ? '已連接。要換，直接貼上新的。' : '已內建一把，貼上自己的就會改用你的。') : '到' + nm(k) + '的網站建立金鑰，貼在這裡。') + '</p>' +
      '<label class="vfld"><span>金鑰</span><div class="vfldrow"><div class="inp has-eye"><input type="password" id="keyIn" placeholder="' + (on ? '貼上新的金鑰' : '貼上金鑰') + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button type="button" class="eye" data-act="key-eye" aria-label="顯示或遮住金鑰">' + I.eye + '</button></div><button type="button" class="btn" data-act="key-paste">貼上</button></div></label>' +
      (m ? '<div class="vres ' + m.k + '" role="status">' + (m.k === 'ok' ? I.ok : I.alert) + '<span>' + esc(m.t) + '</span></div>' : ''),
      '<div class="vstack"><button type="button" class="btn p" data-act="key-save" disabled>' + (svc.busy ? '連接中…' : on ? '更換金鑰' : '連接') + '</button>' + (own ? '<button type="button" class="vtext bad" style="width:100%;margin-top:6px" data-act="key-remove">移除金鑰</button>' : '') + '</div>');
  }
  /** 「連接／更換金鑰」：欄位裡有字、而且不在連接中才按得下去 */
  function syncKeyBtn() { var b = $('#sheet [data-act="key-save"]'), i = $('#keyIn'); if (b) b.disabled = !svc || svc.busy || !(i && i.value.trim()); }
  function afterKeys() {
    if (!sameProfile()) return Promise.resolve();
    if (VPK() && VPK().reset) VPK().reset();
    try { LS.setItem('warmth.ai.rev', String(Date.now())); } catch (e) { /* 略過 */ }
    return load().then(function () { if (cur() === 'services' || cur() === 'mic' || !stack.length) rerender(); });
  }
  function keySave() {
    if (!svc || svc.busy) return;
    var k = svc.k, n = PROV[k], inp = $('#keyIn'), val = String(inp && inp.value || '').trim(), mine = svc;
    if (!val) { svc.msg = { k: 'bad', t: '先貼上金鑰。' }; svcSheet(); return; }
    svc.busy = true; svc.msg = null; svcSheet();
    var keep = $('#keyIn'); if (keep) keep.value = val;
    syncKeyBtn();
    var body = {}; body[k + 'Key'] = val;
    var store = function () {
      if (!sameProfile() || svc!==mine) return Promise.reject(new Error('closed'));
      return W.api('/api/settings/voice', { method:'PUT', body, signal:voiceLife.signal });
    };
    W.api('/api/voices/check', { signal:voiceLife.signal, body: { provider: k, key: val } }).then(function (r) { return r || { ok: false, reason: 'network' }; }, function (e) { return { ok: false, reason: e && e.status === 404 ? 'old' : 'network' }; }).then(function (r) {
      if (!r.ok && r.reason === 'denied') return { k: 'bad', t: '這把金鑰沒有被接受，回' + nm(k) + '再複製一次。', keep: true };
      return store().then(function () {
        if (r.ok) return { k: 'ok', t: '已連接' + (typeof r.count === 'number' ? '，帳號裡有 ' + r.count + ' 個聲音。' : '。') };
        if (r.reason === 'noperm') return { k: 'warn', t: '已連接，但讀不到聲音清單。想用名字挑，到' + nm(k) + '打開「聲音」讀取權限。' };
        if (r.reason === 'old') return { k: 'ok', t: '金鑰存好了。' };
        return { k: 'warn', t: '金鑰存好了，但連不上' + nm(k).replace(/ $/, '') + '，還沒確認對不對。' };
      }, function () { return { k: 'bad', t: '金鑰沒有存成功，再試一次。', keep: true }; });
    }).then(function (msg) {
      if (!sameProfile()) return;
      mine.busy = false; mine.msg = { k: msg.k, t: msg.t };
      var done = function () { if (svc === mine) { svcSheet(); if (msg.keep) { var i2 = $('#keyIn'); if (i2) i2.value = val; } syncKeyBtn(); } };
      if (msg.keep) done(); else afterKeys().then(done, done);
    });
  }
  function keyRemove() {
    if (!svc) return;
    var k = svc.k, body = {}; body[k === 'old' ? 'old' : k + 'Key'] = '';
    W.api('/api/settings/voice', { method: 'PUT', body: body, signal:voiceLife.signal }).then(function () {
      if (!sameProfile()) return;
      closeSheetEl(); svc = null;
      return afterKeys().then(function () { toast(k === 'old' ? '已移除金鑰' : '已移除' + nm(k) + '的金鑰'); });
    }, function () { toast('沒有移除成功，再試一次。'); });
  }
  function pasteInto(sel) {
    var inp = $(sel);
    if (!inp) return;
    var fail = function () { toast('沒辦法直接讀剪貼簿，請長按欄位貼上。'); try { inp.focus(); } catch (e) { /* 略過 */ } };
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) { fail(); return; }
      navigator.clipboard.readText().then(function (t) { t = String(t || '').trim(); if (!t) { fail(); return; } inp.value = t.slice(0, 300); inp.dispatchEvent(new Event('input', { bubbles: true })); }, fail);
    } catch (e) { fail(); }
  }

  // ============================================================
  // 測試麥克風（走跟聊天、通話一樣的路徑）
  // ============================================================
  var test = null;
  function meterLoop() {
    if (!test) return;
    var bars = document.querySelectorAll('#meter i'), lv = 0;
    if (test.an) { test.an.getByteTimeDomainData(test.buf); var s = 0; for (var i = 0; i < test.buf.length; i++) { var v = (test.buf[i] - 128) / 128; s += v * v; } lv = Math.sqrt(s / test.buf.length); }
    else if (test.cloud && test.cloud.level) lv = test.cloud.level();
    test.hist.push(lv); if (test.hist.length > bars.length) test.hist.shift();
    for (var j = 0; j < bars.length; j++) { var x = test.hist[j] || 0; bars[j].style.transform = 'scaleY(' + Math.max(.09, Math.min(1, .09 + x * 5.6)).toFixed(3) + ')'; }
    test.raf = requestAnimationFrame(meterLoop);
  }
  function heard(html) { state.heard = html; var el = $('#heard'); if (el) el.innerHTML = html; }
  function stopTest(msg) {
    if (!test) return;
    var t = test; test = null;
    cancelAnimationFrame(t.raf); clearTimeout(t.timer); clearTimeout(t.wd);
    try { if (t.rec) { t.rec.onend = t.rec.onerror = t.rec.onresult = t.rec.onaudiostart = t.rec.onstart = null; t.rec.stop(); } } catch (e) { /* 略過 */ }
    try { if (t.cloud && t.cloud.cancel) t.cloud.cancel(); } catch (e) { /* 略過 */ }
    try { if (t.stream) t.stream.getTracks().forEach(function (k) { k.stop(); }); } catch (e) { /* 略過 */ }
    try { if (t.ctx) Promise.resolve(t.ctx.close()).catch(function () {}); } catch (e) { /* 略過 */ }
    var m = $('#meter'); if (m) { m.classList.remove('on'); $$('i', m).forEach(function (b) { b.style.transform = ''; }); }
    var b = $('#testBtn'); if (b) b.textContent = '測試麥克風';
    if (msg) heard(msg);
  }
  function refreshMic() { load().then(function () { if (cur() === 'mic' && !test) renderSub(false); }, function () { /* 略過 */ }); }
  function failTest(code) {
    var hh = hint(code);
    stopTest('<b>' + esc(hh.title) + '</b><br><span class="ph">' + esc(hh.body) + '</span>');
    refreshMic();
  }
  function startTest() {
    if (test) { stopTest(); return; }
    if (!window.isSecureContext) { failTest('insecure'); return; }
    unlock(); stopPlay();
    var y = Y();
    test = { hist: [], text: '' };
    $('#testBtn').textContent = '停止';
    $('#meter').classList.add('on');
    heard('<span class="ph">正在聽…說一句話（最多 8 秒）</span>');
    if (y && y.use && y.use()) {
      // 雲端：錄 5 秒送去辨識
      var me = test;
      try { me.cloud = y.record(); } catch (er) { failTest(y.errCode ? y.errCode(er) : "unknown"); return; }
      me.cloud.ready.then(function () { if (test === me) meterLoop(); }, function (er) { if (test === me) { me.cloud = null; failTest(y.errCode ? y.errCode(er) : 'unknown'); } });
      me.timer = setTimeout(function () {
        if (test !== me) return;
        heard('<span class="ph">辨識中…</span>');
        cancelAnimationFrame(me.raf);
        me.cloud.stop().then(function (t) {
          if (test !== me) return;
          me.cloud = null;
          stopTest(t ? esc(t) + '<br><span class="ph">雲端聽寫正常</span>' : '<span class="ph">沒有聽到聲音。靠近麥克風再試一次。</span>');
        }, function (er) {
          if (test === me) failTest(y.errCode ? y.errCode(er) : 'cloud-fail');
        });
      }, 5000);
      return;
    }
    if (!SR || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { failTest('unsupported'); return; }
    var me2 = test;
    // 先開麥克風拿音量（同時觸發權限詢問），再開瀏覽器辨識
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(function (stream) {
      if (test !== me2) { stream.getTracks().forEach(function (k) { k.stop(); }); return; }
      me2.stream = stream;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        me2.ctx = new AC(); var src = me2.ctx.createMediaStreamSource(stream);
        me2.an = me2.ctx.createAnalyser(); me2.an.fftSize = 512; me2.buf = new Uint8Array(me2.an.fftSize); src.connect(me2.an);
        if (me2.ctx.state !== 'running') me2.ctx.resume().catch(function () {});
      } catch (e) { me2.an = null; }
      meterLoop();
      var rec; try { rec = new SR(); } catch (e) { failTest("unsupported"); return; }
      me2.rec = rec;
      rec.lang = lsGet('yw_asr_lang') || 'zh-TW'; rec.interimResults = true; rec.continuous = false;
      me2.wd = setTimeout(function () { if (test === me2 && !me2.started) failTest('no-start'); }, 4500);
      rec.onstart = rec.onaudiostart = function () { me2.started = true; clearTimeout(me2.wd); };
      rec.onresult = function (ev) {
        if (test !== me2) return;
        var fin = '', mid = '';
        for (var i = 0; i < ev.results.length; i++) { var r = ev.results[i]; if (r.isFinal) fin += r[0].transcript; else mid += r[0].transcript; }
        me2.text = fin.trim();
        heard(esc(me2.text) + (mid ? '<i>' + esc(mid) + '</i>' : '') || '<span class="ph">正在聽…</span>');
      };
      rec.onerror = function (ev) {
        if (test !== me2) return;
        var code = ev && ev.error;
        if (code === 'no-speech') { stopTest('<span class="ph">沒有聽到聲音。靠近麥克風再試一次。</span>'); return; }
        if (code === 'aborted') return;
        failTest(code || 'unknown');
      };
      rec.onend = function () {
        if (test !== me2) return;
        var t = me2.text;
        stopTest(t ? esc(t) + '<br><span class="ph">瀏覽器聽寫正常</span>' : '<span class="ph">沒有聽到聲音。靠近麥克風再試一次。</span>');
        refreshMic();
      };
      try { rec.start(); } catch (e) { failTest('no-start'); return; }
      me2.timer = setTimeout(function () { if (test === me2) { try { rec.stop(); } catch (e) { stopTest(); } } }, 8000);
    }, function (er) {
      if (test !== me2) return;
      var y2 = Y();
      failTest(y2 && y2.errCode ? y2.errCode(er) : 'not-allowed');
    });
  }

  // ============================================================
  // 事件
  // ============================================================
  var optCb = null;   // 選項抽屜選好之後要做的事
  function pickOpt(kind, title, opts, curV, cb) { optCb = { opts: opts, cb: cb }; optionSheet(kind, title, opts, curV); }

  function onAct(a, t, e) {
    if (!sameProfile()) return;
    // ---- 兩層畫面 ----
    if (a === 'back') { if (sheetOpen()) { closeSheetEl(); return; } stopTest(); stopPlay(); W.back(); return; }
    if (a === 'up') { if (sheetOpen()) { closeSheetEl(); return; } up(); return; }
    if (a === 'sheet-close') { closeSheetEl(); return; }
    if (a === 'create') { W.go('Create.html', t); return; }
    if (a === 'mood') { moodHear(t.getAttribute('data-mood')); return; }
    if (a === 'all') { state.showAll = true; renderHub(); return; }
    if (a === 'npc') {
      state.showNpc=!state.showNpc;
      renderHub();
      $('#main [data-act="npc"]')?.focus({preventScroll:true});
      return;
    }
    if (a === 'retry-list') { refresh(); return; }
    if (a === 'retry-role' && ed) { startEdit(ed.c.id); renderSub(false); return; }
    if (a === 'char') { var c0 = charOf(t.closest('.vc')?.dataset.id); if (c0) push('c:' + c0.id); return; }
    if (a === 'go-call') { push('call'); return; }
    if (a === 'mem-retry') { syncCallMemory(false); return; }
    if (a === 'go-mic') { push('mic'); return; }
    if (a === 'go-ring') { push('ring'); return; }
    if (a === 'go-sing') { push('sing'); return; }
    if (a === 'go-services') { if (sheetOpen()) closeSheetEl(); if (cur() !== 'services') push('services'); return; }
    if (a === 'go-ai') { closeSheetEl(); W.go('AI.html', t); return; }

    // ---- 某位角色的聲音 ----
    if (a === 'listen' && ed) { hear('detail', ed.c, ed.v, ed.lines[ed.li]); return; }
    if (a === 'line-prev') { flipLine(-1); return; }
    if (a === 'line-next') { flipLine(1); return; }
    if (a === 'write' && ed) { writeSheet(); return; }
    if ((a === 'write-ok' || a === 'write-clear') && ed) {
      var tx = a === 'write-clear' ? '' : String(($('#writeIn') || {}).value || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (tx) ed.v.previewText = tx; else delete ed.v.previewText;
      ed.lines = linesFor(ed.c, ed.v); ed.li = 0;
      closeSheetEl(); stopPlay(); renderSub(false);
      return;
    }
    if (a === 'pick' && ed) { openPicker('main'); return; }
    if (a === 'ja-pick' && ed) { openPicker('ja'); return; }
    if (a === 'ja-clear' && ed) { delete ed.v.voiceIdJa; renderSub(false); return; }
    if (a === 'rename' && ed) { renameSheet(); return; }
    if (a === 'rename-ok' && ed) {
      var nm = String(($('#nameIn') || {}).value || '').replace(/\s+/g, ' ').trim().slice(0, 24);
      if (nm) ed.v.voiceName = nm; else delete ed.v.voiceName;
      closeSheetEl(); renderSub(false);
      return;
    }
    if (a === 'lang' && ed) {
      pickOpt('lang', '語言', VLANGS, langNorm(ed.v.language), function (val) {
        var old = langNorm(ed.v.language);
        ed.v.language = val;
        if ((ed.v.provider || 'browser') === 'browser' && old.slice(0, 2) !== val.slice(0, 2)) ed.v.browserVoice = '';
        ed.lines = linesFor(ed.c, ed.v); ed.li = Math.min(ed.li, ed.lines.length - 1);
        stopPlay(); renderSub(false);
      });
      return;
    }
    if (a === 'adv' && ed) { ed.adv = !ed.adv; t.setAttribute('aria-expanded', String(ed.adv)); var fo = t.nextElementSibling; if (fo) fo.classList.toggle('open', ed.adv); return; }
    if (a === 'save' && ed) { saveVoice(); return; }
    if (a === 'leave-save' && ed) { closeSheetEl(); saveVoice(function () { up(true); }); return; }
    if (a === 'leave-drop') { closeSheetEl(); up(true); return; }
    if (a === 'reset' && ed) { resetSheet(); return; }
    if (a === 'reset-ok' && ed) { doReset(); return; }
    if (a === 'singer' && ed) { singerSheet(); return; }
    if ((a === 'singer-ok' || a === 'singer-clear') && ed && YS()) {
      var sv = a === 'singer-clear' ? '' : String(($('#singerIn') || {}).value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      YS().saveSettings(ed.c.id, { singer: sv });
      closeSheetEl(); renderSub(false); singApplied();
      return;
    }
    if (a === 'sing' && ed) {
      // 唱歌用的是「已儲存」的聲音：有改動就先存再唱
      var Ys = null; try { Ys = TOP.YWSing; } catch (er) { Ys = null; }
      if (!Ys) { toast('唱歌要在 WARMTH OS 裡使用。'); return; }
      var cid = ed.c.id; stopPlay();
      if (isDirty()) saveVoice(function () { Ys.open({ characterId: cid }); }); else Ys.open({ characterId: cid });
      return;
    }

    // ---- 挑聲音 ----

    // ---- 通話、麥克風 ----
    if (a.startsWith('wcp-')) {
      const opt={roles:state.chars.concat(state.npcs),tryPace,onSave:()=>{ if(sameProfile()){ renderSub(false);TOP.YWCall?.configure?.(); } }};
      const open=()=>{ if(sameProfile() && voiceActive) window.WarmthCallPanel.open(a.slice(4),'',false,opt); };
      if(a!=='wcp-call') open();
      else W.api('/api/stt?live=1',{signal:voiceLife.signal}).then(r=>{opt.realtime=!!r?.realtime;opt.scribe=!!r?.scribe;},()=>{}).then(open);
      return;
    }
    if (a === 'bye') { pickOpt('bye', '安靜多久後道別', BYES, byeVal(), function (val) { lsSet('yw_call_bye', val); renderSub(false); }); return; }
    if (a === 'asrlang') { pickOpt('asrlang', '我說的語言', LANGS, lsGet('yw_asr_lang') || 'zh-TW', function (val) { lsSet('yw_asr_lang', val); renderSub(false); }); return; }
    if (a === 'test') { startTest(); return; }

    // ---- 唱歌、一起聽 ----
    if (a === 'sing-who') {
      var Y2 = null; try { Y2 = TOP.YWSing; } catch (er) { Y2 = null; }
      var c1 = state.chars[Number(t.getAttribute('data-i'))];
      if (!Y2) { toast('唱歌要在 WARMTH OS 裡使用。'); return; }
      if (c1) { stopPlay(); Y2.open({ characterId: c1.id }); }
      return;
    }
    if (a === 'lab') { stopPlay(); W.go('SingLab.html', t); return; }
    if (a === 'pcstudio') { stopPlay(); try { TOP.YWPCStudio.open({},window); } catch (er) { toast('錄音室要在 WARMTH OS 裡打開。'); } return; }
    if (a === 'au-list') { openAudio('list'); return; }
    if (a === 'au-now') { openAudio('now'); return; }
    if (a === 'au-compose') {
      if (!state.keys.elevenlabs) { toast('AI 作曲要先連接 ElevenLabs。'); push('services'); return; }
      if (!state.chars.length) { toast('先建立一位角色，請 TA 替這首歌點題。'); return; }
      if (state.chars.length === 1) { openAudio('compose', state.chars[0].id); return; }
      whoSheet('請誰替這首歌點題', 'compose-who');
      return;
    }
    if (a === 'compose-who') { var c2 = state.chars[Number(t.getAttribute('data-i'))]; closeSheetEl(); if (c2) openAudio('compose', c2.id); return; }

    // ---- 聲音服務 ----
    if (a === 'svc-old') { svc = { k: 'old', confirm: true }; svcSheet(); return; }
    if (a === 'svc') { svc = { k: SVCS[Number(t.getAttribute('data-i'))], busy: false, msg: null, confirm: false }; svcSheet(); return; }
    if (a === 'key-eye') { var ki = $('#keyIn'); if (ki) ki.type = ki.type === 'password' ? 'text' : 'password'; return; }
    if (a === 'key-paste') { pasteInto('#keyIn'); return; }
    if (a === 'key-save') { keySave(); return; }
    if (a === 'key-remove' && svc) { svc.confirm = true; svcSheet(); return; }
    if (a === 'key-remove-no' && svc) { svc.confirm = false; svcSheet(); return; }
    if (a === 'key-remove-ok') { keyRemove(); return; }

    // ---- 鈴聲的抽屜 ----
    if (a === 'rclose') { closeSheetEl(); return; }
    if (a === 'rtry' && ring.ed) { saveEdit(function (c) { previewTone(c.id); }); return; }
    if (a === 'rsave' && ring.ed) { saveEdit(function () { toast('已儲存鈴聲'); closeSheetEl(); }); return; }
    if (a === 'rdel' && ring.ed) {
      var R0 = RG(), id0 = ring.ed.id, nm0 = ring.ed.name;
      if (!window.confirm('要刪除「' + nm0 + '」嗎？正在用它的地方會改回系統鈴聲。')) return;
      R0.custom.remove(id0).then(function () { ring.custom = R0.custom.cached; closeSheetEl(); renderRing(); toast('已刪除「' + nm0 + '」'); });
      return;
    }
  }

  document.addEventListener('click', function (e) {
    var tg = e.target;
    if (!tg || !tg.closest) return;
    // 鈴聲（原本的寫法）
    var r = tg.closest('[data-rt],[data-rpick],[data-rpv],[data-redit],[data-ract],[data-rchar],[data-rtrack]');
    if (r) {
      var R = RG(); if (!R) return;
      if (r.hasAttribute('data-rt')) { ring.target = r.getAttribute('data-rt'); renderRing(); return; }
      if (r.hasAttribute('data-rpick')) { pickTone(r.getAttribute('data-rpick')); return; }
      if (r.hasAttribute('data-rpv')) { previewTone(r.getAttribute('data-rpv')); return; }
      if (r.hasAttribute('data-redit')) { editSheet(r.getAttribute('data-redit')); return; }
      if (r.getAttribute('data-ract') === 'tracks') { trackSheet(); return; }
      if (r.hasAttribute('data-rchar')) { try { TOP.YWPhoneAgent.openCharSheet(r.getAttribute('data-rchar')); } catch (er) { toast('請從 WARMTH OS 打開'); } return; }
      if (r.hasAttribute('data-rtrack')) {
        var A = AU();
        var tr = A && A.tracks ? A.tracks.filter(function (x) { return x.id === r.getAttribute('data-rtrack'); })[0] : null;
        r.disabled = true;
        R.custom.fromTrack(tr).then(function (c) { ring.custom = R.custom.cached; closeSheetEl(); renderRing(); toast('已加入「' + c.name + '」，點它就能用'); }).catch(function () { r.disabled = false; toast('沒有加成功，再試一次。'); });
        return;
      }
      return;
    }
    // 點抽屜外面的暗處：收起來
    if (tg.id === 'sheet') { closeSheetEl(); return; }
    // 選項抽屜
    var op = tg.closest('[data-opt]');
    if (op && optCb) { var o = optCb.opts[Number(op.getAttribute('data-opt'))], cb = optCb.cb; closeSheetEl(); if (o) cb(o[0]); return; }
    var idea = tg.closest('[data-idea]');
    if (idea) { var ni = $('#nameIn'); if (ni) { ni.value = idea.getAttribute('data-idea'); $$('#sheet .vchip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === idea)); }); } return; }
    // 分段選擇
    var sb = tg.closest('[data-seg] button');
    if (sb && !sb.disabled) {
      var sg = sb.closest('[data-seg]'), name = sg.getAttribute('data-seg'), val = sb.getAttribute('data-v');
      segSet(sg, val);
      if (/^sing(mode|sex|chat|call)$/.test(name) && ed && YS()) {
        var patch = {}, fld = { singmode: 'mode', singsex: 'sex', singchat: 'chatSec', singcall: 'callSec' }[name];
        patch[fld] = name === 'singchat' || name === 'singcall' ? Number(val) : val;
        YS().saveSettings(ed.c.id, patch);
        if (name === 'singmode') {
          var vm = val === 'voice', more = $('#singMore'), sh = $('#singHint'), cr = $('#singCredit');
          if (more) more.classList.toggle('open', !vm);
          if (sh) sh.textContent = singModeHint(vm, canSingOwn(ed.v));
          if (cr) cr.textContent = singCredit(vm);
        }
        if (name === 'singsex') { var em = sg.closest('.vblock').querySelector('.lab em'); if (em) em.textContent = '你選的'; }
        singApplied();
        return;
      }
      if (name === 'pace') { lsSet('yw_call_idle_pace', val === 'more' ? 'more' : ''); return; }
      if (name === 'mode') {
        var y = Y();
        if (y && y.setMode) y.setMode(val); else lsSet('yw_asr_mode', val === 'auto' ? '' : val);
        var hm = $('#modeHint'); if (hm) hm.textContent = modeHint(val);
        return;
      }
      if (name === 'prov') { lsSet('yw_asr_provider', { el: 'elevenlabs', oa: 'openai' }[val] || ''); return; }
      return;
    }
    // 試聽鈕（第一層每一列右邊那顆）
    var pb = tg.closest('button[data-play]');
    if (pb && !pb.hasAttribute('data-act')) {
      var key = pb.getAttribute('data-play'), m = /^hub:(\d+)$/.exec(key);
      if (m) { var c = charOf(pb.closest('.vc')?.dataset.id); if (c) hear(key, c, null, lineOf(c)); }
      return;
    }
    var t = tg.closest('[data-act]');
    if (t) onAct(t.getAttribute('data-act'), t, e);
  });

  document.addEventListener('change', function (e) {
    var s = e.target;
    if (s.matches('[data-sw]')) {
      var k = s.getAttribute('data-sw'), on = s.checked;
      if (k === 'hum') lsSet('yw_call_hum', on ? 'on' : 'off');
      if (k === 'see') lsSet('yw_call_see', on ? '' : 'off');
      if (k === 'snap') lsSet('yw_call_snap', on ? 'on' : '');
      if (k === 'danmu') lsSet('yw_call_danmu', on ? '' : 'off');
      if (k === 'l2d') lsSet('yw_call_l2d', on ? '' : 'off');
      if (k === 'idle') { lsSet('yw_call_idle', on ? 'on' : 'off'); var pb = $('#paceBlock'); if (pb) pb.classList.toggle('off', !on); }
      if (k === 'mem') syncCallMemory(on);
      if (k === 'kt') lsSet('yw_asr_keyterms', on ? 'on' : '');
      return;
    }
    if (s.matches('[data-moss-voice]')) { lsSet('warmth.local.call.mossVoice', s.value||'default'); return; }
    if (s.matches('[data-rsw]')) { var R = RG(); if (R) { var o = {}; o[s.getAttribute('data-rsw')] = s.checked; R.save(o); } return; }
    if (s.matches('[data-rfile]')) {
      var R2 = RG(), f = s.files && s.files[0];
      s.value = '';
      if (!R2 || !f) return;
      toast('讀取「' + f.name + '」…');
      R2.custom.add(f).then(function (c) { ring.custom = R2.custom.cached; renderRing(); toast('已加入「' + c.name + '」，點它就能用'); editSheet(c.id); }).catch(function (er) { toast(er && er.message || '這個音檔加不進來，換一個試試。'); });
      return;
    }
    if (s.matches('[data-rng]') && ed) syncDirty();
  });
  document.addEventListener('input', function (e) {
    var s = e.target;
    if (s.type === 'range') paintRange(s);
    if (s.matches('[data-rvol]')) { var R = RG(); s.parentNode.querySelector('output').textContent = s.value; if (R) R.save({ volume: Number(s.value) / 100 }); return; }
    if (s.matches('[data-rin]') && ring.ed) {
      var k = s.getAttribute('data-rin'), E = ring.ed;
      if (k === 'name') E.name = s.value;
      else {
        E[k] = Number(s.value);
        if (k === 'start') E.len = Math.max(2, Math.min(E.len, Math.floor(E.dur - E.start)));
        paintSel();
      }
      return;
    }
    if (s.id === 'keyIn') { syncKeyBtn(); return; }
    if (s.matches('[data-rng]') && ed) {
      var name = s.getAttribute('data-rng'), val = Number(s.value);
      ed.v[name] = val;
      var out = s.closest('.vblock').querySelector('output');
      if (out) out.textContent = (name === 'rate' || name === 'pitch' ? fx : pct)(val);
      if (playing && playing.key === 'detail') stopPlay();
      syncDirty();
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (sheetOpen()) closeSheetEl(); else if (stack.length) up(); } });
  window.addEventListener('hashchange', function () {
    var r = routeOfHash();
    if (!sameProfile() || r === cur() || state.loading) return;
    // 角色的聲音改到一半：先問要不要儲存，網址改回這一頁（不默默丟掉改動，也不默默不理）
    if (cur().slice(0, 2) === 'c:' && isDirty()) { setHash(); if (!sheetOpen()) askLeave(); return; }
    if (!r) { while (stack.length) up(true); return; }
    if (sheetOpen()) closeSheetEl();
    if (VPK() && VPK().isOpen()) VPK().close();
    while (stack.length) up(true);
    push(r);
  });
  // 回到這一頁（從別的 App 回來、從餘溫的另一個畫面退回來）：金鑰可能在「AI 服務」加過或拿掉，重讀一次再畫
  // Pause off-screen previews, observers and animation frames. A call in
  // the host has its own lifecycle and must never be stopped as a preview.
  function pauseVoice() {
    discardCast();
    stopTest(); stopPlay();
    VPK()?.stop?.();
    cancelAnimationFrame(liveRaf);
    if (previewHandle) {
      const preview=previewHandle;
      previewHandle=null;
      preview.stop?.();
    }
  }
  function visibleVoice(active) {
    if (voiceActive===active) return;
    voiceActive=active;
    if (!active) { pauseVoice(); return; }
    if (!sameProfile()) return;
    if (cur()==='call') syncCallMemory();
    if (!cur() && !castObserver) observeCast($('#main'));
    if (cur()==='ring') { ring.custom=RG()?.custom?.cached||[]; renderRing(); }
    refresh();
  }
  function hubKey() {
    return JSON.stringify([state.revision,state.listError,state.keys,hubStatus()]);
  }
  var fresh = null;
  function refresh() {
    if (!voiceActive || document.hidden || state.loading || fresh || !sameProfile()) return;
    var was = JSON.stringify(state.keys);
    fresh = load().then(function () {
      fresh = null;
      if (!voiceActive || !sameProfile() || sheetOpen() || test || VPK()?.isOpen()) return;
      var r = cur(), at = document.activeElement;
      if (!r) {
        if (state.listError || !state.revision || drawnHub!==hubKey()) renderHub();
      } else if (r === 'mic' || r === 'services' || r === 'sing') renderSub(false);
      else if (r.slice(0, 2) === 'c:' && was !== JSON.stringify(state.keys) && !playing && !(at && at.matches('input,textarea'))) renderSub(false);
    }, function () { fresh = null; });
  }
  window.addEventListener('storage', function (event) {
    if (voiceActive && cur()==='call' && (!event.key || event.key==='warmth.local.call.memory')) syncCallMemory();
  }, {signal:voiceLife.signal});
  window.addEventListener('wos:discard', expireVoices);
  if (W?.onVisibility) W.onVisibility(visibleVoice);
  else {
    document.addEventListener('visibilitychange',()=>visibleVoice(!document.hidden));
    for (const type of ['wos:hidden','wos:covered']) document.addEventListener(type,()=>visibleVoice(false));
    for (const type of ['wos:shown','wos:uncovered']) document.addEventListener(type,()=>visibleVoice(true));
    window.addEventListener('pagehide',pauseVoice);
  }

  if (!W || !W.api) { $('#main').innerHTML = '<div class="gc vempty" style="margin-top:20px"><b>請從 WARMTH OS 打開</b><p>這一頁要從餘溫的「我的 → 通知與聲音 → 聲音與通話」進來。</p></div>'; return; }
  W.onOwnerChange?.(expireVoices);
  W.bindHost?.(()=>{
    const host=TOP.document;
    host.addEventListener('yw:owner-leaving',expireVoices);
    return ()=>host.removeEventListener('yw:owner-leaving',expireVoices);
  });
  $('#main').addEventListener('focusin',activateCast);
  $('#main').addEventListener('focusout',releaseCast);
  // The host already has the ringtone metadata. Open the full library
  // only on entry to the ringtone page.
  ring.custom=RG()?.custom?.cached||[];
  load().then(function () {
    if (!sameProfile()) return;
    renderHub();
    var r = routeOfHash();
    if (r) push(r, { instant: true });
  }).catch(function () { if (sameProfile()) $('#main').innerHTML = '<div class="gc vempty" style="margin-top:20px"><b>讀不到設定</b><p>關掉這一頁再打開一次。還是不行的話，從餘溫的「我的 → 通知與聲音 → 聲音與通話」重新進來。</p></div>'; });
})();
