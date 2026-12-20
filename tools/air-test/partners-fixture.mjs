export async function stations(page){
  return page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.setSetting('social:roster',{off:[],npc:[]});
    const ids=['青穗','東川','雨生','朝凪','波音','山岫'];
    for(const id of ids)angelAdd(id,{age:23,persona:'PRIVATE_PERSONA_'+id,speech:'PRIVATE_VOICE_'+id});
    await api('an/tick',{sync:true,syncOnly:true});
    const host=ids[0];
    const {id}=await api('an/rooms',{kind:'radio',title:'回聲筆記',host});
    const other=await api('an/rooms',{kind:'radio',title:'藍色長椅',host});
    return {ids,id,other:other.id,path:'an/rooms/'+id+'/band/partners'};
  });
}
