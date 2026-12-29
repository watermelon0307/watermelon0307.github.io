import {fold} from '../../text/hans.mjs';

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
// 顯示給使用者的用途與可搜尋的別稱。搜尋只比對工具及自訂資料夾，不讀交易或卡片內容。
const uses={
  add:['手動記下收入或支出','快速記帳 補記 補登'],
  scan:['拍照讀取收據、發票與付款截圖','拍照記帳 OCR 圖片辨識'],
  bank:['設計卡面，匯入照片後看 3D 預覽','我的銀行卡 卡疊 堆疊卡片 疊放 銀行卡列表 照片卡面 自訂卡面 立體卡面 3D卡片 3D卡面 導入照片 自定義卡面 珠光 儲蓄卡 尾號'],
  move:['記錄帳戶間的轉帳與手續費','轉入 轉出 轉款'],
  bills:['查看待繳的房租、水電與到期日','生活繳費 待支付款項'],
  funds:['設定儲蓄目標，記錄存入與取出','起司存錢罐 儲蓄罐 存錢計畫'],
  subs:['整理訂閱、試用與續費日期','取消訂閱 自動扣款'],
  review:['核對草稿，再決定是否入帳','待確認帳單 待審核'],
  import:['預覽微信、支付寶與銀行帳單','導入帳單 讀取檔案 CSV Excel XLSX PDF JSON 銀行流水'],
  match:['比對銀行流水與已記錄的交易','餘額差異 核帳'],
  voice:['說出消費內容，確認後入帳','聽寫 語音輸入'],
  batch:['一次整理多筆收支','批次記帳'],
  presets:['重複使用常記的收支','交易模板 常用交易'],
  journal:['按日期翻閱消費手帳與照片','消費日曆 消費日記 日誌'],
  invoices:['整理電子發票和收據','購買憑證'],
  fixed:['設定週期性收入與固定支出','週期記帳 定期帳單'],
  income:['整理薪資、兼職與零用錢','薪水 工資'],
  credit:['核對既有卡片的帳期和還款日','未出帳 待還款'],
  plan:['查看剩餘期數和付款日期','分期付款'],
  room:['在 3D 場景查看小金庫','立體 起司貓'],
  orders:['追蹤付款、收貨和售後進度','購物管家 網購 物流'],
  coupons:['記下折扣與有效期限','折價券'],
  wish:['先收藏想買的物品','心願單 購物清單'],
  refund:['追蹤申請中與已退回的款項','退款進度 退貨 售後'],
  warranty:['核對購買日期與保固期限','保修'],
  prices:['比較物品的歷史購買價格','比價 歷史價格'],
  items:['把已購物品放進 3D 收藏櫃','我的物品 物品庫'],
  giftcard:['管理禮品卡與交通卡餘額','儲值卡 悠遊卡 Suica'],
  books:['切換帳本，整理成員分攤與代墊','我的帳本 多帳本 共同帳本 多人分帳 共享帳本 結算'],
  claims:['追蹤待報銷和已收款的支出','報銷申請'],
  dues:['登記借入、借出和還款紀錄','應收款 應付款'],
  accounts:['核對現金、銀行和電子錢包餘額','資產管理 我的帳戶 資產總覽 餘額校正'],
  calculator:['試算加減乘除','計算器'],
  exchange:['依匯率換算不同幣別','外幣 貨幣換算'],
  discount:['試算打折後的價格','折後價'],
  unit:['比較不同容量或數量的單價','比價 每件價格'],
  work:['用時薪和工作時數估算收入','小時工資'],
  closing:['逐項檢查當月帳目','月結 月末核對'],
  budget:['分配分類額度與信封預算','分類預算 剩餘預算 預算結轉'],
  forecast:['預估未來收支與餘額','30天 現金流預估'],
  costs:['查看專案收支與損益試算','項目成本 API Token 伺服器'],
  desk:['用一句話向芝芝查帳','AI財務工作台 自然語言查詢 重複記帳'],
  library:['選擇統計區間與報表','週報 月報 年報 自訂報表'],
  export:['將交易明細匯出為檔案','導出帳單 CSV Excel XLSX PDF JSON'],
  map:['按地點回顧消費','位置'],
  rules:['試跑記帳規則，查看建議','條件'],
  safe:['打開受保護的私人資料','保險箱'],
  security:['管理錢包鎖、備份與還原','密碼 隱私 上鎖 加密 WebDAV JSON 恢復備份'],
  audit:['回看新增、修改與刪除紀錄','變更紀錄 日誌'],
  widgets:['將常看的資訊加入芝芝今日','桌面小工具 Widget'],
  recycle:['找回誤刪的帳單','垃圾桶 恢復 還原交易'],
  genesis:['到 Genesis 建立自己的工具','自訂應用'],
  me:['更換主題，檢查離線更新','外觀 起司風 配色 設定 獨立錢包']
};
export const tools=rows.flatMap(([group,items])=>items.map(([id,name,icon,route,short])=>({
  id,name,icon,route:route||[id],short:short||name,group,hint:uses[id]?.[0]||''
})));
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
// 「AA 分帳」和「ＡＡ分账」要對到同一個工具。詞之間可跨欄位，例如「東京 卡面」。
const normalize=value=>fold(value).replaceAll('账','帐');
const compact=value=>normalize(value).replace(/\s+/g,'');
// 首頁只需要捷徑。首次搜尋時才整理索引，資料夾可隨時改名，另外比對。
const index=new Map();
export function matchingIds(layout,words=''){
  const query=normalize(words).trim();
  if(!query)return layout.order;
  const terms=query.split(/\s+/);
  return layout.order.filter(id=>{
    if(!index.has(id)){
      const t=toolById.get(id);
      index.set(id,[t.name,t.short,t.group,t.hint,...(uses[id]?.[1]||'').split(' ')].map(compact));
    }
    const folder=compact(layout.folders[id]);
    return terms.every(term=>folder.includes(term)||index.get(id).some(value=>value.includes(term)));
  });
}
export function groupsOf(layout,words=''){
  const visible=new Map();
  for(const id of matchingIds(layout,words)){
    const tool=toolById.get(id);
    if(layout.hidden.includes(id))continue;
    const folder=layout.folders[id];
    const name=folder||tool.group,key=(folder?'folder:':'group:')+name;
    if(!visible.has(key))visible.set(key,{name,key,folder:!!folder,items:[]});
    visible.get(key).items.push(tool);
  }
  return [...visible.values()];
}
