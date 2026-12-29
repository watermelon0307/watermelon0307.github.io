// 快速新增：點了某個時間，打一行字就好。字裡說了別的時間、地點、和誰，就照字裡說的。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { runTool } from '../../core/registry.mjs';
import { today, addDays, diffDays, minsToTime, mins, hm, fmtDate, fmtDuration } from '../../core/time.mjs';
import { CATEGORIES, catName } from '../../core/kinds.mjs';
import { describe } from '../../cal/rule.mjs';
import { Btn, Icon, Seg, Input, cx, menu, popover, toast, useDebounced } from '../../core/ui.mjs';
import { currentDraft, loadDraft } from './draft-loader.mjs';
import { zonedToISO } from '../../cal/tz.mjs';
import { calTz } from '../../core/agenda.mjs';
import { catTone, clash } from './item.mjs';

export function useDraftReader(active = true) {
  const [reader, set] = useState(currentDraft);
  const [failed, fail] = useState(false);
  const [attempt, again] = useState(0);
  useEffect(() => {
    if (!active || reader) return;
    let live = true;
    loadDraft().then(mod => { if (live) set(mod); }, () => { if (live) fail(true); });
    return () => { live = false; };
  }, [active, reader, attempt]);
  return { reader, failed: failed && !reader, retry() { fail(false); again(n => n + 1); } };
}

const pad = (n) => minsToTime(n % 1440), LEN = () => settings.peek('nl.prefs', {}).defaultDuration || 60;
// 沒說哪一格時：今天的下一個整點或半點
export const nextSlot = (date = today()) => { const a = date === today() ? Math.min(1410, Math.ceil((mins(hm()) + 5) / 30) * 30) : 540; return { date, a, b: a + LEN() }; };
const baseOf = (s) => (s.allDay ? { date: s.date, allDay: true, ...(s.days > 1 && { endDate: addDays(s.date, s.days - 1) }) } : { date: s.date, start: pad(s.a), end: pad(s.b), ...(s.b >= 1440 && { endDate: addDays(s.date, Math.floor(s.b / 1440)) }) });
// 解析暫時無法使用時，沿用點選的日期與時間，原文留給使用者手動調整。
function manualDraft(slot, title) {
  const base = baseOf(slot);
  const time = base.allDay
    ? { allDay: true, startAt: base.date, endAt: base.endDate || base.date }
    : { allDay: false, startAt: zonedToISO(base.date, base.start, calTz()), endAt: zonedToISO(base.endDate || base.date, base.end, calTz()) };
  return { title, ...time, reminders: settings.get('cal.remind', []).map(n => ({ offsetMinutes: n, channel: 'notification' })) };
}
// 字裡有說時間就聽字的，沒說就用點到的那一格
function merge(slot, item) {
  const base = baseOf(slot), a = item?.args; if (!a) return base; const task = item.kind === 'task', date = (task ? a.due : a.date) || base.date, start = task ? a.dueTime : a.start, len = slot.allDay ? LEN() : slot.b - slot.a, rest = task ? { title: a.title, recurrence: a.repeat, category: a.category, priority: a.priority, reminders: a.reminders, note: a.note, tags: a.tags, checklist: a.checklist } : a;
  const out = { ...base, ...rest, date }; if (start) { delete out.allDay; delete out.endDate; out.start = start; if (task || !a.end) { delete out.end; out.durationMin = (task ? a.estimate : a.durationMin) || len; } } else if (a.allDay || a.endDate) { delete out.start; delete out.end; out.allDay = true; if (a.endDate) out.endDate = a.endDate; } else if (base.start) { if (date !== base.date && base.endDate) out.endDate = addDays(date, 1); if (a.durationMin && !a.end) { delete out.end; out.durationMin = a.durationMin; } }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
export function openQuick(anchor, slot = nextSlot(), onSlot) { return popover(anchor, ({ close }) => html`<${Quick} slot=${slot} onSlot=${onSlot} close=${close} />`, { width: 330, cls: 'ca-pop' }).done; }
function Quick({ slot: first, onSlot, close }) {
  const { reader, failed, retry } = useDraftReader();
  const intent = useRef(null), [queued, queue] = useState(false);
  const cancel = () => { intent.current = null; queue(false); };
  useEffect(() => {
    if (!queued) return;
    const leave = () => { if (document.hidden) cancel(); };
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  }, [queued]);
  const [slot, setSlot] = useState(first), [text, set] = useState(''), [item, setItem] = useState(null), [as, setAs] = useState('event'), [cat, setCat] = useState(null), [busy, setBusy] = useState(false), r = useRef(), last = useRef('');
  const a = { ...merge(slot, item), ...(cat && { category: cat }) }, e = reader ? reader.eventData({ title: '', ...a }) : manualDraft(slot, ''), hit = as === 'event' && !e.allDay ? clash({ key: 'new', event: { ...e, id: 'new' }, startAt: e.startAt, endAt: e.endAt, allDay: false }) : [], len = e.allDay ? 0 : (Date.parse(e.endAt) - Date.parse(e.startAt)) / 60000;
  const think = useDebounced((t) => setItem(t.trim() && reader ? reader.readLine(t.trim(), { date: slot.date }).items[0] || null : null), 90);
  useEffect(() => { if (reader) think(text); }, [reader, text, slot.date]);
  // 格線上的那一塊跟著字裡說的時間走
  useEffect(() => { const s = e.allDay ? { date: a.date, allDay: true, days: diffDays(e.startAt, e.endAt) + 1 } : { date: a.date, allDay: false, a: mins(a.start || '00:00'), b: mins(a.start || '00:00') + len }, k = JSON.stringify(s); if (last.current && last.current !== k) onSlot?.(s); last.current = k; }, [e.startAt, e.endAt]); useEffect(() => { onSlot?.({ name: a.title || text.trim() }); }, [a.title, text]);
  const fresh = (engine = reader) => { const t = text.trim(), it = t ? engine.readLine(t, { date: slot.date }).items[0] : null, m = { ...merge(slot, it), ...(cat && { category: cat }) }; return { ...m, title: m.title || t }; };
  const add = async () => {
    if (busy || intent.current || failed) return;
    if (!text.trim()) { r.current?.focus(); return; }
    // 第一下 Enter 算一次明確送出。等待期間改字、換日期、取消或離開都會作廢。
    const pending = intent.current = { page: location.href };
    let engine = reader;
    try {
      if (!engine) {
        queue(true);
        engine = await loadDraft();
      }
      if (intent.current !== pending) return;
      if (document.hidden || !r.current?.isConnected || r.current.closest('.is-out, [inert]') || pending.page !== location.href || r.current.value !== text) {
        cancel();
        return;
      }
      const m = fresh(engine);
      queue(false);
      setBusy(true);
      const x = as === 'task' ? await runTool('create_task', { title: m.title, ...(m.allDay ? { due: m.date } : { start: m.date }), estimate: m.allDay ? undefined : len, category: m.category, tags: m.tags, note: m.note }, { source: 'user' }) : await runTool('create_event', { ...m, conflict: 'keep' }, { source: 'user' });
      if (as === 'task' && !m.allDay) { const { store } = await import('../../core/store.mjs'); store.update(x.ids[0], { plannedAt: engine.eventData(m).startAt, start: null }, { merge: 'new' }); } close(x.ids[0]); toast(as === 'task' ? '待辦排上去了' : x.data?.重疊?.length ? `加好了，和「${x.data.重疊[0]}」重疊` : '加好了', { undo: true, icon: 'check-circle' });
    } catch (err) {
      if (intent.current !== pending) return;
      cancel();
      setBusy(false);
      if (engine) toast(err.message || '沒有存成功，請再試一次。', { tone: 'bad' });
    }
  };
  const full = async () => {
    if (busy) return;
    cancel();
    try {
      const draft = reader ? reader.eventData({ title: '', ...fresh() }) : manualDraft(slot, text.trim());
      const { openEditor } = await import('./editor.mjs');
      if (!r.current?.isConnected || r.current.closest('.is-out, [inert]')) return;
      close();
      openEditor(null, { draft });
    } catch { toast('暫時無法開啟編輯器，請稍後再試。', { tone: 'bad' }); }
  };
  const c = a.category || 'other', bits = [a.recurrence && ['repeat', describe(e.recurrence, e.startAt)], a.location && ['map-pin', a.location], a.people?.length && ['users', a.people.join('、')], a.reminders?.length && ['bell-simple', '會提醒'], ...(a.tags || []).map((t) => ['hash', t])].filter(Boolean);
  return html`<form class="ca-quick" onSubmit=${(ev) => { ev.preventDefault(); add(); }}>
    <${Input} auto inputRef=${r} value=${text} disabled=${busy} onInput=${value => { cancel(); set(value); }} placeholder=${as === 'task' ? '要做什麼' : '例如：和小安吃飯，在台北車站'} aria-label="名稱，或一句話" enterkeyhint="done" />
    <p class="ca-quick-t"><b>${e.allDay ? (e.startAt === e.endAt ? fmtDate(e.startAt) : `${fmtDate(e.startAt)} 到 ${fmtDate(e.endAt)}`) : fmtDate(a.date)}</b>${e.allDay ? html`<span>整天</span>` : html`<span>${pad(mins(a.start))} – ${pad(mins(a.start) + len)}</span><small>${fmtDuration(len)}</small>`}<button type="button" disabled=${busy} onClick=${() => { cancel(); setSlot(e.allDay ? { ...nextSlot(a.date), date: a.date } : { date: a.date, allDay: true, days: 1 }); r.current?.focus(); }}>${e.allDay ? '加上時間' : '改成整天'}</button></p>
    ${bits.length > 0 && html`<p class="ca-quick-b">${bits.map(([n, t]) => html`<span key=${n + t}><${Icon} n=${n} />${t}</span>`)}</p>`}
    ${hit.length > 0 && html`<p class="ca-hit"><${Icon} n="warning" />和「${hit[0].with.event.title}」重疊 ${fmtDuration(hit[0].minutes)}</p>`}
    ${reader ? html`<div class="ca-quick-o"><${Seg} size="s" label="加成什麼" value=${as} onChange=${setAs} options=${[{ v: 'event', label: '日程' }, { v: 'task', label: '待辦' }]} /><button type="button" class=${cx('ca-cat', 'c-' + c)} onClick=${(ev) => menu(ev.currentTarget, CATEGORIES.map((x) => ({ label: x.name, color: `var(--${catTone[x.id]})`, checked: x.id === c, run: () => setCat(x.id) })))}><i class="cz-dot" />${catName(c)}</button></div>` : html`<p class="cz-dim" role="status">${failed ? '無法辨識時間，文字已保留。' : queued ? '正在辨識，完成後將加入日程。' : '正在準備時間辨識。'}</p>`}
    <footer><${Btn} kind="plain" disabled=${busy} onClick=${full}>${reader ? '更多設定' : '手動設定時間'}</${Btn}><span class="sp" />
      ${queued ? html`<${Btn} type="button" key="cancel" onClick=${ev => { ev.preventDefault(); cancel(); }}>取消加入</${Btn}>`
        : failed ? html`<${Btn} type="button" key="retry" kind="primary" onClick=${ev => { ev.preventDefault(); retry(); }}>再試一次</${Btn}>`
        : html`<${Btn} type="submit" key="add" kind="primary" busy=${busy}>加入</${Btn}>`}
    </footer>
  </form>`;
}
