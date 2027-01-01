// Optional impairment bench for the two synthetic Firefox loopback peers.
// Only the two on-host ICE ports can send or receive. No packet sent
// to remote machines. No payload inspection, decryption or recording.
// The product never uses this fixture.
import assert from "node:assert/strict";
import {createSocket} from "node:dgram";
import {once} from "node:events";
import {networkInterfaces} from "node:os";

export async function loopback(page) {
  assert.equal(process.env.RTC_FIREFOX,"1","requires the local Firefox test profile");
  const socket=createSocket("udp4");
  const own=new Set(Object.values(networkInterfaces()).flat()
    .filter(x=>x.family==="IPv4"&&/^(127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(x.address))
    .map(x=>x.address));
  let local,gateway;
  const timers=new Set(),count=[0,0],loss=[0,0],lag=[0,0];
  let pair=[],weak=false,busy=false,rnd=88164;
  function send(packet,port) {
    if(pair.includes(port))socket.send(packet,port,local);
  }
  socket.on("message",(packet,{address,port})=>{
    if(address!==local||!pair.includes(port))return;
    const side=+(port===pair[1]);
    const out=pair[1-side];
    count[side]++;
    if(!weak)return send(packet,out);
    // Deterministic distribution, including control traffic. The two
    // streams and browser packetization make the realized ratios vary.
    const random=()=>((rnd=(1664525*rnd+1013904223)>>>0)/2**32);
    if(random()<.074){loss[side]++;return;}
    const ms=36+Math.round(random()*38);
    lag[side]++;
    const later=setTimeout(()=>{
      timers.delete(later);send(packet,out);
    },ms);
    timers.add(later);
  });
  await page.exposeFunction("pairAudioPorts",async(addr,ports)=>{
    assert.ok(own.has(addr)&&(!local||local===addr));
    if(!local) {
      local=addr;
      socket.bind(0,local);
      await once(socket,"listening");
      gateway=socket.address().port;
    }
    assert.ok(!busy&&ports.length===2&&ports[0]!==ports[1]);
    assert.ok(ports.every(p=>Number.isInteger(p)&&p>1023&&p<65536&&p!==gateway));
    for(const timer of timers)clearTimeout(timer);
    timers.clear();pair=ports;
    return gateway;
  });
  return {
    close() {
      pair=[];for(const timer of timers)clearTimeout(timer);
      timers.clear();if(gateway)socket.close();
    },
    async exercise(until) {
      busy=true;
      assert.ok(count.every(v=>v>10));
      // Optional run without manual sampling: only the production
      // timer can arm the warning or release the playout buffer.
      const automatic=process.env.RTC_IMPAIR_AUTO==="1";
      const start=await page.evaluate(async automatic=>{
        const meter=async()=>{
          const stats=Array.from((await p.client.pc.getStats()).values());
          const s=stats.find(x=>x.type==="inbound-rtp"&&(x.kind||x.mediaType)==="audio");
          return {bytes:s?.bytesReceived||0,rx:s?.packetsReceived||0,lost:s?.packetsLost||0};
        };
        p.networkMeter=meter;
        p.net={automatic,requests:p.requests,access:p.access,device:p.device,channel:p.dc,pc:p.client.pc};
        if(!automatic)await p.client.quality();
        const result=await meter();p.net.rx0=result.rx;return result;
      },automatic);
      weak=true;
      await until(async()=>{
        if((await p.networkMeter()).rx-p.net.rx0<130)return false;
        if(!p.net.automatic)await p.client.quality();
        return !!p.client.link?.weak;
      });
      const peak=await page.evaluate(()=>p.client.link);
      // Exchange a real sequence on the impaired data channel. Grant
      // exactly one reply per language and retain the same session.
      const turns=[
        ["你覺得今天要做什麼？","中文","看電影嗎？"],
        ["今日は何をする予定？","日語","散歩しよう。"],
        ["What kind of movies do you recommend?","英語","Maybe a comedy."],
        ["有冇啲搞笑嘅電影呀？","粵語","你鍾意邊種？"],
        ["한국 영화는 어때?","韓語","좋지!"]
      ];
      const times=[];
      for(const [i,[text,lang,answer]] of turns.entries()) {
        const sent=performance.now();
        await page.evaluate(({text,id})=>{
          p.grantBefore=p.grants();
          p.packet({type:"input_audio_buffer.speech_started",item_id:id});
          p.packet({type:"input_audio_buffer.speech_stopped",item_id:id});
          p.packet({type:"input_audio_buffer.committed",item_id:id});
          p.packet({type:"conversation.item.input_audio_transcription.completed",item_id:id,transcript:text});
        },{text,id:"net-"+i});
        await until(()=>p.grants()>p.grantBefore);
        times.push(Math.round(performance.now()-sent));
        const instructions=await page.evaluate(()=>p.lastGrant().response.instructions);
        const prompt=instructions.split("\n").find(s=>s.includes("本輪口語回覆用"));
        assert.ok(prompt?.includes(lang),lang+" "+prompt);
        assert.equal(await page.evaluate(()=>p.client.sense.router.reply.split("-")[0]),["zh","ja","en","yue","ko"][i]);
        await page.evaluate(({id,answer})=>{
          p.packet({type:"response.created",response:{id,metadata:p.lastGrant().response.metadata}});
          p.packet({type:"output_audio_buffer.started",response_id:id});
          p.packet({type:"response.output_audio_transcript.delta",response_id:id,delta:answer});
        },{id:"answer-net-"+i,answer});
        await until(()=>p.client.playing&&p.client.outLevel>.003);
        await page.evaluate(id=>{
          p.packet({type:"response.done",response:{id,status:"completed"}});
          p.packet({type:"output_audio_buffer.stopped",response_id:id});
        },"answer-net-"+i);
        await until(()=>!p.client.playing&&p.history.at(-1)[0]==="char");
        assert.deepEqual(await page.evaluate(()=>[p.history.at(-1)[1],p.grants()-p.grantBefore]),[answer,1]);
      }
      const end=await page.evaluate(()=>p.networkMeter());
      weak=false;
      assert.ok(end.lost>start.lost&&end.bytes>start.bytes);
      assert.ok(lag.every(v=>v>50)&&loss.every(v=>v>0));
      await page.evaluate(()=>p.clearAt=performance.now());
      await until(async()=>{
        if(!p.net.automatic) {
          if(performance.now()-p.clearAt<1800)return false;
          await p.client.quality();
        }
        return p.client.link?.weak===false;
      });
      const cleared=await page.evaluate(()=>{
        const n=p.net;
        return {automatic:n.automatic,observedAfterMs:Math.round(performance.now()-p.clearAt),
          same:n.pc===p.client.pc&&n.device===p.device&&n.channel===p.dc&&n.access===p.access&&n.requests===p.requests,
          link:p.client.link};
      });
      assert.ok(cleared.same);
      console.log("loopback impairment",JSON.stringify({loss,lag,peak,cleared,times,received:end.rx-start.rx,
        lost:end.lost-start.lost,bytes:end.bytes-start.bytes}));
      busy=false;
    }
  };
}
