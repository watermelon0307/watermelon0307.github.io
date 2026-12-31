import assert from "node:assert/strict";

// On the real incoming Opus track, wait for the local tail, even if the
// control channel reports the turn complete during a possible interruption.
export async function answerGate(page,until){
  const graph=await page.evaluate(()=>{
    p.synthAnswer=id=>{
      const metadata=p.lastGrant().response.metadata;
      p.packet({type:"response.created",response:{id,metadata}});
      p.packet({type:"output_audio_buffer.started",response_id:id});
      p.packet({type:"response.output_audio_transcript.done",response_id:id,item_id:"answer-"+id,transcript:"原本的聲音。"});
    };
    p.testSource.gain.gain.value=0;
    p.beforeGate=p.grants();
    YWCall.send(p.x,"繼續前面的故事。");
    return [p.client.output?.graph,p.client.output?.direct,p.client.ac.sampleRate];
  });
  assert.equal(graph[0],true,"receiver must actually run the answer processor");
  await until(()=>p.grants()>p.beforeGate);
  await page.evaluate(()=>p.synthAnswer("tail"));
  await until(()=>p.client.response?.id==="tail"&&p.client.outLevel>.005);
  // Hold with real output, deliver a partial backchannel without
  // forcing an artificial second response.
  await page.evaluate(()=>{
    p.client.event({type:"input_audio_buffer.speech_started",item_id:"t-hold",manual:true});
    p.holdAt=p.client.ac.currentTime;
  });
  await until(()=>p.client.ac.currentTime-p.holdAt>.26&&p.client.outLevel===0&&Number.isFinite(p.client.response?.playedMs));
  await page.evaluate(()=>{
    p.packet({type:"response.done",response:{id:"tail",status:"completed"}});
    p.packet({type:"output_audio_buffer.stopped",response_id:"tail"});
  });
  await until(()=>p.client.response?.draining);
  const held=await page.evaluate(()=>{
    const c=p.client;
    const before=[c.playing,c.output.level()<.001,p.history.at(-1)?.[1]];
    c.preview(c.capture,"嗯嗯");
    c.event({type:"input_audio_buffer.speech_stopped",item_id:"t-hold",manual:true});
    p.ack("t-hold");p.final("t-hold","嗯嗯");
    p.resumeAt=c.ac.currentTime;
    return before;
  });
  assert.deepEqual(held,[true,true,"繼續前面的故事。"]);
  await until(()=>p.client.playing&&p.client.outLevel>.005);
  await until(()=>!p.client.playing&&p.history.at(-1)?.[1]==="原本的聲音。");
  const duration=await page.evaluate(()=>Math.round((p.client.ac.currentTime-p.resumeAt)*1000));
  assert.ok(duration>=204&&duration<2000,"play the 260 ms tail before committing");
  await page.evaluate(()=>{
    p.beforeGate=p.grants();
    YWCall.send(p.x,"再說下一段。");
  });
  await until(()=>p.grants()>p.beforeGate);
  await page.evaluate(()=>p.synthAnswer("discard"));
  await until(()=>p.client.response?.id==="discard"&&p.client.outLevel>.005);
  await page.evaluate(()=>{p.from=p.client.ac.currentTime;});
  await until(()=>p.client.ac.currentTime-p.from>.14);
  await page.evaluate(()=>p.client.anticipate(60));
  await until(()=>p.client.response?.playedMs>0&&p.client.output.level()<.001);
  const cut=await page.evaluate(()=>{
    const ms=p.client.response.playedMs;
    YWCall.interrupt();
    return ms;
  });
  await until(()=>p.sent.some(m=>m.type==="conversation.item.truncate"&&m.item_id==="answer-discard"));
  assert.deepEqual(await page.evaluate(()=>{
    const event=p.sent.find(m=>m.type==="conversation.item.truncate"&&m.item_id==="answer-discard");
    p.testSource.gain.gain.value=.035;
    return [event.audio_end_ms,p.client.playing,p.history.at(-1)?.[1],p.client.response?.id??null];
  }),[cut,false,"再說下一段。",null]);
  console.log("✓ Retained and drained Opus audio before saving. Trimmed a real interruption.",JSON.stringify({graph,duration,cut}));
}
