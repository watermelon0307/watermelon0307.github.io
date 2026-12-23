// 標籤雲：用得多的字比較大。點一個看有哪些，再點第二個看同時有的；改名、合併也在這裡。
import { html, useState, useMemo } from '../core/lib.mjs';
import { cx, Btn, Empty, menu, prompt, useMore } from '../core/ui.mjs';
import { shownFields } from './source.mjs';
import { tickOf } from './list.mjs';
import { toggleIn } from './parts.mjs';
import { canOptions } from './edit.mjs';
import { TAG_TYPES, tagField, tagsOf, countTags, sizeOf, swapTag } from './more-tags.mjs';
import { NONE, ItemRow, Pick, asOptions, setPanel, write, pointAt } from './more-parts.mjs';

setPanel('tags', ({ source, view, opt }) => html`<${Pick} label="看哪一欄" value=${tagField(source, view)?.id} options=${asOptions(source.fields.filter((f) => TAG_TYPES.includes(f.type) && !f.hidden))} onChange=${(v) => opt({ tags: v })} />`);

export default function TagsView(p) {
  const { source, view, items, readonly, auto, empty } = p, field = tagField(source, view), [chosen, setPicked] = useState(NONE), tick = useMemo(() => tickOf(source), [source]);
  const tags = useMemo(() => (field ? countTags(source, items, field, chosen) : NONE), [items, source, field, chosen]), picked = chosen.filter((t) => t === '' || tags.some((x) => x.id === t)), max = Math.max(1, ...tags.map((t) => t.all)), min = Math.min(max, ...tags.map((t) => t.all)), bare = useMemo(() => (field ? items.filter((o) => !tagsOf(source, field, o).length) : NONE), [items, source, field]);
  const list = useMemo(() => (picked.includes('') ? bare : picked.length ? items.filter((o) => picked.every((t) => tagsOf(source, field, o).includes(t))) : NONE), [picked.join('\n'), items, bare]), [n, more] = useMore(list.length, 50), shown = field ? shownFields(source, view).filter((f) => f.id !== field.id).slice(0, 3) : NONE;
  if (!items.length) return empty;
  if (!field) return html`<${Empty} icon="tags" title="標籤雲要靠一個標籤欄位" text="這裡還沒有。" action=${source.addField && html`<${Btn} icon="plus" onClick=${() => source.addField({ type: 'tags', name: '標籤' })}>加一個標籤欄位</${Btn}>`} />`;
  if (!tags.length) return html`<${Empty} icon="tags" title=${`還沒有人填「${field.name}」`} text="打開一筆加上標籤，這裡就會長出來。" />`;
  const toggle = (id) => setPicked(id === '' ? (picked.includes('') ? NONE : ['']) : toggleIn(picked.filter((t) => t !== ''), id));

  const swap = (from, to, label) => { if (write(source, swapTag(source, source.items, field, from.id, to), label)) setPicked(picked.filter((t) => t !== from.id)); };
  const rename = async (t) => {
    const name = (await prompt({ title: `「${t.name}」改名`, value: t.name, ok: '改名' }))?.trim(); if (!name || name === t.name) return;
    if (field.type === 'tags') swap(t, name, `改成「${name}」`); else source.updateField(field.id, { options: field.options.map((o) => (o.id === t.id ? { ...o, name } : o)) }, { label: '改名' });
  };
  const tagMenu = (e, t) => { if (readonly) { e.preventDefault(); return; } const r = e.currentTarget.getBoundingClientRect(), can = field.type === 'tags' || canOptions(source, field); menu(pointAt(r.left, r.bottom + 4), [can && { label: '改名', icon: 'pencil-simple', run: () => rename(t) }, tags.length > 1 && { label: '合併到', icon: 'git-merge', sub: tags.filter((x) => x.id !== t.id).slice(0, 30).map((x) => ({ label: x.name, hint: String(x.all), run: () => swap(t, x.id, `併到「${x.name}」`) })) }, { label: `從 ${t.all} 筆拿掉`, icon: 'x', danger: true, run: () => swap(t, null, `拿掉「${t.name}」`) }].filter(Boolean), { title: t.name }); e.preventDefault(); };
  return html`<div class=${cx('mv-tg', auto && 'is-auto')}><div class="mv-tg-c" role="group" aria-label=${field.name}>${tags.slice(0, 200).map((t) => html`<button type="button" key=${t.id} aria-pressed=${picked.includes(t.id)} class=${cx('s-' + sizeOf(t.all, max, min), picked.includes(t.id) && 'is-on', picked.length > 0 && !picked.includes(t.id) && !t.count && 'is-dim')} onClick=${() => toggle(t.id)} onContextMenu=${(e) => tagMenu(e, t)}>${t.name}<small>${picked.length && !picked.includes('') ? t.count : t.all}</small></button>`)}${bare.length > 0 && html`<button type="button" class=${cx('s-1 is-bare', picked.includes('') && 'is-on')} aria-pressed=${picked.includes('')} onClick=${() => toggle('')}>沒有${field.name}<small>${bare.length}</small></button>`}</div>
    ${picked.length > 0 ? html`<section class="mv-tg-l"><header><h3>${picked.map((t) => (t === '' ? `沒有${field.name}` : tags.find((x) => x.id === t)?.name)).join('＋')}</h3><small>${list.length}</small><span class="sp" />${picked.length === 1 && picked[0] !== '' && !readonly && html`<${Btn} kind="plain" size="s" onClick=${(e) => tagMenu(e, tags.find((x) => x.id === picked[0]))}>整理這個標籤</${Btn}>`}<${Btn} kind="plain" size="s" onClick=${() => setPicked(NONE)}>清除</${Btn}></header><div class="mv-irs">${list.slice(0, n).map((o) => html`<${ItemRow} key=${o.id} p=${p} item=${o} tick=${tick} fields=${shown} />`)}${n < list.length && html`<i ref=${more} />`}${!list.length && html`<p class="vw-hint">沒有同時有這幾個的。</p>`}</div></section>` : html`<p class="mv-tg-h">點一個看有哪些，再點一個看同時有的。</p>`}</div>`;
}
