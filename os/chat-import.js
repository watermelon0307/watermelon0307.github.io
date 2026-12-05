/* 讀別的 AI App 匯出的聊天記錄 → window.YWChatImport（角色創建的「從 DeepSeek 匯入」用）
   支援
   - DeepSeek 官方匯出（設定 → 資料管理 → 匯出資料）：ZIP 或裡面的 conversations.json
       每段對話是一棵 mapping 樹（重新生成會分岔），訊息內容在 message.fragments[]：
       REQUEST＝你說的、RESPONSE＝DeepSeek 回的、THINK＝深度思考（不帶進來）、SEARCH／TOOL_*＝搜尋工具（略過）
       分岔時走「最後一次更新」那條：有 current_node 就從它往上找，沒有就挑時間最新的末端
   - 同樣是 mapping 樹的 ChatGPT 匯出（message.author.role＋content.parts）
   - 一般的 JSON：[{ role, content }]、{ messages:[…] }、{ conversations:[…] }
   - 直接貼上的文字：「我：…」「DeepSeek：…」「角色名：…」這種一行一個人開頭的格式；沒有人名的就整段當成一份資料
   回傳的對話：{ id, title, at, updated, model, messages:[{ role:'user'|'ai', text, at }], source }
   全部在這台裝置上處理。 */
(function () {
  'use strict';
  if (window.YWChatImport) return;
  var isObj = function (v) { return v && typeof v === 'object' && !Array.isArray(v); };
  var str = function (v) { return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''; };
  function ts(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return v < 1e12 ? Math.round(v * 1000) : Math.round(v);
    var n = Date.parse(String(v).replace(/(\.\d{3})\d+/, '$1'));
    return isNaN(n) ? 0 : n;
  }
  function textOf(v) {
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v.map(textOf).filter(function (x) { return x && x.trim(); }).join('\n\n');
    if (isObj(v)) {
      if (Array.isArray(v.parts)) return textOf(v.parts);
      if (typeof v.text === 'string') return v.text;
      if (typeof v.content === 'string' || Array.isArray(v.content)) return textOf(v.content);
    }
    return '';
  }
  function roleOf(v) {
    var r = String(isObj(v) ? (v.role || v.name || '') : v || '').toLowerCase();
    if (/^(user|human|me|request|我|用户|用戶)$/.test(r)) return 'user';
    if (/^(assistant|ai|bot|model|response|deepseek|chatgpt|gpt)$/.test(r)) return 'ai';
    if (/^(system|tool)$/.test(r)) return 'skip';
    return '';
  }

  // 一個節點（或一則訊息）→ 0～2 則訊息（DeepSeek 偶爾把一問一答放在同一個節點）
  function fromMessage(m) {
    if (!isObj(m)) return [];
    var at = ts(m.inserted_at || m.create_time || m.created_at || m.timestamp || m.time);
    if (Array.isArray(m.fragments)) {
      var u = [], a = [];
      m.fragments.forEach(function (f) {
        if (!isObj(f)) return;
        var t = String(f.type || '').toUpperCase(), c = textOf(f.content);
        if (!c.trim()) return;
        if (t === 'REQUEST' || t === 'USER' || t === 'HUMAN') u.push(c);
        else if (t === 'RESPONSE' || t === 'ASSISTANT' || t === 'AI') a.push(c);
        // THINK（思考過程）、SEARCH、TOOL_*、FILE：不帶進來
      });
      var out = [];
      if (u.length) out.push({ role: 'user', text: u.join('\n\n').trim(), at: at });
      if (a.length) out.push({ role: 'ai', text: a.join('\n\n').trim(), at: at });
      return out;
    }
    var role = roleOf(m.author || m.role || m.sender || m.from || m.speaker);
    if (role === 'skip') return [];
    var text = textOf(m.content != null ? m.content : m.text != null ? m.text : m.message).trim();
    if (!text) return [];
    if (!role) role = 'ai';
    return [{ role: role, text: text, at: at }];
  }

  function walkMapping(map, current) {
    var nodes = {}, keys = Object.keys(map);
    keys.forEach(function (k) {
      var n = map[k]; if (!isObj(n)) return;
      nodes[k] = { k: k, parent: n.parent != null ? String(n.parent) : '', kids: Array.isArray(n.children) ? n.children.map(String) : [], msg: n.message, t: isObj(n.message) ? ts(n.message.inserted_at || n.message.create_time) : 0 };
    });
    var up = function (k) {
      var path = [], seen = {}, c = nodes[k];
      while (c && !seen[c.k]) { seen[c.k] = 1; path.push(c); c = c.parent ? nodes[c.parent] : null; }
      return c ? null : path.reverse();   // 繞圈的不算
    };
    var path = current && nodes[current] ? up(String(current)) : null;
    if (!path) {
      var best = null, bt = -1;
      Object.keys(nodes).forEach(function (k) {
        var n = nodes[k];
        if (n.kids.some(function (x) { return nodes[x]; })) return;   // 不是末端
        var p = up(k); if (!p) return;
        var t = n.t || 0;
        if (t > bt || (t === bt && best && p.length > best.length)) { bt = t; best = p; }
      });
      path = best || [];
    }
    var out = [];
    path.forEach(function (n) { out = out.concat(fromMessage(n.msg)); });
    return out;
  }

  function oneConv(c, i) {
    if (!isObj(c)) return null;
    var msgs = [];
    if (isObj(c.mapping)) msgs = walkMapping(c.mapping, c.current_node || c.current_node_id || c.currentNode);
    else {
      var list = c.messages || c.chat_messages || c.message_list || c.history || c.turns;
      if (Array.isArray(list)) list.forEach(function (m) { msgs = msgs.concat(fromMessage(m)); });
    }
    msgs = msgs.filter(function (m) { return m.text; });
    if (!msgs.length) return null;
    var at = ts(c.inserted_at || c.create_time || c.created_at) || msgs[0].at || 0;
    var up = ts(c.updated_at || c.update_time) || msgs[msgs.length - 1].at || at;
    var title = str(c.title || c.name || c.summary).trim() || msgs[0].text.slice(0, 24);
    var model = str(c.model || c.model_slug || c.default_model_slug);
    if (!model && isObj(c.mapping)) { for (var k in c.mapping) { var mm = c.mapping[k] && c.mapping[k].message; if (isObj(mm) && mm.model) { model = str(mm.model); break; } } }
    return { id: str(c.id || c.conversation_id || c.uuid) || 'c' + i, title: title, at: at, updated: up, model: model, messages: msgs, source: /deepseek/i.test(model) || (isObj(c.mapping) && JSON.stringify(c.mapping).indexOf('"fragments"') >= 0) ? 'deepseek' : 'json' };
  }

  function fromJSON(j) {
    var list = null;
    if (Array.isArray(j)) {
      // 直接是一串訊息（[{role, content}]）就當成一段對話
      if (j.length && isObj(j[0]) && !j[0].mapping && !j[0].messages && (j[0].role || j[0].content || j[0].fragments)) list = [{ title: '', messages: j }];
      else list = j;
    } else if (isObj(j)) {
      ['conversations', 'chats', 'sessions', 'data', 'items'].some(function (k) { if (Array.isArray(j[k])) { list = j[k]; return true; } return false; });
      if (!list) list = [j];
    } else list = [];
    var out = [];
    list.forEach(function (c, i) { var x = oneConv(c, i); if (x) out.push(x); });
    out.sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); });
    return out;
  }

  // ---------- 貼上的文字 ----------
  var HEAD = /^\s*(?:[【\[]\s*)?([^\s：:【】\[\]（）()「」]{1,12})(?:\s*[】\]])?\s*[：:]\s?(.*)$/;
  var NOT_NAME = /^(https?|http|www|時間|时间|日期|地點|地点|注意|備註|备注|提示|規則|规则|性格|姓名|年齡|年龄|身份|身分|背景|設定|设定|外貌|職業|职业|口頭禪|口头禅)$/i;
  function fromText(t) {
    t = String(t || '').replace(/\r\n?/g, '\n');
    var lines = t.split('\n'), msgs = [], cur = null, count = {};
    lines.forEach(function (ln) {
      var m = ln.match(HEAD);
      if (m && !NOT_NAME.test(m[1]) && !/^\d+$/.test(m[1])) {
        cur = { speaker: m[1].trim(), text: m[2] || '' }; msgs.push(cur);
        count[cur.speaker] = (count[cur.speaker] || 0) + 1;
      } else if (cur) cur.text += '\n' + ln;
      else if (ln.trim()) { cur = { speaker: '', text: ln }; msgs.push(cur); }
    });
    msgs.forEach(function (m) { m.text = m.text.trim(); });
    msgs = msgs.filter(function (m) { return m.text; });
    // 至少兩個人、各講過兩次以上，才當成對話；不然整段當資料
    var people = Object.keys(count).filter(function (k) { return count[k] >= 2; }).sort(function (a, b) { return count[b] - count[a]; });
    if (people.length < 2) return { speakers: [], messages: [], raw: t.trim() };
    var keep = msgs.filter(function (m) { return people.indexOf(m.speaker) >= 0; });
    return { speakers: people.map(function (p) { return { name: p, count: count[p] }; }), messages: keep, raw: t.trim() };
  }
  var ME = /^(我|me|user|用户|用戶|你|q|問|问)$/i, AI = /^(deepseek|ai|assistant|助手|a|答|chatgpt|gpt|豆包|kimi|claude)$/i;
  function guessMe(speakers) {
    var s = speakers.filter(function (x) { return ME.test(x.name); })[0];
    return s ? s.name : '';
  }
  function asConv(p, me) {
    var msgs = p.messages.map(function (m) { return { role: m.speaker === me ? 'user' : 'ai', text: m.text, at: 0, speaker: m.speaker }; });
    var ai = p.speakers.filter(function (s) { return s.name !== me; }).map(function (s) { return s.name; });
    return { id: 'paste', title: '貼上的聊天', at: 0, updated: 0, model: '', messages: msgs, source: 'paste', names: ai };
  }

  // ---------- 檔案 ----------
  function fromFile(file) {
    var D = window.YWDocRead;
    if (!D) return Promise.reject(new Error('讀檔工具沒有載入'));
    var k = D.kindOf(file);
    if (k === 'zip') {
      return D.unzip(file, function (n) { return /(^|\/)conversations\.json$/i.test(n) || /\.json$/i.test(n); }).then(function (z) {
        var names = Object.keys(z);
        var pick = names.filter(function (n) { return /(^|\/)conversations\.json$/i.test(n); })[0];
        var cands = pick ? [pick] : names;
        for (var i = 0; i < cands.length; i++) {
          var j = null; try { j = JSON.parse(D.decode(z[cands[i]])); } catch (e) { j = null; }
          var c = j ? fromJSON(j) : [];
          if (c.length) return { kind: 'json', conversations: c };
        }
        throw new Error('壓縮檔裡找不到聊天記錄（DeepSeek 的匯出包裡應該有 conversations.json）');
      });
    }
    return D.text(file).then(function (r) {
      var t = r.text;
      if (r.kind === 'json' || /^\s*[{[]/.test(t)) {
        var j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
        if (j) {
          var c = fromJSON(j);
          if (c.length) return { kind: 'json', conversations: c };
          throw new Error('這個 JSON 裡讀不到聊天訊息');
        }
      }
      return { kind: 'text', text: t };
    });
  }

  // 給 AI 讀的節錄：開頭（通常是設定、角色扮演的規則）＋平均抽樣的中段＋最近的對話，總長不超過 limit
  function excerpt(conv, opt) {
    opt = opt || {};
    var limit = opt.limit || 24000, me = opt.me || '我', ai = opt.ai || 'TA', ms = conv.messages, n = ms.length;
    var line = function (m) { var t = m.text.replace(/\n{2,}/g, '\n'); if (t.length > 1200) t = t.slice(0, 1200) + '…'; return (m.role === 'user' ? me : ai) + '：' + t + '\n'; };
    var head = [], tail = [], mid = [], used = 0, budget = function (x) { return used + x.length <= limit; };
    for (var i = 0; i < Math.min(6, n); i++) { var l = line(ms[i]); if (!budget(l)) break; head.push(l); used += l.length; }
    var tailStart = n;
    for (var j = n - 1; j >= head.length && used < limit * 0.75; j--) { var l2 = line(ms[j]); if (!budget(l2)) break; tail.unshift(l2); used += l2.length; tailStart = j; }
    var gap = tailStart - head.length;
    if (gap > 0) {
      var step = Math.max(1, Math.floor(gap / 30));
      for (var k = head.length; k < tailStart; k += step) { var l3 = line(ms[k]); if (!budget(l3)) break; mid.push(l3); used += l3.length; }
    }
    return head.join('') + (mid.length ? '……（中間節錄）\n' + mid.join('') : gap > 0 ? '……（中間略過 ' + gap + ' 則）\n' : '') + (tail.length ? '……（最近的對話）\n' + tail.join('') : '');
  }

  window.YWChatImport = { fromFile: fromFile, fromJSON: fromJSON, fromText: fromText, guessMe: guessMe, asConv: asConv, excerpt: excerpt, isAiName: function (n) { return AI.test(n); } };
})();
