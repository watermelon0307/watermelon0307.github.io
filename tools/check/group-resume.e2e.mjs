// Local SQLite, real event delivery, a delayed read and two isolated groups.
// The fixture holds responses after the database read, just like a worker
// which has already answered when the browser receives a cancellation.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const ids=await page.evaluate(async()=>{
    angelAdd('pine',{age:27,proactiveOff:true});angelAdd('sky',{age:26,proactiveOff:true});
    const db=YWVecMemApp.db,ids=[];
    for(const title of ['月光','讀書']){
      const room=await api('conversations',{title,members:['pine','sky']});
      await api('conversations/'+room.id,{settings:{speakMode:'mention',tone:'soft'}},'PUT');
      ids.push(room.id);
    }
    const at=Date.now()-800000;
    db.tx(()=>{
      db.run('UPDATE messages SET created_at=? WHERE conversation_id=?',at,ids[0]);
      for(let j=1;j<=230;j++)
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,'pine','text',?,?)",
          'm_group_'+j,ids[0],'第 '+j+' 句',at+j);
    });
    return ids;
  });
  await page.evaluate(()=>WarmthOS.nav('Group.html'));
  const host=page.locator('.wos-win.top.ready[data-page="Group"] iframe');
  const f=await (await host.elementHandle({timeout:30000})).contentFrame();
  await f.waitForFunction(id=>window.GR?.S?.groups?.some(g=>g.id===id),ids[0]);
  await f.evaluate(async id=>{
    if(!await GR.openGroup(id,'find')||!await GR.loadMsgs(true))throw Error('first two pages');
    const box=document.querySelector('#gmsgs');
    window.peekGroup=()=>GR.findRow('m_group_128')?.getBoundingClientRect().top-box.getBoundingClientRect().top;
    box.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-300}));
    box.scrollTop+=peekGroup()-65;
  },ids[0]);
  await f.waitForFunction(()=>GR.S.msgs.length===200 && Math.abs(peekGroup()-65)<6);
  await f.locator('#gdraft').fill('等一下再送出');
  const result=await f.evaluate(async ([id,other])=>{
    const {db,bus}=top.YWVecMemApp, {S}=GR;
    const box=document.querySelector('#gmsgs'), path='/api/conversations/'+id;
    const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
    const settle=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    const until=async test=>{
      const end=performance.now()+12000;
      while(!test()){
        if(performance.now()>end)throw Error('group timeout '+test);
        await wait(40);
      }
    };
    const message=n=>S.msgs.find(m=>m.id==='m_group_'+n);
    const calls=[],old=WOS.api;
    let settled=0,readMarks=0,hold,resume,held,signal;
    WOS.api=async function(url,opt){
      if(url===path+'/read')readMarks++;
      if(!url.startsWith(path+'/messages?'))return old.call(this,url,opt);
      calls.push(url);
      const data=await old.call(this,url,opt);
      if(hold&&!held){
        held=true;signal=opt?.signal;await hold;
      }
      settled++;
      return data;
    };
    const pause=()=>{held=false;hold=new Promise(ok=>{resume=ok;});};
    const release=()=>{resume?.();hold=null;};
    const quiet=async()=>{
      await wait(290);
      await until(()=>settled>=calls.length);
      await wait(140);
    };
    const remove=j=>{
      const mid='m_group_'+j;
      db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),mid);
      bus.publish({type:'messages_removed',conversationId:id,ids:[mid]});
    };
    const edit=j=>{
      const mid='m_group_'+j;
      db.run('UPDATE messages SET content=? WHERE id=?','這句更正了',mid);
      const row=db.get('SELECT * FROM messages WHERE id=?',mid);
      bus.publish({type:'message_update',message:{id:mid,conversationId:id,sender:row.sender,kind:'text',
        content:row.content,createdAt:row.created_at,meta:{edited:1}}});
    };
    const out={};
    try{
      await settle();
      const before=peekGroup(),reply=document.querySelector('#greply');
      S.reply={id:'m_group_74',text:'第 74 句',who:'松'};
      reply.hidden=false;reply.textContent=S.reply.text;
      const batch=new Promise(ok=>{
        const off=WOS.on(event=>{
          if(event.type==='messages_removed'&&event.ids?.includes('m_group_81')){off();ok();}
        });
      });
      for(let n=70;n<=81;n++)remove(n);
      await batch;await Promise.resolve();
      out.masked=!message(74)&&!S.reply&&reply.hidden;
      await quiet();await settle();
      out.burst=calls.length;
      out.anchor=peekGroup()-before;
      out.depth=[S.msgs.length,S.msgs[0].id,S.msgs.at(-1).id];
      pause();
      remove(82);
      await until(()=>held);
      dispatchEvent(new Event('wos:park'));
      out.cancelled=!!signal?.aborted;
      const count=calls.length;
      for(let n=83;n<=87;n++)remove(n);
      edit(170);
      release();
      await quiet();
      out.hidden=calls.length-count;
      out.removed=!message(86);
      out.marked=readMarks;
      const oldCount=calls.length;
      dispatchEvent(new Event('wos:unpark'));
      await quiet();
      out.recovery=calls.length-oldCount;
      out.after=[S.msgs.length,S.msgs[0].id,message(170)?.content,!!message(85),S.draft,
        document.querySelector('#gdraft').value];
      out.finalOffset=peekGroup()-before;
      // A selected quote must use the current text after an edit, stay
      // visible after a re-render, and disappear as soon as it is recalled.
      S.reply={id:'m_group_171',text:'第 171 句',who:'松'};
      GR.render();
      const current=()=>document.querySelector('#greply');
      out.quoted=!current().hidden&&current().textContent.includes('第 171 句');
      pause();
      remove(88);
      await until(()=>held);
      edit(171);
      await until(()=>message(171)?.meta?.edited);
      out.edited=!current().hidden&&current().textContent.includes('這句更正了');
      release();await quiet();
      out.lateEdit=S.reply?.text===message(171)?.content&&S.reply?.text==='這句更正了';
      const original=message(171);
      bus.publish({type:'message_update',message:{...original,content:'',meta:{recalled:true}}});
      await until(()=>message(171)?.meta?.recalled);
      out.recalled=!S.reply&&current().hidden&&!current().textContent;
      pause();
      remove(89);
      await until(()=>held);
      await GR.openGroup(other,'find');
      out.switched=!!signal?.aborted;
      release();await quiet();
      out.owner=S.conv?.id===other && !S.msgs.some(m=>m.id.startsWith('m_group_'));
    }finally{release();WOS.api=old;}
    return out;
  },ids);
  console.log('Group history refresh',result);
  if(process.env.GROUP_READING_BASELINE)return;
  assert.equal(result.masked,true);
  assert.equal(result.burst,2);
  assert.deepEqual(result.depth,[188,'m_group_31','m_group_230']);
  assert.ok(Math.abs(result.anchor)<5 && Math.abs(result.finalOffset)<5);
  assert.equal(result.cancelled,true);
  assert.equal(result.hidden,0);
  assert.equal(result.removed,true);
  assert.equal(result.marked,0);
  assert.equal(result.recovery,2);
  assert.deepEqual(result.after,[182,'m_group_31','這句更正了',false,'等一下再送出','等一下再送出']);
  assert.deepEqual([result.quoted,result.edited,result.lateEdit,result.recalled],[true,true,true,true]);
  assert.equal(result.switched,true);
  assert.equal(result.owner,true);
  assert.equal(await page.evaluate(()=>sim.calls),0);
});
