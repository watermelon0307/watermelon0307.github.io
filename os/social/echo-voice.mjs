// Voice never uses an ICE candidate or a direct peer connection. Realtime
// transports only authenticated encrypted frames over a per-call capability.
// The publishable project key is sufficient; no user JWT or presence join.
export function endpoint() {
  const config = window.top.YOWEN_AUTH_CONFIG;
  const url = new URL('/realtime/v1/websocket', config.supabaseUrl);
  const key = config.supabasePublishableKey;
  if (
    url.protocol !== 'https:' ||
    !url.hostname.endsWith('.supabase.co') ||
    !key?.startsWith('sb_publishable_')
  )
    throw new Error('目前沒有安全的語音中繼。');
  url.protocol = 'wss:';
  url.searchParams.set('apikey', key);
  url.searchParams.set('vsn', '1.0.0');
  return url.href;
}
export function supported() {
  return !!(
    globalThis.AudioWorkletNode &&
    globalThis.AudioContext &&
    navigator.mediaDevices?.getUserMedia &&
    globalThis.WebSocket
  );
}
export function decodeAudio(frame) {
  const data = new Float32Array(960);
  for (let i = 0; i < data.length; i++) {
    const b = frame[i + 1] ^ 255;
    const value = (((b & 15) * 8 + 132) << ((b >> 4) & 7)) - 132;
    data[i] = (b & 128 ? -value : value) / 32768;
  }
  return data;
}
// Create the playback context in the initiating gesture. This is not a
// microphone request. Only a mutually accepted, authenticated call can start one.
export function prepareVoice({ valid, notice, failed }) {
  if (!supported()) throw new Error('此瀏覽器不支援加密語音，可以繼續文字交流。');
  const address = endpoint();
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  const prepared = Promise.all([
    ctx.resume(),
    ctx.audioWorklet.addModule(new URL('./echo-worklet.js', import.meta.url).href),
  ]).then(
    () => true,
    () => false,
  );
  let stream, capture, input, socket, channel, timer;
  let joined = false,
    pending = false,
    stopped = false,
    muted = false,
    audioReady = false;
  let lastBeat = 0,
    nextAt = 0,
    serial = 0,
    lastPeer = 0,
    joinedAt = 0,
    lastHello = 0,
    started = 0;
  let tx = Promise.resolve(),
    rx = Promise.resolve(),
    queue = 0,
    inbox = 0;
  const alive = () => !stopped && valid();
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    stream?.getTracks().forEach((track) => track.stop());
    if (capture) {
      capture.port.onmessage = null;
      capture.port.close();
      capture.disconnect();
    }
    input?.disconnect();
    if (socket) {
      socket.onmessage = socket.onopen = socket.onclose = socket.onerror = null;
      socket.close();
    }
    channel = null;
    ctx.close().catch(() => {});
  }
  function fail(message = '語音中繼已中斷，麥克風已關閉。') {
    if (stopped) return;
    stop();
    failed(message);
  }
  function wire(event, payload) {
    if (!alive() || socket?.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > 24576) {
      fail('網路壅塞，已停止語音。');
      return;
    }
    socket.send(JSON.stringify({ topic: channel.topic, event, payload, ref: String(++serial) }));
  }
  function send(frame) {
    if (!alive() || !joined || queue >= 4) return;
    queue++;
    tx = tx
      .then(async () => {
        if (!alive() || (frame[0] === 2 && muted)) return;
        const payload = await channel.seal(frame);
        if (!alive() || (frame[0] === 2 && muted)) return;
        wire('broadcast', { type: 'broadcast', event: 'echo', payload });
      })
      .catch(() => fail())
      .finally(() => {
        queue--;
        frame.fill(0);
      });
  }
  function play(frame) {
    if (!alive() || !audioReady || ctx.state !== 'running') return;
    // Bound the jitter buffer. Never spool a backlog of a private call.
    const now = ctx.currentTime;
    if (nextAt - now > 0.48) return;
    if (nextAt < now + 0.005) nextAt = now + 0.13;
    const packet = ctx.createBuffer(1, 960, 8000);
    packet.copyToChannel(decodeAudio(frame), 0);
    const source = ctx.createBufferSource();
    source.buffer = packet;
    source.connect(ctx.destination);
    source.start(nextAt);
    nextAt += packet.duration;
  }
  async function startCapture() {
    if (pending || stream || !alive()) return;
    pending = true;
    try {
      if (!(await prepared)) return fail('此瀏覽器無法啟用語音處理。');
      if (!alive()) return stop();
      notice('請允許使用麥克風');
      const media = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!alive()) {
        media.getTracks().forEach((track) => track.stop());
        return stop();
      }
      stream = media;
      const track = media.getAudioTracks()[0];
      if (!track) throw new Error();
      track.enabled = !muted;
      track.onended = () => fail('麥克風已中斷。');
      input = ctx.createMediaStreamSource(media);
      capture = new AudioWorkletNode(ctx, 'warmth-echo-voice', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      capture.port.onmessage = ({ data }) => {
        if (alive() && !muted) send(data);
      };
      capture.port.postMessage(muted);
      // The worklet output is always silence. Do not monitor the local mic.
      input.connect(capture);
      capture.connect(ctx.destination);
      audioReady = true;
      send(Uint8Array.of(1));
      notice('加密通話中');
    } catch {
      fail('無法使用麥克風，語音已停止。');
    }
  }
  function receive(event) {
    if (!alive() || typeof event.data !== 'string' || event.data.length > 3072) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg?.topic !== channel.topic) return;
    if (msg.event === 'phx_error' || msg.event === 'phx_close') return fail();
    if (msg.event === 'phx_reply' && msg.ref === '1') {
      if (msg.payload?.status !== 'ok') return fail();
      joined = true;
      joinedAt = Date.now();
      lastHello = joinedAt;
      send(Uint8Array.of(1));
      return;
    }
    if (!joined || msg.event !== 'broadcast' || msg.payload?.event !== 'echo' || inbox >= 6) return;
    inbox++;
    rx = rx
      .then(async () => {
        if (!alive()) return;
        const frame = await channel.open(msg.payload.payload);
        if (!alive()) return;
        try {
          if (frame[0] === 1 && frame.length === 1) {
            lastPeer = Date.now();
            if (!pending) {
              send(Uint8Array.of(1));
              void startCapture();
            }
          } else if (frame[0] === 2 && frame.length === 961 && lastPeer) {
            lastPeer = Date.now();
            play(frame);
          }
        } finally {
          frame.fill(0);
        }
      })
      .catch(() => {
        /* Unauthenticated or old packet. It cannot extend liveness. */
      })
      .finally(() => {
        inbox--;
      });
  }
  return {
    stop,
    mute(value) {
      muted = !!value;
      if (stream) for (const track of stream.getAudioTracks()) track.enabled = !muted;
      capture?.port.postMessage(muted);
      return muted;
    },
    async join(keys, nonce) {
      if (stopped || started) return;
      started = Date.now();
      notice('正在確認雙方加密連線');
      try {
        const voice = await keys.audio(nonce);
        if (!alive()) return stop();
        channel = voice;
        socket = new WebSocket(address);
        socket.onopen = () =>
          wire('phx_join', {
            config: { private: false, broadcast: { ack: false, self: false }, presence: { enabled: false } },
          });
        socket.onmessage = receive;
        socket.onclose = socket.onerror = () => fail();
        timer = setInterval(() => {
          if (!alive()) return stop();
          const t = Date.now();
          if (
            (!joined && t - started > 10000) ||
            (joined && t - (lastPeer || joinedAt) > (lastPeer ? 6500 : 12000))
          )
            return fail();
          if (!audioReady && t - started > 35000) return fail('沒有取得麥克風授權，已停止通話。');
          if (joined && t - lastBeat > 20000) {
            lastBeat = t;
            if (socket.readyState === WebSocket.OPEN)
              socket.send(
                JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++serial) }),
              );
          }
          if (joined && t - lastHello > 1500) {
            lastHello = t;
            send(Uint8Array.of(1));
          }
        }, 500);
      } catch {
        fail();
      }
    },
  };
}
