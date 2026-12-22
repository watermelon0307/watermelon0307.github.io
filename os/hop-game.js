/* 兔兔跳跳 HOP —— 比賽控制器（os/hop-game.js）
 *
 * 把規則（hop-engine.js）、畫面（hop-scene.js）和音效接在一起：比賽時鐘、蓄力和放開、AI 什麼時候跳、好友幽靈重播、
 * 夥伴跟在後面跳、各種模式的規則（掉下去之後怎麼辦、輪到誰、什麼時候結束）。介面（hop.js）只負責選單和顯示，
 * 透過 hooks 收到分數、跳出來的字、輪到誰、夥伴事件、結算。
 *
 *   const G = HopGame.create(scene, { sfx, charge, chargeStop, musicBox, haptic, hooks: { hud, pop, turn, comp, theme, end, … } });
 *   G.start(cfg) → G.go()（倒數完／按下開始）→ G.press(slot, down)（按住、放開）→ hooks.end(result)
 *   cfg：{ mode, theme, seed, level, coop, me, comp（夥伴）, rival（競速對手）, partner（合作）, players（派對／接力）, per, ghost, guide, best, attract }
 * 時間：每一幀 G.frame(dt)；暫停時比賽時鐘停住，會動的平台也跟著停。所有排程都照比賽時間。
 */
(function (G) {
  'use strict';
  var E = G.HopEngine;
  var RIGHT = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };   // 畫面上的右邊
  var TURN_CAP = 60;                                     // 派對每人最多跳 60 秒

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function byT(a, b) { return a.t - b.t; }
  function isHuman(P) { return P.kind === 'me' || P.kind === 'local'; }

  function create(S, env) {
    env = env || {};
    var H = env.hooks || {};
    var M = null, idleT = 0;

    function hook(name, a, b) { var f = H[name]; if (typeof f !== 'function') return undefined; try { return f(a, b); } catch (e) { if (G.console) G.console.error('[hop]', name, e); return undefined; } }
    function sfx(P, name, o) {
      if (!M || M.attract || !env.sfx) return;
      if (P && !P.loud) { if (name !== 'land') return; o = Object.assign({}, o || {}, { soft: true }); }
      env.sfx(name, o || {});
    }
    function haptic(P, ms) { if (P && P.focus && env.haptic) env.haptic(ms); }
    function at(t, fn) { var m = M; m.q.push({ t: t, fn: function () { if (M === m) fn(); } }); m.q.sort(byT); }
    function runQ() { var m = M; while (M === m && m.q.length && m.q[0].t <= m.t) { var ev = m.q.shift(); try { ev.fn(); } catch (e) { if (G.console) G.console.error('[hop]', e); } } }
    function pub(P) { return P ? { id: P.id, name: P.name, kind: P.kind, avatar: P.avatar, persona: P.persona, skin: P.skin, key: P.key, level: P.prof ? P.prof.level : 0 } : null; }

    // ───────── 玩家 ─────────
    function mkPlayer(o, tr, view) {
      o = o || {};
      var P = {
        id: o.id || 'me', name: o.name || '你', kind: o.kind || 'me', key: o.key || 'p1', avatar: o.avatar || '', persona: o.persona || 'cool',
        skin: o.skin || 'bunny', tint: o.tint || null, trail: o.trail || 'none', landFx: o.land || 'none',
        prof: (o.kind === 'ai' || o.kind === 'follow') ? E.prof(o.level || 3, o.persona) : null,
        rnd: E.rng(((E.hashStr(String(o.id || o.name || 'p')) ^ Math.imul((M.seed >>> 0) + 1, 2654435761)) >>> 0) || 7),
        tr: tr, run: E.runner({ id: o.id, name: o.name }), R: null, view: view || 0,
        st: 'wait', c0: 0, plan: null, last: null, endT: 0, ghost: o.ghost || null, gi: 0, nextAt: 0,
        jumps: [], skillPts: 0, shown: 0, done: false, finishT: 0, src: o, loud: false, focus: false, active: false,
        cheer: 0, lucky: 0, proudLeft: 0, skill: '', guideNext: false, guideOn: false, altered: false, noteT: 0, downT: 0, pre: 0
      };
      P.style = o.style || (P.prof ? P.prof.P.style : '');
      return P;
    }
    function spawn(P, idx, rel) {
      if (P.R) P.R.remove();
      P.R = S.addRunner({ skin: P.skin, tint: P.tint, avatar: P.avatar, style: P.style, track: P.tr });
      P.R.stand(idx || 0, rel || { x: 0, z: 0 });
    }
    function addTrack(tr) { M.tracks.push(tr); S.addTrack(tr); return tr; }

    // ───────── 開始一場 ─────────
    function start(cfg) {
      stop();
      cfg = cfg || {};
      M = {
        cfg: cfg, mode: cfg.mode || 'classic', rules: E.MODES[cfg.mode] || E.MODES.classic, attract: !!cfg.attract,
        seed: (cfg.seed >>> 0) || ((Math.random() * 4294967295) >>> 0) || 1,
        t: 0, frozen: true, paused: false, speed: 1, q: [], players: [], tracks: [], over: false, sig: '', started: false,
        me: null, comp: null, rival: null, hearts: 0, cur: 0, timeUp: false, recorded: false, themes: {}, winner: null,
        stats: { musics: 0, portals: 0, springs: 0, chests: 0 }, lastBeep: 99, idleAt: 0, humming: false, kind: 'solo'
      };
      S.clearTracks(); S.clearFx(); S.guide(false);
      M.kind = cfg.attract ? 'attract' : cfg.ghost ? 'ghost' : ({ race: 'race', party: 'party', relay: 'relay', coop: 'coop' })[M.mode] || 'solo';
      ({ attract: setupAttract, solo: setupSolo, ghost: setupGhost, race: setupRace, party: setupParty, relay: setupRelay, coop: setupCoop })[M.kind]();
      if (M && !M.attract) hud(true);
      return M;
    }
    function stop() {
      if (!M) return;
      M.players.forEach(function (P) { if (P.R) P.R.remove(); P.R = null; });
      if (env.chargeStop) env.chargeStop();
      S.clearTracks(); S.clearFx(); S.guide(false);
      M = null;
    }
    function setupAttract() {
      var c = M.cfg, tr = addTrack(E.track({ seed: M.seed, mode: 'classic', theme: c.theme }));
      S.setViews(1);
      var P = mkPlayer({ kind: 'ai', id: 'demo', name: 'demo', level: 4, persona: c.persona || 'genki', skin: c.skin, tint: c.tint, avatar: c.avatar, trail: c.trail, style: c.style }, tr, 0);
      P.active = true; M.players = [P]; M.me = P; spawn(P);
      setTheme(tr.theme, true);
      M.frozen = false; P.st = 'ready';
    }
    function setupSolo() {
      var c = M.cfg, tr = addTrack(E.track({ seed: M.seed, mode: M.mode, theme: c.theme, level: c.level ? E.levelSpec(c.level) : null }));
      S.setViews(1);
      var me = mkPlayer(c.me, tr, 0); me.loud = me.focus = me.active = true; M.me = me; M.players.push(me); spawn(me);
      if (c.comp) {
        var f = mkPlayer(Object.assign({}, c.comp, { kind: 'follow', level: 5 }), tr, 0); f.active = true; M.comp = f; M.players.push(f); spawn(f);
        f.R.setOffset(RIGHT.x * 1.05, RIGHT.z * 1.05);
        var sk = (E.PERSONAS[f.persona] || E.PERSONAS.cool).skill; me.skill = sk;
        if (sk === 'cheer' && M.rules.fall !== 'respawn') me.cheer = 1;
        if (sk === 'lucky') me.lucky = 2;
      }
      setTheme(tr.theme, true);
    }
    function setupGhost() {
      var g = M.cfg.ghost, mode = g.mode === 'dream' ? 'dream' : 'classic';
      M.mode = mode; M.rules = E.MODES[mode]; M.seed = g.seed >>> 0;
      var tr0 = addTrack(E.track({ seed: M.seed, mode: mode, theme: g.theme, lane: 0 })), tr1 = addTrack(E.track({ seed: M.seed, mode: mode, theme: g.theme, lane: 1 }));
      S.setViews(2);
      var me = mkPlayer(M.cfg.me, tr0, 0); me.loud = me.focus = me.active = true; M.me = me;
      var gh = mkPlayer({ kind: 'ghost', id: 'ghost', name: g.name || '好友', skin: 'ghost', ghost: g }, tr1, 1); gh.active = true;
      M.players.push(me, gh); M.rival = gh; spawn(me); spawn(gh);
      setTheme(tr0.theme, true);
    }
    function setupRace() {
      var c = M.cfg, tr0 = addTrack(E.track({ seed: M.seed, mode: 'race', theme: c.theme, lane: 0 })), tr1 = addTrack(E.track({ seed: M.seed, mode: 'race', theme: c.theme, lane: 1 }));
      S.setViews(2); M.goal = tr0.count;
      var me = mkPlayer(Object.assign({}, c.me, { key: 'p1' }), tr0, 0); me.loud = me.focus = me.active = true; M.me = me;
      var op = mkPlayer(Object.assign({}, c.rival, { key: 'p2' }), tr1, 1); op.active = true; op.loud = op.focus = op.kind === 'local';
      op.press = op.persona === 'tsundere';
      M.players.push(me, op); M.rival = op; spawn(me); spawn(op);
      if (op.kind === 'ai' && c.rivalTalks) M.comp = op;
      setTheme(tr0.theme, true);
    }
    function setupParty() { M.order = (M.cfg.players || []).slice(); M.results = []; M.cur = -1; S.setViews(1); nextTurn(); }
    function nextTurn() {
      M.cur++;
      if (M.cur >= M.order.length) { endMatch({}); return; }
      M.players.forEach(function (P) { if (P.R) P.R.remove(); P.R = null; });
      S.clearTracks(); S.clearFx(); M.q = []; M.tracks = [];
      var tr = addTrack(E.track({ seed: M.seed, mode: 'party', theme: M.cfg.theme }));
      var P = mkPlayer(M.order[M.cur], tr, 0); P.loud = true; P.focus = isHuman(P); P.active = true;
      M.players = [P]; M.me = P; spawn(P);
      M.t = 0; M.frozen = true; M.speed = 1; M.turnDone = false; S.setViews(1); setTheme(tr.theme, true);
      hook('turn', { kind: 'party', i: M.cur, n: M.order.length, who: pub(P), human: isHuman(P) });
      hud(true);
    }
    function setupRelay() {
      var c = M.cfg, tr = addTrack(E.track({ seed: M.seed, mode: 'relay', theme: c.theme }));
      S.setViews(1);
      var shared = E.runner({ id: 'team', name: '隊伍' });
      M.team = (c.players || []).map(function (o) { var P = mkPlayer(o, tr, 0); P.run = shared; P.loud = true; P.focus = isHuman(P); P.contrib = { score: 0, perfects: 0, jumps: 0 }; return P; });
      M.players = M.team.slice(); M.per = clamp(c.per || 3, 1, 10); M.cur = 0; M.count = 0; M.humans = M.team.filter(isHuman).length;
      var P = M.team[0]; P.active = true; M.me = P; spawn(P);
      setTheme(tr.theme, true);
      hook('turn', { kind: 'relay', i: 0, n: M.team.length, who: pub(P), human: isHuman(P), first: true, humans: M.humans });
    }
    function passBaton() {
      var old = M.team[M.cur], run = old.run, R = old.R;
      old.active = false; old.R = null; old.st = 'wait';
      M.cur = (M.cur + 1) % M.team.length;
      var P = M.team[M.cur]; P.active = true; P.st = 'wait'; P.shown = old.shown; M.me = P;
      if (R) R.remove();
      spawn(P, run.idx, run.rel);
      var w = E.where(P.tr, run, M.t); S.fx.land(w.x, w.y, w.z, S.themeId, true);
      M.frozen = true;
      hook('turn', { kind: 'relay', i: M.cur, n: M.team.length, who: pub(P), human: isHuman(P), humans: M.humans });
    }
    function setupCoop() {
      var c = M.cfg, spec = E.coopSpec(c.coop || 1), tr = addTrack(E.track({ coop: spec, mode: 'coop' }));
      M.spec = spec; S.setViews(1);
      var a = mkPlayer(Object.assign({}, c.me, { key: 'p1' }), tr, 0), b = mkPlayer(Object.assign({}, c.partner, { key: 'p2' }), tr, 0);
      a.loud = b.loud = true; a.focus = true; b.focus = b.kind === 'local';
      M.players = [a, b]; M.me = a; spawn(a); spawn(b);
      M.hearts = spec.hearts; M.cur = 0; a.active = true;
      if (b.kind === 'ai') M.comp = b;
      setTheme(tr.theme, true);
      coopOffsets();
    }

    /** 倒數完、按下開始、交棒後：時鐘開始走 */
    function go() {
      if (!M || M.over) return;
      M.frozen = false;
      M.players.forEach(function (P) { if (P.active && P.st === 'wait') P.st = 'ready'; });
      if (!M.started) { M.started = true; M.idleAt = M.t; companion('start'); hook('started'); }
      hud(true);
    }

    // ───────── 主題 ─────────
    function setTheme(th, quiet) {
      if (!th) return;
      M.themes[th] = 1;
      if (S.themeId === th && !quiet) return;
      if (S.themeId !== th) S.setTheme(th);
      if (!M.attract) hook('theme', th, !!quiet);
    }
    function themeOwner() { return M.me; }

    // ───────── 蓄力、放開 ─────────
    function humanFor(slot) {
      if (!M) return null;
      if (M.kind === 'race' && M.rival && M.rival.kind === 'local') return slot === 1 ? M.rival : M.me;
      if (M.kind === 'party' || M.kind === 'relay') return isHuman(M.me) ? M.me : null;
      if (M.kind === 'coop') { var P = M.players[M.cur]; return isHuman(P) ? P : null; }
      return M.me && isHuman(M.me) ? M.me : null;
    }
    function press(slot, down) {
      if (!M || M.over || M.paused || M.attract) return false;
      if (M.frozen) { if (down) hook('tapFrozen'); return false; }
      var P = humanFor(slot || 0); if (!P || !P.active || P.done) return false;
      if (down) {
        if (P.st !== 'ready' || !P.run.alive || M.timeUp) return false;
        P.st = 'charge'; P.preview = null; P.c0 = M.t; M.idleAt = M.t;
        P.guideOn = !!(M.cfg.guide && M.mode === 'casual') || P.guideNext || (P.skill === 'guard' && P.run.jumps < 3) || (P.skill === 'calc' && P.run.jumps > 0 && P.run.jumps % 10 === 0);
        if (P.guideOn && (P.skill === 'calc' || P.skill === 'guard') && M.mode !== 'casual' && (P.guideNext || P.run.jumps === 0 || P.skill === 'calc')) companion('skill', { skill: P.skill });
        P.guideNext = false;
        return true;
      }
      if (P.st === 'charge') { release(P, E.powerOf(M.t - P.c0)); return true; }
      return false;
    }
    function resetCharge(P) {
      if (!P || P.st !== 'charge' || !isHuman(P)) return;
      if (P.guideOn && M.mode !== 'casual') P.guideNext = true;
      P.st = 'ready'; P.guideOn = false; P.preview = null;
      if (P.R) P.R.setCharge(0);
    }
    // 系統手勢、失焦或失去 pointer capture 不等於放開起跳。分屏時只取消對應玩家。
    function cancelPress(slot) {
      if (!M || M.over || M.attract) return;
      resetCharge(humanFor(slot));
      S.guide(false);
      if (!M.players.some(function (x) { return x.st === 'charge' && isHuman(x); })) {
        if (env.chargeStop) env.chargeStop();
        M.humming = false;
      }
    }
    function cancelCharges() {
      if (!M) return;
      M.players.forEach(resetCharge);
      if (env.chargeStop) env.chargeStop(); M.humming = false; S.guide(false);
    }
    function release(P, p, t0) {
      if (P.st !== 'charge') return;
      t0 = t0 == null ? M.t : t0;
      if (P.R) P.R.setCharge(0);
      stayCheck(P, t0);
      P.pre = P.run.score;
      var r = E.jump(P.tr, P.run, p, t0);
      if (r.kind === 'edge' && P.lucky > 0 && P.rnd() < 0.5 && E.rescue(P.tr, P.run, r)) { P.lucky--; P.altered = true; companion('skill', { skill: 'lucky' }); }
      if (isHuman(P)) P.jumps.push({ T: Math.round(r.t0 * 100), P: Math.round(r.p * 1000) });
      skillPoints(P, r);
      P.last = r; P.st = 'air'; P.plan = null; P.endT = E.endOf(r);
      if (P.guideOn) { P.guideOn = false; S.guide(false); }
      P.R.play(r);
      sfx(P, 'jump', { p: r.p });
      var link = r, last = r;
      while (link) { (function (L) { at(L.t1, function () { touch(P, L, r); }); })(link); last = link; link = link.chain; }
      if (last.kind === 'fall') at(Math.max(last.t0 + 0.05, last.t1 - 0.36), function () { sfx(P, 'fall'); });
      at(P.endT, function () { settle(P, r); });
      if (!M.attract) hook('jump', pub(P), { kind: last.kind, p: r.p });
    }
    /** 夥伴技能的加分（另外記，挑戰碼只記規則算出來的分數） */
    function skillPoints(P, r) {
      if (!P.skill || !M.rules.score || r.kind !== 'land') return;
      var extra = 0;
      if (P.skill === 'proud') {
        if (P.proudLeft > 0) { extra += r.points; P.proudLeft--; }
        else if (r.perfect && r.combo > 0 && r.combo % 3 === 0) { P.proudLeft = 5; companion('skill', { skill: 'proud' }); }
      }
      if (P.skill === 'rhythm' && r.perfect && r.combo >= 2) { extra += r.combo - 1; if (r.combo === 2) companion('skill', { skill: 'rhythm' }); }
      if (extra) { P.skillPts += extra; r.extra = extra; }
    }
    /** 音樂盒：站滿 2 秒＋10（放開前也會先結算一次，跟挑戰碼重播一致） */
    function stayCheck(P, t) {
      if (P.kind === 'follow' || !P.run.alive || P.st === 'air' || P.st === 'down') return;
      var p = E.plat(P.tr, P.run.idx); if (!p || p.special !== 'music' || P.run.music || t - P.run.landT < 2) return;
      var pts = E.stayBonus(P.tr, P.run, t); if (!pts) return;
      if (P === M.me) M.stats.musics++;
      P.shown = P.run.score + P.skillPts;
      var w = E.where(P.tr, P.run, t);
      pop(P, w, w.y, pts > 0 ? '音樂盒 +10' : '音樂盒', 'bonus');
      sfx(P, 'bonus');
      if (P === M.me) companion('music', null, 0.5);
    }

    // ───────── 落地、結算 ─────────
    function touch(P, L, r0) {
      var tr = P.tr, chain = L !== r0, main = P === M.me;
      if (L.kind === 'land' || L.kind === 'stay') {
        var pt = L.to, y = L.top1, pl = E.plat(tr, L.idx) || {}, th = pl.theme || S.themeId;
        if (L.kind === 'stay') { sfx(P, 'stay'); pop(P, pt, y, L.rescued ? '晃回來了' : '太近了', 'miss'); haptic(P, 6); return; }
        sfx(P, 'land', { theme: th, soft: !P.loud });
        S.fx.land(pt.x, y, pt.z, th, !!L.perfect);
        S.reveal(tr, L.idx, 1);
        P.shown = L.score + P.skillPts;
        if (P.kind !== 'follow') {
          var pts = L.points + (chain ? 0 : (L.extra || 0));
          if (L.perfect && !chain) {
            S.fx.perfect(pt.x, y, pt.z, L.combo);
            sfx(P, 'perfect', { combo: L.combo });
            if (P.landFx && P.landFx !== 'none') S.fx.effect(P.landFx, pt.x, y, pt.z);
            pop(P, pt, y, L.combo > 1 ? 'Perfect ×' + L.combo : 'Perfect', 'perfect', M.rules.score ? '+' + pts : '');
            haptic(P, 16);
            if (main && M.comp) { if (L.combo === 3) companion('perfect'); else if (L.combo >= 5 && L.combo % 5 === 0) companion('combo', { n: L.combo }); }
          } else if (M.rules.score) { pop(P, pt, y, L.rescued ? '晃回來了 +' + pts : '+' + pts, chain ? 'bonus' : 'plus'); haptic(P, 8); }
          else haptic(P, 8);
        }
        if (L.bonus && L.bonus.chest) { S.fx.chest(pt.x, y, pt.z); sfx(P, 'chest'); pop(P, pt, y + 0.7, '寶箱！糖果 ×' + L.bonus.chest, 'bonus'); if (main) { M.stats.chests++; companion('chest', null, 0.6); } }
        if (L.special === 'rainbow' && P.kind !== 'follow') { sfx(P, 'rainbow'); pop(P, pt, y + 0.7, '彩虹 ×2', 'bonus'); }
        if (L.chain) { sfx(P, 'spring'); if (main) { M.stats.springs++; companion('spring', null, 0.3); } }
        if (L.special === 'music' && P.loud && env.musicBox) env.musicBox(th);
        if (L.goal) { S.fx.goal(pt.x, y, pt.z); sfx(P, 'win'); }
        if (P === themeOwner()) {
          var zt = L.bonus && L.bonus.portal ? L.bonus.portal : E.themeAt(tr, L.idx);
          if (L.bonus && L.bonus.portal) { S.fx.portal(pt.x, y, pt.z); sfx(P, 'portal'); M.stats.portals++; companion('portal'); }
          if (zt && zt !== S.themeId) setTheme(zt);
        }
      } else if (L.kind === 'edge' || L.kind === 'slip') {
        var ta = L.t1 + (L.slide ? 0.3 : 0);
        sfx(P, 'edge');
        at(ta + 0.3, function () { sfx(P, 'fall'); });
        at(ta + 0.66, function () { sfx(P, 'thud'); var o = P.R ? P.R.pos : L.to; S.fx.land(o.x, 0.02, o.z, S.themeId, false); haptic(P, 30); });
      } else {
        sfx(P, 'thud'); S.fx.land(L.to.x, 0.02, L.to.z, S.themeId, false); haptic(P, 30);
      }
    }
    function settle(P, r) {
      if (!M || P.st !== 'air') return;
      var last = r; while (last.chain) last = last.chain;
      if (last.kind === 'land' || last.kind === 'stay') {
        P.st = 'ready';
        if (M.kind === 'relay') relayLanded(P, r, last);
        if (last.goal) { goalReached(P, last); return; }
        checkRecord(P);
        if (M.kind === 'coop') { coopNext(); coopOffsets(); }
        if (M.kind === 'party' && M.t >= TURN_CAP) endTurn(P);
        if (M.kind === 'relay' && M.count > 0 && M.count % M.per === 0 && M.team.length > 1 && !M.over) passBaton();
      } else {
        P.st = 'down'; P.downT = M.t;
        fallen(P);
      }
      hud();
    }
    function checkRecord(P) {
      if (P !== M.me || M.recorded || !M.rules.score || M.kind !== 'solo') return;
      var best = +M.cfg.best || 0;
      if (best > 0 && P.shown > best) { M.recorded = true; companion('record'); hook('record', P.shown); sfx(P, 'unlock'); }
    }
    function fallen(P) {
      var rule = M.rules.fall;
      if (M.attract) return;   // 主畫面的示範：frame() 會換一條新路線重來
      if (P.kind === 'ghost') { P.done = true; hook('ghostDown', pub(P), P.shown); return; }
      if (M.kind === 'relay') { companion('teamLose'); at(M.t + 1.1, function () { endMatch({ reason: 'fall' }); }); return; }
      if (rule === 'end' || rule === 'fail') {
        if (P.cheer > 0) { P.cheer--; P.altered = true; companion('skill', { skill: 'cheer' }); at(M.t + 0.8, function () { revive(P); }); return; }
        if (P === M.me) companion('fall');
        at(M.t + 1.15, function () { endMatch({ reason: 'fall', fail: rule === 'fail' }); });
        return;
      }
      if (rule === 'respawn') { if (P === M.me) companion('fall', null, 0.45); at(M.t + 0.6, function () { revive(P); }); return; }
      if (rule === 'next') { at(M.t + 1.0, function () { endTurn(P); }); return; }
      if (rule === 'heart') {
        M.hearts--; hook('hearts', M.hearts);
        if (M.hearts <= 0) { companion('teamLose'); at(M.t + 1.15, function () { endMatch({ reason: 'hearts', fail: true }); }); return; }
        companion('fall', null, 0.5);
        at(M.t + 0.6, function () { revive(P); coopNext(); });
      }
    }
    function revive(P) {
      if (!M || M.over || !P.R) return;
      E.respawn(P.tr, P.run, M.t); P.R.respawn(P.run.idx, M.t); P.st = 'wait';
      sfx(P, 'respawn'); if (P.skill === 'guard') P.guideNext = true;
      at(M.t + 0.45, function () { if (P.st === 'wait') P.st = 'ready'; coopOffsets(); });
    }
    function goalReached(P, last) {
      P.done = true; P.finishT = last.t1; P.st = 'done';
      if (M.kind === 'race') {
        if (!M.winner) { M.winner = P; hook('finish', pub(P)); at(M.t + 1.5, function () { endMatch({ reason: 'goal' }); }); }
        return;
      }
      if (M.kind === 'coop') {
        if (M.players.every(function (x) { return x.done; })) { companion('teamWin'); at(M.t + 1.3, function () { endMatch({ clear: true }); }); }
        else { coopNext(); coopOffsets(); }
        return;
      }
      if (P === M.me) companion('goal');
      at(M.t + 1.3, function () { endMatch({ clear: true }); });
    }
    function relayLanded(P, r, last) {
      M.count++;
      P.contrib.score += P.run.score - P.pre; P.contrib.jumps++; if (r.perfect) P.contrib.perfects++;
      void last;
    }
    function endTurn(P) {
      if (!M || M.turnDone) return;
      M.turnDone = true; cancelCharges();
      M.results.push({ who: pub(P), score: P.run.score, perfects: P.run.perfects, jumps: P.run.jumps, maxCombo: P.run.maxCombo, idx: P.run.idx });
      hook('turnEnd', { who: pub(P), score: P.run.score, i: M.cur, n: M.order.length });
      M.speed = 1;
      at(M.t + 1.4, nextTurn);
    }
    /** 派對裡 AI 的回合不看了：照樣逐跳算完（不播動畫） */
    function skipTurn() {
      if (!M || M.kind !== 'party' || M.turnDone) return;
      var P = M.me; if (!P || P.kind !== 'ai') return;
      var tr = P.tr, run = P.run, t = Math.max(M.t, P.st === 'air' ? P.endT : M.t), guard = 0;
      while (run.alive && t < TURN_CAP && guard++ < 400) {
        var pl = E.aiPlan(tr, run, t, P.prof, P.rnd), t0 = E.qt(t + pl.wait + pl.hold);
        if (E.plat(tr, run.idx).special === 'music' && !run.music && t0 - run.landT >= 2) E.stayBonus(tr, run, t0);
        var r = E.jump(tr, run, pl.p, t0); t = E.endOf(r);
      }
      P.shown = run.score; M.q = []; P.st = 'done';
      endTurn(P);
    }
    function coopNext() {
      if (M.kind !== 'coop' || M.over) return;
      var a = M.players[M.cur], b = M.players[1 - M.cur];
      var nx = !b.done ? b : a; if (nx.done) return;
      a.active = false; nx.active = true; nx.plan = null; M.cur = M.players.indexOf(nx);
      if (nx.st === 'wait' && nx.run.alive) nx.st = 'ready';
      hook('turn', { kind: 'coop', i: M.cur, n: 2, who: pub(nx), human: isHuman(nx), quick: true });
    }
    function coopOffsets() {
      if (!M || M.kind !== 'coop') return;
      var a = M.players[0], b = M.players[1]; if (!a.R || !b.R) return;
      var same = a.run.idx === b.run.idx && a.st !== 'air' && b.st !== 'air';
      a.R.setOffset(same ? -RIGHT.x * 0.6 : 0, same ? -RIGHT.z * 0.6 : 0);
      b.R.setOffset(same ? RIGHT.x * 0.6 : 0, same ? RIGHT.z * 0.6 : 0);
    }

    // ───────── 每一幀：AI、幽靈、夥伴 ─────────
    function aiTick(P) {
      if (P.st === 'ready') {
        if (!P.plan) {
          var press2 = !!P.press && M.kind === 'race' && M.me && M.me.run.idx > P.run.idx + 1;
          var pl = E.aiPlan(P.tr, P.run, M.t, P.prof, P.rnd, { press: press2 });
          P.plan = { c0: M.t + pl.wait, t0: M.t + pl.wait + pl.hold, p: pl.p };
        }
        if (M.t >= P.plan.c0) { P.st = 'charge'; P.c0 = P.plan.c0; }
      }
      if (P.st === 'charge' && P.plan && M.t >= P.plan.t0) release(P, P.plan.p, P.plan.t0);
    }
    function ghostTick(P) {
      var js = (P.ghost && P.ghost.jumps) || [];
      if (P.st === 'ready') {
        if (P.gi >= js.length) { if (!P.done) { P.done = true; hook('ghostDown', pub(P), P.shown); } return; }
        var j = js[P.gi], T0 = j.T / 100, hold = E.holdOf(j.P / 1000);
        if (M.t >= T0 - hold) { P.st = 'charge'; P.c0 = T0 - hold; P.plan = { t0: T0, p: j.P / 1000 }; }
      }
      if (P.st === 'charge' && P.plan && M.t >= P.plan.t0) { P.gi++; release(P, P.plan.p, P.plan.t0); }
    }
    function followTick(P) {
      var me = M.me; if (P.st !== 'ready' || !me || M.t < P.nextAt) return;
      if (P.run.idx >= me.run.idx - 1 || (me.st === 'air' && P.run.idx >= me.run.idx - 2)) return;
      var tr = P.tr, cur = E.plat(tr, P.run.idx), tgt = E.plat(tr, P.run.idx + 1); if (!tgt) return;
      var from = E.where(tr, P.run, M.t), L = Math.hypot(tgt.x - from.x, tgt.z - from.z) || 1, p = clamp(L / E.D_MAX, 0.08, 1);
      var t0 = M.t, dur = E.flight(p), t1 = t0 + dur, ps = E.pose(tgt, t1), L2 = Math.hypot(ps.x - from.x, ps.z - from.z) || 1;
      var r = { kind: 'land', p: p, t0: t0, t1: t1, dur: dur, from: from, to: { x: ps.x, z: ps.z, y: tgt.h }, dir: { x: (ps.x - from.x) / L2, z: (ps.z - from.z) / L2 }, top0: cur.h, top1: tgt.h, idx: P.run.idx + 1, rel: { x: 0, z: 0 }, perfect: true, special: tgt.special, points: 0, combo: 0, score: 0 };
      P.run.idx = r.idx; P.run.rel = r.rel; P.run.landT = t1;
      P.R.play(r); P.st = 'air'; P.last = r; P.endT = t1 + 0.02;
      at(t1, function () { S.fx.land(ps.x, tgt.h, ps.z, tgt.theme, false); });
      at(P.endT, function () { if (P.st === 'air') { P.st = 'ready'; P.nextAt = M.t + 0.18; } });
    }
    function updPlayers(dt) {
      var hum = 0;
      M.players.forEach(function (P) {
        if (!P.R) return;
        if (!M.frozen && P.active && !P.done && !M.over) {
          if (P.kind === 'ai') aiTick(P);
          else if (P.kind === 'ghost') ghostTick(P);
          else if (P.kind === 'follow') followTick(P);
        }
        if (P.st === 'charge') {
          var k = clamp((M.t - P.c0) / E.T_FULL, 0, 1);
          P.R.setCharge(k);
          if (P.loud && isHuman(P)) hum = Math.max(hum, k + 0.001);
          var nx = E.plat(P.tr, P.run.idx + 1);
          if (nx && nx.special === 'hidden') S.reveal(P.tr, P.run.idx + 1, 0.12 + 0.88 * Math.min(1, k * 1.4));
          if (P.guideOn) {
            var pr = E.predict(P.tr, P.run, E.powerOf(M.t - P.c0), M.t), pt = pr.slide || pr.edge || pr.to;
            P.preview = pr;
            S.guide(true, pt.x, pr.kind === 'fall' ? 0 : pr.top1, pt.z, pr.kind === 'land');
          }
        }
        if ((P.st === 'ready' || P.st === 'charge') && !M.frozen) {
          stayCheck(P, M.t);
          var here = E.plat(P.tr, P.run.idx);
          if (here && here.special === 'music' && !P.run.music && P.kind !== 'follow' && M.t - P.noteT > 0.45) { P.noteT = M.t; var w = E.where(P.tr, P.run, M.t); S.fx.music(w.x, w.y, w.z); }
        }
        if (P.st === 'air' && P.trail && P.trail !== 'none') S.fx.trail(P.trail, P.R.pos.x, P.R.pos.y, P.R.pos.z);
        if (P.st === 'down' && M.t - P.downT < 1.3 && M.t - P.downT > 0.35) S.fx.dizzy(P.R.pos.x, 0.25, P.R.pos.z);
      });
      if (env.charge) {
        if (hum > 0) { env.charge(hum); M.humming = true; }
        else if (M.humming) { M.humming = false; if (env.chargeStop) env.chargeStop(); }
      }
      void dt;
    }
    function modeTick() {
      if (M.frozen || M.over) return;
      if (M.mode === 'timed') {
        var left = (M.rules.time || 60) - M.t, sec = Math.ceil(left);
        if (sec <= 5 && sec >= 1 && sec !== M.lastBeep) { M.lastBeep = sec; if (env.sfx) env.sfx('beep'); }
        if (left <= 0 && !M.timeUp) { M.timeUp = true; cancelCharges(); hook('timeUp'); }
        if (M.timeUp && M.players.every(function (P) { return P.st !== 'air' && P.st !== 'charge'; })) endMatch({ reason: 'time' });
      }
      if (M.kind === 'party' && !M.turnDone && M.t >= TURN_CAP && M.me && M.me.st !== 'air') { cancelCharges(); endTurn(M.me); }
      if (M.comp && M.me && isHuman(M.me) && M.me.st === 'ready' && M.t - M.idleAt > 14) { M.idleAt = M.t + 16; companion('idle'); }
    }

    // ───────── 相機、平台 ─────────
    function camFor(P, vi) {
      var tr = P.tr, run = P.run, a, b;
      if (P.st === 'air' && P.last) {
        var l = P.last; while (l.chain) l = l.chain;
        a = l.kind === 'land' || l.kind === 'stay' ? (l.slide && l.kind === 'land' ? l.slide : l.to) : E.where(tr, run, M.t);
        var bi = (l.kind === 'land' ? l.idx : run.idx) + 1, nb = E.plat(tr, bi); b = nb ? { x: nb.x, z: nb.z } : a;
      } else {
        a = E.where(tr, run, M.t);
        var nx = E.plat(tr, run.idx + 1); b = nx ? { x: nx.x, z: nx.z } : a;
      }
      S.look(vi, a.x, a.z, b.x, b.z, M.attract ? 2.3 : 1.75);   // 主畫面的示範拉遠一點，看得到更多平台
    }
    function camPair() {
      var A = M.players[0], B = M.players[1];
      var lo = A.run.idx <= B.run.idx ? A : B, hi = lo === A ? B : A;
      var a = E.where(lo.tr, lo.run, M.t), nx = E.plat(hi.tr, hi.run.idx + 1) || E.plat(hi.tr, hi.run.idx);
      S.look(0, a.x, a.z, nx.x, nx.z, 1.5);
    }
    function cams() {
      if (M.kind === 'coop') { camPair(); return; }
      if (M.me && M.me.R) camFor(M.me, 0);
      if (S.views === 2 && M.rival && M.rival.R) camFor(M.rival, 1);
    }
    function syncAll() {
      M.tracks.forEach(function (tr) {
        var lo = 1e9, hi = -1;
        M.players.forEach(function (P) { if (P.tr === tr && P.R) { lo = Math.min(lo, P.run.idx); hi = Math.max(hi, P.run.idx); } });
        if (hi < 0) return;
        var key = lo + ':' + hi; if (tr._sk === key) return; tr._sk = key;
        S.sync(tr, Math.max(0, lo - 2), hi + 2);
      });
    }

    // ───────── 夥伴、跳出來的字、分數 ─────────
    function companion(ev, data, chance) {
      if (!M || M.attract || !M.comp) return;
      if (chance != null && Math.random() > chance) return;
      if (M.comp.R && /perfect|combo|record|goal|teamWin|rivalWin|skill/.test(ev)) M.comp.R.qv -= 4;
      hook('comp', ev, Object.assign({ who: pub(M.comp) }, data || {}));
    }
    function pop(P, pt, y, text, cls, sub) {
      if (!M || M.attract || !P.R || P.kind === 'follow') return;
      var s = S.project(pt.x, y + 1.3, pt.z, P.view);
      hook('pop', { x: s.x, y: s.y, text: text, cls: cls || 'plus', sub: sub || '', view: P.view, mine: !!P.focus });
    }
    function hudState() {
      var me = M.me, st = { kind: M.kind, mode: M.mode, frozen: M.frozen, over: M.over, paused: M.paused };
      if (me) { st.score = Math.round(me.shown); st.combo = me.run.combo; st.who = pub(me); }
      if (M.mode === 'timed') st.left = Math.max(0, Math.ceil(((M.rules.time || 60) - M.t) * 10) / 10);
      if (M.kind === 'coop') { st.hearts = M.hearts; st.max = M.spec.hearts; st.score = Math.round(M.players[0].shown + M.players[1].shown); st.cur = M.cur; st.who = pub(M.players[M.cur]); st.prog = M.players.map(function (P) { return { name: P.name, idx: P.run.idx, done: P.done }; }); st.count = M.spec.count; }
      if (M.kind === 'race') st.race = M.players.map(function (P) { return { name: P.name, idx: P.run.idx, goal: M.goal, done: P.done, me: P === M.me, kind: P.kind }; });
      if (M.kind === 'ghost') st.ghost = { name: M.rival.name, score: Math.round(M.rival.shown), target: M.cfg.ghost.score, done: M.rival.done };
      if (M.kind === 'party') st.party = { i: M.cur, n: M.order.length, left: Math.max(0, Math.ceil(TURN_CAP - M.t)), ai: me && me.kind === 'ai', speed: M.speed };
      if (M.kind === 'relay') st.relay = { i: M.cur, n: M.team.length, per: M.per, done: M.count % M.per, idx: me.run.idx };
      if (M.cfg.level && me) st.level = { n: M.cfg.level, idx: me.run.idx, count: me.tr.count };
      return st;
    }
    function hud(force) {
      if (!M || M.attract) return;
      var st = hudState(), sig = JSON.stringify(st);
      if (force || sig !== M.sig) { M.sig = sig; hook('hud', st); }
    }

    // ───────── 結束 ─────────
    function makeCode(me) {
      if ((M.mode !== 'classic' && M.mode !== 'dream') || me.altered || !me.jumps.length || M.kind === 'attract') return null;
      try {
        var code = E.encodeGhost({ mode: M.mode, theme: me.tr.theme, seed: M.seed, score: me.run.score, name: me.name, jumps: me.jumps });
        var g = E.decodeGhost(code); if (!g || !E.replay(g).ok) return null;
        return code;
      } catch (e) { return null; }
    }
    function result(x) {
      var me = M.me, c = M.cfg, run = me ? me.run : E.runner();
      var res = {
        mode: M.mode, kind: M.kind, theme: me ? me.tr.theme : c.theme, seed: M.seed, dur: Math.round(M.t * 10) / 10, level: c.level || 0, coop: c.coop || 0,
        score: me ? Math.round(me.shown) : 0, base: run.score, jumps: run.jumps, perfects: run.perfects, maxCombo: run.maxCombo, longest: Math.round((run.longest || 0) * 10) / 10,
        chests: M.stats.chests, candy: run.candy || 0, falls: run.falls, stats: M.stats, themes: Object.keys(M.themes),
        fail: !!x.fail, clear: !!x.clear, reason: x.reason || '', comp: M.comp ? pub(M.comp) : null, skill: me ? me.skill : '', altered: me ? me.altered : false
      };
      if (M.kind === 'solo') {
        if (c.level) { res.count = me.tr.count; res.idx = run.idx; if (x.clear) res.stars = E.levelSpec(c.level).stars(me.tr.count, run.perfects); }
        res.code = makeCode(me);
      } else if (M.kind === 'ghost') {
        res.ghost = { name: M.rival.name, score: M.cfg.ghost.score, reached: Math.round(M.rival.shown) };
        res.win = run.score > M.cfg.ghost.score; res.code = makeCode(me); res.score = run.score;
      } else if (M.kind === 'race') {
        res.win = M.winner === me; res.rival = pub(M.rival);
        res.ranking = M.players.map(function (P) { return { who: pub(P), idx: P.run.idx, score: P.run.score, perfects: P.run.perfects, jumps: P.run.jumps, falls: P.run.falls, time: P.done ? Math.round(P.finishT * 10) / 10 : null, win: P === M.winner }; });
      } else if (M.kind === 'party') {
        res.ranking = M.results.slice().sort(function (a, b) { return b.score - a.score || b.perfects - a.perfects; });
        var mine = M.results.filter(function (r) { return r.who.kind === 'me'; })[0];
        if (mine) { res.score = mine.score; res.perfects = mine.perfects; res.jumps = mine.jumps; res.maxCombo = mine.maxCombo; }
        res.win = !!(res.ranking[0] && res.ranking[0].who.kind === 'me'); res.n = M.order.length;
      } else if (M.kind === 'relay') {
        res.score = run.score; res.idx = run.idx; res.per = M.per;
        res.contrib = M.team.map(function (P) { return { who: pub(P), score: P.contrib.score, perfects: P.contrib.perfects, jumps: P.contrib.jumps }; });
      } else if (M.kind === 'coop') {
        var A = M.players[0], B = M.players[1], perf = A.run.perfects + B.run.perfects, n = M.spec.count * 2;
        res.score = A.run.score + B.run.score; res.hearts = M.hearts; res.partner = pub(B); res.count = M.spec.count;
        res.perfects = perf; res.jumps = A.run.jumps + B.run.jumps; res.chests = M.stats.chests; res.candy = (A.run.candy || 0) + (B.run.candy || 0);
        if (x.clear) res.stars = perf >= Math.ceil(n * 0.5) ? 3 : perf >= Math.ceil(n * 0.25) ? 2 : 1;
        res.prog = M.players.map(function (P) { return { who: pub(P), idx: P.run.idx, perfects: P.run.perfects, done: P.done }; });
      }
      return res;
    }
    function endMatch(x) {
      if (!M || M.over) return;
      M.over = true; cancelCharges(); S.guide(false);
      var res = result(x || {});
      if (M.comp) {
        if (M.kind === 'race') companion(M.winner === M.comp ? 'rivalWin' : 'rivalLose');
        else if (M.kind === 'coop') { /* 已經說過 teamWin／teamLose */ }
        else if (M.kind === 'solo') companion('end', { score: res.score });
      }
      hud(true);
      hook('end', res);
    }
    /** 休閒模式按「結束」、或中途想看結算 */
    function finish() { if (M && !M.over && !M.attract) endMatch({ reason: 'quit' }); }

    // ───────── 每一幀 ─────────
    function frame(dt) {
      dt = clamp(dt || 0, 0, 0.1);
      if (!M) { idleT += dt; S.frame(idleT, dt); return; }
      var sdt = M.paused ? 0 : dt * M.speed;
      if (!M.paused && !M.frozen) { M.t += sdt; runQ(); }
      if (!M) { idleT += dt; S.frame(idleT, dt); return; }
      if (!M.paused) {
        updPlayers(sdt);
        modeTick();
        if (!M) { idleT += dt; S.frame(idleT, dt); return; }
        if (M.attract && M.me && M.me.st === 'down' && !M.restart) { M.restart = true; var cfg = M.cfg; at(M.t + 1.4, function () { start(Object.assign({}, cfg, { seed: 0 })); }); }
        cams(); syncAll();
      }
      S.frame(M.t, sdt);
      hud();
    }
    function pause(on) {
      if (!M || M.over) return;
      on = !!on; if (M.paused === on) return;
      if (on) cancelCharges();
      M.paused = on; hud(true);
    }
    function setSpeed(k) { if (M) { M.speed = clamp(+k || 1, 0.5, 4); hud(true); } }

    // 切換顯示模式或 iOS 回收 WebGL 時，保留時鐘、賽道、選手、分數和事件佇列。
    // 先建立替代畫面，成功後才替換選手身上的繪圖物件。
    function replaceScene(next) {
      if (!M) { S = next; return; }
      var previous = S;
      next.setViews(S.views);
      next.setTheme(S.themeId);
      M.tracks.forEach(function (tr) { next.addTrack(tr); tr._sk = ''; });
      var actors = M.players.filter(function (p) { return !!p.R; }).map(function (p) {
        var old = p.R, fresh = next.addRunner(old.o);
        fresh.stand(old.idx, old.rel);
        ['mode', 'charge', 'seq', 'drop', 'down', 'q', 'qv', 'ofs', 'ofsA'].forEach(function (k) { fresh[k] = old[k]; });
        fresh.setVisible(old.root ? old.root.visible : old.visible);
        return { player: p, actor: fresh };
      });
      S = next;
      try {
        cams(); syncAll();
        next.frame(M.t, 0);
      } catch (err) {
        M.tracks.forEach(function (tr) { tr._sk = ''; });
        S = previous; throw err;
      }
      actors.forEach(function (a) { a.player.R = a.actor; });
    }

    return {
      replaceScene: replaceScene,
      start: start, stop: stop, go: go, press: press, cancelPress: cancelPress, cancel: cancelCharges, pause: pause, frame: frame, finish: finish, skip: skipTurn, setSpeed: setSpeed,
      get match() { return M; }, get busy() { return !!(M && !M.attract && !M.over); }
    };
  }

  G.HopGame = { create: create, TURN_CAP: TURN_CAP };
})(typeof window !== 'undefined' ? window : this);
