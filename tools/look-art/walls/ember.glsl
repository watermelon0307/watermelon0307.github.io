// 炭火：燒過的木炭，裂縫裡還紅著，火星往上飄。白天＝蓋著一層灰，火收著
float ch(vec2 p,out float ed,out vec2 id){ vec2 q=p; q+=.030*vec2(fbm(p*6.,4)-.5,fbm(p*6.+7.,4)-.5)*2.; vec4 v=vor(q*vec2(6.2,4.4),.95); ed=vedge(q*vec2(6.2,4.4),.95)/5.2; id=v.zw; return S(0.,.045,ed); }
float hh(vec2 p){ float e;vec2 i; float b=ch(p,e,i); float t=h2(i)*.5+.5; vec2 g=p*vec2(1.,1.)+i*3.; float ck=1.-S(.0,.10,abs(fbm(rot(h2(i+3.)*3.)*g*vec2(16.,34.),4)-.5)); return b*.050*t+b*.016*fbm(g*13.,5)-b*.0030*ck+.0022*fbm(p*70.,3); }
vec3 heat(float t){ t=sat(t); return hex(0xFF3A08)*2.2*t*t*(1.-.35*t)+hex(0xFF9A2E)*2.6*pow(t,3.6)+hex(0xFFE9B0)*2.4*pow(t,9.); }
vec3 scene(vec2 p,float A,float px){
  bool wide=A>.4; vec2 q=p*(wide?.92:1.25)+vec2(.3,.1); float e; vec2 id; ch(q,e,id); float s=.0016,h=hh(q); vec2 g=vec2(hh(q+vec2(s,0))-h,hh(q+vec2(0,s))-h)/s; vec3 n=normalize(vec3(-g*.95,1.)); vec3 L=normalize(vec3(-.35,.80,.48)); float br=S(-.02,.62,-p.y+.10*sin(p.x*3.+1.)+(fbm(p*2.2,4)-.5)*.62);  // 越下面越熱
  float ash=S(.40,.66,fbm(p*4.+2.,5)+.22*(h*14.)-.10*br+mix(.17,.05,N))*S(.2,.8,n.z); vec3 al=mix(hex(0x1C1615),hex(0x8E817A),ash*.85*(.6+.6*fbm(q*90.,3))); vec3 col=al*(.10+mix(1.10,.55,N)*pow(sat(dot(n,L)),1.3)); col+=hex(0xB9C8DA)*.05*pow(sat(dot(n,normalize(L+vec3(0,0,1)))),20.)*(1.-ash);
  float fl=.62+.6*fbm(p*7.+3.,4); float T=exp(-e/(.0016+.0030*br))*br*fl; float core=exp(-e/(.010+.016*br))*br*fl; float k=mix(.62,.86,N); col+=heat(T*.98*k)*k; col+=hex(0xFF4A12)*core*.62*k*sat(.35+dot(n.xy,vec2(0,-.6))+.4); col+=hex(0xD2280A)*.055*br*br*k; 
  float in0=S(.50,.66,fbm(q*21.+h2(id)*9.,4))*br*S(.0,.02,e); col+=heat(in0*.36*k)*.40;
  for(int k2=0;k2<3;k2++){ float f=float(k2),sc=(9.+7.*f); vec2 u=p*vec2(sc,sc*.62)+f*17.+vec2(.5*sin(p.y*5.+f),0.); vec2 i=floor(u),v=fract(u)-.5; float r=h2(i+f*5.); if(r<.11){ vec2 o=(h22(i+2.)-.5)*.6; vec2 d=(v-o)/vec2(sc,sc*.62); d=rot((h2(i+8.)-.5)*1.3)*d; float ln2=length(d*vec2(1.,.36)); float up=.45+.55*S(.5,-.3,p.y); float w=px*(1.2-.2*f); float win=S(.5,.25,max(abs(v.x),abs(v.y))); col+=win*up*k*(heat(.98)*exp(-ln2*ln2/(w*w))*.9+hex(0xFF6A1E)*.20*exp(-ln2/(px*4.5))); } }
  col*=1.-.42*S(-.1,.55,p.y)*N; return film(col*mix(1.15,1.2,N)); }
