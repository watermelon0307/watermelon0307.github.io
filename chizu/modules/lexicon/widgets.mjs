// 小工具：每日一字。同一天固定同一個，優先挑還不熟的
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { Say } from '../cards/face.mjs';
import { words, cardsByWord, familiarity, voiceOf, plainExample } from './words.mjs';
import { Head, showsReading } from './word.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const wordOfDay = (list, by, day = today()) => { const weak = list.filter((w) => w.meaning && familiarity(w, by.get(w.id)) < 3), pool = weak.length ? weak : list.filter((w) => w.meaning); return pool.slice().sort((a, b) => hash(a.id + day) - hash(b.id + day))[0] || null; };
export function WordWidget({ size }) {
  const w = wordOfDay(words(), cardsByWord()); if (!w) return html`<${Box} title="每日一字" to="#/lexicon"><p class="td-quiet">單字本裡還沒有字。</p></${Box}>`;
  const ex = w.examples?.[0]; return html`<${Box} title="每日一字" to="#/lexicon" action=${html`<${Say} size="s" text=${w.title} lang=${voiceOf(w.lang)} id="day" />`}><${Go} to=${'#/lexicon/' + w.id} class="lx-day"><b lang=${w.lang}><${Head} w=${w} /></b>${showsReading(w) && html`<small>${w.reading}</small>`}<span>${w.meaning}</span>${size !== 's' && ex?.text && html`<p lang=${w.lang}>${plainExample(ex.text)}</p>`}</${Go}></${Box}>`;
}
