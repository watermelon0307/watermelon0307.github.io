/* WARMTH 3D SPACE · 模型收藏系統：把房間裡的互動累積成「統計」，達標就解鎖特殊家具與節慶擺件；解鎖的收藏品可以擺進任何主題房間（和各房間的家具混搭）。
   統計存在 localStorage `warmth.space.v1` 的 stats；解鎖清單是同一份存檔的 collect。收藏品的模型是程式建的小擺件（不載入外部資源）。 */
import * as Store from './space-store.js';

/** 收藏品：id、名稱、出自哪個房間、解鎖條件（統計名稱 + 次數）、怎麼解鎖的說明、模型尺寸（footprint）。 */
export const COLLECT = [
  { id: 'gold_fish', theme: 'ocean', kind: 'special', name: '金色小魚', stat: 'fed', n: 10, hint: '在深海夢遊餵魚 10 次', fp: 0.5 },
  { id: 'prism_orb', theme: 'vapor', kind: 'special', name: '虹彩光球', stat: 'fluid', n: 12, hint: '在蒸汽夢境觸碰流體 12 次', fp: 0.5 },
  { id: 'aurora_lamp', theme: 'vapor', kind: 'festive', name: '極光小燈', stat: 'hue', n: 5, hint: '在蒸汽夢境切換空間色彩 5 次', fp: 0.5 },
  { id: 'gold_star', theme: 'christmas', kind: 'festive', name: '金色星星', stat: 'tree', n: 3, hint: '在聖誕雪屋裝飾聖誕樹 3 次', fp: 0.5 },
  { id: 'gingerbread', theme: 'christmas', kind: 'festive', name: '薑餅屋', stat: 'cocoa', n: 5, hint: '在聖誕雪屋做熱可可 5 次', fp: 0.6 },
  { id: 'snowman', theme: 'christmas', kind: 'festive', name: '小雪人', stat: 'globe', n: 8, hint: '在聖誕雪屋搖晃雪球 8 次', fp: 0.5 },
  { id: 'present', theme: 'christmas', kind: 'festive', name: '緞帶禮物', stat: 'gift', n: 6, hint: '在聖誕雪屋拆禮物 6 次', fp: 0.5 },
  { id: 'choco_box', theme: 'valentine', kind: 'special', name: '愛心巧克力盒', stat: 'choc', n: 6, hint: '在巧克力信屋做 6 顆巧克力', fp: 0.55 },
  { id: 'love_letter', theme: 'valentine', kind: 'special', name: '蠟封情書', stat: 'letters', n: 3, hint: '用郵筒寄 3 封信', fp: 0.5 },
  { id: 'memory_card', theme: 'valentine', kind: 'special', name: '紀念卡片架', stat: 'cards', n: 3, hint: '在巧克力信屋收藏 3 張紀念卡片', fp: 0.5 },
  { id: 'black_rose', theme: 'gothic', kind: 'special', name: '黑玫瑰罩', stat: 'bloom', n: 5, hint: '在薔薇夜宴讓薔薇綻放 5 次', fp: 0.5 },
  { id: 'candle_set', theme: 'gothic', kind: 'special', name: '三燭小燈', stat: 'candle', n: 4, hint: '在薔薇夜宴點燃蠟燭 4 次', fp: 0.5 },
  { id: 'music_box', theme: 'gothic', kind: 'festive', name: '發條音樂盒', stat: 'radio', n: 3, hint: '打開任何房間的收音機 3 次', fp: 0.5 }
];
export const THEME_NAME = { ocean: '深海夢遊', vapor: '蒸汽夢境', christmas: '聖誕雪屋', valentine: '巧克力信屋', gothic: '薔薇夜宴' };
export const THEME_CSS = { ocean: ['#0d3a78', '#02081c'], vapor: ['#b58cff', '#2a1250'], christmas: ['#c4382f', '#14301f'], valentine: ['#9a5a3c', '#2c1410'], gothic: ['#8a1830', '#12060c'] };

export function stats() { const s = Store.get(); if (!s.stats) s.stats = {}; return s.stats; }
export function unlocked(id) { return Store.get().collect.indexOf(id) >= 0; }
/** 累加統計；回傳這次新解鎖的收藏品（清單）。 */
export function bump(name, n = 1) {
  const st = stats(); st[name] = (st[name] || 0) + n; Store.save();
  const got = [];
  COLLECT.forEach((c) => { if (c.stat === name && st[name] >= c.n && !unlocked(c.id)) { Store.unlock(c.id); got.push(c); } });
  return got;
}

/** 建收藏品的模型（原點在底部中心，高約 0.25～0.4）。 */
export function buildProp(T, W3D, id) {
  const g = new T.Group(), M = (m) => { const x = new T.Mesh(m[0], m[1]); if (m[2]) x.position.set(...m[2]); g.add(x); return x; };
  const gold = () => W3D.mat.gold({ color: '#e6b85a' }), chrome = () => W3D.mat.chrome(), cer = (c) => W3D.mat.ceramic({ color: c }), lac = (c) => W3D.mat.lacquer({ color: c });
  const base = (r, c) => M([new T.CylinderGeometry(r, r * 1.08, 0.03, 32), c || chrome(), [0, 0.015, 0]]);
  const star = (r1, r2, th) => { const sh = new T.Shape(); for (let i = 0; i < 10; i++) { const a = PI / 2 + PI * i / 5, r = i % 2 ? r2 : r1; (i ? sh.lineTo : sh.moveTo).call(sh, Math.cos(a) * r, Math.sin(a) * r); } return new T.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelSize: th * 0.3, bevelThickness: th * 0.3, bevelSegments: 2 }); };
  const heart = (s, th) => { const sh = new T.Shape(); for (let i = 0; i <= 40; i++) { const t = 2 * PI * i / 40, x = 16 * Math.sin(t) ** 3 / 16 * s, y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 * s; (i ? sh.lineTo : sh.moveTo).call(sh, x, y); } return new T.ExtrudeGeometry(sh, { depth: th, bevelEnabled: true, bevelSize: th * 0.25, bevelThickness: th * 0.25, bevelSegments: 2 }); };
  switch (id) {
    case 'gold_fish': { base(0.2); const b = M([new T.SphereGeometry(0.1, 24, 16), W3D.mat.gold({ color: '#ffcf4a' }), [0, 0.22, 0]]); b.scale.set(1.5, 1, 0.6); const t = M([new T.ConeGeometry(0.07, 0.14, 4), gold(), [-0.18, 0.22, 0]]); t.rotation.z = PI / 2; M([new T.SphereGeometry(0.014, 8, 6), lac('#222'), [0.1, 0.25, 0.05]]); break; }
    case 'prism_orb': { base(0.18); M([new T.TorusGeometry(0.1, 0.012, 10, 32), chrome(), [0, 0.2, 0]]).rotation.x = PI / 2; M([new T.SphereGeometry(0.09, 32, 20), W3D.mat.pearl({ color: '#f4eaff' }), [0, 0.2, 0]]); break; }
    case 'aurora_lamp': { base(0.12); M([new T.CylinderGeometry(0.014, 0.014, 0.2, 10), chrome(), [0, 0.12, 0]]); M([new T.ConeGeometry(0.11, 0.16, 28, 1, true), W3D.mat.emissive({ color: '#c9a7ff', intensity: 1.8 }), [0, 0.28, 0]]).material.side = T.DoubleSide; break; }
    case 'gold_star': { base(0.14, W3D.mat.lacquer({ color: '#14301f' })); const s = M([star(0.14, 0.06, 0.04), W3D.mat.emissive({ color: '#ffd37a', intensity: 1.6 }), [0, 0.2, -0.02]]); break; }
    case 'gingerbread': { M([new T.BoxGeometry(0.28, 0.16, 0.2), W3D.mat.ceramic({ color: '#b06a3a' }), [0, 0.11, 0]]); const r = M([new T.ConeGeometry(0.21, 0.13, 4), cer('#f4f0ea'), [0, 0.255, 0]]); r.rotation.y = PI / 4; r.scale.z = 0.8; for (let i = 0; i < 4; i++) M([new T.SphereGeometry(0.02, 8, 6), cer(['#d94f4f', '#4fbf6a', '#ffd23a', '#4f8cd9'][i]), [-0.09 + i * 0.06, 0.1, 0.105]]); M([new T.BoxGeometry(0.06, 0.09, 0.01), cer('#f4f0ea'), [0.07, 0.07, 0.106]]); break; }
    case 'snowman': { M([new T.SphereGeometry(0.1, 20, 14), cer('#fbfdff'), [0, 0.1, 0]]); M([new T.SphereGeometry(0.07, 20, 14), cer('#fbfdff'), [0, 0.24, 0]]); M([new T.ConeGeometry(0.014, 0.06, 8), cer('#ff8a3a'), [0, 0.24, 0.07]]).rotation.x = PI / 2; M([new T.CylinderGeometry(0.05, 0.05, 0.06, 16), lac('#1b1b24'), [0, 0.33, 0]]); M([new T.TorusGeometry(0.056, 0.014, 8, 20), W3D.mat.felt({ color: '#d94f4f' }), [0, 0.19, 0]]).rotation.x = PI / 2; break; }
    case 'present': { M([new T.BoxGeometry(0.22, 0.16, 0.22), cer('#d94f4f'), [0, 0.08, 0]]); M([new T.BoxGeometry(0.04, 0.162, 0.224), gold(), [0, 0.08, 0]]); M([new T.BoxGeometry(0.224, 0.162, 0.04), gold(), [0, 0.08, 0]]); for (const s of [-1, 1]) { const l = M([new T.SphereGeometry(0.05, 14, 10), gold(), [s * 0.05, 0.19, 0]]); l.scale.set(1.1, 0.7, 0.5); } break; }
    case 'choco_box': { M([heart(0.2, 0.08), lac('#4a2415'), [0, 0.04, 0]]).rotation.x = -PI / 2; const t = M([heart(0.16, 0.02), W3D.mat.ceramic({ color: '#f4c0c8' }), [0, 0.1, 0]]); t.rotation.x = -PI / 2; for (let i = 0; i < 3; i++) M([new T.SphereGeometry(0.03, 12, 8), lac(['#3a1a0e', '#7a3a1e', '#d98a9a'][i]), [-0.06 + i * 0.06, 0.125, 0.0]]); break; }
    case 'love_letter': { M([new T.BoxGeometry(0.28, 0.02, 0.18), W3D.mat.paper({ color: '#fff6ea' }), [0, 0.01, 0]]); const f = M([new T.ConeGeometry(0.15, 0.1, 3), W3D.mat.paper({ color: '#fff0e0' }), [0, 0.022, -0.04]]); f.rotation.set(PI / 2, 0, PI); f.scale.set(1, 1, 0.1); M([new T.CylinderGeometry(0.028, 0.028, 0.012, 20), cer('#c0304a'), [0, 0.03, 0.01]]); break; }
    case 'memory_card': { M([new T.BoxGeometry(0.2, 0.28, 0.02), gold(), [0, 0.15, 0]]).rotation.x = -0.15; const c = M([new T.BoxGeometry(0.17, 0.25, 0.01), W3D.mat.paper({ color: '#fff6ea' }), [0, 0.15, 0.012]]); c.rotation.x = -0.15; const h = M([heart(0.06, 0.006), cer('#e0607a'), [0, 0.16, 0.022]]); h.rotation.x = -0.15; break; }
    case 'black_rose': { base(0.16, W3D.mat.marble({ tone: 'black', polish: 0.9 })); const l = new T.LatheGeometry([[0.0, 0], [0.045, 0.02], [0.06, 0.06], [0.04, 0.09], [0.0, 0.1]].map((p) => new T.Vector2(p[0], p[1])), 20); for (let i = 0; i < 3; i++) { const r = M([l, W3D.mat.velvet({ color: '#2a0a14', repeat: 2 }), [0, 0.18 + i * 0.01, 0]]); r.scale.setScalar(1 - i * 0.22); r.rotation.y = i; } M([new T.CylinderGeometry(0.012, 0.012, 0.16, 8), cer('#1f5a3a'), [0, 0.11, 0]]); M([new T.SphereGeometry(0.15, 28, 18, 0, PI * 2, 0, PI / 2), W3D.mat.clearGlass({ cheap: true }), [0, 0.03, 0]]); break; }
    case 'candle_set': { base(0.18, gold()); for (let i = 0; i < 3; i++) { const h = 0.12 + i * 0.04, x = -0.07 + i * 0.07; M([new T.CylinderGeometry(0.016, 0.016, h, 12), W3D.mat.wax(), [x, 0.03 + h / 2, 0]]); M([new T.SphereGeometry(0.014, 8, 6), W3D.mat.emissive({ color: '#ffb25a', intensity: 3 }), [x, 0.05 + h, 0]]).scale.y = 1.6; } break; }
    case 'music_box': { M([new T.BoxGeometry(0.26, 0.1, 0.18), W3D.mat.walnut({ repeat: 1 }), [0, 0.05, 0]]); const lid = M([new T.BoxGeometry(0.27, 0.02, 0.19), W3D.mat.walnut({ repeat: 1 }), [0, 0.11, -0.01]]); lid.rotation.x = -0.5; M([new T.CylinderGeometry(0.008, 0.008, 0.06, 8), gold(), [0.15, 0.06, 0]]).rotation.z = PI / 2; M([new T.CylinderGeometry(0.07, 0.07, 0.006, 24), chrome(), [0, 0.103, 0]]); break; }
    default: M([new T.SphereGeometry(0.1, 16, 12), cer('#ffffff'), [0, 0.1, 0]]);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; } });
  return g;
}
const PI = Math.PI;

/** 混搭目錄：各房間可以搬到別間的家具（GLB 在 assets/models/space/<房間>/，材質表由各房間檔的 matTable／canon 提供）。 */
export const MIX = {
  ocean: [
    { id: 'coral_brain', glb: 'coral_brain', name: '腦珊瑚', kind: 'floor', fp: [0.7, 0.7], scale: 0.8, tip: '圓滾滾的腦珊瑚，從深海夢遊搬來的。' },
    { id: 'coral_branch', glb: 'coral_branch', name: '枝狀珊瑚', kind: 'floor', fp: [0.7, 0.7], scale: 0.8, tip: '粉橘色的枝狀珊瑚。' },
    { id: 'shellfan', glb: 'shellfan', name: '扇貝', kind: 'floor', fp: [0.8, 0.5], scale: 0.7, tip: '一枚立起來的大扇貝。' },
    { id: 'jelly', glb: 'jelly', name: '水母燈', kind: 'floor', fp: [0.6, 0.6], scale: 0.5, tip: '會發光的水母燈。' }
  ],
  vapor: [
    { id: 'fluid', glb: 'fluid', name: '流體雕塑台', kind: 'floor', fp: [1.0, 1.0], scale: 0.6, tip: '虹彩玻璃盤的雕塑台。' },
    { id: 'sculpt', glb: 'sculpt', name: '懸浮雕塑', kind: 'floor', fp: [0.7, 0.7], scale: 0.7, tip: '三個互鎖的鉻環與珍珠核心。' }
  ],
  christmas: [
    { id: 'tree', glb: 'tree', name: '聖誕樹', kind: 'floor', fp: [1.2, 1.2], scale: 0.55, tip: '一棵小小的聖誕樹。' },
    { id: 'gifts', glb: 'gifts', name: '禮物堆', kind: 'floor', fp: [0.8, 0.8], scale: 0.7, tip: '緞帶綁好的禮物。' },
    { id: 'crystal', glb: 'crystal', name: '玻璃雪球', kind: 'surface', fp: [0.4, 0.4], scale: 1.6, tip: '裡面有一座小木屋的雪球。' }
  ],
  valentine: [
    { id: 'choco', glb: 'choco', name: '巧克力噴泉', kind: 'floor', fp: [1.1, 1.1], scale: 0.55, tip: '三層的巧克力噴泉。' },
    { id: 'cards', glb: 'cards', name: '紀念卡片', kind: 'surface', fp: [0.5, 0.4], scale: 1.4, tip: '三張紀念卡片與一封信。' }
  ],
  gothic: [
    { id: 'rosedome', glb: 'rosedome', name: '玻璃薔薇', kind: 'floor', fp: [1.0, 1.0], scale: 0.55, tip: '玻璃罩裡的薔薇。' },
    { id: 'candelabra', glb: 'candelabra', name: '五燭台', kind: 'floor', fp: [0.6, 0.6], scale: 0.9, tip: '金色的五燭台。' }
  ]
};
