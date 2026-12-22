// 地球儀：一塊全螢幕的 fragment shader 畫球，貼圖是 styles.mjs 畫好的等距圓柱圖。沒有 3D 函式庫。
const VERT='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG=`#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 c;uniform float r,shine,shade,glow,alpha;uniform vec4 at;uniform vec3 air;uniform sampler2D map;
const float PI=3.14159265;
void main(){
  vec2 q=(gl_FragCoord.xy-c)/r;float d=length(q),aa=1.2/r;
  float out_=clamp((d-1.)/.34,0.,1.);
  float halo=pow(1.-out_,3.2)*glow*(.62+.38*dot(normalize(q+1e-4),vec2(-.6,.8)));
  vec4 sky=vec4(air*halo,halo);
  if(d>1.+aa){gl_FragColor=sky*alpha;return;}
  float z=sqrt(max(0.,1.-min(d*d,1.)));vec3 n=vec3(q/max(1.,d),z);
  // at＝(sin lat, cos lat, 中心經度, 0)
  vec3 e=vec3(n.x,n.y*at.y+n.z*at.x,n.z*at.y-n.y*at.x);
  float lat=asin(clamp(e.y,-1.,1.)),lng=atan(e.x,e.z)+at.z;
  float u=lng/(2.*PI)+.5,u1=fract(u),u2=fract(u+.5)-.5;
  vec2 uv=vec2(fwidth(u1)<=fwidth(u2)+1e-4?u1:u2,.5-lat/PI);
  vec3 col=texture2D(map,uv,-.6).rgb;
  vec3 L=normalize(vec3(-.55,.62,.78));
  float lit=dot(n,L);
  col*=1.-shade*smoothstep(.62,-.75,lit);
  col+=vec3(.035)*smoothstep(.55,1.,lit)*(1.-shade*.5);
  col+=vec3(1.)*pow(max(0.,dot(reflect(-L,n),vec3(0.,0.,1.))),26.)*shine*.42;
  float rim=pow(1.-z,3.2);
  col=mix(col,air,rim*.5);
  gl_FragColor=mix(vec4(col,1.),sky,smoothstep(1.-aa,1.+aa,d))*alpha;
}`;

export class Globe {
  /** 開不了 WebGL 就丟錯，呼叫的人改用平面地圖 */
  constructor(canvas) {
    const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'low-power'});
    if (!gl||!gl.getExtension('OES_standard_derivatives')) throw Error('webgl');
    const prec=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT);
    if (!prec||prec.precision<23) throw Error('webgl precision');
    this.gl=gl;this.canvas=canvas;this.ready=false;
    this.setup();
  }
  setup() {
    const gl=this.gl,make=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)&&!gl.isContextLost()) throw Error(gl.getShaderInfoLog(s)||'shader');return s;};
    const p=gl.createProgram();gl.attachShader(p,make(gl.VERTEX_SHADER,VERT));gl.attachShader(p,make(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error('link');
    gl.useProgram(p);
    const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    this.u=Object.fromEntries(['c','r','shine','shade','glow','alpha','at','air','map'].map(k=>[k,gl.getUniformLocation(p,k)]));
    this.tex=gl.createTexture();this.ready=false;
  }
  get lost() {return this.gl.isContextLost();}
  maxTexture() {return this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE)||2048;}
  /** 換貼圖（樣式或精細度改變時） */
  texture(source) {
    const gl=this.gl;
    gl.bindTexture(gl.TEXTURE_2D,this.tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    this.ready=true;
  }
  draw({x,y,r,lat,lng,style:s,alpha=1}) {
    const gl=this.gl,u=this.u,c=this.canvas,n=parseInt(s.air.slice(1),16),k=Math.PI/180;
    if (!this.ready||this.lost) return;
    gl.viewport(0,0,c.width,c.height);
    gl.uniform2f(u.c,x,c.height-y);gl.uniform1f(u.r,r);gl.uniform1f(u.shine,s.shine);gl.uniform1f(u.shade,s.shade);gl.uniform1f(u.glow,s.glow);gl.uniform1f(u.alpha,alpha);
    gl.uniform4f(u.at,Math.sin(lat*k),Math.cos(lat*k),lng*k,0);gl.uniform3f(u.air,(n>>16)/255,(n>>8&255)/255,(n&255)/255);gl.uniform1i(u.map,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  dispose() {try {this.gl.getExtension('WEBGL_lose_context')?.loseContext();} catch {}}
}
