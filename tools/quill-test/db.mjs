import {readFileSync} from 'node:fs';
import {useFestival,uuid} from '../festival-test/db.mjs';
import {script} from '../festival-test/story.mjs';
export {uuid,script};
export const note=()=>({format:'warmth.text/1',lines:['兩人遠行。','','走過月亮橋。']});
export const desk=(run,prepare)=>useFestival(async db=>{
  const {host:a,viewer:b,editor:a2,other:b2,rival:c,friend,pg}=db;
  const install=()=>pg.query(readFileSync(new URL('../../supabase/migrations/20270124_warmth_studio.sql',import.meta.url),'utf8'));
  await friend(a,b);
  const context={...db,a,b,c,a2,b2,install};
  await prepare?.(context);
  await install();
  return run(context);
});

export const offer=(a,b,doc=script(),key=uuid(),yes=true,uid=a.pid,title='海岸原稿')=>
  a.call('studio_offer',uid,b.pid,doc.format==='warmth.stage/1'?'stage':'text',title,doc,key,yes);
export const state=(a,id,tick=null)=>a.call('studio_state',id,tick);
export const list=(a,filter='desk',before=null)=>a.call('studio_list',filter,before);
export const history=(a,id,before=null)=>a.call('studio_history',id,before);
export const lookup=(a,key)=>a.call('studio_lookup',key);
export const act=(a,id,tick,op,edit=null,key=uuid(),yes=true,uid=a.pid)=>a.call('studio_act',id,uid,key,tick,op,edit,yes);
export const propose=(a,id,base,path,before,after,key=uuid(),ok=true,uid=a.pid)=>
  a.call('studio_propose',id,uid,key,base,path,before,after,ok);
