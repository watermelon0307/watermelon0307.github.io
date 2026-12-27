// 讓同一頁的月份、日均可用、待繳日與小組件一起換日。只在頁面可見時設一個計時器。
import {signal} from '../../core/lib.mjs';
import {today,ymd} from '../../core/time.mjs';

const displayedDay=signal(today());
let unwatch;

export function currentDay(){
  // 日界觸發畫面更新。實際查詢仍讀取裝置此刻的日期，含剛從休眠返回的第一幀。
  displayedDay.value;
  return today();
}

export function watchDay(onChange){
  unwatch?.();
  let timer;
  const refresh=()=>{
    clearTimeout(timer);
    if(document.hidden)return;
    const now=new Date(),day=ymd(now),next=new Date(now);
    // 以當地曆日找下一個午夜，夏令時間的這一天可能不是二十四小時。
    next.setHours(24,0,0,20);
    // 時區或系統時鐘在前景被調整時也會再核對。日期沒變就不重畫。
    timer=setTimeout(refresh,Math.max(50,Math.min(60000,next-now)));
    if(day!==displayedDay.peek()){
      displayedDay.value=day;
      onChange?.();
    }
  };
  const events=[[document,'visibilitychange'],[window,'pageshow'],[window,'focus']];
  for(const [target,name] of events)target.addEventListener(name,refresh);
  refresh();
  unwatch=()=>{
    clearTimeout(timer);
    for(const [target,name] of events)target.removeEventListener(name,refresh);
  };
  return unwatch;
}
