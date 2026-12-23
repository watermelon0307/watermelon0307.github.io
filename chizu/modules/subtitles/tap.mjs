// 打點：邊播邊按。開始講就按住，講完放開，自動換下一句。適合只有稿子、沒有時間的時候。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, cx, isTouch, toast } from '../../core/ui.mjs';
import { cueTime } from './formats.mjs';
const LATE = 0.1,
  r3 = (x) => Math.round(x * 1000) / 1000; // 人的手會慢一點，往前補一點點

/** 第 i 句放在 t～end。後面的如果被蓋到，整批往後推，順序才不會亂 */
export function place(items, i, t, end) {
  const push = Math.max(0, end + 0.04 - (items[i + 1]?.t ?? Infinity));
  return items.map((x, k) =>
    k === i
      ? { ...x, t: r3(Math.max(0, t)), end: r3(Math.max(t + 0.2, end)) }
      : k > i && push
        ? { ...x, t: r3(x.t + push), end: r3(x.end + push) }
        : x
  );
}

export function Tap({ deck, items, sel, onSel, onDone, put }) {
  const [i, setI] = useState(() =>
      Math.max(
        0,
        items.findIndex((x) => x.id === sel)
      )
    ),
    [from, setFrom] = useState(null),
    live = useRef();
  live.current = { i, from, items };
  const down = () => {
      const s = live.current;
      if (s.from !== null || !s.items[s.i]) return;
      if (!deck.playing.peek()) {
        deck.play();
      }
      setFrom(Math.max(0, deck.t.peek() - LATE));
    },
    up = () => {
      const s = live.current;
      if (s.from === null) return;
      const end = Math.max(s.from + 0.2, deck.t.peek() - LATE / 2);
      put(place(s.items, s.i, s.from, end), '打點', { merge: 'tap' });
      setFrom(null);
      const n = s.i + 1;
      if (n >= s.items.length) {
        toast('每一句都對好了', { tone: 'ok' });
        return onDone();
      }
      setI(n);
      onSel(s.items[n].id);
    };
  const back = () => {
    const n = Math.max(0, live.current.i - 1),
      x = live.current.items[n];
    setFrom(null);
    setI(n);
    onSel(x.id);
    deck.seek(Math.max(0, x.t - 2));
  };
  useEffect(() => {
    const key = (e) => {
      if (e.target.closest?.('input,textarea') || document.querySelector('[aria-modal=true]')) return;
      if (e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        e.type === 'keydown' ? down() : up();
      } else if (e.type === 'keydown' && e.key === 'Escape') {
        e.preventDefault();
        onDone();
      } else if (e.type === 'keydown' && e.key === 'Backspace') {
        e.preventDefault();
        back();
      }
    };
    addEventListener('keydown', key, true);
    addEventListener('keyup', key, true);
    return () => {
      removeEventListener('keydown', key, true);
      removeEventListener('keyup', key, true);
    };
  }, []);
  const x = items[i],
    on = deck.playing.value;
  return html`<div class="sbt-tap"><header><span>第 ${i + 1} 句，共 ${items.length} 句</span><${Btn} size="s" onClick=${onDone}>完成</${Btn}></header><p class=${cx('sbt-tap-now', from !== null && 'is-on')}>${x?.text || '（沒有字）'}</p><p class="sbt-tap-next">${items[i + 1]?.text || '這是最後一句'}</p>
    <button type="button" class=${cx('sbt-hold', from !== null && 'is-on')} onPointerDown=${(e) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      down();
    }} onPointerUp=${up} onPointerCancel=${up} onContextMenu=${(e) => e.preventDefault()}>${from !== null ? html`<b>講完就放開</b><small>從 ${cueTime(from, 1)} 開始</small>` : html`<b>${on ? '開始講就按住' : '按住開始播'}</b><small>${isTouch.value ? '講完放開，自動換下一句' : '按住空白鍵也可以，講完放開'}</small>`}</button>
    <footer><${Btn} kind="plain" icon="undo-2" disabled=${!i} onClick=${back}>上一句重來</${Btn}><span class="mda-gap" /><${IconBtn} n=${on ? 'pause' : 'play'} label=${on ? '暫停' : '播放'} onClick=${deck.toggle} /></footer></div>`;
}
