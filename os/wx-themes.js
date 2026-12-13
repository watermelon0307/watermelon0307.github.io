/* 聊天主題（消息列表、聊天室、朋友圈一起換）
   參考使用者給的微信主題錄影：照片頭圖卡、一週日曆、玻璃列表、帶紋理的深色底。
   34 套主題，頭圖與底紋全部用程式畫（SVG），不用外部圖片；頭圖也可以換成自己的照片。
   window.WXT：list、get(id)、current()、set(patch)、art(id)、tex(id)、vars(id)、chatEntries()、momentsRow(id)、moments(WOS)
   選擇存在 localStorage 的 warmth.wxtheme：{ v, id, hdr（自己的頭圖）, chat（套到聊天室）, moments（套到朋友圈） } */
(function () {
  'use strict';
  if (window.WXT) return;
  var KEY = 'warmth.wxtheme';

  // ---------- 主題表 ----------
  // p：bg0／bg1 底色、ink 字、sub 次要字、gl 玻璃、bd 玻璃邊、ac 重點、ai 重點上的字、hot 今天／未讀
  // art：頭圖（sky 天空三色、scene 場景、fx 粒子、moon 月亮或太陽）；tex：底紋；font：字型；title：頭圖上的字
  // chat：聊天室（底、氣泡形狀、我的氣泡、TA 的氣泡、頭像形狀）；mo：朋友圈（特效）
  var T = [
    { id: 'dune', n: '夜沙丘', en: 'Night Dune', tag: '暗夜', dark: true, font: 'serif', title: 'WARMTH',
      p: { bg0: '#07080B', bg1: '#15171D', ink: '#F3F3F3', sub: 'rgba(243,243,243,.52)', gl: 'rgba(255,255,255,.075)', bd: 'rgba(255,255,255,.13)', ac: '#ECECEC', ai: '#111215', hot: '#FF4A45' },
      art: { sky: ['#06080D', '#151B26', '#2A303C'], scene: 'palms', fx: 'stars', moon: 'moon' }, tex: 'dunes',
      chat: { shape: 'glass', mine: ['#ECECEC', '#121316'], theirs: ['rgba(255,255,255,.10)', '#F2F2F2'] }, mo: 'stars' },
    { id: 'moonlake', n: '月光湖', en: 'Moon Lake', tag: '星空', dark: true, font: 'serif', title: 'Moonlight',
      p: { bg0: '#040A1C', bg1: '#0C1B3E', ink: '#EAF2FF', sub: 'rgba(214,228,255,.58)', gl: 'rgba(160,200,255,.09)', bd: 'rgba(190,215,255,.17)', ac: '#9CCBFF', ai: '#061433', hot: '#FF7090' },
      art: { sky: ['#030818', '#0E2350', '#22427E'], scene: 'sea', fx: 'stars', moon: 'moon' }, tex: 'ripple',
      chat: { shape: 'cloud', mine: ['linear-gradient(135deg, #9CCBFF, #8E9CFF)', '#061433'], theirs: ['rgba(160,200,255,.13)', '#EAF2FF'] }, mo: 'stars' },
    { id: 'neonrain', n: '霓虹雨夜', en: 'Neon Rain', tag: '賽博', dark: true, font: 'sans', title: 'NEON CITY',
      p: { bg0: '#06030D', bg1: '#160A26', ink: '#F5ECFF', sub: 'rgba(230,210,255,.55)', gl: 'rgba(255,90,220,.08)', bd: 'rgba(120,250,255,.2)', ac: '#FF4FD8', ai: '#160016', hot: '#3FF3FF' },
      art: { sky: ['#05020C', '#1B0A33', '#3A0F4E'], scene: 'city', fx: 'rain' }, tex: 'grid',
      chat: { shape: 'glass', mine: ['linear-gradient(135deg, #FF4FD8, #7A5CFF)', '#FFFFFF'], theirs: ['rgba(63,243,255,.12)', '#E9FDFF'] }, mo: 'rain' },
    { id: 'sakura', n: '櫻花信箋', en: 'Sakura Letter', tag: '可愛', dark: false, font: 'serif', title: 'sakura',
      p: { bg0: '#FFF5F7', bg1: '#FBE2EA', ink: '#4A2733', sub: 'rgba(74,39,51,.58)', gl: 'rgba(255,255,255,.62)', bd: 'rgba(214,122,150,.24)', ac: '#E5668F', ai: '#FFFFFF', hot: '#E5668F' },
      art: { sky: ['#FFE9EF', '#FDD5E0', '#F7C3D3'], scene: 'sakura', fx: 'petals' }, tex: 'petals',
      chat: { shape: 'cloud', mine: ['linear-gradient(135deg, #F48FB1, #E5668F)', '#FFFFFF'], theirs: ['#FFFFFF', '#4A2733'] }, mo: 'petal' },
    { id: 'seoul', n: '首爾奶油', en: 'Soft Seoul', tag: '極簡', dark: false, font: 'sans', title: 'soft seoul',
      p: { bg0: '#F7F2EA', bg1: '#ECE3D6', ink: '#3B322A', sub: 'rgba(59,50,42,.56)', gl: 'rgba(255,255,255,.66)', bd: 'rgba(120,96,70,.16)', ac: '#B58864', ai: '#FFFFFF', hot: '#D9775A' },
      art: { sky: ['#FBF4EA', '#F1E4D2', '#E6D3BC'], scene: 'window', fx: '' }, tex: 'plaid',
      chat: { shape: 'pill', mine: ['#B58864', '#FFFFFF'], theirs: ['#FFFFFF', '#3B322A'] }, mo: '' },
    { id: 'y2k', n: 'Y2K 星光', en: 'Y2K Popstar', tag: '潮流', dark: false, font: 'sans', title: 'POPSTAR',
      p: { bg0: '#EEF1F6', bg1: '#C8D0DC', ink: '#1C2230', sub: 'rgba(28,34,48,.55)', gl: 'rgba(255,255,255,.5)', bd: 'rgba(120,130,160,.3)', ac: '#7A5CFF', ai: '#FFFFFF', hot: '#FF3FA4' },
      art: { sky: ['#F4F6FA', '#D4DBE6', '#B5C0D0'], scene: 'cd', fx: 'sparkle' }, tex: 'sparkle',
      chat: { shape: 'candy', mine: ['linear-gradient(135deg, #B9A6FF, #7A5CFF)', '#FFFFFF'], theirs: ['linear-gradient(180deg, #FFFFFF, #E4E9F0)', '#1C2230'] }, mo: 'stars' },
    { id: 'strawberry', n: '草莓牛奶', en: 'Strawberry Debut', tag: '甜美', dark: false, font: 'round', title: 'strawberry',
      p: { bg0: '#FFF2F4', bg1: '#FFD8E0', ink: '#5A1F2E', sub: 'rgba(90,31,46,.55)', gl: 'rgba(255,255,255,.6)', bd: 'rgba(240,71,107,.2)', ac: '#F0476B', ai: '#FFFFFF', hot: '#F0476B' },
      art: { sky: ['#FFF0F3', '#FFDCE4', '#FFC4D2'], scene: 'strawberry', fx: 'hearts' }, tex: 'dots',
      chat: { shape: 'candy', mine: ['linear-gradient(135deg, #FF8FA8, #F0476B)', '#FFFFFF'], theirs: ['#FFFFFF', '#5A1F2E'] }, mo: 'petal' },
    { id: 'midnight', n: '午夜偶像', en: 'Midnight Idol', tag: '舞台', dark: true, font: 'sans', title: 'MIDNIGHT IDOL',
      p: { bg0: '#02050D', bg1: '#0A1530', ink: '#E8F4FF', sub: 'rgba(200,225,255,.55)', gl: 'rgba(111,214,255,.08)', bd: 'rgba(150,225,255,.2)', ac: '#6FD6FF', ai: '#021022', hot: '#FF5C8A' },
      art: { sky: ['#01040C', '#071631', '#0F2A55'], scene: 'stage', fx: 'sparkle' }, tex: 'hex',
      chat: { shape: 'glass', mine: ['linear-gradient(135deg, #6FD6FF, #4F7BFF)', '#021022'], theirs: ['rgba(111,214,255,.11)', '#E8F4FF'] }, mo: 'stars' },
    { id: 'angel', n: '天使舞台', en: 'Angel Stage', tag: '夢幻', dark: false, font: 'serif', title: 'angel',
      p: { bg0: '#F7F3FF', bg1: '#E6DDFF', ink: '#3A3157', sub: 'rgba(58,49,87,.56)', gl: 'rgba(255,255,255,.6)', bd: 'rgba(156,131,255,.22)', ac: '#9C83FF', ai: '#FFFFFF', hot: '#FF8CC6' },
      art: { sky: ['#FBF8FF', '#ECE4FF', '#D9CCFF'], scene: 'wings', fx: 'sparkle' }, tex: 'feather',
      chat: { shape: 'cloud', mine: ['linear-gradient(135deg, #C9B8FF, #9C83FF)', '#FFFFFF'], theirs: ['rgba(255,255,255,.85)', '#3A3157'] }, mo: 'stars' },
    { id: 'velvet', n: '絲絨薔薇', en: 'Velvet Noir', tag: '哥德', dark: true, font: 'serif', title: 'Velvet Noir',
      p: { bg0: '#0A0406', bg1: '#1E070D', ink: '#F4E6EA', sub: 'rgba(236,210,218,.55)', gl: 'rgba(255,210,222,.065)', bd: 'rgba(200,170,180,.18)', ac: '#C8243F', ai: '#FFFFFF', hot: '#E23D5B' },
      art: { sky: ['#070204', '#1E060C', '#3A0C18'], scene: 'roses', fx: 'petals' }, tex: 'velvet',
      chat: { shape: 'soft', mine: ['linear-gradient(135deg, #C8243F, #7A0F24)', '#FFFFFF'], theirs: ['rgba(255,220,230,.08)', '#F4E6EA'] }, mo: 'ash' },
    { id: 'archive', n: '拍立得檔案', en: 'Dream Archive', tag: '復古', dark: false, font: 'serif', title: 'archive',
      p: { bg0: '#F4ECDF', bg1: '#E4D5BD', ink: '#3A2F22', sub: 'rgba(58,47,34,.56)', gl: 'rgba(255,255,255,.52)', bd: 'rgba(120,90,50,.2)', ac: '#C2763A', ai: '#FFFFFF', hot: '#C2463A' },
      art: { sky: ['#F7EFE2', '#EADBC2', '#DCC6A2'], scene: 'polaroid', fx: '' }, tex: 'paper',
      chat: { shape: 'note', mine: ['#C2763A', '#FFFFFF'], theirs: ['#FFFDF8', '#3A2F22'] }, mo: '' },
    { id: 'pixel', n: '像素掌機', en: 'Pixel Idol', tag: '像素', dark: false, font: 'pixel', title: 'PIXEL',
      p: { bg0: '#CFDDA6', bg1: '#9CB26F', ink: '#1E2A10', sub: 'rgba(30,42,16,.62)', gl: 'rgba(240,250,210,.38)', bd: 'rgba(30,42,16,.35)', ac: '#30461A', ai: '#E8F2C8', hot: '#30461A' },
      art: { sky: ['#E3EEBC', '#C6D894', '#9CB26F'], scene: 'pixel', fx: '' }, tex: 'pixel',
      chat: { shape: 'pixel', mine: ['#30461A', '#E8F2C8'], theirs: ['#E8F2C8', '#1E2A10'] }, mo: '' },
    { id: 'ocean', n: '深海夢', en: 'Ocean Dream', tag: '海洋', dark: true, font: 'sans', title: 'deep blue',
      p: { bg0: '#01101B', bg1: '#053047', ink: '#DFFBFF', sub: 'rgba(190,240,255,.56)', gl: 'rgba(67,224,255,.08)', bd: 'rgba(120,235,255,.2)', ac: '#43E0FF', ai: '#01202C', hot: '#FF8AB4' },
      art: { sky: ['#021A2A', '#053A55', '#0A5A78'], scene: 'jelly', fx: 'bubbles' }, tex: 'caustic',
      chat: { shape: 'cloud', mine: ['linear-gradient(135deg, #43E0FF, #3A8BFF)', '#01202C'], theirs: ['rgba(67,224,255,.12)', '#DFFBFF'] }, mo: 'rain' },
    { id: 'vapor', n: '蒸汽波', en: 'Vapor Dream', tag: '蒸汽波', dark: true, font: 'sans', title: 'ＶＡＰＯＲ',
      p: { bg0: '#170A2A', bg1: '#3A1458', ink: '#FFE9FB', sub: 'rgba(255,220,250,.58)', gl: 'rgba(255,122,217,.09)', bd: 'rgba(108,246,255,.22)', ac: '#FF7AD9', ai: '#2A0530', hot: '#6CF6FF' },
      art: { sky: ['#1A0830', '#5A1A6E', '#FF7AB6'], scene: 'vapor', fx: '' }, tex: 'vapor',
      chat: { shape: 'pill', mine: ['linear-gradient(135deg, #FF7AD9, #A95CFF)', '#FFFFFF'], theirs: ['rgba(108,246,255,.13)', '#FFE9FB'] }, mo: 'stars' },
    { id: 'winter', n: '冬日溫室', en: 'Winter Glass', tag: '節日', dark: true, font: 'serif', title: 'Winter Glass',
      p: { bg0: '#040A08', bg1: '#0F231B', ink: '#F6EFE0', sub: 'rgba(240,230,205,.56)', gl: 'rgba(230,199,122,.075)', bd: 'rgba(230,199,122,.2)', ac: '#E6C77A', ai: '#1A1406', hot: '#E0533F' },
      art: { sky: ['#03080A', '#0B1F1A', '#16352B'], scene: 'tree', fx: 'snow' }, tex: 'snow',
      chat: { shape: 'soft', mine: ['linear-gradient(135deg, #F0D79A, #C9A24E)', '#1A1406'], theirs: ['rgba(246,239,224,.09)', '#F6EFE0'] }, mo: 'snow' },
    { id: 'choco', n: '巧克力情書', en: 'Chocolate Letter', tag: '溫柔', dark: true, font: 'serif', title: 'love letter',
      p: { bg0: '#120A07', bg1: '#2B1810', ink: '#F7E8DA', sub: 'rgba(240,215,195,.56)', gl: 'rgba(255,225,200,.07)', bd: 'rgba(217,163,107,.22)', ac: '#D9A36B', ai: '#2A1408', hot: '#E0566A' },
      art: { sky: ['#140B07', '#2E1A10', '#4A2A1A'], scene: 'letter', fx: 'sparkle' }, tex: 'choco',
      chat: { shape: 'soft', mine: ['linear-gradient(135deg, #E8BC8A, #B07A48)', '#2A1408'], theirs: ['rgba(255,235,215,.09)', '#F7E8DA'] }, mo: 'petal' },
    { id: 'forest', n: '森林晨霧', en: 'Forest Mist', tag: '自然', dark: false, font: 'serif', title: 'forest',
      p: { bg0: '#EAF1EA', bg1: '#C8D9CC', ink: '#22352A', sub: 'rgba(34,53,42,.56)', gl: 'rgba(255,255,255,.52)', bd: 'rgba(60,100,75,.2)', ac: '#4E8A63', ai: '#FFFFFF', hot: '#C9653E' },
      art: { sky: ['#F1F5EF', '#D6E3D6', '#B6CBBB'], scene: 'forest', fx: '' }, tex: 'leaf',
      chat: { shape: 'leaf', mine: ['#4E8A63', '#FFFFFF'], theirs: ['#FFFFFF', '#22352A'] }, mo: '' },
    { id: 'aurora', n: '極光', en: 'Aurora', tag: '星空', dark: true, font: 'sans', title: 'aurora',
      p: { bg0: '#020911', bg1: '#062027', ink: '#E6FFF7', sub: 'rgba(200,255,235,.55)', gl: 'rgba(92,255,184,.07)', bd: 'rgba(120,255,210,.18)', ac: '#5CFFB8', ai: '#02170F', hot: '#B98CFF' },
      art: { sky: ['#01060C', '#04161F', '#0A2A33'], scene: 'aurora', fx: 'stars' }, tex: 'stars',
      chat: { shape: 'glass', mine: ['linear-gradient(135deg, #5CFFB8, #3FB6FF)', '#02170F'], theirs: ['rgba(92,255,184,.1)', '#E6FFF7'] }, mo: 'stars' },
    { id: 'ink', n: '墨韻', en: 'Ink Wash', tag: '國風', dark: false, font: 'serif', title: '墨韻',
      p: { bg0: '#F5F2EB', bg1: '#E3DED1', ink: '#1C1C1C', sub: 'rgba(28,28,28,.55)', gl: 'rgba(255,255,255,.55)', bd: 'rgba(28,28,28,.14)', ac: '#1C1C1C', ai: '#F5F2EB', hot: '#B0312B' },
      art: { sky: ['#F7F4ED', '#ECE7DC', '#DCD5C6'], scene: 'ink', fx: '' }, tex: 'paper',
      chat: { shape: 'outline', mine: ['#1C1C1C', '#F5F2EB'], theirs: ['#FFFFFF', '#1C1C1C'] }, mo: '' },
    { id: 'harbor', n: '星港夕照', en: 'Harbor Sunset', tag: '溫暖', dark: true, font: 'serif', title: 'Star Harbor',
      p: { bg0: '#1A0E1C', bg1: '#3E1A2B', ink: '#FFEEDD', sub: 'rgba(255,225,200,.58)', gl: 'rgba(255,170,120,.08)', bd: 'rgba(255,190,140,.2)', ac: '#FF9A5C', ai: '#2A0E06', hot: '#FFD15C' },
      art: { sky: ['#2A1033', '#B2405A', '#FFA25C'], scene: 'harbor', fx: '', moon: 'sun' }, tex: 'waves',
      chat: { shape: 'pill', mine: ['linear-gradient(135deg, #FFC27A, #FF7A5C)', '#2A0E06'], theirs: ['rgba(255,220,190,.1)', '#FFEEDD'] }, mo: 'stars' },
    { id: 'candy', n: '糖果果凍', en: 'Digital Candy', tag: '糖果', dark: false, font: 'round', title: 'candy pop',
      p: { bg0: '#FFF5FD', bg1: '#E7F3FF', ink: '#3A2E5A', sub: 'rgba(58,46,90,.55)', gl: 'rgba(255,255,255,.6)', bd: 'rgba(255,111,181,.22)', ac: '#FF6FB5', ai: '#FFFFFF', hot: '#36C6FF' },
      art: { sky: ['#FFF0FA', '#E9E2FF', '#D8F1FF'], scene: 'jellycandy', fx: 'bubbles' }, tex: 'bubbles',
      chat: { shape: 'candy', mine: ['linear-gradient(135deg, #FF9ACB, #B78CFF)', '#FFFFFF'], theirs: ['linear-gradient(180deg, #FFFFFF, #EAF6FF)', '#3A2E5A'] }, mo: 'stars' },
    { id: 'crystal', n: '水晶訊號', en: 'Crystal Signal', tag: '全息', dark: true, font: 'sans', title: 'CRYSTAL',
      p: { bg0: '#08081A', bg1: '#1A1636', ink: '#F2F0FF', sub: 'rgba(225,220,255,.56)', gl: 'rgba(185,166,255,.085)', bd: 'rgba(200,190,255,.22)', ac: '#B9A6FF', ai: '#120A33', hot: '#7AF3FF' },
      art: { sky: ['#07071A', '#161436', '#2A2058'], scene: 'crystal', fx: 'sparkle' }, tex: 'prism',
      chat: { shape: 'glass', mine: ['linear-gradient(135deg, #7AF3FF, #B9A6FF 55%, #FF9AD5)', '#120A33'], theirs: ['rgba(185,166,255,.12)', '#F2F0FF'] }, mo: 'stars' },
    { id: 'backstage', n: '後台通行證', en: 'Backstage', tag: '工作證', dark: false, font: 'mono', title: 'ALL ACCESS',
      p: { bg0: '#ECE5D9', bg1: '#D5C9B5', ink: '#1F1B16', sub: 'rgba(31,27,22,.58)', gl: 'rgba(255,255,255,.5)', bd: 'rgba(31,27,22,.22)', ac: '#E0412F', ai: '#FFFFFF', hot: '#E0412F' },
      art: { sky: ['#EFE8DC', '#DDD1BE', '#C9B99F'], scene: 'pass', fx: '' }, tex: 'tape',
      chat: { shape: 'note', mine: ['#1F1B16', '#ECE5D9'], theirs: ['#FFFDF8', '#1F1B16'] }, mo: '' },
    { id: 'cherry', n: '櫻桃日記', en: 'Cherry Diary', tag: '手帳', dark: false, font: 'hand', title: 'dear diary',
      p: { bg0: '#FFF0F4', bg1: '#F7D3DE', ink: '#5A2234', sub: 'rgba(90,34,52,.56)', gl: 'rgba(255,255,255,.58)', bd: 'rgba(217,58,98,.22)', ac: '#D93A62', ai: '#FFFFFF', hot: '#D93A62' },
      art: { sky: ['#FFF3F6', '#FBDDE6', '#F5C6D4'], scene: 'cherry', fx: 'hearts' }, tex: 'gingham',
      chat: { shape: 'cloud', mine: ['linear-gradient(135deg, #F0739A, #D93A62)', '#FFFFFF'], theirs: ['#FFFFFF', '#5A2234'] }, mo: 'petal' }
  ];
  // 十張明信片。每個圖案以原點為中心，頭圖和彩色底紋共用同一份向量圖。
  function postcard(id, name, en, tag, font, shape, dark, bg0, bg1, ink, accent, other, detail, drawing) {
    var paper = dark ? '#101424' : '#FFFFFF';
    return {
      id: id, n: name, en: en, tag: tag, title: en, dark: dark, font: font,
      p: { bg0: bg0, bg1: bg1, ink: ink, sub: hexA(ink, .76), gl: hexA(paper, dark ? .55 : .7),
        bd: hexA(ink, .16), ac: accent, ai: paper, hot: dark ? '#FF8F98' : '#B22D48' },
      art: { sky: [bg0, bg1, mix(bg1, detail, .36)], scene: 'postcard', drawing: drawing, detail: detail },
      tex: 'postcard', mo: '',
      chat: { shape: shape, mine: [accent, paper], theirs: [other, ink] }
    };
  }
  T.unshift(
    postcard('aquafin', '水晶魚缸', 'Aqua Pop', '水光', 'round', 'glass', false,
      '#EAFBFF', '#89DCF7', '#073B62', '#00699D', '#F5FFFF', '#00AFCB',
      '<circle r="43" fill="#B5FCFF" fill-opacity=".55" stroke="white" stroke-width="2"/><path d="M-35 8Q0 48 34 9Q0 72-35 8" fill="#28BBDE"/>' +
      '<path d="M-31-18Q-24-33-5-35" fill="none" stroke="white" stroke-width="6" stroke-linecap="round"/>' +
      '<path fill="#FF833C" d="M-25 0Q-8-22 13-4L28-15Q23 0 28 15L13 4Q-8 22-25 0"/><circle cx="-14" cy="-2" r="2.4" fill="#492345"/><circle cx="-26" cy="-10" r="4" fill="white"/>'),
    postcard('citrus', '橙花氣泡', 'Citrus Club', '果香', 'round', 'candy', false,
      '#FFFBE4', '#FFDF99', '#542F12', '#A33D09', '#FFFFF6', '#FF9935',
      '<path d="M6-29Q27-57 48-39Q31-16 6-29" fill="#4C9249"/><circle r="37" fill="#FF9123"/><circle r="32" fill="#FFBA42" stroke="#FFF7D8" stroke-width="5"/>' +
      '<path stroke="#FFF7D8" stroke-width="3" d="M-31 0H31M0-31V31M-22-22L22 22M-22 22L22-22"/><circle r="5" fill="#FFF7D8"/>'),
    postcard('bamboo', '竹影茶室', 'Tea House', '和風', 'serif', 'soft', false,
      '#F6F6E7', '#BFD7BB', '#163C30', '#286048', '#FFFDF4', '#84A858',
      '<circle cx="6" cy="-10" r="28" fill="#FFF3CB"/><path d="M-30 35Q-20-10 32-40" fill="none" stroke="#315E43" stroke-width="3"/>' +
      '<path fill="#43825A" d="M-22 15Q-55-2-37-35Q-19-9-22 15M-16 8Q4-6 39 19Q14 24-16 8M5-19Q-10-24-7-47Q7-37 5-19M6-20Q35-30 47-7Q18-8 6-20"/>'),
    postcard('orbital', '土星電台', 'Orbit FM', '宇宙', 'mono', 'outline', true,
      '#0D102D', '#31255E', '#F6F3FF', '#BFB4FF', '#403771', '#FA8FD3',
      '<circle r="32" fill="#B9ACFF"/><path fill="#8880EE" d="M-32 0Q0 17 30-11A32 32 0 0 1-32 0"/>' +
      '<path d="M31-12C87-14 20 21-31 15Q-68 11-30-9" fill="none" stroke="#FFE1B1" stroke-width="5"/><circle cx="37" cy="-34" r="6" fill="#FF95D6"/>'),
    postcard('mixtape', '倒帶夏天', 'Side B', '復古', 'pixel', 'pixel', true,
      '#23152D', '#632E52', '#FFF3D9', '#FFB36B', '#53304F', '#FC6695',
      '<rect x="-47" y="-31" width="94" height="62" rx="6" fill="#F86991" stroke="#3C1A3E" stroke-width="3"/><rect x="-41" y="-25" width="82" height="37" rx="4" fill="#FFE1AA"/>' +
      '<path d="M-25 30L-21 17H21L25 30M-20-9H20V4H-20Z" fill="#563050"/><g fill="#FFE099" stroke="#321B37" stroke-width="5"><circle cx="-21" cy="-3" r="9"/><circle cx="21" cy="-3" r="9"/></g>'),
    postcard('origami', '紙船郵局', 'Air Mail', '文具', 'hand', 'note', false,
      '#FFFBF3', '#C7E0EF', '#203753', '#285383', '#FFFFFC', '#D78876',
      '<path fill="#FFF" stroke="#43648A" stroke-width="2" d="M-44 1L-21 24H20L44 1L20 7L0-30L-21 7Z"/><path d="M-44 1L21 24L44 1L0 14Z" fill="#E27766"/>' +
      '<path d="M0-30V13L-21 7Z" fill="#AAC8E7"/><path d="M-41 31q10-6 20 0t20 0t20 0t20 0" fill="none" stroke="#52779F" stroke-width="3"/>'),
    postcard('morpho', '紫蝶花園', 'Lilac Wing', '花園', 'serif', 'cloud', false,
      '#FFF4FF', '#DCCCF7', '#422456', '#744497', '#FFFBFF', '#EB91BF',
      '<path fill="#9763BF" d="M0 3C-57-80-57 0-23 3C-48 31-10 47 0 9C11 47 48 31 23 3C57 0 57-80 0 3"/>' +
      '<path d="M0 16V-6L-7-14M0-6L7-14" fill="none" stroke="#503060" stroke-width="3"/><g fill="#FFDBFA"><circle cx="-29" cy="-14" r="7"/><circle cx="29" cy="-14" r="7"/><circle cx="-16" cy="17" r="5"/><circle cx="16" cy="17" r="5"/></g>'),
    postcard('catnap', '黑貓午睡', 'Cat Nap', '療癒', 'round', 'pill', false,
      '#FFF2DF', '#F4C2AB', '#432E36', '#843C50', '#FFF9F2', '#CD8763',
      '<path fill="#392A40" d="M-34-6L-31-36L-12-21Q0-24 12-21L31-36L34-6C45 46-45 46-34-6"/><path d="M-22 0q7 8 14 0M8 0q7 8 14 0" fill="none" stroke="#FFE3AC" stroke-width="3"/>' +
      '<path d="M-4 9H4L0 13Z" fill="#FFB8BA"/><path stroke="#BD7B67" stroke-width="2" d="M-21 11L-44 7M-21 15L-42 18M21 11L44 7M21 15L42 18"/>'),
    postcard('breeze', '熱氣球旅行', 'Up & Away', '旅行', 'sans', 'cloud', true,
      '#14293D', '#3C4D79', '#F1F8FF', '#8BE8E5', '#29415B', '#FA9B6A',
      '<path fill="#FC805E" d="M-9 22C-84-67 84-67 9 22Z"/><path fill="#FFEAB2" d="M-5 22C-32-67 32-67 5 22Z"/><path d="M-10 21L-6 34H6L10 21Z" stroke="#FFE2A2" fill="none"/><path fill="#FFBE75" d="M-8 31H8L6 41H-6Z"/>'),
    postcard('nautical', '航海密誌', 'True North', '航海', 'serif', 'note', true,
      '#071F27', '#124545', '#FFF5D9', '#F8D590', '#204B50', '#9DCFB5',
      '<circle r="36" fill="#123D47" stroke="#F4C779" stroke-width="3"/><circle r="30" fill="none" stroke="#EBC987" stroke-width="5" stroke-dasharray="1 5"/>' +
      '<path fill="#FFFAE3" d="M0-43L8-8L43 0L8 8L0 43L-8 8L-43 0L-8-8Z"/><path fill="#E87051" d="M0-43L8 0H-8Z"/><circle r="5" fill="#DAAF65"/>')
  );
  var BY = {}; T.forEach(function (t) { BY[t.id] = t; });
  var FONTS = {
    serif: "'WarmthLatin', 'Cormorant Garamond', 'Noto Serif TC', 'Songti TC', Georgia, serif",
    sans: "'WarmthSans', 'Jost', 'Avenir Next', -apple-system, 'PingFang TC', 'Noto Sans TC', sans-serif",
    round: "'Varela Round', 'Arial Rounded MT Bold', -apple-system, 'PingFang TC', 'Noto Sans TC', sans-serif",
    pixel: "'Courier New', ui-monospace, Menlo, monospace",
    mono: "ui-monospace, 'SF Mono', Menlo, 'Courier New', monospace",
    hand: "'Iansui', 'Chalkboard SE', 'Comic Sans MS', 'PingFang TC', cursive"
  };

  // ---------- 小工具 ----------
  function rng(seed) { var h = 2166136261; for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
  function hexA(hex, a) { var m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex; var n = parseInt(m[1], 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function mix(a, b, k) {
    var pa = /^#([0-9a-f]{6})$/i.exec(a), pb = /^#([0-9a-f]{6})$/i.exec(b); if (!pa || !pb) return a;
    var x = parseInt(pa[1], 16), y = parseInt(pb[1], 16), c = function (s) { return Math.round((x >> s & 255) * (1 - k) + (y >> s & 255) * k); };
    return '#' + ((1 << 24) + (c(16) << 16) + (c(8) << 8) + c(0)).toString(16).slice(1);
  }
  function svgURI(w, h, inner, defs, tile) {
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '"' + (tile ? '' : ' preserveAspectRatio="xMidYMid slice"') + '>' + (defs ? '<defs>' + defs + '</defs>' : '') + inner + '</svg>';
    return "url('data:image/svg+xml," + encodeURIComponent(s).replace(/'/g, '%27') + "')";   // 單引號：可以直接放進 HTML 的 style="" 裡
  }
  var f1 = function (v) { return Math.round(v * 10) / 10; };

  // ---------- 頭圖 ----------
  // 360×140 的場景；每個場景是一個函式，拿到主題與亂數，回傳 [defs, 內容]
  var W = 360, H = 140;
  function sky(t) { var s = t.art.sky; return '<linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + s[0] + '"/><stop offset=".62" stop-color="' + s[1] + '"/><stop offset="1" stop-color="' + s[2] + '"/></linearGradient>'; }
  function stars(R, n, col, maxY) { var o = ''; for (var i = 0; i < n; i++) { var r = R() < 0.15 ? 1.1 : 0.55; o += '<circle cx="' + f1(R() * W) + '" cy="' + f1(R() * (maxY || H * 0.6)) + '" r="' + r + '" fill="' + col + '" opacity="' + f1(0.3 + R() * 0.7) + '"/>'; } return o; }
  function glowDisc(cx, cy, r, col, glow) { return '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 3.2) + '" fill="url(#gl)" opacity=".7"/><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + col + '"/>' + (glow ? '' : ''); }
  function glowDef(col) { return '<radialGradient id="gl"><stop offset="0" stop-color="' + col + '" stop-opacity=".55"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient>'; }
  function palm(x, base, hgt, lean, col) {
    var tx = x + lean, ty = base - hgt, o = '<path d="M' + x + ' ' + base + ' Q' + f1(x + lean * 0.2) + ' ' + f1(base - hgt * 0.55) + ' ' + f1(tx) + ' ' + f1(ty) + '" stroke="' + col + '" stroke-width="' + f1(hgt * 0.06) + '" fill="none" stroke-linecap="round"/>';
    var L = hgt * 0.62, ang = [-160, -130, -100, -70, -40, -15, 10, 200];
    ang.forEach(function (a, i) {
      var rad = a * Math.PI / 180, ex = tx + Math.cos(rad) * L * (0.8 + (i % 3) * 0.12), ey = ty + Math.sin(rad) * L * 0.55 + L * 0.35;
      var mx = tx + Math.cos(rad) * L * 0.55, my = ty + Math.sin(rad) * L * 0.35 - L * 0.12;
      o += '<path d="M' + f1(tx) + ' ' + f1(ty) + ' Q' + f1(mx) + ' ' + f1(my - 6) + ' ' + f1(ex) + ' ' + f1(ey) + ' Q' + f1(mx) + ' ' + f1(my + 3) + ' ' + f1(tx) + ' ' + f1(ty) + 'z" fill="' + col + '"/>';
    });
    return o;
  }
  function hill(y0, amp, seedR, col, steps) { var o = 'M0 ' + H + ' L0 ' + y0, n = steps || 6; for (var i = 1; i <= n; i++) { var x = W * i / n, y = y0 + (seedR() - 0.5) * amp * 2; o += ' Q' + f1(x - W / n / 2) + ' ' + f1(y - amp * (seedR() * 0.8)) + ' ' + f1(x) + ' ' + f1(y); } return '<path d="' + o + ' L' + W + ' ' + H + 'z" fill="' + col + '"/>'; }
  function petal(x, y, s, rot, col, op) { return '<path transform="translate(' + f1(x) + ' ' + f1(y) + ') rotate(' + f1(rot) + ') scale(' + f1(s) + ')" d="M0 -4 C3 -4 4 -1 0 4 C-4 -1 -3 -4 0 -4z" fill="' + col + '" opacity="' + (op || 0.85) + '"/>'; }
  function heart(x, y, s, col, op) { return '<path transform="translate(' + f1(x) + ' ' + f1(y) + ') scale(' + f1(s) + ')" d="M0 3 C-6 -2 -3 -7 0 -4 C3 -7 6 -2 0 3z" fill="' + col + '" opacity="' + (op || 0.8) + '"/>'; }
  function spark(x, y, s, col, op) { return '<path transform="translate(' + f1(x) + ' ' + f1(y) + ') scale(' + f1(s) + ')" d="M0 -6 L1.2 -1.2 L6 0 L1.2 1.2 L0 6 L-1.2 1.2 L-6 0 L-1.2 -1.2z" fill="' + col + '" opacity="' + (op || 0.9) + '"/>'; }

  var SCENE = {
    postcard: function (t, R) {
      var c = t.art.detail, o = stars(R, 42, '#FFFFFF', H);
      o += '<path d="M0 110Q90 57 183 104T360 79V140H0Z" fill="' + c + '" opacity=".31"/>' +
        '<path d="M0 123Q91 84 157 116T360 97" fill="none" stroke="#FFF" opacity=".6"/>' +
        '<g transform="translate(231 65) rotate(-12)">' +
        '<ellipse rx="95" ry="32" fill="none" stroke="#FFF" opacity=".68"/>' +
        '<circle r="55" fill="#FFF" opacity=".16"/>' + t.art.drawing + '</g>';
      return ['', o + spark(172, 29, 1.3, '#FFFFFF', 1) + spark(280, 106, 1, '#FFFFFF', .9) + spark(298, 48, .7, c, 1)];
    },
    palms: function (t, R) {
      var o = stars(R, 46, '#FFFFFF', 70) + glowDisc(292, 30, 9, '#E9E9EE', 1);
      o += hill(96, 7, R, '#1B2029', 5) + hill(108, 6, R, '#12151C', 4);
      o += palm(62, 118, 74, 10, '#0A0C10') + palm(118, 122, 56, -8, '#0B0D12') + palm(248, 124, 66, 12, '#0A0C10') + palm(312, 120, 48, -6, '#0C0E13');
      o += '<path d="M0 126 Q90 112 180 124 T360 120 L360 140 L0 140z" fill="#08090C"/>';
      for (var i = 0; i < 7; i++) o += '<path d="M' + f1(R() * 300) + ' ' + f1(128 + i * 1.8) + ' q30 -4 60 0" stroke="rgba(255,255,255,.07)" stroke-width="1" fill="none"/>';
      return [glowDef('#C9D2E6'), o];
    },
    sea: function (t, R) {
      var o = stars(R, 60, '#FFFFFF', 76) + glowDisc(180, 46, 18, '#F2F6FF', 1);
      o += '<rect x="0" y="86" width="360" height="54" fill="url(#wa)"/>';
      for (var i = 0; i < 12; i++) { var y = 90 + i * 4.2, w = 46 - i * 2.6 + R() * 10; o += '<rect x="' + f1(180 - w / 2) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="1.6" rx=".8" fill="#F2F6FF" opacity="' + f1(0.75 - i * 0.05) + '"/>'; }
      for (var j = 0; j < 14; j++) o += '<path d="M' + f1(R() * 340) + ' ' + f1(92 + R() * 44) + ' q8 -2 16 0" stroke="rgba(190,215,255,.25)" fill="none"/>';
      return [glowDef('#9CC4FF') + '<linearGradient id="wa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16305E"/><stop offset="1" stop-color="#050C22"/></linearGradient>', o];
    },
    city: function (t, R) {
      var o = '', x = 0, cols = ['#FF4FD8', '#3FF3FF', '#FFE45F', '#7A5CFF'];
      o += '<circle cx="300" cy="34" r="40" fill="url(#gl)"/>';
      while (x < W) {
        var w = 18 + R() * 26, h = 40 + R() * 70, y = H - h;
        o += '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '" fill="' + (R() < 0.5 ? '#0C0618' : '#120A22') + '"/>';
        for (var wy = y + 6; wy < H - 8; wy += 7) for (var wx = x + 3; wx < x + w - 4; wx += 5) if (R() < 0.32) o += '<rect x="' + f1(wx) + '" y="' + f1(wy) + '" width="2" height="2.6" fill="' + cols[Math.floor(R() * 3)] + '" opacity="' + f1(0.35 + R() * 0.6) + '"/>';
        if (R() < 0.3) { var c = cols[Math.floor(R() * 4)]; o += '<rect x="' + f1(x + 3) + '" y="' + f1(y + 10 + R() * 20) + '" width="' + f1(w - 6) + '" height="7" rx="2" fill="none" stroke="' + c + '" stroke-width="1.4"/><rect x="' + f1(x + 3) + '" y="' + f1(y + 10) + '" width="' + f1(w - 6) + '" height="30" fill="' + c + '" opacity=".06"/>'; }
        x += w + 2;
      }
      for (var i = 0; i < 70; i++) { var rx = R() * W, ry = R() * H; o += '<path d="M' + f1(rx) + ' ' + f1(ry) + ' l-3 9" stroke="rgba(190,230,255,.28)" stroke-width=".7"/>'; }
      return [glowDef('#FF4FD8'), o];
    },
    sakura: function (t, R) {
      var o = '<path d="M372 6 C300 18 262 40 214 46 C170 52 138 70 104 92" stroke="#6B3B46" stroke-width="7" fill="none" stroke-linecap="round"/>' +
        '<path d="M268 30 C254 12 236 6 220 4" stroke="#6B3B46" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M186 52 C182 70 170 84 160 96" stroke="#6B3B46" stroke-width="3" fill="none" stroke-linecap="round"/>';
      var pts = [[214, 46], [236, 38], [262, 30], [226, 8], [180, 54], [164, 92], [140, 78], [110, 90], [300, 20], [330, 12], [196, 40], [250, 52]];
      pts.forEach(function (p) {
        for (var k = 0; k < 3; k++) {
          var cx = p[0] + (R() - 0.5) * 22, cy = p[1] + (R() - 0.5) * 18, s = 1.1 + R() * 0.9, col = R() < 0.5 ? '#F7A8C0' : '#FBCADB';
          for (var q = 0; q < 5; q++) o += petal(cx, cy, s, q * 72 + R() * 10, col, 0.95);
          o += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(s * 1.3) + '" fill="#E5668F"/>';
        }
      });
      for (var i = 0; i < 24; i++) o += petal(R() * W, 60 + R() * 80, 0.9 + R(), R() * 360, '#F48FB1', 0.6);
      return ['', o];
    },
    window: function (t, R) {
      var o = '<rect x="40" y="14" width="120" height="112" rx="6" fill="#FFF9EF" opacity=".9"/><path d="M100 14v112M40 70h120" stroke="#D9C2A5" stroke-width="4"/><rect x="40" y="14" width="120" height="112" rx="6" fill="none" stroke="#CDB394" stroke-width="5"/>';
      o += '<path d="M160 20 L330 140 L250 140 L160 60z" fill="#FFFFFF" opacity=".35"/><path d="M160 74 L300 140 L240 140 L160 104z" fill="#FFFFFF" opacity=".25"/>';
      o += '<path d="M270 128 h40 l-6 -30 h-28z" fill="#E6CFB4"/><path d="M290 98 C276 80 280 60 290 48 C300 62 304 80 290 98z" fill="#8FA383"/><path d="M290 96 C306 84 318 76 330 74 C322 90 306 98 290 96z" fill="#9DB190"/><path d="M290 96 C274 88 262 82 252 82 C260 96 276 100 290 96z" fill="#A8BB9B"/>';
      o += '<rect x="0" y="128" width="360" height="12" fill="#E8D9C4"/>';
      return ['', o];
    },
    cd: function (t, R) {
      var o = '<circle cx="250" cy="70" r="58" fill="url(#cd1)"/><circle cx="250" cy="70" r="58" fill="url(#cd2)" opacity=".75"/><circle cx="250" cy="70" r="16" fill="#E8ECF2" stroke="#B9C2CF"/><circle cx="250" cy="70" r="6" fill="#C8D0DC"/>';
      o += '<ellipse cx="226" cy="44" rx="30" ry="9" transform="rotate(-30 226 44)" fill="#FFFFFF" opacity=".55"/>';
      for (var i = 0; i < 14; i++) o += spark(R() * 200 + 10, R() * 120 + 10, 0.6 + R() * 1.4, ['#7A5CFF', '#FF3FA4', '#FFFFFF', '#3FD0FF'][i % 4], 0.85);
      o += '<text x="26" y="96" font-family="Arial Black, Arial" font-weight="900" font-size="30" fill="url(#chr)" letter-spacing="1">Y2K</text>';
      return ['<linearGradient id="cd1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB7F0"/><stop offset=".25" stop-color="#B7F3FF"/><stop offset=".5" stop-color="#FFF6B0"/><stop offset=".75" stop-color="#C6B7FF"/><stop offset="1" stop-color="#FFC4D9"/></linearGradient>' +
        '<radialGradient id="cd2"><stop offset=".25" stop-color="#FFFFFF" stop-opacity=".1"/><stop offset=".6" stop-color="#FFFFFF" stop-opacity=".5"/><stop offset="1" stop-color="#9AA6B8" stop-opacity=".6"/></radialGradient>' +
        '<linearGradient id="chr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#8F9AAE"/><stop offset=".55" stop-color="#3A4458"/><stop offset="1" stop-color="#C8D0DC"/></linearGradient>', o];
    },
    strawberry: function (t, R) {
      var o = '';
      for (var y = 8; y < H; y += 18) for (var x = (y / 18) % 2 ? 9 : 0; x < W; x += 18) o += '<circle cx="' + x + '" cy="' + y + '" r="2.4" fill="#FFFFFF" opacity=".75"/>';
      function berry(cx, cy, s, rot) {
        var b = '<g transform="translate(' + cx + ' ' + cy + ') rotate(' + rot + ') scale(' + s + ')"><path d="M0 22 C-18 10 -20 -6 -12 -12 C-6 -16 6 -16 12 -12 C20 -6 18 10 0 22z" fill="#F0476B"/><path d="M-12 -12 C-6 -16 6 -16 12 -12 C6 -8 -6 -8 -12 -12z" fill="#FF8FA8" opacity=".5"/>';
        for (var i = 0; i < 9; i++) b += '<ellipse cx="' + f1(-9 + (i % 3) * 9 + (Math.floor(i / 3) % 2) * 4) + '" cy="' + f1(-4 + Math.floor(i / 3) * 8) + '" rx="1" ry="1.6" fill="#FFE7A0"/>';
        return b + '<path d="M0 -14 L-10 -20 L-4 -14 L-12 -12 L0 -12 L12 -12 L4 -14 L10 -20z" fill="#4FAF5F"/><path d="M0 -14 v-8" stroke="#3E8E4C" stroke-width="2" stroke-linecap="round"/></g>';
      }
      o += berry(230, 74, 1.5, -12) + berry(286, 86, 1.15, 14) + berry(326, 60, 0.9, -6) + berry(196, 104, 0.8, 20);
      o += '<path d="M20 120 C40 100 70 112 90 96 C110 112 140 100 160 120z" fill="#FFFFFF" opacity=".9"/>';
      for (var i = 0; i < 10; i++) o += heart(R() * 180 + 10, R() * 90 + 10, 0.8 + R(), '#F0476B', 0.5);
      return ['', o];
    },
    stage: function (t, R) {
      var o = '';
      [[60, '#6FD6FF'], [180, '#FFFFFF'], [300, '#FF5C8A']].forEach(function (b, i) { o += '<path d="M' + (b[0] - 4) + ' -4 L' + (b[0] + 4) + ' -4 L' + (b[0] + 62) + ' 140 L' + (b[0] - 62) + ' 140z" fill="url(#bm' + i + ')" filter="url(#bb)"/><circle cx="' + b[0] + '" cy="0" r="10" fill="' + b[1] + '" opacity=".8" filter="url(#bb)"/>'; });
      o += '<ellipse cx="180" cy="128" rx="170" ry="16" fill="#0F2A55" opacity=".8"/><ellipse cx="180" cy="124" rx="120" ry="9" fill="#6FD6FF" opacity=".18"/>';
      for (var i = 0; i < 60; i++) { var x = R() * W, y = 118 + R() * 20, c = R() < 0.5 ? '#6FD6FF' : '#FF5C8A'; o += '<path d="M' + f1(x) + ' ' + f1(y) + ' l' + f1((R() - 0.5) * 4) + ' -7" stroke="' + c + '" stroke-width="1.6" stroke-linecap="round" opacity="' + f1(0.5 + R() * 0.5) + '"/>'; }
      for (var j = 0; j < 10; j++) o += spark(R() * W, R() * 80, 0.5 + R(), '#FFFFFF', 0.7);
      var d = ''; ['#6FD6FF', '#FFFFFF', '#FF5C8A'].forEach(function (c, i) { d += '<linearGradient id="bm' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c + '" stop-opacity=".5"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></linearGradient>'; });
      return [d + '<filter id="bb" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>', o];
    },
    wings: function (t, R) {
      var o = '<ellipse cx="180" cy="34" rx="34" ry="8" fill="none" stroke="#FFE9A8" stroke-width="3" opacity=".9"/><ellipse cx="180" cy="34" rx="34" ry="8" fill="none" stroke="#FFFFFF" stroke-width="1" opacity=".9"/>';
      function wing(dir) {
        var g = '<g transform="translate(' + (180 + dir * 14) + ' 72) scale(' + dir + ' 1)">';
        for (var i = 0; i < 9; i++) { var len = 70 - i * 5, ang = -34 + i * 9; g += '<ellipse cx="' + f1(len / 2) + '" cy="0" rx="' + f1(len / 2) + '" ry="7" transform="rotate(' + ang + ')" fill="#FFFFFF" stroke="#D9CCFF" stroke-width=".8" opacity=".92"/>'; }
        for (var j = 0; j < 6; j++) { var l2 = 40 - j * 4, a2 = -20 + j * 10; g += '<ellipse cx="' + f1(l2 / 2) + '" cy="4" rx="' + f1(l2 / 2) + '" ry="5" transform="rotate(' + a2 + ')" fill="#F4EFFF" stroke="#C9B8FF" stroke-width=".6"/>'; }
        return g + '</g>';
      }
      o += wing(1) + wing(-1);
      for (var i = 0; i < 18; i++) o += spark(R() * W, R() * H, 0.4 + R() * 0.9, '#FFFFFF', 0.85);
      return ['', o];
    },
    roses: function (t, R) {
      var o = '';
      function rose(cx, cy, s, col) {
        var g = '<g transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')"><circle r="16" fill="' + col + '"/>';
        for (var i = 0; i < 5; i++) g += '<path d="M' + f1(-12 + i * 2) + ' ' + f1(-2 - i) + ' A' + f1(12 - i * 2) + ' ' + f1(10 - i * 2) + ' 0 0 1 ' + f1(12 - i * 2) + ' ' + f1(-2 - i) + '" stroke="#0A0204" stroke-width="1.6" fill="none" opacity=".55"/>';
        return g + '<path d="M-16 4 C-22 18 -8 22 0 16 C8 22 22 18 16 4" fill="' + col + '" stroke="#0A0204" stroke-width="1.2" opacity=".95"/></g>';
      }
      o += '<path d="M0 120 C60 100 80 130 140 112 S240 96 360 118 L360 140 L0 140z" fill="#120307"/>';
      o += '<path d="M40 140 C60 100 50 70 80 50 M300 140 C290 110 300 80 270 56 M200 140 C206 116 198 96 214 80" stroke="#2A0910" stroke-width="3" fill="none"/>';
      o += rose(80, 50, 1.3, '#8E1530') + rose(270, 56, 1.5, '#A01C38') + rose(214, 80, 0.9, '#7A0F24') + rose(330, 100, 0.8, '#6A0C1E') + rose(28, 96, 0.9, '#5A0A1A');
      for (var i = 0; i < 16; i++) o += petal(R() * W, R() * H, 1 + R(), R() * 360, '#C8243F', 0.45);
      return ['', o];
    },
    polaroid: function (t, R) {
      var o = '';
      [[40, 26, -8, ['#9FB8C8', '#E8D2B0']], [140, 18, 4, ['#E9B4A0', '#F7E3C0']], [240, 30, -3, ['#A9C4A0', '#EFE1C2']]].forEach(function (p, i) {
        o += '<g transform="translate(' + p[0] + ' ' + p[1] + ') rotate(' + p[2] + ')"><rect x="0" y="0" width="88" height="100" fill="#FFFDF8" stroke="#E4D6BE"/><rect x="7" y="7" width="74" height="66" fill="url(#ph' + i + ')"/><path d="M7 60 L30 40 L50 56 L64 46 L81 62 L81 73 L7 73z" fill="#000" opacity=".12"/><rect x="26" y="-6" width="34" height="12" fill="#F3E7C9" opacity=".8" transform="rotate(' + (i * 7 - 6) + ' 43 0)"/></g>';
      });
      var d = ''; [['#9FB8C8', '#E8D2B0'], ['#E9B4A0', '#F7E3C0'], ['#A9C4A0', '#EFE1C2']].forEach(function (c, i) { d += '<linearGradient id="ph' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient>'; });
      return [d, o];
    },
    pixel: function (t, R) {
      var o = '', px = function (x, y, w, h, c) { return '<rect x="' + x * 6 + '" y="' + y * 6 + '" width="' + w * 6 + '" height="' + h * 6 + '" fill="' + c + '"/>'; };
      o += px(46, 3, 4, 1, '#F3F8D8') + px(45, 4, 6, 3, '#F3F8D8') + px(46, 7, 4, 1, '#F3F8D8');
      [[6, 4], [24, 2], [34, 6]].forEach(function (c) { o += px(c[0], c[1], 6, 1, '#EEF5D0') + px(c[0] - 1, c[1] + 1, 9, 1, '#EEF5D0'); });
      o += px(0, 16, 14, 8, '#6E8A43') + px(8, 14, 10, 2, '#6E8A43') + px(14, 17, 30, 7, '#4F6A2C') + px(26, 15, 12, 2, '#4F6A2C') + px(42, 15, 18, 9, '#6E8A43') + px(48, 13, 8, 2, '#6E8A43');
      o += px(0, 21, 60, 3, '#30461A');
      o += px(10, 18, 1, 3, '#30461A') + px(9, 17, 3, 1, '#30461A');
      return ['', o];
    },
    jelly: function (t, R) {
      var o = '';
      for (var i = 0; i < 5; i++) o += '<path d="M' + (40 + i * 70) + ' 0 L' + (10 + i * 70) + ' 140 L' + (70 + i * 70) + ' 140z" fill="#BFF6FF" opacity=".05"/>';
      function jf(cx, cy, s, c) {
        var g = '<g transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')"><path d="M-18 0 C-18 -22 18 -22 18 0 C12 3 6 -1 0 3 C-6 -1 -12 3 -18 0z" fill="' + c + '" opacity=".75"/><path d="M-12 -10 C-8 -16 4 -18 10 -12" stroke="#FFFFFF" stroke-width="2" fill="none" opacity=".6"/>';
        for (var k = 0; k < 5; k++) { var x = -12 + k * 6; g += '<path d="M' + x + ' 2 q-4 10 0 18 q4 8 0 16" stroke="' + c + '" stroke-width="1.4" fill="none" opacity=".55"/>'; }
        return g + '</g>';
      }
      o += jf(250, 50, 1.6, '#8AF0FF') + jf(310, 86, 1, '#FF9AD5') + jf(196, 92, 0.8, '#B9A6FF');
      for (var b = 0; b < 26; b++) { var r = 0.8 + R() * 3; o += '<circle cx="' + f1(R() * W) + '" cy="' + f1(R() * H) + '" r="' + f1(r) + '" fill="none" stroke="#BFF6FF" stroke-width=".7" opacity="' + f1(0.3 + R() * 0.5) + '"/>'; }
      return ['', o];
    },
    vapor: function (t, R) {
      var o = '<circle cx="180" cy="70" r="46" fill="url(#vs)"/>';
      for (var i = 0; i < 6; i++) o += '<rect x="120" y="' + (74 + i * 7) + '" width="120" height="' + (1.5 + i * 0.6) + '" fill="' + t.art.sky[1] + '"/>';
      o += '<rect x="0" y="96" width="360" height="44" fill="#1A0830"/>';
      for (var j = 0; j < 9; j++) { var y = 96 + Math.pow(j / 8, 1.8) * 44; o += '<path d="M0 ' + f1(y) + ' H360" stroke="#FF7AD9" stroke-width="1" opacity=".8"/>'; }
      for (var k = -10; k <= 10; k++) o += '<path d="M180 96 L' + (180 + k * 40) + ' 140" stroke="#6CF6FF" stroke-width=".9" opacity=".7"/>';
      o += palm(52, 104, 70, 12, '#120420') + palm(318, 106, 54, -10, '#120420');
      return ['<linearGradient id="vs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE45F"/><stop offset=".55" stop-color="#FF7AB6"/><stop offset="1" stop-color="#C94BFF"/></linearGradient>', o];
    },
    tree: function (t, R) {
      var o = '<path d="M20 140 V60 Q180 -20 340 60 V140" stroke="#E6C77A" stroke-width="2" fill="none" opacity=".35"/><path d="M100 140 V40 M180 140 V20 M260 140 V40" stroke="#E6C77A" stroke-width="1.2" opacity=".25"/>';
      o += '<circle cx="180" cy="26" r="22" fill="url(#gl)"/>' + spark(180, 26, 1.6, '#FFE9A8', 1);
      for (var i = 0; i < 5; i++) { var y = 36 + i * 18, w = 24 + i * 16; o += '<path d="M180 ' + f1(y - 6) + ' L' + f1(180 - w) + ' ' + f1(y + 22) + ' Q180 ' + f1(y + 28) + ' ' + f1(180 + w) + ' ' + f1(y + 22) + 'z" fill="' + (i % 2 ? '#1F4A35' : '#26573F') + '"/>'; }
      o += '<rect x="174" y="128" width="12" height="12" fill="#5A3A22"/>';
      for (var j = 0; j < 34; j++) { var yy = 40 + R() * 86, half = 10 + (yy - 36) * 0.85; o += '<circle cx="' + f1(180 + (R() - 0.5) * 2 * half) + '" cy="' + f1(yy) + '" r="' + f1(1 + R()) + '" fill="' + (R() < 0.7 ? '#FFE3A0' : '#E0533F') + '"/>'; }
      for (var s = 0; s < 40; s++) o += '<circle cx="' + f1(R() * W) + '" cy="' + f1(R() * H) + '" r="' + f1(0.6 + R() * 1.2) + '" fill="#FFFFFF" opacity="' + f1(0.4 + R() * 0.5) + '"/>';
      return [glowDef('#FFE3A0'), o];
    },
    letter: function (t, R) {
      var o = '<g transform="translate(118 26) rotate(-6)"><rect width="140" height="92" rx="4" fill="#F4E3CC"/><path d="M0 0 L70 50 L140 0" stroke="#D8BE9C" stroke-width="2" fill="none"/><path d="M0 92 L56 44 M140 92 L84 44" stroke="#E4CDAD" stroke-width="1.6"/><circle cx="70" cy="50" r="15" fill="#A51E34"/><circle cx="70" cy="50" r="10" fill="none" stroke="#7A1022" stroke-width="1.5"/><path d="M64 47 C64 42 70 42 70 47 C70 42 76 42 76 47 C76 52 70 55 70 57 C70 55 64 52 64 47z" fill="#D9566E"/></g>';
      [[40, 96], [300, 40], [316, 104]].forEach(function (p, i) { o += '<rect x="' + p[0] + '" y="' + p[1] + '" width="26" height="22" rx="5" fill="' + ['#5A3220', '#6B3A24', '#4A2A1A'][i] + '" transform="rotate(' + (i * 12 - 10) + ' ' + p[0] + ' ' + p[1] + ')"/>'; });
      for (var i = 0; i < 12; i++) o += spark(R() * W, R() * H, 0.4 + R() * 0.8, '#E8BC8A', 0.7);
      return ['', o];
    },
    forest: function (t, R) {
      var o = '';
      function trees(y, h, col, n) { var g = ''; for (var i = 0; i < n; i++) { var x = (i + R() * 0.6) * (W / n), th = h * (0.7 + R() * 0.5); g += '<path d="M' + f1(x) + ' ' + f1(y - th) + ' L' + f1(x - th * 0.32) + ' ' + f1(y) + ' L' + f1(x + th * 0.32) + ' ' + f1(y) + 'z" fill="' + col + '"/>'; } return g + '<rect x="0" y="' + y + '" width="360" height="' + (H - y) + '" fill="' + col + '"/>'; }
      o += trees(96, 50, '#A9C1AE', 16) + '<rect x="0" y="60" width="360" height="50" fill="url(#mist)"/>' + trees(116, 60, '#6E9479', 12) + '<rect x="0" y="90" width="360" height="40" fill="url(#mist)"/>' + trees(140, 70, '#3D6449', 9);
      return ['<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EAF1EA" stop-opacity="0"/><stop offset=".6" stop-color="#EAF1EA" stop-opacity=".7"/><stop offset="1" stop-color="#EAF1EA" stop-opacity="0"/></linearGradient>', o];
    },
    aurora: function (t, R) {
      var o = stars(R, 70, '#FFFFFF', 90);
      o += '<path d="M-20 70 C60 20 120 80 200 34 S330 30 380 10 L380 50 C320 70 260 60 200 80 S70 110 -20 100z" fill="url(#au1)" filter="url(#bl)" opacity=".85"/>';
      o += '<path d="M-20 50 C80 30 150 60 240 40 S340 50 380 36 L380 56 C320 66 250 62 180 70 S60 80 -20 76z" fill="url(#au2)" filter="url(#bl)" opacity=".6"/>';
      o += '<path d="M0 140 L0 112 L50 92 L90 108 L140 84 L200 112 L250 96 L300 110 L360 90 L360 140z" fill="#0B1E26"/><path d="M140 84 L152 92 L130 92z M50 92 L60 98 L42 98z M360 90 L346 100 L360 100z" fill="#DCEFF2" opacity=".8"/>';
      return ['<linearGradient id="au1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5CFFB8" stop-opacity="0"/><stop offset=".3" stop-color="#5CFFB8"/><stop offset=".7" stop-color="#3FB6FF"/><stop offset="1" stop-color="#B98CFF" stop-opacity=".2"/></linearGradient><linearGradient id="au2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B98CFF" stop-opacity=".1"/><stop offset=".5" stop-color="#7CFFD6"/><stop offset="1" stop-color="#5CFFB8" stop-opacity="0"/></linearGradient><filter id="bl"><feGaussianBlur stdDeviation="5"/></filter>', o];
    },
    ink: function (t, R) {
      var o = '<path d="M0 100 C40 60 70 40 100 70 C120 50 140 30 170 60 C190 80 210 90 230 74 C260 50 290 40 320 70 C340 84 352 90 360 92 L360 140 L0 140z" fill="#3A3A3A" filter="url(#ib)" opacity=".55"/>';
      o += '<path d="M0 120 C50 96 90 84 130 104 C170 120 200 96 240 100 C290 104 320 120 360 112 L360 140 L0 140z" fill="#1C1C1C" filter="url(#ib2)" opacity=".75"/>';
      o += '<path d="M250 112 q10 4 22 0 l-2 4 q-9 3 -18 0z" fill="#1C1C1C"/><path d="M262 112 v-10" stroke="#1C1C1C" stroke-width="1"/>';
      o += '<circle cx="80" cy="30" r="14" fill="#B0312B" opacity=".12"/><rect x="318" y="14" width="22" height="22" fill="#B0312B" opacity=".85"/><text x="329" y="30" font-size="12" text-anchor="middle" fill="#F5F2EB" font-family="serif">韻</text>';
      return ['<filter id="ib"><feGaussianBlur stdDeviation="3"/></filter><filter id="ib2"><feGaussianBlur stdDeviation="1.5"/></filter>', o];
    },
    harbor: function (t, R) {
      var o = '<circle cx="230" cy="92" r="28" fill="url(#gl)"/><circle cx="230" cy="92" r="16" fill="#FFD15C"/>';
      o += '<rect x="0" y="96" width="360" height="44" fill="url(#sea)"/>';
      for (var i = 0; i < 10; i++) { var w = 34 - i * 2.5; o += '<rect x="' + f1(230 - w / 2 + (R() - 0.5) * 6) + '" y="' + f1(100 + i * 4) + '" width="' + f1(w) + '" height="1.4" fill="#FFD15C" opacity="' + f1(0.8 - i * 0.06) + '"/>'; }
      o += '<path d="M60 96 L64 46 L72 46 L76 96z" fill="#2A1020"/><rect x="62" y="40" width="12" height="8" fill="#2A1020"/><path d="M68 42 L0 24 L0 34z" fill="#FFE9B0" opacity=".25"/><circle cx="68" cy="44" r="2" fill="#FFE9B0"/>';
      o += '<path d="M120 104 h26 l-4 5 h-18z M134 104 v-14 l10 12z" fill="#2A1020"/><path d="M300 110 h20 l-3 4 h-14z" fill="#2A1020"/>';
      return [glowDef('#FFD15C') + '<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A2E4A"/><stop offset="1" stop-color="#2A1020"/></linearGradient>', o];
    },
    jellycandy: function (t, R) {
      var o = '', cols = ['#FF9ACB', '#B78CFF', '#7FD8FF', '#FFE07A', '#8FF0C8'];
      for (var i = 0; i < 9; i++) {
        var cx = 30 + R() * 300, cy = 20 + R() * 100, r = 10 + R() * 18, c = cols[i % 5];
        o += '<circle cx="' + f1(cx) + '" cy="' + f1(cy) + '" r="' + f1(r) + '" fill="' + c + '" opacity=".85"/><ellipse cx="' + f1(cx - r * 0.35) + '" cy="' + f1(cy - r * 0.4) + '" rx="' + f1(r * 0.35) + '" ry="' + f1(r * 0.2) + '" fill="#FFFFFF" opacity=".75"/>';
      }
      o += '<g transform="translate(250 96) rotate(-14)"><rect x="-22" y="-10" width="44" height="20" rx="10" fill="#FF6FB5"/><path d="M-22 0 l-12 -10 v20z M22 0 l12 -10 v20z" fill="#FFB8DB"/><path d="M-10 -10 l6 20 M2 -10 l6 20" stroke="#FFFFFF" stroke-width="3" opacity=".7"/></g>';
      return ['', o];
    },
    crystal: function (t, R) {
      var o = '';
      function gem(cx, cy, s, rot) { return '<g transform="translate(' + cx + ' ' + cy + ') rotate(' + rot + ') scale(' + s + ')"><path d="M0 -40 L18 -10 L10 34 L-10 34 L-18 -10z" fill="url(#pr)" opacity=".9"/><path d="M0 -40 L6 -10 L0 34 L-10 34 L-18 -10z" fill="#FFFFFF" opacity=".18"/><path d="M-18 -10 L18 -10" stroke="#FFFFFF" stroke-width=".8" opacity=".6"/><path d="M0 -40 L0 34" stroke="#FFFFFF" stroke-width=".6" opacity=".4"/></g>'; }
      o += gem(250, 76, 1.4, -12) + gem(300, 92, 0.9, 16) + gem(206, 98, 0.7, -28);
      o += '<path d="M0 70 L360 40" stroke="url(#pr)" stroke-width="2" opacity=".6"/><path d="M0 90 L360 64" stroke="url(#pr)" stroke-width="1" opacity=".4"/>';
      for (var i = 0; i < 16; i++) o += spark(R() * W, R() * H, 0.4 + R(), '#FFFFFF', 0.8);
      return ['<linearGradient id="pr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7AF3FF"/><stop offset=".35" stop-color="#B9A6FF"/><stop offset=".7" stop-color="#FF9AD5"/><stop offset="1" stop-color="#FFE9A8"/></linearGradient>', o];
    },
    pass: function (t, R) {
      var o = '<path d="M150 0 L170 40 M210 0 L190 40" stroke="#E0412F" stroke-width="6"/><g transform="translate(120 34) rotate(-4)"><rect width="120" height="96" rx="8" fill="#FFFDF8" stroke="#1F1B16" stroke-width="2"/><rect x="50" y="6" width="20" height="5" rx="2.5" fill="#1F1B16"/><rect y="18" width="120" height="20" fill="#E0412F"/><text x="60" y="32" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="11" fill="#FFFFFF" letter-spacing="1.5">ALL ACCESS</text><text x="10" y="56" font-family="monospace" font-size="8" fill="#1F1B16">ARTIST · CREW</text><text x="10" y="68" font-family="monospace" font-size="8" fill="#1F1B16">WARMTH TOUR</text>';
      for (var i = 0; i < 26; i++) { var w = R() < 0.4 ? 2 : 1; o += '<rect x="' + (10 + i * 3.8) + '" y="76" width="' + w + '" height="14" fill="#1F1B16"/>'; }
      o += '</g><rect x="20" y="20" width="60" height="16" fill="#E9D8A6" opacity=".8" transform="rotate(-12 50 28)"/><rect x="280" y="96" width="64" height="16" fill="#E9D8A6" opacity=".8" transform="rotate(10 312 104)"/>';
      return ['', o];
    },
    cherry: function (t, R) {
      var o = '';
      for (var x = 0; x < W; x += 24) o += '<rect x="' + x + '" y="0" width="12" height="140" fill="#F5B8C8" opacity=".25"/>';
      for (var y = 0; y < H; y += 24) o += '<rect x="0" y="' + y + '" width="360" height="12" fill="#F5B8C8" opacity=".25"/>';
      function ch(cx, cy, s) { return '<g transform="translate(' + cx + ' ' + cy + ') scale(' + s + ')"><path d="M-8 4 C-6 -14 2 -24 10 -28 M8 6 C8 -12 8 -20 10 -28" stroke="#4F7A3A" stroke-width="2" fill="none"/><path d="M10 -28 C18 -34 26 -30 28 -24 C20 -22 14 -24 10 -28z" fill="#6FA34F"/><circle cx="-9" cy="10" r="9" fill="#D93A62"/><circle cx="9" cy="12" r="9" fill="#C42F55"/><circle cx="-12" cy="7" r="2.4" fill="#FFFFFF" opacity=".7"/><circle cx="6" cy="9" r="2.4" fill="#FFFFFF" opacity=".7"/></g>'; }
      o += ch(250, 70, 1.5) + ch(316, 96, 1) + ch(196, 104, 0.8);
      o += '<g transform="translate(70 60)"><path d="M0 0 C-16 -14 -30 -6 -26 4 C-22 14 -8 8 0 0z M0 0 C16 -14 30 -6 26 4 C22 14 8 8 0 0z" fill="#F0739A"/><circle r="5" fill="#D93A62"/><path d="M-3 4 L-12 26 M3 4 L12 26" stroke="#F0739A" stroke-width="4" stroke-linecap="round"/></g>';
      for (var i = 0; i < 10; i++) o += heart(R() * W, R() * H, 0.7 + R() * 0.6, '#D93A62', 0.45);
      return ['', o];
    }
  };
  var artCache = {};
  function art(id) {
    var t = BY[id]; if (!t) return '';
    if (artCache[id]) return artCache[id];
    var R = rng(id), sc = SCENE[t.art.scene] || SCENE.palms, r = sc(t, R);
    var fx = '';
    if (t.art.fx === 'petals' && t.art.scene !== 'sakura' && t.art.scene !== 'roses') for (var i = 0; i < 14; i++) fx += petal(R() * W, R() * H, 0.8 + R(), R() * 360, t.p.ac, 0.5);
    if (t.art.fx === 'snow' && t.art.scene !== 'tree') for (var j = 0; j < 40; j++) fx += '<circle cx="' + f1(R() * W) + '" cy="' + f1(R() * H) + '" r="' + f1(0.6 + R()) + '" fill="#FFFFFF" opacity=".7"/>';
    if (t.art.fx === 'bubbles' && t.art.scene !== 'jelly') for (var k = 0; k < 14; k++) fx += '<circle cx="' + f1(R() * W) + '" cy="' + f1(R() * H) + '" r="' + f1(1 + R() * 3) + '" fill="none" stroke="#FFFFFF" stroke-width=".8" opacity=".7"/>';
    return (artCache[id] = svgURI(W, H, '<rect width="' + W + '" height="' + H + '" fill="url(#sk)"/>' + r[1] + fx, sky(t) + r[0]));
  }

  // ---------- 底紋（重複的小圖塊，疊在底色上） ----------
  var texCache = {};
  function tex(id) {
    var t = BY[id]; if (!t) return '';
    if (texCache[id]) return texCache[id];
    var P = t.p, lt = !t.dark, line = lt ? hexA(P.ink, 0.06) : 'rgba(255,255,255,.055)', R = rng(id + 'tex'), s = '', w = 120, h = 120;
    switch (t.tex) {
      case 'postcard':
        w = h = 136;
        s = '<g opacity="' + (t.dark ? .095 : .115) + '">' +
          '<g transform="translate(31 32) rotate(-14) scale(.33)">' + t.art.drawing + '</g>' +
          '<g transform="translate(99 100) rotate(11) scale(.25)">' + t.art.drawing + '</g>' +
          spark(36, 103, .85, P.ink, .72) + spark(98, 38, .65, P.ink, .72) + '</g>';
        break;
      case 'dunes': {   // 沙丘：一道道彎曲的沙紋，亮面加暗面
        w = 260; h = 150;
        for (var i = 0; i < 9; i++) {
          var y = 8 + i * 16, a = 5 + R() * 5, ph = R() * 60, d = 'M-20 ' + f1(y);
          for (var x = -20; x <= w + 20; x += 32) d += ' Q' + f1(x + 16) + ' ' + f1(y + (((x + ph) / 32) % 2 < 1 ? -a : a)) + ' ' + f1(x + 32) + ' ' + f1(y);
          s += '<path d="' + d + '" stroke="rgba(255,255,255,.085)" stroke-width="2.2" fill="none"/><path d="' + d + '" transform="translate(0 3)" stroke="rgba(0,0,0,.35)" stroke-width="2" fill="none"/>';
        }
        break;
      }
      case 'ripple': for (var r = 10; r < 90; r += 12) s += '<ellipse cx="60" cy="60" rx="' + r + '" ry="' + f1(r * 0.42) + '" stroke="' + line + '" fill="none"/>'; break;
      case 'grid': w = h = 40; s = '<path d="M0 .5H40M.5 0V40" stroke="' + hexA(P.ac, 0.12) + '"/>'; break;
      case 'dots': w = h = 22; s = '<circle cx="5" cy="5" r="2.2" fill="' + hexA(P.ac, 0.16) + '"/><circle cx="16" cy="16" r="2.2" fill="#FFFFFF" opacity=".55"/>'; break;
      case 'plaid': w = h = 48; s = '<rect width="48" height="10" y="0" fill="' + hexA(P.ac, 0.07) + '"/><rect width="10" height="48" x="0" fill="' + hexA(P.ac, 0.07) + '"/><path d="M0 24.5H48M24.5 0V48" stroke="' + hexA(P.ac, 0.09) + '"/>'; break;
      case 'gingham': w = h = 28; s = '<rect width="14" height="28" fill="' + hexA(P.ac, 0.08) + '"/><rect width="28" height="14" fill="' + hexA(P.ac, 0.08) + '"/>'; break;
      case 'sparkle': for (var k = 0; k < 6; k++) s += spark(R() * w, R() * h, 0.5 + R() * 0.6, k % 2 ? P.ac : P.hot, 0.22); break;
      case 'hex': w = 42; h = 72; s = '<path d="M21 0 L42 12 L42 36 L21 48 L0 36 L0 12z M21 48 L21 72" stroke="' + hexA(P.ac, 0.07) + '" fill="none"/>'; break;
      case 'feather': for (var f = 0; f < 5; f++) s += '<ellipse cx="' + f1(R() * w) + '" cy="' + f1(R() * h) + '" rx="10" ry="3" transform="rotate(' + f1(R() * 180) + ' 60 60)" fill="#FFFFFF" opacity=".5"/>'; break;
      case 'velvet': w = h = 60; s = '<path d="M30 0 L60 30 L30 60 L0 30z" stroke="rgba(200,36,63,.09)" fill="none"/><circle cx="30" cy="30" r="3" fill="rgba(200,36,63,.1)"/>'; break;
      case 'paper': w = h = 160; s = '<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .07 0"/></filter><rect width="160" height="160" filter="url(#n)"/>'; break;
      case 'pixel': w = h = 12; s = '<rect width="6" height="6" fill="' + hexA(P.ink, 0.05) + '"/><rect x="6" y="6" width="6" height="6" fill="' + hexA(P.ink, 0.05) + '"/>'; break;
      case 'caustic': for (var c = 0; c < 6; c++) s += '<path d="M' + f1(R() * w) + ' ' + f1(R() * h) + ' q20 -12 40 0 t40 0" stroke="rgba(120,235,255,.07)" stroke-width="1.6" fill="none"/>'; break;
      case 'vapor': w = h = 40; s = '<path d="M0 .5H40M.5 0V40" stroke="rgba(255,122,217,.1)"/>'; break;
      case 'snow': for (var q = 0; q < 10; q++) s += '<circle cx="' + f1(R() * w) + '" cy="' + f1(R() * h) + '" r="' + f1(0.6 + R()) + '" fill="#FFFFFF" opacity="' + f1(0.12 + R() * 0.2) + '"/>'; break;
      case 'choco': w = h = 56; s = '<rect x="3" y="3" width="50" height="50" rx="6" stroke="rgba(217,163,107,.08)" fill="none"/><path d="M8 8 l40 40" stroke="rgba(217,163,107,.05)"/>'; break;
      case 'leaf': for (var l = 0; l < 4; l++) s += '<path transform="translate(' + f1(R() * w) + ' ' + f1(R() * h) + ') rotate(' + f1(R() * 360) + ')" d="M0 0 C6 -8 16 -8 20 0 C16 8 6 8 0 0z" fill="' + hexA(P.ac, 0.08) + '"/>'; break;
      case 'stars': for (var st = 0; st < 12; st++) s += '<circle cx="' + f1(R() * w) + '" cy="' + f1(R() * h) + '" r="' + (R() < 0.2 ? 1 : 0.6) + '" fill="#FFFFFF" opacity="' + f1(0.15 + R() * 0.35) + '"/>'; break;
      case 'waves': w = 80; h = 26; s = '<path d="M0 13 q10 -8 20 0 t20 0 t20 0 t20 0" stroke="' + hexA(P.ac, 0.09) + '" fill="none"/>'; break;
      case 'bubbles': for (var b = 0; b < 5; b++) s += '<circle cx="' + f1(R() * w) + '" cy="' + f1(R() * h) + '" r="' + f1(3 + R() * 8) + '" fill="none" stroke="' + hexA(P.ac, 0.14) + '"/>'; break;
      case 'prism': w = h = 90; s = '<path d="M0 90 L90 0" stroke="rgba(122,243,255,.07)" stroke-width="2"/><path d="M0 60 L60 0" stroke="rgba(255,154,213,.06)"/>'; break;
      case 'tape': w = h = 64; s = '<path d="M0 64 L64 0" stroke="' + hexA(P.ink, 0.05) + '" stroke-width="10"/>'; break;
      case 'petals': for (var p = 0; p < 5; p++) s += petal(R() * w, R() * h, 1 + R(), R() * 360, P.ac, 0.13); break;
      default: s = '';
    }
    return (texCache[id] = svgURI(w, h, s, '', true));
  }

  // ---------- 給消息、通訊錄、發現、我用的 CSS 變數 ----------
  function vars(id) {
    var t = BY[id]; if (!t) return null;
    var P = t.p, glow = t.dark ? 'radial-gradient(90% 50% at 50% 0%, ' + hexA(P.ac, 0.1) + ', transparent 70%)' : 'radial-gradient(90% 50% at 50% 0%, rgba(255,255,255,.6), transparent 70%)';
    return {
      '--x-bg': glow + ', ' + tex(id) + ' 0 0 / auto, linear-gradient(180deg, ' + P.bg0 + ', ' + P.bg1 + ')',
      '--x-ink': P.ink, '--x-sub': P.sub, '--x-gl': P.gl, '--x-bd': P.bd, '--x-ac': P.ac, '--x-ai': P.ai, '--x-hot': P.hot,
      '--x-font': FONTS[t.font] || FONTS.sans, '--x-row': t.dark ? 'linear-gradient(180deg, rgba(255,255,255,.085), rgba(255,255,255,.035))' : 'linear-gradient(180deg, rgba(255,255,255,.78), rgba(255,255,255,.52))',
      '--x-sh': t.dark ? '0 14px 30px -18px rgba(0,0,0,.9)' : '0 14px 30px -20px ' + hexA(P.ink, 0.35),
      '--x-blur': t.dark ? 'blur(18px) saturate(140%)' : 'blur(14px) saturate(120%)'
    };
  }

  // ---------- 聊天室：每套主題登記成「聊天室外觀」裡的一個主題（CTH）與一張背景（CTWALL） ----------
  function chatEntries() {
    var cth = [], wall = [];
    T.forEach(function (t) {
      var P = t.p, wid = 'wxw_' + t.id;
      wall.push([wid, t.n, tex(t.id) + ' 0 0 / auto, radial-gradient(80% 40% at 50% 0%, ' + hexA(P.ac, t.dark ? 0.16 : 0.12) + ', transparent 70%), linear-gradient(180deg, ' + P.bg0 + ', ' + P.bg1 + ')', t.dark ? 'dark' : 'light']);
      cth.push(['wxt_' + t.id, t.n, t.en + ' · ' + (t.tag || ''), t.dark ? 'night' : 'cream', t.chat.shape, t.chat.mine.slice(), t.chat.theirs.slice(), wid, t.chat.shape === 'pixel' || t.font === 'mono' ? 'round' : 'circle', t.tag || '主題']);
    });
    return { cth: cth, wall: wall };
  }

  // ---------- 朋友圈：每套主題一列（Moments 的 THEMES 格式） ----------
  function momentsRow(id) {
    var t = BY[id]; if (!t) return null;
    var P = t.p, s = t.art.sky, dark = t.dark;
    var far = dark ? mix(P.bg1, '#000000', 0.25) : mix(P.bg1, P.ink, 0.25), mid = dark ? mix(P.bg0, '#000000', 0.4) : mix(P.bg1, P.ink, 0.45);
    var glass = (function (c) { var m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return '255,255,255'; var n = parseInt(m[1], 16); return (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255); })(dark ? mix(P.ac, '#FFFFFF', 0.5) : '#FFFFFF');
    return ['wxt_' + t.id, t.en, t.n + ' · 聊天主題', {
      sky: 'radial-gradient(70% 45% at 70% 6%,' + hexA(P.ac, 0.22) + ',transparent 70%),' + tex(t.id) + ' 0 0/auto,linear-gradient(180deg,' + s[0] + ' 0%,' + s[1] + ' 55%,' + s[2] + ' 100%)',
      far: far, mid: mid, win: [P.ac, mix(P.ac, '#FFFFFF', 0.5), P.hot], neon: [P.ac, P.hot, mix(P.ac, P.hot, 0.5)], glass: glass,
      g1: dark ? 0.12 : 0.5, g2: dark ? 0.06 : 0.3, edge: dark ? hexA(mix(P.ac, '#FFFFFF', 0.6), 0.18) : hexA(P.ink, 0.12), acc: P.ac, acc2: P.hot,
      ink: dark ? P.ink : P.ink, sub: P.sub, fx: t.mo || 'stars', base: dark ? P.bg0 : P.bg1
    }];
  }

  // ---------- 解鎖：2026-12 起 34 套聊天主題（含聊天背景）全部免費，不鎖、不賣 ----------
  // locked／ask／guard／refreshOwned 留著同樣的名字給舊的呼叫端（os/wx.js、os/adapters.js），只是永遠不鎖。
  var FREE = T.map(function (t) { return t.id; });
  function locked() { return false; }
  function refreshOwned() { /* 不用再查已擁有的主題 */ }
  function ask() { /* 沒有付費主題了 */ }
  function guard() { /* 沒有要擋的主題了 */ }

  // ---------- 目前的選擇 ----------
  function current() {
    var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    return { v: 1, id: BY[o.id] ? o.id : '', mono: o.mono === true, follow: o.follow === true, hdr: typeof o.hdr === 'string' ? o.hdr : '', chat: o.chat !== false, moments: o.moments !== false };
  }
  // 預設是「霧」（os/chat-styles.css，不套任何插畫主題）。使用者在選擇器按了「跟著開場主題」（follow）才跟：
  // 深藍夢境配月光湖、蒸汽夢境配蒸汽波、聖誕配冬日溫室、情人節配巧克力情書、薔薇夜宴配絲絨薔薇、紫晶之心配水晶訊號
  // （手機沒有跟著開場主題、或使用者自己改過聊天室外觀時，guard 回傳 false，就維持單色）
  var DREAM = { abyss: 'moonlake', vapor: 'vapor', christmas: 'winter', valentine: 'choco', gothic: 'velvet', amethyst: 'crystal' };
  function effective(host, guard) {
    var c = current();
    if (c.id) return c.id;
    if (c.mono || !c.follow) return '';
    var d = '', on = true;
    try { d = host ? host.dreamTheme : ''; on = !host || host.dreamUI !== false; } catch (e) { d = ''; }
    if (!on || (guard && !guard())) return '';
    return DREAM[d] || DREAM.abyss;
  }
  function dreamPick(host) { var d = ''; try { d = host ? host.dreamTheme : ''; } catch (e) { d = ''; } return DREAM[d] || DREAM.abyss; }
  function set(patch) {
    var c = Object.assign(current(), patch || {});
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { return false; }
    try { window.dispatchEvent(new CustomEvent('wxt:change', { detail: c })); } catch (e) { /* 略過 */ }
    return true;
  }

  // ---------- 朋友圈：把主題加進它的主題表；跟著聊天主題（moments 開著）就切過去 ----------
  function moments(WOS) {
    if (!WOS || !WOS.adapt) return;
    WOS.adapt('Moments', function (inst) {
      if (!inst || !Array.isArray(inst.THEMES)) return;
      T.forEach(function (t) { if (!inst.THEMES.some(function (r) { return r[0] === 'wxt_' + t.id; })) inst.THEMES.push(momentsRow(t.id)); });
      function follow() {
        var c = current(), cfg = inst.state && inst.state.data && inst.state.data.cfg;
        if (!cfg || typeof inst.cfgSet !== 'function') return;
        // 朋友圈自己換過別的主題（不是預設、也不是聊天主題）就不動它，除非使用者在聊天主題那邊明確選了一套
        var id = c.moments ? effective(WOS.host, function () { return !cfg.theme || cfg.theme === 'midnight' || /^wxt_/.test(String(cfg.theme)); }) : '';
        if (id) { if (cfg.theme !== 'wxt_' + id) inst.cfgSet('theme', 'wxt_' + id); }
        else if (/^wxt_/.test(String(cfg.theme))) inst.cfgSet('theme', 'midnight');
      }
      follow();
      window.addEventListener('storage', function (e) { if (e.key === KEY) follow(); });
      if (WOS.refresh) WOS.refresh();
    });
  }

  window.WXT = {
    KEY: KEY,
    list: T,
    get: function (id) { return BY[id] || null; },
    current: current,
    set: set,
    effective: effective,
    dreamPick: dreamPick,
    art: art,
    tex: tex,
    FREE: FREE,
    locked: locked,
    ask: ask,
    guard: guard,
    refreshOwned: refreshOwned,
    vars: vars,
    font: function (id) { var t = BY[id]; return t ? FONTS[t.font] || FONTS.sans : ''; },
    chatEntries: chatEntries,
    momentsRow: momentsRow,
    moments: moments
  };
})();
