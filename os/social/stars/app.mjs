import {
  el,
  div,
  span,
  small,
  img,
  icon,
  input,
  action,
  button,
  primary,
  row,
  toast,
  markTab,
  loadingStatus,
  enterPage,
} from '../ui.mjs';
import {
  planets,
  maxInterests,
  category,
  suggestions,
  preferred,
  titleOf,
  tagKey,
  personal,
} from './planets.mjs';
import { client } from './service.mjs';
import {
  note,
  card,
  bar,
  soft,
  quiet,
  tag,
  stamp,
  portrait,
  profilePicture,
  profileClass,
  landscape,
  worldOf,
  empty,
  segments,
  readyStyles,
  askAuth,
  audience,
  question,
} from './ui.mjs';
// Keep route modules shared across visits, never the account, page or draft.
let catalog;
async function loadTags() {
  return (catalog ??= await import('./catalog.mjs'));
}
// Start the editor and its static dependencies together on intent. Without
// these hints the deepest picker module needs four network round trips.
const loadEditor = () =>
  Promise.all([
    import('./interests.mjs'),
    import('./picker.mjs'),
    loadTags(),
    import('./work-picker.mjs'),
    import('./tag-language.mjs'),
    import('./tag-words.mjs'),
  ]);
function interestButton(ctx) {
  const btn = action('tags', '你的興趣', () => ctx.open('interests'));
  let warming = false;
  const warm = () => {
    if (warming || !ctx.valid() || navigator.connection?.saveData) return;
    warming = true;
    loadEditor().catch(() => {});
  };
  // A newly opened panel can land under a stationary cursor. Only warm
  // the editor on a real movement, keyboard focus or a press.
  if (matchMedia('(any-hover: hover)').matches)
    btn.addEventListener('pointermove', warm, { once: true, passive: true });
  btn.addEventListener('pointerdown', warm, { once: true, passive: true });
  btn.addEventListener('focus', warm, { once: true });
  return btn;
}
async function editWorld(ctx) {
  try {
    const boards = await import('./boards.mjs');
    if (ctx.valid()) boards.editWorld(ctx);
  } catch {
    if (ctx.valid()) toast('暫時無法開啟，請再試一次。');
  }
}
class PageLoadError extends Error {}
async function pageHandler(name) {
  switch (name) {
    case 'home':
      return home;
    case 'match':
      return matching;
    case 'explore':
    case 'planets':
      await loadTags();
      return (v) => explore(v, name === 'planets');
    case 'interests': {
      const [editor] = await loadEditor();
      return editor.interests;
    }
    case 'profile': {
      const [editor] = await Promise.all([import('./interests.mjs'), import('./workshop.mjs')]);
      return editor.editProfile;
    }
    case 'me': {
      const [library, boards] = await Promise.all([
        import('./library.mjs'),
        import('./boards.mjs'),
        loadTags(),
      ]);
      return (v) => me(v, library, boards);
    }
    case 'people':
    case 'inbox':
    case 'person': {
      const module = await import('./people.mjs');
      return { people: module.people, inbox: module.letters, person: module.otherCard }[name];
    }
    case 'topics':
    case 'topic':
      return (await import('./topics.mjs'))[name];
    case 'rooms':
      return (await import('./rooms.mjs')).rooms;
    case 'world':
    case 'post':
    case 'chat':
    case 'feed':
    case 'mail':
    case 'compose':
    case 'party':
    case 'events': {
      const boards = await import('./boards.mjs');
      const key = { world: 'community', post: 'postView', chat: 'conversation' }[name] || name;
      return boards[key];
    }
  }
}

const nav = [
  ['home', '首頁', 'orbit'],
  ['explore', '探索', 'compass'],
  ['compose', '發布', 'plus'],
  ['inbox', '消息', 'message-circle'],
  ['me', '我的', 'circle-user-round'],
];
// Order mirrors the two rows of hand-drawn artwork in art/moments.svg.
const feature = [
  ['voice', '宇宙通話'],
  ['planets', '興趣星球'],
  ['mail', '星之來信'],
  ['party', '遊戲派對'],
  ['match', '匿名聊天'],
  ['rooms', '語音房間'],
  ['radio', '深夜電台'],
  ['ai', 'AI 星友'],
];
const modes = [
  ['soul', '靈魂探索', 'sparkles', '按已選配對興趣、目的與聊天偏好尋找同伴。'],
  ['same', '同頻星友', 'tags', '至少有一個相同的配對標籤，才會建立連線。'],
  ['daily', '文字漫遊', 'message-circle', '只用文字聊聊生活。隨時都可以離開。'],
  ['voice', '宇宙通話', 'headphones', '匹配願意通話的人。雙方都同意接聽後，才會要求麥克風權限。'],
  ['music', '音樂配對', 'music-2', '交流音樂品味與最近的單曲循環。'],
  ['gaming', '遊戲搭子', 'gamepad-2', '找人討論遊戲與組隊偏好，不會公開遊戲帳號。'],
  ['study', '學習搭子', 'notebook-pen', '找人一起讀書、準備考試或練習語言。'],
  ['today', '今日話題', 'moon', question()],
  ['language', '語言交換', 'earth', '練習日常會話或一起記住新單字。'],
  ['anime', '動漫同好', 'aperture', '聊最近追的作品，分享不爆雷的觀後感。'],
  ['art', '共同創作', 'palette', '從靈感交換開始，分享創作方法。'],
];
function features(ctx) {
  const list = el(
    'nav',
    'st-shortcuts st-moments',
    feature.map(([id, name], index) => {
      return button(
        'st-launch',
        name,
        () => (id === 'voice' ? ctx.start('voice') : ctx.open(id)),
        moment(index),
        name,
      );
    }),
  );
  list.setAttribute('aria-label', '社交入口');
  return list;
}
function worlds(ctx, items, compact = false) {
  return div(
    'st-worlds' + (compact ? ' wide' : ''),
    items.map((p) => {
      const joined = ctx.api.joined.includes(p.id);
      const b = button(
        'st-world',
        p.name,
        () => ctx.open('world', p.id),
        landscape(p),
        div('grow', el('b', '', p.name), small(p.about)),
        joined && span('st-joined', icon('check', 14), '已加入'),
      );
      b.style.setProperty('--hue', p.hue);
      return b;
    }),
  );
}
const introductions = [
  ['soul', '從興趣和聊天習慣出發', 1],
  ['same', '找到喜歡相同事物的人', 4],
  ['daily', '不開麥，隨意聊聊', 2],
  ['voice', '雙方同意後開始通話', 0],
];
function moment(index) {
  const art = span('st-moment');
  art.style.backgroundPosition = ((index % 4) * 100) / 3 + '% ' + (index < 4 ? '0' : '100') + '%';
  art.setAttribute('aria-hidden', 'true');
  return art;
}
function matching(ctx) {
  const { api, sheet, preview } = ctx;
  const banner = preview
    ? '登入後可與雙向好友聊文字。'
    : api.home.scope === 'friends'
      ? '目前只和互相允許的雙向好友聊文字。'
      : api.home.eligible
        ? '只會配對願意交流的適齡星友。'
        : '此帳號暫時無法交流。';
  const explain = () =>
    sheet('如何配對', [
      div(
        'st-content',
        note('先確認年齡權限、封鎖名單與雙方意願。年齡尚未確認或使用保護模式時，只開放雙向好友的文字交流。'),
        ...[
          ['共同興趣類別', 35],
          ['細分作品與偏好', 20],
          ['喜愛程度', 15],
          ['交流目的', 15],
          ['聊天方式', 10],
          ['互動風格', 5],
        ].map(([label, n]) => bar(span('grow', label), el('b', '', n + '%'))),
        note('權重只用於候選排序，不表示真實相容度。MBTI、情緒標籤與私人聊天不會用來計分。'),
        primary('管理配對興趣', () => ctx.open('interests')),
      ),
    ]);
  ctx.main.replaceChildren(
    ctx.heading('匿名配對', action('info', '如何配對', explain)),
    div(
      'st-content',
      div(
        'st-match-summary',
        bar(
          stamp('lock-keyhole', '端對端加密'),
          span('grow'),
          quiet('配對設定', () => ctx.open('interests'), 'sliders-horizontal'),
        ),
        note(banner + '請勿透露真名、學校或聯絡方式。'),
      ),
      div(
        'st-intros',
        introductions.map(([id, desc, index]) => {
          const name = modes.find((m) => m[0] === id)[1];
          const voiceOff = id === 'voice' && (!api.home.voice || ctx.L.protectedMode());
          return button(
            'st-intro',
            name,
            () => ctx.start(id),
            moment(index),
            el('b', '', name),
            small(voiceOff ? '需年齡確認和語音權限' : desc),
            icon('chevron-right', 16),
          );
        }),
      ),
      ctx.section('從話題開始'),
      div(
        'st-box st-modes',
        ...modes.slice(4).map(([id, name, glyph, summary]) => row(glyph, name, summary, () => ctx.start(id))),
      ),
      card(
        row('star', '星之來信', '接住一顆流星', () => ctx.open('mail')),
        row('users-round', '多人盲盒', '加入已同意隨機分組的主題房間', () => ctx.open('rooms', 'blind')),
        row('earth', '虛擬世界相遇', '加入星球場景或前往新霓市', () => ctx.open('city')),
        row('bot', 'AI 星友', '進入已標示 AI 的角色社群', () => ctx.open('ai')),
      ),
    ),
  );
}
function day(ctx) {
  return div(
    'st-today',
    bar(
      stamp('moon', '今日話題'),
      span('grow'),
      small(new Date().toLocaleDateString('zh-TW', { month: 'long', day: 'numeric' })),
    ),
    el('h2', '', question()),
    bar(
      soft(
        '寫一封信',
        () => ctx.open('compose', { kind: 'letter', subject: '每日主題信', text: question() }),
        'star',
      ),
      quiet('找人聊聊', () => ctx.start('today'), 'message-circle'),
    ),
  );
}
function home(ctx) {
  const { main, api } = ctx;
  const picks = suggestions(api.profile).slice(0, 4);
  const hero = div(
    'st-hero',
    div(
      'st-callout',
      el('p', '', '在無數個靈魂之中，', el('br', ''), '遇見有趣的人。'),
      button('st-cta', '靈魂探索', () => ctx.start('soul'), icon('sparkles', 18), '靈魂探索'),
    ),
  );
  main.replaceChildren(
    ctx.heading(
      'ANGEL.NET',
      interestButton(ctx),
      action('bell', '星友消息', () => ctx.open('inbox', 'notice')),
    ),
    div(
      'st-content st-home',
      hero,
      features(ctx),
      ctx.section(
        preferred(api.profile).length && !ctx.preview ? '為你挑選的星球' : '探索熱門星球',
        button('quiet', '全部', () => ctx.open('planets'), '全部', icon('chevron-right', 15)),
      ),
      worlds(ctx, ctx.preview ? ['music', 'daily', 'gaming', 'calm'].map((id) => category.get(id)) : picks),
      div(
        'st-narrow',
        day(ctx),
        card(
          row('tags', '你的興趣', '已選擇 ' + api.profile.tags.length + '/' + maxInterests, () =>
            ctx.open('interests'),
          ),
          row('users', '同好推薦', '從共同興趣開始', () => ctx.open('people')),
          row('aperture', '動態廣場', '看看星友在分享什麼', () => ctx.open('feed')),
        ),
      ),
      ctx.preview
        ? div(
            'st-welcome',
            div('grow', el('b', '', '本機示範'), small('登入即可同步興趣，和好友交流。')),
            primary('登入餘溫', ctx.login),
          )
        : null,
    ),
  );
}
const doors = [
  ['orbit', '興趣星球', 'planets'],
  ['headphones', '語音房', 'rooms'],
  ['star', '星之來信', 'mail'],
  ['gamepad-2', '遊戲派對', 'party'],
];
const themed = [
  ['動漫與漫畫', 'acg/動漫', 'art'],
  ['遊戲世界', 'gaming/遊戲', 'gaming'],
  ['音樂與聲音', 'music/音樂', 'daily'],
  ['美食與日常', 'food/甜點', 'food'],
];
const previousNames = { music: '耳機裡的世界', acg: '放映社的窗邊' };
function explore(ctx, all = false) {
  const { searchTags, displayTag } = catalog;
  const { api, main, open, section } = ctx;
  const field = input('搜尋星球、類別或興趣', '', 50, 'search');
  field.enterKeyHint = 'search';
  field.autocomplete = 'off';
  const list = div('st-content');
  const links = (items) =>
    div(
      'st-finder',
      items.map(([glyph, name, route]) =>
        button('st-launch', name, () => open(route), span('tile', icon(glyph, 22)), name),
      ),
    );
  const to = (name, route) => button('quiet', name, () => open(route), name, icon('chevron-right', 14));
  const browse = div(
    'st-content st-browse',
    !all &&
      div(
        'st-content st-frequent',
        button(
          'st-tune',
          '尋找同頻',
          () => open('match'),
          moment(4),
          div('grow', el('b', '', '尋找同頻'), small('探索共同興趣與話題')),
          icon('chevron-right', 18),
        ),
        links(doors),
        section('熱門星球', to('全部', 'planets')),
        worlds(
          ctx,
          ['acg', 'music'].map((id) => category.get(id)),
        ),
        section('興趣分類', to('興趣話題', 'topics')),
        div(
          'st-themes',
          themed.map(([name, id, art]) =>
            button(
              'st-theme',
              name,
              () => open('topic', id),
              landscape(category.get(art)),
              span('', name, icon('chevron-right', 15)),
            ),
          ),
        ),
      ),
    api.joined.length > 0 &&
      div(
        'st-content',
        section('已加入', null, api.joined.length),
        worlds(
          ctx,
          api.joined.map((id) => worldOf(ctx, id)),
        ),
      ),
    !all &&
      card(
        row('aperture', '動態廣場', '看星友分享的日常', () => open('feed')),
        row('users-round', '尋找星友', '依共同興趣探索星友卡', () => open('people')),
        row('earth', '虛擬城市', '探訪新霓市與主題場景', () => open('city')),
        row('plus', '申請創建', '建立一顆新的興趣星球', () => editWorld(ctx)),
      ),
  );
  const worldsList = [...api.home.clubs.filter((c) => c.approved).map((c) => worldOf(ctx, c.id)), ...planets];
  const index = worldsList.map((p) => ({
    p,
    names: [p.name, p.title, p.about, previousNames[p.id] || ''].map(tagKey).join('\0'),
  }));
  const draw = () => {
    const raw = field.value.trim(),
      term = tagKey(raw);
    browse.hidden = !!term || !browse.childElementCount;
    list.hidden = !term && !all;
    if (list.hidden) return;
    const related = term ? searchTags(raw) : [];
    const groups = new Set(related.map((t) => t.group));
    const matches = index
      .filter(({ p, names }) => !term || names.includes(term) || groups.has(p.parent || p.id))
      .map((t) => t.p);
    const topics = related.filter((t) => !personal(t.id)).slice(0, 8);
    list.replaceChildren(
      ...(topics.length
        ? [
            section('相關話題'),
            div(
              'st-chips st-clickable',
              topics.map((t) =>
                button('st-tag', displayTag(t.id), () => open('topic', t.id), '#' + displayTag(t.id)),
              ),
            ),
          ]
        : []),
      bar(
        el('h2', '', term ? '搜尋結果' : '全部星球'),
        tag(matches.length + ' 個'),
        span('grow'),
        quiet('申請創建', () => editWorld(ctx), 'plus'),
      ),
      matches.length
        ? worlds(ctx, matches, true)
        : empty(
            '沒有符合的星球',
            '換個關鍵字，或試試自訂興趣。',
            soft('建立專屬標籤', () => open('interests', { create: true, term: raw })),
          ),
    );
  };
  field.oninput = (e) => {
    if (!e.isComposing) draw();
  };
  field.oncompositionend = draw;
  draw();
  main.replaceChildren(
    ctx.heading(
      all ? '興趣星球' : '探索',
      action('tags', '你的興趣', () => open('interests')),
    ),
    div('st-content', el('label', 'search', icon('search', 18), field), browse, list),
  );
}
function myLabels(ctx, limit = 6, rail = false) {
  const { tags } = ctx.api.profile;
  let all = false;
  const chips = div('st-chips st-clickable');
  const paint = () => {
    chips.replaceChildren(
      ...tags.slice(0, all ? tags.length : limit).map((t) => {
        const value = catalog?.displayTag(t.id) ?? titleOf(t.id);
        return button(
          'st-tag',
          (rail ? '管理興趣 ' : '調整興趣 ') + value,
          () => ctx.open('interests', { edit: t.id }),
          '#' + value,
        );
      }),
    );
    if (tags.length > limit && !rail) {
      const more = button(
        'st-tag st-plus-tags',
        all ? '收合我的興趣' : '所有興趣',
        () => {
          all = !all;
          paint();
        },
        all ? '收合' : '+' + (tags.length - limit),
      );
      more.setAttribute('aria-expanded', String(all));
      chips.append(more);
    }
    if (!rail && !tags.length) chips.append(soft('新增興趣', () => ctx.open('interests'), 'plus'));
  };
  paint();
  if (rail && !catalog && tags.length) {
    loadTags()
      .then(() => {
        if (ctx.valid() && chips.isConnected) paint();
      })
      .catch(() => {});
  }
  return chips;
}
function me(ctx, { keepsakes, clearKeepsakes }, { board }) {
  const { api, main, preview, go, select, open } = ctx;
  const p = api.profile;
  const mine = keepsakes(ctx);
  ctx.lifecycle(mine);
  const stats = div('st-statistics');
  const paintStats = () => {
    const counts = api.home.counts || {};
    stats.replaceChildren(
      ...[
        ['好友', ctx.people().length, () => select('好友')],
        ['關注', counts.following, () => open('people', 'following')],
        ['粉絲', counts.followers, () => open('people', 'followers')],
        ['動態', counts.posts, () => open('feed', 'mine')],
      ].map(([label, count, go]) => button('st-stat', label, go, el('b', '', count ?? '—'), small(label))),
    );
  };
  paintStats();
  const section = div('st-content st-personal-stream');
  const change = (view) => {
    mine.clearPhotos();
    const host = div('st-content');
    section.replaceChildren(host);
    if (view === 'photos') mine.album(host);
    else {
      const stream = board({ ...ctx, valid: () => ctx.valid() && host.isConnected }, { filter: view, host });
      void stream.refresh();
      if (view === 'questions')
        section.prepend(
          row(
            'message-circle',
            '匿名提問箱',
            p.requests ? '收到的新提問會出現在這裡' : '尚未開放提問，前往名片設定',
            () => open('profile'),
          ),
        );
    }
  };
  const tabs = segments(
    [
      ['mine', '動態', '主頁動態'],
      ['photos', '相冊'],
      ['saved', '收藏'],
      ['questions', '留言'],
    ],
    'mine',
    change,
  );
  const edit = button('soft', '編輯靈魂檔案', () => open('profile'), icon('pencil', 16), '編輯主頁');
  const lock = p.discoverable ? '對' + audience(ctx) + '可見' : '僅自己可見';
  const id = preview ? 'hoshino' : ctx.me()?.id;
  const tagsHead = button(
    'st-tags-head',
    '你的興趣',
    () => open('interests'),
    icon('tags', 18),
    el('b', 'grow', '興趣標籤'),
    span('st-count', el('b', '', p.tags.length), ' / ' + maxInterests),
    icon('chevron-right', 16),
  );
  main.replaceChildren(
    ctx.heading('我的', action('settings', '設定與隱私', ctx.settings)),
    div(
      'st-content st-my-page',
      div(
        profileClass(p.cover) + ' st-own-look',
        profilePicture(p),
        div(
          'st-own-info',
          div('grow', el('h2', '', p.alias || '匿名旅人'), id && small('餘溫 ID · ' + id)),
          edit,
        ),
        div(
          'st-own-intro',
          p.intro ? note(p.intro) : quiet('寫下個人簽名', () => open('profile'), 'pencil'),
          button('st-visibility', '星友卡' + lock, () => open('safety'), icon('shield-check', 14), lock),
        ),
        stats,
      ),
      div('st-box st-my-labels', tagsHead, myLabels(ctx)),
      mine.desk,
      tabs,
      section,
      card(
        row('aperture', '興趣話題', '根據標籤查看星友、動態、活動與語音房', () => ctx.open('topics')),
        row('notebook-pen', '作品圖鑑', '搜尋作品、音樂人和風格', () =>
          ctx.open('interests', { works: true }),
        ),
        row('users', '關注與粉絲', '追蹤你想再見到的星友', () => ctx.open('people', 'following')),
        row(
          'orbit',
          '我的星球',
          api.joined.length +
            ' 個 · ' +
            api.home.clubs.filter((c) => c.mine && !c.approved).length +
            ' 件申請中',
          () => ctx.open('planets'),
        ),
        ...api.home.clubs
          .filter((c) => c.mine && !c.approved)
          .map((c) =>
            row('moon', c.name, '申請審核中，點選可撤回', () =>
              ctx.ask('撤回創建申請', '確定撤回「' + c.name + '」？', '撤回申請', async () => {
                await api.stars('cancel', { p_planet: c.id });
                ctx.refreshPage();
              }),
            ),
          ),
        row('star', '收藏圖鑑', '收藏的星之來信和動態', () => ctx.open('feed', 'saved')),
        row('pencil', '我的發佈', '管理星球內容', () => ctx.open('feed', 'mine')),
        row('shield-check', '安全與隱私', '保護模式、交流權限與檢舉', () => ctx.open('safety')),
      ),
      card(
        row('circle-user-round', '虛擬形象工坊', '餘溫 Avatar', () => go('Avatar.html')),
        row('palette', '角色工坊', '創作角色與世界觀', () => go('../oc-studio/')),
        row('earth', '個人小屋與城市', '前往餘溫虛擬生活', () => ctx.open('city')),
        row('bot', 'AI 角色社群', 'ANGEL.NET 角色動態與社團', () => go('Angel.html')),
        row('users', '餘溫好友中心', '分組、備註、特別關注與共享空間', () => select('好友')),
      ),
      preview &&
        card(
          primary('登入餘溫', ctx.login),
          quiet('重設本機星球示範', () =>
            ctx.ask(
              '重設本機示範',
              '僅清除此裝置的星球示範資料，這個動作無法復原。',
              '清除示範',
              async () => {
                await clearKeepsakes(ctx);
                if (!ctx.valid()) return;
                api.clear();
                ctx.refreshPage();
              },
            ),
          ),
        ),
    ),
  );
  change('mine');
}
function side(ctx) {
  const { api, rail } = ctx;
  if (!ctx.wide.matches) return rail.replaceChildren();
  const p = api.profile;
  rail.replaceChildren(
    div(
      'st-content',
      card(
        bar(
          portrait(p.symbol, p.cover),
          div(
            'grow',
            el('h3', '', p.alias || '匿名旅人'),
            small(ctx.preview ? '本機示範' : p.discoverable ? '星友卡可見' : '僅自己可見'),
          ),
          action('pencil', '編輯檔案', () => ctx.open('profile')),
        ),
        myLabels(ctx, 5, true),
        soft('你的興趣 · ' + p.tags.length + '/' + maxInterests, () => ctx.open('interests'), 'tags'),
      ),
      day(ctx),
      card(
        row('users', '同好推薦', '從共同興趣開始', () => ctx.open('people')),
        row('shield-check', '安全與隱私', '管理展示與交流權限', () => ctx.open('safety')),
      ),
    ),
  );
}

function destinations(ctx, id) {
  const { main, go, api } = ctx;
  const radio = id === 'radio';
  const ai = id === 'ai';
  if (id === 'safety') {
    main.replaceChildren(
      ctx.heading('安全與隱私'),
      div(
        'st-content',
        card(
          stamp(
            'shield-check',
            ctx.preview ? '本機示範' : api.home.eligible ? '交流範圍 · ' + audience(ctx) : '交流暫停',
          ),
          note(
            ctx.preview
              ? '示範內容只存在這台裝置上。登入後預設只和互相允許的雙向好友文字交流。'
              : api.home.scope === 'age'
                ? '匿名配對僅限適齡且願意交流的星友。即使已經配對，也要雙方同意才能交換名片。'
                : '年齡未確認或使用保護模式時，只開放雙向好友的文字交流。兩人都要允許訊息與邀請。',
          ),
          note(
            api.home.voice && !ctx.L.protectedMode()
              ? '語音權限已開啟。通話前仍需雙方同意。'
              : '語音未開啟。請勿在聊天中提供證件、真名或地址。',
          ),
          primary(ctx.preview ? '登入餘溫' : '查看交流權限', ctx.preview ? ctx.login : () => ctx.talk()),
        ),
        card(
          el('h2', '', '誰看得到內容？'),
          note(
            '星球貼文、公開留言、聊天室、星之來信與提問內容由平台保存，可供審核。未經同意，AI 不讀取你的私聊。',
          ),
          note(
            '只有標示端對端加密的會話提供私密傳輸。匿名仍保留處理檢舉所需的帳號對應，對方也可能自行截圖或錄音。',
          ),
          note(
            '請使用貼文或對話內的「檢舉」處理騷擾、詐騙或索取個資，檢舉會一併封鎖。為避免暴露主帳號，匿名封鎖不列入具名名單。',
          ),
          row('tags', '興趣與展示設定', '隨時調整每一項', () => ctx.open('interests')),
          row('sliders-horizontal', '管理星友卡', '顯示與交流邀請', () => ctx.open('profile')),
          row('flag', '支援與申訴', '在餘溫設定回報問題，請勿附上敏感個資。', () => go('Settings.dc.html')),
        ),
      ),
    );
    return;
  }
  const scenes = [
    ['霓虹咖啡廳', 'food'],
    ['星空觀景台', 'study'],
    ['遊戲娛樂中心', 'gaming'],
    ['公共圖書館', 'books'],
    ['虛擬演唱會', 'music'],
    ['櫻花公園', 'nature'],
  ];
  const actions = ai
    ? [
        ['bot', 'AI 角色社群', '角色動態、作品與社團', 'Angel.html'],
        ['message-circle', '與 AI 角色聊天', '自行選擇要交談的角色', 'Main.dc.html'],
        ['gamepad-2', 'AI 小遊戲工坊', '用文字描述遊戲', 'GameCreator.html'],
        ['radio', 'AI 舞台', '角色表演', 'Stage.html'],
      ]
    : radio
      ? [
          ['radio', 'ANGEL FM', '群組電台與節目', 'Air.html'],
          ['bot', 'AI 角色直播', '角色社群與電台', 'Angel.html'],
        ]
      : [
          ['earth', '進入新霓市', '在餘溫探索虛擬生活', 'NeonEntry.html'],
          ['circle-user-round', '虛擬形象工坊', '編輯我的形象', 'Avatar.html'],
          ['gamepad-2', 'WARMTH TABLE', '好友桌遊', 'Table.html'],
        ];
  main.replaceChildren(
    ctx.heading(ai ? 'AI 星友' : radio ? '深夜電台' : '虛擬城市'),
    div(
      'st-content',
      card(
        stamp(
          ai ? 'bot' : radio ? 'radio' : 'earth',
          ai ? '以下是 AI 角色功能' : radio ? '選擇想聽的節目' : '餘溫虛擬世界',
        ),
        note(
          ai
            ? '你選擇的角色是 AI。前往其他應用時，不會帶入你的私人對話或代發訊息。'
            : radio
              ? '錄音與公開播放請取得參與者及音源授權。'
              : '城市內的角色與星球裡的真人分開顯示，不會自動分享位置或身分。',
        ),
        ...actions.map(([g, name, about, path]) => row(g, name, about, () => go(path))),
      ),
      radio &&
        card(
          row('audio-lines', '真人語音房間', '確認年齡與通話權限後即可收聽', () =>
            ctx.open('rooms', 'radio'),
          ),
          row('pencil', '分享深夜故事', '發佈可閱讀的電台故事', () =>
            ctx.open('compose', { kind: 'radio', planet: 'music' }),
          ),
          row('moon', '電台留言牆', '收看大家分享的故事', () => ctx.open('feed', 'radio')),
        ),
      !radio &&
        !ai &&
        card(
          el('h2', '', '星球主題場景'),
          note('從主題進入對應的星球交流區。'),
          ...scenes.map(([label, id]) =>
            row(category.get(id).icon, label, category.get(id).name, () => ctx.open('world', id)),
          ),
        ),
    ),
  );
}
export function mount(host) {
  const api = client(host);
  const homeBack = host.chatEntry
    ? host.W.nestParent === 'Angel'
      ? '返回角色動態'
      : '返回聊天'
    : '返回好友';
  const { main, workspace, sidebar, valid, preview, L, sheet, close, dialog } = host;
  const stack = [];
  let version = 0,
    dirty = false,
    disposePage,
    pausePage,
    resumePage,
    ready = false,
    active,
    paused = false;
  // Never cache the invitation list in browser storage. A generic private
  // pulse only schedules a refresh. Visible state always comes from the RPC.
  let pendingInvites = 0,
    inviteTimer,
    lastCheck = -Infinity,
    noticeVersion = 0,
    refreshInbox,
    refreshConversations;
  const badge = () => {
    const count = host.unread() + pendingInvites;
    return count > 0 ? span('badge', count >= 99 ? '99+' : count) : null;
  };
  function noticeCount(list) {
    const count = list.filter((m) => (m.incoming && !m.accepted) || (m.accepted && m.waiting)).length;
    if (count === pendingInvites) return;
    pendingInvites = count;
    paintNav();
  }
  const available = () =>
    ready && valid() && !preview && api.home.eligible && !paused && !document.hidden && !L.hidden();
  const checkInvites = (signal = true) => {
    if (!available() || inviteTimer != null) return;
    const elapsed = performance.now() - lastCheck;
    if (!signal && (refreshInbox || elapsed < 20000)) return;
    inviteTimer = setTimeout(
      async () => {
        inviteTimer = null;
        if (!available()) return;
        lastCheck = performance.now();
        if (refreshInbox) {
          void refreshInbox();
          return;
        }
        const current = ++noticeVersion;
        try {
          const list = await api.planet('meetings');
          if (current === noticeVersion && available() && !refreshInbox) noticeCount(list);
        } catch {
          if (current === noticeVersion && available() && !refreshInbox) noticeCount([]);
        }
      },
      Math.max(0, 1800 - elapsed),
    );
  };
  const activeTab = () =>
    nav.some((item) => item[0] === active?.name)
      ? active.name
      : ['profile', 'interests', 'safety'].includes(active?.name)
        ? 'me'
        : ['meetings', 'mail'].includes(active?.name)
          ? 'inbox'
          : 'explore';
  function paintNav() {
    if (!ready || !valid()) return;
    const list = el(
      'nav',
      'wk-cap-soft',
      nav.map(([key, label, glyph]) => {
        const b = button(
          'navitem' + (key === 'compose' ? ' st-plus' : ''),
          label,
          () => open(key),
          span('symbol', icon(glyph, 23)),
          span('', label),
          key === 'inbox' && badge(),
        );
        if (activeTab() === key) b.setAttribute('aria-current', 'page');
        return b;
      }),
    );
    list.dataset.wkCapsule = 'social-stars';
    list.setAttribute('aria-label', '星球導覽');
    sidebar.replaceChildren(
      button(
        'brand',
        'ANGEL.NET',
        () => open('home'),
        img('../icons/icon-96.png'),
        span('', '餘溫', small('ANGEL.NET')),
      ),
      list,
      div(
        'extra',
        small('餘溫應用'),
        [
          ['users', '好友中心', () => confirm(() => host.select('好友'))],
          ['aperture', '動態廣場', () => open('feed')],
          ['bot', 'AI 角色社群', () => confirm(() => host.go('Angel.html'))],
          ['earth', '新霓市', () => open('city')],
        ].map(([glyph, label, fn]) => button('navitem', label, fn, icon(glyph, 21), label)),
      ),
      div(
        'foot',
        button('navitem', '配對設定', () => open('interests'), icon('sliders-horizontal', 20), '配對設定'),
        button(
          'user',
          '我的靈魂檔案',
          () => open('me'),
          portrait(api.profile.symbol, api.profile.cover),
          span('copy', el('b', '', api.profile.alias || '匿名旅人'), small(preview ? '本機示範' : '星友卡')),
          icon('chevron-right', 16),
        ),
      ),
    );
    markTab(list);
  }
  const ctx = {
    ...host,
    api,
    open,
    back,
    confirmLeave: confirm,
    inboxListener: (fn) => {
      ++noticeVersion;
      refreshInbox = fn;
    },
    noticeCount,
    onConversations: (fn) => {
      refreshConversations = fn;
    },
    replace: (name, data) => open(name, data, 'replace'),
    refreshPage: () => open(active.name, active.data, 'replace'),
    // A version-conflict review is a one-time draft. Never store it in the
    // navigation stack or resurrect it when another account opens this view.
    reopenDraft: (pending) => {
      dirty = false;
      return open(active.name, active.data, 'replace', 0, pending);
    },
    changed: (v) => {
      dirty = v;
    },
    wide: matchMedia('(min-width: 911px)'),
    railRefresh: () => side(ctx),
    heading: (title, ...actions) =>
      el(
        'header',
        'st-header',
        action('chevron-left', active.name === 'home' ? homeBack : '返回上一頁', back),
        el('h1', '', title, active.name === 'home' && icon('sparkles', 15)),
        span('grow'),
        preview && button('mode', '本機示範', host.login, span('', span('mode-full', '本機'), '示範')),
        ...actions,
      ),
    start: (id, data = {}) => {
      const [, name, glyph, summary] = modes.find((m) => m[0] === id) || [];
      if (['soul', 'same'].includes(id) && !preferred(api.profile).length)
        return sheet(name, [
          note('還沒有用於配對的興趣。請選擇標籤，按「配對設定」勾選，再儲存。'),
          primary('選擇興趣', () => open('interests'), 'tags'),
        ]);
      if (!askAuth(ctx, name || data.title || '匿名交流')) return;
      host.talk({
        topic: id,
        title: name,
        glyph,
        note: summary,
        ...(id === 'today' ? { prompt: question() } : {}),
        ...data,
      });
    },
  };
  function clear() {
    ++version;
    dirty = false;
    disposePage?.();
    refreshConversations = null;
    disposePage = null;
    pausePage = null;
    resumePage = null;
  }
  function confirm(fn) {
    const label = active?.name === 'interests' && catalog ? catalog.tr : (s) => s;
    if (dirty)
      return host.ask(
        label('捨棄未儲存的變更？'),
        label('離開後無法還原這次編輯。'),
        label('捨棄變更'),
        () => {
          dirty = false;
          close();
          fn();
        },
      );
    return fn();
  }
  function back() {
    if (!valid()) return false;
    confirm(() => {
      if (stack.length) {
        const last = stack.pop();
        open(last.name, last.data, 'back', last.scroll);
      } else if (active?.name !== 'home') open('home', null, 'replace');
      else if (host.chatEntry) host.W.back();
      else host.select('好友');
    });
    return true;
  }
  function open(name = 'home', data, method = 'push', scroll = 0, pending) {
    if (!valid() || !ready) return;
    return confirm(() => {
      if (!valid()) return;
      if (active && method === 'push' && !(active.name === name && active.data === data)) {
        if (nav.some((v) => v[0] === name) && !data) stack.length = 0;
        else stack.push({ ...active, scroll: workspace.scrollTop });
        if (stack.length > 16) stack.shift();
      }
      const previous = nav.findIndex((item) => item[0] === active?.name);
      const next = nav.findIndex((item) => item[0] === name);
      const direction =
        !active || method === 'replace'
          ? 0
          : method === 'back'
            ? -1
            : previous >= 0 && next >= 0
              ? Math.sign(next - previous)
              : 1;
      close();
      clear();
      active = { name, data };
      main.dataset.starView = name;
      const v = version;
      const live = () => valid() && v === version;
      const view = {
        ...ctx,
        valid: live,
        lifecycle: ({ dispose, pause, resume }) => {
          if (live()) {
            disposePage = dispose;
            pausePage = pause;
            resumePage = resume;
          } else dispose?.();
        },
        get paused() {
          return paused || document.hidden || L.hidden();
        },
        sheet: (...args) => {
          if (live()) sheet(...args);
        },
        onCurrent:
          (fn) =>
          (...args) => {
            if (live()) return fn(...args);
          },
      };
      paintNav();
      side(view);
      main.replaceChildren(loadingStatus());
      workspace.scrollTop = 0;
      return Promise.resolve()
        .then(async () => {
          if (!live()) return;
          const refreshProfile = name === 'me' && (preview || method !== 'replace');
          const route = pageHandler(name).catch(() => {
            throw new PageLoadError();
          });
          const [handler] = await Promise.all([route, refreshProfile && api.stars()]);
          if (!live()) return;
          if (refreshProfile) side(view);
          const action = handler ? handler(view, data, pending) : destinations(view, name);
          if (live()) enterPage(main, direction);
          return action;
        })
        .then(() => {
          if (live() && scroll) workspace.scrollTop = scroll;
        })
        .catch((error) => {
          if (!live()) return;
          // Reuse the existing document if the browser allows a network
          // retry. A cached module error needs a fresh document on WebKit.
          const unavailable = error instanceof PageLoadError;
          const retry = async () => {
            try {
              await pageHandler(name);
            } catch {
              if (live()) host.reloadStars(name);
              return;
            }
            if (live()) ctx.refreshPage();
          };
          main.replaceChildren(
            ctx.heading('ANGEL.NET'),
            empty(
              '暫時無法開啟',
              unavailable ? '頁面未能載入，請確認網路後重試。' : error.message || '請確認網路。',
              soft('重試', unavailable ? retry : ctx.refreshPage),
            ),
          );
        });
    });
  }
  const visibility = () => {
    if (document.hidden) {
      paused = true;
      pausePage?.();
    } else {
      paused = false;
      resumePage?.();
      if (!refreshInbox) checkInvites();
    }
  };
  const pause = () => {
    paused = true;
    pausePage?.();
  };
  const resume = () => {
    if (!paused) return;
    paused = false;
    resumePage?.();
    if (!refreshInbox) checkInvites();
  };
  const resizeRail = () => {
    if (valid() && ready) side(ctx);
  };
  ctx.wide.addEventListener('change', resizeRail);
  document.addEventListener('visibilitychange', visibility);
  document.addEventListener('wos:hidden', pause);
  document.addEventListener('wos:covered', pause);
  window.addEventListener('pagehide', pause);
  return {
    open,
    back,
    pause,
    resume,
    canRefresh: () =>
      Boolean(
        ready &&
        !paused &&
        !dirty &&
        [
          'home',
          'me',
          'explore',
          'planets',
          'inbox',
          'feed',
          'people',
          'world',
          'mail',
          'events',
          'party',
          'topics',
        ].includes(active?.name) &&
        !main.querySelector('.st-stage'),
      ),
    async refresh() {
      const v = version;
      await api.stars();
      if (valid() && v === version && !dirty && !dialog.open) return ctx.refreshPage();
    },
    badges: paintNav,
    conversations: () => refreshConversations?.(),
    checkInvites,
    async init(page) {
      await Promise.all([readyStyles(), api.stars()]);
      if (!valid()) return;
      ready = true;
      await open(page);
      checkInvites(false);
    },
    dispose() {
      clear();
      ready = false;
      delete main.dataset.starView;
      ++noticeVersion;
      clearTimeout(inviteTimer);
      stack.length = 0;
      ctx.wide.removeEventListener('change', resizeRail);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('wos:hidden', pause);
      document.removeEventListener('wos:covered', pause);
      window.removeEventListener('pagehide', pause);
    },
  };
}
