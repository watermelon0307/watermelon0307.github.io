// 打字停一下才找：每按一個字就掃過全部逐字稿會卡。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Btn, Empty, Spinner } from '../../core/ui.mjs';
export function useLate(v, ms) {
  const [x, set] = useState(v);
  useEffect(() => {
    const h = setTimeout(() => set(v), v ? ms : 0);
    return () => clearTimeout(h);
  }, [v]);
  return x;
}

const got = new Map();
/** 用到才載入的頁面。載不到（剛好斷線）就給一顆再試一次 */
export function Later({ name, load, ...props }) {
  const [, tick] = useState(0),
    [bad, setBad] = useState(false),
    View = got.get(name);
  useEffect(() => {
    let on = true;
    if (!View && !bad)
      load().then(
        (m) => {
          got.set(name, m.default);
          if (on) tick((n) => n + 1);
        },
        (e) => {
          console.warn('頁面載入失敗', name, e);
          if (on) setBad(true);
        }
      );
    return () => {
      on = false;
    };
  }, [name, bad]);
  return View
    ? html`<${View} ...${props} />`
    : bad
      ? html`<${Empty} icon="wifi-off" title="這一頁沒有載入" text="可能剛好斷線了。" action=${html`<${Btn} onClick=${() => setBad(false)}>再試一次</${Btn}>`} />`
      : html`<div class="mda-wait"><${Spinner} /></div>`;
}
