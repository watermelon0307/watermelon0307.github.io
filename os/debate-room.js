/* 餘溫 DEBATE CLUB · 議事流程
   場次資料、賽程、正反方準備室（雙方 AI 資料隔離）、正式辯論場（舞台／特寫／對照／逐字／論證地圖／聆聽）、
   AI 發言（/api/ai/design，每段一次）、評審席（三位評審各自依逐字稿評分）、觀眾投票（與評審分開）、裁決與存檔、重看。 */
(function () {
  'use strict';
  const DC = window.DC;
  const { esc, clamp, mmss, uid, sleep, clone } = DC;
  const R = (DC.room = {});
  const SIDES = { aff: { zh: '正方', en: 'AFFIRMATIVE', mk: '■' }, neg: { zh: '反方', en: 'NEGATIVE', mk: '◆' } };
  const other = (side) => (side === 'aff' ? 'neg' : 'aff');
  const DIMS = [['clarity', '清晰', 'CLARITY'], ['reasoning', '推理', 'REASONING'], ['evidence', '證據', 'EVIDENCE'], ['relevance', '相關', 'RELEVANCE'], ['response', '回應', 'RESPONSE'], ['delivery', '表達', 'DELIVERY']];
  const JUDGES = [
    { id: 'chief', zh: '首席評審', role: '論證分析', en: 'CHIEF ADJUDICATOR', mono: 'I', focus: '論證結構：主張是否清楚、推理是否完整、有沒有正面回應對方的關鍵論點' },
    { id: 'evidence', zh: '專業評審', role: '證據查核', en: 'EVIDENCE PANEL', mono: 'II', focus: '證據：例證是否具體可信、有沒有誇大或沒有來源的說法、是否扣緊辯題' },
    { id: 'rhetoric', zh: '表達評審', role: '語言與結構', en: 'RHETORIC PANEL', mono: 'III', focus: '表達：結構是否分明、語言是否精準有力、節奏與時間的掌握' },
  ];
  Object.assign(R, { SIDES, DIMS, JUDGES, other });

  // ---------- 場次 ----------
  function blankPrep() { return { status: 'idle', error: '', stance: '', args: [], anticipate: [], huddle: [], notes: '', ready: false, edited: false }; }
  R.newSession = function (motion) {
    return {
      v: 1, id: uid('S'), no: 0, createdAt: Date.now(), updatedAt: Date.now(),
      motion, format: '3v3', style: 'formal', venue: 'oak', reverse: false,
      seats: { host: 'clerk', aff1: null, aff2: null, aff3: null, neg1: null, neg2: null, neg3: null },
      cast: {}, rules: { t: { prep: 180, const: 180, cx: 120, free: 240, close: 150 }, tts: !!DC.prefs.tts, judges: 3, auto: true },
      role: 'audience', preVote: null, postVote: null, demo: DC.ai.mode !== 'ai',
      stage: 'setup', cstep: 1, prep: { aff: blankPrep(), neg: blankPrep(), deadline: 0 },
      plan: [], cursor: -1, steps: [], si: 0, phase: 'idle', entries: [], ckey: {}, cid: { aff: 0, neg: 0 },
      clock: 0, fclock: { aff: 0, neg: 0 }, warned: false, notes: '', saved: [], queue: [], judges: [], verdict: null, revealed: false, elapsed: 0, err: '',
    };
  };
  R.debaterKeys = (s) => (s.format === '1v1' ? ['aff1', 'neg1'] : s.format === '2v2' ? ['aff1', 'aff2', 'neg1', 'neg2'] : ['aff1', 'aff2', 'aff3', 'neg1', 'neg2', 'neg3']);
  R.seatFor = function (s, side, n) { if (s.format === '1v1') return side + '1'; if (s.format === '2v2') return side + (n === 1 ? '1' : '2'); return side + n; };
  R.roleOf = function (s, key) {
    if (key === 'host') return { zh: '主持', en: 'MODERATOR', short: '主持' };
    const n = +key.slice(3);
    if (s.format === '1v1') return { zh: '辯手 · 全場', en: 'SOLE SPEAKER', short: '辯手' };
    if (s.format === '2v2') return n === 1 ? { zh: '一辯 · 立論', en: 'FIRST SPEAKER', short: '一辯' } : { zh: '二辯 · 質詢結辯', en: 'SECOND SPEAKER', short: '二辯' };
    return [null, { zh: '一辯 · 立論', en: 'FIRST SPEAKER', short: '一辯' }, { zh: '二辯 · 質詢', en: 'SECOND SPEAKER', short: '二辯' }, { zh: '三辯 · 結辯', en: 'THIRD SPEAKER', short: '三辯' }][n];
  };
  R.userSide = function (s) {
    for (const k of R.debaterKeys(s)) if (s.seats[k] === 'user') return k.slice(0, 3);
    return s.role === 'coach_aff' ? 'aff' : s.role === 'coach_neg' ? 'neg' : null;
  };
  R.userSeat = (s) => R.debaterKeys(s).filter((k) => s.seats[k] === 'user')[0] || null;
  R.who = function (s, key) { const id = key === 'user' ? 'user' : s.seats[key]; return id === 'user' ? DC.USER : id === 'clerk' ? DC.CLERK : s.cast[id] || DC.person(id) || null; };
  R.snapshotCast = function (s) {
    s.cast = {};
    Object.keys(s.seats).forEach((k) => { const id = s.seats[k]; if (!id || id === 'user' || id === 'clerk') return; const p = DC.person(id); if (p) s.cast[id] = clone(p); });
  };

  // 賽程
  R.buildPlan = function (s) {
    const T = s.rules.t, brief = s.style === 'brief', P = [];
    const S = (side, n) => R.seatFor(s, side, n);
    P.push({ key: 'open', kind: 'host', label: '開場', en: 'OPENING', t: 60, scene: 'open' });
    P.push({ key: 'aff_const', kind: 'speech', side: 'aff', seat: S('aff', 1), label: '正方立論', en: 'AFFIRMATIVE · CONSTRUCTIVE', t: T.const, scene: 'speech' });
    P.push({ key: 'neg_const', kind: 'speech', side: 'neg', seat: S('neg', 1), label: '反方立論', en: 'NEGATIVE · CONSTRUCTIVE', t: T.const, scene: 'speech' });
    if (!brief) {
      P.push({ key: 'aff_cx', kind: 'cx', side: 'aff', seat: S('aff', 2), target: S('neg', 1), label: '正方質詢', en: 'AFFIRMATIVE · CROSS-EXAMINATION', t: T.cx, scene: 'cx' });
      P.push({ key: 'neg_cx', kind: 'cx', side: 'neg', seat: S('neg', 2), target: S('aff', 1), label: '反方質詢', en: 'NEGATIVE · CROSS-EXAMINATION', t: T.cx, scene: 'cx' });
    }
    if (s.reverse) P.push({ key: 'swap', kind: 'host', label: '中場反轉', en: 'THE REVERSAL', t: 30, scene: 'open' });
    const order = s.format === '1v1' ? ['aff1', 'neg1', 'aff1', 'neg1'] : s.format === '2v2' ? ['aff1', 'neg1', 'aff2', 'neg2', 'aff1', 'neg1'] : ['aff2', 'neg2', 'aff3', 'neg3', 'aff1', 'neg1'];
    P.push({ key: 'free', kind: 'free', label: '自由辯論', en: 'OPEN FLOOR', t: T.free, order, scene: 'free' });
    P.push({ key: 'neg_close', kind: 'speech', side: 'neg', seat: S('neg', 3), label: '反方結辯', en: 'NEGATIVE · CLOSING', t: T.close, scene: 'close' });
    P.push({ key: 'aff_close', kind: 'speech', side: 'aff', seat: S('aff', 3), label: '正方結辯', en: 'AFFIRMATIVE · CLOSING', t: T.close, scene: 'close' });
    P.push({ key: 'end', kind: 'host', label: '閉幕', en: 'ADJOURNMENT', t: 30, scene: 'close' });
    return P;
  };
  function stepsOf(s, seg) {
    if (seg.kind === 'host') return [{ seg: seg.key, kind: 'host', seat: 'host', side: 'host' }];
    if (seg.kind === 'speech') return [{ seg: seg.key, kind: 'speech', seat: seg.seat, side: seg.side }];
    if (seg.kind === 'cx') return [{ seg: seg.key, kind: 'question', seat: seg.seat, side: seg.side, to: seg.target }, { seg: seg.key, kind: 'answer', seat: seg.target, side: other(seg.side), to: seg.seat }];
    return seg.order.map((k, i) => ({ seg: 'free', kind: 'free', seat: k, side: k.slice(0, 3), fi: i }));
  }
  const swapIx = (s) => s.plan.findIndex((p) => p.key === 'swap');
  // 反轉辯論：中場之後，隊伍主張的立場對調
  R.stanceOf = function (s, team, segIx) { const sw = swapIx(s); return s.reverse && sw >= 0 && segIx > sw ? other(team) : team; };
  const KINDZ = { host: '主持', speech: '發言', question: '質詢', answer: '答詢', free: '自由辯論', poi: '申請質詢', 'poi-a': '回答質詢', interject: '插話' };
  R.kindZh = (e) => (e.kind !== 'speech' && e.kind !== 'host' && KINDZ[e.kind] ? KINDZ[e.kind] : e.seg === 'aff_const' || e.seg === 'neg_const' ? '立論' : e.seg === 'aff_close' || e.seg === 'neg_close' ? '結辯' : e.seg === 'open' ? '開場' : e.seg === 'end' ? '閉幕' : e.seg === 'swap' ? '中場反轉' : KINDZ[e.kind] || '發言');
  R.label = function (s, e) {
    if (e.kind === 'host') return '主持 ' + e.name;
    if (e.seat === 'user') return (e.side === 'aff' ? '正方' : e.side === 'neg' ? '反方' : '觀眾') + ' · 你';
    return (e.side === 'aff' ? '正方' : '反方') + (R.roleOf(s, e.seat) || {}).short + ' ' + e.name;
  };

  // ---------- 主張（論證地圖的節點） ----------
  R.claims = (s, entries) => (entries || s.entries).reduce((a, e) => a.concat((e.claims || []).map((c) => Object.assign({ side: e.side, name: e.name, seat: e.seat, eid: e.id, seg: e.seg }, c))), []);
  const claimById = (s, id) => R.claims(s).filter((c) => c.id === id)[0] || null;
  function addClaims(s, e, list) {
    e.claims = [];
    if (e.side !== 'aff' && e.side !== 'neg') return;
    (Array.isArray(list) ? list : []).slice(0, 4).forEach((c) => {
      if (!c) return;
      const text = String(c.text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!text) return;
      s.cid[e.side] = (s.cid[e.side] || 0) + 1;
      const id = (e.side === 'aff' ? 'A' : 'N') + s.cid[e.side];
      const tk = String(c.target || '').trim();
      let target = s.ckey[tk] || tk.toUpperCase();
      let type = ['claim', 'rebuttal', 'support'].indexOf(c.type) >= 0 ? c.type : 'claim';
      if (target && !claimById(s, target)) target = '';
      if (!target && type !== 'claim') type = 'claim';
      if (c.k) s.ckey[c.k] = id;
      e.claims.push({ id, text, type, target });
    });
  }
  function heurClaims(s, side, text) {
    const ss = DC.sentences(text).filter((x) => x.length >= 6 && x !== '\n');
    if (!ss.length || (side !== 'aff' && side !== 'neg')) return [];
    const opp = R.claims(s).filter((c) => c.side === other(side)).pop();
    const reb = opp && /對方|你方|剛才|但是|可是|並不|不是|未必/.test(text);
    return [{ text: ss[0].replace(/[。！？!?；;]+$/, '').slice(0, 30), type: reb ? 'rebuttal' : 'claim', target: reb ? opp.id : '' }];
  }

  // ---------- 提示詞 ----------
  function transcript(s, budget, entries) {
    const es = (entries || s.entries).filter((e) => e.text);
    const out = [];
    let used = 0;
    for (let i = es.length - 1; i >= 0; i--) {
      const e = es[i], t = e.text.replace(/\s+/g, ' ');
      const full = '[' + R.label(s, e) + '｜' + R.kindZh(e) + '] ' + t;
      if (used + full.length <= budget) { out.unshift(full); used += full.length; continue; }
      const short = '[' + R.label(s, e) + '｜' + R.kindZh(e) + '] ' + t.slice(0, 46) + '…';
      if (used + short.length > budget) break;
      out.unshift(short); used += short.length;
    }
    return out.join('\n');
  }
  function claimList(s) {
    const cs = R.claims(s);
    const f = (side) => cs.filter((c) => c.side === side).slice(-8).map((c) => c.id + ' ' + c.text).join('；') || '（還沒有）';
    return '正方：' + f('aff') + '\n反方：' + f('neg');
  }
  const prepText = (p) => (p && p.stance ? '核心立場：' + p.stance + '\n' + (p.args || []).map((a, i) => (i + 1) + '. ' + a.title + '：' + a.reason + (a.evidence ? '（例證：' + a.evidence + '）' : '')).join('\n') + ((p.anticipate || []).length ? '\n預想攻防：' + p.anticipate.join('；') : '') : '');
  function speakerSys(s, seat, segIx) {
    const p = R.who(s, seat) || DC.USER, team = seat.slice(0, 3), stance = R.stanceOf(s, team, segIx);
    const role = R.roleOf(s, seat);
    const lines = [
      '你是「' + p.name + '」，在「餘溫辯論社」的一場正式辯論中擔任' + SIDES[team].zh + role.zh + '。',
      p.occupation || p.persona ? '【角色】' + [p.occupation, p.persona].filter(Boolean).join('。') : '',
      p.notes || (p.catch || []).length ? '【說話方式】' + (p.notes || '') + ((p.catch || []).length ? '；口頭禪：' + p.catch.join('、') : '') : '',
      '【辯題】' + s.motion.title,
      '【你方立場】' + SIDES[stance].zh + '：' + (stance === 'aff' ? s.motion.aff : s.motion.neg) + '。不管你本人怎麼想，這場都要為這個立場辯護。',
      stance !== team ? '【反轉】這是反轉辯論：中場之後你們改為另一方辯護，下面的準備稿是為原立場寫的，只能當作了解對方的參考。' : '',
      s.prep[team] && s.prep[team].stance ? '【你方準備（只有你方看得到）】\n' + prepText(s.prep[team]) : '',
      '【規則】\n- 用' + p.name + '本人的語氣和用詞說話，但內容要有論據，不能只有情緒。\n- 具體回應對方上一段的說法（引用對方的關鍵詞再反駁），不要一味附和對方，也不要人身攻擊。\n- 只用繁體中文；不要旁白、動作描寫、舞台指示、表情符號或 Markdown。\n- 不要捏造具體的研究數據或出處；舉例用生活經驗或常識即可。',
    ];
    return lines.filter(Boolean).join('\n');
  }
  const LIMIT = { host: 120, speech: 300, question: 150, answer: 160, free: 90, 'poi-a': 90 };
  function task(s, st, seg) {
    const toP = st.to ? R.who(s, st.to) : null;
    if (st.kind === 'host') return '以主持人身分開場：介紹辯題、雙方立場與辯手，說明每段都有時間限制，最後請正方一辯開始立論。';
    if (st.kind === 'question') return '質詢：向' + (toP ? toP.name : '對方') + '提出 2 到 3 個尖銳但有禮的問題。問題要針對對方已經說過的內容，逼對方面對論證的弱點。只問問題，不要長篇陳述。';
    if (st.kind === 'answer') return '答詢：逐一簡短回答剛才' + (toP ? toP.name : '對方') + '的問題，守住你方立場；可以承認小地方，但要把話題拉回你方的論點。';
    if (st.kind === 'free') return '自由辯論：一次發言，直接回應對方最新的一句話，並推進你方的一個論點。';
    if (st.kind === 'poi-a') return '有人向你申請質詢：「' + (st.q || '') + '」。請直接回答，守住你方立場。';
    if (seg.key.indexOf('const') > 0) return '立論：清楚提出你方的核心立場與 2 到 3 個論點，每個論點都要有理由或例子。' + (seg.side === 'neg' ? '開頭先用一兩句回應正方立論裡最關鍵的一點。' : '');
    if (seg.key.indexOf('close') > 0) return '結辯：總結整場交鋒，指出對方沒有回應或已被你方駁倒的論點，重申你方最強的理由，最後請評審與觀眾支持你方。';
    return '發言。';
  }
  function speechPrompt(s, st, segIx) {
    const seg = s.plan[segIx], lim = LIMIT[st.kind] || LIMIT.speech;
    return [
      '【目前流程】第 ' + (segIx + 1) + '/' + s.plan.length + ' 段：' + seg.label + '（' + R.roleOf(s, st.seat).zh + '），限時 ' + mmss(seg.t) + '，請控制在 ' + lim + ' 字以內。',
      '【公開發言紀錄】（由舊到新）\n' + (transcript(s, 2300) || '（還沒有人發言）'),
      '【雙方目前的主張編號】\n' + claimList(s),
      '【你這段的任務】' + task(s, st, seg),
      '只輸出 JSON，不要其他文字：\n{"speech":"你的發言內容","claims":[{"text":"一句話概括你提出或反駁的主張（20 字內）","type":"claim 或 rebuttal 或 support","target":"被反駁或被支持的主張編號，例如 N2；沒有就留空"}]}\nclaims 最多 3 個。',
    ].join('\n\n');
  }
  function cleanSpeech(t, name) {
    return String(t || '').replace(/```[\s\S]*?```/g, '').replace(/^\s*[{\[][\s\S]*$/, '').replace(/[*#>`_]{1,3}/g, '').replace(new RegExp('^\\s*' + (name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[:：]\\s*'), '').replace(/^\s*「([\s\S]*)」\s*$/, '$1').trim();
  }
  function speechFrom(raw, name) {
    const j = DC.ai.json(raw);
    let text = j && typeof j.speech === 'string' ? j.speech : j && typeof j.text === 'string' ? j.text : '';
    if (!text) {
      const m = String(raw).match(/"speech"\s*:\s*"((?:[^"\\]|\\.)*)/);
      text = m ? m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : cleanSpeech(raw, name);
    }
    text = cleanSpeech(text, name);
    if (!text) throw new Error('AI 回了內容，但讀不出發言');
    return { text, claims: j && Array.isArray(j.claims) ? j.claims : null };
  }

  // 產生一個步驟的發言
  R.genStep = async function (s, st, segIx) {
    const seg = s.plan[segIx], p = R.who(s, st.seat);
    if (st.kind === 'host' && (seg.key !== 'open' || s.demo || !p || !p.isChar)) {
      if (s.demo) await sleep(350);
      return { text: DC.Demo.hostLine(s, seg.key), claims: [] };
    }
    if (s.demo) {
      await sleep((550 + Math.random() * 650) / Math.max(1, E.speed));
      if (st.kind === 'poi-a') return { text: DC.Demo.poiAnswer(s, st.seat, st.q), claims: [] };
      const fi = st.kind === 'free' ? st.fi : 0;
      const r = DC.Demo.line(s, Object.assign({}, st, { side: st.seat.slice(0, 3) }), fi);
      return r;
    }
    const raw = await DC.ai.call(speakerSys(s, st.seat, segIx), speechPrompt(s, st, segIx), st.kind === 'free' || st.kind === 'poi-a' ? 500 : 1100);
    const r = speechFrom(raw, p && p.name);
    if (!r.claims) r.claims = heurClaims(s, st.seat.slice(0, 3), r.text);
    return r;
  };

  // ---------- 準備室 ----------
  R.prepPrompt = function (s, side) {
    const seats = R.debaterKeys(s).filter((k) => k.slice(0, 3) === side);
    const ppl = seats.map((k) => { const p = R.who(s, k); return k + '｜' + R.roleOf(s, k).zh + '｜' + (p ? p.name + (p.persona ? '：' + p.persona.slice(0, 70) : '') : '（未入座）'); }).join('\n');
    const z = SIDES[side].zh;
    const system = [
      '你是「餘溫辯論社」' + z + '隊的備賽教練，只為' + z + '準備。你看不到、也不要猜測對方隊伍的準備內容。',
      '【辯題】' + s.motion.title,
      '【' + z + '立場】' + (side === 'aff' ? s.motion.aff : s.motion.neg),
      '【' + z + '辯手】\n' + ppl,
      '【規則】繁體中文；論點要具體、可被檢驗；不捏造研究數據或出處，舉例用生活經驗或常識；不要 Markdown。',
    ].join('\n');
    const prompt = '請為' + z + '寫備賽資料，只輸出 JSON：\n{"stance":"一句話的核心立場（40 字內）","args":[{"title":"論點標題（12 字內）","reason":"理由（60 字內）","evidence":"例證或常識（40 字內）"}],"anticipate":["預想對方怎麼攻擊、我方怎麼回應（40 字內）"],"huddle":[{"seat":"' + seats[0] + '","line":"這位辯手在隊內討論說的一句話，用他自己的語氣（40 字內）"}]}\nargs 剛好 3 個；anticipate 2 個；huddle 每位辯手一句（seat 用 ' + seats.join('、') + '）。';
    return { system, prompt };
  };
  R.genPrep = async function (s, side) {
    const P = s.prep[side];
    P.status = 'loading'; P.error = '';
    DC.saveS();
    try {
      let out;
      if (s.demo) { await sleep(side === 'aff' ? 1400 : 2100); out = DC.Demo.prep(s, side); }
      else {
        const q = R.prepPrompt(s, side);
        const j = DC.ai.json(await DC.ai.call(q.system, q.prompt, 1200));
        if (!j || !Array.isArray(j.args) || !j.args.length) throw new Error('AI 的準備稿格式不對');
        const seats = R.debaterKeys(s).filter((k) => k.slice(0, 3) === side);
        out = {
          stance: String(j.stance || '').slice(0, 120),
          args: j.args.slice(0, 3).map((a) => ({ title: String((a && a.title) || '').slice(0, 30), reason: String((a && a.reason) || '').slice(0, 160), evidence: String((a && a.evidence) || '').slice(0, 120) })),
          anticipate: (Array.isArray(j.anticipate) ? j.anticipate : []).slice(0, 3).map((x) => String(x).slice(0, 100)),
          huddle: (Array.isArray(j.huddle) ? j.huddle : []).filter((h) => h && h.line).slice(0, 4).map((h, i) => ({ seat: seats.indexOf(h.seat) >= 0 ? h.seat : seats[i % seats.length], line: String(h.line).slice(0, 90) })),
        };
      }
      if (s.prep[side] !== P) return;
      Object.assign(P, out, { status: 'ready', error: '' });
      if (!R.userSide(s) || R.userSide(s) !== side) P.ready = true;
    } catch (e) {
      P.status = 'error'; P.error = (e && e.message) || '準備失敗';
    }
    DC.saveS();
    if (DC.ui.view === 'prep') DC.views.prep.paint();
  };
  R.moreEvidence = async function (s, side, i) {
    const P = s.prep[side], a = P.args[i];
    if (!a) return;
    a.busy = true; DC.views.prep.paint();
    try {
      let t;
      if (s.demo) { await sleep(700); t = DC.Demo.more(side, i); }
      else {
        const z = SIDES[side].zh;
        t = await DC.ai.call('你是' + z + '隊的備賽教練，只為' + z + '準備，看不到對方的資料。辯題：' + s.motion.title + '。' + z + '立場：' + (side === 'aff' ? s.motion.aff : s.motion.neg) + '。繁體中文，不捏造研究數據或出處。',
          '為這個論點補一個具體、可以檢驗的生活例子或常識，40 字內，只輸出那一句：\n論點：' + a.title + '——' + a.reason, 300);
        t = cleanSpeech(t).split('\n')[0].slice(0, 120);
      }
      a.evidence = (a.evidence ? a.evidence + ' ' : '') + t;
      P.edited = true;
    } catch (e) { DC.toast('沒有補成功：' + ((e && e.message) || '')); }
    a.busy = false;
    DC.saveS(); DC.views.prep.paint();
  };

  // ---------- 正式辯論：引擎 ----------
  const RATE = 7.5;   // 每秒顯示幾個字（1×）
  const E = (R.E = { raf: 0, last: 0, speed: 1, paused: false, cur: null, sents: [], cum: [], shown: 0, target: -1, hold: 0, pending: null, genTok: '', replay: null, introT: 0, betweenT: 0, ttsOn: false, ttsTok: 0, sIdx: -1, lastPaint: 0 });
  window.__dcTest = { speed(n) { E.speed = n || 1; }, engine: E };
  const S = () => DC.S;
  const vis = () => DC.ui.view === 'chamber';
  R.seg = (s) => s.plan[s.cursor] || null;
  R.step = (s) => (s.steps || [])[s.si] || null;
  function stepKey(s, segIx, si) { const st = (segIx === s.cursor ? s.steps : stepsOf(s, s.plan[segIx]))[si]; return segIx + ':' + si + ':' + (st ? st.kind + st.seat : ''); }
  const sig = (s) => s.entries.length + '|' + s.queue.length;
  function nextStepRef(s) {
    if (s.si + 1 < s.steps.length) return { segIx: s.cursor, si: s.si + 1, st: s.steps[s.si + 1] };
    if (s.cursor + 1 < s.plan.length) return { segIx: s.cursor + 1, si: 0, st: stepsOf(s, s.plan[s.cursor + 1])[0] };
    return null;
  }
  const isUserSeat = (s, st) => st.seat === 'user' || s.seats[st.seat] === 'user';

  R.start = function (s) {
    s.stage = 'chamber';
    if (!s.plan.length) s.plan = R.buildPlan(s);
    if (s.cursor < 0) enterSegment(s, 0);
    DC.saveS();
  };
  function enterSegment(s, i) {
    s.cursor = i;
    const seg = s.plan[i];
    s.steps = stepsOf(s, seg); s.si = 0;
    s.clock = seg.t; s.fclock = { aff: seg.t / 2, neg: seg.t / 2 }; s.warned = false;
    s.phase = 'intro'; E.introT = 1.9; s.err = '';
    DC.snd.setScene(seg.scene || 'speech');
    DC.saveS();
    if (vis()) DC.views.chamber.paintAll();
  }
  function startStep(s) {
    const st = R.step(s);
    if (!st) { segmentDone(s); return; }
    if (st.text != null) { beginDeliver(s, st, { text: st.text, claims: heurClaims(s, st.side, st.text) }); return; }
    if (isUserSeat(s, st)) { s.phase = 'user'; DC.saveS(); if (vis()) DC.views.chamber.paintPanel(); return; }
    s.phase = 'gen'; s.err = '';
    const key = stepKey(s, s.cursor, s.si);
    const pend = E.pending && E.pending.key === key && E.pending.sig === sig(s) ? E.pending.p : null;
    E.pending = null;
    E.genTok = key;
    const p = pend || R.genStep(s, st, s.cursor);
    if (vis()) DC.views.chamber.paintPanel();
    p.then((r) => {
      if (E.genTok !== key || S() !== s || s.phase !== 'gen') return;
      beginDeliver(s, st, r);
    }, (e) => {
      if (E.genTok !== key || S() !== s) return;
      s.phase = 'error'; s.err = (e && e.message) || '生成失敗';
      DC.saveS();
      if (vis()) DC.views.chamber.paintPanel();
    });
  }
  function makeEntry(s, st, r) {
    const p = st.seat === 'user' ? DC.USER : R.who(s, st.seat);
    const team = st.side === 'host' || st.side === 'audience' ? st.side : st.seat === 'user' ? st.side : st.seat.slice(0, 3);
    const e = { id: uid('e'), seg: st.seg, segIx: s.cursor, kind: st.kind, seat: s.seats[st.seat] === 'user' ? 'user' : st.seat, mseat: st.seat, side: team, who: st.seat === 'host' ? s.seats.host : p ? p.id : '', name: p ? p.name : '—', text: String(r.text || '').trim(), at: Date.now(), to: st.to || '', overtime: false };
    addClaims(s, e, r.claims || []);
    return e;
  }
  function beginDeliver(s, st, r) {
    const e = makeEntry(s, st, r);
    s.entries.push(e);
    s.phase = 'deliver';
    E.cur = e; E.sents = DC.sentences(e.text).filter((x) => x !== '\n'); E.cum = [];
    let c = 0; E.sents.forEach((x) => { c += x.length; E.cum.push(c); });
    E.shown = 0; E.hold = 0; E.sIdx = -1; E.target = -1;
    DC.saveS();
    if (vis()) { DC.views.chamber.paintPanel(); DC.views.chamber.paintMain(true); }
    // 先把下一段準備起來（對方的發言要回應這一段，內容已經確定）
    const nx = nextStepRef(s);
    if (nx && !E.replay && nx.st && nx.st.text == null && !isUserSeat(s, nx.st) && !(nx.st.kind === 'host' && s.demo)) {
      const key = stepKey(s, nx.segIx, nx.si), sg = sig(s);
      const pr = R.genStep(s, nx.st, nx.segIx);
      pr.catch(() => {});
      E.pending = { key, sig: sg, p: pr };
    }
    if (s.rules.tts && !DC.prefs.mute) speakLoop(s, e, 0);
    DC.snd.duck(s.rules.tts ? 0.22 : 0.5);
  }
  // 朗讀：一次唸一到兩句，唸到哪裡字幕就到哪裡
  function speakLoop(s, e, from) {
    const tok = ++E.ttsTok;
    E.ttsOn = true;
    const person = e.seat === 'user' ? DC.USER : e.kind === 'host' ? R.who(s, 'host') : s.cast[e.who] || DC.person(e.who);
    (async () => {
      let i = from;
      while (i < E.sents.length) {
        if (tok !== E.ttsTok || E.cur !== e || E.paused) return;
        let j = i, chunk = '';
        while (j < E.sents.length && (chunk + E.sents[j]).length <= 110) { chunk += E.sents[j]; j++; }
        if (j === i) { chunk = E.sents[i]; j = i + 1; }
        E.target = E.cum[j - 1];
        await DC.tts.say(chunk, person);
        if (tok !== E.ttsTok || E.cur !== e) return;
        E.shown = Math.max(E.shown, E.target);   // 唸完這一段：字幕直接跟上
        i = j;
      }
      if (tok === E.ttsTok) E.ttsOn = false;
    })();
  }
  function finishStep(s, cut) {
    const e = E.cur;
    if (e) {
      e.dur = Date.now() - e.at;
      if (cut) {
        E.pending = null;   // 下一段是照完整的稿準備的，被打斷了就重新準備
        let idx = 0;
        for (let i = 0; i < E.cum.length; i++) if (E.shown >= (i ? E.cum[i - 1] : 0)) idx = i;
        e.full = e.text;
        e.text = E.sents.slice(0, idx + 1).join('');
        e.overtime = true;
      }
    }
    E.ttsTok++; E.ttsOn = false; DC.tts.stop();
    E.cur = null;
    DC.snd.duck(1);
    s.si++;
    runQueue(s);
    if (s.si < s.steps.length) startStep(s);
    else segmentDone(s);
    if (vis()) DC.views.chamber.paintMain(true);
  }
  // 使用者的「申請質詢」與「發言」：排在目前這段話說完之後
  function runQueue(s) {
    if (!s.queue.length) return false;
    const add = [];
    s.queue.forEach((q) => {
      if (q.type === 'poi') {
        add.push({ seg: R.seg(s).key, kind: 'poi', seat: 'user', side: q.side, text: q.text, to: q.to, free: true });
        add.push({ seg: R.seg(s).key, kind: 'poi-a', seat: q.to, side: q.to.slice(0, 3), to: 'user', q: q.text, free: true });
      } else add.push({ seg: R.seg(s).key, kind: 'interject', seat: 'user', side: q.side, text: q.text, free: true });
    });
    s.queue = [];
    s.steps.splice(s.si, 0, ...add);
    return true;
  }
  R.enqueue = function (s, q) {
    s.queue.push(q);
    if (s.phase === 'between' || s.phase === 'wait' || s.phase === 'intro' || s.phase === 'error') {
      if (s.si > s.steps.length) s.si = s.steps.length;
      runQueue(s);
      startStep(s);
    }
    DC.saveS();
  };
  function segmentDone(s) {
    DC.snd.chime(1);
    if (s.cursor >= s.plan.length - 1) { R.toJudge(s); return; }
    if (s.rules.auto) { s.phase = 'between'; E.betweenT = 1.5; } else s.phase = 'wait';
    DC.saveS();
    if (vis()) DC.views.chamber.paintPanel();
  }
  R.next = function (s) {
    if (s.phase === 'deliver') { E.shown = 1e9; E.hold = 1; finishStep(s); return; }
    if (s.phase === 'gen') { E.genTok = ''; E.pending = null; s.si++; runQueue(s); if (s.si < s.steps.length) startStep(s); else segmentDone(s); return; }
    if (s.phase === 'between' || s.phase === 'wait') { enterSegment(s, s.cursor + 1); return; }
    if (s.phase === 'intro') { startStep(s); return; }
    if (s.phase === 'error') { s.si++; runQueue(s); if (s.si < s.steps.length) startStep(s); else segmentDone(s); }
  };
  R.retry = function (s) { if (s.phase === 'error') { E.pending = null; startStep(s); } };
  R.submitUser = function (s, text, timeUp) {
    const st = R.step(s);
    if (!st || s.phase !== 'user') return;
    text = String(text || '').trim() || (timeUp ? '（時間到，沒有發言）' : '');
    if (!text) return;
    beginDeliver(s, Object.assign({}, st, { seat: st.seat, side: st.seat.slice(0, 3) }), { text, claims: heurClaims(s, st.seat.slice(0, 3), text) });
    E.shown = 1e9;
  };
  R.ghostUser = async function (s) {   // 請 AI 代我說
    const st = R.step(s);
    if (!st || s.phase !== 'user') return null;
    if (s.demo) return DC.Demo.line(s, st, st.fi || 0).text;
    const raw = await DC.ai.call(speakerSys(s, st.seat, s.cursor), speechPrompt(s, st, s.cursor), 900);
    return speechFrom(raw, '你').text;
  };

  // 每一格
  function frame(now) {
    E.raf = requestAnimationFrame(frame);
    const s = S();
    const dt = Math.min(0.25, Math.max(0, (now - (E.last || now)) / 1000));
    E.last = now;
    if (E.replay) { replayTick(dt); return; }
    if (!s || s.stage !== 'chamber' || !vis() || E.paused || document.hidden) return;
    const k = dt * E.speed;
    s.elapsed = (s.elapsed || 0) + dt * 1000;
    const seg = R.seg(s);
    if (s.phase === 'intro') { E.introT -= k; if (E.introT <= 0) startStep(s); }
    else if (s.phase === 'between') { E.betweenT -= k; if (E.betweenT <= 0) enterSegment(s, s.cursor + 1); }
    else if (s.phase === 'deliver' || s.phase === 'user') {
      const st = R.step(s);
      const timed = st && !st.free && st.kind !== 'host';
      if (timed) {
        if (seg.kind === 'free') s.fclock[st.side === 'neg' ? 'neg' : 'aff'] -= k; else s.clock -= k;
        const left = seg.kind === 'free' ? s.fclock[st.side === 'neg' ? 'neg' : 'aff'] : s.clock;
        if (!s.warned && left <= 30 && seg.t >= 90) { s.warned = true; DC.snd.chime(1); }
        if (left <= 0) {
          DC.snd.chime(2);
          if (seg.kind === 'free') s.fclock[st.side === 'neg' ? 'neg' : 'aff'] = 0; else s.clock = 0;
          if (s.phase === 'user') { const ta = DC.$('#ch-compose'); R.submitUser(s, ta ? ta.value : '', true); finishStep(s, false); return; }
          finishStep(s, true); return;
        }
      }
      if (s.phase === 'deliver') {
        const total = E.cum.length ? E.cum[E.cum.length - 1] : 0;
        if (E.ttsOn) E.shown = Math.min(E.target >= 0 ? E.target : 0, E.shown + k * 5.2);   // 朗讀時跟著說話的速度（中文約每秒 5 字）
        else E.shown += k * RATE;
        if (E.shown >= total && !E.ttsOn) { E.hold += k; if (E.hold > 0.9) { finishStep(s); return; } }
      }
    }
    if (now - E.lastPaint > 90) { E.lastPaint = now; DC.views.chamber.paintTick(); }
  }
  document.addEventListener('wos:hidden', () => { if (DC.ui && DC.ui.view === 'chamber' && !E.paused) { R.pause(true); E.autoPaused = true; } });
  document.addEventListener('wos:shown', () => { if (E.autoPaused && DC.ui.view === 'chamber') { E.autoPaused = false; DC.toast('辯論暫停中，按 ▶ 繼續'); if (DC.views.chamber) DC.views.chamber.paintPanel(); } });
  R.run = function () { if (!E.raf) { E.last = 0; E.raf = requestAnimationFrame(frame); } };
  R.halt = function () { if (E.raf) cancelAnimationFrame(E.raf); E.raf = 0; E.ttsTok++; E.ttsOn = false; DC.tts.stop(); DC.snd.duck(1); };
  R.pause = function (on) {
    E.paused = on;
    const s = S();
    if (on) { E.ttsTok++; E.ttsOn = false; DC.tts.stop(); }
    else if (s && s.phase === 'deliver' && E.cur && s.rules.tts && !DC.prefs.mute) {
      let idx = 0;
      for (let i = 0; i < E.cum.length; i++) if (E.shown >= (i ? E.cum[i - 1] : 0)) idx = i;
      speakLoop(s, E.cur, idx);
    }
  };
  // 重新打開時：說到一半的那段直接當作說完，生成中的重新生成
  R.resume = function (s) {
    if (s.stage !== 'chamber') return;
    if (s.phase === 'deliver') {
      const last = s.entries[s.entries.length - 1];
      E.cur = last || null; E.sents = last ? DC.sentences(last.text).filter((x) => x !== '\n') : []; E.cum = [];
      let c = 0; E.sents.forEach((x) => { c += x.length; E.cum.push(c); });
      E.shown = 1e9; E.hold = 1;
    } else if (s.phase === 'gen') { startStep(s); }
    else if (s.phase === 'intro') { E.introT = 0.6; }
    else if (s.phase === 'between') { E.betweenT = 0.8; }
  };

  // ---------- 重看（檔案館） ----------
  R.replay = function (vol) {
    const s = clone(vol);
    s.stage = 'chamber'; s.replay = true;
    E.replay = { s, i: -1, entries: s.entries.slice(), hold: 0, intro: 0 };
    s.entries = [];
    DC.S_replay = s;
    E.cur = null; E.paused = false;
    replayNext();
  };
  function replayNext() {
    const RP = E.replay;
    if (!RP) return;
    const s = RP.s;
    RP.i++;
    if (RP.i >= RP.entries.length) { s.phase = 'wait'; s.done = true; if (vis()) DC.views.chamber.paintPanel(); return; }
    const e = RP.entries[RP.i];
    if (e.segIx !== s.cursor) {
      s.cursor = e.segIx; const seg = s.plan[s.cursor] || { t: 60 };
      s.clock = seg.t; s.fclock = { aff: seg.t / 2, neg: seg.t / 2 }; RP.intro = 1.2; s.phase = 'intro';
      s.steps = stepsOf(s, seg); s.si = 0;
      DC.snd.setScene(seg.scene || 'speech');
    } else s.phase = 'deliver';
    s.entries.push(e);
    E.cur = e; E.sents = DC.sentences(e.text).filter((x) => x !== '\n'); E.cum = [];
    let c = 0; E.sents.forEach((x) => { c += x.length; E.cum.push(c); });
    E.shown = 0; E.hold = 0; E.sIdx = -1;
    const k = Math.max(0, s.steps.findIndex((x) => x.seat === e.mseat || x.seat === e.seat));
    s.si = k;
    if (vis()) { DC.views.chamber.paintPanel(); DC.views.chamber.paintMain(true); }
  }
  function replayTick(dt) {
    const RP = E.replay, s = RP && RP.s;
    if (!s || !vis() || E.paused || document.hidden || s.done) return;
    const k = dt * E.speed * 1.6;
    if (s.phase === 'intro') { RP.intro -= k; if (RP.intro <= 0) { s.phase = 'deliver'; if (vis()) DC.views.chamber.paintPanel(); } }
    else if (s.phase === 'deliver' && E.cur) {
      const total = E.cum.length ? E.cum[E.cum.length - 1] : 0;
      E.shown += k * RATE;
      const seg = s.plan[s.cursor];
      if (seg && E.cur.kind !== 'host') { if (seg.kind === 'free') s.fclock[E.cur.side === 'neg' ? 'neg' : 'aff'] = Math.max(0, s.fclock[E.cur.side === 'neg' ? 'neg' : 'aff'] - k); else s.clock = Math.max(0, s.clock - k); }
      if (E.shown >= total) { RP.hold += k; if (RP.hold > 0.8) { RP.hold = 0; replayNext(); } }
    }
    DC.views.chamber.paintTick();
  }
  R.replayNext = replayNext;
  R.stopReplay = function () { E.replay = null; DC.S_replay = null; E.cur = null; };
  R.active = () => (E.replay ? E.replay.s : DC.S);

  // ---------- 評審席 ----------
  R.toJudge = function (s) {
    R.halt();
    s.stage = 'judge'; s.phase = 'over';
    s.judges = (s.rules.judges === 1 ? [JUDGES[0]] : JUDGES).map((j) => ({ id: j.id, status: 'idle', error: '', result: null }));
    DC.saveS();
    DC.go('judge');
    R.runJudges(s);
  };
  function judgeTranscript(s) {
    const es = s.entries.filter((e) => e.text);
    let txt = es.map((e) => '[' + R.label(s, e) + '｜' + R.kindZh(e) + (e.overtime ? '｜超時被打斷' : '') + '] ' + e.text.replace(/\s+/g, ' ')).join('\n');
    if (txt.length > 6200) {   // 太長就每段等比例截短
      const ratio = 6200 / txt.length;
      txt = es.map((e) => '[' + R.label(s, e) + '｜' + R.kindZh(e) + '] ' + e.text.replace(/\s+/g, ' ').slice(0, Math.max(40, Math.floor(e.text.length * ratio))) + '…').join('\n');
    }
    return txt;
  }
  R.judgePrompt = function (s, J) {
    const system = [
      '你是「餘溫辯論社」的' + J.zh + '（' + J.role + '）。你只根據下面這場辯論的逐字稿評分：不加入逐字稿裡沒有的內容，不因為立場本身而偏好任何一方，也不評斷任何人的智力或人格。',
      '【辯題】' + s.motion.title,
      '【正方】' + s.motion.aff + '\n【反方】' + s.motion.neg,
      s.reverse ? '【賽制】反轉辯論：中場之後雙方交換立場，請評估各隊在兩種立場下的整體表現（隊伍以開場時的正方、反方稱呼）。' : '',
      '【逐字稿】\n' + judgeTranscript(s),
    ].filter(Boolean).join('\n');
    const prompt = '請用六個面向為正反兩方各打 1 到 10 的整數分：clarity 清晰、reasoning 推理、evidence 證據、relevance 相關、response 回應、delivery 表達。你特別重視：' + J.focus + '。\n' +
      '評語 120 到 200 字，要引用逐字稿裡的具體說法（原句照抄，不要捏造），指出各方最強與最弱的一點，語氣專業、溫和、具體。\n' +
      '只輸出 JSON：{"winner":"aff 或 neg 或 draw","scores":{"aff":{"clarity":0,"reasoning":0,"evidence":0,"relevance":0,"response":0,"delivery":0},"neg":{"clarity":0,"reasoning":0,"evidence":0,"relevance":0,"response":0,"delivery":0}},"comment":"評語","quotes":[{"side":"aff 或 neg","text":"逐字稿原句","note":"為什麼重要（30 字內）"}],"advice":{"aff":"給正方的一句建議","neg":"給反方的一句建議"},"best":"最佳辯手的名字"}';
    return { system, prompt };
  };
  const norm = (t) => String(t || '').replace(/[\s「」『』"“”'‘’，。、！？!?,.;；：:（）()…—-]/g, '');
  R.normJudge = function (j, s) {
    if (!j || typeof j !== 'object' || !j.scores || !j.scores.aff || !j.scores.neg) return null;
    const sc = { aff: {}, neg: {} };
    let ok = 0;
    DIMS.forEach(([d]) => ['aff', 'neg'].forEach((side) => { const v = Number(j.scores[side][d]); if (isFinite(v) && v > 0) ok++; sc[side][d] = clamp(Math.round(isFinite(v) && v > 0 ? v : 5), 1, 10); }));
    if (ok < 6) return null;
    const sum = (o) => DIMS.reduce((a, [d]) => a + o[d], 0);
    let w = j.winner;
    if (['aff', 'neg', 'draw'].indexOf(w) < 0) { const a = sum(sc.aff), n = sum(sc.neg); w = a === n ? 'draw' : a > n ? 'aff' : 'neg'; }
    const all = norm(s.entries.map((e) => e.text).join(''));
    const quotes = (Array.isArray(j.quotes) ? j.quotes : []).filter((q) => q && q.text && (q.side === 'aff' || q.side === 'neg'))
      .map((q) => ({ side: q.side, text: String(q.text).slice(0, 120), note: String(q.note || '').slice(0, 80), ok: norm(q.text).length >= 6 && all.indexOf(norm(q.text).slice(0, 24)) >= 0 }))
      .filter((q) => q.ok).slice(0, 3);
    return {
      winner: w, scores: sc, comment: String(j.comment || '').slice(0, 500), quotes,
      advice: { aff: String((j.advice && j.advice.aff) || '').slice(0, 120), neg: String((j.advice && j.advice.neg) || '').slice(0, 120) },
      best: (() => { const b = String(j.best || '').trim(); const names = R.debaterKeys(s).map((k) => (R.who(s, k) || {}).name).filter(Boolean); return names.filter((n) => b === n || b.indexOf(n) >= 0)[0] || ''; })(),
    };
  };
  R.runJudge = async function (s, i, ruleOnly) {
    const slot = s.judges[i], J = JUDGES.filter((x) => x.id === slot.id)[0];
    slot.status = 'loading'; slot.error = '';
    if (DC.ui.view === 'judge') DC.views.judge.paint();
    try {
      let r;
      if (s.demo || ruleOnly) { await sleep(900 + i * 900); r = DC.Demo.judge(s, J.id); }
      else {
        const q = R.judgePrompt(s, J);
        const raw = await DC.ai.call(q.system, q.prompt, 1400);
        r = R.normJudge(DC.ai.json(raw), s);
        if (!r) throw new Error('評審回覆的格式讀不懂');
      }
      if (S() !== s) return;
      slot.result = r; slot.status = 'done';
    } catch (e) { slot.status = 'error'; slot.error = (e && e.message) || '評分失敗'; }
    DC.saveS();
    if (DC.ui.view === 'judge') DC.views.judge.paint();
  };
  R.runJudges = function (s) { s.judges.forEach((j, i) => { if (j.status !== 'done') R.runJudge(s, i); }); };
  R.verdictOf = function (s) {
    const rs = s.judges.filter((j) => j.result).map((j) => j.result);
    const votes = { aff: 0, neg: 0, draw: 0 };
    rs.forEach((r) => { votes[r.winner]++; });
    const avg = { aff: {}, neg: {} };
    DIMS.forEach(([d]) => ['aff', 'neg'].forEach((side) => { avg[side][d] = rs.length ? Math.round((rs.reduce((a, r) => a + r.scores[side][d], 0) / rs.length) * 10) / 10 : 0; }));
    const tot = (side) => Math.round(DIMS.reduce((a, [d]) => a + avg[side][d], 0) * 10) / 10;
    const ta = tot('aff'), tn = tot('neg');
    const winner = votes.aff > votes.neg ? 'aff' : votes.neg > votes.aff ? 'neg' : Math.abs(ta - tn) < 0.5 ? 'draw' : ta > tn ? 'aff' : 'neg';
    const bc = {};
    rs.forEach((r) => { if (r.best) bc[r.best] = (bc[r.best] || 0) + 1; });
    const best = Object.keys(bc).sort((a, b) => bc[b] - bc[a])[0] || '';
    return { winner, votes, avg, totals: { aff: ta, neg: tn }, best, at: Date.now(), rule: rs.some((r) => r.rule) };
  };
  R.reveal = function (s) {
    s.verdict = R.verdictOf(s);
    s.revealed = true; s.stage = 'verdict';
    DC.store.saveVolume(s);
    DC.saveS();
    DC.go('verdict');
    DC.snd.chime(1);
  };

  // ---------- 匯出 Markdown ----------
  R.markdown = function (s) {
    const m = s.motion, L = [];
    L.push('# 餘溫辯論社 · VOL. ' + DC.pad(s.no, 3));
    L.push('');
    L.push('> ' + m.title);
    L.push('');
    L.push('- 日期：' + DC.dateStr(s.createdAt, true));
    L.push('- 賽制：' + s.format + (s.style === 'brief' ? ' 精簡賽制' : ' 正式賽制') + (s.reverse ? '（反轉辯論）' : ''));
    L.push('- 正方（■）：' + m.aff);
    L.push('- 反方（◆）：' + m.neg);
    if (s.demo) L.push('- 示範模式：示範腳本＋規則評分（沒有設定 AI）');
    L.push('');
    L.push('## 陣容');
    L.push('- 主持：' + ((R.who(s, 'host') || {}).name || '—'));
    R.debaterKeys(s).forEach((k) => L.push('- ' + SIDES[k.slice(0, 3)].zh + R.roleOf(s, k).zh + '：' + ((R.who(s, k) || {}).name || '—')));
    L.push('');
    L.push('## 逐字稿');
    let seg = -1;
    s.entries.forEach((e) => {
      if (e.segIx !== seg) { seg = e.segIx; L.push(''); L.push('### ' + (s.plan[seg] ? s.plan[seg].label : '')); }
      L.push('');
      L.push('**' + R.label(s, e) + '**（' + R.kindZh(e) + (e.overtime ? '，超時' : '') + '）');
      L.push('');
      L.push(e.text);
    });
    const cs = R.claims(s);
    if (cs.length) {
      L.push(''); L.push('## 論證地圖');
      cs.forEach((c) => L.push('- ' + c.id + '（' + (c.side === 'aff' ? '正方' : '反方') + '・' + ({ claim: '主張', rebuttal: '反駁', support: '支持' }[c.type]) + (c.target ? ' → ' + c.target : '') + '）' + c.text + ' —— ' + c.name));
    }
    if (s.verdict) {
      const v = s.verdict;
      L.push(''); L.push('## 評審報告');
      L.push('');
      L.push('結果：' + (v.winner === 'draw' ? '平手' : SIDES[v.winner].zh + '勝') + '（評審 ' + v.votes.aff + '：' + v.votes.neg + (v.votes.draw ? '：平 ' + v.votes.draw : '') + '）' + (v.best ? '｜最佳辯手：' + v.best : ''));
      L.push('');
      L.push('| 面向 | 正方 | 反方 |');
      L.push('|---|---|---|');
      DIMS.forEach(([d, z]) => L.push('| ' + z + ' | ' + v.avg.aff[d] + ' | ' + v.avg.neg[d] + ' |'));
      s.judges.forEach((j) => {
        const J = JUDGES.filter((x) => x.id === j.id)[0];
        if (!j.result) return;
        L.push(''); L.push('### ' + J.zh + '・' + J.role + '（投給' + (j.result.winner === 'draw' ? '平手' : SIDES[j.result.winner].zh) + '）');
        L.push(''); L.push(j.result.comment);
        (j.result.quotes || []).forEach((q) => L.push('> ' + SIDES[q.side].mk + ' 「' + q.text + '」' + (q.note ? '— ' + q.note : '')));
      });
    }
    L.push(''); L.push('## 觀眾投票（與評審分開）');
    const vz = (v) => (v === 'aff' ? '正方' : v === 'neg' ? '反方' : v === 'undecided' ? '未決定' : '沒有投票');
    L.push('- 賽前：' + vz(s.preVote) + '；賽後：' + vz(s.postVote));
    if (s.notes) { L.push(''); L.push('## 筆記'); L.push(''); L.push(s.notes); }
    ['aff', 'neg'].forEach((side) => { const n = s.prep[side] && s.prep[side].notes; if (n) { L.push(''); L.push('## ' + SIDES[side].zh + '準備室私人筆記'); L.push(''); L.push(n); } });
    if ((s.saved || []).length) { L.push(''); L.push('## 收藏的論點'); s.saved.forEach((x) => L.push('- 「' + x.text + '」— ' + x.name)); }
    return L.join('\n') + '\n';
  };
})();
