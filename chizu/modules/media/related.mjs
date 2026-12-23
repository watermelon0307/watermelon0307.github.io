// 同主題的影音互相推薦，並說出為什麼：兩支都講到哪些詞，另一支在第幾秒講到。
import { similar } from '../../core/search.mjs';
import { store } from '../../core/store.mjs';
import { keywords, fold } from '../../text/index.mjs';
import { flow } from './logic.mjs';
import { playable } from './data.mjs';

const textOf = (o) =>
  [o.title, o.note, flow(o.transcript || []).text, ...(o.chapters || []).map((c) => c.title), ...(o.marks || []).map((m) => m.text)]
    .filter(Boolean)
    .join('\n');
export async function related(id, k = 3) {
  const me = store.peek(id);
  if (!me) return [];
  const mine = keywords(textOf(me), { top: 24 })
      .map((x) => x.word)
      .filter((w) => w.length > 1),
    out = [];
  if (!mine.length) return out;
  for (const r of (await similar(id, 40)).filter((x) => x.object.kind === 'media' && playable(x.object))) {
    const text = fold(textOf(r.object)),
      both = mine.filter((w) => text.includes(fold(w)));
    const tags = (me.tags || []).filter((t) => (r.object.tags || []).includes(t));
    if (both.length < 2 && !tags.length) continue;
    const first = both[0] && (r.object.transcript || []).find((x) => fold(x.text).includes(fold(both[0])));
    out.push({
      object: r.object,
      why: both.length
        ? `也講到${both
            .slice(0, 2)
            .map((w) => `「${w}」`)
            .join('')}`
        : `一樣標了 #${tags[0]}`,
      t: first?.t || 0
    });
    if (out.length >= k) break;
  }
  return out;
}
