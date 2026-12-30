import { el, div, span, small, icon, action, input, button, primary, row, toast, form } from '../ui.mjs';
import { topicLabel } from './topics.mjs';
import { category, planets, preferred, searchTags, personal, titleOf, publicGroup } from './catalog.mjs';
import {
  note,
  card,
  bar,
  grid,
  soft,
  quiet,
  tag,
  stamp,
  selected,
  segments,
  drop,
  area,
  field,
  check,
  orb,
  landscape,
  audience,
  worldOf,
  empty,
  secured,
  askAuth,
  fmtDate,
  nextTime,
  question,
} from './ui.mjs';
import { profileActions, invite, personRow } from './people.mjs';
import { rooms } from './rooms.mjs';
import { risky } from '../safety.mjs';

const kinds = {
  post: '文字動態',
  mood: '匿名心情',
  music: '音樂卡片',
  story: '故事',
  journal: '日記',
  art: '手帳',
  work: '角色創作',
  trip: '旅行紀錄',
  poll: '投票',
  event: '星球活動',
  party: '派對遊戲',
  letter: '星之來信',
  radio: '深夜電台',
  question: '匿名提問',
};
const types = ['心情信', '提問信', '音樂信', '故事信', '未來信', '明信片', '匿名祝福', '每日主題信'];
const partyTypes = [
  '故事接龍',
  '二選一',
  '靈魂默契',
  '性格拼圖',
  '你了解我嗎',
  '匿名問答',
  '表情猜謎',
  '海龜湯',
  '音樂派對',
];
const tabNames = { following: '關注', recommend: '推薦', joined: '星球', anonymous: '匿名', friends: '好友' };
const extraNames = {
  out: '寄件匣',
  saved: '我的收藏',
  questions: '匿名提問箱',
  events: '活動日曆',
  mine: '我的發佈',
  radio: '電台留言牆',
  party: '遊戲派對',
};
const publicNote = (ctx) =>
  ctx.preview
    ? '本機示範不會送給他人。'
    : '對符合權限的' + audience(ctx) + '可見，平台可審核。請勿留下聯絡方式。';
const noContent = {
  out: '尚未寄出信件',
  questions: '尚未收到提問',
  saved: '沒有收藏的內容',
  joined: '加入星球後，新的內容會出現在這裡',
  following: '尚未收到關注星友的動態',
  events: '目前沒有已安排的活動',
  party: '成為第一個出題的人',
};
function peopleLabel(p) {
  return p.mine ? '我' : p.alias || '匿名旅人';
}
function postCard(ctx, start, detail = false) {
  const { api, valid, preview, open, close } = ctx;
  let p = start;
  const box = div('st-box st-post');
  const world = worldOf(ctx, p.planet);
  const redraw = async (action, data) => {
    const next = await api.planet(action, { id: p.id, data });
    if (!valid() || !box.isConnected) return;
    p = next;
    paint();
  };
  const view = () => open('post', p.id);
  function paint() {
    const future = p.opens && new Date(p.opens).getTime() > Date.now();
    const stampName = peopleLabel(p);
    const text = el('p', 'st-body', p.text);
    const label = div(
      'grow',
      bar(
        p.card ? button('st-card-name', stampName, () => open('person', p.card)) : el('b', '', stampName),
        p.pinned && tag('置頂'),
        p.sample && tag('範例'),
      ),
      small(world.name + ' · ' + fmtDate(p.created)),
    );
    const head = bar(
      orb(world, 'tiny'),
      label,
      p.mine || p.toMe
        ? action('trash-2', '移除內容', () =>
            ctx.ask('移除這則內容？', '這項操作會同時移除回覆與投票，無法復原。', '確認移除', async () => {
              await api.planet('erase', { id: p.id });
              if (valid()) {
                close();
                detail ? ctx.back() : ctx.refreshPage();
              }
            }),
          )
        : action('flag', preview ? '隱藏這則範例' : '檢舉與封鎖', () =>
            profileActions(ctx, 'post', p.id, () => (detail ? ctx.back() : ctx.refreshPage())),
          ),
    );
    const more = div('st-content');
    if (p.choices) {
      const total = (p.votes || []).reduce((sum, n) => sum + n, 0);
      const votes = p.choices.map((choice, i) => {
        const n = p.votes?.[i] || 0;
        const b = selected('投票 ' + choice, p.myVote === i + 1, () => redraw('vote', { option: i + 1 }), [
          p.myVote === i + 1 && icon('check', 15),
          span('grow', choice),
          small(n + ' 票'),
        ]);
        b.classList.add('st-vote');
        b.style.setProperty('--progress', (100 * n) / Math.max(1, total) + '%');
        return b;
      });
      more.append(div('st-votes', votes, small(total + ' 人參與 · 重新選擇可改票')));
    }
    if (p.kind === 'event') {
      more.append(
        bar(
          stamp('bell', fmtDate(p.starts)),
          small((p.going || 0) + ' 人參加'),
          new Date(p.starts) > new Date()
            ? soft(p.attending ? '取消報名' : '報名', () => redraw(p.attending ? 'unattend' : 'attend'))
            : tag('活動已開始'),
        ),
      );
    }
    const tools = bar(
      quiet(
        (p.liked ? '收回喜歡' : '喜歡') + ' ' + (p.likes || 0),
        () => redraw(p.liked ? 'unlike' : 'like'),
        'heart',
      ),
      !detail && quiet('回覆 ' + (p.count || 0), view, 'message-circle'),
      quiet(p.saved ? '取消收藏' : '收藏', () => redraw(p.saved ? 'unsave' : 'save'), 'star'),
      world.mine &&
        p.kind !== 'letter' &&
        p.kind !== 'question' &&
        quiet(p.pinned ? '取消置頂' : '置頂', () => redraw('pin')),
    );
    tools.classList.add('st-actions');
    box.replaceChildren(
      head,
      bar(
        tag(kinds[p.kind] || '動態'),
        p.subject && tag(p.subject),
        p.tag && quiet(titleOf(p.tag), () => open('topic', p.tag), 'tags'),
        future && tag(fmtDate(p.opens) + ' 開啟'),
      ),
      detail ? text : button('st-body-link', '閱讀全文', view, text),
      more,
      tools,
      ...(p.receive && !p.mine && !preview
        ? [quiet('邀請匿名交流', () => invite(ctx, 'post', p.id), 'lock-keyhole')]
        : []),
    );
  }
  paint();
  return box;
}
export function board(ctx, { planet, filter = 'all', host, topic } = {}) {
  const { api, valid, preview } = ctx;
  const container = host || div('st-content');
  // A page is requested only on demand. Cards already on screen keep their
  // own state (votes, saved posts, RSVP) while older results are appended.
  const seen = new Set();
  const pageSize = 20;
  let version = 0,
    before,
    cursor,
    next;
  const gate = !preview && secured(ctx, '星球內容');
  async function refresh(more = false) {
    if (gate) {
      container.replaceChildren(gate);
      return;
    }
    const v = ++version;
    try {
      if (!more) {
        seen.clear();
        next = null;
        before = null;
        cursor = null;
        container.replaceChildren(note('正在載入…'));
      }
      const data = await api.planet('list', { planet, data: { filter, cursor, tag: topic }, before });
      if (!valid() || v !== version) return;
      before = (!preview && data.at(-1)?.opens) || data.at(-1)?.created;
      cursor = data.at(-1)?.cursor;
      const cards = [];
      for (const item of data) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        const card = postCard(ctx, item);
        card.classList.add('st-feed-entry');
        cards.push(card);
      }
      if (!more) container.replaceChildren();
      next?.remove();
      if (seen.size) {
        container.append(...cards);
        // Stop for an exhausted cursor, even if a stale server repeats a full page.
        if (data.length >= pageSize && cards.length) {
          next = soft('載入更早內容', () => refresh(true));
          container.append(next);
        }
        return;
      }
      const action = ['out', 'questions', 'saved', 'following'].includes(filter)
        ? null
        : soft(
            filter === 'events' ? '發起活動' : '寫一則動態',
            () =>
              ctx.open('compose', {
                planet: planet || publicGroup(topic),
                tag: topic,
                kind: filter === 'events' ? 'event' : filter === 'party' ? 'party' : 'post',
              }),
            'pencil',
          );
      container.replaceChildren(
        empty(noContent[filter] || '這裡還沒有動態', '先看看其他星球，或分享你想聊的事。', action),
      );
    } catch (e) {
      if (valid() && v === version)
        container.replaceChildren(
          note(e.message),
          soft('重試', () => refresh()),
        );
    }
  }
  return { container, refresh: () => refresh(false) };
}
export function feed(ctx, filter = 'recommend') {
  const { main, open, select } = ctx;
  const topic = filter?.tag;
  const current = typeof filter === 'string' ? filter : 'all';
  const name = topic ? '同好動態' : extraNames[current] || '動態廣場';
  const b = board(ctx, { filter: current, topic });
  const menu = div(
    'st-chooser',
    Object.entries(tabNames).map(([id, label]) =>
      selected(label, id === current, () => {
        if (id === 'friends') select('動態');
        else ctx.replace('feed', id);
      }),
    ),
  );
  main.replaceChildren(
    ctx.heading(
      name,
      action('refresh-cw', '重新整理動態', b.refresh),
      action('plus', '發布動態', () =>
        open('compose', topic ? { tag: topic, planet: publicGroup(topic) } : undefined),
      ),
    ),
    div(
      'st-content',
      topic ? topicLabel(ctx, topic, () => ctx.replace('feed')) : !extraNames[current] && menu,
      current === 'questions' && note('只顯示寄給你本人的提問。提問及答案可由平台審核。'),
      current === 'recommend' && note('優先顯示符合配對興趣的話題，其次是相關星球。同一組依時間排序。'),
      b.container,
    ),
  );
  return b.refresh();
}
export async function postView(ctx, id) {
  const { api, main, valid } = ctx;
  const state = await api.planet('view', { id });
  if (!valid()) return;
  const responses = div('st-content');
  const field = input(state.kind === 'party' ? '接著寫下一句' : '寫下匿名回覆', '', 220);
  const canReply =
    (state.kind !== 'question' || state.toMe) && new Date(state.opens || state.created) <= new Date();
  const submit = form(field, '回覆', async () => {
    const text = field.value.trim();
    if (!text || risky(text, true)) return toast('請確認內容，不要傳送聯絡資料或騷擾文字。');
    await api.planet('reply', { id, data: { text } });
    if (valid()) ctx.refreshPage();
  });
  for (const r of state.replies || []) {
    responses.append(
      div(
        'st-comment',
        bar(
          el('b', '', r.mine ? '我' : r.author ? '原作者' : '匿名星友'),
          small(fmtDate(r.created)),
          span('grow'),
          r.mine
            ? action('trash-2', '移除回覆', () =>
                ctx.ask('刪除回覆？', '刪除後無法還原。', '確認刪除', async () => {
                  await api.planet('erase_reply', { id: r.id });
                  if (valid()) ctx.refreshPage();
                }),
              )
            : !ctx.preview && action('flag', '檢舉這則回覆', () => profileActions(ctx, 'reply', r.id)),
        ),
        el('p', 'st-body', r.text),
      ),
    );
  }
  main.replaceChildren(
    ctx.heading(kinds[state.kind] || '星球動態', action('refresh-cw', '更新回覆', ctx.refreshPage)),
    div(
      'st-content',
      postCard(ctx, state, true),
      card(
        el('h2', '', state.kind === 'question' ? '回覆提問' : '匿名回覆'),
        note(state.kind === 'question' ? '只限提問者與收件人查看，平台可審核。' : publicNote(ctx)),
        responses,
        canReply && submit,
        !canReply && note('尚無可用的回覆欄。'),
      ),
    ),
  );
}

export function compose(ctx, config = {}) {
  const { api, main, preview, valid, open } = ctx;
  const gate = !preview && secured(ctx, '發布');
  const target = config.target;
  if (gate) {
    main.replaceChildren(
      ctx.heading('發布'),
      div(
        'st-content',
        gate,
        card(row('users', '好友動態', '從好友中心選擇可見對象', () => ctx.select('動態'))),
      ),
    );
    return;
  }
  let planet = config.planet || api.joined[0] || preferred(api.profile)[0] || 'daily';
  let kind = config.kind || 'post',
    subject = config.subject || '',
    anonymous = true,
    receive = false;
  let time = nextTime(),
    topic = config.tag || '';
  const body = area('分享今天的片刻，請勿留下個人資料', 500, config.text || '');
  const questionName = input('音樂或作品名稱', '', 42);
  const options = [
    input('選項 1', config.choices?.[0] || '', 36),
    input('選項 2', config.choices?.[1] || '', 36),
  ];
  const categoryValues = [...planets, ...api.home.clubs.filter((x) => x.approved)].map((p) => [p.id, p.name]);
  const world = drop('選擇星球', categoryValues, planet, (value) => {
    planet = value;
    changed();
    draw();
  });
  const typesList = Object.entries(kinds).filter(([id]) => id !== 'question');
  const selector = drop('內容類型', typesList, kind, (v) => {
    kind = v;
    subject = '';
    changed();
    draw();
  });
  const extra = div('st-content'),
    rules = div('st-content');
  const changed = () => ctx.changed(true);
  body.oninput = questionName.oninput = changed;
  const send = primary(
    preview ? '儲存至本機' : target ? '確認提問' : '確認發布',
    async () => {
      const text = body.value.trim();
      if (!text || risky(text, true)) return toast('請填入內容，避免聯絡方式或不當文字。');
      const data = {
        kind,
        text,
        anonymous: anonymous || kind === 'letter' || kind === 'question' || kind === 'mood',
        receive,
      };
      if (topic) data.tag = topic;
      if (kind === 'letter' || kind === 'party') data.subject = subject;
      if (['music', 'work', 'trip', 'radio', 'story', 'journal', 'art'].includes(kind))
        data.subject = questionName.value.trim();
      if (kind === 'poll' || (kind === 'party' && subject === '二選一')) {
        data.choices = options.map((o) => o.value.trim()).filter(Boolean);
        if (data.choices.length < 2 || new Set(data.choices).size !== data.choices.length)
          return toast('至少輸入兩個不同的選項');
      }
      if (kind === 'event' || (kind === 'letter' && subject === '未來信')) {
        const date = new Date(time);
        if (
          !Number.isFinite(+date) ||
          +date <= Date.now() ||
          +date > Date.now() + 86400000 * (kind === 'event' ? 180 : 30)
        )
          return toast('請選擇有效的未來時間');
        data.starts = date.toISOString();
      }
      if (!api.joined.includes(planet)) await api.stars('join', { p_planet: planet });
      if (!valid()) return;
      const value = await api.planet('post', { planet, data, id: target });
      if (!valid()) return;
      ctx.changed(false);
      ctx.replace('post', value.id);
      toast(preview ? '已儲存至本機示範' : target ? '已送出匿名提問' : '已發佈');
    },
    kind === 'letter' ? 'star' : 'check',
  );
  function draw() {
    const isPrivate = kind === 'question';
    const letter = kind === 'letter';
    const max = isPrivate ? 140 : 500;
    body.maxLength = max;
    extra.replaceChildren();
    if (letter || kind === 'party') {
      const choices = letter ? types : partyTypes;
      if (!choices.includes(subject)) subject = choices[0];
      extra.append(
        field(
          letter ? '信件類型' : '遊戲玩法',
          drop(letter ? '信件類型' : '遊戲玩法', choices, subject, (v) => {
            subject = v;
            changed();
            draw();
          }),
        ),
      );
    }
    if (kind === 'event' || (letter && subject === '未來信')) {
      const picker = input('日期與時間', time, 32, 'datetime-local');
      picker.onchange = () => {
        time = picker.value;
        changed();
      };
      extra.append(field(kind === 'event' ? '活動時間（180 天內）' : '公開時間（30 天內）', picker));
    }
    if (kind === 'poll' || (kind === 'party' && subject === '二選一')) {
      for (const f of options) f.oninput = changed;
      extra.append(...options);
      if (kind === 'poll' && options.length < 6)
        extra.append(
          quiet(
            '增加選項',
            () => {
              options.push(input('選項 ' + (options.length + 1), '', 36));
              draw();
            },
            'plus',
          ),
        );
    }
    if (['music', 'work', 'trip', 'radio', 'story', 'journal', 'art'].includes(kind))
      extra.append(field('標題或作品名稱（選填）', questionName));
    if (kind === 'music') extra.append(note('分享音樂名稱和聆聽心得，不會上傳音源。'));
    rules.replaceChildren();
    const parent = worldOf(ctx, planet).parent || planet;
    const choices = Array.from(new Set([config.tag, ...api.profile.tags.map((t) => t.id)])).filter(
      (t) => t && !personal(t) && publicGroup(t) === parent,
    );
    if (letter || isPrivate || !choices.includes(topic)) topic = '';
    if (!letter && !isPrivate && choices.length) {
      rules.append(
        field(
          '公開話題（選填）',
          drop('公開話題', [['', '不加話題'], ...choices.map((t) => [t, titleOf(t)])], topic, (v) => {
            topic = v;
            changed();
            draw();
          }),
        ),
      );
      if (topic) rules.append(note('這篇內容會列在「' + titleOf(topic) + '」話題下，不會改變星友卡設定。'));
    }
    if (!preview && !letter && !isPrivate && kind !== 'mood' && api.profile.discoverable)
      rules.append(
        check('顯示我的星友卡', !anonymous, (v) => {
          anonymous = !v;
          changed();
        }),
      );
    if (!preview)
      rules.append(
        check('允許讀者邀請我進入加密交流', receive, (v) => {
          receive = v;
          changed();
        }),
      );
    rules.append(
      note(
        preview
          ? '本機示範，不會發送給其他人。'
          : isPrivate
            ? '只供提問者和收件人查看，可由平台審核。'
            : letter
              ? '匿名信會隨機展示給可交流的' + audience(ctx) + '。他們也能看見公開回覆，平台可審核。'
              : publicNote(ctx),
      ),
    );
    if (!api.joined.includes(planet))
      rules.append(stamp('info', '送出時會加入「' + worldOf(ctx, planet).name + '」'));
  }
  draw();
  main.replaceChildren(
    ctx.heading(target ? '匿名提問' : '發布'),
    div(
      'st-content',
      card(
        !target && field('選擇星球', world),
        !target && field('內容類型', selector),
        field(target ? '寫一個問題' : '分享內容', body),
        extra,
        rules,
        send,
      ),
      !target &&
        row('users', '只發布給好友', '前往好友中心設定可見對象', () =>
          ctx.confirmLeave(() => ctx.select('動態')),
        ),
    ),
  );
}
export function editWorld(ctx, current) {
  const { main, api, preview } = ctx;
  if (!current && !askAuth(ctx, '申請創建星球')) return;
  const title = input('星球名稱', current?.name || '', 22);
  let key = current?.parent || 'daily';
  const parent = drop(
    '分類',
    planets.map((p) => [p.id, p.title]),
    key,
    (v) => (key = v),
  );
  const about = area('一句話介紹星球', 80, current?.about || '');
  const rule = area('希望成員遵守的社群規則', 160, current?.rule || '');
  const notice = area('近期公告', 200, current?.notice || '');
  const edit = !!current;
  ctx.sheet(edit ? '管理星球' : '創建星球申請', [
    div(
      'st-content',
      !edit && title,
      !edit && parent,
      about,
      rule,
      edit && notice,
      note('建立新星球需經管理員審核。送出後，可從「我的」撤回申請。'),
      primary(edit ? '儲存變更' : '送出申請', async () => {
        await api.stars(edit ? 'settings' : 'request', {
          p_planet: edit ? current.id : key,
          p_data: { name: title.value, about: about.value, rule: rule.value, notice: notice.value },
        });
        if (ctx.valid()) {
          ctx.close();
          if (edit) ctx.refreshPage();
          else ctx.open('me');
          toast(edit ? '已更新星球' : '已提交申請');
        }
      }),
    ),
  ]);
}
// Membership and listing a card are separate choices. A private subscription
// never reveals a handle. A new disclosure requires the current card version.
async function memberList(ctx, p, host) {
  const { api, valid } = ctx;
  const current = () => valid() && host.isConnected;
  const visible = api.home.listed?.includes(p.id) || false;
  const gate = secured(ctx, '成員名單');
  if (gate) return host.replaceChildren(gate);
  if (!api.joined.includes(p.id))
    return host.replaceChildren(empty('加入後可查看成員', '只有主動展示名片的星友會出現在名單上。'));
  const visibility = async (listed) => {
    await api.stars('listing', { p_planet: p.id, p_data: { listed, version: api.profile.version } });
    if (!current()) return;
    ctx.close();
    await memberList(ctx, p, host);
  };
  const change = () => {
    if (visible) return visibility(false);
    if (!api.profile.discoverable)
      return ctx.sheet('星友卡僅自己可見', [
        note('若要出現在這裡，請先開啟星友卡展示，再回到這個星球確認。'),
        primary('編輯星友卡', () => ctx.open('profile'), 'pencil'),
      ]);
    ctx.sheet('在成員名單展示名片？', [
      note(
        '已加入「' + p.name + '」且符合權限的' + audience(ctx) + '會看到你選擇公開的星友卡。你可以隨時隱藏。',
      ),
      primary('確認展示', () => visibility(true), 'check'),
    ]);
  };
  const own = card(
    bar(
      stamp(visible ? 'circle-user-round' : 'shield-check', visible ? '已展示星友卡' : '未列入成員名單'),
      span('grow'),
      quiet(visible ? '隱藏我的名片' : '展示我的名片', change),
    ),
    small('只顯示自願公開星友卡、且在交流範圍內的成員。'),
  );
  const people = div('st-content');
  host.replaceChildren(own, people);
  async function load(before) {
    const result = await api.stars('members', { p_planet: p.id, p_ref: before });
    if (!current() || !people.isConnected) return;
    people.querySelector('.st-next')?.remove();
    if (!result.length && !before) people.append(empty('暫時沒有其他公開名片', '可以先到動態和大家交流。'));
    people.append(...result.map((card) => personRow(ctx, card)));
    if (result.length === 32) {
      const more = soft('查看更多成員', () => load(result.at(-1).id));
      more.classList.add('st-next');
      people.append(more);
    }
  }
  await load();
}
export function community(ctx, id) {
  const { api, main, open } = ctx;
  const p = worldOf(ctx, id);
  const mine = api.joined.includes(p.id);
  const join = async () => {
    await api.stars(mine ? 'leave' : 'join', { p_planet: p.id });
    if (ctx.valid()) ctx.refreshPage();
  };
  const askJoin = () =>
    ctx.ask('退出星球？', '取消訂閱、移除成員名片並結束同星配對。已公開的貼文仍會保留。', '退出星球', join);
  const participate = () => open('compose', { planet: p.id, text: p.prompt + '\n' });
  const header = div(
    'st-worldhead',
    landscape(p),
    div('grow', el('h2', '', p.name), note(p.about)),
    mine ? soft('已加入', askJoin, 'check') : button('primary', '加入星球', join, icon('plus', 17), '加入'),
  );
  header.style.setProperty('--hue', p.hue);
  const actions = () =>
    ctx.sheet(p.name, [
      div(
        'st-content',
        stamp('shield-check', '星球指南'),
        note(p.rule || '尊重彼此的喜好，不分享個資，不騷擾，不轉發他人私訊。'),
        row('tags', '查看相關興趣', p.title, () => open('interests', { group: p.parent || p.id })),
        row('ghost', '同星配對', mine ? '從本週話題開始匿名交流' : '請先加入星球', () =>
          mine
            ? ctx.start('planet', {
                title: p.name,
                glyph: p.icon,
                planet: p.id,
                note: '和同一個星球裡願意配對的人交流。',
                prompt: p.prompt,
              })
            : toast('請先加入星球'),
        ),
        p.mine && row('settings', '管理星球', '公告、規則與介紹', () => editWorld(ctx, p)),
        quiet('重新整理星球', ctx.refreshPage, 'refresh-cw'),
      ),
    ]);
  const stream = div('st-content st-community-stream');
  const paint = async (mode) => {
    const host = div('st-content');
    stream.replaceChildren(host);
    try {
      if (mode === 'members') return await memberList(ctx, p, host);
      if (mode === 'rooms') return await rooms(ctx, { inlineHost: host, planet: p.id });
      const event = mode === 'events';
      const b = board(
        { ...ctx, valid: () => ctx.valid() && host.isConnected },
        { planet: p.id, filter: event ? 'events' : 'all' },
      );
      if (event)
        host.append(
          bar(
            el('h2', 'grow', '活動日曆'),
            soft('發起活動', () => open('compose', { kind: 'event', planet: p.id }), 'plus'),
          ),
        );
      else
        host.append(
          button(
            'st-week',
            '參與話題',
            participate,
            span('tile', icon('sparkles', 21)),
            div('grow', small('本週主題'), el('b', '', p.prompt)),
            icon('chevron-right', 16),
          ),
          div(
            'st-tools',
            quiet('聊天室', () => open('chat', p.id), 'message-circle'),
            quiet('查看相關興趣', () => open('interests', { group: p.parent || p.id }), 'tags'),
            span('grow'),
            button(
              'soft',
              '發布星球動態',
              () => open('compose', { planet: p.id }),
              icon('pencil', 16),
              '發布',
            ),
          ),
        );
      host.append(b.container);
      await b.refresh();
    } catch (e) {
      if (ctx.valid() && host.isConnected)
        host.replaceChildren(
          note(e.message),
          soft('重試', () => paint(mode)),
        );
    }
  };
  const menu = segments(
    [
      ['all', '動態'],
      ['rooms', '語音房'],
      ['events', '活動'],
      ['members', '成員'],
    ],
    'all',
    paint,
  );
  main.replaceChildren(
    ctx.heading('興趣星球', action('ellipsis', '星球選項', actions)),
    div(
      'st-content st-community',
      header,
      p.notice && card(stamp('bell', '公告'), note(p.notice)),
      menu,
      stream,
    ),
  );
  return paint('all');
}
export function events(ctx, id) {
  const topic = id?.tag;
  const planet = typeof id === 'string' ? id : undefined;
  const b = board(ctx, { planet, filter: 'events', topic });
  ctx.main.replaceChildren(
    ctx.heading('活動日曆', action('refresh-cw', '重新整理活動', b.refresh)),
    div(
      'st-content',
      topic && topicLabel(ctx, topic, () => ctx.replace('events')),
      primary(
        '發起活動',
        () => ctx.open('compose', { planet: planet || publicGroup(topic), tag: topic, kind: 'event' }),
        'plus',
      ),
      b.container,
    ),
  );
  return b.refresh();
}

export async function mail(ctx) {
  const { api, main, preview, open, valid } = ctx;
  const area = div('st-content');
  const draw = () => open('compose', { kind: 'letter' });
  main.replaceChildren(
    ctx.heading('星之來信', action('pencil', '寫信', draw)),
    div(
      'st-content',
      div(
        'st-mail-actions',
        soft('寫一封信', draw, 'pencil'),
        span('grow'),
        quiet('寄件匣', () => open('feed', 'out')),
        quiet('收藏', () => open('feed', 'saved'), 'star'),
      ),
      area,
      card(
        row('moon', '匿名提問箱', '來自你允許的星友', () => open('feed', 'questions')),
        note(
          ctx.preview
            ? '示範信件只保留在本機。'
            : '信件與公開回覆對' + audience(ctx) + '可見，平台可審核。雙方同意後才能開始加密私聊。',
        ),
      ),
    ),
  );
  const gate = !preview && secured(ctx, '星之來信');
  if (gate) {
    area.replaceChildren(gate);
    return;
  }
  const list = await api.planet('list', { data: { filter: 'mail' } });
  if (!valid()) return;
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  function show() {
    if (!valid()) return;
    const p = list.shift();
    if (!p) {
      area.replaceChildren(
        empty(
          '這一片夜空暫時很安靜',
          '還沒有新的信件，可以稍後再來，或先寄一封信。',
          soft('再看看', ctx.refreshPage, 'refresh-cw'),
        ),
      );
      return;
    }
    const planet = worldOf(ctx, p.planet);
    const letter = div(
      'st-letter',
      landscape(planet),
      div(
        'st-letter-top',
        div(
          'grow',
          stamp('star', p.subject || '星之來信'),
          small('匿名旅人 · ' + planet.name + (preview ? ' · 範例' : '')),
        ),
        action('flag', preview ? '隱藏範例' : '檢舉信件', () => profileActions(ctx, 'post', p.id, show)),
      ),
      el('p', '', p.text),
      bar(
        quiet('讓它遠去', async () => {
          await api.planet('skip', { id: p.id });
          show();
        }),
        primary(
          '接住流星',
          async () => {
            await api.planet('save', { id: p.id });
            if (valid()) {
              open('post', p.id);
              toast('已收藏這封信');
            }
          },
          'star',
        ),
      ),
    );
    letter.style.setProperty('--hue', planet.hue);
    area.replaceChildren(letter);
  }
  show();
}
export function conversation(ctx, id) {
  const { main, api, valid, preview } = ctx;
  const p = worldOf(ctx, id),
    log = div('st-chatlog');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-label', '星球聊天室');
  const gate = !preview && secured(ctx, '星球聊天室');
  if (gate || !api.joined.includes(p.id)) {
    main.replaceChildren(
      ctx.heading('聊天室'),
      gate ||
        empty(
          '先加入「' + p.name + '」',
          '加入後才能參與聊天室。',
          primary('加入星球', async () => {
            await api.stars('join', { p_planet: p.id });
            if (valid()) ctx.refreshPage();
          }),
        ),
    );
    return;
  }
  const field = input('輸入聊天室留言', '', 180);
  field.autocomplete = 'off';
  let timer,
    revision = 0,
    seen = '';
  const hint = small(
    preview ? '本機示範，不會送給他人。' : audience(ctx) + '可見 · 最近 24 小時 · 平台可審核',
  );
  async function load() {
    if (!valid() || ctx.paused) return;
    const v = ++revision;
    try {
      const data = await api.planet('list', { planet: p.id, data: { filter: 'chat' } });
      if (!valid() || v !== revision) return;
      const key = data.map((t) => t.id).join(',');
      if (key === seen && log.childElementCount > 0) return;
      const follow = !seen || log.scrollHeight - log.clientHeight - log.scrollTop < 70;
      seen = key;
      if (!data.length) log.replaceChildren(empty('還沒有人發言', '成為這個聊天室的第一個發言者。'));
      else
        log.replaceChildren(
          ...data.reverse().map((t) =>
            div(
              'st-chatline' + (t.mine ? ' own' : ''),
              div(
                'st-bubble',
                bar(
                  small((t.mine ? '我' : '匿名旅人') + ' · ' + fmtDate(t.created)),
                  t.mine
                    ? action('trash-2', '撤回這則留言', async () => {
                        await api.planet('erase', { id: t.id });
                        await load();
                      })
                    : action('flag', '檢舉這則留言', () => profileActions(ctx, 'post', t.id, load)),
                ),
                el('p', 'st-body', t.text),
              ),
            ),
          ),
        );
      if (follow) log.scrollTop = log.scrollHeight;
    } catch (e) {
      if (valid() && v === revision) {
        stop();
        log.replaceChildren(note(e.message || '已中斷'), soft('重新連線', start));
      }
    }
  }
  const send = form(field, '發送', async () => {
    const text = field.value.trim();
    if (!text || risky(text, true)) return toast('請勿傳送聯絡資料或騷擾文字。');
    await api.planet('post', { planet: p.id, data: { kind: 'chat', text, anonymous: true } });
    if (!valid()) return;
    if (field.value.trim() === text) field.value = '';
    await load();
    log.scrollTop = log.scrollHeight;
  });
  const stop = () => {
    ++revision;
    clearInterval(timer);
  };
  const start = () => {
    stop();
    if (!preview) timer = setInterval(load, 4500);
    return load();
  };
  ctx.lifecycle({
    dispose: () => {
      stop();
      field.value = '';
      log.replaceChildren();
    },
    pause: () => {
      stop();
      log.replaceChildren();
    },
    resume: start,
  });
  main.replaceChildren(
    ctx.heading('聊天室', action('refresh-cw', '重新連線', start)),
    card(bar(orb(p), div('grow', el('b', '', p.name), hint)), log, send),
  );
  return start();
}
export function party(ctx) {
  const { main, open, go } = ctx;
  const b = board(ctx, { filter: 'party' });
  const activities = [
    ['二選一', '你偏好哪一種旅行？', ['慢慢逛一座城市', '一路搭火車看風景']],
    ['故事接龍', '一家只在下雨時出現的書店，今天第一次在晴天開門。'],
    ['表情猜謎', '🌙 🚂 ☁️ 猜猜旅途的終點是哪裡？'],
    ['靈魂默契', '用三個詞形容心中的理想週末。'],
    ['性格拼圖', '有了新點子，你會先動手做還是先列計畫？'],
    ['匿名問答', '問我一個關於興趣的問題。可以隨時跳過。'],
    ['海龜湯', '寫下自己的謎面，讓大家用是非題來推理。'],
    ['音樂派對', '為一個雨天的傍晚推薦一首歌。'],
  ];
  main.replaceChildren(
    ctx.heading('遊戲派對'),
    div(
      'st-content',
      button(
        'st-poster',
        '雙人默契題',
        () => ctx.start('gaming'),
        landscape(category.get('gaming')),
        div(
          'st-poster-copy',
          stamp('gamepad-2', '遊戲搭子'),
          el('h2', '', '雙人默契題'),
          small('配對後在加密會話裡一起作答'),
        ),
        icon('chevron-right', 21),
      ),
      card(
        el('h2', '', '一起破冰'),
        note('選個題目開始寫，確認發布後才會分享。'),
        grid(
          ...activities.map(([subject, text, choices], index) =>
            soft(
              subject,
              () => open('compose', { planet: 'together', kind: 'party', subject, text, choices }),
              ['compass', 'notebook-pen', 'moon', 'sparkles', 'tags', 'message-circle', 'cloud', 'music-2'][
                index
              ],
            ),
          ),
        ),
      ),
      card(
        row('palette', '你畫我猜', '打開餘溫繪畫派對', () => go('DrawParty.html')),
        row('gamepad-2', '好友桌遊', 'WARMTH TABLE', () => go('Table.html')),
        row('bot', 'AI 小遊戲工坊', '以文字創作遊戲', () => go('GameCreator.html')),
        row('sparkles', '更多派對遊戲', '餘溫遊戲中心', () => go('Games.html')),
      ),
      ctx.section('正在玩的話題', quiet('更新', b.refresh, 'refresh-cw')),
      b.container,
    ),
  );
  return b.refresh();
}
