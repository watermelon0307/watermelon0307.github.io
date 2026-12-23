// 老是忘的卡：說出為什麼難記，給得出改法。沒有模型也能拆開、只留重點；有模型時可以整張重寫，先看過再換。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { complete, aiReady } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { Btn, Note, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { adviceFor, splitSpec, trimSpec, lookAlike, plainText, checkSpec, cardsOf } from './model.mjs';
import { saveSpec, createCards, family, cards } from './data.mjs';
import { openEditor } from './edit.mjs';
import { Rich, Face } from './face.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

// 換掉原本的：內容變了就從頭記，不然舊的「忘了 8 次」會一直跟著
function replace(card, specs) { const ids = family(card).map((c) => c.id); store.tx('改寫卡片', () => { if (specs.length === 1 && specs[0].type !== 'cloze' && (card.type || 'basic') === specs[0].type) { const out = saveSpec(specs[0], { ids }); store.updateMany(out, (c) => { if (c.srs) c.srs = { ...c.srs, lapses: 0 }; }); } else { createCards(specs, { deckId: card.deckId, noteId: card.noteId, tags: card.tags || [] }); store.remove(ids); } }); toast('換好了', { undo: true }); }
const ASK = `你幫人改寫記不住的記憶卡。原則：一張只問一件事；答案短到一眼就能判斷對錯；題目不能有歧義；可以加一個具體的例子或聯想當線索，放在 extra。內容不能改變意思，不確定的事不要補。用原本的語言，解釋用台灣繁體中文。`;
const SHAPE = { type: 'object', properties: { cards: { type: 'array', items: { type: 'object', properties: { front: { type: 'string' }, back: { type: 'string' }, extra: { type: 'string' } }, required: ['front', 'back'] } } }, required: ['cards'] };
function Rewrite({ id, close }) {
  const c = store.get(id), [busy, setBusy] = useState(false), [idea, setIdea] = useState(null), [err, setErr] = useState(null); if (!c) return null; const near = lookAlike(c, cards().filter((x) => x.deckId === c.deckId)), tips = adviceFor(c, near);
  const act = (t) => { if (t.action === 'edit') { close(); openEditor(c); return; } const spec = t.action === 'split' ? splitSpec(c) : trimSpec(c); if (!spec) { close(); openEditor(c); return; } setIdea([spec]); };
  const ask = async () => { setBusy(true); setErr(null); try { const r = await complete({ use: 'write', system: ASK, json: SHAPE, prompt: `這張卡忘了 ${c.srs?.lapses || 0} 次。${near ? `容易和「${plainText(near.front)}」（${plainText(near.back).slice(0, 60)}）搞混。` : ''}改寫成 1 到 3 張。\n${wrapData('卡片', `正面：${c.front}\n背面：${c.back}\n補充：${c.extra || '無'}`)}` }); const list = (r?.cards || []).filter((x) => !checkSpec({ ...x, type: 'basic' })).slice(0, 3).map((x) => ({ type: 'basic', front: x.front, back: x.back, extra: x.extra || '' })); if (!list.length) throw new Error('這次沒有寫出能用的，再試一次，或自己改。'); setIdea(list); } catch (e) { setErr(e.message); } setBusy(false); };
  if (idea) return html`<div class="ke"><div class="kw-pair"><small>原本</small><div class="kw-card is-old"><${Rich} text=${plainText(c.front)} /><hr /><${Rich} text=${c.back} /></div><small>改成${idea.flatMap(cardsOf).length > 1 ? ` ${idea.flatMap(cardsOf).length} 張` : ''}</small>${idea.flatMap(cardsOf).map((x, i) => html`<div class="kw-card" key=${i}><${Face} card=${{ ...x, ord: x.ord }} side="q" small /><hr /><${Face} card=${x} side="a" small />${x.extra && x.type !== 'cloze' && html`<${Rich} text=${x.extra} class="kr-extra" />`}</div>`)}</div><footer class="ke-foot"><${Btn} kind="primary" size="l" block onClick=${() => { replace(c, idea); close(); }}>用這個</${Btn}><${Btn} kind="plain" onClick=${() => setIdea(null)}>再想想</${Btn}></footer></div>`;
  return html`<div class="ke"><div class="kw-card"><${Rich} text=${plainText(c.front)} /><hr /><${Rich} text=${c.back} /></div><p class="kc-quiet">這張忘了 ${c.srs?.lapses || 0} 次。</p><div class="kw-tips">${tips.map((t, i) => html`<div key=${i}><span><b>${t.why}</b><small>${t.how}</small></span><${Btn} size="s" onClick=${() => act(t)}>${{ split: '拆開', trim: '只留重點', edit: '自己改' }[t.action]}</${Btn}></div>`)}</div>${err && html`<${Note} tone="warn">${err}</${Note}>`}${aiReady('write') && html`<${Btn} icon="wand-sparkles" busy=${busy} onClick=${ask}>請芝芝改寫</${Btn}>`}</div>`;
}
export const openRewrite = (id) => sheet(({ close }) => html`<${Rewrite} id=${id} close=${close} />`, { title: '改寫這張', size: 'm' });
