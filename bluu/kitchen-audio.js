'use strict';
/* Original kitchen Foley. Each row contains start, length, contact peak and
   relative gain. One compressed track works offline in both app packages.
   The score is in story seconds and is also used for the film soundtrack.
   It never touches the wall clock timer, health data or refrigerator. */
const KitchenFoley=window.KitchenFoley=(()=>{
 const table={"fridge":[0.18,0.998,0.1688,0.198],"basket":[1.327,2.088,0.3138,0.322],"chopA":[3.564,0.545,0.1549,0.152],"chopB":[4.258,0.559,0.1223,0.15],"chopC":[4.966,0.452,0.102,0.146],"chopD":[5.567,0.66,0.209,0.16],"tapA":[6.376,0.35,0.2059,0.139],"tapB":[6.875,0.262,0.124,0.123],"tapC":[7.286,0.781,0.1387,0.138],"sprinkle":[8.216,3.133,0.6507,0.281],"lid":[11.498,1.058,0.5409,0.23],"drawer":[12.705,1.511,0.5361,0.267],"plate":[14.365,0.874,0.147,0.163],"pour":[15.388,3.972,0.3361,0.36],"fry":[19.509,6.747,0.78,0.52],"simmer":[26.405,6.501,0.2371,0.48],"steam":[33.055,6.316,0.7907,0.43],"apron":[39.52,1.784,0.6743,0.303],"steps":[41.453,2.27,0.3531,0.221],"paper":[43.872,2.469,0.5204,0.246],"stir":[46.49,4.005,0.2557,0.39],"latch":[50.644,1.004,0.5365,0.243],"camera":[51.797,1.136,0.2267,0.217],"spoon":[53.082,2.014,0.742,0.278],"brush":[55.245,3.79,0.5842,0.237],"wipe":[59.184,3.04,0.2038,0.246],"plop":[62.373,1.082,0.0782,0.185]};
 const between=(a,n,b)=>Math.min(b,Math.max(a,n));
 const includes=(k,set)=>set.split(' ').includes(k);
 function score(d,clean=false){
   const out=[];
   const add=(name,at,level=1,speed=1,span=Infinity,offset=0)=>{
     const [begin,len,peak,vol]=table[name],from=Math.max(0,at),pad=(from-at)*speed;
     const duration=Math.min((len-offset-pad)/speed,span, (clean?9:d.sec)-from);
     if(duration<.031)return;
     out.push({name,at:from,duration,speed,offset:begin+offset+pad,gain:vol*level})
   };
   const touch=(name,at,amp=1,rate=1)=>add(name,at-table[name][2]/rate,amp,rate);
   // Only the quieter beds overlap. Offset and pitch alternate to avoid
   // hearing the exact same bubbles and crackles in the middle of a pan.
   const bed=(name,a,b,level)=>{
     let v=0;
     while(a<b-.23){
       const speed=.928+.031*((v*3+d.i)%5),offset=v%2?.375:0;
       const len=Math.min((table[name][1]-offset)/speed,b-a);
       add(name,a,level*(v%2?.91:1),speed,len,offset);
       if(b-a<=len+.01)break;
       a+=len-.302;v++
     }
   };
   if(clean){
     touch('plate',.84,.83,1.1);
     add('pour',1.41,.59,1.074);
     add('brush',1.901,.721,1.202,2.824);
     touch('plop',3.173,.682,.915);
     add('wipe',5.57,.816,1.17,2.513);
     touch('plate',5.852,.81,.95);
     touch('drawer',7.9,.58,1.13);
     return out.sort((a,b)=>a.at-b.at)
   }
   d.segments.forEach(s=>{
     if(s.j<2||s.j>3)return;
     const type={steam:'steam',wok:'fry',clay:'simmer',bake:'fry',stew:'simmer'}[d.pan]||'simmer';
     let volume=({steam:.39,wok:.64,bake:.32,stew:.51,clay:.52})[d.pan]||.5;
     bed(type,s.start+.025,s.end-.015,volume*(s.j===3?.78:1))
   });
   for(const b of d.beats){
     const {motion:k,j,start:a,end:z}=b,h=z-a,p=x=>a+h*x;
     const v=.97+.02*((d.i+b.first)%5);
     if(k==='cap'){
       add('apron',p(.132),.783,.968);
       add('apron',p(.647),.48,1.181,1.434)
     }else if(k==='walk'||k==='carry'&&h>8){
       for(let i=p(.1);i<p(.76);i+=2.51) add('steps',i,.642,v,Math.min(2.02,z-i))
     }else if(includes(k,'wrap fold')){
       add('paper',p(.128),.768,.948);
       if(h>5)add('paper',p(.611),.57,1.067)
     }else if(k==='photo'){
       touch('camera',p(.284),1.228,v)
     }else if(k==='fridge'){
       touch('fridge',p(.071),1.22);
       touch('basket',p(.415),.72,v);
       touch('drawer',p(.737),.68,1.24)
     }else if(includes(k,'score chop slice cut split cube wedge carve')){
       // director() places the paw at its lowest point when sin(8t) = 0.
       // Sound each impact during the corresponding cut; keep a little
       // space in the centre of very long sequences.
       const unit=Math.PI/8,st=Math.ceil(p(.148)/unit),stop=Math.floor(p(.829)/unit);
       for(let i=st;i<=stop;i++){
         const n=i-st;
         if(n%9===7||n%9===8)continue;
         const type='chop'+'ABCD'[(d.i+i)%4];
         touch(type,i*unit,.665+.081*((i+1)%4),.96+.016*(i%7))
       }
     }else if(includes(k,'sauce amber sweet glaze broth redbroth waterfall thick gloss')){
       bed('pour',p(.137),p(.922),k==='waterfall'?1.05:.804)
     }else if(includes(k,'sesame pepper garlic dust rice leaf spice')){
       add('sprinkle',p(.195),k==='leaf'?.42:.684,v,Math.min(3.06,h*.62));
       if(h>11) add('sprinkle',p(.664),.443,v*1.18,h*.205,.698)
     }else if(k==='cover'||k==='steam'&&d.pan==='steam'){
       touch('lid',p(k==='steam'?.76:.637),.884,v);
       if(k==='cover')add('steam',p(.666),.146,1.094,h*.329)
     }else if(k==='open'||k==='puff'){
       const when=k==='puff'?.64:.182;
       touch(d.pan==='bake'?'drawer':'lid',p(when),.683,v);
       add('steam',p(when+.007),.472,v,h*(1-when))
     }else if(k==='oven'){
       touch('drawer',p(.352),.812,.86);
       touch('latch',p(.735),.83,.987)
     }else if(includes(k,'wok toss stirfry')){
       const unit=2*Math.PI/3.971;
       for(let i=Math.ceil(p(.085)/unit-.497);(i+.497)*unit<p(.926);i++){
         const t=(i+.497)*unit;
         touch('tap'+'ABC'[i%3],t,.75+.084*(i%3),.87+.04*(i%4));
         add('fry',t-.112,.443,v,.884,(i%4)*1.25)
       }
     }else if(includes(k,'mix stir ladle caramel brush heavy scoop nest slide place clear roll')){
       if(includes(k,'mix stir ladle caramel heavy scoop clear')){
         add('stir',p(.108),.756,v,h*.383);
         if(h>9)add('stir',p(.57),.653,v*.915,h*.362)
       }else if(k==='brush')add('wipe',p(.147),.528,v,h*.53);
       for(let i=0,at=p(.164);at<p(.886);i++,at+=k==='mix'?1.28:2.35)
         touch((k==='roll'?'chop':'tap')+'CBA'[(d.i+i)%3],at,k==='roll'?.35:.606,v-(i%3)*.072)
     }else if(j===0||j===1){
       const basket=includes(k,'carry walk basket line cap wrap fold rack mitt');
       touch(basket?'basket':'plate',p(basket?.209:.266),k==='cap'?.419:.721,v);
       if(h>8.08&&k!=='cap')touch(basket?'plate':'basket',p(.77),.522,1.043*v)
     }else if(j===4){
       touch('plate',p(.347),.866,v);
       if(h>7.5)touch('tapB',p(.774),.514,v)
     }else if(j===3&&includes(k,'lapse peek')){
       touch('lid',p(.237),.505,v)
     }else if(includes(k,'mushroom shell float jelly swell soft curl')){
       add(d.pan==='wok'?'fry':'simmer',p(.18),.353,v,h*.564);
       if(includes(k,'mushroom float jelly'))touch('plop',p(.39),.588,v)
     }
   }
   const s=d.segments[5];
   if(s){
     const h=s.end-s.start;
     touch('plate',s.start+.282*h,.636,1.115);
     add('spoon',s.start+.376*h,.623,.961,Math.min(1.57,h*.211));
     touch('tapB',s.start+.499*h,.489,.948);
     touch('plate',s.start+.937*h,.731,.896)
   }
   return out.sort((a,b)=>a.at-b.at)
 }
 // The look-ahead queue uses context time. Rendering can drop frames on
 // slower devices without replaying impacts. A new transport position
 // invalidates every outstanding source, even ones scheduled in the future.
 const api={
   table,score,buffer:null,pending:null,failed:false,muted:false,voices:new Set(),track:null,delay:0,
   enabled(c){
     return !!(c?.active&&(c.playing||c.hands?.active)&&!c.seeking&&!c.inspecting&&!this.muted&&
       Snd.on&&Snd.c?.state==='running'&&!document.hidden)
   },
   async load(){
     if(this.buffer||this.failed||!Snd.c)return;
     if(this.pending)return this.pending;
     this.pending=(async()=>{
       try{
         if(window.BluuPacks&&!BluuPacks.ready('foley'))await BluuPacks.load('foley');
         const path=bluuAsset('audio/kitchen.mp3');
         let binary;
         if(path.startsWith('data:')){
           const str=atob(path.slice(path.indexOf(',')+1));
           const x=new Uint8Array(str.length);
           for(let i=0;i<x.length;i++)x[i]=str.charCodeAt(i);
           binary=x.buffer
         }else{
           const req=await fetch(path);
           if(!req.ok)throw new Error('Kitchen audio unavailable');
           binary=await req.arrayBuffer()
         }
         const buf=await Snd.c.decodeAudioData(binary);
         if(Math.abs(buf.duration-63.604)>.092)throw new Error('Kitchen audio truncated');
         // Some decoders keep the encoder's initial padding. Locate the
         // sharp initial pop once, so that utensil impacts stay in phase.
         const samples=buf.getChannelData(0);
         let peak=0;
         for(let i=0;i<buf.sampleRate*.7;i++)if(Math.abs(samples[i])>Math.abs(samples[peak]))peak=i;
         this.delay=between(-.03,peak/buf.sampleRate-table.fridge[0]-table.fridge[2],.038);
         this.buffer=buf
       }catch(e){this.failed=true}
     })();
     return this.pending
   },
   reset(){
     this.track=null;
     const t=Snd.c?.currentTime||0;
     for(const item of this.voices){
       const {source,volume}=item;
       try{
         if(t<item.start)source.stop(t);
         else{
           const g=volume.gain;
           if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);
           else{const value=g.value;g.cancelScheduledValues(t);g.setValueAtTime(value,t)}
           g.linearRampToValueAtTime(0,t+.025);
           source.stop(t+.028)
         }
       }catch{}
     }
     this.voices.clear()
   },
   timing(e,t,rate){
      const long=e.duration>1.74,unit=table[e.name];
      const scale=(long?Math.min(1.38,rate):between(.76,rate,1.28))*e.speed;
      const when=(e.at-t)/rate;
      const peak=long?0:Math.max(0,unit[0]+unit[2]-e.offset);
      // Keep the contact exactly on the paw even when limiting pitch shift
      // during slow motion and fast forward. Trim the pre-roll, not the hit.
      const pre=when+peak*(1/(rate*e.speed)-1/scale);
      const wait=Math.max(0,when,pre);
      const skip=long?Math.max(0,t-e.at)*e.speed:(wait-pre)*scale;
      const length=Math.min(when+e.duration/rate-wait,(e.duration*e.speed-skip)/scale);
      if(length<.025||!long&&skip>peak+.063)return null;
      return {scale,offset:e.offset+skip,wait,length,long}
   },
   render(e,t,now,rate){
      const ctx=Snd.c,part=this.timing(e,t,rate);
      if(!part)return;
      const {length,long,scale,wait}=part,start=now+wait,offset=part.offset+this.delay;
      const source=ctx.createBufferSource(),volume=ctx.createGain();
      source.buffer=this.buffer;source.playbackRate.value=scale;
      source.connect(volume);volume.connect(Snd.out);
      const g=volume.gain,v=e.gain*(rate>2?.688:1);
      const fadeIn=Math.min(long?.176:.008,length*.22),fadeOut=Math.min(long?.228:.044,length*.37);
      const end=start+length;
      g.setValueAtTime(0,start);
      g.linearRampToValueAtTime(v,start+fadeIn);
      g.setValueAtTime(v,end-fadeOut);
      g.linearRampToValueAtTime(0,end);
      const item={source,volume,start,end,name:e.name};
      this.voices.add(item);
      source.onended=()=>{source.disconnect();volume.disconnect();this.voices.delete(item)};
      source.start(start,offset);source.stop(end+.001)
   },
   sync(c){
     if(!this.enabled(c)){if(this.track||this.voices.size)this.reset();return}
     if(!this.buffer){if(!this.failed&&!this.pending)this.load();return}
     if(c.hands?.active)return; // Tabletop gestures fire individual cues, not the soundtrack.
     const now=Snd.c.currentTime,t=c.time,rate=c.rate;
     let q=this.track;
     if(!q||q.d!==c.d||q.rate!==rate||q.clean!==c.clean||Math.abs((q.pos-t)/rate+now-q.origin)>.124){
       this.reset();
       const events=score(c.d,c.clean);
       q=this.track={d:c.d,clean:c.clean,rate,pos:t,origin:now,events,next:0}
     }
     while(q.next<q.events.length&&q.events[q.next].at<t+1.85*rate){
       const e=q.events[q.next++];
       if(e.at+e.duration>=t+.016)this.render(e,t,now,rate)
     }
   }
 };
 if(typeof document!=='undefined'){
   document.addEventListener('visibilitychange',()=>{
     if(document.hidden)api.reset();
     if(window.BluuCooking?.active)BluuCooking.lastClock=null
   });
   window.addEventListener('pagehide',()=>api.reset())
 }
 return api
})();
