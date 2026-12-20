import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AirSession} from '../../os/air/session.mjs';
import {playlist,submitPlaylist,keepMusic,musicCopy} from '../../os/air/script.mjs';
import {scriptParts,checkPlaylist} from '../../os/air/views.mjs';

const show={id:'live',owner:'host',me:'host',host:true,phase:'live',scope:'stable',edition:5,
  started:'2027-01-01T12:00:00Z',mix:{v:1,script:1,playlist:1,queue:['garden','pool']}};
const doc={type:'warmth.fm.program',version:1,title:'PRIVATE episode',
  parts:[{score:'pool',text:'PRIVATE line'},{score:'',text:'PRIVATE'},{score:'rain',text:''},
    {score:'pool',text:'PRIVATE another'}]};
const row={id:'abcde0123456789',title:'PRIVATE.fm.json',rev:3,size:350,kind:'text'};
const file={title:doc.title,chapters:doc.parts.map((c,i)=>({...c,i}))};
const live=()=>true;
const time=()=>Date.parse(show.started)+1000;
function fixture(){
  const calls=[];
  const s=new AirSession({session:()=>({id:'test'})},live,()=>{});
  Object.assign(s,{enabled:true,show,me:{id:'host'},plan(){},time,
    send:(name,params)=>calls.push([name,params])});
  return {s,calls};
}
test('file-order subsequences accept repeats but no pure text or unknown track',()=>{
  assert.deepEqual(playlist(file,[0,2,3]),['pool','rain','pool']);
  for(const bad of [[],[1],[0,0],[2,0],[99],[-1],[null],['0'],[0,1.4],Array(9).fill(0)])
    assert.throws(()=>playlist(file,bad));
  assert.throws(()=>playlist({chapters:[{score:'constructor'}]},[0]));
  assert.doesNotMatch(scriptParts(file,new Set()).html,/data-act="pickPlaylist"/);
  assert.match(scriptParts(file,new Set(),true).html,/data-act="pickPlaylist"/);
  assert.doesNotMatch(checkPlaylist({...show,subtitle:'PRIVATE'},['pool','pool'],1).html,/PRIVATE/);
});
test('verify exact private file revision and permission again before a batch or retry',async()=>{
  const {s,calls}=fixture();
  const base={row,show,indices:[0,3],tracks:['pool','pool'],mixIndex:-1};
  let current=true,copy={...row,body:JSON.stringify(doc)},proof;
  const send=(d=base,read=async()=>copy)=>submitPlaylist({api:read},s,d,()=>current,p=>{proof=p;});
  await assert.rejects(send({...base,tracks:['pool']}),/CHANGED/);
  await assert.rejects(send(base,async()=>({...copy,rev:4})),/CHANGED/);
  await assert.rejects(send(base,async()=>{current=false;return copy;}),/CHANGED/);
  current=true;
  await assert.rejects(send(base,async()=>{s.show={...show,scope:'gone'};return copy;}),/CHANGED/);
  assert(!proof);assert.equal(calls.length,0);
  s.show=show;
  await send();
  assert.deepEqual(proof,{row,indices:[0,3]});
  assert.deepEqual(calls,[['playlist',{p_show:'live',p_me:'host',p_scope:'stable',
    p_index:-1,p_edition:5,p_body:{tracks:['pool','pool']}}]]);
  assert(!JSON.stringify(calls).includes('PRIVATE'));
});
test('old server, stale queue, mismatched identity and excess songs fail before dispatch',async()=>{
  const {s,calls}=fixture();
  for(const different of [{...show,host:false},{...show,me:'other'},{...show,scope:'old'},
      {...show,mix:{...show.mix,playlist:undefined}},{...show,edition:1}])
    await assert.rejects(s.addPlaylist(['rain'],different,-1));
  await assert.rejects(s.addPlaylist(['rain'],show,1),/LINK_AIR_STALE/);
  for(const songs of [[],Array(7).fill('garden'),[null],['poll'],['constructor'],[['paper']]])
    await assert.rejects(s.addPlaylist(songs,show,-1),/PLAYLIST_SIZE/);
  assert.equal(calls.length,0);
});
test('private save revalidates current tracks, retries same ID and never copies live metadata',async()=>{
  for(const name of ['','/folder','  .fm.json','a\u202eb','x'.repeat(49)])
    assert.throws(()=>musicCopy(name,['pool']),/PLAYLIST_NAME/);
  const tracks=['garden','pool'],d={show,tracks};
  const s={show,time,call:async()=>show},saved=[];
  const W={api:async(path,{body})=>{
    assert.equal(path,'/api/core/files');saved.push(body);
    if(saved.length===1)throw Error('uncertain');
    return body;
  }};
  const store=title=>keepMusic(W,s,d,title,live);
  await assert.rejects(store('My songs.fm.json'),/PLAYLIST_FILE/);
  const second=await store('My songs');
  assert.deepEqual(saved[0],second);
  assert.deepEqual(JSON.parse(second.text),{type:'warmth.fm.program',version:1,title:'My songs',
    parts:[{text:'',score:'garden'},{text:'',score:'pool'}]});
  assert.notEqual((await store('Next')).id,second.id);
  for(const changed of [{...show,phase:'ended'},{...show,scope:'other'},{...show,mix:{...show.mix,queue:['garden']}}]){
    s.call=async()=>changed;
    await assert.rejects(store('Next'),/LINK_AIR_STALE/);
  }
  assert.equal(saved.length,3);
});
