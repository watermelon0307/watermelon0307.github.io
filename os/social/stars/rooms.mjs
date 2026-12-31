import { el, div, span, small, icon, action, input, button, primary, row, toast } from '../ui.mjs';
import { faces } from './outfit.mjs';
import { topicLabel } from './topics.mjs';
import { category, planets, preferred, titleOf, personal, publicGroup } from './catalog.mjs';
import {
  note,
  card,
  grid,
  bar,
  stamp,
  quiet,
  soft,
  tag,
  field,
  drop,
  check,
  secured,
  portrait,
  empty,
  worldOf,
  landscape,
  selected,
} from './ui.mjs';
export const kinds = {
  talk: '自由聊天',
  radio: '深夜電台',
  study: '自習室',
  game: '遊戲房',
  debate: '辯論社',
  language: '語言交換',
  trpg: '跑團房',
  blind: '多人盲盒',
  sing: '原創歌房',
};
const channels = Object.entries(kinds);
const formats = {
  talk: ['message-circle', 'together', '先聽大家聊，也可以申請上麥。'],
  radio: ['radio', 'daily', '聽主播分享故事，在聊天室留言。'],
  study: ['notebook-pen', 'study', '和同伴進入一段專注的自習時間。'],
  game: ['gamepad-2', 'gaming', '約好一起玩的遊戲，邊玩邊聊。'],
  debate: ['users', 'books', '輪流分享想法，為支持的選項投票。'],
  language: ['earth', 'language', '找一段想練習的日常對話。'],
  trpg: ['sparkles', 'fantasy', '選個角色，一起推進故事。'],
  blind: ['ghost', 'travel', '同意後隨機加入一間開放中的多人房。'],
  sing: ['music-2', 'music', '輪流清唱、播放原創伴奏，一起唱和。'],
};
function roomPreview(preset) {
  const banner = div('st-poster');
  const choices = div('st-formats');
  const show = (kind) => {
    const [, world, description] = formats[kind];
    banner.replaceChildren(
      landscape(category.get(world)),
      div(
        'st-poster-copy',
        stamp('headphones', '宇宙語音聊天室'),
        el('h2', '', kinds[kind]),
        small(description),
      ),
    );
    for (const button of choices.children) {
      const active = button.dataset.kind === kind;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
  };
  for (const [key, name] of channels) {
    const item = selected(name, false, () => show(key), [icon(formats[key][0], 19), name]);
    item.dataset.kind = key;
    choices.append(item);
  }
  show(Object.hasOwn(formats, preset) ? preset : 'radio');
  return [banner, choices];
}
// The illustration is local and deliberately has no microphone, network or
// audio object. Only an eligible, explicitly joined stage can create those.
function sampleStage(ctx) {
  const names = [
    ['月白', '房主', [2, 5, 1, 1, 0, 2, 2]],
    ['星野', '發言中', [0, 0, 1, 1, 1, 0, 3]],
    ['水母', '聽眾', [3, 2, 0, 2, 0, 3, 1]],
    ['小川', '嘉賓', [4, 1, 2, 0, 1, 1, 0]],
  ];
  const seats = div('st-seats');
  const own = names[1];
  const draw = () => {
    seats.replaceChildren(
      ...names.map(([name, role, parts], i) =>
        div(
          'st-seat' + (role === '發言中' ? ' speaking' : ''),
          portrait(faces.write(parts), [0, 1, 2, 3][i]),
          el('b', '', name),
          small(role),
        ),
      ),
      ...[0, 1].map(() => div('st-seat vacant', span('st-empty-seat', icon('plus', 17)), small('空麥位'))),
    );
  };
  draw();
  const messages = div(
    'st-stream',
    div('st-line', el('b', '', '月白'), span('', '今天的主題是日系音樂。')),
    div('st-line', el('b', '', '水母'), span('', '分享歌單吧！')),
  );
  const chat = input('本機試寫一句留言', '', 120);
  const talk = () => {
    const send = () => {
      const line = chat.value.trim();
      if (!line) return;
      messages.append(div('st-line', el('b', '', '我'), span('', line)));
      chat.value = '';
      ctx.close();
      messages.scrollTop = messages.scrollHeight;
    };
    chat.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) send();
    };
    ctx.sheet('聊天示範', [div('st-content', chat, primary('加入本機示範', send, 'message-circle'))]);
    chat.focus();
  };
  const tray = div('st-stage-tray');
  const tools = () => {
    const muted = own[1] === '靜音';
    const on = own[1] !== '聽眾';
    const toggle = (role) => {
      own[1] = role;
      draw();
      tools();
    };
    const tool = (symbol, label, fn) => button('st-launch', label, fn, icon(symbol, 20), label);
    tray.replaceChildren(
      tool(muted ? 'mic-off' : 'mic', muted ? '取消靜音' : '靜音', () =>
        on ? toggle(muted ? '發言中' : '靜音') : toast('上麥後才能切換靜音'),
      ),
      tool('audio-lines', on ? '下麥' : '上麥', () => toggle(on ? '聽眾' : '靜音')),
      tool('message-circle', '聊天', talk),
      tool('music-2', '音樂', () => ctx.open('world', 'music')),
      tool('phone-off', '離開', ctx.back),
    );
  };
  tools();
  return div(
    'st-stage-top st-sample-room',
    bar(stamp('headphones', '月球音樂室'), span('grow'), tag('本機示範 · 無音訊')),
    el('h2', '', '今晚的音樂'),
    small('公開音樂交流房'),
    seats,
    messages,
    tray,
  );
}
const disclaimer =
  '加入後收聽加密語音。聲音可能透露身分，請勿錄音或轉播。開啟麥克風需要你另外同意。房間文字可由平台審核。';
export async function rooms(ctx, config = {}) {
  const { api, valid, preview, sheet, L, close } = ctx;
  const main = config?.inlineHost || ctx.main;
  const gate = secured(ctx, '真人語音房間');
  const preset = typeof config === 'string' ? config : '';
  const topic = config?.tag;
  let filter = preset,
    planet = config?.planet || '';
  const title = config?.inlineHost
    ? bar(
        stamp('headphones', worldOf(ctx, planet).name),
        span('grow'),
        quiet('所有房間', () => ctx.open('rooms'), 'chevron-right'),
      )
    : ctx.heading('語音房間', action('refresh-cw', '重新整理房間', ctx.refreshPage));
  const call = async (action, body = {}) => {
    if (!valid() || L.hidden()) throw new Error('房間已關閉');
    const state = await L.rpc('stage', { p_action: action, ...body });
    if (!valid()) throw new Error('房間已關閉');
    return state;
  };
  if (gate || !api.home.voice || L.protectedMode()) {
    main.replaceChildren(
      title,
      div(
        'st-content',
        preview && (!preset || preset === 'radio') && (!planet || planet === 'music') && sampleStage(ctx),
        ...roomPreview(preset),
        gate ||
          card(
            stamp('lock-keyhole', '此帳號尚未開放語音'),
            note('語音房需要年齡確認及語音權限。你可以先和好友文字交流。'),
            soft('文字漫遊', () => ctx.start('daily'), 'message-circle'),
          ),
        !config?.inlineHost && row('orbit', '興趣星球', '瀏覽主題與討論', () => ctx.open('planets')),
      ),
    );
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) {
    main.replaceChildren(title, note('瀏覽器無法安全使用語音，請使用支援 AudioWorklet 的 HTTPS 頁面。'));
    return;
  }
  const loaded = import('./stage.mjs').catch(() => null);
  const showRoom = async (action, data) => {
    const stage = await loaded;
    if (!stage) throw new Error('無法載入語音，請重新整理房間。');
    if (!valid()) return;
    return stage.connect(ctx, call, action, data, kinds);
  };
  const join = (r) => {
    const pass = input('房間密碼', '', 48, 'password');
    pass.autocomplete = 'off';
    sheet('加入「' + r.title + '」', [
      div(
        'st-content',
        stamp('headphones', kinds[r.kind] + ' · ' + r.size + ' 個麥位'),
        note(disclaimer),
        r.locked && pass,
        primary(
          '同意並收聽',
          () => showRoom('join', { id: r.id, password: r.locked ? pass.value : '' }),
          'headphones',
        ),
      ),
    ]);
  };
  const create = () => {
    const text = input('替房間取一個名字', '', 30);
    let kind = filter || 'talk',
      size = 6,
      world = planet || publicGroup(topic) || api.joined[0] || 'together',
      friends = false,
      subject = topic || '';
    const area = div('st-content');
    const drawTopic = () => {
      area.replaceChildren();
      const parent = worldOf(ctx, world).parent || world;
      const options = Array.from(new Set([topic, ...api.profile.tags.map((t) => t.id)])).filter(
        (t) => t && !personal(t) && publicGroup(t) === parent,
      );
      if (!options.includes(subject)) subject = '';
      if (!options.length) {
        area.hidden = true;
        return;
      }
      area.hidden = false;
      area.append(
        field(
          '公開話題（選填）',
          drop('公開話題', [['', '不加話題'], ...options.map((t) => [t, titleOf(t)])], subject, (v) => {
            subject = v;
            drawTopic();
          }),
        ),
      );
      if (subject) area.append(note('房間將列在「' + titleOf(subject) + '」的話題下。'));
    };
    drawTopic();
    const pass = input('選填 · 6 到 48 字元', '', 48, 'password');
    pass.autocomplete = 'new-password';
    const choices = [...planets, ...api.home.clubs.filter((v) => v.approved)];
    sheet('開啟語音房間', [
      div(
        'st-content',
        text,
        field(
          '星球',
          drop(
            '星球',
            choices.map((v) => [v.id, v.name]),
            world,
            (v) => {
              world = v;
              drawTopic();
            },
          ),
        ),
        area,
        field(
          '房間類型',
          drop('房間類型', channels, kind, (v) => (kind = v)),
        ),
        field(
          '麥位',
          drop('麥位', [6, 8, 12], size, (v) => (size = +v)),
        ),
        field('房間密碼', pass),
        check('只限雙向好友', friends, (v) => (friends = v)),
        note('房間最多持續 60 分鐘，主持人離開時關閉。只限已確認年齡並取得語音許可的星友。'),
        note(disclaimer),
        primary(
          '同意並開房',
          () =>
            showRoom('create', {
              title: text.value.trim(),
              kind,
              size,
              world,
              friends,
              password: pass.value,
              tag: subject,
            }),
          'headphones',
        ),
      ),
    ]);
  };
  const list = div('st-content');
  let seq = 0;
  const refresh = async () => {
    const v = ++seq;
    try {
      const data = await call('list', { p_data: { kind: filter, world: planet, tag: topic } });
      if (!valid() || v !== seq) return;
      if (!data.length) {
        list.replaceChildren(empty('目前沒有開放的房間', '可以開房邀請朋友，或稍後再看看。'));
        return;
      }
      list.replaceChildren(
        ...data.map((r) =>
          card(
            bar(
              stamp('audio-lines', kinds[r.kind]),
              tag(worldOf(ctx, r.world).name),
              r.tag && tag(titleOf(r.tag)),
              r.locked && icon('lock-keyhole', 17),
              r.friends && tag('好友限定'),
            ),
            el('h2', '', r.title),
            bar(
              small(r.count + ' 人在場 · ' + r.size + ' 個麥位'),
              span('grow'),
              soft('進房收聽', () => join(r), 'headphones'),
            ),
          ),
        ),
      );
    } catch (e) {
      if (valid()) list.replaceChildren(note(e.message), soft('重試', refresh));
    }
  };
  main.replaceChildren(
    title,
    div(
      'st-content',
      card(
        bar(stamp('lock-keyhole', '真人 · 加密語音'), span('grow'), primary('開房', create, 'plus')),
        drop('選擇房間類型', [['', '所有類型'], ...channels], filter, (v) => {
          filter = v;
          drawRandom();
          refresh();
        }),
        topic && topicLabel(ctx, topic, () => ctx.replace('rooms', filter)),
        planet &&
          quiet('目前只顯示「' + worldOf(ctx, planet).name + '」 · 清除', () => {
            planet = '';
            ctx.replace('rooms', filter);
          }),
      ),
      list,
    ),
  );
  const random = div('');
  list.before(random);
  const drawRandom = () => {
    random.replaceChildren();
    random.hidden = filter !== 'blind';
    if (!random.hidden)
      random.append(
        soft('隨機進入一間多人盲盒', () =>
          sheet('多人盲盒', [
            note(disclaimer),
            primary('同意並隨機加入', () => showRoom('random', { world: planet, tag: topic })),
          ]),
        ),
      );
  };
  drawRandom();
  await refresh();
}
