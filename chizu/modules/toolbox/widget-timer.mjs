// 今日頁的小工具：倒數。沒在跑時是幾顆時間，按了就開始；在跑時看得到剩多少。
import { loadCSS } from '../../core/ui.mjs';
import { html, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { startTimer, stopTimer } from './alarm.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);                                       // 小工具出現在別的頁面，樣式要自己帶
export default function TimerWidget() {
  const t = settings.get('toolbox.timer', { ms: 180000 }), [, tick] = useState(0), left = t.endAt ? Math.max(0, t.endAt - Date.now()) : 0;
  useEffect(() => { if (!t.endAt) return; const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, [t.endAt]);
  const s = Math.ceil(left / 1000), text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return t.endAt && left ? html`<div class="tb-w-t"><a href="#/toolbox/timer">${text}</a><button type="button" onClick=${() => { stopTimer(); settings.set('toolbox.timer', { ms: t.ms }); }}>停掉</button></div>` : html`<div class="tb-w-t is-idle"><b>倒數</b><div>${[3, 5, 10, 25].map((m) => html`<button type="button" key=${m} onClick=${() => startTimer(m * 60000)}>${m} 分</button>`)}</div></div>`;
}
