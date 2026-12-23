// 圖表的操作方式，全部圖表共用一套：滑鼠滑過、手機按住拖曳、輕點、鍵盤。
import { useEffect, useRef } from '../core/lib.mjs';

const HOLD = 180;      // 按住多久才算「按住」：太短會搶走捲動，太長會覺得沒反應
const SLOP = 8;        // 手指本來就會抖，這個距離內不算移動
const LINGER = 2200;   // 手指放開後數值多留一下，因為剛剛被手指擋住

/**
 * read() → { scene, active, W, H, pick }（每次都拿最新的，不用重綁事件）
 * active 是 signal：{ key, by:'mouse'|'touch'|'key' } | null
 */
export function usePointer(ref, read) {
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let hold = 0, fade = 0, start = null, last = null, scrub = false, ended = -1e9, device = '';
    const key = (e) => { const { scene, W, H } = latest.current(), r = el.getBoundingClientRect(); return r.width ? scene.hit(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H, e.pointerType) : null; };
    const set = (k, by) => { const { active } = latest.current(), now = active.peek(); clearTimeout(fade); if (k == null) { if (now) active.value = null; } else if (now?.key !== k || now.by !== by) active.value = { key: k, by }; };
    const drop = () => { clearTimeout(hold); start = null; scrub = false; delete el.dataset.scrub; };

    const on = {
      pointerdown(e) {
        device = e.pointerType;
        if (device !== 'touch') return;
        clearTimeout(fade);
        start = [e.clientX, e.clientY];
        last = e;
        hold = setTimeout(() => { scrub = true; el.dataset.scrub = ''; set(key(last), 'touch'); }, HOLD);
      },
      pointermove(e) {
        if (e.pointerType !== 'touch') { set(key(e), 'mouse'); return; }
        last = e;
        if (scrub) set(key(e), 'touch');
        else if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > SLOP) drop();
      },
      pointerup() { if (scrub) { ended = performance.now(); fade = setTimeout(() => set(null), LINGER); } drop(); },
      pointercancel: drop,
      pointerleave(e) { if (e.pointerType !== 'touch' && latest.current().active.peek()?.by !== 'key') set(null); },
      click(e) {
        // 按住拖曳放開後瀏覽器會補一個 click，那不是要點選
        if (performance.now() - ended < 400) return;
        const k = key(e);
        if (k == null) { set(null); return; }
        // 舊版 Firefox 的 click 不帶 pointerType，所以記住按下時是哪一種
        set(k, device === 'mouse' || device === 'pen' ? 'mouse' : 'touch');
        latest.current().pick(k, e);
      },
      contextmenu(e) { if (scrub || start) e.preventDefault(); }
    };
    // 正在看數值時手指上下移動不能變成捲動頁面；其他時候完全不攔
    const still = (e) => { if (scrub && e.cancelable) e.preventDefault(); };
    const outside = (e) => { if (!el.contains(e.target) && latest.current().active.peek()?.by === 'touch') set(null); };
    for (const [n, f] of Object.entries(on)) el.addEventListener(n, f);
    el.addEventListener('touchmove', still, { passive: false });
    document.addEventListener('pointerdown', outside, true);
    return () => {
      clearTimeout(hold); clearTimeout(fade);
      for (const [n, f] of Object.entries(on)) el.removeEventListener(n, f);
      el.removeEventListener('touchmove', still);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, []);
}

const STEP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/** 鍵盤走訪：左右換一格、上下換組（沒有組就跟左右一樣）、Home／End 頭尾、PageUp／PageDown 跳一成、Enter 選取、Esc 收起。回傳有沒有處理。 */
export function walk(e, { scene, active, pick }) {
  const keys = scene.keys;
  if (!keys.length || e.altKey || e.ctrlKey || e.metaKey) return false;
  const now = active.peek()?.key, i = keys.indexOf(now), end = keys.length - 1, jump = Math.max(1, Math.round(keys.length / 10));
  let next;
  if (STEP[e.key]) {
    const dir = STEP[e.key], fwd = dir === 'right' || dir === 'down';
    next = i < 0 ? keys[fwd ? 0 : end] : scene.move ? scene.move(now, dir) : keys[Math.max(0, Math.min(end, i + (fwd ? 1 : -1)))];
  } else if (e.key === 'Home') next = keys[0];
  else if (e.key === 'End') next = keys[end];
  else if (e.key === 'PageDown') next = keys[Math.min(end, i + jump)];
  else if (e.key === 'PageUp') next = keys[Math.max(0, i - jump)];
  else if (e.key === 'Enter' || e.key === ' ') { if (i < 0) return false; e.preventDefault(); pick(now, e); return true; }
  else if (e.key === 'Escape') { if (!active.peek()) return false; e.preventDefault(); e.stopPropagation(); active.value = null; return true; }
  else return false;
  e.preventDefault();
  if (next != null) active.value = { key: next, by: 'key' };
  return true;
}
