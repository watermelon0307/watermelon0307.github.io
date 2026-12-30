import { html, useState, useRef, useMemo, useLayoutEffect, useEffect } from '../../core/lib.mjs';
import { Btn } from '../../core/ui.mjs';
import { jump } from './history.mjs';
import { Message } from './message.mjs';

// 從最新一頁或搜尋命中處開始。保持視窗內有前後文，切換時不改原訊息、分支與收藏。
const STEP = 48, MAX = STEP * 3;
const tail = n => ({ start: Math.max(0, n - STEP), end: null });
function around(n, index) {
  const start = Math.max(0, Math.min(n - STEP, index - STEP / 2));
  return { start, end: start + STEP >= n ? null : start + STEP };
}

// 串流更新只換掉正在寫的那一則。訊息內的朗讀、權限及物件狀態仍由各自的 signal 更新。
function Row({ m, s, last }) {
  return useMemo(() => html`<${Message} m=${m} s=${s} last=${last} />`, [m, s, last]);
}

export function Thread({ s, latest, children }) {
  const msgs = s.messages.value, busy = s.busy.value, n = msgs.length;
  const el = useRef(), follow = useRef(true), anchor = useRef(), hit = useRef();
  const [range, setRange] = useState(() => tail(n)), [away, setAway] = useState(false);
  const target = jump.value;
  const index = target && target.chat === s.id ? msgs.findIndex(m => m.id === target.id) : -1;
  const page = index >= 0 ? around(n, index) : range.start >= n ? tail(n) : range;
  const end = Math.min(n, page.end ?? n), newer = end < n;
  const start = Math.max(page.start, end - MAX);
  function toLatest() {
    if (!el.current?.isConnected) return;
    anchor.current = null;
    follow.current = true;
    setAway(false);
    setRange(tail(n));
  }
  function move(previous) {
    const box = el.current;
    if (!box?.isConnected) return;
    const rows = box.querySelectorAll('[data-msg]');
    const node = previous ? rows[0] : rows[rows.length - 1];
    if (!node) return;
    // 保留原第一則或最後一則的畫面位置，包括高度不一的圖片及長段文字。
    anchor.current = { node, top: node.getBoundingClientRect().top };
    follow.current = false;
    if (previous) {
      const from = Math.max(0, start - STEP), to = Math.min(end, from + MAX);
      setRange({ start: from, end: to === n ? null : to });
    } else {
      const to = Math.min(n, end + STEP);
      setRange({ start: Math.max(start, to - MAX), end: to === n ? null : to });
    }
  }
  function scrolled(event) {
    const box = el.current;
    // 切換對話時，舊節點上已排入佇列的 scroll 仍可能在卸載後送達。
    if (!box?.isConnected || (event && event.currentTarget !== box)) return;
    const gap = box.scrollHeight - box.scrollTop - box.clientHeight;
    follow.current = !newer && gap < 60;
    setAway(gap > Math.max(200, box.clientHeight * .6));
  }
  useLayoutEffect(() => {
    latest.current = toLatest;
    const box = el.current;
    if (index >= 0) {
      const node = box.querySelectorAll('[data-msg]')[index - start];
      anchor.current = null;
      follow.current = false;
      setRange(page);
      if (jump.peek() === target) jump.value = null;
      if (!node) return;
      // 只移動對話本身，不拉動外層視窗或正在關閉的搜尋面板。
      const rect = node.getBoundingClientRect();
      box.scrollTop += rect.top - box.getBoundingClientRect().top - Math.max(12, (box.clientHeight - rect.height) / 2);
      hit.current?.();
      node.classList.add('ch-hit');
      const timer = setTimeout(() => node.classList.remove('ch-hit'), 2000);
      hit.current = () => { clearTimeout(timer); node.classList.remove('ch-hit'); };
      scrolled();
    } else if (anchor.current) {
      const { node, top } = anchor.current;
      anchor.current = null;
      if (box.contains(node)) box.scrollTop += node.getBoundingClientRect().top - top;
      scrolled();
    } else if (follow.current && !newer) box.scrollTop = box.scrollHeight;
  }, [msgs, range, target]);
  useEffect(() => {
    const box = el.current;
    if (!box) return;
    const ro = new ResizeObserver(() => {
      if (el.current === box && box.isConnected && follow.current) box.scrollTop = box.scrollHeight;
    });
    ro.observe(box);
    return () => { ro.disconnect(); hit.current?.(); };
  }, []);
  return html`<div class="ch-feed">
    <div class="ch-b cz-scroll" ref=${el} onScroll=${scrolled} aria-live=${newer || away ? 'off' : 'polite'} aria-busy=${busy}>
      ${start > 0 && html`<${Btn} class="ch-page-btn" icon="caret-up" size="s" onClick=${() => move(true)}>較早的訊息</${Btn}>`}
      ${n ? msgs.slice(start, end).map((m, i) => html`<${Row} key=${m.id} m=${m} s=${s} last=${start + i === n - 1} />`) : children}
      ${newer && html`<${Btn} class="ch-page-btn" icon="caret-down" size="s" onClick=${() => move(false)}>較新的訊息</${Btn}>`}
    </div>
    ${(away || newer) && html`<${Btn} class="ch-latest" size="s" icon="arrow-down" onClick=${toLatest}>回到最新</${Btn}>`}
  </div>`;
}
