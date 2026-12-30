import {clock,activeCue} from '../voice/transcript.mjs';

export const LIMIT=24;
export const VISION_LIMIT=6;
export const MAX_SIDE=2400;
export const MAX_INPUT=32*1000*1000;
export const MAX_PAGES_SIZE=64*1000*1000;
export const MAX_TEXT=50000;
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const selected=pages=>pages.filter(p=>p.checked);
export function labelOf(page,pages=[]){
  if(!Number.isFinite(page.time))return page.name;
  const separate=page.video&&pages.some(p=>p.video&&p.video!==page.video);
  return (separate?'V'+page.video+' · ':'')+clock(page.time,true);
}


export function scaled(w,h,side=MAX_SIDE){
  if(![w,h,side].every(n=>Number.isSafeInteger(n)&&n>0)||w*h>84000000||Math.max(w,h)>32768)
    throw Error('圖片太大或尺寸不明，請縮小後重試。');
  const ratio=Math.min(1,side/Math.max(w,h));
  return [Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio))];
}
export function rectangle(a,b){
  const norm=n=>clamp(Math.round(n*10)/10,0,100);
  const [x,y,u,v]=[a.x,a.y,b.x,b.y].map(norm);
  if(![x,y,u,v].every(Number.isFinite))return null;
  return {left:Math.min(x,u),top:Math.min(y,v),right:Math.max(x,u),bottom:Math.max(y,v)};
}
export function validRect(r){
  return !!r&&[r.left,r.top,r.right,r.bottom].every(n=>Number.isFinite(n)&&n>=0&&n<=100)
    &&r.left<r.right&&r.top<r.bottom;
}
// 遮蔽向外、裁切向內取整，避免百分比換算後把框外的字留在圖邊。
export function pixels(rect,w,h,mask=false){
  if(!validRect(rect)||![w,h].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('請在畫面內選出一個範圍。');
  const start=mask?Math.floor:Math.ceil,end=mask?Math.ceil:Math.floor;
  const x=start(w*rect.left/100),y=start(h*rect.top/100);
  const width=end(w*rect.right/100)-x,height=end(h*rect.bottom/100)-y;
  if(width<=0||height<=0)throw Error('選取範圍太小，請拉大一些。');
  return {x,y,width,height};
}
export function fits(pages){
  if(pages.length>LIMIT)throw Error('一次最多放 24 張，請先匯出一部分。');
  if(pages.reduce((size,p)=>size+p.blob.size,0)>MAX_PAGES_SIZE)
    throw Error('圖片總量超過 64 MB，請分批加入。');
  return pages;
}
export function move(pages,from,to){
  if(![from,to].every(n=>Number.isInteger(n)&&n>=0&&n<pages.length)||from===to)return pages;
  const out=pages.slice();
  out.splice(to,0,...out.splice(from,1));
  return out;
}
// 可直接貼上字幕時間，也可以輸入經過的秒數。只接受毫秒精度，超出影片時長時不自動跳到片尾。
export function position(input){
  const text=String(input??'').trim().normalize('NFKC').replace(',','.');
  const match=/^(?:(?:(\d{1,4}):)?(\d{1,2}):)?(\d{1,6})(?:\.(\d{1,3}))?$/.exec(text);
  if(!match||match[2]!=null&&(+match[2]>59||+match[3]>59||match[3].length!==2))return NaN;
  return Number(match[1]||0)*3600+Number(match[2]||0)*60+Number(match[3])+Number((match[4]||'').padEnd(3,'0'))/1000;
}
export function samples(duration,count,start=0,stop=duration){
  if(!Number.isFinite(duration)||duration<=0||duration>3600*24*7)throw Error('讀不到影片長度，請改附截圖或字幕。');
  if(!Number.isInteger(count)||count<1||count>6)throw Error('每次可擷取一到六張。');
  if(!Number.isFinite(start)||!Number.isFinite(stop)||start<0||start>=stop||stop>duration)
    throw Error('請確認起訖時間在影片內，且結束晚於開始。');
  return Array.from({length:count},(_,i)=>start+(stop-start)*(i+.5)/count);
}
export function captionAt(cues,t){
  return cues[activeCue(cues,t)]?.text.trim()||'';
}
// 列印或抄寫的逐頁文字與 AI 辨識可能是同一份清單。整理時分開挑選，不把圖號和時間當成金額。
export function listSource(pages,answer,part){
  if(part==='answer')return selected(pages).length?answer.trim():'';
  return selected(pages).filter(p=>!p.recorded).map(p=>p.text.trim()).filter(Boolean).join('\n');
}
export const shortList=text=>!!text&&text.length<=2000&&text.split('\n',33).length<=32;

export function asText(pages){
  return pages.map((p,i)=>'['+(i+1)+'] '+labelOf(p,pages)+(p.text.trim()?'\n'+p.text.trim():'')).join('\n\n');
}
export function sheetText(pages,answer=''){
  const active=selected(pages);
  if(!active.some(p=>p.text.trim())&&!answer.trim())return '';
  return [asText(active),answer.trim()].filter(Boolean).join('\n\n');
}
export function visionRequest(pages,task,question=''){
  if(!pages.length||pages.length>VISION_LIMIT)throw Error('一次可辨識一到六張，請調整勾選。');
  const actions={
    ocr:'逐張轉錄印刷與手寫文字。保留換行和段落，不清楚的地方標示「無法辨識」。',
    explain:'逐張說明可見內容、關鍵細節與可確認的文字，最後整理重點。',
    compare:'比較勾選畫面的共同點與差異，列出對應的圖號及可見證據。',
    timeline:'依提供的時間標記整理畫面與章節重點。未提供的畫面和聲音請註明無法確認。',
    question:'只依這些圖片回答問題，列出對應圖號。'
  };
  if(!Object.hasOwn(actions,task))throw Error('請選擇辨識方式。');
  if(task==='compare'&&pages.length<2)throw Error('請至少勾選兩張來比較。');
  if(task==='question'&&!question.trim())throw Error('請寫下想問的問題。');
  const list=pages.map((p,i)=>'['+(i+1)+']'+(Number.isFinite(p.time)?' '+labelOf(p,pages):''));
  // 不帶入原始檔名、影片、裝置讀字、貼上的字幕或本機筆記。
  return [actions[task],'依序標示圖號。'+list.join('、'),question.trim()].filter(Boolean).join('\n');
}
