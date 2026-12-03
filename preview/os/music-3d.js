/* WARMTH OS 音樂播放器升級：立體專輯、幻彩黑膠、動態歌詞、場景
   掛在 Music.dc.html 的全螢幕播放器上，用模板裡預留的空位：
   - #m3d：播放模式「立體」。CSS 3D 專輯盒（封面、書背、上下緣、背面、內襯），平常微微漂浮；
     手指拖著可以轉，甩一下會多轉幾圈再停回來；點一下翻到背面看曲目。播放時彩色半透明黑膠從封套滑出來旋轉
     （花紋取自封面），暫停時收回一半、慢慢停下；換歌時專輯翻過去換成下一張。
   - #mlyr：歌詞換成動態歌詞。網易雲有逐字歌詞（yrc）就逐字亮起，沒有就按時間平均掃過去；
     離目前這句越遠越模糊（右上角「清晰／模糊」可調，存在 warmth.lyblur），換句時一句一句彈上去；
     手指拖著可以往前往後看，點一句就跳到那裡；有翻譯就顯示在下面；前奏、間奏顯示三個點。
   - #m3dbg：網易雲的歌用封面模糊後當背景（外觀選「純色」時不顯示），並向雲端問封面的主色（/api/pal），
     播放器的色塊、書背、黑膠跟著專輯變色。
   - #m3dfx：場景（雪花、花瓣、流沙、螢光），在「播放器外觀 → 場景」選，存在 warmth.scene。
   減少動態效果（播放器的設定、系統的「減少動態」、WARMTH 的省電模式）開著時：不漂浮、不旋轉、不跑場景，只留靜態的樣子。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || typeof W.adapt !== 'function') return;

  var LS_BLUR = 'warmth.lyblur', LS_SCENE = 'warmth.scene';
  var S = 196, HALF = 98, VW = 390, VH = 844;   // 專輯邊長（設計稿 px）；全螢幕播放器的設計尺寸
  var RY0 = 29, RX0 = -11, COS0 = Math.cos(RY0 * Math.PI / 180);   // 專輯平常斜擺的角度：看得到書背和上緣
  var SCENES = [['none', '無'], ['snow', '雪花'], ['petal', '花瓣'], ['sand', '流沙'], ['firefly', '螢光']];
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var HEX = /^#[0-9a-f]{6}$/i;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function picUrl(u, n) { return String(u || '').replace(/^http:\/\//, 'https://').split('?')[0].replace(/["\\()\s]/g, '') + '?param=' + n + 'y' + n; }
  function seeded(n) { var x = Math.floor(Math.abs(Number(n) || 7) * 2654435761) % 4294967296 || 1; return function () { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }
  function easeOutBack(p) { var a = 1.45, b = a + 1, q = p - 1; return 1 + b * q * q * q + a * q * q; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  W.adapt('Music', function (inst) {
    if (!inst || typeof inst.song !== 'function' || typeof inst.renderVals !== 'function' || inst.__m3d) return;
    inst.__m3d = true;
    try { init(inst); } catch (e) { console.warn('[music-3d]', e); }
  });

  function css() {
    if (document.getElementById('m3d-css')) return;
    var s = document.createElement('style');
    s.id = 'm3d-css';
    s.textContent = [
      // 立體專輯
      '.m3d{position:absolute;inset:0;perspective:980px;perspective-origin:50% 40%;touch-action:none;-webkit-user-select:none;user-select:none;cursor:grab;outline:none;-webkit-tap-highlight-color:transparent}',
      '.m3d:active{cursor:grabbing}.m3d:focus-visible .m3d-fr{box-shadow:0 0 0 3px rgba(255,255,255,.8)}',
      '.m3d-sh{position:absolute;left:50%;top:50%;width:260px;height:44px;margin:112px 0 0 -130px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.62),rgba(0,0,0,0));filter:blur(7px);pointer-events:none}',
      '.m3d-g{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;will-change:transform}',
      '.m3d-f{position:absolute;box-sizing:border-box;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden}',
      '.m3d-fr,.m3d-bk,.m3d-if,.m3d-ib{left:-98px;top:-98px;width:196px;height:196px}',
      '.m3d-fr{transform:translateZ(11px);border-radius:2px 4px 4px 2px}',
      '.m3d-bk{transform:rotateY(180deg) translateZ(11px);border-radius:4px 2px 2px 4px;color:#fff}',
      '.m3d-if{transform:translateZ(9.5px) rotateY(180deg);background:linear-gradient(90deg,#060608,#16161c)}',
      '.m3d-ib{transform:translateZ(-9.5px);background:linear-gradient(90deg,#08080b,#1a1a21 70%,#0d0d10)}',
      '.m3d-sp{left:-11px;top:-98px;width:22px;height:196px;transform:rotateY(-90deg) translateZ(98px);display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:10px 0 8px;color:rgba(255,255,255,.9)}',
      '.m3d-sp b{writing-mode:vertical-rl;font-size:10.5px;line-height:22px;font-weight:800;letter-spacing:.14em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-height:150px;text-shadow:0 1px 2px rgba(0,0,0,.5)}',
      '.m3d-sp i{font-style:normal;font-size:7px;font-weight:900;letter-spacing:.1em;opacity:.7;writing-mode:vertical-rl}',
      '.m3d-tp,.m3d-bt{left:-98px;top:-11px;width:196px;height:22px}',
      '.m3d-tp{transform:rotateX(90deg) translateZ(98px)}.m3d-bt{transform:rotateX(-90deg) translateZ(98px)}',
      '.m3d-art{position:absolute;inset:0}',
      '.m3d-ty{position:absolute;inset:0;padding:16px 15px;display:flex;flex-direction:column;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.35)}',
      '.m3d-ty small{font-size:9px;font-weight:800;letter-spacing:.32em;opacity:.85}',
      '.m3d-ty b{margin-top:auto;font-family:"Noto Serif TC",serif;font-size:23px;line-height:1.18;font-weight:700;letter-spacing:.04em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}',
      '.m3d-ty em{margin-top:6px;font-style:normal;font-size:10px;font-weight:700;letter-spacing:.12em;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.m3d-ty:before{content:"";position:absolute;right:-30px;top:-30px;width:140px;height:140px;border-radius:50%;background:repeating-radial-gradient(circle,rgba(255,255,255,.16) 0 1px,rgba(255,255,255,0) 1px 7px);opacity:.6}',
      '.m3d-gl{position:absolute;inset:0;background:linear-gradient(112deg,rgba(255,255,255,0) 34%,rgba(255,255,255,.3) 47%,rgba(255,255,255,.06) 53%,rgba(255,255,255,0) 64%);background-size:260% 100%;background-position:50% 0;pointer-events:none}',
      '.m3d-fr:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),inset 3px 0 6px rgba(0,0,0,.28),inset -1px 0 0 rgba(255,255,255,.2);pointer-events:none}',
      '.m3d-bkin{position:absolute;inset:0;padding:15px 16px;display:flex;flex-direction:column;gap:2px}',
      '.m3d-bkin b{font-size:13px;line-height:1.3;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.m3d-bkin small{font-size:9.5px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.m3d-bkin ol{list-style:none;margin:9px 0 0;padding:0;display:flex;flex-direction:column;gap:3px}',
      '.m3d-bkin li{display:flex;gap:7px;font-size:10px;line-height:14px;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.m3d-bkin li span{flex:none;width:14px;opacity:.6;font-variant-numeric:tabular-nums}.m3d-bkin li.on{opacity:1;font-weight:800}',
      '.m3d-bkin .bc{margin-top:auto;height:20px;width:74px;background:repeating-linear-gradient(90deg,#fff 0 1px,transparent 1px 3px,#fff 3px 5px,transparent 5px 6px,#fff 6px 7px,transparent 7px 10px);opacity:.75}',
      '.m3d-bkin em{font-style:normal;font-size:7px;font-weight:900;letter-spacing:.24em;opacity:.55;margin-top:4px}',
      // 黑膠
      '.m3d-disc{position:absolute;left:-92px;top:-92px;width:184px;height:184px;border-radius:50%;will-change:transform;box-shadow:0 3px 12px rgba(0,0,0,.42)}',
      '.m3d-vin{position:absolute;inset:0;border-radius:50%;overflow:hidden;will-change:transform}',
      '.m3d-dc{position:absolute;inset:0;width:100%;height:100%;border-radius:50%;transition:opacity .7s ease}',
      // 不跟著轉的光：溝紋上一對扇形反光（旁邊帶一點細虹彩）、死蠟區的柔光、外緣的邊光；--la＝光的角度，專輯轉動時跟著變
      '.m3d-shn{position:absolute;inset:0;border-radius:50%;pointer-events:none;background:conic-gradient(from calc(var(--la,205) * 1deg),rgba(255,255,255,0) 0deg,rgba(255,255,255,.33) 13deg,rgba(255,255,255,.08) 24deg,rgba(255,255,255,0) 38deg,rgba(255,255,255,0) 180deg,rgba(255,255,255,.21) 192deg,rgba(255,255,255,.06) 203deg,rgba(255,255,255,0) 216deg),conic-gradient(from calc(var(--la,205) * 1deg - 12deg),rgba(110,215,255,0) 0deg,rgba(110,215,255,.13) 7deg,rgba(255,140,215,.11) 19deg,rgba(255,236,140,.07) 30deg,rgba(255,236,140,0) 42deg,rgba(0,0,0,0) 180deg,rgba(110,215,255,.08) 187deg,rgba(255,140,215,.07) 199deg,rgba(255,140,215,0) 214deg);-webkit-mask:radial-gradient(circle,transparent 0 40.8%,#000 41.6% 95.6%,transparent 96.4%);mask:radial-gradient(circle,transparent 0 40.8%,#000 41.6% 95.6%,transparent 96.4%)}',
      '.m3d-disc:not(.blk) .m3d-shn{opacity:.8}',
      '.m3d-dw{position:absolute;inset:0;border-radius:50%;pointer-events:none;background:conic-gradient(from calc(var(--la,205) * 1deg + 16deg),rgba(255,255,255,0) 0deg,rgba(255,255,255,.17) 22deg,rgba(255,255,255,0) 52deg,rgba(255,255,255,0) 180deg,rgba(255,255,255,.1) 202deg,rgba(255,255,255,0) 232deg);-webkit-mask:radial-gradient(circle,transparent 0 34.4%,#000 35% 40.4%,transparent 41%);mask:radial-gradient(circle,transparent 0 34.4%,#000 35% 40.4%,transparent 41%)}',
      '.m3d-rim{position:absolute;inset:0;border-radius:50%;pointer-events:none;background:conic-gradient(from calc(var(--la,205) * 1deg + 140deg),rgba(255,255,255,.6),var(--eg,rgba(255,255,255,.22)) 60deg,rgba(0,0,0,.4) 180deg,var(--eg,rgba(255,255,255,.22)) 300deg,rgba(255,255,255,.6));-webkit-mask:radial-gradient(circle,transparent 0 98.2%,#000 98.9%);mask:radial-gradient(circle,transparent 0 98.2%,#000 98.9%)}',
      '.m3d-rec{position:absolute;inset:0;width:100%;height:100%;border-radius:50%}',
      // 背景與場景
      '.m3d-bd{position:absolute;inset:-18%;background-position:center;background-size:cover;background-repeat:no-repeat;filter:blur(46px) saturate(1.6) brightness(.9);opacity:0;transition:opacity 1.4s ease;transform:scale(1.15)}',
      '.m3d-bd.on{opacity:.66}.m3d-bdw.run .m3d-bd{animation:m3dDrift 34s ease-in-out infinite alternate}',
      '@keyframes m3dDrift{0%{transform:rotate(0deg) scale(1.15)}50%{transform:rotate(9deg) scale(1.32) translate(4%,-3%)}100%{transform:rotate(-7deg) scale(1.22) translate(-3%,3%)}}',
      '.m3d-scn{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}',
      // 動態歌詞
      '#mlyr.yw-dl{overflow:hidden!important;padding:0!important;-webkit-mask:none!important;mask:none!important}',
      '#mlyr.yw-dl>button,#mlyr.yw-dl>div:not(.dl){display:none!important}',
      '.dl{position:absolute;inset:0;touch-action:none;-webkit-user-select:none;user-select:none}',
      '.dl-vp{position:absolute;inset:0;overflow:hidden;-webkit-mask:linear-gradient(rgba(0,0,0,0),#000 16%,#000 76%,rgba(0,0,0,0));mask:linear-gradient(rgba(0,0,0,0),#000 16%,#000 76%,rgba(0,0,0,0))}',
      '.dl-trk{position:relative;padding:0 30px 0 28px}.dl-trk.nt .dl-ln{transition:none!important}',
      '.dl-ln{position:relative;padding:9px 0 11px;transform-origin:0 50%;color:#fff;cursor:pointer;outline:none;transition:transform .74s cubic-bezier(.2,1.1,.34,1) var(--d,0ms),filter .55s ease,opacity .55s ease}',
      '.dl-ln:focus-visible{box-shadow:inset 3px 0 0 rgba(255,255,255,.8)}',
      '.dl-m{margin:0;font-size:26px;line-height:1.34;font-weight:800;letter-spacing:.01em;overflow-wrap:anywhere}',
      '.dl-t{margin:4px 0 0;font-size:15px;line-height:1.42;font-weight:600;color:rgba(255,255,255,.7)}',
      '.dl-u{display:inline-block;white-space:pre;transition:transform .45s cubic-bezier(.2,.9,.3,1)}',
      '.dl-ln.on .dl-u{background-image:linear-gradient(90deg,#fff calc(var(--p,0) * 1% - 30%),rgba(255,255,255,.5) calc(var(--p,0) * 1%));-webkit-background-clip:text;background-clip:text;color:transparent}',
      '.dl-ln.on .dl-u.s{transform:translateY(-1.5px)}',
      '.dl.clear .dl-m{font-size:28px}.dl.clear .dl-ln.on .dl-u{background:none;color:#fff}',
      '.dl-dots{display:inline-flex;gap:9px;padding:12px 2px 8px;transform-origin:0 50%}',
      '.dl-dots i{width:11px;height:11px;border-radius:50%;background:#fff;opacity:.28;transform:scale(.78);transition:opacity .35s ease,transform .35s ease}',
      '.dl-dots i.lit{opacity:1;transform:scale(1)}.dl-ln:not(.on) .dl-dots i{opacity:.28;transform:scale(.78)}.dl-ln.on .dl-dots{animation:dlBreath 2.4s ease-in-out infinite}',
      '@keyframes dlBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}',
      '.dl-cred{padding:28px 0 60px;font-size:12px;line-height:1.75;white-space:pre-line;color:rgba(255,255,255,.5)}',
      '.dl-empty{position:absolute;left:28px;right:28px;top:38%;text-align:center;font-size:16px;line-height:1.6;font-weight:700;color:rgba(255,255,255,.68)}',
      '.dl-ctl{position:absolute;right:16px;top:0;z-index:2;display:flex;align-items:center;gap:7px;height:30px;padding:0 11px;border-radius:15px;font-size:11.5px;font-weight:700;color:rgba(255,255,255,.8);background:rgba(0,0,0,.24);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.13);touch-action:pan-x}',
      '.dl-ctl input{-webkit-appearance:none;appearance:none;width:84px;height:22px;margin:0;background:none;cursor:pointer}',
      '.dl-ctl input::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#fff var(--v,45%),rgba(255,255,255,.26) var(--v,45%))}',
      '.dl-ctl input::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.45)}',
      '.dl-ctl input::-moz-range-track{height:4px;border-radius:2px;background:rgba(255,255,255,.26)}',
      '.dl-ctl input::-moz-range-progress{height:4px;border-radius:2px;background:#fff}',
      '.dl-ctl input::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:#fff}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function init(inst) {
    css();
    var st = {
      so: null, albumSo: null, open: false, reduce: false, clear: false, albumOn: false, lyrOn: false, bdOn: false,
      flip: 0, swapPh: 0, swapT0: 0, pending: null, discKey: '', albumKey: '',
      scene: lsGet(LS_SCENE) || 'none', blur: clamp(parseFloat(lsGet(LS_BLUR) || '0.45'), 0, 1),
      lastPos: 0, lastPosCur: null, lastPosAt: 0
    };
    if (isNaN(st.blur)) st.blur = 0.45;
    if (!SCENES.some(function (x) { return x[0] === st.scene; })) st.scene = 'none';
    var P3 = { la: 0, ry: RY0, rx: RX0, vy: 0, vx: 0, tRy: RY0, sl: 0, sv: 0, w: 0, ang: 0, sw: 0, sc: 1 };

    function cols(so) {
      var c = (so && so.c) || [], c0 = HEX.test(c[0]) ? c[0] : '#3A3F7A', c1 = HEX.test(c[1]) ? c[1] : '#8FB8FF';
      return [c0, c1, so && HEX.test(so.c2) ? so.c2 : inst.mix(c1, '#FFFFFF', 0.38)];
    }
    function scaleOf(node) { var r = node.getBoundingClientRect(); return r.width ? r.width / VW : 1; }

    // ================= 立體專輯 =================
    var stage = el('div', 'm3d'), shadow = el('div', 'm3d-sh'), grp = el('div', 'm3d-g');
    stage.setAttribute('role', 'button');
    stage.setAttribute('tabindex', '0');
    function face(cls) { var f = el('div', 'm3d-f ' + cls); grp.appendChild(f); return f; }
    var fIb = face('m3d-ib'), fIf = face('m3d-if');
    var disc = el('div', 'm3d-disc'), vin = el('div', 'm3d-vin');
    disc.appendChild(vin); disc.appendChild(el('i', 'm3d-dw')); disc.appendChild(el('i', 'm3d-shn')); disc.appendChild(el('i', 'm3d-rim'));
    grp.appendChild(disc);
    var fFr = face('m3d-fr'), fBk = face('m3d-bk'), fSp = face('m3d-sp'), fTp = face('m3d-tp'), fBt = face('m3d-bt');
    var art = el('div', 'm3d-art'), ty = el('div', 'm3d-ty'), gloss = el('i', 'm3d-gl');
    fFr.appendChild(art); fFr.appendChild(ty); fFr.appendChild(gloss);
    fSp.innerHTML = '<b></b><i>WARMTH</i>';
    stage.appendChild(shadow); stage.appendChild(grp);
    var dcv = null;   // 目前的唱片畫布

    function backList(so) {
      var q = inst.state.queue && inst.state.queue.length ? inst.state.queue : (inst.SONGS || []).map(function (x) { return x.id; });
      var i0 = Math.max(0, q.indexOf(so.id)), out = [];
      for (var k = 0; k < Math.min(6, q.length); k++) { var x = inst.song(q[(i0 + k) % q.length]); if (x) out.push(x); }
      if (!out.length) out.push(so);
      return out;
    }
    function buildAlbum(so) {
      var hero = so || inst.song(13) || (inst.SONGS || [])[0];
      st.albumSo = hero;
      if (!hero) return;
      var cov = inst.cover(hero), artist = (hero.a || []).join(' / ');
      if (hero.pic) { art.style.background = 'center / cover no-repeat url("' + picUrl(hero.pic, 600) + '"), ' + cov; ty.style.display = 'none'; }
      else { art.style.background = cov; ty.style.display = ''; ty.innerHTML = '<small>' + esc(artist) + '</small><b>' + esc(hero.al) + '</b><em>' + esc(hero.t) + '</em>'; }
      fSp.querySelector('b').textContent = hero.al + ' · ' + artist;
      fBk.innerHTML = '<div class="m3d-bkin"><b>' + esc(hero.al) + '</b><small>' + esc(artist) + '</small><ol>' + backList(hero).map(function (x, k) {
        return '<li' + (k === 0 ? ' class="on"' : '') + '><span>' + pad(k + 1) + '</span>' + esc(x.t) + '</li>';
      }).join('') + '</ol><div class="bc"></div><em>WARMTH RECORDS</em></div>';
      stage.setAttribute('aria-label', '《' + hero.al + '》立體專輯。拖曳可以轉動，點一下翻到' + (st.flip ? '正面' : '背面'));
      paintColors(hero);
    }
    function paintColors(so) {
      var c = cols(so), dk = inst.mix(c[0], '#000000', 0.38);
      st.albumKey = so.id + '|' + (so.c || []).join(',');
      fSp.style.background = so.pic
        ? 'linear-gradient(90deg, rgba(0,0,0,.6), rgba(0,0,0,.2) 45%, rgba(0,0,0,.55)), left center / auto 100% no-repeat url("' + picUrl(so.pic, 200) + '"), ' + c[0]
        : 'linear-gradient(90deg, ' + dk + ', ' + inst.mix(c[0], c[1], 0.25) + ' 48%, ' + dk + ')';
      fTp.style.background = 'linear-gradient(90deg, ' + inst.mix(c[0], '#FFFFFF', 0.1) + ', ' + inst.mix(c[1], '#FFFFFF', 0.3) + ' 50%, ' + inst.mix(c[0], '#FFFFFF', 0.1) + '), ' + c[0];
      fBt.style.background = 'linear-gradient(90deg, ' + dk + ', ' + inst.mix(c[0], '#000000', 0.15) + ' 50%, ' + dk + ')';
      fBk.style.background = 'radial-gradient(120% 90% at 18% 0%, ' + inst.rgba(c[1], 0.4) + ', rgba(0,0,0,0) 62%), linear-gradient(160deg, ' + inst.mix(c[0], '#000000', 0.2) + ', ' + inst.mix(c[0], '#000000', 0.62) + ')';
      discLook(so);
    }

    // ================= 黑膠唱片（細節） =================
    // 一張畫布畫出整張唱片：材質（黑膠／透明／彩色／大理石／金／幻彩／圖片膠）、細密溝紋（音量大的段落溝比較寬，
    // 反光成一圈一圈的帶子）、曲目之間光滑的間隔、外緣導入區、內圈死蠟區（收尾螺旋、鎖溝、刻字）、
    // 標籤（封面圓標、環形字、33⅓、A 面記號）、軸孔、幾粒很淡的灰塵和細刮痕。
    // 立體專輯用半透明版（彩膠看得到後面）；黑膠、封套模式的唱盤用不透明版，標籤留給模板原本的。
    // 不讀像素，所以跨網域的封面也能畫上去；封面圖載好後再補畫一次。
    var IMGS = {}, IMG_N = 0;
    function img(u, cb) {
      var x = IMGS[u];
      if (!x) {
        if (++IMG_N > 60) { IMGS = {}; IMG_N = 1; }
        x = IMGS[u] = new Image(); x.cbs = [];
        x.onload = function () { var c = x.cbs; x.cbs = []; c.forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } }); };
        x.onerror = function () { x.cbs = []; };
        x.decoding = 'async';
        x.src = u;
      }
      if (x.complete && x.naturalWidth) return x;
      if (cb && x.cbs.indexOf(cb) < 0) x.cbs.push(cb);
      return null;
    }
    var MARB = {};
    // 大理石紋：小色塊圖（封面縮圖＋主色）一圈一圈扭轉
    function marbleTex(so, kind, thumb) {
      var key = so.id + '|' + kind + '|' + (so.c || []).join(',') + '|' + (so.c2 || '') + '|' + (thumb ? 1 : 0);
      if (MARB.key === key) return MARB.cv;
      var N = 384, R = N / 2, Q = 72, cv = document.createElement('canvas');
      cv.width = cv.height = N;
      var g = cv.getContext('2d'), src = document.createElement('canvas');
      src.width = src.height = Q;
      var sg = src.getContext('2d'), c = cols(so), rnd = seeded(so.id), i;
      sg.fillStyle = c[1]; sg.fillRect(0, 0, Q, Q);
      var spots = [c[0], c[2], '#FFFFFF', c[1], inst.mix(c[1], c[0], 0.5), c[2], c[0]];
      for (i = 0; i < 11; i++) {
        var x = rnd() * Q, y = rnd() * Q, r = (5 + rnd() * 13) * Q / 36, col = spots[i % spots.length], gr = sg.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, inst.rgba(col, 0.95)); gr.addColorStop(0.55, inst.rgba(col, 0.6)); gr.addColorStop(1, inst.rgba(col, 0));
        sg.fillStyle = gr; sg.fillRect(0, 0, Q, Q);
      }
      // 封面縮圖只淡淡混一點：太多的話暗色封面會把彩膠弄髒
      if (thumb) { try { sg.globalAlpha = 0.34; sg.drawImage(thumb, 0, 0, Q, Q); sg.globalAlpha = 1; } catch (e) { /* 略過 */ } }
      // 紋路：幾條細細的白／副色紋，扭轉後變成大理石的流紋
      sg.lineCap = 'round';
      for (i = 0; i < 7; i++) {
        var v = [rnd() * Q, rnd() * Q, rnd() * Q, rnd() * Q, rnd() * Q, rnd() * Q, rnd() * Q, rnd() * Q];
        sg.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,.8)' : inst.rgba(i % 3 === 1 ? c[2] : inst.mix(c[1], '#FFFFFF', 0.5), 0.75);
        sg.lineWidth = 0.6 + rnd() * 1.6;
        sg.beginPath(); sg.moveTo(v[0], v[1]); sg.bezierCurveTo(v[2], v[3], v[4], v[5], v[6], v[7]); sg.stroke();
      }
      var tw = 2.4 + rnd() * 1.5, ph = rnd() * 6.283, k2 = 0.8 + rnd() * 0.9;
      for (var r2 = R; r2 > 1; r2 -= 2) {
        var t = r2 / R;
        g.save(); g.beginPath(); g.arc(R, R, r2, 0, 6.2832); g.clip();
        g.translate(R, R); g.rotate(tw * Math.sin(t * Math.PI * k2 + ph) + t * 1.7);
        g.drawImage(src, -R * 1.3, -R * 1.3, R * 2.6, R * 2.6);
        g.restore();
      }
      MARB = { key: key, cv: cv };
      return cv;
    }
    // 沿著圓弧寫字（top：上半圈、由左到右順時針；否則下半圈、字是正的）
    function arcText(g, text, r, mid, fs, top, fill, weight) {
      g.save();
      g.font = (weight || 800) + ' ' + fs.toFixed(2) + 'px -apple-system, "Helvetica Neue", Arial, sans-serif';
      g.fillStyle = fill; g.textAlign = 'center'; g.textBaseline = 'middle';
      var sp = fs * 0.2, ws = [], tot = 0, i;
      for (i = 0; i < text.length; i++) { var w = g.measureText(text.charAt(i)).width + sp; ws.push(w); tot += w; }
      var a0 = top ? mid - tot / r / 2 : mid + tot / r / 2, acc = 0;
      for (i = 0; i < text.length; i++) {
        var th = top ? a0 + (acc + ws[i] / 2) / r : a0 - (acc + ws[i] / 2) / r;
        acc += ws[i];
        g.save(); g.rotate(th); g.translate(r, 0); g.rotate(top ? Math.PI / 2 : -Math.PI / 2); g.fillText(text.charAt(i), 0, 0); g.restore();
      }
      g.restore();
    }
    function ring(g, r0, r1) { g.beginPath(); g.arc(0, 0, r1, 0, 6.2832); g.arc(0, 0, r0, 0, 6.2832, true); }
    function drawDisc(cv, so, kind, o) {
      var px = cv.width, R = px / 2, g = cv.getContext('2d'), c = cols(so), rnd = seeded((Math.abs(Number(so.id)) || 7) * 7 + 3);
      var LR = o.labelR, IN = LR + 0.07, OUT = 0.962, dark = kind === 'black', k;
      var redo = o.redraw || null;
      var pic = so.pic && (o.label || kind === 'pic') ? img(picUrl(so.pic, 300), redo) : null;
      var thumb = so.pic && kind === 'marble' ? img(picUrl(so.pic, 50), redo) : null;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, px, px);
      g.save();
      g.translate(R, R);
      g.beginPath(); g.arc(0, 0, R, 0, 6.2832); g.clip();
      // 1. 材質
      if (o.opaque) { g.fillStyle = '#0E0E12'; g.fillRect(-R, -R, px, px); }   // 唱盤上：底下是黑色的墊子
      var gr;
      if (kind === 'black') {
        gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, '#1C1C22'); gr.addColorStop(1, '#09090C');
        g.fillStyle = gr; g.fillRect(-R, -R, px, px);
      } else if (kind === 'clear') {
        gr = g.createRadialGradient(-R * 0.25, -R * 0.3, 0, 0, 0, R);
        gr.addColorStop(0, inst.rgba(inst.mix(c[1], '#FFFFFF', 0.35), o.opaque ? 0.42 : 0.3)); gr.addColorStop(1, inst.rgba(c[1], o.opaque ? 0.3 : 0.16));
        g.fillStyle = gr; g.fillRect(-R, -R, px, px);
      } else if (kind === 'color') {
        gr = g.createRadialGradient(-R * 0.2, -R * 0.25, 0, 0, 0, R); gr.addColorStop(0, inst.mix(c[1], '#FFFFFF', 0.14)); gr.addColorStop(1, inst.mix(c[1], '#000000', 0.4));
        g.globalAlpha = o.opaque ? 1 : 0.9; g.fillStyle = gr; g.fillRect(-R, -R, px, px); g.globalAlpha = 1;
      } else if (kind === 'marble') {
        g.globalAlpha = o.opaque ? 1 : 0.9; g.drawImage(marbleTex(so, kind, thumb), -R, -R, px, px); g.globalAlpha = 1;
      } else if (kind === 'gold' || kind === 'holo') {
        var stops = kind === 'gold' ? ['#FFF1C2', '#D9A441', '#FFE7A0', '#B47B22', '#FFF1C2'] : ['#CFE9FF', '#F6CFFF', '#CFFFF0', '#FFF4C8', '#E2D2FF', '#CFE9FF'];
        if (g.createConicGradient) { gr = g.createConicGradient(0.35, 0, 0); stops.forEach(function (x, i) { gr.addColorStop(i / (stops.length - 1), x); }); }
        else { gr = g.createLinearGradient(-R, -R, R, R); stops.forEach(function (x, i) { gr.addColorStop(i / (stops.length - 1), x); }); }
        g.fillStyle = gr; g.fillRect(-R, -R, px, px);
      } else {   // pic：整張是封面
        if (pic) g.drawImage(pic, -R, -R, px, px);
        else { gr = g.createLinearGradient(-R, -R, R, R); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g.fillStyle = gr; g.fillRect(-R, -R, px, px); }
      }
      // 2. 溝紋：每圈一暗一亮；音量起伏讓亮度變成一圈一圈的帶子；曲目之間留一圈光滑的間隔（外圈是第一首）
      var dA = dark ? 0.4 : 0.21, lA = dark ? 0.065 : 0.12, pitch = Math.max(1.05, px / 470);
      var nT = 4 + Math.floor(rnd() * 3), wsum = 0, wsum2 = 0, wl = [], gaps = [];
      for (k = 0; k < nT; k++) { wl.push(0.6 + rnd()); wsum += wl[k]; }
      for (k = 0; k < nT - 1; k++) { wsum2 += wl[k]; gaps.push(OUT - (OUT - IN) * wsum2 / wsum); }
      var p1 = rnd() * 6.28, p2 = rnd() * 6.28, p3 = rnd() * 6.28;
      g.lineWidth = pitch * 0.5;
      for (var r = OUT * R; r > IN * R; r -= pitch) {
        var t = r / R, gap = false;
        for (k = 0; k < gaps.length; k++) if (Math.abs(t - gaps[k]) * R < pitch * 1.7) { gap = true; break; }
        if (gap) continue;
        var n = 0.5 + 0.22 * Math.sin(t * 61 + p1) + 0.16 * Math.sin(t * 157 + p2) + 0.12 * Math.sin(t * 389 + p3);
        g.strokeStyle = 'rgba(0,0,0,' + (dA * (0.72 + 0.56 * n)).toFixed(3) + ')';
        g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,' + (lA * (0.35 + 1.3 * n)).toFixed(3) + ')';
        g.beginPath(); g.arc(0, 0, r - pitch * 0.5, 0, 6.2832); g.stroke();
      }
      for (k = 0; k < gaps.length; k++) {
        g.lineWidth = pitch * 2.4; g.strokeStyle = dark ? 'rgba(0,0,0,.5)' : 'rgba(0,0,0,.18)';
        g.beginPath(); g.arc(0, 0, gaps[k] * R, 0, 6.2832); g.stroke();
        g.lineWidth = pitch * 0.55; g.strokeStyle = dark ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.22)';
        g.beginPath(); g.arc(0, 0, gaps[k] * R + pitch * 1.3, 0, 6.2832); g.stroke();
      }
      // 3. 外緣：光滑的導入區，邊緣微微隆起
      gr = g.createRadialGradient(0, 0, OUT * R, 0, 0, R);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, 'rgba(255,255,255,' + (dark ? 0.06 : 0.12) + ')'); gr.addColorStop(0.78, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + (dark ? 0.55 : 0.3) + ')');
      g.fillStyle = gr; ring(g, OUT * R, R); g.fill();
      // 4. 死蠟區：光滑一圈＋收尾螺旋＋鎖溝＋刻字
      gr = g.createRadialGradient(0, 0, LR * R, 0, 0, IN * R);
      gr.addColorStop(0, 'rgba(255,255,255,' + (dark ? 0.035 : 0.07) + ')'); gr.addColorStop(1, 'rgba(0,0,0,' + (dark ? 0.16 : 0.09) + ')');
      g.fillStyle = gr; ring(g, LR * R, IN * R); g.fill();
      var lock = (LR + 0.018) * R;
      g.lineWidth = pitch * 0.6; g.strokeStyle = dark ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.2)';
      g.beginPath();
      for (var a = 0; a <= 15.71; a += 0.04) { var rr = IN * R - (IN * R - lock) * a / 15.71, X = Math.cos(a) * rr, Y = Math.sin(a) * rr; if (a) g.lineTo(X, Y); else g.moveTo(X, Y); }
      g.stroke();
      g.beginPath(); g.arc(0, 0, lock, 0, 6.2832); g.stroke();
      var mat = 'WRM-' + ('000000' + Math.abs(Number(so.id) || 0)).slice(-6) + '-A1   ✶   CUT WITH WARMTH';
      arcText(g, mat, (LR + 0.044) * R, 0.6, Math.max(3, R * 0.021), true, dark ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.26)', 600);
      // 5. 灰塵、細刮痕（很淡）
      for (k = 0; k < 16; k++) {
        var r4 = (IN + (OUT - IN) * rnd()) * R, a4 = rnd() * 6.2832, s4 = (0.35 + rnd() * 0.8) * px / 512;
        g.fillStyle = 'rgba(255,255,255,' + (0.08 + rnd() * 0.16).toFixed(2) + ')';
        g.beginPath(); g.arc(Math.cos(a4) * r4, Math.sin(a4) * r4, s4, 0, 6.2832); g.fill();
      }
      g.lineWidth = Math.max(0.5, px / 900);
      for (k = 0; k < 2; k++) { var r5 = (IN + (OUT - IN) * rnd()) * R, a5 = rnd() * 6.28; g.strokeStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(0, 0, r5, a5, a5 + 0.25 + rnd() * 0.3); g.stroke(); }
      // 6. 標籤：封面圓標，邊緣壓暗讓環形字看得清，印刷細環、A 面記號、壓紋邊；中間是軸孔（透出後面）
      if (o.label) {
        var L = LR * R;
        g.save(); g.beginPath(); g.arc(0, 0, L, 0, 6.2832); g.clip();
        if (pic && kind !== 'pic') g.drawImage(pic, -L, -L, L * 2, L * 2);
        else {
          gr = g.createLinearGradient(-L, -L, L, L); gr.addColorStop(0, inst.mix(c[0], '#FFFFFF', 0.08)); gr.addColorStop(1, inst.mix(c[1], c[0], 0.35));
          g.fillStyle = gr; g.fillRect(-L, -L, L * 2, L * 2);
          if (!pic) {
            g.fillStyle = 'rgba(255,255,255,.92)'; g.textAlign = 'center'; g.textBaseline = 'middle';
            g.font = '700 ' + (L * 0.17).toFixed(1) + 'px "Noto Serif TC", serif';
            var tl = String(so.al || so.t || ''); if (tl.length > 7) tl = tl.slice(0, 6) + '…';
            g.fillText(tl, 0, -L * 0.3);
            g.font = '600 ' + (L * 0.095).toFixed(1) + 'px -apple-system, sans-serif'; g.fillStyle = 'rgba(255,255,255,.7)';
            var ar = (so.a || []).join(' / '); if (ar.length > 12) ar = ar.slice(0, 11) + '…';
            g.fillText(ar, 0, L * 0.34);
          }
        }
        gr = g.createRadialGradient(0, 0, L * 0.5, 0, 0, L); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.46)');
        g.fillStyle = gr; g.fillRect(-L, -L, L * 2, L * 2);
        g.restore();
        g.lineWidth = Math.max(0.6, px / 700); g.strokeStyle = 'rgba(255,255,255,.42)';
        g.beginPath(); g.arc(0, 0, L * 0.82, 0, 6.2832); g.stroke();
        arcText(g, 'WARMTH RECORDS', L * 0.91, -Math.PI / 2, L * 0.105, true, 'rgba(255,255,255,.94)');
        arcText(g, 'SIDE A · 33⅓ RPM · STEREO', L * 0.91, Math.PI / 2, L * 0.085, false, 'rgba(255,255,255,.82)', 700);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(-L * 0.64, 0, L * 0.1, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(255,255,255,.92)'; g.font = '900 ' + (L * 0.12).toFixed(1) + 'px -apple-system, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('A', -L * 0.64, L * 0.005);
        g.lineWidth = Math.max(0.8, px / 380); g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(0, 0, L, 0, 6.2832); g.stroke();
        g.lineWidth = Math.max(0.5, px / 900); g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(0, 0, L - px / 300, 0, 6.2832); g.stroke();
        var H = Math.max(2, R * 0.028);
        gr = g.createRadialGradient(0, 0, H, 0, 0, H * 2.4); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, H * 2.4, 0, 6.2832); g.fill();
        g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, H, 0, 6.2832); g.fill(); g.globalCompositeOperation = 'source-over';
      }
      g.restore();
    }
    function discPx(css) { return Math.min(800, Math.round(css * Math.min(3, window.devicePixelRatio || 1) * Math.max(1, scaleOf(stage) || 1) / 2) * 2); }
    // 立體專輯裡的唱片：換歌／換材質／顏色到了就重畫，新的淡入蓋過舊的
    function discLook(so) {
      var kind = (inst.state.pl && inst.state.pl.disc) || 'marble';
      var key = so.id + '|' + kind + '|' + (so.c || []).join(',') + '|' + (so.c2 || '');
      if (key === st.discKey) return;
      st.discKey = key;
      var c = cols(so), cv = document.createElement('canvas'), old = dcv;
      cv.className = 'm3d-dc';
      cv.width = cv.height = discPx(184);
      var o = { labelR: 0.34, label: true, opaque: false };
      o.redraw = function () { if (dcv === cv) drawDisc(cv, so, kind, o); };
      drawDisc(cv, so, kind, o);
      disc.classList.toggle('blk', kind === 'black');
      disc.style.setProperty('--eg', kind === 'clear' || kind === 'color' || kind === 'marble' ? inst.rgba(inst.mix(c[1], '#FFFFFF', 0.3), 0.62) : kind === 'black' ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.3)');
      cv.style.opacity = '0';
      vin.appendChild(cv);
      dcv = cv;
      requestAnimationFrame(function () { requestAnimationFrame(function () { cv.style.opacity = '1'; }); });
      if (old) setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 800);
    }
    // 黑膠、封套模式的唱盤：模板留了空位（#m3dvr、#m3dvs），放一張不透明的細節唱片，跟著模板的唱片一起轉
    var recs = {};
    function recordLook(id, so) {
      var hook = document.getElementById(id);
      if (!hook || !so) return;
      var kind = (inst.state.pl && inst.state.pl.disc) || 'marble', R0 = recs[id] || (recs[id] = { key: '', cv: null });
      var css = hook.offsetWidth || 0;
      if (!css) return;
      var key = so.id + '|' + kind + '|' + (so.c || []).join(',') + '|' + (so.c2 || '') + '|' + css;
      if (key === R0.key && R0.cv && R0.cv.parentNode === hook) return;
      R0.key = key;
      var cv = R0.cv && R0.cv.parentNode === hook ? R0.cv : document.createElement('canvas');
      cv.className = 'm3d-rec';
      cv.width = cv.height = discPx(css);
      var o = { labelR: 0.358, label: false, opaque: true };
      o.redraw = function () { if (R0.cv === cv && R0.key === key) drawDisc(cv, so, kind, o); };
      drawDisc(cv, so, kind, o);
      if (cv.parentNode !== hook) hook.appendChild(cv);
      R0.cv = cv;
    }

    function flip() {
      st.flip ^= 1;
      var base = RY0 + st.flip * 180;
      P3.tRy = base + 360 * Math.round((P3.ry - base) / 360);
      if (st.flip && P3.tRy <= P3.ry) P3.tRy += 360;
      if (st.reduce) { P3.ry = P3.tRy; P3.vy = 0; }
      if (st.albumSo) stage.setAttribute('aria-label', '《' + st.albumSo.al + '》立體專輯。拖曳可以轉動，點一下翻到' + (st.flip ? '正面' : '背面'));
      kick();
    }
    var pd = null;
    stage.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      pd = { id: e.pointerId, x0: e.clientX, y0: e.clientY, ry0: P3.ry, rx0: P3.rx, moved: false, k: scaleOf(stage), hist: [[performance.now(), P3.ry, P3.rx]] };
      P3.vy = 0; P3.vx = 0;
      try { stage.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      kick();
    });
    stage.addEventListener('pointermove', function (e) {
      if (!pd || e.pointerId !== pd.id) return;
      var dx = (e.clientX - pd.x0) / pd.k, dy = (e.clientY - pd.y0) / pd.k;
      if (!pd.moved && Math.abs(dx) + Math.abs(dy) < 7) return;
      pd.moved = true;
      P3.ry = pd.ry0 + dx * 0.62;
      P3.rx = clamp(pd.rx0 - dy * 0.42, -44, 44);
      pd.hist.push([performance.now(), P3.ry, P3.rx]);
      if (pd.hist.length > 6) pd.hist.shift();
    });
    function upAlbum(e) {
      if (!pd || e.pointerId !== pd.id) return;
      var d = pd;
      pd = null;
      if (!d.moved) { if (e.type === 'pointerup') flip(); return; }
      var a = d.hist[0], b = d.hist[d.hist.length - 1], dt = Math.max(0.016, (b[0] - a[0]) / 1000);
      if (performance.now() - b[0] > 90) { P3.vy = 0; P3.vx = 0; }
      else { P3.vy = clamp((b[1] - a[1]) / dt, -1800, 1800); P3.vx = clamp((b[2] - a[2]) / dt, -520, 520); }
      var base = RY0 + st.flip * 180, proj = P3.ry + P3.vy * 0.33;
      P3.tRy = base + 360 * Math.round((proj - base) / 360);
      kick();
    }
    stage.addEventListener('pointerup', upAlbum);
    stage.addEventListener('pointercancel', upAlbum);
    stage.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });

    function albumFrame(dt, tm, now) {
      var s = inst.state, playing = !!(st.so && s.playing), busy = !st.reduce;
      if (st.swapPh === 1) {
        var p1 = Math.min(1, (now - st.swapT0) / 220);
        P3.sw = 90 * p1 * p1; P3.sc = 1 - 0.07 * p1;
        if (p1 >= 1) { buildAlbum(st.pending); st.swapPh = 2; st.swapT0 = now; P3.sw = -90; }
        busy = true;
      } else if (st.swapPh === 2) {
        var p2 = Math.min(1, (now - st.swapT0) / 640);
        P3.sw = -90 * (1 - easeOutBack(p2)); P3.sc = 0.93 + 0.07 * Math.min(1, p2 * 1.5);
        if (p2 >= 1) { st.swapPh = 0; P3.sw = 0; P3.sc = 1; }
        busy = true;
      }
      if (!pd) {
        if (st.reduce) { P3.ry = P3.tRy; P3.rx = RX0; P3.vy = P3.vx = 0; }
        else {
          var ay = 40 * (P3.tRy - P3.ry) - 10 * P3.vy, ax = 40 * (RX0 - P3.rx) - 10 * P3.vx;
          P3.vy += ay * dt; P3.ry += P3.vy * dt; P3.vx += ax * dt; P3.rx += P3.vx * dt;
          if (Math.abs(P3.tRy - P3.ry) > 0.05 || Math.abs(P3.vy) > 0.05 || Math.abs(RX0 - P3.rx) > 0.05) busy = true;
        }
      } else busy = true;
      var target = st.swapPh === 1 ? 0 : playing ? S * 0.5 : st.so ? S * 0.19 : S * 0.05;
      if (st.reduce) { P3.sl = target; P3.sv = 0; }
      else {
        var as = 30 * (target - P3.sl) - 9.6 * P3.sv;
        P3.sv += as * dt; P3.sl += P3.sv * dt;
        if (Math.abs(target - P3.sl) > 0.1 || Math.abs(P3.sv) > 0.1) busy = true;
      }
      var w = playing && !st.reduce ? 100 : 0;
      P3.w += (w - P3.w) * (1 - Math.exp(-dt * (w > P3.w ? 1.7 : 0.8)));
      if (P3.w < 0.3 && !w) P3.w = 0;
      if (P3.w) { P3.ang = (P3.ang + P3.w * dt) % 360; busy = true; }
      var fy = 0, fry = 0, frx = 0;
      if (!st.reduce) { fy = Math.sin(tm * 1.32) * 6.5; fry = Math.sin(tm * 0.83) * 3.2; frx = Math.sin(tm * 1.07 + 1.3) * 1.7; }
      // 黑膠往專輯的右邊滑出；翻到背面時右邊在畫面左側，整組改往右挪，才不會被切到
      var ry = P3.ry + fry + P3.sw, rx = P3.rx + frx, side = clamp(Math.cos(ry * Math.PI / 180) / COS0, -1, 1), gx = -P3.sl * 0.42 * side;
      grp.style.transform = 'translate3d(' + gx.toFixed(2) + 'px,' + fy.toFixed(2) + 'px,0) scale(' + P3.sc.toFixed(4) + ') rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
      disc.style.transform = 'translate3d(' + P3.sl.toFixed(2) + 'px,0,0)';
      vin.style.transform = 'rotate(' + P3.ang.toFixed(2) + 'deg)';
      gloss.style.backgroundPosition = (50 - (((ry - RY0) % 360 + 540) % 360 - 180) * 1.6).toFixed(1) + '% 0';
      var la = Math.round((205 + (ry - RY0) * 0.55 - (rx - RX0) * 0.9) * 2) / 2;
      if (la !== P3.la) { P3.la = la; disc.style.setProperty('--la', String(la)); }
      shadow.style.transform = 'translateX(' + (gx + P3.sl * 0.3 * side).toFixed(1) + 'px) scale(' + (1 - fy / 70).toFixed(3) + ',1)';
      shadow.style.opacity = (0.82 - fy / 45).toFixed(3);
      return busy;
    }

    // ================= 動態歌詞 =================
    var dl = el('div', 'dl'), vp = el('div', 'dl-vp'), trk = el('div', 'dl-trk'), empty = el('div', 'dl-empty'), ctl = el('div', 'dl-ctl');
    vp.appendChild(trk); dl.appendChild(vp); dl.appendChild(empty); dl.appendChild(ctl);
    ctl.innerHTML = '<span aria-hidden="true">清晰</span><input type="range" min="0" max="100" step="1" aria-label="歌詞模糊程度：左邊清晰、右邊模糊"><span aria-hidden="true">模糊</span>';
    var rng = ctl.querySelector('input');
    rng.value = String(Math.round(st.blur * 100));
    rng.style.setProperty('--v', rng.value + '%');
    rng.addEventListener('input', function () { st.blur = (+rng.value || 0) / 100; rng.style.setProperty('--v', rng.value + '%'); lsSet(LS_BLUR, String(st.blur)); layoutLyrics(); });
    ctl.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    var ly = { key: '', model: null, cur: -2, shift: 0, dragY: 0, vel: 0, browse: false, until: 0, need: false };

    var CREDIT = /^\s*[^\s:：，。,.!?！？]{1,16}\s*[:：]\s*\S/;
    function jsonCredit(ln) { try { var o = JSON.parse(ln); return (o.c || []).map(function (x) { return x.tx || ''; }).join('').trim(); } catch (e) { return ''; } }
    function parseLrc(txt, creds) {
      var out = [];
      String(txt || '').split('\n').forEach(function (ln) {
        ln = ln.trim();
        if (!ln) return;
        if (ln.charAt(0) === '{') { var c = jsonCredit(ln); if (c && creds) creds.push(c); return; }
        var re = /\[(\d+):(\d+(?:\.\d+)?)\]/g, m, times = [], text = ln.replace(re, '').trim();
        while ((m = re.exec(ln))) times.push(+m[1] * 60 + +m[2]);
        times.forEach(function (t) { out.push({ t: t, text: text }); });
      });
      out.sort(function (a, b) { return a.t - b.t; });
      return out;
    }
    // 拆成一格一格：中日韓一個字一格、英文一個字一格，標點黏在前一格，空白另外放
    function splitUnits(text) {
      var out = [], re = /(\s+)|([A-Za-z0-9\u00C0-\u024F'’-]+[^\sA-Za-z0-9\u00C0-\u024F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]*)|([\s\S])/g, m;
      while ((m = re.exec(text))) {
        if (m[1]) out.push({ text: m[1], sp: true });
        else if (m[2]) out.push({ text: m[2], w: 0.5 + m[2].length * 0.12 });
        else if (/[，。、！？：；,.!?;:…」』）)\]】〉》”’~～·]/.test(m[3]) && out.length && !out[out.length - 1].sp) out[out.length - 1].text += m[3];
        else out.push({ text: m[3], w: 1 });
      }
      return out;
    }
    function timeUnits(units, t0, t1) {
      var tot = 0, acc = 0, span = Math.max(0.2, t1 - t0);
      units.forEach(function (u) { if (!u.sp) tot += u.w; });
      units.forEach(function (u) {
        if (u.sp) { u.s = u.e = t0 + span * (acc / (tot || 1)); return; }
        u.s = t0 + span * (acc / tot); acc += u.w; u.e = t0 + span * (acc / tot);
      });
    }
    function lyKeyOf(so) {
      if (!so) return 'none';
      var r = so.lrRaw;
      return so.id + '|' + (r ? 'r' + String(r.yrc || '').length + ',' + String(r.lrc || '').length + ',' + String(r.tlyric || '').length + (r.pure ? 'p' : '') : 'n' + (so.lrLoaded ? 1 : 0)) + '|' + (so.lr ? so.lr.length + ':' + String((so.lr[so.lr.length - 1] || [])[1] || '').slice(0, 6) : '0');
    }
    function buildModel(so) {
      var model = { lines: [], creds: [], msg: '' };
      if (!so) { model.msg = '還沒有播放任何歌'; return model; }
      var r = so.lrRaw, lines = [], creds = model.creds;
      if (so.ncm && !r) { model.msg = so.lrLoaded ? '歌詞載入中⋯' : '暫時拿不到這首的歌詞'; return model; }
      if (r && r.yrc) {
        String(r.yrc).split('\n').forEach(function (ln) {
          ln = ln.trim();
          if (!ln) return;
          if (ln.charAt(0) === '{') { var c = jsonCredit(ln); if (c) creds.push(c); return; }
          var m = /^\[(\d+),(\d+)\](.*)$/.exec(ln);
          if (!m) return;
          var body = m[3], re = /\((\d+),(\d+),-?\d+\)/g, mm, us = [], prev = null, idx = 0, units = [];
          while ((mm = re.exec(body))) { if (prev) prev.text = body.slice(idx, mm.index); prev = { s: +mm[1] / 1000, e: (+mm[1] + +mm[2]) / 1000, text: '' }; us.push(prev); idx = re.lastIndex; }
          if (prev) prev.text = body.slice(idx);
          us.forEach(function (u) {
            var p = /^(\s*)([\s\S]*?)(\s*)$/.exec(u.text);
            if (p[1]) units.push({ text: p[1], sp: true, s: u.s, e: u.s });
            if (p[2]) units.push({ text: p[2], s: u.s, e: Math.max(u.e, u.s + 0.05) });
            if (p[3]) units.push({ text: p[3], sp: true, s: u.e, e: u.e });
          });
          var text = units.map(function (u) { return u.text; }).join('').trim();
          if (text) lines.push({ t: +m[1] / 1000, e: (+m[1] + +m[2]) / 1000, text: text, units: units });
        });
      }
      if (!lines.length) {
        var raw = r ? parseLrc(r.lrc, creds) : (so.lr || []).map(function (x) { return { t: +x[0] || 0, text: String(x[1] == null ? '' : x[1]).trim() }; });
        for (var i = 0; i < raw.length; i++) {
          var L = raw[i];
          if (!L.text) continue;
          var nt = i + 1 < raw.length ? raw[i + 1].t : Math.max(L.t + 4, so.d || 0);
          var units = splitUnits(L.text), n = 0;
          units.forEach(function (u) { if (!u.sp) n += u.w; });
          var end = L.t + Math.min(Math.max(0.3, nt - L.t), Math.max(1.6, n * 0.42 + 0.6));
          timeUnits(units, L.t, Math.max(L.t + 0.3, end - 0.06));
          lines.push({ t: L.t, e: end, text: L.text, units: units });
        }
      }
      while (lines.length && lines[0].text.length < 48 && CREDIT.test(lines[0].text)) creds.push(lines.shift().text);
      if (r && r.tlyric) {
        var tr = parseLrc(r.tlyric, null).filter(function (x) { return x.text; });
        if (tr.length) lines.forEach(function (L) {
          var best = null, bd = 0.8;
          tr.forEach(function (x) { var d = Math.abs(x.t - L.t); if (d < bd) { bd = d; best = x; } });
          if (best && best.text !== L.text) L.tr = best.text;
        });
      }
      var out = [], prevEnd = 0;
      lines.forEach(function (L, k) {
        if (/^[♪♫♬\s]+$/.test(L.text)) {   // 原本就寫「♪」：整段當間奏
          var nt2 = k + 1 < lines.length ? lines[k + 1].t : Math.max(L.e, so.d || 0);
          if (nt2 - L.t >= 2.5) out.push({ t: L.t, e: nt2, dots: true });
          prevEnd = nt2;
          return;
        }
        var gap0 = out.length ? Math.max(prevEnd, out[out.length - 1].e) : 0;
        if (L.t - gap0 >= (out.length ? 8 : 3.5)) out.push({ t: gap0 + (out.length ? 0.4 : 0), e: L.t, dots: true });
        out.push(L);
        prevEnd = L.e;
      });
      if (!out.some(function (L) { return !L.dots; })) {
        out = [];
        model.msg = r && r.pure ? '純音樂，請靜靜欣賞' : '這首歌沒有提供歌詞';
      }
      model.lines = out;
      return model;
    }
    function seekLine(k) {
      var L = ly.model && ly.model.lines[k];
      if (!L) return;
      if (ly.browse) exitBrowse();
      inst.setState({ pos: Math.max(0, L.t), playing: true });
      st.lastPos = -1;
      kick();
    }
    function renderLyrics(model) {
      trk.textContent = '';
      ly.model = model;
      ly.cur = -2;
      model.lines.forEach(function (L, k) {
        var e = el('div', 'dl-ln' + (L.dots ? ' dots' : ''));
        e.setAttribute('data-k', String(k));
        if (L.dots) {
          e.innerHTML = '<span class="dl-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
          L.dEls = e.querySelectorAll('i');
        } else {
          e.setAttribute('role', 'button');
          e.setAttribute('tabindex', '0');
          e.setAttribute('aria-label', L.text + (L.tr ? '（' + L.tr + '）' : '') + '，跳到這一句');
          var p = el('p', 'dl-m');
          L.units.forEach(function (u) {
            if (u.sp) { p.appendChild(document.createTextNode(u.text)); return; }
            var sp = el('span', 'dl-u');
            sp.textContent = u.text;
            u.el = sp; u.v = -1; u.done = false;
            p.appendChild(sp);
          });
          e.appendChild(p);
          if (L.tr) { var q = el('p', 'dl-t'); q.textContent = L.tr; e.appendChild(q); }
        }
        trk.appendChild(e);
        L.el = e;
      });
      if (model.creds.length) { var c = el('div', 'dl-cred'); c.textContent = model.creds.slice(0, 14).join('\n'); trk.appendChild(c); }
      empty.textContent = model.msg;
      empty.style.display = model.msg ? '' : 'none';
      ly.dragY = 0;
      trk.style.transition = 'none';
      trk.style.transform = 'translate3d(0,0,0)';
      ly.need = true;
    }
    trk.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var ln = e.target.closest && e.target.closest('.dl-ln');
      if (ln) { e.preventDefault(); seekLine(+ln.getAttribute('data-k')); }
    });
    function anchorY() { return (vp.clientHeight || 430) * 0.34; }
    function layoutLyrics(instant) {
      var m = ly.model;
      if (!m || !m.lines.length || !dl.isConnected) return;
      if (instant) trk.classList.add('nt');
      var k = ly.cur < 0 ? -1 : ly.cur, L = m.lines[Math.max(0, k)];
      if (!L || !L.el) return;
      var shift = anchorY() - (L.el.offsetTop + L.el.offsetHeight / 2);
      ly.shift = shift;
      var b = ly.browse || st.clear ? 0 : st.blur, step = b * 1.15, max = b * 5.5;
      for (var j = 0; j < m.lines.length; j++) {
        var M = m.lines[j], s = M.el.style, d = k < 0 ? j + 1 : j - k, ad = Math.abs(d), bl = Math.min(max, ad * step);
        s.setProperty('--d', (ly.browse || d <= 0 ? 0 : Math.min(d, 8) * 36) + 'ms');
        s.transform = 'translate3d(0,' + shift.toFixed(1) + 'px,0) scale(' + (d === 0 || st.clear ? 1 : 0.955) + ')';
        s.filter = bl > 0.1 ? 'blur(' + bl.toFixed(2) + 'px)' : 'none';
        s.opacity = d === 0 ? '1' : ly.browse ? '0.74' : String(ad === 1 ? 0.5 : ad === 2 ? 0.4 : 0.32);
        s.visibility = ly.browse || ad <= 12 ? '' : 'hidden';
        M.el.classList.toggle('on', d === 0);
      }
      if (instant) { void trk.offsetHeight; requestAnimationFrame(function () { trk.classList.remove('nt'); }); }
    }
    function lineAt(t) {
      var a = ly.model ? ly.model.lines : [], lo = 0, hi = a.length - 1, r = -1;
      while (lo <= hi) { var mid = (lo + hi) >> 1; if (a[mid].t <= t + 0.08) { r = mid; lo = mid + 1; } else hi = mid - 1; }
      return r;
    }
    function curTime() {
      var s = inst.state, so = st.so;
      if (!so) return 0;
      var n = inst._ncm, au = n && n.au;
      if (so.ncm && au && n.src && n.src() === so.ncm && au.readyState >= 2 && !au.paused && isFinite(au.currentTime)) return au.currentTime;
      var now = performance.now();
      if (s.pos !== st.lastPos || s.cur !== st.lastPosCur) { st.lastPos = s.pos; st.lastPosCur = s.cur; st.lastPosAt = now; }
      if (!s.playing || s.seeking) return s.pos;
      return s.pos + Math.min(0.3, (now - st.lastPosAt) / 1000);
    }
    function rubber(y) {
      var m = ly.model;
      if (!m || !m.lines.length) return 0;
      var f = m.lines[0].el, l = m.lines[m.lines.length - 1].el, a = anchorY();
      var hi = a - (f.offsetTop + f.offsetHeight / 2) - ly.shift, lo = a - (l.offsetTop + l.offsetHeight / 2) - ly.shift;
      if (y > hi) return hi + (y - hi) * 0.3;
      if (y < lo) return lo + (y - lo) * 0.3;
      return y;
    }
    function enterBrowse() { ly.browse = true; trk.style.transition = 'none'; layoutLyrics(); }
    function exitBrowse() {
      ly.browse = false; ly.vel = 0; ly.dragY = 0;
      trk.style.transition = st.reduce ? 'none' : 'transform .75s cubic-bezier(.2,1,.3,1)';
      trk.style.transform = 'translate3d(0,0,0)';
      layoutLyrics();
    }
    var ld = null;
    dl.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || !ly.model || !ly.model.lines.length) return;
      ld = { id: e.pointerId, y0: e.clientY, base: ly.dragY, moved: false, k: scaleOf(dl), hist: [[performance.now(), e.clientY]] };
      ly.vel = 0;
    });
    dl.addEventListener('pointermove', function (e) {
      if (!ld || e.pointerId !== ld.id) return;
      var dy = (e.clientY - ld.y0) / ld.k;
      if (!ld.moved && Math.abs(dy) < 7) return;
      if (!ld.moved) { ld.moved = true; try { dl.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ } if (!ly.browse) enterBrowse(); }
      ly.dragY = rubber(ld.base + dy);
      trk.style.transform = 'translate3d(0,' + ly.dragY.toFixed(1) + 'px,0)';
      ld.hist.push([performance.now(), e.clientY]);
      if (ld.hist.length > 6) ld.hist.shift();
      ly.until = performance.now() + 2600;
    });
    function upLyr(e) {
      if (!ld || e.pointerId !== ld.id) return;
      var d = ld;
      ld = null;
      if (!d.moved) {
        if (e.type !== 'pointerup') return;
        var ln = e.target && e.target.closest ? e.target.closest('.dl-ln') : null;
        if (ln && !ln.classList.contains('dots')) seekLine(+ln.getAttribute('data-k'));
        return;
      }
      var a = d.hist[0], b = d.hist[d.hist.length - 1], dt = (b[0] - a[0]) / 1000;
      ly.vel = dt > 0 && performance.now() - b[0] < 90 ? clamp(((b[1] - a[1]) / d.k) / dt, -2600, 2600) : 0;
      ly.until = performance.now() + 2600;
      kick();
    }
    dl.addEventListener('pointerup', upLyr);
    dl.addEventListener('pointercancel', upLyr);

    function lyricFrame(t, dt, now) {
      var m = ly.model;
      if (!m || !m.lines.length) return false;
      var busy = false, inst0 = false;
      if (ly.need) { ly.need = false; ly.cur = -2; inst0 = true; }
      var k = lineAt(t);
      if (k !== ly.cur) { ly.cur = k; layoutLyrics(inst0); }
      if (ly.browse && !ld) {
        if (Math.abs(ly.vel) > 4 && !st.reduce) {
          ly.dragY = rubber(ly.dragY + ly.vel * dt);
          ly.vel *= Math.pow(0.925, dt * 60);
          trk.style.transform = 'translate3d(0,' + ly.dragY.toFixed(1) + 'px,0)';
          ly.until = now + 2600;
        }
        if (now > ly.until) exitBrowse();
        busy = true;
      } else if (ld) busy = true;
      var L = m.lines[k], playing = !!(st.so && inst.state.playing);
      if (!L) return busy || playing;
      if (L.dots) {
        var pr = clamp((t - L.t) / Math.max(0.5, L.e - L.t), 0, 1);
        for (var i = 0; i < 3; i++) { var on = pr > (i + 0.6) / 3.4; if (L.dEls[i].__on !== on) { L.dEls[i].__on = on; L.dEls[i].classList.toggle('lit', on); } }
        return busy || playing;
      }
      if (st.clear) return busy || playing;
      for (var j = 0; j < L.units.length; j++) {
        var u = L.units[j];
        if (!u.el) continue;
        var p = t <= u.s ? 0 : t >= u.e ? 1 : (t - u.s) / (u.e - u.s), v = Math.round(p * 130);
        if (v !== u.v) {
          u.v = v;
          u.el.style.setProperty('--p', String(v));
          var done = p >= 1;
          if (done !== u.done) { u.done = done; u.el.classList.toggle('s', done); }
        }
      }
      return busy || playing;
    }

    // ================= 封面背景、取色 =================
    var bdw = el('div', 'm3d-bdw'), bdA = el('div', 'm3d-bd'), bdB = el('div', 'm3d-bd'), bd = { url: '', front: bdA };
    bdw.style.cssText = 'position:absolute;inset:0';
    bdw.appendChild(bdA); bdw.appendChild(bdB);
    function setBackdrop(url) {
      if (url === bd.url) return;
      bd.url = url;
      if (!url) { bdA.classList.remove('on'); bdB.classList.remove('on'); return; }
      var nx = bd.front === bdA ? bdB : bdA, im = new Image();
      im.onload = function () {
        if (bd.url !== url) return;
        nx.style.backgroundImage = 'url("' + url + '")';
        nx.classList.add('on');
        (nx === bdA ? bdB : bdA).classList.remove('on');
        bd.front = nx;
      };
      im.src = url;
    }
    function wantPal(so) {
      var n = inst._ncm;
      if (!so || !so.pic || so.palAsked || !n || typeof n.call !== 'function') return;
      so.palAsked = 1;
      n.call('/api/pal', { u: so.pic }).then(function (d) {
        var c = d && d.c;
        if (!c || !HEX.test(c[0]) || !HEX.test(c[1])) return;
        so.c = [c[0].toUpperCase(), c[1].toUpperCase()];
        if (HEX.test(c[2])) so.c2 = c[2].toUpperCase();
        if (st.albumSo === so) paintColors(so);
        inst.setState({});
      }).catch(function () { /* 舊版雲端沒有這個接口：維持原本的顏色 */ });
    }

    // ================= 場景 =================
    var cvs = el('canvas', 'm3d-scn'), sc = { kind: 'none', parts: [], ctx: null, w: 0, h: 0 };
    function sprite(col, size, soft) {
      var c = document.createElement('canvas'), g = c.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
      c.width = c.height = size;
      gr.addColorStop(0, col); gr.addColorStop(soft, col.replace(/[\d.]+\)$/, '0.55)')); gr.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = gr; g.fillRect(0, 0, size, size);
      return c;
    }
    var SNOW = null, FLY = null, PETAL = null;
    function petalSprite(c1, c2) {
      var c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = 32; c.height = 32;
      var gr = g.createLinearGradient(16, 2, 16, 30);
      gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(16, 2); g.bezierCurveTo(29, 8, 26, 25, 16, 30); g.bezierCurveTo(6, 25, 3, 8, 16, 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.ellipse(13, 12, 3, 7, -0.3, 0, 6.2832); g.fill();
      return c;
    }
    function spawn(kind, initial) {
      var R = Math.random, z = R();
      if (kind === 'snow') return { x: R() * VW, y: initial ? R() * VH : -8, r: 0.9 + z * 2.6, vy: 15 + z * 38, sw: 5 + R() * 16, ph: R() * 6.28, f: 0.35 + R() * 0.8, a: 0.35 + z * 0.55 };
      if (kind === 'petal') return { x: R() * (VW + 60) - 60, y: initial ? R() * VH : -20, s: 8 + z * 9, vy: 20 + R() * 26, vx: 9 + R() * 20, rot: R() * 6.28, vr: (R() - 0.5) * 2.4, ph: R() * 6.28, fl: R() * 6.28, vf: 1.1 + R() * 2.1, i: (R() * 3) | 0, a: 0.55 + z * 0.4 };
      if (kind === 'sand') return { x: initial ? R() * VW : -6, y0: VH * (0.28 + 0.72 * Math.pow(R(), 0.6)), amp: 6 + R() * 26, ph: R() * 6.28, k: 0.006 + R() * 0.012, v: 40 + z * 130, s: 0.8 + z * 1.5, a: 0.32 + z * 0.6, c: ['#F2D6A2', '#E3B677', '#FFE9C2'][(R() * 3) | 0] };
      if (kind === 'firefly') return { x: R() * VW, y: 150 + R() * (VH - 200), ph: R() * 6.28, sp: 0.25 + R() * 0.55, r: 1.6 + R() * 1.8, ax: R() * 6.28, ay: R() * 6.28, mx: 18 + R() * 30, my: 14 + R() * 26 };
      return null;
    }
    function sceneInit(kind) {
      sc.kind = kind;
      sc.parts = [];
      var n = { snow: 72, petal: 24, sand: 170, firefly: 26 }[kind] || 0;
      if (kind === 'snow' && !SNOW) SNOW = sprite('rgba(255,255,255,1)', 32, 0.35);
      if (kind === 'firefly' && !FLY) FLY = sprite('rgba(255,236,160,1)', 48, 0.18);
      if (kind === 'petal' && !PETAL) PETAL = [petalSprite('#FFE3EC', '#F59AB6'), petalSprite('#FFF4F7', '#F7C2D2'), petalSprite('#FFD3E2', '#E9799E')];
      for (var i = 0; i < n; i++) sc.parts.push(spawn(kind, true));
      cvs.style.display = kind === 'none' ? 'none' : '';
      if (sc.ctx) sc.ctx.clearRect(0, 0, VW, VH);
      sc.w = 0;
    }
    function sceneSize() {
      var r = cvs.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      var dpr = Math.min(2, window.devicePixelRatio || 1), bw = Math.round(r.width * dpr), bh = Math.round(r.height * dpr);
      if (cvs.width !== bw || cvs.height !== bh) { cvs.width = bw; cvs.height = bh; }
      sc.ctx = cvs.getContext('2d');
      sc.ctx.setTransform(bw / VW, 0, 0, bh / VH, 0, 0);
      sc.ctx.lineCap = 'round';
      sc.w = bw;
      return true;
    }
    function sceneFrame(dt, tm) {
      if (!sc.w && !sceneSize()) return;
      var g = sc.ctx, P = sc.parts, i, p, x, y;
      g.clearRect(0, 0, VW, VH);
      if (sc.kind === 'snow') {
        for (i = 0; i < P.length; i++) {
          p = P[i]; p.y += p.vy * dt;
          if (p.y > VH + 8) { P[i] = spawn('snow'); continue; }
          x = p.x + Math.sin(tm * p.f + p.ph) * p.sw;
          g.globalAlpha = p.a; g.drawImage(SNOW, x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
        }
      } else if (sc.kind === 'petal') {
        for (i = 0; i < P.length; i++) {
          p = P[i]; p.y += p.vy * dt; p.x += (p.vx + Math.sin(tm * 0.9 + p.ph) * 12) * dt; p.rot += p.vr * dt; p.fl += p.vf * dt;
          if (p.y > VH + 20 || p.x > VW + 30) { P[i] = spawn('petal'); continue; }
          g.save(); g.globalAlpha = p.a; g.translate(p.x, p.y); g.rotate(p.rot); g.scale(0.25 + 0.75 * Math.abs(Math.cos(p.fl)), 1);
          g.drawImage(PETAL[p.i], -p.s / 2, -p.s / 2, p.s, p.s); g.restore();
        }
      } else if (sc.kind === 'sand') {
        for (i = 0; i < P.length; i++) {
          p = P[i]; p.x += p.v * dt;
          if (p.x > VW + 6) { P[i] = spawn('sand'); continue; }
          var len = 3 + p.v * 0.07, x0 = p.x - len;
          y = p.y0 + Math.sin(p.x * p.k + p.ph + tm * 0.7) * p.amp;
          g.globalAlpha = p.a * (0.65 + 0.35 * Math.sin(tm * 3 + p.ph)); g.strokeStyle = p.c; g.lineWidth = p.s;
          g.beginPath(); g.moveTo(x0, p.y0 + Math.sin(x0 * p.k + p.ph + tm * 0.7) * p.amp); g.lineTo(p.x, y); g.stroke();
        }
      } else if (sc.kind === 'firefly') {
        for (i = 0; i < P.length; i++) {
          p = P[i];
          x = p.x + Math.sin(tm * p.sp + p.ax) * p.mx; y = p.y + Math.cos(tm * p.sp * 0.8 + p.ay) * p.my;
          g.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tm * 1.8 * p.sp + p.ph)); g.drawImage(FLY, x - p.r * 4, y - p.r * 4, p.r * 8, p.r * 8);
        }
      }
      g.globalAlpha = 1;
    }
    function setScene(k) { st.scene = k; lsSet(LS_SCENE, k); inst.setState({}); check(); }
    window.addEventListener('resize', function () { sc.w = 0; ly.need = true; kick(); });

    // ================= 接上設計稿 =================
    var origVals = inst.renderVals;
    inst.renderVals = function () {
      var v = origVals.apply(this, arguments);
      try {
        v.lyr = [];   // 歌詞列表由這裡畫；原本的按鈕不產生（也就不會被 componentDidUpdate 捲動）
        if (v.fp) {
          var fp = Object.assign({}, v.fp, { lyrNone: false });
          if (st.bdOn) { fp.blobOp = (+fp.blobOp || 0) * 0.55; fp.blobOp2 = (+fp.blobOp2 || 0) * 0.55; fp.blobOp3 = (+fp.blobOp3 || 0) * 0.5; }
          v.fp = fp;
        }
        if (Array.isArray(v.skinRows)) v.skinRows = v.skinRows.concat([{ n: '場景', opts: inst.chips(SCENES, st.scene, setScene) }]);
      } catch (e) { /* 略過 */ }
      return v;
    };

    var raf = 0, lastTs = 0;
    function kick() {
      if (raf || !(st.albumOn || st.lyrOn || (sc.kind !== 'none' && st.open))) return;
      lastTs = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function frame() {
      raf = 0;
      var now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000)), tm = now / 1000, busy = false;
      lastTs = now;
      try {
        if (st.albumOn && stage.isConnected) busy = albumFrame(dt, tm, now) || busy;
        if (st.lyrOn && dl.isConnected) busy = lyricFrame(curTime(), dt, now) || busy;
        if (sc.kind !== 'none' && st.open && cvs.isConnected) { sceneFrame(dt, tm); busy = true; }
      } catch (e) { console.warn('[music-3d]', e); }
      if (busy && st.open) raf = requestAnimationFrame(frame);
    }
    function heroOf(so) { return so || inst.song(13) || (inst.SONGS || [])[0] || null; }
    function onSong(so) {
      if (heroOf(so) === st.albumSo && st.swapPh === 0) return;
      if (!st.albumOn || !st.albumSo || st.reduce) { st.swapPh = 0; P3.sw = 0; P3.sc = 1; buildAlbum(so); return; }
      st.pending = so;
      if (st.swapPh !== 1) { st.swapPh = 1; st.swapT0 = performance.now(); }
    }
    // 把自己的畫面放進模板的空位（模板切換模式、開關歌詞時空位會重建，這裡馬上補回去）
    function mount() {
      var hb = document.getElementById('m3dbg'), hf = document.getElementById('m3dfx'), h3 = document.getElementById('m3d'), hl = document.getElementById('mlyr');
      if (hb && bdw.parentNode !== hb) hb.appendChild(bdw);
      if (hf && cvs.parentNode !== hf) { hf.appendChild(cvs); sc.w = 0; }
      if (h3 && stage.parentNode !== h3) {
        h3.appendChild(stage);
        var so = inst.song(inst.state.cur) || null;
        st.so = so;
        if (st.albumSo !== heroOf(so)) { st.swapPh = 0; P3.sw = 0; P3.sc = 1; buildAlbum(so); }
        kick();
      }
      if (hl) {
        if (!hl.classList.contains('yw-dl')) hl.classList.add('yw-dl');
        if (dl.parentNode !== hl) { hl.appendChild(dl); ly.need = true; kick(); }
        if (hl.scrollTop) hl.scrollTop = 0;
      }
      return { h3: h3, hl: hl };
    }
    function check() {
      var s = inst.state, so = inst.song(s.cur) || null, P = s.pl || {};
      st.reduce = !!(s.fx && s.fx.reduce) || !!(mq && mq.matches) || lsGet('warmth.lowpower') === '1';
      st.clear = !!(s.fx && s.fx.clear);
      st.open = !!s.open && !document.hidden;
      var m = mount(), h3 = m.h3, hl = m.hl;
      st.albumOn = !!h3 && st.open;
      st.lyrOn = !!hl && st.open;
      dl.classList.toggle('clear', st.clear);
      if (so !== st.so) { st.so = so; if (h3) onSong(so); else st.albumSo = null; }
      else if (h3 && st.albumSo && st.swapPh === 0 && st.albumKey !== st.albumSo.id + '|' + (st.albumSo.c || []).join(',')) paintColors(st.albumSo);
      if (h3 && st.albumSo && st.swapPh === 0) discLook(st.albumSo);
      if (st.open && so) { recordLook('m3dvr', so); recordLook('m3dvs', so); }
      var key = lyKeyOf(so);
      if (key !== ly.key) { ly.key = key; renderLyrics(buildModel(so)); }
      var url = so && so.pic && P.bg !== 'solid' ? picUrl(so.pic, 160) : '';
      setBackdrop(url);
      bdw.classList.toggle('run', st.open && !st.reduce);
      if (st.bdOn !== !!url) { st.bdOn = !!url; inst.setState({}); }
      wantPal(so);
      var want = st.open && !st.reduce ? st.scene : 'none';
      if (want !== sc.kind) sceneInit(want);
      kick();
    }
    setInterval(check, 250);
    if (window.MutationObserver) new MutationObserver(function () { try { mount(); } catch (e) { /* 略過 */ } }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    check();
    inst.setState({});
  }
})();
