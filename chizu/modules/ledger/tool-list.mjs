// 入口、捷徑和工具箱共用一份清單。只儲存穩定的識別碼，更新版本時保留排序。
const rows=[
  ['記帳與核對',[
    ['add','記一筆','plus'],['scan','掃描記帳','scan',null,'掃描'],['bank','銀行卡包','credit-card',null,'銀行卡'],
    ['move','轉帳','arrow-right-left'],['bills','待繳帳單','calendar-clock'],['funds','存錢罐','piggy-bank'],
    ['subs','訂閱管家','repeat',['fixed',{t:'sub'}],'訂閱'],['review','待確認','inbox'],
    ['import','匯入中心','upload'],['match','銀行對帳','check-circle'],['voice','語音記帳','mic'],['batch','批量記帳','list-checks'],
    ['presets','交易範本','copy'],
    ['journal','財務日曆','calendar-days'],['invoices','發票管理','receipt'],['fixed','固定收支','repeat'],
    ['income','收入管理','hand-coins'],['credit','信用卡帳單','wallet-cards',null,'卡片帳單'],['plan','分期紀錄','calendar-range',['fixed',{t:'plan'}]]
  ]],
  ['生活與資產',[
    ['room','起司銀行','cube'],
    ['orders','訂單管理','shopping-bag'],['coupons','優惠券','ticket',['orders',{t:'coupon'}]],
    ['wish','願望清單','heart',['items',{t:'wish'}]],['refund','退款追蹤','arrow-counter-clockwise',['items',{t:'refund'}]],
    ['warranty','保固管理','shield-check',['items',{t:'warranty'}]],['prices','價格紀錄','tags',['items',{t:'price'}]],
    ['items','物品管理','boxes'],['giftcard','禮品卡','gift'],['books','AA 分帳','users'],
    ['claims','報銷中心','file-check',['dues',{t:'claims'}]],['dues','借還款','hand-coins'],['accounts','全部帳戶','wallet']
  ]],
  ['實用計算',[
    ['calculator','計算機','calculator'],['exchange','匯率換算','globe'],['discount','折扣計算','tag'],
    ['unit','單價比較','scale'],['work','工時計算','clock']
  ]],
  ['分析與規劃',[
    ['closing','月度核對','calendar-check'],['budget','預算管理','wallet'],['forecast','未來現金流','chart-line',null,'現金流'],
    ['costs','專案成本','chart-column'],['desk','AI 財務助手','sparkles',null,'AI 助手'],
    ['library','報表庫','chart-pie'],['export','報表匯出','download'],['map','消費地圖','map']
  ]],
  ['個人設定',[
    ['rules','財務自動化','workflow',null,'自動化'],['safe','隱私空間','file-lock'],['security','資料與安全','shield-check'],['audit','操作歷史','history'],
    ['widgets','錢包小組件','layout-grid',null,'小組件'],['recycle','回收站','trash'],
    ['genesis','自訂工具','wand-sparkles'],['me','我的錢包','settings']
  ]]
];
export const tools=rows.flatMap(([group,items])=>items.map(([id,name,icon,route,short])=>({id,name,icon,route:route||[id],short:short||name,group})));
export const toolById=new Map(tools.map(t=>[t.id,t]));
export const maxPins=7;
export const defaultPins=tools.slice(0,maxPins).map(t=>t.id);
const valid=keys=>[...new Set(Array.isArray(keys)?keys:[])].filter(k=>toolById.has(k));

export function arrange(config){
  const order=valid(config?.order),hidden=valid(config?.hidden);
  const pins=valid(config?.pins??defaultPins).filter(k=>!hidden.includes(k)).slice(0,maxPins);
  const folders={};
  for(const {id} of tools){
    if(!order.includes(id))order.push(id);
    const name=config?.folders?.[id];
    if(typeof name==='string'&&name.trim())folders[id]=name.trim().slice(0,16);
  }
  return {order,pins,hidden,folders};
}
export function groupsOf(layout,words=''){
  const visible=new Map(),q=words.trim().toLowerCase();
  for(const id of layout.order){
    const tool=toolById.get(id);
    if(layout.hidden.includes(id))continue;
    const folder=layout.folders[id];
    if(q&&![tool.name,tool.short,tool.group,folder].some(x=>x?.toLowerCase().includes(q)))continue;
    const name=folder||tool.group,key=(folder?'folder:':'group:')+name;
    if(!visible.has(key))visible.set(key,{name,key,folder:!!folder,items:[]});
    visible.get(key).items.push(tool);
  }
  return [...visible.values()];
}
