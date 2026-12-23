// 找重複的卡片：正面一樣的排在一起，留一張、其他移到垃圾桶
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Page, Btn, Empty, Chip, useMore, toast } from '../../core/ui.mjs';
import { duplicateCards } from './model.mjs';
import { cards, cardsIn, tree } from './data.mjs';
import { RichLine, sideText } from './face.mjs';
import { openEditor } from './edit.mjs';
import { stateOf } from './plan.mjs';
export default function Dupes({ query = {} }) {
  const t = tree(), [keep, setKeep] = useState({}), list = duplicateCards(query.deck ? cardsIn(query.deck, t) : cards()), [n, end] = useMore(list.length, 30);
  // 預設留看過最多次的那張
  const best = (g) => keep[g.ids[0]] || g.ids.map((i) => store.peek(i)).sort((a, b) => (b.log?.length || 0) - (a.log?.length || 0))[0].id, drop = (gs) => { const ids = gs.flatMap((g) => g.ids.filter((i) => i !== best(g))); store.tx(`整理 ${ids.length} 張重複的卡片`, () => { for (const g of gs) { const k = best(g), tags = [...new Set(g.ids.flatMap((i) => store.peek(i).tags || []))]; store.update(k, { tags }); } store.remove(ids); }); toast(`移走 ${ids.length} 張`, { undo: true }); };
  return html`<${Page} title="重複的卡片" back class="kc" sub=${list.length ? `${list.length} 組` : ''} actions=${list.length > 1 && html`<${Btn} size="s" onClick=${() => drop(list.filter((g) => g.why === '兩面都一樣'))} disabled=${!list.some((g) => g.why === '兩面都一樣')}>兩面都一樣的全部整理</${Btn}>`}>
    ${!list.length ? html`<${Empty} icon="copy-check" title="沒有重複的" />` : html`<div class="kd-list">${list.slice(0, n).map((g) => html`<section key=${g.ids[0]}><header><span>${g.why}</span><${Btn} size="s" onClick=${() => drop([g])}>留勾起來的</${Btn}></header>${g.ids.map((id) => { const c = store.get(id); return c && html`<div key=${id}><input type="radio" name=${g.ids[0]} checked=${best(g) === id} aria-label="留這張" onChange=${() => setKeep({ ...keep, [g.ids[0]]: id })} /><button type="button" onClick=${() => openEditor(c)}><b><${RichLine} text=${sideText(c, 'q')} side="q" /></b><small><${RichLine} text=${c.back} /></small></button><small>${t.map.get(c.deckId)?.title || ''}・${stateOf(c) === 'new' ? '沒看過' : `看過 ${c.log?.length || c.srs?.reps || 0} 次`}</small></div>`; })}</section>`)}${end}</div>`}
  </${Page}>`;
}
export { Chip };
