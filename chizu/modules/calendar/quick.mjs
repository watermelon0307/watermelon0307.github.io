// 快速新增：點了某個時間，打一行字就好。字裡說了別的時間、地點、和誰，就照字裡說的。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { me } from '../../core/account.mjs';
import { settings } from '../../core/settings.mjs';
import { runTool } from '../../core/registry.mjs';
import { today, addDays, diffDays, minsToTime, mins, hm, fmtDate, fmtDuration } from '../../core/time.mjs';
import { CATEGORIES, catName } from '../../core/kinds.mjs';
import { describe } from '../../cal/rule.mjs';
import { Btn, Icon, Seg, LineInput, cx, menu, popover, toast, useDebounced } from '../../core/ui.mjs';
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
function merge(slot, item, picked) {
  const base = baseOf(slot), a = item?.args;
  if (!a) return baseOf(picked || slot);
  const task = item.kind === 'task', date = (task ? a.due : a.date) || base.date;
  const start = task ? a.dueTime : a.start, len = slot.allDay ? LEN() : slot.b - slot.a;
  const rest = task ? { title:a.title, recurrence:a.repeat, category:a.category, priority:a.priority,
    reminders:a.reminders, note:a.note, tags:a.tags, checklist:a.checklist } : a;
  const out = { ...base, ...rest, date };
  if (picked) {
    // 按下「改成整天」或「加上時間」優先於已辨識的起訖，日期仍由文字和預覽選擇。
    for (const field of ['allDay','start','end','endDate','durationMin']) delete out[field];
    Object.assign(out, baseOf({ ...picked, date }));
  } else if (start) {
    delete out.allDay;
    if (task || !a.endDate) delete out.endDate;
    out.start = start;
    if (task || !a.end) {
      delete out.end;
      out.durationMin = (task ? a.estimate : a.durationMin) || len;
    }
  } else if (a.allDay || a.endDate) {
    delete out.start;
    delete out.end;
    out.allDay = true;
    if (a.endDate) out.endDate = a.endDate;
  } else if (base.start) {
    if (date !== base.date && base.endDate) out.endDate = addDays(date, 1);
    if (a.durationMin && !a.end) {
      delete out.end;
      out.durationMin = a.durationMin;
    }
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}
export function openQuick(anchor, slot = nextSlot(), onSlot) { return popover(anchor, ({ close }) => html`<${Quick} slot=${slot} onSlot=${onSlot} close=${close} />`, { width: 330, cls: 'ca-pop' }).done; }
function Quick({ slot: first, onSlot, close }) {
  const { reader, failed, retry } = useDraftReader();
  const intent = useRef(null), [queued, queue] = useState(false);
  const cancel = () => { intent.current?.ctl.abort(); intent.current = null; queue(false); };
  useEffect(() => () => intent.current?.ctl.abort(), []);
  useEffect(() => {
    if (!queued) return;
    const leave = () => { if (document.hidden) cancel(); };
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  }, [queued]);
  const [slot, setSlot] = useState(first), [text, set] = useState(''), [{ items, reason }, show] = useState({ items:[] }), [as, setAs] = useState('event'), [cat, setCat] = useState(null), [busy, setBusy] = useState(false), r = useRef(), last = useRef('');
  const [picked, setPicked] = useState(null);
  const one = items.length <= 1, item = items[0], override = one && picked;
  const unknownDate = item && !item.args.date && !item.args.due && item.ask?.some(q => q.input === 'date');
  const a = { ...merge(slot, item, override), ...(cat && { category: cat }) }, e = reader ? reader.eventData({ title: '', ...a }) : manualDraft(override || slot, ''), hit = as === 'event' && !e.allDay ? clash({ key: 'new', event: { ...e, id: 'new' }, startAt: e.startAt, endAt: e.endAt, allDay: false }) : [], len = e.allDay ? 0 : (Date.parse(e.endAt) - Date.parse(e.startAt)) / 60000;
  // 起訖已經是日曆時區的 ISO 字串。換夏令時間時，鐘面時間差不一定等於經過的分鐘數。
  const day = e.startAt.slice(0,10), stopDay = e.endAt.slice(0,10);
  const start = e.startAt.slice(11,16), end = e.endAt.slice(11,16);
  const after = diffDays(day, stopDay);
  const nextDay = after > 1 ? `+${after} 天 ` : after ? '隔天 ' : '';
  const toggleTime = () => {
    cancel();
    const next = e.allDay ? nextSlot(a.date) : { date:a.date, allDay:true, days:1 };
    if (!text.trim()) setSlot(next);
    else setPicked(picked ? null : next);
    r.current?.focus();
  };
  const think = useDebounced((t) => show(t.trim() && reader ? reader.readQuick(t.trim(), { date: slot.date }) : { items:[] }), 90);
  useEffect(() => { if (reader) think(text); }, [reader, text, slot.date]);
  // 格線上的那一塊跟著字裡說的時間走
  useEffect(() => {
    const grid = e.allDay ? { date:day, allDay:true, days:after + 1 }
      : { date:day, allDay:false, a:mins(start), b:Math.max(mins(start) + 1, after * 1440 + mins(end)) };
    const key = JSON.stringify(grid);
    if (last.current && last.current !== key) onSlot?.(grid);
    last.current = key;
  }, [e.startAt, e.endAt]);
  useEffect(() => { onSlot?.({ name: a.title || text.trim() }); }, [a.title, text]);
  const fresh = (engine = reader) => { const t = text.trim(), it = t ? engine.readLine(t, { date: slot.date }).items[0] : null, m = { ...merge(slot, it, picked), ...(cat && { category: cat }) }; return { ...m, title: m.title || t }; };
  const add = async () => {
    if (busy || intent.current || failed) return;
    if (!text.trim()) { r.current?.focus(); return; }
    // 第一下 Enter 算一次明確送出。等待期間改字、換日期、取消或離開都會作廢。
    const pending = intent.current = { page: location.href, owner: me.peek().id, ctl: new AbortController() };
    let engine = reader;
    try {
      if (!engine) {
        queue(true);
        engine = await loadDraft();
      }
      if (intent.current !== pending) return;
      if (document.hidden || pending.owner !== me.peek().id || !r.current?.isConnected || r.current.closest('.is-out, [inert]') || pending.page !== location.href || r.current.value !== text) {
        cancel();
        return;
      }
      const { items:original, reason } = engine.readQuick(text.trim(), { date: slot.date });
      if (reason) throw Error(reason);
      const chosen = original.length <= 1 && picked;
      const rows = chosen ? original.map(row => ({ ...row, ask:row.ask?.filter(q => q.input !== 'time') })) : original;
      const prepare = it => {
        const m = { ...merge(slot, it, chosen), ...(cat && { category: cat }) };
        if (!m.title && rows.length <= 1) m.title = text.trim();
        if (as === 'event') return { args: { ...m, conflict: 'keep' } };
        // 以提交當下讀到的起訖計算時長。排定的時間與待辦同步寫入，復原一次就能完整撤回。
        const event = engine.eventData(m);
        const time = event.allDay ? { due: event.startAt } : {
          plannedAt: event.startAt, estimate: (Date.parse(event.endAt) - Date.parse(event.startAt)) / 60000
        };
        const fields = engine.eventTaskFields({ ...m, recurrence:event.recurrence });
        return { args: { ...fields, ...time }, brief: engine.briefEvent(m) };
      };
      const signal = pending.ctl.signal;
      queue(false);
      setBusy(true);
      const review = rows.length > 1 || rows.some(it => it.ask?.length);
      if (review) {
        const { reviewSchedule } = await import('../../shell/schedule-review.mjs');
        if (signal.aborted || pending.owner !== me.peek().id) return;
        const result = await reviewSchedule({ items:rows, kind:as, prepare, active:{ owner:pending.owner, signal } });
        if (!result) { cancel(); setBusy(false); return; }
        close(result.ids[0]);
        toast(result.message, { undo:result.undo, icon:'check-circle' });
        return;
      }
      const { args } = prepare(rows[0]);
      const x = await runTool('create_' + as, args, { source:'user', signal });
      close(x.ids[0]);
      toast(as === 'task' ? '待辦排上去了' : x.data?.重疊?.length ? `加好了，和「${x.data.重疊[0]}」重疊` : '加好了', { undo: x.undoId, icon: 'check-circle' });
    } catch (err) {
      if (intent.current !== pending) return;
      cancel();
      setBusy(false);
      if (engine) toast(err.message || '沒有存成功，請再試一次。', { tone: 'bad' });
    }
  };
  const full = async () => {
    if (busy) return;
    const read = reader?.readQuick(text.trim(), { date: slot.date });
    if (read?.reason || read?.items.length > 1) { cancel(); return add(); }
    cancel();
    try {
      const draft = reader ? reader.eventData({ title: '', ...fresh() }) : manualDraft(picked || slot, text.trim());
      const { openEditor } = await import('./editor.mjs');
      if (!r.current?.isConnected || r.current.closest('.is-out, [inert]')) return;
      close();
      openEditor(null, { draft });
    } catch { toast('暫時無法開啟編輯器，請稍後再試。', { tone: 'bad' }); }
  };
  const c = a.category || 'other', bits = [a.recurrence && ['repeat', describe(e.recurrence, e.startAt)], a.location && ['map-pin', a.location], a.people?.length && ['users', a.people.join('、')], a.reminders?.length && ['bell-simple', '會提醒'], ...(a.tags || []).map((t) => ['hash', t])].filter(Boolean);
  return html`<form class="ca-quick" onSubmit=${(ev) => { ev.preventDefault(); add(); }}>
    <${LineInput} auto inputRef=${r} value=${text} onEnter=${add} disabled=${busy} onInput=${value => { cancel(); if (!value.trim() || value.includes('\n')) setPicked(null); set(value); }} placeholder=${as === 'task' ? '要做什麼' : '例如：和小安吃飯，在台北車站'} aria-label="名稱，或一句話" enterkeyhint="done" />
    ${reason && html`<p class="cz-dim" role="status">${reason}</p>`}
    <p class="ca-quick-t">
      <b>${items.length > 1 ? '第一項 · ' : ''}${unknownDate ? '待選日期' : e.allDay
        ? (e.startAt === e.endAt ? fmtDate(e.startAt) : `${fmtDate(e.startAt)} 到 ${fmtDate(e.endAt)}`) : fmtDate(day)}</b>
      ${e.allDay ? html`<span>整天</span>` : html`<span>${start} – ${nextDay}${end}</span>
        <small>${fmtDuration(len)}</small>`}
      ${items.length <= 1 && html`<button type="button" disabled=${busy} onClick=${toggleTime}>${e.allDay ? '加上時間' : '改成整天'}</button>`}
    </p>
    ${bits.length > 0 && html`<p class="ca-quick-b">${bits.map(([n, t]) => html`<span key=${n + t}><${Icon} n=${n} />${t}</span>`)}</p>`}
    ${hit.length > 0 && html`<p class="ca-hit"><${Icon} n="warning" />和「${hit[0].with.event.title}」重疊 ${fmtDuration(hit[0].minutes)}</p>`}
    ${reader ? html`<div class="ca-quick-o"><${Seg} size="s" label="加成什麼" value=${as} onChange=${setAs} options=${[{ v: 'event', label: '日程' }, { v: 'task', label: '待辦' }]} /><button type="button" class=${cx('ca-cat', 'c-' + c)} onClick=${(ev) => menu(ev.currentTarget, CATEGORIES.map((x) => ({ label: x.name, color: `var(--${catTone[x.id]})`, checked: x.id === c, run: () => setCat(x.id) })))}><i class="cz-dot" />${catName(c)}</button></div>` : html`<p class="cz-dim" role="status">${failed ? '無法辨識時間，文字已保留。' : queued ? '正在辨識，完成後將加入日程。' : '正在準備時間辨識。'}</p>`}
    <footer>${!reason && !unknownDate && one && !text.trim().includes('\n') && html`<${Btn} kind="plain" disabled=${busy} onClick=${full}>${reader ? '更多設定' : '手動設定時間'}</${Btn}>`}<span class="sp" />
      ${queued ? html`<${Btn} type="button" key="cancel" onClick=${ev => { ev.preventDefault(); cancel(); }}>取消加入</${Btn}>`
        : failed ? html`<${Btn} type="button" key="retry" kind="primary" onClick=${ev => { ev.preventDefault(); retry(); }}>再試一次</${Btn}>`
        : html`<${Btn} type="submit" key="add" kind="primary" disabled=${!!reason} busy=${busy}>${items.length > 1 ? `預覽 ${items.length} 項` : item?.ask?.some(q => !override || q.input !== 'time') ? '預覽' : '加入'}</${Btn}>`}
    </footer>
  </form>`;
}
