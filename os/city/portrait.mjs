import {tones,shades,cloth} from './engine.mjs';

export const haircuts=['齊瀏海','側分','雙丸子','短捲髮','長直髮'];
export const hats=['無帽','貝雷帽','棒球帽','貓耳帽'];
export const eyes=['圓眼','杏眼','彎月','細長'];
export const smiles=['微笑','開懷','驚訝','認真'];
export const traitsUI=[
  ['膚色',tones],['髮型',haircuts],['髮色',shades],['眼型',eyes],['眼距',5],['眼睛高度',5],
  ['臉寬',5],['表情',smiles],['裝飾',['無配件','圓眼鏡','雀斑','星形髮夾']],['外套',cloth],
  ['帽子',hats],['背包',cloth],['瞳色',shades]
];
export const proportions=face=>({
  wide:1+.048*(face[6]-2),gap:14+(face[4]-2)*1.45,eye:52-(face[5]-2)*1.55,
  arch:[4.9,3.7,0,2.2][face[3]]
});
const turn=Math.PI*2;

export function portrait(ctx,face,coat=true){
  const {wide,gap,eye,arch}=proportions(face),skin=tones[face[0]],hair=shades[face[2]],hat=cloth[face[9]];
  const eyeColor=shades[face[12]],mouth='#7a3936';
  function dot(x,y,w,h,c,r=0){
    ctx.fillStyle=c;
    ctx.beginPath();ctx.ellipse(x,y,w,h,r,0,turn);ctx.fill();
  }
  function stroke(x,y,dx,dy,u,v,c,w){
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(dx,dy,u,v);ctx.stroke();
  }
  const cluster=(x,y,r,c)=>{
    dot(x,y,r,r,c);dot(x-3,y-5,r*.58,r*.28,'#ffe7d42b',-.36);
  };
  ctx.save();
  ctx.translate(50,0);ctx.scale(wide,1);
  if(face[1]===4){
    for(const d of [-1,1])dot(27*d,62,9,32,hair);
  }
  dot(0,44,35,35,hair);
  if(face[1]===2)for(const d of [-1,1])cluster(30*d,23,12,hair);
  if(coat){
    dot(0,107,37,26,cloth[face[11]]);dot(0,104,30,25,hat);
    stroke(-10,82,0,97,10,82,'#fef5cf',5);
  }
  dot(0,49,31,32,skin);
  for(const d of [-1,1]){
    dot(30*d,55,4,5,skin);
    dot(19*d,eye+8,6,3,'#fb84734d',d*.1);
    if(face[8]===2)for(let j=0;j<3;j++)dot(d*(16+j*3),eye+7+j%2*2,1,1,'#874530');
    const x=gap*d;
    stroke(x-5,eye-8,x,eye-12,x+5,eye-8,hair,2);
    if(!arch)stroke(x-4,eye+2,x,eye-5,x+4,eye+1,'#33283d',2.6);
    else{
      dot(x,eye,face[3]===1?5:4.2,arch+.7,'#242235');
      dot(x,eye+1,3,arch*.78,eyeColor);
      dot(x-1,eye-1.3,1.15,1.2,'#fffef1');
    }
  }
  if(face[8]===1){
    ctx.lineWidth=1.8;ctx.strokeStyle='#34354c';
    for(const d of [-1,1]){ctx.beginPath();ctx.arc(d*gap,eye,9,0,turn);ctx.stroke();}
    stroke(-gap+9,eye-2,0,eye-4,gap-9,eye-2,'#34354c',1.5);
  }
  if(face[7]===1){dot(0,66,5.5,4.6,mouth);dot(0,68,3.5,1.7,'#ff9995');}
  else if(face[7]===2)dot(0,66,2.8,3.2,mouth);
  else stroke(-5,65,0,face[7]===3?64:70,5,65,mouth,1.8);
  for(const d of [-1,1])dot(30*d,35,6,17,hair,-d*.24);
  if(face[1]===3){
    for(let i=-3;i<=3;i++)cluster(i*9,21+i*i*.99,9.7,hair);
  }else if(face[1]===1||face[1]===4){
    dot(-11,24,24,10,hair,-.54);dot(21,24,15,8,hair,.8);
    dot(-14,22,12,2.5,'#fff3d52b',-.55);
  }else{
    for(let i=-2;i<=2;i++)dot(i*11,23,8.6,15-2*Math.abs(i),hair,-i*.25);
  }
  if(face[10]){
    const c=face[10]===2?cloth[face[11]]:hat;
    if(face[10]===3)for(const d of [-1,1]){
      ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(30*d,23);ctx.lineTo(27*d,0);ctx.lineTo(8*d,14);ctx.fill();
    }
    dot(0,19,37,13,c,face[10]===1?-.12:0);
    if(face[10]===2)dot(-8,26,33,5,hat,-.04);
    if(face[10]===1)dot(4,6,3,3,'#ffc45f');
    dot(-4,18,4,4,'#fff1d6');
  }
  if(face[8]===3){
    ctx.fillStyle='#ffcf49';ctx.beginPath();
    for(let i=0;i<10;i++){
      const rad=i%2?3:7,theta=i*turn/10;
      ctx.lineTo(27+rad*Math.sin(theta),37-rad*Math.cos(theta));
    }
    ctx.fill();
  }
  ctx.restore();
}
export function preview(canvas,face){
  canvas.width=320;canvas.height=320;
  const c=canvas.getContext('2d');if(!c)return;
  c.scale(3.2,3.2);portrait(c,face);
}
