/* 餘溫・心智小工具（window.ywMind）
 * 給 index.html 裡的本機後端用：記憶的出處與更正、想起相關的事、還沒有下文的事、關係底色。
 * 這裡只有純計算：不碰 DOM、不連網、不讀寫資料庫（資料庫由 index.html 那一側讀好再傳進來）。
 *
 * 部分想法改寫自 Anima Brain（MIT，Anima Brain contributors）：
 *   - 記憶要有逐字的出處；更正不是刪掉，而是把舊的標成「已更正／已改變」，並讓依賴它的摘要失效（knowledge.py、continuity.py）
 *   - 關鍵字多路排名用 Reciprocal Rank Fusion 合併，再加上新近度與重要程度（retrieval.py）
 *   - 未完的事依重要程度、情緒強度、時間衰減、日期遠近排序（memory.py loops）
 *   - 關係維度每回合變化有上限、每天有總量上限、兩次聊天之間慢慢回到基準，有遲滯的分級描述（emotion.py）
 * 詳見 THIRD_PARTY_NOTICES.md。這裡是用 JavaScript 重寫的，不是原始碼。
 */
(function (root) {
  'use strict';

  var DAY = 864e5, HOUR = 36e5;
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function num(v, d) { var n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && isFinite(n) ? n : d; }
  function str(v) { return typeof v === 'string' ? v : v == null ? '' : String(v); }

  // ---------- 文字 ----------
  // 比對用：去掉空白與常見標點、全形英數轉半形、英文小寫。逐字引用時仍然從原文切，不用這個結果。
  var PUNCT = /[\s，,。.！!？?；;、：:～~…—\-「」『』（）()【】\[\]"'“”‘’<>《》·]+/g;
  function norm(s) {
    return str(s).replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }).toLowerCase().replace(PUNCT, '');
  }
  var STOP = { '的': 1, '了': 1, '是': 1, '我': 1, '你': 1, '他': 1, '她': 1, '在': 1, '也': 1, '就': 1, '都': 1, '和': 1, '嗎': 1, '呢': 1, '吧': 1, '啊': 1, '喔': 1, '哦': 1, '嗯': 1, '這': 1, '那': 1, '有': 1, '很': 1, '要': 1, '會': 1, '說': 1, '一個': 1, '我們': 1, '你們': 1, '什麼': 1, '怎麼': 1, '然後': 1, '就是': 1, '可以': 1, '沒有': 1, '今天': 1, '對方': 1, '覺得': 1 };
  // 和 index.html 的關鍵字切法一致：英數詞＋中文單字＋中文兩字詞
  function terms(s) {
    var out = [], t = str(s).toLowerCase(), m, i;
    m = t.match(/[a-z0-9]+/g) || [];
    for (i = 0; i < m.length; i++) if (m[i].length > 1) out.push(m[i]);
    m = t.match(/[㐀-鿿豈-﫿]+/g) || [];
    for (i = 0; i < m.length; i++) {
      var w = m[i], j;
      for (j = 0; j < w.length; j++) if (!STOP[w[j]]) out.push(w[j]);
      for (j = 0; j < w.length - 1; j++) { var b = w.slice(j, j + 2); if (!STOP[b]) out.push(b); }
    }
    return out;
  }
  // 三到四字的中文片語（名字、專有名詞、「期末考」這類）：完整出現才算，補足兩字詞切法的不足
  function phrases(s) {
    var out = {}, m = str(s).match(/[㐀-鿿豈-﫿]{3,}/g) || [];
    m.forEach(function (w) { for (var n = 3; n <= 4; n++) for (var j = 0; j + n <= w.length; j++) out[w.slice(j, j + n)] = 1; });
    (str(s).toLowerCase().match(/[a-z0-9]{4,}/g) || []).forEach(function (w) { out[w] = 1; });
    return Object.keys(out);
  }

  // ---------- 1. 出處與更正 ----------
  // 在一批訊息裡找出這句話是誰、哪一則說的。只回傳原文裡真的有的字（逐字），找不到就回 null，不會自己編。
  // msgs：[{ id, sender, content, createdAt, kind }]；opts.sender：只找這位說的（預設 'user'）
  function findQuote(quote, msgs, opts) {
    opts = opts || {};
    var want = opts.sender === undefined ? 'user' : opts.sender, max = opts.max || 80;
    var q = norm(quote);
    if (!q || q.length < 2 || !Array.isArray(msgs)) return null;
    var pool = msgs.filter(function (m) { return m && typeof m.content === 'string' && m.content && (!want || m.sender === want) && m.kind !== 'system' && m.kind !== 'tool' && m.kind !== 'thinking' && !(m.meta && m.meta.recalled); });
    var best = null, bestScore = 0;
    for (var i = pool.length - 1; i >= 0; i--) {
      var m = pool[i], n = norm(m.content), score = 0;
      if (n.indexOf(q) >= 0) score = 1;
      else if (q.indexOf(n) >= 0 && n.length >= 4) score = n.length / q.length;
      else {
        // 模型常把原話稍微改寫：看兩字片段重疊多少，七成以上才算同一句
        var grams = {}, hit = 0, total = 0, j;
        for (j = 0; j < n.length - 1; j++) grams[n.slice(j, j + 2)] = 1;
        for (j = 0; j < q.length - 1; j++) { total++; if (grams[q.slice(j, j + 2)]) hit++; }
        score = total ? hit / total : 0;
        if (score < (opts.min || 0.7)) score = 0;
      }
      if (score > bestScore) { best = m; bestScore = score; }
      if (bestScore === 1) break;
    }
    if (!best) return null;
    return { id: String(best.id), sender: best.sender, at: num(best.createdAt, null), quote: cut(best.content, q, max), exact: bestScore === 1 };
  }
  // 從原文切出包含引用的那一小段（逐字、保留原本的標點）
  function cut(text, q, max) {
    var t = str(text).replace(/\s+/g, ' ').trim();
    if (Array.from(t).length <= max) return t;
    // 找出正規化後的位置對應回原文
    var map = [], n = '', ch = Array.from(t);
    for (var i = 0; i < ch.length; i++) { var c = norm(ch[i]); if (c) { n += c; for (var k = 0; k < c.length; k++) map.push(i); } }
    var at = n.indexOf(q), start = 0;
    if (at >= 0) { var s = map[at], e = map[Math.min(map.length - 1, at + q.length - 1)]; start = Math.max(0, Math.min(s - Math.floor((max - (e - s + 1)) / 2), ch.length - max)); }
    var out = ch.slice(start, start + max).join('');
    return (start > 0 ? '…' : '') + out + (start + max < ch.length ? '…' : '');
  }

  // 抽記憶時，給模型看的「可能被更正的既有記憶」：和這段聊天有關的前幾條（避免把整個記憶館塞進去）
  // mems：使用中的記憶（已排除夢、紀念卡、封存）
  function candidates(mems, text, max) {
    max = max || 10;
    var list = (mems || []).filter(function (m) { return m && !m.retracted && !m.card && m.kind !== 'dream' && m.kind !== 'milestone'; });
    if (!list.length) return [];
    var ranked = rank(list, text, { now: Date.now(), limit: max, lexicalOnly: true });
    return ranked.slice(0, max).map(function (m, i) { return { ref: 'c' + (i + 1), mem: m }; });
  }
  function candidateBlock(cands) {
    if (!cands || !cands.length) return '';
    return '既有記憶（只有對方明確更正、或明確說情況已經改變時才用得到）：\n' + cands.map(function (c) {
      return '- [' + c.ref + '] ' + str(c.mem.content).replace(/\s+/g, ' ').slice(0, 120) + (c.mem.state ? '（現在：' + str(c.mem.state).slice(0, 40) + '）' : '');
    }).join('\n');
  }
  // 驗證模型給的更正：代號要是這次給它看的那幾條、原話一定要真的出自對方這段的訊息、內容要真的不同。
  // 回傳 [{ old, kind: 'corrected'|'changed', content, state, src: findQuote 的結果 }]，最多 3 條
  function parseCorrections(raw, cands, msgs) {
    if (!Array.isArray(raw) || !cands || !cands.length) return [];
    var byRef = {}, used = {}, out = [];
    cands.forEach(function (c) { byRef[c.ref] = c.mem; });
    for (var i = 0; i < raw.length && out.length < 3; i++) {
      var r = raw[i];
      if (!r || typeof r !== 'object') continue;
      var ref = str(r.ref).replace(/[\[\]\s]/g, ''), old = byRef[ref];
      if (!old || used[old.id]) continue;
      var content = str(r.content).replace(/\s+/g, ' ').trim().slice(0, 500);
      if (!content || norm(content) === norm(old.content)) continue;
      var src = findQuote(r.quote, msgs, { sender: 'user' });
      if (!src) continue;                                  // 沒有對方的原話佐證：不算更正
      used[old.id] = 1;
      out.push({ old: old, kind: str(r.why || r.kind) === 'changed' ? 'changed' : 'corrected', content: content, state: str(r.state).trim().slice(0, 200), src: src });
    }
    return out;
  }
  // 這段摘要是不是用到了被更正的舊內容（舊內容裡比較有辨識度的詞，在摘要裡出現兩個以上、而且新內容沒有）
  function dependsOn(summary, oldText, newText) {
    var s = norm(summary);
    if (!s) return false;
    var fresh = {}; terms(newText).forEach(function (t) { fresh[t] = 1; });
    var hit = 0, seen = {};
    terms(oldText).forEach(function (t) {
      if (t.length < 2 || fresh[t] || seen[t]) return;
      seen[t] = 1;
      if (s.indexOf(t) >= 0) hit++;
    });
    var ph = phrases(oldText).filter(function (p) { return !fresh[p] && norm(newText).indexOf(p) < 0 && s.indexOf(p) >= 0; }).length;
    return hit >= 2 || ph >= 1;
  }
  var FIX_WORD = { corrected: '記錯了，已更正', changed: '情況變了，已更新', user: '你在記憶館改過', update: '有了新進展' };
  // 聊天時放進情境的「已更正」：最近的幾條，提醒角色以新的為準（舊說法可能還在聊天紀錄裡）
  // rows：[{ old: 舊記憶, now: 新記憶, kind, quote, at }]
  function fixNote(rows, now, opts) {
    opts = opts || {};
    var days = opts.days || 21, maxN = opts.max || 3, budget = opts.chars || 260;
    var list = (rows || []).filter(function (r) { return r && r.old && r.now && (r.kind === 'corrected' || r.kind === 'changed' || r.kind === 'user') && now - num(r.at, 0) <= days * DAY; })
      .sort(function (a, b) { return num(b.at, 0) - num(a.at, 0); }).slice(0, maxN);
    if (!list.length) return '';
    var lines = [], used = 0;
    for (var i = 0; i < list.length; i++) {
      var r = list[i], o = str(r.old.content).replace(/\s+/g, ' ').slice(0, 50), n = str(r.now.content).replace(/\s+/g, ' ').slice(0, 70);
      var l = r.kind === 'changed' ? '- 以前是「' + o + '」，現在是「' + n + '」（舊的是過去的事了）'
        : '- 原本記成「' + o + '」是錯的，正確的是「' + n + '」' + (r.kind === 'user' ? '（對方親自改的）' : '（對方說過）');
      if (used + l.length > budget && lines.length) break;
      lines.push(l); used += l.length;
    }
    return '已更正的事（以新的為準；就算聊天紀錄裡還有舊說法，也不要再用；不用特地道歉或提起）：\n' + lines.join('\n');
  }

  // ---------- 3. 想起相關的事 ----------
  // BM25（和 index.html 原本的公式一樣）
  function bm25(docs, query, k1, b) {
    k1 = k1 || 1.2; b = b == null ? 0.75 : b;
    var q = Array.from(new Set(terms(query))), out = {};
    if (!q.length || !docs.length) return out;
    var toks = docs.map(function (d) { return terms(d.text); });
    var avg = toks.reduce(function (s, t) { return s + t.length; }, 0) / docs.length || 1, df = {};
    toks.forEach(function (t) { var seen = {}; t.forEach(function (w) { if (!seen[w]) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } }); });
    var N = docs.length;
    toks.forEach(function (t, i) {
      var tf = {}; t.forEach(function (w) { tf[w] = (tf[w] || 0) + 1; });
      var s = 0;
      q.forEach(function (w) {
        var f = tf[w]; if (!f) return;
        var p = df[w] || 0, idf = Math.log(1 + (N - p + 0.5) / (p + 0.5)), wgt = w.length >= 2 ? 2 : 1;
        s += wgt * idf * (f * (k1 + 1) / (f + k1 * (1 - b + b * t.length / avg)));
      });
      if (s > 0) out[docs[i].id] = s;
    });
    return out;
  }
  function order(scores) { return Object.keys(scores).sort(function (a, b) { return scores[b] - scores[a] || (a < b ? -1 : 1); }); }
  // 多路關鍵字排名 → RRF 合併 → 0.6×相關 + 0.25×新近 + 0.15×重要，再乘上原本的加權（為什麼記得、已解決、情緒共鳴）
  // 只有至少一路命中的記憶才會被排進來（新近、重要只負責「命中的之間誰先」，不會把無關的拉進來）
  // mems：[{ id, content, state, why, importance(1–5), createdAt }]；opts：{ now, boost(m)→倍數, limit, k }
  function rank(mems, query, opts) {
    opts = opts || {};
    var now = num(opts.now, Date.now()), K = opts.k || 60;
    var docs = (mems || []).map(function (m) { return { id: m.id, text: str(m.content) + ' ' + str(m.state) }; });
    var lists = [];
    var lex = bm25(docs, query), maxLex = 0, id0;
    for (id0 in lex) if (lex[id0] > maxLex) maxLex = lex[id0];
    // 只靠一兩個單字沾到邊的（不到最高分的兩成）不算命中：RRF 只看名次，不濾掉的話「小」這種字也會被當成很相關
    for (id0 in lex) if (lex[id0] < maxLex * 0.2) delete lex[id0];
    lists.push(order(lex));
    // 第二路：三到四字片語完整出現（名字、專有名詞）
    var ph = phrases(query);
    if (ph.length) {
      var ps = {};
      docs.forEach(function (d) { var n = norm(d.text), c = 0; ph.forEach(function (p) { if (n.indexOf(p) >= 0) c += p.length; }); if (c) ps[d.id] = c; });
      lists.push(order(ps));
    }
    // 第三路：「現在的狀態」和「為什麼記得」單獨比一次（狀態常常就是對方問的那件事的結果）
    if (!opts.lexicalOnly) {
      var sd = (mems || []).filter(function (m) { return m.state || m.why; }).map(function (m) { return { id: m.id, text: str(m.state) + ' ' + str(m.why) }; });
      if (sd.length) lists.push(order(bm25(sd, query)));
    }
    var rrf = {};
    lists.forEach(function (l) { l.forEach(function (id, i) { rrf[id] = (rrf[id] || 0) + 1 / (K + i + 1); }); });
    var ids = Object.keys(rrf);
    if (!ids.length) return [];
    var maxR = Math.max.apply(null, ids.map(function (id) { return rrf[id]; })) || 1, byId = {};
    (mems || []).forEach(function (m) { byId[m.id] = m; });
    var scored = ids.map(function (id) {
      var m = byId[id], age = Math.max(0, now - num(m.createdAt, now)) / DAY;
      // 相關程度：RRF 名次（多路都命中的會比較高）和關鍵字分數本身各半，強命中不會被名次拉平
      var rel = 0.5 * (rrf[id] / maxR) + 0.5 * (maxLex ? (lex[id] || 0) / maxLex : rrf[id] / maxR);
      var s = 0.6 * rel + 0.25 * Math.exp(-age / 45) + 0.15 * clamp(num(m.importance, 3), 1, 5) / 5;
      if (typeof opts.boost === 'function') { var bo = num(opts.boost(m), 1); if (bo > 0) s *= bo; }
      return { m: m, s: s };
    }).sort(function (a, b) { return b.s - a.s || num(b.m.createdAt, 0) - num(a.m.createdAt, 0); });
    return scored.slice(0, opts.limit || scored.length).map(function (x) { return x.m; });
  }
  // 提示詞的字數預算：整條整條地拿掉，不從句子中間切。先丟閃回，再丟往事，最後丟排名最後的相關回憶；第一條一定留著。
  function lineLen(m) { return 14 + Array.from(str(m.content)).length + (m.state ? 6 + Array.from(str(m.state)).length : 0); }
  function budgetRecall(res, chars) {
    if (!res || !(chars > 0)) return res;
    var out = { picked: res.picked.slice(), past: res.past.slice(), flashback: res.flashback.slice() };
    function total() { return out.picked.concat(out.past, out.flashback).reduce(function (s, m) { return s + lineLen(m); }, 0); }
    while (total() > chars) {
      if (out.flashback.length) out.flashback.pop();
      else if (out.past.length) out.past.pop();
      else if (out.picked.length > 1) out.picked.pop();
      else break;
    }
    return out;
  }

  // ---------- 還沒有下文的事 ----------
  // priority = I × (1 + A) × exp(−t / (14 + 30A)) + U
  //   I：重要程度換成 1–10（記憶館用 1–5，乘 2）；A：當時的情緒強度 0–1；t：記下來幾天了；
  //   U：有日期的事，2 / (1 + |離那天幾天|)，昨天和明天一樣急
  var LOOP_HEAVY = /(考試|期末|期中|面試|手術|開刀|住院|生病|看醫生|回診|檢查|報告出來|結果|搬家|分手|離職|找工作|求職|比賽|簽約|截止|deadline|生日|紀念日|喪|告別式|簽證)/i;
  function loopScore(u, now) {
    var imp = num(u.importance, null);
    if (imp == null) imp = LOOP_HEAVY.test(str(u.content)) ? 4 : 3;
    var I = clamp(imp, 1, 5) * 2, A = clamp(num(u.arousal, 0.3), 0, 1);
    var t = Math.max(0, now - num(u.createdAt, now)) / DAY;
    var U = 0, days = null;
    if (num(u.dueAt, null) != null) { days = Math.round((startOfDay(u.dueAt) - startOfDay(now)) / DAY); U = 2 / (1 + Math.abs(days)); }
    return { score: I * (1 + A) * Math.exp(-t / (14 + 30 * A)) + U, days: days };
  }
  function startOfDay(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function dayWord(d) {
    if (d == null) return '';
    if (d === 0) return '今天';
    if (d === 1) return '明天';
    if (d === 2) return '後天';
    if (d === -1) return '昨天';
    if (d === -2) return '前天';
    return d > 0 ? d + ' 天後' : Math.abs(d) + ' 天前';
  }
  // rows：[{ id, content, dueAt, createdAt, importance?, arousal? }] → 依優先排好、標上分數（不刪任何資料）
  function loops(rows, now) {
    now = num(now, Date.now());
    return (rows || []).filter(function (u) { return u && str(u.content).trim(); }).map(function (u) {
      var s = loopScore(u, now);
      return { id: u.id, content: str(u.content), dueAt: num(u.dueAt, null), createdAt: num(u.createdAt, null), importance: num(u.importance, null), arousal: num(u.arousal, null), score: Math.round(s.score * 100) / 100, days: s.days, when: dayWord(s.days) };
    }).sort(function (a, b) { return b.score - a.score || num(b.createdAt, 0) - num(a.createdAt, 0); });
  }
  // 放進提示詞：最多 maxN 件、總字數有上限；整件整件地取，不切句子
  function loopLines(rows, now, opts) {
    opts = opts || {};
    var maxN = opts.max || 5, budget = opts.chars || 320, out = [], used = 0;
    var list = loops(rows, now);
    for (var i = 0; i < list.length && out.length < maxN; i++) {
      var u = list[i], l = u.content.replace(/\s+/g, ' ') + (u.when ? '（' + u.when + '）' : '');
      if (used + l.length > budget && out.length) break;
      out.push(l); used += l.length;
    }
    return out;
  }
  // 模型給的 unresolved_add：字串（舊格式）或 { content, importance, arousal, date }
  function parseLoop(x, now) {
    if (typeof x === 'string') return x.trim() ? { content: x.trim().slice(0, 200), importance: null, arousal: null, dueAt: null } : null;
    if (!x || typeof x !== 'object') return null;
    var c = str(x.content).trim();
    if (!c) return null;
    var imp = num(x.importance, null), ar = num(x.arousal, null), due = null;
    var d = str(x.date).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (d) {
      var t = new Date(+d[1], +d[2] - 1, +d[3], 12).getTime();
      // 只接受合理範圍內的日期（一年前到兩年後），模型亂寫的年份不要
      if (isFinite(t) && t > num(now, Date.now()) - 365 * DAY && t < num(now, Date.now()) + 730 * DAY) due = t;
    }
    return { content: c.slice(0, 200), importance: imp == null ? null : clamp(Math.round(imp), 1, 5), arousal: ar == null ? null : clamp(ar, 0, 1), dueAt: due, quote: str(x.quote).trim() };
  }

  // ---------- 2. 關係底色（角色自己的虛構感受，不是對使用者的評分） ----------
  // 四個維度 0–1：信任、溫度、熟悉、緊繃。每回合變化有上限，每天每個維度累計最多動 0.12；
  // 兩次聊天之間：緊繃 72 小時減半；超過一週沒聊，溫度慢慢回到「熟悉度的六成」附近（35 天減半）。
  var AXES = ['trust', 'warmth', 'familiarity', 'tension'];
  function bondInit(now, seed) {
    seed = seed || {};
    var s = { v: 1, at: now, interactionAt: now, day: '', repeats: 0, axes: {}, motion: {}, bands: {} };
    var base = { trust: 0.08, warmth: 0.1, familiarity: 0.06, tension: 0 };
    AXES.forEach(function (k) { s.axes[k] = clamp(num(seed[k], base[k]), 0, 1); s.motion[k] = 0; });
    s.bands = bands(s);
    return s;
  }
  // 舊資料第一次用到時的起點：照已經有的關係階段或相識天數推估，不要讓老朋友突然變成陌生人
  function bondSeed(o) {
    o = o || {};
    var stage = num(o.stage, null), days = Math.max(0, num(o.days, 0)), msgs = Math.max(0, num(o.messages, 0));
    if (o.enabled && stage != null) {
      var s = clamp(stage, 0, 5);
      return { trust: 0.08 + 0.12 * s, warmth: 0.1 + 0.12 * s, familiarity: Math.min(0.8, 0.06 + 0.13 * s + Math.min(0.1, Math.log2(1 + days) / 60)), tension: 0 };
    }
    var l = Math.log2(1 + days) + Math.log2(1 + msgs / 50);
    return { trust: Math.min(0.45, 0.08 + 0.035 * l), warmth: Math.min(0.45, 0.1 + 0.035 * l), familiarity: Math.min(0.55, 0.06 + 0.045 * l), tension: 0 };
  }
  function valid(s) {
    return !!s && s.v === 1 && isFinite(s.at) && isFinite(s.interactionAt) && !!s.axes && AXES.every(function (k) { return isFinite(s.axes[k]) && isFinite((s.motion || {})[k]); });
  }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  // 分級：門檻附近留 0.035 的緩衝，數值在門檻上下抖動時，描述不會一直跳
  function bands(s) {
    var prev = s.bands || {}, out = {};
    AXES.forEach(function (k) {
      var th = k === 'tension' ? [0.15, 0.4, 0.7] : [0.25, 0.5, 0.75], v = s.axes[k];
      var raw = th.filter(function (t) { return v >= t; }).length, p = prev[k] == null ? raw : prev[k];
      if (raw > p && v < th[raw - 1] + 0.035) raw = p;
      else if (raw < p && v >= th[p - 1] - 0.035) raw = p;
      out[k] = raw;
    });
    return out;
  }
  // 讀取時用：算出「現在」的樣子，不改存著的資料（重複讀不會重複衰減）
  function bondDecay(state, now) {
    if (!valid(state)) return state;
    var r = JSON.parse(JSON.stringify(state)), h = Math.max(0, now - state.at) / HOUR;
    r.axes.tension *= Math.pow(2, -h / 72);
    var last = num(state.interactionAt, state.at);
    var oldD = Math.max(0, (state.at - last) / DAY - 7), newD = Math.max(0, (Math.max(now, state.at) - last) / DAY - 7);
    var anchor = r.axes.familiarity * 0.6;
    if (r.axes.warmth > anchor) r.axes.warmth = anchor + (r.axes.warmth - anchor) * Math.pow(2, -(newD - oldD) / 35);
    r.at = Math.max(now, state.at);
    r.bands = bands(r);
    return r;
  }
  // 從這段聊天的整理結果（模型判斷的互動類型、交心程度…）換算成各維度的「單位」，−3 到 +3
  // interaction：{ type, strength, warmth, tension }；relationship：{ deep, detail, resolved, harsh, landmine }
  function appraise(interaction, relationship) {
    var it = interaction && typeof interaction === 'object' ? interaction : null, rel = relationship && typeof relationship === 'object' ? relationship : null;
    if (!it && !rel) return null;
    var type = it ? str(it.type) : '', heavy = it && it.strength === 'heavy' ? 1.5 : 1;
    if (type === 'fiction') return null;                     // 在聊故事、假設情境：不算兩個人之間的事
    var u = { trust: 0, warmth: 0, familiarity: 0, tension: 0 };
    var T = {
      companionship: { warmth: 1, familiarity: 0.5 }, affection: { warmth: 2, tension: -0.5 }, sharing: { trust: 1, warmth: 0.5, familiarity: 1 },
      conflict: { trust: -1, warmth: -1.5, tension: 2 }, loss: { trust: -0.5, warmth: -1, tension: 1 }, slighted: { warmth: -1, tension: 0.5 },
      reconciliation: { trust: 0.5, warmth: 0.5, tension: -2 }, daily: { familiarity: 0.2 }, farewell: { familiarity: 0.1 }, praise: { warmth: 1, trust: 0.3 },
      tease: { warmth: 0.5, familiarity: 0.3 }, distress: { trust: 1, familiarity: 1 }, question: { familiarity: 0.2 }
    }[type] || {};
    Object.keys(T).forEach(function (k) { u[k] += T[k] * heavy; });
    if (it) {
      var w = num(it.warmth, null), te = num(it.tension, null);
      if (w != null) u.warmth += (clamp(w, 0, 1) - 0.5) * 2;
      if (te != null) u.tension += (clamp(te, 0, 1) - 0.3) * 2;
    }
    if (rel) {
      var deep = clamp(num(rel.deep, 0), 0, 5);
      if (deep) { u.familiarity += deep * 0.6; if (deep >= 3) u.trust += 1; }
      if (rel.detail === true) u.familiarity += 0.5;
      if (rel.resolved === true) { u.tension -= 2; u.trust += 1; }
      if (num(rel.harsh, 0) < 0) { u.trust -= 2; u.tension += 2; }
      if (rel.landmine === true) u.tension += 1;
    }
    AXES.forEach(function (k) { u[k] = clamp(u[k], -3, 3); });
    return u;
  }
  // 套用一回合：每單位最多動 0.013，同一天每個維度累計最多 0.12；
  // 越接近上限越難再往上；信任掉得比漲得快（Anima 是 3.5 倍，這裡收斂成約 1.2–1.9 倍，讓變化更含蓄）；
  // 同一天一直被示好，溫度的增幅會遞減（不會被刷高）
  function bondAdvance(state, units, now) {
    var r = bondDecay(state, now);
    if (!units) return r;
    var day = dayKey(r.at);
    if (day !== r.day) { r.day = day; r.repeats = 0; AXES.forEach(function (k) { r.motion[k] = 0; }); }
    var fam = r.axes.familiarity, ch = {
      trust: units.trust < 0 ? units.trust * 3.5 * (1 + 0.6 * (1 - fam)) / 3 : units.trust,
      warmth: units.warmth > 0 ? units.warmth / (1 + 0.6 * (r.repeats || 0)) : units.warmth * 1.5,
      familiarity: units.familiarity * 0.9,
      tension: units.tension * (units.tension > 0 ? 2.2 : 1)
    };
    AXES.forEach(function (k) {
      var n = ch[k];
      if (!n) return;
      var v = r.axes[k], d = n * 0.013 * (n > 0 ? 1 - 0.75 * v : 0.25 + 0.75 * v);
      var room = Math.max(0, 0.12 - r.motion[k]);
      d = clamp(d, -room, room);
      var nv = clamp(v + d, 0, 1);
      r.axes[k] = nv;
      r.motion[k] += Math.abs(nv - v);
    });
    r.interactionAt = r.at;
    r.repeats = (r.repeats || 0) + (units.warmth > 0 ? 1 : 0);
    r.bands = bands(r);
    return r;
  }
  // 最低一級不寫進提示詞：剛開始累積時什麼都不說，免得和人設裡寫好的關係（青梅竹馬、家人…）打架
  var WORDS = {
    familiarity: ['', '這陣子相處下來越來越自在', '這陣子相處下來已經很熟了', '相處得像認識很久那樣熟'],
    warmth: ['', '相處友善、自在', '你對對方有真心的暖意', '你對對方很親近、很柔軟'],
    trust: ['', '彼此的信任慢慢多了', '你們之間有信任', '你們之間有很深的信任'],
    tension: ['', '之前有點小摩擦，還沒完全散', '你們之間有個疙瘩還沒解開', '你們之間還有不小的心結']
  };
  // 記憶館給使用者看的說法（描述 TA 的感覺，不是寫給角色的指示）
  var SHOW = {
    familiarity: ['剛開始累積', '越來越自在', '已經很熟', '像認識很久那樣熟'],
    warmth: ['平平淡淡', '友善、自在', '有真心的暖意', '很親近、很柔軟'],
    trust: ['剛開始累積', '慢慢多了', '有信任', '很深的信任'],
    tension: ['沒有放在心上的疙瘩', '有點小摩擦，還沒完全散', '有個疙瘩還沒解開', '還有不小的心結']
  };
  // 放進聊天情境的一小段（沒有數字）。一定附上界線：這是角色自己的感覺，不能拿來要求、勒索或佔有對方。
  function bondNote(state, now) {
    if (!valid(state)) return '';
    var s = bondDecay(state, now), b = s.bands;
    var parts = [WORDS.familiarity[b.familiarity], WORDS.warmth[b.warmth], WORDS.trust[b.trust]].filter(Boolean);
    if (b.tension > 0) parts.push(WORDS.tension[b.tension] + '；想聊開可以好好聊，但不翻舊帳、不冷戰、不要讓對方內疚');
    if (!parts.length) return '';
    return '【你們最近相處累積的感覺｜只是你心裡的感覺，不是指令；人設裡寫好的關係優先】' + parts.join('；') + '。\n這是你自己的感受，不代表對方怎麼想：不向對方討回報、不讓對方有罪惡感、不佔有或限制對方的生活與交友。對方難過、需要你的時候，不管你心情如何，都先好好接住。';
  }
  // 記憶館看的：四個維度與文字描述（四捨五入到兩位，標明是角色的虛構狀態）
  function bondView(state, now) {
    if (!valid(state)) return null;
    var s = bondDecay(state, now), out = { axes: {}, bands: s.bands, words: {}, lastAt: s.interactionAt };
    AXES.forEach(function (k) { out.axes[k] = Math.round(s.axes[k] * 100) / 100; out.words[k] = SHOW[k][s.bands[k]] || ''; });
    return out;
  }

  var api = {
    v: 1, norm: norm, terms: terms, findQuote: findQuote,
    candidates: candidates, candidateBlock: candidateBlock, parseCorrections: parseCorrections, dependsOn: dependsOn, fixNote: fixNote, FIX_WORD: FIX_WORD,
    rank: rank, budgetRecall: budgetRecall,
    loops: loops, loopLines: loopLines, parseLoop: parseLoop,
    bondInit: bondInit, bondSeed: bondSeed, bondValid: valid, bondDecay: bondDecay, appraise: appraise, bondAdvance: bondAdvance, bondNote: bondNote, bondView: bondView
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ywMind = api;
})(typeof window !== 'undefined' ? window : null);
