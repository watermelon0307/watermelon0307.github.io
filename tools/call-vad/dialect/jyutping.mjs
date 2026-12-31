// Unicode 16.0.0, Unihan_Readings.txt. Use the archive locked by
// tools/ime/sources.lock.json. Never run downloaded code.
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const source=readFileSync(process.argv[2]);
assert.equal(createHash("sha256").update(source).digest("hex"),"c307b7358c73ca9d17c75c6b75a462f1797067b0ab5eccf0d7bed724bcd86ce6");
const rows=new Map();
let count=0;
for(const line of source.toString("utf8").split("\n")){
  const [code,kind,sound]=line.split("\t");
  if(!code.startsWith("U+")||kind!=="kCantonese")continue;
  assert.match(sound,/^[a-z]{1,6}[1-6]$/);
  rows.set(sound,(rows.get(sound)||"")+String.fromCodePoint(parseInt(code.slice(2),16)));
  count++;
}
assert.equal(count,29936);
assert.equal(rows.size,1869);
const data=JSON.stringify({
  source:"Unicode 16.0.0 Unihan · kCantonese",
  license:readFileSync(new URL("../../../os/ime/data/LICENSE-unicode.txt",import.meta.url),"utf8"),
  syllables:Array.from(rows.keys()).sort().map(sound=>[sound,rows.get(sound)])
})+"\n";
const out=new URL("../../../os/finder/jyutping.json",import.meta.url);
if(process.argv.includes("--write"))writeFileSync(out,data);
else assert.ok(readFileSync(out,"utf8")===data,"Regenerate the dictionary with --write");
console.log(count,"characters",rows.size,"readings",Buffer.byteLength(data),"bytes");
