import { shelves, workInfo, norm } from './directory.mjs';
import { customize } from './workshop.mjs';
import { tint, recolor, rooms } from './outfit.mjs';
import { reconcile } from './reconcile.mjs';
import { workPicker } from './work-picker.mjs';
import { el, div, span, small, button, primary, input, icon, action, toast } from '../ui.mjs';
import {
  planets,
  category,
  searchTags,
  tags,
  levels,
  phases,
  selection,
  titleOf,
  personal,
  presetTags,
  styles,
  methods,
  goals,
  symbols,
  coverIds,
} from './catalog.mjs';
import {
  note,
  card,
  field,
  bar,
  tag,
  quiet,
  soft,
  stamp,
  selected,
  drop,
  check,
  profileClass,
  profilePicture,
  opt,
  area,
  simpleTags,
  empty,
  askAuth,
} from './ui.mjs';
import { risky } from '../echo.mjs';
const clone = (profile) => structuredClone(profile);
async function saveProfile(ctx, base, draft) {
  const editor = ctx.main.querySelector('.st-content');
  if (editor) editor.inert = true;
  try {
    return await storeOrReview(ctx, base, draft);
  } finally {
    if (editor) editor.inert = false;
  }
}
async function storeOrReview(ctx, base, draft) {
  try {
    await ctx.api.stars('save', { p_data: draft });
    return ctx.valid();
  } catch (err) {
    if (!ctx.valid()) return false;
    if (err.code !== 'LINK_STALE') throw err;
  }
  await ctx.api.stars('home');
  if (!ctx.valid()) return false;
  const { result, kept, review } = reconcile(base, draft, ctx.api.profile);
  const show = (candidate) => {
    if (!ctx.valid()) return;
    ctx.close();
    ctx.reopenDraft(candidate);
    if (candidate) toast('已合併至草稿，請確認後再儲存。');
    else toast('已載入最新設定');
  };
  ctx.sheet('另一台裝置已更新', [
    div(
      'st-content',
      note('本次修改尚未儲存。兩邊都改過的欄位以最新設定為準，不會自動開啟展示、配對或邀請。'),
      kept.length > 0 && card(el('b', '', '可保留的變更'), note(kept.join('、'))),
      review.length > 0 &&
        card(
          el('b', '', '請重新確認'),
          note(review.join('、')),
          note('請確認衝突的內容與公開權限。合併時新增的興趣預設不展示、不配對，總數最多 30 項。'),
        ),
      kept.length > 0 && primary('合併到草稿', () => show(result), 'clipboard-check'),
      soft('捨棄草稿並載入最新設定', () => show()),
      quiet('回到原稿', ctx.close),
    ),
  ]);
  return false;
}

export function interests(ctx, options = {}, pending) {
  const { api, main, sheet, close, preview } = ctx;
  const base = api.profile;
  const draft = pending || clone(base);
  const selectedTags = draft.tags;
  let group = options?.group || '',
    limit = 66,
    browse = !!options?.works;
  const box = div('st-content st-picker');
  const counter = span('st-counter'),
    ring = span('st-gauge', counter),
    list = div('st-tags-pool'),
    picked = div('st-chips picked');
  const search = input('搜尋興趣、作品或類別', options?.term || '', 48, 'search');
  search.autocomplete = 'off';
  const tabs = div('st-chooser');
  const works = workPicker(ctx, chips, bringResults);
  const find = (id) => selectedTags.find((t) => t.id === id);
  const update = () => {
    counter.textContent = selectedTags.length + '/30';
    ring.style.setProperty('--used', String((selectedTags.length * 100) / 30) + '%');
    picked.replaceChildren();
    if (!selectedTags.length) picked.append(note('從下方選擇興趣。每個標籤都可以單獨調整。'));
    for (const t of selectedTags) {
      const label = titleOf(t.id);
      const b = button(
        'st-chip selected-tag',
        '編輯 ' + label,
        () => edit(t),
        span('', label),
        span('st-pips', t.level > 0 ? '★'.repeat(t.level) : '☆'),
      );
      b.title =
        levels[t.level] +
        ' · ' +
        (t.match ? '用於配對' : '不用於配對') +
        ' · ' +
        (t.show ? '可展示' : '不展示');
      picked.append(b);
    }
    copy.textContent = '複製已選興趣 · ' + selectedTags.length + ' 項';
    copy.disabled = !selectedTags.length;
    const summary =
      selectedTags.filter((t) => t.match).length +
      ' 項用於配對，' +
      selectedTags.filter((t) => t.show).length +
      ' 項可在星友卡展示';
    status.textContent = summary;
    ctx.changed(JSON.stringify(api.profile) !== JSON.stringify(draft));
  };
  const add = (id) => {
    if (find(id)) return;
    if (selectedTags.length >= 30) {
      toast('最多可選 30 項興趣。先移除一項再新增。');
      return;
    }
    const t = selection(id);
    selectedTags.push(t);
    return t;
  };
  const toggle = (id) => {
    const old = find(id);
    if (old) selectedTags.splice(selectedTags.indexOf(old), 1);
    else add(id);
    update();
    for (const b of box.querySelectorAll('button[data-tag]')) {
      if (b.dataset.tag !== id) continue;
      const on = !!find(id);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
      b.replaceChildren(...(on ? [icon('check', 15)] : []), titleOf(id));
    }
  };
  function edit(t) {
    const next = { ...t },
      item = tags.get(t.id) || workInfo(t.id),
      label = titleOf(t.id);
    const stars = div('st-ratings'),
      legend = el('b', 'st-level'),
      prefs = div('st-controls');
    const rate = () => {
      legend.textContent = levels[next.level];
      stars.replaceChildren(
        ...levels.map((v, i) =>
          selected(
            i + ' 星 · ' + v,
            next.level === i,
            () => {
              next.level = i;
              rate();
            },
            i === 0 ? '☆' : String(i) + ' ★',
          ),
        ),
      );
    };
    const privacy = () => {
      prefs.replaceChildren(check('在我的星友卡展示', next.show, (v) => (next.show = v)));
      if (personal(next.id)) prefs.append(note('自訂與情緒類標籤不參與配對計分。'));
      else if (next.phase === 2) {
        next.match = false;
        prefs.append(note('暫時退坑的標籤已停止配對。'));
      } else prefs.append(check('用於同好配對與推薦', next.match, (v) => (next.match = v)));
    };
    rate();
    privacy();
    sheet('編輯興趣', [
      div(
        'st-content',
        small(
          item
            ? category.get(item.group).title +
                ' · ' +
                item.section +
                (item.qid ? ' · Wikidata ' + item.qid : '')
            : '自訂興趣',
        ),
        el('h2', '', label),
        bar(stamp('star', '喜愛程度'), legend),
        stars,
        field(
          '目前狀態',
          drop('目前狀態', opt(phases), next.phase, (v) => {
            next.phase = +v;
            privacy();
          }),
        ),
        prefs,
        note('星友卡需另行開啟展示。雙方都願意展示並使用同一標籤時，才會看到該項共同興趣。'),
        primary('套用變更', () => {
          Object.assign(t, next);
          update();
          close();
        }),
        !personal(t.id) &&
          quiet(
            '查看同好話題',
            () => {
              close();
              ctx.open('topic', t.id);
            },
            'orbit',
          ),
        quiet(
          '移除此興趣',
          () => {
            toggle(t.id);
            close();
          },
          'trash-2',
        ),
      ),
    ]);
  }
  function chips(items) {
    return div(
      'st-chips tags',
      items.map((t) => {
        const b = selected(t.label, !!find(t.id), () => toggle(t.id), [
          find(t.id) && icon('check', 15),
          t.label,
        ]);
        b.dataset.tag = t.id;
        if (t.qid) b.title = t.section + ' · ' + t.qid + (t.also.length ? ' · ' + t.also.join('、') : '');
        return b;
      }),
    );
  }
  function results() {
    const fragment = document.createDocumentFragment();
    const term = search.value.trim();
    works.show(term, group, browse, (id) => choose(id, true));
    basic.hidden = list.hidden = browse;
    if (browse) {
      list.replaceChildren();
      return;
    }
    if (!term && !group) {
      fragment.append(el('h3', '', '從這裡開始'), chips(presetTags.map((id) => tags.get(id))));
    }
    const matches = searchTags(term, group);
    if (!matches.length && !works.root.hidden) basic.hidden = list.hidden = true;
    if (!matches.length && works.root.hidden)
      fragment.append(empty('沒有找到相符的興趣', '可以換一個關鍵字，或新增自訂興趣。'));
    const groups = new Map();
    for (const t of matches.slice(0, limit)) {
      const key = t.group + '/' + t.section;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }
    let prev = '',
      section;
    for (const items of groups.values()) {
      const { group: g, section: label } = items[0],
        p = category.get(g);
      if (prev !== g) {
        section = div(
          'st-result-section',
          bar(
            icon(p.icon),
            el('h3', '', p.title),
            span('grow'),
            quiet('查看星球', () => ctx.open('world', p.id)),
          ),
        );
        fragment.append(section);
        prev = g;
      }
      section.append(small(label), chips(items));
    }
    if (matches.length > limit)
      fragment.append(
        soft(
          '載入更多興趣',
          () => {
            limit += 75;
            results();
          },
          'plus',
        ),
      );
    list.replaceChildren(fragment);
    outcome.textContent = matches.length + ' 筆';
  }
  function choose(id, only) {
    group = id;
    browse = only;
    limit = 66;
    filters();
    results();
    const active = Array.from(tabs.querySelectorAll('[aria-pressed=true]')).at(-1);
    if (active)
      tabs.scrollLeft = Math.max(
        0,
        active.offsetLeft - tabs.offsetLeft - tabs.clientWidth * 0.5 + active.offsetWidth * 0.5,
      );
    bringResults();
  }
  function bringResults() {
    const pin = tabs.closest('.st-pinsearch');
    if (!pin) return;
    const dock = box.querySelector('.st-dock');
    const first = box.querySelector('.st-tags-pool [data-tag],.st-references [data-tag]');
    const space = ctx.workspace.getBoundingClientRect();
    const gap = pin.previousElementSibling.getBoundingClientRect().bottom - space.top;
    if (
      gap < 0 ||
      (first &&
        first.getBoundingClientRect().bottom > Math.min(space.bottom, dock.getBoundingClientRect().top) - 14)
    )
      ctx.workspace.scrollBy({ top: gap + 6, behavior: 'instant' });
  }
  function filters() {
    const categories = browse
      ? [...shelves].map(([k, [label]]) => [k, label])
      : planets.map((p) => [p.id, p.title]);
    const button = selected('作品圖鑑', browse, () => choose('', !browse), [
      icon('notebook-pen', 15),
      browse ? '回到興趣' : '作品圖鑑',
    ]);
    tabs.replaceChildren(
      button,
      ...[['', '全部'], ...categories].map(([id, label]) =>
        selected(label, group === id, () => choose(id, browse)),
      ),
    );
  }
  const custom = () => {
    const f = input('新增自訂興趣', search.value.trim().slice(0, 18), 18);
    sheet('自訂興趣', [
      div(
        'st-content',
        note('最多 18 字。自訂興趣預設只保留在自己的檔案，不用於配對。'),
        f,
        primary(
          '新增興趣',
          () => {
            const label = f.value.normalize('NFKC').trim();
            if (!label || label.length > 18 || /[/<>]/.test(label) || risky(label, true))
              return toast('請換個名稱，請勿留下聯絡方式');
            const official =
              searchTags(label).find((t) => norm(t.label) === norm(label)) || works.exact(label, group);
            const id = official?.id || 'custom/' + label;
            if (find(id)) return toast('你已選擇這項興趣');
            if (add(id)) {
              search.value = '';
              group = '';
              update();
              filters();
              results();
              close();
            }
          },
          'plus',
        ),
      ),
    ]);
    f.focus();
  };
  const copy = button('quiet', '複製已選興趣', async () => {
    const value = selectedTags.map((t) => titleOf(t.id)).join('、');
    try {
      await navigator.clipboard.writeText(value);
      toast('已複製 ' + selectedTags.length + ' 項興趣');
    } catch {
      const a = area('已選興趣', 1024, value);
      a.readOnly = true;
      sheet('複製已選興趣', [a]);
      a.select();
    }
  });
  const status = small(''),
    outcome = small('');
  const basic = bar(small('20 類 · 250 個子類'), span('grow'), outcome);
  const batch = () => {
    const confirmed = selectedTags.filter((t) => !personal(t.id) && t.phase !== 2);
    sheet('興趣配對', [
      div(
        'st-content',
        note('勾選可用於配對的興趣。不改變星友卡的展示設定。'),
        note('自訂、暫時退坑及情緒類不列入。'),
        bar(
          soft('全部使用', () => apply(true)),
          soft('全部停用', () => apply(false)),
        ),
        ...confirmed.map((t) =>
          check(titleOf(t.id), t.match, (v) => {
            t.match = v;
            update();
          }),
        ),
        primary('完成', close),
      ),
    ]);
    function apply(v) {
      for (const t of confirmed) t.match = v;
      update();
      close();
    }
  };
  const save = primary(
    '儲存興趣',
    async () => {
      if (!(await saveProfile(ctx, base, draft))) return;
      ctx.changed(false);
      ctx.railRefresh();
      ctx.replace('me');
      toast(preview ? '已儲存至本機示範' : '已同步興趣設定');
    },
    'check',
  );
  search.oninput = (e) => {
    if (e.isComposing) return;
    limit = 66;
    results();
    bringResults();
  };
  search.oncompositionend = search.oninput;
  box.append(
    card(
      bar(div('grow', el('h2', '', '已選擇'), note('點選標籤，設定喜愛程度和展示權限。')), ring),
      picked,
      status,
      bar(copy, quiet('配對設定', batch, 'sliders-horizontal')),
    ),
    div(
      'st-pinsearch',
      bar(el('label', 'search', icon('search', 18), search), soft('新增', custom, 'plus')),
      tabs,
    ),
    basic,
    list,
    works.root,
    div(
      'st-dock',
      quiet('返回', () => ctx.back()),
      save,
    ),
  );
  main.replaceChildren(ctx.heading('你的興趣'), box);
  update();
  filters();
  results();
}
export function editProfile(ctx, options, pending) {
  const { api, main, preview } = ctx;
  const base = api.profile;
  const p = pending || clone(base);
  if (pending) ctx.changed(true);
  const label = input('獨立暱稱', p.alias, 20),
    bio = area('喜歡什麼樣的故事？', 120, p.intro),
    lang = input('例如日語、粵語', p.lang, 36),
    mbti = input('選填', p.mbti, 4);
  const look = div('st-profile-look'),
    symbolsBar = div('st-avatars'),
    covers = bar();
  const namePreview = el('h2'),
    bioPreview = note('');
  function previewText() {
    namePreview.textContent = label.value.trim() || '匿名旅人';
    bioPreview.textContent = bio.value.trim() || '寫一段小小的自我介紹';
  }
  function apply(key, value) {
    p[key] = value;
    change();
    show();
  }
  const edit = (key) => customize(ctx, key, p, (value) => apply(key, value));
  const clearRoom = quiet('移除小屋封面', () => apply('cover', tint(p.cover)), 'x');
  const show = () => {
    clearRoom.hidden = !rooms.read(p.cover);
    look.replaceChildren(...profilePicture(p), namePreview, bioPreview);
    look.className = profileClass(p.cover);
    symbolsBar.replaceChildren(
      ...symbols.map((g, i) =>
        selected('頭像 ' + (i + 1), p.symbol === i, () => apply('symbol', i), icon(g, 23)),
      ),
    );
    covers.replaceChildren(
      ...coverIds.map((name, i) => {
        const b = selected(
          '主題 ' + (i + 1),
          tint(p.cover) === i,
          () => apply('cover', recolor(p.cover, i)),
          tint(p.cover) === i ? icon('check', 15) : '',
        );
        b.className = 'st-cover ' + name;
        return b;
      }),
    );
  };
  function change() {
    ctx.changed(true);
  }
  label.oninput = bio.oninput = () => {
    change();
    previewText();
  };
  previewText();
  lang.oninput = mbti.oninput = change;
  show();
  const pref = (key, values, text) =>
    field(
      text,
      drop(text, opt(values), p[key], (v) => {
        p[key] = +v;
        change();
      }),
    );
  const gate = api.home.eligible && !preview;
  main.replaceChildren(
    ctx.heading('編輯靈魂檔案'),
    div(
      'st-content',
      look,
      card(
        el('h3', '', '形象與小屋'),
        div(
          'st-studio-links',
          soft('捏製頭像', () => edit('symbol'), 'palette'),
          soft('佈置小屋', () => edit('cover'), 'sparkles'),
        ),
        clearRoom,
        small('也可以用以下圖示取代頭像'),
        symbolsBar,
        small('主題色'),
        covers,
        note('不用上傳照片。匿名配對和語音房仍使用臨時身分。'),
      ),
      card(
        field('星友暱稱', label),
        field('簽名', bio),
        field('語言', lang),
        field('MBTI（選填）', mbti),
        note('僅在你開放的星友卡展示，MBTI 不用於計算相容性。'),
      ),
      card(
        el('h3', '', '交流偏好'),
        pref('goal', goals, '交流目的'),
        pref('method', methods, '聊天方式'),
        pref('style', styles, '互動風格'),
      ),
      card(
        el('h3', '', '展示與邀請'),
        gate &&
          check('向同組的適齡成員展示星友卡', p.discoverable, (v) => {
            p.discoverable = v;
            change();
          }),
        gate &&
          check('接收星友邀請及匿名提問', p.requests, (v) => {
            p.requests = v;
            change();
          }),
        !gate && note('未完成同齡群組核驗時，檔案只對自己可見。'),
        note(
          '開放的星友卡會顯示頭像、小屋、暱稱、簽名、語言、交流偏好及你指定的標籤。關閉展示會清除雙向的關注紀錄。',
        ),
        simpleTags(p.tags.filter((t) => t.show).map((t) => t.id)),
      ),
      div(
        'st-dock',
        quiet('取消', () => ctx.back()),
        primary(
          '儲存檔案',
          async () => {
            Object.assign(p, {
              alias: label.value.trim(),
              intro: bio.value.trim(),
              lang: lang.value.trim(),
              mbti: mbti.value.toUpperCase().trim(),
            });
            if (p.discoverable && !p.alias) return toast('請為星友卡設定獨立暱稱');
            if (p.mbti && !/^[EI][NS][TF][JP]$/.test(p.mbti)) return toast('請確認 MBTI 或留空');
            if ([p.alias, p.intro, p.lang].some((text) => risky(text, true)))
              return toast('請勿留下聯絡方式或敏感資訊');
            if (await saveProfile(ctx, base, p)) {
              ctx.changed(false);
              ctx.replace('me');
              toast(preview ? '已儲存至本機示範' : '已更新靈魂檔案');
            }
          },
          'check',
        ),
      ),
    ),
  );
}
