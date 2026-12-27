// 用裁切後多出空間的百分比記位置，換螢幕大小也能保留取景。
export const aspect=1.58;
const clamp=(n,lo,hi,def)=>Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):def;
export const frame=({x,y,zoom,turn,mirror}={})=>({
  x:clamp(x,0,100,50),y:clamp(y,0,100,50),zoom:clamp(zoom,1,4,1),
  ...([1,2,3].includes(turn)&&{turn}),...(mirror===true&&{mirror:true})
});
// 只儲存四分之一圈的次數與水平鏡射。旋轉作用在目前看到的方向，保留取景中心。
export function orient(look,action){
  const {x,y,turn=0,mirror=false}=frame(look);
  if(action==='mirror')return {...look,x:100-x,mirror:!mirror};
  const k=action==='left'?-1:1;
  return {...look,turn:(turn+(mirror?-k:k)+4)%4,x:k===1?100-y:y,y:k===1?x:100-x};
}
export function dimensions(look,w,h) {
  const original=clamp(look.ratio,1/16384,16384,aspect),{zoom,x,y,turn}=frame(look);
  const ratio=turn%2?1/original:original;
  const width=Math.max(w,h*ratio)*zoom,height=Math.max(h,w/ratio)*zoom;
  return {width,height,left:(w-width)*x/100,top:(h-height)*y/100};
}
export function adjust(look,w,h,dx,dy,scale=1,focusX=w/2,focusY=h/2) {
  if(![w,h].every(n=>Number.isFinite(n)&&n>0))return frame(look);
  const old=dimensions(look,w,h),before=frame(look),zoom=clamp(before.zoom*scale,1,4,before.zoom);
  const after=dimensions({...look,zoom},w,h),r=zoom/before.zoom;
  const shift=(coord,edge,step,extra)=>extra<0.001?50:((coord-edge)*r-coord-step)*100/extra;
  return frame({
    x:shift(focusX,old.left,dx,after.width-w),
    y:shift(focusY,old.top,dy,after.height-h),zoom
  });
}
export function photoStyle(look,box=aspect) {
  const {width,height,left,top}=dimensions(look,box,1),{turn=0,mirror}=frame(look);
  // 先以照片原方向設寬高，再繞著照片中心轉動。卡號、金額和光澤層不跟著轉。
  const w=turn%2?height:width,h=turn%2?width:height;
  const style={width:w*100/box+'%',height:h*100+'%',
    left:(left+(width-w)/2)*100/box+'%',top:(top+(height-h)/2)*100+'%'};
  if(turn||mirror)style.transform=(mirror?'scaleX(-1) ':'')+'rotate('+(90*turn)+'deg)';
  return style;
}
export const finishes=['gloss','foil','matte'];
export const material=v=>finishes.includes(v)?v:'gloss';
