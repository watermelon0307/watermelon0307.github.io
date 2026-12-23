// 函式目錄：照用途找，看說明和例子，按一下放進格子。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { Btn, IconBtn, Search, Chip, useMore } from '../../../core/ui.mjs';
import { FUNCTIONS, GROUPS } from '../../../calc/formula.mjs';
import { argList, common } from '../fx.mjs';

// 名稱開頭就對的最前面，再來是常用的，最後才是說明裡剛好提到的
const usual = common().map((x) => x.name);
const near = (x, word, typed) => (x.name.startsWith(word) ? 0 : x.desc.startsWith(typed) ? 1 : 2) * 100 + (usual.includes(x.name) ? 0 : 50);

const ALL = Object.values(FUNCTIONS).filter((f) => !f.alias);
export default function Fn({ s }) {
  const [q, setQ] = useState(''), [g, setG] = useState(''), [f, open] = useState(null), list = useMemo(() => { const k = q.trim().toUpperCase(); if (k) return ALL.filter((x) => x.name.includes(k) || x.desc.includes(q.trim())).sort((a, b) => near(a, k, q.trim()) - near(b, k, q.trim())); return g ? ALL.filter((x) => x.group === g) : common(); }, [q, g]), [n, end] = useMore(list.length, 40);
  const put = (x) => { const e = s.edit.peek(), t = `${x.name}(${argList(x).length ? '' : ')'}`; if (!e) s.startEdit({ text: '=' + t }); else { const a = e.caret, head = e.text.slice(0, a) || '='; s.type(head + t + e.text.slice(a), head.length + t.length); } };
  if (f) return html`<div class="ss-p"><section class="ss-fnd"><${Btn} kind="plain" size="s" icon="chevron-left" onClick=${() => open(null)}>回清單</${Btn}><h3 class="ss-mono">${f.name}</h3><p>${f.desc}</p><code>${f.name}(${argList(f).join(', ')})</code>${f.example && html`<div><small>例子</small><code>=${f.example}${f.result ? ` → ${f.result}` : ''}</code></div>`}</section><section class="ss-p-f"><${Btn} kind="primary" icon="plus" disabled=${s.locked} onClick=${() => put(f)}>放進格子</${Btn}></section></div>`;
  return html`<div class="ss-p"><section><${Search} value=${q} onInput=${setQ} placeholder="找函式，例如 加總、日期" />${!q && html`<div class="ss-chips">${[['', '常用'], ...GROUPS.map((k) => [k, k])].map(([k, label]) => html`<${Chip} key=${k} on=${g === k} onClick=${() => setG(k)}>${label}</${Chip}>`)}</div>`}<div class="ss-rows is-fn">${list.slice(0, n).map((x) => html`<div class="ss-row" key=${x.name}><button type="button" onClick=${() => open(x)}><span><b class="ss-mono">${x.name}</b><small>${x.desc}</small></span></button><${IconBtn} n="plus" size="s" label=${`把 ${x.name} 放進格子`} disabled=${s.locked} onClick=${() => put(x)} /></div>`)}${end}</div>${!list.length && html`<p class="ss-p-n">沒有這個函式。</p>`}</section></div>`;
}
