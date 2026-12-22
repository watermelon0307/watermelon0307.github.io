import {readFileSync} from 'node:fs';
import {uuid,launch} from '../table-test/db.mjs';
import {cityPlan} from '../../os/city/plan.mjs';
import {initial} from '../../os/city/engine.mjs';
import {routes} from '../../os/city/grid.mjs';
const script=readFileSync(new URL('../../supabase/migrations/20270202_warmth_coast.sql',import.meta.url),'utf8');
export {uuid};
export const self=d=>d.players.find(x=>x.id===d.me);
export const solve=r=>[...[ [0,1,2,3],[3,2,1,0],[1,0,3,2] ][r.job%3]].map(x=>r.pattern[x]);
export const pass=r=>({job:r.job,turn:r.id,order:solve(r)});
export async function outing(run,count=3){
  return launch(async t=>{
    const {pg,login,friend,query}=t;
    const host=await login('sail');
    const group=await Promise.all(Array.from({length:count},(_,i)=>login('guest'+i)));
    for(const p of group)await friend(host,p);
    const {room}=await host.call('group_create','港邊小報',group.map(p=>p.pid));
    const upgrade=()=>pg.query(script);
    await upgrade();await upgrade();
    const create=(u=host,ticket=uuid(),confirm=true,plan=cityPlan)=>u.call('coast_create',u.pid,room,ticket,plan,confirm);
    const ticket=uuid();
    const {id}=await create(host,ticket);
    const lobby=(u=host)=>u.call('coast_list');
    const close=(u=host,confirm=true)=>u.call('coast_close',u.pid,id,confirm);
    const rewind=(u,seconds=2)=>query(`update warmth_coast_private.passes set moved=moved-interval '1 second'*$3::int,
      gestured=gestured-interval '1 second'*$3::int where outing=$1 and pid=$2`,[id,u.pid,seconds]);
    const guest=(u=host,sid=uuid(),generation=1)=>{
      let last;
      const enter=async(confirm=true,face=initial().face,plan=cityPlan,badge)=>u.call('coast_enter',u.pid,id,sid,generation-1,
        JSON.stringify(face),plan,confirm,badge??(await lobby(u)).rooms.find(r=>r.room===room)?.outing?.badge??'');
      const leave=()=>u.call('coast_leave',id,sid,generation);
      const state=(known=null)=>u.call('coast_state',id,sid,generation,known);
      const renew=(known=null)=>u.call('coast_renew',u.pid,id,sid,generation,known);
      const act=(seq,op,body,nonce=uuid())=>u.call('coast_act',u.pid,id,sid,generation,seq,nonce,op,JSON.stringify(body));
      const step=async(op,body)=>{
        await rewind(u);
        last=await act((await state()).seq+1,op,body);
        return last;
      };
      const walk=async to=>{
        const moves=routes(self(await state()).cell).path(to);
        if(moves)return step('walk',{moves});
      };
      return {u,sid,generation,enter,state,renew,leave,act,step,walk};
    };
    await run({...t,host,room,group,create,ticket,id,upgrade,lobby,close,guest,rewind});
  });
}
