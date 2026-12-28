// Original season renderer. Share the entry engine without importing a second copy.
export function create({Ae,Bn,D0,De,Ei,En,Fs,Gr,He,In,K0,Ke,Kt,Lt,M0,Mn,Ms,Mt,N0,On,Q0,R,Rt,St,T0,Ur,Ut,Ve,Vs,W0,X0,Ye,Zt,ai,an,bn,cn,ct,d0,fr,gn,h0,hn,hr,i0,ln,mr,mt,n0,o0,oi,p0,pr,qo,qt,rt,s0,si,st,tt,ut,w0,wi,xt,yt,zr}) {
var tl={ultra:{dpr:2,samples:4,bloom:!0,dof:28,detail:1},high:{dpr:1.6,samples:4,bloom:!0,dof:22,detail:.85},medium:{dpr:1.3,samples:2,bloom:!0,dof:16,detail:.65},low:{dpr:1,samples:0,bloom:!0,dof:12,detail:.5},lite:{dpr:.85,samples:0,bloom:!1,dof:6,detail:.35}},sg=n=>e=>n?{...e,samples:0,dpr:Math.min(e.dpr,1.35),dof:Math.min(e.dof,20),detail:Math.min(e.detail,.7)}:e,n6="varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",og={uniforms:{tDiffuse:{value:null},tDepth:{value:null},uNear:{value:.02},uFar:{value:200},uFocus:{value:3},uAperture:{value:0},uMaxR:{value:.022},uTaps:{value:16},uRes:{value:new De(1,1)}},vertexShader:n6,fragmentShader:`
    uniform sampler2D tDiffuse, tDepth;
    uniform float uNear, uFar, uFocus, uAperture, uMaxR, uTaps;
    uniform vec2 uRes;
    varying vec2 vUv;
    vec3 clean(vec3 c){ return (any(isnan(c)) || any(isinf(c))) ? vec3(0.0) : clamp(c, 0.0, 40.0); }
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float coc(float z){ return clamp(abs(z - uFocus) / max(z, 1e-3) * uAperture, 0.0, 1.0); }
    void main(){
      vec3 c0 = clean(texture2D(tDiffuse, vUv).rgb);
      float z0 = lin(texture2D(tDepth, vUv).x);
      float k0 = coc(z0);
      if (k0 < 0.015 || uTaps < 1.0) { gl_FragColor = vec4(c0, 1.0); return; }
      vec2 asp = vec2(uRes.y / uRes.x, 1.0);
      vec3 acc = c0; float ws = 1.0;
      float rot = (fract(sin(dot(vUv * uRes, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.9;
      for (int i = 0; i < 32; i++) {
        if (float(i) >= uTaps) break;
        float fi = float(i) + 0.5;
        float r = sqrt(fi / uTaps);
        float a = fi * 2.39996323 + rot;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * k0 * uMaxR * asp;
        vec3 s = clean(texture2D(tDiffuse, uv).rgb);
        float zs = lin(texture2D(tDepth, uv).x);
        float w = zs < z0 - 0.01 ? smoothstep(r * k0 * 0.7, r * k0 + 0.02, coc(zs)) : 1.0;
        float l = dot(s, vec3(0.3, 0.59, 0.11));
        w *= 1.0 + smoothstep(0.9, 3.5, l) * 3.0;
        acc += s * w; ws += w;
      }
      gl_FragColor = vec4(acc / ws, 1.0);
    }
  `},cc=class extends On{render(e,t,i,r,s){this.uniforms.tDepth.value=i.depthTexture,super.render(e,t,i,r,s)}},ag={uniforms:{tDiffuse:{value:null},uFade:{value:1},uTime:{value:0},uGrain:{value:.018},uRes:{value:new De(1,1)},uRipple:{value:new R(.5,.5,-1)},uDim:{value:0},uFlash:{value:0},uFlashCol:{value:new Ve("#ffffff")},uVig:{value:.8},uVigCol:{value:new Ve("#000000")},uShadow:{value:new Ve("#101018")},uHigh:{value:new Ve("#fff4e6")},uCurve:{value:.3},uSat:{value:1},uZoom:{value:0},uZoomAt:{value:new De(.5,.5)},uTaps:{value:7}},vertexShader:n6,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform float uFade, uTime, uGrain, uDim, uFlash, uVig, uCurve, uSat, uZoom, uTaps;
    uniform vec2 uRes, uZoomAt;
    uniform vec3 uRipple, uFlashCol, uVigCol, uShadow, uHigh;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      if (uRipple.z > 0.0 && uRipple.z < 1.0){
        vec2 asp = vec2(uRes.x / uRes.y, 1.0);
        vec2 d = (uv - uRipple.xy) * asp;
        float r = length(d);
        float x = r - uRipple.z * 1.9;
        uv -= (d / max(r, 1e-4)) / asp * exp(-x * x * 70.0) * (1.0 - uRipple.z) * 0.02;
      }
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (uZoom > 0.001){
        vec3 acc = c; float ws = 1.0;
        for (int i = 1; i < 8; i++){
          if (float(i) > uTaps) break;
          float k = float(i) / uTaps;
          acc += texture2D(tDiffuse, mix(uv, uZoomAt, k * uZoom * 0.16)).rgb * (1.0 - k * 0.5); ws += 1.0 - k * 0.5;
        }
        c = mix(c, acc / ws, min(1.0, uZoom * 1.3));
      }
      vec2 cc = uv - 0.5;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      c = mix(c, c * c * (3.0 - 2.0 * c), uCurve);
      l = dot(c, vec3(0.299, 0.587, 0.114));
      c += uShadow * 0.06 * (1.0 - smoothstep(0.0, 0.25, l));
      c = mix(c, c * uHigh, smoothstep(0.55, 1.0, l) * 0.3);
      float vig = smoothstep(1.05, 0.2, length(cc * vec2(1.0, 1.1)));
      c = mix(mix(c, uVigCol, (1.0 - vig) * 0.85), c, 1.0 - uVig);
      c *= 1.0 - uDim;
      c = mix(c, uFlashCol, uFlash);
      float g = h(uv * uRes + fract(uTime * 7.13) * 91.0) - 0.5;
      c += g * uGrain * (0.5 + 0.5 * (1.0 - l));
      gl_FragColor = vec4(max(c, 0.0) * uFade, 1.0);
    }
  `};function Ks(n,e={},t={}){let i=new hr({canvas:n,antialias:!1,alpha:!1,powerPreference:"high-performance",stencil:!1});i.setClearColor(t.clear??0,1),i.toneMapping=ai,i.toneMappingExposure=t.exposure??1,i.outputColorSpace=h0;let r=new ln,s=new D0(40,1,t.near??.02,t.far??120),o=tl[e.quality]?e.quality:"high",l=sg(!!e.touch),a=l(tl[o]),c=1,u=1,d=1,h=new qt(4,4,{type:o0,samples:a.samples,depthTexture:new si(4,4)}),f=new fr(i,h),m=new cc(og),E=new wi(new De(256,256),t.bloom?.[0]??.5,t.bloom?.[1]??.6,t.bloom?.[2]??.85),g=new On(ag);f.addPass(new pr(r,s)),f.addPass(m),f.addPass(E),f.addPass(new mr),f.addPass(g);let p=g.uniforms;for(let Q of["vigCol","shadow","high"])t[Q]&&p["u"+Q[0].toUpperCase()+Q.slice(1)].value.set(t[Q]);t.curve!==void 0&&(p.uCurve.value=t.curve),t.sat!==void 0&&(p.uSat.value=t.sat),t.grain!==void 0&&(p.uGrain.value=t.grain),m.uniforms.uNear.value=s.near,m.uniforms.uFar.value=s.far;let x=[],M=new R,y=new R,w=new R,b=new R,v={renderer:i,scene:r,camera:s,composer:f,dof:m,bloom:E,grade:g,get Q(){return a},get qname(){return o},get W(){return c},get H(){return u},get PR(){return d},baseFov:40,onQuality(Q){x.push(Q)},setQuality(Q){if(tl[Q]){o=Q,a=l(tl[Q]),E.enabled=a.bloom,m.uniforms.uTaps.value=a.dof;for(let _ of[f.renderTarget1,f.renderTarget2])_.samples!==a.samples&&(_.samples=a.samples,_.dispose());x.forEach(_=>_(a)),v.resize(c,u)}},resize(Q,_){c=Math.max(1,Q),u=Math.max(1,_),d=Math.min(window.devicePixelRatio||1,a.dpr),i.setPixelRatio(d),i.setSize(c,u,!1),f.setPixelRatio(d),f.setSize(c,u),s.aspect=c/u,v.baseFov=Vs(s.aspect),s.updateProjectionMatrix(),p.uRes.value.set(c*d,u*d),m.uniforms.uRes.value.set(c*d,u*d)},pointScale(){return u*d/(2*Math.tan(p0.degToRad(s.fov)/2))},project(Q){let _=M.copy(Q).project(s);return{x:(_.x*.5+.5)*c,y:(-_.y*.5+.5)*u,behind:_.z>1}},planePoint(Q,_,T=0){let C=new R(Q*2-1,-(_*2-1),.5).unproject(s).sub(s.position).normalize();return Math.abs(C.y)<.001||(s.position.y-T)/-C.y<0?s.position.clone().addScaledVector(C,3):s.position.clone().addScaledVector(C,(T-s.position.y)/C.y)},anchor(Q,_,T,A){if(!_||_.width<=0)return!1;let C=2*T*Math.tan(p0.degToRad(s.fov)/2)/u;s.getWorldDirection(y),w.set(0,1,0).applyQuaternion(s.quaternion),b.set(1,0,0).applyQuaternion(s.quaternion);let se=_.left+_.width/2-c/2,I=u/2-(_.top+_.height/2);return Q.position.copy(s.position).addScaledVector(y,T).addScaledVector(b,se*C).addScaledVector(w,I*C),Q.quaternion.copy(s.quaternion),Q.scale.setScalar(_.height*C/A),!0},lens(Q,_,T=.022){m.uniforms.uFocus.value=Q,m.uniforms.uAperture.value=a.dof>0?_:0,m.uniforms.uMaxR.value=T},async warmup(){let Q=[];r.traverse(_=>{_!==r&&!_.visible&&(Q.push(_),_.visible=!0)});try{i.setRenderTarget(f.readBuffer),i.compileAsync&&i.extensions.has("KHR_parallel_shader_compile")?await Promise.race([i.compileAsync(r,s),new Promise(_=>setTimeout(_,5e3))]):i.compile(r,s)}catch{}i.setRenderTarget(null);try{f.render()}catch{}Q.forEach(_=>_.visible=!1)},render(){f.render()}};return v}var lg={inout:n=>Ke(0,1,n),out:n=>1-Math.pow(1-n,3),in:n=>n*n*n,lin:n=>n,soft:n=>He(0,1,n)},Sa=n=>new R(...n);function Js(n){let e=n.map(o=>({...o,a:Sa(o.a),b:Sa(o.b??o.a),c:o.c?Sa(o.c):null,la:Sa(o.la),lb:Sa(o.lb??o.la),e:lg[o.ease||"inout"]})),t=new R,i=new R,r=new R,s=new R;return{list:e,at(o){let l=e[0];for(let a of e)o>=a.t0&&(l=a);return l},pose(o,l,a,c){let u=this.at(o),d=Rt((o-u.t0)/Math.max(.001,u.t1-u.t0),0,1),h=u.e(d);u.c?(r.lerpVectors(u.a,u.c,h),s.lerpVectors(u.c,u.b,h),t.lerpVectors(r,s,h)):t.lerpVectors(u.a,u.b,h),i.lerpVectors(u.la,u.lb,u.le?u.le(d):h),c<1&&u.back!==0&&t.lerp(i,-(1-c)*(u.back??.35)),l.position.copy(t),l.up.set(0,1,0),l.lookAt(i);let f=u.roll?tt(u.roll[0],u.roll[1]??u.roll[0],h):0;f&&l.rotateZ(f);let m=u.fov?tt(u.fov[0],u.fov[1]??u.fov[0],h):a,E=u.focus===void 0?t.distanceTo(i):Array.isArray(u.focus)?tt(u.focus[0],u.focus[1],u.fe?u.fe(d):h):u.focus;return{shot:u,u:d,e:h,focus:E,aperture:u.ap===void 0?0:Array.isArray(u.ap)?tt(u.ap[0],u.ap[1],h):u.ap,fov:m,look:i}}}}function js(n,e){let{camera:t}=n,i=!1,r={renderer:n.renderer,scene:n.scene,camera:t,composer:n.composer,theme:e.name,water:{drop(){return!0}},frame:{center:new R},get quality(){return n.qname},setQuality(s){n.setQuality(s)},resize(s,o){n.resize(s,o)},pointer(s,o){e.sway.tx=s,e.sway.ty=o},warmup:()=>n.warmup().then(()=>e.warm&&e.warm()),startPassage(s,o){e.startPassage()},endPassage(){e.endPassage()},butterflyScreen(){return n.project(e.passageSource())},setWaterPreset(){},enableSim(s){i=s},addRipple(){},lakePoint(s,o){return n.planePoint(s,o,e.floorY??0)},touch(s,o){return!i||!e.touch?null:e.touch(s,o)},beat(s=1){i&&e.beat&&e.beat(s)},project(s){return n.project(s)},emblemScreen(){let s=n.project(e.passageSource());return{x:s.x,y:s.y,bottom:s.y+40,top:s.y-40,r:40}},resetSim(){e.reset&&e.reset()},fastForward(s){e.reset&&e.reset()},redrawBrand(){},update(s,o,l,a={}){e.update(s,o,l,a)},render(){n.render()}};return n.setQuality(n.qname),r}var eo=()=>({x:0,y:0,tx:0,ty:0,step(n){this.x+=(this.tx-this.x)*Math.min(1,n*2),this.y+=(this.ty-this.y)*Math.min(1,n*2)}});function Yi(n={}){let e=n.points||0,t={uKeyDir:{value:new R(...n.keyDir||[.5,.8,.4]).normalize()},uKeyCol:{value:new Ve(n.keyCol||"#FFE6C8")},uRimDir:{value:new R(...n.rimDir||[-.6,.3,-.7]).normalize()},uRimCol:{value:new Ve(n.rimCol||"#802B40")},uAmbTop:{value:new Ve(n.ambTop||"#2A1C18")},uAmbBot:{value:new Ve(n.ambBot||"#120B0A")},uEnvTop:{value:new Ve(n.envTop||"#3A2A26")},uEnvHor:{value:new Ve(n.envHor||"#7A5A48")},uEnvLow:{value:new Ve(n.envLow||"#140C0A")},uLightAmt:{value:1},uFogCol:{value:new Ve(n.fogCol||"#0A0605")},uFogNear:{value:n.fogNear??8},uFogFar:{value:n.fogFar??40},uTime:{value:0}};return e&&(t.uPL={value:Array.from({length:e},()=>new Ut(0,-100,0,0))},t.uPLc={value:new Ve(n.plCol||"#FFB36B")},t.uPLk={value:n.plK??6}),t.__points=e,t}var dn=`
uniform vec3 uKeyDir, uKeyCol, uRimDir, uRimCol, uAmbTop, uAmbBot, uEnvTop, uEnvHor, uEnvLow, uFogCol;
uniform float uLightAmt, uFogNear, uFogFar, uTime;
#ifdef PL_N
uniform vec4 uPL[PL_N];
uniform vec3 uPLc;
uniform float uPLk;
#endif
// a studio seen in a mirror: dark walls, a warm softbox (the key), a coloured strip (the rim)
vec3 studioEnv(vec3 r, float rough){
  vec3 c = mix(uEnvHor, uEnvTop, smoothstep(0.0, 0.85, r.y));
  c = mix(c, uEnvLow, smoothstep(0.0, -0.5, r.y));
  float w = rough * 0.25;
  float k = dot(r, uKeyDir);
  c += uKeyCol * (smoothstep(0.86 - w, 0.97 - w * 0.5, k) * 1.6 + pow(max(k, 0.0), mix(8.0, 2.0, rough)) * 0.35) * uLightAmt;
  c += uRimCol * smoothstep(0.84 - w, 0.97 - w * 0.5, dot(r, uRimDir)) * 1.1 * uLightAmt;
  return c;
}
`,Qr=`
// tilt a normal by the slope of a height field (world units: k metres for the full 0..1 range)
vec3 bumpN(vec3 P, vec3 N, float h, float k){
  vec3 dpx = dFdx(P), dpy = dFdy(P);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  if (abs(det) < 1e-12) return N;
  vec3 g = (dFdx(h) * r1 + dFdy(h) * r2) / det;
  return normalize(N - g * k);
}
float ggx(vec3 N, vec3 H, float r){ float a = r * r; float d = max(dot(N, H), 0.0); float k = d * d * (a * a - 1.0) + 1.0; return a * a / (3.14159 * k * k + 1e-4); }
vec3 ambient(vec3 N){ return mix(uAmbBot, uAmbTop, 0.5 + 0.5 * N.y); }
// direct light: the key, the rim and the point lights
void direct(vec3 P, vec3 N, vec3 V, float rough, out vec3 dif, out vec3 spec){
  float k = max(dot(N, uKeyDir), 0.0);
  dif = uKeyCol * k * uLightAmt;
  spec = uKeyCol * ggx(N, normalize(uKeyDir + V), rough) * k * uLightAmt;
  float kr = max(dot(N, uRimDir), 0.0);
  dif += uRimCol * kr * 0.3 * uLightAmt;
  spec += uRimCol * ggx(N, normalize(uRimDir + V), rough) * kr * 0.7 * uLightAmt;
  #ifdef PL_N
  for (int i = 0; i < PL_N; i++){
    vec3 d = uPL[i].xyz - P;
    float dd = dot(d, d);
    vec3 Ld = d * inversesqrt(max(dd, 1e-6));
    float att = uPL[i].w / (1.0 + dd * uPLk);
    float kk = max(dot(N, Ld), 0.0);
    dif += uPLc * kk * att;
    spec += uPLc * ggx(N, normalize(Ld + V), rough) * kk * att;
  }
  #endif
}
`,cg=`
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
varying vec2 vUv;
varying vec3 vCol;
#ifdef USE_TANGENT_ATTR
attribute vec3 aT;
varying vec3 vT;
#endif
#ifdef USE_INST_COLOR
attribute vec3 aCol;
#endif
#ifdef MAT_GEM
varying vec3 vAx;
varying vec3 vRf;
#endif
void main(){
  vUv = uv;
  #ifdef MAT_GEM
  vAx = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vRf = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  #endif
  vec4 lp = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    lp = instanceMatrix * lp;
    n = mat3(instanceMatrix) * n;
  #endif
  vCol = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
    vCol = instanceColor;
  #endif
  #ifdef USE_INST_COLOR
    vCol = aCol;
  #endif
  vO = position;
  vec4 wp = modelMatrix * lp;
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  #ifdef USE_TANGENT_ATTR
  vT = normalize(mat3(modelMatrix) * aT);
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,ug=`
${dn}
${Qr}
${St}
uniform vec3 uColor, uColor2, uColor3;
uniform float uRough, uOpacity, uParam, uParam2, uEmissive, uFade, uMorph;
#ifdef USE_MAP
uniform sampler2D tMap;
uniform vec2 uTexel;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
varying vec2 vUv;
varying vec3 vCol;
#ifdef USE_TANGENT_ATTR
varying vec3 vT;
#endif
#ifdef MAT_GEM
varying vec3 vAx;
varying vec3 vRf;
// a jeweller's lamps: two rings of small lights around the stone's axis, turning slowly so the facets flash in turn
// (kit/sparkle.js sums the same lamps on the CPU to place the stars)
vec3 gemLamps(vec3 r, vec3 A, vec3 T, vec3 B){
  vec3 c = vec3(0.0);
  for (int i = 0; i < 6; i++){
    float a = float(i) * 1.0472 + 0.3 + uTime * 0.55;
    vec3 d = normalize(A * 0.55 + T * cos(a) + B * sin(a));
    c += vec3(1.0, 0.96, 0.92) * pow(max(dot(r, d), 0.0), 110.0) * 3.0;
    float b = a + 0.52 - uTime * 0.9;
    vec3 d2 = normalize(A * 1.45 + T * cos(b) + B * sin(b));
    c += vec3(1.0, 0.97, 0.94) * pow(max(dot(r, d2), 0.0), 160.0) * 4.0;
  }
  return c * uLightAmt;
}
// what a stone sees: the room, the key and the rim, the lamps; straight back toward the eye it sees the viewer,
// and those facets go dark, which is what makes the pattern
vec3 gemEnv(vec3 r, vec3 A, vec3 T, vec3 B, vec3 V){
  vec3 c = studioEnv(r, 0.02) * 0.3;
  c += uKeyCol * pow(max(dot(r, uKeyDir), 0.0), 40.0) * 5.0 * uLightAmt;
  c += uRimCol * pow(max(dot(r, uRimDir), 0.0), 40.0) * 3.0 * uLightAmt;
  c += gemLamps(r, A, T, B);
  c *= 1.0 - smoothstep(0.88, 0.985, dot(r, V)) * 0.9;
  return c;
}
#endif
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if (dot(N, V) < 0.0) N = -N;
  vec3 base = uColor * vCol;
  float alpha = uOpacity;
  vec3 c = vec3(0.0);
  float ndv = max(dot(N, V), 0.0);
  float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  vec3 dif, spec;

#if defined(MAT_METAL)
  // gold or silver: the studio mirrored and tinted by the metal; engraving darkens in its hollows
  float eng = 0.0, engr = 0.0;
  #ifdef USE_MAP
  vec4 mp = texture2D(tMap, vUv);
  if (mp.a < 0.5) discard;
  N = bumpN(vW, N, mp.g, uParam2);
  engr = mp.r;
  base = mix(base, uColor3, mp.b);
  #else
  if (uParam > 0.0) {
    vec2 q = vO.xy * uParam2;
    float scroll = sin((q.x + sin(q.y * 1.3) * 0.6) * 3.0) * sin((q.y + sin(q.x * 1.1) * 0.6) * 3.0);
    eng = clamp(scroll * 0.6 - 0.1, -1.0, 1.0) * uParam;
    N = bumpN(vW, N, eng, 0.0006);
  }
  #endif
  float rough = clamp(uRough + max(-eng, 0.0) * 0.3, 0.04, 1.0);
  vec3 Fm = base + (1.0 - base) * pow(1.0 - ndv, 5.0);
  direct(vW, N, V, rough, dif, spec);
  c = studioEnv(reflect(-V, N), rough) * Fm + spec * Fm * 0.6 + base * dif * 0.05;
  // antique silver keeps a dark patina in its recesses (uColor2.r: how much)
  c *= 1.0 - (smoothstep(-0.1, -0.6, eng) * 0.65 + (1.0 - ndv) * 0.25) * uColor2.r;
  c *= 1.0 - engr * 0.72;
#elif defined(MAT_VELVET)
  // short pile: dark where it faces you, a soft sheen where it turns away
  float pile = vnoise(vW.xz * 180.0 + vW.y * 60.0) * 0.5 + vnoise(vW.xy * 410.0) * 0.5;
  direct(vW, N, V, 0.6, dif, spec);
  float sheen = pow(1.0 - ndv, 2.4);
  c = base * (ambient(N) * 1.3 + dif * 0.75);
  c += mix(base, uColor2, 0.65) * sheen * (0.5 + length(dif) * 0.55 + 0.3 * uLightAmt);
  c *= 0.86 + 0.26 * pile;
  #ifdef VELVET_TRIM
  // a fine gold edge woven into the ribbon
  float edge = smoothstep(0.075, 0.06, min(vUv.x, 1.0 - vUv.x));
  if (edge > 0.0) { direct(vW, N, V, 0.3, dif, spec); vec3 g = studioEnv(reflect(-V, N), 0.35) * uColor3 + spec * uColor3 * 0.4; c = mix(c, g, edge); }
  #endif
#elif defined(MAT_SATIN)
  #ifdef USE_TANGENT_ATTR
  vec3 T = normalize(vT);
  #else
  vec3 T = normalize(dFdx(vW));
  #endif
  vec3 H = normalize(uKeyDir + V);
  float th = dot(T, H);
  float st = sqrt(max(1.0 - th * th, 0.0));
  float aniso = pow(st, 90.0) * 1.2 + pow(st, 10.0) * 0.3;
  float weave = 0.93 + 0.07 * sin(vUv.x * 900.0) * sin(vUv.y * 260.0);
  direct(vW, N, V, 0.35, dif, spec);
  c = base * (ambient(N) * 1.3 + dif * 0.7) * weave;
  c += mix(uColor2, uKeyCol, 0.4) * aniso * max(dot(N, uKeyDir) + 0.25, 0.0) * uLightAmt + spec * 0.12;
  c += uRimCol * pow(1.0 - ndv, 3.0) * 0.45 * uLightAmt;
#elif defined(MAT_CRYSTAL)
  // cut crystal or glass: facets, the studio mirrored, light bent through it, a little spectrum at the edges
  vec3 Nf = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(Nf, V) < 0.0) Nf = -Nf;
  N = normalize(mix(N, Nf, uParam));
  ndv = max(dot(N, V), 0.0);
  F = 0.06 + 0.94 * pow(1.0 - ndv, 4.0);
  vec3 refr = vec3(studioEnv(refract(-V, N, 0.64), 0.1).r, studioEnv(refract(-V, N, 0.66), 0.1).g, studioEnv(refract(-V, N, 0.68), 0.1).b);
  direct(vW, N, V, 0.05, dif, spec);
  c = mix(refr * base * 0.85, studioEnv(reflect(-V, N), 0.03), F) + spec * 0.5;
  alpha = clamp(uOpacity * (0.3 + 0.7 * F) + dot(c, vec3(0.08)), 0.0, 1.0);
#elif defined(MAT_GEM)
  // a cut ruby. Light enters through a facet, bends (n = 1.77, a little differently for red, green and blue),
  // bounces twice off the pavilion facets inside, and leaves carrying whatever of the room it met, tinted by the
  // stone and deepened by the length of its path. Facet by facet the result is bright or nearly black: that contrast
  // is what reads as a gem.
  vec3 Nf = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(Nf, V) < 0.0) Nf = -Nf;
  N = Nf; ndv = max(dot(N, V), 0.0);
  F = 0.077 + 0.923 * pow(1.0 - ndv, 5.0);
  vec3 A = normalize(vAx), Tg = normalize(vRf - A * dot(vRf, A)), Bg = cross(A, Tg);
  const float SEG = 6.2831853 / 16.0;
  vec3 inner = vec3(0.0);
  float path = 0.0;
  // where the ray lands depends on where it went in (the stone's radius is uParam), which is what puts
  // the pattern of the pavilion into the table
  float rg = max(uParam, 1e-5);
  for (int ch = 0; ch < 3; ch++) {
    float e = (1.0 / 1.77) * (1.0 + (float(ch) - 1.0) * 0.014);
    vec3 r = refract(-V, N, e);
    if (dot(r, r) < 0.5) r = reflect(-V, N);
    float len = 0.0;
    vec3 q = vO;
    for (int b = 0; b < 2; b++) {
      vec3 l = vec3(dot(r, Tg), dot(r, A), dot(r, Bg));
      float tt = (q.y + rg * (0.45 + 0.25 * float(b))) / max(-l.y, 0.25);
      vec3 h = q + l * tt;
      q = h;
      float az = atan(h.z, h.x) + float(b) * SEG * 0.5;
      float fa = (floor(az / SEG) + 0.5) * SEG;
      float pa = 0.715 + float(b) * 0.11;
      vec3 fn = vec3(cos(fa) * sin(pa), -cos(pa), sin(fa) * sin(pa));
      fn = Tg * fn.x + A * fn.y + Bg * fn.z;
      r = reflect(r, fn);
      len += 0.6 + abs(dot(r, A)) * 0.5;
    }
    vec3 env = gemEnv(normalize(r), A, Tg, Bg, V);
    inner[ch] = ch == 0 ? env.r : ch == 1 ? env.g : env.b;
    path += len;
  }
  path /= 3.0;
  // the stone drinks green and blue along its path; red comes through, deeper the further it travels
  vec3 absorb = pow(max(base, vec3(0.001)), vec3(0.9 + path * 0.55));
  float inc = smoothstep(0.8, 0.88, vnoise(vO.xy * 900.0 + vO.z * 600.0)) * 0.35;
  vec3 body = inner * absorb * 2.4 * (1.0 - inc);
  // silk: a faint internal glow that keeps the darkest facets from going dead
  body += base * base * 0.025 * uLightAmt;
  direct(vW, N, V, 0.045, dif, spec);
  vec3 Rs = reflect(-V, N);
  vec3 fl = gemLamps(Rs, A, Tg, Bg);
  vec3 surf = gemEnv(Rs, A, Tg, Bg, V) * F * 1.5 + fl * fl * 0.02 + spec * 0.3;
  float glint = pow(max(dot(reflect(-V, N), uKeyDir), 0.0), 90.0) * 6.0 + pow(max(dot(reflect(-V, N), uRimDir), 0.0), 70.0) * 2.5;
  c = body + surf + base * uEmissive + mix(vec3(1.0), base, 0.25) * glint * uLightAmt;
#else
  // dielectric surfaces: paper, chocolate, wax, marble, ceramic, pearl
  float rough = uRough;
  float foil = 0.0;
  #ifdef USE_MAP
  // R: foil (gold or silver leaf) \xB7 G: embossing height \xB7 B: ink or print \xB7 A: alpha
  vec4 mp = texture2D(tMap, vUv);
  foil = mp.r;
  float hx = texture2D(tMap, vUv + vec2(uTexel.x, 0.0)).g - texture2D(tMap, vUv - vec2(uTexel.x, 0.0)).g;
  float hy = texture2D(tMap, vUv + vec2(0.0, uTexel.y)).g - texture2D(tMap, vUv - vec2(0.0, uTexel.y)).g;
  vec3 dx = dFdx(vW), dy = dFdy(vW);
  vec2 d1 = dFdx(vUv), d2 = dFdy(vUv);
  vec3 Tt = dx * d2.y - dy * d1.y, Bt = dy * d1.x - dx * d2.x;
  float tl = max(length(Tt), 1e-8), bl = max(length(Bt), 1e-8);
  N = normalize(N - (Tt / tl * hx + Bt / bl * hy) * uParam2);
  base = mix(base, uColor3, mp.b);
  alpha *= mp.a;
  if (alpha < 0.02) discard;
  #endif
  #if defined(MAT_PAPER)
  float fib = vnoise(vO.xy * 900.0) * 0.5 + vnoise(vec2(vO.x * 120.0, vO.y * 1600.0)) * 0.5;
  base *= 0.95 + 0.07 * fib;
  #elif defined(MAT_CHOCOLATE)
  // tempered chocolate; uParam dusts it with cocoa
  float dust = uParam * smoothstep(0.35, 0.75, vnoise(vO.xy * 260.0 + vO.z * 130.0) * 0.5 + vnoise(vO.yz * 90.0) * 0.5 + N.y * 0.4);
  base = mix(base, vec3(0.16, 0.085, 0.055), dust);
  rough = mix(uRough, 0.95, dust);
  #elif defined(MAT_MARBLE)
  float n1 = vnoise(vO.xz * 0.7) * 0.6 + vnoise(vO.xz * 2.1) * 0.3 + vnoise(vO.xz * 6.0) * 0.1;
  float vv = abs(sin((vO.x * 0.8 + vO.z * 0.6) * 1.7 + n1 * 7.0));
  base = mix(base, uColor2, smoothstep(0.035, 0.0, vv) * 0.85 + smoothstep(0.14, 0.0, vv) * 0.12);
  #endif
  direct(vW, N, V, max(rough, 0.05), dif, spec);
  float wrap = max(dot(N, uKeyDir) * 0.5 + 0.5, 0.0);
  #if defined(MAT_WAX) || defined(MAT_CHOCOLATE)
  // light under the surface: wrapped diffuse and a glow where the key shines through
  float through = pow(max(dot(-V, uKeyDir), 0.0), 3.0) * 0.5 + pow(1.0 - ndv, 2.0) * 0.2;
  c = base * (ambient(N) * 1.2 + dif * 0.65);
  c += base * (wrap * 0.25 + through * 0.6) * uKeyCol * uLightAmt * uMorph;
  #elif defined(MAT_PEARL)
  vec3 irid = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + ndv * 1.4 + 0.1));
  c = base * (ambient(N) * 1.4 + dif * 0.8) + mix(vec3(1.0), irid, 0.35) * pow(1.0 - ndv, 1.6) * 0.35 * (0.4 + uLightAmt);
  #else
  c = base * (ambient(N) * 1.25 + dif * 0.85);
  #endif
  float coat = 1.0 - rough;
  #ifdef MAT_CERAMIC
  coat = 1.0; F = 0.05 + 0.95 * pow(1.0 - ndv, 5.0);
  #endif
  c += spec * F * 0.9 * (0.3 + coat);
  c += studioEnv(reflect(-V, N), rough) * F * coat * 0.9;
  c += uRimCol * pow(1.0 - ndv, 3.0) * max(dot(N, uRimDir) + 0.4, 0.0) * 0.3 * uLightAmt;
  if (foil > 0.01) {
    vec3 sd, ss; direct(vW, N, V, 0.2, sd, ss);
    vec3 fe = studioEnv(reflect(-V, N), 0.25) * uColor2 * 1.1 + ss * uColor2 * 0.5 + uColor2 * (sd * 0.1 + 0.05 * uLightAmt);
    c = mix(c, fe, foil);
  }
#endif
  c += base * uEmissive;
  float fd = smoothstep(uFogNear, uFogFar, length(cameraPosition - vW));
  c = mix(c, uFogCol, fd);
  gl_FragColor = vec4(c * uFade, alpha * uFade);
}
`;function Je(n,e,t={}){let i={["MAT_"+n.toUpperCase()]:""};t.map&&(i.USE_MAP=""),t.inst&&(i.USE_INST_COLOR=""),t.tangent&&(i.USE_TANGENT_ATTR=""),t.trim&&(i.VELVET_TRIM=""),e.__points&&(i.PL_N=e.__points);let r={...e,uColor:{value:new Ve(t.color||"#ffffff")},uColor2:{value:new Ve(t.color2||"#ffffff")},uColor3:{value:new Ve(t.color3||"#000000")},uRough:{value:t.rough??.4},uOpacity:{value:t.opacity??1},uParam:{value:t.param??0},uParam2:{value:t.param2??1},uEmissive:{value:t.emissive??0},uMorph:{value:t.morph??0},uFade:{value:1}};delete r.__points,t.map&&(r.tMap={value:t.map},r.uTexel={value:new De(1/(t.map.image?.width||1024),1/(t.map.image?.height||1024))});let s=!!t.transparent||n==="crystal";return new Ye({uniforms:r,vertexShader:cg,fragmentShader:ug,defines:i,transparent:s,side:t.side??Mn,depthWrite:t.depthWrite??!s})}var hg=`
uniform float uScale, uTime, uA, uFlicker;
attribute vec4 aG;     // size, phase, intensity, kind (0 round glow \xB7 1 flame)
attribute vec3 aCol;
varying vec3 vCol;
varying float vK;
varying float vI;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float fl = 1.0 + uFlicker * (sin(uTime * 13.0 + aG.y * 40.0) * 0.08 + sin(uTime * 7.3 + aG.y * 17.0) * 0.12);
  gl_PointSize = clamp(aG.x * fl * uScale / max(-mv.z, 0.01), 0.0, 220.0);
  vCol = aCol; vK = aG.w; vI = aG.z * uA * fl;
}
`,dg=`
varying vec3 vCol;
varying float vK;
varying float vI;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float a;
  if (vK > 0.5) {
    // a candle flame: a teardrop with a bright core and a blue foot
    vec2 q = vec2(p.x * 2.3, p.y + 0.15);
    float r = length(vec2(q.x / (0.55 + 0.45 * smoothstep(0.9, -0.6, q.y)), q.y));
    a = smoothstep(1.0, 0.2, r) * 0.9 + exp(-r * r * 9.0) * 1.4 + exp(-dot(p, p) * 2.6) * 0.25;
  } else {
    float r = length(p);
    a = exp(-r * r * 7.0) * 1.3 + exp(-r * r * 1.6) * 0.22;
  }
  a *= vI;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * a, 0.0);
}
`;function Er(n){let e=new ct;e.setAttribute("position",new ut(new Float32Array(n*3),3).setUsage(T0)),e.setAttribute("aG",new ut(new Float32Array(n*4),4).setUsage(T0)),e.setAttribute("aCol",new ut(new Float32Array(n*3),3).setUsage(T0));let t={uScale:{value:500},uTime:{value:0},uA:{value:1},uFlicker:{value:1}},i=new Ye({uniforms:t,vertexShader:hg,fragmentShader:dg,transparent:!0,depthWrite:!1,blending:bn,blendSrc:W0,blendDst:W0}),r=new d0(e,i);r.frustumCulled=!1,r.renderOrder=20;let s=e.attributes.position.array,o=e.attributes.aG.array,l=e.attributes.aCol.array;return{object:r,u:t,n,set(a,c,u,d,h,f,m,E=0,g=a*.618){s[a*3]=c,s[a*3+1]=u,s[a*3+2]=d,o[a*4]=h,o[a*4+1]=g,o[a*4+2]=f,o[a*4+3]=E,l[a*3]=m.r,l[a*3+1]=m.g,l[a*3+2]=m.b},intensity(a,c){o[a*4+2]=c},commit(){e.attributes.position.needsUpdate=!0,e.attributes.aG.needsUpdate=!0,e.attributes.aCol.needsUpdate=!0},update(a,c,u=1){t.uTime.value=a,t.uScale.value=c,t.uA.value=u,r.visible=u>.002}}}var Ta=h0,nl=class n extends Gr{constructor(e){super(e),this.defaultDPI=90,this.defaultUnit="px"}load(e,t,i,r){let s=this,o=new qo(s.manager);o.setPriority(s.priority),o.setCache(s.cache),o.setPath(s.path),o.setRequestHeader(s.requestHeader),o.setWithCredentials(s.withCredentials),o.load(e,function(l){try{t(s.parse(l))}catch(a){r?r(a):console.error(a),s.manager.itemError(e)}},i,r)}parse(e){let t=this;function i(O,P){if(O.nodeType!==1)return;O.hasAttribute("filter")&&console.warn("THREE.SVGLoader: Filters are not supported.");let B=w(O),oe=!1,J=null;switch(O.nodeName){case"svg":P=E(O,P);break;case"style":s(O);break;case"g":P=E(O,P);break;case"path":P=E(O,P),O.hasAttribute("d")&&(J=r(O));break;case"rect":P=E(O,P),J=a(O);break;case"polygon":P=E(O,P),J=c(O);break;case"polyline":P=E(O,P),J=u(O);break;case"circle":P=E(O,P),J=d(O);break;case"ellipse":P=E(O,P),J=h(O);break;case"line":P=E(O,P),J=f(O);break;case"defs":oe=!0;break;case"use":P=E(O,P);let ee=(O.getAttributeNS("http://www.w3.org/1999/xlink","href")||O.getAttribute("href")||"").substring(1),re=O.viewportElement.getElementById(ee);re?i(re,P):console.warn("SVGLoader: 'use node' references non-existent node id: "+ee);break;default:}if(J){P.fill!==void 0&&P.fill!=="none"&&!P.fill.startsWith("url")&&J.color.setStyle(P.fill,Ta),Q(J,ue),H.push(J);let L=Object.assign({},P);L.strokeWidth=P.strokeWidth*se(ue),J.userData={node:O,style:L,transform:ue.clone(),gradients:k}}let ce=O.childNodes;for(let L=0;L<ce.length;L++){let ee=ce[L];oe&&ee.nodeName!=="style"&&ee.nodeName!=="defs"||i(ee,P)}B&&(X.pop(),X.length>0?ue.copy(X[X.length-1]):ue.identity())}function r(O){let P=new oi,B=new De,oe=new De,J=new De,ce=!1,L=O.getAttribute("d");if(L===""||L==="none")return null;let ee=L.match(/[a-df-z][^a-df-z]*/ig);for(let re=0,N=ee.length;re<N;re++){let te=ee[re],he=te.charAt(0),V=te.slice(1).trim();ce===!0&&(he!=="M"&&he!=="m"&&he!=="Z"&&he!=="z"&&P.moveTo(J.x,J.y),ce=!1);let G;switch(he){case"M":G=p(V);for(let j=0,le=G.length;j<le;j+=2)B.x=G[j+0],B.y=G[j+1],oe.x=B.x,oe.y=B.y,j===0?P.moveTo(B.x,B.y):P.lineTo(B.x,B.y),j===0&&J.copy(B);break;case"H":G=p(V);for(let j=0,le=G.length;j<le;j++)B.x=G[j],oe.x=B.x,oe.y=B.y,P.lineTo(B.x,B.y);break;case"V":G=p(V);for(let j=0,le=G.length;j<le;j++)B.y=G[j],oe.x=B.x,oe.y=B.y,P.lineTo(B.x,B.y);break;case"L":G=p(V);for(let j=0,le=G.length;j<le;j+=2)B.x=G[j+0],B.y=G[j+1],oe.x=B.x,oe.y=B.y,P.lineTo(B.x,B.y);break;case"C":G=p(V);for(let j=0,le=G.length;j<le;j+=6)P.bezierCurveTo(G[j+0],G[j+1],G[j+2],G[j+3],G[j+4],G[j+5]),oe.x=G[j+2],oe.y=G[j+3],B.x=G[j+4],B.y=G[j+5];break;case"S":G=p(V);for(let j=0,le=G.length;j<le;j+=4)P.bezierCurveTo(g(B.x,oe.x),g(B.y,oe.y),G[j+0],G[j+1],G[j+2],G[j+3]),oe.x=G[j+0],oe.y=G[j+1],B.x=G[j+2],B.y=G[j+3];break;case"Q":G=p(V);for(let j=0,le=G.length;j<le;j+=4)P.quadraticCurveTo(G[j+0],G[j+1],G[j+2],G[j+3]),oe.x=G[j+0],oe.y=G[j+1],B.x=G[j+2],B.y=G[j+3];break;case"T":G=p(V);for(let j=0,le=G.length;j<le;j+=2){let Y=g(B.x,oe.x),Ne=g(B.y,oe.y);P.quadraticCurveTo(Y,Ne,G[j+0],G[j+1]),oe.x=Y,oe.y=Ne,B.x=G[j+0],B.y=G[j+1]}break;case"A":G=p(V,[3,4],7);for(let j=0,le=G.length;j<le;j+=7){if(G[j+5]==B.x&&G[j+6]==B.y)continue;let Y=B.clone();B.x=G[j+5],B.y=G[j+6],oe.x=B.x,oe.y=B.y,o(P,G[j],G[j+1],G[j+2],G[j+3],G[j+4],Y,B)}break;case"m":G=p(V);for(let j=0,le=G.length;j<le;j+=2)B.x+=G[j+0],B.y+=G[j+1],oe.x=B.x,oe.y=B.y,j===0?P.moveTo(B.x,B.y):P.lineTo(B.x,B.y),j===0&&J.copy(B);break;case"h":G=p(V);for(let j=0,le=G.length;j<le;j++)B.x+=G[j],oe.x=B.x,oe.y=B.y,P.lineTo(B.x,B.y);break;case"v":G=p(V);for(let j=0,le=G.length;j<le;j++)B.y+=G[j],oe.x=B.x,oe.y=B.y,P.lineTo(B.x,B.y);break;case"l":G=p(V);for(let j=0,le=G.length;j<le;j+=2)B.x+=G[j+0],B.y+=G[j+1],oe.x=B.x,oe.y=B.y,P.lineTo(B.x,B.y);break;case"c":G=p(V);for(let j=0,le=G.length;j<le;j+=6)P.bezierCurveTo(B.x+G[j+0],B.y+G[j+1],B.x+G[j+2],B.y+G[j+3],B.x+G[j+4],B.y+G[j+5]),oe.x=B.x+G[j+2],oe.y=B.y+G[j+3],B.x+=G[j+4],B.y+=G[j+5];break;case"s":G=p(V);for(let j=0,le=G.length;j<le;j+=4)P.bezierCurveTo(g(B.x,oe.x),g(B.y,oe.y),B.x+G[j+0],B.y+G[j+1],B.x+G[j+2],B.y+G[j+3]),oe.x=B.x+G[j+0],oe.y=B.y+G[j+1],B.x+=G[j+2],B.y+=G[j+3];break;case"q":G=p(V);for(let j=0,le=G.length;j<le;j+=4)P.quadraticCurveTo(B.x+G[j+0],B.y+G[j+1],B.x+G[j+2],B.y+G[j+3]),oe.x=B.x+G[j+0],oe.y=B.y+G[j+1],B.x+=G[j+2],B.y+=G[j+3];break;case"t":G=p(V);for(let j=0,le=G.length;j<le;j+=2){let Y=g(B.x,oe.x),Ne=g(B.y,oe.y);P.quadraticCurveTo(Y,Ne,B.x+G[j+0],B.y+G[j+1]),oe.x=Y,oe.y=Ne,B.x=B.x+G[j+0],B.y=B.y+G[j+1]}break;case"a":G=p(V,[3,4],7);for(let j=0,le=G.length;j<le;j+=7){if(G[j+5]==0&&G[j+6]==0)continue;let Y=B.clone();B.x+=G[j+5],B.y+=G[j+6],oe.x=B.x,oe.y=B.y,o(P,G[j],G[j+1],G[j+2],G[j+3],G[j+4],Y,B)}break;case"Z":case"z":P.currentPath.autoClose=!0,P.currentPath.curves.length>0&&(B.copy(J),P.currentPath.currentPoint.copy(B),ce=!0);break;default:console.warn(te)}}return P}function s(O){if(!(!O.sheet||!O.sheet.cssRules||!O.sheet.cssRules.length))for(let P=0;P<O.sheet.cssRules.length;P++){let B=O.sheet.cssRules[P];if(B.type!==1)continue;let oe=B.selectorText.split(/,/gm).filter(Boolean).map(ce=>ce.trim()),J={};for(let ce=0;ce<B.style.length;ce++){let L=B.style[ce];J[L]=B.style.getPropertyValue(L)}for(let ce=0;ce<oe.length;ce++)ie[oe[ce]]=Object.assign(ie[oe[ce]]||{},J)}}function o(O,P,B,oe,J,ce,L,ee){if(P==0||B==0){O.lineTo(ee.x,ee.y);return}oe=oe*Math.PI/180,P=Math.abs(P),B=Math.abs(B);let re=(L.x-ee.x)/2,N=(L.y-ee.y)/2,te=Math.cos(oe)*re+Math.sin(oe)*N,he=-Math.sin(oe)*re+Math.cos(oe)*N,V=P*P,G=B*B,j=te*te,le=he*he,Y=j/V+le/G;if(Y>1){let $=Math.sqrt(Y);P=$*P,B=$*B,V=P*P,G=B*B}let Ne=V*le+G*j,Ue=(V*G-Ne)/Ne,ye=Math.sqrt(Math.max(0,Ue));J===ce&&(ye=-ye);let U=ye*P*he/B,fe=-ye*B*te/P,be=Math.cos(oe)*U-Math.sin(oe)*fe+(L.x+ee.x)/2,de=Math.sin(oe)*U+Math.cos(oe)*fe+(L.y+ee.y)/2,D=l(1,0,(te-U)/P,(he-fe)/B),S=l((te-U)/P,(he-fe)/B,(-te-U)/P,(-he-fe)/B)%(Math.PI*2);O.currentPath.absellipse(be,de,P,B,D,D+S,ce===0,oe)}function l(O,P,B,oe){let J=O*B+P*oe,ce=Math.sqrt(O*O+P*P)*Math.sqrt(B*B+oe*oe),L=Math.acos(Math.max(-1,Math.min(1,J/ce)));return O*oe-P*B<0&&(L=-L),L}function a(O){let P=y(O.getAttribute("x")||0),B=y(O.getAttribute("y")||0),oe=y(O.getAttribute("rx")||O.getAttribute("ry")||0),J=y(O.getAttribute("ry")||O.getAttribute("rx")||0),ce=y(O.getAttribute("width")),L=y(O.getAttribute("height")),ee=1-.551915024494,re=new oi;return re.moveTo(P+oe,B),re.lineTo(P+ce-oe,B),(oe!==0||J!==0)&&re.bezierCurveTo(P+ce-oe*ee,B,P+ce,B+J*ee,P+ce,B+J),re.lineTo(P+ce,B+L-J),(oe!==0||J!==0)&&re.bezierCurveTo(P+ce,B+L-J*ee,P+ce-oe*ee,B+L,P+ce-oe,B+L),re.lineTo(P+oe,B+L),(oe!==0||J!==0)&&re.bezierCurveTo(P+oe*ee,B+L,P,B+L-J*ee,P,B+L-J),re.lineTo(P,B+J),(oe!==0||J!==0)&&re.bezierCurveTo(P,B+J*ee,P+oe*ee,B,P+oe,B),re}function c(O){function P(ce,L,ee){let re=y(L),N=y(ee);J===0?oe.moveTo(re,N):oe.lineTo(re,N),J++}let B=/([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(?:,|\s)([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)/g,oe=new oi,J=0;return O.getAttribute("points").replace(B,P),oe.currentPath.autoClose=!0,oe}function u(O){function P(ce,L,ee){let re=y(L),N=y(ee);J===0?oe.moveTo(re,N):oe.lineTo(re,N),J++}let B=/([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(?:,|\s)([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)/g,oe=new oi,J=0;return O.getAttribute("points").replace(B,P),oe.currentPath.autoClose=!1,oe}function d(O){let P=y(O.getAttribute("cx")||0),B=y(O.getAttribute("cy")||0),oe=y(O.getAttribute("r")||0),J=new cn;J.absarc(P,B,oe,0,Math.PI*2);let ce=new oi;return ce.subPaths.push(J),ce}function h(O){let P=y(O.getAttribute("cx")||0),B=y(O.getAttribute("cy")||0),oe=y(O.getAttribute("rx")||0),J=y(O.getAttribute("ry")||0),ce=new cn;ce.absellipse(P,B,oe,J,0,Math.PI*2);let L=new oi;return L.subPaths.push(ce),L}function f(O){let P=y(O.getAttribute("x1")||0),B=y(O.getAttribute("y1")||0),oe=y(O.getAttribute("x2")||0),J=y(O.getAttribute("y2")||0),ce=new oi;return ce.moveTo(P,B),ce.lineTo(oe,J),ce.currentPath.autoClose=!1,ce}function m(O){let P="http://www.w3.org/1999/xlink",B=O.querySelectorAll("linearGradient, radialGradient"),oe=["x1","y1","x2","y2","cx","cy","r","fx","fy","gradientUnits","gradientTransform","spreadMethod"],J={};for(let L of B){let ee=L.getAttribute("id");if(!ee)continue;let re={type:L.nodeName==="radialGradient"?"radialGradient":"linearGradient",attrs:{},stops:null,href:null},N=L.getAttributeNS(P,"href")||L.getAttribute("href")||"";N.startsWith("#")&&(re.href=N.substring(1));for(let he of oe)L.hasAttribute(he)&&(re.attrs[he]=L.getAttribute(he));let te=L.querySelectorAll("stop");if(te.length>0){re.stops=[];for(let he of te){let V=he.getAttribute("stop-color");!V&&he.style&&(V=he.style["stop-color"]),V||(V="#000");let G=he.getAttribute("stop-opacity");(G===null||G==="")&&he.style&&(G=he.style["stop-opacity"]),G=G===null||G===""||G===void 0?1:Math.max(0,Math.min(1,parseFloat(G)));let j=Math.max(0,Math.min(1,parseFloat(he.getAttribute("offset")||"0")));re.stops.push({offset:j,color:V,opacity:G})}}J[ee]=re}function ce(L,ee){let re=J[L];if(!re||ee.has(L))return re;if(ee.add(L),re.href&&J[re.href]){let N=ce(re.href,ee);if(N){re.stops||(re.stops=N.stops);for(let te in N.attrs)te in re.attrs||(re.attrs[te]=N.attrs[te])}}return re}for(let L in J)ce(L,new Set);for(let L in J){let he=function(V){return typeof V!="string"?0:V.endsWith("%")?parseFloat(V)/100:y(V)},ee=J[L],re=ee.attrs,N=re.gradientUnits==="userSpaceOnUse"?"userSpaceOnUse":"objectBoundingBox",te={type:ee.type,gradientUnits:N,spreadMethod:re.spreadMethod==="reflect"||re.spreadMethod==="repeat"?re.spreadMethod:"pad",gradientTransform:null,stops:(ee.stops||[]).slice().sort((V,G)=>V.offset-G.offset)};if(re.gradientTransform&&(te.gradientTransform=new yt,v(re.gradientTransform,te.gradientTransform)),ee.type==="linearGradient")te.x1=re.x1!==void 0?he(re.x1):0,te.y1=re.y1!==void 0?he(re.y1):0,te.x2=re.x2!==void 0?he(re.x2):N==="objectBoundingBox"?1:0,te.y2=re.y2!==void 0?he(re.y2):0;else{let V=N==="objectBoundingBox"?.5:0,G=N==="objectBoundingBox"?.5:0;te.cx=re.cx!==void 0?he(re.cx):V,te.cy=re.cy!==void 0?he(re.cy):V,te.r=re.r!==void 0?he(re.r):G,te.fx=re.fx!==void 0?he(re.fx):te.cx,te.fy=re.fy!==void 0?he(re.fy):te.cy}k[L]=te}}function E(O,P){P=Object.assign({},P);let B={};if(O.hasAttribute("class")){let L=O.getAttribute("class").split(/\s/).filter(Boolean).map(ee=>ee.trim());for(let ee=0;ee<L.length;ee++)B=Object.assign(B,ie["."+L[ee]])}O.hasAttribute("id")&&(B=Object.assign(B,ie["#"+O.getAttribute("id")]));function oe(L,ee,re){re===void 0&&(re=function(te){return te}),O.hasAttribute(L)&&(P[ee]=re(O.getAttribute(L))),B[L]&&(P[ee]=re(B[L])),O.style&&O.style[L]!==""&&(P[ee]=re(O.style[L]))}function J(L){return Math.max(0,Math.min(1,y(L)))}function ce(L){return Math.max(0,y(L))}return oe("fill","fill"),oe("fill-opacity","fillOpacity",J),oe("fill-rule","fillRule"),oe("opacity","opacity",J),oe("stroke","stroke"),oe("stroke-opacity","strokeOpacity",J),oe("stroke-width","strokeWidth",ce),oe("stroke-linejoin","strokeLineJoin"),oe("stroke-linecap","strokeLineCap"),oe("stroke-miterlimit","strokeMiterLimit",ce),oe("visibility","visibility"),P}function g(O,P){return O-(P-O)}function p(O,P,B){if(typeof O!="string")throw new TypeError("Invalid input: "+typeof O);let oe={SEPARATOR:/[ \t\r\n\,.\-+]/,WHITESPACE:/[ \t\r\n]/,DIGIT:/[\d]/,SIGN:/[-+]/,POINT:/\./,COMMA:/,/,EXP:/e/i,FLAGS:/[01]/},J=0,ce=1,L=2,ee=3,re=J,N=!0,te="",he="",V=[];function G(Ne,Ue,ye){let U=new SyntaxError('Unexpected character "'+Ne+'" at index '+Ue+".");throw U.partial=ye,U}function j(){te!==""&&(he===""?V.push(Number(te)):V.push(Number(te)*Math.pow(10,Number(he)))),te="",he=""}let le,Y=O.length;for(let Ne=0;Ne<Y;Ne++){if(le=O[Ne],Array.isArray(P)&&P.includes(V.length%B)&&oe.FLAGS.test(le)){re=ce,te=le,j();continue}if(re===J){if(oe.WHITESPACE.test(le))continue;if(oe.DIGIT.test(le)||oe.SIGN.test(le)){re=ce,te=le;continue}if(oe.POINT.test(le)){re=L,te=le;continue}oe.COMMA.test(le)&&(N&&G(le,Ne,V),N=!0)}if(re===ce){if(oe.DIGIT.test(le)){te+=le;continue}if(oe.POINT.test(le)){te+=le,re=L;continue}if(oe.EXP.test(le)){re=ee;continue}oe.SIGN.test(le)&&te.length===1&&oe.SIGN.test(te[0])&&G(le,Ne,V)}if(re===L){if(oe.DIGIT.test(le)){te+=le;continue}if(oe.EXP.test(le)){re=ee;continue}oe.POINT.test(le)&&te[te.length-1]==="."&&G(le,Ne,V)}if(re===ee){if(oe.DIGIT.test(le)){he+=le;continue}if(oe.SIGN.test(le)){if(he===""){he+=le;continue}he.length===1&&oe.SIGN.test(he)&&G(le,Ne,V)}}oe.WHITESPACE.test(le)?(j(),re=J,N=!1):oe.COMMA.test(le)?(j(),re=J,N=!0):oe.SIGN.test(le)?(j(),re=ce,te=le):oe.POINT.test(le)?(j(),re=L,te=le):G(le,Ne,V)}return j(),V}let x=["mm","cm","in","pt","pc","px"],M={mm:{mm:1,cm:.1,in:1/25.4,pt:72/25.4,pc:6/25.4,px:-1},cm:{mm:10,cm:1,in:1/2.54,pt:72/2.54,pc:6/2.54,px:-1},in:{mm:25.4,cm:2.54,in:1,pt:72,pc:6,px:-1},pt:{mm:25.4/72,cm:2.54/72,in:1/72,pt:1,pc:6/72,px:-1},pc:{mm:25.4/6,cm:2.54/6,in:1/6,pt:72/6,pc:1,px:-1},px:{px:1}};function y(O){let P="px";if(typeof O=="string"||O instanceof String)for(let oe=0,J=x.length;oe<J;oe++){let ce=x[oe];if(O.endsWith(ce)){P=ce,O=O.substring(0,O.length-ce.length);break}}let B;return P==="px"&&t.defaultUnit!=="px"?B=M.in[t.defaultUnit]/t.defaultDPI:(B=M[P][t.defaultUnit],B<0&&(B=M[P].in*t.defaultDPI)),B*parseFloat(O)}function w(O){if(!(O.hasAttribute("transform")||O.nodeName==="use"&&(O.hasAttribute("x")||O.hasAttribute("y"))))return null;let P=b(O);return X.length>0&&P.premultiply(X[X.length-1]),ue.copy(P),X.push(P),P}function b(O){let P=new yt;if(O.nodeName==="use"&&(O.hasAttribute("x")||O.hasAttribute("y"))){let B=y(O.getAttribute("x")||0),oe=y(O.getAttribute("y")||0);P.makeTranslation(B,oe)}return O.hasAttribute("transform")&&v(O.getAttribute("transform"),P),P}function v(O,P){let B=ne,oe=O.split(")");for(let J=oe.length-1;J>=0;J--){let ce=oe[J].trim();if(ce==="")continue;let L=ce.indexOf("("),ee=ce.length;if(L>0&&L<ee){let re=ce.slice(0,L),N=p(ce.slice(L+1));switch(B.identity(),re){case"translate":if(N.length>=1){let te=N[0],he=0;N.length>=2&&(he=N[1]),B.makeTranslation(te,he)}break;case"rotate":if(N.length>=1){let te=0,he=0,V=0;te=N[0]*Math.PI/180,N.length>=3&&(he=N[1],V=N[2]),pe.makeTranslation(-he,-V),xe.makeRotation(te),Fe.multiplyMatrices(xe,pe),pe.makeTranslation(he,V),B.multiplyMatrices(pe,Fe)}break;case"scale":if(N.length>=1){let te=N[0],he=te;N.length>=2&&(he=N[1]),B.makeScale(te,he)}break;case"skewX":N.length===1&&B.set(1,Math.tan(N[0]*Math.PI/180),0,0,1,0,0,0,1);break;case"skewY":N.length===1&&B.set(1,0,0,Math.tan(N[0]*Math.PI/180),1,0,0,0,1);break;case"matrix":N.length===6&&B.set(N[0],N[2],N[4],N[1],N[3],N[5],0,0,1);break}P.premultiply(B)}}return P}function Q(O,P){function B(L){Pe.set(L.x,L.y,1).applyMatrix3(P),L.set(Pe.x,Pe.y)}function oe(L){let ee=L.xRadius,re=L.yRadius,N=Math.cos(L.aRotation),te=Math.sin(L.aRotation),he=new R(ee*N,ee*te,0),V=new R(-re*te,re*N,0),G=he.applyMatrix3(P),j=V.applyMatrix3(P),le=ne.set(G.x,j.x,0,G.y,j.y,0,0,0,1),Y=pe.copy(le).invert(),ye=xe.copy(Y).transpose().multiply(Y).elements,U=I(ye[0],ye[1],ye[4]),fe=Math.sqrt(U.rt1),be=Math.sqrt(U.rt2);if(L.xRadius=1/fe,L.yRadius=1/be,L.aRotation=Math.atan2(U.sn,U.cs),!((L.aEndAngle-L.aStartAngle)%(2*Math.PI)<Number.EPSILON)){let D=pe.set(fe,0,0,0,be,0,0,0,1),S=xe.set(U.cs,U.sn,0,-U.sn,U.cs,0,0,0,1),$=D.multiply(S).multiply(le),_e=we=>{let{x:ke,y:Le}=new R(Math.cos(we),Math.sin(we),0).applyMatrix3($);return Math.atan2(Le,ke)};L.aStartAngle=_e(L.aStartAngle),L.aEndAngle=_e(L.aEndAngle),_(P)&&(L.aClockwise=!L.aClockwise)}}function J(L){let ee=A(P),re=C(P);L.xRadius*=ee,L.yRadius*=re;let N=ee>Number.EPSILON?Math.atan2(P.elements[1],P.elements[0]):Math.atan2(-P.elements[3],P.elements[4]);L.aRotation+=N,_(P)&&(L.aStartAngle*=-1,L.aEndAngle*=-1,L.aClockwise=!L.aClockwise)}let ce=O.subPaths;for(let L=0,ee=ce.length;L<ee;L++){let N=ce[L].curves;for(let te=0;te<N.length;te++){let he=N[te];he.isLineCurve?(B(he.v1),B(he.v2)):he.isCubicBezierCurve?(B(he.v0),B(he.v1),B(he.v2),B(he.v3)):he.isQuadraticBezierCurve?(B(he.v0),B(he.v1),B(he.v2)):he.isEllipseCurve&&(ze.set(he.aX,he.aY),B(ze),he.aX=ze.x,he.aY=ze.y,T(P)?oe(he):J(he))}}}function _(O){let P=O.elements;return P[0]*P[4]-P[1]*P[3]<0}function T(O){let P=O.elements,B=P[0]*P[3]+P[1]*P[4];if(B===0)return!1;let oe=A(O),J=C(O);return Math.abs(B/(oe*J))>Number.EPSILON}function A(O){let P=O.elements;return Math.sqrt(P[0]*P[0]+P[1]*P[1])}function C(O){let P=O.elements;return Math.sqrt(P[3]*P[3]+P[4]*P[4])}function se(O){let P=O.elements,B=P[0]*P[4]-P[1]*P[3];return Math.sqrt(Math.abs(B))}function I(O,P,B){let oe,J,ce,L,ee,re=O+B,N=O-B,te=Math.sqrt(N*N+4*P*P);return re>0?(oe=.5*(re+te),ee=1/oe,J=O*ee*B-P*ee*P):re<0?J=.5*(re-te):(oe=.5*te,J=-.5*te),N>0?ce=N+te:ce=N-te,Math.abs(ce)>2*Math.abs(P)?(ee=-2*P/ce,L=1/Math.sqrt(1+ee*ee),ce=ee*L):Math.abs(P)===0?(ce=1,L=0):(ee=-.5*ce/P,ce=1/Math.sqrt(1+ee*ee),L=ee*ce),N>0&&(ee=ce,ce=-L,L=ee),{rt1:oe,rt2:J,cs:ce,sn:L}}let H=[],ie={},k={},X=[],ne=new yt,pe=new yt,xe=new yt,Fe=new yt,ze=new De,Pe=new R,ue=new yt,me=new DOMParser().parseFromString(e,"image/svg+xml");return m(me),i(me.documentElement,{fill:"#000",fillOpacity:1,strokeOpacity:1,strokeWidth:1,strokeLineJoin:"miter",strokeLineCap:"butt",strokeMiterLimit:4}),{paths:H,gradients:k,xml:me.documentElement}}static createFillMaterial(e){let t=e.userData.style;if(t.fill===void 0||t.fill==="none")return null;let i=e.color,r=null,s=i6.exec(t.fill);if(s){let l=e.userData.gradients&&e.userData.gradients[s[1]];r=fg(l,e)}let o=new w0({opacity:t.fillOpacity*(t.opacity||1),transparent:!0,side:mt,depthWrite:!1});return r!==null?o.map=r:o.color=i,o}static createStrokeMaterial(e){let t=e.userData.style;return t.stroke===void 0||t.stroke==="none"?null:(i6.test(t.stroke)&&console.warn("THREE.SVGLoader: Gradient strokes are not supported."),new w0({color:new Ve().setStyle(t.stroke,Ta),opacity:t.strokeOpacity*(t.opacity||1),transparent:!0,side:mt,depthWrite:!1}))}static createShapes(e){return console.warn("SVGLoader: createShapes() is deprecated. Use shapePath.toShapes() instead."),e.toShapes()}static getStrokeStyle(e,t,i,r,s){return e=e!==void 0?e:1,t=t!==void 0?t:"#000",i=i!==void 0?i:"miter",r=r!==void 0?r:"butt",s=s!==void 0?s:4,{strokeColor:t,strokeWidth:e,strokeLineJoin:i,strokeLineCap:r,strokeMiterLimit:s}}static pointsToStroke(e,t,i,r){let s=[],o=[],l=[];if(n.pointsToStrokeWithBuffers(e,t,i,r,s,o,l)===0)return null;let a=new ct;return a.setAttribute("position",new st(s,3)),a.setAttribute("normal",new st(o,3)),a.setAttribute("uv",new st(l,2)),a}static pointsToStrokeWithBuffers(e,t,i,r,s,o,l,a){let c=new De,u=new De,d=new De,h=new De,f=new De,m=new De,E=new De,g=new De,p=new De,x=new De,M=new De,y=new De,w=new De,b=new De,v=new De,Q=new De,_=new De;i=i!==void 0?i:12,r=r!==void 0?r:.001,a=a!==void 0?a:0,e=ce(e);let T=e.length;if(T<2)return 0;let A=e[0].equals(e[T-1]),C,se=e[0],I,H=t.strokeWidth/2,ie=1/(T-1),k=0,X,ne,pe,xe,Fe=!1,ze=0,Pe=a*3,ue=a*2;me(e[0],e[1],c).multiplyScalar(H),g.copy(e[0]).sub(c),p.copy(e[0]).add(c),x.copy(g),M.copy(p);for(let L=1;L<T;L++){C=e[L],L===T-1?A?I=e[1]:I=void 0:I=e[L+1];let ee=c;if(me(se,C,ee),d.copy(ee).multiplyScalar(H),y.copy(C).sub(d),w.copy(C).add(d),X=k+ie,ne=!1,I!==void 0){me(C,I,u),d.copy(u).multiplyScalar(H),b.copy(C).sub(d),v.copy(C).add(d),pe=!0,d.subVectors(I,se),ee.dot(d)<0&&(pe=!1),L===1&&(Fe=pe),d.subVectors(I,C),d.normalize();let re=Math.abs(ee.dot(d));if(re>Number.EPSILON){let N=H/re;d.multiplyScalar(-N),h.subVectors(C,se),f.copy(h).setLength(N).add(d),Q.copy(f).negate();let te=f.length(),he=h.length();h.divideScalar(he),m.subVectors(I,C);let V=m.length();if(m.divideScalar(V),h.dot(Q)<he&&m.dot(Q)<V&&(ne=!0),_.copy(f).add(C),Q.add(C),ne){let G=pe?p:g,j=(_.x-G.x)*(Q.y-G.y)-(_.y-G.y)*(Q.x-G.x);(pe&&j<0||!pe&&j>0)&&Q.copy(G)}switch(xe=!1,ne?pe?(v.copy(Q),w.copy(Q)):(b.copy(Q),y.copy(Q)):P(),t.strokeLineJoin){case"bevel":B(pe,ne,X);break;case"round":oe(pe,ne),pe?O(C,y,b,X,0):O(C,v,w,X,1);break;default:let G=H*t.strokeMiterLimit/te;if(G<1)if(t.strokeLineJoin!=="miter-clip"){B(pe,ne,X);break}else oe(pe,ne),pe?(m.subVectors(_,y).multiplyScalar(G).add(y),E.subVectors(_,b).multiplyScalar(G).add(b),W(y,X,0),W(m,X,0),W(C,X,.5),W(C,X,.5),W(m,X,0),W(E,X,0),W(C,X,.5),W(E,X,0),W(b,X,0)):(m.subVectors(_,w).multiplyScalar(G).add(w),E.subVectors(_,v).multiplyScalar(G).add(v),W(w,X,1),W(m,X,1),W(C,X,.5),W(C,X,.5),W(m,X,1),W(E,X,1),W(C,X,.5),W(E,X,1),W(v,X,1));else ne?(pe?(W(p,k,1),W(g,k,0),W(_,X,0),W(p,k,1),W(_,X,0),W(Q,X,1)):(W(p,k,1),W(g,k,0),W(_,X,1),W(g,k,0),W(Q,X,0),W(_,X,1)),pe?b.copy(_):v.copy(_)):pe?(W(y,X,0),W(_,X,0),W(C,X,.5),W(C,X,.5),W(_,X,0),W(b,X,0)):(W(w,X,1),W(_,X,1),W(C,X,.5),W(C,X,.5),W(_,X,1),W(v,X,1)),xe=!0;break}}else P()}else P();!A&&L===T-1&&J(e[0],x,M,pe,!0,k),k=X,se=C,g.copy(b),p.copy(v)}if(!A)J(C,y,w,pe,!1,X);else if(ne&&s){let L=_,ee=Q;Fe!==pe&&(L=Q,ee=_),pe?(xe||Fe)&&(ee.toArray(s,0),ee.toArray(s,9),xe&&L.toArray(s,3)):(xe||!Fe)&&(ee.toArray(s,3),ee.toArray(s,9),xe&&L.toArray(s,0))}if(s){let L=[new De,new De,new De],ee=a*3;for(let re=ee;re<Pe;re+=9)L[0].set(s[re],s[re+1]),L[1].set(s[re+3],s[re+4]),L[2].set(s[re+6],s[re+7]),In.area(L)<0&&(s[re+3]=L[0].x,s[re+4]=L[0].y)}return ze;function me(L,ee,re){return re.subVectors(ee,L),re.set(-re.y,re.x).normalize()}function W(L,ee,re){s&&(s[Pe]=L.x,s[Pe+1]=L.y,s[Pe+2]=0,o&&(o[Pe]=0,o[Pe+1]=0,o[Pe+2]=1),Pe+=3,l&&(l[ue]=ee,l[ue+1]=re,ue+=2)),ze+=3}function O(L,ee,re,N,te){c.copy(ee).sub(L).normalize(),u.copy(re).sub(L).normalize();let he=Math.PI,V=c.dot(u);Math.abs(V)<1&&(he=Math.abs(Math.acos(V))),he/=i,d.copy(ee);for(let G=0,j=i-1;G<j;G++)h.copy(d).rotateAround(L,he),W(d,N,te),W(h,N,te),W(L,N,.5),d.copy(h);W(d,N,te),W(re,N,te),W(L,N,.5)}function P(){W(p,k,1),W(g,k,0),W(y,X,0),W(p,k,1),W(y,X,0),W(w,X,1)}function B(L,ee,re){ee?L?(W(p,k,1),W(g,k,0),W(y,X,0),W(p,k,1),W(y,X,0),W(Q,X,1),W(y,re,0),W(b,re,0),W(Q,re,.5)):(W(p,k,1),W(g,k,0),W(w,X,1),W(g,k,0),W(Q,X,0),W(w,X,1),W(w,re,1),W(Q,re,0),W(v,re,1)):L?(W(y,re,0),W(b,re,0),W(C,re,.5)):(W(w,re,1),W(v,re,0),W(C,re,.5))}function oe(L,ee){ee&&(L?(W(p,k,1),W(g,k,0),W(y,X,0),W(p,k,1),W(y,X,0),W(Q,X,1),W(y,k,0),W(C,X,.5),W(Q,X,1),W(C,X,.5),W(b,k,0),W(Q,X,1)):(W(p,k,1),W(g,k,0),W(w,X,1),W(g,k,0),W(Q,X,0),W(w,X,1),W(w,k,1),W(Q,X,0),W(C,X,.5),W(C,X,.5),W(Q,X,0),W(v,k,1)))}function J(L,ee,re,N,te,he){switch(t.strokeLineCap){case"round":te?O(L,re,ee,he,.5):O(L,ee,re,he,.5);break;case"square":if(te)c.subVectors(ee,L),u.set(c.y,-c.x),d.addVectors(c,u).add(L),h.subVectors(u,c).add(L),N?(d.toArray(s,3),h.toArray(s,0),h.toArray(s,9)):(d.toArray(s,3),l[7]===1?h.toArray(s,9):d.toArray(s,9),h.toArray(s,0));else{c.subVectors(re,L),u.set(c.y,-c.x),d.addVectors(c,u).add(L),h.subVectors(u,c).add(L);let V=s.length;N?(d.toArray(s,V-3),h.toArray(s,V-6),h.toArray(s,V-12)):(h.toArray(s,V-6),d.toArray(s,V-3),h.toArray(s,V-12))}break;default:break}}function ce(L){let ee=!1;for(let N=1,te=L.length-1;N<te;N++)if(L[N].distanceTo(L[N+1])<r){ee=!0;break}if(!ee)return L;let re=[];re.push(L[0]);for(let N=1,te=L.length-1;N<te;N++)L[N].distanceTo(L[N+1])>=r&&re.push(L[N]);return re.push(L[L.length-1]),re}}},i6=/^\s*url\(\s*(?:["']\s*)?#([^)'"\s]+)(?:\s*["'])?\s*\)\s*$/;function fg(n,e,t=256){if(!n||!Array.isArray(n.stops)||n.stops.length===0)return null;let i=e.userData.transform,r=n.gradientUnits==="objectBoundingBox",s=null;if(r&&(s=pg(e,i),s===null))return null;function o(d,h,f){f.set(d,h,1),n.gradientTransform&&f.applyMatrix3(n.gradientTransform),r&&f.set(s.minX+f.x*s.width,s.minY+f.y*s.height,1),i&&f.applyMatrix3(i)}let l=document.createElement("canvas"),a;if(n.type==="linearGradient"){l.width=t,l.height=1;let d=l.getContext("2d"),h=d.createLinearGradient(0,0,t,0);r6(h,n.stops),d.fillStyle=h,d.fillRect(0,0,t,1);let f=new R,m=new R;o(n.x1,n.y1,f),o(n.x2,n.y2,m);let E=m.x-f.x,g=m.y-f.y,p=E*E+g*g||1e-20,x=E/p,M=g/p,y=-(x*f.x+M*f.y);a=new yt().set(x,M,y,0,0,.5,0,0,1)}else{let d=n.cx,h=n.cy,f=n.fx,m=n.fy,E=n.r;if(n.gradientTransform){let Q=new R;Q.set(d,h,1).applyMatrix3(n.gradientTransform),d=Q.x,h=Q.y,Q.set(f,m,1).applyMatrix3(n.gradientTransform),f=Q.x,m=Q.y}if(r&&(d=s.minX+d*s.width,h=s.minY+h*s.height,f=s.minX+f*s.width,m=s.minY+m*s.height,E=E*Math.sqrt((s.width*s.width+s.height*s.height)/2)),E<=0)return null;l.width=t,l.height=t;let g=l.getContext("2d"),p=d-E,x=h-E,M=2*E,y=t/M;g.setTransform(y,0,0,y,-p*y,-x*y);let w=g.createRadialGradient(f,m,0,d,h,E);r6(w,n.stops),g.fillStyle=w,g.fillRect(p,x,M,M);let b=i?i.clone().invert():new yt;a=new yt().set(1/M,0,-p/M,0,1/M,-x/M,0,0,1).multiply(b)}let c=new Q0(l);c.colorSpace=Ta,c.flipY=!1,c.matrixAutoUpdate=!1,c.matrix=a;let u=n.spreadMethod==="reflect"?Ms:n.spreadMethod==="repeat"?an:K0;return c.wrapS=u,c.wrapT=u,c}function pg(n,e){let t=e?e.clone().invert():null,i=new De,r=new Fs;for(let s of n.subPaths)for(let o of s.getPoints())i.copy(o),t&&i.applyMatrix3(t),r.expandByPoint(i);return r.isEmpty()?null:{minX:r.min.x,minY:r.min.y,width:r.max.x-r.min.x,height:r.max.y-r.min.y}}function r6(n,e){let t=new Ve;for(let i of e){let r=i.color;if(i.opacity<1){t.setStyle(i.color,Ta);let s=/rgb\(([^)]+)\)/.exec(t.getStyle(Ta));s&&(r=`rgba(${s[1]},${i.opacity})`)}n.addColorStop(Math.max(0,Math.min(1,i.offset)),r)}}var mg=new nl;function vg(n){return mg.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${n}"/></svg>`).paths.flatMap(t=>t.toShapes(!0))}function Mr(n,{size:e=1,depth:t=.18,bevel:i=.035,segments:r=4,curveSegments:s=7,inset:o=.8}={}){let[l,a,c,u]=n.box,d=e/(u-a),h=(l+c)/2,f=(a+u)/2;return n.letters.map(m=>{let E=vg(m.d),g=new En(E,{depth:t/d,bevelEnabled:i>0,bevelThickness:i/d,bevelSize:i/d*.8,bevelOffset:-(i/d)*.8*o,bevelSegments:r,curveSegments:s});g.scale(d,-d,-d),g.translate(-h*d,f*d,t/2),g.computeBoundingBox();let p=g.boundingBox,x=new R((p.min.x+p.max.x)/2,(p.min.y+p.max.y)/2,0);return g.translate(-x.x,-x.y,0),g.computeVertexNormals(),{geo:g,center:x,width:p.max.x-p.min.x,height:p.max.y-p.min.y,ch:m.ch}})}function il(n,e=160){let t=new Float32Array(e*2*3),i=new Float32Array(e*2*3),r=new Float32Array(e*2*3),s=new Float32Array(e*2*2),o=[];for(let E=0;E<e-1;E++){let g=E*2;o.push(g,g+1,g+2,g+1,g+3,g+2)}for(let E=0;E<e;E++)s.set([0,E/(e-1),1,E/(e-1)],E*4);let l=new ct;l.setAttribute("position",new ut(t,3).setUsage(T0)),l.setAttribute("normal",new ut(i,3).setUsage(T0)),l.setAttribute("aT",new ut(r,3).setUsage(T0)),l.setAttribute("uv",new ut(s,2)),l.setIndex(o);let a=new Ae(l,n);a.frustumCulled=!1;let c=Array.from({length:e},()=>new R),u=new R,d=new R,h=new R,f=new R(0,1,0),m=new R;return{mesh:a,n:e,build(E,g,p){for(let x=0;x<e;x++)E(x,c[x]);for(let x=0;x<e;x++){let M=c[Math.max(0,x-1)],y=c[Math.min(e-1,x+1)];u.subVectors(y,M),u.lengthSq()<1e-12&&u.set(1,0,0),u.normalize();let w=p?p(x,m):f;d.crossVectors(u,w),d.lengthSq()<1e-10&&d.set(0,0,1),d.normalize(),h.crossVectors(d,u).normalize();let b=g(x)/2,v=c[x];t.set([v.x-d.x*b,v.y-d.y*b,v.z-d.z*b,v.x+d.x*b,v.y+d.y*b,v.z+d.z*b],x*6),i.set([h.x,h.y,h.z,h.x,h.y,h.z],x*6),r.set([u.x,u.y,u.z,u.x,u.y,u.z],x*6)}l.attributes.position.needsUpdate=!0,l.attributes.normal.needsUpdate=!0,l.attributes.aT.needsUpdate=!0}}}var gg=`
uniform float uTime, uScale, uA, uSize, uFall, uSway, uH, uNear;
uniform vec3 uBox0, uBox1, uHole0, uHole1;
attribute vec4 aSeed;
varying float vA;
varying float vSeed;
void main(){
  vec3 p = position;
  float t = uTime;
  vec3 sz = uBox1 - uBox0;
  p.y = uBox0.y + mod(p.y - uBox0.y - t * uFall * (0.6 + aSeed.w * 0.8), sz.y);
  p.x += sin(t * (0.4 + aSeed.x) + aSeed.y * 6.28) * uSway;
  p.z += cos(t * (0.3 + aSeed.y) + aSeed.x * 6.28) * uSway * 0.7;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(-mv.z, 0.01);
  gl_PointSize = clamp(aSeed.z * uSize * uScale / d, 1.0, 96.0);
  float edge = smoothstep(0.0, 0.08, (p.y - uBox0.y) / sz.y) * smoothstep(1.0, 0.85, (p.y - uBox0.y) / sz.y);
  vA = uA * edge * smoothstep(uNear * 0.08, uNear, d) * (0.55 + 0.45 * sin(t * (1.0 + aSeed.w * 2.0) + aSeed.x * 30.0) * uH + 0.45 * (1.0 - uH));
  if (all(greaterThan(p, uHole0)) && all(lessThan(p, uHole1))) vA = 0.0;
  vSeed = aSeed.x;
}
`,xg=`
uniform vec3 uCol, uCol2;
uniform float uSoft;
varying float vA;
varying float vSeed;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  float a = mix(1.0 - smoothstep(0.55, 1.0, r), exp(-r * r * 3.0), uSoft);
  a *= vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(uCol, uCol2, vSeed) * a, a);
}
`;function br(n,e,t,i={}){let r=xt(i.seed||7),s=new Float32Array(n*3),o=new Float32Array(n*4);for(let d=0;d<n;d++)s.set([e[0]+r()*(t[0]-e[0]),e[1]+r()*(t[1]-e[1]),e[2]+r()*(t[2]-e[2])],d*3),o.set([r(),r(),(i.sizeMin??.6)+Math.pow(r(),i.sizePow??2)*(i.sizeVar??1.4),r()],d*4);let l=new ct;l.setAttribute("position",new ut(s,3)),l.setAttribute("aSeed",new ut(o,4));let a={uTime:{value:0},uScale:{value:500},uA:{value:1},uSize:{value:i.size??.02},uFall:{value:i.fall??.3},uSway:{value:i.sway??.2},uH:{value:i.twinkle??0},uSoft:{value:i.soft??.5},uNear:{value:i.near??.6},uBox0:{value:new R(...e)},uBox1:{value:new R(...t)},uHole0:{value:new R(...i.hole?i.hole[0]:[1e5,1e5,1e5])},uHole1:{value:new R(...i.hole?i.hole[1]:[1e5,1e5,1e5])},uCol:{value:new Ve(i.color||"#ffffff")},uCol2:{value:new Ve(i.color2||i.color||"#ffffff")}},c=new Ye({uniforms:a,vertexShader:gg,fragmentShader:xg,transparent:!0,depthWrite:!1,blending:i.additive?Lt:bn,blendSrc:W0,blendDst:Ei}),u=new d0(l,c);return u.frustumCulled=!1,u.renderOrder=i.order??12,{object:u,u:a,setCount(d){l.setDrawRange(0,Math.min(n,d))},update(d,h,f=1){a.uTime.value=d,a.uScale.value=h,a.uA.value=f,u.visible=f>.002}}}function Aa(n=.01,e=16){let t=[],i=(f,m,E=0)=>Array.from({length:e},(g,p)=>{let x=(p+E)/e*Math.PI*2;return[Math.cos(x)*f,m,Math.sin(x)*f]}),r=i(n*.53,n*.34),s=i(n*.8,n*.2,.5),o=i(n,n*.03),l=i(n,-n*.03),a=i(n*.58,-n*.42,.5),c=[0,n*.34,0],u=[0,-n*.86,0],d=(f,m,E)=>t.push(...f,...m,...E);for(let f=0;f<e;f++){let m=(f+1)%e;d(c,r[m],r[f]),d(r[f],r[m],s[f]),d(r[m],s[m],s[f]),d(s[f],s[m],o[m]),d(s[f],o[m],o[f]),d(o[f],o[m],l[m]),d(o[f],l[m],l[f]),d(l[f],l[m],a[f]),d(l[m],a[m],a[f]),d(a[f],a[m],u)}let h=new ct;return h.setAttribute("position",new st(t,3)),h.setAttribute("uv",new st(new Float32Array(t.length/3*2),2)),h.computeVertexNormals(),h}function a0(n,e,t){let i=document.createElement("canvas");i.width=n,i.height=e;let r=i.getContext("2d",{willReadFrequently:!0});return t&&t(r,n,e),i}function S0(n){let e=n.getContext("2d").getImageData(0,0,n.width,n.height).data,t=new Float32Array(n.width*n.height);for(let i=0;i<t.length;i++)t[i]=e[i*4+3]/255;return t}function zn(n,e,t,i){if(i<1)return n;/* 半徑不是整數時，下面的算法一開始就會讀到小數位置（拿到 undefined），整張都變成 NaN（之後轉成 0）。結果一樣，直接填，不用一格一格慢慢算（哥德主題 1024×1416 那張要算好幾秒，開場整頁卡住）。整數半徑照原本的順序算（結果逐格相同），只是不再每一格呼叫一次小函式，快三、四倍。 */if(i%1&&n.length>1)return n.fill(NaN);let r=new Float32Array(n.length),s=(o,l,a)=>{let c=a?e:t,u=a?t:e,k=a?1:e,w=2*i+1;for(let d=0;d<u;d++){let b=a?d*e:d,h=0;for(let m=-i;m<=i;m++)h+=o[b+Math.min(c-1,Math.max(0,m))*k];for(let m=0;m<c;m++){l[b+m*k]=h/w;let p=m+i+1,q=m-i;h+=o[b+(p<c-1?p:c-1)*k]-o[b+(q>0?q:0)*k]}}};for(let o=0;o<3;o++)s(n,r,!0),s(r,n,!1);return n}function fn(n,e,t,i={}){let r=new Uint8Array(n*e*4),s=(a,c,u)=>a===void 0?u:typeof a=="number"?a:a[c];for(let a=0;a<n*e;a++)r[a*4]=Math.min(255,s(t.r,a,0)*255),r[a*4+1]=Math.min(255,s(t.g,a,0)*255),r[a*4+2]=Math.min(255,s(t.b,a,0)*255),r[a*4+3]=Math.min(255,s(t.a,a,1)*255);let o=new Uint8Array(r.length);for(let a=0;a<e;a++)o.set(r.subarray((e-1-a)*n*4,(e-a)*n*4),a*n*4);let l=new Ur(o,n,e,Bn);return l.generateMipmaps=!0,l.minFilter=X0,l.magFilter=M0,l.wrapS=l.wrapT=i.repeat?an:K0,l.anisotropy=8,l.needsUpdate=!0,l.image.width=n,l.image.height=e,l}function pn(n,e,t,i,r,s={}){let[o,l,a,c]=e.box,u=r/(c-l);n.save(),n.translate(t-(o+a)/2*u,i-(l+c)/2*u),n.scale(u,u);for(let d of e.letters){let h=new Path2D(d.d);s.stroke?(n.lineWidth=s.stroke/u,n.stroke(h)):n.fill(h)}return n.restore(),(a-o)*u}function $i(n,e,t,{leaves:i=6,width:r=2,leaf:s=12,bud:o=0}={}){let[l,a,c,u]=e,d=h=>{let f=1-h;return[f*f*f*l[0]+3*f*f*h*a[0]+3*f*h*h*c[0]+h*h*h*u[0],f*f*f*l[1]+3*f*f*h*a[1]+3*f*h*h*c[1]+h*h*h*u[1]]};n.lineCap="round",n.beginPath();for(let h=0;h<=40;h++){let f=d(h/40);h?n.lineTo(f[0],f[1]):n.moveTo(f[0],f[1])}n.lineWidth=r,n.stroke();for(let h=1;h<=i;h++){let f=h/(i+1),m=d(f),E=d(Math.min(1,f+.01)),g=Math.atan2(E[1]-m[1],E[0]-m[0])+(h%2?1:-1)*(.7+t()*.4),p=s*(1-f*.4)*(.8+t()*.4);n.save(),n.translate(m[0],m[1]),n.rotate(g),n.beginPath(),n.moveTo(0,0),n.quadraticCurveTo(p*.5,-p*.32,p,0),n.quadraticCurveTo(p*.5,p*.32,0,0),n.fill(),n.restore()}for(let h=0;h<o;h++){let f=d(.35+h*.5/Math.max(1,o));n.beginPath(),n.arc(f[0],f[1],s*.38,0,Math.PI*2),n.fill()}}function to(n,e,t,i,r,s=3){n.save(),n.translate(e,t);for(let o=s;o>=1;o--){let l=3+o*2,a=i*o/s;for(let c=0;c<l;c++){let u=c/l*Math.PI*2+o*.6;n.save(),n.rotate(u),n.beginPath(),n.moveTo(0,0),n.bezierCurveTo(a*.55,-a*.15,a*1,a*.35,a*.2,a*.75),n.bezierCurveTo(-a*.2,a*.5,-a*.15,a*.2,0,0),n.stroke(),n.restore()}}n.beginPath(),n.arc(0,0,i*.12,0,Math.PI*2),n.fill(),n.restore()}var en={top:4.12,starY:4.42,base:.3},Ra=n=>1.58*Math.pow(Rt(1-(n-en.base)/(en.top-en.base+.1),0,1),.93);function yg(){let t=xt(9),i=a0(256,128),r=a0(256,128),s=i.getContext("2d"),o=r.getContext("2d");s.lineCap=o.lineCap="round";let l=h=>64+Math.sin(h/256*3)*4;s.strokeStyle="rgba(80,0,0,1)",s.lineWidth=3.2,s.beginPath(),s.moveTo(6,l(6));for(let h=6;h<=246;h+=8)s.lineTo(h,l(h));s.stroke();for(let h=10;h<244;h+=2.6){let f=h/256,m=(34+t()*12)*(1-f*.42);for(let E of[-1,1]){let g=E*(.62+t()*.38)-.35*E*f,p=Math.cos(g*.9)*m*.62+m*.18,x=Math.sin(g)*m,M=h,y=l(h),w=M+p,b=y+x,v=Math.floor((.35+t()*.45+f*.25)*255);s.strokeStyle=`rgba(${v},0,0,1)`,s.lineWidth=2+t()*.9,s.beginPath(),s.moveTo(M,y),s.quadraticCurveTo(M+p*.5,y+x*.55+2,w,b),s.stroke();let Q=(E<0?.75:.35)*(.5+t()*.5);o.strokeStyle=`rgba(255,255,255,${Q})`,o.lineWidth=2.2,o.beginPath(),o.moveTo(M+p*.62,y+x*.62),o.lineTo(w,b),o.stroke()}}let a=S0(i),c=new Float32Array(256*128),u=S0(r),d=s.getImageData(0,0,256,128).data;for(let h=0;h<256*128;h++)c[h]=d[h*4]/255;return fn(256,128,{r:c,g:u,a})}var Qg=`
attribute vec4 aT;     // ao, tint, height, phase
uniform float uTime, uSway, uKick, uMirror;
uniform vec4 uLamp[12];
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying vec3 vNv;
varying vec4 vT;
varying float vLamp;
void main(){
  vec4 p = instanceMatrix * vec4(position, 1.0);
  // the lamps on the strings, summed once per card
  vec3 c0 = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
  vec3 nb = normalize(vec3(c0.x, 0.0, c0.z) + vec3(0.0, 0.3, 0.0));
  float lamp = 0.0;
  for (int i = 0; i < 12; i++){
    vec3 lp = uLamp[i].xyz; lp.y *= 1.0 - 2.0 * uMirror;
    vec3 l = lp - c0;
    float dd = dot(l, l);
    lamp += uLamp[i].w / (1.0 + dd * 9.0) * (max(dot(nb, l * inversesqrt(dd + 1e-5)), 0.0) * 0.75 + 0.25);
  }
  vLamp = lamp;
  float r = length(p.xz);
  // the boughs breathe; the ornaments landing set them swinging a little more
  float sw = (uSway + uKick * 2.5) * (0.2 + r * 0.45) * (0.35 + uv.x * 0.65);
  p.x += sin(uTime * 1.05 + aT.w * 6.28 + p.y * 0.7) * sw * 0.018;
  p.z += cos(uTime * 0.85 + aT.w * 4.1) * sw * 0.014;
  p.y += sin(uTime * 1.6 + aT.w * 9.0) * sw * 0.01;
  vec4 wp = modelMatrix * p;
  vW = wp.xyz; vUv = uv; vT = aT;
  vN = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * vec3(0.0, 0.0, 1.0)));
  vNv = normalize(mat3(modelMatrix) * vec3(p.x, (p.y - 1.8) * 0.12 + 0.45 * r, p.z));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,Eg=`
${dn}
${St}
uniform sampler2D tTwig;
uniform vec3 uG0, uG1, uFrost, uGold, uNight;
uniform float uLit, uFlow, uFlowY, uFade, uGlow, uMirror;
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying vec3 vNv;
varying vec4 vT;
varying float vLamp;
float hash3(vec3 p){ return fract(sin(dot(p, vec3(17.1, 113.7, 291.3))) * 43758.5453); }
void main(){
  vec4 tx = texture2D(tTwig, vUv);
  vec2 d = fwidth(vUv * vec2(256.0, 128.0));
  float lod = log2(max(max(d.x, d.y), 1.0));
  float cover = tx.a * (1.0 + lod * 0.45);
  if (cover < 0.16) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 Nc = vN * (dot(vN, V) < 0.0 ? -1.0 : 1.0);
  vec3 N = normalize(mix(Nc, vNv, 0.62));
  float ao = vT.x;
  vec3 base = mix(uG0, uG1, tx.r) * (1.0 + vT.y * 0.2);
  float frost = tx.g * (0.55 + 0.45 * smoothstep(-0.2, 0.6, N.y));
  base = mix(base, uFrost, frost * 0.42);
  // night through the glass; the lamps on the strings; the key that grows as the tree lights up
  vec3 amb = mix(uNight * 0.35, uNight, 0.5 + 0.5 * N.y) * (0.35 + 0.65 * ao);
  float lamp = vLamp;
  float key = max(dot(N, uKeyDir), 0.0) * 0.6 + 0.4 * max(dot(N, uKeyDir) * 0.5 + 0.5, 0.0);
  vec3 c = base * (amb + uKeyCol * key * uLightAmt * 0.6 * mix(0.25, 1.0, ao) + uGold * lamp * mix(0.45, 1.0, ao));
  // light pours down from the star, then the whole tree keeps a warm inner glow
  float band = exp(-pow((vW.y * (1.0 - 2.0 * uMirror) - uFlowY) * 2.6, 2.0)) * uFlow;
  c += uGold * base * (band * 4.0 + uGlow * (0.25 + 0.75 * (1.0 - ao)) * 0.9);
  c += uGold * frost * (band * 1.2 + uGlow * 0.3) * 0.35;
  // frost glints
  float g = hash3(floor(vW * 260.0));
  c += vec3(0.85, 0.9, 1.0) * step(0.985, g) * frost * pow(max(dot(reflect(-V, N), uKeyDir), 0.0), 6.0) * (0.6 + uGlow) * 2.0;
  c += uRimCol * pow(1.0 - max(dot(Nc, V), 0.0), 3.0) * 0.08 * ao;
  float fd = smoothstep(uFogNear, uFogFar, length(cameraPosition - vW));
  c = mix(c, uFogCol, fd);
  gl_FragColor = vec4(c * uFade, smoothstep(0.16, 0.5, cover) * uFade);
}
`;function o6(n,e,t=5){let i=xt(t),r=Rt(.4+e*.6,.45,1),s=1/Math.sqrt(r),o=[],l=[],a=(A,C,se,I,H,ie,k)=>{i()>r||o.push({p:A,dir:C,roll:se,len:I*Math.sqrt(s),wid:H*Math.sqrt(s),ao:ie,tint:i()*2-1,h:k,ph:i()})},c=40;for(let A=0;A<c;A++){let C=A/(c-1),se=en.base+Math.pow(C,.9)*(en.top-en.base-.28)+(i()-.5)*.05,I=Ra(se)*(.88+i()*.24),H=Math.max(5,Math.round(12-C*7+i()*2)),ie=A*2.39996+i();for(let k=0;k<H;k++){let X=ie+k/H*Math.PI*2+(i()-.5)*.4,ne=I*(.9+i()*.2),pe=(.1+(1-C)*.26)*(.75+i()*.5),xe=Math.cos(X),Fe=Math.sin(X),ze=W=>{let O=.04+W*ne,P=-Math.sin(W*Math.PI*.85)*pe*ne*.42+Math.pow(W,3)*ne*.13-W*ne*(.06+.1*(1-C));return new R(xe*O,se+P,Fe*O)},Pe=.075/Math.max(ne,.2),ue=0;for(let W=.16;W<=1;W+=Pe,ue++){let O=ze(W),B=ze(Math.min(1,W+.02)).sub(O).normalize(),oe=.28+.72*Math.pow(W,.8)*(.75+.25*i());if(a(O,B,(i()-.5)*.7+(i()<.3?1.2:0),.34*(1-W*.25),.2,oe,se),ue%2===0&&W<.94)for(let J of[-1,1]){let ce=J*(.7+i()*.45),L=B.clone().applyAxisAngle(new R(0,1,0),ce);L.y-=.12+i()*.1,a(O.clone(),L.normalize(),(i()-.5)*.8,(.24+i()*.12)*(1-W*.3),.17,oe*.92,se)}}for(let W=0;W<3;W++){let O=.05+i()*.35,P=ze(O),B=new R(i()-.5,(i()-.5)*.6,i()-.5).normalize();a(P,B,i()*3,.28,.16,.12+i()*.15,se)}let me=ze(1);l.push({p:me,az:X,y:se,out:new R(xe,.1,Fe).normalize()})}}for(let A=0;A<14;A++){let C=A*2.4,se=en.top-.42+i()*.3,I=new R(Math.cos(C)*.03,se,Math.sin(C)*.03),H=new R(Math.cos(C)*.35,1,Math.sin(C)*.35).normalize();a(I,H,i()*3,.26,.14,.8,se)}for(let A=o.length-1;A>0;A--){let C=Math.floor(i()*(A+1));[o[A],o[C]]=[o[C],o[A]]}let u=new rt(1,1);u.translate(.5,0,0);let d=yg(),h={...n,tTwig:{value:d},uTime:{value:0},uSway:{value:.35},uKick:{value:0},uG0:{value:new Ve("#08160F")},uG1:{value:new Ve("#1F3A2A")},uFrost:{value:new Ve("#C9D8E2")},uGold:{value:new Ve("#F2C98A")},uNight:{value:new Ve("#22344A")},uLamp:{value:Array.from({length:12},()=>new Ut(0,-50,0,0))},uLit:{value:0},uFlow:{value:0},uFlowY:{value:5},uFade:{value:1},uGlow:{value:0},uMirror:{value:0}};delete h.__points;let f=new Ye({uniforms:h,vertexShader:Qg,fragmentShader:Eg,side:mt,transparent:!0,depthWrite:!0}),m=new s0(u,f,o.length),E=new Float32Array(o.length*4),g=new Mt,p=new n0,x=new n0,M=new R(1,0,0),y=new R,w=new R,b=new Mt;o.forEach((A,C)=>{y.crossVectors(new R(0,1,0),A.dir),y.lengthSq()<1e-6&&y.set(0,0,1),y.normalize(),w.crossVectors(A.dir,y).normalize(),b.makeBasis(A.dir,y,w),p.setFromRotationMatrix(b),x.setFromAxisAngle(M,A.roll),p.multiply(x),g.compose(A.p,p,new R(A.len,A.wid,1)),m.setMatrixAt(C,g),E.set([A.ao,A.tint,A.h,A.ph],C*4)}),u.setAttribute("aT",new N0(E,4)),m.frustumCulled=!1;let v=f.clone();v.uniforms={...h,uMirror:{value:1},uFade:{value:.5}};let Q=new s0(u,v,o.length);Q.instanceMatrix=m.instanceMatrix,Q.frustumCulled=!1;let _=new Ae(new i0(.018,.12,en.top+.1,10,1),null);_.position.y=(en.top+.1)/2;let T={mesh:m,mirror:Q,mirMat:v,bark:_,uniforms:h,tips:l,count:o.length,mirrorShare:1,setDetail(A){let C=Rt(.4+A*.6,.45,1)/r;m.count=Math.min(o.length,Math.round(o.length*Math.min(1,C))),Q.count=Math.round(m.count*T.mirrorShare)}};return T}function a6(n,e=8){let t=xt(e),i=[];for(let r=0;r<n;r++){let s=r/(n-1),o=.42+s*(en.top-.62)+(t()-.5)*.12,l=s*7.2*Math.PI*2+(t()-.5)*.5,a=Ra(o)*(.8+t()*.17)+.02;i.push({p:new R(Math.cos(l)*a,o,Math.sin(l)*a),u:s,ph:t()*6.28,warm:t()})}return i}function s6(n,e=32){return new gn(n.map(([t,i])=>new De(t,i)),e)}function l6(){let n=new zr(.058,1),e=s6([[0,0],[.012,-.012],[.026,-.04],[.033,-.07],[.03,-.092],[.018,-.106],[0,-.111]],28),t=s6([[0,.004],[.012,.002],[.017,-.01],[.022,-.035],[.032,-.062],[.046,-.08],[.05,-.088],[.044,-.09],[0,-.084]],32);t.computeVertexNormals();let i=[],r=(u,d,h,f,m=1,E=1,g=1)=>{let p=new Kt(u,18,14);p.scale(m,E,g),p.translate(d,h,f),i.push(p)};r(.034,0,-.068,0,1,1.15,.9),r(.027,0,-.022,0),r(.011,-.02,0,0),r(.011,.02,0,0),r(.012,0,-.026,.023,1,.8,1),r(.012,-.033,-.06,.008,.8,1.3,.8),r(.012,.033,-.06,.008,.8,1.3,.8),r(.013,-.018,-.1,.014,1,.9,1.2),r(.013,.018,-.1,.014,1,.9,1.2);let s=hn(i.map(u=>u.toNonIndexed()));s.computeVertexNormals();let o=[];for(let u=0;u<6;u++){let d=u/6*Math.PI*2,h=new Zt(.075,.009,.006);h.translate(.0375,0,0);let f=new Zt(.024,.007,.005);f.translate(.012,0,0),f.rotateZ(.8),f.translate(.042,0,0);let m=f.clone();m.scale(1,-1,1);let E=new Zt(.016,.006,.005);E.translate(.008,0,0),E.rotateZ(.8),E.translate(.06,0,0);let g=E.clone();g.scale(1,-1,1);for(let p of[h,f,m,E,g])p.rotateZ(d),o.push(p.toNonIndexed())}let l=hn(o);l.translate(0,-.082,0);let a=new Kt(.05,28,18);a.translate(0,-.056,0),n.translate(0,-.064,0);let c=new i0(.011,.011,.014,14);return c.translate(0,-.004,0),{ball:n,pearl:e,bell:t,bear:s,flake:l,velvet:a,cap:c}}function c6(n=.24){let e=[];for(let l=0;l<16;l++){let a=l/16*Math.PI*2+Math.PI/2,c=l%2===0?l%4===0?n:n*.78:n*.34;e.push([Math.cos(a)*c,Math.sin(a)*c])}let i=[],r=[0,0,n*.32],s=[0,0,-n*.32];for(let l=0;l<16;l++){let a=e[l],c=e[(l+1)%16];i.push(...r,a[0],a[1],0,c[0],c[1],0),i.push(...s,c[0],c[1],0,a[0],a[1],0)}let o=new ct;return o.setAttribute("position",new st(i,3)),o.computeVertexNormals(),o.setAttribute("uv",new st(new Float32Array(i.length/3*2),2)),o}
var hc=n=>1-Math.pow(1-n,3);function no(n,e,t){let[i,r,s,o]=n.box,l=(o-r)*.08;return`<svg class="tb-svg" viewBox="${i-l} ${r-l} ${s-i+l*2} ${o-r+l*2}" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="${t}" gradientUnits="userSpaceOnUse" x1="0" y1="${r}" x2="0" y2="${o}">${e.map((a,c)=>`<stop offset="${(c/(e.length-1)).toFixed(2)}" stop-color="${a}"/>`).join("")}</linearGradient></defs>
    <g fill="url(#${t})">${n.letters.map(a=>`<path d="${a.d}"/>`).join("")}</g></svg>`}function io(n,e){let t=document.createElement("div");t.className="tbrand tb-"+e.id,t.setAttribute("aria-hidden","true");let i=E=>`<div class="tb-line ${E.cls}">${E.fx==="chars"?[...E.text].map(g=>`<span>${g===" "?"&nbsp;":g}</span>`).join(""):E.text}</div>`;t.innerHTML=`<div class="tb-stage">${e.lines.filter(E=>E.pos==="above").map(i).join("")}<div class="tb-mark">${e.svg||""}</div>${e.lines.filter(E=>E.pos!=="above").map(i).join("")}</div>`,n.append(t);let r=t.querySelector(".tb-stage"),s=t.querySelector(".tb-mark"),o=t.querySelector(".tb-svg"),l=[...e.lines.filter(E=>E.pos==="above"),...e.lines.filter(E=>E.pos!=="above")],a=[...t.querySelectorAll(".tb-line")].map((E,g)=>({n:E,l:l[g],chars:[...E.querySelectorAll("span")]})),c=(E,g,p)=>{E.style[g]!==p&&(E.style[g]=p)},u=!1,d=!0,h=0,f=0;return{el:t,set webgl(E){d=E},get markAlpha(){return h},markRect(){return u&&h>.01?s.getBoundingClientRect():null},update(E,g,p,x){let M=E>0?He(e.show[0]-.25,e.show[0],E):0;if(M<=.001){u&&(u=!1,t.style.visibility="hidden"),h=0;return}u||(u=!0,t.style.visibility="visible"),g!==f&&(f=g,c(s,"width",e.width(g,p).toFixed(1)+"px"),c(s,"height",(e.width(g,p)/e.aspect).toFixed(1)+"px"));let y=Ke(e.rest-.35,e.rest+.75,E),w=1,b=e.y(g,p),v=M;if(y>0){let T=x&&x(),A=T&&T.width>0?T.top:p*.18,C=A-18,se=s.offsetHeight||60,I=Rt(C*.62/se,0,.62);w=tt(1,I,y),b=tt(b,Math.max(14+se*I*.5,A*.5),y),v*=I<.16?1-y:1}c(t,"opacity",v.toFixed(3));let Q=r.offsetHeight||0,_=s.offsetTop+s.offsetHeight/2;c(r,"transform",`translate(-50%, 0) translate(${(g/2).toFixed(1)}px, ${(b-_*w).toFixed(1)}px) scale(${w.toFixed(4)})`),h=v*He(e.markAt-.2,e.markAt+.2,E),o&&c(o,"opacity",d?"0":String(hc(He(e.markAt,e.markAt+1,E))));for(let{n:T,l:A,chars:C}of a){let se=A.keep?1:1-He(e.rest-.5,e.rest-.05,E),I=hc(He(A.t[0],A.t[1],E));if(A.fx==="chars"){C.forEach((H,ie)=>{let k=hc(He(A.t[0]+ie*(A.stagger||.04),A.t[0]+ie*(A.stagger||.04)+.5,E));c(H,"opacity",(k*se).toFixed(3)),c(H,"filter",k<1?`blur(${((1-k)*4).toFixed(1)}px)`:"")});continue}if(c(T,"opacity",(I*se).toFixed(3)),A.fx==="track"){let H=tt(A.from??1.2,A.to??.6,I);c(T,"letterSpacing",H.toFixed(3)+"em"),c(T,"paddingLeft",H.toFixed(3)+"em")}c(T,"filter",I<1?`blur(${((1-I)*(A.fx==="rise"?3:6)).toFixed(1)}px)`:""),c(T,"transform",A.fx==="rise"?`translateY(${((1-I)*8).toFixed(1)}px)`:"")}}}}
return {$i, Aa, Er, Je, Js, Ks, Mr, Qr, Ra, S0, Yi, a0, a6, br, c6, dn, en, eo, fn, il, io, js, l6, no, o6, pn, to, zn};
}
