/* WARMTH OS · ROUND TABLE 立體會議室（os/roundtable-3d.js，ES module，建在 os/w3d.js 上）
   把會議室上半部的「圓桌＋座位＋場景插畫」換成真的 3D 場景：Blender 做的圓桌、玻璃椅與三個場景的建築（assets/models/roundtable/*.glb，
   原始腳本在 tools/blender/roundtable/），每位與會者是一個坐在玻璃椅上的「玻璃頭像」（一片有厚度的光學玻璃鏡片，頭像印在裡面）。
   roundtable-room.js 用 import('./roundtable-3d.js') 延遲載入；載不到、不支援 WebGL2 或太慢時，會議室維持原本的 2D 畫面。

   window.RT3D
     .supported                       能不能建立 WebGL2
     .css                             疊在 2D 會議室上面需要的樣式（第一次 mount 時自動插入）
     .preload()                       先把模型抓下來（建立會議的最後一步就可以先叫）
     .mount(hostEl, opts) → ctl       hostEl：放畫布的容器（會議室頂端 390×470 的區塊）
        opts：{ scene:'ocean'|'rain'|'abyss', light:'dawn'|'day'|'dusk'|'night', weather:'clear'|'rain', calm:bool,
                seats:[{ id, name, avatar, host:bool, you:bool }]（主持人排第一、使用者排最後）, onLayout(list),
                onSlow()（降規格後還是跑不動時呼叫，呼叫端退回 2D） }
     ctl.ready                        Promise<true>：模型載好、第一幀畫完（失敗會 reject，呼叫端退回 2D）
     ctl.state({ speaking, thinking, next, pinned, raised, paused, seating })   座位的狀態（id 或 null）
     ctl.look({ scene, light, weather }, ms)                                    換場景／時段／天氣（換場景會重建建築）
     ctl.enter(fresh) → Promise      入座動畫（fresh＝新會議：一位一位出現；否則一起淡入）
     ctl.view(name)                   'table' 才持續算圖；其他視圖（聚焦、逐字、關聯、旁聽）停在最後一幀，省電
     ctl.cam(mode)／ctl.cams          鏡頭：'wide' 預設（你的座位後上方）／'speaker' 發言者（隔著桌子推近說話的人）／'seat' 入座（你的位子、眼睛高度）／'top' 觀察者（高一點、可以整圈轉）；cam() 讀目前的
     ctl.calm(bool)                   減少動態
     ctl.layout()                     → [{ id, x, y, s, front, visible }]（畫布內的像素，給疊在上面的座位按鈕與名牌）；ctl.relayout() 立刻再回報一次
     ctl.dispose()
   座標：桌心在原點、Y 朝上；使用者與鏡頭在 +Z，主持人在 -Z（遠處、靠窗）。座位角度沿用 2D 的慣例：-90＝正後方（主持人）、90＝最前面（你）。 */
import W3D from './w3d.js';

const T = W3D.T, A = W3D.anim, U = W3D.util;
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = U.clamp, lerp = U.lerp;
const DIR = new URL('../assets/models/roundtable/', import.meta.url).href;
const MOON = '#F1F0ED', SILVER = '#CBD6E4';

/* ───────────────────────── 色盤：和 roundtable.css 的 .rt-sc 同一組（場景卡、2D 背景也是這些顏色） ───────────────────────── */
const SKY = {
  ocean: {
    night: { top: '#04070E', hor: '#0C1526', low: '#05080F', glow: '#2B4168', city: '#03050A', win: 1, sea: '#03060B' },
    dawn: { top: '#182033', hor: '#6E6B7F', low: '#262B3B', glow: '#D9A98E', city: '#0C111B', win: 0.35, sea: '#1A2131' },
    day: { top: '#22324A', hor: '#6D84A1', low: '#34455C', glow: '#BACBE0', city: '#1A2536', win: 0.12, sea: '#22324A' },
    dusk: { top: '#141A2C', hor: '#79606F', low: '#252232', glow: '#E0A27E', city: '#0B0E17', win: 0.6, sea: '#191A28' }
  },
  rain: {
    night: { top: '#060B0C', hor: '#101D1E', low: '#070C0C', glow: '#3C5A56' },
    dawn: { top: '#192223', hor: '#55605D', low: '#222B2B', glow: '#C9B79E' },
    day: { top: '#263536', hor: '#76898A', low: '#374747', glow: '#D3E3DC' },
    dusk: { top: '#181C23', hor: '#685A5E', low: '#241F25', glow: '#D7A585' }
  },
  abyss: {
    night: { top: '#1C5E8C', hor: '#0A2942', low: '#030912', glow: '#4FA6D8' },
    dawn: { top: '#163550', hor: '#08162A', low: '#050C16', glow: '#3E7FA8' },
    day: { top: '#1C4C6E', hor: '#0A2338', low: '#06121F', glow: '#3E7FA8' },
    dusk: { top: '#1C2E4C', hor: '#09142A', low: '#050A16', glow: '#3E7FA8' }
  }
};
/* 室內的光：fill＝[天光, 地面反光, 強度]、key＝[顏色, 強度]（從窗外進來的主光）、lamp＝[顏色, 強度]（桌子上方的燈）、orb＝桌心的光 */
const LIGHT = {
  ocean: {
    night: { exposure: 0.98, fill: ['#4a5d82', '#06080d', 0.22], key: ['#9db8ea', 0.6], lamp: ['#ffdcae', 15], orb: 0.62, env: 0.5, stars: 1, moon: 1, glowK: 0.26, spot: 30, face: 0.9, lens: 1.5, mirror: 0.6 },
    dawn: { exposure: 0.9, fill: ['#8f879c', '#121016', 0.4], key: ['#f1c4a6', 1.25], lamp: ['#f7eedd', 7], orb: 0.4, env: 0.62, stars: 0.12, moon: 0.3, glowK: 0.9, spot: 26, face: 0.92, lens: 1.2, mirror: 0.2 },
    day: { exposure: 0.92, fill: ['#a9b8cc', '#171d27', 0.62], key: ['#eaf1fa', 1.6], lamp: ['#f7eedd', 3.5], orb: 0.3, env: 0.74, stars: 0, moon: 0.22, glowK: 0.5, spot: 20, face: 0.98, lens: 0.9, mirror: 0.16 },
    dusk: { exposure: 0.9, fill: ['#857580', '#100e15', 0.34], key: ['#f3b18b', 1.15], lamp: ['#f7eedd', 10], orb: 0.48, env: 0.56, stars: 0.4, moon: 0.65, glowK: 0.9, spot: 28, face: 0.9, lens: 1.35, mirror: 0.2 }
  }
};
LIGHT.rain = {
  night: { exposure: 1.0, fill: ['#4d655e', '#070b0a', 0.2], key: ['#86a59d', 0.28], lamp: ['#ffc884', 22], orb: 0.6, env: 0.5, stars: 0, moon: 0, glowK: 0.2, spot: 24, face: 0.92, lens: 0.9 },
  dawn: { exposure: 1.0, fill: ['#8f9a93', '#141a18', 0.55], key: ['#d9c9b0', 0.9], lamp: ['#ffd49a', 9], orb: 0.26, env: 0.85, stars: 0, moon: 0, glowK: 0.7, spot: 18, face: 0.96, lens: 0.75 },
  day: { exposure: 1.03, fill: ['#a9bab5', '#1b2523', 0.85], key: ['#dfeae6', 1.3], lamp: ['#ffd49a', 5], orb: 0.22, env: 1.05, stars: 0, moon: 0, glowK: 0.5, spot: 14, face: 1, lens: 0.6 },
  dusk: { exposure: 0.98, fill: ['#84797c', '#110f12', 0.42], key: ['#d9a98d', 0.8], lamp: ['#ffd49a', 12], orb: 0.28, env: 0.75, stars: 0, moon: 0, glowK: 0.8, spot: 20, face: 0.92, lens: 0.85 }
};
LIGHT.abyss = {
  night: { exposure: 1.02, fill: ['#2f6a96', '#030810', 0.3], key: ['#7fc6ee', 0.6], lamp: ['#bfe6ff', 6], orb: 1.0, env: 0.7, stars: 0, moon: 0, glowK: 0.7, spot: 26, face: 0.92, lens: 1.6, shaft: 1.25, caustic: 95 },
  dawn: { exposure: 1.0, fill: ['#3a6c92', '#050c15', 0.4], key: ['#86c4e6', 0.65], lamp: ['#bfe6ff', 3], orb: 0.6, env: 0.8, stars: 0, moon: 0, glowK: 0.6, spot: 24, face: 0.93, lens: 1.4, shaft: 0.75, caustic: 80 },
  day: { exposure: 1.02, fill: ['#4a82ab', '#06111d', 0.5], key: ['#a5d8f2', 0.85], lamp: ['#bfe6ff', 2.4], orb: 0.5, env: 0.95, stars: 0, moon: 0, glowK: 0.7, spot: 20, face: 0.97, lens: 1.2, shaft: 1.0, caustic: 105 },
  dusk: { exposure: 1.0, fill: ['#3a5a86', '#050a15', 0.36], key: ['#7fa8d8', 0.55], lamp: ['#bfe6ff', 3.2], orb: 0.65, env: 0.75, stars: 0, moon: 0, glowK: 0.55, spot: 25, face: 0.91, lens: 1.5, shaft: 0.6, caustic: 68 }
};
/* 桌面上那幾圈細環：自己會發光（參考圖裡是一圈一圈亮著的金線／冷光線），不是只靠反光 */
const glowInlay = (c, k) => { const m = new T.MeshStandardMaterial({ color: new T.Color(c).multiplyScalar(0.35), emissive: new T.Color(c), emissiveIntensity: k, metalness: 0.6, roughness: 0.35 }); m.userData.w3dKeep = true; return m; };
/* 家具的材質跟著場景換：靜海＝深藍烤漆與銀、雨日溫室＝胡桃木與黃銅、深海＝霧面黑石與鉻 */
const FURN = {
  ocean: { top: () => W3D.mat.lacquer({ color: '#0d141f' }), base: { polish: 0.8, color: '#6c7890' }, inlay: () => glowInlay('#ffb85e', 2.4), trim: () => W3D.mat.silver({ color: '#aab5c6', roughness: 0.3 }),
    well: '#ffcf8e', shell: { tint: '#c6d6f0', roughness: 0.3, opacity: 0.44 }, pad: '#1d2a43', leather: '#232e44', metal: () => W3D.mat.brushedMetal({ color: '#aab5c8' }), wire: '#c3cddb', rim: '#b4bfd0', pane: '#b9cbe6', glow: '#f6cd8a', mirror: { color: '#4b5669', strength: 0.3 } },
  rain: { top: () => W3D.mat.darkWood({ repeat: [2.4, 2.4], color: '#b9a48c' }), base: { polish: 0.5, color: '#8d8a80' }, inlay: () => glowInlay('#ffb456', 2.2), trim: () => W3D.mat.brass({ polish: 0.7, color: '#b79a62' }),
    well: '#ffe6bd', shell: { tint: '#d3e2d6', roughness: 0.32, opacity: 0.44 }, pad: '#28382c', leather: '#2a2a24', metal: () => W3D.mat.brass({ polish: 0.55, color: '#b09760' }), wire: '#d9c9a2', rim: '#cbb98f', pane: '#c5d6c6', glow: '#f8cf8c', mirror: null },
  abyss: { top: () => W3D.mat.blackStone({ polish: 0.42, color: '#a9c2d6', repeat: [1.5, 1.5] }), base: { polish: 0.5, color: '#7f97ad' }, inlay: () => glowInlay('#58d2ff', 2.8), trim: () => W3D.mat.silver({ color: '#9fbccb', roughness: 0.25 }),
    well: '#c9f0ff', shell: { tint: '#bfdfee', roughness: 0.3, opacity: 0.44 }, pad: '#14303b', leather: '#1a2c3a', metal: () => W3D.mat.brushedMetal({ color: '#9fbccb' }), wire: '#bcd6e2', rim: '#a9c6d4', pane: '#a9d2e6', glow: '#f6d59a', mirror: null }
};
const furnOf = (scene) => FURN[scene] || FURN.ocean;
const skyOf = (scene, light) => (SKY[scene] || SKY.ocean)[light] || (SKY[scene] || SKY.ocean).night;
const lightOf = (scene, light) => (LIGHT[scene] || LIGHT.ocean)[light] || (LIGHT[scene] || LIGHT.ocean).night;

/* ───────────────────────── 疊在 2D 會議室上面需要的樣式（不動 roundtable.css） ───────────────────────── */
const CSS = `
.rt-3d { position: absolute; left: 0; right: 0; top: 0; height: 470px; z-index: 1; overflow: hidden; opacity: 0; transition: opacity .8s var(--rt-ease), filter .8s var(--rt-ease); contain: strict; }
.rt-3d canvas { cursor: grab; }
.rt-3d::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(10, 14, 22, .82) 0%, rgba(10, 14, 22, .5) 13%, rgba(10, 14, 22, .2) 24%, rgba(10, 14, 22, 0) 33%, rgba(10, 14, 22, 0) 74%, rgba(12, 16, 25, .8) 92%, var(--rt-background) 100%); }
.rt-room.d3 .rt-3d { opacity: 1; }
.rt-room.d3.v-table .rt-3d { transition: opacity .6s var(--rt-ease); filter: none; }
.rt-3d.lowfx { filter: none !important; }
.rt-room.d3 .rt-room-bg { opacity: 0; }
.rt-room.d3 .rt-table-svg, .rt-room.d3 .rt-glintwrap { display: none; }
.rt-room.d3 .rt-stage, .rt-room.d3 .rt-seats { pointer-events: none; }
.rt-room.d3 .rt-seat { pointer-events: auto; transition: none; }
.rt-room.d3 .rt-seat .chair, .rt-room.d3 .rt-seat .floor { opacity: 0 !important; }
.rt-room.d3 .rt-seat:not(.you) .halo, .rt-room.d3 .rt-seat:not(.you) .ring, .rt-room.d3 .rt-seat:not(.you) .rt-av { opacity: 0 !important; animation: none !important; box-shadow: none !important; }
.rt-room.d3 .rt-seat.you .halo, .rt-room.d3 .rt-seat.you .ring { opacity: 0 !important; animation: none !important; box-shadow: none !important; }
.rt-room.d3 .rt-seat.you .rt-av { opacity: 1 !important; background: radial-gradient(circle at 50% 34%, #26365a, #101829 62%, #080d18); color: #EEF2F8; font-family: var(--rt-serif); box-shadow: inset 0 0 0 1.5px rgba(203, 214, 228, .62), inset 0 2px 5px rgba(255, 255, 255, .12), 0 8px 18px -8px rgba(0, 0, 0, .9), 0 0 16px -4px rgba(140, 170, 220, .5); }
.rt-room.d3 .rt-sname.you { display: none; }
.rt-room.d3 .rt-seat.you .hand { top: -6px; }
.rt-room.d3 .rt-seat-in { transform: scale(var(--s)); filter: none !important; }
.rt-room.d3 .rt-seat.off, .rt-room.d3 .rt-sname.off { opacity: 0; pointer-events: none; }
.rt-room.d3 .rt-sname { transition: opacity .3s var(--rt-ease); }
.rt-room.d3 .rt-sname .nm { top: calc(var(--ar) * var(--s) + 4px); }
.rt-room.d3 .rt-sname .nm .t { padding: 0 2px; line-height: 18px; background: none; color: var(--rt-text-primary); letter-spacing: .08em; text-shadow: 0 1px 2px rgba(3, 5, 10, .95), 0 0 8px rgba(3, 5, 10, .9), 0 0 14px rgba(3, 5, 10, .7); }
.rt-room.d3 .rt-sname.speaking .nm .t { color: var(--rt-warm); }
/* 分頁（圓桌／聚焦／逐字…）壓在 3D 夜景的天際線上：沒選的字稍微亮一點，加一圈深色字影才讀得到 */
.rt-room.d3 .rt-vtabs button:not([aria-selected="true"]) { color: rgba(226, 232, 242, .8); }
.rt-room.d3 .rt-vtabs b { text-shadow: 0 1px 2px rgba(3, 5, 10, .95), 0 0 10px rgba(3, 5, 10, .85), 0 0 18px rgba(3, 5, 10, .6); }
/* 鏡頭切換鈕（roundtable-room.js 放的）：圓桌視圖才出現；點一下換下一種，名字展開一下再收起來 */
.rt-cam { position: absolute; right: 14px; z-index: 6; display: none; align-items: center; height: 34px; min-width: 34px; padding: 0 8px; border-radius: 17px; border: 1px solid rgba(203, 214, 228, .24); background: rgba(10, 14, 22, .58); color: #EEF2F8; font: 500 11.5px/1 var(--rt-sans); letter-spacing: .08em; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background .25s, border-color .25s; }
.rt-room.d3.v-table .rt-cam { display: inline-flex; }
.rt-cam:active { background: rgba(26, 34, 50, .78); }
.rt-cam:focus-visible { outline: 2px solid var(--rt-moon); outline-offset: 2px; }
.rt-cam svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
.rt-cam .rt-cam-l { max-width: 0; overflow: hidden; white-space: nowrap; opacity: 0; transition: max-width .38s var(--rt-ease), opacity .3s, margin .38s var(--rt-ease); }
.rt-cam.show .rt-cam-l { max-width: 190px; opacity: 1; margin: 0 2px 0 7px; }
.rt-room.d3.v-focus .rt-3d { opacity: .46; filter: blur(3px); }
.rt-room.d3.v-transcript .rt-3d, .rt-room.d3.v-atlas .rt-3d { opacity: .1; filter: blur(6px); }
.rt-room.d3.v-listen .rt-3d { opacity: .14; filter: blur(8px); }
.rt-room.d3.closing .rt-3d { opacity: .25; transition-duration: 1s; }
`;
function injectCSS() {
  if (document.getElementById('rt3d-css')) return;
  const s = document.createElement('style'); s.id = 'rt3d-css'; s.textContent = CSS; document.head.appendChild(s);
}

/* ───────────────────────── 座位 ───────────────────────── */
/** 與會者 n 位（不含使用者）的座位角度：主持人在正後方，其餘平均分在左右兩側；一對一時主持人與來賓在後方左右，和你排成三角形 */
function seatDegs(n) {
  if (n <= 0) return [];
  if (n === 1) return [-90];
  if (n === 2) return [-124, -56];
  const rest = n - 1, right = Math.ceil(rest / 2), left = rest - right, out = [-90];
  for (let i = 1; i <= right; i++) out.push(-90 + 180 * i / (right + 1));
  for (let i = left; i >= 1; i--) out.push(-90 - 180 * i / (left + 1));
  return out;
}
/** 桌子與座位圈的大小：六位以內用小一號的桌子（鏡頭可以靠近、頭像比較大） */
function sizing(members) {
  const k = members <= 6 ? 0.84 : 1;
  return { k, tableR: 1.45 * k, seatR: (members <= 6 ? 1.8 : 2.07), headY: 1.14, lensR: members <= 6 ? 0.235 : members <= 9 ? 0.245 : 0.222 };
}

/* ───────────────────────── 貼圖 ───────────────────────── */
function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    try { if (/^https?:/i.test(src) && new URL(src, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'; } catch (e) { /* 略過 */ }
    img.decoding = 'async'; img.onload = () => res(img); img.onerror = () => rej(new Error('頭像載入失敗')); img.src = src;
  });
}
/** 頭像貼圖：先畫圓桌風格的字標（深藍底、襯線首字），圖片載得到再換上。回傳 CanvasTexture（每個 mount 自己的，dispose 時一起釋放） */
const TONE = { ocean: ['#26365a', '#141d33', '#0a101e'], rain: ['#243a3c', '#14221f', '#0a1211'], abyss: ['#1d4763', '#0f2a40', '#081522'] };
function avatarTexture(url, name, you, scene) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S * 0.5, S * 0.36, S * 0.05, S * 0.5, S * 0.5, S * 0.72);
  const tn = TONE[scene] || TONE.ocean;
  if (you) { g.addColorStop(0, '#22304a'); g.addColorStop(1, '#0c111a'); } else { g.addColorStop(0, tn[0]); g.addColorStop(0.6, tn[1]); g.addColorStop(1, tn[2]); }
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const ch = Array.from(String(name || '?').trim() || '?')[0];
  x.fillStyle = you ? 'rgba(203,214,228,.82)' : 'rgba(241,240,237,.94)'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '500 ' + Math.round(S * 0.44) + 'px "Noto Serif TC", "Songti TC", "STSong", "Source Han Serif TC", "PMingLiU", serif';
  x.fillText(ch, S / 2, S / 2 + S * 0.025);
  // 玻璃感：邊緣一圈暗角、左上一道柔和的高光（頭像像是封在鏡片裡）
  const glaze = () => {
    const v = x.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.5);
    v.addColorStop(0, 'rgba(6,10,18,0)'); v.addColorStop(0.72, 'rgba(6,10,18,.1)'); v.addColorStop(1, 'rgba(6,10,18,.62)');
    x.fillStyle = v; x.fillRect(0, 0, S, S);
    x.save(); x.globalCompositeOperation = 'screen'; x.translate(S * 0.36, S * 0.25); x.rotate(-0.62); x.scale(1, 0.34);
    const hgl = x.createRadialGradient(0, 0, 0, 0, 0, S * 0.3);
    hgl.addColorStop(0, 'rgba(235,242,255,.3)'); hgl.addColorStop(1, 'rgba(235,242,255,0)');
    x.fillStyle = hgl; x.beginPath(); x.arc(0, 0, S * 0.3, 0, TAU); x.fill(); x.restore();
  };
  glaze();
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  if (url) loadImage(url).then((img) => {
    const t = document.createElement('canvas'); t.width = t.height = S;
    const tx = t.getContext('2d'), w = img.naturalWidth || S, h = img.naturalHeight || S, k = Math.max(S / w, S / h);
    tx.drawImage(img, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
    tx.getImageData(0, 0, 1, 1);               // 跨網域不給讀的圖會在這裡丟例外 → 維持字標
    x.clearRect(0, 0, S, S); x.drawImage(t, 0, 0); glaze(); tex.needsUpdate = true;
  }).catch(() => { /* 維持字標 */ });
  return tex;
}
/** 遠方的城市：一長條剪影＋亮著的窗。RGB＝燈光、A＝建築的剪影 */
function cityTexture() {
  const W0 = W3D.Q.tier === 'low' ? 2048 : 4096, K = W0 / 4096;
  return W3D.assets.canvasTex('rt3d-city2-' + W0, W0, 128, (x, W, H) => {
    const r = U.rng(20261), base = H - 4;
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#000'; x.fillRect(0, base, W, 4);
    let px = 0;
    const lights = [];
    while (px < W) {
      // 中間一叢最高，兩側慢慢矮下去；偶爾一棟細高的塔
      const u = px / W, mid = Math.exp(-Math.pow((u - 0.52) / 0.16, 2)) + 0.45 * Math.exp(-Math.pow((u - 0.2) / 0.07, 2)) + 0.35 * Math.exp(-Math.pow((u - 0.84) / 0.06, 2)), tall = r() < 0.12;
      const bw = (7 + r() * 20) * K, bh = 6 + r() * (12 + 64 * mid) * (tall ? 1.3 : 0.75) + (tall ? 20 * mid : 0);
      x.fillStyle = '#000'; x.fillRect(px, base - bh, bw, bh);
      if (tall && r() < 0.6) { x.fillRect(px + bw * 0.45, base - bh - 6 - r() * 9, Math.max(1, bw * 0.1), 16); lights.push([px + bw * 0.47, base - bh - 8, 1]); }
      if (r() < 0.3) x.fillRect(px + 1.5 * K, base - bh - 2.5, bw - 3 * K, 2.5);
      const lit = 0.2 + r() * 0.42;
      for (let wy = base - bh + 2.5; wy < base - 3; wy += 3.4) for (let wx = px + 1.6 * K; wx < px + bw - 2 * K; wx += 2.9 * K) if (r() < lit) lights.push([wx, wy, 0]);
      px += bw + (r() < 0.16 ? r() * 5 * K : 0);
    }
    lights.forEach((l) => {
      if (l[2]) { x.fillStyle = 'rgba(255,120,110,.9)'; x.fillRect(l[0], l[1], 1.6 * K, 1.6); return; }
      const warm = r();
      x.fillStyle = warm < 0.8 ? 'rgba(255,214,150,' + (0.5 + r() * 0.5).toFixed(2) + ')' : warm < 0.9 ? 'rgba(190,214,245,' + (0.35 + r() * 0.5).toFixed(2) + ')' : 'rgba(255,236,196,1)';
      x.fillRect(l[0], l[1], 1.35 * K, 1.5);
    });
  }, { repeat: false });
}

/* ───────────────────────── 窗外：天空、海、城市、雨 ───────────────────────── */
const SKY_GLSL = `
  uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uLow; uniform vec3 uGlow; uniform vec3 uGlowDir; uniform float uGlowK;
  vec3 rtSky( vec3 d ) {
    float y = d.y;
    vec3 c = y > 0.0 ? mix( uHor, uTop, pow( y, 0.5 ) ) : mix( uHor, uLow, pow( min( - y * 3.0, 1.0 ), 0.6 ) );
    float az = max( 0.0, dot( normalize( d.xz + vec2( 1e-5 ) ), normalize( uGlowDir.xz ) ) );
    c += uGlow * uGlowK * exp( - abs( y ) * 7.0 ) * ( 0.22 + 0.78 * az * az );
    return c;
  }`;
function makeSky() {
  const u = {
    uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uLow: { value: new T.Color() }, uGlow: { value: new T.Color() },
    uGlowDir: { value: new T.Vector3(0.25, 0, -1).normalize() }, uGlowK: { value: 0.5 },
    uMoonDir: { value: new T.Vector3(0.2245, 0.034, -0.9727).normalize() }, uMoonCol: { value: new T.Color('#efece2') }, uMoonK: { value: 1 }, uStars: { value: 1 }, uTime: W3D.time
  };
  const mat = new T.ShaderMaterial({
    uniforms: u, side: T.BackSide, depthTest: false, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: SKY_GLSL + `
      uniform vec3 uMoonDir; uniform vec3 uMoonCol; uniform float uMoonK; uniform float uStars; uniform float uTime; varying vec3 vDir;
      float rtH13( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
      void main(){
        vec3 d = normalize( vDir );
        vec3 c = rtSky( d );
        float m = max( 0.0, dot( d, normalize( uMoonDir ) ) );
        c += uGlow * ( pow( m, 60.0 ) * 0.5 + pow( m, 420.0 ) * 1.3 ) * uMoonK;
        c = mix( c, uMoonCol, smoothstep( 0.99974, 0.9998, m ) * min( 1.0, uMoonK * 1.4 ) );
        if ( uStars > 0.001 && d.y > 0.0 ) {
          vec3 p = d * 260.0, ip = floor( p ), fp = fract( p ) - 0.5; float h = rtH13( ip );
          float s = step( 0.955, h ) * smoothstep( 0.34, 0.03, length( fp ) ) * ( 0.6 + 0.4 * sin( uTime * ( 0.5 + h * 2.0 ) + h * 60.0 ) );
          c += vec3( 0.85, 0.9, 1.0 ) * s * uStars * smoothstep( 0.02, 0.22, d.y ) * ( 0.35 + h * 0.8 );
        }
        gl_FragColor = vec4( c, 1.0 );
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.Mesh(new T.SphereGeometry(1, 40, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -1000; mesh.userData.noPick = true; mesh.name = 'rt3d:sky';
  return { mesh, u };
}
const CITY = { r: 170, h: 12.5, t0: Math.PI - 78 * D2R, len: 156 * D2R };
function makeCity(skyU) {
  const tex = cityTexture();
  const u = { tCity: { value: tex }, uCityCol: { value: new T.Color() }, uCityK: { value: 1 }, uHor: skyU.uHor, uHaze: { value: 0.22 } };
  const mat = new T.ShaderMaterial({
    uniforms: u, side: T.BackSide, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D tCity; uniform vec3 uCityCol; uniform vec3 uHor; uniform float uCityK; uniform float uHaze; varying vec2 vUv;
      void main(){ vec4 t = texture2D( tCity, vUv ); vec3 c = mix( uCityCol, uHor, uHaze ) + t.rgb * uCityK * 2.1; gl_FragColor = vec4( c, t.a );
        #include <colorspace_fragment>
      }`
  });
  const geo = new T.CylinderGeometry(CITY.r, CITY.r, CITY.h, 96, 1, true, CITY.t0, CITY.len); geo.translate(0, CITY.h / 2 - 0.4, 0);
  const mesh = new T.Mesh(geo, mat); mesh.renderOrder = -900; mesh.userData.noPick = true; mesh.name = 'rt3d:city';
  return { mesh, u };
}
function makeSea(skyU, cityU, y) {
  const u = Object.assign({ uSea: { value: new T.Color() }, uTime: W3D.time, uCalm: { value: 1 }, uRain: { value: 0 }, uCityR: { value: CITY.r }, uCityH: { value: CITY.h }, uCityT: { value: new T.Vector2(CITY.t0, CITY.len) }, uMoonDir: skyU.uMoonDir, uMoonK: skyU.uMoonK },
    { uTop: skyU.uTop, uHor: skyU.uHor, uLow: skyU.uLow, uGlow: skyU.uGlow, uGlowDir: skyU.uGlowDir, uGlowK: skyU.uGlowK }, cityU);
  const mat = new T.ShaderMaterial({
    uniforms: u, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: SKY_GLSL + `
      uniform vec3 uSea; uniform float uTime; uniform float uCalm; uniform float uRain; uniform float uCityR; uniform float uCityH; uniform vec2 uCityT;
      uniform vec3 uMoonDir; uniform float uMoonK; uniform sampler2D tCity; uniform vec3 uCityCol; uniform float uCityK; uniform float uHaze;
      varying vec3 vW;
      float rtN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        float a = fract( sin( dot( i, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ), b = fract( sin( dot( i + vec2( 1.0, 0.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
        float c = fract( sin( dot( i + vec2( 0.0, 1.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 ), d = fract( sin( dot( i + vec2( 1.0, 1.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
        return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ); }
      void main(){
        vec3 V = normalize( cameraPosition - vW );
        float dist = length( cameraPosition - vW ), t = uTime * 0.22;
        vec2 p = vW.xz;
        // 很平靜的海：兩層慢慢移動的細波，遠處更平
        float e = 0.35;
        float h0 = rtN( p * 0.55 + vec2( t, t * 0.6 ) ) + 0.5 * rtN( p * 1.7 - vec2( t * 1.3, t ) );
        float hx = rtN( ( p + vec2( e, 0.0 ) ) * 0.55 + vec2( t, t * 0.6 ) ) + 0.5 * rtN( ( p + vec2( e, 0.0 ) ) * 1.7 - vec2( t * 1.3, t ) );
        float hz = rtN( ( p + vec2( 0.0, e ) ) * 0.55 + vec2( t, t * 0.6 ) ) + 0.5 * rtN( ( p + vec2( 0.0, e ) ) * 1.7 - vec2( t * 1.3, t ) );
        float amp = ( 0.016 + 0.05 * uRain ) * uCalm / ( 1.0 + dist * 0.02 );
        vec3 N = normalize( vec3( ( h0 - hx ) * amp / e, 1.0, ( h0 - hz ) * amp / e ) );
        vec3 R = reflect( - V, N ); R.y = abs( R.y ) + 1e-4; R = normalize( R );
        vec3 c = rtSky( R );
        float m = max( 0.0, dot( R, normalize( uMoonDir ) ) );
        c += uGlow * ( pow( m, 520.0 ) * 2.4 + pow( m, 60.0 ) * 0.1 ) * uMoonK;
        // 倒映遠方的城市：反射線打到半徑 uCityR 的圓柱上
        float a = dot( R.xz, R.xz ), b = dot( vW.xz, R.xz ), k = dot( vW.xz, vW.xz ) - uCityR * uCityR;
        float tt = ( - b + sqrt( max( 0.0, b * b - a * k ) ) ) / max( a, 1e-5 );
        vec3 hit = vW + R * tt;
        float th = atan( hit.x, hit.z ); if ( th < 0.0 ) th += 6.2831853;
        vec2 cuv = vec2( ( th - uCityT.x ) / uCityT.y, ( hit.y + 0.4 ) / uCityH );
        if ( cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 && cuv.y < 1.0 ) { vec4 ct = texture2D( tCity, cuv ); c = mix( c, mix( uCityCol, uHor, uHaze ), ct.a * 0.9 ); c += ct.rgb * uCityK * 1.9; }
        // 燈火的倒影被細波拉長：同一欄往下多取幾次（越遠離燈本身越淡）
        if ( cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 ) {
          float wob = ( h0 - 0.75 ) * 0.0016;
          vec3 st = texture2D( tCity, vec2( cuv.x + wob, min( cuv.y * 0.62, 0.98 ) ) ).rgb * 0.5 + texture2D( tCity, vec2( cuv.x - wob, min( cuv.y * 0.38, 0.98 ) ) ).rgb * 0.34
                  + texture2D( tCity, vec2( cuv.x + wob * 2.0, min( cuv.y * 0.22, 0.98 ) ) ).rgb * 0.24 + texture2D( tCity, vec2( cuv.x, min( cuv.y * 0.12, 0.98 ) ) ).rgb * 0.16;
          c += st * uCityK * 1.5 * smoothstep( 6.0, 0.4, cuv.y );
        }
        float F = 0.03 + 0.97 * pow( 1.0 - clamp( dot( V, N ), 0.0, 1.0 ), 4.0 );
        vec3 col = mix( uSea, c, clamp( F * 0.92 + 0.05, 0.0, 1.0 ) );
        gl_FragColor = vec4( col, 1.0 );
        #include <colorspace_fragment>
      }`
  });
  const geo = new T.RingGeometry(5.4, 420, 72, 10); geo.rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(geo, mat); mesh.position.y = y == null ? -0.4 : y; mesh.renderOrder = -800; mesh.userData.noPick = true; mesh.name = 'rt3d:sea';
  return { mesh, u };
}
/** 雨：一圈往下落的細線（頂點著色器算位置，一個 draw call） */
function makeRain(count, r0, r1, height, color) {
  const n = Math.max(40, Math.round(count * W3D.Q.density)), r = U.rng(4711);
  const P = new Float32Array(n * 6), S = new Float32Array(n * 2), E = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = r0 + (r1 - r0) * Math.sqrt(r()), x = Math.cos(a) * d, z = Math.sin(a) * d, y = r() * height, ph = r();
    P.set([x, y, z, x, y, z], i * 6); S.set([ph, ph], i * 2); E.set([0, 1], i * 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aS', new T.BufferAttribute(S, 1)); g.setAttribute('aE', new T.BufferAttribute(E, 1));
  const u = { uTime: W3D.time, uH: { value: height }, uK: { value: 0 }, uColor: { value: new T.Color(color || '#b9cbe0') }, uLen: { value: 0.5 } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending,
    vertexShader: `attribute float aS; attribute float aE; uniform float uTime; uniform float uH; uniform float uLen; varying float vA;
      void main(){ vec3 p = position; float sp = 7.5 + aS * 4.0; p.y = mod( p.y - uTime * sp, uH ); p.y += aE * uLen * ( 0.7 + aS * 0.6 ); p.x += aE * 0.03;
        vA = ( 1.0 - aE ) * 0.9 + 0.1; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); vA *= smoothstep( 60.0, 12.0, - mv.z ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uK; varying float vA; void main(){ gl_FragColor = vec4( uColor * uK * vA, 1.0 );
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.LineSegments(g, m); mesh.frustumCulled = false; mesh.userData.noPick = true; mesh.userData.noReflect = true; mesh.renderOrder = -700; mesh.name = 'rt3d:rain';
  return { mesh, u };
}

/* ───────────────────────── 模型 ───────────────────────── */
const FILES = { table: 'table.glb', chair: 'chair.glb', ocean: 'hall-ocean.glb', rain: 'hall-rain.glb', abyss: 'hall-abyss.glb' };
const raw = new Map();                                              // 檔名 → Promise<Object3D>（未上材質的複製體）
function loadModel(key) { return W3D.assets.model(DIR + FILES[key]); }
function preload(scene) { ['table', 'chair', scene || 'ocean'].forEach((k) => { if (!raw.has(k)) raw.set(k, loadModel(k).catch(() => null)); }); }
/** 把模型裡標了 inst_n（等距排在一段弧上）或 inst_list（'角度:縮放:自轉,…'）的「單元」換成 InstancedMesh */
function expandInstances(root) {
  const units = [];
  root.traverse((o) => { const e = o.userData && o.userData.extras; if (e && (e.inst_n || e.inst_list)) units.push(o); });
  units.forEach((unit) => {
    const e = unit.userData.extras, tf = [];
    if (e.inst_list) String(e.inst_list).split(',').forEach((s) => { const a = s.split(':').map(Number); if (isFinite(a[0])) tf.push({ pos: [0, 0, 0], rot: [0, a[0] * D2R, 0], scale: a[1] || 1, spin: (a[2] || 0) * D2R }); });
    else for (let i = 0; i < e.inst_n; i++) tf.push({ pos: [0, 0, 0], rot: [0, (e.inst_from + (e.inst_to - e.inst_from) * (e.inst_n > 1 ? i / (e.inst_n - 1) : 0)) * D2R, 0], scale: 1 });
    const parts = []; unit.traverse((m) => { if (m.isMesh) parts.push(m); });
    const g = new T.Group(); g.name = unit.name + ':inst';
    parts.forEach((m) => {
      const im = W3D.geo.scatter(m.geometry, m.material, tf, { castShadow: e.cast !== 0 && m.castShadow, receiveShadow: true });
      im.name = m.name + ':inst'; im.frustumCulled = false; g.add(im);
    });
    unit.parent.add(g); unit.parent.remove(unit);
  });
  return root;
}
const byName = (root, name) => { let hit = null; root.traverse((o) => { if (!hit && o.name === name) hit = o; }); return hit; };

/* ───────────────────────── 場景：靜海議事廳 ───────────────────────── */
function buildOcean(ctx) {
  const g = new T.Group(); g.name = 'rt3d:ocean';
  const sky = makeSky(), city = makeCity(sky.u), sea = makeSea(sky.u, city.u, -0.42);
  g.add(sky.mesh, city.mesh, sea.mesh);
  const rain = makeRain(900, 7, 34, 16, '#b9cbe0'); g.add(rain.mesh);
  let floor = null, hall = null, mirrorK = 0.46;
  const ready = loadModel('ocean').then((m) => {
    if (ctx.dead()) { W3D.disposeTree(m); return; }
    hall = m;
    W3D.assets.applyMaterials(m, {
      blackStone_floor: { polish: 0.95, color: '#5d6878' }, blackStone_sill: { polish: 0.6, color: '#5b6577' },
      silver_inlay: { color: '#aeb9c9', roughness: 0.32 }, silver_edge: { color: '#8d9aae', roughness: 0.34 }, silver_ring: { color: '#c9d2df' },
      iron_mullion: { color: '#141a25', roughness: 0.5 }, iron_wire: { color: '#222a38' },
      plaster_ceiling: { color: '#141b27', normal: 0.4 }, plaster_wall: { color: '#192231', normal: 0.4 },
      emissive_ring: (old) => { const mm = new T.MeshBasicMaterial({ color: new T.Color('#ffe2b4').multiplyScalar(2.4) }); mm.name = old.name; return mm; }
    });
    expandInstances(m);
    const f = byName(m, 'floor');
    if (f) f.visible = false;
    floor = W3D.fx.mirrorFloor(13.2, { shape: 'circle', color: '#39424f', polish: 0.94, strength: mirrorK, blur: 0.5, repeat: [3, 3] });
    floor.position.y = -0.001; g.add(floor);
    ['ceiling', 'head_beam'].forEach((n) => { const o = byName(m, n); if (o) o.traverse((x) => { x.castShadow = false; }); });
    // 懸在桌子上方的光環：從預設的鏡頭看會剛好圈住頁面上方的標題，所以只留它的光（模型裡還在，之後要用可以打開）
    // 懸在桌子上方的光環：只留發光的那一圈（吊架與鋼索從這個鏡頭看會壓到上方的標題）
    ['ring_carrier', 'ring_wires'].forEach((n) => { const o = byName(m, n); if (o) o.visible = false; });
    { const rl = byName(m, 'ring_light'); if (rl) rl.position.y -= 0.95; }
    // 兩側的落地燈：暖色的光點和地板上的倒影，是整個畫面裡和冷色調對比的重點
    [-1, 1].forEach((sgn) => {
      const L0 = new T.Group(); L0.position.set(sgn * 3.05, 0, -3.7);
      const core = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.46, 16), new T.MeshBasicMaterial({ color: new T.Color('#ffc27a').multiplyScalar(2.3) })); core.position.y = 0.33; core.userData.noPick = true;
      const capG = new T.CylinderGeometry(0.105, 0.105, 0.035, 16), capM = new T.MeshStandardMaterial({ color: '#1a1f29', metalness: 0.8, roughness: 0.35 });
      const c1 = new T.Mesh(capG, capM), c2 = new T.Mesh(capG, capM); c1.position.y = 0.08; c2.position.y = 0.58;
      const halo = W3D.fx.halo('#ffc27a', 1.25, 0.34); halo.position.y = 0.34;
      const pl = W3D.light.point({ pos: [0, 0.5, 0], color: '#ffc27a', intensity: 5, distance: 6 });
      L0.add(core, c1, c2, halo, pl); g.add(L0);
    });                  // 放低：從預設鏡頭看剛好是分頁列下面那一道弧光，不會圈住標題
    g.add(m);
  });
  return {
    group: g, ready, lampPos: [0, 3.4, 0],
    apply(look, L, ms, weather) {
      const set = (u, v) => A.tween(u.value, v, ms);
      set(sky.u.uTop, look.top); set(sky.u.uHor, look.hor); set(sky.u.uLow, look.low); set(sky.u.uGlow, look.glow);
      A.tween(sky.u.uGlowK, { value: L.glowK }, ms); A.tween(sky.u.uMoonK, { value: L.moon }, ms); A.tween(sky.u.uStars, { value: weather === 'rain' ? L.stars * 0.15 : L.stars }, ms);
      set(city.u.uCityCol, look.city); A.tween(city.u.uCityK, { value: look.win }, ms); set(sea.u.uSea, look.sea);
      A.tween(city.u.uHaze, { value: weather === 'rain' ? 0.5 : 0.22 }, ms);
      A.tween(rain.u.uK, { value: weather === 'rain' ? 0.34 : 0 }, ms); A.tween(sea.u.uRain, { value: weather === 'rain' ? 1 : 0 }, ms);
      if (floor && floor.setMirror) floor.setMirror({ strength: L.mirror == null ? 0.46 : L.mirror });
      mirrorK = L.mirror == null ? 0.46 : L.mirror;
      rain.mesh.visible = true;
    },
    calm(v) { sea.u.uCalm.value = v ? 0.6 : 1; }
  };
}
/* ───────────────────────── 場景：雨日溫室 ───────────────────────── */
/** 窗外的樹影：R＝近處的樹叢、G＝遠一層的樹線（顏色在著色器裡跟著天色） */
function gardenTexture() {
  return W3D.assets.canvasTex('rt3d-garden2', 2048, 256, (x, W, H) => {
    const r = U.rng(3107);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    const blob = (cx, cy, rad, col) => { const g = x.createRadialGradient(cx, cy, rad * 0.35, cx, cy, rad); g.addColorStop(0, col); g.addColorStop(0.7, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, TAU); x.fill(); };
    // 樹冠＝很多小葉團疊起來，邊緣才會是碎的
    const canopy = (cx, cy, w, h, col, n) => { for (let k = 0; k < n; k++) { const a = r() * TAU, d = Math.pow(r(), 0.6); blob(cx + Math.cos(a) * d * w, cy + Math.sin(a) * d * h, 5 + r() * 10 * (1.2 - d * 0.5), col); } };
    // 遠一層：連綿的樹線
    let top = 96;
    for (let px = -10; px < W + 10; px += 9) { top = Math.max(60, Math.min(128, top + (r() - 0.5) * 22)); canopy(px, H - top, 14, 12, 'rgb(0,255,0)', 5); x.fillStyle = 'rgb(0,255,0)'; x.fillRect(px - 6, H - top + 4, 14, top); }
    // 近一層：一棵一棵的樹，有高有矮，中間留空隙
    for (let px = -20; px < W + 20; px += 54 + r() * 120) {
      const h = 120 + r() * 100, w0 = 30 + r() * 34, lean = (r() - 0.5) * 18;
      x.strokeStyle = 'rgb(255,0,0)'; x.lineWidth = 3 + r() * 3; x.beginPath(); x.moveTo(px, H); x.quadraticCurveTo(px + lean * 0.4, H - h * 0.4, px + lean, H - h * 0.62); x.stroke();
      for (let b = 0; b < 3; b++) { const bx = px + lean + (r() - 0.5) * w0, by = H - h * (0.55 + r() * 0.25); x.lineWidth = 1.5; x.beginPath(); x.moveTo(px + lean * 0.7, H - h * 0.5); x.lineTo(bx, by); x.stroke(); }
      canopy(px + lean, H - h * 0.78, w0, h * 0.24, 'rgb(255,0,0)', 46);
    }
    x.fillStyle = 'rgb(255,255,0)'; x.fillRect(0, H - 12, W, 12);
    // 庭院裡的燈：藍色通道，著色器裡畫成暖色的散景光點
    for (let k = 0; k < 90; k++) { const cx = r() * W, cy = H - 14 - Math.pow(r(), 1.6) * 120, rad = 2.5 + r() * 5.5, gg = x.createRadialGradient(cx, cy, 0, cx, cy, rad), a = 0.35 + r() * 0.65; gg.addColorStop(0, 'rgba(0,0,255,' + a.toFixed(2) + ')'); gg.addColorStop(0.5, 'rgba(0,0,255,' + (a * 0.6).toFixed(2) + ')'); gg.addColorStop(1, 'rgba(0,0,255,0)'); x.fillStyle = gg; x.beginPath(); x.arc(cx, cy, rad, 0, TAU); x.fill(); }
    x.globalCompositeOperation = 'source-over';
  }, { repeat: false });
}
/** 玻璃上的雨：每一格一顆慢慢往下滑的水珠，後面拖一道水痕；只畫高光（加法混合），便宜 */
function rainGlassMaterial(tint) {
  return new T.ShaderMaterial({
    uniforms: { uTime: W3D.time, uTint: { value: new T.Color(tint || '#cfe0da') }, uK: { value: 1 }, uSheen: { value: 0.05 } },
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vec4 p = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; vN = normalize( normalMatrix * mat3( instanceMatrix ) * normal );
        #else
          vN = normalize( normalMatrix * normal );
        #endif
        vec4 mv = modelViewMatrix * p; vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uTint; uniform float uK; uniform float uSheen; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float rgH( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
      float rgLayer( vec2 uv, float t, vec2 cells ) {
        vec2 g = uv * cells; float col = floor( g.x );
        g.y += rgH( vec2( col, 7.0 ) ) * 9.0 + t * ( 0.1 + 0.26 * rgH( vec2( col, 3.0 ) ) );
        vec2 id = floor( g ), f = fract( g ) - 0.5; float n = rgH( id );
        if ( n < 0.6 ) return 0.0;
        float x = ( n - 0.8 ) * 1.6, y = 0.28 * sin( t * 0.8 + n * 6.28 + sin( t * 0.37 + n * 20.0 ) );
        vec2 d = ( f - vec2( x, y ) ) * vec2( 1.0, cells.x / cells.y );
        float drop = smoothstep( 0.2, 0.07, length( d ) );
        float trail = smoothstep( 0.07, 0.0, abs( f.x - x ) ) * smoothstep( y, y + 0.02, f.y ) * smoothstep( 0.5, y, f.y ) * 0.35;
        return drop + trail;
      }
      void main(){
        float t = uTime;
        float d = rgLayer( vUv, t, vec2( 22.0, 5.0 ) ) + 0.55 * rgLayer( vUv * 1.6 + 3.1, t * 1.25, vec2( 22.0, 5.5 ) ) + 0.3 * rgLayer( vUv * 2.7 + 7.7, t * 0.8, vec2( 22.0, 7.0 ) );
        float fr = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 2.5 );
        vec3 c = uTint * ( d * 0.085 * uK + fr * uSheen + 0.008 );
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
function buildRain(ctx) {
  const g = new T.Group(); g.name = 'rt3d:rain';
  const sky = makeSky(); sky.u.uMoonK.value = 0; sky.u.uStars.value = 0; sky.u.uGlowDir.value.set(0, 0, -1);
  g.add(sky.mesh);
  // 窗外：一圈樹影、濕濕的地面、雨
  const gu = { tG: { value: gardenTexture() }, uNear: { value: new T.Color() }, uFar: { value: new T.Color() } };
  const garden = new T.Mesh(new T.CylinderGeometry(15, 15, 8.5, 64, 1, true), new T.ShaderMaterial({
    uniforms: gu, side: T.BackSide, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2( uv.x * 3.0, uv.y ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D tG; uniform vec3 uNear; uniform vec3 uFar; varying vec2 vUv;
      void main(){ vec4 t = texture2D( tG, vUv ); vec3 c = mix( uFar, uNear, t.r ) + vec3( 1.0, 0.66, 0.3 ) * t.b * 1.5; gl_FragColor = vec4( c, max( max( t.r, t.g * 0.86 ), t.b ) );
        #include <colorspace_fragment>
      }`
  }));
  gu.tG.value.wrapS = T.RepeatWrapping;
  garden.position.y = 8.5 / 2 - 0.3; garden.renderOrder = -900; garden.userData.noPick = true; g.add(garden);
  const ground = new T.Mesh(new T.RingGeometry(5.5, 16, 48, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x0b1110 })); ground.position.y = -0.05; ground.userData.noPick = true; g.add(ground);
  const rain = makeRain(1500, 6.1, 15, 12, '#c7d6d0'); rain.u.uLen.value = 0.55; g.add(rain.mesh);
  const glass = rainGlassMaterial('#d5e4de');
  const lampHalo = W3D.fx.halo('#ffd9a0', 1.5, 0.3); lampHalo.position.set(0, 2.06, 0); g.add(lampHalo);
  // 吊燈往下的光錐：桌子上方那一柱暖光
  const cone = W3D.fx.lightShaft({ length: 1.25, radius: 0.7, top: 0.14, color: '#ffd29a', intensity: 0.3 }); cone.position.set(0, 2.0, 0); cone.userData.noReflect = true; g.add(cone);
  const pool = W3D.fx.halo('#ffcf8f', 5.2, 0.1); pool.position.set(0, 1.5, 0); pool.userData.noReflect = true; g.add(pool);
  let floor = null;
  const ready = loadModel('rain').then((m) => {
    if (ctx.dead()) { W3D.disposeTree(m); return; }
    const basic = (hex, k) => (old) => { const mm = new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k) }); mm.name = old.name; return mm; };
    W3D.assets.applyMaterials(m, {
      blackStone_floor: { polish: 0.8, color: '#55615c' }, plaster_plinth: { color: '#161f1c', normal: 0.5 },
      plastic_frame: (old) => { const mm = new T.MeshStandardMaterial({ color: '#8a7040', metalness: 1, roughness: 0.4 }); mm.name = old.name; mm.userData.w3dKeep = true; return mm; }, clearGlass_pane: () => glass,
      brass_lamp: { color: '#6f5633', polish: 0.45 }, emissive_bulb: basic('#ffe2b0', 3.2), emissive_shade: basic('#f6d9a6', 1.25), iron_cord: { color: '#1a211f' },
      ceramic_pot: { color: '#2b3634' },
      leaf_dark: (old) => { old.roughness = 0.5; old.envMapIntensity = 0.7; return old; }, leaf_mid: (old) => { old.roughness = 0.44; old.envMapIntensity = 0.8; return old; }, leaf_stem: (old) => old
    });
    expandInstances(m);
    m.traverse((o) => { if (o.material === glass) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 3; o.userData.noReflect = true; } });
    const lamp = byName(m, 'lamp'); if (lamp) lamp.traverse((o) => { o.castShadow = false; });
    const f = byName(m, 'floor');
    if (f && W3D.Q.reflect) {
      f.visible = false;
      floor = W3D.fx.mirrorFloor(12, { shape: 'circle', color: '#39423f', polish: 0.9, strength: 0.6, blur: 0.4, repeat: [3, 3] }); floor.position.y = -0.001; g.add(floor);
    }
    g.add(m);
  });
  return {
    group: g, ready, lampPos: [0, 1.93, 0], keyPos: [1.5, 9, -5],
    apply(look, L, ms) {
      const set = (u, v) => A.tween(u.value, v, ms);
      set(sky.u.uTop, look.top); set(sky.u.uHor, look.hor); set(sky.u.uLow, look.low); set(sky.u.uGlow, look.glow);
      A.tween(sky.u.uGlowK, { value: L.glowK }, ms);
      set(gu.uNear, new T.Color(look.low).multiplyScalar(0.55)); set(gu.uFar, new T.Color(look.low).lerp(new T.Color(look.hor), 0.42));
      A.tween(rain.u.uK, { value: 0.2 }, ms);
      A.tween(lampHalo.material, { opacity: 0.12 + L.lamp[1] * 0.014 }, ms); A.tween(pool.material, { opacity: L.lamp[1] * 0.006 }, ms);
    },
    calm(v) { glass.uniforms.uK.value = v ? 0.6 : 1; }
  };
}
/* ───────────────────────── 場景：深海觀測室 ───────────────────────── */
function buildAbyss(ctx) {
  const g = new T.Group(); g.name = 'rt3d:abyss';
  const sky = makeSky(); sky.u.uMoonK.value = 0; sky.u.uStars.value = 0; sky.u.uGlowDir.value.set(0, 0, -1);
  g.add(sky.mesh);
  // 海床、從海面透下來的光柱、漂浮的微粒
  const bedMat = new T.MeshBasicMaterial({ color: 0x040a12 });
  const bed = new T.Mesh(new T.RingGeometry(5.6, 90, 48, 1).rotateX(-Math.PI / 2), bedMat); bed.position.y = -0.45; bed.userData.noPick = true; g.add(bed);
  const shafts = [];
  [[-7, -13, 0.16], [3.5, -15, -0.1], [10, -9, -0.22], [-13, -6, 0.26], [0.5, -22, 0.04], [15, -17, -0.16]].forEach((p, i) => {
    const sh = W3D.fx.lightShaft({ length: 19, radius: 2.6 + (i % 3) * 0.7, top: 0.7, color: '#9fdcff', intensity: 0.16, speed: 0.6 });
    sh.position.set(p[0], 17, p[1]); sh.rotation.z = p[2]; sh.rotation.x = 0.06 * (i % 2 ? 1 : -1); g.add(sh); shafts.push(sh);
  });
  const snow = W3D.fx.dust(420, [44, 12, 44], { color: '#bfe6ff', size: 0.05, opacity: 0.4, speed: 0.5, seed: 97 }); snow.position.y = 5; g.add(snow);
  // 水波的光：一盞從穹頂往下照的聚光燈，燈光本身帶著會游動的焦散紋（真的投在桌面、地面與椅子上）
  const caus = W3D.light.spot({ pos: [0.5, 7.2, -0.6], target: [0, 0, 0], color: '#a8dcff', intensity: 60, angle: 0.56, penumbra: 0.6, distance: 16, decay: 1.1, shadowSize: 1024, soft: 5 });
  const cz = W3D.fx.caustics(caus, { color: '#ffffff', scale: 6.5, speed: 0.42, intensity: 0.95, chroma: 0.03, size: W3D.Q.tier === 'high' ? 512 : 256 });
  g.add(caus, caus.target);
  g.userData.dispose = () => { try { cz.dispose(); } catch (e) { /* 略過 */ } };
  const cFloor = W3D.fx.caustics([13, 13], { color: '#6fb8e6', scale: 7, speed: 0.34, intensity: 0.12, chroma: 0.02 }); cFloor.position.y = 0.006; g.add(cFloor);
  // 穹頂玻璃：只畫邊緣的一點反光
  const glass = new T.ShaderMaterial({
    uniforms: { uTint: { value: new T.Color('#9fd4f0') }, uK: { value: 0.22 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize( normalMatrix * normal ); vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uTint; uniform float uK; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 3.2 ); gl_FragColor = vec4( uTint * ( f * uK + 0.006 ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  let school = null, kelpMat = null;
  const fishN = Math.max(10, Math.round(34 * W3D.Q.density)), fd = new T.Object3D(), fr = U.rng(606);
  const fishP = Array.from({ length: fishN }, (_, i) => ({ r: 7.6 + fr() * 5, h: 2.0 + fr() * 3.6, a: fr() * 0.8 + (i % 2 ? 0.4 : 2.2), w: (0.05 + fr() * 0.03) * (i % 2 ? 1 : -0.8), s: 1.4 + fr() * 1.5, ph: fr() * TAU }));
  const ready = loadModel('abyss').then((m) => {
    if (ctx.dead()) { W3D.disposeTree(m); return; }
    const basic = (hex, k) => (old) => { const mm = new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k) }); mm.name = old.name; return mm; };
    W3D.assets.applyMaterials(m, {
      concrete_floor: { color: '#3d5266', repeat: [2.2, 2.2], normal: 0.5, roughness: 0.62 }, emissive_floor: basic('#a9e2ff', 2.1), emissive_dot: basic('#ffc98a', 2.4),
      iron_rib: { color: '#243445', roughness: 0.48 }, iron_hull: { color: '#18242f', roughness: 0.56 }, copper_trim: { color: '#9a6a4e', roughness: 0.32 },
      clearGlass_dome: () => glass,
      rock_dark: (old) => { old.color.set('#1b3145'); old.roughness = 0.95; old.metalness = 0; return old; },
      leaf_kelp: (old) => {
        old.color.set('#2a6f66'); old.roughness = 0.6; old.side = T.DoubleSide; old.emissive = new T.Color('#0b2b2a'); kelpMat = old;
        old.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = W3D.time;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
            #ifdef USE_INSTANCING
              float kH = position.y / 3.6, kP = instanceMatrix[3].x * 1.3 + instanceMatrix[3].z * 0.7;
              transformed.x += sin( uTime * 0.6 + kP + position.y * 0.9 ) * 0.42 * kH * kH;
              transformed.z += cos( uTime * 0.45 + kP * 0.8 + position.y * 0.7 ) * 0.3 * kH * kH;
            #endif`);
        };
        old.customProgramCacheKey = () => 'rt3d-kelp';
        return old;
      },
      fish_body: (old) => { old.color.set('#9cc4d8'); old.metalness = 0.5; old.roughness = 0.3; old.side = T.DoubleSide; old.emissive = new T.Color('#16303f'); return old; }
    });
    // 岩石、海帶、魚是「單元」：照下面的名單排在穹頂外面（鏡頭那一側不放）
    const r = U.rng(9713), unit = (name) => { const o = byName(m, name); if (o && o.parent) o.parent.remove(o); return o; };
    const ra = unit('rock_a'), rb = unit('rock_b'), kelp = unit('kelp'), fish = unit('fish');
    const rocksA = [], rocksB = [], kelps = [];
    for (let i = 0; i < 34; i++) {
      const a = (-0.34 + 1.68 * r()) * Math.PI, far = r() * r(), big = 0.7 + far * 3.6 + r() * 0.5, d = 6.6 + big * 1.9 + far * 26;
      (i % 2 ? rocksA : rocksB).push({ pos: [Math.cos(a) * d, -0.45, -Math.sin(a) * d], rot: [0, r() * TAU, 0], scale: [big * (0.9 + r() * 0.7), big * (0.5 + r() * 0.8), big * (0.9 + r() * 0.7)] });
    }
    for (let c = 0; c < 9; c++) {
      const a = (-0.3 + 1.6 * r()) * Math.PI, d = 7.1 + r() * 7, n = 3 + ((r() * 5) | 0);
      for (let k = 0; k < n; k++) kelps.push({ pos: [Math.cos(a) * d + (r() - 0.5) * 1.6, -0.45, -Math.sin(a) * d + (r() - 0.5) * 1.6], rot: [0, r() * TAU, 0], scale: [1, 0.8 + r() * 0.95, 1] });
    }
    const add = (o, tf) => { if (!o || !tf.length) return null; const im = W3D.geo.scatter(o.geometry, o.material, tf, {}); im.frustumCulled = false; im.userData.noPick = true; im.userData.noReflect = true; g.add(im); return im; };
    add(ra, rocksA); add(rb, rocksB); add(kelp, kelps);
    if (fish) { school = new T.InstancedMesh(fish.geometry, fish.material, fishN); school.frustumCulled = false; school.userData.noPick = true; school.userData.noReflect = true; g.add(school); }
    expandInstances(m);
    m.traverse((o) => { if (o.material === glass) { o.castShadow = false; o.receiveShadow = false; o.renderOrder = 3; o.userData.noReflect = true; } if (o.isMesh && o.material && o.material.isMeshBasicMaterial) o.castShadow = false; });
    ['dome_frame', 'rib:inst', 'bulkhead'].forEach((n) => { const o = byName(m, n); if (o) o.traverse((x) => { x.castShadow = false; }); });
    m.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material)) o.material.fog = false; });
    g.add(m);
  });
  return {
    group: g, ready, lampPos: [0, 2.6, 0], lights: { key: false, lamp: true }, fog: (look) => [new T.Color(look.hor).lerp(new T.Color(look.top), 0.35), 0.046], tableCaustics: { color: '#a9dcf7', scale: 3.1, speed: 0.36, intensity: 0.1, chroma: 0.03 },
    apply(look, L, ms) {
      const set = (u, v) => A.tween(u.value, v, ms);
      set(sky.u.uTop, look.top); set(sky.u.uHor, look.hor); set(sky.u.uLow, look.low); set(sky.u.uGlow, look.glow);
      A.tween(sky.u.uGlowK, { value: L.glowK * 0.5 }, ms);
      A.tween(bedMat.color, new T.Color(look.low).multiplyScalar(0.8), ms);
      shafts.forEach((sh, i) => A.tween(sh.material.uniforms.uK, { value: (0.26 + 0.1 * (i % 3)) * (L.shaft == null ? 1 : L.shaft) }, ms));
      A.tween(cFloor.userData.uniforms.uK, { value: 0.06 + 0.07 * (L.shaft == null ? 1 : L.shaft) }, ms);
      A.tween(caus, { intensity: L.caustic == null ? 60 : L.caustic }, ms);
    },
    update(dt, t) {
      if (!school) return;
      for (let i = 0; i < fishN; i++) {
        const f = fishP[i], a = f.a + t * f.w, x = Math.cos(a) * f.r, z = -Math.abs(Math.sin(a)) * f.r * 0.9 - 2;
        fd.position.set(x, f.h + Math.sin(t * 0.6 + f.ph) * 0.3, z);
        const dx = -Math.sin(a) * f.r * f.w, dz = -Math.sign(Math.sin(a) || 1) * Math.cos(a) * f.r * 0.9 * f.w;
        fd.rotation.set(0, Math.atan2(-dz, dx), Math.sin(t * 5 + f.ph) * 0.06); fd.scale.setScalar(f.s); fd.updateMatrix(); school.setMatrixAt(i, fd.matrix);
      }
      school.instanceMatrix.needsUpdate = true;
    },
    calm() {}
  };
}
/* 每個場景自己的環境貼圖（給金屬、玻璃、亮面石材反射用）：照天色與燈光畫幾塊發光板，再交給引擎做成 PMREM */
const ENVS = {
  ocean(h, look, L) {
    h.dome(look.top, look.hor, '#05070b', 1.5);
    h.panel(look.glow, 2.6 * (0.5 + L.glowK), [0, 2.4, -9.6], [19, 6]);                       // 遠處的窗
    h.panel(look.hor, 1.8, [-9.4, 2.4, -2], [12, 6]); h.panel(look.hor, 1.8, [9.4, 2.4, -2], [12, 6]);
    h.panel('#f4efe6', 7 + L.lamp[1] * 0.9, [0, 7.5, 0], [2.6, 2.6]);                           // 頭頂的光環
    h.panel('#cfdcf0', 3.2, [-5, 6, 5], [0.5, 7], 0.5); h.panel('#cfdcf0', 2.4, [6, 5, 4], [0.4, 6], -0.6);
    h.panel('#04060a', 1, [0, -7, 0], [40, 40]);
  },
  rain(h, look, L) {
    h.dome(look.hor, look.low, '#050807', 1.4);
    h.panel(look.glow, 2.2, [0, 9.4, 0], [16, 16]);                                             // 穹頂透下來的天光
    h.panel(look.hor, 2.0, [0, 2.6, -9.6], [18, 5]); h.panel(look.hor, 1.6, [-9.5, 2.6, 0], [14, 5]); h.panel(look.hor, 1.6, [9.5, 2.6, 0], [14, 5]);
    h.panel('#ffd49a', 5 + L.lamp[1] * 1.4, [0, 6.5, 0], [1.6, 1.6]);                           // 吊燈
    h.panel('#dfeae6', 3, [-4, 7, -5], [0.4, 6], 0.4); h.panel('#dfeae6', 2.4, [5, 7, 3], [0.36, 5], -0.5);
    h.panel('#040605', 1, [0, -7, 0], [40, 40]);
  },
  abyss(h, look, L) {
    h.dome(look.top, look.hor, '#020509', 1.7);
    h.panel('#bfe8ff', 4.5 * (L.shaft == null ? 1 : 0.5 + L.shaft), [0, 9.4, -1], [9, 9]);         // 海面透下來的光
    h.panel(look.glow, 2.2, [0, 3, -9.6], [18, 7]); h.panel(look.glow, 1.6, [-9.5, 3, 0], [14, 7]); h.panel(look.glow, 1.6, [9.5, 3, 0], [14, 7]);
    h.panel('#dff6ff', 3.4, [-4, 7, -5], [0.4, 6], 0.4); h.panel('#dff6ff', 2.6, [5, 7, 3], [0.36, 5], -0.5);
    h.panel('#03070c', 1, [0, -7, 0], [40, 40]);
  }
};
const SCENES = { ocean: buildOcean, rain: buildRain, abyss: buildAbyss };

/* ───────────────────────── 與會者：玻璃頭像 ─────────────────────────
   一片有厚度的光學玻璃鏡片（頭像印在裡面、正反兩面都是正的）＋一圈細銀邊；下面一道銀色的細帶畫出肩線，就是「人」的圖示做成立體。
   發言：前傾、銀邊發亮、桌面上多一盞光；思考：微微側頭、銀邊慢慢明滅；聆聽：轉向發言的人、頭像暗一點。 */
function presenceParts(sz) {
  const G = W3D.geo, R = sz.lensR, TH = 0.03;
  const prof = [[0, -TH * 0.62], [R * 0.55, -TH * 0.58], [R * 0.88, -TH * 0.5], [R - 0.006, -TH * 0.44], [R, -TH * 0.26], [R, TH * 0.26], [R - 0.006, TH * 0.44], [R * 0.88, TH * 0.5], [R * 0.55, TH * 0.58], [0, TH * 0.62]];
  const lens = G.lathe(prof, 40); lens.rotateX(Math.PI / 2);
  const rim = new T.TorusGeometry(R + 0.004, 0.0078, 8, 56);
  const glow = new T.TorusGeometry(R + 0.004, 0.0135, 6, 48);
  // 頭像貼在鏡片兩面的外側（正反都是正的）：不透過玻璃看，任何畫質下都清楚；玻璃留在邊緣那一圈與側面的厚度
  const fr = R * 0.905, fz = TH * 0.665, face = new T.CircleGeometry(fr, 40), back = face.clone().rotateY(Math.PI);
  face.translate(0, 0, fz); back.translate(0, 0, -fz);
  const faces = T.mergeGeometries([face, back]); face.dispose(); back.dispose();
  // 肩線：一條薄帶沿著超橢圓彎過去（兩端落在座面上），中間一小段頸子接到鏡片底下
  const N = 28, W = R * 0.92, H = 0.31, DZ = 0.017, P = 2.5, pos = [], idx = [], uv = [];
  const arc = (t) => H * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), P)), 1 / P);
  for (let i = 0; i <= N; i++) {
    const t = -1 + 2 * i / N, x = W * t, y = arc(t);
    pos.push(x, y, -DZ, x, y, DZ); uv.push(i / N, 0, i / N, 1);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  const band = new T.BufferGeometry(); band.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); band.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); band.setIndex(idx); band.computeVertexNormals();
  const neckLen = Math.max(0.01, sz.headY - 0.5 - H - R + 0.004), neck = new T.CylinderGeometry(0.0065, 0.0085, neckLen, 8, 1, true); neck.translate(0, H - 0.002 + neckLen / 2, 0);
  const wire = T.mergeGeometries([band, neck]); band.dispose(); neck.dispose();
  // 肩線圍起來的那一片：很淡的玻璃（人形圖示的「身體」）
  const sh = new T.Shape(); sh.moveTo(-W, 0);
  for (let i = 1; i <= N; i++) sh.lineTo(W * (-1 + 2 * i / N), arc(-1 + 2 * i / N));
  sh.closePath();
  const pane = new T.ShapeGeometry(sh, 1);
  const shadow = new T.PlaneGeometry(1, 1); shadow.rotateX(-Math.PI / 2);
  return { lens, rim, glow, faces, wire, pane, shadow, dispose() { [lens, rim, glow, faces, wire, pane, shadow].forEach((g) => g.dispose()); } };
}
function presenceMats(F) {
  return {
    lens: W3D.mat.opticalGlass({ variant: 'coated', thickness: 0.05, tint: '#e9f1ff', coating: 0.7, sparkle: 0.16 }),
    rim: new T.MeshStandardMaterial({ color: new T.Color(F.rim), metalness: 1, roughness: 0.26 }),
    glow: new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }),
    wire: new T.MeshStandardMaterial({ color: new T.Color(F.wire), metalness: 1, roughness: 0.24, side: T.DoubleSide }),
    pane: new T.MeshPhysicalMaterial({ color: new T.Color(F.pane), transparent: true, opacity: 0.14, roughness: 0.16, metalness: 0, envMapIntensity: 1.3, side: T.DoubleSide, depthWrite: false }),
    glowColor: new T.Color(F.glow)
  };
}
/** 一位與會者：節點階層（座位 → 身體 → 頭）只拿來算位置；鏡片、銀邊、肩線、玻璃片都畫在共用的 InstancedMesh 上，自己只有頭像那一片與光暈 */
function makePresence(seat, parts, sz, glowColor, scene) {
  const g = new T.Group(); g.name = 'rt3d:presence:' + seat.id;
  const body = new T.Group(); body.position.y = 0.5; g.add(body);
  const head = new T.Group(); head.position.y = sz.headY - 0.5; body.add(head);
  const tex = avatarTexture(seat.avatar, seat.name, seat.you, scene);
  const faceMat = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
  const face = new T.Mesh(parts.faces, faceMat); head.add(face);
  const halo = W3D.fx.halo(glowColor || MOON, sz.lensR * 5.4, 0); halo.userData.noReflect = true; head.add(halo);
  const ph = (U.hashStr(seat.id + '~rt') % 1000) / 1000 * TAU;
  return { group: g, seat, head, body, face, faceMat, halo, tex, ph, st: { yaw: 0, lean: 0, glow: 0, dim: 0, big: 0 }, tg: { yaw: 0, lean: 0, glow: 0, dim: 0, big: 0 }, mode: 'idle', next: false, appear: 0, baseYaw: 0, camYaw: 0, lookAt: null };
}

/* ───────────────────────── 掛載 ───────────────────────── */
function mount(host, opts) {
  opts = opts || {};
  injectCSS();
  if (!W3D.supported) { const e = new Error('這個裝置無法顯示立體會議室'); e.code = 'W3D_NO_WEBGL'; return { ready: Promise.reject(e), dispose() {}, state() {}, look() {}, enter() { return Promise.resolve(); }, view() {}, calm() {}, layout() { return []; } }; }
  let dead = false, viewName = 'table', sceneName = opts.scene || 'ocean', lightName = opts.light || 'night', weather = opts.weather || 'clear';
  let seats = (opts.seats || []).slice(), sz = sizing(seats.filter((s) => !s.you).length);
  const ctx = { dead: () => dead };
  if (opts.calm) W3D.reduced = true;
  const stage = W3D.stage(host, {
    fov: 46, near: 0.3, far: 900, bg: '#0b1220', shadows: true, exposure: 1,
    controls: { rotate: true, zoom: true, pan: false, rotateSpeed: 0.5, zoomSpeed: 0.6 }, autoStart: false
  });
  const scene = stage.scene, rig = stage.rig;
  const world = new T.Group(); world.name = 'rt3d:world'; scene.add(world);

  // ── 燈 ──
  const fill = W3D.light.fill({ sky: '#7388ad', ground: '#0b0e15', intensity: 0.5 });
  const key = W3D.light.key({ pos: [5.2, 5.4, -10], target: [0, 0.6, 0], color: '#a9c1ee', intensity: 1.1, area: 5.2, far: 30, shadowSize: 2048, soft: 4 });
  const lamp = W3D.light.point({ pos: [0, 3.35, 0], color: '#f6efe2', intensity: 10, distance: 11, decay: 1.5 });
  const orb = W3D.light.point({ pos: [0, 0.9, 0], color: SILVER, intensity: 0.5, distance: 4.5, decay: 1.8 });
  const spot = W3D.light.spot({ pos: [0, 3.3, 0], target: [0, 1, -2], color: MOON, intensity: 0, angle: 0.3, penumbra: 0.95, distance: 9, shadow: false });
  scene.add(fill, key, key.target, lamp, orb, spot, spot.target);

  // ── 場景（建築與窗外） ──
  let sc = null, envSeq = 0;
  function setEnv() {
    const look = skyOf(sceneName, lightName), L = lightOf(sceneName, lightName), name = 'rt3d-' + sceneName + '-' + lightName, draw = ENVS[sceneName] || ENVS.ocean;
    if (W3D.env.names().indexOf(name) < 0) W3D.env.define(name, (h) => draw(h, look, L));
    stage.setEnv(name, { intensity: L.env });
    envSeq++;
  }
  function applyLook(ms) {
    const look = skyOf(sceneName, lightName), L = lightOf(sceneName, lightName);
    ms = W3D.reduced ? 0 : ms == null ? 800 : ms;
    A.tween(fill.color, L.fill[0], ms); A.tween(fill.groundColor, L.fill[1], ms); A.tween(fill, { intensity: L.fill[2] }, ms);
    A.tween(key.color, L.key[0], ms); A.tween(key, { intensity: L.key[1] }, ms);
    A.tween(lamp.color, L.lamp[0], ms); A.tween(lamp, { intensity: L.lamp[1] }, ms);
    A.tween(stage, { exposure: L.exposure }, ms);
    scene.background = new T.Color(look.low);
    if (sc) {
      const on = sc.lights || {}, low = W3D.Q.tier === 'low';
      key.visible = on.key !== false && !low; lamp.visible = on.lamp !== false; orb.visible = !low;
      const fg = sc.fog ? sc.fog(look) : null; if (fg) stage.fog(fg[0], fg[1]); else stage.fog(null);
    }
    if (sc) { sc.apply(look, L, ms, sceneName === 'rain' ? 'rain' : weather); setEnv(); if (sc.lampPos) lamp.position.set(sc.lampPos[0], sc.lampPos[1], sc.lampPos[2]); if (sc.keyPos) { key.position.set(sc.keyPos[0], sc.keyPos[1], sc.keyPos[2]); } spot.color.set(furnOf(sceneName).glow); }
    baseOrb = L.orb; spotK = L.spot == null ? 30 : L.spot; faceK = L.face == null ? 0.9 : L.face; lensK = L.lens == null ? 1.5 : L.lens;
    mirrorScale = L.mirror == null ? 1 : Math.min(1, L.mirror / 0.46 + 0.12);
    if (tableTop && tableTop.setMirror && furnOf(sceneName).mirror) tableTop.setMirror({ strength: furnOf(sceneName).mirror.strength * mirrorScale });
    A.tween(orb, { intensity: baseOrb * (S && S.speaking ? 1.9 : 1) }, ms);
  }
  let baseOrb = 0.5, spotK = 30, faceK = 0.9, lensK = 1.5, mirrorScale = 1;
  function buildScene() {
    if (sc) { world.remove(sc.group); W3D.disposeTree(sc.group); }
    sc = (SCENES[sceneName] || SCENES.ocean)(ctx);
    world.add(sc.group);
    applyLook(0);
    return sc.ready;
  }

  // ── 桌子、椅子、與會者 ──
  const furn = new T.Group(); furn.name = 'rt3d:furniture'; world.add(furn);
  let table = null, tableLens = null, orbHalo = null, people = [], parts = null, pmats = null, chairGroup = null, crowd = null;
  function seatPos(deg, r, out) { const a = deg * D2R; return (out || new T.Vector3()).set(Math.cos(a) * r, 0, Math.sin(a) * r); }
  /** 從 wide 鏡頭看出去，把 -90°（主持人）到 90°（你）這半圈依畫面上的弧長（除以遠近造成的大小）切成等分 */
  function spreadDegs(n) {
    const base = seatDegs(n);
    if (n <= 2) return base;
    const w = rig.shots.wide, cam = new T.PerspectiveCamera(w.fov, Math.max(0.3, host.clientWidth / Math.max(1, host.clientHeight)), 0.3, 100);
    cam.position.set(w.pos[0], w.pos[1], w.pos[2]); cam.lookAt(w.look[0], w.look[1], w.look[2]); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const N = 180, th = [], cum = [0], pt = [], v = new T.Vector3();
    for (let i = 0; i <= N; i++) {
      const d = -90 + 180 * i / N; th.push(d);
      v.set(Math.cos(d * D2R) * sz.seatR, sz.headY, Math.sin(d * D2R) * sz.seatR);
      const depth = v.clone().applyMatrix4(cam.matrixWorldInverse).z; v.project(cam);
      pt.push([v.x * cam.aspect, v.y, 1 / Math.max(0.5, -depth)]);
      if (i) cum.push(cum[i - 1] + Math.hypot(pt[i][0] - pt[i - 1][0], pt[i][1] - pt[i - 1][1]) / ((pt[i][2] + pt[i - 1][2]) / 2));
    }
    const at = (u) => { for (let j = 1; j <= N; j++) if (cum[j] >= u) { const t = (u - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1); return th[j - 1] + (th[j] - th[j - 1]) * t; } return 90; };
    const rest = n - 1, right = Math.ceil(rest / 2), left = rest - right, out = [-90], total = cum[N];
    for (let i = 1; i <= right; i++) out.push(at(total * i / (right + 1)));
    for (let i = left; i >= 1; i--) out.push(-180 - at(total * i / (left + 1)));
    return out;
  }
  function layoutSeats() {
    const others = seats.filter((s) => !s.you), degs = spreadDegs(others.length);
    others.forEach((s, i) => { s.deg = degs[i]; });
    seats.filter((s) => s.you).forEach((s) => { s.deg = 90; });
  }
  async function buildFurniture() {
    const [tb, ch] = await Promise.all([loadModel('table'), loadModel('chair')]);
    if (dead) { W3D.disposeTree(tb); W3D.disposeTree(ch); return; }
    const F = furnOf(sceneName), named = (fn) => (old) => { const m = fn(); m.name = old.name; return m; };
    W3D.assets.applyMaterials(tb, {
      blackStone_top: named(F.top), blackStone_base: F.base, silver_inlay: named(F.inlay), silver_trim: named(F.trim),
      frostedGlass_lens: named(() => W3D.mat.emissive({ color: F.well, intensity: 1.5 }))
    });
    table = tb; table.scale.set(sz.k, 1, sz.k); furn.add(table);
    tb.traverse((o) => { if (o.isMesh && o.material && (o.material.transmission > 0 || o.material.transparent)) o.userData.noReflect = true; });
    buildTableTop();
    if (sc && sc.tableCaustics) { const tc = W3D.fx.caustics([sz.tableR * 2, sz.tableR * 2], sc.tableCaustics); tc.position.y = 0.7425; tc.name = 'rt3d:tableCaustics'; furn.add(tc); }
    tb.traverse((o) => { if (o.isMesh) { o.castShadow = o.name !== 'table_lens'; o.receiveShadow = true; } });
    tableLens = byName(tb, 'table_lens');
    orbHalo = W3D.fx.halo(F.well, 1.5 * sz.k, 0.16); orbHalo.position.set(0, 0.8, 0); furn.add(orbHalo); orb.color.set(F.well);
    const shadow = W3D.fx.contactShadow(sz.tableR * 2.5, { opacity: 0.5 }); furn.add(shadow);
    chairSrc = ch;
    buildSeats();
  }
  let chairSrc = null, tableTop = null;
  function clearFurniture() {
    people.forEach((p) => { p.tex.dispose(); }); people = [];
    [...furn.children].forEach((c) => { furn.remove(c); W3D.disposeTree(c); });
    table = tableLens = orbHalo = chairGroup = crowd = youArc = tableTop = null; chairMats = null; pmats = null; parts = null; ripples = [];
  }
  /** 高畫質：桌面上再鋪一片會倒映的石面（光環、對面的頭像都映在桌上）；中、低畫質用模型本身的烤漆面 */
  function buildTableTop() {
    if (tableTop) { furn.remove(tableTop); W3D.disposeTree(tableTop); tableTop = null; }
    const MR = furnOf(sceneName).mirror;
    if (!table || !MR || W3D.Q.tier !== 'high') return;
    const r = (1.45 - 0.016) * sz.k, hole = 0.226 * sz.k;
    tableTop = W3D.fx.mirrorFloor(r * 2, { shape: 'circle', color: MR.color, polish: 0.93, strength: MR.strength * mirrorScale, blur: 0.03, repeat: [1.4, 1.4] });
    tableTop.geometry.dispose(); const rg = new T.RingGeometry(hole, r, 96, 1); rg.rotateX(-Math.PI / 2); tableTop.geometry = rg;
    tableTop.position.y = 0.7406; tableTop.receiveShadow = true; tableTop.name = 'rt3d:tableTop';
    furn.add(tableTop);
  }
  function buildSeats() {
    if (chairGroup) { furn.remove(chairGroup); chairGroup.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); chairGroup = null; }
    if (crowd) { furn.remove(crowd.group); crowd.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); crowd = null; }
    people.forEach((p) => { furn.remove(p.group); p.tex.dispose(); p.faceMat.dispose(); p.halo.material.dispose(); });
    people = [];
    if (!chairSrc) return;
    layoutSeats();
    const sitting = seats.filter((s) => !s.you), n = sitting.length;
    const tf = sitting.map((s) => { const p = seatPos(s.deg, sz.seatR); return { pos: [p.x, 0, p.z], rot: [0, Math.atan2(-p.x, -p.z), 0], scale: 1 }; });
    if (!chairMats) {
      const tmp = chairSrc.clone(true);
      const F = furnOf(sceneName);
      chairMats = W3D.assets.applyMaterials(tmp, {
        // 椅背改成深色皮革（原本的磨砂玻璃在暗場景裡幾乎看不見，也多一層穿透材質的成本）
        acrylic_shell: (old) => { const m = F.leather ? W3D.mat.leather({ color: F.leather, repeat: [3, 3] }) : W3D.mat.frostedGlass(F.shell); m.name = old.name; return m; },
        velvet_seat: { color: F.pad }, brushedMetal_base: (old) => { const m = F.metal(); m.name = old.name; return m; }
      }).materials;
    }
    chairGroup = new T.Group(); chairGroup.name = 'rt3d:chairs';
    if (!parts) parts = presenceParts(sz);
    if (n) {
      chairSrc.traverse((o) => {
        if (!o.isMesh) return;
        const mat = chairMats.get(o.material.name) || o.material, glass = mat.transmission > 0 || mat.transparent;
        const im = W3D.geo.scatter(o.geometry, mat, tf, { castShadow: !glass, receiveShadow: true });
        im.name = o.name + ':inst'; im.frustumCulled = false; if (glass) im.userData.noReflect = true; chairGroup.add(im);
      });
      // 椅子落地的柔影：一個 draw call
      const sm = W3D.fx.contactShadow(1, { opacity: 0.42 }), cs = W3D.geo.scatter(parts.shadow, sm.material, tf.map((t) => ({ pos: [t.pos[0], 0.003, t.pos[2]], scale: [0.8, 1, 0.8] })), {});
      sm.geometry.dispose(); cs.renderOrder = 1; cs.frustumCulled = false; cs.userData.noPick = true; chairGroup.add(cs);
    }
    furn.add(chairGroup);
    if (!pmats) pmats = presenceMats(furnOf(sceneName));
    const camP = v3of(rig.shots.wide.pos);
    sitting.forEach((s) => {
      const p = makePresence(s, parts, sz, pmats.glowColor, sceneName), pos = seatPos(s.deg, sz.seatR - 0.02);
      p.group.position.copy(pos); p.baseYaw = Math.atan2(-pos.x, -pos.z); p.group.rotation.y = p.baseYaw;
      // 鏡片平常朝桌心；坐在兩側的人把鏡片往鏡頭轉一些（正面或背面，取近的那一面），頭像才不會只剩一條線
      let cy = Math.atan2(camP.x - pos.x, camP.z - pos.z) - p.baseYaw; while (cy > Math.PI) cy -= TAU; while (cy < -Math.PI) cy += TAU;
      if (cy > Math.PI / 2) cy -= Math.PI; else if (cy < -Math.PI / 2) cy += Math.PI;
      p.camYaw = cy * 0.62;
      p.group.scale.setScalar(0.0001); p.group.visible = false;
      furn.add(p.group); people.push(p);
    });
    if (n) {
      const mk = (geo, mat, o) => { const im = new T.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.castShadow = !!(o && o.cast); im.receiveShadow = false; if (o && o.noReflect) im.userData.noReflect = true; if (o && o.order) im.renderOrder = o.order; im.userData.noPick = true; return im; };
      crowd = { group: new T.Group(), lens: mk(parts.lens, pmats.lens, { noReflect: true }), rim: mk(parts.rim, pmats.rim, { cast: true }), glow: mk(parts.glow, pmats.glow, { noReflect: true, order: 4 }), wire: mk(parts.wire, pmats.wire, { cast: true }), pane: mk(parts.pane, pmats.pane, { noReflect: true, order: 2 }) };
      crowd.group.name = 'rt3d:crowd';
      for (let i = 0; i < n; i++) crowd.glow.setColorAt(i, new T.Color(0, 0, 0));
      crowd.group.add(crowd.wire, crowd.pane, crowd.rim, crowd.lens, crowd.glow); furn.add(crowd.group);
    }
    // 發言中的聲紋：兩圈從鏡片邊緣往外散開的細環（只有正在說話的人有）
    ripples.forEach((m) => { furn.remove(m); m.geometry.dispose(); m.material.dispose(); }); ripples = [];
    if (n) for (let i = 0; i < 2; i++) {
      const rp = new T.Mesh(new T.TorusGeometry(sz.lensR + 0.012, 0.0032, 6, 64), new T.MeshBasicMaterial({ color: pmats.glowColor.clone(), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      rp.visible = false; rp.renderOrder = 5; rp.userData.noPick = true; rp.userData.noReflect = true; rp.matrixAutoUpdate = true; furn.add(rp); ripples.push(rp);
    }
    // 你的位置：桌緣一小段會亮的嵌線（舉手時亮起來）
    if (youArc) { furn.remove(youArc); youArc.geometry.dispose(); youArc.material.dispose(); youArc = null; }
    if (seats.some((s) => s.you)) {
      const r0 = sz.tableR - 0.115, ag = new T.RingGeometry(r0, r0 + 0.012, 24, 1, Math.PI * 1.5 - 0.2, 0.4); ag.rotateX(-Math.PI / 2);
      youArc = new T.Mesh(ag, new T.MeshBasicMaterial({ color: new T.Color(MOON).multiplyScalar(0.55), toneMapped: false })); youArc.position.y = 0.7412; youArc.userData.noPick = true; furn.add(youArc);
    }
    applyState();
    updatePeople(0, stage.time);
    noFog();
  }
  /** 有霧的場景（深海）：霧只給窗外用，室內的家具與人物不吃霧 */
  function noFog() { furn.traverse((o) => { const m = o.material; if (m && !Array.isArray(m) && m.fog !== false && !m.isShaderMaterial) { m.fog = false; m.needsUpdate = true; } }); }
  let chairMats = null, youArc = null, ripples = [];
  const v3of = (a) => new T.Vector3(a[0], a[1], a[2]);

  // ── 鏡頭：從你的座位後上方看過去；可以拖著稍微繞、雙指稍微拉近，放手幾秒後回到原位 ──
  function shots() {
    const R = sz.seatR, members = seats.filter((s) => !s.you).length;
    // 兩側的座位（含鏡片）要留在畫面裡：鏡頭到桌心的距離跟著座位圈放大；人越多鏡頭越高一點，前排才不會擋到後排
    const up = Math.min(0.46, Math.max(0, members - 4) * 0.075);
    const z = (R + sz.lensR + 0.2) / 0.352, y = 2.3 + up;
    rig.define('wide', { pos: [0, y, z], look: [0, 1.5 - up * 0.2, -1.0], fov: 46 });
    rig.define('arrive', { pos: [0, y + 0.75, z + 1.5], look: [0, 1.62, -1.0], fov: 46 });
    // 入座：坐在你的位子上、眼睛的高度，看著對面的主持人
    rig.define('seat', { pos: [0, 1.24, R + 0.12], look: [0, 1.02, -R * 0.55], fov: 54 });
    // 觀察者：高處斜看整張桌子，可以自由繞一圈
    // （窄的手機畫面也要看得到整圈：距離跟著座位圈放大；高度留在天花板以下，繞到哪裡都不會穿出屋頂）
    const D = (R + sz.lensR + 0.25) / 0.33;
    rig.define('top', { pos: [0, 3.0, D], look: [0, 1.25, 0], fov: 44 });
    camLimits();
  }
  // ── 鏡頭模式（ctl.cam）：wide＝預設（你的座位後上方）／speaker＝發言者（隔著桌子看說話的人）／seat＝入座／top＝觀察者 ──
  const CAMS = ['wide', 'speaker', 'seat', 'top'];
  let camMode = CAMS.indexOf(opts.cam) > 0 ? opts.cam : 'wide';
  // 手指能拖多遠：預設與入座只能稍微繞、放手會回來；發言者可以繞著他看；觀察者整圈都能轉、也能拉遠拉近
  function camLimits() {
    if (camMode === 'top') { const t = rig.shots.top, d = v3of(t.pos).sub(v3of(t.look)).length(); rig.set({ minDist: d * 0.75, maxDist: d * 1.12, minAzimuth: -Infinity, maxAzimuth: Infinity, minPolar: 1.22, maxPolar: 1.45 }); return; }
    if (camMode === 'speaker') { rig.set({ minDist: 0.9, maxDist: 4.2, minAzimuth: -Infinity, maxAzimuth: Infinity, minPolar: 0.7, maxPolar: 1.5 }); return; }
    const s = rig.shots[camMode === 'seat' ? 'seat' : 'wide'], o = v3of(s.pos).sub(v3of(s.look)), d = o.length(), ph = Math.acos(o.y / d);
    if (camMode === 'seat') rig.set({ minDist: d * 0.9, maxDist: d * 1.06, minAzimuth: -0.45, maxAzimuth: 0.45, minPolar: ph - 0.1, maxPolar: Math.min(1.55, ph + 0.08) });
    else rig.set({ minDist: d * 0.82, maxDist: d * 1.14, minAzimuth: -0.4, maxAzimuth: 0.4, minPolar: ph - 0.13, maxPolar: Math.min(1.53, ph + 0.035) });
  }
  function aimPose(id) {
    const w = rig.shots.wide, p = id && people.filter((x) => x.seat.id === id)[0];
    if (camMode === 'top') return rig.shots.top;
    if (camMode === 'seat') {
      const s = rig.shots.seat; if (!p) return s;
      return { pos: s.pos, look: [s.look[0] + p.group.position.x * 0.22, s.look[1], s.look[2]], fov: s.fov };      // 眼睛轉向說話的人
    }
    if (camMode === 'speaker' && p) {
      // 鏡頭在桌子另一側、比頭高一點，隔著桌子推近說話的人（窗外的景就在他背後）
      const sp = p.group.position, len = Math.hypot(sp.x, sp.z) || 1, back = sz.tableR * 0.7;
      return { pos: [-sp.x / len * back, sz.headY + 0.5, -sp.z / len * back], look: [sp.x * 0.98, sz.headY - 0.05, sp.z * 0.98], fov: 40 };
    }
    if (!p) return w;
    // 有人發言時，鏡頭往他那邊偏一點、靠近一點（幅度很小，不會暈）
    const sp = p.group.position, far = sp.z < 0 ? 1 : 0.4;
    return { pos: [w.pos[0] + sp.x * 0.07, w.pos[1] - 0.02 * far, w.pos[2] - 0.22 * far], look: [w.look[0] + sp.x * 0.15, w.look[1] - 0.02 * far, w.look[2]], fov: w.fov - 1.0 * far };
  }
  let backT = 0, focusId = null;
  function aim(id, ms) {
    if (W3D.reduced || rig.interacting || viewName !== 'table' || camMode === 'top') return;
    if (camMode === 'speaker' && !id) return;          // 換人的空檔（或你在說話）先停在上一位，不要來回飛
    const p = aimPose(id);
    rig.flyTo({ pos: p.pos, look: p.look, fov: p.fov }, ms == null ? (camMode === 'speaker' ? 1500 : 2000) : ms);
  }
  // 觀察者視角放手後停在那裡；其他視角幾秒後回到該在的位置
  rig.on('end', () => { clearTimeout(backT); backT = setTimeout(() => { if (!dead && !rig.interacting) aim(focusId, 1500); }, 2600); });
  // 這是一個幾乎不動的場景：平常每秒畫 30 幀就夠（省電），拖曳鏡頭與入座動畫時才不限制
  let calmT = 0;
  const smooth = (ms) => { stage.fps = 0; clearTimeout(calmT); calmT = setTimeout(() => { if (!dead && !rig.interacting) stage.fps = 30; }, ms); };
  stage.fps = 30;
  rig.on('start', () => { stage.fps = 0; clearTimeout(calmT); });
  rig.on('end', () => smooth(4400));

  // ── 狀態 ──
  let S = { speaking: null, thinking: null, next: null, pinned: null, raised: false, paused: false, seating: false };
  const tmpV = new T.Vector3(), tmpV2 = new T.Vector3(), tmpC = new T.Color();
  function applyState() {
    const focus = S.speaking || S.thinking, fp = focus && people.filter((x) => x.seat.id === focus)[0];
    people.forEach((p) => {
      const id = p.seat.id;
      p.mode = id === S.speaking ? 'speak' : id === S.thinking ? 'think' : focus ? 'listen' : 'idle';
      p.next = !!((S.next && id === S.next) || (S.pinned && id === S.pinned)) && id !== focus;
      p.lookAt = fp && fp !== p ? fp : null;
    });
    const sp = S.speaking && people.filter((x) => x.seat.id === S.speaking)[0];
    const ms = W3D.reduced ? 0 : 700;
    if (sp) {
      tmpV.copy(sp.group.position);
      spot.target.position.set(tmpV.x * 0.8, 0.9, tmpV.z * 0.8); spot.target.updateMatrixWorld();
      spot.position.set(tmpV.x * 0.42, 3.0, tmpV.z * 0.42);
    }
    A.tween(spot, { intensity: sp ? spotK : 0 }, ms);
    A.tween(orb, { intensity: baseOrb * (sp ? 1.9 : 1) }, ms);
    if (orbHalo) A.tween(orbHalo.material, { opacity: sp ? 0.26 : 0.14 }, ms);
    if (youArc) A.tween(youArc.material.color, new T.Color(MOON).multiplyScalar(S.raised ? 2.2 : S.speaking === 'user' ? 1.6 : 0.55), ms);
    const nf = S.speaking && S.speaking !== 'user' ? S.speaking : null;
    if (nf !== focusId) { focusId = nf; aim(focusId); }
  }
  function updatePeople(dt, t) {
    const k = 1 - Math.exp(-(W3D.reduced ? 40 : 5) * dt), calm = W3D.reduced;
    for (let i = 0; i < people.length; i++) {
      const p = people[i], st = p.st, tg = p.tg, side = p.ph > Math.PI ? 1 : -1;
      let yaw = 0;
      if (p.lookAt) { tmpV.copy(p.lookAt.group.position).sub(p.group.position); yaw = Math.atan2(tmpV.x, tmpV.z) - p.baseYaw; while (yaw > Math.PI) yaw -= TAU; while (yaw < -Math.PI) yaw += TAU; yaw = clamp(yaw, -0.7, 0.7); }
      if (p.mode === 'speak') { tg.yaw = p.camYaw * 0.8 + (calm ? 0 : Math.sin(t * 0.8 + p.ph) * 0.06); tg.lean = 0.13; tg.glow = 1; tg.dim = 0; tg.big = 1; }
      else if (p.mode === 'think') { tg.yaw = p.camYaw + 0.16 * side; tg.lean = -0.035; tg.glow = 0.34 + (calm ? 0 : 0.16 * Math.sin(t * 3.1)); tg.dim = 0; tg.big = 0.3; }
      else if (p.mode === 'listen') { tg.yaw = p.camYaw * 0.72 + yaw * 0.42; tg.lean = 0.04; tg.glow = p.next ? 0.22 : 0; tg.dim = 0.3; tg.big = 0; }
      else { tg.yaw = p.camYaw + (calm ? 0 : Math.sin(t * 0.27 + p.ph) * 0.07); tg.lean = 0; tg.glow = p.next ? 0.24 : 0; tg.dim = 0; tg.big = 0; }
      st.yaw += (tg.yaw - st.yaw) * k; st.lean += (tg.lean - st.lean) * k; st.glow += (tg.glow - st.glow) * k; st.dim += (tg.dim - st.dim) * k; st.big += (tg.big - st.big) * k;
      const br = calm ? 0 : Math.sin(t * 1.1 + p.ph), talk = p.mode === 'speak' && !calm ? Math.sin(t * 7.1 + p.ph) * 0.5 + Math.sin(t * 4.3) * 0.5 : 0;
      p.body.rotation.x = st.lean;
      p.head.rotation.set(talk * 0.035 - st.lean * 0.55, st.yaw, p.mode === 'think' ? 0.07 * side : 0, 'YXZ');
      p.head.position.y = sz.headY - 0.5 + br * 0.005;
      p.head.scale.setScalar(1 + st.big * 0.06);
      const a = p.appear, flash = a > 0 && a < 1 ? Math.sin(a * Math.PI) : 0, gl = st.glow * 1.25 + flash * 1.5;
      p.halo.material.opacity = st.glow * 0.26 + flash * 0.5;
      p.faceMat.color.setScalar((1 - st.dim * 0.42) * faceK * (1 + st.glow * 0.14));
      if (crowd) {
        p.group.updateMatrixWorld(true);
        crowd.wire.setMatrixAt(i, p.body.matrixWorld); crowd.pane.setMatrixAt(i, p.body.matrixWorld);
        crowd.lens.setMatrixAt(i, p.head.matrixWorld); crowd.rim.setMatrixAt(i, p.head.matrixWorld); crowd.glow.setMatrixAt(i, p.head.matrixWorld);
        crowd.glow.setColorAt(i, tmpC.copy(pmats.glowColor).multiplyScalar(gl));
      }
    }
    if (crowd) { crowd.wire.instanceMatrix.needsUpdate = crowd.pane.instanceMatrix.needsUpdate = crowd.lens.instanceMatrix.needsUpdate = crowd.rim.instanceMatrix.needsUpdate = crowd.glow.instanceMatrix.needsUpdate = true; crowd.glow.instanceColor.needsUpdate = true; }
    if (tableLens && !calm) tableLens.material.emissiveIntensity = lensK * (1 + 0.07 * Math.sin(t * 0.9) + (S.speaking ? 0.3 : 0));
    // 聲紋跟著正在發言的人
    let sp = null; if (S.speaking && !calm) for (let i = 0; i < people.length; i++) if (people[i].seat.id === S.speaking) sp = people[i];
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      if (!sp || sp.st.glow < 0.05) { rp.visible = false; continue; }
      const ph = (t * 0.5 + i * 0.5) % 1;
      rp.visible = true; sp.head.matrixWorld.decompose(rp.position, rp.quaternion, tmpV2); rp.scale.setScalar(tmpV2.x * (1 + ph * 0.5));
      rp.material.opacity = 0.5 * Math.pow(1 - ph, 1.6) * sp.st.glow;
    }
  }
  stage.add(updatePeople);
  stage.add((dt, t) => { if (sc && sc.update) sc.update(dt, t); });

  // ── 給 HTML 用的座位位置（畫布內的像素）：每位與會者的鏡片中心與大小；使用者的位置在桌子前緣 ──
  let lastKey = '';
  function layout() {
    const out = [], cam = stage.camera, w = host.clientWidth, h = host.clientHeight;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      // 用座位本身的位置（不含呼吸、前傾的小動作），名牌與按鈕才不會跟著一直抖
      tmpV.set(p.group.position.x, sz.headY, p.group.position.z);
      const a = stage.toScreen(tmpV);
      tmpV2.set(0, sz.lensR, 0).applyQuaternion(cam.quaternion).add(tmpV);
      const b = stage.toScreen(tmpV2);
      out.push({ id: p.seat.id, x: a.x, y: a.y, s: Math.max(0.2, Math.hypot(b.x - a.x, b.y - a.y) / 23), front: p.group.position.z > sz.seatR * 0.42, visible: a.visible && p.appear > 0.5 && a.x > -10 && a.x < w + 10 && a.y > 40 && a.y < h + 30 });
    }
    if (seats.some((s) => s.you)) {
      const a = stage.toScreen(tmpV.set(0, 0.74, sz.tableR - 0.11));
      out.push({ id: 'user', x: a.x, y: Math.min(a.y, h - 86), s: 0.8, front: true, visible: true, you: true });
    }
    return out;
  }
  function pushLayout(force) {
    if (!opts.onLayout || !seats.length) return;
    const l = layout();
    let keyStr = ''; for (let i = 0; i < l.length; i++) keyStr += Math.round(l[i].x * 2) + ',' + Math.round(l[i].y * 2) + ',' + Math.round(l[i].s * 50) + (l[i].visible ? 'v' : 'h') + ';';
    if (force || keyStr !== lastKey) { lastKey = keyStr; opts.onLayout(l); }
  }
  stage.add(() => pushLayout(false));
  stage.on('resize', () => { lastKey = ''; if (viewName !== 'table' && !dead) { try { stage.render(); } catch (e) { /* 略過 */ } } });
  host.classList.toggle('lowfx', W3D.Q.tier === 'low');

  // ── 入座 ──
  let entered = false;
  function enter(fresh) {
    const n = people.length;
    people.forEach((p) => { p.group.visible = true; });
    if (entered && !fresh) { enterNow(); pushLayout(true); return Promise.resolve(); }
    entered = true;
    // 減少動態，或目前不在圓桌視圖（場景停在背景）：不播入座動畫，直接就位
    if (W3D.reduced || !n || viewName !== 'table') { enterNow(); rig.shot('wide', 0); updatePeople(0, stage.time); pushLayout(true); if (viewName !== 'table') stage.step(0); return Promise.resolve(); }
    smooth(fresh ? 3600 : 1400);
    if (fresh) { rig.shot('arrive', 0); rig.shot('wide', 2400, { ease: 'inOut' }); } else rig.shot('wide', 0);
    people.forEach((p, i) => {
      const delay = fresh ? 420 + i * 170 : 60 + (i % n) * 35, dur = fresh ? 620 : 450;
      p.appear = 0; p.group.scale.setScalar(0.0001);
      A.tween(p, { appear: 1 }, dur, { delay, ease: 'out', onUpdate: () => { const s = W3D.anim.ease.outBack(p.appear); p.group.scale.setScalar(Math.max(0.0001, s)); } });
    });
    return new Promise((res) => setTimeout(res, fresh ? 420 + n * 170 + 620 : 60 + n * 35 + 450));
  }

  // ── 跑不動的裝置：先關倒影、降解析度，再關陰影；還是不行才通知呼叫端退回 2D。使用者自己指定畫質時不自動調 ──
  let slowT = 0, slowAcc = 0, slowN = 0, step = 0;
  const floors = () => { const out = []; scene.traverse((o) => { if (o.setMirror) out.push(o); }); return out; };
  stage.add((dt) => {
    if (viewName !== 'table' || W3D.quality !== 'auto' || step > 2) return;
    slowT += dt; if (slowT < 3) return;                                   // 前 3 秒在編譯著色器、上傳貼圖，不算
    slowAcc += dt; slowN++;
    if (slowN < 45) return;
    const avg = slowAcc / slowN; slowAcc = 0; slowN = 0;
    if (avg < 1 / 22) return;
    step++; slowT = 1.5;
    if (step === 1) { floors().forEach((f) => f.setMirror({ strength: 0 })); stage.opts.resolution = 0.82; stage.resize(); }
    else if (step === 2) { stage.renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); stage.opts.resolution = 0.66; stage.resize(); }
    else if (opts.onSlow) opts.onSlow();
  });

  // ── 啟動 ──
  shots(); rig.shot('wide', 0);
  const ready = (async () => {
    await Promise.all([buildScene(), buildFurniture()]);
    if (dead) throw new Error('disposed');
    shots(); rig.shot('wide', 0);
    stage.start(); stage.step(1 / 60);
    if (viewName !== 'table') stage.stop();
    return true;
  })();
  ready.catch(() => { /* 由呼叫端處理 */ });
  stage.on('quality', () => { pmats = null; chairMats = null; buildTableTop(); if (chairSrc) buildSeats(); enterNow(); });
  const enterNow = () => { people.forEach((p) => { p.appear = 1; p.group.scale.setScalar(1); p.group.visible = true; }); };

  const ctl = {
    ready, stage,
    state(s) { S = Object.assign({ speaking: null, thinking: null, next: null, pinned: null, raised: false, paused: false, seating: false }, s || {}); applyState(); },
    look(o, ms) {
      o = o || {};
      const sceneChanged = o.scene && o.scene !== sceneName;
      if (o.scene) sceneName = o.scene; if (o.light) lightName = o.light; if (o.weather) weather = o.weather;
      if (sceneChanged) { clearFurniture(); return Promise.all([buildScene(), buildFurniture()]).then(() => { enterNow(); pushLayout(true); }); }
      applyLook(ms);
      if (viewName !== 'table') { stage.step(0); }
      return Promise.resolve();
    },
    seats(list) { seats = (list || []).slice(); const nz = sizing(seats.filter((s) => !s.you).length); if (nz.k !== sz.k || nz.seatR !== sz.seatR || nz.lensR !== sz.lensR) { sz = nz; if (table) table.scale.set(sz.k, 1, sz.k); if (parts) { parts.dispose(); parts = null; } buildTableTop(); } shots(); buildSeats(); },
    enter,
    view(name) {
      viewName = name || 'table';
      if (viewName === 'table') stage.start(); else { stage.step(0); stage.stop(); }
    },
    calm(v) { W3D.reduced = v ? true : null; if (sc && sc.calm) sc.calm(!!v); rig.drift(v ? false : { amp: 0.012, speed: 0.22 }); },
    /** 鏡頭模式：cam() 讀目前的；cam('wide'|'speaker'|'seat'|'top') 飛過去（減少動態時直接到） */
    cams: CAMS.slice(),
    cam(mode) {
      if (mode == null) return camMode;
      camMode = CAMS.indexOf(mode) >= 0 ? mode : 'wide';
      clearTimeout(backT);
      // 飛的途中先放寬範圍，到了再套這個視角的範圍
      rig.set({ minDist: 0.3, maxDist: 200, minAzimuth: -Infinity, maxAzimuth: Infinity, minPolar: 0.02, maxPolar: Math.PI - 0.02 });
      { const rl = sc && sc.group && sc.group.getObjectByName('ring_light'); if (rl) rl.visible = camMode !== 'top'; }
      const m = camMode, p = aimPose(focusId), done = () => { if (!dead && camMode === m) camLimits(); };
      if (W3D.reduced || viewName !== 'table') { rig.jump({ pos: p.pos, look: p.look, fov: p.fov }); done(); if (viewName !== 'table') stage.step(0); }
      else { smooth(3200); rig.flyTo({ pos: p.pos, look: p.look, fov: p.fov }, 1600).then(done); }
      return camMode;
    },
    layout,
    relayout() { lastKey = ''; pushLayout(true); },
    dispose() {
      if (dead) return; dead = true;
      clearTimeout(backT); clearTimeout(calmT);
      people.forEach((p) => { p.tex.dispose(); });
      A.killAll();
      const mem = stage.dispose();
      W3D.reduced = null;
      return mem;
    }
  };
  if (!W3D.reduced) rig.drift({ amp: 0.012, speed: 0.22 });
  return ctl;
}

const RT3D = { get supported() { return W3D.supported; }, css: CSS, preload, mount, W3D, _seatDegs: seatDegs };
window.RT3D = RT3D;
export default RT3D;
