// Disposable PostgreSQL socket and real application migrations only.
import {launch,uuid} from '../table-test/db.mjs';
import {readFileSync} from 'node:fs';
export {uuid};
export async function useFestival(fn,before){
  await launch(async db=>{
    const {pg,login}=db;
    const migrate=file=>pg.query(readFileSync(new URL('../../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'));
    for(const name of ['20261230_warmth_market','20270106_warmth_market_submissions','20270120_warmth_air',
      '20270121_warmth_table_market','20270122_warmth_play'])await migrate(name);
    const apply=()=>migrate('20270123_warmth_festival');
    const host=await login('writer'),editor=await login('writer'),viewer=await login('guest'),other=await login('guest'),rival=await login('friend');
    const scalar=async(sql,...params)=>(await pg.query('select '+sql+' as v',params)).rows[0]?.v;
    if(before)await before({...db,host,editor,viewer,other,rival,scalar});
    await apply();
    await fn({...db,host,editor,viewer,other,rival,apply,scalar});
  });
}
import {script} from './story.mjs';
export {script};

export const publish=(a,doc=script(),nonce=uuid(),ok=true,title='島嶼來信')=>a.call('festival_publish',nonce,title,'書站','島上最後一封信。',doc,'original',ok);
export const catalog=(a,mine=false)=>a.call('festival_catalog',mine,null,'');
export const program=(a,kind='planned',id=null)=>a.call('festival_program',kind,null,id);
export const review=(a,book,op='withdraw',ok=true)=>a.call('festival_review',book.id,book.sha,op,ok,op==='report'?'other':'','');
export const schedule=(a,book,at=null,nonce=uuid(),ok=true)=>a.call('festival_schedule',book.id,book.sha,at,nonce,ok);
export const approve=(sql,book,op='approve')=>sql("public.warmth_admin_market_review($1,$2,'已檢查')",book.id,op);

export async function stage(db){
  const {host,editor,viewer,other,rival,scalar}=db;
  await publish(host);
  const [book]=(await catalog(host,true)).items;
  await approve(scalar,book);
  const {id}=await schedule(host,book);
  const tabs=new Map([host,editor,viewer,other,rival].map(a=>[a,uuid()]));
  const read=(a,after=0,tab=tabs.get(a))=>a.call('festival_state',id,tab,after,false);
  const leave=a=>a.call('festival_state',id,tabs.get(a),0,true);
  const act=(a,rev,op,pick=null,value='',nonce=uuid(),ok=true,tab=tabs.get(a))=>
    a.call('festival_act',id,tab,rev,nonce,op,pick,value,ok);
  return {book,id,read,act,leave,tabs};
}
