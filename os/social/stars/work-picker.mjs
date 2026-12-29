import { div, span, el, small, icon } from '../ui.mjs';
import { bar, note, stamp, quiet, soft, empty, selected } from './ui.mjs';
import { shelves, library, lookup, workCount, norm } from './directory.mjs';

export function workPicker(ctx, chips, bringResults) {
  const root = div('st-references st-content');
  const loaded = new Map(),
    limits = new Map();
  let seq = 0,
    timer;
  ctx.lifecycle({
    dispose: () => {
      clearTimeout(timer);
      ++seq;
    },
  });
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
    const counter = small('查找中…');
    const content = div('st-content');
    const info = () =>
      ctx.sheet('作品圖鑑', [
        div(
          'st-content',
          note(
            '從動漫作品、遊戲、音樂人、影視、書籍和美學風格中尋找同好。選取後能設定熟悉度、是否展示和用於配對。',
          ),
          ...Array.from(shelves.values(), ([label, n]) =>
            bar(span('grow', label), el('b', '', n.toLocaleString('zh-TW'))),
          ),
          note(
            '以 Wikidata 公共領域資料（CC0）整理，含繁簡名稱、部分地區譯名和別名。僅收錄名稱，不提供音源或作品內容。',
          ),
          note('在此裝置上搜尋。詞庫初次使用需連線下載，已快取時可離線搜尋。'),
        ),
      ]);
    root.append(
      bar(stamp('notebook-pen', '作品圖鑑'), span('grow'), counter, quiet('來源', info, 'info')),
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
            el('h3', '', shelves.get(key)[0]),
            small(result.count.toLocaleString('zh-TW') + ' 筆'),
            span('grow'),
            !group && quiet('查看此類', () => choose(key), 'chevron-right'),
          ),
          chips(result.items),
        );
        shown += result.items.length;
        if (group && result.count > cap)
          section.append(
            soft(
              '顯示更多' + shelves.get(key)[0],
              () => {
                limits.set(key, cap + 60);
                paint();
              },
              'plus',
            ),
          );
        fragment.append(section);
      }
      if (missed)
        fragment.append(
          note('部分圖鑑尚未下載，你仍可以使用基礎興趣。'),
          soft('重新下載', start, 'refresh-cw'),
        );
      else if (!shown)
        fragment.append(
          browse
            ? empty('沒有相符的圖鑑項目', '試試其他譯名，或按「新增」建立個人標籤。')
            : small('沒有相符的圖鑑項目'),
        );
      counter.textContent = (matches === workCount ? '共 ' : '') + matches.toLocaleString('zh-TW') + ' 筆';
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
      bringResults();
    }
    if (needed.every((k) => loaded.has(k))) paint();
    else timer = setTimeout(start, term ? 190 : 0);
  }
  return { root, show, exact };
}
