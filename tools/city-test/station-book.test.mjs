// The hand-off never includes the trip or any attendee data. Test the actual
// shell library with an isolated clock, separate identity and foreground frame.
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {areas} from '../../os/city/grid.mjs';
const source=readFileSync(new URL('../../yw-voyage.js',import.meta.url),'utf8');
function lab(){
  let time=1_800_000_000_000;
  const root={
    Date:{now:()=>time},crypto:{randomUUID},location:{origin:'https://example.test'},
    YWDreamDB:{},YWIdn:{scope:'profile',isCurrent:()=>true},YowenID:{session:()=>({id:'owner'})},
    localStorage:{getItem:k=>k==='yowen_session'?'{"id":"owner"}':null}
  };
  const w={parent:root,location:{...root.location,pathname:'/os/Voyage.html'},
    frameElement:{isConnected:true,getClientRects:()=>[1],closest:()=>({dataset:{page:'Voyage'}})},
    document:{hidden:false,querySelector:s=>s==='#coast[data-shared="inside"]:not([hidden])'},
    WOS:{isCurrentProfile:()=>true}};
  vm.runInNewContext(source,root);
  // vm creates a new global proxy for its own realm.
  w.parent=vm.runInNewContext('globalThis',root);
  return {root,w,V:root.YWVoyage,advance:n=>time+=n};
}
test('One confirmed district, no overwriting or extending an earlier offer',()=>{
  const {V,w,advance}=lab();
  for(const area of areas){
    assert(V.fromStation(w,area.key));
    const card=V.offer();
    assert.deepEqual(Object.keys(card).sort(),['code','token']);
    assert.equal(card.code,'city-'+area.key);
    assert(!V.fromStation(w,'harbor'));
    V.consume(randomUUID());
    assert.equal(V.offer().token,card.token);
    advance(120000);
    assert.equal(V.offer().token,card.token);
    advance(1);
    assert.equal(V.offer(),null);
  }
});
test('Only the current visible journal may hold a district choice',()=>{
  for(const mutate of [
    ({w})=>w.document.hidden=true,({w})=>w.document.querySelector=()=>null,
    ({w})=>w.frameElement.isConnected=false,({w})=>w.frameElement.getClientRects=()=>[],
    ({w})=>w.location.pathname='/os/Link.html',({w})=>w.WOS.isCurrentProfile=()=>false,
    ({root})=>root.YWIdn.isCurrent=()=>false,({root})=>root.YowenID.session=()=>null,
  ]){
    const x=lab();mutate(x);
    assert.equal(x.V.fromStation(x.w,'academy'),false);
    assert.equal(x.V.offer(),null);
  }
  for(const mutate of [({root})=>root.YWDreamDB={},({root})=>root.YWIdn.scope='another',
    ({root})=>root.YowenID.session=()=>({id:'different'}),({root})=>root.YowenID.session=()=>null,({advance})=>advance(-1)]){
    const x=lab();
    for(const key of [undefined,null,0,['center'],'room-ocean','unknown','center/1'])assert.equal(x.V.fromStation(x.w,key),false);
    assert(x.V.fromStation(x.w,'academy'));
    mutate(x);
    assert.equal(x.V.offer(),null);
  }
});
