// 星夜玻璃：銀河，前面立著一道直紋玻璃和一片薄圓玻璃。白天＝天快亮的藍時刻
vec3 air(vec2 p){ float y=p.y+.5; vec3 c=mix(mix(hex(0x4F6CB0),hex(0x142A62),S(-.05,.95,y)),mix(hex(0x1A2F68),hex(0x050917),S(-.1,.75,y)),N);
  c+=mix(hex(0xC9828A)*.36,hex(0x35549C)*.22,N)*exp(-max(y,0.)*mix(4.4,4.,N)); c+=mix(hex(0xF0B08C)*.12,vec3(0),N)*exp(-max(y,0.)*11.);
  vec2 q=rot(-.95)*(p-vec2(-.03,.13)); float w=fbm(q*vec2(2.2,3.)+3.,5)-.5,b=exp(-pow((q.y+w*.20)/.10,2.)),d=fbm(q*vec2(5.,11.)+vec2(w*3.,9.),6),dust=S(.46,.68,fbm(q*vec2(4.,9.)+vec2(21.,w*2.),6))*exp(-pow((q.y+.012+w*.14)/.055,2.));
  float k=mix(.22,.85,N); c+=k*b*(hex(0x5F86E0)*.34*d+hex(0xD9A6D0)*1.3*pow(d,3.5)+hex(0xFFE2C4)*1.6*pow(d,5.5)); return c*(1.-dust*.70*k); }
vec3 sky(vec2 p,float px){ vec2 q=rot(-.95)*(p-vec2(-.03,.13)); float b=exp(-pow(q.y/.12,2.)); return air(p)+stars(p,mix(.24,.48,N),px)*mix(.7,1.2,N)*S(-.42,-.1,p.y+N*.3)+stars(p*1.7+4.,b*.7*mix(.3,.8,N),px*1.7)*.5; }
vec3 scene(vec2 p,float A,float px){
  bool wide=A>.4; vec3 col=sky(p,px);
  float left=wide?.17:.012,top=wide?.27:.12,gx=wide?.034:.0268; vec2 bc=vec2(left+1.,top-1.); float bd=box(p-bc,vec2(1.),.055),in1=S(px,-px,bd);
  float fx=(p.x-left)/gx,cell=floor(fx),u=fract(fx)*2.-1.; vec2 rq=vec2(left+(cell+.5)*gx-u*gx*3.4+.012*sin(p.y*4.+cell*1.3),p.y+.03*u*u-.01);
  vec3 g=air(rq)*1.10; g+=stars(rq*vec2(.8,.35),mix(.25,.6,N),px*2.6)*.30; float e=pow(abs(u),5.); g*=1.-.34*e*S(-.2,1.,u); g+=mix(hex(0xFFE9DE)*.17,hex(0x9FC0FF)*.10,N)*pow(sat(1.-abs(u+.52)*2.2),3.)*(.35+.65*S(-.5,.15,p.y)); g+=hex(0xBFD6FF)*.05*pow(sat(1.-abs(u-.6)*3.),3.);
  col*=1.-.20*S(.05,.0,bd)*(1.-in1); col=mix(col,g,in1); col+=hex(0xDCE9FF)*ln(bd,px,px)*(.18+.62*S(-.35,.12,p.y));
  vec2 c1=wide?vec2(.09,-.13):vec2(-.045,-.20); float r1=wide?.235:.155; vec2 v=p-c1; float r=length(v),d=r-r1,in2=S(px,-px,d); vec2 dir=v/max(r,1e-4),n=dir*S(.55,1.,r/r1);
  if(in2>0.){ vec3 z; float ed=S(.80,1.,r/r1); vec2 s=c1+v*(.82)-dir*.05*pow(r/r1,9.); z.r=air(s+dir*.007*ed).r; z.g=air(s).g; z.b=air(s-dir*.007*ed).b; z+=stars(s*.9,mix(.3,.45,N),px*1.5)*.7*(1.-ed); z=z*1.12+hex(0x9DBEFF)*mix(.050,.022,N);
    float a=atan(v.y,v.x); z+=hex(0xEAF2FF)*pow(ed,2.6)*(.42*pow(sat(cos(a-2.3)),5.)+.20*pow(sat(cos(a+.8)),7.)); z+=(hex(0xFFB9DD)*.16*pow(sat(cos(a-1.5)),5.)+hex(0x9FF0FF)*.13*pow(sat(cos(a-3.1)),5.))*pow(ed,3.); col=mix(col,z,in2); }
  float a=atan(v.y,v.x); col+=hex(0xEEF4FF)*ln(d,px*.9,px)*(.12+.95*pow(sat(cos(a-2.3)),3.)+.45*pow(sat(cos(a+.8)),5.)); col*=1.-.30*S(.045,0.,d)*(1.-in2)*in1;
  return film(col*mix(1.35,1.5,N)*(1.-.22*dot(p,p))); }
