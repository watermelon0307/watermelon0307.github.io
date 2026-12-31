/* Local humming instrument. Worker receives numbers only. There is no audio
   input, song lookup or external model. One beat clock drives the score,
   PCM mix, syllable cues and multi-track MIDI. The same score is retained
   for edits and changes of tempo, so transposition never changes the tune. */
"use strict";
(() => {
  const rate=24000, tau=2*Math.PI, limit=(x,min,max)=>Math.max(min,Math.min(x,max));
  const frequency=n=>440*Math.pow(2,(n-69)/12);
  const fade=t=>Math.sin(limit(t,0,1)*Math.PI*.5)**2;
  function random(seed) {
    let state=(seed>>>0)||721;
    return ()=>{
      state^=state<<13;state^=state>>>17;state^=state<<5;
      return (state>>>0)/4294967296;
    };
  }
  function compose(seed,p) {
    // Select a pitch set, then build each phrase from its own contour.
    // Nothing is copied from a song, clip or library of melodies.
    const rand=random(seed);
    const scale=rand()>.5?[0,2,4,7,9]:[0,3,5,7,10];
    const root=56+Math.floor(rand()*6);
    const note=i=>root+scale[(i%5+5)%5]+12*Math.floor(i/5);
    const score=[];
    let pos=1+Math.floor(rand()*4);
    for(let bar=0;bar<4;bar++) {
      const peak=3+Math.floor(rand()*4), low=rand()<.4?-1:0;
      let left=8;
      while(left>0) {
        const duration=left<=3?left:rand()<(p.singStyle==="bright"?.39:.12)?1:rand()<.5?2:3;
        const up=8-left<4;
        const jump=rand()<.25?2:1;
        pos=limit(pos+((rand()<(up?.72:.24))?jump:-jump),low,peak);
        if (left===duration&&bar===3) pos=rand()<.73?0:5;
        const tick=bar*8+8-left;
        score.push({tick,duration,pitch:note(pos),lower:note(pos-2),bass:note(pos-5),strength:Math.round(76+rand()*18+(tick%4===0?12:0))});
        left-=duration;
      }
    }
    return {seed,notes:score};
  }
  function validate(score) {
    let at=0;
    if (!Array.isArray(score.notes)||score.notes.length>32||!Number.isInteger(score.seed)) throw Error("score");
    for(const n of score.notes) {
      if(n.tick!==at||!Number.isInteger(n.duration)||n.duration<1||n.duration>8||
        Math.floor(n.tick/8)!==Math.floor((n.tick+n.duration-1)/8)) throw Error("beat");
      for(const k of ["pitch","lower","bass"]) if(!Number.isInteger(n[k])||n[k]<30||n[k]>88) throw Error("note");
      if (!Number.isInteger(n.strength)||n.strength<0||n.strength>127) throw Error("velocity");
      if(n.rests!=null&&(!Number.isInteger(n.rests)||n.rests<0||n.rests>7))throw Error("rest");
      if(n.levels!=null&&(!Array.isArray(n.levels)||n.levels.length!==3||
        !n.levels.every(x=>Number.isInteger(x)&&x>=1&&x<=127)))throw Error("level");
      at+=n.duration;
    }
    if (at!==32) throw Error("length");
  }
  function arrange(score,p) {
    const tick=30/p.bpm,voices=[[],[],[]],lines=[],events=[];
    for (const n of score.notes) {
      const bar=Math.floor(n.tick/8),start=n.tick*tick;
      const breath=(n.tick+n.duration)%8===0;
      const answer=p.alternate===true&&bar%2===1;
      const dur=n.duration*tick-Math.min(tick*.42,breath?.126:.014);
      if(!lines[bar]) lines[bar]={start,text:"",end:0};
      const line=lines[bar];
      events.push({line:bar,k:line.text.length,start,dur});
      line.text+=(answer||n.rests&1||!n.strength||!p.lead)?"·":line.text.length?"唔":"嗯";line.end=start+dur;
      const add=(i,pitch,level,offset=0)=>{
        if(!level||n.rests&(1<<i)||!n.strength)return;
        const key=pitch+p.shift;
        voices[i].push({key,start:start+offset,dur:Math.max(.07,dur-offset),
          tick:n.tick,held:n.duration,f:frequency(key),vel:limit(Math.round(level*(n.levels?.[i]??n.strength)/100),1,127)});
      };
      if(!answer) {
        add(0,n.pitch,p.lead);
        add(1,n.lower,p.harmony,.012);
      }
      add(2,n.bass,p.backing,.002);
    }
    return {voices,timeline:{lines,events,total:32*tick+.2,sync:"beat"}};
  }
  function voice(mix,part,channel,p,seed) {
    let phase=0,lastPitch=0,noise=0;
    const rand=random(seed^((channel+2)*91));
    const tone={natural:1,soft:.62,bright:1.23,ballad:.88,bold:1.57}[p.singStyle]||1;
    const expression=p.feeling/100,air=p.breath/100;
    const speed=5.05+rand()*.71,extent=.00022*p.vibrato;
    const pad=channel===2;
    for(const n of part) {
      const a=Math.round(n.start*rate),b=Math.round((n.start+n.dur)*rate);
      const glide=pad?0:Math.min(.069,n.dur*.19);
      const target=n.f*(channel===1?.998:1);
      const from=lastPitch||target*.975;
      const gain=(pad?.21:channel?.31:.47)*n.vel/100;
      const motion=rand()*tau;
      for(let i=a;i<b;i++) {
        const t=(i-a)/rate,x=t/n.dur;
        const envelope=fade(t/(pad?.009:.033))*fade((b-i)/rate/(pad?.045:.041));
        let f=target,body;
        if (pad) {
          phase+=tau*f/rate;
          body=(Math.sin(phase)+.29*Math.sin(2*phase)+.14*Math.sin(4*phase))*Math.exp(-t*2.65);
        } else {
          if (t<glide) f=from+(target-from)*fade(t/glide);
          f*=1+extent*fade((t-.041)/.168)*Math.sin(tau*speed*t+motion);
          phase+=tau*f/rate;
          const s=Math.sin(phase),bright=tone*(.79+.17*Math.sin(3.2*x)-.12*x);
          const harmonic=.27*Math.sin(2*phase+.32)+.14*Math.sin(3*phase+.22)+.057*Math.sin(5*phase)+.021*Math.sin(7*phase);
          noise+=.31*((2*rand()-1)-noise);
          body=(s+bright*harmonic+air*noise*(.075+.51*Math.exp(-t*19)))*
            (1+expression*(.17*Math.sin(Math.PI*x)-.19*x));
        }
        mix[i]+=envelope*gain*body;
      }
      lastPitch=target;
    }
  }
  function encode(mix,room) {
    const wav=new ArrayBuffer(44+mix.length*2),out=new DataView(wav),env=[];
    const ascii=(n,s)=>Array.from(s).forEach((c,i)=>out.setUint8(n+i,c.charCodeAt(0)));
    const int=(n,v)=>out.setUint32(n,v,true),short=(n,v)=>out.setInt16(n,v,true);
    ascii(0,"RIFF");int(4,wav.byteLength-8);ascii(8,"WAVEfmt ");int(16,16);
    short(20,1);short(22,1);int(24,rate);int(28,rate*2);short(32,2);short(34,16);
    ascii(36,"data");int(40,mix.length*2);
    let energy=0;
    for(let i=0;i<mix.length;i++) {
      if (room) mix[i]+=(.0027*(mix[i-1303]||0)+.0019*(mix[i-2069]||0))*room;
      const sample=.94*Math.tanh(mix[i]*1.25)*fade((mix.length-i)/1000);
      short(44+i*2,Math.round(32767*sample));
      energy+=sample*sample;
      if ((i+1)%960===0) {env.push(Math.sqrt(energy/960));energy=0;}
    }
    return {wav,env};
  }
  function midi(voices,bpm) {
    const out=[],text=t=>Array.from(t,s=>s.charCodeAt(0));
    const long=v=>[v>>>24,(v>>>16)&255,(v>>>8)&255,v&255];
    function time(v) {
      const a=[v&127];
      while ((v>>=7)>0) a.unshift((v&127)|128);
      return a;
    }
    const write=(bytes,tail=0)=>{
      bytes.push(...time(tail),255,47,0);
      out.push(...text("MTrk"),...long(bytes.length),...bytes);
    };
    out.push(...text("MThd"),...long(6),0,1,0,voices.length+1,1,224);
    write([0,255,81,3,...long(Math.round(6e7/bpm)).slice(1),0,255,88,4,4,2,24,8]);
    voices.forEach((part,c)=>{
      const name=text(["Lead","Harmony","Backing"][c]);
      const bytes=[0,255,3,name.length,...name,0,192+c,[53,52,0][c]];
      let prev=0;
      for(const note of part) {
        const start=note.tick*240,duration=Math.max(1,Math.round(note.dur*bpm*8));
        bytes.push(...time(start-prev),144+c,note.key,note.vel,...time(duration),128+c,note.key,0);
        prev=start+duration;
      }
      write(bytes,32*240-prev);
    });
    return Uint8Array.from(out).buffer;
  }
  self.onmessage=({data:{seed,score,prefs}})=>{
    if (!(prefs.bpm>=55&&prefs.bpm<=175&&Math.abs(prefs.shift)<=12)) throw Error("range");
    score=score||compose(seed,prefs);
    validate(score);
    const {voices,timeline}=arrange(score,prefs);
    if(!voices.some(v=>v.length))throw Error("all muted");
    const mix=new Float32Array(Math.ceil(rate*timeline.total));
    for(let i=0;i<voices.length;i++) voice(mix,voices[i],i,prefs,score.seed);
    const {wav,env}=encode(mix,prefs.room);
    const notes=midi(voices,prefs.bpm);
    self.postMessage({score,prefs,timeline,wav,midi:notes,env},[notes,wav]);
  };
})();
