// 青瓷：一只淺盤，釉面開片，盤心壓著刻花蓮瓣，釉積在刻痕裡。夜裡釉色變深，開片泛金
float pet(vec2 p,float n,float r0,float r1,float off,out float vein){ float a=atan(p.x,p.y)+off,k=6.28318/n; float aa=mod(a+k*.5,k)-k*.5; float l=length(p); vec2 q=l*vec2(sin(aa),cos(aa)); float u=(q.y-r0)/(r1-r0); float w=r1*sin(k*.5)*1.02*pow(sat(1.-pow(abs(u-.42)/.60,2.2)),.55); vein=abs(q.x)/max(w,1e-4); return (u<0.||u>1.02)?1.:abs(q.x)-w; }
float rel(vec2 p){ float h=0.,v; float l=length(p); 
  for(int k=0;k<3;k++){ float f=float(k),n=k==0?16.:k==1?12.:8.; float r0=k==0?.150:k==1?.086:.034,r1=k==0?.292:k==1?.205:.118; float d=pet(p,n,r0,r1,f*.5*6.28318/n*.5+f*.26,v); if(d<.004){ float in0=S(.004,-.004,d); float hh=.0045+.0055*(1.-v*v)*S(-.0,-.02,d)+ .0016*S(.5,.9,abs(fract(v*3.5)-.5)*2.)*S(-.003,-.010,d); h=mix(h,hh+.002*f,in0); } }
  float c=l-.030; h=mix(h,.010-.0024*S(.0032,.0050,length((fract(p*rot(.3)*82.)-.5)/82.)),S(.003,-.003,c)); h+=.012*S(.300,.335,l)+.020*S(.36,.52,l); h+=.0025*(ln(l-.312,.0022,.0015)); return h; }
vec3 scene(vec2 p,float A,float px){
  bool wide=A>.4; vec2 c=wide?vec2(A*.50,-.10):vec2(A*.18,-.150); float z=wide?1.35:1.; vec2 q=(p-c)/z; float e=.0016; float h=rel(q); vec2 g=vec2(rel(q+vec2(e,0))-rel(q-vec2(e,0)),rel(q+vec2(0,e))-rel(q-vec2(0,e)))/(2.*e); g+=.05*vec2(n2(p*6.)-.5,n2(p*6.+9.)-.5); vec3 n=normalize(vec3(-g*1.15,1.)); vec3 L=normalize(vec3(-.5,.66,.62)),H=normalize(L+vec3(0,0,1));
  float pool=sat(length(g)*1.9)+S(.004,-.002,h)*.10; vec3 th=mix(hex(0xC4E0D3),hex(0x20544B),N),dk=mix(hex(0x86B8A7),hex(0x0B2523),N); vec3 col=mix(th,dk,sat(pool*.85+.22*(fbm(p*3.,4)-.4))); col*=.66+.46*sat(dot(n,L))/.62*.72; col=mix(col,col*mix(vec3(.90,.97,.96),vec3(.8,1.,1.05),N),S(-.3,.5,p.x-p.y));
  // 開片：大片深、小片淺
  vec2 w=p+.020*vec2(fbm(p*7.,3),fbm(p*7.+5.,3)); float c1=vedge(w*(wide?8.:9.5),.95)/9.,c2=vedge(w*23.+4.,.95)/23.; float big=1.-S(.0003,.0016,c1),sm=(1.-S(.0002,.0009,c2))*S(.35,.62,fbm(p*4.+3.,3)); vec3 ck=mix(hex(0x5D8B7B),hex(0xD6AE62),N); col=mix(col,ck,big*mix(.50,.62,N)*(.45+.75*n2(p*9.))+sm*mix(.26,.18,N)); col*=1.-.05*(1.-S(.0,.005,c1));
  vec2 bb=fract(p*95.)-.5; col+=mix(.030,.02,N)*S(.16,.05,length(bb+(h22(floor(p*95.))-.5)*.6))*step(.72,h2(floor(p*95.)));
  float sp=pow(sat(dot(n,H)),160.); col+=vec3(1.)*sp*mix(.34,.20,N); // 窗的倒影
  vec2 r=p-(wide?vec2(-A*.62,.33):vec2(-A*.45,.385))+n.xy*.30; r=rot(-.35)*r; float wd=box(r,vec2(.075,.058),.012); float bars=S(.0035,.0055,abs(r.x))*S(.0035,.0055,abs(r.y)); col+=mix(vec3(1.),hex(0xFFE9BE),N)*S(.010,-.012,wd)*bars*mix(.30,.13,N);
  float l=length(p-vec2(-A*.4,.45)); col*=mix(1.05-.17*l,1.22-.62*l,N); return fin(col*mix(1.02,1.15,N)); }
