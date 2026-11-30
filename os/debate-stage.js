/* 餘溫 DEBATE CLUB · 準備室、正式辯論場、評審席、裁決 */
(function () {
  'use strict';
  const DC = window.DC, R = DC.room, E = R.E;
  const { $, $$, esc, mmss, pad } = DC;
  const V = (DC.views = DC.views || {});
  const A = (DC.act = DC.act || {});
  const I = (n, c) => DC.I(n, c);
  const SZ = (side) => (side === 'aff' ? '正方' : side === 'neg' ? '反方' : side === 'host' ? '主持' : '觀眾');
  const SEN = (side) => (side === 'aff' ? 'AFFIRMATIVE' : side === 'neg' ? 'NEGATIVE' : side === 'host' ? 'MODERATOR' : 'FLOOR');

  // ================= 準備室 =================
  let prepT = 0;
  function prepSide(s) { return DC.ui.prepSide || R.userSide(s) || 'aff'; }
  V.prep = {
    scene: () => 'prep',
    html() {
      const s = DC.S;
      if (!s) return '<p class="dc-empty">沒有正在準備的辯論。</p>';
      const side = prepSide(s), us = R.userSide(s);
      let h = DC.top({ back: '大廳', kicker: 'PREPARATION · VOL. ' + pad(s.no, 3), title: '準備室', right: '<span class="prep-clock mono" id="prep-clock" aria-label="準備倒數">' + mmss((s.prep.deadline - Date.now()) / 1000) + '</span>' });
      h += '<div class="prep-mot"><h1 class="dc-display">Preparation <i>Room</i></h1><p>' + esc(s.motion.title) + '</p></div>';
      h += '<div class="doors" role="tablist" aria-label="準備室">' + ['aff', 'neg'].map((x) => {
        const P = s.prep[x], sealed = us && us !== x;
        const st = P.status === 'loading' ? '準備中' : P.status === 'error' ? '需要重試' : P.status === 'ready' ? (P.ready ? '準備完成' : '待確認') : '等待中';
        return '<button type="button" role="tab" class="door ' + x + '" aria-selected="' + (side === x) + '" data-a="pside" data-v="' + x + '"><span class="door-t">' + DC.mark(x) + '<b>' + SZ(x) + '準備室</b>' + (sealed ? I('lock', 'sm') : '') + '</span><small>' + SEN(x) + ' · ' + (sealed ? '封存' : st) + '</small><i class="door-bar" style="--p:' + progress(P) + '"></i></button>';
      }).join('') + '</div>';
      h += '<p class="iso">' + I('lock') + '雙方 AI 各自準備，生成正方稿時讀不到反方的稿，反之亦然。</p>';
      h += '<main class="dc-scroll prep-body" id="prep-body">' + prepBody(s, side) + '</main>';
      const both = s.prep.aff.status === 'ready' && s.prep.neg.status === 'ready';
      const mine = us === side && s.prep[side].status === 'ready';
      h += '<footer class="prep-foot">' +
        (mine ? '<button type="button" class="dc-btn" data-a="pready" aria-pressed="' + !!s.prep[side].ready + '">' + I('check') + (s.prep[side].ready ? '已準備完成' : '準備完成') + '</button>' : '<span class="prep-note">' + (both ? '雙方都準備好了' : '等雙方準備好就能開庭') + '</span>') +
        '<button type="button" class="dc-btn p" data-a="enter-chamber"' + (both ? '' : ' disabled') + '>' + I('gavel') + '開庭</button></footer>';
      return h;
    },
    mount() {
      clearInterval(prepT);
      prepT = setInterval(() => {
        const s = DC.S, el = $('#prep-clock');
        if (!s || !el || DC.ui.view !== 'prep') return;
        const left = (s.prep.deadline - Date.now()) / 1000;
        el.textContent = left > 0 ? mmss(left) : '時間到';
        el.classList.toggle('over', left <= 0);
        if (left <= 0 && !s.prep.chimed) { s.prep.chimed = true; DC.snd.chime(2); DC.toast('準備時間到了，可以開庭'); DC.saveS(); }
      }, 500);
    },
    leave() { clearInterval(prepT); },
    paint() { if (DC.ui.view !== 'prep') return; DC.keepScroll(() => DC.render()); },
  };
  function progress(P) { if (P.status !== 'ready') return P.status === 'loading' ? 0.35 : 0; return (P.stance ? 0.34 : 0) + Math.min(3, P.args.length) * 0.18 + ((P.huddle || []).length ? 0.12 : 0); }
  function prepBody(s, side) {
    const P = s.prep[side], us = R.userSide(s), sealed = us && us !== side, canEdit = us === side, team = R.debaterKeys(s).filter((k) => k.slice(0, 3) === side);
    const faces = team.map((k) => DC.face(R.who(s, k), 30)).join('');
    let h = '<div class="pg-prog"><span class="' + (P.stance ? 'on' : '') + '">' + I('check') + '核心立場</span><span class="' + (P.args.length >= 3 ? 'on' : '') + '">' + I('check') + '論點 <em class="mono">' + Math.min(3, P.args.length) + '/3</em></span><span class="' + ((P.huddle || []).length ? 'on' : '') + '">' + I('check') + '隊內討論</span></div>';
    if (sealed) {
      return h + '<div class="sealed"><div class="seal-lock">' + I('lock') + '</div><b>對方準備室 · 封存中</b><p>你是' + SZ(us) + (s.role === 'debater' ? '辯手' : '教練') + '，看不到' + SZ(side) + '的稿。這是規則，也是 AI 之間的隔離：' + SZ(side) + '的 AI 只拿得到' + SZ(side) + '自己的資料。</p><div class="sealed-faces">' + faces + '</div><small>' + (P.status === 'ready' ? '對方已準備完成' : P.status === 'error' ? '對方的準備遇到問題，等主持人重試' : '對方正在準備…') + '</small>' + (P.status === 'error' ? '<button type="button" class="dc-btn sm" data-a="pregen" data-v="' + side + '">' + I('replay') + '替對方重試</button>' : '') + '</div>';
    }
    if (P.status === 'loading' || P.status === 'idle') {
      const steps = ['查閱資料', '擬定核心立場', '整理三個論點', '隊內討論'];
      return h + '<div class="pg-load"><div class="pg-faces">' + faces + '</div><b>' + team.map((k) => (R.who(s, k) || {}).name).filter((x, i, a) => a.indexOf(x) === i).join('、') + ' 正在準備</b><p>' + (s.demo ? '示範模式：載入寫好的備賽稿' : 'AI 正在為' + SZ(side) + '寫備賽稿（只看得到' + SZ(side) + '的資料）') + '</p><ol class="pg-steps">' + steps.map((x) => '<li>' + x + '</li>').join('') + '</ol><span class="quill-line" aria-hidden="true"><i></i></span></div>';
    }
    if (P.status === 'error') return h + '<div class="pg-err"><b>這份準備稿沒有完成</b><p>' + esc(P.error) + '</p><button type="button" class="dc-btn p" data-a="pregen" data-v="' + side + '">' + I('replay') + '重試</button></div>';
    const ed = canEdit && DC.ui.prepEdit;
    h += '<article class="dc-paper dossier ' + side + '"><div class="dos-h"><small>DOSSIER · ' + SEN(side) + '</small>' + (canEdit ? '<button type="button" class="dos-edit" data-a="pedit" aria-pressed="' + !!ed + '">' + I(ed ? 'check' : 'edit') + (ed ? '完成' : '編輯') + '</button>' : '<span class="dos-ro">' + (us ? '' : '僅檢視') + '</span>') + '</div>';
    h += '<div class="dos-sec"><span class="dos-k">核心立場 CORE STANCE</span>' + (ed ? '<textarea class="dos-in" rows="3" data-in="pa-stance" maxlength="160">' + esc(P.stance) + '</textarea>' : '<p class="dos-stance">' + esc(P.stance) + '</p>') + '</div>';
    h += '<div class="dos-sec"><span class="dos-k">論點 ARGUMENTS</span><ol class="dos-args">' + P.args.map((a, i) => '<li><span class="dos-n">' + ['I', 'II', 'III', 'IV'][i] + '</span><div>' +
      (ed ? '<input class="dos-in t" data-in="pa-t-' + i + '" maxlength="30" value="' + esc(a.title) + '" aria-label="論點 ' + (i + 1) + ' 標題"><textarea class="dos-in" rows="3" data-in="pa-r-' + i + '" maxlength="200" aria-label="論點 ' + (i + 1) + ' 理由">' + esc(a.reason) + '</textarea><textarea class="dos-in ev" rows="2" data-in="pa-e-' + i + '" maxlength="200" aria-label="論點 ' + (i + 1) + ' 例證">' + esc(a.evidence) + '</textarea>'
        : '<b>' + esc(a.title) + '</b><p>' + esc(a.reason) + '</p>' + (a.evidence ? '<p class="dos-ev">例證｜' + esc(a.evidence) + '</p>' : '')) +
      (canEdit && !ed ? '<button type="button" class="dos-more" data-a="pmore" data-i="' + i + '"' + (a.busy ? ' disabled' : '') + '>' + (a.busy ? '查找中…' : I('search') + '補充例證') + '</button>' : '') + '</div></li>').join('') + '</ol></div>';
    if ((P.anticipate || []).length) h += '<div class="dos-sec"><span class="dos-k">預想攻防 ANTICIPATION</span><ul class="dos-ant">' + P.anticipate.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>';
    h += '</article>';
    if ((P.huddle || []).length) h += '<section class="huddle"><div class="pg-secT"><span>隊內討論</span><span class="mono">TEAM HUDDLE</span></div>' + P.huddle.map((x) => { const p = R.who(s, x.seat); return '<div class="hud">' + DC.face(p, 32) + '<div><b>' + esc(p ? p.name : '') + '<small>' + (R.roleOf(s, x.seat) || {}).short + '</small></b><p>' + esc(x.line) + '</p></div></div>'; }).join('') + '</section>';
    h += '<section class="pnotes"><div class="pg-secT"><span>私人筆記</span><span class="mono">PRIVATE NOTES</span></div><textarea rows="4" data-in="pnote" data-side="' + side + '" placeholder="寫給自己的提醒：想追問的點、要小心的陷阱……" aria-label="' + SZ(side) + '準備室私人筆記">' + esc(P.notes || '') + '</textarea><small>只存在這台裝置，不會給任何 AI 看。</small></section>';
    if (!canEdit && P.status === 'ready') h += '<button type="button" class="dc-link" data-a="pregen" data-v="' + side + '">' + I('replay') + '請' + SZ(side) + '重新準備</button>';
    return h;
  }
  A.pside = (el) => { DC.ui.prepSide = el.dataset.v; DC.ui.prepEdit = false; DC.render(); };
  A.pedit = () => { DC.ui.prepEdit = !DC.ui.prepEdit; if (!DC.ui.prepEdit) { DC.S.prep[prepSide(DC.S)].edited = true; DC.saveS(); DC.toast('已存下你修改的準備稿；這一方的辯手會照這份來說'); } V.prep.paint(); };
  A.pmore = (el) => R.moreEvidence(DC.S, prepSide(DC.S), +el.dataset.i);
  A.pregen = (el) => { const s = DC.S, side = el.dataset.v; s.prep[side] = Object.assign({}, s.prep[side], { status: 'idle', ready: false }); R.genPrep(s, side); V.prep.paint(); };
  A.pready = () => { const s = DC.S, side = prepSide(s); s.prep[side].ready = !s.prep[side].ready; DC.saveS(); V.prep.paint(); };
  A['enter-chamber'] = () => {
    const s = DC.S;
    if (!s || s.prep.aff.status !== 'ready' || s.prep.neg.status !== 'ready') return;
    ['aff', 'neg'].forEach((x) => { s.prep[x].ready = true; });
    R.start(s);
    R.E.paused = false;
    DC.go('chamber', { chTab: 'stage' });
  };
  const prevInput = DC.onInput;
  DC.onInput = function (k, t, e) {
    const s = DC.S;
    if (k === 'pnote' && s) { s.prep[t.dataset.side].notes = t.value; DC.saveS(); return; }
    if (k.indexOf('pa-') === 0 && s) {
      const P = s.prep[prepSide(s)];
      if (k === 'pa-stance') P.stance = t.value;
      else { const [, f, i] = k.split('-'); const a = P.args[+i]; if (a) a[{ t: 'title', r: 'reason', e: 'evidence' }[f]] = t.value; }
      P.edited = true; DC.saveS(); return;
    }
    if (k === 'notes' && s) { s.notes = t.value; DC.saveS(); const m = $('#notes-saved'); if (m) m.textContent = '已自動儲存 · ' + new Date().toTimeString().slice(0, 5); return; }
    if (k === 'compose' && s) { s.draft = t.value; DC.saveS(); return; }
    if (prevInput) prevInput(k, t, e);
  };

  // ================= 正式辯論場 =================
  const CH_TABS = [['stage', '舞台'], ['focus', '特寫'], ['split', '對照'], ['script', '逐字'], ['atlas', '地圖'], ['listen', '聆聽']];
  const ST_LABEL = { idle: '待機', listening: '聆聽', thinking: '思考', speaking: '發言', agree: '認同', doubt: '質疑', ready: '準備質詢', reviewing: '查閱', noting: '記錄', done: '結束', verdict: '等待裁決', away: '離場' };
  const ST_ICON = { listening: 'ear', thinking: 'dots', speaking: 'wave', agree: 'check', doubt: 'q', ready: 'hand', reviewing: 'book', noting: 'quill', done: 'check', verdict: 'gavel' };
  const live = () => !E.replay;
  const sess = () => R.active();
  function curSpeakerSeat(s) {
    if (E.cur) return E.cur.mseat || E.cur.seat;
    const st = R.step(s);
    if (st && (s.phase === 'gen' || s.phase === 'user' || s.phase === 'error')) return st.seat;
    return null;
  }
  function states(s) {
    const keys = R.debaterKeys(s), out = { host: 'listening' };
    keys.forEach((k) => { out[k] = 'idle'; });
    if (s.stage === 'judge' || s.stage === 'verdict' || (E.replay && s.done)) { keys.forEach((k) => { out[k] = 'verdict'; }); out.host = 'verdict'; return out; }
    const cur = curSpeakerSeat(s), n = s.entries.length;
    const curSide = cur && cur !== 'user' && cur !== 'host' ? cur.slice(0, 3) : null;
    const st = R.step(s);
    keys.forEach((k, i) => {
      const side = k.slice(0, 3), v = (n + i) % 3;
      if (!curSide) out[k] = s.phase === 'between' || s.phase === 'wait' ? (v ? 'idle' : 'reviewing') : s.phase === 'intro' ? 'listening' : 'idle';
      else if (side === curSide) out[k] = v === 0 ? 'agree' : v === 1 ? 'listening' : 'reviewing';
      else out[k] = v === 0 ? 'doubt' : 'noting';
    });
    if (cur === 'host') out.host = s.phase === 'gen' ? 'thinking' : 'speaking';
    else if (cur && out[cur] !== undefined) out[cur] = s.phase === 'gen' ? 'thinking' : 'speaking';
    if (cur && s.phase === 'gen') keys.forEach((k) => { if (k !== cur && k.slice(0, 3) === (cur || '').slice(0, 3)) out[k] = 'reviewing'; });
    if ((R.seg(s) || {}).key === 'end') keys.forEach((k) => { out[k] = 'done'; });
    // 下一位要質詢的人：準備質詢
    const nx = st && s.phase === 'deliver' ? (s.steps[s.si + 1] || (s.plan[s.cursor + 1] && s.plan[s.cursor + 1].kind === 'cx' ? { seat: s.plan[s.cursor + 1].seat, kind: 'question' } : null)) : null;
    if (nx && nx.kind === 'question' && out[nx.seat] && nx.seat !== cur) out[nx.seat] = 'ready';
    if (s.queue && s.queue.length) out.host = 'noting';
    return out;
  }
  function figPos(s) {
    const keys = R.debaterKeys(s), per = keys.length / 2;
    const ys = per === 3 ? [62, 116, 170] : per === 2 ? [80, 146] : [112];
    const pos = { host: { x: 195, y: 8 } };
    keys.forEach((k) => { const n = +k.slice(3) - 1; pos[k] = { side: k.slice(0, 3), y: ys[n] }; });
    return pos;
  }
  function figHtml(s, k, pos, st) {
    const p = R.who(s, k), role = R.roleOf(s, k), side = k === 'host' ? 'host' : k.slice(0, 3);
    const style = k === 'host' ? 'left:50%;top:' + pos.y + 'px' : 'top:' + pos.y + 'px';
    return '<div class="fig ' + side + '" data-fig="' + k + '" data-st="' + st + '" style="' + style + '"><span class="fig-face">' + DC.face(p, k === 'host' ? 32 : 40) + '<i class="fig-badge" title="' + ST_LABEL[st] + '">' + (ST_ICON[st] ? I(ST_ICON[st]) : '') + '</i></span><span class="fig-pl"><b>' + esc(p ? p.name : '—') + '</b><small>' + (k === 'host' ? '主持' : SZ(side) + role.short) + ' · <em>' + ST_LABEL[st] + '</em></small></span></div>';
  }
  function stageHtml(s) {
    const pos = figPos(s), sts = states(s), keys = R.debaterKeys(s);
    let h = '<div class="stage v-' + (s.venue || 'oak') + '" id="stage" aria-label="議事廳舞台">';
    h += '<svg class="st-bg" viewBox="0 0 390 276" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="stw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="w0"/><stop offset="1" class="w1"/></linearGradient></defs>' +
      '<rect width="390" height="276" fill="url(#stw)"/>' +
      [62, 143, 247, 328].map((x) => '<path class="win" d="M' + (x - 20) + ' 160V64a20 20 0 0 1 40 0v96z"/><path class="win-l" d="M' + x + ' 44v116M' + (x - 20) + ' 104h40"/>').join('') +
      '<path class="wain" d="M0 176H390"/>' + Array.from({ length: 14 }, (_, i) => '<path class="pan" d="M' + (14 + i * 28) + ' 180v96"/>').join('') +
      '<path class="floor" d="M0 276L64 220H326L390 276z"/></svg>';
    h += '<div class="st-light" id="st-light"></div>';
    h += figHtml(s, 'host', pos.host, sts.host);
    keys.forEach((k) => { h += figHtml(s, k, pos[k], sts[k]); });
    h += '<div class="st-pod" id="st-pod"><div class="pod-face" id="pod-face"></div><svg class="pod-desk" viewBox="0 0 110 70" aria-hidden="true"><path d="M6 8h98l-10 60H16z"/><path d="M0 2h110v8H0z"/><path class="pod-mic" d="M55 2V-14"/></svg><span class="pod-name" id="pod-name"></span></div>';
    h += '<div class="st-cap" id="st-cap" aria-live="off"></div>';
    return h + '</div>';
  }
  function railHtml(s) {
    return '<div class="rail">' + (s.demo ? '<button type="button" class="rail-demo" data-a="demo-info" aria-label="示範模式：還沒設定 AI，說明">示範模式</button>' : '') + '<ol class="rail-t" aria-label="流程">' + s.plan.map((p, i) => '<li class="' + (p.side || 'host') + (i < s.cursor ? ' done' : i === s.cursor ? ' cur' : '') + '" title="' + p.label + '"><i' + (i === s.cursor ? ' id="rail-cur"' : '') + '></i></li>').join('') + '</ol><span class="rail-n mono"><b id="rail-n">' + pad(Math.max(1, s.cursor + 1)) + '</b>/' + pad(s.plan.length) + '</span>' +
      (live() ? '<button type="button" class="rail-skip" data-a="ch-next" aria-label="略過，直接到下一段">略過' + I('skip') + '</button>' : '<button type="button" class="rail-skip" data-a="rp-next" aria-label="下一則">下一則' + I('skip') + '</button>') + '</div>';
  }
  V.chamber = {
    scene: () => { const s = sess(); const seg = s && R.seg(s); return seg ? seg.scene || 'speech' : 'speech'; },
    html() {
      const s = sess();
      if (!s) return '<p class="dc-empty">沒有正在進行的辯論。</p>';
      const tab = DC.ui.chTab || 'stage', rp = !live();
      let h = DC.top({ back: rp ? '檔案冊' : '大廳', act: rp ? 'rp-exit' : 'home', kicker: (rp ? 'REPLAY' : 'LIVE SESSION') + ' / ' + pad(s.no, 3), title: '<span id="ch-title">' + esc((R.seg(s) || {}).label || '開場') + '</span>' });
      h += '<nav class="dc-tabs ch-tabs" role="tablist" aria-label="視角">' + CH_TABS.map((t) => '<button type="button" role="tab" aria-selected="' + (tab === t[0]) + '" data-a="chtab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</nav>';
      h += railHtml(s);
      h += '<main class="ch-main" id="ch-main" data-tab="' + tab + '">' + mainHtml(s, tab) + '</main>';
      h += barHtml(s);
      return h;
    },
    mount() { R.run(); paintTickNow(); },
    leave() { if (live()) { R.halt(); DC.saveNow(); } else { R.halt(); } },
    paintAll() { if (DC.ui.view === 'chamber') DC.keepScroll(() => DC.render()); },
    paintPanel() { if (DC.ui.view !== 'chamber') return; paintFrame(); },
    paintMain(force) { if (DC.ui.view !== 'chamber') return; paintFrame(force); },
    paintTick() { if (DC.ui.view === 'chamber') paintTickNow(); },
  };
  function mainHtml(s, tab) {
    if (tab === 'stage') return (DC.prefs.textOnly ? '' : stageHtml(s)) + '<div class="spk" id="spk">' + spkHtml(s) + '</div>';
    if (tab === 'focus') return focusHtml(s);
    if (tab === 'split') return '<div class="dc-scroll ch-pane">' + splitHtml(s, s.entries) + '</div>';
    if (tab === 'script') return '<div class="dc-scroll ch-pane" id="script">' + scriptHtml(s, s.entries, true) + '</div>';
    if (tab === 'atlas') return '<div class="dc-scroll ch-pane">' + DC.atlasHtml(s, s.entries) + '</div>';
    if (tab === 'listen') return listenHtml(s);
    return '';
  }
  // 重畫目前視角（保留捲動位置）、更新舞台人物狀態
  function paintFrame() {
    const s = sess(), main = $('#ch-main');
    if (!s || !main) return;
    const tab = DC.ui.chTab || 'stage';
    $('#ch-title').textContent = (R.seg(s) || {}).label || '';
    const rail = $('.rail');
    if (rail) rail.outerHTML = railHtml(s);
    const bar = $('.ch-bar');
    if (bar) bar.outerHTML = barHtml(s);
    if (tab === 'stage') {
      const sp = $('#spk');
      if (sp) { sp.className = 'spk ' + spkSide(s); sp.innerHTML = spkHtml(s); }
      if (!DC.prefs.textOnly) {
        const stg = $('#stage');
        if (stg) {
          const sts = states(s);
          $$('.fig', stg).forEach((f) => {
            const k = f.dataset.fig, st = sts[k] || 'idle';
            if (f.dataset.st !== st) {
              f.dataset.st = st;
              const b = f.querySelector('.fig-badge'); if (b) { b.innerHTML = ST_ICON[st] ? I(ST_ICON[st]) : ''; b.title = ST_LABEL[st]; }
              const em = f.querySelector('.fig-pl em'); if (em) em.textContent = ST_LABEL[st];
            }
          });
          paintPodium(s);
        }
      }
    } else {
      const keep = $$('.ch-pane', main).map((x) => x.scrollTop);
      const stick = tab === 'script' && (() => { const p = $('#script'); return p && p.scrollHeight - p.scrollTop - p.clientHeight < 80; })();
      main.innerHTML = mainHtml(s, tab);
      $$('.ch-pane', main).forEach((x, i) => { if (keep[i] != null) x.scrollTop = keep[i]; });
      if (stick) { const p = $('#script'); if (p) p.scrollTop = p.scrollHeight; }
    }
    E.sIdx = -2;
    paintTickNow();
  }
  function spkSide(s) { const seat = curSpeakerSeat(s); if (!seat) return 'host'; if (seat === 'host') return 'host'; if (E.cur) return E.cur.side; return seat === 'user' ? 'aff' : seat.slice(0, 3); }
  function paintPodium(s) {
    const seat = curSpeakerSeat(s), pf = $('#pod-face'), pn = $('#pod-name'), lt = $('#st-light'), stg = $('#stage');
    if (!pf) return;
    const speaking = seat && (s.phase === 'deliver' || s.phase === 'user' || s.phase === 'gen' || (E.replay && s.phase === 'deliver'));
    if (!speaking) { pf.innerHTML = ''; pn.textContent = ''; lt.className = 'st-light'; stg.classList.remove('live'); stg.removeAttribute('data-spk'); return; }
    const p = E.cur && E.cur.seat === 'user' ? DC.USER : R.who(s, seat), side = spkSide(s);
    const key = (p ? p.id : '') + side;
    if (pf.dataset.k !== key) { pf.dataset.k = key; pf.innerHTML = DC.face(p, 54); }
    pn.textContent = (p ? p.name : '') + (seat === 'host' ? ' · 主持' : '');
    lt.className = 'st-light on ' + side;
    stg.classList.add('live');
    stg.setAttribute('data-spk', seat);
  }
  function kicker(s) {
    if (E.cur) {
      const e = E.cur, role = e.seat === 'user' || e.kind === 'host' || e.kind === 'free' || e.kind === 'poi-a' ? '' : (R.roleOf(s, e.mseat || e.seat) || {}).en || '';
      const k = { question: 'CROSS-EXAMINATION', answer: 'ANSWERING', free: 'OPEN FLOOR', poi: 'POINT OF INFORMATION', 'poi-a': 'ANSWERING', interject: 'FROM THE FLOOR' }[e.kind];
      return 'SPEAKING · ' + SEN(e.side) + (role ? ' / ' + role : '') + (k ? ' · ' + k : '');
    }
    return '';
  }
  function spkHtml(s) {
    const seg = R.seg(s), st = R.step(s);
    if (!seg) return '';
    const clock = clockHtml(s);
    if (s.phase === 'intro') {
      const who = st ? R.who(s, st.seat) : null;
      return '<div class="intro"><span class="mono">SEGMENT ' + pad(s.cursor + 1) + ' / ' + pad(s.plan.length) + '</span><b>' + seg.label + '</b><small>' + seg.en + '</small><p>' + (st && st.seat !== 'host' && who ? esc(who.name) + ' · ' + SZ(st.seat.slice(0, 3)) + R.roleOf(s, st.seat).short + ' · ' : '') + '限時 <span class="mono">' + mmss(seg.t) + '</span></p></div>';
    }
    if (s.phase === 'gen') {
      const p = R.who(s, st.seat);
      return '<div class="spk-k"><span class="spk-dot think"></span>PREPARING · ' + SEN(st.side === 'host' ? 'host' : st.seat.slice(0, 3)) + '</div><div class="spk-h"><div><b>' + esc(p ? p.name : '') + '</b><small>正在整理論點…</small></div>' + clock + '</div>' +
        '<div class="spk-wait"><span class="quill-line" aria-hidden="true"><i></i></span><p>' + (s.demo ? '翻開示範稿…' : '正在想怎麼回應' + (s.entries.length ? '上一段的「' + esc((s.entries[s.entries.length - 1].text || '').slice(0, 14)) + '…」' : '這個辯題')) + '</p></div>';
    }
    if (s.phase === 'error') {
      const p = R.who(s, st.seat);
      return '<div class="spk-k err">● NOT DELIVERED</div><div class="spk-h"><div><b>' + esc(p ? p.name : '') + '</b><small>這段發言沒有生成成功</small></div>' + clock + '</div><div class="spk-err"><p>' + esc(s.err) + '</p><div class="dc-row2"><button type="button" class="dc-btn" data-a="ch-next">略過這段</button><button type="button" class="dc-btn p" data-a="ch-retry">' + I('replay') + '重試</button></div></div>';
    }
    if (s.phase === 'user') {
      const seat = st.seat, side = seat.slice(0, 3);
      return '<div class="spk-k ' + side + '">● YOUR TURN · ' + SEN(side) + ' / ' + R.roleOf(s, seat).en + '</div><div class="spk-h"><div><b>輪到你了</b><small>' + SZ(side) + R.roleOf(s, seat).short + ' · ' + R.kindZh({ kind: st.kind, seg: st.seg }) + '</small></div>' + clock + '</div>' +
        '<div class="compose"><p class="compose-task">' + esc(userTask(s, st)) + '</p><textarea id="ch-compose" data-in="compose" rows="4" maxlength="600" placeholder="在這裡寫下你的發言，時間到會自動送出">' + esc(s.draft || '') + '</textarea>' +
        '<div class="compose-row"><button type="button" class="dc-btn sm ghost" data-a="ch-uskip">放棄這次</button><button type="button" class="dc-btn sm" data-a="ch-ghost">' + I('wand') + '請 AI 代我說</button><button type="button" class="dc-btn sm p" data-a="ch-usend">送出' + I('next') + '</button></div></div>';
    }
    if (s.phase === 'wait' || s.phase === 'between') {
      const nx = s.plan[s.cursor + 1];
      if (E.replay && s.done) return '<div class="intro"><span class="mono">END OF RECORD</span><b>重看結束</b><small>THE RECORD IS CLOSED</small><p><button type="button" class="dc-btn" data-a="rp-exit">回到檔案冊</button></p></div>';
      return '<div class="intro"><span class="mono">' + pad(s.cursor + 1) + ' / ' + pad(s.plan.length) + ' · CONCLUDED</span><b>' + seg.label + ' 結束</b><small>' + (nx ? 'NEXT · ' + nx.label + ' ' + nx.en : '') + '</small>' + (s.phase === 'wait' ? '<p><button type="button" class="dc-btn p" data-a="ch-next">下一段' + I('next') + '</button></p>' : '<p class="mono">…</p>') + '</div>';
    }
    // deliver
    const e = E.cur;
    if (!e) return '';
    const p = e.seat === 'user' ? DC.USER : e.kind === 'host' ? R.who(s, 'host') : s.cast[e.who] || DC.person(e.who);
    const role = e.kind === 'host' ? '主持' : e.seat === 'user' ? SZ(e.side) + ' · 你' : SZ(e.side) + (R.roleOf(s, e.mseat || e.seat) || {}).short;
    const sents = E.sents;
    return '<div class="spk-k ' + e.side + '"><span class="spk-dot"></span><span>' + kicker(s) + '</span></div><div class="spk-h"><div><b>' + esc(p ? p.name : e.name) + '</b><small>' + role + ' · ' + R.kindZh(e) + (e.to && e.kind !== 'free' ? ' → ' + esc((e.to === 'user' ? DC.USER : R.who(s, e.to) || {}).name || '') : '') + '</small></div>' + clock + '</div>' +
      '<div class="spk-body dc-scroll" id="spk-body">' + sents.map((x, i) => '<span class="sn" data-i="' + i + '">' + esc(x) + '</span>').join('') + '</div>';
  }
  function userTask(s, st) {
    const to = st.to ? R.who(s, st.to) : null;
    return { question: '質詢：向' + (to ? to.name : '對方') + '提出 2 到 3 個問題，針對對方已經說過的內容。', answer: '答詢：回答' + (to ? to.name : '對方') + '剛才的問題，守住你方立場。', free: '自由辯論：一兩句話，直接回應對方最新的說法。' }[st.kind] ||
      (st.seg.indexOf('const') > 0 ? '立論：提出你方的核心立場與 2 到 3 個論點，每個論點附上理由或例子。' : st.seg.indexOf('close') > 0 ? '結辯：總結整場交鋒，指出對方沒回應的地方，重申你方最強的理由。' : '發言。');
  }
  function clockHtml(s) {
    const seg = R.seg(s);
    if (!seg) return '';
    if (seg.kind === 'free') {
      const st = R.step(s), on = E.cur ? E.cur.side : st ? st.seat.slice(0, 3) : '';
      return '<div class="spk-clock two" aria-label="自由辯論雙方剩餘時間"><span class="aff' + (on === 'aff' ? ' on' : '') + '">' + DC.mark('aff') + '<em class="mono" id="clk-aff">' + mmss(s.fclock.aff) + '</em></span><span class="neg' + (on === 'neg' ? ' on' : '') + '">' + DC.mark('neg') + '<em class="mono" id="clk-neg">' + mmss(s.fclock.neg) + '</em></span></div>';
    }
    if (seg.kind === 'host') return '<div class="spk-clock"><em class="mono" id="clk-one">' + mmss(s.clock) + '</em></div>';
    return '<div class="spk-clock"><em class="mono" id="clk-one">' + mmss(s.clock) + '</em><i class="clk-bar"><i id="clk-bar" style="--p:' + Math.max(0, s.clock / seg.t) + '"></i></i></div>';
  }
  function barHtml(s) {
    if (!live()) {
      return '<footer class="ch-bar rp"><button type="button" data-a="rp-prev">' + I('back') + '<span>上一段</span></button><button type="button" class="ch-play" data-a="ch-play" aria-label="' + (E.paused ? '繼續' : '暫停') + '">' + I(E.paused ? 'play' : 'pause') + '</button><button type="button" data-a="rp-seg">' + I('skip') + '<span>下一段</span></button><button type="button" data-a="ch-save">' + I('mark') + '<span>收藏論點</span></button></footer>';
    }
    const st = R.step(s), canPoi = s.phase !== 'user';
    const us = R.userSeat(s);
    return '<footer class="ch-bar"><button type="button" data-a="ch-speak">' + I('quill') + '<span>' + (us ? '發言' : '加入發言') + '</span></button><button type="button" data-a="ch-poi"' + (canPoi ? '' : ' disabled') + '>' + I('hand') + '<span>申請質詢</span></button>' +
      '<button type="button" class="ch-play' + (E.paused ? ' paused' : '') + '" data-a="ch-play" aria-label="' + (E.paused ? '繼續' : '暫停') + '">' + I(E.paused ? 'play' : 'pause') + '</button>' +
      '<button type="button" data-a="ch-save">' + I('mark') + '<span>收藏論點</span></button><button type="button" data-a="ch-notes">' + I('note') + '<span>筆記</span>' + ((s.notes || '').trim() ? '<i class="ch-dot" aria-hidden="true"></i>' : '') + '</button></footer>';
  }
  // 每一格：計時、目前那一句、字幕
  function paintTickNow() {
    const s = sess();
    if (!s) return;
    const seg = R.seg(s);
    const one = $('#clk-one'); if (one) { one.textContent = mmss(s.clock); one.classList.toggle('low', s.clock <= 30 && seg && seg.t >= 90); }
    const ca = $('#clk-aff'); if (ca) ca.textContent = mmss(s.fclock.aff);
    const cn = $('#clk-neg'); if (cn) cn.textContent = mmss(s.fclock.neg);
    const bar = $('#clk-bar'); if (bar && seg) bar.style.setProperty('--p', Math.max(0, s.clock / seg.t));
    const rc = $('#rail-cur'); if (rc && seg) rc.style.setProperty('--p', segProgress(s));
    if (!E.cur || s.phase !== 'deliver' && !(E.replay && s.phase === 'deliver')) { if (s.phase !== 'deliver') { const cap = $('#st-cap'); if (cap && cap.textContent) { cap.textContent = ''; cap.classList.remove('on'); } } return; }
    const idx = shownIdx();
    if (idx === E.sIdx) return;
    E.sIdx = idx;
    const line = E.sents[idx] || '';
    $$('#spk-body .sn').forEach((el, i) => { el.className = 'sn' + (i < idx ? ' past' : i === idx ? ' now' : ''); });
    const now = $('#spk-body .sn.now');
    if (now) { const b = $('#spk-body'); const top = now.offsetTop - b.offsetTop; if (top + now.offsetHeight > b.scrollTop + b.clientHeight - 8 || top < b.scrollTop) b.scrollTo({ top: Math.max(0, top - 24), behavior: DC.reduced() ? 'auto' : 'smooth' }); }
    const cap = $('#st-cap'); if (cap) { cap.textContent = DC.prefs.subs ? line : ''; cap.classList.toggle('on', !!(DC.prefs.subs && line)); }
    const fq = $('#focus-q'); if (fq) fq.textContent = line;
    const ft = $('#focus-t'); if (ft) $$('.sn', ft).forEach((el, i) => { el.className = 'sn' + (i < idx ? ' past' : i === idx ? ' now' : ''); });
    const lq = $('#listen-q'); if (lq) lq.textContent = DC.prefs.subs ? line : '';
  }
  function shownIdx() { let idx = 0; for (let i = 0; i < E.cum.length; i++) { if (E.shown >= (i ? E.cum[i - 1] : 0)) idx = i; } return idx; }
  function segProgress(s) {
    const seg = R.seg(s);
    if (!seg) return 0;
    if (s.phase === 'between' || s.phase === 'wait') return 1;
    return Math.min(1, s.si / Math.max(1, s.steps.length) + (E.cum.length ? Math.min(1, E.shown / E.cum[E.cum.length - 1]) / Math.max(1, s.steps.length) : 0));
  }
  function focusHtml(s) {
    const e = E.cur || s.entries[s.entries.length - 1];
    const seat = e ? e.mseat || e.seat : null;
    const p = !e ? null : e.seat === 'user' ? DC.USER : e.kind === 'host' ? R.who(s, 'host') : s.cast[e.who] || DC.person(e.who);
    const side = e ? e.side : 'host';
    let h = '<div class="focus ' + side + '"><div class="focus-por">' + (p ? DC.face(p, 112) : '') + '</div><div class="focus-k">' + (e ? (E.cur ? '● SPEAKING · ' : 'LAST SPOKE · ') + SEN(side) : 'AWAITING THE FLOOR') + '</div><b class="focus-n">' + esc(p ? p.name : '尚未開始') + '</b><small>' + (e ? (e.kind === 'host' ? '主持' : SZ(side) + (seat && seat !== 'user' ? (R.roleOf(s, seat) || {}).short : ' · 你')) + ' · ' + R.kindZh(e) : '') + '</small>' + clockHtml(s);
    if (DC.prefs.subs) h += '<blockquote class="focus-q" id="focus-q">' + esc(E.cur ? E.sents[shownIdx()] || '' : e ? DC.sentences(e.text).slice(-1)[0] || '' : '') + '</blockquote>';
    h += '<div class="focus-t dc-scroll" id="focus-t">' + (e ? (E.cur ? E.sents : DC.sentences(e.text)).filter((x) => x !== '\n').map((x) => '<span class="sn' + (E.cur ? '' : ' past') + '">' + esc(x) + '</span>').join('') : '') + '</div></div>';
    return h;
  }
  function listenHtml(s) {
    const e = E.cur || s.entries[s.entries.length - 1];
    const p = !e ? null : e.seat === 'user' ? DC.USER : e.kind === 'host' ? R.who(s, 'host') : s.cast[e.who] || DC.person(e.who);
    return '<div class="listen ' + (e ? e.side : '') + '"><span class="mono listen-k">' + (DC.prefs.subs ? 'SUBTITLES' : 'AUDIO ONLY') + ' · ' + ((R.seg(s) || {}).en || '') + '</span><div class="listen-who">' + (p ? DC.face(p, 44) : '') + '<b>' + esc(p ? p.name : '') + '</b><small>' + (e ? SZ(e.side) : '') + '</small></div>' +
      '<div class="listen-wave' + (E.cur && !E.paused ? ' on' : '') + '" aria-hidden="true">' + Array.from({ length: 21 }, (_, i) => '<i style="--d:' + ((i * 37) % 11) / 10 + 's"></i>').join('') + '</div>' +
      (DC.prefs.subs ? '<p class="listen-q" id="listen-q" aria-live="polite">' + esc(E.cur ? E.sents[shownIdx()] || '' : '') + '</p>' : '<p class="listen-tip">純語音模式：字幕已關。' + (s.rules.tts ? '' : '朗讀目前是關的，在右上角設定裡打開「朗讀發言」就能只聽不看。') + '</p>') +
      clockHtml(s) + '</div>';
  }

  // ---------- 對照、逐字、地圖（檔案館也用） ----------
  function splitHtml(s, entries) {
    const cs = R.claims(s, entries), hit = {};
    cs.forEach((c) => { if (c.type === 'rebuttal' && c.target) hit[c.target] = (hit[c.target] || 0) + 1; });
    const col = (side) => { const xs = cs.filter((c) => c.side === side); return '<div class="sp-col ' + side + '"><div class="sp-h">' + DC.mark(side) + SZ(side) + '<small>' + esc(side === 'aff' ? s.motion.affShort : s.motion.negShort) + '</small></div>' + (xs.length ? xs.map((c) => '<button type="button" class="sp-c t-' + c.type + '" data-a="node" data-id="' + c.id + '"><span class="mono">' + c.id + (c.target ? ' → ' + c.target : '') + '</span><b>' + esc(c.text) + '</b><small>' + esc(c.name) + (c.type === 'claim' && !hit[c.id] && cs.some((x) => x.side !== side) ? ' · <em>對方未回應</em>' : hit[c.id] ? ' · 被回應 ' + hit[c.id] + ' 次' : '') + '</small></button>').join('') : '<p class="dc-empty sm">還沒有主張</p>') + '</div>'; };
    return '<div class="split">' + col('aff') + col('neg') + '</div>';
  }
  DC.splitHtml = splitHtml;
  function scriptHtml(s, entries, live) {
    if (!entries.length) return '<p class="dc-empty">逐字稿會在第一段發言後出現。</p>';
    let h = '<div class="script">', seg = -1;
    entries.forEach((e) => {
      if (e.segIx !== seg) { seg = e.segIx; const p = s.plan[seg] || {}; h += '<div class="sc-seg"><span class="mono">' + pad(seg + 1) + '</span><b>' + (p.label || '') + '</b><small>' + (p.en || '') + '</small></div>'; }
      const cur = live && E.cur === e;
      h += '<article class="sc-e ' + e.side + (cur ? ' cur' : '') + '"><header>' + (e.side === 'aff' || e.side === 'neg' ? DC.mark(e.side) : '<span class="dc-mk host"></span>') + '<b>' + esc(R.label(s, e)) + '</b><small>' + R.kindZh(e) + (e.overtime ? ' · <em>超時</em>' : '') + '</small>' +
        (e.side === 'aff' || e.side === 'neg' ? '<button type="button" class="sc-mark" data-a="save-entry" data-id="' + e.id + '" aria-label="收藏這段的論點">' + I('mark') + '</button>' : '') + '</header><p>' + esc(cur ? E.sents.slice(0, shownIdx() + 1).join('') : e.text) + '</p>' +
        ((e.claims || []).length ? '<div class="sc-cl">' + e.claims.map((c) => '<span class="mono">' + c.id + '</span>' + esc(c.text)).join('<i>·</i>') + '</div>' : '') + '</article>';
    });
    return h + '</div>';
  }
  DC.scriptHtml = scriptHtml;
  DC.atlasHtml = function (s, entries, opts) {
    const cs = R.claims(s, entries);
    if (!cs.length) return '<p class="dc-empty">論證地圖會隨著發言長出來：每個主張是一個節點，反駁與支持會連成線。</p>';
    const Wd = (opts && opts.w) || 358, gap = Wd > 330 ? 62 : 50, mg = 14, colW = Math.floor((Wd - mg * 2 - gap) / 2), xA = mg, xN = Wd - mg - colW, NH = 74;
    const pos = {}, colY = { aff: 46, neg: 46 };
    let lastY = 20;
    cs.forEach((c) => { const y = Math.max(colY[c.side], lastY + 26); pos[c.id] = { x: c.side === 'aff' ? xA : xN, y, c }; colY[c.side] = y + NH + 10; lastY = y; });
    let fan = 0;
    const inc = {};
    const H = Math.max(colY.aff, colY.neg) + 10;
    let svg = '<svg class="atl-svg" width="' + Wd + '" height="' + H + '" viewBox="0 0 ' + Wd + ' ' + H + '" aria-hidden="true"><defs><marker id="arA" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4 0 8z" class="ar-aff"/></marker><marker id="arN" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4 0 8z" class="ar-neg"/></marker></defs>';
    cs.forEach((c) => {
      if (!c.target || !pos[c.target]) return;
      const a = pos[c.id], b = pos[c.target];
      if (c.side === b.c.side) {   // 支持：同一側外緣的實線
        const x = c.side === 'aff' ? xA : xN + colW, y1 = b.y + NH - 10, y2 = a.y + 12, bx = c.side === 'aff' ? x - mg + 3 : x + mg - 3;
        svg += '<path class="ed sup ' + c.side + '" d="M' + (c.side === 'aff' ? xA : xN + colW) + ' ' + y1 + 'C' + bx + ' ' + y1 + ' ' + bx + ' ' + y2 + ' ' + (c.side === 'aff' ? xA : xN + colW) + ' ' + y2 + '"/>';
      } else {   // 反駁：跨到對面的虛線箭頭
        const n = (inc[c.target] = (inc[c.target] || 0) + 1) - 1, k = fan++ % 5, x1 = c.side === 'aff' ? xA + colW : xN, x2 = c.side === 'aff' ? xN : xA + colW;
        const y1 = a.y + NH / 2, y2 = b.y + 14 + (n * 11) % (NH - 26), mx = x1 + (x2 - x1) * (0.3 + 0.1 * k);
        svg += '<path class="ed reb ' + c.side + '" marker-end="url(#ar' + (c.side === 'aff' ? 'A' : 'N') + ')" d="M' + x1 + ' ' + y1 + 'C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + (x2 + (c.side === 'aff' ? -2 : 2)) + ' ' + y2 + '"/>';
      }
    });
    svg += '</svg>';
    const TY = { claim: '主張', rebuttal: '反駁', support: '支持' };
    let h = '<div class="atlas"><div class="atl-legend"><span>' + DC.mark('aff') + '正方</span><span>' + DC.mark('neg') + '反方</span><span><i class="lg-sup"></i>支持</span><span><i class="lg-reb"></i>反駁</span></div>' +
      '<div class="atl-canvas" style="width:' + Wd + 'px;height:' + H + 'px"><div class="atl-cols"><span class="aff" style="left:' + xA + 'px;width:' + colW + 'px">AFFIRMATIVE</span><span class="neg" style="left:' + xN + 'px;width:' + colW + 'px">NEGATIVE</span></div>' + svg;
    cs.forEach((c) => {
      const p = pos[c.id];
      h += '<button type="button" class="an ' + c.side + ' t-' + c.type + '" style="left:' + p.x + 'px;top:' + p.y + 'px;width:' + colW + 'px;height:' + NH + 'px" data-a="node" data-id="' + c.id + '"><span class="an-k mono">' + c.id + ' · ' + TY[c.type] + (c.target ? ' → ' + c.target : '') + '</span><b>' + esc(c.text) + '</b></button>';
    });
    return h + '</div></div>';
  };
  A.node = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    if (!s) return;
    const cs = R.claims(s), c = cs.filter((x) => x.id === el.dataset.id)[0];
    if (!c) return;
    const tgt = c.target ? cs.filter((x) => x.id === c.target)[0] : null, resp = cs.filter((x) => x.target === c.id);
    const e = s.entries.filter((x) => x.id === c.eid)[0];
    const TY = { claim: '主張 CLAIM', rebuttal: '反駁 REBUTTAL', support: '支持 SUPPORT' };
    let h = DC.sheetHead(c.id + ' · ' + TY[c.type], esc(c.name) + '・' + SZ(c.side)) + '<div class="dc-sbody"><p class="node-t ' + c.side + '">' + DC.mark(c.side) + esc(c.text) + '</p>';
    if (tgt) h += '<p class="node-rel">' + (c.type === 'rebuttal' ? '反駁' : '支持') + '　<span class="mono">' + tgt.id + '</span> ' + esc(tgt.text) + '（' + esc(tgt.name) + '）</p>';
    if (resp.length) h += '<div class="node-resp"><small>其他人怎麼回應它</small>' + resp.map((r) => '<p>' + DC.mark(r.side) + '<span class="mono">' + r.id + '</span> ' + esc(r.text) + '（' + esc(r.name) + '）</p>').join('') + '</div>';
    if (e) h += '<blockquote class="node-src">' + esc(e.text.length > 220 ? e.text.slice(0, 220) + '…' : e.text) + '</blockquote>';
    h += '<div class="dc-row2"><button type="button" class="dc-btn" data-a="save-claim" data-id="' + c.id + '">' + I('mark') + '收藏論點</button><button type="button" class="dc-btn" data-a="branch" data-id="' + c.id + '">' + I('plus') + '以此開新辯題</button></div></div>';
    DC.sheet(h);
  };
  function saveItem(s, text, name, side) {
    const it = { id: DC.uid('k'), text: String(text).trim().slice(0, 200), name, side, motion: s.motion.title, sid: s.id, no: s.no, at: Date.now() };
    if (!it.text) return;
    DC.store.addSaved(it);
    if (!s.replay && s === DC.S) { s.saved = s.saved || []; s.saved.push(it); DC.saveS(); }
    DC.toast('已收藏論點：「' + it.text.slice(0, 18) + (it.text.length > 18 ? '…' : '') + '」');
  }
  A['save-claim'] = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    const c = R.claims(s).filter((x) => x.id === el.dataset.id)[0];
    if (c) saveItem(s, c.text, c.name, c.side);
    DC.closeSheet();
  };
  A['save-entry'] = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    const e = s.entries.filter((x) => x.id === el.dataset.id)[0];
    if (e) saveItem(s, (e.claims && e.claims[0] && e.claims[0].text) || DC.sentences(e.text)[0], e.name, e.side);
  };
  A.branch = (el) => {
    const s = DC.ui.view === 'volume' ? DC.volS : sess();
    const c = R.claims(s).filter((x) => x.id === el.dataset.id)[0];
    if (!c) return;
    const title = '「' + c.text.replace(/[。！？!?]$/, '') + '」這個說法成立嗎？';
    const list = DC.store.custom();
    list.unshift({ id: 'CUSTOM_' + Date.now().toString(36).toUpperCase(), custom: true, title, aff: '這個說法成立', neg: '這個說法不成立', affShort: '成立', negShort: '不成立', category: 'custom', difficulty: 3, estimatedMinutes: 15, recommendedPlayers: [2, 4, 6], from: { sid: s.id, claim: c.id }, at: Date.now() });
    DC.store.saveCustom(list.slice(0, 200));
    DC.closeSheet();
    DC.toast('已加入自訂辯題：' + title.slice(0, 16) + '…（題庫 →自訂）');
  };

  // ---------- 辯論場的按鈕 ----------
  A.chtab = (el) => { DC.ui.chTab = el.dataset.v; DC.store.write(DC.store.KEY.ui, DC.ui); $$('.ch-tabs [data-a="chtab"]').forEach((b) => b.setAttribute('aria-selected', b.dataset.v === DC.ui.chTab)); const m = $('#ch-main'); if (m) { m.dataset.tab = DC.ui.chTab; m.innerHTML = mainHtml(sess(), DC.ui.chTab); } E.sIdx = -2; paintFrame(); if (DC.ui.chTab === 'script') { const p = $('#script'); if (p) p.scrollTop = p.scrollHeight; } };
  A['ch-play'] = () => { R.pause(!E.paused); paintFrame(); if (!E.paused) DC.snd.unlock(); };
  A['ch-next'] = () => { const s = DC.S; if (!s) return; if (s.phase === 'user') { A['ch-uskip'](); return; } R.next(s); paintFrame(); };
  A['ch-retry'] = () => { R.retry(DC.S); paintFrame(); };
  A['ch-usend'] = () => { const s = DC.S, ta = $('#ch-compose'); if (!ta || !ta.value.trim()) { DC.toast('先寫幾句話再送出'); return; } R.submitUser(s, ta.value, false); s.draft = ''; DC.saveS(); };
  A['ch-uskip'] = () => { const s = DC.S; R.submitUser(s, '（放棄這次發言）', true); s.draft = ''; };
  A['ch-ghost'] = async (el) => {
    el.disabled = true; el.textContent = '代筆中…';
    try { const t = await R.ghostUser(DC.S); const ta = $('#ch-compose'); if (ta && t) { ta.value = t; DC.S.draft = t; DC.saveS(); } }
    catch (e) { DC.toast('沒有寫出來：' + ((e && e.message) || '')); }
    el.disabled = false; el.innerHTML = I('wand') + '請 AI 代我說';
  };
  function targetForPoi(s) {
    const seat = E.cur && E.cur.kind !== 'host' && E.cur.seat !== 'user' ? E.cur.mseat || E.cur.seat : null;
    if (seat && s.seats[seat] && s.seats[seat] !== 'user') return seat;
    const st = R.step(s);
    if (st && s.phase === 'gen' && st.seat !== 'host' && s.seats[st.seat] !== 'user') return st.seat;
    for (let i = s.entries.length - 1; i >= 0; i--) { const e = s.entries[i]; if (e.kind !== 'host' && e.seat !== 'user' && e.mseat && s.seats[e.mseat] !== 'user') return e.mseat; }
    return null;
  }
  A['ch-poi'] = () => {
    const s = DC.S;
    if (!s || s.stage !== 'chamber') return;
    const t = targetForPoi(s);
    if (!t) { DC.toast('現在還沒有辯手發言，等第一位辯手開口再申請'); return; }
    const p = R.who(s, t);
    DC.sheet(DC.sheetHead('POINT OF INFORMATION', '申請質詢') + '<div class="dc-sbody"><p class="dc-p">向 ' + DC.sideTag(t.slice(0, 3)) + '<b>' + esc(p.name) + '</b>（' + R.roleOf(s, t).short + '）提問。TA 說完目前這段之後，會停下來回答你。</p><textarea class="dc-ta" rows="4" maxlength="200" id="poi-ta" placeholder="例如：您說熱水會把粉沖散，那碗底沉著的那層呢？"></textarea><button type="button" class="dc-btn p wide" data-a="poi-send" data-to="' + t + '">' + I('hand') + '送出質詢</button></div>');
    setTimeout(() => { const ta = $('#poi-ta'); if (ta) ta.focus(); }, 320);
  };
  A['poi-send'] = (el) => {
    const s = DC.S, ta = $('#poi-ta'), text = ta ? ta.value.trim() : '';
    if (!text) { DC.toast('寫下你的問題'); return; }
    R.enqueue(s, { type: 'poi', text, to: el.dataset.to, side: R.userSide(s) || 'audience' });
    DC.closeSheet();
    DC.toast('已登記質詢：' + R.who(s, el.dataset.to).name + ' 說完這段就回答你');
    paintFrame();
  };
  A['ch-speak'] = () => {
    const s = DC.S;
    if (!s || s.stage !== 'chamber') return;
    const seat = R.userSeat(s), us = R.userSide(s);
    if (s.phase === 'user') { const ta = $('#ch-compose'); if (ta) ta.focus(); return; }
    const pick = seat ? '<p class="dc-p">你是' + DC.sideTag(us) + R.roleOf(s, seat).short + '。這段話會排在目前發言之後，對方接下來的發言會回應你。</p>' :
      '<p class="dc-p">選一方加入，你的發言會進入逐字稿與論證地圖，接下來的辯手會回應你。</p><div class="dc-chips" role="radiogroup" aria-label="加入哪一方">' + ['aff', 'neg'].map((x) => '<button type="button" role="radio" class="dc-chip ' + x + '" aria-checked="' + ((DC.ui.joinSide || us || 'aff') === x) + '" data-a="join-side" data-v="' + x + '">' + DC.mark(x) + '加入' + SZ(x) + '</button>').join('') + '</div>';
    DC.sheet(DC.sheetHead('THE FLOOR', seat ? '我要發言' : '加入一方發言') + '<div class="dc-sbody">' + pick + '<textarea class="dc-ta" rows="5" maxlength="400" id="speak-ta" placeholder="寫下你的論點或回應"></textarea><button type="button" class="dc-btn p wide" data-a="speak-send">' + I('quill') + '送出發言</button></div>');
  };
  A['join-side'] = (el) => { DC.ui.joinSide = el.dataset.v; $$('[data-a="join-side"]').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === el.dataset.v)); };
  A['speak-send'] = () => {
    const s = DC.S, ta = $('#speak-ta'), text = ta ? ta.value.trim() : '';
    if (!text) { DC.toast('寫幾句話再送出'); return; }
    const side = R.userSide(s) || DC.ui.joinSide || 'aff';
    R.enqueue(s, { type: 'interject', side, text });
    DC.closeSheet();
    DC.toast('已排進發言順序：目前這段說完就輪到你');
    paintFrame();
  };
  A['ch-save'] = () => {
    const s = sess();
    if (!s) return;
    if (E.cur && E.cur.text) { saveItem(s, E.sents[shownIdx()] || E.cur.text, E.cur.name, E.cur.side); return; }
    const e = s.entries.filter((x) => x.side === 'aff' || x.side === 'neg').pop();
    if (e) saveItem(s, (e.claims[0] && e.claims[0].text) || DC.sentences(e.text)[0], e.name, e.side); else DC.toast('還沒有可以收藏的論點');
  };
  A['ch-notes'] = () => {
    const s = DC.S;
    if (!s) return;
    const sv = (s.saved || []).slice(-6).reverse();
    DC.sheet(DC.sheetHead('NOTES · VOL. ' + pad(s.no, 3), '筆記') + '<div class="dc-sbody"><textarea class="dc-ta paper" rows="8" data-in="notes" placeholder="邊聽邊記：誰的哪一句值得反駁、哪個例子很好……">' + esc(s.notes || '') + '</textarea><small class="dc-saved" id="notes-saved">會自動儲存，切換畫面也不會不見</small>' +
      (sv.length ? '<div class="pg-secT"><span>這場收藏的論點</span><span class="mono">' + (s.saved || []).length + '</span></div><ul class="saved-l">' + sv.map((x) => '<li>' + DC.mark(x.side) + '<span>「' + esc(x.text) + '」<small>' + esc(x.name) + '</small></span></li>').join('') + '</ul>' : '') + '</div>');
  };
  A['demo-info'] = () => {
    DC.sheet(DC.sheetHead('DEMO MODE', '示範模式：還沒設定 AI') + '<div class="dc-sbody"><p class="dc-p">這一場是寫好的示範辯論：台詞依席位代入角色名字，計時、質詢、筆記、收藏、論證地圖都是真的在運作；評審用規則評分，會真的去數逐字稿裡的主張、回應與例證。</p><p class="dc-p">你自己寫的發言也會進入逐字稿與評分。設定 AI 之後，每一段發言、準備稿與評審報告都會由 AI 依角色個性即時生成。</p><div class="dc-row2"><button type="button" class="dc-btn" data-a="sheet-close">知道了</button><button type="button" class="dc-btn p" data-a="goai">去設定 AI</button></div></div>');
  };
  // 重看
  A['rp-exit'] = () => { R.stopReplay(); DC.go('volume'); };
  A['rp-next'] = () => { if (E.replay) { E.replay.hold = 0; R.replayNext(); } };
  A['rp-seg'] = () => {
    const RP = E.replay; if (!RP) return;
    const cur = RP.s.cursor;
    while (RP.i + 1 < RP.entries.length && RP.entries[RP.i + 1].segIx === cur) { RP.i++; RP.s.entries.push(RP.entries[RP.i]); }
    R.replayNext();
  };
  A['rp-prev'] = () => {
    const RP = E.replay; if (!RP) return;
    const target = Math.max(0, RP.s.cursor - 1);
    const first = RP.entries.findIndex((e) => e.segIx >= target);
    RP.s.entries = RP.entries.slice(0, Math.max(0, first));
    RP.i = first - 1; RP.s.cursor = -1; RP.s.done = false;
    R.replayNext();
  };

  // ================= 評審席 =================
  V.judge = {
    scene: () => 'judge',
    html() {
      const s = DC.S;
      if (!s || !s.judges.length) return '<p class="dc-empty">沒有正在評分的辯論。</p>';
      const all = s.judges.every((j) => j.status === 'done');
      let h = DC.top({ back: '大廳', kicker: 'DELIBERATION · VOL. ' + pad(s.no, 3), title: '評審席' });
      h += '<main class="dc-scroll jd"><div class="jd-head"><h1 class="dc-display">Judge <i>Chamber</i></h1><p>評審只根據這場的逐字稿評分。' + (s.judges.length > 1 ? '三份報告' : '報告') + '都完成後一起公開，在那之前結果是密封的。</p>' + (s.demo ? '<p class="dc-hint">' + I('lock') + '示範模式：用規則評分——真的去數逐字稿裡的主張、回應、例證與結構，並引用原句。</p>' : '') + '</div>';
      h += '<div class="bench">' + s.judges.map((j, i) => {
        const J = R.JUDGES.filter((x) => x.id === j.id)[0];
        const st = j.status === 'done' ? '評分完成 · 密封中' : j.status === 'error' ? '沒有完成：' + esc(j.error) : '審閱逐字稿…';
        return '<div class="judge st-' + j.status + '"><span class="j-arch"><span class="mono">' + J.mono + '</span></span><div class="j-t"><b>' + J.zh + '</b><small>' + J.role + ' · ' + J.en + '</small><em>' + (j.status === 'loading' || j.status === 'idle' ? '<span class="quill-line sm" aria-hidden="true"><i></i></span>' : j.status === 'done' ? I('lock', 'sm') : '') + st + '</em>' +
          (j.status === 'error' ? '<span class="j-act"><button type="button" class="dc-btn sm" data-a="j-retry" data-i="' + i + '">' + I('replay') + '重試</button><button type="button" class="dc-btn sm ghost" data-a="j-rule" data-i="' + i + '">改用規則評分</button></span>' : '') + '</div></div>';
      }).join('') + '</div>';
      h += '<section class="lounge"><div class="lg-h"><span class="mono">SPECTATOR LOUNGE</span><b>觀眾席</b></div><p>這場辯論，哪一方說服了你？</p><div class="dc-chips" role="radiogroup" aria-label="觀眾投票">' +
        [['aff', '正方'], ['neg', '反方'], ['undecided', '還沒決定']].map((x) => '<button type="button" role="radio" class="dc-chip ' + x[0] + '" aria-checked="' + (s.postVote === x[0]) + '" data-a="postvote" data-v="' + x[0] + '">' + (x[0] !== 'undecided' ? DC.mark(x[0]) : '') + x[1] + '</button>').join('') + '</div>' +
        '<small>' + (s.preVote ? '你賽前的立場：' + ({ aff: '正方', neg: '反方', undecided: '還沒想好' }[s.preVote]) + '。' : '') + '觀眾投票和評審分數分開計算，不會互相影響。</small></section>';
      h += '</main><footer class="jd-foot"><button type="button" class="dc-btn p wide" data-a="reveal"' + (all ? '' : ' disabled') + '>' + I('gavel') + (all ? '公布評審結果' : '等評審完成…') + '</button></footer>';
      return h;
    },
    paint() { if (DC.ui.view === 'judge') DC.keepScroll(() => DC.render()); },
  };
  A['j-retry'] = (el) => R.runJudge(DC.S, +el.dataset.i);
  A['j-rule'] = (el) => R.runJudge(DC.S, +el.dataset.i, true);
  A.postvote = (el) => { DC.S.postVote = el.dataset.v; DC.saveS(); V.judge.paint(); };
  A.reveal = () => { const s = DC.S; if (!s || !s.judges.every((j) => j.status === 'done')) return; R.reveal(s); };

  // ================= 裁決 =================
  DC.reportHtml = function (s, compact) {
    const v = s.verdict;
    if (!v) return '<p class="dc-empty">這一冊沒有評審報告。</p>';
    let h = '<div class="vd-table" role="table" aria-label="評審平均分數"><div class="vt-h" role="row"><span role="columnheader">' + DC.mark('aff') + '正方 <b class="mono">' + v.totals.aff + '</b></span><span role="columnheader"></span><span role="columnheader"><b class="mono">' + v.totals.neg + '</b> 反方' + DC.mark('neg') + '</span></div>' +
      R.DIMS.map(([d, z, en]) => '<div class="vt-r" role="row"><span class="vt-a" role="cell"><em class="mono">' + v.avg.aff[d] + '</em><i style="--w:' + v.avg.aff[d] * 10 + '%"></i></span><span class="vt-l" role="rowheader"><b>' + z + '</b><small>' + en + '</small></span><span class="vt-n" role="cell"><i style="--w:' + v.avg.neg[d] * 10 + '%"></i><em class="mono">' + v.avg.neg[d] + '</em></span></div>').join('') + '<p class="vt-note">勝負看評審票數；分數是' + (s.judges.length > 1 ? '各評審的平均' : '評審給的分數') + '，用來看強弱項。</p></div>';
    h += '<div class="reports">' + s.judges.filter((j) => j.result).map((j) => {
      const J = R.JUDGES.filter((x) => x.id === j.id)[0], r = j.result;
      return '<article class="report"><header><span class="j-arch sm"><span class="mono">' + J.mono + '</span></span><div><b>' + J.zh + '<small>' + J.role + '</small></b><span class="rp-vote ' + r.winner + '">' + (r.winner === 'draw' ? '判平手' : DC.mark(r.winner) + '投給' + SZ(r.winner)) + (r.rule ? '<em>規則評分</em>' : '') + '</span></div></header><p class="rp-c">' + esc(r.comment) + '</p>' +
        (r.quotes || []).map((q) => '<blockquote class="rp-q ' + q.side + '">' + DC.mark(q.side) + '<span>「' + esc(q.text) + '」' + (q.note ? '<small>' + esc(q.note) + '</small>' : '') + '</span></blockquote>').join('') +
        (compact ? '' : r.advice.aff && r.advice.aff === r.advice.neg ? '<dl class="rp-adv"><div><dt>給雙方</dt><dd>' + esc(r.advice.aff) + '</dd></div></dl>' : '<dl class="rp-adv"><div><dt>' + DC.mark('aff') + '給正方</dt><dd>' + esc(r.advice.aff || '—') + '</dd></div><div><dt>' + DC.mark('neg') + '給反方</dt><dd>' + esc(r.advice.neg || '—') + '</dd></div></dl>') + '</article>';
    }).join('') + '</div>';
    return h;
  };
  DC.sealHtml = function (v) {
    const w = v ? v.winner : 'draw';
    const z = w === 'draw' ? '平手' : SZ(w) + '勝';
    const en = w === 'draw' ? 'A DRAWN MOTION' : (w === 'aff' ? 'THE AFFIRMATIVE' : 'THE NEGATIVE') + ' PREVAILS';
    return '<div class="seal ' + w + '" role="img" aria-label="' + z + '"><svg viewBox="0 0 160 160" aria-hidden="true"><defs><path id="sealc" d="M80 80m-58 0a58 58 0 1 1 116 0a58 58 0 1 1-116 0"/></defs><circle cx="80" cy="80" r="74" class="s-o"/><circle cx="80" cy="80" r="66" class="s-i"/><text class="s-t"><textPath href="#sealc" startOffset="0">' + en + ' · DEBATE CLUB · MMXXVI · </textPath></text></svg><span class="seal-z">' + (w !== 'draw' ? DC.mark(w) : '') + '<b>' + z + '</b></span></div>';
  };
  function verdictS() { return DC.S && DC.S.stage === 'verdict' ? DC.S : DC.ui.vol ? DC.store.volume(DC.ui.vol) : null; }
  V.verdict = {
    scene: () => 'verdict',
    html() {
      const s = verdictS();
      if (!s || !s.verdict) return DC.top({ back: '大廳' }) + '<p class="dc-empty">沒有可以顯示的裁決。</p>';
      const v = s.verdict, vz = (x) => ({ aff: '正方', neg: '反方', undecided: '未決定' }[x] || '沒有投票');
      let h = DC.top({ back: '大廳', kicker: 'FINAL VERDICT · VOL. ' + pad(s.no, 3), title: '裁決' });
      h += '<main class="dc-scroll vd"><div class="vd-top"><small class="mono">THE PANEL HAS DECIDED</small>' + DC.sealHtml(v) +
        '<p class="vd-split" aria-label="評審票數：正方 ' + v.votes.aff + '，反方 ' + v.votes.neg + (v.votes.draw ? '，平手 ' + v.votes.draw : '') + '"><span class="aff">' + DC.mark('aff') + '正方</span><b class="mono">' + v.votes.aff + '</b><i>:</i><b class="mono">' + v.votes.neg + '</b><span class="neg">反方' + DC.mark('neg') + '</span></p>' +
        '<p class="vd-panel">評審團票數' + (v.votes.draw ? '・另有 ' + v.votes.draw + ' 位判平手' : '') + '</p>' +
        '<h2 class="vd-motion">' + esc(s.motion.title) + '</h2>' + (v.best ? '<p class="vd-best">最佳辯手 <b>' + esc(v.best) + '</b></p>' : '') + '</div>';
      h += '<div class="dc-rule" aria-hidden="true"><i></i><em>◆</em><i></i></div>';
      h += DC.reportHtml(s);
      h += '<section class="vd-aud"><div class="lg-h"><span class="mono">SPECTATOR LOUNGE</span><b>觀眾投票</b></div><div class="aud-row"><span><small>賽前</small><b class="' + (s.preVote || '') + '">' + vz(s.preVote) + '</b></span>' + I('next') + '<span><small>賽後（你）</small><b class="' + (s.postVote || '') + '">' + vz(s.postVote) + '</b></span></div>' +
        '<p>' + (s.preVote && s.postVote && s.preVote !== s.postVote && s.postVote !== 'undecided' ? '這場辯論改變了你的想法。' : s.postVote && s.postVote === s.preVote ? '你的立場沒有改變。' : '') + '觀眾投票與評審分數分開計算' + (s.postVote && s.postVote !== 'undecided' && v.winner !== 'draw' ? (s.postVote === v.winner ? '；這次你和評審團看法一致。' : '；這次你和評審團看法不同——這很正常。') : '。') + '</p></section>';
      h += '<div class="vd-act"><button type="button" class="dc-btn" data-a="open-vol" data-id="' + s.id + '">' + I('book') + '開啟檔案冊</button><button type="button" class="dc-btn" data-a="again" data-id="' + s.id + '">' + I('replay') + '再辯一場</button><button type="button" class="dc-btn p" data-a="home">回大廳</button></div></main>';
      return h;
    },
    leave() { if (DC.S && DC.S.stage === 'verdict') { DC.S.stage = 'archived'; DC.dropS(); } },
  };
  A['open-vol'] = (el) => { DC.go('volume', { vol: el.dataset.id, page: 0 }); };
  A.again = (el) => {
    const old = DC.store.volume(el.dataset.id) || DC.S;
    if (!old) return;
    if (DC.S && DC.S.stage === 'verdict') { DC.S.stage = 'archived'; DC.dropS(); }
    DC.beginWith(DC.ai.mode !== 'ai' ? DC.topics.get(DC.Demo.MOTION) : old.motion, (s) => {
      ['format', 'style', 'venue', 'role', 'reverse'].forEach((k) => { s[k] = old[k]; });
      if (DC.ai.mode !== 'ai') s.reverse = false;
      s.seats = Object.assign({}, old.seats); s.rules = JSON.parse(JSON.stringify(old.rules));
    });
  };
})();
