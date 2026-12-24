// 日程做成筆記：時間、地點、參加的人、準備事項和備註帶過去，兩邊連在一起
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { createNote } from '../notes/data.mjs';
import { localDay, sayDay, saySpan } from './create/words.mjs';

/** 純函式：這一次的日程 → 筆記的 Markdown */
export function eventMarkdown(o, when) {
  const ev = o.event, facts = [['時間', when], ['地點', ev.location], ['連結', ev.url], ['參加的人', (ev.participants || []).map((p) => p.name).filter(Boolean).join('、')]].filter(([, v]) => v).map(([k, v]) => `- ${k}：${v}`);
  return [facts.join('\n'), ev.checklist?.length && `## 準備事項\n${ev.checklist.map((c) => `- [${c.completed ? 'x' : ' '}] ${c.title}`).join('\n')}`, ev.description && `## 備註\n${ev.description}`, '## 記錄\n'].filter(Boolean).join('\n\n');
}
/** 做過就打開原本那則，不會越按越多 */
export async function noteFromEvent(o) {
  const ev = o.event, day = localDay(o.startAt), had = store.linked(ev.id, 'note').find((n) => !n.deletedAt && n.fromEvent === `${ev.id}@${day}`); if (had) return { note: had, had: true };
  const note = await createNote({ title: titleOf(ev), markdown: eventMarkdown(o, `${sayDay(day)} ${saySpan(o.startAt, o.endAt)}`.trim()), fromEvent: `${ev.id}@${day}` }, { label: '日程做成筆記' }); store.link(note.id, ev.id, '日程'); return { note, had: false };
}
