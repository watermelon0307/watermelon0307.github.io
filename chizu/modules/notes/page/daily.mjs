// 每日筆記：一天一張。上面一條這一週，點哪天就翻到哪天；沒寫過的那天是空白頁，寫了才會留下。
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { usePane } from '../../../core/router.mjs';
import { Page, IconBtn, Btn, pickDate, useHotkey, cx } from '../../../core/ui.mjs';
import { today, addDays, startOfWeek, fmtDate, weekday } from '../../../core/time.mjs';
import { dailyNote, dailyFields, startDraft, paragraph } from '../data.mjs';
import { ext } from '../ext.mjs';
import { oneColumn } from '../list/scope.mjs';
import { NotePage } from './page.mjs';

const NAMES = '一二三四五六日';
export function Daily({ date, query, alone }) {
  const pane = usePane(), now = today(), first = startOfWeek(date), kept = dailyNote(date), draft = useDraft(date, kept), go = (d) => pane.go('#/notes/daily/' + d, { replace: true }), touch = useRef(null);
  const written = new Set(store.all('note').filter((n) => n.daily).map((n) => n.daily));
  useHotkey('alt+arrowleft', () => go(addDays(date, -1)), { allowInput: true }); useHotkey('alt+arrowright', () => go(addDays(date, 1)), { allowInput: true });
  // 在這條日期上左右滑，翻到上一週、下一週
  const swipe = { onTouchStart: (e) => { touch.current = e.touches[0].clientX; }, onTouchEnd: (e) => { const d = e.changedTouches[0].clientX - (touch.current ?? 0); if (Math.abs(d) > 48) go(addDays(date, d > 0 ? -7 : 7)); } };
  const head = html`<div class="nt-day-t"><button type="button" onClick=${async (e) => { const d = await pickDate(e.currentTarget, date, { clear: false }); if (d) go(d); }}>${fmtDate(date, { week: false })}<small>週${NAMES[weekday(date) - 1]}</small></button>${date !== now && html`<${Btn} size="s" kind="plain" onClick=${() => go(now)}>今天</${Btn}>`}</div>`;
  const id = kept?.id || draft;
  const week = html`<div class="nt-week" ...${swipe}><${IconBtn} n="chevron-left" size="s" label="上一週" onClick=${() => go(addDays(date, -7))} />${Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((d) => html`<button type="button" key=${d} class=${cx(d === date && 'is-on', d === now && 'is-now', written.has(d) && 'has')} aria-current=${d === date ? 'date' : undefined} aria-label=${fmtDate(d) + (written.has(d) ? '，有筆記' : '')} onClick=${() => go(d)}><small>${NAMES[weekday(d) - 1]}</small><b>${+d.slice(8)}</b></button>`)}<${IconBtn} n="chevron-right" size="s" label="下一週" onClick=${() => go(addDays(date, 7))} /></div>`;
  return html`<div class="nt-day">${id ? html`<${NotePage} key=${id} id=${id} query=${query} head=${head} tabs=${week} hideTitle alone=${alone} columns=${!oneColumn(pane) && settings.get('notes.view', 'list') === 'list'} />` : html`<${Page} class="nt-page" title=${head} tabs=${week} back=${oneColumn(pane) && pane.back} />`}</div>`;
}
// 沒寫過的那天：給一張還沒存的草稿。設過每日模板的才去拿模板，其他人一翻就到
function useDraft(date, kept) {
  const tpl = !!settings.get('notes.tpl.daily', null), begin = (blocks) => startDraft({ ...dailyFields(date), blocks: blocks?.length ? blocks : [paragraph()] }), [d, set] = useState({});
  const plain = useMemo(() => (kept || tpl ? null : begin()), [date, !!kept, tpl]);
  useEffect(() => {
    if (kept || !tpl || d.date === date) return; let on = true;
    ext.templates().then((m) => m.dailyBlocks?.(date)).catch(() => null).then((blocks) => { if (on) set({ date, id: begin(blocks) }); });
    return () => { on = false; };
  }, [date, !!kept, tpl]);
  return plain || (d.date === date ? d.id : null);
}
