// 系統朗讀不一定提供音素。用最近一次字詞邊界校時，事件之間才依語速估計。
// 只在對話視窗的記憶體內運作，不錄製裝置輸出或麥克風聲音。
const closed={open:0,width:0};
const point=(text,n)=>String.fromCodePoint(text.codePointAt(n));
function unit(c){
  if(/[。！？?,.，、：；…!;:\s]/u.test(c))return [0,0,180];
  if(/[bpPmM兒]/.test(c))return [.13,.26,70];
  if(/[aA啊阿八他大啦嗎吧哪]/.test(c))return [.97,.76,178];
  if(/[oOuUwW哦我喔不多有圖五書屋過用需入]/.test(c))return [.64,.12,160];
  if(/[iIeEyY一你是的芝七起喜意些日請]/.test(c))return [.41,1,129];
  if(/[a-z]/i.test(c))return [.44,.46,69];
  if(c.codePointAt(0)>0xffff)return [0,0,150];
  return [.68,.66,160];
}
export function lips(cue,ms){
  if(!cue||!['word','start','resume'].includes(cue.type)||!cue.text)return closed;
  let i=cue.index,dt=(ms-cue.at)*Math.min(3,Math.max(.3,cue.rate||1));
  if(!Number.isFinite(dt)||dt<0||!Number.isInteger(i)||i<0)return closed;
  if(/[\udc00-\udfff]/.test(cue.text[i]||''))i++;
  while(i<cue.text.length){
    const c=point(cue.text,i),[open,width,duration]=unit(c);
    if(dt<duration){
      const t=dt/duration,curve=Math.sin(Math.PI*t);
      return {open:open*(.24+.76*curve),width:width*(.47+.53*curve)};
    }
    dt-=duration;i+=c.length;
  }
  return closed;
}
