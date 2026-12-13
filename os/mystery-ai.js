/* 迷霧劇場 WARMTH MYSTERY THEATRE —— DM 與 AI 玩家（os/mystery-ai.js）
 *
 * 每位 AI 玩家各自一次呼叫、各自的系統提示。提示詞裡只放：
 *   自己的角色本（第二幕記憶到第二幕才放）＋已公開的背景與線索＋自己手上的線索＋自己聽過的話（私聊只記得自己參與的）。
 *   別人的秘密、真相、未解鎖的劇情一律不放（tools/mystery-test/run.js 會檢查）。
 * 人格（calm 冷靜分析／intuition 直覺／chatty 話癆／quiet 沉默觀察／rash 容易誤判／evidence 證據至上）決定說話方式、
 *   懷疑怎麼變、會不會公開線索；難度（easy 新手／normal 普通／hard 進階／expert 專家）決定 AI 有多聰明（看不看得出線索組合、誤判率、會不會解密碼）。
 * 懷疑值（sus）：每位 AI 對其他人的 0–100，隨找到的線索（clue.points）、線索組合（combos）、別人公開的指控更新；
 *   推理面板只顯示 AI「說出口」的懷疑（stance），觀劇模式才看得到全部。
 * 搜證、公開、投票都是規則＋權重，不花 AI 點數；只有「發言」「私聊回答」「問主持人的自由提問」才呼叫 AI（POST /api/ai/design，用使用者自己的 AI 與額度）。
 * 沒有 AI（示範模式）時：發言用劇本裡寫好的台詞（role.lines）＋依線索組出的句子；私聊用 role.whisper 的關鍵字回答。 */
(function (root) {
  'use strict';
  var E = root.MysEngine || (typeof require === 'function' ? require('./mystery-engine.js') : null);

  var PERSONAS = {
    calm: { zh: '冷靜分析', note: '說話有條理，先講事實再講推論', share: 0.75, hear: 1.5, w: 1.0, mis: 0.6 },
    intuition: { zh: '直覺', note: '憑感覺說話，會注意到人的情緒和小動作', share: 0.7, hear: 4, w: 0.85, mis: 1.2 },
    chatty: { zh: '話癆', note: '話多、愛插嘴，但每次還是只說一兩句', share: 0.9, hear: 3, w: 0.9, mis: 1.0 },
    quiet: { zh: '沉默觀察', note: '話很少，說出口的都是重點', share: 0.5, hear: 2, w: 1.0, mis: 0.7 },
    rash: { zh: '容易誤判', note: '反應快、容易下結論，有時會看錯', share: 0.8, hear: 5, w: 0.9, mis: 2.2 },
    evidence: { zh: '證據至上', note: '只相信證據，常常要求別人拿出證據', share: 0.85, hear: 1, w: 1.15, mis: 0.5 }
  };
  var DIFFS = {
    easy: { zh: '新手', w: 0.6, noise: 14, mis: 0.22, combo: 0.3, code: 0.25, hide: 0.55, note: '你的推理比較粗心，常被表面現象誤導，也不太會比對時間線。' },
    normal: { zh: '普通', w: 0.85, noise: 8, mis: 0.1, combo: 0.6, code: 0.55, hide: 0.8, note: '你會照證據推理，但偶爾會漏掉線索之間的關係。' },
    hard: { zh: '進階', w: 1.0, noise: 4, mis: 0.05, combo: 0.85, code: 0.85, hide: 0.92, note: '你推理仔細，會比對時間線和證詞的矛盾。' },
    expert: { zh: '專家', w: 1.15, noise: 2, mis: 0.02, combo: 1, code: 1, hide: 0.98, note: '你推理嚴謹，會把每一張線索和每個人的說法對照，抓出最小的矛盾。' }
  };
  var STANCE = {
    calm: function (n) { return '目前證據最集中在' + n + '身上。'; },
    intuition: function (n) { return '我的直覺一直告訴我，' + n + '有事沒說。'; },
    chatty: function (n) { return n + '，你剛剛那段話是不是有點怪？'; },
    quiet: function (n) { return '……' + n + '。'; },
    rash: function (n) { return '我覺得就是' + n + '了！'; },
    evidence: function (n) { return '照現在的證據，' + n + '的嫌疑最高。'; }
  };

  // ───────── 小工具 ─────────
  function rnd(st) { st.seed = ((st.seed || 0x9E3779B1) * 1664525 + 1013904223) >>> 0; return st.seed / 4294967296; }   // 可重現的亂數（存在 state 裡）
  function clip(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join('') + '…' : s; }
  function first(t, n) { var s = String(t || ''), i = s.search(/[。！？]/); return clip(i >= 0 ? s.slice(0, i + 1) : s, n || 46); }
  function diffOf(st) { return DIFFS[st.opts.diff] || DIFFS.normal; }
  function per(sc, r) { var R = E.roleOf(sc, r); return PERSONAS[(R && R.persona) || 'calm'] || PERSONAS.calm; }
  function nameOf(sc, r) { var R = E.roleOf(sc, r); return R ? R.name : r; }

  // ═════════════════════ 每位 AI 的記憶 ═════════════════════
  function init(st, sc) {
    st.seed = st.seed || (Date.now() >>> 0);
    E.aiSeats(st).forEach(function (r) {
      if (st.ai[r]) return;
      var sus = {};
      st.cast.forEach(function (o) { if (o !== r) sus[o] = 20 + Math.round(rnd(st) * 6); });
      st.ai[r] = { sus: sus, heard: [], seen: [], combos: [], used: {}, stance: null, said: 0, shared: [] };
    });
    learnAll(st, sc);
  }
  function mem(st, r) { return st.ai[r]; }
  function bump(st, sc, r, target, delta) { var M = mem(st, r); if (!M || target === r || !(target in M.sus)) return; M.sus[target] = Math.max(0, Math.min(100, M.sus[target] + delta)); }
  // 新知道的線索 → 更新懷疑；再看看有沒有湊齊的線索組合
  function learnAll(st, sc) {
    var D = diffOf(st);
    E.aiSeats(st).forEach(function (r) {
      var M = mem(st, r); if (!M) return;
      var P = per(sc, r);
      (st.know[r] || []).forEach(function (k) {
        if (M.seen.indexOf(k) >= 0) return;
        M.seen.push(k);
        var c = E.clueOf(sc, k); if (!c) return;
        Object.keys(c.points || {}).forEach(function (t) {
          var v = c.points[t] * D.w * P.w * (c.key ? 1.15 : 1) + (rnd(st) - 0.5) * D.noise / 2;
          var tgt = t;
          if (rnd(st) < D.mis * P.mis) { var others = st.cast.filter(function (o) { return o !== r; }); tgt = others[Math.floor(rnd(st) * others.length)]; }   // 誤判：把線索記到別人頭上
          bump(st, sc, r, tgt, v);
        });
      });
      sc.combos.forEach(function (cb, i) {
        if (M.combos.indexOf(i) >= 0) return;
        if (!cb.need.every(function (k) { return E.knows(st, r, k) || E.isPublic(st, k); })) return;
        M.combos.push(i);   // 只判斷一次
        var p = D.combo + (/(calm|evidence)/.test((E.roleOf(sc, r) || {}).persona) ? 0.12 : 0);
        if (rnd(st) < p) { Object.keys(cb.add).forEach(function (t) { bump(st, sc, r, t, cb.add[t] * D.w); }); M.used['combo' + i] = 'pending'; }
      });
    });
  }
  // 公開的發言：每位 AI 都聽到（私聊只有兩個人）；被點名指控的人懷疑值上升（直覺、容易誤判的人格比較受影響）
  function hear(st, sc, who, text, opt) {
    opt = opt || {};
    E.aiSeats(st).forEach(function (r) {
      if (r === who) return;
      if (opt.to && r !== opt.to) return;
      var M = mem(st, r); if (!M) return;
      M.heard.push({ who: who, text: clip(text, 120), pm: !!opt.to, act: st.act });
      if (M.heard.length > 40) M.heard.splice(0, M.heard.length - 40);
      var P = per(sc, r);
      if (opt.stance && opt.stance !== r) bump(st, sc, r, opt.stance, P.hear * (who === st.me ? 1 : 0.8));
      else if (!opt.to) st.cast.forEach(function (o) { if (o !== r && o !== who && String(text).indexOf(nameOf(sc, o)) >= 0) bump(st, sc, r, o, P.hear * 0.5); });
    });
  }
  // 有人公開了對自己不利的線索（坦白）：大家稍微相信他一點
  function honest(st, sc, who, clueId) {
    var c = E.clueOf(sc, clueId); if (!c || !(c.points[who] > 0)) return;
    E.aiSeats(st).forEach(function (r) { if (r !== who) bump(st, sc, r, who, -Math.min(6, c.points[who] * 0.5)); });
  }
  function top(st, r, excl) {
    var M = mem(st, r); if (!M) return { id: '', v: 0, gap: 0 };
    var a = Object.keys(M.sus).filter(function (k) { return k !== excl; }).map(function (k) { return { id: k, v: M.sus[k] }; }).sort(function (x, y) { return y.v - x.v; });
    return a.length ? { id: a[0].id, v: a[0].v, gap: a[0].v - (a[1] ? a[1].v : 0) } : { id: '', v: 0, gap: 0 };
  }
  function level(v) { return v >= 70 ? '非常懷疑' : v >= 50 ? '懷疑' : v >= 32 ? '有點在意' : '暫時相信'; }

  // ═════════════════════ 自主行動（不花 AI 點數） ═════════════════════
  // 搜證：沒搜過的地方優先；第二幕的新區域加權；真兇會先去拿對自己不利的東西（拿到就藏著）
  function pickSearch(st, sc, r) {
    var R = E.roleOf(sc, r), D = diffOf(st), cands = [];
    sc.props.forEach(function (p) {
      if (!E.areaOpen(st, sc, p.area)) return;
      var pk = E.peek(st, sc, r, p.id); if (!pk.clue) return;
      if (pk.clue.code) { if (!sc.clues.some(function (c) { return c.hint === pk.clue.id && (E.knows(st, r, c.id) || E.isPublic(st, c.id)); }) || rnd(st) > D.code) return; }
      var w = (st.searched[p.id] ? 1 : 3) * (E.areaOf(sc, p.area).act === 2 && st.act === 2 ? 2 : 1);
      if (R && R.culprit && (pk.clue.points[r] || 0) > 0) w *= 1 + D.hide * 6;
      if (R && R.persona === 'quiet' && !st.searched[p.id]) w *= 1.4;
      w *= 0.6 + rnd(st) * 0.8;
      cands.push({ id: p.id, w: w, code: pk.clue.code ? pk.clue.id : '' });
    });
    cands.sort(function (a, b) { return b.w - a.w; });
    return cands[0] || null;
  }
  function act(st, sc, r) {
    var c = pickSearch(st, sc, r); if (!c) return null;
    var res = c.code ? E.tryCode(st, sc, r, c.code, E.clueOf(sc, c.code).code) : E.search(st, sc, r, c.id);
    if (res && res.ok) learnAll(st, sc);
    return res && res.ok ? { prop: c.id, clue: res.clue, pub: res.pub } : null;
  }
  // 要不要公開這張線索
  function mayShare(st, sc, r, clueId) {
    var c = E.clueOf(sc, clueId), R = E.roleOf(sc, r), D = diffOf(st);
    if (!c || !E.knows(st, r, clueId) || E.isPublic(st, clueId)) return false;
    if (c.puzzle && !E.solvedBy(st, clueId, r)) return false;
    // 個人任務說「不要公開」的
    if (R && R.missions.some(function (m) { return m.check.type === 'hideUntil' && m.check.clue === clueId && st.act < m.check.act; })) return false;
    var self = c.points[r] || 0;
    if (R && R.culprit) return self > 0 ? rnd(st) > D.hide + 0.1 : true;   // 真兇：對自己不利的幾乎不公開；對別人不利的很樂意
    if (self > 4) return st.act >= 2 && rnd(st) < 0.45;   // 對自己不利（例如自己的秘密）：第二幕才可能坦白
    return true;
  }
  function shareCands(st, sc, r) {
    return (st.know[r] || []).filter(function (k) { return mayShare(st, sc, r, k); }).map(function (k) {
      var c = E.clueOf(sc, k), t = top(st, r, r), s = (c.key ? 3 : 0) + (c.points[t.id] || 0) * 0.3 + Object.keys(c.points).length;
      return { id: k, s: s };
    }).sort(function (a, b) { return b.s - a.s; });
  }

  // ═════════════════════ 示範模式的發言 ═════════════════════
  function areaName(sc, id) { var a = E.areaOf(sc, id); return a ? a.name.replace(/「.*」/, '') : ''; }
  function shareLine(sc, c, P) {
    var t = first(c.text, 40);
    if (P === 'quiet') return '「' + c.title + '」。' + t;
    if (P === 'chatty') return '欸欸，我在' + areaName(sc, c.area) + '找到「' + c.title + '」！' + t;
    return '我在' + areaName(sc, c.area) + '找到「' + c.title + '」：' + t;
  }
  function nextLine(st, sc, r, key) {
    var R = E.roleOf(sc, r), M = mem(st, r), L = (R && R.lines[key]) || [];
    M.used[key] = M.used[key] || 0;
    var s = L[M.used[key]]; if (s) M.used[key]++;
    return s || '';
  }
  // 回傳 { text, share:[線索], stance }；真的公開線索、記錄懷疑由呼叫的人處理（commitSay）
  function demoSay(st, sc, r, ph) {
    var R = E.roleOf(sc, r), M = mem(st, r), P = (R && R.persona) || 'calm', parts = [], share = [], stance = '';
    if (!R || !M) return { text: '……', share: [], stance: '' };
    if (ph === 'talk') return { text: R.lines.intro, share: [], stance: '' };
    if (ph === 'vote') {
      var t = top(st, r, r), fl = nextLine(st, sc, r, 'final');
      if (fl) parts.push(fl);
      if (t.id) { parts.push((R.culprit ? '我投' : '我投給') + nameOf(sc, t.id) + '。'); stance = t.id; }
      return { text: parts.join(''), share: [], stance: stance };
    }
    // 討論：先公開一張線索（或念一句台詞），再看要不要點名
    var sc1 = shareCands(st, sc, r), key = st.act >= 2 ? 'd2' : 'd1';
    var lineFirst = rnd(st) < 0.45 || !sc1.length;
    if (!lineFirst && sc1.length && rnd(st) < per(sc, r).share) { var c = E.clueOf(sc, sc1[0].id); share.push(c.id); parts.push(shareLine(sc, c, P)); }
    else { var ln = nextLine(st, sc, r, key); if (ln) parts.push(ln); else if (sc1.length) { var c2 = E.clueOf(sc, sc1[0].id); share.push(c2.id); parts.push(shareLine(sc, c2, P)); } }
    // 看出來的線索組合
    var ci = Object.keys(M.used).filter(function (k) { return /^combo/.test(k) && M.used[k] === 'pending'; })[0];
    if (ci && parts.length < 2) { parts.push(sc.combos[+ci.slice(5)].say); M.used[ci] = 'said'; }
    var tp = top(st, r, r);
    if (parts.length < 2 && tp.id && (tp.gap >= 6 || tp.v >= 45)) { parts.push(STANCE[P](nameOf(sc, tp.id))); stance = tp.id; }
    if (!parts.length) parts.push(['我還在想。', '先聽聽大家怎麼說。', '……時間線還有一段對不上。'][Math.floor(rnd(st) * 3)]);
    return { text: parts.slice(0, 2).join(''), share: share, stance: stance };
  }
  // 把一句發言記下來：公開線索、更新大家的懷疑、記錄說出口的懷疑（推理面板用）
  function commitSay(st, sc, r, out) {
    (out.share || []).forEach(function (k) { if (E.share(st, sc, r, k)) honest(st, sc, r, k); });
    if (out.stance) { var M = mem(st, r); if (M) { M.stance = { id: out.stance, lv: level((M.sus[out.stance] || 0)), act: st.act }; } }
    E.log(st, 'say', r, out.text, { stance: out.stance || '', ai: !!out.ai });
    hear(st, sc, r, out.text, { stance: out.stance });
    learnAll(st, sc);
  }

  // ═════════════════════ AI 模式的提示詞（只放這個角色看得到的） ═════════════════════
  var PH_TASK = {
    talk: '輪到你自我介紹：說你是誰、今晚做了什麼（照你對外的說法；秘密可以不說）。',
    discuss1: '輪到你發言：分享你想公開的線索，或提出疑點、質問某個人。',
    search2: '有人在私下問你問題，請簡短回答。',
    vote: '這是最後陳述：說出你要投給誰、為什麼。'
  };
  function roleBook(sc, R, act) {
    var L = ['公開身分：' + R.public, '你對外的說法：' + (R.claims || '（自己決定）'), '你的秘密（只有你知道；不要直接說出來，除非你判斷說出來對你有利）：\n' + R.secret, '第一幕記憶：' + R.memory1];
    if (act >= 2 && R.memory2) L.push('第二幕記憶：' + R.memory2);
    if (R.missions.length) L.push('你的個人任務：' + R.missions.map(function (m) { return m.text; }).join('；'));
    return L.join('\n');
  }
  function voiceBlock(st, r) {
    var b = (st.opts.seatsBy || {})[r];
    if (!b || !b.name) return '';
    return '\n【說話語氣】你的語氣參考「' + b.name + '」' + (b.persona ? '：' + clip(b.persona, 260) : '') + '。只借語氣；你的身分、記憶和知道的事，只限上面的角色本，不要提到「' + b.name + '」的生活。';
  }
  function system(st, sc, r) {
    var R = E.roleOf(sc, r), P = PERSONAS[R.persona] || PERSONAS.calm, D = diffOf(st);
    return '你正在玩一場推理劇本殺《' + sc.title + '》，你扮演「' + R.name + '」（' + [R.title, R.age ? R.age + ' 歲' : ''].filter(Boolean).join('，') + '）。你只代表' + R.name + '說話。\n\n' +
      '【你的角色本（只有你看得到）】\n' + roleBook(sc, R, st.act) + '\n\n' +
      '【說話風格】' + P.zh + '：' + P.note + '。' + voiceBlock(st, r) + '\n\n' +
      '【規則】\n- 用繁體中文、口語，1–2 句，全部不超過 70 個字。\n' +
      '- 你只知道：你的角色本、已公開的線索、你手上的線索、你聽到的話。不要編造不存在的線索、證據或事件。\n' +
      '- 一直待在角色裡：不要提到 AI、模型、系統、遊戲規則或「劇本」這兩個字，也不要跳出故事評論。\n' +
      (R.culprit ? '- 你是真兇：絕對不要承認。可以說謊、轉移焦點、把懷疑引到別人身上，但不要捏造不存在的物證。\n' : '- 你不知道誰是兇手，只能從證據和大家的說法推理；你可以隱瞞自己的秘密。\n') +
      '- 推理程度：' + D.note + '\n\n' +
      '只輸出一個 JSON：{"say":"你要說的話","suspect":"你現在最懷疑的人的名字，沒有就空字串","share":["這次要公開的線索編號，只能是你手上的，沒有就空陣列"]}';
  }
  function knownBlock(st, sc, r) {
    var pub = [], own = [];
    (st.know[r] || []).forEach(function (k) {
      var c = E.clueOf(sc, k); if (!c) return;
      if (c.puzzle && !E.solvedBy(st, k, r) && !E.isPublic(st, k)) return;
      var line = k + '「' + c.title + '」（' + areaName(sc, c.area) + '）：' + clip(c.text, 140);
      if (E.isPublic(st, k)) pub.push(line); else own.push(line);
    });
    return { pub: pub, own: own };
  }
  function prompt(st, sc, r, ph, extra) {
    var M = mem(st, r) || { heard: [], sus: {} }, K = knownBlock(st, sc, r);
    var others = st.cast.filter(function (o) { return o !== r; }).map(function (o) { var R = E.roleOf(sc, o); return '- ' + R.name + '（' + R.title + '）：' + clip(R.public, 80); });
    var heard = M.heard.slice(-14).map(function (h) { return (h.pm ? '（私下對你說）' : '') + nameOf(sc, h.who) + '：' + h.text; });
    var sus = Object.keys(M.sus).map(function (k) { return nameOf(sc, k) + ' ' + level(M.sus[k]); });
    return '【現在】' + (E.PH[ph] ? E.PH[ph].zh : ph) + '（第 ' + st.act + ' 幕）\n' +
      '【大家都知道的背景】\n' + sc.bg.join('\n') + '\n' +
      '【其他人（公開身分）】\n' + others.join('\n') + '\n' +
      '【已公開的線索】\n' + (K.pub.length ? K.pub.join('\n') : '（還沒有）') + '\n' +
      '【只有你手上的線索】\n' + (K.own.length ? K.own.join('\n') : '（沒有）') + '\n' +
      '【你記得大家說過的話】\n' + (heard.length ? heard.join('\n') : '（還沒有人說話）') + '\n' +
      '【你現在的懷疑】' + (sus.join('、') || '（還沒有）') + '\n\n' +
      (extra || PH_TASK[ph] || PH_TASK.discuss1);
  }
  // 讀回覆：JSON；不是 JSON 就整段當台詞。跳出角色（提到 AI、模型、劇本殺系統）的回覆不要用
  var OOC = /(AI|人工智慧|語言模型|模型|系統提示|劇本殺|作為一個|扮演|我是.*助手|OpenAI|Claude)/i;
  function parse(st, sc, r, text) {
    var t = String(text || '').replace(/```[a-z]*\n?|```/gi, '').trim(), o = null, a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { o = JSON.parse(t.slice(a, b + 1)); } catch (e) { o = null; } }
    var say = clip(o && typeof o.say === 'string' ? o.say : t.replace(/\{[\s\S]*\}/, ''), 90).replace(/^「|」$/g, '');
    if (!say || OOC.test(say)) return null;
    var sus = '', sn = o && typeof o.suspect === 'string' ? o.suspect : '';
    st.cast.forEach(function (x) { if (x !== r && sn && sn.indexOf(nameOf(sc, x)) >= 0) sus = x; });
    var share = (o && Array.isArray(o.share) ? o.share : []).map(String).filter(function (k) { return mayShare(st, sc, r, k); }).slice(0, 1);
    return { text: say, stance: sus, share: share };
  }

  // ═════════════════════ 投票（規則） ═════════════════════
  function aiVote(st, sc, r) {
    var R = E.roleOf(sc, r), D = diffOf(st), M = mem(st, r) || { sus: {} };
    var opts = Object.keys(M.sus).map(function (k) { return { id: k, v: M.sus[k] + (rnd(st) - 0.5) * D.noise }; }).sort(function (a, b) { return b.v - a.v; });
    var target = opts.length ? opts[0].id : st.cast.filter(function (x) { return x !== r; })[0];
    var ev = (st.know[r] || []).map(function (k) { return E.clueOf(sc, k); }).filter(function (c) { return c && (c.points[target] || 0) > 0 && (!c.puzzle || E.solvedBy(st, c.id, r) || E.isPublic(st, c.id)); })
      .sort(function (a, b) { return (b.points[target] + (b.key ? 4 : 0)) - (a.points[target] + (a.key ? 4 : 0)); }).slice(0, 3).map(function (c) { return c.id; });
    var answers = {};
    (R ? R.missions : []).forEach(function (m) {
      if (m.check.type !== 'answer') return;
      var knowsIt = (st.know[r] || []).some(function (k) { var c = E.clueOf(sc, k); return c && c.reveals; });
      answers[m.id] = knowsIt && rnd(st) < 0.9 ? m.check.answer : (m.check.options.length - 1);
    });
    return { target: target, evidence: ev, answers: answers };
  }

  // ═════════════════════ 私聊 ═════════════════════
  function whisperDemo(st, sc, r, q, from) {
    var R = E.roleOf(sc, r), M = mem(st, r); if (!R) return { text: '……', give: '' };
    q = String(q || '');
    if (/交換|情報|互相|給你看/.test(q)) return exchange(st, sc, r, from);
    var best = null, bs = 0;
    R.whisper.forEach(function (w) {
      if (w.act && w.act !== st.act) return;
      if (w.needs && !E.knows(st, r, w.needs)) return;
      var s = w.k.filter(function (k) { return q.indexOf(k) >= 0; }).length; if (!s) return;
      s += w.act ? 0.5 : 0;
      if (s > bs) { bs = s; best = w; }
    });
    // 沒對到關鍵字：如果問題提到某張線索的名字，照那張線索回答
    if (!best) {
      var c = (st.know[from] || []).map(function (k) { return E.clueOf(sc, k); }).filter(function (c) { return c && q.indexOf(c.title.slice(0, 4)) >= 0; })[0];
      if (c && (c.points[r] || 0) > 0) return { text: R.culprit ? '那跟我沒有關係。' : '……那件事我可以解釋，但不是你想的那樣。', give: '' };
      var d = R.whisperDefault.length ? R.whisperDefault : ['我不太清楚。'];
      return { text: d[Math.floor(rnd(st) * d.length)], give: '' };
    }
    var give = best.give && E.knows(st, r, best.give) && !E.knows(st, from, best.give) ? best.give : '';
    return { text: best.a, give: give };
  }
  // 交換情報：對方先給一張（UI 先處理），AI 回一張自己願意給的（真兇不給對自己不利的）
  function exchange(st, sc, r, from) {
    var R = E.roleOf(sc, r), M = mem(st, r);
    var trust = M ? 60 - (M.sus[from] || 20) : 40;
    var c = (st.know[r] || []).filter(function (k) {
      var x = E.clueOf(sc, k); if (!x || E.knows(st, from, k) || E.isPublic(st, k)) return false;
      if (x.puzzle && !E.solvedBy(st, k, r)) return false;
      if ((x.points[r] || 0) > 0 && (R.culprit || rnd(st) < 0.7)) return false;
      if (R.missions.some(function (m) { return m.check.type === 'hideUntil' && m.check.clue === k; })) return false;
      return true;
    })[0];
    if (!c || trust < 10) return { text: R.culprit ? '我手上沒有什麼特別的。' : '我現在還不能給你。等我更確定再說。', give: '' };
    var x = E.clueOf(sc, c);
    return { text: '好，給你看這個：「' + x.title + '」。你也別亂傳。', give: c };
  }
  function whisperPrompt(st, sc, r, q, from) {
    return { system: system(st, sc, r), prompt: prompt(st, sc, r, 'search2', '【私聊】' + nameOf(sc, from) + '私下問你：「' + clip(q, 120) + '」\n請簡短回答（1–2 句）。如果你決定給對方看一張你手上的線索，把編號放進 share（只能一張）。') };
  }

  // ═════════════════════ 主持人 ═════════════════════
  function dmFaq(sc, q) {
    q = String(q || '');
    var hit = null, bs = 0;
    sc.dmFaq.forEach(function (f) { var s = f.k.filter(function (k) { return q.indexOf(k) >= 0; }).length; if (s > bs) { bs = s; hit = f; } });
    return hit ? hit.a : '';
  }
  // 主持人的自由提問：不給它真相（它不知道誰是兇手，所以不可能劇透），只給公開資訊和這位玩家手上的線索
  function dmPrompt(st, sc, q, r) {
    var K = r ? knownBlock(st, sc, r) : { pub: [], own: [] };
    var sys = '你是推理劇本殺《' + sc.title + '》的主持人（DM），用繁體中文、溫和簡潔地回答玩家（80 字以內）。\n' +
      '你不知道真相，也不要猜誰是兇手。只回答：規則、流程、公開背景、玩家已經拿到的線索的意思（不要延伸推理出答案）。\n' +
      '問到還沒公開的劇情或兇手是誰，就說「這要靠你們自己找」。不要提到 AI 或模型。';
    var pr = '【規則】\n' + sc.rules.join('\n') + '\n【背景】\n' + sc.bg.join('\n') + '\n【現在】' + E.PH[st.phase].zh + '（第 ' + st.act + ' 幕）\n' +
      '【已公開的線索】\n' + (K.pub.join('\n') || '（沒有）') + '\n【這位玩家手上的線索】\n' + (K.own.join('\n') || '（沒有）') + '\n\n玩家問：「' + clip(q, 200) + '」';
    return { system: sys, prompt: pr };
  }

  // ═════════════════════ 新手提示（只有新手難度） ═════════════════════
  function hint(st, sc, me) {
    if (!me) return '';
    var H = [];
    if (E.canSearch(st)) {
      var p = sc.props.filter(function (x) { return E.areaOpen(st, sc, x.area) && !st.searched[x.id] && E.peek(st, sc, me, x.id).clue; })[0];
      if (p) H.push('去「' + areaName(sc, p.area) + '」看看「' + p.label + '」，那裡還沒有人搜過。');
    }
    sc.combos.forEach(function (cb) {
      var have = cb.need.filter(function (k) { return E.knows(st, me, k) || E.isPublic(st, k); });
      if (have.length && have.length < cb.need.length) H.push('「' + E.clueOf(sc, have[0]).title + '」可能要和另一張線索放在一起看。');
      else if (have.length === cb.need.length) H.push('把「' + cb.need.map(function (k) { return E.clueOf(sc, k).title; }).join('」和「') + '」放在一起看看。');
    });
    var q = E.unsolved(st, sc, me).filter(function (x) { return !x.done; })[0];
    if (q) H.push('還沒解開的謎題：' + q.q);
    if (st.phase === 'discuss1' || st.phase === 'vote') H.push('比一比每個人自稱的行蹤和線索上的時間，誰對不上？');
    return H.length ? H[(st.hints = (st.hints || 0) + 1) % H.length] : '先把你知道的線索排進時間軸吧。';
  }

  // ═════════════════════ 預估呼叫次數 ═════════════════════
  function estimate(sc, o) {
    var n = Math.max(sc.players.min, Math.min(sc.players.max, +o.n || sc.players.max)), a = o.mode === 'watch' ? n : n - 1;
    var rounds = (sc.flow.discuss1 && sc.flow.discuss1.rounds) || 2;
    var base = a * (1 + rounds + 1);
    return { base: base, max: base + (o.mode === 'watch' ? 0 : 8), ai: a };
  }

  // ═════════════════════ 呼叫 AI（照劇本庫的方式：POST /api/ai/design，用使用者自己的 AI 設定與額度） ═════════════════════
  var STATE = { s: 'unknown', model: '', job: null };
  function W() { return root.WOS || null; }
  function check(force) {
    var w = W();
    if (!w || !w.live) { STATE.s = 'offline'; return Promise.resolve(STATE); }
    if (STATE.job) return STATE.job;
    if (!force && STATE.s !== 'unknown') return Promise.resolve(STATE);
    STATE.job = w.api('/api/providers').then(function (r) {
      var a = r && r.active; STATE.model = clip((a && a.model) || '', 40); STATE.s = a && a.provider && a.provider !== 'mock' ? 'ai' : 'demo';
    }, function () { STATE.s = 'err'; }).then(function () { STATE.job = null; return STATE; });
    return STATE.job;
  }
  function request(sys, pr, o) {
    var w = W(); o = o || {};
    if (!w || !w.live) return Promise.reject(new Error('offline'));
    var t = o.timeoutMs || 45000, done = false;
    return new Promise(function (ok, no) {
      var tm = setTimeout(function () { if (!done) { done = true; no(Object.assign(new Error('timeout'), { data: { why: 'timeout' } })); } }, t + 4000);
      w.api('/api/ai/design', { body: { system: sys, prompt: pr, maxTokens: o.maxTokens || 360, fast: true, timeoutMs: t } }).then(function (r) { if (done) return; done = true; clearTimeout(tm); ok(String((r && r.text) || '')); }, function (e) { if (done) return; done = true; clearTimeout(tm); no(e); });
    });
  }
  /** 後端或網路的錯誤 → 看得懂的一句話；set＝要到 AI 設定才修得好 */
  function errMsg(e) {
    var d = (e && e.data) || {}, raw = String((e && e.message) || '').trim(), st = +(e && e.status) || +d.status || 0;
    if (raw === 'offline') return { msg: '現在是單獨打開的頁面，連不上 AI。', set: false };
    if (d.why === 'timeout' || /timeout|abort|逾時/i.test(raw)) return { msg: 'AI 想太久了，這次改用劇本預寫的台詞。', set: false };
    if (st === 401 || st === 403) return { msg: '金鑰不對、過期，或沒有使用這個模型的權限。請到 AI 設定重新設定。', set: true };
    if (st === 402 || /quota|balance|credit|billing|insufficient|額度|餘額|余额|欠費|欠费/i.test(raw)) return { msg: 'AI 額度不足。這一局先改用劇本預寫的台詞繼續。', set: true, quota: true };
    if (st === 404) return { msg: '找不到這個模型，請到 AI 設定確認。', set: true };
    if (st === 429) return { msg: '請求太頻繁，這次改用預寫台詞。', set: false };
    if (st >= 500) return { msg: 'AI 供應商不太穩定，這次改用預寫台詞。', set: false };
    return { msg: 'AI 沒有回應' + (raw ? '：' + clip(raw, 60) : '') + '，這次改用預寫台詞。', set: false };
  }

  var API = {
    PERSONAS: PERSONAS, DIFFS: DIFFS, init: init, learnAll: learnAll, hear: hear, honest: honest, top: top, level: level,
    pickSearch: pickSearch, act: act, mayShare: mayShare, demoSay: demoSay, commitSay: commitSay,
    system: system, prompt: prompt, parse: parse, aiVote: aiVote, whisperDemo: whisperDemo, exchange: exchange, whisperPrompt: whisperPrompt,
    dmFaq: dmFaq, dmPrompt: dmPrompt, hint: hint, estimate: estimate, check: check, request: request, errMsg: errMsg, get state() { return STATE; }
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  root.MysAI = API;
})(typeof window !== 'undefined' ? window : this);
