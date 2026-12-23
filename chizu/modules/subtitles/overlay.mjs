// 疊在影片上的字幕。跟著播放器的時間走，只有換句的時候才重畫。
import { html, effect, useEffect, useRef, useState } from '../../core/lib.mjs';
import { activeAt, drawCue, readyFont } from './draw.mjs';

/** <Captions deck items style show w h/>：w、h 是影片的尺寸，畫面有黑邊時字幕還是貼著影片 */
export function Captions({ deck, items, style, show = 'both', w = 16, h = 9, version }) {
  const ref = useRef(),
    [size, setSize] = useState(null),
    [fonts, setFonts] = useState(0);
  useEffect(() => {
    const box = ref.current.parentElement,
      ob = new ResizeObserver(() => setSize([box.clientWidth, box.clientHeight]));
    ob.observe(box);
    return () => ob.disconnect();
  }, []);
  useEffect(() => {
    let on = true;
    readyFont(
      style,
      items
        .slice(0, 40)
        .map((x) => x.text)
        .join('')
    ).then(() => on && setFonts((n) => n + 1));
    return () => {
      on = false;
    };
  }, [style?.font, style?.bold]);
  useEffect(() => {
    if (!size) return;
    const c = ref.current,
      g = c.getContext('2d'),
      k = Math.min(size[0] / w, size[1] / h),
      dpr = Math.min(3, globalThis.devicePixelRatio || 1),
      W = w * k,
      H = h * k;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    c.style.width = W + 'px';
    c.style.height = H + 'px';
    let last = null;
    return effect(() => {
      const now = activeAt(items, deck.t.value + 0.001),
        key = now.map((x) => x.id || x.t).join();
      if (key === last) return;
      last = key;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      let lift = 0;
      for (const x of now.slice().reverse()) lift += drawCue(g, x, c.width, c.height, style, { show, lift });
    });
  }, [items, style, show, size, fonts, w, h, version]);
  return html`<canvas class="mda-cap" ref=${ref} aria-hidden="true" />`;
}
