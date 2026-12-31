// Local practice in an existing AI group call. Never acquire a microphone,
// read the chat, or route another character to a voice service.
import './call-singing.js';

export function choirSheet({ body, people, valid, available, playback, back, book, mic, esc }) {
  const music = window.WarmthSinging;
  const pick = selector => body.querySelector(selector);
  const all = selector => [...body.querySelectorAll(selector)];
  const modes = { relay: '輪唱', duet: '雙聲部', choir: '合唱' };
  const colors = Object.entries(music.colors);
  const cast = people.map(({ id, name, face }, i) => {
    const patch = music.settings(id, { humColor: colors[i % colors.length][0] });
    return { name, face, patch, on: i < 4 };
  });
  const selected = () => cast.filter(r => r.on);
  let mode = 'relay', backing = true, bpm = 90, shift = 0, title = '星光合唱', score = null;
  let ctx, source, began, job, perf, buffer, frame, cursor = 0, section = -1;
  let interrupted = false, restoreTimer;
  let closed = false, rendering = false, generation = 0, readId = 0;
  const current = () => !closed && valid();
  const messages = new AbortController();
  const hook = { signal: messages.signal };
  const roleRow = (r, index) => {
    const color = colors.map(([k, s]) =>
      '<option value="' + k + '"' + (r.patch.humColor === k ? ' selected' : '') + '>' + esc(s) + '</option>').join('');
    return '<li><button type="button" data-actor="' + index + '" aria-pressed="' + r.on + '">' +
      r.face + '<span>' + esc(r.name) + '</span><i></i></button>' +
      '<select data-patch="' + index + '" aria-label="' + esc(r.name) + '的合成音色">' + color + '</select></li>';
  };
  body.innerHTML = '<div class="gc-choir">' +
    '<div class="gch-meta"><span>AI 角色 · 合成哼唱</span><span data-mic></span></div>' +
    '<div class="gch-score"><div class="gch-meta"><b data-title>星光合唱</b><span data-bars>4 小節</span></div>' +
    '<div class="gch-bars"></div>' +
    '<div class="gch-actions"><button type="button" data-choir="play" class="gch-main">開始輪唱</button>' +
    '<button type="button" data-choir="stop">停止</button><button type="button" data-choir="new">換一首</button></div>' +
    '<p data-hint role="status"></p></div>' +
    '<div class="gch-actions gch-modes" role="group" aria-label="聲部分配">' +
      Object.entries(modes).map(([id,name]) => '<button type="button" data-mode="' + id + '">' + name + '</button>').join('') +
    '</div><div class="gch-meta"><b>演唱角色</b><span data-count></span></div>' +
    '<ol class="gch-cast">' + cast.map(roleRow).join('') + '</ol>' +
    '<div class="gch-meta"><label for="gch-tempo">速度 <output data-tempo></output></label>' +
    '<button type="button" data-choir="band">伴奏</button></div>' +
    '<input id="gch-tempo" type="range" min="55" max="175" value="90" data-bpm aria-label="速度 BPM">' +
    '<div class="gch-meta"><b>升降調</b><output data-key></output></div>' +
    '<input type="range" min="-12" max="12" value="0" data-pitch aria-label="升降調（半音）">' +
    (book ? '<button type="button" data-choir="book">從我的歌本選曲</button><div data-list hidden></div>' : '') +
    '<div class="gch-actions"><button type="button" data-choir="wav">匯出 WAV</button>' +
      '<button type="button" data-choir="midi">匯出 MIDI</button></div>' +
    '<p class="gc-note">使用本機合成音色，不使用角色錄音。關閉面板就會停止，演唱不寫入聊天。</p>' +
    '<button type="button" data-choir="back">回到導演</button></div>';
  const say = msg => { pick('[data-hint]').textContent = msg; };
  const strip = pick('.gch-bars');
  let buttons = [];
  const length = () => perf?.res.timeline.lines.length || (music.sections(score) || 1) * 4;
  function fitBars() {
    const count = length();
    if (count === buttons.length) return;
    pick('[data-bars]').textContent = count + ' 小節';
    strip.innerHTML = Array.from({length:count}, (_,i) => '<button type="button" data-bar="' + i +
      '"><small>' + String(i+1).padStart(2,'0') + '</small><span></span><i></i></button>').join('');
    buttons = all('[data-bar]');
    strip.scrollLeft = 0;
  }
  const position = () => source ? Math.max(0, ctx.currentTime - began) * bpm / 240 : cursor;
  function cue() {
    fitBars();
    const t = Math.min(length(), position());
    const bar = Math.min(length() - 1, Math.floor(t));
    const roster = selected();
    for (let i = 0; i < buttons.length; i++) {
      const el = buttons[i];
      const parts = perf?.res.timeline.lines[i].parts;
      const lead = parts ? roster[parts[0]] : roster[i % roster.length];
      el.querySelector('span').textContent = parts && !parts.length ? '間奏' : lead?.name || '—';
      el.setAttribute('aria-label', '第 ' + (i + 1) + ' 小節，' +
        (parts ? parts.map(p => roster[p]?.name).join('、') || '間奏' : lead?.name || '尚未選擇'));
      el.setAttribute('aria-current', i === bar ? 'step' : 'false');
      el.querySelector('i').style.transform = 'scaleX(' + Math.min(1, Math.max(0, t - i)) + ')';
    }
    if (section !== bar) {
      const start = buttons[bar].offsetLeft;
      if (start < strip.scrollLeft || start + buttons[bar].offsetWidth > strip.scrollLeft + strip.clientWidth)
        strip.scrollLeft = start;
    }
    section = bar;
    cast.forEach((r, i) => {
      const active = source && r.on && perf.res.timeline.lines[bar].parts.includes(roster.indexOf(r));
      pick('[data-actor="' + i + '"]').classList.toggle('is-singing', !!active);
    });
  }
  const action = id => pick('[data-choir="' + id + '"]');
  function refresh() {
    if (!current()) return;
    const n = selected().length;
    action('play').textContent = rendering ? '合成中…' : source ? '暫停' : buffer && cursor > 0 ? '繼續唱' : '開始' + modes[mode];
    action('play').disabled = rendering || n < 2;
    action('new').disabled = n < 2;
    action('stop').disabled = !source && !rendering && !cursor;
    action('wav').disabled = action('midi').disabled = !perf;
    action('band').setAttribute('aria-pressed', String(backing));
    pick('[data-tempo]').textContent = bpm + ' BPM';
    pick('[data-key]').textContent = (shift > 0 ? '+' : '') + shift + ' 半音';
    pick('[data-bpm]').value = bpm; pick('[data-pitch]').value = shift;
    pick('[data-title]').textContent = title;
    pick('[data-count]').textContent = n + ' / 4';
    pick('[data-mic]').textContent = mic() ? '通話收音中' : '麥克風關閉';
    for (const b of all('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    for (const [i, b] of all('[data-actor]').entries()) {
      b.setAttribute('aria-pressed', String(cast[i].on));
      b.disabled = n === 4 && !cast[i].on;
      pick('[data-patch="' + i + '"]').disabled = !cast[i].on;
    }
    cue();
  }
  function tick() {
    if (!source) return;
    if (!current() || !available()) return pause();
    const t = Math.min(length(), position());
    if (Math.min(length() - 1, Math.floor(t)) !== section) cue();
    if (section >= 0) buttons[section].querySelector('i').style.transform = 'scaleX(' + (t - section) + ')';
    frame = requestAnimationFrame(tick);
  }
  function pause(reset = false) {
    clearTimeout(restoreTimer); restoreTimer = null;
    interrupted = false;
    generation++;
    cursor = reset ? 0 : Math.min(position(), length() - .001);
    rendering = false;
    job?.cancel(); job = null;
    cancelAnimationFrame(frame);
    if (source) {
      source.onended = null;
      try { source.stop(); source.disconnect(); } catch {}
      source = null;
      playback(false);
    }
    refresh();
  }
  function discard() {
    pause(true);
    if (perf) URL.revokeObjectURL(perf.url);
    perf = buffer = null;
  }
  function invalidate() {
    discard();
    say(selected().length < 2 ? '至少選兩位角色。' : '');
    refresh();
  }
  async function start() {
    if (!current() || source || rendering || selected().length < 2) return;
    if (!available()) return say('請等這句說完再開始。');
    clearTimeout(restoreTimer); restoreTimer = null;
    interrupted = false;
    const id = ++generation;
    const live = () => current() && id === generation;
    say('');
    rendering = true;
    refresh();
    try {
      ctx ||= new AudioContext({ latencyHint: 'interactive' });
      const running = ctx.resume();
      // The OS may require another user gesture. Buffer the result for
      // that retry without starting a second render.
      running.catch(() => {});
      if (!perf) {
        const patches = selected().map(r => r.patch);
        job = music.perform(null, {
          topic: title, score, choir: { mode, cast: patches },
          prefs: { ...patches[0], singMode: 'hum', bpm, shift, lead: 82, harmony: 71, backing: backing ? 50 : 0 }
        });
        const result = await job.promise;
        if (!live()) { URL.revokeObjectURL(result.url); return; }
        job = null;
        perf = result; score = perf.res.score;
      }
      if (!buffer) {
        const decoded = await ctx.decodeAudioData(await perf.blob.arrayBuffer());
        if (!live()) return;
        buffer = decoded;
      }
      if (ctx.state !== 'running') {
        let timer;
        try { await Promise.race([running, new Promise(resolve => { timer = setTimeout(resolve, 1200); })]); }
        finally { clearTimeout(timer); }
      }
      if (!live()) return;
      if (ctx.state !== 'running' || !available()) {
        pause();
        say('按播放鍵繼續。'); return;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.connect(ctx.destination);
      src.onended = () => { if (live()) { pause(true); say('演唱完成'); } };
      const offset = cursor * 240 / bpm;
      began = ctx.currentTime - offset;
      source = src; rendering = false;
      src.start(0, offset);
      playback(true);
      refresh(); tick();
    } catch {
      if (live()) { discard(); refresh(); say('這段暫時無法播放，請換一首再試。'); }
    }
  }
  async function load(key) {
    if (!book) return;
    const req = ++readId;
    try {
      const item = await book(key);
      if (!current() || req !== readId) return;
      const list = pick('[data-list]');
      if (key == null) {
        list.hidden = false; list.replaceChildren();
        if (!item?.length) list.textContent = '歌本裡還沒有收藏的本機旋律。';
        for (const row of item || []) {
          const b = document.createElement('button');
          b.type = 'button'; b.dataset.song = row.id;
          b.textContent = row.title; list.append(b);
        }
        return;
      }
      if (!item?.score) throw Error();
      const p = music.validate(item.prefs || {});
      list.hidden = true;
      score = item.score; title = item.title; bpm = p.bpm; shift = p.shift;
      invalidate();
    } catch { if (current() && req === readId) say('沒有讀到這首歌。'); }
  }

  function jump(to) {
    if (!Number.isInteger(to) || to < 0 || to >= length()) return;
    const playing = !!source;
    pause(); cursor = to;
    refresh();
    if (playing) start();
  }
  // A voice onset can arrive well before its words. Keep the playhead
  // only for that provisional pause. An explicit pause, edit or close
  // irrevocably cancels any automatic resume.
  function interrupt() {
    clearTimeout(restoreTimer); restoreTimer = null;
    if (source || rendering) {
      pause(); interrupted = true;
      say('已暫停，正在聽你說。');
    }
  }
  function restore(ms = 90) {
    if (!interrupted || !current() || (ms > 90 && restoreTimer)) return;
    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(() => {
      restoreTimer = null;
      if (current() && interrupted && available()) start();
    }, ms);
  }
  function command(text) {
    if (!current() || !perf && !rendering && !interrupted) return false;
    const cmd = music.intent(text, { active: true });
    switch (cmd?.kind) {
      case 'stop': pause(true); say('演唱已停止'); return true;
      case 'pause': pause(); say('演唱已暫停'); return true;
      case 'replay': pause(true); start(); return true;
      case 'resume': start(); return true;
      case 'tune': {
        const settings = music.adjust({ bpm, shift }, cmd);
        const bar = Math.min(length() - 1, Math.floor(position()));
        bpm = settings.bpm; shift = settings.shift;
        invalidate(); cursor = bar; start(); return true;
      }
      default: return false;
    }
  }
  body.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || !current() || b.disabled) return;
    const d = b.dataset;
    readId++;
    if (d.mode) { mode = d.mode; invalidate(); }
    if (d.actor != null) {
      const r = cast[Number(d.actor)];
      if (!r.on && selected().length >= 4) return;
      r.on = !r.on;
      invalidate();
    }
    if (d.song != null) load(d.song);
    if (d.bar != null) jump(Number(d.bar));
    switch (d.choir) {
      case 'play': if (source) pause(); else start(); break;
      case 'stop': pause(true); say(''); break;
      case 'band': backing = !backing; invalidate(); break;
      case 'new': score = null; title = '星光合唱'; invalidate(); start(); break;
      case 'wav': case 'midi':
        if (perf && !music.download(perf, d.choir)) say('這台裝置暫時無法匯出。');
        break;
      case 'book':
        if (pick('[data-list]').hidden) load();
        else pick('[data-list]').hidden = true;
        break;
      case 'back': back(); break;
    }
  }, hook);
  body.addEventListener('input', e => {
    if (!current()) return;
    const el = e.target, d = el.dataset;
    if (d.bpm != null) bpm = el.valueAsNumber;
    else if (d.pitch != null) shift = el.valueAsNumber;
    else if (d.patch != null) cast[Number(d.patch)].patch.humColor = el.value;
    else return;
    readId++; invalidate();
  }, hook);
  refresh();
  return {
    interrupt, restore, command,
    get active() { return !!source || rendering || interrupted; },
    close() {
      closed = true; readId++;
      messages.abort(); discard();
      ctx?.close().catch(() => {});
      ctx = null; score = null;
      body.replaceChildren();
    }
  };
}
