// 在芝芝的輸入框、搜尋列叫出提示詞：找一份、填空格、放進去。openPick({ insert(文字) }) 有給 insert 就放進輸入框，沒有就直接送給芝芝。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { loadCSS, sheet, Btn, IconBtn, Search, List, Row, Empty } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { search, holes, catOf, finalText, used } from './logic.mjs';
import { Fill, Filled, valuesOf, keepValues, usePrompt, textsOf } from './parts.mjs';

function Pick({ close, insert, first }) {
  const [q, setQ] = useState(''), [id, setId] = useState(first || null), p = id && store.get(id), [v, setV] = useState(first ? valuesOf(first) : {}), list = search(q, { limit: 60 });
  const take = (x) => { if (insert && !holes(...textsOf(x)).length) return put(x, {}); setV(valuesOf(x.id)); setId(x.id); }, put = (x, val) => { close(); if (insert) { used(x.id); insert(finalText(x, val)); } else usePrompt(x, val, 'ask'); };
  if (p) return html`<div class="pp-pick"><header>${!first && html`<${IconBtn} n="caret-left" label="換一份" onClick=${() => setId(null)} />`}<b>${p.title}</b></header><${Fill} p=${p} values=${v} auto onChange=${(x) => { setV(x); keepValues(p.id, x); }} /><div class="pp-card"><${Filled} text=${p.body} values=${v} /></div>
    <footer class="pp-foot"><${Btn} icon="copy" onClick=${() => { close(); usePrompt(p, v, 'copy'); }}>複製</${Btn}><${Btn} kind="primary" icon=${insert ? 'arrow-down' : 'message-circle'} onClick=${() => put(p, v)}>${insert ? '放進輸入框' : '送給芝芝'}</${Btn}></footer></div>`;
  return html`<div class="pp-pick"><${Search} value=${q} onInput=${setQ} onEnter=${() => list[0] && take(list[0])} placeholder="找提示詞" auto />${list.length ? html`<${List}>${list.map((x) => html`<${Row} key=${x.id} icon=${catOf(x.cat).icon} title=${x.title} sub=${x.desc || x.body.replace(/\s+/g, ' ').slice(0, 60)} onClick=${() => take(x)} />`)}</${List}>` : html`<${Empty} small icon="quotes" title=${q ? '沒有找到' : '還沒有提示詞'} text=${q ? '換個說法，或看看全部。' : '先到提示詞庫放幾份常用的。'} action=${html`<${Btn} onClick=${() => { if (q) setQ(''); else { close(); go('#/prompts'); } }}>${q ? '看全部' : '打開提示詞庫'}</${Btn}>`} />`}</div>`;
}
export function openPick({ insert, id } = {}) { loadCSS(new URL('./style.css', import.meta.url).href); return sheet(({ close }) => html`<${Pick} close=${close} insert=${insert} first=${id} />`, { title: id ? '填空格' : '用提示詞', size: 'm' }); }
