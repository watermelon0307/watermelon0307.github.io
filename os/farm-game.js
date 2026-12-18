/* 小小田園 PIXEL FARM · 遊戲畫面（window.PixelFarm）
 *
 * Phaser 3 的場景：圖塊地圖（地面／岸邊／田 三層）、物件與人物照 y 排前後、晝夜與燈光、天氣粒子、鏡頭、輸入。
 * 這裡不改世界：每一個操作都是 PixelFarm.do(動作) → FarmSim.act(state, 我, 動作)，成功才把回來的事件畫出來（聲音、動畫、飄字）。
 * AI 居民（os/farm-ai.js）也是送同一種動作進來。之後聯機時，do() 這一個入口換成送到伺服器就好。
 * 文字與面板都在 DOM（os/farm-ui.js），這裡用事件通知它：PixelFarm.on('hud'|'toast'|'open'|'day'|'fish'|'labels'|…)
 *
 * 像素清晰：遊戲內部解析度＝畫面 CSS 尺寸 ÷ 整數倍率，canvas 用 image-rendering: pixelated 放大，全程沒有內插。
 */
(function () {
  'use strict';
  var D = window.FarmData, S = window.FarmSim, A = window.FarmArt, Sfx = window.FarmSfx, T = 32, G = D.G;
  var MIN_MS = 700;            // 現實 0.7 秒＝遊戲 1 分鐘（一天 20 小時約 14 分鐘）
  var SPEED = 4.3;             // 每秒走幾格
  var F = window.PixelFarm = { state: null, meId: null, paused: 0, game: null, scene: null, zoom: 1, stick: { x: 0, y: 0 }, fish: null, lastErr: '' };
  var handlers = {};
  F.on = function (t, fn) { (handlers[t] = handlers[t] || []).push(fn); };
  F.emit = function (t, d) { (handlers[t] || []).forEach(function (fn) { try { fn(d); } catch (e) { console.error('[小小田園] ' + t + ' 處理失敗', e); } }); };
  F.me = function () { return F.state && F.state.actors[F.meId]; };
  F.map = function () { var a = F.me(); return a ? F.state.maps[a.map] : null; };
  F.hold = function () { var a = F.me(); return a && a.inv[a.slot]; };

  /* 唯一能改世界的入口。quiet＝失敗不跳提示（例如自動重複的動作） */
  F.do = function (action, quiet, actorId) {
    if (!F.state) return { ok: false, code: 'NOWORLD', msg: '' };
    var id = actorId || F.meId, r = S.act(F.state, id, action);
    if (!r.ok) { if (id === F.meId) { F.lastErr = r.code; if (!quiet && r.msg) { F.emit('toast', { text: r.msg, bad: true }); Sfx.play('no'); } } return r; }
    if (r.ev.length) handle(r.ev, id);
    if (action.t !== 'move' && action.t !== 'face') { F.dirty = true; if (id === F.meId) F.emit('hud'); }
    return r;
  };

  // ───────── 事件 → 畫面 ─────────
  function handle(evs, actorId) {
    var sc = F.scene, mine = actorId === F.meId;
    evs.forEach(function (e) {
      var here = !e.actor || (F.state.actors[e.actor] && F.me() && F.state.actors[e.actor].map === F.me().map);
      switch (e.t) {
        case 'till': case 'untill': if (sc && here) { sc.soilAt(e.x, e.y); sc.swing(e.actor); sc.puff(e.x, e.y, 0x8a6a4a); } if (here) Sfx.play('till'); break;
        case 'water': if (sc && here) { sc.soilAt(e.x, e.y); sc.swing(e.actor); sc.puff(e.x, e.y, 0x7fc4e8); } if (here) Sfx.play('water'); break;
        case 'refill': if (here) Sfx.play('water'); if (mine) F.emit('toast', { text: '澆水壺裝滿了' }); break;
        case 'plant': case 'fert': if (sc && here) { sc.soilAt(e.x, e.y); sc.swing(e.actor); } if (here) Sfx.play('plant'); break;
        case 'clear': if (sc) sc.soilAt(e.x, e.y); Sfx.play('cut'); break;
        case 'harvest': if (sc && here) { sc.soilAt(e.x, e.y); sc.swing(e.actor); sc.pop(e.actor, e.item); } if (here) Sfx.play('harvest'); if (mine) F.emit('gain', e); break;
        case 'pick': if (sc && here) { sc.syncObjects(); sc.pop(e.actor, e.item); } if (here) Sfx.play('pick'); if (mine) F.emit('gain', e); break;
        case 'chop': if (sc && here) { sc.swing(e.actor); sc.shake(e.x, e.y); } if (here) Sfx.play('chop'); break;
        case 'crack': if (sc && here) { sc.swing(e.actor); sc.shake(e.x, e.y); } if (here) Sfx.play('crack'); break;
        case 'fell': case 'cut': case 'unplace': if (sc) sc.syncObjects(); if (e.t === 'cut') Sfx.play('cut'); break;
        case 'place': if (sc) sc.syncObjects(); Sfx.play('place'); break;
        case 'gain': if (sc && here) { sc.syncObjects(); sc.pop(e.actor, e.item); } if (mine) F.emit('gain', e); break;
        case 'lost': if (mine) F.emit('toast', { text: '背包滿了，' + D.ITEMS[e.item].name + ' 掉了 ' + e.n + ' 個', bad: true }); break;
        case 'level': if (e.actor === F.meId) { Sfx.play('level'); F.emit('toast', { text: D.SKILLS[e.skill] + '升到 Lv.' + e.lv + '！', big: true }); } break;
        case 'eat': if (here) Sfx.play('eat'); if (mine) F.emit('toast', { text: '體力 +' + e.gain }); break;
        case 'buy': case 'sold': Sfx.play('coin'); break;
        case 'ship': case 'store': Sfx.play('place'); break;
        case 'made': Sfx.play('harvest'); if (mine) F.emit('gain', { item: e.item, n: e.n, q: 0 }); break;
        case 'warp': if (e.actor === F.meId) { Sfx.play('door'); if (sc) sc.enterMap(); } break;
        case 'open': if (mine) F.emit('open', e); break;
        case 'say': if (mine) F.emit('toast', { text: '告示牌：「' + e.text + '」' }); break;
        case 'talk': if (mine) F.emit('talk', e); break;
        case 'bite': if (sc && here) sc.cast(e); if (mine) F.fish = { phase: 'wait', ev: e, until: performance.now() + e.wait }; break;
        case 'catch': if (here) Sfx.play('catch'); if (sc && here) { sc.endCast(e.actor); sc.pop(e.actor, e.fish); } if (mine) { F.emit('gain', { item: e.fish, n: 1, q: e.q }); if (e.first) F.emit('toast', { text: '第一次釣到' + D.FISH[e.fish].name + '！', big: true }); } break;
        case 'escape': if (sc && here) sc.endCast(e.actor); if (mine) { Sfx.play('escape'); F.emit('toast', { text: '魚跑掉了…' }); } break;
        case 'asleep': if (mine) F.emit('asleep'); break;
        case 'waiting': if (mine) F.emit('toast', { text: '還有 ' + e.n + ' 位玩家醒著，等大家都睡了才會到明天' }); break;
        case 'season': F.emit('toast', { text: '季節變了：' + D.SEASONS.filter(function (x) { return x.id === e.season; })[0].title, big: true }); break;
        case 'crow': F.emit('toast', { text: '烏鴉吃掉了 ' + e.n + ' 株作物…放個稻草人吧', bad: true }); break;
        case 'day': F.fish = null; if (sc) sc.enterMap(); Sfx.play('morning'); Sfx.season(D.SEASONS.map(function (x) { return x.id; }).indexOf(S.season(F.state))); F.save(true); F.emit('day', e); break;
      }
    });
  }

  F.save = function (backup) { if (!F.state) return false; var ok = window.FarmStore.save(F.state, { backup: !!backup }); F.dirty = !ok; if (!ok) F.emit('toast', { text: '存檔失敗：這台裝置的儲存空間滿了', bad: true }); return ok; };

  // ───────── 縮放（整數倍率） ─────────
  function fit() {
    var el = document.getElementById('farm-stage'); if (!el) return { w: 390, h: 700, z: 1 };
    var w = Math.max(240, el.clientWidth), h = Math.max(240, el.clientHeight), z = Math.max(1, Math.min(3, Math.floor(w / 420), Math.max(1, Math.floor(h / 300))));
    return { w: Math.ceil(w / z), h: Math.ceil(h / z), z: z };
  }
  F.resize = function () { if (!F.game) return; var f = fit(); F.zoom = f.z; F.game.scale.setZoom(f.z); F.game.scale.resize(f.w, f.h); if (F.scene) F.scene.onResize(); };

  // ───────── 材質 ─────────
  function tex(scene, key, make) { if (!scene.textures.exists(key)) { var c = make(); if (c) scene.textures.addCanvas(key, c); } return key; }
  var anchors = {};
  function objTex(scene, key, season, night) {
    var nk = night && /^(house|shop_seed|shop_tackle|lantern|lamp)$/.test(key) ? key + '.night' : key, tk = 'o-' + nk + '-' + season;
    if (!scene.textures.exists(tk)) { var o = A.object(nk, season); scene.textures.addCanvas(tk, o.canvas); anchors[tk] = [o.ax, o.ay, o.canvas.width, o.canvas.height]; }
    return tk;
  }
  function charTex(scene, actor) {
    var key = 'ch-' + JSON.stringify(actor.look);
    if (!scene.textures.exists(key)) { var c = A.character(actor.look), t = scene.textures.addCanvas(key, c); for (var r = 0; r < 8; r++) for (var col = 0; col < 9; col++) t.add(r * 9 + col, 0, col * 48, r * 64, 48, 64); }
    return key;
  }
  function iconTex(scene, id) { return tex(scene, 'i-' + id, function () { return A.icon(id); }); }

  // ───────── 場景 ─────────
  function World() { Phaser.Scene.call(this, { key: 'World' }); }
  World.prototype = Object.create(Phaser.Scene.prototype); World.prototype.constructor = World;

  World.prototype.create = function () {
    F.scene = this; this.views = {}; this.objs = {}; this.crops = {}; this.parts = []; this.lights = []; this.casts = {}; this.waterT = 0; this.waterF = 0; this.acc = 0; this.useT = 0; this.warpT = 0; this.labelT = 0; this.night = false;
    var fx = this; ['shadow', 'rain', 'snow', 'petal', 'leaf', 'firefly', 'bobber', 'light', 'drop', 'zzz', 'note', 'heart'].forEach(function (k) { tex(fx, 'fx-' + k, function () { return A.fx(k); }); });
    this.cursor = null; this.dark = this.add.rectangle(0, 0, 10, 10, 0x1a2148, 1).setOrigin(0).setScrollFactor(0).setDepth(90000).setAlpha(0);
    this.input.on('pointerdown', this.onPointer, this);
    this.cameras.main.setRoundPixels(true);
    if (F.state) this.enterMap();
    F.emit('ready');
  };

  World.prototype.onResize = function () { this.dark.setSize(this.scale.width + 4, this.scale.height + 4); this.setCamera(); this.makeParticles(); };

  /* 換地圖、換日、換季：整張重畫 */
  World.prototype.enterMap = function () {
    var me = F.me(); if (!me) return; var s = F.state, m = s.maps[me.map], season = S.season(s), self = this, k;
    if (this.tm) { this.tm.destroy(); this.tm = null; }
    for (k in this.objs) this.objs[k].destroy(); for (k in this.crops) this.crops[k].destroy(); for (k in this.views) this.killView(k);
    this.objs = {}; this.crops = {}; this.views = {}; this.lights.forEach(function (l) { l.destroy(); }); this.lights = []; for (k in this.casts) this.casts[k].destroy(); this.casts = {};
    this.mapKey = me.map; this.season = season; this.night = isNight(s) ; this.indoor = !!m.indoor;
    var ts = A.tileset(season), tk = 'ts-' + season; tex(this, tk, function () { return ts.canvas; }); this.ti = ts.index;
    if (!this.cursor) { var cc = document.createElement('canvas'); cc.width = 64; cc.height = 32; var cx = cc.getContext('2d'); [['cursor', 0], ['cursor.bad', 32]].forEach(function (p) { var i = ts.index[p[0]]; if (i != null) cx.drawImage(ts.canvas, (i % ts.cols) * T, Math.floor(i / ts.cols) * T, T, T, p[1], 0, T, T); }); var ct = this.textures.addCanvas('cursor', cc); ct.add(0, 0, 0, 0, 32, 32); ct.add(1, 0, 32, 0, 32, 32); this.cursor = this.add.image(0, 0, 'cursor', 0).setOrigin(0).setDepth(2).setVisible(false); }
    this.tm = this.make.tilemap({ tileWidth: T, tileHeight: T, width: m.w, height: m.h });
    var tset = this.tm.addTilesetImage(tk, tk, T, T, 0, 0);
    this.lGround = this.tm.createBlankLayer('ground', tset).setDepth(-3); this.lEdge = this.tm.createBlankLayer('edge', tset).setDepth(-2); this.lSoil = this.tm.createBlankLayer('soil', tset).setDepth(-1);
    this.water = [];
    for (var y = 0; y < m.h; y++) for (var x = 0; x < m.w; x++) {
      var g = m.g[y * m.w + x], idx = this.groundIndex(m, x, y, g); this.lGround.putTileAt(idx, x, y);
      if (g === G.WATER || g === G.SEA) this.water.push([x, y, g]);
      var e = this.edgeIndex(m, x, y, g); if (e != null) this.lEdge.putTileAt(e, x, y);
    }
    Object.keys(m.soil).forEach(function (i) { self.soilAt(i % m.w, Math.floor(i / m.w), true); });
    this.syncObjects(); this.setCamera(); this.makeParticles(); this.syncActors(true);
    F.emit('map', { map: me.map }); F.emit('hud');
  };
  function gAt(m, x, y) { return (x < 0 || y < 0 || x >= m.w || y >= m.h) ? -1 : m.g[y * m.w + x]; }
  function h2(x, y) { var n = (x * 73856093) ^ (y * 19349663); n = (n ^ (n >>> 13)) * 1274126177; return (n ^ (n >>> 16)) >>> 0; }
  World.prototype.groundIndex = function (m, x, y, g) {
    var I = this.ti, r = h2(x, y), same = function (dx, dy, v) { return gAt(m, x + dx, y + dy) === v; }, n;
    switch (g) {
      case G.GRASS: n = r % 10; return I['grass.' + (n < 6 ? 0 : n < 8 ? 1 : n < 9 ? 2 : 3)];
      case G.DIRT: return I['dirt.' + (r % 2)];
      case G.SAND: return I['sand.' + (r % 2)];
      case G.PATH: return I['path.' + ((isWalk(gAt(m, x, y - 1)) ? 1 : 0) | (isWalk(gAt(m, x + 1, y)) ? 2 : 0) | (isWalk(gAt(m, x, y + 1)) ? 4 : 0) | (isWalk(gAt(m, x - 1, y)) ? 8 : 0))];
      case G.WATER: return I['water.' + this.waterF];
      case G.SEA: return I['sea.' + this.waterF];
      case G.FLOOR: return I['floor.0'];
      case G.TATAMI: return I['tatami.0'];
      case G.WALL: return I[same(0, 1, G.WALL) ? 'wall.top' : 'wall.0'];
      case G.CLIFF: return I[same(0, 1, G.CLIFF) ? 'cliff.top' : 'cliff.0'];
      case G.BRIDGE: return I[(isWet(gAt(m, x, y - 1)) || isWet(gAt(m, x, y + 1)) || isWet(gAt(m, x, y - 2)) || isWet(gAt(m, x, y + 2))) && !isWet(gAt(m, x - 1, y)) && !isWet(gAt(m, x + 1, y)) ? 'bridge.h' : 'bridge.v'];
      default: return I['void.0'];
    }
  };
  function isWalk(g) { return g === G.PATH || g === G.BRIDGE; }
  function isWet(g) { return g === G.WATER || g === G.SEA; }
  World.prototype.edgeIndex = function (m, x, y, g) {
    var mask = 0, d = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]], i, v, sand = false;
    if (g === G.WATER || g === G.SEA) {
      for (i = 0; i < 4; i++) { v = gAt(m, x + d[i][0], y + d[i][1]); if (v >= 0 && !isWet(v) && v !== G.BRIDGE) { mask |= d[i][2]; if (v === G.SAND) sand = true; } }
      return mask ? this.ti[(sand ? 'sandbank.' : 'bank.') + mask] : null;
    }
    if (g === G.DIRT) { for (i = 0; i < 4; i++) if (gAt(m, x + d[i][0], y + d[i][1]) === G.GRASS) mask |= d[i][2]; return mask ? this.ti['dirtedge.' + mask] : null; }
    return null;
  };
  /* 一格田（含四周的接邊）與上面的作物 */
  World.prototype.soilAt = function (x, y, only) {
    var m = F.map(), self = this; if (!m || this.mapKey !== F.me().map) return;
    function one(xx, yy) {
      if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h) return; var i = yy * m.w + xx, so = m.soil[i];
      if (!so) { self.lSoil.removeTileAt(xx, yy); if (self.crops[i]) { self.crops[i].destroy(); delete self.crops[i]; } return; }
      var mask = (m.soil[i - m.w] ? 1 : 0) | (xx < m.w - 1 && m.soil[i + 1] ? 2 : 0) | (m.soil[i + m.w] ? 4 : 0) | (xx > 0 && m.soil[i - 1] ? 8 : 0);
      self.lSoil.putTileAt(self.ti[(so.w ? 'soilwet.' : 'soil.') + mask], xx, yy);
      var c = so.c, sp = self.crops[i];
      if (!c) { if (sp) { sp.destroy(); delete self.crops[i]; } return; }
      var key = tex(self, 'c-' + c.id + '-' + c.st, function () { return A.crop(c.id, c.st); });
      if (!sp) sp = self.crops[i] = self.add.image((xx + 0.5) * T, (yy + 1) * T - 6, key).setOrigin(0.5, 44 / 48); else sp.setTexture(key);
      sp.setDepth((yy + 1) * T - 8); if (c.dead) sp.setTint(0x8a7355); else sp.clearTint();
    }
    one(x, y); if (!only) { one(x, y - 1); one(x + 1, y); one(x, y + 1); one(x - 1, y); }
  };
  World.prototype.syncObjects = function () {
    var m = F.map(), self = this, seen = {}; if (!m) return;
    Object.keys(m.o).forEach(function (i) {
      var o = m.o[i], def = D.OBJECTS[o.k] || {}, x = i % m.w, y = Math.floor(i / m.w), sig = o.k + (o.v != null ? '.' + o.v : '') + (o.item || '') + (self.night ? 'n' : '');
      seen[i] = 1; var sp = self.objs[i]; if (sp && sp.sig === sig) return; if (sp) sp.destroy();
      if (o.k === 'forage') { sp = self.add.image((x + 0.5) * T, (y + 0.5) * T + 6, iconTex(self, o.item)).setScale(0.75).setDepth((y + 1) * T - 12); }
      else {
        var ak = o.k === 'weed' || o.k === 'flower' ? o.k + '.' + (o.v || 0) : o.k, tk = objTex(self, ak, self.season, self.night), an = anchors[tk];
        sp = self.add.image(x * T, (y + (def.h || 1)) * T, tk).setOrigin(an[0] / an[2], an[1] / an[3]);
        sp.setDepth(/^(rug|door|exit|flower)$/.test(o.k) ? 1 : (y + (def.h || 1)) * T - 1);
      }
      sp.sig = sig; self.objs[i] = sp;
    });
    Object.keys(this.objs).forEach(function (i) { if (!seen[i]) { self.objs[i].destroy(); delete self.objs[i]; } });
    // 燈光
    this.lights.forEach(function (l) { l.destroy(); }); this.lights = [];
    if (this.night || this.indoor) Object.keys(m.o).forEach(function (i) {
      var k = m.o[i].k, x = i % m.w, y = Math.floor(i / m.w), p = k === 'house' ? [2.5, 2.6, 1.3] : k === 'shop_seed' ? [2.5, 2.8, 1.2] : k === 'shop_tackle' ? [2, 2.8, 1.2] : k === 'lantern' ? [0.5, 0.2, 0.9] : k === 'lamp' ? [0.5, 0, 1.4] : k === 'stove' ? [0.5, 0.4, 0.6] : null;
      if (!p || (self.indoor && !self.night && k !== 'stove')) return;
      self.lights.push(self.add.image((x + p[0]) * T, (y + p[1]) * T, 'fx-light').setBlendMode(Phaser.BlendModes.ADD).setScale(p[2]).setAlpha(0.55).setDepth(90001));
    });
  };
  World.prototype.setCamera = function () {
    var m = F.map(), cam = this.cameras.main; if (!m) return; var w = m.w * T, h = m.h * T, vw = this.scale.width, vh = this.scale.height;
    cam.setBackgroundColor(this.indoor ? '#1b1620' : '#2a3a2e');
    cam.setBounds(w < vw ? -(vw - w) / 2 : 0, h < vh ? -(vh - h) / 2 : 0, Math.max(w, vw), Math.max(h, vh));
    this.dark.setSize(vw + 4, vh + 4);
  };

  // ───────── 人物 ─────────
  World.prototype.killView = function (id) { var v = this.views[id]; if (!v) return; v.sp.destroy(); v.sh.destroy(); if (v.em) v.em.destroy(); delete this.views[id]; };
  World.prototype.syncActors = function (snap) {
    var s = F.state, self = this, me = F.me();
    s.order.forEach(function (id) {
      var a = s.actors[id], v = self.views[id];
      if (a.map !== me.map) { if (v) self.killView(id); return; }
      var key = charTex(self, a);
      if (!v) { v = self.views[id] = { sp: self.add.sprite(a.x * T, a.y * T, key, 0).setOrigin(0.5, 60 / 64), sh: self.add.image(a.x * T, a.y * T, 'fx-shadow').setAlpha(0.5), x: a.x, y: a.y, t: 0, swing: 0, moving: false, key: key }; }
      else if (v.key !== key) { v.sp.setTexture(key, 0); v.key = key; }
      if (snap) { v.x = a.x; v.y = a.y; }
    });
    Object.keys(this.views).forEach(function (id) { if (!s.actors[id]) self.killView(id); });
  };
  World.prototype.swing = function (id) { var v = this.views[id || F.meId]; if (v) v.swing = 260; };
  World.prototype.pop = function (id, item) {
    var v = this.views[id]; if (!v) return; var im = this.add.image(v.sp.x, v.sp.y - 58, iconTex(this, item)).setDepth(80000).setScale(0.75);
    this.tweens.add({ targets: im, y: im.y - 22, alpha: { from: 1, to: 0 }, duration: 800, ease: 'Cubic.easeOut', onComplete: function () { im.destroy(); } });
  };
  World.prototype.puff = function (x, y, color) {
    for (var i = 0; i < 5; i++) { var r = this.add.rectangle((x + 0.3 + Math.random() * 0.4) * T, (y + 0.4 + Math.random() * 0.3) * T, 3, 3, color).setDepth((y + 1) * T);
      this.tweens.add({ targets: r, y: r.y - 8 - Math.random() * 8, x: r.x + (Math.random() - 0.5) * 14, alpha: 0, duration: 360, onComplete: (function (o) { return function () { o.destroy(); }; })(r) }); }
  };
  World.prototype.shake = function (x, y) { var m = F.map(), sp = this.objs[y * m.w + x]; if (sp) { var ox = sp.x; this.tweens.add({ targets: sp, x: ox + 2, duration: 40, yoyo: true, repeat: 2, onComplete: function () { sp.x = ox; } }); } this.puff(x, y, 0xd9c7a0); };
  World.prototype.emote = function (id, kind, ms) { var v = this.views[id]; if (!v) return; if (v.em) v.em.destroy(); v.em = this.add.image(v.sp.x, v.sp.y - 62, 'fx-' + kind).setDepth(80001); v.emT = ms || 1200; };
  World.prototype.cast = function (e) {
    var v = this.views[e.actor]; if (!v) return; this.endCast(e.actor); Sfx.play('cast');
    var b = this.add.image(v.sp.x, v.sp.y - 40, 'fx-bobber').setDepth(70000), self = this; this.casts[e.actor] = b; this.swing(e.actor);
    this.tweens.add({ targets: b, x: (e.x + 0.5) * T, y: (e.y + 0.5) * T, duration: 380, ease: 'Sine.easeIn', onComplete: function () { if (b.active) { Sfx.play('plop'); self.tweens.add({ targets: b, y: b.y + 2, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } } });
  };
  World.prototype.endCast = function (id) { var b = this.casts[id]; if (b) { this.tweens.killTweensOf(b); b.destroy(); delete this.casts[id]; } };

  // ───────── 天氣粒子（螢幕座標） ─────────
  World.prototype.makeParticles = function () {
    this.parts.forEach(function (p) { p.destroy(); }); this.parts = [];
    var s = F.state; if (!s || this.indoor) { Sfx.rain(0); return; }
    var w = s.weather, se = S.season(s), kind = (w === 'rain' || w === 'storm') ? 'rain' : w === 'snow' ? 'snow' : w === 'petal' ? 'petal' : (se === 'fall' && w === 'sun') ? 'leaf' : (se === 'summer' && isNight(s)) ? 'firefly' : null;
    Sfx.rain(kind === 'rain' ? (w === 'storm' ? 1 : 0.7) : 0); this.partKind = kind; if (!kind) return;
    var n = kind === 'rain' ? (w === 'storm' ? 110 : 70) : kind === 'snow' ? 60 : kind === 'petal' ? 26 : kind === 'leaf' ? 8 : 14, W = this.scale.width, H = this.scale.height;
    for (var i = 0; i < n; i++) { var p = this.add.image(Math.random() * W, Math.random() * H, 'fx-' + kind).setScrollFactor(0).setDepth(kind === 'firefly' ? 90002 : 89000); p.vx = 0; p.vy = 0; p.ph = Math.random() * 6.28; if (kind === 'rain') p.setAlpha(0.55); this.parts.push(p); }
  };
  World.prototype.moveParticles = function (dt, time) {
    var k = this.partKind, W = this.scale.width, H = this.scale.height, d = dt / 1000; if (!k) return;
    for (var i = 0; i < this.parts.length; i++) { var p = this.parts[i];
      if (k === 'rain') { p.x -= 90 * d; p.y += 520 * d; }
      else if (k === 'snow') { p.x += Math.sin(time / 900 + p.ph) * 14 * d; p.y += (26 + (i % 5) * 6) * d; }
      else if (k === 'petal' || k === 'leaf') { p.x -= (22 + (i % 4) * 8) * d; p.y += (18 + Math.sin(time / 500 + p.ph) * 14) * d; p.rotation = Math.sin(time / 400 + p.ph) * 0.6; }
      else { p.x += Math.sin(time / 1300 + p.ph) * 10 * d; p.y += Math.cos(time / 1100 + p.ph * 2) * 8 * d; p.setAlpha(0.4 + 0.6 * Math.abs(Math.sin(time / 600 + p.ph))); }
      if (p.y > H + 8) { p.y = -8; p.x = Math.random() * (W + 60); } if (p.x < -10) p.x = W + 8; if (p.x > W + 70) p.x = -8;
    }
  };

  function isNight(s) { return s.min >= 1110 || s.min < 375; }
  function darkness(s) { var m = s.min, a = m < 420 ? 0.22 * (1 - (m - 360) / 60) : m < 1050 ? 0 : m < 1230 ? 0.55 * (m - 1050) / 180 : 0.55; if (s.weather === 'rain' || s.weather === 'fog') a = Math.max(a, 0.12); if (s.weather === 'storm') a = Math.max(a, 0.24); return Math.max(0, a); }

  // ───────── 輸入 ─────────
  var keys = {};
  F.pressUse = function (down) { F.useHeld = !!down; if (down) { F.useEdge = true; } else F.useRelease = true; };
  F.pressInteract = function () { F.interactEdge = true; };
  function onKey(e) {
    if (!F.state || F.paused) { keys = {}; return; }
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA') return;
    var down = e.type === 'keydown', k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (down && e.repeat) { if (/^(Arrow|\s)/.test(e.key)) e.preventDefault(); return; }
    keys[k] = down;
    if (k === ' ' || k === 'j') { F.pressUse(down); e.preventDefault(); }
    else if (down && (k === 'e' || k === 'k' || k === 'Enter')) F.pressInteract();
    else if (down && /^[1-8]$/.test(k)) F.do({ t: 'slot', i: +k - 1 });
    else if (down && (k === 'b' || k === 'i' || k === 'Tab')) { F.emit('open', { ui: 'bag' }); e.preventDefault(); }
    else if (down && k === 'm') F.emit('open', { ui: 'members' });
    else if (down && k === 'Escape') F.emit('open', { ui: 'menu' });
    else if (/^Arrow/.test(k)) e.preventDefault();
  }
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  window.addEventListener('blur', function () { keys = {}; F.useHeld = false; });

  World.prototype.onPointer = function (p) {
    if (F.paused || !F.state) return; Sfx.unlock();
    var a = F.me(), x = Math.floor(p.worldX / T), y = Math.floor(p.worldY / T);
    if (Math.abs(a.x - (x + 0.5)) > S.REACH || Math.abs(a.y - (y + 0.5)) > S.REACH) return;
    var dx = x + 0.5 - a.x, dy = y + 0.5 - a.y; if (Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3) { a.dir = dirOf(dx, dy); }
    this.tap = { x: x, y: y, t: performance.now() }; this.primary(x, y);
    if (!F.fish || F.fish.phase !== 'charge') return;
    F.useHeld = true; var up = function () { F.useHeld = false; if (F.fish && F.fish.phase === 'charge') F.useRelease = true; window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };
  function dirOf(dx, dy) { var ang = Math.atan2(dy, dx), o = Math.round(ang / (Math.PI / 4)); return [2, 1, 0, 7, 6, 5, 4, 3][(o + 8) % 8]; }
  F.target = function () { var a = F.me(), d = S.DIRS[a.dir]; return [Math.floor(a.x + d[0] * 0.85), Math.floor(a.y - 0.1 + d[1] * 0.85)]; };

  /* 主要動作：這一格能互動（採收、開箱…）就互動，不然用手上的東西 */
  World.prototype.primary = function (x, y) {
    var h = S.hint(F.state, F.meId, x, y), sl = F.hold();
    if (sl && sl.id === 'rod' && h.use === '拋竿' && !h.interact) { this.startCharge(); return; }
    if (h.interact) return F.do({ t: 'interact', x: x, y: y });
    if (sl) { if (!h.use) { var r = S.act(F.state, F.meId, { t: 'use', x: x, y: y }); if (!r.ok) { if (r.msg && r.code !== 'NOTHING' && r.code !== 'NOUSE' && r.code !== 'CAST') { F.emit('toast', { text: r.msg, bad: true }); Sfx.play('no'); } return r; } handle(r.ev, F.meId); F.dirty = true; F.emit('hud'); return r; } return F.do({ t: 'use', x: x, y: y }); }
    return null;
  };
  World.prototype.startCharge = function () { if (F.fish) return; F.fish = { phase: 'charge', t0: performance.now() }; F.emit('fish', F.fish); };
  function chargePower(t0) { var t = ((performance.now() - t0) / 900) % 2; return t < 1 ? t : 2 - t; }
  F.chargePower = function () { return F.fish && F.fish.phase === 'charge' ? chargePower(F.fish.t0) : 0; };
  World.prototype.releaseCharge = function () {
    var a = F.me(), f = F.fish; if (!f || f.phase !== 'charge') return; var pw = chargePower(f.t0), card = [0, 2, 2, 2, 4, 6, 6, 6][a.dir], d = S.DIRS[card], dist = 1 + Math.round(pw * 3), m = F.map(), tx = Math.floor(a.x) + d[0] * dist, ty = Math.floor(a.y - 0.1) + d[1] * dist, r = null;
    F.fish = null; a.dir = card;
    // 力道對應的那一格不是水，就往回找最近的水面（拋太大力越過池塘也算掉在池邊）
    for (var k = dist; k >= 1 && !r; k--) { var xx = Math.floor(a.x) + d[0] * k, yy = Math.floor(a.y - 0.1) + d[1] * k; if (xx >= 0 && yy >= 0 && xx < m.w && yy < m.h && S.waterKind(F.state, a.map, xx, yy)) { tx = xx; ty = yy; r = true; } }
    var res = F.do({ t: 'cast', x: tx, y: ty }); if (!res.ok) F.emit('fish', null);
  };
  /* 釣魚小遊戲結束（UI 呼叫） */
  F.reel = function (ok, perfect) { F.fish = null; F.paused = Math.max(0, F.paused - 1); return F.do({ t: 'reel', ok: !!ok, perfect: !!perfect }); };

  // ───────── 每一幀 ─────────
  World.prototype.update = function (time, dt) {
    var s = F.state; if (!s) return; var me = F.me(), self = this; dt = Math.min(dt, 100);
    if (me.map !== this.mapKey) this.enterMap();
    if (!F.paused && !document.hidden) {
      this.acc += dt; if (this.acc >= 100) { var evs = S.tick(s, this.acc / MIN_MS); this.acc = 0; if (evs.length) { handle(evs, null); F.emit('toast', { text: '太晚了，你累得睡著了…', bad: true }); } }
      if (window.FarmAI) window.FarmAI.update(s, dt, F);
      this.control(dt);
    }
    var nn = isNight(s); if (nn !== this.night) { this.night = nn; this.syncObjects(); this.makeParticles(); }
    // 水的動畫
    this.waterT += dt; if (this.waterT > 380) { this.waterT = 0; this.waterF = (this.waterF + 1) % 4; var I = this.ti; for (var i = 0; i < this.water.length; i++) { var w = this.water[i]; this.lGround.putTileAt(I[(w[2] === G.SEA ? 'sea.' : 'water.') + this.waterF], w[0], w[1]); } }
    // 人物
    this.syncActors(false);
    s.order.forEach(function (id) {
      var a = s.actors[id], v = self.views[id]; if (!v) return;
      var k = id === F.meId ? 1 : Math.min(1, dt / 90), nx = v.x + (a.x - v.x) * k, ny = v.y + (a.y - v.y) * k, moved = Math.abs(a.x - v.x) + Math.abs(a.y - v.y) > 0.004;
      v.x = nx; v.y = ny; v.moving = id === F.meId ? !!F.moving : moved; v.t += dt; if (v.swing > 0) v.swing -= dt;
      var col = v.swing > 0 ? 6 + Math.min(2, Math.floor((260 - v.swing) / 87)) : v.moving ? 2 + Math.floor(v.t / 120) % 4 : Math.floor(v.t / 500) % 2;
      v.sp.setFrame(a.dir * 9 + col); v.sp.setPosition(Math.round(nx * T), Math.round(ny * T)); v.sp.setDepth(ny * T); v.sh.setPosition(v.sp.x, v.sp.y + 1).setDepth(ny * T - 0.5);
      v.sp.setAlpha(a.asleep ? 0.55 : 1);
      if (a.asleep && !v.em) self.emote(id, 'zzz', 999999);
      if (v.em) { v.em.setPosition(v.sp.x + 10, v.sp.y - 60 + Math.sin(time / 300) * 2); v.emT -= dt; if (v.emT <= 0 || (!a.asleep && v.emT > 99999)) { v.em.destroy(); v.em = null; } }
    });
    var mv = this.views[F.meId]; if (mv) this.cameras.main.centerOn(mv.sp.x, mv.sp.y - 20);
    // 準星
    var tg = this.tap && performance.now() - this.tap.t < 500 ? [this.tap.x, this.tap.y] : F.target(), hint = S.hint(s, F.meId, tg[0], tg[1]);
    this.cursor.setVisible(!F.paused && !this.indoorHide && (!!hint.use || !!hint.interact || !!F.hold())).setPosition(tg[0] * T, tg[1] * T).setFrame(0);
    if (this.hintKey !== hint.use + '|' + hint.interact) { this.hintKey = hint.use + '|' + hint.interact; F.emit('hint', hint); }
    // 晝夜
    var da = this.indoor ? (nn ? 0.3 : 0) : darkness(s); this.dark.setAlpha(da);
    for (var li = 0; li < this.lights.length; li++) this.lights[li].setAlpha(this.indoor && !nn ? 0.25 : 0.4 + 0.5 * da + Math.sin(time / 260 + li) * 0.03);
    this.moveParticles(dt, time);
    // 名字標籤、時間（每 120ms 通知一次 DOM）
    this.labelT += dt; if (this.labelT > 120) { this.labelT = 0; var cam = this.cameras.main, list = []; s.order.forEach(function (id) { var v = self.views[id]; if (v && id !== F.meId) list.push({ id: id, name: s.actors[id].name, x: (v.sp.x - cam.scrollX) * F.zoom, y: (v.sp.y - 66 - cam.scrollY) * F.zoom, ai: s.actors[id].kind === 'ai' }); }); F.emit('labels', list); F.emit('clock'); }
    // 定時存檔
    this.saveT = (this.saveT || 0) + dt; if (this.saveT > 45000) { this.saveT = 0; if (F.dirty) F.save(false); }
  };

  World.prototype.control = function (dt) {
    var s = F.state, a = F.me(), now = performance.now(); if (a.asleep) return;
    // 釣魚中
    var f = F.fish;
    if (f) {
      if (f.phase === 'charge') { if (F.useRelease || (!F.useHeld && now - f.t0 > 150)) this.releaseCharge(); F.useEdge = F.useRelease = false; F.moving = false; return; }
      if (f.phase === 'wait') { if (now >= f.until) { f.phase = 'bite'; f.until = now + 1100; Sfx.play('bite'); this.emote(F.meId, 'note', 1100); F.emit('fish', f); } else if (F.useEdge || F.interactEdge || this.moveInput()[2]) { F.useEdge = F.interactEdge = false; F.fish = null; F.do({ t: 'reel', ok: false }, true); F.emit('fish', null); } F.useEdge = F.useRelease = false; F.moving = false; return; }
      if (f.phase === 'bite') { if (F.useEdge || F.interactEdge) { f.phase = 'game'; F.paused++; F.emit('fishgame', f.ev); } else if (now >= f.until) { F.fish = null; F.do({ t: 'reel', ok: false }, true); F.emit('fish', null); } F.useEdge = F.interactEdge = F.useRelease = false; F.moving = false; return; }
      if (f.phase === 'game') return;
    }
    // 走路
    var mi = this.moveInput(), vx = mi[0], vy = mi[1]; F.moving = false;
    if (mi[2] && this.useT <= 0) {
      var sp = SPEED * (a.energy <= 0 ? 0.6 : 1) * dt / 1000, nx = a.x + vx * sp, ny = a.y + vy * sp, ox = a.x, oy = a.y, bl = S.blockOf(s, a.map), m = F.map();
      var free = function (x, y) { var x0 = Math.floor(x - 0.28), x1 = Math.floor(x + 0.28), y0 = Math.floor(y - 0.3), y1 = Math.floor(y + 0.12); if (x0 < 0 || y0 < 0 || x1 >= m.w || y1 >= m.h) return false; return !bl[y0 * m.w + x0] && !bl[y0 * m.w + x1] && !bl[y1 * m.w + x0] && !bl[y1 * m.w + x1]; };
      var px = free(nx, oy) ? nx : ox, py = free(px, ny) ? ny : oy, dir = dirOf(vx, vy);
      if (px !== ox || py !== oy) { S.act(s, F.meId, { t: 'move', x: px, y: py, dir: dir }); F.moving = true; this.stepT = (this.stepT || 0) + dt; if (this.stepT > 300) { this.stepT = 0; Sfx.play('step'); } }
      else a.dir = dir;
      // 門：站上去（出口）或頂著門走（房子、商店）
      if (this.warpT <= 0) {
        var here = S.doorAt(s, a.map, Math.floor(a.x), Math.floor(a.y));
        if (here && here.kind === 'warp') { this.warpT = 500; F.do({ t: 'warp', x: Math.floor(a.x), y: Math.floor(a.y) }); return; }
        if ((px === ox && py === oy) || (vy < 0 && py === oy)) { var t = F.target(), dr = S.doorAt(s, a.map, t[0], t[1]); if (dr && vy < -0.5) { this.warpT = 700; if (dr.kind === 'warp') F.do({ t: 'warp', x: t[0], y: t[1] }); else F.do({ t: 'interact', x: t[0], y: t[1] }); return; } }
      }
    }
    if (this.warpT > 0) this.warpT -= dt; if (this.useT > 0) this.useT -= dt;
    // 動作鍵
    if (F.interactEdge) { F.interactEdge = false; var t2 = F.target(), h = S.hint(s, F.meId, t2[0], t2[1]); if (h.interact) F.do({ t: 'interact', x: t2[0], y: t2[1] }); else { var st = S.hint(s, F.meId, Math.floor(a.x), Math.floor(a.y)); if (st.interact) F.do({ t: 'interact', x: Math.floor(a.x), y: Math.floor(a.y) }); } }
    if ((F.useEdge || (F.useHeld && this.useT <= 0)) && this.useT <= 0) {
      var first = F.useEdge; F.useEdge = false; var t3 = F.target(), sl = F.hold(), h3 = S.hint(s, F.meId, t3[0], t3[1]);
      // 面前那格沒事可做、腳下那格有（例如站在田中間播種）：用腳下
      if (!h3.use && !h3.interact) { var own = [Math.floor(a.x), Math.floor(a.y - 0.1)], h4 = S.hint(s, F.meId, own[0], own[1]); if (h4.use || h4.interact) { t3 = own; h3 = h4; } }
      if (sl && sl.id === 'rod' && h3.use === '拋竿') { if (first) this.startCharge(); }
      else if (first || h3.use) { var r = this.primary(t3[0], t3[1]); this.useT = r && r.ok ? 300 : 200; if (!first && (!r || !r.ok)) F.useHeld = false; }
    }
    F.useRelease = false;
  };
  World.prototype.moveInput = function () {
    var x = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0), y = (keys.s || keys.ArrowDown ? 1 : 0) - (keys.w || keys.ArrowUp ? 1 : 0);
    if (!x && !y) { x = F.stick.x; y = F.stick.y; }
    var l = Math.hypot(x, y); if (l < 0.25) return [0, 0, false]; if (l > 1) { x /= l; y /= l; }
    return [x, y, true];
  };

  // ───────── 開始、結束 ─────────
  F.start = function (state, meId) {
    F.state = state; F.meId = meId; F.paused = 0; F.fish = null; F.dirty = false;
    window.FarmStore.setSettings({ last: state.id || '' });
    Sfx.season(D.SEASONS.map(function (x) { return x.id; }).indexOf(S.season(state)));
    if (window.FarmAI) window.FarmAI.reset(state);
    if (!F.game) {
      var f = fit(); F.zoom = f.z;
      F.game = new Phaser.Game({ type: Phaser.AUTO, parent: 'farm-stage', width: f.w, height: f.h, pixelArt: true, roundPixels: true, backgroundColor: '#2a3a2e', banner: false, audio: { noAudio: true },
        scale: { mode: Phaser.Scale.NONE, zoom: f.z }, render: { antialias: false, powerPreference: 'default' }, fps: { target: 60 }, input: { keyboard: false, gamepad: false, touch: { capture: false } }, scene: [World] });
      window.addEventListener('resize', F.resize); if (window.visualViewport) window.visualViewport.addEventListener('resize', F.resize);
    } else if (F.scene) { F.resize(); F.scene.enterMap(); }
  };
  F.stop = function () { if (F.state && F.dirty) F.save(false); F.state = null; F.fish = null; Sfx.rain(0); if (F.scene) { F.scene.parts.forEach(function (p) { p.destroy(); }); F.scene.parts = []; } };
  document.addEventListener('visibilitychange', function () { if (document.hidden && F.state && F.dirty) F.save(false); Sfx.pause(document.hidden); });
  window.addEventListener('pagehide', function () { if (F.state && F.dirty) F.save(false); });
})();
