/* 時光番茄鐘的圖（os/timelab-art.js，window.TLArt）：像素寵物／冒險者／每月 BOSS 的點陣圖、八個專注場景、各種線條圖示。
 * 點陣圖用字串畫（一個字元一格，'.' 是透明），輸出成 crispEdges 的 SVG，放大不會糊。 */
(function () {
  'use strict';
  function px(map, pal, cls) {
    var h = map.length, w = map[0].length, out = '';
    for (var y = 0; y < h; y++) {
      var row = map[y], x = 0;
      while (x < w) {
        var c = row[x];
        if (c === '.' || !pal[c]) { x++; continue; }
        var x0 = x; while (x < w && row[x] === c) x++;
        out += '<rect x="' + x0 + '" y="' + y + '" width="' + (x - x0) + '" height="1" fill="' + pal[c] + '"/>';
      }
    }
    return '<svg class="px ' + (cls || '') + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' + out + '</svg>';
  }
  var K = '#3B302A';
  var PET = {
    cat: [['..k......k..', '.kwk....kwk.', '.kwok..kowk.', '.kwwwkkwwwk.', 'kwwwwwwwwwwk', 'kwwekwwkewwk', 'kwwwwnnwwwwk', '.kwwwwwwwwk.', '.kwwkwwkwwk.', '..kk.kk.kk..'], { k: K, w: '#F6DDB8', o: '#F0A8B8', e: '#2B2220', n: '#E9849A' }],
    bunny: [['...kk..kk...', '..kwk..kwk..', '..kok..kok..', '..kwk..kwk..', '.kwwwkkwwwk.', 'kwwwwwwwwwwk', 'kwekwwwwkewk', 'kwwwwnnwwwwk', '.kwwwwwwwwk.', '..kkk..kkk..'], { k: K, w: '#FFFFFF', o: '#F6B6C6', e: '#2B2220', n: '#F08AA2' }],
    owl: [['.k........k.', '.kk......kk.', '.kwkkkkkkwk.', 'kwyykwwkyywk', 'kwyekwwkeywk', 'kwwwwnnwwwwk', 'kwoooooooowk', 'kwoowooowowk', '.kwoooooowk.', '..kkn..nkk..'], { k: K, w: '#A77B55', y: '#F6E7C8', e: '#2B2220', n: '#F0A040', o: '#E8CFA8' }],
    slime: [['............', '.....kk.....', '....kwwk....', '...kwwwwk...', '..kwwhwwwk..', '.kwwwwwwwwk.', '.kwekwwkewk.', 'kwwwwnnwwwwk', 'kwwwwwwwwwwk', '.kkkkkkkkkk.'], { k: '#2F5B44', w: '#8EE0A8', h: '#E6FFF0', e: '#1F3A2C', n: '#F08AA2' }],
    fox: [['k..........k', 'kk........kk', 'kok......kok', 'kwwkkkkkkwwk', 'kwwwwwwwwwwk', 'kwekwwwwkewk', '.kwwoooowwk.', '..kwoonowk..', '...kwoowk...', '....kkkk....'], { k: K, w: '#F0954A', o: '#FFF4E6', e: '#2B2220', n: '#2B2220' }],
    dragon: [['.k.......k..', 'kgk.....kgk.', '.kgkkkkkgk..', '.kggggggggk.', 'kggeggggegk.', 'kggggggggggk', 'kgoooooogggk', '.kgggnggggkk', '..kgggggk.kk', '..kk..kk....'], { k: '#2B3A5C', g: '#7FB8F0', e: '#2B2220', o: '#FFE7A8', n: '#F08AA2' }]
  };
  var HERO = ['....hhhh....', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhsssssshh.', '.hsessssesh.', '..ssssmsss..', '...aoooooa..', '..oooaaooo..', '.soooooooos.', '..oooooooo..', '...bb..bb...', '..bbb..bbb..'];
  // 每十級換一套衣服
  var OUTFIT = [['#8FA98B', '#E3B76A'], ['#7FA3D6', '#F2D27A'], ['#C98BB8', '#F6E3A8'], ['#E07A6A', '#FFD27A'], ['#5E8C9E', '#B8F0E0'], ['#8B6FC8', '#FFD9F0'], ['#2F3A6A', '#FFD166'], ['#B83A5A', '#FFE3A8'], ['#1F2340', '#9FE3FF'], ['#F2EDE4', '#E3B76A']];
  var BOSSMAP = {
    dragon: ['k..........k', 'kk..kkkk..kk', '.kkkcccckkk.', '..kccccccck.', '.kcecccccek.', '.kcccccccck.', '.kcwkwkwkck.', 'kkcccccccckk', 'kcckddddkcck', 'kc.kddddk.ck', '...kcccck...', '...kk..kk...'],
    octo: ['....kkkk....', '..kkcccckk..', '.kcclcccclk.', '.kcccccccck.', 'kcceccccecck', 'kcccccccccck', '.kcccccccck.', 'kcckcckcckck', 'kc.kc.kc.kck', 'k..k..k..k.k', '............', '............'],
    witch: ['.....kk.....', '....kcck....', '...kccck....', '..kcccck....', 'kkkkkkkkkkkk', '..kssssssk..', '..ksesseskk.', '..kssssssk..', '.kccccccccck', 'kcccccccccck', 'kcccccccccck', '.kkkkkkkkkk.'],
    clock: ['...kkkkkk...', '.kkcccccckk.', '.kcwwwwwwck.', 'kcwwwwhwwwck', 'kcwwwwhwwwck', 'kcwwwwhhhwck', 'kcwwwwwwwwck', 'kcwewwwwewck', '.kcwwwwwwck.', '.kkcccccckk.', '..k.kkkk.k..', '.kk......kk.'],
    demon: ['.h........h.', '.hh......hh.', '..hkkkkkkh..', '.kcccccccck.', 'kcceccccecck', 'kcccccccccck', 'kccwkwwkwcck', '.kcccccccck.', '..kcccccck..', '.kccckkccck.', '.kck....kck.', '.kk......kk.'],
    cat: ['kk........kk', 'kck......kck', 'kcckkkkkkcck', 'kcccccccccck', 'kcecccccceck', 'kcccccncccck', '.kcccccccck.', '..kccgccck..', '.kccccccccck', 'kcccccccccck', 'kcck....kcck', 'kkk......kkk'],
    ghost: ['....kkkk....', '..kkcccckk..', '.kcccccccck.', '.kcccccccck.', 'kcceccccecck', 'kcccccccccck', 'kccccoocccck', 'kcccccccccck', 'kcccccccccck', 'kckcckkcckck', 'kk.kk..kk.kk', '............']
  };
  var BOSSTPL = ['dragon', 'octo', 'witch', 'clock', 'ghost', 'demon', 'ghost', 'dragon', 'ghost', 'witch', 'cat', 'ghost'];
  function shade(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; var m = function (v) { return Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))); }; return '#' + ((1 << 24) + (m(r) << 16) + (m(g) << 8) + m(b)).toString(16).slice(1); }

  var A = {
    pet: function (id) { var p = PET[id] || PET.cat; return px(p[0], p[1]); },
    hero: function (lv) { var o = OUTFIT[Math.min(9, Math.floor((Math.max(1, lv) - 1) / 10))]; return px(HERO, { h: '#5A3E2E', s: '#F6D7BE', e: '#2B2220', m: '#E9849A', o: o[0], a: o[1], b: '#4A3F35' }); },
    outfit: function (lv) { return OUTFIT[Math.min(9, Math.floor((Math.max(1, lv) - 1) / 10))]; },
    boss: function (month, color) { var m = BOSSMAP[BOSSTPL[month] || 'ghost']; return px(m, { k: '#2B2230', c: color, l: shade(color, 0.45), d: shade(color, 0.55), e: '#FFE45E', w: '#FFFFFF', s: '#F6D7BE', h: '#3A2B40', g: '#E3B76A', n: '#F08AA2', o: '#2B2230' }); }
  };

  // ---------- 場景 ----------
  function sv(s) { return '<svg viewBox="0 0 120 110" aria-hidden="true">' + s + '</svg>'; }
  var SC = {
    rain: { wall: 'linear-gradient(180deg,#E9DCC6,#DCCBB0)', desk: 'linear-gradient(180deg,#A47A55,#8A6243)', frame: '#7A5A40', day: 'linear-gradient(180deg,#B9C9D6,#D9E2E6)', night: 'linear-gradient(180deg,#2A3550,#41506E)', fx: 'rain',
      deco: sv('<rect x="10" y="8" width="100" height="86" rx="3" fill="#8A6243"/><rect x="14" y="12" width="92" height="24" fill="#6E4C33"/><rect x="14" y="40" width="92" height="24" fill="#6E4C33"/><rect x="14" y="68" width="92" height="22" fill="#6E4C33"/>' +
        '<g><rect x="17" y="15" width="7" height="21" fill="#E9A8B5"/><rect x="25" y="17" width="6" height="19" fill="#8FA98B"/><rect x="32" y="14" width="8" height="22" fill="#E3B76A"/><rect x="41" y="18" width="5" height="18" fill="#7FA3D6"/><rect x="50" y="16" width="7" height="20" fill="#C98BB8"/><rect x="60" y="20" width="12" height="5" fill="#F6E7C8" transform="rotate(-20 66 22)"/><rect x="80" y="15" width="7" height="21" fill="#8FA98B"/><rect x="88" y="17" width="6" height="19" fill="#E9A8B5"/>' +
        '<rect x="17" y="44" width="9" height="20" fill="#7FA3D6"/><rect x="27" y="46" width="6" height="18" fill="#E3B76A"/><rect x="40" y="43" width="7" height="21" fill="#E9A8B5"/><circle cx="70" cy="55" r="7" fill="#8FA98B"/><rect x="66" y="58" width="8" height="6" fill="#C98B6A"/><rect x="85" y="45" width="6" height="19" fill="#C98BB8"/><rect x="92" y="47" width="8" height="17" fill="#F6E7C8"/>' +
        '<rect x="18" y="72" width="30" height="5" fill="#E3B76A"/><rect x="20" y="77" width="26" height="5" fill="#8FA98B"/><rect x="18" y="82" width="30" height="6" fill="#E9A8B5"/><rect x="70" y="74" width="7" height="14" fill="#7FA3D6"/><rect x="78" y="72" width="6" height="16" fill="#E3B76A"/></g>') },
    cafe: { wall: 'linear-gradient(180deg,#FCE4E6,#F7D3D8)', desk: 'linear-gradient(180deg,#F6F0E6,#E8DCCB)', frame: '#E39AAC', day: 'linear-gradient(180deg,#CDE9F6,#FBEFF4)', night: 'linear-gradient(180deg,#3A3460,#6A5A86)', fx: '',
      deco: sv('<path d="M8 20h104" stroke="#E39AAC" stroke-width="2"/><g fill="#E39AAC"><path d="M10 20h12l-6 10z"/><path d="M34 20h12l-6 10z"/><path d="M58 20h12l-6 10z"/><path d="M82 20h12l-6 10z"/></g><g fill="#FFF7EE"><path d="M22 20h12l-6 10z"/><path d="M46 20h12l-6 10z"/><path d="M70 20h12l-6 10z"/><path d="M94 20h12l-6 10z"/></g>' +
        '<rect x="20" y="62" width="44" height="30" rx="4" fill="#FFF7EE"/><rect x="20" y="62" width="44" height="9" rx="4" fill="#F6B6C6"/><path d="M20 76h44" stroke="#F6B6C6" stroke-width="4"/><circle cx="33" cy="58" r="5" fill="#E2435E"/><circle cx="48" cy="57" r="5" fill="#E2435E"/><path d="M33 53l1-3M48 52l1-3" stroke="#6E9B5E" stroke-width="2"/>' +
        '<path d="M78 66h22v18a8 8 0 0 1-8 8h-6a8 8 0 0 1-8-8z" fill="#FFFFFF" stroke="#E39AAC" stroke-width="2"/><path d="M100 70h4a5 5 0 0 1 0 10h-4" fill="none" stroke="#E39AAC" stroke-width="2"/><path d="M84 60c-2-4 2-6 0-10M92 60c-2-4 2-6 0-10" stroke="#C9B8B0" stroke-width="2" fill="none" stroke-linecap="round"/>') },
    class: { wall: 'linear-gradient(180deg,#F3EAD6,#E8DCC0)', desk: 'linear-gradient(180deg,#C9A06B,#B08550)', frame: '#8C7A5A', day: 'linear-gradient(180deg,#F6C99A,#F9E3C2)', night: 'linear-gradient(180deg,#2E3558,#56507A)', fx: 'leaf',
      deco: sv('<rect x="6" y="14" width="108" height="62" rx="3" fill="#3F5E4E" stroke="#B08550" stroke-width="4"/><path d="M16 30h40M16 40h56M16 50h30" stroke="#F3EAD6" stroke-width="2" stroke-linecap="round" opacity=".85"/><text x="76" y="60" font-size="13" fill="#F6E7C8" font-family="sans-serif">E=mc²</text><rect x="20" y="76" width="18" height="4" fill="#F3EAD6"/>' +
        '<circle cx="96" cy="94" r="10" fill="#FFFDF7" stroke="#8C7A5A" stroke-width="2"/><path d="M96 88v6l4 2" stroke="#3B302A" stroke-width="1.6" fill="none"/>') },
    jelly: { wall: 'linear-gradient(180deg,#14385A,#0C2440)', desk: 'linear-gradient(180deg,#22486A,#183652)', frame: '#4F86A8', day: 'linear-gradient(180deg,#3FA2C8,#1E6A96)', night: 'linear-gradient(180deg,#123E66,#0A2340)', fx: 'bubble',
      deco: sv('<g opacity=".92"><path d="M30 40a18 16 0 0 1 36 0z" fill="#FFB8D8"/><path d="M34 40c0 10-4 14 0 24M42 40c0 12 4 16 0 28M50 40c0 10-4 16 0 26M58 40c0 12 4 14 0 22M62 40c0 8-3 10 0 18" stroke="#FFB8D8" stroke-width="2" fill="none"/></g>' +
        '<g opacity=".85"><path d="M78 22a13 11 0 0 1 26 0z" fill="#B8E8FF"/><path d="M81 22c0 8-3 10 0 18M88 22c0 9 3 12 0 20M95 22c0 8-3 11 0 18M101 22c0 7 2 9 0 14" stroke="#B8E8FF" stroke-width="1.8" fill="none"/></g>' +
        '<g opacity=".75"><path d="M84 70a9 8 0 0 1 18 0z" fill="#E8C8FF"/><path d="M87 70c0 6-2 8 0 13M93 70c0 7 2 9 0 14M99 70c0 6-2 8 0 12" stroke="#E8C8FF" stroke-width="1.5" fill="none"/></g>') },
    goth: { wall: 'linear-gradient(180deg,#2A1A26,#1C1018)', desk: 'linear-gradient(180deg,#3A2232,#2A1724)', frame: '#D8A877', day: 'linear-gradient(180deg,#B88AA8,#E8C2D4)', night: 'linear-gradient(180deg,#1A1028,#3A2046)', fx: 'rain',
      deco: sv('<path d="M60 92V40M44 92h32M60 40c-14 0-18-10-18-18M60 40c14 0 18-10 18-18M60 40V18" stroke="#D8A877" stroke-width="3" fill="none"/><rect x="38" y="12" width="8" height="12" fill="#FFF4E8"/><rect x="56" y="8" width="8" height="12" fill="#FFF4E8"/><rect x="74" y="12" width="8" height="12" fill="#FFF4E8"/>' +
        '<g fill="#FFD27A"><path d="M42 12c-2-3 2-6 0-8 3 2 4 5 0 8zM60 8c-2-3 2-6 0-8 3 2 4 5 0 8zM78 12c-2-3 2-6 0-8 3 2 4 5 0 8z"/></g><path d="M92 60c4-6 10-6 12-2 2-4 8-4 12 2-6-2-8 2-12 6-4-4-6-8-12-6z" fill="#F08DB5"/><path d="M6 70c4-6 10-6 12-2 2-4 8-4 12 2-6-2-8 2-12 6-4-4-6-8-12-6z" fill="#F08DB5" opacity=".7"/>') },
    neon: { wall: 'linear-gradient(180deg,#22264A,#171A36)', desk: 'linear-gradient(180deg,#30355E,#24284A)', frame: '#7FF6FF', day: 'linear-gradient(180deg,#8FB8FF,#FF9FCF)', night: 'linear-gradient(180deg,#120E2E,#3A1E58)', fx: 'rain',
      deco: sv('<rect x="14" y="16" width="92" height="34" rx="8" fill="none" stroke="#FF6FB5" stroke-width="3"/><text x="60" y="40" text-anchor="middle" font-size="17" font-weight="700" fill="#FF9FCF" font-family="sans-serif" letter-spacing="3">NEON</text>' +
        '<rect x="22" y="62" width="76" height="34" rx="4" fill="#0E1030" stroke="#7FF6FF" stroke-width="2"/><path d="M28 70h30M28 77h46M28 84h22" stroke="#7FF6C8" stroke-width="2"/><rect x="54" y="96" width="12" height="6" fill="#7FF6FF"/>') },
    rabbit: { wall: 'linear-gradient(180deg,#EEF3E2,#DCE7CC)', desk: 'linear-gradient(180deg,#B89270,#9C7756)', frame: '#8A7050', day: 'linear-gradient(180deg,#BFE3C8,#E8F4DA)', night: 'linear-gradient(180deg,#1F3A30,#3A5A48)', fx: 'leaf',
      deco: sv('<path d="M10 92h44" stroke="#8A7050" stroke-width="3"/><path d="M18 92v-12h16v12" fill="#C98B6A"/><path d="M26 80c-8-8-8-18 0-24 8 6 8 16 0 24z" fill="#7FA37A"/><path d="M26 80c-12-2-16-10-14-18 8 2 14 10 14 18zM26 80c12-2 16-10 14-18-8 2-14 10-14 18z" fill="#9BC38A"/>' +
        '<g transform="translate(70 50)"><ellipse cx="18" cy="34" rx="18" ry="14" fill="#FFFFFF"/><circle cx="18" cy="16" r="11" fill="#FFFFFF"/><path d="M12 8c-3-10-2-18 2-18s4 10 2 18zM22 8c-1-10 1-18 5-17s2 10-1 18z" fill="#FFFFFF"/><path d="M13 6c-2-7-1-12 1-12s2 6 1 12z" fill="#F6B6C6"/><circle cx="14" cy="15" r="1.6" fill="#3B302A"/><circle cx="22" cy="15" r="1.6" fill="#3B302A"/><circle cx="18" cy="19" r="1.4" fill="#F08AA2"/></g>') },
    star: { wall: 'linear-gradient(180deg,#1C2050,#121540)', desk: 'linear-gradient(180deg,#3B3C80,#2B2C66)', frame: '#E5C779', day: 'linear-gradient(180deg,#5A64C8,#9C8BE0)', night: 'linear-gradient(180deg,#0A0C24,#232A6A)', fx: 'star',
      deco: sv('<path d="M92 16a14 14 0 1 0 10 24 11 11 0 1 1-10-24z" fill="#FFF0B8"/><g transform="rotate(-12 34 40)"><rect x="18" y="30" width="34" height="22" rx="2" fill="#B6A9FF"/><path d="M35 30v22" stroke="#3B3C80" stroke-width="2"/><path d="M22 36h9M22 41h9M39 36h9M39 41h9" stroke="#3B3C80" stroke-width="1.4"/></g>' +
        '<g transform="rotate(10 78 76)"><rect x="64" y="66" width="30" height="20" rx="2" fill="#88D7EC"/><path d="M79 66v20" stroke="#3B3C80" stroke-width="2"/></g><g fill="#FFE9A8"><path d="M20 80l1.5 4 4 1.5-4 1.5L20 91l-1.5-4-4-1.5 4-1.5z"/><path d="M104 66l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/><path d="M60 14l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/></g>') }
  };
  A.SC = SC;
  A.scene = function (id, night) {
    var c = SC[id] || SC.rain, fx = '';
    if (c.fx === 'bubble') for (var i = 0; i < 7; i++) fx += '<i style="left:' + (8 + i * 13) + '%;animation-delay:' + (-i * 1.1).toFixed(1) + 's;width:' + (5 + (i % 3) * 3) + 'px;height:' + (5 + (i % 3) * 3) + 'px"></i>';
    if (c.fx === 'star') for (var j = 0; j < 9; j++) fx += '<i style="left:' + (6 + j * 10.5) + '%;top:' + (8 + (j * 37) % 60) + '%;animation-delay:' + (-j * 0.4).toFixed(1) + 's"></i>';
    if (c.fx === 'leaf') for (var k = 0; k < 5; k++) fx += '<i style="left:' + (20 + k * 18) + '%;animation-delay:' + (-k * 1.8).toFixed(1) + 's"></i>';
    var style = '--wall:' + c.wall + ';--desk:' + c.desk + ';--frame:' + c.frame + ';--sky:' + (night ? c.night : c.day);
    return { cls: 'fx-' + (c.fx || 'none') + (night ? ' night' : ''), style: style, html: '<div class="tl-sc-wall"></div><div class="tl-sc-sky">' + (c.fx === 'rain' ? '<i></i>' : '') + '</div><div class="tl-sc-deco">' + c.deco + '</div><div class="tl-sc-lamp"></div><div class="tl-sc-desk"></div><div class="tl-sc-fx">' + fx + '</div>' };
  };

  // ---------- 線條圖示 ----------
  A.IC = {
    focus: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M10 2.5h4',
    tasks: 'M4 6.5l2 2 3.5-3.5M12 7h8M4 13.5l2 2 3.5-3.5M12 14h8M5 20h.01M12 20h8',
    sound: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2zM20 14a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z',
    quest: 'M14.5 4.5l5 5-9 9-5-5zM4 20l3-3M12 7l5 5M3.5 15.5l5 5',
    stats: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    play: 'M8 5.5v13l10.5-6.5z', pause: 'M8 5v14M16 5v14', stop: 'M6.5 6.5h11v11h-11z', skip: 'M6 5.5l9 6.5-9 6.5zM18 5.5v13', reset: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.2 4.2L19 7', x: 'M6 6l12 12M18 6L6 18', edit: 'M4 20h4l10-10-4-4L4 16zM13.5 6.5l4 4', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
    full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', note: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0', chat: 'M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z', shield: 'M12 3.5l7 3v5.5c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6.5z',
    pal: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.9-.8 1.9-1.7 0-1.3-1.2-1.6-1.2-2.8 0-1 .8-1.7 1.9-1.7h2.1c2.3 0 3.8-1.6 3.8-3.9C20.5 6.7 16.7 3.5 12 3.5z',
    pixel: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', export: 'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v5.5h14V14', import: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 14v5.5h14V14',
    gem: 'M6 4h12l3 5-9 11L3 9zM3 9h18M9 4l3 16M15 4l-3 16', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
    // 陪讀動作
    read: 'M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v13c-3-1-5.5-1-8 1-2.5-2-5-2-8-1zM12 6.5v13', write: 'M4 20h4l10-10-4-4L4 16z', pc: 'M4 5h16v11H4zM2 19h20', tea: 'M5 9h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M9 3c-1 1.5 1 2.5 0 4M12.5 3c-1 1.5 1 2.5 0 4',
    tidy: 'M4 20h16M6 20V9h12v11M9 9V5h6v4', music: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', plant: 'M12 20v-8M12 12c-4 0-6-3-6-6 4 0 6 3 6 6zM12 14c4 0 6-3 6-6-4 0-6 3-6 6zM8 20h8',
    doze: 'M14 4h5l-5 6h5M8 10h4l-4 5h4M4 16h3l-3 4h3', wait: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    // 職業
    scholar: 'M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v13c-3-1-5.5-1-8 1-2.5-2-5-2-8-1zM12 6.5v13', lingo: 'M5 19L15 9M14 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM19 12l.6 1.4L21 14l-1.4.6L19 16l-.6-1.4L17 14l1.4-.6z',
    artist: 'M19.5 4.5c-2.6.4-6.3 3.4-9 7.2l2.3 2.3c3.8-2.7 6.8-6.4 6.7-9.5zM10 13c-2.5 0-4 1.5-4 4 0 1.2-.8 2-2 2.5 3 1.5 8 .5 8-4z', engineer: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
    writer: 'M16 3.5l4.5 4.5L9 19.5H4.5V15zM13.5 6l4.5 4.5', gardener: 'M5 19c0-8 6-14 14-14 0 8-6 14-14 14zM5 19l7-7', traveler: 'M7 3.5h10M7 20.5h10M8 3.5c0 5 8 5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 5-8 8.5s8 3.5 8 8.5', alchemist: 'M9.5 3.5h5M10 3.5v5L5 18a2 2 0 0 0 1.8 2.8h10.4A2 2 0 0 0 19 18l-5-9.5v-5M7.5 14h9',
    // 音軌
    t_cat: 'M7 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM14 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 20c-3 0-5-1.5-5-3.5S9.5 12 12 12s5 2.5 5 4.5-2 3.5-5 3.5z',
    t_rain: 'M7 14a4.5 4.5 0 0 1 .6-9 5.5 5.5 0 0 1 10.4 2A3.5 3.5 0 0 1 17 14zM8 17l-1 3M12 17l-1 3M16 17l-1 3', t_fire: 'M12 21c-4 0-6.5-2.6-6.5-6 0-4 4-6 4-10 3 2 4.5 4.5 4.5 7 1-1 1.5-2 1.5-3 2 2 3 4 3 6 0 3.4-2.5 6-6.5 6z',
    t_thunder: 'M13 3L5 13h6l-1 8 8-10h-6z', t_birds: 'M3 13c3-3 6-3 9 0 3-3 6-3 9 0M6 8c2-2 4-2 6 0', t_cafe: 'M5 9h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 10h2a2.5 2.5 0 0 1 0 5h-2M9 3c-1 1.5 1 2.5 0 4M12.5 3c-1 1.5 1 2.5 0 4',
    t_page: 'M4 5.5c3-1 5.5-1 8 1 2.5-2 5-2 8-1v13c-3-1-5.5-1-8 1-2.5-2-5-2-8-1zM12 6.5v13', t_library: 'M3.5 9.5L12 4l8.5 5.5M5 9.5v9M9.5 9.5v9M14.5 9.5v9M19 9.5v9M3 20.5h18',
    t_waves: 'M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0', t_wind: 'M3 9h12a3 3 0 1 0-3-3M3 14h16a3 3 0 1 1-3 3M3 19h8',
    t_keys: 'M3 7h18v11H3zM6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10', t_clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    // 徽章
    b_first: 'M12 7.5c-4.4 0-7.5 2.9-7.5 6.4S7.6 20.5 12 20.5s7.5-3.1 7.5-6.6S16.4 7.5 12 7.5zM12 7.5V4.5M9 6.5c1-.9 2-1.2 3-1M15 6.5c-1-.9-2-1.2-3-1', b_star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    b_sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', b_moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
    b_wave: 'M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0M12 3v7', b_fire: 'M12 21c-4 0-6.5-2.6-6.5-6 0-4 4-6 4-10 3 2 4.5 4.5 4.5 7 1-1 1.5-2 1.5-3 2 2 3 4 3 6 0 3.4-2.5 6-6.5 6z',
    b_sword: 'M14.5 4.5l5 5-9 9-5-5zM4 20l3-3', b_clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', b_crown: 'M4 18h16M5 18L3.5 7.5 9 11l3-6 3 6 5.5-3.5L19 18z', b_note: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z'
  };
  A.BADGE_IC = { first: 'b_first', s10: 'b_first', s100: 'b_crown', deep: 'b_wave', early: 'b_sun', night: 'b_moon', streak7: 'b_fire', task50: 'b_star', boss: 'b_sword', h10: 'b_clock', h100: 'b_crown', mixer: 'b_note' };
  A.svg = function (k, cls) { var d = A.IC[k] || k; return '<svg viewBox="0 0 24 24"' + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true"><path d="' + d + '"/></svg>'; };
  A.px = px;
  window.TLArt = A;
})();
