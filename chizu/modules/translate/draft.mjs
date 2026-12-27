// 原文只在兩個頁面之間交接一次。切換未完成時清空，不放進網址、持久設定或歷史訊息。
let sent=null;
export function openText(pane,text,title){
  const item={text,title,at:Date.now()};
  sent=item;
  setTimeout(()=>{if(sent===item)sent=null;},30000);
  pane.go('#/translate?draft=1');
}
export function receive(){
  const item=sent;
  sent=null;
  return item&&Date.now()-item.at<30000?item:null;
}
