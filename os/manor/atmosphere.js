import * as T from '../../vendor/three/three.min.js';

export function cloth(w,h,paint) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  paint(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function wash(c,h,colors){
  const g=c.createLinearGradient(0,0,0,h);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
  c.fillStyle=g;c.fillRect(0,0,c.canvas.width,h);
}

export function mist(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}

// Each layer is at a different world depth: the railing, treetops and horizon
// slip past one another when the camera travels along the windows.
export function outlook(scene,night,rand){
  function layer(z,width,height,y,draw){
    const scale=window.innerWidth<900?.75:1;
    const map=cloth(2048*scale,768*scale,c=>{
      c.scale(scale,scale);
      draw(c,2048,768);
    });
    const plane=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
      map,transparent:true,depthWrite:false
    }));
    plane.position.set(0,y,z);plane.renderOrder=z;
    scene.add(plane);
  }
  scene.background=new T.Color(night?0x1b2859:0xd9eaff);
  layer(-22,60,26,2,(c,w,h)=>{
    wash(c,h,night?['#0d1841','#252e65','#645486','#c68eaa','#646796']:
      ['#719eda','#b8d6f8','#e9efff','#d1ddf7','#abc4ea']);
    if(night){
      for(let i=0;i<1100;i++){
        const x=rand()*w,y=rand()*428,s=.3+rand()**6*2;
        c.fillStyle='#e4f6ff';c.fillRect(x,y,s,s);
        if(s>2)mist(c,x,y,9,'#fefbffb0');
      }
      mist(c,895,220,112,'#c7ecff88');
      c.fillStyle='#fffbee';c.beginPath();c.arc(895,220,23,0,7);c.fill();
    }else{
      for(let i=0;i<160;i++)mist(c,rand()*w,rand()*365,35+rand()*168,'#ffffff28');
      for(let j=0;j<3;j++){
        c.fillStyle=['#cdddf8','#b3c9e7','#a3bde0'][j];
        c.beginPath();c.moveTo(0,h);
        for(let x=0;x<w+4;x+=3)c.lineTo(x,335+j*40+Math.sin(x*.018+j*2)*42+Math.sin(x*.074+j)*8+rand()*5);
        c.lineTo(w,h);c.fill();
      }
      for(let i=0;i<200;i++)mist(c,rand()*w,407+rand()*50,85+rand()*60,'#f3f9ff66');
      c.strokeStyle='#7891b388';c.lineWidth=1.7;
      for(let i=0;i<15;i++){
        const x=928+rand()*202,y=247+rand()*80,s=2+rand()*5;
        c.beginPath();c.moveTo(x-s,y-s*.5);c.quadraticCurveTo(x,y-s*.5,x,y);c.quadraticCurveTo(x+s/2,y-s,x+s,y-s);c.stroke();
      }
    }
  });
  for(let j=0;j<3;j++)layer(-17+j*3,46-j*5,15-j,1,(c,w,h)=>{
    if(night){
      for(let x=-10;x<w;){
        const width=13+rand()*54,top=265+j*81+rand()*136;
        const grad=c.createLinearGradient(x,top,x+width,top);
        grad.addColorStop(0,['#3e4775','#293860','#14254d'][j]);
        grad.addColorStop(.3,['#515684','#344471','#233360'][j]);
        grad.addColorStop(.32,['#37436f','#24345b','#111f45'][j]);
        grad.addColorStop(1,['#293965','#1c2b53','#0b1835'][j]);
        c.fillStyle=grad;c.fillRect(x,top,width,h-top);
        if(rand()>.55){
          c.fillRect(x+width*.2,top-14,width*.6,15);c.fillRect(x+width/2,top-38,1.6,28);
          mist(c,x+width/2,top-38,6,'#ff8a8a');
        }
        c.fillStyle='#9fc1ff99';c.fillRect(x,top,width,1.8);
        for(let y=top+6;y<h;y+=8)for(let k=3;k<width-3;k+=6){
          if(rand()>.37)continue;
          c.fillStyle=rand()>.69?'#ffe2b1bd':'#b3dbff99';c.fillRect(x+k,y,2.8,3.8);
          if(rand()>.94)mist(c,x+k,y,8,'#ffdeb8ad');
        }
        x+=width-1;
      }
    }else{
      for(let i=0;i<145;i++){
        const x=rand()*w,top=325+30*j+rand()*150+Math.sin(x*.017)*45;
        const height=180+rand()*180;
        c.strokeStyle=['#abc3e3','#91afd5','#7096c5'][j];c.lineWidth=1.8;
        c.beginPath();c.moveTo(x,top);c.lineTo(x,top+height);c.stroke();
        for(let b=0;b<68;b++){
          const y=b/68,len=(.07+y)*height*(.095+rand()*.16),off=top+y*height;
          c.fillStyle=c.strokeStyle;
          c.beginPath();c.moveTo(x,off-8);
          for(let k=-6;k<=6;k++)c.lineTo(x+k*len/6,off+Math.abs(k)*len/10+rand()*8);
          c.fill();
          c.strokeStyle='#f3f9ffbb';c.beginPath();
          c.moveTo(x-len,off+len*.55);c.lineTo(x,off-7);c.lineTo(x+len,off+len*.57);c.stroke();
          c.strokeStyle=c.fillStyle;
        }
      }
      for(let i=0;i<130;i++)mist(c,rand()*w,520+rand()*104,155,'#deecff80');
    }
  });
}

// A seamless light field based on distance to the nearest pair of cell centres.
export function caustics(rand){
  const map=cloth(256,256,(c,w)=>{
    const image=c.createImageData(w,w);
    const cells=Float32Array.from({length:128},rand);
    for(let y=0;y<w;y++)for(let x=0;x<w;x++){
      const u=x/32,v=y/32;
      let a=5,b=5;
      for(let i=Math.floor(u)-1;i<=Math.floor(u)+1;i++)for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++){
        const index=((i+8)%8+((j+8)%8)*8)*2;
        const d=(i+cells[index]-u)**2+(j+cells[index+1]-v)**2;
        if(d<a){b=a;a=d;}else if(d<b)b=d;
      }
      const strength=255*Math.exp(-9*(Math.sqrt(b)-Math.sqrt(a)));
      const idx=(x+y*w)*4;
      image.data[idx]=image.data[idx+1]=image.data[idx+2]=strength;
      image.data[idx+3]=255;
    }
    c.putImageData(image,0,0);
  });
  map.colorSpace=T.NoColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

export function underLight(material,water,clock) {
  // Project the moving light onto the counter, mouldings and floor in world space.
  material.onBeforeCompile=shader=>{
    shader.uniforms.ripples={value:water};
    shader.uniforms.tide=clock;
    shader.vertexShader='varying vec3 pos3;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\npos3=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader='uniform sampler2D ripples; uniform float tide; varying vec3 pos3;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 q=vec2(pos3.x+pos3.y*0.42, pos3.z+pos3.y*0.68)*0.19;
      vec2 curl=vec2(sin(q.y*19.+tide),sin(q.x*16.-tide*0.7))*0.018;
      float glint=texture2D(ripples,q+curl+tide*0.015).r*texture2D(ripples,q.yx*0.72-curl-tide*0.019).r;
      outgoingLight+=vec3(0.10,0.42,0.66)*glint*(0.29+max(normal.y,0.)*.6);
      #include <opaque_fragment>`);
  };
}

export function drift(scene,water,rand){
  const count=water?112:520, vertices=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    vertices[3*i]=rand()*21-10.5;
    vertices[3*i+1]=rand()*8;
    vertices[3*i+2]=water?rand()*6-3.5:-4.56-rand()*6;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(vertices,3));
  const map=cloth(64,64,c=>{
    if(!water)mist(c,32,32,32,'#ffffff');
    else {
      c.strokeStyle='#aeebffac';c.lineWidth=2;c.beginPath();c.arc(32,32,26,0,7);c.stroke();
      mist(c,19,15,10,'#ffffff');mist(c,41,48,9,'#e5fcffca');
    }
  });
  const particles=new T.Points(geo,new T.PointsMaterial({map,size:water?.052:.113,transparent:true,depthWrite:false}));
  particles.frustumCulled=false;
  scene.add(particles);
  return (t,dt)=>{
    for(let i=0;i<count;i++){
      vertices[i*3+1]=(vertices[i*3+1]+8+dt*(water?.17:-.51)*(.65+(i%13)/15))%8;
    }
    geo.attributes.position.needsUpdate=true;
    particles.position.x=Math.sin(t*.34)*.45;
  };
}
