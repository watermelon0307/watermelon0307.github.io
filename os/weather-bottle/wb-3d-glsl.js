/* WEATHER BOTTLE｜天氣瓶 — 著色器（os/weather-bottle/wb-3d-glsl.js，ES module）
   全部自己寫的小著色器，顏色直接用 sRGB 計算、直接輸出（沒有色調映射）：調色時「寫什麼色就是什麼色」。
   半透明的東西一律輸出「預乘過透明度」的顏色（rgb 已經乘上 a），瓶內那張圖（render target）的透明度才會對。 */

const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n + 17.17)); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;

/* ───────── 天空（鋪滿瓶內那張圖的一個大三角形）─────────
   q＝以瓶子中心為原點、世界單位的平面座標（x 往右、y 往上），由 uMap 從螢幕位置換算。
   太陽、月亮（含月相）、星星、流星、彩虹、閃電都畫在這裡，所以轉動瓶子時天空的構圖不會跑掉。 */
export const SKY_V = /* glsl */`
varying vec2 vNdc;
void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }
`;
export const SKY_F = /* glsl */`
precision highp float;
varying vec2 vNdc;
uniform vec4 uMap;          // ndc → q：q = (ndc - uMap.xy) / uMap.zw
uniform vec3 uTop, uMid, uHor, uSunC;
uniform vec4 uY;            // x 水面高度、y 天空頂、z 淡出開始、w 淡出結束
uniform vec4 uSun;          // xy 位置、z 圓盤、w 光暈
uniform vec4 uMoon;         // xy 位置、z 亮度、w 月相 0…1
uniform float uStars, uTime, uFlash, uRainbow, uGlow, uRad;
uniform vec4 uMet;          // xy 起點、z 方向角、w 進度（<0＝沒有）
uniform vec4 uBow;          // xy 圓心、z 半徑、w 寬度
uniform vec2 uBolt[8];
uniform float uBoltA;
${NOISE}
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0); return length(pa - ba * h); }
vec3 spectrum(float h){   // h：0（外圈，紅）…1（內圈，紫）
  vec3 c = mix(vec3(1.0, 0.36, 0.36), vec3(1.0, 0.66, 0.3), smoothstep(0.0, 0.2, h));
  c = mix(c, vec3(1.0, 0.92, 0.42), smoothstep(0.16, 0.36, h));
  c = mix(c, vec3(0.5, 0.9, 0.52), smoothstep(0.34, 0.54, h));
  c = mix(c, vec3(0.4, 0.74, 1.0), smoothstep(0.52, 0.72, h));
  c = mix(c, vec3(0.62, 0.52, 0.98), smoothstep(0.72, 0.94, h));
  return c;
}
void main(){
  vec2 q = (vNdc - uMap.xy) / uMap.zw;
  float t = clamp((q.y - uY.x) / (uY.y - uY.x), 0.0, 1.0);
  vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.46, t));
  col = mix(col, uTop, smoothstep(0.38, 1.0, t));
  // 地平線的光（日出、日落、夜裡城市的微光）
  col += uSunC * uGlow * 0.16 * exp(-t * 5.0) * (0.6 + 0.4 * exp(-abs(q.x - uSun.x) * 1.6));
  // 星星：三層大小不同的格子，各自閃爍
  if (uStars > 0.01) {
    float st = 0.0;
    for (int i = 0; i < 3; i++) {
      float sc = 9.0 + float(i) * 7.0; vec2 g = q * sc + float(i) * 31.7, id = floor(g), f = fract(g) - 0.5;
      vec2 o = (h22(id) - 0.5) * 0.7; float r = h21(id + 3.3);
      float d = length(f - o), tw = 0.62 + 0.38 * sin(uTime * (0.8 + r * 2.2) + r * 40.0);
      st += step(0.58 - float(i) * 0.1, r) * smoothstep(0.085 - float(i) * 0.016, 0.0, d) * tw * (0.5 + r * 0.9);
    }
    col += vec3(0.9, 0.94, 1.0) * st * uStars * smoothstep(0.02, 0.4, t);
  }
  // 太陽：圓盤＋兩層光暈＋很淡的光芒
  if (uSun.z + uSun.w > 0.01) {
    vec2 ds = q - uSun.xy; float d = length(ds), ang = atan(ds.y, ds.x);
    float rays = 0.5 + 0.5 * sin(ang * 9.0 + uTime * 0.12) * sin(ang * 5.0 - uTime * 0.07);
    col += uSunC * uSun.w * (0.5 * exp(-d * 5.5 / uRad) + 0.26 * exp(-d * 1.9 / uRad) * (0.8 + 0.2 * rays));
    float disc = smoothstep(0.135 * uRad, 0.118 * uRad, d);
    col = mix(col, mix(uSunC, vec3(1.0), 0.55), disc * uSun.z);
  }
  // 月亮：照月相畫明暗交界，表面有一點點紋理，外面一圈柔光
  if (uMoon.z > 0.01) {
    float R = 0.15 * uRad; vec2 m = (q - uMoon.xy) / R; float d = length(m), a = 6.2831853 * uMoon.w;
    float illum = 0.5 - 0.5 * cos(a);
    col += vec3(0.62, 0.72, 1.0) * uMoon.z * illum * (0.34 * exp(-max(d - 1.0, 0.0) * 2.6) * step(1.0, d) + 0.1 * exp(-d * 1.2));
    if (d < 1.04) {
      float z = sqrt(max(1.0 - d * d, 0.0)); vec3 n = vec3(m, z), Ld = vec3(sin(a), 0.0, -cos(a));
      float lit = smoothstep(-0.06, 0.1, dot(n, Ld));
      float tex = 0.86 + 0.14 * fbm(m * 2.6 + 4.0) - 0.1 * smoothstep(0.26, 0.2, length(m - vec2(-0.3, 0.2))) - 0.08 * smoothstep(0.2, 0.15, length(m - vec2(0.25, -0.3)));
      vec3 dk = col * 0.8 + vec3(0.03, 0.04, 0.07);     // 背光的那一面：不是黑的，是夜空的顏色再帶一點地球反照
      vec3 mc = mix(dk, vec3(1.0, 0.97, 0.88) * tex * (0.82 + 0.18 * z), lit);
      col = mix(col, mc, smoothstep(1.04, 0.97, d) * uMoon.z);
    }
  }
  // 彩虹：一道弧，外紅內紫，靠近地面與兩端淡掉
  if (uRainbow > 0.01) {
    float d = length(q - uBow.xy), h = (uBow.z - d) / uBow.w;
    float band = smoothstep(0.0, 0.14, h) * smoothstep(1.0, 0.8, h);
    float up = smoothstep(uY.x + 0.02, uY.x + 0.34, q.y);
    col = mix(col, col * 0.6 + spectrum(h) * 0.62, band * up * uRainbow * 0.78);
    col += vec3(1.0) * 0.05 * uRainbow * up * smoothstep(-1.4, 0.0, h) * step(h, 0.0);
  }
  // 流星
  if (uMet.w >= 0.0) {
    vec2 dir = vec2(cos(uMet.z), sin(uMet.z)), head = uMet.xy + dir * uMet.w * 1.5 * uRad, tail = head - dir * 0.5 * uRad;
    float d = seg(q, tail, head), along = clamp(dot(q - tail, dir) / (0.5 * uRad), 0.0, 1.0);
    float fade = sin(clamp(uMet.w, 0.0, 1.0) * 3.14159);
    col += vec3(0.95, 0.97, 1.0) * fade * (smoothstep(0.012, 0.0, d) * along * along + 0.5 * smoothstep(0.05, 0.0, length(q - head)));
  }
  // 閃電：整片天空亮一下＋一道折線
  col += vec3(0.72, 0.78, 1.0) * uFlash * (0.16 + 0.34 * smoothstep(0.0, 1.0, t));
  if (uBoltA > 0.01) {
    float d = 9.0; for (int i = 0; i < 7; i++) d = min(d, seg(q, uBolt[i], uBolt[i + 1]));
    col += vec3(0.9, 0.93, 1.0) * uBoltA * (smoothstep(0.013, 0.003, d) * 1.4 + 0.5 * exp(-d * 16.0));
  }
  float a = 1.0 - smoothstep(uY.z, uY.w, q.y);
  gl_FragColor = vec4(col * a, a);
}
`;

/* ───────── 小世界的表面（地形、樹、小屋、動物；瓶外的瓶塞、吊牌也用同一支）─────────
   aCol 頂點顏色；aFx.x 自發光（夜裡的窗）、aFx.y 隨風擺動的份量、aFx.z 會不會積雪 */
export const SURF_V = /* glsl */`
attribute vec3 aCol;
attribute vec3 aFx;
uniform float uTime, uWind, uCover;
uniform vec2 uWindDir;
varying vec3 vN, vW, vC, vFx;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  if (aFx.y > 0.0) {
    float ph = w.x * 3.1 + w.z * 2.3;
    float g = sin(uTime * (1.5 + uWind * 2.6) + ph) * (0.012 + 0.055 * uWind) + sin(uTime * 4.7 + ph * 2.0) * 0.012 * uWind + uWind * 0.07;
    w.xz += uWindDir * g * aFx.y; w.y -= abs(g) * aFx.y * 0.35;
  }
  w.xyz += vec3(0.0, 1.0, 0.0) * uCover * aFx.z * 0.028 * smoothstep(0.2, 0.9, n.y);
  vN = n; vW = w.xyz; vC = aCol; vFx = aFx;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const SURF_F = /* glsl */`
precision highp float;
varying vec3 vN, vW, vC, vFx;
uniform vec3 uLightDir, uLightC, uAmbC, uFogC, uRimC;
uniform float uLightI, uAmbI, uFog, uCover, uWet, uGlow, uFlash, uBaseY, uSpec;
uniform vec3 uView;         // 瓶內＝攝影機位置；用來算邊緣光與霧的遠近
${NOISE}
void main(){
  vec3 N = normalize(vN), V = normalize(uView - vW), L = normalize(uLightDir);
  vec3 alb = vC;
  // 濕：顏色變深一點、多一點反光
  alb *= 1.0 - 0.16 * uWet;
  // 積雪：朝上的面先白，越積越多
  float sn = 0.0;
  if (uCover > 0.001 && vFx.z > 0.0) {
    float nz = vnoise(vW.xz * 9.0) * 0.22;
    sn = smoothstep(0.95 - 0.8 * uCover, 1.05 - 0.55 * uCover, N.y + nz) * vFx.z * smoothstep(0.0, 0.12, uCover);
    alb = mix(alb, vec3(0.9, 0.93, 0.98), sn);
  }
  float nl = dot(N, L), wrap = clamp(nl * 0.62 + 0.38, 0.0, 1.0);
  float ao = mix(0.72, 1.0, smoothstep(uBaseY - 0.04, uBaseY + 0.22, vW.y));
  vec3 col = alb * (uAmbC * uAmbI * (0.62 + 0.38 * N.y) + uLightC * uLightI * wrap * wrap) * ao;
  // 邊緣光（天空的顏色從背後勾一圈）
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  col += uRimC * rim * (0.16 + 0.2 * sn) * uAmbI;
  // 反光：濕的時候、或材質本來就亮（uSpec）
  vec3 H = normalize(L + V); float sp = pow(max(dot(N, H), 0.0), 36.0);
  col += uLightC * uLightI * sp * (0.3 * uWet + uSpec);
  // 夜裡會亮的地方（窗、路燈）
  col += vec3(1.0, 0.84, 0.52) * vFx.x * (0.2 + uGlow * 1.25);
  // 閃電
  col += alb * vec3(0.7, 0.76, 1.0) * uFlash * 0.6 * clamp(N.y * 0.5 + 0.6, 0.0, 1.0);
  // 霧
  float dz = dot(vW - uView, normalize(-uView)) - length(uView);   // 比瓶子中心遠多少（負的＝比較近）
  col = mix(col, uFogC, clamp(uFog * (0.26 + 0.44 * smoothstep(-0.8, 1.0, dz)), 0.0, 0.9));
  // 亮部收一下（雪地、白牆不要整片死白）
  vec3 ov = max(col - 0.76, 0.0); col = col - ov + ov / (1.0 + ov * 3.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

/* ───────── 雲（幾顆球併成一朵；上亮下暗、邊緣透光）───────── */
export const CLOUD_V = /* glsl */`
varying vec3 vN, vW; varying float vY;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vW = w.xyz; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const CLOUD_F = /* glsl */`
precision highp float;
varying vec3 vN, vW; varying float vY;
uniform vec3 uLit, uShade, uLightDir, uLightC, uView, uFogC;
uniform float uAlpha, uFlash, uLightI, uFog;
void main(){
  vec3 N = normalize(vN), V = normalize(uView - vW);
  float k = clamp(N.y * 0.55 + 0.5 + dot(N, normalize(uLightDir)) * 0.3, 0.0, 1.0);
  vec3 col = mix(uShade, uLit, smoothstep(0.12, 0.92, k));
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
  col += uLightC * rim * 0.16 * uLightI + vec3(0.75, 0.8, 1.0) * uFlash * (0.22 + 0.5 * rim);
  col = mix(col, uFogC, uFog * 0.3);
  float a = uAlpha * (1.0 - rim * 0.45);
  gl_FragColor = vec4(col * a, a);
}
`;

/* ───────── 水面（圓盤）：映著天色、雨的漣漪、太陽的碎光；下雪時慢慢結成冰 ───────── */
export const WATER_V = /* glsl */`
varying vec3 vW; varying vec2 vL;
void main(){ vL = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const WATER_F = /* glsl */`
precision highp float;
varying vec3 vW; varying vec2 vL;
uniform vec3 uHor, uMid, uTop, uLightDir, uLightC, uView, uFogC;
uniform float uTime, uRipple, uRain, uCover, uLightI, uFlash, uShore, uRad, uFog, uSun;
${NOISE}
float rings(vec2 p, float sc, float sp, float seed){
  vec2 g = p * sc, id = floor(g), f = fract(g) - 0.5; float s = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), c = id + o; float r = h21(c + seed);
    vec2 pos = o + (h22(c + seed * 1.7) - 0.5) * 0.7;
    float ph = fract(uTime * sp * (0.7 + r * 0.6) + r * 7.0), d = length(f - pos);
    s += sin(clamp((d - ph * 0.9) * 26.0, -3.1416, 3.1416) + 1.5708) * smoothstep(0.9, 0.0, ph) * smoothstep(0.02, 0.1, ph) * smoothstep(0.95, 0.5, d + 0.3 * (1.0 - ph)) * 0.5;
  }
  return s;
}
void main(){
  vec3 V = normalize(uView - vW);
  float rr = length(vL) / uRad;
  // 水波：很緩的起伏＋雨滴的漣漪
  float wv = sin(vL.x * 9.0 + uTime * 0.9) * sin(vL.y * 7.0 - uTime * 0.7) * 0.5 + fbm(vL * 5.0 + uTime * 0.15) - 0.5;
  float rp = (rings(vL, 4.2, 0.55, 1.0) + rings(vL, 6.6, 0.75, 9.0)) * uRain;
  float h = wv * (0.25 + 0.75 * uRipple) * 0.5 + rp;
  vec3 N = normalize(vec3(dFdx(h) * 28.0, 1.0, dFdy(h) * 28.0));
  float fr = pow(1.0 - clamp(dot(vec3(0.0, 1.0, 0.0), V), 0.0, 1.0), 2.0);
  vec3 deep = mix(uMid, uTop, 0.5) * vec3(0.5, 0.62, 0.72), refl = mix(uMid, uHor, 0.6);
  vec3 col = mix(deep, refl, clamp(0.34 + fr * 0.9 + h * 0.5, 0.0, 1.0));
  // 太陽／月亮的碎光
  vec3 H = normalize(normalize(uLightDir) + V);
  col += uLightC * uLightI * uSun * pow(max(dot(normalize(N + vec3(0.0, 2.0, 0.0)), H), 0.0), 70.0) * 0.8;
  col += vec3(1.0) * rp * 0.5 * (0.3 + uLightI * 0.5);
  // 岸邊與玻璃邊一圈淡淡的亮線
  col += vec3(1.0) * 0.1 * (smoothstep(uShore + 0.1, uShore, rr) * smoothstep(uShore - 0.06, uShore, rr) + smoothstep(0.9, 1.0, rr) * 0.7);
  // 結冰
  float ice = smoothstep(0.25, 0.85, uCover + (fbm(vL * 3.0) - 0.5) * 0.3);
  vec3 icec = mix(vec3(0.82, 0.9, 0.97), vec3(0.95, 0.97, 1.0), fbm(vL * 9.0)) * (0.55 + 0.45 * (uLightI + 0.3));
  col = mix(col, icec, ice * 0.86);
  col += vec3(0.7, 0.76, 1.0) * uFlash * 0.35;
  col = mix(col, uFogC, uFog * 0.3);
  float a = mix(0.84, 0.97, max(fr, ice));
  gl_FragColor = vec4(col * a, a);
}
`;
// 水的側面（從玻璃側邊看進去的那一截水）
export const WBODY_V = /* glsl */`
varying float vY; varying vec3 vN, vW;
void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const WBODY_F = /* glsl */`
precision highp float;
varying float vY; varying vec3 vN, vW;
uniform vec3 uMid, uTop, uView;
uniform float uY0, uY1, uCover, uLightI, uTime;
void main(){
  float t = clamp((vY - uY0) / (uY1 - uY0), 0.0, 1.0);
  vec3 deep = mix(uMid, uTop, 0.6) * vec3(0.34, 0.5, 0.64), top = mix(uMid, uTop, 0.3) * vec3(0.6, 0.78, 0.88);
  vec3 col = mix(deep, top, t * t) * (0.7 + 0.3 * uLightI);
  col = mix(col, vec3(0.8, 0.88, 0.95) * (0.6 + 0.4 * uLightI), uCover * 0.35 * t);
  float a = mix(0.72, 0.5, t);
  gl_FragColor = vec4(col * a, a);
}
`;

/* ───────── 雨絲（每滴四個頂點的細長片，沿著落下的方向拉長）───────── */
export const RAIN_V = /* glsl */`
attribute vec2 aCorner;
uniform vec3 uVel; uniform float uLen, uWidth;
varying float vEnd;
void main(){
  vec3 dir = normalize(uVel);
  vec4 a = viewMatrix * vec4(position, 1.0), b = viewMatrix * vec4(position - dir * uLen, 1.0);
  vec2 d = normalize(a.xy - b.xy + vec2(1e-5)), nrm = vec2(-d.y, d.x);
  vec4 p = mix(a, b, aCorner.y); p.xy += nrm * aCorner.x * uWidth;
  vEnd = aCorner.y; gl_Position = projectionMatrix * p;
}
`;
export const RAIN_F = /* glsl */`
precision highp float;
varying float vEnd; uniform vec3 uColor; uniform float uAlpha;
void main(){ float a = uAlpha * (1.0 - vEnd) * 0.9; gl_FragColor = vec4(uColor * a, a); }
`;

/* ───────── 點狀的粒子：雪、落葉、沙塵、星砂（每一顆有自己的大小、顏色、轉角）───────── */
export const PT_V = /* glsl */`
attribute vec4 aData;       // x 大小、y 轉角、z 色調 0…1、w 透明度
uniform float uPx;
varying vec4 vD;
void main(){ vD = aData; vec4 mv = viewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, aData.x * uPx / -mv.z); gl_Position = projectionMatrix * mv; }
`;
export const PT_F = /* glsl */`
precision highp float;
varying vec4 vD;
uniform vec3 uColA, uColB; uniform float uAlpha, uKind;   // 0 雪（柔圓）、1 葉子（橢圓會轉）、2 塵（小圓）、3 星砂（十字光）
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vD.y), s = sin(vD.y); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float m;
  if (uKind < 0.5) m = smoothstep(1.0, 0.25, length(p));
  else if (uKind < 1.5) { vec2 e = p * vec2(1.0, 2.1); m = smoothstep(1.0, 0.82, length(e)) * (0.8 + 0.2 * step(0.0, p.x)); }
  else if (uKind < 2.5) m = smoothstep(1.0, 0.1, length(p)) * 0.9;
  else m = max(smoothstep(1.0, 0.0, length(p * vec2(1.0, 7.0))), smoothstep(1.0, 0.0, length(p * vec2(7.0, 1.0)))) + smoothstep(0.5, 0.0, length(p));
  float a = clamp(m, 0.0, 1.0) * vD.w * uAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(uColA, uColB, vD.z) * a, a);
}
`;

/* ───────── 流動的霧（幾片正對鏡頭、前後錯開的薄片）───────── */
export const FOG_V = /* glsl */`
varying vec2 vQ;
void main(){ vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const FOG_F = /* glsl */`
precision highp float;
varying vec2 vQ;
uniform vec3 uFogC; uniform float uFog, uTime, uSeed, uY0, uY1, uRad;
${NOISE}
void main(){
  float t = clamp((vQ.y - uY0) / (uY1 - uY0), 0.0, 1.0);
  float n = fbm(vec2(vQ.x * 1.5 + uTime * 0.06 * (1.0 + uSeed) + uSeed * 9.0, vQ.y * 2.6 - uTime * 0.012 + uSeed * 4.0));
  float n2 = fbm(vec2(vQ.x * 3.4 - uTime * 0.04, vQ.y * 4.0 + uSeed * 2.0));
  float a = uFog * smoothstep(0.24, 0.74, n * 0.72 + n2 * 0.28 + (1.0 - t) * 0.26) * mix(0.82, 0.3, t) * smoothstep(1.02, 0.7, abs(vQ.x) / uRad);
  gl_FragColor = vec4(uFogC * a, a);
}
`;

/* ───────── 玻璃 ─────────
   先把瓶內的小世界畫到一張圖（tInner），玻璃再照自己的法線把那張圖「折」一下取樣：越靠近輪廓折得越多，像隔著厚玻璃。
   疊上去的東西：玻璃的淡淡底色、輪廓的暗邊與亮邊、攝影棚柔光箱的反光、天空的菲涅耳反射、
   凝結的水珠（會折射、有高光）、往下流的水痕、冷的時候的霧（可以用手指擦掉：tMask）。 */
export const GLASS_V = /* glsl */`
varying vec3 vN, vV, vP; varying vec2 vUv;
void main(){ vUv = uv; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }
`;
export const GLASS_F = /* glsl */`
precision highp float;
varying vec3 vN, vV, vP; varying vec2 vUv;
uniform sampler2D tInner, tDrops, tMask;
uniform vec4 uVp;            // 這顆瓶子在畫布上的範圍：x, y, 寬, 高（像素）
uniform vec3 uTint, uEnvHi, uEnvLo, uLightC;
uniform float uTintA, uTime, uBeads, uRun, uGFog, uDark, uFlash, uRefr, uDropU, uDropV, uLightI, uBlur;
${NOISE}
float softbox(vec3 R, vec3 dir, vec2 size, float soft){
  vec3 w = normalize(dir), u = normalize(cross(vec3(0.0, 1.0, 0.0), w)), v = cross(w, u);
  float dz = dot(R, w); if (dz <= 0.02) return 0.0;
  vec2 p = vec2(dot(R, u), dot(R, v)) / dz; vec2 d = abs(p) - size;
  float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
  return smoothstep(soft, -soft, sd);
}
void over(inout vec4 c, vec3 col, float a){ a = clamp(a, 0.0, 1.0); c.rgb = c.rgb * (1.0 - a) + col * a; c.a = c.a * (1.0 - a) + a; }
void main(){
  vec3 N = normalize(vN), V = normalize(vV);
  if (!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0), edge = 1.0 - ndv;
  vec2 suv = (gl_FragCoord.xy - uVp.xy) / uVp.zw;
  float wipe = texture2D(tMask, suv).a;   // 擦過的地方（wb.js 那張小畫布的透明度）
  // 水珠：貼圖的 rg 是法線、b 是形狀、a 是「第幾顆出現」
  vec2 buv = vec2(vUv.x * uDropU, vUv.y * uDropV);
  vec4 d1 = texture2D(tDrops, buv);
  float beads = clamp(uBeads + wipe * uGFog * 0.5, 0.0, 1.0);
  float b1 = d1.b * step(d1.a, beads * 0.92);
  // 往下流的水痕：同一張貼圖拉長、往下捲
  vec2 ruv2 = vec2(vUv.x * uDropU * 0.55 + 0.31, vUv.y * uDropV * 0.3 + uTime * 0.045 * (0.5 + uRun));
  vec4 d2 = texture2D(tDrops, ruv2);
  float b2 = d2.b * step(d2.a, uRun * 0.5);
  vec2 bn = (d1.rg * 2.0 - 1.0) * b1 + (d2.rg * 2.0 - 1.0) * b2 * 0.7;
  float bm = max(b1, b2);
  // 折射：瓶內那張圖往法線的方向偏移
  vec2 off = N.xy * uRefr * pow(edge, 2.4) + bn * 0.05;
  off.x *= uVp.w / uVp.z;
  vec2 ruv = suv - off;
  vec4 c = texture2D(tInner, ruv);
  // 霧：模糊的那一份＋一層霧白
  float fogA = uGFog * (1.0 - wipe) * mix(0.62, 1.0, smoothstep(0.1, 0.8, edge)) * (0.86 + 0.28 * vnoise(vUv * vec2(9.0, 5.0)));
  fogA = clamp(fogA * (1.0 - bm * 0.75), 0.0, 1.0);
  if (fogA > 0.004) {
    vec4 bl = vec4(0.0); vec2 br = vec2(uBlur * uVp.w / uVp.z, uBlur);
    bl += texture2D(tInner, ruv + br * vec2(0.0, 0.0)) * 0.16;
    bl += texture2D(tInner, ruv + br * vec2(0.9, 0.2)) + texture2D(tInner, ruv + br * vec2(-0.8, 0.45)) + texture2D(tInner, ruv + br * vec2(0.3, -0.9)) + texture2D(tInner, ruv + br * vec2(-0.4, -0.7));
    bl += texture2D(tInner, ruv + br * vec2(0.55, 0.8)) + texture2D(tInner, ruv + br * vec2(-0.95, -0.2)) + texture2D(tInner, ruv + br * vec2(0.1, 0.5)) * 0.84;
    bl /= 7.0;
    c = mix(c, bl, clamp(fogA * 1.5, 0.0, 1.0));
    over(c, mix(vec3(0.95, 0.97, 1.0), vec3(0.62, 0.68, 0.8), uDark * 0.55) * (0.72 + 0.28 * uLightI), fogA * 0.5);
  }
  // 玻璃自己的顏色（很淡），瓶頸那種沒有天空的地方才看得出來
  over(c, uTint * mix(0.92, 0.5, uDark), uTintA + 0.05 * edge);
  // 輪廓：厚玻璃的邊緣會折到周圍的暗處 → 一圈暗邊；再往內一點是一條細亮線
  float e1 = smoothstep(0.56, 0.99, edge);
  over(c, mix(vec3(0.36, 0.45, 0.56), vec3(0.03, 0.05, 0.1), uDark) * uTint, e1 * mix(0.42, 0.56, uDark));
  float line = smoothstep(0.7, 0.8, edge) * (1.0 - smoothstep(0.84, 0.93, edge));
  over(c, vec3(1.0), line * mix(0.2, 0.3, uDark));
  // 反射：天空（菲涅耳）＋兩個柔光箱
  vec3 R = reflect(-V, N);
  float fr = 0.02 + 0.98 * pow(edge, 4.0);
  vec3 env = mix(uEnvLo, uEnvHi, smoothstep(-0.2, 0.8, R.y));
  over(c, env, fr * 0.5);
  // 主光：左上一扇窄窗（一寬一細兩條，往下淡掉），右側一條很淡的補光，頂上一抹天光
  float hi = softbox(R, vec3(-0.66, 0.62, 0.42), vec2(0.095, 0.4), 0.06) * 0.5 + softbox(R, vec3(-0.44, 0.62, 0.5), vec2(0.022, 0.34), 0.035) * 0.3;
  hi *= 0.55 + 0.45 * smoothstep(-0.1, 0.75, R.y);
  float hi2 = softbox(R, vec3(0.78, -0.16, 0.3), vec2(0.045, 0.46), 0.09);
  float hi3 = softbox(R, vec3(-0.2, 0.94, 0.12), vec2(0.42, 0.07), 0.12);
  float glint = hi + hi2 * 0.2 + hi3 * 0.16;
  c.rgb += vec3(1.0) * glint * (1.0 - fogA * 0.6) * (0.7 + 0.3 * uLightI); c.a = clamp(c.a + glint * 0.8, 0.0, 1.0);
  // 水珠的立體感：上緣暗一點、下緣一顆高光
  if (bm > 0.01) {
    vec3 bN = normalize(vec3(bn, 0.7));
    c.rgb *= 1.0 - 0.2 * bm * smoothstep(0.0, 0.7, bn.y);
    float bs = pow(max(dot(bN, normalize(vec3(-0.45, 0.6, 0.66))), 0.0), 18.0);
    c.rgb += vec3(1.0) * bs * bm * 0.7; c.a = clamp(c.a + bm * 0.2 + bs * bm * 0.5, 0.0, 1.0);
  }
  c.rgb += vec3(0.6, 0.66, 0.9) * uFlash * 0.12 * c.a;
  gl_FragColor = c;
}
`;
// 玻璃背面（只有瓶頸這種透明的地方看得到）：一圈很淡的邊
export const GBACK_F = /* glsl */`
precision highp float;
varying vec3 vN, vV, vP; varying vec2 vUv;
uniform vec3 uTint; uniform float uDark;
void main(){
  float edge = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float a = smoothstep(0.5, 1.0, edge) * 0.3;
  vec3 col = mix(vec3(0.5, 0.58, 0.68), vec3(0.75, 0.82, 0.95), uDark) * uTint;
  gl_FragColor = vec4(col * a, a);
}
`;

/* ───────── 瓶子落在桌面上的影子與透過來的一點天光 ───────── */
export const SHADOW_V = /* glsl */`
varying vec2 vP;
void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
export const SHADOW_F = /* glsl */`
precision highp float;
varying vec2 vP;
uniform vec3 uSky; uniform float uDark, uSoft, uLightI;
void main(){
  float d = length(vP * vec2(1.0, 1.12) - vec2(0.05, 0.0));
  float core = smoothstep(0.78, 0.1, d), wide = smoothstep(1.0, 0.2, d);
  float a = (core * 0.3 + wide * 0.16) * mix(0.62, 0.9, uDark) * uSoft;
  vec3 col = mix(vec3(0.16, 0.22, 0.32), vec3(0.0, 0.01, 0.03), uDark);
  // 透過玻璃落在桌面上的光：一小塊帶著天色的亮斑
  float caust = smoothstep(0.5, 0.0, length(vP - vec2(0.2, 0.06))) * 0.3 * uLightI * uSoft;
  vec3 outc = col * a * (1.0 - caust) + uSky * caust * 0.6;
  gl_FragColor = vec4(outc, clamp(a + caust * 0.35, 0.0, 1.0));
}
`;

/* ───────── 短冊（風鈴底下那張紙）：兩面、會隨風擺 ───────── */
export const PAPER_V = /* glsl */`
uniform float uTime, uWind, uSwing;
varying vec2 vUv; varying float vShade;
void main(){
  vUv = uv; vec3 p = position; float k = 1.0 - uv.y;
  float a = (sin(uTime * (1.3 + uWind * 2.4)) * (0.1 + 0.5 * uWind) + uSwing) * k;
  float tw = sin(uTime * 2.1 + k * 2.0) * (0.15 + 0.6 * uWind) * k;
  p.x += sin(a) * k * 0.5; p.z += sin(tw) * p.x * 0.6 + sin(a * 0.7) * k * 0.2;
  vShade = 0.86 + 0.14 * cos(tw * 2.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
export const PAPER_F = /* glsl */`
precision highp float;
varying vec2 vUv; varying float vShade;
uniform vec3 uA, uB, uInk; uniform float uDark;
void main(){
  vec3 col = mix(uB, uA, smoothstep(0.0, 0.75, vUv.y));
  // 幾筆淡淡的水彩與一條細線
  col = mix(col, uInk, 0.5 * smoothstep(0.03, 0.0, abs(vUv.x - 0.5) - 0.012) * step(0.2, vUv.y) * step(vUv.y, 0.62));
  col = mix(col, uInk, 0.35 * smoothstep(0.16, 0.0, length((vUv - vec2(0.5, 0.78)) * vec2(1.0, 0.5))));
  col *= vShade * mix(1.0, 0.82, uDark);
  gl_FragColor = vec4(col, 1.0);
}
`;
