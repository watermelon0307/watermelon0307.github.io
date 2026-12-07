/* WARMTH 桌寵角色引擎：MIMI 棉花兔、NOIR 夜影貓、LUMI 水晶龍。
   全部用向量路徑即時畫（設計座標 512×512，地面在 y=448），所以 32～512 px 都清楚。
   角色＝種族 × 形態（16 種，含部件、配色、材質、粒子）× 玩家自訂配色 × 姿勢（動畫每一格給的 pose）。
   PetRig.draw(ctx, spec, pose, t)：ctx 已經縮放成 512 設計座標；spec＝{ sp, form, pal, mat, gloss, stage, look }；pose 見 POSE0。
   spec.look（自訂捏人的造型）有值、而且載入了 os/pet-look.js 時，改用 PetLook 畫成 Q 版小人。 */
(function () {
  'use strict';
  if (window.PetRig) return;
  var TAU = Math.PI * 2, RAD = Math.PI / 180;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // ---------------------------------------------------------------- 顏色
  function hex(c) { c = String(c || '#000').replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); var n = parseInt(c.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgba(c, a) { var h = hex(c); return 'rgba(' + h[0] + ',' + h[1] + ',' + h[2] + ',' + (a == null ? 1 : a) + ')'; }
  function mix(c1, c2, t) { var a = hex(c1), b = hex(c2); return '#' + [0, 1, 2].map(function (i) { return Math.round(lerp(a[i], b[i], t)).toString(16).padStart(2, '0'); }).join(''); }
  function shade(c, k) { return k >= 0 ? mix(c, '#FFFFFF', k) : mix(c, '#000000', -k); }
  function lum(c) { var h = hex(c); return (0.2126 * h[0] + 0.7152 * h[1] + 0.0722 * h[2]) / 255; }

  // ---------------------------------------------------------------- 種族的預設配色（部位）
  var SPECIES = {
    mimi: { n: '棉花兔', race: '夢境精靈', en: 'MIMI', trait: ['睡眠', '甜點', '花卉', '夢境', '手帳'],
      pal: { body: '#FFF4F7', body2: '#FFD9E6', ear: '#FFF4F7', earIn: '#FFB0C9', eye: '#3A2540', iris: '#8C5BB5', blush: '#FF9DBA', paw: '#FFD3E2', tail: '#FFFFFF', accent: '#FF8FB8', glow: '#FFD1E5', line: '#B98AA2' }, mat: 'cottoncandy' },
    noir: { n: '夜影貓', race: '幻影精靈', en: 'NOIR', trait: ['探索', '收藏', '音樂', '魔法', '夜間活動'],
      pal: { body: '#2B2545', body2: '#3D3566', ear: '#2B2545', earIn: '#7A68E0', eye: '#1A1328', iris: '#FFD36A', blush: '#B07CFF', paw: '#4B4280', tail: '#2B2545', accent: '#A68CFF', glow: '#8E7BFF', line: '#130F24' }, mat: 'velvet' },
    lumi: { n: '水晶龍', race: '虹晶精靈', en: 'LUMI', trait: ['冒險', '學習', '元素', '收集', '創造'],
      pal: { body: '#B9F0E8', body2: '#E8FFFB', ear: '#DDF7FF', earIn: '#9EE7FF', eye: '#183A4A', iris: '#2AB3D0', blush: '#FFAFC8', paw: '#9DE3D8', tail: '#A9E8DE', accent: '#B49CFF', glow: '#9FF3FF', line: '#5A9C98' }, mat: 'iridcrystal' }
  };

  // ---------------------------------------------------------------- 16 種形態 × 3：部件、配色覆寫、材質、粒子、進化條件
  // stage：1 初生 2 幼年 3 成長 4 成熟 5 幻化 6 覺醒 7 永恆；need：偏好的數值（分支進化依養成方向）
  function F(id, n, stage, o) { o.id = id; o.n = n; o.stage = stage; return o; }
  var FORMS = {
    mimi: [
      F('mimi01', '初生棉兔', 1, { d: '圓球狀身體、短小耳朵', parts: { ears: 'stub', tail: 'puff' } }),
      F('mimi02', '幼年棉兔', 2, { d: '垂耳、棉花尾巴', parts: { ears: 'lop', tail: 'puff' } }),
      F('mimi03', '成長棉兔', 3, { d: '更完整的毛髮與會晃的耳朵', parts: { ears: 'lopLong', tail: 'puff', fluff: 1 } }),
      F('mimi04', '櫻花兔', 4, { d: '耳朵像花瓣，偏好種植', parts: { ears: 'petal', tail: 'puff', crown: 'sakura' }, pal: { earIn: '#FF9EC2', accent: '#FF7FAE', glow: '#FFC6DE' }, fx: 'petals', need: { create: 1 }, hint: '常常一起做手帳、畫畫（創造力）' }),
      F('mimi05', '百合兔', 4, { d: '白色花冠，身體散發柔光', parts: { ears: 'lopLong', tail: 'puff', crown: 'lily', aura: 1 }, pal: { body2: '#FFFBEA', earIn: '#FFE7A8', accent: '#F4D27A', glow: '#FFF4C8' }, mat: 'pearl', fx: 'sparkle', need: { wisdom: 1 }, hint: '一起看書、寫字（智慧值）' }),
      F('mimi06', '草莓奶油兔', 4, { d: '奶油毛髮與草莓裝飾，偏好甜點', parts: { ears: 'lop', tail: 'cream', crown: 'strawberry' }, pal: { body: '#FFF8EE', body2: '#FFE3C9', earIn: '#FF8F9F', accent: '#F0546E' }, mat: 'cream', need: { food: 1 }, hint: '常常餵食（飽食度）' }),
      F('mimi07', '果凍兔', 4, { d: '半透明身體、彈性形變', parts: { ears: 'lop', tail: 'jelly', jelly: 1 }, pal: { body: '#FFC2DC', body2: '#FFE6F1', ear: '#FFC2DC', earIn: '#FF8FC0' }, mat: 'jelly', need: { mood: 1 }, hint: '常常一起玩（心情值）' }),
      F('mimi08', '夢雲兔', 4, { d: '雲朵尾巴與漂浮能力', parts: { ears: 'cloud', tail: 'cloud', float: 1 }, pal: { body: '#F4F6FF', body2: '#DDE5FF', earIn: '#C9D4FF', accent: '#A9B8FF', glow: '#E2E8FF' }, mat: 'cottoncandy', fx: 'clouds', need: { energy: 1 }, hint: '作息規律、好好睡覺（活力值）' }),
      F('mimi09', '薔薇魔兔', 5, { d: '黑色絲絨、薔薇與哥德蕾絲', parts: { ears: 'lopLong', tail: 'puff', crown: 'rose', collar: 'lace' }, pal: { body: '#3A2A3E', body2: '#5A3E5E', ear: '#3A2A3E', earIn: '#C2416B', iris: '#E8456F', accent: '#C2416B', blush: '#E8456F', glow: '#E8456F' }, mat: 'velvet', fx: 'petalsDark', need: { explore: 1 }, hint: '夜裡一起探索（探索值）' }),
      F('mimi10', '星糖兔', 5, { d: '半透明糖果角與星形花紋', parts: { ears: 'lop', tail: 'puff', horns: 'candy', pattern: 'stars' }, pal: { body: '#FFF0FA', body2: '#E8D8FF', earIn: '#C7A8FF', accent: '#FFB86B' }, mat: 'candy', fx: 'stars', need: { create: 1, mood: 1 }, hint: '創造力和心情都很高' }),
      F('mimi11', '冰晶兔', 5, { d: '冰晶耳朵、雪花粒子', parts: { ears: 'ice', tail: 'puff' }, pal: { body: '#EAF7FF', body2: '#CDEBFF', ear: '#D6F1FF', earIn: '#9FDBFF', iris: '#3B9BD6', accent: '#7FD0FF', glow: '#BFE8FF' }, mat: 'ice', fx: 'snow', need: { clean: 1 }, hint: '常常洗澡梳毛（清潔度）' }),
      F('mimi12', '森林兔', 5, { d: '苔蘚、嫩葉與花卉配飾', parts: { ears: 'lop', tail: 'moss', crown: 'leaves' }, pal: { body: '#F4F8EA', body2: '#DDEBC8', earIn: '#B8D98A', accent: '#7FB55A', glow: '#D6F0B0' }, mat: 'plush', fx: 'leaves', need: { explore: 1, create: 1 }, hint: '常常出去走走、種花' }),
      F('mimi13', '機械兔', 6, { d: '科技外殼、LED 耳朵', parts: { ears: 'led', tail: 'puff', visor: 1 }, pal: { body: '#E9EEF6', body2: '#C9D3E3', ear: '#D5DDEA', earIn: '#5CF2FF', iris: '#2EE0FF', accent: '#5CF2FF', glow: '#5CF2FF' }, mat: 'metal', fx: 'data', need: { wisdom: 2 }, hint: '智慧值非常高' }),
      F('mimi14', '音律兔', 6, { d: '音符尾巴、專屬音樂動畫', parts: { ears: 'lopLong', tail: 'note', phones: 1 }, pal: { body: '#FFF4F7', body2: '#E6DEFF', earIn: '#B49CFF', accent: '#8C6CFF' }, mat: 'pearl', fx: 'notes', need: { mood: 2 }, hint: '常常一起聽音樂' }),
      F('mimi15', '永夢天兔', 7, { d: '多層柔光翅膀、雲霧特效', parts: { ears: 'lopLong', tail: 'cloud', wings: 'feather3', halo: 1, float: 1 }, pal: { body: '#FFFFFF', body2: '#F1EAFF', earIn: '#FFC7E0', accent: '#FFD9A0', glow: '#FFF3D6' }, mat: 'pearl', fx: 'clouds', need: { comp: 1 }, hint: '陪伴超過 50,000' }),
      F('mimi16', '虹彩幻兔', 7, { d: '液態虹彩材質、特殊收藏形態', parts: { ears: 'lopLong', tail: 'puff', wings: 'iris', float: 1 }, pal: { body: '#FFF2FB', body2: '#E5F4FF', earIn: '#C9A8FF', accent: '#7FE7FF' }, mat: 'holo', fx: 'prism', need: { comp: 1 }, hint: '陪伴超過 50,000，且收集過 10 種形態' })
    ],
    noir: [
      F('noir01', '初生墨貓', 1, { d: '黑色絨球、小三角耳', parts: { ears: 'catStub', tail: 'stub' } }),
      F('noir02', '幼年夜貓', 2, { d: '短尾巴、發光瞳孔', parts: { ears: 'cat', tail: 'short', eyeGlow: 1 } }),
      F('noir03', '成長夜貓', 3, { d: '星光尾巴、靈活動作', parts: { ears: 'cat', tail: 'star', eyeGlow: 1, marks: 1 } }),
      F('noir04', '星塵貓', 4, { d: '星雲毛髮、探索養成', parts: { ears: 'cat', tail: 'star', marks: 1, pattern: 'nebula' }, pal: { body: '#241F4A', body2: '#3A2E78', accent: '#7FD8FF', glow: '#7FD8FF' }, mat: 'starry', fx: 'stars', need: { explore: 1 }, hint: '常常出去探索（探索值）' }),
      F('noir05', '夢魘貓', 4, { d: '紫黑煙霧、神秘收藏', parts: { ears: 'cat', tail: 'smoke', marks: 1 }, pal: { body: '#1E1528', body2: '#3A2450', accent: '#C06BFF', iris: '#E28BFF', glow: '#B05CFF' }, mat: 'velvet', fx: 'smoke', need: { create: 1 }, hint: '收集很多東西（創造力）' }),
      F('noir06', '白銀貓', 4, { d: '銀白毛髮、珍珠光澤', parts: { ears: 'cat', tail: 'long' }, pal: { body: '#EEF0F6', body2: '#D7DBE8', ear: '#EEF0F6', earIn: '#B9C2DC', eye: '#2B2F44', iris: '#7A8CC8', blush: '#E7B7D0', paw: '#DDE1EE', tail: '#EEF0F6', accent: '#B9C2DC', glow: '#FFFFFF', line: '#8D94AE' }, mat: 'pearl', fx: 'sparkle', need: { clean: 1 }, hint: '常常洗澡梳毛（清潔度）' }),
      F('noir07', '琉璃貓', 4, { d: '透明玻璃身體', parts: { ears: 'cat', tail: 'long', glass: 1 }, pal: { body: '#9FD6FF', body2: '#E1F2FF', ear: '#9FD6FF', earIn: '#7FB8FF', iris: '#2D7BE0', accent: '#B5E2FF', glow: '#CFEFFF', line: '#3D6FA8' }, mat: 'liquidglass', fx: 'prism', need: { wisdom: 1 }, hint: '一起學習（智慧值）' }),
      F('noir08', '魔女貓', 4, { d: '魔法帽、星形魔杖', parts: { ears: 'cat', tail: 'star', hat: 'witch', wand: 1 }, pal: { accent: '#FF9A4D', glow: '#FFB56B' }, mat: 'velvet', fx: 'magic', need: { mood: 1 }, hint: '心情一直很好' }),
      F('noir09', '九尾幻貓', 5, { d: '多條尾巴、幻影分身', parts: { ears: 'cat', tail: 'nine', marks: 1 }, pal: { body: '#2A1F3D', body2: '#4A3470', accent: '#FFB4E1', iris: '#FF8FD0', glow: '#FF9FDA' }, mat: 'velvet', fx: 'phantom', need: { explore: 1, mood: 1 }, hint: '探索值和心情都很高' }),
      F('noir10', '幽靈貓', 5, { d: '半透明漂浮身體', parts: { ears: 'cat', tail: 'wisp', ghost: 1, float: 1 }, pal: { body: '#D9DDF7', body2: '#F1F3FF', ear: '#D9DDF7', earIn: '#A9B0E8', iris: '#7C84D6', eye: '#3A3E66', paw: '#E4E7FA', tail: '#D9DDF7', line: '#9096C8', glow: '#E6E9FF' }, mat: 'frosted', fx: 'wisps', need: { energy: 1 }, hint: '常常熬夜……（活力值）' }),
      F('noir11', '音樂貓', 5, { d: '耳機、音波尾巴', parts: { ears: 'cat', tail: 'wave', phones: 1 }, pal: { accent: '#5CF2C8', glow: '#5CF2C8' }, mat: 'velvet', fx: 'notes', need: { mood: 2 }, hint: '常常一起聽音樂' }),
      F('noir12', '墨畫貓', 5, { d: '水墨暈染、動態墨跡', parts: { ears: 'cat', tail: 'brush', ink: 1 }, pal: { body: '#F4F1EA', body2: '#E2DCCF', ear: '#F4F1EA', earIn: '#C9C1B0', eye: '#1B1B1B', iris: '#3A3A3A', blush: '#E39A9A', paw: '#2A2A2A', tail: '#2A2A2A', accent: '#C23B3B', glow: '#EDE7DA', line: '#2A2A2A' }, mat: 'paper', fx: 'ink', need: { create: 2 }, hint: '創造力非常高' }),
      F('noir13', '霓虹貓', 6, { d: '賽博義體、虹彩燈條', parts: { ears: 'cyber', tail: 'neon', visor: 1, marks: 2 }, pal: { body: '#1B1D2E', body2: '#2A2E48', earIn: '#FF4FD8', iris: '#4FF3FF', accent: '#FF4FD8', glow: '#4FF3FF' }, mat: 'metal', fx: 'neon', need: { wisdom: 2 }, hint: '智慧值非常高' }),
      F('noir14', '藏書貓', 6, { d: '古典披風、魔法書', parts: { ears: 'cat', tail: 'long', cape: 1, book: 1 }, pal: { accent: '#D9B46B', glow: '#FFE2A0' }, mat: 'velvet', fx: 'pages', need: { wisdom: 1, explore: 1 }, hint: '常常一起看書、探索' }),
      F('noir15', '極光天貓', 7, { d: '流動極光毛髮', parts: { ears: 'cat', tail: 'aurora', marks: 1, float: 1 }, pal: { body: '#1C2340', body2: '#2E3A6E', accent: '#7FFFD0', glow: '#7FFFD0' }, mat: 'holo', fx: 'aurora', need: { comp: 1 }, hint: '陪伴超過 50,000' }),
      F('noir16', '虛空幻貓', 7, { d: '深空材質、環繞光環', parts: { ears: 'cat', tail: 'star', ring: 1, float: 1 }, pal: { body: '#0C0A18', body2: '#1D1638', accent: '#B9A6FF', iris: '#FFFFFF', glow: '#B9A6FF' }, mat: 'starry', fx: 'void', need: { comp: 1 }, hint: '陪伴超過 50,000，且收集過 10 種形態' })
    ],
    lumi: [
      F('lumi01', '初生晶龍', 1, { d: '圓潤身體、微小龍角', parts: { horns: 'nub', tail: 'stub' } }),
      F('lumi02', '幼年晶龍', 2, { d: '小翅膀、短尾巴', parts: { horns: 'small', wings: 'tiny', tail: 'short' } }),
      F('lumi03', '成長晶龍', 3, { d: '完整水晶角、可以飛', parts: { horns: 'crystal', wings: 'crystal', tail: 'spike', scales: 1 } }),
      F('lumi04', '海晶龍', 4, { d: '海藍寶石、透明翼膜', parts: { horns: 'crystal', wings: 'fin', tail: 'fin', scales: 1 }, pal: { body: '#8FD8FF', body2: '#DDF6FF', earIn: '#5FC2FF', iris: '#1F8FD6', accent: '#3FB6FF', glow: '#8FE4FF' }, mat: 'liquidglass', fx: 'bubbles', need: { clean: 1 }, hint: '常常洗澡、玩水（清潔度）' }),
      F('lumi05', '森靈龍', 4, { d: '植物翅膀與花卉龍角', parts: { horns: 'antler', wings: 'leaf', tail: 'vine', scales: 1 }, pal: { body: '#C9EDB0', body2: '#F1FFE3', earIn: '#FFB7D2', iris: '#4E9A3A', accent: '#FF9EC2', glow: '#DFFFC4' }, mat: 'plush', fx: 'leaves', need: { create: 1 }, hint: '常常種花、畫畫（創造力）' }),
      F('lumi06', '赤焰龍', 4, { d: '暖色晶體、卡通火花', parts: { horns: 'crystal', wings: 'crystal', tail: 'flame', scales: 1 }, pal: { body: '#FFC9A8', body2: '#FFF0E2', earIn: '#FF8A5B', iris: '#E2551F', accent: '#FF7A3D', glow: '#FFB38A' }, mat: 'iridcrystal', fx: 'sparks', need: { energy: 1 }, hint: '活力值很高' }),
      F('lumi07', '冰霜龍', 4, { d: '雪花翼膜、冰晶鱗片', parts: { horns: 'crystal', wings: 'snow', tail: 'spike', scales: 1 }, pal: { body: '#E1F4FF', body2: '#FFFFFF', earIn: '#A6DBFF', iris: '#3D8FD1', accent: '#8FD3FF', glow: '#CDEEFF' }, mat: 'ice', fx: 'snow', need: { wisdom: 1 }, hint: '一起學習（智慧值）' }),
      F('lumi08', '雷光龍', 4, { d: '電光紋路、黃色粒子', parts: { horns: 'bolt', wings: 'crystal', tail: 'bolt', marks: 1 }, pal: { body: '#FFF2A8', body2: '#FFFBE0', earIn: '#FFD23F', iris: '#D69A00', accent: '#FFD23F', glow: '#FFE87A' }, mat: 'ceramic', fx: 'zap', need: { explore: 1 }, hint: '常常出去探索（探索值）' }),
      F('lumi09', '糖果龍', 5, { d: '彩色糖果般的鱗片', parts: { horns: 'candy', wings: 'crystal', tail: 'spike', scales: 2 }, pal: { body: '#FFD6EC', body2: '#FFF5FB', earIn: '#B8F0FF', iris: '#D55FA6', accent: '#FFB86B', glow: '#FFE3F2' }, mat: 'candy', fx: 'confetti', need: { food: 1, mood: 1 }, hint: '吃得好、心情好' }),
      F('lumi10', '雲霧龍', 5, { d: '雲朵身體、漂浮尾巴', parts: { horns: 'small', wings: 'cloud', tail: 'cloud', float: 1 }, pal: { body: '#F2F5FF', body2: '#FFFFFF', earIn: '#C8D2FF', iris: '#6E7FD6', accent: '#AFC0FF', glow: '#E8EEFF' }, mat: 'cottoncandy', fx: 'clouds', need: { energy: 1, mood: 1 }, hint: '作息規律、心情好' }),
      F('lumi11', '機械龍', 5, { d: '金屬外殼、全息翅膀', parts: { horns: 'mech', wings: 'holo', tail: 'mech', visor: 1 }, pal: { body: '#D9E1EE', body2: '#F3F6FB', earIn: '#59F0FF', iris: '#20C8F0', accent: '#59F0FF', glow: '#59F0FF' }, mat: 'metal', fx: 'data', need: { wisdom: 2 }, hint: '智慧值非常高' }),
      F('lumi12', '紫晶龍', 5, { d: '紫水晶角與魔法紋路', parts: { horns: 'amethyst', wings: 'crystal', tail: 'spike', marks: 1, scales: 1 }, pal: { body: '#D8C4FF', body2: '#F4EDFF', earIn: '#A27CFF', iris: '#7A4FE0', accent: '#B48CFF', glow: '#D6C2FF' }, mat: 'iridcrystal', fx: 'magic', need: { explore: 1, wisdom: 1 }, hint: '探索值和智慧值都很高' }),
      F('lumi13', '翡翠龍', 6, { d: '翡翠材質、東方幻想造型', parts: { horns: 'jade', wings: 'cloud', tail: 'whisker', whiskers: 1, scales: 1 }, pal: { body: '#9FE0B8', body2: '#E6FFF0', earIn: '#E6C36B', iris: '#2E8A56', accent: '#E6C36B', glow: '#C2F5D6' }, mat: 'ceramic', fx: 'clouds', need: { create: 2 }, hint: '創造力非常高' }),
      F('lumi14', '星河龍', 6, { d: '體內流動微型星河', parts: { horns: 'crystal', wings: 'crystal', tail: 'spike', pattern: 'galaxy' }, pal: { body: '#2B2F6E', body2: '#4A3E9E', earIn: '#9FB8FF', iris: '#FFE38A', eye: '#0E1030', accent: '#9FB8FF', glow: '#9FB8FF', line: '#14163A' }, mat: 'starry', fx: 'stars', need: { explore: 2 }, hint: '探索值非常高' }),
      F('lumi15', '虹晶神龍', 7, { d: '虹彩水晶、多層翅膀', parts: { horns: 'crown', wings: 'crystal3', tail: 'spike', scales: 2, float: 1 }, pal: { body: '#F2F0FF', body2: '#FFFFFF', earIn: '#B9E9FF', iris: '#8A6BFF', accent: '#FF9ED8', glow: '#FFFFFF' }, mat: 'holo', fx: 'prism', need: { comp: 1 }, hint: '陪伴超過 50,000' }),
      F('lumi16', '時空幻龍', 7, { d: '全息光環、空間波紋', parts: { horns: 'crystal', wings: 'holo', tail: 'spike', ring: 1, float: 1 }, pal: { body: '#CFD8FF', body2: '#F0F3FF', earIn: '#7FF3FF', iris: '#4F7BFF', accent: '#7FF3FF', glow: '#A9B8FF' }, mat: 'holo', fx: 'ripple', need: { comp: 1 }, hint: '陪伴超過 50,000，且收集過 10 種形態' })
    ]
  };
  var FORM_BY = {}; Object.keys(FORMS).forEach(function (sp) { FORMS[sp].forEach(function (f) { f.sp = sp; FORM_BY[f.id] = f; }); });

  // ---------------------------------------------------------------- 20 種材質
  var MATS = [
    ['cottoncandy', '棉花糖'], ['jelly', '透明果凍'], ['liquidglass', '液態玻璃'], ['pearl', '珍珠母貝'], ['iridcrystal', '虹彩水晶'],
    ['plush', '柔軟短絨'], ['velvet', '絲絨'], ['frosted', '磨砂玻璃'], ['ceramic', '陶瓷'], ['cream', '奶油'],
    ['ice', '冰晶'], ['metal', '金屬'], ['goldfoil', '燙金'], ['starry', '星空'], ['glow', '夜光'],
    ['candy', '糖果'], ['clay', '黏土'], ['holo', '全息'], ['paper', '紙片'], ['cel', '賽璐珞']
  ];
  var MAT_N = {}; MATS.forEach(function (m) { MAT_N[m[0]] = m[1]; });

  // 紋理（雜訊、紙紋、星點）只算一次
  var TEX = {};
  function tex(kind) {
    if (TEX[kind]) return TEX[kind];
    var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'), im = x.createImageData(128, 128), d = im.data, s = 9;
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < d.length; i += 4) {
      var v = rnd();
      if (kind === 'noise') { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = v * 28; }
      else if (kind === 'fuzz') { d[i] = d[i + 1] = d[i + 2] = v > 0.5 ? 255 : 0; d[i + 3] = Math.abs(v - 0.5) * 70; }
      else if (kind === 'paper') { d[i] = d[i + 1] = d[i + 2] = 120 + v * 40; d[i + 3] = 18 + v * 14; }
      else if (kind === 'stars') { var st = v > 0.992; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = st ? 220 : (v > 0.97 ? 60 : 0); }
    }
    x.putImageData(im, 0, 0);
    TEX[kind] = c; return c;
  }

  // ---------------------------------------------------------------- 路徑
  // 身體：上圓下平的糰子形。原點在地面中心，w×h。
  function bodyPath(x, w, h, belly) {
    var rx = w / 2, ry = h / 2, cy = -ry, k = 0.5523, fb = belly || 1.18;
    x.beginPath();
    x.moveTo(0, cy - ry);
    x.bezierCurveTo(k * rx, cy - ry, rx, cy - k * ry, rx, cy);
    x.bezierCurveTo(rx, cy + k * ry * fb, k * rx * 1.28, 0, 0, 0);
    x.bezierCurveTo(-k * rx * 1.28, 0, -rx, cy + k * ry * fb, -rx, cy);
    x.bezierCurveTo(-rx, cy - k * ry, -k * rx, cy - ry, 0, cy - ry);
    x.closePath();
  }
  function ell(x, cx, cy, rx, ry, rot) { x.beginPath(); x.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); }

  // ---------------------------------------------------------------- 材質上色：在目前的路徑上填色（路徑以 (0,-h/2) 為中心、寬 w 高 h）
  function paint(x, mat, P, w, h, t, gloss, opt) {
    opt = opt || {};
    var c1 = opt.c1 || P.body, c2 = opt.c2 || P.body2, cy = -h / 2, R = Math.max(w, h) / 2;
    var g = x.createRadialGradient(-w * 0.18, cy - h * 0.26, R * 0.08, 0, cy, R * 1.08);
    var alpha = 1, rim = 0.35, spec = 0.5 + gloss * 0.5, tx = null, outline = opt.line || P.line, olw = 5;
    switch (mat) {
      case 'cottoncandy': g.addColorStop(0, shade(c1, 0.5)); g.addColorStop(0.55, c1); g.addColorStop(1, mix(c1, c2, 0.75)); spec *= 0.55; tx = 'fuzz'; olw = 4; break;
      case 'jelly': alpha = 0.82; g.addColorStop(0, shade(c1, 0.55)); g.addColorStop(0.5, c1); g.addColorStop(1, shade(c1, -0.22)); spec *= 1.3; rim = 0.6; break;
      case 'liquidglass': alpha = 0.55; g.addColorStop(0, rgba('#FFFFFF', 0.9)); g.addColorStop(0.45, c1); g.addColorStop(1, shade(c1, -0.3)); spec *= 1.5; rim = 0.9; break;
      case 'pearl': g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.4, c1); g.addColorStop(0.75, mix(c1, '#CFE6FF', 0.35)); g.addColorStop(1, mix(c2, '#FFD9EC', 0.4)); spec *= 1.1; break;
      case 'iridcrystal': g.addColorStop(0, shade(c1, 0.6)); g.addColorStop(0.5, c1); g.addColorStop(1, mix(c1, P.accent || c2, 0.45)); spec *= 1.2; break;
      case 'plush': g.addColorStop(0, shade(c1, 0.25)); g.addColorStop(0.6, c1); g.addColorStop(1, shade(c1, -0.18)); spec *= 0.25; tx = 'fuzz'; break;
      case 'velvet': g.addColorStop(0, shade(c1, 0.22)); g.addColorStop(0.5, c1); g.addColorStop(1, shade(c1, -0.35)); spec *= 0.55; tx = 'noise'; break;
      case 'frosted': alpha = 0.72; g.addColorStop(0, rgba('#FFFFFF', 0.95)); g.addColorStop(0.6, c1); g.addColorStop(1, shade(c1, -0.12)); spec *= 0.5; tx = 'noise'; break;
      case 'ceramic': g.addColorStop(0, shade(c1, 0.45)); g.addColorStop(0.55, c1); g.addColorStop(1, shade(c1, -0.2)); spec *= 1.25; break;
      case 'cream': g.addColorStop(0, shade(c1, 0.3)); g.addColorStop(0.6, c1); g.addColorStop(1, mix(c1, c2, 0.8)); spec *= 0.45; break;
      case 'ice': alpha = 0.8; g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, c1); g.addColorStop(1, shade(c1, -0.25)); spec *= 1.4; rim = 0.8; break;
      case 'metal': g = x.createLinearGradient(-w / 2, cy - h / 2, w / 2, cy + h / 2); g.addColorStop(0, shade(c1, 0.5)); g.addColorStop(0.35, shade(c1, -0.25)); g.addColorStop(0.55, shade(c1, 0.6)); g.addColorStop(0.8, shade(c1, -0.15)); g.addColorStop(1, shade(c1, 0.3)); spec *= 1.4; break;
      case 'goldfoil': g = x.createLinearGradient(-w / 2, cy - h / 2, w / 2, cy + h / 2); g.addColorStop(0, '#FFF1B8'); g.addColorStop(0.3, '#E2B04A'); g.addColorStop(0.5, '#FFF6CF'); g.addColorStop(0.7, '#C9922E'); g.addColorStop(1, '#F7D77A'); spec *= 1.3; tx = 'noise'; break;
      case 'starry': g.addColorStop(0, shade(c1, 0.25)); g.addColorStop(0.6, c1); g.addColorStop(1, shade(c2, -0.1)); spec *= 0.7; tx = 'stars'; break;
      case 'glow': g.addColorStop(0, shade(c1, 0.6)); g.addColorStop(0.6, c1); g.addColorStop(1, mix(c1, P.glow || c2, 0.6)); spec *= 0.8; break;
      case 'candy': g.addColorStop(0, shade(c1, 0.55)); g.addColorStop(0.55, c1); g.addColorStop(1, mix(c1, c2, 0.6)); spec *= 1.5; break;
      case 'clay': g.addColorStop(0, shade(c1, 0.15)); g.addColorStop(0.7, c1); g.addColorStop(1, shade(c1, -0.22)); spec *= 0.18; tx = 'noise'; break;
      case 'holo': g = x.createLinearGradient(-w / 2, cy - h / 2, w / 2, cy + h / 2); var sh = (t * 0.15) % 1; ['#FFD6F2', '#D6E4FF', '#D6FFF2', '#FFF4D6', '#F2D6FF'].forEach(function (c, i) { g.addColorStop(((i / 4) + sh) % 1, mix(c, c1, 0.25)); }); spec *= 1.2; rim = 0.7; break;
      case 'paper': g = c1; spec = 0; tx = 'paper'; olw = 5.5; break;
      case 'cel': g = c1; spec = 0.9; olw = 7; break;
      default: g.addColorStop(0, shade(c1, 0.4)); g.addColorStop(1, c1);
    }
    x.save();
    if (mat === 'glow') { x.shadowColor = P.glow || c1; x.shadowBlur = 26; }
    x.globalAlpha *= alpha;
    x.fillStyle = g; x.fill();
    x.restore();
    // 材質細節，全部剪在身體裡
    x.save(); x.clip();
    if (mat === 'cel') { ell(x, w * 0.12, cy + h * 0.2, w * 0.62, h * 0.55, 0); x.fillStyle = rgba(shade(c1, -0.22), 0.9); x.fill(); }
    if (mat === 'iridcrystal' || mat === 'ice') {   // 切面
      x.globalAlpha = mat === 'ice' ? 0.22 : 0.18;
      for (var i = 0; i < 7; i++) { var a = i * 0.9 + 0.3; x.beginPath(); x.moveTo(Math.cos(a) * w * 0.1, cy + Math.sin(a) * h * 0.1); x.lineTo(Math.cos(a + 0.5) * w * 0.7, cy + Math.sin(a + 0.5) * h * 0.7); x.lineTo(Math.cos(a + 1.1) * w * 0.7, cy + Math.sin(a + 1.1) * h * 0.7); x.closePath(); x.fillStyle = i % 2 ? '#FFFFFF' : (P.accent || '#B49CFF'); x.fill(); }
      x.globalAlpha = 1;
    }
    if (mat === 'candy') { x.globalAlpha = 0.18; x.strokeStyle = '#FFFFFF'; x.lineWidth = w * 0.06; for (var j = -4; j <= 4; j++) { x.beginPath(); x.moveTo(j * w * 0.16 - w, cy - h); x.lineTo(j * w * 0.16 + w, cy + h); x.stroke(); } x.globalAlpha = 1; }
    if (mat === 'velvet') { var vb = x.createLinearGradient(-w / 2, cy - h / 2, w / 2, cy + h / 2); vb.addColorStop(0.35, rgba('#FFFFFF', 0)); vb.addColorStop(0.48, rgba('#FFFFFF', 0.14)); vb.addColorStop(0.6, rgba('#FFFFFF', 0)); x.fillStyle = vb; x.fillRect(-w, cy - h, w * 2, h * 2); }
    if (mat === 'pearl' || mat === 'holo') { var pg = x.createLinearGradient(-w / 2, cy, w / 2, cy - h / 2); pg.addColorStop(0, rgba('#FFC8E8', 0.18)); pg.addColorStop(0.5, rgba('#C8F0FF', 0.18)); pg.addColorStop(1, rgba('#FFF2C8', 0.18)); x.fillStyle = pg; x.fillRect(-w, cy - h, w * 2, h * 2); }
    if (tx) { x.globalAlpha = tx === 'stars' ? 0.9 : 0.6; x.fillStyle = x.createPattern(tex(tx), 'repeat'); var off = tx === 'stars' ? (t * 6) % 128 : 0; x.translate(off, 0); x.fillRect(-w - 128, cy - h, w * 2 + 256, h * 2); x.translate(-off, 0); x.globalAlpha = 1; }
    // 底部暗、邊緣反光
    var sg = x.createLinearGradient(0, cy, 0, 0); sg.addColorStop(0, rgba('#000', 0)); sg.addColorStop(1, rgba(shade(c2, -0.5), mat === 'starry' || lum(c1) < 0.3 ? 0.35 : 0.16)); x.fillStyle = sg; x.fillRect(-w, cy, w * 2, h);
    if (rim > 0) { x.lineWidth = w * 0.05; x.strokeStyle = rgba('#FFFFFF', rim * 0.45); x.translate(-w * 0.012, -h * 0.012); x.stroke(); x.translate(w * 0.012, h * 0.012); }
    x.restore();
    // 高光
    if (spec > 0.05) {
      x.save(); x.clip();
      var hl = x.createRadialGradient(-w * 0.22, cy - h * 0.3, 0, -w * 0.22, cy - h * 0.3, w * 0.28);
      hl.addColorStop(0, rgba('#FFFFFF', clamp(0.55 * spec, 0, 0.95))); hl.addColorStop(1, rgba('#FFFFFF', 0));
      x.fillStyle = hl; x.fillRect(-w, cy - h, w * 2, h * 2);
      if (mat !== 'cottoncandy' && mat !== 'plush' && mat !== 'clay') { ell(x, -w * 0.24, cy - h * 0.3, w * 0.07, h * 0.04, -0.6); x.fillStyle = rgba('#FFFFFF', clamp(0.7 * spec, 0, 0.95)); x.fill(); }
      x.restore();
    }
    // 外框
    if (!opt.noLine && olw > 0) { x.save(); x.lineWidth = olw; x.strokeStyle = rgba(outline, mat === 'liquidglass' || mat === 'jelly' || mat === 'ice' ? 0.45 : 0.9); x.lineJoin = 'round'; x.stroke(); x.restore(); }
  }
  // 小部件（耳朵、手、尾巴）的簡單上色：漸層＋外框
  function part(x, c, P, mat, opt) {
    opt = opt || {};
    var b = x.__bb || [-20, -20, 20, 20];
    var g = x.createLinearGradient(b[0], b[1], b[2], b[3]);
    g.addColorStop(0, shade(c, 0.35)); g.addColorStop(1, shade(c, mat === 'velvet' || mat === 'starry' ? -0.25 : -0.12));
    x.save();
    if (mat === 'jelly' || mat === 'liquidglass' || mat === 'ice' || mat === 'frosted') x.globalAlpha *= mat === 'liquidglass' ? 0.6 : 0.82;
    x.fillStyle = mat === 'paper' || mat === 'cel' ? c : g; x.fill();
    x.restore();
    if (opt.line !== false) { x.lineWidth = opt.lw || 4.5; x.strokeStyle = rgba(P.line, 0.88); x.lineJoin = 'round'; x.stroke(); }
  }

  // ---------------------------------------------------------------- 預設姿勢
  var POSE0 = { x: 0, y: 0, sx: 1, sy: 1, rot: 0, lookX: 0, lookY: 0, eyes: 'open', blink: 0, mouth: 'smile', mouthOpen: 0, blush: 0.6, earL: 0, earR: 0, tail: 0, wing: 0, pawL: 'rest', pawR: 'rest', feet: 0, brow: 0, tears: 0, sweat: 0, shadow: 1, glow: 0, alpha: 1, facing: 1 };

  // ---------------------------------------------------------------- 主畫法
  // spec：{ sp, form, pal(玩家覆寫), mat, gloss(0~1), stage }
  function resolve(spec) {
    var S = SPECIES[spec.sp] || SPECIES.mimi, f = FORM_BY[spec.form] || FORMS[spec.sp || 'mimi'][0];
    var P = Object.assign({}, S.pal, f.pal || {}, spec.pal || {});
    var parts = Object.assign({}, f.parts || {});
    var mat = spec.mat || f.mat || S.mat;
    var st = f.stage, scale = st <= 1 ? 0.78 : st === 2 ? 0.86 : st === 3 ? 0.93 : 1;
    var LK = spec.look && window.PetLook ? window.PetLook : null;   // 自訂捏人（os/pet-look.js）：大小跟著捏好的身高
    if (LK) scale = LK.scaleOf(spec.look);
    return { S: S, f: f, P: P, parts: parts, mat: mat, scale: scale, gloss: spec.gloss == null ? 0.55 : spec.gloss, sp: spec.sp || 'mimi', look: LK ? spec.look : null };
  }
  function draw(x, spec, pose, t, opt) {
    opt = opt || {};
    if (spec && spec.look && window.PetLook) return window.PetLook.draw(x, spec, pose, t, opt);   // 自訂捏人：改畫 Q 版小人，姿勢照用
    var R = resolve(spec), P = R.P, pa = R.parts, mat = R.mat, sp = R.sp;
    pose = Object.assign({}, POSE0, pose || {});
    var W = 292 * R.scale, H = 250 * R.scale;
    var floatY = pa.float ? -18 - Math.sin(t * 2) * 8 : 0;
    x.save();
    x.translate(256, 448);
    x.globalAlpha *= pose.alpha;
    // 影子
    if (pose.shadow > 0 && !opt.noShadow) {
      var lift = clamp(-(pose.y + floatY) / 120, 0, 0.8);
      x.save(); ell(x, pose.x * 0.6, 2, W * 0.42 * (1 - lift * 0.4), 14 * (1 - lift * 0.4), 0); x.fillStyle = rgba('#140C24', 0.18 * pose.shadow * (1 - lift * 0.6)); x.fill(); x.restore();
    }
    x.translate(pose.x, pose.y + floatY);
    if (pose.facing < 0) x.scale(-1, 1);
    x.rotate(pose.rot * RAD);
    x.scale(pose.sx, pose.sy);
    var ctx = { x: x, P: P, pa: pa, mat: mat, W: W, H: H, t: t, pose: pose, sp: sp, R: R, gloss: R.gloss };
    // 光暈
    if (pose.glow > 0 || pa.aura) { x.save(); var ag = x.createRadialGradient(0, -H / 2, H * 0.2, 0, -H / 2, H * 0.95); ag.addColorStop(0, rgba(P.glow, 0.35 * Math.max(pose.glow, pa.aura ? 0.7 : 0))); ag.addColorStop(1, rgba(P.glow, 0)); x.fillStyle = ag; x.fillRect(-W, -H * 1.6, W * 2, H * 2); x.restore(); }
    // 後面的部件
    if (pa.ring) ringBack(ctx);
    if (pa.halo) halo(ctx);
    wings(ctx, 'back');
    tail(ctx);
    if (sp === 'mimi') ears(ctx, 'back');
    if (pa.cape) cape(ctx);
    if (opt.under) { x.save(); opt.under(x, ctx); x.restore(); }
    // 身體
    bodyPath(x, W, H, pa.float ? 1.05 : 1.18);
    paint(x, mat, P, W, H, t, R.gloss);
    bellyAndMarks(ctx);
    feet(ctx);
    // 臉
    face(ctx);
    // 前面的部件
    if (sp === 'noir') ears(ctx, 'front');
    if (sp === 'lumi') horns(ctx);
    if (sp === 'mimi') ears(ctx, 'front');
    accessories(ctx);
    if (opt.held) { x.save(); opt.held(x, ctx); x.restore(); }
    paws(ctx);
    if (opt.over) { x.save(); opt.over(x, ctx); x.restore(); }
    if (pa.ring) ringFront(ctx);
    x.restore();
  }

  // ---------------------------------------------------------------- 臉
  function face(c) {
    var x = c.x, W = c.W, H = c.H, P = c.P, p = c.pose;
    var ex = W * 0.2, ey = -H * 0.46, er = W * 0.088, lx = p.lookX * er * 0.35, ly = p.lookY * er * 0.3;
    var open = clamp(1 - p.blink, 0, 1);
    function eye(side) {
      var cx = side * ex + lx * 0.4, cy = ey + ly * 0.3;
      var kind = p.eyes;
      if (side < 0 && kind === 'wink') kind = 'open';
      if (side > 0 && kind === 'wink') kind = 'closed';
      x.save();
      if (kind === 'open' || kind === 'wide' || kind === 'sleepy' || kind === 'sad' || kind === 'angry' || kind === 'star' || kind === 'heart' || kind === 'teary') {
        var ry = er * (kind === 'wide' ? 1.25 : 1.12) * (kind === 'sleepy' ? 0.55 : 1) * Math.max(0.08, open), rx = er * (kind === 'wide' ? 1.02 : 0.92);
        if (kind === 'heart') { heartPath(x, cx, cy, er * 1.1); x.fillStyle = P.accent || '#FF6F9F'; x.fill(); x.restore(); return; }
        if (kind === 'star') { starPath(x, cx, cy, er * 1.15, er * 0.5, 5); x.fillStyle = '#FFD34D'; x.fill(); x.lineWidth = 3; x.strokeStyle = rgba(P.line, 0.6); x.stroke(); x.restore(); return; }
        ell(x, cx, cy, rx, ry, 0); x.fillStyle = P.eye; x.fill();
        if (open > 0.35) {
          x.save(); ell(x, cx, cy, rx, ry, 0); x.clip();
          var ig = x.createRadialGradient(cx + lx, cy + ly + ry * 0.35, 0, cx + lx, cy + ly + ry * 0.2, rx * 1.1);
          ig.addColorStop(0, shade(P.iris, 0.35)); ig.addColorStop(0.55, rgba(P.iris, 0.9)); ig.addColorStop(1, rgba(P.iris, 0));
          ell(x, cx + lx, cy + ly + ry * 0.28, rx * 0.86, ry * 0.68, 0); x.fillStyle = ig; x.fill();
          if (c.pa.eyeGlow) { x.shadowColor = P.iris; x.shadowBlur = 12; ell(x, cx + lx, cy + ly + ry * 0.2, rx * 0.35, ry * 0.5, 0); x.fillStyle = rgba(P.iris, 0.9); x.fill(); x.shadowBlur = 0; }
          if (c.sp === 'noir' && !c.pa.ghost) { ell(x, cx + lx, cy + ly + ry * 0.12, rx * 0.16, ry * 0.62, 0); x.fillStyle = P.eye; x.fill(); }
          // 兩個高光
          ell(x, cx - rx * 0.32 + lx * 0.3, cy - ry * 0.4, rx * 0.36, ry * 0.3, -0.3); x.fillStyle = 'rgba(255,255,255,.95)'; x.fill();
          ell(x, cx + rx * 0.34 + lx * 0.3, cy + ry * 0.38, rx * 0.15, ry * 0.12, 0); x.fillStyle = 'rgba(255,255,255,.8)'; x.fill();
          x.restore();
        }
        if (kind === 'sleepy' || kind === 'sad' || kind === 'angry') {   // 眼皮
          x.lineWidth = 5; x.strokeStyle = P.eye; x.lineCap = 'round'; x.beginPath();
          var tilt = kind === 'angry' ? side * 0.35 : kind === 'sad' ? -side * 0.3 : 0;
          x.moveTo(cx - rx * 1.05, cy - ry * 0.9 + rx * tilt); x.lineTo(cx + rx * 1.05, cy - ry * 0.9 - rx * tilt); x.stroke();
        }
        if (kind === 'teary') { ell(x, cx, cy + ry * 0.95, rx * 0.95, ry * 0.32, 0); x.fillStyle = 'rgba(160,220,255,.75)'; x.fill(); }
      } else if (kind === 'closed' || kind === 'happy' || kind === 'sleep') {
        x.lineWidth = 6; x.lineCap = 'round'; x.strokeStyle = P.eye; x.beginPath();
        if (kind === 'happy') x.arc(cx, cy + er * 0.45, er * 0.75, Math.PI * 1.15, Math.PI * 1.85);
        else x.arc(cx, cy - er * 0.15, er * 0.72, Math.PI * 0.15, Math.PI * 0.85);
        x.stroke();
        if (kind === 'sleep') { x.lineWidth = 3.5; x.beginPath(); x.moveTo(cx - er * 0.6, cy + er * 0.2); x.lineTo(cx - er * 0.85, cy + er * 0.42); x.stroke(); }
      } else if (kind === 'spiral') {
        x.lineWidth = 4.5; x.strokeStyle = P.eye; x.beginPath();
        for (var a = 0; a < 12; a += 0.3) { var r = er * 0.08 * a; x.lineTo(cx + Math.cos(a + c.t * 6) * r, cy + Math.sin(a + c.t * 6) * r); }
        x.stroke();
      } else if (kind === 'dot') { ell(x, cx, cy, er * 0.3, er * 0.36, 0); x.fillStyle = P.eye; x.fill(); }
      else if (kind === 'line') { x.lineWidth = 6; x.lineCap = 'round'; x.strokeStyle = P.eye; x.beginPath(); x.moveTo(cx - er * 0.7, cy); x.lineTo(cx + er * 0.7, cy); x.stroke(); }
      else if (kind === 'x') { x.lineWidth = 5; x.lineCap = 'round'; x.strokeStyle = P.eye; x.beginPath(); x.moveTo(cx - er * 0.5, cy - er * 0.5); x.lineTo(cx + er * 0.5, cy + er * 0.5); x.moveTo(cx + er * 0.5, cy - er * 0.5); x.lineTo(cx - er * 0.5, cy + er * 0.5); x.stroke(); }
      else if (kind === 'focus') { x.lineWidth = 6; x.lineCap = 'round'; x.strokeStyle = P.eye; x.beginPath(); x.moveTo(cx - side * er * 0.7, cy - er * 0.45); x.lineTo(cx + side * er * 0.2, cy); x.lineTo(cx - side * er * 0.7, cy + er * 0.45); x.stroke(); }
      x.restore();
    }
    eye(-1); eye(1);
    // 眉毛（生氣／擔心）
    if (p.brow) { x.save(); x.lineWidth = 5; x.lineCap = 'round'; x.strokeStyle = rgba(P.line, 0.85); [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(s * ex - er * 0.8, ey - er * 1.65 + s * p.brow * er * 0.4); x.lineTo(s * ex + er * 0.8, ey - er * 1.65 - s * p.brow * er * 0.4); x.stroke(); }); x.restore(); }
    // 腮紅
    if (p.blush > 0) { x.save(); [-1, 1].forEach(function (s) { var bg = x.createRadialGradient(s * W * 0.31, ey + er * 1.45, 0, s * W * 0.31, ey + er * 1.45, er * 1.25); bg.addColorStop(0, rgba(P.blush, 0.55 * p.blush)); bg.addColorStop(1, rgba(P.blush, 0)); x.fillStyle = bg; x.fillRect(s * W * 0.31 - er * 1.3, ey + er * 0.2, er * 2.6, er * 2.5); }); x.restore(); }
    // 嘴
    mouth(c, 0 + lx * 0.3, ey + er * 1.55);
    // 汗、眼淚
    if (p.sweat > 0) { x.save(); x.globalAlpha *= p.sweat; dropPath(x, W * 0.38, -H * 0.72, 11); x.fillStyle = '#9ED8FF'; x.fill(); x.lineWidth = 3; x.strokeStyle = 'rgba(60,120,180,.6)'; x.stroke(); x.restore(); }
    if (p.tears > 0) { x.save(); x.globalAlpha *= p.tears; [-1, 1].forEach(function (s) { var yy = ey + er * 1.2 + ((c.t * 60) % 40); dropPath(x, s * (ex + er * 0.3), yy, 8); x.fillStyle = 'rgba(140,210,255,.9)'; x.fill(); }); x.restore(); }
  }
  function mouth(c, mx, my) {
    var x = c.x, p = c.pose, P = c.P, s = c.W * 0.045, kind = p.mouth, o = clamp(p.mouthOpen, 0, 1);
    x.save(); x.lineWidth = 4.5; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = P.eye;
    if (kind === 'smile' || kind === 'cat') {
      x.beginPath(); x.moveTo(mx - s * 1.5, my - s * 0.2); x.quadraticCurveTo(mx - s * 0.75, my + s * 0.9, mx, my); x.quadraticCurveTo(mx + s * 0.75, my + s * 0.9, mx + s * 1.5, my - s * 0.2); x.stroke();
      if (o > 0.05) { x.beginPath(); x.moveTo(mx - s * 0.9, my + s * 0.25); x.quadraticCurveTo(mx, my + s * (0.5 + o * 2.2), mx + s * 0.9, my + s * 0.25); x.closePath(); x.fillStyle = '#B8405E'; x.fill(); }
    } else if (kind === 'open' || kind === 'laugh') {
      x.beginPath(); x.moveTo(mx - s * 1.3, my); x.quadraticCurveTo(mx, my + s * (1.2 + o * 1.6), mx + s * 1.3, my); x.closePath(); x.fillStyle = '#9C2F4D'; x.fill(); x.stroke();
      x.save(); x.clip(); ell(x, mx, my + s * (1 + o * 1.4), s * 0.8, s * 0.6, 0); x.fillStyle = '#FF7F9A'; x.fill(); x.restore();
    } else if (kind === 'o') { ell(x, mx, my + s * 0.4, s * (0.5 + o * 0.3), s * (0.6 + o * 0.6), 0); x.fillStyle = '#9C2F4D'; x.fill(); x.stroke(); }
    else if (kind === 'yawn') { ell(x, mx, my + s * 0.6, s * 0.9, s * (0.8 + o * 1.3), 0); x.fillStyle = '#9C2F4D'; x.fill(); x.stroke(); }
    else if (kind === 'flat') { x.beginPath(); x.moveTo(mx - s * 0.9, my + s * 0.3); x.lineTo(mx + s * 0.9, my + s * 0.3); x.stroke(); }
    else if (kind === 'pout') { x.beginPath(); x.moveTo(mx - s * 0.9, my + s * 0.7); x.quadraticCurveTo(mx, my - s * 0.1, mx + s * 0.9, my + s * 0.7); x.stroke(); }
    else if (kind === 'wavy') { x.beginPath(); for (var i = 0; i <= 8; i++) { var xx = mx - s * 1.2 + i * s * 0.3; x.lineTo(xx, my + s * 0.3 + (i % 2 ? s * 0.25 : -s * 0.05)); } x.stroke(); }
    else if (kind === 'tongue') { x.beginPath(); x.moveTo(mx - s * 1.2, my); x.quadraticCurveTo(mx, my + s * 0.8, mx + s * 1.2, my); x.stroke(); ell(x, mx + s * 0.3, my + s * 0.9, s * 0.45, s * 0.6, 0); x.fillStyle = '#FF7F9A'; x.fill(); x.lineWidth = 3; x.stroke(); }
    else if (kind === 'chew') { var ph = Math.sin(c.t * 14); x.beginPath(); x.moveTo(mx - s, my + s * 0.2); x.quadraticCurveTo(mx, my + s * (0.6 + ph * 0.5), mx + s, my + s * 0.2); x.stroke(); }
    else if (kind === 'grin') { x.beginPath(); x.moveTo(mx - s * 1.5, my); x.quadraticCurveTo(mx, my + s * 1.6, mx + s * 1.5, my); x.closePath(); x.fillStyle = '#FFFFFF'; x.fill(); x.stroke(); }
    else if (kind === 'frown') { x.beginPath(); x.moveTo(mx - s * 1.1, my + s * 0.8); x.quadraticCurveTo(mx, my - s * 0.2, mx + s * 1.1, my + s * 0.8); x.stroke(); }
    else if (kind === 'kiss') { x.beginPath(); x.arc(mx, my + s * 0.2, s * 0.35, -1.6, 1.6); x.stroke(); x.beginPath(); x.arc(mx, my + s * 0.9, s * 0.35, -1.6, 1.6); x.stroke(); }
    x.restore();
  }

  // ---------------------------------------------------------------- 耳朵（棉花兔垂耳、貓耳）
  function ears(c, layer) {
    var x = c.x, W = c.W, H = c.H, P = c.P, p = c.pose, k = c.pa.ears, mat = c.mat === 'cel' || c.mat === 'paper' ? c.mat : (c.mat === 'velvet' || c.mat === 'starry' ? 'velvet' : 'plush');
    if (!k) return;
    if (c.sp === 'mimi') {
      var long = k === 'lopLong' || k === 'petal' || k === 'cloud' || k === 'ice' || k === 'led' ? 1.15 : k === 'stub' ? 0.45 : 1;
      [-1, 1].forEach(function (s) {
        var ang = (s < 0 ? p.earL : p.earR) * RAD, swing = Math.sin(c.t * 2.2 + s) * 3 * RAD;
        x.save();
        var stub = k === 'stub';
        x.translate(s * W * (stub ? 0.22 : 0.35), -H * (stub ? 0.92 : 0.84));
        x.rotate(stub ? s * (Math.PI + 0.32 + ang) + swing : -s * (0.4 + ang) + swing);
        var L = H * (stub ? 0.3 : 0.56 * long), ew = W * (stub ? 0.12 : 0.15);
        if (layer === 'back' && k !== 'stub') { x.restore(); return; }
        // 垂耳：從頭頂往兩側垂下
        x.beginPath();
        x.moveTo(-ew * 0.6, 0);
        x.bezierCurveTo(-ew * 1.3 + s * ew * 0.2, L * 0.35, -ew * 0.9, L * 0.9, s * ew * 0.25, L);
        x.bezierCurveTo(ew * 0.9, L * 0.92, ew * 1.2, L * 0.3, ew * 0.6, 0);
        x.closePath();
        x.__bb = [-ew, 0, ew, L];
        var ec = k === 'led' ? '#DCE3EE' : P.ear;
        if (k === 'petal') ec = mix(P.ear, P.earIn, 0.35);
        part(x, ec, P, k === 'ice' ? 'ice' : mat);
        // 耳朵內側（果凍般半透明）
        x.save(); x.beginPath(); x.moveTo(-ew * 0.25, L * 0.12); x.bezierCurveTo(-ew * 0.75, L * 0.4, -ew * 0.45, L * 0.82, s * ew * 0.2, L * 0.86); x.bezierCurveTo(ew * 0.5, L * 0.8, ew * 0.6, L * 0.35, ew * 0.25, L * 0.12); x.closePath();
        var ig = x.createLinearGradient(0, 0, 0, L); ig.addColorStop(0, rgba(P.earIn, 0.55)); ig.addColorStop(1, rgba(shade(P.earIn, 0.25), 0.9)); x.fillStyle = ig; x.fill();
        ell(x, -ew * 0.12, L * 0.45, ew * 0.14, L * 0.16, 0.1); x.fillStyle = 'rgba(255,255,255,.55)'; x.fill();
        x.restore();
        if (k === 'led') { for (var i = 0; i < 3; i++) { ell(x, 0, L * (0.3 + i * 0.2), ew * 0.18, ew * 0.18, 0); x.fillStyle = rgba(P.accent, 0.5 + 0.5 * Math.abs(Math.sin(c.t * 4 + i))); x.fill(); } }
        if (k === 'cloud') { [0.3, 0.6, 0.88].forEach(function (q, i) { ell(x, s * ew * (i % 2 ? 0.5 : -0.4), L * q, ew * 0.55, ew * 0.5, 0); x.fillStyle = 'rgba(255,255,255,.7)'; x.fill(); }); }
        if (k === 'petal') { x.beginPath(); x.moveTo(0, L * 0.15); x.lineTo(s * ew * 0.1, L * 0.85); x.lineWidth = 3; x.strokeStyle = rgba(P.accent, 0.5); x.stroke(); }
        if (k === 'ice') { x.save(); x.globalAlpha = 0.5; x.strokeStyle = '#FFFFFF'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(-ew * 0.3, L * 0.2); x.lineTo(ew * 0.2, L * 0.5); x.lineTo(-ew * 0.1, L * 0.75); x.stroke(); x.restore(); }
        x.restore();
      });
      return;
    }
    if (c.sp === 'noir') {
      var big = k === 'catStub' ? 0.55 : 1;
      [-1, 1].forEach(function (s) {
        var ang = (s < 0 ? p.earL : p.earR) * RAD, tw = Math.max(0, Math.sin(c.t * 9 + s * 2)) > 0.97 ? 8 * RAD : 0;
        x.save();
        x.translate(s * W * 0.25, -H * 0.86);
        x.rotate(s * (0.32 + ang + tw));
        var eh = H * 0.36 * big, ew = W * 0.18 * big;
        x.beginPath(); x.moveTo(-ew, eh * 0.35); x.quadraticCurveTo(-ew * 0.55, -eh * 0.65, 0, -eh); x.quadraticCurveTo(ew * 0.55, -eh * 0.65, ew, eh * 0.35); x.closePath();
        x.__bb = [-ew, -eh, ew, eh * 0.4];
        part(x, k === 'cyber' ? '#2A2E48' : P.ear, P, mat);
        x.beginPath(); x.moveTo(-ew * 0.55, eh * 0.2); x.quadraticCurveTo(-ew * 0.3, -eh * 0.45, 0, -eh * 0.7); x.quadraticCurveTo(ew * 0.3, -eh * 0.45, ew * 0.55, eh * 0.2); x.closePath();
        x.fillStyle = k === 'cyber' ? rgba(P.earIn, 0.6 + 0.4 * Math.abs(Math.sin(c.t * 3))) : rgba(P.earIn, 0.85); x.fill();
        x.restore();
      });
    }
  }
  // ---------------------------------------------------------------- 龍角
  function horns(c) {
    var x = c.x, W = c.W, H = c.H, P = c.P, k = c.pa.horns;
    if (!k) return;
    [-1, 1].forEach(function (s) {
      x.save(); x.translate(s * W * 0.2, -H * 0.9); x.rotate(s * 0.3);
      var hh = k === 'nub' ? H * 0.1 : k === 'small' ? H * 0.16 : k === 'crown' ? H * 0.3 : H * 0.24, hw = W * (k === 'nub' ? 0.06 : 0.075);
      x.beginPath();
      if (k === 'antler') { x.moveTo(-hw * 0.5, 4); x.lineTo(-hw * 0.3, -hh); x.lineTo(hw * 0.2, -hh * 0.55); x.lineTo(hw * 0.9, -hh * 0.75); x.lineTo(hw * 0.5, -hh * 0.35); x.lineTo(hw * 0.5, 4); }
      else if (k === 'bolt') { x.moveTo(-hw, 4); x.lineTo(-hw * 0.2, -hh * 0.5); x.lineTo(-hw * 0.7, -hh * 0.45); x.lineTo(hw * 0.4, -hh); x.lineTo(0, -hh * 0.4); x.lineTo(hw * 0.6, -hh * 0.42); x.lineTo(hw, 4); }
      else { x.moveTo(-hw, 4); x.lineTo(-hw * 0.35, -hh * 0.7); x.lineTo(0, -hh); x.lineTo(hw * 0.35, -hh * 0.7); x.lineTo(hw, 4); }
      x.closePath();
      var hc = k === 'amethyst' ? '#B88CFF' : k === 'jade' ? '#7ED6A2' : k === 'candy' ? '#FFC0E3' : k === 'mech' ? '#C9D3E3' : k === 'bolt' ? '#FFE070' : mix(P.earIn, '#FFFFFF', 0.25);
      var g = x.createLinearGradient(-hw, -hh, hw, 0); g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, hc); g.addColorStop(1, shade(hc, -0.25));
      x.save(); x.globalAlpha *= 0.92; x.fillStyle = g; x.fill(); x.restore();
      x.lineWidth = 3.5; x.strokeStyle = rgba(P.line, 0.8); x.lineJoin = 'round'; x.stroke();
      // 切面反光
      x.beginPath(); x.moveTo(-hw * 0.2, 0); x.lineTo(0, -hh * 0.85); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.75)'; x.stroke();
      if (k === 'candy') { x.save(); x.clip(); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 4; for (var i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-hw, -i * hh * 0.25); x.lineTo(hw, -i * hh * 0.25 - hh * 0.15); x.stroke(); } x.restore(); }
      x.restore();
    });
    if (c.pa.whiskers) { [-1, 1].forEach(function (s) { x.save(); x.lineWidth = 3.5; x.strokeStyle = rgba(P.accent, 0.85); x.beginPath(); x.moveTo(s * W * 0.32, -H * 0.36); x.bezierCurveTo(s * W * 0.55, -H * 0.4, s * W * 0.62, -H * 0.2 + Math.sin(c.t * 2) * 6, s * W * 0.72, -H * 0.28); x.stroke(); x.restore(); }); }
  }
  // ---------------------------------------------------------------- 翅膀
  function wings(c, layer) {
    var x = c.x, W = c.W, H = c.H, P = c.P, k = c.pa.wings, p = c.pose;
    if (!k || layer !== 'back') return;
    var flap = Math.sin(p.wing * TAU) * 0.35 + 0.1;
    var layers = k === 'crystal3' || k === 'feather3' ? 3 : 1;
    for (var li = layers - 1; li >= 0; li--) {
      [-1, 1].forEach(function (s) {
        x.save(); x.translate(s * W * 0.32, -H * 0.62); x.rotate(s * (-0.25 - flap - li * 0.18));
        var ww = W * (k === 'tiny' ? 0.28 : 0.48) * (1 - li * 0.12), wh = H * (k === 'tiny' ? 0.22 : 0.36) * (1 - li * 0.1);
        x.beginPath();
        if (k === 'feather3' || k === 'cloud') { x.moveTo(0, 0); x.bezierCurveTo(s * ww * 0.4, -wh * 1.1, s * ww * 1.1, -wh * 0.9, s * ww, -wh * 0.2); for (var f = 0; f < 4; f++) { var q = f / 3; x.quadraticCurveTo(s * ww * (1 - q * 0.3), wh * (0.1 + q * 0.12), s * ww * (0.75 - q * 0.25), wh * (0.05 + q * 0.18)); } x.closePath(); }
        else if (k === 'leaf') { x.moveTo(0, 0); x.bezierCurveTo(s * ww * 0.3, -wh, s * ww * 1.1, -wh * 0.6, s * ww, wh * 0.1); x.bezierCurveTo(s * ww * 0.6, wh * 0.5, s * ww * 0.2, wh * 0.3, 0, 0); }
        else { x.moveTo(0, 0); x.lineTo(s * ww * 0.35, -wh); x.lineTo(s * ww, -wh * 0.55); x.lineTo(s * ww * 0.82, wh * 0.05); x.lineTo(s * ww * 0.55, wh * 0.28); x.lineTo(s * ww * 0.3, wh * 0.12); x.closePath(); }
        var base = k === 'holo' ? '#B9F4FF' : k === 'leaf' ? '#9BD77C' : k === 'snow' ? '#E8F7FF' : k === 'fin' ? '#8FD8FF' : k === 'cloud' || k === 'feather3' ? '#FFFFFF' : mix(P.earIn, '#FFFFFF', 0.4);
        var g = x.createLinearGradient(0, -wh, s * ww, wh); g.addColorStop(0, rgba('#FFFFFF', 0.9)); g.addColorStop(0.5, rgba(base, 0.7)); g.addColorStop(1, rgba(k === 'holo' || k === 'iris' ? '#FFB3F0' : P.accent, 0.55));
        x.fillStyle = g; x.fill(); x.lineWidth = 3; x.strokeStyle = rgba(P.line, 0.55); x.stroke();
        if (k === 'crystal' || k === 'crystal3' || k === 'snow' || k === 'fin') { x.beginPath(); x.moveTo(0, 0); x.lineTo(s * ww * 0.35, -wh); x.moveTo(0, 0); x.lineTo(s * ww, -wh * 0.55); x.moveTo(0, 0); x.lineTo(s * ww * 0.82, wh * 0.05); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.7)'; x.stroke(); }
        x.restore();
      });
    }
  }
  // ---------------------------------------------------------------- 尾巴
  function tail(c) {
    var x = c.x, W = c.W, H = c.H, P = c.P, k = c.pa.tail, p = c.pose, t = c.t;
    if (!k) return;
    var wag = Math.sin(t * 3) * 10 + p.tail;
    x.save();
    if (c.sp === 'mimi') {
      x.translate(W * 0.42, -H * 0.18); x.rotate(wag * RAD * 0.3);
      if (k === 'cloud') { [[0, 0, 26], [22, -10, 20], [18, 14, 18]].forEach(function (q) { ell(x, q[0], q[1], q[2], q[2] * 0.9, 0); x.fillStyle = '#FFFFFF'; x.fill(); x.lineWidth = 3.5; x.strokeStyle = rgba(P.line, 0.5); x.stroke(); }); }
      else if (k === 'note') { x.lineWidth = 6; x.strokeStyle = P.accent; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(30, -10, 34, -42); x.stroke(); ell(x, 26, -40, 13, 10, -0.4); x.fillStyle = P.accent; x.fill(); }
      else { ell(x, 6, 0, 30, 27, 0); var g = x.createRadialGradient(-4, -8, 2, 6, 0, 32); g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, k === 'cream' ? '#FFE7CF' : k === 'jelly' ? rgba(P.body, 0.8) : k === 'moss' ? '#CFE7A8' : P.tail); x.fillStyle = g; x.fill(); x.lineWidth = 4; x.strokeStyle = rgba(P.line, 0.55); x.stroke(); }
    } else if (c.sp === 'noir') {
      x.translate(W * 0.38, -H * 0.16);
      var n = k === 'nine' ? 5 : 1;
      for (var i = 0; i < n; i++) {
        x.save(); x.rotate((wag * 0.6 + (i - (n - 1) / 2) * 16) * RAD);
        var L = k === 'stub' ? 30 : k === 'short' ? 60 : 110;
        x.lineCap = 'round'; x.lineWidth = k === 'stub' ? 24 : 20;
        x.strokeStyle = k === 'wisp' ? rgba(P.body, 0.6) : k === 'brush' ? '#2A2A2A' : P.tail;
        x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.45, 10, L * 0.65, -L * 0.6, L * 0.4, -L * 0.95); x.stroke();
        x.lineWidth = 3.5; x.strokeStyle = rgba(P.line, 0.6); x.stroke();
        if (k === 'star' || k === 'nine' || k === 'aurora' || k === 'neon') { x.save(); x.translate(L * 0.4, -L * 0.98); x.rotate(t); starPath(x, 0, 0, 17, 7, 5); x.shadowColor = P.glow; x.shadowBlur = 16; x.fillStyle = k === 'neon' ? '#4FF3FF' : '#FFE38A'; x.fill(); x.restore(); }
        if (k === 'wave') { x.save(); x.strokeStyle = P.accent; x.lineWidth = 3; for (var j = 1; j < 4; j++) { x.beginPath(); x.arc(L * 0.4, -L * 0.95, 8 + j * 9 + ((t * 30) % 9), -0.6, 0.6); x.stroke(); } x.restore(); }
        if (k === 'smoke') { for (var m = 0; m < 4; m++) { var ph = (t * 0.5 + m * 0.25) % 1; ell(x, L * 0.4 + Math.sin(ph * 6 + m) * 10, -L * 0.95 - ph * 50, 10 + ph * 14, 9 + ph * 12, 0); x.fillStyle = rgba(P.accent, 0.35 * (1 - ph)); x.fill(); } }
        x.restore();
      }
    } else {
      x.translate(W * 0.4, -H * 0.12); x.rotate((wag * 0.4 - 10) * RAD);
      var L2 = k === 'stub' ? 40 : k === 'short' ? 64 : 92;
      x.beginPath(); x.moveTo(-6, -22); x.quadraticCurveTo(L2 * 0.6, -26, L2, -L2 * 0.32); x.quadraticCurveTo(L2 * 0.55, 6, -6, 20); x.closePath();
      x.__bb = [0, -30, L2, 10]; part(x, P.tail || P.body, P, c.mat === 'starry' ? 'velvet' : 'plush');
      if (k === 'spike' || k === 'mech' || k === 'whisker') { for (var q = 0; q < 3; q++) { x.save(); x.translate(L2 * (0.3 + q * 0.22), -14 - q * 6); x.beginPath(); x.moveTo(-6, 4); x.lineTo(0, -14 + q * 2); x.lineTo(6, 4); x.closePath(); x.fillStyle = mix(P.earIn, '#FFFFFF', 0.3); x.fill(); x.lineWidth = 2.5; x.strokeStyle = rgba(P.line, 0.7); x.stroke(); x.restore(); } }
      if (k === 'flame') { x.save(); x.translate(L2, -L2 * 0.32); var fl = 1 + Math.sin(t * 12) * 0.15; x.scale(fl, fl); x.beginPath(); x.moveTo(0, 8); x.quadraticCurveTo(-14, -8, 2, -30); x.quadraticCurveTo(14, -8, 0, 8); x.fillStyle = '#FFB13D'; x.fill(); x.beginPath(); x.moveTo(0, 4); x.quadraticCurveTo(-6, -6, 1, -18); x.quadraticCurveTo(7, -6, 0, 4); x.fillStyle = '#FFF0A0'; x.fill(); x.restore(); }
      if (k === 'fin') { x.save(); x.translate(L2, -L2 * 0.32); x.beginPath(); x.moveTo(0, 0); x.lineTo(22, -18); x.lineTo(20, 14); x.closePath(); x.fillStyle = rgba(P.accent, 0.6); x.fill(); x.restore(); }
      if (k === 'bolt') { x.save(); x.translate(L2, -L2 * 0.32); x.beginPath(); x.moveTo(0, -18); x.lineTo(-8, 2); x.lineTo(2, 2); x.lineTo(-4, 20); x.lineTo(12, -4); x.lineTo(2, -4); x.closePath(); x.fillStyle = '#FFD23F'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = rgba(P.line, 0.8); x.stroke(); x.restore(); }
      if (k === 'vine') { x.save(); x.translate(L2, -L2 * 0.32); ell(x, 6, -4, 12, 7, -0.6); x.fillStyle = '#7FC35A'; x.fill(); x.restore(); }
      if (k === 'cloud') { ell(x, L2, -L2 * 0.32, 18, 15, 0); x.fillStyle = '#FFFFFF'; x.fill(); }
    }
    x.restore();
  }
  // ---------------------------------------------------------------- 肚子、花紋、鱗片
  function bellyAndMarks(c) {
    var x = c.x, W = c.W, H = c.H, P = c.P, pa = c.pa, t = c.t;
    x.save(); bodyPath(x, W, H, pa.float ? 1.05 : 1.18); x.clip();
    // 肚子
    ell(x, 0, -H * 0.2, W * 0.3, H * 0.24, 0); var bg = x.createRadialGradient(0, -H * 0.26, 4, 0, -H * 0.2, W * 0.32); bg.addColorStop(0, rgba(P.body2, 0.9)); bg.addColorStop(1, rgba(P.body2, 0)); x.fillStyle = bg; x.fill();
    if (pa.marks) {   // 魔法紋路／燈條
      x.save(); x.lineWidth = pa.marks === 2 ? 4 : 3; x.strokeStyle = rgba(P.accent, 0.55 + 0.25 * Math.sin(t * 2)); x.shadowColor = P.glow; x.shadowBlur = 10;
      [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(s * W * 0.44, -H * 0.5); x.quadraticCurveTo(s * W * 0.3, -H * 0.42, s * W * 0.36, -H * 0.28); x.moveTo(s * W * 0.42, -H * 0.6); x.lineTo(s * W * 0.33, -H * 0.62); x.stroke(); });
      x.restore();
    }
    if (pa.scales) { x.save(); x.globalAlpha = 0.35; for (var i = 0; i < 9; i++) { var sx = ((i * 37) % 9 - 4) * W * 0.09, sy = -H * (0.15 + ((i * 53) % 7) * 0.09); x.beginPath(); x.moveTo(sx, sy - 8); x.lineTo(sx + 6, sy); x.lineTo(sx, sy + 8); x.lineTo(sx - 6, sy); x.closePath(); x.fillStyle = pa.scales === 2 ? ['#FFB3D9', '#B3E5FF', '#FFE7A3', '#C9B3FF'][i % 4] : '#FFFFFF'; x.fill(); } x.restore(); }
    if (pa.pattern === 'stars') { x.save(); for (var j = 0; j < 6; j++) { starPath(x, ((j * 41) % 7 - 3) * W * 0.12, -H * (0.2 + ((j * 29) % 5) * 0.13), 8, 3.5, 5); x.fillStyle = rgba(j % 2 ? '#FFD46B' : '#FFFFFF', 0.75); x.fill(); } x.restore(); }
    if (pa.pattern === 'nebula' || pa.pattern === 'galaxy') { x.save(); x.globalCompositeOperation = 'lighter'; for (var n = 0; n < 3; n++) { var a = t * 0.3 + n * 2.1; var gx = Math.cos(a) * W * 0.2, gy = -H * 0.5 + Math.sin(a) * H * 0.18; var ng = x.createRadialGradient(gx, gy, 0, gx, gy, W * 0.3); ng.addColorStop(0, rgba(['#7F6BFF', '#FF6BC8', '#6BE8FF'][n], 0.35)); ng.addColorStop(1, rgba('#000', 0)); x.fillStyle = ng; x.fillRect(-W, -H * 1.2, W * 2, H * 1.4); } x.restore(); }
    if (pa.ink) { x.save(); x.globalAlpha = 0.35; for (var k2 = 0; k2 < 4; k2++) { ell(x, ((k2 * 29) % 5 - 2) * W * 0.15, -H * (0.25 + k2 * 0.15), W * (0.08 + (k2 % 2) * 0.05), H * 0.05, 0.4); x.fillStyle = '#1B1B1B'; x.fill(); } x.restore(); }
    if (pa.jelly) { x.save(); for (var b = 0; b < 4; b++) { var ph = (t * 0.3 + b * 0.27) % 1; ell(x, ((b * 37) % 5 - 2) * W * 0.1, -H * (0.1 + ph * 0.8), 6 + b, 6 + b, 0); x.fillStyle = 'rgba(255,255,255,.45)'; x.fill(); } x.restore(); }
    if (pa.ghost) { x.save(); var gg = x.createLinearGradient(0, -H, 0, 0); gg.addColorStop(0.6, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(255,255,255,.55)'); x.fillStyle = gg; x.fillRect(-W, -H, W * 2, H); x.restore(); }
    x.restore();
    if (pa.fluff) { x.save(); x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 4; x.lineCap = 'round'; [-0.05, 0.05, 0.13].forEach(function (q) { x.beginPath(); x.moveTo(q * W, -H * 0.99); x.quadraticCurveTo(q * W + 6, -H * 1.06, q * W + 14, -H * 1.02); x.stroke(); }); x.restore(); }
  }
  function feet(c) {
    var x = c.x, W = c.W, P = c.P, p = c.pose;
    if (c.pa.float || c.pa.ghost) return;
    [-1, 1].forEach(function (s) {
      var lift = Math.max(0, Math.sin(p.feet * TAU + (s > 0 ? Math.PI : 0))) * 12;
      ell(x, s * W * 0.2, -10 - lift, W * 0.13, 15, 0);
      x.__bb = [s * W * 0.2 - 30, -25, s * W * 0.2 + 30, 5];
      part(x, P.paw, P, c.mat === 'velvet' || c.mat === 'starry' ? 'velvet' : 'plush', { lw: 4 });
      if (c.R.S === SPECIES.mimi || c.sp === 'noir') { [-1, 0, 1].forEach(function (q) { ell(x, s * W * 0.2 + q * 9, -12 - lift, 3.2, 3, 0); x.fillStyle = rgba(P.earIn, 0.75); x.fill(); }); }
    });
  }
  // 手：rest、wave、up、clap、hold、type、cover、point、hug、salute、chin、rub、fist
  function paws(c) {
    var x = c.x, W = c.W, H = c.H, P = c.P, p = c.pose, t = c.t;
    [-1, 1].forEach(function (s) {
      var k = s < 0 ? p.pawL : p.pawR, px = s * W * 0.33, py = -H * 0.28, r = W * 0.085;
      if (k === 'none') return;
      if (k === 'wave') { px = s * W * 0.5; py = -H * 0.62 + Math.sin(t * 10) * 10; }
      else if (k === 'up') { px = s * W * 0.46; py = -H * 0.95; }
      else if (k === 'clap') { var cl = Math.abs(Math.sin(t * 8)); px = s * W * (0.08 + cl * 0.14); py = -H * 0.42; }
      else if (k === 'hold') { px = s * W * 0.2; py = -H * 0.25; }
      else if (k === 'type') { px = s * W * 0.24; py = -H * 0.18 + (Math.sin(t * 16 + (s > 0 ? 1.6 : 0)) > 0 ? -6 : 0); }
      else if (k === 'cover') { px = s * W * 0.2; py = -H * 0.46; }
      else if (k === 'point') { px = s * W * 0.56; py = -H * 0.5; }
      else if (k === 'hug') { px = s * W * 0.12; py = -H * 0.3; }
      else if (k === 'salute') { px = s * W * 0.33; py = -H * 0.78; }
      else if (k === 'chin') { px = s * W * 0.12; py = -H * 0.3; }
      else if (k === 'rub') { px = s * W * 0.22 + Math.sin(t * 10) * 5; py = -H * 0.5; }
      else if (k === 'fist') { px = s * W * 0.4; py = -H * 0.5 + Math.sin(t * 7) * 6; }
      else if (k === 'side') { px = s * W * 0.5; py = -H * 0.32; }
      else if (k === 'heart') { px = s * W * 0.1; py = -H * 0.95; }
      else if (k === 'swing') { px = s * W * 0.42; py = -H * 0.3 + Math.sin(t * 9 + (s > 0 ? Math.PI : 0)) * 14; }
      else if (k && typeof k === 'object') { px = k.x; py = k.y; }
      ell(x, px, py, r, r * 0.86, 0);
      x.__bb = [px - r, py - r, px + r, py + r];
      part(x, P.paw, P, c.mat === 'velvet' || c.mat === 'starry' ? 'velvet' : 'plush', { lw: 4 });
      if (c.sp === 'mimi' || c.sp === 'noir') { ell(x, px, py + r * 0.15, r * 0.4, r * 0.3, 0); x.fillStyle = rgba(P.earIn, 0.7); x.fill(); }
    });
  }
  // ---------------------------------------------------------------- 配件
  function accessories(c) {
    var x = c.x, W = c.W, H = c.H, P = c.P, pa = c.pa, t = c.t;
    if (pa.crown) crown(c, pa.crown);
    if (pa.collar === 'lace') { x.save(); x.translate(0, -H * 0.2); for (var i = -3; i <= 3; i++) { ell(x, i * W * 0.07, 0, W * 0.05, W * 0.035, 0); x.fillStyle = '#F4E9F0'; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(60,30,50,.5)'; x.stroke(); } ell(x, 0, 6, 10, 10, 0); x.fillStyle = '#C2416B'; x.fill(); x.restore(); }
    if (pa.visor) { x.save(); x.beginPath(); x.moveTo(-W * 0.34, -H * 0.56); x.quadraticCurveTo(0, -H * 0.66, W * 0.34, -H * 0.56); x.lineTo(W * 0.32, -H * 0.4); x.quadraticCurveTo(0, -H * 0.48, -W * 0.32, -H * 0.4); x.closePath(); x.fillStyle = rgba(P.accent, 0.25); x.fill(); x.lineWidth = 3; x.strokeStyle = rgba(P.accent, 0.9); x.shadowColor = P.glow; x.shadowBlur = 10; x.stroke(); x.restore(); }
    if (pa.phones) phones(c);
    if (pa.hat === 'witch') { x.save(); x.translate(W * 0.04, -H * 0.94); x.rotate(-0.12); x.beginPath(); x.moveTo(-W * 0.34, 0); x.quadraticCurveTo(0, -12, W * 0.34, 0); x.quadraticCurveTo(0, 12, -W * 0.34, 0); x.fillStyle = '#2C2140'; x.fill(); x.beginPath(); x.moveTo(-W * 0.18, -4); x.quadraticCurveTo(-W * 0.02, -H * 0.5, W * 0.2, -H * 0.62); x.quadraticCurveTo(W * 0.06, -H * 0.3, W * 0.18, -4); x.closePath(); x.fillStyle = '#3A2B56'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#140E22'; x.stroke(); x.fillStyle = P.accent; x.fillRect(-W * 0.18, -16, W * 0.36, 10); starPath(x, W * 0.02, -11, 9, 4, 5); x.fillStyle = '#FFE38A'; x.fill(); x.restore(); }
    if (pa.wand) { x.save(); x.translate(W * 0.55, -H * 0.4); x.rotate(-0.5 + Math.sin(t * 3) * 0.2); x.fillStyle = '#5A3E2B'; x.fillRect(-3, 0, 6, 60); starPath(x, 0, -6, 16, 7, 5); x.shadowColor = '#FFE38A'; x.shadowBlur = 14; x.fillStyle = '#FFE38A'; x.fill(); x.restore(); }
    if (pa.cape) { /* 後面畫過了，這裡畫領結 */ x.save(); x.translate(0, -H * 0.24); ell(x, 0, 0, 12, 10, 0); x.fillStyle = P.accent; x.fill(); x.restore(); }
    if (pa.book) { x.save(); x.translate(-W * 0.5, -H * 0.62 + Math.sin(t * 2) * 6); x.rotate(-0.2); x.fillStyle = '#6B3B2A'; x.fillRect(-28, -20, 56, 40); x.fillStyle = '#F7EED8'; x.fillRect(-24, -16, 48, 32); x.strokeStyle = '#C9A36B'; x.lineWidth = 2; x.strokeRect(-24, -16, 48, 32); x.beginPath(); x.moveTo(0, -16); x.lineTo(0, 16); x.stroke(); x.restore(); }
  }
  function crown(c, k) {
    var x = c.x, W = c.W, H = c.H, P = c.P, t = c.t;
    x.save(); x.translate(0, -H * 0.98);
    var items = k === 'sakura' ? 5 : k === 'leaves' ? 6 : k === 'rose' ? 3 : k === 'strawberry' ? 2 : 5;
    for (var i = 0; i < items; i++) {
      var a = (i - (items - 1) / 2) * (k === 'rose' || k === 'strawberry' ? 0.42 : 0.28), r = W * 0.3;
      var px = Math.sin(a) * r, py = -Math.cos(a) * r * 0.25 + r * 0.25;
      x.save(); x.translate(px, py); x.rotate(a);
      if (k === 'sakura' || k === 'lily') { for (var j = 0; j < 5; j++) { x.save(); x.rotate(j * TAU / 5 + t * 0.2); ell(x, 0, -9, 6.5, 10, 0); x.fillStyle = k === 'lily' ? '#FFFDF2' : '#FFC4DA'; x.fill(); x.lineWidth = 2; x.strokeStyle = k === 'lily' ? 'rgba(200,170,80,.6)' : 'rgba(220,90,140,.55)'; x.stroke(); x.restore(); } ell(x, 0, 0, 4.5, 4.5, 0); x.fillStyle = k === 'lily' ? '#F4C84A' : '#FF7FA8'; x.fill(); }
      else if (k === 'leaves') { ell(x, 0, -6, 7, 13, 0); x.fillStyle = i % 2 ? '#8FCB6A' : '#6FB25A'; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(40,90,30,.6)'; x.stroke(); if (i === 2) { ell(x, 0, -18, 6, 6, 0); x.fillStyle = '#FFE38A'; x.fill(); } }
      else if (k === 'rose') { for (var q = 0; q < 3; q++) { ell(x, 0, 0, 15 - q * 4, 13 - q * 4, q); x.fillStyle = ['#8F1F45', '#C2416B', '#E8678E'][q]; x.fill(); } }
      else if (k === 'strawberry') { x.beginPath(); x.moveTo(0, 14); x.quadraticCurveTo(-15, 0, -10, -10); x.quadraticCurveTo(0, -16, 10, -10); x.quadraticCurveTo(15, 0, 0, 14); x.fillStyle = '#F0546E'; x.fill(); x.fillStyle = '#FFE38A'; [[-4, -2], [4, 0], [0, 6]].forEach(function (s2) { ell(x, s2[0], s2[1], 1.6, 2.2, 0); x.fill(); }); ell(x, 0, -12, 9, 4, 0); x.fillStyle = '#6FB25A'; x.fill(); }
      x.restore();
    }
    x.restore();
  }
  function phones(c) {
    var x = c.x, W = c.W, H = c.H, P = c.P;
    x.save(); x.lineWidth = 10; x.strokeStyle = '#3A3F52'; x.lineCap = 'round'; x.beginPath(); x.arc(0, -H * 0.62, W * 0.44, Math.PI * 1.08, Math.PI * 1.92); x.stroke();
    [-1, 1].forEach(function (s) { x.save(); x.translate(s * W * 0.44, -H * 0.58); ell(x, 0, 0, 20, 26, 0); x.fillStyle = P.accent; x.fill(); x.lineWidth = 4; x.strokeStyle = '#2A2E3E'; x.stroke(); ell(x, s * -2, 0, 10, 14, 0); x.fillStyle = 'rgba(255,255,255,.35)'; x.fill(); x.restore(); });
    x.restore();
  }
  function halo(c) { var x = c.x, H = c.H, t = c.t; x.save(); x.translate(0, -H * 1.18 + Math.sin(t * 2) * 4); ell(x, 0, 0, 46, 12, 0); x.lineWidth = 7; x.strokeStyle = 'rgba(255,230,150,.95)'; x.shadowColor = '#FFE38A'; x.shadowBlur = 18; x.stroke(); x.restore(); }
  function ringBack(c) { var x = c.x, W = c.W, H = c.H, P = c.P, t = c.t; x.save(); x.translate(0, -H * 0.5); x.rotate(-0.25); x.beginPath(); x.ellipse(0, 0, W * 0.78, H * 0.2, 0, Math.PI, TAU); x.lineWidth = 6; x.strokeStyle = rgba(P.accent, 0.8); x.shadowColor = P.glow; x.shadowBlur = 14; x.stroke(); x.restore(); }
  function ringFront(c) { var x = c.x, W = c.W, H = c.H, P = c.P; x.save(); x.translate(0, -H * 0.5); x.rotate(-0.25); x.beginPath(); x.ellipse(0, 0, W * 0.78, H * 0.2, 0, 0, Math.PI); x.lineWidth = 6; x.strokeStyle = rgba(P.accent, 0.95); x.shadowColor = P.glow; x.shadowBlur = 14; x.stroke(); x.restore(); }
  function cape(c) { var x = c.x, W = c.W, H = c.H, P = c.P, t = c.t; x.save(); x.beginPath(); x.moveTo(-W * 0.3, -H * 0.3); x.quadraticCurveTo(-W * 0.62, -H * 0.05 + Math.sin(t * 2) * 6, -W * 0.5, 0); x.lineTo(W * 0.5, 0); x.quadraticCurveTo(W * 0.62, -H * 0.05 - Math.sin(t * 2) * 6, W * 0.3, -H * 0.3); x.closePath(); x.fillStyle = '#5B2340'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#2A0F1E'; x.stroke(); x.restore(); }

  // ---------------------------------------------------------------- 小形狀
  function starPath(x, cx, cy, ro, ri, n) { x.beginPath(); for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + Math.PI * i / n, r = i % 2 ? ri : ro; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); }
  function heartPath(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy + s * 0.85); x.bezierCurveTo(cx - s * 1.3, cy + s * 0.05, cx - s * 0.95, cy - s * 0.95, cx, cy - s * 0.3); x.bezierCurveTo(cx + s * 0.95, cy - s * 0.95, cx + s * 1.3, cy + s * 0.05, cx, cy + s * 0.85); x.closePath(); }
  function dropPath(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy - s * 1.4); x.bezierCurveTo(cx + s, cy - s * 0.2, cx + s, cy + s, cx, cy + s); x.bezierCurveTo(cx - s, cy + s, cx - s, cy - s * 0.2, cx, cy - s * 1.4); x.closePath(); }

  // ---------------------------------------------------------------- 蛋
  // egg：{ sp, color, pattern: none|dots|stripes|stars|hearts|zigzag, gloss: matte|satin|glossy|pearl }；crack 0~1、glow 0~1、wobble（角度）
  function drawEgg(x, egg, st, t) {
    st = st || {};
    var c1 = egg.color || (egg.sp === 'noir' ? '#3D3566' : egg.sp === 'lumi' ? '#BFF3EC' : '#FFE3EE');
    x.save(); x.translate(256, 448);
    ell(x, 0, 2, 110, 14, 0); x.fillStyle = 'rgba(20,12,36,.2)'; x.fill();
    x.rotate((st.wobble || 0) * RAD);
    var w = 190, h = 240;
    function eggPath() { x.beginPath(); x.moveTo(0, -h); x.bezierCurveTo(w * 0.62, -h, w * 0.56, -h * 0.25, w * 0.5, -h * 0.35); x.bezierCurveTo(w * 0.56, -h * 0.05, w * 0.4, 0, 0, 0); x.bezierCurveTo(-w * 0.4, 0, -w * 0.56, -h * 0.05, -w * 0.5, -h * 0.35); x.bezierCurveTo(-w * 0.56, -h * 0.25, -w * 0.62, -h, 0, -h); x.closePath(); }
    // 正規化：更圓滑的蛋形
    function egg2() { x.beginPath(); x.moveTo(0, -h); x.bezierCurveTo(w * 0.55, -h, w * 0.5, -h * 0.02, 0, 0); x.bezierCurveTo(-w * 0.5, -h * 0.02, -w * 0.55, -h, 0, -h); x.closePath(); }
    egg2();
    var g = x.createRadialGradient(-w * 0.12, -h * 0.66, 10, 0, -h * 0.45, h * 0.62);
    g.addColorStop(0, shade(c1, egg.gloss === 'matte' ? 0.15 : 0.55)); g.addColorStop(0.6, c1); g.addColorStop(1, shade(c1, -0.22));
    x.fillStyle = g; x.fill();
    x.save(); x.clip();
    var pc = egg.pcolor || (lum(c1) > 0.5 ? shade(c1, -0.25) : shade(c1, 0.45));
    x.fillStyle = pc; x.strokeStyle = pc;
    if (egg.pattern === 'dots') { for (var i = 0; i < 18; i++) { ell(x, ((i * 47) % 9 - 4) * 22, -((i * 31) % 11) * 22 - 14, 9 + (i % 3) * 3, 9 + (i % 3) * 3, 0); x.fill(); } }
    else if (egg.pattern === 'stripes') { x.lineWidth = 16; for (var j = 0; j < 5; j++) { x.beginPath(); x.moveTo(-w, -h * (0.2 + j * 0.16)); x.quadraticCurveTo(0, -h * (0.15 + j * 0.16), w, -h * (0.2 + j * 0.16)); x.stroke(); } }
    else if (egg.pattern === 'stars') { for (var k = 0; k < 12; k++) { starPath(x, ((k * 53) % 9 - 4) * 22, -((k * 37) % 11) * 21 - 16, 12, 5, 5); x.fill(); } }
    else if (egg.pattern === 'hearts') { for (var m = 0; m < 10; m++) { heartPath(x, ((m * 59) % 9 - 4) * 22, -((m * 41) % 11) * 21 - 18, 11); x.fill(); } }
    else if (egg.pattern === 'zigzag') { x.lineWidth = 9; x.beginPath(); for (var z = 0; z <= 16; z++) x.lineTo(-w * 0.6 + z * w * 0.075, -h * 0.5 + (z % 2 ? 14 : -14)); x.stroke(); }
    else if (egg.pattern === 'crystal') { x.globalAlpha = 0.35; for (var q = 0; q < 6; q++) { x.beginPath(); x.moveTo(0, -h * 0.5); x.lineTo(Math.cos(q) * w, -h * 0.5 + Math.sin(q) * h); x.lineTo(Math.cos(q + 0.6) * w, -h * 0.5 + Math.sin(q + 0.6) * h); x.closePath(); x.fillStyle = q % 2 ? '#FFFFFF' : pc; x.fill(); } x.globalAlpha = 1; }
    // 光澤
    if (egg.gloss === 'pearl') { var pg = x.createLinearGradient(-w, -h, w, 0); pg.addColorStop(0, 'rgba(255,200,235,.3)'); pg.addColorStop(0.5, 'rgba(200,240,255,.3)'); pg.addColorStop(1, 'rgba(255,240,200,.3)'); x.fillStyle = pg; x.fillRect(-w, -h, w * 2, h); }
    // 內部透光
    if (st.glow > 0) { var lg = x.createRadialGradient(0, -h * 0.45, 0, 0, -h * 0.45, h * 0.6); lg.addColorStop(0, 'rgba(255,250,220,' + (0.85 * st.glow) + ')'); lg.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = lg; x.fillRect(-w, -h, w * 2, h); }
    x.restore();
    if (egg.gloss !== 'matte') { ell(x, -w * 0.18, -h * 0.72, w * 0.08, h * 0.12, -0.35); x.fillStyle = 'rgba(255,255,255,' + (egg.gloss === 'glossy' ? 0.85 : 0.55) + ')'; x.fill(); }
    egg2(); x.lineWidth = 5; x.strokeStyle = 'rgba(40,24,60,.55)'; x.stroke();
    // 裂紋
    if (st.crack > 0) {
      x.save(); x.lineWidth = 5; x.lineJoin = 'round'; x.strokeStyle = 'rgba(60,30,50,.85)';
      var pts = [[-w * 0.46, -h * 0.5], [-w * 0.3, -h * 0.56], [-w * 0.18, -h * 0.47], [-w * 0.04, -h * 0.58], [w * 0.1, -h * 0.46], [w * 0.24, -h * 0.57], [w * 0.36, -h * 0.47], [w * 0.47, -h * 0.53]];
      var n = Math.max(2, Math.round(pts.length * clamp(st.crack, 0, 1)));
      x.beginPath(); for (var p2 = 0; p2 < n; p2++) x.lineTo(pts[p2][0], pts[p2][1]); x.stroke();
      if (st.glow > 0.2) { x.lineWidth = 3; x.strokeStyle = 'rgba(255,248,210,' + st.glow + ')'; x.shadowColor = '#FFF3C2'; x.shadowBlur = 16; x.stroke(); }
      if (st.crack > 0.6) { x.lineWidth = 4; x.strokeStyle = 'rgba(60,30,50,.8)'; x.beginPath(); x.moveTo(-w * 0.18, -h * 0.47); x.lineTo(-w * 0.22, -h * 0.36); x.moveTo(w * 0.24, -h * 0.57); x.lineTo(w * 0.28, -h * 0.68); x.stroke(); }
      x.restore();
    }
    x.restore();
  }

  window.PetRig = {
    SPECIES: SPECIES, FORMS: FORMS, FORM_BY: FORM_BY, MATS: MATS, MAT_N: MAT_N, POSE0: POSE0,
    resolve: resolve, draw: draw, drawEgg: drawEgg,
    util: { clamp: clamp, lerp: lerp, mix: mix, shade: shade, rgba: rgba, lum: lum, star: starPath, heart: heartPath, drop: dropPath, ell: ell }
  };
})();
