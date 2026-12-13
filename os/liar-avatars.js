/* 謊言公館 · 角色形象（os/liar-avatars.js，ES module，建在 os/w3d.js 上）
 *
 * 12 款 3D 擬人動物 × 哥德式服裝 × 暗黑童話。全部用程式直接建模（不載入外部模型檔、不用任何別人的美術）。
 * 每個角色有自己的頭、耳朵／角／觸角、尾巴／翅膀、服裝與配飾，會眨眼、瞇眼、挑眉、微笑、張嘴，
 * 有待機（呼吸、看人、專屬小動作）、出牌、質疑、勝利、淘汰動作。外觀只影響視覺與動畫，不影響規則與勝率。
 *
 * 效能：一個角色的所有零件合成 1～3 個 mesh，用自己寫的 GPU 蒙皮（每個頂點最多兩根骨頭）讓頭、手臂、耳朵、尾巴、翅膀各自動，
 *       所以一個角色只要 1～3 次繪製（陰影另算）。手臂用兩段式解析 IK，手會穩穩放在桌緣上。
 *
 * LMAv.build(look, { lowQ }) → avatar（T.Group，坐姿；原點＝椅面中心，面向 +z，桌面在 y≈0.195、桌緣在 z≈0.35）
 *   .update(dt)  .setState('idle'|'listen'|'speak'|'think'|'nod'|'away')  .state  .lookAt(世界座標|null)
 *   .act(name) → Promise   'idle2' 'play' 'challenge' 'win' 'out' 'smile' 'squint' 'surprise' 'wave'
 *   .head（跟著頭動的 Object3D）  .maskMesh（戴著面具時）  .maskGeo  .crystal(ms)  .dispose()
 * LMAv.preview(host, { look, onReady }) → { ready, setLook(look), act(name), capture(look, size) → Promise<dataURL>, dispose() }
 * LMAv.normalize(look)  LMAv.IDS  LMAv.SKINS  LMAv.FURS  LMAv.EYES
 */
import W3D from './w3d.js';

const T = W3D.T;
const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new T.Vector3(x, y, z);

/* ───────────────────────── 骨架 ───────────────────────── */
const B = { base: 0, hips: 1, spine: 2, chest: 3, neck: 4, head: 5, earL: 6, earL2: 7, earR: 8, earR2: 9, eyeL: 10, eyeR: 11, browL: 12, browR: 13, mouth: 14, mouthO: 15, upL: 16, foL: 17, haL: 18, upR: 19, foR: 20, haR: 21, t1: 22, t2: 23, t3: 24, wingL: 25, wingR: 26, propL: 27, propR: 28, chestP: 29 };
const NB = 30;
const ARM_A = 0.205, ARM_B = 0.195;
const SH = { x: 0.163, y: 0.43, z: -0.03 };        // 左肩（角色的左邊＝+x）
const HEAD_Y = 0.462, HC = 0.15;                     // 頭骨在 0.462；頭的中心在頭骨上方 0.15（模型座標 y≈0.612；原點＝椅面）。脖子短一點，頭才不會像插在棍子上

/* ───────────────────────── 外觀選項 ───────────────────────── */
const IDS = ['rabbit', 'cat', 'fox', 'wolf', 'crow', 'sheep', 'deer', 'owl', 'bear', 'raccoon', 'moth', 'goat'];
const SKINS = ['classic', 'noble', 'astro', 'jester', 'tea', 'neon', 'masq'];
const FURS = [['', '原色'], ['#F2EEF0', '雪白'], ['#EFE2C8', '奶油'], ['#9A9EA6', '霧灰'], ['#26222A', '炭黑'], ['#B4572A', '赤褐'], ['#C9A066', '金棕'], ['#C9BFE6', '銀紫'], ['#D9A2B4', '玫瑰']];
const EYES = [['', '原色'], ['#C8344E', '緋紅'], ['#F2B23A', '琥珀'], ['#E8C35A', '金'], ['#46B07E', '翡翠'], ['#6FB8FF', '冰藍'], ['#A26BFF', '紫羅蘭'], ['#D8DCE8', '銀白'], ['#1E1A22', '墨黑']];
const ACC_KEYS = ['hat', 'glasses', 'mask', 'watch', 'bow', 'gloves'];

/* 每個角色的建模參數（顏色、頭型、耳朵、尾巴、服裝、預設配飾、專屬動作） */
const SP = {
  rabbit: {
    fur: '#ECE6EE', fur2: '#FFFFFF', nose: '#E68AA3', inner: '#F2B0C3', brow: '#CFC4D8', iris: '#C8344E', eye: 'round', er: 0.026, ex: 0.42, ey: 0.13,
    lash: 1, teeth: 'buck', bout: '#F6F1E8', skull: [1, 1.04, 0.98], snout: 'bun', ears: 'rabbit', tail: 'puff', outfit: 'tails', neck: 'bow', glasses: 'monocle', hat: 'top', hatAt: [0.255, -0.01, -0.12, 0.85],
    pal: { coat: '#17131B', coat2: '#2B2232', vest: '#5C1426', shirt: '#F3EEE6', tie: '#121014', glove: '#F5F2EA', trous: '#1A161D', shoe: '#0E0C10', trim: '#D9B26A', metal: 'gold' },
    acc: { watch: 1, gloves: 1, bow: 1 }, rest: { e1: -0.08, es: 0.1, e2R: 0.55 }, idle: 'watch', play: 'elegant', ch: 'ears'
  },
  cat: {
    fur: '#1F1C24', fur2: '#2E2A34', nose: '#6E3E50', inner: '#5A3A4E', brow: '#3A3442', iris: '#A26BFF', eye: 'slit', er: 0.027, ex: 0.44, ey: 0.12, glowEye: 0.55,
    lash: 1, teeth: 'fang1', claw: '#B9B2C6', bout: '#B48CFF', skull: [1.07, 0.96, 0.98], snout: 'cat', ears: 'cat', tail: 'cat', outfit: 'suit', neck: 'brooch', glasses: 'round', hat: 'top', hatAt: [0.245, -0.005, 0.18, 0.8], whiskers: '#B9B2C6',
    pal: { coat: '#141118', coat2: '#C9A25A', vest: '#26182E', shirt: '#2A1F38', tie: '#C9CFD8', glove: '#1A171E', trous: '#121015', shoe: '#0B0A0D', trim: '#C9A25A', metal: 'silver', gem: '#9E5CFF' },
    acc: { bow: 1 }, rest: { es: 0.05 }, idle: 'tail', play: 'slide', ch: 'smug'
  },
  fox: {
    neckC: 2, fur: '#D2622B', fur2: '#F4E9DC', nose: '#221814', inner: '#3A2018', brow: '#9E4520', iris: '#F2A93B', eye: 'round', er: 0.025, ex: 0.43, ey: 0.13, irisBig: 0.86,
    claw: '#2A1A14', bout: '#F2C14E', skull: [1, 0.98, 1], snout: 'fox', ears: 'fox', tail: 'fox', outfit: 'suit', neck: 'tie', glasses: 'half', hat: 'top', hatAt: [0.25, -0.01, 0.1, 0.8], cheek: 1,
    pal: { coat: '#6E1A2A', coat2: '#4A0F1C', vest: '#5A1222', shirt: '#EFE6D6', tie: '#2A0C14', glove: '#2B1A16', trous: '#5A1522', shoe: '#1A0E0C', trim: '#D9B26A', metal: 'gold' },
    acc: { glasses: 1, bow: 1 }, idle: 'tie', play: 'fan', ch: 'grin'
  },
  wolf: {
    neckC: 2, fur: '#7E848D', fur2: '#CDD0D6', nose: '#1E2024', inner: '#4A4E56', brow: '#4E535C', iris: '#8FD3FF', eye: 'round', er: 0.024, ex: 0.43, ey: 0.14, glowEye: 0.35, irisBig: 0.9,
    teeth: 'fang2', skull: [1.02, 0.98, 1.02], snout: 'wolf', ears: 'wolf', tail: 'wolf', outfit: 'coat', neck: 'none', glasses: 'round', hat: 'top', hatAt: [0.25, -0.02, 0, 0.82], cheek: 1,
    pal: { coat: '#1D2027', coat2: '#2A2E37', vest: '#2A2E37', shirt: '#3A3E46', tie: '#16181D', glove: '#3B2A20', trous: '#191B21', shoe: '#0D0E11', trim: '#8C9099', metal: 'silver' },
    acc: { gloves: 1 }, idle: 'cross', play: 'crisp', ch: 'knock'
  },
  crow: {
    fur: '#1B1D24', fur2: '#262A33', nose: '#2C2D33', inner: '#1B1D24', brow: '#30343F', iris: '#D8DCE8', eye: 'bead', er: 0.021, ex: 0.5, ey: 0.15, glowEye: 0.6, sheen: 0.35,
    skull: [0.95, 0.98, 1.02], snout: 'beak', ears: 'none', tail: 'feather', outfit: 'cape', neck: 'cravat', glasses: 'monocle', hat: 'top', hatAt: [0.235, -0.02, -0.06, 1], wings: 'crow', crest: 1,
    pal: { coat: '#15161B', coat2: '#7A1020', vest: '#22242C', shirt: '#EDE8E0', tie: '#EDE8E0', glove: '#EDE8E0', trous: '#16171C', shoe: '#0C0C0F', trim: '#B9BCC6', metal: 'silver' },
    acc: { hat: 1, gloves: 1, bow: 1 }, rest: { wing: 0 }, idle: 'preen', play: 'magic', ch: 'wings'
  },
  sheep: {
    fur: '#EFE5D2', fur2: '#F6EEDF', face: '#E6D8C4', nose: '#B07A80', inner: '#E8B9BE', brow: '#C9B9A2', iris: '#7A5536', eye: 'round', er: 0.03, ex: 0.42, ey: 0.11, irisBig: 0.9,
    lash: 1, skull: [1.02, 0.98, 0.98], snout: 'sheep', ears: 'sheep', tail: 'puff', outfit: 'dress', neck: 'lace', glasses: 'round', hat: 'mini', hatAt: [0.27, 0.0, 0.25, 0.7], wool: 1, headBow: 1,
    pal: { coat: '#19151B', coat2: '#2B2430', vest: '#19151B', shirt: '#F4EEE4', tie: '#121014', glove: '#F4EEE4', trous: '#F4EEE4', shoe: '#121014', trim: '#F4EEE4', metal: 'gold' },
    acc: { bow: 1 }, rest: {}, idle: 'bow', play: 'both', ch: 'tilt'
  },
  deer: {
    neckC: 2, fur: '#E9DECD', fur2: '#FFF9EF', nose: '#3A2A25', inner: '#E2B6A8', brow: '#C9B49A', iris: '#2F9E6E', eye: 'round', er: 0.026, ex: 0.46, ey: 0.13, irisBig: 0.92,
    lash: 1, bout: '#F6F0DE', skull: [0.98, 1, 1], snout: 'deer', ears: 'deer', tail: 'puff', outfit: 'frock', neck: 'jabot', glasses: 'round', hat: 'mini', hatAt: [0.26, 0.02, 0.2, 0.7], antlers: 1, mantle: 1,
    pal: { coat: '#173A2B', coat2: '#0F2A1F', vest: '#1E4434', shirt: '#F3EEDF', tie: '#F3EEDF', glove: '#F3EEDF', trous: '#132E22', shoe: '#0E1612', trim: '#E0BE6E', metal: 'gold' },
    acc: { bow: 1 }, idle: 'cuff', play: 'gentle', ch: 'raise'
  },
  owl: {
    neckC: 2, fur: '#5A3E2B', fur2: '#D3B48C', face: '#D9BE96', nose: '#3A2E28', inner: '#5A3E2B', brow: '#7A5A40', iris: '#F0A830', eye: 'big', er: 0.04, ex: 0.33, ey: 0.13, glowEye: 0.25,
    skull: [1.08, 1, 0.98], snout: 'owl', ears: 'tuft', tail: 'feather', outfit: 'vest', neck: 'bow', glasses: 'round', hat: 'top', hatAt: [0.25, -0.01, 0.0, 0.85], facedisc: 1,
    pal: { coat: '#4E4A30', coat2: '#3A3624', vest: '#4E4A30', shirt: '#EFE8DA', tie: '#6A1A22', glove: '#5A3E2B', trous: '#3A3224', shoe: '#1E1612', trim: '#C9A25A', metal: 'gold', pat: 'tweed' },
    acc: { glasses: 1, bow: 1 }, idle: 'specs', play: 'arrange', ch: 'wide'
  },
  bear: {
    fur: '#8A6343', fur2: '#D9B68E', nose: '#2A1F1A', inner: '#D9B68E', brow: '#6A4A30', iris: '#151214', eye: 'button', er: 0.024, ex: 0.4, ey: 0.11,
    claw: '#3A2A20', skull: [1.08, 1.02, 1.0], snout: 'bear', ears: 'bear', tail: 'puff', outfit: 'patch', neck: 'scarf', glasses: 'round', hat: 'mini', hatAt: [0.28, -0.01, -0.2, 0.75], stitches: 1, torso: [1.1, 1, 1.1],
    pal: { coat: '#FFFFFF', coat2: '#5A2E4E', vest: '#5A2E4E', shirt: '#E8DCC6', tie: '#7A2E3E', glove: '#8A6343', trous: '#4A3A5E', shoe: '#2A1F1A', trim: '#C9A25A', metal: 'gold', pat: 'patch' },
    acc: { bow: 1 }, rest: { e1: 0 }, idle: 'sway', play: 'clumsy', ch: 'shock'
  },
  raccoon: {
    neckC: 2, fur: '#8F8A84', fur2: '#EEEAE3', nose: '#1C1A18', inner: '#3A3632', brow: '#EEEAE3', iris: '#F2B84A', eye: 'round', er: 0.025, ex: 0.43, ey: 0.13, irisBig: 0.86, glowEye: 0.2,
    claw: '#2A2622', cheek: 1, skull: [1.05, 0.97, 1], snout: 'raccoon', ears: 'raccoon', tail: 'ringed', outfit: 'asym', neck: 'bowR', glasses: 'round', hat: 'mini', hatAt: [0.26, -0.01, 0.3, 0.75], mask: 1, whiskers: '#D8D4CC',
    pal: { coat: '#C8962E', coat2: '#24636A', vest: '#C8962E', shirt: '#F1ECE2', tie: '#B4262E', glove: '#2A2724', trous: '#3A3630', shoe: '#1C1A18', trim: '#E9DCC0', metal: 'gold' },
    acc: { bow: 1 }, idle: 'card', play: 'quick', ch: 'protest'
  },
  moth: {
    fur: '#D9D3EC', fur2: '#F7F4FF', nose: '#6A5E8A', inner: '#D9D3EC', brow: '#B9B0D6', iris: '#2A1E4A', eye: 'compound', er: 0.044, ex: 0.6, ey: 0.13, glowEye: 0.15,
    skull: [1.02, 1, 0.96], snout: 'none', ears: 'antenna', tail: 'none', outfit: 'dress', neck: 'moon', glasses: 'round', hat: 'mini', hatAt: [0.25, 0.0, 0.2, 0.7], wings: 'moth', ruff: 1, shawl: 1,
    pal: { coat: '#2C2E52', coat2: '#3C3F6E', vest: '#2C2E52', shirt: '#E9E6F7', tie: '#C9CFE2', glove: '#E9E6F7', trous: '#E9E6F7', shoe: '#1C1D33', trim: '#C9CFE2', metal: 'silver' },
    acc: { bow: 1 }, idle: 'flutter', play: 'float', ch: 'antenna'
  },
  goat: {
    fur: '#1E1B1E', fur2: '#38323A', nose: '#141214', inner: '#3E3438', brow: '#4A4248', iris: '#E8B84A', eye: 'goat', er: 0.026, ex: 0.47, ey: 0.13, glowEye: 0.5,
    bout: '#8E1424', skull: [0.98, 1.04, 1.02], snout: 'goat', ears: 'goat', tail: 'puff', outfit: 'frock', neck: 'chain', glasses: 'half', hat: 'top', hatAt: [0.255, 0.0, 0.0, 0.78], horns: 1, beard: 1,
    pal: { coat: '#130E11', coat2: '#7A0E18', vest: '#5E0B14', shirt: '#2A1418', tie: '#7A0E18', glove: '#141014', trous: '#120D10', shoe: '#0B090A', trim: '#D9B26A', metal: 'gold' },
    acc: { watch: 1, bow: 1 }, idle: 'drum', play: 'steady', ch: 'rise'
  }
};

/* 皮膚：覆蓋服裝顏色、布紋、配飾預設 */
const SKIN = {
  classic: {},
  noble: { pal: { coat: '#FFFFFF', coat2: '#C9A25A', vest: '#1A1416', shirt: '#EDE3D0', tie: '#D9B26A', trous: '#110E10', shoe: '#0B090A', trim: '#D9B26A', metal: 'gold', pat: 'damask' }, epaulet: 1, acc: { bow: 1 } },
  astro: { pal: { coat: '#FFFFFF', coat2: '#E8C77A', vest: '#0E1430', shirt: '#D8D2F0', tie: '#E8C77A', trous: '#0D1230', shoe: '#0A0C1C', trim: '#E8C77A', metal: 'gold', pat: 'stars' }, mantle: 1, star: 1, hat: 'astro', acc: { hat: 1 } },
  jester: { pal: { coat: '#FFFFFF', coat2: '#141014', vest: '#141014', shirt: '#F2EEE6', tie: '#F2EEE6', trous: '#141014', shoe: '#7A1020', trim: '#E8C27A', metal: 'gold', pat: 'harlequin' }, ruffle: 1, hat: 'jester', acc: { hat: 1 } },
  tea: { pal: { coat: '#FFFFFF', coat2: '#F4F0EA', vest: '#F4F0EA', shirt: '#FFFFFF', tie: '#8DB6E2', trous: '#E9EEF5', shoe: '#2A3550', trim: '#C9D2DE', metal: 'silver', pat: 'stripes' }, hat: 'mini', acc: { hat: 1, bow: 1 } },
  neon: { pal: { coat: '#FFFFFF', coat2: '#2EF2DC', vest: '#0B0D14', shirt: '#14161E', tie: '#FF3D8B', trous: '#0B0D14', shoe: '#08090D', trim: '#2EF2DC', metal: 'chrome', pat: 'neon' }, neonTrim: 1, glasses: 'visor', acc: { glasses: 1 } },
  masq: { pal: { coat: '#FFFFFF', coat2: '#E2C075', vest: '#3A0E1A', shirt: '#F2E8D8', tie: '#E2C075', trous: '#1E0A10', shoe: '#0E0608', trim: '#E2C075', metal: 'gold', pat: 'brocade' }, acc: { mask: 1, bow: 1 } }
};

function normalize(look) {
  look = look && typeof look === 'object' ? look : {};
  const id = IDS.indexOf(look.id) >= 0 ? look.id : 'rabbit';
  const skin = SKINS.indexOf(look.skin) >= 0 ? look.skin : 'classic';
  const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : '');
  const acc = {}, a0 = look.acc || {};
  ACC_KEYS.forEach((k) => { if (a0[k] === true || a0[k] === false) acc[k] = a0[k]; });
  return { id, skin, fur: hex(look.fur), eye: hex(look.eye), acc };
}
/* 這個形象實際上戴了哪些配飾（角色預設 → 皮膚預設 → 玩家開關） */
function accOf(look) {
  const L = normalize(look), sp = SP[L.id], sk = SKIN[L.skin] || {}, out = {};
  ACC_KEYS.forEach((k) => { out[k] = L.acc[k] != null ? L.acc[k] : (sk.acc && sk.acc[k] != null ? !!sk.acc[k] : !!(sp.acc && sp.acc[k])); });
  return out;
}

/* ───────────────────────── 布紋貼圖（共用） ───────────────────────── */
const texCache = new Map();
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
function tex(name) {
  if (texCache.has(name)) return texCache.get(name);
  const c = cv(256), g = c.getContext('2d');
  const S = 256;
  const star4 = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, rr = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  const wrapDraw = (fn) => { for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { g.save(); g.translate(dx * S, dy * S); fn(); g.restore(); } };
  if (name === 'damask') {
    g.fillStyle = '#120E11'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(201,162,90,.85)'; g.lineWidth = 2.2; g.fillStyle = 'rgba(201,162,90,.85)';
    const motif = (x, y, s) => {
      g.save(); g.translate(x, y); g.scale(s, s);
      for (const sx of [-1, 1]) {
        g.save(); g.scale(sx, 1); g.beginPath();
        g.moveTo(0, -44); g.bezierCurveTo(18, -30, 26, -8, 10, 6); g.bezierCurveTo(26, 4, 34, 22, 18, 34); g.bezierCurveTo(10, 40, 4, 40, 0, 48);
        g.stroke(); g.beginPath(); g.moveTo(6, -16); g.bezierCurveTo(16, -10, 16, 0, 6, 2); g.stroke();
        g.beginPath(); g.arc(22, 18, 3, 0, TAU); g.fill(); g.restore();
      }
      g.beginPath(); g.moveTo(0, -12); g.lineTo(6, 0); g.lineTo(0, 12); g.lineTo(-6, 0); g.closePath(); g.fill();
      g.restore();
    };
    wrapDraw(() => { motif(64, 64, 1); motif(192, 192, 1); });
  } else if (name === 'stars') {
    const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#1B2556'); gr.addColorStop(1, '#121A44'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(232,199,122,' + (0.35 + rnd() * 0.5) + ')'; g.beginPath(); g.arc(rnd() * S, rnd() * S, 0.8 + rnd() * 1.1, 0, TAU); g.fill(); }
    wrapDraw(() => { for (let i = 0; i < 9; i++) { const x = (i * 97 + 31) % S, y = (i * 61 + 17) % S; star4(x, y, 7 + (i % 3) * 3, 'rgba(240,206,128,.95)'); } });
    g.strokeStyle = 'rgba(232,199,122,.6)'; g.lineWidth = 1.6;
    wrapDraw(() => { g.beginPath(); g.arc(200, 70, 12, 0.6, 5.1); g.stroke(); g.beginPath(); g.arc(60, 200, 10, 2.2, 6.8); g.stroke(); });
  } else if (name === 'harlequin') {
    g.fillStyle = '#141014'; g.fillRect(0, 0, S, S);
    const d = S / 4;
    for (let i = -1; i <= 4; i++) for (let j = -1; j <= 4; j++) {
      if ((i + j) % 2) continue;
      g.fillStyle = '#A3172A'; g.beginPath(); const x = i * d + (j % 2 ? d / 2 : 0), y = j * d / 2 * 2;
      g.moveTo(x + d / 2, y); g.lineTo(x + d, y + d / 2); g.lineTo(x + d / 2, y + d); g.lineTo(x, y + d / 2); g.closePath(); g.fill();
    }
    g.strokeStyle = 'rgba(232,194,122,.9)'; g.lineWidth = 1.5;
    for (let k = -4; k <= 8; k++) { g.beginPath(); g.moveTo(k * d / 2 * 2, 0); g.lineTo(k * d / 2 * 2 + S, S); g.stroke(); g.beginPath(); g.moveTo(k * d / 2 * 2, 0); g.lineTo(k * d / 2 * 2 - S, S); g.stroke(); }
  } else if (name === 'stripes') {
    g.fillStyle = '#F5F2EC'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 8; i++) { g.fillStyle = '#9FC3E6'; g.fillRect(i * 32, 0, 14, S); g.fillStyle = 'rgba(160,140,200,.55)'; g.fillRect(i * 32 + 21, 0, 2, S); }
  } else if (name === 'neon') {
    g.fillStyle = '#0A0C12'; g.fillRect(0, 0, S, S);
    g.lineWidth = 2.4; g.lineCap = 'round';
    const line = (c, pts) => { g.strokeStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
    line('#2EF2DC', [[0, 40], [70, 40], [100, 70], [256, 70]]); line('#2EF2DC', [[30, 256], [30, 170], [60, 140], [140, 140], [170, 110], [170, 0]]);
    line('#FF3D8B', [[0, 210], [110, 210], [130, 230], [256, 230]]); line('#FF3D8B', [[220, 0], [220, 120], [256, 150]]);
    g.fillStyle = '#2EF2DC'; [[100, 70], [60, 140], [170, 110]].forEach((p) => { g.beginPath(); g.arc(p[0], p[1], 4, 0, TAU); g.fill(); });
  } else if (name === 'brocade') {
    g.fillStyle = '#3A0E1A'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(226,192,117,.9)'; g.fillStyle = 'rgba(226,192,117,.9)'; g.lineWidth = 2;
    const med = (x, y) => {
      g.save(); g.translate(x, y);
      for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.beginPath(); g.ellipse(0, -20, 6, 14, 0, 0, TAU); g.stroke(); }
      g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill(); g.beginPath(); g.arc(0, 0, 38, 0, TAU); g.stroke(); g.restore();
    };
    wrapDraw(() => { med(64, 64); med(192, 192); });
    wrapDraw(() => { [[192, 64], [64, 192]].forEach((p) => star4(p[0], p[1], 9, 'rgba(226,192,117,.85)')); });
  } else if (name === 'patch') {
    const cols = ['#6B3A6E', '#2F6D6A', '#B88A2E', '#9A4A2E', '#2E3A6A', '#7A2E3E'];
    const n = 4, d = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = cols[(i * 3 + j * 5) % cols.length]; g.fillRect(i * d, j * d, d, d);
      g.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 0; k < 6; k++) g.fillRect(i * d, j * d + k * 11, d, 4);
    }
    g.strokeStyle = 'rgba(240,226,200,.85)'; g.lineWidth = 2.2; g.setLineDash([6, 5]);
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * d + 4, 0); g.lineTo(i * d + 4, S); g.stroke(); g.beginPath(); g.moveTo(0, i * d + 4); g.lineTo(S, i * d + 4); g.stroke(); }
  } else if (name === 'tweed') {
    g.fillStyle = '#4E4A30'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 8) for (let x = 0; x < S; x += 8) {
      const k = ((x / 8 + y / 8) % 4 < 2);
      g.fillStyle = k ? 'rgba(30,26,14,.35)' : 'rgba(150,140,100,.18)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8, y + 4); g.lineTo(x + 8, y + 8); g.lineTo(x, y + 4); g.fill();
    }
    g.strokeStyle = 'rgba(160,60,50,.45)'; g.lineWidth = 2;
    for (let i = 0; i < S; i += 64) { g.beginPath(); g.moveTo(i + 20, 0); g.lineTo(i + 20, S); g.stroke(); g.beginPath(); g.moveTo(0, i + 20); g.lineTo(S, i + 20); g.stroke(); }
  } else if (name === 'mothwing') {
    g.clearRect(0, 0, S, S);
    const gr = g.createRadialGradient(40, 128, 10, 60, 128, 230);
    gr.addColorStop(0, 'rgba(250,248,255,.95)'); gr.addColorStop(0.45, 'rgba(206,198,240,.8)'); gr.addColorStop(0.85, 'rgba(150,160,220,.55)'); gr.addColorStop(1, 'rgba(120,130,200,.35)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; g.beginPath(); g.moveTo(8, 128); g.quadraticCurveTo(110, 128 + Math.sin(a) * 60, 8 + Math.cos(a) * 250, 128 + Math.sin(a) * 250); g.stroke(); }
    g.fillStyle = 'rgba(70,60,130,.65)'; g.beginPath(); g.ellipse(150, 120, 24, 22, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,250,220,.95)'; g.beginPath(); g.arc(156, 116, 13, 0, TAU); g.fill();
    g.fillStyle = 'rgba(70,60,130,.95)'; g.beginPath(); g.arc(162, 112, 11, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 120, 0, TAU); g.stroke();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
  t.userData.lmShared = true;
  texCache.set(name, t);
  return t;
}

/* ───────────────────────── GPU 蒙皮材質 ───────────────────────── */
const SKIN_V = `
attribute vec3 sk;
attribute vec4 mr;
attribute vec2 dt;
varying vec4 vMR;
varying vec2 vDt;
varying vec3 vLmP;
uniform mat4 uB[${NB}];
mat4 lmSkin() { return uB[int(sk.x + 0.5)] * (1.0 - sk.z) + uB[int(sk.y + 0.5)] * sk.z; }
`;
/* 表面細節（不用貼圖、不加繪製次數）：在綁定姿勢的座標上算程序噪聲，毛＝一簇簇往下順的毛流，布＝斜紋織紋。
   用螢幕上的變化率自動淡出，遠看不會閃爍；高度差用螢幕空間微分推回法線（同 three 的 bump 做法）。 */
const DETAIL_F = `
varying vec2 vDt;
varying vec3 vLmP;
float lmH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lmN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lmH3(i), lmH3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(lmH3(i + vec3(0.0, 1.0, 0.0)), lmH3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(lmH3(i + vec3(0.0, 0.0, 1.0)), lmH3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(lmH3(i + vec3(0.0, 1.0, 1.0)), lmH3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float lmDetail(vec3 p, float type) {
  if (type < 1.5) {
    vec3 q1 = p * vec3(120.0, 34.0, 120.0), q2 = p * vec3(330.0, 85.0, 330.0) + 11.3;
    float f1 = 1.0 - smoothstep(0.45, 1.1, length(fwidth(q1))), f2 = 1.0 - smoothstep(0.45, 1.1, length(fwidth(q2)));
    return (lmN(q1) - 0.5) * 0.0016 * f1 + (lmN(q2) - 0.5) * 0.0007 * f2;
  }
  vec2 a = vec2(p.y + p.x + p.z, p.y - p.x - p.z) * 2100.0;
  float fa = 1.0 - smoothstep(1.2, 2.6, max(length(fwidth(a.x)), length(fwidth(a.y))));
  vec2 b = vec2(p.y * 2.0 + p.x + p.z) * 260.0;
  float fb = 1.0 - smoothstep(1.2, 2.6, length(fwidth(b.x)));
  return (sin(a.x) * 0.6 + sin(a.y) * 0.4) * 0.00016 * fa + sin(b.x) * 0.00012 * fb;
}
vec3 lmPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 vSigmaX = dFdx(surf_pos), vSigmaY = dFdy(surf_pos), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDir;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
`;
// 斜紋領帶（repp tie）：細的暖金斜條，太遠（條紋比像素還細）就淡掉
const LM_STRIPE = '\nif (vDt.x > 2.5) { float lmU = (vLmP.y + vLmP.x * 0.85) * 64.0, lmS = fract(lmU), lmW = max(fwidth(lmU), 1e-4); float lmM = smoothstep(0.0, lmW * 1.5, lmS) * (1.0 - smoothstep(0.26 - lmW * 1.5, 0.26, lmS)) * (1.0 - smoothstep(0.25, 0.5, lmW)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.27, 0.1), lmM * 0.55); }';
function skinMat(u, kind, o) {
  o = o || {};
  const m = kind === 'depth' ? new T.MeshDepthMaterial() : new T.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, map: o.map || null, transparent: !!o.transparent, side: o.side || T.FrontSide,
    depthWrite: o.depthWrite !== false, alphaTest: o.alphaTest || 0
  });
  if (o.emissiveMap) { m.emissive = new T.Color('#ffffff'); m.emissiveMap = o.emissiveMap; m.emissiveIntensity = o.emissiveIntensity || 0.8; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uB = u.bones; sh.uniforms.uGlow = u.glow;
    let vs = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_V);
    if (kind === 'depth') vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (lmSkin() * vec4(transformed, 1.0)).xyz;');
    else {
      vs = vs.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 lmM = lmSkin(); objectNormal = mat3(lmM) * objectNormal; vMR = mr; vDt = dt; vLmP = position;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (lmM * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMR;\nuniform float uGlow;' + (u.detail ? DETAIL_F : ''))
        .replace('#include <color_fragment>', '#include <color_fragment>' + (u.detail ? '\nfloat lmHd = lmDetail(vLmP, vDt.x) * vDt.y; diffuseColor.rgb *= 1.0 + clamp(lmHd * (vDt.x < 1.5 ? 220.0 : 500.0), -0.22, 0.14);' + LM_STRIPE : ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (u.detail ? '\nnormal = lmPerturb(-vViewPosition, normal, vec2(dFdx(lmHd), dFdy(lmHd)), faceDirection);' : ''))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMR.y;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.x;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float lmF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4); totalEmissiveRadiance += diffuseColor.rgb * (vMR.z * (1.0 + uGlow) + lmF * vMR.w); }');
    }
    sh.vertexShader = vs;
  };
  m.customProgramCacheKey = () => 'lmav:' + kind + (u.detail ? ':det' : '') + (o.map ? ':map' : '') + (o.emissiveMap ? ':em' : '') + (o.transparent ? ':tr' : '');
  m.userData.w3dKeep = true;
  return m;
}

/* ───────────────────────── 幾何小工具 ───────────────────────── */
const _e = new T.Euler(), _m = new T.Matrix4();
function xf(g, p, r, s) {
  if (s) g.scale(s[0], s[1], s[2]);
  if (r) { _e.set(r[0] || 0, r[1] || 0, r[2] || 0, r[3] || 'XYZ'); g.applyMatrix4(_m.makeRotationFromEuler(_e)); }
  if (p) g.translate(p[0], p[1], p[2]);
  return g;
}
// 讓 geometry 的 +Y 軸對準 dir（用在眼睛、鼻子這類朝某個方向的零件）
function aim(g, dir) { const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()); g.applyQuaternion(q); return g; }
const sph = (rx, ry, rz, ws, hs, o) => { o = o || {}; const g = new T.SphereGeometry(1, ws || 20, hs || 14, o.ps || 0, o.pl || TAU, o.ts || 0, o.tl || PI); g.scale(rx, ry == null ? rx : ry, rz == null ? rx : rz); return g; };
const cap = (r, len, rs, cs) => new T.CapsuleGeometry(r, len, cs || 4, rs || 10);
const cyl = (rt, rb, h, rs, open) => new T.CylinderGeometry(rt, rb, h, rs || 16, 1, !!open);
const cone = (r, h, rs) => new T.ConeGeometry(r, h, rs || 12);
const tor = (R, r, rs, ts, arc) => new T.TorusGeometry(R, r, rs || 8, ts || 24, arc || TAU);

/* 管子：沿著曲線走，每一圈的半徑可以變（rf(t) → r 或 [a, b] 橢圓），回傳 geometry（userData.t＝每個頂點在管子上的位置 0..1） */
function tube(pts, rf, o) {
  o = o || {};
  const segs = o.segs || 20, rs = o.rs || 10;
  const curve = new T.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(p[0], p[1], p[2]))), false, 'catmullrom', 0.5);
  const fr = curve.computeFrenetFrames(segs, false);
  const pos = [], nor = [], uv = [], tt = [], idx = [];
  const P = new T.Vector3(), N = new T.Vector3(), Bn = new T.Vector3(), tmp = new T.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; curve.getPointAt(t, P);
    N.copy(fr.normals[i]); Bn.copy(fr.binormals[i]);
    if (o.roll) { const a = o.roll * t; const c = Math.cos(a), s = Math.sin(a); tmp.copy(N).multiplyScalar(c).addScaledVector(Bn, s); Bn.multiplyScalar(c).addScaledVector(N, -s); N.copy(tmp); }
    let r = rf(t); const a = Array.isArray(r) ? r[0] : r, b = Array.isArray(r) ? r[1] : r;
    for (let j = 0; j <= rs; j++) {
      const v = j / rs * TAU + (o.phase || 0), c = Math.cos(v), s = Math.sin(v);
      pos.push(P.x + N.x * c * a + Bn.x * s * b, P.y + N.y * c * a + Bn.y * s * b, P.z + N.z * c * a + Bn.z * s * b);
      tmp.copy(N).multiplyScalar(c * b).addScaledVector(Bn, s * a).normalize();
      nor.push(tmp.x, tmp.y, tmp.z); uv.push(j / rs, t); tt.push(t);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rs; j++) {
    const a = i * (rs + 1) + j, b = a + rs + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const addCap = (end) => {
    const t = end ? 1 : 0; curve.getPointAt(t, P); const T0 = curve.getTangentAt(t).multiplyScalar(end ? 1 : -1);
    const ci = pos.length / 3; const r = rf(t), ra = Array.isArray(r) ? Math.max(r[0], r[1]) : r;
    pos.push(P.x + T0.x * ra * 0.6, P.y + T0.y * ra * 0.6, P.z + T0.z * ra * 0.6); nor.push(T0.x, T0.y, T0.z); uv.push(0.5, t); tt.push(t);
    const ring = (end ? segs : 0) * (rs + 1);
    for (let j = 0; j < rs; j++) { if (end) idx.push(ring + j, ring + j + 1, ci); else idx.push(ring + j + 1, ring + j, ci); }
  };
  if (o.cap0) addCap(false);
  if (o.cap1) addCap(true);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.userData.t = new Float32Array(tt);
  return g;
}
/* 車削：profile [[r, y]…]，正面可以留開口 gap(y)（半角，弧度），sz＝前後壓扁比例，cz＝中心的 z */
function lathe(prof, segs, gap, sz, cz, o) {
  o = o || {};
  if (prof[0][1] > prof[prof.length - 1][1]) prof = prof.slice().reverse();   // 由下往上排，正面才會朝外
  const n = prof.length, pos = [], nor = [], uv = [], idx = [];
  const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const tot = L[n - 1] || 1, sx = o.sx || 1;
  for (let i = 0; i < n; i++) {
    const r = prof[i][0], y = prof[i][1];
    const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)];
    let dr = b[0] - a[0], dy = b[1] - a[1]; const dl = Math.hypot(dr, dy) || 1; dr /= dl; dy /= dl;
    const nr = dy, ny = -dr;
    const g0 = gap ? gap(y) : 0, closed = g0 <= 0.0001, p0 = closed ? PI : g0, span = closed ? TAU : TAU - 2 * g0;
    for (let j = 0; j <= segs; j++) {
      const ph = p0 + span * j / segs, s = Math.sin(ph), c = Math.cos(ph);
      pos.push(s * r * sx, y, c * r * sz + cz);
      const nx = s * nr / sx, nz = c * nr / sz, k = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / k, ny / k, nz / k); uv.push(j / segs, L[i] / tot);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * (segs + 1) + j, b = a + segs + 1;
    if (o.flip) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// 平面形狀擠出薄片（羽毛、翅膀、領結、星星）
function slab(shape, depth, o) {
  o = o || {};
  const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: !!o.bevel, bevelThickness: o.bevel || 0, bevelSize: o.bevel || 0, bevelSegments: 2, curveSegments: o.curve || 10 });
  g.translate(0, 0, -depth / 2);
  return g;
}
function shapeOf(pts, smooth) {
  const s = new T.Shape();
  if (smooth) { s.moveTo(pts[0][0], pts[0][1]); s.splineThru(pts.slice(1).map((p) => new T.Vector2(p[0], p[1]))); s.closePath(); return s; }
  pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); s.closePath(); return s;
}
function starShape(r1, r2, n) { const pts = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU + PI / 2, r = i % 2 ? r2 : r1; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return shapeOf(pts); }

/* ───────────────────────── 組裝器：零件 → 依材質合成 ───────────────────────── */
function Builder(bind) {
  const parts = { base: [], cloth: [], wing: [] };
  const C = new T.Color(), C2 = new T.Color();
  // g 的座標以骨頭 b 的綁定位置為原點（o.abs＝已經是模型座標）
  function add(g, o) {
    o = o || {};
    const b = o.b | 0, b2 = o.b2 == null ? b : o.b2;
    if (!o.abs) { const p = bind[b]; g.translate(p.x, p.y, p.z); }
    if (o.mirror) { g.scale(-1, 1, 1); flipWinding(g); }
    if (!g.index) { const n = g.attributes.position.count, ix = []; for (let i = 0; i < n; i++) ix.push(i); g.setIndex(ix); }
    if (!g.attributes.normal) g.computeVertexNormals();
    Object.keys(g.attributes).forEach((k) => { if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); });
    const n = g.attributes.position.count, P = g.attributes.position, tArr = g.userData.t;
    if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(n * 2), 2));
    else if (o.uv) { const U = g.attributes.uv; for (let i = 0; i < n; i++) U.setXY(i, U.getX(i) * o.uv[0], U.getY(i) * o.uv[1]); }
    const col = new Float32Array(n * 3), mr = new Float32Array(n * 4), sk = new Float32Array(n * 3), dt = new Float32Array(n * 2);
    let kind = o.k || 'base', dtT = o.dt === 'fur' ? 1 : o.dt === 'fab' ? 2 : o.dt === 'stripe' ? 3 : 0;
    if (kind === 'fab') { kind = 'base'; if (!o.dt) dtT = 2; } else if (kind === 'cloth' && !o.dt) dtT = 2;
    const dtA = dtT ? (o.dta == null ? 1 : o.dta) : 0;
    C.set(o.c || '#ffffff');
    const M = o.m || 0, R = o.r == null ? 0.72 : o.r, E = o.e || 0, F = o.f || 0;
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), t = tArr ? tArr[i] : 0;
      if (o.cf) { const r = o.cf(x, y, z, t, i); if (r) { C2.set(r); col[i * 3] = C2.r; col[i * 3 + 1] = C2.g; col[i * 3 + 2] = C2.b; } else { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; } }
      else { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
      mr[i * 4] = M; mr[i * 4 + 1] = R; mr[i * 4 + 2] = E; mr[i * 4 + 3] = F; dt[i * 2] = dtT; dt[i * 2 + 1] = dtA;
      if (o.ef) mr[i * 4 + 2] = o.ef(x, y, z, t);
      if (o.w) { const r = o.w(x, y, z, t); sk[i * 3] = r[0]; sk[i * 3 + 1] = r[1]; sk[i * 3 + 2] = r[2]; }
      else { sk[i * 3] = b; sk[i * 3 + 1] = b2; sk[i * 3 + 2] = o.wt || 0; }
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('mr', new T.BufferAttribute(mr, 4)); g.setAttribute('sk', new T.BufferAttribute(sk, 3)); g.setAttribute('dt', new T.BufferAttribute(dt, 2));
    parts[kind].push(g);
    return g;
  }
  function done() {
    const out = {};
    for (const k in parts) {
      if (!parts[k].length) continue;
      const m = T.mergeGeometries(parts[k], false);
      parts[k].forEach((g) => g.dispose());
      if (!m) continue;
      m.boundingSphere = new T.Sphere(V(0, 0.35, 0.05), 1.25);
      m.boundingBox = new T.Box3(V(-0.9, -0.7, -0.8), V(0.9, 1.4, 0.9));
      out[k] = m;
    }
    return out;
  }
  return { add, done };
}
function flipWinding(g) {
  if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.index.needsUpdate = true; }
  const N = g.attributes.normal; if (N) for (let i = 0; i < N.count; i++) N.setX(i, -N.getX(i));
}

/* ───────────────────────── 骨架與綁定位置 ───────────────────────── */
function makeSkeleton(L) {
  const bind = new Array(NB), par = new Array(NB).fill(-1);
  const set = (i, p, v) => { bind[i] = v.clone ? v.clone() : V(v[0], v[1], v[2]); par[i] = p; };
  set(B.base, -1, [0, 0, 0]);
  set(B.hips, B.base, [0, 0.06, -0.03]);
  set(B.spine, B.hips, [0, 0.18, -0.03]);
  set(B.chest, B.spine, [0, 0.32, -0.03]);
  set(B.neck, B.chest, [0, 0.44, -0.02]);
  set(B.head, B.neck, [0, HEAD_Y, -0.005]);
  const H = bind[B.head];
  const hp = (v) => V(H.x + v.x, H.y + v.y, H.z + v.z);
  set(B.earL, B.head, hp(L.ear)); set(B.earL2, B.earL, hp(L.ear2));
  set(B.earR, B.head, hp(L.ear.clone().setX(-L.ear.x))); set(B.earR2, B.earR, hp(L.ear2.clone().setX(-L.ear2.x)));
  set(B.eyeL, B.head, hp(L.eye)); set(B.eyeR, B.head, hp(L.eye.clone().setX(-L.eye.x)));
  set(B.browL, B.head, hp(L.brow)); set(B.browR, B.head, hp(L.brow.clone().setX(-L.brow.x)));
  set(B.mouth, B.head, hp(L.mouth)); set(B.mouthO, B.head, hp(L.mouth));
  for (const s of [1, -1]) {
    const up = s > 0 ? B.upL : B.upR, fo = s > 0 ? B.foL : B.foR, ha = s > 0 ? B.haL : B.haR, pr = s > 0 ? B.propL : B.propR;
    set(up, B.chest, [SH.x * s, SH.y, SH.z]); set(fo, up, [SH.x * s, SH.y - ARM_A, SH.z]); set(ha, fo, [SH.x * s, SH.y - ARM_A - ARM_B, SH.z]);
    set(pr, ha, [SH.x * s, SH.y - ARM_A - ARM_B - 0.04, SH.z]);
  }
  set(B.t1, B.hips, L.tail[0]); set(B.t2, B.t1, L.tail[1]); set(B.t3, B.t2, L.tail[2]);
  set(B.wingL, B.chest, L.wing); set(B.wingR, B.chest, L.wing.clone().setX(-L.wing.x));
  set(B.chestP, B.chest, [0.07, 0.24, 0.09]);
  const bones = bind.map(() => new T.Object3D());
  bones.forEach((o, i) => { const p = par[i]; if (p >= 0) { bones[p].add(o); o.position.copy(bind[i]).sub(bind[p]); } else o.position.copy(bind[i]); });
  return { bones, bind };
}

/* ───────────────────────── 頭部版型（每個角色的錨點） ───────────────────────── */
function layoutOf(sp) {
  const s = sp.skull, R = 0.13;
  const ed = V(sp.ex, sp.ey, Math.sqrt(Math.max(0.05, 1 - sp.ex * sp.ex - sp.ey * sp.ey))).normalize();
  const eye = V(ed.x * R * s[0] * 0.93, HC + ed.y * R * s[1] * 0.93, ed.z * R * s[2] * 0.93);
  const EARS = {
    rabbit: [[0.046, 0.25, -0.02], [0.046, 0.385, -0.035]], cat: [[0.07, 0.235, -0.01], [0.075, 0.29, -0.015]], fox: [[0.07, 0.24, -0.015], [0.078, 0.31, -0.02]],
    wolf: [[0.072, 0.235, -0.02], [0.078, 0.3, -0.025]], sheep: [[0.118, 0.17, -0.01], [0.17, 0.15, -0.01]], deer: [[0.1, 0.215, -0.035], [0.15, 0.24, -0.04]],
    bear: [[0.085, 0.235, -0.015], [0.09, 0.27, -0.015]], raccoon: [[0.08, 0.235, -0.015], [0.085, 0.285, -0.02]], tuft: [[0.07, 0.25, 0.0], [0.09, 0.3, 0.0]],
    antenna: [[0.035, 0.262, 0.035], [0.07, 0.36, 0.05]], goat: [[0.115, 0.175, -0.01], [0.175, 0.15, -0.005]], none: [[0.06, 0.24, 0], [0.06, 0.28, 0]]
  };
  const e = EARS[sp.ears] || EARS.none;
  const MOUTH = { bun: [0, 0.088, 0.12], cat: [0, 0.098, 0.116], fox: [0, 0.085, 0.16], wolf: [0, 0.075, 0.165], beak: [0, 0.1, 0.13], sheep: [0, 0.07, 0.122], deer: [0, 0.078, 0.15], owl: [0, 0.086, 0.11], bear: [0, 0.07, 0.135], raccoon: [0, 0.082, 0.148], none: [0, 0.088, 0.116], goat: [0, 0.058, 0.15] };
  const m = MOUTH[sp.snout] || MOUTH.none;
  const TAILS = {
    cat: [[0, 0.07, -0.15], [0.16, 0.03, -0.19], [0.3, 0.1, -0.14]], fox: [[0, 0.07, -0.14], [0.16, 0.05, -0.17], [0.28, 0.1, -0.06]],
    wolf: [[0, 0.07, -0.14], [0.16, 0.03, -0.17], [0.29, -0.08, -0.07]], ringed: [[0, 0.07, -0.14], [0.16, 0.05, -0.17], [0.28, 0.1, -0.06]],
    feather: [[0, 0.08, -0.15], [0, 0.0, -0.2], [0, -0.08, -0.22]], puff: [[0, 0.07, -0.15], [0, 0.07, -0.18], [0, 0.07, -0.2]], none: [[0, 0.07, -0.15], [0, 0.07, -0.18], [0, 0.07, -0.2]]
  };
  const tl = TAILS[sp.tail] || TAILS.none;
  return {
    R, ed, eye, brow: eye.clone().add(V(0.004, sp.er * 1.55 + 0.006, 0.006)), ear: V(e[0][0], e[0][1], e[0][2]), ear2: V(e[1][0], e[1][1], e[1][2]),
    mouth: V(m[0], m[1], m[2]), tail: tl.map((p) => V(p[0], p[1], p[2])),
    wing: sp.wings === 'moth' ? V(0.05, 0.4, -0.13) : V(0.1, 0.42, -0.12)
  };
}

/* ───────────────────────── 建模 ───────────────────────── */
const TORSO = [[0.0, -0.004], [0.122, 0.0], [0.148, 0.03], [0.153, 0.08], [0.144, 0.15], [0.141, 0.2], [0.151, 0.27], [0.164, 0.33], [0.169, 0.38], [0.16, 0.414], [0.13, 0.44], [0.09, 0.458], [0.055, 0.468], [0.045, 0.49]];
const METAL = { gold: ['#E2BE6E', 1, 0.28], silver: ['#D8DCE4', 1, 0.24], chrome: ['#E8F0F6', 1, 0.12] };

function buildAvatar(look, opts) {
  opts = opts || {};
  const L0 = normalize(look), sp = SP[L0.id], skin = SKIN[L0.skin] || {}, acc = accOf(L0);
  const pal = Object.assign({}, sp.pal, skin.pal || {});
  if (L0.skin === 'classic' && sp.pal.pat) pal.pat = sp.pal.pat;
  const fur = L0.fur || sp.fur;
  const furC = new T.Color(fur), fur2 = L0.fur ? '#' + furC.clone().lerp(new T.Color('#ffffff'), 0.55).getHexString() : sp.fur2;
  const browC = L0.fur ? '#' + furC.clone().multiplyScalar(0.7).getHexString() : sp.brow;
  const iris = L0.eye || sp.iris;
  const met = METAL[pal.metal] || METAL.gold;
  const q = opts.lowQ ? 0.65 : 1, Q = (n) => Math.max(5, Math.round(n * q));
  const Lt = layoutOf(sp);
  const { bones, bind } = makeSkeleton(Lt);
  const bld = Builder(bind), add = bld.add;
  const H = B.head, HB = bind[B.head];
  const furF = sp.sheen ? 0.25 : 0.42;       // 絨毛的邊緣光
  const pat = pal.pat ? tex(pal.pat) : null;
  const clothK = pat ? 'cloth' : 'fab';
  const coatC = pat ? '#ffffff' : pal.coat;
  const metalO = (extra) => Object.assign({ c: met[0], m: met[1], r: met[2] }, extra || {});
  const furO = (extra) => Object.assign({ c: fur, r: sp.sheen ? 0.42 : 0.82, f: furF, m: sp.sheen ? 0.25 : 0, dt: 'fur', dta: sp.sheen ? 0.55 : sp.stitches ? 0.6 : 1 }, extra || {});

  /* ── 頭 ── */
  const s = sp.skull, R = Lt.R;
  const headCf = (() => {
    if (sp.mask) return (x, y, z) => { const hy = y - HB.y - Lt.eye.y, ax = Math.abs(x - HB.x); if (z - HB.z > 0.02 && Math.abs(hy + ax * 0.15) < 0.03 + ax * 0.12 && ax < 0.115) return '#26231F'; if (z - HB.z > 0.06 && y - HB.y < Lt.eye.y - 0.04) return fur2; return null; };
    // 夜梟的臉盤：兩個圍著眼睛的圓（中間眉心留一道深色羽毛的 V），下巴一片淺色，其他是深棕羽毛——不是一整片膚色的「人臉」
    if (sp.facedisc) return (x, y, z) => { const dz = z - HB.z, dy = y - HB.y - HC, ax = Math.abs(x); if (dz < 0.02) return null; const d = Math.hypot(ax - 0.05, dy - 0.012); if (d < 0.066 && !(ax < 0.012 + (dy - 0.01) * 0.5 && dy > 0.01)) return d > 0.057 ? '#3A281C' : sp.face; return dy < -0.045 && ax < 0.085 ? sp.fur2 : null; };
    if (sp.snout === 'fox' || sp.snout === 'wolf') return (x, y, z) => { const dz = z - HB.z, dy = y - HB.y; return dz > 0.04 && dy < 0.115 ? fur2 : null; };
    if (sp.snout === 'sheep') return (x, y, z) => (z - HB.z > 0.03 && y - HB.y < 0.2 ? sp.face : null);
    return null;
  })();
  {
    const g = sph(R, R, R, Q(36), Q(26)), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const k = clamp(-y / R, 0, 1);
      x *= s[0] * (1 - 0.12 * k * k); y *= s[1] * (y < 0 ? 0.92 : 1); z *= s[2] * (1 - 0.06 * k);
      if (z > 0 && y < 0) z += 0.012 * k;           // 下巴略往前
      P.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); g.translate(0, HC, 0);
    add(g, furO({ b: H, cf: headCf }));
  }
  // 臉頰／嘴套／鼻子
  const SN = sp.snout;
  // 吻部的實心橢球（頭骨座標）：人中線、鬍鬚根要「貼」在表面上，不能穿進去
  const solids = []; let noseB = null;
  const inSolid = (p) => solids.some((o) => { const d = p.clone().sub(o.c).applyAxisAngle(V(1, 0, 0), -o.a); return (d.x / o.r[0]) ** 2 + (d.y / o.r[1]) ** 2 + (d.z / o.r[2]) ** 2 < 1; });
  const lift = (p, gap) => { for (let i = 0; i < 60 && inSolid(p); i++) p.z += 0.0008; p.z += gap == null ? 0.0008 : gap; return p; };
  const nostrils = (tip, nr, ny) => {
    for (const sx of [1, -1]) { const g = sph(nr * 0.3, nr * 0.16, nr * 0.16, 10, 6); g.rotateZ(sx * 0.5); g.translate(tip.x + sx * nr * 0.42, tip.y - nr * 0.12 * ny, tip.z + nr * 0.62); add(g, { b: H, c: '#0A0708', r: 0.55 }); }
    add(xf(sph(nr * 0.32, nr * 0.13, nr * 0.1, 10, 6), [tip.x - nr * 0.12, tip.y + nr * 0.46 * ny, tip.z + nr * 0.56], [-0.55, 0, 0]), { b: H, c: '#BDB6C2', e: 0.28, r: 0.12 });
  };
  if (SN === 'bun' || SN === 'cat') {
    const r = SN === 'bun' ? 0.038 : 0.034;
    for (const sx of [1, -1]) { add(sph(r, r * 0.86, r * 0.8, Q(16), Q(12)).translate(sx * r * 0.62, 0.105, 0.088), furO({ b: H, c: fur2 })); solids.push({ c: V(sx * r * 0.62, 0.105, 0.088), r: [r, r * 0.86, r * 0.8], a: 0 }); }
    add(xf(sph(0.013, 0.01, 0.009, 12, 8), [0, 0.128, 0.122]), { b: H, c: sp.nose, r: 0.4 });
    add(xf(sph(0.005, 0.0022, 0.0015, 8, 5), [-0.003, 0.1345, 0.1285], [-0.6, 0, 0]), { b: H, c: '#ffffff', e: 0.3, r: 0.12 });
    noseB = V(0, 0.1195, 0.1265);
    if (sp.whiskers) for (const sx of [1, -1]) for (let k = 0; k < 3; k++) {
      add(tube([[sx * 0.04, 0.108 + k * 0.007, 0.105], [sx * 0.085, 0.112 + k * 0.012, 0.1], [sx * 0.13, 0.11 + k * 0.022, 0.085]], () => 0.0012, { segs: 6, rs: 4 }), { b: H, c: sp.whiskers, r: 0.5, e: 0.2 });
    }
  } else if (SN === 'fox' || SN === 'wolf' || SN === 'raccoon' || SN === 'deer' || SN === 'goat') {
    const P = {
      fox: [0.044, 0.036, 0.085, 0.108, 0.098, -0.16, 0.017], wolf: [0.05, 0.044, 0.09, 0.1, 0.1, -0.1, 0.02], raccoon: [0.038, 0.032, 0.07, 0.104, 0.1, -0.15, 0.015],
      deer: [0.042, 0.038, 0.078, 0.1, 0.1, -0.12, 0.016], goat: [0.044, 0.05, 0.082, 0.088, 0.096, -0.25, 0.016]
    }[SN];
    const g = sph(P[0], P[1], P[2], Q(22), Q(16)); g.rotateX(P[5]); g.translate(0, P[3], P[4]);
    const dark = SN === 'raccoon' || SN === 'goat' ? null : fur2;
    add(g, furO({ b: H, cf: (x, y) => (y - HB.y < P[3] - 0.004 ? fur2 : (SN === 'raccoon' ? fur2 : dark)) }));
    const tip = V(0, P[3] + Math.sin(-P[5]) * P[2] + 0.012, P[4] + Math.cos(P[5]) * P[2] - 0.004);
    add(xf(sph(P[6], P[6] * 0.72, P[6] * 0.8, 14, 10), [tip.x, tip.y, tip.z]), { b: H, c: sp.nose, r: 0.28, m: 0.05 });
    solids.push({ c: V(0, P[3], P[4]), r: [P[0], P[1], P[2]], a: P[5] });
    nostrils(tip, P[6], 0.72); noseB = tip.clone().add(V(0, -P[6] * 0.6, P[6] * 0.42));
    // 臉頰毛：三撮由大到小疊在一起（不是一根尖刺）
    if (sp.cheek) for (const sx of [1, -1]) for (let k = 0; k < 3; k++) add(xf(cone(0.026 - k * 0.0045, 0.075 - k * 0.014, 8), [sx * (0.105 - k * 0.004), 0.091 - k * 0.013, 0.03 - k * 0.008], [0, 0, sx * (1.95 + k * 0.28)]), furO({ b: H, c: fur2 }));
    if (sp.whiskers) for (const sx of [1, -1]) for (let k = 0; k < 3; k++) {
      add(tube([[sx * 0.03, 0.1 + k * 0.006, 0.15], [sx * 0.08, 0.104 + k * 0.012, 0.14], [sx * 0.12, 0.1 + k * 0.02, 0.12]], () => 0.0012, { segs: 6, rs: 4 }), { b: H, c: sp.whiskers, r: 0.5, e: 0.2 });
      // 鬍鬚根：吻部上一排小點
      const d = lift(V(sx * (0.026 + k * 0.004), 0.098 + k * 0.007, 0.12), -0.0004); add(xf(sph(0.0023, 0.0023, 0.0016, 8, 6), [d.x, d.y, d.z]), { b: H, c: '#3A3632', r: 0.7 });
    }
  } else if (SN === 'beak') {
    const g = cone(0.03, 0.13, Q(14)); g.rotateX(PI / 2); g.translate(0, 0, 0.065);
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i); P.setY(i, P.getY(i) * (1 - z * 2.2) - z * z * 1.6); P.setX(i, P.getX(i) * 0.82); }
    g.computeVertexNormals(); g.translate(0, 0.13, 0.085);
    add(g, { b: H, c: sp.nose, r: 0.32, m: 0.1 });
    add(xf(tor(0.03, 0.003, 6, 20), [0, 0.13, 0.092], [0, 0, 0], [0.82, 1, 1]), { b: H, c: '#3A3C44', r: 0.4 });
  } else if (SN === 'sheep') {
    add(xf(sph(0.052, 0.046, 0.05, Q(20), Q(14)), [0, 0.095, 0.088]), { b: H, c: sp.face, r: 0.8, f: 0.3, dt: 'fur', dta: 0.6 });
    solids.push({ c: V(0, 0.095, 0.088), r: [0.052, 0.046, 0.05], a: 0 });
    add(xf(sph(0.012, 0.008, 0.006, 10, 8), [0, 0.112, 0.136]), { b: H, c: sp.nose, r: 0.5 });
    add(xf(sph(0.0045, 0.002, 0.0014, 8, 5), [-0.003, 0.1165, 0.1408], [-0.6, 0, 0]), { b: H, c: '#ffffff', e: 0.25, r: 0.15 });
    noseB = V(0, 0.105, 0.1395);
  } else if (SN === 'owl') {
    const g = cone(0.016, 0.05, 10); g.rotateX(PI * 0.82); g.translate(0, 0.115, 0.118); add(g, { b: H, c: '#4A3A30', r: 0.35 });
    for (const sx of [1, -1]) add(xf(sph(0.06, 0.068, 0.022, Q(20), Q(14)), [sx * 0.045, 0.16, 0.095], [0, sx * 0.35, 0]), { b: H, c: sp.face, r: 0.85, f: 0.35, cf: (x, y, z) => (Math.hypot(x - sx * 0.045, y - HB.y - 0.16) > 0.052 ? '#8A6A4C' : null) });
  } else if (SN === 'bear') {
    add(xf(sph(0.054, 0.043, 0.042, Q(20), Q(14)), [0, 0.098, 0.1]), furO({ b: H, c: fur2 }));
    const ns = shapeOf([[-0.018, 0.01], [0.018, 0.01], [0, -0.012]]);
    add(xf(slab(ns, 0.012, { bevel: 0.004 }), [0, 0.115, 0.142], [-0.3, 0, 0]), { b: H, c: sp.nose, r: 0.35 });
    solids.push({ c: V(0, 0.098, 0.1), r: [0.054, 0.043, 0.042], a: 0 });
    add(xf(sph(0.0058, 0.0026, 0.0012, 10, 6), [-0.004, 0.1245, 0.1575], [-0.3, 0, 0]), { b: H, c: '#C8BEB8', e: 0.25, r: 0.12 });
    noseB = V(0, 0.1085, 0.1585);
  } else if (SN === 'none') {
    add(xf(sph(0.03, 0.022, 0.02, 14, 10), [0, 0.1, 0.105]), furO({ b: H, c: fur2 }));
  }
  // 嘴：微笑弧＋張嘴
  {
    const mc = sp.snout === 'beak' ? '#2A2C33' : '#2A1E22';
    if (sp.snout !== 'beak' && sp.snout !== 'owl') {
      const w = sp.snout === 'bun' || sp.snout === 'cat' ? 2 : 1;
      for (let k = 0; k < w; k++) {
        const g = tor(0.012, 0.0024, 5, 12, PI); g.rotateZ(PI); g.translate(w > 1 ? (k ? 0.011 : -0.011) : 0, 0, 0);
        if (w === 1) g.scale(1.6, 1, 1);
        add(g, { b: B.mouth, c: mc, r: 0.5 });
      }
    }
    add(xf(sph(0.016, 0.013, 0.008, 12, 8), [0, -0.008, 0.002]), { b: B.mouthO, c: '#3A1820', r: 0.6, cf: (x, y) => (y - bind[B.mouthO].y < -0.016 ? '#C86A78' : null) });
    const mL = bind[B.mouth].clone().sub(HB), wM = sp.snout === 'bun' || sp.snout === 'cat';
    if (noseB) {
      const end = mL.clone().add(V(0, wM ? 0 : -0.012, 0)), pts = [];
      for (let k = 0; k <= 6; k++) pts.push(lift(noseB.clone().lerp(end, k / 6), k === 0 || k === 6 ? 0 : 0.0006));
      const stC = '#' + new T.Color(mc).lerp(new T.Color(sp.face || fur2), 0.3).getHexString();
      add(tube(pts, (t) => 0.00095 + 0.0005 * t, { segs: 10, rs: 5 }), { b: H, c: stC, r: 0.6, w: wM ? null : (x, y, z, t) => [H, B.mouth, sstep(0.55, 1, t)] });
    }
    // 牙齒：兔子的兩顆門牙、狼的一對小獠牙、貓單邊一顆小虎牙
    if (sp.teeth === 'buck') for (const sx of [1, -1]) {
      const g = slab(shapeOf([[-0.0029, 0.0012], [0.0029, 0.0012], [0.0029, -0.0055], [0.0019, -0.0074], [-0.0019, -0.0074], [-0.0029, -0.0055]]), 0.0016, { bevel: 0.0005 });
      g.translate(mL.x + sx * 0.0032, mL.y - 0.0006, mL.z - 0.0012); add(g, { b: H, c: '#FFFDF8', r: 0.3, f: 0.1 });
      if (sx > 0) add(xf(sph(0.0068, 0.0052, 0.0012, 12, 6), [mL.x, mL.y - 0.0042, mL.z - 0.0016]), { b: H, c: '#5A3A40', r: 0.6 });
    }
    if (sp.teeth === 'fang2' || sp.teeth === 'fang1') for (const sx of sp.teeth === 'fang2' ? [1, -1] : [-1]) {
      const fx = sp.teeth === 'fang2' ? 0.0105 : 0.006, fy = sp.teeth === 'fang2' ? -0.0098 : -0.0108;
      const g = cone(0.0026, 0.011, 6); g.rotateX(PI); g.translate(sx * fx, fy + 0.0015 - 0.0055, 0.0004);
      add(g, { b: B.mouth, c: '#F7F2EA', r: 0.35 });
    }
  }
  // 眼睛
  for (const sx of [1, -1]) {
    const eb = sx > 0 ? B.eyeL : B.eyeR, dir = V(Lt.ed.x * sx, Lt.ed.y, Lt.ed.z), er = sp.er;
    const ink = '#120E12', hi = { c: '#ffffff', e: 2.2, r: 0.1 };
    const face = (g, d, off) => { aim(g, d); const p = d.clone().multiplyScalar(off); g.translate(p.x, p.y, p.z); return g; };
    if (sp.eye === 'button') {
      const big = sx > 0 ? 1 : 1.18;
      add(face(cyl(er * big, er * big, 0.008, Q(20)), dir, er * 0.2), { b: eb, c: sx > 0 ? '#151214' : '#4A1018', r: 0.18, m: 0.1 });
      add(face(tor(er * big * 0.86, 0.0022, 5, Q(20)).rotateX(PI / 2), dir, er * 0.2 + 0.0045), { b: eb, c: sx > 0 ? '#2A2428' : '#6A1A22', r: 0.2 });
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + PI / 4; const g = cyl(0.0032, 0.0032, 0.003, 8); g.translate(Math.cos(a) * er * 0.32 * big, 0.0045, Math.sin(a) * er * 0.32 * big); add(face(g, dir, er * 0.2), { b: eb, c: '#E8DCC6', r: 0.6 }); }
      add(face(sph(0.0035, 0.0035, 0.0035, 8, 6), dir, er * 0.2 + 0.006).translate(0.006 * sx, 0.006, 0), hi);
      continue;
    }
    const kz = sp.eye === 'compound' ? 0.9 : 0.62;
    const ball = sph(er, er * (sp.eye === 'compound' ? 1.25 : 1.08), er * kz, Q(34), Q(24));
    { const q2 = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), dir); ball.applyQuaternion(q2); }
    const white = sp.eye === 'round' || sp.eye === 'big' ? '#F6F2EE' : sp.eye === 'compound' ? iris : iris;
    add(ball, { b: eb, c: white, r: sp.eye === 'compound' ? 0.12 : 0.2, e: sp.eye === 'compound' ? 0.15 : 0.04 });
    if (sp.eye === 'compound') {
      for (let k = 0; k < 5; k++) { const g = sph(0.0032, 0.0032, 0.0032, 6, 5); const v = dir.clone().multiplyScalar(er * 0.9); g.translate(v.x + (k % 3 - 1) * 0.012 * sx, v.y + 0.012 - (k >> 1) * 0.01, v.z + 0.004); add(g, { b: eb, c: '#ffffff', e: 1.6 + k * 0.2, r: 0.1 }); }
      continue;
    }
    const ir = er * (sp.eye === 'big' ? 0.82 : sp.eye === 'bead' ? 0.92 : sp.irisBig || 0.74);
    // 虹膜、瞳孔＝貼著眼球表面的球冠（同一個橢球放大一點點，只取前面一塊）
    const capOf = (rad, k, sxk, szk, ws, hs) => { const g = sph(er * k, er * kz * k, er * k, ws || Q(20), hs || 6, { tl: Math.asin(clamp(rad / er, 0, 1)) }); g.scale(sxk || 1, 1, szk || 1); const q2 = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir); g.applyQuaternion(q2); return g; };
    const pr = sp.eye === 'slit' ? [0.26, 1] : sp.eye === 'goat' ? [0.74, 0.34] : [1, 1], pz = sp.eye === 'bead' ? 0.55 : sp.eye === 'slit' ? 0.85 : sp.eye === 'goat' ? 0.62 : 0.5;
    {
      const ep = bind[eb], eu = V(0, 1, 0).cross(dir).normalize(), ev = dir.clone().cross(eu), IC = new T.Color(iris), tc = new T.Color(), WH = new T.Color('#ffffff');
      const roundP = pr[0] === 1 && pr[1] === 1, seed = sx * 1.7;
      const irisCf = (x, y, z) => {
        const lx = x - ep.x, ly = y - ep.y, lz = z - ep.z, a = lx * eu.x + ly * eu.y + lz * eu.z, b = lx * ev.x + ly * ev.y + lz * ev.z;
        const rho = Math.min(1, Math.hypot(a, b / 1.08) / (ir * 1.017)), th = Math.atan2(b, a);
        let k = 1 + (0.07 * Math.sin(th * 19 + Math.sin(th * 5 + seed) * 1.6) + 0.045 * Math.sin(th * 37 + seed * 3)) * sstep(0.2, 0.5, rho) * (1 - sstep(0.58, 0.9, rho));
        k *= 1 - 0.5 * sstep(0.8, 0.99, rho);
        k *= b > 0 ? 1 - 0.3 * sstep(0.15, 0.95, b / ir) : 1 + 0.28 * sstep(0.25, 0.95, -b / ir);
        tc.copy(IC).multiplyScalar(k);
        if (roundP) tc.lerp(WH, 0.2 * sstep(pz * 0.92, pz * 1.12, rho) * (1 - sstep(pz * 1.22, pz * 1.6, rho)));
        return '#' + tc.getHexString();
      };
      add(capOf(ir, 1.017, 1, 1.08, Q(96), Q(16)), { b: eb, c: iris, r: 0.15, e: sp.glowEye || 0.12, cf: irisCf });
    }
    add(capOf(ir * pz, 1.027, pr[0], pr[1] * 1.08, Q(28), 6), { b: eb, c: ink, r: 0.1 });
    const hdir = (dx, dy) => { const v = dir.clone(); v.x += dx * sx; v.y += dy; v.normalize(); return v.multiplyScalar(er * kz * 1.03); };
    const p1 = hdir(0.32, 0.36), h1 = sph(er * 0.16, er * 0.16, er * 0.08, 8, 6); h1.translate(p1.x, p1.y, p1.z); add(h1, hi);
    const p2 = hdir(-0.26, -0.3), h2 = sph(er * 0.07, er * 0.07, er * 0.04, 6, 5); h2.translate(p2.x, p2.y, p2.z); add(h2, { c: '#ffffff', e: 1.2, r: 0.1, b: eb });
    // 眼皮：上下兩片貼著眼球的薄殼（和臉同色），把眼睛「嵌」進臉裡；上眼皮蓋住一點虹膜頂端，邊緣一道睫毛線
    {
      const qd = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), dir);
      const ep = bind[eb], lidC = (headCf && headCf(ep.x + dir.x * er, ep.y + dir.y * er, ep.z + dir.z * er)) || (sp.face && sp.snout === 'sheep' ? sp.face : fur);
      const th = { round: 0.76, big: 0.7, slit: 0.78, goat: 0.8, bead: 0.66 }[sp.eye] || 0.76, thB = sp.eye === 'big' ? 0.42 : 0.5, W = 1.32;
      const rx = er * 1.13, ry = er * 1.08 * 1.13, rz = er * kz * 1.18;
      const shell = (t0, tl) => { const g = new T.SphereGeometry(1, Q(18), 7, PI / 2 - W, 2 * W, t0, tl); g.scale(rx, ry, rz); g.applyQuaternion(qd); return g; };
      add(shell(0, th), furO({ b: eb, c: lidC, r: 0.78 }));
      add(shell(PI - thB, thB), furO({ b: eb, c: lidC, r: 0.8 }));
      const edge = (theta, k0, k1, n) => { const pts = []; for (let k = 0; k <= n; k++) { const phi = PI / 2 - W * lerp(k0, k1, k / n); const v = V(-Math.cos(phi) * Math.sin(theta) * rx, Math.cos(theta) * ry, Math.sin(phi) * Math.sin(theta) * rz).applyQuaternion(qd); pts.push(v); } return pts; };
      const top = edge(th, 0.9, -0.9, 14);
      add(tube(top, (t) => 0.0019 + 0.0012 * Math.sin(PI * t), { segs: Q(20), rs: 5 }), { b: eb, c: '#17121A', r: 0.5 });
      add(tube(edge(PI - thB, 0.7, -0.7, 10), () => 0.0011, { segs: 12, rs: 4 }), { b: eb, c: '#3A2C30', r: 0.6 });
      // 眼尾上揚的一小撇睫毛（優雅一點的角色）
      if (sp.lash) {
        const o2 = top[0].x * sx > top[top.length - 1].x * sx ? top[0] : top[top.length - 1];
        const out = V(sx * 0.9, 0.55, -0.1).normalize();
        add(tube([o2, o2.clone().addScaledVector(out, er * 0.32), o2.clone().addScaledVector(out, er * 0.55).add(V(0, er * 0.12, 0))], (t) => 0.0024 * (1 - t * 0.85), { segs: 8, rs: 4 }), { b: eb, c: '#17121A', r: 0.5 });
      }
    }
  }
  // 眉毛
  for (const sx of [1, -1]) {
    const L2 = (sp.eye === 'big' ? 0.04 : 0.026) / 2 + 0.006, pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, x = lerp(-L2, L2, t); pts.push(V(sx * x, 0.0034 * Math.sin(PI * (t * 0.85 + 0.1)) + (1 - t) * 0.0012 - x * 0.06 * 0, 0)); }
    const env = (t) => Math.pow(Math.sin(PI * clamp(t, 0.002, 0.998)), 0.42);
    const g = tube(pts, (t) => [lerp(0.0078, 0.0042, t) * env(t), lerp(0.0054, 0.003, t) * env(t)], { segs: 18, rs: 8, cap0: true, cap1: true });
    add(g, { b: sx > 0 ? B.browL : B.browR, c: sp.eye === 'button' ? '#2A1F1A' : browC, r: 0.85, f: 0.25, dt: 'fur', dta: 0.8 });
  }

  /* ── 耳朵／觸角／角 ── */
  for (const sx of [1, -1]) {
    const b1 = sx > 0 ? B.earL : B.earR, b2 = sx > 0 ? B.earL2 : B.earR2, e1 = bind[b1], e2 = bind[b2];
    const loc = (x, y, z) => [e1.x + x * sx, e1.y + y, e1.z + z];
    const wE = (from, to) => (x, y, z, t) => [b1, b2, sstep(from, to, t)];
    const E = sp.ears;
    if (E === 'rabbit') {
      const pts = [loc(0, -0.02, 0.005), loc(0.006, 0.06, -0.005), loc(0.012, 0.14, -0.015), loc(0.014, 0.22, -0.02), loc(0.01, 0.272, -0.018)];
      add(tube(pts, (t) => [0.024 + 0.012 * Math.sin(PI * Math.min(1, t * 1.15)) * (1 - t * 0.4) - (t > 0.9 ? (t - 0.9) * 0.15 : 0), 0.011], { segs: Q(16), rs: Q(12), cap1: true, phase: PI / 2 }), furO({ abs: true, w: wE(0.35, 0.65) }));
      const pin = pts.map((p) => [p[0], p[1], p[2] + 0.0065]);
      add(tube(pin.slice(0, 5), (t) => [Math.max(0.002, 0.016 + 0.009 * Math.sin(PI * Math.min(1, t * 1.15)) * (1 - t * 0.5) - (t > 0.85 ? (t - 0.85) * 0.12 : 0)), 0.006], { segs: Q(14), rs: 8, phase: PI / 2 }), { abs: true, w: wE(0.35, 0.65), c: sp.inner, r: 0.7, f: 0.2 });
    } else if (E === 'cat' || E === 'fox' || E === 'wolf' || E === 'raccoon') {
      const h = { cat: 0.085, fox: 0.12, wolf: 0.1, raccoon: 0.07 }[E], r = { cat: 0.042, fox: 0.05, wolf: 0.046, raccoon: 0.043 }[E];
      const g = cone(r, h, 4); g.rotateY(PI / 4); g.scale(1, 1, 0.5); g.translate(0, h / 2 - 0.01, 0);
      if (E === 'raccoon') { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > h * 0.3) P.setY(i, h * 0.3 + (y - h * 0.3) * 0.6); } g.computeVertexNormals(); }
      g.rotateZ(-sx * (E === 'fox' ? 0.22 : 0.28)); g.rotateX(-0.1);
      g.translate(e1.x, e1.y, e1.z);
      const tipC = E === 'fox' ? '#2A1A14' : E === 'raccoon' ? fur2 : null;
      add(g, furO({ abs: true, b: b1, b2, w: (x, y) => [b1, b2, sstep(e1.y + h * 0.3, e1.y + h * 0.7, y)], cf: tipC ? (x, y) => (y > e1.y + h * (E === 'fox' ? 0.55 : 0.4) ? tipC : null) : null }));
      const gi = cone(r * 0.62, h * 0.78, 4); gi.rotateY(PI / 4); gi.scale(1, 1, 0.3); gi.translate(0, h * 0.39 - 0.01, 0.009);
      gi.rotateZ(-sx * (E === 'fox' ? 0.22 : 0.28)); gi.rotateX(-0.1); gi.translate(e1.x, e1.y, e1.z);
      add(gi, { abs: true, w: (x, y) => [b1, b2, sstep(e1.y + h * 0.3, e1.y + h * 0.7, y)], c: sp.inner, r: 0.8, f: 0.3 });
      // 耳朵裡一撮往上散開的絨毛
      const tC = E === 'cat' ? '#5E5868' : fur2;
      for (let k = 0; k < 4; k++) {
        const th = h * (0.42 + 0.12 * (k % 2)), t2 = cone(0.0058 - (k % 2) * 0.0012, th, 5); t2.translate(0, th / 2, 0);
        t2.rotateZ((k - 1.5) * 0.22); t2.rotateX(0.3); t2.translate((k - 1.5) * 0.0065, 0.002, 0.012);
        t2.rotateZ(-sx * (E === 'fox' ? 0.22 : 0.28)); t2.rotateX(-0.1); t2.translate(e1.x, e1.y, e1.z);
        add(t2, furO({ abs: true, c: tC, r: 0.9, w: (x, y) => [b1, b2, sstep(e1.y + h * 0.3, e1.y + h * 0.7, y)] }));
      }
    } else if (E === 'sheep' || E === 'goat') {
      const g = sph(0.058, 0.02, 0.028, Q(16), Q(10)); g.translate(0.05, 0, 0); g.rotateZ(-0.5); g.scale(sx, 1, 1); g.translate(e1.x, e1.y, e1.z);
      add(g, furO({ abs: true, w: (x) => [b1, b2, sstep(0.02, 0.07, Math.abs(x) - Math.abs(e1.x))], c: E === 'goat' ? fur : sp.face }));
      const gi = sph(0.042, 0.012, 0.018, 12, 8); gi.translate(0.048, 0.006, 0.012); gi.rotateZ(-0.5); gi.scale(sx, 1, 1); gi.translate(e1.x, e1.y, e1.z);
      add(gi, { abs: true, w: (x) => [b1, b2, sstep(0.02, 0.07, Math.abs(x) - Math.abs(e1.x))], c: sp.inner, r: 0.8 });
      if (sx < 0) { /* 鏡像時繞序反了 */ }
    } else if (E === 'deer') {
      const g = sph(0.06, 0.025, 0.018, Q(16), Q(10)); g.translate(0.052, 0, 0); g.rotateZ(0.45); g.rotateY(0.25); g.scale(sx, 1, 1); g.translate(e1.x, e1.y, e1.z);
      add(g, furO({ abs: true, w: (x) => [b1, b2, sstep(0.02, 0.07, Math.abs(x) - Math.abs(e1.x))] }));
      const gi = sph(0.045, 0.016, 0.01, 12, 8); gi.translate(0.05, 0, 0.01); gi.rotateZ(0.45); gi.rotateY(0.25); gi.scale(sx, 1, 1); gi.translate(e1.x, e1.y, e1.z);
      add(gi, { abs: true, w: (x) => [b1, b2, sstep(0.02, 0.07, Math.abs(x) - Math.abs(e1.x))], c: sp.inner, r: 0.8 });
    } else if (E === 'bear') {
      add(xf(sph(0.042, 0.04, 0.02, Q(16), Q(12)), [0, 0.012, 0]), furO({ b: b1 }));
      add(xf(sph(0.026, 0.025, 0.01, 12, 8), [0, 0.012, 0.014]), { b: b1, c: sp.inner, r: 0.85, f: 0.2 });
    } else if (E === 'tuft') {
      for (let k = 0; k < 3; k++) { const g = cone(0.012, 0.06 - k * 0.01, 6); g.translate(0, 0.03, 0); g.rotateZ(-sx * (0.5 + k * 0.18)); g.rotateX(-0.2 + k * 0.1); g.translate(e1.x + sx * k * 0.008, e1.y - k * 0.004, e1.z - k * 0.006); add(g, furO({ abs: true, b: b1, c: k ? sp.fur : '#3A2A1E' })); }
    } else if (E === 'antenna') {
      const pts = [loc(0, 0, 0), loc(0.012, 0.05, 0.006), loc(0.03, 0.1, 0.012), loc(0.06, 0.15, 0.008), loc(0.085, 0.18, -0.01)];
      const stem = tube(pts, (t) => 0.0035 * (1 - t * 0.5), { segs: Q(12), rs: 6, cap1: true });
      add(stem, { abs: true, w: wE(0.3, 0.6), c: '#E9E6F7', r: 0.35, m: 0.4, e: 0.08 });
      const cu = new T.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])));
      for (let k = 1; k < 12; k++) {
        const t = k / 12, p = cu.getPointAt(t), tg = cu.getTangentAt(t);
        for (const side of [1, -1]) {
          const len = 0.03 * Math.sin(PI * t) + 0.006;
          const g = sph(len, 0.0028, 0.0016, 6, 4); g.translate(len, 0, 0);
          const nrm = V(-tg.y, tg.x, 0).normalize().multiplyScalar(side); const qn = new T.Quaternion().setFromUnitVectors(V(1, 0, 0), nrm.add(V(0, 0, -0.35 * side)).normalize());
          g.applyQuaternion(qn); g.translate(p.x, p.y, p.z);
          add(g, { abs: true, w: () => [b1, b2, sstep(0.3, 0.6, t)], c: '#DCD6F2', r: 0.5, m: 0.3, e: 0.12 });
        }
      }
    }
    void e2;
  }
  // 鹿角（金色）
  if (sp.antlers) for (const sx of [1, -1]) {
    const base = V(0.045 * sx, 0.245, -0.025);
    const main = [base, V(0.07 * sx, 0.31, -0.05), V(0.1 * sx, 0.37, -0.06), V(0.15 * sx, 0.42, -0.07), V(0.18 * sx, 0.47, -0.06)];
    add(tube(main, (t) => 0.014 * (1 - t * 0.55), { segs: Q(14), rs: 8, cap1: true }), metalO({ b: H, c: '#F0CE7A', r: 0.26, e: 0.08 }));
    const tines = [[0.25, V(0.04 * sx, 0.39, 0.0)], [0.55, V(0.09 * sx, 0.46, -0.02)], [0.8, V(0.2 * sx, 0.49, -0.12)], [0.4, V(0.15 * sx, 0.35, -0.08)]];
    const cu = new T.CatmullRomCurve3(main);
    tines.forEach(([t, end]) => { const p = cu.getPointAt(t), mid = p.clone().lerp(end, 0.5).add(V(0, 0.015, 0)); add(tube([p, mid, end], (u) => 0.0095 * (1 - u * 0.65), { segs: 8, rs: 6, cap1: true }), metalO({ b: H, c: '#F0CE7A', r: 0.26, e: 0.08 })); });
    // 掛在鹿角上的小星星
    const st = slab(starShape(0.016, 0.007, 5), 0.004, { bevel: 0.001 }); st.translate(0.17 * sx, 0.4, -0.065); add(st, metalO({ b: H, e: 0.35 }));
  }
  // 山羊角（彎曲、有稜紋）＋金環
  if (sp.horns) for (const sx of [1, -1]) {
    const pts = [V(0.045 * sx, 0.24, 0.032), V(0.064 * sx, 0.305, 0.004), V(0.084 * sx, 0.348, -0.046), V(0.11 * sx, 0.362, -0.105), V(0.142 * sx, 0.338, -0.155), V(0.168 * sx, 0.285, -0.172), V(0.186 * sx, 0.232, -0.142), V(0.2 * sx, 0.215, -0.095)];   // 往上長、向後彎，尾端微微外翻
    // 一圈一圈的環紋（羊角的年輪）：半徑做成鋸齒狀的起伏，越往尖端越細、顏色越淺
    const ridge = (t) => { const ph = (t * 26) % 1; return 1 + 0.16 * (ph < 0.7 ? ph / 0.7 : (1 - ph) / 0.3) * (1 - t * 0.6); };
    add(tube(pts, (t) => 0.034 * (1 - t * 0.78) * ridge(t), { segs: Q(110), rs: Q(12), cap1: true }), { b: H, c: '#3A3029', r: 0.46, m: 0.04, f: 0.12, cf: (x, y, z, t) => (t > 0.86 ? '#9A8A74' : t > 0.66 ? '#6A5A4A' : null) });
    const cu = new T.CatmullRomCurve3(pts); const p = cu.getPointAt(0.42), tg = cu.getTangentAt(0.42);
    const ring = cyl(0.0215, 0.0215, 0.012, 20, true); ring.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), tg)); ring.translate(p.x, p.y, p.z); add(ring, metalO({ b: H }));
    const ring2 = tor(0.0215, 0.0022, 5, 20); ring2.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 0, 1), tg)); ring2.translate(p.x, p.y, p.z); add(ring2, metalO({ b: H }));
  }
  if (sp.beard) { const g = cone(0.022, 0.07, 8); g.rotateX(PI); g.rotateX(-0.25); g.translate(0, 0.03, 0.105); add(g, furO({ b: H, c: '#4A444C' })); }
  if (sp.crest) for (let k = 0; k < 4; k++) { const g = slab(shapeOf([[0, 0], [0.012, 0.03], [0.004, 0.085], [-0.006, 0.03]], true), 0.004); g.rotateX(-1.1 - k * 0.15); g.rotateY((k - 1.5) * 0.25); g.translate((k - 1.5) * 0.02, 0.24, -0.06); add(g, furO({ b: H })); }
  if (sp.wool) {
    const tops = [[0, 0.265, 0.0, 0.05], [0.055, 0.25, 0.01, 0.042], [-0.055, 0.25, 0.01, 0.042], [0.03, 0.255, 0.06, 0.036], [-0.03, 0.255, 0.06, 0.036], [0.09, 0.21, 0.02, 0.04], [-0.09, 0.21, 0.02, 0.04], [0, 0.24, -0.07, 0.05], [0.07, 0.22, -0.06, 0.044], [-0.07, 0.22, -0.06, 0.044], [0.105, 0.16, -0.03, 0.036], [-0.105, 0.16, -0.03, 0.036], [0, 0.2, -0.11, 0.045]];
    tops.forEach((w) => add(xf(sph(w[3], w[3] * 0.9, w[3], Q(14), Q(10)), [w[0], w[1], w[2]]), { b: H, c: fur, r: 0.92, f: 0.5 }));
  }
  if (sp.stitches) {
    const stitch = (pts, n) => { const cu = new T.CatmullRomCurve3(pts); for (let k = 0; k < n; k++) { const p = cu.getPointAt((k + 0.5) / n), tg = cu.getTangentAt((k + 0.5) / n); const g = cap(0.0026, 0.009, 5, 2); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(1, 0, 0), V(-tg.y, tg.x, tg.z).normalize())); g.translate(p.x, p.y, p.z); add(g, { b: H, c: '#2A1F1A', r: 0.7 }); } };
    stitch([V(0, 0.272, 0.04), V(0, 0.27, 0.0), V(0, 0.25, -0.06), V(0, 0.2, -0.11)], 8);
    stitch([V(-0.11, 0.1, 0.06), V(-0.095, 0.08, 0.085), V(-0.075, 0.065, 0.1)], 4);
  }
  if (sp.headBow && acc.bow) {
    const loop = shapeOf([[0, 0], [0.05, 0.03], [0.062, -0.012], [0.05, -0.035], [0, 0]], true);
    for (const sx of [1, -1]) { const g = slab(loop, 0.014, { bevel: 0.004 }); g.scale(sx, 1, 1); if (sx < 0) flipWinding(g); g.rotateY(-0.3); g.translate(0.08, 0.255, 0.02); add(g, { b: H, c: '#121014', r: 0.4, m: 0.05 }); }
    add(xf(sph(0.014, 0.014, 0.012, 10, 8), [0.08, 0.255, 0.02]), { b: H, c: '#121014', r: 0.4 });
  }

  /* ── 身體 ── */
  const tS = sp.torso || [1, 1, 1];
  const outfit = sp.outfit;
  const skirtT = outfit === 'dress';
  // 內層（襯衫或洋裝上身）
  add(lathe(TORSO.map((p) => [p[0] * tS[0], p[1]]), Q(28), null, 0.7 * tS[2], -0.03), { abs: true, c: skirtT ? (pat ? '#ffffff' : pal.coat) : pal.shirt, r: 0.8, k: skirtT ? clothK : 'base', uv: [3, 2], w: (x, y) => (y < 0.14 ? [B.hips, B.spine, sstep(0.08, 0.16, y)] : y < 0.3 ? [B.spine, B.chest, sstep(0.24, 0.31, y)] : [B.chest, B.chest, 0]) });
  // 脖子：粗一點、上窄下寬，接到頭和肩膀都是順的
  { const nC = sp.neckC === 2 ? fur2 : fur, nD = '#' + new T.Color(nC).multiplyScalar(0.66).getHexString(); add(cyl(0.056, 0.066, 0.11, Q(18), true).translate(0, 0.485, -0.02), furO({ abs: true, c: nC, cf: (x, y) => (y > 0.5 ? nD : null), w: (x, y) => [B.chest, B.neck, sstep(0.44, 0.49, y)] })); }
  // 襯衫立領（正式服裝）：包住脖子下半段，正面留一個 V 字開口給領結
  if (outfit !== 'coat' && outfit !== 'cape' && outfit !== 'dress') {
    const colP = [[0.07, 0.448], [0.071, 0.47], [0.068, 0.49], [0.064, 0.502]];
    const colG = (y) => 0.2 + (y - 0.448) * 6;
    add(lathe(colP, Q(26), colG, 0.92, -0.022), { abs: true, c: pal.shirt, r: 0.72, f: 0.06, w: (x, y) => [B.chest, B.neck, sstep(0.47, 0.5, y) * 0.5] });
    add(lathe(colP.map((q2) => [q2[0] - 0.003, q2[1]]), Q(26), colG, 0.92, -0.022, { flip: true }), { abs: true, c: pal.shirt, r: 0.8, w: (x, y) => [B.chest, B.neck, sstep(0.47, 0.5, y) * 0.5] });
  }
  // 外套／背心／洋裝
  const gapF = {
    tails: (y) => (y > 0.3 ? lerp(0.2, 0.46, (y - 0.3) / 0.17) : y > 0.2 ? 0.2 : lerp(0.2, 1.35, (0.2 - y) / 0.18)),
    suit: (y) => (y > 0.27 ? lerp(0.12, 0.5, (y - 0.27) / 0.2) : y > 0.13 ? 0.1 : lerp(0.1, 0.55, (0.13 - y) / 0.11)),
    coat: (y) => (y > 0.36 ? lerp(0.05, 0.3, (y - 0.36) / 0.11) : 0.05),
    frock: (y) => (y > 0.28 ? lerp(0.1, 0.42, (y - 0.28) / 0.19) : y > 0.15 ? 0.09 : lerp(0.09, 0.7, (0.15 - y) / 0.13)),
    vest: (y) => (y > 0.27 ? lerp(0.12, 0.62, (y - 0.27) / 0.2) : 0.1),
    patch: (y) => (y > 0.3 ? lerp(0.14, 0.45, (y - 0.3) / 0.17) : 0.13),
    asym: (y) => (y > 0.27 ? lerp(0.1, 0.6, (y - 0.27) / 0.2) : 0.09),
    cape: (y) => (y > 0.27 ? lerp(0.1, 0.55, (y - 0.27) / 0.2) : 0.1),
    dress: () => 0
  }[outfit] || (() => 0.1);
  const vestLike = outfit === 'vest' || outfit === 'asym' || outfit === 'cape';
  const coatProf = vestLike
    ? [[0.15, 0.1], [0.149, 0.16], [0.152, 0.22], [0.16, 0.28], [0.172, 0.33], [0.177, 0.38], [0.168, 0.413], [0.14, 0.44], [0.1, 0.458], [0.066, 0.47]]
    : outfit === 'coat'
      ? [[0.2, -0.005], [0.188, 0.04], [0.172, 0.1], [0.158, 0.17], [0.162, 0.24], [0.174, 0.3], [0.184, 0.35], [0.186, 0.39], [0.174, 0.42], [0.145, 0.447], [0.104, 0.465], [0.074, 0.48], [0.07, 0.52]]
      : [[0.184, 0.012], [0.176, 0.05], [0.162, 0.11], [0.153, 0.18], [0.16, 0.25], [0.174, 0.31], [0.181, 0.37], [0.174, 0.414], [0.144, 0.443], [0.103, 0.462], [0.068, 0.474], [0.06, 0.49]];
  // 背心（燕尾服、西裝、禮服大衣裡面那一層）
  if (outfit === 'tails' || outfit === 'suit' || outfit === 'frock') {
    const vp = [[0.146, 0.13], [0.144, 0.2], [0.154, 0.27], [0.167, 0.33], [0.172, 0.38], [0.163, 0.414], [0.134, 0.44]].map((p) => [p[0] * tS[0], p[1]]);
    add(lathe(vp, Q(28), (y) => (y > 0.33 ? lerp(0.07, 0.34, (y - 0.33) / 0.11) : 0.06), 0.71 * tS[2], -0.03), { abs: true, c: pal.vest, r: 0.55, f: 0.08, dt: 'fab', dta: 0.7, w: (x, y) => (y < 0.3 ? [B.spine, B.chest, sstep(0.24, 0.31, y)] : [B.chest, B.chest, 0]) });
    for (let k = 0; k < 3; k++) { const y = 0.17 + k * 0.045; add(xf(sph(0.0065, 0.0065, 0.004, 8, 6), [0.012, y, profR(vp, y) * 0.71 * tS[2] - 0.026]), metalO({ abs: true, b: k ? B.chest : B.spine })); }
  }
  if (outfit !== 'dress') {
    const cp = coatProf.map((p) => [p[0] * tS[0], p[1]]);
    const cf = outfit === 'asym' ? (x) => (x < 0 ? (pat ? null : pal.coat2) : null) : null;
    add(lathe(cp, Q(30), gapF, 0.72 * tS[2], -0.03), { abs: true, c: outfit === 'asym' ? pal.coat : coatC, r: 0.75, k: clothK, uv: [4, 2.4], f: 0.06, cf, w: (x, y) => (y < 0.14 ? [B.hips, B.spine, sstep(0.08, 0.16, y)] : y < 0.3 ? [B.spine, B.chest, sstep(0.24, 0.31, y)] : [B.chest, B.chest, 0]) });
    // 內側（從開口看進去看到的裡布）
    add(lathe(cp.map((p) => [p[0] - 0.004, p[1]]), Q(30), gapF, 0.72 * tS[2], -0.03, { flip: true }), { abs: true, c: outfit === 'cape' ? pal.vest : pal.coat2 === '#C9A25A' || pal.coat2 === '#E2C075' || pal.coat2 === '#E8C77A' ? '#2A1E14' : pal.coat2, r: 0.6, w: (x, y) => (y < 0.14 ? [B.hips, B.spine, sstep(0.08, 0.16, y)] : y < 0.3 ? [B.spine, B.chest, sstep(0.24, 0.31, y)] : [B.chest, B.chest, 0]) });
    // 翻領：沿著開口邊緣捲起來，繞到後頸
    const lapel = (sx) => {
      const pts = [];
      for (let y = 0.16; y <= 0.445; y += 0.035) {
        const r = profR(cp, y) * 1.02, g = gapF(y);
        pts.push(V(Math.sin(g) * r * sx, y, Math.cos(g) * r * 0.72 * tS[2] - 0.03));
      }
      for (let k = 1; k <= 4; k++) { const a = lerp(gapF(0.445), PI * 0.98, k / 4); pts.push(V(Math.sin(a) * 0.08 * sx, 0.462 + k * 0.004, Math.cos(a) * 0.07 - 0.03)); }
      return pts;
    };
    if (outfit !== 'coat') for (const sx of [1, -1]) {
      const pts = lapel(sx);
      add(tube(pts, (t) => [0.013 - t * 0.003, 0.006], { segs: Q(18), rs: 6 }), { abs: true, c: pal.coat2, r: pal.coat2 === '#C9A25A' || pal.coat2 === '#E2C075' || pal.coat2 === '#E8C77A' ? 0.35 : 0.42, m: pal.coat2 === '#C9A25A' || pal.coat2 === '#E2C075' || pal.coat2 === '#E8C77A' ? 0.8 : 0.05, w: (x, y) => [B.chest, B.chest, 0], e: skin.neonTrim ? 1.2 : 0 });
    }
    // 背面：中縫＋腰後兩顆釦子（從後面看不再是一片素面）
    if (outfit === 'tails' || outfit === 'suit' || outfit === 'frock' || outfit === 'coat' || outfit === 'patch') {
      const zb = (y, d) => -(profR(cp, y) * 0.72 * tS[2] + d) - 0.03;
      const seamC = pat ? pal.coat2 : '#' + new T.Color(pal.coat).multiplyScalar(0.5).getHexString();
      const sp2 = []; for (let y = 0.44; y >= 0.06; y -= 0.02) sp2.push(V(0, y, zb(y, 0.0012)));
      add(tube(sp2, () => 0.0022, { segs: 30, rs: 4 }), { abs: true, c: seamC, r: 0.7, w: (x, y) => (y < 0.14 ? [B.hips, B.spine, sstep(0.08, 0.16, y)] : y < 0.3 ? [B.spine, B.chest, sstep(0.24, 0.31, y)] : [B.chest, B.chest, 0]) });
      for (const sx of [1, -1]) add(xf(sph(0.0075, 0.0075, 0.0045, 8, 6), [sx * 0.04, 0.19, zb(0.19, 0.002)]), metalO({ abs: true, b: B.spine }));
      // 腰帶後片（半截腰帶）
      const hb = []; for (let k = 0; k <= 8; k++) { const a = PI + (k / 8 - 0.5) * 0.62, r = profR(cp, 0.19) + 0.003; hb.push(V(Math.sin(a) * r * tS[0], 0.19, Math.cos(a) * r * 0.72 * tS[2] - 0.03)); }
      add(tube(hb, () => [0.009, 0.0035], { segs: 16, rs: 6 }), { abs: true, c: pat ? pal.coat2 : pal.coat, k: pat ? 'base' : clothK, r: 0.7, b: B.spine });
    }
    // 口袋：腰側兩個口袋蓋（燕尾服沒有）＋左胸袋插一條口袋巾
    if (outfit === 'suit' || outfit === 'frock' || outfit === 'coat' || outfit === 'patch' || outfit === 'tails') {
      const onCoat = (a, y, d) => { const r = profR(cp, y) * tS[0] + d; return V(Math.sin(a) * r, y, Math.cos(a) * r * 0.72 * tS[2] - 0.03); };
      const flapC = pat ? pal.coat2 : pal.coat, flapK = pat ? 'base' : clothK;
      const wy = (y) => (y < 0.14 ? [B.hips, B.spine, sstep(0.08, 0.16, y)] : y < 0.3 ? [B.spine, B.chest, sstep(0.24, 0.31, y)] : [B.chest, B.chest, 0]);
      if (outfit !== 'tails') for (const sx of [1, -1]) {
        const a = sx * 1.02, y = 0.14, p0 = onCoat(a, y, 0.004);
        const sh = shapeOf([[-0.036, 0.004], [0.036, 0.004], [0.034, -0.02], [-0.034, -0.02]]);
        const g = slab(sh, 0.004, { bevel: 0.0015 }); g.rotateX(-0.08); g.rotateY(a * 0.86); g.translate(p0.x, p0.y, p0.z);
        add(g, { abs: true, c: flapC, k: flapK, r: 0.72, w: wy });
      }
      const a2 = 0.62, y2 = 0.355, p2 = onCoat(a2, y2, 0.003);
      const welt = slab(shapeOf([[-0.026, 0.004], [0.026, 0.004], [0.026, -0.004], [-0.026, -0.004]]), 0.003, { bevel: 0.001 }); welt.rotateZ(-0.08); welt.rotateY(a2 * 0.9); welt.translate(p2.x, p2.y, p2.z);
      add(welt, { abs: true, c: flapC, k: flapK, r: 0.7, b: B.chest });
      const psC = pat || pal.coat === '#FFFFFF' ? pal.tie : pal.shirt;
      const sq = slab(shapeOf([[-0.02, 0], [-0.013, 0.02], [-0.004, 0.009], [0.004, 0.024], [0.012, 0.008], [0.02, 0.017], [0.022, 0]], true), 0.003, { bevel: 0.0012 });
      sq.rotateZ(-0.08); sq.rotateY(a2 * 0.9); const pp = onCoat(a2, y2 + 0.003, 0.0015); sq.translate(pp.x, pp.y, pp.z);
      add(sq, { abs: true, c: psC, r: 0.4, m: 0.05, f: 0.1, b: B.chest });
    }
    if (outfit === 'coat') {
      // 立領大衣：高領、雙排扣
      add(lathe([[0.072, 0.45], [0.08, 0.5], [0.09, 0.545], [0.094, 0.56]], Q(26), (y) => 0.32 + (y - 0.45) * 2, 0.85, -0.025), { abs: true, c: pal.coat2, r: 0.7, b: B.chest });
      add(lathe([[0.071, 0.45], [0.079, 0.5], [0.089, 0.545], [0.093, 0.56]], Q(26), (y) => 0.32 + (y - 0.45) * 2, 0.85, -0.025, { flip: true }), { abs: true, c: '#121318', r: 0.7, b: B.chest });
      for (let k = 0; k < 3; k++) for (const sx of [1, -1]) add(xf(sph(0.008, 0.008, 0.005, 8, 6), [sx * 0.045, 0.2 + k * 0.065, profR(cp, 0.2 + k * 0.065) * 0.72 - 0.026]), metalO({ b: B.chest }));
    }
  }
  // 洋裝裙擺（坐著蓋住大腿）
  if (outfit === 'dress') {
    const prof = [[0.142, 0.2], [0.16, 0.15], [0.19, 0.1], [0.23, 0.05], [0.26, 0.01], [0.27, -0.01]];
    const g = lathe(prof, Q(32), null, 1, 0);
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), y = P.getY(i), k = clamp((0.2 - y) / 0.2, 0, 1); P.setZ(i, (z > 0 ? z * (0.75 + 0.85 * k) : z * 0.7) - 0.03 + (z > 0 ? 0.02 * k : 0)); P.setY(i, y + (z > 0 ? 0.035 * k * (z / 0.27) : 0)); }
    g.computeVertexNormals();
    add(g, { abs: true, c: coatC, k: clothK, r: 0.7, uv: [5, 1.4], w: (x, y) => [B.base, B.hips, sstep(0.05, 0.18, y)] });
    // 裙襬蕾絲
    const lace = lathe([[0.27, -0.01], [0.282, -0.022], [0.276, -0.036]], Q(40), null, 1, 0);
    const LP = lace.attributes.position; for (let i = 0; i < LP.count; i++) { const z = LP.getZ(i); LP.setZ(i, (z > 0 ? z * 1.6 : z * 0.7) - 0.03 + (z > 0 ? 0.02 : 0)); LP.setY(i, LP.getY(i) + (z > 0 ? 0.035 * (z / 0.27) : 0) + Math.sin(Math.atan2(LP.getX(i), z) * 18) * 0.004); }
    lace.computeVertexNormals();
    add(lace, { abs: true, c: pal.shirt, r: 0.8, b: B.base });
  }
  // 燕尾服的燕尾／長大衣下擺：坐在椅面上攤開
  if (outfit === 'tails' || outfit === 'coat' || outfit === 'frock') {
    const len = outfit === 'tails' ? 0.12 : outfit === 'coat' ? 0.1 : 0.06;
    for (const sx of [1, -1]) {
      const sh = shapeOf([[0, 0], [0.07, 0], [0.065, -len], [0.03, -len - 0.04], [0.0, -len + 0.01]], true);
      const g = slab(sh, 0.008); g.rotateX(-1.25); g.translate(0.01, 0.03, -0.13);
      if (sx < 0) { g.scale(-1, 1, 1); flipWinding(g); }
      add(g, { abs: true, c: coatC, k: clothK, r: 0.75, b: B.hips, uv: [6, 6] });
    }
  }
  // 斗篷（烏鴉）：從肩膀披到椅面，正面敞開
  if (outfit === 'cape') {
    const prof = [[0.07, 0.49], [0.14, 0.46], [0.2, 0.42], [0.215, 0.33], [0.23, 0.2], [0.25, 0.08], [0.27, -0.03]];
    const gF = (y) => 0.55 + (0.49 - y) * 0.9;
    add(lathe(prof, Q(30), gF, 0.82, -0.04), { abs: true, c: pal.coat, r: 0.55, f: 0.05, dt: 'fab', w: (x, y) => [B.spine, B.chest, sstep(0.18, 0.38, y)] });
    add(lathe(prof.map((p) => [p[0] - 0.005, p[1]]), Q(30), gF, 0.82, -0.04, { flip: true }), { abs: true, c: pal.coat2, r: 0.4, m: 0.05, w: (x, y) => [B.spine, B.chest, sstep(0.18, 0.38, y)] });
    // 高高翻起的斗篷領
    add(lathe([[0.075, 0.46], [0.1, 0.5], [0.13, 0.56], [0.14, 0.59]], Q(26), (y) => 0.75 + (y - 0.46) * 3, 0.9, -0.035), { abs: true, c: pal.coat, r: 0.6, b: B.chest });
    add(lathe([[0.073, 0.46], [0.098, 0.5], [0.128, 0.56], [0.138, 0.59]], Q(26), (y) => 0.75 + (y - 0.46) * 3, 0.9, -0.035, { flip: true }), { abs: true, c: pal.coat2, r: 0.4, b: B.chest });
  }
  // 披肩（月蛾）／短披風（白鹿、占星師）
  if (sp.shawl || sp.mantle || skin.mantle) {
    const moth = !!sp.shawl;
    // 月蛾的月光披肩：圓肩、背後比前面長、下擺是一片片花瓣似的弧（不是筆直的筒子）
    const prof = moth ? [[0.07, 0.496], [0.11, 0.485], [0.145, 0.466], [0.17, 0.44], [0.184, 0.408], [0.19, 0.375], [0.192, 0.35]] : [[0.07, 0.485], [0.13, 0.462], [0.19, 0.43], [0.198, 0.39], [0.2, 0.35]];
    const yB = prof[prof.length - 1][1];
    const c = moth ? '#DDE3F4' : skin.mantle ? '#FFFFFF' : pal.coat;
    const gF = (y) => (moth ? 0.3 + (0.496 - y) * 1.5 : 0.35);
    const drape = (x, y, z) => {           // 往下拉：背後長、花瓣狀的弧
      if (!moth) return y;
      const k = clamp((0.43 - y) / (0.43 - yB), 0, 1), a = Math.atan2(x, z + 0.035), back = clamp(-Math.cos(a), 0, 1);
      return y - k * k * (0.07 * back + 0.03 * Math.pow(0.5 + 0.5 * Math.cos(a * 7), 1.5));
    };
    const shape = (g) => { if (moth) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, drape(P.getX(i), P.getY(i), P.getZ(i))); g.computeVertexNormals(); } return g; };
    add(shape(lathe(prof, Q(moth ? 54 : 30), gF, 0.8, -0.035, {})), { abs: true, c, k: skin.mantle ? clothK : 'base', r: moth ? 0.42 : 0.7, m: moth ? 0.15 : 0, f: moth ? 0.4 : 0.05, e: moth ? 0.06 : 0, uv: [5, 1], b: B.chest });
    add(shape(lathe(prof.map((p) => [p[0] - 0.004, p[1]]), Q(moth ? 54 : 30), gF, 0.8, -0.035, { flip: true })), { abs: true, c: moth ? '#9AA2CC' : pal.coat2, r: 0.6, b: B.chest });
    const hem = [];
    for (let k = 0; k <= 72; k++) { const a = lerp(gF(yB), TAU - gF(yB), k / 72); const r = prof[prof.length - 1][0] + 0.002, x = Math.sin(a) * r, z = Math.cos(a) * r * 0.8 - 0.035; hem.push(V(x, drape(x, yB, z) + 0.002, z)); }
    add(tube(hem, () => 0.0036, { segs: 144, rs: 5 }), metalO({ abs: true, b: B.chest, c: moth ? '#E6ECFF' : met[0] }));
    // 背後一枚小小的新月扣
    if (moth) { const cr = new T.Shape(); cr.absarc(0, 0, 0.02, 0.6, TAU - 0.6, false); cr.absarc(0.009, 0, 0.016, TAU - 0.75, 0.75, true); const g = slab(cr, 0.004, { bevel: 0.0012 }); g.rotateY(PI); g.rotateZ(PI / 2); g.translate(0, 0.43, -0.175); add(g, metalO({ abs: true, b: B.chest, c: '#E6ECFF', e: 0.3 })); }
  }
  // 洋裝的高領蕾絲（綿羊）：一圈波浪邊的立領，脖子不會露出一大截
  if (outfit === 'dress' && !sp.ruff) {
    const g = lathe([[0.072, 0.452], [0.07, 0.475], [0.072, 0.5], [0.082, 0.52]], Q(40), null, 0.92, -0.022);
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > 0.51) { const a = Math.atan2(P.getX(i), P.getZ(i) + 0.022); P.setY(i, y + Math.sin(a * 14) * 0.005); } }
    g.computeVertexNormals();
    // 領身用洋裝的深色，頂端一圈奶白蕾絲，中間一條緞帶：和奶白色的脖子分得開
    add(g, { abs: true, c: coatC, k: clothK, r: 0.7, f: 0.08, w: (x, y) => [B.chest, B.neck, sstep(0.47, 0.52, y) * 0.5] });
    add(lathe([[0.069, 0.452], [0.067, 0.475], [0.069, 0.5], [0.079, 0.518]], Q(40), null, 0.92, -0.022, { flip: true }), { abs: true, c: pal.shirt, r: 0.9, w: (x, y) => [B.chest, B.neck, sstep(0.47, 0.52, y) * 0.5] });
    const fr = tor(0.081, 0.0075, 6, Q(48)); fr.rotateX(PI / 2);
    { const P2 = fr.attributes.position; for (let i = 0; i < P2.count; i++) { const a = Math.atan2(P2.getX(i), P2.getZ(i)); P2.setY(i, P2.getY(i) + Math.sin(a * 16) * 0.004); P2.setZ(i, P2.getZ(i) * 0.92); } fr.computeVertexNormals(); }
    fr.translate(0, 0.52, -0.022); add(fr, { abs: true, c: pal.shirt, r: 0.85, f: 0.25, w: () => [B.chest, B.neck, 0.5] });
    add(xf(tor(0.0725, 0.0035, 5, Q(32)), [0, 0.478, -0.022], [PI / 2, 0, 0], [1, 0.92, 1]), { abs: true, c: pal.shirt, r: 0.5, b: B.chest });
  }
  // 襯衫前襟：從領結下方一路往下的小釦子（領帶、蕾絲、披肩蓋住的就不放）
  if (outfit !== 'dress' && outfit !== 'coat' && outfit !== 'cape' && !['tie', 'jabot', 'lace', 'cravat', 'none'].includes(acc.bow ? sp.neck : 'none')) {
    const dark = new T.Color(pal.shirt).getHSL({}).l < 0.4, y0 = outfit === 'vest' || outfit === 'asym' ? 0.29 : outfit === 'patch' ? 0.31 : 0.355;
    for (let y = 0.418; y >= y0; y -= 0.032) {
      const z = profR(TORSO, y) * tS[0] * 0.7 * tS[2] - 0.03 + 0.0012;
      add(xf(sph(0.0042, 0.0042, 0.0022, 10, 6), [0, y, z]), dark ? metalO({ abs: true, b: B.chest, r: 0.3 }) : { abs: true, b: B.chest, c: '#E4DED4', r: 0.22, f: 0.25 });
    }
  }
  if (sp.bout && (outfit === 'tails' || outfit === 'suit' || outfit === 'frock')) {
    const cp = coatProf.map((p) => [p[0] * tS[0], p[1]]), y = 0.398, g = gapF(y), r = profR(cp, y) * 1.02;
    const n = V(Math.sin(g), 0, Math.cos(g) / (0.72 * tS[2])).normalize(), lat = V(Math.cos(g), 0, -Math.sin(g) * 0.72 * tS[2]).normalize();
    const c0 = V(Math.sin(g) * r, y, Math.cos(g) * r * 0.72 * tS[2] - 0.03).addScaledVector(lat, 0.0085).addScaledVector(n, 0.0068);
    const qn = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), n), put = (gg) => { gg.applyQuaternion(qn); gg.translate(c0.x, c0.y, c0.z); return gg; };
    const lf = slab(shapeOf([[0, 0], [0.005, -0.008], [0.0013, -0.021], [-0.004, -0.009]], true), 0.0012); lf.rotateZ(0.5); lf.translate(0.001, -0.003, -0.003);
    add(put(lf), { abs: true, b: B.chest, c: '#3E6B3A', r: 0.55 });
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.3, pe = sph(0.0068, 0.0047, 0.0026, 10, 6); pe.translate(0.005, 0, 0); pe.rotateZ(a); add(put(pe), { abs: true, b: B.chest, c: sp.bout, r: 0.55, f: 0.15 }); }
    add(put(sph(0.0031, 0.0031, 0.0024, 8, 6).translate(0, 0, 0.0018)), metalO({ abs: true, b: B.chest, r: 0.35 }));
  }
  // 蓬鬆的領毛（月蛾）
  if (sp.ruff) for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, r = 0.085; add(xf(sph(0.04, 0.034, 0.036, 12, 9), [Math.sin(a) * r, 0.485 + Math.cos(a * 2) * 0.004, Math.cos(a) * r * 0.85 - 0.02]), { abs: true, b: B.chest, c: fur2, r: 0.95, f: 0.6 }); }
  // 小丑皮膚：白色縐領
  if (skin.ruffle) {
    const g = tor(0.088, 0.026, 8, Q(40)); g.rotateX(PI / 2); const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(x, z), k = 1 + 0.18 * Math.sin(a * 16); P.setXYZ(i, x * k, P.getY(i) * (1 + 0.3 * Math.cos(a * 16)), z * k * 0.85); }
    g.computeVertexNormals(); g.translate(0, 0.475, -0.02); add(g, { abs: true, b: B.chest, c: '#F4F0E8', r: 0.85, f: 0.2 });
  }
  // 貴族皮膚：金色肩章
  if (skin.epaulet) for (const sx of [1, -1]) {
    add(xf(sph(0.05, 0.016, 0.045, 14, 8), [sx * 0.15, 0.44, -0.03]), metalO({ abs: true, b: B.chest }));
    for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 2.2; add(xf(cyl(0.0035, 0.0035, 0.04, 5), [sx * (0.15 + Math.sin(a) * 0.045), 0.42, -0.03 + Math.cos(a) * 0.04]), metalO({ abs: true, b: B.chest })); }
  }
  // 霓虹皮膚：衣緣發光線
  if (skin.neonTrim) {
    const hem = []; const y0 = 0.15;
    for (let k = 0; k <= 30; k++) { const g = gapF(y0), a = lerp(g, TAU - g, k / 30), r = profR(coatProf, y0) * 1.01; hem.push(V(Math.sin(a) * r, y0, Math.cos(a) * r * 0.72 - 0.03)); }
    add(tube(hem, () => 0.004, { segs: 48, rs: 5 }), { abs: true, b: B.spine, c: '#2EF2DC', e: 1.6, r: 0.3 });
  }
  // 頸部配件
  const NK = acc.bow ? sp.neck : 'none';
  const ntz = 0.09;
  if (NK === 'bow' || NK === 'bowR') {
    const wing = shapeOf([[0, 0], [0.034, 0.018], [0.038, -0.016], [0, 0]], true);
    const tilt = NK === 'bowR' ? 0.25 : 0;
    for (const sx of [1, -1]) { const g = slab(wing, 0.012, { bevel: 0.003 }); if (sx < 0) { g.scale(-1, 1, 1); flipWinding(g); } g.rotateZ(tilt); g.translate(0, 0.455, ntz); add(g, { abs: true, b: B.chest, c: pal.tie, r: 0.45, m: 0.05 }); }
    add(xf(sph(0.011, 0.01, 0.009, 10, 8), [0, 0.455, ntz + 0.006]), { abs: true, b: B.chest, c: pal.tie, r: 0.45 });
  } else if (NK === 'tie') {
    const sh = shapeOf([[-0.014, 0], [0.014, 0], [0.022, -0.16], [0, -0.185], [-0.022, -0.16]]);
    const g = slab(sh, 0.006, { bevel: 0.002 }); g.rotateX(-0.12); g.translate(0, 0.44, ntz + 0.008); add(g, { abs: true, b: B.chest, c: pal.tie, r: 0.5, m: 0.05, dt: 'stripe' });
    add(xf(sph(0.015, 0.014, 0.012, 10, 8), [0, 0.448, ntz + 0.01]), { abs: true, b: B.chest, c: pal.tie, r: 0.5, dt: 'stripe' });
    add(xf(cyl(0.003, 0.003, 0.05, 6), [0, 0.36, ntz + 0.025], [0, 0, PI / 2]), metalO({ abs: true, b: B.chest }));
  } else if (NK === 'cravat' || NK === 'jabot' || NK === 'lace') {
    const c = NK === 'cravat' ? pal.tie : pal.shirt;
    if (NK === 'cravat') for (let k = 0; k < 3; k++) add(xf(sph(0.03 - k * 0.003, 0.016, 0.014, 12, 8), [0, 0.45 - k * 0.026, ntz + 0.006 - k * 0.002], [0.2, 0, 0]), { abs: true, b: B.chest, c, r: 0.85, f: 0.2 });
    // 蕾絲／荷葉胸飾：一層層往下散開的波浪邊，不是一串圓球
    else for (let k = 0; k < (NK === 'jabot' ? 4 : 3); k++) {
      const w = 0.032 - k * 0.0035, h = 0.03, n = 6, pts = [[-0.011, 0.002], [0.011, 0.002], [w * 0.92, -h * 0.55]];
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([w - 2 * w * t, -h - (i % 2 ? 0.0055 : 0) + 0.004 * Math.abs(t - 0.5)]); }
      pts.push([-w * 0.92, -h * 0.55]);
      const g = slab(shapeOf(pts, true), 0.0024, { bevel: 0.0009 });
      const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), d = clamp(-y / h, 0, 1); P.setZ(i, P.getZ(i) + Math.sin(x * 260) * 0.0032 * d * d + d * d * 0.006); }
      g.computeVertexNormals(); g.rotateX(-0.22 - k * 0.05); g.translate(0, 0.463 - k * 0.021, ntz + 0.006 + k * 0.0035);
      add(g, { abs: true, b: B.chest, c, r: 0.88, f: 0.25, dt: 'fab', dta: 0.5 });
    }
    if (NK === 'cravat' || NK === 'jabot') add(xf(sph(0.008, 0.008, 0.006, 8, 6), [0, 0.448, ntz + 0.02]), metalO({ abs: true, b: B.chest, c: NK === 'jabot' ? '#3FAE7C' : met[0], m: NK === 'jabot' ? 0.2 : 1, r: 0.2, e: NK === 'jabot' ? 0.3 : 0 }));
  } else if (NK === 'brooch' || NK === 'moon') {
    if (NK === 'brooch') {
      add(xf(cyl(0.018, 0.018, 0.006, 16), [0, 0.445, ntz + 0.012], [PI / 2 - 0.2, 0, 0]), metalO({ abs: true, b: B.chest, c: METAL.silver[0] }));
      add(xf(sph(0.011, 0.011, 0.007, 12, 8), [0, 0.447, ntz + 0.02]), { abs: true, b: B.chest, c: pal.gem || '#9E5CFF', r: 0.1, m: 0.2, e: 0.6 });
    } else {
      const cr = new T.Shape(); cr.absarc(0, 0, 0.022, 0.6, TAU - 0.6, false); cr.absarc(0.01, 0, 0.017, TAU - 0.75, 0.75, true);
      const g = slab(cr, 0.005, { bevel: 0.0015 }); g.translate(0, 0.442, ntz + 0.016); add(g, metalO({ abs: true, b: B.chest, c: '#E6ECFF', e: 0.25 }));
    }
  } else if (NK === 'chain') {
    const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12, a = lerp(-0.85, 0.85, t); pts.push(V(Math.sin(a) * 0.1, 0.43 - Math.cos(a * 0.9) * 0.06 + 0.03, 0.085 + Math.cos(a) * 0.01)); }
    add(tube(pts, () => 0.0035, { segs: 24, rs: 5 }), metalO({ abs: true, b: B.chest }));
    add(xf(cyl(0.016, 0.016, 0.005, 14), [0, 0.39, 0.1], [PI / 2 - 0.15, 0, 0]), metalO({ abs: true, b: B.chest }));
    add(xf(sph(0.009, 0.009, 0.006, 10, 8), [0, 0.39, 0.105]), { abs: true, b: B.chest, c: '#A3172A', r: 0.1, e: 0.3 });
  } else if (NK === 'scarf') {
    add(xf(tor(0.07, 0.024, 8, Q(24)), [0, 0.47, -0.02], [PI / 2, 0, 0], [1, 0.9, 1]), { abs: true, b: B.chest, c: '#7A2E3E', r: 0.9, f: 0.2 });
    const g = cap(0.022, 0.08, 8, 3); g.rotateZ(0.2); g.translate(0.045, 0.39, 0.075); add(g, { abs: true, b: B.chest, c: '#7A2E3E', r: 0.9, f: 0.2 });
  }
  // 星星胸針（占星師）
  if (skin.star || sp.antlers) { const g = slab(starShape(0.02, 0.008, 5), 0.005, { bevel: 0.0015 }); g.translate(-0.085, 0.37, 0.12); g.rotateY(-0.35); add(g, metalO({ abs: true, b: B.chest, e: 0.3 })); }
  // 鈕扣
  if (outfit === 'vest' || outfit === 'asym' || outfit === 'cape') for (let k = 0; k < 3; k++) { const y = 0.19 + k * 0.045; add(xf(sph(0.007, 0.007, 0.004, 8, 6), [0, y, profR(TORSO, y) * 0.7 * tS[2] - 0.024]), metalO({ abs: true, b: k ? B.chest : B.spine })); }
  if (outfit === 'patch') for (let k = 0; k < 3; k++) { const y = 0.18 + k * 0.07; add(xf(cyl(0.014, 0.014, 0.006, 12), [0.035, y, profR(coatProf, y) * 0.72 * tS[2] - 0.022], [PI / 2, 0, 0]), { abs: true, b: k ? B.chest : B.spine, c: ['#C9A25A', '#7A2E3E', '#2F6D6A'][k], r: 0.4 }); }
  // 懷錶：錶鏈＋口袋裡的錶（chestP）
  if (acc.watch) {
    const pts = [V(0, 0.27, profR(TORSO, 0.27) * 0.7 - 0.02), V(0.035, 0.25, 0.085), V(0.065, 0.255, 0.082)];
    add(tube(pts, () => 0.0022, { segs: 10, rs: 4 }), metalO({ abs: true, b: B.chest }));
    add(xf(cyl(0.018, 0.018, 0.008, 18), [0, 0, 0.0], [PI / 2 - 0.25, 0.3, 0]), metalO({ b: B.chestP }));
  }

  /* ── 手臂（袖子用兩根骨頭混合，手肘會平順地彎） ── */
  const shirtSleeve = outfit === 'vest' || outfit === 'asym';
  const sleeveC = shirtSleeve ? pal.shirt : coatC, sleeveK = shirtSleeve ? 'base' : clothK;
  const gloveC = acc.gloves ? pal.glove : fur;
  for (const s2 of [1, -1]) {
    const up = s2 > 0 ? B.upL : B.upR, fo = s2 > 0 ? B.foL : B.foR, ha = s2 > 0 ? B.haL : B.haR, pr = s2 > 0 ? B.propL : B.propR;
    const S = bind[up], W = bind[ha], tE = ARM_A / (ARM_A + ARM_B);
    const pts = [V(S.x, S.y + 0.012, S.z), V(S.x, S.y - ARM_A * 0.5, S.z), V(S.x, S.y - ARM_A, S.z), V(S.x, S.y - ARM_A - ARM_B * 0.5, S.z), V(W.x, W.y + 0.004, W.z)];
    const puff = outfit === 'dress' || sp.id === 'sheep';
    const rf = (t) => (0.047 - 0.008 * t + (puff ? 0.02 * Math.max(0, 1 - t * 4) : 0)) * (vestLike ? 0.93 : 1);
    const wf = (x, y, z, t) => (t < 0.3 ? [B.chest, up, sstep(0.0, 0.14, t)] : [up, fo, sstep(tE - 0.07, tE + 0.06, t)]);
    add(tube(pts, rf, { segs: Q(18), rs: Q(14) }), { abs: true, c: sleeveC, k: sleeveK, r: 0.75, uv: [2, 3], w: wf });
    // 肩頭
    add(xf(sph(0.056 * tS[0], 0.034, 0.05, Q(16), Q(12)), [S.x * 0.84, S.y - 0.006, S.z], [0, 0, -s2 * 0.32]), { abs: true, c: outfit === 'dress' ? coatC : vestLike ? (outfit === 'asym' && s2 < 0 ? pal.coat2 : outfit === 'cape' ? pal.vest : coatC) : coatC, k: outfit === 'dress' || !vestLike ? clothK : (outfit === 'asym' ? 'base' : clothK), r: 0.75, b: B.chest, uv: [2, 2] });
    // 袖口：外套袖口＋襯衫袖口
    if (!vestLike && outfit !== 'dress') add(xf(cyl(0.046, 0.046, 0.02, Q(16), true), [W.x, W.y + 0.03, W.z]), { abs: true, b: fo, c: skin.neonTrim ? '#2EF2DC' : pal.coat2, r: 0.5, e: skin.neonTrim ? 1.2 : 0, m: pal.coat2 === '#C9A25A' || pal.coat2 === '#E2C075' || pal.coat2 === '#E8C77A' ? 0.8 : 0 });
    add(lathe([[0.04, 0.0], [0.043, 0.006], [0.043, 0.018], [0.037, 0.022]], Q(16), null, 1, 0).translate(W.x, W.y - 0.006, W.z), { abs: true, b: fo, c: puff ? pal.shirt : pal.shirt, r: 0.7, f: 0.1 });
    if (!puff) add(xf(cyl(0.0042, 0.0042, 0.0024, 10), [W.x + s2 * 0.0438, W.y + 0.005, W.z + 0.004], [0, 0, PI / 2]), metalO({ abs: true, b: fo, r: 0.2 }));
    // 袖口外側三顆小釦子
    if (!vestLike && outfit !== 'dress') for (let k = 0; k < 3; k++) add(xf(sph(0.0048, 0.0048, 0.003, 8, 6), [W.x + s2 * 0.0475, W.y + 0.045 + k * 0.0125, W.z + 0.004], [0, s2 * PI / 2, 0]), metalO({ abs: true, b: fo }));
    // 蕾絲袖口：從袖口往手背散開一圈波浪邊（不再是一個白圈）
    if (puff) for (const fl of [false, true]) {
      const g = lathe([[0.041, 0.006], [0.044, -0.004], [0.05, -0.014], [0.056, -0.02]].map((q) => (fl ? [q[0] - 0.0018, q[1]] : q)), Q(28), null, 1, 0, { flip: fl });
      const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y < -0.012) { const a = Math.atan2(P.getX(i), P.getZ(i)); P.setY(i, y + Math.abs(Math.sin(a * 7)) * 0.006); } }
      g.computeVertexNormals(); g.translate(W.x, W.y, W.z); add(g, { abs: true, b: fo, c: pal.shirt, r: 0.88, f: 0.2, dt: 'fab', dta: 0.5 });
    }
    // 手（手套或肉球）：手指沿 -y，手心朝 -z，拇指朝身體中線
    const hand = (g, o) => add(g, Object.assign({ b: ha, c: gloveC, r: acc.gloves ? (gloveC === pal.glove && /^#3B|^#2B|^#14/.test(gloveC) ? 0.45 : 0.75) : 0.82, f: acc.gloves ? 0.08 : furF }, o || {}));
    hand(xf(sph(0.034, 0.04, 0.017, Q(14), Q(10)), [0, -0.038, 0]));
    for (let k = 0; k < 3; k++) { const x = (k - 1) * 0.018; const g = cap(0.0098, 0.03, 7, 3); g.rotateX(-0.25); g.translate(x, -0.085 + Math.abs(k - 1) * 0.005, -0.004); hand(g); }
    // 爪子：指尖手背那一側露出一點點彎爪（不戴手套的肉食動物）
    if (!acc.gloves && sp.claw) {
      const d = V(0, -Math.cos(0.25), Math.sin(0.25)), nB = V(0, Math.sin(0.25), Math.cos(0.25)), qd = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
      for (let k = 0; k < 3; k++) { const c0 = V((k - 1) * 0.018, -0.085 + Math.abs(k - 1) * 0.005, -0.004).addScaledVector(d, 0.0205).addScaledVector(nB, 0.0052); const g = cone(0.0029, 0.0085, 6); g.translate(0, 0.0042, 0); g.applyQuaternion(qd); g.translate(c0.x, c0.y, c0.z); hand(g, { c: sp.claw, r: 0.3, f: 0.05 }); }
    }
    { const g = cap(0.0102, 0.026, 7, 3); g.rotateZ(s2 * 0.75); g.rotateX(-0.3); g.translate(-s2 * 0.032, -0.036, -0.008); hand(g); }
    if (acc.gloves) hand(xf(cyl(0.032, 0.034, 0.016, Q(14), true), [0, 0.0, 0]), { c: gloveC });
    // 手套背面三道縫線（經典的 glove points）
    if (acc.gloves) { const stC = '#' + new T.Color(gloveC).lerp(new T.Color(/^#[0-3]/.test(gloveC) ? '#9a8c7a' : '#8a7a70'), /^#[0-3]/.test(gloveC) ? 0.5 : 0.38).getHexString(); for (let k = 0; k < 3; k++) { const x = (k - 1) * 0.011; hand(tube([V(x * 0.8, -0.012, 0.0165), V(x, -0.034, 0.0178), V(x * 1.1, -0.054, 0.0165)], () => 0.0011, { segs: 6, rs: 4 }), { c: stC, r: 0.6, f: 0 }); } }
    // 手上的道具：懷錶（左手）／一張牌（右手）／扇形牌（狐狸，左手）
    if (s2 > 0 && acc.watch && sp.idle === 'watch') {
      add(xf(cyl(0.022, 0.022, 0.009, 20), [0, -0.005, -0.012], [PI / 2, 0, 0]), metalO({ b: pr }));
      add(xf(cyl(0.019, 0.019, 0.002, 20), [0, -0.005, -0.017], [PI / 2, 0, 0]), { b: pr, c: '#F4EEDC', r: 0.3 });
      for (let k = 0; k < 2; k++) add(xf(cyl(0.0012, 0.0012, k ? 0.012 : 0.009, 4), [0, -0.005 + (k ? 0.005 : 0.003), -0.019], [0, 0, k ? 0 : 1.2]), { b: pr, c: '#121014', r: 0.4 });
      add(xf(tor(0.004, 0.0015, 4, 10), [0, 0.02, -0.012]), metalO({ b: pr }));
    }
    const card = (b, ox, oz, rz) => { const g = new T.BoxGeometry(0.055, 0.078, 0.0018); g.rotateZ(rz || 0); g.translate(ox || 0, -0.02, oz || -0.016); add(g, { b, c: '#F2E6D2', r: 0.55, cf: (x, y, z) => (z < bind[b].z + (oz || -0.016) ? '#1A0F16' : null) }); };
    if (s2 < 0 && (sp.idle === 'card' || sp.play === 'magic')) card(pr);
    if (s2 > 0 && sp.play === 'fan') for (let k = 0; k < 3; k++) card(pr, (k - 1) * 0.014, -0.016 - k * 0.002, (k - 1) * 0.35);
  }

  /* ── 腿 ── */
  for (const s2 of [1, -1]) {
    const hip = V(0.085 * s2, 0.06, -0.01), knee = V(0.095 * s2, 0.07, 0.26), ankle = V(0.1 * s2, -0.47, 0.29);
    const trC = skirtT ? pal.trous : pal.trous;
    add(tube([hip, hip.clone().lerp(knee, 0.5), knee], (t) => 0.06 - t * 0.008, { segs: 8, rs: Q(12), cap1: true }), { abs: true, b: B.base, c: trC, r: 0.8, dt: 'fab' });
    add(tube([knee, knee.clone().lerp(ankle, 0.5), ankle], (t) => 0.048 - t * 0.012, { segs: 8, rs: Q(12), cap0: true }), { abs: true, b: B.base, c: trC, r: 0.8, dt: 'fab' });
    add(xf(sph(0.048, 0.036, 0.09, Q(14), Q(10)), [0.1 * s2, -0.525, 0.33]), { abs: true, b: B.base, c: pal.shoe, r: 0.28, m: 0.1 });
    add(xf(cyl(0.04, 0.046, 0.03, Q(12)), [0.1 * s2, -0.475, 0.29]), { abs: true, b: B.base, c: pal.shoe, r: 0.3 });
  }

  /* ── 尾巴 ── */
  const TL = sp.tail, tb = [bind[B.t1], bind[B.t2], bind[B.t3]];
  const tw = (x, y, z, t) => (t < 0.45 ? [B.t1, B.t2, sstep(0.2, 0.45, t)] : [B.t2, B.t3, sstep(0.55, 0.8, t)]);
  if (TL === 'puff') add(xf(sph(0.048, 0.046, 0.044, Q(14), Q(10)), [0, 0, 0]), furO({ b: B.t1, c: sp.id === 'deer' ? fur2 : fur, r: 0.95, f: 0.6 }));
  else if (TL === 'cat') {
    const pts = [tb[0], V(0.08, 0.035, -0.19), tb[1], V(0.25, 0.05, -0.18), tb[2], V(0.33, 0.2, -0.1), V(0.31, 0.3, -0.06)];
    add(tube(pts, (t) => 0.022 - t * 0.008, { segs: Q(28), rs: Q(10), cap1: true }), furO({ abs: true, w: tw }));
  } else if (TL === 'fox' || TL === 'ringed' || TL === 'wolf') {
    const pts = TL === 'wolf' ? [tb[0], V(0.08, 0.04, -0.17), tb[1], V(0.24, -0.01, -0.13), tb[2], V(0.31, -0.18, -0.03), V(0.3, -0.27, 0.0)]
      : [tb[0], V(0.08, 0.05, -0.17), tb[1], V(0.24, 0.07, -0.13), tb[2], V(0.3, 0.14, 0.02), V(0.28, 0.18, 0.08)];
    const r0 = TL === 'wolf' ? 0.05 : 0.058;
    const tip = TL === 'fox' ? '#F6EEE6' : TL === 'wolf' ? '#3A3E46' : null;
    add(tube(pts, (t) => r0 * Math.sin(PI * (0.15 + t * 0.8)) * (1 - t * 0.25) + 0.012, { segs: Q(28), rs: Q(14), cap0: true, cap1: true }), furO({ abs: true, w: tw, r: 0.95, f: 0.55, cf: (x, y, z, t) => (TL === 'ringed' ? (Math.floor(t * 9) % 2 ? '#2A2724' : null) : t > 0.82 ? tip : null) }));
  } else if (TL === 'feather') {
    for (let k = 0; k < 5; k++) { const g = slab(shapeOf([[0, 0], [0.018, -0.04], [0.014, -0.16], [0, -0.18], [-0.014, -0.16], [-0.018, -0.04]], true), 0.004); g.rotateZ((k - 2) * 0.22); g.rotateX(0.5); g.translate((k - 2) * 0.012, 0, -0.005 * Math.abs(k - 2)); add(g, furO({ b: B.t1, c: sp.id === 'owl' ? '#4A3424' : fur, cf: sp.id === 'owl' ? (x, y) => (Math.floor((y - tb[0].y) * 60) % 2 ? '#6E5038' : null) : null })); }
  }

  /* ── 翅膀 ── */
  if (sp.wings === 'crow') for (const s2 of [1, -1]) {
    const wb = s2 > 0 ? B.wingL : B.wingR;
    for (let k = 0; k < 6; k++) {
      const len = 0.2 + k * 0.035;
      const g = slab(shapeOf([[0, 0], [0.02, -0.03], [0.022, -len * 0.7], [0.004, -len], [-0.016, -len * 0.75], [-0.016, -0.03]], true), 0.005);
      g.rotateZ(s2 * (0.25 + k * 0.1)); g.rotateY(s2 * 0.25); g.translate(s2 * k * 0.008, -0.01 - k * 0.006, -0.004 * k);
      add(g, furO({ b: wb, r: 0.38, m: 0.3, f: 0.2 }));
    }
  }
  let wingTex = null;
  if (sp.wings === 'moth') {
    wingTex = tex('mothwing');
    for (const s2 of [1, -1]) {
      const wb = s2 > 0 ? B.wingL : B.wingR;
      const lobes = [[[0, 0], [0.1, 0.12], [0.24, 0.2], [0.3, 0.14], [0.26, 0.02], [0.12, -0.02]], [[0, -0.01], [0.1, -0.05], [0.2, -0.16], [0.16, -0.24], [0.06, -0.16]]];
      lobes.forEach((L2) => {
        const g = new T.ShapeGeometry(shapeOf(L2, true), 16); const P = g.attributes.position, UV = g.attributes.uv;
        for (let i = 0; i < P.count; i++) { UV.setXY(i, P.getX(i) / 0.3, 0.5 + P.getY(i) / 0.5); P.setZ(i, -Math.pow(P.getX(i), 2) * 0.5); }
        g.computeVertexNormals();
        if (s2 < 0) { g.scale(-1, 1, 1); flipWinding(g); }
        g.rotateY(s2 * -0.5);
        add(g, { b: wb, k: 'wing', c: '#FFFFFF', r: 0.4, m: 0.1, e: 0.35 });
      });
    }
  }

  /* ── 配飾：帽子、眼鏡 ── */
  const hatType = skin.hat || sp.hat;
  if (acc.hat) {
    const at = sp.hatAt, sc = at[3] * (hatType === 'mini' ? 0.62 : 1), y0 = at[0], z0 = at[1], tilt = at[2];
    const hp = (g) => { g.scale(sc, sc, sc); g.rotateZ(tilt); g.rotateX(-0.12); g.translate(0, y0, z0); return g; };
    if (hatType === 'top' || hatType === 'mini') {
      const hc = L0.skin === 'tea' ? '#2A3550' : L0.skin === 'neon' ? '#0B0D14' : '#141217';
      add(hp(lathe([[0.0, 0.0], [0.122, 0.0], [0.125, 0.006], [0.105, 0.012], [0.078, 0.014], [0.074, 0.05], [0.08, 0.16], [0.082, 0.17], [0.0, 0.172]], Q(28), null, 1, 0)), { b: H, c: hc, r: 0.42, m: 0.1 });
      add(hp(lathe([[0.0755, 0.016], [0.077, 0.05], [0.077, 0.052]], Q(28), null, 1, 0)), { b: H, c: L0.skin === 'tea' ? '#8DB6E2' : L0.skin === 'neon' ? '#FF3D8B' : sp.id === 'crow' ? '#7A1020' : met[0], r: 0.45, m: L0.skin === 'classic' && sp.id !== 'crow' ? 0.8 : 0.1, e: L0.skin === 'neon' ? 1.2 : 0 });
      if (L0.skin === 'tea' || hatType === 'mini') { const g = slab(starShape(0.014, 0.006, 5), 0.004); g.translate(0.07, 0.035, 0.03); add(hp(g), metalO({ b: H })); }
    } else if (hatType === 'astro') {
      add(hp(lathe([[0.0, 0.0], [0.16, 0.0], [0.15, 0.008], [0.09, 0.016], [0.06, 0.1], [0.03, 0.2], [0.0, 0.27]], Q(28), null, 1, 0)), { b: H, c: '#FFFFFF', k: 'cloth', r: 0.7, uv: [4, 2] });
      const g = slab(starShape(0.022, 0.009, 5), 0.005); g.translate(0.0, 0.27, 0.0); add(hp(g), metalO({ b: H, e: 0.4 }));
    } else if (hatType === 'jester') {
      add(hp(sph(0.13, 0.06, 0.13, Q(20), Q(10), { tl: PI / 2 })), { b: H, c: '#FFFFFF', k: 'cloth', r: 0.7, uv: [3, 1] });
      for (const sx of [1, -1]) {
        const pts = [V(0.04 * sx, 0.04, 0), V(0.12 * sx, 0.1, 0), V(0.2 * sx, 0.06, 0.02), V(0.22 * sx, -0.04, 0.04)];
        const g = tube(pts, (t) => 0.045 * (1 - t * 0.85), { segs: 14, rs: 10 }); add(hp(g), { b: H, c: sx > 0 ? '#A3172A' : '#141014', r: 0.7 });
        add(hp(xf(sph(0.016, 0.016, 0.016, 10, 8), [0.22 * sx, -0.055, 0.04])), metalO({ b: H }));
      }
    }
  }
  if (acc.glasses) {
    const gt = skin.glasses || sp.glasses, eL = bind[B.eyeL], er = sp.er;
    const fc = gt === 'visor' ? '#2EF2DC' : met[0];
    const ez = (x) => V(x, eL.y - HB.y, eL.z - HB.z + er * 0.62 + 0.008);
    if (gt === 'visor') {
      const g = lathe([[0.135, -0.018], [0.137, 0.0], [0.135, 0.018]], Q(30), (y) => 2.15, 0.95, 0); g.translate(0, eL.y - HB.y, -0.01);
      add(g, { b: H, c: '#1A2A3A', r: 0.1, m: 0.6, e: 0.4 });
      const g2 = lathe([[0.138, 0.017], [0.138, 0.02]], Q(30), () => 2.15, 0.95, 0); g2.translate(0, eL.y - HB.y, -0.01); add(g2, { b: H, c: '#2EF2DC', e: 1.6, r: 0.3 });
    } else {
      const sides = gt === 'monocle' ? [-1] : [1, -1];
      sides.forEach((sx) => {
        const c = ez(eL.x * sx), r = er * 1.25;
        const g = tor(r, 0.0028, 6, Q(24)); if (gt === 'half') g.scale(1.15, 0.72, 1); g.translate(c.x, c.y, c.z); add(g, metalO({ b: H, c: fc }));
        if (gt !== 'monocle') { const tp = [V(c.x + sx * r, c.y, c.z - 0.004), V(sx * (R * s[0] * 0.98), c.y + 0.004, c.z - 0.06), V(sx * (R * s[0] * 0.96), c.y, -0.03)]; add(tube(tp, () => 0.002, { segs: 8, rs: 4 }), metalO({ b: H, c: fc })); }
      });
      if (gt === 'monocle') { const c = ez(-eL.x); const pts = [V(c.x - 0.02, c.y - er * 1.2, c.z), V(c.x - 0.04, c.y - 0.08, c.z - 0.01), V(-0.07, -0.08, 0.06), V(-0.08, -0.13, 0.08)]; add(tube(pts, () => 0.0015, { segs: 12, rs: 4 }), metalO({ b: H, c: fc })); }
      else { const a = ez(eL.x - er * 1.25), b = ez(-eL.x + er * 1.25); add(tube([a, V(0, a.y + 0.008, a.z + 0.006), b], () => 0.0022, { segs: 8, rs: 4 }), metalO({ b: H, c: fc })); }
    }
  }

  /* ── 合成 mesh ── */
  const geos = bld.done();
  const u = { bones: { value: new Float32Array(NB * 16) }, glow: { value: 0 }, detail: !opts.lowQ };
  const group = new T.Group(); group.name = 'lm:avatar:' + L0.id;
  const mats = [], meshes = [];
  const depth = skinMat(u, 'depth'); mats.push(depth);
  const mk = (g, m, shadow) => { const me = new T.Mesh(g, m); me.frustumCulled = false; me.castShadow = !!shadow; me.receiveShadow = true; me.customDepthMaterial = depth; group.add(me); meshes.push(me); mats.push(m); return me; };
  if (geos.base) mk(geos.base, skinMat(u, 'std'), true);
  if (geos.cloth) mk(geos.cloth, skinMat(u, 'std', pal.pat === 'neon' ? { map: pat, emissiveMap: pat, emissiveIntensity: 0.9 } : { map: pat }), true);
  if (geos.wing) mk(geos.wing, skinMat(u, 'std', { map: wingTex, transparent: true, side: T.DoubleSide, depthWrite: false }), false).renderOrder = 2;

  // 面具（掛在頭上的一般 mesh；淘汰演出「假面破碎」會用到它）
  const maskGeo = maskGeometry(sp, Lt);
  const mk2 = maskTexture(sp, Lt, L0.skin), MK = mk2.K;
  const maskMat = new T.MeshStandardMaterial({ map: mk2.tex, alphaTest: 0.5, side: T.DoubleSide, metalness: MK.metal, roughness: MK.rough });
  if (MK.glow) { maskMat.emissive = new T.Color('#ffffff'); maskMat.emissiveMap = mk2.tex; maskMat.emissiveIntensity = 0.55; }
  const maskDepth = new T.MeshDepthMaterial({ map: mk2.tex, alphaTest: 0.5, side: T.DoubleSide });
  mats.push(maskMat, maskDepth);
  const makeMask = () => { const m = new T.Mesh(maskGeo, maskMat); m.castShadow = true; m.customDepthMaterial = maskDepth; m.renderOrder = 1; return m; };

  const head = new T.Object3D(); head.name = 'lm:head'; head.matrixAutoUpdate = false; group.add(head);
  let maskMesh = null;
  if (acc.mask) { maskMesh = makeMask(); head.add(maskMesh); }

  const rig = makeRig(sp, L0, bones, bind, u, group, head);
  Object.defineProperties(group, Object.getOwnPropertyDescriptors(rig.api));   // 保留 state／acting 的 getter
  group.head = head; group.maskGeo = maskGeo; group.maskMat = maskMat; group.maskDepth = maskDepth; group.maskMesh = maskMesh; group.makeMask = makeMask; group.look = L0; group.acc = acc;
  group.meshes = meshes;
  { let top = 0; meshes.forEach((me) => { const P = me.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) top = Math.max(top, P.getY(i)); }); group.tagY = Math.max(0.2, top - (HEAD_Y + HC) + 0.07); }   // 名牌放在頭頂（含耳朵、角、帽子）上方
  group.crystal = (ms) => {
    meshes.forEach((me) => { const m = me.material; m.transparent = true; m.depthWrite = true; m.needsUpdate = true; });
    const st = { k: 0 };
    return W3D.anim.tween(st, { k: 1 }, ms || 1600, { ease: 'inOut', onUpdate: () => {
      meshes.forEach((me) => { const m = me.material; m.color.setRGB(lerp(1, 0.62, st.k), lerp(1, 0.86, st.k), lerp(1, 1.15, st.k)); m.opacity = 1 - st.k * 0.55; m.emissive.set('#5fb8ff'); m.emissiveIntensity = st.k * 0.55; });
      u.glow.value = st.k * 2;
    } });
  };
  group.dispose = () => {
    meshes.forEach((me) => { me.geometry.dispose(); });
    mats.forEach((m) => m.dispose());
    maskGeo.dispose();
  };
  group.userData.lmAvatar = true;
  group.update(0);
  return group;
}
function profR(prof, y) {
  for (let i = 0; i < prof.length - 1; i++) { const a = prof[i], b = prof[i + 1]; if ((y >= a[1] && y <= b[1]) || (y <= a[1] && y >= b[1])) { const t = (y - a[1]) / ((b[1] - a[1]) || 1); return lerp(a[0], b[0], t); } }
  return prof[prof.length - 1][0];
}
/* 威尼斯半臉面具：貼著頭骨的雙曲面（細網格）＋畫在貼圖上的輪廓、眼洞與金色花紋（alphaTest 切邊）。
 * 版型座標：x＝沿著臉的弧長、y＝眼睛那條線上下；眼洞正好對著眼睛。 */
function maskShape(sp, Lt) {
  const er = sp.er, ex = Lt.eye.x, w = Math.max(0.105, ex + er * 1.9), h = 0.07;
  return { er, ex, w, h, y0: -h * 0.62, y1: h * 0.88 };
}
function maskPath(ctx, M, X, Y) {
  const { w, h } = M;
  ctx.beginPath();
  ctx.moveTo(X(-w), Y(0.012));
  ctx.bezierCurveTo(X(-w * 0.95), Y(h * 0.75), X(-w * 0.4), Y(h * 0.85), X(0), Y(h * 0.55));
  ctx.bezierCurveTo(X(w * 0.4), Y(h * 0.85), X(w * 0.95), Y(h * 0.75), X(w), Y(0.012));
  ctx.bezierCurveTo(X(w * 0.9), Y(-h * 0.55), X(w * 0.35), Y(-h * 0.6), X(0.018), Y(-h * 0.28));
  ctx.quadraticCurveTo(X(0), Y(-h * 0.12), X(-0.018), Y(-h * 0.28));
  ctx.bezierCurveTo(X(-w * 0.35), Y(-h * 0.6), X(-w * 0.9), Y(-h * 0.55), X(-w), Y(0.012));
  ctx.closePath();
}
const MASK_LOOK = {
  classic: { a: '#F6F1EA', b: '#D8CFC2', line: '#C9A25A', orn: '#B8913F', metal: 0.15, rough: 0.32 },
  tea: { a: '#FBFAF7', b: '#DCE6F2', line: '#9DB3CF', orn: '#8DB6E2', metal: 0.12, rough: 0.3 },
  noble: { a: '#F2D88E', b: '#A8813A', line: '#FFF0C2', orn: '#3A2A12', metal: 0.85, rough: 0.28 },
  masq: { a: '#F4DA92', b: '#9E7834', line: '#FFF2C8', orn: '#5A0E1C', metal: 0.85, rough: 0.26 },
  astro: { a: '#22306A', b: '#0E1430', line: '#E8C77A', orn: '#E8C77A', metal: 0.3, rough: 0.3, stars: 1 },
  jester: { a: '#F4F0EA', b: '#141014', line: '#E8C27A', orn: '#8E1426', metal: 0.2, rough: 0.3, split: 1 },
  neon: { a: '#12141C', b: '#0B0D14', line: '#2EF2DC', orn: '#FF3D8B', metal: 0.4, rough: 0.25, glow: 1 }
};
const maskTexCache = new Map();
function maskTexture(sp, Lt, skin) {
  const M = maskShape(sp, Lt), key = [skin, M.w.toFixed(4), M.ex.toFixed(4), M.er.toFixed(4)].join('|');
  if (maskTexCache.has(key)) return maskTexCache.get(key);
  const K = MASK_LOOK[skin] || MASK_LOOK.classic, W = 512, H = 256;
  const c = cv(W, H), x = c.getContext('2d');
  const X = (v) => (v + M.w) / (2 * M.w) * W, Y = (v) => (M.y1 - v) / (M.y1 - M.y0) * H;
  x.save(); maskPath(x, M, X, Y); x.clip();
  // 底色
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, K.a); g.addColorStop(1, K.b); x.fillStyle = g;
  if (K.split) { x.fillStyle = K.a; x.fillRect(0, 0, W / 2, H); x.fillStyle = K.b; x.fillRect(W / 2, 0, W / 2, H); } else x.fillRect(0, 0, W, H);
  if (K.stars) { x.fillStyle = K.orn; for (let i = 0; i < 26; i++) { const sx = (i * 97 % 89) / 89 * W, sy = (i * 53 % 61) / 61 * H, r = 1.2 + (i % 3); x.beginPath(); x.arc(sx, sy, r, 0, TAU); x.fill(); } }
  // 額頭上的捲草花紋（左右對稱）
  x.strokeStyle = K.orn; x.lineCap = 'round'; x.globalAlpha = 0.85;
  for (const sx of [1, -1]) {
    const ox = W / 2, s2 = (v) => ox + sx * v;
    x.lineWidth = 5; x.beginPath(); x.moveTo(s2(8), Y(M.h * 0.45)); x.bezierCurveTo(s2(60), Y(M.h * 0.8), s2(120), Y(M.h * 0.62), s2(150), Y(M.h * 0.42)); x.stroke();
    x.lineWidth = 3.5; x.beginPath(); x.arc(s2(150) - sx * 10, Y(M.h * 0.42) + 2, 10, sx > 0 ? -2.6 : -0.5, sx > 0 ? 1.0 : 3.6, sx < 0); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.moveTo(s2(70), Y(M.h * 0.7)); x.quadraticCurveTo(s2(84), Y(M.h * 0.95), s2(104), Y(M.h * 0.78)); x.stroke();
    x.beginPath(); x.moveTo(X(sx * M.w * 0.92), Y(-M.h * 0.05)); x.bezierCurveTo(X(sx * M.w * 0.8), Y(-M.h * 0.42), X(sx * M.w * 0.45), Y(-M.h * 0.5), X(sx * M.w * 0.28), Y(-M.h * 0.34)); x.stroke();
  }
  x.globalAlpha = 1;
  // 眉心的寶石
  x.fillStyle = K.line; x.beginPath(); x.moveTo(W / 2, Y(M.h * 0.5)); x.lineTo(W / 2 + 9, Y(M.h * 0.3)); x.lineTo(W / 2, Y(M.h * 0.1)); x.lineTo(W / 2 - 9, Y(M.h * 0.3)); x.closePath(); x.fill();
  // 外框
  x.strokeStyle = K.line; x.lineWidth = 9; maskPath(x, M, X, Y); x.stroke();
  x.restore();
  // 眼洞＋金邊
  const rx = M.er * 1.12 / (2 * M.w) * W, ry = M.er * 0.86 / (M.y1 - M.y0) * H;
  for (const sx of [1, -1]) {
    const cx = X(M.ex * sx), cy = Y(0.004);
    x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, TAU); x.fill();
    x.globalCompositeOperation = 'source-over'; x.strokeStyle = K.line; x.lineWidth = 6; x.beginPath(); x.ellipse(cx, cy, rx + 3, ry + 3, 0, 0, TAU); x.stroke();
    x.beginPath(); x.moveTo(cx - sx * (rx + 3), cy); x.quadraticCurveTo(cx - sx * (rx + 26), cy - ry * 0.4, cx - sx * (rx + 22), cy - ry - 18); x.lineWidth = 3.5; x.stroke();
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const out = { tex: t, K, M };
  maskTexCache.set(key, out);
  return out;
}
function maskGeometry(sp, Lt) {
  const M = maskShape(sp, Lt), R = Lt.R, s = sp.skull, ed = Lt.ed;
  const thE = Math.atan2(ed.x, ed.z), phE = Math.asin(clamp(ed.y, -1, 1)), kx = thE / Math.max(1e-4, Lt.eye.x);
  const NX = 34, NY = 16, pos = [], nrm = [], uv = [], idx = [], gap = 0.0065;
  for (let j = 0; j <= NY; j++) {
    const v = j / NY, ys = M.y0 + (M.y1 - M.y0) * v, ph = phE + (ys - 0.004) / (R * s[1]);
    for (let i = 0; i <= NX; i++) {
      const u = i / NX, xs = -M.w + 2 * M.w * u, th = xs * kx;
      const nx = Math.sin(th) * Math.cos(ph), ny = Math.sin(ph), nz = Math.cos(th) * Math.cos(ph);
      const n = V(nx / s[0], ny / s[1], nz / s[2]).normalize();
      pos.push(R * s[0] * nx + n.x * gap, HC + R * s[1] * ny + n.y * gap, R * s[2] * nz + n.z * gap);
      nrm.push(n.x, n.y, n.z); uv.push(u, v);
    }
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

/* ───────────────────────── 動作與姿態 ───────────────────────── */
const REST = {
  lean: 0.08, tw: 0, sw: 0, bob: 0, hx: 0, hy: 0, hz: 0,
  lx: 0.125, ly: 0.236, lz: 0.275, rx: -0.125, ry: 0.236, rz: 0.275, lwx: 0, lwy: 0, lwz: 0, rwx: 0, rwy: 0, rwz: 0, lflat: 1, rflat: 1, lel: 1, rel: 1,
  e1: 0, e1R: 0, e2: 0, e2R: 0, es: 0, open: 1, bl: 0, br: 0, smile: 0, mo: 0, tamp: 1, wing: 0, flap: 0, pl: 0, pr: 0, cp: 1, glow: 0
};
const CH = Object.keys(REST);
const HAND_UP = { lflat: 0, rflat: 0 };
// 動作：d＝長度（秒），k＝關鍵影格 [時間, { 頻道: 值 }]（頭尾自動回到原本的姿態），o＝疊加的擺動 [頻道, 幅度, 頻率, 開始, 結束]
const ACTS = {
  // ── 通用 ──
  play: { d: 1.3, k: [[0.32, { lean: 0.28, rx: -0.05, ry: 0.25, rz: 0.42, hx: 0.18 }], [0.62, { lean: 0.3, rx: -0.02, ry: 0.236, rz: 0.47, hx: 0.2 }], [0.95, { lean: 0.16, hx: 0.08 }]] },
  challenge: { d: 1.6, k: [[0.25, { lean: 0.16, rx: -0.09, ry: 0.44, rz: 0.36, rflat: 0, rwx: -1.1, rwz: 0.2, bl: 0.35, br: 0.35, mo: 0.6, hx: -0.06 }], [1.1, { lean: 0.16, rx: -0.08, ry: 0.45, rz: 0.38, rflat: 0, rwx: -1.1, bl: 0.3, br: 0.3, mo: 0.2 }]] },
  win: { d: 2.4, k: [[0.4, Object.assign({ lx: 0.24, ly: 0.74, lz: 0.08, rx: -0.24, ry: 0.74, rz: 0.08, lwx: -2.6, rwx: -2.6, hx: -0.22, smile: 1, open: 0.7, lean: 0, bob: 0.015 }, HAND_UP)], [1.9, Object.assign({ lx: 0.25, ly: 0.76, lz: 0.08, rx: -0.25, ry: 0.76, rz: 0.08, lwx: -2.6, rwx: -2.6, hx: -0.18, smile: 1, open: 0.7, lean: 0 }, HAND_UP)]], o: [['hz', 0.08, 1.3, 0.4, 2.0]] },
  out: { d: 2.2, hold: true, k: [[0.5, { lean: 0.02, hx: 0.3, open: 0.5, mo: 0.4, bl: 0.3, br: 0.3 }], [1.3, { lean: -0.06, hx: 0.42, open: 0.3, lx: 0.1, ly: 0.12, lz: 0.16, rx: -0.1, ry: 0.12, rz: 0.16, e1: 0.35, e1R: 0.35, smile: -0.6 }]] },
  smile: { d: 1.4, k: [[0.25, { smile: 1, open: 0.62, hz: 0.06, bl: 0.15, br: 0.15 }], [1.1, { smile: 1, open: 0.62, hz: 0.05 }]] },
  squint: { d: 1.4, k: [[0.25, { open: 0.38, bl: -0.25, br: -0.25, hx: 0.05 }], [1.1, { open: 0.4, bl: -0.2, br: -0.2 }]] },
  surprise: { d: 1.2, k: [[0.15, { open: 1.35, bl: 0.5, br: 0.5, mo: 1, lean: -0.02, bob: 0.012, hx: -0.08 }], [0.8, { open: 1.3, bl: 0.45, br: 0.45, mo: 0.8 }]] },
  wave: { d: 1.8, k: [[0.35, Object.assign({ rx: -0.24, ry: 0.62, rz: 0.2, rwx: -2.4, smile: 0.8 }, HAND_UP)], [1.4, Object.assign({ rx: -0.24, ry: 0.62, rz: 0.2, rwx: -2.4, smile: 0.8 }, HAND_UP)]], o: [['rx', 0.04, 2.2, 0.35, 1.4], ['rwz', 0.35, 2.2, 0.35, 1.4]] },
  nod: { d: 0.95, k: [[0.22, { hx: 0.16 }], [0.45, { hx: -0.02 }], [0.68, { hx: 0.12 }]] },
  think: { d: 2.6, k: [[0.5, Object.assign({ rx: -0.03, ry: 0.56, rz: 0.12, rwx: -1.9, rwy: 0.4, hz: 0.12, hy: 0.18, hx: 0.06, open: 0.75, br: 0.3, bl: -0.1 }, HAND_UP)], [2.0, Object.assign({ rx: -0.03, ry: 0.56, rz: 0.12, rwx: -1.9, rwy: 0.4, hz: 0.14, hy: 0.2, hx: 0.08, open: 0.72, br: 0.3 }, HAND_UP)]] },

  // ── 白兔 ──
  watch: { d: 3.4, k: [[0.5, Object.assign({ lx: 0.03, ly: 0.36, lz: 0.2, lwx: -1.0, lwz: -0.4, pl: 1, cp: 0, hx: 0.24, hy: 0.12, lflat: 0 })], [2.6, Object.assign({ lx: 0.03, ly: 0.37, lz: 0.21, lwx: -1.0, lwz: -0.4, pl: 1, cp: 0, hx: 0.22, hy: 0.1, lflat: 0, open: 0.8 })], [2.85, { pl: 0, cp: 1 }]] },
  elegant: { d: 1.5, k: [[0.4, { lean: 0.26, rx: -0.07, ry: 0.27, rz: 0.4, rwz: -0.25, hz: -0.08, smile: 0.5 }], [0.8, { lean: 0.3, rx: -0.03, ry: 0.236, rz: 0.47, rwz: -0.3, hz: -0.08, smile: 0.6, open: 0.8 }], [1.15, { lean: 0.14, smile: 0.4 }]] },
  ears: { d: 1.8, k: [[0.18, { e1: -0.45, e1R: -0.45, e2: 0, e2R: 0, es: -0.06, open: 1.18, bl: 0.45, br: 0.45, hx: -0.05, lean: 0.12 }], [1.2, { e1: -0.42, e1R: -0.42, e2: 0, e2R: 0, es: -0.05, open: 1.12, bl: 0.4, br: 0.4, lean: 0.12, rx: -0.08, ry: 0.236, rz: 0.36 }]], o: [['e1', 0.08, 7, 0.2, 0.6], ['e1R', 0.08, 7, 0.25, 0.65]] },
  // ── 黑貓 ──
  tail: { d: 3.2, k: [[0.5, { tamp: 3, hz: 0.1, open: 0.6, smile: 0.3, hy: -0.12 }], [2.6, { tamp: 3, hz: 0.12, open: 0.55, smile: 0.3, hy: -0.15 }]] },
  slide: { d: 1.3, k: [[0.35, { lean: 0.22, rx: -0.09, ry: 0.236, rz: 0.4, rwy: 0.4, open: 0.7, hz: 0.06 }], [0.7, { lean: 0.26, rx: 0.0, ry: 0.236, rz: 0.48, rwy: 0.2, open: 0.65 }], [1.0, { lean: 0.12 }]] },
  smug: { d: 1.9, k: [[0.3, { open: 0.42, br: 0.6, bl: -0.25, hz: 0.12, hy: 0.12, smile: 0.4, hx: -0.06 }], [1.4, { open: 0.45, br: 0.6, bl: -0.2, hz: 0.12, hy: 0.12, smile: 0.45 }]] },
  // ── 赤狐 ──
  tie: { d: 2.6, k: [[0.5, Object.assign({ rx: -0.02, ry: 0.42, rz: 0.15, rwx: -1.6, hx: -0.12, hy: -0.06 }, HAND_UP)], [1.2, Object.assign({ rx: -0.015, ry: 0.4, rz: 0.15, rwx: -1.6, hx: -0.1 }, HAND_UP)], [1.8, Object.assign({ rx: -0.02, ry: 0.42, rz: 0.15, rwx: -1.6, hx: -0.12, smile: 0.3 }, HAND_UP)]] },
  fan: { d: 2.0, k: [[0.4, { lx: 0.06, ly: 0.42, lz: 0.28, lwx: -1.3, lwz: 0.3, lflat: 0, pl: 1, hx: 0.12, smile: 0.5 }], [1.0, { lx: 0.06, ly: 0.42, lz: 0.28, lwx: -1.3, lwz: 0.3, lflat: 0, pl: 1, lean: 0.22, rx: -0.04, ry: 0.236, rz: 0.45, smile: 0.6 }], [1.5, { pl: 0, lean: 0.12 }]] },
  grin: { d: 1.8, k: [[0.3, { smile: 1, open: 0.62, hz: -0.14, hy: 0.16, bl: 0.35, br: -0.05, e1: -0.1, e1R: -0.1 }], [1.3, { smile: 1, open: 0.6, hz: -0.14, hy: 0.14, bl: 0.3 }]] },
  // ── 灰狼 ──
  cross: { d: 3.6, k: [[0.6, Object.assign({ lx: -0.07, ly: 0.32, lz: 0.13, rx: 0.07, ry: 0.3, rz: 0.15, lwx: -1.5, rwx: -1.5, lel: 0.3, rel: 0.3, lean: -0.03, hx: -0.04 }, HAND_UP)], [3.0, Object.assign({ lx: -0.07, ly: 0.32, lz: 0.13, rx: 0.07, ry: 0.3, rz: 0.15, lwx: -1.5, rwx: -1.5, lel: 0.3, rel: 0.3, lean: -0.03, hx: -0.04, open: 0.8 }, HAND_UP)]] },
  crisp: { d: 0.9, k: [[0.22, { lean: 0.24, rx: -0.04, ry: 0.3, rz: 0.44 }], [0.38, { lean: 0.27, rx: -0.03, ry: 0.236, rz: 0.47 }], [0.6, { lean: 0.14 }]] },
  knock: { d: 1.8, k: [[0.25, { lean: 0.16, rx: -0.06, ry: 0.24, rz: 0.36, open: 0.75, bl: -0.35, br: -0.35, hx: 0.06 }], [1.3, { lean: 0.16, rx: -0.06, ry: 0.24, rz: 0.36, open: 0.75, bl: -0.35, br: -0.35 }]], o: [['ry', 0.03, 4.5, 0.3, 1.25, 'abs']] },
  // ── 烏鴉 ──
  preen: { d: 2.8, k: [[0.5, { hy: 0.8, hx: 0.3, hz: 0.2, lx: 0.12, ly: 0.42, lz: 0.05, lflat: 0, lwx: -1.4, lel: 1.4 }], [2.2, { hy: 0.85, hx: 0.34, hz: 0.24, lx: 0.12, ly: 0.43, lz: 0.05, lflat: 0, lwx: -1.4, lel: 1.4 }]], o: [['hx', 0.06, 3, 0.6, 2.1]] },
  magic: { d: 2.0, k: [[0.45, Object.assign({ rx: -0.12, ry: 0.5, rz: 0.28, rwx: -1.4, pr: 1, lean: 0.12, wing: 0.25 }, HAND_UP)], [0.9, Object.assign({ rx: -0.1, ry: 0.52, rz: 0.3, rwx: -1.4, rwz: 3.1, pr: 1, wing: 0.25 }, HAND_UP)], [1.35, { rx: -0.03, ry: 0.236, rz: 0.46, lean: 0.26, pr: 0 }]] },
  wings: { d: 2.2, k: [[0.35, { wing: 1, lean: 0.02, hx: -0.16, mo: 0.5, open: 1.2, lx: 0.28, ly: 0.4, lz: 0.2, rx: -0.28, ry: 0.4, rz: 0.2, lflat: 0, rflat: 0, lwx: -0.6, rwx: -0.6 }], [1.5, { wing: 1, hx: -0.12, mo: 0.2, open: 1.15, lx: 0.28, ly: 0.4, lz: 0.2, rx: -0.28, ry: 0.4, rz: 0.2, lflat: 0, rflat: 0, lwx: -0.6, rwx: -0.6 }]], o: [['flap', 1, 2.5, 0.4, 1.5]] },
  // ── 綿羊 ──
  bow: { d: 2.8, k: [[0.6, Object.assign({ rx: -0.1, ry: 0.7, rz: 0.05, rwx: -2.4, rel: 1.3, hz: -0.18, hx: -0.04, smile: 0.4 }, HAND_UP)], [2.1, Object.assign({ rx: -0.1, ry: 0.71, rz: 0.06, rwx: -2.4, rel: 1.3, hz: -0.2, smile: 0.5 }, HAND_UP)]], o: [['rwz', 0.3, 2.5, 0.6, 2.0]] },
  both: { d: 1.4, k: [[0.4, { lean: 0.26, lx: 0.05, ly: 0.25, lz: 0.42, rx: -0.05, ry: 0.25, rz: 0.42, hx: 0.12 }], [0.8, { lean: 0.28, lx: 0.04, ly: 0.236, lz: 0.47, rx: -0.04, ry: 0.236, rz: 0.47, hx: 0.14, smile: 0.4 }], [1.1, { lean: 0.12 }]] },
  tilt: { d: 1.8, k: [[0.3, { hz: 0.34, hy: 0.1, open: 1.12, bl: 0.4, br: 0.1, mo: 0.35, e1: 0.2, e1R: -0.1 }], [1.3, { hz: 0.34, hy: 0.1, open: 1.1, bl: 0.4, mo: 0.3 }]] },
  // ── 白鹿 ──
  cuff: { d: 3.0, k: [[0.6, Object.assign({ lx: 0.05, ly: 0.3, lz: 0.22, lwz: -1.2, lflat: 0, rx: 0.0, ry: 0.31, rz: 0.24, rwx: -0.6, rwz: 0.8, rflat: 0, hx: 0.2, hy: 0.1 })], [2.3, Object.assign({ lx: 0.05, ly: 0.3, lz: 0.22, lwz: -1.2, lflat: 0, rx: 0.01, ry: 0.31, rz: 0.24, rwx: -0.6, rwz: 0.8, rflat: 0, hx: 0.2, hy: 0.08 })]], o: [['rwy', 0.25, 1.6, 0.7, 2.2]] },
  gentle: { d: 1.8, k: [[0.5, { lean: 0.18, rx: -0.09, ry: 0.32, rz: 0.36, rwx: 0.25, hx: 0.08 }], [1.05, { lean: 0.26, rx: -0.03, ry: 0.236, rz: 0.46, rwx: 0.1, hx: 0.12, smile: 0.3 }], [1.4, { lean: 0.14 }]] },
  raise: { d: 1.9, k: [[0.45, Object.assign({ rx: -0.2, ry: 0.48, rz: 0.28, rwx: 0.9, rwz: 0.3, hz: -0.06, smile: 0.25, open: 0.88, bl: 0.2, br: 0.2 }, HAND_UP)], [1.4, Object.assign({ rx: -0.2, ry: 0.49, rz: 0.29, rwx: 0.9, rwz: 0.3, hz: -0.06, smile: 0.25, open: 0.88 }, HAND_UP)]] },
  // ── 夜梟 ──
  specs: { d: 2.4, k: [[0.55, Object.assign({ rx: -0.01, ry: 0.66, rz: 0.17, rwx: -2.5, rel: 0.7, hx: 0.08 }, HAND_UP)], [1.6, Object.assign({ rx: -0.01, ry: 0.665, rz: 0.17, rwx: -2.5, rel: 0.7, hx: 0.06, open: 1.05 }, HAND_UP)]] },
  arrange: { d: 2.0, k: [[0.4, { lean: 0.24, lx: 0.05, ly: 0.24, lz: 0.43, rx: -0.05, ry: 0.24, rz: 0.43, hx: 0.24 }], [0.8, { lean: 0.25, lx: 0.07, ly: 0.236, lz: 0.44, rx: -0.03, ry: 0.236, rz: 0.45, hx: 0.25 }], [1.2, { lean: 0.25, lx: 0.04, rx: -0.06, hx: 0.24 }], [1.55, { lean: 0.14 }]] },
  wide: { d: 1.7, k: [[0.12, { open: 1.45, bl: 0.5, br: 0.5, hy: -0.5, lean: 0.12, e1: -0.3, e1R: -0.3 }], [0.45, { open: 1.45, bl: 0.5, br: 0.5, hy: 0.0, hx: -0.05, lean: 0.14 }], [1.2, { open: 1.38, bl: 0.45, br: 0.45, lean: 0.14 }]] },
  // ── 玩偶熊 ──
  sway: { d: 3.4, k: [[0.4, { smile: 0.4 }], [3.0, { smile: 0.4 }]], o: [['sw', 0.09, 0.7, 0.2, 3.2], ['hz', -0.1, 0.7, 0.2, 3.2]] },
  clumsy: { d: 1.6, k: [[0.35, { lean: 0.3, lx: 0.07, ly: 0.26, lz: 0.42, rx: -0.07, ry: 0.26, rz: 0.42, sw: 0.05 }], [0.62, { lean: 0.34, lx: 0.05, ly: 0.236, lz: 0.48, rx: -0.03, ry: 0.236, rz: 0.47, sw: -0.05, hx: 0.12 }], [0.9, { lean: 0.2, sw: 0.03 }]] },
  shock: { d: 1.6, k: [[0.12, { hz: -0.34, open: 1.3, mo: 0.9, bob: 0.018, bl: 0.4, br: 0.4 }], [1.1, { hz: -0.34, open: 1.25, mo: 0.6 }]] },
  // ── 浣熊 ──
  card: { d: 3.0, k: [[0.45, Object.assign({ rx: -0.1, ry: 0.36, rz: 0.27, rwx: -1.2, pr: 1, hx: 0.18, hy: -0.18, smile: 0.6, tamp: 2 }, HAND_UP)], [2.4, Object.assign({ rx: -0.1, ry: 0.37, rz: 0.27, rwx: -1.2, pr: 1, hx: 0.16, hy: -0.16, smile: 0.7, tamp: 2 }, HAND_UP)]], o: [['rwz', 1.4, 1.4, 0.5, 2.4]] },
  quick: { d: 0.8, k: [[0.18, { lean: 0.24, rx: -0.04, ry: 0.236, rz: 0.48, smile: 0.7 }], [0.42, { lean: 0.18, smile: 0.7 }]] },
  protest: { d: 2.0, k: [[0.3, Object.assign({ rx: -0.2, ry: 0.78, rz: 0.12, rwx: -2.8, mo: 0.8, bl: -0.3, br: -0.3, lean: 0.05, hx: -0.1 }, HAND_UP)], [1.5, Object.assign({ rx: -0.2, ry: 0.8, rz: 0.12, rwx: -2.8, mo: 0.5, bl: -0.3, br: -0.3 }, HAND_UP)]], o: [['rx', 0.05, 2.6, 0.3, 1.5], ['rwz', 0.35, 2.6, 0.3, 1.5]] },
  // ── 月蛾 ──
  flutter: { d: 3.0, k: [[0.4, { bob: 0.012, open: 0.85 }], [2.5, { bob: 0.014, open: 0.85 }]], o: [['flap', 1, 1.1, 0.2, 2.8], ['e1', 0.12, 2.2, 0.3, 2.7]] },
  float: { d: 2.0, k: [[0.5, { bob: 0.03, rx: -0.08, ry: 0.36, rz: 0.36, rwx: 0.3, lean: 0.12 }], [1.2, { bob: 0.02, rx: -0.03, ry: 0.236, rz: 0.46, lean: 0.24 }], [1.6, { bob: 0.01, lean: 0.12 }]], o: [['flap', 0.6, 1.4, 0.2, 1.8]] },
  antenna: { d: 1.6, k: [[0.2, { open: 1.15, wing: 0.45, bl: 0.3, br: 0.3 }], [1.1, { open: 1.12, wing: 0.4 }]], o: [['e1', 0.28, 9, 0.15, 1.2], ['e1R', 0.28, 9.5, 0.15, 1.2]] },
  // ── 黑山羊 ──
  drum: { d: 2.8, k: [[0.3, { open: 0.75, rflat: 1 }], [2.4, { open: 0.75 }]], o: [['rwx', 0.18, 6, 0.3, 2.4], ['lwx', 0.15, 5, 0.6, 2.2]] },
  steady: { d: 1.9, k: [[0.6, { lean: 0.22, rx: -0.05, ry: 0.27, rz: 0.43 }], [1.0, { lean: 0.26, rx: -0.03, ry: 0.236, rz: 0.47 }], [1.45, { lean: 0.26, rx: -0.03, ry: 0.236, rz: 0.47 }]] },
  rise: { d: 2.4, k: [[0.3, { hx: 0.42, open: 0.6, bl: -0.35, br: -0.35, glow: 0 }], [1.9, { hx: -0.14, open: 0.85, bl: -0.35, br: -0.35, glow: 1.6, smile: 0.25 }]] }
};
function compile(a) {
  if (a._tr) return a;
  const tr = {};
  CH.forEach((ch) => {
    const keys = a.k.filter((k) => k[1][ch] != null).map((k) => [k[0], k[1][ch]]);
    if (!keys.length) return;
    tr[ch] = [[0, null]].concat(keys, a.hold ? [] : [[a.d, null]]);
  });
  a._tr = tr; return a;
}
function evalTrack(tr, t, base) {
  if (t <= tr[0][0]) return tr[0][1] == null ? base : tr[0][1];
  for (let i = 0; i < tr.length - 1; i++) {
    const a = tr[i], b = tr[i + 1];
    if (t <= b[0]) { const k = sstep(0, 1, (t - a[0]) / ((b[0] - a[0]) || 1)); return lerp(a[1] == null ? base : a[1], b[1] == null ? base : b[1], k); }
  }
  const l = tr[tr.length - 1]; return l[1] == null ? base : l[1];
}

/* ───────────────────────── 骨架驅動（每幀） ───────────────────────── */
const STATES = ['idle', 'listen', 'speak', 'think', 'nod', 'away'];
function makeRig(sp, look, bones, bind, u, group, headObj) {
  const rest = Object.assign({}, REST, sp.rest || {});
  if (sp.wings === 'crow') rest.wing = 0;
  const cur = Object.assign({}, rest), tgt = Object.assign({}, rest), out = Object.assign({}, rest);
  const arr = u.bones.value, M = new T.Matrix4(), bindInv = bind.map((p) => new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
  const ph = (look.id.length * 1.7) % TAU;
  let t = 0, state = 'idle', stateT = 0, act = null, actT = 0, actDone = null, blinkT = 1 + Math.random() * 3, blink = 0, idleT = 6 + Math.random() * 6, twitchT = 3 + Math.random() * 4, twitch = 0, dim = 0, dimCur = 0;
  let look3 = null; const lk = { yaw: 0, pitch: 0, has: false };
  const vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3(), vD = new T.Vector3(), qA = new T.Quaternion(), qB = new T.Quaternion(), qC = new T.Quaternion(), mA = new T.Matrix4(), inv = new T.Matrix4(), eul = new T.Euler();
  const reduced = () => !!W3D.reduced;

  function stateTarget() {
    Object.assign(tgt, rest);
    if (state === 'listen') { tgt.lean = 0.12; tgt.hz = 0.07 * (ph > PI ? 1 : -1); tgt.e1 = -0.08; tgt.e1R = -0.08; }
    else if (state === 'speak') { tgt.lean = 0.14; tgt.hx = -0.03; tgt.rx = -0.16; tgt.ry = 0.3; tgt.rz = 0.3; tgt.rflat = 0.4; tgt.rwx = -0.5; tgt.smile = 0.25; }
    else if (state === 'think') { Object.assign(tgt, { rx: -0.03, ry: 0.56, rz: 0.12, rwx: -1.9, rwy: 0.4, rflat: 0, hz: 0.12, hy: 0.18, hx: 0.06, open: 0.78, br: 0.25, bl: -0.1 }); }
    else if (state === 'away') { Object.assign(tgt, { lean: -0.05, hx: 0.38, open: 0.28, lx: 0.1, ly: 0.13, lz: 0.16, rx: -0.1, ry: 0.13, rz: 0.16, smile: -0.5, e1: 0.3, e1R: 0.3, tamp: 0.2, wing: 0 }); }
  }
  function ik(side) {
    const up = bones[side > 0 ? B.upL : B.upR], fo = bones[side > 0 ? B.foL : B.foR], ha = bones[side > 0 ? B.haL : B.haR], ch = bones[B.chest];
    const p = side > 0 ? 'l' : 'r';
    const S = vA.copy(up.position).applyMatrix4(ch.matrixWorld);
    const W = vB.set(out[p + 'x'], out[p + 'y'], out[p + 'z']);
    const d0 = vC.subVectors(W, S); let d = d0.length();
    const a = ARM_A, b = ARM_B; d = clamp(d, Math.abs(a - b) + 0.01, a + b - 0.002);
    const n = d0.normalize();
    W.copy(S).addScaledVector(n, Math.min(d, vD.subVectors(vB, S).length()));
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    // 手肘朝外、朝下、朝後
    const el = out[p + 'el'];
    const pole = vD.set(side * (0.55 + 0.6 * el), -0.75, -0.35 + (1 - el) * 0.6).normalize();
    pole.addScaledVector(n, -pole.dot(n)).normalize();
    const E = new T.Vector3().copy(S).addScaledVector(n, x).addScaledVector(pole, h);
    W.copy(S).addScaledVector(n, d);
    // 上臂：-Y 指向手肘；Z 指向前臂偏移的方向
    const Y1 = new T.Vector3().subVectors(S, E).normalize();
    const fv = new T.Vector3().subVectors(W, E);
    const Z1 = fv.clone().addScaledVector(Y1, -fv.dot(Y1)); if (Z1.lengthSq() < 1e-8) Z1.set(0, 0, 1); Z1.normalize();
    const X1 = new T.Vector3().crossVectors(Y1, Z1).normalize(); Z1.crossVectors(X1, Y1);
    mA.makeBasis(X1, Y1, Z1); qA.setFromRotationMatrix(mA);
    ch.matrixWorld.decompose(vD, qB, vC); qC.copy(qB).invert().multiply(qA); up.quaternion.copy(qC);
    const Y2 = new T.Vector3().subVectors(E, W).normalize(), Z2 = new T.Vector3().crossVectors(X1, Y2).normalize();
    mA.makeBasis(X1, Y2, Z2); const qF = new T.Quaternion().setFromRotationMatrix(mA);
    fo.quaternion.copy(qA).invert().multiply(qF);
    // 手：自動攤平（手指水平），再加上手腕角度
    const f = new T.Vector3().copy(Y2).negate(), g = new T.Vector3(f.x, 0, f.z); if (g.lengthSq() < 1e-6) g.set(0, 0, 1); g.normalize(); g.y = -0.08; g.normalize();
    const cr = new T.Vector3().crossVectors(f, g), ang = Math.atan2(cr.dot(X1), f.dot(g)) * out[p + 'flat'];
    eul.set(out[p + 'wx'], out[p + 'wy'], out[p + 'wz'] * side, 'XYZ');
    qB.setFromAxisAngle(V(1, 0, 0), ang); qC.setFromEuler(eul); ha.quaternion.copy(qB).multiply(qC);
  }
  function apply() {
    const R = reduced();
    const br = R ? 0 : Math.sin(t * 1.3 + ph);
    const tamp = out.tamp;
    // 身體
    bones[B.base].position.set(0, out.bob, 0);
    bones[B.hips].rotation.set(0, out.tw * 0.25, out.sw);
    bones[B.spine].rotation.set(out.lean * 0.5, out.tw * 0.35, out.sw * 0.4);
    bones[B.chest].rotation.set(out.lean * 0.5 - br * 0.012, out.tw * 0.4, -out.sw * 0.3);
    bones[B.chest].position.y = bind[B.chest].y - bind[B.spine].y + br * 0.0025;
    bones[B.neck].rotation.set(out.hx * 0.3 - out.lean * 0.35, out.hy * 0.3, out.hz * 0.3);
    bones[B.head].rotation.set(out.hx * 0.7 - out.lean * 0.25, out.hy * 0.7, out.hz * 0.7, 'YXZ');
    // 耳朵
    const tw2 = twitch;
    bones[B.earL].rotation.set(out.e1 + tw2 * 0.25, 0, -(out.es + (sp.ears === 'rabbit' ? 0.1 : 0)));
    bones[B.earR].rotation.set(out.e1R + tw2 * 0.12, 0, out.es + (sp.ears === 'rabbit' ? 0.1 : 0));
    bones[B.earL2].rotation.set(out.e2 + (sp.ears === 'antenna' ? Math.sin(t * 2.1 + ph) * 0.08 : 0), 0, 0);
    bones[B.earR2].rotation.set(out.e2R + (sp.ears === 'antenna' ? Math.sin(t * 2.3 + ph + 1) * 0.08 : 0), 0, 0);
    // 眼睛、眉毛、嘴
    const open = clamp(out.open * (1 - blink), 0.04, 1.5);
    const ok = sp.eye === 'button' ? Math.max(0.85, open) : open;
    bones[B.eyeL].scale.set(1, ok, 1); bones[B.eyeR].scale.set(1, ok, 1);
    bones[B.browL].position.set(bind[B.browL].x - bind[B.head].x, bind[B.browL].y - bind[B.head].y + out.bl * 0.012, bind[B.browL].z - bind[B.head].z);
    bones[B.browR].position.set(bind[B.browR].x - bind[B.head].x, bind[B.browR].y - bind[B.head].y + out.br * 0.012, bind[B.browR].z - bind[B.head].z);
    bones[B.browL].rotation.z = -out.bl * 0.35; bones[B.browR].rotation.z = out.br * 0.35;
    const sm = out.smile;
    bones[B.mouth].scale.set(1 + Math.max(0, sm) * 0.35, 0.55 + sm * 0.75 + (Math.abs(0.55 + sm * 0.75) < 0.12 ? 0.12 : 0), 1);
    const mo = clamp(out.mo, 0, 1.2);
    bones[B.mouthO].scale.setScalar(mo < 0.02 ? 0.001 : mo);
    bones[B.mouth].visible = true;
    // 尾巴
    const ts = R ? 0 : 1;
    bones[B.t1].rotation.set(0, Math.sin(t * 1.15 + ph) * 0.08 * tamp * ts, 0);
    bones[B.t2].rotation.set(Math.sin(t * 0.9 + ph) * 0.04 * ts, Math.sin(t * 1.15 + ph - 0.7) * 0.12 * tamp * ts, 0);
    bones[B.t3].rotation.set(0, Math.sin(t * 1.15 + ph - 1.4) * 0.16 * tamp * ts, Math.sin(t * 1.4 + ph) * 0.05 * ts);
    // 翅膀
    if (sp.wings === 'crow') {
      const s = out.wing, fl = out.flap * Math.sin(t * 9) * 0.25;
      bones[B.wingL].rotation.set(-0.2 * s, -0.3 * s, -(0.15 + 1.25 * s + fl * s));
      bones[B.wingR].rotation.set(-0.2 * s, 0.3 * s, 0.15 + 1.25 * s + fl * s);
    } else if (sp.wings === 'moth') {
      const s = out.wing, fl = (R ? 0 : Math.sin(t * 1.3 + ph) * 0.06) + out.flap * Math.sin(t * 8) * 0.35;
      bones[B.wingL].rotation.set(0.1, -(0.15 - 0.5 * s + fl), 0.25 + 0.2 * s);
      bones[B.wingR].rotation.set(0.1, 0.15 - 0.5 * s + fl, -(0.25 + 0.2 * s));
    }
    // 道具
    bones[B.propL].scale.setScalar(out.pl > 0.5 ? 1 : 0.0001);
    bones[B.propR].scale.setScalar(out.pr > 0.5 ? 1 : 0.0001);
    bones[B.chestP].scale.setScalar(out.cp > 0.5 ? 1 : 0.0001);
    bones[0].updateMatrixWorld(true);
    ik(1); ik(-1);
    bones[0].updateMatrixWorld(true);
    for (let i = 0; i < NB; i++) { M.multiplyMatrices(bones[i].matrixWorld, bindInv[i]); M.toArray(arr, i * 16); }
    headObj.matrix.copy(bones[B.head].matrixWorld); headObj.matrixWorldNeedsUpdate = true;
    u.glow.value = out.glow;
  }
  function update(dt) {
    dt = Math.min(dt || 0, 0.1); t += dt; stateT += dt;
    stateTarget();
    // 看人
    if (look3) {
      group.updateWorldMatrix(true, false);
      inv.copy(group.matrixWorld).invert(); vA.copy(look3).applyMatrix4(inv); vA.y -= 0.7;
      lk.yaw = clamp(Math.atan2(vA.x, vA.z), -1.0, 1.0); lk.pitch = clamp(-Math.atan2(vA.y, Math.hypot(vA.x, vA.z)), -0.4, 0.45); lk.has = true;
    } else lk.has = false;
    if (lk.has && state !== 'away') { tgt.hy += lk.yaw * 0.75; tgt.hx += lk.pitch * 0.6; tgt.tw += lk.yaw * 0.25; }
    // 待機的細小動作
    if (!reduced() && state !== 'away') {
      tgt.hy += Math.sin(t * 0.31 + ph) * 0.05 + Math.sin(t * 0.13 + ph * 2) * 0.04;
      tgt.hx += Math.sin(t * 0.23 + ph) * 0.02;
      if (state === 'speak') { tgt.mo = 0.25 + 0.35 * Math.max(0, Math.sin(t * 9.1 + ph)) * Math.max(0, Math.sin(t * 3.7)); tgt.hx += Math.sin(t * 6.3) * 0.02; tgt.rx += Math.sin(t * 2.1) * 0.03; tgt.ry += Math.sin(t * 1.7) * 0.03; }
      if (state === 'nod') { const e = clamp(stateT / 0.95, 0, 1); tgt.hx += 0.14 * Math.max(0, Math.sin(e * TAU * 2)) * (1 - e * 0.5); if (stateT > 0.95) setState(prevState || 'idle'); }
    }
    const k = 1 - Math.exp(-(reduced() ? 30 : 6) * dt);
    for (const ch of CH) cur[ch] += (tgt[ch] - cur[ch]) * k;
    Object.assign(out, cur);
    // 動作
    if (act) {
      actT += dt;
      const tr = act._tr;
      for (const ch in tr) out[ch] = evalTrack(tr[ch], actT, cur[ch]);
      if (act.o) act.o.forEach((o) => { const [ch, amp, hz, t0, t1, mode] = o; if (actT < t0 || actT > t1) return; const env = sstep(t0, t0 + 0.2, actT) * (1 - sstep(t1 - 0.2, t1, actT)); const w = Math.sin((actT - t0) * hz * TAU); out[ch] += (mode === 'abs' ? Math.abs(w) : w) * amp * env; });
      if (actT >= act.d && !act.hold) { const d = actDone; act = null; actDone = null; if (d) d(); }
      else if (act && act.hold && actT >= act.d) { for (const ch in act._tr) { const l = act._tr[ch][act._tr[ch].length - 1]; if (l[1] != null) rest[ch] = l[1]; } const d = actDone; act = null; actDone = null; if (d) d(); }
    } else if (!reduced() && (state === 'idle' || state === 'listen')) {
      idleT -= dt; if (idleT <= 0) { idleT = 9 + Math.random() * 9; play(sp.idle); }
    }
    // 眨眼、耳朵抖一下
    blinkT -= dt;
    if (blinkT <= 0 && sp.eye !== 'button') { blink = 1; if (blinkT < -0.14) { blinkT = 2.2 + Math.random() * 3.6; blink = 0; } else blink = Math.sin(PI * (-blinkT / 0.14)); }
    twitchT -= dt; if (twitchT <= 0) { twitch = Math.sin(PI * clamp(-twitchT / 0.25, 0, 1)); if (twitchT < -0.25) { twitchT = 3 + Math.random() * 6; twitch = 0; } }
    // 離席變暗
    dim = state === 'away' ? 1 : 0; dimCur += (dim - dimCur) * k;
    if (Math.abs(dimCur - (group.userData.dimLast || 0)) > 0.003) { group.userData.dimLast = dimCur; const c = 1 - dimCur * 0.55; group.meshes && group.meshes.forEach((me) => { if (!group.userData.crystal) me.material.color.setScalar(c); }); }
    apply();
  }
  let prevState = 'idle';
  function setState(s) {
    if (STATES.indexOf(s) < 0) return group;
    if (s === 'nod') prevState = state === 'nod' ? prevState : state;
    if (s === 'away' && act && !act.hold) { act = null; }
    if (s !== 'away' && state === 'away') { Object.assign(rest, REST, sp.rest || {}); }
    state = s; stateT = 0; return group;
  }
  function play(name) {
    const a = ACTS[name]; if (!a) return Promise.resolve();
    if (state === 'away' && name !== 'out') return Promise.resolve();
    compile(a);
    if (actDone) { const d = actDone; actDone = null; d(); }
    act = a; actT = 0;
    if (W3D.reduced) { actT = a.d * 0.5; }
    return new Promise((r) => { actDone = r; });
  }
  return {
    api: {
      update,
      setState,
      get state() { return state; },
      lookAt(x, y, z) { if (x == null) { look3 = null; return group; } look3 = look3 || new T.Vector3(); if (typeof x === 'number') look3.set(x, y || 0, z || 0); else look3.copy(x); return group; },
      act(name) {
        if (name === 'play') return play(sp.play);
        if (name === 'challenge') return play(sp.ch);
        if (name === 'idle2') return play(sp.idle);
        if (name === 'out') { const p = play('out'); setState('away'); return p; }
        return play(name);
      },
      get acting() { return !!act; }
    }
  };
}

/* ───────────────────────── 預覽台（角色選擇畫面） ───────────────────────── */
function preview(host, o) {
  o = o || {};
  if (!W3D.supported) { const e = new Error('這個裝置無法顯示 3D'); return { ready: Promise.reject(e), setLook() {}, act() {}, capture() { return Promise.resolve(''); }, dispose() {} }; }
  const stage = W3D.stage(host, { fov: 30, near: 0.05, far: 30, alpha: true, shadows: true, exposure: 1.12, controls: { rotate: true, zoom: true, pan: false, rotateSpeed: 0.7, zoomSpeed: 0.6 }, autoStart: true });
  const scene = stage.scene, cam = stage.camera, rig = stage.rig, own = [];
  stage.setEnv('candle', { background: false, intensity: 0.55 });
  const MATs = W3D.mat;
  // 台座：黑色大理石圓台＋金色嵌線
  const floorY = -0.565;
  const ped = new T.Mesh(new T.CylinderGeometry(0.62, 0.66, 0.06, 64), MATs.marble({ tone: 'black', polish: 0.8 })); ped.position.y = floorY - 0.03; ped.receiveShadow = true; scene.add(ped);
  const ring = new T.Mesh(new T.TorusGeometry(0.61, 0.006, 6, 96), MATs.gold({ color: '#d9b26a' })); ring.rotation.x = PI / 2; ring.position.y = floorY + 0.001; scene.add(ring);
  // 圓凳
  const stool = new T.Group(); scene.add(stool);
  const wood = MATs.darkWood({}), velvet = MATs.velvet({ color: '#4a0f1c' });
  const cush = new T.Mesh(new T.CylinderGeometry(0.24, 0.25, 0.07, 40), velvet); cush.position.y = -0.035; cush.castShadow = cush.receiveShadow = true; stool.add(cush);
  const rim = new T.Mesh(new T.TorusGeometry(0.245, 0.012, 8, 48), MATs.gold({ color: '#c9a25a' })); rim.rotation.x = PI / 2; rim.position.y = -0.068; stool.add(rim);
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + PI / 4; const l = new T.Mesh(new T.CylinderGeometry(0.018, 0.012, 0.5, 10), wood); l.position.set(Math.cos(a) * 0.17, floorY + 0.25, Math.sin(a) * 0.17); l.rotation.set(Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1); l.castShadow = true; stool.add(l); }
  // 小圓桌（手放在桌緣上）
  const table = new T.Group(); table.position.set(0, 0, 0.6); scene.add(table);
  const top = new T.Mesh(new T.CylinderGeometry(0.26, 0.26, 0.03, 48), MATs.felt({ color: '#5a1222' })); top.position.y = 0.18; top.receiveShadow = true; table.add(top);
  const trim = new T.Mesh(new T.TorusGeometry(0.262, 0.016, 8, 64), MATs.walnut({ color: '#5a3018' })); trim.rotation.x = PI / 2; trim.position.y = 0.196; trim.castShadow = true; table.add(trim);
  const stem = new T.Mesh(new T.CylinderGeometry(0.03, 0.05, 0.73, 14), wood); stem.position.y = floorY + 0.37; table.add(stem);
  const foot = new T.Mesh(new T.CylinderGeometry(0.16, 0.18, 0.03, 32), wood); foot.position.y = floorY + 0.015; table.add(foot);
  for (let k = 0; k < 3; k++) { const c = new T.Mesh(new T.BoxGeometry(0.06, 0.002, 0.084), new T.MeshStandardMaterial({ color: '#1a0f16', roughness: 0.5 })); c.position.set((k - 1) * 0.07, 0.197, -0.03); c.rotation.y = (k - 1) * 0.2; c.castShadow = true; table.add(c); own.push(c.material); }
  // 光：暖色主光（有陰影）、冷色月光輪廓、補光
  const key = W3D.light.spot({ pos: [0.9, 2.2, 1.9], target: [0, 0.3, 0], intensity: 46, angle: 0.5, penumbra: 0.7, color: '#ffd9ae', shadowSize: 1024, bias: -0.0004 }); scene.add(key, key.target);
  const rimL = W3D.light.key({ pos: [-1.6, 1.6, -2.2], target: [0, 0.5, 0], intensity: 1.8, color: '#c4cdff', shadow: false }); scene.add(rimL, rimL.target);
  const fill = W3D.light.fill({ sky: '#8a7a98', ground: '#2a1410', intensity: 0.85 }); scene.add(fill);
  const glow = W3D.light.point({ pos: [0, 0.35, 0.9], intensity: 0.6, color: '#ffb46a', distance: 2.5 }); scene.add(glow);

  let av = null, look = normalize(o.look), spinOn = true, idleSpin = 0;
  const holder = new T.Group(); scene.add(holder);
  function setLook(l) {
    look = normalize(l);
    const old = av; av = buildAvatar(look, { lowQ: W3D.Q.tier === 'low' }); holder.add(av);
    if (old) { holder.remove(old); old.dispose(); }
    return av;
  }
  setLook(look);
  const HOME = { pos: [0.55, 0.72, 2.25], look: [0, 0.38, 0.05], fov: 30 };
  rig.set({ minDist: 1.0, maxDist: 3.4, minPolar: 0.55, maxPolar: 1.72, rotate: true, zoom: true, pan: false });
  rig.jump(HOME);
  rig.on('start', () => { spinOn = false; idleSpin = 0; });
  stage.add((dt) => {
    if (av) av.update(dt);
    if (!spinOn) { idleSpin += dt; if (idleSpin > 6) spinOn = true; }
    if (spinOn && !W3D.reduced) holder.rotation.y = Math.sin(stage.time * 0.25) * 0.45;
    stool.rotation.y = holder.rotation.y; table.rotation.y = 0;
  });
  // 截一張頭像（不影響畫面上的角色）：暫時換一隻、換鏡頭，畫完馬上還原。
  // bg＝底色（JPEG，Safari 也能編碼、檔案小）；沒給就是透明 PNG／WebP
  function capture(l, size, opt) {
    opt = opt || {};
    return new Promise((res) => {
      requestAnimationFrame(() => {
        let url = '';
        const tmp = buildAvatar(l, { lowQ: true });
        const vis = av ? av.visible : true; if (av) av.visible = false;
        const hv = [table.visible, stool.visible, ped.visible, ring.visible]; table.visible = stool.visible = ped.visible = ring.visible = false;
        scene.add(tmp); tmp.rotation.y = -0.32; tmp.update(0.016);
        const p0 = cam.position.clone(), q0 = cam.quaternion.clone(), f0 = cam.fov;
        cam.position.set(0.24, 0.8, 1.32); cam.fov = 26; cam.lookAt(0, 0.68, 0); cam.updateProjectionMatrix();
        const bg0 = scene.background; if (opt.bg) scene.background = new T.Color(opt.bg);
        try { url = stage.capture(size || 192, size || 192, opt.bg ? { type: 'image/jpeg', quality: 0.86 } : { transparent: true, type: 'image/webp', quality: 0.86 }); } catch (e) { url = ''; }
        scene.background = bg0;
        cam.position.copy(p0); cam.quaternion.copy(q0); cam.fov = f0; cam.updateProjectionMatrix();
        scene.remove(tmp); tmp.dispose();
        if (av) av.visible = vis; [table.visible, stool.visible, ped.visible, ring.visible] = hv;
        try { stage.render(); } catch (e) { /* 略過 */ }
        res(url);
      });
    });
  }
  const ready = new Promise((res) => { requestAnimationFrame(() => requestAnimationFrame(() => res())); });
  return {
    ready, stage,
    setLook,
    get avatar() { return av; },
    act(name) { return av ? av.act(name) : Promise.resolve(); },
    state(s) { if (av) av.setState(s); },
    home() { spinOn = true; return rig.flyTo(HOME, 700); },
    face() { spinOn = false; idleSpin = 0; return rig.flyTo({ pos: [0.16, 0.74, 1.32], look: [0, 0.64, 0.05], fov: 28 }, 700); },
    capture,
    dispose() { try { if (av) av.dispose(); stage.dispose(); own.forEach((m) => m.dispose()); } catch (e) { /* 略過 */ } }
  };
}

/* 牌桌上自動配形象：避開玩家自己的、彼此不重複 */
function autoLooks(n, mine, seed) {
  const used = new Set(mine ? [mine] : []), out = [];
  let s = (seed | 0) || 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const pool = IDS.filter((id) => !used.has(id)); const id = pool[Math.floor(rnd() * pool.length)] || IDS[i % IDS.length];
    used.add(id); out.push({ id, skin: 'classic' });
  }
  return out;
}

const LMAv = { build: buildAvatar, preview, normalize, accOf, autoLooks, IDS, SKINS, FURS, EYES, ACC_KEYS, ACTS: Object.keys(ACTS), get supported() { return W3D.supported; } };
if (typeof window !== 'undefined') window.LMAv = LMAv;
export default LMAv;
