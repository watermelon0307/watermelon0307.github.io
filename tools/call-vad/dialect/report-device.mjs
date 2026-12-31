// Reduce one completed evaluate-device.mjs log. Recompute every denominator,
// including silence, holds, and mismatches. Never read text or wave files.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const locale=["zh","ja","en","yue","ko"];
const lines=readFileSync(process.argv[2],"utf8").split("\n");
const live=lines.some(s=>s.startsWith("mic {"));
assert.ok(lines.some(s=>s.startsWith("PASS install, local inference")),"Incomplete evaluation");
if(live)assert.ok(lines.some(s=>s.startsWith("PASS one device microphone")));
const rows=lines.filter(s=>s.startsWith(live?"mic {":'{"i":')).map((s,i)=>{
  const r=JSON.parse(live?s.slice(4):s);
  assert.equal(i,r.i,"Do not concatenate logs");
  if(live) {
    assert.equal(r.calls,1);assert.equal(r.posts,0);assert.equal(r.errors.length,0);
  }
  r.locale=locale[i%locale.length];
  r.matched=live?r.decisions.at(-1)?.split("-")[0]===r.locale:
    r.local&&r.chars>0&&r.language===r.locale;
  return r;
});
assert.ok(rows.length&&rows.length<=80);

function times(a) {
  const values=a.filter(Number.isFinite).sort((x,y)=>x-y);
  if(values.length) {
    const at=p=>values[Math.ceil(values.length*p)-1];
    return {n:values.length,p50:at(.5),p95:at(.95)};
  }
}
function errors(group,k) {
  if(!group.every(r=>r[k]?.[1]>0))return;
  const edits=group.reduce((n,r)=>n+r[k][0],0);
  const chars=group.reduce((n,r)=>n+r[k][1],0);
  return {edits,chars,cer:+(edits/chars).toFixed(5)};
}
for(const lang of [...locale,"all"]) {
  const a=rows.filter(r=>lang==="all"||r.locale===lang);
  if(!a.length)continue;
  const report={lang,n:a.length,sourceMs:a.reduce((n,r)=>n+r.duration,0),
    matched:a.filter(r=>r.matched).length,normalized:errors(a,"edit")};
  if(live)Object.assign(report,{
    matchedExactlyOne:a.filter(r=>r.matched&&r.decisions.length===1).length,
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
