// Encrypted audio for a small stage. The public relay sees size, timing, an
// opaque random topic and short-lived actor IDs. Never send an account token,
// a profile, a chat message, a moderation command or a raw audio sample there.
import { openSession } from '../echo-keys.mjs';
import { decodeAudio, endpoint, supported } from '../echo-voice.mjs';

const id = (v) => typeof v === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);
const stopTracks = (stream) =>
  stream?.getTracks().forEach((t) => {
    t.onended = t.onmute = null;
    t.stop();
  });
export function prepareStageVoice({ valid, notice, fail, wake }) {
  if (!supported()) throw new Error('此瀏覽器不支援加密語音。');
  const address = endpoint();
  // Unlock playback in the listening gesture. The microphone is not opened here.
  const audio = new AudioContext({ latencyHint: 'interactive' });
  const gain = audio.createGain();
  gain.gain.value = 0.8;
  gain.connect(audio.destination);
  const loaded = Promise.all([
    audio.resume(),
    audio.audioWorklet.addModule(new URL('../echo-worklet.js', import.meta.url).href),
  ]).then(
    () => true,
    () => false,
  );
  const peers = new Map();
  let stopped = false,
    ready = false,
    connected = false,
    topic,
    self,
    room,
    active = false;
  let socket,
    timer,
    stream,
    input,
    source,
    serial = 0,
    record = 0,
    beat = 0,
    ack = 0,
    ackRef,
    lastWake = 0,
    queued = 0,
    lastRoster = 0;
  let sending = Promise.resolve();
  const alive = () => !stopped && valid();
  const live = () => alive() && ready && performance.now() - lastRoster < 6500;
  const listening = () => live() && audio.state === 'running' && gain.gain.value > 0;

  // A local preview never reaches the sender. For a broadcast, capture the
  // current seat grant and restore neither playback nor permission on rejoin.
  let karaoke = false,
    deck,
    tuner;
  const canSing = () => {
    const track = stream?.getAudioTracks()[0];
    return (
      karaoke &&
      live() &&
      active &&
      input &&
      source &&
      track?.enabled &&
      !track.muted &&
      track.readyState === 'live'
    );
  };
  function stopMusic() {
    const was = deck;
    deck = null;
    if (!was) return;
    was.player.pause();
    was.player.onended = was.player.onerror = null;
    was.track.disconnect();
    was.level.disconnect();
    was.player.removeAttribute('src');
    was.player.load();
    URL.revokeObjectURL(was.url);
    was.finish();
  }
  function stopTuner() {
    if (!tuner) return;
    try {
      source?.disconnect(tuner);
    } catch {}
    tuner.disconnect();
    tuner = null;
  }
  const mixer = {
    get sharing() {
      return !!deck?.shared;
    },
    get canShare() {
      return !!canSing();
    },
    get playing() {
      return !!deck && !deck.player.paused;
    },
    get seconds() {
      return deck?.player.currentTime || 0;
    },
    get duration() {
      return deck?.player.duration || 0;
    },
    stop: stopMusic,
    seek(time) {
      if (deck && Number.isFinite(time) && Number.isFinite(deck.player.duration))
        deck.player.currentTime = Math.min(deck.player.duration, Math.max(0, time));
    },
    volume(value) {
      if (deck && Number.isFinite(value))
        deck.level.gain.setTargetAtTime(Math.max(0, Math.min(0.85, value)), audio.currentTime, 0.012);
    },
    permit(shared) {
      if (!karaoke || !live() || (shared ? !canSing() : active)) return;
      const epoch = record;
      let used = false;
      return async (file, offset, volume, finish) => {
        if (used || !karaoke || !live() || (shared ? !canSing() || epoch !== record : active)) return false;
        used = true;
        stopMusic();
        const player = new Audio(),
          track = audio.createMediaElementSource(player),
          level = audio.createGain();
        const url = URL.createObjectURL(file);
        const item = (deck = { player, track, level, shared, url, finish });
        try {
          player.playsInline = true;
          player.preload = 'auto';
          player.onended = player.onerror = () => {
            if (deck === item) stopMusic();
          };
          track.connect(level);
          level.channelCount = 1;
          level.channelCountMode = 'explicit';
          level.gain.value = 0;
          mixer.volume(volume);
          level.connect(gain);
          // Feed the same clock to the monitor and the existing encrypted
          // microphone path. No remote samples are fed back to the room.
          if (shared) level.connect(input);
          player.src = url;
          if (offset > 0 && Number.isFinite(offset)) player.currentTime = offset;
          await Promise.all([audio.resume(), player.play()]);
          if (deck !== item) return false;
          if (!live() || (shared ? !canSing() || epoch !== record : active)) {
            stopMusic();
            return false;
          }
          return true;
        } catch {
          if (deck === item) stopMusic();
          return false;
        }
      };
    },
    listen(enabled) {
      stopTuner();
      if (!enabled || !canSing()) return;
      // Only the user's already authorized microphone reaches the analyzer.
      const tap = (tuner = audio.createAnalyser());
      tap.fftSize = 2048;
      const samples = new Float32Array(tap.fftSize);
      source.connect(tap);
      return (evaluate) => {
        if (!canSing() || tuner !== tap) return null;
        tap.getFloatTimeDomainData(samples);
        try {
          return evaluate(samples, audio.sampleRate);
        } finally {
          samples.fill(0);
        }
      };
    },
  };
  function silence() {
    if (deck?.shared) stopMusic();
    stopTuner();
    ++record;
    active = false;
    if (input) {
      input.port.onmessage = null;
      input.port.close();
      input.disconnect();
      input = null;
    }
    source?.disconnect();
    source = null;
    stopTracks(stream);
    stream = null;
  }
  function detach(p) {
    peers.delete(p.id);
    p.out.disconnect();
    p.pipe = null;
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    stopMusic();
    silence();
    if (socket) {
      socket.onclose = socket.onerror = socket.onopen = socket.onmessage = null;
      socket.close();
    }
    for (const p of peers.values()) detach(p);
    gain.disconnect();
    audio.close().catch(() => {});
  }
  function close(message = '房間連線中斷，已停止語音。') {
    if (stopped) return;
    stop();
    fail(message);
  }
  function send(event, payload, channel = topic) {
    if (!alive() || socket?.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > 120000) return close('網路壅塞，已停止收音與播放。');
    const ref = String(++serial);
    socket.send(JSON.stringify({ topic: channel, event, payload, ref }));
    return ref;
  }
  function changed() {
    if (ready) send('broadcast', { type: 'broadcast', event: 'refresh', payload: {} });
  }
  function handoff(frame, epoch) {
    if (!live() || !active || queued >= 3 || epoch !== record) {
      frame.fill(0);
      return;
    }
    queued++;
    sending = sending
      .then(async () => {
        if (!live() || !active || epoch !== record) return;
        const targets = [...peers.values()].filter((p) => p.pipe);
        const encrypted = await Promise.all(targets.map(async (p) => [p, await p.pipe.seal(frame)]));
        if (!live() || !active || epoch !== record) return;
        // Check again after encryption. A listener may have been removed meanwhile.
        const parts = encrypted.filter(([p]) => peers.get(p.id) === p).map(([p, value]) => [p.id, value]);
        if (parts.length)
          send('broadcast', {
            type: 'broadcast',
            event: 'voice',
            payload: { from: self, packets: Object.fromEntries(parts) },
          });
      })
      .catch(() => close('語音加密中斷，已關閉麥克風。'))
      .finally(() => {
        queued--;
        frame.fill(0);
      });
  }
  // This method is only called after the user pressed the microphone button
  // and the server re-confirmed their active speaker seat. It is never retried.
  async function capture() {
    if (!live() || stream) return false;
    stopMusic();
    const epoch = ++record;
    let pending;
    try {
      if (!(await loaded) || !live() || record !== epoch) return false;
      pending = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!live() || epoch !== record) {
        stopTracks(pending);
        return false;
      }
      const track = pending.getAudioTracks()[0];
      if (!track || track.readyState !== 'live') throw new Error();
      stopMusic();
      stream = pending;
      track.onended = () => close('麥克風已中斷，已離開房間。');
      if (karaoke)
        track.onmute = () => {
          if (stream === pending) {
            stopMusic();
            stopTuner();
            notice();
          }
        };
      source = audio.createMediaStreamSource(stream);
      input = new AudioWorkletNode(audio, 'warmth-echo-voice', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      input.port.onmessage = ({ data }) => handoff(data, epoch);
      input.onprocessorerror = () => close('收音失敗，麥克風已關閉。');
      source.connect(input);
      input.connect(audio.destination);
      active = true;
      return true;
    } catch {
      stopTracks(pending);
      if (epoch === record) silence();
      return false;
    }
  }
  function play(p, frame) {
    if (!listening() || !p.mic || peers.get(p.id) !== p || frame.length !== 961 || frame[0] !== 2) return;
    const now = audio.currentTime;
    if (p.next - now > 0.48) return;
    if (p.next < now + 0.005) p.next = now + 0.13;
    const data = audio.createBuffer(1, 960, 8000);
    data.copyToChannel(decodeAudio(frame), 0);
    const node = audio.createBufferSource();
    node.buffer = data;
    node.connect(p.out);
    node.start(p.next);
    p.next += data.duration;
  }
  function receive(event) {
    if (!alive() || typeof event.data !== 'string' || event.data.length > 28672) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (
      msg?.topic === 'phoenix' &&
      msg.event === 'phx_reply' &&
      msg.ref === ackRef &&
      msg.payload?.status === 'ok'
    ) {
      ack = performance.now();
      return;
    }
    if (msg?.topic !== topic) return;
    if (msg.event === 'phx_error' || msg.event === 'phx_close') return close();
    if (msg.event === 'phx_reply' && msg.ref === '1' && !ready) {
      if (msg.payload?.status !== 'ok') return close();
      ready = true;
      ack = beat = performance.now();
      notice(true);
      changed();
      return;
    }
    if (!live() || msg.event !== 'broadcast') return;
    if (msg.payload?.event === 'refresh') {
      // A hint can prompt a bounded refetch. It can never change permissions.
      if (performance.now() - lastWake > 800) {
        lastWake = performance.now();
        wake();
      }
      return;
    }
    if (msg.payload?.event !== 'voice') return;
    const { from, packets } = msg.payload.payload || {};
    const packet = packets?.[self],
      p = peers.get(from);
    if (!packet || !p?.pipe || !p.mic || p.inbox >= 5) return;
    p.inbox++;
    const pipe = p.pipe;
    p.rx = p.rx
      .then(async () => {
        if (!live() || peers.get(p.id) !== p) return;
        const frame = await pipe.open(packet);
        try {
          play(p, frame);
        } finally {
          frame.fill(0);
        }
      })
      .catch(() => {
        /* Discard unauthenticated, repeated or late frames. */
      })
      .finally(() => p.inbox--);
  }
  async function refresh(own, state) {
    if (!alive()) return;
    const mine = state.members.find((m) => m.id === self);
    if (
      state.id !== room ||
      state.self !== self ||
      topic !== 'realtime:warmth-stage-v1-' + state.channel ||
      !mine ||
      mine.key !== own.pub ||
      state.members.length > 16 ||
      !state.members.every((m) => id(m.id))
    )
      throw new Error('房間驗證已失效。');
    karaoke = state.kind === 'sing';
    if (deck && (!karaoke || (deck.shared && !canSing()))) stopMusic();
    if (!mine.mic || !mine.seat || mine.held) silence();
    // Apply removals and muting synchronously, before any asynchronous imports.
    for (const p of peers.values()) {
      const m = state.members.find((m) => m.id === p.id);
      if (!m) {
        detach(p);
        continue;
      }
      if (m.key !== p.key) throw new Error('參與者金鑰已改變。');
      p.mic = !!(m.mic && m.seat && !m.held);
      p.out.gain.value = p.mic && !p.muted ? 1 : 0;
    }
    await Promise.all(
      state.members
        .filter((m) => m.id !== self && !peers.has(m.id))
        .map(async (m) => {
          const p = {
            id: m.id,
            key: m.key,
            mic: !!(m.mic && m.seat && !m.held),
            rx: Promise.resolve(),
            inbox: 0,
            next: 0,
            out: audio.createGain(),
            muted: false,
          };
          p.out.connect(gain);
          peers.set(p.id, p);
          const keys = await openSession(own, { room, topic: 'party', key: p.key, first: self < p.id });
          const pipe = await keys.audio(room);
          if (!alive() || peers.get(p.id) !== p) return;
          p.code = keys.code;
          p.pipe = pipe;
        }),
    );
    if (alive()) lastRoster = performance.now();
  }
  return {
    get mixer() {
      return karaoke ? mixer : null;
    },
    stop,
    silence,
    capture,
    refresh,
    changed,
    get ready() {
      return live();
    },
    get active() {
      return active;
    },
    compare: (id) => peers.get(id)?.code,
    mute(id, value) {
      const p = peers.get(id);
      if (p) {
        p.muted = value;
        p.out.gain.value = p.mic && !value ? 1 : 0;
      }
    },
    muted: (id) => !!peers.get(id)?.muted,
    volume(value) {
      gain.gain.value = Math.min(1, Math.max(0, value));
    },
    async join(own, state) {
      if (connected || !alive()) return;
      connected = true;
      if (!id(state.channel) || !id(state.self) || !id(state.id)) throw new Error('無法驗證房間。');
      self = state.self;
      room = state.id;
      topic = 'realtime:warmth-stage-v1-' + state.channel;
      const start = performance.now();
      timer = setInterval(() => {
        if (!alive()) return close('已停止房間語音。');
        const now = performance.now();
        if ((!ready && now - start > 10500) || (ready && (now - lastRoster > 6500 || now - ack > 22000)))
          return close();
        if (ready && now - beat > 9000) {
          beat = now;
          ackRef = send('heartbeat', {}, 'phoenix');
        }
      }, 350);
      await refresh(own, state);
      if (!(await loaded) || audio.state !== 'running') throw new Error('瀏覽器無法啟動音效，請重新進房。');
      if (!alive()) return;
      socket = new WebSocket(address);
      socket.onopen = () =>
        send('phx_join', {
          config: { private: false, broadcast: { ack: false, self: false }, presence: { enabled: false } },
        });
      socket.onmessage = receive;
      socket.onerror = socket.onclose = () => close();
    },
  };
}
