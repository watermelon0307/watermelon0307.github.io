// Local Supabase only. Actual group membership, show publications and
// score lengths. No production rooms or synthetic database responses.
import {account} from '../link-test/isolated.mjs';
import {open,friend} from './desk-web.mjs';

export async function archiveFixture({many=false,music=true,second=false,width=390}={}){
  const h=await account('望潮'),g=await account('葉枝',{allowSecondSession:second}),c=await account('一朵雲');
  for(const u of [g,c])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'島上通信',p_ids:[g.me.id,c.me.id]});
  const title='風箏的回信';
  const {id}=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=(u=g)=>u.rpc('air_state',{p_show:id});
  const post=(u,op,body={})=>u.rpc('air_action',{p_show:id,p_nonce:crypto.randomUUID(),p_act:op,p_body:body});
  const control=async(op,body={})=>h.rpc('air_action',{p_show:id,p_nonce:crypto.randomUUID(),p_act:op,p_body:body,p_edition:(await state(h)).edition});
  await control('open');
  await control('note',{text:'第一封信寄往山上的樹屋。'});
  if(music)await control('play',{track:'paper'});
  const posted=Date.now();
  const first=await post(g,'question',{text:'會有回信嗎？'});
  await post(c,'song',{track:'signal',text:'這首當作回信，好嗎？'});
  await control('cast',{artist:'晴羽',text:'時間像候鳥，沿著島上的風向著陸。'});
  await post(c,'chat',{text:'還有沒有人記得今天的口令？'});
  if(many)for(let i=0;i<20;i++){
    await post(c,'chat',{text:'雲海來信 '+i});
    await control('note',{text:'島嶼回信 '+i});
    await post(g,'chat',{text:'晴空問候 '+i});
  }
  await open(g,width);
  if(music)await new Promise(r=>setTimeout(r,Math.max(0,13000-(Date.now()-posted))));
  await control('end');
  await g.q('.slot').filter({hasText:title}).tap();
  await g.b('replay').waitFor();
  return {h,g,c,id,title,room,post,state,first,control};
}
