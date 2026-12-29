import assert from 'node:assert/strict';
import {collect,delivery} from '../../os/page-vitals.mjs';

const row={workerStart:0,encodedBodySize:50000,transferSize:50300,responseStatus:200};
assert.equal(delivery([row]),'network');
assert.equal(delivery([{...row,transferSize:0}]),'cache');
assert.equal(delivery([{...row,transferSize:0,workerStart:4}]),'worker');
assert.equal(delivery([{...row,transferSize:0,deliveryType:'cache-storage'}]),'worker');
for (const sample of [[],[row,row],[{...row,responseStatus:304}],[{...row,transferSize:300}],
  [{...row,encodedBodySize:0,transferSize:0}],[{...row,workerStart:undefined,transferSize:0}],[null]]) {
  assert.equal(delivery(sample,true),'unknown');
  if (sample[0]?.workerStart!==undefined) assert.equal(delivery(sample),'unknown');
}
assert.equal(delivery([{...row,transferSize:0}],true),'unknown');
assert.equal(delivery([{...row,transferSize:0,deliveryType:'navigational-prefetch'}]),'unknown');
const version='v1968';
const [now,previous]=collect([
  {version:'v1965',home:101},
  {version,home:null,LCP:12},
  ...[280,310,480,510].map(home=>({version,via:'cache',home,parts:[home-60,5,10,1,34,10]})),
  {version,home:2490,via:'network',parts:[1390,12,150,150,430,358]},
  {version,home:2100,via:'worker'}
],version);
assert.deepEqual(now.boot.via.cache,{n:4,p75:480});
assert.deepEqual(now.boot.via.network,{n:1,p75:2490});
assert.deepEqual(now.boot.via.worker,{n:1,p75:2100});
assert.deepEqual(now.boot.via.unknown,{n:0,p75:null});
assert.deepEqual(previous.boot.via.unknown,{n:1,p75:101});
assert.deepEqual(previous.boot.phases.read,{n:0,p75:null});
assert.deepEqual(now.boot.phases.scripts,{n:5,p75:450});
assert.equal(now.home.n,6);
console.log('✓ separate main-script paths, no revalidation or worker false hits, P75 and earlier visits');
