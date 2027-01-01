// The application bus and local SQLite are real. Only the timing of one
// completed history read is controlled, never the content of its response.
import assert from 'node:assert/strict';
export async function removalBatch(frame,baseline){
  const draft=frame.locator('#draft');
  await draft.fill('換版前的草稿');
  await frame.waitForFunction(()=>WOS.instance().state.draft==='換版前的草稿');
  const out=await frame.evaluate(async()=>{
    const i=WOS.instance(), key=i.state.who, main='room_1', {db,bus}=top.YWVecMemApp;
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const until=async test=>{
      const timeout=performance.now()+12000;
      while(!test()){
        if(performance.now()>timeout)throw Error('remove timeout: '+test);
        await wait(20);
      }
    };
    const rows=()=>i.state.threads[key];
    const ids=()=>rows().map(m=>m.sid);
    const contains=id=>ids().includes('read_1_'+id);
    await i.__threadReady(key);
    // Keep the viewport in history. When already at the very end
    // the chat intentionally trims its cached pages at idle.
    const paint=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    await paint();
    WOS.chatScroll.release();
    const list=document.querySelector('#msglist');
    list.scrollTop=Math.floor((list.scrollHeight-list.clientHeight)*.48);
    await paint();
    if(WOS.chatScroll.atLatest())throw Error('not in reading mode');
    for(let n=0;n<5 && rows().length<150;n++)await i.__loadOlder(key);
    await paint();
    if(rows().length!==150)throw Error('initial rows '+rows().length);
    list.scrollTop=Math.floor((list.scrollHeight-list.clientHeight)*.48);
    await paint();
    const old=WOS.api,reads=[];
    function delivered(id){
      return new Promise(resolve=>{
        const off=WOS.on(ev=>{
          if(ev.type==='messages_removed'&&ev.ids?.includes(id)) {off();resolve();}
        });
      });
    }
    let hold=null,held=false,signal,resume,ended=0;
    WOS.api=async function(path,opt){
      if(!/^\/api\/conversations\/room_\d+\/messages\?/.test(path))return old.call(this,path,opt);
      reads.push(path);
      const data=await old.call(this,path,opt);
      if(hold&&!held){
        held=true;signal=opt?.signal;
        await hold;
      }
      ended++;
      return data;
    };
    const send=(n,j)=>{
      const id='read_'+n+'_'+j;
      db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),id);
      bus.publish({type:'messages_removed',conversationId:'room_'+n,ids:[id]});
    };
    const idle=async()=>{
      await wait(250);
      await until(()=>ended>=reads.length);
      await wait(90);
    };
    try{
      const out={};
      const rect=list.getBoundingClientRect();
      const cell=[...list.querySelectorAll('[data-xmid]')].find(node=>{
        const r=node.getBoundingClientRect();
        return r.height && r.top>rect.top+rect.height/3 && r.bottom<rect.bottom;
      });
      if(!cell)throw Error('no reference message');
      const anchor={id:cell.dataset.xmid,y:cell.getBoundingClientRect().top};
      const offset=()=>{
        const item=list.querySelector('[data-xmid="'+anchor.id+'"]');
        return item && item.getBoundingClientRect().top-anchor.y;
      };
      const batch=delivered('read_1_25');
      for(let j=14;j<26;j++)send(1,j);
      await batch;
      await Promise.resolve();
      out.masked=!contains(14)&&!contains(25);
      await idle();
      await paint();
      out.delta=offset();
      out.burst=reads.length;
      out.depth=[ids()[0],ids().at(-1),rows().length,new Set(ids()).size];
      const next=delivered('read_1_112');
      send(1,112);
      await next;
      await i.__loadThread(key);
      await idle();
      out.explicit=reads.length-out.burst;
      let before=reads.length;
      for(let j=143;j<149;j++)send(2,j);
      await idle();
      out.hiddenRoom=reads.length-before;
      before=reads.length;
      dispatchEvent(new Event('wos:park'));
      for(let j=113;j<117;j++)send(1,j);
      await idle();
      out.parked=reads.length-before;
      out.parkedMasked=!contains(113)&&!contains(116);
      dispatchEvent(new Event('wos:unpark'));
      await idle();
      out.resumed=reads.length-before-out.parked;
      hold=new Promise(r=>{resume=r;});
      send(1,117);
      await until(()=>held);
      dispatchEvent(new Event('wos:park'));
      out.aborted=!!signal?.aborted;
      db.run("UPDATE messages SET content='新的內容' WHERE id='read_1_140'");
      const at=reads.length;
      resume();hold=null;
      await idle();
      out.afterCover=reads.length-at;
      dispatchEvent(new Event('wos:unpark'));
      await idle();
      out.fresh=rows().find(m=>m.sid==='read_1_140')?.text==='新的內容';
      out.end=[ids()[0],rows().length,contains(117),i.state.draft,document.querySelector('#draft')?.value];
      return out;
    }finally{resume?.();WOS.api=old;}
  });
  console.log('history removal reads',out);
  if(baseline)return;
  assert.equal(out.masked,true,'suppress invalidated content before paint');
  assert.deepEqual(out.depth,['read_1_1','read_1_150',138,138]);
  assert.equal(out.burst,2,'one first page and one older page after 12 events');
  assert.ok(out.delta!=null && Math.abs(out.delta)<2,'deleting earlier rows must preserve the current line');
  assert.equal(out.explicit,2,'the user-initiated refresh takes over the pending work');
  assert.equal(out.hiddenRoom,0);
  assert.equal(out.parked,0);
  assert.equal(out.parkedMasked,true);
  assert.equal(out.resumed,2);
  assert.equal(out.aborted,true);
  assert.equal(out.afterCover,0);
  assert.equal(out.fresh,true);
  assert.deepEqual(out.end,['read_1_1',132,false,'換版前的草稿','換版前的草稿']);
  await frame.evaluate(()=>WOS.instance().__openConv('room_2'));
  await frame.waitForFunction(()=>{
    const i=WOS.instance(),list=i.state.threads[i.state.who];
    return i.__viewingConv()==='room_2'&&list.length===60&&i.__threadLoaded(i.state.who);
  });
  const r=await frame.evaluate(()=>{
    const i=WOS.instance();
    return i.state.threads[i.state.who].slice(-3).map(m=>m.sid);
  });
  assert.deepEqual(r,['read_2_142','read_2_149','read_2_150']);
  const inbox=await frame.evaluate(async()=>{
    const i=WOS.instance(),{bus,db}=top.YWVecMemApp;
    const live=i.__live, chat=live.keyOfConv.room_3, old=WOS.api;
    const rows=()=>i.state.threads[chat]?.map(m=>m.sid)||[];
    const paths=[],pause=ms=>new Promise(ok=>setTimeout(ok,ms));
    const until=async f=>{
      const end=performance.now()+10000;
      while(!f()){
        if(performance.now()>end)throw Error('inbox wait '+f);
        await pause(40);
      }
    };
    let release,queued=false;
    const hold=new Promise(ok=>{release=ok;});
    WOS.api=async function(path,options){
      const response=await old.call(this,path,options);
      if(path==='/api/conversations?latest=1'&&!queued){
        queued=true;
        await hold;
      }
      if(path.startsWith('/api/conversations/room_3/messages?'))paths.push(path);
      return response;
    };
    try{
      const task=live.reload();
      await until(()=>queued);
      const id='read_3_150';
      db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),id);
      const delivered=new Promise(resolve=>{
        const off=WOS.on(event=>{
          if(event.type==='messages_removed'&&event.ids?.includes(id)){off();resolve();}
        });
      });
      bus.publish({type:'messages_removed',conversationId:'room_3',ids:[id]});
      await delivered;
      await Promise.resolve();
      const started=rows();
      release();await task;
      const stale=rows().includes(id);
      i.setState({view:'inbox'});
      await pause(460);
      await until(()=>rows().length||stale);
      return {started,stale,after:rows(),paths};
    }finally{release();WOS.api=old;}
  });
  console.log('inbox removal during an older roster read',inbox);
  assert.equal(inbox.stale,false,'roster snapshots cannot revive a removed preview');
  assert.deepEqual(inbox.started,[]);
  assert.deepEqual(inbox.after,['read_3_149']);
  assert.deepEqual(inbox.paths,['/api/conversations/room_3/messages?limit=1']);
  console.log('✓ An unopened conversation reads the correct history on first visit');
}
