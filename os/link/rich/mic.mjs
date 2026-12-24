// 錄一段語音：看得到大小聲、最長一分鐘；想要的話順便出字幕。錄好先聽一次、改過字再送。
// 字幕有兩種來源：電腦版 Chrome 可以一邊錄一邊聽寫；其他的錄完再用「轉文字」那一套。都沒有的時候還是可以自己打一句。
import { h, icon, paint, time, toggle } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { readData } from '../../social/media.mjs';
import { stt, pack, bars, strip, hold, hear, able, probe, halt, why } from './voice.mjs';

const MAX = 60, COLS = 46, TYPES = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
const left = new Map();   // 聊天室 → 錄好還沒送的那一段：不小心關掉面板，再打開還在

export async function openMic(X) {
  const C = X.S.chat; if (!C) return; if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { X.toast('這個瀏覽器不能錄音，換 Safari 或 Chrome 試試'); return; }
  halt();   // 正在播的先停，不然會錄進去
  const set = cache('ri.cap'), root = h('div.ri-mic'), here = () => root.isConnected && X.S.chat === C, tell = (a) => X.L.rpc('status', { p_room: C.id, p_action: a }).catch(() => {});
  let mode = '', want = !!set.get(), take = left.get(C.id) || null, bad = null, note = '', run = null, sending = false;

  /** 字幕怎麼來：live 邊錄邊出、after 錄完再轉、'' 沒有 */
  const how = () => { const T = stt(); return T?.engine === 'cloud' ? 'after' : T?.browserSR && T.clipBeside && T.mode !== 'cloud' ? 'live' : able() ? 'after' : ''; };
  const TEXT = { live: () => ['邊錄邊出字幕', '瀏覽器可能會把聲音送到它的廠商辨識'], after: () => ['錄完順便轉成文字', stt()?.configured ? '用你在設定裡連的語音辨識，算在你的額度' : '在這台裝置上辨識，聲音不會送出去'] };

  // ---------- 錄 ----------
  async function begin() {
    halt(); mode = 'ask'; take = bad = null; note = ''; left.delete(C.id); draw();
    const AC = window.AudioContext || window.webkitAudioContext, ac = AC && new AC(), my = run = { ac, media: null, rec: null, an: null, chunks: [], peaks: [], got: [], soon: '', off: null, t0: 0, raf: 0, said: 0 };   // 要在這次點擊裡開，iPhone 才量得到聲音
    try { my.media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { ac?.close().catch(() => {}); if (run !== my || !here()) return; const T = stt(); bad = T?.hint ? T.hint(T.errCode(e)) : { title: '麥克風沒有打開', body: '到系統設定允許之後再試一次。' }; mode = 'bad'; draw(); return; }
    if (run !== my || !here()) { free(my); return; }
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)); my.rec = new MediaRecorder(my.media, { mimeType: type, audioBitsPerSecond: 32000 });
    if (ac) { my.an = ac.createAnalyser(); my.an.fftSize = 512; ac.createMediaStreamSource(my.media).connect(my.an); ac.resume?.().catch(() => {}); }
    my.rec.ondataavailable = (e) => { if (e.data.size) my.chunks.push(e.data); }; my.rec.onstop = () => done(my); my.media.getAudioTracks()[0].addEventListener('ended', () => finish());   // 來電、拔掉耳機
    my.rec.start(500); my.t0 = performance.now(); mode = 'rec'; draw(); if (want && how() === 'live') listen(my); tick();
  }
  const secs = () => Math.min(MAX, (performance.now() - run.t0) / 1000);
  function tick() {
    const my = run; if (!my || mode !== 'rec') return; my.raf = requestAnimationFrame(tick); const s = secs(), n = Math.floor(s * 16);   // 一秒十六條
    if (n > my.peaks.length) { let p = .02; if (my.an) { const b = new Uint8Array(my.an.fftSize); my.an.getByteTimeDomainData(b); for (const x of b) p = Math.max(p, Math.abs(x - 128) / 100); } while (my.peaks.length < n) my.peaks.push(Math.min(1, p)); const cols = root.querySelectorAll('.ri-wv > i'); my.peaks.slice(-COLS).forEach((v, i, l) => cols[COLS - l.length + i]?.style.setProperty('--v', v.toFixed(2))); }
    paint(root.querySelector('.ri-rec-t'), time.track(s)); const over = MAX - s; if (over < 10) paint(root.querySelector('.ri-rec-s'), '還能錄 ' + Math.ceil(over) + ' 秒');
    if (s - my.said >= 4 || !my.said) { my.said = s || .01; tell('recording'); } if (s >= MAX) finish();
  }
  /** 邊錄邊聽寫：聽寫斷了不影響錄音 */
  function listen(my) {
    const show = () => { if (run === my && mode === 'rec') paint(root.querySelector('.ri-rec-l'), my.got.join('，'), my.soon && h('i', (my.got.length ? '，' : '') + my.soon)); };
    my.off = stt().listenBrowser((t) => { my.got.push(t.replace(/[，。]$/, '')); my.soon = ''; show(); }, (t) => { my.soon = t; show(); }, true, { status: (s, code, _, soft) => { if (s === 'error' && !soft && run === my && mode === 'rec') { note = '這次字幕沒有跟上，錄音不受影響'; draw(); } } });
  }
  const free = (r) => { if (!r) return; cancelAnimationFrame(r.raf); r.off?.(); r.media?.getTracks().forEach((t) => t.stop()); r.ac?.close?.().catch(() => {}); };
  function finish() { if (mode !== 'rec') return; mode = 'end'; run.secs = secs(); tell('stop'); if (run.rec.state !== 'inactive') run.rec.stop(); }
  async function done(my) {
    free(my); if (run !== my) return; const blob = new Blob(my.chunks, { type: (my.rec.mimeType || 'audio/webm').split(';')[0] });
    if (my.secs < .5 || !blob.size) { bad = { title: '太短了', body: '按下錄音之後，講完再按停止。' }; mode = 'bad'; if (here()) draw(); return; }
    if (my.soon) await new Promise((r) => setTimeout(r, 500));   // 最後一句可能還在路上
    take = { cid: 'take' + Date.now(), blob, secs: Math.max(1, Math.round(my.secs)), wave: pack(my.peaks), text: [...my.got, my.soon].filter(Boolean).join('，'), quiet: Math.max(...my.peaks) < .04 }; hold(take.cid, blob); left.set(C.id, take); run = null; mode = 'done'; if (!here()) return; draw();
    if (want && !take.text && !take.quiet && able()) write();   // 邊錄邊聽寫沒跟上，有別的辦法就補轉一次
  }
  /** 錄完再轉：轉的時候一樣可以聽、可以送 */
  async function write() { const t = take; t.busy = true; draw(); try { const s = await hear(t.blob, t.secs); if (!t.text) t.text = s; if (!s) note = '沒有聽到說話的聲音，可以自己打一句'; } catch (e) { note = why(e); } t.busy = false; t.open = true; if (take === t && here()) draw(); }
  async function send(e) {
    if (sending) return; sending = true; e.currentTarget.disabled = true; const t = take;
    try {
      const data = (await readData(t.blob)).split(',')[1]; if (!here()) return; if (t.blob.size > 5242880) throw new Error('這段太大了，錄短一點再傳');
      const p = X.queue('asset', t.text.trim().slice(0, 500), { name: '語音訊息', mime: t.blob.type, data, secs: t.secs, wave: t.wave }); if (p) hold(p.cid, t.blob); left.delete(C.id); take = null; X.closeSheet(); X.setPanel('');
    } catch (err) { X.fail(err); if (here()) draw(); } finally { sending = false; }
  }

  // ---------- 畫 ----------
  const flip = (on) => { want = on; set.set(on); if (mode === 'rec' && how() === 'live') { if (on && !run.off) listen(run); else if (!on) { run.off?.(); run.off = null; run.soon = ''; } } draw(); };
  const swap = () => { const t = TEXT[how()]?.(); return t && h('div.ri-rec-o', { key: 'sw' }, h('div', h('b', t[0]), h('small', t[1])), toggle(want, flip, t[0])); };
  function draw() {
    if (mode === 'bad') { paint(root, h('div.ri-rec-x', { key: 'bad' }, h('b', bad.title), h('p', bad.body), h('button.wk-btn', { onclick: begin }, icon('mic'), '再錄一次'))); return; }
    if (mode === 'done') {
      const m = { cid: take.cid, kind: 'asset', meta: { mime: take.blob.type, name: '語音訊息', secs: take.secs, wave: take.wave } }, box = take.open || take.text || take.busy;
      paint(root, h('div.ri-rec-p', { key: take.cid }, strip(X, m, 'c' + take.cid, { n: 34 })), take.quiet && h('p.ri-rec-s', { key: 'q' }, '幾乎沒有收到聲音，看看麥克風是不是被關掉了'),
        box ? h('div.ri-rec-c', { key: 'cap' }, h('label', { for: 'ri-cap' }, '字幕', h('small', take.busy ? '轉文字中…' : note || '會跟語音一起傳出去')), h('textarea#ri-cap', { key: 'ta' + take.cid + (take.busy ? 1 : 0), rows: '3', maxlength: '500', value: take.text, placeholder: take.busy ? '' : '寫下這段在說什麼', oninput: (e) => { take.text = e.currentTarget.value; } })) : h('button.ri-pk', { key: 'add', onclick: () => { take.open = true; draw(); root.querySelector('textarea')?.focus(); } }, icon('captions'), '加字幕'),
        h('div.lk-acts', { key: 'go' }, h('button.wk-btn-ghost', { onclick: begin }, '重錄'), h('button.wk-btn', { onclick: send }, '送出錄音'))); return;
    }
    const live = mode === 'rec' && want && how() === 'live';
    paint(root, h('p.ri-rec-t', { key: 't' }, run?.t0 ? time.track(secs()) : '0:00'), h('p.ri-rec-s', { key: 's' }, mode === 'ask' ? '正在打開麥克風…' : note || '最長 ' + MAX + ' 秒'), h('div.ri-rec-w', { key: 'w', keep: true }, bars([], COLS)), live && h('p.ri-rec-l', { key: 'l', keep: true }, h('i', '說說看，字會出現在這裡')),
      h('button.ri-stop', { key: 'stop', disabled: mode !== 'rec', onclick: finish }, h('i', { 'aria-hidden': 'true' }), h('span', '停止錄音')), swap());
  }
  const gone = () => finish(), EV = ['wos:covered', 'wos:hidden', 'visibilitychange']; for (const ev of EV) document.addEventListener(ev, gone);   // 看不到畫面的時候不繼續錄；錄到的留著
  X.openSheet('錄製語音', root, { cls: 'ri-sh', onClose: () => { for (const ev of EV) document.removeEventListener(ev, gone); halt(); if (mode === 'rec' || mode === 'ask') tell('stop'); const r = run; run = null; mode = 'off'; free(r); if (r?.rec && r.rec.state !== 'inactive') r.rec.stop(); if (left.has(C.id)) X.toast('錄音先留著，再按一次「錄音」就找得到'); } });
  probe().then(() => here() && mode !== 'bad' && draw()); if (take) { mode = 'done'; draw(); } else begin();
}
