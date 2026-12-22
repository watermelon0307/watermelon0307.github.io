// Fictional roles and deterministic time only. The club, RSVP, attendance,
// phone grants, history and permission checks are production app operations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start='e.scheduler.start(5e3)';
assert.equal(src.split(start).length,2);
const body=src.replace(start,'(window.lifeStep=ywSoulStep)');

export async function withMeetings(run,viewport={width:390,height:844},options){
  await withAngel(async page=>{
    page.setDefaultTimeout(18000);
    const pair=await page.evaluate(async()=>{
      const app=YWVecMemApp,{db}=app,t=sim.now;
      db.setSetting('social:roster',{off:[],npc:[]});
      db.setSetting('user',{...db.getSetting('user',{}),nickname:'PRIVATE_PLAYER'});
      for(const [id,name,persona] of [['reader','晴子','修復書籍的手藝人，愛看舊詩集。'],['artist','小禾','畫水彩的插畫家，喜歡聊封面的顏色。']]){
        angelAdd(id,{age:26,privacyLock:{phone:false},persona,speech:{callUser:'PRIVATE_NAME'},likes:['閱讀']});
        db.run('UPDATE characters SET name=? WHERE id=?',name,id);
        const date=db.get("SELECT date FROM daily WHERE ref=? AND kind='schedule'",id).date;
        db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone',?,?)",date,id,
          JSON.stringify({date,memos:[],searches:[],playlist:[],src:'ai'}));
        db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone_extra',?,?)",date,id,
          JSON.stringify({date,npc:[],ledger:[],photos:[],src:{npc:'ai',ledger:'ai',photos:'ai'}}));
        await api('characters/'+id+'/state');
      }
      await api('an/tick',{syncOnly:true,sync:true});
      await api('an/cfg',{participate:true,freq:'high',ai:false,quiet:{on:false}});
      const club=await api('an/community',{name:'湖畔讀書會',topic:'閱讀',members:['reader','artist']});
      for(const [title,start] of [['交換一本詩集',18e5],['湖邊的散文課',72e5]]){
        await api('an/post',{community:club.id,title,event:true,startsAt:t+start,durationMin:60,text:'PRIVATE_EVENT',vis:'public'});
      }
      sim.now+=108e5;
      for(const id of ['reader','artist'])lifeStep(app,id,sim.now);
      const list=(id='reader')=>api('characters/'+id+'/life/social');
      const set=async(id,on=true)=>{
        const view=await list(id);
        return api('characters/'+id+'/life/social',{on,history:on&&view.first,token:view.token},'PUT');
      };
      const phone=(section,id='reader',...opts)=>api('characters/'+id+'/phone/'+section,...opts);
      const allow=async(on=true,id='reader')=>{
        const {links}=await phone('links',id);
        if(links[0].enabled===on)return;
        return phone('links',id,{token:links[0].token,on},'PUT');
      };
      async function send(op,token,index=0,id='reader',extra={}){
        const res=await fetch('/api/characters/'+id+'/life/social/'+op,{method:'POST',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({index,token,...extra})});
        return {status:res.status,...await res.json()};
      }
      const preview=async(id='reader',index=0)=>send('preview',(await list(id)).token,index,id);
      const enabled=on=>api('proactive',{aiChats:on},'PUT');
      const calls=[];
      const count=()=>db.get('SELECT COUNT(*) n FROM ai_chats').n;
      const answer=JSON.stringify({A1:'舊詩集的書脊上有一排金色的小點。',B1:'像星星嗎？',A2:'連起來像一隻小熊。',B2:'下回畫星空，我也試試金色。'});
      const use=(respond=async()=>answer)=>sim.model={name:'fixture',model:'local',async stream(q){calls.push(q);return respond(q);}};
      window.meet={list,set,phone,allow,send,preview,enabled,calls,count,answer,use};
      await set('reader');
      const before=await list();
      await set('artist');
      return {before:before.items.map(r=>!!r.peer),after:(await list()).items.map(r=>r.peer?.meeting)};
    });
    assert.deepEqual(pair,{before:[false,false],after:[2,1]});
    await run(page);
  },viewport,page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),options);
}
