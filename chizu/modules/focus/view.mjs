// 專注頁：還沒開始就選，開始之後整個畫面只剩倒數（screen.mjs）。
// 網址可以直接開始：#/focus?start=25&task=<待辦>&title=<在做什麼>&habit=<習慣>　start=up 是正計時
import { html, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go, useBare } from '../../core/router.mjs';
import { dismiss } from '../../core/remind.mjs';
import { usePlace } from '../../ai/context.mjs';
import { toast } from '../../core/ui.mjs';
import { run, check, nameOf, resting, leftOf } from './engine.mjs';
import { Pick, begin } from './pick.mjs';
import { Screen, overlaid } from './screen.mjs';
import { fmtDuration } from '../../core/time.mjs';

export default function Focus({ query, pane }) {
  const r = run.value, on = !!r && r.mode !== 'track'; useBare(on);
  usePlace({ title: '專注', kinds: ['session', 'task'], text: () => (on ? `${resting(r) ? '休息中' : `正在做「${nameOf(r)}」`}${leftOf(r) != null ? `，還有 ${fmtDuration(Math.ceil(leftOf(r) / 60))}` : ''}` : '還沒開始') });
  useLayoutEffect(() => {
    dismiss('focus'); check(); if (!query.start) return; go('#/focus', { replace: true, pane: pane?.id }); const cur = run.peek(); if (cur && cur.mode !== 'track' && cur.phase === 'focus') return void toast(`「${nameOf(cur)}」還在計時，先做完這一段。`);
    const t = query.task && store.peek(query.task), h = query.habit && store.peek(query.habit), up = query.start === 'up', n = Math.round(+query.start) || 0; begin({ mode: up ? 'up' : n && n <= 5 ? 'five' : 'pomo', minutes: n || undefined, rounds: h ? 1 : undefined, taskId: t?.id, habitId: h?.id, title: query.title || (h ? titleOf(h) : '') });
  }, [query.start]);
  return on ? (overlaid.value ? null : html`<${Screen} />`) : html`<${Pick} query=${query} />`;
}
