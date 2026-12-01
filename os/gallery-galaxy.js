/* 心象美術館 — 液態銀河 LIQUID GALAXY（EXHIBITION 02）
 * 懸浮的液態金屬螺旋、鏡面水池、金色軌道。
 *   液態金屬：自寫 shader——頂點位移（流動雜訊、漣漪凹陷、牽引、慣性、重力垂落）＋有限差分重算法線
 *             ＋fresnel＋程序化攝影棚環境反射＋薄膜虹彩；不靠後製。
 *   五道螺旋臂＝五個分類（基礎／社交／心理／思維／生活），臂上的每一顆液珠是一項狀態：
 *             數值越高，液珠越飽滿、越長、越亮。其餘照 PART 05 映射（喜悅＝流體擴張、悲傷＝液滴沉降 …）。
 *   後 3 軸：愉悅度＝金屬色溫、喚醒度＝流動頻率與粒子、穩定度＝流體規律（對稱與雜訊）。三條金色軌道各代表一軸。
 *   鏡面水池：鏡射相機畫到半解析度貼圖，再用漣漪法線扭曲；點水面起波紋。
 * 只改呈現，不改數值。由 gallery-3d.js 的 mount() 呼叫 buildGalaxy(K)。
 */

const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

// ---------- 液態金屬：頂點 ----------
const FLUID_VS = `
uniform float uTime, uAmp, uAnger, uInsp, uMemS;
uniform vec4 uImp[4];
uniform vec3 uPullA, uPullV, uGrav;
uniform float uStretch, uDroop, uSpin;
uniform vec3 uLift;
uniform vec4 uCore, uCore2, uForm, uForm2;
attribute vec3 aTan;
attribute float aT;
attribute float aR;
varying vec3 vW;
varying vec3 vN;
varying float vH;
${NOISE}
// 核心：往上收細、隨高度扭轉的螺旋柱（2～3 股交纏）；形態不同，核心也不同
//   uForm.x 股數、y 股的深度、z 輪廓（0 上升螺旋柱、1 開口杯形花冠、2 扁平環、3 倒垂瀑布）、w 扭轉
//   uForm2.x 扭曲成鞍形（莫比烏斯環）、y 核心整體傾斜
float coreR;
vec3 coreShape(vec3 s){
  float a = atan(s.z, s.x);
  float t = acos(clamp(s.y, -1.0, 1.0))/3.14159265;
  float u = 1.0 - t;
  float R = uCore.x, Hh = uCore.y, r, h, ph, wk = 1.0;
  if (uForm.z < 0.5 || uForm.z > 2.5) {
    float uu = uForm.z > 2.5 ? t : u;
    float cap = sqrt(clamp(uu/0.14, 0.0, 1.0));
    r = R*cap*pow(1.0 - uu, 0.82)*(1.0 + 0.32*exp(-pow((uu - 0.16)/0.13, 2.0)));
    h = mix(-1.0, 1.2, uu)*Hh;
    if (uForm.z > 2.5) h = -h + 0.15*Hh;
    // 壓力：中段被壓縮
    r *= 1.0 - uCore.z*0.3*exp(-pow((uu - 0.48)*3.2, 2.0));
    ph = h*uForm.w*(1.0 + 1.3*uCore.w);
    wk = smoothstep(0.0, 0.18, uu)*(1.0 - 0.5*smoothstep(0.7, 1.0, uu));
  } else if (uForm.z < 1.5) {
    if (t > 0.34) {
      float v = (1.0 - t)/0.66;
      r = R*sqrt(clamp(v/0.1, 0.0, 1.0))*(0.36 + 1.05*pow(v, 1.7));
      h = mix(-1.0, 0.72, v)*Hh;
      wk = smoothstep(0.55, 1.0, v);
    } else {
      float v = t/0.34;
      r = R*1.41*pow(v, 0.75);
      h = (mix(0.12, 0.72, pow(v, 1.6)) + 0.05*smoothstep(0.82, 1.0, v))*Hh;
      wk = smoothstep(0.55, 1.0, v);
    }
    ph = 0.0;
  } else {
    float sn = sin(3.14159265*t);
    r = R*2.0*pow(sn, 0.55);
    h = Hh*0.2*cos(3.14159265*t)*(0.32 + 0.68*sn);
    ph = r*uForm.w;
    wk = smoothstep(0.15, 0.8, sn);
  }
  float tw = a*uForm.x - ph - uTime*0.55;
  float lobe = 1.0 + uForm.y*wk*cos(tw) + 0.035*uCore2.x*wk*sin(tw*3.0 + 1.3);
  r *= lobe;
  coreR = r;
  vec3 q = vec3(cos(a)*r, h, sin(a)*r);
  if (uForm.z > 1.5 && uForm.z < 2.5) q.y += uForm2.x*0.42*R*sin(a)*sin(3.14159265*t)*1.6;
  // 液柱慢慢地擺動，像在水中
  float sw = uForm.z > 1.5 && uForm.z < 2.5 ? 0.0 : 1.0;
  q.x += sw*0.07*sin(q.y*1.7 + uTime*0.4);
  q.z += sw*0.05*cos(q.y*1.4 + uTime*0.33);
  float ct = cos(uForm2.y), st = sin(uForm2.y);
  q.yz = vec2(ct*q.y - st*q.z, st*q.y + ct*q.z);
  return q;
}
// 頂點位移：振幅跟著局部的粗細（細的液臂不會被雜訊揉皺）
vec3 fluid(vec3 q, vec3 n, float tip, float ak, float lim){
  float t = uTime;
  float d = snoise(q*1.7 + vec3(0.0, -t*0.45, t*0.15))*uAmp;
  if (uAnger > 0.02) d += snoise(q*4.8 + vec3(t*0.6))*0.011*uAnger;
  if (uInsp > 0.02) d += snoise(q*3.1 - vec3(0.0, t*0.3, 0.0))*0.016*uInsp;
  d *= ak;
  for (int i = 0; i < 4; i++) {
    vec4 im = uImp[i];
    if (im.w < 0.0 || im.w > 3.5) continue;
    vec3 dv = q - im.xyz;
    float dist = length(dv);
    float age = im.w;
    d -= 0.11*exp(-dist*dist*32.0)*exp(-age*2.4);
    float fr = age*0.6;
    d += 0.032*sin((dist - fr)*30.0)*exp(-pow(dist - fr, 2.0)*36.0)*exp(-age*1.1);
  }
  d = lim*tanh(d/lim);
  vec3 o = q + n*d;
  vec3 pd = q - uPullA;
  o += uPullV*exp(-dot(pd, pd)/0.045);
  float rr = length(o.xz);
  o.xz *= 1.0 + uStretch*0.95*smoothstep(0.12, 1.3, rr);
  o += uLift*uStretch*smoothstep(0.1, 0.6, rr);
  o += uGrav*uDroop*tip*tip;
  float lag = -uSpin*0.2*rr;
  float cs = cos(lag), sn = sin(lag);
  o.xz = vec2(cs*o.x - sn*o.z, sn*o.x + cs*o.z);
  return o;
}
void main(){
#if KIND == 0 || KIND == 3
  vec3 s = normalize(position);
  vec3 up = abs(s.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 t1 = normalize(cross(up, s));
  vec3 t2 = cross(s, t1);
  float e = 0.012;
  vec3 c0 = coreShape(s); float r0 = coreR;
  vec3 c1 = coreShape(normalize(s + t1*e)), c2 = coreShape(normalize(s + t2*e));
  #if KIND == 3
    c0 *= uMemS; c1 *= uMemS; c2 *= uMemS;
  #endif
  // 球面參數保持方向，叉積就是朝外的法線（杯形花冠的內壁也對）
  vec3 nc = normalize(cross(c1 - c0, c2 - c0));
  float ak = clamp(r0/0.22, 0.2, 1.0), lim = 0.02 + 0.6*r0;
  vec3 p0 = fluid(c0, nc, 0.0, ak, lim), p1 = fluid(c1, nc, 0.0, ak, lim), p2 = fluid(c2, nc, 0.0, ak, lim);
  vec3 nrm = normalize(cross(p1 - p0, p2 - p0));
  if (dot(nrm, nc) < 0.0) nrm = -nrm;
  vH = s.y;
#elif KIND == 1
  vec3 q = position; vec3 n = normal; vec3 tg = aTan; vec3 bt = normalize(cross(n, tg));
  float e = 0.01;
  float ak = clamp(aR/0.12, 0.12, 1.0), lim = 0.004 + 0.5*aR;
  vec3 p0 = fluid(q, n, aT, ak, lim), p1 = fluid(q + tg*e, n, aT, ak, lim), p2 = fluid(q + bt*e, n, aT, ak, lim);
  vec3 nrm = normalize(cross(p1 - p0, p2 - p0));
  if (dot(nrm, n) < 0.0) nrm = -nrm;
  vH = aT;
#else
  vec3 p0 = (instanceMatrix*vec4(position, 1.0)).xyz;
  vec3 nrm = normalize(mat3(instanceMatrix)*normal);
  vH = 0.5;
#endif
  vec4 w = modelMatrix*vec4(p0, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix)*nrm);
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

// ---------- 液態金屬：片段（fresnel＋程序環境反射＋薄膜虹彩） ----------
const ENV = `
uniform vec3 uWarm, uCool, uRim, uDeep, uBlue, uSkyT;
uniform float uRough, uDay, uWarmK;
vec3 envC(vec3 d){
  float y = d.y;
  float ro = uRough;
  float az = atan(d.z, d.x);
  // 很暗的深藍底：液態金屬要靠黑與亮的對比才像鏡面
  vec3 c = uDeep*0.7;
  // 地平線以上一片柔和的天光
  c += mix(uBlue*0.42, uSkyT*0.34, smoothstep(0.1, 0.9, y))*smoothstep(-0.02, 0.35, y)*(0.75 + 0.6*uDay);
  // 鏡頭後方一大片很淡的補光，讓迎面的液面不會整片黑
  c += vec3(0.42, 0.47, 0.6)*0.22*smoothstep(0.1, 0.95, d.z)*smoothstep(-0.3, 0.4, y);
  // 地平線：一道細亮的香檳色線＋一圈柔光（壓低，免得核心底部亮成一團）
  c += uWarm*(0.85 + 0.5*uWarmK)*exp(-pow((y - 0.05)/(0.016 + ro*0.25), 2.0));
  c += uWarm*0.22*exp(-pow((y - 0.07)/(0.12 + ro*0.3), 2.0));
  // 兩條直立的長條柔光箱
  float w1 = 0.028 + ro*0.3;
  float sb = smoothstep(w1, 0.0, abs(sin((az - 0.95)*0.5))) + 0.7*smoothstep(w1*1.4, 0.0, abs(sin((az + 2.25)*0.5)));
  sb *= smoothstep(-0.1, 0.1, y)*smoothstep(0.88, 0.4, y);
  c += vec3(1.0, 0.985, 0.96)*3.6*sb*(1.0 - ro*0.6);
  // 天頂環形燈
  c += vec3(0.94, 0.96, 1.0)*1.8*smoothstep(0.03 + ro*0.2, 0.0, abs(y - 0.9));
  // 大片暖色主光、冷色輪廓光、紫色點綴
  c += uWarm*(1.1 + 1.2*uWarmK)*smoothstep(0.9 - ro*0.3, 0.975, dot(d, normalize(vec3(0.62, 0.48, 0.62))));
  c += uCool*1.5*smoothstep(0.86 - ro*0.4, 0.985, dot(d, normalize(vec3(-0.8, 0.25, -0.55))));
  c += uRim*1.25*smoothstep(0.9 - ro*0.4, 0.985, dot(d, normalize(vec3(-0.62, 0.08, 0.78))));
  // 正前方一條細細的橫向反光，讓迎面的曲面也有一道亮線
  c += vec3(1.0)*1.4*smoothstep(0.02 + ro*0.2, 0.0, abs(y - 0.32))*smoothstep(0.2, 0.9, d.z);
  // 地平線以下：深色水池
  c = mix(c, uDeep*0.32 + uBlue*(0.06 + 0.16*smoothstep(-0.5, -0.1, y)*smoothstep(-0.02, -0.12, y)), smoothstep(-0.01, -0.2, y));
  return c;
}`;
const FLUID_FS = `
uniform vec3 uTint, uGlow;
uniform float uIri, uPearl, uGlit, uClear, uPulse, uFade, uTime, uGlowK;
varying vec3 vW;
varying vec3 vN;
varying float vH;
${ENV}
float hash3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float NV = clamp(dot(N, V), 0.0, 1.0);
  vec3 R = reflect(-V, N);
  vec3 env = envC(R);
  float F = pow(1.0 - NV, 5.0);
  vec3 col = env*mix(uTint, vec3(1.0), F*0.85);
  // 薄膜虹彩：掠角處最強
  vec3 film = 0.5 + 0.5*cos(6.2831*(vec3(0.0, 0.33, 0.67) + NV*1.7 + vH*0.55));
  col = mix(col, col*film*1.6 + film*0.05, uIri*(0.12 + 0.88*pow(1.0 - NV, 2.0)));
  vec3 pearl = (envC(N)*0.5 + 0.22)*uTint + film*0.16*(0.3 + F);
  col = mix(col, pearl, uPearl);
  // 透明銀河：看進去是深色的星河，外緣是玻璃般的反光
  if (uClear > 0.0) {
    vec3 T = refract(-V, N, 0.78);
    vec3 inner = envC(T)*0.32*uTint + uRim*0.06;
    vec3 cell = floor(vW*46.0);
    float hs = hash3(cell + 7.0);
    inner += vec3(0.85, 0.9, 1.0)*step(0.93, hs)*(0.6 + 0.4*sin(uTime*2.0 + hs*30.0))*0.9;
    col = mix(col, inner + env*(0.08 + 0.9*F), uClear);
  }
  col += uRim*pow(1.0 - NV, 4.0)*0.22;
  // 每一項自己的情緒色：極淡地染在金屬上，數值越高越明顯；只有最外緣有一點色光；點一下會閃
  col *= mix(vec3(1.0), uGlow*1.5 + 0.1, 0.16*min(uGlowK, 1.0));
  col += uGlow*(uGlowK*pow(1.0 - NV, 6.0)*0.5 + uPulse*0.9);
  if (uGlit > 0.0) {
    vec3 cell = floor(vW*90.0);
    float h = hash3(cell);
    float tw = 0.5 + 0.5*sin(uTime*3.0 + h*40.0);
    col += vec3(0.82, 0.9, 1.0)*step(0.94, h)*tw*1.7*uGlit*(0.3 + 0.7*max(dot(R, normalize(vec3(0.5, 0.6, 0.6))), 0.0));
  }
  col *= uFade;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// 外部液膜（安全感）：只有邊緣的虹彩光
const MEM_FS = `
uniform float uMem, uTime;
varying vec3 vW;
varying vec3 vN;
varying float vH;
${ENV}
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float NV = abs(dot(N, V));
  float F = pow(1.0 - NV, 3.6);
  vec3 film = 0.5 + 0.5*cos(6.2831*(vec3(0.0, 0.33, 0.67) + NV*2.2 + vH*0.8 + uTime*0.05));
  float band = smoothstep(-0.95, -0.35, vH)*smoothstep(0.95, 0.3, vH);
  vec3 col = (uRim*0.4 + film*0.5 + envC(reflect(-V, N))*0.2)*F*uMem*0.55*band;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- 鏡面水池 ----------
const POOL_VS = `
uniform mat4 uTexM;
varying vec4 vUv4;
varying vec3 vW;
void main(){ vUv4 = uTexM*vec4(position, 1.0); vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const POOL_FS = `
uniform sampler2D tRef;
uniform vec2 uTexel;
uniform float uT, uDay, uRefl;
uniform vec4 uRip[6];
uniform vec3 uDeep, uBlue, uWarm, uLite;
varying vec4 vUv4;
varying vec3 vW;
void main(){
  vec2 xz = vW.xz;
  vec2 g = vec2(cos(xz.x*1.9 + uT*0.7)*0.6, cos(xz.y*1.6 - uT*0.55))*0.009;
  g += vec2(sin(dot(xz, vec2(2.3, 1.7)) + uT*0.9), sin(dot(xz, vec2(-1.4, 2.6)) - uT*0.8))*0.005;
  for (int i = 0; i < 6; i++) {
    vec4 rp = uRip[i];
    float age = uT - rp.z;
    if (rp.w <= 0.0 || age < 0.0 || age > 5.5) continue;
    vec2 dv = xz - rp.xy;
    float dd = length(dv) + 1e-4;
    float fr = age*0.9;
    float wv = sin((dd - fr)*13.0)*exp(-pow(dd - fr, 2.0)*4.0)*exp(-age*0.7)*rp.w;
    g += dv/dd*wv*0.085;
  }
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 V = normalize(cameraPosition - vW);
  float NV = max(dot(N, V), 0.0);
  float F = 0.08 + 0.92*pow(1.0 - NV, 4.0);
  vec4 uv = vUv4;
  uv.xy += g*0.9*uv.w;
  // 四點柔化：倒影貼圖解析度低，邊緣不會有鋸齒
  vec2 tc = uv.xy/uv.w, o = uTexel*1.0;
  vec4 refl = (texture2D(tRef, tc + vec2(o.x, o.y)) + texture2D(tRef, tc + vec2(-o.x, o.y)) + texture2D(tRef, tc + vec2(o.x, -o.y)) + texture2D(tRef, tc - o))*0.25;
  float rd = length(xz);
  vec3 base = mix(uBlue*(0.16 + 0.2*uDay), uDeep*(0.7 + 0.5*uDay), smoothstep(0.0, 7.5, rd));
  // 沒有東西可以倒映的地方，倒映天空（跟 CSS 背景同一組顏色）
  vec3 sky = mix(uBlue*0.42, uDeep*1.25, smoothstep(0.0, 0.5, NV));
  vec3 col = mix(base, sky, F*0.85) + refl.rgb*(0.5 + 0.5*F)*uRefl;
  // 遠方低角度的光，在雕塑後方的水面上拉出一條碎光
  vec3 Hh = normalize(normalize(vec3(-0.62, 0.12, -0.78)) + V);
  col += uWarm*pow(max(dot(N, Hh), 0.0), 1600.0)*0.6;
  col += uLite*0.025*exp(-rd*rd*0.5);
  float a = smoothstep(10.5, 3.2, rd);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- 金色軌道上的彗星光點、背景星河 ----------
const COMET_VS = `
attribute float aA;
uniform float uHead, uSize, uLen;
varying float vA;
void main(){
  float d = mod(uHead - aA, 6.28318);
  vA = exp(-d*uLen);
  vec4 mv = modelViewMatrix*vec4(position, 1.0);
  gl_PointSize = uSize*(0.35 + 0.65*vA)/-mv.z;
  gl_Position = projectionMatrix*mv;
}`;
const COMET_FS = `
uniform vec3 uC;
uniform float uK;
varying float vA;
void main(){ vec2 p = gl_PointCoord*2.0 - 1.0; float d = length(p); if (d > 1.0) discard; float a = smoothstep(1.0, 0.0, d)*vA; gl_FragColor = vec4(uC*uK*a, a); }`;
const BAND_VS = `
attribute vec3 aC;
attribute float aS;
uniform float uT, uSize;
varying vec3 vC;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix*vec4(position, 1.0);
  vC = aC;
  vA = 0.45 + 0.55*(0.5 + 0.5*sin(uT*(0.6 + aS) + aS*30.0));
  gl_PointSize = uSize*aS/-mv.z;
  gl_Position = projectionMatrix*mv;
}`;
const BAND_FS = `
uniform float uK;
varying vec3 vC;
varying float vA;
void main(){ vec2 p = gl_PointCoord*2.0 - 1.0; float d = length(p); if (d > 1.0) discard; float a = pow(1.0 - d, 1.6)*vA*uK; gl_FragColor = vec4(vC*a, a); }`;
const ORB_FS = `
uniform vec3 uC;
uniform float uK, uT;
varying vec2 vUv;
void main(){ vec2 p = vUv*2.0 - 1.0; float d = length(p); float a = exp(-d*d*9.0)*0.9 + exp(-d*3.0)*0.25 + smoothstep(0.04, 0.0, abs(d - 0.55 - 0.05*sin(uT*2.0)))*0.5; gl_FragColor = vec4(uC*a*uK, 1.0); }`;

// 光澤（材質）
const GLOSS = [
  { k: 'silver', name: '液態銀', tint: '#D7DEEA', rim: '#A99BD3', iri: 0.12, rough: 0.0, pearl: 0, glit: 0, clear: 0 },
  { k: 'gold', name: '液態金', tint: '#F0CB86', rim: '#F4E8DC', iri: 0.05, rough: 0.02, pearl: 0, glit: 0, clear: 0 },
  { k: 'rose', name: '玫瑰金', tint: '#EDB7A4', rim: '#E7B8C8', iri: 0.1, rough: 0.02, pearl: 0, glit: 0, clear: 0 },
  // 鉑金：帶暖灰、表面較霧
  { k: 'platinum', name: '液態鉑金', tint: '#CFC9BF', rim: '#CBD5E5', iri: 0.02, rough: 0.24, pearl: 0.08, glit: 0, clear: 0 },
  { k: 'iris', name: '虹彩金屬', tint: '#C9D0E2', rim: '#A99BD3', iri: 1.0, rough: 0.0, pearl: 0, glit: 0, clear: 0 },
  { k: 'black', name: '黑色液態金屬', tint: '#3C414E', rim: '#365F9E', iri: 0.12, rough: 0.0, pearl: 0, glit: 0, clear: 0 },
  // 星塵：偏藍、閃點更密
  { k: 'stardust', name: '星塵流體', tint: '#9FB2DA', rim: '#84A5DF', iri: 0.22, rough: 0.06, pearl: 0, glit: 1, clear: 0 },
  { k: 'pearl', name: '珍珠流體', tint: '#F4E8DC', rim: '#DCC6E3', iri: 0.35, rough: 0.35, pearl: 0.62, glit: 0, clear: 0 },
  { k: 'blue', name: '藍色鏡面金屬', tint: '#8FB0E6', rim: '#365F9E', iri: 0.1, rough: 0.0, pearl: 0, glit: 0, clear: 0 },
  { k: 'clear', name: '透明銀河', tint: '#B9C9EA', rim: '#A99BD3', iri: 0.2, rough: 0.0, pearl: 0, glit: 0, clear: 1 }
];
// 形態：核心的輪廓、股數、扭轉，與液臂的走法一起變
const FORMS = { vortex: '單向螺旋', double: '雙重螺旋', crown: '流體花冠', ring: '環狀銀河', fall: '失重瀑布', multi: '多中心流體', mobius: '莫比烏斯環' };
//            股數  深度   輪廓  扭轉   鞍形  傾斜
const FORMP = {
  vortex: [3, 0.3, 0, 2.6, 0, 0], double: [2, 0.55, 0, 3.4, 0, 0], crown: [5, 0.16, 1, 0, 0, 0], ring: [3, 0.18, 2, 6.5, 0, 0.32],
  fall: [3, 0.26, 3, -2.2, 0, 0], multi: [3, 0.86, 0, 0.9, 0, 0], mobius: [1, 0.12, 2, 2.0, 1, 0.2]
};
const GROUPS = [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
// 加法發光：只加顏色、不動畫布的 alpha（畫布是透明的，疊在 CSS 背景上；用一般的加法混合會把背景蓋黑）
const GLOW = { transparent: true, depthWrite: false, blending: 5, blendEquation: 100, blendSrc: 201, blendDst: 201, blendSrcAlpha: 200, blendDstAlpha: 201 };
const POOL_Y = -1.55;
const NDROP = 56;

export function buildGalaxy(K) {
  const { T, r, scene, cam, world, items, vals, defs, state, cb, opts, REDUCE, C, rng, dustGeo, DUST } = K;
  const prefs = (opts && opts.prefs) || {};
  const say = (m) => window.dispatchEvent(new CustomEvent('ig3d-say', { detail: m }));
  const L = K.lights;
  while (state.pulse.length < 24) state.pulse.push(0);
  L.key.intensity = 1.4; L.key.position.set(2, 4, 5); L.rim.intensity = 0.8; L.amb.intensity = 0.15;

  // ---------- 共用 uniform ----------
  const U = {
    uTime: { value: 0 }, uAmp: { value: 0.04 }, uAnger: { value: 0 }, uInsp: { value: 0 }, uMemS: { value: 1.32 },
    uImp: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, -1)) },
    uPullA: { value: new T.Vector3(0, 99, 0) }, uPullV: { value: new T.Vector3() }, uGrav: { value: new T.Vector3(0, -1, 0) },
    uStretch: { value: 0 }, uDroop: { value: 0.1 }, uSpin: { value: 0 },
    uCore: { value: new T.Vector4(0.42, 0.95, 0, 0) }, uCore2: { value: new T.Vector4(0.3, 3, 0, 0) },
    uForm: { value: new T.Vector4(3, 0.3, 0, 2.6) }, uForm2: { value: new T.Vector4(0, 0, 0, 0) },
    uWarm: { value: C('#F4E8DC') }, uCool: { value: C('#84A5DF') }, uRim: { value: C('#A99BD3') },
    uDeep: { value: C('#090F1D') }, uBlue: { value: C('#365F9E') }, uSkyT: { value: C('#CBD5E5') },
    uRough: { value: 0 }, uDay: { value: 0 }, uWarmK: { value: 0.5 },
    uTint: { value: C('#D7DEEA') }, uIri: { value: 0.16 }, uPearl: { value: 0 }, uGlit: { value: 0 }, uClear: { value: 0 }
  };
  function fluidMat(kind, glow) {
    return new T.ShaderMaterial({
      defines: { KIND: kind },
      uniforms: Object.assign({}, U, { uGlow: { value: C(glow || '#000000') }, uPulse: { value: 0 }, uFade: { value: 1 }, uGlowK: { value: 0.15 }, uLift: { value: new T.Vector3() } }),
      vertexShader: FLUID_VS, fragmentShader: FLUID_FS
    });
  }

  // ---------- 流體核心＋外部液膜 ----------
  const core = new T.Mesh(new T.SphereGeometry(1, 64, 52), fluidMat(0, '#84A5DF'));
  core.userData.idx = -1; core.frustumCulled = false; world.add(core);
  const memMat = new T.ShaderMaterial({
    defines: { KIND: 3 }, uniforms: Object.assign({}, U, { uMem: { value: 0.5 }, uLift: { value: new T.Vector3() } }), vertexShader: FLUID_VS, fragmentShader: MEM_FS, ...GLOW
  });
  const membrane = new T.Mesh(new T.SphereGeometry(1, 40, 30), memMat); membrane.frustumCulled = false; membrane.renderOrder = 2; world.add(membrane);

  // ---------- 21 顆液珠（五道螺旋臂） ----------
  const arms = [];
  for (let i = 0; i < 21; i++) {
    const mat = fluidMat(1, defs[i] ? defs[i].c : '#ffffff');
    const mesh = new T.Mesh(new T.BufferGeometry(), mat); mesh.userData.idx = i; mesh.frustumCulled = false; world.add(mesh);
    arms.push(mesh);
    items.push({ idx: i, obj: mesh, mesh, mats: [mat], bead: new T.Vector3(), tip: null });
    const ai = GROUPS.findIndex(g => g.includes(i)); mat.uniforms.uLift.value.set(0, (ai - 2) * 0.32, 0);
  }

  // ---------- 金色軌道（三軸） ----------
  const goldMat = new T.MeshStandardMaterial({ color: C('#E8CB92'), metalness: 0.85, roughness: 0.3, emissive: C('#C9A266'), emissiveIntensity: 0.7, envMapIntensity: 1.4 });
  const ORB = [
    { R: 1.38, rot: [1.42, 0.0, 0.16], y: 0.62, sp: 0.22 },
    { R: 1.78, rot: [1.63, 0.12, -0.1], y: -0.08, sp: -0.16 },
    { R: 2.08, rot: [1.5, -0.1, 0.22], y: -0.62, sp: 0.12 }
  ];
  const orbits = ORB.map((o, k) => {
    const g = new T.Group(); g.rotation.set(o.rot[0], o.rot[1], o.rot[2]); g.position.y = o.y; world.add(g);
    const ring = new T.Mesh(new T.TorusGeometry(o.R, 0.006, 6, 192), goldMat.clone()); g.add(ring);
    const proxy = new T.Mesh(new T.TorusGeometry(o.R, 0.075, 6, 64), new T.MeshBasicMaterial({ visible: false })); proxy.userData.idx = 21 + k; g.add(proxy);
    // 彗星：點夠密、彼此重疊，看起來是一道連續漸細的光帶，不是一串珠子
    const n = 420, P = new Float32Array(n * 3), A = new Float32Array(n);
    for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2; P.set([Math.cos(a) * o.R, Math.sin(a) * o.R, 0], j * 3); A[j] = a; }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(P, 3)); pg.setAttribute('aA', new T.BufferAttribute(A, 1));
    const cm = new T.ShaderMaterial({ uniforms: { uHead: { value: k * 2.1 }, uSize: { value: 46 * r.getPixelRatio() }, uLen: { value: 2.2 }, uC: { value: C('#F4E8DC') }, uK: { value: 0.55 } }, vertexShader: COMET_VS, fragmentShader: COMET_FS, ...GLOW });
    const comet = new T.Points(pg, cm); g.add(comet);
    items.push({ idx: 21 + k, obj: g, mesh: proxy, mats: [ring.material], ring, comet, R: o.R, sp: o.sp, head: k * 2.1, spin: 0 });
    return { g, ring, comet, proxy, o };
  });

  // ---------- 懸浮液滴（InstancedMesh） ----------
  const dropMat = fluidMat(2, '#84A5DF');
  const drops = new T.InstancedMesh(new T.IcosahedronGeometry(1, 3), dropMat, NDROP);
  drops.frustumCulled = false; scene.add(drops);
  const dr = rng(2024);
  const D = [];
  for (let j = 0; j < NDROP; j++) {
    D.push({ pos: new T.Vector3((dr() - .5) * 3, dr() * 2 - 1, (dr() - .5) * 3), vel: new T.Vector3(), R: 1.0 + dr() * 1.05, th: dr() * Math.PI * 2, h: -0.95 + dr() * 2.3, w: (0.12 + dr() * 0.22) * (dr() > 0.25 ? 1 : -1), s: 0.014 + Math.pow(dr(), 2.2) * 0.04, seat: POOL_Y + 0.16 + dr() * 0.3, relax: 0, wob: dr() * 6 });
  }
  const gc = new T.Vector3(0, 0.15, 0), gcT = gc.clone();
  const orb = new T.Mesh(new T.PlaneGeometry(0.7, 0.7), new T.ShaderMaterial({ uniforms: { uC: { value: C('#F4E8DC') }, uK: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: ORB_FS, ...GLOW }));
  orb.renderOrder = 3; scene.add(orb);

  // ---------- 鏡面水池 ----------
  // 倒影：0.4 倍解析度、隔一格更新（四點柔化補回邊緣），鏡射相機看不到背景星河與星塵
  const rt = new T.WebGLRenderTarget(256, 256, { type: T.UnsignedByteType, samples: REDUCE ? 0 : 4 });
  rt.texture.generateMipmaps = false; rt.texture.minFilter = T.LinearFilter; rt.texture.magFilter = T.LinearFilter;
  const texM = new T.Matrix4();
  const poolGeo = new T.PlaneGeometry(26, 26, 1, 1); poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new T.ShaderMaterial({
    uniforms: { tRef: { value: rt.texture }, uTexel: { value: new T.Vector2(1 / 256, 1 / 256) }, uTexM: { value: texM }, uT: { value: 0 }, uDay: U.uDay, uRefl: { value: 1 }, uRip: { value: [0, 1, 2, 3, 4, 5].map(() => new T.Vector4(0, 0, -99, 0)) }, uDeep: U.uDeep, uBlue: U.uBlue, uWarm: U.uWarm, uLite: { value: C('#84A5DF') } },
    vertexShader: POOL_VS, fragmentShader: POOL_FS, transparent: true, depthWrite: false
  });
  const pool = new T.Mesh(poolGeo, poolMat); pool.position.y = POOL_Y; pool.renderOrder = -1; scene.add(pool);
  const vcam = new T.PerspectiveCamera();
  let ripN = 0;
  function ripple(x, z, k) { const v = poolMat.uniforms.uRip.value[ripN++ % 6]; v.set(x, z, poolMat.uniforms.uT.value, k == null ? 1 : k); }

  // ---------- 背景：星河帶＋星塵 ----------
  const bandN = REDUCE ? 700 : 1300, bP = new Float32Array(bandN * 3), bC = new Float32Array(bandN * 3), bS = new Float32Array(bandN);
  const br = rng(77), bandCols = ['#84A5DF', '#CBD5E5', '#F4E8DC', '#A99BD3', '#365F9E'].map(C);
  // 一條斜斜橫過背後天空的銀河帶（在雕塑後方很遠的地方，水池裡也看得到倒影）
  const bdir = new T.Vector3(1, -0.34, 0).normalize(), bperp = new T.Vector3(0.34, 1, 0).normalize();
  for (let j = 0; j < bandN; j++) {
    const t = (br() - 0.5) * 40, g = (br() + br() + br() - 1.5) * (1.1 + 0.7 * Math.sin(t * 0.21 + 1.0));
    const v = bdir.clone().multiplyScalar(t).addScaledVector(bperp, g).add(new T.Vector3(0, 3.2, -11 - br() * 8));
    bP.set([v.x, v.y, v.z], j * 3);
    const c = bandCols[Math.floor(br() * bandCols.length)]; bC.set([c.r, c.g, c.b], j * 3); bS[j] = 0.5 + Math.pow(br(), 3) * 2.6 * (1 - Math.min(1, Math.abs(g) / 3));
  }
  const bandG = new T.BufferGeometry(); bandG.setAttribute('position', new T.BufferAttribute(bP, 3)); bandG.setAttribute('aC', new T.BufferAttribute(bC, 3)); bandG.setAttribute('aS', new T.BufferAttribute(bS, 1));
  const band = new T.Points(bandG, new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uSize: { value: 22 * r.getPixelRatio() }, uK: { value: 0.6 } }, vertexShader: BAND_VS, fragmentShader: BAND_FS, ...GLOW }));
  band.renderOrder = -2; scene.add(band);
  const dust = new T.Points(dustGeo(240, 2.4, 6.2, 31), new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uSize: { value: 22 * r.getPixelRatio() }, uSpeed: { value: 1 }, uC: { value: C('#CBD5E5') } }, ...DUST, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  scene.add(dust);
  // 第 2 圖層：只有主相機看得到（鏡射相機省掉這些點粒子）
  band.layers.set(2); dust.layers.set(2); orbits.forEach(o => { o.comet.layers.set(2); o.ring.layers.set(2); }); drops.layers.set(2); membrane.layers.set(2); cam.layers.enable(2);

  // ---------- 相機 ----------
  const TY = -0.28;
  cam.fov = 34; cam.position.set(0, 0.9, 8.9); cam.lookAt(0, TY, 0); cam.updateProjectionMatrix();
  state.rx = 0.1; state.ry = 0.35;
  let camD = 8.9;

  // ---------- 依數值算形狀 ----------
  const REFL = { soft: ['柔光', 0.6, 0.12], mirror: ['鏡面', 1, 0], vivid: ['強反射', 1.35, 0] };
  const G = { form: FORMS[prefs.form] ? prefs.form : 'vortex', mat: GLOSS.some(g => g.k === prefs.mat) ? prefs.mat : 'silver', refl: REFL[prefs.refl] ? prefs.refl : 'mirror', fmode: false, gmode: false, slow: false, hold: false, stretchT: 0, timeK: 1, flow: 1, P: null, fitD: 8.9, ext: 2.2, top: 1.3, rtScale: 0.45, rtEvery: 2, fc: 0 };
  const tipLocal = [0, 1, 2, 3, 4].map(() => new T.Vector3()), tipDir = [0, 1, 2, 3, 4].map(() => new T.Vector3(0, 1, 0));
  const V3 = (x, y, z) => new T.Vector3(x, y, z);

  // 一道臂的中心線：沿弧長 s 積分出螺旋（φ 角、ρ 半徑、y 高度）
  function armPath(a, Ltot, P) {
    const ds = 0.02, n = Math.ceil(Ltot / ds) + 2, pts = [];
    const jr = rng(a * 131 + 7);
    const jit = (1 - P.stab);
    let phi = a / 5 * Math.PI * 2 + (jr() - 0.5) * jit * 0.9, rho = 0.16, y = 0;
    const f = G.form, FP = FORMP[f];
    const dirA = f === 'double' ? (a % 2 ? -1 : 1) : 1;
    const flat = f === 'ring' || f === 'mobius';
    // 液臂從核心的哪個高度長出來（沿著螺旋柱一層層往上）
    const ys = f === 'crown' ? [0.4, 0.5, 0.36, 0.56, 0.46][a] : f === 'fall' ? [0.66, 0.5, 0.74, 0.58, 0.62][a] : flat ? [0.02, -0.06, 0.08, -0.02, 0.04][a] : f === 'multi' ? [-0.3, 0.2, -0.1, 0.42, 0.06][a] : [-0.56, 0.24, -0.2, 0.62, 0.02][a];
    y = ys * P.hk + (jr() - 0.5) * jit * 0.3;
    const rise0 = f === 'vortex' ? [0.4, 0.2, 0.34, 0.16, 0.3][a] : f === 'double' ? [0.42, -0.16, 0.36, -0.2, 0.38][a] : f === 'multi' ? 0.12 : 0;
    // 半徑柔性上限：高數值時液臂也不會伸出畫面
    const RMAX = flat ? 2.0 : 1.75;
    let rawR = rho;
    for (let k = 0; k < n; k++) {
      const s = k * ds, u = s / Math.max(Ltot, 0.01);
      const curl = P.refl * smoothstep(0.55, 1.0, u);
      let dRho, dPhi, dY;
      if (f === 'crown') { dRho = 0.62 * P.spread; dPhi = 0.22 / (rho + 0.2); dY = 0.95 - 0.95 * s * (1.1 - 0.3 * P.conf); }
      else if (flat) { dRho = 0.72 * P.spread; dPhi = 1.15 / (rho + 0.15); dY = f === 'mobius' ? 0.5 * Math.cos(phi) * Math.min(1, rho) : 0.04 * Math.sin(phi * 2 + a); }
      else if (f === 'fall') { dRho = 0.62 * P.spread; dPhi = 0.7 / (rho + 0.2); dY = -0.66 + 0.16 * s; }
      else if (f === 'multi') { dRho = 0.8 * P.spread; dPhi = 0.55 / (rho + 0.3); dY = rise0 + 0.18 * P.conf; }
      else { dRho = 0.9 * P.spread; dPhi = 1.05 / (rho + 0.32); dY = rise0 + 0.22 * P.conf; }
      dRho -= curl * 0.95; dPhi *= 1 + curl * 1.6;
      rawR = Math.max(0.12, rawR + dRho * ds);
      rho = RMAX * (1 - Math.exp(-rawR / RMAX));
      phi += dirA * dPhi * ds * (1 + 0.25 * FP[3] / 3);
      y += dY * ds * P.hk;
      y = Math.max(-1.2, Math.min(1.45, y));
      const wv = P.weave * 0.2 * Math.sin(phi * 2 + a * 1.7) * Math.min(1, s * 2);
      let x = Math.cos(phi) * rho, z = Math.sin(phi) * rho, yy = y + wv;
      if (flat) { const p = V3(x, yy, z).applyEuler(new T.Euler(FP[5], 0, 0.12)); x = p.x; yy = p.y; z = p.z; }
      pts.push(V3(x, yy, z));
    }
    return { pts, ds };
  }
  function smoothstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  // 沿中心線長出管子：半徑依各液珠的數值鼓起
  function buildArm(a, P, v) {
    const ids = GROUPS[a];
    const segs = ids.map(i => { const x = (v[i] || 0) / 100; return { i, x, l: (0.3 + 0.38 * x) * P.lenK }; });
    // 總長上限：數值都很高時等比縮短，作品留在舞台內
    const LMAX = 2.75, Lraw = segs.reduce((s, q) => s + q.l, 0);
    if (Lraw > LMAX) segs.forEach(q => { q.l *= LMAX / Lraw; });
    const Ltot = segs.reduce((s, q) => s + q.l, 0) + 0.12;
    const { pts, ds } = armPath(a, Ltot, P);
    const at = (s) => { const f = Math.max(0, Math.min(pts.length - 1.001, s / ds)), k = Math.floor(f), t = f - k; return pts[k].clone().lerp(pts[k + 1], t); };
    const tanAt = (s) => at(Math.min(Ltot, s + 0.01)).sub(at(Math.max(0, s - 0.01))).normalize();
    let s0 = 0.12;
    // 粗細：根部粗、平滑地融進核心，尖端細；每一項在自己那一段鼓起成一顆液珠，交界處微微頸縮
    const rootR = 0.1 + 0.05 * P.trust;
    const centers = [], bounds = []; { let acc = 0.12; segs.forEach((q, k) => { centers.push(acc + q.l * 0.5); acc += q.l; if (k < segs.length - 1) bounds.push(acc); }); }
    const vAt = (s) => {
      if (s <= centers[0]) return segs[0].x;
      for (let k = 0; k < centers.length - 1; k++) if (s <= centers[k + 1]) { const t = (s - centers[k]) / (centers[k + 1] - centers[k]); return segs[k].x + (segs[k + 1].x - segs[k].x) * t * t * (3 - 2 * t); }
      return segs[segs.length - 1].x;
    };
    const radius = (s) => {
      const u = s / Ltot;
      let rad = (rootR * Math.pow(1 - u, 0.8) + 0.012) * (0.5 + 0.85 * vAt(s)) * P.full;
      rad *= 1 + 0.85 * Math.exp(-s / 0.14);
      for (const b of bounds) rad *= 1 - 0.24 * Math.exp(-Math.pow((s - b) / 0.032, 2));
      const cap = 0.08;
      if (s > Ltot - cap) rad *= Math.sqrt(Math.max(0, 1 - Math.pow((s - (Ltot - cap)) / cap, 2)));
      return Math.max(0, rad);
    };
    // 標架：法向量朝外、副法向量大致朝上，截面是扁的液帶，沿長度微微扭轉（焦慮＝曲面扭轉）
    const M = 14, WA = 1.0, WB = 1.18;
    const frames = [];
    const steps = Math.ceil(Ltot / 0.025);
    for (let k = 0; k <= steps; k++) {
      const s = k / steps * Ltot, tg = tanAt(s), p = at(s);
      const out = V3(p.x, 0, p.z); if (out.lengthSq() < 1e-6) out.set(1, 0, 0); out.normalize();
      const n0 = out.sub(tg.clone().multiplyScalar(tg.dot(out))); if (n0.lengthSq() < 1e-6) n0.set(0, 1, 0); n0.normalize();
      const b0 = tg.clone().cross(n0).normalize();
      const tw = s * (0.5 + 2.0 * P.twist) + a * 0.7;
      const n = n0.clone().multiplyScalar(Math.cos(tw)).add(b0.clone().multiplyScalar(Math.sin(tw)));
      const b = tg.clone().cross(n).normalize();
      frames.push({ s, p, t: tg, n, b });
    }
    const frameAt = (s) => frames[Math.max(0, Math.min(frames.length - 1, Math.round(s / Ltot * steps)))];
    // 每一項一個 mesh（共用同一條標架與粗細，接縫無縫）
    segs.forEach((q, k) => {
      const a0 = k === 0 ? 0 : s0, a1 = k === segs.length - 1 ? Ltot : s0 + q.l;
      const n = Math.max(6, Math.ceil((a1 - a0) / 0.028));
      const pos = [], nor = [], tan = [], tt = [], rr = [], idx = [];
      const c = new T.Vector3(), rd = new T.Vector3(), en = new T.Vector3(), nn = new T.Vector3(), tg = new T.Vector3();
      for (let j = 0; j <= n; j++) {
        const s = a0 + (a1 - a0) * j / n, F = frameAt(s), rad = radius(s);
        const dRds = (radius(Math.min(Ltot, s + 0.01)) - radius(Math.max(0, s - 0.01))) / 0.02;
        c.copy(at(s));
        for (let m = 0; m <= M; m++) {
          const th = m / M * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
          rd.copy(F.n).multiplyScalar(cs * WA).addScaledVector(F.b, sn * WB);
          en.copy(F.n).multiplyScalar(cs / WA).addScaledVector(F.b, sn / WB).normalize();
          nn.copy(en).addScaledVector(F.t, -dRds).normalize();
          tg.copy(F.t).addScaledVector(rd, dRds).normalize();
          pos.push(c.x + rd.x * rad, c.y + rd.y * rad, c.z + rd.z * rad); nor.push(nn.x, nn.y, nn.z); tan.push(tg.x, tg.y, tg.z); tt.push(s / Ltot); rr.push(rad);
        }
      }
      for (let j = 0; j < n; j++) for (let m = 0; m < M; m++) { const A = j * (M + 1) + m, B = A + M + 1; idx.push(A, A + 1, B, B, A + 1, B + 1); }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('aTan', new T.Float32BufferAttribute(tan, 3)); geo.setAttribute('aT', new T.Float32BufferAttribute(tt, 1)); geo.setAttribute('aR', new T.Float32BufferAttribute(rr, 1)); geo.setIndex(idx);
      geo.computeBoundingSphere();
      const mesh = arms[q.i]; mesh.geometry.dispose(); mesh.geometry = geo;
      const it = items[q.i];
      it.bead.copy(at(s0 + q.l * 0.5)); it.beadT = (s0 + q.l * 0.5) / Ltot; it.beadR = radius(s0 + q.l * 0.5);
      // 命中用的中心線取樣（細的液段也點得到）
      it.samp = [0.1, 0.3, 0.5, 0.7, 0.9].map(f => at(a0 + (a1 - a0) * f));
      s0 += q.l;
    });
    tipLocal[a].copy(at(Ltot)); tipDir[a].copy(tanAt(Ltot - 0.02));
    let rm = 0, ym = -9; pts.forEach(p => { rm = Math.max(rm, Math.hypot(p.x, p.z)); ym = Math.max(ym, p.y); });
    return { rm, ym };
  }

  function applyGloss() {
    const g = GLOSS.find(x => x.k === G.mat) || GLOSS[0];
    const A = K.ax();
    const tint = C(g.tint);
    tint.multiply(C('#E4ECFF').lerp(C('#FFF0DC'), A.val));
    const RF = REFL[G.refl] || REFL.mirror;
    tint.multiplyScalar(RF[1]);
    U.uTint.value.copy(tint); U.uRim.value.copy(C(g.rim)); U.uIri.value = g.iri; U.uPearl.value = g.pearl; U.uGlit.value = g.glit; U.uClear.value = g.clear;
    poolMat.uniforms.uRefl.value = 0.55 + 0.45 * RF[1];
    U.uRough.value = Math.min(0.7, g.rough + RF[2] + G.P.sleepy * 0.38);
    U.uWarmK.value = A.val;
    U.uWarm.value.copy(C('#E9EEF8').lerp(C('#F7DFB8'), A.val));
    U.uCool.value.copy(C('#84A5DF').lerp(C('#A9B8DC'), A.val * 0.5));
    return g.name;
  }

  function layout(v, A) {
    const x = (i) => (v[i] || 0) / 100;
    const P = {
      stab: A.stab, spread: (0.85 + 0.38 * x(0)) * (1 - 0.32 * x(15)), conf: x(10), refl: x(14), weave: x(6) + (G.form === 'double' ? 0.25 : 0),
      trust: x(7), twist: x(11), full: 0.85 + 0.3 * x(20), lenK: (0.82 + 0.42 * x(13)) * (1 - 0.16 * x(12)), hk: (1 - 0.24 * x(12)) * (0.9 + 0.25 * x(10)), sleepy: x(19)
    };
    G.P = P;
    let rm = 0, ym = -9;
    for (let a = 0; a < 5; a++) { const e = buildArm(a, P, v); rm = Math.max(rm, e.rm); ym = Math.max(ym, e.ym); }
    // 核心：喜悅擴張、自信升高、壓力壓縮、熟悉度層次、焦慮扭轉；形態決定輪廓與股數
    const FP = FORMP[G.form] || FORMP.vortex;
    U.uCore.value.set(0.3 + 0.12 * x(0) + 0.05 * x(20), (0.86 + 0.3 * x(10)) * (1 - 0.16 * x(12)), x(12), x(11));
    U.uCore2.value.set(x(8), 3 + Math.round(x(8) * 3), 0, x(15));
    U.uForm.value.set(FP[0], FP[1] * (0.85 + 0.3 * (1 - A.stab)), FP[2], FP[3]);
    U.uForm2.value.set(FP[4], FP[5], 0, 0);
    const cr = U.uCore.value.x, ch = U.uCore.value.y;
    if (FP[2] === 2) { coreHit.scale.set(cr * 2.0, ch * 0.3, cr * 2.0); coreHit.rotation.set(FP[5], 0, 0); coreHit.position.y = 0; }
    else if (FP[2] === 1) { coreHit.scale.set(cr * 1.2, ch * 0.9, cr * 1.2); coreHit.rotation.set(0, 0, 0); coreHit.position.y = -0.1 * ch; }
    else { coreHit.scale.set(cr * 0.95, ch * 1.1, cr * 0.95); coreHit.rotation.set(0, 0, 0); coreHit.position.y = 0.1 * ch * (FP[2] === 3 ? -1 : 1); }
    // 依整體包圍範圍調整相機距離：作品一定留在舞台內、低於標題區
    G.rm = rm; G.ym = Math.max(1.25 * ch + 0.1, ym + 0.12);
    // 表面：平靜平滑、憤怒局部波動、創作靈感新生曲面、穩定度規律
    U.uAmp.value = (0.03 + 0.05 * (1 - A.stab) + 0.02 * x(2)) * (1 - 0.55 * x(4));
    U.uAnger.value = x(2); U.uInsp.value = x(16);
    // 外部液膜＝安全感
    memMat.uniforms.uMem.value = 0.15 + 0.85 * x(9); U.uMemS.value = 1.28 + 0.12 * x(9);
    // 垂落：疲倦（＋悲傷）
    U.uDroop.value = 0.06 + 0.34 * x(17) + 0.12 * x(1);
    // 流速：喚醒度、疲倦下降、活力加速
    G.flow = (0.35 + 1.2 * A.aro) * (1 - 0.45 * x(17)) * (1 + 0.55 * x(18));
    // 液滴：分享意願散開、驚訝分離、悲傷沉降、滿足感飽滿
    G.dropN = Math.round(8 + 28 * x(5));
    G.sep = 1 + 0.45 * x(3) + 0.25 * x(5);
    G.sink = x(1); G.full = 0.7 + 0.65 * x(20);
    drops.count = 5 + G.dropN;
    // 三條軌道＝三軸
    [21, 22, 23].forEach((i, k) => {
      const it = items[i], val = x(i);
      it.ring.geometry.dispose(); it.ring.geometry = new T.TorusGeometry(it.R, 0.0042 + 0.0075 * val, 6, 192);
      it.ring.material.emissiveIntensity = 0.45 + 0.8 * val;
      it.comet.material.uniforms.uK.value = 0.5 + val;
      it.comet.material.uniforms.uLen.value = 3.2 - 1.6 * val;
    });
    dust.material.uniforms.uC.value.copy(C('#CBD5E5').lerp(C('#F4E8DC'), A.val * 0.6));
    applyGloss();
  }

  // ---------- 互動 ----------
  const plane = new T.Plane(), hitP = new T.Vector3(), tmp = new T.Vector3(), tmp2 = new T.Vector3();
  const poolPlane = new T.Plane(new T.Vector3(0, 1, 0), -POOL_Y);
  const inv = new T.Matrix4();
  function toLocal(p) { world.updateMatrixWorld(); return world.worldToLocal(p.clone()); }
  function impact(pLocal) { const arr = U.uImp.value; let k = 0; for (let j = 1; j < 4; j++) if (arr[j].w < 0 || arr[j].w > arr[k].w) k = j; arr[k].set(pLocal.x, pLocal.y, pLocal.z, 0); }
  const coreHit = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshBasicMaterial({ visible: false })); coreHit.userData.idx = -1; world.add(coreHit);
  const fluidList = () => [coreHit, ...arms];
  let pullV = new T.Vector3(), pullVel = new T.Vector3(), pulling = null;

  function down(d, e) {
    if (G.gmode) { d.grab = 'grav'; return; }
    if (G.fmode) {
      const ray = K.rayAt(e.clientX, e.clientY);
      const h = ray.intersectObjects(fluidList(), false)[0];
      if (h) {
        d.grab = 'pull';
        const loc = toLocal(h.point);
        U.uPullA.value.copy(loc);
        plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(tmp).negate(), h.point);
        pulling = { start: h.point.clone() };
        pullV.set(0, 0, 0); pullVel.set(0, 0, 0);
      }
    }
  }
  function drag(d, dx, dy, e) {
    if (d.grab === 'grav') {
      const k = 2 * camD * Math.tan(cam.fov * Math.PI / 360) / (r.domElement.clientHeight || 470);
      const right = tmp.set(1, 0, 0).applyQuaternion(cam.quaternion), upv = tmp2.set(0, 1, 0).applyQuaternion(cam.quaternion);
      gcT.addScaledVector(right, dx * k).addScaledVector(upv, -dy * k);
      gcT.y = Math.max(POOL_Y + 0.45, Math.min(1.6, gcT.y));
      const hl = Math.hypot(gcT.x, gcT.z); if (hl > 1.7) { gcT.x *= 1.7 / hl; gcT.z *= 1.7 / hl; }
      return true;
    }
    if (d.grab === 'pull' && pulling) {
      const ray = K.rayAt(e.clientX, e.clientY);
      if (ray.ray.intersectPlane(plane, hitP)) {
        const wv = hitP.clone().sub(pulling.start);
        if (wv.length() > 1.5) wv.setLength(1.5);
        world.updateMatrixWorld(); inv.copy(world.matrixWorld).invert();
        const lv = wv.transformDirection(inv).multiplyScalar(wv.length());
        pullV.copy(lv);
      }
      return true;
    }
    return false;
  }
  function up(d) {
    if (d.grab === 'pull') { pulling = null; pullVel.set(0, 0, 0); }
    if (G.hold) { G.hold = false; }
  }
  function tap(e, i) {
    const ray = K.rayAt(e.clientX, e.clientY);
    // 先看有沒有直接點到液臂（液臂優先，液滴不會擋住液臂）
    const h0 = ray.intersectObjects(arms, false)[0];
    if (h0) { impact(toLocal(h0.point)); const ix = h0.object.userData.idx; state.pulse[ix] = 1; cb.pick && cb.pick(ix); return; }
    // 液滴：向外漂移後緩慢回歸
    let best = -1, bd = 1e9;
    for (let j = 0; j < drops.count; j++) {
      const q = D[j], rad = Math.max(0.12, q.s * G.full * 2.6);
      const dd = ray.ray.distanceSqToPoint(q.pos);
      if (dd < rad * rad) { const dz = q.pos.distanceTo(ray.ray.origin); if (dz < bd) { bd = dz; best = j; } }
    }
    // 液臂尖端的液滴（前 5 顆）點了也打開那一段
    if (best >= 0 && best < 5) { const nb0 = nearest(e.clientX, e.clientY, 40); if (nb0 >= 0) { state.pulse[nb0] = 1; cb.pick && cb.pick(nb0); return; } }
    if (best >= 0) {
      const q = D[best]; const out = q.pos.clone().sub(gc); out.y *= 0.4; out.normalize();
      q.vel.addScaledVector(out, 2.6).add(V3(0, 0.6, 0)); q.relax = 2.8;
      return;
    }
    const h = ray.intersectObjects(fluidList(), false)[0];
    if (h) {
      impact(toLocal(h.point));
      let idx = h.object.userData.idx;
      // 點到核心：打開最近的那一段液流（核心本身起漣漪）
      if (idx < 0) idx = nearest(e.clientX, e.clientY, 72);
      if (idx >= 0) { state.pulse[idx] = 1; cb.pick && cb.pick(idx); }
      return;
    }
    if (i >= 21) { state.pulse[i] = 1; cb.pick && cb.pick(i); return; }
    // 細的液段：螢幕上 28px 內最近的一段也算點到
    const nb = nearest(e.clientX, e.clientY, 28);
    if (nb >= 0) { state.pulse[nb] = 1; cb.pick && cb.pick(nb); return; }
    if (state.iso >= 0) { state.iso = -1; cb.iso && cb.iso(-1); }
    if (ray.ray.intersectPlane(poolPlane, hitP) && Math.hypot(hitP.x, hitP.z) < 9) { ripple(hitP.x, hitP.z, 1); return; }
  }
  // 螢幕座標上找最近的液段（沿中心線取樣，含延展的變形）
  const scr = new T.Vector3();
  function deform(p, i, out) {
    out.copy(p); const rr = Math.hypot(out.x, out.z), sv = U.uStretch.value;
    const st = 1 + sv * 0.95 * smoothstep(0.12, 1.3, rr); out.x *= st; out.z *= st;
    out.y += (items[i] ? items[i].mats[0].uniforms.uLift.value.y : 0) * sv * smoothstep(0.1, 0.6, rr);
    return out;
  }
  function nearest(cx, cy, maxPx) {
    const rect = r.domElement.getBoundingClientRect(); world.updateMatrixWorld();
    const cat = window.IGX && window.IGX.S && window.IGX.S.cat;
    let best = -1, bd = maxPx * maxPx;
    for (let i = 0; i < 21; i++) {
      const it = items[i]; if (!it.samp) continue;
      const bonus = cat && defs[i] && defs[i].g === cat ? 0.7 : 1;
      for (const s of it.samp) {
        deform(s, i, scr).applyMatrix4(world.matrixWorld).project(cam);
        if (scr.z > 1) continue;
        const dx = rect.left + (scr.x * 0.5 + 0.5) * rect.width - cx, dy = rect.top + (-scr.y * 0.5 + 0.5) * rect.height - cy, dd = (dx * dx + dy * dy) * bonus;
        if (dd < bd) { bd = dd; best = i; }
      }
    }
    return best;
  }
  function long(i, d) {
    if (d.grab) return;
    if (i < 0 || i >= 21) { const j = nearest(d.x0, d.y0, 28); if (j >= 0) i = j; }
    if (i >= 0) { state.iso = state.iso === i ? -1 : i; cb.iso && cb.iso(state.iso); return; }
    G.hold = true; say('慢動作：放開就恢復');
  }
  function pinch(k) {
    G.stretchT = Math.max(0, Math.min(1, G.stretchT + (k - 1) * 1.8));
    if (G.stretchT > 0.5 && state.mode === 'whole') K.setMode('explode');
    else if (G.stretchT < 0.3 && state.mode === 'explode') K.setMode('whole');
    return true;
  }

  // 陀螺儀：iOS 要先要求授權；拒絕或不支援就不用
  let gyro = false, beta0 = null;
  const tilt = new T.Vector2();
  function onOri(e) {
    if (e.beta == null || e.gamma == null) return;
    if (beta0 == null) beta0 = e.beta;
    tilt.set(Math.max(-1, Math.min(1, e.gamma / 40)), Math.max(-1, Math.min(1, (e.beta - beta0) / 40)));
  }
  function requestGyro() {
    const DOE = window.DeviceOrientationEvent;
    const on = () => { if (!gyro) { window.addEventListener('deviceorientation', onOri); gyro = true; } };
    if (!DOE) { say('拖曳畫面可以移動引力中心'); return; }
    if (typeof DOE.requestPermission === 'function') {
      try {
        DOE.requestPermission().then((p) => { if (p === 'granted') { on(); say('傾斜手機，液滴會跟著虛擬重力流動'); } else say('沒有開啟感測器；拖曳畫面可以移動引力中心'); }).catch(() => say('沒有開啟感測器；拖曳畫面可以移動引力中心'));
      } catch (er) { say('拖曳畫面可以移動引力中心'); }
    } else { on(); say('拖曳畫面移動引力中心；支援的裝置也可以傾斜手機'); }
  }

  // ---------- 每一格 ----------
  let lastRy = state.ry, spinV = 0;
  const q0 = new T.Quaternion(), s0 = new T.Vector3(), m0 = new T.Matrix4(), yAxis = new T.Vector3(0, 1, 0);
  const gOff = new T.Vector3();
  function frame(t, dt, A, speed, dragging) {
    const vv = vals();
    const freeze = state.freeze ? 0 : 1;
    G.timeK += (((G.hold || G.slow) ? 0.16 : 1) - G.timeK) * 0.08;
    const tk = G.timeK * freeze * (REDUCE ? 0.35 : 1);
    const fdt = dt * tk;
    U.uTime.value += fdt * G.flow;
    poolMat.uniforms.uT.value += dt * (REDUCE ? 0.4 : 1) * (0.4 + 0.6 * G.timeK);
    U.uImp.value.forEach(p => { if (p.w >= 0) p.w += dt * Math.max(0.25, G.timeK); });
    // 慣性：轉得快，流體外緣會落後
    const dry = (state.ry - lastRy) / Math.max(dt, 1e-3); lastRy = state.ry;
    spinV += (dry - spinV) * 0.12;
    U.uSpin.value = Math.max(-2.5, Math.min(2.5, spinV)) * 0.45;
    // 牽引：放開後阻尼彈回
    if (!pulling) { const acc = pullV.clone().multiplyScalar(-70).addScaledVector(pullVel, -6.5); pullVel.addScaledVector(acc, dt); pullV.addScaledVector(pullVel, dt); }
    U.uPullV.value.copy(pullV);
    if (!pulling && pullV.lengthSq() < 1e-6 && pullVel.lengthSq() < 1e-6) U.uPullA.value.set(0, 99, 0);
    U.uStretch.value += (G.stretchT - U.uStretch.value) * 0.08;
    // 重力方向（陀螺儀）
    const tx = G.gmode ? tilt.x : 0, tz = G.gmode ? tilt.y : 0;
    U.uGrav.value.set(tx * 0.9, -1, tz * 0.7).normalize();
    // 相機：只轉視角，水池保持水平；距離依作品的包圍範圍自動拉遠（延展時也不會出畫面）
    const ext = Math.max(2.15, (G.rm || 1.6) * (1 + 0.95 * U.uStretch.value) + 0.15);
    const asp = Math.min(1, cam.aspect || 0.83);
    G.fitD = Math.max(8.9, ext / (0.3057 * asp * 0.97), ((G.ym || 1.3) + 0.3 * U.uStretch.value - TY) / 0.17);
    camD += (state.dist * G.fitD / 8.9 - camD) * 0.1;
    state.rx = Math.max(0.0, Math.min(0.55, state.rx)); const el = state.rx;
    cam.position.set(0, TY + Math.sin(el) * camD + 0.35, Math.cos(el) * camD);
    cam.lookAt(0, TY, 0);
    world.rotation.set(0, state.ry, 0);
    world.updateMatrixWorld();
    // 每顆液珠：脈衝＋單獨觀察
    items.forEach((it, i) => {
      state.pulse[i] *= 0.94;
      const fade = state.iso >= 0 && state.iso !== i ? 0.16 : 1;
      const m = it.mats[0];
      if (i < 21) {
        // 單一情緒模式：那一段自己亮起來、緩緩脈動，其他變暗
        const on = state.iso === i;
        m.uniforms.uPulse.value = state.pulse[i] * 1.2 + (on ? 0.16 + 0.1 * Math.sin(t * 2.6) : 0);
        m.uniforms.uGlowK.value = (0.12 + 0.95 * (vv[i] || 0) / 100) * (on ? 1.8 : 1);
        m.uniforms.uFade.value += (fade - m.uniforms.uFade.value) * 0.12;
      }
      else {
        it.head += fdt * it.sp * (0.6 + 2.2 * A.aro) * 3;
        it.comet.material.uniforms.uHead.value = ((it.head % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        it.obj.rotation.z += fdt * it.sp * 0.12;
        m.emissiveIntensity = (0.45 + 0.8 * (vv[i] || 0) / 100 + state.pulse[i] * 2) * fade;
        it.ring.visible = fade > 0.5 || state.iso === i;
      }
    });
    core.material.uniforms.uFade.value += ((state.iso >= 0 ? 0.25 : 1) - core.material.uniforms.uFade.value) * 0.12;
    core.material.uniforms.uPulse.value = 0.06 + 0.25 * U.uCore2.value.w * (0.6 + 0.4 * Math.sin(t * 2.0));
    // 液滴
    gc.lerp(gcT, 0.12);
    gOff.set(tx * 0.7, 0, tz * 0.5);
    for (let j = 0; j < drops.count; j++) {
      const q = D[j];
      let target;
      if (j < 5) {
        const tl = tipLocal[j].clone();
        const rr = Math.hypot(tl.x, tl.z);
        const st = 1 + U.uStretch.value * 0.95 * smoothstep(0.12, 1.3, rr); tl.x *= st; tl.z *= st; tl.y += (j - 2) * 0.32 * U.uStretch.value * smoothstep(0.1, 0.6, rr);
        tl.addScaledVector(U.uGrav.value, U.uDroop.value);
        tl.addScaledVector(tipDir[j], 0.06 + 0.04 * G.full);
        target = world.localToWorld(tl);
      } else {
        q.th += q.w * fdt * G.flow * 0.9;
        const R = q.R * G.sep;
        const hh = q.h + (q.seat - q.h) * Math.min(1, G.sink * 0.85);
        target = tmp2.set(gc.x + Math.cos(q.th) * R + gOff.x, gc.y + hh * 0.85, gc.z + Math.sin(q.th) * R + gOff.z);
      }
      const kk = q.relax > 0 ? 0.7 : (j < 5 ? 38 : 7);
      q.relax = Math.max(0, q.relax - dt);
      q.vel.addScaledVector(target.clone().sub(q.pos), kk * dt).multiplyScalar(Math.max(0, 1 - (j < 5 ? 7 : 2.2) * dt));
      q.pos.addScaledVector(q.vel, dt * Math.max(0.25, G.timeK));
      if (q.pos.y < POOL_Y + 0.05) { q.pos.y = POOL_Y + 0.05; q.vel.y = Math.abs(q.vel.y) * 0.3; ripple(q.pos.x, q.pos.z, 0.5); }
      const sp = q.vel.length(), sv = Math.min(sp * 0.22, 0.7);
      const size = (j < 5 ? 0.045 + 0.03 * G.full : q.s * G.full) * (1 + 0.06 * Math.sin(t * 3 + q.wob));
      if (sp > 1e-4) q0.setFromUnitVectors(yAxis, tmp.copy(q.vel).normalize()); else q0.identity();
      s0.set(size / Math.sqrt(1 + sv), size * (1 + sv), size / Math.sqrt(1 + sv));
      m0.compose(q.pos, q0, s0); drops.setMatrixAt(j, m0);
    }
    drops.instanceMatrix.needsUpdate = true;
    dropMat.uniforms.uFade.value += ((state.iso >= 0 ? 0.3 : 1) - dropMat.uniforms.uFade.value) * 0.12;
    // 引力中心
    orb.position.copy(gc); orb.quaternion.copy(cam.quaternion);
    orb.material.uniforms.uK.value += ((G.gmode ? 1 : 0) - orb.material.uniforms.uK.value) * 0.1;
    orb.material.uniforms.uT.value = t;
    orb.visible = orb.material.uniforms.uK.value > 0.01;
    band.material.uniforms.uT.value = t; band.rotation.y = t * 0.004;
    dust.material.uniforms.uSpeed.value = (0.3 + A.aro * 2.4) * G.timeK;
  }

  // 鏡射相機畫進水池貼圖
  const rp = new T.Vector3(), cp = new T.Vector3(), nrmP = new T.Vector3(0, 1, 0), rot = new T.Matrix4(), look = new T.Vector3(), tgt = new T.Vector3(), view = new T.Vector3();
  const clipPlane = new T.Vector4(), qv = new T.Vector4(), rplane = new T.Plane();
  const bufSz = new T.Vector2();
  function pre(force) {
    // 倒影隔格更新（匯出時一定重畫）
    G.fc++;
    if (!force && G.fc % G.rtEvery !== 0) return;
    r.getDrawingBufferSize(bufSz);
    const sc = (force ? Math.max(G.rtScale, 0.5) : G.rtScale) * (r.getPixelRatio() < 1.5 ? 1.4 : 1);
    const w = Math.max(64, Math.min(720, Math.round(bufSz.x * sc))), h = Math.max(64, Math.min(900, Math.round(bufSz.y * sc)));
    if (rt.width !== w || rt.height !== h) { rt.setSize(w, h); poolMat.uniforms.uTexel.value.set(1 / w, 1 / h); }
    rp.set(0, POOL_Y, 0); cam.updateMatrixWorld(); cp.setFromMatrixPosition(cam.matrixWorld);
    view.subVectors(rp, cp); if (view.dot(nrmP) > 0) return;
    view.reflect(nrmP).negate(); view.add(rp);
    rot.extractRotation(cam.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(cp);
    tgt.subVectors(rp, look); tgt.reflect(nrmP).negate(); tgt.add(rp);
    vcam.position.copy(view); vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(nrmP); vcam.lookAt(tgt);
    vcam.far = cam.far; vcam.near = cam.near; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(cam.projectionMatrix);
    texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    texM.multiply(vcam.projectionMatrix); texM.multiply(vcam.matrixWorldInverse); texM.multiply(pool.matrixWorld);
    rplane.setFromNormalAndCoplanarPoint(nrmP, rp); rplane.applyMatrix4(vcam.matrixWorldInverse);
    clipPlane.set(rplane.normal.x, rplane.normal.y, rplane.normal.z, rplane.constant);
    const pm = vcam.projectionMatrix.elements;
    qv.x = (Math.sign(clipPlane.x) + pm[8]) / pm[0]; qv.y = (Math.sign(clipPlane.y) + pm[9]) / pm[5]; qv.z = -1; qv.w = (1 + pm[10]) / pm[14];
    clipPlane.multiplyScalar(2 / clipPlane.dot(qv));
    pm[2] = clipPlane.x; pm[6] = clipPlane.y; pm[10] = clipPlane.z + 1 - 0.003; pm[14] = clipPlane.w;
    pool.visible = false; orb.visible = false;
    const prevRT = r.getRenderTarget();
    r.setRenderTarget(rt); r.clear(); r.render(scene, vcam); r.setRenderTarget(prevRT);
    pool.visible = true; orb.visible = orb.material.uniforms.uK.value > 0.01;
  }

  function label(it, i, proj) {
    const cat = window.IGX && window.IGX.S && window.IGX.S.cat;
    if (cat && defs[i] && defs[i].g !== cat) { proj.copy(cam.position).addScaledVector(cam.getWorldDirection(tmp2), 500); return; }
    if (i < 21) {
      // 銘牌錨點就是那一顆液珠本身；排版（左右兩側、互相推開、引線）交給介面
      deform(it.bead, i, proj).applyMatrix4(world.matrixWorld);
    } else {
      it.obj.updateMatrixWorld();
      proj.set(it.R * 0.72, it.R * 0.69, 0).applyMatrix4(it.obj.matrixWorld);
    }
  }

  function set(k, v) {
    if (k === 'day') {
      U.uDay.value = v ? 1 : 0;
      U.uDeep.value.copy(C(v ? '#203A66' : '#090F1D')); U.uBlue.value.copy(C(v ? '#84A5DF' : '#365F9E')); U.uSkyT.value.copy(C(v ? '#F4E8DC' : '#CBD5E5'));
      band.material.uniforms.uK.value = v ? 0.25 : 0.6;
      r.toneMappingExposure = v ? 1.12 : 1.02;
      return true;
    }
    if (k === 'fluid') { G.fmode = !!v; if (v) G.gmode = false; return true; }
    if (k === 'gravity') { G.gmode = !!v; if (v) { G.fmode = false; requestGyro(); } else gcT.set(0, 0.15, 0); return true; }
    if (k === 'gloss') return true;
    if (k === 'mat') { if (GLOSS.some(g => g.k === v)) G.mat = v; return applyGloss(); }
    if (k === 'refl') { if (REFL[v]) G.refl = v; applyGloss(); return '反射：' + REFL[G.refl][0]; }
    if (k === 'form') {
      if (FORMS[v] && v !== G.form) {
        G.form = v; layout(vals(), K.ax());
        // 換形態時核心中央泛起一圈漣漪，像液體重新流成新的樣子
        impact(new T.Vector3(0, 0.1, 0)); ripple(0, 0, 0.8);
      }
      return FORMS[G.form];
    }
    if (k === 'slow') { G.slow = !!v; return true; }
    if (k === 'stretch') { G.stretchT = v ? 1 : 0; K.setMode(v ? 'explode' : 'whole'); return true; }
    if (k === 'mode' && v === 'whole') G.stretchT = 0;
    return undefined;
  }
  function stop() {
    if (gyro) window.removeEventListener('deviceorientation', onOri);
    rt.dispose(); goldMat.dispose();
  }
  // 效能自動降級：倒影更新得更少、解析度更低，星河粒子減半
  function degrade(lvl) {
    if (lvl >= 1) { G.rtEvery = 3; }
    if (lvl >= 2) { G.rtEvery = 4; G.rtScale = 0.38; bandG.setDrawRange(0, Math.floor(bandN * 0.5)); }
  }
  // 匯出：輸出比例比舞台寬，拉近一點讓作品佔滿畫面
  function captureFrame(W2, H2) {
    const p0 = cam.position.clone(), asp = W2 / H2;
    const k = asp > 1 ? 0.86 : 0.94;
    cam.position.set(0, TY + (p0.y - TY) * k, p0.z * k); cam.lookAt(0, TY + 0.05, 0); cam.updateMatrixWorld();
    return () => { cam.position.copy(p0); cam.lookAt(0, TY, 0); cam.updateMatrixWorld(); };
  }
  layout(vals(), K.ax());
  r.toneMappingExposure = 1.02;
  return { layout, frame, pre, label, set, stop, down, drag, up, tap, long, pinch, degrade, captureFrame, dust, dist: 8.9, dmin: 6.2, dmax: 13, info: () => ({ form: G.form, mat: G.mat, refl: G.refl, forms: FORMS, gloss: GLOSS.map(g => [g.k, g.name]) }) };
}
