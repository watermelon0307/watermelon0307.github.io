/* 餘溫 WARMTH · 立繪微動態驅動（window.YWStageDrivers）
   呼吸、眨眼、視線跳動、嘴型、說話狀態、彈簧、表情過場時間、逐字跟聲音出現。
   不碰 DOM、不開 AudioContext、不用 requestAnimationFrame：每個函式都吃「明確的時間」，由呼叫端（視覺小說畫面、
   通話畫面）在自己的那一個幀迴圈裡呼叫。這樣才能照 airi 的規則「動畫只讀一個時鐘」。

   ── 出處與授權 ──
   標了 [airi] 的部分改寫自 moeru-ai/airi（https://github.com/moeru-ai/airi，commit 705f480，0.15.4）：
     packages/stage-ui-live2d/src/stores/motion-control.ts           sampleLive2DBreath、defaultLive2DBreathControlOptions
     packages/stage-ui-live2d/src/composables/live2d/motion-manager.ts useMotionUpdatePluginAutoEyeBlink（forced blink）
     packages/stage-ui-live2d/src/utils/eye-motions.ts                 randomSaccadeInterval
     packages/stage-ui-live2d/src/composables/live2d/motion-control-spring.ts  createLive2DMotionSpring
     packages/model-driver-lipsync/src/shared/wlipsync/vowel-driver.ts  快開慢合的指數平滑、160 ms 靜音判定
     apps/stage-tamagotchi/src/renderer/features/live2d/system-audio-lipsync.ts  嘴型閘門、加強曲線、強制短閉嘴、收嘴平滑
     packages/stage-ui/src/features/motions/live2d/speech-activity.ts  說話狀態的遲滯包絡
     packages/stage-ui-three/src/composables/vrm/expression.ts          各情緒的過場時間、強度上限 0.7
     packages/motion-driver-magic/src/crossfade.ts                       smoothstep 過場
   MIT License，Copyright (c) 2024-PRESENT Neko Ayaka
     Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
     documentation files (the "Software"), to deal in the Software without restriction, including without limitation
     the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
     to permit persons to whom the Software is furnished to do so, subject to the following conditions:
     The above copyright notice and this permission notice shall be included in all copies or substantial portions
     of the Software.
     THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
     THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
     AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
     CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
     DEALINGS IN THE SOFTWARE.
   標了 [餘溫] 的是這次自己加的（連眨、嘴型三格的遲滯、假的說話音量、逐字跟聲音、待機微晃、表情別名）。 */
(function (root) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function clamp01(v) { return clamp(+v || 0, 0, 1); }
  function smoothstep(p) { p = clamp01(p); return p * p * (3 - 2 * p); }                 // [airi] crossfade.ts
  function seeded(seed) {                                                                   // [airi] shared/random.ts（mulberry32）
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0; var v = s;
      v = Math.imul(v ^ (v >>> 15), v | 1);
      v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ───────── 情緒詞彙 ─────────
  // [airi] 九個情緒，所有身體（Live2D、VRM、Spine、MMD、立繪）共用同一組。立繪只有 neutral 是必要的，缺的退回 neutral。
  var EMOTIONS = ['happy', 'sad', 'angry', 'think', 'surprised', 'awkward', 'question', 'curious', 'neutral'];
  // [airi] VRM 各情緒的過場秒數（expression.ts 的 blendDuration）；沒有列的三個用 0.4。
  var BLEND_SEC = { happy: 0.4, sad: 0.4, angry: 0.3, surprised: 0.15, neutral: 0.6, think: 0.5, awkward: 0.4, question: 0.4, curious: 0.4 };
  var INTENSITY_CAP = 0.7;   // [airi] 主要表情壓在 0.7，避免「笑得太用力」（airi issue #590）
  // [餘溫] 中文與餘溫自己的心情詞 → 九個之一。畫師多畫了（例如 shy）就直接用畫的那張，沒有才走別名。
  var ALIAS = {
    '開心': 'happy', '高興': 'happy', '笑': 'happy', smile: 'happy', joy: 'happy', calm: 'neutral', relaxed: 'neutral',
    '難過': 'sad', '傷心': 'sad', hurt: 'sad', miss: 'sad', tired: 'sad', '累': 'sad',
    '生氣': 'angry', anger: 'angry', jealousy: 'angry', '吃醋': 'angry',
    '思考': 'think', '想': 'think', worry: 'think',
    '驚訝': 'surprised', surprise: 'surprised',
    '害羞': 'awkward', shy: 'awkward', '尷尬': 'awkward', blush: 'awkward',
    '疑惑': 'question', '問': 'question',
    '好奇': 'curious', share: 'curious', curious: 'curious',
    '平靜': 'neutral', '平常': 'neutral', neutral: 'neutral'
  };
  /** 把任何心情詞換成「這個角色真的有的那張圖」。available：畫好的表情名稱陣列（一定要有 neutral）。 */
  function resolveEmotion(name, available) {
    var n = String(name || '').trim().toLowerCase(), has = function (k) { return !available || available.indexOf(k) >= 0; };
    if (n && has(n)) return n;                              // 畫師多畫的（shy、pout…）直接用
    var a = ALIAS[n] || ALIAS[String(name || '').trim()];
    if (a && has(a)) return a;
    if (EMOTIONS.indexOf(n) >= 0 && has(n)) return n;
    return 'neutral';
  }

  // ───────── 呼吸 ─────────
  // [airi] sampleLive2DBreath：吸氣與吐氣各半個餘弦，吐完停一下。預設 2 秒一輪（吸 40%）、吐完停 1.2 秒，值 0 到 0.5。
  function breath(opts) {
    opts = opts || {};
    var cycle = clamp(opts.cycleSeconds != null ? opts.cycleSeconds : 2, 0.5, 30);
    var dwell = clamp(opts.exhaleDwellSeconds != null ? opts.exhaleDwellSeconds : 1.2, 0, 30);
    var lo = clamp01(opts.minimum != null ? opts.minimum : 0), hi = Math.max(lo, clamp01(opts.maximum != null ? opts.maximum : 0.5));
    var ratio = clamp(opts.inhaleRatio != null ? opts.inhaleRatio : 0.4, 0.1, 0.9);
    return function sample(elapsedSeconds) {
      var t = isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0, rep = cycle + dwell, inRep = t % rep;
      if (inRep >= cycle) return { value: lo, stage: 'dwell', phase: inRep / rep };
      var p = inRep / cycle;
      if (p < ratio) return { value: lo + (hi - lo) * (1 - Math.cos(Math.PI * p / ratio)) / 2, stage: 'inhale', phase: inRep / rep };
      return { value: lo + (hi - lo) * (1 + Math.cos(Math.PI * (p - ratio) / (1 - ratio))) / 2, stage: 'exhale', phase: inRep / rep };
    };
  }

  // ───────── 眨眼 ─────────
  // [airi] forced blink：等 3～8 秒；閉眼 75 ms（ease-out）；睜眼 150～300 ms（ease-in）。
  // [餘溫] 連眨：睜開後有 doubleChance 的機率在 120～220 ms 後再眨一次；suppress(ms) 讓換表情的那一下不眨。
  function createBlink(opts) {
    opts = opts || {};
    var rand = opts.random || Math.random;
    var minDelay = opts.minDelayMs != null ? opts.minDelayMs : 3000, maxDelay = opts.maxDelayMs != null ? opts.maxDelayMs : 8000;
    var closeMs = opts.closeMs != null ? opts.closeMs : 75, openMin = opts.openMinMs != null ? opts.openMinMs : 150, openMax = opts.openMaxMs != null ? opts.openMaxMs : 300;
    var doubleChance = opts.doubleChance != null ? opts.doubleChance : 0.12;
    var st = { phase: 'idle', p: 0, delay: 0, openMs: 300, quietMs: 0, count: 0 };
    function rest(ms) { st.phase = 'idle'; st.p = 0; st.delay = ms != null ? ms : minDelay + rand() * (maxDelay - minDelay); }
    rest();
    /** 前進 dtMs，回傳眼睛張開的程度（1 張開、0 閉上）。 */
    function step(dtMs) {
      dtMs = clamp(+dtMs || 0, 0, 100);                     // [airi] Pixi 一幀最多算 100 ms；切回分頁時不會一次眨完
      if (st.quietMs > 0) { st.quietMs = Math.max(0, st.quietMs - dtMs); if (st.phase === 'idle') return 1; }
      if (st.phase === 'idle') {
        st.delay = Math.max(0, st.delay - dtMs);
        if (st.delay === 0) { st.phase = 'closing'; st.p = 0; st.count++; }
        return 1;
      }
      if (st.phase === 'closing') {
        st.p = Math.min(1, st.p + dtMs / closeMs);
        var e = 1 - (1 - st.p) * (1 - st.p);                // easeOutQuad
        if (st.p >= 1) { st.phase = 'opening'; st.p = 0; st.openMs = openMin + rand() * (openMax - openMin); }
        return clamp01(1 - e);
      }
      st.p = Math.min(1, st.p + dtMs / st.openMs);
      var v = st.p * st.p;                                   // easeInQuad
      if (st.p >= 1) { if (rand() < doubleChance) rest(120 + rand() * 100); else rest(); }
      return clamp01(v);
    }
    return {
      step: step,
      suppress: function (ms) { st.quietMs = Math.max(st.quietMs, ms || 0); },
      blinkNow: function () { if (st.phase === 'idle') st.delay = 0; },
      reset: function () { rest(); },
      get count() { return st.count; }
    };
  }

  // ───────── 視線跳動 ─────────
  // [airi] randomSaccadeInterval：以 400 ms 為一格的分布，最短 800 ms，最長約 4.8 秒。
  var SACCADE_STEP = 400, SACCADE_P = (function () {
    var p = [[0.075, 800], [0.110, 0], [0.125, 0], [0.140, 0], [0.125, 0], [0.050, 0], [0.040, 0], [0.030, 0], [0.020, 0], [1.000, 0]];
    for (var i = 1; i < p.length; i++) { p[i][0] += p[i - 1][0]; p[i][1] = p[i - 1][1] + SACCADE_STEP; }
    return p;
  })();
  function saccadeIntervalMs(rand) {
    rand = rand || Math.random;
    var r = rand();
    for (var i = 0; i < SACCADE_P.length; i++) if (r <= SACCADE_P[i][0]) return SACCADE_P[i][1] + rand() * SACCADE_STEP;
    return SACCADE_P[SACCADE_P.length - 1][1] + rand() * SACCADE_STEP;
  }
  /** 視線：每隔一段時間挑一個新目標（x −1～1、y −1～0.7，再乘 0.5），往目標靠過去。
      [airi] 原本每幀 lerp 0.3（跟幀率綁在一起）；[餘溫] 改成時間常數 tauMs，60 與 30 fps 看起來一樣。 */
  function createGaze(opts) {
    opts = opts || {};
    var rand = opts.random || Math.random, tau = opts.tauMs || 45, range = opts.range != null ? opts.range : 0.5;
    var cur = { x: 0, y: 0 }, tgt = { x: 0, y: 0 }, wait = saccadeIntervalMs(rand), hold = null;
    return {
      step: function (dtMs) {
        dtMs = clamp(+dtMs || 0, 0, 100);
        wait -= dtMs;
        if (wait <= 0) { wait = saccadeIntervalMs(rand); tgt = hold || { x: (rand() * 2 - 1) * range, y: (rand() * 1.7 - 1) * range }; }
        var a = 1 - Math.exp(-dtMs / tau);
        cur.x += (tgt.x - cur.x) * a; cur.y += (tgt.y - cur.y) * a;
        return { x: cur.x, y: cur.y };
      },
      /** 看著某個點（例如使用者剛點的地方、說話時看鏡頭）；傳 null 恢復游移。 */
      look: function (p) { hold = p ? { x: clamp(p.x, -1, 1), y: clamp(p.y, -1, 1) } : null; if (hold) { tgt = hold; wait = saccadeIntervalMs(rand); } }
    };
  }

  // ───────── 嘴型 ─────────
  /** 從 0～1 的音量算嘴巴張開的程度。
      [airi] system-audio-lipsync.ts 的整形鏈：
        1. 閘門：≥ 0.08 才打開，≤ 0.035 才關上（遲滯，不會在門檻附近抖）
        2. 加強：先扣掉 0.035 再拉回 0～1，^0.72 × 1.65，再過一條 S 曲線（指數 0.85）
        3. 強制短閉嘴：連續張大（≥ 0.72）超過 150～300 ms 就閉 40～100 ms——一直張著嘴看起來像在吼
        4. 快開慢合：張開立刻跟上，合起來用 18 ms 時間常數
      [airi] vowel-driver.ts：160 ms 沒聲音才算安靜（字與字之間的短空檔不閉嘴）。 */
  function createMouth(opts) {
    opts = opts || {};
    var rand = opts.random || Math.random, gain = opts.gain != null ? opts.gain : 1;
    var enter = opts.enter != null ? opts.enter : 0.08, exit = opts.exit != null ? opts.exit : 0.035;
    var closeDelay = opts.randomCloseDelayMs != null ? opts.randomCloseDelayMs : 300, closeProb = opts.randomCloseProbability != null ? opts.randomCloseProbability : 1;
    var silenceHoldMs = opts.silenceHoldMs != null ? opts.silenceHoldMs : 160;
    var gate = false, out = 0, lastMs = 0, highAt = 0, highFor = 0, closedUntil = 0, lastVoiceMs = -1e9, lastRaw = 0;
    function rnd(a, b) { return a + rand() * (b - a); }
    function shape(raw) {
      if (gate) { if (raw <= exit) gate = false; } else if (raw >= enter) gate = true;
      if (!gate) return 0;
      var n = clamp((raw - exit) / (1 - exit), 0, 1), e = clamp(Math.pow(n, 0.72) * 1.65, 0, 1), c = e * 2 - 1;
      return ((c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 0.85) + 1) / 2;
    }
    function sustain(v, now) {
      if (now < closedUntil) return 0;
      if (v < 0.72) { highAt = 0; highFor = 0; return v; }
      if (!highAt) { highAt = now; highFor = rnd(closeDelay / 2, closeDelay); return v; }
      if (now - highAt < highFor) return v;
      if (rand() > closeProb) { highAt = now; highFor = rnd(closeDelay / 2, closeDelay); return v; }
      closedUntil = now + rnd(40, 100); highAt = 0; highFor = 0; return 0;
    }
    function release(target, now) {
      if (!lastMs || target >= out) { out = target; lastMs = now; return out; }
      var a = 1 - Math.exp(-(now - lastMs) / 18);
      out += (target - out) * a; lastMs = now;
      if (out < 0.01) out = target;
      return out;
    }
    return {
      /** level：0～1 的音量；nowMs：這一幀的時間（毫秒，跟音訊時間同一個時鐘最好）。回傳 0～1。 */
      step: function (level, nowMs) {
        var raw = clamp01((+level || 0) * gain);
        if (raw >= enter) lastVoiceMs = nowMs;
        if (raw < enter && nowMs - lastVoiceMs < silenceHoldMs && gate) raw = Math.max(raw, exit + 0.001);   // 短空檔不閉嘴
        lastRaw = raw;
        return release(sustain(shape(raw), nowMs), nowMs);
      },
      reset: function () { gate = false; out = 0; lastMs = 0; highAt = 0; highFor = 0; closedUntil = 0; lastVoiceMs = -1e9; },
      get raw() { return lastRaw; }
    };
  }

  /** [餘溫] 立繪只有三張嘴（閉、半開、開）時挑哪一張：門檻有遲滯，換了以後至少停 holdMs，不會閃。 */
  function createMouthFrames(opts) {
    opts = opts || {};
    var up = opts.up || [0.16, 0.52], down = opts.down || [0.10, 0.42], holdMs = opts.holdMs != null ? opts.holdMs : 70;
    var frame = 0, since = -1e9;
    return function (open, nowMs) {
      var want = frame;
      if (frame === 0) { if (open >= up[1]) want = 2; else if (open >= up[0]) want = 1; }
      else if (frame === 1) { if (open >= up[1]) want = 2; else if (open < down[0]) want = 0; }
      else { if (open < down[0]) want = 0; else if (open < down[1]) want = 1; }
      if (want !== frame && nowMs - since >= holdMs) { frame = want; since = nowMs; }
      return frame;
    };
  }

  /** 讀「每 frameSec 一格的音量包絡」在 tSec 的值（線性內插）。餘溫通話的 envelope() 是 0.04 秒一格。 */
  function envelopeAt(env, tSec, frameSec) {
    if (!env || !env.length || !(tSec >= 0)) return 0;
    var f = tSec / (frameSec || 0.04), i = Math.floor(f);
    if (i >= env.length - 1) return env[env.length - 1] || 0;
    var a = env[i] || 0, b = env[i + 1] || 0;
    return a + (b - a) * (f - i);
  }

  /** [餘溫] 系統朗讀拿不到聲音：照字數造一條假的音量（中文一字一音節，約每秒 4.2 字 × rate；逗號停 0.25 秒、句號停 0.45 秒）。
      回傳 { level(tSec), duration }。有 boundary 事件時，呼叫端可以用 restartAt(charIndex, tSec) 把時間對回去。 */
  function fakeSpeech(text, opts) {
    opts = opts || {};
    var rate = opts.rate || 1, cps = 4.2 * rate, rand = opts.random || seeded(opts.seed || 7), marks = [], t = 0;
    var chars = Array.from ? Array.from(String(text || '')) : String(text || '').split('');
    chars.forEach(function (ch, i) {
      if (/[，、；：,;:]/.test(ch)) { t += 0.25 / rate; return; }
      if (/[。！？!?…\n.]/.test(ch)) { t += 0.45 / rate; return; }
      if (/\s/.test(ch)) { t += 0.08 / rate; return; }
      var d = (/[A-Za-z0-9]/.test(ch) ? 0.09 : 1 / cps) * (0.85 + rand() * 0.3);
      marks.push({ i: i, at: t, d: d, amp: 0.55 + rand() * 0.4 }); t += d;
    });
    var offset = 0;
    return {
      duration: t,
      level: function (tSec) {
        var x = tSec - offset;
        for (var k = 0; k < marks.length; k++) {
          var m = marks[k];
          if (x < m.at) return 0;
          if (x < m.at + m.d) { var p = (x - m.at) / m.d; return m.amp * Math.sin(Math.PI * Math.min(1, p / 0.8)); }   // 每個音節開一次、尾巴先閉
        }
        return 0;
      },
      restartAt: function (charIndex, tSec) { for (var k = 0; k < marks.length; k++) if (marks[k].i >= charIndex) { offset = tSec - marks[k].at; return; } },
      marks: marks
    };
  }

  /** [餘溫] 對話框逐字跟著聲音出現：把每個字排到「有聲音的時間」上（安靜的地方不前進），標點跟著前一個字。
      env：音量包絡；回傳每個字出現的秒數（遞增，不超過音檔長度）。沒有包絡時平均分配。 */
  function revealPlan(text, env, opts) {
    opts = opts || {};
    var frame = opts.frameSec || 0.04, floor = opts.floor != null ? opts.floor : 0.06;
    var chars = Array.from ? Array.from(String(text || '')) : String(text || '').split('');
    var spoken = chars.map(function (c) { return !/[\s，。、；：！？…,.!?;:「」『』（）()"'“”—\-~～]/.test(c); });
    var n = spoken.filter(Boolean).length, times = new Array(chars.length);
    if (!n) { for (var z = 0; z < chars.length; z++) times[z] = 0; return times; }
    var dur = env && env.length ? env.length * frame : (opts.duration || n / 4.2);
    var cum = [0], total = 0;
    if (env && env.length) for (var i = 0; i < env.length; i++) { total += env[i] > floor ? 1 : 0; cum.push(total); }
    function timeAtVoiced(q) {                       // 第 q（0～total）格「有聲音」的時間
      if (!env || !env.length || !total) return dur * (total ? q / total : q);
      var lo = 0, hi = cum.length - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (cum[mid] < q) lo = mid + 1; else hi = mid; }
      return Math.min(dur, lo * frame);
    }
    var k = 0, last = 0;
    for (var j = 0; j < chars.length; j++) {
      if (spoken[j]) { var q = total ? (k + 0.15) / n * total : (k + 0.15) / n; last = Math.max(last, env && env.length && total ? timeAtVoiced(q) : dur * q); k++; }
      times[j] = last;
    }
    return times;
  }

  // ───────── 說話狀態 ─────────
  // [airi] speech-activity.ts：快升（150 ms）慢降（900 ms）的包絡；過 0.45 進入「說話」，掉到 0.3 才回「待機」。
  // 一個 50 ms 的雜音進不去；字與字之間的空檔不會掉出來；真的停了約 0.7 秒才回待機。
  function createSpeaking(opts) {
    opts = opts || {};
    var attack = opts.attackMs || 150, rel = opts.releaseMs || 900, enter = opts.enterLevel != null ? opts.enterLevel : 0.45, exit = opts.exitLevel != null ? opts.exitLevel : 0.3;
    var act = 'idle', env = 0, last;
    return {
      update: function (level, atMs) {
        var dt = last === undefined ? 0 : Math.max(0, atMs - last); last = atMs;
        var tc = level > env ? attack : rel;
        env += (level - env) * (1 - Math.exp(-dt / tc)); if (env < 0.001) env = 0;
        var next = act === 'idle' ? (env >= enter ? 'speaking' : 'idle') : (env <= exit ? 'idle' : 'speaking');
        if (next !== act) { act = next; if (opts.onChange) opts.onChange(next); }
        return env;
      },
      get state() { return act; }, get envelope() { return env; }
    };
  }

  // ───────── 彈簧 ─────────
  // [airi] motion-control-spring.ts：follow 讓它更緊，inertia 讓它更重、更會晃過頭。dt 上限 50 ms，切成 1/120 秒的小步。
  // 停穩了（位置與速度都 < 0.001）就回報 settled，呼叫端可以不再重畫。
  function createSpring(opts) {
    opts = opts || {};
    var follow = opts.follow != null ? opts.follow : 1, inertia = opts.inertia != null ? opts.inertia : 0.6;
    var k = 30 + follow * 190, m = 0.75 + inertia * 2.25, zeta = 1 - inertia * 0.75, c = 2 * zeta * Math.sqrt(k * m);
    var x = opts.initial || 0, v = 0;
    return {
      step: function (target, dtSec) {
        var dt = clamp(+dtSec || 0, 0, 0.05), n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
        for (var i = 0; i < n; i++) { var a = (k * (target - x) - c * v) / m; v += a * h; x += v * h; }
        var settled = Math.abs(target - x) < 0.001 && Math.abs(v) < 0.001;
        if (settled) { x = target; v = 0; }
        return { value: x, velocity: v, settled: settled };
      },
      get value() { return x; }
    };
  }

  // ───────── 待機微晃 ─────────
  /** [餘溫] 單張立繪的待機晃動：三個互不成倍數的週期疊起來，永遠不會剛好重複。說話時晃大一點（airi 的說話動作每幀約是待機的 3 倍，
      這裡保守用 1.8 倍），用 smoothstep 在 1.6 秒內進入、3 秒內退回（[airi] use-live2d-stage-motion-magic.ts 的過場時間）。
      回傳 { x, y, rot }：x、y 是畫面高度的比例（建議乘 0.004～0.008），rot 是度數。 */
  function createSway(opts) {
    opts = opts || {};
    var rand = seeded(opts.seed || 11), ph = [rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28, rand() * 6.28];
    var level = 0, from = 0, to = 0, t0 = 0, dur = 1;
    function base(t) {
      return {
        x: Math.sin(t * 2 * Math.PI / 7.3 + ph[0]) * 0.6 + Math.sin(t * 2 * Math.PI / 3.1 + ph[1]) * 0.25,
        y: Math.sin(t * 2 * Math.PI / 5.7 + ph[2]) * 0.5,
        rot: Math.sin(t * 2 * Math.PI / 9.1 + ph[3]) * 0.5 + Math.sin(t * 2 * Math.PI / 4.3 + ph[4]) * 0.2
      };
    }
    return {
      speaking: function (on, tSec) { from = level; to = on ? 1 : 0; t0 = tSec; dur = on ? 1.6 : 3; },
      sample: function (tSec) {
        level = from + (to - from) * smoothstep((tSec - t0) / dur);
        var g = 1 + 0.8 * level, b = base(tSec);
        return { x: b.x * g, y: b.y * g, rot: b.rot * g, speaking: level };
      }
    };
  }

  // ───────── 表情標記 ─────────
  /** 把回覆切成「表情 + 這一段話」。認得兩種寫法：
        餘溫的控制標記  [[表情 happy]]、[[face:surprised]]（餘溫的字幕清理 YWTurn.caption 本來就會拿掉 [[…]]）
        airi 的 ACT 標記 <|ACT {"emotion":"happy"}|>、<|ACT {"emotion":{"name":"sad","intensity":0.6}}|>
      回傳 [{ emotion, intensity, text }]；第一段沒有標記時 emotion 是 null（沿用目前的表情）。 */
  function splitByFace(text) {
    var re = /\[\[\s*(?:表情|face)\s*[:：\s]\s*([^\]\s]+)\s*\]\]|<\|ACT\s+(\{[\s\S]*?\})\s*\|>/g, out = [], cur = { emotion: null, intensity: 1, text: '' }, last = 0, m;
    text = String(text || '');
    while ((m = re.exec(text))) {
      cur.text += text.slice(last, m.index); last = re.lastIndex;
      var name = m[1] || null, k = 1;
      if (!name && m[2]) { try { var j = JSON.parse(m[2]), e = j && j.emotion; if (typeof e === 'string') name = e; else if (e && typeof e === 'object') { name = e.name; if (isFinite(e.intensity)) k = clamp01(e.intensity); } } catch (err) { name = null; } }
      if (!name) continue;
      if (cur.text.trim() || cur.emotion !== null) out.push(cur);
      cur = { emotion: String(name), intensity: k, text: '' };
    }
    cur.text += text.slice(last);
    if (cur.text.trim() || cur.emotion !== null) out.push(cur);
    out.forEach(function (s) { s.text = s.text.replace(/<\|DELAY\s+[\d.]+\s*\|>/g, '').trim(); });
    return out;
  }

  var api = {
    version: '0.1.0',
    EMOTIONS: EMOTIONS, BLEND_SEC: BLEND_SEC, INTENSITY_CAP: INTENSITY_CAP,
    resolveEmotion: resolveEmotion, blendSeconds: function (name) { return BLEND_SEC[name] != null ? BLEND_SEC[name] : 0.4; },
    breath: breath, createBlink: createBlink, saccadeIntervalMs: saccadeIntervalMs, createGaze: createGaze,
    createMouth: createMouth, createMouthFrames: createMouthFrames, envelopeAt: envelopeAt, fakeSpeech: fakeSpeech, revealPlan: revealPlan,
    createSpeaking: createSpeaking, createSpring: createSpring, createSway: createSway, splitByFace: splitByFace,
    smoothstep: smoothstep, seeded: seeded
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.YWStageDrivers = api;
})(typeof window !== 'undefined' ? window : this);
