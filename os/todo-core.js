/* 待辦的共用邏輯（window.YWTodoCore，2026-12-17）
   設定 › 待辦與行事曆（os/Settings.dc.html）和工作空間（os/Workspace.html）用同一份：讀寫 /api/todos、時間怎麼寫、
   「TA（名字）幫你加的」怎麼寫、TA 的名字怎麼查。畫面各自畫，資料和說法只有這一份，不另外存第二份待辦。
     YWTodoCore.list(W)                    → Promise<待辦陣列>（GET /api/todos 的 todos）
     YWTodoCore.add(W, {title, due})       → POST /api/todos（due 是 ISO 字串，可省略）
     YWTodoCore.setDone(W, id, done)       → PUT /api/todos/:id {done}（TA 加的那件做完時，後端本來就會讓那位 TA 回一句）
     YWTodoCore.remove(W, id)              → DELETE /api/todos/:id（畫面要先問過）
     YWTodoCore.names(W, list, names)      → Promise<{角色 id: 名字}>：list 裡 TA 加的待辦還不知道名字的，讀一次 /api/characters；
                                              角色刪掉了就記成 ''（畫面只寫「TA」）
     YWTodoCore.byText(t, names)           → ''（你自己記的）｜'TA（名字）幫你加的'｜'TA 幫你加的'
     YWTodoCore.whenText(ms, now)          → 今天 15:00｜明天 09:00｜昨天 08:00｜12/20（六）10:00（跨年加年份）
     YWTodoCore.late(t, now)               → 有到期時間、還沒做、已經過了 */
(function () {
  'use strict';
  if (window.YWTodoCore) return;
  var enc = encodeURIComponent;
  function p2(x) { return (x < 10 ? '0' : '') + x; }
  function whenText(ms, now) {
    var d = new Date(ms), n = new Date(now == null ? Date.now() : now), hm = p2(d.getHours()) + ':' + p2(d.getMinutes());
    var day = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    if (day === 0) return '今天 ' + hm;
    if (day === 1) return '明天 ' + hm;
    if (day === -1) return '昨天 ' + hm;
    return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + '（' + '日一二三四五六'[d.getDay()] + '）' + hm;
  }
  function byOf(t) { return t && t.createdBy && t.createdBy !== 'user' ? String(t.createdBy) : ''; }
  function byText(t, names) {
    var by = byOf(t);
    if (!by) return '';
    var nm = names && Object.prototype.hasOwnProperty.call(names, by) ? names[by] : '';
    return nm ? 'TA（' + nm + '）幫你加的' : 'TA 幫你加的';
  }
  function late(t, now) { return !!(t && t.dueAt && t.doneAt == null && t.dueAt < (now == null ? Date.now() : now)); }
  function list(W) {
    return W.api('/api/todos').then(function (r) { return Array.isArray(r && r.todos) ? r.todos : []; });
  }
  function add(W, o) {
    var title = String((o && o.title) || '').trim();
    if (!title) return Promise.reject(new Error('待辦沒有內容'));
    return W.api('/api/todos', { method: 'POST', body: { title: title, due: (o && o.due) || undefined } });
  }
  function setDone(W, id, done) { return W.api('/api/todos/' + enc(id), { method: 'PUT', body: { done: !!done } }); }
  function remove(W, id) { return W.api('/api/todos/' + enc(id), { method: 'DELETE' }); }
  function names(W, todos, known) {
    var out = Object.assign({}, known || {}), need = (todos || []).some(function (t) { var b = byOf(t); return b && !Object.prototype.hasOwnProperty.call(out, b); });
    if (!need) return Promise.resolve(out);
    return W.api('/api/characters').then(function (cs) {
      (Array.isArray(cs) ? cs : []).forEach(function (c) { if (c && c.id) out[c.id] = String(c.name || ''); });
    }, function () { /* 名字讀不到就寫 TA */ }).then(function () {
      (todos || []).forEach(function (t) { var b = byOf(t); if (b && !Object.prototype.hasOwnProperty.call(out, b)) out[b] = ''; });
      return out;
    });
  }
  window.YWTodoCore = { list: list, add: add, setDone: setDone, remove: remove, names: names, byText: byText, byOf: byOf, whenText: whenText, late: late };
})();
