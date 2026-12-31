/* Local humming instrument. Numeric score and validated phonetic cues only. There is no audio
   input, song lookup or external model. One beat clock drives the score,
   PCM mix, syllable cues and multi-track MIDI. The same score is retained
   for edits and changes of tempo, so transposition never changes the tune. */
"use strict";
(() => {
  const rate=24000, tau=2*Math.PI, limit=(x,min,max)=>Math.max(min,Math.min(x,max));
  const frequency=n=>440*Math.pow(2,(n-69)/12);
  const fade=t=>t<=0?0:t>=1?1:Math.sin(t*Math.PI*.5)**2;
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
  // Only canonical practice sounds and short phonetic tokens enter the
  // timeline and MIDI. A value of 17 follows the transposed MIDI key.
  const pronunciation=/^(?:(?:hm|m|ng|(?:gw|kw|ng|[bpmfdtnlgkhwzcsj])?(?:a(?:a?[iumnptk]|a?ng|a)?|e(?:[ikntu]|ng|o[int])?|i(?:[kmnptu]|ng)?|o(?:e(?:k|ng)?|[ikntu]|ng)?|u(?:[iknt]|ng)?|yu[nt]?))[1-6]|ng|n|m|(?:[bpmfdtnlgkhjqxrzcsywv]|sh|ch|zh|ts|ng|kh|th|ph|[kgbpmnhdr]y)?[aiueov]{1,3}(?:ng|[nmrlptk])?)$/;
  const english=/^[bcdfghjklmnprstvwyz]{0,3}(?:A[AEHOWY]|E[HRY]|I[HY]|O[WY]|U[HW])[012][bcdfghjklmnprstvwyz]{0,7}$/;
  const symbols="·啊咿嗚欸喔啦咪呢哆唻發嗦西噠嚕哪";
  const phones=["","a","i","u","e","o","la","mi","ne","do","re","fa","so","si","ta","lu","na"];
  const fixedDo=[9,9,10,10,7,11,11,12,12,6,6,13];
  function syllableId(n,i,key) {
    const id=n.syllables?.[i];
    return id===17?fixedDo[key%12]:id||0;
  }
  function validate(score) {
    let at=0;
    if (!Array.isArray(score.notes)||score.notes.length>256||!Number.isInteger(score.seed)) throw Error("score");
    for(const n of score.notes) {
      if(n.tick!==at||!Number.isInteger(n.duration)||n.duration<1||n.duration>8||
        Math.floor(n.tick/8)!==Math.floor((n.tick+n.duration-1)/8)) throw Error("beat");
      for(const k of ["pitch","lower","bass"]) if(!Number.isInteger(n[k])||n[k]<30||n[k]>88) throw Error("note");
      if (!Number.isInteger(n.strength)||n.strength<0||n.strength>127) throw Error("velocity");
      if(n.rests!=null&&(!Number.isInteger(n.rests)||n.rests<0||n.rests>7))throw Error("rest");
      if(n.levels!=null&&(!Array.isArray(n.levels)||n.levels.length!==3||
        !n.levels.every(x=>Number.isInteger(x)&&x>=1&&x<=127)))throw Error("level");
      if(n.syllables!=null&&(!Array.isArray(n.syllables)||n.syllables.length!==2||
        ![n.syllables[0],n.syllables[1]].every(x=>Number.isInteger(x)&&x>=0&&x<=17)))throw Error("syllable");
      if(n.readings!=null&&(!Array.isArray(n.readings)||n.readings.length!==2||
        ![n.readings[0],n.readings[1]].every(x=>x===""||typeof x==="string"&&
          (x.length<=7&&pronunciation.test(x)||x.length<=13&&english.test(x)))))
          throw Error("reading");
      at+=n.duration;
    }
    if (!at||at%32||at>256) throw Error("length");
  }
  function arrange(score,p) {
    const tick=30/p.bpm,voices=[[],[],[]],lines=[],events=[];
    const syllable=({round:"嗚",open:"啊"})[p.humColor];
    for (const n of score.notes) {
      const bar=Math.floor(n.tick/8),start=n.tick*tick;
      const breath=(n.tick+n.duration)%8===0;
      const answer=p.alternate===true&&bar%2===1;
      const dur=n.duration*tick-Math.min(tick*.42,breath?.126:.014);
      if(!lines[bar]) lines[bar]={start,text:"",end:0};
      const line=lines[bar];
      const id=syllableId(n,0,n.pitch+p.shift);
      const cue=!(n.rests&1)&&n.strength?n.readings?.[0]||(id?symbols[id]:""):"";
      events.push({line:bar,k:line.text.length,start,dur,cue});
      line.text+=(answer||n.rests&1||!n.strength||!p.lead)?"·":cue&&n.readings?.[0]?cue+" ":cue||syllable||(line.text.length?"唔":"嗯");
      line.end=start+dur;
      const add=(i,pitch,level,offset=0)=>{
        if(!level||n.rests&(1<<i)||!n.strength)return;
        const key=pitch+p.shift;
        const phone=i===2?"":n.readings?.[i]||phones[syllableId(n,i,key)];
        voices[i].push({key,phone,start:start+offset,dur:Math.max(.07,dur-offset),
          tick:n.tick,held:n.duration,f:frequency(key),vel:limit(Math.round(level*(n.levels?.[i]??n.strength)/100),1,127)});
      };
      if(!answer) {
        add(0,n.pitch,p.lead);
        add(1,n.lower,p.harmony,.012);
      }
      add(2,n.bass,p.backing,.002);
    }
    return {voices,timeline:{lines,events,total:lines.length*8*tick+.2,sync:"beat"}};
  }
  // A group performance assigns the existing melody and lower part by
  // bar. Each singer has an independent oscillator and breath envelope,
  // but shares the beat clock. The export contains only numbered parts.
  function ensemble({mode,cast},arrangement) {
    if(!["relay","duet","choir"].includes(mode)||!Array.isArray(cast)||cast.length<2||cast.length>4)
      throw Error("ensemble");
    const count=cast.length;
    for(const patch of cast) {
      if(!patch||!["nasal","round","open"].includes(patch.humColor)||
         !["natural","soft","bright","ballad","bold"].includes(patch.singStyle)||
         ![patch.feeling,patch.breath,patch.vibrato].every(v=>Number.isInteger(v)&&v>=0&&v<=100))
        throw Error("patch");
    }
    const {voices:[lead,lower,backing],timeline}=arrangement;
    const voices=cast.map(()=>[]);
    const width=mode==="relay"?1:mode==="duet"?2:count;
    for(let bar=0;bar<timeline.lines.length;bar++) {
      const line=timeline.lines[bar];
      line.parts=[];
      for(let lane=0;lane<width;lane++) {
        const singer=(bar+lane)%count,part=voices[singer];
        const keys=lane%2?lower:lead;
        const shift=lane===2?-12:lane===3?12:0;
        const volume=[1,.72,.53,.34][lane];
        const delay=lane<2?0:.009*(lane-1);
        const start=part.length;
        for(const note of keys) {
          if(Math.floor(note.tick/8)!==bar)continue;
          const key=note.key+shift;
          part.push({...note,key,f:frequency(key),vel:Math.max(1,Math.round(note.vel*volume)),
            start:note.start+delay,dur:note.dur-delay});
        }
        if(part.length>start)line.parts.push(singer);
      }
    }
    voices.push(backing);
    return {voices,timeline};
  }
  // Additive source/filter hum. Interpolate from a closed nasal onset
  // into a vowel's resonances. No sample, pitch trace, voiceprint or
  // singer is loaded. Limit the upper partial for glide and vibrato.
  // Approximate vowel formants in Hz. Keep a pitched fundamental, including
  // where a high register leaves few harmonics under the first formant.
  const vowels={
    a:[790,1230,2780],i:[300,2250,3000],u:[345,785,2310],
    e:[490,1920,2580],o:[500,905,2490],v:[305,1670,2190],
    AA:[730,1090,2440],AE:[660,1720,2410],AH:[640,1190,2390],
    AX:[495,1480,2490],AO:[570,840,2410],EH:[530,1840,2480],
    ER:[490,1350,1690],IH:[390,1990,2550],IY:[275,2290,3020],
    UH:[440,1020,2240],UW:[300,870,2240]
  };
  function resonances(from,to,color,channel,phone) {
    const peaks=phone&&(vowels[phone]||vowels[phone.at(-1)]);
    const count=limit(Math.floor(10400/Math.max(from,to)),1,14);
    const closed=new Float32Array(count+1),change=new Float32Array(count+1);
    const scale=channel===1?.94:1.03;
    const bell=(f,center,width)=>1/(1+((f-center*scale)/width)**2);
    const amount=color==="open"?1:color==="round"?.65:.38;
    let sum=0;
    for(let h=2;h<=count;h++) {
      const f=to*h;
      const tone=(1.05+amount*.24)*h**-1.52;
      // A notch over the low oral cavity and a broad upper nasal peak.
      const nasal=(.42+1.1*bell(f,295,100)+1.3*bell(f,1130,196)+.84*bell(f,2440,233))*
        (1-.69*bell(f,675,160));
      const open=peaks ? .35+2.52*bell(f,peaks[0],118)+3.62*bell(f,peaks[1],146)+2.21*bell(f,peaks[2],184):
        color==="open"?.55+2.25*bell(f,765,141)+1.88*bell(f,1280,135)+1.35*bell(f,2770,181):
        color==="round"?.52+1.83*bell(f,385,116)+1.94*bell(f,890,154)+.85*bell(f,2350,196):
        .45+1.4*bell(f,336,110)+1.36*bell(f,1050,180)+.76*bell(f,2450,213);
      // Avoid an octave jump when the second harmonic happens to land
      // right on a vowel peak, particularly on transposed high notes.
      const ceiling=(peaks ? .61 : color==="open"?.55:.33)*(2/h);
      const gain=Math.min(ceiling,tone*open);
      closed[h]=Math.min(ceiling,tone*nasal);
      change[h]=gain-closed[h];
      sum+=gain*gain;
    }
    return {count,closed,change,gain:1/Math.sqrt(1+.68*sum)};
  }
  const glides={AW:["AA","UH"],AY:["AA","IH"],EY:["EH","IY"],OW:["AO","UH"],OY:["AO","IH"]};
  function articulate(phone) {
    const en=phone&&/^([a-z]*)([A-Z]{2})([012])([a-z]*)$/.exec(phone);
    if(en){
      const [,head,core,stress,tail]=en;
      const [vowel,end]=glides[core]||[core==="AH"&&stress==="0"?"AX":core];
      const onset=head.match(/^(?:sh|th|dh|ch|zh|.)/)?.[0]||"";
      const lead=head.endsWith("w")?"u":head.endsWith("y")?"i":head.endsWith("r")?"ER":"";
      return {onset,vowel,lead,end,tail,stress:+stress};
    }
    if(/[1-6]$/.test(phone))phone=phone.slice(0,-1).replace(/^hm$/,"m").replace(/^([gk])w/,"$1u")
      .replace(/^j/,"y").replace(/yu/,"v").replace(/aa/,"a").replace(/oe|eo/,"e");
    if(!phone||phone==="n"||phone==="m"||phone==="ng")
      return {onset:"",vowel:"",tail:"",hum:!!phone};
    const [,start,core,tail]=phone.match(/^(v(?=[aiueo])|[^aiueov]*)([aiueov]+)(.*)$/);
    const onset=start.replace(/y$/,"");
    const glide=start.endsWith("y")?"i":start==="w"?"u":"";
    const peak=core.length===3?1:core[0]==="i"||core[0]==="u"?core.length-1:0;
    return {onset,vowel:core[peak],lead:glide||core.slice(0,peak),end:core.slice(peak+1),tail};
  }
  function partials(s,c,tract,open,entry,exit,fromLead,toEnd){
    let prev=0,current=s,harmonic=0;
    // sin(k*t) = 2*cos(t)*sin((k-1)*t) - sin((k-2)*t)
    for(let h=2;h<=tract.count;h++) {
      const next=c*current-prev;
      let change=tract.change[h];
      if(fromLead)change+=fromLead*(entry.change[h]-change);
      if(toEnd)change+=toEnd*(exit.change[h]-change);
      harmonic+=next*(tract.closed[h]+open*change);
      prev=current;current=next;
    }
    return harmonic;
  }
  function voice(mix,part,channel,p,seed) {
    let phase=0,lastPitch=0,noise=0,airLow=0,lastEnd=-1;
    const rand=random(seed^((channel+2)*91));
    const tone={natural:1,soft:.62,bright:1.23,ballad:.88,bold:1.57}[p.singStyle]||1;
    const expression=p.feeling/100,air=p.breath/100;
    const speed=5.05+rand()*.71,extent=.00022*p.vibrato;
    const pad=channel===2;
    const color=channel?p.harmonyColor:p.humColor;
    for(const n of part) {
      const a=Math.round(n.start*rate),b=Math.round((n.start+n.dur)*rate);
      const glide=pad?0:Math.min(.069,n.dur*.19);
      const target=n.f*(channel===1?.998:1);
      const legato=n.start-lastEnd<.08;
      const from=legato&&lastPitch?lastPitch:target*.975;
      lastEnd=n.start+n.dur;
      // Small expressive bends centred on the composed pitch. Tone
      // digits are phonetic cues only and never change the MIDI note.
      const shape=articulate(n.phone);
      const stress=shape.stress==null?1:[.83,1.09,.97][shape.stress];
      const bend=shape.stress==null&&({2:.022,4:-.017,5:.014})[n.phone?.at(-1)]||0;
      const tract=!pad&&resonances(from,target,color,channel,shape.vowel);
      const entry=shape.lead&&resonances(from,target,color,channel,shape.lead);
      const exit=shape.end&&resonances(from,target,color,channel,shape.end);
      const clipped=shape.stress==null?/^[ptk]$/.test(shape.tail):/[ptkbdg]$/.test(shape.tail);
      const release=shape.stress!=null&&/(?:[szfv]|sh|th|ch|j)$/.test(shape.tail);
      const sibilant=release&&/[sz]$/.test(shape.tail);
      // Consonants occupy a fraction of this note's time, never adding
      // latency or drifting relative to the other parts, lyrics or MIDI.
      const onset=shape.onset;
      const edge=onset?Math.min(n.dur*.28,({l:.034,m:.064,n:.052,d:.023,r:.017,f:.072,
        s:.081,t:.038,p:.046,b:.031,g:.032,k:.049,sh:.085,h:.066,ch:.078})[onset]||.057):0;
      const fricative=/^(?:s|sh|f|h|x|z|c|q|zh|ch|ts|th|j)$/.test(onset)||shape.stress!=null&&/^(?:v|dh)$/.test(onset);
      const plosive=/^(?:t|d|b|p|k|g|ph|kh)$/.test(onset);
      const attack=(fricative||plosive) ? .005 : legato?.016:.037;
      const gain=(pad?.21:channel?.31:.47)*n.vel/100*stress;
      const motion=rand()*tau;
      // Give both hot loops a chance to tier up even for a single short phrase.
      const atSample=i=> {
        const t=(i-a)/rate,x=t/n.dur;
        const envelope=fade(t/(pad?.009:attack))*fade((b-i)/rate/(pad?.045:.029));
        let f=target,body;
        if (pad) {
          phase+=tau*f/rate;
          body=(Math.sin(phase)+.29*Math.sin(2*phase)+.14*Math.sin(4*phase))*Math.exp(-t*2.65);
        } else {
          if (t<glide) f=from+(target-from)*fade(t/glide);
          f*=1+extent*fade((t-.041)/.168)*Math.sin(tau*speed*t+motion);
          if(bend)f*=1+bend*(fade(x)*1.6-1);
          phase+=tau*f/rate;
          const s=Math.sin(phase),c=2*Math.cos(phase);
          const open=shape.hum?0:n.phone?fade((t-edge*.56)/(edge?.037:.022))*fade((1-x)*(shape.tail?4:8)):
            fade(t/(legato?.052:.105))*fade((1-x)*5);
          const fromLead=entry?1-fade((t-edge)/Math.min(.11,n.dur*.32)):0;
          const toEnd=exit?fade((x-.57)*3.6):0;
          const harmonic=partials(s,c,tract,open,entry,exit,fromLead,toEnd);
          const white=2*rand()-1;
          noise+=.39*(white-noise);
          airLow+=.18*(noise-airLow);
          const bright=tone*(.75+.24*open-.16*x);
          const airFlow=air*(noise-airLow)*(.082+(legato?.15:.56)*Math.exp(-t*17));
          body=((s+bright*harmonic)*tract.gain+airFlow)*
            (1+expression*(.17*Math.sin(Math.PI*x)-.19*x));
          if(edge&&t<edge) {
            const u=t/edge;
            if(fricative||plosive) {
              const hiss=fricative ?
                onset==="s"?(white-noise)*.48:onset==="f"?(noise-airLow)*.53:
                onset==="h"?noise*.41:(white-airLow)*.35*(onset.length===2?fade(u*4):1):
                (white-noise)*("dbg".includes(onset)?.34:.61)*Math.exp(-u*4.5);
              const transition=fade((u-.45)/.55);
              body=hiss*(1-transition)+body*transition;
            } else if(onset==="r") body*=1-.86*Math.sin(Math.PI*u)**2;
            else body*=1-(onset==="m"?.64:onset==="n"?.47:.27)*(1-fade(u));
          }
          if(shape.tail) {
            const close=fade((x-.72)*5);
            const end=clipped?0:shape.tail==="ng"?.39:shape.tail==="m"?.32:.53;
            body*=1-(1-end)*close;
            if(release&&x>.72)body+=(sibilant?(white-noise)*.29:(noise-airLow)*.41)*
              fade((x-.72)*6)*fade((1-x)*14);
          }
        }
        mix[i]+=envelope*gain*body;
      };
      for(let i=a;i<b;i++)atSample(i);
      lastPitch=target;
    }
  }
  // Three gain-compensated biquads (low shelf, bell, high shelf).
  // All filter history is local to this render. A neutral preset bypasses
  // the DSP entirely, preserving older scores sample for sample.
  function equalize(mix,band,db) {
    if(!db)return;
    const A=10**(db/40),w=tau*[250,1250,4200][band]/rate;
    const c=Math.cos(w),s=Math.sin(w),u=A+1,v=A-1;
    let b0,b1,b2,a0,a1,a2;
    if(band===1) {
      const alpha=s/(2*.86);
      b0=1+alpha*A;b1=-2*c;b2=1-alpha*A;
      a0=1+alpha/A;a1=b1;a2=1-alpha/A;
    } else {
      const sign=band===0?-1:1;
      const beta=Math.sqrt(2*A)*s;
      b0=A*(u+sign*v*c+beta);b1=-2*A*(u*c+sign*v);b2=A*(u+sign*v*c-beta);
      a0=u-sign*v*c+beta;a1=-2*(u*c-sign*v);a2=u-sign*v*c-beta;
    }
    b0/=a0;b1/=a0;b2/=a0;a1/=a0;a2/=a0;
    let h1=0,h2=0;
    for(let i=0;i<mix.length;i++) {
      const x=mix[i],y=b0*x+h1;
      h1=b1*x-a1*y+h2;h2=b2*x-a2*y;
      mix[i]=y;
    }
  }
  function master(mix,p) {
    const bands=[p.lowDb,p.midDb,p.highDb];
    for(let i=0;i<bands.length;i++) {
      const db=bands[i]??0;
      if(!Number.isInteger(db)||Math.abs(db)>9)throw Error("equalizer");
      equalize(mix,i,db);
    }
    const amount=p.compress??0;
    if(!Number.isInteger(amount)||amount<0||amount>100)throw Error("compressor");
    if(!amount)return;
    // Peak envelope, 6 ms attack / 135 ms release, up to 4:1. Deliberately
    // no automatic makeup gain. Keep the same output limiter on both buses.
    const attack=1-Math.exp(-1/(.006*rate)),release=1-Math.exp(-1/(.135*rate));
    const reduction=1-1/(1+3*amount/100),knee=.18;
    let gain=1;
    for(let i=0;i<mix.length;i++) {
      const peak=Math.abs(mix[i]);
      const want=peak>knee?(knee/peak)**reduction:1;
      gain+=(want-gain)*(want<gain?attack:release);
      mix[i]*=gain;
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
  function midi(voices,bpm,bars,group=false) {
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
    const meta=[0,255,81,3,...long(Math.round(6e7/bpm)).slice(1),0,255,88,4,4,2,24,8];
    // Numbered markers keep section boundaries discoverable in a DAW,
    // without writing the song or singer's name into the file.
    if(bars>4)for(let i=0;i<bars;i+=4){
      const label=text("Part "+(i/4+1));
      meta.push(...time(i?32*240:0),255,6,label.length,...label);
    }
    write(meta,bars>4?32*240:0);
    voices.forEach((part,c)=>{
      const backing=c===voices.length-1;
      const name=text(backing?"Backing":group?"Vocal "+(c+1):["Lead","Harmony"][c]);
      const bytes=[0,255,3,name.length,...name,0,192+c,backing?0:53-c%2];
      let prev=0;
      for(const note of part) {
        const start=note.tick*240,duration=Math.max(1,Math.round(note.dur*bpm*8));
        bytes.push(...time(start-prev));
        if(note.phone)bytes.push(255,5,note.phone.length,...text(note.phone),0);
        bytes.push(144+c,note.key,note.vel,...time(duration),128+c,note.key,0);
        prev=start+duration;
      }
      write(bytes,bars*8*240-prev);
    });
    return Uint8Array.from(out).buffer;
  }
  self.onmessage=({data:{seed,score,prefs,compare=false,choir}})=>{
    if (!(prefs.bpm>=55&&prefs.bpm<=175&&Number.isInteger(prefs.shift)&&Math.abs(prefs.shift)<=12)) throw Error("range");
    score=score||compose(seed,prefs);
    validate(score);
    const arrangement=arrange(score,prefs);
    const {voices,timeline}=choir?ensemble(choir,arrangement):arrangement;
    if(!voices.some(v=>v.length))throw Error("all muted");
    const mix=new Float32Array(Math.ceil(rate*timeline.total));
    for(let i=0;i<voices.length;i++) {
      if(choir&&i<choir.cast.length)voice(mix,voices[i],0,choir.cast[i],score.seed^(i*7919));
      else voice(mix,voices[i],choir?2:i,prefs,score.seed);
    }
    // Both comparison tracks use the exact same synthesized samples.
    // No extra synthesis, microphone or second clock is involved.
    const dry=compare===true?encode(mix,0).wav:null;
    master(mix,prefs);
    const {wav,env}=encode(mix,prefs.room);
    const notes=midi(voices,prefs.bpm,timeline.lines.length,!!choir);
    self.postMessage({score,prefs,timeline,wav,midi:notes,env,...dry&&{dry}},dry?[notes,wav,dry]:[notes,wav]);
  };
})();
