#version 300 es
precision highp float;
precision highp int;
uniform vec2 R;      // 圖的大小
uniform vec2 O;      // 這一格的位移（分塊畫）
uniform float N;     // 0 白天、1 夜裡
uniform vec2 J;      // 反鋸齒的小位移
out vec4 outc;
#define PI 3.14159265
#define S(a,b,x) smoothstep(a,b,x)
float sat(float x){ return clamp(x,0.,1.); }
vec3 sat(vec3 x){ return clamp(x,0.,1.); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float h1(float n){ return fract(sin(n*91.3458)*47453.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+17.3; a*=.5; } return s; }
float fbm3(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*n3(p); p=p*2.03+vec3(7.1,3.3,5.7); a*=.5; } return s; }
// 細胞：x 最近、y 次近、zw 最近那顆的編號
vec4 vor(vec2 p,float j){ vec2 n=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=n; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=mix(vec2(.5),h22(n+g),j),r=g+o-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=n+g; } else if(d<b) b=d; } return vec4(sqrt(a),sqrt(b),id); }
// 到細胞邊的距離
float vedge(vec2 p,float j){ vec2 n=floor(p),f=fract(p),mg=vec2(0),mr=vec2(0); float md=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),r=g+mix(vec2(.5),h22(n+g),j)-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } } md=9.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec2 g=mg+vec2(x,y),r=g+mix(vec2(.5),h22(n+g),j)-f; if(dot(mr-r,mr-r)>1e-5) md=min(md,dot(.5*(mr+r),normalize(r-mr))); } return md; }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*sat(dot(q,d)/dot(d,d))); }
float box(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec3 hex(int c){ vec3 v=vec3(float((c>>16)&255),float((c>>8)&255),float(c&255))/255.; return pow(v,vec3(2.2)); }
vec3 aces(vec3 x){ return sat((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14)); }
vec3 over(vec3 a,vec3 b,float k){ return mix(a,b,sat(k)); }
float ln(float d,float w,float px){ return 1.-S(w-px,w+px,abs(d)); }   // 線：w 半寬、px 羽化
// 星星：少而有大小之分，亮的帶細細的十字光（光只在自己的格子裡收掉）
vec3 stars(vec2 p,float dens,float px){
  vec3 c=vec3(0);
  for(int k=0;k<4;k++){ float s=k==0?9.:26.+float(k)*24.; vec2 q=p*s+float(k)*37.,i=floor(q),f=fract(q)-.5; float r=h2(i+3.7);
    if(r<dens*(k==0?.42:.20)){ vec2 o=(h22(i)-.5)*.5,v=f-o; float win=S(.5,.12,max(abs(f.x),abs(f.y))); float d=length(v)/s,m=pow(h2(i+9.1),3.),w=px*(k==0?.9+m*1.1:.62);
      vec3 t=mix(vec3(.70,.82,1.),vec3(1.,.90,.78),h2(i+5.));
      c+=win*t*(exp(-d*d/(w*w))*(k==0?1.5:.18+.8*m)+(k==0?m*.20*exp(-d/(px*6.)):0.));
      if(k==0){ vec2 g=abs(v)/s; c+=win*t*.5*m*(exp(-g.x/(px*.6)-g.y/(px*9.))+exp(-g.y/(px*.6)-g.x/(px*9.))); } } }
  return c; }
vec3 fin(vec3 c){ return pow(sat(c),vec3(1./2.2)); }
vec3 film(vec3 c){ return pow(aces(c),vec3(1./2.2)); }
