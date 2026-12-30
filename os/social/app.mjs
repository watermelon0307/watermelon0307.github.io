import {
  el,
  div,
  span,
  small,
  icon,
  tile,
  img,
  input,
  button,
  action,
  primary,
  row,
  form,
  toast,
  enterPage,
  loadingStatus,
  markTab,
  moveSheet,
  pullRefresh,
} from './ui.mjs';
import { example, initial, project, move, search } from './model.mjs';
import { createFeed } from './feed.mjs';
import { prepare, compile } from '../finder/pinyin.mjs';
const W = window.WOS,
  L = window.WarmthLink;
if (W.live) document.documentElement.classList.add('social-embedded');
const $ = (s) => document.querySelector(s);
const main = $('main'),
  sidebar = $('#sidebar'),
  rail = $('#rail'),
  dialog = $('dialog'),
  workspace = $('#workspace');
const navItems = [
  ['message-circle', '消息'],
  ['users', '好友'],
  ['compass', '探索'],
  ['aperture', '動態'],
  ['circle-user-round', '我的'],
];
const apps = [
  ['orbit', 'ANGEL.NET', 'Angel.html'],
  ['earth', '新霓市', 'NeonEntry.html'],
  ['gamepad-2', '好友戰役', 'Table.html'],
  ['palette', '角色工坊', '../oc-studio/'],
];
let preview,
  base,
  state,
  data,
  storageKey,
  current,
  watch,
  retired = false,
  tab = '好友',
  filter = '全部',
  query = '',
  index;
let liveFeed,
  echoDispose,
  echoGeneration = 0,
  inviteGeneration = 0,
  echoInvites = [];
const friendsTitle = document.title;
// Only a direct entrance from chat skips the friends list on the way back.
const chatEntry = W.nested && location.hash === '#angel';
let starsApp,
  starGeneration = 0;
// A failed ES module can stay failed for the lifetime of this document
// (notably on WebKit). Reload only the social panel on an explicit retry.
// Restore only a public route name. Never put profile IDs, searches, drafts,
// messages or pending actions in history, and always pass boot's login guard.
const starPages = new Set([
  'home',
  'explore',
  'planets',
  'interests',
  'profile',
  'me',
  'people',
  'inbox',
  'topics',
  'rooms',
  'feed',
  'mail',
  'party',
  'events',
]);
function reloadStars(name) {
  if (!valid() || tab !== 'ANGEL.NET') return;
  if (!navigator.onLine) return toast('目前離線，請連線後重試。');
  const starRetry = starPages.has(name) ? name : 'home';
  history.replaceState({ ...history.state, starRetry }, '');
  location.reload();
}
function takeStarRetry() {
  if (!starPages.has(history.state?.starRetry)) return;
  const { starRetry, ...rest } = history.state;
  history.replaceState(Object.keys(rest).length ? rest : null, '');
  return starRetry;
}
function closeStars(keepEntry = false) {
  ++starGeneration;
  starsApp?.dispose();
  starsApp = null;
  $('#social').classList.remove('star-mode');
  document.title = friendsTitle;
  if (!keepEntry && location.hash === '#angel')
    history.replaceState(null, '', location.pathname + location.search);
}
async function openStars(page = 'home') {
  if (!valid()) return retire();
  close();
  if (starsApp) {
    starsApp.open(page);
    return;
  }
  if (tab === '動態') liveFeed?.reset();
  tab = 'ANGEL.NET';
  query = '';
  expanded = '';
  const version = ++starGeneration;
  const currentStar = () => valid() && tab === 'ANGEL.NET' && version === starGeneration;
  $('#social').classList.add('star-mode');
  document.title = 'ANGEL.NET · 餘溫';
  main.replaceChildren(loadingStatus('正在開啟 ANGEL.NET…'));
  sidebar.replaceChildren();
  rail.replaceChildren();
  try {
    const { mount } = await import('./stars/app.mjs');
    if (!currentStar()) return;
    starsApp = mount({
      main,
      sidebar,
      rail,
      dialog,
      workspace,
      preview,
      L,
      W,
      storageKey,
      chatEntry,
      reloadStars,
      valid: currentStar,
      go,
      people: () => data.friends,
      me: () => data.me,
      agents: () => data.agents,
      rooms: () => data.rooms,
      unread,
      select,
      profile,
      sheet,
      close,
      ask,
      avatar,
      openRoom,
      roomRow,
      groups,
      requests,
      activeRequests,
      searchRooms: () => {
        select('消息');
        main.querySelector('input[type=search]')?.focus();
      },
      settings,
      section,
      talk: (plan) => privateChat(null, false, plan),
      login: () => {
        if (W.live) return go('../index.html');
        location.href = '../?social=angel';
      },
    });
    await starsApp.init(page);
  } catch (error) {
    if (currentStar())
      main.replaceChildren(
        hint(starsApp ? error.message || '未能載入星球' : '未能載入星球，請確認網路後重試。'),
        primary('重試', () => {
          if (!currentStar()) return;
          if (!starsApp) return reloadStars(page);
          closeStars(true);
          openStars(page);
        }),
        chatEntry ? button('soft', '返回', () => W.back()) : button('soft', '返回好友', () => select('好友')),
      );
  }
}
function forgetEcho() {
  ++echoGeneration;
  const stop = echoDispose;
  echoDispose = null;
  stop?.();
}
let expanded = '',
  sheetBack,
  expiry,
  refreshId = 0;
let rosterVersion = 0,
  rosterMissing = false,
  rosterTimer,
  rosterOff,
  resumeCount = 0;
const owner = W.draftOwner(),
  session = L.session()?.id;
function valid() {
  return (
    !retired &&
    W.isCurrentProfile() &&
    owner === W.draftOwner() &&
    session === L.session()?.id &&
    (!current || current())
  );
}
function retire() {
  if (retired) return;
  retired = true;
  closeStars();
  forgetEcho();
  echoInvites = [];
  liveFeed?.reset();
  clearInterval(rosterTimer);
  rosterOff?.();
  watch?.stop();
  clearTimeout(expiry);
  dialog.close();
  dialog.replaceChildren();
  sidebar.replaceChildren();
  rail.replaceChildren();
  main.replaceChildren(
    el('p', '', '帳號已變更，請重新開啟好友中心。'),
    primary('重新開啟', () => location.reload()),
  );
}
W.onOwnerChange(retire);
document.addEventListener(
  'click',
  (e) => {
    if (!retired && !valid()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      retire();
    }
  },
  true,
);
function go(path) {
  if (!valid()) return retire();
  close();
  if (path === '../index.html') {
    if (W.live) return W.home();
    path += '?social=friends';
  }
  if (path.startsWith('../')) location.href = path;
  else W.go(path);
}
const link = (hash) => go('Link.html#' + hash);
const name = (f) => state.notes[f.id]?.alias || f.remark || f.nickname;
const all = () => [...data.friends, ...data.agents, ...data.anon];
// Each refreshed contact list is a new array. Index it once, including for
// group counts and pending invitations, without retaining old accounts.
const byId = new WeakMap();
function contact(list, id) {
  if (!byId.has(list)) byId.set(list, new Map(list.map((f) => [f.id, f])));
  return byId.get(list).get(id);
}
const find = (id) =>
  data.me.id === id
    ? data.me
    : contact(data.friends, id) || contact(data.agents, id) || contact(data.anon, id);
const activeRequests = () => data.requests.filter((r) => !state.ignored.includes(r.id));
const unread = () => data.rooms.reduce((n, r) => n + (r.muted ? 0 : r.unread || 0), 0);
const badge = (n) => (n > 0 ? span('badge', n > 99 ? '99+' : n) : null);
const empty = (t) => el('p', 'empty', t);
const hint = (t) => el('p', 'hint', t);
const tag = (t) => span('tag', t);
const close = () => {
  forgetEcho();
  dialog.close();
};
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  forgetEcho();
  sheetBack = null;
  dialog.replaceChildren();
});
function sheet(title, content, back) {
  if (!valid()) return retire();
  forgetEcho();
  sheetBack = back;
  const heading = el('h2', '', title);
  heading.id = 'sheetTitle';
  dialog.replaceChildren(
    div('sheethead', back && action('chevron-left', '返回', back), heading, action('x', '關閉', close)),
    div('inside', content),
  );
  moveSheet(dialog);
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.inside').scrollTop = 0;
}
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) close();
});
const previousBack = W.handleBack;
W.handleBack = () => {
  if (previousBack?.()) return true;
  if (dialog.open) {
    sheetBack ? sheetBack() : close();
    return true;
  }
  if (starsApp?.back()) return true;
  if (query || expanded || tab !== '好友') {
    select('好友');
    return true;
  }
  return false;
};
function ask(title, text, label, fn) {
  sheet(title, [hint(text), button('primary danger', label, fn)]);
}
// Only persist local preferences or the isolated demonstration. Never store
// a Link response, a live message or a feed/space body here.
function save() {
  if (!valid()) {
    retire();
    return;
  }
  let error = false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    error = true;
  }
  if (preview) data = project(base, state);
  render();
  if (error) toast('此裝置無法儲存，重新整理後變更將消失。');
}
function done(text) {
  close();
  save();
  if (text) toast(text);
}
function toggle(list, item) {
  const i = list.indexOf(item);
  if (i === -1) list.push(item);
  else list.splice(i, 1);
}
function avatar(f, size = 44, online = false) {
  let src = L.okImg(f.avatar);
  if (preview && f.picture)
    src = f.picture === 'cat' ? 'social/cat.svg' : '../avatars/' + f.picture + '.webp';
  const fallback = () => (f.kind === '匿名' ? icon('ghost') : Array.from(f.nickname || '?')[0]);
  const photo = src && img(src);
  const a = span('avatar', photo || fallback());
  // An unavailable image should not remove the presence indicator.
  if (photo) photo.addEventListener('error', () => photo.replaceWith(fallback()), { once: true });
  a.style.setProperty('--size', size + 'px');
  if (online && f.status)
    a.append(
      span(
        'presence ' +
          ({ 忙碌: 'busy', 今天也想睡覺: 'away', 離開: 'away', 離線: 'offline', 隱身: 'offline' }[f.status] ||
            ''),
      ),
    );
  return a;
}
function select(next) {
  const direction = Math.sign(
    navItems.findIndex((item) => item[1] === next) - navItems.findIndex((item) => item[1] === tab),
  );
  if (tab === 'ANGEL.NET') closeStars();
  if (tab === '動態' && next !== tab) liveFeed?.reset();
  tab = next;
  filter = '全部';
  query = '';
  const searchField = main.querySelector('input[type=search]');
  if (searchField) searchField.value = '';
  expanded = '';
  close();
  render();
  workspace.scrollTop = 0;
  main.scrollTop = 0;
  enterPage(main, direction);
}
function navigation() {
  if (tab === 'ANGEL.NET') {
    starsApp?.badges();
    return;
  }
  const nav = el(
    'nav',
    '',
    navItems.map(([i, title]) => {
      const b = button(
        'navitem',
        title,
        () => select(title),
        span('symbol', icon(i, 23)),
        span('', title),
        title === '消息' && badge(unread()),
      );
      if (tab === title) b.setAttribute('aria-current', 'page');
      return b;
    }),
  );
  nav.setAttribute('aria-label', '社交分頁');
  nav.className = 'wk-cap-soft';
  nav.dataset.wkCapsule = 'social-nav';
  const me = data.me;
  sidebar.replaceChildren(
    button(
      'brand',
      'WARMTH SOCIAL',
      () => select('好友'),
      img('../icons/icon-96.png'),
      span('', '餘溫', small('WARMTH SOCIAL')),
    ),
    nav,
    div(
      'extra',
      small('餘溫應用'),
      apps.map(([i, title, path]) =>
        button('navitem', title, () => (path === 'Angel.html' ? openStars() : go(path)), icon(i, 21), title),
      ),
    ),
    div(
      'foot',
      button('navitem', '設定', settings, icon('settings', 21), '設定'),
      button(
        'user',
        '我的狀態',
        statusSheet,
        avatar(me, 42, true),
        span('copy', el('b', '', me.nickname), small(me.status || '隱身')),
        icon('chevron-down', 16),
      ),
    ),
  );
  markTab(nav);
}
function header(title, ...actions) {
  return el(
    'header',
    '',
    W.live && action('chevron-left', W.nestParent === 'Main' ? '返回聊天' : '返回餘溫', () => W.back()),
    el('h1', '', title),
    preview && button('mode', '本機示範', about, '本機示範', icon('chevron-right', 13)),
    span('grow'),
    ...actions,
  );
}
function section(title, side, count) {
  return div(
    'section',
    el('h2', '', title),
    count !== undefined && span('number', count),
    span('grow'),
    side,
  );
}
function searchBox(placeholder = '搜尋好友、暱稱、餘溫 ID', onSearch = showFriends) {
  const box = input(placeholder, query, 64, 'search');
  box.enterKeyHint = 'search';
  box.spellcheck = false;
  box.autocomplete = 'off';
  box.oninput = (e) => {
    if (e.isComposing) return;
    query = box.value;
    onSearch();
  };
  box.oncompositionend = box.oninput;
  return el('label', 'search', icon('search', 18), box);
}
function friendPage() {
  // Keep the same field (and IME composition) when a background sync arrives.
  if (main.querySelector('#friends')) return showFriends();
  const body = div('friends');
  body.id = 'friends';
  main.replaceChildren(
    header('好友', primary('添加好友', addFriend, 'user-plus'), action('ellipsis', '更多選項', settings)),
    searchBox(),
    body,
  );
  showFriends();
}
function shortcut(i, title, fn, n) {
  return button('shortcut', title, fn, span('symbol', tile(i), badge(n)), span('', title));
}
function favoriteCard(f, i) {
  const star = action('star', '取消特別關注 ' + name(f), () => {
    toggle(state.stars, f.id);
    save();
  });
  star.classList.add('star');
  return div(
    'favorite sky' + (i % 3),
    button(
      'favbody',
      name(f),
      () => profile(f),
      avatar(f, 66, true),
      el('b', '', name(f)),
      small(
        span(
          'line',
          f.status === '正在聽音樂' && icon('music-2', 14),
          f.status === '今天也想睡覺' && icon('moon', 14),
          span('clip', f.status || f.label || '好友'),
        ),
      ),
    ),
    star,
  );
}
function friendRow(f, fn = () => profile(f)) {
  return button(
    'row',
    name(f),
    fn,
    avatar(f, 43, true),
    span(
      'copy',
      el('b', '', name(f)),
      small(
        [f.kind === 'AI 角色' ? 'AI 角色' : f.status, f.label, state.notes[f.id]?.tags]
          .filter(Boolean)
          .join(' · ') || f.id,
      ),
    ),
    state.stars.includes(f.id) && icon('star', 16),
    icon('chevron-right', 16),
  );
}
// prepare() coalesces in-flight reads and caches the local dictionary.
// Ignore stale composition results and refresh only the current search.
function matches(list, term, refresh) {
  const letters = term.toLowerCase().replace(/\s/g, '');
  if (!index && /^[a-z]{2,64}$/.test(letters)) {
    prepare().then(
      (dictionary) => {
        index = dictionary;
        if (valid()) refresh();
      },
      () => {},
    ); // Nickname, ID and tag search still work without a dictionary.
  }
  return search(list, state.notes, term, index && compile(index, letters));
}
function showFriends() {
  const body = $('#friends');
  if (!body) return;
  if (query.trim()) {
    const term = query;
    const results = matches(all(), term, () => {
      if (body.isConnected && query === term) showFriends();
    });
    body.replaceChildren(
      section('搜尋結果', null, results.length),
      div(
        'panel',
        results.length ? results.map((f) => friendRow(f)) : empty('找不到好友，試試其他暱稱、ID 或標籤。'),
      ),
    );
    return;
  }
  const stars = state.stars.map(find).filter(Boolean);
  const categories = [
    ['users', '我的好友', data.friends],
    ['bot', 'AI 角色', data.agents],
    [
      'gamepad-2',
      '遊戲好友',
      data.friends.filter((f) => f.game || f.label === '遊戲好友' || state.notes[f.id]?.game),
    ],
    ['ghost', '匿名聯絡人', data.anon],
    ['folder', '自訂分組', state.groups],
  ];
  const list = div('panel categories');
  for (const [i, title, items] of categories) {
    const open = expanded === title;
    const b = button(
      'category',
      title,
      () => {
        expanded = open ? '' : title;
        showFriends();
      },
      tile(i),
      el('b', '', title),
      span('grow'),
      span('total', items.length),
      icon(open ? 'chevron-down' : 'chevron-right', 18),
    );
    b.setAttribute('aria-expanded', open);
    list.append(b);
    if (open) {
      const box = div('expanded');
      if (i === 'folder')
        box.append(
          ...state.groups.map((g, k) =>
            button(
              'row',
              g.name,
              () => groupView(k),
              groupMark(g),
              span('copy', el('b', '', g.name), small(g.ids.filter(find).length + ' 人')),
              icon('chevron-right', 17),
            ),
          ),
          row('folder-plus', '管理分組', '新增、編輯與排序', manageGroups),
        );
      else {
        box.append(...items.map((f) => friendRow(f)));
        if (!items.length)
          box.append(
            empty(
              i === 'ghost'
                ? '匿名會話結束後不保留聯絡人。'
                : i === 'gamepad-2'
                  ? '可在好友備註中加入遊戲好友。'
                  : '目前沒有聯絡人。',
            ),
          );
        if (i === 'bot')
          box.append(row('sparkles', '開啟角色聊天', '前往餘溫聊天', () => go('Main.dc.html')));
      }
      list.append(box);
    }
  }
  const invitations = echoInvites.map(find).filter((f) => f?.kind === '好友');
  const pending = (data.pending || []).map(find).filter(Boolean);
  body.replaceChildren(
    div(
      'panel shortcuts',
      shortcut('user-plus', '好友申請', requests, activeRequests().length),
      shortcut('ghost', '匿名交流', echo),
      shortcut('users-round', '群組', groups),
      shortcut('compass', '探索', () => select('探索')),
    ),
    ...(invitations.length
      ? [
          div(
            'panel invites',
            invitations.map((f) =>
              row('lock-keyhole', name(f) + ' 的加密私聊邀請', '僅限雙方同時在線', () =>
                privateChat(f, true),
              ),
            ),
          ),
        ]
      : []),
    ...(pending.length
      ? [
          div(
            'panel invites',
            pending.map((f) => row('heart', name(f) + ' 的好友空間邀請', '查看邀請', () => space(f))),
          ),
        ]
      : []),
    section(
      '特別關注',
      button('quiet', '管理特別關注', manageStars, '管理', icon('chevron-right', 14)),
      stars.length + ' 人',
    ),
    stars.length
      ? div('favorites', stars.map(favoriteCard))
      : button('panel blank', '新增特別關注', manageStars, icon('star'), '選擇常聯絡的好友'),
    section('好友分組', action('sliders-horizontal', '管理好友分組', manageGroups)),
    list,
  );
}
// All UI projections below depend on the same current identity. A server
// refresh may arrive while a search composition or a private draft is open.
function render() {
  if (!valid()) return retire();
  if (preview) data.me = { ...base.me, nickname: state.nickname || base.me.nickname, status: state.status };
  if (tab === 'ANGEL.NET') {
    starsApp?.badges();
    starsApp?.conversations();
    return;
  }
  navigation();
  if (tab === '好友') friendPage();
  if (tab === '消息') messages();
  if (tab === '探索') discover();
  if (tab === '動態') {
    if (preview) feed();
    else if (!main.querySelector('.live-posts')) liveFeed.show();
  }
  if (tab === '我的') mine();
  renderRail();
}
function choose(title, source, selected, fn, top = [], back) {
  const selectedIds = new Set(selected),
    field = input('搜尋暱稱或 ID'),
    list = div('picker');
  function paint() {
    const term = field.value;
    list.replaceChildren(
      ...matches(source, term, () => {
        if (list.isConnected && field.value === term) paint();
      }).map((f) => {
        const on = selectedIds.has(f.id);
        const b = button(
          'row',
          name(f),
          () => {
            if (on) selectedIds.delete(f.id);
            else selectedIds.add(f.id);
            paint();
          },
          avatar(f, 36),
          span('copy', name(f)),
          span('tick' + (on ? ' on' : ''), on && icon('check', 15)),
        );
        b.setAttribute('aria-pressed', on);
        return b;
      }),
    );
    if (!list.childElementCount) list.append(empty('沒有符合的好友'));
  }
  field.oninput = paint;
  paint();
  sheet(title, [top, field, list, primary('完成', () => fn([...selectedIds]))], back);
}
function manageStars() {
  choose(
    '特別關注',
    data.friends,
    state.stars.filter(find),
    (ids) => {
      state.stars = ids;
      done('已更新特別關注');
    },
    [hint('選取要顯示在好友首頁的聯絡人。設定保存在此裝置。')],
  );
}
// Only an index into fixed local glyphs and tints is persisted. Link sync
// still gets the user's chosen group names and members only.
const groupIcons = [
  ['folder', '資料夾'],
  ['palette', '畫筆'],
  ['book-open', '書本'],
  ['headphones', '耳機'],
  ['gamepad-2', '遊戲'],
  ['camera', '相機'],
  ['luggage', '行李箱'],
  ['star', '星星'],
];
const groupColors = [
  ['霧藍', '#3168a8', '#8abafa'],
  ['櫻粉', '#b54f75', '#ff9ebd'],
  ['薄荷', '#117869', '#70d8c1'],
  ['藤紫', '#7954ad', '#bf9ef7'],
  ['琥珀', '#995d1c', '#ffc574'],
  ['海洋', '#186785', '#65cced'],
];
function groupStyle(source) {
  const safe = (range, n) => (Number.isInteger(n) && n >= 0 && n < range.length ? n : 0);
  return { symbol: safe(groupIcons, source?.symbol), tint: safe(groupColors, source?.tint) };
}
function groupMark(group) {
  const { symbol, tint } = groupStyle(group);
  const mark = tile(groupIcons[symbol][0]);
  mark.style.setProperty('--tint', groupColors[tint][1]);
  mark.style.setProperty('--pastel', groupColors[tint][2]);
  mark.dataset.tint = tint;
  return mark;
}
function groupNameField(field, appearance) {
  const sample = span('group-sample');
  const icons = div('group-icons'),
    tones = div('group-tones');
  function paint() {
    sample.replaceChildren(groupMark(appearance));
    for (const [choices, property] of [
      [icons, 'symbol'],
      [tones, 'tint'],
    ])
      Array.from(choices.children).forEach((el, i) =>
        el.setAttribute('aria-pressed', i === appearance[property]),
      );
  }
  groupIcons.forEach(([symbol, label], i) => {
    icons.append(
      button(
        'group-icon',
        '圖示 ' + label,
        () => {
          appearance.symbol = i;
          paint();
        },
        icon(symbol, 18),
      ),
    );
  });
  groupColors.forEach(([label, tint, pastel], i) => {
    const b = button(
      'group-tone',
      '色彩 ' + label,
      () => {
        appearance.tint = i;
        paint();
      },
      span('', icon('check', 14)),
    );
    b.style.setProperty('--tint', tint);
    b.style.setProperty('--pastel', pastel);
    tones.append(b);
  });
  paint();
  return div('group-style', div('line', sample, field), icons, tones);
}
// The grip owns only a deliberate vertical touch drag. Scrolling and the
// up/down buttons remain available everywhere else.
function bindGrip(grip, item, index, shift) {
  let target = null;
  function reset() {
    item.classList.remove('group-moving');
    target?.classList.remove('group-drop');
    target = null;
  }
  grip.onpointerdown = (event) => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    grip.setPointerCapture(event.pointerId);
    item.classList.add('group-moving');
  };
  grip.onpointermove = (event) => {
    if (!grip.hasPointerCapture(event.pointerId)) return;
    const container = item.parentElement;
    const { top, bottom } = container.getBoundingClientRect();
    if (event.clientY < top + 28 || event.clientY > bottom - 28)
      container.scrollTop += event.clientY < top + 28 ? -14 : 14;
    target?.classList.remove('group-drop');
    target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.group-sort');
    if (target === item || !container.contains(target)) target = null;
    target?.classList.add('group-drop');
  };
  grip.onpointerup = (event) => {
    if (!grip.hasPointerCapture(event.pointerId)) return;
    const to = target?.dataset.index;
    reset();
    if (to != null) shift(index, Number(to));
  };
  grip.onlostpointercapture = grip.onpointercancel = reset;
}
function manageGroups() {
  let source;
  const shift = (from, to) => {
    move(state.groups, from, to);
    save();
    manageGroups();
  };
  const list = state.groups.map((g, i) => {
    const item = div(
      'sort group-sort',
      span('group-grip', icon('grip-vertical', 17)),
      button('grow group-name', g.name, () => editGroup(i), groupMark(g), span('', g.name)),
      i > 0 && action('arrow-up', '上移 ' + g.name, () => shift(i, i - 1)),
      i < state.groups.length - 1 && action('arrow-down', '下移 ' + g.name, () => shift(i, i + 1)),
      action('trash-2', '刪除 ' + g.name, () =>
        ask('刪除分組', '僅刪除「' + g.name + '」分組，保留好友。', '確認刪除', () => {
          state.groups.splice(i, 1);
          save();
          manageGroups();
        }),
      ),
    );
    item.dataset.index = i;
    bindGrip(item.firstChild, item, i, shift);
    item.draggable = true;
    item.ondragstart = (e) => {
      source = i;
      e.dataTransfer.setData('text/plain', String(i));
    };
    item.ondragover = (e) => e.preventDefault();
    item.ondrop = (e) => {
      e.preventDefault();
      if (source != null) shift(source, i);
    };
    item.ondragend = () => (source = null);
    return item;
  });
  sheet('管理好友分組', [
    hint('分組圖示和色彩只保存在此裝置。'),
    primary('新增分組', () => editGroup(-1), 'folder-plus'),
    list,
  ]);
}
function editGroup(i) {
  const g = state.groups[i],
    field = input('分組名稱', g?.name, 24),
    appearance = groupStyle(g);
  choose(
    g ? '編輯分組' : '新增分組',
    data.friends,
    g?.ids.filter(find) || [],
    (ids) => {
      const name = field.value.trim();
      if (!name || state.groups.some((v, k) => k !== i && v.name === name))
        return toast('請填寫不重複的分組名稱');
      state.groups.splice(g ? i : state.groups.length, g ? 1 : 0, { name, ids, ...appearance });
      save();
      manageGroups();
    },
    [groupNameField(field, appearance)],
    manageGroups,
  );
}
function groupView(i) {
  const g = state.groups[i],
    list = g.ids.map(find).filter(Boolean);
  sheet(g.name, [
    primary('編輯成員', () => editGroup(i), 'pencil'),
    list.length ? list.map((f) => friendRow(f)) : empty('這個分組還沒有好友'),
  ]);
}
function checkbox(label, value) {
  const field = el('input');
  field.type = 'checkbox';
  field.checked = !!value;
  return el('label', 'switch', label, field);
}
function editNote(f) {
  const n = state.notes[f.id] || {},
    alias = input('備註暱稱', n.alias || f.remark, 24),
    tags = input('標籤，以空格分隔', n.tags),
    memo = input('備忘錄', n.memo, 250),
    date = input('認識日期', n.date || f.since?.slice(0, 10), 10, 'date'),
    game = checkbox('加入遊戲好友', n.game);
  sheet(
    '好友備註',
    [
      hint('備註暱稱' + (preview ? '' : '同步至聯機好友，其他資料') + '只保存在此裝置。'),
      alias,
      tags,
      memo,
      el('label', '', small('認識日期'), date),
      game,
      primary('儲存', async () => {
        const text = alias.value.trim();
        if (!preview && text !== (f.remark || '')) {
          await L.remark(f.id, text);
          if (!valid()) return;
          f.remark = text;
          const updated = find(f.id);
          if (updated) updated.remark = text;
        }
        state.notes[f.id] = {
          alias: preview ? text : '',
          tags: tags.value.trim(),
          memo: memo.value.trim(),
          date: date.value,
          game: game.lastChild.checked,
        };
        save();
        profile(f);
      }),
    ],
    () => profile(f),
  );
}
function permissions(f) {
  const n = state.notes[f.id] || {},
    messages = checkbox('允許私訊', preview ? n.messages !== false : f.messages !== false),
    invites = checkbox('允許群組邀請', preview ? n.invites !== false : f.invites !== false);
  const label = input('聯機分組', f.label, 16);
  sheet(
    '互動權限',
    [
      messages,
      invites,
      !preview && label,
      primary('儲存', async () => {
        const changes = {
          messages: messages.lastChild.checked,
          invites: invites.lastChild.checked,
          label: label.value.trim(),
        };
        if (!preview) {
          await L.rpc('preferences', { p_friend: f.id, p_options: changes });
          if (!valid()) return;
          Object.assign(f, changes);
          if (find(f.id)) Object.assign(find(f.id), changes);
        } else state.notes[f.id] = { ...n, ...changes };
        done('已儲存互動權限');
      }),
    ],
    () => profile(f),
  );
}
function report(f) {
  sheet('檢舉 ' + name(f), [
    hint(preview ? '此為示範，只在本機記錄，不會提交平台。' : '送出後將提供帳號和原因給管理員。'),
    ['騷擾', '詐騙', '不當內容', '兒少安全', '其他'].map((reason) =>
      row('flag', reason, '', async () => {
        if (preview) state.reports.push({ id: f.id, reason });
        else await L.rpc('report', { p_user: f.id, p_reason: reason, p_id: null });
        if (valid()) done(preview ? '本機已記錄，未送出' : '已提交檢舉');
      }),
    ),
  ]);
}
function remove(f, block) {
  const title = block ? '封鎖' : '刪除';
  ask(
    title + name(f),
    (block
      ? '將中止聯絡並移除好友。解除封鎖後不會自動恢復好友關係。'
      : '將移除聯絡人及本機備註，並結束對話。') +
      (preview ? '' : '雙方的好友空間、相互分享的動態權限和留言也會一併清除。'),
    title,
    async () => {
      if (preview) {
        state.removed.push(f.id);
        if (block) state.blocked.push(f.id);
        delete state.threads[f.id];
        delete state.spaces[f.id];
      } else {
        await (block ? L.block(f.id) : L.unfriend(f.id));
        if (!valid()) return;
        data.friends = data.friends.filter((v) => v.id !== f.id);
        watch?.now();
      }
      state.stars = state.stars.filter((id) => id !== f.id);
      for (const group of state.groups) group.ids = group.ids.filter((id) => id !== f.id);
      delete state.notes[f.id];
      done('已' + title);
    },
  );
}
function profile(f) {
  if (f.kind === '匿名') return echoContact(f);
  const n = state.notes[f.id] || {},
    starred = state.stars.includes(f.id),
    ai = f.kind === 'AI 角色';
  const since = n.date || f.since,
    days = since && Math.floor((Date.now() - Date.parse(since)) / 86400000);
  const bio = f.id === 'mio_0027' ? '正在創作自己的小世界。' : f.status;
  sheet(ai ? 'AI 角色' : '好友名片', [
    div(
      'profile',
      avatar(f, 82, true),
      el('h2', '', name(f)),
      small((ai ? 'AI · ' : 'WARMTH ID · ') + f.id),
      bio && el('p', '', bio),
      div('tags', [f.tags, n.tags].filter(Boolean).join(' ').split(/\s+/).filter(Boolean).map(tag)),
    ),
    n.memo && hint(n.memo),
    days >= 0 && small('已認識 ' + days + ' 天'),
    div(
      'line',
      primary('發送消息', () => chatWith(f), 'message-circle'),
      !ai &&
        button(
          'soft',
          starred ? '取消特別關注' : '特別關注',
          () => {
            toggle(state.stars, f.id);
            save();
            profile(f);
          },
          icon('star', 17),
          starred ? '已關注' : '特別關注',
        ),
    ),
    !ai && [
      !preview &&
        row('lock-keyhole', '加密私聊', '雙方在線 · 端對端加密，通話依權限開放', () => privateChat(f)),
      row('notebook-pen', '好友備註', n.tags, () => editNote(f)),
      row('heart', '好友空間', '待辦、日記、日曆與收藏', () => space(f)),
      row('shield-check', '互動權限', '私訊與群組邀請', () => permissions(f)),
      div(
        'line',
        button('quiet', '檢舉', () => report(f)),
        button('quiet', '封鎖', () => remove(f, true)),
        button('quiet red', '刪除好友', () => remove(f, false)),
      ),
    ],
  ]);
}
const kinds = {
  todo: '共同待辦',
  note: '共享便利貼',
  diary: '交換日記',
  event: '共享日曆',
  favorite: '共同收藏',
};
async function space(f) {
  const title = name(f) + ' 的好友空間';
  const back = () => profile(f);
  const loading = hint('正在核對好友關係與分享權限…');
  sheet(title, loading, back);
  const request = (p_action, params = {}) => L.rpc('social_space', { p_friend: f.id, p_action, ...params });
  function paint(snapshot, draft) {
    if (!valid()) return retire();
    const guard = div('space');
    const active = () => valid() && dialog.open && guard.isConnected;
    let reading = false,
      writing = false;
    // A grant may be withdrawn while this sheet is still open. Do not reuse
    // the snapshot after an authorization failure. Keep only a local edit
    // while both people still share this exact space.
    if (!preview)
      guard.revalidate = async () => {
        if (!active() || reading || writing || L.hidden()) return;
        reading = true;
        try {
          const next = await request('view', { p_version: snapshot.restricted ? null : snapshot.version });
          if (
            !active() ||
            writing ||
            next.unchanged ||
            (next.restricted && snapshot.restricted && next.version === snapshot.version)
          )
            return;
          const field = guard.querySelector('input[type=text]');
          const keep = next.mine &&
            next.theirs &&
            field && {
              body: field.value,
              kind: guard.querySelector('select').value,
              day: guard.querySelector('input[type=date]').value,
              focused: document.activeElement === field,
              cursor: field.selectionStart,
              scroll: guard.parentNode.scrollTop,
            };
          paint(next, keep);
        } catch (e) {
          if (active() && !writing)
            sheet(
              title,
              [hint(e.message || '暫時無法核對分享權限。'), primary('重新開啟', () => space(f))],
              back,
            );
        } finally {
          reading = false;
        }
      };
    async function act(action, params) {
      if (!active() || writing) return;
      if (preview) {
        if (action === 'add')
          snapshot.items.unshift({
            id: crypto.randomUUID(),
            kind: params.p_kind,
            text: params.p_body,
            date: params.p_day,
            mine: true,
            done: false,
          });
        if (action === 'toggle') {
          const item = snapshot.items.find((i) => i.id === params.p_item);
          item.done = !item.done;
        }
        if (action === 'remove') snapshot.items = snapshot.items.filter((i) => i.id !== params.p_item);
        state.spaces[f.id] = snapshot.items;
        save();
        paint(snapshot);
        return;
      }
      try {
        writing = true;
        const result = await request(action, { p_version: snapshot.version, ...params });
        if (active()) {
          data.pending = (data.pending || []).filter((id) => id !== f.id);
          render();
          paint(result);
        }
      } catch (e) {
        if (!active()) return;
        if (['LINK_GONE', 'LINK_FORBIDDEN'].includes(e.code))
          return sheet(title, [hint(e.message), primary('重新開啟', () => space(f))], back);
        throw e;
      } finally {
        writing = false;
      }
    }
    const leave = () =>
      ask('關閉好友空間', '將永久移除雙方在此空間的所有分享。', '關閉並清除', async () => {
        await request('leave', { p_version: snapshot.version });
        if (valid()) {
          data.pending = (data.pending || []).filter((id) => id !== f.id);
          render();
          close();
          toast('已關閉空間');
        }
      });
    const controls = [];
    if (snapshot.restricted) controls.push(hint('目前的好友關係或隱私設定不允許存取內容。'));
    else if (!snapshot.mine) {
      controls.push(
        hint(snapshot.theirs ? '對方希望開啟好友空間。' : '建立邀請後，對方可以從你的好友名片決定是否接受。'),
        hint('只有雙方同意後才可分享。空間使用伺服器儲存，尚未提供端對端加密。任一方可關閉並清除全部內容。'),
        primary(snapshot.theirs ? '同意開啟' : '邀請好友開啟', () => act('join')),
      );
    } else if (!snapshot.theirs) controls.push(hint('已邀請好友。等待對方同意後才能分享。'));
    else {
      const field = input('輸入要分享的內容', '', 500),
        date = input('活動日期', '', 10, 'date');
      const select = el(
        'select',
        'field',
        Object.entries(kinds).map(([k, v]) => {
          const o = el('option', '', v);
          o.value = k;
          return o;
        }),
      );
      select.setAttribute('aria-label', '項目類型');
      if (draft) {
        field.value = draft.body;
        date.value = draft.day;
        select.value = draft.kind;
      }
      date.hidden = select.value !== 'event';
      select.onchange = () => (date.hidden = select.value !== 'event');
      controls.push(
        hint(preview ? '本機示範，內容只對你可見。' : '內容會分享給這位好友。任一方可關閉並清除空間。'),
        select,
        date,
        form(field, preview ? '新增' : '分享', () => {
          if (!field.value.trim()) return toast('請填寫內容');
          if (!date.hidden && !date.value) return toast('請選擇活動日期');
          return act('add', {
            p_kind: select.value,
            p_body: field.value.trim(),
            p_day: date.hidden ? null : date.value,
          });
        }),
        section('共同紀錄', null, snapshot.items.length),
      );
      for (const item of snapshot.items) {
        controls.push(
          div(
            'line entry',
            item.kind === 'todo' &&
              action(item.done ? 'check' : 'clipboard-check', item.done ? '恢復待辦' : '完成待辦', () =>
                act('toggle', { p_item: item.id }),
              ),
            div(
              'grow',
              small([kinds[item.kind], item.mine ? '我' : name(f), item.date].filter(Boolean).join(' · ')),
              el(item.done ? 's' : 'span', '', item.text),
            ),
            item.mine && action('trash-2', '刪除項目', () => act('remove', { p_item: item.id })),
          ),
        );
      }
    }
    if (!preview) {
      controls.push(row('refresh-cw', '重新整理', '核對最新權限與內容', () => space(f)));
      if (snapshot.version) controls.push(button('quiet red', '關閉空間', leave));
    }
    guard.append(...controls);
    sheet(title, guard, back);
    if (draft?.focused) {
      const field = guard.querySelector('input[type=text]');
      field.focus({ preventScroll: true });
      field.setSelectionRange(draft.cursor, draft.cursor);
    }
    if (draft) guard.parentNode.scrollTop = draft.scroll;
  }
  if (preview) return paint({ items: state.spaces[f.id] || [], mine: true, theirs: true });
  try {
    const snapshot = await request('view');
    if (valid() && dialog.open && loading.isConnected) paint(snapshot);
  } catch (e) {
    if (!valid() || !dialog.open || !loading.isConnected) return;
    sheet(
      title,
      [
        hint(e.code === 'MISSING' ? '聯機服務尚未安裝好友空間功能。' : e.message),
        primary('返回好友名片', back),
      ],
      back,
    );
  }
}
// A link only pre-fills the existing lookup. Never submit a request on load.
function invitation(code, received = false) {
  if (!/^[2-9A-HJ-NP-Z]{8}$/.test(code)) return toast('好友碼無效，請重新開啟名片');
  const url = new URL('Social.html', location.href);
  url.hash = 'invite=' + code;
  const value = received ? code : url.href;
  const field = input(received ? '好友碼' : '專屬邀請連結', value, 512);
  field.readOnly = true;
  field.onclick = () => field.select();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast('已複製');
    } catch {
      field.select();
      toast('請長按選取的文字複製');
    }
  };
  sheet(
    received ? '收到好友邀請' : '邀請好友',
    [
      hint(
        received
          ? '只接受認識且信任的人。複製好友碼後，到餘溫 OS 的「聯機好友」核對名片，再決定是否送出申請。'
          : '連結包含你的好友碼，請只傳給認識且信任的人。重設好友碼後舊連結即失效。',
      ),
      field,
      primary(received ? '複製好友碼' : '複製邀請連結', copy, 'copy'),
      received &&
        primary(preview ? '前往餘溫 OS' : '核對名片', () =>
          preview ? go('../index.html') : link('add=' + code),
        ),
      !received && row('contact-round', '管理好友碼', '查看與重設', () => link('friends')),
    ],
    received ? null : addFriend,
  );
}
function addFriend() {
  const field = input('輸入 WARMTH ID 或暱稱'),
    results = div('results');
  const candidates = preview
    ? data.candidates.filter((f) => !find(f.id) && !state.blocked.includes(f.id))
    : [];
  function lookup(q) {
    const list = matches(candidates, q, () => {
      if (results.isConnected && field.value === q) lookup(q);
    });
    results.replaceChildren(
      ...list.map((f) => friendRow(f, () => apply(f))),
      !list.length ? empty('沒有符合的示範名片') : document.createTextNode(''),
    );
  }
  field.oninput = () => lookup(field.value);
  const qr = () =>
    preview
      ? sheet(
          '好友二維碼',
          [
            hint(
              '示範身分沒有可分享的好友碼。從餘溫 OS 登入後，可產生自己的二維碼，並在支援的瀏覽器拍照或選圖辨識。',
            ),
            primary('開啟餘溫', () => go('../index.html')),
          ],
          addFriend,
        )
      : link('qr');
  sheet('添加好友', [
    preview ? [field, results] : row('search', '搜尋好友', '好友碼、餘溫 ID 或完整暱稱', () => link('add')),
    row('scan-line', '掃描 QR Code', '辨識好友的個人名片', qr),
    row('qr-code', '我的二維碼', '分享自己的社交名片', qr),
    row('link-2', '邀請好友', '只與你信任的人分享', () => (preview ? qr() : invitation(data.me.code))),
    row('user-plus', '好友申請', activeRequests().length + ' 則待處理', requests),
    preview
      ? [
          section('推薦好友'),
          candidates
            .filter((f) => !data.requests.some((r) => r.id === f.id))
            .map((f) => friendRow(f, () => apply(f))),
        ]
      : row('orbit', '共同社群', 'ANGEL.NET', () => go('Angel.html')),
  ]);
}
function apply(f) {
  const note = input('驗證訊息'),
    sent = state.outgoing.some((r) => r.to.id === f.id);
  sheet(
    '添加好友',
    [
      div('line', avatar(f), el('b', '', name(f)), small(f.id)),
      hint(f.tags),
      data.requests.some((r) => r.id === f.id)
        ? primary('查看收到的申請', requests)
        : sent
          ? primary('查看已送出申請', requests)
          : form(note, '送出申請', () => {
              state.outgoing.push({ id: f.id, to: f, note: note.value });
              done('已建立本機示範申請');
            }),
    ],
    addFriend,
  );
}
function commonInterests(request) {
  // On a real request only use labels already released for this recipient.
  // Local notes, private tags and contact records never cross this boundary.
  const demo =
    preview && request.from.tags?.split(/\s+/).filter((t) => data.me.tags?.split(/\s+/).includes(t));
  const labels = demo || request.sharedInterests;
  if (!Array.isArray(labels)) return;
  const common = [...new Set(labels.filter((t) => typeof t === 'string' && t.trim()))].slice(0, 4);
  return common.length
    ? div(
        'request-interests',
        small('共同興趣'),
        common.map((t) => tag('#' + t)),
      )
    : null;
}
function requests() {
  async function respond(r, accept) {
    if (preview) {
      state.dismissed.push(r.id);
      if (accept) state.accepted.push(r.id);
    } else {
      await L.respond(r.id, accept);
      if (!valid()) return;
      data.requests = data.requests.filter((x) => x.id !== r.id);
      watch?.now();
      if (accept) await refreshFriends().catch(() => toast('已接受申請，好友名單稍後更新'));
    }
    if (!valid()) return;
    save();
    if (dialog.open && dialog.querySelector('#sheetTitle')?.textContent === '好友申請') requests();
  }
  const incoming = activeRequests(),
    ignored = data.requests.filter((r) => state.ignored.includes(r.id)),
    outgoing = preview ? state.outgoing : data.outgoing;
  sheet('好友申請', [
    section('收到的申請', null, incoming.length),
    incoming.length
      ? incoming.map((r) =>
          div(
            'request',
            div(
              'line',
              avatar(r.from),
              span('copy', el('b', '', r.from.nickname), small(r.note || '想加你為好友')),
              action('flag', '檢舉', () => report(r.from)),
            ),
            commonInterests(r),
            div(
              'line',
              button('quiet', '忽略', () => {
                state.ignored.push(r.id);
                save();
                requests();
              }),
              button('soft', '拒絕', () => respond(r, false)),
              primary('接受', () => respond(r, true)),
            ),
          ),
        )
      : empty('沒有待處理的申請'),
    section('已送出', null, outgoing.length),
    outgoing.length
      ? outgoing.map((r) =>
          div(
            'row',
            avatar(r.to),
            span('copy', r.to.nickname, small(r.status === 'accepted' ? '已接受' : r.note || '等待回覆')),
            (!r.status || r.status === 'pending') &&
              button('soft', '收回', async () => {
                if (preview) state.outgoing = state.outgoing.filter((x) => x.id !== r.id);
                else {
                  await L.cancelRequest(r.id);
                  if (!valid()) return;
                  data.outgoing = data.outgoing.filter((x) => x.id !== r.id);
                  watch?.now();
                }
                save();
                requests();
              }),
          ),
        )
      : empty('沒有送出的申請'),
    ignored.length > 0 && [
      section('此裝置已忽略'),
      ignored.map((r) =>
        row('bell', r.from.nickname, '恢復申請', () => {
          toggle(state.ignored, r.id);
          save();
          requests();
        }),
      ),
    ],
    !preview && row('ban', '聯機申請與封鎖', '管理申請者', () => link('requests')),
  ]);
}
function roomAvatar(r) {
  const peer = find(r.peer?.id || r.id);
  if (peer && r.kind !== '匿名') return avatar(peer, 48);
  if (preview && r.id === 'assistant') return span('room-art', img('../icons/icon-96.png'));
  if (preview && (r.id === 'anime' || r.id === 'create')) return span('room-art scene-' + r.id);
  const glyph = { 群組: 'users-round', 匿名: 'ghost', 'AI 角色': 'bot' }[r.kind] || 'message-circle';
  return tile(glyph);
}
function roomRow(r) {
  return button(
    'row room',
    r.name,
    () => openRoom(r),
    roomAvatar(r),
    span(
      'copy',
      el('b', '', r.name, (r.kind === 'AI 角色' || r.ai) && tag(r.ai ? '含 AI' : 'AI')),
      small(r.text || r.kind),
    ),
    span('end', small(r.time), badge(r.unread)),
  );
}
function groups() {
  const rooms = data.rooms.filter((r) => r.kind === '群組');
  sheet('群組', [
    primary(
      '建立群組',
      () => {
        if (!preview) return link('newgroup');
        const title = input('群組名稱', '', 30);
        choose(
          '建立群組',
          data.friends,
          [],
          (ids) => {
            if (!title.value.trim() || !ids.length) return toast('請填寫名稱並選擇好友');
            const room = {
              id: 'group_' + Date.now(),
              name: title.value.trim(),
              kind: '群組',
              members: ids,
              text: '群組已建立',
              time: '現在',
            };
            state.rooms.push(room);
            save();
            openRoom(room);
          },
          [title],
          groups,
        );
      },
      'plus',
    ),
    rooms.length ? rooms.map(roomRow) : empty('尚未加入群組'),
    row('orbit', '探索社群', 'ANGEL.NET', () => go('Angel.html')),
  ]);
}
// Search only the summaries that are already visible to this account. Keep
// terms in memory and the input mounted while notifications refresh the list.
function messageList() {
  const results = main.querySelector('.conversations');
  if (!results) return;
  const normalize = (s) => (s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const term = normalize(query);
  const list = data.rooms.filter(
    (r) =>
      (filter === '全部' || filter === r.kind) &&
      (!term || [r.name, r.text].some((value) => normalize(value).includes(term))),
  );
  const count = main.querySelector('.room-results');
  count.textContent = term ? '找到 ' + list.length + ' 個對話' : '';
  results.replaceChildren(
    ...(list.length
      ? list.map(roomRow)
      : [empty(term ? '找不到對話，試試其他名稱或關鍵字。' : '目前沒有這類消息')]),
  );
  if (!term) {
    if (!preview && filter === 'AI 角色')
      results.append(row('bot', '角色對話', '前往餘溫聊天', () => go('Main.dc.html')));
    if (filter === '匿名') results.append(row('ghost', '匿名交流', 'WARMTH ECHO', echo));
    if (!list.length && filter === '群組')
      results.append(row('users-round', '我的群組', '查看或建立群組', groups));
    if (!list.length && ['好友', '全部'].includes(filter))
      results.append(row('users', '前往好友', '從名片開啟對話', () => select('好友')));
  }
}
function messages() {
  if (main.querySelector('.conversations')) return messageList();
  const tabs = div('tabs');
  const choices = ['全部', '好友', '群組', 'AI 角色', '匿名'];
  const options = choices.map((t) =>
    button('', t, () => {
      filter = t;
      update();
    }),
  );
  function update() {
    options.forEach((b, i) => {
      const selected = filter === choices[i];
      b.classList.toggle('selected', selected);
      b.setAttribute('aria-pressed', String(selected));
    });
    messageList();
  }
  tabs.append(...options);
  tabs.dataset.wkCapsule = 'social-filters';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', '消息分類');
  const count = small('');
  count.className = 'room-results';
  count.setAttribute('role', 'status');
  main.replaceChildren(
    header('消息', action('users', '群組', groups), action('user-plus', '添加好友', addFriend)),
    searchBox('搜尋對話名稱或最新消息', messageList),
    tabs,
    count,
    div('panel conversations'),
  );
  update();
}
async function chatWith(f) {
  if (!preview) {
    if (f.kind === 'AI 角色') {
      W.conversationIntent.send(f.conversation);
      return go('Main.dc.html');
    }
    const room = f.room || (await L.direct(f.id));
    if (valid()) link('room=' + room);
    return;
  }
  if (state.notes[f.id]?.messages === false) return toast('請先在互動權限開啟私訊');
  let room = data.rooms.find((r) => r.id === f.id);
  if (!room) {
    room = { id: f.id, name: name(f), kind: f.kind, text: '', time: '' };
    state.rooms.unshift(room);
  }
  openRoom(room);
}
// Link owns the live chat and file picker. Guest rooms never send or fetch
// messages. Their notice and text documents stay in the local demo.
function sampleGroup(room, draft) {
  if (!preview || room.kind !== '群組') return;
  const details = ((state.localGroups ??= {})[room.id] ??= { notice: room.notice || '', docs: [] });
  const members = [data.me, ...(room.members || []).map(find).filter(Boolean)];
  const again = () => sampleGroup(room, draft);
  const cover = div(
    'sample-cover ' + (room.id === 'create' ? 'create' : 'anime'),
    div('', el('h2', '', room.name), small('本機示範 · ' + members.length + ' 位成員')),
  );
  function textField(label, initial = '', max = 2000) {
    const box = el('textarea', 'field');
    box.placeholder = label;
    box.setAttribute('aria-label', label);
    box.value = initial;
    box.maxLength = max;
    return box;
  }
  function notice() {
    const editor = textField('公告內容', details.notice, 500);
    sheet(
      '群公告',
      [
        editor,
        primary(
          '儲存公告',
          () => {
            details.notice = editor.value.trim();
            save();
            again();
          },
          'check',
        ),
      ],
      again,
    );
  }
  function documentSheet(doc) {
    const title = input('文件名稱', doc?.name, 48);
    const editor = textField('文件內容', doc?.text);
    sheet(
      doc ? '編輯文件' : '新增文字文件',
      [
        title,
        editor,
        primary(
          '儲存文件',
          () => {
            if (!title.value.trim() || !editor.value.trim()) return toast('請填寫文件名稱和內容');
            const record = { name: title.value.trim(), text: editor.value.trim() };
            if (doc) Object.assign(doc, record);
            else details.docs.unshift(record);
            save();
            again();
          },
          'check',
        ),
        doc &&
          button('quiet danger', '移除文件', () =>
            ask('移除文件', '將從本機示範移除「' + doc.name + '」。', '確認移除', () => {
              details.docs = details.docs.filter((item) => item !== doc);
              save();
              again();
            }),
          ),
      ],
      again,
    );
  }
  sheet(
    '群組主頁',
    [
      cover,
      button(
        'row notice-summary',
        '群公告',
        notice,
        tile('bell'),
        span('copy', el('b', '', '群公告'), small(details.notice || '新增一則公告')),
        icon('chevron-right', 17),
      ),
      section('成員', null, members.length),
      div(
        'sample-members',
        members.map((person) =>
          button(
            'sample-member',
            name(person),
            () => {
              if (person === data.me) {
                close();
                select('我的');
              } else profile(person);
            },
            avatar(person, 40),
            small(name(person)),
          ),
        ),
      ),
      section(
        '共享文件',
        action('plus', '新增文字文件', () => documentSheet()),
        details.docs.length,
      ),
      details.docs.length
        ? details.docs.map((doc) => row('notebook-pen', doc.name, doc.text, () => documentSheet(doc)))
        : row('notebook-pen', '建立第一份文件', '僅保存在此裝置', () => documentSheet()),
    ],
    () => openRoom(room, draft),
  );
}

function openRoom(r, draft = '') {
  if (!preview) return link('room=' + r.id);
  if (r.kind === '匿名') {
    if (!state.read.includes(r.id)) state.read.push(r.id);
    save();
    return echoContact(find(r.id));
  }
  if (!state.read.includes(r.id)) state.read.push(r.id);
  const thread = (state.threads[r.id] ??= []),
    original = [...base.rooms, ...state.rooms].find((v) => v.id === r.id);
  const field = input('輸入訊息', draft, 600);
  const isGroup = r.kind === '群組';
  const tools = div('composer-quick');
  const emojis = div(
    'quick-face',
    ['🌙', '🐈', '🌷', '🎧', '☁️', '✨', '💙', '👍'].map((face) =>
      button('', face, () => {
        if (field.value.length + face.length <= field.maxLength)
          field.setRangeText(face, field.selectionStart, field.selectionEnd, 'end');
        counter();
        field.focus();
      }),
    ),
  );
  emojis.hidden = true;
  const picker = action('flower-2', '表情', () => {
    emojis.hidden = !emojis.hidden;
    picker.setAttribute('aria-expanded', !emojis.hidden);
  });
  picker.setAttribute('aria-expanded', 'false');
  const chat = div(
    'chat',
    original?.text &&
      div(
        'incoming',
        span('room', roomAvatar(original)),
        div('', small(original.time), div('bubble', original.text)),
      ),
    thread.map((m, i) =>
      div(
        'own',
        div('bubble', m.text),
        button(
          'quiet',
          '撤回',
          () => {
            thread.splice(i, 1);
            save();
            openRoom(r, field.value);
          },
          m.time + ' · 撤回',
        ),
      ),
    ),
  );
  const pending = form(field, '發送', () => {
    if (!field.value.trim()) return;
    thread.push({
      text: field.value.trim(),
      at: Date.now(),
      time: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }),
    });
    save();
    openRoom(r);
    dialog.querySelector('[placeholder="輸入訊息"]')?.focus();
  });
  chat.setAttribute('role', 'log');
  const count = small('');
  const counter = () => (count.textContent = field.value.length >= 500 ? field.value.length + '/600' : '');
  counter();
  field.oninput = counter;
  tools.append(
    picker,
    isGroup && button('quiet', '群組主頁', () => sampleGroup(r, field.value), icon('users', 17), '群組主頁'),
    span('grow'),
    count,
    small('本機示範 · 不會送出'),
  );
  save();
  sheet(r.name + (r.kind === 'AI 角色' ? ' · AI' : ''), [
    chat,
    tools,
    state.notes[r.id]?.messages === false ? hint('已限制私訊。') : [emojis, pending],
  ]);
  chat.scrollTop = chat.scrollHeight;
}
function echoContact(f) {
  if (!f) return echo();
  const message = [
    '今天收到一個好消息，想把這份好運分給你。',
    '有沒有喜歡的動畫想推薦？',
    '最近在學著畫星空。',
    '秋天的第一片落葉，送給你。',
    '你最喜歡哪一本書？',
  ][Number(f.id.slice(-1))];
  sheet(
    '匿名名片',
    [
      div('profile', avatar(f, 66), el('h2', '', f.nickname), small('獨立臨時身分')),
      div('letter', small('匿名信箱 · 範例留言'), el('p', '', message)),
      hint('這是本機範例。登入後可與雙向好友匿名交流。'),
      row('flag', '檢舉', '', () => report(f)),
      row('ban', '封鎖', '', () => remove(f, true)),
      row('log-out', '結束交流', '', () => remove(f, false)),
    ],
    echo,
  );
}
async function refreshEchoInvites() {
  if (preview || !valid() || L.hidden()) return;
  const version = ++inviteGeneration;
  try {
    const result = await L.rpc('echo', { p_action: 'status' });
    if (!valid() || version !== inviteGeneration || !Array.isArray(result?.invites)) return;
    const next = result.invites;
    if (next.join(',') === echoInvites.join(',')) return;
    echoInvites = next;
    if (tab === '好友' && !query) showFriends();
  } catch {
    /* Invitation hints never interrupt the ordinary friend list. */
  }
}
async function privateChat(f, incoming = false, plan = null) {
  if (!valid() || preview || L.hidden()) return;
  const host = div('echo', hint('正在開啟安全連線…'));
  sheet(f ? '加密私聊' : 'WARMTH ECHO', [host]);
  const version = echoGeneration;
  try {
    const { mountEcho } = await import('./echo.mjs');
    if (!valid() || version !== echoGeneration || !host.isConnected || !dialog.open || L.hidden()) return;
    echoDispose = mountEcho({
      host,
      L,
      valid,
      friend: f ? { id: f.id, name: name(f) } : null,
      incoming,
      exit: close,
      bottles: localBottles,
      refresh: refreshEchoInvites,
      plan,
      addContact: (code) => invitation(code, true),
      addFriend,
    });
  } catch {
    if (valid() && version === echoGeneration && host.isConnected)
      host.replaceChildren(
        hint('無法開啟加密服務。請檢查網路再試。'),
        primary('重試', () => privateChat(f, incoming, plan)),
      );
  }
}
function echo() {
  if (!preview) return privateChat();
  localBottles();
}
function localBottles() {
  const field = input('寫下一段心情，不要留下個人資訊', '', 200);
  const topics = el(
    'select',
    'field',
    ['心情', '動漫', '遊戲', '語言', '創作'].map((t) => el('option', '', t)),
  );
  topics.setAttribute('aria-label', '主題');
  sheet('WARMTH ECHO', [
    div('profile', tile('ghost'), el('h2', '', '匿名交流'), small('臨時身分 · ' + echoName)),
    preview &&
      row('lock-keyhole', '登入使用真人配對', '先和雙向好友體驗端對端加密文字交流', () =>
        go('../index.html'),
      ),
    !preview && row('ghost', '返回匿名交流', '依帳號權限進行加密配對', echo),
    hint('漂流瓶只保留在這台裝置，重新整理即清除，不會配對或傳送給他人。'),
    topics,
    form(field, '投遞漂流瓶', () => {
      if (!field.value.trim()) return;
      if (/(https?:|www\.|[0-9]{6}|@)/i.test(field.value)) return toast('請勿在漂流瓶中留下連結或聯絡方式');
      bottles.unshift({ topic: topics.value, text: field.value.trim() });
      localBottles();
    }),
    bottles.map((b, i) =>
      div(
        'line',
        tag(b.topic),
        span('grow', b.text),
        action('trash-2', '收回漂流瓶', () => {
          bottles.splice(i, 1);
          localBottles();
        }),
      ),
    ),
    preview && [section('匿名聯絡人'), data.anon.map((f) => friendRow(f))],
  ]);
}
const bottles = [],
  echoName = '星砂 ' + Math.floor(1000 + Math.random() * 9000);
function radio() {
  sheet('深夜電台', [
    img('social/radio.svg'),
    hint('到 ANGEL FM 製作節目，或在聯機群組裡一起收聽。語音功能依帳號權限開放。'),
    primary('開啟 ANGEL FM', () => go('Air.html'), 'radio'),
    row('users', '我的群組', '群聊與語音通話', groups),
  ]);
}
function banner() {
  return button(
    'radio',
    '深夜電台',
    radio,
    span('line', icon('audio-lines', 17), '語音房間'),
    el('strong', '', '深夜電台'),
    span('listen', icon('headphones', 15), '前往收聽', icon('chevron-right', 14)),
  );
}
function postCard(p) {
  const f = find(p.user),
    liked = state.liked.includes(p.id),
    getComments = () => [...p.comments, ...(state.comments[p.id] || [])];
  function details() {
    const field = input('寫下留言', '', 200),
      comments = getComments();
    sheet('動態詳情', [
      hint(p.text),
      p.image && img('art/themes/' + p.image + '-w.webp', '天空與山景'),
      section('留言', null, comments.length),
      comments.map((c) => el('p', 'comment', c)),
      form(field, '留言', () => {
        if (!field.value.trim()) return;
        (state.comments[p.id] ??= []).push(field.value.trim());
        save();
        details();
      }),
    ]);
  }
  return el(
    'article',
    'post',
    button(
      'line',
      name(f),
      () => (f === data.me ? select('我的') : profile(f)),
      avatar(f, 38),
      span('copy', el('b', '', name(f)), small(p.time)),
    ),
    el('p', '', p.text),
    p.image && button('photo', '查看圖片', details, img('art/themes/' + p.image + '-w.webp', '天空與山景')),
    div(
      'postActions',
      button(
        'quiet' + (liked ? ' red liked' : ''),
        liked ? '收回喜歡' : '喜歡',
        () => {
          toggle(state.liked, p.id);
          save();
        },
        icon('heart', 17),
        p.likes + Number(liked),
      ),
      button('quiet commentButton', '留言', details, icon('message-circle', 17), getComments().length),
      f === data.me &&
        action('trash-2', '刪除動態', () =>
          ask('刪除動態', '確定刪除這則本機動態？', '刪除', () => {
            state.posts = state.posts.filter((x) => x.id !== p.id);
            done();
          }),
        ),
    ),
  );
}
function renderRail() {
  if (tab === 'ANGEL.NET') return;
  const recent = preview && tab !== '動態';
  rail.replaceChildren(
    ...(tab === '探索' ? [] : [banner()]),
    div(
      'panel updates',
      section(
        recent ? '好友動態' : '社交空間',
        recent ? button('quiet', '所有動態', () => select('動態'), '全部', icon('chevron-right', 14)) : null,
      ),
      recent
        ? data.posts.length
          ? data.posts.slice(0, 2).map(postCard)
          : empty('還沒有新動態')
        : [
            row('user-plus', '好友申請', activeRequests().length + ' 則待處理', requests),
            row('star', '特別關注', state.stars.filter(find).length + ' 人', manageStars),
            row('folder', '管理分組', state.groups.length + ' 個自訂分組', manageGroups),
            !preview && row('cloud', '跨裝置同步', '分組與特別關注', directory),
          ],
    ),
  );
}
function appRows() {
  return apps.map(([i, title, path]) => row(i, title, '', () => go(path)));
}
function discover() {
  main.replaceChildren(
    header('探索', action('user-plus', '添加好友', addFriend)),
    button(
      'journey',
      'ANGEL.NET',
      () => openStars(),
      span('line', icon('orbit', 18), 'ANGEL.NET'),
      el('strong', '', '遇見同頻的星友'),
      span('listen', '探索星球', icon('chevron-right', 14)),
    ),
    section('社群與興趣'),
    div(
      'panel',
      row('ghost', '匿名交流', preview ? 'WARMTH ECHO · 本機體驗' : 'WARMTH ECHO · 加密配對', echo),
      row('users', '群組', '查看群聊與建立群組', groups),
      row('tags', '你的興趣', '選擇標籤與配對偏好', () => openStars('interests')),
      row('sparkles', 'AI 角色社群', '角色動態、社團與作品', () => go('Angel.html')),
      row('radio', '深夜電台', '收聽 ANGEL FM 與語音房間', radio),
    ),
    section('餘溫應用'),
    div(
      'panel',
      appRows().slice(1),
      row('bot', 'AI 角色', '餘溫聊天', () => go('Main.dc.html')),
    ),
  );
}
function feed() {
  const field = input('分享生活中的片刻', '', 300);
  main.replaceChildren(
    header('動態'),
    div(
      'feed',
      div(
        'panel editor',
        form(field, '發布', () => {
          if (!field.value.trim()) return;
          state.posts.unshift({
            id: 'post_' + Date.now(),
            user: data.me.id,
            time: '剛剛',
            text: field.value.trim(),
            likes: 0,
            comments: [],
          });
          save();
        }),
        small('僅發布到此裝置的示範動態'),
      ),
      div('panel updates', data.posts.map(postCard)),
    ),
  );
}
function mine() {
  main.replaceChildren(
    header('我的', action('settings', '設定', settings)),
    div(
      'panel profile',
      avatar(data.me, 84, true),
      el('h2', '', data.me.nickname),
      small('WARMTH ID · ' + data.me.id),
      button('soft', '我的狀態', statusSheet, data.me.status || '隱身', icon('chevron-down', 16)),
      div(
        'tags',
        tag(data.friends.length + ' 好友'),
        tag(data.agents.length + ' AI 角色'),
        tag(state.groups.length + ' 分組'),
      ),
    ),
    section('名片與隱私'),
    div(
      'panel',
      row('pencil', '編輯名片', '', editMe),
      row('tags', '我的興趣', 'ANGEL.NET · 靈魂檔案', () => openStars('interests')),
      row('user-plus', '好友申請', '', requests),
      row('shield-check', '隱私與在線狀態', '', statusSheet),
      row('ban', '封鎖名單', '', blocks),
      row('info', preview ? '關於本機示範' : '關於聯機服務', '', about),
    ),
  );
}
async function directory() {
  const title = '跨裝置同步';
  const progress = hint('正在讀取雲端版本…');
  sheet(title, progress, settings);
  try {
    const remote = await L.rpc('social_directory');
    if (!valid() || !dialog.open || !progress.isConnected) return;
    const local = {
      stars: state.stars.filter(find),
      groups: state.groups.map((g) => ({ name: g.name, ids: g.ids.filter(find) })),
    };
    const summary = (d) => d.groups.length + ' 個分組 · ' + d.stars.length + ' 位特別關注';
    const cloud = remote.version && new Date(remote.updatedAt).toLocaleString('zh-TW');
    const change = (action, label, detail) =>
      ask(title, detail, label, async () => {
        const params = { p_action: action, p_version: remote.version };
        if (action === 'save') Object.assign(params, { p_groups: local.groups, p_stars: local.stars });
        const result = await L.rpc('social_directory', params);
        if (!valid()) return;
        if (action === 'view') {
          if (!result.version || result.version !== remote.version)
            return toast('雲端版本已變更，請重新核對');
          const preserved = new Map(state.groups.map((g) => [g.name, groupStyle(g)]));
          state.groups = result.groups.map((g) => ({ ...g, ...preserved.get(g.name) }));
          state.stars = result.stars;
        }
        done(
          action === 'view' ? '已載入分組與特別關注' : action === 'clear' ? '已清除雲端副本' : '已儲存到雲端',
        );
      });
    sheet(
      title,
      [
        hint(
          '手動同步至聯機帳號。只傳送分組名稱、成員與特別關注，不含私人筆記、匿名資料或訊息。此帳號的其他身分也能載入。',
        ),
        section('此裝置'),
        small(summary(local)),
        section('雲端副本'),
        small(cloud ? summary(remote) + ' · ' + cloud : '沒有雲端副本'),
        row('upload', '上傳目前設定', '以此裝置的設定取代雲端副本', () =>
          change('save', '確認上傳', '用此裝置的分組與特別關注覆寫聯機帳號的雲端副本？'),
        ),
        cloud &&
          row('cloud', '載入雲端設定', '取代此裝置的分組與特別關注', () =>
            change('view', '確認載入', '未上傳的分組與特別關注將被取代。'),
          ),
        cloud &&
          row('trash-2', '清除雲端副本', '保留此裝置的設定', () =>
            change('clear', '確認清除', '移除聯機帳號的雲端分組與特別關注？'),
          ),
      ],
      settings,
    );
  } catch (e) {
    if (valid() && dialog.open && progress.isConnected)
      sheet(title, hint(e.code === 'MISSING' ? '此伺服器尚未安裝分組同步功能。' : e.message), settings);
  }
}
function settings() {
  sheet('設定', [
    row('circle-user-round', '我的名片', data.me.nickname, () => select('我的')),
    row('bell', '隱私與在線狀態', data.me.status || '隱身', statusSheet),
    row('star', '特別關注', '', manageStars),
    row('folder', '管理好友分組', '', manageGroups),
    !preview && row('cloud', '跨裝置同步', '分組與特別關注', directory),
    row('ban', '封鎖名單', '', blocks),
    row('info', preview ? '本機示範' : '聯機服務', 'WARMTH SOCIAL', about),
    preview &&
      row('refresh-cw', '重設示範資料', '清除這個身分的本機示範紀錄', () =>
        ask('重設示範資料', '移除所有示範編輯、動態與對話？', '確認重設', () => {
          localStorage.removeItem(storageKey);
          location.reload();
        }),
      ),
  ]);
}
function about() {
  sheet('WARMTH SOCIAL', [
    hint(
      preview
        ? '本機示範中的人物、申請、消息和動態均為範例。變更只保存在這個瀏覽器。請從餘溫 OS 登入雲端帳號，以使用聯機好友。'
        : '使用現有聯機好友服務。特別關注、自訂分組及私人筆記保存在此裝置。匿名文字預設只限雙向好友，語音和陌生配對需要有效的年齡與互動權限。只有標示端對端加密的會話採用加密私聊。',
    ),
    preview && base.reason && hint(base.reason),
    primary(preview ? '前往餘溫 OS' : '開啟聯機好友', () =>
      preview ? go('../index.html') : link('friends'),
    ),
  ]);
}
function editMe() {
  if (!preview) return link('profile');
  const field = input('暱稱', data.me.nickname, 24);
  sheet('編輯名片', [
    form(field, '儲存', () => {
      if (field.value.trim()) {
        state.nickname = field.value.trim();
        done('已更新名片');
      }
    }),
  ]);
}
function blocks() {
  if (!preview) return link('blocks');
  sheet(
    '封鎖名單',
    state.blocked.length
      ? state.blocked.map((id) =>
          row(
            'ban',
            [...base.friends, ...base.anon, ...base.candidates].find((f) => f.id === id)?.nickname || id,
            '解除封鎖，不會恢復好友關係',
            () => {
              toggle(state.blocked, id);
              save();
              blocks();
            },
          ),
        )
      : empty('尚未封鎖任何人'),
  );
}
function schedule() {
  clearTimeout(expiry);
  if (!preview || !state.until) return;
  expiry = setTimeout(
    () => {
      state.status = '在線';
      state.until = null;
      save();
    },
    Math.max(0, state.until - Date.now()),
  );
}
function currentStatus() {
  if (data.protected || data.presence === '隱身') return '隱身';
  if (data.custom && Date.parse(data.custom.until) > Date.now()) return data.custom.label;
  return data.presence;
}
async function roster(params = {}, strict = false) {
  if (preview || rosterMissing || !valid()) return;
  const sequence = ++rosterVersion;
  try {
    const response = await L.rpc('social_roster', params);
    if (!valid()) return;
    if (sequence !== rosterVersion) {
      if (strict) await roster();
      return;
    }
    const changed =
      JSON.stringify([data.statuses, data.pending, data.custom]) !==
      JSON.stringify([response.statuses, response.pending, response.mine]);
    data.statuses = response.statuses;
    data.pending = response.pending;
    data.custom = response.mine;
    data.me.status = currentStatus();
    for (const f of data.friends) f.status = data.statuses[f.id];
    return changed;
  } catch (e) {
    if (!valid()) return;
    if (sequence !== rosterVersion) {
      if (strict) throw e;
      return;
    }
    if (e.code === 'MISSING') rosterMissing = true;
    data.custom = null;
    data.pending = [];
    data.statuses = {};
    data.me.status = currentStatus();
    for (const f of data.friends) delete f.status;
    if (strict) throw e;
    return true;
  }
}
function liveStatus() {
  if (data.protected || rosterMissing) return link('privacy');
  const selected = data.custom?.viewers || [];
  const field = input('自訂狀態', data.custom?.label || '', 22);
  const minutes = el(
    'select',
    'field',
    ['30 分鐘', '1 小時', '4 小時', '8 小時'].map((t) => el('option', '', t)),
  );
  minutes.setAttribute('aria-label', '持續時間');
  const share = () => {
    if (!field.value.trim()) return toast('請先選取或輸入狀態');
    const args = {
      p_action: 'set',
      p_label: field.value.trim(),
      p_minutes: [30, 60, 240, 480][minutes.selectedIndex],
    };
    choose(
      '分享給指定好友',
      data.friends,
      selected,
      async (ids) => {
        if (!ids.length) return toast('請選取要分享的好友');
        await roster({ ...args, p_viewers: ids }, true);
        if (valid()) {
          close();
          render();
          toast('已分享狀態');
        }
      },
      [hint('只向所選好友顯示「' + args.p_label + '」。到期後回復原本的在線狀態。')],
      liveStatus,
    );
  };
  sheet('我的狀態', [
    row('shield-check', '隱私與在線狀態', data.presence || '隱身', () => link('privacy')),
    data.presence === '隱身'
      ? hint('隱身期間不會公開狀態。')
      : [
          hint('只在在線期間向指定好友顯示自訂文字，不讀取其他應用。'),
          data.custom && [
            small(
              '分享給 ' + selected.length + ' 人，至 ' + new Date(data.custom.until).toLocaleString('zh-TW'),
            ),
            button('quiet red', '停止分享', async () => {
              await roster({ p_action: 'clear' }, true);
              if (valid()) {
                close();
                render();
              }
            }),
          ],
          div(
            'options',
            ['離開', '勿擾', '學習中', '遊戲中', '聽音樂', '工作中', '休息中'].map((t) =>
              button('soft', t, () => {
                field.value = t;
              }),
            ),
          ),
          field,
          minutes,
          primary('選擇可見好友', share),
        ],
  ]);
}
function observe(visible) {
  clearInterval(rosterTimer);
  rosterOff?.();
  rosterOff = null;
  if (!visible || !valid()) {
    ++rosterVersion;
    watch?.stop();
    watch = null;
    liveFeed.pause();
    ++inviteGeneration;
    starsApp?.pause();
    if (dialog.querySelector('.space, .echo')) close();
    return;
  }
  starsApp?.resume();
  if (tab === '動態') liveFeed.show();
  watch ??= L.watchList(sync, () => toast('訊息同步中斷，稍後將重試'));
  const update = async () => {
    if (!valid() || L.hidden()) return;
    void refreshEchoInvites();
    starsApp?.checkInvites(false);
    await L.rpc('status').catch(() => {});
    if (!valid() || L.hidden()) return;
    dialog.querySelector('.space')?.revalidate?.();
    if (tab === '動態') liveFeed.update();
    const changed = await roster();
    if (changed && valid()) {
      navigation();
      if (tab === '好友' && !query) showFriends();
      if (tab === '我的') mine();
    }
  };
  rosterTimer = setInterval(update, 30000);
  rosterOff = L.listen((topic) => {
    if (!valid() || L.hidden()) return;
    if (topic === 'echo-invite' || topic === 'sync') void refreshEchoInvites();
    if (topic === 'star-meet' || topic === 'sync') starsApp?.checkInvites();
    if (topic === 'social-feed' || topic === 'list' || topic === 'sync') liveFeed.update();
    if (topic === 'social' || topic === 'list' || topic === 'sync') {
      dialog.querySelector('.space')?.revalidate?.();
      roster().then((changed) => {
        if (changed && valid() && tab === '好友' && !query) showFriends();
      });
    }
  });
  L.rpc('status').catch(() => {});
  void refreshEchoInvites();
  refreshExtras();
}
function statusSheet() {
  if (!preview) return liveStatus();
  const items = [
    '在線',
    '離開',
    '忙碌',
    '勿擾',
    '隱身',
    '離線',
    '學習中',
    '遊戲中',
    '聽音樂',
    '工作中',
    '休息中',
  ];
  const select = el(
    'select',
    'field',
    ['持續顯示', '30 分鐘', '1 小時', '4 小時', '8 小時'].map((t) => el('option', '', t)),
  );
  select.setAttribute('aria-label', '持續時間');
  function set(t) {
    const n = [0, 30, 60, 240, 480][select.selectedIndex];
    state.status = t;
    state.until = n ? Date.now() + n * 60000 : null;
    schedule();
    done('已更新本機狀態');
  }
  const field = input('自訂狀態', '', 22);
  sheet('我的狀態', [
    hint('示範狀態只在本機顯示，不讀取其他應用。限時狀態結束後恢復在線。'),
    select,
    div(
      'options',
      items.map((t) => button('soft' + (state.status === t ? ' selected' : ''), t, () => set(t))),
    ),
    form(field, '設定', () => {
      if (field.value.trim()) set(field.value.trim());
    }),
  ]);
}
async function refreshFriends() {
  const id = ++refreshId,
    rows = await L.friends();
  if (!valid() || id !== refreshId) return;
  data.friends = rows.map((f) => ({ ...f, kind: '好友', status: data.statuses?.[f.id] }));
}
async function refreshExtras() {
  const jobs = [
    refreshFriends(),
    roster(),
    L.rpc('privacy').then((p) => {
      if (valid()) {
        data.protected = p.protected || L.protectedMode();
        data.presence = data.protected ? '隱身' : { online: '在線', busy: '忙碌' }[p.presence] || '隱身';
        data.me.status = currentStatus();
      }
    }),
  ];
  if (resumeCount++ > 0)
    jobs.push(
      L.ready(true).then((g) => {
        if (!valid()) return;
        if (g.state !== 'ok' || g.me?.id !== data.me.id) {
          retire();
          return;
        }
        data.me = { ...g.me, status: currentStatus() };
      }),
    );
  if (W.live)
    jobs.push(
      Promise.all([W.api('/api/characters'), W.api('/api/conversations')]).then(([people, conversations]) => {
        if (!valid()) return;
        const byId = new Map(people.map((c) => [c.id, c]));
        data.agents = conversations.flatMap((c) => {
          const p = c.type === 'direct' && c.members?.length === 1 && byId.get(c.members[0]);
          if (!p || p.data?.rel?.hidden || p.data?.rel?.unfriend) return [];
          return [{ id: 'ai_' + c.id, nickname: p.name, kind: 'AI 角色', conversation: c.id }];
        });
      }),
    );
  const results = await Promise.allSettled(jobs);
  if (!valid()) return retire();
  render();
  if (results.some((r) => r.status === 'rejected')) toast('部分聯絡資料未能同步，請重新整理。');
}
function sync({ rooms, requests }) {
  if (!valid()) return retire();
  const previousUnread = unread();
  const incoming = new Set((requests.incoming || []).map((r) => r.id));
  const changes = data.requests.some((r) => !incoming.has(r.id)) || incoming.size !== data.requests.length;
  const changed =
    changes ||
    rooms.some(
      (r) =>
        r.peer && typeof r.peer.friend === 'boolean' && r.peer.friend !== !!contact(data.friends, r.peer.id),
    );
  data.requests = requests.incoming || [];
  data.outgoing = requests.outgoing || [];
  data.rooms = rooms.map((r) => ({
    ...r,
    kind: r.kind === 'group' ? '群組' : '好友',
    name: r.peer?.remark || r.peer?.nickname || r.name || '聯機好友',
    text: (r.last?.kind === 'bot' ? 'AI · ' : '') + (r.last?.text || ''),
    time: r.at ? new Date(r.at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }) : '',
  }));
  if (changed) refreshFriends().then(render, () => toast('好友同步暫時中斷'));
  if (previousUnread !== unread()) navigation();
  if (tab === '消息') messages();
  if (tab === 'ANGEL.NET') starsApp?.conversations();
  if (changes && tab === '好友' && !query) showFriends();
}
// Standalone visits can precede the first OS worker installation. Ask only
// for this origin's fixed public UI, never a profile or an API response.
function prepareStarDemo() {
  if (window.top !== window || location.hash !== '#angel' || !('serviceWorker' in navigator)) return;
  const warm = async () => {
    if (navigator.onLine === false || navigator.connection?.saveData) return;
    try {
      const sw = navigator.serviceWorker;
      if (!sw.controller && !(await sw.register('../sw.js'))) return;
      const registration = await sw.ready;
      registration.active?.postMessage({ type: 'yw-warm-social' });
    } catch {
      /* The demo remains available online without persistent storage. */
    }
  };
  window.addEventListener('online', warm);
  try {
    navigator.serviceWorker?.addEventListener('controllerchange', warm);
  } catch {
    return;
  }
  void warm();
}
pullRefresh(
  workspace,
  () =>
    Boolean(
      data &&
      valid() &&
      !dialog.open &&
      !query &&
      (starsApp ? starsApp.canRefresh() : ['好友', '消息', '探索', '動態', '我的'].includes(tab)) &&
      ![...main.querySelectorAll('input[type=search],input[type=text],textarea')].some(
        (n) => n.value || n === document.activeElement,
      ),
    ),
  async () => {
    if (starsApp) return starsApp.refresh();
    if (preview) return render();
    watch?.now();
    if (tab === '動態') liveFeed?.update();
    return refreshExtras();
  },
);
async function boot() {
  const gate = await L.ready();
  if (!valid()) return retire();
  preview = gate.state !== 'ok';
  if (!preview) {
    current = L.loginGuard();
    await L.protect();
    if (!valid()) return retire();
  }
  if (preview && session && W.live && window.top.YowenID?.mode === 'supabase') throw Error(gate.msg);
  storageKey = 'warmth.local.social.v1.' + (preview ? 'preview.' : 'link.') + (session || owner || 'guest');
  const starRetry = takeStarRetry();
  if (starRetry || location.hash === '#angel') tab = 'ANGEL.NET';
  state = initial(preview);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) Object.assign(state, saved);
  } catch {
    toast('無法讀取本機偏好');
  }
  if (preview) {
    prepareStarDemo();
    base = example();
    base.reason = gate.msg;
    data = project(base, state);
    if (state.until && state.until <= Date.now()) {
      state.until = null;
      state.status = '在線';
    }
    schedule();
    render();
  } else {
    data = {
      me: { ...gate.me },
      presence: '隱身',
      pending: [],
      friends: [],
      agents: [],
      rooms: [],
      requests: [],
      outgoing: [],
      anon: [],
    };
    liveFeed = createFeed({
      main,
      header,
      valid,
      find,
      me: () => data.me,
      friends: () => data.friends,
      profile,
      avatar,
      choose,
      sheet,
      close,
      ask,
      go,
      report,
    });
    render();
    W.onVisibility(observe);
  }
  const openEntry = () => {
    if (location.hash === '#angel') void openStars();
  };
  window.addEventListener('hashchange', openEntry);
  if (starRetry) void openStars(starRetry);
  else openEntry();
  const incoming = /^#invite=([2-9A-HJ-NP-Z]{8})$/.exec(location.hash);
  if (incoming) {
    history.replaceState(null, '', location.pathname + location.search);
    invitation(incoming[1], true);
  }
}
boot().catch((error) => {
  if (!valid()) return retire();
  main.replaceChildren(
    hint(error.message || '無法載入好友中心'),
    primary('重試', () => location.reload()),
  );
});
