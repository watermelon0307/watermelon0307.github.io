import { el, div, span, small, button, primary, input, icon, action, toast } from '../ui.mjs';
import { risky } from '../safety.mjs';
import { bar, field, check, selected, quiet, soft, drop, opt, area } from './ui.mjs';
import {
  maxInterests as max,
  category,
  tags,
  searchTags,
  warmSearch,
  popular,
  selection,
  selectionKey,
  personal,
  titleOf,
  displayTag,
  levels,
  phases,
  official,
  tagKey,
} from './catalog.mjs';
import { workInfo, shelves } from './directory.mjs';
import { workPicker } from './work-picker.mjs';
import { tr, language, setLanguage, languages } from './tag-language.mjs';

const categories = [
  ['acg', '動漫', 'flower-2', 'rose'],
  ['gaming', '遊戲', 'gamepad-2', 'iris'],
  ['music', '音樂', 'headphones', 'blue'],
  ['film', '影視', 'clapperboard', 'sand'],
  ['art', '創作', 'palette', 'rose'],
  ['food', '美食', 'coffee', 'sand'],
  ['daily', '生活', 'heart', 'mint'],
  ['study', '學習', 'book-open', 'blue'],
  ['tech', '科技', 'cpu', 'mint'],
  ['photo', '攝影', 'camera', 'blue'],
  ['books', '閱讀', 'library', 'iris'],
  ['language', '語言', 'earth', 'mint'],
  ['style', '穿搭', 'sparkles', 'rose'],
  ['aesthetic', '美學', 'gem', 'iris'],
  ['nature', '動物', 'paw-print', 'sand'],
  ['garden', '植物', 'leaf', 'mint'],
  ['travel', '旅行', 'luggage', 'blue'],
  ['sport', '運動', 'dumbbell', 'iris'],
  ['craft', '手作', 'scissors', 'rose'],
  ['fantasy', '幻想', 'castle', 'iris'],
  ['calm', '自我探索', 'cloud', 'blue'],
  ['together', '交流', 'handshake', 'mint'],
  ['career', '職涯', 'briefcase', 'sand'],
];
// Only the small grid uses these captions. The full category name stays
// in the picker sheet, result heading, accessible name and search index.
const compactShelves = {
  acg: ['動漫', '动漫', 'アニメ', 'Anime'],
  gaming: ['遊戲', '游戏', 'ゲーム', 'Games'],
  music: ['音樂人', '音乐人', '音楽家', 'Artists'],
  film: ['影視', '影视', '映像', 'Film & TV'],
  books: ['書籍', '书籍', '書籍', 'Books'],
  style: ['風格', '风格', '美学', 'Styles'],
  travel: ['展館公園', '展馆公园', '旅先', 'Places'],
};
const compactEnglish = {
  photo: 'Photos',
  language: 'Lang.',
  aesthetic: 'Styles',
  calm: 'Self',
};
function captionOf(id, title, browse) {
  const lang = language();
  if (browse && compactShelves[id]) return compactShelves[id][languages.findIndex(([code]) => code === lang)];
  if (id === 'tech' && lang === 'ja') return 'テック';
  if (lang === 'en' && compactEnglish[id]) return compactEnglish[id];
  return tr(title);
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function animate(node, frames, duration = 180) {
  if (!reduced() && node.animate)
    return node.animate(frames, {
      duration,
      easing: 'cubic-bezier(.22,.65,.24,1)',
    });
}
function spring(node) {
  animate(node, [
    { transform: 'scale(.92)' },
    { transform: 'scale(1.055)', offset: 0.57 },
    { transform: 'scale(1)' },
  ]);
}
const nameOf = (t) => displayTag(t.id);
function matches(t, id) {
  return t.id === id || selectionKey(t.id) === selectionKey(id);
}
const privateView = (t) => (t.friends ? '雙向好友' : t.show ? '星友卡訪客' : '僅自己');
const canMatch = (t) => !personal(t.id) && t.phase !== 2 && !t.friends;

export function renderPicker(ctx, options = {}, pending, saveProfile) {
  warmSearch(() => ctx.valid() && !document.hidden);
  const { main, workspace, api, preview, close } = ctx;
  const base = api.profile;
  const draft = pending || structuredClone(base);
  const items = draft.tags;
  let dirty = false,
    busy = false,
    group = options?.group || '',
    limit = 54,
    browse = !!options?.works;
  const page = div('st-content st-picker');
  const picks = div('st-chips picked');
  const tabs = div('st-chooser');
  const pages = div('tg-pagination');
  let expanded = false;
  const fold = button('tg-summary', '', () => {
    expanded = !expanded;
    update();
  });
  const copyButton = action('copy', tr('複製已選興趣'), copy);
  const results = div('st-tags-pool');
  const amount = span('st-counter');
  const pinnedAmount = span('');
  const compact = div('tg-compact');
  const activeName = span('');
  function scrollTools() {
    const bottom = pin.querySelector('.tg-categories')?.getBoundingClientRect().bottom;
    const visible = page.classList.contains('tg-query')
      ? workspace.scrollTop > 200
      : bottom !== undefined && bottom < 82;
    page.classList.toggle('tg-deep', visible);
    compact.hidden = !visible;
  }

  const progress = div('tg-progress', span(''));
  const search = input('', options?.term || '', 48, 'search');
  const works = workPicker(ctx, chips);
  const pin = div('st-pinsearch');
  const footer = div('tg-shortcuts');
  const createBox = div('tg-create');
  const done = button('tg-done', '', commit);
  // The picker can show hundreds of results next to 50 selected interests.
  // Normalize each selection once per edit, not once per result per item.
  const selectedIds = new Map();
  const selectedKeys = new Map();
  const pickedNodes = new WeakMap();
  function indexSelection() {
    selectedIds.clear();
    selectedKeys.clear();
    for (const item of items) {
      selectedIds.set(item.id, item);
      const key = selectionKey(item.id);
      if (!selectedKeys.has(key)) selectedKeys.set(key, item);
    }
  }
  const find = (id) => selectedIds.get(id) || selectedKeys.get(selectionKey(id));
  const cleanup = new AbortController();
  const signal = cleanup.signal;
  workspace.addEventListener('scroll', scrollTools, { passive: true, signal });
  const activeTab = () => tabs.querySelector('button[aria-pressed="true"]');
  let dragging, dismissLimit;
  let openEdit = options?.edit;
  let previous = '';
  search.autocomplete = 'off';
  search.spellcheck = false;
  search.enterKeyHint = 'search';
  amount.setAttribute('role', 'status');
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-valuemax', max);
  tabs.setAttribute('role', 'group');
  function sheet(title, content, back) {
    ctx.sheet(title, content, back);
    ctx.dialog.lang = language();
    const X = ctx.dialog.querySelector('.sheethead [aria-label="關閉"]');
    X?.setAttribute('aria-label', tr('關閉'));
    ctx.dialog.addEventListener('close', () => ctx.dialog.removeAttribute('lang'), { once: true, signal });
  }
  function setDirty() {
    dirty = JSON.stringify(base) !== JSON.stringify(draft);
    ctx.changed(dirty);
  }
  function beforeLeave(e) {
    if (dirty) {
      e.preventDefault();
      e.returnValue = true;
    }
  }
  document.addEventListener('wos:before-update', beforeLeave, { signal });
  window.addEventListener('beforeunload', beforeLeave, { signal });
  window.addEventListener('resize', () => positionTab(false), { signal });
  ctx.lifecycle({
    dispose: () => {
      dismissLimit?.();
      cleanup.abort();
      works.dispose();
      ctx.dialog.removeAttribute('lang');
    },
  });
  async function commit() {
    if (busy || !ctx.valid()) return;
    busy = true;
    done.disabled = true;
    page.setAttribute('aria-busy', 'true');
    done.textContent = '…';
    try {
      if (!(await saveProfile(ctx, base, draft)) || !ctx.valid()) return;
      dirty = false;
      ctx.changed(false);
      try {
        navigator.vibrate?.(9);
      } catch {
        /* Optional device feedback. */
      }
      ctx.railRefresh();
      ctx.replace('me');
      toast(tr(preview ? '已儲存至本機示範' : '已同步興趣設定'));
    } finally {
      busy = false;
      done.disabled = false;
      page.removeAttribute('aria-busy');
      done.textContent = tr('完成');
      count();
    }
  }
  function count() {
    amount.replaceChildren(String(items.length), small('/' + max));
    pinnedAmount.textContent = items.length + ' / ' + max;
    progress.setAttribute('aria-valuenow', items.length);
    progress.firstChild.style.transform = 'scaleX(' + items.length / max + ')';
    fold.setAttribute('aria-expanded', String(expanded));
    fold.setAttribute('aria-label', tr(expanded ? '收合我的興趣' : '展開我的興趣'));
    fold.replaceChildren(
      span('tg-box', icon('bookmark', 20)),
      el('h2', 'grow', tr('我的興趣')),
      amount,
      icon(expanded ? 'chevron-up' : 'chevron-down', 18),
    );
    copyButton.hidden = !items.length;
    pin.classList.toggle('all-picked', expanded);
  }
  function selectedChip(t) {
    const title = tr(levels[t.level]) + ' · ' + tr(privateView(t));
    const cached = pickedNodes.get(t);
    if (cached?.locale === language()) {
      cached.chip.title = title;
      return cached.chip;
    }
    const label = nameOf(t);
    const editButton = button('tg-name', tr('編輯') + ' ' + label, () => edit(t), '#' + label);
    const remove = button('tg-remove', tr('移除') + ' ' + label, () => toggle(t.id), icon('x', 14));
    const chip = span('st-chip selected-tag', editButton, remove);
    chip.dataset.picked = t.id;
    chip.title = title;
    pickedNodes.set(t, { chip, locale: language() });
    chip.draggable = true;
    chip.ondragstart = (e) => {
      dragging = t;
      e.dataTransfer.effectAllowed = 'move';
      // Keep private label text out of other windows and applications.
      e.dataTransfer.setData('application/x-warmth-interest', 'move');
    };
    chip.ondragend = () => (dragging = null);
    chip.ondragover = (e) => {
      if (dragging && t !== dragging) e.preventDefault();
    };
    chip.ondrop = (e) => {
      if (!dragging) return;
      e.preventDefault();
      move(dragging, items.indexOf(t));
      dragging = null;
    };
    return chip;
  }
  function update(added, removed) {
    if (removed) dismissLimit?.();
    const reposition = !added && !reduced();
    const old = new Map();
    if (reposition) {
      for (const node of picks.querySelectorAll('[data-picked]'))
        old.set(node.dataset.picked, node.getBoundingClientRect());
    }
    const was = picks.scrollTop;
    indexSelection();
    count();
    if (removed && reposition) {
      const original = [...picks.children].find((node) => node.dataset.picked === removed.id);
      if (original) {
        const rect = old.get(removed.id),
          ghost = original.cloneNode(true);
        ghost.removeAttribute('data-picked');
        ghost.inert = true;
        ghost.setAttribute('aria-hidden', 'true');
        ghost.classList.add('tg-ghost');
        Object.assign(ghost.style, {
          left: rect.left + 'px',
          top: rect.top + 'px',
          width: rect.width + 'px',
        });
        pin.append(ghost);
        const transition = animate(ghost, [{ opacity: 0.9 }, { opacity: 0, transform: 'scale(.8)' }], 125);
        if (transition) transition.finished.finally(() => ghost.remove()).catch(() => {});
        else ghost.remove();
      }
    }
    const portion = expanded ? items : items.slice(0, 5);
    const nodes = portion.length ? portion.map(selectedChip) : [small(tr('尚未選擇'))];
    if (items.length > portion.length) {
      const more = button('tg-count', '+' + (items.length - portion.length), () => {
        expanded = true;
        update();
      });
      more.setAttribute('aria-description', tr('展開我的興趣'));
      nodes.push(more);
    }
    // Remove stale chips first, so a deletion doesn't detach every
    // surviving chip to the right of it or disturb their keyboard focus.
    const keep = new Set(nodes);
    for (const node of [...picks.children]) if (!keep.has(node)) node.remove();
    nodes.forEach((node, i) => {
      const current = picks.children[i];
      if (node !== current) picks.insertBefore(node, current || null);
    });
    if (added && items.length > portion.length) spring(picks.lastElementChild);
    picks.scrollTop = added ? picks.scrollHeight : was;
    const sameOffset = reposition && was === picks.scrollTop;
    for (const node of picks.querySelectorAll('[data-picked]')) {
      const rect = old.get(node.dataset.picked);
      if (added && node.dataset.picked === added.id) spring(node);
      if (sameOffset && rect) {
        const box = node.getBoundingClientRect();
        const x = rect.left - box.left,
          y = rect.top - box.top;
        if (x || y)
          animate(node, [{ transform: 'translate(' + x + 'px,' + y + 'px)' }, { transform: 'none' }], 190);
      }
    }
    for (const node of page.querySelectorAll('button[data-tag]')) {
      const on = !!find(node.dataset.tag);
      if (node.classList.contains('active') === on) continue;
      node.classList.toggle('active', on);
      node.setAttribute('aria-pressed', String(on));
      if (on) spring(node);
    }
    setDirty();
  }
  function move(t, to) {
    const from = items.indexOf(t);
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    items.splice(from, 1);
    items.splice(to, 0, t);
    update();
  }
  function add(id) {
    if (items.length >= max) {
      dismissLimit = toast(tr('最多可選 {n} 項興趣。先移除一項再新增。', max));
      return;
    }
    const t = selection(id);
    items.push(t);
    update(t);
    return t;
  }
  function toggle(id) {
    const existing = find(id);
    if (existing) {
      const i = items.indexOf(existing);
      const focused = picks.contains(document.activeElement);
      items.splice(i, 1);
      update(null, existing);
      if (focused)
        (picks.children[Math.min(i, items.length - 1)]?.querySelector('.tg-name') || search).focus({
          preventScroll: true,
        });
    } else add(id);
  }

  function edit(t) {
    const next = { ...t };
    const item = tags.get(t.id) || workInfo(t.id);
    const stars = div('st-ratings'),
      legend = el('b', 'st-level');
    const prefs = div('st-controls');
    const label = nameOf(t);
    const position = div('tg-move');
    let offset = items.indexOf(t);
    function placement() {
      const earlier = action('arrow-up', tr('上移'), () => {
        offset--;
        placement();
      });
      const later = action('arrow-down', tr('下移'), () => {
        offset++;
        placement();
      });
      earlier.disabled = offset <= 0;
      later.disabled = offset >= items.length - 1;
      position.replaceChildren(
        span('grow', tr('排序')),
        earlier,
        span('', offset + 1 + ' / ' + items.length),
        later,
      );
    }
    function rate() {
      legend.textContent = tr(levels[next.level]);
      stars.replaceChildren(
        ...levels.map((level, i) =>
          selected(
            i + ' ' + tr('星') + ' · ' + tr(level),
            next.level === i,
            () => {
              next.level = i;
              rate();
            },
            i === 0 ? '☆' : i + ' ★',
          ),
        ),
      );
    }
    function privacy() {
      const visible = !!(next.show || next.friends);
      prefs.replaceChildren(
        check(tr('在我的星友卡展示'), visible, (on) => {
          next.show = on;
          delete next.friends;
          privacy();
        }),
      );
      if (visible) {
        prefs.append(
          field(
            tr('顯示範圍'),
            drop(
              tr('顯示範圍'),
              [
                ['contacts', tr('雙向好友')],
                ['audience', tr('星友卡訪客')],
              ],
              next.friends ? 'contacts' : 'audience',
              (v) => {
                next.show = v === 'audience';
                if (v === 'contacts') next.friends = true;
                else delete next.friends;
                privacy();
              },
            ),
          ),
        );
        if (!draft.discoverable) prefs.append(small(tr('星友卡目前未公開')));
      }
      if (!canMatch(next)) {
        next.match = false;
        prefs.append(small(tr('此項不參與配對')));
      } else prefs.append(check(tr('用於同好配對與推薦'), next.match, (v) => (next.match = v)));
    }
    placement();
    rate();
    privacy();
    sheet(tr('編輯興趣'), [
      div(
        'st-content tg-edit',
        item
          ? small(
              tr(category.get(item.group).title) +
                ' · ' +
                tr(item.section) +
                (item.qid ? ' · ' + item.qid : ''),
            )
          : small(tr('自訂興趣')),
        bar(el('h2', 'grow', label), !item && action('pencil', tr('編輯自訂興趣'), () => custom(t))),
        bar(span('grow', tr('喜愛程度')), legend),
        stars,
        field(
          tr('目前狀態'),
          drop(tr('目前狀態'), opt(phases.map((v) => tr(v))), next.phase, (v) => {
            next.phase = +v;
            privacy();
          }),
        ),
        prefs,
        items.length > 1 && position,
        primary(tr('套用變更'), () => {
          if (!next.friends) delete t.friends;
          Object.assign(t, next);
          if (items.indexOf(t) !== offset) move(t, offset);
          else update();
          close();
        }),
        !personal(t.id) &&
          quiet(
            tr('查看同好話題'),
            () => {
              close();
              ctx.open('topic', t.id);
            },
            'orbit',
          ),
        quiet(
          tr('移除此興趣'),
          () => {
            toggle(t.id);
            close();
          },
          'trash-2',
        ),
      ),
    ]);
  }
  function custom(t) {
    const field = input(tr('新增自訂興趣'), t ? titleOf(t.id) : search.value.trim().slice(0, 18), 18);
    field.autocomplete = 'off';
    const caption = small('');
    const live = span('st-chip selected-tag');
    const hint = small('');
    hint.setAttribute('role', 'alert');
    const validate = () => {
      const label = field.value.normalize('NFKC').trim();
      caption.textContent = label.length + ' / 18';
      live.textContent = label || tr('自訂興趣');
      hint.textContent = '';
    };
    field.oninput = validate;
    validate();
    const apply = primary(
      tr(t ? '套用變更' : '新增興趣'),
      () => {
        const label = field.value.normalize('NFKC').trim();
        if (!tagKey(label) || label.length > 18 || /[/<>]/.test(label) || risky(label, true)) {
          hint.textContent = tr('請換個名稱，請勿留下聯絡方式');
          return;
        }
        const id = (official(label) || works.exact(label))?.id || 'custom/' + label;
        if (items.some((item) => item !== t && matches(item, id))) {
          hint.textContent = tr('你已選擇這項興趣');
          return;
        }
        if (t) {
          if (t.id !== id) {
            // Renaming a custom interest must not publish the new text.
            items[items.indexOf(t)] = { ...selection(id), level: t.level, phase: t.phase };
            update();
          }
        } else if (!add(id)) return;
        close();
        if (search.value) {
          search.value = '';
          group = '';
          browse = false;
          refresh();
        }
        reveal();
      },
      t ? 'check' : 'plus',
    );
    field.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        apply.click();
      }
    };
    sheet(tr(t ? '編輯自訂興趣' : '建立專屬標籤'), [
      div(
        'tg-custom',
        bar(span('grow', tr('自訂標籤名稱')), caption),
        field,
        hint,
        div('tg-live', live),
        apply,
      ),
    ]);
    field.focus({ preventScroll: true });
    if (t) field.select();
  }
  function batch() {
    const allowed = items.filter(canMatch);
    const switches = div('tg-switches');
    const paint = () =>
      switches.replaceChildren(
        ...items.map((t) => {
          const c = check(nameOf(t), t.match, (v) => {
            t.match = v;
            setDirty();
          });
          if (!canMatch(t)) {
            c.querySelector('input').disabled = true;
            c.querySelector('.grow').append(small(tr('此項不參與配對')));
          }
          return c;
        }),
      );
    function apply(v) {
      for (const t of allowed) t.match = v;
      setDirty();
      paint();
    }
    paint();
    sheet(tr('興趣配對'), [
      div(
        'st-content tg-edit',
        allowed.length > 0 &&
          bar(
            soft(tr('全部使用'), () => apply(true)),
            soft(tr('全部停用'), () => apply(false)),
          ),
        items.length ? switches : small(tr('尚未選擇')),
        primary(tr('完成'), close),
      ),
    ]);
  }
  async function copy() {
    if (!items.length) return;
    const value = items.map(nameOf).join(language() === 'en' ? ', ' : '、');
    try {
      await navigator.clipboard.writeText(value);
      if (ctx.valid()) toast(tr('已複製 {n} 項興趣', items.length));
    } catch {
      if (!ctx.valid()) return;
      const text = area(tr('已選興趣'), 2200, value);
      text.readOnly = true;
      sheet(tr('複製已選興趣'), [text]);
      text.select();
    }
  }
  function chooseLanguage() {
    sheet(tr('選擇語言'), [
      div(
        'tg-languages',
        languages.map(([code, text]) => {
          const b = selected(
            text,
            language() === code,
            () => {
              setLanguage(code);
              close();
              draw();
            },
            [span('grow', text), language() === code && icon('check', 18)],
          );
          b.lang = code;
          return b;
        }),
      ),
    ]);
  }
  function chips(entries) {
    return div(
      'st-chips tags',
      entries.map((t) => {
        const label = tags.has(t.id) ? tr(t.label) : t.label;
        const b = selected(label, !!find(t.id), () => toggle(t.id), [
          span('', label),
          icon('plus', 14),
          icon('check', 14),
        ]);
        b.dataset.tag = t.id;
        b.title = t.qid
          ? tr(t.section) + ' · ' + t.qid + (t.also.length ? ' · ' + t.also.join('、') : '')
          : tr(t.section);
        return b;
      }),
    );
  }

  function paintResults() {
    const term = search.value.trim();
    page.classList.toggle('tg-query', !!term);
    const hits = term || group ? searchTags(term, group) : [];
    const fragment = document.createDocumentFragment();
    createBox.replaceChildren(
      button(
        'tg-add',
        tr('建立專屬標籤'),
        () => custom(),
        span('tg-box', icon('tags', 20)),
        span(
          'copy',
          el(
            'b',
            '',
            term && term.length <= 18 && !official(term) ? tr('建立「{n}」', term) : tr('建立專屬標籤'),
          ),
          small(tr('找不到喜歡的興趣？')),
        ),
        icon('chevron-right', 18),
      ),
    );
    createBox.classList.toggle('direct', !!term && !hits.length);
    works.show(term, group, browse, (id) => choose(id, true));
    results.hidden = browse;
    footer.querySelector('.quiet').lastChild.textContent = tr(browse ? '回到興趣' : '作品圖鑑');
    footer.querySelector('.quiet').setAttribute('aria-label', tr(browse ? '回到興趣' : '作品圖鑑'));
    if (browse) {
      results.replaceChildren();
      return;
    }
    if (!term && !group) {
      fragment.append(
        bar(el('h2', 'grow', tr('熱門興趣')), action('sparkles', tr('所有分類'), allCategories)),
        chips(popular.map((id) => tags.get(id))),
      );
    } else {
      const active = category.get(group);
      if (term) {
        const outcome = small(tr('{n} 筆', hits.length));
        outcome.setAttribute('role', 'status');
        fragment.append(bar(el('h2', 'grow', tr('搜尋結果')), outcome));
        if (hits.length) fragment.append(chips(hits.slice(0, limit)));
      } else {
        fragment.append(
          bar(
            el('h2', 'grow', tr(active.title)),
            quiet(tr('查看星球'), () => ctx.open('world', group), 'orbit'),
          ),
        );
        let used = 0;
        const seen = new Set();
        for (const s of active.sections) {
          const visible = s.tags
            .filter((t) => {
              const key = selectionKey(t.id);
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            })
            .slice(0, limit - used);
          if (!visible.length) continue;
          fragment.append(div('st-result-section', el('h3', '', tr(s.title)), chips(visible)));
          used += visible.length;
          if (used >= limit) break;
        }
      }
      if (term ? hits.length > limit : new Set(hits.map((t) => selectionKey(t.id))).size > limit)
        fragment.append(
          soft(
            tr('載入更多興趣'),
            () => {
              limit += 54;
              paintResults();
            },
            'plus',
          ),
        );
    }
    results.replaceChildren(fragment);
  }
  function pageIndicator() {
    const active = Math.round(tabs.scrollLeft / Math.max(tabs.clientWidth, 1));
    Array.from(pages.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === active)));
  }
  function goToPage(i, smooth = true) {
    tabs.scrollTo({ left: tabs.clientWidth * i, behavior: reduced() || !smooth ? 'instant' : 'smooth' });
    pageIndicator();
  }
  function positionTab(smooth) {
    const current = activeTab()?.parentElement;
    if (current && tabs.isConnected) goToPage([...tabs.children].indexOf(current), smooth);
  }
  function reveal() {
    if (page.isConnected && workspace.scrollTop > 0) workspace.scrollTop = 0;
  }
  function categoryOptions() {
    return [
      ['', search.value.trim() || browse ? '全部' : '推薦', 'sparkles', 'blue'],
      ...(browse
        ? [...shelves].map(([id, [label]]) => [id, label, ...categories.find((c) => c[0] === id).slice(2)])
        : categories),
    ];
  }
  function allCategories() {
    const catButtons = categoryOptions().map(([id, title, glyph, color]) => {
      const b = selected(
        tr(title),
        group === id,
        () => {
          close();
          choose(id, browse);
        },
        [icon(glyph, 17), tr(title)],
      );
      b.dataset.tone = color;
      return b;
    });
    sheet(tr('所有分類'), [
      div('tg-directory', catButtons),
      soft(
        tr(browse ? '回到興趣' : '作品圖鑑'),
        () => {
          close();
          choose('', !browse);
        },
        'notebook-pen',
      ),
    ]);
  }
  function filters() {
    const keys = categoryOptions();
    activeName.textContent = tr(keys.find((x) => x[0] === group)?.[1] || '推薦');
    const key = [language(), browse, keys[0][1]].join('.');
    if (key !== previous) {
      previous = key;
      tabs.replaceChildren();
      pages.replaceChildren();
      for (let i = 0; i < keys.length; i += 10) {
        const buttons = keys.slice(i, i + 10).map(([id, title, glyph, color]) => {
          const b = selected(tr(title), id === group, () => choose(id, browse), [
            span('tg-box', icon(glyph, 22)),
            span('tg-category-title', captionOf(id, title, browse)),
          ]);
          b.dataset.category = id;
          b.setAttribute('aria-label', tr('興趣分類') + ' · ' + tr(title));
          b.dataset.tone = color;
          return b;
        });
        tabs.append(div('tg-group', buttons));
        pages.append(button('', tr('第 {n} 頁', i / 10 + 1), () => goToPage(i / 10), span('')));
      }
    } else {
      for (const b of tabs.querySelectorAll('button')) {
        const active = b.dataset.category === group;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('active', active);
      }
    }
    pages.hidden = pages.childElementCount < 2;
    positionTab(true);
  }
  function refresh() {
    limit = 54;
    filters();
    paintResults();
    reveal();
  }
  function choose(id, worksOnly = false) {
    group = id;
    browse = worksOnly;
    refresh();
    animate(browse ? works.root : results, [
      { opacity: 0.18, transform: 'translateY(4px)' },
      { opacity: 1, transform: 'none' },
    ]);
  }
  function draw() {
    dismissLimit?.();
    page.lang = language();
    const back = action('chevron-left', tr('返回'), ctx.back);
    done.textContent = tr('完成');
    done.setAttribute('aria-label', tr('完成'));
    const heading = el(
      'header',
      'tg-head',
      back,
      div(
        'grow',
        el('h1', '', tr('興趣標籤')),
        div(
          'tg-caption',
          span('', language() === 'ja' ? 'WARMTH' : '趣味タグ'),
          preview && button('tg-demo', tr('本機示範'), ctx.login, tr('示範')),
        ),
      ),
      done,
    );
    compact.hidden = true;
    compact.replaceChildren(
      button(
        'tg-jump',
        tr('我的興趣'),
        () => {
          expanded = true;
          update();
          reveal();
          fold.focus({ preventScroll: true });
        },
        icon('bookmark', 16),
        pinnedAmount,
        icon('chevron-up', 14),
      ),
      span('grow'),
      button('tg-pivot', tr('選擇分類'), allCategories, activeName, icon('chevron-down', 15)),
      action('search', tr('搜尋作品、遊戲與興趣'), () => {
        reveal();
        search.focus();
      }),
    );
    heading.append(compact);
    tabs.setAttribute('aria-label', tr('興趣分類'));
    tabs.onscroll = pageIndicator;
    picks.setAttribute('aria-label', tr('已選興趣'));
    search.placeholder = tr('搜尋作品、遊戲與興趣');
    search.setAttribute('aria-label', search.placeholder);
    progress.setAttribute('aria-label', tr('已選興趣'));
    search.oninput = (e) => {
      if (e.isComposing) return;
      if (search.value.trim() && expanded) {
        expanded = false;
        update();
      }
      if (search.value.trim() && !browse) group = '';
      refresh();
    };
    search.oncompositionend = search.oninput;
    search.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        search.blur();
      }
    };
    const copyNew = tr('複製已選興趣');
    copyButton.setAttribute('aria-label', copyNew);
    pin.replaceChildren(
      div('st-selected', fold, picks, progress),
      div(
        'tg-search',
        el('label', 'search', icon('search', 18), search),
        button('tg-plus', tr('新增'), () => custom(), icon('plus', 22)),
      ),
      div('tg-categories', tabs, pages),
    );
    footer.replaceChildren(
      quiet(tr(browse ? '回到興趣' : '作品圖鑑'), () => choose('', !browse), 'library'),
      quiet(tr('配對設定'), batch, 'sliders-horizontal'),
      action('earth', tr('選擇語言'), chooseLanguage),
      copyButton,
    );
    page.replaceChildren(heading, pin, results, works.root, createBox, footer);
    main.replaceChildren(page);
    update();
    refresh();
    document.fonts?.ready.then(() => {
      if (ctx.valid()) positionTab(false);
    });
    if (openEdit) {
      const t = find(openEdit);
      openEdit = null;
      if (t) edit(t);
    }
  }
  draw();
  if (options?.create) custom();
}
