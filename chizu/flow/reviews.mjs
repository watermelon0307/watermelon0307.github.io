// 提醒條件只定義在資料表中。範本詳情、權限確認、節點編輯和實際檢查共同使用這些條件。
import {templateOf} from '../modules/ledger/report-catalog.mjs';
import {addDays} from '../core/time.mjs';

const upcoming=(d,t,n)=>!!d&&d>=t&&d<=addDays(t,n);
const until=(d,t,n=0)=>!!d&&d<=addDays(t,n);
const within=(column,days)=>({values},t)=>upcoming(values[column],t,days);
const negative=column=>({values})=>values[column]!=null&&values[column]<0;
const wallet=[
  ['risk','預算警戒檢查','有分類達到自訂門檻時才提醒。','d20:30'],
  ['envelopes','信封透支檢查','核對已超過分配額度的信封。','w5 17:30',negative(2)],
  ['reserve','必要費用預留不足','扣除固定與必要費用後，可用預算為負才提醒。','w1 08:00',negative(3)],
  ['forecast','月底額度預警','依照帳本預估，月底可能超支時提醒。','w4 19:00',negative(3)],
  ['target_dates','近期儲蓄目標','查看 30 天內到期且還有差額的目標。','w1 17:00',(l,t)=>within(0,30)(l,t)&&l.values[1]>0],
  ['saving_log','每月存取核對','上個月有存入或提領才提醒對帳。','m1 19:00',null,'last'],
  ['due','固定交易待確認','有固定收支到期時提示本人確認，不自動入帳。','d09:00'],
  ['trials','免費試用到期','提前三天查看尚未結束的試用。','d08:30',within(0,3)],
  ['inactive','閒置服務整理','依最後使用紀錄檢查久未使用的訂閱。','m1 11:00'],
  ['overlap','同名服務核對','有名稱相同的有效訂閱時才提醒。','w5 18:00'],
  ['sub_prices','最近調價的訂閱','檢查過去一週內最後一次調價的服務。','w7 19:30',({values:[d]},t)=>d&&d>=addDays(t,-6)&&d<=t],
  ['family','共享訂閱分攤','有設定家庭成員分攤時，月初核對個人份額。','m1 10:00'],
  ['installments','分期餘款檢查','每月確認還沒繳完的分期項目。','m2 09:00',({values})=>values[2]>0],
  ['debts','借還款期限','檢查已有還款日期、逾期或七日內到期的餘款。','w1 09:30',({values},t)=>until(values[1],t,7)&&values[2]>0],
  ['points','點數到期前提醒','只檢查仍有點數且 14 天內到期的帳戶。','w6 11:00',(l,t)=>within(0,14)(l,t)&&l.values[1]>0],
  ['warranty','保固將到期','保固還有 30 天以內時，開啟物品清單核對。','w6 14:00',within(0,30)],
  ['returns','退貨期限提醒','檢查三天內即將截止的退貨期限。','d18:30',within(0,3)],
  ['pending','退款追蹤','待退款物品有排定核對日且已到期時提醒。','d14:00',({values},t)=>until(values[1],t)],
  ['wishes','願望清單回顧','重新考慮日期到了，再回到願望清單。','w6 15:30',({values},t)=>until(values[0],t)],
  ['duplicates','每週查重','近七天有相似交易時提醒核對，保留全部原始記錄。','w7 20:00',null,'sevenDays'],
  ['missing','今日缺少憑證','找出今天還沒附上收據或發票號碼的支出。','d21:00',null,'today'],
  ['claims','未收報銷整理','每週檢查仍有餘款的報銷紀錄。','w5 15:00',({values})=>values[3]>0,'all'],
  ['uncategorized','待整理分類','檢查近七天未指定或歸到其他的交易。','w7 16:00',null,'sevenDays'],
  ['unusual','異常金額核對','本月支出足夠比較時，檢查超過中位數三倍的交易。','w5 20:30',null,'month'],
  ['forex','外幣缺少匯率','核對近 30 天尚無法換算的交易幣別。','w3 17:00',({values})=>values[1]>0,'thirtyDays'],
  ['projects','專案收支差額','上月專案支出高於實收時查看成本構成。','m2 15:00',negative(2),'last'],
  ['tokens','快取用量核對','上月有記錄快取 Token 時核對輸入與輸出。','m1 14:30',({values})=>values[2]>0,'last'],
  ['coins','虹幣成本對帳','核對上月記有虹幣用量的服務成本。','m1 15:00',({values})=>values[0]>0,'last']
].map(([id,title,desc,at,check,period])=>{
  const report=templateOf(id);
  const open='#/ledger/library?template='+id+(period?'&period='+period:'');
  return {id:'money-'+id,title,desc,at,open,check,period,report,icon:report.icon,area:'ledger',group:'money'};
});

function topic(area,group,icon,rows){
  return rows.map(([id,title,desc,at,check])=>({id:area+'-'+id,area,group,icon,open:'#/'+area,title,desc,at,check}));
}
const garden=topic('garden','homecare','sprout',[
  ['soil','盆土檢查','照護間隔到期時查看介質，不直接建議加水。','d08:30',x=>x.ready],
  ['sensor','土壤讀值偏低','依個別設定的門檻提示檢查最新感測值。','d08:00',x=>x.low],
  ['new','新植物建檔','入手七天內的植物缺少位置或品種時提醒。','w7 14:00',({p},t)=>p.since>=addDays(t,-6)&&p.since<=t&&(!p.species||!p.location)],
  ['photo','補一張成長照','最近 30 天沒留下影像時提醒拍照。','m1 09:00',({logs},t)=>!logs.some(x=>x.cover&&x.date>=addDays(t,-29))],
  ['repot','換盆後觀察','七日內換盆且尚無後續觀察時提示。','w6 09:00',({logs},t)=>{
    const d=logs.find(x=>x.action==='repot')?.date;
    return d>=addDays(t,-6)&&!logs.some(x=>x.date>d&&x.action==='observe');
  }],
  ['weekly','花園週記','近七天有紀錄時回顧這週照護過的植物。','w7 15:00',({logs},t)=>logs.some(x=>x.date>=addDays(t,-6))],
  ['settings','未排檢查間隔','整理尚未設定下一次檢查的植株。','m2 09:00',x=>x.days==null],
  ['soil-note','積水觀察','最近三天最後一筆土壤觀察為積水時才提醒。','d17:00',({logs},t)=>logs.find(x=>x.date>=addDays(t,-2)&&x.soil&&x.soil!=='未檢查')?.soil==='積水']
]);
const trip=topic('travel','journey','luggage',[
  ['packing','出發前檢查行李','查看三天內出發、行李還沒打包完的旅程。','d19:30',(x,t)=>upcoming(x.from,t,3)&&x.pack.some(y=>!y.done)],
  ['empty','旅行行李清單','七日內出發又沒建行李清單時提醒。','d18:30',(x,t)=>upcoming(x.from,t,7)&&!x.pack.length],
  ['plan','空白旅行補行程','兩週內出發，未填行程才提醒。','w6 10:30',(x,t)=>upcoming(x.from,t,14)&&!x.stops.length],
  ['clash','旅程時間衝突','按跨時區的實際時間檢查重疊行程。','w5 17:00',(x,t)=>x.to>=t&&x.clash],
  ['missing','旅途地點待確認','七天內的行程中還沒填地點時提醒。','w7 20:00',(x,t)=>x.stops.some(s=>upcoming(s.date,t,7)&&!s.location)],
  ['zone','跨區交通核對','出發和抵達時區不同時，前一天提醒核對時差。','d16:30',(x,t)=>x.stops.some(s=>s.date===addDays(t,1)&&s.timezone!==s.endZone)],
  ['night','跨日行程提醒','整理明天出發且跨日抵達的安排。','d18:00',(x,t)=>x.stops.some(s=>s.date===addDays(t,1)&&s.endDate>s.date)],
  ['recall','旅後回顧','只在過去七日有結束的旅程時提醒回顧。','w7 18:00',(x,t)=>x.to>=addDays(t,-6)&&x.to<=t]
]);
const things=topic('things','homecare','package',[
  ['stock','日用品低於補貨門檻','檢查已填庫存和補貨設定的日用品。','w5 16:30',x=>x.rack?.group==='日用品'&&x.low],
  ['empty','庫存歸零','有登記存量且剛好用完時才提示。','w6 10:00',x=>x.rack?.stock===0],
  ['expire','生活用品效期','檢查 14 日內到期且沒有用完的用品。','w7 16:30',(x,t)=>x.rack?.stock!==0&&upcoming(x.rack?.expires,t,14)],
  ['pickup','包裹待取件','門市包裹狀態為待取件時查看。','d17:30',x=>x.shipment?.state==='待取件'],
  ['delay','配送超過預計日期','仍在配送中而且已過預計日期時提醒。','d19:30',(x,t)=>x.shipment?.state==='配送中'&&!!x.shipment.eta&&x.shipment.eta<t],
  ['spot','整理物品收納位置','已建物品檔案但尚未填寫收納位置。','m3 14:00',x=>!x.rack?.spot],
]);
const clothes=topic('wardrobe','homecare','shirt',[
  ['laundry','待洗衣物清單','只在有待洗衣物時提醒。','w6 09:00',x=>x.rack?.wash==='待洗'],
  ['service','送洗回收確認','整理仍標記送洗中的衣物。','w5 17:00',x=>x.rack?.wash==='送洗中'],
  ['instructions','補上衣物洗護說明','可穿衣物缺少洗護備註時提醒核對洗標。','m1 16:30',x=>x.rack?.wash==='可穿'&&!x.rack.care],
]);
const tasks=topic('tasks','work','list-checks',[
  ['first','今日優先事項','今天截止且標記優先或重要的待辦。','d08:30',(x,t)=>x.due===t&&['critical','high'].includes(x.priority)],
  ['long','長任務預留時間','三天內到期、估計至少兩小時而未排時段時提醒。','d17:00',(x,t)=>upcoming(x.due,t,3)&&!x.plannedAt&&x.estimate>=120],
  ['undated','待安排的專案工作','整理未填日期與開始時間的專案待辦。','w1 09:00',x=>!!x.projectId&&!x.due&&!x.start&&!x.plannedAt],
  ['quick','十分鐘小任務','未完成的獨立待辦，預計十分鐘內可以做完。','w3 16:30',x=>!x.parentId&&x.estimate>0&&x.estimate<=10],
  ['steps','明日到期子項檢查','明天截止且還有清單項目沒勾選。','d19:30',(x,t)=>x.due===addDays(t,1)&&x.checklist?.some(v=>!v.completed)],
  ['progress','進行中工作檢視','只看已開始但未設定期限的任務。','w4 15:30',x=>x.status==='doing'&&!x.due],
  ['spent','已超過預估工時','回顧實際投入比預估更久的任務。','w5 16:30',x=>x.estimate>0&&x.spentMinutes>x.estimate],
  ['recurring','下週期重複待辦','檢查七日內到期的重複項目。','w7 18:30',(x,t)=>!!x.repeat&&upcoming(x.due,t,7)],
  ['clock','今日限時待辦','今天有指定截止時刻而沒有提醒時提示。','d07:30',(x,t)=>x.due===t&&!!x.dueTime&&!x.reminders?.length]
]);
export const reviews=[...wallet,...garden,...trip,...things,...clothes,...tasks];
export const reviewOf=id=>reviews.find(x=>x.id===id);
export function countMatches(item,lines,today){
  return item.check?lines.filter(x=>item.check(x,today)).length:lines.length;
}
