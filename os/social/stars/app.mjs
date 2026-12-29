import { el, div, span, small, img, icon, input, action, button, primary, row, toast } from '../ui.mjs';
import { planets, category, suggestions, preferred, goals, methods, styles, coverIds } from './catalog.mjs';
import { client } from './service.mjs';
import {
  note,
  card,
  title,
  field,
  bar,
  grid,
  soft,
  quiet,
  tag,
  stamp,
  portrait,
  orb,
  worldOf,
  empty,
  simpleTags,
  readyStyles,
  askAuth,
  secured,
  question,
} from './ui.mjs';
import { interests, editProfile } from './interests.mjs';
import {
  community,
  compose,
  feed,
  mail,
  party,
  editWorld,
  postView,
  conversation,
  events,
} from './boards.mjs';
import { people, letters, otherCard, profileActions } from './people.mjs';
import { rooms } from './rooms.mjs';
import { topics, topic } from './topics.mjs';

const nav = [
  ['home', '首頁', 'orbit'],
  ['explore', '探索', 'compass'],
  ['compose', '發布', 'plus'],
  ['inbox', '消息', 'message-circle'],
  ['me', '我的', 'circle-user-round'],
];
const feature = [
  ['voice', '宇宙通話', 'headphones', 216],
  ['planets', '興趣星球', 'orbit', 271],
  ['mail', '星之來信', 'star', 33],
  ['party', '遊戲派對', 'gamepad-2', 341],
  ['match', '匿名聊天', 'ghost', 187],
  ['rooms', '語音房間', 'audio-lines', 223],
  ['radio', '深夜電台', 'radio', 267],
  ['ai', 'AI 星友', 'bot', 155],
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
  const launch = (id) => (id === 'voice' ? ctx.start('voice') : ctx.open(id));
  return div(
    'st-shortcuts',
    feature.map(([id, name, glyph, hue]) => {
      const b = button(
        'st-launch',
        name,
        () => launch(id),
        span('st-squircle', icon(glyph, 24)),
        span('', name),
      );
      b.style.setProperty('--hue', hue);
      return b;
    }),
  );
}
function worlds(ctx, items, compact = false) {
  return div(
    'st-worlds' + (compact ? ' wide' : ''),
    items.map((p) => {
      const b = button(
        'st-world',
        p.name,
        () => ctx.open('world', p.id),
        orb(p),
        div('grow', el('b', '', p.name), small(p.about)),
        ctx.api.joined.includes(p.id) ? icon('check', 16) : icon('chevron-right', 16),
      );
      b.style.setProperty('--hue', p.hue);
      return b;
    }),
  );
}
const privacy = '聯機時不展示主帳號。仍請避免透露真名、學校、位置或聯絡方式。';
function matching(ctx) {
  const { api, sheet, preview } = ctx;
  const explain = () =>
    sheet('如何配對', [
      div(
        'st-content',
        note('年齡分區、群組、封鎖與雙方意願會先檢查。保護模式限已互為好友的同組成員。'),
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
      card(
        bar(
          stamp('lock-keyhole', '端對端加密'),
          span('grow'),
          quiet('配對設定', () => ctx.open('interests'), 'sliders-horizontal'),
        ),
        note(privacy),
        !preview && api.home.protected && note('保護模式下只開放同組雙向好友的文字交流。'),
      ),
      card(...modes.map(([id, name, glyph, summary]) => row(glyph, name, summary, () => ctx.start(id)))),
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
      'st-sky',
      orb(category.get('daily'), 'celestial'),
      span('st-trace'),
      span('st-comet'),
      [1, 2, 3, 4, 5, 6].map(() => span('st-flare', icon('sparkles', 14))),
    ),
    div(
      'st-callout',
      el('h1', '', 'ANGEL.NET'),
      el('p', '', '在無數個靈魂之中，', el('br', ''), '遇見有趣的人。'),
      button(
        'st-cta',
        '靈魂探索',
        () => ctx.start('soul'),
        icon('sparkles', 18),
        '靈魂探索',
        icon('chevron-right', 14),
      ),
    ),
  );
  main.replaceChildren(
    ctx.heading(
      '首頁',
      action('tags', '你的興趣', () => ctx.open('interests')),
      action('bell', '星友消息', () => ctx.open('inbox')),
    ),
    div(
      'st-content st-home',
      hero,
      features(ctx),
      ctx.section(
        preferred(api.profile).length && !ctx.preview ? '為你挑選的星球' : '探索熱門星球',
        quiet('全部', () => ctx.open('planets'), 'chevron-right'),
      ),
      worlds(ctx, ctx.preview ? ['music', 'daily', 'gaming', 'calm'].map((id) => category.get(id)) : picks),
      div('st-narrow', day(ctx)),
      card(
        row('tags', '你的興趣', '選擇喜歡的事物 · ' + api.profile.tags.length + '/30', () =>
          ctx.open('interests'),
        ),
        row('users', '同好推薦', '只展示願意被找到的星友', () => ctx.open('people')),
        row('aperture', '動態廣場', '關注、推薦、星球、匿名與好友', () => ctx.open('feed')),
      ),
      ctx.preview
        ? card(
            stamp('info', '本機示範'),
            note('資料保存在此裝置，沒有連接真人或 AI。登入可同步興趣，真人配對與星球交流另需核驗。'),
            primary('登入餘溫', ctx.login),
          )
        : null,
    ),
  );
}
function explore(ctx, all = false) {
  const { api, main } = ctx;
  const field = input('搜尋星球、類別或興趣', '', 50, 'search');
  const list = div('st-content');
  const worldsList = [...api.home.clubs.filter((c) => c.approved).map((c) => worldOf(ctx, c.id)), ...planets];
  const draw = () => {
    const term = field.value.normalize('NFKC').toLowerCase().replace(/\s/g, '');
    const matches = worldsList.filter((p) =>
      [p.name, p.about, p.title, ...p.tags.map((t) => t.q)].some((s) =>
        s.toLowerCase().replace(/\s/g, '').includes(term),
      ),
    );
    list.replaceChildren(
      bar(
        el('h2', '', all ? '全部星球' : '尋找星球'),
        tag(matches.length + ' 個'),
        span('grow'),
        quiet('申請創建', () => editWorld(ctx), 'plus'),
      ),
      matches.length
        ? worlds(ctx, matches, true)
        : empty(
            '沒有符合的星球',
            '換個關鍵字，或試試自訂興趣。',
            soft('你的興趣', () => ctx.open('interests')),
          ),
    );
  };
  field.oninput = draw;
  draw();
  main.replaceChildren(
    ctx.heading(
      all ? '興趣星球' : '探索',
      action('tags', '你的興趣', () => ctx.open('interests')),
    ),
    div(
      'st-content',
      el('label', 'search', icon('search', 18), field),
      !all &&
        card(
          row('aperture', '動態廣場', '關注、推薦、星球、匿名與好友', () => ctx.open('feed')),
          row('tags', '興趣話題', '從標籤探索星友、動態、活動與語音房', () => ctx.open('topics')),
          row('users-round', '尋找星友', '探索同一核驗群組的星友卡', () => ctx.open('people')),
          row('earth', '虛擬城市', '去新霓市或加入主題場景', () => ctx.open('city')),
        ),
      api.joined.length > 0 &&
        div(
          'st-content',
          el('h2', '', '已加入'),
          worlds(
            ctx,
            api.joined.map((id) => worldOf(ctx, id)),
          ),
        ),
      list,
    ),
  );
}
function me(ctx) {
  const { api, main, preview, go, select } = ctx;
  const p = api.profile;
  main.replaceChildren(
    ctx.heading('我的', action('settings', '設定與隱私', ctx.settings)),
    div(
      'st-content',
      div(
        'st-profile-look ' + coverIds[p.cover],
        portrait(p.symbol, p.cover),
        el('h2', '', p.alias || '匿名旅人'),
        small(
          [p.mbti, p.lang, styles[p.style], goals[p.goal], methods[p.method]].filter(Boolean).join(' · '),
        ),
        note(p.intro || '為自己寫一段小小的介紹。'),
        simpleTags(p.tags.filter((t) => t.show).map((t) => t.id)),
        soft('編輯靈魂檔案', () => ctx.open('profile'), 'pencil'),
      ),
      bar(
        stamp('shield-check', p.discoverable ? '星友卡在同齡群組展示' : '星友卡僅自己可見'),
        span('grow'),
        preview && tag('本機示範'),
      ),
      card(
        row(
          'tags',
          '你的興趣',
          p.tags.length + '/30 · ' + p.tags.filter((t) => t.match).length + ' 項參與配對',
          () => ctx.open('interests'),
        ),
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
        row('shield-check', '安全與核驗', '保護模式 · 交流權限 · 聯機檢舉', () => ctx.open('safety')),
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
            ctx.ask('重設本機示範', '僅清除此裝置的星球示範資料，這個動作無法復原。', '清除示範', () => {
              api.clear();
              ctx.refreshPage();
            }),
          ),
        ),
    ),
  );
}
function side(ctx) {
  const { api, rail } = ctx;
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
        simpleTags(p.tags.slice(0, 5).map((t) => t.id)),
        soft('你的興趣 · ' + p.tags.length + '/30', () => ctx.open('interests'), 'tags'),
      ),
      day(ctx),
      card(
        row('users', '同好推薦', '從共同興趣開始', () => ctx.open('people')),
        row('shield-check', '安全與隱私', '同齡分區 · 自主選擇', () => ctx.open('safety')),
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
          stamp('shield-check', api.home.eligible ? '同齡群組核驗有效' : '尚未完成核驗'),
          note(
            '不根據自填年齡直接開通，不公開精確位置和主帳號。未成年人只與同齡群組的雙向好友進行文字交流。保護功能免費提供。',
          ),
          primary(
            ctx.preview ? '登入餘溫' : '查看核驗與配對權限',
            ctx.preview ? ctx.login : () => ctx.talk(),
          ),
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
          row('audio-lines', '真人語音房間', '需要核驗與語音權限', () => ctx.open('rooms', 'radio')),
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
    refreshInbox;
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
    railRefresh: () => side(ctx),
    heading: (title, ...actions) =>
      el(
        'header',
        'st-header',
        action('chevron-left', active.name === 'home' ? '返回好友' : '返回上一頁', back),
        el('h1', '', title),
        span('grow'),
        preview && button('mode', '本機示範', host.login, '本機示範'),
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
    disposePage = null;
    pausePage = null;
    resumePage = null;
  }
  function confirm(fn) {
    if (dirty)
      return host.ask('捨棄未儲存的變更？', '離開後無法還原這次編輯。', '捨棄變更', () => {
        dirty = false;
        close();
        fn();
      });
    return fn();
  }
  function back() {
    if (!valid()) return false;
    confirm(() => {
      if (stack.length) {
        const last = stack.pop();
        open(last.name, last.data, 'back', last.scroll);
      } else if (active?.name !== 'home') open('home', null, 'replace');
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
      close();
      clear();
      active = { name, data };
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
      const handler = {
        home,
        explore,
        planets: (v) => explore(v, true),
        world: community,
        interests,
        profile: editProfile,
        match: matching,
        inbox: letters,
        people,
        person: otherCard,
        me,
        feed,
        mail,
        topics,
        topic,
        post: postView,
        compose,
        party,
        chat: conversation,
        events,
        rooms,
      }[name];
      main.replaceChildren(note('正在載入…'));
      workspace.scrollTop = 0;
      return Promise.resolve()
        .then(() => live() && (handler ? handler(view, data, pending) : destinations(view, name)))
        .then(() => {
          if (live() && scroll) workspace.scrollTop = scroll;
        })
        .catch((error) => {
          if (live())
            main.replaceChildren(
              ctx.heading('ANGEL.NET'),
              empty('暫時無法開啟', error.message || '請確認網路。', soft('重試', ctx.refreshPage)),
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
  document.addEventListener('visibilitychange', visibility);
  document.addEventListener('wos:hidden', pause);
  document.addEventListener('wos:covered', pause);
  window.addEventListener('pagehide', pause);
  return {
    open,
    back,
    pause,
    resume,
    badges: paintNav,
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
      ++noticeVersion;
      clearTimeout(inviteTimer);
      stack.length = 0;
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('wos:hidden', pause);
      document.removeEventListener('wos:covered', pause);
      window.removeEventListener('pagehide', pause);
    },
  };
}
