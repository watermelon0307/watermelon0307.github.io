import { el, div, span, small, icon, button, primary, row, action, toast } from '../ui.mjs';
import { category, levels, phases, tags, titleOf, personal, presetTags } from './catalog.mjs';
import { workInfo } from './directory.mjs';
import { card, note, bar, stamp, landscape, quiet, soft, area, empty } from './ui.mjs';
import { place } from './scene.mjs';

// This index can be explored without publishing a profile. Never derive a
// public topic from a follow, a search string or someone's profile settings.
export function topics(ctx) {
  const { main, api, open } = ctx;
  const current = api.profile.tags.filter((t) => !personal(t.id));
  const others = presetTags.filter((id) => !current.some((t) => t.id === id)).slice(0, 6);
  const link = (id, prefer) => {
    const item = tags.get(id) || workInfo(id),
      world = category.get(item.group);
    return row(
      world.icon,
      titleOf(id),
      [world.title, prefer ? levels[prefer.level] : item.section, prefer && phases[prefer.phase]]
        .filter(Boolean)
        .join(' · '),
      () => open('topic', id),
    );
  };
  main.replaceChildren(
    ctx.heading(
      '興趣話題',
      action('tags', '管理我的興趣', () => open('interests')),
    ),
    div(
      'st-content',
      note('從同一個話題找星友、動態、活動與語音房。瀏覽不會改變你的展示或配對設定。'),
      current.length
        ? card(
            bar(el('h2', '', '我的話題'), span('grow'), small(current.length + ' 項')),
            ...current.map((t) => link(t.id, t)),
          )
        : empty(
            '還沒有收藏話題',
            '選擇一般興趣或圖鑑作品，自訂和情緒類只留在興趣設定。',
            primary('選擇興趣', () => open('interests')),
          ),
      others.length > 0 && ctx.section('隨意逛逛'),
      others.length > 0 &&
        div(
          'st-words',
          others.map((id) => {
            const t = tags.get(id);
            return button(
              'st-word',
              t.label,
              () => open('topic', id),
              el('b', '', t.label),
              small(t.section),
            );
          }),
        ),
      soft('瀏覽作品圖鑑', () => open('interests', { works: true }), 'notebook-pen'),
    ),
  );
}
export const topicLabel = (ctx, id, clear) =>
  bar(stamp('tags', titleOf(id)), span('grow'), quiet('清除篩選', clear, 'x'));
export function topic(ctx, id) {
  if (personal(id)) throw new Error('這項興趣只保留在個人設定。');
  const { main, open, sheet, api } = ctx;
  const t = tags.get(id) || workInfo(id),
    p = category.get(t.group);
  const options = { tag: id };
  const write = (kind = 'post') => open('compose', { ...options, planet: p.id, kind });
  const prompt = () => {
    const words = area(
      '話題草稿',
      320,
      '請以「' +
        t.label +
        '」為主題，設計三個容易回答的破冰問題。避免索取姓名、聯絡方式、精確地點等私人資料，並讓對方可以跳過。',
    );
    sheet('AI 話題助手', [
      div(
        'st-content',
        stamp('bot', '傳給 AI 的草稿'),
        words,
        note('你可以修改草稿。複製後，請自行選擇 AI 角色、貼上並送出。這裡不會傳送興趣檔案或私人對話。'),
        primary(
          '複製草稿',
          async () => {
            try {
              await navigator.clipboard.writeText(words.value);
              toast('已複製草稿');
            } catch {
              words.focus();
              words.select();
              toast('請複製選取的文字');
            }
          },
          'copy',
        ),
        soft('選擇 AI 角色', () => ctx.go('Main.dc.html'), 'bot'),
      ),
    ]);
  };
  main.replaceChildren(
    place(
      'world',
      landscape(p),
      ctx.heading('興趣話題'),
      div(
        'st-place-copy',
        div(
          'grow',
          small(p.title + ' · ' + t.section),
          el('h2', '', t.label),
          small(t.qid ? 'Wikidata · ' + t.qid : p.name),
        ),
      ),
    ),
    div(
      'st-content',
      card(
        row('orbit', p.name, p.about, () => open('world', p.id)),
        row('users', '同好星友', '同時開啟展示與配對的星友', () => open('people', options)),
        row('aperture', '同好動態', '瀏覽加入這個話題的貼文', () => open('feed', options)),
        row('bell', '活動日曆', '看看近期的主題活動', () => open('events', options)),
        row('headphones', '語音房間', '正在開放的同好語音房', () => open('rooms', options)),
      ),
      card(
        stamp('tags', '參與話題'),
        note('只有在發布或開房時確認的話題才會顯示，隨時可以移除預選。'),
        primary('撰寫話題動態', () => write(), 'pencil'),
        soft('發起話題活動', () => write('event'), 'plus'),
        row('bot', 'AI 話題助手', '編輯提供給 AI 的提問草稿', prompt),
      ),
      quiet(
        api.profile.tags.some((v) => v.id === id) ? '管理我的興趣' : '在興趣中查看',
        () => open('interests', { group: p.id, works: !!t.qid, term: t.label }),
        'tags',
      ),
    ),
  );
}
