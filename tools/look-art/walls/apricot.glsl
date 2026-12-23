// 杏桃：午後的灰泥牆，窗格的光斜斜照進來，枝影落在牆上；果子和葉子由 apricot.js 畫。夜裡是檯燈
float lf(vec2 p,vec2 o,float a,float L){ vec2 q=rot(a)*(p-o); float t=q.x/L; if(t<0.||t>1.) return 1.; return abs(q.y)-L*.23*pow(sin(PI*pow(t,.8)),.8); }
vec3 scene(vec2 p,float A,float px){ bool wide=A>.4; float e=.0022; 
  #define TR(q) (fbm(rot(.7)*(q)*vec2(7.,10.)+fbm((q)*5.,3)*1.6,5)*.010+fbm((q)*46.,4)*.0022+S(.52,.70,fbm(rot(-.4)*(q)*vec2(5.,17.)+9.,4))*.0035)
  float h=TR(p); vec2 g=vec2(TR(p+vec2(e,0))-h,TR(p+vec2(0,e))-h)/e; vec3 n=normalize(vec3(-g*1.1,1.)),L=normalize(vec3(-.72,.52,.5)); float df=sat(dot(n,L)); vec3 al=mix(mix(hex(0xF7DFC8),hex(0xF0C9A8),fbm(p*2.2+3.,5)),mix(hex(0xB07A58),hex(0x8E5A42),fbm(p*2.2+3.,5)),N);
  vec3 col=al*mix(vec3(.78,.71,.72),vec3(.12,.095,.12),N)*(.7+.6*df);
  // 窗：斜的平行四邊形，越遠越糊
  vec2 w=p-(wide?vec2(.10,.02):vec2(.02,.03)); w.x+=w.y*.42; w.y+=w.x*.20; float bl=.006+.012*S(.4,-.4,p.y); vec2 hs=wide?vec2(.50,.36):vec2(.215,.345); vec2 q=abs(w); float in0=S(bl,-bl,box(w,hs,.004)); float nx=wide?3.:2.,ny=3.; vec2 c=(w+hs)/(2.*hs)*vec2(nx,ny); vec2 k=min(fract(c),1.-fract(c))*2.*hs/vec2(nx,ny); vec2 lim=vec2(step(.5,c.x)*step(c.x,nx-.5),step(.5,c.y)*step(c.y,ny-.5)); float mu=mix(1.,S(.010-bl*.7,.010+bl*.9,k.x),1.)*S(.010-bl*.7,.010+bl*.9,k.y); float li=in0*mu;
  float sh=1.; for(int i=0;i<26;i++){ float f=float(i),t=f/26.; vec2 b=wide?mix(vec2(.72,.52),vec2(-.18,.06),t):mix(vec2(.33,.50),vec2(-.10,.02),t); b.y+=.05*sin(t*5.); float a=2.2*(h1(f)-.5)+(mod(f,2.)<1.?2.2:4.1); float d=lf(p,b,a,.075+.035*h1(f+4.)); sh=min(sh,S(-.012,.014,d)); float br=seg(p,b,wide?mix(vec2(.72,.52),vec2(-.18,.06),min(1.,t+.04))+vec2(0,.05*sin(min(1.,t+.04)*5.)):mix(vec2(.33,.50),vec2(-.10,.02),min(1.,t+.04))+vec2(0,.05*sin(min(1.,t+.04)*5.))); sh=min(sh,S(-.004,.012,br-.003)); }
  li*=mix(.24,1.,sh); vec2 lp=p-(wide?vec2(A*.78,-.02):vec2(A*.70,-.02)); float lamp=exp(-dot(lp,lp)*(wide?2.6:5.2)); vec3 sun=al*mix(vec3(1.16,.98,.80),vec3(.30,.36,.52),N)*(.55+.75*df); col=mix(col,sun,li*mix(.92,.42,N)); col+=al*hex(0xFFB765)*mix(.04,.92,N)*lamp*(.5+.8*df)*mix(1.,.55+.45*sh,1.);
  return fin(col*mix(1.03,1.15,N)); }
