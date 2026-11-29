/* WARMTH 頭像框庫：10 個系列 × 50 款。
   每款由「形狀 × 材質 × 配色 × 裝飾擺法 × 框飾 × 花紋 × 特效」組合而成，組合不重複；全部都能在工坊裡拆開修改。
   稀有度不是隨便標的：由 FrameKit.rarity 依實際內容（材質、圖層數、特效、互動）計算。 */
(function () {
  'use strict';
  var FK = window.FrameKit; if (!FK || !FK.MOT) return;
  var U = FK.util;
  function K(n, o) { o.n = n; return o; }
  var SERIES = [
    { id: 'sweet', n: '甜美可愛', vn: ['奶霜', '蜜桃', '糖霜', '莓果', '夢幻', '甜心', '雲朵糖'],
      shapes: ['circle', 'heart', 'scallop', 'cloud', 'bunny', 'cat', 'square', 'star'], mats: ['pearl', 'jelly', 'silk', 'ceramic', 'matte', 'plush'],
      fx: ['sequins', 'petals', 'bloom', 'breath', 'tapripple', 'bounce', 'jelly', 'stardust'],
      pals: [['#F7B3C9', '#FFF1F5', '#E0617F', 'linear'], ['#FFD3B6', '#FFF4EA', '#F0895C', 'radial'], ['#D9C2FF', '#F8F2FF', '#9F7AE8', 'conic'], ['#BFEBD9', '#F2FFF8', '#5FBF98', 'linear'], ['#FFE7A3', '#FFFAE8', '#F2B33D', 'radial'], ['#FFC8E6', '#E0F2FF', '#B596F5', 'irid'], ['#FF9DB0', '#FFE6EC', '#C93B5B', 'solid'], ['#C9E4FF', '#F4FAFF', '#7DA9F0', 'linear']],
      kw: [K('草莓奶油', { m: ['strawberry', 'cake'], orn: ['drips', 'dots'], pat: ['dots', 'plaid'] }), K('蝴蝶結', { m: ['bow'], orn: ['pearls', 'lace'] }), K('毛絨兔耳', { m: ['bunny_ear', 'flower'], mat: ['plush', 'velvet'], orn: ['dots'] }),
        K('小熊餅乾', { m: ['bear_cookie', 'heart'], mat: ['matte', 'paper'], orn: ['dots'] }), K('蕾絲花邊', { m: ['bow', 'flower'], orn: ['lace'], mat: ['lace', 'silk'] }), K('櫻桃糖果', { m: ['cherries', 'candy'], mat: ['jelly', 'ceramic'], orn: ['dots', 'sparkles'] }),
        K('少女珍珠', { m: ['pearl', 'bow'], orn: ['pearls'], mat: ['pearl', 'silk'] }), K('粉色愛心', { m: ['heart'], orn: ['sparkles', 'dots'], mat: ['jelly', 'holo'] }), K('奶油蛋糕', { m: ['cake', 'strawberry'], orn: ['drips'], mat: ['ceramic', 'pearl'] }),
        K('布丁', { m: ['pudding', 'cherries'], orn: ['drips'], mat: ['jelly'] }), K('小貓肉球', { m: ['paw', 'cat_ear'], orn: ['dots'], mat: ['jelly', 'plush'] })] },
    { id: 'gothic', n: '哥德地雷', vn: ['夜禱', '緋月', '黑檀', '銀鐐', '幽蘭', '暗湧', '玫瑰灰'],
      shapes: ['circle', 'octagon', 'gem', 'crescent', 'scallop', 'heart', 'square'], mats: ['velvet', 'metal', 'lace', 'silk', 'enamel'],
      fx: ['edgeglow', 'feathers', 'runes', 'startrail', 'lightning', 'glitch', 'circle', 'ringflow'],
      pals: [['#2A2230', '#6E5A78', '#B3243E', 'linear'], ['#1E1A24', '#C9C3D6', '#8E8AA0', 'radial'], ['#3B1C2A', '#E8B7C8', '#8E1F3D', 'conic'], ['#18161F', '#F2A7C3', '#5C4A6E', 'linear'], ['#2C2A3A', '#D9D4E6', '#6F6A86', 'solid'], ['#341F3F', '#BBA3D9', '#7A3FA0', 'irid'], ['#201C1C', '#D8C3A5', '#7E2A2A', 'linear'], ['#151720', '#7FA3C8', '#2F3E5C', 'radial']],
      kw: [K('黑色蕾絲', { m: ['bow', 'cross'], orn: ['lace'], mat: ['lace', 'velvet'] }), K('銀色十字架', { m: ['cross'], orn: ['chain', 'spikes'], mat: ['metal'] }), K('暗紅薔薇', { m: ['rose'], orn: ['thorns'], mat: ['velvet', 'silk'] }),
        K('荊棘', { m: ['rose', 'feather_black'], orn: ['thorns'], mat: ['metal', 'velvet'] }), K('黑羽', { m: ['bat_wing', 'feather_black'], orn: ['spikes'], mat: ['velvet'] }), K('哥德教堂', { m: ['gothic_window', 'cross'], orn: ['filigree'], mat: ['glass', 'metal'] }),
        K('復古人偶', { m: ['cameo', 'bow'], orn: ['lace', 'pearls'], mat: ['enamel', 'silk'] }), K('黑粉蝴蝶結', { m: ['bow', 'heart', 'horn'], orn: ['studs', 'lace'], mat: ['silk', 'jelly'] }), K('暗夜月光', { m: ['crescent', 'bat_wing'], orn: ['phases', 'chain'], mat: ['pearl', 'metal'] })] },
    { id: 'angel', n: '天使夢幻', vn: ['晨光', '聖詠', '白晝', '輕羽', '天穹', '微光', '祝福'],
      shapes: ['circle', 'scallop', 'cloud', 'octagon', 'gem', 'heart'], mats: ['pearl', 'crystal', 'glass', 'silk', 'ceramic'],
      fx: ['feathers', 'stardust', 'breath', 'ringflow', 'rainbow', 'parallax', 'twinkle', 'float'],
      pals: [['#FFFFFF', '#EEF3FF', '#D9C27A', 'linear'], ['#F4F8FF', '#DCE8FF', '#9DB8F0', 'radial'], ['#FFF7E6', '#FFFFFF', '#E6C27A', 'conic'], ['#F5EEFF', '#FFFFFF', '#C9B3F5', 'irid'], ['#E9F7FF', '#FFFFFF', '#8FD0F0', 'linear'], ['#FFF0F5', '#FFFFFF', '#F2B8CF', 'radial'], ['#F2F2EE', '#FFFFFF', '#BFB39A', 'solid'], ['#EAF2FF', '#FFF8E8', '#A9C2FF', 'irid']],
      kw: [K('天使羽翼', { m: ['wing', 'halo'] }), K('浮空光環', { m: ['halo', 'star4'], orn: ['sparkles'] }), K('聖潔百合', { m: ['lily', 'feather'], mat: ['silk', 'pearl'] }), K('白金羽毛', { m: ['feather', 'wing'], orn: ['pearls'] }),
        K('透明水晶', { m: ['crystal', 'star4'], mat: ['crystal', 'glass'], orn: ['studs'] }), K('雲朵', { m: ['cloud', 'star4'], mat: ['plush', 'pearl'] }), K('月光珍珠', { m: ['pearl', 'crescent'], orn: ['pearls'], mat: ['pearl'] }),
        K('神殿浮雕', { m: ['laurel', 'halo'], orn: ['filigree'], mat: ['ceramic', 'metal'] }), K('極光', { m: ['star4', 'wing'], mat: ['holo', 'glass'], pat: ['stars'] })] },
    { id: 'cyber', n: '賽博科技', vn: ['Neon', 'Glitch', 'Hex', 'Pulse', 'Vector', 'Proto', 'Zero'],
      shapes: ['hexagon', 'octagon', 'square', 'circle', 'gem', 'camera', 'stamp'], mats: ['metal', 'holo', 'glass', 'lmetal', 'enamel'],
      fx: ['scan', 'glitch', 'pixelate', 'ringflow', 'edgeglow', 'wave', 'follow', 'parallax'],
      pals: [['#1A2333', '#5EF2FF', '#FF4FD8', 'linear'], ['#101820', '#B6FF5C', '#2FD6C3', 'conic'], ['#1C1530', '#C08BFF', '#5EF2FF', 'irid'], ['#202733', '#A8B8CC', '#FF7A3D', 'linear'], ['#0D1B2A', '#59A6FF', '#E9F4FF', 'radial'], ['#231A1A', '#FF5C5C', '#FFC24D', 'linear'], ['#10151F', '#E6EEF7', '#7C8BA3', 'solid'], ['#151230', '#FF7AE0', '#7AF0FF', 'conic']],
      kw: [K('全息投影', { m: ['reticle', 'data_tag'], mat: ['holo'], orn: ['hud'] }), K('霓虹光圈', { m: ['bolt'], orn: ['hud'], mat: ['glass', 'holo'] }), K('數據流', { m: ['data_tag', 'chip'], orn: ['circuit'], pat: ['circuit'] }),
        K('機械裝甲', { m: ['mecha_ear'], orn: ['plates'], mat: ['metal'] }), K('電子晶片', { m: ['chip'], pat: ['circuit', 'hexgrid'], orn: ['circuit'] }), K('故障藝術', { m: ['reticle', 'bolt'], mat: ['holo', 'glass'], fxs: ['glitch'] }),
        K('液態金屬', { m: ['droplet', 'blob'], mat: ['lmetal'] }), K('HUD 掃描', { m: ['reticle'], orn: ['hud'], fxs: ['scan'] }), K('仿生科技', { m: ['mecha_ear', 'chip'], orn: ['circuit', 'plates'], pat: ['hexgrid'] })] },
    { id: 'luxury', n: '高級奢華', vn: ['典藏', '御用', '晚宴', '金庭', '珍藏', '華章', '禮讚'],
      shapes: ['circle', 'octagon', 'gem', 'scallop', 'square', 'hexagon'], mats: ['metal', 'diamond', 'crystal', 'enamel', 'pearl'],
      fx: ['sweep', 'twinkle', 'irid', 'breath', 'sequins', 'depth', 'parallax', 'ringflow'],
      pals: [['#E8C26A', '#FFF4D6', '#9C7A2E', 'linear'], ['#E9EEF5', '#FFFFFF', '#9AA6B8', 'radial'], ['#EBD3B0', '#FFF8EC', '#B08A5B', 'conic'], ['#1FA67A', '#D8F5E9', '#0E5E43', 'linear'], ['#2F5BD8', '#DCE6FF', '#16307A', 'radial'], ['#D0244A', '#FFD9E1', '#73122A', 'linear'], ['#2A4C7A', '#E8C26A', '#C9D6EA', 'solid'], ['#C8CED8', '#FFFFFF', '#7E8796', 'irid']],
      kw: [K('鑽石', { m: ['diamond'], orn: ['studs'], mat: ['diamond', 'crystal'] }), K('白金', { m: ['gem'], orn: ['filigree', 'chain'], mat: ['metal'], pal: 1 }), K('香檳金', { m: ['pearl_drop'], orn: ['pearls', 'filigree'], mat: ['metal'], pal: 2 }),
        K('巴洛克浮雕', { m: ['scroll', 'crown'], orn: ['filigree'], mat: ['metal', 'ceramic'] }), K('宮廷皇冠', { m: ['crown', 'gem'], orn: ['studs'] }), K('翡翠', { m: ['gem', 'pearl_drop'], pal: 3, mat: ['crystal', 'jelly'] }),
        K('藍寶石', { m: ['gem', 'crown'], pal: 4, mat: ['crystal'] }), K('紅寶石', { m: ['gem', 'ribbon_seal'], pal: 5, mat: ['crystal', 'enamel'] }), K('琺瑯', { m: ['ribbon_seal', 'gem'], mat: ['enamel'], pat: ['damask'] }),
        K('雕花銀器', { m: ['scroll'], orn: ['filigree', 'chain'], pat: ['damask'], mat: ['metal'], pal: 7 })] },
    { id: 'magic', n: '星空魔法', vn: ['夜航', '星語', '秘境', '月詠', '占卜', '銀河', '奇點'],
      shapes: ['circle', 'star', 'octagon', 'crescent', 'scallop', 'hexagon'], mats: ['holo', 'glass', 'metal', 'crystal', 'pearl'],
      fx: ['circle', 'runes', 'startrail', 'stardust', 'twinkle', 'ringflow', 'parallax', 'notes'],
      pals: [['#2B2E6E', '#B9C6FF', '#FFD36E', 'radial'], ['#1E2A5C', '#8FB8FF', '#E8C26A', 'conic'], ['#3A2368', '#D7B8FF', '#7EE0FF', 'irid'], ['#14183A', '#F2E6C8', '#C9A54A', 'linear'], ['#2C1E4A', '#FF9ED8', '#9B7BFF', 'irid'], ['#0F2740', '#9BE7FF', '#FFFFFF', 'radial'], ['#3B2F5C', '#FFE6A8', '#E8A84A', 'linear'], ['#1B1F3B', '#C3CBFF', '#6A7BFF', 'conic']],
      kw: [K('十二星座', { m: ['star5'], orn: ['constellations'] }), K('月相', { m: ['moon_face', 'crescent'], orn: ['phases'] }), K('銀河', { m: ['star4'], pat: ['stars'], mat: ['holo'] }), K('魔法陣', { m: ['magic_circle', 'star5'], fxs: ['circle'] }),
        K('占星羅盤', { m: ['sun_moon'], orn: ['ticks'], mat: ['metal'] }), K('水晶球', { m: ['crystal_ball', 'star4'], mat: ['glass', 'crystal'] }), K('流星雨', { m: ['comet', 'star5'], orn: ['sparkles'] }), K('星雲', { m: ['comet'], pat: ['stars'], mat: ['holo', 'glass'] }),
        K('星軌', { m: ['star4'], orn: ['ticks', 'sparkles'], fxs: ['startrail'] }), K('日月交輝', { m: ['sun_moon', 'moon_face'], mat: ['metal', 'pearl'] })] },
    { id: 'wa', n: '日式和風', vn: ['春霞', '夏祭', '月見', '初雪', '夜櫻', '茶室', '花火'],
      shapes: ['circle', 'scallop', 'octagon', 'square', 'cloud', 'stamp'], mats: ['silk', 'paper', 'enamel', 'ceramic', 'matte'],
      fx: ['petals', 'ripple', 'leaves', 'vine', 'breath', 'butterfly', 'float', 'tapripple'],
      pals: [['#F7C6D3', '#FFF5F7', '#D96A8A', 'linear'], ['#F2E8D5', '#FFFFFF', '#C23B3B', 'solid'], ['#2C3E70', '#E9EEF7', '#E8C26A', 'linear'], ['#D9483B', '#FFF1E6', '#2B2B2B', 'radial'], ['#F5E6C8', '#FFFFFF', '#A88A4A', 'conic'], ['#8FBFD9', '#F0F8FF', '#2F5F8A', 'linear'], ['#E6D3F0', '#FFF8FF', '#8A5FA8', 'radial'], ['#FFB65C', '#FFF4E2', '#E2572E', 'linear']],
      kw: [K('櫻花', { m: ['sakura'], orn: ['petals'] }), K('金魚', { m: ['goldfish', 'bubble'], pat: ['seigaiha'] }), K('御守', { m: ['omamori', 'bell'] }), K('鳥居', { m: ['torii', 'sakura'] }), K('神社鈴鐺', { m: ['bell', 'mizuhiki'], orn: ['rope'] }),
        K('和紙', { m: ['crane_paper'], pat: ['asanoha'], mat: ['paper'] }), K('水引', { m: ['mizuhiki'], orn: ['rope'] }), K('千紙鶴', { m: ['crane_paper', 'sakura'], mat: ['paper', 'silk'] }), K('浮世繪', { m: ['wave_crest'], pat: ['seigaiha'], mat: ['paper'] }),
        K('日式花紋', { m: ['sakura'], pat: ['asanoha', 'shippo', 'ichimatsu'] })] },
    { id: 'xianxia', n: '東方仙俠', vn: ['青雲', '太虛', '瑤池', '長歌', '落霞', '蓬萊', '雲崖'],
      shapes: ['circle', 'octagon', 'scallop', 'cloud', 'hexagon'], mats: ['jelly', 'ceramic', 'silk', 'metal', 'paper', 'glass'],
      fx: ['ripple', 'feathers', 'sweep', 'breath', 'vine', 'leaves', 'float', 'parallax'],
      pals: [['#79C9A2', '#EFFFF7', '#2E7D5B', 'radial'], ['#F2F5F7', '#FFFFFF', '#2A4C9C', 'linear'], ['#E8C26A', '#FFF6DE', '#B23A3A', 'conic'], ['#BFD9D4', '#F4FBF9', '#4E7F78', 'linear'], ['#F2C6D6', '#FFF5F8', '#C25B85', 'radial'], ['#1F2630', '#E9E4D8', '#8A7F6A', 'solid'], ['#A7D8F0', '#F4FBFF', '#5E8FD9', 'irid'], ['#FF9F45', '#FFE8C8', '#C0392B', 'linear']],
      kw: [K('玉佩', { m: ['jade'], mat: ['jelly', 'ceramic'], pal: 0 }), K('祥雲', { m: ['xiangyun'], orn: ['clouds'] }), K('蓮花', { m: ['lotus'], mat: ['silk', 'pearl'] }), K('仙鶴', { m: ['crane', 'xiangyun'] }), K('青竹', { m: ['bamboo', 'leaf'], mat: ['matte', 'silk'] }),
        K('山水', { m: ['mountains', 'crane'], mat: ['paper'], orn: ['brush'] }), K('水墨', { m: ['mountains'], orn: ['brush'], mat: ['paper'], pal: 5 }), K('青花瓷', { m: ['lotus'], mat: ['ceramic'], pat: ['qinghua'], pal: 1 }),
        K('琉璃', { m: ['lotus', 'droplet'], mat: ['glass'], pal: 6 }), K('鳳凰', { m: ['phoenix'], orn: ['filigree'], pal: 7 }), K('古典宮廷', { m: ['lantern'], pat: ['lattice'], orn: ['clouds'] })] },
    { id: 'pixel', n: '像素復古', vn: ['Lv.1', 'Lv.2', 'Lv.3', 'Boss', 'Bonus', 'Combo', '1UP'],
      shapes: ['square', 'circle', 'octagon', 'stamp', 'heart'], mats: ['pixel', 'pixel', 'matte', 'jelly'],
      fx: ['pixelate', 'glitch', 'beat', 'scan', 'bounce', 'notes', 'tapripple', 'follow'],
      pals: [['#FF6B8B', '#FFE3EA', '#2B2140', 'solid'], ['#7BD389', '#E9FFE9', '#1F3A2A', 'solid'], ['#6EA8FF', '#E6F0FF', '#1D2A4D', 'solid'], ['#FFD25C', '#FFF6D6', '#3B2A12', 'solid'], ['#B38BFF', '#F1E9FF', '#2A1F4D', 'solid'], ['#FF9F45', '#FFEEDC', '#402414', 'solid'], ['#8FE3E0', '#E8FFFE', '#173B3A', 'solid'], ['#C9CCD6', '#FFFFFF', '#2C2F3A', 'solid']],
      kw: [K('8-bit', { m: ['pixel_star', 'pixel_heart'], orn: ['beads'], mat: ['pixel'] }), K('16-bit', { m: ['pixel_coin', 'pixel_flower'], mat: ['pixel'], orn: ['beads'] }), K('街機', { m: ['arcade', 'pixel_star'] }), K('復古掌機', { m: ['handheld', 'pixel_heart'] }),
        K('像素愛心', { m: ['pixel_heart'], mat: ['pixel'] }), K('像素花朵', { m: ['pixel_flower'], mat: ['pixel'] }), K('電子寵物', { m: ['tamago', 'pixel_heart'] }), K('Windows 復古視窗', { m: ['retro_bar'], shape: ['square'], mat: ['matte'] })] },
    { id: 'liquid', n: '液態玻璃藝術', vn: ['晶瑩', '柔光', '微涼', '虹映', '水漾', '透影', '凝露'],
      shapes: ['circle', 'blob', 'scallop', 'heart', 'cloud', 'square'], mats: ['glass', 'jelly', 'resin', 'ice', 'holo', 'lmetal'],
      fx: ['liquid', 'jelly', 'ripple', 'irid', 'sequins', 'tapripple', 'bounce', 'depth'],
      pals: [['#A8E6FF', '#FFFFFF', '#5BB8F0', 'radial'], ['#FFC6E6', '#FFFFFF', '#FF7AC6', 'irid'], ['#C9F7D9', '#FFFFFF', '#5FD69A', 'radial'], ['#E3D9FF', '#FFFFFF', '#9F86FF', 'irid'], ['#DDE3EA', '#FFFFFF', '#8E98A6', 'linear'], ['#D6F4FF', '#FFFFFF', '#8FD3F5', 'conic'], ['#FFE6B3', '#FFFFFF', '#F2B04A', 'radial'], ['#F7E8F2', '#FFFFFF', '#E6A8D0', 'irid']],
      kw: [K('Liquid Glass', { m: ['droplet', 'bubble'], mat: ['glass'] }), K('透明凝膠', { m: ['blob'], mat: ['jelly', 'glass'] }), K('果凍', { m: ['blob', 'heart'], mat: ['jelly'] }), K('虹彩玻璃', { m: ['star4', 'butterfly'], mat: ['holo', 'glass'], irid: 1 }),
        K('肥皂泡', { m: ['bubble'], orn: ['bubbles'], mat: ['glass'], irid: 1 }), K('液態水銀', { m: ['droplet'], mat: ['lmetal'], pal: 4 }), K('冰晶', { m: ['snowflake'], mat: ['ice'], pal: 5 }), K('水滴', { m: ['droplet'], orn: ['bubbles'], mat: ['glass', 'resin'] }),
        K('珠光樹脂', { m: ['pearl', 'flower'], mat: ['resin'], pal: 7 })] }
  ];
  FK.SERIES = SERIES.map(function (s) { return { id: s.id, n: s.n }; });
  FK.seriesData = function (id) { for (var i = 0; i < SERIES.length; i++) if (SERIES[i].id === id) return SERIES[i]; return null; };

  // 擺法：位置以框半徑 R 為單位，(0,-1) 在框頂
  function place(list, mid, how, v, opt) {
    var m = FK.MOT[mid]; if (!m) return;
    var base = { m: mid, layer: m.layer || 'front', mat: 'inherit' }, s = (opt && opt.s) || 1, side = v % 2 ? -1 : 1;
    function add(o) { list.push(Object.assign({}, base, o, { id: 'd' + list.length + mid })); }
    switch (how) {
      case 'top': add({ x: 0, y: m.an ? -0.95 : -1.04, s: 1.15 * s }); break;
      case 'bottom': add({ x: 0, y: m.an && m.an[1] < 0 ? 0.84 : 1.02, s: 1.15 * s }); break;
      case 'corner': add({ x: 0.74 * side, y: (v % 3 === 2 ? 0.74 : -0.74), s: 1.0 * s, r: 18 * side }); break;
      case 'side': add({ x: 1.0 * side, y: 0.12, s: 1.0 * s, r: 10 * side }); break;
      case 'ears': add({ x: -0.5, y: -0.84, s: 0.88 * s, r: -14, layer: 'back' }); add({ x: 0.5, y: -0.84, s: 0.88 * s, r: 14, flip: true, layer: 'back' }); break;
      case 'wings': add({ x: -0.6, y: -0.08, s: 1.5 * s, layer: 'back' }); add({ x: 0.6, y: -0.08, s: 1.5 * s, flip: true, layer: 'back' }); break;
      case 'halo': add({ x: 0, y: -1.16, s: 1.6 * s, layer: 'back' }); break;
      case 'backCenter': add({ x: 0, y: 0, s: (mid === 'gothic_window' ? 3.1 : 3.7) * s, layer: 'back', op: 0.9 }); break;
      case 'sidesPair': add({ x: -0.96, y: 0.04, s: 1.5 * s }); add({ x: 0.96, y: 0.04, s: 1.5 * s, flip: true }); break;
      case 'bottomPair': add({ x: -0.42, y: 0.98, s: 0.82 * s, r: 8 }); add({ x: 0.42, y: 0.98, s: 0.82 * s, r: -8, flip: true }); break;
      case 'topPair': add({ x: -0.42, y: -1.0, s: 0.82 * s, r: 180 }); add({ x: 0.42, y: -1.0, s: 0.82 * s, r: 180, flip: true }); break;
      case 'scatter': [[-62, 0.5], [200, 0.42], [28, 0.36]].forEach(function (p, i) { var a = (p[0] + v * 17) * Math.PI / 180; add({ x: Math.cos(a) * 1.08, y: Math.sin(a) * 1.08, s: p[1] * s * 1.2, r: (U.hash(v * 7 + i) - 0.5) * 60 }); }); break;
    }
  }
  var MOVE = { wing: 'flap', bat_wing: 'flap', halo: 'float', butterfly: 'flap', bunny_ear: 'wiggle', cat_ear: 'wiggle', mecha_ear: 'wiggle', horn: 'none', star4: 'twinkle', star5: 'twinkle', heart: 'pulse', magic_circle: 'spin', bubble: 'float', droplet: 'float', comet: 'sway', sakura: 'spin', bell: 'sway', lantern: 'sway', jade: 'sway', pearl_drop: 'sway' };
  function pick(a, i) { return a[((i % a.length) + a.length) % a.length]; }

  var LIB = null;
  FK.library = function () {
    if (LIB) return LIB;
    LIB = []; var seen = {};
    SERIES.forEach(function (S, si) {
      var Kn = S.kw.length, per = Math.ceil(50 / Kn), made = 0;
      for (var v = 0; v < per && made < 50; v++) for (var k = 0; k < Kn && made < 50; k++) {
        var kw = S.kw[k], tier = (v + k) % 5, r = U.rng(si * 9973 + k * 331 + v * 37 + 11), c = FK.defaults();
        var palI = kw.pal != null && v % 2 === 0 ? kw.pal : (k * 3 + v * 5 + si) % S.pals.length, pal = S.pals[palI];
        c.series = S.id; c.name = kw.n + '・' + S.vn[v % S.vn.length]; c.src = S.id + '-' + k + '-' + v;
        c.shape.id = kw.shape ? pick(kw.shape, v) : pick(S.shapes, v * 3 + k);
        c.shape.w = Math.round(14 + r() * 14 + (tier >= 2 ? 4 : 0)); c.shape.round = Math.round(r() * 10) / 10; c.shape.seed = 1 + ((si * 50 + k * 7 + v) % 97);
        c.pal = { a: pal[0], b: pal[1], c: pal[2], grad: kw.irid ? 'irid' : pal[3], ang: 135 + Math.round(r() * 4) * 30 };
        var mid = kw.mat ? pick(kw.mat, v + (tier >= 2 ? 1 : 0)) : pick(S.mats, v * 2 + k);
        if (tier === 0 && mid !== 'pixel') mid = pick(['matte', 'silk', 'ceramic', 'paper', 'velvet', 'pearl'], k + v);
        c.mat = Object.assign({ id: mid }, FK.MATS[mid].p);
        c.mat.thick = Math.min(1, c.mat.thick * (0.85 + r() * 0.3));
        // 裝飾
        var hero = pick(kw.m, v), how = pick(FK.MOT[hero].place, v + k), decos = [];
        place(decos, hero, how, v);
        if (tier >= 3 && kw.m.length > 1) { var sec = pick(kw.m, v + 1); if (sec !== hero || how !== 'scatter') place(decos, sec, pick(FK.MOT[sec].place.filter(function (p) { return p !== how; }).concat(['scatter']), v), v + 1, { s: 0.8 }); }
        if (tier === 4) decos.forEach(function (d) { var mo = MOVE[d.m]; if (mo && mo !== 'none') d.mo = { id: mo, amp: 0.55, spd: 1, delay: 0, dur: null }; });
        c.decos = decos;
        // 框飾、花紋
        if (kw.orn && (tier >= 1 || v % 3 === 0)) {
          var oid = pick(kw.orn, v), O = FK.ORN[oid];
          c.orn = [{ id: oid, col: oid === 'pearls' ? 'pe' : oid === 'hud' || oid === 'circuit' ? 'b' : oid === 'brush' ? 'ink' : oid === 'filigree' || oid === 'ticks' ? 'g' : 'b', col2: 'c', n: 1, size: 0.9 + r() * 0.4, side: oid === 'ticks' ? 'on' : (oid === 'pearls' && v % 2 ? 'on' : 'out'), arc: oid === 'drips' || oid === 'phases' ? 'top' : 'full', mat: 'inherit' }];
          if (!O) c.orn = [];
        }
        if (kw.pat && (tier !== 4 || !c.orn.length) && (v + k + si) % 2 === 0) c.pat = { id: pick(kw.pat, v), col: pick(['b', 'c', 'w'], v + k), scale: 0.8 + r() * 0.6, op: 0.35 + r() * 0.25 };
        // 特效
        var fx = [];
        if (kw.fxs && tier >= 2) fx.push(kw.fxs[0]);
        if (tier >= 3) fx.push(pick(S.fx, v * 2 + k));
        if (tier === 4) fx.push(pick(S.fx, v * 2 + k + 3));
        if (tier >= 3 && decos.some(function (d) { return (FK.MOT[d.m].tags || []).indexOf('ear') >= 0; })) fx[fx.length - 1] = (S.id === 'sweet' && hero === 'bunny_ear') ? 'bunnyhop' : 'catear';
        c.fx = fx.filter(function (x, i) { return fx.indexOf(x) === i; }).slice(0, 3).map(function (id) { return { id: id, spd: 1, n: 0.5, amp: 0.5, dir: 1, delay: 0, dur: null, loop: 'loop', when: 'always', col: id === 'snow' || id === 'rain' ? 'w' : 'c' }; });
        c.glow = { col: S.id === 'cyber' ? 'b' : 'a', str: tier === 0 ? 0.12 : 0.16 + tier * 0.06 + (S.id === 'cyber' ? 0.18 : 0), size: 0.3 + r() * 0.35 };
        c.hl = { str: c.mat.id === 'pixel' ? 0 : 0.35 + r() * 0.3, ang: -135 };
        // 不重複
        var sig = JSON.stringify([c.shape.id, c.mat.id, c.pal.a, c.pal.grad, c.decos.map(function (d) { return d.m + d.x; }), c.orn.map(function (o) { return o.id; }), c.pat.id, c.fx.map(function (f) { return f.id; })]);
        var guard = 0; while (seen[sig] && guard++ < 8) { var p2 = S.pals[(palI + guard) % S.pals.length]; c.pal = { a: p2[0], b: p2[1], c: p2[2], grad: p2[3], ang: c.pal.ang }; c.shape.id = pick(S.shapes, v * 3 + k + guard); sig = JSON.stringify([c.shape.id, c.mat.id, c.pal.a, c.pal.grad, c.decos.map(function (d) { return d.m + d.x; }), c.orn.map(function (o) { return o.id; }), c.pat.id, c.fx.map(function (f) { return f.id; })]); }
        seen[sig] = 1;
        var n = FK.normalize(c); n.series = S.id; n.src = c.src; n.kw = kw.n;
        n.rarity = FK.rarity(n);
        LIB.push(n); made++;
      }
    });
    return LIB;
  };
})();
