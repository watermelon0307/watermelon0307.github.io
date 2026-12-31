// Reduce one completed evaluate-device.mjs log. Recompute every denominator,
// including silence, holds, and mismatches. Never read text or wave files.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const locale=["zh","ja","en","yue","ko"];
const lines=readFileSync(process.argv[2],"utf8").split("\n");
assert.ok(!lines.some(s=>s.startsWith("ASCEND ")),"Use report-mixed.mjs for ASCEND results");
const live=lines.some(s=>s.startsWith("mic {"));
const scenes=lines.filter(s=>s.startsWith("scene ")).map(s=>s.split(" "));
const noise=lines.filter(s=>s.startsWith("noise "));
const samples=lines.filter(s=>s.startsWith("fixture ")).map(s=>s.split(" "));
const dialogue=samples.length?JSON.parse(readFileSync(process.argv[3],"utf8")):null;
assert.ok(!dialogue||(live&&Array.isArray(dialogue)&&dialogue.length<=40),"Missing dialogue manifest");
assert.ok(lines.some(s=>s.startsWith("PASS install, local inference")),"Incomplete evaluation");
if(live)assert.ok(lines.some(s=>s.startsWith("PASS one device microphone")));
const rows=lines.filter(s=>s.startsWith(live?"mic {":'{"i":')).map((s,i)=>{
  const r=JSON.parse(live?s.slice(4):s);
  assert.equal(i,r.i,"Do not concatenate logs");
  if(live) {
    assert.equal(r.calls,1);assert.equal(r.posts,0);assert.equal(r.errors.length,0);
  }
  if(dialogue) {
    const sample=dialogue[i];
    assert.equal(sample.i,i);
    assert.equal(sample.ms,r.duration);
    assert.ok(["en","ja","zh","-"].includes(sample.expect));
    assert.deepEqual(samples[i],["fixture",String(i),sample.sha256]);
    r.locale=sample.expect;
    r.mixed=sample.mixed;
    r.matched=r.locale==="-"?!r.decisions.length:r.decisions.length===1&&r.decisions[0].split("-")[0]===r.locale;
    return r;
  }
  r.locale=locale[i%locale.length];
  r.matched=live?r.decisions.at(-1)?.split("-")[0]===r.locale:
    r.local&&r.chars>0&&r.language===r.locale;
  return r;
});
assert.ok(rows.length&&rows.length<=80);
const sounds=lines.filter(line=>line.startsWith("sound jobs "));
function soundSummary(a){
  return {
    soundChecks:a.filter(r=>r.results.some(x=>typeof x.filteredSound==="boolean")).length,
    soundFlags:a.filter(r=>r.results.some(x=>x.filteredSound===true)).length
  };
}
if(sounds.length){
  assert.equal(sounds.length,1);
  assert.ok(live);
  const jobs=JSON.parse(sounds[0].slice("sound jobs ".length));
  const fields=["opened","unavailable","requested","returned","late","positive","failed"];
  assert.deepEqual(Object.keys(jobs).sort(),fields.sort());
  for(const field of fields)assert.ok(Number.isSafeInteger(jobs[field])&&jobs[field]>=0);
  assert.ok(jobs.opened+jobs.unavailable>0);
  assert.ok(jobs.returned+jobs.failed<=jobs.requested&&jobs.positive+jobs.late<=jobs.returned);
  console.log(JSON.stringify({jobs,...soundSummary(rows)}));
}
if(noise.length||scenes.length){
  assert.ok(!dialogue&&noise.length===1&&scenes.length===rows.length);
  const [,snr,count]=noise[0].split(" ");
  assert.equal(rows.length,+count);
  for(const r of rows){
    const [,i,kind,ms]=scenes[r.i];
    assert.equal(i,String(r.i));assert.equal(+ms,r.duration);
    assert.ok(r.edit?.[1]>0);
    if(live){
      assert.equal(r.pending,0);
      assert.ok(r.results.every(v=>v.local));
    }
    r.kind=kind;
  }
  console.log(JSON.stringify({snr:+snr,full:rows.length===80,source:"FLEURS + ESC-10"}));
}

function times(a) {
  const values=a.filter(Number.isFinite).sort((x,y)=>x-y);
  if(values.length) {
    const at=p=>values[Math.ceil(values.length*p)-1];
    return {n:values.length,p50:at(.5),p95:at(.95)};
  }
}
// Pair each measured submission with its own ASR result. Subtracting two
// independent p95s does not tell us the p95 of the actual hand-off.
function dispatch(group) {
  const lag=[],unopposed=[];
  let aligned=0,edges=0;
  for(const r of group){
    const last=r.results.at(-1);
    if(r.decisions.length===1&&last?.reply&&Number.isFinite(r.policyMs?.[0])) {
      const ms=r.policyMs[0]-last.ms;
      if(ms>=0)lag.push(ms);
    }
    if(!Array.isArray(r.starts)||r.starts.length<2||r.starts.length!==r.results.length)continue;
    if(!r.results.every((s,i)=>s.timing&&s.timing.start<=s.timing.end&&s.timing.end<=s.timing.received&&
        s.timing.received-s.timing.end===s.ms&&r.starts[i]<=s.timing.end))continue;
    aligned++;
    for(let i=1;i<r.starts.length;i++){
      const left=r.results[i-1];
      edges++;
      // Only ordinary clauses which returned before a new onset, without
      // another decode queued. Some files contain two complete sentences.
      if(left.kind==="complete"&&!left.pending&&left.timing.received<r.starts[i])unopposed.push(left);
    }
  }
  return {singleDispatchMs:times(lag),...(aligned?{boundaries:{aligned,edges,
    available:unopposed.length,released:unopposed.filter(s=>s.reply).length}}:{})};
}
function errors(group,k) {
  if(!group.every(r=>r[k]?.[1]>0))return;
  const edits=group.reduce((n,r)=>n+r[k][0],0);
  const chars=group.reduce((n,r)=>n+r[k][1],0);
  return {edits,chars,cer:+(edits/chars).toFixed(5)};
}
if(dialogue) {
  assert.equal(samples.length,rows.length);
  const speech=rows.filter(r=>r.locale!=="-");
  const grade=a=>({n:a.length,matched:a.filter(r=>r.matched).length,missed:a.filter(r=>!r.matched).map(r=>r.i)});
  let playback;
  if(rows.every(r=>r.turn)){
    const spoken=speech.filter(r=>r.matched&&r.turn.length===1&&r.segments>0);
    playback=Object.fromEntries(["stt","wait","firstToken","firstSentence","tts","play","total"]
      .map(k=>[k,times(spoken.map(r=>r.turn[0][k]))]));
    playback.firstSignal=times(spoken.map(r=>r.soundAt));
    assert.equal(playback.firstSignal?.n??0,spoken.length,"missing signal");
    playback.segments=spoken.reduce((n,r)=>n+r.segments,0);
  }
  console.log(JSON.stringify({
    playback,n:rows.length,full:rows.length===dialogue.length,sourceMs:rows.reduce((sum,r)=>sum+r.duration,0),
    onsets:rows.filter(r=>r.onsets>0).length,
    ...soundSummary(rows),
    decoded:rows.filter(r=>r.results.length).length,
    triggered:rows.filter(r=>r.decisions.length).length,
    waiting:rows.filter(r=>r.waiting).length,
    all:grade(rows),oneReply:grade(speech),keepQuiet:grade(rows.filter(r=>r.locale==="-")),
    mixed:grade(rows.filter(r=>r.mixed)),multiple:rows.filter(r=>r.decisions.length>1).map(r=>r.i),
    lastTranscriptMs:times(speech.map(r=>r.results.at(-1)?.ms)),
    lastPolicyMs:times(speech.map(r=>r.policyMs.at(-1)))
  }));
}
else for(const lang of [...locale,...new Set(rows.filter(r=>r.kind).map(r=>r.kind)),"all"]) {
  const a=rows.filter(r=>lang==="all"||r.locale===lang||r.kind===lang);
  if(!a.length)continue;
  const report={lang,n:a.length,sourceMs:a.reduce((n,r)=>n+r.duration,0),
    matched:a.filter(r=>r.matched).length,normalized:errors(a,"edit")};
  if(scenes.length&&lang!=="all"&&!locale.includes(lang)){
    report.noise=lang;delete report.lang;
  }
  if(live)Object.assign(report,{
    ...dispatch(a),
    matchedExactlyOne:a.filter(r=>r.matched&&r.decisions.length===1).length,
    ...(sounds.length?soundSummary(a):{}),
    noReply:a.filter(r=>!r.decisions.length).length,
    multiple:a.filter(r=>r.decisions.length>1).length,
    missed:a.filter(r=>!r.matched).map(r=>r.i),
    partial:a.filter(r=>r.partial>0).length,
    chunks:a.reduce((n,r)=>n+r.results.length,0),
    prepared:a.flatMap(r=>r.results).filter(p=>p.early).length,
    toRole:errors(a,"sentEdit"),
    lastTranscriptMs:times(a.map(r=>r.results.at(-1)?.ms)),
    lastPolicyMs:times(a.map(r=>r.policyMs?.at(-1)))
  });
  else report.decodeMs=times(a.map(r=>r.ms));
  console.log(JSON.stringify(report));
}
