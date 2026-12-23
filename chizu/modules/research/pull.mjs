// 找重點：沒有模型時挑出原文最重要的幾句；有模型時再加上摘要，和它主張了什麼。每一條都是真的在原文裡的句子。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Icon, Empty, Note, Spinner, sheet } from '../../core/ui.mjs';
import { textOfSource, addEvidence, addClaim, peek, quotesOf } from './data.mjs';

export const openPull = (source, roomId) => sheet(({ close }) => html`<${Pull} s=${source} roomId=${roomId} close=${close} />`, { title: '找重點', sub: source.title, side: true }).done;
function Pull({ s, roomId }) {
  const text = textOfSource(s)?.text || '', room = roomId && peek(roomId), [list, setList] = useState(null), [got, setGot] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState({}), ac = useRef(), ai = aiReady() && canShareWithAI(s);
  useEffect(() => { ac.current = new AbortController(); import('../../text/summary.mjs').then((m) => setList(m.summarize(text, { mode: 'points', max: 6 }).sourceSpans.map(([a, b]) => text.slice(a, b).trim()).filter(Boolean))).catch(() => setList([])); return () => ac.current.abort(); }, []);
  const read = async () => { setBusy(true); setErr(''); try { const { readOver } = await import('./ai.mjs'); setGot(await readOver({ title: s.title, text, question: room?.title || '', signal: ac.current.signal })); } catch (e) { if (e.name !== 'AbortError') setErr(e.message); } setBusy(false); };
  // 有主張的，連主張一起加進題目，並把這一句掛成支持；同一句主張不會寫兩次
  const keep = (quote, claim) => { store.tx(claim ? '加主張和證據' : '摘一句', () => { const id = claim && roomId ? peek(roomId).claims.find((c) => c.text === claim)?.id || addClaim(roomId, claim) : ''; addEvidence({ roomId, sourceId: s.id, claimId: id, stance: 'for', quote }); }); setDone((d) => ({ ...d, [quote]: true })); };
  const had = new Set(quotesOf(s.id).map((e) => e.quote.trim())), hit = (quote, claim) => html`<div class="rs-hit" key=${quote}>${claim && html`<b>${claim}</b>`}<p>${quote}</p>${done[quote] || had.has(quote.trim()) ? html`<div class="rs-pick is-done"><${Icon} n="check" size=${16} />摘下來了</div>` : html`<${Btn} size="s" icon=${claim ? 'message-square-quote' : 'quote'} onClick=${() => keep(quote, claim)}>${claim && roomId ? '加成主張' : '摘下來'}</${Btn}>`}</div>`;
  if (!list) return html`<div class="rs-wait"><${Spinner} /></div>`;
  return html`<div class="rs-pull">${ai && !got && html`<div class="rs-ai"><${Btn} size="s" class="is-ai" icon="sparkle" busy=${busy} onClick=${read}>說說它在講什麼、主張了什麼</${Btn}></div>`}${err && html`<${Note} tone="warn">${err}</${Note}>`}
    ${got && html`${got.summary && html`<p>${got.summary}</p>`}<h4>它的主張</h4>${got.items.length ? got.items.map((x) => hit(x.quote, x.claim)) : html`<p class="rs-dim">沒有找到${room ? '和這個題目有關的' : '清楚的'}主張。</p>`}${got.missing > 0 && html`<p class="rs-dim">另外 ${got.missing} 點附的句子在原文裡找不到，沒有放上來。</p>`}`}
    ${list.length > 0 ? html`<h4>原文裡重要的句子</h4>${list.map((x) => hit(x))}` : !got && html`<${Empty} small icon="text-search" title="內文太短，挑不出重點" />`}</div>`;
}
