// Generate the optional English pronunciation table, never a song or a
// spelling history. No network or Python dependencies. See ENGLISH.md.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {gzipSync,gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";

const data=readFileSync(process.argv[2]);
const license=readFileSync(new URL("../../../vendor/cmudict/LICENSE",import.meta.url));
const sha=x=>createHash("sha256").update(x).digest("hex");
assert.equal(sha(data),"81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22");
assert.equal(sha(license),"bd4ce8e44170a5f9f481310ca85c51de3c4f851a65e679b40e603b143bd3542a");
const ws=new Map(),sounds=new Set();
for(const raw of data.toString("ascii").trimEnd().split("\n")){
  const [token,...phones]=raw.split("#",1)[0].trim().split(/\s+/);
  const word=token.replace(/\(\d+\)$/,"");
  if(!/^[a-z']{1,64}$/.test(word)||!phones.some(p=>/\d/.test(p)))continue;
  for (const p of phones)sounds.add(p);
  if(!ws.has(word))ws.set(word,new Set());
  ws.get(word).add(phones.join(" "));
}
const codes=[...sounds].sort();
assert.equal(codes.length,69);
const dict=new Map(codes.map((v,i)=>[v,String.fromCharCode(i+48)]));
const encode=text=>text.split(" ").map(p=>dict.get(p)).join("");
const lines=[String(license).trim(),"@WARMTH-CMU-1",codes.join(" ")];
let variants=0;
for(const word of [...ws.keys()].sort()){
  const pronunciations=[...ws.get(word)];
  variants+=pronunciations.length;
  lines.push(word+" "+pronunciations.map(encode).join("|"));
}
const source=Buffer.from(lines.join("\n")+"\n","ascii");
const output=new URL("../../../os/finder/cmu-en.bin",import.meta.url);
if(process.argv.includes("--write"))writeFileSync(output,gzipSync(source,{level:9}));
const packed=readFileSync(output);
assert.deepEqual(gunzipSync(packed),source);
console.log({words:ws.size,variants,raw:source.length,size:packed.length,sha:sha(packed),decoded:sha(source)});
