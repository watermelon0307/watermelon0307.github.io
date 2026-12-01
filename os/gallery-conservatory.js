/* 心象美術館 — 玻璃花房 GLASS CONSERVATORY（EXHIBITION 03）
 * 新藝術風格的拱形彩繪玻璃花窗，懸在溫室裡；日光穿過玻璃，把彩色光斑投在地上，空氣裡有彩色的光束。
 *   主花冠＝5 項基礎情緒（每片花瓣 3 片玻璃）、左側藤蔓＝社交 4 項、右側葉片＝心理 4 項、
 *   上方尖拱＝思維 4 項、下方花枝＝生活 4 項、外框寶石帶＝3 條全局軸；背景是程序化的菱格玻璃。
 *   每片玻璃都是真的多邊形（用 (u,t) 參數空間切片，相鄰的玻璃共用同一條邊，不會重疊），鉛條是立體的條帶。
 *   數值控制：飽和度、透光、次級花紋密度、局部亮度；疲倦＝透光降低、睡意＝玻璃水霧、創作靈感＝虹彩、滿足感＝珍珠光 …
 *   彩色投影：花窗先畫進一張小貼圖（正交相機），地板與光束的 shader 沿陽光方向回推到窗面取色。
 * 只改呈現，不改數值。由 gallery-3d.js 的 mount() 呼叫 buildConservatory(K)。
 */

const NOISE2 = `
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a*vnoise(p); p = p*2.03 + 17.1; a *= 0.5; } return s*1.14; }
vec3 satc(vec3 c, float s){ float l = dot(c, vec3(0.299, 0.587, 0.114)); return mix(vec3(l), c, s); }
`;

// ---------- 花窗玻璃（含鉛條） ----------
const GLASS_VS = `
attribute vec3 aCol;
attribute vec4 aA;
attribute vec4 aB;
uniform sampler2D uPS;
uniform float uExplode;
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec4 vA;
varying vec4 vB;
varying vec4 vS;
varying vec2 vP;
void main(){
  vec4 ps = texelFetch(uPS, ivec2(int(aA.x + 0.5), 0), 0);
  vec3 c = vec3(aB.xy, 0.0);
  vec3 d = position - c;
  vec3 n = normal;
  float sp = ps.b*6.2831853;
  float cs = cos(sp), sn = sin(sp);
  d = vec3(d.x*cs + d.z*sn, d.y, -d.x*sn + d.z*cs);
  n = vec3(n.x*cs + n.z*sn, n.y, -n.x*sn + n.z*cs);
  float lift = ps.g;
#ifdef SHADOW
  // 浮出的玻璃在後方菱格上投下的影子（不浮起、往右下偏一點）
  vec3 q = c + d*(1.0 + lift*0.04) + vec3(0.045, -0.06, 0.006)*lift;
#else
  // 浮出：往前、放大 1.06、微微傾斜
  float tl = lift*0.16*(fract(aA.w*3.7) - 0.5) - lift*0.06;
  d = vec3(d.x, d.y*cos(tl) - d.z*sin(tl), d.y*sin(tl) + d.z*cos(tl));
  n = vec3(n.x, n.y*cos(tl) - n.z*sin(tl), n.y*sin(tl) + n.z*cos(tl));
  vec3 off = vec3(c.xy*uExplode*0.14 + c.xy*lift*0.03, uExplode*(0.05 + 0.32*fract(aA.w*7.31)) + lift*0.42);
  vec3 q = c + d*(1.0 + lift*0.06) + off;
#endif
  vec4 w = modelMatrix*vec4(q, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix)*n);
  vCol = aCol; vA = aA; vB = aB; vS = ps; vP = position.xy;
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const LIGHT_PARS = `
uniform vec3 uSunDir, uSunCol, uAmb, uEnvTop, uEnvBot, uCame, uCameHi;
uniform float uSunInt, uTime, uProj, uFlick, uStab, uWarm, uRain, uFog, uFrost, uIso, uDay;
`;
const GLASS_FS = `
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec4 vA;
varying vec4 vB;
varying vec4 vS;
varying vec2 vP;
${LIGHT_PARS}
uniform vec2 uCrown;
${NOISE2}
float archSD(vec2 p){
  // 窗框內緣（尖拱）大致的距離，負數在內
  float side = abs(p.x) - 1.0;
  float bot = -1.73 - p.y;
  float arc = p.y > 0.42 ? length(vec2(abs(p.x) + 0.28, p.y - 0.42)) - 1.28 : -1.0;
  return max(max(side, bot), arc);
}
void main(){
  float ri = floor(vA.y + 0.5);
  float kind = vA.z;
  float v = vS.a;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float NVs = dot(N, V);
  vec3 Nv = NVs >= 0.0 ? N : -N;
  float iso = (uIso >= 0.0 && abs(ri - uIso) > 0.5) ? 0.22 : 1.0;
  if (kind > 0.5) {
    // 鉛條：立體的金屬條帶
    if (uProj > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    vec3 R = reflect(-V, Nv);
    float dif = max(dot(Nv, uSunDir), 0.0);
    float spec = pow(max(dot(R, uSunDir), 0.0), 36.0);
    float sky = 0.5 + 0.5*R.y;
    vec3 col = uCame*(0.16 + 0.45*dif*uSunInt + 0.4*sky*(0.6 + 0.4*uDay)) + uCameHi*(spec*uSunInt*1.4 + pow(1.0 - abs(NVs), 3.0)*0.3);
    col += uCameHi*vS.r*0.35;
    // 背面：焊點的顆粒感
    if (NVs < 0.0) col *= 0.8 + 0.45*vnoise(vP*140.0);
    gl_FragColor = vec4(col*mix(1.0, 0.55, 1.0 - iso), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  // 以玻璃自己的主軸為座標（條紋、葉脈、花紋都沿著它走）
  vec2 lp = vP - vB.xy;
  float ca = cos(vB.z), sa = sin(vB.z);
  vec2 l = vec2(ca*lp.x + sa*lp.y, -sa*lp.x + ca*lp.y)/max(vB.w, 0.04);
  float seed = vA.w;
  vec3 base = vCol;
  // 數值：飽和度、透光、次級花紋密度
  base = satc(base, 0.66 + 0.62*v);
  float trans = 0.56 + 0.44*v;
  vec2 sq = vec2(l.x*1.4, l.y*6.0) + seed*13.0;
  float st = vnoise(sq);
  base *= 0.76 + 0.48*st;
  float dens = 2.5 + 9.0*v;
  float vein = abs(sin((l.y*dens*0.5 + l.x*l.x*0.8 + seed*3.0)*3.14159));
  float paint = smoothstep(0.1, 0.0, vein)*0.28*smoothstep(1.2, 0.2, abs(l.y))*smoothstep(0.0, 0.3, v);
  float sheen = 0.0;
  // ---- 各區自己的玻璃 ----（共用一個雜訊值，省計算）
  float rn = vnoise(vP*10.0 + seed*5.0 + uTime*0.08);
  if (ri < 0.5) { base = mix(base, vec3(1.0, 0.72, 0.28), 0.18*v); sheen = 0.5*v*pow(rn, 3.0); }
  else if (ri < 1.5) { base *= 0.82 + 0.3*smoothstep(-1.0, 1.0, l.x); paint += 0.18*v*smoothstep(0.08, 0.0, abs(fract(l.y*4.0 + 0.3*l.x) - 0.5)); }
  else if (ri < 2.5) { base *= 0.75 + 0.5*smoothstep(0.35, 0.95, rn); }
  else if (ri < 3.5) { float a = atan(vP.y - uCrown.y, vP.x - uCrown.x); vec3 rb = 0.55 + 0.45*cos(6.2831*(vec3(0.0, 0.33, 0.67) + a*1.5 + uTime*0.05)); base = mix(base, rb*0.85, 0.45*v); }
  else if (ri < 4.5) { paint = smoothstep(0.09, 0.0, abs(fract(abs(l.y)*dens*0.3 - l.x*0.8) - 0.5))*0.25*v; }
  else if (ri < 5.5) { base *= 1.0 + 0.5*smoothstep(0.35, 0.0, length(l))*v; }
  else if (ri < 6.5) { float sp2 = atan(l.y, l.x) + length(l)*7.0; paint += smoothstep(0.12, 0.0, abs(sin(sp2*1.5)))*0.2*v; }
  else if (ri < 7.5) { base *= 0.9 + 0.2*smoothstep(-0.8, 0.8, l.y); }
  else if (ri < 8.5) { float sc = abs(sin(l.x*dens*0.6))*abs(cos(l.y*dens*0.6)); paint += smoothstep(0.12, 0.0, abs(sc - 0.5))*0.22*v; }
  else if (ri < 9.5) { base = mix(base, vec3(0.9, 0.95, 0.9), 0.28*v); trans *= 0.85; sheen = 0.25*v; }
  else if (ri < 10.5) { base = mix(base, vec3(1.0, 0.75, 0.3), 0.25*v); sheen = 0.35*v*pow(rn, 3.0); }
  else if (ri < 11.5) { vec2 g = l*(3.0 + 6.0*v); float cr = abs(sin(g.x*3.1 + sin(g.y*2.3)*1.7)*sin(g.y*2.7 + sin(g.x*1.9)*1.3)); paint += smoothstep(0.09, 0.0, cr)*0.4*v; }
  else if (ri < 12.5) { vec2 g2 = abs(fract(l*dens*vec2(0.7, 1.1)) - 0.5); paint += smoothstep(0.06, 0.0, min(g2.x, g2.y))*0.35*v; }
  else if (ri < 13.5) { base *= 0.8 + 0.5*smoothstep(-0.6, 1.0, l.x)*(0.5 + 0.5*v); }
  else if (ri < 14.5) { paint += smoothstep(0.1, 0.0, abs(sin(abs(l.y)*dens*0.9 + l.x*2.0)))*0.25*v; }
  else if (ri < 15.5) { float a2 = atan(lp.y, lp.x); base *= 0.85 + 0.35*v*pow(0.5 + 0.5*cos(a2*8.0), 2.0) + 0.3*v*smoothstep(0.6, 0.0, length(l)); }
  else if (ri < 16.5) { vec3 rb2 = 0.55 + 0.45*cos(6.2831*(vec3(0.0, 0.33, 0.67) + rn*2.0 + uTime*0.03)); base = mix(base, rb2, 0.5*v); }
  else if (ri < 17.5) { trans *= 1.0 - 0.6*v; base = mix(base, vec3(0.82, 0.82, 0.86), 0.35*v); paint *= 0.4; }
  else if (ri < 18.5) { base *= 1.0 + 0.35*v; sheen = 0.4*v*pow(rn, 4.0)*4.0; }
  else if (ri < 19.5) { float mist = rn; base = mix(base, vec3(0.86, 0.88, 0.94), 0.4*v*smoothstep(0.35, 0.75, mist)); trans *= 1.0 - 0.3*v; }
  else if (ri < 20.5) { float pr = pow(1.0 - abs(NVs), 1.5); vec3 pc = 0.6 + 0.4*cos(6.2831*(vec3(0.0, 0.25, 0.5) + pr*1.2 + l.x*0.3)); base = mix(base, base*0.6 + pc*0.5, 0.5*v); sheen = 0.25*v; }
  else if (ri < 23.5) {
    // 外框寶石帶：橢圓凸面寶石與小菱形交替，鑲在霧面的底座玻璃裡
    float odd = mod(floor(vA.x + 0.5), 2.0);
    vec2 gq = l*vec2(1.0, 1.0/max(vB.w, 0.04));
    float gem = odd < 0.5 ? length(vec2(l.x/0.78, l.y/0.3)) : (abs(l.x)/0.5 + abs(l.y)/0.26);
    float inG = smoothstep(1.0, 0.9, gem);
    float dome = clamp(1.0 - gem, 0.0, 1.0);
    vec3 gc = satc(base, 0.72)*(0.7 + 0.6*sqrt(dome));
    vec3 setting = vec3(dot(base, vec3(0.33)))*0.42 + base*0.12;
    base = mix(setting, gc, inG);
    paint = max(paint, smoothstep(0.08, 0.0, abs(gem - 1.0))*0.55);
    sheen = inG*(0.55*pow(dome, 5.0) + 0.25*smoothstep(0.05, 0.0, length(l - vec2(0.25, -0.08)*vec2(1.0, 1.0)) - 0.06))*(0.5 + v);
  }
  // 手工玻璃裡的氣泡（放大才看得清楚）
  vec2 bq = vP*28.0 + seed*7.0;
  vec2 bi = floor(bq), bf = fract(bq) - 0.5;
  float bh = hash21(bi + seed);
  float bubble = 0.0;
  if (bh > 0.86) {
    float br = 0.07 + 0.15*fract(bh*37.7);
    vec2 bo = (vec2(fract(bh*113.1), fract(bh*71.3)) - 0.5)*0.5;
    float bd = length(bf - bo);
    bubble = (smoothstep(br, br*0.72, bd) - 0.7*smoothstep(br*0.72, br*0.3, bd))*0.7;
  }
  // 天氣：雨滴、水霧、霜
  float drop = 0.0;
  if (uRain > 0.0) {
    vec2 rq = vec2(vP.x*9.0, vP.y*4.5 + uTime*(0.25 + 0.4*hash21(vec2(floor(vP.x*9.0), 3.0))));
    vec2 ri2 = floor(rq), rf = fract(rq) - 0.5;
    float rh = hash21(ri2);
    drop = step(0.62, rh)*smoothstep(0.2, 0.08, length(rf*vec2(1.0, 1.6)));
    drop += step(0.8, rh)*smoothstep(0.03, 0.0, abs(rf.x))*smoothstep(0.5, -0.2, rf.y)*0.4;
    drop *= uRain;
  }
  float fog = uFog > 0.003 ? uFog*(0.55 + 0.45*fbm(vP*3.0 + uTime*0.02)) : 0.0;
  float frost = uFrost > 0.003 ? uFrost*smoothstep(-0.05, 0.12, archSD(vP) + 0.3*fbm(vP*6.0))*0.9 : 0.0;
  if (uProj > 0.5) {
    vec3 tcol = base*trans*(1.0 - paint)*(1.0 - 0.45*fog)*(1.0 - 0.5*frost);
    gl_FragColor = vec4(tcol, 1.0);
    return;
  }
  // 透光：太陽在玻璃另一側時最亮，迎著太陽看更亮
  float back = max(-dot(Nv, uSunDir), 0.0);
  float front = max(dot(Nv, uSunDir), 0.0);
  float fwd = pow(max(dot(-uSunDir, V), 0.0), 6.0);
  vec3 Lt = uSunCol*uSunInt*(0.28 + 0.72*back)*(1.0 + 1.4*fwd);
  vec3 col = base*trans*Lt + base*uAmb*0.42 + base*uSunCol*front*0.14;
  float F = pow(1.0 - abs(NVs), 4.0);
  vec3 Rv = reflect(-V, Nv);
  col += mix(uEnvBot, uEnvTop, 0.5 + 0.5*Rv.y)*F*0.4;
  col *= 1.0 - paint*0.9;
  col += sheen*uSunCol*0.6;
  col += bubble*(Lt*0.22 + 0.05);
  // 喚醒度＝光影頻率：玻璃上緩緩閃動的光
  col *= 1.0 + 0.09*uFlick*sin(uTime*(0.8 + 3.5*uFlick) + seed*20.0 + vP.y*3.0);
  // 天氣
  col = mix(col, col*0.7 + vec3(0.12, 0.13, 0.14)*Lt, drop*0.5) + drop*0.18*(0.4 + Lt*0.3);
  col = mix(col, vec3(dot(col, vec3(0.33)))*0.8 + uEnvTop*0.12, fog*0.45);
  col = mix(col, vec3(0.86, 0.9, 0.96)*(0.35 + 0.3*uSunInt), frost);
  // 背面：霧面玻璃，透光更柔、顏色略淡
  if (NVs < 0.0) { float fr = fbm(vP*24.0 + seed); col = mix(col, vec3(dot(col, vec3(0.3, 0.45, 0.25))), 0.28)*(0.78 + 0.16*fr) + base*Lt*0.06; }
  // 點亮：原色更飽和、更亮，加一圈同色的邊光，有亮度上限（不會變成白色）
  float gl = vS.r, edge = smoothstep(0.45, 1.05, length(l));
  col *= 1.0 + 0.8*gl;
  col = mix(col, satc(col, 1.4), 0.6*gl);
  col += satc(base, 1.3)*gl*(0.08 + 0.5*edge)*(0.6 + 0.4*uSunInt);
  // 浮出：自己亮一點、邊緣有光
  col += satc(base, 1.2)*vS.g*(0.12 + 0.35*edge);
  col = min(col, vec3(1.7));
  col *= iso;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- 背景：程序化的菱格玻璃 ----------
const QUARRY_VS = `
varying vec3 vW;
varying vec3 vN;
varying vec2 vP;
void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
const QUARRY_FS = `
varying vec3 vW;
varying vec3 vN;
varying vec2 vP;
${LIGHT_PARS}
uniform vec3 uQ0, uQ1, uQ2, uQ3;
uniform vec4 uCells[6];
uniform float uDensity, uPat;
${NOISE2}
vec2 hash22(vec2 p){ return vec2(hash21(p), hash21(p + 17.3)); }
// Voronoi：回傳（到鉛條的距離, 格子編號）
vec3 voro(vec2 x){
  vec2 n = floor(x), f = fract(x), mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)); vec2 o = 0.12 + 0.76*hash22(n + g); vec2 rr = g + o - f; float d = dot(rr, rr);
    if (d < md) { md = d; mr = rr; mg = g; }
  }
  md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = mg + vec2(float(i), float(j)); vec2 o = 0.12 + 0.76*hash22(n + g); vec2 rr = g + o - f;
    if (dot(mr - rr, mr - rr) > 1e-5) md = min(md, dot(0.5*(mr + rr), normalize(rr - mr)));
  }
  return vec3(md, n + mg);
}
// 各種花窗樣式的背景格紋：回傳（到鉛條的距離〔世界單位〕, 格子編號, 格子大約的高度）
vec4 polarCells(vec2 q, vec2 c, float rw, float cw, float jag){
  vec2 d = q - c; float a = atan(d.y, d.x), rr = length(d);
  rr += jag*0.06*sin(a*9.0 + floor(rr/rw)*2.3)*smoothstep(0.0, 0.4, rr);
  float ri = floor(rr/rw), fr = fract(rr/rw);
  float nA = max(5.0, floor(6.2831*(ri + 0.5)*rw/cw));
  float aa = (a/6.2831 + 0.5)*nA + 0.5*mod(ri, 2.0) + jag*0.25*sin(ri*3.1);
  float ai = floor(aa), af = fract(aa);
  float e = min(min(fr, 1.0 - fr)*rw, min(af, 1.0 - af)*(6.2831/nA)*max(rr, 0.05));
  return vec4(e, ri, ai, c.y + (ri + 0.5)*rw*sin((ai + 0.5)/nA*6.2831 - 3.14159));
}
vec4 pattern(vec2 q){
  if (uPat < 0.5) { vec3 vr = voro(q*vec2(2.5, 2.1)); return vec4(vr.x/2.3, vr.yz, (vr.z + 0.5)/2.1); }
  if (uPat < 1.5) { float s = 0.34; vec2 g = vec2(q.x + q.y, q.y - q.x)*0.7071/s; vec2 f = fract(g); vec2 id = floor(g); float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))*s; return vec4(e, id, (id.x + id.y + 1.0)*s*0.7071); }
  if (uPat < 2.5) { vec3 vr = voro(q*vec2(3.6, 1.25)); return vec4(vr.x/2.4, vr.yz, (vr.z + 0.5)/1.25); }
  if (uPat < 3.5) return polarCells(q, vec2(0.0, 0.06), 0.3, 0.34, 0.0);
  if (uPat < 4.5) return polarCells(q, vec2(0.0, -2.6), 0.34, 0.26, 0.0);
  if (uPat < 5.5) { float x = q.x + 0.035*sin(q.y*5.0); float ci = floor(x/0.21); float fx = fract(x/0.21); float y = q.y + hash21(vec2(ci, 3.0))*0.4; float ri = floor(y/0.36), fy = fract(y/0.36); return vec4(min(min(fx, 1.0 - fx)*0.21, min(fy, 1.0 - fy)*0.36), ci, ri, (ri + 0.5)*0.36); }
  if (uPat < 6.5) {
    vec2 sc = q/0.17; vec2 r = vec2(1.0, 1.7320508); vec2 h = r*0.5;
    vec2 a = mod(sc, r) - h, b = mod(sc - h, r) - h; vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    vec2 id = sc - gv; vec2 pa = abs(gv); float hx = max(dot(pa, normalize(vec2(1.0, 1.7320508))), pa.x);
    return vec4((0.5 - hx)*0.17, id, id.y*0.17);
  }
  if (uPat < 7.5) return polarCells(q, vec2(0.0, 0.3), 0.27, 0.22, 1.0);
  { float ri = floor(q.y/0.44), fy = fract(q.y/0.44); float w = 0.3 + 0.32*hash21(vec2(ri, 5.0)); float x = q.x + hash21(vec2(ri, 9.0)); float ci = floor(x/w), fx = fract(x/w); return vec4(min(min(fx, 1.0 - fx)*w, min(fy, 1.0 - fy)*0.44), ci, ri, (ri + 0.5)*0.44); }
}
void main(){
  // 背景是新藝術風格常見的乳光玻璃；格紋跟著花窗樣式變（菱格、扇形、放射冰晶、蜂巢 …）
  vec2 q = vP;
  float wv = 1.0 - uStab;
  q.x += wv*0.08*sin(q.y*2.6 + 1.3);
  q.y += wv*0.06*sin(q.x*2.2 + 0.4);
  vec4 pt = pattern(q);
  vec2 id = pt.yz;
  float e = pt.x;
  float fw = fwidth(e);
  float lead = 1.0 - smoothstep(0.012, 0.012 + fw*1.5, e);
  float ridge = smoothstep(0.018, 0.0, e);
  float h = hash21(id);
  float cy = pt.w;
  vec3 cc = cy < -0.6 ? mix(uQ1, uQ0, smoothstep(-1.6, -0.6, cy)) : cy < 0.7 ? mix(uQ0, uQ2, smoothstep(-0.6, 0.7, cy)) : mix(uQ2, uQ3, smoothstep(0.7, 1.6, cy));
  cc *= 0.86 + 0.24*h;
  float opal = fbm(vec2(q.x*1.8 + h*7.0, q.y*3.2) + h*10.0);
  cc = mix(cc, vec3(dot(cc, vec3(0.33)))*1.12, 0.35*smoothstep(0.45, 0.8, opal));
  cc *= 0.88 + 0.2*opal;
  float lit = 0.0;
  for (int k = 0; k < 6; k++) { vec4 L = uCells[k]; if (L.w > 0.0) lit = max(lit, L.w*smoothstep(0.24, 0.02, length(vP - L.xy))); }
  vec2 bq = vP*30.0;
  vec2 bi = floor(bq), bf = fract(bq) - 0.5;
  float bubble = step(0.93, hash21(bi))*smoothstep(0.12, 0.08, length(bf))*(1.0 - smoothstep(0.08, 0.03, length(bf))*0.7);
  float fog = uFog > 0.003 ? uFog*(0.55 + 0.45*fbm(vP*3.0 + uTime*0.02)) : 0.0;
  if (uProj > 0.5) { gl_FragColor = vec4(cc*0.5*(1.0 - lead)*(1.0 - 0.4*fog), 1.0); return; }
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 Nv = dot(N, V) >= 0.0 ? N : -N;
  float back = max(-dot(Nv, uSunDir), 0.0);
  float fwd = pow(max(dot(-uSunDir, V), 0.0), 6.0);
  vec3 Lt = uSunCol*uSunInt*(0.28 + 0.72*back)*(1.0 + 1.4*fwd);
  vec3 col = cc*0.36*Lt + cc*uAmb*0.28;
  col += bubble*Lt*0.12;
  col += (cc*1.3 + 0.1)*lit;
  col = mix(col, vec3(dot(col, vec3(0.33)))*0.8 + uEnvTop*0.12, fog*0.45);
  vec3 lc = uCame*(0.2 + 0.35*uSunInt*(0.4 + 0.6*max(dot(Nv, uSunDir), 0.0))) + uCameHi*ridge*0.12;
  col = mix(col, lc, lead);
  col *= uIso >= 0.0 ? 0.3 : 1.0;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- 地板：彩色投影＋拋光倒影＋光暈 ----------
const FLOOR_VS = `
varying vec3 vW;
void main(){ vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const WIN_PARS = `
uniform sampler2D uWinTex;
uniform mat4 uWinInv;
uniform vec3 uWinN, uWinO;
uniform vec4 uWinB;
vec4 winAt(vec3 P, vec3 dir, float bias){
  float dn = dot(dir, uWinN);
  if (abs(dn) < 1e-3) return vec4(0.0);
  float s = dot(uWinO - P, uWinN)/dn;
  if (s <= 0.0) return vec4(0.0);
  vec3 H = P + dir*s;
  vec2 lp = (uWinInv*vec4(H, 1.0)).xy;
  vec2 uv = (lp - uWinB.xy)/uWinB.zw;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
  return vec4(textureLod(uWinTex, uv, bias + min(s*0.55, 3.5)).rgb, s);
}`;
const FLOOR_FS = `
varying vec3 vW;
${LIGHT_PARS}
${WIN_PARS}
uniform vec3 uFloorA, uFloorB, uCandC;
uniform vec4 uHalo;
uniform vec4 uCand[3];
uniform float uCandK, uWet;
${NOISE2}
void main(){
  vec2 xz = vW.xz;
  float a = smoothstep(6.8, 2.4, length(vec2(xz.x*0.85, xz.y - 1.3)));
  if (a < 0.004) discard;
  vec2 tq = vec2(xz.x*0.85 + xz.y*0.85, -xz.x*0.85 + xz.y*0.85);
  vec2 ti = floor(tq), tf = fract(tq);
  float ge = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
  float grout = smoothstep(0.0, 0.025 + fwidth(ge), ge);
  float th = hash21(ti);
  vec3 stone = mix(uFloorA, uFloorB, 0.25 + 0.5*th + 0.25*vnoise(xz*1.6));
  stone *= 0.78 + 0.22*grout;
  vec4 w = winAt(vW, uSunDir, 0.6);
  vec3 light = w.rgb*uSunCol*uSunInt*2.6*max(uSunDir.y, 0.0);
  vec3 col = stone*(uAmb*0.75 + light*1.05) + light*0.05;
  vec3 V = normalize(cameraPosition - vW);
  vec3 Rr = reflect(-V, vec3(0.0, 1.0, 0.0));
  vec4 rw = (uWet > 0.01 || length(xz - vec2(0.0, 0.6)) < 2.6) ? winAt(vW, Rr, 2.0) : vec4(0.0);
  col += rw.rgb*(uSunCol*uSunInt*0.6 + 0.1)*(0.1 + 0.4*uWet)*pow(1.0 - max(V.y, 0.0), 2.0)*grout;
  if (uHalo.w > 0.0) {
    float hd = length(xz - uHalo.xy);
    float age = uTime - uHalo.z;
    float ring = exp(-pow((hd - age*0.9)*6.0, 2.0))*exp(-age*1.4);
    col += (light*1.4 + uSunCol*0.15)*(ring*1.2 + exp(-hd*hd*6.0)*exp(-age*2.0)*1.5)*uHalo.w;
  }
  for (int k = 0; k < 3; k++) { vec4 cd = uCand[k]; float dd = length(xz - cd.xz); col += uCandC*uCandK*cd.w*(0.55*exp(-dd*dd*1.6) + 0.12*exp(-dd*0.9))*(0.9 + 0.1*sin(uTime*9.0 + float(k)*2.0)); }
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- 空氣裡的彩色光束（沿陽光方向回推到窗面，逐步累積） ----------
const SHAFT_VS = `
varying vec3 vW;
void main(){ vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const SHAFT_FS = `
varying vec3 vW;
${LIGHT_PARS}
${WIN_PARS}
uniform vec3 uBMin, uBMax;
uniform float uShaft, uSteps;
${NOISE2}
void main(){
  vec3 ro = cameraPosition, rd = normalize(vW - cameraPosition);
  vec3 t0 = (uBMin - ro)/rd, t1 = (uBMax - ro)/rd;
  vec3 tn3 = min(t0, t1), tf3 = max(t0, t1);
  float tn = max(max(max(tn3.x, tn3.y), tn3.z), 0.0), tf = min(min(tf3.x, tf3.y), tf3.z);
  if (tf <= tn) discard;
  // 視線穿過花窗的地方不畫光束（不在玻璃上蒙一層紗，也省下這段的計算）
  if (winAt(ro, rd, 3.0).a > 0.0) discard;
  float steps = uSteps;
  float dt = (tf - tn)/steps;
  // 交錯梯度雜訊＋逐格位移：步數少也不會有網點
  float j = fract(52.9829189*fract(dot(gl_FragCoord.xy + vec2(uTime*61.0, uTime*37.0), vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (float(i) >= steps) break;
    vec3 p = ro + rd*(tn + (float(i) + j)*dt);
    // 緊貼玻璃的地方淡掉（不在花窗上蒙一層紗），越往地面越清楚
    float dz = dot(p - uWinO, uWinN);
    float near = smoothstep(0.12, 1.1, dz);
    vec4 w = winAt(p, uSunDir, 2.2);
    float dust = 0.75 + 0.25*sin(p.x*2.3 + p.y*1.7 + uTime*(0.3 + uFlick*0.8));
    acc += w.rgb*exp(-w.a*0.3)*step(0.001, w.a)*dust*near;
  }
  // 視線本身穿過花窗的那一段，光束再減弱
  vec3 col = acc*dt*uShaft*uSunCol*uSunInt*0.34;
  gl_FragColor = vec4(col, 0.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- 天氣粒子、燭光 ----------
const RAIN_VS = `
attribute float aS;
uniform float uT;
varying float vA;
void main(){
  vec3 p = position;
  float sp = 3.2 + aS*2.0;
  p.y = mod(p.y - uT*sp + 40.0, 6.4) - 2.6 + step(0.5, fract(aS*7.0))*0.0;
  p.x += (p.y + 2.6)*0.12;
  vA = 0.35 + 0.65*fract(aS*13.0);
  vec4 mv = modelViewMatrix*vec4(p, 1.0);
  gl_Position = projectionMatrix*mv;
}`;
const RAIN_FS = `
uniform float uK;
varying float vA;
void main(){ float a = vA*uK; gl_FragColor = vec4(vec3(0.75, 0.82, 0.9)*a, a); }`;
const SNOW_VS = `
attribute float aS;
uniform float uT, uSize;
varying float vA;
void main(){
  vec3 p = position;
  p.y = mod(p.y - uT*(0.25 + 0.2*aS) + 40.0, 6.4) - 2.6;
  p.x += sin(uT*0.7 + aS*12.0)*0.18;
  p.z += cos(uT*0.5 + aS*9.0)*0.12;
  vA = 0.5 + 0.5*aS;
  vec4 mv = modelViewMatrix*vec4(p, 1.0);
  gl_PointSize = uSize*(0.6 + aS)/-mv.z;
  gl_Position = projectionMatrix*mv;
}`;
const SNOW_FS = `
uniform float uK;
varying float vA;
void main(){ vec2 p = gl_PointCoord*2.0 - 1.0; float d = length(p); if (d > 1.0) discard; float a = smoothstep(1.0, 0.2, d)*vA*uK; gl_FragColor = vec4(vec3(0.95, 0.97, 1.0)*a, a); }`;
const MIST_FS = `
uniform float uK, uT;
varying vec2 vUv;
${NOISE2}
void main(){
  vec2 p = vUv*vec2(4.0, 2.4);
  float f = fbm(p + vec2(uT*0.03, uT*0.01)) * fbm(p*1.7 - vec2(uT*0.02, 0.0));
  float edge = smoothstep(0.0, 0.25, vUv.x)*smoothstep(1.0, 0.75, vUv.x)*smoothstep(0.0, 0.3, vUv.y)*smoothstep(1.0, 0.6, vUv.y);
  float a = f*edge*uK;
  gl_FragColor = vec4(vec3(0.72, 0.78, 0.76)*a, a);
}`;
const FLAME_FS = `
uniform float uK, uT, uSeed;
varying vec2 vUv;
void main(){
  vec2 p = vUv*2.0 - 1.0;
  p.x += sin(uT*7.0 + uSeed)*0.06*(p.y + 1.0);
  float fl = exp(-p.x*p.x*16.0/(0.4 + 0.6*clamp(1.0 - p.y, 0.0, 2.0)))*smoothstep(1.0, -0.2, p.y)*smoothstep(-1.0, -0.5, p.y);
  float glow = exp(-dot(p, p)*2.2)*0.35;
  vec3 c = mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.92, 0.75), fl);
  float a = (fl + glow)*uK*(0.9 + 0.1*sin(uT*13.0 + uSeed));
  gl_FragColor = vec4(c*a, a);
}`;
const PLAIN_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }';

// 加法發光：只加顏色、不動畫布的 alpha（畫布是透明的，疊在 CSS 背景上）
const GLOW = { transparent: true, depthWrite: false, blending: 5, blendEquation: 100, blendSrc: 201, blendDst: 201, blendSrcAlpha: 200, blendDstAlpha: 201 };

// ---------- 光影預設 ----------
const LIGHTS = {
  // 白天：淺暖色石地板、較亮的環境光，玻璃更透亮
  dawn: { name: '晨曦', az: -0.62, el: 0.5, col: '#FFE2D8', int: 1.55, amb: '#8E9A98', top: '#F2D2CF', bot: '#8B9AA0', floor: ['#B9AE9E', '#CFC4B2'], shaft: 0.8 },
  noon: { name: '正午', az: 0.14, el: 0.98, col: '#FFF6E6', int: 2.1, amb: '#A3B0A3', top: '#F4F1E6', bot: '#A3B7AA', floor: ['#B9B09C', '#CFC6B4'], shaft: 0.45 },
  dusk: { name: '黃昏', az: 0.66, el: 0.46, col: '#FFCF98', int: 1.8, amb: '#3E3530', top: '#F2C08C', bot: '#5A4A3E', floor: ['#2A2622', '#3C3530'], shaft: 1.0 },
  rain: { name: '細雨', az: 0.0, el: 0.72, col: '#D3DCE6', int: 1.1, amb: '#405058', top: '#C9D3DA', bot: '#5B6A70', floor: ['#202A28', '#2F3634'], shaft: 0.3, weather: 'rain' },
  moon: { name: '月夜', az: -0.34, el: 0.6, col: '#C9D5EE', int: 1.4, amb: '#1E2A32', top: '#9FB4D6', bot: '#2A3644', floor: ['#141B1A', '#212826'], shaft: 0.7, candles: 1 }
};
const STYLES = { rose: '薔薇花窗', lily: '百合花窗', iris: '鳶尾花窗', camellia: '山茶花窗', ginkgo: '銀杏花窗', wisteria: '紫藤花窗', hydrangea: '繡球花窗', frost: '冬日霜花', geo: '抽象幾何' };
// 每種樣式：背景格紋（0 不規則乳光、1 菱格、2 直長碎片、3 玫瑰窗同心格、4 扇形格、5 垂簾、6 蜂巢、7 放射冰晶、8 幾何方格）、背景四色、裝飾葉形
const STYLEP = {
  rose: { pat: 0, q: ['#EFD9B4', '#9FBFA4', '#D9CBE0', '#AFC2DA'], leaf: 'leaf' },
  lily: { pat: 1, q: ['#F2E6CF', '#B9CDB3', '#E6DDE8', '#C9D6E4'], leaf: 'long' },
  iris: { pat: 2, q: ['#D8D3EA', '#9DB6B0', '#B9B2DC', '#8FA6D0'], leaf: 'blade' },
  camellia: { pat: 3, q: ['#F3D9CF', '#A9C2A6', '#E9C9D2', '#D8C3DB'], leaf: 'round' },
  ginkgo: { pat: 4, q: ['#F1DFA6', '#B8C79A', '#EED7A0', '#D9CFA8'], leaf: 'fan' },
  wisteria: { pat: 5, q: ['#E3D8EE', '#A8BFA9', '#CDBFE6', '#B4B6DE'], leaf: 'round' },
  hydrangea: { pat: 6, q: ['#D6DFF0', '#A9C6B6', '#C9C9EC', '#B5CBE6'], leaf: 'wide' },
  frost: { pat: 7, q: ['#E6EEF4', '#B8CBD2', '#DCE6F0', '#C6D6E8'], leaf: 'needle' },
  geo: { pat: 8, q: ['#EDE1C8', '#8FB0A0', '#D7C3D6', '#9CB3CF'], leaf: 'rhomb' }
};
const LEAFW = {
  leaf: (u) => 0.05 * Math.pow(Math.sin(Math.PI * u), 0.85), long: (u) => 0.034 * Math.pow(Math.sin(Math.PI * u), 0.7), blade: (u) => 0.032 * Math.pow(1 - u, 0.35) * Math.min(1, u * 6),
  round: (u) => 0.06 * Math.pow(Math.sin(Math.PI * u), 0.5), fan: (u) => 0.075 * Math.pow(u, 0.8) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, u - 0.8) / 0.2, 2))),
  wide: (u) => 0.068 * Math.pow(Math.sin(Math.PI * u), 0.6), needle: (u) => 0.02 * Math.sin(Math.PI * u), rhomb: (u) => 0.06 * (1 - Math.abs(2 * u - 1))
};
const CAMES = { brass: ['古董黃銅', '#B48E55', '#2C2A25', '#F2D49A'], rosegold: ['玫瑰金', '#C99583', '#2E2624', '#F6C9B8'], silver: ['純銀', '#C5CAD0', '#2A2D31', '#F4F7FA'], iron: ['黑鐵', '#3B3E41', '#17191A', '#9AA2A8'], platinum: ['白金', '#E0DED6', '#33332F', '#FFFFFF'] };
const WEATHERS = { clear: '晴天', rain: '細雨', mist: '水霧', snow: '雪景' };

// 窗的尺寸（窗框內緣）
const HW = 1.12, YB = -1.85, YS = 0.42, RA = 1.4, CA = 0.28, BAND = 0.12, FLOOR_Y = -2.42;

export function buildConservatory(K) {
  const { T, r, scene, cam, world, items, vals, defs, state, cb, opts, REDUCE, C, rng, dustGeo, DUST } = K;
  const prefs = (opts && opts.prefs) || {};
  const say = (m) => window.dispatchEvent(new CustomEvent('ig3d-say', { detail: m }));
  while (state.pulse.length < 24) state.pulse.push(0);
  state.auto = false;
  const L = K.lights;
  L.key.intensity = 1.2; L.key.position.set(2.5, 4, 5); L.rim.intensity = 0.6; L.amb.intensity = 0.35;

  const okL = (k) => LIGHTS[k] ? k : null;
  const G = {
    style: STYLES[prefs.style] ? prefs.style : 'rose', came: CAMES[prefs.came] ? prefs.came : 'brass',
    weather: WEATHERS[prefs.weather] ? prefs.weather : 'clear', day: !!(opts && opts.day),
    sunMode: false, sway: true, flipT: 0, flip: 0, explodeT: 0, explode: 0, az: 0, el: 0, candles: 0, stitch: false, dirty: true,
    rain: 0, fog: 0, frost: 0,
    dayLight: okL(prefs.lightDay) || 'noon', nightLight: okL(prefs.lightNight) || (okL(prefs.light) && prefs.light !== 'noon' && prefs.light !== 'dawn' ? prefs.light : 'moon')
  };
  G.light = G.day ? G.dayLight : G.nightLight;
  const P0 = LIGHTS[G.light]; G.az = P0.az; G.el = P0.el;

  // ---------- 形狀工具 ----------
  const V2 = (x, y) => [x, y];
  function densify(uv, steps) {
    const out = [];
    for (let k = 0; k < uv.length; k++) {
      const a = uv[k], b = uv[(k + 1) % uv.length];
      for (let s = 0; s < steps; s++) { const f = s / steps; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    }
    return out;
  }
  function clean(pts) {
    const out = [];
    for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4) out.push(p); }
    while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-4) out.pop();
    return out;
  }
  // 參數形：沿主軸 u∈[0,1]，橫向 t∈[-1,1]，寬度 w(u)
  function shapeMap(cx, cy, ang, len, w, r0 = 0, bend = 0) {
    const ax = Math.cos(ang), ay = Math.sin(ang), px = -ay, py = ax;
    return (u, t) => { const d = r0 + u * len, ww = w(u), b = bend * Math.sin(Math.PI * u) * len; return V2(cx + ax * d + px * (t * ww + b), cy + ay * d + py * (t * ww + b)); };
  }
  const pieces = [];
  function add(pts, reg, col, ang, extra) { const p = clean(pts); if (p.length < 3) return; pieces.push(Object.assign({ pts: p, reg, col, ang: ang || 0 }, extra || {})); }
  function addParam(M, uvPolys, reg, cols, ang, steps = 10) { uvPolys.forEach((uv, k) => add(densify(uv, steps).map(([u, t]) => M(u, t)), reg, cols[k % cols.length], ang)); }
  function circle(cx, cy, rad, n = 36, a0 = 0, a1 = Math.PI * 2) { const o = []; for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; o.push(V2(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)); } return o; }

  // 顏色：情緒色換成彩繪玻璃的寶石色，再和花房的配色混一點
  const PAL = ['#192522', '#779A89', '#A7C7AC', '#B78DA7', '#D9C3A0', '#F4DDBA', '#829DB8', '#DCC6E3'].map(c => C(c));
  function jewel(hex, light = 1, mixK = 0.22) {
    const c = C(hex), hsl = {}; c.getHSL(hsl);
    let best = PAL[1], bd = 9; PAL.forEach(p => { const d = Math.abs(p.r - c.r) + Math.abs(p.g - c.g) + Math.abs(p.b - c.b); if (d < bd) { bd = d; best = p; } });
    const out = new T.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.5 + 0.16), Math.max(0.2, Math.min(0.66, hsl.l * 0.88 * light)));
    return out.lerp(best, mixK);
  }
  const RC = (i, light) => jewel(defs[i] ? defs[i].c : '#ffffff', light);
  const LEAF = [jewel('#779A89', 0.9, 0.3), jewel('#A7C7AC', 0.85, 0.3), jewel('#5E8A6E', 0.95, 0.2)];
  const DECO = 24;

  // 花瓣寬度（花窗樣式）
  const PET = {
    rose: (u) => 0.165 * Math.pow(Math.sin(Math.PI * Math.min(1, u)), 0.62) * (1 + 0.05 * Math.sin(u * 16)),
    lily: (u) => 0.125 * Math.pow(Math.sin(Math.PI * u), 1.05) * (1.15 - 0.4 * u),
    iris: (u) => 0.17 * Math.pow(Math.sin(Math.PI * u), 0.7) * (1 + 0.1 * Math.sin(u * 30)),
    camellia: (u) => 0.18 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.5),
    ginkgo: (u) => 0.19 * Math.pow(u, 0.75) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, u - 0.78) / 0.22, 2))) * (1 + 0.07 * Math.sin(u * 44) * u),
    frost: (u) => 0.1 * Math.sin(Math.PI * u) * (1 + 0.5 * Math.abs(Math.sin(u * 18))),
    geo: (u) => 0.175 * (u < 0.45 ? u / 0.45 : u < 0.8 ? 1 - (u - 0.45) / 0.35 * 0.45 : 0.55 * (1 - (u - 0.8) / 0.2)),
    wisteria: (u) => 0.12 * Math.pow(Math.sin(Math.PI * u), 0.9) * (0.7 + 0.5 * u) * (1 + 0.08 * Math.sin(u * 26)),
    hydrangea: (u) => 0.175 * Math.pow(Math.sin(Math.PI * u), 0.42) * (1 - 0.1 * Math.cos(u * 12))
  };
  const CROWN = [0, 0.06];

  function buildPieces() {
    pieces.length = 0;
    const wP = PET[G.style];
    const len = G.style === 'lily' ? 0.56 : G.style === 'frost' ? 0.54 : 0.5, r0 = 0.105;
    // 主花冠：五片花瓣（喜悅朝上），每片 3 片玻璃：內側一片、外側左右兩片
    const PANG = [90, 18, -54, -126, 162].map(d => d * Math.PI / 180);
    [0, 3, 2, 1, 4].forEach((reg, k) => {
      const ang = PANG[k];
      const w = (u) => Math.min(wP(u), (r0 + u * len) * 0.56);
      const M = shapeMap(CROWN[0], CROWN[1], ang, len, w, r0, G.style === 'iris' ? 0.05 : 0);
      const a = 0.42;
      const inner = [[0, -1], [a, -1], [a + 0.06, -0.5], [a + 0.08, 0], [a + 0.06, 0.5], [a, 1], [0, 1]];
      const oL = [[a, -1], [1, -1], [1, 0], [a + 0.08, 0], [a + 0.06, -0.5]];
      const oR = [[a + 0.08, 0], [1, 0], [1, 1], [a, 1], [a + 0.06, 0.5]];
      const c = RC(reg);
      addParam(M, [inner, oL, oR], reg, [c.clone().multiplyScalar(0.78), c.clone().multiplyScalar(1.05), c.clone().multiplyScalar(0.96)], ang, 12);
    });
    add(circle(CROWN[0], CROWN[1], 0.088, 28), DECO, jewel('#D9C3A0', 1.05, 0.2), 0);

    // 上方尖拱（思維）：專注＝放射花心、反思＝鏡像花紋、好奇＝嫩芽、創作靈感＝多色碎晶
    const SB = [0, 1.12];
    add(circle(SB[0], SB[1], 0.07, 24), 15, RC(15, 1.15), 0);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + Math.PI / 8, d = 0.17, r1 = 0.085, r2 = 0.27, h = Math.PI / 8 * 0.78;
      const pts = [V2(SB[0] + Math.cos(a - h) * r1, SB[1] + Math.sin(a - h) * r1), V2(SB[0] + Math.cos(a - h * 0.55) * d, SB[1] + Math.sin(a - h * 0.55) * d), V2(SB[0] + Math.cos(a) * r2, SB[1] + Math.sin(a) * r2), V2(SB[0] + Math.cos(a + h * 0.55) * d, SB[1] + Math.sin(a + h * 0.55) * d), V2(SB[0] + Math.cos(a + h) * r1, SB[1] + Math.sin(a + h) * r1)];
      add(densify(pts, 3), 15, RC(15, k % 2 ? 0.85 : 1.08), a);
    }
    [-1, 1].forEach((sx) => {
      const M = shapeMap(sx * 0.05, 1.43, Math.PI / 2 + sx * -0.38, 0.17, (u) => 0.06 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 0.8), 0, sx * 0.08);
      addParam(M, [[[0, 0], [1, 0], [1, -1], [0, -1]], [[0, 0], [0, 1], [1, 1], [1, 0]]], 14, [RC(14, 1.1), RC(14, 0.86)], Math.PI / 2, 12);
    });
    const CU = [-0.56, 0.84];
    [[1.95, 0.2], [1.57, 0.24], [1.2, 0.19]].forEach(([ang, ln], k) => {
      const M = shapeMap(CU[0] + Math.cos(ang) * 0.05, CU[1] + Math.sin(ang) * 0.05, ang, ln, (u) => 0.055 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.65)), 0.8), 0, 0.12 * (k - 1));
      addParam(M, [[[0, -1], [1, -1], [1, 1], [0, 1]]], 13, [RC(13, 0.9 + k * 0.1)], ang, 14);
    });
    add(circle(CU[0], CU[1], 0.045, 16), 13, RC(13, 0.75), 0);
    const CI = [0.57, 0.95], rh = 0.085;
    [[0, 0], [-0.13, -0.06], [0.13, -0.06], [-0.06, 0.13], [0.07, 0.12]].forEach(([dx, dy], k) => {
      const cx = CI[0] + dx, cy = CI[1] + dy, s = k ? 0.75 : 1;
      add([V2(cx, cy - rh * s), V2(cx + rh * 0.62 * s, cy), V2(cx, cy + rh * s), V2(cx - rh * 0.62 * s, cy)], 16, jewel(['#D5A6DA', '#91B1E6', '#F1CE89', '#B1D3CD', '#E0ADB9'][k], 1.05, 0.12), Math.PI / 2);
    });

    // 左側藤蔓（社交）：熟悉度＝古典四葉紋、交流意願＝交織卷鬚、信任＝相嵌雙葉、分享意願＝延伸的小花
    const QF = [-0.79, 0.56], qr = 0.15;
    for (let k = 0; k < 4; k++) {
      const a0 = k * Math.PI / 2 + Math.PI / 4, pts = [V2(QF[0], QF[1])];
      for (let j = 0; j <= 16; j++) { const a = a0 + j / 16 * Math.PI / 2, rad = qr * (0.8 + 0.2 * Math.sin(2 * (a - a0))); pts.push(V2(QF[0] + Math.cos(a) * rad, QF[1] + Math.sin(a) * rad)); }
      add(pts, 8, RC(8, k % 2 ? 0.85 : 1.05), a0 + Math.PI / 4);
    }
    [[-0.8, 0.2, 1, 0], [-0.8, 0.0, -1, Math.PI]].forEach(([cx, cy, dir, a0]) => {
      const curve = []; for (let k = 0; k <= 44; k++) { const th = k / 44 * Math.PI * 1.75; const rad = 0.016 + 0.052 * th / (Math.PI * 1.75); curve.push(V2(cx + Math.cos(a0 + dir * th) * rad, cy + Math.sin(a0 + dir * th) * rad)); }
      bandPieces(curve, 0.03, 2, 6, [RC(6, 1.05), RC(6, 0.85)]);
    });
    const TR = [-0.79, -0.36], tr = 0.15;
    {
      // 圓被 S 形曲線分成兩片，彼此嵌合
      const outerR = [], outerL = [], S = [];
      for (let k = 0; k <= 24; k++) { const a = -Math.PI / 2 + k / 24 * Math.PI; outerR.push(V2(TR[0] + Math.cos(a) * tr, TR[1] + Math.sin(a) * tr)); }
      for (let k = 0; k <= 24; k++) { const a = Math.PI / 2 + k / 24 * Math.PI; outerL.push(V2(TR[0] + Math.cos(a) * tr, TR[1] + Math.sin(a) * tr)); }
      for (let k = 0; k <= 12; k++) { const a = Math.PI / 2 - k / 12 * Math.PI; S.push(V2(TR[0] + Math.cos(a) * tr / 2, TR[1] + tr / 2 + Math.sin(a) * tr / 2)); }
      for (let k = 1; k <= 12; k++) { const a = Math.PI / 2 + k / 12 * Math.PI; S.push(V2(TR[0] + Math.cos(a) * tr / 2, TR[1] - tr / 2 + Math.sin(a) * tr / 2)); }
      add(outerR.concat(S.slice(1, -1)), 7, RC(7, 1.1), 0);
      add(outerL.concat(S.slice().reverse().slice(1, -1)), 7, RC(7, 0.78), 0);
    }
    [[-0.82, -0.84, 0.1], [-0.63, -1.02, 0.075], [-0.86, -1.16, 0.066]].forEach(([cx, cy, rr], k) => {
      const o = []; for (let j = 0; j < 40; j++) { const a = j / 40 * Math.PI * 2; const rad = rr * (0.78 + 0.22 * Math.abs(Math.cos(2.5 * a))); o.push(V2(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)); }
      add(o, 5, RC(5, 1.05 - k * 0.08), 0);
    });

    // 右側葉片（心理）：安全感＝包覆花苞、自信＝金色枝葉、焦慮＝不規則細紋、壓力＝密集鑲嵌
    {
      const bw = (u) => 0.072 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.75);
      const M = shapeMap(0.8, 0.4, Math.PI / 2, 0.32, bw, 0);
      addParam(M, [[[0, -1], [1, -1], [1, 1], [0, 1]]], 9, [RC(9, 1.1)], Math.PI / 2, 14);
      [-1, 1].forEach(sx => {
        const Ms = (u, t) => { const ww = bw(u * 0.62), out = ww + 0.05 * Math.sin(Math.PI * Math.min(1, u * 1.05)); const tt = ww + (out - ww) * (t * 0.5 + 0.5); return V2(0.8 + sx * tt, 0.4 + u * 0.62 * 0.32); };
        addParam(Ms, [[[0, -1], [1, -1], [1, 1], [0, 1]]], 9, [jewel('#779A89', 1.05, 0.2)], Math.PI / 2, 12);
      });
    }
    {
      const st = []; for (let k = 0; k <= 20; k++) { const u = k / 20; st.push(V2(0.74 + 0.14 * u + 0.03 * Math.sin(u * 5), -0.08 + 0.42 * u)); }
      bandPieces(st, 0.026, 1, 10, [jewel('#A07C4A', 0.9, 0.1)]);
      [[0.3, 1, 0.16], [0.55, -1, 0.15], [0.8, 1, 0.13]].forEach(([u, sd, ln]) => {
        const bx = 0.74 + 0.14 * u + 0.03 * Math.sin(u * 5), by = -0.08 + 0.42 * u, ang = Math.PI / 2 + sd * 0.95;
        const M = shapeMap(bx + Math.cos(ang) * 0.016, by + Math.sin(ang) * 0.016, ang, ln, (q) => 0.05 * Math.pow(Math.sin(Math.PI * q), 0.85), 0, 0.06 * sd);
        addParam(M, [[[0, 0], [1, 0], [1, -1], [0, -1]], [[0, 0], [0, 1], [1, 1], [1, 0]]], 10, [RC(10, 1.12), RC(10, 0.9)], ang, 10);
      });
    }
    {
      // 焦慮：鋸齒狀的中脈＋左右錯開的橫切，四片不規則的玻璃
      const M = shapeMap(0.84, -0.6, Math.PI / 2 + 0.22, 0.42, (u) => 0.12 * Math.pow(Math.sin(Math.PI * u), 0.85), 0, -0.05);
      const z = (u) => 0.18 * Math.sin(u * 13) * Math.sin(Math.PI * u);
      const mid = (a, b) => { const o = []; for (let k = 0; k <= 12; k++) { const u = a + (b - a) * k / 12; o.push([u, z(u)]); } return o; };
      const A = mid(0, 0.45).concat([[0.45, -1], [0, -1]]);
      const B = mid(0.45, 1).concat([[1, -1], [0.45, -1]]);
      const Cc = mid(0, 0.58).concat([[0.58, 1], [0, 1]]);
      const D = mid(0.58, 1).concat([[1, 1], [0.58, 1]]);
      [A, B, Cc, D].forEach((uv, k) => add(densify(uv, 3).map(([u, t]) => M(u, t)), 11, RC(11, [1.05, 0.88, 0.95, 0.8][k]), Math.PI / 2));
    }
    {
      // 壓力：葉片被切成六條，密密地鑲在一起
      const M = shapeMap(0.8, -1.23, Math.PI / 2 - 0.12, 0.44, (u) => 0.125 * Math.pow(Math.sin(Math.PI * u), 0.85), 0, 0.04);
      const us = [0, 0.34, 0.66, 1], polys = [];
      for (let k = 0; k < 3; k++) { const u0 = us[k], u1 = us[k + 1]; polys.push([[u0, -1], [u1, -1], [u1, 0], [u0, 0]]); polys.push([[u0, 0], [u1, 0], [u1, 1], [u0, 1]]); }
      polys.forEach((uv, k) => add(densify(uv, 8).map(([u, t]) => M(u, t)), 12, RC(12, 0.8 + (k % 3) * 0.12), Math.PI / 2));
    }

    // 下方花枝（生活）：疲倦＝垂落的鐘形花、睡意＝起霧的花苞、活力＝明亮碎片、滿足感＝珍珠花
    {
      const M = shapeMap(-0.34, -0.8, -Math.PI / 2 - 0.12, 0.26, (u) => 0.12 * (0.32 + 0.68 * Math.pow(u, 0.55)), 0, 0.02);
      const mouth = (t) => 1 + 0.07 * Math.abs(Math.sin(Math.PI * t * 2.5));
      const Lh = [[0, 0], [0.78, 0], [0.78, -1], [0, -1]], Rh = [[0, 0], [0, 1], [0.78, 1], [0.78, 0]];
      const rimP = [[0.78, -1], [0.78, 1]]; for (let k = 12; k >= 0; k--) { const t = -1 + k / 6; rimP.push([mouth(t), t]); }
      addParam(M, [Lh, Rh, rimP], 17, [RC(17, 1.0), RC(17, 0.86), RC(17, 1.15)], -Math.PI / 2, 10);
    }
    {
      const M = shapeMap(-0.3, -1.52, Math.PI / 2 + 0.35, 0.3, (u) => 0.085 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.8), 0, 0.05);
      addParam(M, [[[0, 0], [1, 0], [1, -1], [0, -1]], [[0, 0], [0, 1], [1, 1], [1, 0]]], 19, [RC(19, 1.05), RC(19, 0.85)], Math.PI / 2, 12);
    }
    {
      const c0 = [0.31, -1.36];
      for (let k = 0; k < 5; k++) {
        const a = Math.PI / 2 + (k - 2) * 0.62, rIn = 0.035, rOut = 0.17 - Math.abs(k - 2) * 0.018, hw = 0.2;
        add([V2(c0[0] + Math.cos(a - hw) * rIn, c0[1] + Math.sin(a - hw) * rIn), V2(c0[0] + Math.cos(a) * rOut, c0[1] + Math.sin(a) * rOut), V2(c0[0] + Math.cos(a + hw) * rIn, c0[1] + Math.sin(a + hw) * rIn)], 18, RC(18, 1.12 - Math.abs(k - 2) * 0.08), a);
      }
      add(circle(c0[0], c0[1], 0.03, 12), 18, RC(18, 1.2), 0);
    }
    {
      const c0 = [0.36, -0.88];
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; add(circle(c0[0] + Math.cos(a) * 0.088, c0[1] + Math.sin(a) * 0.088, 0.066, 24), 20, RC(20, k % 2 ? 0.92 : 1.08), a); }
      add(circle(c0[0], c0[1], 0.024, 14), 20, RC(20, 1.2), 0);
    }

    // 莖與小葉（裝飾）
    const stems = [
      [[-0.88, -1.71], [-0.9, -1.45], [-0.85, -1.26]], [[-0.84, -0.72], [-0.82, -0.6], [-0.79, -0.52]], [[-0.79, -0.2], [-0.8, -0.12], [-0.8, -0.07]], [[-0.8, 0.27], [-0.81, 0.35], [-0.79, 0.41]],
      [[0.86, -1.71], [0.85, -1.5], [0.82, -1.26]], [[0.81, -0.78], [0.82, -0.7], [0.84, -0.62]],
      [[0, -1.71], [0.03, -1.2], [0, -0.56]], [[-0.035, -1.0], [-0.15, -0.86], [-0.27, -0.79]], [[0.04, -1.08], [0.13, -1.03], [0.2, -1.0]], [[-0.035, -1.4], [-0.15, -1.48], [-0.24, -1.5]], [[0.04, -1.48], [0.15, -1.47], [0.25, -1.45]],
      [[-0.56, 0.79], [-0.6, 0.72], [-0.68, 0.7]]
    ];
    stems.forEach((s, k) => { const c = []; for (let j = 0; j <= 16; j++) { const t = j / 16; const a = s[0], b = s[1], d = s[2]; c.push(V2((1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * d[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * d[1])); } bandPieces(c, k === 6 ? 0.04 : 0.026, k === 6 ? 3 : 1, DECO, [LEAF[k % 3]]); });
    [[-0.08, -1.66, 3.0, 0.18], [0.09, -1.66, 0.12, 0.17], [-0.16, -1.15, 3.4, 0.15], [0.17, -1.2, 0.5, 0.15]].forEach(([cx, cy, ang, ln], k) => {
      const M = shapeMap(cx, cy, ang, ln * (STYLEP[G.style].leaf === 'long' ? 1.25 : 1), LEAFW[STYLEP[G.style].leaf] || LEAFW.leaf, 0, 0.05);
      addParam(M, [[[0, 0], [1, 0], [1, -1], [0, -1]], [[0, 0], [0, 1], [1, 1], [1, 0]]], DECO, [LEAF[k % 3], LEAF[(k + 1) % 3]], ang, 10);
    });

    // 外框寶石帶：左側＝愉悅度、尖拱＝喚醒度、右側＝穩定度、下緣＝裝飾
    const ring = (ins) => { const RR = RA - ins; return { hw: HW - ins, yb: YB + ins, R: RR, apexA: Math.acos(-CA / RR) }; };
    const o = ring(0.012), i = ring(BAND - 0.012);
    const jam = (sx, reg, n) => { for (let k = 0; k < n; k++) { const y0 = YB + 0.02 + (YS - YB - 0.02) * k / n + 0.008, y1 = YB + 0.02 + (YS - YB - 0.02) * (k + 1) / n - 0.008; add([V2(sx * o.hw, y0), V2(sx * i.hw, y0), V2(sx * i.hw, y1), V2(sx * o.hw, y1)], reg, jewel(['#D9C3A0', '#829DB8', '#DCC6E3'][reg - 21], k % 2 ? 0.86 : 1.04, 0.12), Math.PI / 2, { jewel: 1 }); } };
    jam(-1, 21, 8); jam(1, 23, 8);
    for (let side = -1; side <= 1; side += 2) {
      const cx = -side * CA, n = 6;
      for (let k = 0; k < n; k++) {
        const aStart = side < 0 ? Math.PI : 0, aEnd = side < 0 ? o.apexA : Math.PI - o.apexA;
        const a0 = aStart + (aEnd - aStart) * k / n, a1 = aStart + (aEnd - aStart) * (k + 1) / n;
        const da = (a1 - a0) * 0.06, pts = [];
        for (let j = 0; j <= 6; j++) { const a = a0 + da + (a1 - a0 - 2 * da) * j / 6; pts.push(V2(cx + Math.cos(a) * o.R, YS + Math.sin(a) * o.R)); }
        for (let j = 6; j >= 0; j--) { const a = a0 + da + (a1 - a0 - 2 * da) * j / 6; pts.push(V2(cx + Math.cos(a) * i.R, YS + Math.sin(a) * i.R)); }
        add(pts, 22, jewel('#829DB8', k % 2 ? 0.86 : 1.06, 0.12), (a0 + a1) / 2 + Math.PI / 2, { jewel: 1 });
      }
    }
    for (let k = 0; k < 6; k++) { const x0 = -i.hw + 0.01 + (2 * i.hw - 0.02) * k / 6 + 0.008, x1 = -i.hw + 0.01 + (2 * i.hw - 0.02) * (k + 1) / 6 - 0.008; add([V2(x0, o.yb), V2(x1, o.yb), V2(x1, i.yb), V2(x0, i.yb)], DECO, jewel('#B78DA7', k % 2 ? 0.8 : 0.95, 0.2), 0, { jewel: 1 }); }
  }
  // 沿曲線的條帶（莖、卷鬚）
  function bandPieces(curve, width, nSeg, reg, cols) {
    const n = curve.length, L = [], R = [];
    for (let k = 0; k < n; k++) {
      const a = curve[Math.max(0, k - 1)], b = curve[Math.min(n - 1, k + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const w = width * 0.5 * (0.7 + 0.3 * Math.sin(Math.PI * k / (n - 1)));
      L.push(V2(curve[k][0] - ty * w, curve[k][1] + tx * w)); R.push(V2(curve[k][0] + ty * w, curve[k][1] - tx * w));
    }
    for (let s = 0; s < nSeg; s++) {
      const k0 = Math.floor(s * (n - 1) / nSeg), k1 = Math.floor((s + 1) * (n - 1) / nSeg);
      const pts = L.slice(k0, k1 + 1).concat(R.slice(k0, k1 + 1).reverse());
      const dx = curve[k1][0] - curve[k0][0], dy = curve[k1][1] - curve[k0][1];
      add(pts, reg, cols[s % cols.length], Math.atan2(dy, dx));
    }
  }

  // ---------- 幾何：每片玻璃三角化＋立體鉛條，依區域合併成 mesh ----------
  const win = new T.Group(); world.add(win);
  const NPIECE = 200;
  const psData = new Uint8Array(NPIECE * 4);
  const psTex = new T.DataTexture(psData, NPIECE, 1, T.RGBAFormat, T.UnsignedByteType); psTex.needsUpdate = true;
  const PS = []; // 每片的動態狀態
  const U = {
    uPS: { value: psTex }, uExplode: { value: 0 }, uTime: { value: 0 }, uProj: { value: 0 },
    uSunDir: { value: new T.Vector3(0, 0.5, -0.8).normalize() }, uSunCol: { value: C('#FFF6E6') }, uSunInt: { value: 1.5 }, uAmb: { value: C('#405058') },
    uEnvTop: { value: C('#F4F1E6') }, uEnvBot: { value: C('#5B6A70') }, uCame: { value: C('#2C2A25') }, uCameHi: { value: C('#F2D49A') },
    uFlick: { value: 0.4 }, uStab: { value: 0.8 }, uWarm: { value: 0.5 }, uRain: { value: 0 }, uFog: { value: 0 }, uFrost: { value: 0 }, uIso: { value: -1 }, uDay: { value: 0 },
    uCrown: { value: new T.Vector2(CROWN[0], CROWN[1]) }
  };
  const glassMat = new T.ShaderMaterial({ uniforms: U, vertexShader: GLASS_VS, fragmentShader: GLASS_FS, side: T.DoubleSide });
  // 全部玻璃合併成一個 mesh（一次繪製）；哪一片、哪一區由頂點屬性 aA 記著
  const glassMesh = new T.Mesh(new T.BufferGeometry(), glassMat); glassMesh.userData.idx = -1; glassMesh.layers.enable(1); glassMesh.frustumCulled = false; win.add(glassMesh);
  const regionMeshes = [glassMesh];
  const noHit = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ visible: false })); noHit.userData.idx = -1;
  for (let i = 0; i < 24; i++) items.push({ idx: i, obj: win, mesh: noHit, mats: [glassMat], center: new T.Vector3() });
  // 浮出時投在後方菱格上的影子（與玻璃共用幾何）
  const shadowMat = new T.ShaderMaterial({ defines: { SHADOW: 1 }, uniforms: U, vertexShader: GLASS_VS, transparent: true, depthWrite: false,
    fragmentShader: 'varying vec4 vS; void main(){ if (vS.g < 0.01) discard; gl_FragColor = vec4(0.02, 0.03, 0.03, 0.5*vS.g); }' });
  const shadowMesh = new T.Mesh(glassMesh.geometry, shadowMat); shadowMesh.frustumCulled = false; shadowMesh.renderOrder = 1; shadowMesh.visible = false; win.add(shadowMesh);
  const shadowMeshes = [shadowMesh];
  const CAME_W = 0.017, CAME_H = 0.011;
  function shapeTris(pts) {
    const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
    const g = new T.ShapeGeometry(sh, 1); const pos = g.attributes.position.array, idx = g.index ? Array.from(g.index.array) : null; g.dispose();
    const out = []; const n = pos.length / 3; const tri = idx || [...Array(n).keys()];
    for (const k of tri) out.push(pos[k * 3], pos[k * 3 + 1]);
    return out;
  }
  function simplify(pts, tol) {
    const n = pts.length; if (n < 8) return pts;
    const out = [pts[0]];
    for (let k = 1; k < n; k++) {
      const a = out[out.length - 1], b = pts[k], c = pts[(k + 1) % n];
      const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let d = Math.abs(a2 - a1); if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > tol || Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.12) out.push(b);
    }
    return out.length >= 3 ? out : pts;
  }
  function area(pts) { let s = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  function buildMeshes() {
    buildPieces();
    const per = []; for (let i = 0; i < 1; i++) per.push({ pos: [], nor: [], col: [], A: [], B: [], idx: [] });
    const sr = rng(1234);
    pieces.forEach((pc, pid) => {
      if (area(pc.pts) < 0) pc.pts.reverse();
      // 直線段上多餘的點拿掉（曲線保留），三角形與頂點都少很多
      pc.pts = simplify(pc.pts, 0.05);
      let cx = 0, cy = 0, minx = 9, maxx = -9, miny = 9, maxy = -9;
      pc.pts.forEach(([x, y]) => { cx += x; cy += y; minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); });
      cx /= pc.pts.length; cy /= pc.pts.length;
      const size = Math.max(0.04, Math.max(maxx - minx, maxy - miny) * 0.5);
      pc.cx = cx; pc.cy = cy; pc.size = size; pc.pid = pid;
      const seed = sr();
      const reg = 0, D = per[0];
      const push = (x, y, z, nx, ny, nz, kind) => { D.pos.push(x, y, z); D.nor.push(nx, ny, nz); D.col.push(pc.col.r, pc.col.g, pc.col.b); D.A.push(pid, pc.reg, kind, seed); D.B.push(cx, cy, pc.ang, size); };
      const tris = shapeTris(pc.pts);
      pc.v0 = D.pos.length / 3;
      for (let k = 0; k < tris.length; k += 2) { D.idx.push(D.pos.length / 3); push(tris[k], tris[k + 1], 0, 0, 0, 1, 0); }
      pc.v1 = D.pos.length / 3; pc.mreg = reg;
      // 鉛條：沿邊做一條有稜的金屬帶（正反兩面都有）
      // 鉛條用簡化過的輪廓（直線上多餘的點拿掉，頂點數少一大半，外觀不變）
      const cp = simplify(pc.pts, 0.09);
      const n = cp.length, hw = pc.jewel ? CAME_W * 0.8 : CAME_W * 0.5;
      const mit = [];
      for (let k = 0; k < n; k++) {
        const a = cp[(k - 1 + n) % n], b = cp[k], c = cp[(k + 1) % n];
        let e1x = b[0] - a[0], e1y = b[1] - a[1], e2x = c[0] - b[0], e2y = c[1] - b[1];
        const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1; e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
        let nx = e1y + e2y, ny = -e1x - e2x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const cosA = Math.max(0.45, nx * e1y - ny * e1x);
        mit.push([nx / cosA, ny / cosA]);
      }
      // 每個轉角共用 6 個頂點（正反兩面各：稜線、內側、外側），以索引組成三角形
      const base0 = D.pos.length / 3;
      for (let k = 0; k < n; k++) {
        const p = cp[k], mp = mit[k];
        for (const sz of [1, -1]) {
          push(p[0], p[1], CAME_H * sz, 0, 0, sz, 1);
          for (const sd of [1, -1]) push(p[0] + mp[0] * hw * sd, p[1] + mp[1] * hw * sd, 0.0005 * sz, mp[0] * sd * 0.75, mp[1] * sd * 0.75, 0.55 * sz, 1);
        }
      }
      // 頂點順序：每個轉角 [正面稜, 正面+, 正面-, 背面稜, 背面+, 背面-]
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        for (let f = 0; f < 2; f++) {
          const sz = f ? -1 : 1;
          const P = base0 + k * 6 + f * 3, Q = base0 + j * 6 + f * 3;
          for (const sd of [1, -1]) {
            const o = sd > 0 ? 1 : 2;
            const v = [P, P + o, Q, Q + o];
            const order = (sd * sz > 0) ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 2, 3, 1];
            order.forEach(o2 => D.idx.push(v[o2]));
          }
        }
      }
    });
    per.forEach((D, i) => {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(D.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(D.nor, 3));
      g.setAttribute('aCol', new T.Float32BufferAttribute(D.col, 3)); g.setAttribute('aA', new T.Float32BufferAttribute(D.A, 4)); g.setAttribute('aB', new T.Float32BufferAttribute(D.B, 4));
      g.setIndex(D.idx);
      g.computeBoundingSphere();
      if (i > 0) return;
      glassMesh.geometry.dispose(); glassMesh.geometry = g; shadowMesh.geometry = g;
    });
    // 每區的中心（銘牌位置）
    // 每區的錨點：最靠近該區平均位置的那一片玻璃的中心（多段的區域也會落在玻璃上，不會落在別區）
    for (let i = 0; i < 24; i++) {
      let x = 0, y = 0, n = 0; pieces.forEach(p => { if (p.reg === i) { x += p.cx; y += p.cy; n++; } });
      x /= n || 1; y /= n || 1; let best = null, bd = 1e9;
      pieces.forEach(p => { if (p.reg !== i) return; const d = (p.cx - x) ** 2 + (p.cy - y) ** 2 - p.size * p.size * 0.5; if (d < bd) { bd = d; best = p; } });
      items[i].center.set(best ? best.cx : x, best ? best.cy : y, 0);
    }
    recolors = {}; G.dirty = true;
    while (PS.length < pieces.length) PS.push({ glow: 0, lift: 0, liftT: 0, spin: 0, spinT: 0, delay: 0 });
  }

  // ---------- 背景菱格玻璃（窗內整片） ----------
  function outline(ins, nArc = 36) {
    const R = RA - ins, hw = HW - ins, yb = YB + ins, apexA = Math.acos(-CA / R), pts = [];
    pts.push(V2(-hw, yb), V2(hw, yb));
    for (let k = 0; k <= nArc; k++) { const a = (Math.PI - apexA) * k / nArc; pts.push(V2(-CA + Math.cos(a) * R, YS + Math.sin(a) * R)); }
    for (let k = 1; k <= nArc; k++) { const a = apexA + (Math.PI - apexA) * k / nArc; pts.push(V2(CA + Math.cos(a) * R, YS + Math.sin(a) * R)); }
    return pts;
  }
  const qMat = new T.ShaderMaterial({
    uniforms: Object.assign({}, U, { uQ0: { value: C('#EFD9B4') }, uQ1: { value: C('#9FBFA4') }, uQ2: { value: C('#D9CBE0') }, uQ3: { value: C('#AFC2DA') }, uCells: { value: [0, 1, 2, 3, 4, 5].map(() => new T.Vector4(0, 0, 0, 0)) }, uDensity: { value: 1 }, uPat: { value: 0 } }),
    vertexShader: QUARRY_VS, fragmentShader: QUARRY_FS, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
  });
  const quarry = new T.Mesh(new T.ShapeGeometry(new T.Shape(outline(BAND).map(p => new T.Vector2(p[0], p[1]))), 1), qMat);
  quarry.layers.enable(1); quarry.userData.idx = -1; win.add(quarry);
  // 先畫玻璃、再畫背景菱格：被玻璃蓋住的地方深度測試直接略過，不必算 Voronoi
  quarry.renderOrder = 1;
  let cellN = 0;
  const fr = (x) => x - Math.floor(x);
  const h21 = (x, y) => { let px = fr(x * 123.34), py = fr(y * 456.21); const d = px * (px + 45.32) + py * (py + 45.32); px += d; py += d; return fr(px * py); };
  function quarryCell(x, y) {
    const wv = 1 - U.uStab.value; const qx = x + wv * 0.08 * Math.sin(y * 2.6 + 1.3); const qy = y + wv * 0.06 * Math.sin(qx * 2.2 + 0.4);
    const gx = qx * 2.5, gy = qy * 2.1, nx = Math.floor(gx), ny = Math.floor(gy), fx = gx - nx, fy = gy - ny;
    let best = [nx, ny], md = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const ox = 0.12 + 0.76 * h21(nx + i, ny + j), oy = 0.12 + 0.76 * h21(nx + i + 17.3, ny + j + 17.3); const rx = i + ox - fx, ry = j + oy - fy, d = rx * rx + ry * ry; if (d < md) { md = d; best = [nx + i, ny + j]; } }
    return best;
  }
  function lightCell(x, y) { const arr = qMat.uniforms.uCells.value; for (const c of arr) if (c.w > 0.05 && Math.hypot(c.x - x, c.y - y) < 0.08) { c.w = 1; return; } arr[cellN++ % 6].set(x, y, 0, 1); }
  function applyStyle() {
    const sp = STYLEP[G.style] || STYLEP.rose; qMat.uniforms.uPat.value = sp.pat;
    ['uQ0', 'uQ1', 'uQ2', 'uQ3'].forEach((k, j) => qMat.uniforms[k].value.copy(C(sp.q[j])));
  }

  // ---------- 黃銅窗框、頂飾、底部卷鬚 ----------
  const frameMat = new T.MeshStandardMaterial({ color: C('#B48E55'), metalness: 1, roughness: 0.34, envMapIntensity: 1.3 });
  const fsh = new T.Shape(outline(-0.15, 48).map(p => new T.Vector2(p[0], p[1])));
  fsh.holes.push(new T.Path(outline(0, 48).reverse().map(p => new T.Vector2(p[0], p[1]))));
  const fgeo = new T.ExtrudeGeometry(fsh, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 3, curveSegments: 4 });
  fgeo.translate(0, 0, -0.035);
  const frameMesh = new T.Mesh(fgeo, frameMat); win.add(frameMesh);
  const apexY = YS + Math.sqrt(RA * RA - CA * CA);
  const fin = new T.Mesh(new T.LatheGeometry([[0, 0], [0.05, 0.03], [0.075, 0.1], [0.05, 0.2], [0.015, 0.3], [0, 0.36]].map(([x, y]) => new T.Vector2(x, y)), 24), frameMat);
  fin.position.set(0, apexY + 0.12, 0); win.add(fin);
  const sill = new T.Mesh(new T.BoxGeometry(2.62, 0.07, 0.2), frameMat); sill.position.set(0, YB - 0.2, 0); win.add(sill);
  [-1, 1].forEach(sx => {
    const pts = []; for (let k = 0; k <= 40; k++) { const t = k / 40, a = t * Math.PI * 2.2, rr = 0.28 * (1 - t * 0.78); pts.push(new T.Vector3(sx * (1.3 + 0.12 * t + Math.cos(a) * rr * 0.6 - 0.17), YB - 0.08 - 0.05 * t + Math.sin(a) * rr * 0.6, 0)); }
    const tube = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, 0.016, 8, false), frameMat); win.add(tube);
  });

  // ---------- 窗的投影貼圖（正交相機，只畫第 1 圖層的玻璃） ----------
  const WB = [-HW - 0.02, YB - 0.02, 2 * HW + 0.04, apexY - YB + 0.04];
  const wRT = new T.WebGLRenderTarget(256, 400, { type: T.UnsignedByteType });
  wRT.texture.generateMipmaps = true; wRT.texture.minFilter = T.LinearMipmapLinearFilter;
  const ocam = new T.OrthographicCamera(-WB[2] / 2, WB[2] / 2, WB[3] / 2, -WB[3] / 2, 0.1, 30);
  ocam.position.set(WB[0] + WB[2] / 2, WB[1] + WB[3] / 2, 8); ocam.layers.set(1); win.add(ocam);
  const winInv = new T.Matrix4(), winN = new T.Vector3(), winO = new T.Vector3();
  const WU = { uWinTex: { value: wRT.texture }, uWinInv: { value: winInv }, uWinN: { value: winN }, uWinO: { value: winO }, uWinB: { value: new T.Vector4(WB[0], WB[1], WB[2], WB[3]) } };

  // ---------- 地板 ----------
  const floorMat = new T.ShaderMaterial({
    uniforms: Object.assign({}, U, WU, { uFloorA: { value: C('#141B1A') }, uFloorB: { value: C('#212826') }, uHalo: { value: new T.Vector4(0, 0, -9, 0) }, uCand: { value: [new T.Vector4(-1.75, 0, 1.4, 1), new T.Vector4(-1.48, 0, 1.75, 0.8), new T.Vector4(1.85, 0, 0.9, 1)] }, uCandK: { value: 0 }, uCandC: { value: C('#FFB35C') }, uWet: { value: 0 } }),
    vertexShader: FLOOR_VS, fragmentShader: FLOOR_FS, transparent: true, depthWrite: false
  });
  const floorGeo = new T.CircleGeometry(8.2, 48); floorGeo.rotateX(-Math.PI / 2);
  const floor = new T.Mesh(floorGeo, floorMat); floor.position.set(0, FLOOR_Y, 1.4); floor.renderOrder = -1; scene.add(floor);

  // ---------- 光束 ----------
  const BMIN = new T.Vector3(-2.6, FLOOR_Y, 0.06), BMAX = new T.Vector3(2.6, 1.9, 3.8);
  const shaftMat = new T.ShaderMaterial({ uniforms: Object.assign({}, U, WU, { uBMin: { value: BMIN }, uBMax: { value: BMAX }, uShaft: { value: 0.7 }, uSteps: { value: REDUCE ? 4 : 6 } }), vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, side: T.BackSide, ...GLOW, depthTest: true });
  const shaftGeo = new T.BoxGeometry(BMAX.x - BMIN.x, BMAX.y - BMIN.y, BMAX.z - BMIN.z);
  const shaft = new T.Mesh(shaftGeo, shaftMat); shaft.position.set((BMIN.x + BMAX.x) / 2, (BMIN.y + BMAX.y) / 2, (BMIN.z + BMAX.z) / 2); shaft.renderOrder = 5; shaft.frustumCulled = false; scene.add(shaft);

  // ---------- 背後的溫室鐵骨 ----------
  const ribs = [];
  for (let k = -3; k <= 3; k++) { ribs.push(k * 1.6, FLOOR_Y, -5.5, k * 1.6, 3.2, -5.5); }
  for (let k = 0; k < 3; k++) {
    const R0 = 3.2 + k * 1.3, cxs = [-R0 * 0.35, R0 * 0.35];
    for (let s = 0; s < 2; s++) for (let j = 0; j < 24; j++) {
      const a0 = (s ? 0 : Math.PI) + (s ? 1 : -1) * j / 24 * 1.25, a1 = (s ? 0 : Math.PI) + (s ? 1 : -1) * (j + 1) / 24 * 1.25;
      ribs.push(cxs[1 - s] + Math.cos(a0) * R0, 1.2 + Math.sin(a0) * R0 * 0.6, -6 - k * 0.6, cxs[1 - s] + Math.cos(a1) * R0, 1.2 + Math.sin(a1) * R0 * 0.6, -6 - k * 0.6);
    }
  }
  const ribG = new T.BufferGeometry(); ribG.setAttribute('position', new T.Float32BufferAttribute(ribs, 3));
  const ribMat = new T.LineBasicMaterial({ color: C('#779A89'), transparent: true, opacity: 0.16, depthWrite: false });
  scene.add(new T.LineSegments(ribG, ribMat));

  // ---------- 天氣：雨、雪、霧；月夜的燭光；花粉 ----------
  const rr = rng(88);
  const rainN = REDUCE ? 140 : 320, rp = [], rs = [];
  for (let k = 0; k < rainN; k++) { const x = (rr() - 0.5) * 8, y = rr() * 6.4 - 2.6, z = (rr() - 0.5) * 7 + 0.5, s = rr(); rp.push(x, y, z, x - 0.02, y + 0.22 + s * 0.12, z); rs.push(s, s); }
  const rainG = new T.BufferGeometry(); rainG.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); rainG.setAttribute('aS', new T.Float32BufferAttribute(rs, 1));
  const rainMat = new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 } }, vertexShader: RAIN_VS, fragmentShader: RAIN_FS, ...GLOW });
  const rain = new T.LineSegments(rainG, rainMat); rain.frustumCulled = false; scene.add(rain);
  const snowN = REDUCE ? 120 : 280, sp = [], ss = [];
  for (let k = 0; k < snowN; k++) { sp.push((rr() - 0.5) * 8, rr() * 6.4 - 2.6, (rr() - 0.5) * 7 + 0.5); ss.push(rr()); }
  const snowG = new T.BufferGeometry(); snowG.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); snowG.setAttribute('aS', new T.Float32BufferAttribute(ss, 1));
  const snowMat = new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uSize: { value: 34 * r.getPixelRatio() } }, vertexShader: SNOW_VS, fragmentShader: SNOW_FS, ...GLOW });
  const snow = new T.Points(snowG, snowMat); snow.frustumCulled = false; scene.add(snow);
  const mists = [[0, -0.2, 2.2, 9, 4.5], [0.6, 0.6, -1.4, 10, 5]].map(([x, y, z, w, h]) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({ uniforms: { uK: { value: 0 }, uT: { value: 0 } }, vertexShader: PLAIN_VS, fragmentShader: MIST_FS, ...GLOW })); m.position.set(x, y, z); m.renderOrder = 4; scene.add(m); return m; });
  const candles = [];
  [[-1.75, 1.4, 0.36], [-1.48, 1.75, 0.24], [1.85, 0.9, 0.42]].forEach(([x, z, h], k) => {
    const g = new T.Group(); g.position.set(x, FLOOR_Y, z); scene.add(g);
    const wax = new T.Mesh(new T.CylinderGeometry(0.055, 0.06, h, 20), new T.MeshStandardMaterial({ color: C('#EDE3D0'), roughness: 0.6, metalness: 0, emissive: C('#FFB35C'), emissiveIntensity: 0.15 }));
    wax.position.y = h / 2; g.add(wax);
    const fl = new T.Mesh(new T.PlaneGeometry(0.16, 0.3), new T.ShaderMaterial({ uniforms: { uK: { value: 0 }, uT: { value: 0 }, uSeed: { value: k * 3.1 } }, vertexShader: PLAIN_VS, fragmentShader: FLAME_FS, ...GLOW }));
    fl.position.y = h + 0.12; g.add(fl);
    candles.push({ g, fl, wax });
  });
  const dust = new T.Points(dustGeo(150, 1.4, 4.2, 17), new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uSize: { value: 16 * r.getPixelRatio() }, uSpeed: { value: 0.5 }, uC: { value: C('#F4DDBA') } }, ...DUST, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  dust.position.set(0, -0.6, 1.2); scene.add(dust);

  // ---------- 相機 ----------
  // 花窗是主角：拉近到花窗高度約佔舞台的三分之二
  const D0 = 9.8, TY = 0.22;
  cam.fov = 34; cam.position.set(0, 0.6, D0); cam.lookAt(0, TY, 0); cam.updateProjectionMatrix();
  state.rx = 0.1; state.ry = 0;
  let camD = D0, flipA = 0;
  let recolors = {};

  // ---------- 依數值 ----------
  function applyLight() {
    const P = LIGHTS[G.light];
    U.uSunCol.value.copy(C(P.col)); U.uSunInt.value = P.int; U.uAmb.value.copy(C(P.amb)); U.uEnvTop.value.copy(C(P.top)); U.uEnvBot.value.copy(C(P.bot));
    floorMat.uniforms.uFloorA.value.copy(C(P.floor[0])); floorMat.uniforms.uFloorB.value.copy(C(P.floor[1]));
    shaftMat.uniforms.uShaft.value = P.shaft;
    G.candles = P.candles ? 1 : 0;
    U.uDay.value = (G.light === 'noon' || G.light === 'dawn') ? 1 : 0;
    ribMat.opacity = U.uDay.value ? 0.28 : 0.16; ribMat.color.copy(C(U.uDay.value ? '#5E7D6E' : '#779A89'));
    r.toneMappingExposure = G.light === 'noon' ? 1.0 : G.light === 'dawn' ? 1.02 : G.light === 'moon' ? 1.12 : 1.04;
    G.dirty = true;
    return P.name;
  }
  function applyCame() {
    const c = CAMES[G.came]; frameMat.color.copy(C(c[1])); frameMat.roughness = G.came === 'iron' ? 0.55 : 0.32;
    U.uCame.value.copy(C(c[2])); U.uCameHi.value.copy(C(c[3]));
    return c[0];
  }
  function applyWeather() {
    const w = G.weather;
    G.wRain = w === 'rain' ? 1 : 0; G.wFog = w === 'mist' ? 1 : 0; G.wSnow = w === 'snow' ? 1 : 0;
    floorMat.uniforms.uWet.value = w === 'rain' ? 1 : w === 'mist' ? 0.5 : 0;
    return WEATHERS[w];
  }
  let lastStyle = null;
  function layout(v, A) {
    if (lastStyle !== G.style) { buildMeshes(); lastStyle = G.style; applyStyle(); }
    const x = (i) => (v[i] || 0) / 100;
    pieces.forEach((p, k) => { psData[k * 4 + 3] = Math.round(255 * (p.reg < 24 ? x(p.reg) : 0.62)); });
    psTex.needsUpdate = true;
    U.uStab.value = A.stab; U.uFlick.value = A.aro; U.uWarm.value = A.val;
    // 愉悅度＝整體色彩：太陽的色溫偏暖或偏冷
    const P = LIGHTS[G.light];
    U.uSunCol.value.copy(C(P.col)).lerp(A.val > 0.5 ? C('#FFE2B8') : C('#C9DAF2'), Math.abs(A.val - 0.5) * 0.5);
    G.dirty = true;
  }

  // ---------- 互動 ----------
  const hitList = () => regionMeshes.concat([quarry]);
  const tmpV = new T.Vector3(), inv = new T.Matrix4(), pv = new T.Vector3();
  function pickPiece(ray) {
    const h = ray.intersectObjects(hitList(), false)[0];
    if (!h) return null;
    if (h.object === quarry) { win.updateMatrixWorld(); inv.copy(win.matrixWorld).invert(); const lp = h.point.clone().applyMatrix4(inv); return { quarry: true, x: lp.x, y: lp.y }; }
    const a = h.object.geometry.attributes.aA; const pid = Math.round(a.getX(h.face.a)), reg = Math.round(a.getY(h.face.a)), kind = a.getZ(h.face.a);
    return { pid, reg, came: kind > 0.5 };
  }
  // 點到菱格背景、鉛條或花窗旁邊：取螢幕上 24px 內最近的一片情緒玻璃（小片的區域也點得到）
  function nearestPiece(cx, cy, maxPx) {
    const rect = r.domElement.getBoundingClientRect(); win.updateMatrixWorld();
    let best = null, bd = 1e9;
    const pxPer = rect.height / (2 * camD * Math.tan(cam.fov * Math.PI / 360));
    pieces.forEach((p, k) => {
      if (p.reg >= 24) return;
      pv.set(p.cx, p.cy, 0).applyMatrix4(win.matrixWorld).project(cam);
      const sx = rect.left + (pv.x * 0.5 + 0.5) * rect.width, sy = rect.top + (-pv.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - cx, sy - cy) - p.size * pxPer * 0.75;
      if (d < bd) { bd = d; best = { pid: k, reg: p.reg }; }
    });
    return bd <= maxPx ? best : null;
  }
  function pickAt(e) {
    const pp = pickPiece(K.rayAt(e.clientX, e.clientY));
    if (pp && !pp.quarry && !pp.came && pp.reg < 24) return pp;
    return nearestPiece(e.clientX, e.clientY, 24) || pp;
  }
  function lightPiece(pp) { if (!pp) return; if (pp.quarry) lightCell(pp.x, pp.y); else if (PS[pp.pid]) PS[pp.pid].glow = 1; G.dirty = true; }
  function down(d, e) {
    if (G.sunMode) { d.grab = 'sun'; return; }
    const pp = pickPiece(K.rayAt(e.clientX, e.clientY));
    if (pp) { d.grab = 'sweep'; d.last = pp.pid; }
  }
  function drag(d, dx, dy, e) {
    if (d.grab === 'sun') {
      G.az = Math.max(-1.25, Math.min(1.25, G.az + dx * 0.006));
      G.el = Math.max(0.25, Math.min(1.2, G.el - dy * 0.005));
      return true;
    }
    if (d.grab === 'sweep') {
      const pp = pickPiece(K.rayAt(e.clientX, e.clientY));
      if (pp && (pp.quarry || pp.pid !== d.last)) { lightPiece(pp); d.last = pp.pid; }
      return true;
    }
    return false;
  }
  function up() {}
  const floorPlane = new T.Plane(new T.Vector3(0, 1, 0), -FLOOR_Y);
  // 拼接工坊：點一片玻璃換顏色（只改樣子）
  const RECOL = ['#E6B65C', '#C2455A', '#5E7FC9', '#8E6BBE', '#5FA27F', '#E9D9B8', '#D98AA0', '#7FB7C9', '#B7843F'].map(c => C(c));
  function recolor(pid) {
    const p = pieces[pid]; if (!p || p.v0 == null) return;
    const n = ((recolors[pid] == null ? -1 : recolors[pid]) + 1) % (RECOL.length + 1);
    recolors[pid] = n;
    const col = n === RECOL.length ? p.col : jewel('#' + RECOL[n].getHexString(), 1, 0.1);
    const attr = regionMeshes[p.mreg].geometry.attributes.aCol;
    for (let k = p.v0; k < p.v1; k++) attr.setXYZ(k, col.r, col.g, col.b);
    attr.needsUpdate = true; PS[pid].glow = 0.8; G.dirty = true;
  }
  function tap(e) {
    const ray = K.rayAt(e.clientX, e.clientY);
    const pp = pickAt(e);
    if (pp && G.stitch && !pp.quarry) { recolor(pp.pid); return; }
    if (pp) {
      lightPiece(pp);
      if (!pp.quarry && pp.reg < 24) { pieces.forEach((p, k) => { if (p.reg === pp.reg && k !== pp.pid) PS[k].glow = Math.max(PS[k].glow, 0.55); }); state.pulse[pp.reg] = 1; cb.pick && cb.pick(pp.reg); return; }
      if (state.iso >= 0) setIso(-1);
      return;
    }
    // 點地板：先恢復「只看單一情緒」，再出光暈
    if (state.iso >= 0) setIso(-1);
    if (ray.ray.intersectPlane(floorPlane, tmpV) && Math.hypot(tmpV.x, tmpV.z - 1.4) < 6) { floorMat.uniforms.uHalo.value.set(tmpV.x, tmpV.z, U.uTime.value, 1); return; }
  }
  function setIso(reg) {
    state.iso = reg;
    pieces.forEach((p, k) => { PS[k].liftT = reg >= 0 && p.reg === reg ? 1 : 0; PS[k].delay = reg >= 0 ? (k % 7) * 0.05 : 0; });
    shadowMesh.visible = reg >= 0;
    G.dirty = true;
    cb.iso && cb.iso(reg);
  }
  function long(i, d) {
    let reg = i;
    if ((reg < 0 || reg >= 24) && d) { const pp = pickAt({ clientX: d.x0, clientY: d.y0 }); if (pp && !pp.quarry && pp.reg < 24) reg = pp.reg; }
    if (reg >= 0 && reg < 24) { setIso(state.iso === reg ? -1 : reg); return; }
    if (state.iso >= 0) setIso(-1);
  }
  function pinch() { return false; }

  // ---------- 每一格 ----------
  const sunW = new T.Vector3();
  let fcount = 0;
  function frame(t, dt, A, speed) {
    const tt = dt * (REDUCE ? 0.4 : 1);
    U.uTime.value += tt * (state.freeze ? 0 : 1);
    // 只左右轉一點點；花窗工具＝翻到背面
    state.ry = Math.max(-1.15, Math.min(1.15, state.ry));
    state.rx = Math.max(-0.05, Math.min(0.42, state.rx));
    flipA += (G.flipT - flipA) * (1 - Math.exp(-dt * 3.6));
    if (Math.abs(G.flipT - flipA) > 0.002) G.dirty = true;
    const sway = G.sway && !REDUCE ? Math.sin(U.uTime.value * 0.22) * 0.07 : 0;
    world.rotation.set(0, state.ry + sway + flipA, 0);
    camD += (state.dist - camD) * 0.1;
    const el = state.rx;
    const ty = TY + (D0 - camD) * 0.04;
    cam.position.set(0, ty + Math.sin(el) * camD + 0.5, Math.cos(el) * camD);
    cam.lookAt(0, ty, 0);
    world.updateMatrixWorld();
    // 太陽方向（世界座標，不跟著花窗轉）
    sunW.set(Math.sin(G.az) * Math.cos(G.el), Math.sin(G.el), -Math.cos(G.az) * Math.cos(G.el)).normalize();
    U.uSunDir.value.copy(sunW);
    // 每片玻璃
    G.explode += (G.explodeT - G.explode) * (1 - Math.exp(-dt * 5));
    const kL = 1 - Math.exp(-dt * 5), kS = 1 - Math.exp(-dt * 3.4);
    if (Math.abs(G.explodeT - G.explode) > 0.001) G.dirty = true;
    U.uExplode.value = G.explode;
    for (let k = 0; k < pieces.length; k++) {
      const s = PS[k];
      if (s.glow > 0.002) { s.glow *= Math.pow(0.32, tt); G.dirty = true; } else s.glow = 0;
      if (s.delay > 0) s.delay -= tt; else if (Math.abs(s.liftT - s.lift) > 0.002) { s.lift += (s.liftT - s.lift) * kL; G.dirty = true; } else s.lift = s.liftT;
      if (Math.abs(s.spinT - s.spin) > 0.002) { s.spin += (s.spinT - s.spin) * kS; G.dirty = true; } else s.spin = s.spinT;
      psData[k * 4] = Math.round(255 * Math.min(1, s.glow)); psData[k * 4 + 1] = Math.round(255 * Math.min(1, s.lift)); psData[k * 4 + 2] = Math.round(255 * (((s.spin % 1) + 1) % 1));
    }
    psTex.needsUpdate = true;
    U.uIso.value = state.iso;
    qMat.uniforms.uCells.value.forEach(c => { if (c.w > 0.002) { c.w *= Math.pow(0.35, tt); G.dirty = true; } else c.w = 0; });
    // 天氣淡入淡出
    const r0 = G.rain || 0, f0 = G.fog || 0, s0 = G.frost || 0;
    G.rain = r0 + ((G.wRain || 0) - r0) * (1 - Math.exp(-dt * 3));
    G.fog = f0 + ((G.wFog || 0) - f0) * (1 - Math.exp(-dt * 2.4));
    G.frost = s0 + ((G.wSnow || 0) - s0) * (1 - Math.exp(-dt * 1.8));
    if (Math.abs(G.rain - r0) + Math.abs(G.fog - f0) + Math.abs(G.frost - s0) > 1e-4) G.dirty = true;
    U.uRain.value = G.rain; U.uFog.value = G.fog; U.uFrost.value = G.frost;
    rainMat.uniforms.uT.value = U.uTime.value; rainMat.uniforms.uK.value = G.rain * 0.45; rain.visible = G.rain > 0.01;
    snowMat.uniforms.uT.value = U.uTime.value; snowMat.uniforms.uK.value = G.frost; snow.visible = G.frost > 0.01;
    mists.forEach(m => { m.material.uniforms.uT.value = U.uTime.value; m.material.uniforms.uK.value = G.fog * 0.5; m.visible = G.fog > 0.01; m.quaternion.copy(cam.quaternion); });
    const ck = floorMat.uniforms.uCandK; ck.value += (G.candles - ck.value) * (1 - Math.exp(-dt * 3));
    candles.forEach(c => { c.g.visible = ck.value > 0.02; c.fl.material.uniforms.uK.value = ck.value; c.fl.material.uniforms.uT.value = U.uTime.value; c.fl.quaternion.copy(cam.quaternion); c.wax.material.emissiveIntensity = 0.15 * ck.value; });
    dust.material.uniforms.uSpeed.value = 0.2 + A.aro * 1.2;
    floorMat.uniforms.uHalo.value.w *= Math.pow(0.5, tt);
    items.forEach((it, i) => { state.pulse[i] *= 0.94; });
  }

  // 花窗先畫進投影貼圖（之後地板與光束沿陽光方向回推取色）。
  // 花窗多半是靜止的：只有點亮、浮出、翻面、換樣式、天氣變化時才重畫，其餘每 24 格補一次（緩慢的虹彩）
  function pre(force) {
    fcount++;
    win.updateMatrixWorld();
    winInv.copy(win.matrixWorld).invert();
    winN.set(0, 0, 1).transformDirection(win.matrixWorld);
    winO.setFromMatrixPosition(win.matrixWorld);
    if (!force && !G.dirty && fcount % 24 !== 0) return;
    G.dirty = false;
    U.uProj.value = 1;
    const sv = shadowMeshes.map(m => m.visible); shadowMeshes.forEach(m => { m.visible = false; });
    const prev = r.getRenderTarget();
    r.setRenderTarget(wRT); r.clear(); r.render(scene, ocam); r.setRenderTarget(prev);
    shadowMeshes.forEach((m, i) => { m.visible = sv[i]; });
    U.uProj.value = 0;
  }

  const lp = new T.Vector3();
  function label(it, i, proj) {
    const cat = window.IGX && window.IGX.S && window.IGX.S.cat;
    if (cat && defs[i] && defs[i].g !== cat) { proj.copy(cam.position).addScaledVector(cam.getWorldDirection(lp), 500); return; }
    // 錨點就是那一區的玻璃；排版（兩側、互相推開、引線）交給介面
    lp.copy(it.center); lp.z = 0.02 + G.explode * 0.25 + (state.iso === i ? 0.42 : 0);
    lp.x *= 1 + G.explode * 0.14; lp.y *= 1 + G.explode * 0.14;
    proj.copy(lp).applyMatrix4(win.matrixWorld);
  }

  let styleT = null;
  function burst() {
    // 換樣式：花窗拆開一秒再拼回去（過場），不停在拆開的狀態
    clearTimeout(styleT);
    G.explodeT = 1; pieces.forEach((p, j) => { PS[j].spinT = Math.round(PS[j].spin) + (j % 3 ? 1 : 0); });
    styleT = setTimeout(() => { G.explodeT = 0; }, REDUCE ? 50 : 650);
  }
  function set(k, v) {
    if (k === 'day') {
      G.day = !!v; G.light = v ? G.dayLight : G.nightLight; applyLight(); const P = LIGHTS[G.light]; G.az = P.az; G.el = P.el;
      if (P.weather && G.weather === 'clear') { G.weather = P.weather; applyWeather(); }
      return true;
    }
    if (k === 'auto') { G.sway = !!v; return true; }
    if (k === 'flip') { G.flipT = v ? Math.PI : 0; return true; }
    if (k === 'window') return true;
    if (k === 'face') { G.flipT = v === 'back' ? Math.PI : 0; return v === 'back' ? '花窗背面：霧面玻璃、焊點，透光更柔' : '回到花窗正面'; }
    if (k === 'sun') { G.sunMode = !!v; return true; }
    if (k === 'weather' && typeof v === 'boolean') return true;
    if (k === 'weather') { if (WEATHERS[v]) G.weather = v; return applyWeather(); }
    // 拼接工坊：花窗保持組合，換樣式時才拆開一秒；工坊裡顯示銘牌
    if (k === 'stitch') { G.stitch = !!v; if (v) burst(); K.setMode(v ? 'explode' : 'whole'); return true; }
    if (k === 'recolor-reset') { recolors = {}; buildMeshes(); layout(vals(), K.ax()); return '花色還原了'; }
    if (k === 'light') {
      if (!LIGHTS[v]) return undefined;
      G.light = v; if (G.day) G.dayLight = v; else G.nightLight = v;
      const P = LIGHTS[v]; G.az = P.az; G.el = P.el;
      if (P.weather) { G.weather = P.weather; applyWeather(); }
      else if (G.weather === 'rain' && prefs.weather !== 'rain') { G.weather = 'clear'; applyWeather(); }
      return applyLight();
    }
    if (k === 'style') { if (STYLES[v] && v !== G.style) { G.style = v; layout(vals(), K.ax()); burst(); } return STYLES[G.style]; }
    if (k === 'came') { if (CAMES[v]) G.came = v; G.dirty = true; return applyCame(); }
    if (k === 'mode' && v === 'whole') { G.explodeT = 0; G.stitch = false; }
    return undefined;
  }
  function stop() { clearTimeout(styleT); wRT.dispose(); psTex.dispose(); }
  // 效能自動降級：光束步數減少，再不行就關掉光束
  function degrade(lvl) {
    if (lvl >= 1) shaftMat.uniforms.uSteps.value = 4;
    if (lvl >= 2) shaft.visible = false;
  }
  // 匯出：依輸出比例重新取景，花窗高度約佔作品區的 65%
  function captureFrame(W2, H2) {
    const p0 = cam.position.clone(), asp = W2 / H2;
    const winH = 4.3, fovT = Math.tan(cam.fov * Math.PI / 360);
    const d = Math.max(winH / (2 * fovT * 0.68), (2.9 / Math.min(asp, 1)) / (2 * fovT * 0.9));
    const cy = 0.15;
    cam.position.set(0, cy + Math.sin(0.08) * d + 0.3, Math.cos(0.08) * d); cam.lookAt(0, cy, 0); cam.updateMatrixWorld();
    return () => { cam.position.copy(p0); cam.lookAt(0, TY + (D0 - camD) * 0.04, 0); cam.updateMatrixWorld(); };
  }

  applyLight(); applyCame(); applyWeather();
  layout(vals(), K.ax());
  return {
    layout, frame, pre, label, set, stop, down, drag, up, tap, long, pinch, degrade, captureFrame, dust, dist: D0, dmin: 3.2, dmax: 13, count: () => pieces.length,
    info: () => ({ light: G.light, weather: G.weather, style: G.style, came: G.came, face: G.flipT > 1 ? 'back' : 'front' })
  };

}
