window.NC = window.NC || {};
NC.pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
NC.NPC_NAMES = ['小米', '阿凱', '夜貓', 'Luna', '老陳', '阿霓', 'K仔', '小夏'];
NC.FEED_LINES = {
  fin: ['看到財經新聞了，今天股市要熱鬧了。', '又是錢包受傷的一天……', '有人研究過這則新聞嗎？'],
  ent: ['娛樂圈每天都在演大戲。', '這個瓜我先吃為敬。', '粉絲們先冷靜一點。'],
  soc: ['住在這座城市每天都有新鮮事。', '舊巷那邊最近好熱鬧。', '出門記得看新聞。'],
  tech: ['瀾核又搞事情了，大家怎麼看？', '義體什麼時候能便宜點啊。', '全息設備真的好用嗎？'],
  wx: ['天氣預報看了嗎？出門小心。', '這種天氣最適合窩在家。', '海邊今晚說不定有好看的。']
};
// need 回傳群組是否對目前的玩家開放
NC.GROUPS = [
  { id: 'work', name: '同事群', need: function (s) { return !!(s.work && s.work.job); }, lines: ['聽說下個月有人事調動。', '今天老闆又開會了。', '誰要訂下午茶？', '週報誰交了？'] },
  { id: 'friends', name: '好友群', need: function () { return true; }, lines: ['今晚有人想去夜市嗎？', '我剛看到一隻超可愛的貓。', '週末去海邊吧？', '最近好累，想放假。'] },
  { id: 'fans', name: '粉絲群', need: function (s) { return !!(s.ent && s.ent.stage >= 2); }, lines: ['今天有行程嗎？大家加油！', '新歌什麼時候出？', '守護我們的藝人！', '昨天的直播太好看了。'] }
];
NC.FORUM_GOSSIP = ['有人在夜市看到疑似藝人的身影。', '聽說瀾核最近在招一批神秘的研究員。', '舊巷地下好像真的有一座舊避難所。', '海邊昨晚有人看到發光的東西。'];
NC.FORUM_HELP = ['求助：夜市擺攤需要什麼證件？', '求助：想轉行，有推薦的課程嗎？', '求助：養的貓不肯吃飯怎麼辦？', '求助：房東一直不修水管，怎麼辦？'];

NC.initPhone = function (s) {
  if (!s.phone) s.phone = { open: false, tab: 'feed', feed: [], chat: {}, forum: [], posted: 0, spoke: {}, replied: 0, tip: null, left: {} };
};

// 每日結算：先兌現昨天的股市爆料，再刷出新的動態、群聊與論壇帖子
NC.dayHooks.push(function (s) {
  NC.initPhone(s);
  var ph = s.phone, lines = [], items = (s.news && s.news.items) || [], posts = [], forum = [], st = s.stocks, k, pool, id, old, up, n;
  if (ph.tip && ph.tip.real && st && st.prices[ph.tip.id] != null) {
    id = ph.tip.id;
    k = NC.stockById(id);
    old = st.prices[id];
    up = Math.min(old * 1.12, st.prev[id] * 1.2);
    st.prices[id] = NC.r2(up);
    st.hist[id][st.hist[id].length - 1] = st.prices[id];
    if (k) lines.push('論壇的爆料成真了：' + k.name + '今天被額外拉升。');
  }
  ph.tip = null;
  for (n = 0; n < 3 && items.length; n++) {
    k = NC.pick(items);
    posts.push({ who: NC.pick(NC.NPC_NAMES), text: NC.pick(NC.FEED_LINES[k.cat] || NC.FEED_LINES.soc), day: s.day });
  }
  ph.feed = posts.concat(ph.feed).slice(0, 12);
  NC.GROUPS.forEach(function (g) {
    var add = [];
    if (!g.need(s) || ph.left[g.id]) return;
    add.push({ who: NC.pick(NC.NPC_NAMES), text: NC.pick(g.lines), day: s.day });
    add.push({ who: NC.pick(NC.NPC_NAMES), text: NC.pick(g.lines), day: s.day });
    ph.chat[g.id] = add.concat(ph.chat[g.id] || []).slice(0, 8);
  });
  forum.push({ kind: 'gossip', text: '八卦：' + NC.pick(NC.FORUM_GOSSIP), day: s.day });
  forum.push({ kind: 'help', text: NC.pick(NC.FORUM_HELP), day: s.day, done: false });
  if (s.player.reputation >= 75) forum.push({ kind: 'gossip', text: '熱議：最近風頭很盛的那位市民，到底什麼來頭？', day: s.day });
  if (s.player.reputation <= 25) forum.push({ kind: 'gossip', text: '爆料：有人說某位市民的名聲已經臭了。', day: s.day });
  if (s.ent && s.ent.scandal) forum.push({ kind: 'gossip', text: '吃瓜：有藝人被拍到不該拍的畫面，網友都在等回應。', day: s.day });
  if (Math.random() < 0.4) {
    pool = NC.STOCKS.filter(function (x) { return x.id !== 'MYCO'; });
    k = NC.pick(pool);
    ph.tip = { id: k.id, real: Math.random() < 0.5, day: s.day };
    forum.push({ kind: 'tip', text: '爆料：聽說' + k.name + '要被收購，真假不明，自行判斷。', day: s.day });
  }
  ph.forum = forum.concat(ph.forum).slice(0, 10);
  return lines;
});
