/* 餘溫智能核心（拾光 AFTERGLOW／雙星 BINARY／失序 CHAOS）的前端：風格調配、狀態動畫與文案、提示音
   - 打到官方的聊天請求（model 是 warmth-afterglow／warmth-binary／warmth-chaos，而且是聊天、群聊這類使用者看得到的對話）：
     1) 把「模型調配台」的設定（運行模式＋八個風格偏好）寫成一段系統提示，插在 App 自己的系統提示後面。
        只用提示詞，不改 temperature（有些推理模型不收 temperature，會直接 400）。
     2) 畫面最上方出現該核心的狀態膠囊：連線中 → 生成中（偵測到 tool_calls 換成「調用工具」）→ 收束；失敗或維護顯示各核心的文案。
     3) 回覆完成時播一聲（Web Audio 合成，不用音檔）：拾光＝風鈴與玻璃共鳴，雙星＝空靈合成器，失序＝電子訊號與低頻。
   - 設定存在這台裝置的 localStorage「warmth.cores.v1」（換裝置不跟著走；可以匯出／匯入 JSON）。
   - window.YWCores：list()、byId(model)、get(key)、set(key, patch)、reset(key)、prefs()、setPrefs(p)、
     promptFor(key)、exportConfig(key)、importConfig(obj)、preview(key)、play(key)、SLIDERS、MODES
   這個檔要排在 yw-official.js 後面（包在它的 fetch 外面）。 */
(function () {
  'use strict';
  if (window.YWCores) return;
  var KEY = 'warmth.cores.v1';

  var CORES = [
    { key: 'afterglow', id: 'warmth-afterglow', name: '餘溫・拾光', short: '拾光', en: 'AFTERGLOW', no: '001', kind: '綜合型智能核心',
      line: 'Every moment leaves a little light.', zh: '從日常交流到細膩敘事，拾起文字與時間中的每一束微光。', c1: '#FFC56B', c2: '#FF9E7A',
      tags: '自然交流・細膩表達・日常對話',
      st: { connect: '正在點亮微光', think: '正在整理思緒', tool: '正在連結生活服務', gen: '正在編織故事', fail: '微光暫時熄滅', back: '微光重新亮起', maint: '拾光正在休整' },
      def: { mode: 'daily', creative: 60, natural: 90, delicate: 85, humor: 50, persona: 90, initiative: 60, detail: 65, logic: 70 } },
    { key: 'binary', id: 'warmth-binary', name: '餘溫・雙星', short: '雙星', en: 'BINARY', no: '002', kind: '多模態探索型智能核心',
      line: 'Two stars. Infinite perspectives.', zh: '跨越文字與圖像的界限，在知識與想像之間探索無限可能。', c1: '#8FC8FF', c2: '#B49CFF',
      tags: '多模態・知識探索・長篇理解',
      st: { connect: '正在建立星際連結', think: '正在演算多重可能', tool: '正在拓展資訊維度', gen: '正在推演世界線', fail: '星際連結中斷', back: '雙星重新同步', maint: '星圖正在更新' },
      def: { mode: 'daily', creative: 55, natural: 75, delicate: 70, humor: 40, persona: 85, initiative: 55, detail: 75, logic: 85 } },
    { key: 'chaos', id: 'warmth-chaos', name: '餘溫・失序', short: '失序', en: 'CHAOS', no: '003', kind: '創意發散型智能核心',
      line: 'Order is only one possibility.', zh: '打破循規蹈矩的創作框架，讓未知成為故事的另一種開始。', c1: '#FF5FD8', c2: '#4FE8FF',
      tags: '創意發散・幽默玩梗・自由劇情',
      st: { connect: '正在同步訊號', think: '正在重組思維', tool: '正在接入工具節點', gen: '正在構建未知分支', fail: '訊號同步失敗', back: '訊號已恢復', maint: '核心正在重構' },
      def: { mode: 'daily', creative: 95, natural: 80, delicate: 80, humor: 95, persona: 85, initiative: 90, detail: 75, logic: 70 } }
  ];
  // 品牌標誌（32×32）：拾光＝圓環裡的四芒星，雙星＝兩條交錯軌道與兩顆四芒星，失序＝虛線圓裡的閃電
  var GLYPH = {
    afterglow: '<circle cx="16" cy="16" r="12.6" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width=".9"/><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width=".8"/>' +
      [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(function (d) { return '<path d="M16 2.2v' + (d % 90 ? 1.6 : 2.4) + '" stroke="currentColor" stroke-opacity=".6" stroke-width=".9" stroke-linecap="round" transform="rotate(' + d + ' 16 16)"/>'; }).join('') +
      '<path d="M16 7.2C16.6 13.4 18.6 15.4 24.8 16 18.6 16.6 16.6 18.6 16 24.8 15.4 18.6 13.4 16.6 7.2 16 13.4 15.4 15.4 13.4 16 7.2z" fill="currentColor"/>',
    binary: '<ellipse cx="16" cy="16" rx="14" ry="6.2" transform="rotate(-28 16 16)" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width=".9"/><ellipse cx="16" cy="16" rx="14" ry="6.2" transform="rotate(28 16 16)" fill="none" stroke="currentColor" stroke-opacity=".4" stroke-width=".9"/>' +
      '<path d="M12.6 7.6C13.1 12 14.4 13.4 18.8 13.9 14.4 14.4 13.1 15.7 12.6 20.2 12.1 15.7 10.8 14.4 6.4 13.9 10.8 13.4 12.1 12 12.6 7.6z" fill="currentColor"/>' +
      '<path d="M20.4 15.6C20.7 18.4 21.5 19.2 24.3 19.5 21.5 19.8 20.7 20.6 20.4 23.4 20.1 20.6 19.3 19.8 16.5 19.5 19.3 19.2 20.1 18.4 20.4 15.6z" fill="currentColor" fill-opacity=".8"/><circle cx="3.6" cy="12" r=".9" fill="currentColor"/><circle cx="28.6" cy="21" r=".9" fill="currentColor"/>',
    chaos: '<circle cx="16" cy="16" r="10.4" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width=".9" stroke-dasharray="2.4 1.8"/><path d="M1.5 11.5h4.5M26 9h4.5M2.5 21h4M25.5 23h4" stroke="currentColor" stroke-opacity=".6" stroke-width="1" stroke-linecap="round"/>' +
      '<path d="M18.4 4 9.6 17.2h6.2l-2.6 10.8 9.6-14h-6.4z" fill="currentColor"/>',
    auto: '<path d="M7 25 21.5 10.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M21.5 10.5l2.2-2.2" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M11 5.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7zM25 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6zM19 3l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z" fill="currentColor"/>'
  };
  var AUTO = { key: 'auto', id: 'warmth-auto', name: '自動選擇', short: '自動', en: 'WARMTH AUTO', tags: '根據對話需求智能分配模型', c1: '#C9D3E8', c2: '#8FA3C8' };
  // 自動選擇：有圖片或長篇資料 → 雙星；在玩梗、整活、開放劇情 → 失序；其他 → 拾光
  var CHAOS_RE = /腦洞|整活|惡搞|玩梗|吐槽|搞笑|亂來|發瘋|抽象|海龜湯|劇本殺|如果.{0,6}會怎樣|meta|分支|即興|沙盒/i;
  // 後端開了哪些核心（GET /llm 的 cores）：還沒讀到就當作都可以；失序要另外設 xAI 金鑰才會開
  var READY = null;
  function useCores(ids) {
    if (Array.isArray(ids) && ids.every(id => typeof id === 'string') &&
        (!READY || READY.length !== ids.length || READY.some((id, i) => ids[i] !== id))) {
      READY = ids.slice();
      emit('yw-cores-change', null);
    }
    return READY && READY.slice();
  }
  function refreshReady() {
    var O = window.YWOfficial;
    if (!O || !O.status) return Promise.resolve(useCores(null));
    return O.status().then(st => useCores(st?.ready ? st.cores : null), () => useCores(null));
  }
  function avail(id) { return id === AUTO.id || !READY || READY.indexOf(id) >= 0; }
  function pickOk(id) { return avail(id) ? id : avail('warmth-afterglow') ? 'warmth-afterglow' : 'warmth-binary'; }
  function route(j) { return pickOk(route0(j)); }
  function route0(j) {
    var msgs = Array.isArray(j.messages) ? j.messages : [], last = '';
    for (var i = msgs.length - 1; i >= 0; i--) if (msgs[i] && msgs[i].role === 'user') { last = msgs[i].content; break; }
    var txt = typeof last === 'string' ? last : Array.isArray(last) ? last.map(function (x) { return x && x.text || ''; }).join(' ') : '';
    if (/"image_url"/.test(JSON.stringify(last)) || txt.length > 600 || /^(group|persona)$/.test(String((j.warmth || {}).k || ''))) return 'warmth-binary';
    if (CHAOS_RE.test(txt)) return 'warmth-chaos';
    return 'warmth-afterglow';
  }
  // 八個風格偏好：[鍵, 名稱, 偏低時怎麼寫, 偏高時怎麼寫]
  var SLIDERS = [
    ['creative', '創意發散', '穩定、照常理回應，少做天馬行空的延伸', '多給意想不到的點子、比喻和轉折'],
    ['natural', '語言自然度', '用字可以書面、正式一點', '像真人說話一樣口語自然，不要像客服或報告'],
    ['delicate', '敘事細膩度', '敘事簡潔，點到為止', '細膩描寫心理、表情、動作與氛圍'],
    ['humor', '幽默程度', '認真回應，不開玩笑', '多一點幽默、吐槽和玩梗（不傷人）'],
    ['persona', '角色設定遵循', '角色設定當參考，語氣可以放鬆一點', '嚴格維持角色的口癖、價值觀與行為習慣，不要 OOC'],
    ['initiative', '劇情主動性', '跟著對方的話題走，不主動推進', '主動推進話題或劇情：丟出新事件、問題或選項'],
    ['detail', '回覆詳細度', '在聊天長度的範圍內偏精簡', '在聊天長度的範圍內盡量完整、多給細節'],
    ['logic', '邏輯嚴謹度', '可以跳躍、感性一點', '前後一致、條理清楚；不確定的事實就說不確定']
  ];
  // 運行模式：[鍵, 名稱, 系統行為]（「自主」「工具」要真的接排程和工具，不是提示詞做得到的，所以不列）
  var MODES = [
    ['daily', '日常', '自然交流，控制回覆長度'],
    ['deep', '深度', '先想清楚再回答，多一點分析與推理'],
    ['immerse', '沉浸', '加強場景、動作、感官與敘事描寫'],
    ['story', '劇情', '追蹤故事節點、伏筆和人物關係，保持前後連貫'],
    ['learn', '學習', '把知識講清楚，適時出題、檢查理解、分析錯在哪裡'],
    ['game', '遊戲', '照遊戲或劇本的規則扮演 NPC，不替玩家做決定'],
    ['precise', '精準', '降低發散，重視事實、格式與準確'],
    ['create', '創意', '增加想像力與敘事變化'],
    ['director', '導演', '掌控多個角色的戲份與場景切換，像導演一樣安排劇情']
  ];
  var PREF0 = { on: true, fx: 'full', sound: true, vol: 0.5, reduce: false };

  function clamp(n) { n = Math.round(Number(n)); return isFinite(n) ? Math.max(0, Math.min(100, n)) : 50; }
  function read() { try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function write(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* 略過 */ } emit('yw-cores-change', null); }
  function emit(n, d) { try { window.dispatchEvent(new CustomEvent(n, { detail: d })); } catch (e) { /* 略過 */ } }
  function core(k) { for (var i = 0; i < CORES.length; i++) if (CORES[i].key === k || CORES[i].id === k) return CORES[i]; return null; }
  function modeOf(k) { for (var i = 0; i < MODES.length; i++) if (MODES[i][0] === k) return MODES[i]; return MODES[0]; }
  function clean(c, v) {
    var out = { mode: modeOf(v && v.mode)[0] };
    SLIDERS.forEach(function (s) { out[s[0]] = clamp(v && v[s[0]] != null ? v[s[0]] : c.def[s[0]]); });
    return out;
  }
  function get(k) { var c = core(k); if (!c) return null; var o = read(); return clean(c, Object.assign({}, c.def, (o.cores || {})[c.key] || {})); }
  function set(k, patch) { var c = core(k); if (!c) return null; var o = read(); o.cores = o.cores || {}; o.cores[c.key] = clean(c, Object.assign({}, get(c.key), patch || {})); write(o); return o.cores[c.key]; }
  function reset(k) { var c = core(k); if (!c) return null; var o = read(); if (o.cores) delete o.cores[c.key]; write(o); return get(c.key); }
  function prefs() {
    var p = Object.assign({}, PREF0, read().prefs || {});
    p.on = p.on !== false; p.sound = p.sound !== false; p.reduce = !!p.reduce;
    p.fx = /^(full|quiet|off)$/.test(p.fx) ? p.fx : 'full'; p.vol = Math.max(0, Math.min(1, Number(p.vol)));
    if (!isFinite(p.vol)) p.vol = PREF0.vol;
    return p;
  }
  function setPrefs(patch) { var o = read(); o.prefs = Object.assign({}, prefs(), patch || {}); write(o); return prefs(); }
  function level(v) { return v <= 20 ? '很低' : v <= 40 ? '偏低' : v <= 60 ? '適中' : v <= 80 ? '偏高' : '很高'; }
  function promptFor(k) {
    var c = core(k); if (!c) return '';
    var v = get(c.key), m = modeOf(v.mode), lines = [];
    SLIDERS.forEach(function (s) { var x = v[s[0]]; if (x > 40 && x <= 60) return; lines.push('・' + s[1] + level(x) + '：' + (x <= 40 ? s[2] : s[3])); });
    return '【風格偏好】使用者在「模型調配台」為' + c.name + '選的寫法。這些只調整語氣和寫法：角色設定、聊天長度、使用者這次的直接要求和安全規則都比這裡優先；回覆裡不要提到這些設定。\n' +
      '・運行模式「' + m[1] + '」：' + m[2] + (lines.length ? '\n' + lines.join('\n') : '');
  }
  function exportConfig(k) {
    var out = { type: 'warmth-model-config', v: 1, at: new Date().toISOString(), cores: {} };
    CORES.forEach(function (c) { if (!k || c.key === k || c.id === k) out.cores[c.key] = get(c.key); });
    return out;
  }
  function importConfig(obj) {
    if (!obj || obj.type !== 'warmth-model-config' || !obj.cores || typeof obj.cores !== 'object') throw new Error('這不是餘溫的模型配置檔');
    var n = 0, o = read(); o.cores = o.cores || {};
    CORES.forEach(function (c) { var v = obj.cores[c.key]; if (v && typeof v === 'object') { o.cores[c.key] = clean(c, Object.assign({}, c.def, v)); n++; } });
    if (!n) throw new Error('檔案裡沒有拾光、雙星或失序的設定');
    write(o); return n;
  }

  // ---------- 提示音（Web Audio 合成） ----------
  var AC = null;
  function ac() {
    try { if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); } if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; }
  }
  function tone(a, out, o) {
    var os = a.createOscillator(), g = a.createGain(), t = a.currentTime + (o.at || 0);
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(o.f, t);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + (o.dur || 1));
    if (o.detune) os.detune.setValueAtTime(o.detune, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.g || 0.2, t + (o.atk || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + (o.dur || 1));
    os.connect(g); g.connect(out); os.start(t); os.stop(t + (o.dur || 1) + 0.05);
  }
  // A short UI cue for text rooms. Share the existing sound controls and
  // iOS user-gesture audio context, without starting a model request.
  function chatCue(kind) {
    if (kind !== 'sent' && kind !== 'received') return;
    var p = prefs();
    if (!p.on || !p.sound || !p.vol || document.hidden) return;
    try { if (window.YWRing && window.YWRing.inDnd && window.YWRing.inDnd()) return; } catch (e) { return; }
    var a = ac();
    if (!a) return;
    var sent = kind === 'sent';
    tone(a, a.destination, { f: sent ? 450 : 720, f2: sent ? 780 : 550, dur: 0.075, g: 0.035 * p.vol });
  }
  function play(k, force) {
    var c = core(k), p = prefs(); if (!c || (!p.sound && !force) || !p.vol) return;
    var a = ac(); if (!a) return;
    var out = a.createGain(); out.gain.value = 0.55 * p.vol; out.connect(a.destination);
    if (c.key === 'afterglow') {
      // 風鈴：幾個高音不同時響、各自衰減；底下一聲玻璃共鳴
      [[1568, 0, 1.6], [2093, 0.07, 1.4], [2637, 0.16, 1.2], [3136, 0.27, 1.0]].forEach(function (x) { tone(a, out, { f: x[0], at: x[1], dur: x[2], g: 0.09 }); tone(a, out, { f: x[0] * 2.76, at: x[1], dur: x[2] * 0.4, g: 0.02 }); });
      tone(a, out, { f: 784, at: 0, dur: 2.2, g: 0.05, atk: 0.04 }); tone(a, out, { f: 786.5, at: 0, dur: 2.2, g: 0.04, atk: 0.04 });
    } else if (c.key === 'binary') {
      // 兩顆星互相環繞：兩個略微失諧的音慢慢浮上來，再一聲共振
      tone(a, out, { f: 523.25, dur: 1.5, g: 0.08, atk: 0.25, type: 'triangle' }); tone(a, out, { f: 523.25, detune: 9, dur: 1.5, g: 0.06, atk: 0.25 });
      tone(a, out, { f: 783.99, at: 0.18, dur: 1.4, g: 0.07, atk: 0.25, type: 'triangle' }); tone(a, out, { f: 783.99, at: 0.18, detune: -8, dur: 1.4, g: 0.05, atk: 0.25 });
      tone(a, out, { f: 1567.98, at: 0.36, dur: 1.1, g: 0.035, atk: 0.12 }); tone(a, out, { f: 1046.5, f2: 1174.66, at: 0.36, dur: 1.2, g: 0.03, atk: 0.2 });
    } else {
      // 訊號擾動：幾個方波短脈衝（音高亂跳）＋低頻合成音
      var fs = [1320, 660, 1980, 990, 1480];
      for (var i = 0; i < 5; i++) tone(a, out, { f: fs[i], at: i * 0.045 + (i % 2 ? 0.01 : 0), dur: 0.05, g: 0.05, atk: 0.002, type: 'square' });
      tone(a, out, { f: 110, f2: 55, at: 0.02, dur: 0.55, g: 0.12, atk: 0.01, type: 'sawtooth' }); tone(a, out, { f: 82, at: 0.02, dur: 0.6, g: 0.1, atk: 0.01 });
      tone(a, out, { f: 2400, f2: 600, at: 0.28, dur: 0.12, g: 0.03, atk: 0.002, type: 'square' });
    }
  }

  // ---------- 狀態膠囊 ----------
  var CSS = '' +
    '.ywc{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:2147483000;transform:translate(-50%,-14px) scale(.92);opacity:0;pointer-events:none;' +
    'display:flex;align-items:center;gap:8px;padding:6px 13px 6px 7px;border-radius:999px;background:rgba(14,12,24,.74);-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3);' +
    'box-shadow:0 10px 30px -12px rgba(0,0,0,.7),inset 0 0 0 1px rgba(255,255,255,.12);color:#fff;font:600 12px/1.2 -apple-system,"PingFang TC","Noto Sans TC",system-ui,sans-serif;letter-spacing:.04em;white-space:nowrap;' +
    'transition:transform .45s cubic-bezier(.2,.9,.25,1.15),opacity .35s,padding .3s}' +
    '.ywc.on{opacity:1;transform:translate(-50%,0) scale(1)}' +
    '.ywc.quiet{padding:6px}.ywc.quiet .ywc-t{display:none}' +
    '.ywc-fx{position:relative;width:24px;height:24px;flex:none}' +
    '.ywc-t{transition:opacity .25s}' +
    '.ywc[data-ph=fail] .ywc-t,.ywc[data-ph=maint] .ywc-t{color:rgba(255,255,255,.72)}' +
    /* 拾光：暖金色光球緩慢呼吸；生成時散發柔和光暈；完成時光點收束 */
    '.ywc[data-core=afterglow] .ywc-t{color:#FFE2B0}' +
    '.ywc-orb{position:absolute;inset:4px;border-radius:50%;background:radial-gradient(circle at 38% 34%,#FFF6DC,#FFC56B 45%,#FF9E7A 80%);box-shadow:0 0 10px 2px rgba(255,197,107,.55);animation:ywc-breathe 2.6s ease-in-out infinite}' +
    '.ywc-halo{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,rgba(255,214,140,.55),rgba(255,197,107,0) 70%);opacity:0;transform:scale(.6)}' +
    '.ywc[data-ph=gen] .ywc-halo,.ywc[data-ph=tool] .ywc-halo,.ywc[data-ph=back] .ywc-halo{animation:ywc-halo 1.6s ease-out infinite}.ywc[data-ph=think] .ywc-orb{animation-duration:3.6s}' +
    '.ywc[data-ph=gen] .ywc-orb{animation-duration:1.6s}' +
    '.ywc[data-ph=done] .ywc-orb{animation:ywc-gather .6s ease-in forwards}' +
    '.ywc[data-core=afterglow][data-ph=fail] .ywc-orb,.ywc[data-core=afterglow][data-ph=maint] .ywc-orb{animation:none;filter:grayscale(.7) brightness(.6);box-shadow:none}' +
    '@keyframes ywc-breathe{0%,100%{transform:scale(.82);opacity:.72}50%{transform:scale(1);opacity:1}}' +
    '@keyframes ywc-halo{0%{opacity:.85;transform:scale(.6)}100%{opacity:0;transform:scale(1.7)}}' +
    '@keyframes ywc-gather{to{transform:scale(.18);opacity:0;box-shadow:0 0 2px 1px rgba(255,197,107,.9)}}' +
    /* 雙星：兩顆星沿共同軌道公轉；思考時軌道變多層；有圖片時展開星圖 */
    '.ywc[data-core=binary] .ywc-t{color:#CFE0FF}' +
    '.ywc-ring{position:absolute;inset:3px;border-radius:50%;border:1px solid rgba(160,200,255,.28);animation:ywc-spin 2.4s linear infinite}' +
    '.ywc-ring b{position:absolute;width:6px;height:6px;border-radius:50%;top:50%;margin-top:-3px;background:#DDEBFF;box-shadow:0 0 6px #8FC8FF}' +
    '.ywc-ring b:first-child{left:-3px}.ywc-ring b:last-child{right:-3px;width:4px;height:4px;margin-top:-2px;right:-2px;background:#D8C9FF;box-shadow:0 0 6px #B49CFF}' +
    '.ywc-ring.r2,.ywc-ring.r3{opacity:0;transition:opacity .4s}.ywc-ring.r2{inset:0;transform:rotate(60deg);animation-duration:3.4s;animation-direction:reverse}.ywc-ring.r3{inset:7px;animation-duration:1.7s}' +
    '.ywc-ring.r2 b,.ywc-ring.r3 b{width:3px;height:3px;margin-top:-1.5px;background:#fff}' +
    '.ywc[data-ph=connect] .ywc-ring.r2,.ywc[data-ph=think] .ywc-ring.r2,.ywc[data-ph=think] .ywc-ring.r3,.ywc[data-ph=tool] .ywc-ring.r2{opacity:1}.ywc[data-ph=think] .ywc-ring{animation-duration:1.6s}' +
    '.ywc-map{position:absolute;inset:-4px;opacity:0;transition:opacity .5s,transform .5s;transform:scale(.6)}' +
    '.ywc-map i{position:absolute;width:2px;height:2px;border-radius:50%;background:#EAF2FF;box-shadow:0 0 4px #8FC8FF;animation:ywc-twinkle 1.8s ease-in-out infinite}' +
    '.ywc.img .ywc-map{opacity:1;transform:scale(1)}' +
    '.ywc[data-core=binary][data-ph=done] .ywc-fx{animation:ywc-gather .6s ease-in forwards}' +
    '.ywc[data-core=binary][data-ph=fail] .ywc-ring,.ywc[data-core=binary][data-ph=maint] .ywc-ring{animation-play-state:paused;opacity:.45}' +
    '@keyframes ywc-spin{to{transform:rotate(360deg)}}' +
    '.ywc-ring.r2{animation-name:ywc-spin2}@keyframes ywc-spin2{from{transform:rotate(60deg)}to{transform:rotate(420deg)}}' +
    '@keyframes ywc-twinkle{0%,100%{opacity:.25}50%{opacity:1}}' +
    /* 失序：不規則的閃電與位移；生成時短暫的數位訊號 */
    '.ywc[data-core=chaos] .ywc-t{color:#F5E8FF;text-shadow:-1px 0 rgba(255,95,216,.7),1px 0 rgba(79,232,255,.7)}' +
    '.ywc-bolt{position:absolute;inset:0;width:24px;height:24px;filter:drop-shadow(-1px 0 #FF5FD8) drop-shadow(1px 0 #4FE8FF);animation:ywc-jit 1.3s steps(1) infinite}' +
    '.ywc-scan{position:absolute;left:-2px;right:-2px;height:2px;top:0;background:linear-gradient(90deg,transparent,#4FE8FF,#FF5FD8,transparent);opacity:0}' +
    '.ywc[data-core=chaos][data-ph=gen] .ywc-scan,.ywc[data-core=chaos][data-ph=tool] .ywc-scan,.ywc[data-core=chaos][data-ph=back] .ywc-scan{animation:ywc-scan .9s steps(6) infinite}.ywc[data-core=chaos][data-ph=think] .ywc-bolt{animation-duration:.7s}' +
    '.ywc[data-core=chaos][data-ph=gen] .ywc-t,.ywc[data-core=chaos][data-ph=tool] .ywc-t{animation:ywc-glt 2.2s steps(1) infinite}' +
    '.ywc[data-core=chaos][data-ph=done] .ywc-fx{animation:ywc-out .35s steps(3) forwards}' +
    '.ywc[data-core=chaos][data-ph=fail] .ywc-bolt,.ywc[data-core=chaos][data-ph=maint] .ywc-bolt{animation:none;opacity:.5;filter:none}' +
    '@keyframes ywc-jit{0%{transform:none}12%{transform:translate(1px,-1px)}14%{transform:translate(-2px,1px) skewX(-8deg)}16%{transform:none}55%{transform:none}57%{transform:translate(2px,0)}59%{transform:translate(-1px,1px);opacity:.6}61%{transform:none;opacity:1}}' +
    '@keyframes ywc-scan{0%{transform:translateY(2px);opacity:.9}100%{transform:translateY(22px);opacity:.2}}' +
    '@keyframes ywc-glt{0%{transform:none}8%{transform:translateX(1px);clip-path:inset(0 0 55% 0)}10%{transform:translateX(-1px);clip-path:none}12%{transform:none}70%{transform:none}72%{transform:skewX(-6deg)}74%{transform:none}}' +
    '@keyframes ywc-out{0%{opacity:1}33%{opacity:.2;transform:translateX(2px)}66%{opacity:.8;transform:translateX(-2px)}100%{opacity:0}}' +
    /* 減少動態效果：只留顏色和文字 */
    '.ywc.calm *,.ywc.calm{animation:none!important;transition:opacity .3s!important}.ywc.calm .ywc-ring.r2,.ywc.calm .ywc-ring.r3{display:none}' +
    '@media (prefers-reduced-motion:reduce){.ywc *,.ywc{animation:none!important}.ywc{transition:opacity .3s!important}}';
  var FX = {
    afterglow: '<i class="ywc-halo"></i><i class="ywc-orb"></i>',
    binary: '<span class="ywc-map">' + [[2, 6], [26, 3], [29, 20], [4, 25], [15, -1], [-1, 15]].map(function (p, i) { return '<i style="left:' + p[0] + 'px;top:' + p[1] + 'px;animation-delay:' + (i * 0.3) + 's"></i>'; }).join('') + '</span><i class="ywc-ring r3"><b></b><b></b></i><i class="ywc-ring r2"><b></b><b></b></i><i class="ywc-ring"><b></b><b></b></i>',
    chaos: '<svg class="ywc-bolt" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.6 2.5 5.8 13.2h5.1l-1.7 8.3 8.9-11.6h-5.3z" fill="#fff"/></svg><i class="ywc-scan"></i>'
  };
  var box = null, runs = [], seq = 0, hideT = 0;
  function ui() {
    if (box) return box;
    if (!document.body) return null;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement('div'); box.className = 'ywc'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
    box.innerHTML = '<span class="ywc-fx" aria-hidden="true"></span><span class="ywc-t"></span>';
    document.body.appendChild(box);
    return box;
  }
  function paint(r) {
    var p = prefs(), b = ui(); if (!b) return;
    clearTimeout(hideT);
    if (!r || p.fx === 'off') { b.classList.remove('on'); return; }
    var c = r.c;
    if (b.getAttribute('data-core') !== c.key) { b.querySelector('.ywc-fx').innerHTML = FX[c.key]; b.setAttribute('data-core', c.key); }
    b.setAttribute('data-ph', r.ph);
    b.classList.toggle('quiet', p.fx === 'quiet' && r.ph !== 'fail' && r.ph !== 'maint');
    b.classList.toggle('calm', !!p.reduce);
    b.classList.toggle('img', !!r.img && c.key === 'binary' && r.ph !== 'done');
    b.querySelector('.ywc-t').textContent = c.st[r.ph === 'done' ? (r.lastPh || 'gen') : r.ph] || '';
    b.classList.add('on');
    if (r.ph === 'done') hideT = setTimeout(function () { b.classList.remove('on'); }, 650);
    else if (r.ph === 'fail' || r.ph === 'maint') hideT = setTimeout(function () { b.classList.remove('on'); }, 2800);
  }
  function top() { for (var i = runs.length - 1; i >= 0; i--) if (!runs[i].over) return runs[i]; return null; }
  function start(c, img) {
    // 上一次失敗正在「等看看會不會自動重試」：重試來了就當沒事，不顯示斷線／重新連上
    if (pend[c.key]) { clearTimeout(pend[c.key]); delete pend[c.key]; }
    var r = { n: ++seq, c: c, ph: 'connect', img: img, over: false, t0: Date.now() };
    runs.push(r); if (runs.length > 12) runs.shift();
    paint(r);
    // 連上了但一直沒有字：在思考（推理模型、或上游比較慢）
    r.thinkT = setTimeout(function () { if (!r.over && r.ph === 'connect') { r.ph = 'think'; if (top() === r) paint(r); } }, 1400);
    function setPh(ph) { if (r.over || r.ph === ph) return; r.ph = ph; r.lastPh = ph; if (top() === r) paint(r); }
    // 保險：兩分鐘還沒收到結尾（例如 App 沒讀完回應）就收起來
    r.guard = setTimeout(function () { fin(r, 'end'); }, 120000);
    return {
      think: function () { if (r.ph === 'connect') setPh('think'); },
      gen: function () {
        if (r.over || r.ph === 'gen' || r.ph === 'tool' || r.ph === 'back') return;
        clearTimeout(r.thinkT);
        // 上一次這個核心失敗過：先說「重新亮起」，一下子再換成生成中
        if (broken[c.key]) { broken[c.key] = 0; setPh('back'); setTimeout(function () { if (r.ph === 'back') setPh('gen'); }, 1300); }
        else setPh('gen');
      },
      tool: function () { setPh('tool'); },
      done: function () { fin(r, 'done'); },
      fail: function (why) { fin(r, why || 'fail'); },
      // 可能會自動重試的失敗（伺服器忙、連線閃斷）：先不顯示斷線，幾秒內沒有重試才顯示
      soft: function (why) { softFail(r, why || 'fail'); },
      end: function () { fin(r, 'end'); }
    };
  }
  var broken = {}, pend = {};
  function softFail(r, how) {
    if (r.over) return; r.over = true; clearTimeout(r.guard); clearTimeout(r.thinkT);
    var k = r.c.key;
    if (pend[k]) clearTimeout(pend[k]);
    pend[k] = setTimeout(function () {
      delete pend[k];
      if (top()) return;
      broken[k] = 1; r.ph = how; paint(r);
    }, 7000);
  }
  function fin(r, how) {
    if (r.over) return; r.over = true; clearTimeout(r.guard); clearTimeout(r.thinkT);
    if (how === 'fail' || how === 'maint') broken[r.c.key] = 1;
    var next = top();
    if (how === 'done') { play(r.c.key); if (!next) { r.ph = 'done'; paint(r); } }
    else if (how === 'fail' || how === 'maint') { r.ph = how; paint(r); }
    else if (!next) paint(null);
    if (next && how !== 'fail' && how !== 'maint') paint(next);
  }
  // 調配台的「試看」：照連線 → 生成 → 完成演一次
  function preview(k) {
    var c = core(k); if (!c) return;
    ac();
    var h = start(c, c.key === 'binary');
    setTimeout(h.gen, 2600); setTimeout(h.done, 4800);
  }

  // ---------- 接在官方的 fetch 外面 ----------
  var TALK_K = /^(chat|pet|poke|group|persona)$/;
  var inner = window.fetch;
  function isOfficialChat(url, init) {
    var O = window.YWOfficial;
    return !!(O && O.is && O.is(url)) && /\/chat\/completions(\?|$)/.test(url) && !!init && typeof init.body === 'string' && init.body.indexOf('"warmth-') >= 0;
  }
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!isOfficialChat(url, init)) return inner.apply(this, arguments);
    var j; try { j = JSON.parse(init.body); } catch (e) { return inner.apply(this, arguments); }
    // 舊版官方預設沒有指定核心。表情包和自動選擇的圖片一樣用雙星，不更改聊天設定。
    if (j && j.model === 'warmth-basic' && j.warmth?.k === 'sticker-name' && avail('warmth-binary')) {
      j.model = 'warmth-binary';
      init = Object.assign({}, init, { body: JSON.stringify(j) });
    } else if (j && j.model === AUTO.id) { j.model = route(j); init = Object.assign({}, init, { body: JSON.stringify(j) }); }
    else if (j && core(j.model) && !avail(j.model)) { j.model = pickOk(j.model); init = Object.assign({}, init, { body: JSON.stringify(j) }); }   // 選的核心還沒開：改用開了的
    var c = j && core(j.model), w = (j && j.warmth) || {};
    if (!(String(w.p || '') === 'chat' || TALK_K.test(String(w.k || '')))) return inner.call(this, input, init);   // 記憶整理這類背景請求：不加風格、不顯示動畫
    // Link has its own room-approved voice. Keep the model route and
    // progress indicator, but never add the private direct-chat style.
    if (!c) return inner.call(this, input, init);
    var p = prefs();
    if (w.k !== 'link' && p.on && Array.isArray(j.messages)) {
      var i = 0; while (i < j.messages.length && j.messages[i] && j.messages[i].role === 'system') i++;
      j.messages.splice(i, 0, { role: 'system', content: promptFor(c.key) });
      init = Object.assign({}, init, { body: JSON.stringify(j) });
    }
    if (p.sound) ac();   // 按下送出的那一刻順便把聲音打開（iOS 要有手勢才能出聲）
    var h = start(c, /"image_url"/.test(init.body));
    return inner.call(window, input, init).then(function (r) {
      if (!r || !r.ok) {
        // 額度、登入、同意這類問題，畫面上已經有自己的提示；這裡只處理服務本身的狀況
        if (r && r.status >= 500) h.soft(r.status === 503 ? 'maint' : 'fail'); else h.end();
        return r;
      }
      if (!r.body || !window.TransformStream || !window.TextDecoder) { h.done(); return r; }
      var dec = new TextDecoder(), tail = '';
      var ts = new TransformStream({
        transform: function (chunk, ctl) {
          ctl.enqueue(chunk);
          var s = '';
          try { s = tail + dec.decode(chunk, { stream: true }); tail = s.slice(-24); } catch (e) { /* 略過 */ }
          if (s.indexOf('"tool_calls"') >= 0) h.tool();
          else if (/"content": ?"[^"]/.test(s) || s.indexOf('data:') < 0) h.gen();   // 有字了（或不是串流，一次回完整 JSON）
          else if (/"reasoning(_content)?": ?"[^"]/.test(s)) h.think();
        },
        flush: function () { h.done(); },
        cancel: function () { h.end(); }   // 讀到一半被停掉（使用者按停止、或卡住自動斷開）：收起動畫（新的瀏覽器才有）
      });
      var out = r.body.pipeThrough(ts);
      return new Response(out, { status: r.status, statusText: r.statusText, headers: r.headers });
    }, function (e) {
      if (e && e.name === 'AbortError') h.end(); else h.soft('fail');
      throw e;
    });
  };

  window.YWCores = {
    list: function () { return CORES.slice(); },
    AUTO: AUTO, glyph: function (k) { return GLYPH[k] || ''; }, route: route, avail: avail, refreshReady: refreshReady,
    byId: function (id) { return core(id); },
    get: get, set: set, reset: reset, prefs: prefs, setPrefs: setPrefs,
    promptFor: promptFor, exportConfig: exportConfig, importConfig: importConfig,
    chatCue: chatCue, preview: preview, play: function (k) { play(k, true); },
    SLIDERS: SLIDERS, MODES: MODES
  };
  // One public check for model and voice availability. A closed sign-in
  // gate does not need a second timer or an independent network request.
  function readReady() { useCores(window.YWOfficial?.readyCores); }
  window.addEventListener('yw-official-models', readReady);
  readReady();
})();
