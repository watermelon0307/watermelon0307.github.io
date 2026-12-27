import {aspect} from './card-frame.mjs';

// 預覽與 GLB 共用網格。以毫米建模，卡邊有圓角、倒角和厚度，背面有五塊拋光浮雕。
export const width=85.6,height=width/aspect,thickness=1.72,radius=4.7;
export const bevel=.44;
const half=thickness/2,quarter=Math.PI/2;
const sin=Math.sin,cos=Math.cos;
const mesh=()=>({position:[],normal:[],uv:[],index:[]});
function vertex(m,x,y,z,nx,ny,nz){
  m.position.push(x,y,z);
  m.normal.push(nx,ny,nz);
  return m.position.length/3-1;
}
function finish(m){
  return {position:new Float32Array(m.position),normal:new Float32Array(m.normal),
    uv:m.uv.length?new Float32Array(m.uv):null,index:new Uint16Array(m.index)};
}

function outline(){
  const points=[];
  for(let k=0;k<4;k++){
    const cx=(k===0||k===3?1:-1)*(width/2-radius),cy=(k<2?1:-1)*(height/2-radius);
    for(let i=0;i<=16;i++){
      const a=quarter*(k+i/16);
      points.push({cx,cy,x:cos(a),y:sin(a)});
    }
  }
  return points;
}

function plane(points,side){
  const m=mesh();
  vertex(m,0,0,side*half,0,0,side);m.uv.push(.5,.5);
  for(const p of points){
    const x=p.cx+(radius-bevel)*p.x,y=p.cy+(radius-bevel)*p.y;
    vertex(m,x,y,side*half,0,0,side);
    // GLB 貼圖原點在左上角。翻到背面時印刷方向保持正確。
    m.uv.push(.5+side*x/(width-2*bevel),.5-y/(height-2*bevel));
  }
  for(let i=0;i<points.length;i++){
    const a=1+i,b=1+(i+1)%points.length;
    if(side>0)m.index.push(0,a,b);else m.index.push(0,b,a);
  }
  return finish(m);
}

function rim(points){
  const m=mesh(),n=points.length;
  for(let ring=0;ring<=11;ring++){
    const side=ring<6?-1:1;
    const theta=quarter*(ring<6?(ring-5)/5:(ring-6)/5);
    const r=radius-bevel+bevel*cos(theta),z=side*(half-bevel)+sin(theta)*bevel;
    for(const p of points)vertex(m,p.cx+p.x*r,p.cy+p.y*r,z,p.x*cos(theta),p.y*cos(theta),sin(theta));
    if(!ring)continue;
    for(let i=0;i<n;i++){
      const a=(ring-1)*n+i,b=(ring-1)*n+(i+1)%n;
      m.index.push(a,b,b+n,a,b+n,a+n);
    }
  }
  return finish(m);
}

export const padLayout=[[0,.6,5.85,4.1,0]];
for(const side of [-1,1]){
  padLayout.push([side*7.25,4.45,1.96,2.9,-side*.45],[side*2.68,8.24,2,3.04,-side*.14]);
}
function pads(){
  const m=mesh(),steps=32,bands=9;
  const toe=(cx,cy,rx,ry,angle)=>{
    const c=cos(angle),s=sin(angle),rise=.54;
    const top=vertex(m,cx,cy,-half-rise,0,0,-1);
    for(let j=1;j<=bands;j++){
      const phi=j/bands*quarter;
      for(let i=0;i<steps;i++){
        const a=-2*Math.PI*i/steps;
        const dx=sin(phi)*cos(a),dy=sin(phi)*sin(a),dz=-cos(phi);
        const x=dx*rx,y=dy*ry,nx=dx/rx,ny=dy/ry,nz=dz/rise;
        const norm=Math.hypot(nx,ny,nz);
        vertex(m,cx+c*x-s*y,cy+s*x+c*y,-half+rise*dz,(c*nx-s*ny)/norm,(s*nx+c*ny)/norm,nz/norm);
      }
      for(let i=0;i<steps;i++){
        const a=top+1+(j-1)*steps+i,b=top+1+(j-1)*steps+(i+1)%steps;
        if(j===1)m.index.push(top,a,b);
        else m.index.push(a-steps,a,b,a-steps,b,b-steps);
      }
    }
  };
  for(const pad of padLayout)toe(...pad);
  return finish(m);
}
export function cardMeshes(){
  const points=outline();
  return [plane(points,1),plane(points,-1),rim(points),pads()];
}
export const qualities={
  gloss:{roughness:.3,metalness:.06,coat:.65},
  matte:{roughness:.76,metalness:.025,coat:0},
  foil:{roughness:.27,metalness:.27,coat:.45}
};
