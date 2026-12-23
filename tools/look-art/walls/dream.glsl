// 午夜夢境：雲海上面一彎很大的月亮（沉在圖示和底部列中間的空處，時鐘和字後面是乾淨的天）。白天＝剛入夜的紫
float cl(vec2 p,float k){ vec2 q=p*vec2(1.5,2.6)+vec2(k*7.3,k*3.1); float w=fbm(q*1.2+3.,4); float v=0.,a=.55; vec2 z=q+w*.5; for(int i=0;i<6;i++){ float c=1.-vor(z,1.).x; v+=a*c*c; z=mat2(1.6,1.2,-1.2,1.6)*z+5.7; a*=.46; } return v; }
vec3 scene(vec2 p,float A,float px){
  bool wide=A>.4; vec2 mc=wide?vec2(A*.40,-.150):vec2(A*.47,.018); float mr=wide?.108:.100; float y=p.y+.5;
  vec3 col=mix(mix(hex(0x8E7FC8),hex(0x2C2C60),S(.1,1.,y)),mix(hex(0x2A2C5C),hex(0x080A1C),S(.1,1.,y)),N); col+=mix(hex(0xF0A9B8)*.34,hex(0x5A52A8)*.16,N)*exp(-pow((y-.34)*4.,2.)); float md=length(p-mc);
  col+=mix(hex(0xFFE2C8),hex(0xB9B4FF),N*.8)*(.20*exp(-md*5.)+.24*exp(-md*md*46.)); col+=stars(p,mix(.30,.50,N),px)*mix(.6,1.,N)*S(-.05,.25,p.y);
  vec2 v=(p-mc)/mr; float r=length(v); if(r<1.2){ float in0=S(1.+px/mr,1.-px/mr,r); vec2 cv=v-vec2(.40,.22); float cr=length(cv)-.86; float lit=S(-.02,.13,cr); float z=sqrt(sat(1.-r*r)); vec3 n=vec3(v,z); float cra=fbm3(n*2.6+3.,6),f2=fbm3(n*9.+1.,5); vec3 mo=mix(hex(0xFFE9CF),hex(0xE6E2FF),N*.55)*(.60+.72*cra)*(.86+.28*f2); vec4 cc=vor(v*4.2,1.); mo*=1.-.13*S(.34,.26,cc.x)*S(.10,.26,cc.x)+.0; vec3 dk=col*1.05+hex(0x8B84D8)*.030*(.5+cra); col=mix(col,mix(dk,mo*1.25,lit),in0); }
  // 雲：四層，越近越大越暗，朝月亮那邊有亮邊
  vec2 L=normalize(mc-vec2(0,-.35)); for(int k=0;k<4;k++){ float f=float(k),base=wide?-.235-f*.080:-.105-f*.112; float s=(1.9-.34*f)*(wide?1.:1.25); vec2 q=p*s+vec2(f*3.7,0.); float d=cl(q,f),e=cl(q-L*.055,f); float amp=.21/s*1.4; float top=base+amp*(d-.30)*1.5+.030*sin(p.x*(4.+f)+f*2.); float m=S(-.004-.010*(3.-f),.010,top-p.y);
    float dep=sat((top-p.y)/.16); vec3 hi=mix(mix(hex(0xFFD8D6),hex(0xD8B4DC),f/3.),mix(hex(0x9A95DA),hex(0x5A5AA4),f/3.),N),lo=mix(mix(hex(0xA58CC8),hex(0x5C4E94),f/3.),mix(hex(0x34356E),hex(0x12132E),f/3.),N); float li=sat((d-e)*2.6+.42)*(1.-.72*dep); vec3 c=mix(lo,hi,li*li*1.1); c+=mix(hex(0xFFF0E0),hex(0xC9C6FF),N)*.36*S(.030,.0,top-p.y)*sat(li)*exp(-length(p-mc)*1.8); c=mix(c,lo*.85,.35*dep); col=mix(col,c,m); }
  return film(col*mix(1.25,1.5,N)); }
