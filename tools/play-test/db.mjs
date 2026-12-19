import {readFileSync} from 'node:fs';
import {launch,uuid} from '../table-test/db.mjs';
export {uuid};
export const offer=(a,b,kind='farm',layout=0,nonce=uuid(),ok=true,actor=a.pid)=>a.call('play_offer',actor,b.pid,kind,layout,nonce,ok);
export const move=(a,game,rev,op,slot=null,choice=null,nonce=uuid())=>a.call('play_act',game,rev,nonce,op,slot,choice);
export const read=(a,game,known=null)=>a.call('play_state',game,known);
export const list=(a,scope='open',before=null)=>a.call('play_list',scope,before);
export const history=(a,game,before=null)=>a.call('play_history',game,before);
export const stack=fn=>launch(async db=>{
  const file=readFileSync(new URL('../../supabase/migrations/20270122_warmth_play.sql',import.meta.url),'utf8');
  const migrate=()=>db.pg.query(file);
  await migrate();
  const a=await db.login('a'),b=await db.login('b'),c=await db.login('c'),other=await db.login('a');
  await db.friend(a,b);
  await fn({...db,a,b,c,other,migrate});
});
