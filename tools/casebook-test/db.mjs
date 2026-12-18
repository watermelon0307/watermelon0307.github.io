// Only for check-pg.sh's isolated Unix socket. No network accounts.
import {desk,uuid} from '../quill-test/db.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
export {uuid};
const sql=readFileSync(new URL('../../supabase/migrations/20270127_warmth_casebook.sql',import.meta.url),'utf8');
export const setup=run=>desk(async db=>{
  const {pg,a,b,c,login,friend}=db;
  const upgrade=()=>pg.query(sql);
  await upgrade();await upgrade();
  const group=async(total=3)=>{
    const players=[a,b,c].slice(0,total);
    while(players.length<total)players.push(await login('member'+players.length));
    for(const u of players.slice(1))await friend(a,u);
    const {room}=await a.call('group_create','潮聲研究社',players.slice(1).map(v=>v.pid));
    return {room,players};
  };
  await run({...db,upgrade,group});
});
export const peers=u=>u.call('casebook_peers');
export const offer=(u,to,story=0,key=uuid(),ok=true,actor=u.pid)=>
  u.call('casebook_offer',actor,to.pid||to,to.pid?'direct':'group',story,key,ok);
export const act=(u,id,rev,op,v=null,key=uuid(),ok=true,actor=u.pid)=>
  u.call('casebook_act',id,actor,rev,key,op,v==null?null:String(v),ok);
export const read=(u,id,cursor=null)=>u.call('casebook_state',id,cursor);
export const list=(u,done=false,before=null)=>u.call('casebook_list',done,before);
export const lookup=(u,key)=>u.call('casebook_lookup',key);
export const history=(u,id,before=null)=>u.call('casebook_history',id,before);
export const context=(u,id,rev)=>u.call('casebook_context',id,rev);

export function scene(id,players,story){
  let rev=1;
  async function go(u,op,v=null,key=uuid()){
    const res=await act(u,id,rev,op,v,key);
    assert.equal(res.done,true);
    assert.equal(res.rev,++rev);
    return res;
  }
  async function start(){
    for(const u of players.slice(1))await go(u,'join');
    await go(players[0],'start');
  }
  async function investigate(share=false){
    const clues=[];
    for(let i=0;i<6;i++){
      const u=players[i%players.length];
      await go(u,'inspect',i);
      clues.push((await read(u,id)).view.private.find(x=>x.id===i));
      if(share)await go(u,'publish',i);
    }
    const order=[0,1,2,3,4,5];
    if(story===1)order.reverse();
    if(story===2)order.splice(0,6,0,2,4,1,3,5);
    return order.map(s=>clues.find(x=>x.stamp===s).mark).join('');
  }
  async function interview(all=false){
    for(const i of all?Array.from({length:12},(_,k)=>k):[0,1,2,6,7,8])
      await go(players[i%players.length],'ask',i);
    const replies=(await read(players[0],id)).view.board.interviews;
    const fact=i=>replies.find(r=>r.id===i).reply;
    return (fact(0)+2*fact(1)+4*fact(2))*3+[6,7,8].findIndex(i=>fact(i)===1);
  }
  return {get rev(){return rev;},go,start,investigate,interview};
}
