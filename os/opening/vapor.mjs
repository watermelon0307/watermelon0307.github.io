// Original vapor renderer. Share the entry engine without importing a second copy.
export function create({Ae,D0,De,Ei,En,H0,He,Hn,J0,Jr,Ke,Kt,Lt,M0,Mn,Mt,N0,Nn,On,Q0,R,St,T0,Ut,Ve,Vr,Vs,W0,X0,Xr,Ye,Zt,ai,an,b0,bn,ct,d0,fr,gn,h0,hn,hr,i0,j0,jt,k0,l0,ln,mr,mt,n0,o0,ot,p0,pr,q0,q5,qt,rt,s0,st,tt,ut,w0,wi,xt}) {
var wn={night:"#171124",plum:"#53416E",lav:"#9683C5",lilac:"#C3B5E9",pink:"#E5B1D5",pearl:"#F7DDEB",sky:"#A9D9E9",milk:"#F5F1FA",marble:"#F3EEF2",peach:"#F6C9C4"},c0={};for(let n in wn)c0["v"+n[0].toUpperCase()+n.slice(1)]={value:new Ve(wn[n])};var m0=Object.keys(c0).map(n=>`uniform vec3 ${n};`).join(`
`),g9={night:"#171124",abyss:"#211830",sea:"#2E2342",indigo:"#53416E",silk:"#9683C5",glow:"#C3B5E9",silver:"#EFE6F4",crystal:"#F5F1FA",pearl:"#F7DDEB",azNight:"#171124",azDeep:"#53416E",azCobalt:"#9683C5",azSapphire:"#C3B5E9",azIce:"#A9D9E9",azGlow:"#F7DDEB",mSilver:"#F7DDEB",mLight:"#F5F1FA"};var Tt={groove:5.11,drop:6.78,iri:10.11,brand:13.44,mark:16.77,login:20.11},R0=3.3,xa=new R(0,26,-250),ec=46,Kn=xa.clone().normalize(),ub=new R(0,.4,.29),x9=new R(0,1.1,-19.6),zm=new j0([[0,.56,.6,.36],[1.25,.3,.52,.8],[2.25,.02,.45,1.12],[2.8,0,.42,.78],[R0,0,.4,.31]]),Vm=new j0([[0,.26,.47,.06],[1.25,.08,.43,.18],[2.25,0,.4,.15],[R0,0,.4,0]]),Gm=new j0([[R0,0,.4,.3],[4.2,.12,.56,-3.4],[5.11,-.38,.82,-7.8],[5.95,.22,1,-12.4],[Tt.drop,0,1.08,-17.2]]),Wm=new j0([[R0,0,.4,-10],[4.2,.4,.45,-14],[5.11,-.6,.9,-20],[5.95,.2,1.1,-26],[Tt.drop,0,1.1,-30]]),Xm=new j0([[6.78,0,1.7,16],[8.4,-3,2.4,7.2],[10.11,-1.4,3.6,-1],[12.2,2.2,3.9,-7.4],[13.44,.8,3.5,-11],[16.77,0,3.1,-13.6],[20.11,0,2.8,-15.5],[24,0,2.8,-16]],{easeEnds:!0}),qm=new j0([[6.78,0,8,-250],[8.4,14,11,-250],[10.11,-4,16,-250],[12.2,-10,15,-250],[13.44,0,16,-250],[20.11,0,15,-250],[24,0,15,-250]],{easeEnds:!0}),_n={fade:n=>Ke(0,1.4,n),power:n=>He(.5,2.3,n),key:n=>.22+.78*Ke(0,1.7,n),through:n=>He(2.75,R0,n),wipe:n=>Math.max(jt(R0-.16,R0,R0,R0+.38,n)*.6,jt(6.5,Tt.drop,Tt.drop,7.35,n)*.85),dusk:n=>Ke(Tt.drop,9.6,n),memories:n=>jt(Tt.iri-.9,Tt.iri+.4,19,21.5,n),gather:n=>Ke(Tt.brand-.4,Tt.brand+1.3,n),constellation:n=>jt(Tt.brand+.4,Tt.brand+1.6,Tt.mark+.4,18.6,n),rest:n=>Ke(19.6,21.8,n)},Xs=[0,0,0],qs=[0,0,0];function y9(n,e,t,i=0){n<R0?(zm.at(n,Xs),Vm.at(n,qs)):n<Tt.drop?(Gm.at(n,Xs),Wm.at(n,qs)):(Xm.at(n,Xs),qm.at(n,qs)),e.position.set(Xs[0],Xs[1],Xs[2]),e.lookAt(qs[0],qs[1],qs[2]);let r=_n.rest(n);r>0&&t<.9&&e.rotateX(-p0.degToRad(e.fov*.12*r)),t<.9&&n>=R0&&n<Tt.drop&&e.rotateX(-p0.degToRad(e.fov*.16*He(R0,R0+.8,n))),i>0&&t>=1.1?e.rotateY((t>1.45?.34:.28)*i):i>0&&(e.rotateY(.3*i),e.rotateX(-.06*i))}var Zm=`
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`,Ym=`
${m0}
${St}
uniform float uTime, uDay, uDusk;
uniform vec3 uSunDir;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  // the day beyond the screen: crystal blue overhead, pearl and peach toward the horizon
  vec3 day = mix(vPeach * 1.02, vPearl, smoothstep(-0.02, 0.06, y));
  day = mix(day, mix(vSky, vMilk, 0.35), smoothstep(0.04, 0.22, y));
  day = mix(day, vSky * 0.92, smoothstep(0.2, 0.5, y));
  day = mix(day, mix(vSky, vLav, 0.35) * 0.82, smoothstep(0.5, 1.0, y));
  day = mix(day, mix(vPearl, vLilac, 0.4), smoothstep(0.0, -0.3, y));
  // the dusk of the dream: night overhead, plum, lavender, then dream-pink and pearl at the horizon
  vec3 dusk = mix(vPeach, vPearl, smoothstep(-0.01, 0.035, y));
  dusk = mix(dusk, vPink, smoothstep(0.02, 0.08, y));
  dusk = mix(dusk, vLav * 0.9, smoothstep(0.07, 0.2, y));
  dusk = mix(dusk, vPlum * 0.85, smoothstep(0.18, 0.38, y));
  dusk = mix(dusk, vNight * 0.9, smoothstep(0.36, 0.8, y));
  dusk = mix(dusk, mix(vLilac, vPlum, 0.5), smoothstep(0.0, -0.3, y));
  float sg = max(dot(d, normalize(uSunDir)), 0.0);
  dusk += vPeach * pow(sg, 6.0) * 0.28 + vPearl * pow(sg, 40.0) * 0.18;
  // stars, and a faint milky way leaning across the upper sky
  vec2 sp = vec2(atan(d.z, d.x) * 80.0, asin(clamp(y, -1.0, 1.0)) * 80.0);
  vec2 cell = floor(sp);
  float h = hash21(cell);
  vec2 f = fract(sp) - 0.5 - (vec2(hash21(cell + 3.1), hash21(cell + 7.7)) - 0.5) * 0.6;
  float star = step(0.986, h) * smoothstep(0.15, 0.0, length(f)) * (0.55 + 0.45 * sin(uTime * 1.6 + h * 60.0));
  float band = exp(-pow((d.x * 0.62 + y * 0.78 - 0.52) * 3.2, 2.0)) * smoothstep(0.25, 0.6, y);
  vec3 galaxy = vec3(0.0);
  if (band * uDusk > 0.01) {
    float dust = fbm3(vec3(d * 3.2 + vec3(0.0, 0.0, uTime * 0.004)));
    galaxy = mix(vPlum, mix(vPink, vLilac, 0.5), smoothstep(0.35, 0.75, dust)) * band * 0.32;
  }
  dusk += galaxy + mix(vSky, vMilk, 0.5) * star * smoothstep(0.2, 0.55, y) * (0.5 + band * 0.8);
  vec3 c = vec3(0.012, 0.008, 0.02);      // the void
  c = mix(c, day, uDay);
  c = mix(c, dusk, uDusk);
  gl_FragColor = vec4(c, 1.0);
}
`,Q9=`
uniform float uSize;
uniform vec2 uScale2;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy * uScale2 * uSize;
  gl_Position = projectionMatrix * mv;
}
`,$m=`
${m0}
${St}
uniform float uTime, uOpen, uI;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float edge = smoothstep(1.0, 0.975, r);
  float y = p.y * 0.5 + 0.5;
  vec3 c = mix(vPeach * 1.04, mix(vPearl, vPeach, 0.3) * 1.06, smoothstep(0.1, 0.62, y));
  c = mix(c, vMilk * 1.08, smoothstep(0.6, 1.0, y));
  c *= 0.94 + 0.06 * sqrt(max(1.0 - r * r, 0.0));
  // soft limb: the edge melts into the sky
  float limb = smoothstep(0.7, 1.0, r);
  c = mix(c, mix(vPink, vPeach, 0.5), limb * 0.35);
  // haze strata: thin, slow and translucent, never hard cuts
  float yy = -p.y;
  float strata = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float yc = 0.12 + fi * 0.19 + sin(uTime * 0.11 + fi * 1.7) * 0.02;
    float w = 0.025 + fi * 0.012;
    strata += smoothstep(w, 0.0, abs(yy - yc)) * (0.65 + 0.35 * vnoise(vec2(p.x * 3.0 + uTime * 0.05 + fi * 5.0, fi)));
  }
  strata *= step(0.0, yy) * (1.0 - uOpen);
  c = mix(c, mix(vLav, vPink, 0.5) * 0.92, clamp(strata, 0.0, 1.0) * 0.5);
  // the portal: its heart opens into light
  c = mix(c, vMilk * 1.15, uOpen * smoothstep(0.95, 0.05, r) * 0.8);
  gl_FragColor = vec4(c * uI, edge * (1.0 - clamp(strata, 0.0, 1.0) * 0.18));
}
`,Km=`
${m0}
uniform float uI;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float g = exp(-r * 3.0) * 0.55 + exp(-r * 8.0) * 0.35;
  g *= smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(mix(vPeach, vPearl, 0.4) * g * uI, 1.0);
}
`;function E9(){let n=new ot,e={value:0},t={value:0},i={value:0},r=new Ae(new Kt(900,48,24),new Ye({uniforms:{...c0,uTime:e,uDusk:t,uDay:i,uSunDir:{value:Kn}},vertexShader:Zm,fragmentShader:Ym,side:l0,depthWrite:!1}));r.renderOrder=-10,r.frustumCulled=!1;let s=new rt(2,2),o={value:1},l={value:0},a=new Ae(s,new Ye({uniforms:{...c0,uSize:{value:ec},uScale2:{value:new De(1,1)},uTime:e,uOpen:l,uI:o},vertexShader:Q9,fragmentShader:$m,transparent:!0,depthWrite:!1})),c=new Ae(s,new Ye({uniforms:{...c0,uSize:{value:ec*3.2},uScale2:{value:new De(1,1)},uI:o},vertexShader:Q9,fragmentShader:Km,transparent:!0,depthWrite:!1,blending:Lt})),u=new ot;return u.position.copy(xa),u.add(c,a),c.renderOrder=-9,a.renderOrder=-8,a.frustumCulled=c.frustumCulled=!1,n.add(r,u),{group:n,sun:a,update(d,h,{day:f=0,dusk:m=0,sun:E=1,open:g=0}={}){e.value=h,t.value=m,i.value=f,o.value=E*m,l.value=g,u.visible=m>.002}}}var Jm=`
uniform mat4 textureMatrix;
varying vec4 vUvR;
varying vec3 vWorld;
void main(){
  vUvR = textureMatrix * vec4(position, 1.0);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,jm=`
${m0}
${St}
uniform sampler2D tDiffuse;
uniform float uTime, uDusk, uNow, uGlow, uVoid, uEdge;
uniform vec3 uGlowPos;
uniform vec4 uRings[6];
varying vec4 vUvR;
varying vec3 vWorld;
void main(){
  // a floating platform: beyond its marble border there is only the sea of cloud below
  float ax = abs(vWorld.x);
  if (uVoid < 0.5 && ax > uEdge) discard;
  vec3 toC = cameraPosition - vWorld;
  float dist = length(toC);
  vec3 V = toC / dist;
  // touches: rings spreading across the ceramic
  vec2 off = vec2(0.0);
  float ring = 0.0;
  for (int i = 0; i < 6; i++){
    vec4 r = uRings[i];
    float age = uNow - r.z;
    if (age < 0.0 || age > 3.2) continue;
    vec2 dv = vWorld.xz - r.xy;
    float dd = length(dv);
    float x = dd - age * 2.6;
    float w = exp(-x * x * 5.0) * (1.0 - age / 3.2) * r.w;
    off += dv / max(dd, 1e-3) * w * 0.01 * sin(x * 10.0);
    ring += w;
  }
  vec2 tp = vWorld.xz * 0.5;
  vec2 ti = floor(tp);
  vec2 tf = fract(tp);
  float parity = mod(ti.x + ti.y, 2.0);
  float th = hash21(ti);
  float edgeD = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
  float grout = 1.0 - smoothstep(0.0, 0.01 + dist * 0.0005, edgeD);
  // ivory marble on the light tiles, polished violet ceramic on the dark ones
  float vn = vnoise(vWorld.xz * 0.35 + ti * 1.7 + th * 9.0) * 0.62 + vnoise(vWorld.xz * 0.9 - ti * 2.3) * 0.38;
  float vein = smoothstep(0.035, 0.0, abs(sin((vWorld.x * 0.7 + vWorld.z * 0.45) * 1.6 + vn * 6.0)) - 0.0) * (1.0 - parity);
  vec3 tileA = mix(vMilk, vPearl, 0.25) * (0.96 + 0.04 * vn);
  tileA = mix(tileA, mix(vLilac, vPlum, 0.3), vein * 0.35);
  vec3 tileB = mix(vLav, vPlum, 0.45) * (0.92 + 0.08 * th);
  vec3 base = mix(tileA, tileB, parity);
  base = mix(base, vPlum * 0.5, grout * 0.7);
  // the border: a band of plain ivory marble at the platform's edge
  float border = smoothstep(uEdge - 1.6, uEdge - 1.5, ax) * (1.0 - uVoid);
  base = mix(base, mix(vMilk, vPearl, 0.3) * (0.95 + 0.05 * vn), border);
  // every tile is polished a little differently
  float rough = mix(0.0008, 0.0026, th) + dist * 0.00002 + border * 0.002;
  vec2 uv = vUvR.xy / vUvR.w + off;
  vec3 refl = texture2D(tDiffuse, uv).rgb * 0.4 + (texture2D(tDiffuse, uv + vec2(rough, 0.0)).rgb + texture2D(tDiffuse, uv - vec2(rough, 0.0)).rgb
            + texture2D(tDiffuse, uv + vec2(0.0, rough)).rgb + texture2D(tDiffuse, uv - vec2(0.0, rough)).rgb) * 0.15;
  float F = 0.05 + 0.95 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
  float amt = mix(0.3, 0.92, F) * mix(0.78, 1.0, parity) * mix(1.0, 0.6, border);
  vec3 lit = base * mix(vec3(0.02, 0.016, 0.03), mix(vLilac, vPearl, 0.55) * 0.92, uDusk);
  // the void: a black mirror, the faintest hint of tiles, the screen's glow pooling on it
  lit *= mix(1.0, 0.18, uVoid);
  float gl = exp(-length(vWorld.xz - uGlowPos.xz) * 2.6) * uGlow;
  lit += mix(vPink, vLilac, 0.4) * gl * 0.32 * (1.0 - grout * 0.5);
  vec3 c = mix(lit, refl, amt * mix(1.0, 0.75, uVoid));
  c += mix(vSky, vPink, 0.5 + 0.5 * sin(ring * 6.0 + dist * 0.4)) * ring * 0.3;
  float fog = smoothstep(60.0, 320.0, dist);
  vec3 hor = mix(vec3(0.0), mix(vPeach, vPearl, 0.4), uDusk);
  c = mix(c, hor, fog * (1.0 - uVoid));
  gl_FragColor = vec4(c, 1.0);
}
`;function M9(n=512,e=512){let t=new rt(900,900),i=new Jr(t,{textureWidth:n,textureHeight:e,clipBias:.003,multisample:0,shader:{name:"VaporFloor",uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:Jm,fragmentShader:jm}});i.rotation.x=-Math.PI/2,i.position.set(0,0,-200),i.renderOrder=-6;let r=i.material.uniforms;Object.assign(r,c0,{uTime:{value:0},uDusk:{value:0},uNow:{value:0},uVoid:{value:0},uEdge:{value:34},uGlow:{value:0},uGlowPos:{value:new R(0,0,.3)},uRings:{value:Array.from({length:6},()=>new Ut(0,0,-99,0))}});let s=0;return{mesh:i,setSize(o,l){i.getRenderTarget().setSize(Math.max(64,o|0),Math.max(64,l|0))},ring(o,l,a,c=1){r.uRings.value[s].set(o,l,a,c),s=(s+1)%6},clearRings(){for(let o of r.uRings.value)o.set(0,0,-99,0)},update(o,l,a,c,u=0){r.uTime.value=o,r.uNow.value=l,r.uDusk.value=a,r.uGlow.value=c,r.uVoid.value=u}}}
var ev=`
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vec4 lp = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    lp = instanceMatrix * lp;
    n = mat3(instanceMatrix) * n;
  #endif
  vO = position + (lp.xyz - position) * 0.13;
  vec4 wp = modelMatrix * lp;
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,tv=`
${m0}
${St}
uniform float uDusk;
uniform vec3 uSunDir;
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSunDir);
  float n = fbm3(vO * 1.15);
  float n2 = vnoise(vO.xy * 4.7 + vO.z * 2.3) * 0.6 + vnoise(vO.yz * 9.4 + 3.1) * 0.4;
  // veins: a main family and fine hair-cracks branching off it
  float v = abs(sin((vO.x * 0.9 + vO.y * 0.55 + vO.z * 0.75) * 2.1 + n * 5.5));
  float v2 = abs(sin((vO.x * 1.7 - vO.y * 1.1 + vO.z * 0.6) * 3.3 + n2 * 7.0));
  float vein = smoothstep(0.045, 0.0, v) * 0.6 + smoothstep(0.16, 0.0, v) * 0.16 + smoothstep(0.02, 0.0, v2) * 0.3 * smoothstep(0.45, 0.7, n);
  vec3 base = mix(vMilk, vMarble, 0.5) * (0.96 + 0.04 * vnoise(vO.xz * 6.0 + vO.y));
  base = mix(base, mix(vLav, vPlum, 0.45), vein * 0.5);
  // weathering: a little darker and warmer near the ground and in patches
  float grime = smoothstep(1.4, 0.0, vW.y) * 0.12 + smoothstep(0.55, 0.8, n2) * 0.05;
  base *= 1.0 - grime;
  float diff = max(dot(N, L), 0.0);
  float hemi = 0.5 + 0.5 * N.y;
  vec3 amb = mix(mix(vPink, vLav, 0.55) * 0.5, mix(vLilac, vSky, 0.3) * 0.75, hemi);
  vec3 light = amb + mix(vPeach, vPearl, 0.4) * diff * 0.8;
  float ao = 0.55 + 0.45 * smoothstep(0.0, 1.8, vW.y);
  vec3 c = base * light * ao;
  vec3 H = normalize(L + V);
  c += vMilk * pow(max(dot(N, H), 0.0), 36.0) * 0.14;
  c += vLilac * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.14;
  c *= mix(0.12, 1.0, uDusk);
  float dist = length(cameraPosition - vW);
  c = mix(c, mix(vPeach, vPearl, 0.4) * uDusk, smoothstep(70.0, 320.0, dist) * 0.9);
  gl_FragColor = vec4(c, 1.0);
}
`;function nv(n){return new Ye({uniforms:{...c0,uDusk:n,uSunDir:{value:Kn}},vertexShader:ev,fragmentShader:tv})}var iv=`
${St}
uniform float uTime, uMelt;
varying vec3 vW;
varying vec3 vN;
varying float vD;
float disp(vec3 p){ return snoise(p * 1.3 + vec3(0.0, uTime * 0.28, 0.0)) * 0.05 + snoise(p * 2.8 - uTime * 0.2) * 0.018; }
void main(){
  vec3 n = normalize(normal);
  vec3 t = normalize(cross(n, abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(n, t);
  float d0 = disp(position);
  float e = 0.03;
  float dt = disp(position + t * e) - d0, db = disp(position + b * e) - d0;
  vec3 N = normalize(n - (t * dt + b * db) / e * 0.8);
  vec3 P = position + n * d0 * (1.0 + uMelt * 3.0);
  vD = d0;
  vec4 wp = modelMatrix * vec4(P, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * N);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,rv=`
${m0}
uniform float uDusk, uTime, uA;
uniform vec3 uSunDir;
varying vec3 vW;
varying vec3 vN;
varying float vD;
// what a mirror sees in the dream: pearl horizon, lavender sky, the peach sun, and the tiled floor below
vec3 env(vec3 r){
  float y = r.y;
  vec3 c = mix(vPeach, vPearl, 0.45) * 1.12;
  c = mix(c, mix(vLilac, vMilk, 0.35), smoothstep(0.02, 0.2, y));
  c = mix(c, vLilac * 0.95, smoothstep(0.2, 0.5, y));
  c = mix(c, vLav * 0.8, smoothstep(0.5, 0.95, y));
  vec2 fp = r.xz / max(-y, 0.05) * 1.3;
  float tiles = mod(floor(fp.x) + floor(fp.y), 2.0);
  vec3 floorC = mix(mix(vMilk, vLilac, 0.3), mix(vLav, vPlum, 0.4), tiles * 0.6);
  c = mix(c, floorC, smoothstep(0.0, -0.12, y));
  c += vMilk * exp(-abs(y - 0.01) * 60.0) * 0.6;
  return c;
}
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 R = reflect(-V, N);
  float ndv = max(dot(N, V), 0.0);
  vec3 c = env(R) * vec3(0.94, 0.94, 0.98);
  // a thin iridescent skin: lavender, pink and ice blue sliding with the angle and the flow
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ndv * 1.25 + vD * 4.0 + uTime * 0.04));
  film = mix(film, mix(vLilac, vSky, film.b), 0.45);
  c = mix(c, c * (0.5 + 0.85 * film), 0.36);
  c *= 0.88 + 0.28 * pow(1.0 - ndv, 2.0);
  float sd = max(dot(R, normalize(uSunDir)), 0.0);
  c += vMilk * pow(sd, 70.0) * 1.3 + vPeach * pow(sd, 9.0) * 0.22;
  gl_FragColor = vec4(c * mix(0.2, 1.0, uDusk), uA);
}
`;function sv(n=1.35,e=.42,t=.11,i=200,r=28){let s=[],o=[];for(let a=0;a<=i;a++){let c=a/i*Math.PI*2,u=new R(Math.cos(c)*n,Math.sin(c*2)*.12,Math.sin(c)*n),d=new R(Math.cos(c),0,Math.sin(c)),h=new R(0,1,0),f=c/2;for(let m=0;m<=r;m++){let E=m/r*Math.PI*2,g=e*Math.cos(E),p=t*Math.sin(E),x=g*Math.cos(f)-p*Math.sin(f),M=g*Math.sin(f)+p*Math.cos(f);s.push(u.x+d.x*x+h.x*M,u.y+d.y*x+h.y*M,u.z+d.z*x+h.z*M)}}for(let a=0;a<i;a++)for(let c=0;c<r;c++){let u=a*(r+1)+c,d=(a+1)*(r+1)+c;o.push(u,d,u+1,d,d+1,u+1)}let l=new ct;return l.setAttribute("position",new st(s,3)),l.setIndex(o),l.computeVertexNormals(),l}function w9(n=!1){let e=[],t=new Zt(1.5,.32,1.5);t.translate(0,.16,0),e.push(t);let i=[[.001,.32],[.72,.32],[.76,.38],[.72,.46],[.63,.5],[.66,.56],[.58,.62],[.001,.62]];e.push(new gn(i.map(([l,a])=>new De(l,a)),40));let r=n?2.4:6.3,s=new i0(.46,.55,r,64,n?6:18,!n),o=s.attributes.position;for(let l=0;l<o.count;l++){let a=o.getX(l),c=o.getZ(l),u=o.getY(l),d=Math.hypot(a,c);if(d<1e-4)continue;let h=Math.atan2(c,a),f=1-.05*Math.pow(.5+.5*Math.cos(h*20),2),m=u;n&&u>r/2-.01&&(m=u-.35*(.5+.5*Math.sin(h*3+1.3))*(.6+.4*Math.sin(h*7))),o.setXYZ(l,Math.cos(h)*d*f,m,Math.sin(h)*d*f)}if(s.translate(0,.62+r/2,0),s.computeVertexNormals(),e.push(s),!n){let l=.62+r,a=[[.001,l],[.47,l],[.5,l+.06],[.62,l+.2],[.74,l+.3],[.001,l+.3]];e.push(new gn(a.map(([u,d])=>new De(u,d)),40));let c=new Zt(1.62,.26,1.62);c.translate(0,l+.43,0),e.push(c)}return hn(e,!1)}function ov(){let n=new H0;n.moveTo(-4.2,0),n.lineTo(-4.2,9.4),n.lineTo(4.2,9.4),n.lineTo(4.2,0),n.lineTo(2.7,0),n.lineTo(2.7,5.4),n.absarc(0,5.4,2.7,0,Math.PI,!1),n.lineTo(-2.7,0),n.lineTo(-4.2,0);let e=new En(n,{depth:1.5,bevelEnabled:!0,bevelThickness:.06,bevelSize:.06,bevelSegments:2,curveSegments:40});return e.translate(0,0,-.75),e}function _9(n,e,t,{x:i,y:r,z:s,dir:o,n:l,rise:a,run:c=.42,width:u=3.2},d,h){let f=new Mt,m=new n0().setFromEuler(new b0(0,o,0)),E=new R(Math.sin(o),0,Math.cos(o)),g=new R(Math.cos(o),0,-Math.sin(o)),p=new R;for(let y=0;y<l;y++){p.set(i,r+y*a,s).addScaledVector(E,y*c),f.compose(p,m,new R(u,.2,c+.02)),n.setMatrixAt(d++,f);for(let w of[-1,1]){let b=p.clone().addScaledVector(g,w*(u/2-.12));f.compose(b.setY(b.y+.1),m,new R(1,1,1)),e.setMatrixAt(h++,f)}}let x=Math.hypot(l*c,l*a),M=Math.atan2(l*a,l*c);for(let y of[-1,1]){let w=new R(i,r+l*a/2+.95,s).addScaledVector(E,l*c/2).addScaledVector(g,y*(u/2-.12)),b=new Ae(new Zt(.2,.12,x+.3),t.material);b.position.copy(w),b.rotation.set(0,o,0),b.rotateX(-M),t.add(b)}return[d,h]}function S9(n,e){let t=new ot,i=nv(n),r=xt(5),s=[];for(let X of[-1,1])for(let ne=0;ne<12;ne++)s.push([X*9.5,-4-ne*9]);let o=new Set([3,8,15,21]),l=s.filter((X,ne)=>!o.has(ne)),a=new s0(w9(!1),i,l.length),c=new Mt;l.forEach(([X,ne],pe)=>{c.makeTranslation(X,0,ne),a.setMatrixAt(pe,c)});let u=new s0(w9(!0),i,o.size);[...o].forEach((X,ne)=>{let[pe,xe]=s[X];c.compose(new R(pe,0,xe),new n0().setFromEuler(new b0(0,r()*6,0)),new R(1,1,1)),u.setMatrixAt(ne,c)});let d=new Ae(new i0(.5,.5,2.2,48),i);d.rotation.set(0,.5,Math.PI/2),d.position.set(5.6,.5,-28);let h=new Ae(ov(),i);h.position.set(0,0,-66);let f=18,m=new s0(new Zt(1.9,.24,.72),i,f+7);for(let X=0;X<f;X++){let ne=X*.34,pe=3.2,xe=X===11?.6:0;c.compose(new R(-6+Math.cos(ne)*pe,1.4+X*.5+xe,-30-Math.sin(ne)*pe-X*.45),new n0().setFromEuler(new b0(0,ne+Math.PI/2,0)),new R(1,1,1)),m.setMatrixAt(X,c)}for(let X=0;X<7;X++)c.compose(new R(5.5+X*.55,14.5-X*.5,-44-X*.2),new n0().setFromEuler(new b0(Math.PI,.25,.08)),new R(1,1,1)),m.setMatrixAt(f+X,c);let E=64,g=34,p=new s0(new Zt(1,1,1),i,E+g),x=[[.001,0],[.09,0],[.09,.05],[.05,.1],[.09,.3],[.11,.42],[.06,.6],[.05,.66],[.09,.72],[.09,.78],[.001,.78]],M=new s0(new gn(x.map(([X,ne])=>new De(X,ne)),12),i,(E+g)*2),y=new ot;y.material=i;let w=0,b=0;[w,b]=_9(p,M,y,{x:15,y:.1,z:-50,dir:Math.PI*.82,n:E,rise:.21,run:.46,width:3.4},w,b),[w,b]=_9(p,M,y,{x:-33,y:-.1,z:-40,dir:-Math.PI*.5,n:g,rise:-.24,run:.46,width:3},w,b);let v=new Zt(1.4,1.6,1.4);v.translate(0,.8,0);let Q=new Ae(v,i);Q.position.set(-4.8,0,-12);let _=new Ae(new Kt(.62,48,32),i);_.position.set(-4.8,2.22,-12);let T=new Ae(v,i);T.position.set(4.6,0,-46);let A=new Ae(new J0(.75,.18,24,64),i);A.position.set(4.6,2.55,-46);let C={value:0},se={value:1},I=new Ye({uniforms:{...c0,uTime:e,uDusk:n,uSunDir:{value:Kn},uMelt:C,uA:se},vertexShader:iv,fragmentShader:rv,transparent:!0}),H=new Ae(sv(),I),ie=new R(5.4,4.3,-23);H.position.copy(ie);for(let X of[a,u,m,p,M])X.frustumCulled=!1;t.add(a,u,d,h,m,p,M,y,Q,_,T,A,H);let k=new R;return{group:t,chrome:H,update(X,ne=0,pe=null){let xe=ne*ne*(3-2*ne);k.copy(ie),k.y+=Math.sin(X*.5)*.3,pe&&xe>0&&k.lerp(pe,xe),H.position.copy(k),H.rotation.set(.5+Math.sin(X*.21)*.25,X*.18,.3+Math.sin(X*.17)*.2),H.scale.setScalar(Math.max(.001,1-xe*.85)),C.value=xe*.6,se.value=1-av(xe,.7,1),H.visible=se.value>.005,A.rotation.y=X*.25}}}function av(n,e,t){let i=Math.min(1,Math.max(0,(n-e)/(t-e)));return i*i*(3-2*i)}
var T9=`
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vO = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,lv=`
${m0}
${St}
uniform float uGlow, uAlpha, uBack, uKey;
uniform vec3 uTint, uScreen, uKeyDir;
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = abs(dot(N, V));
  float fres = pow(1.0 - ndv, 2.4);
  // frosted polycarbonate: a fine, uneven grain in the surface
  float grain = vnoise(vO.xy * 420.0 + vO.z * 133.0) * 0.6 + vnoise(vO.yz * 900.0) * 0.4;
  float sd = length(vW - uScreen);
  vec3 inner = mix(vPink, vLilac, 0.45) * exp(-sd * 4.4) * uGlow * 0.8;
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ndv * 1.7 + vO.y * 0.8));
  vec3 L = normalize(uKeyDir);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 90.0) * 1.4 + pow(max(dot(N, H), 0.0), 14.0) * 0.12;
  float wrap = max(dot(N, L) * 0.5 + 0.5, 0.0);
  // a soft band of light glides over the shell as the key light travels
  float band = exp(-pow((dot(vO, normalize(vec3(1.0, -0.55, 0.35))) - mix(0.5, -0.45, uKey)) * 9.0, 2.0));
  vec3 c = uTint * (0.05 + 0.16 * wrap * uKey) + inner
         + mix(vPearl, film, 0.35) * fres * (0.12 + 0.55 * uKey + 0.3 * uGlow)
         + vMilk * spec * uKey * (0.85 + 0.3 * grain)
         + mix(vMilk, film, 0.3) * band * (0.1 + 0.25 * fres) * (1.0 - uKey * 0.6);
  c *= 0.93 + 0.14 * grain;
  float a = clamp(uAlpha * (0.16 + 0.66 * fres) * (0.35 + 0.65 * max(uKey, uGlow)) + spec * uKey * 0.4 + length(inner) * 0.1 + band * 0.12, 0.0, 0.92);
  if (uBack > 0.5) { c *= 0.5; a *= 0.6; }
  gl_FragColor = vec4(c, a);
}
`,cv=`
${m0}
uniform vec3 uCol, uKeyDir, uScreen;
uniform float uKey, uGlow, uMetal;
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uKeyDir);
  float d = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float sp = pow(max(dot(N, H), 0.0), mix(24.0, 80.0, uMetal));
  vec3 toS = uScreen - vW;
  float sg = max(dot(N, normalize(toS)), 0.0) * exp(-length(toS) * 3.0) * uGlow;
  vec3 c = uCol * (0.04 + 0.8 * d * uKey + 0.12 * uKey) + mix(vPink, vLilac, 0.4) * sg * 0.9;
  c += mix(vMilk, uCol, uMetal * 0.5) * sp * uKey * mix(0.25, 1.2, uMetal);
  c += vPearl * pow(1.0 - abs(dot(N, V)), 3.0) * 0.12 * uKey;
  gl_FragColor = vec4(c, 1.0);
}
`,uv=`
${m0}
${St}
uniform vec3 uKeyDir, uScreen;
uniform float uKey, uGlow, uTime;
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
float rr(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  vec2 p = vUv * vec2(26.0, 20.0);
  vec2 cell = floor(p);
  vec2 f = fract(p);
  vec3 c = mix(vNight, vPlum, 0.35) * 0.9;
  float metal = 0.0;
  float h = hash21(cell);
  float th = smoothstep(0.07, 0.03, abs(f.y - 0.5)) * step(0.35, hash21(cell + 1.3));
  float tv = smoothstep(0.07, 0.03, abs(f.x - 0.5)) * step(0.62, hash21(cell + 4.7));
  float trace = max(th, tv);
  c = mix(c, vec3(0.55, 0.5, 0.62), trace * 0.7); metal = max(metal, trace * 0.7);
  float via = smoothstep(0.16, 0.12, length(f - 0.5)) * step(0.82, h);
  c = mix(c, vec3(0.86, 0.84, 0.9), via); metal = max(metal, via);
  vec2 cc = floor(p / 4.0);
  float ch = hash21(cc + 9.1);
  vec2 cp = (p - cc * 4.0) - 2.0;
  if (ch > 0.55) {
    float body = rr(cp, vec2(1.3, 0.85), 0.12);
    float legs = step(abs(cp.y), 1.12) * step(0.85, abs(cp.y)) * step(fract(cp.x * 2.5), 0.45) * step(abs(cp.x), 1.2);
    c = mix(c, vec3(0.86, 0.85, 0.9), legs); metal = max(metal, legs);
    if (body < 0.0) { c = vec3(0.05, 0.04, 0.07) + vec3(0.06) * smoothstep(-0.2, 0.0, body); metal = 0.15; }
  } else if (ch > 0.4) {
    float r = length(cp);
    c = mix(c, mix(vLav, vPlum, 0.4), smoothstep(0.95, 0.9, r));
    c = mix(c, vec3(0.8, 0.78, 0.86), smoothstep(0.06, 0.0, abs(cp.x)) * step(r, 0.9) * step(0.0, cp.y));
    metal = max(metal, smoothstep(0.95, 0.9, r) * 0.6);
  }
  float led = smoothstep(0.2, 0.0, length(f - vec2(0.5))) * step(0.985, hash21(cell + 13.0));
  c += vPink * led * (0.6 + 0.4 * sin(uTime * 2.0 + h * 20.0)) * 1.5;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uKeyDir);
  float sp = pow(max(dot(N, normalize(L + V)), 0.0), 40.0);
  float sg = exp(-length(uScreen - vW) * 3.0) * uGlow;
  vec3 lit = c * (0.08 + 0.75 * uKey * max(abs(dot(N, L)), 0.25) + sg * 0.8) + vMilk * sp * metal * uKey * 0.9;
  gl_FragColor = vec4(lit, 1.0);
}
`,hv=`
uniform float uThrough;
varying vec2 vUv;
varying vec3 vW;
void main(){
  vUv = uv;
  vec3 p = position;
  p.z += 0.012 * (1.0 - uThrough) * (1.0 - (p.x * p.x) / 0.06) * (1.0 - (p.y * p.y) / 0.034);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,dv=`
${m0}
${St}
uniform float uTime, uPower, uThrough;
uniform sampler2D tAtlas;
uniform vec2 uGrid;
varying vec2 vUv;
varying vec3 vW;
// the world behind the glass: a violet sky over a sea of cloud, drawn from the same atlas as the real clouds
vec3 cloudSea(vec2 uv, float t){
  vec3 c = mix(vPeach, vPearl, smoothstep(0.42, 0.52, uv.y));
  c = mix(c, mix(vPink, vLilac, 0.4), smoothstep(0.5, 0.68, uv.y));
  c = mix(c, mix(vSky, vLav, 0.45), smoothstep(0.64, 0.86, uv.y));
  c = mix(c, mix(vSky, vPlum, 0.5), smoothstep(0.86, 1.05, uv.y));
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float base = 0.53 - fi * 0.11;
    float sx = 1.6 + fi * 0.9;
    vec2 cu = vec2(uv.x * sx + t * (0.012 + fi * 0.014) + fi * 0.37, (uv.y - base) * (2.0 + fi * 0.9) + 0.5);
    if (cu.y < 0.0 || cu.y > 1.0) continue;
    float cell = floor(cu.x);
    float v = mod(cell * 3.0 + fi * 2.0, 8.0);
    vec4 a = texture2D(tAtlas, (vec2(mod(v, 4.0), floor(v / 4.0)) + vec2(fract(cu.x), cu.y)) / uGrid);
    vec3 cc = mix(mix(vLav, vSky, 0.25) * 0.95, mix(vMilk, vPeach, 0.35), a.g);
    c = mix(c, cc, a.r);
  }
  return c;
}
void main(){
  float tr = uThrough;
  vec2 cc = vUv - 0.5;
  vec2 uv = 0.5 + cc * (1.0 + 0.1 * dot(cc, cc) * (1.0 - tr));
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float t = uTime;
  float open = smoothstep(0.22, 0.75, uPower);
  float band = step(abs(uv.y - 0.5), max(0.004, open * 0.5));
  // a weak signal first: soft static and a wavering line, settling into the picture
  float sig = smoothstep(0.35, 0.95, uPower);
  float stat = hash21(floor(uv * vec2(160.0, 120.0)) + floor(t * 18.0));
  vec2 wob = vec2((1.0 - sig) * 0.012 * sin(uv.y * 40.0 + t * 25.0), 0.0);
  vec3 pic = cloudSea(uv + wob, t);
  float ca = 0.002 * (1.0 - tr) + 0.004 * (1.0 - sig);
  pic.r = mix(pic.r, cloudSea(uv + wob + vec2(ca, 0.0), t).r, 0.7);
  pic = mix(mix(vNight, vLilac, stat * 0.6), pic, sig);
  float line = smoothstep(0.0, 0.2, uPower) * (1.0 - open) * smoothstep(0.012, 0.0, abs(uv.y - 0.5));
  pic *= (0.5 + 0.45 * open) * (1.0 + 0.08 * tr);
  pic *= band;
  pic += mix(vPearl, vec3(1.0), 0.5) * line * 1.8;
  // the CRT texture lives on the glass only, and melts away as we pass through it
  float crt = 1.0 - tr;
  pic *= 1.0 - crt * 0.14 * (0.5 + 0.5 * sin(uv.y * 520.0));
  pic += vPearl * smoothstep(0.06, 0.0, abs(fract(uv.y + t * 0.11) - 0.5) - 0.02) * 0.04 * open * crt;
  pic *= mix(smoothstep(0.78, 0.3, length(cc * vec2(1.0, 1.1))), 1.0, tr);
  vec3 c = pic * inside * smoothstep(0.0, 0.1, uPower);
  c += vMilk * smoothstep(0.07, 0.0, abs(vUv.x + vUv.y * 0.6 - 0.95)) * 0.02 * crt;
  c += vec3(0.015, 0.01, 0.024) * crt;
  gl_FragColor = vec4(c, 1.0);
}
`,fv=`
${m0}
uniform float uI;
varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p * vec2(0.85, 1.1));
  float g = (exp(-r * 3.4) * 0.36 + exp(-r * 8.5) * 0.3) * smoothstep(1.0, 0.55, length(p));
  gl_FragColor = vec4(mix(vLilac, vPink, 0.5) * g * uI * 0.3, 1.0);
}
`,pv=`
${m0}
uniform vec3 uKeyDir;
uniform float uKey;
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec2 p = vO.xz / 0.0085;
  float slot = max(smoothstep(0.16, 0.08, abs(p.x)), smoothstep(0.16, 0.08, abs(p.y))) * step(length(p), 0.72);
  vec3 L = normalize(uKeyDir);
  float sp = pow(max(dot(N, normalize(L + V)), 0.0), 60.0);
  float ring = 0.5 + 0.5 * cos(length(p) * 18.0);
  vec3 c = vec3(0.5, 0.5, 0.56) * (0.12 + 0.55 * uKey * max(dot(N, L), 0.3)) * (0.88 + 0.12 * ring) + vec3(0.9) * sp * uKey * 0.6;
  c *= 1.0 - slot * 0.6;
  c *= smoothstep(1.0, 0.8, length(p)) * 0.4 + 0.6;
  gl_FragColor = vec4(c, 1.0);
}
`,A9=`
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }
`,tc=`
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vO = position;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;function R9(n){let e=new ot,t={value:0},i={value:0},r={value:0},s={value:0},o={value:0},l={value:new R(.6,.7,.4)},a=new R(0,.4,.29),c={uKeyDir:l,uKey:s,uGlow:t,uScreen:{value:a}},u=(X,ne,pe)=>new Ye({uniforms:{...c0,...c,uAlpha:{value:ne},uBack:{value:pe?1:0},uTint:{value:new Ve(X)}},vertexShader:T9,fragmentShader:lv,transparent:!0,depthWrite:!1,side:pe?l0:Mn}),d=(X,ne=0,pe=T9)=>new Ye({uniforms:{...c0,...c,uCol:{value:new Ve(X)},uMetal:{value:ne}},vertexShader:pe,fragmentShader:cv}),h=(X,ne,pe,xe,Fe=2)=>{let ze=new Ae(X,u(ne,pe,!0)),Pe=new Ae(X,u(ne,pe,!1));return ze.position.copy(xe),Pe.position.copy(xe),ze.renderOrder=Fe,Pe.renderOrder=Fe+2,e.add(ze,Pe),Pe};h(new k0(.66,.56,.58,7,.13),"#C3B5E9",1,new R(0,.38,0));let f=new Ae(new k0(.626,.526,.546,6,.112),u("#9683C5",.55,!1));f.position.set(0,.38,0),f.renderOrder=3,e.add(f),h(new k0(.16,.08,.12,3,.03),"#C3B5E9",1,new R(0,.07,-.02)),h(new k0(.4,.045,.34,4,.02),"#C3B5E9",1,new R(0,.023,-.02));let m=d("#2A2140",.6),E=new Ae(new i0(.06,.25,.3,4,1,!0),m);E.rotation.set(Math.PI/2,Math.PI/4,0),E.position.set(0,.4,.07);let g=new Ae(new i0(.032,.032,.16,20),m);g.rotation.x=Math.PI/2,g.position.set(0,.4,-.15);let p=new Ae(new J0(.05,.016,12,36),d("#D9A08C",1));p.position.set(0,.4,-.1);let x=new Ye({uniforms:{...c0,...c,uTime:i},vertexShader:A9,fragmentShader:uv,side:mt}),M=new Ae(new rt(.52,.44),x);M.rotation.x=-Math.PI/2,M.position.set(0,.128,-.01);let y=new Ae(new rt(.42,.38),x);y.rotation.y=Math.PI/2,y.position.set(.27,.39,-.02);let w=new s0(new Zt(1,1,1),d("#0E0A16",.3,tc),10),b=new Mt,v=new n0,Q=new R;[[-.16,-.12,.07,.05],[.04,-.14,.05,.04],[.15,.05,.06,.035],[-.08,.1,.04,.04],[.12,.15,.03,.03]].forEach(([X,ne,pe,xe],Fe)=>{b.compose(new R(X,.133,ne),v.identity(),Q.set(pe,.008,xe)),w.setMatrixAt(Fe,b)}),[[.1,.12,.06,.05],[-.06,-.1,.05,.05],[.05,-.02,.03,.03],[-.12,.08,.04,.03],[.02,.16,.05,.03]].forEach(([X,ne,pe,xe],Fe)=>{b.compose(new R(.266,.39+ne,-.02+X),v.identity(),Q.set(.008,xe,pe)),w.setMatrixAt(5+Fe,b)}),e.add(E,g,p,M,y,w);let _=new Ye({uniforms:{...c0,...c},vertexShader:tc,fragmentShader:pv}),T=new s0(new i0(.0085,.0085,.004,20),_,8);[[.255,.142,.291,"z"],[-.255,.142,.291,"z"],[.255,.142,.291,"z"],[-.255,.142,.291,"z"],[.331,.2,.16,"x"],[.331,.56,.16,"x"],[.331,.2,-.16,"x"],[.331,.56,-.16,"x"]].forEach(([X,ne,pe,xe],Fe)=>{v.setFromEuler(xe==="z"?new b0(Math.PI/2,0,0):new b0(0,0,-Math.PI/2)),b.compose(new R(X,ne,pe),v,Q.set(1,1,1)),T.setMatrixAt(Fe,b)}),e.add(T);let A=new Ae(new rt(.46,.345,24,18),new Ye({uniforms:{...c0,uTime:i,uPower:r,uThrough:o,tAtlas:{value:n.texture},uGrid:{value:n.grid}},vertexShader:hv,fragmentShader:dv}));A.position.copy(a),A.position.z+=.004,[[.66,.008,.25,.004],[.64,.007,.23,.0115]].forEach(([X,ne,pe,xe])=>h(new k0(X,ne,pe,2,.003),"#F5F1FA",.9,new R(0,xe,.47),5)),h(new k0(.62,.026,.21,4,.01),"#E5B1D5",.95,new R(0,.028,.47),6);let C=[];for(let X=0;X<4;X++)for(let ne=0;ne<14;ne++)C.push([-.26+ne*.04+X%2*.01,.06-X*.04,.032]);C.push([0,-.1,.2]);let se=new s0(new k0(1,1,1,2,.18),d("#F5F1FA",0,tc),C.length);C.forEach(([X,ne,pe],xe)=>{b.compose(new R(X,.048,.47-ne),v.identity(),Q.set(pe,.013,.031)),se.setMatrixAt(xe,b)}),e.add(se);let I=new Ae(new Kt(.005,12,8),new w0({color:15053269}));I.position.set(.24,.145,.292);let H=new Ae(new rt(.95,.75),new Ye({uniforms:{...c0,uI:t},vertexShader:A9,fragmentShader:fv,transparent:!0,depthWrite:!1,blending:Lt}));H.position.set(0,.4,.31),H.renderOrder=9,e.add(A,I,H);let ie=new Ve(1511716),k=new Ve(15053269);return{group:e,screenPos:a,update(X,ne,pe,xe){i.value=X,r.value=ne,s.value=pe,o.value=xe,t.value=Math.min(1,ne*1.1)*(.94+.06*Math.sin(X*9)*Math.sin(X*2.3))*(1-xe*.5);let Fe=.25+pe*.9;l.value.set(Math.cos(Fe)*.8,.75-pe*.15,Math.sin(Fe)*.8).normalize(),I.material.color.copy(ie).lerp(k,Math.min(1,ne*3))}}}var mv=`
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  vT = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  vB = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,vv=`
${m0}
${St}
uniform float uType, uTime, uAlpha, uAspect, uSeed, uDay, uDusk, uGlint;
uniform vec3 uSunDir;
uniform sampler2D tAtlas;
uniform vec2 uGrid;
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
float rr(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// what a mirror sees around here: the day sky beyond the screen, or the dusk of the dream
vec3 env(vec3 r){
  float y = r.y;
  vec3 day = mix(vPeach, vPearl, smoothstep(-0.05, 0.08, y));
  day = mix(day, vSky, smoothstep(0.08, 0.45, y));
  day = mix(day, mix(vSky, vLav, 0.4) * 0.85, smoothstep(0.45, 1.0, y));
  day = mix(day, mix(vMilk, vLilac, 0.4), smoothstep(-0.05, -0.4, y));
  vec3 dusk = mix(vPeach, vPink, smoothstep(-0.02, 0.1, y));
  dusk = mix(dusk, vLav, smoothstep(0.1, 0.35, y));
  dusk = mix(dusk, vPlum * 0.8, smoothstep(0.35, 0.9, y));
  dusk = mix(dusk, mix(vLilac, vPlum, 0.4), smoothstep(-0.05, -0.4, y));
  vec3 c = mix(dusk, day, uDay);
  return c + vMilk * pow(max(dot(r, normalize(uSunDir)), 0.0), 40.0) * 0.8;
}
vec2 cloud(vec2 uv, float v){
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec2(0.0);
  vec4 a = texture2D(tAtlas, (vec2(mod(v, 4.0), floor(v / 4.0)) + uv) / uGrid);
  return a.rg;
}
// each window is a different small dream; par is the view offset, scaled per layer by its depth
vec3 content(vec2 uv, float asp, vec2 par, float t){
  float ty = uType;
  if (ty < 0.5) {               // clouds drifting in a crystal sky
    vec2 u0 = uv + par * 0.05;
    vec3 c = mix(mix(vPearl, vPeach, 0.3), vSky, smoothstep(0.1, 0.9, u0.y));
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      vec2 u = (uv + par * (0.02 + fi * 0.03)) * vec2(asp, 1.0) * (0.9 + fi * 0.4) - vec2(fract(t * (0.01 + fi * 0.008) + uSeed) * 1.6 - 0.4 + fi * 0.5, -0.05 + fi * 0.18);
      vec2 cl = cloud(u, mod(uSeed * 7.0 + fi * 3.0, 8.0));
      c = mix(c, mix(mix(vLav, vSky, 0.4), vMilk, cl.y), cl.x);
    }
    return c;
  } else if (ty < 1.5) {        // a night of stars over a crescent moon
    vec3 c = mix(vNight, vPlum, (uv.y + par.y * 0.1) * 0.7);
    vec2 g = (uv + par * 0.08) * vec2(40.0 * asp, 30.0);
    float h = hash21(floor(g) + uSeed);
    c += mix(vMilk, vSky, h) * step(0.93, h) * smoothstep(0.28, 0.0, length(fract(g) - 0.5)) * (0.5 + 0.5 * sin(t * 2.0 + h * 30.0));
    vec2 mp = (uv + par * 0.03 - vec2(0.64, 0.6)) * vec2(asp, 1.0);
    float m = smoothstep(0.17, 0.162, length(mp)) * (1.0 - smoothstep(0.165, 0.157, length(mp - vec2(0.075, 0.045))));
    return c + vLilac * exp(-length(mp) * 5.0) * 0.25 + mix(vMilk, vLilac, 0.2) * m;
  } else if (ty < 2.5) {        // the dream's sunset over the mirror floor
    vec2 u0 = uv + par * 0.06;
    vec3 c = mix(vPeach, vPink, smoothstep(0.3, 0.5, u0.y));
    c = mix(c, vLav, smoothstep(0.48, 0.75, u0.y));
    c = mix(c, vPlum * 0.9, smoothstep(0.75, 1.0, u0.y));
    vec2 sp = (uv + par * 0.04 - vec2(0.5, 0.4)) * vec2(asp, 1.0);
    float sun = smoothstep(0.31, 0.29, length(sp));
    c = mix(c, mix(vMilk, vPeach, smoothstep(0.2, -0.2, sp.y)), sun);
    float strata = smoothstep(0.012, 0.0, abs(fract(-sp.y * 9.0) - 0.5) - 0.44) * step(sp.y, 0.0) * sun;
    c = mix(c, vLav, strata * 0.4);
    vec2 fu = uv + par * 0.12;
    if (fu.y < 0.36) {
      float z = 0.1 / max(0.37 - fu.y, 0.004);
      vec2 cell = floor(vec2((fu.x - 0.5) * z * 5.0 * asp, z * 2.6 + t * 0.6));
      vec3 tile = mod(cell.x + cell.y, 2.0) < 1.0 ? mix(vPearl, vMilk, 0.5) : mix(vLav, vPlum, 0.4);
      vec3 refl = mix(vPeach, vPink, 0.5) * smoothstep(0.25, 0.0, abs(fu.x - 0.5) * asp) * 0.6;
      c = mix(tile, refl + tile * 0.6, 0.45) * mix(1.0, 0.75, smoothstep(0.36, 0.2, fu.y));
    }
    return c;
  } else if (ty < 3.5) {        // the moon over a sea of cloud
    vec3 c = mix(mix(vLav, vPlum, 0.5), vNight, smoothstep(0.3, 1.0, uv.y + par.y * 0.05));
    vec2 mp = (uv + par * 0.06 - vec2(0.36, 0.7)) * vec2(asp, 1.0);
    c += mix(vMilk, vLilac, 0.3) * smoothstep(0.11, 0.1, length(mp)) + vLilac * exp(-length(mp) * 6.0) * 0.35;
    vec2 u = (uv + par * 0.02) * vec2(asp * 0.8, 1.6) + vec2(t * 0.02 + uSeed, 0.05);
    vec2 cl = cloud(vec2(fract(u.x), u.y), mod(floor(u.x) * 3.0 + uSeed, 8.0));
    return mix(c, mix(mix(vPlum, vLav, 0.5), mix(vPearl, vLilac, 0.4), cl.y), cl.x);
  } else if (ty < 4.5) {        // iridescent drift and glass orbs
    float n = fbm3(vec3((uv + par * 0.05) * 2.0 * vec2(asp, 1.0), t * 0.1 + uSeed));
    vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + n * 1.4 + uv.x * 0.35 + t * 0.05));
    vec3 c = mix(mix(vLilac, vSky, 0.3), film, 0.42) * 0.92 + vMilk * 0.06;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 o = vec2(0.25 + fi * 0.27, 0.35 + 0.25 * sin(fi * 2.1 + uSeed + t * 0.3));
      float rad = 0.08 + fi * 0.03;
      vec2 q = (uv + par * (0.1 + fi * 0.04) - o) * vec2(asp, 1.0);
      float r = length(q) / rad;
      vec3 orb = mix(vMilk, vPink, r * r * 0.6) + vec3(1.0) * smoothstep(0.35, 0.0, length(q / rad + vec2(0.35, -0.4))) * 0.6;
      c = mix(c, orb, smoothstep(1.0, 0.94, r) * 0.85);
    }
    return c;
  } else if (ty < 5.5) {        // marble stairs climbing into the clouds
    vec2 u0 = uv + par * 0.06;
    vec3 c = mix(mix(vPearl, vPeach, 0.3), mix(vLav, vPlum, 0.3), smoothstep(0.2, 1.0, u0.y));
    vec2 su = uv + par * 0.13;
    float x = (su.x - 0.5) * asp;
    float w = mix(0.36, 0.04, su.y);
    float stair = step(abs(x), w) * step(su.y, 0.82);
    float steps = smoothstep(0.35, 0.65, fract(pow(max(1.0 - su.y, 0.001), 0.6) * 22.0));
    c = mix(c, mix(vMilk, vLilac, steps * 0.4) * mix(0.85, 1.0, su.y), stair);
    c = mix(c, vPlum * 0.6, smoothstep(0.012, 0.0, abs(abs(x) - w)) * step(su.y, 0.82) * 0.6);
    vec2 u = (uv + par * 0.03) * vec2(asp, 1.4) - vec2(t * 0.02, -0.2);
    vec2 cl = cloud(vec2(fract(u.x), u.y), mod(floor(u.x) * 5.0 + 2.0, 8.0));
    return mix(c, mix(vLilac, vMilk, cl.y), cl.x * 0.85);
  } else if (ty < 6.5) {        // a compact disc turning slowly
    vec3 c = mix(vPearl, vLilac, uv.y);
    vec2 q = (uv + par * 0.08 - 0.5) * vec2(asp, 1.0);
    float r = length(q) / 0.38;
    float ang = atan(q.y, q.x);
    vec3 rainbow = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ang * 0.32 + t * 0.15 + r * 0.6));
    vec3 disc = mix(vMilk, rainbow, 0.55 * smoothstep(0.3, 0.5, r));
    disc = mix(disc, mix(vMilk, vLilac, 0.3), smoothstep(0.3, 0.28, r));
    return mix(c, disc, smoothstep(1.0, 0.98, r) * (1.0 - smoothstep(0.1, 0.09, r)));
  }
  // 7: an interface panel: soft lines of text and an avatar
  vec3 c = mix(mix(vMilk, vPearl, 0.5), mix(vLilac, vSky, 0.3), uv.y * 0.6);
  vec2 g = uv * vec2(asp, 1.0);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float y = 0.78 - fi * 0.15;
    float len = 0.45 + 0.4 * hash21(vec2(fi, uSeed));
    float l = smoothstep(0.02, 0.0, abs(g.y - y)) * step(0.32, g.x) * step(g.x, 0.32 + len * (asp - 0.42));
    c = mix(c, mix(vLav, vPlum, 0.3), l * 0.55);
  }
  return mix(c, mix(vPink, vLilac, 0.5), smoothstep(0.1, 0.09, length(g - vec2(0.17, 0.74))));
}
void main(){
  vec2 hb = vec2(uAspect * 0.5, 0.5);
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float d = rr(p, hb, 0.07);
  float aa = max(fwidth(d), 1e-4);
  if (d > aa) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 vt = vec3(dot(V, vT), dot(V, vB), dot(V, vN));
  if (vt.z < 0.0) vt = -vt;
  vec2 par = -vt.xy / max(vt.z, 0.25);
  // the frame: a rounded bevel of pink chrome
  float fw = 0.045;
  float s = clamp(-d / fw, 0.0, 1.0);
  vec2 ex = vec2(0.002, 0.0);
  vec2 g2 = normalize(vec2(rr(p + ex, hb, 0.07) - rr(p - ex, hb, 0.07), rr(p + ex.yx, hb, 0.07) - rr(p - ex.yx, hb, 0.07)) + 1e-6);
  vec3 nt = normalize(vec3(g2 * cos(s * 3.14159) * 1.1, 1.0));
  vec3 Nf = normalize(vT * nt.x + vB * nt.y + vN * nt.z);
  if (dot(Nf, V) < 0.0) Nf = -Nf;
  vec3 Rf = reflect(-V, Nf);
  vec3 chrome = env(Rf) * mix(vec3(1.0), mix(vPink, vPearl, 0.3) * 1.12, 0.65);
  chrome += vMilk * pow(max(dot(Rf, normalize(uSunDir)), 0.0), 30.0) * 0.6;
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + vt.z * 1.6 + s * 0.6 + uTime * 0.05));
  chrome = mix(chrome, chrome * (0.6 + 0.8 * film), 0.22);
  // the title bar: frosted pearl, three dots, a thin rule
  float barTop = 0.5 - fw;
  float bar = smoothstep(barTop - 0.095, barTop - 0.09, p.y);
  vec2 cmin = vec2(-hb.x + fw, -0.5 + fw), cmax = vec2(hb.x - fw, barTop - 0.095);
  vec2 cuv = (p - cmin) / (cmax - cmin);
  float casp = (cmax.x - cmin.x) / (cmax.y - cmin.y);
  // glass refraction: the picture bends a little where it meets the frame
  float lens = smoothstep(0.05, 0.0, -d - fw);
  vec3 cc = content(clamp(cuv - g2 * lens * 0.02, 0.0, 1.0), casp, par, uTime);
  vec3 Rg = reflect(-V, vN);
  float fres = pow(1.0 - vt.z, 4.0);
  vec3 glassC = cc * 0.95 + env(Rg) * (0.05 + fres * 0.45) + film * fres * 0.18;
  glassC += vMilk * smoothstep(0.03, 0.0, abs(p.x * 0.35 + p.y - 0.12 + par.x * 0.05)) * 0.07;
  vec3 barC = mix(vMilk, vPearl, 0.4) * (0.9 + 0.1 * vt.z) + env(Rg) * 0.12;
  for (int i = 0; i < 3; i++) {
    vec2 dp = vec2(-hb.x + fw + 0.055 + float(i) * 0.05, barTop - 0.047);
    vec3 dc = i == 0 ? vPink : (i == 1 ? vLilac : vSky);
    barC = mix(barC, dc, smoothstep(0.018, 0.012, length(p - dp)));
  }
  barC = mix(barC, vLav, smoothstep(0.004, 0.0, abs(p.y - (barTop - 0.047))) * step(abs(p.x - 0.05), hb.x * 0.3) * 0.35);
  vec3 inner = mix(glassC, barC, bar);
  float frame = smoothstep(-fw - aa, -fw + aa, d);
  vec3 c = mix(inner, chrome, frame);
  // a glint that runs round the frame on the beat
  c += vMilk * uGlint * frame * smoothstep(0.08, 0.0, abs(fract(atan(p.y, p.x) / 6.2831 + uTime * 0.6) - 0.5));
  float alpha = mix(mix(0.9, 0.95, bar), 1.0, frame) * smoothstep(aa, -aa, d);
  gl_FragColor = vec4(c, alpha * uAlpha);
}
`,gv=[[7,.3,1.45,-.8,.66],[0,.25,1.32,.78,.7],[2,.34,1.42,-.1,.92],[7,.22,1.3,-.9,-.5],[4,.27,1.4,.88,-.46],[3,.24,1.48,-.42,-.82],[7,.2,1.36,.46,-.86]];function C9(n){let e=new ot,t={uTime:{value:0},uDay:{value:1},uDusk:{value:0},uSunDir:{value:Kn},tAtlas:{value:n.texture},uGrid:{value:n.grid}},i=new rt(1,1),r=(m,E,g)=>{let p=new Ye({uniforms:{...c0,...t,uType:{value:m},uAlpha:{value:0},uAspect:{value:E},uSeed:{value:g},uGlint:{value:0}},vertexShader:mv,fragmentShader:vv,transparent:!0,depthWrite:!1,side:mt}),x=new Ae(i,p);return x.frustumCulled=!1,x.renderOrder=7,e.add(x),{mesh:x,mat:p}},s=xt(31),o=[];for(let m=0;m<24;m++){let E=-1.4-m*1.15+(s()-.5)*1,g=s()*Math.PI*2,p=1.6+s()*4.6,x=Math.cos(g)*p*1.4,M=.8+Math.sin(g)*p*.6;Math.abs(x)<1.3&&Math.abs(M-.85)<1&&(x=Math.sign(x||1)*(1.3+s()*.8)),M=Math.max(M,-1.2);let y=.6+s()*s()*1.7,w=1.22+s()*.42,b=r(s()*7|0,w,s()*10);b.home=new R(x,M,E),b.h=y,b.asp=w,b.rot=new b0((s()-.5)*.36,-Math.atan2(x,6)*.8+(s()-.5)*.5,(s()-.5)*.2),b.ph=s()*6.28,b.turn=(s()<.5?-1:1)*(.12+s()*.2),o.push(b)}let l=r(2,1.42,3.3),a=gv.map((m,E)=>Object.assign(r(m[0],m[2],5+E*1.7),{c:m,i:E})),c=new R,u=new R,d=new R,h=new R,f=new R;return{group:e,shared:t,update(m,E,g){t.uTime.value=E;let p=m>=R0-.02&&m<Tt.drop,x=_n.constellation(m);if(e.visible=p||x>.001,!e.visible)return;t.uDay.value=p?1:0,t.uDusk.value=p?0:1,g.getWorldDirection(d),h.crossVectors(d,g.up).normalize(),f.crossVectors(h,d).normalize();let M=Ke(Tt.groove-.1,Tt.groove+1,m),y=Math.exp(-Math.pow((m-Tt.groove)*5,2))+Math.exp(-Math.pow((m-(Tt.groove+.83))*6,2))*.6;for(let w of o)w.mesh.visible=p,p&&(w.mesh.position.copy(w.home),w.mesh.position.y+=Math.sin(E*.7+w.ph)*.05,w.mesh.position.x+=Math.sin(E*.45+w.ph*1.3)*.04,w.mesh.rotation.set(w.rot.x+Math.sin(E*.4+w.ph)*.03,w.rot.y+w.turn*M,w.rot.z+Math.sin(E*.33+w.ph)*.02),w.mesh.scale.set(w.h*w.asp,w.h,1),w.mat.uniforms.uAlpha.value=He(R0-.02,R0+.35,m)*He(.25,.9,w.mesh.position.distanceTo(g.position)),w.mat.uniforms.uGlint.value=y);if(l.mesh.visible=p,p){let w=Ke(6,Tt.drop,m);c.copy(x9),c.y+=Math.sin(E*.6)*.04;let b=1.5;if(w>0){let Q=.68*Math.tan(p0.degToRad(g.fov)/2),_=Q*g.aspect,T=.045,A=.095,C=Math.max(Q/(1-2*T-A),_/Math.max(.2,1.42-2*T))*1.08,se=w*w*(3-2*w);b=tt(b,C,Math.pow(se,1.5)),u.copy(g.position).addScaledVector(d,.34).addScaledVector(f,A/2*b*se),c.lerp(u,se),l.mesh.quaternion.copy(g.quaternion)}else l.mesh.lookAt(g.position);l.mesh.position.copy(c),l.mesh.scale.set(b*1.42,b,1),l.mat.uniforms.uAlpha.value=He(R0,R0+.5,m),l.mat.uniforms.uGlint.value=y}for(let w of a){if(w.mesh.visible=!p&&x>.001,!w.mesh.visible)continue;let[,b,v,Q,_]=w.c,T=Ke(Tt.mark+.5,18.6,m),A=Ke(Tt.brand+.2+w.i*.09,Tt.brand+1.5+w.i*.09,m),C=9,se=Math.tan(p0.degToRad(g.fov/2))*C,I=se*g.aspect,H=Q<0?-1:1,ie=Math.min(I*.86,se*1.75),k=(Q+H*(1-A)*1.2)*ie,X=_*se*.82+.08*se;k*=1-T,X=X*(1-T)+.08*se*T,c.copy(g.position).addScaledVector(d,C+w.i*.15).addScaledVector(h,k).addScaledVector(f,X+Math.sin(E*.8+w.i)*.06),w.mesh.position.copy(c);let ne=b*4.3*(1-T*.7);w.mesh.scale.set(ne*v,ne,1),w.mesh.lookAt(g.position),w.mesh.rotateY(H*-.18*(1-T)),w.mesh.rotateZ(Math.sin(E*.4+w.i*1.3)*.025),w.mat.uniforms.uAlpha.value=x*(1-T)*.78}}}}var P9=`
vec3 bump3y(vec3 x, vec3 yo){ vec3 y = vec3(1.0) - x * x; return clamp(y - yo, 0.0, 1.0); }
// visible wavelength (nm) to RGB (Zucconi's six-bump fit)
vec3 spectral(float w){
  float x = clamp((w - 400.0) / 300.0, 0.0, 1.0);
  const vec3 c1 = vec3(3.54585104, 2.93225262, 2.41593945), x1 = vec3(0.69549072, 0.49228336, 0.27699880), y1 = vec3(0.02312639, 0.15225084, 0.52607955);
  const vec3 c2 = vec3(3.90307140, 3.21182957, 3.96587128), x2 = vec3(0.11748627, 0.86755042, 0.66077860), y2 = vec3(0.84897130, 0.88445281, 0.73949448);
  return bump3y(c1 * (x - x1), y1) + bump3y(c2 * (x - x2), y2);
}
`,Z5=`
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
varying vec3 vC;
void main(){
  vO = position;
  vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,xv=`
${m0}
${P9}
uniform float uA, uFade;
uniform vec3 uSun, uFill;
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
varying vec3 vC;
vec3 env(vec3 r){
  vec3 c = mix(vPeach, vPearl, smoothstep(-0.05, 0.1, r.y));
  c = mix(c, vLilac, smoothstep(0.1, 0.4, r.y));
  return mix(c, vPlum * 0.85, smoothstep(0.4, 1.0, r.y));
}
vec3 diffract(vec3 L, vec3 V, vec3 G){
  float u = abs(dot(L + V, G));
  vec3 c = vec3(0.0);
  for (int m = 1; m <= 3; m++) { float w = u * 1600.0 / float(m); c += spectral(w) * (w > 380.0 && w < 720.0 ? 1.0 : 0.0); }
  return c;
}
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  if (dot(N, V) < 0.0) N = -N;
  float r = length(vO.xy) / 0.6;
  vec3 G = normalize(vW - vC - N * dot(vW - vC, N) + 1e-5);
  float ndv = abs(dot(N, V));
  vec3 base = env(reflect(-V, N)) * 0.62 + vec3(0.22);
  vec3 dif = diffract(normalize(uSun), V, G) * 0.85 + diffract(normalize(uFill), V, G) * 0.5;
  float grooves = 1.0 - smoothstep(0.4, 1.2, fwidth(r * 900.0));
  float data = smoothstep(0.36, 0.38, r) * smoothstep(0.985, 0.97, r);
  vec3 c = mix(base, base * 0.55 + dif, data * 0.85) * (0.94 + 0.06 * grooves * sin(r * 900.0));
  c += vec3(1.0) * pow(max(dot(reflect(-V, N), normalize(uSun)), 0.0), 60.0) * 0.7;
  // the clear hub and its moulded rings
  float hub = 1.0 - smoothstep(0.34, 0.37, r);
  float ringA = smoothstep(0.012, 0.0, abs(r - 0.25)) + smoothstep(0.01, 0.0, abs(r - 0.33)) * 0.6;
  c = mix(c, mix(vMilk, vLilac, 0.25) * 0.9 + ringA * 0.4, hub);
  float alpha = mix(0.96, 0.28 + 0.45 * pow(1.0 - ndv, 2.0) + ringA * 0.4, hub);
  alpha = max(alpha, smoothstep(0.975, 0.995, r) * 0.7);
  gl_FragColor = vec4(c, alpha * uA * uFade);
}
`,yv=`
${m0}
uniform float uA;
uniform vec3 uTint, uSun;
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = abs(dot(N, V));
  float fres = pow(1.0 - ndv, 2.2);
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ndv * 1.8));
  vec3 c = uTint * 0.5 + mix(vMilk, film, 0.4) * fres * 0.8;
  c += vec3(1.0) * pow(max(dot(reflect(-V, N), normalize(uSun)), 0.0), 40.0) * 0.5;
  float a = (0.3 + 0.55 * fres) * uA;
  // screws in the four corners of the face
  vec2 q = abs(vO.xy) - vec2(0.44, 0.26);
  float screw = smoothstep(0.022, 0.016, length(q)) * step(0.05, abs(vO.z));
  c = mix(c, vec3(0.78, 0.78, 0.84), screw);
  a = max(a, screw * uA);
  gl_FragColor = vec4(c, a);
}
`,Qv=`
${m0}
uniform float uA;
uniform vec3 uTint;
varying vec3 vW;
varying vec3 vN;
varying vec3 vO;
float rr(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  vec2 p = vO.xy;
  if (rr(p, vec2(0.42, 0.23), 0.03) > 0.0) discard;
  vec3 V = normalize(cameraPosition - vW);
  float ndv = abs(dot(normalize(vN), V));
  vec3 c = mix(vMilk, uTint, smoothstep(0.05, 0.2, p.y) * 0.8);
  vec3 holo = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ndv * 2.2 + p.x * 1.5));
  c = mix(c, mix(vMilk, holo, 0.55), smoothstep(0.012, 0.0, abs(p.y - 0.115) - 0.018) * 0.8);
  float lines = smoothstep(0.003, 0.0, abs(fract(p.y * 30.0) - 0.5) - 0.47) * step(0.15, p.y) * step(p.y, 0.21);
  c = mix(c, vLav, lines * 0.4);
  float win = rr(p - vec2(0.0, -0.06), vec2(0.27, 0.075), 0.06);
  float a = 1.0;
  if (win < 0.0) { c = mix(vNight, vPlum, 0.35) * 0.8 + vPearl * smoothstep(0.02, 0.0, abs(p.y + 0.02)) * 0.08; a = 0.55; }
  c = mix(c, vPlum, smoothstep(0.006, 0.0, abs(win)) * 0.5);
  gl_FragColor = vec4(c, a * uA);
}
`,Ev=`
${m0}
uniform float uA;
varying vec3 vO;
void main(){
  float r = length(vO.xz);
  float a = atan(vO.z, vO.x);
  vec3 c = mix(vNight, vPlum, 0.4);
  c *= 0.85 + 0.15 * sin(r * 600.0);   // wound tape
  float hub = smoothstep(0.044, 0.04, r);
  float teeth = step(0.5, fract(a / 6.2831 * 6.0)) * step(r, 0.028) * step(0.016, r);
  c = mix(c, vMilk, hub * (1.0 - teeth));
  c = mix(c, vec3(0.08, 0.05, 0.12), smoothstep(0.016, 0.012, r));
  gl_FragColor = vec4(c, uA);
}
`,Mv=`
uniform float uTime, uSeed, uGrow, uGather, uWidth;
uniform vec3 uStart, uEnd, uTarget;
varying float vS;
varying float vSide;
varying vec3 vW;
varying vec3 vN;
vec3 path(float s){
  vec3 ax = mix(uStart, uEnd, s);
  vec3 dir = normalize(uEnd - uStart);
  vec3 p1 = normalize(cross(dir, vec3(0.0, 1.0, 0.0)) + 1e-4);
  vec3 p2 = cross(dir, p1);
  float a = s * 6.2831 * 1.2 + uTime * 0.22 + uSeed;
  float r = (0.35 + 1.5 * sin(s * 3.14159)) * (0.8 + 0.2 * sin(uTime * 0.3 + uSeed));
  vec3 p = ax + (p1 * cos(a) + p2 * sin(a)) * r;
  // the gathering: the head flows into the wordmark first, the tail follows
  float g = clamp(uGather * 1.6 - (1.0 - s) * 0.6, 0.0, 1.0);
  g = g * g * (3.0 - 2.0 * g);
  float ta = s * 9.0 + uTime * 1.4 + uSeed;
  vec3 q = uTarget + vec3(cos(ta) * 1.6 * (1.0 - s * 0.6), sin(ta * 0.7) * 0.25, sin(ta) * 0.5) * (1.0 - uGather * 0.8);
  return mix(p, q, g);
}
void main(){
  float s = uv.y;
  float side = uv.x - 0.5;
  vec3 c = path(s);
  vec3 T = normalize(path(min(s + 0.004, 1.0)) - path(max(s - 0.004, 0.0)) + 1e-5);
  vec3 B = normalize(cross(T, vec3(0.0, 1.0, 0.0)) + 1e-4);
  vec3 Nn = cross(B, T);
  float tw = s * 7.0 + uTime * 0.5 + uSeed;
  vec3 Bt = B * cos(tw) + Nn * sin(tw);
  vec3 p = c + Bt * side * uWidth;
  vS = s; vSide = side;
  vW = p;
  vN = normalize(cross(T, Bt));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`,bv=`
${m0}
${P9}
uniform float uA, uTime, uGrow, uKind;
varying float vS;
varying float vSide;
varying vec3 vW;
varying vec3 vN;
void main(){
  if (vS > uGrow) discard;
  vec3 V = normalize(cameraPosition - vW);
  float ndv = abs(dot(normalize(vN), V));
  vec3 c;
  float a;
  if (uKind < 0.5) {
    // a transparent spectrum: the colours lie across the ribbon, shifting with the angle
    vec3 sp = spectral(410.0 + (vSide + 0.5) * 290.0 + (1.0 - ndv) * 60.0);
    c = mix(vMilk, sp, 0.55) * 1.05 + vMilk * pow(1.0 - ndv, 3.0) * 0.35;
    a = 0.18 + 0.32 * pow(1.0 - ndv, 1.2);
  } else {
    // magnetic tape: dark violet with an iridescent sheen
    vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ndv * 1.6 + vS * 0.7));
    c = mix(vNight, vPlum, 0.5) + mix(vLilac, film, 0.5) * pow(1.0 - ndv, 1.5) * 0.7;
    a = 0.82;
  }
  float edge = smoothstep(0.5, 0.38, abs(vSide));
  float ends = smoothstep(0.0, 0.06, vS) * smoothstep(uGrow, uGrow - 0.06, vS);
  gl_FragColor = vec4(c, a * edge * ends * uA);
}
`;function L9(){let n=new ot,e={value:0},t={value:0},i={value:Kn},r={value:new R(-.5,.6,.62).normalize()},s=xt(23),o=[],l=new Vr(.075,.6,128,2),a=[];for(let p=0;p<7;p++){let x={value:1},M=new Ae(l,new Ye({uniforms:{...c0,uA:e,uFade:x,uSun:i,uFill:r},vertexShader:Z5,fragmentShader:xv,transparent:!0,depthWrite:!1,side:mt}));M.scale.setScalar(.85+s()*.6);let y={obj:M,home:new R((s()-.5)*9,1.8+s()*5.2,-4-s()*19),spin:new R(s()-.5,s()-.5,s()-.5).multiplyScalar(.6),ph:s()*6,fade:x};o.push(y),a.push(y)}let c=new k0(1,.64,.13,4,.035),u=new rt(.86,.48),d=new i0(.1,.1,.09,40),h=[];for(let p=0;p<3;p++){let x=new ot,M=new Ve(["#E5B1D5","#C3B5E9","#A9D9E9"][p]),y=C=>new Ye({uniforms:{...c0,uA:e,uTint:{value:M},uSun:i},vertexShader:Z5,fragmentShader:yv,transparent:!0,depthWrite:!1,side:C}),w=new Ae(c,y(l0)),b=new Ae(c,y(Mn));w.renderOrder=3,b.renderOrder=6;let v=new Ae(u,new Ye({uniforms:{...c0,uA:e,uTint:{value:M}},vertexShader:Z5,fragmentShader:Qv,transparent:!0,depthWrite:!1,side:mt}));v.position.set(0,.04,.05),v.renderOrder=5;let Q=new Ye({uniforms:{...c0,uA:e},vertexShader:Z5,fragmentShader:Ev,transparent:!0,depthWrite:!1}),_=new Ae(d,Q),T=new Ae(d,Q);_.rotation.x=T.rotation.x=Math.PI/2,_.position.set(-.16,-.02,0),T.position.set(.16,-.02,0),_.scale.setScalar(.62),T.scale.setScalar(.62),_.renderOrder=T.renderOrder=4,x.add(w,_,T,v,b),x.scale.setScalar(1.1+s()*.4);let A={obj:x,home:new R((s()-.5)*8,2.4+s()*4.2,-7-s()*15),spin:new R(s()-.5,s()-.5,s()-.5).multiplyScalar(.4),ph:s()*6,reels:[_,T]};o.push(A),h.push(A)}for(let p of o)n.add(p.obj);let f=new rt(1,1,1,240),m=new R,E=[],g=(p,x,M,y,w,b)=>{let v={...c0,uA:e,uTime:t,uSeed:{value:w*2.3},uGrow:{value:0},uGather:{value:0},uWidth:{value:y},uKind:{value:M},uStart:{value:p.home.clone()},uEnd:{value:x},uTarget:{value:m}},Q=new Ae(f,new Ye({uniforms:v,vertexShader:Mv,fragmentShader:bv,transparent:!0,depthWrite:!1,side:mt}));Q.frustumCulled=!1,Q.renderOrder=8,n.add(Q),E.push({m:Q,u:v,src:p,born:b})};return a.slice(0,4).forEach((p,x)=>g(p,p.home.clone().add(new R((x%2?1:-1)*(5+s()*4),2+s()*3,-6-s()*8)),0,.5,x,Tt.iri-.4+x*.35)),h.forEach((p,x)=>g(p,p.home.clone().add(new R((x%2?-1:1)*(4+s()*3),-1.5+s()*3,-5-s()*6)),1,.06,10+x,Tt.iri+.2+x*.4)),{group:n,update(p,x,M,y){let w=p<12?_n.memories(p):1-.6*Ke(Tt.brand-.3,Tt.brand+1.2,p)+.15*Ke(19,21.5,p);if(e.value=w,t.value=x,n.visible=w>.002,!n.visible)return;y&&m.copy(y);let b=_n.gather(p);for(let v of o)if(v.obj.position.copy(v.home),v.obj.position.y+=Math.sin(x*.5+v.ph)*.25,v.obj.rotation.x=v.ph+x*v.spin.x,v.obj.rotation.y=v.ph*.7+x*v.spin.y,v.obj.rotation.z=x*v.spin.z*.5,v.reels)for(let Q of v.reels)Q.rotation.y=x*2.4;for(let v of E)v.u.uStart.value.copy(v.src.obj.position),v.u.uGrow.value=He(v.born,v.born+1.8,p),v.u.uGather.value=b;a.forEach((v,Q)=>{v.fade.value=Q<4?1-.35*He(Tt.iri,Tt.iri+2.5,p)-.4*b:1})}}}var wv=`
${m0}
uniform float uTime, uScale, uA, uSize;
attribute vec4 aSeed;   // phase, size, hue, speed
varying float vA;
varying vec3 vC;
void main(){
  vec3 p = position;
  float t = uTime * (0.4 + aSeed.w);
  p.x += sin(t * 0.6 + aSeed.x * 6.28) * 0.35;
  p.y += sin(t * 0.45 + aSeed.x * 4.0) * 0.25;
  p.z += cos(t * 0.5 + aSeed.x * 5.0) * 0.35;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.5 + 0.5 * sin(uTime * (1.4 + aSeed.w * 2.4) + aSeed.x * 40.0);
  gl_PointSize = clamp(aSeed.y * uSize * uScale / max(-mv.z, 0.01), 1.0, 26.0);
  vA = uA * (0.2 + 0.8 * tw * tw) * smoothstep(0.15, 1.2, -mv.z);
  vC = aSeed.z < 0.34 ? vPink : (aSeed.z < 0.62 ? vSky : (aSeed.z < 0.85 ? vPearl : vLilac));
}
`,_v=`
varying float vA;
varying vec3 vC;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  float core = exp(-r2 * 10.0);
  float star = max(0.0, 1.0 - abs(p.x) * 10.0) * max(0.0, 1.0 - abs(p.y)) + max(0.0, 1.0 - abs(p.y) * 10.0) * max(0.0, 1.0 - abs(p.x));
  float a = (core + star * 0.4) * vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC * a, 1.0);
}
`;function nc(n,e,{seed:t=3,size:i=1}={}){let r=xt(t),s=new Float32Array(n*3),o=new Float32Array(n*4);for(let u=0;u<n;u++)s[u*3]=e[0]+r()*(e[3]-e[0]),s[u*3+1]=e[1]+r()*(e[4]-e[1]),s[u*3+2]=e[2]+r()*(e[5]-e[2]),o.set([r(),.6+r()*r()*1.6,r(),r()],u*4);let l=new ct;l.setAttribute("position",new ut(s,3)),l.setAttribute("aSeed",new ut(o,4));let a=new Ye({uniforms:{...c0,uTime:{value:0},uScale:{value:500},uA:{value:0},uSize:{value:.035*i}},vertexShader:wv,fragmentShader:_v,transparent:!0,depthWrite:!1,blending:Lt}),c=new d0(l,a);return c.frustumCulled=!1,c.renderOrder=9,{object:c,setCount(u){l.setDrawRange(0,Math.min(n,u))},update(u,d,h){a.uniforms.uTime.value=u,a.uniforms.uScale.value=d,a.uniforms.uA.value=h,c.visible=h>.002}}}var Sv=`
${St}
uniform vec2 uGrid;
varying vec2 vUv;
float vfbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float vfbm3(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s * 1.14; }
float h1(float n){ return fract(sin(n) * 43758.5453); }
// a cumulus: a heap of round lobes on a flat base. Each lobe is shaded like a lit sphere (the cauliflower look),
// the front-most lobe at a point decides its light; billowy noise erodes the edges.
float cloudAt(vec2 p, float v, out float lit, bool hi){
  float fam = floor(v / 2.0);
  float wide = fam < 0.5 ? 0.26 : (fam < 1.5 ? 0.4 : (fam < 2.5 ? 0.3 : 0.45));
  float tall = fam < 0.5 ? 0.5 : (fam < 1.5 ? 0.26 : (fam < 2.5 ? 0.36 : 0.12));
  float rmin = fam < 2.5 ? 0.085 : 0.06, rmax = fam < 2.5 ? 0.17 : 0.12;
  vec2 q = p - vec2(0.5, 0.17);
  q += (vec2(vfbm3(p * 4.0 + v * 1.7), vfbm3(p * 4.0 - v * 2.3 + 7.7)) - 0.5) * 0.1;
  vec3 L = normalize(vec3(-0.45, 0.8, 0.5));
  // the flat base body
  float body = 1.0 - smoothstep(0.55, 1.0, length((q - vec2(0.0, 0.08)) / vec2(wide * 1.08, 0.1)));
  float d = body;
  float lsum = body * 0.42, wsum = body * 0.3;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float hx = (h1(v * 13.1 + fi * 7.7) - 0.5) * 2.0;
    float tt = 1.0 - hx * hx;
    float r = mix(rmin, rmax, h1(v * 2.9 + fi * 11.3)) * (0.62 + 0.38 * tt);
    vec2 c = vec2(hx * wide * 0.85, r * 0.55 + h1(v * 5.3 + fi * 3.1) * tall * tt * (r / rmax));
    vec2 dq = (q - c) / r;
    float rr = dot(dq, dq);
    float l = 1.0 - smoothstep(0.35, 1.0, sqrt(rr));
    vec3 n = vec3(dq, sqrt(max(1.0 - min(rr, 1.0), 0.0)));
    float lam = dot(n, L) * 0.5 + 0.5;
    float wgt = l * l * l * (0.5 + n.z + c.y * 2.5);
    lsum += lam * wgt; wsum += wgt;
    d = 1.0 - (1.0 - d) * (1.0 - l);
  }
  lit = lsum / max(wsum, 1e-3);
  float n = hi ? vfbm(p * 15.0 + v * 3.1) : vfbm3(p * 15.0 + v * 3.1);
  float n2 = hi ? vfbm(p * 36.0 - v * 5.7) : 0.5;
  float billow = abs(n * 2.0 - 1.0);
  d = d * 1.2 + (n - 0.5) * 0.72 - billow * 0.18 + (n2 - 0.5) * 0.22;
  lit += (n - 0.5) * 0.34 + (n2 - 0.5) * 0.12;
  d *= smoothstep(-0.05, 0.11, q.y + (n - 0.5) * 0.12);
  vec2 e = min(p, 1.0 - p);
  d *= smoothstep(0.0, 0.06, min(e.x, e.y));
  lit *= mix(0.58, 1.0, smoothstep(0.0, 0.22, q.y));
  return d;
}
void main(){
  vec2 cell = floor(vUv * uGrid);
  vec2 p = fract(vUv * uGrid);
  float v = cell.y * uGrid.x + cell.x;
  float lit;
  float d = cloudAt(p, v, lit, true);
  float a = smoothstep(0.34, 0.6, d);
  // self-shadow: how much cloud lies between this point and the sun
  vec2 Ls = normalize(vec2(-0.45, 0.8)) * 0.024;
  float acc = 0.0, dummy;
  for (int i = 1; i <= 5; i++) acc += max(cloudAt(p + Ls * float(i), v, dummy, false) - 0.4, 0.0);
  float T = exp(-acc * 0.7);
  float light = clamp(lit * mix(0.6, 1.0, T) + (1.0 - a) * 0.12, 0.0, 1.0);
  float depth = smoothstep(0.34, 1.1, d);
  gl_FragColor = vec4(a, light, depth, 1.0);
}
`,Tv=`
attribute vec4 aInfo;     // variant, seed, lit, alpha
uniform float uTime;
varying vec2 vUv;
varying vec4 vInfo;
varying float vDist;
varying float vHeight;
void main(){
  vUv = uv;
  vInfo = aInfo;
  vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 s = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  c.x += sin(uTime * 0.03 + aInfo.y * 6.28) * s.x * 0.05;
  vec4 mv = viewMatrix * c;
  mv.xy += position.xy * s;
  vDist = -mv.z;
  vHeight = c.y;
  gl_Position = projectionMatrix * mv;
}
`,Av=`
uniform sampler2D tAtlas;
uniform vec2 uGrid;
uniform vec3 uLit, uShade, uRim, uFogCol;
uniform float uFogNear, uFogFar, uA, uFlip;
varying vec2 vUv;
varying vec4 vInfo;
varying float vDist;
varying float vHeight;
void main(){
  float v = vInfo.x;
  vec2 cell = vec2(mod(v, uGrid.x), floor(v / uGrid.x));
  vec2 uv = vUv;
  if (vInfo.y > 0.5) uv.x = 1.0 - uv.x;
  vec4 t = texture2D(tAtlas, (cell + uv) / uGrid);
  // the bases melt into the haze instead of ending in a straight line
  float a = t.r * vInfo.w * uA * smoothstep(0.08, 0.34, uv.y);
  if (a < 0.004) discard;
  float light = t.g * mix(0.82, 1.0, vInfo.z);
  vec3 c = mix(uShade, uLit, smoothstep(0.08, 0.95, light));
  // thin, sunlit edges glow softly (silver lining); the dense hearts stay cool
  c += uRim * smoothstep(0.6, 0.0, t.r) * smoothstep(0.4, 0.9, light) * 0.35;
  c = mix(c, uShade * 0.9, t.b * 0.15 * (1.0 - light));
  float f = smoothstep(uFogNear, uFogFar, vDist);
  c = mix(c, uFogCol, f * 0.85);
  gl_FragColor = vec4(c * a, a);
}
`;function I9(n,e=2048){let t=new De(4,2),i=new qt(e,e/2,{generateMipmaps:!0,minFilter:X0,magFilter:M0,depthBuffer:!1}),r=new Ye({uniforms:{uGrid:{value:t}},vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",fragmentShader:Sv,depthTest:!1,depthWrite:!1}),s=new Ae(new rt(2,2),r),o=new ln;o.add(s);let l=new Nn(-1,1,1,-1,0,1),a=n.getRenderTarget(),c=n.toneMapping;return n.toneMapping=Hn,n.setRenderTarget(i),n.render(o,l),n.setRenderTarget(a),n.toneMapping=c,r.dispose(),s.geometry.dispose(),{texture:i.texture,grid:t}}function Y5(n,e){let t=e.length,i=new rt(1,1),r=new N0(new Float32Array(t*4),4);r.setUsage(T0),i.setAttribute("aInfo",r);let s={tAtlas:{value:n.texture},uGrid:{value:n.grid},uTime:{value:0},uA:{value:1},uFlip:{value:0},uLit:{value:new Ve("#FBE7EE")},uShade:{value:new Ve("#9C8CC9")},uRim:{value:new Ve("#FFE3D6")},uFogCol:{value:new Ve("#F2D6E6")},uFogNear:{value:140},uFogFar:{value:520}},o=new Ye({uniforms:s,vertexShader:Tv,fragmentShader:Av,transparent:!0,depthWrite:!1,blending:bn,blendSrc:W0,blendDst:Ei,blendSrcAlpha:W0,blendDstAlpha:Ei}),l=new s0(i,o,t);l.frustumCulled=!1,l.instanceMatrix.setUsage(T0);let a=e.map(f=>({p:new R(f[0],f[1],f[2]),w:f[3],h:f[4],info:[f[5],f[6],f[7],f[8]],d:0})),c=new Mt,u=new R,d=a.slice(),h=t;return{mesh:l,uniforms:s,items:a,setCount(f){h=Math.min(t,f)},update(f,m,E=1){if(s.uTime.value=m,s.uA.value=E,l.visible=E>.003,!l.visible)return;u.setFromMatrixPosition(f.matrixWorld);for(let p=0;p<h;p++)d[p]=a[p];for(let p=0;p<h;p++)d[p].d=d[p].p.distanceToSquared(u);let g=d.slice(0,h).sort((p,x)=>x.d-p.d);for(let p=0;p<g.length;p++){let x=g[p];c.makeScale(x.w,x.h,1).setPosition(x.p),l.setMatrixAt(p,c),r.setXYZW(p,x.info[0],x.info[1],x.info[2],x.info[3])}l.count=g.length,l.instanceMatrix.needsUpdate=!0,r.needsUpdate=!0}}}function F9(n=11){let e=xt(n),t=[],i=[],r=[];for(let o=0;o<26;o++){let l=-Math.PI/2+(e()-.5)*3,a=l+Math.PI/2;Math.abs(a)<.3&&(l=-Math.PI/2+Math.sign(a||1)*(.3+Math.abs(a)*.8));let c=230+e()*120,u=70+e()*90;t.push([Math.cos(l)*c,4+e()*28+u*.12,Math.sin(l)*c,u,u*(.5+e()*.25),e()*8|0,e()<.5?1:0,.6+e()*.4,.9])}for(let o=0;o<110;o++){let l=60-Math.pow(e(),.8)*430,a=60+(60-l)*.7,c=(e()-.5)*2*a,u=26+e()*34+(60-l)*.06;i.push([c,-7.5+e()*4.5,l,u,u*(.42+e()*.2),e()<.6?6+(e()*2|0):e()*6|0,e()<.5?1:0,.5+e()*.5,.95])}for(let o=0;o<46;o++){let l=12-e()*80,a=(e()-.5)*70,c=12+e()*14;i.push([a,-4.8+e()*2.6,l,c,c*(.45+e()*.2),e()<.6?6+(e()*2|0):e()*6|0,e()<.5?1:0,.55+e()*.45,.95])}for(let o=0;o<18;o++){let l=e()<.5?-1:1;r.push([l*(14+e()*40),2+e()*16,10-e()*140,14+e()*16,9+e()*8,e()*6|0,e()<.5?1:0,.7+e()*.3,.75])}let s=i.splice(110);return{horizon:t,sea:s.concat(i),near:r}}var Rv=`
varying vec2 vUv;
float ph(vec2 c, float P){ c = mod(c, P); vec3 p3 = fract(vec3(c.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float pnoise(vec2 p, float P){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(ph(i, P), ph(i + vec2(1.0, 0.0), P), u.x), mix(ph(i + vec2(0.0, 1.0), P), ph(i + vec2(1.0, 1.0), P), u.x), u.y);
}
float cover(vec2 uv){
  float s = 0.0, a = 0.5, P = 6.0;
  vec2 p = uv * P;
  for (int i = 0; i < 6; i++) { float n = pnoise(p, P); s += a * (i < 2 ? n : abs(n * 2.0 - 1.0) * 0.8 + 0.1); p *= 2.0; P *= 2.0; a *= 0.5; }
  return s;
}
void main(){
  float d = cover(vUv);
  float a = smoothstep(0.42, 0.66, d);
  // lit from the side of the sun: brighter where the cover rises toward it
  float e = 1.0 / 512.0;
  float g = cover(vUv + vec2(-e, e) * 3.0) - d;
  float lit = clamp(0.62 + g * 9.0 + (d - 0.5) * 0.9, 0.0, 1.0);
  gl_FragColor = vec4(a, lit, d, 1.0);
}
`;function D9(n,e=512){let t=new qt(e,e,{generateMipmaps:!0,minFilter:X0,magFilter:M0,depthBuffer:!1,wrapS:an,wrapT:an}),i=new Ye({vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",fragmentShader:Rv,depthTest:!1,depthWrite:!1}),r=new ln;r.add(new Ae(new rt(2,2),i));let s=n.getRenderTarget(),o=n.toneMapping;return n.toneMapping=Hn,n.setRenderTarget(t),n.render(r,new Nn(-1,1,1,-1,0,1)),n.setRenderTarget(s),n.toneMapping=o,i.dispose(),t.texture}var Cv=`
varying vec3 vW;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }
`,Pv=`
uniform sampler2D tCover;
uniform vec3 uLit, uShade, uFogCol;
uniform float uTime, uFogNear, uFogFar;
varying vec3 vW;
void main(){
  vec2 p = vW.xz;
  vec3 c = mix(uShade, uFogCol, 0.4) * 0.96;
  vec4 a = texture2D(tCover, p / 90.0 + vec2(uTime * 0.0015, 0.0));
  c = mix(c, mix(uShade, uLit, a.g), a.r * 0.92);
  vec4 b = texture2D(tCover, p / 37.0 + vec2(0.37, 0.61) - vec2(uTime * 0.0024, 0.0));
  c = mix(c, mix(uShade, uLit, b.g), b.r * 0.7);
  float d = length(cameraPosition - vW);
  c = mix(c, uFogCol, smoothstep(uFogNear * 0.4, uFogFar, d) * 0.92);
  gl_FragColor = vec4(c, 1.0);
}
`;function N9(n,e){let t={tCover:{value:n},uTime:{value:0},uLit:e.uLit,uShade:e.uShade,uFogCol:e.uFogCol,uFogNear:e.uFogNear,uFogFar:e.uFogFar},i=new Ae(new rt(1400,1400),new Ye({uniforms:t,vertexShader:Cv,fragmentShader:Pv,depthWrite:!1}));return i.rotation.x=-Math.PI/2,i.position.set(0,-6.2,-200),i.renderOrder=-9,i.frustumCulled=!1,{mesh:i,update(r,s){t.uTime.value=r,i.visible=s}}}var Zs={letters:[{ch:"W",d:"M134.0 94.61999999999989 261.0 711.3599999999999Q262.0 715.9199999999998 272.5 716.4899999999998Q283.0 717.0599999999998 286.0 711.3599999999999L428.7931823730469 397.0829296874999L493.0 711.3599999999999Q494.0 715.9199999999998 504.5 716.4899999999998Q515.0 717.0599999999998 518.0 711.3599999999999L787.0 124.25999999999999Q809.0 75.2399999999999 828.0 51.86999999999995Q847.0 28.5 865.5 21.089999999999975Q884.0 13.67999999999995 902.0 13.67999999999995Q905.0 13.67999999999995 905.0 6.839999999999975Q905.0 0.0 902.0 0.0Q878.0 0.0 861.0 1.7099999999999795Q844.0 3.419999999999959 817.0 3.419999999999959Q785.0 3.419999999999959 764.5 1.7099999999999795Q744.0 0.0 722.0 0.0Q719.0 0.0 719.0 6.839999999999975Q719.0 13.67999999999995 722.0 13.67999999999995Q762.0 13.67999999999995 771.0 43.319999999999936Q780.0 72.95999999999992 759.0 119.69999999999993L553.3961791992188 579.391823272705L493.4685974121094 286.1422265624999L568.0 124.25999999999999Q590.0 75.2399999999999 607.0 51.86999999999995Q624.0 28.5 640.0 21.089999999999975Q656.0 13.67999999999995 673.0 13.67999999999995Q676.0 13.67999999999995 676.0 6.839999999999975Q676.0 0.0 673.0 0.0Q651.0 0.0 636.5 1.7099999999999795Q622.0 3.419999999999959 599.0 3.419999999999959Q576.0 3.419999999999959 561.5 1.7099999999999795Q547.0 0.0 531.0 0.0Q529.0 0.0 529.0 6.839999999999975Q529.0 13.67999999999995 531.0 13.67999999999995Q562.0 13.67999999999995 563.5 39.32999999999993Q565.0 64.9799999999999 541.0 119.69999999999993L484.83563232421875 243.89772583007806L452.0 83.21999999999991Q443.0 36.479999999999905 446.0 25.079999999999927Q449.0 13.67999999999995 468.0 13.67999999999995Q472.0 13.67999999999995 472.0 6.839999999999975Q472.0 0.0 468.0 0.0Q454.0 0.0 436.5 1.7099999999999795Q419.0 3.419999999999959 394.0 3.419999999999959Q376.0 3.419999999999959 354.5 1.7099999999999795Q333.0 0.0 314.0 0.0Q311.0 0.0 311.0 6.839999999999975Q311.0 13.67999999999995 314.0 13.67999999999995Q336.0 13.67999999999995 346.5 31.91999999999996Q357.0 50.15999999999997 367.0 94.61999999999989L420.3968811035156 355.9849694824218L321.05950927734375 577.9701109313964L219.0 83.21999999999991Q212.0 43.319999999999936 225.5 28.499999999999943Q239.0 13.67999999999995 260.0 13.67999999999995Q264.0 13.67999999999995 264.0 6.839999999999975Q264.0 0.0 260.0 0.0Q241.0 0.0 218.0 1.7099999999999795Q195.0 3.419999999999959 162.0 3.419999999999959Q141.0 3.419999999999959 117.5 1.7099999999999795Q94.0 0.0 73.0 0.0Q70.0 0.0 70.0 6.839999999999975Q70.0 13.67999999999995 73.0 13.67999999999995Q99.0 13.67999999999995 112.0 31.91999999999996Q125.0 50.15999999999997 134.0 94.61999999999989Z",x:0,w:830},{ch:"A",d:"M862.0 705.6599999999999Q862.0 712.4999999999999 866.0 712.4999999999999Q892.0 712.4999999999999 910.5 710.2199999999999Q929.0 707.9399999999999 958.0 707.9399999999999Q988.0 707.9399999999999 1020.0 710.2199999999999Q1052.0 712.4999999999999 1074.0 712.4999999999999Q1079.0 712.4999999999999 1079.0 705.6599999999999Q1079.0 698.8199999999999 1075.0 698.8199999999999Q1037.0 698.8199999999999 1018.5 686.28Q1000.0 673.7399999999999 1002.5 644.0999999999999Q1005.0 614.4599999999999 1030.0 564.3L1093.2119140625 433.19999999999993H1284.9270935058594L1315.0 616.7399999999999Q1323.0 664.6199999999999 1311.5 681.7199999999999Q1300.0 698.8199999999999 1259.0 698.8199999999999Q1255.0 698.8199999999999 1255.0 705.6599999999999Q1255.0 712.4999999999999 1259.0 712.4999999999999Q1284.0 712.4999999999999 1308.0 710.2199999999999Q1332.0 707.9399999999999 1362.0 707.9399999999999Q1393.0 707.9399999999999 1419.0 710.2199999999999Q1445.0 712.4999999999999 1470.0 712.4999999999999Q1474.0 712.4999999999999 1474.0 705.6599999999999Q1474.0 698.8199999999999 1470.0 698.8199999999999Q1443.0 698.8199999999999 1430.0 691.4099999999999Q1417.0 683.9999999999999 1412.0 665.7599999999999Q1407.0 647.5199999999999 1402.0 616.7399999999999L1300.0 -9.120000000000005Q1299.0 -12.540000000000077 1291.5 -13.680000000000064Q1284.0 -14.82000000000005 1282.0 -10.260000000000105L1001.0 562.0199999999999Q965.0 636.1199999999999 928.5 667.4699999999999Q892.0 698.8199999999999 866.0 698.8199999999999Q862.0 698.8199999999999 862.0 705.6599999999999ZM1280.2574157714844 404.69999999999993H1106.9536437988281L1236.30224609375 136.43411315917967L1280.2574157714844 404.69999999999993Z",x:900,w:603},{ch:"R",d:"M1587.0 705.6599999999999Q1587.0 712.4999999999999 1591.0 712.4999999999999Q1613.0 712.4999999999999 1643.0 711.3599999999999Q1673.0 710.2199999999999 1704.0 710.2199999999999Q1737.0 710.2199999999999 1765.0 711.3599999999999Q1793.0 712.4999999999999 1816.0 712.4999999999999Q1819.0 712.4999999999999 1819.0 705.6599999999999Q1819.0 698.8199999999999 1815.0 698.8199999999999Q1786.0 698.8199999999999 1772.5 692.55Q1759.0 686.2799999999999 1757.0 669.1799999999998Q1755.0 652.0799999999999 1760.0 620.1599999999999L1799.9717407226562 363.9801727294921Q1801.6070556640625 364.11641052246085 1803.5 364.2299999999999Q1813.0 364.7999999999999 1819.0 364.7999999999999Q1849.0714721679688 364.7999999999999 1877.9278564453125 358.42789123535147Q1913.6859741210938 476.1884335327147 1944.5 553.4699999999999Q1977.0 634.9799999999999 2001.5 673.7399999999999Q2026.0 712.4999999999999 2040.0 712.4999999999999H2176.0Q2179.0 712.4999999999999 2179.0 705.6599999999999Q2179.0 698.8199999999999 2176.0 698.8199999999999Q2141.0 698.8199999999999 2107.0 662.9099999999999Q2073.0 626.9999999999999 2034.0 543.7799999999999Q1996.9359436035156 464.69102142333975 1949.0337524414062 332.06145996093744Q1996.6216735839844 306.6860229492187 2031.0 264.4799999999999Q2070.0 216.5999999999999 2080.0 152.76Q2092.0 76.38 2053.5 36.47999999999996Q2015.0 -3.4200000000000728 1920.0 -3.4200000000000728Q1900.0 -3.4200000000000728 1868.0 -5.684341886080802e-14Q1836.0 3.419999999999959 1813.0 3.419999999999959Q1781.0 3.419999999999959 1752.5 1.7099999999999795Q1724.0 0.0 1702.0 0.0Q1698.0 0.0 1698.0 6.839999999999975Q1698.0 13.67999999999995 1702.0 13.67999999999995Q1732.0 13.67999999999995 1745.5 19.949999999999932Q1759.0 26.219999999999914 1761.0 42.74999999999994Q1763.0 59.27999999999997 1758.0 92.33999999999992L1676.0 620.1599999999999Q1671.0 652.0799999999999 1663.0 669.1799999999998Q1655.0 686.2799999999999 1638.0 692.55Q1621.0 698.8199999999999 1591.0 698.8199999999999Q1587.0 698.8199999999999 1587.0 705.6599999999999ZM1804.904296875 332.3672644042968 1842.0 94.61999999999989Q1848.0 56.999999999999886 1854.5 41.03999999999991Q1861.0 25.079999999999927 1872.5 21.65999999999991Q1884.0 18.239999999999895 1906.0 18.239999999999895Q1936.0 18.239999999999895 1958.0 33.62999999999994Q1980.0 49.01999999999998 1989.0 84.92999999999995Q1998.0 120.83999999999992 1988.0 181.25999999999988Q1976.0 264.4799999999999 1940.5 300.3899999999999Q1905.0 336.2999999999999 1839.0 336.2999999999999Q1830.0 336.2999999999999 1817.0 334.5899999999999Q1810.2850189208984 333.7067156982421 1804.904296875 332.3672644042968Z",x:1573,w:628},{ch:"M",d:"M2283.0 705.6599999999999Q2283.0 712.4999999999999 2286.0 712.4999999999999Q2305.0 712.4999999999999 2325.5 711.3599999999999Q2346.0 710.2199999999999 2369.0 710.2199999999999Q2395.0 710.2199999999999 2415.5 711.3599999999999Q2436.0 712.4999999999999 2454.0 712.4999999999999Q2457.0 712.4999999999999 2457.0 705.6599999999999Q2457.0 698.8199999999999 2454.0 698.8199999999999Q2419.0 698.8199999999999 2406.5 666.3299999999999Q2394.0 633.8399999999999 2403.0 572.2799999999999L2477.8331451416016 99.10833251953125L2590.0 703.3799999999999Q2591.0 707.9399999999999 2596.5 708.51Q2602.0 709.0799999999999 2604.0 704.5199999999999L2882.4827880859375 75.8040856933593L2811.0 620.1599999999999Q2807.0 653.2199999999999 2800.0 670.3199999999999Q2793.0 687.4199999999998 2778.0 693.1199999999999Q2763.0 698.8199999999999 2734.0 698.8199999999999Q2731.0 698.8199999999999 2731.0 705.6599999999999Q2731.0 712.4999999999999 2734.0 712.4999999999999Q2756.0 712.4999999999999 2783.0 711.3599999999999Q2810.0 710.2199999999999 2841.0 710.2199999999999Q2873.0 710.2199999999999 2900.5 711.3599999999999Q2928.0 712.4999999999999 2949.0 712.4999999999999Q2952.0 712.4999999999999 2952.0 705.6599999999999Q2952.0 698.8199999999999 2949.0 698.8199999999999Q2909.0 698.8199999999999 2899.0 683.9999999999999Q2889.0 669.1799999999998 2895.0 620.1599999999999L2964.0 90.05999999999995Q2970.0 42.17999999999995 2988.0 27.92999999999995Q3006.0 13.67999999999995 3039.0 13.67999999999995Q3041.0 13.67999999999995 3041.0 6.839999999999975Q3041.0 0.0 3039.0 0.0Q3024.0 0.0 3009.5 1.1399999999999864Q2995.0 2.2799999999999727 2973.0 2.2799999999999727Q2959.0 2.2799999999999727 2941.5 1.1399999999999864Q2924.0 0.0 2916.0 0.0Q2894.0 0.0 2881.0 28.5L2648.5823364257812 556.5331237792968L2556.0 59.27999999999997Q2549.0 22.799999999999955 2543.0 11.399999999999977Q2537.0 0.0 2526.0 0.0Q2516.0 0.0 2497.5 1.1399999999999864Q2479.0 2.2799999999999727 2455.0 2.2799999999999727Q2438.0 2.2799999999999727 2422.5 1.1399999999999864Q2407.0 0.0 2394.0 0.0Q2392.0 0.0 2392.0 6.839999999999975Q2392.0 13.67999999999995 2394.0 13.67999999999995Q2409.0 13.67999999999995 2425.5 18.809999999999945Q2442.0 23.93999999999994 2456.5 41.039999999999964Q2460.4651794433594 45.716198730468705 2463.794692993164 51.84154174804678L2378.0 574.56Q2368.0 634.9799999999999 2344.0 666.8999999999999Q2320.0 698.8199999999999 2286.0 698.8199999999999Q2283.0 698.8199999999999 2283.0 705.6599999999999Z",x:2271,w:739},{ch:"T",d:"M3201.0 705.6599999999999Q3201.0 712.4999999999999 3203.0 712.4999999999999Q3229.0 712.4999999999999 3261.0 711.3599999999999Q3293.0 710.2199999999999 3328.0 710.2199999999999Q3366.0 710.2199999999999 3397.5 711.3599999999999Q3429.0 712.4999999999999 3454.0 712.4999999999999Q3456.0 712.4999999999999 3456.0 705.6599999999999Q3456.0 698.8199999999999 3454.0 698.8199999999999Q3418.0 698.8199999999999 3401.0 693.1199999999999Q3384.0 687.4199999999998 3381.0 670.3199999999999Q3378.0 653.2199999999999 3383.0 620.1599999999999L3464.0 94.61999999999989Q3470.0 53.57999999999993 3479.5 38.759999999999934Q3489.0 23.93999999999994 3520.0 23.93999999999994H3536.0Q3574.0 23.93999999999994 3598.5 45.029999999999916Q3623.0 66.11999999999989 3632.5 104.30999999999989Q3642.0 142.4999999999999 3633.0 192.65999999999997Q3632.6571655273438 194.22342956542957 3633.1371459960938 195.31781982421865Q3634.05712890625 197.41541564941394 3638.0 197.78999999999996Q3644.0 198.3599999999999 3645.0 194.93999999999994Q3647.0 180.1199999999999 3652.0 151.0499999999999Q3657.0 121.9799999999999 3663.5 87.77999999999992Q3670.0 53.57999999999993 3676.5 22.22999999999996Q3683.0 -9.120000000000005 3687.0 -26.220000000000027Q3687.4144897460938 -28.11014282226563 3686.798095703125 -29.314782714843773Q3685.927490234375 -31.016293945312555 3683.0 -31.350000000000023Q3678.0 -31.920000000000073 3676.0 -28.5Q3669.0 -10.260000000000105 3653.5 -5.130000000000052Q3638.0 0.0 3610.0 0.0Q3576.0 0.0 3535.0 1.7099999999999795Q3494.0 3.419999999999959 3434.0 3.419999999999959Q3387.0 3.419999999999959 3337.5 2.2799999999999727Q3288.0 1.1399999999999864 3251.0 0.0Q3240.0 0.0 3225.0 -3.420000000000016Q3210.0 -6.840000000000032 3212.0 -23.940000000000055Q3212.2886657714844 -24.927202148437573 3212.0357208251953 -25.676927490234448Q3211.412368774414 -27.52455688476573 3207.5 -27.930000000000064Q3202.0 -28.5 3200.0 -25.08000000000004Q3197.0 -5.7000000000000455 3191.0 25.64999999999992Q3185.0 56.999999999999886 3178.0 90.05999999999989Q3171.0 123.11999999999989 3164.5 151.0499999999999Q3158.0 178.9799999999999 3154.0 194.93999999999994Q3153.823532104492 195.3423468017578 3153.849479675293 195.7269506835937Q3153.970588684082 197.52176879882802 3158.5 198.92999999999995Q3164.0 200.63999999999993 3165.0 197.2199999999999Q3179.0 144.77999999999997 3203.0 106.01999999999998Q3227.0 67.25999999999999 3258.5 45.599999999999966Q3290.0 23.93999999999994 3325.0 23.93999999999994H3341.0Q3371.0 23.93999999999994 3378.5 37.049999999999955Q3386.0 50.15999999999997 3379.0 92.33999999999992L3298.0 620.1599999999999Q3293.0 653.2199999999999 3284.0 670.3199999999999Q3275.0 687.4199999999998 3256.5 693.1199999999999Q3238.0 698.8199999999999 3203.0 698.8199999999999Q3201.0 698.8199999999999 3201.0 705.6599999999999Z",x:3080,w:553},{ch:"H",d:"M3712.0 705.6599999999999Q3712.0 712.4999999999999 3715.0 712.4999999999999Q3737.0 712.4999999999999 3764.0 711.3599999999999Q3791.0 710.2199999999999 3821.0 710.2199999999999Q3853.0 710.2199999999999 3881.0 711.3599999999999Q3909.0 712.4999999999999 3931.0 712.4999999999999Q3934.0 712.4999999999999 3934.0 705.6599999999999Q3934.0 698.8199999999999 3931.0 698.8199999999999Q3890.0 698.8199999999999 3880.0 683.9999999999999Q3870.0 669.1799999999998 3878.0 620.1599999999999L3919.0889434814453 356.81999999999994H4201.587860107422L4161.0 620.1599999999999Q4156.0 653.2199999999999 4148.5 670.3199999999999Q4141.0 687.4199999999998 4126.5 693.1199999999999Q4112.0 698.8199999999999 4083.0 698.8199999999999Q4081.0 698.8199999999999 4081.0 705.6599999999999Q4081.0 712.4999999999999 4083.0 712.4999999999999Q4105.0 712.4999999999999 4133.5 711.3599999999999Q4162.0 710.2199999999999 4192.0 710.2199999999999Q4223.0 710.2199999999999 4251.0 711.3599999999999Q4279.0 712.4999999999999 4298.0 712.4999999999999Q4301.0 712.4999999999999 4301.0 705.6599999999999Q4301.0 698.8199999999999 4298.0 698.8199999999999Q4258.0 698.8199999999999 4248.0 683.9999999999999Q4238.0 669.1799999999998 4245.0 620.1599999999999L4327.0 92.33999999999992Q4332.0 60.41999999999996 4339.5 43.319999999999936Q4347.0 26.219999999999914 4362.0 19.949999999999932Q4377.0 13.67999999999995 4404.0 13.67999999999995Q4406.0 13.67999999999995 4406.0 6.839999999999975Q4406.0 0.0 4404.0 0.0Q4383.0 0.0 4354.5 1.7099999999999795Q4326.0 3.419999999999959 4296.0 3.419999999999959Q4266.0 3.419999999999959 4238.5 1.7099999999999795Q4211.0 0.0 4190.0 0.0Q4187.0 0.0 4187.0 6.839999999999975Q4187.0 13.67999999999995 4190.0 13.67999999999995Q4231.0 13.67999999999995 4240.0 30.209999999999923Q4249.0 46.739999999999895 4242.0 94.61999999999989L4206.156188964844 327.1799999999999H3923.713668823242L3960.0 94.61999999999989Q3965.0 62.69999999999993 3972.5 45.029999999999916Q3980.0 27.3599999999999 3994.5 20.519999999999925Q4009.0 13.67999999999995 4038.0 13.67999999999995Q4040.0 13.67999999999995 4040.0 6.839999999999975Q4040.0 0.0 4038.0 0.0Q4017.0 0.0 3988.0 1.7099999999999795Q3959.0 3.419999999999959 3928.0 3.419999999999959Q3898.0 3.419999999999959 3871.5 1.7099999999999795Q3845.0 0.0 3822.0 0.0Q3820.0 0.0 3820.0 6.839999999999975Q3820.0 13.67999999999995 3822.0 13.67999999999995Q3863.0 13.67999999999995 3873.5 29.069999999999936Q3884.0 44.45999999999992 3876.0 92.33999999999992L3794.0 620.1599999999999Q3789.0 653.2199999999999 3781.5 670.3199999999999Q3774.0 687.4199999999998 3759.0 693.1199999999999Q3744.0 698.8199999999999 3715.0 698.8199999999999Q3712.0 698.8199999999999 3712.0 705.6599999999999Z",x:3703,w:674}],width:4377,cap:712.5,box:[70,-31.4,4406,716.5]};var $5=120,K5=()=>{let[n,e,t,i]=Zs.box;return{x:n-$5,y:e-$5,w:t-n+$5*2,h:i-e+$5*2}};function H9(n,e,t,i,r){let s=0;i[0]=0,r[0]=-1/0,r[1]=1/0;for(let o=1;o<e;o++){let l=(n[o]+o*o-(n[i[s]]+i[s]*i[s]))/(2*o-2*i[s]);for(;l<=r[s];)s--,l=(n[o]+o*o-(n[i[s]]+i[s]*i[s]))/(2*o-2*i[s]);s++,i[s]=o,r[s]=l,r[s+1]=1/0}s=0;for(let o=0;o<e;o++){for(;r[s+1]<o;)s++;t[o]=(o-i[s])*(o-i[s])+n[i[s]]}}function Lv(n){let e=K5(),t=n,i=Math.round(n*e.h/e.w/4)*4,r=document.createElement("canvas");r.width=t,r.height=i;let s=r.getContext("2d",{willReadFrequently:!0}),o=t/e.w;s.setTransform(o,0,0,o,-e.x*o,-e.y*o),s.fillStyle="#fff";for(let M of Zs.letters)s.fill(new Path2D(M.d));let l=s.getImageData(0,0,t,i),a=l.data,c=1e20,u=t*i,d=new Float64Array(u);for(let M=0;M<u;M++)d[M]=a[M*4]>127?c:0;let h=Math.max(t,i),f=new Float64Array(h),m=new Float64Array(h),E=new Int32Array(h),g=new Float64Array(h+1);for(let M=0;M<t;M++){for(let y=0;y<i;y++)f[y]=d[y*t+M];H9(f,i,m,E,g);for(let y=0;y<i;y++)d[y*t+M]=m[y]}for(let M=0;M<i;M++){for(let y=0;y<t;y++)f[y]=d[M*t+y];H9(f,t,m,E,g);for(let y=0;y<t;y++)d[M*t+y]=m[y]}let p=Math.max(3,t/210);for(let M=0;M<u;M++){let y=Math.min(1,Math.max(0,(Math.sqrt(d[M])-.5)/p));a[M*4+1]=Math.round(Math.sqrt(1-(1-y)*(1-y))*255),a[M*4+2]=0,a[M*4+3]=255}s.setTransform(1,0,0,1,0,0),s.putImageData(l,0,0);let x=new Q0(r);return x.colorSpace=q0,x.generateMipmaps=!0,x.minFilter=X0,x.anisotropy=4,{tex:x,W:t,H:i}}var Iv=`
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  vT = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
  vB = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,Fv=`
${m0}
${St}
uniform sampler2D tMark;
uniform vec2 uTexel;
uniform float uTime, uGlass, uChrome, uAlpha, uGlint, uAspect;
uniform vec3 uSunDir;
varying vec2 vUv;
varying vec3 vW;
varying vec3 vN;
varying vec3 vT;
varying vec3 vB;
vec3 env(vec3 r){
  float y = r.y;
  vec3 c = mix(vPeach, vMilk, smoothstep(-0.02, 0.1, y)) * 1.1;
  c = mix(c, vLilac, smoothstep(0.1, 0.32, y));
  c = mix(c, vLav * 0.85, smoothstep(0.32, 0.7, y));
  c = mix(c, vPlum * 0.7, smoothstep(0.7, 1.0, y));
  // below the horizon: a deep violet band, then the tiled floor
  vec2 fp = r.xz / max(-y, 0.05) * 1.1;
  float tiles = mod(floor(fp.x) + floor(fp.y), 2.0);
  vec3 low = mix(vPlum * 0.55, mix(mix(vMilk, vLilac, 0.3), mix(vLav, vPlum, 0.45), tiles * 0.7), smoothstep(-0.08, -0.4, y));
  c = mix(c, low, smoothstep(0.0, -0.05, y));
  c += vMilk * exp(-abs(y - 0.012) * 55.0) * 0.8;
  return c;
}
void main(){
  vec4 m = texture2D(tMark, vUv);
  float cov = m.r;
  float h = m.g;
  float halo = texture2D(tMark, vUv, 4.5).r;
  if (cov < 0.003 && halo < 0.01) discard;
  float hx = texture2D(tMark, vUv + vec2(uTexel.x * 1.5, 0.0)).g - texture2D(tMark, vUv - vec2(uTexel.x * 1.5, 0.0)).g;
  float hy = texture2D(tMark, vUv + vec2(0.0, uTexel.y * 1.5)).g - texture2D(tMark, vUv - vec2(0.0, uTexel.y * 1.5)).g;
  // the faces are gently curved (top tilted up, foot tilted down), so the chrome carries a horizon band
  float yy = (vUv.y - 0.5) * 2.0;
  vec3 nt = normalize(vec3(-hx, -hy + yy * 0.32, 0.42));
  vec3 N = normalize(vT * nt.x + vB * nt.y + vN * nt.z);
  vec3 V = normalize(cameraPosition - vW);
  vec3 R = reflect(-V, N);
  float ndv = max(dot(N, V), 0.0);
  vec3 L1 = normalize(uSunDir), L2 = normalize(vec3(-0.6, 0.7, 0.5));
  float sp = pow(max(dot(R, L1), 0.0), 50.0) * 1.2 + pow(max(dot(R, L2), 0.0), 90.0) * 1.6;
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + ndv * 1.5 + h * 0.5 + vUv.x * 0.6 + uTime * 0.04));
  film = mix(film, mix(vLilac, vSky, film.b), 0.4);
  // polished chrome with a pearl skin; the iridescence lives mostly on the bevels
  vec3 chrome = env(R) * vec3(0.95, 0.94, 1.0);
  chrome = mix(chrome, chrome * (0.55 + 0.9 * film), 0.24 + 0.3 * (1.0 - h));
  chrome += vMilk * sp;
  // clear crystal: bright bevels, a faint body, a little spectrum where the glass is thinnest
  vec3 glassC = env(R) * 0.42 * (1.0 - h * 0.6) + vMilk * pow(1.0 - ndv, 2.0) * 0.7 + film * (1.0 - h) * 0.25 + vMilk * sp * 0.8;
  float shape = smoothstep(uGlass * 1.15, uGlass * 1.15 - 0.18, h);
  float glassA = (0.18 + 0.72 * (1.0 - h)) * cov * shape;
  // the liquid chrome arrives from the middle, where the ribbons met, with an iridescent front
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  float dd = length(q) / (uAspect * 0.5) + (vnoise(vUv * vec2(36.0, 7.0) + uTime * 0.4) - 0.5) * 0.14;
  float front = uChrome * 1.3 - 0.12;
  float fill = smoothstep(front, front - 0.06, dd) * step(0.001, uChrome);
  float rim = smoothstep(0.05, 0.0, abs(dd - front + 0.025)) * step(0.001, uChrome) * (1.0 - step(0.999, uChrome));
  vec3 c = mix(glassC, chrome, fill) + mix(vPink, vSky, 0.5 + 0.5 * sin(dd * 30.0 + uTime)) * rim * 1.1;
  float a = mix(glassA, cov, fill) + rim * cov * 0.6;
  // a glint across the polished faces
  float gl = smoothstep(0.035, 0.0, abs(vUv.x * uAspect * 0.22 - vUv.y * 0.35 - (uGlint * 1.6 - 0.3)));
  c += vMilk * gl * cov * fill * 0.9 * step(0.001, uGlint) * (1.0 - step(0.999, uGlint));
  // a soft violet shadow behind the letters, for depth and legibility over the bright sky
  float sh = smoothstep(0.0, 0.45, halo) * (1.0 - cov) * 0.62 * max(uGlass, fill);
  vec3 outc = c * a + vNight * 0.6 * sh * (1.0 - a);
  float outa = a + sh * (1.0 - a);
  gl_FragColor = vec4(outc * uAlpha, outa * uAlpha);
}
`;function U9(n=2048){let{tex:e,W:t,H:i}=Lv(n),r=K5(),s={...c0,tMark:{value:e},uTexel:{value:new De(1/t,1/i)},uTime:{value:0},uGlass:{value:0},uChrome:{value:0},uAlpha:{value:0},uGlint:{value:0},uAspect:{value:r.w/r.h},uSunDir:{value:new R(0,.1,-1)}},o=new Ae(new rt(1,1),new Ye({uniforms:s,vertexShader:Iv,fragmentShader:Fv,transparent:!0,depthWrite:!1,depthTest:!1,blending:bn,blendSrc:W0,blendDst:Ei}));o.renderOrder=20,o.frustumCulled=!1,o.visible=!1;let l=new R,a=new R,c=new R;return{mesh:o,aspect:r.w/r.h,update(u,d,h,f,{glass:m,chrome:E,glint:g,alpha:p,time:x,sunDir:M}){if(o.visible=p>.002&&!!d&&d.width>1,!o.visible)return;s.uGlass.value=m,s.uChrome.value=E,s.uGlint.value=g,s.uAlpha.value=p,s.uTime.value=x,M&&s.uSunDir.value.copy(M);let y=6,w=2*y*Math.tan(p0.degToRad(u.fov)/2)/f;u.getWorldDirection(l),a.set(1,0,0).applyQuaternion(u.quaternion),c.set(0,1,0).applyQuaternion(u.quaternion);let b=d.left+d.width/2,v=d.top+d.height/2;o.position.copy(u.position).addScaledVector(l,y).addScaledVector(a,(b-h/2)*w).addScaledVector(c,(f/2-v)*w),o.quaternion.copy(u.quaternion),o.scale.set(d.width*w,d.height*w,1)},worldCenter(u){return u.copy(o.position)}}}var Qa={ultra:{dpr:2,refl:.6,samples:4,bloom:!0,flies:3,dust:900,taps:7,sea:156,horizon:26,near:18,atlas:2048},high:{dpr:1.6,refl:.5,samples:4,bloom:!0,flies:3,dust:720,taps:7,sea:156,horizon:26,near:18,atlas:2048},medium:{dpr:1.25,refl:.4,samples:2,bloom:!0,flies:2,dust:520,taps:5,sea:120,horizon:22,near:12,atlas:2048},low:{dpr:1,refl:.3,samples:0,bloom:!0,flies:2,dust:340,taps:4,sea:92,horizon:18,near:8,atlas:1024},lite:{dpr:.85,refl:.22,samples:0,bloom:!1,flies:1,dust:200,taps:3,sea:70,horizon:14,near:6,atlas:1024}},Dv=n=>e=>n?{...e,samples:0,dpr:Math.min(e.dpr,1.35),refl:Math.min(e.refl,.34),atlas:1024}:e,Ma={END:3.78,DISSOLVE:3.5},Nv={uniforms:{tDiffuse:{value:null},uFade:{value:1},uTime:{value:0},uVig:{value:1},uGrain:{value:.016},uRes:{value:new De(1,1)},uRipple:{value:new R(.5,.5,-1)},uDim:{value:0},uPass:{value:0},uWhite:{value:0},uTaps:{value:7},uWipe:{value:0}},vertexShader:`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform float uFade, uTime, uVig, uGrain, uDim, uPass, uWhite, uTaps, uWipe;
    uniform vec2 uRes;
    uniform vec3 uRipple;
    varying vec2 vUv;
    const vec3 PLUM = vec3(0.325, 0.255, 0.431);
    const vec3 LAV = vec3(0.588, 0.514, 0.773);
    const vec3 PEARL = vec3(0.969, 0.867, 0.922);
    const vec3 MILK = vec3(0.961, 0.945, 0.98);
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      if (uRipple.z > 0.0 && uRipple.z < 1.0){
        vec2 asp = vec2(uRes.x / uRes.y, 1.0);
        vec2 d = (uv - uRipple.xy) * asp;
        float r = length(d);
        float x = r - uRipple.z * 1.9;
        float w = exp(-x * x * 70.0) * (1.0 - uRipple.z);
        uv -= (d / max(r, 1e-4)) / asp * w * 0.022;
      }
      if (uPass > 0.0){
        vec2 c0 = uv - 0.5;
        uv = 0.5 + c0 * (1.0 - uPass * 0.45 * dot(c0, c0));
      }
      vec2 cc = uv - 0.5;
      float e = dot(cc, cc);
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (uPass > 0.0 || uWipe > 0.001){
        // light streaming toward the centre: the sun ahead, or the glass we pass through
        float s = max(uPass * 0.11, uWipe * 0.16);
        vec3 acc = c; float ws = 1.0;
        for (int i = 1; i < 8; i++){
          if (float(i) > uTaps) break;
          float k = float(i) / uTaps;
          float w = 1.0 - k * 0.55;
          acc += texture2D(tDiffuse, mix(uv, vec2(0.5), k * s)).rgb * w; ws += w;
        }
        c = mix(c, acc / ws, min(1.0, max(uPass * 1.2, uWipe)) * smoothstep(0.0, 0.05, e));
        // a little spectral dispersion only while we travel
        float ca = (uPass + uWipe) * 0.0025 * smoothstep(0.05, 0.4, e);
        c.r = mix(c.r, texture2D(tDiffuse, uv - cc * ca).r, 0.8);
        c.b = mix(c.b, texture2D(tDiffuse, uv + cc * ca).b, 0.8);
      }
      // a gentle filmic S-curve: deeper violet shadows, highlights that roll off instead of clipping
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 sc = c * c * (3.0 - 2.0 * c);
      c = mix(c, sc, 0.32);
      l = dot(c, vec3(0.299, 0.587, 0.114));
      c += PLUM * 0.03 * (1.0 - smoothstep(0.0, 0.2, l));
      c = mix(c, c * mix(vec3(1.0), PEARL, 0.25), smoothstep(0.7, 1.0, l) * 0.35);
      float vig = smoothstep(1.1, 0.25, length(cc * vec2(1.0, 1.15)));
      c *= mix(vec3(1.0), mix(LAV * 0.7, vec3(1.0), vig), uVig * 0.7);
      c += MILK * uWipe * 0.22;
      c *= 1.0 - uDim;
      c = mix(c, PEARL * (0.95 + 0.05 * smoothstep(0.4, 0.0, e)), uWhite);
      float g = h(uv * uRes + fract(uTime * 7.13) * 91.0) - 0.5;
      c += g * uGrain * (0.6 + 0.4 * (1.0 - l));
      gl_FragColor = vec4(max(c, 0.0) * uFade, 1.0);
    }
  `},Hv={uniforms:{tDiffuse:{value:null}},vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:`uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      bvec3 bad = bvec3(isnan(c.r) || isinf(c.r) || c.r != c.r, isnan(c.g) || isinf(c.g) || c.g != c.g, isnan(c.b) || isinf(c.b) || c.b != c.b);
      gl_FragColor = vec4(any(bad) ? vec3(0.0) : clamp(c.rgb, 0.0, 40.0), 1.0); }`},Uv=[[wn.plum,wn.lav,wn.lilac,wn.pink,wn.pearl,wn.sky],["#3E3A78","#7A8BCB",wn.sky,"#CFE9F3",wn.milk,"#FFFFFF"],["#5A2F5E","#B36FA6",wn.pink,"#F7CFE3",wn.pearl,wn.lilac]],Ea=[{near:[-1.3,3.7,-12.5],far:[-2.2,3.5,-21.5],r:[2,.55,1.4],w:.52,ph:.4,birth:9.5},{near:[2.1,4.5,-15],far:[2.7,4.7,-27],r:[2.4,.7,1.8],w:-.41,ph:2.2,birth:10.3},{near:[-.1,2.9,-18],far:[-.6,2.5,-32],r:[2.8,.6,2.2],w:.34,ph:4.1,birth:11.1}];function B9(n,e,t){let i=Ea[n],r=Ke(13.2,19.5,e),s=i.ph+e*i.w;return t[0]=tt(i.near[0],i.far[0],r)+Math.sin(s)*i.r[0]+Math.sin(s*2.3+n)*.3,t[1]=tt(i.near[1],i.far[1],r)+Math.sin(s*1.7+n)*i.r[1],t[2]=tt(i.near[2],i.far[2],r)+Math.cos(s)*i.r[2],t}var Bv={lit:new Ve("#FFF8F6"),shade:new Ve("#A7B6DD"),rim:new Ve("#FFE8E4"),fog:new Ve("#F2E5EE")},kv={lit:new Ve("#FBDAD5"),shade:new Ve("#8576BA"),rim:new Ve("#FFD5C4"),fog:new Ve("#EAC6D8")},Ov=[Tt.groove,Tt.drop,Tt.iri,Tt.brand,Tt.mark,Tt.login],zv=n=>Ov.reduce((e,t)=>e+Math.exp(-Math.pow((n-t)*3.2,2))*(n>t-.3?1:0),0);function k9(n,e={}){let t=new hr({canvas:n,antialias:!1,alpha:!1,powerPreference:"high-performance",stencil:!1});t.setClearColor(328458,1);let i=new URLSearchParams(location.search).get("tm");t.toneMapping=i==="agx"?Xr:ai,t.toneMappingExposure=i==="agx"?1.12:.96,t.outputColorSpace=h0;let r=new ln,s=new D0(42,1,.03,2400),o=Qa[e.quality]?e.quality:"high",l=Dv(!!e.touch),a=l(Qa[o]),c=1,u=1,d=1,h=42,f=I9(t,a.atlas),m=F9(11),E=Y5(f,m.sea),g=Y5(f,m.horizon),p=Y5(f,m.near);g.mesh.renderOrder=-7.5,E.mesh.renderOrder=-7,p.mesh.renderOrder=-5;let x=[g,E,p],M=N9(D9(t,a.atlas<2048?256:512),E.uniforms),y={value:0},w={value:0},b=E9(),v=M9(512,512),Q=S9(y,w),_=R9(f),T=C9(f),A=L9(),C=U9(e.touch||a.atlas<2048?1536:2048),se=nc(Qa.ultra.dust,[-13,.3,-70,13,12,10],{seed:5}),I=nc(140,[-.9,.05,-.6,.9,1.1,1.3],{seed:9,size:.18}),H=Ea.map((V,G)=>{let j=q5();j.setColors(Uv[G]),j.setLight(Kn.clone()),j.group.scale.setScalar(1.55),j.setEmerge(0);let le={t:0};return j.setPath((Y,Ne)=>B9(G,le.t+Y,Ne)),{b:j,clock:le,i:G}}),ie=new ot;ie.add(_.group,I.object);let k=new ot;k.add(Q.group,A.group,se.object,...H.map(V=>V.b.object)),r.add(b.group,M.mesh,v.mesh,g.mesh,E.mesh,p.mesh,ie,k,T.group,C.mesh);let X=new qt(4,4,{type:o0,samples:a.samples}),ne=new fr(t,X),pe=new wi(new De(256,256),.3,.5,.92),xe=new On(Nv);ne.addPass(new pr(r,s)),ne.addPass(new On(Hv)),ne.addPass(pe),ne.addPass(new mr),ne.addPass(xe);let Fe={x:0,y:0,tx:0,ty:0},ze={on:!1,ps:0,c0:new R,l0:new R,start:new R,reborn:-1},Pe=new R,ue=new R,me=new R,W=new R,O=new R,P=new R,B=xa.clone(),oe=!1,J=0,ce=xt(42),L=H[0],ee=V=>108*Math.pow(Ke(.12,3.95,V),1.45);function re(V,G,j){let le=He(0,1.5,V);G.set(tt(ze.c0.x,0,le),ze.c0.y+.85*He(.15,1.8,V)-.35*He(2.2,3.7,V),ze.c0.z-ee(V)),j.lerpVectors(ze.l0,B,He(.25,2.4,V))}function N(V,G){let j=Ke(0,1.15,V),le=V*5.2,Y=ze.start.x+Math.sin(le)*.22*(1-j*.6),Ne=.12+j*2.4,Ue=ze.start.z+Math.cos(le)*.18;re(V,Pe,ue);let ye=Pe.x+Math.sin(V*2.3)*.45,U=Pe.y+.3+Math.sin(V*3.2)*.14,fe=Pe.z-3-1.4*He(1,3.2,V),be=Ke(.55,1.95,V);return G[0]=tt(Y,ye,be),G[1]=tt(Ne,U,be),G[2]=tt(Ue,fe,be),G}function te(){return u*d/(2*Math.tan(p0.degToRad(s.fov)/2))}let he={renderer:t,scene:r,camera:s,composer:ne,theme:"vapor",water:{drop(V,G,j=.4,le=1){return v.ring(V,G,J,Math.min(2.2,.35+le*.4)),!0}},frame:{center:new R},get quality(){return o},setQuality(V){if(Qa[V]){o=V,a=l(Qa[V]),pe.enabled=a.bloom,se.setCount(a.dust),E.setCount(a.sea),g.setCount(a.horizon),p.setCount(a.near),xe.uniforms.uTaps.value=a.taps;for(let G of[ne.renderTarget1,ne.renderTarget2])G.samples!==a.samples&&(G.samples=a.samples,G.dispose());he.resize(c,u)}},resize(V,G){c=Math.max(1,V),u=Math.max(1,G),d=Math.min(window.devicePixelRatio||1,a.dpr),t.setPixelRatio(d),t.setSize(c,u,!1),ne.setPixelRatio(d),ne.setSize(c,u),v.setSize(c*d*a.refl,u*d*a.refl),s.aspect=c/u,s.fov=h=Vs(s.aspect),s.updateProjectionMatrix(),xe.uniforms.uRes.value.set(c*d,u*d)},pointer(V,G){Fe.tx=V,Fe.ty=G},async warmup(){let V=[];r.traverse(G=>{G!==r&&!G.visible&&(V.push(G),G.visible=!0)});try{t.setRenderTarget(ne.readBuffer),t.compileAsync&&t.extensions.has("KHR_parallel_shader_compile")?await Promise.race([t.compileAsync(r,s),new Promise(G=>setTimeout(G,5e3))]):t.compile(r,s)}catch{}t.setRenderTarget(null);try{ne.render()}catch{}V.forEach(G=>G.visible=!1)},startPassage(V,G){ze.on=!0,ze.reborn=-1,ze.c0.copy(s.position),s.getWorldDirection(W),ze.l0.copy(s.position).addScaledVector(W,120),ze.start.set(V,0,G),L.b.setPath((j,le)=>N(ze.ps+j,le)),L.b.setEmerge(0),L.b.reset()},endPassage(){ze.on&&(ze.on=!1,L.b.setPath((V,G)=>B9(0,L.clock.t+V,G)),L.b.reset(),ze.reborn=0,s.fov=h,s.updateProjectionMatrix())},butterflyScreen(){return he.project(L.b.position)},setWaterPreset(){},enableSim(V){oe=V,V||v.clearRings()},addRipple(V,G,j,le){v.ring(V,G,j,Math.min(2.2,le))},lakePoint(V,G){let le=new R(V*2-1,-(G*2-1),.5).unproject(s).sub(s.position).normalize();if(le.y>-.004)return new R(s.position.x+le.x*60,0,s.position.z+le.z*60);let Y=-s.position.y/le.y;return s.position.clone().addScaledVector(le,Math.min(Y,90))},touch(V,G,{strength:j=1.3}={}){if(!oe)return null;let le=he.lakePoint(V,G);return v.ring(le.x,le.z,J,Math.min(2.2,.4+j*.45)),le},beat(V=1){oe&&v.ring(-3+ce()*6,-26-ce()*18,J,.55*V)},project(V){let G=V.clone().project(s);return{x:(G.x*.5+.5)*c,y:(-G.y*.5+.5)*u,behind:G.z>1}},emblemScreen(){let V=he.project(B),G=he.project(me.copy(B).setY(B.y+46)),j=Math.abs(G.y-V.y);return{x:V.x,y:V.y,bottom:V.y+j,top:G.y,r:j}},resetSim(){H.forEach(V=>V.b.reset()),ce=xt(42),v.clearRings()},fastForward(V,G){he.resetSim();for(let j=Math.max(0,V-.6);j<V;j+=1/30){let le=G(j);for(let Y of H)Y.clock.t=j,Y.b.update(j,le,1/30,s,1)}},redrawBrand(){},update(V,G,j,le={}){J=V;let Y=c/u;y9(V,s,Y,le.desk||0);let Ne=He(19.8,21.8,V);if(Fe.x+=(Fe.tx-Fe.x)*Math.min(1,j*2.2),Fe.y+=(Fe.ty-Fe.y)*Math.min(1,j*2.2),Ne>0){let Le=le.reduceMotion?.2:1;s.position.x+=(Math.sin(G*.11)*.32+Fe.x*.42)*Ne*Le,s.position.y+=(Math.sin(G*.07)*.1-Fe.y*.16)*Ne*Le,s.rotateY(-Fe.x*.022*Ne*Le),s.rotateX(-Fe.y*.016*Ne*Le)}let Ue=le.passage??-1;ze.ps=Math.max(0,Ue);let ye=ze.on&&Ue>=0&&Ue<Ma.END,U=ye?0:zv(V);s.fov=h+U*.6,ye&&(re(Ue,s.position,ue),s.up.set(0,1,0),s.lookAt(ue),s.rotateZ(Math.sin(Ue*1.3)*.03*He(.8,2.2,Ue)),s.fov=h+11*He(.9,3.3,Ue)),s.updateProjectionMatrix(),s.updateMatrixWorld();let fe=ze.on||V>=Tt.drop?2:V>=R0?1:0;ie.visible=fe===0,k.visible=fe===2,v.mesh.visible=fe!==1;let be=fe===2?.82+.18*_n.dusk(V):0;y.value=fe===2?be:0,w.value=G;let de=ye?He(1.5,3.3,Ue):0;b.update(V,G,{day:fe===1?1:0,dusk:be,sun:1+de*.5,open:de});let D=_n.power(V);v.update(G,V,be,fe===0?D:0,fe===0?1:0),_.update(G,D,_n.key(V),_n.through(V));let S=fe===1?Bv:kv;for(let Le of x){let z=Le.uniforms;z.uLit.value.copy(S.lit),z.uShade.value.copy(S.shade),z.uRim.value.copy(S.rim),z.uFogCol.value.copy(S.fog),Le.update(s,G,fe===0?0:1)}M.update(G,fe!==0);let $=6,_e=2*$*Math.tan(p0.degToRad(s.fov)/2)/u;s.getWorldDirection(W),O.set(0,1,0).applyQuaternion(s.quaternion),P.copy(s.position).addScaledVector(W,$+2.5).addScaledVector(O,(u/2-u*.42)*_e),Q.update(G,_n.gather(V),P),T.update(V,G,s),A.update(V,G,j,P),C.update(s,le.mark||null,c,u,{glass:He(Tt.brand-.1,Tt.brand+.9,V),chrome:He(Tt.brand+.75,Tt.brand+2.3,V),glint:He(Tt.mark,Tt.mark+.75,V),alpha:He(Tt.brand-.2,Tt.brand+.15,V)*(1-He(17.45,17.85,V)),time:G,sunDir:Kn});let we=te();if(se.update(G,we,fe===2?He(Tt.drop,8.5,V)*(.75+.25*Ne):0),I.update(G,we,fe===0?D*.8:0),!le.skipSim&&fe===2)for(let Le of H){let z=Le.i<a.flies||Le===L&&ze.on;Le.clock.t=V;let q=z?.9:0;Le===L&&ze.on?(Le.b.setEmerge(He(.05,.9,Ue)),q*=1-He(Ma.DISSOLVE-.2,Ma.DISSOLVE+.05,Ue),Le.b.setFlow(He(1.6,2.4,Ue)*1.1,Ue*.85%1.2)):Le===L&&ze.reborn>=0?(ze.reborn+=j,Le.b.setFlow(0),Le.b.setEmerge(He(.8,2.6,ze.reborn)),ze.reborn>2.8&&(ze.reborn=-1)):(V<Ea[Le.i].birth&&(q=0),Le.b.setEmerge(He(Ea[Le.i].birth,Ea[Le.i].birth+1.3,V))),Le.b.object.visible=q>.001,q>.001&&Le.b.update(Math.max(V,6.8),G,j,s,q)}else H.forEach(Le=>Le.b.object.visible=!1);let ke=xe.uniforms;ke.uFade.value=_n.fade(V)*(le.fade??1),ke.uTime.value=G,ke.uWipe.value=_n.wipe(V),ke.uDim.value=le.dim??0,ke.uPass.value=Ue>=0?.85*He(1.3,3.2,Ue)*(1-He(3.9,4.8,Ue)):0,ke.uWhite.value=Ue>=0?.5*jt(2.85,3.5,3.85,4.8,Ue):0,ke.uVig.value=fe===0?1.2:.75,pe.strength=fe===0?.24:.3+.12*U+.22*de,le.ripple?ke.uRipple.value.copy(le.ripple):ke.uRipple.value.z=-1},render(){ne.render()}};return he.setQuality(o),he}var ba=n=>1-Math.pow(1-n,3),Vv="\u4ECB\u65BC\u8A18\u61B6\u8207\u73FE\u5BE6\u4E4B\u9593\uFF0C\u4E00\u500B\u4F3C\u66FE\u76F8\u8B58\u537B\u5F9E\u672A\u62B5\u9054\u7684\u5730\u65B9\u3002";function O9(n,{webgl:e=!0}={}){let t=K5(),i=Zs.letters.map(x=>x.d),r=document.createElement("div");r.id="vbrand",r.setAttribute("aria-hidden","true"),r.innerHTML=`
  <div class="vb-stage">
    <svg class="vb-svg" viewBox="${t.x} ${t.y} ${t.w} ${t.h}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="vbChrome" gradientUnits="userSpaceOnUse" x1="0" y1="-40" x2="0" y2="740">
          <stop offset="0" stop-color="#FFFFFF"/><stop offset=".16" stop-color="#F7EAF3"/><stop offset=".4" stop-color="#D5C8EE"/>
          <stop offset=".5" stop-color="#8E7CBF"/><stop offset=".55" stop-color="#5E4B84"/><stop offset=".62" stop-color="#A897D2"/>
          <stop offset=".8" stop-color="#F2CFE3"/><stop offset=".93" stop-color="#FFF8FB"/><stop offset="1" stop-color="#C2E3EF"/>
        </linearGradient>
        <linearGradient id="vbGlint" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="520" y2="0">
          <stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset=".5" stop-color="#FFFFFF" stop-opacity=".9"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
        </linearGradient>
        <clipPath id="vbClip">${i.map(x=>`<path d="${x}"/>`).join("")}</clipPath>
      </defs>
      <g class="vb-fill" fill="url(#vbChrome)">${i.map(x=>`<path d="${x}"/>`).join("")}</g>
      <g class="vb-edge" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round" opacity=".45">${i.map(x=>`<path d="${x}"/>`).join("")}</g>
      <g clip-path="url(#vbClip)"><rect class="vb-glint" x="0" y="-100" width="520" height="960" fill="url(#vbGlint)" transform="skewX(-22)" opacity="0"/></g>
    </svg>
    <div class="vb-cn">\u9918\u6EAB</div>
    <div class="vb-en">SOMEWHERE BETWEEN MEMORY AND REALITY</div>
    <div class="vb-tag">${[...Vv].map(x=>`<span>${x}</span>`).join("")}</div>
  </div>
  <div class="vb-win"><div class="vb-bar"><i></i><i></i><i></i><span>WARMTH OS</span></div></div>`,n.append(r);let s=x=>r.querySelector(x),o=x=>[...r.querySelectorAll(x)],l=s(".vb-stage"),a=s(".vb-svg"),c=s(".vb-glint"),u=s(".vb-cn"),d=s(".vb-en"),h=o(".vb-tag span"),f=s(".vb-win"),m=!1,E=e,g={sc:1},p=(x,M,y)=>{x.style[M]!==y&&(x.style[M]=y)};return{el:r,set webgl(x){E=x},markRect(){return m?a.getBoundingClientRect():null},update(x,M,y,w){let b=He(13.1,13.4,x)*(1-He(20,20.45,x));if(b<=.001){m&&(m=!1,r.style.visibility="hidden");return}m||(m=!0,r.style.visibility="visible"),r.style.opacity=String(b);let v=E?He(17.4,17.8,x):ba(He(13.6,15,x));p(a,"opacity",v.toFixed(3));let Q=He(16.77,17.55,x);c.setAttribute("x",tt(-900,Zs.width+700,Q).toFixed(0)),c.setAttribute("opacity",!E&&Q>0&&Q<1?"1":"0");let _=1-He(17.3,17.75,x),T=ba(He(15.12,15.85,x));p(u,"opacity",String(T*_)),p(u,"letterSpacing",tt(1.3,.7,T).toFixed(3)+"em"),p(u,"paddingLeft",tt(1.3,.7,T).toFixed(3)+"em"),p(u,"filter",T<1?`blur(${((1-T)*8).toFixed(1)}px)`:"");let A=ba(He(15.53,16.25,x));p(d,"opacity",String(A*_*.92)),p(d,"transform",`translateY(${((1-A)*6).toFixed(1)}px)`),h.forEach((W,O)=>{let P=15.95+O*.032,B=ba(He(P,P+.5,x));p(W,"opacity",String(B*_)),p(W,"filter",B<1?`blur(${((1-B)*5).toFixed(1)}px)`:"")});let C=Math.min(300,M*.72),se=C*.64,I=M/2,H=y*.5,ie=l.offsetWidth||M*.9,k=l.offsetHeight||200,X=a.getBoundingClientRect().height/Math.max(.001,g.sc),ne=C*.8/ie,pe=Ke(17.55,18.6,x),xe=tt(1,ne,pe);g.sc=xe;let ze=tt(y*(M<600?.4:.42),H+11,pe)+(k/2-X*.5)*xe;p(l,"transform",`translate(-50%, -50%) translate(${I.toFixed(1)}px, ${ze.toFixed(1)}px) scale(${xe.toFixed(4)})`),p(l,"opacity",String(1-He(18.75,19.3,x)));let Pe=He(17.75,18.35,x),ue=Ke(18.7,20.05,x),me={left:I-C/2,top:H-se/2,width:C,height:se};if(ue>0&&w){let W=w();W&&W.width>0&&(me={left:tt(me.left,W.left,ue),top:tt(me.top,W.top,ue),width:tt(me.width,W.width,ue),height:tt(me.height,W.height,ue)})}p(f,"opacity",String(Pe*(1-He(19.95,20.4,x)))),p(f,"left",me.left.toFixed(1)+"px"),p(f,"top",me.top.toFixed(1)+"px"),p(f,"width",me.width.toFixed(1)+"px"),p(f,"height",me.height.toFixed(1)+"px"),p(f,"transform",`scale(${tt(.9,1,ba(Pe)).toFixed(4)})`)}}}
return {Ma, O9, Tt, g9, k9};
}
