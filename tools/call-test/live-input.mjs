import assert from 'node:assert/strict';

// Exercise the *client-side* endpoint without injecting speech_started or
// speech_stopped. Audio is existing synthesized narration from this repo.
// Text events remain synthetic and test routing, not provider recognition.
export async function liveInput(page,until) {
  await page.evaluate(async()=>{
    const c=p.client,ac=p.ac;
    const native=await p.testAudio;
    const {gain,out}=p.testSource;
    p.burst=(duration=.84)=>{
      gain.gain.value=0;
      const source=ac.createBufferSource();
      source.buffer=native;source.connect(out);
      source.start(ac.currentTime+.02,3.19,duration);
    };
    p.ending=()=>p.sent.filter(m=>m.type==='input_audio_buffer.commit').length;
    p.ack=id=>p.packet({type:"input_audio_buffer.committed",item_id:id});
    p.partial=(id,v)=>p.packet({type:"conversation.item.input_audio_transcription.delta",item_id:id,delta:v});
    p.n=p.ending();p.baseline=p.grants();p.rows=p.history.length;
    p.burst();
  });
  await until(()=>p.client.capture?.local&&p.client.userSpeaking);
  await page.evaluate(()=>p.partial("local-one","我本來想說……"));
  await until(()=>p.mine==="我本來想說……"&&p.client.userSpeaking);
  await until(()=>p.ending()===p.n+1);
  await page.evaluate(()=>{
    p.final("local-one","我本來想說……");
    p.ack("local-one");
  });
  await until(()=>!p.client.unsynced.length&&YWCall.state.status==="waiting");
  assert.equal(await page.evaluate(()=>p.grants()-p.baseline),0);
  await page.evaluate(()=>p.burst(.52));
  await until(()=>p.client.userSpeaking);
  await page.evaluate(()=>p.partial("local-two","今天看電影好嗎？"));
  await until(()=>p.ending()===p.n+2);
  await page.evaluate(()=>p.ack("local-two"));
  await until(()=>p.client.inputs.has("local-two"));
  assert.equal(await page.evaluate(()=>p.grants()-p.baseline),0);
  await page.evaluate(()=>p.final("local-two","今天看電影好嗎？"));
  await until(()=>p.grants()===p.baseline+1);
  assert.deepEqual(await page.evaluate(()=>p.history.slice(p.rows)),[['user','我本來想說…… 今天看電影好嗎？']]);
  await page.evaluate(()=>{
    const metadata=p.lastGrant().response.metadata;
    p.packet({type:'response.created',response:{id:'onspeech',metadata}});
    p.packet({type:'output_audio_buffer.started',response_id:'onspeech'});
    p.packet({type:'response.output_audio_transcript.delta',response_id:'onspeech',delta:'上次說的'});
  });
  await until(()=>p.line==='上次說的'&&YWCall.state.speaking);
  await page.evaluate(()=>p.burst(.16));
  await until(()=>p.client.userSpeaking);
  await page.evaluate(()=>p.partial('local-three','嗯嗯'));
  await until(()=>p.ending()===p.n+3);
  await page.evaluate(()=>{p.ack("local-three");p.final("local-three","嗯嗯");});
  await until(()=>p.sent.some(m=>m.type==='conversation.item.delete'&&m.item_id==='local-three'));
  assert.deepEqual(await page.evaluate(()=>[p.client.remote.muted,p.grants()-p.baseline,p.client.response?.id]),[false,1,'onspeech']);
  await page.evaluate(()=>p.burst(.72));
  await until(()=>p.client.userSpeaking&&p.client.remote.muted);
  await page.evaluate(()=>p.partial("local-four","うん"));
  await until(()=>p.client.userSpeaking&&!p.client.remote.muted&&p.client.response?.id==="onspeech");
  await page.evaluate(()=>p.partial("local-four","、ちょっと待って"));
  await until(()=>p.sent.some(m=>m.type==='response.cancel'&&m.response_id==='onspeech'));
  await until(()=>p.ending()===p.n+4);
  await page.evaluate(()=>{p.ack("local-four");p.final("local-four","等一下，我還沒說完。");});
  await until(()=>YWCall.state.status==="waiting"&&!p.client.inputOrder.length);
  assert.deepEqual(await page.evaluate(()=>[p.requests,p.grants()-p.baseline,p.history.length-p.rows]),[1,1,1]);
  // The ACK of a muted turn can arrive after re-enabling capture. Its
  // transcript must not be attached to the next generation.
  await page.evaluate(()=>p.burst(.44));
  await until(()=>p.ending()===p.n+5);
  await page.evaluate(()=>{
    YWCall.toggleMic(p.x);YWCall.toggleMic(p.x);
    p.ack('stale-local');p.final('stale-local','不該出現');
    p.testSource.gain.gain.value=.035;
  });
  await until(()=>p.sent.some(m=>m.type==='conversation.item.delete'&&m.item_id==='stale-local'));
  assert.deepEqual(await page.evaluate(()=>[p.client.unsynced.length,p.client.inputs.size,p.history.length-p.rows,p.mine==='不該出現']),[0,0,1,false]);
  console.log('✓ Real 20 ms capture, local turn commit, early ASR, merge, feedback, interruption and stale ACK with synthetic speech.');
}
