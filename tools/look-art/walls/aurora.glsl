// 液態極光：一層一層的液態玻璃，薄膜折出極光色
float fl(vec2 p){ vec2 q=p*1.25+vec2(3.1,.7); float a=n2(q*1.1),b=n2(q*1.1+5.2); q+=.62*vec2(a,b); a=n2(q*1.7+vec2(1.7,9.2)); b=n2(q*1.6+vec2(8.3,2.8)); q+=.36*vec2(a,b); return .70*n2(q*1.35+1.)+.30*n2(q*2.6+4.); }
float lay(float h){ float s=h*7.5; float i=floor(s),f=fract(s); return i+pow(f,.34); }   // 每層前緣是圓的
vec3 irid(float t){ return .5+.5*cos(6.2832*(t+vec3(.02,.34,.66))); }
vec3 scene(vec2 p,float A,float px){
  bool wide=A>.4; vec2 q=rot(-.5)*p*(wide?1.15:1.5)+vec2(0.,wide?.2:.0); float e=.0028; float h=fl(q),s=h*7.5; float l0=lay(h); vec2 g=vec2(lay(fl(q+vec2(e,0)))-lay(fl(q-vec2(e,0))),lay(fl(q+vec2(0,e)))-lay(fl(q-vec2(0,e))))/(2.*e)*.075; float f=fract(s),id=floor(s); vec3 n=normalize(vec3(-g,1.));
  vec3 L=normalize(vec3(-.4,.75,.6)),H=normalize(L+vec3(0,0,1)); float fr=pow(1.-sat(n.z),1.4); float t=h*1.7+n.x*.24+n.y*.32+id*.13; vec3 ir=irid(t);
  vec3 base=mix(mix(hex(0xD5DEF6),hex(0xEBDDF3),S(-.4,.5,p.x+p.y*.8)),mix(hex(0x0D1030),hex(0x1C1244),S(-.4,.5,p.x+p.y*.8)),N); vec3 c1=mix(hex(0x98E6DC),hex(0x15716E),N),c2=mix(hex(0xAFA6F2),hex(0x3E2E92),N),c3=mix(hex(0xF8B8D6),hex(0x86346E),N); vec3 tint=ir.x*c3+ir.y*c1+ir.z*c2; tint/=max(ir.x+ir.y+ir.z,.4);
  float th=pow(1.-f,1.5); vec3 col=mix(base,tint,mix(.80,.46,N)*(.34+.66*th)); float sh=S(.16,.0,f); col*=1.-mix(.13,.45,N)*S(.72,1.,f); col+=mix(vec3(1.),tint*1.5,N)*sh*mix(.24,.30,N)*(.4+.6*sat(dot(n,L)+.2)); col+=vec3(1.)*mix(.85,.42,N)*pow(sat(dot(n,H)),80.); col+=ir*fr*mix(.16,.34,N); col+=mix(vec3(.10),hex(0x6E78E0)*.10,N)*pow(sat(dot(n,normalize(vec3(.6,-.5,.7)))),8.);
  col*=mix(1.,.78+.5*S(-.5,.5,p.y),N); return mix(fin(col*.97),film(col*1.25),N); }
