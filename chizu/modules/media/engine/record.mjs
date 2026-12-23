// 邊播邊錄：把影片一格一格畫到畫布上（可以加字幕、縮小、剪一段），再錄成新的檔案。
// 瀏覽器沒有「直接轉檔」這種功能，所以影片多長就要等多久；分頁也要留在前面。
import { oops, round3 } from './bytes.mjs';
import { canvasOf, knowLength, once, seek } from './video.mjs';
import { cutMkv, openMkv } from './mkv.mjs';

const VIDEO = [
  ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'MP4'],
  ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'MP4'],
  ['video/mp4', 'MP4'],
  ['video/webm;codecs=vp9,opus', 'WebM'],
  ['video/webm;codecs=vp8,opus', 'WebM'],
  ['video/webm', 'WebM']
];
const AUDIO = [
  ['audio/mp4;codecs=mp4a.40.2', 'M4A'],
  ['audio/mp4', 'M4A'],
  ['audio/webm;codecs=opus', 'WebM'],
  ['audio/ogg;codecs=opus', 'OGG'],
  ['audio/webm', 'WebM']
];
/** 這個瀏覽器錄得出哪種檔案 → { mime, name:'MP4'|'WebM', ext }，都不行回 null */
export function recordFormat(kind = 'video', want) {
  if (!globalThis.MediaRecorder) return null;
  const ok = (kind === 'audio' ? AUDIO : VIDEO).filter(([m]) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    }),
    hit = ok.find((x) => x[1] === want) || ok[0];
  return hit ? { mime: hit[0], name: hit[1], ext: hit[1].toLowerCase() } : null;
}
export const recordFormats = () => ['MP4', 'WebM'].filter((n) => recordFormat('video', n)?.name === n);
export const canBurn = () => !!recordFormat() && !!globalThis.HTMLCanvasElement?.prototype.captureStream;
const rateFor = (w, h, q) => Math.round(Math.min(16e6, Math.max(250e3, w * h * 30 * { high: 0.14, normal: 0.075, small: 0.035 }[q || 'normal'])));

/** 要在按下按鈕的那一刻呼叫：手機要使用者按了才准出聲音 */
export function soundGate() {
  const C = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!C) return null;
  const c = new C();
  c.resume?.().catch(() => {});
  return c;
}

/**
 * renderVideo(f, { from, to, width, quality, format, paint(ctx, 秒, w, h), sound, gate, onProgress(0～1, 還要幾秒), signal }) → { blob, ext, name, seconds, w, h }
 * f 可以是 { blob, name }。sound:false 不要聲音
 */
export async function renderVideo(
  f,
  { from = 0, to = Infinity, width = 0, quality = 'normal', format, paint, sound = true, gate, onProgress, signal } = {}
) {
  const fmt = recordFormat('video', format);
  if (!fmt || !canBurn()) throw oops('這個瀏覽器不能錄製畫面，沒辦法做出新的影片。用新版的 Chrome、Edge 或 Safari 打開再試。', 'unsupported');
  const url = URL.createObjectURL(f.blob),
    v = Object.assign(document.createElement('video'), { playsInline: true, preload: 'auto' }),
    audio = sound ? gate || soundGate() : null,
    keep = [];
  let rec = null,
    stopLoop = () => {};
  try {
    const ready = once(v, 'loadeddata', 30000, signal);
    v.src = url;
    await ready;
    const D = await knowLength(v, signal),
      end = Math.min(to, D);
    if (!v.videoWidth) throw oops('這個檔案沒有畫面。', 'unsupported');
    if (!(end > from)) throw oops('開始的時間要早於結束的時間。', 'input');
    const k = width ? Math.min(1, width / v.videoWidth) : 1,
      even = (n) => Math.max(2, Math.round((n * k) / 2) * 2),
      c = canvasOf(even(v.videoWidth), even(v.videoHeight)),
      g = c.getContext('2d', { alpha: false });
    g.imageSmoothingQuality = 'high';
    await seek(v, from, signal);
    const draw = () => {
      g.drawImage(v, 0, 0, c.width, c.height);
      paint?.(g, v.currentTime, c.width, c.height);
    };
    draw();
    const out = c.captureStream(30);
    if (audio) {
      const src = audio.createMediaElementSource(v),
        to = audio.createMediaStreamDestination();
      src.connect(to);
      keep.push(src, to);
      if (audio.state !== 'running') await audio.resume().catch(() => {});
      for (const t of to.stream.getAudioTracks()) out.addTrack(t);
    } else v.muted = true;
    const parts = [];
    rec = new MediaRecorder(out, { mimeType: fmt.mime, videoBitsPerSecond: rateFor(c.width, c.height, quality), audioBitsPerSecond: 128e3 });
    rec.ondataavailable = (e) => {
      if (e.data?.size) parts.push(e.data);
    };
    await new Promise((ok, no) => {
      let on = true;
      const done = (e) => {
        if (!on) return;
        on = false;
        stopLoop();
        if (rec.state === 'inactive') return e ? no(e) : ok();
        rec.onstop = () => (e ? no(e) : ok());
        rec.stop();
      };
      const tick = () => {
          if (!on) return;
          draw();
          const t = v.currentTime;
          onProgress?.(Math.min(1, (t - from) / (end - from)), Math.max(0, end - t));
          if (t >= end - 0.02 || v.ended) return done();
          next();
        },
        next = () => {
          if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick);
          else requestAnimationFrame(tick);
        };
      // 切到別的分頁時畫面會停住，錄製也一起停，回來再接著錄，才不會錄到一段靜止畫面
      const hide = () => {
          if (!on) return;
          if (document.hidden) {
            v.pause();
            if (rec.state === 'recording') rec.pause();
          } else {
            if (rec.state === 'paused') rec.resume();
            v.play().then(next, () => {});
          }
        },
        quit = () => done(Object.assign(new Error('已停止'), { name: 'AbortError', code: 'abort' })),
        guard = setInterval(() => {
          if (v.ended || v.currentTime >= end) done();
        }, 300);
      document.addEventListener('visibilitychange', hide);
      signal?.addEventListener('abort', quit);
      stopLoop = () => {
        clearInterval(guard);
        document.removeEventListener('visibilitychange', hide);
        signal?.removeEventListener('abort', quit);
        v.pause();
      };
      rec.onerror = () => done(oops('錄到一半中斷了，可能是記憶體不夠。先關掉其他分頁，或把畫面縮小一點再試。', 'limit'));
      v.onerror = () => done(oops('影片播到一半壞掉了，沒辦法錄完。', 'unsupported'));
      rec.start(1000);
      v.play().then(next, () => done(oops('瀏覽器擋下了播放。再按一次就可以開始。', 'gesture')));
    });
    let blob = new Blob(parts, { type: fmt.mime.split(';')[0] });
    if (!blob.size) throw oops('沒有錄到畫面，再試一次。', 'empty');
    if (fmt.name === 'WebM')
      blob = await openMkv(blob)
        .then((m) => cutMkv(m, {}))
        .then(
          (x) => new Blob([x.blob], { type: 'video/webm' }),
          () => blob
        ); // 瀏覽器錄的沒寫長度，補一份目錄才能拖進度條
    return { blob, ext: blob.type.includes('mp4') ? 'mp4' : 'webm', name: fmt.name, seconds: round3(end - from), w: c.width, h: c.height };
  } finally {
    stopLoop();
    v.pause();
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(url);
    keep.forEach((n) => n.disconnect());
    audio?.close?.().catch(() => {});
  }
}

/** 麥克風錄音。→ { stop() → Promise<{ blob, seconds, ext }>, pause, resume, cancel, level() 0～1, seconds(), stream } */
export async function recordMic({ deviceId, clean = true } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw oops('這個瀏覽器不能錄音，或網址不是安全連線（https）。', 'unsupported');
  const fmt = recordFormat('audio');
  if (!fmt) throw oops('這個瀏覽器不能錄音。', 'unsupported');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId, echoCancellation: clean, noiseSuppression: clean, autoGainControl: clean }
    });
  } catch (e) {
    throw oops(
      e.name === 'NotAllowedError'
        ? '麥克風沒有開放。到瀏覽器的網站設定，把麥克風改成允許。'
        : e.name === 'NotFoundError'
          ? '找不到麥克風。接上之後再試。'
          : '麥克風打不開，可能被別的程式用著。',
      'mic'
    );
  }
  const rec = new MediaRecorder(stream, { mimeType: fmt.mime, audioBitsPerSecond: 96e3 }),
    parts = [];
  rec.ondataavailable = (e) => {
    if (e.data?.size) parts.push(e.data);
  };
  const C = globalThis.AudioContext || globalThis.webkitAudioContext,
    ac = C && new C(),
    an = ac?.createAnalyser();
  if (an) {
    an.fftSize = 512;
    ac.createMediaStreamSource(stream).connect(an);
  }
  const buf = new Uint8Array(256);
  let ran = 0,
    since = performance.now();
  const close = () => {
    stream.getTracks().forEach((t) => t.stop());
    ac?.close().catch(() => {});
  };
  rec.start(1000);
  const seconds = () => (ran + (rec.state === 'recording' ? performance.now() - since : 0)) / 1000;
  return {
    stream,
    seconds,
    level: () => {
      if (!an) return 0;
      an.getByteTimeDomainData(buf);
      let m = 0;
      for (const x of buf) m = Math.max(m, Math.abs(x - 128));
      return Math.min(1, m / 90);
    },
    pause() {
      if (rec.state !== 'recording') return;
      ran += performance.now() - since;
      rec.pause();
    },
    resume() {
      if (rec.state !== 'paused') return;
      since = performance.now();
      rec.resume();
    },
    async stop() {
      const s = seconds();
      await new Promise((ok) => {
        rec.onstop = ok;
        if (rec.state === 'inactive') ok();
        else rec.stop();
      });
      close();
      let blob = new Blob(parts, { type: fmt.mime.split(';')[0] });
      if (fmt.name === 'WebM')
        blob = await openMkv(blob)
          .then((m) => cutMkv(m, { video: false }))
          .then(
            (x) => new Blob([x.blob], { type: 'audio/webm' }),
            () => blob
          );
      return { blob, seconds: s, ext: fmt.ext };
    },
    cancel() {
      if (rec.state !== 'inactive') rec.stop();
      close();
    }
  };
}
