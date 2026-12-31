// Local intent and rendering conformance. The worker test uses its own
// procedural score in memory. No uploaded song, playback or provider.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const c={URL,document:{currentScript:{src:'https://localhost/asset.js'}}};c.window=c;c.parent=c;
const read=s=>readFileSync(new URL('../../os/call-'+s+'.js',import.meta.url),'utf8');
const ls=new Map();
c.localStorage={getItem:k=>ls.get(k),setItem:(k,v)=>ls.set(k,v),removeItem:k=>ls.delete(k)};
runInNewContext(read('language'),c);
runInNewContext(read('singing'),c);
const S=c.WarmthSinging,inspect=t=>S.intent(t,{active:true});
for(const t of ['你可以唱歌嗎？','我剛剛去唱歌','下次再唱','明天想聽你唱','不要唱','請翻譯「唱一段原創歌」','Can you sing?','OK','有沒有唱歌活動','嗯嗯','你唱得不錯','我想唱歌','我自己來','嗨','可以陪我聊天嗎','I like to sing']) {
  assert.equal(S.intent(t),null,t);
}
for (const [input,mode,language] of [
  ['唱一段原創日文歌。','song','ja-JP'],['哼一段吧','hum',''],['清唱一段原創中文歌曲','voice','zh-TW'],
  ['オリジナルの曲を歌って','song',''],['노래 불러줘','song',''],['Sing an original song in Korean','song','ko-KR'],
  ['Please hum a melody','hum',''],['想聽你唱粵語歌','song','yue-HK']
]){
  const val=S.intent(input);assert.equal(val?.kind,'sing',input);assert.equal(val.mode,mode);assert.equal(val.language,language);
}
for(const input of ['請唱一首《測試》','唱一首原版','Sing a cover song','哼一段原曲'])assert.equal(S.intent(input)?.kind,'protected',input);
for(const [t,action] of [
  ['繼續','resume'],['先停一下','pause'],['ちょっと 待 って。','pause'],['続け て。','resume'],['pause singing','pause'],['接著唱','resume'],['再唱一次','replay'],
  ['等一下，先不要唱了。','stop'],['不要唱了','stop'],['stop singing','stop'],['やめて','stop'],['잠깐만','pause'],
  ['唱慢一點','tune'],['可以唱慢一點嗎？','tune'],['降兩個半音','tune'],['升調','tune'],['switch to Japanese','language'],
  ['換成中文唱','language'],['120 BPM','tune']
]) assert.equal(inspect(t)?.kind,action,t);
assert.equal(inspect('降兩個半音').semitones,-2);
assert.equal(S.adjust(S.defaults,inspect('快一點')).bpm,99);
assert.equal(S.adjust(S.defaults,inspect('唱慢一點')).bpm,81);
assert.equal(S.request({singMode:'song'},'kk-KZ').language,undefined);
assert.ok(S.request({lead:0}).error);
assert.equal(S.request({topic:'雨後'}).topic,'雨後');
assert.ok(S.request({topic:'模仿原唱'}).error);
assert.equal(S.save('one',{singMode:'voice',shift:-88,handsFree:true}),true);
assert.equal(S.settings('one').shift,-12);
assert.equal(S.settings('two').handsFree,false);
c.YWIdn={isCurrent:()=>false};assert.equal(S.save('one',S.defaults),false);
let out;
const worker={self:{postMessage:v=>out=v},Math,Uint8Array,Float32Array,ArrayBuffer,DataView};
runInNewContext(read('score').replace('  function encode(', '  self.processBus=master;\n  function encode('),worker);
const render=(options={},score=null,compare=false)=>{
  worker.self.onmessage({data:{seed:10017,compare,prefs:{...S.validate(options),alternate:options.alternate===true},score}});
  const {wav,midi,env,timeline}=out;
  assert.ok(Buffer.from(midi).toString('ascii',0,4)==='MThd');
  assert.equal(new DataView(midi).getUint16(10,false),4);
  const wave=new DataView(wav);
  assert.equal(wave.getUint32(24,true),24000);assert.equal(wave.getUint16(34,true),16);
  assert.equal(wave.getUint32(40,true),wav.byteLength-44);
  assert.ok(Math.abs((wav.byteLength-44)/48000-timeline.total)<.001);
  assert.ok(Math.max(...env)<1&&Math.max(...env)>.04);
  assert.equal(timeline.lines.length,4*S.sections(out.score));
  assert.equal(timeline.events.length,out.score.notes.length);
  if(!score?.notes.some(n=>n.readings))assert.equal(timeline.lines.map(l=>l.text).join('').length,timeline.events.length);
  else for(const e of timeline.events)if(e.cue)assert.ok(timeline.lines[e.line].text.startsWith(e.cue,e.k));
  assert.ok(timeline.events.at(-1).start+timeline.events.at(-1).dur<timeline.total);
  return out;
};
const pitch=take=>{
  const ch=new Int16Array(take.wav,44);
  const n=take.timeline.events[0],a=Math.round(n.dur*.2*24000),b=Math.round(n.dur*.8*24000);
  let cross=0;
  for(let i=a;i<b;i++) if (ch[i]<=0&&ch[i+1]>0) cross++;
  return cross/(b-a)*24000;
};
const base={breath:0,vibrato:0,room:0};
const normal=render(base),up=render({...base,shift:12},normal.score);
const faster=render({...base,bpm:135},normal.score);
assert.ok(Math.abs(pitch(up)/pitch(normal)-2)<.05);
assert.ok(Math.abs(pitch(faster)/pitch(normal)-1)<.05);
assert.ok(Math.abs((normal.timeline.total-.2)/(faster.timeline.total-.2)-1.5)<.001);
assert.deepEqual(faster.score.notes,normal.score.notes);
// In KTV call-and-response, odd bars cue and even bars yield to the
// singer. No second audio clock or different melody is introduced.
const answer=render({...base,alternate:true},normal.score);
assert.deepEqual(answer.score,normal.score);
assert.equal(answer.timeline.total,normal.timeline.total);
const pcm=new Int16Array(answer.wav,44);
for(const [bar,line] of answer.timeline.lines.entries()) {
  const signal=pcm.subarray(Math.ceil(24000*line.start)+2,Math.floor(24000*line.end)-2);
  assert.equal(signal.some(x=>Math.abs(x)>20),bar%2===0);
  assert.equal(/^[·]+$/.test(line.text),bar%2===1);
}
const mix=render({harmony:65,backing:45,room:70});
assert.ok(mix.midi.byteLength>normal.midi.byteLength*1.55);
assert.throws(()=>render({},{seed:2,notes:[{tick:-1}]}));
console.log('✓ Singing commands, quote and title exclusion, account isolation, local score, PCM, pitch, tempo, mix and 4-track MIDI.');

const changes=structuredClone(normal.score);
const saved=structuredClone(changes.notes[0]);
assert.equal(S.edit(changes,0,1,"pitch",1),true);
assert.equal(S.edit(changes,0,2,"level",73),true);
assert.equal(S.edit(changes,0,0,"rest"),true);
assert.equal(S.muted(changes.notes[0],0),true);
assert.equal(S.muted(changes.notes[0],1),false);
assert.equal(changes.notes[0].lower,saved.lower+1);
assert.equal(changes.notes[0].pitch,saved.pitch);
assert.equal(changes.notes[0].levels[2],73);
assert.equal(S.edit(changes,0,0,"level",128),false);
assert.equal(S.edit(changes,0,0,"pitch",100),false);
const boundary=changes.notes.findIndex(x=>x.tick+x.duration===8);
assert.equal(S.edit(changes,boundary,1,"join"),false);
assert.equal(S.edit(changes,0,0,"join"),true);
assert.equal(changes.notes.length,normal.score.notes.length-1);
assert.equal(S.edit(changes,0,1,"split"),true);
assert.equal(changes.notes.length,normal.score.notes.length);
assert.equal(S.audible(changes,S.defaults),true);
const amended=render(base,changes);
const silentPrefix=amended.score.notes.slice(0,2).reduce((a,b)=>a+b.duration,0);
const start=Math.floor(silentPrefix*30/90*24000);
assert.ok(new Int16Array(amended.wav,44,start).every(x=>!x));
for(const n of changes.notes)n.rests=7;
assert.equal(S.audible(changes,S.defaults),false);
assert.throws(()=>render(base,changes),/all muted/);
changes.notes[0].levels=[1,0,0];
assert.throws(()=>render(base,changes),/level/);
console.log("✓ Three-part editor, invalid notes, untouched pitch, rests, grid boundaries and PCM cut points.");

// Vary the nasal, round and open resonances without altering the score.
// The fundamental must still be stronger than any of the next 4 peaks.
function spectrum(take) {
  const ch=new Int16Array(take.wav,44),duration=take.timeline.events[0].dur;
  const a=Math.round(duration*.21*24000),b=Math.round(duration*.81*24000);
  const f=440*2**((take.score.notes[0].pitch+take.prefs.shift-69)/12);
  return Array.from({length:5},(_,i)=>{
    let x=0,y=0;
    for(let k=a;k<b;k++) {
      const value=ch[k]/32768*(1-Math.cos(2*Math.PI*(k-a)/(b-a)));
      const phase=f*(i+1)*2*Math.PI*k/24000;
      x+=value*Math.sin(phase);y+=value*Math.cos(phase);
    }
    return 2*Math.hypot(x,y)/(b-a);
  });
}
const colors=new Set();
for(const [color,cue] of [["nasal","嗯"],["round","嗚"],["open","啊"]]) {
  const sample=color==="nasal"?normal:render({...base,humColor:color},normal.score);
  assert.deepEqual(sample.midi,normal.midi);
  assert.equal(sample.timeline.lines[0].text[0],cue);
  const [peak,...higher]=spectrum(sample);
  assert.ok(peak>.22&&Math.max(...higher)<.72*peak);
  colors.add(higher.map(x=>x.toFixed(3)).join(","));
}
assert.equal(colors.size,3);
assert.equal(S.validate({humColor:"__proto__",harmonyColor:"../file"}).humColor,"nasal");
console.log("✓ Distinct vowel spectra, stable fundamental and unchanged MIDI.");

const practice=structuredClone(normal.score);
assert.equal(S.edit(practice,0,2,"syllable",12),false);
assert.equal(S.edit(practice,0,0,"syllable",18),false);
assert.equal(S.edit(practice,0,0,"syllable","do"),false);
assert.ok(S.edit(practice,0,0,"scale"));
assert.ok(!S.edit(practice,0,0,"scale"));
const fixed=render({...base,shift:-5},practice);
const cues=fixed.timeline.events.map(event=>event.cue).join("");
assert.equal(cues,practice.notes.map(n=>S.cue(n,0,-5)).join(""));
assert.notEqual(cues,practice.notes.map(n=>S.cue(n,0,0)).join(""));
assert.equal(fixed.timeline.lines.map(line=>line.text).join(""),cues);
assert.equal(Buffer.from(fixed.midi).toString("hex").match(/ff0502/g)?.length,practice.notes.length);
const onCue=render({...base,shift:-5,alternate:true},practice);
assert.equal(onCue.timeline.events.map(event=>event.cue).join(""),cues);
const long=practice.notes.findIndex(n=>n.duration>1);
S.edit(practice,long,0,"split");
S.edit(practice,long+1,0,"syllable",3);
assert.equal(practice.notes[long].syllables[0],17);
assert.equal(practice.notes[long+1].syllables[0],3);
while(practice.notes.length<32) S.edit(practice,practice.notes.findIndex(x=>x.duration>1),0,"split");
const expected=["a","i","u","e","o","la","mi","ne","do","re","fa","so","si","ta","lu","na"];
practice.notes.forEach((n,i)=>{
  S.edit(practice,i,0,"syllable",1+i%16);
  S.edit(practice,i,1,"syllable",16-i%16);
});
const sung=render({...base,harmony:63},practice);
assert.equal(sung.timeline.events.map(e=>e.cue).join(""),"啊咿嗚欸喔啦咪呢哆唻發嗦西噠嚕哪".repeat(2));
assert.deepEqual(sung.timeline.events.map(e=>e.cue),sung.timeline.events.map((_,i)=>S.cue(practice.notes[i],0)));
const bytes=Buffer.from(sung.midi);
for (const sound of expected) for(const channel of [0,1]) {
  assert.ok(bytes.includes(Buffer.from([255,5,sound.length,...Buffer.from(sound),0,144+channel])));
}
assert.notDeepEqual(sung.wav,render({...base,harmony:63},{...practice,notes:practice.notes.map(n=>({...n,syllables:[0,0]}))}).wav);
for(const invalid of [[0],[0,0,0],[1.2,4],[0,"noise"],["a","e"],[18,0],Array(2)]) {
  practice.notes[0].syllables=invalid;
  assert.throws(()=>render({},practice),/syllable/);
}
console.log("✓ Independent phonemes, shared beat clock, transposed solfège, call-and-response cues and MIDI lyrics.");

// Pure electrical test signals at a low, middle and high frequency.
// Exercise the real worker filter without trying to infer it from timbre.
const processBus=worker.self.processBus;
for(const [key,hz] of [["lowDb",80],["midDb",1250],["highDb",7900]]) {
  const signal=Float32Array.from({length:24000},(_,i)=>.05*Math.sin(2*Math.PI*hz*i/24000));
  const power=wave=>wave.subarray(6000).reduce((a,x)=>a+x*x,0);
  const initial=power(signal);
  for(const gain of [-9,-6,0,6,9]) {
    const samples=signal.slice();
    processBus(samples,{[key]:gain});
    const actual=10*Math.log10(power(samples)/initial);
    assert.ok(Math.abs(actual-gain)<.35,[key,gain,actual].join(" "));
    if(!gain)assert.deepEqual(samples,signal);
  }
}
const envelope=new Float32Array(24000).fill(.1);
envelope.fill(.85,2000,7000);
processBus(envelope,{compress:100});
assert.ok(envelope[1800]>.099&&envelope[6900]<.28&&envelope[7001]<.04&&envelope[23000]>.098);
for(const params of [{compress:-1},{compress:101},{lowDb:10},{midDb:3.7},{highDb:NaN}])
  assert.throws(()=>processBus(new Float32Array(2),params),/equalizer|compressor/);
const limited=S.validate({compress:110,lowDb:-12,midDb:8.7,highDb:Infinity});
assert.deepEqual([limited.compress,limited.lowDb,limited.midDb,limited.highDb],[100,-9,9,0]);
const flat=render(base,normal.score,true);
assert.deepEqual(flat.wav,normal.wav);
assert.deepEqual(flat.dry,normal.wav);
const polished={...base,room:40,lowDb:3,midDb:1,highDb:-2,compress:34};
const pair=render(polished,normal.score,true);
assert.deepEqual(pair.dry,normal.wav);
assert.notDeepEqual(pair.wav,normal.wav);
assert.deepEqual(pair.midi,normal.midi);
assert.deepEqual(pair.timeline,normal.timeline);
const live=render(polished,normal.score);
assert.equal(live.dry,undefined);
assert.deepEqual(live.wav,pair.wav);
console.log("✓ Three measured EQ curves, compressor attack/recovery and sample-aligned dry/WAV preview.");

// A four-bar relay, rotating pairs or all singers on one clock. The
// backing track and part metadata are independent of character identity.
const chPatches=['nasal','open','round','nasal'].map((humColor,i)=>
  ({...S.defaults,humColor,vibrato:40+i*7}));
const partTest=(mode,cast=chPatches,other={})=>{
  worker.self.onmessage({data:{score:normal.score,prefs:{...S.defaults,lead:81,harmony:56,backing:38,shift:3,...other},choir:{mode,cast}}});
  return out;
};
const relay=partTest("relay");
assert.deepEqual(Array.from(relay.timeline.lines,line=>Array.from(line.parts)),[[0],[1],[2],[3]]);
const duos=partTest("duet",chPatches.slice(0,3));
assert.deepEqual(Array.from(duos.timeline.lines,line=>Array.from(line.parts)),[[0,1],[1,2],[2,0],[0,1]]);
const all=partTest("choir");
assert.equal(new DataView(all.midi).getUint16(10,false),6);
assert.equal(all.timeline.total,relay.timeline.total);
assert.equal(all.wav.byteLength,duos.wav.byteLength);
assert.notDeepEqual(all.wav,relay.wav);
assert.deepEqual(all.wav,partTest("choir").wav);
assert.deepEqual(Array.from(all.timeline.lines,line=>Array.from(line.parts)),[[0,1,2,3],[1,2,3,0],[2,3,0,1],[3,0,1,2]]);
const tracks=Buffer.from(all.midi);
for(let i=1;i<=4;i++)assert.ok(tracks.includes(Buffer.from("Vocal "+i)));
assert.ok(tracks.includes(Buffer.from("Backing")));
assert.notDeepEqual(all.wav,partTest("choir",chPatches.map((p,i)=>i===2?{...p,humColor:"open"}:p)).wav);
assert.throws(()=>partTest("choir",chPatches.slice(1,2)),/ensemble/);
assert.throws(()=>partTest("choir",[...chPatches,...chPatches]),/ensemble/);
assert.throws(()=>partTest("choir",[{...chPatches[0],breath:101},chPatches[1]]),/patch/);
assert.throws(()=>partTest("invalid"),/ensemble/);
console.log("✓ Four-bar ensemble, active singer changes, individual timbres and numbered MIDI parts.");

{
  const {parsePhrase,jyutIndex}=await import("../../os/call-diction.mjs");
  const raw=JSON.parse(readFileSync(new URL("../../os/finder/jyutping.json",import.meta.url)));
  const yue=jyutIndex(raw);
  assert.equal(yue.size,29936);
  assert.throws(()=>jyutIndex({syllables:[]}),/jyutping/);
  const read=(s,mode="yue")=>parsePhrase(s,()=>yue,mode);
  const local=await read("星光音樂鍾意唔 m4 ngo5 粵語 月");
  assert.deepEqual(local.parts.map(x=>x.choices[0]),["sing1","gwong1","jam1","ngok6","zung1","ji3","m4","m4","ngo5","jyut6","jyu5","jyut6"]);
  assert.deepEqual(local.parts[3].choices,["ngok6","lok6"]);
  assert.equal((await read("快樂")).parts[1].choices[0],"lok6");
  assert.equal((await read("銀行")).parts[1].choices[0],"hong4");
  assert.ok((await read("sik9")).error);
  assert.ok((await read("關","nan")).error);
  const {englishIndex}=await import("../../os/call-diction.mjs");
  const lookup=await englishIndex(readFileSync(new URL("../../os/finder/cmu-en.bin",import.meta.url)));
  const englishScore=JSON.parse(JSON.stringify(normal.score));
  const phraseEn=await parsePhrase("automatic · breeze · record",()=>lookup,"en");
  const phonesEn=phraseEn.parts.map(t=>t.choices[0]);
  assert.equal(S.edit(englishScore,0,0,"phrase",phonesEn),true);
  const en=render(base,englishScore);
  for(const token of phonesEn)assert.ok(Buffer.from(en.midi).includes(Buffer.from(token)));
  assert.equal(en.timeline.events[0].cue,"AO2");
  for(const reading of ["AO1","AO0","UH2","AW2","strAY1","strAY1z","brIY1z"]){
    englishScore.notes[0].readings[0]=reading;
    const different=render(base,englishScore);
    assert.equal(different.timeline.total,en.timeline.total);
    assert.notDeepEqual(different.wav,en.wav);
  }
  for(const bad of ["ZZ1","EH","A2","!AH0","UH8","AH1AH0","AE0v~","strrIH1","AA0abcdefg"]){
    assert.equal(S.edit(englishScore,0,0,"phrase",[bad]),false);
    englishScore.notes[0].readings[0]=bad;
    assert.throws(()=>render(base,englishScore),/reading/);
  }
  console.log("✓ English syllables, coda, stress and diphthongs use the same MIDI timeline and score validation.");
  const roman=await read("lí hó · Tâi-uân tsia̍h-pá--buē","nan");
  assert.deepEqual(roman.parts.map(x=>x.choices[0]),["li","ho","tai","uan","tsiat","pa","bue"]);
  const draft=JSON.parse(JSON.stringify(normal.score));
  assert.equal(S.edit(draft,0,0,"phrase",local.parts.map(x=>x.choices[0])),true);
  const first=render(base,draft);
  assert.equal(first.timeline.events[1].cue,"gwong1");
  for(const word of ["gwong1","ngok6","m4","jyu5","jyut6"])assert.ok(Buffer.from(first.midi).includes(Buffer.from(word)));
  const shifted=JSON.parse(JSON.stringify(draft));
  shifted.notes[0].readings[0]="sing2";
  const variant=render(base,shifted);
  assert.notDeepEqual(variant.wav,first.wav);
  assert.equal(variant.timeline.total,first.timeline.total);
  for(const b of ["<i>2","001","lee8","m0","ng0","ng99","p.1","0","apple4"]){
    assert.equal(S.edit(draft,0,0,"phrase",[b]),false);
    shifted.notes[0].readings[0]=b;
    assert.throws(()=>render(base,shifted),/reading/);
  }
  console.log("✓ Cantonese characters, alternative readings, manual Jyutping, Tâi-lô, tone bends, elapsed beats and MIDI.");
  const {makeIndex}=await import("../../os/finder/pinyin.mjs");
  const index=makeIndex(JSON.parse(readFileSync(new URL("../../os/finder/readings.json",import.meta.url))));
  let requests=0;
  const load=()=>{requests++;return index;};
  const asSounds=async s=>(await parsePhrase(s,load)).parts.map(t=>t.choices[0]);
  assert.deepEqual(await asSounds("kā, きゃ ふぅ リン そーっ と 밤"),["ka","kya","fu","ri","n","so","ot","to","bam"]);
  assert.deepEqual(await asSounds("ni3 ǚ ai lo しゅ ちょ つ しゃっくり"),["ni","v","ai","lo","shu","cho","tsu","shat","ku","ri"]);
  assert.equal(requests,0);
  const phrase=await parsePhrase("星光 · 樂",load);
  assert.equal(requests,1);
  assert.deepEqual(phrase.parts.map(({choices})=>choices),[["xing"],["guang"],["le","yue"]]);
  for(const invalid of ["星".repeat(33),"っ","<svg>","abcdefg","123","/","⭐", "la ".repeat(90)])
    assert.ok((await parsePhrase(invalid,load)).error,invalid);
  assert.ok((await parsePhrase("星",()=>{throw Error();})).error);
  const score=JSON.parse(JSON.stringify(normal.score));
  assert.equal(S.edit(score,1,0,"rest"),true);
  const before=JSON.stringify(score);
  for(const bad of [[],null,[null],["<a>"],[undefined],["longerthan7"],["ni hao"],Array(1),score.notes.map(()=>"la")])
    assert.equal(S.edit(score,0,0,"phrase",bad),false);
  assert.equal(JSON.stringify(score),before);
  assert.equal(S.edit(score,0,2,"phrase",["mi"]),false);
  assert.equal(S.edit(score,0,0,"phrase",["xing","guang","yue","chun","shat","wo","an","nieng","yu","ng"]),true);
  assert.equal(score.notes[1].readings,undefined);
  assert.equal(S.cue(score.notes[2],0),"guang");
  assert.equal(S.edit(score,0,1,"phrase",["bam","li"]),true);
  const take=render({...base,harmony:60},score);
  assert.equal(take.timeline.events[0].cue,"xing");
  assert.equal(take.timeline.events[1].cue,"");
  assert.equal(take.timeline.events[2].cue,"guang");
  for(const word of ["xing","guang","bam","shat","nieng"])assert.ok(Buffer.from(take.midi).includes(Buffer.from(word)));
  assert.equal(S.edit(score,0,1,"syllable",0),true);
  assert.equal(S.cue(score.notes[0],1),"");
  assert.equal(S.cue(score.notes[0],0),"xing");
  assert.equal(S.edit(score,0,0,"scale"),true);
  assert.equal(score.notes[0].readings,undefined);
  assert.equal(S.cue(score.notes[1],1),"li");
  for(const invalid of [["xing"],["a","i","u"],["meta",""],["<a>",""],["ai",1],Array(2),[{},{}]]) {
    score.notes[0].readings=invalid;
    assert.throws(()=>render(base,score),/reading/);
  }
  console.log("✓ Private Mandarin, kana, Hangul and phonetic underlay, rests, undo boundaries, validated readings and MIDI.");
}

// Eight independent four-bar phrases, copied on write. No lyrics or audio
// need to be sent anywhere to edit, move, recover and render the full score.
{
  const original=structuredClone(normal.score);
  assert.equal(S.sections(original),1);
  assert.equal(S.sections(null),0);
  assert.equal(S.sequence(original,0,"remove"),undefined);
  assert.equal(S.sequence(original,0,"earlier"),undefined);
  assert.equal(S.sequence(original,0,"later"),undefined);
  assert.equal(S.sequence(original,0,"unsupported"),undefined);
  const varied=S.sequence(original,0,"vary");
  assert.equal(varied.index,original.notes.length);
  assert.equal(S.sections(varied.score),2);
  assert.notDeepEqual(S.passage(varied.score,1).notes.map(n=>n.pitch),S.passage(varied.score,0).notes.map(n=>n.pitch));
  assert.equal(S.passage(varied.score,2),undefined);
  const moved=S.sequence(varied.score,varied.index,"earlier");
  assert.equal(moved.index,0);
  assert.deepEqual(S.passage(moved.score,0),S.passage(varied.score,1));
  const restored=S.sequence(moved.score,0,"later");
  assert.deepEqual(restored,varied);
  assert.deepEqual(structuredClone(S.sequence(restored.score,restored.index,"remove").score),original);
  let expanded=varied;
  for(let i=2;i<S.maxSections;i++)expanded=S.sequence(expanded.score,expanded.index,"repeat");
  const {score,index}=expanded;
  const count=score.notes.length;
  assert.equal(S.sections(score),8);
  assert.equal(S.sequence(score,0,"vary"),undefined);
  assert.equal(S.sequence(score,0,"repeat"),undefined);
  assert.equal(S.edit(score,index,0,"phrase",["la","so"]),true);
  assert.ok(!score.notes[0].readings&&!score.notes[index-original.notes.length].readings);
  assert.equal(S.edit(score,index-1,0,"join"),false);
  assert.ok(S.edit(score,score.notes.findIndex((n,i)=>i>=index&&n.duration>=2),0,"split"));
  assert.equal(score.notes.length,count+1);
  assert.equal(S.sections(score),8);
  assert.deepEqual(structuredClone(normal.score),original);
  const full=render({...base,bpm:175,harmony:36,backing:49},score);
  assert.equal(full.timeline.lines.length,32);
  assert.ok(Math.abs(full.timeline.total-(256*30/175+.2))<1e-6);
  assert.ok(full.timeline.events.some(e=>e.line===28&&e.cue==="la"));
  const data=Buffer.from(full.midi);
  for(let i=1;i<=8;i++)assert.ok(data.includes(Buffer.from("Part "+i)));
  // Parse each MIDI track independently, including meta and variable
  // length events. The end-of-track delta includes any trailing rests.
  let pos=14;
  function number(){
    let x=0,b;
    do{b=data.readUInt8(pos++);x=x*128+(b&127);}while(b&128);
    return x;
  }
  for(let t=0;t<4;t++) {
    assert.equal(data.toString("ascii",pos,pos+4),"MTrk");
    const end=pos+8+data.readUInt32BE(pos+4);
    pos+=8;let ticks=0;
    while(pos<end){
      ticks+=number();
      const status=data[pos++];
      if(status===255){pos++;const len=number();pos+=len;}
      else pos+=(status>>4)===12?1:2;
    }
    assert.equal(pos,end);
    assert.equal(ticks,256*240);
  }
  assert.equal(pos,data.length);
  assert.throws(()=>render(base,{...score,notes:score.notes.slice(1)}));
  assert.throws(()=>render(base,{...score,notes:score.notes.slice(0,-1)}));
  assert.throws(()=>render(base,{...score,notes:[...score.notes,...original.notes.map(n=>({...n,tick:n.tick+256}))]}));
  worker.self.onmessage({data:{score:varied.score,prefs:S.defaults,choir:{mode:"relay",cast:chPatches}}});
  assert.equal(out.timeline.lines.length,8);
  assert.deepEqual([...out.timeline.lines.at(-1).parts],[3]);
  assert.equal(out.timeline.events.at(-1).line,7);
  console.log("✓ Phrase variations, order, bounded duration, aligned 32-bar PCM, choir and MIDI clocks");
}

{
  const start=JSON.stringify(normal.score);
  const fake=Array.from({length:4},(_,i)=>({tick:8*i,duration:8,pitch:57,strength:80,rests:i===0?6:7,raw:"do-not-copy"}));
  const next=S.fromTake(normal.score,0,fake);
  assert.equal(JSON.stringify(normal.score),start);
  assert.equal(next.index,normal.score.notes.length);
  assert.equal(S.sections(next.score),2);
  assert.ok(!JSON.stringify(next).includes("do-not-copy"));
  const first=next.score.notes[next.index];
  assert.ok(first.fromHum&&first.rests===6&&first.pitch===57&&first.tick===32);
  assert.equal(render(base,next.score).timeline.lines.length,8);
  const invalid=[null,[],fake.slice(1),[...fake,null],fake.map(n=>({...n,rests:7})),
    fake.map(n=>({...n,pitch:128})),fake.map(n=>({...n,duration:7})),fake.map(n=>({...n,rests:1}))];
  for(const item of invalid)assert.equal(S.fromTake(normal.score,0,item),undefined);
  for(const bad of [undefined,-1,1,.1])assert.equal(S.fromTake(normal.score,bad,fake),undefined);
  let full=normal.score;
  for(let i=1;i<8;i++)full=S.sequence(full,0,"repeat").score;
  const updated=S.fromTake(full,2,fake);
  assert.equal(S.sections(updated.score),8);
  assert.equal(updated.score.notes[updated.index].tick,64);
  for(let i=0;i<8;i++)if(i!==2)assert.equal(JSON.stringify(S.passage(updated.score,i)),JSON.stringify(S.passage(full,i)));
  console.log("✓ Personal melody insertion, maximum-length replacement, neighbouring phrases, input validation and isolated note fields.");
}
