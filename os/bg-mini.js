/* WARMTH 桌遊俱樂部 · 微縮模型套件 BGMini（ES module；同時掛 window.BGMini）
   ─────────────────────────────────────────────────────────────────────────────────────────────
   模型由 tools/blender/boardgame/build.py 建成 GLB（assets/models/boardgame/，量化過，這裡還原）。
   每個 GLB 節點＝一個「零件」（整棟建築的一個尺寸、一種地塊主體、一件街景、一顆棋子…），
   零件依材質名稱拆成「家族」：wall 灰泥、brick 磚、stone 石、roof 屋瓦、wood 木、plain 素面（烤漆／金屬／布／葉／花）、
   glow 窗與燈、sign 招牌圖集、glass 溫室玻璃、pawn 棋子主體。
   同一家族在整張棋盤上合併成一個 mesh（一個 draw call），顏色烘進頂點色，所以「不同原型」靠的是形體，不是換材質。
   棋盤上的狀態（夜晚逐棟亮燈、下雪、花開、秋葉）都是共用 uniform：BGMini.U.uLit／uSnow／uBloom／uAutumn／uTime。

   API
     BGMini.ASSETS                      [{ key:'bld:theatre', kind:'bld'|'tile'|'prop'|'pawn', name:'劇院' }…]（資產鍵見 ARCH e.3）
     BGMini.BUILDINGS / TILES / PROPS / PAWNS
     BGMini.STAGES(assetRef) → [{ from, to, label }]   成長階段（建築七段：空地／小屋／店面／兩層／繁榮／地標／頂級）
     BGMini.stageOf(assetRef, level) → 階段索引
     await BGMini.load(['bld:theatre', …], { lod })    下載並拆解需要的 GLB（同一個檔只抓一次）
     BGMini.compose(assetRef, level, { lod, seed }) → [{ piece, m: Matrix4 }]   一格上要畫的零件（以地塊中心為原點，正面朝 +Z）
     BGMini.bake(items, { lit }) → Map<家族, BufferGeometry>   把零件清單合併成每家族一個幾何
     BGMini.meshes(geoms, { shadows }) → Group                  用共用材質包成 mesh
     BGMini.material(family) / BGMini.materials()               共用材質（userData.w3dKeep，不會被畫質切換換掉）
     BGMini.pawnMaterial(color) → Material                      棋子主體（玩家色）
     BGMini.ground(kind) → Material                             地面材質：'cobble' 石板路、'paving' 廣場鋪面、'lawn' 草地、'felt' 桌面絨布、'walnut' 底座
     BGMini.piece(name) → { fams, box }                         已載入的零件（name 例：'theatre/2'、'theatre/2/l1'、'tile/start'、'prop/lamp'、'pawn/cat'、'growth/lot'）
     BGMini.thumb(assetRef, level, { size, night }) → Promise<dataURL> 單棟縮圖（建築卡、升級卡用；和棋盤同一套模型；night:true 窗戶全亮）
   ───────────────────────────────────────────────────────────────────────────────────────────── */
import W3D from './w3d.js';
const T = W3D.T;
const BASE = new URL('../assets/models/boardgame/', import.meta.url).href;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ───────────────────────── 資產表 ─────────────────────────
const BUILDINGS = [
  ['theatre', '劇院', 'THEATRE'], ['antique', '古董店', 'ANTIQUES'], ['manor', '莊園', 'MANOR'], ['gallery', '美術館', 'GALLERY'],
  ['teahouse', '茶屋', 'TEA HOUSE'], ['clocktower', '鐘樓', 'CLOCK TOWER'], ['workshop', '工坊', 'WORKSHOP'], ['greenhouse', '花房', 'GLASSHOUSE'],
  ['bookshop', '書店', 'BOOKS'], ['inn', '旅店', 'INN'], ['station', '車站', 'STATION'], ['bank', '銀行', 'BANK']
];
const TILES = [
  ['start', '起點', 'Start'], ['land', '地產空地', null], ['shop', '商店', 'Shop'], ['event', '事件', 'Event'],
  ['chest', '寶箱', 'Chest'], ['station', '車站', 'Station'], ['rest', '休息區', 'Rest'], ['portal', '傳送門', 'Portal']
];
const PROPS = [
  ['road', '道路', null], ['lamp', '路燈', 'Lamp'], ['tree', '圓冠樹', 'TreeRound'], ['cypress', '柏樹', 'TreeCypress'], ['blossom', '花樹', 'TreeBlossom'],
  ['bench', '長椅', 'Bench'], ['fountain', '噴泉', 'Fountain'], ['hedge', '樹籬', 'Hedge'], ['flowerbed', '花圃', 'Flowerbed'], ['sign', '路牌', 'Signpost'],
  ['bush', '灌木', 'Bush'], ['rosearch', '玫瑰拱門', 'RoseArch']
];
const PAWNS = [['cat', '貓'], ['rabbit', '兔'], ['bear', '熊'], ['fox', '狐狸'], ['train', '蒸汽小火車'], ['airship', '飛艇']];
const GROWTH = { lot: 'Lot', scaffold: 'Scaffold', flag: 'Flag', roofgarden: 'RoofGarden', bunting: 'Bunting', crown: 'Crown', spotlight: 'Spotlight' };
const ASSETS = [].concat(
  BUILDINGS.map(([k, n]) => ({ key: 'bld:' + k, kind: 'bld', name: n })),
  TILES.map(([k, n]) => ({ key: 'tile:' + k, kind: 'tile', name: n })),
  PROPS.map(([k, n]) => ({ key: 'prop:' + k, kind: 'prop', name: n })),
  PAWNS.map(([k, n]) => ({ key: 'pawn:' + k, kind: 'pawn', name: n }))
);
const NAME = Object.fromEntries(ASSETS.map((a) => [a.key, a.name]));
const BKEYS = BUILDINGS.map((b) => b[0]);

const BSTAGES = [
  { from: 0, to: 0, label: '空地' }, { from: 1, to: 2, label: '小屋' }, { from: 3, to: 4, label: '店面' }, { from: 5, to: 6, label: '兩層' },
  { from: 7, to: 8, label: '繁榮' }, { from: 9, to: 9, label: '地標' }, { from: 10, to: 10, label: '頂級' }
];
function STAGES(ref) {
  if (ref && ref.indexOf('bld:') === 0) return BSTAGES.map((s) => Object.assign({}, s));
  return [{ from: 0, to: 10, label: NAME[ref] || '地塊' }];
}
function stageOf(ref, level) {
  if (!ref || ref.indexOf('bld:') !== 0) return 0;
  const l = clamp(Math.round(+level || 0), 0, 10);
  return l === 0 ? 0 : l <= 2 ? 1 : l <= 4 ? 2 : l <= 6 ? 3 : l <= 8 ? 4 : l === 9 ? 5 : 6;
}

// ───────────────────────── 共用 uniform 與材質 ─────────────────────────
const U = {
  uLit: { value: 0 }, uSnow: { value: 0 }, uBloom: { value: 1 }, uAutumn: { value: 0 }, uTime: { value: 0 },
  uGlow: { value: 1.6 }, uNight: { value: 0 }, uWet: { value: 0 }
};
const TEX_FAMS = ['wall', 'brick', 'stone', 'roof', 'wood'];
const FAMS = ['wall', 'brick', 'stone', 'roof', 'wood', 'plain', 'glow', 'sign', 'glass', 'pawn'];
const SPEC = { wall: { uv: 1 }, brick: { uv: 1 }, stone: { uv: 1 }, roof: { uv: 1 }, wood: { uv: 1 }, plain: { meta: 1 }, glow: { lit: 1 }, sign: { uv: 1, lit: 1 }, glass: {}, pawn: {} };

function family(n) {
  const k = n.split('_')[0];
  if (k === 'plaster') return 'wall';
  if (n.indexOf('concrete_brick') === 0) return 'brick';
  if (k === 'concrete' || k === 'marble') return 'stone';
  if (n.indexOf('ceramic_roof') === 0) return 'roof';
  if (k === 'walnut' || k === 'oak' || k === 'darkWood') return 'wood';
  if (k === 'emissive') return 'glow';
  if (k === 'canvas') return 'sign';
  if (k === 'clearGlass' || k === 'frostedGlass') return 'glass';
  if (n === 'ceramic_pawn') return 'pawn';
  return 'plain';
}
/** 素面家族的 [粗糙度, 金屬度, 種類]：種類 1＝花、2＝葉、3＝花樹、4＝草地、5＝土 */
function meta(n) {
  const k = n.split('_')[0];
  if (k === 'iron') return [0.5, 0.45, 0];
  if (k === 'brass') return [0.34, 0.62, 0];
  if (k === 'gold') return [0.26, 0.66, 0];
  if (k === 'copper') return [0.45, 0.5, 0];
  if (k === 'silver' || k === 'chrome') return [0.2, 0.7, 0];
  if (k === 'lacquer') return [0.3, 0, 0];
  if (k === 'ceramic') return [0.22, 0, 0];
  if (k === 'felt') return [0.95, 0, 0];
  if (k === 'velvet') return [0.78, 0, 0];
  if (k === 'pearl') return [0.5, 0, 1];
  if (n === 'wax_blossom') return [0.75, 0, 3];
  if (n === 'wax_lawn') return [0.9, 0, 4];
  if (n === 'wax_soil') return [0.97, 0, 5];
  if (k === 'wax') return [0.82, 0, 2];
  return [0.6, 0, 0];
}

// 積雪：只積在朝上的面，而且一塊一塊（低頻的斑塊＋細顆粒），最多蓋八成五，底下的路面、地塊顏色還透得出來；
// 雪色壓在灰藍（不是純白，整盤才不會過曝成一片白）；夜裡更暗、更藍。
// 平滑的值雜訊（積雪的斑塊用；不用 floor 方格，才不會出現棋盤格）
const NOISE = 'float bgH2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }\n' +
  'float bgVN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( bgH2( i ), bgH2( i + vec2( 1.0, 0.0 ) ), f.x ), mix( bgH2( i + vec2( 0.0, 1.0 ) ), bgH2( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }';
const SNOW = `
  { vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
    float upN = dot( normal, upV );
    float grain = fract( sin( dot( floor( vWP.xz * 46.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    float patchN = bgVN( vWP.xz * 1.7 ) * 0.65 + bgVN( vWP.xz * 4.3 + 7.1 ) * 0.35;
    float sn = smoothstep( 0.62, 1.02, upN * 0.7 + patchN * 0.55 + ( grain - 0.5 ) * 0.16 ) * uSnow * 0.9;
    vec3 snowC = mix( vec3( 0.40, 0.43, 0.49 ), vec3( 0.22, 0.26, 0.36 ), clamp( uNight, 0.0, 1.0 ) * 0.7 );
    diffuseColor.rgb = mix( diffuseColor.rgb, snowC, sn );
    roughnessFactor = mix( roughnessFactor, 0.86, sn ); }
`;
function patch(mat, kind) {
  mat.userData.w3dKeep = true;
  mat.userData.bgKind = kind;
  mat.customProgramCacheKey = () => 'bgmini-' + kind;
  mat.onBeforeCompile = (sh) => {
    for (const k in U) sh.uniforms[k] = U[k];
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    vs = vs.replace('#include <common>', '#include <common>\nattribute vec3 aMeta;\nattribute float aLit;\nvarying vec3 vMeta;\nvarying float vLit;\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMeta = aMeta; vLit = aLit;\n{ vec4 wp = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\nwp = instanceMatrix * wp;\n#endif\nvWP = ( modelMatrix * wp ).xyz; }');
    fs = fs.replace('#include <common>', '#include <common>\nuniform float uLit; uniform float uSnow; uniform float uBloom; uniform float uAutumn; uniform float uTime; uniform float uGlow; uniform float uNight; uniform float uWet;\nvarying vec3 vMeta;\nvarying float vLit;\nvarying vec3 vWP;\n' + NOISE);
    if (kind === 'plain') {
      fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
        { float kd = vMeta.z;
          if ( kd > 0.5 && kd < 1.5 ) { vec3 bud = vec3( 0.20, 0.30, 0.16 ); diffuseColor.rgb = mix( bud, diffuseColor.rgb, uBloom ); }
          else if ( kd > 1.5 && kd < 2.5 ) { vec3 au = vec3( 0.62, 0.30, 0.08 ) * ( 0.7 + 0.6 * fract( sin( dot( floor( vWP.xz * 9.0 ), vec2( 4.1, 7.3 ) ) ) * 951.7 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, au, uAutumn * 0.85 ); }
          else if ( kd > 2.5 && kd < 3.5 ) { vec3 bare = vec3( 0.28, 0.22, 0.18 ); diffuseColor.rgb = mix( mix( bare, diffuseColor.rgb, uBloom ), vec3( 0.66, 0.34, 0.12 ), uAutumn * 0.6 ); }
          else if ( kd > 3.5 && kd < 4.5 ) { diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.30, 0.13 ), uAutumn * 0.5 ); } }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vMeta.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMeta.y;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif ( vMeta.y < 0.5 ) {' + SNOW + '}');
    } else if (kind === 'tex') {
      fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SNOW);
    } else if (kind === 'glow') {
      fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gC = diffuseColor.rgb;
        float lit = smoothstep( vLit, vLit + 0.07, uLit );
        lit *= 0.9 + 0.1 * sin( uTime * 2.1 + vLit * 61.0 );
        diffuseColor.rgb = mix( vec3( 0.075, 0.09, 0.12 ), gC * 0.3, clamp( lit, 0.0, 1.0 ) );`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gC * lit * uGlow * ( vLit < 0.05 ? 0.7 : 1.45 );')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float sn = smoothstep( 0.6, 0.9, dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) ) * uSnow * 0.85; diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.40, 0.43, 0.49 ), vec3( 0.22, 0.26, 0.36 ), clamp( uNight, 0.0, 1.0 ) * 0.7 ), sn ); }');
    } else if (kind === 'sign') {
      fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float lit = smoothstep( vLit, vLit + 0.07, uLit ); totalEmissiveRadiance += diffuseColor.rgb * lit * 0.55; }');
    } else if (kind === 'glass') {
      fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3( 1.0, 0.78, 0.5 ) * 0.22 * uNight;');
    } else if (kind === 'ground' || kind === 'road') {
      fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (kind === 'road' ? SNOW.replace('uSnow * 0.9', 'uSnow * 0.42') : SNOW) + '\n{ diffuseColor.rgb *= 1.0 - 0.35 * uWet; roughnessFactor = mix( roughnessFactor, 0.18, uWet ); }');
    } else if (kind === 'pawn') {
      /* 棋子不積雪 */
    }
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  return mat;
}

// ───────────────────────── 程序化貼圖（全部共用；灰階為主，顏色來自頂點色） ─────────────────────────
let NZ = null;
const nz = () => (NZ = NZ || W3D.tex.Noise(7));
function texSet(kind) {
  const N = W3D.Q.texSize >= 512 ? 256 : 128;
  const n = nz();
  const fns = {
    wall: (u, v, o) => { const f = n.fbm(u * 8, v * 8, 4, 8, 8); const g = 0.9 + f * 0.1; o.r = o.g = o.b = g; o.h = 0.5 + f * 0.3; o.rough = 0.9; },
    brick: (u, v, o) => {
      const rows = 8, cols = 4, y = v * rows, row = Math.floor(y), x = u * cols + (row % 2 ? 0.5 : 0), fx = x - Math.floor(x), fy = y - row;
      const mortar = fx < 0.06 || fy < 0.12;
      const id = Math.floor(x) * 7 + row * 13, tone = 0.82 + ((Math.sin(id * 12.9) * 43758.5) % 1 + 1) % 1 * 0.2 + n.fbm(u * 16, v * 16, 2, 16, 16) * 0.06;
      if (mortar) { o.r = o.g = o.b = 1.25; o.h = 0.2; o.rough = 0.95; } else { o.r = tone; o.g = tone * 0.98; o.b = tone * 0.96; o.h = 0.7 + n.fbm(u * 24, v * 24, 2, 24, 24) * 0.1; o.rough = 0.85; }
    },
    stone: (u, v, o) => {
      const rows = 4, y = v * rows, row = Math.floor(y), x = u * 2 + (row % 2 ? 0.5 : 0), fx = x - Math.floor(x), fy = y - row;
      const joint = fx < 0.025 || fy < 0.04;
      const f = n.fbm(u * 10, v * 10, 3, 10, 10);
      const g = joint ? 0.78 : 0.95 + f * 0.06;
      o.r = g; o.g = g; o.b = g * 0.98; o.h = joint ? 0.3 : 0.6 + f * 0.1; o.rough = joint ? 0.95 : 0.75;
    },
    roof: (u, v, o) => {
      const rows = 6, y = v * rows, row = Math.floor(y), fy = y - row, x = u * 6 + (row % 2 ? 0.5 : 0), fx = x - Math.floor(x);
      const id = Math.floor(x) * 3 + row * 11, jit = ((Math.sin(id * 78.2) * 9631.1) % 1 + 1) % 1;
      const edge = Math.min(fx, 1 - fx);
      const round = Math.sqrt(Math.max(0, 1 - Math.pow((fx - 0.5) * 2, 2)));
      const g = (0.72 + 0.28 * fy) * (0.88 + jit * 0.18) * (edge < 0.05 ? 0.7 : 1);
      o.r = o.g = o.b = g; o.h = fy * 0.8 + round * 0.25; o.rough = 0.55 + jit * 0.2;
    },
    wood: (u, v, o) => {
      const planks = 4, x = u * planks, fx = x - Math.floor(x), id = Math.floor(x);
      const gr = n.fbm(u * 3 + id * 3.1, v * 22, 3, 3, 22);
      const g = (fx < 0.04 ? 0.55 : 0.85 + gr * 0.18) * (0.92 + (id % 3) * 0.05);
      o.r = g; o.g = g * 0.97; o.b = g * 0.93; o.h = fx < 0.04 ? 0.2 : 0.6 + gr * 0.2; o.rough = 0.7;
    },
    cobble: (u, v, o) => {
      const w = n.worley(u * 10, v * 10, 10, 10), e = w[1] - w[0];
      const g = e < 0.06 ? 0.45 : 0.75 + w[2] * 0.25 + n.fbm(u * 30, v * 30, 2, 30, 30) * 0.05;
      o.r = g * 0.98; o.g = g * 0.95; o.b = g * 0.92; o.h = e < 0.06 ? 0.1 : 0.55 + Math.min(e, 0.3); o.rough = e < 0.06 ? 0.95 : 0.7;
    },
    paving: (u, v, o) => {
      const x = u * 6, y = v * 6, fx = x - Math.floor(x), fy = y - Math.floor(y), joint = fx < 0.04 || fy < 0.04;
      const id = Math.floor(x) + Math.floor(y) * 7, chk = (Math.floor(x) + Math.floor(y)) % 2;
      const g = joint ? 0.7 : (chk ? 0.92 : 0.84) + n.fbm(u * 12, v * 12, 2, 12, 12) * 0.05 + (id % 5) * 0.01;
      o.r = g; o.g = g * 0.97; o.b = g * 0.93; o.h = joint ? 0.25 : 0.6; o.rough = 0.72;
    },
    lawn: (u, v, o) => {
      const f = n.fbm(u * 14, v * 14, 4, 14, 14), d = n.fbm(u * 60, v * 60, 2, 60, 60);
      o.r = 0.36 + f * 0.08 + d * 0.06; o.g = 0.52 + f * 0.1 + d * 0.08; o.b = 0.27 + f * 0.05; o.h = 0.5 + d * 0.5; o.rough = 0.95;
    },
    felt: (u, v, o) => {
      const d = n.fbm(u * 90, v * 90, 2, 90, 90), f = n.fbm(u * 6, v * 6, 3, 6, 6);
      o.r = 0.085 + d * 0.02 + f * 0.01; o.g = 0.15 + d * 0.025 + f * 0.015; o.b = 0.125 + d * 0.02; o.h = 0.5 + d * 0.5; o.rough = 0.98;
    }
  };
  return W3D.tex.bake('bgmini-' + kind + '-' + N, N, fns[kind], { normal: kind === 'lawn' || kind === 'felt' ? 0.6 : kind === 'cobble' ? 2.2 : 1.4 });
}

const MATS = {};
function makeTex(kind, extra) {
  const s = texSet(kind);
  const m = new T.MeshStandardMaterial(Object.assign({ map: s.map, roughnessMap: s.rough, normalMap: s.normal, normalScale: new T.Vector2(0.8, 0.8), roughness: 1, metalness: 0, vertexColors: true, color: 0xffffff }, extra || {}));
  return patch(m, 'tex');
}
function material(fam) {
  if (MATS[fam]) return MATS[fam];
  let m;
  if (TEX_FAMS.indexOf(fam) >= 0) m = makeTex(fam, fam === 'roof' ? { normalScale: new T.Vector2(1.2, 1.2) } : null);
  else if (fam === 'plain') m = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }), 'plain');
  else if (fam === 'glow') m = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.1, emissive: 0x000000 }), 'glow');
  else if (fam === 'sign') m = patch(new T.MeshStandardMaterial({ map: atlas().tex, roughness: 0.55, metalness: 0, emissive: 0x000000 }), 'sign');
  else if (fam === 'glass') m = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.34, depthWrite: false, side: T.DoubleSide }), 'glass');
  else m = patch(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }), 'pawn');
  m.name = 'bgmini-' + fam;
  MATS[fam] = m;
  return m;
}
const GROUND = {};
function ground(kind) {
  if (GROUND[kind]) return GROUND[kind];
  let m;
  if (kind === 'walnut') { m = W3D.mat.walnut({ repeat: 2 }); m.userData.w3dKeep = true; GROUND[kind] = m; return m; }
  if (kind === 'brass') { m = W3D.mat.brass({ polish: 0.6 }); m.userData.w3dKeep = true; GROUND[kind] = m; return m; }
  const s = texSet(kind);
  m = new T.MeshStandardMaterial({ map: s.map, roughnessMap: s.rough, normalMap: s.normal, roughness: 1, metalness: 0, color: kind === 'cobble' ? '#b7aa98' : kind === 'paving' ? '#d8cdb8' : 0xffffff });
  if (kind === 'felt') m.color.set('#ffffff');
  patch(m, kind === 'felt' ? 'pawn' : (kind === 'cobble' || kind === 'paving') ? 'road' : 'ground');   // 路面積雪少一半（車轍），格子才看得出來
  GROUND[kind] = m;
  return m;
}
const pawnMats = new Map();
function pawnMaterial(color) {
  const k = new T.Color(color).getHexString();
  if (pawnMats.has(k)) return pawnMats.get(k);
  const m = patch(new T.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15, vertexColors: false }), 'pawn');
  m.customProgramCacheKey = () => 'bgmini-pawnc';
  pawnMats.set(k, m);
  return m;
}

// ───────────────────────── 招牌圖集（一張 1024² 畫布，所有招牌共用一個材質） ─────────────────────────
const WIDE = [].concat(BKEYS, ['start', 'shop', 'event', 'station_t']);
const CELLS = {};
WIDE.forEach((k, i) => { CELLS['sign/' + k] = [(i % 2) * 384, Math.floor(i / 2) * 96, 384, 96]; });
Object.assign(CELLS, {
  'books/*': [0, 768, 384, 64], 'lot/*': [384, 768, 192, 96], 'street/*': [576, 768, 192, 64],
  'clock/*': [768, 0, 192, 192], 'poster/*': [768, 200, 96, 144], 'marquee/*': [880, 200, 64, 224],
  'hang/antique': [768, 440, 128, 128], 'hang/inn': [896, 440, 128, 128], 'hang/*': [768, 576, 128, 128]
});
const SIGN_TXT = {
  theatre: ['薔薇劇院', 'ROSE THEATRE'], antique: ['時光古董', 'ANTIQUES'], manor: ['永夜莊園', 'NOCTURNE MANOR'], gallery: ['午夜美術館', 'MIDNIGHT GALLERY'],
  teahouse: ['玫瑰茶屋', 'TEA HOUSE'], clocktower: ['鐘錶行', 'CLOCKMAKER'], workshop: ['齒輪工坊', 'WORKSHOP'], greenhouse: ['薔薇溫室', 'GLASSHOUSE'],
  bookshop: ['月光書店', 'MOONLIT BOOKS'], inn: ['夜鶯旅店', 'NIGHTINGALE INN'], station: ['薔薇車站', 'ROSE STATION'], bank: ['金幣銀行', 'BANK'],
  start: ['玫瑰門・起點', 'START'], shop: ['市集', 'MARKET'], event: ['命運占卜', 'FORTUNE'], station_t: ['月台', 'PLATFORM']
};
const SIGN_COL = {
  theatre: ['#5c1a28', '#f0cf8e'], antique: ['#20382c', '#e7c88a'], manor: ['#2a2a36', '#e2d0a6'], gallery: ['#1f2742', '#e9dcc0'], teahouse: ['#3b2a20', '#f2d9a6'],
  clocktower: ['#2c2620', '#e8c27a'], workshop: ['#262a2e', '#d9a95a'], greenhouse: ['#2f4a3a', '#f3e8d0'], bookshop: ['#202b48', '#f0d79a'], inn: ['#3a2418', '#ecc98a'],
  station: ['#22402f', '#efe2c0'], bank: ['#3a3020', '#f2d27a'], start: ['#5a1f2e', '#f3d690'], shop: ['#4a2a1c', '#f2dcae'], event: ['#2c1d3a', '#e6c8f0'], station_t: ['#22402f', '#efe2c0']
};
let ATLAS = null;
function icon(x, k, cx, cy, s, col) {
  x.save(); x.translate(cx, cy); x.scale(s / 40, s / 40); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath();
  const circ = (a, b, r) => { x.moveTo(a + r, b); x.arc(a, b, r, 0, Math.PI * 2); };
  switch (k) {
    case 'theatre': x.moveTo(-14, -12); x.quadraticCurveTo(-14, 12, 0, 14); x.quadraticCurveTo(14, 12, 14, -12); x.quadraticCurveTo(0, -6, -14, -12); x.stroke(); x.beginPath(); circ(-6, -2, 2.4); circ(6, -2, 2.4); x.fill(); x.beginPath(); x.arc(0, 4, 5, 0.2, Math.PI - 0.2); x.stroke(); break;
    case 'antique': x.moveTo(-5, -14); x.lineTo(5, -14); x.moveTo(-3, -14); x.quadraticCurveTo(-3, -8, -9, -2); x.quadraticCurveTo(-12, 10, -6, 14); x.lineTo(6, 14); x.quadraticCurveTo(12, 10, 9, -2); x.quadraticCurveTo(3, -8, 3, -14); x.stroke(); break;
    case 'manor': x.moveTo(-15, 14); x.lineTo(15, 14); x.moveTo(-12, 14); x.lineTo(-12, -2); x.lineTo(0, -13); x.lineTo(12, -2); x.lineTo(12, 14); x.moveTo(-3, 14); x.lineTo(-3, 5); x.lineTo(3, 5); x.lineTo(3, 14); x.stroke(); break;
    case 'gallery': x.rect(-14, -11, 28, 22); x.rect(-9, -6, 18, 12); x.stroke(); x.beginPath(); x.moveTo(-9, 6); x.lineTo(-2, -1); x.lineTo(3, 3); x.lineTo(9, -3); x.stroke(); break;
    case 'teahouse': x.moveTo(-12, -4); x.lineTo(10, -4); x.lineTo(8, 8); x.quadraticCurveTo(-1, 14, -10, 8); x.closePath(); x.moveTo(10, -1); x.quadraticCurveTo(17, 0, 9, 6); x.moveTo(-4, -8); x.quadraticCurveTo(-7, -12, -3, -15); x.moveTo(3, -8); x.quadraticCurveTo(0, -12, 4, -15); x.stroke(); break;
    case 'clocktower': case 'clock': circ(0, 0, 13); x.moveTo(0, 0); x.lineTo(0, -9); x.moveTo(0, 0); x.lineTo(6, 3); x.stroke(); break;
    case 'workshop': for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); x.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); } circ(0, 0, 10); circ(0, 0, 4); x.stroke(); break;
    case 'greenhouse': x.moveTo(0, 14); x.lineTo(0, -2); x.moveTo(0, 4); x.quadraticCurveTo(-10, 2, -10, -6); x.quadraticCurveTo(-2, -6, 0, 2); x.moveTo(0, -2); x.quadraticCurveTo(9, -4, 9, -12); x.quadraticCurveTo(1, -12, 0, -4); x.stroke(); break;
    case 'bookshop': x.moveTo(0, -10); x.quadraticCurveTo(-8, -14, -15, -11); x.lineTo(-15, 12); x.quadraticCurveTo(-8, 9, 0, 13); x.quadraticCurveTo(8, 9, 15, 12); x.lineTo(15, -11); x.quadraticCurveTo(8, -14, 0, -10); x.lineTo(0, 13); x.stroke(); break;
    case 'inn': x.moveTo(-15, 10); x.lineTo(-15, -6); x.moveTo(-15, 2); x.lineTo(15, 2); x.lineTo(15, 10); x.moveTo(-15, 6); x.lineTo(15, 6); x.stroke(); x.beginPath(); circ(-8, -3, 3.5); x.fill(); x.beginPath(); x.moveTo(-3, 2); x.lineTo(-3, -4); x.lineTo(13, -4); x.lineTo(15, 2); x.stroke(); break;
    case 'station': case 'station_t': x.rect(-11, -13, 22, 20); x.moveTo(-11, -3); x.lineTo(11, -3); x.moveTo(-7, 13); x.lineTo(-4, 7); x.moveTo(7, 13); x.lineTo(4, 7); x.stroke(); x.beginPath(); circ(-5, 2, 2); circ(5, 2, 2); x.fill(); break;
    case 'bank': circ(0, 0, 13); x.stroke(); x.beginPath(); x.font = 'bold 18px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 0, 1); break;
    case 'start': for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5, b = a + Math.PI / 5; x.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); x.lineTo(Math.cos(b) * 6, Math.sin(b) * 6); } x.closePath(); x.fill(); break;
    case 'shop': x.moveTo(-14, -6); x.lineTo(14, -6); x.lineTo(11, 12); x.lineTo(-11, 12); x.closePath(); x.moveTo(-6, -6); x.quadraticCurveTo(-6, -15, 0, -15); x.quadraticCurveTo(6, -15, 6, -6); x.stroke(); break;
    case 'event': circ(0, -2, 11); x.moveTo(-10, 12); x.lineTo(10, 12); x.stroke(); x.beginPath(); circ(-4, -5, 2.4); x.fill(); break;
    default: circ(0, 0, 12); x.stroke();
  }
  x.restore();
}
function atlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d');
  const serif = '"Noto Serif TC","Songti TC","PMingLiU",' + (W3D.font || 'serif');
  const latin = '"WarmthLatin","Cormorant Garamond",Georgia,serif';
  x.fillStyle = '#2a2420'; x.fillRect(0, 0, 1024, 1024);
  const fit = (txt, max, size, font) => { let s = size; x.font = font.replace('$', s); while (x.measureText(txt).width > max && s > 10) { s -= 1; x.font = font.replace('$', s); } return s; };
  for (const k of WIDE) {
    const [cx, cy, w, h] = CELLS['sign/' + k], [bg, fg] = SIGN_COL[k], [zh, en] = SIGN_TXT[k];
    const g = x.createLinearGradient(0, cy, 0, cy + h); g.addColorStop(0, bg); g.addColorStop(1, shade(bg, -0.25));
    x.fillStyle = g; x.fillRect(cx, cy, w, h);
    x.strokeStyle = fg; x.globalAlpha = 0.85; x.lineWidth = 2; x.strokeRect(cx + 6, cy + 6, w - 12, h - 12); x.globalAlpha = 0.4; x.strokeRect(cx + 11, cy + 11, w - 22, h - 22); x.globalAlpha = 1;
    icon(x, k, cx + 46, cy + h / 2, 44, fg);
    x.fillStyle = fg; x.textBaseline = 'alphabetic'; x.textAlign = 'center';
    fit(zh, w - 120, 40, '600 $px ' + serif); x.fillText(zh, cx + w / 2 + 30, cy + 54);
    x.globalAlpha = 0.8; fit(en, w - 130, 15, '500 $px ' + latin); x.fillText(en.split('').join(String.fromCharCode(8202)), cx + w / 2 + 30, cy + 78); x.globalAlpha = 1;
  }
  { // 書牆：一排排彩色書背
    const [bx, by, w, h] = CELLS['books/*'];
    x.fillStyle = '#3a2a22'; x.fillRect(bx, by, w, h);
    const cols = ['#7b2030', '#2f3e5c', '#c79a4e', '#3e6650', '#6a3b62', '#e8dcc0', '#9c5a46', '#283650'];
    for (let r = 0; r < 2; r++) { let px = bx + 4; let i = r * 5; while (px < bx + w - 6) { const ww = 6 + ((i * 37) % 7); const hh = 22 + ((i * 53) % 8); x.fillStyle = cols[i % cols.length]; x.fillRect(px, by + r * 32 + 30 - hh, ww, hh); x.fillStyle = 'rgba(255,230,170,.35)'; x.fillRect(px + 1, by + r * 32 + 30 - hh + 4, ww - 2, 2); px += ww + 1; i++; } x.fillStyle = '#2a1d16'; x.fillRect(bx, by + r * 32 + 30, w, 3); }
  }
  { const [bx, by, w, h] = CELLS['lot/*']; x.fillStyle = '#efe5cf'; x.fillRect(bx, by, w, h); x.strokeStyle = '#7b2030'; x.lineWidth = 4; x.strokeRect(bx + 6, by + 6, w - 12, h - 12); x.fillStyle = '#7b2030'; x.textAlign = 'center'; x.font = '700 30px ' + serif; x.fillText('建地出售', bx + w / 2, by + 48); x.font = '600 14px ' + latin; x.fillText('LAND FOR SALE', bx + w / 2, by + 74); }
  { const [bx, by, w, h] = CELLS['street/*']; x.fillStyle = '#2f4b3d'; x.fillRect(bx, by, w, h); x.strokeStyle = '#e7d4a8'; x.lineWidth = 2; x.strokeRect(bx + 5, by + 5, w - 10, h - 10); x.fillStyle = '#efe2c0'; x.textAlign = 'center'; x.font = '600 26px ' + serif; x.fillText('薔薇大道', bx + w / 2, by + 42); }
  { const [bx, by, w] = CELLS['clock/*'], r = w / 2; x.fillStyle = '#f1eadb'; x.fillRect(bx, by, w, w); x.strokeStyle = '#2a241b'; x.fillStyle = '#2a241b'; x.lineWidth = 3; x.beginPath(); x.arc(bx + r, by + r, r - 10, 0, Math.PI * 2); x.stroke();
    x.font = '600 20px ' + latin; x.textAlign = 'center'; x.textBaseline = 'middle';
    ['XII', 'III', 'VI', 'IX'].forEach((t, i) => { const a = -Math.PI / 2 + i * Math.PI / 2; x.fillText(t, bx + r + Math.cos(a) * (r - 34), by + r + Math.sin(a) * (r - 34)); });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.beginPath(); x.moveTo(bx + r + Math.cos(a) * (r - 18), by + r + Math.sin(a) * (r - 18)); x.lineTo(bx + r + Math.cos(a) * (r - 12), by + r + Math.sin(a) * (r - 12)); x.stroke(); }
    x.lineWidth = 6; x.beginPath(); x.moveTo(bx + r, by + r); x.lineTo(bx + r + 30, by + r - 26); x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(bx + r, by + r); x.lineTo(bx + r - 8, by + r - 62); x.stroke(); x.textBaseline = 'alphabetic'; }
  { const [bx, by, w, h] = CELLS['poster/*']; x.fillStyle = '#7b2030'; x.fillRect(bx, by, w, h); x.fillStyle = '#f0cf8e'; x.textAlign = 'center'; x.font = '700 18px ' + serif; x.fillText('今夜', bx + w / 2, by + 34); x.font = '600 13px ' + serif; x.fillText('薔薇之夜', bx + w / 2, by + 56); icon(x, 'theatre', bx + w / 2, by + 98, 46, '#f0cf8e'); }
  { const [bx, by, w, h] = CELLS['marquee/*']; x.fillStyle = '#5c1a28'; x.fillRect(bx, by, w, h); x.strokeStyle = '#f0cf8e'; x.lineWidth = 2; x.strokeRect(bx + 4, by + 4, w - 8, h - 8); x.fillStyle = '#f7dfa8'; x.textAlign = 'center'; x.font = '700 40px ' + serif; x.fillText('劇', bx + w / 2, by + 70); x.fillText('院', bx + w / 2, by + 124); x.font = '600 11px ' + latin; x.fillText('ROSE', bx + w / 2, by + 170); }
  for (const k of ['antique', 'inn', '*']) {
    const [bx, by, w] = CELLS['hang/' + k]; x.fillStyle = k === 'inn' ? '#3a2418' : '#20382c'; x.fillRect(bx, by, w, w); x.strokeStyle = '#e7c88a'; x.lineWidth = 3; x.strokeRect(bx + 6, by + 6, w - 12, w - 12);
    icon(x, k === '*' ? 'shop' : k, bx + w / 2, by + w / 2, 70, '#e7c88a');
  }
  const tex = W3D.tex.canvasTexture(c, {});
  tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.needsUpdate = true;
  ATLAS = { canvas: c, tex };
  return ATLAS;
}
function shade(hex, k) { const c = new T.Color(hex); c.offsetHSL(0, 0, k * 0.5); return '#' + c.getHexString(); }
function cellFor(matName, key) {
  const kind = matName.slice(7);   // canvas_<kind>
  const t = kind === 'sign' ? 'sign/' + key : kind + '/' + key;
  return CELLS[t] || CELLS[kind + '/*'] || CELLS['sign/' + key] || CELLS['sign/shop'];
}

// ───────────────────────── 載入與拆解 ─────────────────────────
const files = new Map();      // 檔名 → Promise
const PIECES = new Map();     // 零件名 → { fams: { fam: BufferGeometry }, box: Box3 }
function dequant(root) {
  root.traverse((n) => {
    const q = n.userData && n.userData.extras && n.userData.extras.wq; if (!q) return;
    const prims = n.isMesh ? [n] : n.children.slice(0, q.p.length);
    prims.forEach((m, i) => {
      const g = m.geometry; if (!g || g.userData.deq) return; g.userData.deq = true;
      const P = g.attributes.position, c = q.p[i];
      if (P && !(P.array instanceof Float32Array)) {
        const a = P.array, out = new Float32Array(P.count * 3), k = 1 / 32767;
        for (let j = 0, e = P.count * 3; j < e; j += 3) { out[j] = c[0] + a[j] * k * c[3]; out[j + 1] = c[1] + a[j + 1] * k * c[4]; out[j + 2] = c[2] + a[j + 2] * k * c[5]; }
        g.setAttribute('position', new T.BufferAttribute(out, 3));
      }
      const N = g.attributes.normal;
      if (N && !(N.array instanceof Float32Array)) {
        const a = N.array, out = new Float32Array(N.count * 3);
        for (let j = 0, e = N.count * 3; j < e; j += 3) { const x = a[j], y = a[j + 1], z = a[j + 2], l = 1 / (Math.hypot(x, y, z) || 1); out[j] = x * l; out[j + 1] = y * l; out[j + 2] = z * l; }
        g.setAttribute('normal', new T.BufferAttribute(out, 3));
      }
      const UVa = g.attributes.uv, t = q.t && q.t[i];
      if (UVa && t && !(UVa.array instanceof Float32Array)) {
        const a = UVa.array, out = new Float32Array(UVa.count * 2), k = 1 / 65535;
        for (let j = 0, e = UVa.count * 2; j < e; j += 2) { out[j] = t[0] + a[j] * k * t[2]; out[j + 1] = t[1] + a[j + 1] * k * t[3]; }
        g.setAttribute('uv', new T.BufferAttribute(out, 2));
      }
      g.boundingBox = null; g.boundingSphere = null;
    });
  });
  return root;
}
/** 節點名稱 → 零件名稱與招牌鍵 */
function pieceName(node, file) {
  const n = node.replace(/^SM_/, '');
  const lod = /_L1$/.test(n) ? '/l1' : '';
  const b = n.replace(/_L1$/, '');
  let m;
  if (/^bld_/.test(file) && (m = b.match(/^([A-Za-z]+)_S(\d)$/))) return { name: m[1].toLowerCase() + '/' + m[2] + lod, key: m[1].toLowerCase() };
  if (file === 'tiles') { if ((m = b.match(/^Tile(\w+)$/))) { const t = m[1].toLowerCase(); return { name: 'tile/' + t + lod, key: t === 'station' ? 'station_t' : t }; } if ((m = b.match(/^Plate(\w+)$/))) return { name: 'plate/' + m[1].toLowerCase(), key: 'shop' }; }
  if (file === 'props') { const p = PROPS.find((x) => x[2] === b); return { name: 'prop/' + (p ? p[0] : b.toLowerCase()), key: 'street' }; }
  if (file === 'pawns') return { name: 'pawn/' + b.replace(/^Pawn/, '').toLowerCase(), key: '*' };
  if (file === 'growth') { const g = Object.keys(GROWTH).find((k) => GROWTH[k] === b); return { name: 'growth/' + (g || b.toLowerCase()), key: 'lot' }; }
  return { name: file + '/' + b.toLowerCase() + lod, key: '*' };
}
const GLOW_COL = { emissive_window: '#ffbf6e', emissive_lamp: '#ffae55' };
function splitPiece(node, key) {
  const fams = {}, box = new T.Box3(), tmp = new T.Box3();
  const parts = [];
  node.updateMatrixWorld(true);
  node.traverse((o) => { if (o.isMesh && o.geometry) parts.push(o); });
  for (const o of parts) {
    const mn = (o.material && o.material.name) || 'plaster', fam = family(mn);
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3), c = GLOW_COL[mn] ? new T.Color(GLOW_COL[mn]) : o.material && o.material.color ? o.material.color : new T.Color(1, 1, 1);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    const out = new T.BufferGeometry();
    out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal); out.setAttribute('color', new T.BufferAttribute(col, 3));
    if (SPEC[fam].uv) {
      let uv = g.attributes.uv ? g.attributes.uv.array.slice() : new Float32Array(n * 2);
      if (fam === 'sign') { const [cx, cy, w, h] = cellFor(mn, key); for (let i = 0; i < n; i++) { const u = clamp(uv[i * 2], 0, 1), v = clamp(uv[i * 2 + 1], 0, 1); uv[i * 2] = (cx + 2 + u * (w - 4)) / 1024; uv[i * 2 + 1] = (cy + 2 + v * (h - 4)) / 1024; } }
      out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    }
    if (SPEC[fam].meta) { const mt = meta(mn), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = mt[0]; a[i * 3 + 1] = mt[1]; a[i * 3 + 2] = mt[2]; } out.setAttribute('aMeta', new T.BufferAttribute(a, 3)); }
    if (SPEC[fam].lit) { const v = mn === 'emissive_lamp' ? -2 : mn === 'emissive_portal' ? -3 : -1, a = new Float32Array(n).fill(v); out.setAttribute('aLit', new T.BufferAttribute(a, 1)); }
    g.dispose();
    fams[fam] = fams[fam] ? concat([fams[fam], out], fam) : out;
    out.computeBoundingBox(); tmp.copy(out.boundingBox); box.union(tmp);
  }
  return { fams, box };
}
function loadFile(file) {
  if (files.has(file)) return files.get(file);
  const p = W3D.assets.model(BASE + file + '.glb').then((root) => {
    dequant(root);
    root.updateMatrixWorld(true);
    for (const node of root.children) {
      const { name, key } = pieceName(node.name || '', file);
      if (!PIECES.has(name)) PIECES.set(name, splitPiece(node, key));
    }
    return true;
  });
  files.set(file, p);
  p.catch(() => files.delete(file));
  return p;
}
function filesFor(ref, lod) {
  const [kind, k] = String(ref || '').split(':');
  if (kind === 'bld') return lod ? ['bld_' + k + '_l1', 'growth', 'props'] : ['bld_' + k, 'growth', 'props'];
  if (kind === 'tile') return ['tiles', 'growth'];
  if (kind === 'prop') return ['props'];
  if (kind === 'pawn') return ['pawns'];
  return [];
}
async function load(refs, opt) {
  const lod = opt && opt.lod ? 1 : 0;
  const want = new Set(['tiles', 'props', 'growth']);
  (refs || []).forEach((r) => filesFor(r, lod).forEach((f) => want.add(f)));
  await Promise.all([...want].map(loadFile));
  return true;
}
const piece = (name) => PIECES.get(name) || null;

// ───────────────────────── 組裝：一格上要畫什麼 ─────────────────────────
const M4 = (x, y, z, ry, s) => { const m = new T.Matrix4(); m.compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry || 0), new T.Vector3(1, 1, 1).multiplyScalar(s || 1)); return m; };
function compose(ref, level, opt) {
  opt = opt || {};
  const lod = opt.lod ? '/l1' : '';
  const [kind, k] = String(ref || 'tile:land').split(':');
  const out = [];
  const add = (name, m) => { let p = PIECES.get(name); if (!p && /\/l1$/.test(name)) p = PIECES.get(name.replace(/\/l1$/, '')); if (p) out.push({ piece: p, name, m: m || new T.Matrix4() }); };
  if (kind === 'tile') {
    if (k === 'land' || !k) { if (opt.lot !== false) add('growth/lot'); return out; }
    add('tile/' + k + lod); return out;
  }
  if (kind === 'prop') { add('prop/' + k); return out; }
  if (kind === 'pawn') { add('pawn/' + k); return out; }
  if (kind !== 'bld') return out;
  const st = stageOf(ref, level);
  if (st === 0) { add('growth/lot'); return out; }
  const size = st <= 2 ? 1 : st <= 4 ? 2 : 3;
  const name = k + '/' + size + lod;
  add(name);
  const p = PIECES.get(name) || PIECES.get(k + '/' + size);
  const top = p ? p.box.max.y : 0.3;
  if (opt.lod) { if (st === 6) add('growth/crown', M4(0, top + 0.005, 0, 0, 0.9)); return out; }
  if (st === 2 || st === 4 || st === 6) {   // 店面：前院兩叢花＋盆栽
    add('prop/bush', M4(-0.37, 0, 0.36, 0, 0.55)); add('prop/bush', M4(0.37, 0, 0.36, 1.2, 0.55));
  }
  if (st === 4 || st === 6) {               // 繁榮：彩旗串、花圃、街燈
    add('growth/bunting', M4(0, Math.min(0.3, top * 0.55), 0.36, 0, 1.2));
    add('prop/flowerbed', M4(-0.36, 0, 0.0, Math.PI / 2, 0.55)); add('prop/flowerbed', M4(0.36, 0, 0.0, Math.PI / 2, 0.55));
    add('prop/lamp', M4(0.42, 0, 0.42, 0, 0.55));
  }
  if (st === 6) {                           // 頂級：金頂冠＋兩盞立面投光燈＋玫瑰拱門
    add('growth/crown', M4(0, top + 0.005, 0, 0, 1.1));
    add('growth/spotlight', M4(-0.3, 0, 0.42, Math.PI, 1.1)); add('growth/spotlight', M4(0.3, 0, 0.42, Math.PI, 1.1));
    add('prop/rosearch', M4(0, 0, 0.42, 0, 0.6));
  }
  return out;
}

// ───────────────────────── 合併 ─────────────────────────
function concat(list, fam) {
  const sp = SPEC[fam] || {};
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), UVv = sp.uv ? new Float32Array(n * 2) : null, ME = sp.meta ? new Float32Array(n * 3) : null, L = sp.lit ? new Float32Array(n) : null;
  let o = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3);
    if (UVv && g.attributes.uv) UVv.set(g.attributes.uv.array, o * 2);
    if (ME && g.attributes.aMeta) ME.set(g.attributes.aMeta.array, o * 3);
    if (L && g.attributes.aLit) L.set(g.attributes.aLit.array, o);
    o += c;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3)); out.setAttribute('color', new T.BufferAttribute(C, 3));
  if (UVv) out.setAttribute('uv', new T.BufferAttribute(UVv, 2));
  if (ME) out.setAttribute('aMeta', new T.BufferAttribute(ME, 3));
  if (L) out.setAttribute('aLit', new T.BufferAttribute(L, 1));
  return out;
}
const _n3 = new T.Matrix3();
/** items：[{ piece, m: Matrix4（世界）, lit（0…1，這一棟幾點亮）, tint: [r,g,b] 乘上去的顏色微調 }] → Map<家族, BufferGeometry> */
function bake(items) {
  const count = {};
  for (const it of items) for (const f in it.piece.fams) count[f] = (count[f] || 0) + it.piece.fams[f].attributes.position.count;
  const out = new Map();
  for (const f in count) {
    const n = count[f], sp = SPEC[f] || {};
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), UVv = sp.uv ? new Float32Array(n * 2) : null, ME = sp.meta ? new Float32Array(n * 3) : null, L = sp.lit ? new Float32Array(n) : null;
    let o = 0;
    for (const it of items) {
      const g = it.piece.fams[f]; if (!g) continue;
      const e = it.m.elements, c = g.attributes.position.count, p = g.attributes.position.array, nn = g.attributes.normal.array, cc = g.attributes.color.array;
      _n3.getNormalMatrix(it.m); const ne = _n3.elements;
      const tr = it.tint ? it.tint[0] : 1, tg = it.tint ? it.tint[1] : 1, tb = it.tint ? it.tint[2] : 1;
      for (let i = 0; i < c; i++) {
        const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], j = (o + i) * 3;
        P[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const a = nn[i * 3], b = nn[i * 3 + 1], d = nn[i * 3 + 2];
        let nx = ne[0] * a + ne[3] * b + ne[6] * d, ny = ne[1] * a + ne[4] * b + ne[7] * d, nz = ne[2] * a + ne[5] * b + ne[8] * d; const l = 1 / (Math.hypot(nx, ny, nz) || 1);
        N[j] = nx * l; N[j + 1] = ny * l; N[j + 2] = nz * l;
        C[j] = cc[i * 3] * tr; C[j + 1] = cc[i * 3 + 1] * tg; C[j + 2] = cc[i * 3 + 2] * tb;
      }
      if (UVv) UVv.set(g.attributes.uv.array, o * 2);
      if (ME) ME.set(g.attributes.aMeta.array, o * 3);
      if (L) { const la = g.attributes.aLit.array, lit = it.lit == null ? 0.5 : it.lit; for (let i = 0; i < c; i++) { const v = la[i]; L[o + i] = v === -2 ? 0.02 : v === -3 ? -1 : lit; } }
      o += c;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3));
    if (UVv) g.setAttribute('uv', new T.BufferAttribute(UVv, 2));
    if (ME) g.setAttribute('aMeta', new T.BufferAttribute(ME, 3));
    if (L) g.setAttribute('aLit', new T.BufferAttribute(L, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    out.set(f, g);
  }
  return out;
}
const CAST = new Set(['wall', 'brick', 'stone', 'roof', 'wood', 'plain', 'pawn']);
function meshes(geoms, opt) {
  const grp = new T.Group();
  const shadows = !(opt && opt.shadows === false);
  for (const [f, g] of geoms) {
    const m = new T.Mesh(g, material(f));
    m.castShadow = shadows && CAST.has(f); m.receiveShadow = f !== 'glow' && f !== 'glass' && f !== 'sign';
    m.name = 'bg:' + f; m.userData.fam = f;
    if (f === 'glass') m.renderOrder = 2;
    grp.add(m);
  }
  return grp;
}
/** 把一個零件做成可以 InstancedMesh 的「每家族一個幾何」（棋子、街景、旗子用） */
function pieceMeshes(name, opt) {
  const p = PIECES.get(name); if (!p) return null;
  return meshes(bake([{ piece: p, m: new T.Matrix4(), lit: opt && opt.lit != null ? opt.lit : 0.02 }]), opt);
}

// ───────────────────────── 縮圖 ─────────────────────────
const thumbs = new Map();
let thumbR = null;
async function thumb(ref, level, opt) {
  const size = (opt && opt.size) || 256, night = !!(opt && opt.night), key = ref + '@' + level + '@' + size + (night ? '@n' : '');
  if (thumbs.has(key)) return thumbs.get(key);
  const job = (async () => {
    await load([ref]);
    const sc = new T.Scene();
    const items = compose(ref, level, {}).map((it) => ({ piece: it.piece, m: it.m, lit: 0.5 }));
    const g = meshes(bake(items), { shadows: false }); sc.add(g);
    const plate = PIECES.get('plate/lawn'); if (plate) sc.add(meshes(bake([{ piece: plate, m: new T.Matrix4() }]), { shadows: false }));
    sc.add(new T.HemisphereLight(night ? '#6f84c4' : '#fff6e6', night ? '#141826' : '#3a3a44', night ? 0.55 : 1.4));
    const sun = new T.DirectionalLight(night ? '#9fb2ff' : '#fff1dc', night ? 0.5 : 2.6); sun.position.set(2, 4, 3); sc.add(sun);
    const box = new T.Box3().setFromObject(g), c = box.getCenter(new T.Vector3()), r = Math.max(0.5, box.getSize(new T.Vector3()).length() * 0.62);
    const cam = new T.PerspectiveCamera(30, 1, 0.01, 50);
    cam.position.set(c.x + r * 1.3, c.y + r * 1.15, c.z + r * 1.9); cam.lookAt(c.x, c.y * 0.85, c.z);
    const prev = { lit: U.uLit.value, snow: U.uSnow.value, bloom: U.uBloom.value, autumn: U.uAutumn.value };
    U.uLit.value = night ? 1 : 0; U.uSnow.value = 0; U.uBloom.value = 1; U.uAutumn.value = 0;
    let r0 = null, own = false;
    const st = [...(W3D.stages || [])].find((s) => !s.disposed);
    if (st) r0 = st.renderer; else { r0 = thumbR = thumbR || new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); own = true; r0.outputColorSpace = T.SRGBColorSpace; r0.toneMapping = T.ACESFilmicToneMapping; }
    const rt = new T.WebGLRenderTarget(size, size, { samples: 4 });
    rt.texture.colorSpace = T.SRGBColorSpace;
    const old = r0.getRenderTarget();
    r0.setRenderTarget(rt); r0.setClearColor(0x000000, 0); r0.clear(); r0.render(sc, cam);
    const px = new Uint8Array(size * size * 4); r0.readRenderTargetPixels(rt, 0, 0, size, size, px);
    r0.setRenderTarget(old);
    Object.assign(U.uLit, { value: prev.lit }); U.uSnow.value = prev.snow; U.uBloom.value = prev.bloom; U.uAutumn.value = prev.autumn;
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const cx = cv.getContext('2d'), id = cx.createImageData(size, size);
    for (let y = 0; y < size; y++) id.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    cx.putImageData(id, 0, 0);
    rt.dispose(); sc.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    if (own && thumbR) { /* 留著給下一張；整頁只有這一個額外的 context */ }
    return cv.toDataURL('image/png');
  })();
  thumbs.set(key, job);
  job.catch(() => thumbs.delete(key));
  return job;
}

const BGMini = {
  version: '1.0.0', ASSETS, BUILDINGS: BKEYS, TILES: TILES.map((t) => t[0]), PROPS: PROPS.map((p) => p[0]), PAWNS: PAWNS.map((p) => p[0]),
  NAME, STAGES, stageOf, U, FAMS, load, piece, compose, bake, meshes, pieceMeshes, material, ground, pawnMaterial, thumb, atlas: () => atlas(),
  materials: () => Object.fromEntries(FAMS.map((f) => [f, material(f)])),
  pieceNames: () => [...PIECES.keys()],
  /** 畫質切換或頁面離開時：清掉不再用的縮圖快取 */
  clearThumbs() { thumbs.clear(); if (thumbR) { thumbR.dispose(); thumbR.forceContextLoss(); thumbR = null; } }
};
if (typeof window !== 'undefined') window.BGMini = BGMini;
export default BGMini;
