// Test only the all-ages Link service and the PLAY migrations, on a private socket.
import {readFileSync} from 'node:fs';
import {randomUUID as uuid} from 'node:crypto';
import {withRoomDatabase} from '../link-test/rooms-postgres.mjs';
export {uuid};
export const offer=(a,b,kind='farm',layout=0,nonce=uuid(),ok=true,actor=a.pid)=>a.call('play_offer',actor,b.pid,kind,layout,nonce,ok);
export const move=(a,game,rev,op,slot=null,choice=null,nonce=uuid())=>a.call('play_act',game,rev,nonce,op,slot,choice);
export const read=(a,game,known=null)=>a.call('play_state',game,known);
export const list=(a,scope='open',before=null)=>a.call('play_list',scope,before);
export const history=(a,game,before=null)=>a.call('play_history',game,before);
export const stack=(fn,{legacy=false}={})=>withRoomDatabase(null,async({db:pg,connect,person,session})=>{
  const load=f=>pg.query(readFileSync(new URL('../../supabase/migrations/'+f,import.meta.url),'utf8'));
  const upgrade=()=>load('20270302_warmth_play_kitchen.sql');
  const migrate=async()=>{
    await load('20270122_warmth_play.sql');
    if(!legacy)await upgrade();
  };
  const query=async(...args)=>(await pg.query(...args)).rows;
  const login=async name=>{
    const {uid,call,...me}=await person('旅人 '+name);
    return {uid,call,me,pid:me.id};
  };
  const friend=async(a,b)=>{
    await a.call('request',b.me.code);
    await b.call('respond',(await b.call('requests')).incoming[0].id,true);
  };
  await migrate();
  const a=await login('a'),b=await login('b'),c=await login('c'),other={...a,...await session(a)};
  await friend(a,b);
  await fn({pg,query,connect,login,friend,session,a,b,c,other,migrate,upgrade});
});
