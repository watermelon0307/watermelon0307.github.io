import { el, div, span, small, icon, button, primary, row, action, toast } from '../ui.mjs';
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
function personRow(ctx, p) {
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
                '只顯示自願展示的同齡、同群組星友。可以先管理自己的興趣與展示設定。',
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
export async function letters(ctx) {
  const { api, main, valid, preview, open, go, select, section } = ctx;
  const box = div('st-content');
  const messages = ctx.rooms().slice(0, 6);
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
    } catch (e) {
      if (valid() && seq === version) {
        rendered = null;
        ctx.noticeCount([]);
        box.replaceChildren(note(e.message), soft('重試', refresh));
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
  main.replaceChildren(
    ctx.heading('消息', action('refresh-cw', '重新整理消息', refresh)),
    div(
      'st-content',
      card(
        row('star', '星之來信', '收信、寄件與收藏', () => open('mail')),
        row('moon', '匿名提問箱', '收到的問題與回覆', () => open('feed', 'questions')),
        row('users-round', '好友與群組', '聯機聊天、共享檔案與群組通話', () => select('消息')),
      ),
      section('匿名交流'),
      box,
      section(
        preview ? '範例消息' : '好友消息',
        quiet('全部', () => select('消息')),
      ),
      card(
        messages.length
          ? messages.map((m) =>
              row(
                m.kind === '群組' ? 'users' : 'message-circle',
                m.name || '餘溫好友',
                m.text || '查看會話',
                () => ctx.openRoom(m),
              ),
            )
          : row('message-circle', '聯絡好友', '查看好友名片與群組', () => select('好友')),
      ),
    ),
  );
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
