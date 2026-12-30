// 本機預覽資料。聯機頁面永不混入範例人物、訊息或申請。
const people = [
  ['chuan', '小川', 'asakuraminato', '正在聽音樂', '音樂 旅行'],
  ['mio_0027', 'Mio', 'duheng', '在線', '二次元 日語學習 音樂 OC創作'],
  ['winter', '冬眠', 'cat', '今天也想睡覺', '貓咪 攝影'],
  ['sky', '青空', 'zero', '遊戲中', '遊戲 動漫'],
  ['summer', '夏糖', 'xiatang', '學習中', '日語學習'],
  ['moon', '望月', 'lingyao', '忙碌', '創作 繪畫'],
  ['ye', '葉子', 'jiangyubai', '在線', '攝影 旅行'],
  ['wind', '風鈴', 'wuyan', '離開', '閱讀'],
  ['sea', '海洋', 'jiangyu', '在線', '電影'],
  ['haze', '薄霧', 'herl', '在線', '創作'],
  ['alan', '阿嵐', 'guwenzhou', '休息中', '運動'],
];
const names = '星 月 晴 夜 海 松 夏 白 南 春 青 暮'.split(' ');
const suffix = '澄 音 雨 見 禾 露 棠 空 川 凪 野'.split(' ');
function demoUser([id, nickname, picture, status, tags]) {
  return { id, nickname, picture, status, tags, kind: '好友' };
}
export function example() {
  const friends = people.map(demoUser);
  for (let i = 0; friends.length < 128; i++) {
    const p = people[i % people.length];
    friends.push(
      demoUser([
        'warmth_' + (100 + i),
        names[Math.floor(i / suffix.length)] + suffix[i % suffix.length],
        null,
        i % 3 ? '離線' : '在線',
        p[4],
      ]),
    );
  }
  friends.forEach((f, i) => {
    f.game = i >= 3 && i < 39;
  });
  const agents =
    '芝芝 布嚕 星野 椿 暖暖 青鳥 丸子 白夜 雪乃 澪音 茶茶 朔月 知夏 晨曦 白露 星塵 小滿 立冬 藍莓 流光 晚風 薄荷 柚子 泡泡'
      .split(' ')
      .map((nickname, i) => ({
        id: 'ai_' + i,
        nickname,
        kind: 'AI 角色',
        tags: 'AI 角色',
        status: 'AI 角色',
      }));
  const anon = '雲朵 白鯨 月光 落葉 遠山'
    .split(' ')
    .map((nickname, i) => ({ id: 'echo_' + i, nickname, kind: '匿名', status: '臨時身分' }));
  const candidates = [
    ['yuzu', '柚子汽水', 'liwei', '想一起練習日語！', '日語學習 音樂'],
    ['mori', '森森', 'izawaseiya', '我是動漫研究社的森森', '動漫 遊戲'],
    ['lumi', '流螢', 'aetheran', '創作者交流中心', '攝影 旅行 創作'],
    ['yuki', '雪晴', 'gen', '日語自習室', '日語學習 繪畫'],
    ['kaze', '風見', 'peijin', '共同遊玩過五子棋', '遊戲 音樂'],
  ].map(demoUser);
  return {
    me: demoUser(['nana_0816', '小夏', 'xiatang', '在線', '繪畫 音樂 日語學習']),
    friends,
    agents,
    anon,
    candidates,
    requests: candidates.slice(0, 2).map((from) => ({ id: from.id, from, note: from.status })),
    rooms: [
      ['assistant', '餘溫助手', '歡迎探索餘溫的新功能。', '現在', 1, 'AI 角色'],
      ['anime', '動漫研究社', '大家最近在看什麼動畫？', '21:36', 12, '群組'],
      ['mio_0027', 'Mio', '分享了一張照片', '21:28', 2, '好友'],
      ['echo_0', '匿名信箱', '收到一封新的匿名留言', '21:20', 1, '匿名'],
      ['create', '創作者交流中心', '有人分享了一份新作品', '20:45', 0, '群組'],
      ['chuan', '小川', '晚點一起聽歌嗎？', '19:15', 0, '好友'],
    ].map(([id, name, text, time, unread, kind]) => ({
      id,
      name,
      text,
      time,
      unread,
      kind,
      ...(id === 'anime' && {
        members: ['mio_0027', 'sky', 'winter', 'chuan', 'wind'],
        notice: '本週新番討論，聊劇情前記得標註雷點。',
      }),
      ...(id === 'create' && {
        members: ['moon', 'mio_0027', 'ye'],
        notice: '本週創作題目是「雨後的城市」。',
      }),
    })),
    posts: [
      {
        id: 'morning',
        user: 'mio_0027',
        text: '今天的天空，是溫柔的粉紫色 ☁️',
        image: 'pinkfog-day',
        time: '12 分鐘前',
        likes: 12,
        comments: ['像一幅水彩畫！', '這個顏色好美。'],
      },
      {
        id: 'song',
        user: 'chuan',
        text: '戴上耳機，散步去。',
        time: '36 分鐘前',
        likes: 8,
        comments: ['好適合傍晚！'],
      },
      {
        id: 'nap',
        user: 'winter',
        text: '下午的陽光好適合睡午覺。',
        time: '1 小時前',
        likes: 6,
        comments: [],
      },
    ],
  };
}
export function initial(preview) {
  const state = { notes: {}, stars: [], groups: [], ignored: [], spaces: {}, status: '在線' };
  if (!preview) return state;
  return {
    ...state,
    stars: ['chuan', 'mio_0027', 'winter'],
    groups: ['同學', '創作夥伴', '日語學習', '音樂同好', '動漫研究社', '攝影', '旅行', '讀書會'].map(
      (name, i) => ({ name, ids: [people[i][0], people[i + 1][0]], symbol: i, tint: i % 6 }),
    ),
    accepted: [],
    removed: [],
    blocked: [],
    outgoing: [],
    dismissed: [],
    read: [],
    threads: {},
    rooms: [],
    liked: [],
    posts: [],
    comments: {},
    reports: [],
    echo: [],
  };
}
export function project(data, state) {
  const hidden = new Set([...state.blocked, ...state.removed]);
  const visible = (f) => !hidden.has(f.id);
  const friends = [...data.friends, ...data.candidates.filter((f) => state.accepted.includes(f.id))].filter(
    visible,
  );
  const requests = data.requests.filter(
    (r) => visible(r) && !state.dismissed.includes(r.id) && !state.accepted.includes(r.id),
  );
  const rooms = [...state.rooms, ...data.rooms]
    .filter(visible)
    .map((r) => {
      const recent = state.threads[r.id]?.at(-1);
      return {
        ...r,
        unread: state.read.includes(r.id) ? 0 : r.unread,
        text: recent?.text ?? r.text,
        time: recent?.time ?? r.time,
        at: recent?.at || 0,
      };
    })
    .sort((a, b) => b.at - a.at);
  return {
    ...data,
    friends,
    requests,
    rooms,
    anon: data.anon.filter(visible),
    posts: [...state.posts, ...data.posts].filter((p) => !hidden.has(p.user)),
  };
}
export function search(list, notes, q, rank) {
  const key = q.trim().toLowerCase();
  return list.filter((f) =>
    [f.id, f.nickname, f.remark, f.tags, f.label, notes[f.id]?.alias, notes[f.id]?.tags].some(
      (s) => s && (s.toLowerCase().includes(key) || rank?.(s)),
    ),
  );
}
export function move(groups, from, to) {
  if (from === to || from < 0 || to < 0 || from >= groups.length || to >= groups.length) return;
  groups.splice(to, 0, groups.splice(from, 1)[0]);
}
