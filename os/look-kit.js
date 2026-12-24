/* 餘溫的外觀工具箱：主題的資料表、顏色計算、氣泡樣式，以及「把一套主題真的套到整支手機」。window.YWLook
 *
 * 介面工作室（Studio.dc.html）、應用中心（market-kit.js）、專業工作室（StudioPro）、外觀方案與美化碼（look-slots.js）、
 * 氣泡實驗室（bubble-lab.js）、聊天室（chat-look.js）都用這一份，套用的結果才會一樣。
 *
 * 套用一套主題會寫進：
 *   warmth.theme、warmth.tokens（介面工作室讀的原稿）、warmth.player（音樂播放器）、warmth.bubbles（聊天與氣泡設定的原稿）
 *   warmth.os.skin（算好的成品：全部畫面的字體、聊天室的背景與氣泡；who＝只給某一位的那份）、warmth.wallpaper（主畫面桌布）
 * 這裡不載入字體與圖片，也不碰畫面；頁面自己聽 storage 事件換。
 */
(function () {
  'use strict';
  if (window.YWLook) return;
  const SKIN = 'warmth.os.skin', LOOK = 'warmth.chat.look', PREV = 'warmth.local.studioprev';
  const BUB_FIELDS = ['r', 'pad', 'shadow', 'tail', 'fill', 'bd', 'dash', 'th', 'thInk', 'mi', 'mi2', 'miInk', 'shape'];
  // 氣泡造型的代號：跟 os/bubble-shapes.js 的清單同一份（tools/look-test 會對）；沒有 shape 欄位＝照舊的圓角氣泡
  const SHAPES = ['round', 'pill', 'leaf', 'pillow', 'bevel', 'frame', 'stamp', 'torn', 'sticky', 'stitch', 'coupon', 'lace', 'tag', 'sketch', 'misprint', 'double', 'comic', 'pixel', 'ticket', 'film', 'window', 'cloud', 'drop', 'jelly', 'ribbon', 'star', 'ears'];

  class Kit {
    SHAPES = SHAPES;
    FONTLIB = [
      ['sys', '系統預設黑體', '', 'sys', '黑體', '系統字體'],
      ['noto-sans', '思源黑體 TC', 'Noto Sans TC', 'tc', '黑體', 'SIL OFL 1.1'],
      ['noto-serif', '思源宋體 TC', 'Noto Serif TC', 'tc', '明體', 'SIL OFL 1.1'],
      ['wenkai', '霞鶩文楷 TC', 'LXGW WenKai TC', 'tc', '楷書', 'SIL OFL 1.1'],
      ['wenkai-mono', '霞鶩文楷等寬 TC', 'LXGW WenKai Mono TC', 'tc', '等寬', 'SIL OFL 1.1'],
      ['iansui', '芫荽手寫', 'Iansui', 'tc', '手寫', 'SIL OFL 1.1'],
      ['huninn', '粉圓體', 'Huninn', 'tc', '圓體', 'SIL OFL 1.1'],
      ['goround', '昭源甜圓體', 'Chiron GoRound TC', 'tc', '圓體', 'SIL OFL 1.1'],
      ['chiron-hei', '昭源黑體', 'Chiron Hei HK', 'tc', '黑體', 'SIL OFL 1.1'],
      ['chiron-sung', '昭源宋體', 'Chiron Sung HK', 'tc', '明體', 'SIL OFL 1.1'],
      ['cactus', '仙人掌明體', 'Cactus Classical Serif', 'tc', '明體', 'SIL OFL 1.1'],
      ['noto-sans-hk', '思源黑體 HK', 'Noto Sans HK', 'tc', '黑體', 'SIL OFL 1.1'],
      ['bpmf-huninn', '注音粉圓', 'Bpmf Huninn', 'tc', '可愛', 'SIL OFL 1.1'],
      ['bpmf-iansui', '注音芫荽', 'Bpmf Iansui', 'tc', '手寫', 'SIL OFL 1.1'],
      ['zcool-kuaile', '站酷快乐体', 'ZCOOL KuaiLe', 'sc', '可愛', 'SIL OFL 1.1'],
      ['zcool-xiaowei', '站酷小薇体', 'ZCOOL XiaoWei', 'sc', '明體', 'SIL OFL 1.1'],
      ['zcool-huangyou', '站酷庆科黄油体', 'ZCOOL QingKe HuangYou', 'sc', '美術', 'SIL OFL 1.1'],
      ['mashanzheng', '马善政毛笔楷书', 'Ma Shan Zheng', 'sc', '毛筆', 'SIL OFL 1.1'],
      ['zhimangxing', '智莽行书', 'Zhi Mang Xing', 'sc', '毛筆', 'SIL OFL 1.1'],
      ['longcang', '龙藏手书', 'Long Cang', 'sc', '手寫', 'SIL OFL 1.1'],
      ['liujianmaocao', '刘建毛草', 'Liu Jian Mao Cao', 'sc', '毛筆', 'SIL OFL 1.1'],
      ['zen-maru', 'Zen丸ゴシック', 'Zen Maru Gothic', 'ja', '圓體', 'SIL OFL 1.1'],
      ['kosugi-maru', '小杉丸ゴシック', 'Kosugi Maru', 'ja', '圓體', 'Apache 2.0'],
      ['mplus-round', 'M PLUS 丸ゴシック', 'M PLUS Rounded 1c', 'ja', '圓體', 'SIL OFL 1.1'],
      ['kiwi-maru', 'キウイ丸', 'Kiwi Maru', 'ja', '圓體', 'SIL OFL 1.1'],
      ['klee', 'クレー えんぴつ', 'Klee One', 'ja', '手寫', 'SIL OFL 1.1'],
      ['yomogi', 'よもぎ 手書き', 'Yomogi', 'ja', '手寫', 'SIL OFL 1.1'],
      ['hachimaru', 'はちまるポップ', 'Hachi Maru Pop', 'ja', '可愛', 'SIL OFL 1.1'],
      ['mochiy', 'もちもちポップ', 'Mochiy Pop One', 'ja', '可愛', 'SIL OFL 1.1'],
      ['darumadrop', 'だるまドロップ', 'Darumadrop One', 'ja', '可愛', 'SIL OFL 1.1'],
      ['yusei', 'ゆうせいマジック', 'Yusei Magic', 'ja', '手寫', 'SIL OFL 1.1'],
      ['kurenaido', 'Zen くれない堂', 'Zen Kurenaido', 'ja', '手寫', 'SIL OFL 1.1'],
      ['kaisei-decol', '解星デコール', 'Kaisei Decol', 'ja', '明體', 'SIL OFL 1.1'],
      ['shippori', 'しっぽり明朝', 'Shippori Mincho', 'ja', '明體', 'SIL OFL 1.1'],
      ['zen-antique', 'Zen アンチック', 'Zen Antique', 'ja', '明體', 'SIL OFL 1.1'],
      ['yuji-syuku', '佑字 肅', 'Yuji Syuku', 'ja', '毛筆', 'SIL OFL 1.1'],
      ['yuji-mai', '佑字 舞', 'Yuji Mai', 'ja', '毛筆', 'SIL OFL 1.1'],
      ['potta', 'ポッタ ワン', 'Potta One', 'ja', '毛筆', 'SIL OFL 1.1'],
      ['dotgothic', 'ドットゴシック16', 'DotGothic16', 'ja', '像素', 'SIL OFL 1.1'],
      ['rampart', 'ランパート 立体', 'Rampart One', 'ja', '美術', 'SIL OFL 1.1'],
      ['reggae', 'レゲエ ワン', 'Reggae One', 'ja', '美術', 'SIL OFL 1.1'],
      ['rocknroll', 'ロックンロール', 'RocknRoll One', 'ja', '美術', 'SIL OFL 1.1'],
      ['dela', 'デラゴシック', 'Dela Gothic One', 'ja', '美術', 'SIL OFL 1.1'],
      ['train', 'トレイン ワン', 'Train One', 'ja', '美術', 'SIL OFL 1.1'],
      ['stick', 'スティック', 'Stick', 'ja', '美術', 'SIL OFL 1.1'],
      ['gaegu', '개구 낙서체', 'Gaegu', 'ko', '手寫', 'SIL OFL 1.1'],
      ['himelody', '하이 멜로디', 'Hi Melody', 'ko', '手寫', 'SIL OFL 1.1'],
      ['gamja', '감자꽃', 'Gamja Flower', 'ko', '可愛', 'SIL OFL 1.1'],
      ['poorstory', '푸어 스토리', 'Poor Story', 'ko', '手寫', 'SIL OFL 1.1'],
      ['singleday', '싱글 데이', 'Single Day', 'ko', '可愛', 'SIL OFL 1.1'],
      ['cutefont', '귀여운 폰트', 'Cute Font', 'ko', '可愛', 'SIL OFL 1.1'],
      ['jua', '주아', 'Jua', 'ko', '圓體', 'SIL OFL 1.1'],
      ['dongle', '동글', 'Dongle', 'ko', '圓體', 'SIL OFL 1.1'],
      ['nanum-pen', '나눔 펜 손글씨', 'Nanum Pen Script', 'ko', '手寫', 'SIL OFL 1.1'],
      ['nanum-brush', '나눔 붓 손글씨', 'Nanum Brush Script', 'ko', '毛筆', 'SIL OFL 1.1'],
      ['caveat', 'Caveat', 'Caveat', 'en', '手寫', 'SIL OFL 1.1'],
      ['dancing', 'Dancing Script', 'Dancing Script', 'en', '手寫', 'SIL OFL 1.1'],
      ['greatvibes', 'Great Vibes', 'Great Vibes', 'en', '手寫', 'SIL OFL 1.1'],
      ['sacramento', 'Sacramento', 'Sacramento', 'en', '手寫', 'SIL OFL 1.1'],
      ['homemade', 'Homemade Apple', 'Homemade Apple', 'en', '手寫', 'Apache 2.0'],
      ['patrick', 'Patrick Hand', 'Patrick Hand', 'en', '手寫', 'SIL OFL 1.1'],
      ['indie', 'Indie Flower', 'Indie Flower', 'en', '可愛', 'SIL OFL 1.1'],
      ['pacifico', 'Pacifico', 'Pacifico', 'en', '美術', 'SIL OFL 1.1'],
      ['fredoka', 'Fredoka', 'Fredoka', 'en', '圓體', 'SIL OFL 1.1'],
      ['comfortaa', 'Comfortaa', 'Comfortaa', 'en', '圓體', 'SIL OFL 1.1'],
      ['quicksand', 'Quicksand', 'Quicksand', 'en', '圓體', 'SIL OFL 1.1'],
      ['playfair', 'Playfair Display', 'Playfair Display', 'en', '明體', 'SIL OFL 1.1'],
      ['cormorant', 'Cormorant Garamond', 'Cormorant Garamond', 'en', '明體', 'SIL OFL 1.1'],
      ['spacegrotesk', 'Space Grotesk', 'Space Grotesk', 'en', '黑體', 'SIL OFL 1.1'],
      ['orbitron', 'Orbitron', 'Orbitron', 'en', '美術', 'SIL OFL 1.1'],
      ['audiowide', 'Audiowide', 'Audiowide', 'en', '美術', 'SIL OFL 1.1'],
      ['monoton', 'Monoton', 'Monoton', 'en', '美術', 'SIL OFL 1.1'],
      ['press', 'Press Start 2P', 'Press Start 2P', 'en', '像素', 'SIL OFL 1.1'],
      ['vt323', 'VT323', 'VT323', 'en', '像素', 'SIL OFL 1.1'],
      ['silkscreen', 'Silkscreen', 'Silkscreen', 'en', '像素', 'SIL OFL 1.1'],
      ['mono', '系統等寬', '', 'sys', '等寬', '系統字體']
    ];
    FONT_LEGACY = { sans: 'sys', serif: 'noto-serif', hand: 'iansui' };
    FONT_BASE = "-apple-system, BlinkMacSystemFont, 'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif";
    TPL = [
      { id: 'star-glass', n: '星夜玻璃', d: '夜藍玻璃、冰藍柔光', bg: '#0B1026', surface: '#18204A', accent: '#6FB4FF', text: '#EAF1FF', mat: 'glass', wp: 'art-starglass', wp0: 'starglass', font: 'sans' },
      { id: 'warmth-original', n: '餘溫原色', d: '奶茶紙感、柔和暖光', bg: '#F4F0EA', surface: '#FFFCF8', accent: '#AE8275', text: '#453C39', mat: 'paper', wp: 'art-milktea', wp0: 'paper', font: 'serif' },
      { id: 'mint-diary', n: '薄荷手帳', d: '薄荷格線、手寫字', bg: '#E4F0E8', surface: '#FAFFFC', accent: '#609C86', text: '#304D42', mat: 'paper', wp: 'art-mintdiary', wp0: 'mint', font: 'hand' },
      { id: 'strawberry-letter', n: '草莓信箋', d: '莓果粉、信紙質感', bg: '#F9E6EF', surface: '#FFF9FC', accent: '#C97F9F', text: '#674254', mat: 'paper', wp: 'art-berrynote', wp0: 'berry', font: 'hand' },
      { id: 'midnight-dream', n: '午夜夢境', d: '深藍紫、半透明玻璃', bg: '#1D2030', surface: '#2C3144', accent: '#9C90DA', text: '#EFECFA', mat: 'glass', wp: 'art-dream', wp0: 'night', font: 'sans' },
      { id: 'black-ribbon', n: '黑緞緞帶', d: '黑緞光澤、玫瑰粉', bg: '#231F29', surface: '#37303C', accent: '#D58DAF', text: '#F4E7F0', mat: 'satin', wp: 'art-ribbon', wp0: 'ribbon', font: 'serif' },
      { id: 'liquid-aurora', n: '液態極光', d: '液態玻璃、柔和光澤', bg: '#DCE3F4', surface: '#F1EDF8', accent: '#938CCA', text: '#42425F', mat: 'liquid', wp: 'art-aurora', wp0: 'aurora', font: 'sans' },
      { id: 'neon-system', n: '霓虹系統', d: '網格、霓虹邊框、等寬字', bg: '#111525', surface: '#212B40', accent: '#8178F5', text: '#EBEFFF', mat: 'tech', wp: 'art-neon', wp0: 'grid', font: 'mono' },
      { id: 'aether-grimoire', n: '以太魔典', d: '羊皮紙、燙金細節', bg: '#E8DFC9', surface: '#FCF5E4', accent: '#A1834C', text: '#58462D', mat: 'parchment', wp: 'art-aether', wp0: 'parchment', font: 'serif' },
      { id: 'clear-sky', n: '晴光', d: '白到淺藍、透亮玻璃', bg: '#EAF2FD', surface: '#FFFFFF', accent: '#4D8EF0', text: '#22324D', mat: 'glass', wp: 'art-clearsky', wp0: 'sky', font: 'sans' },
      { id: 'pink-fog', n: '粉霧', d: '奶油粉與淡紫的霧', bg: '#FBEFF5', surface: '#FFFFFF', accent: '#D86FA5', text: '#5A3550', mat: 'glass', wp: 'art-pinkfog', wp0: 'pinkfog', font: 'sans' },
      { id: 'celadon', n: '青瓷', d: '釉色青綠、安靜透光', bg: '#E3F1EC', surface: '#F7FCFA', accent: '#3F9A84', text: '#22463D', mat: 'paper', wp: 'art-celadon', wp0: 'celadon', font: 'serif' },
      { id: 'wisteria', n: '紫藤', d: '淡紫花簾、夜裡慢慢聊', bg: '#F1ECFB', surface: '#FDFBFF', accent: '#8A6FD8', text: '#3D3360', mat: 'liquid', wp: 'art-wisteria', wp0: 'wisteria', font: 'sans' },
      { id: 'apricot', n: '杏桃', d: '杏色暖光、午後的窗', bg: '#FFF3EA', surface: '#FFFDFB', accent: '#E07D5A', text: '#5A3A2C', mat: 'paper', wp: 'art-apricot', wp0: 'apricot', font: 'sans' },
      { id: 'ember', n: '炭火', d: '快熄的炭、暖橘一明一暗', bg: '#1A1210', surface: '#2A1E1A', accent: '#F08A4B', text: '#F6E6DC', mat: 'satin', wp: 'art-ember', wp0: 'ember', font: 'serif' },
      { id: 'moonlight', n: '月白', d: '冷月與淡藍的霧', bg: '#1E2330', surface: '#2B3244', accent: '#C9D3FF', text: '#EEF1FA', mat: 'glass', wp: 'art-moon', wp0: 'moon', font: 'sans' }
    ];
    /* 原本的樣子：手機一開始的樣子，不算在 16 套裡。單獨套用它＝把主題的設定拿掉（見 plain／reset），所以桌布、聊天室會回到系統自己畫的、跟著系統配色與日夜的樣子；
       在它上面改了別的（氣泡、桌布、字體…）才會存成一份主題，沒改到的地方照系統的 */
    BASE = { id: 'warmth', n: '原本的樣子', d: '餘溫一開始的樣子', bg: '#EDF2F7', surface: '#FFFFFF', accent: '#557DA6', text: '#27313D', mat: 'glass', wp: 'mist', font: 'sys', night: ['#252C38', '#3A4556', '#DDE3EB', '#A9C4E0'], mine: ['#AFC6DD', '#1F2B38'], mineN: ['#5E7FA3', '#F4F7FA'] };
    WALLS = [
      { id: 'starglass', n: '星夜', dark: true, bg: 'radial-gradient(60% 40% at 15% 10%, rgba(111,160,255,.45), rgba(111,160,255,0) 70%), radial-gradient(55% 45% at 90% 30%, rgba(255,140,210,.3), rgba(255,140,210,0) 70%), radial-gradient(60% 50% at 40% 90%, rgba(110,230,200,.2), rgba(110,230,200,0) 70%), #070A1A' },
      { id: 'paper', n: '奶茶紙', dark: false, bg: 'radial-gradient(80% 60% at 30% 20%, #FFFDF8, rgba(255,253,248,0) 70%), linear-gradient(180deg, #F4F0EA, #E8DFD2)' },
      { id: 'mint', n: '薄荷', dark: false, bg: 'radial-gradient(70% 50% at 80% 10%, rgba(180,230,205,.95), rgba(180,230,205,0) 70%), linear-gradient(180deg, #E9F5EE, #D5EADD)' },
      { id: 'berry', n: '莓果', dark: false, bg: 'radial-gradient(60% 50% at 20% 15%, rgba(255,190,215,.95), rgba(255,190,215,0) 70%), linear-gradient(180deg, #FCEDF3, #F2D6E3)' },
      { id: 'night', n: '夜紫', dark: true, bg: 'radial-gradient(70% 50% at 70% 10%, rgba(140,120,230,.45), rgba(140,120,230,0) 70%), linear-gradient(180deg, #22263A, #141726)' },
      { id: 'ribbon', n: '黑緞', dark: true, bg: 'radial-gradient(60% 50% at 80% 20%, rgba(213,141,175,.35), rgba(213,141,175,0) 70%), linear-gradient(160deg, #2E2734, #18141C)' },
      { id: 'aurora', n: '極光霧', dark: false, bg: 'radial-gradient(60% 45% at 20% 20%, rgba(170,210,255,.95), rgba(170,210,255,0) 70%), radial-gradient(60% 50% at 85% 40%, rgba(220,190,255,.9), rgba(220,190,255,0) 70%), radial-gradient(70% 50% at 40% 95%, rgba(190,240,230,.85), rgba(190,240,230,0) 70%), #E4E8F6' },
      { id: 'grid', n: '霓虹格', dark: true, bg: 'linear-gradient(rgba(129,120,245,.16) 1px, rgba(0,0,0,0) 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgba(129,120,245,.16) 1px, rgba(0,0,0,0) 1px) 0 0 / 28px 28px, radial-gradient(80% 50% at 50% 0%, rgba(129,120,245,.35), rgba(0,0,0,0) 70%), #0F1322' },
      { id: 'parchment', n: '羊皮紙', dark: false, bg: 'radial-gradient(80% 60% at 30% 30%, #FFF8E8, rgba(255,248,232,0) 70%), linear-gradient(180deg, #EADFC6, #D9C9A8)' },
      { id: 'sky', n: '晴空', dark: false, bg: 'radial-gradient(70% 50% at 80% 10%, rgba(150,200,255,.85), rgba(150,200,255,0) 70%), linear-gradient(180deg, #F0F6FF, #D8E6FA)' },
      { id: 'pinkfog', n: '粉霧', dark: false, bg: 'radial-gradient(60% 50% at 75% 20%, rgba(255,180,215,.85), rgba(255,180,215,0) 70%), radial-gradient(60% 50% at 20% 80%, rgba(210,190,255,.75), rgba(210,190,255,0) 70%), #FBEFF5' },
      { id: 'celadon', n: '青瓷', dark: false, bg: 'radial-gradient(70% 50% at 30% 10%, rgba(255,255,255,.7), rgba(255,255,255,0) 70%), linear-gradient(180deg, #E3F1EC, #C6E1D7)' },
      { id: 'wisteria', n: '紫藤', dark: false, bg: 'radial-gradient(70% 50% at 30% 15%, rgba(200,180,250,.9), rgba(200,180,250,0) 70%), linear-gradient(180deg, #F2EDFB, #DFD6F5)' },
      { id: 'apricot', n: '杏桃', dark: false, bg: 'radial-gradient(60% 50% at 80% 15%, rgba(255,200,160,.9), rgba(255,200,160,0) 70%), linear-gradient(180deg, #FFF4EC, #FADFCC)' },
      { id: 'ember', n: '炭火', dark: true, bg: 'radial-gradient(60% 45% at 50% 100%, rgba(255,120,60,.45), rgba(255,120,60,0) 70%), linear-gradient(180deg, #231815, #110B09)' },
      { id: 'moon', n: '月色', dark: true, bg: 'radial-gradient(50% 35% at 75% 12%, rgba(230,236,255,.55), rgba(230,236,255,0) 70%), linear-gradient(180deg, #2C3243, #191D29)' },
      { id: 'mist', n: '霧白', dark: false, bg: 'radial-gradient(90% 46% at 82% 0%, rgba(176,200,228,.5), rgba(176,200,228,0) 72%), linear-gradient(180deg, #F4F7FA, #E1E8F0)' },
      // 十六套主題自己的桌布（os/art/themes/<代號>-<day|night>-<p|w>.webp，tools/look-art 算出來的）：白天夜裡、直橫各一張，現在該用哪張由 bridge.js 的 YWThemeWall 決定
      { id: 'art-starglass', n: '星河玻璃', dark: true, art: 'starglass', c: '#0B1026', bg: '' },
      { id: 'art-milktea', n: '手撕紙', dark: false, art: 'milktea', c: '#EFE4D3', bg: '' },
      { id: 'art-mintdiary', n: '手帳頁', dark: false, art: 'mintdiary', c: '#E4F0E8', bg: '' },
      { id: 'art-berrynote', n: '草莓信紙', dark: false, art: 'berrynote', c: '#F6DDE4', bg: '' },
      { id: 'art-dream', n: '雲海月', dark: true, art: 'dream', c: '#1D2044', bg: '' },
      { id: 'art-ribbon', n: '黑綢緞帶', dark: true, art: 'ribbon', c: '#1C1820', bg: '' },
      { id: 'art-aurora', n: '液態光', dark: false, art: 'aurora', c: '#DCE3F4', bg: '' },
      { id: 'art-neon', n: '霓虹廣場', dark: true, art: 'neon', c: '#141733', bg: '' },
      { id: 'art-aether', n: '星盤羊皮', dark: false, art: 'aether', c: '#EADFC6', bg: '' },
      { id: 'art-clearsky', n: '晴天積雲', dark: false, art: 'clearsky', c: '#CFE4F8', bg: '' },
      { id: 'art-pinkfog', n: '霧湖', dark: false, art: 'pinkfog', c: '#F6DCE6', bg: '' },
      { id: 'art-celadon', n: '刻花青瓷', dark: false, art: 'celadon', c: '#CFE6DC', bg: '' },
      { id: 'art-wisteria', n: '紫藤花架', dark: false, art: 'wisteria', c: '#E4DAF4', bg: '' },
      { id: 'art-apricot', n: '杏桃午後', dark: false, art: 'apricot', c: '#F0C9A6', bg: '' },
      { id: 'art-ember', n: '炭裂', dark: true, art: 'ember', c: '#17100E', bg: '' },
      { id: 'art-moon', n: '月湖', dark: true, art: 'moon', c: '#5B768A', bg: '' }
    ];
    /* 每一套主題搭好的東西：在介面工作室點主題時一起放進草稿，一項一項列出來，不想換的可以關掉；按「套用」才寫進手機（見 kitWrite）。
       cs 聊天排版、b 氣泡（造型＋顏色）、n 日夜換成另一邊時的氣泡顏色 [對方底, 對方字, 你的底, 你的底尾端, 你的字]、parts 元件（ui-parts.js 的 SETS）、ic 圖示 [畫法, 底座, 裝飾, 顏色]、clock 主畫面大時鐘的字、deco 聊天室裡你的頭像框、tone 系統配色。
       已經套用過主題的人什麼都不會變：只有重新點主題、再按套用才會換。 */
    KITS = {
      'star-glass': { cs: 'glass', b: { th: '#1D2750', thInk: '#E8EFFF', mi: '#8CC4FF', mi2: '#A9B6FF', miInk: '#0E1E40', r: 18, fill: 'grad', shadow: 22, shape: 'frame' }, n: ['#F6F9FF', '#1D2C55', '#8CC4FF', '#A9B6FF', '#0E1E40'], parts: 'jelly', ic: ['glass', 'squircle', 'none', '#6FB4FF'], clock: 'sans', deco: 'white', tone: 'night' },
      'warmth-original': { cs: 'letter', b: { th: '#FFFBF3', thInk: '#4A3C36', mi: '#D9B8A6', mi2: '#D9B8A6', miInk: '#3A2720', r: 4, fill: 'solid', shape: 'torn' }, n: ['#3B2F28', '#F3E8DC', '#C79F8A', '#C79F8A', '#2C1A14'], parts: 'paper', ic: ['paper', 'squircle', 'none', '#9A6A50'], clock: 'didone', deco: 'double', tone: 'amber' },
      'mint-diary': { cs: 'mint', b: { th: '#FFF6C9', thInk: '#4A4218', mi: '#A9DCC2', mi2: '#A9DCC2', miInk: '#173A2C', r: 3, fill: 'solid', shape: 'sticky' }, n: ['#48442A', '#F7EFC4', '#74B99A', '#74B99A', '#0E2A20'], parts: 'lineart', ic: ['crayon', 'squircle', 'none', '#2F7D60'], clock: 'sans', deco: 'dash', tone: 'mint' },
      'strawberry-letter': { cs: 'lace', b: { th: '#FFF8F4', thInk: '#6B2E42', mi: '#E98BA2', mi2: '#E98BA2', miInk: '#43101F', r: 4, fill: 'solid', shape: 'stamp' }, n: ['#4A2029', '#FBE3E4', '#DA8094', '#DA8094', '#2E0813'], parts: 'candy', ic: ['sticker', 'squircle', 'none', '#D9506F'], clock: 'sans', deco: 'lace', tone: 'sakura' },
      'midnight-dream': { cs: 'capsule', b: { th: '#353A5E', thInk: '#EFEBFF', mi: '#C4B6FA', mi2: '#C4B6FA', miInk: '#231B4A', r: 16, fill: 'solid', shape: 'cloud' }, n: ['#FBFAFF', '#332B5E', '#C4B6FA', '#C4B6FA', '#231B4A'], parts: 'jelly', ic: ['pearl', 'circle', 'none', '#8F84D8'], clock: 'didone', deco: 'grad', tone: 'deep' },
      'black-ribbon': { cs: 'onyx', b: { th: '#3A3240', thInk: '#F6E9F1', mi: '#E9A9C2', mi2: '#E9A9C2', miInk: '#3D1024', r: 10, fill: 'solid', shadow: 20, shape: 'lace' }, n: ['#FFF8FB', '#43283A', '#E9A9C2', '#E9A9C2', '#3D1024'], parts: 'lineart', ic: ['jirai', 'squircle', 'none', ''], clock: 'didone', deco: 'lace', tone: 'graphite' },
      'liquid-aurora': { cs: 'glass', b: { th: '#F4F1FE', thInk: '#37345C', mi: '#BDB1F6', mi2: '#A4DBE6', miInk: '#1F1B47', r: 22, fill: 'grad', shadow: 24, shape: 'jelly' }, n: ['#2B2950', '#ECEAFB', '#A196E8', '#82C5D4', '#15112F'], parts: 'jelly', ic: ['holo', 'squircle', 'none', ''], clock: 'sans', deco: 'rainbow', tone: 'animeglass' },
      'neon-system': { cs: 'candywin', b: { th: '#1C2140', thInk: '#DDE6FF', mi: '#A99BFF', mi2: '#7FE0F2', miInk: '#12103A', r: 8, fill: 'grad', shape: 'bevel' }, n: ['#F4F5FF', '#221F55', '#A99BFF', '#7FE0F2', '#12103A'], parts: 'pixel', ic: ['neon', 'square', 'none', ''], clock: 'sans', deco: 'neon', tone: 'night' },
      'aether-grimoire': { cs: 'jadedesk', b: { th: '#FBF3DF', thInk: '#4C3A1E', mi: '#C9A55C', mi2: '#C9A55C', miInk: '#2C1E08', r: 3, fill: 'solid', shape: 'double' }, n: ['#2F2A1E', '#F1E6CC', '#BC9850', '#BC9850', '#1F1404'], parts: 'paper', ic: ['crayon', 'circle', 'none', '#86682C'], clock: 'didone', deco: 'gold', tone: 'deardiary' },
      'clear-sky': { cs: 'sky', b: { th: '#FFFFFF', thInk: '#24405E', mi: '#8CC6FA', mi2: '#76B4F6', miInk: '#0D2B4A', r: 21, fill: 'grad', shadow: 16, shape: 'drop' }, n: ['#2B4079', '#E6EFFB', '#74B2F0', '#62A2EA', '#071B33'], parts: 'warmth', ic: ['duo', 'squircle', 'none', '#2F78E0'], clock: 'sans', deco: 'white', tone: 'ocean' },
      'pink-fog': { cs: 'dusk', b: { th: '#FFFAFC', thInk: '#5F3A54', mi: '#F3BCD5', mi2: '#DCC4F2', miInk: '#4A1F3B', r: 18, fill: 'grad', shadow: 12, shape: 'pillow' }, n: ['#3B2C48', '#F6EAF4', '#D99ABC', '#BBA1DE', '#2A0F22'], parts: 'jelly', ic: ['duo', 'cloud', 'none', '#C65C93'], clock: 'sans', deco: 'sakura', tone: 'sakura' },
      'celadon': { cs: 'rain', b: { th: '#F6FBF8', thInk: '#22463D', mi: '#9FCFBE', mi2: '#9FCFBE', miInk: '#0F332A', r: 18, fill: 'solid', shadow: 10, shape: 'leaf' }, n: ['#1D3F37', '#E0F1EA', '#82B8A5', '#82B8A5', '#08251D'], parts: 'riso', ic: ['duo', 'circle', 'none', '#3F9A84'], clock: 'didone', deco: 'double', tone: 'mint' },
      'wisteria': { cs: 'crystal', b: { th: '#FFFDFF', thInk: '#443768', mi: '#D3C2F6', mi2: '#D3C2F6', miInk: '#33225F', r: 8, fill: 'solid', shape: 'tag' }, n: ['#352B57', '#EFEAFB', '#B4A0E8', '#B4A0E8', '#20124A'], parts: 'candy', ic: ['duo', 'drop', 'none', '#7A5FC8'], clock: 'sans', deco: 'dot', tone: 'violet' },
      'apricot': { cs: 'custard', b: { th: '#FFFBF4', thInk: '#5E3B2A', mi: '#F7B58D', mi2: '#F7B58D', miInk: '#46200E', r: 14, fill: 'solid', shadow: 14, shape: 'stitch' }, n: ['#47281B', '#FBEADC', '#E8A078', '#E8A078', '#33130A'], parts: 'candy', ic: ['duo', 'circle', 'none', '#D9612F'], clock: 'sans', deco: 'dot', tone: 'amber' },
      'ember': { cs: 'night', b: { th: '#332420', thInk: '#F8E9DF', mi: '#F2A062', mi2: '#F2A062', miInk: '#34150A', r: 6, fill: 'solid', shape: 'ticket' }, n: ['#FFF6EE', '#4A2A1C', '#F2A062', '#F2A062', '#34150A'], parts: 'riso', ic: ['neon', 'squircle', 'none', '#F08A4B'], clock: 'didone', deco: 'gold', tone: 'darkroom' },
      'moonlight': { cs: 'tide', b: { th: '#2F3A50', thInk: '#EDF2FC', mi: '#D5DFF6', mi2: '#D5DFF6', miInk: '#1B2740', r: 22, fill: 'solid', shadow: 14, shape: 'pill' }, n: ['#FFFFFF', '#26324A', '#B9CAEE', '#B9CAEE', '#1B2740'], parts: 'plain', ic: ['mono', 'circle', 'none', ''], clock: 'sans', deco: 'white', tone: 'night' }
    };
    CHATSTYLES = [
      { id: 'follow', n: '跟著介面' },
      { id: 'ink', n: '墨染', b0: '#EEEDEA', wall: 'radial-gradient(80% 50% at 20% 0%, rgba(0,0,0,.07), rgba(0,0,0,0) 70%), linear-gradient(180deg, #F5F4F1, #E5E3DE)', surf: 'rgba(255,255,255,.86)', tx: '#1E1D1B', th: '#FFFFFF', thInk: '#1E1D1B', mi: '#1E1D1B', mi2: '#3B3A37', miInk: '#F6F5F1', ac: '#1E1D1B', font: 'serif' },
      { id: 'book', n: '舊書頁', b0: '#EADFC9', wall: 'radial-gradient(90% 60% at 30% 20%, #FAF3E3, rgba(250,243,227,0) 70%), linear-gradient(180deg, #EFE5D1, #DFCFB1)', surf: 'rgba(250,244,232,.94)', tx: '#4A3C2A', th: '#FBF6EA', thInk: '#4A3C2A', mi: '#CDB894', mi2: '#BBA27A', miInk: '#33281A', ac: '#94723F', font: 'serif' },
      { id: 'frost', n: '霧面', b0: '#E6E2F6', wall: 'radial-gradient(60% 45% at 20% 15%, #FFD9EC, rgba(255,217,236,0) 70%), radial-gradient(60% 50% at 85% 50%, #CFE0FF, rgba(207,224,255,0) 70%), #ECE8F8', surf: 'rgba(255,255,255,.5)', tx: '#3D3A5C', th: '#FFFFFF', thInk: '#3D3A5C', mi: '#B6ADF3', mi2: '#9C92EE', miInk: '#26224F', ac: '#8C82E8', glass: true, fill: 'glass' },
      { id: 'dream', n: '夢遊', b0: '#EDE7EF', wall: 'radial-gradient(55% 40% at 80% 10%, rgba(255,200,230,.9), rgba(255,200,230,0) 70%), radial-gradient(60% 45% at 10% 60%, rgba(200,225,255,.85), rgba(200,225,255,0) 70%), radial-gradient(60% 40% at 70% 95%, rgba(220,255,235,.8), rgba(220,255,235,0) 70%), #EFEAF2', surf: 'rgba(255,255,255,.6)', tx: '#4A4560', th: '#FFFFFF', thInk: '#4A4560', mi: '#C9C2EE', mi2: '#F2C6DE', miInk: '#3A3456', ac: '#A99CE6', glass: true },
      { id: 'neon', n: '夜霓', b0: '#14131F', dark: true, wall: 'radial-gradient(60% 40% at 85% 10%, rgba(255,80,200,.28), rgba(255,80,200,0) 70%), radial-gradient(60% 45% at 10% 80%, rgba(80,200,255,.24), rgba(80,200,255,0) 70%), #12111C', surf: 'rgba(30,28,48,.78)', tx: '#EDEBFF', th: '#24223A', thInk: '#EDEBFF', mi: '#7B5CFF', mi2: '#FF5CC8', miInk: '#FFFFFF', ac: '#B07CFF', glass: true },
      { id: 'morandi', n: '灰粉', b0: '#ECE5DE', wall: 'linear-gradient(180deg, #EEE7E0, #E0D6CC)', surf: 'rgba(248,244,240,.92)', tx: '#4F4741', th: '#F8F4F0', thInk: '#4F4741', mi: '#C9A9A0', mi2: '#B99A92', miInk: '#2F2622', ac: '#A88C83' },
      { id: 'term', n: '螢幕綠', b0: '#070B08', dark: true, wall: 'repeating-linear-gradient(0deg, rgba(56,224,123,.05) 0 1px, rgba(0,0,0,0) 1px 4px), #070B08', surf: 'rgba(10,20,13,.92)', tx: '#B8F5CC', th: '#38E07B', thInk: '#B8F5CC', mi: '#38E07B', mi2: '#38E07B', miInk: '#38E07B', ac: '#38E07B', font: 'mono', fill: 'line' },
      { id: 'shoal', n: '淺灘', b0: '#E3F2F4', wall: 'radial-gradient(70% 50% at 50% 0%, rgba(255,255,255,.9), rgba(255,255,255,0) 70%), linear-gradient(180deg, #E6F5F6, #C8E5E8)', surf: 'rgba(255,255,255,.7)', tx: '#2D4C52', th: '#FFFFFF', thInk: '#2D4C52', mi: '#9ED6DC', mi2: '#7FC4CC', miInk: '#173A40', ac: '#4AA8B4', glass: true },
      { id: 'rainwin', n: '雨夜窗', b0: '#3A4252', dark: true, wall: 'repeating-linear-gradient(100deg, rgba(255,255,255,.07) 0 1px, rgba(255,255,255,0) 1px 16px), radial-gradient(50% 35% at 70% 20%, rgba(255,200,140,.18), rgba(0,0,0,0) 70%), linear-gradient(180deg, #465063, #2B3140)', surf: 'rgba(40,46,60,.7)', tx: '#E9EDF5', th: '#525C70', thInk: '#E9EDF5', mi: '#9FB4D8', mi2: '#B8C6E2', miInk: '#1C2433', ac: '#A9BEE2', glass: true },
      { id: 'gridbook', n: '方格手帳', b0: '#FBF7EE', wall: 'linear-gradient(rgba(170,140,100,.16) 1px, rgba(0,0,0,0) 1px) 0 0 / 20px 20px, linear-gradient(90deg, rgba(170,140,100,.16) 1px, rgba(0,0,0,0) 1px) 0 0 / 20px 20px, #FBF7EE', surf: 'rgba(255,253,248,.95)', tx: '#4D4234', th: '#FFFFFF', thInk: '#4D4234', mi: '#F3D27E', mi2: '#EFC25E', miInk: '#3E3220', ac: '#C9963A', font: 'hand' },
      { id: 'stardust', n: '星塵', b0: '#0F1430', dark: true, wall: 'radial-gradient(circle at 18% 22%, #FFFFFF 0 1px, rgba(255,255,255,0) 1.6px), radial-gradient(circle at 72% 16%, #FFFFFF 0 1px, rgba(255,255,255,0) 1.6px), radial-gradient(circle at 42% 64%, #FFFFFF 0 1.2px, rgba(255,255,255,0) 2px), radial-gradient(circle at 86% 58%, #FFFFFF 0 1px, rgba(255,255,255,0) 1.6px), radial-gradient(circle at 12% 84%, #FFFFFF 0 1px, rgba(255,255,255,0) 1.6px), radial-gradient(circle at 60% 90%, #FFFFFF 0 .8px, rgba(255,255,255,0) 1.4px), radial-gradient(60% 40% at 50% 0%, rgba(120,140,255,.35), rgba(0,0,0,0) 70%), #0F1430', surf: 'rgba(28,34,72,.72)', tx: '#E8ECFF', th: '#262E5E', thInk: '#E8ECFF', mi: '#7F9BFF', mi2: '#B39CFF', miInk: '#0E1230', ac: '#9FB4FF', glass: true }
    ];
    BUBBLES = [
      { id: 'follow', n: '跟著風格' },
      { id: 'cream', n: '奶霜', th: '#FFF8EC', thInk: '#5A4632', mi: '#F6D79A', mi2: '#F1C77A', miInk: '#4A3720', r: 18, tail: 'none', fill: 'solid', bd: true, shadow: 18 },
      { id: 'lime', n: '青檸', th: '#F1FBF5', thInk: '#2E5240', mi: '#8FD8B0', mi2: '#6CC79A', miInk: '#123826', r: 18, tail: 'corner', fill: 'solid', bd: true, shadow: 14 },
      { id: 'navy', n: '夜藍', th: '#262B45', thInk: '#E9ECFF', mi: '#6E6BEA', mi2: '#8C7CF2', miInk: '#FFFFFF', r: 18, tail: 'none', fill: 'grad', shadow: 30 },
      { id: 'clear', n: '透明', th: '#FFFFFF', thInk: '', mi: '#FFFFFF', mi2: '#FFFFFF', miInk: '', r: 20, tail: 'none', fill: 'glass', bd: true, shadow: 10 },
      { id: 'sticky', n: '便利貼', th: '#FFF3B0', thInk: '#4A4220', mi: '#FFD1DC', mi2: '#FFC2D1', miInk: '#5A2A36', r: 3, tail: 'none', fill: 'solid', shadow: 55 },
      { id: 'outline', n: '描邊', th: '#FFFFFF', thInk: '', mi: '#6F8CFF', mi2: '#6F8CFF', miInk: '', r: 20, tail: 'none', fill: 'line', shadow: 0 },
      { id: 'peach', n: '桃子汽水', th: '#FFF1EC', thInk: '#7A4034', mi: '#FFAA96', mi2: '#FF8CA6', miInk: '#FFFFFF', r: 20, tail: 'dot', fill: 'grad', shadow: 22 },
      { id: 'inkb', n: '墨黑', th: '#F4F3F0', thInk: '#1D1C1A', mi: '#171717', mi2: '#2A2A2A', miInk: '#FFFFFF', r: 10, tail: 'sharp', fill: 'solid', shadow: 16 },
      { id: 'cotton', n: '棉花', th: '#FFFFFF', thInk: '#4B4A66', mi: '#CDC5F6', mi2: '#BAB2F2', miInk: '#2F2B55', r: 24, tail: 'dot', fill: 'solid', shadow: 34 },
      { id: 'knit', n: '針織', th: '#F6EBDD', thInk: '#5B4030', mi: '#B9775A', mi2: '#A9684D', miInk: '#FFF4EA', r: 16, tail: 'none', fill: 'solid', dash: true, shadow: 20 },
      { id: 'dawn', n: '晨光', th: '#FFF6EE', thInk: '#6A4230', mi: '#FFC08A', mi2: '#FF9A76', miInk: '#5A2A12', r: 22, tail: 'corner', fill: 'grad', shadow: 24 },
      // 顏色＋造型一整套（shape 見 os/bubble-shapes.js）
      { id: 'post', n: '郵差', th: '#FBF4E6', thInk: '#5A3A2A', mi: '#D9705A', mi2: '#D9705A', miInk: '#2B0F09', r: 4, fill: 'solid', shape: 'stamp' },
      { id: 'kraft', n: '牛皮紙', th: '#EADBC2', thInk: '#4A3722', mi: '#C79F6E', mi2: '#C79F6E', miInk: '#2E1D0B', r: 4, fill: 'solid', shape: 'torn' },
      { id: 'memo', n: '黃便條', th: '#FFF1A6', thInk: '#4A4015', mi: '#BFE3D0', mi2: '#BFE3D0', miInk: '#1E4033', r: 3, fill: 'solid', shape: 'sticky' },
      { id: 'riso', n: '藍印', th: '#E9EEFF', thInk: '#1B2F8F', mi: '#FF9D87', mi2: '#FF9D87', miInk: '#1B2560', r: 9, fill: 'solid', shape: 'misprint' },
      { id: 'invite', n: '請帖', th: '#FFFDF7', thInk: '#7A2536', mi: '#7F2438', mi2: '#7F2438', miInk: '#FBE9C8', r: 3, fill: 'solid', shape: 'double' },
      { id: 'manga', n: '黑白漫畫', th: '#FFFFFF', thInk: '#141416', mi: '#FFE14D', mi2: '#FFE14D', miInk: '#141416', r: 2, fill: 'solid', shape: 'comic' },
      { id: 'bit', n: '像素綠', th: '#F1F7DC', thInk: '#26401F', mi: '#9CCB6B', mi2: '#9CCB6B', miInk: '#182C12', r: 3, fill: 'solid', shape: 'pixel' },
      { id: 'cinema', n: '電影票', th: '#FFF3DF', thInk: '#5B3320', mi: '#F2B84B', mi2: '#F2B84B', miInk: '#43280A', r: 6, fill: 'solid', shape: 'ticket' },
      { id: 'negative', n: '底片', th: '#35313A', thInk: '#F1ECF4', mi: '#E4A15F', mi2: '#E4A15F', miInk: '#2F1A08', r: 3, fill: 'solid', shape: 'film' },
      { id: 'pane', n: '老電腦', th: '#F4F1FA', thInk: '#3A3358', mi: '#C9B8F5', mi2: '#C9B8F5', miInk: '#2A1F52', r: 5, fill: 'solid', shape: 'window' },
      { id: 'cumulus', n: '晴天雲', th: '#FFFFFF', thInk: '#31506E', mi: '#A9D3F7', mi2: '#A9D3F7', miInk: '#163B5C', r: 16, fill: 'solid', shape: 'cloud' },
      { id: 'dew', n: '水滴', th: '#EAF6F4', thInk: '#22504B', mi: '#7CCFC4', mi2: '#5DB9C6', miInk: '#0C332F', r: 21, fill: 'grad', shadow: 16, shape: 'drop' },
      { id: 'grape', n: '葡萄凍', th: '#F3EBFB', thInk: '#4A2E6B', mi: '#B58BE8', mi2: '#9A78E0', miInk: '#1F0C3D', r: 22, fill: 'grad', shadow: 24, tail: 'dot', shape: 'jelly' },
      { id: 'satin', n: '緞帶盒', th: '#FFF4F6', thInk: '#8A3350', mi: '#F6B7C6', mi2: '#F6B7C6', miInk: '#5E1B33', r: 10, fill: 'solid', shadow: 14, shape: 'ribbon' },
      { id: 'sticker', n: '星星貼', th: '#FFFBEA', thInk: '#5A4A1C', mi: '#8FA9F2', mi2: '#8FA9F2', miInk: '#142250', r: 16, fill: 'solid', shadow: 14, shape: 'star' },
      { id: 'critter', n: '小動物', th: '#F7EFE8', thInk: '#5C4436', mi: '#F3C9A6', mi2: '#F3C9A6', miInk: '#4C2B14', r: 18, fill: 'solid', shadow: 12, shape: 'ears' },
      { id: 'doily', n: '蕾絲桌巾', th: '#FFFFFF', thInk: '#5B4A5E', mi: '#E3D3E8', mi2: '#E3D3E8', miInk: '#43304A', r: 4, fill: 'solid', shape: 'lace' },
      { id: 'quilt', n: '縫布', th: '#EFE9DC', thInk: '#46503F', mi: '#A9BD96', mi2: '#A9BD96', miInk: '#22301A', r: 14, fill: 'solid', shadow: 16, shape: 'stitch' },
      { id: 'pencil', n: '鉛筆稿', th: '#FFFFFF', thInk: '#3B3B40', mi: '#ECE9E2', mi2: '#ECE9E2', miInk: '#2A2A2E', r: 12, fill: 'solid', shape: 'sketch' }
    ];
    STAR = 'polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)';
    FRAMES = [
      { id: 'none', n: '不戴', ring: 'rgba(0,0,0,0)', pad: 0, glow: 'none', parts: [] },
      { id: 'silver', n: '細銀', ring: 'linear-gradient(135deg, #FFFFFF, #A9B0C2 45%, #EEF0F6 70%, #8E96AA)', pad: 2, glow: '0 0 0 1px rgba(255,255,255,.35)', parts: [] },
      { id: 'warm', n: '暖光', ring: 'conic-gradient(from 210deg, #FFB38A, #FF8FA8, #FFD79A, #FFB38A)', pad: 2.5, glow: '0 0 12px rgba(255,160,140,.6)', parts: [] },
      { id: 'orbit', n: '星軌', ring: 'rgba(0,0,0,0)', pad: 3, glow: 'none', parts: [{ l: -3, t: -3, w: 42, h: 42, r: '50%', bd: '1.5px dashed #F2C46B' }, { l: 27, t: -6, w: 12, h: 12, bg: '#FFD66B', clip: this.STAR }] },
      { id: 'moon', n: '新月', ring: 'linear-gradient(160deg, #C3CEFF, #7F8FE0)', pad: 2, glow: '0 0 10px rgba(140,160,255,.45)', parts: [{ l: -5, t: -6, w: 15, h: 15, r: '50%', sh: '4px 3px 0 0 #9FB0FF' }] },
      { id: 'petal', n: '櫻瓣', ring: 'linear-gradient(135deg, #FFD6E4, #F39BBA)', pad: 2, glow: 'none', parts: [{ l: 26, t: 25, w: 10, h: 6, r: '60% 40% 60% 40%', bg: '#F7A8C4', tf: 'rotate(28deg)' }, { l: 30, t: 19, w: 8, h: 5, r: '60% 40% 60% 40%', bg: '#FFC6DA', tf: 'rotate(-38deg)' }, { l: 22, t: 31, w: 8, h: 5, r: '60% 40% 60% 40%', bg: '#F08FB0', tf: 'rotate(72deg)' }] },
      { id: 'bow', n: '蝴蝶結', ring: 'linear-gradient(135deg, #F9BDD0, #DA7B9E)', pad: 2, glow: 'none', parts: [{ l: 21, t: -4, w: 10, h: 11, bg: '#F07AA0', clip: 'polygon(0 0, 100% 50%, 0 100%)' }, { l: 31, t: -4, w: 10, h: 11, bg: '#F07AA0', clip: 'polygon(100% 0, 0 50%, 100% 100%)' }, { l: 28.5, t: -0.5, w: 5, h: 5, r: '50%', bg: '#FFD3E1' }] },
      { id: 'cat', n: '喵耳', ring: '#2B2733', pad: 2, glow: 'none', parts: [{ l: 0, t: -8, w: 14, h: 14, z: -1, bg: '#2B2733', clip: 'polygon(0 100%, 18% 0, 100% 72%)' }, { l: 22, t: -8, w: 14, h: 14, z: -1, bg: '#2B2733', clip: 'polygon(0 72%, 82% 0, 100% 100%)' }, { l: 3, t: -4, w: 7, h: 7, z: -1, bg: '#E99AB2', clip: 'polygon(0 100%, 18% 0, 100% 72%)' }, { l: 26, t: -4, w: 7, h: 7, z: -1, bg: '#E99AB2', clip: 'polygon(0 72%, 82% 0, 100% 100%)' }] },
      { id: 'bunny', n: '兔耳', ring: '#FFFFFF', pad: 2, glow: '0 0 0 1px rgba(0,0,0,.06)', parts: [{ l: 7, t: -15, w: 8, h: 19, z: -1, r: '50%', bg: '#FFFFFF', tf: 'rotate(-12deg)', sh: '0 0 0 1px rgba(0,0,0,.06)' }, { l: 9.5, t: -11.5, w: 3, h: 12, z: -1, r: '50%', bg: '#F6B9CB', tf: 'rotate(-12deg)' }, { l: 21, t: -15, w: 8, h: 19, z: -1, r: '50%', bg: '#FFFFFF', tf: 'rotate(12deg)', sh: '0 0 0 1px rgba(0,0,0,.06)' }, { l: 23.5, t: -11.5, w: 3, h: 12, z: -1, r: '50%', bg: '#F6B9CB', tf: 'rotate(12deg)' }] },
      { id: 'bear', n: '小熊', ring: 'linear-gradient(135deg, #C99A6E, #9C6B45)', pad: 2.5, glow: 'none', parts: [{ l: -1, t: -2, w: 13, h: 13, z: -1, r: '50%', bg: '#A97650' }, { l: 2, t: 1, w: 7, h: 7, z: -1, r: '50%', bg: '#E5BFA0' }, { l: 24, t: -2, w: 13, h: 13, z: -1, r: '50%', bg: '#A97650' }, { l: 27, t: 1, w: 7, h: 7, z: -1, r: '50%', bg: '#E5BFA0' }] },
      { id: 'halo', n: '光環', ring: 'linear-gradient(135deg, #FFF7DA, #F1D387)', pad: 2, glow: '0 0 10px rgba(255,225,140,.55)', parts: [{ l: 8, t: -9, w: 20, h: 7, r: '50%', bd: '2px solid #F5D77A', sh: '0 0 6px rgba(255,220,120,.9)' }, { l: -9, t: 12, w: 12, h: 15, z: -1, r: '70% 10% 60% 40%', bg: 'rgba(255,255,255,.95)', sh: '0 0 0 1px rgba(210,215,235,.9)' }, { l: 33, t: 12, w: 12, h: 15, z: -1, r: '10% 70% 40% 60%', bg: 'rgba(255,255,255,.95)', sh: '0 0 0 1px rgba(210,215,235,.9)' }] },
      { id: 'online', n: '在線', ring: 'linear-gradient(135deg, #94E8AE, #45BE73)', pad: 2.5, glow: 'none', parts: [{ l: 5, t: 29, w: 26, h: 11, z: 2, r: '6px', bg: '#3DBE6E', sh: '0 0 0 1.5px #FFFFFF', c: '#FFFFFF', fs: 7, txt: '在線' }] }
    ];
    CHATBG = [
      { id: 'follow', n: '跟著主題' },
      { id: 'aurora', n: '北極光', bg: 'radial-gradient(60% 50% at 20% 20%, rgba(120,240,200,.55), rgba(120,240,200,0) 70%), radial-gradient(50% 50% at 80% 30%, rgba(150,120,255,.5), rgba(150,120,255,0) 70%), radial-gradient(70% 60% at 50% 90%, rgba(80,160,255,.45), rgba(80,160,255,0) 70%), #0E1430' },
      { id: 'sakura', n: '落櫻', bg: 'radial-gradient(50% 40% at 80% 20%, rgba(255,170,200,.6), rgba(255,170,200,0) 70%), radial-gradient(60% 50% at 20% 80%, rgba(255,210,225,.75), rgba(255,210,225,0) 70%), #FFF3F7' },
      { id: 'sea', n: '海平面', bg: 'linear-gradient(180deg, #C4E8F6 0%, #8CCBE8 45%, #5FA8D3 100%)' },
      { id: 'sunset', n: '夕燒', bg: 'linear-gradient(180deg, #FFD3A5 0%, #FD9DA0 45%, #B98BD8 100%)' },
      { id: 'dusk', n: '暮色', bg: 'linear-gradient(180deg, #E6C3A6 0%, #B79094 60%, #8C7A99 100%)' },
      { id: 'soda', n: '汽水', bg: 'radial-gradient(40% 30% at 70% 30%, rgba(255,255,255,.7), rgba(255,255,255,0) 70%), linear-gradient(160deg, #FFE3D6, #FFD0C2 40%, #FCE9E2)' },
      { id: 'mist', n: '晨霧', bg: 'linear-gradient(180deg, #F0F2EE, #DCE2DB)' },
      { id: 'night', n: '深夜', bg: 'linear-gradient(180deg, #2A2D55, #191B36)' },
      { id: 'gridp', n: '方格紙', bg: 'linear-gradient(rgba(150,120,90,.14) 1px, rgba(0,0,0,0) 1px) 0 0 / 22px 22px, linear-gradient(90deg, rgba(150,120,90,.14) 1px, rgba(0,0,0,0) 1px) 0 0 / 22px 22px, #FBF7EE' },
      { id: 'dots', n: '圓點', bg: 'radial-gradient(rgba(160,130,110,.35) 1.2px, rgba(0,0,0,0) 1.7px) 0 0 / 18px 18px, #F8F3EC' },
      { id: 'drizzle', n: '雨絲', isNew: true, bg: 'repeating-linear-gradient(105deg, rgba(255,255,255,.2) 0 1px, rgba(255,255,255,0) 1px 14px), linear-gradient(180deg, #C5CCD6, #98A3B3)' }
    ];
    SKINS = [
      { id: 'rose', n: '玫瑰玻璃', en: 'ROSE GLASS', bg: '#121116', box: '#25232D', p: '#FF6B89', s: '#D9B4F2', a: '#9DDAC7', mode: 'cover', disc: 'clear', glow: 'soft', btn: 'pill' },
      { id: 'midnight', n: '午夜黑膠', en: 'MIDNIGHT VINYL', bg: '#0B0B0E', box: '#1A1A20', p: '#E8C27A', s: '#9AA0B5', a: '#FF6B89', mode: 'vinyl', disc: 'black', glow: 'soft', btn: 'circle' },
      { id: 'y2k', n: 'Y2K 磁帶', en: 'Y2K CASSETTE', bg: '#1A1630', box: '#2A2448', p: '#7CF5DD', s: '#FF9AD6', a: '#FFE27A', mode: 'cassette', disc: 'clear', glow: 'neon', btn: 'square' },
      { id: 'mint', n: '薄荷水晶', en: 'MINT CRYSTAL', bg: '#0F1A1A', box: '#1B2B2A', p: '#9DDAC7', s: '#C8F0E8', a: '#D9B4F2', mode: 'cd', disc: 'holo', glow: 'soft', btn: 'circle' }
    ];

    hx(c) {
      if (typeof c !== 'string') return null;
      const m = c.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
      if (!m) return null;
      let h = m[1];
      if (h.length === 3) h = h.split('').map((x) => x + x).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    toHex(r, g, b) { return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase(); }
    rgba(c, a) { const v = this.hx(c); return v ? 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + a + ')' : c; }
    mix(a, b, t) { const x = this.hx(a), y = this.hx(b); if (!x || !y) return a; return this.toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
    lum(c) { const v = this.hx(c); if (!v) return 0.5; const f = (u) => { u /= 255; return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); }; return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]); }
    contrast(a, b) { const x = this.lum(a), y = this.lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    inkOn(c) { return this.contrast(c, '#FFFFFF') >= this.contrast(c, '#16161E') ? '#FFFFFF' : '#16161E'; }
    toHsl(c) {
      const v = this.hx(c) || [111, 180, 255];
      const r = v[0] / 255, g = v[1] / 255, b = v[2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      let h = 0, s = 0; const l = (mx + mn) / 2;
      if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
      return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
    }
    hsl(h, s, l) {
      s /= 100; l /= 100;
      const k = (n) => (n + h / 30) % 12;
      const a = s * Math.min(l, 1 - l);
      const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
      return this.toHex(f(0) * 255, f(8) * 255, f(4) * 255);
    }
    autoAc2(ac) { const H = this.toHsl(ac); return this.hsl((H.h + 36) % 360, Math.min(92, H.s + 4), Math.max(30, Math.min(78, H.l + 4))); }
    fontById(id) {
      id = this.FONT_LEGACY[id] || id;
      if (typeof id === 'string' && id.indexOf('imp:') === 0) {
        const x = this.imported().find((y) => 'imp:' + y.id === id);
        return x ? { id, n: x.n, g: '', lang: 'imp', cat: '匯入', lic: '你匯入的字體', imp: true, size: x.size } : null;
      }
      const f = this.FONTLIB.find((y) => y[0] === id);
      return f ? { id: f[0], n: f[1], g: f[2], lang: f[3], cat: f[4], lic: f[5], imp: false } : null;
    }
    fontIds() { return this.FONTLIB.map((f) => f[0]).concat(Object.keys(this.FONT_LEGACY), this.imported().map((x) => 'imp:' + x.id)); }
    fontFam(id) {
      const f = this.fontById(id);
      if (!f || f.id === 'sys') return this.FONT_BASE;
      if (f.id === 'mono') return "ui-monospace, 'SF Mono', Menlo, 'Noto Sans TC', monospace";
      if (f.imp) return "'warmimp-" + f.id.slice(4) + "', " + this.FONT_BASE;
      const tail = f.cat === '明體' || f.cat === '楷書' ? "'Noto Serif TC', serif" : this.FONT_BASE;
      return "'" + f.g + "', " + tail;
    }
    fontOf(id) { const f = this.fontById(id) || this.fontById('sys'); return { n: f.n, ff: this.fontFam(f.id), lic: f.lic }; }
    tplOf(id) { return id === this.BASE.id ? this.BASE : this.TPL.find((x) => x.id === id) || this.TPL[0]; }
    hasTpl(id) { return id === this.BASE.id || this.TPL.some((x) => x.id === id); }
    wallOf(id) { return this.WALLS.find((x) => x.id === id) || this.WALLS[0]; }
    /** 主題桌布的 CSS。hold＝不跟日夜換（主題自己指定深色時） */
    wallArt(W, night, wide, hold) { return 'url("art/themes/' + W.art + '-' + (night ? 'night' : 'day') + '-' + (wide ? 'w' : 'p') + '.webp' + (hold ? '#on' : '') + '") center / cover no-repeat, ' + W.c; }
    /** 清單裡的小圖：主題桌布用縮好的那張，其他用它自己 */
    wallThumb(W, night) { return W.art ? 'url("art/themes/' + W.art + '-' + (night ? 'night' : 'day') + '-pv.webp") center / cover no-repeat, ' + W.c : W.bg; }
    /** 這張桌布是不是主題自己附的（wp0＝換新桌布以前的那張漸層，舊的主題照樣算） */
    wpDef(tp, wp) { return wp === tp.wp || (!!tp.wp0 && wp === tp.wp0); }
    // ---------- 主題搭好的東西 ----------
    kitBub(id) { const k = this.KITS[id]; if (!k) return null; const C = this._kb || (this._kb = {}); return JSON.parse(JSON.stringify(C[id] || (C[id] = this.sanitize({ tpl: id, bubble: Object.assign({ preset: 'custom', pad: 10, shadow: 0, tail: 'none', bd: false, dash: false }, k.b) }).tok.bubble))); }
    /** 這份氣泡就是某一套主題搭的那一份：另一邊（主題是亮的＝夜裡，主題是暗的＝白天）的顏色。使用者動過一點點就不算，照他的 */
    kitFlip(b) {
      if (!b || !b.th) return null;
      const id = Object.keys(this.KITS).find((x) => { const k = this.kitBub(x); return Object.keys(k).every((f) => k[f] === b[f]); }), k = id && this.KITS[id]; if (!k || !k.n) return null;
      return { dark: /^(night|deep|graphite|darkroom)$/.test(k.tone), b: Object.assign({}, b, { th: k.n[0], thInk: k.n[1], mi: k.n[2], mi2: k.n[3], miInk: k.n[4] }) };
    }
    /** 現在（白天或夜裡）看到的那一組；不是主題搭的就原樣 */
    kitSeen(b, night) { const x = this.kitFlip(b); return x && x.dark !== !!night ? x.b : b; }
    /** 寫在別的設定裡的那幾項（聊天排版、大時鐘、頭像框、圖示、系統配色），草稿裡放在 tok.kit */
    kitOf(id) { const k = this.KITS[id]; return k ? { cs: k.cs, clock: k.clock, deco: k.deco, icons: { style: k.ic[0], shape: k.ic[1], deco: k.ic[2], color: k.ic[3] }, tone: k.tone } : null; }
    KIT0 = { cs: 'warmth', clock: '', deco: 'none', icons: { style: 'design', shape: 'squircle', deco: 'none', color: '' }, tone: 'mist' };
    /** 圖示沒有自己挑過：原本的畫法，或外殼跟著開場主題放的那一套（style dream） */
    iconFree(i) { return (i.style === 'design' || i.style === 'dream') && i.deco === 'none' && !i.color; }
    /** 手機現在用的 */
    kitNow() {
      const i = this.json('warmth.icons', null) || {}, d = ((this.json(LOOK, null) || {}).deco || {}).me || {}, D = this.KIT0.icons;
      return { cs: this.get('warmth.chat.look.style') || 'warmth', clock: this.get('warmth.home.clockfont') || '', deco: d.f || 'none', icons: { style: i.style || D.style, shape: i.shape || D.shape, deco: i.deco || D.deco, color: i.color || '' }, tone: this.get('warmth.ui.tone') || 'mist' };
    }
    kitClean(o) {
      if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
      const r = {}, w = (v) => typeof v === 'string' && /^[a-z0-9]{2,12}$/.test(v), i = o.icons;
      ['cs', 'deco', 'tone'].forEach((k) => { if (w(o[k])) r[k] = o[k]; });
      if (['', 'sans', 'didone'].indexOf(o.clock) >= 0) r.clock = o.clock;
      if (o.wall === 0) r.wall = 0;   // 桌布不換
      if (i && typeof i === 'object' && w(i.style)) r.icons = { style: i.style, shape: w(i.shape) ? i.shape : 'squircle', deco: w(i.deco) ? i.deco : 'none', color: this.hx(i.color) ? i.color : '' };
      return Object.keys(r).length ? r : null;
    }
    /** 把草稿裡的搭配寫進手機。每個 App 自己換過的圖示、各位 TA 的頭像框都留著；聊天排版與系統配色由呼叫的人換（它們有自己的開關） */
    kitWrite(kit) {
      const jobs = [], now = this.kitNow(), j = (v) => JSON.stringify(v);
      if (kit.clock !== undefined && kit.clock !== now.clock) jobs.push(['warmth.home.clockfont', kit.clock || null]);
      if (kit.icons && j(kit.icons) !== j(now.icons)) jobs.push(['warmth.icons', JSON.stringify(Object.assign({ v: 1 }, this.json('warmth.icons', null) || {}, kit.icons))]);
      if (kit.deco && kit.deco !== now.deco) { const L = this.json(LOOK, null) || {}; L.deco = Object.assign({}, L.deco); L.deco.me = Object.assign({ d: 'none' }, L.deco.me, { f: kit.deco });
        // 換回沒有框：空的紀錄不留著，跟沒換過一樣
        if (kit.deco === 'none' && L.deco.me.d === 'none') { delete L.deco.me; if (!Object.keys(L.deco).length) delete L.deco; }
        jobs.push([LOOK, Object.keys(L).length ? JSON.stringify(L) : null]); }
      const was = jobs.map((x) => [x[0], this.get(x[0])]);
      if (!jobs.every((x) => this.set(x[0], x[1]))) { was.forEach((x) => this.set(x[0], x[1])); return false; }
      jobs.forEach((x) => this.poke(x[0])); return true;
    }
    fromTpl(id) {
      const t = this.tplOf(id);
      const icStyle = { glass: 'glass', liquid: 'glass', tech: 'line' }[t.mat] || 'tint';
      return {
        tpl: t.id, bg: t.bg, surface: t.surface, accent: t.accent, accent2: '', text: t.text, mat: t.mat, wp: t.wp, font: t.font, chatFont: '',
        fscale: 1, radius: 1, mode: 'auto', wBlur: 0, wDim: 0,
        icon: { style: icStyle, shape: 'squircle', size: 1 },
        desk: { cols: 4, labels: true, clock: 'big', dock: 'glass', w: { weather: true, cal: true, music: false, game: false } },
        btn: 'pill',
        chat: { style: 'follow', bg: 'follow', frame: 'warm' },
        bubble: { preset: 'follow', r: 18, pad: 10, shadow: 18, tail: 'none', fill: 'grad', bd: false, dash: false, th: '', thInk: '', mi: '', mi2: '', miInk: '' },
        binds: {},
        player: { skin: 'rose', mode: 'vinyl', disc: 'black', bg: 'album', glow: 'soft', anim: 'spin', btn: 'circle' },
        lens: null
      };
    }
    // 主題 → 介面用的顏色、材質、桌布。env：{ photo: 相簿桌布的 CSS, upWall: 剛上傳的圖 }
    T(t, env) {
      const s = env || {};
      const tp = this.tplOf(t.tpl);
      let bg = t.bg, sf = t.surface, tx = t.text;
      let ac = t.accent;
      const raw = tp === this.BASE && t.mode === 'auto' && bg === tp.bg && sf === tp.surface && tx === tp.text, nite = raw && !!s.night;   // 原本的樣子：晚上跟著變暗
      if (nite) { bg = tp.night[0]; sf = tp.night[1]; tx = tp.night[2]; if (ac === tp.accent) ac = tp.night[3]; }
      const H = this.toHsl(ac);
      const baseDark = this.lum(bg) < 0.2;
      if (t.mode === 'dark' && !baseDark) { bg = this.hsl(H.h, 28, 10); sf = this.hsl(H.h, 24, 17); tx = '#EEF0FA'; }
      if (t.mode === 'light' && baseDark) { bg = this.hsl(H.h, 40, 95); sf = '#FFFFFF'; tx = this.hsl(H.h, 28, 20); }
      const dark = this.lum(bg) < 0.2;
      const ac2 = t.accent2 || this.autoAc2(ac);
      const muted = this.mix(tx, bg, 0.42);
      const onAc = this.inkOn(ac);
      let surfA = sf, surfSh, bf = 'none';
      const m = t.mat;
      if (m === 'glass') {
        surfA = this.rgba(sf, dark ? 0.58 : 0.62);
        surfSh = 'inset 0 0 0 1px ' + (dark ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.7)') + ', inset 0 1px 0 rgba(255,255,255,' + (dark ? 0.18 : 0.9) + '), 0 14px 30px -16px rgba(0,0,0,' + (dark ? 0.7 : 0.25) + ')';
        bf = 'blur(18px) saturate(1.6)';
      } else if (m === 'liquid') {
        surfA = 'linear-gradient(140deg, rgba(255,255,255,' + (dark ? 0.2 : 0.6) + '), rgba(255,255,255,' + (dark ? 0.04 : 0.16) + ')), ' + this.rgba(sf, dark ? 0.3 : 0.35);
        surfSh = 'inset 0 1px 0 rgba(255,255,255,' + (dark ? 0.35 : 0.85) + '), inset 0 -1px 0 rgba(255,255,255,.25), inset 0 0 0 1px rgba(255,255,255,' + (dark ? 0.16 : 0.45) + '), 0 16px 30px -16px rgba(40,40,110,.35)';
        bf = 'blur(14px) saturate(1.9)';
      } else if (m === 'satin') {
        surfA = 'linear-gradient(160deg, ' + this.mix(sf, '#FFFFFF', 0.1) + ', ' + sf + ' 45%, ' + this.mix(sf, '#000000', 0.12) + ')';
        surfSh = 'inset 0 1px 0 rgba(255,255,255,.14), 0 12px 26px -12px rgba(0,0,0,.6)';
      } else if (m === 'tech') {
        surfA = this.rgba(sf, 0.82);
        surfSh = 'inset 0 0 0 1px ' + this.rgba(ac, 0.55) + ', 0 0 18px -4px ' + this.rgba(ac, 0.45);
        bf = 'blur(6px)';
      } else if (m === 'parchment') {
        surfSh = 'inset 0 0 0 1px ' + this.rgba(ac, 0.35) + ', 0 8px 20px -10px rgba(60,40,20,.3)';
      } else {
        surfSh = dark ? '0 10px 24px -12px rgba(0,0,0,.6)' : '0 1px 2px rgba(60,40,20,.06), 0 10px 22px -12px rgba(60,40,20,.22)';
      }
      const W = this.wallOf(t.wp);
      let wall = W.art ? this.wallArt(W, s.night) : W.bg, wallDark = W.dark || (!!W.art && !!s.night);
      if (t.wp === 'photo' && s.photo) { wall = s.photo; wallDark = true; }
      if (s.wall) { wall = s.wall; wallDark = this.lum(bg) < 0.2; }   // 專業工作室：用它自己的底色，不用主題桌布
      if (t.wp === 'upload' && s.upWall) { wall = 'center / cover no-repeat url("' + s.upWall + '")'; wallDark = true; }
      if (W.art && t.mode === 'dark' && this.wpDef(tp, t.wp) && !W.dark) { wall = this.wallArt(W, true, false, true); wallDark = true; }
      else if (t.mode !== 'auto' && this.wpDef(tp, t.wp) && W.dark !== dark) {
        wall = 'radial-gradient(70% 50% at 70% 8%, ' + this.rgba(ac, dark ? 0.35 : 0.4) + ', rgba(0,0,0,0) 70%), radial-gradient(60% 50% at 10% 90%, ' + this.rgba(ac2, dark ? 0.22 : 0.3) + ', rgba(0,0,0,0) 70%), linear-gradient(180deg, ' + this.mix(bg, dark ? '#FFFFFF' : '#000000', 0.04) + ', ' + bg + ')';
        wallDark = dark;
      }
      const nw = 'radial-gradient(90% 46% at 82% 0%, rgba(96,124,160,.3), rgba(96,124,160,0) 72%), linear-gradient(180deg, #2B3444, #1E242E)';
      if (nite && t.wp === tp.wp) { wall = nw; wallDark = true; }
      if (tp === this.BASE && t.wp === tp.wp && s.sysWall) { wall = s.sysWall; wallDark = true; }
      const F = this.fontOf(t.font);
      return { mine: raw && t.accent === tp.accent && !t.accent2 ? (nite ? tp.mineN : tp.mine) : null, cwall: raw ? (nite ? nw : this.wallOf(tp.wp).bg) : /^url\("art\/themes\//.test(wall) ? this.wallArt(W, dark) : wall, bg, sf, tx, ac, ac2, muted, onAc, dark, surfA, surfSh, bf, wall, wallDark, font: F.ff, r2: Math.round(22 * t.radius), H };
    }
    chatBase(cfg, T, chatFont) {
      const st = this.CHATSTYLES.find((x) => x.id === cfg.chat.style) || this.CHATSTYLES[0];
      let b;
      if (st.id === 'follow') {
        b = { wall: T.cwall || T.wall, surf: T.surfA, surfSh: T.surfSh, bf: T.bf, tx: T.tx, muted: T.muted, ac: T.ac, th: T.dark ? this.mix(T.sf, '#FFFFFF', 0.06) : T.sf, thInk: T.tx, mi: T.ac, mi2: T.ac2, miInk: T.onAc, font: T.font, fill: '', dark: T.dark, b0: T.bg };
        if (T.mine) { b.mi = b.mi2 = T.mine[0]; b.miInk = T.mine[1]; }
      } else {
        b = { wall: st.wall, surf: st.surf, surfSh: st.dark ? 'inset 0 0 0 1px rgba(255,255,255,.08), 0 12px 26px -14px rgba(0,0,0,.6)' : '0 1px 2px rgba(0,0,0,.05), 0 10px 22px -12px rgba(0,0,0,.18)', bf: st.glass ? 'blur(16px) saturate(1.5)' : 'none', tx: st.tx, muted: this.mix(st.tx, st.b0, 0.42), ac: st.ac, th: st.th, thInk: st.thInk, mi: st.mi, mi2: st.mi2, miInk: st.miInk, font: st.font ? this.fontOf(st.font).ff : T.font, fill: st.fill || '', dark: !!st.dark, b0: st.b0 };
      }
      if (cfg.chat.bg && cfg.chat.bg !== 'follow') { const g = this.CHATBG.find((x) => x.id === cfg.chat.bg); if (g) b.wall = g.bg; }
      if (chatFont) b.font = this.fontOf(chatFont).ff;
      return b;
    }
    resolveB(B, base) {
      if (B.preset === 'follow') return { th: base.th, thInk: base.thInk, mi: base.mi, mi2: base.mi2, miInk: base.miInk, fill: base.fill || B.fill };
      return { th: B.th || base.th, thInk: B.thInk || base.tx, mi: B.mi || base.mi, mi2: B.mi2 || B.mi || base.mi2, miInk: B.miInk || base.tx, fill: B.fill };
    }
    bubbleCss(B, base) {
      const R = this.resolveB(B, base);
      const th = R.th, thInk = R.thInk, mi = R.mi, mi2 = R.mi2, miInk = R.miInk, fill = R.fill;
      const r = B.r, sh = B.shadow / 100;
      const shadow = sh > 0 ? '0 ' + (1 + 5 * sh).toFixed(1) + 'px ' + (4 + 16 * sh).toFixed(1) + 'px -' + (1 + 3 * sh).toFixed(1) + 'px rgba(0,0,0,' + (0.06 + 0.3 * sh).toFixed(2) + ')' : '';
      const ringT = B.bd ? 'inset 0 0 0 1px ' + this.rgba(thInk, 0.16) : '';
      const ringM = B.bd ? 'inset 0 0 0 1px rgba(255,255,255,.28)' : '';
      let thBg, miBg, thTail, miTail, lineT = '', lineM = '', bBf = 'none', miInkF = miInk;
      if (fill === 'grad') { thBg = th; miBg = 'linear-gradient(135deg, ' + mi + ', ' + mi2 + ')'; thTail = th; miTail = mi2; }
      else if (fill === 'glass') { thBg = this.rgba(th, base.dark ? 0.16 : 0.5); miBg = this.rgba(mi, base.dark ? 0.32 : 0.55); thTail = thBg; miTail = miBg; bBf = 'blur(10px) saturate(1.5)'; }
      else if (fill === 'line') { thBg = 'rgba(0,0,0,0)'; miBg = 'rgba(0,0,0,0)'; lineT = 'inset 0 0 0 1.5px ' + this.rgba(thInk, 0.5); lineM = 'inset 0 0 0 1.5px ' + mi; thTail = this.rgba(thInk, 0.5); miTail = mi; miInkF = this.contrast(mi, base.b0) >= 2.4 ? mi : base.tx; }
      else { thBg = th; miBg = mi; thTail = th; miTail = mi; }
      const join = (...a) => a.filter(Boolean).join(', ') || 'none';
      const tail = B.tail;
      const tl = tail === 'dot' ? { tShow: 'block', tW: 9, tH: 9, tRad: '50%', tClipT: 'none', tClipM: 'none', tOff: -12, tB: 1 }
        : tail === 'sharp' ? { tShow: 'block', tW: 12, tH: 14, tRad: '0', tClipT: 'polygon(100% 0, 100% 100%, 0 100%)', tClipM: 'polygon(0 0, 100% 100%, 0 100%)', tOff: -7, tB: 0 }
        : { tShow: 'none', tW: 0, tH: 0, tRad: '0', tClipT: 'none', tClipM: 'none', tOff: 0, tB: 0 };
      const cr = tail === 'corner' ? 5 : tail === 'sharp' ? Math.min(r, 6) : r;
      return Object.assign({
        bR: r, bPad: B.pad, bPadX: Math.round(B.pad * 1.45),
        thR: r + 'px ' + r + 'px ' + r + 'px ' + cr + 'px', miR: r + 'px ' + r + 'px ' + cr + 'px ' + r + 'px',
        thBg, thInk, thSh: join(ringT, lineT, shadow), thTail, thOl: B.dash ? '1.5px dashed ' + this.rgba(thInk, 0.35) : 'none',
        miBg, miInk: miInkF, miSh: join(ringM, lineM, shadow), miTail, miOl: B.dash ? '1.5px dashed ' + this.rgba(miInkF, 0.45) : 'none',
        bBf
      }, tl);
    }
    presetToB(p) { return { preset: p.id, r: p.r, pad: 10, shadow: p.shadow || 0, tail: p.tail || 'none', fill: p.fill || 'solid', bd: !!p.bd, dash: !!p.dash, th: p.th, thInk: p.thInk, mi: p.mi, mi2: p.mi2, miInk: p.miInk, shape: p.shape || '' }; }
    findBad(o, depth) {
      if (!o || typeof o !== 'object' || depth > 8) return null;
      for (const k of Object.keys(o)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return k;
        const r = this.findBad(o[k], depth + 1);
        if (r) return r;
      }
      return null;
    }
    sanitize(src) {
      const notes = [];
      let fixed = 0;
      const warn = (t) => { fixed++; notes.push({ lv: 'warn', t }); };
      const tplId = this.hasTpl(src.tpl) ? src.tpl : null;
      if (!tplId) warn('不認得的主題「' + String(src.tpl).slice(0, 20) + '」，改用星夜玻璃');
      const out = this.fromTpl(tplId || 'star-glass');
      const known = Object.keys(out).concat(['saved', 'kit']);
      const unknown = Object.keys(src).filter((k) => known.indexOf(k) < 0);
      if (unknown.length) notes.push({ lv: 'warn', t: '略過不認得的欄位：' + unknown.slice(0, 4).join('、') + (unknown.length > 4 ? '…' : '') });
      const ids = (arr) => arr.map((x) => x.id);
      const SCH = {
        bg: 'color', surface: 'color', accent: 'color', text: 'color', accent2: 'color?',
        mat: { e: ['paper', 'glass', 'liquid', 'satin', 'tech', 'parchment'] }, font: { e: this.fontIds() }, chatFont: { e: [''].concat(this.fontIds()) }, mode: { e: ['auto', 'dark', 'light'] }, btn: { e: ['pill', 'round', 'square'] },
        wp: { e: ids(this.WALLS).concat(['photo']) },
        fscale: { r: [0.9, 1.25] }, radius: { r: [0.5, 1.5] }, wBlur: { r: [0, 20] }, wDim: { r: [0, 60] },
        icon: { o: { style: { e: ['tint', 'glass', 'mono', 'line'] }, shape: { e: ['squircle', 'circle', 'square', 'drop'] }, size: { r: [0.8, 1.2] } } },
        desk: { o: { cols: { e: [4, 5] }, labels: 'bool', clock: { e: ['big', 'center', 'mini', 'card'] }, dock: { e: ['glass', 'solid', 'float', 'clear'] }, w: { o: { weather: 'bool', cal: 'bool', music: 'bool', game: 'bool' } } } },
        chat: { o: { style: { e: ids(this.CHATSTYLES) }, bg: { e: ids(this.CHATBG) }, frame: { e: ids(this.FRAMES) } } },
        bubble: { o: this.bubbleSch() },
        player: { o: { skin: { e: ids(this.SKINS) }, mode: { e: ['vinyl', 'cd', 'cassette', 'cover'] }, disc: { e: ['black', 'clear', 'holo', 'color'] }, bg: { e: ['album', 'solid', 'glass'] }, glow: { e: ['none', 'soft', 'neon'] }, anim: { e: ['spin', 'pulse', 'ripple', 'still'] }, btn: { e: ['circle', 'pill', 'square'] } } }
      };
      const run = (dst, s0, sch, path) => {
        Object.keys(sch).forEach((k) => {
          if (s0[k] === undefined) return;
          const spec = sch[k], v = s0[k], name = path + k;
          if (spec === 'color' || spec === 'color?') {
            if (spec === 'color?' && v === '') { dst[k] = ''; return; }
            const h = this.hx(v);
            if (h) dst[k] = this.toHex(h[0], h[1], h[2]); else warn(name + ' 不是色碼，用預設值');
          } else if (spec === 'bool') {
            if (typeof v === 'boolean') dst[k] = v; else warn(name + ' 應該是開或關');
          } else if (spec.e) {
            if (spec.e.indexOf(v) >= 0) dst[k] = v; else warn(name + '「' + String(v).slice(0, 16) + '」不認得，用預設值');
          } else if (spec.r) {
            const n = +v;
            if (!isFinite(n)) { warn(name + ' 不是數字'); return; }
            const c = Math.min(spec.r[1], Math.max(spec.r[0], n));
            if (c !== n) warn(name + ' 超出範圍，調成 ' + c);
            dst[k] = c;
          } else if (spec.o) {
            if (!v || typeof v !== 'object' || Array.isArray(v)) { warn(name + ' 格式不對'); return; }
            dst[k] = Object.assign({}, dst[k] || {});
            run(dst[k], v, spec.o, name + '.');
          }
        });
      };
      run(out, src, SCH, '');
      if (src.wp === 'upload') warn('匯入的桌布只存在原本的裝置，改用主題桌布');
      if (src.binds && typeof src.binds === 'object') {
        Object.keys(src.binds).filter((w) => this.isWho(w)).slice(0, 200).forEach((w) => {
          const b = src.binds[w];
          if (!b || typeof b !== 'object') return;
          const o = {};
          if (b.chat && typeof b.chat === 'object') { o.chat = {}; run(o.chat, b.chat, SCH.chat.o, 'binds.' + w + '.chat.'); }
          if (b.bubble && typeof b.bubble === 'object') { o.bubble = Object.assign({}, out.bubble); delete o.bubble.shape; run(o.bubble, b.bubble, this.bubbleSch(), 'binds.' + w + '.bubble.'); }   // 造型不從大家的補：舊資料沒有這個欄位就是原本的圓角
          if (o.chat || o.bubble) out.binds[w] = o;
        });
      }
      if (src.saved && typeof src.saved === 'object') { out.saved = Object.assign({}, out.bubble); delete out.saved.shape; run(out.saved, src.saved, this.bubbleSch(), 'saved.'); }
      if (src.lens && typeof src.lens === 'object') {
        const L = {};
        run(L, src.lens, { blur: { r: [0, 4] }, distort: { r: [0, 90] }, disp: { r: [0, 100] }, bevel: { r: [6, 44] }, tint: { r: [0, 40] }, hi: { r: [0, 100] }, ang: { r: [0, 360] }, thick: { r: [0.2, 1] }, backend: { e: ['auto', 'svg', 'frost', 'solid'] } }, 'lens.');
        out.lens = L;
      }
      const kt = this.kitClean(src.kit); if (kt) out.kit = kt;
      const pt = this.partsOf(src.parts); if (pt) out.parts = pt;
      return { tok: out, notes, fixed };
    }
    /** 元件樣式（os/ui-parts.js）的選擇：只收零件代號＋款式代號；款式認不認得由 YWParts.clean 決定 */
    partsOf(o) {
      if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
      const r = {}; ['btn', 'sw', 'seg', 'range', 'inp', 'card', 'row', 'tab', 'chip', 'pop', 'av', 'badge'].forEach((k) => { if (typeof o[k] === 'string' && /^[a-z]{2,10}$/.test(o[k])) r[k] = o[k]; });
      if (typeof o.rad === 'number' && o.rad >= 50 && o.rad <= 150 && o.rad !== 100) r.rad = Math.round(o.rad);   // 卡片圓角（%）
      return Object.keys(r).length ? r : null;
    }
    bubbleSch() {
      return { preset: { e: this.BUBBLES.map((x) => x.id).concat(['custom', 'saved']) }, r: { r: [2, 28] }, pad: { r: [6, 16] }, shadow: { r: [0, 100] }, tail: { e: ['none', 'dot', 'sharp', 'corner'] }, fill: { e: ['solid', 'grad', 'glass', 'line'] }, bd: 'bool', dash: 'bool', th: 'color?', thInk: 'color?', mi: 'color?', mi2: 'color?', miInk: 'color?', shape: { e: [''].concat(SHAPES) } };
    }

    // ---------- 角色代號：內建三位是 yan／bai／zhou，其他人是 c＋編號（跟 adapters.js 的 slotKey 同一種） ----------
    isWho(w) { return /^(yan|bai|zhou|xuan|qiao|c\w{1,12})$/.test(w); }

    // ---------- 匯入的字體只有介面工作室知道（存在 IndexedDB），它會把 imported 換成自己的清單 ----------
    imported() { return []; }

    // ---------- 氣泡：夾回範圍、補滿欄位、保證讀得清楚 ----------
    // 任何來源（AI、美化碼、匯入檔）進來的氣泡都過這裡：只留 bubbleSch 的欄位，超出範圍的夾回來，顏色只收 #RRGGBB
    cleanBubble(raw, from) {
      const sch = this.bubbleSch(), o = Object.assign({ preset: 'custom', r: 18, pad: 10, shadow: 18, tail: 'none', fill: 'solid', bd: false, dash: false, th: '#FFFFFF', thInk: '#1E1D2A', mi: '#6FB4FF', mi2: '#8FA6FF', miInk: '#16161E' }, from || {});
      let used = 0;
      const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      BUB_FIELDS.forEach((k) => {
        const spec = sch[k], v = src[k];
        if (!Object.prototype.hasOwnProperty.call(src, k)) return;
        if (spec === 'color?') { const h = this.hx(v); if (h) { o[k] = this.toHex(h[0], h[1], h[2]); used++; } }
        else if (spec === 'bool') { if (typeof v === 'boolean') { o[k] = v; used++; } }
        else if (spec.e) { if (spec.e.indexOf(v) >= 0) { o[k] = v; used++; } }
        else if (spec.r) { const n = typeof v === 'number' || (typeof v === 'string' && v.trim()) ? +v : NaN; if (isFinite(n)) { o[k] = Math.round(Math.min(spec.r[1], Math.max(spec.r[0], n))); used++; } }
      });
      o.preset = 'custom'; if (!o.shape) delete o.shape;
      if (!src.mi2 && src.mi && this.hx(o.mi)) { const H = this.toHsl(o.mi); o.mi2 = this.hsl((H.h + 18) % 360, H.s, Math.min(88, H.l + 6)); }
      return { b: o, used };
    }
    // 把 ink 往亮或暗推到讀得清楚（同一個色相先調亮度，不夠才用黑或白）
    inkFor(ink, bgs, min) {
      const worst = (c) => Math.min.apply(null, bgs.map((b) => this.contrast(c, b)));
      if (this.hx(ink) && worst(ink) >= min) return ink;
      let H = this.toHsl(this.hx(ink) ? ink : '#1E1D2A');
      if (H.s < 12 && bgs[0] && this.hx(bgs[0])) { const B = this.toHsl(bgs[0]); if (B.s > 12) H = { h: B.h, s: 34, l: H.l }; }   // 黑白灰的字換深淺時帶一點底色的色相，不會變成一塊死灰
      const dark = worst('#0B0B10') >= worst('#FFFFFF');
      for (let i = 1; i <= 12; i++) {
        const l = dark ? H.l * (1 - i / 12) : H.l + (100 - H.l) * (i / 12), c = this.hsl(H.h, Math.min(H.s, 70), Math.max(3, Math.min(100, l)));
        if (worst(c) >= min) return c;
      }
      return dark ? '#0B0B10' : '#FFFFFF';
    }
    // 氣泡實際被看到的底色：透明的混上聊天背景。grounds＝聊天背景可能的顏色（沒給就用淺灰與深藍各算一次）
    seen(B, side, grounds) {
      const G = grounds && grounds.length ? grounds : ['#F1F3F7', '#141A2E'];
      const c = side === 'mine' ? B.mi : B.th;
      if (B.fill === 'glass') return G.map((g) => this.mix(g, c, side === 'mine' ? (this.lum(g) < 0.2 ? 0.32 : 0.55) : (this.lum(g) < 0.2 ? 0.16 : 0.5)));
      if (B.fill === 'grad' && side === 'mine') return [c, B.mi2 || c, this.mix(c, B.mi2 || c, 0.5)];
      return [c];
    }
    // 字和底太接近就調字的顏色；回傳改了哪幾邊（給使用者看）
    fixBubble(b, grounds) {
      const o = Object.assign({}, b), notes = [];
      if (o.fill === 'line') {   // 描邊：沒有底色，字用聊天背景的字色，不必調
        return { b: o, notes };
      }
      [['theirs', 'thInk', '對方的字', 'th', '對方的底色'], ['mine', 'miInk', '你的字', 'mi', '你的底色']].forEach((x) => {
        const S = this.seen(o, x[0], grounds), ink = o[x[1]] || this.inkOn(S[0]), bad = (c, A) => Math.min.apply(null, A.map((q) => this.contrast(c, q))) < 4.5;
        // 白字配中等深淺的底（常見的彩色氣泡）：底色加深一點點比改成黑字好看，最多加深兩成
        if (o.fill !== 'glass' && bad(ink, S) && this.lum(ink) > 0.6) {
          for (let i = 1; i <= 10; i++) {
            const t = Object.assign({}, o); t[x[3]] = this.mix(o[x[3]], '#000000', i * 0.025); if (x[0] === 'mine' && o.mi2) t.mi2 = this.mix(o.mi2, '#000000', i * 0.025);
            if (!bad(ink, this.seen(t, x[0], grounds))) { Object.assign(o, t); o[x[1]] = ink; notes.push(x[4]); return; }
          }
        }
        const n = this.inkFor(ink, S, 4.5);
        if (n !== ink) notes.push(x[2]);
        o[x[1]] = n;
      });
      // 漸層頭尾一深一淺時沒有一種字色兩邊都清楚：把尾端往前端收
      const S = this.seen(o, 'mine', grounds), w = Math.min.apply(null, S.map((c) => this.contrast(o.miInk, c)));
      if (o.fill === 'grad' && w < 4.5) {
        for (let i = 1; i <= 10; i++) {
          const m2 = this.mix(b.mi2 || b.mi, b.mi, i / 10), t = Object.assign({}, o, { mi2: m2 }), S2 = this.seen(t, 'mine', grounds), ink = this.inkFor(this.inkOn(b.mi), S2, 4.5);
          if (Math.min.apply(null, S2.map((c) => this.contrast(ink, c))) >= 4.5) { o.mi2 = m2; o.miInk = ink; notes.push('你的漸層'); break; }
        }
      }
      if (o.fill === 'glass' && Math.min.apply(null, this.seen(o, 'mine', grounds).concat(this.seen(o, 'theirs', grounds)).map((c, i, A) => this.contrast(i < A.length / 2 ? o.miInk : o.thInk, c))) < 4.5) {
        // 半透明的底在深淺背景上都要讀得清楚做不到時，改成不透明
        o.fill = 'solid'; notes.push('半透明改成實色');
        o.thInk = this.inkFor(o.thInk, this.seen(o, 'theirs'), 4.5); o.miInk = this.inkFor(o.miInk, this.seen(o, 'mine'), 4.5);
      }
      return { b: o, notes: Array.from(new Set(notes)) };
    }
    // 一份氣泡設定 → 聊天室畫得出來的樣子（跟 warmth.os.skin 的 chat 同一組欄位）
    bubbleSkin(B, base) {
      const bc = this.bubbleCss(B, base), tail = B.tail;
      return Object.assign({
        r: bc.bR, cr: tail === 'corner' ? 5 : tail === 'sharp' ? Math.min(bc.bR, 6) : Math.max(4, Math.round(bc.bR * 0.38)),
        thBg: bc.thBg, thInk: bc.thInk, thSh: bc.thSh, thOl: bc.thOl, miBg: bc.miBg, miInk: bc.miInk, miSh: bc.miSh, miOl: bc.miOl, bBf: bc.bBf,
        pad: B.pad, tail: tail || 'none', thTail: bc.thTail, miTail: bc.miTail
      }, B.shape && SHAPES.indexOf(B.shape) >= 0 ? { shape: B.shape } : {});   // 造型的輪廓與裝飾由 os/bubble-shapes.css 畫，顏色都從上面來
    }

    // 聊天室用的成品：同一份設定，淺色背景（l）、深色背景（d）、照片背景（p）、減少透明或省電（o）各算一次，
    // 聊天室（chat-look.js）照當下的畫面挑一份。字和底不夠清楚的先調好，notes 是調了什麼。
    chatBub(raw) {
      const b = this.cleanBubble(raw).b, notes = [], pick = (B, dark) => {
        const g = dark ? '#141A2E' : '#F1F3F7', fx = this.fixBubble(B, [g]), n = fx.b;
        if (!dark) fx.notes.forEach((x) => { if (notes.indexOf(x) < 0) notes.push(x); });
        // 半透明的底到了深色背景會變暗，字跟著換成亮的（原本的字色在那裡讀不到，不是使用者選錯，不用提醒）
        if (dark && B.fill === 'glass') { n.thInk = this.inkFor(n.thInk, this.seen(n, 'theirs', [g]), 9); n.miInk = this.inkFor(n.miInk, this.seen(n, 'mine', [g]), 7); }
        const base = { dark, b0: g, tx: dark ? '#EEF1FF' : '#1E1D2A' };
        if (n.fill === 'line') { n.thInk = this.inkFor(n.thInk || base.tx, [g], 7); n.mi = this.inkFor(n.mi, [g], 4.5); }
        const s = this.bubbleSkin(n, base);
        if (n.fill === 'glass') { const hi = 'inset 0 1px 0 rgba(255,255,255,' + (dark ? 0.3 : 0.7) + '), inset 0 0 0 1px rgba(255,255,255,' + (dark ? 0.16 : 0.42) + ')' + (dark ? '' : ', 0 0 0 .5px rgba(60,84,110,.22)'); s.thSh = this.joinSh(hi, s.thSh); s.miSh = this.joinSh(hi, s.miSh); }
        s.bBf = 'none';   // 氣泡會跟著捲動，不用 backdrop-filter（iPhone 會卡）；玻璃感靠半透明的底和亮邊
        return s;
      };
      const l = pick(b, false), kx = b.fill === 'glass' || b.fill === 'line' ? null : this.kitFlip(b);
      if (kx) { const y = pick(kx.b, !kx.dark); return { b, s: kx.dark ? { l: y, d: l } : { l, d: y }, notes }; }   // 主題搭好的氣泡：日夜各一組顏色，不會夜裡一塊白、白天一塊黑
      if (b.fill !== 'glass' && b.fill !== 'line') return { b, s: { l }, notes };   // 不透明的在哪種背景都一樣
      const d = pick(b, true), o = Object.assign({}, b, { fill: 'solid' });
      const flat = this.fixBubble(o, null).b, so = this.bubbleSkin(flat, { dark: false, b0: '#F1F3F7', tx: '#1E1D2A' });
      so.bBf = 'none';
      // 照片背景明暗不一定：玻璃改成比較實的底，描邊補一層底，字才讀得到
      const p = Object.assign({}, so);
      if (b.fill === 'glass') { p.thBg = this.rgba(flat.th, 0.86); p.miBg = this.rgba(flat.mi, 0.86); p.thTail = p.thBg; p.miTail = p.miBg; }
      ['th', 'mi'].forEach((k) => { p[k + 'Ink'] = this.inkFor(flat[k + 'Ink'], b.fill === 'glass' ? ['#000000', '#FFFFFF'].map((g) => this.mix(g, flat[k], 0.86)) : [flat[k]], 4.5); });
      return { b, s: { l, d, p, o: so }, notes };
    }
    joinSh(a, b) { return b && b !== 'none' ? a + ', ' + b : a; }

    // ---------- 主題 → 整支手機 ----------
    fontHref(f) { return f && f.g ? 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f.g).replace(/%20/g, '+') + '&display=swap' : ''; }
    // 某一位的設定＝大家的，加上只給這一位改的
    cfgOf(tok, who) {
      const o = (tok.binds || {})[who] || {};
      return { chat: Object.assign({}, tok.chat, o.chat || {}), bubble: Object.assign({}, tok.bubble, o.bubble ? { shape: '' } : {}, o.bubble || {}), own: !!(o.chat || o.bubble) };
    }
    /** 要拿給別人（市場、美化碼）的主題：「原本的樣子」換成大家都認得的代號，顏色照寫 */
    shareTok(tok) { return tok && tok.tpl === this.BASE.id ? Object.assign({}, tok, { tpl: 'clear-sky' }) : tok; }
    chatSkin(cfg, tok, T) {
      const base = this.chatBase(cfg, T, tok.chatFont), B = cfg.bubble, f = this.fontById(tok.chatFont || tok.font);
      const wall = String(base.wall || '').length > 150000 ? base.b0 : base.wall;   // 太大的照片桌布不重複存
      return Object.assign({
        active: true, wall, dark: !!base.dark, surf: base.surf, bf: base.bf, tx: base.tx, muted: base.muted, ac: base.ac,
        send: 'linear-gradient(135deg, ' + base.ac + ', ' + this.mix(base.ac, '#FFFFFF', 0.2) + ')', sendInk: this.inkOn(base.ac),
        font: f && f.id !== 'sys' ? base.font : '', href: this.fontHref(f), fscale: tok.fscale || 1
      }, this.bubbleSkin(B, base), (B.preset && B.preset !== 'follow') || B.shape ? { own: true } : {});
    }
    skinOf(tok, env) {
      const T = this.T(tok, env), fUI = this.fontById(tok.font), who = {};
      Object.keys(tok.binds || {}).filter((w) => this.isWho(w)).forEach((w) => {
        const b = tok.binds[w] || {}, cfg = this.cfgOf(tok, w);
        if (!b.chat && !b.bubble) return;
        // 只存這位跟大家不同的部分：換了背景或風格才帶背景，換了氣泡（或風格）才帶氣泡
        const sk = this.chatSkin(cfg, tok, T), wall = !!b.chat && ((b.chat.style || tok.chat.style) !== tok.chat.style || (b.chat.bg || tok.chat.bg) !== tok.chat.bg);
        const bub = !!b.bubble || (!!b.chat && (b.chat.style || tok.chat.style) !== tok.chat.style);
        if (!wall && !bub) return;
        who[w] = Object.assign({}, sk, { hasWall: wall, hasBub: bub });
        delete who[w].href; delete who[w].font; delete who[w].fscale;
      });
      const skin = {
        v: 1, at: Date.now(), tpl: tok.tpl, name: (this.tplOf(tok.tpl) || {}).n || '',
        ui: { font: fUI && fUI.id !== 'sys' ? this.fontOf(tok.font).ff : '', href: this.fontHref(fUI), fscale: tok.fscale || 1 },
        chat: this.chatSkin({ chat: tok.chat, bubble: tok.bubble }, tok, T)
      };
      if (Object.keys(who).length) skin.who = who;
      return { skin, T };
    }
    wallpaperOf(tok, T) {
      let wall = String(T.wall || '');
      if (wall.length > 150000) wall = T.bg;
      return wall ? { v: 2, id: 'studio:' + tok.tpl, bg: wall, light: !T.wallDark && (tok.wDim || 0) < 30, blur: tok.wBlur || 0, dim: tok.wDim || 0, orb: false } : null;
    }
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } }
    json(k, d) { try { const v = JSON.parse(this.get(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    // 同一個視窗的 storage 事件瀏覽器不會自己發；外殼與別的畫面本來就會收到
    poke(k) { try { window.dispatchEvent(new StorageEvent('storage', { key: k, newValue: this.get(k), storageArea: localStorage })); } catch (e) { /* 舊瀏覽器 */ } }
    /** 主畫面現在的桌布是誰的：sys＝系統自己放的（夜裡的開場夜景 dream:…、霧），own＝使用者自己換的，''＝工作室放的或沒有 */
    wallNow() { const w = this.json('warmth.wallpaper', null), id = w ? String(w.id || '') : ''; return { bg: w && w.bg ? String(w.bg) : '', who: !w || !w.bg || /^studio:/.test(id) ? '' : /^(dream:|mist$)/.test(id) ? 'sys' : 'own' }; }
    savedPhoto() { const w = this.json('warmth.wallpaper', null); return w && w.bg ? String(w.bg) : ''; }

    // 把一套主題套到整支手機。tok 可以缺欄位（市場、專業工作室只帶顏色），會用那個主題的預設補滿。
    // opt：{ env, wallpaper: false＝不動主畫面桌布, chat: false＝不動聊天室, clean: false＝tok 已經整理過, own: true＝聊天排版有自己的畫面（底留給它畫，只換氣泡） }
    apply(tok, opt) {
      opt = opt || {};
      const prev = this.json('warmth.tokens', null);
      let t = tok;
      if (opt.clean !== false) {
        // 別的地方來的主題多半只有顏色與材質：角色專屬、自訂氣泡、播放器、主畫面排版沿用使用者原本的
        const base = {};
        if (prev && typeof prev === 'object') ['binds', 'saved', 'player', 'desk'].forEach((k) => { if (prev[k] && !(tok || {})[k]) base[k] = prev[k]; });
        t = this.sanitize(Object.assign(base, tok || {})).tok;
      }
      if (t && t.kit) { t = Object.assign({}, t); delete t.kit; }   // 搭配寫在別的設定裡，不跟著主題存
      const env = Object.assign({ photo: this.savedPhoto(), night: this.night() }, opt.env || {});
      if (this.plain(t) && opt.chat !== false) return this.reset(t, prev, opt.wallpaper === false);
      const { skin, T } = this.skinOf(t, env);
      // 在「原本的樣子」上只換了氣泡：聊天室的底照系統的（日夜、系統配色都還會跟），氣泡放進「給所有聊天」那一格
      const light = (t.tpl === this.BASE.id && this.baseChat(t)) || (!!opt.own && t.chat.style === 'follow' && t.chat.bg === 'follow');
      if (light) skin.chat.active = false;
      const S = this.SKINS.find((x) => x.id === (t.player || {}).skin) || this.SKINS[0];
      const old = this.json(SKIN, null);
      if (opt.chat === false && old && old.v === 1) { skin.chat = old.chat; if (old.who) skin.who = old.who; else delete skin.who; }
      const w = opt.wallpaper === false ? null : this.wallpaperOf(t, T), sysWall = t.tpl === this.BASE.id && t.wp === this.BASE.wp && !t.wBlur && !t.wDim;   // 桌布也是原本的：讓主畫面自己畫（會跟日夜與系統配色）
      const jobs = [
        ['warmth.theme', t.tpl], ['warmth.tokens', JSON.stringify(t)],
        ['warmth.player', JSON.stringify(Object.assign({}, t.player, { colors: { bg: S.bg, box: S.box, p: S.p, s: S.s, a: S.a } }))],
        ['warmth.bubbles', JSON.stringify({ chat: t.chat, bubble: t.bubble, binds: t.binds })],
        [SKIN, JSON.stringify(skin)]
      ].concat(w ? [['warmth.wallpaper', sysWall ? (this.wallNow().who === 'sys' ? this.get('warmth.wallpaper') : null) : JSON.stringify(w)]] : []);
      const before = jobs.map((j) => [j[0], this.get(j[0])]);
      // 空間不夠就整份退回，不要留一半新一半舊
      if (!jobs.every((j) => this.set(j[0], j[1]))) { before.forEach((b) => this.set(b[0], b[1])); return { ok: false, msg: '裝置空間不夠，沒有套用' }; }
      if (opt.chat !== false) { this.yieldChat(t, prev, light && JSON.stringify((prev || {}).bubble) === JSON.stringify(t.bubble)); if (light && t.bubble.preset !== 'follow') this.allBub(t.bubble); }
      jobs.forEach((j) => this.poke(j[0]));
      return { ok: true, tok: t, skin };
    }
    // 最後動手的為準：在工作室套用後，聊天室裡「給所有人」的氣泡讓給新主題；某一位的只在工作室真的改了那一位時才讓
    night() { try { return document.documentElement.classList.contains('wk-night'); } catch (e) { return false; } }
    // 原本的樣子，而且一樣都沒改（各位 TA 的專屬設定、存起來的氣泡、元件不算）
    plain(tok) {
      if (!tok || tok.tpl !== this.BASE.id) return false;
      const b = this.fromTpl(this.BASE.id), j = (v) => JSON.stringify(v === undefined ? null : v);
      return Object.keys(b).every((k) => k === 'binds' || k === 'lens' || j(tok[k]) === j(b[k]));
    }
    baseChat(tok) { const b = this.BASE; return ['bg', 'surface', 'accent', 'text', 'mat'].every((k) => tok[k] === b[k]) && !tok.accent2 && tok.mode === 'auto' && tok.chat.style === 'follow' && tok.chat.bg === 'follow' && !tok.chatFont && tok.fscale === 1; }
    allBub(B) { const L = this.json(LOOK, null) || {}, c = this.chatBub(B); L.bub = Object.assign({}, L.bub, { all: { s: c.s, b: c.b, n: '介面工作室' } }); this.set(LOOK, JSON.stringify(L)); this.poke(LOOK); }
    // 回到一開始：主題自己寫過的那幾個鍵拿掉；各位 TA 的專屬設定留著
    reset(tok, prev, keepWall) {
      keepWall = keepWall || this.wallNow().who === 'sys';
      const ks = ['warmth.theme', 'warmth.tokens', 'warmth.player', 'warmth.bubbles', SKIN].concat(keepWall ? [] : ['warmth.wallpaper']), before = ks.map((k) => [k, this.get(k)]);
      const own = Object.keys(tok.binds || {}).length || tok.saved, who = this.skinOf(tok, { night: this.night() }).skin.who;
      const next = { 'warmth.tokens': own ? JSON.stringify(tok) : null, 'warmth.bubbles': own ? JSON.stringify({ binds: tok.binds || {} }) : null, [SKIN]: who ? JSON.stringify({ v: 1, who }) : null };
      if (!ks.every((k) => this.set(k, next[k] || null))) { before.forEach((b) => this.set(b[0], b[1])); return { ok: false, msg: '裝置空間不夠，沒有套用' }; }
      this.yieldChat(tok, prev);
      ks.forEach((k) => this.poke(k));
      return { ok: true, tok, base: true };
    }
    // 套用前後各記一次：換完不喜歡，按一下就回到上一個樣子。照片桌布只有真的被換掉時才記（省空間）；存不下就照實說
    SNAP = ['warmth.theme', 'warmth.tokens', 'warmth.player', 'warmth.bubbles', SKIN, 'warmth.wallpaper', LOOK, 'warmth.ui.parts', 'warmth.ui.tone', 'warmth.ui.surface', 'warmth.home.clockfont', 'warmth.chat.look.style', 'warmth.icons'];
    snap() { const o = {}; this.SNAP.forEach((k) => { o[k] = this.get(k); }); return o; }
    keepPrev(before, name) {
      const k = {}, now = {}; this.SNAP.forEach((x) => { const v = this.get(x); if (v !== before[x]) { k[x] = before[x]; now[x] = this.sig(v); } });
      if (!Object.keys(k).length) return true;
      const put = (o) => this.set(PREV, JSON.stringify(o)), o = { v: 1, at: Date.now(), n: String(name || '').slice(0, 24), k, now };
      if (String(k['warmth.wallpaper'] || '').length < 9e5 && put(o)) return true;   // 太大的照片不重複存一份，免得把聊天要用的空間吃掉
      delete o.k['warmth.wallpaper']; o.noWall = true; this.set(PREV, null); return put(o);
    }
    sig(v) { v = String(v == null ? '' : v); let h = 5381; for (let i = 0; i < v.length; i++) h = (h * 33 ^ v.charCodeAt(i)) >>> 0; return v.length + ':' + h.toString(36); }
    prev() { const o = this.json(PREV, null); return o && o.v === 1 && o.k && typeof o.k === 'object' ? o : null; }
    putBack() {
      const o = this.prev(); if (!o) return { ok: false, msg: '沒有上一個樣子了' };
      const before = this.snap(), ks = this.SNAP.filter((k) => Object.prototype.hasOwnProperty.call(o.k, k) && !(k === LOOK && this.sig(before[k]) !== (o.now || {})[k]));   // 之後在聊天室自己改過外觀：聊天室的留著
      const raw = this.get(PREV); this.set(PREV, null);
      const val = (k) => (this.sig(before[k]) === (o.now || {})[k] ? o.k[k] : this.keepOwn(k, o.k[k], before[k]));
      if (!ks.every((k) => this.set(k, val(k)))) { ks.forEach((k) => this.set(k, before[k])); this.set(PREV, raw); return { ok: false, msg: '裝置空間不夠，沒有換回去' }; }
      this.keepPrev(before, '');
      ks.forEach((k) => { if (this.get(k) !== before[k]) this.poke(k); });
      return { ok: true, noWall: !!o.noWall };
    }
    yieldChat(tok, prev, keepAll) {
      const L = this.json(LOOK, null);
      if (!L || typeof L !== 'object') return;
      const j = (v) => JSON.stringify(v === undefined ? null : v), pb = (prev && prev.binds) || {}, nb = tok.binds || {}, was = j(L);
      if (L.bub && typeof L.bub === 'object') {
        if (!keepAll) delete L.bub.all;
        Object.keys(L.bub).forEach((w) => { if (j((pb[w] || {}).bubble) !== j((nb[w] || {}).bubble)) delete L.bub[w]; });
        if (!Object.keys(L.bub).length) delete L.bub;
      }
      if (L.wall && typeof L.wall === 'object') Object.keys(L.wall).forEach((w) => { if (L.wall[w] && L.wall[w].own && j((pb[w] || {}).chat) !== j((nb[w] || {}).chat)) delete L.wall[w].own; });
      if (j(L) === was) return;
      this.set(LOOK, JSON.stringify(L)); this.poke(LOOK);
    }
    // 換整套外觀（方案、美化碼、市場的復原）時，各位 TA 的專屬設定照現在的留著：next＝要寫進去的字串，now＝現在的
    keepOwn(k, next, now) {
      const parse = (t) => { try { const v = JSON.parse(t); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
      var a = parse(next), b = parse(now) || {};
      if (k === 'warmth.tokens' || k === 'warmth.bubbles') { var bd = b.binds || {}; if (!a) return !Object.keys(bd).length ? next : JSON.stringify(k === 'warmth.tokens' ? { tpl: this.BASE.id, binds: bd } : { binds: bd }); a.binds = bd; return JSON.stringify(a); }
      if (k === 'warmth.os.skin') { if (!a) return b.who ? JSON.stringify({ v: 1, who: b.who }) : next; if (b.who) a.who = b.who; else delete a.who; return JSON.stringify(a); }
      if (k === 'warmth.chat.look') {
        var others = function (p, all) { var r = {}; Object.keys((b[p] && typeof b[p] === 'object' && b[p]) || {}).forEach(function (w) { if (w !== all) r[w] = b[p][w]; }); return r; };
        var bub = others('bub', 'all'), wall = others('wall', 'all'), deco = others('deco', 'me');
        if (!a) { if (!Object.keys(bub).length && !Object.keys(wall).length && !Object.keys(deco).length) return next; a = {}; }
        a.bub = Object.assign({}, a.bub, bub); if (!Object.keys(a.bub).length) delete a.bub;
        a.wall = Object.assign({}, a.wall, wall); a.deco = Object.assign({}, a.deco, deco);
        return JSON.stringify(a);
      }
      return next;
    }
    // 給 Studio 的實例：資料表共用同一份，純計算的函式照原本的名字放上去
    into(inst) {
      ['FONTLIB', 'FONT_LEGACY', 'FONT_BASE', 'BASE', 'TPL', 'KITS', 'WALLS', 'CHATSTYLES', 'BUBBLES', 'FRAMES', 'CHATBG', 'SKINS', 'SHAPES'].forEach((k) => { inst[k] = this[k]; });
      ['hx', 'toHex', 'rgba', 'mix', 'lum', 'contrast', 'inkOn', 'toHsl', 'hsl', 'autoAc2', 'fontById', 'fontIds', 'fontFam', 'fontOf', 'tplOf', 'hasTpl', 'wallOf', 'wallThumb', 'wpDef', 'kitBub', 'kitOf', 'fromTpl', 'resolveB', 'bubbleCss', 'presetToB', 'findBad', 'sanitize', 'bubbleSch'].forEach((k) => { inst[k] = this[k].bind(this); });
      this.imported = () => (inst.state && inst.state.fontImp) || [];
      return this;
    }
  }
  window.YWLook = new Kit();
})();
