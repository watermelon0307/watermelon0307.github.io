window.NC = window.NC || {};
NC.actions = NC.actions || {};

NC.actions.phoneToggle = function () {
  NC.initPhone(NC.state);
  NC.state.phone.open = !NC.state.phone.open;
};

NC.actions.phoneTab = function (d) {
  NC.initPhone(NC.state);
  if (['feed', 'chat', 'forum'].indexOf(d.t) >= 0) NC.state.phone.tab = d.t;
};

NC.actions.phonePost = function () {
  var s = NC.state, ph, gain, msg;
  NC.initPhone(s); ph = s.phone;
  if (ph.posted === s.day) { NC.addLog('今天已經發過動態了。'); return; }
  ph.posted = s.day;
  NC.change('mood', 2);
  msg = '你發了一則動態，收到幾個讚。';
  if (NC.initEnt) {
    NC.initEnt(s);
    if (s.ent.stage >= 1) {
      gain = 3 + Math.round(Math.random() * 8);
      s.ent.fans += gain;
      msg += '粉絲 +' + gain + '。';
      if (NC.entStage) NC.entStage(s.ent);
    }
  }
  if (Math.random() < 0.08) {
    NC.change('reputation', -2);
    NC.change('mood', -4);
    msg += '但發言被網友斷章取義，扒了你的皮。';
  }
  ph.feed.unshift({ who: '我', text: '（你的動態）今天也在新霓市活著。', day: s.day });
  ph.feed = ph.feed.slice(0, 12);
  NC.addLog(msg);
};

NC.actions.phoneChat = function (d) {
  var s = NC.state, ph, g = null, i, bad, label;
  NC.initPhone(s); ph = s.phone;
  for (i = 0; i < NC.GROUPS.length; i++) if (NC.GROUPS[i].id === d.g) g = NC.GROUPS[i];
  if (!g || !g.need(s) || ph.left[g.id]) return;
  if (ph.spoke[g.id] === s.day) { NC.addLog('今天已經在' + g.name + '互動過了。'); return; }
  ph.spoke[g.id] = s.day;
  if (d.mode === 'lurk') { NC.addLog('你在' + g.name + '默默潛水看了一圈。'); return; }
  bad = Math.random() < (d.mode === 'chat' ? 0.1 : 0.05);
  label = d.mode === 'photo' ? '（你發了一張照片）' : '（你發言了）';
  ph.chat[g.id] = [{ who: '我', text: label, day: s.day }].concat(ph.chat[g.id] || []).slice(0, 8);
  if (bad) {
    NC.change('reputation', -2);
    NC.change('mood', -3);
    NC.addLog('你在' + g.name + '說錯了話，被截圖傳開，輿論有點失控。');
    return;
  }
  NC.change('mood', d.mode === 'photo' ? 1 : 2);
  if (g.id === 'work') {
    NC.initWork(s);
    s.work.mate = NC.clamp(s.work.mate + 3, 0, 100);
    NC.addLog('你在同事群聊得很開心，同事好感 +3。');
  } else if (g.id === 'fans' && NC.initEnt) {
    NC.initEnt(s);
    s.ent.fans += 5;
    if (NC.entStage) NC.entStage(s.ent);
    NC.addLog('你和粉絲們互動了一下，粉絲 +5。');
  } else {
    NC.addLog('你在' + g.name + '聊了幾句，心情不錯。');
  }
};

NC.actions.phoneLeave = function (d) {
  var s = NC.state, ph;
  NC.initPhone(s); ph = s.phone;
  ph.left[d.g] = !ph.left[d.g];
  NC.addLog(ph.left[d.g] ? '你退出了一個群組，耳根清淨了。' : '你重新加入了群組。');
};

NC.actions.phoneReply = function (d) {
  var s = NC.state, ph, it;
  NC.initPhone(s); ph = s.phone;
  it = ph.forum[parseInt(d.i, 10)];
  if (!it || it.kind !== 'help' || it.done) return;
  if (ph.replied === s.day) { NC.addLog('今天已經回覆過求助帖了。'); return; }
  ph.replied = s.day;
  it.done = true;
  NC.change('reputation', 1);
  NC.change('mood', 1);
  NC.addLog('你認真回覆了一則求助帖，被點了好幾個讚，聲望 +1。');
};
