// 日程依賴鏈：前一件延後，後面等著它的要不要一起挪。先給看會動到哪些，按了才改。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { occurrences, scheduleOpts, taskBlocks } from '../../../core/agenda.mjs';
import { addDays, nowISO } from '../../../core/time.mjs';
import { sheet, toast } from '../../../core/ui.mjs';
import { dependency, movePatch } from '../../../cal/index.mjs';
import { localDay } from '../create/words.mjs';
import { Moves } from '../plan/parts.mjs';

export function chainMoves(o, next, days = 21) {
  const day = localDay(next.startAt), from = [day, localDay(o.startAt)].sort()[0], now = occurrences(from, addDays(day, days)).find((x) => x.key === o.key); if (!now) return { moves: [], failed: [] };
  try { return dependency([...occurrences(from, addDays(day, days)), ...taskBlocks(from, addDays(day, days))], { key: o.key, startAt: now.startAt, endAt: now.endAt }, scheduleOpts({ now: nowISO(), days })); } catch { return { moves: [], failed: [] }; }
}
export const applyMoves = (moves, label) => store.tx(label, () => moves.map((m) => { const ev = store.peek(m.id); return ev && store.update(m.id, movePatch(ev, m)); }).filter(Boolean));
export async function followMove(o, next) {
  const r = chainMoves(o, next); if (!r.moves.length && !r.failed?.length) return;
  const ok = await sheet(({ close }) => html`<${Follow} r=${r} close=${close} />`, { title: '後面的事也要挪嗎', sub: `它們要等「${titleOf(o.event)}」做完`, size: 's' }).done;
  if (ok?.length) { applyMoves(ok, `一起挪 ${ok.length} 件`); toast(`已一起挪 ${ok.length} 件`, { undo: true, icon: 'calendar-check' }); }
}
function Follow({ r, close }) { const [off, set] = useState([]); return html`<${Moves} moves=${r.moves} failed=${r.failed} off=${off} setOff=${set} ok=${(n) => `一起挪 ${n} 件`} onOk=${(l) => close(l)} onCancel=${() => close()} cancel="先不用" />`; }
