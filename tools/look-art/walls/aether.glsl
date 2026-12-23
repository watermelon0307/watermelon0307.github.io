// 以太魔典：舊羊皮紙上燙金的星盤。夜裡是深綠皮面的書封，同一座星盤亮起來
float ticks(vec2 p,float r0,float r1,float n,float w,float px){ float r=length(p),a=atan(p.x,p.y)/6.28318*n; float f=abs(fract(a+.5)-.5)*6.28318*r/n; return (1.-S(w-px,w+px,f))*S(r0-px,r0+px,r)*S(r1+px,r1-px,r); }
float ring(vec2 p,vec2 c,float r,float w,float px){ return ln(length(p-c)-r,w,px); }
float gold(vec2 p,float px,bool wide){
  float g=0.; float w=max(px*.55,.00055); g+=ring(p,vec2(0),.300,w*1.8,px)+ring(p,vec2(0),.292,w*.7,px)+ring(p,vec2(0),.262,w,px)+ring(p,vec2(0),.150,w,px)+ring(p,vec2(0),.0305,w,px);
  g+=ticks(p,.262,.278,72.,w,px)+ticks(p,.262,.292,12.,w*1.8,px)+ticks(p,.150,.156,60.,w*.7,px);
  vec2 q=rot(.41)*p; g+=ring(q,vec2(0,.062),.200,w,px)*S(.262,.262-px,length(p))+ring(q,vec2(0,-.052),.098,w,px)+ring(q,vec2(0,.084),.178,w*.6,px)*S(.262,.262-px,length(p));
  for(int i=0;i<6;i++){ float a=float(i)*PI/3.+.2; vec2 d=vec2(sin(a),cos(a)); g+=(1.-S(w*.7-px,w*.7+px,abs(dot(p,vec2(d.y,-d.x)))))*step(0.,dot(p,d))*S(.0305,.0305+px,length(p))*S(.150,.150-px,length(p))*.75; }
  // 指針（細長的菱形）和星芒
  vec2 r=rot(-.62)*p; float al=abs(dot(vec2(abs(r.x)*22.,abs(r.y)),vec2(1.))-.255); g+=S(px*2.,-px,abs(r.x)*22.+abs(r.y)-.255)*S(.030,.032,length(p))*.9; 
  vec2 s=p; float an=atan(s.x,s.y),l=length(s); float k=abs(fract(an/6.28318*16.+.5)-.5)*2.; float ray=.0170+.0095*(1.-k); g+=S(px,-px,l-ray)*S(.0125,.0130,l)+S(px,-px,l-.0085);
  // 星星：環上的七顆
  for(int i=0;i<9;i++){ float a=float(i)*.698+.35,rr=i%2==0?.206:.232; vec2 c=vec2(sin(a),cos(a))*rr; vec2 v=abs(p-c); float d=pow(v.x,.5)+pow(v.y,.5)-sqrt(i%3==0?.0145:.0085); g+=S(.006,-.003,d); }
  return sat(g); }
vec3 scene(vec2 p,float A,float px){
  bool wide=A>.4; vec2 c=wide?vec2(A*.60,-.06):vec2(A*.34,-.155); float z=wide?1.42:1.0; vec2 q=(p-c)/z; float e=.0012;
  float f=fbm(p*vec2(5.,6.),6),fb=fbm(rot(.4)*p*vec2(190.,60.),3); vec3 pap=mix(hex(0xE9DCBE),hex(0xF6EDD8),S(.3,.7,f)); pap=mix(pap,hex(0xC49E63),.36*S(.55,.78,fbm(p*2.3+7.,5))); vec2 st=p-vec2(wide?-.42:-.13,-.30); float sr=length(st)+.010*fbm(p*9.,3); pap=mix(pap,hex(0x9A6E3A),.20*exp(-pow((sr-.118)/.0030,2.))*S(.2,.7,n2(p*5.))+.055*S(.118,.06,sr)); pap*=.955+.07*fb; float cr=abs(fbm(p*3.1+2.,5)-.5); pap*=1.-.10*S(.010,.0,cr); 
  vec4 vv=vor(p*mix(95.,95.,1.)+fbm(p*9.,2)*3.,1.); float gr=S(.0,.26,vv.y-vv.x); vec3 lea=hex(0x14302B)*(.72+.42*gr)*(.72+.7*f); lea+=hex(0x6FA898)*.030*gr*S(.4,.8,f); vec3 col=mix(pap,lea,N);
  float g0=gold(q,px/z,wide),gx=gold(q+vec2(e,e*1.2),px/z*1.6,wide); // 燙金：壓下去一點，左上暗、右下亮
  float leaf=fbm(p*vec2(13.,9.)+3.,5),sp=pow(sat(1.-abs(fract(dot(p,vec2(1.1,.8))+.22+leaf*.35)-.5)*3.2),2.); vec3 gd=mix(hex(0x7C5216),hex(0xD9A646),leaf*1.1); gd+=hex(0xFFF1BE)*sp*.75; float wear=mix(1.,S(.26,.42,fbm(p*26.,4)),.55); col*=1.-.32*sat(gx-g0)*mix(1.,1.4,N); col=mix(col,gd*mix(.82,1.05,N),g0*wear*mix(.90,.96,N));
  // 邊框
  vec2 b=vec2(A,.5)-(wide?.030:.022); float bd=box(p,b,.012); float fr=ln(bd,.0011,px)+ln(bd+.0085,.0005,px); for(int i=0;i<4;i++){ vec2 cn=vec2(i%2==0?1.:-1.,i<2?1.:-1.)*(b-.0085); vec2 v=p-cn; float d=length(v); float ins=step(box(p,b-.0085,.01),0.); fr=max(fr*S(.030,.032,d),0.); fr+=(ln(d-.031,.0008,px)+ln(d-.024,.0005,px))*ins+S(.0062,.0045,abs(v.x)+abs(v.y)-.0)*0.; } col=mix(col,gd*mix(.82,1.,N),sat(fr)*wear*.9);
  col*=1.-mix(.34,.45,N)*pow(sat(1.+box(p,vec2(A,.5),.05)*7.),2.)*(.6+.5*f); vec2 lp=p-vec2(-A*.4,.40); float l=exp(-dot(lp,lp)*mix(.7,2.0,N)); col*=mix(vec3(.84)+hex(0xFFEFCF)*.20*l,vec3(.62)+hex(0xFFE2A0)*1.1*l,N); return N<.5?fin(col*1.04):film(col*1.3); }
