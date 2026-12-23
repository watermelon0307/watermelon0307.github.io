// 紫藤：花架下往外看，遠處是模糊的光斑；花串由 wisteria.js 一朵一朵畫
vec3 scene(vec2 p,float A,float px){ float y=p.y+.5; vec3 c=mix(mix(hex(0xDCE4D2),hex(0xE0D4F0),S(.05,.6,y)),mix(hex(0x1B2438),hex(0x241F45),S(.05,.6,y)),N); c=mix(c,mix(hex(0xC7B6E6),hex(0x17132F),N),S(.55,1.1,y)*.75);
  c=mix(c,mix(hex(0xB9CFA8),hex(0x14241F),N),S(.45,.75,fbm(p*3.+2.,4)+.35*S(.35,-.05,y))*.55); vec2 s=vec2(-A*.55,.12); c+=mix(hex(0xFFF3D2),hex(0x9FA2E8),N)*mix(.20,.17,N)*exp(-dot(p-s,p-s)*9.);
  for(int k=0;k<4;k++){ float f=float(k),sc=5.+2.6*f; vec2 q=p*sc+f*11.3,i=floor(q),v=fract(q)-.5; for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){ vec2 g=vec2(a,b); float r=h2(i+g+f*7.); if(r>.34) continue; vec2 o=(h22(i+g+3.)-.5)*.8; float R=.22+.24*h2(i+g+5.),d=length(v-g-o); float m=S(R,R-.05-.03*f,d)*(.62+.55*S(R*.55,R,d)); vec3 t=mix(mix(hex(0xFFFFFF),hex(0xDCC6F6),h2(i+g+8.)),mix(hex(0x7E78D8),hex(0xD7B27E),step(.72,h2(i+g+8.))),N); c=mix(c,t,m*mix(.20,.16,N)*(1.-.12*f)); } }
  return fin(c); }
