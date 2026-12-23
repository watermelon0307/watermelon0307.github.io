// 會議：時間、地點、誰在場、錄音。排進日程之後，改了時間兩邊一起動。
import { html, useState } from '../../../core/lib.mjs';
import { Btn, DateField, TimeField, toast } from '../../../core/ui.mjs';
import { store } from '../../../core/store.mjs';
import { dateOf, timeOf, localTz, today } from '../../../core/time.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { go } from '../../../core/router.mjs';
import { nameOf } from '../data.mjs';
import { infoOf, RecChip, audioBlock } from './kit.mjs';

const putIn = (note, save, block, label) => save({ blocks: [...(note.blocks || []), block] }, { label });
export default function Meeting({ note, save, api }) {
  const [busy, setBusy] = useState(false), [info, set] = infoOf(note, save, '改會議資料'), ev = info.eventId && store.get(info.eventId), live = ev && !ev.deletedAt ? ev : null, people = store.all('person').map(titleOf).slice(0, 30);
  // 有連到日程的話，時間以日程為準：在行事曆改了，這裡看到的就是新的
  const date = live ? dateOf(live.startAt) : info.date, start = live ? timeOf(live.startAt) : info.start, end = live ? timeOf(live.endAt) : info.end, place = live ? live.location || '' : info.place || '';
  const change = async (p) => {
    set(p); if (!live) return; const { zonedToISO } = await import('../../../cal/index.mjs'), { editEvent } = await import('../../../core/agenda.mjs'), d = p.date ?? date, a = p.start ?? start, len = Date.parse(live.endAt) - Date.parse(live.startAt), from = zonedToISO(d, a, localTz());
    const to = 'end' in p && p.end ? zonedToISO(d, p.end, localTz()) : new Date(Date.parse(from) + len).toISOString(); if (Date.parse(to) <= Date.parse(from)) return toast('結束要比開始晚', { tone: 'warn' }); editEvent(live, { startAt: from, endAt: to, ...('place' in p && { location: p.place }) }, { scope: 'one' });
  };
  // 會後按一下：排版、摘要、要做的事、標籤，最後給你看差異再決定
  const tidy = async () => { setBusy(true); try { const m = await import('../ai/recipes.mjs'); await m.runRecipe(note.id, m.recipes().find((r) => r.id === 'after-meeting') || m.recipes()[0], { api }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const plan = async () => {
    const { zonedToISO } = await import('../../../cal/index.mjs'), d = info.date || today(), a = info.start || '09:00', from = zonedToISO(d, a, localTz()), to = info.end && info.end > a ? zonedToISO(d, info.end, localTz()) : new Date(Date.parse(from) + 3600000).toISOString();
    store.tx('排進日程', () => { const o = store.create('event', { title: nameOf(note), category: 'work', startAt: from, endAt: to, location: info.place || '', links: [{ to: note.id, rel: '會議紀錄' }], source: { kind: 'note', id: note.id } }); set({ eventId: o.id, date: d, start: a }); }); toast('排進日程了', { undo: true });
  };
  return html`<div class="ntty-info is-strip"><label><small>日期</small><${DateField} size="s" value=${date} clear=${!live} onChange=${(v) => v && change({ date: v })} /></label>
    <label><small>時間</small><span class="ntty-span"><${TimeField} size="s" value=${start} clear=${false} placeholder="開始" onChange=${(v) => change({ start: v })} /><i>到</i><${TimeField} size="s" value=${end} clear=${false} placeholder="結束" onChange=${(v) => change({ end: v })} /></span></label>
    <label><small>地點</small><input value=${place} placeholder="會議室或連結" onChange=${(e) => change({ place: e.target.value.trim() })} /></label>
    <label class="is-wide"><small>誰在場</small><input value=${info.people || ''} placeholder="用頓號分開" list="ntty-people" onInput=${(e) => set({ people: e.target.value })} /><datalist id="ntty-people">${people.map((p) => html`<option key=${p} value=${p} />`)}</datalist></label>
    <span class="ntty-info-e"><${RecChip} onDone=${(r) => putIn(note, save, audioBlock(r, '會議錄音'), '加會議錄音')} />${live ? html`<${Btn} size="s" kind="plain" icon="calendar-check" onClick=${() => go(`#/calendar/${date}/${live.id}`)}>看日程</${Btn}>` : store.has(note.id) && html`<${Btn} size="s" kind="plain" icon="calendar-plus" onClick=${plan}>排進日程</${Btn}>`}
      <${Btn} size="s" kind="plain" class="t-ai" icon="sparkles" busy=${busy} onClick=${tidy}>整理會議</${Btn}></span></div>`;
}
