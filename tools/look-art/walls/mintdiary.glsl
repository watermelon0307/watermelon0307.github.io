// 薄荷手帳：格線頁、紙膠帶、右下夾一枝壓平的薄荷（mintdiary.js 畫）。夜裡是深綠的切割墊和檯燈
vec4 tape(vec2 p,vec2 o,float a,vec2 b,vec3 c0,vec3 c1,float px,int kind){ vec2 q=rot(a)*(p-o); float z=.006*abs(fract(q.y*52.)*2.-1.); float d=max(abs(q.y)-b.y,abs(q.x)-b.x+z); float m=S(px,-px,d); float k=kind==0?step(.5,fract((q.x+q.y)*30.)):kind==1?S(.0052,.0040,length(fract(q*vec2(46.)+.5)/46.-.5/46.)):step(.62,fract(q.y*40.)); vec3 c=mix(c0,c1,k); c*=.95+.10*n2(q*vec2(9.,170.)); c+=.05*S(.7,1.,q.y/b.y); return vec4(c,m); }
vec3 scene(vec2 p,float A,float px){
  bool wide=A>.4; vec3 desk=mix(hex(0xBFDDCB),hex(0x12271F),N); vec3 col=desk*(.92+.14*fbm(p*3.,4)); if(N>.5){ vec2 g=abs(fract(p*16.)-.5); col+=hex(0x4F8F74)*.16*(1.-S(.0,.03,.5-max(g.x,g.y))); }
  else { float gr=fbm(p*vec2(3.,60.),4); col*=.95+.10*gr; }
  // 後面那頁、前面這頁
  vec2 b=wide?vec2(A*.80,.47):vec2(A*.965,.475),c0=wide?vec2(.03,.015):vec2(.022,.018);
  for(int k=0;k<2;k++){ float a=k==0?.055:-.022; vec2 q=rot(a)*(p-c0-(k==0?vec2(.012,-.022):vec2(0))); float d=box(q,b,.022); float sh=box(rot(a)*(p-c0-(k==0?vec2(.012,-.022):vec2(0))-vec2(-.006,-.012)),b,.022); col*=1.-.42*S(.030,-.012,sh)*(1.-S(px,-px,d));
    vec3 pg=k==0?mix(hex(0xF3E9D8),hex(0x24473A),N):mix(hex(0xF6FCF7),hex(0x1D3B30),N); pg*=.965+.05*fbm(q*vec2(90.,60.),3)+.02*fbm(q*3.,3);
    if(k==1){ float gs=wide?.0345:.0262; vec2 g=q/gs; vec2 gd=abs(fract(g)-.5); float l1=S(.5-px/gs*1.0,.5,max(gd.x,gd.y)); vec2 G=abs(fract(g/5.)-.5); float l5=S(.5-px/gs*.26,.5,max(G.x,G.y)); vec3 ink=mix(hex(0x8CC7AA),hex(0x79BFA0),N); pg=mix(pg,ink,l1*mix(.34,.20,N)+l5*mix(.34,.18,N)); 
      // 裝訂孔
      float hx=-b.x+.026; for(int i=0;i<13;i++){ vec2 o=vec2(hx,-.42+float(i)*.07); float r=length(q-o); float hole=S(.0072+px,.0072-px,r); pg*=1.-.18*S(.013,.007,r)*(1.-hole); pg=mix(pg,desk*mix(.62,.5,N),hole); } }
    else { pg=mix(pg,pg*.94,S(.48,.5,abs(fract(q.y*38.)-.5))); }
    col=mix(col,pg,S(px,-px,d)); }
  // 膠帶
  vec4 t; vec2 sd=vec2(.004,.007);
  vec2 T1=wide?vec2(-A*.70,.40):vec2(-A*.62,.405),T2=wide?vec2(A*.66,-.36):vec2(A*.55,-.405);
  t=tape(p+sd,T1,.62,vec2(.115,.0235),vec3(0),vec3(0),.010,0); col*=1.-.20*t.a; t=tape(p,T1,.62,vec2(.115,.0235),mix(hex(0xFFE2A8),hex(0xB98F4E),N),mix(hex(0xFFF3D6),hex(0xCDAA6E),N),px,0); col=mix(col,t.rgb,t.a*.88);
  t=tape(p+sd,T2,.42,vec2(.16,.0215),vec3(0),vec3(0),.010,1); col*=1.-.20*t.a; t=tape(p,T2,.42,vec2(.16,.0215),mix(hex(0xF6B9A8),hex(0xA86A5C),N),mix(hex(0xFFF1EA),hex(0xE3B9A8),N),px,1); col=mix(col,t.rgb,t.a*.86);
  vec2 lp=p-vec2(-A*.5,.5); float l=exp(-dot(lp,lp)*mix(.5,2.3,N)); col*=mix(vec3(.88)+vec3(.15,.145,.12)*l,vec3(.42,.50,.50)+hex(0xFFE0A8)*1.25*l,N); return fin(col*mix(1.02,1.15,N)); }
