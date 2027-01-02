import assert from 'node:assert/strict';
import {fixtureProbe} from './fixture-probe.mjs';

assert.deepEqual(await fixtureProbe(async()=>({home:false})),{home:false});
assert.equal(await fixtureProbe(()=>{throw Error('closed')}),null);
assert.equal(await fixtureProbe(()=>Promise.reject(Error('gone'))),null);
let rejectLate;
const stalled=new Promise((_,reject)=>{rejectLate=reject;});
assert.equal(await fixtureProbe(()=>stalled,15),null);
rejectLate(Error('browser closed after timeout'));
await new Promise(resolve=>setImmediate(resolve));
console.log('✓ fixture probes are bounded and discard private error data');
