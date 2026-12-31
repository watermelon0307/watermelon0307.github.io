// One-person overdub inside a live AI call. No chat, network, persistence
// or remote tracks. Only the dedicated, unconnected microphone is captured.
import { guide, pitch, measure, humNotes, noteName } from './call-practice.mjs';

const captureURL = new URL('./call-capture.js', import.meta.url);

// Both the guide and the input blocks are timestamped by this AudioContext.
// Copy just the overlap, excluding count-in and trailing samples. Message
// scheduling and pauses on the main thread must not shift the singer.
export function copyFrame(output, input, offset) {
  const from = Math.max(0, -offset);
  const to = Math.min(input.length, output.length - offset);
  if (to <= from) return 0;
  output.set(input.subarray(from, to), offset + from);
  return to - from;
}

export function blend(take, guide, micGain, guideGain, advance) {
  const mix = new Float32Array(take.length);
  let peak = 0;
  for (let i = 0; i < mix.length; i++) {
    const v = (take[i + advance] || 0) * micGain + (guide[i] || 0) * guideGain;
    peak = Math.max(peak, Math.abs(v));
    mix[i] = v;
  }
  if (peak > 0.98) {
    const gain = 0.98 / peak;
    for (let i = 0; i < mix.length; i++) mix[i] *= gain;
  }
  return mix;
}

export function monoWav(pcm, rate) {
  const bytes = new DataView(new ArrayBuffer(44 + 2 * pcm.length));
  const tag = (index, text) => Array.from(text).forEach((ch, i) => bytes.setUint8(index + i, ch.charCodeAt(0)));
  const word = (index, value) => bytes.setUint16(index, value, true);
  const long = (index, value) => bytes.setUint32(index, value, true);
  tag(0, 'RIFF'); long(4, bytes.byteLength - 8); tag(8, 'WAVEfmt '); long(16, 16);
  word(20, 1); word(22, 1); long(24, rate); long(28, rate * 2); word(32, 2); word(34, 16);
  tag(36, 'data'); long(40, pcm.length * 2);
  for (let i = 0; i < pcm.length; i++)
    bytes.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), true);
  return new Blob([bytes.buffer], { type: 'audio/wav' });
}

const halt = stream => stream?.getTracks().forEach(track => track.stop());
function stopSource(node) {
  if (!node) return;
  node.onended = null;
  try { node.stop(); } catch {}
  node.disconnect();
}

const slider = (name, key, lo, hi, value, step) =>
  '<label><span class="wcp-line">' + name + '<output></output></span><input type="range" aria-label="' + name +
  '" data-mix="' + key + '" min="' + lo + '" max="' + hi + '" value="' + value + '" step="' + step + '"></label>';

export function openTake({ lease, score, prefs, title, night, sink, input, done, part=0, full=false, write }) {
  const singing = window.WarmthSinging;
  const node = document.createElement('dialog');
  node.className = 'wcp wcp-take' + (night ? ' night' : '');
  node.setAttribute('aria-labelledby', 'wcp-take-heading');
  node.innerHTML =
    '<div class="wcp-grip"></div><div class="wcp-title"><div><h2 id="wcp-take-heading">獨唱練習</h2>' +
    '<small>WARMTH STUDIO</small></div><button type="button" data-take="leave" aria-label="關閉並清除練唱">×</button></div>' +
    '<div class="wcp-body"><div class="wcp-block"><div class="wcp-stack">' +
    '<div class="wcp-line"><b data-name></b><small>' + prefs.bpm + ' BPM</small></div>' +
    '<div class="wcp-stage"><span data-target>♪</span><span data-bar>4 小節</span>' +
    '<svg viewBox="0 0 320 58" role="img" aria-label="四小節導唱音高與我的音高"><path class="wcp-divisions" d="M80 0v58M160 0v58M240 0v58"/>' +
    '<path class="wcp-pitches"/><path class="wcp-points"/><path class="wcp-beat" d="M0 0v58" visibility="hidden"/></svg>' +
    '<small data-heard></small><div class="wcp-key" hidden><span>導唱</span><span>我的音高</span></div></div>' +
    '<progress aria-label="練唱進度" max="1" value="0"></progress>' +
    '<div class="wcp-line"><b role="status"></b><small data-clock></small></div></div></div>' +
    '<section data-consent><p class="wcp-note">請戴上耳機，找個沒有旁人的地方。只錄自己的原創演唱。預備兩拍後開始錄，四小節後自動關麥。</p>' +
    '<div class="wcp-block"><label class="wcp-row">練唱方式<select data-mode aria-label="練唱方式">'+
    '<option value="guide">跟著導唱</option><option value="free">自由哼唱</option></select></label>'+
    '<label class="wcp-row"><span>我同意這次在裝置上錄下自己的演唱</span>' +
    '<input type="checkbox" aria-label="同意本次獨唱錄音"></label></div>' +
    '<button class="wcp-do" data-take="record" disabled>開啟麥克風並錄音</button></section>' +
    '<button class="wcp-action" data-take="cancel" hidden>取消錄音</button>' +
    '<section data-mixer hidden><div class="wcp-block"><div class="wcp-stack">' +
    slider('我的音量', 'mic', 0, 200, 100, 5) + slider('導唱音量', 'guide', 0, 100, 55, 5) +
    slider('人聲對齊', 'offset', -500, 500, 0, 5) + '</div></div>' +
    '<div class="wcp-toolbar"><button class="wcp-do" data-take="play">試聽合唱</button>' +
    '<button class="wcp-action" data-take="reset">清除重錄</button></div>' +
    '<div class="wcp-toolbar"><button class="wcp-action" data-take="dry">匯出人聲</button>' +
    '<button class="wcp-action" data-take="mix">匯出合唱</button></div>'+
    '<button class="wcp-action" data-take="extract">哼唱轉音符</button>'+
    '<div class="wcp-block" data-trace hidden><div class="wcp-stack">'+
    '<strong data-summary aria-live="polite"></strong><div class="wcp-motif"></div><span data-change></span>'+
    '<button class="wcp-do" data-take="write">確認是我的原創旋律，寫入樂譜</button></div></div></section>' +
    '<p class="wcp-note">只在本機處理，關閉、切換到背景或掛斷即清除。匯出的 WAV 會留在裝置上。</p></div>';
  const find = sel => node.querySelector(sel);
  const action = name => find('[data-take="' + name + '"]');
  const ctrl = key => find('[data-mix="' + key + '"]');
  const checked = find('input[type=checkbox]'), mode=find('[data-mode]');
  const free=()=>mode.value==='free';
  let revision=0, pending;
  const trace=find('[data-trace]'), motif=find('.wcp-motif'), summary=find('[data-summary]');
  function discard(){
    revision++;pending=null;trace.hidden=true;
    motif.replaceChildren();action('extract').disabled=false;
    action('write').disabled=true;
  }
  const progress = find('progress'), clock = find('[data-clock]'), status = find('[role=status]');
  const target = find('[data-target]'), bar = find('[data-bar]'), heard = find('[data-heard]');
  find('[data-name]').textContent = String(title || '星光小調').slice(0, 45);
  const bpm = prefs.bpm, length = 16 * 60 / bpm;
  let ended = false, job, master, work, playback, take, ctx, processor, backing, timer, started, result = '';
  const points = find('.wcp-points'), cursor = find('.wcp-beat');
  // Plot heard pitch relative to the guide octave so a comfortable lower
  // or higher register does not make a correct note look like an error.
  const notes = score.notes.filter(n => !singing.muted(n,0) && n.strength);
  const low = Math.min(...notes.map(n=>n.pitch)) + prefs.shift;
  const high = Math.max(...notes.map(n=>n.pitch)) + prefs.shift;
  const y = midi => Math.min(56,Math.max(2,29-26*(midi-(high+low)*.5)/Math.max(7,(high-low)*.5+3))).toFixed(1);
  find('.wcp-pitches').setAttribute('d',notes.map(n=>
    'M'+(10*n.tick+3)+' '+y(n.pitch+prefs.shift)+'h'+(10*n.duration-6)).join(' '));
  const samples = [];
  function drawCurve(advance=0) {
    if(free()){
      points.setAttribute('d',samples.filter(s=>s.time>=advance&&s.time-advance<=length).map(({time,sample})=>
        'M'+(320*(time-advance)/length).toFixed(1)+' '+Math.min(56,Math.max(2,29-(sample.midi-61))).toFixed(1)+'h.8').join(' '));
      find('.wcp-key').hidden=true;
      return samples.length?'可將原創哼唱轉成音符':'';
    }
    const rating = measure();
    let d = '', last = -1;
    for(const {time,sample} of samples) {
      const rel = time - advance;
      if(rel < 0 || rel >= length) continue;
      const note = guide(score,bpm,rel,prefs.shift);
      const cents = rating.sample(note,sample);
      if(cents == null) continue;
      const segment = rel-last>.21;
      d += (segment?'M':'L')+(320*rel/length).toFixed(1)+' '+y(note.midi+cents/100)+(segment?'h.1':'');
      last = rel;
    }
    points.setAttribute('d',d);
    find('.wcp-key').hidden = !d;
    return rating.report();
  }
  const valid = () => !ended && node.open && node.isConnected && lease.valid();
  const owns = w => work === w && valid();
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const show = msg => set(status, msg);
  const readout = (time, play = false) => {
    progress.value = Math.max(0, Math.min(1, time / length));
    cursor.setAttribute('visibility',time>=0&&time<length?'visible':'hidden');
    cursor.setAttribute('transform','translate('+(320*progress.value).toFixed(1)+' 0)');
    set(clock, Math.max(0, time).toFixed(1) + ' / ' + length.toFixed(1) + ' s');
    if (time < 0) {
      set(target, String(Math.ceil(-time * bpm / 60)));
      set(bar, '預備 · 麥克風已開啟');
      return;
    }
    if(free()){
      const tick=Math.min(15,Math.floor(time*bpm/60));
      set(target,String(tick%4+1));set(bar,'第 '+(1+Math.floor(tick/4))+' 小節 · 自由哼唱');
      return;
    }
    const ref = guide(score, bpm, time, prefs.shift);
    const cue = ref && singing.cue(score.notes[ref.index], 0, prefs.shift);
    set(target, ref ? (cue ? cue + ' · ' : '') + ref.label : '—');
    set(bar, ref ? '第 ' + ref.bar + ' 小節 · ' + ref.beat + ' 拍' : (play ? '合唱' : '休止'));
  };
  function stopPlayback() {
    stopSource(playback);
    playback = null;
    action('play').textContent = !+ctrl('guide').value?'試聽人聲':!+ctrl('mic').value?'試聽導唱':'試聽合唱';
    if (!ended && take) {
      cursor.setAttribute('visibility','hidden');
      set(target, '♪'); set(bar, '已完成 · 4 小節');
      set(heard, result); show('麥克風已關閉');
    }
  }
  function stopInput() {
    const w = work;
    work = null;
    if (!w) return;
    clearTimeout(w.deadline);
    if (w.stream) {
      for (const t of w.stream.getTracks()) t.onended = t.onmute = null;
      halt(w.stream);
    }
    if (w.reader) {
      w.reader.port.onmessage = null;
      w.reader.port.postMessage(-1);
      w.reader.port.close();
      w.reader.disconnect();
    }
    w.input?.disconnect();
    w.silence?.disconnect();
    stopSource(w.source);
    w.samples?.fill(0);
    node.removeAttribute('data-recording');
  }
  function close() {
    if (ended) return;
    ended = true;
    clearInterval(timer);
    stopInput(); stopPlayback(); job?.cancel();
    take?.fill(0); take = null;
    master = backing = null;discard();
    samples.length=0;
    ctx?.close().catch(() => {});
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', close);
    lease.signal.removeEventListener('abort', close);
    lease.release();
    node.close(); node.remove(); done();
  }
  function visibility() { if (document.hidden) close(); }
  function reset(message) {
    stopInput(); stopPlayback();
    take?.fill(0); take = null; result = '';discard();
    find('[data-consent]').hidden = false;
    find('[data-mixer]').hidden = action('cancel').hidden = true;
    checked.checked = false;
    checked.disabled = !master;
    action('record').disabled = true;
    samples.length=0;
    points.setAttribute('d','');cursor.setAttribute('visibility','hidden');find('.wcp-key').hidden=true;
    ctrl('offset').value='0';ctrl('mic').value='100';ctrl('guide').value=free()?0:55;
    progress.value = 0;
    set(clock, length.toFixed(1) + ' s'); set(target, '♪'); set(bar, '4 小節'); set(heard, '');
    show(message);
  }
  function finished(w) {
    if (!owns(w)) return close();
    if (w.copied < w.samples.length * .985 || !w.started)
      return reset('收音不完整，請再試一次。');
    take = w.samples; w.samples = null;
    result = '';
    stopInput();
    action('cancel').hidden = true;
    action('extract').hidden=!write;
    find('[data-mixer]').hidden = false;
    readout(length); updateMix();
    action('play').focus({preventScroll:true});
  }
  async function record() {
    if (document.hidden) return close();
    if (!checked.checked || !master || work || take || !valid()) return;
    checked.checked = false;
    find('[data-consent]').hidden = true;
    action('cancel').hidden = false;
    action('cancel').focus({preventScroll:true});
    show('等候麥克風授權');
    const w = work = {rating:measure(), copied:0, at:0};
    const fail = text => { if (work === w) reset(text); };
    w.deadline = setTimeout(() => fail('開啟逾時，已取消。'), 45000);
    try {
      window.YWSTT?.prepare?.();
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!ctx) ctx = new AC({ latencyHint:'interactive' });
      const resume = ctx.resume();
      const acquire = navigator.mediaDevices.getUserMedia({
        video:false, audio:{ echoCancellation:true, noiseSuppression:false, autoGainControl:false, channelCount:1,
          ...(input?{deviceId:{exact:input}}:{}) }
      }).then(stream=>{
        if (!owns(w)) { halt(stream); return; }
        w.stream = stream;
        const track = stream.getAudioTracks()[0];
        if (track?.readyState !== 'live') throw Error('microphone');
        track.onended = () => fail('麥克風已中斷。');
        track.onmute = () => fail('收音已暫停，請重新開始。');
        node.dataset.recording = 'prepare';
        show('麥克風已開啟');
      });
      await Promise.all([resume, acquire]);
      if (!owns(w)) return;
      if (!backing) {
        if (sink && sink !== 'default') await ctx.setSinkId(sink);
        if (!owns(w)) return;
        processor ??= ctx.audioWorklet.addModule(captureURL.href).catch(e=>{processor=null; throw e;});
        await processor;
        if (!owns(w)) return;
        const decoded = await ctx.decodeAudioData(await master.arrayBuffer());
        if (!owns(w)) return;
        backing = decoded;
      }
      const rate = ctx.sampleRate;
      if (ctx.state !== 'running'||rate<8000||rate>192000) throw Error('rate');
      const reader = w.reader = new AudioWorkletNode(ctx,'warmth-capture',{
        numberOfInputs:1, numberOfOutputs:1, channelCount:1, channelCountMode:'explicit', outputChannelCount:[1]
      });
      w.input = ctx.createMediaStreamSource(w.stream);
      w.silence = ctx.createGain(); w.silence.gain.value = 0;
      w.input.connect(reader).connect(w.silence).connect(ctx.destination);
      const src = w.source = ctx.createBufferSource();
      src.buffer = backing; if(!free())src.connect(ctx.destination);
      w.samples = new Float32Array(Math.round(length * rate));
      w.start = Math.ceil((ctx.currentTime + 120 / bpm) * rate);
      reader.onprocessorerror = () => fail('收音中斷，已關閉麥克風。');
      reader.port.onmessage = ({data:{audio,end}}) => {
        if (work !== w) return;
        if (!valid()) return close();
        const next = Math.round(end * rate) - w.start;
        if (next <= 0) return;
        if (!w.started) {
          w.started = true;
          node.dataset.recording = 'active';
          show('正在錄音');
        }
        w.copied += copyFrame(w.samples,audio,next-audio.length);
        if (next >= w.samples.length) finished(w);
      };
      reader.port.postMessage(1);
      if(!free())src.start(w.start / rate, 0, length);
      clearTimeout(w.deadline);
      w.deadline = setTimeout(()=>fail('錄音逾時，已關閉麥克風。'),Math.ceil(1000*(length+120/bpm))+1100);
    } catch(e) {
      fail(e?.name === 'NotAllowedError'?'未授權麥克風，沒有錄音。':'無法開啟練唱，請檢查收音及輸出裝置。');
    }
  }
  function update() {
    if (!valid()) return close();
    if (!ctx) return;
    if (playback) readout(ctx.currentTime-started,true);
    const w=work;
    if (!w?.samples) return;
    if (ctx.state !== 'running') return reset('音訊已暫停，錄音取消。');
    const t = ctx.currentTime - w.start / ctx.sampleRate;
    readout(t);
    const end = Math.min(w.copied, w.samples.length, Math.round(t*ctx.sampleRate));
    const span = Math.ceil(ctx.sampleRate*.065);
    if (end < span || end-w.at < ctx.sampleRate*.09) return;
    w.at = end;
    const sample = pitch(w.samples.subarray(end-span,end),ctx.sampleRate);
    const time = (end-span/2)/ctx.sampleRate;
    const ref = !free()&&guide(score,bpm,time,prefs.shift);
    if(sample){samples.push({time,sample});drawCurve();}
    const cents = w.rating.sample(ref,sample);
    set(heard,sample?'我的音高　'+sample.label+(cents==null?'':'　'+(cents>0?'+':'')+Math.round(cents)+' 音分'):'');
  }
  function updateMix() {
    if (!take) return;
    stopPlayback();
    const ms = Number(ctrl('offset').value);
    result = drawCurve(ms/1000) || '本次沒有足夠音高可比較';
    set(heard,result);
    ctrl('offset').previousElementSibling.querySelector('output').textContent =
      ms === 0 ? '同步' : (ms>0?'提早 ':'延後 ')+Math.abs(ms)+' ms';
    for(const key of ['mic','guide'])ctrl(key).previousElementSibling.querySelector('output').textContent=ctrl(key).value+'%';
    action('play').disabled = !(+ctrl('mic').value || +ctrl('guide').value);
    action('mix').disabled = !(+ctrl('mic').value && +ctrl('guide').value);
  }
  function mix() {
    return blend(take, backing.getChannelData(0), +ctrl('mic').value / 100,
      +ctrl('guide').value / 100, Math.round(+ctrl('offset').value*ctx.sampleRate/1000));
  }
  async function extract(){
    if(!take||!valid()||!write||action('extract').disabled)return;
    stopPlayback();discard();const id=revision;
    const active=()=>id===revision&&valid()&&!!take;
    trace.hidden=false;action('extract').disabled=true;action('write').hidden=true;
    set(summary,'本機整理音高與拍點…');set(find('[data-change]'),'');
    try{
      const data=await humNotes(take,ctx.sampleRate,bpm,prefs.shift,+ctrl('offset').value/1000,active);
      if(!active())return;
      if(!data?.count){
        set(summary,data?.skipped?'音高超出樂譜範圍，請調整升降調。':'沒有聽到穩定的音高，可以試著拉長尾音。');
      }else{
        pending=data.notes;
        set(summary,'四小節 · '+data.count+' 音 · 八分音符對齊');
        for(const n of pending){
          const mark=document.createElement('span');
          mark.style.gridColumn='span '+n.duration;
          const rest=!!(n.rests&1);
          mark.textContent=rest?'·':noteName(n.pitch+prefs.shift);
          mark.setAttribute('aria-label',(rest?'休止':mark.textContent)+' '+n.duration/2+' 拍');
          motif.append(mark);
        }
        set(find('[data-change]'),(full?'已滿八段，取代第 '+(part+1)+' 段。':'接在第 '+(part+1)+' 段之後。')+
          '只寫入主旋律，音高不穩處留白。'+(data.skipped?'超出音域的音已略過。':'')+
          '確認後清除錄音，樂譜可復原。');
        action('write').hidden=false;action('write').disabled=false;
      }
      trace.scrollIntoView({block:'nearest'});
    }catch{if(active())set(summary,'無法整理旋律，錄音仍可試聽。');}
    finally{if(active())action('extract').disabled=false;}
  }
  async function play() {
    if (playback) return stopPlayback();
    try {
      const current = take;
      await ctx.resume();
      if (!valid() || !current || current !== take || playback) return;
      playback = ctx.createBufferSource();
      const audio = ctx.createBuffer(1,take.length,ctx.sampleRate);
      audio.copyToChannel(mix(),0); playback.buffer=audio;
      playback.connect(ctx.destination);
      playback.onended=stopPlayback;
      started=ctx.currentTime;
      playback.start();
      action('play').textContent='停止試聽';
      show('試聽中 · 麥克風已關閉'); set(heard,'');
    } catch { stopPlayback(); show('無法試聽，仍可匯出檔案。'); }
  }
  function save(dry) {
    if (!valid() || !take) return;
    const blob=monoWav(dry?take:mix(),ctx.sampleRate);
    const song={title:String(title||'星光小調').slice(0,34)+(dry?'－人聲':'－合唱')};
    const rights={origin:'local-score',vocal:'self',share:'private'};
    try { if(!singing.download({blob,song,rights},'wav'))show('未能匯出檔案。'); }
    catch {show('未能匯出檔案。');}
  }
  node.addEventListener('cancel',e=>{e.preventDefault();close();});
  node.addEventListener('close',close);
  node.addEventListener('input',e=>{
    if(e.target===checked)action('record').disabled = !checked.checked||!master;
    if(e.target===mode&&!work&&!take){
      checked.checked=false;action('record').disabled=true;
      ctrl('guide').value=free()?0:55;
      find('.wcp-pitches').style.visibility=free()?'hidden':'';
      show(free()?'只看拍點，不播放導唱':'麥克風已關閉');
    }
    if(e.target===ctrl('offset'))discard();
    if(e.target.matches('[data-mix]'))updateMix();
  });
  node.addEventListener('click',e=>{
    const key=e.target.closest('[data-take]')?.dataset.take;
    if (!valid()) return close();
    if (key==='leave')close();
    else if (key==='record')record();
    else if (key==='cancel')reset('已取消，沒有儲存。');
    else if (key==='play')play();
    else if (key==='extract')extract();
    else if (key==='write'&&pending&&!action('write').disabled){
      if(write(pending))close();
      else {discard();show('樂譜已更新，請重新開啟練唱。');}
    }
    else if (key==='reset')reset('已清除，可再錄一次。');
    else if (key==='dry'||key==='mix')save(key==='dry');
  });
  document.body.append(node);
  node.showModal();
  lease.signal.addEventListener('abort',close,{once:true});
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',close);
  timer = setInterval(update,50);
  reset('正在準備導唱');
  job = singing.perform(null,{prefs,score});
  job.promise.then(data=>{
    URL.revokeObjectURL(data.url);
    if (!valid())return close();
    master = data.blob;
    reset('麥克風已關閉');
  }).catch(()=>{if(!ended)reset('導唱未能合成，請確認音軌有聲音。');});
  return close;
}
