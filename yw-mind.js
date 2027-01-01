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
  // 用單字或兩個 UTF-16 字元的整數值比對。英文和數字保留字串，
  // 避免在掃過每條記憶時，切出整份用完就丟的雙字詞陣列。
  function termKey(w) {
    if (w.charCodeAt(0) < 0x3400) return w;
    return w.length === 1 ? w.charCodeAt(0) : (w.charCodeAt(0) << 16) | w.charCodeAt(1);
  }
  const ignored = new Set(Object.keys(STOP).map(termKey));
  function scanTerms(t, add) {
    const words = t.match(/[a-z0-9]+/g) || [];
    for (const w of words) if (w.length > 1) add(w);
    const runs = t.match(/[㐀-鿿豈-﫿]+/g) || [];
    for (const w of runs) {
      for (let j = 0; j < w.length; j++) {
        const one = w.charCodeAt(j);
        if (!ignored.has(one)) add(one);
      }
      for (let j = 1; j < w.length; j++) {
        const two = (w.charCodeAt(j - 1) << 16) | w.charCodeAt(j);
        if (!ignored.has(two)) add(two);
      }
    }
  }
  function terms(s) {
    const out = [];
    scanTerms(str(s).toLowerCase(), key => {
      out.push(typeof key === 'string' ? key : key >>> 16 ?
        String.fromCharCode(key >>> 16, key & 65535) : String.fromCharCode(key));
    });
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
    var s = norm(summary), old = norm(oldText), next = norm(newText);
    if (!s || !old || old === next) return false;
    // Only the weekday or a number may have changed. In that case two
    // distinct keywords need not exist, even in a verbatim quotation.
    if (s === old || old.length >= 4 && s.indexOf(old) >= 0 && next.indexOf(old) < 0) return true;
    var fresh = {}; terms(newText).forEach(function (t) { fresh[t] = 1; });
    var hit = 0, seen = {};
    terms(oldText).forEach(function (t) {
      if (t.length < 2 || fresh[t] || seen[t]) return;
      seen[t] = 1;
      if (s.indexOf(t) >= 0) hit++;
    });
    var ph = phrases(oldText).filter(function (p) { return !fresh[p] && next.indexOf(p) < 0 && s.indexOf(p) >= 0; }).length;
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
  // 每輪只分詞一次。兩個查詢共用詞頻和正規化文字，不跨角色保留原文。
  function queryParts(text, count) {
    const list = phrases(text);
    return { words: Array.from(new Set(terms(text))), phrases: list, match:phraseMatcher(list,count) };
  }
  // Long prompts can contain hundreds of overlapping 3- and 4-character
  // phrases. Aho–Corasick counts every matching phrase once per document
  // in one pass. Small queries keep native substring search. The trie is
  // local to this rank call and never contains a document or a score.
  function phraseMatcher(phrases, count) {
    if (count < 64 || phrases.length < 96) return null;
    const root = {next:new Map()};
    for (const phrase of phrases) {
      let node = root;
      for (let i=0; i<phrase.length; i++) {
        const code = phrase.charCodeAt(i);
        const edges = node.next || (node.next = new Map());
        let child = edges.get(code);
        if (!child) edges.set(code, child={});
        node = child;
      }
      node.length = phrase.length;
    }
    // Breadth-first construction ensures each proper suffix was already
    // visited. 'hit' links directly to the next matching shorter phrase.
    const queue = [root];
    for (let i=0; i<queue.length; i++) {
      const node = queue[i];
      if (!node.next) continue;
      for (const [code, child] of node.next) {
        let parent = node.fail;
        while (parent && !parent.next?.has(code)) parent = parent.fail;
        const suffix = child.fail = parent ? parent.next.get(code) : root;
        child.hit = suffix.length ? suffix : suffix.hit;
        queue.push(child);
      }
    }
    let serial = 0;
    return function score(text) {
      let node = root, points = 0;
      ++serial;
      for (let i=0; i<text.length; i++) {
        const code = text.charCodeAt(i);
        let next = node.next?.get(code);
        while (!next && node!==root) {
          node = node.fail;
          next = node.next?.get(code);
        }
        node = next || root;
        // An already seen phrase also visited all of its suffixes.
        for (let hit = node.length ? node : node.hit; hit && hit.seen!==serial; hit = hit.hit) {
          hit.seen = serial;
          points += hit.length;
        }
      }
      return points;
    };
  }
  // The caller owns one short-lived index for a single profile and role.
  // Recheck the exact current input on every read. Only tokenisation and
  // normalisation are reusable. Never reuse a result, score or permission.
  function lookupTerms(docs, wanted, lease) {
    if (!lease || !docs.length) return null;
    const words = lease.words || (lease.words = new Map());
    const previous = lease.rows, rows = lease.rows = new Map(), queue = [];
    const matches = new Array(words.size);
    for (const [key,word] of wanted) {
      const code = words.get(key);
      if (code !== undefined) matches[code] = word;
    }
    // At most 640 Ki UTF-16 source units for the currently selected role.
    // Older or unusually long memories still run through the normal scanner.
    let remaining=640*1024;
    for (let i=0; i<docs.length && i<16384; i++) {
      const doc=docs[i], size=doc.text.length;
      if (typeof doc.id!=='string' || doc.id.length>192 || !size || size>1536 || size>remaining) continue;
      remaining-=size;
      const cached=previous?.get(doc.id);
      if (cached && cached.charCodeAt(0)===size && cached.startsWith(doc.text,5) &&
          cached.charCodeAt(4)===doc.body.length && cached.startsWith(doc.body,5+cached.charCodeAt(3))) {
        rows.set(doc.id,cached);
        doc.indexed=cached;
      } else queue.push({id:doc.id,text:doc.text,body:doc.body});
    }
    if (queue.length && words.size<32768) {
      let next=0;
      lease.defer(function build() {
        if (lease.rows!==rows || next===queue.length || words.size>=32768) return false;
        const item=queue[next], terms=[];
        queue[next++]=null;
        if (/[a-zA-Z0-9]{65}/.test(item.text)) return next<queue.length;
        function encode(key) {
          let code=words.get(key);
          if (code===undefined) words.set(key,code=words.size);
          return code;
        }
        scanTerms(item.text.toLowerCase(),key=>terms.push(encode(key)));
        const salient=new Set();
        collectSalient(item.body,key=>salient.add(encode(key)));
        const normal=norm(item.text);
        // Five UTF-16 header units identify the exact text, normalised
        // text, term IDs and body within the text. The remaining units are
        // unique salient IDs for duplicate detection. Never persist them.
        const header=String.fromCharCode(item.text.length,normal.length,terms.length,
          item.text.indexOf(item.body),item.body.length);
        rows.set(item.id,[header,item.text,normal,String.fromCharCode(...terms,...salient)].join(''));
        return next<queue.length;
      });
    }
    return matches;
  }
  function indexTerms(docs, query, focus, lease) {
    const wanted = new Map();
    for (const word of query.words) wanted.set(termKey(word), word);
    if (focus) for (const word of focus.words) wanted.set(termKey(word), word);
    // Many similar memories match most of the same short prompt. Count
    // those terms directly in a temporary row-major table instead of
    // allocating one dictionary per hit. Cap the table at 2 MiB. Tiny
    // sets, large archives and long queries keep the sparse path.
    const width=wanted.size;
    const dense=docs.length>=64 && width>0 && width<=96 && width*docs.length<=524288;
    const counts=dense ? new Uint32Array(width*docs.length) : null;
    const df=dense ? new Uint32Array(width+1) : Object.create(null);
    let base=0;
    if (dense) {
      let slot=0;
      for (const key of wanted.keys()) wanted.set(key,++slot);
    }
    let length = 0, count, tf;
    const normalize = query.phrases.length || focus?.phrases.length;
    const matches=lookupTerms(docs,wanted,lease);
    // Keep scanTerms' ordered output for public callers and the idle index.
    // A cold BM25 pass only needs frequencies. Null excludes stopwords;
    // an absent term still contributes to the document length.
    for (const key of ignored) wanted.set(key, null);
    function countTerm(key) {
      const word=wanted.get(key);
      if (word===null) return;
      ++count;
      if (word) record(word);
    }
    let latinWords = false;
    for (const key of wanted.keys()) {
      if (typeof key === "string") { latinWords = true; break; }
    }
    function latin(c) { return c>=97 && c<=122 || c>=48 && c<=57; }
    function countText(text) {
      let previous=0;
      for (let k=0; k<text.length; k++) {
        const code=text.charCodeAt(k);
        if ((code>=0x3400 && code<=0x9fff) || (code>=0xf900 && code<=0xfaff)) {
          countTerm(code);
          if (previous) countTerm((previous<<16)|code);
          previous=code;
        } else {
          previous=0;
          if (!latin(code)) continue;
          const from=k;
          while (k+1<text.length && latin(text.charCodeAt(k+1))) k++;
          if (k>from) {
            if (latinWords) countTerm(text.slice(from,k+1));
            else ++count;
          }
        }
      }
    }
    function record(word) {
      if (!word) return;
      if (counts) {
        if (!counts[base+word-1]++) df[word]++;
        tf=base;
        return;
      }
      if (!tf) tf = Object.create(null);
      if (!tf[word]) df[word] = (df[word] || 0) + 1;
      tf[word] = (tf[word] || 0) + 1;
    }
    for (const doc of docs) {
      count = 0;
      tf = null;
      if (doc.indexed) {
        const entry=doc.indexed, start=doc.text.length+5, end=start+entry.charCodeAt(1);
        count=entry.charCodeAt(2);
        for (let i=end; i<end+count; i++) {
          const word=matches[entry.charCodeAt(i)];
          if (word) record(word);
        }
        if (normalize) doc.normal=entry.slice(start,end);
      } else {
        countText(doc.text.toLowerCase());
        if (normalize) doc.normal=norm(doc.text);
      }
      length += doc.length = count;
      doc.tf = tf;
      if (counts) base+=width;
    }
    return {docs, df, counts, wanted, avg: length / docs.length || 1};
  }
  // BM25 保留原本文件長度與語料頻率，弱命中仍需片語或三個不同單字佐證。
  function bm25(index, query) {
    const {docs, df, counts, wanted, avg} = index, N = docs.length, k1 = 1.2, b = 0.75;
    const out = Object.create(null);
    if (!query.words.length || !N) return out;
    // Preserve query order and floating-point operation order, including
    // ties. Main and focus queries look up their own weights separately.
    const weights = [];
    for (const word of query.words) {
      const key=counts ? wanted.get(termKey(word)) : word;
      const p=df[key];
      if (!p) continue;
      const idf = Math.log(1 + (N - p + 0.5) / (p + 0.5)), pair=word.length>=2;
      weights.push({key:counts ? key-1 : key, weight:(pair ? 2 : 1)*idf, pair});
    }
    if (!weights.length) return out;
    const positions = !counts && weights.length >= 48 ? new Map(weights.map((item,i)=>[item.key,i])) : null;
    function relevant(tf) {
      const keys = Object.keys(tf);
      if (keys.length * 4 >= weights.length) return weights;
      const indexes = [];
      for (const key of keys) if (positions.has(key)) indexes.push(positions.get(key));
      return indexes.sort((a,b)=>a-b).map(i=>weights[i]);
    }
    for (const doc of docs) {
      if (doc.tf==null) continue;
      let score = 0, multi = false, single = 0;
      const den = k1 * (1 - b + b * doc.length / avg);
      const list=positions ? relevant(doc.tf) : weights;
      for (let i=0;i<list.length;i++) {
        const {key,weight,pair}=list[i];
        const freq=counts ? counts[doc.tf+key] : doc.tf[key];
        if (!freq) continue;
        score += weight * (freq * (k1 + 1) / (freq + den));
        if (pair) multi = true;
        else single++;
      }
      if (score > 0 && (multi || single >= 3 || (query.match ? query.match(doc.normal) : query.phrases.some(p=>doc.normal.includes(p)))))
        out[doc.id] = score;
    }
    return out;
  }
  function order(scores) { return Object.keys(scores).sort(function (a, b) { return scores[b] - scores[a] || (a < b ? -1 : 1); }); }
  function docText(m) { return (m.title ? str(m.title) + ' ' : '') + str(m.content) + ' ' + str(m.state) + (m.imageName ? ' ' + str(m.imageName) : '') + (Array.isArray(m.keys) && m.keys.length ? ' ' + m.keys.join(' ') : ''); }
  // 多路關鍵字排名 → RRF 合併 → 0.6×相關 + 0.25×新近 + 0.15×重要，再乘上原本的加權（為什麼記得、已解決、情緒共鳴）
  // 只有至少一路命中的記憶才會被排進來（新近、重要只負責「命中的之間誰先」，不會把無關的拉進來）
  // mems：[{ id, content, state, why, importance(1–5), createdAt, keys? }]；opts：{ now, boost(m)→倍數, limit, k, focus（現在正在聊的那一句） }
  // keys：記憶整理補上的常用關鍵詞（玩家平常怎麼稱呼這件事），一起拿來比對
  function rank(mems, query, opts) {
    opts = opts || {};
    var now = num(opts.now, Date.now()), K = opts.k || 60;
    var docs = (mems || []).map(function (m) { return { id: m.id, text: docText(m), body: str(m.content) }; });
    var lists = [];
    const main = queryParts(query, docs.length);
    const focus = opts.focus && str(opts.focus).trim() && str(opts.focus).trim() !== str(query).trim() ? queryParts(opts.focus, docs.length) : null;
    const index = indexTerms(docs, main, focus, opts.termIndex);
    var lex = bm25(index, main), maxLex = 0, id0;
    for (id0 in lex) if (lex[id0] > maxLex) maxLex = lex[id0];
    // 只靠一兩個單字沾到邊的（不到最高分的兩成）不算命中：RRF 只看名次，不濾掉的話「小」這種字也會被當成很相關
    for (id0 in lex) if (lex[id0] < maxLex * 0.2) delete lex[id0];
    lists.push(order(lex));
    // 依目前話題：最後那一句（正在聊的）另外比一次；只對得上前面舊話題的，排在後面
    var foc = focus ? bm25(index, focus) : null, maxF = 0;
    if (foc) {
      for (id0 in foc) if (!lex[id0]) delete foc[id0];
      for (id0 in foc) if (foc[id0] > maxF) maxF = foc[id0];
      if (maxF) lists.push(order(foc)); else foc = null;
    }
    // 第二路：三到四字片語完整出現（名字、專有名詞）
    var ph = main.phrases;
    if (ph.length) {
      var ps = Object.create(null);
      for (const d of docs) {
        let points = 0;
        if (main.match) points = main.match(d.normal);
        else for (const p of ph) if (d.normal.includes(p)) points += p.length;
        if (points) ps[d.id] = points;
      }
      lists.push(order(ps));
    }
    // 第三路：「現在的狀態」和「為什麼記得」單獨比一次（狀態常常就是對方問的那件事的結果）
    if (!opts.lexicalOnly) {
      var sd = (mems || []).filter(function (m) { return m.state || m.why; }).map(function (m) { return { id: m.id, text: str(m.state) + ' ' + str(m.why) }; });
      if (sd.length) lists.push(order(bm25(indexTerms(sd, main), main)));
    }
    var rrf = Object.create(null);
    lists.forEach(function (l) { l.forEach(function (id, i) { rrf[id] = (rrf[id] || 0) + 1 / (K + i + 1); }); });
    var ids = Object.keys(rrf);
    if (!ids.length) return [];
    var maxR = ids.reduce((max,id)=>Math.max(max,rrf[id]),0) || 1, byId = Object.create(null);
    (mems || []).forEach(function (m) { byId[m.id] = m; });
    var scored = ids.map(function (id) {
      var m = byId[id], age = Math.max(0, now - num(m.createdAt, now)) / DAY;
      // 相關程度：RRF 名次（多路都命中的會比較高）和關鍵字分數本身各半，強命中不會被名次拉平
      var rel = 0.5 * (rrf[id] / maxR) + 0.5 * (maxLex ? (lex[id] || 0) / maxLex : rrf[id] / maxR);
      if (foc) rel = 0.75 * rel + 0.25 * ((foc[id] || 0) / maxF);
      var s = 0.6 * rel + 0.25 * Math.exp(-age / 45) + 0.15 * clamp(num(m.importance, 3), 1, 5) / 5;
      if (typeof opts.boost === 'function') { var bo = num(opts.boost(m), 1); if (bo > 0) s *= bo; }
      return { m: m, s: s };
    }).sort(function (a, b) { return b.s - a.s || num(b.m.createdAt, 0) - num(a.m.createdAt, 0); });
    return scored.slice(0, opts.limit || scored.length).map(function (x) { return x.m; });
  }
  // 為什麼想起這一條：給人看的一句話，全部從這條記憶和這次說的話算出來，不猜、不編。
  // o：{ query 最近說的幾句, focus 最後那一句, now, how: ''｜'past'｜'flashback'｜'vector' }
  var DULL = /^(今天|昨天|明天|我們|你們|他們|她們|一個|一下|什麼|甚麼|這個|那個|就是|還是|可以|不是|沒有|因為|所以|喜歡|覺得|知道|時候|真的|好像|怎麼|現在|已經|最近|一直|然後|對方|自己|這樣|那樣|不要|不會|想要|應該|如果|但是|可是|而且|起來|出來|看到|說話|事情|有點|是不是|為什麼)$/;
  function sharedWord(a, b) {
    var x = norm(a), y = norm(b), n, i, w;
    var en = (str(b).toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(function (k) { return x.indexOf(k) >= 0; }).sort(function (p, q) { return q.length - p.length; })[0];
    if (en) return en;
    for (n = 5; n >= 2; n--) for (i = 0; i + n <= y.length; i++) {
      w = y.slice(i, i + n);
      if (!/^[㐀-鿿]+$/.test(w) || x.indexOf(w) < 0 || DULL.test(w)) continue;
      if (n === 2 ? STOP[w[0]] || STOP[w[1]] : STOP[w[0]] && STOP[w[n - 1]]) continue;
      return w;
    }
    return '';
  }
  function recallWhy(m, o) {
    o = o || {};
    var out = [], q = norm(str(o.focus) + ' ' + str(o.query)), text = [m.title, m.content, m.state, m.imageName].map(str).join('，');
    var tag = (Array.isArray(m.keys) ? m.keys : []).filter(function (k) { var w = norm(k); return w.length >= 2 && q.indexOf(w) >= 0; })[0];
    if (tag) out.push('標籤對上了「' + tag + '」');
    else {
      var w = o.focus && sharedWord(text, o.focus) || o.query && sharedWord(text, o.query);
      if (w) out.push('你提到「' + w + '」');
    }
    if (o.how === 'past') out.push('你問到那段時間');
    if (o.how === 'vector' && !out.length) out.push('意思相近');
    if (o.how === 'flashback' && !out.length) out.push('忽然想起');
    var age = num(o.now, Date.now()) - num(m.createdAt, 0);
    if (num(m.createdAt, 0) && age >= 0 && age < 7 * DAY) out.push('7 天內剛寫');
    if (!out.length) out.push(num(m.importance, 3) >= 5 ? '很重要的事' : '和這幾句話有關');
    return out.slice(0, 2).join('、');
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

  // =====================================================================
  // ---------- 5. 人設貼合與記憶品質（ywMind.pm）----------
  // 一樣全部是純計算。index.app.js 的「ywPM」黏合區塊會呼叫這些函式：
  //   - sheet：把角色資料（含建立時填的那段 systemExtra 文字）整理成一張說話規則表
  //   - anchor：回覆前的一小段提醒，放在聊天紀錄之後（長聊天時口吻比較不會跑掉）
  //   - fixLine / check：輸出的便宜檢查；能就地修的就修（markdown、禁用詞、emoji、括號動作、簡體字…）
  //   - 記憶：時間錨點、秘密過濾、會變的事實（住哪、做什麼工作）新的取代舊的、近似重複、挑選、長期輪廓、每日摘要
  // =====================================================================
  var WD = ['日', '一', '二', '三', '四', '五', '六'];
  function weekStart(t) { var d = new Date(startOfDay(t)); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); }
  // 相對時間（以 now 那天為準）：今天、昨天、前天、這週三、上週三、3 週前、2 個月前、1 年前
  function relDay(at, now) {
    at = num(at, 0); now = num(now, Date.now());
    if (!at) return '';
    var d = Math.round((startOfDay(now) - startOfDay(at)) / DAY);
    if (d < 0) return d === -1 ? '明天' : d === -2 ? '後天' : (-d) + ' 天後';
    if (d === 0) return '今天';
    if (d === 1) return '昨天';
    if (d === 2) return '前天';
    var wd = WD[new Date(at).getDay()], ws = weekStart(now), wa = weekStart(at);
    if (wa === ws) return '這週' + wd;
    if (Math.round((ws - wa) / DAY) === 7) return '上週' + wd;
    if (d < 30) return Math.round(d / 7) + ' 週前';
    if (d < 365) return Math.max(1, Math.round(d / 30.4)) + ' 個月前';
    return Math.round(d / 365) + ' 年前';
  }
  // 記憶上的時間戳：存的是絕對時間，給模型看時才換成「12/2，這週三」（同一年不寫年份）
  function stamp(at, now) {
    at = num(at, 0); now = num(now, Date.now());
    if (!at) return '';
    var d = new Date(at), y = new Date(now).getFullYear() === d.getFullYear() ? '' : d.getFullYear() + '/';
    return y + (d.getMonth() + 1) + '/' + d.getDate() + '，' + relDay(at, now);
  }
  // 一條回憶在提示詞裡的樣子。過去式的（已經改變或已經有結果）會標出來；兩週以前寫的狀態改說「當時」，免得把舊狀態當成現在。
  function memLine(m, now, prefix) {
    // 一條就是一行：內容裡的換行收成空格，不會被看成提示詞裡的另一段
    var flat = function (x) { return str(x).replace(/\s+/g, ' ').trim(); };
    var at = num(m.createdAt, now), old = now - at > 14 * DAY, st = flat(m.state);
    var tail = m.resolved ? '（過去的事了）' : st ? (old ? '（當時：' + st + '）' : '（現在：' + st + '）') : '';
    return '- ' + (prefix || '') + '[' + stamp(at, now) + '] ' + flat(m.content) + (m.image ? '（附圖' + (m.imageName ? '「' + flat(m.imageName) + '」' : '') + '）' : '') + tail;
  }

  // ---- 秘密：密碼、金鑰、卡號、身分證號不寫進記憶；精確地址和電話只留路名 ----
  function luhn(d) {
    var s = 0, alt = false;
    for (var i = d.length - 1; i >= 0; i--) { var n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; }
    return s % 10 === 0;
  }
  var SECRET = [
    // 優先遮掉整段憑證，避免只遮掉中間一段而留下其餘內容。
    { k: 'key', re: /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{12,}/gi },
    { k: 'key', re: /(?:\b(?:api[_ -]?key|access[_ -]?token|refresh[_ -]?token|client[_ -]?secret)|API\s*(?:金鑰|密鑰|密钥))["']?\s*[:：=]\s*["']?[A-Za-z0-9._~+/=-]{8,}/gi },
    { k: 'card', re: /(?:\d[ \-]?){12,18}\d/g, ok: function (m) { var d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && luhn(d); } },
    { k: 'key', re: /(?:sk-[A-Za-z0-9_\-]{16,}|sk_(?:live|test)_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_\-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[abprs]-[A-Za-z0-9\-]{10,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{6,})/g },
    { k: 'token', re: /(?=[A-Za-z0-9_\-]*\d)(?=[A-Za-z0-9_\-]*[A-Za-z])[A-Za-z0-9_\-]{32,}/g },
    { k: 'id', re: /(?:^|[^A-Za-z0-9])([A-Z][12890]\d{8}|\d{17}[\dXx])(?![A-Za-z0-9])/g },
    { k: 'password', re: /(?:密碼|密码|password|passwd|pwd|PIN\s*碼?|驗證碼|验证码|提款碼)\s*(?:是|為|为|:|：|=|就是|改成)?\s*[「"'“]?[A-Za-z0-9!@#$%^&*_.\-]{4,}/gi },
    { k: 'address', soft: true, re: /[㐀-鿿]{1,6}(?:路|街|大道)(?:[一二三四五六七八九十\d]+段)?\s*\d+\s*(?:巷\s*\d+\s*(?:弄\s*\d+\s*)?)?號(?:\s*\d+\s*樓)?(?:之\s*\d+)?/g, keep: function (m) { return m.replace(/(?:[一二三四五六七八九十\d]+段)?\s*\d[\s\S]*$/, '') + '（門牌略）'; } },
    { k: 'phone', soft: true, re: /(?:\+?886[\s\-]?|0)9\d{2}[\s\-]?\d{3}[\s\-]?\d{3}/g, keep: function () { return '（電話略）'; } }
  ];
  // → { kinds:[...], hard:是否有不能留的東西, clean:遮掉以後的文字 }
  function secrets(text) {
    var t = str(text), kinds = [], hard = false;
    SECRET.forEach(function (s) {
      t = t.replace(s.re, function (m) {
        var hit = s.k === 'id' ? arguments[1] : m;
        if (s.ok && !s.ok(hit)) return m;
        if (kinds.indexOf(s.k) < 0) kinds.push(s.k);
        if (!s.soft) hard = true;
        return s.keep ? s.keep(hit) : m.replace(hit, '［已略］');
      });
    });
    return { kinds: kinds, hard: hard, clean: t };
  }

  // ---- 會變的事實：住哪、做什麼工作。只看「對方自己」的事（不是對方的妹妹、朋友…）----
  var OTHERS = /(媽媽|爸爸|母親|父親|爸媽|哥哥|姊姊|姐姐|弟弟|妹妹|阿嬤|阿公|奶奶|爺爺|外婆|外公|朋友|同事|室友|主管|老闆|同學|男友|女友|男朋友|女朋友|老公|老婆|前任|鄰居|家人|表[哥姊姐弟妹]|堂[哥姊姐弟妹]|學長|學姊|學弟|學妹|小孩|兒子|女兒)/;
  var SLOT = {
    location: { re: /(?:搬家?到|搬去|搬來|搬回|住在|住到|現在住|新家在)\s*([㐀-鿿A-Za-z]{2,8})/, change: /搬/, not: /老家|以前住|小時候|曾經住|出差|旅行|旅遊|去玩|飯店|民宿/ },
    job: { re: /(?:換工作|跳槽|轉職|離職|錄取|面試上|到職|新工作|(?:公司|工作室|店|醫院|學校|銀行|事務所|診所)[^，。]{0,4}(?:當|做|上班|工作|任職)|(?:當|做)[^，。]{0,8}(?:師|員|企劃|設計|工程|業務|老師|主管|經理|店長|編輯|記者|護士))/, change: /換工作|跳槽|轉職|離職|錄取|面試上|新工作|到職|新公司|換到/, not: /打工換宿|想換工作|考慮|如果/ }
  };
  // → { slot, value, change } 或 null
  function slotOf(text) {
    var t = str(text);
    if (!/^對方|^你/.test(t)) return null;
    for (var k in SLOT) {
      var s = SLOT[k], m = t.match(s.re);
      if (!m || s.not.test(t)) continue;
      // 關鍵詞前面出現別人（「對方的妹妹搬到…」）就不是對方自己的事
      if (OTHERS.test(t.slice(0, m.index))) continue;
      return { slot: k, value: k === 'location' ? m[1].replace(/(?:了|啦|喔|囉|耶|的)+$/, '') : norm(t), change: s.change.test(t) };
    }
    return null;
  }
  function samePlace(a, b) { a = norm(a); b = norm(b); return !!a && !!b && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0 || a.slice(0, 2) === b.slice(0, 2)); }
  // 新的一條和舊的同一格：same（同一件事，不用再記）／replace（舊的變成過去，新的為準）／null（無關）
  function slotRelation(next, old) {
    var a = slotOf(next), b = slotOf(old);
    if (!a || !b || a.slot !== b.slot) return null;
    if (a.slot === 'location') return samePlace(a.value, b.value) ? 'same' : 'replace';
    return near(next, old, 0.6) ? 'same' : 'replace';
  }

  // ---- 近似重複（「珍奶半糖少冰」說了三次）----
  var ALIAS = [[/珍奶/g, '珍珠奶茶'], [/男友/g, '男朋友'], [/女友/g, '女朋友'], [/手搖(?!飲)/g, '手搖飲'], [/咖啡廳/g, '咖啡店'], [/貓咪/g, '貓'], [/狗狗/g, '狗']];
  var WEAK = '的了是在也就都和嗎呢吧啊喔哦嗯這那有很要會說又跟把被給她他它我你';
  var GENERIC = { '喜歡': 1, '最喜': 1, '最愛': 1, '超愛': 1, '討厭': 1, '一定': 1, '一次': 1, '每次': 1, '今天': 1, '昨天': 1, '最近': 1, '現在': 1, '已經': 1, '之前': 1, '以前': 1, '上週': 1, '這週': 1, '下週': 1, '明天': 1, '一直': 1, '一個': 1, '真的': 1, '覺得': 1, '還是': 1, '時候': 1, '常常': 1, '特別': 1, '非常': 1, '重要': 1, '很重': 1, '事情': 1 };
  // Use the same keys in the idle index and on a cold turn. CJK
  // bigrams occupy two UTF-16 units, so their integer values cannot
  // collide with the small vocabulary IDs or alphanumeric strings.
  const aliasNames = new RegExp(ALIAS.map(a => a[0].source).join('|'));
  const weakChars = new Set(Array.from(WEAK, termKey));
  const genericPairs = new Set(Object.keys(GENERIC).map(termKey));
  function collectSalient(t, add) {
    let s = str(t);
    if (aliasNames.test(s)) for (const [pattern,replacement] of ALIAS) s=s.replace(pattern,replacement);
    if (s.includes('（')) {
      // A pasted note may contain thousands of unmatched opening marks.
      // Only search the prefix that can still contain a closing mark.
      const end=s.lastIndexOf('）')+1;
      if (end) s=s.slice(0,end).replace(/（[^）]*）/g,'｜')+s.slice(end);
    }
    if (s.includes('對方')) s=s.replace(/對方/g,'｜');
    let last=0;
    for (let i=0;i<s.length;i++) {
      const c=s.charCodeAt(i);
      if (c<0x3400 || c>0x9fff || weakChars.has(c)) { last=0; continue; }
      if (last) {
        const pair=(last<<16)|c;
        if (!genericPairs.has(pair)) add(pair);
      }
      last=c;
    }
    const latin=s.toLowerCase().match(/[a-z0-9]{3,}/g);
    if (latin) for (const word of latin) add(word);
  }
  function salient(t) {
    const out = Object.create(null);
    collectSalient(t, w => { out[typeof w==='string' ? w : String.fromCharCode(w>>>16,w&65535)] = 1; });
    return Object.keys(out);
  }
  // 同一輪只拆一次候選。只保留已選出的少數幾條，離開函式即釋放。
  function distinctHalf(lease) {
    const kept = [];
    return function (row) {
      const cached=lease?.rows?.get(row.id), body=str(row.content);
      if (cached && cached.charCodeAt(4)===body.length && cached.startsWith(body,5+cached.charCodeAt(3))) {
        const offset=5+cached.charCodeAt(0)+cached.charCodeAt(1)+cached.charCodeAt(2);
        const size=cached.length-offset;
        if (size<3) return true;
        for (const other of kept) {
          const need=Math.max(3,Math.ceil(Math.min(size,other.size)/2));
          let common=0;
          for (let i=offset;i<cached.length;i++) if (other.has(cached.charCodeAt(i)) && ++common>=need) return false;
        }
        const words=new Set();
        for (let i=offset;i<cached.length;i++) words.add(cached.charCodeAt(i));
        kept.push(words);
        return true;
      }
      const words = new Set();
      collectSalient(body, key => words.add(lease?.words?.get(key) ?? key));
      if (words.size >= 3) {
        for (const other of kept) {
          const need = Math.max(3, Math.ceil(Math.min(words.size, other.size) / 2));
          let common = 0;
          for (const word of other) if (words.has(word) && ++common >= need) return false;
        }
        kept.push(words);
      }
      return true;
    };
  }
  // 兩條是不是在講同一件事：重點詞重疊 ≥ at（以短的那條為分母），而且至少共用 3 個
  function near(a, b, at) {
    var A = salient(a), B = salient(b);
    if (A.length < 2 || B.length < 2) return false;
    var set = {}, n = 0;
    A.forEach(function (x) { set[x] = 1; });
    B.forEach(function (x) { if (set[x]) n++; });
    return n >= 3 && n / Math.min(A.length, B.length) >= (at == null ? 0.5 : at);
  }
  // 寫入前的判斷。olds：同一角色現有、沒撤回的記憶（{ id, content, kind, pinned, createdAt, resolved }）
  // → { action:'add'|'same'|'replace', id?, replace:[被取代的 id], done:[因為這條而有了結果的 id] }
  var MERGE_KINDS = { preference: 1, fact: 1 };
  var OUTCOME = /上了|錄取|沒上|落榜|考完|結束了|搞定|過了|沒過|順利|結果|成功|失敗|拿到|收到|有消息|出來了|好了|康復|出院|分手了|和好/;
  var PENDING = /等|還沒|準備|要去|快要|下週|明天|後天|下個月|結果|考試|面試|約了/;
  function shared2(a, b) {
    var A = salient(a), B = {};
    salient(b).forEach(function (x) { B[x] = 1; });
    return A.filter(function (x) { return B[x]; });
  }
  function writePlan(next, olds) {
    var out = { action: 'add', replace: [], quiet: [], done: [] }, c = str(next && next.content), kind = str(next && next.kind) || 'event';
    (olds || []).forEach(function (o) {
      if (!o || o.retracted || o.card || o.source === 'keep') return;
      var rel = slotRelation(c, o.content);
      if (rel === 'same' && out.action === 'add') { out.action = 'same'; out.id = o.id; return; }
      if (rel === 'replace') {
        var a = slotOf(c), b = slotOf(o.content);
        out.replace.push(o.id);
        if (a && b && a.change && b.change && shared2(c, o.content).length >= 2) out.quiet.push(o.id);
        return;
      }
      if (out.action === 'add' && MERGE_KINDS[kind] && str(o.kind) === kind && near(c, o.content, 0.6)) { out.action = 'same'; out.id = o.id; return; }
      // 「下週三有面試（還在等）」之後說「面試上了」：舊的那條有了結果，標成過去式
      if (!o.resolved && OUTCOME.test(c) && (PENDING.test(str(o.state)) || PENDING.test(str(o.content))) && shared2(c, o.content).length >= 1 && num(o.createdAt, 0) <= num(next.at, Infinity)) out.done.push(o.id);
    });
    if (out.replace.length && out.action === 'same') { out.replace = out.replace.filter(function (id) { return id !== out.id; }); }
    if (out.replace.length) out.action = out.action === 'same' ? 'same' : 'replace';
    return out;
  }

  // ---- 挑回憶：釘選的最多先帶 pinKeep 條，其餘和一般記憶一起依相關程度排；講同一件事的只留一條 ----
  // mems：沒撤回的記憶；ranked：rank() 依相關排好的（可以含釘選的）；o：{ limit, pinKeep, fill }
  function pick(mems, ranked, o) {
    o = o || {};
    var limit = Math.max(1, num(o.limit, 6)), pinKeep = Math.max(0, num(o.pinKeep, 0)), fill = Math.max(0, num(o.fill, 2));
    var live = (mems || []).filter(function (m) { return m && !m.retracted; }), out = [], seen = {};
    const accept = distinctHalf(o.termIndex);
    function add(m) {
      if (seen[m.id] || out.length >= limit) return;
      seen[m.id] = 1;
      if (accept(m)) out.push(m);
    }
    // 1. 釘選的事實（使用者親手收藏的那句話不算，它會出現在說話範例裡；相關時照樣會被想起）
    live.filter(function (m) { return m.pinned && m.source !== 'keep' && !m.resolved; })
      .sort(function (a, b) { return num(b.importance, 3) - num(a.importance, 3) || num(b.createdAt, 0) - num(a.createdAt, 0); })
      .slice(0, Math.min(pinKeep, Math.max(0, limit - 2))).forEach(add);
    // 2. 相關的，照排名
    if (ranked) for (const m of ranked) {
      if (out.length>=limit) break;
      if (m && !m.retracted) add(m);
    }
    // 3. 還有空位：補最重要（5 分的人生大事）、沒過期的（不補已經是過去式的和收藏的話）。
    //    12/12 起只補 5 分的、而且已經有相關的就不補：平常的「重要」記憶留給長期輪廓，不要每句都塞
    if (out.length < limit && !out.length && fill > 0) {
      live.filter(function (m) { return !seen[m.id] && !m.resolved && m.source !== 'keep' && num(m.importance, 3) >= 5; })
        .sort(function (a, b) { return num(b.importance, 3) - num(a.importance, 3) || num(b.hits, 0) - num(a.hits, 0) || num(b.createdAt, 0) - num(a.createdAt, 0); })
        .slice(0, Math.min(fill, limit - out.length)).forEach(add);
    }
    return out;
  }

  // ---- 長期輪廓：每回合都帶著的一小段「你一直記得的對方」 ----
  // mems：沒撤回的記憶；o：{ max 字數, skip 已經出現在回憶裡的文字, sens 敏感詞 regex, hasFacts 已有「已知狀況」區塊 }
  function short(t, n) { var a = Array.from(str(t).replace(/^對方(的)?/, '').replace(/[。！!]+$/, '')); return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); }
  // → [{ k:'現況'|'收藏的事'|'喜好與在意的事'|'身邊的人', items:[{ id, text }] }]（記憶館也用這個顯示）
  function profileParts(mems, o) {
    o = o || {};
    var skip = str(o.skip), sens = o.sens, used = {}, parts = [];
    var live = (mems || []).filter(function (m) { return m && !m.retracted && !m.resolved && m.source !== 'keep' && !(sens && sens.test(str(m.content))) && skip.indexOf(str(m.content)) < 0; });
    function newest(slot) { var r = null; live.forEach(function (m) { var s = slotOf(m.content); if (s && s.slot === slot && (!r || num(m.createdAt, 0) > num(r.createdAt, 0))) r = m; }); return r; }
    function add(k, list, n) { list.forEach(function (m) { used[m.id] = 1; }); if (list.length) parts.push({ k: k, items: list.map(function (m) { return { id: m.id, text: short(m.content, n) }; }) }); }
    var byImp = function (a, b) { return num(b.importance, 3) - num(a.importance, 3) || num(b.hits, 0) - num(a.hits, 0) || num(b.createdAt, 0) - num(a.createdAt, 0); };
    if (!o.hasFacts) add('現況', ['location', 'job'].map(newest).filter(Boolean), 26);
    add('收藏的事', live.filter(function (m) { return !used[m.id] && m.pinned; }).sort(byImp).slice(0, 3), 24);
    var lk = [], accept = distinctHalf();
    live.filter(function (m) { return !used[m.id] && m.kind === 'preference' && num(m.importance, 3) >= 3; }).sort(byImp)
      .forEach(function (m) { if (lk.length < 4 && accept(m)) lk.push(m); });
    add('喜好與在意的事', lk, 22);
    add('身邊的人', live.filter(function (m) { return !used[m.id] && OTHERS.test(str(m.content)) && /叫|名字|是/.test(str(m.content)) && num(m.importance, 3) >= 3; }).sort(byImp).slice(0, 3), 22);
    return parts;
  }
  function profile(mems, o) {
    o = o || {};
    var max = num(o.max, 240), parts = profileParts(mems, o);
    if (!parts.length) return '';
    var body = parts.map(function (p) { return p.k + '：' + p.items.map(function (x) { return x.text; }).join('；'); }).join('｜');
    var a = Array.from(body);
    if (a.length > max) body = a.slice(0, max - 1).join('') + '…';
    return '你一直記得的對方（長期記憶，自然地放在心上，不用每次提）：' + body;
  }

  // ---- 每日摘要：把每次整理出的「上次聊到」依日期留下來，長聊天時給模型看最近幾天的故事 ----
  // list：[{ d:'2026-12-4', at, t }]；回傳新的 list（同一天合併、最多留 days 天）
  function epAdd(list, text, at, o) {
    o = o || {};
    var t = str(text).replace(/\s+/g, ' ').trim(), days = num(o.days, 21), per = num(o.perDay, 140);
    var L = Array.isArray(list) ? list.filter(function (x) { return x && typeof x.t === 'string' && x.d; }).slice() : [];
    if (!t) return L;
    var d = dayKey(at), last = L.length ? L[L.length - 1] : null;
    var sources = Array.isArray(o.sources) ? o.sources : [];
    var prior = last && Array.isArray(last.sources) ? last.sources : [];
    if (last && last.d === d && !last.stale && !o.split && prior.length + sources.length <= 160) {
      last = L[L.length - 1] = Object.assign({}, last);
      if (sources.length) last.sources = Array.from(new Set(prior.concat(sources)));
      if (last.t.indexOf(t) < 0 && !near(last.t, t, 0.7)) {
        var merged = last.t + '；' + t, arr = Array.from(merged);
        // 太長時保留最新的那段（後面的比較完整）
        last.t = arr.length > per ? '…' + arr.slice(arr.length - per + 1).join('') : merged;
      }
      last.at = at;
    } else {
      var day = { d: d, at: at, t: Array.from(t).slice(0, per).join('') };
      if (sources.length) day.sources = sources.slice();
      L.push(day);
    }
    return L.slice(-days);
  }
  // 給模型看的幾行：不含今天（今天的在聊天紀錄和「上次聊到」裡），最近 n 天、總字數上限
  function epLines(list, now, o) {
    o = o || {};
    var n = num(o.n, 4), max = num(o.chars, 260), today = dayKey(now);
    var L = (Array.isArray(list) ? list : []).filter(function (x) { return x && !x.stale && x.d !== today && num(x.at, 0) < num(now, Date.now()); }).slice(-n);
    var lines = L.map(function (x) { var dt = new Date(x.at); return '- ' + (dt.getMonth() + 1) + '/' + dt.getDate() + '（' + relDay(x.at, now) + '）：' + x.t; });
    while (lines.length > 1 && lines.join('\n').length > max) lines.shift();
    return lines.length ? '最近幾天聊過的（舊→新）：\n' + lines.join('\n') : '';
  }
  // 忘掉一件事時，摘要裡提到它的那幾天也一起拿掉
  function epForget(list, text) {
    return (Array.isArray(list) ? list : []).filter(function (x) { return !(x && (dependsOn(x.t, text, '') || near(x.t, text, 0.5))); });
  }

  // ---- 角色說話規則表 ----
  var KEYLINE = /^(世界觀|平常的情緒|自己會做的事|社交帳號|核心規則|外文名|國籍|MBTI|多維人格|優點|缺點|恐懼|願望|說話方式|不會用的詞|對話範例|種族|代表物)[：（;；]/;
  // SillyTavern 角色卡常見的通用指令（英文、跟角色無關）：不要當成角色的核心規則
  var BOILER = /(\{\{\s*(char|user|original)\s*\}\}|\bnext reply\b|\bfictional (chat|roleplay)\b|\broleplay\b|\brole-?play\b|\bin character\b|\bstay in character\b|\basterisks?\b|\bnarrat|\bitalics?\b|\bwrite (in|at least|one reply|\w+'s)|\bavoid repetition\b|\bnsfw\b|\bparagraphs?\b|\bdo not (write|speak|decide) (for|as)\b|\bdescriptive\b|\bdrive the (plot|story)\b)/i;
  function boiler(line) {
    var s = str(line).trim();
    if (!s) return true;
    var latin = (s.match(/[A-Za-z]/g) || []).length, han = (s.match(/[㐀-鿿]/g) || []).length;
    return latin > han * 2 && BOILER.test(s);
  }
  var PET = /^(寶貝|寶寶|親愛的?|老婆|老公|甜心|心肝|baby|honey|darling|dear|小可愛|乖乖)$/i;
  function sheet(data, o) {
    data = data || {}; o = o || {};
    var sp = data.speech || {}, ex = str(data.systemExtra), lines = ex.split('\n');
    var out = { name: str(o.name), selfRef: '', emoji: '', action: '', kaomoji: '', banned: [], good: [], bad: [], core: [], speech: '', rest: '', post: str(sp.post).trim().slice(0, 300),
      fit: sp.fit === 'strict' ? 'strict' : 'standard', length: sp.length || 'short', callUser: str(sp.callUser).trim(), catchphrases: Array.isArray(sp.catchphrases) ? sp.catchphrases.filter(Boolean) : [] };
    var keep = [], i = 0, cur = null;
    for (i = 0; i < lines.length; i++) {
      var L = lines[i], m;
      if (cur === 'ex') {
        if (/^（(照這個感覺說|錯誤示範)/.test(L)) { exLine(L); continue; }
        if (!KEYLINE.test(L) && L.trim() && (out.good.length || out.bad.length)) { var last = out._last; if (last) last.a += '\n' + L.trim(); continue; }
        cur = null;
      }
      if (cur === 'core') {
        if ((m = L.match(/^\s*\d+[.、]\s*(.+)$/))) { if (!boiler(m[1])) out.core.push(m[1].trim()); continue; }
        cur = null;
      }
      if ((m = L.match(/^說話方式：(.*)$/))) {
        var s = m[1], parts = s.split('；').filter(function (p) {
          var q;
          if ((q = p.match(/^自稱「(.+)」$/))) { out.selfRef = q[1]; return false; }
          if ((q = p.match(/^emoji：(.+)$/))) { out.emoji = q[1] === '禁用' ? 'off' : q[1] === '大量' ? 'many' : 'natural'; return false; }
          if ((q = p.match(/^常用顏文字\s*(.+)$/))) { out.kaomoji = q[1].trim(); return false; }
          if ((q = p.match(/^動作描寫：(.+)$/))) { out.action = q[1] === '關閉' ? 'off' : q[1] === '少量' ? 'few' : 'more'; return false; }
          return !/^說話風格：自然日常$|^敬語：隨意$|^文字：日常口語$|^訊息形式：自動判斷$/.test(p);
        });
        out.speech = parts.join('；');
        continue;
      }
      if ((m = L.match(/^不會用的詞：(.+)$/))) { m[1].split(/[、,，\/／]/).forEach(function (w) { w = w.trim(); if (w && out.banned.indexOf(w) < 0) out.banned.push(w); }); continue; }
      if (/^對話範例：\s*$/.test(L)) { cur = 'ex'; continue; }
      if (/^核心規則（[^）]*）：\s*$/.test(L)) { cur = 'core'; continue; }
      keep.push(L);
    }
    function exLine(L) {
      var bad = /^（錯誤示範/.test(L), body = L.replace(/^（[^）]*）/, '').replace(/^［[^］]*］/, ''), mm = body.match(/^對方：([\s\S]*?)\s*→\s*你：([\s\S]*)$/);
      if (!mm) return;
      var e = { q: mm[1].trim(), a: mm[2].trim() };
      (bad ? out.bad : out.good).push(e); out._last = e;
    }
    delete out._last;
    // 「不會叫你寶貝」這類，也當成禁用詞
    (Array.isArray(data.neverDo) ? data.neverDo : []).forEach(function (n) {
      var q = str(n).match(/叫(?:你|對方)「?([^」，。、\s]{1,6})」?$/);
      if (q && out.banned.indexOf(q[1]) < 0) out.banned.push(q[1]);
    });
    var notes = str(sp.notes);
    if (!out.emoji) out.emoji = /不用 ?emoji/i.test(notes) ? 'off' : /很常用 ?emoji/i.test(notes) ? 'many' : Array.isArray(sp.emojis) && sp.emojis.length ? 'natural' : '';
    if (!out.action && /不寫括號動作/.test(notes)) out.action = 'off';
    if (!out.kaomoji) { var k = notes.match(/常用\s*([(（][^)）]{1,12}[)）])/); if (k) out.kaomoji = k[1]; }
    var rest = keep.join('\n').replace(/^【角色詳細設定（創建時填寫）】\s*/, '').trim();
    out.rest = rest ? '【角色詳細設定】\n' + rest : '';
    return out;
  }
  // 回覆前的一小段提醒（放在聊天紀錄後面）。o：{ voice, stage, family, crisis, maxChars }
  var LEN_WORD = { short: '短訊息，一次 2–4 則、每則一行', medium: '一次 1–3 則，每則一兩句', long: '可以打一整段' };
  function anchor(sh, o) {
    o = o || {};
    if (!sh || o.crisis) return '';
    var p = [];
    var who = '你是' + sh.name + (o.voice ? '：' + o.voice : '');
    p.push(who);
    if (sh.selfRef) p.push('自稱「' + sh.selfRef + '」');
    if (LEN_WORD[sh.length]) p.push(LEN_WORD[sh.length]);
    if (sh.catchphrases.length) p.push('口頭禪偶爾用（' + sh.catchphrases.slice(0, 3).join('／') + '），不要每句塞');
    if (sh.banned.length) p.push('不說：' + sh.banned.slice(0, 6).join('、'));
    if (sh.emoji === 'off') p.push('不用 emoji');
    if (sh.action === 'off') p.push('不寫括號動作或旁白');
    if (sh.callUser) p.push('叫對方「' + sh.callUser + '」');
    if (o.family) p.push('你們是家人（' + o.family + '），只用家人的方式相處');
    else if (o.stage) p.push('現在的關係：' + o.stage);
    if (sh.post) p.push(sh.post.replace(/\s+/g, ' ').slice(0, 120));
    var s = '（回覆前提醒：' + p.join('。') + '。照你自己的口吻接著回，不要提到這段提醒。）';
    var a = Array.from(s), max = num(o.maxChars, 220);
    return a.length > max ? a.slice(0, max - 2).join('') + '。）' : s;
  }

  // ---- 輸出的便宜檢查與就地修正 ----
  var ASSIST_ID = /(作為|身為)(一個|一名)?\s*(AI|ＡＩ|人工智慧|人工智能|語言模型|语言模型|AI ?助手|虛擬助理)|我(只)?是(一個|一款)?\s*(AI|ＡＩ|人工智慧|人工智能|語言模型|语言模型|聊天機器人|虛擬助理|AI ?助手)/;
  var ASSIST_SVC = /有什麼(我)?(可以|能)(幫|为|為|帮)(你|您)|有什么(我)?可以帮|還有(什麼|其他)(問題|需要)(嗎|的話)|希望(這|以上|我的回答)?(對你|对你)?有(所)?幫助|如果(你|您)還有(其他|任何)(問題|疑問)|請隨時(告訴|問)我|很高興(能)?為(你|您)(服務|解答)/;
  var ASSIST = new RegExp(ASSIST_ID.source + '|' + ASSIST_SVC.source);
  // 虛擬角色（數位生命）可以承認自己是 AI，只檢查客服腔
  function assistRe(virtual) { return virtual ? ASSIST_SVC : ASSIST; }
  var MD_LINE = /^\s*(?:#{1,6}\s+|[-*•・]\s+|\d{1,2}[.)、]\s+|>\s+)/;
  var KAO = /[´｀`ω▽∀・ﾟ°дД≧≦＞＜><^_~;；ﾉ‿◕•̀́︿﹏｡゜○●◎☆★♪♡╯╰□┐┌ε∩∪⌒ˇ・ー\-=+*o0OxX]/;
  var S2T = (function () {
    var p = '这這们們个個说說话話时時么麼没沒还還吗嗎会會对對来來为為过過现現样樣点點爱愛欢歡觉覺应應该該让讓头頭东東见見电電车車问問题題间間门門开開关關长長气氣动動机機学學实實体體难難边邊两兩给給经經认認识識谁誰饭飯钱錢买買卖賣错錯帮幫别別听聽讲講写寫读讀书書记記忆憶梦夢线線级級场場岁歲广廣乐樂节節热熱万萬与與业業丢丟严嚴临臨丽麗举舉义義习習乡鄉乱亂亚亞产產亲親亿億仅僅从從价價众眾优優伤傷侣侶俩倆债債兰蘭兴興养養冻凍净淨凉涼减減凤鳳凭憑击擊刘劉则則刚剛创創剧劇劝勸办辦务務劳勞势勢区區医醫华華单單卫衛却卻厅廳压壓厌厭县縣参參双雙变變号號叹嘆吓嚇启啟员員响響唤喚团團园園围圍图圖圆圓圣聖坏壞块塊坚堅垫墊处處备備够夠夹夾夺奪奋奮妆妝妇婦妈媽娱娛婴嬰孙孫宁寧宝寶宠寵审審寻尋导導将將尔爾尝嘗层層属屬岛島帅帥师師带帶庄莊庆慶库庫废廢异異弃棄张張弹彈归歸当當录錄彻徹怀懷态態怜憐总總恋戀恶惡恼惱悦悅惊驚惯慣愤憤忧憂战戰户戶扑撲执執扩擴扫掃扬揚护護报報担擔拥擁拦攔择擇挂掛挡擋挤擠挥揮捡撿换換据據损損摆擺摇搖敌敵数數断斷无無旧舊显顯晓曉暂暫术術杀殺杂雜权權条條极極构構标標树樹桥橋检檢欧歐毕畢汇匯汉漢沟溝泪淚洁潔浅淺测測济濟浓濃涨漲渐漸温溫湾灣满滿滚滾灭滅灯燈灵靈灾災烂爛烦煩烧燒爷爺牵牽犹猶独獨猪豬猫貓环環画畫疗療疯瘋盖蓋盘盤着著码碼确確礼禮离離种種积積称稱稳穩穷窮笔筆签簽简簡紧緊红紅约約纪紀纯純纸紙练練组組细細织織终終绍紹结結绕繞络絡绝絕统統继繼续續维維绿綠缓緩编編缘緣网網罗羅职職联聯聪聰肤膚胜勝脑腦脚腳艺藝苏蘇药藥获獲营營蓝藍虑慮虽雖补補装裝观觀规規视視览覽触觸计計订訂讨討训訓议議讯訊许許论論设設访訪证證评評诉訴词詞译譯试試诗詩诚誠询詢详詳语語误誤请請课課调調谈談谢謝谦謙负負财財责責败敗货貨质質贪貪购購贴貼贵貴费費资資赌賭赏賞赔賠赖賴赚賺赛賽赞讚赠贈赢贏赶趕跃躍轮輪转轉软軟轻輕载載较較辆輛辈輩输輸辞辭达達迁遷迈邁运運进進远遠违違连連迟遲选選递遞遗遺邮郵邻鄰酱醬释釋针針钟鐘钢鋼钥鑰铁鐵银銀链鏈销銷锁鎖锅鍋键鍵镜鏡闪閃闭閉闲閒闷悶闹鬧闻聞阅閱队隊阳陽阴陰阶階际際陆陸陈陳险險随隨隐隱雾霧静靜韩韓页頁顶頂项項顺順须須顾顧顿頓预預领領频頻颜顏风風飞飛饮飲饱飽饼餅馆館驾駕验驗骂罵骗騙骑騎鱼魚鸡雞鸭鴨麦麥龙龍齐齊齿齒适適尽盡历歷呗唄哟喲啰囉发發';
    var m = {};
    for (var i = 0; i + 1 < p.length; i += 2) m[p[i]] = p[i + 1];
    return m;
  })();
  var S2T_PRE = [[/头发/g, '頭髮'], [/理发/g, '理髮'], [/发型/g, '髮型'], [/吹发/g, '吹髮']];
  function toTrad(t) {
    var s = str(t), hit = 0, i;
    for (i = 0; i < s.length; i++) if (S2T[s[i]]) { hit++; break; }
    if (!hit) return s;
    S2T_PRE.forEach(function (a) { s = s.replace(a[0], a[1]); });
    var out = '';
    for (i = 0; i < s.length; i++) out += S2T[s[i]] || s[i];
    return out;
  }
  function isAction(inner) {
    var s = str(inner), han = (s.match(/[㐀-鿿]/g) || []).length;
    return han >= 2 && han / Array.from(s).length >= 0.5 && !(s.match(KAO) && han < 3);
  }
  var EMOJI = /(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator})(?:️|‍(?:\p{Extended_Pictographic}))*️?/gu;
  // st：sheet() 的結果，加上 { zh: 角色用中文說話, virtual: 角色是虛擬角色（可以承認自己是 AI） }
  // → { text, fixed:[...]}；text 為空字串表示這一行整行拿掉
  function fixLine(line, st) {
    st = st || {};
    var t = str(line), fixed = [];
    function did(k) { if (fixed.indexOf(k) < 0) fixed.push(k); }
    // markdown 標題整行拿掉（聊天泡泡裡不會有標題）；條列、引用只拿掉符號
    if (/^\s*#{1,6}\s/.test(t)) return { text: '', fixed: ['markdown'] };
    if (MD_LINE.test(t)) { t = t.replace(MD_LINE, ''); did('markdown'); }
    if (/\*\*[^*]+\*\*|__[^_]+__|`[^`]+`/.test(t)) { t = t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1').replace(/`([^`]+)`/g, '$1'); did('markdown'); }
    // 客服腔：整句拿掉（虛擬角色可以承認自己是 AI，只拿掉客服句）
    var as = assistRe(st.virtual);
    if (as.test(t)) {
      var parts = t.match(/[^。！？!?～~…]+[。！？!?～~…]*|[。！？!?～~…]+/g) || [], keepP = parts.filter(function (p) { return !as.test(p); });
      t = keepP.join(''); did('assistant');
    }
    // 替對方寫動作（「（你笑著點頭）」）一律拿掉
    var nar = /[（(]\s*(?:你|對方)[^（()）]{0,30}[）)]|\*(?:你|對方)[^*]{0,30}\*/g;
    if (nar.test(t)) { t = t.replace(nar, ''); did('narrate'); }
    if (st.action === 'off') {
      var t2 = t.replace(/[（(]([^（()）]{1,30})[）)]/g, function (m, inner) { return isAction(inner) ? '' : m; }).replace(/\*([^*\n]{1,30})\*/g, function (m, inner) { return isAction(inner) ? '' : m; });
      if (t2 !== t) { t = t2; did('action'); }
    }
    if (st.emoji === 'off') {
      var t3 = t.replace(EMOJI, '');
      if (t3 !== t) { t = t3; did('emoji'); }
    }
    (st.banned || []).forEach(function (w) {
      if (!w || t.indexOf(w) < 0) return;
      var rep = PET.test(w) && st.callUser && st.callUser !== w ? st.callUser : '';
      t = t.split(w).join(rep);
      if (rep) t = t.split(rep + rep).join(rep);
      did('banned');
    });
    if (st.zh) { var t4 = toTrad(t); if (t4 !== t) { t = t4; did('script'); } }
    if (fixed.length) {
      t = t.replace(/[（(]\s*[）)]/g, '').replace(/^[\s，,、；;]+/, '').replace(/[ \t]{2,}/g, ' ').trim();
      if (!/[\p{L}\p{N}]/u.test(t) && !KAO.test(t)) t = '';
    }
    return { text: t, fixed: fixed };
  }
  // 整則回覆的檢查（給「嚴格」模式決定要不要重寫一次）：只列就地修不好的問題
  var MAXC = { short: 90, medium: 180, long: 600 };
  function check(text, st) {
    st = st || {};
    var t = str(text), out = [];
    var latin = (t.match(/[A-Za-z]/g) || []).length, han = (t.match(/[㐀-鿿]/g) || []).length;
    if (st.zh && latin >= 16 && latin > han * 1.5) out.push('english');
    if (assistRe(st.virtual).test(t)) out.push('assistant');
    if (t.split('\n').filter(function (l) { return MD_LINE.test(l); }).length >= 2) out.push('markdown');
    if (/[（(]\s*(?:你|對方)[^（()）]{0,30}[）)]/.test(t)) out.push('narrate');
    var body = t.replace(/\[\[[^\]]*\]\]/g, '');
    if (Array.from(body.replace(/\s/g, '')).length > (MAXC[st.length] || 180) * 2) out.push('long');
    return out;
  }
  var CHECK_WORD = { english: '突然整段用英文', assistant: '像客服或 AI 助手在說話', markdown: '用了條列或標題', narrate: '替對方寫了動作', long: '太長了', repeat: '和你最近說過的話幾乎一樣' };
  function checkNote(list) { return (list || []).map(function (k) { return CHECK_WORD[k] || k; }).join('、'); }

  var pm = {
    relDay: relDay, stamp: stamp, memLine: memLine, secrets: secrets, slotOf: slotOf, slotRelation: slotRelation, salient: salient, near: near, writePlan: writePlan,
    pick: pick, profile: profile, profileParts: profileParts, epAdd: epAdd, epLines: epLines, epForget: epForget, sheet: sheet, anchor: anchor, boiler: boiler, toTrad: toTrad, fixLine: fixLine, check: check, checkNote: checkNote
  };

  var api = {
    v: 1, norm: norm, terms: terms, findQuote: findQuote,
    candidates: candidates, candidateBlock: candidateBlock, parseCorrections: parseCorrections, dependsOn: dependsOn, fixNote: fixNote, FIX_WORD: FIX_WORD,
    rank: rank, budgetRecall: budgetRecall, recallWhy: recallWhy,
    loops: loops, loopLines: loopLines, parseLoop: parseLoop,
    bondInit: bondInit, bondSeed: bondSeed, bondValid: valid, bondDecay: bondDecay, appraise: appraise, bondAdvance: bondAdvance, bondNote: bondNote, bondView: bondView,
    pm: pm
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ywMind = api;
})(typeof window !== 'undefined' ? window : null);
