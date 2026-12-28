// 私聊語音條與文字朗讀共用。單次合成，逐塊餵給 MP3 解碼器；不支援時沿用完整音檔。
(function () {
  'use strict';
  const mime = 'audio/mpeg';
  // Pausing is immediate. A synchronous reset while a decoder is opening
  // can block WebKit's main thread. Let it finish reading the header before
  // resetting, and never interfere with a new play on the same element.
  function release(audio) {
    audio.onplaying = audio.onended = audio.onerror = null;
    if (!audio.hasAttribute('src')) return;
    audio.pause();
    const opening = !audio.readyState && audio.networkState === audio.NETWORK_LOADING;
    audio.removeAttribute('src');
    if (!opening) { audio.load(); return; }
    let timer;
    function clear() {
      clearTimeout(timer);
      audio.removeEventListener('loadedmetadata', ready);
      audio.removeEventListener('error', clear);
      audio.removeEventListener('emptied', clear);
    }
    function reset() {
      clear();
      if (audio.readyState && !audio.hasAttribute('src') && !audio.srcObject) audio.load();
    }
    function ready() {
      clear();
      timer = setTimeout(reset, 0);
    }
    audio.addEventListener('loadedmetadata', ready);
    audio.addEventListener('error', clear);
    audio.addEventListener('emptied', clear);
    timer = setTimeout(reset, 1500);
  }
  function sourceType() {
    for (const C of [window.MediaSource, window.ManagedMediaSource]) {
      try { if (C?.isTypeSupported?.(mime)) return C; } catch { /* try the next decoder */ }
    }
    return null;
  }
  function supported() {
    return !!(window.AbortController && window.ReadableStream && sourceType());
  }
  function streamed(r) {
    return r && r.body && r.body.getReader && r.headers?.get?.('x-yw-tts-stream') === '1' && supported();
  }

  // 僅在呼叫端建立的這一輪有效。切換訊息時，舊的 play()、讀取與解碼事件都不能碰新播放器。
  function play(audio, response, opt) {
    const reader = response.body.getReader(), signal = opt.signal;
    let source, buffer, url, watchdog, stalled, complete, stopped = false, started = false;
    // Chat can request the original file for reuse or waveform analysis.
    // A preview needs the complete body only until the first audible frame.
    const retain = typeof opt.complete==='function';
    let parts = [], pending = [], received = false, hasAudio = false;
    const oldRemote = audio.disableRemotePlayback;
    const oldOut = audio.getAttribute('data-yw-voice-out');
    function detach() {
      clearTimeout(watchdog);
      audio.onplaying = audio.onended = audio.onerror = null;
      if (source) source.onsourceopen = source.onsourceclose = null;
      if (buffer) buffer.onupdateend = buffer.onerror = null;
      if (url) {
        release(audio);
        URL.revokeObjectURL(url);
        url = '';
      }
      if (oldOut == null) audio.removeAttribute('data-yw-voice-out');
      else audio.setAttribute('data-yw-voice-out', oldOut);
      audio.disableRemotePlayback = oldRemote;
      source = buffer = null;
      pending = [];
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(stalled);
      signal.removeEventListener('abort', stop);
      if (!received) reader.cancel().catch(() => {});
      detach();
      parts = [];
    }
    function fail() {
      if (stopped) return;
      stop();
      opt.failed(started);
    }
    // 尚未發聲才可改播同一份完整資料。已發聲後斷線，不從頭重播或再送一次合成。
    function fallback() {
      if (stopped) return;
      if (started) return fail();
      if (source) detach();
      if (received) {
        stop();
        opt.fallback(complete);
      }
    }
    function drain() {
      if (!buffer || buffer.updating || stopped) return;
      try {
        if (pending.length) buffer.appendBuffer(pending.shift());
        else if (received && source.readyState === 'open') {
          buffer.onupdateend = null;
          source.endOfStream();
        }
      } catch (_) { fallback(); }
    }
    async function read() {
      try {
        while (!stopped) {
          stalled = setTimeout(fail, 30000);
          const {done, value} = await reader.read();
          clearTimeout(stalled);
          if (stopped) return;
          if (done) break;
          if (!value.byteLength) continue;
          hasAudio=true;
          if (retain || !started) parts.push(value);
          if (source) { pending.push(value); drain(); }
        }
        if (stopped) return;
        if (!hasAudio) return fail();
        if (retain || !started) complete = new Blob(parts, {type: mime});
        parts = [];
        received = true;
        if (!source) return fallback();
        if (retain) opt.complete(complete);
        drain();
      } catch (_) { fail(); }
      finally { reader.releaseLock(); }
    }
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, {once:true});
    try {
      const C = sourceType();
      source = new C();
      source.onsourceopen = function () {
        if (!source || buffer) return;
        try {
          buffer = source.addSourceBuffer(mime);
          buffer.onupdateend = drain;
          buffer.onerror = fallback;
          drain();
        } catch (_) { fallback(); }
      };
      source.onsourceclose = fallback;
      // MediaSource 只能附著在一個元素上，不能交給外殼的第二個播放器。
      audio.setAttribute('data-yw-voice-out', 'off');
      audio.disableRemotePlayback = true;
      audio.onplaying = function () {
        if (!source || stopped) return;
        started = true;
        if (!retain) { parts = []; complete = null; }
        clearTimeout(watchdog);
        opt.started();
      };
      audio.onended = function () {
        if (!received) return fail();
        const duration = audio.duration;
        stop();
        opt.ended(duration);
      };
      audio.onerror = fallback;
      url = URL.createObjectURL(source);
      audio.src = url;
      audio.defaultPlaybackRate = audio.playbackRate = opt.rate;
      watchdog = setTimeout(fallback, 10000);
      const promise = audio.play();
      if (promise) promise.catch(() => { if (source) fallback(); });
    } catch (_) { fallback(); }
    read();
  }
  // The two voice editors each have a local play/stop state. Share the
  // transport, initial decoder fallback and interruption policy with chat.
  // This function consumes one response, never issues a second request.
  function preview(owner, response, events) {
    if (!streamed(response)) return response.blob();
    clearTimeout(owner.timeout);
    const active=()=>events.current() && !owner.controller.signal.aborted;
    const audio=owner.audio=new Audio();
    play(audio,response,{
      signal:owner.controller.signal, rate:1,
      started() {
        if (!active() || owner.st==='play') return;
        owner.st='play';
        owner.t0=performance.now();
        events.started();
      },
      fallback(blob) {
        if (!active()) return;
        owner.audio=null;
        events.fallback(blob);
      },
      ended() { if (active()) events.stop(); },
      failed(heard) {
        if (!active()) return;
        events.stop();
        events.error?.(heard?'試聽中斷了，請再試一次。':'這個聲音目前無法試聽。');
      }
    });
    return null;
  }
  window.YWVoiceStream = { supported, streamed, play, preview, release };
})();
