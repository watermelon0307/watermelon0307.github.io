/* 時光研究所「花園」分頁：研究員資料、植物（六個階段，不會枯萎）、寵物（命名、摸摸、玩耍、拍照、睡覺、換裝）、房間（3D 房間、場景、家具、互動物件、自訂房間）、收藏
 * 買東西、種花、收成都走 ../yw-timelab.js 的 act（buy／plant／harvest／pet／petName）；時光露珠只能在時光研究所裡用，不能換成現金或虹幣。 */
(function () {
  'use strict';
  var App = window.TLApp; if (!App) return;
  var TL = App.TL, A = App.A, esc = App.esc, svg = App.svg, dew = App.dew;
  var GSUB = [['plant', '植物', 'garden'], ['pet', '寵物', 'paw'], ['room', '房間', 'sofa'], ['col', '收藏', 'gift']];
  var STAR6 = ['bunny-white', 'cat-black', 'jelly-berry', 'bear-mint', 'fox-snow', 'dragon-star'];
  var OBJS = [['lamp', '檯燈', 'lamp'], ['window', '窗戶', 'window'], ['curtain', '窗簾', 'window'], ['vinyl', '唱片機', 'music'], ['shelf', '書架', 'book'], ['pc', '電腦', 'pc'], ['calendar', '日曆', 'calendar'],
    ['clock', '時鐘', 'clock'], ['pot', '花盆', 'plant'], ['pet', '寵物', 'paw'], ['cup', '茶杯', 'tea'], ['frame', '相框', 'img'], ['perfume', '香水瓶', 'sparkle'], ['aquarium', '水族箱', 't_waves']];
  var PETLINE = ['喜歡你！', '今天也一起加油。', '摸摸頭好舒服～', '（蹭蹭）', '肚子餓了…才沒有。', '要一起休息一下嗎？'];
  var U = { sleep: false, play: 0, photo: '', ry: -26, rx: -10, colk: 'pet' };
  App.S.gsub = App.S.gsub || App.ls('warmth.timelab.gsub', 'plant');
  if (!TL.find(GSUB, App.S.gsub)) App.S.gsub = 'plant';
  function st() { return App.st; }
  function lv() { return TL.level(st().me.exp).lv; }

  // ---------- 研究員 ----------
  function profile() {
    var s = st(), me = s.me, L = TL.level(me.exp), j = TL.find(TL.JOBS, me.job) || TL.JOBS[0], left = TL.dewLeft(s), cap = s.cfg.dewCap;
    var ttl = me.title ? TL.MONTHS[(+String(me.title).split('-')[1] || 1) - 1] : null;
    return '<section class="tl-card tl-prof"><div class="tl-profm"><button type="button" class="av" data-a="gsub" data-k="pet" aria-label="寵物">' + A.pet(me.pet, '', (me.pets[me.pet] || {}).acc) + '</button>' +
      '<div class="tl-profi"><input class="tl-in tl-name" data-i="heroName" data-r="heroName" value="' + esc(me.name) + '" maxlength="12" aria-label="研究員的名字">' +
      '<button type="button" class="tl-ttl" data-a="jobSheet">' + svg(j[0]) + 'Lv.' + L.lv + ' ' + L.tier + ' · ' + esc(j[1]) + (ttl ? ' · 「' + esc(ttl[8]) + '」' : '') + svg('chev') + '</button>' +
      '<div class="tl-exp"><span>EXP</span><span>' + (L.max ? 'MAX' : L.cur + ' / ' + L.need) + '</span></div><div class="tl-bar"><i style="width:' + (L.max ? 100 : L.cur / L.need * 100) + '%"></i></div></div></div>' +
      '<div class="tl-stats"><div><b>' + dew(me.gem) + '</b><small>時光露珠</small></div><div><b>' + (left === Infinity ? '不限' : left) + (cap ? '<small>/' + cap + '</small>' : '') + '</b><small>今天還能拿</small></div><div><b>' + Object.keys(me.garden.col).length + '<small>/' + TL.FLOWERS.length + '</small></b><small>收集的花</small></div></div></section>';
  }
  function jobSheet() {
    var me = st().me;
    return '<b class="tl-st2">研究方向</b><p class="tl-sub">專注的分類和研究方向對得上，經驗值多 20%（旅人每一種都多 10%）。隨時可以換。</p><div class="tl-opts">' + TL.JOBS.map(function (j) {
      return '<button type="button" class="tl-opt" data-a="setJob" data-k="' + j[0] + '"' + App.chk(me.job === j[0]) + '>' + svg(j[0]) + '<span><b>' + esc(j[1]) + '</b><small>' + esc(j[2]) + (j[3] && j[3].length ? ' · ' + j[3].map(function (c) { return App.cat(c)[1]; }).join('、') : '') + '</small></span></button>';
    }).join('') + '</div>';
  }

  // ---------- 植物 ----------
  function minLeft(p) { var F = TL.find(TL.FLOWERS, p.f); return F ? Math.max(0, Math.ceil(F[5] - p.m)) : 0; }
  function vPlant() {
    var s = st(), n = TL.plotsFor(lv()), P = s.me.garden.plots.slice(0, n), cells = '';
    while (P.length < n) P.push({ f: '', at: 0, m: 0 });
    P.forEach(function (p, i) {
      var stg = TL.stage(p), F = p.f && TL.find(TL.FLOWERS, p.f);
      if (stg < 0 || !F) { cells += '<button type="button" class="tl-plot empty" data-a="plotSeed" data-k="' + i + '">' + A.plant('', -1) + '<b>空地</b><small>＋ 種一顆種子</small></button>'; return; }
      var r = Math.min(1, p.m / F[5]);
      cells += '<button type="button" class="tl-plot st' + stg + (stg === 5 ? ' ripe' : '') + '" data-a="' + (stg === 5 ? 'harvest' : 'plotInfo') + '" data-k="' + i + '">' + A.plant(F[0], stg) + '<b>' + esc(F[1]) + '</b>' +
        '<em class="tl-stg">' + TL.STAGES[stg] + '</em>' + (stg === 5 ? '<small>成熟了，點我收成</small>' : '<small>再專注 ' + minLeft(p) + ' 分鐘</small><span class="tl-bar"><i style="width:' + (r * 100).toFixed(1) + '%"></i></span>') + '</button>';
    });
    if (n < 12) { var nl = (Math.floor(lv() / 5) + 1) * 5; cells += '<div class="tl-plot lock">' + A.plant('', -1) + '<b>還沒開墾</b><small>Lv.' + nl + ' 多一塊地</small></div>'; }
    var ripe = P.filter(function (p) { return TL.stage(p) === 5; }).length;
    return '<section class="tl-card"><div class="tl-h"><b>時光花園</b><small>' + n + ' 塊地' + (ripe ? ' · ' + ripe + ' 朵可以收成' : '') + '</small></div>' +
      '<div class="tl-stages">' + TL.STAGES.map(function (x, i) { return '<span>' + A.plant('daisy-pink', i, 'mini') + '<small>' + x + '</small></span>'; }).join('') + '</div>' +
      '<div class="tl-bed"><div class="tl-plots">' + cells + '</div></div>' +
      (ripe > 1 ? '<button type="button" class="tl-btn wide" data-a="harvestAll" style="margin-top:10px">' + svg('sparkle') + '全部收成</button>' : '') +
      '<p class="tl-gnote">用時光露珠買種子種下去；之後每一段專注的分鐘數，都會讓花園裡所有的花一起長大，從種子、發芽、幼苗、花苞、綻放到成熟。花不會枯萎，慢慢來也沒關係。收成的花收進圖鑑。每升 5 級多一塊地，最多 12 塊。</p></section>';
  }
  function seedSheet() {
    var me = st().me, L = lv(), i = U.plot, open = TL.FLOWERS.filter(function (f) { return f[7] <= L; }), next = TL.FLOWERS.filter(function (f) { return f[7] > L; }).sort(function (a, b) { return a[7] - b[7]; }).slice(0, 4);
    open.sort(function (a, b) { return a[4] - b[4] || a[6] - b[6]; });
    var row = function (f, lock) {
      var have = me.garden.col[f[0]];
      return '<button type="button" class="tl-seed" data-a="plant" data-k="' + i + '" data-f="' + f[0] + '"' + (lock || me.gem < f[6] ? ' disabled' : '') + '>' + A.seed(f[0]) +
        '<span><b>' + esc(f[1]) + (have ? '<small class="got">收過 ' + have + ' 次</small>' : '') + '</b><small>' + (lock ? 'Lv.' + f[7] + ' 解鎖' : dew(f[6]) + ' · 專注 ' + f[5] + ' 分鐘成熟') + '</small></span><em class="r' + f[4] + '">' + TL.RARITY[f[4]] + '</em></button>';
    };
    return '<b class="tl-st2">選一顆種子</b><p class="tl-sub">現在有 ' + dew(me.gem) + ' 時光露珠。越稀有的花長得越久。</p><div class="tl-seeds">' + open.map(function (f) { return row(f, false); }).join('') + '</div>' +
      (next.length ? '<h4 class="tl-sh">之後會解鎖</h4><div class="tl-seeds">' + next.map(function (f) { return row(f, true); }).join('') + '</div>' : '');
  }

  // ---------- 寵物 ----------
  function hearts(love) { var n = Math.min(5, love || 0), out = ''; for (var i = 0; i < 5; i++) out += '<i class="' + (n >= i + 1 ? 'on' : n > i + 0.4 ? 'half' : '') + '">' + svg('heart') + '</i>'; return out; }
  function petName(id) { var P = TL.find(TL.PETS, id), pp = st().me.pets[id] || {}; return pp.n || (P ? P[1] : '寵物'); }
  function vPet() {
    var s = st(), me = s.me, id = me.pet, P = TL.find(TL.PETS, id) || TL.PETS[0], pp = me.pets[id] || {}, sp = TL.find(TL.SPECIES, P[4]), k = TL.dayKey(), left = pp.pk === k ? 5 - (pp.pn || 0) : 5;
    var main = '<section class="tl-card tl-petc"><div class="tl-petstage' + (U.sleep ? ' sleep' : '') + '" data-live="petstage"><div class="tl-petbig' + (U.play ? ' play' : '') + '">' + A.pet(id, 'big', pp.acc) + '</div>' + (U.sleep ? '<span class="tl-zz">z<i>z</i><b>z</b></span>' : '') +
      (U.line ? '<span class="tl-cbub">' + esc(U.line) + '</span>' : '') + '</div>' +
      '<div class="tl-petinfo"><input class="tl-in tl-name" data-i="petName" data-r="petName" value="' + esc(pp.n || '') + '" placeholder="' + esc(P[1]) + '" maxlength="12" aria-label="幫牠取名字">' +
      '<small>' + esc(sp ? sp[1] : '') + ' · ' + esc(P[1]) + '</small><div class="tl-hearts" aria-label="親密度 ' + (pp.love || 0).toFixed(1) + '">' + hearts(pp.love) + '<em>' + (pp.love || 0).toFixed(1) + '</em></div></div>' +
      '<div class="tl-petacts"><button type="button" class="tl-mini" data-a="petDo" data-k="pet">' + svg('heart') + '摸摸<small>' + left + '/5</small></button><button type="button" class="tl-mini" data-a="petDo" data-k="play">' + svg('sparkle') + '玩耍</button>' +
      '<button type="button" class="tl-mini" data-a="petDo" data-k="photo">' + svg('camera') + '拍照</button><button type="button" class="tl-mini" data-a="petDo" data-k="sleep"' + App.sel(U.sleep, true) + '>' + svg('moon') + (U.sleep ? '叫醒' : '睡覺') + '</button></div>' +
      '<p class="tl-gnote">每天前 5 次摸摸會增加親密度；專注的時候牠也在旁邊陪你，親密度會慢慢長。</p></section>';
    var accs = '<section class="tl-card"><div class="tl-h"><b>換裝</b><small>' + esc(petName(id)) + ' 現在戴著' + (pp.acc ? '「' + esc((TL.find(TL.ACCS, pp.acc) || [0, ''])[1]) + '」' : '…什麼都沒戴') + '</small></div><div class="tl-shop c4">' + TL.ACCS.map(function (a) {
      var own = TL.owns(s, a[0]), on = pp.acc === a[0], lim = a[2] < 0, lock = !own && !lim && lv() < a[3];
      return '<button type="button" class="tl-item sm" data-a="buy" data-g="acc" data-k="' + a[0] + '"' + App.sel(on, true) + '><span class="pv">' + A.acc(a[0]) + '</span><b>' + esc(a[1]) + '</b><small>' + (on ? '戴著' : own ? '有了' : lim ? TL.MONTHS[a[4] - 1][0].replace(/^沉睡的/, '') + '限定' : lock ? 'Lv.' + a[3] : dew(a[2])) + '</small></button>';
    }).join('') + '</div></section>';
    var star = '<section class="tl-card"><div class="tl-h"><b>人氣夥伴</b><small>點一下換牠陪你</small></div><div class="tl-shop c3">' + STAR6.map(petItem).join('') + '</div></section>';
    var all = '<section class="tl-card"><div class="tl-h"><b>所有寵物</b><small>' + TL.PETS.filter(function (x) { return TL.owns(s, x[0]); }).length + ' / ' + TL.PETS.length + '</small></div>' +
      TL.SPECIES.map(function (spc) { return '<h4 class="tl-sh">' + esc(spc[1]) + '</h4><div class="tl-shop c5">' + spc[2].map(function (c) { return petItem(spc[0] + '-' + c[0], true); }).join('') + '</div>'; }).join('') + '</section>';
    return main + accs + star + all;
  }
  function petItem(id, small) {
    var s = st(), x = TL.find(TL.PETS, id); if (!x) return '';
    var own = TL.owns(s, id), use = s.me.pet === id, lock = !own && lv() < x[3];
    return '<button type="button" class="tl-item' + (small ? ' sm' : '') + '" data-a="buy" data-g="pet" data-k="' + id + '"' + App.sel(use, true) + '><span class="pv">' + A.pet(id) + '</span>' + (lock ? '<span class="lock">Lv.' + x[3] + '</span>' : '') +
      '<b>' + esc(own ? petName(id) : x[1]) + '</b><small>' + (use ? '陪你中' : own ? '換牠陪你' : dew(x[2])) + '</small></button>';
  }
  function photo() {
    var s = st(), id = s.me.pet, pp = s.me.pets[id] || {}, svgS = A.pet(id, '', pp.acc);
    if (svgS.indexOf('xmlns=') < 0) svgS = svgS.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    var img = new Image(), cv = document.createElement('canvas'), W = 720, H = 860; cv.width = W; cv.height = H;
    img.onload = function () {
      var c = cv.getContext('2d'), th = App.theme(), acc = s.cfg.accent || th[4], g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#FFFDF7'); g.addColorStop(1, '#F4ECDF'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#FFFFFF'; c.shadowColor = 'rgba(60,40,20,.18)'; c.shadowBlur = 30; c.fillRect(48, 48, W - 96, H - 96); c.shadowBlur = 0;
      c.fillStyle = acc; c.globalAlpha = 0.16; c.beginPath(); c.arc(W / 2, 360, 230, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
      c.drawImage(img, W / 2 - 220, 140, 440, 440);
      c.fillStyle = '#4A3F35'; c.textAlign = 'center'; c.font = '700 44px "Noto Sans TC", sans-serif'; c.fillText(petName(id), W / 2, 670);
      c.fillStyle = '#9A8B7D'; c.font = '26px "Noto Sans TC", sans-serif'; c.fillText('親密度 ' + (pp.love || 0).toFixed(1) + ' · ' + new Date().toLocaleDateString('zh-TW'), W / 2, 718);
      c.font = '22px "Noto Sans TC", sans-serif'; c.fillText('時光研究所', W / 2, 772);
      try { U.photo = cv.toDataURL('image/png'); App.openSheet(photoSheet); App.sfx('stamp'); } catch (e) { App.toast('這個瀏覽器拍不了照'); }
    };
    img.onerror = function () { App.toast('這個瀏覽器拍不了照'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgS);
  }
  function photoSheet() {
    return '<b class="tl-st2">拍好了</b><p class="tl-sub">手機上可以長按圖片存起來。</p><img class="tl-photo" src="' + U.photo + '" alt="' + esc(petName(st().me.pet)) + '的照片">' +
      '<div class="tl-row" style="margin-top:12px"><button type="button" class="tl-btn ghost" data-a="close">好</button><button type="button" class="tl-btn" data-a="photoSave" style="flex:1">' + svg('export') + '下載</button></div>';
  }

  // ---------- 房間 ----------
  function weatherOf() {
    var o = App.roomObj(), sc = TL.find(TL.SCENES, st().me.scene), w = o.win && o.win !== 'auto' ? o.win : null;
    if (w) return w;
    var id = sc ? sc[0] : 'rain';
    return /rain|neon|goth|konbini|castle/.test(id) ? 'rain' : /snow|xmas/.test(id) ? 'snow' : /sakura/.test(id) ? 'petal' : /star|magic/.test(id) ? 'star' : id === 'custom' ? st().me.room.win || 'rain' : 'clear';
  }
  function room3d() {
    var s = st(), me = s.me, D = me.decor, r = me.room, nt = App.night(), o = App.roomObj(), lamp = o.lamp == null ? nt : !!o.lamp, w = weatherOf(), cu = o.curtain || 0;
    var wall = me.scene === 'custom' ? r.wall : { rain: '#5A4F5E', cafe: '#F6D9DF', class: '#E8E2CF', jelly: '#2D4C74', goth: '#3A2633', neon: '#2B2440', rabbit: '#E9DCC4', star: '#2A2F5E' }[me.scene] || r.wall;
    var desk = me.scene === 'custom' ? r.desk : '#A47A55', lk = App.LAMPK[o.lampK] || '#FFD39A', lb = o.lampB == null ? 1 : o.lampB;
    var dk = function (id, cls) { if (!id) return ''; var h = A.decor(id), vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(h); return '<div class="it ' + cls + (vb && vb[1] / vb[2] > 2.2 ? ' wide' : '') + '">' + h + '</div>'; };
    return '<div class="tl-r3d' + (nt ? ' nt' : '') + (lamp ? ' lit' : '') + '" data-r3d="1" style="--ry:' + U.ry + 'deg;--rx:' + U.rx + 'deg;--wall:' + wall + ';--desk:' + desk + ';--lampc:' + lk + ';--lampb:' + lb + ';--curtain:' + cu + '" aria-label="3D 房間：左右拖動可以轉角度" role="img">' +
      '<div class="cam"><div class="w back"><div class="win wx-' + w + '"><i class="sky"></i><i class="fx"></i><i class="cur l"></i><i class="cur r"></i></div>' + dk(D.wall, 'wallit') + '</div>' +
      '<div class="w left"><div class="shelf"><i></i><i></i><i></i></div></div><div class="w right"><div class="frm">' + (r.img && App.ls(App.imgKey('room'), '') ? '<img src="' + esc(App.ls(App.imgKey('room'), '')) + '" alt="">' : svg('img')) + '</div></div>' +
      '<div class="w floor"><i class="rug"></i></div>' +
      '<div class="bb desk"><div class="top">' + dk(D.d1, 'd1') + dk(D.d2, 'd2') + '<div class="lampg"></div></div><i class="leg l"></i><i class="leg r"></i></div>' +
      '<div class="bb petb">' + A.pet(me.pet, '', (me.pets[me.pet] || {}).acc) + '</div></div></div>';
  }
  function vRoom() {
    var s = st(), me = s.me, nt = App.night(), sc = A.scene(me.scene, nt, me.decor, App.sceneOpt()), info = TL.find(TL.SCENES, me.scene) || TL.SCENES[0];
    var scene = '<section class="tl-card tl-roomc"><div class="tl-h"><b>我的房間</b><small>' + esc(info[1]) + '</small><button type="button" class="tl-link" data-a="room3d"' + App.sel(!!U.r3, true) + '>' + (U.r3 ? '平面' : '3D 房間') + svg('chev') + '</button></div>' +
      (U.r3 ? room3d() + '<p class="tl-gnote">左右拖動可以轉角度。家具、寵物、窗外的天氣和燈光都跟專注頁一樣。</p>' :
        '<div class="tl-scene ' + sc.cls + '" style="' + sc.style + '">' + sc.html + '<button type="button" class="tl-pet" data-a="petTap" aria-label="摸摸寵物">' + A.pet(me.pet, '', (me.pets[me.pet] || {}).acc) + '</button></div>') +
      '<h4 class="tl-sh">互動物件</h4><div class="tl-objs">' + OBJS.map(function (x) { return '<button type="button" class="tl-obj" data-a="objDo" data-k="' + x[0] + '">' + svg(x[2]) + '<span>' + x[1] + '</span></button>'; }).join('') + '</div></section>';
    var custom = me.scene === 'custom' ? '<section class="tl-card"><div class="tl-h"><b>自訂專注房間</b><small>顏色、窗外、相框</small></div>' +
      '<div class="tl-set"><span><b>牆壁</b></span><input type="color" class="tl-color" data-r="roomC" data-k="wall" value="' + esc(me.room.wall) + '" aria-label="牆壁顏色"></div>' +
      '<div class="tl-set"><span><b>書桌</b></span><input type="color" class="tl-color" data-r="roomC" data-k="desk" value="' + esc(me.room.desk) + '" aria-label="書桌顏色"></div>' +
      '<div class="tl-f"><span>窗外</span>' + App.seg('roomWin', 'win', [['rain', '雨'], ['snow', '雪'], ['petal', '櫻花'], ['star', '星空'], ['leaf', '落葉'], ['clear', '晴']], me.room.win) + '</div>' +
      '<div class="tl-row"><button type="button" class="tl-btn ghost" data-a="objDo" data-k="frame">' + svg('img') + '換相框裡的照片</button></div></section>' : '';
    var scenes = '<section class="tl-card"><div class="tl-h"><b>專注場景</b><small>' + TL.SCENES.filter(function (x) { return TL.owns(s, x[0]); }).length + ' / ' + TL.SCENES.length + '</small></div><div class="tl-shop c2">' + TL.SCENES.map(function (x) {
      var own = TL.owns(s, x[0]), use = me.scene === x[0], lim = x[2] < 0, lock = !own && !lim && lv() < x[3], p = A.scene(x[0], nt, null, {});
      return '<button type="button" class="tl-item" data-a="buy" data-g="scene" data-k="' + x[0] + '"' + App.sel(use, true) + '><span class="pv scpv"><span class="tl-scene ' + p.cls + '" style="' + p.style + '">' + p.html + '</span></span>' + (lock ? '<span class="lock">Lv.' + x[3] + '</span>' : '') +
        '<b>' + esc(x[1]) + '</b><small>' + (use ? '使用中' : own ? '點一下換過去' : lim ? TL.MONTHS[x[5] - 1][0] + '限定' : dew(x[2])) + '</small></button>';
    }).join('') + '</div><p class="tl-gnote">每個場景有自己的環境音配方，在專注頁按音符就會播。</p></section>';
    var decor = '<section class="tl-card"><div class="tl-h"><b>家具</b><small>桌上兩件、牆上一件；再點一次收起來</small></div>' +
      [['desk', '桌上'], ['wall', '牆上']].map(function (g) {
        return '<h4 class="tl-sh">' + g[1] + '</h4><div class="tl-shop c4">' + TL.DECOR.filter(function (x) { return x[4] === g[0]; }).map(function (x) {
          var own = TL.owns(s, x[0]), D = me.decor, use = D.wall === x[0] || D.d1 === x[0] || D.d2 === x[0], lim = x[2] < 0, lock = !own && !lim && lv() < x[3];
          return '<button type="button" class="tl-item sm" data-a="buy" data-g="decor" data-k="' + x[0] + '"' + App.sel(use, true) + '><span class="pv">' + A.decor(x[0]) + '</span>' + (lock ? '<span class="lock">Lv.' + x[3] + '</span>' : '') +
            '<b>' + esc(x[1]) + '</b><small>' + (use ? '擺著' : own ? '擺出來' : lim ? TL.MONTHS[x[5] - 1][0].replace(/^沉睡的/, '') + '限定' : dew(x[2])) + '</small></button>';
        }).join('') + '</div>';
      }).join('') + '</section>';
    return scene + custom + scenes + decor;
  }

  // ---------- 收藏 ----------
  function vCol() {
    var s = st(), o = s.me.owned, col = s.me.garden.col, got = Object.keys(col).length, c = function (L) { return L.filter(function (x) { return o[x[0]]; }).length; };
    var tiles = [['花', got, TL.FLOWERS.length, 'garden'], ['寵物', c(TL.PETS), TL.PETS.length, 'paw'], ['家具', c(TL.DECOR), TL.DECOR.length, 'sofa'], ['造型', c(TL.FACES), TL.FACES.length, 'face'],
      ['場景', c(TL.SCENES), TL.SCENES.length, 'flag'], ['飾品', c(TL.ACCS), TL.ACCS.length, 'gift'], ['貼紙', TL.STICKERS.filter(function (x) { return !x[2] || o[x[0]]; }).length, TL.STICKERS.length, 'sticker'], ['稱號', TL.MONTHS.filter(function (m, i) { return o['ttl-' + (i + 1)]; }).length, 12, 'crown']];
    var sum = '<section class="tl-card"><div class="tl-h"><b>收藏</b><small>所有東西都只能用專注換，不能用錢買</small></div><div class="tl-coltiles">' + tiles.map(function (t) { return '<div>' + svg(t[3]) + '<b>' + t[1] + '<small>/' + t[2] + '</small></b><span>' + t[0] + '</span><i style="--p:' + Math.round(t[1] / t[2] * 100) + '%"></i></div>'; }).join('') + '</div></section>';
    var mo = new Date().getMonth();
    var limited = '<section class="tl-card"><div class="tl-h"><b>每月限定</b><small>完成每月活動得到；錯過的月份明年還會再來</small></div><div class="tl-months">' + TL.MONTHS.map(function (M, i) {
      var n = i + 1, items = [[M[7], M[5]], ['ttl-' + n, '稱號'], ['stk-' + n, '貼紙'], ['acc-' + n, '飾品']], have = items.filter(function (x) { return o[x[0]]; }).length;
      return '<button type="button" class="tl-mon' + (i === mo ? ' now' : '') + (have === 4 ? ' full' : '') + '" data-a="tab" data-k="quest" style="--c:' + M[2] + '"><span class="art">' + A.boss(i, M[2]) + '</span><b>' + n + ' 月</b><small>' + esc(M[0].replace(/^沉睡的/, '')) + '</small><span class="dots">' + items.map(function (x) { return '<i class="' + (o[x[0]] ? 'on' : '') + '" title="' + esc(x[1]) + '"></i>'; }).join('') + '</span></button>';
    }).join('') + '</div></section>';
    var dex = '<section class="tl-card"><div class="tl-h"><b>花卉圖鑑</b><small>' + got + ' / ' + TL.FLOWERS.length + '</small></div><div class="tl-bar"><i style="width:' + (got / TL.FLOWERS.length * 100) + '%"></i></div>' +
      TL.FTYPES.map(function (t) {
        var L = TL.FLOWERS.filter(function (f) { return f[2] === t[0]; }), n = L.filter(function (f) { return col[f[0]]; }).length;
        return '<div class="tl-dexh">' + esc(t[1]) + '<small>' + n + '/' + L.length + '</small></div><div class="tl-dex">' + L.map(function (f) {
          var cc = col[f[0]];
          return '<div class="tl-dexi' + (cc ? '' : ' no') + '">' + A.bloom(f[0]) + '<b>' + esc(f[1]) + '</b><i>' + (cc ? '收成 ' + cc + ' 次' : f[7] > lv() ? 'Lv.' + f[7] : TL.RARITY[f[4]]) + '</i></div>';
        }).join('') + '</div>';
      }).join('') + '</section>';
    return sum + limited + dex;
  }

  function vGarden() {
    var sub = '<div class="tl-gsub c4" role="tablist">' + GSUB.map(function (g) { return '<button type="button" role="tab" data-a="gsub" data-k="' + g[0] + '" aria-selected="' + (App.S.gsub === g[0]) + '">' + svg(g[2]) + g[1] + '</button>'; }).join('') + '</div>';
    return profile() + sub + ({ plant: vPlant, pet: vPet, room: vRoom, col: vCol }[App.S.gsub] || vPlant)();
  }
  App.view('garden', vGarden);

  App.on({
    gsub: function (el, k) { App.S.gsub = k; App.lsSet('warmth.timelab.gsub', k); if (App.S.tab !== 'garden') App.go('garden'); else { document.getElementById('tlview').scrollTop = 0; App.render(); } },
    jobSheet: function () { App.openSheet(jobSheet); },
    setJob: function (el, k) { TL.update(function (s) { s.me.job = k; }); App.closeSheet(); App.toast('研究方向換成「' + TL.find(TL.JOBS, k)[1] + '」'); },
    plotSeed: function (el, k) { U.plot = +k; App.openSheet(seedSheet); },
    plant: function (el, k) { TL.act('plant', { i: +k, f: el.getAttribute('data-f') }); App.closeSheet(); },
    plotInfo: function (el, k) { var p = st().me.garden.plots[+k], F = p && TL.find(TL.FLOWERS, p.f); if (F) App.toast('「' + F[1] + '」現在是' + TL.STAGES[TL.stage(p)] + '，再專注 ' + minLeft(p) + ' 分鐘就成熟'); },
    harvest: function (el, k) { TL.act('harvest', +k); },
    harvestAll: function () { st().me.garden.plots.forEach(function (p, i) { if (TL.stage(p) === 5) TL.act('harvest', i); }); },
    buy: function (el, id) {
      var g = el.getAttribute('data-g'), L = { pet: TL.PETS, decor: TL.DECOR, face: TL.FACES, scene: TL.SCENES, acc: TL.ACCS }[g], x = L && TL.find(L, id); if (!x) return;
      if (!TL.owns(st(), id)) {
        if (x[2] < 0) { App.toast('這是每月活動的限定收藏，完成那個月的活動就會得到'); return; }
        if (lv() < x[3]) { App.toast('要 Lv.' + x[3] + ' 才能解鎖'); return; }
        if (st().me.gem < x[2]) { App.toast('時光露珠還差 ' + (x[2] - st().me.gem) + ' 滴，再專注一下吧'); return; }
        if (!confirm('用 ' + x[2] + ' 滴時光露珠換「' + x[1] + '」？')) return;
      }
      TL.act('buy', { k: g, id: id });
      if (g === 'scene') { var sc = TL.find(TL.SCENES, id); if (sc && App.SND && App.SND.playing().length) App.applyMix(sc[4], sc[1]); }
    },
    petDo: function (el, k) {
      if (k === 'photo') { photo(); return; }
      if (k === 'sleep') { U.sleep = !U.sleep; U.line = U.sleep ? '' : '（伸懶腰）早安…'; App.render(); return; }
      U.sleep = false;
      var r = TL.act('pet'), loved = r.ev.some(function (e) { return e.k === 'love'; });
      U.line = k === 'play' ? ['好好玩！', '再一次再一次！', '（轉圈圈）'][Math.floor(Math.random() * 3)] : loved ? PETLINE[Math.floor(Math.random() * PETLINE.length)] : '今天已經摸夠了，明天再來～';
      U.play = k === 'play' ? Date.now() : 0; App.buzz(10);
      clearTimeout(U.lt); U.lt = setTimeout(function () { U.line = ''; U.play = 0; if (App.S.tab === 'garden' && App.S.gsub === 'pet') App.render(); }, 3200);
      App.render();
    },
    photoSave: function () { var a = document.createElement('a'); a.href = U.photo; a.download = petName(st().me.pet) + '-' + TL.dayKey() + '.png'; document.body.appendChild(a); a.click(); a.remove(); },
    room3d: function () { U.r3 = !U.r3; App.render(); },
    objDo: function (el, k) { if (k === 'pet') { App.S.gsub = 'pet'; App.render(); return; } App.objAct(k); },
    roomWin: function (el, k, v) { TL.update(function (s) { s.me.room = Object.assign({}, s.me.room, { win: v }); }); }
  });
  ['petDo', 'buy'].forEach(function (k) { App.acts[k].quiet = k === 'petDo'; });
  App.change({
    heroName: function (el) { var v = el.value.trim().slice(0, 12); if (v) TL.update(function (s) { s.me.name = v; }); },
    petName: function (el) { TL.act('petName', { id: st().me.pet, n: el.value }); },
    roomC: function (el) { var k = el.getAttribute('data-k'); TL.update(function (s) { var r = Object.assign({}, s.me.room); r[k] = el.value; s.me.room = r; }); }
  });
  App.enter({ heroName: function (el) { el.blur(); }, petName: function (el) { el.blur(); } });

  // 3D 房間：左右拖動轉角度（拖的時候只改 CSS 變數，不重畫）
  var drag = null;
  document.addEventListener('pointerdown', function (e) { var r = e.target.closest && e.target.closest('[data-r3d]'); if (!r) return; drag = { el: r, x: e.clientX, y: e.clientY, ry: U.ry, rx: U.rx }; try { r.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ } });
  document.addEventListener('pointermove', function (e) {
    if (!drag) return;
    U.ry = TL.clamp(drag.ry + (e.clientX - drag.x) * 0.35, -55, 55); U.rx = TL.clamp(drag.rx - (e.clientY - drag.y) * 0.2, -28, 4);
    drag.el.style.setProperty('--ry', U.ry + 'deg'); drag.el.style.setProperty('--rx', U.rx + 'deg');
  });
  ['pointerup', 'pointercancel'].forEach(function (n) { document.addEventListener(n, function () { drag = null; }); });
})();
