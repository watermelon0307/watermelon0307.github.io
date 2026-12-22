// Build two regulars through accepted text desks, never from seeded roles.
import {account} from '../link-test/isolated.mjs';
import {friend} from './desk-web.mjs';

export async function crew(){
  const h=await account('梨樹'),a=await account('遠山'),b=await account('遠山');
  for(const u of [b,a])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'採聲社',p_ids:[b.me.id,a.me.id]});
  const create=(name,time=null)=>h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:name,p_mode:'radio',p_due:time});
  const state=(u,show)=>u.rpc('air_state',{p_show:show.id});
  const first=await create('海邊採集');
  const control=async op=>h.rpc('air_action',{p_show:first.id,p_act:op,p_nonce:crypto.randomUUID(),
    p_edition:(await state(h,first)).edition,p_body:{}});
  await control('open');
  for(const p of [b,a]){
    const request=(u,op)=>({p_show:first.id,p_nonce:crypto.randomUUID(),p_me:u.me.id,p_peer:p.me.id,p_op:op});
    const desk=async(u,op,ticket=null)=>u.rpc('air_duet',{...request(u,op),p_body:{},p_ticket:ticket,
      p_edition:(await state(u,first)).edition});
    await desk(h,'panel');
    const ticket=(await state(p,first)).duet.seats.find(v=>v.id===p.me.id).ticket;
    await desk(p,'accept',ticket);
    await p.rpc('air_crew',{...request(p,'ask'),p_key:ticket});
    const invitation=(await state(h,first)).crew.pairs.find(v=>v.id===p.me.id);
    await h.rpc('air_crew',{...request(h,'keep'),p_key:invitation.key});
  }
  await control('end');
  return {h,a,b,create,state,room};
}
