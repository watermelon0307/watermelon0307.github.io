import assert from 'node:assert/strict';
import test from 'node:test';
import {albumTracks,albumPoint,trackNames,lengthMs} from '../../os/air/music.mjs';
import {readSelection,listText,scoreSelection,listCode,fromCode} from '../../os/air/album-list.mjs';
import {validPacket,packet} from '../../os/air/program-file.mjs';

const order=Object.keys(trackNames);
const decode=s=>readSelection(new TextEncoder().encode(s));

test('all nonempty score subsets carry the current song, bounded time and playing order',()=>{
  for(let mask=1;mask<2**order.length;mask++){
    const ids=order.filter((_,i)=>mask&(1<<i)).reverse();
    assert.deepEqual(fromCode(listCode(ids)),ids);
    const serialized=listText(ids);
    assert.deepEqual(decode(serialized),{keys:ids,repeated:0,textOnly:0});
    assert(validPacket(JSON.parse(serialized)).parts.every(p=>p.text===''));
    for(const k of order){
      const i=ids.indexOf(k);
      const point=albumPoint(ids,k,133.2);
      assert.notEqual(point.tracks,ids);
      assert.deepEqual(point,{tracks:ids,ms:i<0?0:i*lengthMs+133});
      assert.equal(albumPoint(ids,k,Infinity).ms,Math.max(i,0)*lengthMs);
      assert.equal(albumPoint(ids,k,-3).ms,Math.max(i,0)*lengthMs);
      assert.equal(albumPoint(ids,k,5,true).ms,0);
      assert.equal(albumPoint(ids,k,64000).ms,i<0?0:(i+1)*lengthMs-1);
    }
  }
});

test('unknowns, sparse, empty sets and duplicates fail closed',()=>{
  for(const xs of [null,{},'rain',new Set(order),[],['rain','rain'],['constructor'],['__proto__'],['toString'],
    ['https://example.invalid'],new Array(2),['rain',,],[['rain']],order.concat('rain')]){
    assert.equal(albumTracks(xs),null);
    assert.equal(albumPoint(xs,'rain',0),null);
    assert.throws(()=>listText(xs),/invalid_program/);
  }
});

test('only selected music passes to the copy, never the source file title or words',()=>{
  const doc={title:'TXT',parts:[{score:'paper',text:'<script>TXT</script>'},{score:'',text:'TXT'},
    {score:'kite',text:'TXT'},{score:'paper',text:'TXT'}]};
  const result=decode(JSON.stringify(packet(doc)));
  assert.deepEqual(result,{keys:['paper','kite'],repeated:1,textOnly:1});
  assert.deepEqual(result,scoreSelection(doc));
  assert(!listText(result.keys).includes('TXT'));
  assert.throws(()=>decode(JSON.stringify(packet({title:'T',parts:[{score:'',text:'T'}]}))),/no_music/);
  for(const data of [{...packet(doc),tags:[]}, {...packet(doc),version:2},
    {...packet(doc),parts:[{score:'other',text:'T'}]}, {...packet(doc),parts:Array(13).fill(doc.parts[0])}]){
    assert.throws(()=>decode(JSON.stringify(data)),/invalid_program/);
  }
  for(const buf of [new Uint8Array(65537),new Uint8Array([255]),new Uint8Array()]){
    assert.throws(()=>readSelection(buf),/invalid_program/);
  }
});
test('compact codes only accept a versioned, ordered list, with no embedded names or links',()=>{
  assert.equal(listCode(['signal','rain']),'FM1-91');
  assert.deepEqual(fromCode(' fm1-913 '),['signal','rain','pool']);
  for(const k of ['','FM1','FM1-0','FM1-01','FM2-123','FM1-001','FM1-42&title=A','FM1-41/','FM1-224','FM1-1234567890','FM1-1 2',null,3])
    assert.equal(fromCode(k),null);
});
