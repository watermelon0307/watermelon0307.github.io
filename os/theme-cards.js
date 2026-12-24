/* 整套主題的小預覽與「這套會換什麼」的小圖（介面工作室第一頁）。畫的都是真的東西：這套自己的桌布（縮好的小圖）、
   圖示庫畫的圖示、氣泡造型庫畫的氣泡、元件庫的開關、主畫面大時鐘的字，跟按「套用」之後看到的一樣。
   window.YWThemeCards：
     card(id, o)   一張主題卡的內容；o ＝ { wall, h（字色）, clock, ic { style, shape, deco, color }, b（氣泡顏色＋造型）, tail, parts, text: [對方, 我] }
     mini(k, o)    清單裡一格小圖；k ＝ wall／cs／bubble／parts／icons／clock／deco／tone
     name(k, v)    這一格的名字（給「原本 → 換成」那行字） */
(function () {
  'use strict';
  if (window.YWThemeCards) return;
  var CLOCK = { '': "-apple-system,BlinkMacSystemFont,'PingFang TC',sans-serif;font-weight:400", sans: "-apple-system,BlinkMacSystemFont,'PingFang TC',sans-serif;font-weight:300", didone: "'WarmthDidone','Playfair Display',Georgia,serif;font-weight:900" };
  var CLOCKN = { '': '跟著圖示', sans: '細黑', didone: '粗襯線' };
  var DECO = { none: '不戴', white: '白邊', grad: '夢幻', rainbow: '虹彩', gold: '鎏金', neon: '霓虹', dash: '虛線', dot: '點點', double: '雙圈', lace: '蕾絲', sakura: '櫻花' };
  // 聊天排版的名字：聊天主題的程式還沒載入時用（tools/look-test/theme-walls.test.mjs 會跟 chat-styles.js 對）
  var CS = { warmth: '餘溫', glass: '清透', letter: '紙間', lace: '蕾絲', pixel: '像素', rain: '雨霧', mono: '黑白', riso: '藍印', ribbon: '緞帶', tide: '水影', syrup: '滴糖・莓', syrupmint: '滴糖・薄荷', onyx: '黑糖', curtain: '窗紗', snow: '雪站', street: '夜街', grove: '綠影', chapel: '聖堂', custard: '奶油', pocket: '掌機', soda: '汽水', green: '微信', sky: 'QQ', ink: 'X（推特）', butter: 'KakaoTalk', plane: 'Telegram', lime: 'LINE', dusk: 'Instagram', night: 'Discord', mint: 'WhatsApp', sprout: '萌芽', doodle: '塗鴉', tears: '淚滴', dialup: '撥接年代', skywin: '藍窗', candywin: '粉雲視窗', capsule: '糖衣夢', scrapdot: '黑白剪貼・圓點', scrapbow: '黑白剪貼・緞帶', crystal: '紫晶信箋', bluefly: '藍蝶', jadedesk: '墨綠手稿', liquid: '液態' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function by(list, id) { for (var i = 0; list && i < list.length; i++) if (list[i].id === id || list[i].k === id) return list[i]; return null; }
  function icon(app, ic) {
    var I = window.WarmthIcons; if (!I) return '<i class="tc-ic"></i>';
    var u = ''; try { u = I.url(app, Object.assign({}, I.DEFAULTS, ic, { apps: {}, label: false }), {}); } catch (e) { u = ''; }
    return '<i class="tc-ic"' + (u ? ' style="background-image:url(&quot;' + esc(u) + '&quot;)"' : '') + '></i>';
  }
  function bubbles(o, text) {
    var X = window.YWBubbleShapes, b = o.b || {};
    if (X && b.shape) return X.sample(b.shape, Object.assign({}, o.c, { r: Math.min(b.r, 14), pad: 6 }), { tail: b.tail, text: text });
    var r = Math.min(+b.r || 12, 12), c = o.c || {};
    return '<i class="tc-b" style="background:' + esc(c.thBg) + ';color:' + esc(c.thInk) + ';border-radius:' + r + 'px ' + r + 'px ' + r + 'px 4px">' + esc(text[0]) + '</i><i class="tc-b me" style="background:' + esc(c.miBg) + ';color:' + esc(c.miInk) + ';border-radius:' + r + 'px ' + r + 'px 4px ' + r + 'px">' + esc(text[1]) + '</i>';
  }
  function parts(p) { return ['btn', 'sw', 'card', 'av', 'chip'].map(function (k) { return p && p[k] ? ' data-ywp-' + k + '="' + esc(p[k]) + '"' : ''; }).join(''); }
  function card(o) {
    return '<span class="tc-w" style="background:' + esc(o.wall) + '"></span><span class="tc-ck" style="color:' + esc(o.h) + ';font-family:' + CLOCK[o.clock || ''] + (o.h === '#FFFFFF' ? ';text-shadow:0 1px 6px rgba(0,0,0,.35)' : '') + '">20:31</span>' +
      '<span class="tc-ics">' + ['chat', 'photos', 'music', 'mail'].map(function (a) { return icon(a, o.ic); }).join('') + '</span>' +
      '<span class="tc-m">' + bubbles(o, ['晚安', '好夢']) + '</span>' +
      '<span class="tc-p" data-ywp-scope=""' + parts(o.parts) + ' style="--wk-acc:' + esc(o.ac) + ';--wk-acc-fill:' + esc(o.ac) + ';--wk-primary:' + esc(o.ac) + ';--wk-on-primary:' + esc(o.on) + '"><i class="yv-sw on" data-ywp="sw" style="--ywp-h:17px"><b></b></i></span>';
  }
  function mini(k, o) {
    if (k === 'wall') return '<span class="tk-i" style="background:' + esc(o.wall) + '"></span>';
    if (k === 'icons') return '<span class="tk-i b">' + icon('chat', o.ic) + '</span>';
    if (k === 'clock') return '<span class="tk-i t" style="font-family:' + CLOCK[o.clock || ''] + '">31</span>';
    if (k === 'bubble') return '<span class="tk-i p"><i style="background:' + esc(o.c.thBg) + '"></i><i style="background:' + esc(o.c.miBg) + '"></i></span>';
    if (k === 'parts') return '<span class="tk-i b" data-ywp-scope=""' + parts(o.parts) + '><i class="yv-sw on" data-ywp="sw" style="--ywp-h:18px"><b></b></i></span>';
    if (k === 'deco') { var V = window.YWStudioView; return '<span class="tk-i b"><span class="tk-av"><u style="' + esc(V ? V.frameCss(o.deco) : '') + '"></u></span></span>'; }
    if (k === 'tone') return '<span class="tk-i n" data-tpv="' + esc(o.tone) + '"><i></i></span>';
    return '<span class="tk-i cs-pv" data-cs-pv="' + esc(o.cs) + '" data-cs-kit="' + esc(o.csKit || '') + '"><span class="pr"><i class="t"></i><i class="bt"></i><i class="bm"></i><i class="in"></i></span></span>';
  }
  function name(k, v) {
    if (k === 'cs') { var W = window.WCS, x = W && by(W.list, v); return x ? W.nameOf(x) : CS[v] || '你選的那款'; }
    if (k === 'clock') return CLOCKN[v || ''] || '';
    if (k === 'deco') return DECO[v || 'none'] || '你選的';
    if (k === 'icons') { var I = window.WarmthIcons, s = I && by(I.STYLES, v.style); return s ? s.n : v.style === 'design' ? '原本的' : '你選的'; }
    if (k === 'parts') { var P = window.YWParts, S = P && P.setOf(v || {}); return S ? S.n : '你配的'; }
    if (k === 'bubble') { var B = window.YWBubbleShapes; return !v || v.preset === 'follow' && !v.shape ? '跟著主題' : v.shape && B ? B.name(v.shape) : '你調的'; }
    return '';
  }
  // 樣式跟著這支檔案走：只有打開介面工作室的主題頁才會有
  var st = document.createElement('style'); st.id = 'yw-theme-cards';
  st.textContent = [
    '#sdroot .th-pv{height:auto;aspect-ratio:10/11;padding:0;display:block;isolation:isolate;container-type:inline-size}',
    '#sdroot :is(.th-pv,.tc-pv)>*{position:absolute}',
    '.tc-w{inset:0;z-index:-1}',
    '#sdroot .th-pv>.ck{left:auto;right:8px;top:8px;bottom:auto;z-index:2}',
    '.tc-ck{left:11px;top:9px;font-size:27px;font-size:min(27px,17cqw);line-height:1.12;letter-spacing:-.01em}',
    '.tc-ics{left:11px;right:11px;top:46px;top:min(46px,28cqw);display:grid;grid-template-columns:repeat(4,1fr);gap:7px}',
    '.tc-ic{display:block;aspect-ratio:1;background:center/contain no-repeat}',
    '.tc-m{left:9px;right:9px;bottom:10px;display:flex;flex-direction:column;gap:5px;font-size:11.5px;font-size:min(11.5px,7.4cqw);line-height:1.3;pointer-events:none}#sdroot .tc-m .bsh{font-size:inherit;line-height:inherit;gap:5px;max-width:none;align-self:stretch}#sdroot .tc-m :is(.bsh-r,.bsh-b){white-space:nowrap;max-width:none}#sdroot .tc-m .bsh-b{flex:none}',
    '.tc-m .tc-b,.tc-m>*{align-self:flex-start;max-width:78%}.tc-m .tc-b{font-style:normal;padding:5px 10px}.tc-m .me{align-self:flex-end}',
    '.tc-p{left:12px;bottom:12px;display:flex}',
    '#sdroot .kitc{grid-column:1/-1;padding:14px 14px 6px;border-radius:18px;background:var(--wk-surface);box-shadow:var(--wk-edge),var(--wk-shadow)}',
    '#sdroot .kitc>b{display:block;font-size:15px;line-height:21px}#sdroot .kitc>small{display:block;font-size:12.5px;line-height:18px;color:var(--wk-ink-2);margin:1px 0 6px}',
    '#sdroot .kit-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));column-gap:22px}',
    '#sdroot .kit-r{display:flex;align-items:center;gap:11px;width:100%;min-height:54px;padding:5px 0;text-align:left;color:var(--wk-ink);border-top:1px solid var(--wk-line)}',
    '#sdroot .kit-t{flex:1;min-width:0;display:grid}#sdroot .kit-t b{font-size:14px;line-height:19px;font-weight:600}',
    '#sdroot .kit-t small{font-size:12px;line-height:17px;color:var(--wk-ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#sdroot .kit-t small em{font-style:normal;color:var(--wk-ink);font-weight:600}',
    '#sdroot .kit-r .kit-sw{flex:none;position:relative;width:46px;height:28px;border-radius:14px;background:var(--wk-well);box-shadow:var(--wk-inset-deep);transition:background .2s}',
    '#sdroot .kit-r .kit-sw::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:11px;background:var(--wk-cap);box-shadow:var(--wk-puff);transition:transform .3s var(--wk-spring)}',
    '#sdroot .kit-r[aria-checked=true] .kit-sw{background:var(--wk-acc-fill)}#sdroot .kit-r[aria-checked=true] .kit-sw::after{transform:translateX(18px)}',
    '#sdroot .kit-b{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--wk-line);font-size:12.5px;line-height:18px;color:var(--wk-ink-2)}',
    '#sdroot .tk-i{position:relative;flex:none;width:38px;height:38px;border-radius:11px;overflow:hidden;display:grid;place-items:center;background:var(--wk-surface-2);box-shadow:inset 0 0 0 1px var(--wk-line)}',
    '#sdroot .tk-i.b{background:none;box-shadow:none;overflow:visible}#sdroot .tk-i .tc-ic{width:34px}',
    '#sdroot .tk-i.t{font-size:18px;color:var(--wk-ink)}#sdroot .tk-i.p{display:block}#sdroot .tk-i.p i{position:absolute;left:5px;top:7px;width:21px;height:10px;border-radius:5px;box-shadow:0 0 0 .5px rgba(0,0,0,.12)}#sdroot .tk-i.p i+i{left:12px;top:21px}',
    '#sdroot .tk-i.n{background:var(--wk-bg)}#sdroot .tk-i.n i{width:20px;height:20px;border-radius:7px;background:var(--wk-acc);box-shadow:0 0 0 4px var(--wk-surface-solid)}',
    '.tk-av{position:relative;width:28px;height:28px;border-radius:50%;background:linear-gradient(140deg,#C9A7A0,#8C86B8)}.tk-av u{position:absolute;inset:-3px;border-radius:50%;box-sizing:border-box}',
    '@media (min-width:720px){#sdroot .g2:has(.kitc){grid-auto-flow:dense}}'
  ].join('\n');
  document.head.appendChild(st);
  window.YWThemeCards = { card: card, mini: mini, name: name, CS: CS, CLOCK: CLOCK };
})();
