import { defineModule } from '../../core/registry.mjs';

const str={type:'string'},num={type:'number'},ref={type:'string',description:'透過 find_belongings 取得的物品 id'};
export function tool(name,title,perm,desc,properties,required=[],icon='package'){
  const call=op=>async(args,ctx)=>(await import('./tools.mjs'))[op](name,args,ctx);
  return {name,title,perm,desc,icon,area:'money',params:{type:'object',properties,required},
    run:call('run'),...(perm!=='read'&&{preview:call('preview')})};
}
export default defineModule({
  id:'things',name:'收納盒',en:'Things',icon:'package',tint:'cocoa',group:'life',order:5,base:import.meta.url,
  area:'money',desc:'東西放哪裡、保固到什麼時候',keywords:'收納 物品 保固 位置 庫存 包裹 願望清單 比價 收藏櫃 生活文件',
  kinds:[{kind:'lifefile',name:'生活文件',area:'know',icon:'file',color:'cocoa',private:true,ai:false,noSearch:true,linkable:false,route:()=>'#/things?tab=docs'}],
  tools:[
    tool('find_belongings','查找物品','read','依名稱、收納位置、類別或標籤搜尋已登記的物品，包含購買日期。',{query:str,group:str}),
    tool('stock_levels','查看家庭庫存','read','列出已開啟庫存管理的用品與補貨門檻。',{query:str,lowOnly:{type:'boolean'}}),
    tool('warranty_dates','查詢保固與退貨期','read','查看使用中的物品保固期限與可退貨日期。',{query:str}),
    tool('parcel_status','查看包裹','read','根據使用者登記的包裹狀態和預計到貨日查詢，不提供即時物流查詢。',{query:str,active:{type:'boolean'}}),
    tool('wish_list','查看願望清單','read','查詢待購物品與先前登記的報價。',{query:str}),
    tool('item_price_history','物品購買歷史','read','依物品名稱查詢歷史購價、單價和規格。',{query:str},['query']),
    tool('item_use_history','查詢物品使用紀錄','read','查看單件物品日期與每次使用的平均成本。',{id:ref},['id']),
    tool('set_storage_spot','改變收納位置','update','設定物品在家中的位置，不改價格或交易。',{id:ref,spot:str},['id','spot']),
    tool('adjust_inventory','取用或補貨','update','調整家用品庫存。取用為負數、補貨為正數，不產生交易。',{id:ref,change:num,note:str},['id','change']),
    tool('add_wish','加入願望清單','create','建立想買的物品。price 為選填的目標價格，使用錢包主要幣別。',{title:str,price:num,shop:str,note:str},['title'])
  ],
  widgets:[{id:'things.low',title:'補貨與包裹',desc:'日用品庫存與待取件提醒',icon:'package',sizes:['s','m','l'],load:()=>import('./widget.mjs').then(m=>m.default)}]
});
