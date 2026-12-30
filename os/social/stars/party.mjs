// 遊戲派對。題目卡直接把內容攤開來，不用先點進去才知道在玩什麼。
import { el, div, span, small, button, img, icon } from '../ui.mjs';
import { category } from './catalog.mjs';
import { landscape, quiet, note } from './ui.mjs';
import { place } from './scene.mjs';
import { board } from './boards.mjs';

const line = (...n) => span('pp-line', ...n);
const blank = () => span('pp-blank');
// 每張牌：名稱、發布時帶入的題目、投票選項、牌面、佔用寬度
const prompts = [
  {
    name: '二選一',
    text: '你偏好哪一種旅行？',
    choices: ['慢慢逛一座城市', '一路搭火車看風景'],
    wide: true,
    face: (c) => [
      small('你偏好哪一種旅行？'),
      span('pp-versus', el('b', '', c.choices[0]), el('i', '', '或'), el('b', '', c.choices[1])),
    ],
  },
  {
    name: '故事接龍',
    text: '一家只在下雨時出現的書店，今天第一次在晴天開門。',
    face: (c) => [span('pp-story', c.text), line(blank())],
  },
  {
    name: '表情猜謎',
    text: '🌙 🚂 ☁️ 猜猜旅途的終點是哪裡？',
    face: () => [span('pp-emoji', '🌙', '🚂', '☁️'), small('猜猜旅途的終點')],
  },
  {
    name: '海龜湯',
    text: '寫下自己的謎面，讓大家用是非題來推理。',
    face: () => [
      span('pp-story', '你寫謎面，大家只能這樣問出湯底：'),
      span('pp-answers', el('b', '', '是'), el('b', '', '不是'), el('b', '', '無關')),
    ],
  },
  {
    name: '靈魂默契',
    text: '用三個詞形容心中的理想週末。',
    face: () => [small('理想週末，三個詞'), line(blank(), '＋'), line(blank(), '＋'), line(blank())],
  },
  {
    name: '性格拼圖',
    text: '有了新點子，你會先動手做還是先列計畫？',
    face: () => [small('有了新點子'), span('pp-pieces', el('b', '', '先動手做'), el('b', '', '先列計畫'))],
  },
  {
    name: '你了解我嗎',
    text: '猜猜看，我最近單曲循環的是哪一種歌？',
    face: () => [span('pp-story', '我最近單曲循環的是', blank())],
  },
  {
    name: '匿名問答',
    text: '問我一個關於興趣的問題。可以隨時跳過。',
    face: () => [span('pp-mark', '？'), small('問我一個興趣問題，隨時可以跳過')],
  },
  {
    name: '音樂派對',
    text: '為一個雨天的傍晚推薦一首歌。',
    face: () => [span('pp-vinyl'), small('為雨天的傍晚推薦一首歌')],
  },
];
// 餘溫裡已經做好的遊戲。說明照各遊戲現在真的能做的事寫。
const cover = (name) => 'games/covers/' + name + '.webp';
const tables = [
  ['誰是臥底', '和 AI 角色圍一桌', 'Undercover.html', cover('Undercover')],
  ['聲音遊樂場', '猜歌與盲配音，最多 8 人', '../vox-party/', '../vox-party/public/2.webp'],
  ['你畫我猜', '房號邀朋友，或和 AI 畫', 'DrawParty.html', cover('DrawParty')],
  ['迷霧劇場', '翻線索，找真相', 'Mystery.html', cover('Mystery')],
  ['狼人殺', '長夜之宴', 'Werewolf.html', cover('Werewolf')],
  ['跑團大廳', 'AI 主持，骰子決定', 'TrpgClub.html', cover('TrpgClub')],
  ['好友桌遊', 'WARMTH TABLE', 'Table.html', cover('Table')],
  ['AI 小遊戲工坊', '用文字做一個遊戲', 'GameCreator.html', cover('GameCreator')],
];
export function party(ctx) {
  const { main, open, go } = ctx;
  const b = board(ctx, { filter: 'party' });
  main.replaceChildren(
    place(
      'party',
      landscape(category.get('gaming')),
      ctx.heading('遊戲派對'),
      button(
        'st-place-copy',
        '雙人默契題',
        () => ctx.start('gaming'),
        el('h2', '', '雙人默契題'),
        small('配對後在加密會話裡一起作答'),
        span('st-cta', '找人作答', icon('chevron-right', 16)),
      ),
    ),
    div(
      'st-content',
      ctx.section('抽一張牌開場'),
      note('選好題目還能修改，確認發布後才會分享。'),
      div(
        'st-prompts',
        prompts.map((c, i) => {
          const card = button(
            'st-prompt' + (c.wide ? ' wide' : ''),
            c.name,
            () =>
              open('compose', {
                planet: 'together',
                kind: 'party',
                subject: c.name,
                text: c.text,
                choices: c.choices,
              }),
            span('pp-name', c.name),
            span('pp-face', c.face(c)),
          );
          card.dataset.paper = i % 4;
          return card;
        }),
      ),
      ctx.section(
        '坐下來玩一局',
        quiet('更多派對遊戲', () => go('Games.html'), 'gamepad-2'),
      ),
      div(
        'st-shelf',
        tables.map(([name, about, path, art]) =>
          button(
            'st-table',
            name,
            () => go(path),
            span('st-table-art', img(art)),
            el('b', '', name),
            small(about),
          ),
        ),
      ),
      ctx.section('正在玩的話題', quiet('更新', b.refresh, 'refresh-cw')),
      b.container,
    ),
  );
  return b.refresh();
}
