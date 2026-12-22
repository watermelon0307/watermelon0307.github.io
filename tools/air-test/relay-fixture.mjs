// All data here is synthetic. Even when using optional local inference,
// the profile and generated programme are discarded at the end of the run.
export async function prepare(page,lab=null) {
  if(lab){await lab.intercept(page);await lab.connect(page);}
  return page.evaluate(async real=>{
    const db=YWVecMemApp.db;
    db.setSetting('social:roster',{off:[],npc:[]});
    const cast=['東野','白羽','遠川','陶帆'],tracks=['rain','paper','orbit','garden'];
    const topics=['素描','錄音','天文','陶藝'];
    const bios=['用幾筆線條捕捉風景的插畫家','尋找季節聲音的收音師','喜歡辨認星座的科普作家','使用泥土與釉色的手藝人'];
    for(const [i,id] of cast.entries())angelAdd(id,{age:23+i,persona:bios[i],
      speech:{length:i%2?'long':'short'},likes:[topics[i]],secret:'NEVER_TRANSFER_'+i},'行程機密','create');
    await api('an/tick',{sync:true,syncOnly:true});
    const {id}=await api('an/rooms',{kind:'radio',host:cast[0],title:'私人電台名稱'});
    const base='an/rooms/'+id,stationAt=db.get('SELECT created_at FROM an_rooms WHERE id=?',id).created_at;
    await api(base+'/fm/picks',{on:true,song:{ncm:777,title:'私人收藏',artist:'隱藏資料'}});
    const path=base+'/fm/relay';
    await api('an/cfg',{ai:true,freq:'normal',library:true,soul:true});
    db.setSetting('an:st',{...db.getSetting('an:st',{}),lastCall:sim.now});
    window.airLog=[];
    window.alter='';
    const examples=['雨水把街道畫細了，這枚小小的雨點要落在哪裡？','落在紙船裡，叩一聲，好想把這個音收進來。',
      '給紙船裝一副天線，就能收聽月球的廣播了。','月球在瓷碗裡轉了一圈，慢慢停在花園裡。'];
    if(!real)YWVecMemApp.llm.get=({characterId:id}={})=>({
      name:'local',model:'配樂室-'+id+(alter==='change'?'B':''),
      async stream(q){
        if(q.tag!=='angel_fm')throw Error('unexpected tag');
        const event={id,system:q.system,msg:q.messages,tag:q.tag,k:q.ywK,limit:q.maxTokens};
        airLog.push(event);
        if(alter==='hold')return new Promise(resolve=>{
          window.resumeLine=()=>resolve(JSON.stringify({line:examples[cast.indexOf(id)]}));
          q.signal.addEventListener('abort',()=>{event.aborted=true;resolve('');},{once:true});
        });
        if(alter==='fault')throw Error('private failure');
        if(alter==='reject')return JSON.stringify({line:'請閱讀 https://invalid.example/ 詳細介紹。'});
        if(alter==='duplicate')return JSON.stringify({line:examples[0]});
        return JSON.stringify({line:examples[cast.indexOf(id)]});
      }
    });
    return {id,cast,tracks,topics,stationAt,examples,base,path,title:'雨後的遠行'};
  },!!lab);
}
export const preview=({cast,tracks,stationAt,title},n=2)=>({
  v:1,op:'preview',cast:cast.slice(0,n),tracks:tracks.slice(0,n),stationAt,title
});
export const turn=(value,op='line')=>({v:1,op,confirm:true,token:value.token});
