window.NC = window.NC || {};
NC.phoneTabs = [['feed', '動態'], ['chat', '群聊'], ['forum', '論壇']];
NC.KIND_NAMES = { gossip: '八卦', help: '求助', tip: '爆料' };

NC.phoneFeedView = function (s, ph) {
  var posted = ph.posted === s.day;
  var h = `<p><button class='mini' data-act='phonePost' ${posted ? 'disabled' : ''}>發一則動態（今天${posted ? '已發' : '可發'}）</button></p><ul class='plist'>`;
  ph.feed.forEach(function (f) {
    h += `<li><b>${f.who}</b>：${f.text}<span class='small'>第 ${f.day} 天</span></li>`;
  });
  if (!ph.feed.length) h += `<li class='tag'>還沒有動態，睡一覺後會刷出新的。</li>`;
  return h + `</ul>`;
};

NC.phoneChatView = function (s, ph) {
  var h = '';
  NC.GROUPS.forEach(function (g) {
    var left, spoke, dis;
    if (!g.need(s)) return;
    left = !!ph.left[g.id];
    spoke = ph.spoke[g.id] === s.day;
    dis = spoke ? 'disabled' : '';
    h += `<div class='homecard'><b>${g.name}</b>${left ? ' · 已退群' : ''}`;
    if (left) {
      h += `<p><button class='mini' data-act='phoneLeave' data-g='${g.id}'>重新加入</button></p></div>`;
      return;
    }
    (ph.chat[g.id] || []).slice(0, 4).forEach(function (m) {
      h += `<span class='small'>${m.who}：${m.text}</span>`;
    });
    h += `<p><button class='mini' data-act='phoneChat' data-g='${g.id}' data-mode='chat' ${dis}>發言</button> `
      + `<button class='mini' data-act='phoneChat' data-g='${g.id}' data-mode='photo' ${dis}>發圖</button> `
      + `<button class='mini' data-act='phoneChat' data-g='${g.id}' data-mode='lurk' ${dis}>潛水</button> `
      + `<button class='mini' data-act='phoneLeave' data-g='${g.id}'>退群</button></p></div>`;
  });
  return h || `<p class='tag'>還沒有群組。</p>`;
};

NC.phoneForumView = function (s, ph) {
  var h = `<p class='tag'>論壇消息真假參半，爆料帖只有大約一半會成真。</p><ul class='plist'>`;
  ph.forum.forEach(function (it, i) {
    var btn = '';
    if (it.kind === 'help') {
      btn = `<button class='mini' data-act='phoneReply' data-i='${i}' ${it.done || ph.replied === s.day ? 'disabled' : ''}>${it.done ? '已回覆' : '認真回覆'}</button>`;
    }
    h += `<li><span class='cat'>${NC.KIND_NAMES[it.kind] || '帖子'}</span>${it.text}<span class='small'>第 ${it.day} 天</span>${btn}</li>`;
  });
  if (!ph.forum.length) h += `<li class='tag'>論壇還很冷清，睡一覺後會有新帖子。</li>`;
  return h + `</ul>`;
};

NC.phonePanel = function () {
  var s = NC.state, ph, h;
  NC.initPhone(s); ph = s.phone;
  h = `<div class='district'><h3>手機</h3><p><button class='mini' data-act='phoneToggle'>${ph.open ? '收起手機' : '打開手機'}</button>`;
  if (!ph.open) return h + `</p></div>`;
  NC.phoneTabs.forEach(function (t) {
    h += ` <button class='mini ${ph.tab === t[0] ? 'here' : ''}' data-act='phoneTab' data-t='${t[0]}'>${t[1]}</button>`;
  });
  h += `</p>`;
  if (ph.tab === 'feed') h += NC.phoneFeedView(s, ph);
  else if (ph.tab === 'chat') h += NC.phoneChatView(s, ph);
  else h += NC.phoneForumView(s, ph);
  return h + `</div>`;
};

// 手機隨身攜帶，每個地點都能打開
NC.DISTRICTS.forEach(function (d) {
  d.places.forEach(function (pl) { NC.addPanel(pl.id, NC.phonePanel); });
});
