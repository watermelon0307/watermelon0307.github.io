// 一直聽，並記下每一句是第幾秒說的、中間停了多久。聽寫、字幕、錄音筆的即時文字都用它。
//   const ear = await openEar({ lang, who, clock, onChange })；ear.segs 說完的、ear.draft 還在說的；ear.stop()；await ear.done
//   一句 = { text, t 開始, end 說完, cuts:[[第幾個字, 停了幾秒]] }，時間照 clock()（預設是開始聽之後幾秒）
import { listen } from '../../core/speech.mjs';

const PAUSE = 0.9;                                                                 // 停超過這麼久才算換氣，再短只是咬字
export async function openEar({ lang, who = 'voice', clock, onChange } = {}) {
  const from = performance.now(), now = clock || (() => (performance.now() - from) / 1000), segs = []; let draft = null;
  const grow = (tail) => {
    const t = now(); if (!tail.trim()) { draft = null; return; }
    if (!draft) draft = { text: tail, t: Math.max(0, t - 0.4), end: t, cuts: [] };                    // 第一個字出現時，其實已經說了一小段
    else if (tail !== draft.text) { if (t - draft.end > PAUSE && tail.startsWith(draft.text)) draft.cuts.push([draft.text.length, t - draft.end]); draft.text = tail; draft.end = t; }
  };
  const settle = (text) => { const t = now(), d = draft; draft = null; if (text.trim()) segs.push({ text, t: d ? d.t : Math.max(0, t - 1), end: d ? Math.max(d.end, d.t) : t, cuts: (d?.cuts || []).filter(([n]) => text.startsWith(d.text.slice(0, n))) }); };
  let seen = 0; const h = await listen({ lang, who, continuous: true, onText: (_, __, { finals, tail }) => {
    if (finals.length === seen && seen && segs.length && finals.at(-1) !== segs.at(-1).text) segs.at(-1).text = finals.at(-1);
    for (; seen < finals.length; seen++) settle(finals[seen]); grow(tail); onChange?.({ segs, draft });
  } });
  const done = h.done.then(() => {}, (e) => { throw e; }).finally(() => { if (draft) { settle(draft.text); onChange?.({ segs, draft: null }); } }); done.catch(() => {});
  return { segs, get draft() { return draft; }, stop: h.stop, done };
}
