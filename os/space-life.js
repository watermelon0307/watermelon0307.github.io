/* WARMTH 3D SPACE · 生命週期與效能管家（第三輪）。
   繪製的停／走由引擎負責（w3d.js：分頁隱藏、捲出畫面、wos:park、被 App 蓋住的 wos:covered 都會自己停），這裡補引擎不管的部分：
   1. 聲音：被蓋住、被收起、分頁在背景 → 整個聲音引擎 suspend（不是只把音量拉到 0）；露出來再恢復。
   2. 被外殼收起來（wos:park）一段時間（中／低畫質 25 秒、高畫質 70 秒）→ 把場景、renderer、聲音整個釋放；wos:unpark 時在夜色遮罩底下重載。
   3. 幀率：操作中、鏡頭在飛、有東西在動（poke）上限 60（120Hz 的 iPad 不會白白跑兩倍）；停手 2.5 秒後 30；彈層開著 24。
      陰影圖不每幀重畫：有東西在動才每幀，閒置每 3 幀一次。
   4. 畫不動就降級（只在畫質＝自動時）：操作中量 90 幀的平均幀時間，超過 24 ms 依序降解析度 0.82 → 0.68 → 降一檔畫質；只降不升，記在這台裝置。 */
const QKEY = 'warmth.3d.quality';

export function createLife({ W3D, stage, store, S, audio, sheetOpen, busy, onRelease, veil, explicitQ }) {
  const now = () => performance.now();
  let covered = document.documentElement.classList.contains('wos-covered'), parked = false, released = false, held = false, holdT = 0, relT = 0, dead = false, ready = false;
  let busyUntil = 0, calmAt = 0, fpsNow = -1;
  const st = { fps: 0, res: 1, steps: 0, auto: false, avg: 0, released: false, shadowSkips: 0 };

  /* ── 1. 聲音跟著看不看得到走 ── */
  const hiddenNow = () => covered || parked || held || released || document.hidden;
  function sync() {
    if (dead) return;
    const a = audio();
    if (hiddenNow()) { a && a.suspend && a.suspend(); } else { a && a.resume && a.resume(); calmAt = now() + 1200; }
  }
  const onCover = () => { covered = true; held = false; clearTimeout(holdT); sync(); };
  const onUncover = () => { covered = false; sync(); if (ready && !released && !parked) stage.start(); };
  /** 從家具開 App：先停下來把 GPU 讓給 App 的開啟動畫；1.5 秒後沒有真的被蓋住（跳轉失敗、沒有外殼）就恢復。 */
  function hold(ms = 1500) {
    if (dead || released) return; held = true; sync(); if (ready) stage.stop();
    clearTimeout(holdT); holdT = setTimeout(() => { held = false; sync(); if (ready && !covered && !parked && !released) stage.start(); }, ms);
  }

  /* ── 2. 收起來太久就釋放 ── */
  const onPark = () => { parked = true; sync(); clearTimeout(relT); relT = setTimeout(release, W3D.Q.tier === 'high' ? 70000 : 25000); };
  const onUnpark = () => {
    clearTimeout(relT); parked = false;
    if (released) { try { veil && veil(); } catch (e) { /* 略過 */ } setTimeout(() => location.reload(), 60); return; }
    sync();
  };
  function release() {
    if (released || dead || !parked) return;
    released = true; st.released = true;
    try { veil && veil(); } catch (e) { /* 略過 */ }
    try { onRelease && onRelease(); } catch (e) { /* 略過 */ }
  }
  const onVis = () => sync();
  const onShow = (e) => { if (e.persisted && (released || stage.disposed)) location.reload(); };   // 單獨開（沒有外殼）時從往返快取回來：場景已經釋放 → 重新載入
  document.addEventListener('wos:covered', onCover); document.addEventListener('wos:uncovered', onUncover);
  window.addEventListener('wos:park', onPark); window.addEventListener('wos:unpark', onUnpark);
  document.addEventListener('visibilitychange', onVis); window.addEventListener('pageshow', onShow);

  /* ── 3. 幀率上限＋陰影節流 ── */
  /** 有東西在動（互動動畫、寵物走動、日夜切換、換樓層）：這段時間維持 60、陰影每幀更新。 */
  function poke(ms = 1200) { const t = now() + ms; if (t > busyUntil) busyUntil = t; }
  const onInput = (e) => { if (e.type === 'pointermove' && !e.buttons) return; calmAt = now() + 2500; };
  const EV = ['pointerdown', 'pointermove', 'wheel', 'keydown'];
  EV.forEach((t) => window.addEventListener(t, onInput, { passive: true, capture: true }));
  function shadowManual() { try { const sm = stage.renderer.shadowMap; sm.autoUpdate = false; sm.needsUpdate = true; } catch (e) { /* 略過 */ } }
  shadowManual();
  const offR = stage.on('renderer', () => shadowManual());
  const offQ = stage.on('quality', () => { shadowManual(); poke(800); });

  /* ── 4. 畫不動就降級 ── */
  const P = (S.perf && typeof S.perf === 'object') ? S.perf : null;
  const devKey = (() => { try { return [navigator.hardwareConcurrency || 0, screen.width, screen.height, Math.round((window.devicePixelRatio || 1) * 100)].join('x'); } catch (e) { return '?'; } })();
  const gov = { on: false, n: 0, sum: 0, wait: 0, steps: 0, res: 1, calm: 0 };
  function setRes(r) { gov.res = r; st.res = r; stage.opts.resolution = r; try { stage.resize(); } catch (e) { /* 略過 */ } }
  /** 只在這一頁把畫質降一檔，不改使用者存的設定（仍然是「自動」）。 */
  function tierDown() {
    const cur = W3D.Q.tier, to = cur === 'high' ? 'mid' : cur === 'mid' ? 'low' : null; if (!to) return false;
    let keep = null; try { keep = localStorage.getItem(QKEY); } catch (e) { /* 略過 */ }
    W3D.quality = to;
    try { if (keep == null) localStorage.removeItem(QKEY); else localStorage.setItem(QKEY, keep); } catch (e) { /* 略過 */ }
    st.auto = true; return true;
  }
  function remember() { S.perf = { dev: devKey, res: gov.res, tier: st.auto ? W3D.Q.tier : null, steps: gov.steps }; store.save(); }
  function govStart() {
    if (explicitQ || W3D.quality !== 'auto') return;
    if (P && P.dev === devKey) {   // 這台裝置上次量過：直接套用
      const rank = { high: 3, mid: 2, low: 1 };
      if (P.tier && rank[P.tier] < rank[W3D.Q.tier]) { while (W3D.Q.tier !== P.tier && tierDown()) { /* 一檔一檔降 */ } }
      if (P.res && P.res < 1) setRes(P.res);
      gov.steps = P.steps || 0; st.steps = gov.steps;
    }
    gov.on = true; gov.n = 0; gov.sum = 0; gov.wait = 45;
  }
  function govTick(dt) {
    if (!gov.on || gov.steps >= 4) return;
    if (dt >= 0.099 || document.hidden) return;                 // 卡頓的那一幀（載入、切分頁）不算
    if (gov.wait > 0) { gov.wait--; return; }
    gov.sum += dt; gov.n++;
    if (gov.n < 90) return;
    const avg = gov.sum / gov.n * 1000; st.avg = +avg.toFixed(1); gov.n = 0; gov.sum = 0;
    if (avg <= 24) { if (++gov.calm >= 3) gov.on = false; return; }     // 連續三段都順 → 不再量
    gov.calm = 0; gov.steps++; st.steps = gov.steps; gov.wait = 60;
    if (gov.steps === 1) setRes(0.82);
    else if (gov.steps === 2) setRes(0.68);
    else if (!tierDown()) gov.on = false;
    remember();
  }

  let frameN = 0;
  const offTick = stage.add((dt) => {
    frameN++;
    const t = now(), rg = stage.rig;
    const moving = t < busyUntil || rg.busy || rg.interacting || (busy && busy());
    if (moving) calmAt = Math.max(calmAt, t + 2500);
    const want = sheetOpen && sheetOpen() && !moving ? 24 : (t < calmAt ? 60 : 30);
    if (want !== fpsNow) { fpsNow = want; stage.fps = want; st.fps = want; }
    const sm = stage.renderer.shadowMap;
    if (sm.enabled) { if (moving || frameN % 3 === 0) sm.needsUpdate = true; else st.shadowSkips++; }
    if (gov.on && want === 60) govTick(dt);
  });

  return {
    state: st, poke, hold, sync,
    /** 場景建好、可以開始畫了。 */
    ready() { ready = true; sync(); },
    /** 開場結束：開始量幀時間。 */
    live() { govStart(); },
    get hidden() { return hiddenNow(); }, get released() { return released; },
    release,
    dispose() {
      dead = true; clearTimeout(holdT); clearTimeout(relT);
      document.removeEventListener('wos:covered', onCover); document.removeEventListener('wos:uncovered', onUncover);
      window.removeEventListener('wos:park', onPark); window.removeEventListener('wos:unpark', onUnpark);
      document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pageshow', onShow);
      EV.forEach((t) => window.removeEventListener(t, onInput, { capture: true }));
      try { offTick(); offR(); offQ(); } catch (e) { /* 略過 */ }
    }
  };
}
