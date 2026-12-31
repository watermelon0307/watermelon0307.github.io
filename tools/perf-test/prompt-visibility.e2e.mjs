// Damage one source, never the account or the other visible material.
// Each prompt goes to a recording transport, with no external provider.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';
await withPromptFixture(async(page,baseline)=>{
  const report=await page.evaluate(async()=>{
    const f=promptTest,e=YWVecMemApp,{db}=e,{id,at}=f;
    const out={},old=window.YWVecMem;
    const masks=['{"hidden":true}','{"rejected":true}','{"error":true}','{','[]','null','"damaged"','{"recalled":true}'];
    for(const type of ['direct','group']){
      const cid='test_'+type,privateWord='私藏的山茶花標本',blocked='不准載入的世界描述';
      const allowed='工藝展今日開幕',landmark='蘭花展廳';
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,?,'',?,?,?,?)",
        cid,type,JSON.stringify([id]),at,at,at);
      const put=(k,txt,meta='{}')=>{
        const key=cid+'_'+k;
        db.run("INSERT INTO messages(id,conversation_id,created_at,sender,content,kind,meta) VALUES(?,?,?,'user',?,'text',?)",
          key,cid,at+k,txt,meta);
        return key;
      };
      put(0,'準備參觀'+landmark);
      masks.forEach((m,n)=>put(n+1,privateWord+n,m));
      const latest=put(15,'@曉嵐 在哪一區可以看到展覽？');
      const entry=(id,content,keys)=>({id,title:id,order:1,enabled:true,keys,content,constant:false});
      db.setSetting('world.studio',{revision:1,budget:900,books:[
        {id:'room',conversation:cid,enabled:true,entries:[
          entry('visible',allowed,landmark),entry('hidden',blocked,privateWord)]}]});
      let sent=[],recall='';
      window.YWVecMem={...old,note:async(a,b,c,history)=>{recall=JSON.stringify(history);return ''}};
      e.llm.get=()=>({name:'offline',model:'local',stream:async(req,write)=>{
        if(req.purpose!=='chat')return '';
        sent.push(JSON.stringify([req.system,req.messages,req.context]));
        const text=(type==='direct'?'':'【曉嵐】')+'一起去看看。';
        write(text);
        return text;
      }});
      const conv=f.Xn(db,cid,'route'),ch=f.zA(db,id);
      const run=mid=>type==='direct'?f.Ul(e,{conv,character:ch,live:true,allowActions:false}):
        f.ywGroupTurn(e,conv,{sourceId:mid},new AbortController(),f.ywSessionOwner());
      await run(latest);
      const text=sent.join(' ');
      out[type]={calls:sent.length,seen:text.includes(landmark),allowed:text.includes(allowed),
        hidden:text.includes(blocked),private:text.includes(privateWord),recall:recall.includes(privateWord),
        kept:masks.every((meta,n)=>db.get("SELECT meta FROM messages WHERE id=?",cid+'_'+(n+1)).meta===meta)};
      sent=[];
      if(type==='group'){
        for(const n of [1,3,4,5,6,7])await run(cid+'_'+n);
      }else{
        window.YWVecMem={...old,note:async()=>{
          db.run("UPDATE messages SET meta='{' WHERE id=?",latest);
          return '';
        }};
        await run(latest);
      }
      out[type].invalid=sent.length;
      window.YWVecMem=old;
    }
    return out;
  });
  console.log('prompt visibility',JSON.stringify(report));
  for(const [key,result]of Object.entries(report)){
    if(baseline)continue;
    assert.deepEqual(result,{calls:1,seen:true,allowed:true,hidden:false,private:false,recall:false,kept:true,invalid:0},key);
  }
});
