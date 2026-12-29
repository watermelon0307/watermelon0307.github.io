import { el, div, span, small, icon, action, input, button, primary, row, toast } from '../ui.mjs';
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
  empty,
  worldOf,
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
  sing: '清唱交流',
};
const channels = Object.entries(kinds);
const disclaimer =
  '加入後收聽加密語音。聲音可能透露身分，請勿錄音或轉播。開啟麥克風需要你另外同意。房間文字可由平台審核。';
export async function rooms(ctx, config = {}) {
  const { main, api, valid, preview, sheet, L, close } = ctx;
  const gate = secured(ctx, '真人語音房間');
  const preset = typeof config === 'string' ? config : '';
  const topic = config?.tag;
  let filter = preset,
    planet = config?.planet || '';
  const title = ctx.heading('語音房間', action('refresh-cw', '重新整理房間', ctx.refreshPage));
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
        card(
          stamp('headphones', '宇宙語音聊天室'),
          note('6、8 或 12 個麥位，可先收聽，由主持人依序邀請上麥。'),
          ...channels.map(([k, name]) =>
            bar(icon(k === 'radio' ? 'radio' : 'audio-lines', 16), span('grow', name)),
          ),
        ),
        gate || note('目前帳號未取得語音許可。可以繼續使用允許的文字功能。'),
        row('orbit', '興趣星球', '瀏覽主題與討論', () => ctx.open('planets')),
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
        note('房間最多持續 60 分鐘，主持人離開時關閉。只開放同一核驗群組內有語音許可的成員。'),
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
        list.replaceChildren(empty('目前沒有開放的房間', '可開啟房間邀請同組的朋友，或稍後再看看。'));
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
