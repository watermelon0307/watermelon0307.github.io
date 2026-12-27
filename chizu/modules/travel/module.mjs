import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const str={type:'string'},date={type:'string',description:'YYYY-MM-DD'},tz={type:'string',description:'IANA 時區名稱，例如 Asia/Tokyo'};
const ref={type:'string',description:'由 list_trips 找到的旅程 id'};
function tool(name,title,perm,desc,properties,required=[],match){
  const call=fn=>async(args,ctx)=>(await import('./tools.mjs'))[fn](name,args,ctx);
  return {name,title,perm,desc,area:'plan',icon:'suitcase-rolling',match,
    params:{type:'object',properties,required},run:call('run'),...(perm!=='read'&&{preview:call('preview')})};
}
export default defineModule({
  id:'travel',name:'旅行',en:'Travel',icon:'suitcase-rolling',tint:'sea',group:'life',area:'plan',order:9,
  base:import.meta.url,desc:'行程、行李、票券、花費',keywords:'旅遊 行李 出國 旅費 路線 行程規劃 旅遊帳本 旅行帳本',
  kinds:[
    {kind:'trip',name:'旅程',icon:'suitcase-rolling',color:'sea',area:'plan',route:o=>'#/travel/'+o.id,
      body:o=>[o.destination,o.note,...o.stops.map(x=>x.title)].filter(Boolean).join(' '),when:o=>o.from,
      defaults:{destination:'',note:'',stops:[],pack:[],timezone:'Asia/Taipei'}},
    {kind:'voucher',name:'旅行票券',icon:'ticket',color:'sea',area:'plan',private:true,ai:false,noSearch:true,linkable:false,
      route:o=>'#/travel/'+o.tripId+'?tab=files',defaults:{tripId:null,blobId:null}}
  ],
  tools:[
    tool('list_trips','查看旅程','read','查詢旅程名稱、目的地與起訖日期。',{query:str},[],s=>/^(查看|打開|列出)(我的)?旅程$/.test(s)?{args:{},score:.98}:null),
    tool('trip_itinerary','查看旅行行程','read','查看這趟旅程指定日期或全程的安排，含當地時間與重疊提醒。',{id:ref,date},['id']),
    tool('trip_packing','查看行李清單','read','列出旅程行李以及收拾進度。',{id:ref,pending:{type:'boolean'}},['id']),
    tool('create_trip','規劃旅行','create','建立旅程，日期要先向使用者確認，包含出發與回程日。',{title:str,from:date,to:date,destination:str,timezone:tz},['title','from','to']),
    tool('add_trip_stop','新增旅行行程','update','新增一段安排，不直接寫入日程。時間使用當地 HH:mm 格式。',{id:ref,title:str,date,start:str,end:str,endDate:date,location:str,type:str,timezone:tz,endZone:tz},['id','title','date','start','end']),
    tool('add_trip_packing','加入行李清單','update','把指定物品列為待收拾。物品用頓號分隔，數量用 × 指定。',{id:ref,items:str,group:str},['id','items']),
    tool('pack_trip_item','更新行李進度','update','只有使用者明確確認時才標記已收拾。',{id:ref,title:str,done:{type:'boolean'}},['id','title','done'])
  ],
  widgets:[{id:'travel.next',title:'接下來的旅行',icon:'suitcase-rolling',desc:'出發倒數與行李進度',sizes:['s','m','l'],load:()=>import('./widget.mjs').then(x=>x.default)}],
  commands:[{id:'travel.new',title:'新增旅程',keywords:'旅行 旅程 行程',icon:'plane',run:()=>go('#/travel?new=1')}]
});
