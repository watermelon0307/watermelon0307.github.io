/* 語音設定（WARMTH OS）
   - 麥克風狀態：權限、安全連線、目前會用哪一種辨識
   - 測試麥克風：音量條＋實際辨識一句話（走跟聊天、通話一樣的路徑）
   - 辨識方式：自動／瀏覽器／雲端（localStorage yw_asr_mode）、雲端服務（yw_asr_provider）、辨識語言（yw_asr_lang）
   - 通話：通話低延遲（yw_call_fast，預設開；關掉＝"off"）、ElevenLabs 辨識時帶上名字（yw_asr_keyterms＝"on"，會另外計費所以預設關）、
     開口就能打斷（yw_call_barge）、話沒說完時等我（yw_call_wait）、回答慢時先應一聲（yw_call_hum）、安靜時 TA 會自己找話說（yw_call_idle）——
     這四個預設開，關掉＝"off"；找話說的頻率（yw_call_idle_pace：""＝少一點｜"more"）、安靜多久後道別（yw_call_bye：分鐘數，""＝10，"off"＝不自動掛斷）
   - 角色的聲音：每個角色的 data.voice（provider、voiceId、model、browserVoice、language、rate、pitch），可試聽再存（PUT /api/characters/:id）
   - 角色的唱歌：唱歌方式（完整歌曲＝ElevenLabs Music／TA 的聲音清唱＝eleven_v3＋[sings]）、歌手描述（自動帶入、可改）、聊天與通話中的歌長。
     存在這台裝置（外殼 yw-sing.js 的 YWSing.settings／saveSettings，localStorage warmth.sing.cfg），改了就生效
   - 鈴聲（#ring）：撥出的回鈴音、TA 打來的來電鈴聲、開關、音量、十種系統鈴聲試聽、自訂鈴聲（上傳／從歌單挑、改名、裁一段循環、刪除）、
     每位角色的專屬鈴聲（外殼的 yw-ring.js：top.YWRing）
   雲端金鑰（ElevenLabs、Fish、OpenAI）仍在「AI 與語音」設定，這裡只顯示狀態並提供捷徑。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var TOP = (function () { try { return window.top; } catch (e) { return window; } })();
  var Y = function () { try { return TOP.YWSTT || null; } catch (e) { return null; } };
  var LS = (function () { try { return window.localStorage; } catch (e) { return null; } })();
  function lsGet(k) { try { return LS.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { if (v) LS.setItem(k, v); else LS.removeItem(k); } catch (e) { /* 略過 */ } }
  function hint(code) { try { if (TOP.YWVoiceHint) return TOP.YWVoiceHint(code); } catch (e) { /* 略過 */ } return { title: '語音辨識發生問題', body: String(code) }; }

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var LANGS = [['zh-TW', '中文（台灣）'], ['cmn-Hans-CN', '普通話（簡體）'], ['yue-Hant-HK', '粵語'], ['en-US', 'English'], ['ja-JP', '日本語'], ['ko-KR', '한국어']];
  var VLANGS = [['zh-TW', '中文（台灣）'], ['zh-CN', '中文（中國大陸）'], ['zh-HK', '粵語（香港）'], ['en-US', 'English'], ['ja-JP', '日本語'], ['ko-KR', '한국어']];
  var PROVIDERS = [
    { id: 'browser', label: '瀏覽器內建', sub: '免費・不用金鑰' },
    { id: 'elevenlabs', label: 'ElevenLabs', sub: '最自然', key: 'elevenlabs' },
    { id: 'fish', label: 'Fish Audio', sub: '中文好', key: 'fish' },
    { id: 'openai', label: 'OpenAI', sub: 'TTS', key: 'openai' }
  ];
  // ElevenLabs 模型：只列確定存在的代號（其他的讓使用者自己從 ElevenLabs 後台貼）
  var EL_MODELS = [['eleven_multilingual_v2', '預設・穩定'], ['eleven_flash_v2_5', '最快'], ['eleven_turbo_v2_5', '快'], ['eleven_v3', '有表情・聽得懂語氣標記・較慢']];
  function elTags(model) { try { return !!(TOP.YWTurn && TOP.YWTurn.tagStyle({ provider: 'elevenlabs', model: model || '' })); } catch (e) { return false; } }
  var SAMPLE = { zh: '今天過得怎麼樣？我一直在等你回來。', en: 'How was your day? I was waiting for you.', ja: '今日はどうだった？ずっと待ってたよ。', ko: '오늘 하루 어땠어? 계속 기다리고 있었어.', yue: '今日過成點呀？我一直等緊你返嚟。' };
  function sampleFor(lang) { lang = String(lang || 'zh-TW'); return /^ja/.test(lang) ? SAMPLE.ja : /^ko/.test(lang) ? SAMPLE.ko : /^en/.test(lang) ? SAMPLE.en : /HK|yue/.test(lang) ? SAMPLE.yue : SAMPLE.zh; }

  var state = { perm: 'unknown', stt: null, keys: null, chars: [], loading: true, heard: '' };
  var toastT = 0;
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 3200); }

  // ---------- 讀資料 ----------
  function load() {
    var y = Y();
    var pPerm = y && y.permission ? y.permission() : Promise.resolve('unknown');
    var pStt = y && y.check ? y.check(true).catch(function () { return null; }) : Promise.resolve(null);
    var pKeys = W.api('/api/settings/voice').catch(function () { return null; });
    var pProv = W.api('/api/providers').catch(function () { return null; });
    var pChars = W.api('/api/characters').catch(function () { return []; });
    return Promise.all([pPerm, pStt, pKeys, pProv, pChars]).then(function (r) {
      state.perm = r[0] || 'unknown';
      state.stt = r[1];
      var k = r[2] || {}, env = k.env || {};
      var openai = !!(r[1] && r[1].openai);
      state.keys = { elevenlabs: !!(k.elevenlabsKey || env.elevenlabs), fish: !!(k.fishKey || env.fish), openai: openai };
      state.chars = (Array.isArray(r[4]) ? r[4] : []).filter(function (c) { return c && c.id; });
      state.loading = false;
      render();
    });
  }

  // ---------- 畫面 ----------
  function sttRoute() {
    var y = Y(), mode = (y && y.mode) || 'auto';
    if (y && y.use && y.use()) return { label: '雲端辨識', cls: 'ok' };
    if (mode === 'cloud') return { label: '雲端（沒有金鑰）', cls: 'bad' };
    if (SR) return { label: '瀏覽器辨識', cls: 'ok' };
    return { label: '不支援', cls: 'bad' };
  }
  function permLabel() {
    if (!window.isSecureContext) return { label: '不是 https', cls: 'bad' };
    return { granted: { label: '已允許', cls: 'ok' }, denied: { label: '被擋住', cls: 'bad' }, prompt: { label: '用時會詢問', cls: 'warn' } }[state.perm] || { label: '用時會詢問', cls: 'warn' };
  }
  function seg(name, items, cur) {
    return '<div class="vseg" role="group" data-seg="' + name + '">' + items.map(function (it) {
      return '<button type="button" data-v="' + esc(it[0]) + '" aria-pressed="' + (it[0] === cur) + '"' + (it[3] ? ' disabled' : '') + '>' + esc(it[1]) + (it[2] ? '<small>' + esc(it[2]) + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function select(name, items, cur) {
    return '<div class="vsel"><select data-sel="' + name + '">' + items.map(function (it) {
      return '<option value="' + esc(it[0]) + '"' + (it[0] === cur ? ' selected' : '') + '>' + esc(it[1]) + '</option>';
    }).join('') + '</select></div>';
  }
  function byeVal() { var v = lsGet('yw_call_bye'); return v === 'off' || v === '7' || v === '15' || v === '30' ? v : ''; }
  function csw(name, label, sub, on) {
    return '<label class="rsw"><span><b>' + esc(label) + '</b><small>' + esc(sub) + '</small></span><input type="checkbox" class="sw" data-csw="' + name + '"' + (on ? ' checked' : '') + '></label>';
  }
  function sec(t, en) { return '<h3 class="sec"><i></i>' + esc(t) + '<em>' + esc(en) + '</em><b></b></h3>'; }
  function avatar(c) {
    var n = String(c.name || '?').trim().slice(0, 1);
    return '<span class="vav">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>';
  }
  function voiceSummary(v) {
    v = v || {};
    var p = PROVIDERS.filter(function (x) { return x.id === (v.provider || 'browser'); })[0] || PROVIDERS[0];
    var bits = [p.label];
    if (p.id === 'browser' && v.browserVoice) bits.push(v.browserVoice);
    if (p.id !== 'browser' && v.voiceId) bits.push(String(v.voiceId).slice(0, 14));
    if (v.language) bits.push(v.language);
    if (v.rate && Math.abs(v.rate - 1) > .01) bits.push('語速 ' + Number(v.rate).toFixed(2));
    var warn = p.key && !state.keys[p.key] ? '（還沒填 ' + p.label + ' 金鑰，會改用瀏覽器朗讀）' : '';
    return bits.join(' · ') + warn;
  }

  function render() {
    var m = $('#main');
    if (state.loading) return;
    var y = Y(), mode = (y && y.mode) || 'auto', route = sttRoute(), perm = permLabel();
    var cloudOk = !!(state.stt && (state.stt.elevenlabs || state.stt.openai));
    var prov = lsGet('yw_asr_provider') || '';
    var h = '';
    h += '<section class="vhero">' +
      '<small>MICROPHONE · SPEECH</small>' +
      '<h2>' + (perm.cls === 'bad' ? '麥克風還不能用' : route.cls === 'bad' ? '辨識還沒準備好' : '可以用聲音說話') + '</h2>' +
      '<p>' + (perm.cls === 'bad' && state.perm === 'denied' ? esc(hint('not-allowed').body) : !window.isSecureContext ? esc(hint('insecure').body) : '聊天的「按住說話」、語音通話都會用這裡的設定。先按「測試麥克風」確認聽得到你。') + '</p>' +
      '<div class="vstat">' +
        '<div><em>麥克風權限</em><b class="' + perm.cls + '">' + esc(perm.label) + '</b></div>' +
        '<div><em>辨識方式</em><b class="' + route.cls + '">' + esc(route.label) + '</b></div>' +
        '<div><em>雲端金鑰</em><b class="' + (cloudOk ? 'ok' : 'warn') + '">' + (cloudOk ? (state.stt.elevenlabs ? 'ElevenLabs' : 'OpenAI') : '未設定') + '</b></div>' +
      '</div></section>';

    h += sec('測試麥克風', 'MIC TEST');
    h += '<div class="gc vtest">' +
      '<div class="vmeter" id="meter" aria-hidden="true">' + new Array(33).join('<i></i>') + '</div>' +
      '<div class="vheard" id="heard" aria-live="polite">' + (state.heard || '<span class="ph">按下面的按鈕，說一句話。</span>') + '</div>' +
      '<div class="row2"><button type="button" class="btn p" data-act="test" id="testBtn">測試麥克風</button></div>' +
    '</div>';

    h += sec('辨識方式', 'RECOGNITION');
    h += '<div class="gc form">' +
      '<label class="fld"><span>用哪一種辨識</span>' + seg('mode', [['auto', '自動', '建議'], ['browser', '瀏覽器', SR ? '免費' : '不支援', !SR], ['cloud', '雲端', cloudOk ? '已設定' : '需要金鑰']], mode) + '</label>' +
      '<label class="fld"><span>雲端服務<em>兩個金鑰都有時優先用哪個</em></span>' + seg('prov', [['', '自動'], ['elevenlabs', 'ElevenLabs', state.stt && state.stt.elevenlabs ? '' : '未設定'], ['openai', 'OpenAI', state.stt && state.stt.openai ? '' : '未設定']], prov) + '</label>' +
      '<label class="fld"><span>辨識語言</span>' + select('asrlang', LANGS, lsGet('yw_asr_lang') || 'zh-TW') + '</label>' +
      '<p class="note">自動：iPhone、加到主畫面的 App、或瀏覽器沒有內建辨識時，若有金鑰就用雲端，其他情況用瀏覽器內建（Chrome 會送到 Google 辨識，Safari 用 Siri 聽寫）。</p>' +
      '<div class="row2"><button type="button" class="btn" data-act="keys">到「AI 與語音」填金鑰</button></div>' +
    '</div>';

    h += sec('通話', 'CALL');
    h += '<div class="gc rset">' +
      csw('fast', '通話低延遲', '回得更快，音色細節少一點', lsGet('yw_call_fast') !== 'off') +
      (state.stt && state.stt.elevenlabs ? csw('kt', 'ElevenLabs 辨識時帶上名字', '名字比較不會聽錯（另外計費）', lsGet('yw_asr_keyterms') === 'on') : '') +
      csw('barge', '開口就能打斷', '你一開口，TA 就停下來聽', lsGet('yw_call_barge') !== 'off') +
      csw('wait', '話沒說完時等我', '你停一下，TA 會等你說完', lsGet('yw_call_wait') !== 'off') +
      csw('hum', '回答慢時先應一聲', '想比較久時，先輕輕嗯一聲', lsGet('yw_call_hum') !== 'off') +
      csw('idle', '安靜時 TA 會自己找話說', '安靜時，偶爾說一兩句', lsGet('yw_call_idle') !== 'off') +
    '</div>';
    h += '<div class="gc form" style="margin-top:10px">' +
      '<label class="fld"><span>找話說的頻率</span>' + seg('pace', [['', '少一點', '建議'], ['more', '多一點']], lsGet('yw_call_idle_pace') === 'more' ? 'more' : '') + '</label>' +
      '<label class="fld"><span>安靜多久後道別</span>' + select('bye', [['7', '7 分鐘'], ['', '10 分鐘'], ['15', '15 分鐘'], ['30', '30 分鐘'], ['off', '不要自動掛斷']], byeVal()) + '</label>' +
      '<p class="note" style="text-wrap:pretty">TA 說完再見的 3 秒內，出聲或點一下就不會掛。</p>' +
      '<p class="note" style="text-wrap:pretty">外放時 TA 常被自己的聲音打斷，可以關掉「開口就能打斷」，點頭像或聲波一樣能打斷。「嗯」只有雲端聲音的角色才有。TA 自己找話說會用到一點 AI 額度，夜裡（23–6 點）更少；你說「等一下」TA 就安靜等。</p>' +
    '</div>';

    h += sec('角色的聲音', 'CHARACTER VOICES');
    if (!state.chars.length) h += '<div class="gc empty">還沒有角色。建立角色後就能在這裡設定 TA 的聲音。</div>';
    else h += '<div class="gc list">' + state.chars.map(function (c) {
      return '<div class="vchar" data-char="' + esc(c.id) + '">' + avatar(c) +
        '<button type="button" class="t" data-act="edit" data-id="' + esc(c.id) + '" style="text-align:left"><b>' + esc(c.name) + '</b><span>' + esc(voiceSummary(c.data && c.data.voice)) + '</span></button>' +
        '<button type="button" class="vplay" data-act="hear" data-id="' + esc(c.id) + '" aria-label="試聽 ' + esc(c.name) + ' 的聲音"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></button></div>';
    }).join('') + '</div>';
    h += '<p class="note">沒有雲端金鑰時一律用這台裝置的瀏覽器朗讀；iPhone、Android、電腦內建的中文聲音不一樣。</p>';
    h += '<div id="ringsec">' + ringHTML() + '</div>';
    m.innerHTML = h;
    if (!state.scrolled && /#ring/.test(location.hash)) {
      state.scrolled = true;
      setTimeout(function () { var r = $('#ring'); if (r) m.scrollTop = Math.max(0, r.offsetTop - 70); }, 60);
    }
  }

  // ---------- 鈴聲 ----------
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
    var h = sec('鈴聲', 'RINGTONES').replace('<h3 class="sec">', '<h3 class="sec" id="ring">');
    if (!R) return h + '<div class="gc empty">鈴聲要在 WARMTH OS 裡設定（從手機的「設定」打開這一頁）。</div>';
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
      sw('dndSilent', '勿擾時段不響', '照「設定 › 主動訊息與來電通知」的勿擾時段；叫你起床的電話照響', st.dndSilent) +
      '<div class="rvol"><span>音量</span><input type="range" min="0" max="100" step="5" data-rvol value="' + Math.round(st.volume * 100) + '" aria-label="鈴聲音量"><output>' + Math.round(st.volume * 100) + '</output></div></div>';

    // 角色專屬
    h += '<h4 class="rsub">角色專屬鈴聲</h4>';
    if (!state.chars.length) h += '<div class="gc empty">還沒有角色。</div>';
    else h += '<div class="gc list">' + state.chars.map(function (c) {
      var cs = st.chars[c.id] || {};
      var t = (cs['in'] || cs.out) ? [cs['in'] ? '來電：' + R.toneName(cs['in']) : '', cs.out ? '回鈴：' + R.toneName(cs.out) : ''].filter(Boolean).join('　') : '跟著預設';
      return '<button type="button" class="vchar rchar" data-rchar="' + esc(c.id) + '">' + avatar(c) + '<span class="t"><b>' + esc(c.name) + '</b><span>' + esc(t) + '</span></span><svg class="rchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
    }).join('') + '</div>';
    h += '<p class="note">iPhone 要先點過一次畫面才響得出來；網頁在背景時不能響鈴。之後做成 App，來電會改用系統的來電畫面。</p>';
    return h;
  }
  function renderRing() { var el = $('#ringsec'); if (el) el.innerHTML = ringHTML(); liveWave(); }
  var liveRaf = 0;
  function liveWave() {
    cancelAnimationFrame(liveRaf);
    if (!ring.pv) return;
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
  function loadCustom() { var R = RG(); if (!R) return; R.custom.list().then(function (l) { ring.custom = l || []; renderRing(); }); }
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
    var h = R.preview(id);
    ring.pv = h ? id : '';
    renderRing();
  }
  function trackSheet() {
    var A = null; try { A = TOP.__ywAudio; } catch (e) { A = null; }
    var list = (A && A.tracks ? A.tracks : []).filter(function (t) { return t.blob; });
    var sh = $('#sheet');
    sh.innerHTML = '<div class="card" role="document"><div class="vhead"><h3 id="vs-title">從歌單挑一首當鈴聲</h3><button type="button" class="x" data-act="rclose" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="vbody">' +
      (list.length ? '<div class="gc list">' + list.map(function (t) { return '<button type="button" class="prow" data-rtrack="' + esc(t.id) + '"><span class="t"><b>' + esc(t.name) + '</b><span class="s">' + esc(t.artist || '') + '</span></span></button>'; }).join('') + '</div>' :
        '<div class="gc empty">歌單裡還沒有存在裝置上的歌。可以先在「一起聽」匯入音檔，或直接上傳音檔當鈴聲。</div>') + '</div></div>';
    openSheetEl();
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
    sh.innerHTML = '<div class="card" role="document"><div class="vhead"><h3 id="vs-title">編輯鈴聲</h3><button type="button" class="rdel" data-act="rdel">刪除</button><button type="button" class="x" data-act="rclose" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="vbody">' +
      '<label class="fld"><span>名稱</span><div class="inp"><input type="text" data-rin="name" maxlength="24" value="' + esc(e.name) + '"></div></label>' +
      '<div class="fld"><span>要響哪一段<em>全長 ' + fmtSec(e.dur) + '，拖曳選取區或兩端的把手</em></span>' +
      '<div class="rwf" role="group" aria-label="鈴聲的波形，拖曳選取要循環的片段"><div class="rpk"></div><div class="rsel" style="left:' + p.l.toFixed(2) + '%;width:' + p.w.toFixed(2) + '%"><b data-h="l" class="rhl"></b><b data-h="r" class="rhr"></b></div></div></div>' +
      '<label class="fld"><span>從第幾秒開始</span><div class="vrange"><input type="range" min="0" max="' + Math.max(0, Math.floor(e.dur - 1)) + '" step="1" data-rin="start" value="' + Math.floor(e.start) + '"><output>' + fmtSec(e.start) + '</output></div></label>' +
      '<label class="fld"><span>循環長度</span><div class="vrange"><input type="range" min="2" max="' + Math.max(2, Math.min(60, Math.floor(e.dur - e.start))) + '" step="1" data-rin="len" value="' + Math.min(Math.round(e.len), Math.max(2, Math.min(60, Math.floor(e.dur - e.start)))) + '"><output>' + Math.round(e.len) + ' 秒</output></div></label>' +
      '</div><div class="vfoot"><button type="button" class="btn" data-act="rtry">試聽</button><button type="button" class="btn p" data-act="rsave">儲存</button></div></div>';
    openSheetEl();
    wireWave();
    var R = RG(); if (R && R.custom.peaks) R.custom.peaks(id, 84).then(drawPeaks).catch(function () { /* 沒有波形也能調 */ });
  }
  function openSheetEl() { var sh = $('#sheet'); sh.hidden = false; sh.classList.add('in'); requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.remove('in'); }); }); }
  function closeSheetEl() { var sh = $('#sheet'); ring.ed = null; sh.classList.add('in'); setTimeout(function () { sh.hidden = true; sh.innerHTML = ''; }, 260); }
  function saveEdit(then) {
    var R = RG(), e = ring.ed; if (!R || !e) return Promise.resolve();
    return R.custom.update(e.id, { name: e.name, start: e.start, len: e.len }).then(function (c) { ring.custom = R.custom.cached; renderRing(); if (then) then(c); }).catch(function (er) { toast(er && er.message || '沒有存成功'); });
  }
  try {
    TOP.addEventListener('yw-ring-change', function () { var R = RG(); if (R) ring.custom = R.custom.cached; var ae = document.activeElement; if (ae && ae.matches && ae.matches('[data-rvol]')) return; renderRing(); });
    var offState = RG() && RG().onState(function (st) { var was = ring.pv; ring.pv = st.kind === 'preview' && (st.playing || st.pending) ? st.tone : ''; if (was !== ring.pv) renderRing(); });
    window.addEventListener('pagehide', function () { if (offState) offState(); var R = RG(); if (R && R.state().kind === 'preview') R.stop(false); });
  } catch (e) { /* 單獨打開時沒有外殼 */ }

  // ---------- 測試麥克風 ----------
  var test = null;
  function meterLoop() {
    if (!test) return;
    var bars = document.querySelectorAll('#meter i'), lv = 0;
    if (test.an) { test.an.getByteTimeDomainData(test.buf); var s = 0; for (var i = 0; i < test.buf.length; i++) { var v = (test.buf[i] - 128) / 128; s += v * v; } lv = Math.sqrt(s / test.buf.length); }
    else if (test.cloud && test.cloud.level) lv = test.cloud.level();
    test.hist.push(lv); if (test.hist.length > bars.length) test.hist.shift();
    for (var j = 0; j < bars.length; j++) { var x = test.hist[j] || 0; bars[j].style.height = Math.max(4, Math.min(46, 4 + x * 260)) + 'px'; }
    test.raf = requestAnimationFrame(meterLoop);
  }
  function heard(html) { state.heard = html; var el = $('#heard'); if (el) el.innerHTML = html; }
  function stopTest(msg) {
    if (!test) return;
    var t = test; test = null;
    cancelAnimationFrame(t.raf); clearTimeout(t.timer); clearTimeout(t.wd);
    try { if (t.rec) { t.rec.onend = null; t.rec.stop(); } } catch (e) { /* 略過 */ }
    try { if (t.stream) t.stream.getTracks().forEach(function (k) { k.stop(); }); } catch (e) { /* 略過 */ }
    try { if (t.ctx) t.ctx.close(); } catch (e) { /* 略過 */ }
    var m = $('#meter'); if (m) m.classList.remove('on');
    var b = $('#testBtn'); if (b) b.textContent = '測試麥克風';
    if (msg) heard(msg);
  }
  function failTest(code) {
    var hh = hint(code);
    stopTest('<b>' + esc(hh.title) + '</b><br><span class="ph">' + esc(hh.body) + '</span>');
    load();
  }
  function startTest() {
    if (test) { stopTest(); return; }
    if (!window.isSecureContext) { failTest('insecure'); return; }
    try { if (TOP.YWAudioUnlock) TOP.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    var y = Y();
    test = { hist: [], text: '' };
    $('#testBtn').textContent = '停止';
    $('#meter').classList.add('on');
    heard('<span class="ph">正在聽…說一句話（最多 8 秒）</span>');
    if (y && y.use && y.use()) {
      // 雲端：錄 5 秒送去辨識
      var me = test;
      me.cloud = y.record();
      me.cloud.ready.then(function () { if (test === me) meterLoop(); }, function (er) { if (test === me) failTest(y.errCode ? y.errCode(er) : 'unknown'); });
      me.timer = setTimeout(function () {
        if (test !== me) return;
        heard('<span class="ph">辨識中…</span>');
        var c = me.cloud; me.cloud = null;
        stopTest();
        c.stop().then(function (t) { heard(t ? esc(t) + '<br><span class="ph">✓ 雲端辨識正常</span>' : '<span class="ph">沒有聽到聲音。請靠近麥克風再試一次。</span>'); }, function (er) { heard('<b>雲端辨識失敗</b><br><span class="ph">' + esc(er && er.message || '連線失敗') + '</span>'); });
      }, 5000);
      return;
    }
    if (!SR) { failTest('unsupported'); return; }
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
      var rec = new SR();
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
        if (code === 'no-speech') { stopTest('<span class="ph">沒有聽到聲音。請靠近麥克風再試一次。</span>'); return; }
        if (code === 'aborted') return;
        failTest(code || 'unknown');
      };
      rec.onend = function () {
        if (test !== me2) return;
        var t = me2.text;
        stopTest(t ? esc(t) + '<br><span class="ph">✓ 瀏覽器辨識正常</span>' : '<span class="ph">沒有聽到聲音。請靠近麥克風再試一次。</span>');
        load();
      };
      try { rec.start(); } catch (e) { failTest('no-start'); }
      me2.timer = setTimeout(function () { if (test === me2) { try { rec.stop(); } catch (e) { stopTest(); } } }, 8000);
    }, function (er) {
      if (test !== me2) return;
      var y2 = Y();
      failTest(y2 && y2.errCode ? y2.errCode(er) : 'not-allowed');
    });
  }

  // ---------- 試聽 ----------
  var playing = null;
  function stopPlay() {
    if (!playing) return;
    try { if (playing.audio) playing.audio.pause(); } catch (e) { /* 略過 */ }
    try { if (playing.url) URL.revokeObjectURL(playing.url); } catch (e) { /* 略過 */ }
    try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    if (playing.btn) playing.btn.classList.remove('on');
    playing = null;
  }
  function voicesFor(lang) {
    if (!window.speechSynthesis) return [];
    var all = window.speechSynthesis.getVoices() || [], pre = String(lang || 'zh').slice(0, 2).toLowerCase();
    var list = all.filter(function (v) { return String(v.lang || '').toLowerCase().indexOf(pre) === 0; });
    return list.length ? list : all;
  }
  function browserSay(text, v, btn) {
    if (!window.speechSynthesis) { toast('這個瀏覽器不能朗讀'); return; }
    var u = new SpeechSynthesisUtterance(text);
    u.lang = v.language || 'zh-TW'; u.rate = v.rate || 1; u.pitch = v.pitch || 1;
    var vv = (window.speechSynthesis.getVoices() || []).filter(function (x) { return x.name === v.browserVoice; })[0];
    if (vv) u.voice = vv;
    else if (!voicesFor(u.lang).some(function (x) { return String(x.lang).toLowerCase().indexOf(String(u.lang).slice(0, 2).toLowerCase()) === 0; })) toast('這台裝置沒有「' + u.lang + '」的朗讀聲音，會用預設聲音');
    var me = { btn: btn };
    stopPlay(); playing = me;
    if (btn) btn.classList.add('on');
    u.onend = u.onerror = function () { if (playing === me) stopPlay(); };
    window.speechSynthesis.speak(u);
  }
  function hear(c, v, text, btn) {
    v = v || (c.data && c.data.voice) || { provider: 'browser' };
    text = text || sampleFor(v.language);
    try { if (TOP.YWAudioUnlock) TOP.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    if (playing && playing.btn === btn) { stopPlay(); return; }
    var p = v.provider || 'browser';
    if (p === 'browser') { browserSay(text, v, btn); return; }
    var pk = PROVIDERS.filter(function (x) { return x.id === p; })[0];
    if (pk && pk.key && !state.keys[pk.key]) { toast('還沒有填 ' + pk.label + ' 的金鑰，先用瀏覽器朗讀'); browserSay(text, v, btn); return; }
    if (p !== 'openai' && !v.voiceId) { toast('請先填 Voice ID'); return; }
    var me = { btn: btn };
    stopPlay(); playing = me;
    if (btn) btn.classList.add('on');
    TOP.fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text, characterId: c.id, voice: v }) }).then(function (res) {
      if (playing !== me) return null;
      if (res.status === 200) return res.blob();
      if (res.status === 204) throw new Error('雲端語音沒有回應（可能是金鑰或 Voice ID 不對）');
      return res.json().then(function (j) { throw new Error(j && j.error || ('HTTP ' + res.status)); }, function () { throw new Error('HTTP ' + res.status); });
    }).then(function (blob) {
      if (!blob || playing !== me) return;
      me.url = URL.createObjectURL(blob);
      me.audio = new Audio(me.url);
      me.audio.onended = me.audio.onerror = function () { if (playing === me) stopPlay(); };
      return me.audio.play().catch(function () { if (playing === me) { stopPlay(); toast('瀏覽器擋住了播放，再按一次試聽'); } });
    }).catch(function (e) {
      if (playing === me) stopPlay();
      toast('試聽失敗：' + (e && e.message ? e.message : '連線失敗'));
    });
  }

  // ---------- 角色聲音編輯 ----------
  var ed = null;
  function charOf(id) { return state.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function openEditor(id) {
    var c = charOf(id); if (!c) return;
    var v = Object.assign({ provider: 'browser', rate: 1, pitch: 1 }, (c.data && c.data.voice) || {});
    ed = { c: c, v: v, sample: sampleFor(v.language) };
    renderEditor();
    var sh = $('#sheet');
    sh.hidden = false; sh.classList.add('in');
    requestAnimationFrame(function () { requestAnimationFrame(function () { sh.classList.remove('in'); }); });
  }
  function closeEditor() {
    stopPlay();
    var sh = $('#sheet');
    sh.classList.add('in');
    setTimeout(function () { sh.hidden = true; sh.innerHTML = ''; ed = null; }, 260);
  }
  function renderEditor() {
    if (!ed) return;
    var v = ed.v, p = v.provider || 'browser';
    var provItems = PROVIDERS.map(function (x) { return [x.id, x.label, x.key && !state.keys[x.key] ? '未設金鑰' : x.sub]; });
    var body = '';
    body += '<label class="fld"><span>聲音來源</span>' + '<div class="vseg" role="group" data-seg="prov2" style="grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-flow:row">' + provItems.map(function (it) {
      return '<button type="button" data-v="' + it[0] + '" aria-pressed="' + (it[0] === p) + '">' + esc(it[1]) + '<small>' + esc(it[2]) + '</small></button>';
    }).join('') + '</div></label>';
    body += '<label class="fld"><span>語言</span>' + select('vlang', VLANGS, v.language || 'zh-TW') + '</label>';
    if (p === 'browser') {
      var vs = voicesFor(v.language || 'zh-TW');
      var items = [['', '自動（這台裝置的預設）']].concat(vs.map(function (x) { return [x.name, x.name + (x.localService ? '' : '（線上）')]; }));
      body += '<label class="fld"><span>瀏覽器聲音<em>' + (vs.length ? '這台裝置有 ' + vs.length + ' 個' : '讀取中…') + '</em></span>' + select('bvoice', items, v.browserVoice || '') + '</label>';
      body += '<label class="fld"><span>音高</span><div class="vrange"><input type="range" min="0.5" max="1.6" step="0.05" data-rng="pitch" value="' + (v.pitch || 1) + '"><output>' + Number(v.pitch || 1).toFixed(2) + '</output></div></label>';
    } else {
      var ph = p === 'openai' ? '例如 alloy、nova、shimmer' : p === 'fish' ? 'Fish Audio 的 reference_id' : 'ElevenLabs 的 Voice ID';
      body += '<label class="fld"><span>' + (p === 'openai' ? '聲音名稱' : 'Voice ID') + '</span><div class="inp"><input type="text" data-in="voiceId" value="' + esc(v.voiceId || '') + '" placeholder="' + esc(ph) + '" autocomplete="off" spellcheck="false"></div></label>';
      if (p === 'elevenlabs') body += '<label class="fld"><span>日文用的 Voice ID<em>選填：句子有假名時改用這個</em></span><div class="inp"><input type="text" data-in="voiceIdJa" value="' + esc(v.voiceIdJa || '') + '" autocomplete="off" spellcheck="false"></div></label>';
      if (p === 'elevenlabs') body += '<label class="fld"><span>模型<em>選填</em></span><div class="inp"><input type="text" data-in="model" list="elModels" value="' + esc(v.model || '') + '" placeholder="留空用預設" autocomplete="off" autocapitalize="off" spellcheck="false"></div>' +
        '<datalist id="elModels">' + EL_MODELS.map(function (m) { return '<option value="' + m[0] + '">' + esc(m[1]) + '</option>'; }).join('') + '</datalist></label>' +
        '<p class="note">' + (elTags(v.model) ? '這個模型聽得懂語氣標記：通話時 TA 會自己寫 [chuckles]、[sighs] 這類標記讓聲音有表情（字幕不會顯示）。它比較慢，通話的等待會變長。'
          : v.model ? '這個模型不認語氣標記，TA 通話時不會寫標記。'
          : '留空：平常用 multilingual v2；開著「通話低延遲」時，通話自動換成反應最快的模型。想讓 TA 的聲音有笑、嘆氣這些表情，填 eleven_v3 這類聽得懂語氣標記的模型（比較慢）。') + '</p>';
      var pk = PROVIDERS.filter(function (x) { return x.id === p; })[0];
      if (pk && pk.key && !state.keys[pk.key]) body += '<p class="note"><b>還沒有填 ' + esc(pk.label) + ' 的金鑰。</b>沒有金鑰時，TA 會改用瀏覽器朗讀。</p>';
    }
    body += '<label class="fld"><span>語速</span><div class="vrange"><input type="range" min="0.7" max="1.3" step="0.05" data-rng="rate" value="' + (v.rate || 1) + '"><output>' + Number(v.rate || 1).toFixed(2) + '</output></div></label>';
    body += '<label class="fld"><span>試聽句子</span><textarea class="vsample" data-in="sample" rows="2">' + esc(ed.sample) + '</textarea></label>';
    body += singBlock();
    $('#sheet').innerHTML = '<div class="card" role="document"><div class="vhead">' + avatar(ed.c) + '<h3 id="vs-title">' + esc(ed.c.name) + ' 的聲音</h3>' +
      '<button type="button" class="x" data-act="close" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<div class="vbody">' + body + '</div>' +
      '<div class="vfoot"><button type="button" class="btn" data-act="try" id="tryBtn">試聽</button><button type="button" class="btn" data-act="sing">請 TA 唱</button><button type="button" class="btn p" data-act="save">儲存</button></div></div>';
  }
  // ---------- 角色的唱歌設定（存在這台裝置，改了就生效；跟「儲存」聲音分開，改了會輕輕顯示「已套用」） ----------
  function YS() { try { return TOP.YWSing && TOP.YWSing.settings ? TOP.YWSing : null; } catch (e) { return null; } }
  function singBlock() {
    var Ys = YS(); if (!Ys || !ed) return '';
    var cfg = Ys.settings(ed.c), v = ed.v, cv = v.provider === 'elevenlabs' && !!v.voiceId, mode = cfg.mode === 'voice' && cv ? 'voice' : 'song', vm = mode === 'voice';
    var sex = cfg.sex || cfg.sexAuto;
    var secs = function (name, list, cur) { return '<div class="vseg" role="group" data-seg="' + name + '">' + list.map(function (x) { return '<button type="button" data-v="' + x + '" aria-pressed="' + (!vm && x === cur) + '"' + (vm ? ' disabled' : '') + '>' + x + ' 秒</button>'; }).join('') + '</div>'; };
    return '<div class="vsing"><h4 class="vsing-h">唱歌<span class="vsing-ok" aria-live="polite"></span></h4>' +
      '<label class="fld"><span>唱歌方式</span><div class="vseg" role="group" data-seg="singmode">' +
      '<button type="button" data-v="song" aria-pressed="' + (mode === 'song') + '">完整歌曲<small>有編曲・AI 歌手</small></button>' +
      '<button type="button" data-v="voice" aria-pressed="' + vm + '"' + (cv ? '' : ' disabled') + '>TA 的聲音清唱<small>實驗</small></button></div></label>' +
      '<p class="note">' + (vm ? '用 TA 自己的 ElevenLabs 聲音清唱一段副歌，一次錄兩版讓你挑（會用掉兩次語音額度）。<b>實驗功能</b>，有時會念出來而不是唱。'
        : 'TA 寫詞，ElevenLabs Music 作曲、編曲，由 AI 歌手演唱——不是 TA 本人的聲音。' + (cv ? '' : '想聽 TA 自己的聲音唱，TA 的聲音要選 ElevenLabs。')) + '</p>' +
      '<div class="vsing-song"' + (vm ? ' data-off="1"' : '') + '>' +
      '<label class="fld"><span>歌手<em>' + (cfg.sex ? '你選的' : cfg.sexKnown ? '照角色的性別' : '角色沒有設定性別，先用女聲') + '</em></span><div class="vseg" role="group" data-seg="singsex">' +
      '<button type="button" data-v="male" aria-pressed="' + (sex === 'male') + '"' + (vm ? ' disabled' : '') + '>男聲</button><button type="button" data-v="female" aria-pressed="' + (sex === 'female') + '"' + (vm ? ' disabled' : '') + '>女聲</button></div></label>' +
      '<label class="fld"><span>歌手描述<em>留空自動</em></span><div class="inp"><input type="text" data-sing="singer" maxlength="80" value="' + esc(cfg.singer) + '" placeholder="' + esc(cfg.singerAuto) + '" autocomplete="off"' + (vm ? ' disabled' : '') + '></div></label>' +
      '<label class="fld"><span>聊天裡的歌長</span>' + secs('singchat', Ys.CHAT_SECS, cfg.chatSec) + '</label>' +
      '<label class="fld"><span>通話中的歌長</span>' + secs('singcall', Ys.CALL_SECS, cfg.callSec) + '</label>' +
      (vm ? '<p class="note">清唱只唱一段副歌，不看歌長與歌手設定；換回「完整歌曲」才會用到。</p>' : '') + '</div>' +
      '<p class="note"><b>額度：</b>作曲要 ElevenLabs 付費方案，每唱一首都會用掉額度（歌越長用越多）；做好的歌存在這台裝置，重聽不用再花。</p></div>';
  }
  /** 唱歌設定改了：標題旁輕輕顯示「已套用」 */
  function singApplied() {
    var n = $('.vsing-ok'); if (!n) return;
    n.textContent = '已套用'; n.classList.add('on');
    clearTimeout(singApplied.t); singApplied.t = setTimeout(function () { var m = $('.vsing-ok'); if (m) m.classList.remove('on'); }, 1600);
  }
  function saveEditor() {
    if (!ed) return;
    var c = ed.c, v = {};
    Object.keys(ed.v).forEach(function (k) { if (ed.v[k] !== '' && ed.v[k] != null) v[k] = ed.v[k]; });
    var btn = $('[data-act="save"]'); if (btn) btn.disabled = true;
    W.api('/api/characters/' + encodeURIComponent(c.id), { method: 'PUT', body: { data: { voice: v } } }).then(function (res) {
      var nc = res && res.id ? res : null;
      c.data = Object.assign({}, c.data || {}, { voice: nc && nc.data && nc.data.voice ? nc.data.voice : v });
      toast('已儲存 ' + c.name + ' 的聲音');
      closeEditor(); render();
    }).catch(function (e) { if (btn) btn.disabled = false; toast('沒有存成功：' + (e && e.message || '請再試一次')); });
  }

  // ---------- 事件 ----------
  document.addEventListener('click', function (e) {
    var r = e.target.closest && e.target.closest('[data-rt],[data-rpick],[data-rpv],[data-redit],[data-ract],[data-rchar],[data-rtrack]');
    if (r) {
      var R = RG(); if (!R) return;
      if (r.hasAttribute('data-rt')) { ring.target = r.getAttribute('data-rt'); renderRing(); return; }
      if (r.hasAttribute('data-rpick')) { pickTone(r.getAttribute('data-rpick')); return; }
      if (r.hasAttribute('data-rpv')) { previewTone(r.getAttribute('data-rpv')); return; }
      if (r.hasAttribute('data-redit')) { editSheet(r.getAttribute('data-redit')); return; }
      if (r.getAttribute('data-ract') === 'tracks') { trackSheet(); return; }
      if (r.hasAttribute('data-rchar')) { try { TOP.YWPhoneAgent.openCharSheet(r.getAttribute('data-rchar')); } catch (er) { toast('請從 WARMTH OS 打開'); } return; }
      if (r.hasAttribute('data-rtrack')) {
        var A = null; try { A = TOP.__ywAudio; } catch (er) { A = null; }
        var tr = A && A.tracks ? A.tracks.filter(function (x) { return x.id === r.getAttribute('data-rtrack'); })[0] : null;
        r.disabled = true;
        R.custom.fromTrack(tr).then(function (c) { ring.custom = R.custom.cached; closeSheetEl(); renderRing(); toast('已加入「' + c.name + '」，點它就能用'); }).catch(function (er) { r.disabled = false; toast(er && er.message || '沒有加成功'); });
        return;
      }
      return;
    }
    var t = e.target.closest && e.target.closest('[data-act],[data-seg] button');
    if (!t) return;
    var seg = t.closest('[data-seg]');
    if (seg && !t.hasAttribute('data-act')) {
      if (t.disabled) return;
      var name = seg.getAttribute('data-seg'), val = t.getAttribute('data-v');
      if (name === 'mode') {
        var y = Y();
        if (y && y.setMode) y.setMode(val); else lsSet('yw_asr_mode', val === 'auto' ? '' : val);
        if (val === 'cloud' && !(state.stt && (state.stt.elevenlabs || state.stt.openai))) toast('雲端辨識需要 ElevenLabs 或 OpenAI 金鑰，沒填的話會沒辦法辨識');
        render(); return;
      }
      if (name === 'prov') { lsSet('yw_asr_provider', val); render(); return; }
      if (name === 'pace') { lsSet('yw_call_idle_pace', val === 'more' ? 'more' : ''); toast(val === 'more' ? '安靜的時候 TA 會多說幾句' : '安靜的時候 TA 只會偶爾開口'); render(); return; }
      if (name === 'prov2' && ed) { ed.v.provider = val; renderEditor(); return; }
      if (/^sing(mode|chat|call|sex)$/.test(name) && ed && YS()) {
        var patch = {}; patch[{ singmode: 'mode', singchat: 'chatSec', singcall: 'callSec', singsex: 'sex' }[name]] = name === 'singchat' || name === 'singcall' ? Number(val) : val;
        var sc = $('.vbody'), top0 = sc ? sc.scrollTop : 0;
        YS().saveSettings(ed.c.id, patch); renderEditor();
        sc = $('.vbody'); if (sc) sc.scrollTop = top0;
        var again = $('[data-seg="' + name + '"] button[data-v="' + val + '"]'); if (again) try { again.focus({ preventScroll: true }); } catch (er) { /* 略過 */ }
        singApplied();
        return;
      }
      return;
    }
    var a = t.getAttribute('data-act');
    if (a === 'back') { if (!$('#sheet').hidden && !ed) { closeSheetEl(); return; } if (ed) closeEditor(); else { stopTest(); stopPlay(); W.back(); } return; }
    if (a === 'rclose') { closeSheetEl(); return; }
    if (a === 'rtry' && ring.ed) { saveEdit(function (c) { previewTone(c.id); }); return; }
    if (a === 'rsave' && ring.ed) { saveEdit(function () { toast('已儲存鈴聲'); closeSheetEl(); }); return; }
    if (a === 'rdel' && ring.ed) {
      var R0 = RG(), id0 = ring.ed.id, nm0 = ring.ed.name;
      if (!window.confirm('要刪除「' + nm0 + '」嗎？正在用它的地方會改回系統鈴聲。')) return;
      R0.custom.remove(id0).then(function () { ring.custom = R0.custom.cached; closeSheetEl(); renderRing(); toast('已刪除「' + nm0 + '」'); });
      return;
    }
    if (a === 'test') { startTest(); return; }
    if (a === 'keys') { W.go('AI.html', t); return; }
    if (a === 'edit') { openEditor(t.getAttribute('data-id')); return; }
    if (a === 'hear') { var c = charOf(t.getAttribute('data-id')); if (c) hear(c, null, null, t); return; }
    if (a === 'close') { closeEditor(); return; }
    if (a === 'try' && ed) { hear(ed.c, ed.v, ed.sample, t); return; }
    if (a === 'save') { saveEditor(); return; }
    if (a === 'sing' && ed) {
      // 唱歌用的是「已儲存」的聲音：有改動就先存再唱
      var Ys = null; try { Ys = TOP.YWSing; } catch (er) { Ys = null; }
      if (!Ys) { toast('唱歌功能要在 WARMTH OS 裡使用'); return; }
      var cid = ed.c.id; stopPlay();
      var cur = JSON.stringify(ed.v), was = JSON.stringify(Object.assign({ provider: 'browser', rate: 1, pitch: 1 }, (ed.c.data && ed.c.data.voice) || {}));
      if (cur !== was) { saveEditor(); setTimeout(function () { Ys.open({ characterId: cid }); }, 500); }
      else { closeEditor(); Ys.open({ characterId: cid }); }
      return;
    }
  });
  document.addEventListener('change', function (e) {
    var s = e.target;
    if (s.matches('[data-csw]')) {
      var ck = s.getAttribute('data-csw');
      if (ck === 'fast') { lsSet('yw_call_fast', s.checked ? '' : 'off'); toast(s.checked ? '通話低延遲已開啟，下一句開始生效' : '通話低延遲已關閉，改用原本的語音模型'); }
      if (ck === 'kt') { lsSet('yw_asr_keyterms', s.checked ? 'on' : ''); toast(s.checked ? '辨識時會帶上角色名字與你的暱稱' : '辨識時不再帶上名字'); }
      if (ck === 'barge') { lsSet('yw_call_barge', s.checked ? '' : 'off'); toast(s.checked ? '通話時開口就能打斷 TA' : '開口不會打斷 TA 了；點一下頭像或聲波可以打斷'); }
      if (ck === 'wait') { lsSet('yw_call_wait', s.checked ? '' : 'off'); toast(s.checked ? '話沒說完時 TA 會等你' : 'TA 不再判斷你說完沒有，停頓就會回答'); }
      if (ck === 'hum') { lsSet('yw_call_hum', s.checked ? '' : 'off'); toast(s.checked ? '回答慢的時候 TA 會先應一聲' : 'TA 不會先應聲了'); }
      if (ck === 'idle') { lsSet('yw_call_idle', s.checked ? '' : 'off'); toast(s.checked ? '安靜的時候 TA 會自己找話說' : '安靜的時候 TA 會安靜陪著，不主動開口'); }
      return;
    }
    if (s.matches('[data-rsw]')) { var R = RG(); if (R) { var o = {}; o[s.getAttribute('data-rsw')] = s.checked; R.save(o); } return; }
    if (s.matches('[data-rfile]')) {
      var R2 = RG(), f = s.files && s.files[0];
      s.value = '';
      if (!R2 || !f) return;
      toast('讀取「' + f.name + '」…');
      R2.custom.add(f).then(function (c) { ring.custom = R2.custom.cached; renderRing(); toast('已加入「' + c.name + '」，點它就能用'); editSheet(c.id); }).catch(function (er) { toast(er && er.message || '沒有加成功'); });
      return;
    }
    if (s.matches('[data-sel="asrlang"]')) { lsSet('yw_asr_lang', s.value); toast('辨識語言：' + s.options[s.selectedIndex].text); return; }
    if (s.matches('[data-sel="bye"]')) { lsSet('yw_call_bye', s.value); toast(s.value === 'off' ? 'TA 不會因為安靜而掛電話' : '安靜 ' + s.options[s.selectedIndex].text + '後，TA 會道別再掛'); return; }
    if (!ed) return;
    if (s.matches('[data-sel="vlang"]')) {
      var old = ed.v.language; ed.v.language = s.value;
      if (ed.sample === sampleFor(old)) ed.sample = sampleFor(s.value);
      ed.v.browserVoice = '';
      renderEditor(); return;
    }
    if (s.matches('[data-sel="bvoice"]')) { ed.v.browserVoice = s.value; return; }
    if (s.matches('[data-in="model"]')) { ed.v.model = s.value.trim(); renderEditor(); return; }   // 改完模型：下面那行說明跟著換
  });
  document.addEventListener('input', function (e) {
    var s = e.target;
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
    if (!ed) return;
    if (s.matches('[data-rng]')) { var k = s.getAttribute('data-rng'); ed.v[k] = Number(s.value); var o = s.parentNode.querySelector('output'); if (o) o.textContent = Number(s.value).toFixed(2); return; }
    if (s.matches('[data-in="sample"]')) { ed.sample = s.value; return; }
    if (s.matches('[data-sing="singer"]')) { if (YS()) { YS().saveSettings(ed.c.id, { singer: s.value.trim().slice(0, 80) }); singApplied(); } return; }
    if (s.matches('[data-in]')) { ed.v[s.getAttribute('data-in')] = s.value.trim(); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (ed) closeEditor(); else if (!$('#sheet').hidden) closeSheetEl(); } });
  // Chrome 第一次讀取時聲音清單是空的，要等 voiceschanged
  if (window.speechSynthesis && window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', function () { if (ed && (ed.v.provider || 'browser') === 'browser') renderEditor(); });
  window.addEventListener('pagehide', function () { stopTest(); stopPlay(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { stopTest(); stopPlay(); } else if (!state.loading) load(); });

  if (!W || !W.api) { $('#main').innerHTML = '<p class="loading">請從 WARMTH OS 的設定打開這一頁</p>'; return; }
  loadCustom();
  load().catch(function () { $('#main').innerHTML = '<div class="gc empty" style="margin-top:90px">讀不到設定。請從 WARMTH OS 的設定打開這一頁。</div>'; });
})();
