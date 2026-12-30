// Real group sends and edits in a disposable SQLite profile. No model:
// the test rooms speak only on a mention, and no member is mentioned.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  const rooms=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    // Long runs can cross the autonomous direct-message clock. Both users
    // decline private outreach, leaving only the room's mention rule under test.
    angelAdd('pine',{age:27,proactiveOff:true});angelAdd('sky',{age:26,proactiveOff:true});
    const rooms=[];
    for(const [count,theme] of [[61,'sage'],[376,''],[126,'ocean']]){
      const c=await api('conversations',{members:['pine','sky'],title:'相簿 '+count});
      await api('conversations/'+c.id,{settings:{speakMode:'mention',...(theme?{theme}:{})}},'PUT');
      const at=Date.now()-60000;
      db.tx(()=>{
        // The conversations API also creates its own group notice.
        db.run("UPDATE messages SET created_at=? WHERE conversation_id=? AND kind='system'",at-100,c.id);
        for(let i=1;i<=count;i++)
          db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
            'row_'+count+'_'+i,c.id,i%2?'pine':'sky','第 '+i+' 張照片',at+i);
      });
      rooms.push({id:c.id,count});
    }
    return rooms;
  });
  await page.evaluate(()=>WarmthOS.nav('Group.html',{}));
  const win=page.locator('.wos-win.top.ready[data-page="Group"] iframe');
  const f=await (await win.elementHandle({timeout:30000})).contentFrame();
  await f.waitForFunction(id=>window.GR?.S?.groups?.some(g=>g.id===id),rooms[0].id);
  const results=[];
  for(const {id,count} of rooms) {
    await f.evaluate(async({id,count})=>{
      if(!await GR.openGroup(id))throw Error('room');
      while(GR.S.msgs.length<count)if(!await GR.loadMsgs(true))throw Error('history');
      document.getElementById('gmsgs').scrollTop=1e8;
    },{id,count});
    const prefix='row_'+count+'_';
    if(count>=120)await f.waitForFunction(()=>document.querySelector('#gmsgs .g-batch')?.dataset.empty);
    await f.waitForFunction(mid=>document.querySelector('#gmsgs .g-msg[data-mid="'+mid+'"]'),prefix+count);
    const line='照片都收到了 '+count;
    await f.locator('#gdraft').fill(line);
    const sample=await f.evaluate(async({count,line,prefix})=>{
      const list=document.getElementById('gmsgs');
      const keep=GR.findRow(prefix+(count-2)), last=GR.findRow(prefix+count);
      const typing=document.getElementById('gtyping');
      let writes=0,bytes=0;
      const html=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
      Object.defineProperty(list,'innerHTML',{configurable:true,get:html.get,set(s){
        ++writes;bytes+=s.length;html.set.call(this,s);
      }});
      const start=performance.now();
      const promise=GR.send();
      const localMs=+(performance.now()-start).toFixed(2);
      const visible=!!list.querySelector('.g-msg.me[data-mid^=local_]')?.textContent.includes(line);
      await promise;
      const m=GR.S.msgs.find(m=>m.content===line);
      window.lineProbe={keep,last,typing,list,measure:()=>({writes,bytes})};
      return {count,visible,localMs,mid:m?.id,ack:!m?.local};
    },{count,prefix,line});
    assert.equal(sample.visible,true);
    assert.ok(sample.mid&&sample.ack,'genuine receipt');
    await f.evaluate(mid=>GR.api('/api/messages/'+encodeURIComponent(mid),{method:'PUT',body:{text:'改好 <b>原文</b>'}}),sample.mid);
    await f.waitForFunction(mid=>GR.findRow(mid)?.textContent.includes('改好 <b>原文</b>'),sample.mid);
    const measured=await f.evaluate(({count,prefix,mid})=>{
      const {keep,last,typing,list,measure}=lineProbe;
      return {...measure(),kept:keep.isConnected&&last.isConnected&&typing.isConnected,
        stored:top.YWVecMemApp.db.get('SELECT content FROM messages WHERE id=?',mid)?.content,
        notices:GR.S.msgs.filter(m=>m.kind==='system').length,occurrences:GR.S.msgs.filter(m=>m.id===mid||m.local).length,total:GR.S.msgs.length,
        rows:list.querySelectorAll('.g-msg[data-mid="'+mid+'"]').length,
        virtual:!!list.querySelector('.g-batch'),cachedRows:Array.from(list.querySelectorAll('.g-batch')).reduce((s,b)=>s+(b._rows?.length||0),0)};
    },{count,prefix,mid:sample.mid});
    assert.equal(measured.stored,'改好 <b>原文</b>');
    assert.equal(measured.notices,1);
    assert.equal(measured.total,count+2);
    assert.equal(measured.rows,1);
    assert.equal(measured.occurrences,1);
    assert.equal(measured.virtual,count>=120);
    if(count>=120){
      const first=prefix+1;
      await f.waitForFunction(()=>document.querySelector('#gmsgs .g-batch')?.dataset.empty);
      await f.evaluate(mid=>GR.api('/api/messages/'+mid+'/react',{body:{emoji:'✨'}}),first);
      await f.waitForFunction(mid=>GR.S.msgs.find(m=>m.id===mid)?.meta?.reactions?.user==='✨',first);
      const parked=await f.evaluate(mid=>{
        const hidden=document.querySelector('#gmsgs .g-batch').hasAttribute('data-empty');
        const early=GR.findRow(mid);
        return {hidden,reaction:early.textContent.includes('✨'),writes:lineProbe.measure().writes};
      },first);
      assert.deepEqual(parked,{hidden:true,reaction:true,writes:0});
      // Scroll to an old row. An edit to the latest reply must neither
      // bring it into view nor invalidate the older row or its focus.
      await f.evaluate(mid=>{
        const row=GR.findRow(mid),box=document.getElementById('gmsgs');
        box.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));
        box.scrollTop=0;
        row.querySelector('.g-bub').focus({preventScroll:true});
        lineProbe.reading=row;
      },first);
      await f.waitForFunction(()=>[...document.querySelectorAll('#gmsgs .g-batch')].at(-1).dataset.empty);
      await f.evaluate(mid=>GR.api('/api/messages/'+mid,{method:'PUT',body:{text:'第二次更正'}}),sample.mid);
      await f.waitForFunction(mid=>GR.S.msgs.some(m=>m.id===mid&&m.content==='第二次更正'),sample.mid);
      const edit=await f.evaluate(mid=>{
        const {list,reading,measure}=lineProbe;
        const updated=GR.findRow(mid);
        return {top:list.scrollTop,retained:reading.isConnected && reading.contains(document.activeElement),
          seen:updated.textContent.includes('第二次更正'),writes:measure().writes};
      },sample.mid);
      assert.ok(edit.top<5,JSON.stringify(edit));
      assert.ok(edit.retained&&edit.seen&&!edit.writes,JSON.stringify(edit));
    }
    if(count===61){
      await f.evaluate(async()=>{
        top.YWVecMemApp.now=()=>new Date();
        await GR.sendFiles([{name:'行程.txt',kind:'txt',size:12,total:4,text:'步行賞花'}],'路線');
      });
      await f.waitForFunction(()=>document.querySelector('.xf-gcard[data-id^="m_"]'));
      const sent=await f.evaluate(()=>{
        const m=GR.S.msgs.at(-1);
        return {files:m.meta.files.length,name:m.meta.files[0].name,users:GR.S.msgs.filter(m=>m.sender==='user').length,
          local:GR.S.msgs.some(m=>m.local),cards:document.querySelectorAll('.xf-gcard').length};
      });
      assert.deepEqual(sent,{files:1,name:'行程.txt',users:2,local:false,cards:1});
    }
    delete sample.mid;delete measured.stored;
    console.log(JSON.stringify({...sample,...measured}));
    results.push(measured);
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
  for(const result of results) {
    assert.equal(result.writes,0,'送出、確認、編輯不應重建整份群聊');
    assert.equal(result.kept,true,'保留其他訊息和輸入狀態');
    assert.equal(result.cachedRows,0,'不再快取整份批次 HTML');
  }
});
