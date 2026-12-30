import { language, tr } from './tag-language.mjs';
import { div, span, el, small } from '../ui.mjs';
import { bar, note, stamp, quiet, soft } from './ui.mjs';
import { shelves, library, lookup, workCount, norm } from './directory.mjs';

export function workPicker(ctx, chips) {
  const root = div('st-references st-content');
  const loaded = new Map(),
    limits = new Map();
  let seq = 0,
    timer;
  const dispose = () => {
    clearTimeout(timer);
    ++seq;
  };
  function exact(text, group) {
    const key = norm(text);
    if (!key) return;
    for (const [id, items] of loaded) {
      if (group && id !== group) continue;
      const entry = items.find((i) => i.q.split('\0').includes(key));
      if (entry) return entry;
    }
  }
  function show(term, group, browse, choose) {
    const version = ++seq;
    const keys = group ? [group] : [...shelves.keys()];
    const needed = keys.filter((k) => shelves.has(k));
    const valid = () => ctx.valid() && version === seq;
    root.replaceChildren();
    limits.clear();
    clearTimeout(timer);
    root.hidden = (!browse && !norm(term)) || !needed.length;
    if (root.hidden) return;
    const counter = small(tr('查找中…'));
    const content = div('st-content');
    const info = () =>
      ctx.sheet(tr('作品圖鑑'), [
        div(
          'st-content',
          stamp('library', 'Wikidata · CC0'),
          note(tr('作品名稱與地區別名')),
          ...Array.from(shelves.values(), ([label, n]) =>
            bar(span('grow', tr(label)), el('b', '', n.toLocaleString(language()))),
          ),
          note(tr('部分名稱只有原文')),
        ),
      ]);
    root.append(
      bar(stamp('notebook-pen', tr('作品圖鑑')), span('grow'), counter, quiet(tr('來源'), info, 'info')),
      content,
    );
    function paint() {
      if (!valid()) return;
      const fragment = document.createDocumentFragment();
      let matches = 0,
        shown = 0,
        missed = 0;
      for (const key of needed) {
        const items = loaded.get(key);
        if (!items) {
          missed++;
          continue;
        }
        const cap = limits.get(key) || (group ? 48 : term ? 12 : 6);
        const result = lookup(items, term, cap);
        matches += result.count;
        if (!result.count) continue;
        const section = div(
          'st-result-section',
          bar(
            el('h3', '', tr(shelves.get(key)[0])),
            small(tr('{n} 筆', result.count.toLocaleString(language()))),
            span('grow'),
            !group && quiet(tr('查看此類'), () => choose(key), 'chevron-right'),
          ),
          chips(result.items),
        );
        shown += result.items.length;
        if (group && result.count > cap)
          section.append(
            soft(
              tr('顯示更多') + ' · ' + tr(shelves.get(key)[0]),
              () => {
                limits.set(key, cap + 60);
                paint();
              },
              'plus',
            ),
          );
        fragment.append(section);
      }
      if (missed) fragment.append(note(tr('部分圖鑑尚未下載')), soft(tr('重新下載'), start, 'refresh-cw'));
      if (!missed && !shown && !browse) root.hidden = true;
      else if (!missed && !shown) fragment.append(small(tr('沒有相符的圖鑑項目')));
      counter.textContent = tr(
        matches === workCount ? '共 {n} 筆' : '{n} 筆',
        matches.toLocaleString(language()),
      );
      content.replaceChildren(fragment);
    }
    async function start() {
      if (!valid()) return;
      const parts = await Promise.allSettled(needed.map(library));
      if (!valid()) return;
      parts.forEach((s, i) => {
        if (s.status === 'fulfilled') loaded.set(needed[i], s.value);
      });
      paint();
    }
    if (needed.every((k) => loaded.has(k))) paint();
    else timer = setTimeout(start, term ? 190 : 0);
  }
  return { root, show, exact, dispose };
}
