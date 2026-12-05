/* 驗證逐格錄製器：自寫測試頁（CSS 動畫＋rAF 動畫＋setTimeout/Interval＋transition，最上層與 iframe 各一份），
   錄 120 格後比對各動畫的位置與理論值，並確認 transitionend / animationend 有觸發。
   node test-recorder.js */
'use strict';
const R = require('./recorder');

const INNER = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;background:#101826;color:#cfe;font:12px monospace}
.b{position:absolute;left:0;width:30px;height:30px;border-radius:6px}
#css{top:10px;background:#aec8f5;animation:mv 4s linear infinite}
#once{top:50px;background:#f5aec8;animation:mv 1s linear 1 forwards}
#raf{top:90px;background:#cdb58a}
#tr{top:130px;background:#8ad0a0;transition:transform 1s linear}
#tr.go{transform:translateX(400px)}
#ps{top:170px;background:#fff;animation:mv 4s linear infinite;animation-play-state:paused}
#ps.run{animation-play-state:running}
@keyframes mv{from{transform:translateX(0)}to{transform:translateX(600px)}}
</style>
<div class="b" id="css"></div><div class="b" id="once"></div><div class="b" id="raf"></div><div class="b" id="tr"></div><div class="b" id="ps"></div>
<svg width="200" height="20" style="position:absolute;top:210px;left:0"><rect id="smil" x="0" y="0" width="10" height="10" fill="#f80"><animate attributeName="x" from="0" to="100" dur="4s" repeatCount="indefinite"/></rect></svg>
<script>
window.T = { timeout: 0, interval: 0, trEnd: 0, animEnd: 0, rafCalls: 0, dateStart: Date.now(), perfStart: performance.now() };
var raf = document.getElementById('raf'), t0 = performance.now();
(function loop(ts){ T.rafCalls++; raf.style.transform = 'translateX(' + ((performance.now() - t0) * 0.1) + 'px)'; requestAnimationFrame(loop); })();
setTimeout(function(){ T.timeout = performance.now(); }, 1000);
setInterval(function(){ T.interval++; }, 100);
setTimeout(function(){ document.getElementById('tr').classList.add('go'); }, 500);
setTimeout(function(){ document.getElementById('ps').classList.add('run'); }, 1000);
document.getElementById('tr').addEventListener('transitionend', function(){ T.trEnd = performance.now(); });
document.getElementById('once').addEventListener('animationend', function(){ T.animEnd = performance.now(); });
T.tu = 0; T.aplay = 0; var au = new Audio('/intro/christmas.mp3'); window.au = au; au.addEventListener('timeupdate', function(){ T.tu++; }); au.addEventListener('playing', function(){ T.aplay++; });
setTimeout(function(){ au.play(); }, 500);
window.measure = function(){
  function x(id){ return new DOMMatrix(getComputedStyle(document.getElementById(id)).transform).m41; }
  return { css: x('css'), once: x('once'), raf: x('raf'), tr: x('tr'), ps: x('ps'), smil: document.getElementById('smil').x.animVal.value,
    audio: au.currentTime, apaused: au.paused, tu: T.tu, aplay: T.aplay, timeout: T.timeout, interval: T.interval, trEnd: T.trEnd, animEnd: T.animEnd, rafCalls: T.rafCalls, dDate: Date.now() - T.dateStart, dPerf: performance.now() - T.perfStart };
};
</script>`;
const OUTER = INNER + `<iframe id="fr" src="/__vt_inner.html" style="position:absolute;left:0;top:260px;width:800px;height:240px;border:0"></iframe>`;

(async () => {
  const rec = await R.open({ width: 800, height: 520, dpr: 1, quiet: true, route: async (ctx) => {
    await ctx.route('**/__vt_outer.html', (r) => r.fulfill({ contentType: 'text/html', body: OUTER }));
    await ctx.route('**/__vt_inner.html', (r) => r.fulfill({ contentType: 'text/html', body: INNER }));
  } });
  await rec.goto('http://127.0.0.1:8765/__vt_outer.html');
  await rec.page.waitForLoadState('load');
  // 等 iframe 也載入（真實時間等待；虛擬時間不動）
  for (let i = 0; i < 50 && !rec.frameByUrl(/__vt_inner/); i++) await R.sleep(100);
  const inner = rec.frameByUrl(/__vt_inner/);
  await inner.waitForLoadState('load');
  const m0 = { top: await rec.page.evaluate(() => measure()), frame: await inner.evaluate(() => measure()) };

  const snaps = {};
  await rec.record({ name: '_test', frames: 120, onFrame: async (i) => { if (i === 60) snaps.f60 = { top: await rec.page.evaluate(() => measure()), frame: await inner.evaluate(() => measure()) }; }, note: '錄製器自我測試' });
  snaps.f120 = { top: await rec.page.evaluate(() => measure()), frame: await inner.evaluate(() => measure()) };

  // 理論值（毫秒 t 時）：css = (t%4000)/4000*600；once = min(t,1000)/1000*600；raf = t*0.1；tr = clamp((t-500)/1000)*400；ps = max(0,t-1000)/4000*600；smil = (t%4000)/4000*100
  const expect = (t) => ({ css: (t % 4000) / 4000 * 600, once: Math.min(t, 1000) / 1000 * 600, raf: t * 0.1, tr: Math.max(0, Math.min(1, (t - 500) / 1000)) * 400, ps: Math.max(0, t - 1000) / 4000 * 600, smil: (t % 4000) / 4000 * 100 });
  let bad = 0;
  const tol = { css: 3, once: 10.5, raf: 1.8, tr: 7, ps: 3, smil: 1 };   // 容許一格以內的相位差（動畫在被看見的那格才開始計時）
  for (const [label, t] of [['f60', 1000], ['f120', 2000]]) {
    const e = expect(t);
    for (const where of ['top', 'frame']) {
      const m = snaps[label][where];
      const row = Object.keys(e).map((k) => { const d = Math.abs(m[k] - e[k]); const ok = d <= tol[k]; if (!ok) bad++; return k + '=' + m[k].toFixed(1) + '/' + e[k].toFixed(1) + (ok ? '' : ' ✗'); }).join('  ');
      console.log(label + ' ' + where.padEnd(5) + ' ' + row);
    }
  }
  for (const where of ['top', 'frame']) {
    const m = snaps.f120[where];
    const checks = { 'setTimeout(1000) 在 1000ms 觸發': Math.abs(m.timeout - 1000) < 1, 'setInterval(100)×20': m.interval === 20, 'transitionend 觸發（≈1500ms）': m.trEnd > 1480 && m.trEnd < 1540, 'animationend 觸發（≈1000ms）': m.animEnd > 980 && m.animEnd < 1040, 'rAF 每格一次': m.rafCalls - m0[where].rafCalls === 120, 'Date 前進 2000ms': Math.abs(m.dDate - 2000) < 1, '音訊照虛擬時間播（500ms 起播 → 1.5s）': Math.abs(m.audio - 1.5) < 0.02 && !m.apaused && m.aplay === 1 && m.tu >= 5 && m.tu <= 8, 'performance.now 前進 2000ms': Math.abs(m.dPerf - 2000) < 1 };
    for (const k of Object.keys(checks)) { if (!checks[k]) bad++; console.log((checks[k] ? '  ✓ ' : '  ✗ ') + where + '：' + k + (checks[k] ? '' : '  → ' + JSON.stringify(m))); }
  }
  console.log('stats', JSON.stringify(await rec.stats()));
  await rec.close();
  // 測試用的序列不留在 public/cap 與清單裡
  try { const fs = require('fs'), path = require('path'); fs.rmSync(path.join(R.SEQ, '_test'), { recursive: true, force: true }); const mf = path.join(R.ROOT, 'public', 'cap', 'seq.json'); fs.writeFileSync(mf, JSON.stringify(JSON.parse(fs.readFileSync(mf, 'utf8')).filter((x) => x.name !== '_test'), null, 2) + '\n'); } catch (e) { /* 略過 */ }
  console.log(bad ? '失敗 ' + bad + ' 項' : '全部通過');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
