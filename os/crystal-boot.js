/* 晶心開場（深藍夢境主題的新開場）
   登入頁（intro/index.html）和 WARMTH OS 裡的開場層（os/Abyss.html）都載入這一支，放在開場主程式之前。
   原本的開場（月亮、湖、蝴蝶）沒有拿掉：這支蓋在它上面播，最後在水晶心的位置打開一個光環，
   從環裡看到原本的湖面與登入卡，環一路擴大到整個畫面，這一層收掉，之後都是原本的程式。

   畫面（自己畫的，不用任何外部圖檔）：
   1. 淡紫的紙與霧，一道斜斜的墨色星雲帶從整片黑收成一條帶子
   2. 碎片聚成一顆多切面的水晶心；軌道環、文字環畫出來；八張玻璃牌沿軌道浮出（月、蝶、燈、湖、鑰、星、鐘、鏡）
   3. 鏡頭俯衝進墨帶（推近同時拉廣角），牌與碎片從身邊掠過，軌道轉正
   4. 星空裡亮起光環，下方起霧，牌排成弧，品牌字浮出；心的右半邊碎成光點
   5. 穿過光環：心整顆碎開，環裡是原本的湖面與登入卡，環擴大到整個畫面

   - 只在「深藍夢境」主題、設定的開場畫面是「水晶之心」時播（我的 → 外觀與主題 → 動效與靈動島）。選「月下湖面」就是原本的開場。
   - 播的時候原本的 3D 場景暫停繪製（window.__ywGLHold，主程式每一格會看），兩個場景不會同時畫。
   - 完整版約 15 秒（第一次、重播）；精簡版約 5 秒（之後每次）。輕觸畫面、按「跳過」、Esc 或空白鍵：淡出，直接到登入卡。
   - 沒有 WebGL2、減少動態效果、主程式的 ?t= 截圖模式：不播，照舊。
   - 截圖檢查：?cb=秒數 停在那一刻（加 &cbm=short 看精簡版）。 */
(function () {
  'use strict';
  var inWorker = typeof document === 'undefined';
  var W = self, D = inWorker ? { fonts: self.fonts, createElement: function () { return new OffscreenCanvas(1, 1); } } : document;
  var script = !inWorker && D.currentScript && D.currentScript.src;
  var worker = null, drawing = false, dprOverride = 0, threadUnavailable = false;
  var prepareTimer = 0, pendingTime = 0;
  if (W.__ywCrystal) return;
  W.__ywCrystal = 1;
  var Q;
  try { Q = new URLSearchParams(location.search); } catch (e) { return; }
  if (Q.has('t')) return;
  var FREEZE = Q.has('cb') ? parseFloat(Q.get('cb')) || 0 : null;
  var KEY = 'warmth.intro.style';
  function pref() { try { return localStorage.getItem(KEY) === 'lake' ? 'lake' : 'crystal'; } catch (e) { return 'crystal'; } }
  function setPref(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  // ---------- 時間軸（秒） ----------
  var FULL = {
    len: 15.0, ink: [0, 2.6], asm: [0.45, 3.3], rings: [1.0, 3.7], cards: [1.6, 4.6], title: [0.9, 2.3], sync: [0.6, 7.4],
    dive: [7.5, 9.5], portal: [9.1, 10.7], brand: [10.1, 11.5], crumble: [10.9, 12.9], pass: [13.0, 15.0]
  };
  var SHORT = {
    len: 5.5, ink: [0, 1.1], asm: [0.1, 1.3], rings: [0.25, 1.4], cards: [0.4, 1.6], title: [0.2, 0.9], sync: [0.1, 1.7],
    dive: [1.75, 2.75], portal: [2.45, 3.25], brand: [2.8, 3.5], crumble: [3.3, 4.1], pass: [4.0, 5.5]
  };
  var CARDS = [
    { n: 'I', cn: '月', en: 'LUNA', e: 'moon' },
    { n: 'II', cn: '蝶', en: 'PSYCHE', e: 'fly' },
    { n: 'III', cn: '燈', en: 'LUMEN', e: 'lamp' },
    { n: 'IV', cn: '湖', en: 'LACUS', e: 'lake' },
    { n: 'V', cn: '鑰', en: 'CLAVIS', e: 'key' },
    { n: 'VI', cn: '星', en: 'STELLA', e: 'star' },
    { n: 'VII', cn: '鐘', en: 'HORA', e: 'clock' },
    { n: 'VIII', cn: '鏡', en: 'SPECULUM', e: 'mirror' }
  ];
  // 光環時牌的位置（角度，度）：避開正下方（霧與品牌字）
  var ARC = [216, 178, 143, 109, 71, 37, 2, -36];

  var TAU = Math.PI * 2;
  function cl(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ph(r, t) { return cl((t - r[0]) / (r[1] - r[0]), 0, 1); }
  function es(x) { x = cl(x, 0, 1); return x * x * (3 - 2 * x); }
  function eo(x) { x = cl(x, 0, 1); return 1 - Math.pow(1 - x, 3); }
  function ei(x) { x = cl(x, 0, 1); return x * x * x; }
  function eio(x) { x = cl(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function eback(x) { x = cl(x, 0, 1); var c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
  function mix(a, b, k) { return a + (b - a) * k; }
  function rnd(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  // ---------- 矩陣 ----------
  var tmp = new Float32Array(16);
  function persp(o, fovy, asp, n, f) { var t = 1 / Math.tan(fovy / 2); o.fill(0); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; }
  function lookAt(o, e, c) {
    var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    var xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l; // up = (0,1,0)
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0; o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0; o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
    o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]); o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]); o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]); o[15] = 1;
    return o;
  }
  function mul(o, a, b) {
    for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; tmp[i * 4 + j] = s; }
    o.set(tmp); return o;
  }
  // Rz(th)·Rx(inc)：軌道平面（inc=0 正對鏡頭）
  function orbitM(o, th, inc) {
    var c = Math.cos(inc), s = Math.sin(inc), ct = Math.cos(th), st = Math.sin(th);
    o.fill(0); o[0] = ct; o[1] = st; o[4] = -st * c; o[5] = ct * c; o[6] = s; o[8] = st * s; o[9] = -ct * s; o[10] = c; o[15] = 1; return o;
  }
  // Ry(yaw)·Rx(pitch)·縮放
  function heartM(o, yaw, pitch, sc) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    o.fill(0);
    o[0] = cy * sc; o[1] = 0; o[2] = -sy * sc;
    o[4] = sy * sp * sc; o[5] = cp * sc; o[6] = cy * sp * sc;
    o[8] = sy * cp * sc; o[9] = -sp * sc; o[10] = cy * cp * sc;
    o[15] = 1; return o;
  }
  function xf(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]]; }

  // ---------- 著色器 ----------
  var NOISE = [
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),u.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x),u.y);}',
    'float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s/.9375;}'
  ].join('\n');
  var V_FULL = '#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}';

  // 背景（半解析度）：紙、墨帶、星雲、霧；alpha 存「這裡是星空」的比例，給合成與線條換色用
  var F_BG = '#version 300 es\nprecision highp float;\n' + NOISE + [
    'uniform vec2 uRes,uC;uniform float uT,uTh,uBand,uMist;out vec4 o;',
    'vec3 paper(vec2 q){float n=fbm(q*1.8+vec2(uT*.012,-uT*.008));float n2=fbm(q*4.6+n*1.7);',
    ' vec3 c=mix(vec3(.80,.765,.885),vec3(.94,.92,.97),smoothstep(.25,.72,n));',
    ' c=mix(c,vec3(.99,.985,1.),smoothstep(.5,.86,n2)*.62);',
    ' return mix(c,vec3(.70,.64,.83),smoothstep(.55,1.15,length(q))*.38);}',
    'vec3 space(vec2 q){float n=fbm(q*2.4+vec2(0.,uT*.015));float n2=fbm(q*5.6+n*2.-vec2(uT*.02,0.));',
    ' vec3 c=mix(vec3(.03,.022,.065),vec3(.15,.10,.25),smoothstep(.2,.85,n));',
    ' c+=vec3(.52,.40,.84)*pow(smoothstep(.45,.95,n2),2.)*.55;',
    ' c+=vec3(.86,.56,.96)*pow(smoothstep(.55,1.,n2*n*1.4),2.)*.3;return c;}',
    'void main(){vec2 fc=gl_FragCoord.xy;float md=min(uRes.x,uRes.y);vec2 q=(fc-.5*uRes)/md-uC;',
    ' float cs=cos(uTh),sn=sin(uTh);vec2 r=vec2(cs*q.x+sn*q.y,-sn*q.x+cs*q.y);',
    ' float thin=1.-smoothstep(.25,.9,uBand);',
    ' float w=uBand*(1.+thin*(.30*sin(r.x*2.1+.6)+.14*sin(r.x*4.7+2.2)-.38*r.x*r.x));',
    ' float n=fbm(r*vec2(1.3,2.4)+vec2(uT*.02,0.))-.5;float n3=fbm(r*vec2(4.2,6.5)-vec2(uT*.03,0.))-.5;',
    ' float d=abs(r.y+.05*sin(r.x*1.8))-w-n*.15*min(uBand*2.5+.2,1.);',
    ' float fe=1.5/md+thin*(.004+.026*smoothstep(-.15,.3,n3));',
    ' float m=smoothstep(fe,-fe*.5,d+n3*.035*thin);',
    ' float wisp=smoothstep(.16,0.,d+n3*.09)*smoothstep(.45,.78,fbm(r*vec2(7.,11.)+vec2(uT*.04,0.)))*thin*.38;',
    ' m=m+(1.-m)*wisp;',
    ' vec3 P=paper(q);float out_=max(d,0.);',
    ' P=mix(P,vec3(.56,.48,.72),exp(-out_*16.)*.26*thin);',
    ' P=mix(P,vec3(.40,.32,.58),exp(-out_*90.)*.22*thin);',
    ' vec3 S=space(q);S*=1.-.32*exp(min(d,0.)*24.)*thin;',
    ' vec3 col=mix(P,S,m);',
    ' float y=fc.y/uRes.y;float mn=fbm(vec2(q.x*2.2+uT*.04,y*2.6-uT*.05));',
    ' float mi=smoothstep(.38,0.,y+(mn-.5)*.26)*uMist;',
    ' col=mix(col,vec3(.90,.87,.97),mi*.94);m*=1.-mi*.92;',
    ' o=vec4(col,m);}'
  ].join('\n');

  // 合成（全解析度）：星點、顆粒、光環；環裡在穿越時變透明（看到原本的湖面）
  var F_COMP = '#version 300 es\nprecision highp float;\n' + [
    'uniform sampler2D uBg;uniform vec2 uRes;uniform float uT,uPx,uRingI,uHole;uniform vec3 uRing;out vec4 o;',
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float star(vec2 fc,float cell,float thr,float sz){vec2 g=fc/cell;vec2 id=floor(g);vec2 f=fract(g);float r=h21(id);if(r<thr)return 0.;',
    ' vec2 c=vec2(h21(id+3.7),h21(id+9.1))*.8+.1;vec2 dv=(f-c)*cell;float d=length(dv);',
    ' float tw=.6+.4*sin(uT*(1.4+r*3.)+r*60.);float b=smoothstep(sz,0.,d)*tw*(.4+.6*(r-thr)/(1.-thr));',
    ' float fl=step(.975,r)*(smoothstep(sz*6.,0.,abs(dv.x))*smoothstep(uPx,0.,abs(dv.y))+smoothstep(sz*6.,0.,abs(dv.y))*smoothstep(uPx,0.,abs(dv.x)))*.7*tw;',
    ' return b+fl;}',
    'void main(){vec2 fc=gl_FragCoord.xy;vec4 bg=texture(uBg,fc/uRes);vec3 col=bg.rgb;float m=bg.a;',
    ' float st=star(fc,36.*uPx,.80,1.7*uPx)+star(fc+71.,15.*uPx,.88,1.05*uPx)*.55;',
    ' col+=vec3(.93,.89,1.)*st*m;',
    ' col+=(h21(fc+fract(uT*7.)*91.)-.5)*.032*(1.-m*.6);',
    ' vec2 rp=fc-uRing.xy;float rr=length(rp);float R=max(uRing.z,1.);',
    ' float w=max(1.3*uPx,R*.010);float x=(rr-R)/w;float an=atan(rp.y,rp.x);',
    ' float sh=.78+.22*sin(an*7.+uT*1.3)*sin(an*3.-uT*.7);',
    ' vec3 ring=vec3(1.,.92,1.)*exp(-x*x)*1.3*sh+vec3(.88,.52,1.)*exp(-pow((rr-R)/(R*.065),2.))*.65+vec3(.56,.32,.96)*exp(-pow((rr-R)/(R*.34),2.))*.30;',
    ' float ins=1.-smoothstep(R*.93,R*1.,rr);',
    ' col=mix(col,col*.32+vec3(.012,.02,.06),ins*min(uRingI,1.)*.85);',
    ' float a=1.-uHole*ins;col*=a;col+=ring*uRingI;',
    ' o=vec4(col,a);}'
  ].join('\n');

  var V_RING = '#version 300 es\nin vec2 aA;uniform mat4 uPV,uOrb;uniform float uR0,uR1;out vec2 vA;void main(){float a=aA.x*6.2831853;float r=mix(uR0,uR1,aA.y);vA=aA;gl_Position=uPV*uOrb*vec4(cos(a)*r,sin(a)*r,0.,1.);}';
  var F_RING = '#version 300 es\nprecision highp float;\n' + [
    'uniform sampler2D uTex,uBg;uniform vec2 uRes;uniform float uMode,uAlpha,uDraw,uStart,uSpin,uRep;uniform vec3 uTint;in vec2 vA;out vec4 o;',
    'void main(){float m=texture(uBg,gl_FragCoord.xy/uRes).a;',
    ' vec3 col=mix(vec3(.25,.18,.40),uTint,smoothstep(.15,.85,m));',
    ' float u=vA.x,v=vA.y;float vis=step(fract(u-uStart),uDraw);float a=0.;',
    ' if(uMode<.5){a=texture(uTex,vec2(fract(-u*uRep+uSpin),1.-v)).a;}',
    ' else if(uMode<1.5){float fu=(u+uSpin)*360.;float px=abs(fract(fu+.5)-.5)/max(fwidth(fu),1e-4);',
    '  float maj=step(mod(floor(fu+.5),10.),.5);float len=mix(.55,.12,maj);',
    '  a=(1.-smoothstep(.4,1.3,px))*step(len,v)*.85;',
    '  float lp=abs(v-.96)/max(fwidth(v),1e-4);a=max(a,1.-smoothstep(.4,1.3,lp));}',
    ' else{float lp=abs(v-.5)/max(fwidth(v),1e-4);a=1.-smoothstep(.3,1.2,lp);',
    '  float fu=(u+uSpin)*72.;float dp=abs(fract(fu+.5)-.5)/max(fwidth(fu),1e-4);',
    '  a=max(a*(.55+.45*step(.25,fract(u*240.))),(1.-smoothstep(1.,2.2,length(vec2(dp,lp*.5))))*.9);}',
    ' a*=uAlpha*vis;o=vec4(col*a,a);}'
  ].join('\n');

  var V_CARD = '#version 300 es\nin vec2 aC;uniform mat4 uP,uV;uniform vec3 uPos;uniform vec2 uSize;uniform float uRoll,uYaw;uniform vec4 uUV;out vec2 vUV,vC;' +
    'void main(){vec4 c=uV*vec4(uPos,1.);vec2 k=vec2(cos(uRoll)*aC.x-sin(uRoll)*aC.y,sin(uRoll)*aC.x+cos(uRoll)*aC.y)*uSize;' +
    'vec3 p=c.xyz+vec3(k.x*cos(uYaw),k.y,k.x*sin(uYaw));vUV=uUV.xy+vec2(aC.x+.5,.5-aC.y)*uUV.zw;vC=aC;gl_Position=uP*vec4(p,1.);}';
  var F_CARD = '#version 300 es\nprecision highp float;uniform sampler2D uTex;uniform float uA,uSheen,uGlow;in vec2 vUV,vC;out vec4 o;' +
    'void main(){vec4 t=texture(uTex,vUV);float s=smoothstep(.16,0.,abs(vC.x*.8+vC.y*.6-uSheen))*.55;' +
    'vec3 col=t.rgb+vec3(1.,.96,1.)*s*t.a+vec3(.72,.52,1.)*uGlow*t.a*.22;o=vec4(col,t.a)*uA;}';

  var ROT = 'mat3 rot(vec3 ax,float a){ax=normalize(ax);float s=sin(a),c=cos(a),oc=1.-c;return mat3(oc*ax.x*ax.x+c,oc*ax.x*ax.y+ax.z*s,oc*ax.z*ax.x-ax.y*s,oc*ax.x*ax.y-ax.z*s,oc*ax.y*ax.y+c,oc*ax.y*ax.z+ax.x*s,oc*ax.z*ax.x+ax.y*s,oc*ax.y*ax.z-ax.x*s,oc*ax.z*ax.z+c);}';
  var V_HEART = '#version 300 es\n' + ROT + [
    'in vec3 aP,aN,aC,aB;in vec4 aR;uniform mat4 uPV,uM;uniform float uAsm,uCr,uBu;out vec3 vN,vW,vB;out float vA,vI;',
    'void main(){float side=clamp(.5-aC.x/1.2,0.,1.);',
    ' float as=clamp(uAsm*1.5-aR.w*.5,0.,1.);as=as*as*(3.-2.*as);',
    ' float cr=clamp((uCr*.56-side)*5.+(aR.w-.5)*.6,0.,1.6);',
    ' float bu=clamp(uBu*1.4-aR.w*.4,0.,1.);',
    ' vec3 dir=normalize(aC*vec3(1.,1.,1.4)+(aR.xyz-.5)*.9+vec3(.0001));float off=as+cr+bu;',
    ' mat3 R=rot(aR.xyz-.5+vec3(.001),off*(2.5+aR.w*4.));',
    ' vec3 p=aC+R*(aP-aC)*(1.-.25*min(off,1.));',
    ' p+=dir*as*(2.2+aR.w*2.2)+vec3(0.,0.,as*.6);',
    ' p+=(vec3(.9,.42,.25)+dir*.7)*cr*(1.1+aR.w)+vec3(0.,-.25,0.)*cr*cr;',
    ' p+=(dir*1.6+vec3(0.,0.,1.8))*bu*(1.+aR.w*1.5);',
    ' vec4 w=uM*vec4(p,1.);vW=w.xyz;vN=mat3(uM)*(R*aN);vB=aB;vI=aR.w;',
    ' vA=(1.-smoothstep(.55,1.35,cr))*(1.-smoothstep(.35,1.,bu))*(1.-smoothstep(.55,1.,as));',
    ' gl_Position=uPV*w;}'
  ].join('\n');
  var F_HEART = '#version 300 es\nprecision highp float;\n' + [
    'in vec3 vN,vW,vB;in float vA,vI;uniform vec3 uCam;uniform float uT,uDk,uBack;out vec4 o;',
    'vec3 env(vec3 d){vec3 lo=mix(vec3(.40,.34,.58),vec3(.16,.12,.30),uDk);vec3 hi=mix(vec3(1.,.99,1.),vec3(.93,.87,1.),uDk);',
    ' float b=smoothstep(-.35,.55,d.y+.22*sin(d.x*4.+d.z*2.));vec3 c=mix(lo,hi,b*b);',
    ' c*=.5+.5*smoothstep(-.6,.6,sin(d.x*7.+d.y*4.+d.z*3.));',
    ' c+=vec3(1.,.98,1.)*smoothstep(.80,.95,dot(d,normalize(vec3(-.55,.62,.56))))*2.2;',
    ' c+=vec3(.98,.86,1.)*smoothstep(.90,.985,dot(d,normalize(vec3(.75,.15,.64))))*1.3;',
    ' c+=vec3(.86,.80,1.)*smoothstep(.93,.99,dot(d,normalize(vec3(.1,-.5,.86))))*.9;',
    ' c+=vec3(1.,.72,1.)*uDk*smoothstep(.07,0.,abs(length(d.xy)-.78))*1.1;return c;}',
    'void main(){vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(uCam-vW);float ndv=clamp(dot(N,V),0.,1.);',
    ' vec3 refl=env(reflect(-V,N));vec3 refr=env(refract(-V,N,.68))*vec3(.92,.82,1.)+mix(vec3(.24,.21,.34),vec3(.16,.12,.30),uDk);',
    ' float F=.08+.92*pow(1.-ndv,4.);vec3 film=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+(1.-ndv)*1.4+vI*.6));',
    ' vec3 col=mix(refr,refl,F)+film*F*.3+vec3(.92,.86,1.)*pow(ndv,2.)*.2;',
    ' col*=(.8+.36*fract(vI*13.7))*mix(1.,.58,step(.8,fract(vI*7.3)));',
    ' vec3 L1=normalize(vec3(-.5,.7,.6)),L2=normalize(vec3(.65,.3,.7)),L3=normalize(vec3(.1,-.6,.8));',
    ' col+=vec3(1.)*pow(max(dot(reflect(-L1,N),V),0.),36.)*1.3+vec3(1.,.9,1.)*pow(max(dot(reflect(-L2,N),V),0.),48.)*1.+vec3(.9,.86,1.)*pow(max(dot(reflect(-L3,N),V),0.),30.)*.5;',
    ' col+=vec3(1.)*pow(max(0.,sin(uT*1.3+vI*37.)),30.)*.7;',
    ' float e=min(min(vB.x,vB.y),vB.z);float ew=e/max(fwidth(e),1e-4);col+=vec3(1.,.96,1.)*(1.-smoothstep(.6,1.6,ew))*.13*(1.-uBack);',
    ' col=mix(col,col*vec3(.85,.8,1.05),uBack);float a=mix(.92,.42,uBack)*(.72+.28*F)*vA;o=vec4(col*a,a);}'
  ].join('\n');

  var V_SHARD = '#version 300 es\n' + ROT + [
    'in vec3 aP,aO,aS;in vec4 aR;uniform mat4 uPV;uniform vec3 uCam;uniform float uT,uFar,uZs;out vec3 vN,vW;out float vK,vA;',
    'void main(){mat3 R=rot(aR.xyz-.5+vec3(.001),aR.w*6.28+uT*(.25+aR.w*.9));',
    ' vec3 o=aO;if(o.z>50.)o=vec3(o.xy*mix(1.,uZs,.5),(o.z-100.)*uZs);o+=vec3(sin(uT*.4+aR.w*9.)*.06,cos(uT*.33+aR.w*13.)*.08,0.);',
    ' vec3 w=o+R*(aP*vec3(aS.x,aS.y,1.));vN=R*vec3(0.,0.,1.);vK=aS.z;vW=w;',
    ' float dc=distance(w,uCam);vA=smoothstep(.3,1.1,dc)*(1.-smoothstep(uFar*.8,uFar,dc));',
    ' gl_Position=uPV*vec4(w,1.);}'
  ].join('\n');
  var F_SHARD = '#version 300 es\nprecision highp float;in vec3 vN,vW;in float vK,vA;uniform vec3 uCam;uniform float uA;out vec4 o;' +
    'void main(){vec3 N=normalize(vN);vec3 V=normalize(uCam-vW);if(dot(N,V)<0.)N=-N;float ndv=dot(N,V);float F=pow(1.-ndv,3.);' +
    'vec3 L=normalize(vec3(-.4,.8,.5));float sp=pow(max(dot(reflect(-L,N),V),0.),20.);' +
    'vec3 dk=vec3(.07,.05,.12)+vec3(.55,.45,.86)*F+sp*.9;vec3 lt=vec3(.84,.80,.94)+sp*.5-vec3(.16,.16,.08)*(1.-F)*.4;' +
    'vec3 col=mix(dk,lt,vK);float a=mix(.8,.55,vK)*(.55+.45*F)*vA*uA;o=vec4(col*a,a);}';

  var V_DUST = '#version 300 es\nin vec4 aO;uniform mat4 uPV;uniform float uT,uPx,uK;out float vA,vTw;' +
    'void main(){vec3 p=aO.xyz+vec3(sin(uT*.2+aO.w*40.)*.05,cos(uT*.17+aO.w*30.)*.06,0.);vec4 c=uPV*vec4(p,1.);float d=max(c.w,.05);' +
    'gl_PointSize=clamp(aO.w*uK/d,1.2*uPx,10.*uPx);vTw=.55+.45*sin(uT*2.+aO.w*90.);vA=smoothstep(.3,1.2,d);gl_Position=c;}';
  var V_DUST2 = '#version 300 es\nin vec4 aO;uniform mat4 uPV,uM;uniform float uT,uPx,uK,uCr,uBu;out float vA,vTw;' +
    'void main(){float side=clamp(.5-aO.x/1.2,0.,1.);float k=clamp((uCr*.56-side)*5.+(aO.w-.5)*.8,0.,2.2);' +
    'vec3 dir=normalize(aO.xyz+vec3(.001));vec3 p=aO.xyz+(vec3(1.,.5,.3)+dir*.8)*k*(.9+aO.w)+(dir*3.+vec3(0.,0.,2.))*uBu*(.6+aO.w);' +
    'vec4 c=uPV*(uM*vec4(p,1.));float d=max(c.w,.05);gl_PointSize=clamp((.012+aO.w*.02)*uK/d,1.2*uPx,8.*uPx);vTw=.6+.4*sin(uT*3.+aO.w*70.);' +
    'vA=max(smoothstep(.02,.25,k)*(1.-smoothstep(1.2,2.1,k)),smoothstep(0.,.15,uBu)*(1.-smoothstep(.5,1.,uBu)));gl_Position=c;}';
  var F_DUST = '#version 300 es\nprecision highp float;in float vA,vTw;uniform float uA;uniform vec3 uTint;out vec4 o;' +
    'void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;float a=exp(-r*r*4.)*vA*vTw*uA;o=vec4(uTint*a,0.);}';

  // ---------- 狀態 ----------
  var root = null, cv = null, hud = null, gl = null, G = null, S = null, ready = null, prepared = false, failed = false;

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  function prog(vs, fs) {
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
    return { p: p, u: u };
  }
  function buf(data, target) { var b = gl.createBuffer(); gl.bindBuffer(target || gl.ARRAY_BUFFER, b); gl.bufferData(target || gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  function attr(pr, name, size, stride, off, div) {
    var l = gl.getAttribLocation(pr.p, name); if (l < 0) return;
    gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4);
    if (div) gl.vertexAttribDivisor(l, div);
  }

  // ---------- 水晶心的網格：心形外框一圈圈往中心縮、交錯半格，做成寶石切面 ----------
  function heartMesh() {
    var N = 18, R = rnd(7);
    function outline(t) {
      var s = Math.sin(t), x = 16 * s * s * s, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      return [x * 0.0375, (y + 2.4) * 0.0375];
    }
    var front = [[1, 0, 0], [0.76, 0.2, 0.5], [0.42, 0.33, 0]], back = [[1, 0, 0], [0.72, -0.25, 0.5], [0.36, -0.39, 0]];
    function ring(def, k) {
      var pts = [];
      for (var j = 0; j < N; j++) {
        var o = outline((j + def[2]) / N * TAU), jit = k ? (R() - 0.5) * 0.018 : 0;
        pts.push([o[0] * def[0] + jit, o[1] * def[0] + jit * 0.6, def[1] * (0.85 + 0.15 * Math.cos((j + def[2]) / N * TAU * 2)) + (k ? (R() - 0.5) * 0.012 : 0)]);
      }
      return pts;
    }
    var tris = [];
    function tri(a, b, c) { tris.push([a, b, c]); }
    function side(defs, apexZ) {
      var rings = defs.map(function (d, k) { return k === 0 ? girdle : ring(d, k); });
      for (var k = 0; k < rings.length - 1; k++) {
        var A = rings[k], B = rings[k + 1], oa = defs[k][2], ob = defs[k + 1][2];
        for (var j = 0; j < N; j++) {
          var a0 = A[j], a1 = A[(j + 1) % N], bi = ob > oa ? j : (j + 1) % N;
          tri(a0, a1, B[bi]); tri(B[bi], a1, B[(bi + 1) % N]);
        }
      }
      var L = rings[rings.length - 1], ap = [0, -0.02, apexZ];
      for (var j2 = 0; j2 < N; j2++) tri(L[j2], L[(j2 + 1) % N], ap);
    }
    var girdle = ring(front[0], 0);
    side(front, 0.37); side(back, -0.45);
    var out = new Float32Array(tris.length * 3 * 16), o = 0, bary = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    tris.forEach(function (t) {
      var a = t[0], b = t[1], c = t[2];
      var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      var cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3, cz = (a[2] + b[2] + c[2]) / 3;
      if (nx * cx + ny * cy + nz * cz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      var r = [R(), R(), R(), R()];
      [a, b, c].forEach(function (p, i) {
        out.set([p[0], p[1], p[2], nx, ny, nz, cx, cy, cz, r[0], r[1], r[2], r[3], bary[i][0], bary[i][1], bary[i][2]], o); o += 16;
      });
    });
    return out;
  }

  // ---------- 牌與文字環的貼圖（Canvas 2D） ----------
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function spaced(c, text, x, y, sp) {
    var chars = Array.from(text), ws = chars.map(function (ch) { return c.measureText(ch).width; });
    var total = ws.reduce(function (a, b) { return a + b; }, 0) + sp * (chars.length - 1), cx = x - total / 2, al = c.textAlign;
    c.textAlign = 'left';
    chars.forEach(function (ch, i) { c.fillText(ch, cx, y); cx += ws[i] + sp; });
    c.textAlign = al; return total;
  }
  function diamond(c, x, y, s) { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.7, y); c.lineTo(x, y + s); c.lineTo(x - s * 0.7, y); c.closePath(); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function sparkle(c, x, y, s) { c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill(); }

  function emblem(kind, s) {
    var e = D.createElement('canvas'), z = Math.ceil(s * 2.6); e.width = e.height = z;
    var c = e.getContext('2d'); c.translate(z / 2, z / 2);
    c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round';
    var soft = 'rgba(255,255,255,0.2)';
    if (kind === 'moon') {
      c.beginPath(); c.arc(0, 0, s * 0.9, 0, TAU); c.fill();
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(s * 0.4, -s * 0.22, s * 0.8, 0, TAU); c.fill();
      c.globalCompositeOperation = 'source-over';
      sparkle(c, s * 0.55, s * 0.42, s * 0.16); sparkle(c, s * 0.78, -s * 0.62, s * 0.1); sparkle(c, s * 0.2, -s * 0.75, s * 0.07);
    } else if (kind === 'fly') {
      [-1, 1].forEach(function (k) {
        c.fillStyle = soft;
        c.beginPath(); c.moveTo(0, -s * 0.05); c.bezierCurveTo(k * s * 0.3, -s * 1.0, k * s * 1.12, -s * 0.9, k * s * 0.95, -s * 0.18); c.bezierCurveTo(k * s * 0.82, s * 0.08, k * s * 0.32, s * 0.06, 0, 0); c.fill(); c.stroke();
        c.beginPath(); c.moveTo(0, s * 0.04); c.bezierCurveTo(k * s * 0.6, s * 0.04, k * s * 0.86, s * 0.55, k * s * 0.56, s * 0.8); c.bezierCurveTo(k * s * 0.32, s * 0.98, k * s * 0.08, s * 0.5, 0, s * 0.1); c.fill(); c.stroke();
        c.fillStyle = '#fff';
        c.beginPath(); c.arc(k * s * 0.62, -s * 0.48, s * 0.09, 0, TAU); c.fill();
        c.beginPath(); c.arc(k * s * 0.46, s * 0.45, s * 0.06, 0, TAU); c.fill();
        c.beginPath(); c.moveTo(0, -s * 0.36); c.quadraticCurveTo(k * s * 0.1, -s * 0.8, k * s * 0.36, -s * 0.94); c.stroke();
        c.beginPath(); c.arc(k * s * 0.38, -s * 0.95, s * 0.045, 0, TAU); c.fill();
      });
      c.lineWidth = 3.2; line(c, 0, -s * 0.36, 0, s * 0.58);
    } else if (kind === 'lamp') {
      var g = c.createRadialGradient(0, -s * 0.05, s * 0.05, 0, -s * 0.2, s * 0.75); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(214,190,255,0.35)');
      c.beginPath(); c.moveTo(0, -s * 0.95); c.bezierCurveTo(s * 0.48, -s * 0.32, s * 0.5, s * 0.22, 0, s * 0.4); c.bezierCurveTo(-s * 0.5, s * 0.22, -s * 0.48, -s * 0.32, 0, -s * 0.95);
      c.fillStyle = g; c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -s * 0.38); c.bezierCurveTo(s * 0.2, -s * 0.1, s * 0.2, s * 0.18, 0, s * 0.28); c.bezierCurveTo(-s * 0.2, s * 0.18, -s * 0.2, -s * 0.1, 0, -s * 0.38); c.fill();
      rr(c, -s * 0.4, s * 0.5, s * 0.8, s * 0.16, s * 0.06); c.stroke();
      line(c, 0, s * 0.66, 0, s * 0.84); line(c, -s * 0.55, s * 0.86, s * 0.55, s * 0.86);
      c.lineWidth = 1.6;
      for (var i = 0; i < 9; i++) { var a = -Math.PI / 2 + (i - 4) * 0.36; line(c, Math.cos(a) * s * 1.02, Math.sin(a) * s * 1.02 - s * 0.2, Math.cos(a) * s * 1.2, Math.sin(a) * s * 1.2 - s * 0.2); }
    } else if (kind === 'lake') {
      c.beginPath(); c.arc(0, -s * 0.38, s * 0.4, 0, TAU); c.fill();
      c.lineWidth = 1.6; line(c, -s, s * 0.12, s, s * 0.12);
      c.lineWidth = 2;
      for (var k2 = 0; k2 < 4; k2++) {
        var y = s * (0.32 + 0.17 * k2), hw = s * (0.58 - 0.12 * k2);
        c.beginPath();
        for (var x = -hw; x <= hw + 0.1; x += 2) { var yy = y + Math.sin((x / s) * 9 + k2) * s * 0.03; if (x === -hw) c.moveTo(x, yy); else c.lineTo(x, yy); }
        c.stroke();
      }
      sparkle(c, -s * 0.72, -s * 0.72, s * 0.1); sparkle(c, s * 0.7, -s * 0.5, s * 0.08);
    } else if (kind === 'key') {
      c.lineWidth = 2.6; c.beginPath(); c.arc(0, -s * 0.52, s * 0.36, 0, TAU); c.stroke();
      c.lineWidth = 1.6; [[0, -0.14], [0.14, 0], [0, 0.14], [-0.14, 0]].forEach(function (p) { c.beginPath(); c.arc(p[0] * s, -s * 0.52 + p[1] * s, s * 0.11, 0, TAU); c.stroke(); });
      c.lineWidth = 2.8; line(c, 0, -s * 0.16, 0, s * 0.96); line(c, -s * 0.14, -s * 0.06, s * 0.14, -s * 0.06);
      line(c, 0, s * 0.62, s * 0.32, s * 0.62); line(c, s * 0.32, s * 0.62, s * 0.32, s * 0.74); line(c, 0, s * 0.82, s * 0.22, s * 0.82);
      c.beginPath(); diamond(c, 0, -s * 0.52, s * 0.06);
    } else if (kind === 'star') {
      c.beginPath();
      for (var k3 = 0; k3 < 16; k3++) { var an = k3 / 16 * TAU - Math.PI / 2, rad = k3 % 2 ? s * 0.13 : (k3 % 4 === 0 ? s * 0.98 : s * 0.5); c.lineTo(Math.cos(an) * rad, Math.sin(an) * rad); }
      c.closePath(); c.fill();
      c.lineWidth = 1.2; c.globalAlpha = 0.65; c.beginPath(); c.arc(0, 0, s * 0.64, 0, TAU); c.stroke(); c.globalAlpha = 1;
      [[0.7, 0.7], [-0.72, 0.66], [0.66, -0.72]].forEach(function (p) { c.beginPath(); c.arc(p[0] * s, p[1] * s, s * 0.045, 0, TAU); c.fill(); });
    } else if (kind === 'clock') {
      c.lineWidth = 2.4; c.beginPath(); c.arc(0, s * 0.05, s * 0.84, 0, TAU); c.stroke();
      c.lineWidth = 1; c.globalAlpha = 0.6; c.beginPath(); c.arc(0, s * 0.05, s * 0.7, 0, TAU); c.stroke(); c.globalAlpha = 1;
      c.lineWidth = 1.6;
      for (var k4 = 0; k4 < 12; k4++) { var a4 = k4 / 12 * TAU, r0 = k4 % 3 ? 0.6 : 0.5; line(c, Math.cos(a4) * s * r0, s * 0.05 + Math.sin(a4) * s * r0, Math.cos(a4) * s * 0.7, s * 0.05 + Math.sin(a4) * s * 0.7); }
      c.lineWidth = 2.6; line(c, 0, s * 0.05, Math.cos(-2.2) * s * 0.36, s * 0.05 + Math.sin(-2.2) * s * 0.36); c.lineWidth = 1.8; line(c, 0, s * 0.05, Math.cos(-0.5) * s * 0.58, s * 0.05 + Math.sin(-0.5) * s * 0.58);
      c.beginPath(); c.arc(0, s * 0.05, s * 0.07, 0, TAU); c.fill();
      c.lineWidth = 2; c.beginPath(); c.arc(0, -s * 0.94, s * 0.1, 0, TAU); c.stroke();
    } else if (kind === 'mirror') {
      c.lineWidth = 2.6; c.beginPath(); c.ellipse(0, -s * 0.22, s * 0.52, s * 0.66, 0, 0, TAU); c.stroke();
      c.fillStyle = soft; c.beginPath(); c.ellipse(0, -s * 0.22, s * 0.42, s * 0.56, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.lineWidth = 1.8; line(c, -s * 0.24, -s * 0.5, -s * 0.06, -s * 0.68); line(c, -s * 0.26, -s * 0.32, -s * 0.18, -s * 0.4);
      c.lineWidth = 3; line(c, 0, s * 0.46, 0, s * 0.96); c.beginPath(); c.arc(0, s * 1.0, s * 0.07, 0, TAU); c.fill();
      diamond(c, 0, s * 0.58, s * 0.09);
      sparkle(c, s * 0.7, -s * 0.78, s * 0.1);
    }
    return e;
  }

  function drawCard(c, w, h, d) {
    var m = 12;
    c.save(); c.shadowColor = 'rgba(46,30,84,0.40)'; c.shadowBlur = 18; c.shadowOffsetY = 4;
    rr(c, m, m, w - 2 * m, h - 2 * m, 14); c.fillStyle = 'rgba(244,238,255,0.22)'; c.fill(); c.restore();
    rr(c, m, m, w - 2 * m, h - 2 * m, 14);
    var g = c.createLinearGradient(0, 0, w * 0.5, h); g.addColorStop(0, 'rgba(255,255,255,0.32)'); g.addColorStop(0.45, 'rgba(226,214,250,0.10)'); g.addColorStop(1, 'rgba(255,250,255,0.26)');
    c.fillStyle = g; c.fill();
    c.lineWidth = 3.6; c.strokeStyle = 'rgba(52,36,92,0.40)'; c.stroke();
    c.lineWidth = 1.8; c.strokeStyle = 'rgba(255,255,255,0.97)'; c.stroke();
    rr(c, m + 12, m + 12, w - 2 * m - 24, h - 2 * m - 24, 7); c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,0.62)'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.9)';
    [[m + 12, m + 12], [w - m - 12, m + 12], [m + 12, h - m - 12], [w - m - 12, h - m - 12]].forEach(function (p) { diamond(c, p[0], p[1], 5); });
    c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = '400 25px WarmthDidone, "Bodoni 72", "Times New Roman", serif';
    var tw = spaced(c, d.n, w / 2, 64, 3);
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1;
    line(c, w / 2 - tw / 2 - 46, 64, w / 2 - tw / 2 - 12, 64); line(c, w / 2 + tw / 2 + 12, 64, w / 2 + tw / 2 + 46, 64);
    var cx = w / 2, cy = h * 0.435, R = 86;
    var mg = c.createRadialGradient(cx - R * 0.2, cy - R * 0.35, R * 0.1, cx, cy, R); mg.addColorStop(0, '#433469'); mg.addColorStop(0.7, '#1C1432'); mg.addColorStop(1, '#120C22');
    c.save(); c.shadowColor = 'rgba(30,18,60,0.45)'; c.shadowBlur = 12;
    c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.fillStyle = mg; c.fill(); c.restore();
    c.lineWidth = 2.2; c.strokeStyle = 'rgba(255,255,255,0.95)'; c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke();
    c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.arc(cx, cy, R + 9, 0, TAU); c.stroke();
    for (var i = 0; i < 4; i++) { var a = i / 4 * TAU; c.fillStyle = 'rgba(255,255,255,0.85)'; diamond(c, cx + Math.cos(a) * (R + 9), cy + Math.sin(a) * (R + 9), 4); }
    var em = emblem(d.e, R * 0.6);
    c.save(); c.shadowColor = 'rgba(214,186,255,0.95)'; c.shadowBlur = 14; c.drawImage(em, cx - em.width / 2, cy - em.height / 2); c.restore();
    c.drawImage(em, cx - em.width / 2, cy - em.height / 2);
    c.fillStyle = '#fff'; c.textAlign = 'center';
    c.font = '300 42px WarmthSerif, "Noto Serif TC", "Songti TC", serif'; c.fillText(d.cn, w / 2, h * 0.765);
    c.font = '500 14px WarmthLatin, Georgia, serif'; spaced(c, d.en, w / 2, h * 0.855, 5);
  }
  function makeAtlas() {
    var cw = 300, ch = 450, a = D.createElement('canvas'); a.width = cw * 4; a.height = ch * 2;
    var c = a.getContext('2d');
    CARDS.forEach(function (d, i) { c.save(); c.translate((i % 4) * cw, Math.floor(i / 4) * ch); drawCard(c, cw, ch, d); c.restore(); });
    return a;
  }
  function makeRingTex() {
    var Wd = 4096, Ht = 96, cvs = D.createElement('canvas'); cvs.width = Wd; cvs.height = Ht;
    var c = cvs.getContext('2d'); c.fillStyle = '#fff'; c.textBaseline = 'middle';
    c.globalAlpha = 0.9; c.fillRect(0, 8, Wd, 2); c.fillRect(0, Ht - 10, Wd, 2); c.globalAlpha = 1;
    var parts = [['L', 'WARMTH'], ['D'], ['L', 'WHERE DREAMS LEAVE THEIR LIGHT'], ['D'], ['C', '萬物沉眠　微光仍在'], ['D'], ['L', 'OPUS 01'], ['D'], ['L', 'THE DREAMING HEART'], ['D'], ['C', '夢境同步'], ['D']];
    var LF = '500 32px WarmthLatin, Georgia, serif', CF = '400 36px WarmthSerif, "Noto Serif TC", serif', sp = 9, dw = 30;
    function width(p) { if (p[0] === 'D') return dw; c.font = p[0] === 'L' ? LF : CF; var t = Array.from(p[1]); return t.reduce(function (s, ch) { return s + c.measureText(ch).width; }, 0) + sp * (t.length - 1); }
    var ws = parts.map(width), total = ws.reduce(function (a, b) { return a + b; }, 0), gap = (Wd - total) / parts.length, x = gap / 2;
    parts.forEach(function (p, i) {
      if (p[0] === 'D') diamond(c, x + dw / 2, Ht / 2, 8);
      else { c.font = p[0] === 'L' ? LF : CF; c.textAlign = 'center'; spaced(c, p[1], x + ws[i] / 2, Ht / 2 + 1, sp); }
      x += ws[i] + gap;
    });
    return cvs;
  }
  function tex(img, mip) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mip === 'rep' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  // ---------- 建立 ----------
  var CSS = [
    '#cb{position:absolute;inset:0;z-index:34;display:none;overflow:hidden;background:#0b0818;-webkit-tap-highlight-color:transparent;touch-action:none;cursor:default}',
    '#cb.on{display:block}#cb.live{background:transparent}#cb canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    'html.cb-on #veil{opacity:0!important;transition:none!important}',
    '#cb .cb-hud{position:absolute;inset:0;pointer-events:none;color:rgba(var(--cb-ink,40,30,62),.86);font:400 10px/1.4 WarmthLatin,Georgia,serif;letter-spacing:.32em}',
    '#cb .cb-hud>*{position:absolute;opacity:0;will-change:opacity,transform}',
    '#cb .cb-k{width:18px;height:18px;border:solid rgba(var(--cb-ink,40,30,62),.5);border-width:0}',
    '#cb .k1{left:max(14px,env(safe-area-inset-left));top:max(14px,env(safe-area-inset-top));border-left-width:1px;border-top-width:1px}',
    '#cb .k2{right:max(14px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));border-right-width:1px;border-top-width:1px}',
    '#cb .k3{left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));border-left-width:1px;border-bottom-width:1px}',
    '#cb .k4{right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));border-right-width:1px;border-bottom-width:1px}',
    '#cb .cb-title{left:calc(max(14px,env(safe-area-inset-left)) + 16px);top:calc(max(14px,env(safe-area-inset-top)) + 14px)}',
    '#cb .cb-title b{display:block;font:300 clamp(22px,3.4vw,34px)/1.1 WarmthSerif,"Noto Serif TC",serif;letter-spacing:.5em}',
    '#cb .cb-title span{display:block;margin-top:9px;padding-top:9px;border-top:1px solid rgba(var(--cb-ink,40,30,62),.32);min-width:190px;font-size:9px}',
    '#cb .cb-title em{display:block;margin-top:5px;font:300 11px/1.5 WarmthSerif,"Noto Serif TC",serif;font-style:normal;letter-spacing:.3em;opacity:.8}',
    '#cb .cb-sync{right:calc(max(14px,env(safe-area-inset-right)) + 16px);top:calc(max(14px,env(safe-area-inset-top)) + 62px);text-align:right}',
    '#cb .cb-sync b{display:block;font:400 clamp(46px,7.4vw,92px)/.9 WarmthDidone,"Bodoni 72",serif;letter-spacing:.02em;font-variant-numeric:tabular-nums}',
    '#cb .cb-sync span{display:block;margin-top:8px;font-size:9px}#cb .cb-sync i{display:block;margin-top:3px;font:300 10px/1.4 WarmthSerif,serif;font-style:normal;letter-spacing:.5em;opacity:.75}',
    '#cb .cb-time{left:calc(max(14px,env(safe-area-inset-left)) + 16px);bottom:calc(max(14px,env(safe-area-inset-bottom)) + 14px)}',
    '#cb .cb-time b{display:block;font:400 clamp(26px,3.6vw,40px)/1 WarmthDidone,"Bodoni 72",serif;letter-spacing:.04em;font-variant-numeric:tabular-nums}',
    '#cb .cb-time b small{font-size:.42em;letter-spacing:.06em;margin-left:.18em;opacity:.7}',
    '#cb .cb-time span{display:block;margin-top:7px;font-size:9px}',
    '#cb .cb-arc{right:calc(max(14px,env(safe-area-inset-right)) + 16px);bottom:calc(max(14px,env(safe-area-inset-bottom)) + 14px);text-align:right}',
    '#cb .cb-arc b{display:block;font:300 13px/1.4 WarmthSerif,serif;letter-spacing:.62em;margin-right:-.62em}#cb .cb-arc span{display:block;margin-top:6px;font-size:9px}',
    '#cb .cb-brand{left:0;right:0;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 9vh);text-align:center;color:rgba(var(--cb-ink,40,30,62),.95)}',
    '#cb .cb-brand b{display:block;font:400 clamp(30px,6vw,68px)/1 WarmthDidone,"Bodoni 72",serif;letter-spacing:.42em;padding-left:.42em;text-shadow:0 0 28px rgba(200,160,255,.55)}',
    '#cb .cb-brand i{display:block;margin-top:14px;font:300 15px/1 WarmthSerif,serif;font-style:normal;letter-spacing:1em;padding-left:1em}',
    '#cb .cb-brand em{display:block;margin-top:12px;font:400 9.5px/1 WarmthLatin,serif;font-style:normal;letter-spacing:.44em;padding-left:.44em;opacity:.75}',
    '@media (max-width:620px){#cb .cb-arc{display:none}#cb .cb-time{left:0;right:0;text-align:center}#cb .cb-brand{bottom:calc(max(14px,env(safe-area-inset-bottom)) + 92px)}#cb .cb-title span{min-width:150px}}',
    '.seg.small.cb-style{margin-top:10px}'
  ].join('\n');

  function buildDom() {
    var app = D.getElementById('app');
    if (!app || root) return !!root;
    var st = D.createElement('style'); st.id = 'cb-css'; st.textContent = CSS; D.head.appendChild(st);
    root = D.createElement('div'); root.id = 'cb'; root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<canvas></canvas><div class="cb-hud">' +
      '<i class="cb-k k1"></i><i class="cb-k k2"></i><i class="cb-k k3"></i><i class="cb-k k4"></i>' +
      '<div class="cb-title"><b>夢境</b><span>OPUS 01 — THE DREAMING HEART</span><em>萬物沉眠，微光仍在。</em></div>' +
      '<div class="cb-sync"><b>000</b><span>DREAM SYNC</span><i>夢境同步</i></div>' +
      '<div class="cb-time"><b>00:00:00<small>.00</small></b><span>LOCAL TIME</span></div>' +
      '<div class="cb-arc"><b>月蝶燈湖鑰星鐘鏡</b><span>ARCANA · VIII</span></div>' +
      '<div class="cb-brand"><b>WARMTH</b><i>餘溫</i><em>WHERE DREAMS LEAVE THEIR LIGHT</em></div>' +
      '</div>';
    app.appendChild(root);
    cv = root.querySelector('canvas');
    var q = function (s) { return root.querySelector(s); };
    hud = { ks: root.querySelectorAll('.cb-k'), title: q('.cb-title'), sync: q('.cb-sync'), num: q('.cb-sync b'), time: q('.cb-time'), clock: q('.cb-time b'), date: q('.cb-time span'), arc: q('.cb-arc'), brand: q('.cb-brand'), last: '' };
    var now = new Date(), RM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    hud.date.textContent = 'LOCAL TIME · ' + now.getDate() + ' ' + RM[now.getMonth()] + ' ' + now.getFullYear();
    root.addEventListener('pointerdown', function (e) { if (S) { e.preventDefault(); rush(); } });
    return true;
  }

  function buildGL() {
    gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    G = {
      bg: prog(V_FULL, F_BG), comp: prog(V_FULL, F_COMP), ring: prog(V_RING, F_RING), card: prog(V_CARD, F_CARD),
      heart: prog(V_HEART, F_HEART), shard: prog(V_SHARD, F_SHARD), dust: prog(V_DUST, F_DUST), dust2: prog(V_DUST2, F_DUST)
    };
    G.empty = gl.createVertexArray();
    // 心
    var hm = heartMesh(); G.heartN = hm.length / 16;
    G.heartV = gl.createVertexArray(); gl.bindVertexArray(G.heartV); buf(hm);
    attr(G.heart, 'aP', 3, 16, 0); attr(G.heart, 'aN', 3, 16, 3); attr(G.heart, 'aC', 3, 16, 6); attr(G.heart, 'aR', 4, 16, 9); attr(G.heart, 'aB', 3, 16, 13);
    // 環
    var seg = 256, ra = new Float32Array((seg + 1) * 2 * 2);
    for (var i = 0; i <= seg; i++) { ra.set([i / seg, 0, i / seg, 1], i * 4); }
    G.ringN = (seg + 1) * 2; G.ringV = gl.createVertexArray(); gl.bindVertexArray(G.ringV); buf(ra); attr(G.ring, 'aA', 2, 2, 0);
    // 牌
    G.cardV = gl.createVertexArray(); gl.bindVertexArray(G.cardV); buf(new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5])); attr(G.card, 'aC', 2, 2, 0);
    // 碎片：沿鏡頭路徑的一圈「隧道」＋心附近
    var R = rnd(23), NS = 120, inst = new Float32Array(NS * 10);
    for (var s = 0; s < NS; s++) {
      var near = s < 34, a = R() * TAU, rad = near ? 1.5 + R() * 3.4 : 0.75 + R() * 2.6, z = near ? (R() - 0.5) * 2.4 : 100.6 + R() * 5.4;
      var big = R(), sc = near ? 0.05 + big * 0.09 : 0.05 + big * big * 0.16;
      inst.set([Math.cos(a) * rad * (near ? 1.25 : 1), Math.sin(a) * rad * (near ? 0.7 : 1), z, R(), R(), R(), R(), sc * (0.7 + R() * 0.6), sc * (0.7 + R() * 0.6), R() < 0.3 ? 1 : 0], s * 10);
    }
    G.shardN = NS; G.shardV = gl.createVertexArray(); gl.bindVertexArray(G.shardV);
    buf(new Float32Array([0, 0.62, 0, -0.46, -0.34, 0, 0.52, -0.24, 0])); attr(G.shard, 'aP', 3, 3, 0);
    buf(inst); attr(G.shard, 'aO', 3, 10, 0, 1); attr(G.shard, 'aR', 4, 10, 3, 1); attr(G.shard, 'aS', 3, 10, 7, 1);
    // 光點
    var ND = 320, dust = new Float32Array(ND * 4);
    for (var d = 0; d < ND; d++) { var a2 = R() * TAU, r2 = 0.4 + Math.sqrt(R()) * 5.5; dust.set([Math.cos(a2) * r2 * 1.3, Math.sin(a2) * r2 * 0.8, (R() - 0.35) * 9, 0.008 + R() * 0.03], d * 4); }
    G.dustN = ND; G.dustV = gl.createVertexArray(); gl.bindVertexArray(G.dustV); buf(dust); attr(G.dust, 'aO', 4, 4, 0);
    // 心碎開時的光點（在心的座標裡）
    var NC = 180, cr = new Float32Array(NC * 4);
    for (var k = 0; k < NC; k++) { var t = R() * TAU, s2 = Math.sqrt(R()); var x = 16 * Math.pow(Math.sin(t), 3) * 0.0375 * s2, y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.4) * 0.0375 * s2; cr.set([x, y, (R() - 0.5) * 0.5 * (1 - s2 * 0.6), R()], k * 4); }
    G.crN = NC; G.crV = gl.createVertexArray(); gl.bindVertexArray(G.crV); buf(cr); attr(G.dust2, 'aO', 4, 4, 0);
    gl.bindVertexArray(null);
    G.atlas = tex(makeAtlas(), true);
    G.ringTex = tex(makeRingTex(), 'rep');
    G.fb = gl.createFramebuffer(); G.bgTex = null; G.bw = 0; G.bh = 0; G.cw = 0; G.ch = 0;
    G.P = new Float32Array(16); G.V = new Float32Array(16); G.PV = new Float32Array(16); G.O = new Float32Array(16); G.M = new Float32Array(16);
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); failed = true; if (inWorker) self.postMessage({failed: true}); else if (S) rush(true); });
  }

  function fonts() {
    if (!D.fonts || !D.fonts.load) return Promise.resolve();
    var list = ['400 25px WarmthDidone', '300 42px WarmthSerif', '400 36px WarmthSerif', '500 14px WarmthLatin', '500 32px WarmthLatin'];
    var all = Promise.all(list.map(function (f) { return D.fonts.load(f, '月蝶燈湖鑰星鐘鏡萬物沉眠微光仍在夢境同步WARMTH').catch(function () {}); }));
    return Promise.race([all, new Promise(function (r) { setTimeout(r, 1500); })]);
  }

  // Keep shader compilation, texture generation and uploads on the render
  // thread. The page clock and HUD remain responsive even on software WebGL.
  function canThread() {
    return !threadUnavailable && FREEZE === null && script && W.Worker && W.OffscreenCanvas &&
      W.WarmthSceneFonts && HTMLCanvasElement.prototype.transferControlToOffscreen;
  }
  function releaseWorker() {
    if (!worker) return;
    clearTimeout(prepareTimer);
    pendingTime = 0;
    worker.terminate();
    worker = null; drawing = false; ready = null; prepared = false;
    var next = cv.cloneNode(false);
    cv.parentNode.replaceChild(next, cv); cv = next;
  }
  function prepareThread(done) {
    var renderer = new Worker(script, {name: 'WarmthCrystal'});
    worker = renderer;
    function fail() {
      if (worker !== renderer) return;
      var started = S && S.started;
      threadUnavailable = true;
      releaseWorker();
      if (started) { stop(true); return; }
      // Some browsers support transfer but only expose WebGL2 on the page.
      // Restore a fresh canvas before retrying the original rendering path.
      if (S || (eligible() && app && app.dataset.state === 'gate')) prepare().then(done);
      else done(false);
    }
    renderer.onerror = function (e) { e.preventDefault(); fail(); };
    renderer.onmessage = function (e) {
      if (worker !== renderer) return;
      if (e.data.failed) { fail(); return; }
      if (e.data.ready) { clearTimeout(prepareTimer); prepared = true; done(true); }
      if (e.data.drawn) drawing = false;
    };
    var canvas = cv.transferControlToOffscreen();
    Promise.resolve(W.WarmthSceneFonts.ready).then(function () {
      if (worker !== renderer) return;
      // A suspended or failed graphics worker may never send error/ready.
      // Bound the handoff itself, not the time taken to download fonts.
      prepareTimer = setTimeout(fail, 3800);
      renderer.postMessage({canvas:canvas, fonts:W.WarmthSceneFonts(true)}, [canvas]);
    }).catch(fail);
  }
  function prepare() {
    if (ready) return ready;
    ready = new Promise(function (done) {
      if (!buildDom()) { failed = true; done(false); return; }
      if (canThread()) {
        try { prepareThread(done); return; }
        catch (e) { releaseWorker(); }
      }
      fonts().then(function () {
        try { buildGL(); prepared = true; } catch (e) { failed = true; try { console.warn('[crystal-boot]', e && e.message); } catch (e2) {} }
        done(prepared);
      });
    });
    return ready;
  }

  // ---------- 每一格 ----------
  // Keep DOM text at native resolution. Apply the same budget to the
  // offscreen and main-thread effects, and resample settings on replay.
  var pixelLimit = 2, automatic = false, lastDraw = 0, slowFrames = 0;
  function beginQuality() {
    var quality = 'auto', light = false;
    try {
      quality = JSON.parse(localStorage.getItem('warmth.intro.settings') || '{}').quality || 'auto';
      light = localStorage.getItem('warmth.lowpower') === '1' || localStorage.getItem('yw_fx') === 'lite';
    } catch (ignore) {}
    automatic = quality === 'auto';
    pixelLimit = quality === 'medium' ? 1.5 : quality === 'low' ? 1 : quality === 'lite' ? 0.85 : 2;
    if (automatic && (light || W.navigator.deviceMemory <= 3 ||
        (W.navigator.connection && W.navigator.connection.saveData))) pixelLimit = 1;
    slowFrames = lastDraw = 0;
  }
  // A suspended tab is not a slow frame. Reset its clock explicitly so a
  // genuinely overloaded foreground renderer can still downshift below 1 FPS.
  if (!inWorker) D.addEventListener('visibilitychange', function () { slowFrames = lastDraw = 0; });
  function sampleDraw() {
    if (!automatic || pixelLimit <= 0.85 || D.hidden) return;
    // Count submitted frames, not scheduled callbacks. A busy graphics
    // worker can be slow even with perfectly regular UI frame callbacks.
    var now = performance.now(), elapsed = now - lastDraw;
    slowFrames = lastDraw && elapsed > 42 ? slowFrames + 1 : 0;
    lastDraw = now;
    if (slowFrames >= 3) {
      pixelLimit = Math.min(pixelLimit, W.devicePixelRatio || 1);
      pixelLimit = pixelLimit > 1.5 ? 1.5 : pixelLimit > 1 ? 1 : 0.85;
      slowFrames = 0;
    }
  }
  function resize() {
    var w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
    var dpr = Math.min(dprOverride || W.devicePixelRatio || 1, pixelLimit);
    if (w * h * dpr * dpr > 3.2e6) dpr = Math.sqrt(3.2e6 / (w * h));
    var cw = Math.max(2, Math.round(w * dpr)), ch = Math.max(2, Math.round(h * dpr));
    if (cw !== G.cw || ch !== G.ch) {
      G.cw = cv.width = cw; G.ch = cv.height = ch; G.dpr = dpr; G.w = w; G.h = h;
      var k = dpr >= 1.5 ? 0.5 : 0.75; G.bw = Math.max(2, Math.round(cw * k)); G.bh = Math.max(2, Math.round(ch * k));
      if (G.bgTex) gl.deleteTexture(G.bgTex);
      G.bgTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.bgTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, G.bw, G.bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.bgTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }
  function proj(x, y, z) { var c = xf(G.PV, x, y, z); var iw = 1 / Math.max(c[3], 1e-4); return [(c[0] * iw * 0.5 + 0.5) * G.cw, (c[1] * iw * 0.5 + 0.5) * G.ch, c[3]]; }

  function draw(T) {
    var P = S.P;
    if (worker) {
      if (!drawing) {
        sampleDraw();
        drawing = true; pendingTime = S.T;
        worker.postMessage({time:T, short:P === SHORT, w:innerWidth, h:innerHeight, dpr:Math.min(W.devicePixelRatio || 1, pixelLimit)});
      }
      drawHud(P, T);
      return;
    }
    if (!inWorker) sampleDraw();
    resize();
    var cw = G.cw, ch = G.ch, asp = cw / ch, ma = Math.min(1, asp), dpr = G.dpr;
    var kInk = eo(ph(P.ink, T)), kAsm = ph(P.asm, T), kRing = ph(P.rings, T), kDive = ph(P.dive, T), kD = eio(kDive);
    var kPortal = es(ph(P.portal, T)), kPass = ph(P.pass, T), kCr = ph(P.crumble, T);
    var dark = es(ph([P.dive[0] + 0.3, P.dive[1]], T));

    // 鏡頭：推近＋拉廣角（俯衝），穿越時一路往前
    var fov = (38 + 26 * kD) * Math.PI / 180;
    var D0 = 2.1 / (Math.tan(19 * Math.PI / 180) * ma);
    var dist = D0 * (1 - 0.44 * kD) * (1 - 0.03 * kPortal) * (1 - 0.94 * Math.pow(kPass, 2.2));
    var halfHp = D0 * 0.56 * Math.tan(32 * Math.PI / 180), halfWp = halfHp * asp;
    var yaw = 0.09 * Math.sin(T * 0.21) * (1 - kD), el = 0.1 * (1 - kD) + 0.02;
    var ty = -0.12 * halfHp * kPortal * (1 - es(kPass * 1.6)) * (asp < 1 ? 1.4 : 1);
    var cam = [dist * Math.sin(yaw) * Math.cos(el), ty + dist * Math.sin(el), dist * Math.cos(yaw) * Math.cos(el)];
    persp(G.P, fov, asp, 0.05, 60); lookAt(G.V, cam, [0, ty, 0]); mul(G.PV, G.P, G.V);

    var th0 = cl(Math.atan(1 / asp) * 0.55, 0.22, 0.7);
    var inc = mix(-1.2, -0.12, kD), th = mix(th0, 0, kD);
    orbitM(G.O, th, inc);

    var hc = proj(0, 0, 0), minWH = Math.min(cw, ch);
    var ringE = xf(G.O, 1.12, 0, 0), re = proj(ringE[0], ringE[1], ringE[2]);
    var ringPx = Math.hypot(re[0] - hc[0], re[1] - hc[1]);

    // 1. 背景（半解析度）
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.viewport(0, 0, G.bw, G.bh);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(G.empty);
    var p = G.bg; gl.useProgram(p.p);
    var band = mix(2.6, 0.15, kInk) + 2.6 * ei(kDive);
    gl.uniform2f(p.u.uRes, G.bw, G.bh); gl.uniform2f(p.u.uC, (hc[0] - cw / 2) / minWH, (hc[1] - ch / 2) / minWH);
    gl.uniform1f(p.u.uT, T); gl.uniform1f(p.u.uTh, th0); gl.uniform1f(p.u.uBand, band);
    gl.uniform1f(p.u.uMist, kPortal * (1 - es(kPass * 1.5)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. 合成到畫面
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    p = G.comp; gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.bgTex); gl.uniform1i(p.u.uBg, 1);
    gl.uniform2f(p.u.uRes, cw, ch); gl.uniform1f(p.u.uT, T); gl.uniform1f(p.u.uPx, dpr);
    var ringI = kPortal * (1 + 0.7 * es(ph([P.pass[0], P.pass[0] + 0.5], T)));
    gl.uniform3f(p.u.uRing, hc[0], hc[1], ringPx); gl.uniform1f(p.u.uRingI, ringI);
    gl.uniform1f(p.u.uHole, es(ph([P.pass[0] + 0.1, P.pass[0] + 0.8], T)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    var fadeOut = 1 - es(kPass * 1.8);

    // 3. 軌道環與文字環
    p = G.ring; gl.useProgram(p.p); gl.bindVertexArray(G.ringV);
    gl.uniformMatrix4fv(p.u.uPV, false, G.PV); gl.uniformMatrix4fv(p.u.uOrb, false, G.O);
    gl.uniform1i(p.u.uBg, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.ringTex); gl.uniform1i(p.u.uTex, 0);
    gl.uniform2f(p.u.uRes, cw, ch); gl.uniform1f(p.u.uRep, 2);
    var thick = asp < 1 ? 1.35 : 1;
    function ringDraw(mode, r0, w, alpha, drawK, start, spin, tint) {
      if (alpha <= 0.002 || drawK <= 0) return;
      gl.uniform1f(p.u.uMode, mode); gl.uniform1f(p.u.uR0, r0); gl.uniform1f(p.u.uR1, r0 + w);
      gl.uniform1f(p.u.uAlpha, alpha); gl.uniform1f(p.u.uDraw, drawK); gl.uniform1f(p.u.uStart, start); gl.uniform1f(p.u.uSpin, spin);
      gl.uniform3f(p.u.uTint, tint[0], tint[1], tint[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, G.ringN);
    }
    var ra = es(kRing) * fadeOut;
    ringDraw(0, mix(2.05, 1.3, kD), mix(0.13, 0.11, kD) * thick, ra * 0.92, eo(kRing), 0.62, T * 0.008, [1, 0.9, 1]);
    ringDraw(1, mix(2.42, 1.6, kD), mix(0.1, 0.08, kD) * thick, ra * 0.7, eo(ph([P.rings[0] + 0.25, P.rings[1] + 0.25], T)), 0.1, -T * 0.004, [0.86, 0.78, 1]);
    ringDraw(2, mix(3.0, 2.3, kD) - 0.02, 0.04, ra * 0.75, eo(ph([P.rings[0] + 0.1, P.rings[1]], T)), 0.4, T * 0.006, [0.95, 0.85, 1]);
    ringDraw(2, mix(3.6, 2.75, kD) - 0.02, 0.04, ra * 0.5, eo(ph([P.rings[0] + 0.4, P.rings[1] + 0.3], T)) * 0.64, 0.75, 0, [0.9, 0.8, 1]);
    ringDraw(2, 1.03, 0.04, kPortal * fadeOut * 0.6, 1, 0, -T * 0.01, [1, 0.88, 1]);

    // 4. 牌（依遠近）與心
    var cardsOut = [], vz = function (x, y, z) { var v = G.V; return v[2] * x + v[6] * y + v[10] * z + v[14]; };
    var rO = asp < 1 ? 2.5 : 3.0, cs0 = asp < 1 ? 1.3 : 1, cardSc = asp < 1 ? 0.84 : 1, rx = Math.min(halfWp - 0.42 * cardSc, 2.85), ry = Math.min(halfHp - 0.62 * cardSc, 2.4);
    for (var i = 0; i < 8; i++) {
      var pop = eback(ph([P.cards[0] + i * (P.cards[1] - P.cards[0]) / 10, P.cards[0] + i * (P.cards[1] - P.cards[0]) / 10 + 0.9 * (P.cards[1] - P.cards[0]) / 2.6], T));
      if (pop <= 0.001) continue;
      var phi = i / 8 * TAU + 0.35 + T * 0.1;
      var ox = rO * Math.cos(phi), oy = rO * Math.sin(phi);
      var ki = eio(cl(kDive * 1.25 - i * 0.03, 0, 1));
      var a = (ARC[i] + T * 1.2) * Math.PI / 180;
      var px = mix(ox, rx * Math.cos(a), ki), py = mix(oy, ry * Math.sin(a), ki), pz = 1.7 * Math.sin(Math.PI * ki) + 0.08 * Math.sin(T + i);
      var spread = 1 + 2.2 * ei(kPass);
      var wpos = xf(G.O, px * spread, py * spread, pz + 2.5 * ei(kPass));
      var sp0 = proj(wpos[0], wpos[1], wpos[2]);
      var roll = mix((sp0[0] / cw - 0.5) * -0.35, (px / Math.max(rx, 0.1)) * -0.12, ki) + 0.05 * Math.sin(T * 0.7 + i);
      cardsOut.push({ i: i, p: wpos, z: vz(wpos[0], wpos[1], wpos[2]), s: (0.68 + 0.32 * pop) * mix(cs0, cardSc, ki), a: cl(pop, 0, 1) * (1 - es(kPass * 1.6)), roll: roll, yaw: mix(-0.35 * ox / rO, -0.25 * px / Math.max(rx, 0.1), ki) });
    }
    cardsOut.sort(function (A, B) { return A.z - B.z; });
    var hz = vz(0, 0, 0);
    function drawCards(list) {
      if (!list.length) return;
      var q = G.card; gl.useProgram(q.p); gl.bindVertexArray(G.cardV);
      gl.uniformMatrix4fv(q.u.uP, false, G.P); gl.uniformMatrix4fv(q.u.uV, false, G.V);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.atlas); gl.uniform1i(q.u.uTex, 0);
      list.forEach(function (c) {
        if (c.a <= 0.002) return;
        gl.uniform3f(q.u.uPos, c.p[0], c.p[1], c.p[2]); gl.uniform2f(q.u.uSize, 0.56 * c.s, 0.84 * c.s);
        gl.uniform1f(q.u.uRoll, c.roll); gl.uniform1f(q.u.uYaw, c.yaw);
        gl.uniform4f(q.u.uUV, (c.i % 4) / 4, Math.floor(c.i / 4) / 2, 0.25, 0.5);
        gl.uniform1f(q.u.uA, c.a); gl.uniform1f(q.u.uGlow, dark);
        gl.uniform1f(q.u.uSheen, ((T * 0.35 + c.i * 0.37) % 2.4) - 1.2);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
    }
    drawCards(cardsOut.filter(function (c) { return c.z < hz; }));

    var asmK = 1 - eo(kAsm);
    var hyaw = 0.22 + 0.5 * Math.sin(T * 0.36) + asmK * 2.4, hp = 0.12 * Math.sin(T * 0.45 + 1) - 0.05;
    heartM(G.M, hyaw, hp, 1.08 + 0.1 * kPortal);
    p = G.heart; gl.useProgram(p.p); gl.bindVertexArray(G.heartV);
    gl.uniformMatrix4fv(p.u.uPV, false, G.PV); gl.uniformMatrix4fv(p.u.uM, false, G.M);
    gl.uniform1f(p.u.uAsm, asmK); gl.uniform1f(p.u.uCr, kCr); gl.uniform1f(p.u.uBu, eo(cl(kPass * 1.3, 0, 1)));
    gl.uniform3f(p.u.uCam, cam[0], cam[1], cam[2]); gl.uniform1f(p.u.uT, T); gl.uniform1f(p.u.uDk, dark);
    gl.enable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false); gl.cullFace(gl.FRONT); gl.uniform1f(p.u.uBack, 1); gl.drawArrays(gl.TRIANGLES, 0, G.heartN);
    gl.depthMask(true); gl.cullFace(gl.BACK); gl.uniform1f(p.u.uBack, 0); gl.drawArrays(gl.TRIANGLES, 0, G.heartN);
    gl.disable(gl.CULL_FACE); gl.depthMask(false);

    // 心碎開的光點
    var lk = ch * 0.5 / Math.tan(fov / 2);
    gl.disable(gl.DEPTH_TEST);
    p = G.dust2; gl.useProgram(p.p); gl.bindVertexArray(G.crV);
    gl.uniformMatrix4fv(p.u.uPV, false, G.PV); gl.uniformMatrix4fv(p.u.uM, false, G.M);
    gl.uniform1f(p.u.uT, T); gl.uniform1f(p.u.uPx, dpr); gl.uniform1f(p.u.uK, lk); gl.uniform1f(p.u.uCr, kCr); gl.uniform1f(p.u.uBu, eo(cl(kPass * 1.3, 0, 1)));
    gl.uniform1f(p.u.uA, 1.2); gl.uniform3f(p.u.uTint, 1, 0.9, 1);
    if (kCr > 0 || kPass > 0) gl.drawArrays(gl.POINTS, 0, G.crN);

    drawCards(cardsOut.filter(function (c) { return c.z >= hz; }));

    // 5. 碎片與光點
    gl.enable(gl.DEPTH_TEST);
    p = G.shard; gl.useProgram(p.p); gl.bindVertexArray(G.shardV);
    gl.uniformMatrix4fv(p.u.uPV, false, G.PV); gl.uniform3f(p.u.uCam, cam[0], cam[1], cam[2]); gl.uniform1f(p.u.uT, T);
    gl.uniform1f(p.u.uFar, D0 * 1.6); gl.uniform1f(p.u.uZs, D0 / 6.1); gl.uniform1f(p.u.uA, es(ph([P.asm[0], P.asm[1]], T)) * (1 - es(ph([P.pass[1] - 0.5, P.pass[1]], T))));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, G.shardN);
    gl.disable(gl.DEPTH_TEST);
    p = G.dust; gl.useProgram(p.p); gl.bindVertexArray(G.dustV);
    gl.uniformMatrix4fv(p.u.uPV, false, G.PV); gl.uniform1f(p.u.uT, T); gl.uniform1f(p.u.uPx, dpr); gl.uniform1f(p.u.uK, lk);
    gl.uniform1f(p.u.uA, 0.35 + 0.65 * dark); gl.uniform3f(p.u.uTint, 0.95, 0.9, 1);
    gl.drawArrays(gl.POINTS, 0, G.dustN);
    gl.bindVertexArray(null);

    if (!inWorker) drawHud(P, T);
  }

  // 6. 文字層（HTML）
  function drawHud(P, T) {
    var kPass = ph(P.pass, T), dark = es(ph([P.dive[0] + 0.3, P.dive[1]], T));
    var inkK = dark, ink = [Math.round(mix(40, 238, inkK)), Math.round(mix(30, 230, inkK)), Math.round(mix(62, 252, inkK))].join(',');
    root.style.setProperty('--cb-ink', ink);
    var outK = 1 - es(ph([P.dive[0], P.dive[0] + 0.7], T));
    var tIn = es(ph(P.title, T));
    op(hud.title, tIn * outK, (1 - tIn) * 8);
    op(hud.sync, es(ph([P.title[0] + 0.3, P.title[1] + 0.3], T)) * outK, 0);
    var kIn = es(ph(P.title, T)) * (1 - es(kPass * 1.5));
    for (var k = 0; k < 4; k++) hud.ks[k].style.opacity = String(kIn * 0.9);
    var num = Math.round(100 * es(ph(P.sync, T)));
    var ns = ('00' + num).slice(-3); if (hud.num.textContent !== ns) hud.num.textContent = ns;
    var portIn = es(ph([P.portal[0] + 0.4, P.portal[1] + 0.4], T)) * (1 - es(kPass * 2));
    op(hud.time, portIn, (1 - portIn) * 6); op(hud.arc, portIn, (1 - portIn) * 6);
    var bIn = es(ph(P.brand, T)) * (1 - es(ph([P.pass[0], P.pass[0] + 0.6], T)));
    op(hud.brand, bIn, (1 - es(ph(P.brand, T))) * 14);
    if (portIn > 0) {
      var now = new Date(), hh = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2) + ':' + ('0' + now.getSeconds()).slice(-2);
      var cs = ('0' + Math.floor(now.getMilliseconds() / 10)).slice(-2);
      if (FREEZE !== null) cs = '00';
      var html = hh + '<small>.' + cs + '</small>';
      if (hud.last !== html) { hud.clock.innerHTML = html; hud.last = html; }
    }
  }
  function op(el, a, y) { el.style.opacity = a.toFixed(3); el.style.transform = y ? 'translateY(' + y.toFixed(1) + 'px)' : ''; }

  // ---------- 播放 ----------
  var app = null;
  function eligible() {
    if (failed || D.documentElement.dataset.scene === 'static' || pref() !== 'crystal') return false;
    if ((D.documentElement.dataset.theme || 'abyss') !== 'abyss') return false;
    return !!(W.WebGL2RenderingContext);
  }
  function play(mode) {
    if (S || !eligible()) return;
    beginQuality();
    if (!buildDom()) return;
    root.classList.add('on'); root.style.opacity = '1';
    D.documentElement.classList.add('cb-on');
    W.__ywGLHold = true;
    S = { mode: mode, P: mode === 'short' ? SHORT : FULL, T: 0, last: 0, speed: 1, skipped: false, released: false, exit: null, started: false };
    var my = S, deadline = setTimeout(function () { if (S === my && !S.started) stop(true); }, mode === 'short' ? 1400 : 2500);
    prepare().then(function (ok) {
      clearTimeout(deadline);
      if (S !== my) return;
      if (!ok) { stop(true); return; }
      S.started = true; S.last = performance.now(); root.classList.add('live');
      W.requestAnimationFrame(frame);
    });
  }
  function frame(now) {
    if (!S || !S.started) return;
    // Count visible animation time, not time suspended in a background tab.
    if (drawing && S.T - pendingTime > 2.5) {
      threadUnavailable = true;
      stop(true);
      return;
    }
    var dt = Math.min(0.12, Math.max(0, (now - S.last) / 1000)); S.last = now;   // 慢的裝置照實際時間走（跳格也不拖長）；分頁切走再回來不會一下跳完
    S.T += dt * S.speed;
    var T = FREEZE !== null ? FREEZE : S.T, P = S.P;
    if (FREEZE === null) {
      if (!S.skipped && T >= P.pass[0] - 0.55) handoff();
      if (!S.released && T >= P.pass[0]) { S.released = true; W.__ywGLHold = false; }
    }
    try { draw(T); } catch (e) { try { console.warn('[crystal-boot]', e && e.message); } catch (e2) {} failed = true; stop(true); return; }
    if (S.exit !== null) {
      var k = (S.T - S.exit) / 0.5; root.style.opacity = String(1 - es(k));
      if (k >= 1) { stop(); return; }
    }
    if (FREEZE === null && T >= P.len) { stop(); return; }
    W.requestAnimationFrame(frame);
  }
  function handoff() {
    if (!S || S.skipped) return;
    S.skipped = true;
    var st = app && app.dataset.state;
    if ((st === 'intro' || st === 'short') && W.WarmthIntro && W.WarmthIntro.skip) { try { W.WarmthIntro.skip(); } catch (e) {} }
  }
  // 輕觸／跳過：已經在穿越就讓它播完（快一點），不然淡出直接到登入卡
  function rush(hard) {
    if (!S) return;
    if (hard || !S.started) { stop(true); return; }
    if (S.exit !== null) return;
    if (S.T >= S.P.pass[0] - 0.6) { S.speed = 1.6; return; }
    handoff(); W.__ywGLHold = false; S.released = true; S.exit = S.T;
  }
  function stop(now) {
    if (now && S && !S.skipped) { handoff(); }
    S = null; W.__ywGLHold = false;
    releaseWorker();
    D.documentElement.classList.remove('cb-on');
    if (root) { root.classList.remove('on', 'live'); root.style.opacity = ''; }
    if (gl && cv && G) { cv.width = 2; cv.height = 2; G.cw = G.ch = 0; }
  }

  // ---------- 設定：開場畫面（水晶之心／月下湖面） ----------
  function settingsUI() {
    var seg = D.querySelector('.seg[data-setting=intro]');
    if (!seg || D.querySelector('.cb-style')) return;
    var box = D.createElement('div');
    box.className = 'seg small cb-style'; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', '開場畫面');
    box.innerHTML = '<button type="button" role="radio" data-v="crystal">水晶之心</button><button type="button" role="radio" data-v="lake">月下湖面</button>';
    seg.parentNode.insertBefore(box, seg.nextSibling);
    var full = seg.querySelector('[data-v=full]'), short = seg.querySelector('[data-v=short]');
    var full0 = full && full.textContent, short0 = short && short.textContent;
    function paint() {
      var v = pref(), abyss = (D.documentElement.dataset.theme || 'abyss') === 'abyss';
      box.hidden = !abyss;
      [].forEach.call(box.children, function (b) { b.setAttribute('aria-checked', String(b.dataset.v === v)); });
      var on = abyss && v === 'crystal' && eligible();
      if (full) full.textContent = on ? '完整版 15 秒' : full0;
      if (short) short.textContent = on ? '精簡版 5 秒' : short0;
    }
    box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; setPref(b.dataset.v); paint(); });
    paint();
  }

  // ---------- 接上主程式 ----------
  function init() {
    app = D.getElementById('app');
    if (!app) return;
    if (!W.WebGL2RenderingContext) return;
    // 主程式（在這支之後）設好主題才知道要不要先準備：等整頁讀完
    // Do not compile a second WebGL scene on the login screen. The user
    // may skip the intro or resume an existing desktop without playing it.
    var warm = function () {
      if (!eligible() || FREEZE !== null || W.__osView || D.documentElement.classList.contains('calm')) return;
      if (canThread() && app.dataset.state === 'gate') {
        W.__ywCrystalFront = prepare().then(function (ok) {
          if (ok && eligible() && app.dataset.state === 'gate') {
            W.dispatchEvent(new Event('warmth:crystal-ready'));
            return true;
          }
        });
      }
      else fonts();
    };
    function whenReady() {
      // A cold shared scene can resolve after the DOM. Wait for the real
      // gate, including its theme and reduced-motion state.
      if (W.__ywOpeningReady) W.__ywOpeningReady.then(warm, function () {});
      else warm();
    }
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', whenReady); else setTimeout(whenReady, 0);
    new MutationObserver(function () {
      var st = app.dataset.state;
      if (st === 'intro' || st === 'short') { if (!S && FREEZE === null) play(st === 'short' ? 'short' : 'full'); }
      else if (S && FREEZE === null && (st === 'passage' || st === 'desktop' || st === 'gate' || st === 'boot')) stop();
    }).observe(app, { attributes: true, attributeFilter: ['data-state'] });
    var st0 = app.dataset.state;
    if ((st0 === 'intro' || st0 === 'short') && FREEZE === null) play(st0 === 'short' ? 'short' : 'full');
    D.addEventListener('click', function (e) { if (S && e.target && e.target.closest && e.target.closest('#skipBtn')) rush(); }, true);
    D.addEventListener('keydown', function (e) { if (S && (e.key === 'Escape' || e.key === ' ')) rush(); }, true);
    if (FREEZE !== null) {
      var g = D.getElementById('gate'); if (g) g.style.display = 'none';
      var mode = Q.get('cbm') === 'short' ? 'short' : 'full';
      var go = function () {
        if (!buildDom()) return;
        root.classList.add('on'); D.documentElement.classList.add('cb-on'); W.__ywGLHold = true;
        S = { mode: mode, P: mode === 'short' ? SHORT : FULL, T: FREEZE, last: 0, speed: 1, skipped: true, released: true, exit: null, started: false };
        prepare().then(function (ok) { if (!ok) { W.__cbFrozen = 'fail'; return; } root.classList.add('live'); S.started = true; S.last = performance.now(); draw(FREEZE); W.__cbFrozen = 'ok'; W.__cbAt = function (t, m) { if (m) S.P = m === 'short' ? SHORT : FULL; draw(t); }; });
      };
      go();
    }
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', settingsUI); else settingsUI();
  }
  if (inWorker) {
    self.onmessage = async function (e) {
      var data = e.data;
      try {
        if (data.canvas) {
          cv = data.canvas;
          data.fonts.forEach(function (face) {
            try { self.fonts.add(new FontFace(face[0],face[1],{weight:face[2]})); } catch (ignore) {}
          });
          await fonts();
          buildGL();
          self.postMessage({ready:true});
          return;
        }
        root = {clientWidth:data.w, clientHeight:data.h};
        dprOverride = data.dpr;
        S = {P:data.short ? SHORT : FULL};
        draw(data.time);
        self.postMessage({drawn:true});
      } catch (error) { self.postMessage({failed:true}); }
    };
    return;
  }
  W.addEventListener('pagehide', function (e) { if (!e.persisted) releaseWorker(); });
  if (D.getElementById('app')) init(); else D.addEventListener('DOMContentLoaded', init);
})();
