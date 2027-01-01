// ROOM_CASE=first node tools/perf-test/chat-recovery.e2e.mjs
// Delivery from provider output to SQL, the bus and the visible conversation.
// Deterministic fragments, no remote traffic. Do not interpret as model TTFT.
import assert from 'node:assert/strict';

export async function verifyFirstBubble(frame,baseline) {
  const samples=await frame.evaluate(async()=>{
    const e=top.YWVecMemApp,{db}=e,f=top.deliveryTest;
    const cid='room_1',id='reader_1';
    e.data.tuning.chat.voiceMessageChance=0;
    e.data.tuning.alive.typoChance=0;
    const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const now=()=>top.performance.now();
    const results=[];
    let current;
    const publish=e.bus.publish.bind(e.bus),wait=f.eQ.wait;
    f.eQ.wait=(ms,...args)=>{
      if(current)current.delays.push(ms);
      return wait(ms,...args);
    };
    e.bus.publish=event=>{
      const m=event.message;
      if(current && event.type==='message' && m?.sender===id && m.kind==='text') {
        current.sql.push(now()-current.start);
        current.content.push(m.content);
        current.ids.push(m.id);
      }
      return publish(event);
    };
    await document.fonts?.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    async function sample(mode,phrase) {
      const row=current={mode,sql:[],delays:[],ids:[],content:[],frames:0,calls:0};
      // The speaker must match the actual test profile, including speech
      // settings. A parallel save can force a fresh read during generation.
      if(mode==='strict')db.run("UPDATE characters SET data=json_set(data,'$.speech.fit','strict') WHERE id=?",id);
      const ch=f.zA(db,id);
      ch.data.alive={...ch.data.alive,recall:0};
      const conv=f.Xn(db,cid);
      if(mode==='strict' && ch.data.speech?.fit!=='strict')throw Error('Strict speech was not saved');
      const next=mode==='strict'?'船邊可以看見海豚。':'也帶著一張航海圖。';
      const sent=phrase.slice(0,2);
      function check() {
        const box=document.querySelector('#msglist');
        if(box?.textContent.includes(sent) && box.innerText.includes(sent)) {
          row.frame=now()-row.start;
        } else if(current===row && ++row.frames<500)requestAnimationFrame(check);
      }
      e.llm.get=()=>({name:'offline',model:'local',stream:async(input,write)=>{
        if(input.purpose!=='chat')return '';
        row.calls++;
        row.start=now();
        requestAnimationFrame(check);
        let text=phrase;
        if(mode==='guard') {
          write('先擬一份稿子\n');
          await delay(25);
          text='Draft: outline.。'+phrase;
        }
        if(['strict','pace','live'].includes(mode)) {
          write(text+'\n');
          if(mode==='live') {
            // The provider waits for an early, complete line to be delivered.
            for(let n=0;n<90&&!row.sql.length;n++)await delay(20);
            row.early=row.sql.length;
            row.end=now()-row.start;
            return text+'\n';
          }
          // Exercise the actual identity gate during strict buffering.
          // A revision of an unrelated character cannot retire this reply.
          if(mode==='strict')db.run("UPDATE characters SET updated_at=updated_at+1 WHERE id=?","reader_2");
          await delay(mode==='strict'?325:32);
          row.early=row.sql.length;
          text=next;
          write(text);
          text=phrase+'\n'+text;
        } else if(mode==='newline') {
          write(phrase+'\n');
          await delay(24);
        } else if(mode==='split') {
          for(const part of [text.slice(0,2),text.slice(2)])write(part);
        } else if(mode==='partial') {
          write(text);
          row.end=now()-row.start;
          throw new TypeError('Failed to fetch');
        } else write(text);
        row.end=now()-row.start;
        return text;
      }});
      try{await f.Ul(e,{live:true,conv,character:ch,allowActions:false});}
      finally{
        if(mode==='strict')db.run("UPDATE characters SET data=json_remove(data,'$.speech') WHERE id=?",id);
      }
      for(let n=0;n<100 && row.frame==null;n++)await delay(20);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const metrics=top.WarmthFluid.snapshot();
      row.samples=[metrics['reply-prepare']?.n||0, metrics['reply-visible']?.n||0];
      row.recall=['reply-recall-wait','reply-recall-read','reply-recall-rank'].map(key=>metrics[key]?.n||0);
      row.latest=WOS.chatScroll.atLatest();
      row.saved=row.ids.map(mid=>db.get('SELECT content FROM messages WHERE id=? AND deleted_at IS NULL',mid)?.content);
      row.lag=Math.round(row.sql[0]-row.end);
      row.nextFrame=Math.round(row.frame-row.end);
      row.first=phrase;row.next=next;
      delete row.start;
      current=null;
      results.push(row);
      WOS.instance().__finishReveal?.();
    }
    try {
      await sample('whole','青山之間還有一段小路。');
      await sample('split','松鼠正在樹上找果子。');
      await sample('newline','潮汐每天都在變化。');
      await sample('pace','烏雲散開了。');
      await sample('strict','風帆經過白色燈塔。');
      await sample('guard','落日映著海面。');
      await sample('partial','星光照著沙灘');
      await sample('live','礁石邊有小螃蟹。');
      WOS.chatScroll.release();
      const list=document.querySelector('#msglist');
      list.scrollTop=Math.max(0,list.scrollTop-700);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      await sample('reading','船身上畫著藍鯨。');
      const found=db.get("SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND (meta LIKE '%replyStartedAt%' OR meta LIKE '%reply-prepare%' OR meta LIKE '%reply-visible%' OR meta LIKE '%reply-recall-%')",cid);
      if(found.n)throw Error('Timing was persisted to messages');
    } finally {
      e.bus.publish=publish;
      f.eQ.wait=wait;
    }
    return results;
  });
  console.log('delivery ms',JSON.stringify(samples.map(({mode,lag,nextFrame,delays})=>[mode,lag,nextFrame,delays])));
  console.log('diagnostics',JSON.stringify(samples.map(({mode,samples,latest})=>[mode,samples,latest])));
  for(const [n,row] of samples.entries()) {
    if (!baseline) {
      assert.deepEqual(row.samples,[n+1,row.mode==='reading'?n:n+1],row.mode);
      assert.deepEqual(row.recall,[n+1,n+1,n+1],row.mode+' recall metrics');
      assert.equal(row.latest,row.mode!=='reading');
    }
    assert.equal(row.calls,1,JSON.stringify(row));
    assert.ok(row.frame>=0,JSON.stringify(row));
    assert.deepEqual(row.content,row.saved,row.mode);
    const two=['pace','strict'].includes(row.mode);
    assert.deepEqual(row.content,two?[row.first,row.next]:[row.first],JSON.stringify(row));
    if(two) {
      assert.ok(row.sql[1]>row.sql[0],row.mode);
      if(!baseline)assert.ok(row.delays.length===1 && row.delays[0]>0,JSON.stringify(row));
    }
    if(row.mode==='strict')assert.equal(row.early,0);
    if(row.mode==='live')assert.equal(row.early,1);
    if(!baseline && !['pace','strict'].includes(row.mode)) assert.deepEqual(row.delays,[],row.mode);
  }
  return samples.map(({mode,lag,nextFrame,delays})=>({mode,lag,nextFrame,delays}));
}
