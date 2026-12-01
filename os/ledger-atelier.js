/* 歲序簿 MONEY JOURNAL — 素材索引 ATELIER INDEX
 *
 * 把這本簿子用到的原創素材（企劃第 05 節的十一類＋六種材質）一類一頁攤開來看。
 * 全部是 ledger-art.js／ledger-objects.js 的同一批函式畫出來的，所以在這一頁換主題，整組素材會一起換材質。
 * 入口：設定 → 關於 → 打開素材索引。
 */
(function () {
  'use strict';
  var LG = window.LG, D = LG.D, A = LG.A, app = LG.app, U = LG.ui, esc = U.esc, f = A.util.f;
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function svg(vb, w, inner, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="' + vb + '" width="' + w + '" aria-hidden="true">' + inner + '</svg>'; }
  function fig(art, cap, go) { return '<figure class="at-fig"' + (go ? ' data-a="go:' + go + '" role="button" tabindex="0" aria-label="' + esc(cap) + '：打開這個功能"' : '') + '>' + art + '<figcaption>' + esc(cap) + '</figcaption></figure>'; }
  function plate(no, zh, en, cls, body, note) {
    return '<section class="at-plate ' + cls + '" aria-label="' + zh + '"><header><i>' + no + '</i><h2>' + zh + '</h2><span>' + en + '</span></header><div class="at-body">' + body + '</div><p>' + note + '</p></section>';
  }
  var SQ = '0 0 60 60';

  function botanical() {
    return D.FLOWERS.map(function (F) { return fig(A.flower(F.id, { g: 1, w: 52, h: 73 }), F.zh); }).join('');
  }
  function geometry() {
    return fig(svg(SQ, 62, '<path class="ln" d="M16 6L54 42L6 52Z"/><path class="ln3" d="M16 6L27 36L54 42M27 36L6 52"/>' + A.reg(27, 36, 3.4)), '不規則三角形') +
      fig(svg(SQ, 62, '<path class="ln" d="M30 4L54 30L30 56L6 30Z"/><path class="ln3" d="M30 15L44 30L30 45L16 30Z"/><path class="ln3" d="M30 4V56M6 30H54"/>'), '菱形') +
      fig(svg(SQ, 62, '<circle class="ln" cx="30" cy="30" r="25"/><circle class="ln3 dash" cx="30" cy="30" r="18"/><circle class="ln2" cx="30" cy="30" r="11"/><circle class="inkl" cx="30" cy="30" r="1.6"/>'), '同心圓') +
      fig(svg(SQ, 62, '<ellipse class="ln2" cx="30" cy="30" rx="26" ry="10" transform="rotate(-24 30 30)"/><ellipse class="ln2" cx="30" cy="30" rx="24" ry="8" transform="rotate(32 30 30)"/><circle class="tt-planet" cx="50.5" cy="17.6" r="2.6"/><circle class="inkl" cx="30" cy="30" r="1.8"/>'), '橢圓軌道');
  }
  function precision() {
    return fig(svg(SQ, 62, '<circle class="ln" cx="30" cy="30" r="7"/><path class="ln" d="M30 12V48M12 30H48"/><path class="ln2" d="M30 3V9M30 51V57M3 30H9M51 30H57"/><circle class="ln3 dash" cx="30" cy="30" r="20"/>'), '十字定位線') +
      fig(svg(SQ, 62, '<path class="ln" d="M6 22H54"/>' + A.ruler(6, 22, 48, 16, false, 4).replace('ln3', 'ln2') + '<text class="t-mono t-dim" x="6" y="40" font-size="5">0</text><text class="t-mono t-dim" x="50" y="40" font-size="5">16</text><path class="ln3" d="M6 46H54"/>' + A.ruler(6, 46, 48, 8, false, 0)), '測量刻度') +
      fig(svg(SQ, 62, '<path class="ln dash" d="M6 16H54"/><path class="ln3 dash" d="M6 28H54"/><path class="ln2" style="stroke-dasharray:6 3" d="M6 40H54"/><circle class="ln3 dash" cx="30" cy="30" r="24"/>'), '虛線') +
      fig(svg(SQ, 62, '<circle class="inkl" cx="12" cy="46" r="2.2"/><circle class="ln3" cx="12" cy="46" r="5"/><path class="ln2" d="M12 46L28 20H56"/><text class="t-mono" x="30" y="16" font-size="5.2">N° 07</text>'), '延伸細線');
  }
  function print() {
    var d = new Date();
    return fig(svg(SQ, 62, '<text class="t-brand" x="30" y="30" text-anchor="middle" font-size="19">' + A.roman(d.getMonth() + 1) + '</text><path class="ln3" d="M12 36H48"/><text class="t-brand t-dim" x="30" y="47" text-anchor="middle" font-size="7">' + A.roman(d.getFullYear()) + '</text>'), '羅馬數字') +
      fig(svg(SQ, 62, '<text class="t-mono" x="30" y="18" text-anchor="middle" font-size="6.4">N° ' + D.seqNo(+D.S.settings.seq || 128) + '</text>' + A.barcode(10, 26, 40, 16, 77) + '<text class="t-mono t-dim" x="30" y="52" text-anchor="middle" font-size="4.6">' + D.seqNo(+D.S.settings.seq || 128) + '</text>'), '編號') +
      fig(svg(SQ, 62, '<circle class="ln3" cx="30" cy="30" r="24"/>' + A.arcText(30, 30, 18, -150, 150, 'LEDGER OF DAYS · THE ART OF EVERYDAY LIFE ·', 't-mono', { size: 4.2, ls: '.6' }) + '<text class="t-ital" x="30" y="33" text-anchor="middle" font-size="9">fig. iv</text>'), '微型英文') +
      fig(svg(SQ, 62, '<g transform="translate(12 12)"><rect class="mt-paper" width="36" height="36"/>' + A.cropMarks(36, 36, 8, -4) + '</g><path class="ln" style="stroke-width:.7" d="M12 4V9M4 12H9M48 4V9M56 12H51M12 56V51M4 48H9M48 56V51M56 48H51"/>'), '裁切標記');
  }
  function metal() {
    var ym = app.ym;
    return fig(svg(SQ, 62, A.gear(30, 30, 25, 14, 'at-spin', 5)), '銀色齒輪') +
      fig(svg('-22 -36 44 72', 40, A.keyWinder()), '發條') +
      fig(A.inert(A.pocketWatch({ ym: ym, day: app.day, days: LG.calc.daysOf(ym), today: LG.calc.todayIn(ym) }, { w: 58 })), '懷錶', 'calendar') +
      fig('<div class="at-orn">' + A.ornFrame(62, 62, { m: 2, s: .56 }) + A.mark(30) + '</div>', '雕花邊框');
  }
  function clear() {
    return fig(A.crystal('brilliant', { size: 64, yaw: 28, tone: 'invest', rich: true }), '切割水晶', 'vault') +
      fig(svg(SQ, 62, '<ellipse class="sh" cx="30" cy="55" rx="22" ry="2.4"/><path class="mt-glass" d="M9 52C9 26 18 7 30 7C42 7 51 26 51 52Z"/><path class="ln3" d="M13 51C13 28 21 11 30 11C39 11 47 28 47 51"/><path class="hls" style="stroke-width:2" d="M15 36C16 24 21 15 27 12"/><path class="cr-d1" d="M46.4 30V50"/><path class="cr-d2" d="M47.8 30V50"/><rect class="mt-silver-h" x="6" y="50" width="48" height="4" rx="1.4"/>'), '冰川玻璃') +
      fig(svg(SQ, 62, '<rect class="mt-paper" x="8" y="10" width="44" height="40"/><path class="ln3" d="M14 20H46M14 28H46M14 36H38"/><rect class="mt-irid" x="14" y="6" width="40" height="40" rx="1.5" transform="rotate(8 34 26)"/><rect class="ln3" x="14" y="6" width="40" height="40" rx="1.5" transform="rotate(8 34 26)"/><path class="hls" style="stroke-width:1.2" d="M22 14L30 9M24 22L44 10"/>'), '虹彩薄膜');
  }
  function paper() {
    var lines = '<path class="ln2" d="M14 20H46M14 27H46M14 34H40M14 41H44"/><circle class="ln" cx="38" cy="38" r="8"/>';
    return fig(svg(SQ, 62, '<rect class="mt-paper" x="8" y="8" width="44" height="46"/><rect class="tx-paper" x="8" y="8" width="44" height="46"/>' + '<g transform="translate(30 31) scale(.42)" filter="url(#lg-f-deboss)"><g style="stroke:#000">' + A.markG() + '</g></g>'), '棉質藝術紙') +
      fig(svg(SQ, 62, '<rect class="mt-paper" x="8" y="8" width="44" height="46"/>' + lines + A.vellum(14, 4, 42, 44, 'tracing', 9)), '描圖紙') +
      fig(svg(SQ, 62, '<rect class="mt-paper" x="8" y="8" width="44" height="46"/>' + lines + A.vellum(14, 4, 42, 44, '', 9)), '硫酸紙') +
      fig('<div class="at-lace">' + A.laceBand(60, 30) + '</div>', '鏤空蕾絲紙');
  }
  function fabric() {
    return fig(svg('-34 -24 68 68', 62, '<g transform="translate(0 -4)">' + A.ribbonBand(-34, -4, 68, 12, false) + A.bow(22, true) + '</g>'), '絲綢緞帶') +
      fig(svg(SQ, 62, '<rect class="mt-porc-deep" x="6" y="8" width="48" height="44"/><rect x="6" y="8" width="48" height="44" fill="url(#lg-p-lace-ln)" style="color:var(--ob-line)"/><rect class="ln2" x="6" y="8" width="48" height="44"/>'), '刺繡蕾絲') +
      fig(svg(SQ, 62, A.pearls(5, 14, 55, 14, 30, 10, 2.9) + A.pearls(12, 12, 48, 12, 14, 7, 2)), '珍珠串') +
      fig(svg(SQ, 62, '<path class="mt-ribbon-v" d="M6 14H54V46H6Z"/><path class="tx-silk" d="M6 14H54V46H6Z"/>' + A.thread('M6 20H54') + A.thread('M6 40H54') + A.thread('M12 30C20 22 26 38 32 30S44 24 50 30')), '銀線');
  }
  function seals() {
    var d = new Date();
    return fig(svg('-32 -32 64 64', 62, A.waxSeal(A.sealFlower(), 7)), '火漆印章') +
      fig(svg('-32 -32 64 64', 62, A.badge('LEDGER OF DAYS · 歲序簿', A.roman(d.getMonth() + 1))), '浮雕徽章') +
      fig(A.foilMark(62), '燙銀品牌標記') +
      fig(svg('-27 -27 54 54', 58, '<g style="color:var(--stamp)">' + A.stamp('PAID · 付訖', D.pad(d.getMonth() + 1) + '.' + D.pad(d.getDate()), 'LEDGER OF DAYS', { r: 24 }) + '</g>'), '收訖章');
  }
  function objects() {
    var ym = app.ym, m = D.month(ym), g = D.S.goals.filter(function (x) { return !x.collected; })[0] || null, t = D.S.tx[0];
    return fig(A.inert(A.musicBox({ ym: ym, income: m.income, expense: m.expense, pins: LG.calc.pinsOf(ym) }, { w: 150 })), '音樂盒', 'flow') +
      fig(A.envelope({ ym: ym, draft: ym >= D.ymOf(Date.now()) }, { w: 132 }), '信封', 'report') +
      fig(t ? A.ticket(t, { w: 150, rough: false }) : A.ticketBlank(150), '票根', 'tickets') +
      fig(A.glasshouse(g, g ? Math.min(1, D.goalSaved(g.id) / g.target) : .7, { w: 70 }), '玻璃花房', 'savings') +
      fig(A.ledgerBook({ pct: D.budgetUse(ym).pct, set: D.budgetUse(ym).set }, { w: 96 }), '帳簿', 'budget');
  }
  function particles() {
    return fig('<div class="at-box">' + A.dust(16, 21) + '</div>', '細碎銀屑') +
      fig('<div class="at-box">' + A.inkBloom(70) + '</div>', '墨水擴散') +
      fig('<div class="at-box">' + A.crystal('octa', { size: 44, yaw: 40, tone: 'cash' }) + A.glints(6, 5) + '</div>', '玻璃折射光');
  }
  function materials() {
    var relief = ''; for (var i = 0; i < 6; i++) relief += '<path d="M0 -3C-4.4 -7 -3.8 -13 0 -15.4C3.8 -13 4.4 -7 0 -3Z" transform="rotate(' + (i * 60) + ')"/>';
    return fig(svg(SQ, 62, '<rect class="mt-silver" x="6" y="6" width="48" height="48" rx="4"/><rect class="tx-brush" x="6" y="6" width="48" height="48" rx="4"/><rect class="tx-h1" x="6" y="6" width="48" height="48" rx="4"/><rect class="ln3" x="9.5" y="9.5" width="41" height="41" rx="2"/><path class="lnk ln2" d="M16 22H44M16 30H44M16 38H44"/><path class="hls" style="stroke-width:.8" d="M16 23H44M16 31H44M16 39H44"/><path class="hls" style="stroke-width:1.4" d="M8 12Q8 8 12 8H40"/>'), '銀色金屬') +
      fig(svg(SQ, 62, '<path class="mt-glass" d="M10 8H50L54 14V46L50 52H10L6 46V14Z"/><path class="ln3" d="M14 13H46L49 17V43L46 47H14L11 43V17Z"/><path class="cr-d1" d="M10.6 8.6L6.6 14.6V45.4"/><path class="cr-d2" d="M49.4 51.4L53.4 45.4V14.6"/><path class="hls" style="stroke-width:2.4" d="M16 40L32 16"/><path class="hls" style="stroke-width:1" d="M24 42L38 21"/>'), '冰川玻璃') +
      fig(svg(SQ, 62, '<path class="mt-paper" d="M6 7L53 6L54 53L7 54Z"/><path class="tx-paper" d="M6 7L53 6L54 53L7 54Z"/><g transform="translate(30 30) scale(.5)" filter="url(#lg-f-deboss)"><g style="stroke:#000">' + A.markG() + '</g></g><path class="inkl" style="opacity:.14" d="M40 44q5 -3 9 1q-2 5 -7 4q-4 -2 -2 -5z"/>'), '藝術紙張') +
      fig(svg(SQ, 62, '<path class="mt-ribbon-dark" d="M8 30Q20 40 30 30T52 30V52Q40 60 30 52T8 52Z"/><path class="mt-ribbon-v" d="M8 8Q20 16 30 8T52 8V32Q40 40 30 32T8 32Z"/><path class="tx-silk" d="M8 8Q20 16 30 8T52 8V32Q40 40 30 32T8 32Z"/><path class="hls" style="stroke-width:2" d="M10 14Q20 21 29 14"/><path class="ln3" d="M8 11Q20 19 30 11T52 11M8 29Q20 37 30 29T52 29"/>'), '絲綢緞帶') +
      fig(svg(SQ, 62, '<circle class="mt-porc-r" cx="30" cy="30" r="24"/><circle class="ln3" cx="30" cy="30" r="20.5"/><g transform="translate(30 30)" filter="url(#lg-f-emboss)"><g class="at-relief">' + relief + '<circle r="2.2"/></g></g><path class="hls" style="stroke-width:1.6;opacity:.6" d="M12 22C16 14 22 10 29 9"/>'), '珍珠陶瓷') +
      fig('<div class="at-lace wide">' + A.laceBand(60, 34) + '</div>', '鏤空蕾絲');
  }

  LG.page('atelier', {
    render: function () {
      var t = D.S.settings.theme, T = app.THEMES;
      var h = app.frame({ no: '08', en: 'ATELIER INDEX', zh: '素材索引' }) + '<div class="pg-body at">';
      h += '<p class="at-lead">這本簿子裡的花、器物、印章和紋理都是為它畫的 SVG，共用同一組筆觸與材質。換一個主題，下面每一樣會一起換材質。</p>';
      h += '<div class="chips at-themes" role="group" aria-label="換主題看同一組素材">' + ['fragments', 'astral', 'porcelain'].map(function (k) { return '<button class="chip' + (k === t ? ' on' : '') + '" data-a="at-theme" data-v="' + k + '" aria-pressed="' + (k === t) + '">' + T[k].zh + '</button>'; }).join('') + '</div>';
      h += plate('01', '植物線稿', 'BOTANICAL', 'six', botanical(), '百合、白薔薇、鳶尾、鈴蘭、繡球、銀蓮花。每一筆都能逐筆描出來；在願望標本裡，同一株會從種子長到盛放。');
      h += plate('02', '幾何構成', 'GEOMETRY', '', geometry(), '首頁的資產圖騰就是這四種構成：三角形的三個頂點是收入、支出、儲蓄。');
      h += plate('03', '精密線條', 'PRECISION', '', precision(), '定位、量測、標註用的線。長按任何一件物件時，標註的引線就是「延伸細線」。');
      h += plate('04', '印刷元素', 'PRINT', '', print(), '月份用羅馬數字，每張票根有自己的流水編號與條碼。');
      h += plate('05', '金屬部件', 'METALWORK', '', metal(), '齒輪在音樂盒裡，發條切換月份，懷錶的旋鈕切換日期。');
      h += plate('06', '透明材質', 'CRYSTAL · GLASS', 'three', clear(), '晶體是真的多面體：轉動時每一面重新打光，折射出來的亮面會跟著換位置。');
      h += plate('07', '紙質素材', 'PAPER', '', paper(), '紙的纖維與顆粒是程式產生的紋理；標本檔案裡蓋著一張硫酸紙襯頁。');
      h += plate('08', '布料素材', 'FABRIC', '', fabric(), '緞帶綁著月末來信，珍珠串與蕾絲在雪青物語的收藏櫃上。');
      h += plate('09', '印章素材', 'SEALS', '', seals(), '火漆封信，收訖章蓋在每一張票根上，壓印與燙銀標記在信紙和這一頁的頁尾。');
      h += plate('10', '功能物件', 'OBJECTS', 'obj', objects(), '這五件上面的數字都是你的帳。點一下就會打開它的功能。');
      h += plate('11', '動態粒子', 'PARTICLES', 'three', particles(), '銀屑飄在星序金庫的背景，墨水在切換主題時暈開，折射光在晶體轉動時閃一下。');
      h += plate('12', '材質六式', 'MATERIALS', 'six mat', materials(), '銀色金屬的拉絲與凹槽、冰川玻璃的厚邊與色散、藝術紙的纖維與壓印、絲綢的高光與織紋、陶瓷的釉面與浮雕、蕾絲的鏤空。');
      h += '<footer class="at-foot">' + A.foilMark(54) + '<div><b>歲序簿</b><span>LEDGER OF DAYS</span><i>The Art of Everyday Life.</i></div></footer>';
      return h + '</div>';
    },
    mount: function (el, p, o) {
      if (app.REDUCE || (o && o.refresh)) return;
      // 線稿逐筆繪製：捲到哪一頁，哪一頁的植物才開始畫
      var body = el.querySelector('.pg-body'), plates = $$('.at-plate', el);
      function check() { var H = body.clientHeight, top = body.getBoundingClientRect().top; plates.forEach(function (pl) { if (pl.classList.contains('draw')) return; var r = pl.getBoundingClientRect(); if (r.top - top < H * U.scale() * .86) pl.classList.add('draw', 'seen'); }); }
      body.addEventListener('scroll', check, { passive: true }); check();
    }
  });
  /** 在素材索引裡換主題：留在這一頁，看同一組素材換材質 */
  LG.act('at-theme', function (el) { app.setTheme(el.getAttribute('data-v'), el, true); });
  LG.act('atelier', function (el) { app.go('atelier', {}, { from: el }); });
})();
