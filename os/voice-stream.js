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
  // A local API response can already be in this document while its body
  // is still being produced in the parent. Abort the reader explicitly.
  // An idle deadline measures time since the last non-empty packet, not
  // the total length of an utterance. No second synthesis is requested.
  async function readClip(response, signal) {
    if (!response.body?.getReader || !signal) return response.blob();
    const reader = response.body.getReader(), chunks = [];
    let timer, expired = false, deadline = performance.now() + 30000;
    const cancel = () => { reader.cancel().catch(() => {}); };
    function check() {
      const left = deadline - performance.now();
      if (left > 0) timer = setTimeout(check,left);
      else { expired = true; cancel(); }
    }
    signal.addEventListener('abort',cancel,{once:true});
    try {
      if (signal.aborted) { cancel(); return null; }
      timer = setTimeout(check,30000);
      for (;;) {
        const {done,value} = await reader.read();
        if (signal.aborted) return null;
        if (expired) throw new Error('Audio download stalled');
        if (done) return new Blob(chunks,{type:response.headers.get('content-type') || ''});
        if (value?.byteLength) {
          chunks.push(value);
          deadline = performance.now() + 30000;
        }
      }
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      reader.releaseLock();
    }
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
    const signal = opt.signal;
    // A stale result may arrive after the same audio element was reassigned.
    // Discard its body without locking it or resetting the current player.
    if (signal.aborted) { response.body.cancel().catch(() => {}); return; }
    const reader = response.body.getReader();
    let source, buffer, url, watchdog, stalled, complete, stopped = false, started = false;
    // Chat can request the original file for reuse or waveform analysis.
    // A preview needs the complete body only until the first audible frame.
    let retain = typeof opt.complete === 'function', size = 0;
    const maxBytes = opt.maxCompleteBytes ?? Infinity;
    // A minimized call no longer needs an extra copy for its waveform.
    // Chat caches and the pre-playback fallback retain their normal data.
    function trimPlayed() {
      if (retain && started && opt.keepComplete && !opt.keepComplete()) {
        retain = false;
        parts = [];
      }
    }
    let parts = [], pending = [], received = false, hasAudio = false;
    let queued = 0, resume, deadline;
    function clearQueue() {
      pending = [];
      queued = 0;
      resume?.();
      resume = null;
    }
    // Never delay an idle decoder. Only join fragments that arrived while it
    // was busy. Full-size chunks pass through without another copy.
    function packet() {
      if (pending.length === 1) return pending[0];
      const joined = new Uint8Array(queued);
      let offset = 0;
      for (const chunk of pending) { joined.set(chunk,offset); offset += chunk.byteLength; }
      return joined;
    }
    function checkStall() {
      const left = deadline - performance.now();
      if (left > 0) stalled = setTimeout(checkStall,left);
      else fail();
    }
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
      clearQueue();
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
        if (pending.length) {
          buffer.appendBuffer(packet());
          deadline = performance.now() + 30000;
          clearQueue();
        } else if (received && source.readyState === 'open') {
          buffer.onupdateend = null;
          source.endOfStream();
          clearTimeout(stalled);
        }
      } catch (_) { fallback(); }
    }
    async function read() {
      try {
        deadline = performance.now() + 30000;
        stalled = setTimeout(checkStall,30000);
        while (!stopped) {
          const {done, value} = await reader.read();
          if (stopped) return;
          if (done) break;
          if (!value.byteLength) continue;
          deadline = performance.now() + 30000;
          hasAudio=true;
          // Cap the additional replay copy, never the bytes being played.
          // Keep fallback bytes until we hear the first frame.
          trimPlayed();
          if (retain && (size += value.byteLength) > maxBytes) {
            retain = false;
            if (started) parts = [];
          }
          if (retain || !started) parts.push(value);
          // Pull only one batch ahead. Stop and decode fallback wake the
          // reader too, even if the media element never fires updateend.
          if (pending.length && (queued + value.byteLength > 32768 || pending.length >= 2048)) {
            await new Promise(resolve => { resume = resolve; });
          }
          if (source && !stopped) {
            pending.push(value);
            queued += value.byteLength;
            drain();
          }
        }
        if (stopped) return;
        if (!hasAudio) return fail();
        trimPlayed();
        if (retain || !started) complete = new Blob(parts, {type: mime});
        parts = [];
        received = true;
        if (!source) return fallback();
        if (retain) opt.complete(complete);
        else opt.buffered?.();
        if (started) complete = null;
        drain();
      } catch (_) { fail(); }
      finally {
        // The final decoder update may still be pending at EOF.
        if (stopped || !source) clearTimeout(stalled);
        reader.releaseLock();
      }
    }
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
        if (!source || stopped || started) return;
        started = true;
        trimPlayed();
        if (!retain) parts = [];
        complete = null;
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
    if (!streamed(response)) return readClip(response,owner.controller.signal);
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
  window.YWVoiceStream = { supported, streamed, play, preview, release, readClip };
})();
