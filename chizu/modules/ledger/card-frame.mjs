// 用裁切後多出空間的百分比記位置，換螢幕大小也能保留取景。
export const aspect=1.58;
const clamp=(n,lo,hi,def)=>Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):def;
export const frame=({x,y,zoom,turn,mirror,framed}={})=>({
  x:clamp(x,0,100,50),y:clamp(y,0,100,50),zoom:clamp(zoom,1,4,1),
  ...([1,2,3].includes(turn)&&{turn}),...(mirror===true&&{mirror:true}),...(framed===true&&{framed:true})
});
// 只儲存四分之一圈的次數與水平鏡射。旋轉作用在目前看到的方向，保留取景中心。
export function orient(look,action){
  const {x,y,turn=0,mirror=false}=frame(look);
  if(action==='mirror')return {...look,x:100-x,mirror:!mirror};
  const k=action==='left'?-1:1;
  return {...look,turn:(turn+(mirror?-k:k)+4)%4,x:k===1?100-y:y,y:k===1?x:100-x};
}
// 相框 100% 時保留整張照片和四周的留白。切換排版時保留旋轉和鏡射方向。
export function setFramed(look,framed) {
  return {...look,x:50,y:50,zoom:1,framed};
}
// 一鍵避開常見的左側標題及左下餘額。整張照片貼齊右上內邊，仍保留相紙邊框。
export function alignPhoto(look) {
  return {...look,x:100,y:0,zoom:1};
}
export const marginOf=(look,w,h)=>look.framed===true?Math.min(w,h)*.08:0;
export function dimensions(look,w,h) {
  const original=clamp(look.ratio,1/16384,16384,aspect),{zoom,x,y,turn}=frame(look);
  const ratio=turn%2?1/original:original;
  const inset=marginOf(look,w,h),fit=inset?Math.min:Math.max;
  const innerW=w-inset*2,innerH=h-inset*2;
  const width=fit(innerW,innerH*ratio)*zoom,height=fit(innerH,innerW/ratio)*zoom;
  return {width,height,left:inset+(innerW-width)*x/100,top:inset+(innerH-height)*y/100};
}
export function adjust(look,w,h,dx,dy,scale=1,focusX=w/2,focusY=h/2) {
  if(![w,h].every(n=>Number.isFinite(n)&&n>0))return frame(look);
  const old=dimensions(look,w,h),before=frame(look),zoom=clamp(before.zoom*scale,1,4,before.zoom);
  const after=dimensions({...look,zoom},w,h),r=zoom/before.zoom;
  // 照片比相框窄時可往留白處移動，縮放跨過剛好等寬的那一刻也不除以零。
  const inset=marginOf(look,w,h);
  const shift=(coord,edge,step,extra)=>Math.abs(extra)<.001?50:((coord-edge)*r-coord-step+inset)*100/extra;
  return frame({...before,
    x:shift(focusX,old.left,dx,after.width-w+2*inset),
    y:shift(focusY,old.top,dy,after.height-h+2*inset),zoom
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
