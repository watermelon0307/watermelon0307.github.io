import { defineModule } from '../../core/registry.mjs';
import { tool } from '../things/module.mjs';
import { wash } from '../things/model.mjs';

const str={type:'string'};
export default defineModule({
  id:'wardrobe',name:'衣櫃',en:'Wardrobe',icon:'coat-hanger',tint:'taro',group:'life',order:4,base:import.meta.url,
  area:'money',desc:'衣服、穿搭、洗滌與季節',keywords:'衣服 穿搭 衣物 季節 洗滌',
  kinds:[{kind:'outfit',name:'穿搭',icon:'coat-hanger',color:'taro',area:'money',private:true,noSearch:true,linkable:false,
    defaults:{items:[],worn:[],season:'四季'},route:()=>'#/wardrobe?tab=outfits'}],
  tools:[
    tool('wardrobe_list','找衣物','read','依名稱、顏色、服飾分類或季節查詢衣櫃。',{query:str,season:str,ready:{type:'boolean'}},[],'shirt'),
    tool('outfit_list','查看收藏穿搭','read','查看已儲存的穿搭組合及預定日期。',{query:str},[],'coat-hanger'),
    tool('set_laundry','更新洗滌狀態','update','更新指定衣物的洗滌狀態。',{id:str,wash:{type:'string',enum:wash}},['id','wash'],'shirt'),
    tool('log_outfit','記錄今日穿搭','update','只在使用者明確表示今天已穿了某套穿搭後，記入衣物使用紀錄。',{id:str},['id'],'coat-hanger')
  ]
});
