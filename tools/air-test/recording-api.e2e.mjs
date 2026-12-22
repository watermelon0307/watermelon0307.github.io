// Isolated SQLite and local app routes only. A general radio episode,
// including its playback service and private notes, cannot enter exports.
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  const data=await station(page);
  const result=await page.evaluate(async({id,path,other,otherEp})=>{
    const db=YWVecMemApp.db,studio=path+'/studio';
    const record=sid=>path+'/recording/'+sid;
    const status=async target=>(await fetch('/api/'+target)).status;
    const state=await api(studio);
    const draft={title:'留一盞燈',parts:[{text:'月光灑在紙上。',score:'paper'},{text:'下一站',score:''}]};
    const saved=await api(studio,{v:1,stationAt:state.stationAt,rev:state.rev,op:'save',draft});
    const {episode}=await api(studio,{v:1,stationAt:state.stationAt,rev:saved.rev,op:'finish'});
    const before=db.get('SELECT * FROM an_shows WHERE id=?',episode);
    const shelf=await api(path+'/library');
    const preview=await api(record(episode));
    const same=JSON.stringify(before)===JSON.stringify(db.get('SELECT * FROM an_shows WHERE id=?',episode));
    const music={caption:'月亮還在水面。',gen:'ai',who:'piano',score:'pool'};
    const basis=JSON.stringify({kind:'special',format:'walk',v:1,facts:['private-facts']});
    db.run('INSERT INTO an_shows(id,room,host,title,segs,basis,gen,created_at,ask,route) VALUES(?,?,?,?,?,?,?,?,?,?)',
      'water',id,'piano','潮汐',JSON.stringify([music]),basis,'ai',sim.now-99000,'private-topic',JSON.stringify({id:'private-route'}));
    const special=await api(record('water'));
    const denied={
      wrong:await status('an/rooms/'+other+'/fm/recording/'+episode),
      unrelated:await status(record(otherEp.id)),
      external:await status(record('show_23')),story:await status(record('show_29')),
      profile:YWAngelRoom.fmRecording({db,current:()=>false},id,episode).status
    };
    const edit=(key,value)=>db.run('UPDATE an_shows SET '+key+'=? WHERE id=?',value,'water');
    for(const [name,part] of [['foreign',{...music,score:'other'}],['extra',{...music,url:'https://invalid.example'}],
      ['owner',{...music,who:'me'}],['control',{...music,caption:'\u0001'}],['long',{...music,caption:'a'.repeat(321)}]]){
      edit('segs',JSON.stringify([part]));
      denied[name]=await status(record('water'));
    }
    edit('segs',JSON.stringify([{...music,who:'elsewhere'}]));
    edit('host','elsewhere');
    denied.otherHost=await status(record('water'));
    db.run('UPDATE an_accounts SET mine=0 WHERE id=?','piano');
    denied.notMine=await status(record(episode));
    db.run('UPDATE an_accounts SET mine=1 WHERE id=?','piano');
    db.run('UPDATE an_shows SET deleted_at=? WHERE id=?',sim.now,episode);
    denied.removed=await status(record(episode));
    return {preview,special,draft,same,denied,played:before.played_at,calls:sim.calls,
      untouched:JSON.stringify(shelf)===JSON.stringify(await api(path+'/library'))};
  },data);
  assert.deepEqual(result.preview.parts,result.draft.parts);
  assert.equal(result.preview.kind,'studio');assert.equal(result.special.kind,'special');
  assert.deepEqual(result.special.parts,[{text:'月亮還在水面。',score:'pool'}]);
  for(const row of [result.preview,result.special]){
    assert.deepEqual(Object.keys(row).sort(),['at','kind','parts','stationAt','title','v']);
    assert.doesNotMatch(JSON.stringify(row),/private-|piano|route|facts|https:/);
  }
  assert(result.same&&result.untouched);
  assert.equal(result.played,null);assert.equal(result.calls,0);
  assert.deepEqual(result.denied,{wrong:404,unrelated:404,external:403,story:403,profile:409,foreign:403,
    extra:403,owner:403,control:409,long:403,otherHost:403,notMine:403,removed:404});
  console.log('Owned originals only, no actor or provider data, replay or library mutation. Rejected',Object.keys(result.denied).length,'cases');
});
