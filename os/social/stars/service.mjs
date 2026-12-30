import { emptyProfile, maxInterests, exampleInterests, selection } from './planets.mjs';
import { faces, rooms, faceDefault, roomDefault } from './outfit.mjs';
import { risky } from '../safety.mjs';

const rev = 1;
const exampleProfile = () => ({
  ...emptyProfile(),
  alias: '星野',
  symbol: faces.write(faceDefault),
  cover: rooms.write(roomDefault),
  intro: '把日常收藏在星星裡。',
  lang: '日語',
  mbti: 'INFP',
  style: 1,
  tags: exampleInterests.map((id) => ({ ...selection(id), match: true })),
});
export const exampleMail = [
  ['music', '音樂信', '如果可以把今天的心情變成一首歌，你會選擇哪一首？'],
  ['daily', '心情信', '晚歸的公車開過一間亮著燈的花店，忽然很想把這一刻寄給你。'],
  ['books', '每日主題信', '哪一句自己寫過的話，你希望未來的你還記得？'],
  ['gaming', '故事信', '我在自己的小島上蓋了一間沒有門的圖書館，讓所有路過的人都能進來。'],
  ['calm', '匿名祝福', '希望你明天醒來的時候，發現剛好還有半小時可以賴床。'],
];
const sample = (id, planet, kind, subject, text) => ({
  id,
  planet,
  kind,
  subject,
  text,
  anonymous: true,
  alias: '匿名旅人',
  likes: 0,
  count: 0,
  created: new Date().toISOString(),
  replies: [],
  sample: true,
});
function device() {
  const posts = [
    sample('s1', 'music', 'post', '', '最近開始整理自己的深夜歌單，有沒有適合雨天聽的日文歌？'),
    sample('s2', 'daily', 'post', '', '隔著車窗看城市的燈慢慢亮起來，像在看星圖。'),
    {
      ...sample(
        's4',
        'acg',
        'post',
        '本週主題',
        '最近開始整理自己的動畫收藏！最喜歡的是那些畫著海邊車站的場景。',
      ),
      alias: '白瀨',
      likes: 128,
    },
    {
      ...sample('s5', 'art', 'post', '', '畫了一扇月光照進來的窗，替小屋添了一盆新葉子。'),
      mine: true,
      alias: '星野',
    },
    sample('s3', 'gaming', 'party', '故事接龍', '當最後一班列車開往星空時，窗外忽然出現了一座圖書館。'),
    ...exampleMail.map(([planet, topic, text], i) => sample('letter' + i, planet, 'letter', topic, text)),
  ];
  return {
    rev,
    home: {
      profile: exampleProfile(),
      eligible: false,
      protected: false,
      voice: false,
      joined: [],
      clubs: [],
    },
    posts,
    hidden: [],
  };
}
function safe(value, limit) {
  if (typeof value !== 'string' || value.length > limit || risky(value, true))
    throw new Error('請調整字數或移除聯絡方式與敏感資訊');
}
export function client({ preview, L, valid, storageKey }) {
  let local = preview ? device() : null,
    home;
  const key = storageKey + '.stars.1';
  if (preview)
    try {
      const stored = JSON.parse(localStorage.getItem(key));
      if (stored?.rev === rev && Array.isArray(stored.home?.profile?.tags) && Array.isArray(stored.posts))
        local = stored;
    } catch {}
  const guard = () => {
    if (!valid()) throw new Error('帳號已變更，請重新開啟');
  };
  function save() {
    guard();
    if (!preview) return;
    try {
      localStorage.setItem(key, JSON.stringify(local));
    } catch {
      throw new Error('本機儲存空間不足，變更僅保留至關閉頁面。');
    }
  }
  const confirm = (data) => {
    guard();
    if (!data || !Array.isArray(data.joined)) throw new Error('暫時無法載入星球，請重試。');
    home = { ...data, profile: { ...emptyProfile(), ...(data.profile || {}) } };
    if (preview)
      home.counts = {
        following: 256,
        followers: 384,
        posts: local.posts.filter((p) => p.mine && !['chat', 'letter', 'question'].includes(p.kind)).length,
      };
    return home;
  };
  const remote = async (fn, action, args) => {
    guard();
    const remoteData = { p_action: action, ...args };
    if (
      home?.scope &&
      ['planet', 'stars'].includes(fn) &&
      [
        'post',
        'reply',
        'invite',
        'accept',
        'attend',
        'like',
        'vote',
        'save',
        'follow',
        'request',
        'join',
        'settings',
        'listing',
      ].includes(action)
    ) {
      remoteData.p_data = { ...args.p_data, expected_scope: home.scope };
    }
    const data = await L.rpc(fn, remoteData);
    guard();
    return data;
  };
  async function stars(action = 'home', args = {}) {
    guard();
    if (!preview) {
      const data = await remote('stars', action, args);
      return ['home', 'save', 'join', 'leave', 'request', 'settings', 'cancel', 'listing'].includes(action)
        ? confirm(data)
        : data;
    }
    const { p_data: profile, p_planet: planet } = args;
    if (action === 'save') {
      if (!Array.isArray(profile.tags) || profile.tags.length > maxInterests)
        throw new Error('最多可選 ' + maxInterests + ' 項興趣');
      safe(profile.alias, 20);
      safe(profile.intro, 120);
      safe(profile.lang, 36);
      local.home.profile = {
        ...structuredClone(profile),
        version: profile.version + 1,
        discoverable: false,
        requests: false,
      };
    } else if (action === 'join') {
      if (!local.home.joined.includes(planet)) local.home.joined.push(planet);
    } else if (action === 'leave') local.home.joined = local.home.joined.filter((k) => k !== planet);
    else if (['people', 'followers', 'following', 'members'].includes(action)) return [];
    else if (action !== 'home') throw new Error('登入餘溫後才可使用聯機服務');
    if (action !== 'home') save();
    return confirm(structuredClone(local.home));
  }
  async function planet(action = 'list', { planet, id, data = {}, before } = {}) {
    guard();
    if (!preview)
      return remote('planet', action, { p_planet: planet, p_ref: id, p_data: data, p_before: before });
    if (action === 'meetings') return [];
    if (action === 'list') {
      const filter = data.filter || 'all';
      const shown = local.posts.filter((p) => {
        if (
          (planet && p.planet !== planet) ||
          (before && p.created >= before) ||
          (data.tag && p.tag !== data.tag)
        )
          return false;
        switch (filter) {
          case 'mine':
            return p.mine && !['letter', 'question', 'chat'].includes(p.kind);
          case 'out':
            return p.kind === 'letter' && p.mine;
          case 'mail':
            return p.kind === 'letter' && !p.mine && !p.skipped;
          case 'questions':
          case 'following':
            return false;
          case 'chat':
            return p.kind === 'chat' && planet;
          case 'events':
            return p.kind === 'event';
          case 'saved':
            return p.saved;
          case 'party':
          case 'radio':
            return p.kind === filter;
        }
        return (
          !['chat', 'letter', 'question'].includes(p.kind) &&
          (filter !== 'joined' || home.joined.includes(p.planet))
        );
      });
      return structuredClone(shown.slice(0, 20));
    }
    let p = local.posts.find((post) => post.id === id);
    if (action === 'post') {
      safe(data.text, 500);
      if (!data.text.trim()) throw new Error('請寫下想分享的內容');
      const now = new Date().toISOString();
      p = {
        ...data,
        planet,
        id: crypto.randomUUID(),
        mine: true,
        anonymous: true,
        alias: '我',
        likes: 0,
        count: 0,
        created: now,
        opens: data.subject === '未來信' ? data.starts : now,
        replies: [],
        votes: data.choices?.map(() => 0),
      };
      local.posts.unshift(p);
    } else if (action === 'erase_reply') {
      for (const item of local.posts) {
        item.replies = item.replies.filter((r) => r.id !== id);
        item.count = item.replies.length;
      }
    } else if (!p) throw new Error('內容不存在');
    else if (action === 'view') return structuredClone(p);
    else if (action === 'erase') local.posts = local.posts.filter((post) => post.id !== id);
    else if (action === 'reply') {
      safe(data.text, 220);
      p.replies.push({
        id: crypto.randomUUID(),
        text: data.text,
        mine: true,
        created: new Date().toISOString(),
      });
      p.count = p.replies.length;
    } else if (action === 'vote') {
      if (p.myVote) p.votes[p.myVote - 1]--;
      p.myVote = data.option;
      p.votes[p.myVote - 1]++;
    } else if (action === 'attend' || action === 'unattend') {
      p.attending = action === 'attend';
      p.going = Number(p.attending);
    } else if (action === 'like' || action === 'unlike') {
      p.liked = action === 'like';
      p.likes = Number(p.liked);
    } else if (action === 'save' || action === 'unsave') p.saved = action === 'save';
    else if (action === 'skip') p.skipped = true;
    else if (['report', 'block'].includes(action)) local.posts = local.posts.filter((post) => post.id !== id);
    else throw new Error('這項操作需要登入餘溫');
    save();
    return structuredClone(p);
  }
  return {
    stars,
    planet,
    get home() {
      return home;
    },
    get profile() {
      return home.profile;
    },
    get joined() {
      return home.joined;
    },
    clear() {
      if (!preview) return;
      localStorage.removeItem(key);
      local = device();
      confirm(structuredClone(local.home));
    },
  };
}
