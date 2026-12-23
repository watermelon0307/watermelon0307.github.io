// 把整段聲音變成文字。切成一段一段送，每一段好了就先存；可以停、可以隔天再接著做。
// 工作在模組裡跑，換到別頁也會繼續。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';
import { oops } from './engine/bytes.mjs';
import { fileOf, setQuiet, wavesOf } from './data.mjs';
import { tidy } from './logic.mjs';

export const running = signal({}); // { 影音 id: { state:'run'|'pause'|'error', done(秒), total(秒), step, error, steps } }
const stops = new Map(),
  set = (id, p) => {
    running.value = { ...running.peek(), [id]: p && { ...running.peek()[id], ...p } };
    if (!p) {
      const { [id]: _, ...rest } = running.peek();
      running.value = rest;
    }
  };
export const jobOf = (id) => running.value[id] || null;
const PART = 600; // 一段最多十分鐘：太長的服務會拒收，斷線也只要重做一段

/** 先說大約多少 → { seconds, parts, ear, local, text }。沒有會聽的模型會丟 code 'none' 並附 steps */
export async function plan(o, { own, name } = {}) {
  const [{ earOf }, { isLocal }] = await Promise.all([import('./engine/speech.mjs'), import('../../ai/providers.mjs')]),
    ear = await earOf({ own, name }),
    left = Math.max(0, (o.duration || 0) - (o.job?.done || 0)),
    parts = Math.max(1, Math.ceil(left / PART)),
    local = isLocal(ear.provider);
  return {
    seconds: left,
    parts,
    ear,
    local,
    text: `約 ${Math.max(1, Math.round(left / 60))} 分鐘的聲音${parts > 1 ? `，分 ${parts} 段` : ''}${local ? '，在你自己的電腦上處理' : `，會送到「${ear.provider.name}」`}`
  };
}

/** 開始，或從上次停的地方接著做。做完回逐字稿 */
export async function transcribe(id, { lang = '', own, name, ear, fresh = false } = {}) {
  if (stops.has(id)) return null;
  const stop = new AbortController();
  stops.set(id, stop);
  const signal = stop.signal,
    o = store.peek(id),
    again = !fresh && o.job?.kind === 'hear' && o.job.done > 0;
  let lines = again ? [...(o.transcript || [])] : [],
    done = again ? o.job.done : 0;
  try {
    const S = await import('./engine/speech.mjs'),
      A = await import('./engine/audio.mjs');
    ear ||= await S.earOf({ own, name });
    lang ||= again ? o.job.lang || '' : '';
    set(id, { state: 'run', done, total: o.duration || 0, step: '正在準備聲音', error: '', steps: null });
    const f = await fileOf(o),
      src = await A.audioSource(f, { signal }),
      total = src?.seconds || o.duration || 0,
      quiet = src && total > PART ? A.quietSpots(await wavesOf(id, null, { signal }).catch(() => new Uint8Array())) : [];
    set(id, { total });
    const cutNear = (t) => {
        const hit = quiet
          .map(([a, b]) => (a + b) / 2)
          .filter((x) => x > t - 45 && x < t + 5)
          .sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0];
        return hit ?? t;
      },
      queue = src ? null : (await A.speechParts(f, { minutes: PART / 60, max: S.MAX_BYTES, signal })).filter((p) => p.from + p.seconds > done + 1);
    for (;;) {
      signal.throwIfAborted();
      let part, from, to;
      if (queue) {
        part = queue.shift();
        if (!part) break;
        from = part.from;
        to = from + part.seconds;
      } else {
        if (done >= total - 0.3) break;
        from = done;
        to = total - from > PART * 1.15 ? cutNear(from + PART) : total;
        part = await piece(A, S, src, f, from, to);
      }
      set(id, { step: '正在聽', done });
      const r = await retry(() => S.hear(ear, part, { lang, signal }), signal),
        base = part.start ?? from;
      lines = lines.concat(readParts(r, base, to));
      done = to;
      S.rememberEar(ear);
      store.update(
        id,
        {
          transcript: tidy(lines, total),
          transcriptFrom: { by: 'model', model: ear.model, name: ear.provider.name, at: nowISO() },
          job: done >= total - 0.3 && !queue?.length ? null : { kind: 'hear', done, total, lang, provider: ear.provider.id, model: ear.model }
        },
        { undo: false }
      );
      set(id, { done });
    }
    if (!lines.length) throw oops('這段聲音聽不出內容，可能沒有人聲，或聲音太小。', 'empty');
    setQuiet(id, { job: null });
    set(id, null);
    return store.peek(id).transcript;
  } catch (e) {
    const stopped = e.name === 'AbortError' || e.code === 'abort';
    set(id, stopped ? { state: 'pause', done } : { state: 'error', done, error: e.message || '沒有做完，再試一次。', steps: e.steps || null });
    if (stopped) return null;
    throw e;
  } finally {
    stops.delete(id);
  }
}
async function piece(A, S, src, f, from, to) {
  const p = await src.part(from, to);
  if (p.blob.size <= S.MAX_BYTES) return p;
  const [w] = await A.speechParts({ ...f, blob: p.blob, name: p.name }, { minutes: (to - from) / 60 + 1, max: 60e6 });
  if (w.blob.size <= S.MAX_BYTES) return { ...w, start: from };
  throw oops('這一段聲音太大，服務不收。先把影片壓小或只留聲音再試。', 'limit');
}
/** 服務太忙就等一下再試，最多三次；金鑰不對這種重試也沒用的直接說 */
async function retry(fn, signal) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= 2 || !['rate', 'server', 'unreachable'].includes(e.code)) throw e;
      await new Promise((ok, no) => {
        const t = setTimeout(ok, [2000, 8000][i]);
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(t);
            no(signal.reason);
          },
          { once: true }
        );
      });
    }
  }
}
/** 有些服務只給整段文字、不給時間：照句子長短估，之後可以在字幕組對準 */
function readParts(r, base, to) {
  const seg = (Array.isArray(r.segments) ? r.segments : []).filter((s) => String(s.text || '').trim());
  if (seg.length) return seg.map((s) => ({ t: base + (s.start || 0), end: base + (s.end || s.start || 0), text: String(s.text).trim() }));
  const text = String(r.text || '').trim();
  if (!text) return [];
  const parts = text.match(/[^。！？.!?\n]+[。！？.!?\n]*/g) || [text],
    sum = parts.reduce((n, p) => n + p.length, 0);
  let at = base;
  return parts
    .map((p) => {
      const t = at;
      at += ((to - base) * p.length) / sum;
      return { t, end: at, text: p.trim() };
    })
    .filter((x) => x.text);
}

export const stopJob = (id) => stops.get(id)?.abort();
export const clearJob = (id) => {
  stopJob(id);
  set(id, null);
};
export const busyWith = (id) => stops.has(id);

// ---------- 用這台裝置聽（少數新版瀏覽器才有） ----------
/** 能不能把播放的聲音直接交給裝置辨識，不送出去也不經過麥克風 */
export async function deviceReady(lang = 'zh-TW') {
  const S = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!S || !('processLocally' in S.prototype) || !globalThis.HTMLMediaElement?.prototype.captureStream) return false;
  const { localReady } = await import('../../core/speech.mjs');
  return localReady(lang);
}
/** 邊播邊辨識：聲音多長就要多久。每一句確定了就回 onLine({ t, end, text }) */
export async function hearHere(deck, { lang = 'zh-TW', onLine, onDraft } = {}) {
  const S = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition,
    track = deck.el.captureStream().getAudioTracks()[0];
  if (!track) throw oops('拿不到這段影音的聲音。', 'unsupported');
  let on = true,
    from = deck.t.peek();
  const r = new S();
  r.lang = lang;
  r.continuous = true;
  r.interimResults = true;
  r.processLocally = true;
  r.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const x = e.results[i],
        text = x[0].transcript.trim();
      if (!x.isFinal) {
        onDraft?.(text);
        continue;
      }
      if (text) onLine({ t: from, end: deck.t.peek(), text });
      from = deck.t.peek();
      onDraft?.('');
    }
  };
  r.onend = () => {
    if (on && deck.playing.peek())
      try {
        r.start(track);
      } catch {
        /* 播完了 */
      }
  };
  r.start(track);
  deck.play();
  return {
    stop() {
      on = false;
      r.onend = null;
      r.stop();
    }
  };
}
