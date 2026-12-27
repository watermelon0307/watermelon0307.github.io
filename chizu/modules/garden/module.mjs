import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { actions,profiles } from './model.mjs';

const text={type:'string'}, day={type:'string',description:'日期 YYYY-MM-DD，不得在未來'};
const ref={type:'string',description:'透過 list_plants 取得的植物 id'};
const profile={title:text,species:text,location:text,type:{type:'string',enum:profiles.map(x=>x.id)},note:text,since:day,interval:{type:'integer',minimum:1,maximum:365}};
const number={type:'number'}, kinds=actions.map(x=>x.id);
function tool(name,title,perm,desc,properties,required=[],match){
  const call=fn=>async(args,ctx)=>(await import('./tools.mjs'))[fn](name,args,ctx);
  return {name,title,perm,desc,area:'know',icon:'plant',match,params:{type:'object',properties,required},
    run:call('run'),...(perm!=='read'&&{preview:call('preview')})};
}
export default defineModule({
  id:'garden',name:'花園',en:'Garden',icon:'plant',tint:'matcha',group:'life',area:'know',order:6,base:import.meta.url,
  desc:'植物照顧、澆水與生長紀錄',keywords:'植物 小花園 照護 盆栽 澆水 施肥 換盆 相冊 繁殖 植物辨識 NFC 3D',
  kinds:[
    {kind:'plant',name:'植物',icon:'plant',color:'matcha',area:'know',route:o=>'#/garden/'+o.id,body:o=>[o.species,o.location,o.note].filter(Boolean).join(' '),
      defaults:{species:'',type:'other',location:'',light:'尚未確認',parentId:null,interval:null,remind:false}},
    {kind:'plantlog',name:'照護紀錄',icon:'leaf',color:'matcha',area:'know',noSearch:true,linkable:false,
      route:o=>'#/garden/'+o.plantId,body:o=>o.note,when:o=>o.date,defaults:{plantId:null,date:null,note:''}}
  ],
  tools:[
    tool('list_plants','查詢花園','read','依名稱、品種或位置找植物，dueOnly 只列出需檢查盆土的植物，不表示需要澆水。',{query:text,dueOnly:{type:'boolean'}},[],s=>/^(?:查詢|查看|打開|列出)(?:我的)?花園$/.test(s)?{args:{},score:.99}:null),
    tool('get_plant_care','植物照護建議','read','依已登記的品種、位置與近況查看照護方向。',{id:ref},['id']),
    tool('plant_history','查詢照護紀錄','read','列出最近的澆水、施肥、換盆與成長觀察。',{id:ref,action:{type:'string',enum:kinds}},['id']),
    tool('garden_week','花園週報','read','整理這週各項照護次數與需檢查的盆栽。',{},[],s=>/^(?:幫我)?(?:看|整理)?花園週報$/.test(s)?{args:{},score:.99}:null),
    tool('add_plant','登記植物','create','將一盆植物加入花園，未提供的資料不要猜測。',{...profile,parentId:ref},['title']),
    tool('update_plant','修改植物檔案','update','只改動指定欄位，間隔是每幾天檢查土壤。',{id:ref,...profile},['id']),
    tool('record_plant_care','記下植物照護','create','只在已實際完成照護或觀察後記錄，不可將計畫寫成已澆水。',{id:ref,action:{type:'string',enum:kinds},date:day,note:text,moisture:number,humidity:number,temperature:number,height:number,pot:text,medium:text,feed:text},['id','action'])
  ],
  widgets:[{id:'garden.today',title:'花園照護',desc:'需要檢查的盆栽',icon:'plant',sizes:['s','m','l'],load:()=>import('./widget.mjs').then(x=>x.default)}],
  commands:[{id:'garden.new',title:'新增植物',keywords:'花園 盆栽',icon:'plant',run:()=>go('#/garden?new=1')}],
  onBoot(){addReminders('garden',async q=>(await import('./data.mjs')).reminders(q));}
});
