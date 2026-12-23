// 沒有影片也能照時間走：只有字幕檔的時候，用這個當播放器。按鈕和時間跟真的播放器一樣。
import { makeDeck } from '../media/deck.mjs';
export function clockDeck(seconds) {
  const d = makeDeck();
  d.dur.value = seconds;
  let raf = 0,
    last = 0;
  const { t, playing, rate, loop, dur } = d;
  const spin = (now) => {
    const l = loop.peek();
    let x = t.peek() + ((now - last) / 1000) * rate.peek();
    last = now;
    if (l && l[1] !== null && x >= l[1]) x = l[0];
    if (x >= dur.peek()) {
      t.value = dur.peek();
      return d.pause();
    }
    t.value = x;
    raf = requestAnimationFrame(spin);
  };
  return Object.assign(d, {
    kind: 'clock',
    play: async () => {
      if (playing.peek()) return;
      if (t.peek() >= dur.peek() - 0.05) t.value = 0;
      playing.value = true;
      last = performance.now();
      raf = requestAnimationFrame(spin);
    },
    pause: () => {
      cancelAnimationFrame(raf);
      playing.value = false;
    },
    toggle: () => (playing.peek() ? d.pause() : d.play()),
    seek: (x, { play } = {}) => {
      t.value = Math.min(Math.max(0, x), dur.peek());
      if (play) d.play();
    },
    nudge: (x) => d.seek(t.peek() + x),
    step: (n) => {
      d.pause();
      d.seek(t.peek() + n / d.fps);
    },
    setRate: (r) => {
      rate.value = Math.min(4, Math.max(0.25, r));
    },
    setLoop: (l) => {
      loop.value = l;
      if (l && l[1] !== null && (t.peek() < l[0] || t.peek() > l[1])) t.value = l[0];
    }
  });
}
