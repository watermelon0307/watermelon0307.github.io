import { el, div, span, small, icon, button, input, primary, row, action, toast } from '../ui.mjs';
import { topicLabel } from './topics.mjs';
import { goals, methods, styles, planets, titleOf } from './catalog.mjs';
import {
  field,
  note,
  card,
  bar,
  tag,
  soft,
  quiet,
  stamp,
  selected,
  segments,
  drop,
  portrait,
  profilePicture,
  profileClass,
  simpleTags,
  empty,
  secured,
  askAuth,
  fmtDate,
} from './ui.mjs';

const abuse = [
  ['harassment', '騷擾或不當要求'],
  ['contact', '索取聯絡方式'],
  ['minor', '兒少安全疑慮'],
  ['spam', '詐騙或垃圾訊息'],
  ['threat', '威脅或恐嚇'],
];
export function profileActions(ctx, source, id, after) {
  const { api, sheet, close, valid, preview } = ctx;
  async function flag(reason) {
    await api.planet(reason ? 'report' : 'block', { id, data: { source, reason } });
    if (!valid()) return;
    close();
    toast(preview ? '已在本機隱藏示範內容' : reason ? '已檢舉並封鎖' : '已封鎖這位成員');
    if (after) after();
    else ctx.replace('home');
  }
  sheet(preview ? '隱藏示範內容' : '檢舉與封鎖', [
    div(
      'st-content',
      note(
        preview
          ? '僅移除此裝置上的示範內容。'
          : '封鎖會停止聯絡、隱藏彼此的星球內容，並避免再次配對。選擇原因將同時把內容識別碼及原因交給管理方。',
      ),
      !preview && abuse.map(([code, label]) => soft(label, () => flag(code), 'flag')),
      soft(preview ? '隱藏示範' : '只封鎖', () => flag(null), 'ban'),
    ),
  ]);
}
export function invite(ctx, source, id) {
  const { api, sheet, close, valid } = ctx;
  if (!askAuth(ctx, '匿名交流邀請')) return;
  sheet('發送交流邀請', [
    div(
      'st-content',
      note(
        '對方只會看到來源類型，沒有你的主帳號或私訊。邀請保留 7 天，雙方都同意後可在消息裡開啟限時加密會話。',
      ),
      primary(
        '確認邀請',
        async () => {
          await api.planet('invite', { id, data: { source } });
          if (!valid()) return;
          close();
          ctx.open('inbox');
          toast('已更新邀請狀態');
        },
        'message-circle',
      ),
    ),
  ]);
}
export function personRow(ctx, p) {
  const common = p.common.map(titleOf);
  return button(
    'st-person',
    p.alias,
    () => ctx.open('person', p.id),
    portrait(p.symbol, p.cover),
    div(
      'grow',
      el('b', '', p.alias),
      small(p.intro || goals[p.goal]),
      common.length > 0 &&
        div(
          'st-chips',
          tag('共同興趣 ' + common.length + ' 項'),
          common.slice(0, 2).map((t) => tag(t)),
        ),
    ),
    icon('chevron-right', 18),
  );
}
export async function people(ctx, mode = 'people') {
  const { api, main, valid } = ctx;
  const results = div('st-content');
  const subject = mode?.tag;
  let current = subject ? 'people' : mode,
    planet = '',
    version = 0;
  const filters = bar();
  const controls = drop(
    '依公開興趣篩選',
    [['', '全部類別'], ...planets.filter((p) => p.id !== 'calm').map((p) => [p.id, p.title])],
    '',
    (v) => {
      planet = v;
      load();
    },
  );
  const gate = secured(ctx, '同好推薦');
  async function load() {
    const v = ++version;
    filters.replaceChildren(
      ...[
        ['people', '推薦'],
        ['following', '關注'],
        ['followers', '粉絲'],
      ].map(([id, text]) =>
        selected(text, current === id, () => {
          current = id;
          load();
        }),
      ),
    );
    if (gate) {
      results.replaceChildren(gate);
      return;
    }
    results.replaceChildren(note('正在尋找星友…'));
    try {
      const users = await api.stars(current, { p_planet: planet || null, p_data: { tag: subject } });
      if (!valid() || v !== version) return;
      results.replaceChildren(
        ...(users.length
          ? [card(...users.map((p) => personRow(ctx, p)))]
          : [
              empty(
                '目前沒有可見的星友',
                '只顯示已開放星友卡，且雙方都允許互動的星友。',
                soft('編輯靈魂檔案', () => ctx.open('profile')),
              ),
            ]),
      );
    } catch (e) {
      if (valid() && v === version) results.replaceChildren(note(e.message), soft('重試', load));
    }
  }
  main.replaceChildren(
    ctx.heading('同好星友'),
    div(
      'st-content',
      note('不顯示相容性分數。互相選擇展示且用於配對的標籤，才會列入共同興趣。'),
      filters,
      subject ? topicLabel(ctx, subject, () => ctx.replace('people', current)) : controls,
      results,
    ),
  );
  await load();
}
export async function otherCard(ctx, id) {
  const { api, valid, main, open } = ctx;
  const render = (p) => {
    if (!valid()) return;
    main.replaceChildren(
      ctx.heading(
        '靈魂檔案',
        action('flag', '檢舉與封鎖', () => profileActions(ctx, 'card', id)),
      ),
      div(
        'st-content',
        div(
          profileClass(p.cover),
          profilePicture(p),
          el('h2', '', p.alias),
          small([p.mbti, p.lang, styles[p.style], methods[p.method]].filter(Boolean).join(' · ')),
          note(p.intro || goals[p.goal]),
          simpleTags(p.tags),
        ),
        card(
          el('h2', '', '共同興趣 ' + p.common.length + ' 項'),
          p.common.length ? simpleTags(p.common) : note('彼此沒有共同展示的配對標籤。'),
          bar(
            soft(
              p.following ? '取消關注' : '關注',
              async () => {
                const next = await api.stars(p.following ? 'unfollow' : 'follow', { p_ref: id });
                if (next) render(next);
                else if (valid()) ctx.back();
              },
              'heart',
            ),
            p.requests &&
              soft(
                '匿名提問',
                () => open('compose', { kind: 'question', target: id, planet: 'together' }),
                'moon',
              ),
          ),
          p.requests
            ? primary('發送交流邀請', () => invite(ctx, 'card', id), 'message-circle')
            : note('對方未開放邀請與提問。'),
          note('這是自訂星友卡，沒有公開餘溫 ID。請勿透過交流索取個人資料。'),
        ),
      ),
    );
  };
  render(await api.stars('card', { p_ref: id }));
}
export async function letters(ctx, initial = 'all') {
  const { api, main, valid, preview, open, go, select, section } = ctx;
  const box = div('st-content');
  const inbox = div('st-content st-inbox-content');
  let pending = false,
    current = initial,
    notification = 'social';
  const search = input('搜尋名稱或最新訊息', '', 64, 'search');
  search.enterKeyHint = 'search';
  search.autocomplete = 'off';
  const gate = secured(ctx, '匿名邀請');
  let version = 0,
    timer,
    rendered;
  const refresh = async () => {
    if (gate || !valid() || ctx.paused) return;
    const seq = ++version;
    try {
      const data = await api.planet('meetings');
      if (!valid() || seq !== version || ctx.paused) return;
      ctx.noticeCount(data);
      const next = JSON.stringify(data);
      if (rendered === next) return;
      rendered = next;
      pending = data.length > 0;
      box.replaceChildren(
        ...(data.length
          ? data.map(show)
          : [
              empty(
                '還沒有交流邀請',
                '你可以從星之來信或開放邀請的星友卡開始。',
                soft('接住一顆流星', () => open('mail'), 'star'),
              ),
            ]),
      );
      draw();
    } catch (e) {
      if (valid() && seq === version) {
        pending = false;
        rendered = null;
        ctx.noticeCount([]);
        box.replaceChildren(note(e.message), soft('重試', refresh));
        draw();
      }
    }
  };
  const update = async (id, action) => {
    await api.planet(action, { id });
    if (valid()) {
      ctx.close();
      await refresh();
    }
  };
  function show(m) {
    const label = m.label + ' · ' + m.id.slice(0, 4).toUpperCase();
    const decision = m.accepted
      ? m.waiting
        ? '對方正在等你進入'
        : '已同意交流'
      : m.incoming
        ? '收到交流邀請'
        : '等待對方確認';
    return card(
      bar(
        stamp('ghost', label),
        span('grow'),
        action('flag', '檢舉與封鎖', () => profileActions(ctx, 'meeting', m.id, refresh)),
      ),
      m.accepted && m.waiting ? stamp('bell', decision) : el('b', '', decision),
      small((m.accepted ? '聯絡期限至 ' : '邀請有效至 ') + fmtDate(m.expires)),
      m.accepted
        ? note(
            m.waiting
              ? '對方已開始等候，最長 90 秒。你可以選擇是否加入。'
              : '雙方同時進入時才會連線。同意交流不會解除匿名。',
          )
        : null,
      bar(
        m.accepted
          ? primary(
              '進入加密會話',
              () =>
                ctx.start('meet', {
                  title: '匿名會話',
                  meeting: m.id,
                  glyph: 'ghost',
                  note: '進入後，對方會在這則邀請上看到你正在等候，最長 90 秒。不會公開你的帳號或其他在線活動。',
                }),
              'lock-keyhole',
            )
          : m.incoming && primary('接受邀請', () => update(m.id, 'accept'), 'check'),
        quiet(m.accepted ? '結束聯絡' : m.incoming ? '拒絕' : '收回邀請', () =>
          ctx.ask('結束這次邀請？', '若已在通話或交談，雙方的會話都會結束。', '確認結束', () =>
            update(m.id, 'decline'),
          ),
        ),
      ),
    );
  }
  const searchBar = el('label', 'search', icon('search', 18), search);
  const filters = segments(
    [
      ['all', '全部'],
      ['好友', '好友'],
      ['群組', '群聊'],
      ['AI 角色', 'AI 角色'],
      ['notice', '通知'],
    ],
    current,
    (mode) => {
      current = mode;
      draw();
    },
  );
  const clean = (s) => (s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const mail = () => row('star', '星之來信', '收信、寄件與收藏', () => open('mail'));
  const questions = () => row('moon', '匿名提問箱', '收到的問題與回覆', () => open('feed', 'questions'));
  function notices() {
    const requests = ctx.activeRequests();
    const types = bar(
      ...[
        ['social', '社交通知'],
        ['system', '系統通知'],
        ['events', '活動通知'],
      ].map(([id, name]) =>
        selected(name, id === notification, () => {
          notification = id;
          draw();
        }),
      ),
    );
    const scope = api.home.scope === 'age' ? '適齡星友' : api.home.eligible ? '雙向好友' : '暫停交流';
    const list =
      notification === 'events'
        ? card(
            row('bell', '活動日曆', '查看星球活動與報名', () => open('events')),
            row('gamepad-2', '遊戲派對', '查看最新派對', () => open('party')),
            ...api.joined.map((id) =>
              row('orbit', planetName(id), '查看這個星球的活動', () => open('events', id)),
            ),
          )
        : notification === 'system'
          ? card(
              row('shield-check', '匿名交流範圍', preview ? '本機示範' : scope, () => open('safety')),
              row(
                'tags',
                '興趣設定',
                api.profile.tags.length + ' 個興趣已儲存' + (preview ? '在本機' : '至帳號'),
                () => open('interests'),
              ),
              row('circle-user-round', '星友卡', api.profile.discoverable ? '已開放展示' : '僅自己可見', () =>
                open('profile'),
              ),
              ...api.home.clubs
                .filter((p) => p.mine)
                .map((p) =>
                  row('orbit', p.name, p.approved ? '已建立星球' : '等待審核', () =>
                    open(p.approved ? 'world' : 'me', p.approved ? p.id : null),
                  ),
                ),
            )
          : div(
              'st-content',
              card(
                row(
                  'user-plus',
                  '好友申請',
                  requests.length ? requests.length + ' 則待處理' : '查看收到與送出的邀請',
                  ctx.requests,
                ),
                mail(),
                questions(),
              ),
              section('匿名交流'),
              box,
            );
    return div('st-content', types, list);
  }
  const planetName = (id) =>
    planets.find((p) => p.id === id)?.name || api.home.clubs.find((c) => c.id === id)?.name || '已加入的星球';
  function draw() {
    if (!valid()) return;
    searchBar.hidden = current === 'notice';
    if (current === 'notice') {
      inbox.replaceChildren(notices());
      return;
    }
    const term = clean(search.value);
    const list = ctx
      .rooms()
      .filter(
        (r) =>
          (current === 'all' || r.kind === current) &&
          (!term || [r.name, r.text].some((t) => clean(t).includes(term))),
      );
    const all = current === 'all' && !term;
    let result = list.length
      ? card(...list.map(ctx.roomRow))
      : empty('還沒有符合的對話', term ? '試試其他名稱或關鍵字。' : '開啟一段新的對話吧。');
    inbox.replaceChildren(
      ...(all && pending ? [box] : []),
      result,
      ...(all
        ? [
            card(
              mail(),
              questions(),
              row('users-round', '好友與群組', '聯機聊天、共享檔案與群組通話', () => select('消息')),
            ),
          ]
        : []),
      ...(all && !pending && !gate ? [section('匿名交流'), box] : []),
      ...(current === '好友' && !term
        ? [card(row('users', '聯絡好友', '開啟好友名單', () => select('好友')))]
        : []),
      ...(current === '群組' && !term
        ? [card(row('users-round', '我的群組', '查看或建立群組', ctx.groups))]
        : []),
      ...(current === 'AI 角色' && !term
        ? [card(row('bot', 'AI 星友', '開啟已標示身分的角色列表', () => open('ai')))]
        : []),
    );
  }
  search.oninput = (e) => {
    if (!e.isComposing) draw();
  };
  search.oncompositionend = draw;
  ctx.onConversations(draw);
  main.replaceChildren(
    ctx.heading(
      '消息',
      action('bell', '通知中心', () => filters.lastElementChild.click()),
      action('refresh-cw', '重新整理消息', () => {
        draw();
        return refresh();
      }),
    ),
    div('st-content st-inbox', filters, searchBar, inbox),
  );
  draw();
  if (gate) {
    box.replaceChildren(gate);
    return;
  }
  const stop = () => {
    clearInterval(timer);
    ctx.inboxListener(null);
    ++version;
  };
  const start = () => {
    stop();
    ctx.inboxListener(refresh);
    timer = setInterval(refresh, 15000);
    return refresh();
  };
  ctx.lifecycle({ dispose: stop, pause: stop, resume: start });
  await start();
}
