// Real tie-heavy SQLite pages and real group sends, in disposable local rooms.
// One partial page and an incoming edit exercise both ends of a parked range.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const rooms=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    angelAdd('pine',{age:27});angelAdd('sky',{age:26});
    const rooms=[];
    for(const [count,theme] of [[1141,'sage'],[343,'']]){
      const c=await api('conversations',{members:['pine','sky'],title:'老相簿 '+count});
      await api('conversations/'+c.id,{settings:{speakMode:'mention',...(theme?{theme}:{})}},'PUT');
      const time=new Date();time.setHours(12,0,0,0);
      const prefix='history_'+count+'_';
      db.tx(()=>{
        db.run("UPDATE messages SET created_at=? WHERE conversation_id=? AND kind='system'",+time-86401000,c.id);
        for(let i=1;i<=count;i++)
          db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,'pine','text',?,?)",
            prefix+String(i).padStart(4,'0'),c.id,'第 '+i+' 張照片',+time-(i<=count-300?86400000:0));
        if(!theme)db.run('UPDATE messages SET meta=? WHERE id=?',
          JSON.stringify({quote:{id:prefix+'0212',text:'第 212 張照片'}}),prefix+'0247');
      });
      rooms.push({id:c.id,count,prefix,theme});
    }
    return rooms;
  });
  await page.evaluate(()=>WarmthOS.nav('Group.html',{}));
  const win=page.locator('.wos-win.top.ready[data-page="Group"] iframe');
  const f=await (await win.elementHandle({timeout:30000})).contentFrame();
  await f.waitForFunction(id=>window.GR?.S?.groups?.some(g=>g.id===id),rooms[0].id);
  if (process.env.GROUP_OBSERVER==='missing') await f.evaluate(()=>{window.IntersectionObserver=undefined});
  if (process.env.GROUP_OBSERVER==='delayed') await f.evaluate(()=>{
    const IO=window.IntersectionObserver;
    window.IntersectionObserver=class extends IO{
      constructor(callback,options){
        super(options?.root?.id==='gmsgs'?()=>{}:callback,options);
      }
    };
  });
  const runs=[];
  for (const room of rooms){
    const {id,count,prefix}=room;
    await f.evaluate(async id=>{
      if(!await GR.openGroup(id))throw Error('first page');
      const box=document.querySelector('#gmsgs');
      let writes=0,chars=0;
      const html=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
      Object.defineProperty(box,'innerHTML',{configurable:true,get:html.get,set(s){
        ++writes;chars+=s.length;html.set.call(this,s);
      }});
      window.probe={box,read:()=>({writes,chars})};
    },id);
    for(let n=100;n<count+1;n+=100) {
      const before=await f.evaluate(()=>{
        const {box}=probe;
        box.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));
        const row=GR.findRow(GR.S.msgs[3].id);
        row.scrollIntoView({block:'center',behavior:'instant'});
        row.querySelector('.g-bub').focus({preventScroll:true});
        probe.row=row;
        probe.first=GR.S.msgs[0].id;
        return GR.S.msgs.length;
      });
      assert.equal(before,n);
      await f.waitForFunction(()=>[...probe.box.querySelectorAll('.g-batch')].at(-1)?.dataset.empty);
      const sample=await f.evaluate(async()=>{
        const {box,row,first,read}=probe;
        const offset=el=>el.getBoundingClientRect().top-box.getBoundingClientRect().top;
        const top=offset(row);
        const start=performance.now();
        const [ok,repeated]=await Promise.all([GR.loadMsgs(true),GR.loadMsgs(true)]);
        const ms=Math.round(performance.now()-start);
        const prior=GR.findRow(first), keep=GR.findRow(row.dataset.mid);
        const day=prior.closest('.g-batch').querySelector('.g-day,.cr-div');
        return {...read(),quoted:keep.querySelector('.xq-who')?.textContent,ok,repeated:!!repeated,total:GR.S.msgs.length,ms,
          retained:row===keep&&row.contains(document.activeElement),drift:Math.abs(offset(keep)-top),
          firstHeader:!!day&&!!(day.compareDocumentPosition(prior)&Node.DOCUMENT_POSITION_FOLLOWING),
          continued:prior.classList.contains('cont'),mounted:box.querySelectorAll('.g-msg').length};
      });
      assert.equal(sample.total,Math.min(n+100,count+1));
      assert.ok(sample.ok&&!sample.repeated);
      if(count===343&&n===100)assert.equal(sample.quoted,'pine');
      runs.push({...sample,count,n});
    }
    const topology=await f.evaluate(({prefix,count})=>{
      const {box}=probe;
      const mid=i=>prefix+String(i).padStart(4,'0');
      const order=GR.S.msgs.every((m,i)=>i===0?m.kind==='system':m.id===mid(i));
      const labels=Array.from(box.querySelectorAll('.g-batch'),el=>el.getAttribute('aria-label'));
      const click=!!box.querySelector('[data-g="earlier"]');
      return {order,click,lastLabel:labels.at(-1),firstKnown:!!GR.findRow(mid(1))};
    },room);
    assert.ok(topology.order&&!topology.click&&topology.firstKnown&&topology.lastLabel.endsWith(String(count+1)),JSON.stringify(topology));
    // A tail that was full before the final partial prepend needs a new
    // batch for this send. Its index must also be correct for edits.
    await f.locator('#gdraft').fill('下一張照片');
    const mid=await f.evaluate(async()=>{
      await GR.send();
      return GR.S.msgs.at(-1).id;
    });
    await f.evaluate(mid=>GR.api('/api/messages/'+mid,{method:'PUT',body:{text:'已收好照片'}}),mid);
    await f.waitForFunction(mid=>GR.S.msgs.at(-1)?.content==='已收好照片'&&GR.findRow(mid)?.textContent.includes('已收好照片'),mid);
    const old=prefix+'0103';
    await f.waitForFunction(()=>probe.box.querySelector('.g-batch')?.dataset.empty);
    // An offscreen lookup is synchronous. Without a threshold crossing,
    // a second IO check must park the block once the reference is unused.
    assert.equal(await f.evaluate(id=>!!GR.findRow(id),prefix+'0001'),true);
    await f.waitForFunction(()=>probe.box.querySelector('.g-batch')?.dataset.empty);
    await f.evaluate(id=>GR.api('/api/messages/'+id+'/react',{body:{emoji:'✨'}}),old);
    await f.waitForFunction(id=>GR.S.msgs.some(m=>m.id===id&&m.meta?.reactions?.user==='✨'),old);
    const result=await f.evaluate(({old,mid,prefix,count})=>{
      const {box,read}=probe;
      const reaction=GR.findRow(old)?.textContent.includes('✨');
      for(const m of GR.S.msgs)if(m.kind!=='system'&&!GR.findRow(m.id))throw Error('missing '+m.id);
      const rows=Array.from(box.querySelectorAll('.g-msg'),el=>el.dataset.mid);
      const headers=box.querySelectorAll('.g-day,.cr-div').length;
      return {...read(),reaction,headers,n:rows.length,
        order:rows.every((id,i)=>id===(i===count?mid:prefix+String(i+1).padStart(4,'0')))};
    },{old,mid,prefix,count});
    assert.ok(result.order&&result.n===count+1&&result.reaction,JSON.stringify(result));
    assert.ok(result.headers===2||result.headers===3,JSON.stringify(result));
    console.log('history',count,JSON.stringify({result,runs:runs.filter(r=>r.count===count)}));
    assert.equal(result.writes,0);
  }
  for (const sample of runs){
    assert.ok(sample.retained&&sample.drift<=2,JSON.stringify(sample));
    assert.equal(sample.firstHeader,sample.n===300,JSON.stringify(sample));
    if(sample.count===1141)assert.equal(sample.continued,sample.n!==300,JSON.stringify(sample));
    assert.ok(sample.mounted<220,JSON.stringify(sample));
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
},{width:390,height:844});
