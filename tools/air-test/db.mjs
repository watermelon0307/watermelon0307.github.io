import {launch,uuid} from '../table-test/db.mjs';
import {readFileSync} from 'node:fs';
export {uuid};
export async function onAir(run,count=3) {
  const sql=readFileSync(new URL('../../supabase/migrations/20270120_warmth_air.sql',import.meta.url),'utf8');
  await launch(async t=>{
    const {login,pg,friend}=t;
    const host=await login('host');
    const group=await Promise.all(Array.from({length:count},(_,i)=>login('listener'+i)));
    for(const user of group)await friend(host,user);
    const {room}=await host.call('group_create','音樂社',group.map(u=>u.pid));
    const upgrade=async()=>pg.query(sql);
    await upgrade();await upgrade();
    const create=(u=host,title='窗邊的月台',nonce=uuid(),mode='radio',time=null)=>u.call('air_create',room,nonce,title,mode,time);
    const ticket=uuid(),{id}=await create(host,'窗邊的月台',ticket);
    const state=(u=host,key=null,before=null)=>u.call('air_state',id,key,before);
    const act=(u,op,body={},edition=null,nonce=uuid())=>u.call('air_action',id,nonce,op,body,edition);
    const control=async(op,body={})=>act(host,op,body,(await state()).edition);
    await run({...t,upgrade,host,group,room,id,ticket,act,control,state,create});
  });
}
