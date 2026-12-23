// 從語伴學院加單字：選語言、選程度、挑要的
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Select, Check, Note, Skeleton, Search, useAsync, useMore, toast } from '../../core/ui.mjs';
import { academy, ACADEMY, toWord } from './academy-data.mjs';
import { langName, words, addWord, toCards } from './words.mjs';
import { Head } from './word.mjs';
import { has } from '../../core/find.mjs';
export default function Academy() {
  const pane = usePane(), [lang, setLang] = useState(settings.peek('lexicon.academy', 'ja')), [d, err, again, loading] = useAsync(() => academy(lang), [lang]), [level, setLevel] = useState(null), [q, setQ] = useState(''), [sel, setSel] = useState(new Set()), [card, setCard] = useState(true);
  const lv = d && (d.levels.some((l) => l.id === level) ? level : d.levels[0]?.id), have = new Set(words().map((w) => w.academyId).filter(Boolean)), s = q.trim().toLowerCase(), list = d && !loading ? d.vocab.filter((v) => (s ? has([v.w, v.r, v.m], s) : v.lv === lv)) : [], free = list.filter((v) => !have.has(v.id)), [n, end] = useMore(list.length, 60), every = free.length > 0 && free.every((v) => sel.has(v.id)), flip = (id) => setSel((o) => { const k = new Set(o); k.has(id) ? k.delete(id) : k.add(id); return k; });
  const save = () => { const pick = d.vocab.filter((v) => sel.has(v.id) && !have.has(v.id)); let made = 0; store.tx(`加 ${pick.length} 個單字`, () => { const out = pick.map((v) => addWord(toWord(v, lang)).word); if (card) made = toCards(out).n; }); setSel(new Set()); toast(`加了 ${pick.length} 個${made ? `，放進複習 ${made} 張` : ''}`, { undo: true }); pane.go('#/lexicon'); };
  return html`<${Page} title="語伴學院的單字" back class="lx lx-ac" foot=${sel.size > 0 && html`<div class="lx-foot"><label class="lx-card"><input type="checkbox" checked=${card} onChange=${(e) => setCard(e.currentTarget.checked)} />同時放進複習</label><${Btn} kind="primary" size="l" onClick=${save}>加 ${sel.size} 個</${Btn}></div>`}>
    <div class="lx-pick"><${Select} label="語言" value=${lang} options=${ACADEMY.map((v) => ({ v, label: langName(v) }))} onChange=${(v) => { setLang(v); setSel(new Set()); setQ(''); settings.set('lexicon.academy', v); }} />${d && !s && html`<${Select} label="程度" value=${lv} options=${d.levels.map((l) => ({ v: l.id, label: l.name, sub: `${l.n} 個` }))} onChange=${setLevel} />`}<${Search} value=${q} onInput=${setQ} placeholder="找單字" /></div>
    ${err ? html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${again}>再試一次</${Btn}>`}>${err.message}</${Note}>` : !d || loading ? html`<${Skeleton} lines=${8} />` : html`<div class="lx-all"><${Check} on=${every} half=${!every && free.some((v) => sel.has(v.id))} label="全選" onChange=${() => setSel((o) => { const k = new Set(o); free.forEach((v) => (every ? k.delete(v.id) : k.add(v.id))); return k; })} /><span>${free.length ? `這裡有 ${free.length} 個還沒加` : '這裡的都加過了'}</span></div>
      <div class="lx-book">${list.slice(0, n).map((v) => { const w = toWord(v, lang), had = have.has(v.id); return html`<div key=${v.id} class=${had ? 'is-had' : ''}>${had ? html`<span class="lx-had">有了</span>` : html`<${Check} on=${sel.has(v.id)} label=${`選「${v.w}」`} onChange=${() => flip(v.id)} />`}<button type="button" disabled=${had} onClick=${() => flip(v.id)}><b lang=${lang}><${Head} w=${w} /></b><span>${v.m}</span></button></div>`; })}${end}</div>${d.notice && html`<p class="lx-src">${d.notice}</p>`}`}</${Page}>`;
}
