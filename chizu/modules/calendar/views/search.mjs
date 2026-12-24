// 找日程：名稱、地點、人、備註、分類、節日都找得到；結果照日期排，接下來的在前面。
import { html, useRef, useEffect, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { today, addDays, isDate, fmtDate, diffDays } from '../../../core/time.mjs';
import { Search, Btn, Empty, Icon, IconBtn, useMore, useDebounced } from '../../../core/ui.mjs';
import { has, foldReady } from '../../../core/find.mjs';
import { festivalName, nextFestival } from '../../../cal/index.mjs';
import { openCreate } from '../open.mjs';
import { itemsIn } from '../layers.mjs';
import { CATS } from '../create/draft.mjs';
import { sayRepeat } from '../create/words.mjs';
import { groupDays, Months } from './agenda.mjs';
import { relDay } from './parts.mjs';

const BACK = 730, AHEAD = 400, catName = (v) => CATS.find((c) => c.v === v)?.label;
const words = (i) => {
  const o = i.occ?.event || i.task || i.person || i.mark || i.work; if (!o) return i.title; const cal = i.occ && store.peek(o.calendarId);
  return [i.title, o.title, o.location, o.description, o.desc, o.url, (o.participants || []).map((p) => p.name).join(' '), (o.tags || []).join(' '), (o.checklist || []).map((c) => c.title || c.text).join(' '), catName(o.category), cal && titleOf(cal), i.items?.map((x) => x.title).join(' ')].filter(Boolean).join('\n');
};
/** 一直重複的只留下一次（沒有下一次就留最後一次） */
export function onePerSeries(list, now) {
  const seen = new Map(), out = []; for (const i of list) { const k = i.occ?.event.recurrence ? i.occ.key.split('@')[0] : (i.person || i.mark)?.id; if (!k) { out.push(i); continue; } const old = seen.get(k); if (!old || (old.from < now && i.from <= now) || (old.from < now && i.from > now)) seen.set(k, i); }
  return [...out, ...[...seen.values()].map((i) => ({ ...i, note: i.occ ? sayRepeat(i.occ.event.recurrence) || '重複' : i.note }))].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : (a.s ?? 0) - (b.s ?? 0)));
}
/** 直接打日期：12/25、12月25日、2026-12-25、中秋節 */
export function dateIn(q, now = today()) {
  const t = q.trim(), m = /^(?:(\d{4})[-/年.])?(\d{1,2})[-/月.](\d{1,2})日?$/.exec(t); if (m) { const make = (y) => `${y}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, d = make(m[1] || now.slice(0, 4)); if (!isDate(d)) return null; return !m[1] && diffDays(d, now) > 60 ? make(+now.slice(0, 4) + 1) : d; }
  const quick = { 今天: 0, 明天: 1, 後天: 2, 昨天: -1 }[t]; if (quick != null) return addDays(now, quick); return t.length > 1 && festivalName(t) ? nextFestival(t, now) : null;
}
export function SearchView({ q, onQ, close, open }) {
  const box = useRef(), slow = useDebounced(onQ, 90), t = today(), day = dateIn(q), all = itemsIn(addDays(t, -BACK), addDays(t, AHEAD)), rows = useMemo(() => (q.trim() ? onePerSeries(all.filter((i) => i.type !== 'habit' && has(words(i), q)), t) : []), [all, q, foldReady()]);
  const ahead = rows.filter((i) => i.to >= t), past = rows.filter((i) => i.to < t).reverse(), [n, mark] = useMore(rows.length, 60), ctx = { date: t, first: settings.get('week.first', 1), items: itemsIn, open: (_, d) => open(d), canAdd: true };
  const a = ahead.slice(0, n), b = past.slice(0, Math.max(0, n - ahead.length)), late = groupDays(b, '').reverse();
  useEffect(() => { const h = (e) => { if (e.key === 'Escape' && !document.querySelector('.cz-sheet, .cz-pop')) { e.preventDefault(); close(); } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  return html`<div class="cv-find"><header><${IconBtn} n="arrow-left" label="回到日曆" onClick=${close} /><${Search} value=${q} onInput=${slow} placeholder="名稱、地點、人，或日期" auto label="找日程" /></header><div class="cv-scroll cv-ag" ref=${box}>
    ${day && html`<button type="button" class="cv-jumpto" onClick=${() => open(day)}><${Icon} n="calendar-days" /><b>${fmtDate(day, { year: true })}</b><span>${relDay(day) || (day > t ? `${diffDays(t, day)} 天後` : `${diffDays(day, t)} 天前`)}</span><${Icon} n="chevron-right" /></button>`}
    ${a.length > 0 && html`<h3 class="cv-find-h">接下來</h3><${Months} ctx=${ctx} groups=${groupDays(a, t)} />`}${late.length > 0 && html`<h3 class="cv-find-h">以前</h3><${Months} ctx=${ctx} groups=${late} />`}${mark}
    ${q.trim() && !rows.length && !day && html`<${Empty} icon="search" title=${`找不到「${q.trim()}」`} text="換個短一點的詞，或直接加一個。" action=${html`<${Btn} icon="plus" onClick=${() => openCreate({ text: q.trim() })}>新增「${q.trim().slice(0, 12)}」</${Btn}>`} />`}
    ${!q.trim() && html`<p class="cv-none is-mid">可以找前兩年到明年的日程、待辦、生日與紀念日。</p>`}</div></div>`;
}
