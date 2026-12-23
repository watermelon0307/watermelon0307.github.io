// 餘溫原色：一張一張手撕的紙疊起來，邊上露出白白的纖維。夜裡是桌燈下的同一疊紙
float fiber(vec2 p){ return fbm(p*vec2(120.,46.),3)*.6+fbm(rot(1.1)*p*vec2(210.,60.)+9.,3)*.4; }
float cutf(vec2 p,int k,float A){ float f=float(k); vec2 d=normalize(vec2(-.35-.12*sin(f*2.1),1.)); float w=A>.4?.9:1.; float base=dot(p,d)+(.05*sin(p.x*(5.+f)*w+f*2.3)+.035*sin(p.x*11.*w+f*4.1)); base+=.020*(fbm(p*9.+f*7.,4)-.5)+.006*(fbm(p*48.+f*3.,3)-.5)+.0022*(n2(p*260.+f)-.5); return base; }
vec3 scene(vec2 p,float A,float px){
  vec3 cs[7]; cs[0]=mix(hex(0xF7F1E6),hex(0x4A3A32),N); cs[1]=mix(hex(0xEFE4D3),hex(0x5B463B),N); cs[2]=mix(hex(0xE6D5C0),hex(0x6A5143),N); cs[3]=mix(hex(0xF4EADC),hex(0x54412F),N); cs[4]=mix(hex(0xD9BFA8),hex(0x7A5B49),N); cs[5]=mix(hex(0xC79F8C),hex(0x8A6150),N); cs[6]=mix(hex(0xB98876),hex(0x9A6E5B),N);
  float off[7]; off[0]=-9.; off[1]=.30; off[2]=.19; off[3]=-.13; off[4]=-.23; off[5]=-.33; off[6]=-.42;
  vec3 col=cs[0]; float shade=1.; vec2 L=normalize(vec2(.5,.8));
  // 紙從上往下疊：上面那張在最底，越下面越靠近自己
  for(int k=1;k<7;k++){ float d=off[k]-cutf(p,k,A); float ds=off[k]-cutf(p-L*.020,k,A),dn=off[k]-cutf(p-L*.006,k,A);
    float rough=(fbm(p*30.+float(k)*5.,4)-.5)*.010+.007; float torn=S(-rough-px,-rough+px,d);   // 撕邊：外緣一圈是紙芯
    float sh=S(-.034,.030,ds)*.42+S(-.010,.010,dn)*.30; col*=1.-sat(sh)*mix(.62,.80,N)*(1.-torn);
    vec3 pap=cs[k]*(.93+.14*fbm(p*2.6+float(k)*3.,4)); vec3 core=mix(hex(0xFFFBF3),hex(0xC9AB90),N)*(.86+.22*fiber(p*1.4+float(k)));
    vec3 z=mix(core,pap,S(-px,px*2.,d-.0012)); col=mix(col,z,torn); }
  float e=.0011,f0=fiber(p),gx=fiber(p+vec2(e,0))-f0,gy=fiber(p+vec2(0,e))-f0; col*=1.+(gx*.5+gy*.8)*.42+(f0-.45)*.05; col*=1.-.10*step(.982,h2(floor(p*620.)))*n2(p*30.);
  // 光從右上來
  vec2 lp=p-vec2(A*.75,.46); float l=exp(-dot(lp,lp)*mix(.55,3.1,N)); col*=mix(vec3(.80)+vec3(.24,.215,.18)*l*1.1,vec3(.20,.17,.16)+hex(0xFFD3A0)*1.55*l,N);
  return N<.5?fin(col*1.02):film(col*1.15); }
