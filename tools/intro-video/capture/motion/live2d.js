/* 餘溫介紹影片 · Live2D 透明底逐格錄製
   跟 tools/live2d/poster.js 同一種掛法（YWLive2D.mount、consent.grant、os/l2d.css），只是開著待機（呼吸、眨眼、視線、頭髮物理）、
   每秒 60 格（maxFps／idleFps 都設 60），並照下面的時間表依序換表情。時間由 recorder.js 的虛擬時鐘推進，所以每一格剛好 1/60 秒。

   node live2d.js <片段名> [--model assets/live2d/songzhiyuan] [--framing half|full|face] [--w 1080] [--h 1620] [--plan main|short|face] [--probe]
   --probe：不錄整段，只在幾個時間點各存一張到 scratchpad 看取景與表情。 */
'use strict';
const fs = require('fs'), path = require('path');
const R = require('./recorder');

const SITE_ROOT = path.resolve(R.ROOT, '..', '..');
const BASE = process.env.CAP_BASE || 'http://127.0.0.1:8765';
const SCRATCH = process.env.CAP_SCRATCH || '/tmp/claude-0/s/240464124309/scratchpad';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);

// 時間表：[秒, 動作]。頭尾都是平常的表情（尾巴留夠時間讓表情、傾身、頭髮回到原位），所以接起來循環不會跳。
const PLANS = {
  main: { seconds: 14, steps: [
    [1.6, (H) => H.setEmotion('happy', { hold: 2500 })],                    // 微笑
    [4.5, (H) => H.setEmotion('shy', { hold: 2300 })],                      // 害羞：別開視線、推一下眼鏡
    [7.2, (H) => H.setEmotion('tease', { hold: 2500 })],                    // 調侃：眼鏡滑到鼻尖、傾身靠過來
    [10.1, (H) => H.nudgeProp('glasses')],                                   // 回到平常，順手扶一下眼鏡
  ] },
  short: { seconds: 8, steps: [
    [1.2, (H) => H.setEmotion('happy', { hold: 2200 })],
    [4.0, (H) => H.setEmotion('shy', { hold: 2000 })],
  ] },
  face: { seconds: 9, steps: [
    [1.2, (H) => H.setEmotion('happy', { hold: 2200 })],
    [3.9, (H) => H.setEmotion('tease', { hold: 2300 })],
    [6.5, (H) => H.nudgeProp('glasses')],
  ] },
  idle: { seconds: 8, steps: [] },
  // 通話那一幕用：前半跟 main 一樣（所以和特寫片段逐格同步），後半接語音（--voice），說話時帶笑、說到「是想我了」傾身靠過來
  call: { seconds: 15, steps: [
    [1.6, (H) => H.setEmotion('happy', { hold: 2500 })],
    [4.5, (H) => H.setEmotion('shy', { hold: 2300 })],
    [7.2, (H) => H.setEmotion('tease', { hold: 1800 })],
    // 下面兩個在有 --voice 時會改成照台詞對齊：一開口就笑、說到「是想我」傾身調侃
    [9.55, (H) => H.setEmotion('happy', { hold: 1700 }), 'voice'],
    [11.5, (H) => H.setEmotion('tease', { hold: 2300 }), 'tease'],
  ] },
};

(async () => {
  const name = process.argv[2];
  if (!name || name.startsWith('--')) { console.log('用法：node live2d.js <片段名> [--model …] [--framing half] [--w 1080] [--h 1620] [--plan main] [--probe]'); process.exit(1); }
  const MODEL = arg('model', 'assets/live2d/songzhiyuan').replace(/\/$/, '');
  const framing = arg('framing', 'half'), W = +arg('w', 1080), HGT = +arg('h', 1620), planName = arg('plan', 'main');
  const plan = PLANS[planName]; if (!plan) throw new Error('沒有這個時間表：' + planName);
  const seconds = +arg('seconds', plan.seconds);
  const profile = JSON.parse(fs.readFileSync(path.join(SITE_ROOT, MODEL, 'profile.json'), 'utf8'));
  const props = {}; Object.keys(profile.props || {}).forEach((k) => { props[k] = 'on'; });   // 配件照預設戴著，不受時段影響

  const html = '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/os/l2d.css"><style>html,body{margin:0;background:transparent;overflow:hidden}#st{position:absolute;left:0;top:0;width:' + W + 'px;height:' + HGT + 'px}</style><div id="st"></div><script src="/os/l2d.js"></script>';
  const rec = await R.open({ width: W, height: HGT, dpr: 1,
    route: (ctx) => ctx.route('**/__seq_l2d.html', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })),
    // 眨眼、視線游移用的亂數固定下來：每次錄出來一樣
    init: () => { let s = 20261205; Math.random = function () { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; } });
  await rec.goto(BASE + '/__seq_l2d.html');
  await rec.page.waitForFunction(() => !!window.YWLive2D, null, { timeout: 30000 }).catch(() => {});
  await rec.page.evaluate(({ dir, file, framing, props }) => {
    YWLive2D.consent.grant();
    window.H = YWLive2D.mount(document.getElementById('st'), {
      stage: { type: 'live2d', model: dir + '/' + file, profile: dir + '/profile.json', poster: dir + '/poster.webp' },
      framing: framing, props: props, quality: 'hi', idle: true, interactive: false, bubbles: false, ui: false, lean: true,
      preserveDrawingBuffer: true, maxDpr: 1, releaseAfterMs: 0, maxFps: 60, idleFps: 60
    });
  }, { dir: MODEL, file: profile.model, framing: /^\[/.test(framing) ? JSON.parse(framing) : framing, props });
  const ok = await rec.pumpUntil(() => window.H && (window.H.state === 'ready' || window.H.state === 'error'), { maxMs: 180000 });
  const st = await rec.page.evaluate(() => ({ state: H.state, reason: H.reason, message: H.message, q: H.quality, canvas: (function () { const c = document.querySelector('.l2d-canvas'); return c ? [c.width, c.height, c.clientWidth, c.clientHeight] : null; })() }));
  console.log('model', ok, JSON.stringify(st));
  if (st.state !== 'ready') throw new Error('模型沒有載入成功：' + st.reason + ' ' + st.message);
  await rec.pump(4000);        // 靜態圖淡出、物理靜下來
  console.log('stats', JSON.stringify(await rec.page.evaluate(() => H.stats())));

  // 語音口型：--voice <json：{ env:[每 1/60 秒的音量 0–1], at }> --voiceAt <片段第幾秒開始說，預設用 json 的 at>。逐格把音量餵給網站自己的 speakLevel（通話用的那條路）
  const voice = arg('voice', '') ? JSON.parse(fs.readFileSync(arg('voice', ''), 'utf8')) : null, v0 = Math.round(+arg('voiceAt', voice && voice.at != null ? voice.at : 0) * 60);
  if (voice) {
    const vs = v0 / 60, k = (voice.text || '').indexOf('是想');
    const teaseAt = vs + (k >= 0 && voice.starts ? voice.starts[k] : 2.06);
    plan.steps = plan.steps.map((st) => st[2] === 'voice' ? [vs + 0.12, st[1]] : st[2] === 'tease' ? [teaseAt, st[1]] : st);
    // 開口前那個調侃不要壓到開口：最晚在開口前 0.3 秒結束
    plan.steps = plan.steps.map((st) => (st[0] === 7.2 ? [7.2, (H) => H.setEmotion('tease', { hold: 1500 })] : st));
    console.log('語音', vs.toFixed(2) + 's 起，' + voice.duration + ' 秒；表情：' + plan.steps.map((x) => x[0].toFixed(2)).join(' '));
  }
  const fire = async (i) => {
    for (const [t, fn] of plan.steps) if (Math.round(t * 60) === i) { await rec.page.evaluate('(' + fn.toString() + ')(window.H)'); }
    if (voice) { const k = i - v0; if (k === 0) await rec.page.evaluate((tx) => window.H.speakStart({ text: tx }), voice.text || ''); if (k >= 0 && k < voice.env.length) await rec.page.evaluate((v) => window.H.speakLevel(v), voice.env[k]); if (k === voice.env.length) await rec.page.evaluate(() => window.H.speakEnd()); }
  };
  if (has('probe')) {
    const dir = path.join(SCRATCH, 'mo'); fs.mkdirSync(dir, { recursive: true });
    await rec.cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const total = Math.round(seconds * 60), t0 = Date.now();
    for (let i = 0; i < total; i++) { await fire(i); await rec.step(1); if (i % 45 === 44) await rec.shot(path.join(dir, name + '-' + String(i + 1).padStart(4, '0') + '.png'), { type: 'png' }); }
    console.log('probe', Math.round((Date.now() - t0) / total) + 'ms/格（不含存圖）');
  } else {
    const n = await rec.record({ name, seconds, alpha: true, type: 'png', onFrame: fire,
      note: (profile.name || '') + ' Live2D（' + framing + ' 取景），透明底；' + planName + ' 時間表：' + plan.steps.map((s) => s[0] + 's ' + String(s[1]).replace(/^\(H\) => H\./, '')).join('、') + '；頭尾都是平常表情，可循環（接點建議疊 6–10 格）' });
    console.log('錄好 ' + name + '：' + n + ' 格');
  }
  await rec.close();
})().catch((e) => { console.error(e); process.exit(1); });
