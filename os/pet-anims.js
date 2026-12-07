/* 桌寵動畫庫：300 種（12 類共享 × 20 ＝ 240，加上三個種族各 20 種專屬）。
   每一種都是「身體動作＋表情＋手＋道具＋場景＋粒子＋頭上符號」的組合，由 frame(id, t, 角色) 算出這一格的姿勢。
   PetAnims.list：全部清單；PetAnims.forSp(sp)：這個種族能用的（共享＋專屬，260 種）；PetAnims.draw(ctx, spec, id, t, opt)：畫一格。 */
(function () {
  'use strict';
  if (window.PetAnims || !window.PetRig) return;
  var RIG = window.PetRig, PROPS = window.PetProps, TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sm(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function tri(p) { p = ((p % 1) + 1) % 1; return p < 0.5 ? p * 2 : 2 - p * 2; }
  function hop(p, h) { p = ((p % 1) + 1) % 1; return p < 0.55 ? -h * Math.sin(p / 0.55 * Math.PI) : 0; }

  var CATS = [[1, '基礎待機'], [2, '情緒表情'], [3, '移動'], [4, '互動'], [5, '生活'], [6, '飲食'], [7, '工作學習'], [8, '運動'], [9, '娛樂'], [10, '季節節日'], [11, 'App 連動'], [12, '特殊'], [13, 'MIMI 專屬'], [14, 'NOIR 專屬'], [15, 'LUMI 專屬']];

  // ---------------------------------------------------------------- 身體動作
  function body(b, t, o) {
    var r = { x: 0, y: 0, sx: 1, sy: 1, rot: 0, feet: 0, facing: 1, alpha: 1 }, s = Math.sin, c = Math.cos;
    var br = s(t * TAU / 2.6);
    switch (b) {
      case 'still': break;
      case 'breathe': r.sy = 1 + br * 0.018; r.sx = 1 - br * 0.01; break;
      case 'deep': var d = s(t * TAU / 4); r.sy = 1 + d * 0.05; r.sx = 1 - d * 0.03; break;
      case 'bob': r.y = -Math.abs(s(t * 3)) * 8; break;
      case 'bounce': var p = (t * 1.6) % 1; r.y = hop(p, 26); r.sy = p > 0.55 && p < 0.7 ? 0.9 : 1.02; r.sx = 2 - r.sy; break;
      case 'hop': var p2 = (t * 1.1) % 1; r.y = hop(p2, 46); if (p2 > 0.55 && p2 < 0.68) { r.sy = 0.86; r.sx = 1.12; } break;
      case 'jump': var p3 = (t * 0.8) % 1; r.y = hop(p3, 110); if (p3 < 0.08 || (p3 > 0.55 && p3 < 0.66)) { r.sy = 0.82; r.sx = 1.15; } else if (p3 < 0.55) { r.sy = 1.08; r.sx = 0.94; } break;
      case 'hops': var p4 = (t * 2.4) % 1; r.y = hop(p4, 30); r.x = s(t * 1.2) * 30; break;
      case 'sway': r.rot = s(t * 1.8) * 5; break;
      case 'tilt': r.rot = 12 + s(t * 2) * 2; break;
      case 'tiltBack': r.rot = -4; r.sy = 1.03; break;
      case 'lean': r.rot = 6; r.sy = 0.97; break;
      case 'shake': r.x = s(t * 40) * 4; break;
      case 'tremble': r.x = s(t * 55) * 2.5; r.sy = 0.97; break;
      case 'wiggle': r.rot = s(t * 9) * 7; r.sx = 1 + s(t * 18) * 0.03; break;
      case 'turn': var tp = (t * 0.5) % 1; r.facing = tp < 0.5 ? 1 : -1; r.sx = Math.max(0.15, Math.abs(c(tp * TAU))); break;
      case 'float': r.y = -26 - s(t * 2) * 10; break;
      case 'walk': r.y = -Math.abs(s(t * 6)) * 6; r.rot = s(t * 6) * 3; r.feet = t * 1.9; r.x = s(t * 0.7) * 40; r.facing = c(t * 0.7) >= 0 ? 1 : -1; break;
      case 'jog': r.y = -Math.abs(s(t * 9)) * 12; r.rot = 5; r.feet = t * 2.8; break;
      case 'run': r.y = -Math.abs(s(t * 13)) * 14; r.rot = 9; r.feet = t * 4.2; r.x = s(t * 26) * 2; break;
      case 'roll': r.rot = (t * 300) % 360; r.y = -10; break;
      case 'flip': var fp = (t * 0.7) % 1; r.y = hop(fp, 120); r.rot = fp < 0.55 ? fp / 0.55 * 360 : 0; break;
      case 'crawl': r.sy = 0.84; r.sx = 1.1; r.x = s(t * 1.5) * 30; r.feet = t * 1.5; r.rot = s(t * 6) * 2; break;
      case 'side': r.x = s(t * 2.2) * 44; r.y = -Math.abs(s(t * 4.4)) * 8; r.feet = t * 2.2; break;
      case 'back': r.x = -s(t * 0.8) * 40; r.y = -Math.abs(s(t * 6)) * 5; r.feet = t * 1.9; r.facing = -1; break;
      case 'spin': r.rot = (t * 360) % 360; break;
      case 'tiptoe': r.sy = 1.06; r.sx = 0.96; r.y = -10 - Math.abs(s(t * 5)) * 6; r.x = s(t * 0.8) * 30; r.feet = t * 2.5; break;
      case 'skip': var sk = (t * 1.6) % 1; r.y = hop(sk, 40); r.x = s(t * 0.8) * 40; r.rot = s(t * 3.2) * 6; r.feet = t * 3; break;
      case 'tumble': var tu = (t * 0.45) % 1; if (tu < 0.3) { r.rot = tu / 0.3 * 80; r.x = tu * 60; } else if (tu < 0.6) { r.rot = 80; r.x = 18; } else { r.rot = 80 * (1 - sm((tu - 0.6) / 0.3)); r.x = 18 * (1 - sm((tu - 0.6) / 0.3)); } break;
      case 'brake': var bp = (t * 0.6) % 1; r.x = bp < 0.5 ? -60 + bp * 120 : 0; r.rot = bp < 0.5 ? 8 : -12 * (1 - sm((bp - 0.5) * 4)); r.sx = bp > 0.5 && bp < 0.6 ? 1.12 : 1; break;
      case 'circle': r.x = s(t * 2) * 50; r.y = -Math.abs(c(t * 2)) * 6 - 4; r.facing = c(t * 2) > 0 ? 1 : -1; r.feet = t * 3; break;
      case 'dance': r.rot = s(t * 5) * 10; r.x = s(t * 2.5) * 16; r.y = -Math.abs(s(t * 5)) * 14; r.feet = t * 2.5; break;
      case 'nod': r.rot = 0; r.y = Math.max(0, s(t * 6)) * 6; r.sy = 1 - Math.max(0, s(t * 6)) * 0.04; break;
      case 'no': r.rot = s(t * 10) * 7; break;
      case 'bow': var bw = sm(tri(t * 0.4)); r.rot = 0; r.sy = 1 - bw * 0.12; r.y = bw * 8; break;
      case 'stretch': var st = sm(tri(t * 0.35)); r.sy = 1 + st * 0.12; r.sx = 1 - st * 0.08; break;
      case 'stretchSide': r.rot = s(t * 1.2) * 14; r.sy = 1.05; break;
      case 'squat': var sq = sm(tri(t * 0.8)); r.sy = 1 - sq * 0.16; r.sx = 1 + sq * 0.1; break;
      case 'squish': r.sy = 1 - Math.abs(s(t * 5)) * 0.08; r.sx = 1 + Math.abs(s(t * 5)) * 0.06; break;
      case 'lie': r.sy = 0.84; r.sx = 1.12; r.y = 2; break;
      case 'yawn': var yw = sm(tri(t * 0.3)); r.sy = 1 + yw * 0.06; r.rot = -yw * 4; break;
      case 'stomp': var sp = (t * 3) % 1; r.y = sp < 0.3 ? -12 * s(sp / 0.3 * Math.PI) : 0; r.sy = sp > 0.3 && sp < 0.4 ? 0.92 : 1; break;
      case 'puff': r.sx = 1.08 + s(t * 3) * 0.01; r.sy = 1.04; break;
      case 'jumpSmall': var js = (t * 0.7) % 1; r.y = js < 0.2 ? -30 * s(js / 0.2 * Math.PI) : 0; break;
      case 'proud': r.rot = -6; r.sy = 1.05; r.y = -4; break;
      case 'sigh': var sg = sm(tri(t * 0.4)); r.sy = 1 - sg * 0.07; r.y = sg * 4; break;
      case 'dizzy': r.rot = s(t * 3) * 10; r.x = s(t * 1.5) * 12; break;
      case 'nuzzle': r.rot = s(t * 4) * 9; r.x = s(t * 4) * 6; break;
      case 'poked': var pk = (t * 0.8) % 1; r.sx = pk < 0.15 ? 0.9 : 1; r.sy = pk < 0.15 ? 1.1 : 1; r.y = pk < 0.25 ? -20 * s(pk / 0.25 * Math.PI) : 0; break;
      case 'giggle': r.rot = s(t * 14) * 5; r.y = -Math.abs(s(t * 7)) * 6; break;
      case 'hiccup': var hc = (t * 0.7) % 1; r.y = hc < 0.1 ? -18 : 0; r.sy = hc < 0.1 ? 1.06 : 1; break;
      case 'wake': var wk = clamp((t % 4) / 2, 0, 1); r.sy = 0.86 + wk * 0.14; r.sx = 1.1 - wk * 0.1; break;
      case 'eat': r.sy = 1 + s(t * 10) * 0.015; break;
      case 'gulp': r.sy = 1 + s(t * 18) * 0.03; r.rot = s(t * 9) * 3; break;
      case 'pushup': var pu = (t * 1.2) % 1; r.sy = 0.8 + tri(pu) * 0.15; r.sx = 1.16 - tri(pu) * 0.08; r.rot = 0; break;
      case 'situp': var su = (t * 1) % 1; r.rot = -40 + tri(su) * 40; r.sy = 0.92; break;
      case 'rope': var rp = (t * 3) % 1; r.y = hop(rp, 22); break;
      case 'yoga': r.rot = s(t * 0.6) * 18; r.sy = 1.04; break;
      case 'swim': r.y = -s(t * 2) * 6; r.rot = s(t * 2) * 5; break;
      case 'box': r.x = s(t * 8) * 8; r.rot = s(t * 8) * 4; r.y = -Math.abs(s(t * 4)) * 6; break;
      case 'swing': var sw = s(t * 2); r.x = sw * 40; r.rot = -sw * 16; r.y = -60 - Math.abs(sw) * 14; break;
      case 'shrink': var sh = 0.55 + 0.45 * (0.5 + 0.5 * c(t * 1.6)); r.sx = sh; r.sy = sh; break;
      case 'grow': var gr = 1 + 0.25 * (0.5 - 0.5 * c(t * 1.6)); r.sx = gr; r.sy = gr; break;
      case 'vanish': r.alpha = 0.25 + 0.75 * (0.5 + 0.5 * c(t * 1.4)); break;
      case 'teleport': var tp2 = (t * 0.6) % 1; r.alpha = tp2 < 0.4 ? 1 - tp2 * 2.5 : tp2 < 0.5 ? 0 : clamp((tp2 - 0.5) * 3, 0, 1); r.x = tp2 < 0.45 ? 0 : 40; break;
      case 'fly': r.y = -50 - s(t * 3) * 14; r.rot = s(t * 1.5) * 6; break;
      case 'hover': r.y = -36 - s(t * 4) * 6; break;
      case 'chase': r.rot = (t * 240) % 360; r.y = -6; break;
      case 'loaf': r.sy = 0.86; r.sx = 1.08; r.y = 2; break;
      case 'arch': var ar = sm(tri(t * 0.5)); r.sy = 1 + ar * 0.1; r.sx = 1 - ar * 0.06; r.y = -ar * 10; break;
      case 'knead': r.y = Math.abs(s(t * 6)) * 3; r.sy = 1 - Math.abs(s(t * 6)) * 0.03; break;
      case 'pounce': var po = (t * 0.7) % 1; r.y = po < 0.4 ? 0 : hop((po - 0.4) / 0.6, 80); r.x = po < 0.4 ? -po * 20 : -8 + (po - 0.4) * 110; r.sy = po < 0.4 ? 0.9 : 1; break;
      default: r.sy = 1 + br * 0.018;
    }
    return r;
  }

  // ---------------------------------------------------------------- 清單：[名稱, 類別, 定義]
  // 定義的鍵：b 身體 e 眼睛 lk 視線 m 嘴 mo 嘴巴張開（數字或 talk／chew／yawn） pl／pr 左右手 h 手上道具 hk 道具種類 s 背景 sf 前景
  //   fx 粒子 n 粒子數 em 頭上符號 bl 腮紅 sw 汗 te 眼淚 br 眉毛 gl 光暈 ear 耳朵 tl 尾巴 wg 翅膀 q 進度 clone 分身 hat 帽子 k App 連動用的名字
  var L = [];
  function A(n, c, d, sp) { d = d || {}; d.n = n; d.c = c; if (sp) d.sp = sp; L.push(d); }
  // 01 基礎待機
  A('自然呼吸', 1, { b: 'breathe' }); A('自然眨眼', 1, { b: 'breathe', e: 'blink2' }); A('連續眨眼', 1, { e: 'blinks' }); A('左右張望', 1, { lk: 'lr' });
  A('抬頭觀察', 1, { b: 'tiltBack', lk: 'up' }); A('低頭觀察', 1, { b: 'lean', lk: 'down' }); A('歪頭', 1, { b: 'tilt' }); A('伸懶腰', 1, { b: 'stretch', pl: 'up', pr: 'up', e: 'closed', m: 'o', mo: 0.5 });
  A('打哈欠', 1, { b: 'yawn', e: 'closed', m: 'yawn', mo: 'yawn', pr: 'cover' }); A('揉眼睛', 1, { pl: 'rub', pr: 'rub', e: 'closed', m: 'flat' }); A('抖動耳朵', 1, { ear: 'twitch', e: 'blink2' }); A('晃動尾巴', 1, { tl: 'fast', lk: 'side' });
  A('整理毛髮', 1, { pl: 'rub', b: 'sway', e: 'happy', bl: 1 }); A('抖動身體', 1, { b: 'wiggle', e: 'closed', fx: 'dust', n: 4 }); A('原地轉身', 1, { b: 'turn' }); A('閉眼放空', 1, { e: 'closed', m: 'flat', b: 'sway', fx: 'light', n: 5 });
  A('深呼吸', 1, { b: 'deep', e: 'closed', m: 'o', mo: 0.3 }); A('輕輕搖晃', 1, { b: 'sway', e: 'happy' }); A('觀察遠方', 1, { lk: 'far', pr: 'salute', b: 'tiltBack' }); A('突然想起事情', 1, { b: 'jumpSmall', e: 'wide', m: 'o', em: 'idea' });
  // 02 情緒表情
  A('開心', 2, { b: 'bounce', e: 'happy', m: 'open', mo: 0.6, bl: 1 }); A('大笑', 2, { b: 'giggle', e: 'happy', m: 'laugh', mo: 'talk', bl: 1 }); A('害羞', 2, { b: 'sway', e: 'closed', bl: 1.6, pl: 'cover', pr: 'cover' }); A('臉紅', 2, { lk: 'down', bl: 1.8, m: 'wavy' });
  A('生氣', 2, { b: 'stomp', e: 'angry', br: 1, m: 'frown', em: 'anger', fx: 'angry', n: 4 }); A('鼓臉', 2, { b: 'puff', e: 'angry', m: 'pout', bl: 1.2, br: 0.6 }); A('委屈', 2, { e: 'teary', m: 'wavy', br: -1, lk: 'down' }); A('哭哭', 2, { b: 'tremble', e: 'closed', te: 1, m: 'open', mo: 'talk', br: -1 });
  A('驚訝', 2, { b: 'jumpSmall', e: 'wide', m: 'o', mo: 1, em: '!' }); A('疑惑', 2, { b: 'tilt', em: '?', m: 'flat', lk: 'up' }); A('得意', 2, { b: 'proud', e: 'happy', m: 'grin', pl: 'side', pr: 'side', em: 'sparkle' }); A('期待', 2, { b: 'bounce', e: 'star', m: 'open', mo: 0.5, pl: 'clap', pr: 'clap' });
  A('感動', 2, { e: 'teary', m: 'smile', pl: 'heart', pr: 'heart', bl: 1.2, fx: 'sparkle', n: 5 }); A('無奈', 2, { b: 'sigh', e: 'line', m: 'flat', sw: 1 }); A('緊張', 2, { b: 'tremble', e: 'wide', m: 'wavy', sw: 1 }); A('冒汗', 2, { e: 'dot', m: 'wavy', em: 'sweat', fx: 'sweat' });
  A('愛心眼', 2, { e: 'heart', m: 'open', mo: 0.4, fx: 'hearts', bl: 1.4 }); A('星星眼', 2, { e: 'star', m: 'open', mo: 0.6, fx: 'sparkle', b: 'bounce' }); A('暈眩', 2, { b: 'dizzy', e: 'spiral', m: 'wavy', fx: 'stars', n: 5 }); A('放空傻笑', 2, { b: 'sway', e: 'happy', m: 'tongue', bl: 1 });
  // 03 移動
  A('走路', 3, { b: 'walk' }); A('小跑', 3, { b: 'jog', m: 'open', mo: 0.3 }); A('衝刺', 3, { b: 'run', e: 'focus', m: 'grin', fx: 'speed' }); A('跳躍', 3, { b: 'jump', e: 'happy', m: 'open', mo: 0.6, pl: 'up', pr: 'up' });
  A('連續跳', 3, { b: 'hops', e: 'happy', m: 'open', mo: 0.4 }); A('滾動', 3, { b: 'roll', e: 'spiral' }); A('翻滾', 3, { b: 'flip', e: 'happy' }); A('爬行', 3, { b: 'crawl', lk: 'side', pl: 'side', pr: 'side' });
  A('側步', 3, { b: 'side', lk: 'side' }); A('倒退走', 3, { b: 'back', lk: 'side', em: 'dots' }); A('轉圈', 3, { b: 'spin', e: 'happy', m: 'open', mo: 0.4 }); A('漂浮', 3, { b: 'float', e: 'closed', fx: 'clouds', n: 4 });
  A('飛行', 3, { b: 'fly', wg: 'fast', e: 'happy', fx: 'speed' }); A('滑行', 3, { b: 'side', lk: 'side', fx: 'speed', m: 'o' }); A('踮腳走', 3, { b: 'tiptoe', e: 'closed', m: 'flat', em: 'dots' }); A('蹦蹦跳', 3, { b: 'skip', e: 'happy', m: 'open', mo: 0.5, fx: 'notes', n: 3 });
  A('跌倒爬起', 3, { b: 'tumble', e: 'x', m: 'wavy', fx: 'stars', n: 3 }); A('急停', 3, { b: 'brake', e: 'wide', m: 'o', fx: 'dust' }); A('繞圈跑', 3, { b: 'circle', e: 'happy', m: 'open', mo: 0.4 }); A('跳舞步', 3, { b: 'dance', e: 'happy', m: 'open', mo: 0.5, fx: 'notes', pl: 'up', pr: 'swing' });
  // 04 互動
  A('摸頭回應', 4, { b: 'squish', e: 'happy', bl: 1.4, fx: 'hearts', n: 4 }); A('蹭蹭', 4, { b: 'nuzzle', e: 'closed', bl: 1.2, m: 'cat' }); A('擊掌', 4, { pr: 'up', e: 'happy', em: 'star', b: 'jumpSmall' }); A('揮手', 4, { pr: 'wave', e: 'happy', m: 'open', mo: 0.4 });
  A('抱抱', 4, { pl: 'hug', pr: 'hug', e: 'happy', bl: 1.3, fx: 'hearts', n: 5 }); A('撒嬌', 4, { b: 'wiggle', e: 'happy', bl: 1.5, m: 'kiss' }); A('點頭', 4, { b: 'nod', e: 'happy' }); A('搖頭', 4, { b: 'no', e: 'closed', m: 'flat' });
  A('指向', 4, { pr: 'point', lk: 'side', m: 'o', mo: 0.4 }); A('鞠躬', 4, { b: 'bow', e: 'closed', pl: 'hug', pr: 'hug' }); A('比愛心', 4, { pl: 'heart', pr: 'heart', em: 'heart', e: 'happy' }); A('拍手', 4, { pl: 'clap', pr: 'clap', e: 'happy', m: 'open', mo: 0.5 });
  A('敬禮', 4, { pr: 'salute', e: 'focus', m: 'flat', b: 'proud' }); A('送禮物', 4, { h: 'gift', q: 0, pl: 'hold', pr: 'hold', e: 'happy', bl: 1 }); A('歪頭看你', 4, { b: 'tilt', lk: 'you', m: 'cat' }); A('戳一戳反應', 4, { b: 'poked', e: 'wide', m: 'o', em: '!' });
  A('被搔癢', 4, { b: 'giggle', e: 'happy', m: 'laugh', mo: 'talk', pl: 'cover', pr: 'side' }); A('拉衣角', 4, { pr: 'point', lk: 'up', m: 'pout', bl: 1 }); A('打招呼', 4, { pr: 'wave', m: 'open', mo: 'talk', b: 'jumpSmall' }); A('再見', 4, { pl: 'wave', pr: 'wave', e: 'happy', b: 'sway' });
  // 05 生活
  A('喝水', 5, { h: 'cup', pl: 'hold', pr: 'hold', e: 'closed', m: 'kiss', b: 'eat' }); A('打嗝', 5, { b: 'hiccup', em: 'surprise', m: 'o' }); A('刷牙', 5, { h: 'toothbrush', pr: 'none', m: 'grin', e: 'happy' }); A('洗澡', 5, { s: 'bath', sf: 'bathFront', fx: 'bubbles', e: 'happy', m: 'open', mo: 0.3, h: 'towel', pl: 'none', pr: 'none' });
  A('梳毛', 5, { h: 'comb', pr: 'none', e: 'closed', bl: 1, b: 'sway' }); A('照鏡子', 5, { h: 'mirror', pl: 'none', lk: 'side', e: 'happy', em: 'sparkle' }); A('睡覺', 5, { s: 'bed', sf: 'blanket', b: 'lie', e: 'sleep', fx: 'zzz', h: 'nightcap', pl: 'none', pr: 'none', k: 'sleep' }); A('打呼', 5, { b: 'deep', e: 'sleep', m: 'o', mo: 'snore', fx: 'zzz', h: 'nightcap' });
  A('起床', 5, { b: 'wake', e: 'sleepy', pl: 'rub', m: 'yawn', mo: 'yawn' }); A('曬太陽', 5, { s: 'sun', e: 'closed', b: 'sway', bl: 1.1, m: 'cat' }); A('掃地', 5, { h: 'broom', pr: 'none', b: 'side', fx: 'dust', n: 3 }); A('澆花', 5, { h: 'wateringcan', pr: 'none', lk: 'side', e: 'happy' });
  A('泡茶', 5, { h: 'food', hk: 'tea', pl: 'hold', pr: 'hold', e: 'closed', m: 'cat' }); A('看窗外', 5, { s: 'window', lk: 'up', b: 'tiltBack' }); A('抱枕頭', 5, { h: 'pillow', pl: 'hug', pr: 'hug', e: 'closed', bl: 1 }); A('撐傘散步', 5, { h: 'umbrella', pr: 'up', pl: 'none', b: 'walk', fx: 'rain' });
  A('搧扇子', 5, { h: 'fan', pr: 'none', e: 'closed', m: 'o', sw: 1 }); A('蓋被子', 5, { s: 'bed', sf: 'blanket', b: 'lie', e: 'sleepy', m: 'cat' }); A('照顧植物', 5, { h: 'wateringcan', pr: 'none', fx: 'leaves', n: 4, e: 'happy' }); A('打扮', 5, { h: 'bow', em: 'sparkle', e: 'happy', b: 'proud' });
  // 06 飲食
  A('吃蛋糕', 6, { h: 'food', hk: 'cake', b: 'eat', m: 'chew', e: 'happy' }); A('吃飯糰', 6, { h: 'food', hk: 'onigiri', b: 'eat', m: 'chew' }); A('吃草莓', 6, { h: 'food', hk: 'strawberry', b: 'eat', m: 'chew', e: 'happy', bl: 1 }); A('吃餅乾', 6, { h: 'food', hk: 'cookie', b: 'eat', m: 'chew' });
  A('吃魚', 6, { h: 'food', hk: 'fish', b: 'eat', m: 'chew', e: 'happy' }); A('吃冰淇淋', 6, { h: 'food', hk: 'icecream', b: 'eat', m: 'tongue', e: 'happy' }); A('吃西瓜', 6, { h: 'food', hk: 'watermelon', b: 'eat', m: 'chew', e: 'happy' }); A('吃甜甜圈', 6, { h: 'food', hk: 'donut', b: 'eat', m: 'chew' });
  A('吃布丁', 6, { h: 'food', hk: 'pudding', b: 'eat', m: 'chew', e: 'happy', fx: 'sparkle', n: 3 }); A('喝熱茶', 6, { h: 'food', hk: 'tea', b: 'eat', e: 'closed', m: 'kiss', bl: 1 }); A('吃糖果', 6, { h: 'food', hk: 'candy', b: 'eat', m: 'chew', e: 'star' }); A('吃月餅', 6, { h: 'food', hk: 'mooncake', b: 'eat', m: 'chew' });
  A('狼吞虎嚥', 6, { h: 'food', hk: 'onigiri', b: 'gulp', m: 'chew', e: 'closed', fx: 'sweat' }); A('細嚼慢嚥', 6, { h: 'food', hk: 'cookie', b: 'breathe', m: 'chew', e: 'closed' }); A('餓肚子', 6, { b: 'sigh', e: 'sad', m: 'wavy', em: 'dots', pl: 'hug' }); A('吃飽滿足', 6, { b: 'puff', e: 'happy', m: 'cat', pl: 'hug', pr: 'hug', bl: 1.2 });
  A('挑食', 6, { h: 'food', hk: 'fish', b: 'no', m: 'frown', e: 'closed' }); A('分享食物', 6, { h: 'food', hk: 'cookie', q: 0, pr: 'point', e: 'happy', m: 'open', mo: 0.4 }); A('偷吃', 6, { h: 'food', hk: 'cake', lk: 'lr', m: 'chew', sw: 1 }); A('舔嘴巴', 6, { m: 'tongue', e: 'happy', bl: 1, em: 'heart' });
  // 07 工作學習
  A('打字工作', 7, { s: 'desk', sf: 'deskFront', pl: 'type', pr: 'type', lk: 'side', m: 'flat', k: 'work' }); A('看書', 7, { h: 'book', pl: 'hold', pr: 'hold', lk: 'lr', e: 'open', m: 'cat', k: 'read' }); A('寫字', 7, { h: 'notebook', lk: 'down', m: 'flat', pr: 'none' }); A('戴耳機寫程式', 7, { h: 'laptop', hat: 'phones', pl: 'type', pr: 'type', b: 'nod', fx: 'notes', n: 3, k: 'code' });
  A('施工敲打', 7, { s: 'cone', s2: 'plank', hat: 'hardhat', pr: 'fist', b: 'stomp', e: 'focus', m: 'grin', fx: 'sparks', n: 4, k: 'build' }); A('畫畫', 7, { h: 'palette', pl: 'none', pr: 'none', lk: 'side', e: 'happy', fx: 'sparkle', n: 3 }); A('拍照', 7, { h: 'camera', pl: 'hold', pr: 'hold', e: 'wink' }); A('算數學', 7, { pl: 'chin', em: 'think', e: 'focus', lk: 'up' });
  A('做筆記', 7, { h: 'notebook', pr: 'none', lk: 'down', e: 'focus' }); A('開會點頭', 7, { b: 'nod', e: 'open', m: 'flat', h: 'glasses' }); A('查資料', 7, { h: 'phone', pl: 'hold', lk: 'down', m: 'o', mo: 0.2 }); A('思考', 7, { pl: 'chin', em: 'think', lk: 'up', b: 'tilt' });
  A('靈光一閃', 7, { em: 'idea', e: 'star', b: 'jumpSmall', pr: 'up' }); A('讀信', 7, { h: 'letter', pl: 'hold', pr: 'hold', e: 'happy', bl: 1.2, fx: 'hearts', n: 3 }); A('寫手帳', 7, { h: 'notebook', pr: 'none', e: 'happy', fx: 'sparkle', n: 4 }); A('整理書架', 7, { h: 'book', b: 'side', lk: 'side' });
  A('研究地圖', 7, { h: 'map', pl: 'hold', pr: 'hold', lk: 'lr', e: 'focus' }); A('做實驗', 7, { h: 'flask', pl: 'hold', e: 'wide', m: 'o', fx: 'bubbles', n: 4 }); A('打電話', 7, { h: 'phone', pl: 'none', m: 'open', mo: 'talk', b: 'sway' }); A('專注計時', 7, { hat: 'headband', e: 'focus', m: 'flat', pl: 'fist', pr: 'fist' });
  // 08 運動
  A('爬山', 8, { s: 'mountain', b: 'walk', e: 'focus', m: 'open', mo: 0.3, sw: 0.6, k: 'climb' }); A('拉單槓', 8, { s: 'bar', b: 'pullup', pl: 'up', pr: 'up', e: 'focus', m: 'grin', sw: 1, k: 'pullup' }); A('伏地挺身', 8, { b: 'pushup', pl: 'side', pr: 'side', e: 'focus', m: 'grin', sw: 1 }); A('仰臥起坐', 8, { b: 'situp', pl: 'chin', pr: 'chin', e: 'closed', m: 'grin' });
  A('跳繩', 8, { h: 'rope', b: 'rope', pl: 'side', pr: 'side', e: 'happy' }); A('舉啞鈴', 8, { h: 'dumbbell', pr: 'none', e: 'focus', m: 'grin', sw: 1 }); A('瑜伽', 8, { b: 'yoga', pl: 'up', pr: 'up', e: 'closed', m: 'cat' }); A('慢跑', 8, { b: 'jog', hat: 'headband', e: 'happy', sw: 0.6 });
  A('游泳', 8, { h: 'swimring', b: 'swim', fx: 'bubbles', n: 4, e: 'happy', m: 'open', mo: 0.4 }); A('踢球', 8, { h: 'ball', b: 'hop', e: 'focus', m: 'grin' }); A('投籃', 8, { h: 'basketball', pr: 'up', b: 'jumpSmall', e: 'focus' }); A('溜滑板', 8, { h: 'skateboard', b: 'side', pl: 'side', pr: 'up', e: 'happy', fx: 'speed' });
  A('跳舞', 8, { b: 'dance', pl: 'swing', pr: 'up', e: 'happy', m: 'open', mo: 0.5, fx: 'notes' }); A('拳擊', 8, { b: 'box', pl: 'fist', pr: 'fist', e: 'angry', m: 'grin', hat: 'headband' }); A('伸展操', 8, { b: 'stretchSide', pl: 'up', pr: 'up', e: 'closed' }); A('深蹲', 8, { b: 'squat', pl: 'side', pr: 'side', e: 'focus', m: 'grin', sw: 0.6 });
  A('跳高', 8, { b: 'jump', pl: 'up', pr: 'up', e: 'focus', fx: 'dust', n: 3 }); A('揮拍', 8, { h: 'fan', b: 'hop', e: 'focus' }); A('冥想', 8, { b: 'float', e: 'closed', m: 'flat', pl: 'hug', pr: 'hug', gl: 0.6, fx: 'light' }); A('暖身', 8, { b: 'wiggle', pl: 'swing', pr: 'swing', e: 'happy' });
  // 09 娛樂
  A('聽音樂', 9, { hat: 'phones', b: 'nod', e: 'closed', m: 'cat', fx: 'notes', k: 'music' }); A('唱歌', 9, { h: 'mic', pl: 'none', m: 'open', mo: 'talk', e: 'closed', fx: 'notes', b: 'sway' }); A('彈吉他', 9, { h: 'guitar', pl: 'none', pr: 'none', b: 'nod', e: 'happy', fx: 'notes' }); A('打鼓', 9, { pl: 'fist', pr: 'fist', b: 'nod', e: 'focus', m: 'grin', fx: 'notes' });
  A('玩遊戲機', 9, { h: 'console', pl: 'hold', pr: 'hold', lk: 'down', e: 'focus', m: 'wavy' }); A('看電視', 9, { s: 'sofa', s2: 'tv', lk: 'side', m: 'o', mo: 0.2 }); A('吹泡泡', 9, { h: 'bubblewand', pr: 'none', m: 'kiss', fx: 'bubbles', n: 7 }); A('玩毛線球', 9, { h: 'yarn', b: 'pounce', lk: 'side', e: 'wide' });
  A('扭蛋', 9, { s: 'gacha', lk: 'side', e: 'star', pr: 'point' }); A('玩球', 9, { h: 'ball', b: 'bounce', e: 'happy', lk: 'up' }); A('放風箏', 9, { h: 'kite', pr: 'up', lk: 'up', e: 'happy' }); A('盪鞦韆', 9, { h: 'swingseat', b: 'swing', e: 'happy', m: 'open', mo: 0.5, pl: 'up', pr: 'up' });
  A('拍照打卡', 9, { h: 'camera', pl: 'hold', pr: 'hold', e: 'happy', em: 'sparkle' }); A('看星星', 9, { s: 'sky', s2: 'telescope', lk: 'up', e: 'star' }); A('野餐', 9, { s: 'picnic', h: 'food', hk: 'onigiri', m: 'chew', e: 'happy' }); A('吃爆米花', 9, { s: 'sofa', s2: 'tv', h: 'popcorn', m: 'chew', lk: 'side' });
  A('跳舞機', 9, { b: 'dance', e: 'focus', fx: 'neon', pl: 'swing', pr: 'swing' }); A('魔術', 9, { h: 'wand', pr: 'none', em: 'sparkle', fx: 'magic', e: 'wink' }); A('讀漫畫', 9, { h: 'book', pl: 'hold', pr: 'hold', e: 'happy', m: 'laugh', mo: 'talk', b: 'giggle' }); A('尋寶', 9, { s: 'chest', lk: 'side', e: 'star', m: 'open', mo: 0.5 });
  // 10 季節節日
  A('堆雪人', 10, { s: 'snowman', fx: 'snow', e: 'happy', hat: 'scarf' }); A('撐傘', 10, { h: 'umbrella', pr: 'up', pl: 'none', fx: 'rain', s: 'rainCloud' }); A('賞花', 10, { s: 'tree', sk: 'sakura', fx: 'petals', e: 'happy', bl: 1 }); A('夏天吃西瓜', 10, { s: 'sun', h: 'food', hk: 'watermelon', m: 'chew', sw: 0.8 });
  A('放煙火', 10, { s: 'firework', lk: 'up', e: 'star', m: 'open', mo: 0.5 }); A('拜年', 10, { b: 'bow', pl: 'hug', pr: 'hug', e: 'happy', em: 'sparkle' }); A('賞月吃月餅', 10, { s: 'sky', h: 'food', hk: 'mooncake', m: 'chew' }); A('聖誕節', 10, { hat: 'santahat', fx: 'snow', h: 'gift', q: 0, pl: 'hold', pr: 'hold', e: 'happy' });
  A('萬聖節', 10, { h: 'pumpkin', hat: 'witchhat', e: 'wink', m: 'grin' }); A('情人節巧克力', 10, { h: 'chocolate', pl: 'hold', pr: 'hold', bl: 1.6, fx: 'hearts' }); A('生日快樂', 10, { h: 'bdaycake', hat: 'partyhat', fx: 'confetti', e: 'happy', m: 'open', mo: 0.6 }); A('新年倒數', 10, { hat: 'partyhat', fx: 'confetti', b: 'jumpSmall', pr: 'up', e: 'star' });
  A('秋天落葉', 10, { s: 'tree', sk: 'autumn', fx: 'autumn', lk: 'up', e: 'happy' }); A('夏天電風扇', 10, { h: 'fan', pr: 'none', sw: 1, e: 'closed', m: 'o' }); A('冬天圍巾', 10, { hat: 'scarf', fx: 'snow', e: 'happy', bl: 1.2, b: 'tremble' }); A('春天蝴蝶', 10, { fx: 'petals', lk: 'around', e: 'happy', pr: 'point' });
  A('七夕許願', 10, { s: 'sky', pl: 'heart', pr: 'heart', e: 'closed', fx: 'sparkle' }); A('端午划船', 10, { sf: 'boat', b: 'swim', pl: 'swing', pr: 'swing', e: 'focus', m: 'grin' }); A('中秋提燈', 10, { s: 'sky', h: 'lantern', pr: 'up', e: 'happy' }); A('跨年煙火', 10, { s: 'firework', hat: 'partyhat', fx: 'confetti', e: 'star' });
  // 11 App 連動
  A('陪你等回覆', 11, { b: 'sway', em: 'dots', lk: 'up', m: 'cat', k: 'wait' }); A('收到新訊息', 11, { b: 'jumpSmall', e: 'wide', m: 'o', em: '!', k: 'msg' }); A('來電了', 11, { h: 'phone', pl: 'hold', b: 'tremble', e: 'wide', em: '!', k: 'call' }); A('通話中', 11, { h: 'phone', pl: 'none', m: 'open', mo: 'talk', e: 'happy', k: 'talk' });
  A('一起聽歌', 11, { hat: 'phones', b: 'nod', e: 'happy', fx: 'notes', h: 'laptop', pl: 'type', pr: 'type', k: 'listen' }); A('專注爬山', 11, { s: 'mountain', b: 'walk', e: 'focus', m: 'open', mo: 0.3, k: 'focus' }); A('計時完成登頂', 11, { h: 'flag', b: 'jump', e: 'happy', m: 'open', mo: 0.7, fx: 'confetti', pl: 'up', k: 'summit' }); A('碼錶運動', 11, { s: 'bar', b: 'pullup', pl: 'up', pr: 'up', e: 'focus', m: 'grin', sw: 1, k: 'sport' });
  A('一起看信', 11, { h: 'letter', pl: 'hold', pr: 'hold', e: 'happy', bl: 1, k: 'letter' }); A('施工中', 11, { s: 'cone', s2: 'plank', hat: 'hardhat', pr: 'fist', b: 'stomp', e: 'focus', fx: 'sparks', n: 3, k: 'studio' }); A('陪你寫手帳', 11, { h: 'notebook', pr: 'none', e: 'happy', fx: 'sparkle', n: 3, k: 'diary' }); A('翻相簿', 11, { h: 'book', pl: 'hold', pr: 'hold', e: 'happy', em: 'heart', k: 'album' });
  A('逛朋友圈', 11, { h: 'phone', pl: 'hold', lk: 'down', e: 'happy', em: 'heart', k: 'moments' }); A('逛論壇', 11, { h: 'phone', pl: 'hold', m: 'laugh', mo: 'talk', b: 'giggle', k: 'forum' }); A('研究設定', 11, { pl: 'chin', em: 'think', lk: 'up', k: 'settings' }); A('換主題刷油漆', 11, { h: 'palette', pl: 'none', pr: 'none', e: 'happy', fx: 'sparkle', k: 'theme' });
  A('充電中', 11, { e: 'closed', m: 'cat', gl: 0.8, fx: 'zap', n: 4, k: 'charge' }); A('夜深了', 11, { s: 'sky', e: 'sleepy', m: 'yawn', mo: 'yawn', h: 'nightcap', k: 'night' }); A('早安', 11, { s: 'sun', b: 'stretch', pl: 'up', pr: 'up', e: 'happy', k: 'morning' }); A('打卡簽到', 11, { b: 'jumpSmall', em: 'star', e: 'happy', pr: 'up', k: 'checkin' });
  // 12 特殊
  A('進化發光', 12, { b: 'float', e: 'closed', gl: 1, fx: 'sparkle', n: 12 }); A('召喚星光', 12, { pl: 'up', pr: 'up', fx: 'stars', n: 12, e: 'closed', gl: 0.6 }); A('變小', 12, { b: 'shrink', e: 'wide', m: 'o' }); A('變大', 12, { b: 'grow', e: 'happy', m: 'open', mo: 0.5 });
  A('分身', 12, { clone: 1, e: 'wink', m: 'grin', fx: 'phantom' }); A('隱身', 12, { b: 'vanish', e: 'happy', m: 'tongue' }); A('瞬間移動', 12, { b: 'teleport', fx: 'sparkle', n: 6 }); A('魔法陣', 12, { s: 'magicCircle', b: 'float', pl: 'up', pr: 'up', e: 'closed', gl: 0.7 });
  A('許願', 12, { pl: 'heart', pr: 'heart', e: 'closed', fx: 'sparkle', bl: 1 }); A('祈禱', 12, { pl: 'hug', pr: 'hug', e: 'closed', gl: 0.5, fx: 'light' }); A('守護', 12, { pl: 'side', pr: 'side', e: 'focus', gl: 0.8, b: 'proud' }); A('收集光點', 12, { lk: 'around', fx: 'light', n: 12, e: 'star', pr: 'point' });
  A('打開禮物', 12, { h: 'gift', q: 'loop', pl: 'hold', pr: 'hold', e: 'star', m: 'open', mo: 0.6 }); A('發現寶物', 12, { s: 'chest', e: 'star', em: '!', m: 'o', mo: 1 }); A('升級', 12, { b: 'jump', fx: 'sparkle', n: 10, em: 'star', e: 'happy', pl: 'up', pr: 'up' }); A('獲得獎勵', 12, { h: 'trophy', pl: 'up', pr: 'up', e: 'happy', fx: 'confetti' });
  A('慶祝', 12, { b: 'hops', fx: 'confetti', e: 'happy', m: 'open', mo: 0.7, pl: 'up', pr: 'up' }); A('紀念合照', 12, { e: 'wink', m: 'grin', pr: 'up', em: 'sparkle', fx: 'light', n: 4 }); A('晚安', 12, { h: 'nightcap', pr: 'wave', e: 'sleepy', m: 'cat', fx: 'zzz' }); A('最喜歡你', 12, { pl: 'heart', pr: 'heart', e: 'heart', fx: 'hearts', n: 10, bl: 1.6 });
  // 13 MIMI 專屬
  A('耳朵甩甩', 13, { ear: 'flap', b: 'wiggle', e: 'happy' }, 'mimi'); A('耳朵擦臉', 13, { ear: 'wipe', e: 'closed', bl: 1 }, 'mimi'); A('兔兔跳', 13, { b: 'hop', e: 'happy', m: 'open', mo: 0.5, ear: 'flap' }, 'mimi'); A('啃胡蘿蔔', 13, { h: 'carrot', pl: 'hold', pr: 'hold', m: 'chew', b: 'eat', e: 'happy' }, 'mimi');
  A('抱胡蘿蔔', 13, { h: 'carrot', pl: 'hug', pr: 'hug', e: 'closed', bl: 1.3, fx: 'hearts', n: 3 }, 'mimi'); A('棉花尾搖搖', 13, { tl: 'fast', b: 'sway', lk: 'side', e: 'happy' }, 'mimi'); A('揉成一團', 13, { b: 'loaf', e: 'closed', m: 'cat', ear: 'droop' }, 'mimi'); A('蓋耳朵睡', 13, { b: 'lie', e: 'sleep', ear: 'cover', fx: 'zzz' }, 'mimi');
  A('耳朵比愛心', 13, { ear: 'heart', e: 'happy', em: 'heart' }, 'mimi'); A('耳朵當翅膀', 13, { ear: 'flap', b: 'float', e: 'happy', fx: 'clouds', n: 3 }, 'mimi'); A('堆雲朵', 13, { fx: 'clouds', pl: 'up', pr: 'up', e: 'happy', b: 'bounce' }, 'mimi'); A('吹蒲公英', 13, { m: 'kiss', fx: 'light', n: 9, e: 'closed', pr: 'hold' }, 'mimi');
  A('做手帳', 13, { h: 'notebook', pr: 'none', e: 'happy', fx: 'sparkle', hat: 'bow' }, 'mimi'); A('烤棉花糖', 13, { h: 'wand', pr: 'none', fx: 'sparks', n: 3, e: 'star' }, 'mimi'); A('抱抱枕', 13, { h: 'pillow', pl: 'hug', pr: 'hug', e: 'happy', bl: 1.2, b: 'wiggle' }, 'mimi'); A('摘花', 13, { pr: 'point', fx: 'petals', lk: 'down', e: 'happy' }, 'mimi');
  A('做甜點', 13, { hat: 'chefhat', h: 'food', hk: 'cake', q: 0, e: 'happy', fx: 'sparkle', n: 4 }, 'mimi'); A('夢遊', 13, { b: 'walk', e: 'sleep', fx: 'zzz', h: 'nightcap', pl: 'up', pr: 'up' }, 'mimi'); A('數星星', 13, { s: 'sky', lk: 'up', pr: 'point', e: 'star' }, 'mimi'); A('糖果雨', 13, { fx: 'confetti', e: 'star', m: 'open', mo: 0.6, b: 'bounce' }, 'mimi');
  // 14 NOIR 專屬
  A('舔爪', 14, { pr: 'chin', m: 'tongue', e: 'closed' }, 'noir'); A('貓式伸懶腰', 14, { b: 'arch', e: 'closed', m: 'o', mo: 0.4 }, 'noir'); A('弓背', 14, { b: 'arch', e: 'wide', em: '!', tl: 'up' }, 'noir'); A('追尾巴', 14, { b: 'chase', e: 'focus', tl: 'fast' }, 'noir');
  A('撲蝴蝶', 14, { b: 'pounce', e: 'wide', fx: 'petals', n: 3 }, 'noir'); A('踩踩揉麵團', 14, { b: 'knead', e: 'closed', m: 'cat', pl: 'type', pr: 'type', bl: 1 }, 'noir'); A('窩成麵包', 14, { b: 'loaf', e: 'sleepy', m: 'cat' }, 'noir'); A('尾巴問號', 14, { tl: 'question', em: '?', b: 'tilt' }, 'noir');
  A('瞳孔放大', 14, { e: 'wide', lk: 'you', m: 'o', mo: 0.3 }, 'noir'); A('喵喵叫', 14, { m: 'open', mo: 'talk', e: 'happy', em: 'note' }, 'noir'); A('推杯子', 14, { h: 'cup', pr: 'point', e: 'wink', m: 'grin' }, 'noir'); A('夜視發光', 14, { e: 'wide', gl: 0.8, s: 'sky' }, 'noir');
  A('影子分身', 14, { clone: 2, e: 'wink', fx: 'smoke' }, 'noir'); A('星光尾巴畫圈', 14, { tl: 'circle', fx: 'stars', n: 8, e: 'happy' }, 'noir'); A('變出魚乾', 14, { h: 'fishsnack', pl: 'hold', pr: 'hold', e: 'star', fx: 'magic' }, 'noir'); A('聽月亮', 14, { s: 'sky', lk: 'up', ear: 'perk', e: 'closed' }, 'noir');
  A('屋頂散步', 14, { b: 'tiptoe', s: 'sky', lk: 'side' }, 'noir'); A('收集寶物', 14, { h: 'gem', pl: 'hold', pr: 'hold', e: 'star' }, 'noir'); A('隱身偷看', 14, { b: 'vanish', lk: 'lr', m: 'grin' }, 'noir'); A('魔法帽變戲法', 14, { hat: 'witchhat', h: 'wand', pr: 'none', fx: 'magic', e: 'wink' }, 'noir');
  // 15 LUMI 專屬
  A('拍翅起飛', 15, { b: 'fly', wg: 'fast', e: 'focus', fx: 'dust', n: 3 }, 'lumi'); A('空中盤旋', 15, { b: 'circle', wg: 'fast', y: -40, e: 'happy' }, 'lumi'); A('噴小火花', 15, { m: 'open', mo: 0.8, fx: 'sparks', n: 6, e: 'closed' }, 'lumi'); A('吐泡泡', 15, { m: 'o', mo: 0.6, fx: 'bubbles', n: 8 }, 'lumi');
  A('水晶發光', 15, { gl: 1, e: 'closed', fx: 'prism', n: 8 }, 'lumi'); A('龍角充電', 15, { fx: 'zap', n: 5, e: 'focus', gl: 0.6 }, 'lumi'); A('鱗片閃爍', 15, { fx: 'sparkle', n: 9, e: 'happy', b: 'wiggle' }, 'lumi'); A('尾巴掃地', 15, { tl: 'fast', fx: 'dust', n: 4, lk: 'side' }, 'lumi');
  A('守護寶藏', 15, { s: 'chest', pl: 'side', pr: 'side', b: 'proud', e: 'focus' }, 'lumi'); A('元素切換', 15, { fx: 'prism', n: 10, e: 'star', b: 'spin' }, 'lumi'); A('冰霜吐息', 15, { m: 'o', mo: 0.8, fx: 'snow', n: 10 }, 'lumi'); A('雷光一閃', 15, { fx: 'zap', n: 8, e: 'wide', b: 'jumpSmall' }, 'lumi');
  A('長出小花', 15, { fx: 'petals', n: 6, e: 'happy', bl: 1 }, 'lumi'); A('煉金', 15, { h: 'flask', pl: 'hold', fx: 'bubbles', e: 'focus' }, 'lumi'); A('搬寶石', 15, { h: 'gem', pl: 'hold', pr: 'hold', b: 'walk', sw: 1 }, 'lumi'); A('打噴嚏噴火', 15, { b: 'hiccup', fx: 'sparks', n: 6, e: 'closed', m: 'open', mo: 1 }, 'lumi');
  A('看地圖冒險', 15, { h: 'map', pl: 'hold', pr: 'hold', lk: 'lr', e: 'star' }, 'lumi'); A('研究水晶', 15, { h: 'orb', pl: 'hold', pr: 'hold', lk: 'down', e: 'focus' }, 'lumi'); A('彩虹橋', 15, { fx: 'prism', n: 12, b: 'float', e: 'happy' }, 'lumi'); A('時空漣漪', 15, { fx: 'ripple', b: 'float', e: 'closed', gl: 0.8 }, 'lumi');
  // 編號
  L.forEach(function (d, i) { d.id = 'A' + String(i + 1).padStart(3, '0'); d.code = 'ANIM_' + String(i + 1).padStart(3, '0'); });
  var BY = {}, BYK = {}; L.forEach(function (d) { BY[d.id] = d; if (d.k) BYK[d.k] = d; });

  // ---------------------------------------------------------------- 一格的姿勢
  function frame(d, t, R) {
    var o = body(d.b || 'breathe', t, R), pose = Object.assign({}, RIG.POSE0);
    pose.x = o.x; pose.y = o.y + (d.y || 0); pose.sx = o.sx; pose.sy = o.sy; pose.rot = o.rot; pose.feet = o.feet; pose.facing = o.facing; pose.alpha = o.alpha;
    // 轉圈、翻滾：繞身體中心轉（畫的時候是繞腳底轉，這裡補回位移）
    if (PIVOT[d.b] && o.rot) { var th = o.rot * Math.PI / 180, hh = R.H * 0.45; pose.x += -hh * Math.sin(th) * o.facing; pose.y += -hh * (1 - Math.cos(th)); if (d.b === 'tumble') pose.y += (R.W - R.H) * 0.5 * Math.abs(Math.sin(th)); }
    // 拉單槓：手抓著槓子不動，身體上下
    if (d.b === 'pullup') { var pu = sm(tri(t * 0.6)); pose.y = -R.H * (0.25 + pu * 0.85); var py = -R.H * 1.45 - pose.y; d = Object.assign({}, d, { pl: { x: -R.W * 0.3, y: py }, pr: { x: R.W * 0.3, y: py } }); }
    // 眼睛
    var e = d.e || 'auto', blinkP = t % 3.6;
    pose.eyes = e === 'auto' || e === 'blink2' || e === 'blinks' ? 'open' : e;
    if (e === 'auto' || e === 'blink2' || e === 'blinks' || pose.eyes === 'open' || pose.eyes === 'wide') {
      var bl = blinkP < 0.14 ? tri(blinkP / 0.14) : 0;
      if (e === 'blink2') { var p2 = t % 2.4; bl = p2 < 0.14 ? tri(p2 / 0.14) : p2 > 0.3 && p2 < 0.44 ? tri((p2 - 0.3) / 0.14) : 0; }
      if (e === 'blinks') { var p3 = t % 1.2; bl = p3 < 0.5 ? tri((p3 % 0.16) / 0.16) : 0; }
      pose.blink = bl;
    }
    var lk = d.lk;
    if (lk === 'lr') { var st = [-1, 0, 1, 0][Math.floor(t / 0.9) % 4]; pose.lookX = st; }
    else if (lk === 'around') { pose.lookX = Math.cos(t * 0.9); pose.lookY = Math.sin(t * 1.3) * 0.7; }
    else if (lk === 'up') pose.lookY = -1; else if (lk === 'down') pose.lookY = 1;
    else if (lk === 'far') { pose.lookX = -0.8; pose.lookY = -0.6; } else if (lk === 'side') pose.lookX = 0.9; else if (lk === 'you') { pose.lookX = 0; pose.lookY = 0.2; }
    // 嘴
    pose.mouth = d.m || 'smile';
    var mo = d.mo;
    if (mo === 'talk') pose.mouthOpen = Math.abs(Math.sin(t * 9));
    else if (mo === 'yawn') pose.mouthOpen = sm(tri(t * 0.3));
    else if (mo === 'snore') pose.mouthOpen = 0.3 + 0.3 * Math.sin(t * 2);
    else if (typeof mo === 'number') pose.mouthOpen = mo;
    if (d.m === 'chew') pose.mouth = 'chew';
    pose.blush = d.bl == null ? 0.6 : d.bl * 0.6;
    pose.sweat = d.sw || 0; pose.tears = d.te || 0; pose.brow = d.br || 0; pose.glow = d.gl || 0;
    pose.pawL = d.pl || (d.h && HOLD[d.h] ? 'hold' : 'rest'); pose.pawR = d.pr || (d.h && HOLD[d.h] ? 'hold' : 'rest');
    // 耳朵、尾巴、翅膀
    var ear = d.ear;
    if (ear === 'twitch') { var tw = (t % 1.6) < 0.2; pose.earL = tw ? 12 : 0; pose.earR = (t % 1.6) > 0.8 && (t % 1.6) < 1 ? 12 : 0; }
    else if (ear === 'flap') { pose.earL = Math.sin(t * 12) * 18; pose.earR = -Math.sin(t * 12) * 18; }
    else if (ear === 'droop') { pose.earL = 14; pose.earR = 14; }
    else if (ear === 'perk') { pose.earL = -10; pose.earR = -10; }
    else if (ear === 'wipe') { pose.earL = -30 + Math.sin(t * 6) * 20; pose.earR = -30 + Math.sin(t * 6 + 1) * 20; }
    else if (ear === 'cover') { pose.earL = -40; pose.earR = -40; }
    else if (ear === 'heart') { pose.earL = -50; pose.earR = -50; }
    if (d.tl === 'fast') pose.tail = Math.sin(t * 14) * 18; else if (d.tl === 'up') pose.tail = -20; else if (d.tl === 'question') pose.tail = 25; else if (d.tl === 'circle') pose.tail = Math.sin(t * 4) * 30;
    pose.wing = d.wg === 'fast' ? t * 3.2 : t * 0.6;
    return pose;
  }
  var UNDER = { skateboard: 1, swingseat: 1 };
  var BACKFX = { clouds: 1, light: 1, phantom: 1, smoke: 1, wisps: 1, aurora: 1, ripple: 1 };
  var PIVOT = { spin: 1, roll: 1, flip: 1, tumble: 1, chase: 1 };
  // 拿在手上的道具（要用兩手捧著的）
  var HOLD = { book: 1, laptop: 1, cup: 1, gift: 1, letter: 1, map: 1, console: 1, camera: 1, food: 1, orb: 1, chocolate: 1, carrot: 1, fishsnack: 1, gem: 1, pillow: 1, popcorn: 1, flask: 0, phone: 0 };
  var HAT = { hardhat: 1, santahat: 1, partyhat: 1, nightcap: 1, headband: 1, glasses: 1, sunglasses: 1, scarf: 1, gradcap: 1, chefhat: 1, bow: 1, crown: 1 };

  // ---------------------------------------------------------------- 畫一格（ctx 已縮放成 512 設計座標）
  // spec：角色；id：動畫；opt：{ q: 進度（爬山、禮物）, noScene: 不畫背景, noFx }
  function draw(x, spec, id, t, opt) {
    opt = opt || {};
    var d = BY[id] || BYK[id] || BY.A001;
    var R0 = RIG.resolve(spec), W = 292 * R0.scale, H = 250 * R0.scale, P = R0.P;
    var R = { W: W, H: H };
    var pose = frame(d, t, R);
    if (opt.inPlace) pose.x = 0;
    if (opt.faceAbs) pose.facing = opt.faceAbs; else if (opt.face) pose.facing *= opt.face;
    if (opt.glow === false) pose.glow = 0;
    var o = { W: W, H: H, t: t, P: P, k: d.hk || d.sk, q: d.q === 'loop' ? (t * 0.35) % 1 : (opt.q != null ? opt.q : d.q) };
    x.save(); x.translate(256, 448);
    // 背景道具
    if (!opt.noScene) { if (d.s) PROPS.scene(x, d.s, Object.assign({}, o, { k: d.sk || d.hk })); if (d.s2) PROPS.scene(x, d.s2, o); }
    var fxk = opt.fxk == null ? 1 : opt.fxk, ambient = !d.fx && R0.f.fx && R0.f.stage >= 4 ? R0.f.fx : null, fxKind = d.fx || ambient, fxN = d.fx ? d.n : 4;
    var fxDraw = function (back) {
      if (opt.noFx || !fxKind || fxk <= 0 || (BACKFX[fxKind] ? !back : back)) return;
      x.save(); if (fxk !== 1) { x.translate(pose.x, -H * 0.5); x.scale(fxk, fxk); x.translate(-pose.x, H * 0.5); }
      PROPS.fx(x, fxKind, Object.assign({}, o, { n: fxN })); x.restore();
    };
    fxDraw(true);
    x.restore();
    // 分身：先畫兩個半透明的影子
    if (d.clone) { [-1, 1].forEach(function (s) { x.save(); x.globalAlpha *= 0.35; x.translate(s * W * 0.55 * (0.8 + 0.2 * Math.sin(t * 2)), 0); RIG.draw(x, spec, Object.assign({}, pose, { shadow: 0 }), t + s); x.restore(); }); }
    var hat = d.hat || (d.h && HAT[d.h] ? d.h : null) || opt.wear || null;
    var held = function (c, rc) {
      if (d.h && !HAT[d.h] && !UNDER[d.h]) PROPS.held(c, d.h, o);
      if (!hat) return;
      var hx = rc && rc.headXf; if (hx) { c.save(); hx(c); }   // 自訂捏人：帽子、眼鏡對到小人的頭
      if (hat === 'phones') phonesHat(c, o); else if (hat === 'witchhat') witch(c, o); else PROPS.held(c, hat, o);
      if (hx) c.restore();
    };
    RIG.draw(x, spec, pose, t, { held: held, under: UNDER[d.h] ? function (c) { PROPS.held(c, d.h, o); } : null, noShadow: opt.noShadow || d.h === 'swingseat' });
    x.save(); x.translate(256, 448);
    if (d.sf && !opt.noScene) PROPS.scene(x, d.sf, o);
    fxDraw(false);
    if (d.em) { x.translate(pose.x, pose.y); PROPS.emote(x, d.em, o); }
    x.restore();
  }
  function phonesHat(c, o) { var W = o.W, H = o.H, P = o.P; c.save(); c.lineWidth = 10; c.strokeStyle = '#3A3F52'; c.lineCap = 'round'; c.beginPath(); c.arc(0, -H * 0.62, W * 0.44, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); [-1, 1].forEach(function (s) { c.save(); c.translate(s * W * 0.44, -H * 0.58); c.beginPath(); c.ellipse(0, 0, 20, 26, 0, 0, TAU); c.fillStyle = P.accent || '#FF8FB8'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#2A2E3E'; c.stroke(); c.restore(); }); c.restore(); }
  function witch(c, o) { var W = o.W, H = o.H; c.save(); c.translate(W * 0.04, -H * 0.94); c.rotate(-0.12); c.beginPath(); c.ellipse(0, 0, W * 0.36, 12, 0, 0, TAU); c.fillStyle = '#2C2140'; c.fill(); c.beginPath(); c.moveTo(-W * 0.18, -4); c.quadraticCurveTo(-W * 0.02, -H * 0.5, W * 0.2, -H * 0.62); c.quadraticCurveTo(W * 0.06, -H * 0.3, W * 0.18, -4); c.closePath(); c.fillStyle = '#3A2B56'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#140E22'; c.stroke(); c.fillStyle = '#FF9A4D'; c.fillRect(-W * 0.18, -16, W * 0.36, 10); c.restore(); }

  // ---------------------------------------------------------------- 性格：自主活動時各類動作的權重
  var PERS = [
    ['lively', '活潑型', [3, 8, 9, 2]], ['chill', '悠閒型', [1, 5, 6]], ['curious', '好奇型', [1, 7, 9]], ['shy', '害羞型', [2, 4, 1]],
    ['tsun', '傲嬌型', [2, 4]], ['foodie', '貪吃型', [6, 5]], ['artsy', '藝術型', [7, 9]], ['scholar', '學者型', [7, 1]],
    ['explorer', '探險型', [3, 9, 8]], ['tidy', '愛乾淨型', [5, 1]], ['dreamer', '夢想家型', [12, 1, 10]], ['prank', '惡作劇型', [4, 2, 12]]
  ];
  var SP_TRAIT = { mimi: [5, 6, 13], noir: [9, 12, 14], lumi: [7, 12, 15] };
  // 下一個自主動作：依性格與種族加權挑選（不重複上一個）
  function pick(sp, pers, prev, rnd) {
    rnd = rnd || Math.random;
    var pc = (PERS.filter(function (p) { return p[0] === pers; })[0] || PERS[1])[2], fav = pc.concat(SP_TRAIT[sp] || []);
    var pool = L.filter(function (d) { return (!d.sp || d.sp === sp) && d.c !== 11 && !d.s && d.id !== prev && d.b !== 'teleport' && d.b !== 'vanish' && !d.clone; });
    var weights = pool.map(function (d) { return (d.c === 1 ? 3 : 1) * (fav.indexOf(d.c) >= 0 ? 3 : 1); });
    var sum = weights.reduce(function (a, b) { return a + b; }, 0), r = rnd() * sum;
    for (var i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) return pool[i].id; }
    return 'A001';
  }

  window.PetAnims = {
    CATS: CATS, list: L, by: function (id) { return BY[id] || BYK[id] || null; }, PERS: PERS,
    forSp: function (sp) { return L.filter(function (d) { return !d.sp || d.sp === sp; }); },
    frame: frame, draw: draw, pick: pick
  };
})();
