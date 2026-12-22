import {readFileSync} from 'node:fs';
import {onAir,uuid} from './db.mjs';
const sql=name=>readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
export const patch=sql('20270219_warmth_air_crew');
export const exercise=(fn,count=3)=>onAir(async t=>{
  const {host,room,id,pg,control,group:[a],state}=t;
  for(const m of ['20270205_warmth_air_duet','20270211_warmth_air_panel','20270212_warmth_air_mix',
    '20270215_warmth_air_script','20270216_warmth_air_poll','20270217_warmth_air_playlist','20270218_warmth_air_bookmarks']){
    await pg.query(sql(m));
  }
  await control('open');
  const page=(viewer,show=id)=>viewer.call('air_state',show,null,null);
  const lobby=async u=>(await u.call('air_list')).rooms.find(r=>r.id===room)?.crew;
  const seat=async(u,show=id)=>{
    const {duet}=await page(u,show);
    return duet.seat||duet.seats?.find(p=>p.id===u.pid);
  };
  const desk=async(user,action,peer,code=null,show=id,body={})=>
    user.call('air_duet',show,uuid(),user.pid,action,peer.pid,code,(await page(user,show)).edition,body);
  const open=async(peer,mode='panel',show=id)=>{
    await desk(host,mode,peer,null,show);
    const {ticket}=await seat(peer,show);
    await desk(peer,'accept',peer,ticket,show);
    return ticket;
  };
  const change=(viewer,op,peer,key,show=id,n=uuid(),me=viewer.pid)=>viewer.call('air_crew',show,n,me,op,peer.pid,key);
  const pair=async(peer,show=id)=>(await page(host,show)).crew.pairs.find(c=>c.id===peer.pid);
  const ask=async peer=>{
    const ticket=await open(peer);
    await change(peer,'ask',peer,ticket);
    return pair(peer);
  };
  const agree=async peer=>{
    const p=await ask(peer);
    await change(host,'keep',peer,p.key);
    return pair(peer);
  };
  const before=await state(a);
  await pg.query(patch);await pg.query(patch);
  await fn({...t,before,desk,seat,open,ask,agree,pair,lobby,change,page});
},count);
