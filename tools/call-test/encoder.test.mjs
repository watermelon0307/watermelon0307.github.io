// No audio or model. Verify the pinned code, shape guards, scalar
// equivalence on synthetic data and the fail-closed staging boundary.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parts} from "../../os/call-pack.mjs";
import {checked,stageEncoder} from "../../os/call-pack-worker.mjs";

const part=parts.find(p=>p.name==="model");
const data=readFileSync(new URL("../../os/call-encoder.wasm",import.meta.url));
const response=()=>new Response(data);
const module=await WebAssembly.compile(data);
const variants=WebAssembly.Module.customSections(module,"warmth.dot");
assert.equal(variants.length,1);
const modules=[module];
if(WebAssembly.validate(variants[0]))modules.push(await WebAssembly.compile(variants[0]));
for(const m of modules) {
  assert.deepEqual(WebAssembly.Module.imports(m),[]);
  const {exports:e}=await WebAssembly.instantiate(m);
  assert.equal(e.bytes(),part.size);
  assert.ok(e.model()+part.size<=e.memory.buffer.byteLength);
  assert.ok(e.input()+367*560*4<=e.memory.buffer.byteLength);
  assert.equal(e.init(),0);
  assert.equal(e.run(1,0),0);
  assert.equal(e.check(),1);
  assert.equal(e.check(),0);
  assert.equal(e.run(367,3),0);
  e.clear();
}

const destination=new Uint8Array(1);
await assert.rejects(checked(response(),part,null,null,destination),/pack-hash/);
await assert.rejects(stageEncoder(response(),{...part,sha:"unknown"}),/pack-layout/);
await assert.rejects(stageEncoder(response(),{...part,size:part.size-1}),/pack-layout/);
const fill=await stageEncoder(response(),part);
await assert.rejects(fill(new Response(data.subarray(0,64))),/pack-hash/);
data[data.length-2]^=1;
await assert.rejects(stageEncoder(response(),part),/pack-hash/);
console.log("✓ Private device encoder, scalar parity, guarded initialization and incomplete model rejection");
