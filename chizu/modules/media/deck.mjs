// 播放器的核心：不管是自己的檔案還是網站的嵌入播放器，都用同一組按鈕和同一個時間。
//   const deck = makeDeck()；deck.attach(<video 或 audio 元素>)
//   deck.t deck.playing deck.dur deck.rate deck.loop([A,B]|null) 是 signal；play pause toggle seek(秒) nudge(±秒) step(±格) setRate setLoop
// 聲音用同一個共用的播放器（voice），離開頁面也會繼續播，底下有一條小的可以控制。
import { signal, batch } from '../../core/lib.mjs';

const near = (a, b) => Math.abs(a - b) < 0.02;
export const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

export function makeDeck({ fps = 30 } = {}) {
  let el = null,
    raf = 0,
    off = () => {};
  const s = {
    t: signal(0),
    playing: signal(false),
    dur: signal(0),
    rate: signal(1),
    loop: signal(null),
    bad: signal(''),
    wait: signal(false),
    muted: signal(false),
    vol: signal(1)
  };
  const read = () => {
      if (!el) return;
      const t = el.currentTime,
        l = s.loop.peek();
      if (l && l[1] !== null && t >= l[1] - 0.01 && !el.paused) {
        el.currentTime = l[0];
        return;
      }
      if (!near(t, s.t.peek())) s.t.value = t;
    },
    spin = () => {
      raf = 0;
      read();
      if (el && !el.paused && !document.hidden) raf = requestAnimationFrame(spin);
    };
  const deck = {
    ...s,
    fps,
    kind: 'file',
    get el() {
      return el;
    },
    attach(node) {
      if (node === el) return;
      off();
      el = node;
      if (!el) {
        cancelAnimationFrame(raf);
        raf = 0;
        s.playing.value = false;
        return;
      }
      const on = {
        timeupdate: read,
        seeking: read,
        seeked: read,
        play: () => {
          s.playing.value = true;
          if (!raf) spin();
        },
        pause: () => {
          s.playing.value = false;
          read();
        },
        ended: () => {
          s.playing.value = false;
        },
        durationchange: () => {
          if (Number.isFinite(el.duration)) s.dur.value = el.duration;
          else longer();
        },
        loadedmetadata: () => {
          el.playbackRate = s.rate.peek();
          if (Number.isFinite(el.duration)) s.dur.value = el.duration;
        },
        ratechange: () => {
          s.rate.value = el.playbackRate;
        },
        volumechange: () => {
          s.muted.value = el.muted;
          s.vol.value = el.volume;
        },
        waiting: () => {
          s.wait.value = true;
        },
        playing: () => {
          s.wait.value = false;
          if (!raf) spin();
        },
        loadeddata: read,
        canplay: () => {
          s.wait.value = false;
          read();
        },
        error: () => {
          if (el.src && el.error) s.bad.value = String(el.error.code);
        }
      };
      for (const k in on) el.addEventListener(k, on[k]);
      off = () => {
        for (const k in on) el?.removeEventListener(k, on[k]);
      };
      batch(() => {
        s.bad.value = '';
        s.playing.value = !el.paused;
        s.t.value = el.currentTime || 0;
        s.dur.value = Number.isFinite(el.duration) ? el.duration : 0;
      });
      if (!el.paused && !raf) spin();
      function longer() {
        const back = el.currentTime;
        el.addEventListener(
          'seeked',
          () => {
            el.currentTime = back;
          },
          { once: true }
        );
        el.currentTime = 1e7;
      } // 直接錄的檔案沒寫長度，跳到最後才知道
    },
    async play() {
      if (!el) return;
      try {
        await el.play();
      } catch (e) {
        if (e.name === 'NotAllowedError') s.playing.value = false;
      }
    },
    pause() {
      el?.pause();
    },
    toggle() {
      if (!el) return;
      if (el.paused) deck.play();
      else el.pause();
    },
    seek(t, { play = false } = {}) {
      if (!el) return;
      t = Math.min(Math.max(0, t), s.dur.peek() || t);
      const l = s.loop.peek();
      if (l && l[1] !== null && (t < l[0] || t > l[1])) s.loop.value = null;
      el.currentTime = t;
      s.t.value = t;
      if (play) deck.play();
    },
    nudge(d) {
      deck.seek(s.t.peek() + d);
    },
    step(n) {
      if (!el) return;
      el.pause();
      deck.seek(Math.round((el.currentTime + n / deck.fps) * deck.fps) / deck.fps + 0.001);
    },
    setRate(r) {
      r = Math.min(4, Math.max(0.25, r));
      s.rate.value = r;
      if (el) {
        el.preservesPitch = true;
        el.playbackRate = r;
      }
    },
    setVolume(v) {
      if (el) {
        el.volume = Math.min(1, Math.max(0, v));
        el.muted = v === 0;
      }
    },
    mute() {
      if (el) el.muted = !el.muted;
    },
    setLoop(l) {
      s.loop.value = l;
      if (l && l[1] !== null && el && (el.currentTime < l[0] || el.currentTime > l[1])) el.currentTime = l[0];
    },
    /** 一個鍵做完 A-B：第一下記 A，第二下記 B 開始重複，第三下取消 */
    markLoop() {
      const l = s.loop.peek(),
        t = s.t.peek();
      if (!l) s.loop.value = [t, null];
      else if (l[1] === null) {
        if (t - l[0] > 0.2) deck.setLoop([l[0], t]);
        else s.loop.value = null;
      } else s.loop.value = null;
      return s.loop.peek();
    }
  };
  return deck;
}

/** 網站的嵌入播放器。只有 YouTube 和 Vimeo 准許從外面控制，其他的只能播，不知道播到哪 */
export function remoteDeck(made) {
  const deck = makeDeck();
  let frame = null;
  const origin = (() => {
      try {
        return new URL(made.src).origin;
      } catch {
        return '*';
      }
    })(),
    knows = made.api === 'youtube' || made.api === 'vimeo',
    say = (m) => frame?.contentWindow?.postMessage(JSON.stringify(m), origin),
    yt = (func, ...args) => say({ event: 'command', func, args }),
    vm = (method, value) => say(value === undefined ? { method } : { method, value }),
    Y = made.api === 'youtube';
  const hear = (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    let d = e.data;
    try {
      if (typeof d === 'string') d = JSON.parse(d);
    } catch {
      return;
    }
    if (Y) {
      const i = d?.info;
      if (!i) return;
      if (typeof i.currentTime === 'number') tell(i.currentTime);
      if (i.duration) deck.dur.value = i.duration;
      if (typeof i.playerState === 'number') deck.playing.value = i.playerState === 1;
      if (i.playbackRate) deck.rate.value = i.playbackRate;
      if (i.videoData?.title)
        deck.info.value = { title: i.videoData.title, author: i.videoData.author || '', duration: i.duration || deck.dur.peek() };
      return;
    }
    if (d?.event === 'ready') hello();
    if (d?.data?.seconds !== undefined) {
      tell(d.data.seconds);
      if (d.data.duration) deck.dur.value = d.data.duration;
    }
    if (d?.event === 'play' || d?.event === 'playing') deck.playing.value = true;
    if (d?.event === 'pause' || d?.event === 'ended') deck.playing.value = false;
  };
  const tell = (t) => {
      const l = deck.loop.peek();
      if (l && l[1] !== null && t >= l[1]) return deck.seek(l[0], { play: true });
      if (!near(t, deck.t.peek())) deck.t.value = t;
    },
    hello = () => {
      if (Y) say({ event: 'listening', id: 1, channel: 'widget' });
      else ['timeupdate', 'play', 'pause', 'ended'].forEach((x) => vm('addEventListener', x));
    };
  Object.assign(deck, {
    kind: 'site',
    knows,
    info: signal(null),
    attach(node) {
      if (node === frame) return;
      if (frame) removeEventListener('message', hear);
      frame = node;
      if (!node) {
        deck.playing.value = false;
        return;
      }
      if (!knows) return;
      addEventListener('message', hear);
      node.addEventListener('load', () => {
        hello();
        setTimeout(hello, 800);
      });
    },
    play() {
      if (Y) yt('playVideo');
      else vm('play');
    },
    pause() {
      if (Y) yt('pauseVideo');
      else vm('pause');
    },
    toggle() {
      if (deck.playing.peek()) deck.pause();
      else deck.play();
    },
    seek(t, { play = false } = {}) {
      t = Math.max(0, t);
      deck.t.value = t;
      if (Y) yt('seekTo', t, true);
      else vm('setCurrentTime', t);
      if (play) deck.play();
    },
    step() {},
    setRate(r) {
      deck.rate.value = r;
      if (Y) yt('setPlaybackRate', r);
      else vm('setPlaybackRate', r);
    },
    setLoop(l) {
      deck.loop.value = l;
    },
    setVolume() {},
    mute() {}
  });
  return deck;
}

// ---------- 聲音：離開頁面也繼續播 ----------
export const nowId = signal(null);
nowId.subscribe((id) => id && dispatchEvent(new Event('chizu-media'))); // 底下的小播放器這時候才需要載入
let shared = null;
export function voice() {
  if (!shared) {
    shared = makeDeck();
    const a = new Audio();
    a.preload = 'metadata';
    shared.attach(a);
    a.addEventListener('ended', () => import('./albums.mjs').then((m) => m.skip(1))); // 專輯、節目放完接下一個
  }
  return shared;
}
// 載過就留著：換下一首時不用再等一輪，「現在是哪一首」當下就換過去（不然這個空檔裡刪掉、關掉的會是上一首）
let dataMod = null;
const data = () => (dataMod ||= import('./data.mjs'));
/** 把某段聲音放上共用播放器。已經在播同一段就接著用 */
export async function openVoice(o, src, { fresh = false } = {}) {
  const d = voice();
  if (nowId.peek() === o.id && d.el.src) return d;
  const { keepPlace, seen } = await data();
  if (nowId.peek()) keepPlace(nowId.peek(), d.t.peek());
  d.el.pause();
  d.loop.value = null;
  d.bad.value = '';
  nowId.value = o.id;
  d.el.src = src;
  const from = fresh || seen(o) >= 1 ? 0 : o.position || 0;
  d.t.value = from;
  d.dur.value = o.duration || 0;
  if (from) d.el.currentTime = from;
  return d;
}
export function closeVoice() {
  if (!shared) return;
  const id = nowId.peek(),
    t = shared.t.peek();
  shared.el.pause();
  shared.el.removeAttribute('src');
  shared.el.load();
  nowId.value = null;
  if (id) data().then((m) => m.keepPlace(id, t));
}

/** 鎖定畫面、耳機按鍵也能控制 */
export function tellSystem(deck, { title, artist = '', album = '', cover, next = null, prev = null } = {}) {
  const m = navigator.mediaSession;
  if (!m) return;
  try {
    m.metadata = new MediaMetadata({ title, artist, album, artwork: cover ? [{ src: cover, sizes: '512x512' }] : [] });
    const on = {
      play: () => deck.play(),
      pause: () => deck.pause(),
      seekbackward: () => deck.nudge(-10),
      seekforward: () => deck.nudge(10),
      previoustrack: prev,
      nexttrack: next,
      seekto: (e) => deck.seek(e.seekTime)
    };
    for (const k in on)
      try {
        m.setActionHandler(k, on[k]);
      } catch {
        /* 舊瀏覽器沒有這個鍵 */
      }
  } catch {
    /* 沒有就算了 */
  }
}
