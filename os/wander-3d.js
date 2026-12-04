/* 餘溫・平行漫遊 WANDER — 3D 城市（ES module，用 WARMTH 3D ENGINE：os/w3d.js）
   window.Wander3D.mount(容器, WanderCity.build() 的結果, { onTap({ x, z }), onFree(), onFrame(dt, state) }) → V
     V.env({ hour, doy, cloud, rain, snow, fog, wind, wet, snowCover, pace, minutes }, hard)   每幀由模擬給：時間與天氣（全部連續變化，沒有切換貼圖）
     V.setMode('follow'|'street'|'city'|'free', { ms, fly })   三種鏡頭＋自由觀察；V.focus(x, y, z) 跟拍／第一視角要跟的點；雙指平移會變成自由觀察（onFree）
     V.orbitTo(方位, 俯角, ms)   到了一個地方把鏡頭繞到好看的那一側；V.idleMs() 使用者多久沒碰鏡頭
     V.inset(px)   畫面中心往上移幾個像素（底部的卡片蓋住下半部時用；用相機的 view offset，投影與點選都跟著對）
     V.flyTo(x, z, dist, ms, 看的高度)   V.project(x, y, z) → { x, y, visible, dist }（擺頭像與地名用，容器內未縮放的像素）
     V.chars([{ id, color, x, y, z, sel, slot, slots }])   角色腳下的色點（選中的有外環；站在一起的排成一圈）
     V.trail(id, color, [[x, z, 時間, 地面高度]…], sel)   旅行軌跡；V.clearTrail(id)
     V.ferry(u)   渡輪在兩個渡口之間的位置（0…1，由模擬的時間決定）；V.tour(x, z, 航向, on) 夜遊船
     V.layer(name, on)   圖層：buildings（關掉只畫地面）／trails／transit／weather／crowd
     V.photo({ pos, look, fov, w, h, ev, q }) → JPEG dataURL（從那個位置真的拍一張）；V.snap(同上, 當時的 env) 用當時的天光重拍
     V.shoot({ x, y, w, h }, 倍率, 品質)   玩家相機：拍下觀景窗框住的那一塊；V.lens(fov)、V.ev(曝光補償)
     V.state { night, el, phase }   V.pose()   V.stage（W3D 的 stage）   V.dispose()
     V.fx   後製（環境光遮蔽、邊緣受光、光暈、景深、調色）：.setting（auto／on／lite／off）.set(v) .level（0 關、1 精簡、2 全開）.state{ failed, why }
   城市是一個靜態網格（MeshLambertMaterial，onBeforeCompile 加上：程序窗戶、夜間窗光、地標洗牆光、路面標線、濕路面、積雪、
   用建築高度圖算的環境遮蔽）。天空、水面、光點、雨雪是各自的 ShaderMaterial。車、行人、船是 InstancedMesh／小模型。 */
import W3D from './w3d.js';

const T = W3D.T, U = W3D.util, clamp = U.clamp, lerp = U.lerp, TAU = Math.PI * 2;
const D = window.WanderData;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lin = (c) => new T.Color().setRGB(c[0], c[1], c[2], T.SRGBColorSpace);
const hexc = (h) => new T.Color(h);

// 太陽高度角（度）→ 天頂色、地平線色、陽光色、陽光強度、天光強度。中間連續內插
const SKY = [
  { e: -18, top: [0.035, 0.050, 0.110], hor: [0.100, 0.135, 0.215], sun: [0.60, 0.70, 1.00], si: 0, hi: 0.42 },
  { e: -8, top: [0.075, 0.105, 0.225], hor: [0.215, 0.250, 0.385], sun: [0.80, 0.70, 0.90], si: 0, hi: 0.52 },
  { e: -3, top: [0.180, 0.235, 0.430], hor: [0.585, 0.470, 0.530], sun: [1.00, 0.60, 0.45], si: 0, hi: 0.72 },
  { e: 0.5, top: [0.340, 0.420, 0.630], hor: [0.965, 0.720, 0.560], sun: [1.00, 0.68, 0.47], si: 1.0, hi: 1.2 },
  { e: 6, top: [0.480, 0.590, 0.775], hor: [0.955, 0.830, 0.700], sun: [1.00, 0.83, 0.66], si: 2.0, hi: 1.45 },
  { e: 16, top: [0.570, 0.690, 0.845], hor: [0.885, 0.895, 0.890], sun: [1.00, 0.92, 0.80], si: 2.6, hi: 1.5 },
  { e: 40, top: [0.590, 0.715, 0.870], hor: [0.875, 0.900, 0.915], sun: [1.00, 0.95, 0.86], si: 2.75, hi: 1.6 }
];
function skyAt(el) {
  let i = 0; while (i < SKY.length - 2 && el > SKY[i + 1].e) i++;
  const a = SKY[i], b = SKY[i + 1], t = clamp((el - a.e) / (b.e - a.e), 0, 1);
  return { top: mix3(a.top, b.top, t), hor: mix3(a.hor, b.hor, t), sun: mix3(a.sun, b.sun, t), si: lerp(a.si, b.si, t), hi: lerp(a.hi, b.hi, t) };
}
// 幾點有多少窗亮著：[住宅, 辦公, 商店, 地標燈光]
function litAt(h) {
  const k = (pts) => { for (let i = 0; i + 1 < pts.length; i++) if (h >= pts[i][0] && h <= pts[i + 1][0]) return lerp(pts[i][1], pts[i + 1][1], (h - pts[i][0]) / (pts[i + 1][0] - pts[i][0])); return pts[0][1]; };
  return [k([[0, 0.08], [1.5, 0.03], [5, 0.03], [6.5, 0.2], [8, 0.16], [16, 0.18], [18.5, 0.4], [21.5, 0.44], [23, 0.26], [24, 0.08]]),
    k([[0, 0.05], [6, 0.04], [8, 0.36], [18, 0.5], [20, 0.34], [22, 0.16], [24, 0.05]]),
    k([[0, 0.08], [5, 0.05], [7, 0.6], [21.5, 0.85], [22.5, 0.4], [24, 0.08]]),
    k([[0, 0.22], [4.5, 0.2], [6.5, 1], [22.8, 1], [23.4, 0.3], [24, 0.22]])];
}
// 城市人流：一天裡各時段的多寡（企劃的時段表）
function crowdAt(h) {
  const pts = [[0, 0.06], [4, 0.05], [5.5, 0.14], [7.5, 0.7], [9, 0.62], [12, 0.95], [14, 0.8], [17.5, 1], [19, 0.9], [21.5, 0.6], [23, 0.2], [24, 0.06]];
  for (let i = 0; i + 1 < pts.length; i++) if (h >= pts[i][0] && h <= pts[i + 1][0]) return lerp(pts[i][1], pts[i + 1][1], (h - pts[i][0]) / (pts[i + 1][0] - pts[i][0]));
  return 0.1;
}

const VERT_HEAD = `
attribute vec2 aUv; attribute vec4 aMat;
varying vec2 vUv2; varying vec4 vMat; varying vec3 vWPos; varying vec3 vWN;
uniform float uTimeW; uniform float uWind;
`;
const VERT_BODY = `
vMat = aMat; vUv2 = aUv;
float wSway = (aMat.x > 6.5 && aMat.x < 7.5) ? aMat.w / 255.0 : 0.0;   // 只有樹冠會晃（牆的第四格另有用途：樓層數）
transformed.x += sin(uTimeW * 1.3 + position.x * 0.05 + position.z * 0.07) * wSway * uWind * 0.3;
transformed.z += cos(uTimeW * 1.1 + position.x * 0.06 - position.z * 0.04) * wSway * uWind * 0.22;
vWPos = transformed; vWN = normal;
`;
const FRAG_HEAD = `
varying vec2 vUv2; varying vec4 vMat; varying vec3 vWPos; varying vec3 vWN;
uniform sampler2D uHeight; uniform float uHSize, uNight, uTimeW, uWet, uSnow, uGlow, uCloudSh; uniform vec4 uLit; uniform vec3 uLampCol, uSkyCol, uRoadCol, uSunDir, uSunCol, uFwPos, uFwCol; uniform vec2 uRot, uNearFade;
float wHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float wBox(vec2 f, vec2 lo, vec2 hi, vec2 aa) { vec2 a = smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f)); return a.x * a.y; }
/* 窗洞：矩形；arch＝上緣是半圓拱 */
float wWin(vec2 f, vec2 lo, vec2 hi, vec2 aa, float arch) {
  if (arch < 0.5) return wBox(f, lo, hi, aa);
  float hw = (hi.x - lo.x) * 0.5, cy = hi.y - hw;
  float r = wBox(f, lo, vec2(hi.x, cy + aa.y), aa), d = (1.0 - smoothstep(hw - aa.x, hw + aa.x, distance(f, vec2(0.5 * (lo.x + hi.x), cy)))) * step(cy, f.y);
  return max(r, d);
}
/* 格線的縫：p＝格子座標，w＝縫寬（格子的比例） */
float wGrid(vec2 p, float w) { vec2 a = fwidth(p), f = fract(p); return max(1.0 - smoothstep(0.0, w + a.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.0, w + a.y, min(f.y, 1.0 - f.y))); }
vec3 wAccent(float h) { vec3 c = h < 0.167 ? vec3(0.78, 0.66, 0.63) : h < 0.333 ? vec3(0.66, 0.72, 0.77) : h < 0.5 ? vec3(0.74, 0.71, 0.56) : h < 0.667 ? vec3(0.78, 0.70, 0.60) : h < 0.833 ? vec3(0.71, 0.65, 0.75) : vec3(0.62, 0.72, 0.68); return pow(c, vec3(2.2)); }
`;
/* 城市材質的顏色段：一棟樓只有幾個面，細節全部在這裡畫（不加三角形）。
   牆（st 1–6）：窗框、窗台、窗櫺、窗簾、內凹的陰影、樓板線；住宅的陽台與冷氣機、老建築的壁柱／腰線／拱窗／底層石砌、
   店面的招牌與遮陽棚、里弄的清水磚／紅磚腰線／石庫門。近看才畫的細節用 det 淡出，遠看收斂成平均色（不閃、不出雜點）。
   屋頂：平屋頂的防水層分格（st 16）、斜屋頂的瓦（st 17）；地面：人行道的地磚、柏油的顆粒、草地的深淺。 */
const FRAG_COLOR = `
vec3 wEmis = vec3(0.0);
{ // 貼近鏡頭的面：用抖動慢慢消掉，不讓近平面在牆上、樹冠上切出一條硬邊
  float cd = length(vViewPosition);
  if (cd < uNearFade.y && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(uNearFade.x, uNearFade.y, cd)) discard;
}
{
  float st = floor(vMat.x + 0.5), seed = floor(vMat.y + 0.5), cls = floor(vMat.z + 0.5), upf = vWN.y, winM = 0.0;
  vec2 aa = fwidth(vUv2) * 0.8;
  if (st > 0.5 && st < 6.5 && abs(upf) < 0.5) {
    vec2 cell = floor(vUv2 + 0.0005), f = fract(vUv2); float fl = cell.y;
    float amax = max(aa.x, aa.y), far = clamp(amax * 2.2 - 0.12, 0.0, 1.0), det = 1.0 - smoothstep(0.014, 0.075, amax), mid = 1.0 - smoothstep(0.05, 0.22, amax);
    float h1 = wHash(cell + seed * 1.37), h2 = wHash(cell * 1.31 + seed), h3 = wHash(cell + 9.1 + seed), hc = wHash(vec2(cell.x * 1.7 + 0.3, seed * 3.71)), hb = fract(seed * 0.618 + 0.11);
    float nfl = floor(vMat.w + 0.5);                     // 樓層數（有女兒牆的樓才有；254＝老虎窗，沒有一樓）
    bool ground = fl < 0.5 && nfl < 253.5, glassy = false, balc = false, res = false, parapet = nfl > 0.5 && nfl < 252.0 && fl > nfl - 0.5;
    vec2 lo = vec2(0.22, 0.30), hi = vec2(0.78, 0.78);
    vec3 wall = diffuseColor.rgb, deco = wall, gl = vec3(0.30, 0.34, 0.39), frameC = min(wall * 1.14, vec3(1.0));
    vec3 BR = vec3(0.40, 0.18, 0.13);                    // 紅磚（線性色）
    float glassK = 0.9, emisK = 1.15, frameW = 0.034, arch = 0.0, door = 0.0, sillOn = 1.0, front = 0.0, mull = 0.0;
    vec3 frontC = wall, doorC = vec3(0.07, 0.06, 0.055);
    vec2 g;
    if (st < 1.5) {                                      // ── 住宅
      res = true; balc = hc < 0.40 && !ground;
      if (balc) { lo = vec2(0.16, 0.05); hi = vec2(0.84, 0.80); sillOn = 0.0; }
      if (ground && hc < 0.22) { lo = vec2(0.34, 0.0); hi = vec2(0.66, 0.74); door = 1.0; sillOn = 0.0; doorC = wall * 0.22; }
      deco *= 1.0 - 0.08 * (1.0 - smoothstep(0.0, 0.018 + aa.y, f.y)) * det;                       // 樓板線
      if (ground) deco *= 1.0 - 0.10 * (1.0 - smoothstep(0.08, 0.10 + aa.y, f.y)) * mid;           // 勒腳
    } else if (st < 2.5) {                               // ── 辦公樓：橫向帶窗
      lo = vec2(0.04, 0.32); hi = vec2(0.96, 0.80); sillOn = 0.0; frameW = 0.02;
      if (ground) { lo.y = 0.05; hi.y = 0.86; }
      deco *= 1.0 - 0.05 * wBox(f, vec2(0.0, 0.0), vec2(1.0, 0.30), aa) * mid;                      // 窗下牆板
      deco *= 1.0 - 0.10 * (1.0 - smoothstep(0.0, 0.016 + aa.y, f.y)) * det;
    } else if (st < 3.5) {                               // ── 玻璃帷幕
      lo = vec2(0.035, 0.0); hi = vec2(0.965, 1.0); glassy = true; gl = vec3(0.50, 0.60, 0.68); glassK = 0.6; emisK = 0.75; sillOn = 0.0; frameW = 0.0;
    } else if (st < 4.5) {                               // ── 老建築（外灘的石造樓）
      lo = vec2(0.30, 0.16); hi = vec2(0.70, 0.80); frameW = 0.05; arch = step(hb, 0.5);
      float pil = step(f.x, 0.10) + step(0.90, f.x);
      deco *= 1.0 + 0.07 * pil * mid;                                                             // 壁柱
      deco *= 1.0 - 0.13 * (wBox(f, vec2(0.10, -1.0), vec2(0.122, 2.0), aa) + wBox(f, vec2(0.878, -1.0), vec2(0.90, 2.0), aa)) * det;
      deco *= 1.0 + 0.09 * (1.0 - smoothstep(0.045, 0.06 + aa.y, f.y)) * mid;                       // 每層的腰線
      deco *= 1.0 - 0.14 * smoothstep(0.93 - aa.y, 0.96, f.y) * det;                               // 腰線下面的影子
      if (fl < 1.5 + step(0.5, hb)) deco *= 1.0 - 0.13 * (1.0 - smoothstep(0.0, 0.05 + aa.y * 5.0, fract(f.y * 5.0))) * det;   // 底層的石砌橫縫
      if (ground) { lo = vec2(0.22, 0.0); hi = vec2(0.78, 0.76); arch = 1.0; gl *= 0.6; sillOn = 0.0; }
    } else if (st < 5.5) {                               // ── 店面（一樓）＋樓上住家
      if (ground) { lo = vec2(0.06, 0.10); hi = vec2(0.94, 0.74); sillOn = 0.0; frameW = 0.02; deco *= 1.0 - 0.14 * (1.0 - smoothstep(0.08, 0.10 + aa.y, f.y)) * mid; }
      else { res = true; lo = vec2(0.24, 0.28); hi = vec2(0.76, 0.76); deco *= 1.0 - 0.08 * (1.0 - smoothstep(0.0, 0.018 + aa.y, f.y)) * det; }
    } else {                                             // ── 里弄（石庫門）
      lo = vec2(0.30, 0.30); hi = vec2(0.70, 0.74); frameC = mix(wall, BR, 0.55);
      float by = f.y * 12.0, bj = max(1.0 - smoothstep(0.0, 0.10 + aa.y * 12.0, fract(by)), 1.0 - smoothstep(0.0, 0.05 + aa.x * 5.0, fract(f.x * 5.0 + 0.5 * mod(floor(by), 2.0))));
      deco *= 1.0 - 0.075 * bj * det;                                                             // 清水磚的磚縫
      deco = mix(deco, BR, 0.42 * (1.0 - smoothstep(0.04, 0.05 + aa.y, f.y)) * mid);               // 紅磚腰線
      deco = mix(deco, BR, 0.55 * wBox(f, vec2(lo.x - 0.06, hi.y + 0.02), vec2(hi.x + 0.06, hi.y + 0.09), aa) * mid);   // 窗楣
      if (ground && hc < 0.5) {                                                                   // 石庫門：石框、黑漆門、半圓的門楣
        lo = vec2(0.37, 0.0); hi = vec2(0.63, 0.64); door = 1.0; sillOn = 0.0; frameW = 0.055; frameC = min(wall * 1.16, vec3(1.0));
        float pr = distance(f, vec2(0.5, 0.70)), ped = (1.0 - smoothstep(0.20 - aa.x, 0.20 + aa.x, pr)) * step(0.70, f.y);
        deco = mix(deco, mix(BR, frameC, smoothstep(0.14, 0.16, pr)), ped * mid);
      }
    }
    if (st < 2.5 || (st > 4.5 && st < 5.5)) {            // ── 牆面的材質：每棟樓依 seed 是小口磚、清水紅磚、分格的板材或抹灰其中一種；再加雨水往下流的髒痕和大片的深淺
      vec2 sp = vec2(dot(vWPos.xz, vec2(-vWN.z, vWN.x)), vWPos.y); float mt = fract(seed * 0.377 + 0.21);
      if (mt < 0.30) { deco *= 1.0 - 0.07 * wGrid(sp * vec2(4.2, 8.4), 0.07) * det; }
      else if (mt < 0.48 && st < 1.5) { vec2 bp = sp * vec2(4.0, 13.0); bp.x += 0.5 * mod(floor(bp.y), 2.0); deco = mix(deco, deco * vec3(1.05, 0.90, 0.84), 0.55); deco *= 1.0 - 0.10 * wGrid(bp, 0.08) * det + 0.07 * (wHash(floor(bp)) - 0.5) * det; }
      else if (mt < 0.70) { deco *= 1.0 - 0.06 * wGrid(vec2(sp.x * 0.42, f.y + 0.5), 0.012) * mid; }
      else { deco *= 0.97 + 0.05 * wNoise(sp * 3.1 + seed); }
      deco *= 1.0 - 0.09 * smoothstep(0.52, 0.86, wNoise(vec2(sp.x * 1.6 + seed, sp.y * 0.11))) * mid;
      deco *= 0.95 + 0.09 * wNoise(sp * 0.27 + seed * 0.7);
    }
    if (parapet) { lo = vec2(2.0); hi = vec2(3.0); sillOn = 0.0; frameW = 0.0; door = 0.0; balc = false; res = false; glassy = false; deco = wall * (1.0 + 0.09 * smoothstep(0.19, 0.21 + aa.y, f.y) * mid - 0.10 * wBox(f, vec2(-1.0, 0.15), vec2(2.0, 0.19), aa) * det); }   // 女兒牆：不開窗，上緣一道壓頂
    g = clamp((f - lo) / (hi - lo), 0.0, 1.0);
    float win = wWin(f, lo, hi, aa, arch), cover = parapet ? 0.0 : (hi.x - lo.x) * (hi.y - lo.y);
    winM = mix(win, cover, far);
    if (frameW > 0.0) deco = mix(deco, frameC, clamp(wWin(f, lo - frameW, hi + frameW, aa, arch) - win, 0.0, 1.0) * det);
    if (st > 3.5 && st < 4.5) deco *= 1.0 - 0.12 * wBox(f, vec2(0.465, hi.y), vec2(0.535, hi.y + 0.09), aa) * det * (1.0 - arch);   // 拱心石
    float sill = wBox(f, vec2(lo.x - 0.05, lo.y - 0.078), vec2(hi.x + 0.05, lo.y - 0.03), aa) * det * sillOn;
    deco = mix(deco, min(wall * 1.15, vec3(1.0)), sill);
    deco *= 1.0 - 0.16 * wBox(f, vec2(lo.x - 0.05, lo.y - 0.12), vec2(hi.x + 0.05, lo.y - 0.078), aa) * det * sillOn;
    /* 玻璃：牆色壓暗；上緣與左側有內凹的陰影；映一點天色 */
    vec3 gcol = mix(wall, wall * gl, glassK);
    gcol *= 1.0 - 0.34 * max(smoothstep(0.84, 1.0, g.y), 1.0 - smoothstep(0.0, 0.10, g.x)) * det * (1.0 - float(glassy));
    gcol = mix(gcol, uSkyCol * 0.5, (0.08 + 0.14 * g.y) * (1.0 - uNight) * mid);
    float curtain = 0.0;
    if (res && door < 0.5) {
      if (h3 < 0.36) curtain = (h2 < 0.5 ? step(g.x, 0.40) : step(0.60, g.x)) * 0.8;                 // 拉了一半的窗簾
      else if (h3 > 0.88) curtain = 0.55 + 0.3 * step(0.5, fract(g.y * 9.0));                       // 百葉
      gcol = mix(gcol, wall * vec3(0.92, 0.89, 0.84), curtain * det);
      mull = max(1.0 - smoothstep(0.022, 0.022 + aa.x * 1.5, abs(f.x - 0.5)), (1.0 - smoothstep(0.016, 0.016 + aa.y * 1.5, abs(g.y - 0.64))) * (1.0 - float(balc)));
    } else if (st > 1.5 && st < 2.5) {
      mull = max(1.0 - smoothstep(0.012, 0.012 + aa.x * 1.5, abs(g.x - 0.3333)), 1.0 - smoothstep(0.012, 0.012 + aa.x * 1.5, abs(g.x - 0.6667)));
    } else if (st > 3.5 && st < 4.5 && !ground) {
      mull = max(1.0 - smoothstep(0.02, 0.02 + aa.x * 1.5, abs(f.x - 0.5)), 1.0 - smoothstep(0.016, 0.016 + aa.y * 1.5, abs(g.y - 0.66)));
    } else if (st > 5.5 && door < 0.5) {
      mull = max(1.0 - smoothstep(0.022, 0.022 + aa.x * 1.5, abs(f.x - 0.5)), 1.0 - smoothstep(0.018, 0.018 + aa.y * 1.5, abs(g.y - 0.5)));
    }
    float spand = 0.0;
    if (glassy) {                                        // 帷幕：每片玻璃深淺略有不同、樓板位置是不透明的窗間牆、依視角映天空
      gcol *= 0.93 + 0.14 * h1;
      spand = 1.0 - smoothstep(0.22, 0.24 + aa.y, f.y);
      gcol = mix(gcol, wall * 0.50, spand * 0.8);
      float fr = pow(1.0 - abs(dot(normalize(cameraPosition - vWPos), normalize(vWN))), 2.5);
      gcol = mix(gcol, uSkyCol * 0.8, (0.14 + 0.50 * fr) * (1.0 - 0.75 * uNight));
      gcol *= 1.0 - 0.30 * (1.0 - smoothstep(0.010, 0.012 + aa.y * 1.5, abs(f.y - 0.24))) * det;   // 橫向的鋁框
      float cv = fract(seed * 0.531 + 0.07);                                                        // 帷幕的花樣：直向鰭片／每四層一條深色腰帶／斜撐網格／素面
      if (cv < 0.28) gcol *= 1.0 - 0.34 * (1.0 - smoothstep(0.03, 0.06 + aa.x, min(f.x, 1.0 - f.x))) * mid;
      else if (cv < 0.50) gcol = mix(gcol, wall * 0.60, 0.7 * step(mod(cell.y, 4.0), 0.5) * mid);
      else if (cv < 0.64) { float dg = abs(fract((cell.x + f.x) * 0.25 + (cell.y + f.y) * 0.25) - 0.5), dg2 = abs(fract((cell.x + f.x) * 0.25 - (cell.y + f.y) * 0.25) - 0.5); gcol = mix(gcol, min(wall * 1.3, vec3(1.0)), (1.0 - smoothstep(0.015, 0.05, min(dg, dg2))) * 0.8 * mid); }
    }
    gcol = mix(gcol, frameC, mull * det * (1.0 - door));
    if (door > 0.5) { gcol = mix(doorC, doorC * 1.5, (1.0 - smoothstep(0.008, 0.012 + aa.x, abs(f.x - 0.5))) * det); }
    if (st > 4.5 && st < 5.5 && ground && !parapet) {    // 店面：櫥窗裡的陳列、中間的門
      float goods = step(0.45, wHash(vec2(floor(f.x * 9.0), cell.x + seed))) * (1.0 - smoothstep(0.25, 0.55, g.y));
      gcol = mix(gcol, wall * vec3(0.80, 0.74, 0.66), 0.40 * goods * det);
      gcol = mix(gcol, frameC, max(1.0 - smoothstep(0.010, 0.012 + aa.x * 1.5, abs(f.x - 0.36)), 1.0 - smoothstep(0.010, 0.012 + aa.x * 1.5, abs(f.x - 0.64))) * det * step(mod(cell.x, 2.0), 0.5));
    }
    diffuseColor.rgb = mix(mix(deco, gcol, win), mix(wall, wall * gl, cover * glassK), far);
    /* 蓋在窗前面的東西：陽台、冷氣機、招牌、遮陽棚 */
    if (balc) {
      float slab = wBox(f, vec2(0.04, 0.0), vec2(0.96, 0.05), aa), cap = wBox(f, vec2(0.05, 0.31), vec2(0.95, 0.345), aa), panel = wBox(f, vec2(0.06, 0.05), vec2(0.94, 0.31), aa);
      vec3 pc = wall * (hb < 0.5 ? 0.97 : 1.04) * (1.0 - 0.10 * step(0.5, fract(f.x * 14.0)) * det);
      diffuseColor.rgb = mix(diffuseColor.rgb, pc, panel * 0.92 * mid); diffuseColor.rgb = mix(diffuseColor.rgb, min(wall * 1.12, vec3(1.0)), max(slab, cap) * mid);
      front = max(front, max(panel, max(slab, cap)) * mid);
    }
    if (res && !ground && hc < 0.40 && fl < nfl - 1.5 + step(nfl, 0.5) * 999.0) diffuseColor.rgb *= 1.0 - 0.15 * smoothstep(0.90, 1.0, f.y) * det;      // 上一層陽台的影子
    if (res && !balc && !ground && h2 > 0.80) {          // 冷氣室外機
      float ac = wBox(f, vec2(0.815, 0.31), vec2(0.965, 0.455), aa), acg = wBox(f, vec2(0.835, 0.335), vec2(0.945, 0.43), aa);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.61, 0.60) * (1.0 - 0.25 * acg), ac * det);
      diffuseColor.rgb *= 1.0 - 0.16 * wBox(f, vec2(0.815, 0.275), vec2(0.965, 0.31), aa) * det;
    }
    if (st > 4.5 && st < 5.5 && ground) {
      float sid = floor(cell.x * 0.5), hs = wHash(vec2(sid * 1.9 + 0.7, seed * 2.31));
      vec3 sc = wAccent(hs) * 0.92;
      float sb = wBox(f, vec2(-0.01, 0.80), vec2(1.01, 0.975), aa);
      float txt = wBox(f, vec2(0.16, 0.852), vec2(0.84, 0.925), aa) * step(0.32, fract(f.x * 6.0 + hs * 5.0)) * step(0.2, wHash(vec2(floor(f.x * 6.0 + hs * 5.0), cell.x)));
      diffuseColor.rgb = mix(diffuseColor.rgb, sc, sb * mid); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86), txt * det * 0.85);
      wEmis += sc * sb * mid * uNight * uLit.z * 0.75;
      if (hs > 0.42) {                                   // 遮陽棚（條紋）
        float aw = wBox(f, vec2(-0.01, 0.66), vec2(1.01, 0.80), aa);
        vec3 ac2 = mix(sc * 0.82, vec3(0.80), 0.55 * step(0.5, fract(f.x * 5.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, ac2 * (0.82 + 0.18 * smoothstep(0.66, 0.80, f.y)), aw * mid); front = max(front, aw * mid);
        diffuseColor.rgb *= 1.0 - 0.18 * wBox(f, vec2(-0.01, 0.60), vec2(1.01, 0.66), aa) * det;
      }
      front = max(front, sb * mid);
    }
    float lf = cls < 1.5 ? uLit.x : cls < 2.5 ? uLit.y : cls < 3.5 ? uLit.z : 0.14;
    if (st > 4.5 && st < 5.5 && ground) lf = max(lf, uLit.z);
    float on = mix(step(h1, lf), lf, far);
    /* 遠看時一格窗不到一個像素：顏色、亮度都收斂成平均值並壓暗，整面牆是安靜的微光而不是雜點 */
    vec3 wc = mix(mix(uLampCol, vec3(0.80, 0.90, 1.0), step(0.84, h2)), mix(uLampCol, vec3(0.80, 0.90, 1.0), 0.16), far);
    wEmis += wc * winM * on * mix(0.5 + 0.5 * h3, 0.75, far) * uNight * emisK * mix(1.0, 0.55, far) * (1.0 - door) * (1.0 - front * (1.0 - far)) * (1.0 - 0.9 * spand * (1.0 - far)) * (1.0 - 0.35 * curtain * det);
    if (nfl > 13.5 && nfl < 252.0 && st > 1.5 && st < 3.5) {                                        // ── 高樓的夜景燈：樓頂一圈燈帶；有的樓每隔幾個開間一條直的燈線；少數幾棟整面是慢慢流動的彩色光
      float hk = fract(seed * 0.731 + 0.17), hm2 = fract(seed * 0.413 + 0.29);
      vec3 lc = hk < 0.30 ? vec3(1.0, 0.86, 0.62) : hk < 0.50 ? vec3(0.75, 0.90, 1.0) : hk < 0.68 ? vec3(0.35, 0.85, 1.0) : hk < 0.84 ? vec3(1.0, 0.45, 0.75) : vec3(0.55, 1.0, 0.70);
      if (parapet) { wEmis += lc * uNight * 1.5 * smoothstep(0.10, 0.20, f.y) * (0.55 + 0.45 * mid); diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.25, vec3(1.0)), smoothstep(0.10, 0.20, f.y) * 0.5); }
      else if (hm2 < 0.24) wEmis += lc * uNight * 0.95 * step(mod(cell.x, 4.0), 0.5) * (1.0 - smoothstep(0.0, 0.04 + aa.x, f.x)) * (1.0 - 0.5 * far);
      else if (hm2 > 0.86 && glassy) { float wv = smoothstep(0.50, 0.95, sin(vWPos.y * 0.085 - uTimeW * 0.55 + seed) * 0.5 + 0.5); vec3 mc = 0.55 + 0.45 * cos(6.2831 * (uTimeW * 0.012 + seed * 0.13 + vec3(0.0, 0.33, 0.67))); wEmis += mc * wv * uNight * 0.32 * (1.0 - 0.5 * spand); }
    } else if (parapet && st > 1.5 && st < 2.5 && fract(seed * 0.289 + 0.4) > 0.66 && mod(cell.x + floor(seed * 0.1), 6.0) < 2.5) {   // ── 中層辦公樓女兒牆上的招牌字（一排亮的方塊字）
      vec3 sc2 = wAccent(fract(seed * 0.37 + 0.2)); float sg = wBox(f, vec2(0.10, 0.22), vec2(0.90, 0.86), aa) * step(0.35, wHash(vec2(floor(f.x * 5.0), cell.x + seed))) * mid;
      diffuseColor.rgb = mix(diffuseColor.rgb, sc2, sg * 0.9); wEmis += sc2 * sg * uNight * 1.4;
    }
    if (uSunCol.r + uSunCol.g > 0.02) {                  // 玻璃上的太陽反光：鏡頭、太陽、玻璃的角度對上時那片窗會亮；每扇窗的角度差一點點，所以是零零星星地閃
      vec3 Vd = normalize(cameraPosition - vWPos), Nn = normalize(vWN + (vec3(h1, h2, h3) - 0.5) * 0.05);
      float sg = pow(max(dot(reflect(-Vd, Nn), uSunDir), 0.0), 70.0);
      wEmis += uSunCol * sg * winM * (glassy ? 2.6 : 1.4) * (1.0 - 0.6 * far) * (1.0 - door);
    }
  } else if (st > 17.5 && st < 18.5 && abs(upf) < 0.5) {  // ── 石牆（城堡）：錯縫的石塊、窄長的箭窗
    vec2 sp = vUv2 * vec2(3.0, 4.0); sp.x += 0.5 * mod(floor(sp.y), 2.0);
    vec2 sa2 = fwidth(sp); float sd = 1.0 - smoothstep(0.06, 0.38, max(sa2.x, sa2.y));
    diffuseColor.rgb *= 1.0 - 0.12 * wGrid(sp, 0.05) * sd + 0.06 * (wHash(floor(sp) + seed) - 0.5) * sd;
    vec2 cell = floor(vUv2 + 0.0005), f = fract(vUv2);
    if (cell.y > 0.5 && mod(cell.x + cell.y, 2.0) < 0.5) {
      float far = clamp(max(aa.x, aa.y) * 2.2 - 0.12, 0.0, 1.0), slit = wWin(f, vec2(0.42, 0.24), vec2(0.58, 0.78), aa, 1.0) * (1.0 - far);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.30, slit);
      wEmis += uLampCol * slit * step(wHash(cell + seed * 1.37), 0.55) * uNight * 1.2;
    }
  } else if (st > 18.5 && st < 19.5 && abs(upf) < 0.5) {  // ── 胡同的灰磚牆：一皮一皮的磚，零星幾扇木格小窗
    vec2 bp = vec2(vUv2.x * 8.0, vWPos.y / 0.26); bp.x += 0.5 * mod(floor(bp.y), 2.0);
    vec2 ba = fwidth(bp); float bd = 1.0 - smoothstep(0.10, 0.55, max(ba.x, ba.y));
    diffuseColor.rgb *= 1.0 - 0.10 * wGrid(bp, 0.06) * bd + 0.05 * (wHash(floor(bp) + seed) - 0.5) * bd;
    vec2 cell = floor(vUv2 + 0.0005), f = fract(vUv2);
    if (wHash(cell + seed * 1.37) < 0.5) {
      float far = clamp(max(aa.x, aa.y) * 2.2 - 0.12, 0.0, 1.0), w = wWin(f, vec2(0.28, 0.40), vec2(0.72, 0.76), aa, 0.0) * (1.0 - far);
      vec3 gl = mix(vec3(0.17, 0.14, 0.12), vec3(0.40, 0.19, 0.14), wGrid(f * vec2(9.0, 7.0), 0.11));
      diffuseColor.rgb = mix(diffuseColor.rgb, gl, w);
      wEmis += uLampCol * w * step(wHash(cell * 1.31 + seed), uLit.x) * uNight * 0.9;
    }
  } else if (st > 19.5 && st < 20.5 && abs(upf) < 0.5) {  // ── 殿身（整面牆只有一層，v：0 牆腳→1 簷口）：紅柱、槅扇窗、窗下的灰磚檻牆、簷下青綠彩畫、牆腳一道石階。seed 7＝整面都是彩畫（重簷之間那一段）
    vec2 f = fract(vUv2 - 0.0005); float far = clamp(max(aa.x, aa.y) * 2.2 - 0.12, 0.0, 1.0);
    vec3 red = diffuseColor.rgb;
    float allB = step(6.5, seed) * step(seed, 7.5), bandY = mix(0.76, 0.0, allB);
    float col = 1.0 - smoothstep(0.045, 0.045 + aa.x, min(f.x, 1.0 - f.x));
    float band = smoothstep(bandY - aa.y, bandY + aa.y, f.y), base = (1.0 - smoothstep(0.05, 0.05 + aa.y, f.y)) * (1.0 - allB);
    float sill = (1.0 - smoothstep(0.23, 0.23 + aa.y, f.y)) * (1.0 - col) * (1.0 - allB);
    float door = wBox(f, vec2(0.10, 0.26), vec2(0.90, 0.73), aa) * (1.0 - far * 0.6);
    vec3 lat = mix(red * 0.50, red * 0.84, wGrid(f * vec2(8.0, 9.0), 0.16) * (1.0 - far));
    float by = (f.y - bandY) / (1.0 - bandY);
    vec3 beam = mix(vec3(0.12, 0.26, 0.43), vec3(0.15, 0.40, 0.30), step(0.5, fract(f.x * 2.0 + 0.25)));
    beam = mix(beam, vec3(0.80, 0.64, 0.27), max(wGrid(vec2(f.x * 6.0, by * 3.0), 0.09), smoothstep(0.40, 0.45, abs(by - 0.5))) * (1.0 - far) * 0.8);
    beam = mix(beam, vec3(0.19, 0.33, 0.38), far);
    diffuseColor.rgb = mix(mix(red, lat, door), red * 0.94, col);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.61, 0.61) * (0.93 + 0.12 * wHash(floor(vec2(vUv2.x * 9.0, f.y * 24.0)))), sill * 0.94);
    diffuseColor.rgb = mix(diffuseColor.rgb, beam, band);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.73, 0.69), base);
  } else if (st > 20.5 && st < 21.5 && abs(upf) < 0.5) {  // ── 紅牆／城台：抹灰的牆面有深有淺，牆腳一圈灰石
    diffuseColor.rgb *= 0.95 + 0.09 * wNoise(vec2(vUv2.x * 2.3 + seed, vWPos.y * 0.45));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.60, 0.58), (1.0 - smoothstep(0.95, 1.05, vWPos.y)) * 0.9);
  } else if (st > 21.5 && st < 22.5 && abs(upf) < 0.5) {  // ── 漢白玉台基（v：一層台基 0→1）：上緣是欄板和望柱，下面是須彌座的幾道線
    vec2 f = fract(vUv2 - 0.0005); float far = clamp(max(aa.x, aa.y) * 2.2 - 0.12, 0.0, 1.0);
    float rail = smoothstep(0.62 - aa.y, 0.62 + aa.y, f.y), post = 1.0 - smoothstep(0.07, 0.07 + aa.x, min(f.x, 1.0 - f.x));
    float open = wBox(f, vec2(0.16, 0.70), vec2(0.84, 0.90), aa) * (1.0 - far);
    diffuseColor.rgb *= 1.0 - 0.13 * rail * (1.0 - post) * open - 0.08 * (1.0 - rail) * (1.0 - smoothstep(0.0, 0.05 + aa.y, abs(f.y - 0.30))) - 0.06 * (1.0 - smoothstep(0.0, 0.03 + aa.y, abs(f.y - 0.62)));
  } else if (st > 15.5 && st < 16.5) {                   // ── 平屋頂：防水層的分格（uv 是公尺）
    vec2 rp = vUv2 / 3.2, ra = fwidth(rp); float rd = 1.0 - smoothstep(0.08, 0.50, max(ra.x, ra.y));
    diffuseColor.rgb *= 0.90 * (1.0 - 0.11 * wGrid(rp, 0.022) * rd + 0.045 * (wHash(floor(rp) + seed) - 0.5) * rd);
  } else if (st > 22.5 && st < 23.5) {                   // ── 筒瓦屋頂：順著坡面一條一條的瓦壟（照水平方向的切線排），再疊一點橫的瓦縫
    vec2 hn = vWN.xz; float hl = length(hn);
    if (hl > 0.03) {
      vec2 tg = vec2(-hn.y, hn.x) / hl; float tu = dot(vWPos.xz, tg) / 0.46, ta = fwidth(tu), td = 1.0 - smoothstep(0.22, 0.8, ta);
      float rib = abs(fract(tu) - 0.5) * 2.0;
      diffuseColor.rgb *= 1.0 + (0.09 - 0.25 * smoothstep(0.3, 1.0, rib)) * td - 0.04 * (1.0 - td);
      float ty = vWPos.y / 0.36, tb = fwidth(ty); diffuseColor.rgb *= 1.0 - 0.06 * (1.0 - smoothstep(0.0, 0.3 + tb, fract(ty))) * (1.0 - smoothstep(0.22, 0.8, tb));
    }
  } else if (st > 16.5 && st < 17.5) {                   // ── 斜屋頂：一排一排的瓦（照高度畫）
    float ty = vWPos.y / 0.42, ta = fwidth(ty), td = 1.0 - smoothstep(0.22, 0.85, ta);
    diffuseColor.rgb *= 1.0 - (0.17 * (1.0 - smoothstep(0.0, 0.24 + ta, fract(ty))) - 0.05 * (wHash(vec2(floor(ty), seed)) - 0.5)) * td;
  } else if (st > 6.5 && st < 7.5) {                     // ── 樹葉：一叢一叢的深淺、葉尖偏黃綠、樹冠底面暗，逆光時邊緣透一點光
    float c1 = wNoise(vWPos.xz * 2.1 + vWPos.y * 1.7), c2 = wNoise(vWPos.xz * 6.3 - vWPos.y * 4.9), ld = 1.0 - smoothstep(0.05, 0.5, fwidth(vWPos.y) * 6.3);
    float clump = mix(0.5, c1 * 0.62 + c2 * 0.38, 0.35 + 0.65 * ld);
    diffuseColor.rgb *= (0.76 + 0.46 * clump) * mix(0.74, 1.0, smoothstep(-0.7, 0.25, upf));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.13, 1.10, 0.78), smoothstep(0.58, 0.9, clump) * 0.55);
    wEmis += diffuseColor.rgb * uSunCol * pow(max(dot(normalize(vWPos - cameraPosition), uSunDir), 0.0), 5.0) * 0.22;
  } else if (st > 23.5 && st < 24.5) {                   // ── 樹皮：直的裂紋；seed 1＝梧桐（一塊一塊剝落的斑）、2＝棕櫚（一圈一圈的環）、3＝竹（竹節）
    float hx = dot(vWPos.xz, vec2(-vWN.z, vWN.x));
    if (seed < 0.5) diffuseColor.rgb *= 0.80 + 0.34 * wNoise(vec2(hx * 16.0, vWPos.y * 1.3));
    else if (seed < 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.74, 0.80, 0.70), smoothstep(0.45, 0.6, wNoise(vec2(hx * 5.0, vWPos.y * 2.6))));
    else diffuseColor.rgb *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.22, fract(vWPos.y * (seed < 2.5 ? 2.6 : 1.4))));
  } else if (st > 9.5 && st < 10.5) {                    // ── 人行道、廣場：地磚（一區是方磚、一區是錯縫的長條磚），加一點水漬和零星的孔蓋
    vec2 pr = vec2(vWPos.x * uRot.x + vWPos.z * uRot.y, vWPos.z * uRot.x - vWPos.x * uRot.y), pp = pr / 1.2, pa = fwidth(pp); float pd = 1.0 - smoothstep(0.10, 0.42, max(pa.x, pa.y));
    float kind2 = step(0.5, wHash(floor(pr / 46.0)));
    vec2 hp = pr / vec2(0.6, 0.3); hp.x += 0.5 * mod(floor(hp.y), 2.0); vec2 ha = fwidth(hp); float hd = 1.0 - smoothstep(0.14, 0.5, max(ha.x, ha.y));
    diffuseColor.rgb *= mix(1.0 - 0.075 * wGrid(pp, 0.03) * pd + 0.04 * (wHash(floor(pp)) - 0.5) * pd, 1.0 - 0.07 * wGrid(hp, 0.05) * hd + 0.06 * (wHash(floor(hp)) - 0.5) * hd, kind2);
    diffuseColor.rgb *= 0.95 + 0.08 * wNoise(pr * 0.21);
    vec2 mc = pr / 17.0, mf = fract(mc); float mh = wHash(floor(mc) + 4.7), md = length((mf - vec2(0.3 + 0.4 * mh, 0.35 + 0.3 * fract(mh * 7.3))) * 17.0);
    if (mh > 0.72) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.20, 0.21) * (0.8 + 0.4 * wGrid(pr * 7.0, 0.2)), (1.0 - smoothstep(0.30, 0.34, md)) * pd);
  } else if (st > 7.5 && st < 8.5) {                     // ── 柏油：顆粒與大片的深淺
    vec2 rp = vWPos.xz * 2.4, ra = fwidth(rp); float rd = 1.0 - smoothstep(0.3, 1.3, max(ra.x, ra.y));
    diffuseColor.rgb *= 1.0 + 0.055 * (wHash(floor(rp)) - 0.5) * rd - 0.05 * wNoise(vWPos.xz * 0.09);
    float nr = 1.0 - smoothstep(0.03, 0.14, max(fwidth(vWPos.x), fwidth(vWPos.z)));   // 近看才有的：補過的方塊、裂縫、孔蓋
    vec2 q9 = vWPos.xz / 11.0, qf = fract(q9); float ph = wHash(floor(q9) + 1.3);
    diffuseColor.rgb *= 1.0 - 0.10 * step(0.80, ph) * step(0.18, qf.x) * step(qf.x, 0.22 + 0.5 * ph) * step(0.3, qf.y) * step(qf.y, 0.62) * nr;
    diffuseColor.rgb *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.010, abs(wNoise(vWPos.xz * 0.55) - 0.5))) * nr;
    vec2 m9 = vWPos.xz / 23.0, mf2 = fract(m9); float mh2 = wHash(floor(m9) + 8.1), md2 = length((mf2 - vec2(0.3 + 0.4 * mh2, 0.3 + 0.4 * fract(mh2 * 5.7))) * 23.0);
    if (mh2 > 0.55) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.13, 0.14) * (0.8 + 0.5 * wGrid(vWPos.xz * 6.0, 0.22)), (1.0 - smoothstep(0.36, 0.40, md2)) * nr);
  } else if (st > 10.5 && st < 11.5) {                   // ── 草地：深淺的斑駁
    vec2 gp = vWPos.xz * 1.6, ga = fwidth(gp); float gd = 1.0 - smoothstep(0.3, 1.3, max(ga.x, ga.y));
    diffuseColor.rgb *= 0.93 + 0.11 * wNoise(vWPos.xz * 0.08) + 0.07 * (wHash(floor(gp)) - 0.5) * gd;
  } else if (st > 8.5 && st < 9.5) {
    float dash = step(0.5, fract(vUv2.y / 7.0)), far = clamp(fwidth(vUv2.y) * 0.22, 0.0, 1.0);
    diffuseColor.rgb = mix(uRoadCol, diffuseColor.rgb, mix(dash, 0.45, far) * 0.9);
  } else if (st > 14.5 && st < 15.5) {
    float bar = step(0.5, fract(vUv2.x)), far = clamp(fwidth(vUv2.x) * 1.4, 0.0, 1.0);
    diffuseColor.rgb = mix(uRoadCol, diffuseColor.rgb, mix(bar, 0.5, far) * 0.92);
  } else if (st > 11.5 && st < 12.5) {                   // ── 招牌：底色壓深，上面一格一格亮的字（筆畫是亂數的小方塊，遠看收斂成一片光）
    float hx = dot(vWPos.xz, vec2(-vWN.z, vWN.x)), cy = fract(vWPos.y / 1.15), cxh = fract(hx / 1.15 + 0.5);
    float fa = (1.0 - smoothstep(0.08, 0.4, fwidth(vWPos.y) * 3.6)) * step(abs(upf), 0.5);
    float glyph = step(0.13, cy) * step(cy, 0.87) * step(0.12, cxh) * step(cxh, 0.88);
    float stroke = step(0.42, wHash(floor(vec2(hx * 3.6, vWPos.y * 3.6)) + seed));
    vec3 base = diffuseColor.rgb;
    diffuseColor.rgb = mix(base, mix(base * 0.42, mix(base, vec3(1.0), 0.8), glyph * stroke), fa);
    wEmis += diffuseColor.rgb * uNight * 1.7;
  } else if (st > 24.5 && st < 25.5) {                   // ── 樓面上的大螢幕：幾秒換一個畫面的大色塊，近看有一格一格的燈珠；白天也是亮的
    float hx = dot(vWPos.xz, vec2(-vWN.z, vWN.x)); vec2 sp = vec2(hx, vWPos.y);
    float sc = floor(uTimeW * 0.22 + seed * 0.37), n1 = wNoise(sp * 0.13 + vec2(sc * 7.3 + seed, uTimeW * 0.05)), n2 = wNoise(sp * 0.42 - vec2(uTimeW * 0.16, sc * 3.1));
    vec3 a = diffuseColor.rgb, col = mix(mix(a, a.gbr, smoothstep(0.38, 0.62, n1)), vec3(1.0), smoothstep(0.6, 0.78, n2) * 0.75);
    float fa = 1.0 - smoothstep(0.05, 0.3, fwidth(vWPos.y) * 3.0), px = step(0.2, fract(sp.x * 2.5)) * step(0.2, fract(sp.y * 2.5));
    col *= mix(1.0, 0.62 + 0.38 * px, fa) * step(abs(upf), 0.5);
    diffuseColor.rgb = col * 0.55; wEmis += col * (0.42 + uNight * 1.25);
  }
  else if (st > 13.5 && st < 14.5) {                   // ── 湖面、池水：兩層會動的細波、越斜看越映天色、對著太陽的那一片有碎光，入夜映一點岸上的燈
    vec3 Vw = normalize(cameraPosition - vWPos);
    float rp = wNoise(vWPos.xz * vec2(0.22, 0.6) + vec2(uTimeW * 0.35, uTimeW * 0.12)) * 0.6 + wNoise(vWPos.xz * vec2(0.9, 1.7) - vec2(uTimeW * 0.5, 0.0)) * 0.4;
    float fr2 = pow(1.0 - max(Vw.y, 0.0), 3.0);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.84 + 0.28 * rp), uSkyCol, clamp(0.46 + 0.46 * fr2 + 0.12 * (rp - 0.5), 0.0, 0.94));
    vec3 Nr = normalize(vec3((rp - 0.5) * 0.35, 1.0, (wNoise(vWPos.zx * 0.7 + uTimeW * 0.3) - 0.5) * 0.35));
    wEmis += uSunCol * pow(max(dot(reflect(-Vw, Nr), uSunDir), 0.0), 90.0) * 1.6;
    if (uNight > 0.01) {                                                                               // 入夜：順著視線往遠處取樣岸上的燈，在水面拉成一條一條晃動的倒影
      vec2 vd = -normalize(Vw.xz + vec2(1e-4));
      float lr = texture2D(uHeight, (vWPos.xz + vd * 14.0) / uHSize + 0.5).a + texture2D(uHeight, (vWPos.xz + vd * 34.0) / uHSize + 0.5).a * 0.7 + texture2D(uHeight, (vWPos.xz + vd * 64.0) / uHSize + 0.5).a * 0.45;
      float gb = texture2D(uHeight, (vWPos.xz + vd * 40.0) / uHSize + 0.5).b;
      vec2 sq = vec2(dot(vWPos.xz, vec2(-vd.y, vd.x)) * 0.36, dot(vWPos.xz, vd) * 0.15);                // 倒影的紋路：橫向細、順著視線拉長的雜訊（不是規則的條紋）
      float stk = 0.26 + 0.74 * smoothstep(0.32, 0.84, wNoise(sq + vec2(uTimeW * 0.25, uTimeW * 0.6)) * 0.6 + wNoise(sq * vec2(2.3, 1.7) - vec2(0.0, uTimeW * 0.9)) * 0.4);
      vec3 rcol = mix(uLampCol, 0.55 + 0.45 * cos(6.2832 * (wNoise(vec2(dot(vWPos.xz, vec2(-vd.y, vd.x)) / 11.0, 3.7)) * 2.0 + vec3(0.0, 0.33, 0.67))), 0.34 * smoothstep(0.5, 0.75, lr));   // 燈很密的地方（招牌街）倒影帶一點彩色
      wEmis += rcol * uNight * (min(lr, 0.75) * 0.25 + smoothstep(0.05, 0.5, gb) * 0.10) * stk;
    }
  }
  if (abs(upf) < 0.5 && st < 6.5) diffuseColor.rgb *= mix(0.88, 1.0, smoothstep(0.0, 7.0, vWPos.y));   // 牆腳比較暗，樓才像站在地上
  if (cls > 3.5 && cls < 4.5) {                          // 洗牆燈：從下往上打、偏一側，越高越暗，背光的那幾面也暗——夜裡才看得出樓的形體，不是一整塊發亮
    float fy = mix(1.0, 0.42, smoothstep(3.0, 54.0, vWPos.y)), fn = clamp(0.64 + 0.36 * (vWN.x * 0.45 - vWN.z * 0.89), 0.0, 1.0);
    wEmis += vec3(1.0, 0.72, 0.40) * diffuseColor.rgb * uNight * uLit.w * 0.85 * fy * fn * (st > 17.5 ? 0.86 : 1.0);
  }
  else if (cls > 4.5 && cls < 5.5) wEmis += diffuseColor.rgb * uNight * uGlow * 1.25;
  else if (cls > 6.5 && cls < 7.5) {                     // 彩虹燈帶（廣州塔的鋼格）：顏色照高度和方位斜斜地排，慢慢往上流
    float rh = fract(vWPos.y / 130.0 + (vWPos.x - vWPos.z) / 80.0 - uTimeW * 0.012);
    vec3 rb = clamp(abs(fract(rh + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    wEmis += mix(vec3(1.0), rb, 0.82) * uNight * uGlow * 1.15;
  }
  bool roadish = (st > 7.5 && st < 10.5) || (st > 14.5 && st < 15.5);
  bool paved = st > 9.5 && st < 10.5;
  float puddle = (roadish || paved) && upf > 0.5 ? uWet * smoothstep(0.46, 0.66, wNoise(vWPos.xz * 0.33) * 0.7 + wNoise(vWPos.xz * 1.1) * 0.3) : 0.0;   // 積水：下過雨之後地上一灘一灘的
  if (roadish || paved) { diffuseColor.rgb *= 1.0 - (roadish ? 0.34 : 0.24) * uWet; diffuseColor.rgb = mix(diffuseColor.rgb, uSkyCol * 0.62, puddle * 0.55 * (1.0 - uNight)); wEmis += uSkyCol * uWet * 0.09 + uLampCol * uWet * uNight * 0.07; }
  float sn = uSnow * smoothstep(0.45, 0.85, upf) * (roadish ? 0.5 : 1.0) * (0.78 + 0.22 * wHash(floor(vWPos.xz * 0.45)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93), clamp(sn, 0.0, 1.0));
  vec2 huv = (vWPos.xz + vWN.xz * 9.0) / uHSize + 0.5;
  float inb = step(0.002, huv.x) * step(huv.x, 0.998) * step(0.002, huv.y) * step(huv.y, 0.998);
  float hb2 = texture2D(uHeight, huv).g * 127.5;
  float occ = clamp((min(hb2, vWPos.y + 40.0) - vWPos.y) / 26.0, 0.0, 1.0) * inb;
  diffuseColor.rgb *= 1.0 - 0.34 * occ * (2.0 - occ);
  if (uNight > 0.01 && upf > 0.5 && (roadish || (st > 10.5 && st < 11.5))) {   // 入夜後街上的光：樓多的地方（窗、店面、路燈）把地面染暖，公園深處與水邊是暗的
    float gl2 = texture2D(uHeight, vWPos.xz / uHSize + 0.5).b;
    wEmis += uLampCol * diffuseColor.rgb * uNight * (0.04 + 0.5 * smoothstep(0.02, 0.4, gl2)) * inb * (1.0 - 0.9 * smoothstep(3.0, 14.0, vWPos.y));   // 山坡上沒有街燈，不跟著亮
  }
  if (uNight > 0.01 && vWPos.y < 12.0 && !(st > 13.5 && st < 14.5)) {   // 街燈、招牌、燈籠照出來的一圈一圈的光：地面最亮，牆腳往上淡掉；下過雨的路面還會映出帶顏色的光
    float la = texture2D(uHeight, vWPos.xz / uHSize + 0.5).a * inb, lk = (upf > 0.5 ? 1.15 : 0.7) * (1.0 - smoothstep(1.5, 11.0, vWPos.y));
    wEmis += uLampCol * diffuseColor.rgb * uNight * la * lk;
    if (roadish || paved) wEmis += mix(uLampCol, wAccent(wHash(floor(vWPos.xz / 26.0))), 0.5) * uNight * la * (uWet * 0.7 + puddle * 1.6) * (0.5 + 0.5 * wNoise(vWPos.xz * vec2(0.9, 0.25)));
  }
  if (uCloudSh > 0.01) {   // 雲的影子：兩層很大的雜訊慢慢飄過整座城，晴時多雲的天一塊亮一塊暗
    float cs = wNoise(vWPos.xz * 0.0035 + vec2(uTimeW * 0.010, uTimeW * 0.004)) * 0.65 + wNoise(vWPos.xz * 0.011 - vec2(uTimeW * 0.016, 0.0)) * 0.35;
    float csh = uCloudSh * smoothstep(0.40, 0.58, cs); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.55, 0.64), csh);   // 雲影底下偏暗偏冷
  }
  if (uFwCol.r + uFwCol.g + uFwCol.b > 0.003) {   // 煙火炸開的那一下：朝著煙火的面被照亮，越遠越淡；湖面多一層碎碎的反光
    vec3 fd = uFwPos - vWPos; float fl = length(fd), ff = max(0.0, 1.0 - fl / 420.0), fn2 = clamp(dot(normalize(vWN), fd / max(fl, 1.0)) * 0.62 + 0.38, 0.0, 1.0);
    wEmis += diffuseColor.rgb * uFwCol * ff * ff * fn2;
    if (st > 13.5 && st < 14.5) wEmis += uFwCol * ff * ff * 0.9 * pow(wNoise(vWPos.xz * vec2(0.5, 1.5) + vec2(uTimeW * 0.5, uTimeW * 0.2)), 3.0);
  }
}
`;

function blur(src, n, r) { // 方框模糊（分離式、前綴和）
  const tmp = new Float32Array(n * n), out = new Float32Array(n * n), w = 2 * r + 1;
  for (let y = 0; y < n; y++) { let s = 0; const o = y * n; for (let x = -r; x <= r; x++) s += src[o + clamp(x, 0, n - 1)]; for (let x = 0; x < n; x++) { tmp[o + x] = s / w; s += src[o + Math.min(n - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < n; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, n - 1) * n + x]; for (let y = 0; y < n; y++) { out[y * n + x] = s / w; s += tmp[Math.min(n - 1, y + r + 1) * n + x] - tmp[Math.max(0, y - r) * n + x]; } }
  return out;
}

function mount(el, city, opts) {
  opts = opts || {};
  const Q = W3D.Q, def = city.def, PAL = D.PALETTE, SNOWBASE = city.ice && def.snowGround ? def.snowGround : 0;   // 會結冰的城市（哈爾濱）冬天地上一直有積雪
  const stage = W3D.stage(el, { fov: 36, near: 2, far: 9500, shadows: true, exposure: 1,
    controls: { minDist: 45, maxDist: 5200, minPolar: 0.08, maxPolar: 1.47, pan: true, damping: 8, zoomSpeed: 1.2, rotateSpeed: 0.75 } });
  const scene = stage.scene, camera = stage.camera, renderer = stage.renderer, rig = stage.rig;
  renderer.toneMapping = T.NeutralToneMapping;
  const fog = new T.FogExp2(0xdfe4e6, 0.0003); scene.fog = fog; scene.background = new T.Color(0xdfe4e6);
  const layers = { buildings: true, trails: true, transit: true, weather: true, crowd: true };

  // ---------- 共用 uniform ----------
  const hm = city.height, hn = hm.n, raw = new Float32Array(hn * hn); for (let i = 0; i < raw.length; i++) raw[i] = hm.data[i];
  const b1 = blur(blur(raw, hn, 2), hn, 2), b2 = blur(blur(raw, hn, 14), hn, 14), hdata = new Uint8Array(hn * hn * 4);
  /* alpha＝街燈光圖：每盞路燈、每個貼近地面的招牌／燈籠在圖上點一下，抹開成一圈一圈的光。入夜後地面、人行道、牆腳照這張圖變亮，水面也映這張圖 */
  const lraw = new Float32Array(hn * hn), lpx = (x, z, v) => { const i = Math.floor((x / hm.size + 0.5) * hn), j = Math.floor((z / hm.size + 0.5) * hn); if (i >= 0 && j >= 0 && i < hn && j < hn) lraw[j * hn + i] += v; };
  for (let i = 0; i < city.lamps.length; i += 4) lpx(city.lamps[i], city.lamps[i + 2], 255);
  for (let i = 0; i < city.glows.length; i += 8) if (city.glows[i + 1] < 16) lpx(city.glows[i], city.glows[i + 2], 90 + Math.min(12, Math.abs(city.glows[i + 6])) * 14);
  const lb = blur(blur(lraw, hn, 2), hn, 2);
  for (let i = 0; i < raw.length; i++) { hdata[i * 4] = raw[i]; hdata[i * 4 + 1] = Math.min(255, b1[i]); hdata[i * 4 + 2] = Math.min(255, b2[i] * 2.2); hdata[i * 4 + 3] = Math.min(255, lb[i] * 11); }
  const htex = new T.DataTexture(hdata, hn, hn, T.RGBAFormat, T.UnsignedByteType); htex.magFilter = T.LinearFilter; htex.minFilter = T.LinearFilter; htex.wrapS = htex.wrapT = T.ClampToEdgeWrapping; htex.colorSpace = T.NoColorSpace; htex.needsUpdate = true;
  const UN = {
    uTimeW: { value: 0 }, uWind: { value: 0.5 }, uHeight: { value: htex }, uHSize: { value: hm.size }, uNight: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uGlow: { value: 1 }, uCloudSh: { value: 0 },
    uLit: { value: new T.Vector4(0.3, 0.3, 0.8, 1) }, uRot: { value: new T.Vector2(Math.cos(def.warp.rot), Math.sin(def.warp.rot)) }, uLampCol: { value: hexc(PAL.lamp) }, uSkyCol: { value: new T.Color(0.6, 0.7, 0.8) }, uRoadCol: { value: hexc(PAL.road) },
    uFwPos: { value: new T.Vector3() }, uFwCol: { value: new T.Color(0, 0, 0) },   // 煙火炸開時照在城堡、湖面上的光（位置、顏色×亮度）
    uNearFade: { value: new T.Vector2(0.5, 1.5) }   // 貼近鏡頭的面在這段距離裡用抖動慢慢消掉（鏡頭掠過樹冠、牆角時不是被近平面一刀切開）
  };

  // ---------- 城市網格 ----------
  const m = city.mesh, geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(m.pos.subarray(0, m.n * 3), 3));
  geo.setAttribute('normal', new T.BufferAttribute(m.nor.subarray(0, m.n * 3), 3, true));
  geo.setAttribute('color', new T.BufferAttribute(m.col.subarray(0, m.n * 3), 3, true));
  geo.setAttribute('aUv', new T.BufferAttribute(m.uv.subarray(0, m.n * 2), 2));
  geo.setAttribute('aMat', new T.BufferAttribute(m.mat.subarray(0, m.n * 4), 4, false));
  geo.setIndex(new T.BufferAttribute(m.idx.subarray(0, m.ni), 1));
  geo.boundingSphere = new T.Sphere(new T.Vector3(0, 100, 0), 4600);
  const cmat = new T.MeshLambertMaterial({ vertexColors: true });
  cmat.userData.w3dKeep = true;
  cmat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, UN);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_HEAD + '#include <common>').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = pow(vColor.rgb, vec3(2.2));').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FRAG_HEAD + '#include <common>').replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += wEmis;');
  };
  cmat.customProgramCacheKey = () => 'wander-city-16';
  const cityMesh = new T.Mesh(geo, cmat); cityMesh.castShadow = true; cityMesh.receiveShadow = true; cityMesh.frustumCulled = false; cityMesh.matrixAutoUpdate = false; scene.add(cityMesh);

  // ---------- 光 ----------
  const sun = W3D.light.key({ pos: [300, 600, 200], target: [0, 0, 0], intensity: 2.6, area: 900, far: 6000, soft: 2 });
  const hemi = W3D.light.fill({ sky: '#dfe8f2', ground: '#b9b4ac', intensity: 1.4 });
  const fill = new T.DirectionalLight(0xffffff, 0.5);   // 補光（不投影）
  scene.add(sun); scene.add(sun.target); scene.add(hemi); scene.add(fill);
  renderer.shadowMap.autoUpdate = false;
  const sunDir = new T.Vector3(0.4, 0.7, 0.3).normalize(), shState = { x: 1e9, z: 1e9, area: 0, dx: 0, dy: 0, dz: 0 };

  // ---------- 天空 ----------
  const skyU = { uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uSunCol: { value: new T.Color() }, uSunDir: { value: new T.Vector3(0, 1, 0) }, uStars: { value: 0 }, uCloud: { value: 0.2 }, uTimeS: { value: 0 }, uMoonDir: { value: new T.Vector3(0.3, 0.6, -0.5).normalize() }, uMoon: { value: 0 } };
  UN.uSunDir = skyU.uSunDir; UN.uSunCol = skyU.uSunCol;   // 城市材質也要知道太陽在哪（玻璃反光）
  const sky = new T.Mesh(new T.SphereGeometry(8000, 32, 20), new T.ShaderMaterial({
    uniforms: skyU, side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uTop, uHor, uSunCol, uSunDir, uMoonDir; uniform float uStars, uCloud, uTimeS, uMoon; varying vec3 vDir;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ return vn(p) * 0.5 + vn(p * 2.03 + 7.1) * 0.27 + vn(p * 4.1 + 3.3) * 0.15 + vn(p * 8.3) * 0.08; }
      void main(){
        vec3 d = normalize(vDir); float h = max(d.y, 0.0);
        vec3 col = mix(uHor, uTop, 1.0 - pow(1.0 - h, 2.8));
        float sd = max(dot(d, uSunDir), 0.0);
        col += uSunCol * (pow(sd, 600.0) * 4.0 + pow(sd, 24.0) * 0.30 + pow(sd, 4.0) * 0.12);
        float md = max(dot(d, uMoonDir), 0.0); col += vec3(0.82, 0.88, 1.0) * uMoon * (smoothstep(0.99975, 0.99985, md) * 1.2 + pow(md, 60.0) * 0.12);
        vec2 cp = d.xz / (d.y + 0.16) * 1.25 + vec2(uTimeS * 0.004, uTimeS * 0.0016);
        float c = smoothstep(0.62 - uCloud * 0.62, 0.98 - uCloud * 0.45, fbm(cp)) * smoothstep(-0.02, 0.2, d.y);
        vec3 cc = mix(uHor * 1.04, mix(uTop, vec3(1.0), 0.72), 0.5 + 0.3 * h) * (1.0 - uCloud * 0.22);
        col = mix(col, cc, c * (0.5 + 0.45 * uCloud));
        vec2 sp = d.xz / (d.y + 0.35) * 190.0; float s = step(0.9965, h21(floor(sp))) * (0.55 + 0.45 * h21(floor(sp) + 3.7));
        col += vec3(s) * uStars * smoothstep(0.04, 0.45, d.y) * (1.0 - c);
        col += vec3(0.40, 0.25, 0.13) * uStars * (pow(1.0 - h, 9.0) * 0.4 + c * 0.08 * (1.0 - h));   // 入夜：城市的光把地平線和雲底染成暖色
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  sky.frustumCulled = false; sky.renderOrder = -100; scene.add(sky);

  // ---------- 水面 ----------
  const fogSelf = { value: 1 };   // 1＝各材質自己上霧；0＝開著後製，霧改由合成那一道照深度上（見 fx）
  const watU = { uFogOn: fogSelf, uWater: { value: hexc(PAL.water) }, uTop: skyU.uTop, uHor: skyU.uHor, uSunDir: skyU.uSunDir, uSunCol: skyU.uSunCol, uFogCol: { value: fog.color }, uFogD: { value: 0.0003 }, uLampCol: UN.uLampCol, uTimeS: skyU.uTimeS, uNight: UN.uNight, uHeight: UN.uHeight, uHSize: UN.uHSize, uRough: { value: 1 } };
  const water = new T.Mesh(new T.PlaneGeometry(11000, 11000), new T.ShaderMaterial({
    uniforms: watU, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform vec3 uWater, uTop, uHor, uSunDir, uSunCol, uFogCol, uLampCol; uniform float uTimeS, uFogD, uNight, uHSize, uRough, uFogOn; uniform sampler2D uHeight; varying vec3 vW;
      void main(){
        vec3 V = normalize(cameraPosition - vW); vec2 p = vW.xz; float t = uTimeS, dist = length(cameraPosition - vW), dk = clamp(120.0 / dist, 0.12, 1.0);
        float n1 = sin(p.x * 0.11 + t * 0.9) * cos(p.y * 0.09 - t * 0.7), n2 = sin(p.x * 0.31 - p.y * 0.27 + t * 1.7), n3 = sin(p.x * 0.83 + p.y * 0.71 + t * 2.3), n4 = cos(p.x * 0.13 - t * 0.8) * 0.5 + sin(p.y * 0.37 + t * 1.4) * 0.3;
        vec3 N = normalize(vec3((n1 * 0.5 + n2 * 0.3 + n3 * 0.2 * dk) * 0.09 * uRough, 1.0, (n4 + n3 * 0.2 * dk) * 0.09 * uRough));
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0); vec3 R = reflect(-V, N);
        vec3 skyRef = mix(uHor, uTop, clamp(R.y * 1.5, 0.0, 1.0));
        vec3 col = mix(uWater * mix(vec3(1.0), uHor * 1.25, 0.55), skyRef, 0.22 + 0.62 * fres);
        col += uSunCol * pow(max(dot(R, uSunDir), 0.0), 140.0) * 1.3;
        float glowf = texture2D(uHeight, p / uHSize + 0.5).b;
        float streak = smoothstep(0.03, 0.5, glowf) * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(p.x * 0.55 + sin(p.y * 0.045 + t * 0.6) * 2.4 + n2), 2.0));
        col *= 1.0 - 0.2 * streak * (1.0 - uNight);                                      // 白天：岸邊的樓倒映在水裡，靠岸的水比較深
        col += uLampCol * streak * uNight * 0.55;
        vec2 vd = -normalize(V.xz + vec2(1e-4));
        float la = texture2D(uHeight, (p + vd * 14.0) / uHSize + 0.5).a + texture2D(uHeight, (p + vd * 36.0) / uHSize + 0.5).a * 0.7 + texture2D(uHeight, (p + vd * 70.0) / uHSize + 0.5).a * 0.45;
        col += uLampCol * min(la, 1.3) * uNight * 0.6 * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(dot(p, vec2(-vd.y, vd.x)) * 0.7 + sin(dot(p, vd) * 0.21 + t * 0.9) * 1.1 + n2 * 1.6 + n3), 2.0)) * (0.7 + 0.3 * n1);   // 岸邊路燈的倒影：順著視線拉長
        float fg = 1.0 - exp(-uFogD * uFogD * dist * dist); col = mix(col, uFogCol, fg * uFogOn);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  water.rotation.x = -Math.PI / 2; water.position.y = -1.05; water.frustumCulled = false; scene.add(water);

  // ---------- 光點：路燈、招牌、地標燈、車燈 ----------
  const nL = city.lamps.length / 4, nG = city.glows.length / 8, CARS = Math.round(40 + 110 * Q.density), nP = nL + nG + CARS * 2 + 24;
  const gp = new Float32Array(nP * 3), gc = new Float32Array(nP * 3), gs = new Float32Array(nP), gr = new Float32Array(nP);
  const lampC = lin([0.93, 0.80, 0.60]);
  for (let i = 0; i < nL; i++) { gp[i * 3] = city.lamps[i * 4]; gp[i * 3 + 1] = city.lamps[i * 4 + 1]; gp[i * 3 + 2] = city.lamps[i * 4 + 2]; gc[i * 3] = lampC.r; gc[i * 3 + 1] = lampC.g; gc[i * 3 + 2] = lampC.b; gs[i] = city.lamps[i * 4 + 3] ? 5.5 : 7.5; gr[i] = 0.25 + ((i * 7919) % 100) / 100 * 0.6; }
  for (let i = 0; i < nG; i++) { const o = nL + i, g = city.glows, c = lin([g[i * 8 + 3] / 255, g[i * 8 + 4] / 255, g[i * 8 + 5] / 255]); gp[o * 3] = g[i * 8]; gp[o * 3 + 1] = g[i * 8 + 1]; gp[o * 3 + 2] = g[i * 8 + 2]; gc[o * 3] = c.r; gc[o * 3 + 1] = c.g; gc[o * 3 + 2] = c.b; gs[o] = g[i * 8 + 6]; gr[o] = 0.15 + (i % 10) / 10 * 0.5; }
  const glowGeo = new T.BufferGeometry(); glowGeo.setAttribute('position', new T.BufferAttribute(gp, 3)); glowGeo.setAttribute('aCol', new T.BufferAttribute(gc, 3)); glowGeo.setAttribute('aSize', new T.BufferAttribute(gs, 1)); glowGeo.setAttribute('aRand', new T.BufferAttribute(gr, 1));
  glowGeo.boundingSphere = new T.Sphere(new T.Vector3(), 6000);
  const glowU = { uTimeG: { value: 0 }, uNightG: { value: 0 }, uPx: { value: 800 }, uFogD: watU.uFogD, uFogOn: fogSelf };
  const glow = new T.Points(glowGeo, new T.ShaderMaterial({
    uniforms: glowU, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
    vertexShader: `attribute vec3 aCol; attribute float aSize, aRand; uniform float uNightG, uPx, uFogD, uFogOn, uTimeG; varying vec3 vC; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(1.0, -mv.z); gl_Position = projectionMatrix * mv;
        float on = smoothstep(aRand * 0.6, aRand * 0.6 + 0.14, uNightG) * mix(1.0, step(0.45, fract(uTimeG * 0.5 + aRand * 7.0)), step(aSize, -0.001)), px = abs(aSize) * uPx / d;   // aSize < 0＝一明一滅
        gl_PointSize = clamp(px, 1.8, 90.0) * step(0.001, on); vC = aCol; vA = on * exp(-uFogD * uFogD * d * d * 0.5 * uFogOn) * clamp(px / 1.8, 0.3, 1.0); }`,
    fragmentShader: `uniform float uFogOn; varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.4) + pow(max(0.0, 1.0 - r * 3.2), 2.0) * 0.8; gl_FragColor = vec4(vC * a * vA * mix(1.4, 1.0, uFogOn), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  glow.frustumCulled = false; glow.renderOrder = 20; scene.add(glow);

  // ---------- 車、行人 ----------
  const roadE = city.edges.filter((e) => !e.dead && (e.type === 'ave' || e.type === 'st')), walkE = city.edges.filter((e) => !e.dead && (e.type === 'ave' || e.type === 'st' || e.type === 'ped' || e.type === 'lane'));
  const ND = city.nodes, rnd = U.rng(7), dummy = new T.Object3D(), tmpC = new T.Color();
  const carCols = ['#e9e9e6', '#d8dadb', '#bfc4c8', '#8f979e', '#5d6670', '#a9b7c4', '#c7b299', '#d9c98a'];
  const carMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: 0xffffff }), CARS); carMesh.frustumCulled = false; carMesh.receiveShadow = true;
  const cars = [];
  function nextEdge(list, node, from, w) { const es = ND[node].e.map((id) => city.edges[id]).filter((e) => !e.dead && e !== from && w(e) > 0); if (!es.length) return from; let tot = 0; es.forEach((e) => { tot += w(e); }); let x = rnd() * tot; for (const e of es) { x -= w(e); if (x <= 0) return e; } return es[0]; }
  const carW = (e) => (e.type === 'ave' ? 3 : e.type === 'st' ? 1.2 : 0), pedW = (e) => (e.type === 'ped' ? 4 : e.type === 'ave' ? 2 : e.type === 'st' ? 1.5 : e.type === 'lane' ? 0.7 : 0);
  for (let i = 0; i < CARS; i++) { const e = roadE[Math.floor(rnd() * roadE.length)], fwd = rnd() < 0.5; cars.push({ e, to: fwd ? e.b : e.a, s: rnd() * e.len, v: 8 + rnd() * 5, bus: rnd() < 0.06 }); carMesh.setColorAt(i, tmpC.set(carCols[Math.floor(rnd() * carCols.length)])); }
  scene.add(carMesh);
  const PEDS = Math.round(70 + 230 * Q.density), pedMesh = new T.InstancedMesh(new T.BoxGeometry(0.46, 1.62, 0.34), new T.MeshLambertMaterial({ color: 0xffffff }), PEDS); pedMesh.frustumCulled = false;
  const peds = [], pedCols = ['#6f7780', '#8a8f96', '#a39b93', '#7d8794', '#9a8f9c', '#8c978c', '#b0a79a', '#5f6570'];
  for (let i = 0; i < PEDS; i++) { const e = walkE[Math.floor(rnd() * walkE.length)]; peds.push({ e, to: rnd() < 0.5 ? e.b : e.a, s: rnd() * e.len, v: 1.0 + rnd() * 0.6, side: rnd() < 0.5 ? 1 : -1, off: rnd() * 1.4 }); pedMesh.setColorAt(i, tmpC.set(pedCols[Math.floor(rnd() * pedCols.length)])); }
  scene.add(pedMesh);
  function moveAgent(a, dist, list, w) {
    a.s += dist;
    while (a.s > a.e.len) { a.s -= a.e.len; const at = a.to, ne = nextEdge(list, at, a.e, w); a.e = ne; a.to = ne.a === at ? ne.b : ne.a; if (a.e.len < 1) break; }
  }
  function agentPos(a, lat, out) { const A = ND[a.to === a.e.b ? a.e.a : a.e.b], B = ND[a.to], t = a.s / (a.e.len || 1), dx = (B.x - A.x) / (a.e.len || 1), dz = (B.z - A.z) / (a.e.len || 1); out.x = A.x + (B.x - A.x) * t - dz * lat; out.z = A.z + (B.z - A.z) * t + dx * lat; out.h = Math.atan2(dx, dz); return out; }
  const ap = { x: 0, z: 0, h: 0 };
  function stepAgents(dt, pace, crowd, night) {
    const cdt = dt * pace;
    if (layers.crowd) {
      const nc = Math.round(CARS * clamp(crowd * 1.1 + 0.08, 0.08, 1)); carMesh.count = nc;
      for (let i = 0; i < nc; i++) {
        const c = cars[i]; moveAgent(c, c.v * cdt, roadE, carW); agentPos(c, c.e.w * 0.24, ap);
        dummy.position.set(ap.x, c.bus ? 1.75 : 0.95, ap.z); dummy.rotation.set(0, ap.h, 0); dummy.scale.set(c.bus ? 2.5 : 1.85, c.bus ? 3 : 1.4, c.bus ? 10.5 : 4.4); dummy.updateMatrix(); carMesh.setMatrixAt(i, dummy.matrix);
        const o = (nL + nG + i * 2) * 3, fx = Math.sin(ap.h), fz = Math.cos(ap.h);
        gp[o] = ap.x + fx * 2.4; gp[o + 1] = 0.9; gp[o + 2] = ap.z + fz * 2.4; gp[o + 3] = ap.x - fx * 2.4; gp[o + 4] = 0.9; gp[o + 5] = ap.z - fz * 2.4;
      }
      for (let i = nc; i < CARS; i++) { const o = (nL + nG + i * 2) * 3; gp[o + 1] = -50; gp[o + 4] = -50; }
      carMesh.instanceMatrix.needsUpdate = true;
      const np = Math.round(PEDS * clamp(crowd, 0.05, 1)); pedMesh.count = np;
      for (let i = 0; i < np; i++) { const p = peds[i]; moveAgent(p, p.v * cdt, walkE, pedW); agentPos(p, (p.e.type === 'ped' ? p.off * 3 : p.e.w / 2 + 1.1 + p.off) * p.side, ap); dummy.position.set(ap.x, 0.96, ap.z); dummy.rotation.set(0, ap.h, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix); }
      pedMesh.instanceMatrix.needsUpdate = true;
    }
    carMesh.visible = pedMesh.visible = layers.crowd;
    glowGeo.attributes.position.needsUpdate = true;
  }
  for (let i = 0; i < CARS; i++) { const o = nL + nG + i * 2; gc[o * 3] = 1; gc[o * 3 + 1] = 0.93; gc[o * 3 + 2] = 0.78; gs[o] = 4.2; gr[o] = 0.1; gc[o * 3 + 3] = 0.9; gc[o * 3 + 4] = 0.16; gc[o * 3 + 5] = 0.12; gs[o + 1] = 2.6; gr[o + 1] = 0.1; }

  // ---------- 船：渡輪（位置由模擬決定）、貨船、遊船 ----------
  function boat(len, wid, hullC, cabC, tall) {
    const g = new T.Group(), ml = (c) => new T.MeshLambertMaterial({ color: c });
    const hull = new T.Mesh(new T.BoxGeometry(wid, 1.9, len), ml(hullC)); hull.position.y = -0.2; g.add(hull);
    const bow = new T.Mesh(new T.ConeGeometry(wid * 0.5, wid * 0.9, 4), ml(hullC)); bow.rotation.x = Math.PI / 2; bow.rotation.z = Math.PI / 4; bow.scale.set(1, 1, 0.42); bow.position.set(0, -0.2, len / 2 + wid * 0.3); g.add(bow);
    const cab = new T.Mesh(new T.BoxGeometry(wid * 0.8, tall, len * 0.52), ml(cabC)); cab.position.set(0, 0.75 + tall / 2, -len * 0.08); g.add(cab);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  const ferryB = boat(26, 8.4, '#e6e4dc', '#f1efe8', 3.4); { const roof = new T.Mesh(new T.BoxGeometry(7.4, 0.4, 15), new T.MeshLambertMaterial({ color: '#8fa596' })); roof.position.set(0, 4.5, -2); ferryB.add(roof); } scene.add(ferryB);
  const tourB = boat(30, 8, '#f3f0e8', '#ffffff', 4.4); tourB.visible = false; scene.add(tourB);
  const pw = city.piers.pierW, pe = city.piers.pierE, ferryS = { u: 0, h: 0, lastU: 0 }; if (!(pw && pe)) ferryB.visible = false;   // 沒有輪渡的城市（北京）就不放船
  const amb = []; // 沿河道來回的船
  const riverLen = []; { let L = 0; for (let i = 0; i + 1 < city.river.length; i++) { const a = city.river[i], b = city.river[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); riverLen.push(l); L += l; } riverLen.total = L; }
  function riverAt(s, lat, out) { s = ((s % riverLen.total) + riverLen.total) % riverLen.total; for (let i = 0; i < riverLen.length; i++) { if (s <= riverLen[i]) { const a = city.river[i], b = city.river[i + 1], t = s / riverLen[i], dx = (b[0] - a[0]) / riverLen[i], dz = (b[1] - a[1]) / riverLen[i]; out.x = a[0] + (b[0] - a[0]) * t - dz * lat; out.z = a[1] + (b[1] - a[1]) * t + dx * lat; out.h = Math.atan2(dx, dz); return out; } s -= riverLen[i]; } return out; }
  (riverLen.total > 0 ? [[58, 11, '#7d8690', '#c9c4b8', 2.6, 60, 3.2, 1], [44, 9, '#8a8f8c', '#d6d2c6', 2.2, -64, 3.6, -1], [30, 7.6, '#efece4', '#f6f3ea', 4.2, 28, 4.4, 1], [52, 10, '#6f7a84', '#beb8ac', 2.4, -40, 2.9, -1]] : []).forEach((b, i) => { const g = boat(b[0], b[1], b[2], b[3], b[4]); scene.add(g); amb.push({ g, lat: b[5], v: b[6], dir: b[7], s: riverLen.total * (0.13 + i * 0.24) }); });

  // ---------- 鐘面指針、摩天輪 ----------
  const hands = city.clocks.map((c) => {
    const g = new T.Group(); g.position.set(c.x + c.nx * 0.18, c.y, c.z + c.nz * 0.18); g.rotation.y = Math.atan2(c.nx, c.nz);
    const mk = (l, w) => { const h = new T.Mesh(new T.BoxGeometry(w, l, 0.12), new T.MeshBasicMaterial({ color: 0x2f3338 })); h.geometry.translate(0, l / 2 - l * 0.12, 0); return h; };
    const hr = mk(c.r * 0.52, c.r * 0.11), mn = mk(c.r * 0.82, c.r * 0.075); mn.position.z = 0.08; g.add(hr); g.add(mn);
    for (let i = 0; i < 12; i++) { const t = new T.Mesh(new T.BoxGeometry(c.r * 0.05, c.r * 0.14, 0.06), new T.MeshBasicMaterial({ color: 0x4a4f55 })); const a = i / 12 * TAU; t.position.set(Math.sin(a) * c.r * 0.86, Math.cos(a) * c.r * 0.86, 0.02); t.rotation.z = -a; g.add(t); }
    scene.add(g); return { hr, mn };
  });
  let wheel = null;
  if (city.ferris) {
    const f = city.ferris; wheel = new T.Group(); wheel.position.set(f.x, f.y, f.z); wheel.rotation.y = Math.atan2(f.ax, f.az);
    const wm = new T.MeshLambertMaterial({ color: '#e9e7e0' }), spin = new T.Group(); wheel.add(spin);
    const rim = new T.Mesh(new T.TorusGeometry(f.r, 0.55, 5, 56), wm); spin.add(rim); const rim2 = new T.Mesh(new T.TorusGeometry(f.r * 0.62, 0.3, 4, 40), wm); spin.add(rim2);
    const cabs = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, sp = new T.Mesh(new T.BoxGeometry(0.28, f.r, 0.28), wm); sp.position.set(Math.cos(a) * f.r / 2, Math.sin(a) * f.r / 2, 0); sp.rotation.z = a - Math.PI / 2; spin.add(sp);
      const cab = new T.Mesh(new T.BoxGeometry(2.6, 2.8, 2.4), new T.MeshLambertMaterial({ color: PAL.accents[i % PAL.accents.length] })); cab.position.set(Math.cos(a) * f.r, Math.sin(a) * f.r - 1.8, 0); spin.add(cab); cabs.push({ cab, a }); }
    wheel.userData = { spin, cabs, r: f.r }; wheel.traverse((o) => { if (o.isMesh) o.castShadow = true; }); scene.add(wheel);
  }

  // ---------- 樂園的煙火 ----------
  /* 每晚 20:00 起十八分鐘（最後三分鐘是連發的終場），從城堡後面升空再炸開；下大雨、起大霧就看不到。
     一輪 12 秒、18 發，五種花型：牡丹（圓球）、環、垂柳（金色、拖得長）、棕櫚（幾道粗的光束）、雙色（外圈＋花心）；每顆火星後面跟兩顆拖尾。
     位置全在頂點著色器裡用時間算，CPU 只做一件事：照同一張時刻表算出「現在炸開的光有多亮、什麼顏色」，拿去照亮城堡和湖面（UN.uFwCol）。 */
  let fw = null; const fwU = { uT: { value: 0 }, uOn: { value: 0 }, uRate: { value: 1 }, uPx: glowU.uPx }, FW = { h0: 20, h1: 20.3, per: 12, rise: 1.25, shells: [], prev: 0 };
  if (city.show) {
    const SH = city.show, NS = 18, PS = 62, TYPES = [0, 2, 1, 0, 3, 4, 0, 2, 1, 4, 0, 3, 2, 0, 1, 4, 3, 0], fr = U.rng(2026);
    const FC = [[1.0, 0.72, 0.38], [1.0, 0.42, 0.52], [0.52, 0.72, 1.0], [0.78, 0.56, 1.0], [0.50, 1.0, 0.76], [1.0, 0.92, 0.70]], GOLD = [1.0, 0.76, 0.40];
    const P = [], D = [], I = [], K = [], C = [];
    const put = (c, d, inf, kin, col) => { P.push(c[0], c[1], c[2]); D.push(d[0], d[1], d[2]); I.push(inf[0], inf[1], inf[2], inf[3]); K.push(kin[0], kin[1], kin[2], kin[3]); C.push(col[0], col[1], col[2]); };
    const sph = () => { const u = fr() * 2 - 1, th = fr() * TAU, q = Math.sqrt(1 - u * u); return [q * Math.cos(th), u, q * Math.sin(th)]; };
    for (let b = 0; b < NS; b++) {
      const ty = TYPES[b], a = fr() * TAU, rr = SH.r * (0.1 + 0.9 * fr()), cen = [SH.x + Math.cos(a) * rr, SH.y + fr() * 40 + (ty === 2 ? 14 : 0), SH.z + Math.sin(a) * rr * 0.55], t0 = b / NS * FW.per + fr() * 0.45;
      const R = ty === 2 ? 30 + fr() * 10 : ty === 3 ? 36 + fr() * 10 : 26 + fr() * 17, c1 = ty === 2 || ty === 3 ? GOLD : FC[b % FC.length], c2 = FC[(b + 3) % FC.length];
      const life = ty === 2 ? 4.4 : ty === 3 ? 3.3 : 2.9, grav = ty === 2 ? 4.4 : ty === 3 ? 3.4 : 3.0, tw = ty === 2 ? 0.15 : ty === 3 ? 0.1 : 0.34, lagS = ty === 2 ? 0.12 : ty === 3 ? 0.09 : 0.07;
      const tilt = sph(), up = Math.abs(tilt[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], ux = [tilt[1] * up[2] - tilt[2] * up[1], tilt[2] * up[0] - tilt[0] * up[2], tilt[0] * up[1] - tilt[1] * up[0]], ul = Math.hypot(ux[0], ux[1], ux[2]), u1 = ux.map((v) => v / ul), v1 = [tilt[1] * u1[2] - tilt[2] * u1[1], tilt[2] * u1[0] - tilt[0] * u1[2], tilt[0] * u1[1] - tilt[1] * u1[0]];
      const arms = []; for (let k = 0; k < 9; k++) { const d = sph(); d[1] = Math.abs(d[1]) * 0.8 + 0.15; const l = Math.hypot(d[0], d[1], d[2]); arms.push(d.map((v) => v / l)); }
      for (let i = 0; i < PS; i++) {
        let d, sp = 0.82 + fr() * 0.3, col = c1;
        if (ty === 1) { if (i < 46) { const th = i / 46 * TAU; d = [u1[0] * Math.cos(th) + v1[0] * Math.sin(th), u1[1] * Math.cos(th) + v1[1] * Math.sin(th), u1[2] * Math.cos(th) + v1[2] * Math.sin(th)]; sp = 1; } else { d = sph(); sp = 0.3 + fr() * 0.1; col = c2; } }   // 環＋花心
        else if (ty === 3) { const ar = arms[i % 9], f = 0.4 + 0.6 * (Math.floor(i / 9) / (PS / 9 - 1)); d = [ar[0] + (fr() - 0.5) * 0.05, ar[1] + (fr() - 0.5) * 0.05, ar[2] + (fr() - 0.5) * 0.05]; sp = f; }                                                              // 棕櫚：每道光束上排著幾顆
        else if (ty === 4) { d = sph(); if (i % 3 === 0) { sp = 0.46 + fr() * 0.08; col = c2; } }                                                                                                                                                                   // 雙色
        else d = sph();
        const w = fr() < 0.14 ? 0.5 : 0, cc = [col[0] + (1 - col[0]) * w, col[1] + (1 - col[1]) * w, col[2] + (1 - col[2]) * w], rn = fr();
        for (let k = 0; k < 3; k++) put(cen, [d[0] * sp * R, d[1] * sp * R, d[2] * sp * R], [t0, rn, 0, b], [life, grav, tw, k * lagS], cc);
      }
      for (let k = 0; k < 5; k++) put(cen, [0, 0, 0], [t0, fr(), 1, b], [0, 0, 0, k * 0.05], [1, 0.86, 0.6]);   // 升空的那一顆和它的尾巴
      put(cen, [0, 0, 0], [t0, 0, 2, b], [0, 0, 0, 0], c1);                                                     // 炸開瞬間中心的一團光
      FW.shells.push({ t0, c: c1 });
    }
    const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); fg.setAttribute('aDir', new T.BufferAttribute(new Float32Array(D), 3)); fg.setAttribute('aInf', new T.BufferAttribute(new Float32Array(I), 4)); fg.setAttribute('aKin', new T.BufferAttribute(new Float32Array(K), 4)); fg.setAttribute('aCol', new T.BufferAttribute(new Float32Array(C), 3));
    fg.boundingSphere = new T.Sphere(new T.Vector3(SH.x, SH.y, SH.z), 400);
    fw = new T.Points(fg, new T.ShaderMaterial({ uniforms: fwU, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
      vertexShader: `attribute vec3 aDir, aCol; attribute vec4 aInf, aKin; uniform float uT, uOn, uRate, uPx; varying vec3 vC; varying float vA;
        void main(){ float per = ${FW.per.toFixed(1)} / uRate, tt = uT - aInf.x / uRate, t = mod(tt, per), cyc = floor(tt / per), rise = ${FW.rise.toFixed(2)}, lag = aKin.w, a = 0.0, sz = 1.0, big = 0.0;
          float h1 = fract(sin(cyc * 12.9898 + aInf.w * 78.233) * 43758.5453), h2 = fract(sin(cyc * 39.346 + aInf.w * 11.135) * 24634.633);
          vec3 p = position + vec3((h1 - 0.5) * 40.0, (h2 - 0.5) * 26.0, (h2 - 0.5) * 22.0); vec3 c = mix(aCol, aCol.brg, step(0.5, h1) * step(aCol.b, 0.69)); c = mix(c, c.grb, step(0.7, h2) * step(aCol.b, 0.69));   // 每一輪換位置、換顏色（金色的垂柳與棕櫚不換）
          if (aInf.z > 0.5 && aInf.z < 1.5) { float k = clamp((t - lag) / rise, 0.0, 1.0); p.y = mix(6.0, p.y, 1.0 - (1.0 - k) * (1.0 - k)); p.x += sin(k * 9.0 + aInf.w) * 0.7; a = step(lag, t) * step(t - lag, rise) * (0.85 - lag * 3.4); sz = 0.9 - lag * 4.0; c = vec3(1.0, 0.86, 0.6); }
          else { float e = t - rise - lag;
            if (aInf.z > 1.5) { a = step(0.0, e) * pow(max(0.0, 1.0 - e / 0.36), 2.0) * 0.42; sz = 13.0; big = 1.0; c = mix(c, vec3(1.0), 0.6); }
            else if (e > 0.0) { float q = max(0.0, 1.0 - e / aKin.x), k = 1.0 - exp(-2.8 * e); p += aDir * k * (0.86 + 0.28 * h2); p.y -= aKin.y * e * e;
              a = pow(q, 1.2) * (1.0 - aKin.z + aKin.z * (0.5 + 0.5 * sin(e * 30.0 + aInf.y * 50.0))) * (1.0 - lag * 3.6); sz = 1.0 + 0.7 * q - lag * 2.0; c = mix(c * vec3(1.0, 0.66, 0.42), c, smoothstep(0.0, 0.45, q)); } }
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; a *= uOn;
          gl_PointSize = clamp(sz * 3.4 * uPx / max(1.0, -mv.z), big > 0.5 ? 9.0 : 2.2, big > 0.5 ? 84.0 : 15.0) * step(0.004, a); vC = c; vA = a; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 1.6) + pow(max(0.0, 1.0 - r * 2.6), 2.0) * 1.2; gl_FragColor = vec4(vC * a * vA * 2.6, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    fw.frustumCulled = false; fw.renderOrder = 31; fw.visible = false; scene.add(fw);
    UN.uFwPos.value.set(SH.x, SH.y + 14, SH.z);
  }

  // ---------- 雨、雪 ----------
  const NR = Math.round(1600 + 2600 * Q.density), rp = new Float32Array(NR * 6), rk = new Float32Array(NR * 2);
  for (let i = 0; i < NR; i++) { const x = rnd(), y = rnd(), z = rnd(); rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z; rp[i * 6 + 3] = x; rp[i * 6 + 4] = y; rp[i * 6 + 5] = z; rk[i * 2] = 0; rk[i * 2 + 1] = 1; }
  const rainGeo = new T.BufferGeometry(); rainGeo.setAttribute('position', new T.BufferAttribute(rp, 3)); rainGeo.setAttribute('aEnd', new T.BufferAttribute(rk, 1)); rainGeo.boundingSphere = new T.Sphere(new T.Vector3(), 1e5);
  const rainU = { uTimeR: { value: 0 }, uBox: { value: 300 }, uCam: { value: new T.Vector3() }, uAmt: { value: 0 }, uCol: { value: new T.Color(0.8, 0.85, 0.9) }, uWindR: { value: 0.3 } };
  const rain = new T.LineSegments(rainGeo, new T.ShaderMaterial({ uniforms: rainU, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute float aEnd; uniform float uTimeR, uBox, uAmt, uWindR; uniform vec3 uCam; varying float vA;
      void main(){ vec3 p = position; float sp = 0.9 + p.x * 0.5; p.y = fract(p.y - uTimeR * sp * 1.6); vec3 w = (fract(p + vec3(uCam.x, 0.0, uCam.z) / uBox * vec3(-1.0, 0.0, -1.0)) - 0.5) * uBox; w.y = (p.y - 0.25) * uBox * 0.7;
        w.y += aEnd * uBox * 0.035; w.x += aEnd * uBox * 0.012 * uWindR + uCam.x; w.z += uCam.z; w.y += uCam.y;
        vA = step(position.z * 0.999 + position.x * 0.001, uAmt) * (0.25 + 0.4 * aEnd);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uCol, vA); }' }));
  rain.frustumCulled = false; rain.renderOrder = 30; scene.add(rain);
  const NS = Math.round(1200 + 2200 * Q.density), sp3 = new Float32Array(NS * 3); for (let i = 0; i < NS * 3; i++) sp3[i] = rnd();
  const snowGeo = new T.BufferGeometry(); snowGeo.setAttribute('position', new T.BufferAttribute(sp3, 3)); snowGeo.boundingSphere = new T.Sphere(new T.Vector3(), 1e5);
  const snowU = { uTimeR: rainU.uTimeR, uBox: rainU.uBox, uCam: rainU.uCam, uAmt: { value: 0 }, uPx: glowU.uPx, uCol: { value: new T.Color(1, 1, 1) }, uSize: { value: 0.5 } };
  const snow = new T.Points(snowGeo, new T.ShaderMaterial({ uniforms: snowU, transparent: true, depthWrite: false, fog: false,
    vertexShader: `uniform float uTimeR, uBox, uAmt, uPx, uSize; uniform vec3 uCam; varying float vA;
      void main(){ vec3 p = position; p.y = fract(p.y - uTimeR * (0.06 + p.x * 0.05)); p.x += sin(uTimeR * 0.7 + p.z * 30.0) * 0.012; vec3 w = (fract(p + vec3(uCam.x, 0.0, uCam.z) / uBox * vec3(-1.0, 0.0, -1.0)) - 0.5) * uBox; w.y = (p.y - 0.25) * uBox * 0.7; w += uCam;
        vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uSize * uBox * 0.004 * uPx / max(1.0, -mv.z), 1.5, 9.0); vA = step(position.z, uAmt); }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (vA < 0.01 || r > 1.0) discard; gl_FragColor = vec4(uCol, (1.0 - r) * 0.85); }' }));
  snow.frustumCulled = false; snow.renderOrder = 30; scene.add(snow);

  // ---------- 角色腳下的色環、旅行軌跡、地鐵線 ----------
  const rings = new Map(), ringGeo = new T.RingGeometry(2.1, 3.1, 28); ringGeo.rotateX(-Math.PI / 2);
  const dotGeo = new T.CircleGeometry(1.5, 20); dotGeo.rotateX(-Math.PI / 2);
  const trails = new Map(), TMAX = 3000;
  const trailDim = { value: 1 };   // 入夜後軌跡線壓暗一點：整座城都暗下來了，線還是全亮會搶走畫面
  const trailMat = (color) => new T.ShaderMaterial({ uniforms: { uCol: { value: hexc(color) }, uOp: { value: 0.78 }, uW: { value: 1 }, uDim: trailDim }, transparent: true, depthWrite: false, fog: false, side: T.DoubleSide,
    vertexShader: 'attribute vec3 aSide; uniform float uW; void main(){ float d = distance(cameraPosition, position); vec3 p = position + aSide * (0.55 + d / 420.0) * 0.9 * uW; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: `uniform vec3 uCol; uniform float uOp, uDim; void main(){ gl_FragColor = vec4(uCol * uDim, uOp * mix(0.8, 1.0, uDim));
      #include <colorspace_fragment>
    }` });
  const transit = new T.Group(); scene.add(transit);
  (city.metro || []).forEach((ln) => {
    const pos = new Float32Array(ln.pts.length * 6), side = new Float32Array(ln.pts.length * 6), idx = [];
    ln.pts.forEach((p, i) => { const a = ln.pts[Math.max(0, i - 1)], b = ln.pts[Math.min(ln.pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; for (let k = 0; k < 2; k++) { pos[i * 6 + k * 3] = p[0]; pos[i * 6 + k * 3 + 1] = 0.6; pos[i * 6 + k * 3 + 2] = p[1]; side[i * 6 + k * 3] = -dz / l * (k ? 1 : -1) * 1.6; side[i * 6 + k * 3 + 2] = dx / l * (k ? 1 : -1) * 1.6; } if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aSide', new T.BufferAttribute(side, 3)); g.setIndex(idx); g.boundingSphere = new T.Sphere(new T.Vector3(), 6000);
    const ms = new T.Mesh(g, trailMat(ln.color)); ms.material.uniforms.uOp.value = 0.55; ms.frustumCulled = false; ms.renderOrder = 8; transit.add(ms);
  });
  transit.visible = false;

  // ---------- 鏡頭 ----------
  const anchor = new T.Object3D(); scene.add(anchor);
  let mode = 'city', focusSet = false, panAcc = 0, evBias = 0;
  const HOME = city.def.home || { look: [80, 0, -40], pos: [-1750, 2050, 2350], fov: 30 };   // 俯瞰全城的鏡頭位置：每座城市自己給（wander-data.js 的 home）
  rig.jump(HOME);
  let followD = 0;   // 跟拍時使用者最後停在的距離（轉場途中的距離不算），切回跟拍或鏡頭自動繞位時用這個
  /* 街景鏡頭不穿牆：從主角往鏡頭的方向一路量過去，碰到房子就停在牆前（主角自己在屋裡時不管，免得鏡頭被吸到身上） */
  const camClear = (t, dx, dy, dz, r) => {
    if (!city.solid || city.solid(t.x, t.y, t.z, 0)) return r;
    for (let s = 1.2; s <= r + 0.45; s += 0.4) if (city.solid(t.x + dx * s, t.y + dy * s, t.z + dz * s, 0.5)) return Math.max(3.2, s - 0.6);   // 牆就在身邊時停在 3.2 m（再近就什麼都看不到了；這時鏡頭在牆裡，那面牆從裡面看是透明的）
    return r;
  };
  function setMode(mname, o) {
    o = o || {}; mode = mname; rig.set({ collide: mname === 'street' ? camClear : null });
    if (mname === 'city') { rig.unfollow(); rig.set({ minDist: 160, maxDist: 5400, minPolar: 0.08, maxPolar: 1.42 }); if (o.fly !== false) rig.flyTo(HOME, o.ms == null ? 1500 : o.ms); }
    else if (mname === 'follow') { rig.set({ minDist: 55, maxDist: 2800, minPolar: 0.12, maxPolar: 1.46 }); const p = rig.pose(), d = clamp(followD || p.dist, 150, 420); rig.follow(anchor, { lerp: 5, ms: o.ms == null ? 1300 : o.ms, fov: 34, offset: [Math.sin(p.azimuth) * Math.sin(0.92) * d, Math.cos(0.92) * d, Math.cos(p.azimuth) * Math.sin(0.92) * d] }); }
    else if (mname === 'street') { rig.set({ minDist: 5, maxDist: 40, minPolar: 1.02, maxPolar: 1.69 }); const p = rig.pose(), d = 11; rig.follow(anchor, { lerp: 6, heading: true, ms: o.ms == null ? 1400 : o.ms, fov: 62, offset: [Math.sin(p.azimuth) * Math.sin(1.5) * d, Math.cos(1.5) * d, Math.cos(p.azimuth) * Math.sin(1.5) * d] }); }
    else if (mname === 'free') { rig.unfollow(); rig.set({ minDist: 45, maxDist: 5400, minPolar: 0.08, maxPolar: 1.46 }); }
  }
  stage.on('pinch', (e) => { if (e.phase === 'start') panAcc = 0; else if (e.phase === 'move' && (mode === 'follow' || mode === 'street')) { panAcc += Math.abs(e.dx) + Math.abs(e.dy); if (panAcc > 90 && Math.abs((e.total || 1) - 1) < 0.12) { setMode('free'); if (opts.onFree) opts.onFree(); } } });
  stage.on('drag', (e) => { if ((e.button === 2 || e.shift) && e.phase === 'move' && (mode === 'follow' || mode === 'street')) { setMode('free'); if (opts.onFree) opts.onFree(); } });
  let touchAt = -1e9; rig.on('start', () => { touchAt = performance.now(); }); rig.on('end', () => { touchAt = performance.now(); });
  stage.on('tap', (e) => { const p = stage.pointOnPlane(e.x, e.y, 0.2); if (p && opts.onTap) opts.onTap({ x: p.x, z: p.z, cx: e.x, cy: e.y }); });

  // ---------- 每幀 ----------
  const E = { hour: 12, doy: 180, cloud: 0.2, rain: 0, snow: 0, fog: 0, wind: 0.4, wet: 0, snowCover: 0, pace: 1, minutes: 0 };
  const cur = { cloud: 0.2, rain: 0, snow: 0, fog: 0, wind: 0.4, wet: 0, snowCover: 0 };
  const WHITE = new T.Color(1, 1, 1), tv = new T.Vector3(), cTop = new T.Color(), cHor = new T.Color(), cSun = new T.Color(), state = { night: 0, el: 0, phase: 'day' };
  function frame(dt) {
    dt = Math.min(dt, 0.1);
    for (const k in cur) cur[k] += (E[k] - cur[k]) * Math.min(1, dt * 1.2);
    const s = D.sun(def, E.doy, E.hour), elD = s.el * 180 / Math.PI, sk = skyAt(elD), am = E.hour < 12;
    let top = sk.top, hor = sk.hor;
    if (am && elD > -7 && elD < 12) { const k = (1 - Math.abs((elD - 2.5) / 9.5)) * 0.6; hor = mix3(hor, [0.975, 0.775, 0.76], clamp(k, 0, 0.6)); top = mix3(top, [0.62, 0.62, 0.78], clamp(k * 0.5, 0, 0.3)); }
    const ov = clamp(cur.cloud * 0.75 + cur.rain * 0.5 + cur.fog * 0.6 + cur.snow * 0.4, 0, 1), lum = (hor[0] + hor[1] + hor[2]) / 3, grey = [lum * 0.96, lum * 0.985, lum * 1.02];
    hor = mix3(hor, grey, ov * 0.8); top = mix3(top, mix3(grey, top, 0.35), ov * 0.75);
    const dim = 1 - 0.42 * clamp(cur.rain + cur.fog * 0.5, 0, 1) * 0.6; hor = hor.map((v) => v * dim); top = top.map((v) => v * dim);
    const night = sstep(5, -7, elD); state.night = night; state.el = elD; state.phase = night > 0.6 ? 'night' : night > 0.12 || elD < 9 ? (am ? 'dawn' : 'dusk') : 'day';
    cTop.copy(lin(top)); cHor.copy(lin(hor)); cSun.copy(lin(sk.sun));
    skyU.uTop.value.copy(cTop); skyU.uHor.value.copy(cHor); skyU.uSunCol.value.copy(cSun).multiplyScalar((1 - ov * 0.85) * sstep(-4, 3, elD));
    sunDir.set(s.dir[0], s.dir[1], s.dir[2]); skyU.uSunDir.value.copy(sunDir); skyU.uStars.value = night * (1 - ov) * 0.9; skyU.uCloud.value = clamp(cur.cloud + cur.rain * 0.6 + cur.snow * 0.5, 0, 1); skyU.uMoon.value = night * (1 - ov);
    skyU.uTimeS.value += dt * (0.4 + 0.6 * Math.min(4, E.pace));
    // 霧：清晨低霧、雨霧、濃霧天
    const mist = am ? sstep(9.5, 5.5, E.hour) * sstep(3.5, 5.5, E.hour) : 0, camD = rig.pose().dist;
    const fd = clamp(0.36 / Math.max(120, camD), 0.0001, 0.0011) * (1 - 0.5 * sstep(1.15, 1.45, rig.pose().polar)) * (1 + mist * 0.9 + cur.rain * 0.9 + cur.snow * 0.8 + cur.fog * 3.2);
    fog.density = fd; fog.color.copy(cHor); scene.background.copy(cHor); watU.uFogD.value = fd;
    // 光：白天太陽，入夜換成很淡的月光
    const day = sstep(-3, 4, elD), sunI = sk.si * (1 - ov * 0.8) * (1 - cur.fog * 0.3);
    if (day > 0.02) { tv.copy(sunDir); if (tv.y < 0.1) { tv.y = 0.1; tv.normalize(); } sun.color.copy(cSun); sun.intensity = sunI; }
    else { tv.copy(skyU.uMoonDir.value); sun.color.setRGB(0.55, 0.66, 1.0); sun.intensity = 0.42 * (1 - ov * 0.6); }
    /* 天光：太陽低的時候往白靠（白模只被夕陽染一層暖色，不會整片變成褐色）；入夜偏冷。地面反光跟著地平線的顏色走 */
    hemi.color.copy(cTop).lerp(cHor, 0.55).lerp(WHITE, (0.12 + 0.5 * sstep(14, 1, elD)) * (1 - night));
    { const c = hemi.color, g = (c.r + c.g + c.b) / 3; c.setRGB(lerp(c.r, g * 0.86, 0.4 * night), lerp(c.g, g * 1.0, 0.4 * night), lerp(c.b, g * 1.2, 0.4 * night)); }
    hemi.groundColor.copy(cHor).lerp(WHITE, 0.4 * (1 - night)).multiplyScalar(0.8); hemi.intensity = sk.hi * 0.92 * (1 + ov * 0.3) + night * 1.15;   // 地面反光往灰靠一點（夕陽時不會把整座城染成橘色）；入夜把天光墊高，樓的形體才看得見
    /* 補光：從太陽的對面、偏高的地方打一道冷色的弱光，背光的那幾面牆才有明暗、有方向（不是一片平的灰） */
    fill.position.set(-tv.x, 0.62, -tv.z); fill.color.copy(cTop).lerp(WHITE, 0.2); fill.intensity = sunI * 0.2 * day + 0.12 * night;
    stage.exposure = (1.0 + night * 0.22) * Math.pow(2, evBias);
    // 陰影跟著鏡頭走，太陽或鏡頭動了才重算
    const pose = rig.pose(), tg = rig.target, area = clamp(pose.dist * 0.95, 130, 2300), texel = area * 2 / (Q.shadowSize || 1024), sx = Math.round(tg.x / (texel * 4)) * texel * 4, sz = Math.round(tg.z / (texel * 4)) * texel * 4;
    if (Math.abs(sx - shState.x) > area * 0.1 || Math.abs(sz - shState.z) > area * 0.1 || Math.abs(area - shState.area) > area * 0.12 || Math.abs(tv.x - shState.dx) + Math.abs(tv.y - shState.dy) + Math.abs(tv.z - shState.dz) > 0.012) {
      shState.x = sx; shState.z = sz; shState.area = area; shState.dx = tv.x; shState.dy = tv.y; shState.dz = tv.z;
      sun.target.position.set(sx, 0, sz); sun.target.updateMatrixWorld(); sun.position.set(sx + tv.x * 3200, tv.y * 3200, sz + tv.z * 3200);
      const us = sun.userData.w3dShadow; us.area = area * 1.25; us.far = 7000; us.normalBias = texel * 1.1; us.bias = -0.0004; W3D.light.refresh(sun); sun.shadow.camera.near = 50; sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    }
    if (mode === 'follow' && !rig.busy && pose.dist > 100) followD = pose.dist;
    applyShift(dt); camera.near = clamp(pose.dist * 0.04, 0.5, 70); camera.far = 9500; camera.updateProjectionMatrix();
    UN.uNearFade.value.set(camera.near * 1.04, camera.near * 1.04 + clamp(camera.near * 0.9, 0.9, 12));
    sky.position.copy(camera.position);
    // 城市材質
    const lit = litAt(E.hour); UN.uLit.value.set(lit[0], lit[1], lit[2], lit[3]); UN.uGlow.value = lit[3]; UN.uNight.value = night; UN.uWet.value = cur.wet; UN.uSnow.value = SNOWBASE > 0 ? Math.max(SNOWBASE, cur.snowCover) : cur.snowCover; UN.uWind.value = 0.25 + cur.wind * 0.9; UN.uCloudSh.value = sstep(0.1, 0.45, cur.cloud) * (1 - sstep(0.62, 0.95, cur.cloud)) * (1 - night) * (1 - cur.rain); glowU.uTimeG.value += dt;
    UN.uTimeW.value += dt * (0.6 + 0.4 * Math.min(3, E.pace)); UN.uSkyCol.value.copy(cHor).lerp(cTop, 0.4);
    watU.uRough.value = 0.8 + cur.wind * 0.7 + cur.rain * 0.6;
    trailDim.value = 1 - 0.5 * night;
    fx.state.night = night; fx.state.fogD = fd; fx.state.focus = pose.dist; fx.state.dof = mode === 'street' ? 0 : 1; fx.govern(dt, E.pace > 12 ? 0 : stage.stats.fps);   // 快轉時畫面慢是模擬在忙，不算在後製頭上
    glowU.uNightG.value = clamp(night * 1.15 + ov * 0.12 * sstep(14, 4, elD), 0, 1); glowU.uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    // 車與人
    const pace = clamp(E.pace, 0, 6); stepAgents(dt, pace, crowdAt(E.hour) * (1 - cur.rain * 0.45), night);
    // 船
    if (pw && pe) { const u = ferryS.u; ferryB.position.set(lerp(pw.berth[0], pe.berth[0], u), 0.55, lerp(pw.berth[1], pe.berth[1], u)); const hh = Math.atan2(pe.berth[0] - pw.berth[0], pe.berth[1] - pw.berth[1]); if (Math.abs(u - ferryS.lastU) > 1e-5) ferryS.h = u > ferryS.lastU ? hh : hh + Math.PI; ferryS.lastU = u; ferryB.rotation.y += ((ferryS.h - ferryB.rotation.y + Math.PI * 3) % TAU - Math.PI) * Math.min(1, dt * 2.5); ferryB.position.y += Math.sin(UN.uTimeW.value * 1.3) * 0.08; }
    amb.forEach((b, i) => { b.s += b.v * b.dir * dt * pace; riverAt(b.s, b.lat, ap); b.g.position.set(ap.x, 0.5 + Math.sin(UN.uTimeW.value * 1.1 + i) * 0.07, ap.z); b.g.rotation.y = ap.h + (b.dir < 0 ? Math.PI : 0); });
    // 鐘與摩天輪跟著城市的時間
    const mm = E.hour * 60; hands.forEach((h) => { h.mn.rotation.z = -(mm % 60) / 60 * TAU; h.hr.rotation.z = -((mm / 60) % 12) / 12 * TAU; });
    if (wheel) { const a = -E.minutes / 20 * TAU; wheel.userData.spin.rotation.z = a; wheel.userData.cabs.forEach((c) => { c.cab.rotation.z = -a; }); }
    if (fw) {
      FW.prev = Math.max(0, FW.prev - dt);
      const sched = sstep(FW.h0, FW.h0 + 0.012, E.hour) * sstep(FW.h1 + 0.012, FW.h1, E.hour), on = Math.max(sched, Math.min(1, FW.prev / 1.5)) * (1 - cur.rain * 0.9) * (1 - cur.fog * 0.7);
      fwU.uOn.value = on; fw.visible = on > 0.01; state.fireworks = on > 0.3; UN.uFwCol.value.setRGB(0, 0, 0);
      if (fw.visible) {
        const rate = sched > 0.5 && E.hour > FW.h1 - 0.05 ? 2 : 1, per = FW.per / rate; if (rate !== fwU.uRate.value) fwU.uRate.value = rate;   // 最後三分鐘：連發
        fwU.uT.value += dt; let r = 0, g = 0, b = 0;
        for (const sh of FW.shells) { const t = ((fwU.uT.value - sh.t0 / rate) % per + per) % per, e = t - FW.rise; if (e > 0 && e < 1.8) { const k = Math.exp(-e * 2.4) * Math.min(1, e * 14); r += (sh.c[0] * 0.6 + 0.4) * k; g += (sh.c[1] * 0.6 + 0.4) * k; b += (sh.c[2] * 0.6 + 0.4) * k; } }
        UN.uFwCol.value.setRGB(r, g, b).multiplyScalar(on * 0.5 * (0.35 + 0.65 * night));
      }
    }
    // 雨雪
    const box = clamp(pose.dist * 1.1, 90, 1400); rainU.uBox.value = box; rainU.uCam.value.copy(tg); rainU.uCam.value.y = Math.max(0, tg.y) + box * 0.12; rainU.uTimeR.value += dt * (0.7 + 0.3 * Math.min(3, E.pace)); rainU.uAmt.value = layers.weather ? cur.rain : 0; rainU.uWindR.value = cur.wind;
    rainU.uCol.value.copy(cHor).lerp(new T.Color(1, 1, 1), 0.5); rain.visible = layers.weather && cur.rain > 0.02; snowU.uAmt.value = layers.weather ? cur.snow : 0; snow.visible = layers.weather && cur.snow > 0.02;
    // 角色色環隨距離放大，遠看也看得到
    /* 站在一起的人排成一小圈（半徑跟著放大倍率），只有選中的那位有外環，其他人是一個色點 */
    rings.forEach((r) => { tv.set(r.bx, r.by, r.bz); const k = clamp(camera.position.distanceTo(tv) / 260, 0.2, 9), a = r.slot / r.slots * TAU + 0.7, rr = r.slots > 1 ? 2.6 * k : 0; r.g.position.set(r.bx + Math.sin(a) * rr, r.by, r.bz + Math.cos(a) * rr); r.g.scale.setScalar(k * (r.sel ? 1.2 : 0.8)); r.ring.rotation.y += dt * 0.6; });
    if (focusSet && (mode === 'follow' || mode === 'street')) { /* anchor 已由 focus() 更新 */ }
    if (opts.onFrame) opts.onFrame(dt, state);
  }
  stage.add(frame);

  /* 畫面中心往上移（底部的敘事卡蓋住了下半部，跟拍的主角要落在看得見的那一塊中間）：用相機的 view offset，投影與點選都跟著對 */
  const vs = { y: 0, cur: 0, w: 0, h: 0, ay: -1 };
  function applyShift(dt) {
    vs.cur += (vs.y - vs.cur) * Math.min(1, dt * 6); if (Math.abs(vs.y - vs.cur) < 0.4) vs.cur = vs.y;
    const cw = el.clientWidth, ch = el.clientHeight, y = Math.round(vs.cur * 2) / 2;
    if (y !== vs.ay || cw !== vs.w || ch !== vs.h) { vs.ay = y; vs.w = cw; vs.h = ch; if (y) camera.setViewOffset(cw, ch, 0, y, cw, ch); else camera.clearViewOffset(); camera.updateProjectionMatrix(); }
  }
  // ---------- 後製 ----------
  /* 場景畫完再過一道後製，畫面才像一張「算好的圖」而不是即時預覽。做法對照離線算圖的收尾流程（AO、邊緣受光、Bloom／Glare、景深、色彩管理、暗角）：
       場景 → HDR 畫布（多重取樣＋深度）→ 半解析度的環境光遮蔽（牆角、屋簷下、樓與樓之間、樹下會暗）與邊緣受光（凸出來的稜線亮一點）
            → 逐級縮小做光暈與景深用的模糊 → 合成：銳化、移軸景深、AO、光暈 → 色調映射 → 調色、暗角、抖色 → 螢幕
     只在中、高畫質開。裝置不支援 HDR 畫布、第一張畫出來是黑的、或開了以後一直低於 22 fps，會自己降一級或關掉；
     玩家在選單可以改（存 localStorage 'warmth.wander.fx'：auto／on／lite／off）。拍照（grab）走同一條路，用另一組比較小的畫布。 */
  const fx = (() => {
    const ext = renderer.extensions, okHdr = !!(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
    const FXKEY = 'warmth.wander.fx', CAPKEY = 'warmth.wander.fxcap';
    let setting = 'auto', cap = 2;
    try { const v = localStorage.getItem(FXKEY); if (v === 'on' || v === 'lite' || v === 'off') setting = v; const c = localStorage.getItem(CAPKEY); if (c === '1' || c === '0') cap = +c; } catch (e) { /* 略過 */ }
    const base = renderer.render.bind(renderer), v2 = new T.Vector2();
    const S = { level: 0, failed: !okHdr, why: okHdr ? '' : 'no-hdr', capturing: false, checks: 0, slow: 0, age: 0, dof: 1, focus: 300, night: 0, fogD: 0.0003, sun: 1 };
    const want = () => S.failed ? 0 : setting === 'off' ? 0 : setting === 'on' ? 2 : setting === 'lite' ? 1 : (W3D.gpu && W3D.gpu.soft) ? 0 : Math.min(cap, Q.tier === 'high' ? 2 : Q.tier === 'mid' ? 1 : 0);
    const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const mk = (fs, uniforms, o) => new T.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false }, o || {}));
    const qScene = new T.Scene(), qCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2), null); quad.frustumCulled = false; qScene.add(quad);
    const draw = (m, target) => { quad.material = m; renderer.setRenderTarget(target); base(qScene, qCam); };
    const LIN = 'uniform float uPA, uPB; float lin(float d) { return uPB / (d * 2.0 - 1.0 + uPA); }\n';   // 深度值 → 離鏡頭的距離（公尺）

    /* 環境光遮蔽（Scalable Ambient Obscurance 的估計式；半徑跟著距離放大，近看遠看都有）＋邊緣受光（深度比上下左右的鄰居近的地方＝稜線，亮一點；凹縫暗一點） */
    const uAO = { tDepth: { value: null }, uInvProj: { value: new T.Matrix4() }, uTexel: { value: new T.Vector2() }, uRad: { value: new T.Vector2() }, uK: { value: 0.03 }, uInt: { value: 1 }, uPix: { value: 0.001 }, uZK: { value: 1 } };
    const aoMat = (taps) => mk(`#define TAPS ${taps}
      uniform sampler2D tDepth; uniform mat4 uInvProj; uniform vec2 uTexel, uRad; uniform float uK, uInt, uPix, uZK; varying vec2 vUv;
      vec3 vq(vec2 uv, float d) { vec4 h = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return h.xyz / h.w; }
      vec3 vp(vec2 uv) { return vq(uv, texture2D(tDepth, uv).r); }
      const float B4[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);   // 取樣方向每 4×4 個像素轉一輪，之後的模糊剛好把這個花紋抹平
      void main() {
        float d0 = texture2D(tDepth, vUv).r;
        if (d0 >= 0.99999) { gl_FragColor = vec4(1.0, 0.5, 0.0, 1.0); return; }
        vec2 ox = vec2(uTexel.x * 2.0, 0.0), oy = vec2(0.0, uTexel.y * 2.0);
        float dl = texture2D(tDepth, vUv - ox).r, dr = texture2D(tDepth, vUv + ox).r, du = texture2D(tDepth, vUv + oy).r, dd = texture2D(tDepth, vUv - oy).r;
        vec3 P = vq(vUv, d0), Pl = vq(vUv - ox, dl), Pr = vq(vUv + ox, dr), Pu = vq(vUv + oy, du), Pd = vq(vUv - oy, dd);
        vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl, dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
        vec3 N = normalize(cross(dx, dy));
        float dist = -P.z, R = clamp(uK * dist, 0.9, 70.0), R2 = R * R, ao = 0.0;
        ivec2 ip = ivec2(mod(gl_FragCoord.xy, 4.0)); float rot = (B4[ip.x + ip.y * 4] + 0.5) / 16.0 * 6.2831853;
        /* 邊緣：深度緩衝的值在平面上是線性的，所以「四個鄰居的平均 − 自己」在平面上是 0；凸出來的稜線、輪廓是正的，凹縫是負的 */
        float edge = clamp(((dl + dr + du + dd) * 0.25 - d0) * uZK * dist / uPix, -1.0, 1.0);
        vec2 rad = uRad * (R / max(uK * dist, 1e-4));
        for (int i = 0; i < TAPS; i++) {
          float fi = (float(i) + 0.5) / float(TAPS), an = float(i) * 2.3999632 + rot;
          vec3 Qp = vp(vUv + vec2(cos(an), sin(an)) * sqrt(fi) * rad), v = Qp - P; float vv = dot(v, v), f = max(R2 - vv, 0.0);
          ao += f * f * f * max((dot(v, N) - 0.035 * R) / (vv + 0.012 * R2), 0.0);
        }
        ao = clamp(1.0 - ao * 5.0 * uInt / (float(TAPS) * R2 * R2 * R), 0.0, 1.0);
        gl_FragColor = vec4(ao, 0.5 + 0.5 * edge, 0.0, 1.0);
      }`, uAO);
    const mAO = { 2: aoMat(10), 1: aoMat(6) };
    /* 遮蔽的雜點抹平：橫、直各一次，跨過深度落差的地方不混（牆的陰影不會滲到天空或後面的樓） */
    const uBl = { tAO: { value: null }, tDepth: { value: null }, uDir: { value: new T.Vector2() }, uPA: { value: 0 }, uPB: { value: 1 } };
    const mBlur = mk(LIN + `uniform sampler2D tAO, tDepth; uniform vec2 uDir; varying vec2 vUv;
      void main() {
        float dc = texture2D(tDepth, vUv).r; if (dc >= 0.99999) { gl_FragColor = vec4(1.0, 0.5, 0.0, 1.0); return; }
        float zc = lin(dc), ws = 0.0; vec2 acc = vec2(0.0);
        for (int i = 0; i < 4; i++) { vec2 uv = vUv + uDir * (float(i) - 1.5); float z = lin(texture2D(tDepth, uv).r), w = max(0.0, 1.0 - abs(z - zc) / (0.05 * zc + 0.25)); acc += texture2D(tAO, uv).rg * w; ws += w; }
        gl_FragColor = vec4(acc / max(ws, 1e-4), 0.0, 1.0);
      }`, uBl);
    /* 縮小一半（四點取樣）。uThr > 0 時只留比門檻亮的部分（光暈的來源） */
    const uDn = { tSrc: { value: null }, uTexel: { value: new T.Vector2() }, uThr: { value: 0 } };
    const mDown = mk(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr; varying vec2 vUv;
      void main() {
        vec3 c = (texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb) * 0.25;
        c = min(max(c, vec3(0.0)), vec3(24.0));
        if (uThr > 0.0) { float l = max(c.r, max(c.g, c.b)), kn = uThr * 0.5, s = clamp(l - uThr + kn, 0.0, 2.0 * kn); s = s * s / (4.0 * kn + 1e-4); c *= max(s, l - uThr) / max(l, 1e-4); }
        gl_FragColor = vec4(c, 1.0);
      }`, uDn);
    /* 合成 */
    const uC = { tScene: { value: null }, tDepth: { value: null }, tAO: { value: null }, tHalf: { value: null }, tQuarter: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null },
      uTexel: { value: new T.Vector2() }, uPA: { value: 0 }, uPB: { value: 1 }, uAO: { value: 0.6 }, uEdge: { value: 0.12 }, uAOTint: { value: new T.Color(0.50, 0.55, 0.68) }, uBloom: { value: 0.5 }, uBT: { value: 2.6 },
      uDof: { value: 1 }, uFocus: { value: 300 }, uSharp: { value: 0.3 }, uFogD: { value: 0.0003 }, uVig: { value: 0.2 }, uSat: { value: 1.06 }, uCon: { value: 0.16 }, uSeed: { value: 0 }, uWarm: { value: 1 }, uDbg: { value: 0 }, uFogCol: { value: new T.Color() } };
    const mComp = mk(LIN + `uniform sampler2D tScene, tDepth, tAO, tHalf, tQuarter, tB1, tB2, tB3; uniform vec2 uTexel; uniform vec3 uAOTint, uFogCol;
      uniform float uAO, uEdge, uBloom, uBT, uDof, uFocus, uSharp, uFogD, uVig, uSat, uCon, uSeed, uWarm, uDbg; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tScene, vUv).rgb; float d = texture2D(tDepth, vUv).r, sky = step(0.99999, d), z = lin(min(d, 0.99999));
        // 移軸景深：離對焦距離越遠越糊（跟拍時＝畫面最上面的遠景和最下面的近景），主角那一帶是清楚的
        float coc = clamp((abs(z - uFocus) / uFocus - 0.6) * 0.62, 0.0, 1.0) * uDof * (1.0 - sky);
        #ifdef SHARP
        vec3 nb = (texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb + texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb) * 0.25;
        c = max(c + clamp(c - nb, -0.3 * c - 0.02, 0.3 * c + 0.02) * uSharp * (1.0 - coc) * (1.0 - sky), vec3(0.0));
        #endif
        #ifdef DOF
        c = mix(c, texture2D(tHalf, vUv).rgb, smoothstep(0.0, 0.6, coc) * 0.9); c = mix(c, texture2D(tQuarter, vUv).rgb, smoothstep(0.55, 1.0, coc) * 0.55);
        #endif
        vec4 a = texture2D(tAO, vUv); float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)), fk = 1.0 - sky;
        float keep = 1.0 - smoothstep(uBT * 0.45, uBT, lum);                         // 自己會亮的（燈、亮著的窗）不壓暗
        float ao = mix(1.0, a.r, uAO * fk * keep), e = (a.g - 0.5) * 2.0;
        c *= mix(uAOTint, vec3(1.0), ao);
        c *= 1.0 + (uEdge * max(e, 0.0) - uEdge * 0.6 * max(-e, 0.0)) * fk * keep;
        c += (texture2D(tB1, vUv).rgb * 0.46 + texture2D(tB2, vUv).rgb * 0.32 + texture2D(tB3, vUv).rgb * 0.22) * uBloom;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogCol, (1.0 - exp(-uFogD * uFogD * z * z)) * (1.0 - sky));   // 霧：和 three 內建的一樣，色調映射之後、在螢幕色彩下混
        // 調色（在螢幕色彩下做）：一點點 S 曲線、飽和度、暗部偏冷亮部偏暖、暗角，最後加半個色階的雜訊把天空的色帶抹掉
        vec3 g = clamp(gl_FragColor.rgb, 0.0, 1.0); float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
        g = mix(g, g * g * (3.0 - 2.0 * g), uCon); g = mix(vec3(l), g, uSat);
        g += (vec3(-0.012, -0.002, 0.016) * (1.0 - smoothstep(0.0, 0.5, l)) + vec3(0.014, 0.006, -0.012) * smoothstep(0.5, 1.0, l)) * uWarm;
        vec2 q = (vUv - 0.5) * vec2(0.82, 1.0); g *= 1.0 - uVig * smoothstep(0.30, 0.86, length(q) * 1.18);
        g += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        if (uDbg > 0.5) g = uDbg < 1.5 ? vec3(a.r) : uDbg < 2.5 ? vec3(a.g) : uDbg < 3.5 ? vec3(coc) : (texture2D(tB1, vUv).rgb * 0.46 + texture2D(tB2, vUv).rgb * 0.32 + texture2D(tB3, vUv).rgb * 0.22);   // 檢查用：1 遮蔽 2 邊緣 3 景深 4 光暈
        gl_FragColor = vec4(clamp(g, 0.0, 1.0), 1.0);
      }`, uC, { toneMapped: true });
    const mCompFull = mComp.clone(); mCompFull.uniforms = uC; mCompFull.defines = { SHARP: 1, DOF: 1 }; mComp.defines = {};

    function makeSet(msaa) {
      /* 深度貼圖：這份 three 沒有匯出 DepthTexture，照它的樣子做一個（DepthFormat＝1026、UnsignedIntType＝1014） */
      const depth = new T.Texture({ width: 4, height: 4, depth: 1 }, undefined, undefined, undefined, T.NearestFilter, T.NearestFilter, 1026, 1014);
      depth.isDepthTexture = true; depth.flipY = false; depth.generateMipmaps = false; depth.compareFunction = null;
      const rt = (o) => new T.WebGLRenderTarget(4, 4, Object.assign({ type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, o));
      const P = { w: 0, h: 0, depth, scene: rt({ depthBuffer: true, depthTexture: depth, samples: msaa }), ao0: rt({ type: T.UnsignedByteType }), ao1: rt({ type: T.UnsignedByteType }), half: rt(), quarter: rt(), b1: rt(), b2: rt(), b3: rt() };
      const SUB = [['ao0', 2], ['ao1', 2], ['half', 2], ['quarter', 4], ['b1', 8], ['b2', 16], ['b3', 32]];
      P.size = (w, h) => { if (P.w === w && P.h === h) return; P.w = w; P.h = h; P.ok = false; P.scene.setSize(w, h); SUB.forEach((q) => P[q[0]].setSize(Math.max(2, Math.round(w / q[1])), Math.max(2, Math.round(h / q[1])))); };
      P.dispose = () => { P.scene.dispose(); SUB.forEach((q) => P[q[0]].dispose()); depth.dispose(); };
      return P;
    }
    let main = null, aux = null, msaaOk = true;
    const drop = () => { try { if (main) main.dispose(); if (aux) aux.dispose(); } catch (e) { /* 略過 */ } main = aux = null; };
    const texel = (t, k) => t.set((k || 1) / Math.max(1, v2.x), (k || 1) / Math.max(1, v2.y));
    function frame(sc, cam) {
      const lite = S.level < 2, ms = Q.aa && msaaOk ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0, P = S.capturing ? (aux || (aux = makeSet(ms))) : (main || (main = makeSet(ms)));
      renderer.getDrawingBufferSize(v2); P.size(v2.x, v2.y);
      const kf = sc.fog; sc.fog = null; fogSelf.value = 0;   // 場景本身不上霧（霧要在色調映射之後才混，顏色才會和沒開後製時一樣）
      try {
        renderer.setRenderTarget(P.scene);
        if (!P.ok) { const gl = renderer.getContext(); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo'); P.ok = true; }   // 這台裝置做不出這種畫布：外面接住，改用不帶多重取樣的，再不行就關掉
        base(sc, cam);
      } finally { sc.fog = kf; fogSelf.value = 1; }
      const pe = cam.projectionMatrix.elements, w = P.w, h = P.h, RAD = 0.046;
      // 遮蔽
      uAO.tDepth.value = P.depth; uAO.uInvProj.value.copy(cam.projectionMatrixInverse); uAO.uTexel.value.set(1 / w, 1 / h); uAO.uRad.value.set(RAD * h / w, RAD); uAO.uK.value = RAD * 2 / pe[5]; uAO.uInt.value = 1.35; uAO.uPix.value = 2 / (pe[5] * h); uAO.uZK.value = 2 / Math.abs(pe[14]) / 4.4;
      draw(mAO[lite ? 1 : 2], P.ao0);
      uBl.tDepth.value = P.depth; uBl.uPA.value = pe[10]; uBl.uPB.value = pe[14];
      uBl.tAO.value = P.ao0.texture; uBl.uDir.value.set(1 / P.ao0.width, 0); draw(mBlur, P.ao1);
      uBl.tAO.value = P.ao1.texture; uBl.uDir.value.set(0, 1 / P.ao0.height); draw(mBlur, P.ao0);
      // 逐級縮小：一半、四分之一（景深用）→ 八分之一起只留亮部（光暈）
      const down = (src, dst, sw, sh, thr) => { uDn.tSrc.value = src.texture; uDn.uTexel.value.set(0.5 / sw, 0.5 / sh); uDn.uThr.value = thr; draw(mDown, dst); };
      down(P.scene, P.half, w, h, 0); down(P.half, P.quarter, P.half.width, P.half.height, 0);
      const thr = lerp(4.6, 0.72, Math.min(1, S.night * 1.25));   // 光暈的門檻：白天要高過太陽直射的白牆（約 3），只有真的在發光的才有；入夜降下來
      down(P.quarter, P.b1, P.quarter.width, P.quarter.height, thr); down(P.b1, P.b2, P.b1.width, P.b1.height, 0); down(P.b2, P.b3, P.b2.width, P.b2.height, 0);
      // 合成到螢幕
      uC.tScene.value = P.scene.texture; uC.tDepth.value = P.depth; uC.tAO.value = P.ao0.texture; uC.tHalf.value = P.half.texture; uC.tQuarter.value = P.quarter.texture; uC.tB1.value = P.b1.texture; uC.tB2.value = P.b2.texture; uC.tB3.value = P.b3.texture;
      uC.uTexel.value.set(1 / w, 1 / h); uC.uPA.value = pe[10]; uC.uPB.value = pe[14]; uC.uFocus.value = Math.max(2, S.focus); uC.uDof.value = S.dof; uC.uFogD.value = kf ? kf.density : 0; if (kf) kf.color.getRGB(uC.uFogCol.value, T.SRGBColorSpace);
      uC.uBT.value = thr; uC.uBloom.value = lerp(0.5, 0.72, S.night); uC.uSat.value = lerp(1.15, 1.08, S.night); uC.uCon.value = lerp(0.23, 0.18, S.night); uC.uAO.value = lerp(0.86, 0.55, S.night); uC.uEdge.value = lerp(0.34, 0.12, S.night); uC.uWarm.value = 1 - 0.5 * S.night; uC.uSeed.value = (uC.uSeed.value + 17.13) % 251;
      draw(lite ? mComp : mCompFull, null);
    }
    /* 畫出來的是不是全黑（有些裝置說支援 HDR 畫布，實際上畫不出來）：讀螢幕上五個點 */
    function black() {
      try { const gl = renderer.getContext(), px = new Uint8Array(4); renderer.getDrawingBufferSize(v2); let sum = 0; [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.3, 0.75], [0.7, 0.8]].forEach((p) => { gl.readPixels(Math.floor(v2.x * p[0]), Math.floor(v2.y * p[1]), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); sum += px[0] + px[1] + px[2]; }); return sum === 0; } catch (e) { return false; }
    }
    function fail(why) { S.failed = true; S.why = why; S.level = 0; drop(); renderer.setRenderTarget(null); }
    renderer.render = function (sc, cam) {
      if (sc !== scene || cam !== camera) return base(sc, cam);
      S.level = want();
      if (!S.level) return base(sc, cam);
      try {
        frame(sc, cam);
        if (!S.capturing && S.checks < 3) { S.checks++; if (black()) throw new Error('black'); }
      } catch (e) {
        renderer.setRenderTarget(null);
        if (msaaOk && Q.aa) { msaaOk = false; drop(); S.checks = 0; }   // 先退一步：HDR 畫布不帶多重取樣再試一次
        else { fail(e && e.message === 'black' ? 'black' : e && e.message === 'fbo' ? 'no-hdr' : 'error'); try { console.warn('[wander] 後製關閉：', e); } catch (e2) { /* 略過 */ } }
        base(sc, cam);
      }
    };
    return {
      state: S, uniforms: uC,
      get setting() { return setting; }, get level() { return S.level; }, get cap() { return cap; },
      set(v) { if (v !== 'auto' && v !== 'on' && v !== 'lite' && v !== 'off') return; setting = v; cap = 2; S.slow = 0; if (v !== 'off') { S.failed = !okHdr; S.why = okHdr ? '' : 'no-hdr'; S.checks = 0; msaaOk = true; } try { if (v === 'auto') localStorage.removeItem(FXKEY); else localStorage.setItem(FXKEY, v); localStorage.removeItem(CAPKEY); } catch (e) { /* 略過 */ } },
      /* 自動模式下的保險：開著後製一直低於 22 fps（連續三秒多）就降一級，記下來，下次不再試 */
      govern(dt, fps) {
        S.age += dt; if (setting !== 'auto' || !S.level || S.age < 6 || !fps) return;
        S.slow = fps < 22 ? S.slow + dt : Math.max(0, S.slow - dt);
        if (S.slow > 3.2) { cap = S.level - 1; S.slow = 0; try { localStorage.setItem(CAPKEY, String(cap)); } catch (e) { /* 略過 */ } }
      },
      dispose() { renderer.render = base; drop(); }
    };
  })();

  /* 另外畫一張指定大小的圖。view＝null：用目前相機的整個視野（不帶偏移）；view＝[全寬, 全高, x, y, 寬, 高]：只取畫面上的那一塊（觀景窗）。
     畫完把畫布與相機還原；redraw＝false 時不重畫（呼叫的人還要先還原天光再自己畫）。 */
  function grab(w, h, q, view, redraw) {
    const pr = renderer.getPixelRatio(), sz = renderer.getSize(new T.Vector2()), asp = camera.aspect, kv = camera.view && camera.view.enabled ? Object.assign({}, camera.view) : null, px = glowU.uPx.value;
    let url = '';
    try {
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      if (view) { camera.aspect = view[0] / view[1]; camera.setViewOffset(view[0], view[1], view[2], view[3], view[4], view[5]); } else { camera.aspect = w / h; camera.clearViewOffset(); }
      camera.updateProjectionMatrix(); glowU.uPx.value = (view ? h * view[1] / view[5] : h) / (2 * Math.tan(camera.fov * Math.PI / 360));
      fx.state.capturing = true; renderer.render(scene, camera); url = renderer.domElement.toDataURL('image/jpeg', q || 0.82);
    } catch (e) { url = ''; }
    fx.state.capturing = false;
    renderer.setPixelRatio(pr); renderer.setSize(sz.x, sz.y, false); camera.aspect = asp; glowU.uPx.value = px;
    if (kv) camera.setViewOffset(kv.fullWidth, kv.fullHeight, kv.offsetX, kv.offsetY, kv.width, kv.height); else camera.clearViewOffset();
    camera.updateProjectionMatrix(); if (redraw !== false) renderer.render(scene, camera);
    return url;
  }

  const V = {
    stage, city, state, get mode() { return mode; },
    inset(y) { vs.y = Math.max(0, +y || 0); },
    env(o, hard) { for (const k in o) E[k] = o[k]; if (hard) for (const k in cur) if (k in o) cur[k] = o[k]; },
    mode: undefined,
    setMode,
    focus(x, y, z) { anchor.position.set(x, y + (mode === 'street' ? 1.7 : 0), z); anchor.updateMatrixWorld(); focusSet = true; },
    /* 跟拍時把鏡頭慢慢繞到指定方位（到了一個地方，轉去看得到門面／天際線的那一側）；使用者正在拖或剛拖過就不動 */
    orbitTo(az, polar, ms) {
      if ((mode !== 'follow' && mode !== 'street') || rig.interacting) return false;
      const st = mode === 'street', p = rig.pose();   // 轉場途中呼叫時 pose 還在半路上，所以距離與俯角都夾回這個鏡頭該有的範圍
      const d = st ? (p.dist > 40 ? 11 : clamp(p.dist, 5, 40)) : clamp(followD || 300, 110, 520), ph = st ? 1.5 : clamp(polar == null ? p.polar : polar, 0.2, 1.4);
      rig.follow(anchor, { lerp: st ? 6 : 5, heading: st, ms: ms == null ? 2600 : ms, fov: st ? 62 : 34, offset: [Math.sin(az) * Math.sin(ph) * d, Math.cos(ph) * d, Math.cos(az) * Math.sin(ph) * d] }); return true;
    },
    idleMs() { return rig.interacting ? 0 : performance.now() - touchAt; },
    /* 飛去看一個地方：y＝看的高度（高樓看腰部，整棟才進得了畫面）；polar、az 不給就沿用現在的俯角與方位 */
    flyTo(x, z, dist, ms, y, polar, az) { const p = rig.pose(); setMode('free'); const d = dist || 320, ly = y || 0, ph = polar != null ? polar : clamp(p.polar, 0.7, ly > 40 ? 1.25 : 1.05), th = az != null ? az : p.azimuth; return rig.flyTo({ look: [x, ly, z], pos: [x + Math.sin(th) * Math.sin(ph) * d, ly + Math.cos(ph) * d, z + Math.cos(th) * Math.sin(ph) * d], fov: polar != null ? 44 : 34 }, ms == null ? 1200 : ms); },
    /* 煙火：fireworks(秒數) 現在就放一段（預演）；fireworks() 回傳 { on, h0, h1 }（時刻表） */
    fireworks(sec) { if (sec && fw) FW.prev = Math.min(90, +sec); return { has: !!fw, on: !!state.fireworks, h0: FW.h0, h1: FW.h1 }; },
    project(x, y, z) { tv.set(x, y, z); const d = camera.position.distanceTo(tv), s = stage.toScreen(tv); s.dist = d; return s; },
    chars(list) {
      const seen = new Set();
      list.forEach((c) => {
        seen.add(c.id); let r = rings.get(c.id);
        if (!r) { const g = new T.Group(), mat = new T.MeshBasicMaterial({ color: c.color, transparent: true, opacity: 0.9, depthWrite: false, fog: false }), ring = new T.Mesh(ringGeo, mat), dot = new T.Mesh(dotGeo, mat); g.add(ring); g.add(dot); g.renderOrder = 12; scene.add(g); r = { g, ring, mat }; rings.set(c.id, r); }
        r.bx = c.x; r.by = c.y + 0.22; r.bz = c.z; r.slot = c.slot || 0; r.slots = c.slots || 1; r.sel = !!c.sel; r.mat.color.set(c.color); r.g.visible = c.visible !== false; r.ring.visible = r.sel;
      });
      rings.forEach((r, id) => { if (!seen.has(id)) { scene.remove(r.g); rings.delete(id); } });
    },
    trail(id, color, pts, sel) {
      let t = trails.get(id);
      if (!t) { const g = new T.BufferGeometry(), pos = new Float32Array(TMAX * 6), side = new Float32Array(TMAX * 6), idx = new Uint32Array((TMAX - 1) * 6); for (let i = 0; i + 1 < TMAX; i++) idx.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aSide', new T.BufferAttribute(side, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), 6000); const ms = new T.Mesh(g, trailMat(color)); ms.frustumCulled = false; ms.renderOrder = 10; scene.add(ms); t = { g, ms, pos, side, n: 0, len: 0, last: null }; trails.set(id, t); }
      t.ms.material.uniforms.uCol.value.set(color); t.ms.visible = layers.trails; t.ms.material.uniforms.uOp.value = sel === false ? 0.42 : 0.8; t.ms.material.uniforms.uW.value = sel === false ? 0.62 : 1; t.ms.renderOrder = sel === false ? 9 : 10;
      /* pts＝[[x, z, 時間, 地面高度]…]（wander-sim.js 的軌跡）。只補寫新增的點；換日（變短）或超過上限（只留最後 TMAX 點）時整條重寫 */
      const L = pts.length, lastP = L ? pts[L - 1] : null;
      if (L === t.len && lastP === t.last) return;
      const off = Math.max(0, L - TMAX), n = L - off, from = off > 0 || L < t.len ? 0 : Math.max(0, t.len - 2);
      for (let i = from; i < n; i++) {
        const j = off + i, p = pts[j], a = pts[Math.max(0, j - 1)], b = pts[Math.min(L - 1, j + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, y = (p[3] == null ? 0.15 : p[3]) + 0.3;
        for (let k = 0; k < 2; k++) { const o = i * 6 + k * 3, sg = k ? 1 : -1; t.pos[o] = p[0]; t.pos[o + 1] = y; t.pos[o + 2] = p[1]; t.side[o] = -dz / l * sg; t.side[o + 1] = 0; t.side[o + 2] = dx / l * sg; }
      }
      t.n = n; t.len = L; t.last = lastP; t.g.setDrawRange(0, Math.max(0, (n - 1) * 6)); t.g.attributes.position.needsUpdate = true; t.g.attributes.aSide.needsUpdate = true;
    },
    clearTrail(id) { const t = trails.get(id); if (t) { t.n = 0; t.len = 0; t.last = null; t.g.setDrawRange(0, 0); } },
    ferry(u) { ferryS.u = clamp(u, 0, 1); },
    tour(x, z, h, on) { tourB.visible = !!on; if (on) { tourB.position.set(x, 0.55, z); tourB.rotation.y = h || 0; } },
    lens(fov) { const p = rig.pose(); rig.flyTo({ pos: p.pos, look: p.look, fov }, 220); },
    ev(v) { evBias = v || 0; },
    /* 玩家的相機：rect＝觀景窗在畫面上的位置（CSS 像素，{ x, y, w, h }），拍下來的就是框裡看到的 */
    shoot(rect, scale, q) {
      const cw = el.clientWidth, ch = el.clientHeight, r = rect || { x: 0, y: 0, w: cw, h: ch }, k = scale || 2;
      rings.forEach((g) => { g.g.visible = false; }); const url = grab(Math.round(r.w * k), Math.round(r.h * k), q || 0.86, [cw, ch, r.x, vs.ay + r.y, r.w, r.h], false); rings.forEach((g) => { g.g.visible = true; });
      renderer.render(scene, camera); return url;
    },
    /* 用當時的天光重拍一張：env＝拍照那一刻的時間與天氣 */
    snap(o, env) { const kE = Object.assign({}, E), kC = Object.assign({}, cur), kb = evBias; Object.assign(E, env); for (const k in cur) if (k in env) cur[k] = env[k]; evBias = o.ev || 0; frame(0.0001); const url = V.photo(o, true); Object.assign(E, kE); Object.assign(cur, kC); evBias = kb; frame(0.0001); renderer.render(scene, camera); return url; },
    layer(name, on) { layers[name] = !!on; if (name === 'buildings') { const im = city.stats.imarks; if (im && im.ground) geo.setDrawRange(0, on ? Infinity : im.ground); else cityMesh.visible = !!on; renderer.shadowMap.needsUpdate = true; } if (name === 'trails') trails.forEach((t) => { t.ms.visible = !!on; }); if (name === 'transit') transit.visible = !!on; },
    layers,
    photo(o, noRedraw) {
      const keep = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, near: camera.near, ex: stage.exposure };
      camera.position.set(o.pos[0], o.pos[1], o.pos[2]); camera.lookAt(o.look[0], o.look[1], o.look[2]); camera.fov = o.fov || 50; camera.near = 0.6; camera.updateMatrixWorld(); sky.position.copy(camera.position);
      if (o.ev) stage.exposure = keep.ex * Math.pow(2, o.ev);
      rings.forEach((r) => { r.g.visible = false; }); trails.forEach((t) => { t.ms.visible = false; });
      const kf = fx.state.focus, kd = fx.state.dof; fx.state.focus = Math.hypot(o.pos[0] - o.look[0], o.pos[1] - o.look[1], o.pos[2] - o.look[2]) * 1.6; fx.state.dof = 0.7;   // 照片：對焦在被拍的東西稍後面，遠景柔一點
      const url = grab(o.w || 480, o.h || 360, o.q || 0.8, null, false); fx.state.focus = kf; fx.state.dof = kd;
      rings.forEach((r) => { r.g.visible = true; }); trails.forEach((t) => { t.ms.visible = layers.trails; });
      camera.position.copy(keep.p); camera.quaternion.copy(keep.q); camera.fov = keep.fov; camera.near = keep.near; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); stage.exposure = keep.ex; sky.position.copy(camera.position);
      if (!noRedraw) renderer.render(scene, camera);
      return url;
    },
    pose() { return rig.pose(); },
    fx,
    dispose() { fx.dispose(); stage.dispose(); }
  };
  delete V.mode; Object.defineProperty(V, 'mode', { get() { return mode; } });
  return V;
}

const api = { mount, supported: W3D.supported, W3D };
window.Wander3D = api;
try { window.dispatchEvent(new Event('wander3d:ready')); } catch (e) { /* 略過 */ }
export default api;
