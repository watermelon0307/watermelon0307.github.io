import {templates} from './report-catalog.mjs';

// 每個報表都是一張能獨立加入首頁的小工具。登錄處只提供名稱和載入方法，實際顯示時才計算。
export const tileModes=[
  ['mint','薄荷'],['paper','奶油'],['clear','透明'],['mono','極簡文字'],['pixel','像素'],['avatar','3D 芝芝'],['privacy','隱藏內容']
].map(([v,label])=>({v,label}));
const cards=[
  ['quick','快速記帳','直接開啟支出、收入或轉帳表單','plus'],
  ['cal','消費月曆','逐日支出熱度與當日交易','calendar'],
  ['net','本月結餘','用本期收入減掉支出，含已入帳退款','wallet'],
  ['worth','資產與負債','總資產、負債和淨值','landmark'],
  ['pace','每日可用預算','把本期剩餘預算平均分到含今天的剩餘天數','gauge'],
  ['compare','本週比上週','本週已過天數和上週相同天數的支出','chart-column'],
  ['tomorrow','明天的扣款','明日應付的固定支出，可查閱詳情','repeat'],
  ['anniversary','那年今天','往年同月同日的消費手帳','notebook-pen']
];
const extended=[
  ...cards.map(([key,title,desc,icon])=>({key,title,desc,icon,family:'quick',section:'生活與快捷'})),
  ...templates.map(t=>({key:'report.'+t.id,report:t.id,title:t.title,desc:t.hint,icon:t.icon,family:t.family,section:t.group}))
];
export function tile({id,title,desc,icon,sizes=['s','m','l'],...rest}){
  return {id:'ledger.'+id,title,desc,icon,sizes,...rest,load:()=>import('./widget-card.mjs').then(m=>m.tileComponent(id))};
}
export const moneyTiles=extended.map(({key,...spec})=>tile({id:key,...spec,
  drawer:spec.report?'錢包報表 · '+spec.section:null,...(key==='cal'?{full:true,sizes:['m','l']}:{})}));
