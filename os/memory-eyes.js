/* 餘溫・記憶館 — 02 你眼中的我（THROUGH YOUR EYES）與 05 觀察手記（OBSERVATION NOTES）
 * 觀察一定要有來源：每一條都能點「為什麼這樣理解我？」看到對應的記憶，也能直接更正。
 * 推測（從對話整理）與你親自確認（你寫下／更正）明確分開。不是心理測驗報告，是私人手記。
 */
(function () {
  'use strict';
  var MM = window.MM; if (!MM) return;
  var S = MM.S, esc = MM.esc, api = MM.api;

  var FIELDS = [
    { k: 'first', en: 'FIRST IMPRESSION', zh: '第一印象', hint: '初次對話形成的印象' },
    { k: 'now', en: 'CURRENT IMPRESSION', zh: '現在的印象', hint: '根據近期交流更新的理解' },
    { k: 'persona', en: 'TEMPERAMENT', zh: '性格觀察', hint: '對話中呈現的行為傾向' },
    { k: 'speech', en: 'WAY OF SPEAKING', zh: '說話習慣', hint: '常用詞彙、語氣、表達方式' },
    { k: 'aesthetic', en: 'AESTHETIC PROFILE', zh: '審美偏好', hint: '色彩、材質、藝術風格' },
    { k: 'interest', en: 'INTERESTS', zh: '興趣圖鑑', hint: '喜歡的音樂、遊戲、創作' },
    { k: 'life', en: 'DAILY LIFE', zh: '生活習慣', hint: '你主動分享的日常' },
    { k: 'values', en: 'VALUES', zh: '價值觀', hint: '明確表達過的想法' },
    { k: 'create', en: 'AS A CREATOR', zh: '創作中的你', hint: '作品、靈感、創作方向' },
    { k: 'change', en: 'CHANGES', zh: '你的變化', hint: '不同時期的偏好變化' },
    { k: 'unknown', en: 'STILL UNKNOWN', zh: '尚未理解', hint: '我不確定、或還缺資訊的部分' }
  ];
  var FBY = {}; FIELDS.forEach(function (f, i) { f.no = (i < 9 ? '0' : '') + (i + 1); FBY[f.k] = f; });

  var RX = {
    aesthetic: /(顏色|色系|風格|材質|透明|復古|極簡|可愛|黑色|白色|藍色|粉色|深色|淺色|設計|好看|質感|光影|未來感|日系|簡約)/,
    interest: /(喜歡|愛聽|愛看|音樂|歌|遊戲|電影|動畫|漫畫|書|小說|運動|跑步|旅行|咖啡|茶|貓|狗|追劇|演唱會|拍照)/,
    life: /(每天|早上|晚上|睡|起床|吃|上班|上學|通勤|週末|假日|運動|下班|加班|午餐|晚餐|宵夜|房間|室友)/,
    values: /(覺得|認為|應該|重要|在乎|原則|討厭.{0,6}的人|不喜歡.{0,6}的人|相信|希望)/,
    create: /(創作|寫作|寫了|在寫|畫畫|畫了|作品|靈感|作曲|寫歌|設計|攝影|小說|劇本|手作|構想|點子)/
  };
  var TRAITS = [
    ['認真', /(準備|考試|加班|努力|練習|讀書|報告|進度|計畫)/],
    ['溫柔', /(照顧|擔心|陪|幫忙|心疼|安慰)/],
    ['好奇', /(想知道|為什麼|好奇|研究|查了|學)/],
    ['喜歡創造', RX.create],
    ['重視細節', /(細節|小地方|仔細|講究|一點點)/],
    ['愛探索', /(旅行|出發|第一次|挑戰|嘗試|新的)/],
    ['戀家', /(在家|宅|窩|睡覺|房間)/],
    ['重感情', /(想念|朋友|家人|在乎|約定|一起)/]
  ];

  // ---------- 快取（每位角色一份，保留 6 個版本） ----------
  function key(cid) { return 'warmth.mem.eyes.' + (cid || S.cid); }
  function cache(cid) {
    var c=MM.ls(key(cid));
    if (!c || typeof c!=='object' || (c.owner!==undefined && c.owner!==S.owner)) c={};
    c.versions=Array.isArray(c.versions)?c.versions.filter(x=>x?.fields && typeof x.fields==='object').slice(0,6):[];
    c.fixes=c.fixes || {}; c.hidden=c.hidden || {}; c.sel=c.sel || 0;
    return c;
  }
  // Exports, source sheets and corrections use the same visibility rules as the main list.
  const visibleField = f => f && Array.isArray(f.sources) &&
    f.sources.every(id=>['active','history'].includes(MM.byId(id) && MM.status(MM.byId(id)))) ? f : null;
  const visibleFix = fix => fix && (!fix.source || (MM.byId(fix.source) && !MM.byId(fix.source).retracted)) ? fix : null;
  MM.exportObservations = function () {
    if (S.revoked || S.owner!==window.WOS.draftOwner()) return null;
    const {versions,fixes,sel,hidden}=cache();
    if (!versions.length && !Object.keys(fixes).length) return null;
    const filter = (obj,valid)=>Object.fromEntries(Object.entries(obj).filter(([k,v])=>valid(v)));
    return {versions:versions.map(v=>({...v,fields:filter(v.fields,visibleField)})),fixes:filter(fixes,visibleFix),sel,hidden};
  };
  function saveCache(c) {
    if (S.revoked || S.owner!==window.WOS.draftOwner()) return false;
    const old=MM.ls(key());
    if (old?.owner!==undefined && old.owner!==S.owner) {
      MM.toast('這份印象屬於另一個帳號，未覆寫');
      return false;
    }
    c.owner=S.owner;
    c.versions=c.versions.slice(0,6);
    try { localStorage.setItem(key(),JSON.stringify(c)); return true; }
    catch { MM.toast('本機空間不足，印象沒有儲存'); return false; }
  }

  // ---------- 規則整理（沒有 AI 也能用，只根據真的記憶） ----------
  function clip(t, n) { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; }
  function strip(t) { return String(t).replace(/^.{0,14}?說：「/, '').replace(/」(（[^）]*）)?$/, ''); }
  function pickBy(re, list) { return list.filter(function (m) { return re.test(m.content); }); }
  function quoteList(ms, n) { var seen = {}, out = []; ms.forEach(function (m) { var q = clip(strip(m.content), 26); if (out.length < n && !seen[q]) { seen[q] = 1; out.push('「' + q + '」'); } }); return out.join('、'); }
  function uniq(ms) { var seen = {}; return ms.filter(function (m) { var q = strip(m.content); if (seen[q]) return false; seen[q] = 1; return true; }); }

  function localEyes(msgs) {
    var name = S.ch.name, act = S.active.slice().sort(function (a, b) { return a.createdAt - b.createdAt; }), out = {};
    function put(k, text, tags, src) { if (text) out[k] = { text: text, tags: tags || [], sources: (src || []).map(function (m) { return m.id; }), certainty:'inferred' }; }
    if (act.length) {
      var first = uniq(act).slice(0, 2);
      put('first', '剛認識的時候，我先記下的是' + quoteList(first, 2) + '。那時候我還在猜你是什麼樣的人。', [], first);
      var recent = uniq(act.slice().reverse()).slice(0, 3);
      put('now', '最近你讓我印象最深的是' + quoteList(recent, 3) + '。我對你的理解，大概就是從這些小事一點一點拼起來的。', [], recent);
    }
    var hits = [];
    TRAITS.forEach(function (t) { var ms = pickBy(t[1], act); if (ms.length) hits.push({ t: t[0], ms: ms }); });
    hits.sort(function (a, b) { return b.ms.length - a.ms.length; });
    if (hits.length) {
      var top = hits.slice(0, 3);
      put('persona', '從你說過的事看起來，你好像是' + top.map(function (h) { return h.t; }).join('、') + '的人——但這只是我的推測，你可以告訴我哪裡不對。', top.map(function (h) { return h.t; }), top.reduce(function (a, h) { return a.concat(h.ms.slice(0, 2)); }, []));
    }
    if (msgs && msgs.length >= 3) {
      var L = msgs.map(function (m) { return String(m.content || ''); }).filter(Boolean);
      var avg = Math.round(L.reduce(function (a, t) { return a + Array.from(t).length; }, 0) / L.length);
      var emo = L.filter(function (t) { return /[\u{1F300}-\u{1FAFF}☀-➿]/u.test(t); }).length / L.length;
      var ends = {}; L.forEach(function (t) { var m = t.replace(/[。！？!?.～~…\s]+$/, '').slice(-1); if (/[啦喔欸耶吧呢嗎呀哈啊嘛唷吼]/.test(m)) ends[m] = (ends[m] || 0) + 1; });
      var endTop = Object.keys(ends).sort(function (a, b) { return ends[b] - ends[a]; }).slice(0, 2);
      var q = L.filter(function (t) { return /[?？]/.test(t); }).length / L.length;
      var tags = [avg <= 12 ? '短句' : avg >= 30 ? '長段落' : '剛剛好的長度'];
      if (emo > .25) tags.push('愛用表情'); if (endTop.length) tags.push('句尾「' + endTop[0] + '」'); if (q > .3) tags.push('常問問題');
      out.speech = { text: '你傳來的訊息平均大約 ' + avg + ' 個字，' + (emo > .25 ? '常常帶著表情符號' : '不太用表情符號') + (endTop.length ? '，句尾常是「' + endTop.join('」「') + '」' : '') + (q > .3 ? '，也很常問我問題' : '') + '。這是我從最近 ' + L.length + ' 則訊息裡注意到的。', tags: tags, sources: [], certainty: 'inferred', basis: '最近 ' + L.length + ' 則你的訊息' };
    }
    ['aesthetic', 'interest', 'life', 'values', 'create'].forEach(function (k) {
      var ms = pickBy(RX[k], act).sort(function (a, b) { return (b.importance - a.importance) || (b.createdAt - a.createdAt); });
      if (!ms.length) return;
      var lead = { aesthetic: '你在意的樣子：', interest: '你喜歡的東西，我記得', life: '你跟我分享過的日常：', values: '你說過的想法裡，我記得', create: '關於你的創作，我記得' }[k];
      put(k, lead + quoteList(ms, 3) + '。', [], ms.slice(0, 3));
    });
    if (S.history.length) {
      var pairs = [];
      S.history.slice(0, 6).forEach(function (old) { var nw = MM.byId(old.supersededBy); if (nw && !nw.retracted) pairs.push([old, nw]); });
      if (pairs.length) put('change', pairs.slice(0, 2).map(function (p) { return '以前是「' + clip(strip(p[0].content), 20) + '」，現在變成「' + clip(strip(p[1].content), 20) + '」'; }).join('；') + '。你一直在變，我也跟著更新。', [], pairs.map(function (p) { return p[1]; }));
    }
    var missing = FIELDS.filter(function (f) { return f.k !== 'unknown' && !out[f.k]; }).map(function (f) { return f.zh; });
    var unk = (missing.length ? '我還不太知道你的' + missing.slice(0, 4).join('、') + (missing.length > 4 ? '等等' : '') + '。' : '') +
      '有些偏好可能只是你當時的想法，需要更多對話才能確認。' + (S.unresolved.length ? '另外，我們還有 ' + S.unresolved.length + ' 件事沒聊完。' : '');
    out.unknown = { text: unk, tags: [], sources: [], certainty: 'inferred' };
    return out;
  }

  // ---------- 用 AI 整理（有接模型時） ----------
  function aiEyes(msgs,signal) {
    var list = S.active.slice().sort(function (a, b) { return b.importance - a.importance || b.createdAt - a.createdAt; }).slice(0, 60);
    // Reserve room for each kind of evidence. Never cite an entry cut off by the input budget.
    const idx = new Map(), lines = [];
    const compact = (t,n)=>Array.from(String(t || '').replace(/\s+/g,' ').trim()).slice(0,n).join('');
    const data = (heading, rows, limit) => {
      let text = '';
      for (const row of rows) {
        if (text.length + row.length + 1 > limit) continue;
        text += '\n' + row;
      }
      return text ? '\n\n' + heading + text : '';
    };
    const facts = data('對方親自填寫的資料', S.facts.filter(f=>f?.value && !f.expired).map(f=>'- '+compact(f.label,30)+'　'+compact(f.value,160)),520);
    const said = data('對方最近傳的訊息', (msgs || []).slice(-20).reverse().map(m=>'- '+compact(m.content,60)),760);
    const start = '記憶（M 編號）\n';
    let remaining = 3900 - start.length - facts.length - said.length;
    for (const m of list) {
      const key='M'+(idx.size+1);
      const line = key+'｜'+MM.fmtD(m.createdAt)+'｜'+(MM.KIND[m.kind] || '記憶')+'｜'+
        (MM.confirmed(m)?'對方親自確認':'從對話記下')+'｜'+compact(m.content,350)+(m.state?'（'+compact(m.state,55)+'）':'');
      if (line.length+1>remaining) continue;
      lines.push(line);
      idx.set(key,m.id);
      remaining-=line.length+1;
    }
    if (!idx.size) throw new Error('沒有可以整理的記憶');
    var system = '你是「' + S.ch.name + '」。你在寫一份只有自己看的觀察手記：關於對方，你理解到了什麼。\n' +
      '規則：\n- 只能根據提供的記憶與訊息，不可以編造；沒有依據的欄位就不要寫，並在 unknown 說明還不了解什麼。\n' +
      '- 用第一人稱（我），溫柔、具體、像私人手記；不下心理診斷、不打分數、不貼負面標籤、不評價對方的價值。\n' +
      '- 每個欄位 1–3 句，60 字內；tags 最多 4 個、每個 6 字內。\n- sources 填你依據的記憶編號（例如 ["M3","M7"]）；說話習慣可以依據訊息，sources 給空陣列。\n' +
      '- certainty：只有依據全部是「對方親自確認」時寫 "confirmed"，其他一律 "inferred"。\n' +
      '- 欄位：first（第一印象）now（現在的印象）persona（性格觀察）speech（說話習慣）aesthetic（審美偏好）interest（興趣）life（生活習慣）values（價值觀）create（創作中的你）change（你的變化）unknown（尚未理解，一定要寫）。\n' +
      '只輸出 JSON：{"fields":{"first":{"text":"…","tags":[],"sources":["M1"],"certainty":"inferred"}, …}}';
    var prompt = start + lines.join('\n') + facts + said;
    return api('/api/ai/design', { signal, body: { timeoutMs:60000, system: system, prompt, maxTokens: 1600 } }).then(function (r) {
      if (signal.aborted) return;
      var t = String((r && r.text) || ''), j = t.indexOf('{'), k = t.lastIndexOf('}');
      var obj = null; try { obj = JSON.parse(t.slice(j, k + 1)); } catch (e) { obj = null; }
      var f = obj && (obj.fields || obj);
      if (!f || typeof f !== 'object') throw new Error('AI 沒有給出能讀的格式');
      var out = {};
      FIELDS.forEach(function (fd) {
        var v = f[fd.k]; if (!v || !v.text) return;
        const citations=Array.isArray(v.sources)?v.sources:[];
        if (citations.some(s=>typeof s!=='string' || !idx.has(s.trim()))) return;
        const src=[...new Set(citations.map(s=>idx.get(s.trim())))];
        // Model prose remains an inference even if every cited fact was confirmed.
        // Unsupported claims and citations outside this role's active set are excluded.
        if (!src.length && !(fd.k==='speech' && said)) return;
        if (!src.every(id => MM.status(MM.byId(id) || {})==='active' && MM.byId(id)?.characterId===S.cid)) return;
        out[fd.k] = { text: String(v.text).slice(0, 160), tags: (Array.isArray(v.tags) ? v.tags : []).slice(0, 4).map(function (x) { return String(x).slice(0, 8); }), sources: src, certainty:'inferred' };
      });
      if (!Object.keys(out).length) throw new Error('模型未提供有效依據');
      if (!out.unknown) out.unknown = localEyes(msgs).unknown;
      return {fields:out, count:idx.size};
    });
  }

  function myMessages(signal) {
    if (!S.conv) return Promise.resolve([]);
    return api('/api/conversations/' + encodeURIComponent(S.conv.id) + '/messages?limit=100',{signal}).then(function (r) {
      var list = (r && (r.messages || r)) || [];
      return (Array.isArray(list) ? list : []).filter(function (m) { return m.sender === 'user' && (m.kind === 'text' || m.kind === 'voice') && !m.meta?.recalled && !m.meta?.forgot && !m.meta?.noMem && !m.meta?.visit && !m.meta?.error; });
    }).catch(function () { return []; });
  }

  var busy=null, scheduled=0, tried=null;
  MM.cancelObservations=function(drop) {
    clearTimeout(scheduled);
    busy?.abort(); busy=null;
    if (drop) { stateSnap=null; innerSelf=null; tried=null; }
  };
  async function generate(force) {
    if (busy || S.revoked || S.loading || S.error || S.owner!==window.WOS.draftOwner() || S.view!=='eyes' || !S.cid) return;
    if (!force && (cache().versions.length || tried===S.cid)) return;
    const cid=S.cid, owner=S.owner, rows=S.list;
    const useAI=force && !S.mock && S.active.length>=3;
    if (useAI && !confirm('將這位角色最多 60 段使用中的記憶、已填寫的個人資料及最近 20 則可用的本人訊息送交目前的模型整理印象？')) return;
    // A local first read can be superseded by a new snapshot or by
    // navigating away. Only count it once the data is still current.
    // Explicit actions (including cancellation) must never auto-retry.
    if (force) tried=cid;
    const ctrl=busy=new AbortController();
    const valid=()=>busy===ctrl && !ctrl.signal.aborted && !S.revoked && !S.loading && !S.error && rows===S.list &&
      cid===S.cid && owner===window.WOS.draftOwner() && S.view==='eyes';
    MM.render();
    try {
      const msgs=MM.prefs().longTerm?await myMessages(ctrl.signal):[];
      if (!valid()) return;
      tried=cid;
      var fields,by='local',missed=false,basis=S.active.length;
      if (useAI) {
        try { const result=await aiEyes(msgs,ctrl.signal); fields=result.fields; basis=result.count; by='ai'; }
        catch { missed=true; }
      }
      if (!valid()) return;
      if (!fields) fields=localEyes(msgs);
      const c=cache();
      c.versions.unshift({at:Date.now(),by,basis,fields});
      c.sel=0;
      if (saveCache(c) && force) MM.toast(missed?'模型未回覆，已在本機整理':'已整理一版印象');
    } catch {
      if (valid()) { tried=cid; MM.toast('整理失敗，請稍後重試'); }
    } finally {
      if (busy===ctrl) {
        busy=null;
        if (!S.revoked && S.view==='eyes' && S.cid===cid && owner===window.WOS.draftOwner()) MM.render();
      }
    }
  }

  // ---------- 02 你眼中的我 ----------
  // 這條印象依據的記憶，後來有沒有被更正（記錯了／情況變了／你改過）
  function outdated(o) {
    var FIX = MM.FIX || {};
    return !!(o && o.sources && o.sources.some(function (id) { var m = MM.byId(id); return m && m.supersededBy && FIX[m.fixKind] && FIX[m.fixKind].fix; }));
  }
  MM.VIEWS.eyes = function () {
    var c = cache(), v = c.versions[c.sel] || c.versions[0];
    var h = MM.tabs() + '<header class="mm-head"><h1>你眼中的我</h1><p>初次在本機整理。你可以查看依據、修正印象，或選擇交給目前的模型重新整理。</p></header>';
    h += '<div class="mm-portrait"><div class="fr">' + MM.pickPortrait(S.ch) + '</div><p><b>' + esc(S.ch.name) + '</b> 的私人手記<br>' +
      (v ? '依據 ' + (Number(v.basis)||0) + ' 段記憶 · ' + MM.fmtFull(v.at) + '<br>' + (v.by === 'ai' ? '由 TA 用自己的語氣整理' : '用記憶整理（接上 AI 模型後會更像 TA 的口吻）') : '還沒有整理過') + '</p></div>';
    if (c.versions.length > 1) h += '<div class="mm-vers" aria-label="印象版本">' + c.versions.map(function (x, i) { return '<button class="mm-chip' + (i === c.sel ? ' on' : '') + '" data-m="eyes-ver" data-v="' + i + '">v' + (c.versions.length - i) + ' · ' + MM.fmtD(x.at) + '</button>'; }).join('') + '</div>';
    if (busy) return h + '<div class="mm-empty"><b>正在整理</b>' + esc(S.ch.name) + ' 正在翻記憶，整理對你的印象<div style="margin-top:12px"><span class="mm-think"><i></i><i></i><i></i></span></div><button class="mm-btn" data-m="eyes-stop">取消</button></div>';
    if (!v) return h + '<div class="mm-empty"><b>還沒有印象</b>' + (S.active.length ? '還沒有整理過對你的印象。' : '還沒有記憶可以整理，先多聊一聊吧。') + '<div style="margin-top:14px"><button class="mm-btn pri" data-m="eyes-gen">整理印象</button></div></div>';
    FIELDS.forEach(function (fd) {
      if (c.hidden[fd.k]) return;
      var o=visibleField(v.fields[fd.k]), fix=visibleFix(c.fixes[fd.k]);
      var text = fix ? fix.text : o ? o.text : null;
      var cls = 'mm-obs' + (fix ? ' fixed' : '') + (!text || fd.k === 'unknown' ? ' fogged' : '');
      h += '<article class="' + cls + '"><div class="k">' +
        (fix ? '<span class="mm-tag ok">你確認過</span>' : text ? '<span class="mm-tag guess">推測</span>' : '') + '</div>' +
        '<h3>' + esc(fd.zh) + '</h3><p class="tx">' + esc(text || '還沒有足夠的記憶，聊得更多之後會慢慢清楚。') + '</p>' +
        (!fix && outdated(o) ? '<p class="mm-srcnote">這一條依據的記憶後來被更正了；按下面的「重新整理印象」，會照新的版本重寫。</p>' : '');
      if (!fix && o && o.tags && o.tags.length) h += '<div class="tags">' + o.tags.map(function (t) { return '<span class="mm-tag">' + esc(t) + '</span>'; }).join('') + '</div>';
      h += '<div class="row">' + (text && fd.k !== 'unknown' ? '<button class="mm-link" data-m="eyes-why" data-v="' + fd.k + '">為什麼這樣理解我？</button>' : '') + '<button class="mm-link" data-m="eyes-fix" data-v="' + fd.k + '">' + (fd.k === 'unknown' ? '告訴 TA' : '更正') + '</button>' + (fix ? '<button class="mm-link" data-m="eyes-unfix" data-v="' + fd.k + '">還原推測</button>' : '') + '</div></article>';
    });
    var hid = Object.keys(c.hidden).filter(function (k) { return c.hidden[k]; });
    if (hid.length) h += '<p class="mm-note">你隱藏了 ' + hid.map(function (k) { return FBY[k]?.zh || ''; }).join('、') + '。<button class="mm-link" data-m="eyes-unhide">全部顯示</button></p>';
    h += '<div class="mm-gen"><button class="mm-btn" data-m="eyes-gen">重新整理印象</button></div>';
    // 不同角色眼中的你
    var others = S.chars.filter(function (x) { return x.id !== S.cid; }).map(function (x) { var cc = cache(x.id); if (cc.hidden.now) return {c:x}; var vv = cc && cc.versions && cc.versions[0]; var nf = cc && cc.fixes && cc.fixes.now; return { c: x, t: nf ? nf.text : vv && vv.fields && vv.fields.now && vv.fields.now.text }; }).filter(function (o) { return o.t; });
    h += '<div class="mm-secthead"><h2>不同角色眼中的你</h2></div>';
    h += others.length ? '<div class="mm-others">' + others.map(function (o) { return '<button class="mm-other" data-m="pick-char" data-id="' + esc(o.c.id) + '"><div class="h">' + MM.pickPortrait(o.c) + '<b>' + esc(o.c.name) + '</b></div><p>' + esc(o.t) + '</p></button>'; }).join('') + '</div>'
      : '<p class="mm-note">每位角色都有自己獨立的觀察檔案，依各自的記憶形成。走進其他角色的記憶館整理一次，就會出現在這裡。</p>';
    h += '<p class="mm-note">這裡的觀察只根據有來源的記憶整理，不是模型的隱藏推理，也不代表 AI 擁有真實的私人想法。不會用排名或分數衡量你。</p>';
    return h;
  };
  MM.VIEWS.eyesAfter = function () {
    clearTimeout(scheduled);
    if (!cache().versions.length && S.active.length && !busy && tried!==S.cid) {
      const cid=S.cid;
      scheduled=setTimeout(()=>{ if (cid===S.cid) generate(false); },0);
    }
  };

  function whySheet(k) {
    var c = cache(), v = c.versions[c.sel] || c.versions[0], o = visibleField(v?.fields[k]), fd = FBY[k];
    var h = '<p class="mm-st">為什麼這樣理解你：' + esc(fd.zh) + '</p>';
    var ms = o ? (o.sources || []).map(MM.byId).filter(Boolean) : [];
    if (ms.length) h += '<p class="mm-note" style="margin:8px 0 10px">這一條是根據下面 ' + ms.length + ' 段記憶整理的：</p><div class="mm-list" style="padding:0">' + ms.map(MM.card).join('') + '</div>';
    else h += '<div class="mm-quote" style="margin-top:12px">' + (o && o.basis ? '這一條來自' + esc(o.basis) + '的統計，不是單一段記憶。' : '這一條沒有直接對應的記憶，是從整體對話推測的——所以特別需要你確認。') + '</div>';
    h += '<div class="mm-sfoot"><button class="mm-btn" data-m="eyes-hide" data-v="' + k + '">這不像我，隱藏</button><button class="mm-btn pri" data-m="eyes-fix" data-v="' + k + '">更正這一條</button></div>';
    MM.openSheet(h, '觀察來源');
  }
  function fixSheet(k) {
    var c = cache(), v = c.versions[c.sel] || c.versions[0], o = visibleField(v?.fields[k]), fd = FBY[k], cur = visibleFix(c.fixes[k])?.text || o?.text || '';
    var h = '<p class="mm-st">' + (k === 'unknown' ? '告訴 ' + esc(S.ch.name) + ' 一件 TA 還不知道的事' : '你自己的版本：' + esc(fd.zh)) + '</p>' +
      '<label class="mm-field"><span>YOUR WORDS</span><textarea id="ef-t" maxlength="160" placeholder="' + esc(fd.hint) + '">' + esc(k === 'unknown' ? '' : cur) + '</textarea></label>' +
      '<p class="mm-note" style="margin:10px 0 0">儲存後會標成「你確認過」，也會寫進 ' + esc(S.ch.name) + ' 的記憶，之後聊天 TA 會照你說的理解你。</p>' +
      '<div class="mm-sfoot"><button class="mm-btn" data-m="close">取消</button><button class="mm-btn pri" data-m="eyes-save" data-v="' + k + '">儲存</button></div>';
    MM.openSheet(h, '更正觀察');
    setTimeout(function () { var t = document.getElementById('ef-t'); if (t) t.focus(); }, 380);
  }
  function saveFix(k) {
    var t = (document.getElementById('ef-t').value || '').trim(); if (!t) { MM.toast('先寫下內容'); return; }
    var fd = FBY[k];
    var content = k === 'unknown' ? t : '關於我的「' + fd.zh + '」，我親口說：' + t;
    const cid=S.cid, ctx=MM.ctx(), owner=S.owner;
    if (ctx.pending) return;
    ctx.pending=true;
    const valid=()=>!S.revoked && ctx===MM.ctx() && cid===S.cid && owner===window.WOS.draftOwner();
    api('/api/characters/'+encodeURIComponent(cid)+'/memories',{body:{kind:'fact',content:content.slice(0,480),importance:4}}).then(function (r) {
      if (!valid()) return;
      ctx.pending=false;
      if (!r?.id || r.characterId!==cid) return MM.toast('記憶未確認，請核對');
      var c=cache();
      if (k!=='unknown') c.fixes[k]={text:t,at:Date.now(),source:r.id};
      var saved=saveCache(c);
      MM.closeSheet();
      MM.toast(saved?'已儲存更正':'更正已存為記憶，本機印象未更新');
      return MM.reload();
    },function(e){ if(valid()) {ctx.pending=false; MM.toast(e?.message||'沒有存成功');} });
  }

  // ---------- 05 觀察手記 ----------
  // 關係底色：角色自己心裡的感覺（模擬），每段聊天後小幅變動、久沒聊會慢慢回到平常。不是對你的評分。
  var BOND = [['familiarity', '熟悉'], ['warmth', '溫度'], ['trust', '信任'], ['tension', '心結']];
  function bondPaper() {
    var b = S.bond; if (!b || !b.axes) return '';
    return '<section class="mm-paper"><div class="k">相處累積的感覺（模擬）</div><h3>這陣子相處下來，' + esc(S.ch.name) + ' 心裡的感覺</h3><ul class="mm-bond">' + BOND.map(function (x) {
      var v = Math.max(0, Math.min(1, +b.axes[x[0]] || 0)), w = (b.words && b.words[x[0]]) || (x[0] === 'tension' ? '沒有放在心上的疙瘩' : '');
      return '<li><span class="lb">' + x[1] + '</span><span class="bar" role="meter" aria-label="' + x[1] + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v * 100) + '"><i style="width:' + Math.round(v * 100) + '%"></i></span><small>' + esc(w) + '</small></li>';
    }).join('') + '</ul><p class="mm-note" style="margin:8px 0 0">這是 ' + esc(S.ch.name) + ' 這個角色的模擬感受，不是對你的評分，也不會改掉人設裡寫好的關係。每段聊天後只會小幅變動，很久沒聊會慢慢回到平常；TA 不會拿這些來要求你。</p></section>';
  }
  // 更正紀錄：記錯的、後來改變的，舊版本都留著
  function fixPaper() {
    var FIX = MM.FIX || {}, list = (S.history || []).filter(function (m) { return m.supersededBy && FIX[m.fixKind] && FIX[m.fixKind].fix; })
      .sort(function (a, b) { return (b.fixedAt || 0) - (a.fixedAt || 0); }).slice(0, 8);
    if (!list.length) return '';
    return '<section class="mm-paper"><div class="k">更正紀錄</div><h3>記錯的、後來變了的</h3><ul>' + list.map(function (m) {
      var now = MM.byId(m.supersededBy), fk = FIX[m.fixKind];
      return '<li><span><span class="mm-old">' + esc(m.content) + '</span>' + (now ? '<br>→ ' + esc(now.content) : '') +
        '<br><span class="mm-tag fix">' + esc(fk.tag) + '</span> <small style="color:var(--dim)">' + (m.fixedAt ? MM.fmtD(m.fixedAt) + ' · ' : '') + esc(fk.line) + '</small>' +
        (m.fixQuote ? '<br><small style="color:var(--sub)">你說：「' + esc(m.fixQuote) + '」</small>' : '') + '</span>' +
        '<button class="x" data-m="mem" data-id="' + esc(m.id) + '">詳情 ›</button></li>';
    }).join('') + '</ul></section>';
  }
  var stateSnap = null, innerSelf = null;
  MM.VIEWS.notes = function () {
    var h = MM.tabs() + MM.head('05', 'Observation Notes', '觀察手記', esc(S.ch.name) + ' 一邊相處一邊寫下的筆記：為什麼記得、還掛在心上的事、你提醒過的話。');
    if (stateSnap?.cid===S.cid && window.WarmthState) {
      var WS = window.WarmthState, vals = stateSnap.values, idx = vals.map(function (v, i) { return i; }).filter(function (i) { return WS.DEFS[i].g !== 'axis'; }).sort(function (a, b) { return vals[b] - vals[a]; }).slice(0, 3);
      // 在做什麼：行程（跟 TA 的一天同一份）＋生活模擬的細節，WarmthState.doingText 統一寫法「行程：…・此刻：…（模擬）」（L3）
      var doing = stateSnap.doing ? (WS.doingText ? WS.doingText(stateSnap.doing) : stateSnap.doing.label ? '此刻：' + stateSnap.doing.label + '（模擬）' : '') : '';
      h += '<section class="mm-paper"><div class="k">此刻的 TA（模擬）</div><h3>' + esc(stateSnap.moodEmoji || '') + ' ' + esc(stateSnap.mood || '平靜') + '</h3>' + (doing ? '<p class="mm-doing" style="margin:2px 0 8px;font-size:13.5px;line-height:1.6;color:var(--sub)">' + esc(doing) + '</p>' : '') + '<ul>' +
        idx.map(function (i) { var d = WS.DEFS[i]; return '<li><span style="color:' + d.c + '">●</span><span>' + esc(d.zh) + '　<span class="mm-mono" style="font-size:12px;color:var(--sub)">' + (vals[i] / 100).toFixed(2) + '</span>　<small style="color:var(--dim)">' + esc(WS.band(vals[i])) + '</small></span></li>'; }).join('') +
        '</ul><p class="mm-note" style="margin:8px 0 0">' + esc(WS.NOTICE) + '</p><div style="margin-top:10px"><button class="mm-btn sm" data-m="gallery">走進心象美術館 ›</button></div></section>';
    }
    if (S.thread) h += '<section class="mm-paper"><div class="k">最近聊到</div><p class="hand">' + esc(S.thread) + '</p>' + (S.threadStale ? '<p class="mm-note" style="margin:6px 0 0">這段摘要裡有已經更正過的舊內容，' + esc(S.ch.name) + ' 聊天時先不參考它；下次整理聊天時會重寫。</p>' : '') + '</section>';
    h += bondPaper() + fixPaper();
    var whys = S.active.filter(function (m) { return m.why; }).slice(0, 8);
    h += '<section class="mm-paper"><div class="k">為什麼記得</div><h3>那些我特別留下來的</h3>' + (whys.length ? '<ul>' + whys.map(function (m) { return '<li><span class="hand" style="font-size:14px;line-height:1.9">「' + esc(m.why) + '」</span><button class="x" data-m="mem" data-id="' + esc(m.id) + '">原文 ›</button></li>'; }).join('') + '</ul>' : '<p class="mm-note" style="margin:0">重要的事（重要程度 4 以上）TA 會寫下為什麼記得，目前還沒有。</p>') + '</section>';
    h += '<section class="mm-paper"><div class="k">還沒結束的事</div><h3>還掛在心上</h3><ul>' + (S.unresolved.map(function (u) { return '<li><span>' + esc(u.content) + (u.when ? '<small class="mm-when">' + esc(u.when) + '</small>' : '') + '</span><button class="x" data-m="un-close" data-id="' + esc(u.id) + '" aria-label="這件事結束了">結束了 ✓</button></li>'; }).join('') || '<li style="color:var(--dim)">目前沒有。</li>') + '</ul><div class="add"><input id="un-new" maxlength="120" placeholder="例如：等面試結果、下週要一起看電影"><button class="mm-btn sm" data-m="un-add">記下</button></div></section>';
    var selfs = innerSelf?.cid===S.cid ? innerSelf.slice(0,3) : [];
    // 固定句（src: template，模型沒寫成時留下的）不當成 TA 的話顯示；「看完整成長」到生命檔案（os/LifeFile.html）的「成長」
    if (selfs.length) h += '<section class="mm-paper"><div class="k">TA 眼中的自己</div><h3>' + esc(S.ch.name) + ' 怎麼看自己</h3><ul>' + selfs.map(function (s) {
      var tpl = s.src === 'template', t = tpl ? '' : [s.base, s.current].filter(Boolean).join(' ');
      return '<li><span' + (s.vetoed ? ' style="text-decoration:line-through;color:var(--dim)"' : '') + '>' + (tpl ? '<span style="color:var(--dim)">這一版 AI 沒有寫成，只有固定句，這裡不顯示。</span>' : esc(t || s.unsure || '') + (s.unsure && t ? '<br><small style="color:var(--dim)">還不確定：' + esc(s.unsure) + '</small>' : '')) + '</span><button class="x" data-m="self-veto" data-v="' + s.version + '" data-undo="' + (s.vetoed ? 1 : 0) + '">' + (s.vetoed ? '恢復' : '不像 TA') + '</button></li>';
    }).join('') + '</ul><div style="margin-top:12px"><button class="mm-btn" data-m="life" style="height:44px">看完整成長 ›</button></div></section>';
    h += '<section class="mm-paper"><div class="k">你給 TA 的提醒</div><h3>角色規則與語氣回饋</h3><ul>' + (S.rules.map(function (r) { return '<li><span>' + esc(r.content) + (r.global ? '<small style="color:var(--dim)">（所有角色）</small>' : '') + (r.source === 'ooc' ? '<small style="color:var(--dim)">' + (r.scope === 'conversation' ? '（語氣回饋・僅原對話）' : '（舊版回饋・僅供查看）') + '</small>' : '') + '</span><button class="x" data-m="rule-del" data-id="' + esc(r.id) + '" aria-label="刪除這條提醒">刪除</button></li>'; }).join('') || '<li style="color:var(--dim)">還沒有。</li>') + '</ul><div class="add"><input id="rule-new" maxlength="200" placeholder="例如：叫我小名「阿遠」、不要催我睡覺"><button class="mm-btn sm" data-m="rule-add">加上</button></div></section>';
    return h;
  };
  MM.VIEWS.notesAfter = function () {
    var cid = S.cid;
    if (window.WarmthState && (!stateSnap || stateSnap.cid !== cid)) window.WarmthState.capture(cid, '觀察手記').then(function (s) { if (S.cid !== cid) return; s.cid = cid; stateSnap = s; if (S.view === 'notes') MM.render(); }).catch(function () {});
    if (innerSelf === null || innerSelf.cid !== cid) api('/api/characters/' + encodeURIComponent(cid) + '/inner').then(function (r) { if (S.cid!==cid || S.revoked) return; innerSelf = Array.isArray(r?.self)?r.self:[]; innerSelf.cid = cid; if (S.view === 'notes' && innerSelf.length) MM.render(); }).catch(function () { if (S.cid===cid) { innerSelf = []; innerSelf.cid = cid; } });
  };

  // ---------- 動作 ----------
  window.MMX = {
    act: function (a, b) {
      var v = b.getAttribute('data-v'), id = b.getAttribute('data-id'), c;
      switch (a) {
        case 'gallery': try { sessionStorage.setItem('warmth.gallery.char', S.cid); } catch (e) { /* 略過 */ } window.WOS.go('Gallery.html'); return true;
        case 'life': try { sessionStorage.setItem('warmth.life.char', S.cid); sessionStorage.setItem('warmth.life.tab', 'growth'); } catch (e) { /* 略過 */ } window.WOS.go('LifeFile.html'); return true;   // 直接打開「成長」那一頁
        case 'eyes-stop': tried=S.cid; MM.cancelObservations(); MM.render(); return true;
        case 'eyes-gen': generate(true); return true;
        case 'eyes-ver': c = cache(); c.sel = +v; saveCache(c); MM.render(); return true;
        case 'eyes-why': whySheet(v); return true;
        case 'eyes-fix': fixSheet(v); return true;
        case 'eyes-save': saveFix(v); return true;
        case 'eyes-unfix': c = cache(); delete c.fixes[v]; saveCache(c); MM.render(); MM.toast('還原成 TA 的推測'); return true;
        case 'eyes-hide': c = cache(); c.hidden[v] = true; saveCache(c); MM.closeSheet(); MM.render(); MM.toast('隱藏了這一條'); return true;
        case 'eyes-unhide': c = cache(); c.hidden = {}; saveCache(c); MM.render(); return true;
        case 'un-add':
          var t = (document.getElementById('un-new').value || '').trim(); if (!t) return true;
          api('/api/characters/' + encodeURIComponent(S.cid) + '/unresolved', { body: { content: t } }).then(function () { MM.toast('記下了，TA 會記得問你後來怎麼樣'); return MM.reload(); });
          return true;
        case 'un-close':
          api('/api/unresolved/' + encodeURIComponent(id) + '/close', { body: {} }).then(function () { MM.toast('這件事結束了'); return MM.reload(); });
          return true;
        case 'rule-add':
          var r = (document.getElementById('rule-new').value || '').trim(); if (!r) return true;
          api('/api/characters/' + encodeURIComponent(S.cid) + '/rules', { body: { content: r } }).then(function () { MM.toast('加上了'); return MM.reload(); }, function (e) { MM.toast(e && e.message ? e.message : '沒有成功'); });
          return true;
        case 'rule-del':
          api('/api/rules/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () { MM.toast('刪除了'); return MM.reload(); });
          return true;
        case 'self-veto':
          api('/api/characters/' + encodeURIComponent(S.cid) + '/self/' + encodeURIComponent(v) + '/veto', { body: { undo: b.getAttribute('data-undo') === '1' } }).then(function (r) { innerSelf = Array.isArray(r) ? r : innerSelf; if (innerSelf) innerSelf.cid = S.cid; MM.render(); MM.toast(b.getAttribute('data-undo') === '1' ? '恢復了' : 'TA 會重新想想自己是什麼樣子'); });
          return true;
      }
      return false;
    }
  };
})();
