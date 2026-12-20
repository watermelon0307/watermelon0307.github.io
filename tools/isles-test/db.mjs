import {uuid,launch} from '../table-test/db.mjs';
import {readFileSync} from 'node:fs';
const radio=readFileSync(new URL('../../supabase/migrations/20270120_warmth_air.sql',import.meta.url),'utf8');
const migration=readFileSync(new URL('../../supabase/migrations/20270126_warmth_isles.sql',import.meta.url),'utf8');
export {uuid};
export const layout=()=>({v:1,sky:2,style:1,props:Array.from({length:30},(_,i)=>i%9)});
export async function island(run,others=3) {
  return launch(async t=>{
    const {pg,login,friend}=t;
    const host=await login('pilot');
    const group=await Promise.all(Array.from({length:others},(_,i)=>login('sailor'+i)));
    for(const p of group)await friend(host,p);
    const {room}=await host.call('group_create','渡星社',group.map(p=>p.pid));
    await pg.query(radio);
    const upgrade=async()=>pg.query(migration);
    await upgrade();
    await upgrade();
    const create=(u=host,ticket=uuid(),b=layout(),channel=room)=>u.call('isles_create',channel,ticket,JSON.stringify(b));
    const ticket=uuid();
    const {id}=await create(host,ticket);
    const lobby=(u=host)=>u.call('isles_list');
    const enter=(u=host,sid=uuid(),n=0,who=1)=>u.call('isles_enter',id,sid,n,who);
    const act=(u,sid,seq,op,x=null,z=null,code=null)=>u.call('isles_act',id,sid,seq,op,x,z,code);
    const leave=(u,sid)=>u.call('isles_leave',id,sid);
    const close=(u=host)=>u.call('isles_close',id);
    const state=(u,sid,k=null)=>u.call('isles_state',id,sid,k);
    const move=(u,sid,n,x,z)=>act(u,sid,n,'move',x,z);
    const shine=(u,sid,n,code)=>act(u,sid,n,'light',null,null,code);
    const wave=(u,sid,n,code)=>act(u,sid,n,'wave',null,null,code);
    const rewind=async(u,seconds=4)=>pg.query("UPDATE warmth_isles_private.seats SET moved=moved-$3::int*interval '1 second',wave_at=wave_at-$3::int*interval '1 second',lease=lease-$3::int*interval '1 second' WHERE map=$1 AND pid=$2",[id,u.pid,seconds]);
    await run({...t,host,group,room,id,ticket,create,lobby,enter,act,leave,close,state,move,shine,wave,rewind,upgrade});
  });
}
