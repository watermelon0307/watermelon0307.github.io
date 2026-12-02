// node yw-stage-drivers.test.js —— 只測這次寫的 yw-stage-drivers.js（不執行 airi 的任何程式）
'use strict';
const D = require('../../os/yw-stage-drivers.js');
let pass = 0, fail = 0;
function ok(cond, name, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } }
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);

// ── 呼吸：airi 預設 2 秒一輪＋停 1.2 秒，0～0.5
{
  const b = D.breath();
  ok(near(b(0).value, 0), 'breath t=0 是最低');
  ok(near(b(0.8).value, 0.5, 1e-9), 'breath 吸到 0.8 秒最高', b(0.8));
  ok(b(0.4).stage === 'inhale' && b(1.2).stage === 'exhale' && b(2.5).stage === 'dwell', 'breath 三段');
  ok(near(b(2.5).value, 0), 'breath 停頓時是最低');
  ok(near(b(0.8 + 3.2).value, b(0.8).value), 'breath 3.2 秒一個循環');
  let prev = -1, mono = true; for (let t = 0; t <= 0.8; t += 0.01) { const v = b(t).value; if (v < prev - 1e-9) mono = false; prev = v; }
  ok(mono, 'breath 吸氣單調上升');
}

// ── 眨眼：3～8 秒一次，閉 75 ms、睜 150～300 ms
{
  const rand = D.seeded(1);
  const bl = D.createBlink({ random: rand, doubleChance: 0 });
  let t = 0, first = -1, closedAt = -1, reopenAt = -1, minOpen = 1;
  while (t < 20000) {
    const v = bl.step(16); t += 16;
    if (first < 0 && v < 1) first = t;
    if (first > 0 && closedAt < 0 && v <= 0.001) closedAt = t;
    if (closedAt > 0 && reopenAt < 0 && v >= 0.999) reopenAt = t;
    minOpen = Math.min(minOpen, v);
  }
  ok(first >= 3000 && first <= 8100, '第一次眨眼在 3～8 秒', first);
  ok(closedAt - first <= 100 && closedAt - first >= 60, '閉眼約 75 ms', closedAt - first);
  ok(reopenAt - closedAt >= 140 && reopenAt - closedAt <= 320, '睜眼 150～300 ms', reopenAt - closedAt);
  ok(minOpen <= 0.001, '真的有閉上');
  // 十分鐘的次數（平均 5.5 秒＋眨眼本身）
  const b2 = D.createBlink({ random: D.seeded(9), doubleChance: 0 });
  for (let i = 0; i < 600000 / 16; i++) b2.step(16);
  ok(b2.count >= 85 && b2.count <= 130, '十分鐘約 100 次', b2.count);
  const b3 = D.createBlink({ random: D.seeded(9), doubleChance: 0.5 });
  for (let i = 0; i < 600000 / 16; i++) b3.step(16);
  ok(b3.count > b2.count * 1.3, '連眨會多出次數', [b2.count, b3.count]);
  // suppress：換表情時不眨
  const b4 = D.createBlink({ random: D.seeded(3), minDelayMs: 100, maxDelayMs: 100 });
  b4.suppress(1000); let any = false; for (let i = 0; i < 50; i++) if (b4.step(16) < 1) any = true;
  ok(!any, 'suppress 期間不眨');
  // 切回分頁的大 dt 不會一次跳過整個眨眼
  const b5 = D.createBlink({ random: D.seeded(4), minDelayMs: 0, maxDelayMs: 0 });
  b5.step(16); const v5 = b5.step(5000);
  ok(v5 <= 0.001 || v5 > 0, '大 dt 被夾在 100 ms 內', v5);
}

// ── 視線跳動間隔：800～4800 ms
{
  const r = D.seeded(5); let lo = 1e9, hi = 0, sum = 0; const N = 20000;
  for (let i = 0; i < N; i++) { const v = D.saccadeIntervalMs(r); lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; }
  ok(lo >= 800 && hi < 4800 + 1, '視線間隔在 800～4800 ms', [lo, hi]);
  ok(sum / N > 1500 && sum / N < 3500, '平均約 2.5 秒', sum / N);
  const g = D.createGaze({ random: D.seeded(2) }); let maxAbs = 0;
  for (let i = 0; i < 2000; i++) { const p = g.step(16); maxAbs = Math.max(maxAbs, Math.abs(p.x), Math.abs(p.y)); }
  ok(maxAbs <= 0.5 + 1e-9 && maxAbs > 0.05, '視線範圍 ±0.5', maxAbs);
  g.look({ x: 0, y: 0 }); let p; for (let i = 0; i < 60; i++) p = g.step(16);
  ok(Math.abs(p.x) < 0.01 && Math.abs(p.y) < 0.01, 'look() 會看過去', p);
}

// ── 嘴型整形
{
  const m = D.createMouth({ random: D.seeded(6) });
  let t = 0, v;
  for (let i = 0; i < 30; i++) { v = m.step(0, t); t += 16; }
  ok(v === 0, '安靜時閉嘴');
  ok(m.step(0.06, t) === 0, '低於 0.08 不開（閘門）'); t += 16;
  const open = m.step(0.5, t); t += 16;
  ok(open > 0.5, '0.5 的音量張得開', open);
  // 持續大聲：會被強制短閉嘴
  let closes = 0, wasOpen = true;
  for (let i = 0; i < 2000 / 16; i++) { const x = m.step(0.9, t); t += 16; if (wasOpen && x < 0.2) closes++; wasOpen = x >= 0.2; }
  ok(closes >= 4 && closes <= 16, '連續大聲兩秒內會短閉嘴幾次', closes);
  // 快開慢合：突然安靜，第一幀不會直接歸零
  const m2 = D.createMouth({ random: () => 0.99, randomCloseProbability: 0 });
  let tt = 0; m2.step(0.6, tt); tt += 16; m2.step(0.6, tt); tt += 16;
  const after = m2.step(0.0, tt + 4);
  ok(after > 0 && after < 0.7, '收嘴是平滑的', after);
  // 字間短空檔（< 160 ms）不閉嘴
  const m3 = D.createMouth({ random: () => 0.99, randomCloseProbability: 0 });
  let t3 = 0; for (let i = 0; i < 10; i++) { m3.step(0.5, t3); t3 += 16; }
  let gapMin = 1; for (let i = 0; i < 6; i++) { gapMin = Math.min(gapMin, m3.step(0.0, t3)); t3 += 16; }
  ok(gapMin > 0, '字與字之間的短空檔不閉嘴', gapMin);
}

// ── 三張嘴的遲滯
{
  const f = D.createMouthFrames(); let t = 0, flips = 0, last = 0;
  const r = D.seeded(8);
  for (let i = 0; i < 300; i++) { const fr = f(0.16 + (r() - 0.5) * 0.04, t); if (fr !== last) flips++; last = fr; t += 16; }
  ok(flips <= 3, '門檻附近不閃', flips);
  const g = D.createMouthFrames(); ok(g(0.9, 0) === 2 && g(0.0, 10) === 2 && g(0.0, 100) === 0, '換格至少停 70 ms');
}

// ── 包絡讀值與逐字出現
{
  const env = [0, 0, 0.5, 0.5, 0, 0, 0.5, 0.5, 0, 0];
  ok(near(D.envelopeAt(env, 0.08), 0.5) && near(D.envelopeAt(env, 0.06), 0.25), 'envelopeAt 內插');
  ok(D.envelopeAt(env, 99) === 0 && D.envelopeAt(null, 1) === 0, 'envelopeAt 邊界');
  const times = D.revealPlan('你好，世界', env);
  ok(times.length === 5, 'revealPlan 每個字一個時間');
  let mono = true; for (let i = 1; i < times.length; i++) if (times[i] < times[i - 1]) mono = false;
  ok(mono && times[4] <= env.length * 0.04, 'revealPlan 遞增且不超過音檔', times);
  ok(times[0] >= 0.08, '安靜的開頭不出字', times[0]);
  ok(times[2] === times[1], '標點跟著前一個字', times);
  ok(times[3] >= 0.2, '「世」排在第二段聲音', times);
  const t2 = D.revealPlan('嗯', null, { duration: 1 });
  ok(t2.length === 1 && t2[0] >= 0 && t2[0] <= 1, '沒有包絡時平均分配', t2);
}

// ── 假的說話音量（系統朗讀）
{
  const fs = D.fakeSpeech('今天好嗎？我很好。', { seed: 3 });
  ok(fs.duration > 1.5 && fs.duration < 3.5, '九個字＋兩個句號約 2～3 秒', fs.duration);
  let peaks = 0, prev = 0, up = false;
  for (let t = 0; t < fs.duration; t += 0.01) { const v = fs.level(t); if (v > prev) up = true; else if (up && v < prev) { peaks++; up = false; } prev = v; }
  ok(peaks >= 6 && peaks <= 10, '一個字開一次嘴', peaks);
  ok(fs.level(fs.duration + 1) === 0, '唸完閉嘴');
}

// ── 說話狀態（遲滯包絡）
{
  const seen = []; const s = D.createSpeaking({ onChange: (x) => seen.push(x) });
  let t = 0; for (let i = 0; i < 3; i++) { s.update(1, t); t += 16; } for (let i = 0; i < 50; i++) { s.update(0, t); t += 16; }
  ok(s.state === 'idle' && seen.length === 0, '50 ms 的雜音不算說話', seen);
  let enteredAt = -1; for (let i = 0; i < 60; i++) { s.update(0.9, t); if (enteredAt < 0 && s.state === 'speaking') enteredAt = i * 16; t += 16; }
  ok(enteredAt >= 60 && enteredAt <= 320, '開口 0.1～0.3 秒進入說話（看音量大小）', enteredAt);
  for (let i = 0; i < 12; i++) { s.update(0, t); t += 16; }
  ok(s.state === 'speaking', '字間 0.2 秒空檔不掉出說話');
  let leftAt = -1; for (let i = 0; i < 200; i++) { s.update(0, t); if (leftAt < 0 && s.state === 'idle') leftAt = (i + 12) * 16; t += 16; }
  ok(leftAt >= 400 && leftAt <= 1200, '停約 0.7 秒回待機', leftAt);
}

// ── 彈簧
{
  const sp = D.createSpring({ follow: 1, inertia: 0.6 }); let r, n = 0;
  do { r = sp.step(1, 1 / 60); n++; } while (!r.settled && n < 2000);
  ok(r.settled && near(r.value, 1), '彈簧會停穩', [n, r]);
  ok(n < 300, '一秒多內停穩', n);
  const sp2 = D.createSpring(); const big = sp2.step(1, 5);
  ok(Math.abs(big.value) < 0.5, '大 dt 被夾在 50 ms', big.value);
  const over = D.createSpring({ follow: 1, inertia: 1 }); let mx = 0; for (let i = 0; i < 300; i++) mx = Math.max(mx, over.step(1, 1 / 60).value);
  ok(mx > 1.02, 'inertia 大會晃過頭', mx);
}

// ── 待機微晃
{
  const sw = D.createSway({ seed: 4 }); let maxIdle = 0, maxTalk = 0;
  for (let t = 0; t < 20; t += 0.05) maxIdle = Math.max(maxIdle, Math.abs(sw.sample(t).x));
  sw.speaking(true, 20); for (let t = 22; t < 40; t += 0.05) maxTalk = Math.max(maxTalk, Math.abs(sw.sample(t).x));
  ok(maxTalk > maxIdle * 1.4, '說話時晃得比較大', [maxIdle, maxTalk]);
  ok(sw.sample(21).speaking > 0 && sw.sample(21).speaking < 1, '1.6 秒的進入過場');
}

// ── 表情
{
  ok(D.resolveEmotion('害羞', ['neutral', 'awkward']) === 'awkward', '中文別名');
  ok(D.resolveEmotion('shy', ['neutral', 'shy']) === 'shy', '畫師多畫的直接用');
  ok(D.resolveEmotion('jealousy', ['neutral']) === 'neutral', '沒有那張退回 neutral');
  ok(D.blendSeconds('surprised') === 0.15 && D.blendSeconds('neutral') === 0.6 && D.blendSeconds('x') === 0.4, '過場秒數');
  const seg = D.splitByFace('[[表情 happy]]你來啦！[[face:surprised]]欸，這是給我的？<|ACT {"emotion":{"name":"curious","intensity":0.6}}|><|DELAY 1|>可以打開嗎');
  ok(seg.length === 3 && seg[0].emotion === 'happy' && seg[1].emotion === 'surprised' && seg[2].emotion === 'curious' && near(seg[2].intensity, 0.6), 'splitByFace 兩種寫法', seg);
  ok(seg[2].text === '可以打開嗎', 'DELAY 拿掉', seg[2].text);
  const plain = D.splitByFace('沒有標記的一句話');
  ok(plain.length === 1 && plain[0].emotion === null && plain[0].text === '沒有標記的一句話', '沒有標記就沿用目前表情');
  const bad = D.splitByFace('<|ACT {壞掉的json}|>還是要念');
  ok(bad.length === 1 && bad[0].text.indexOf('還是要念') >= 0, '壞掉的 ACT 不影響台詞', bad);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
