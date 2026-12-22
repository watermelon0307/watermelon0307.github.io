// Real loopback SQLite profile. Cover the personal studio API separately
// from the character generator and the networked group station.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
import {trackNames} from '../../os/air/music.mjs';

await withAngel(async page=>{
  const main=await station(page);
  const results=await page.evaluate(async({path,id,other})=>{
    const db=YWVecMemApp.db;
    const self=await api('an/rooms',{kind:'radio',title:'黃昏手札',host:'me'});
    const own='an/rooms/'+self.id+'/fm',studio=path+'/studio',key='an:fm.studio.'+id;
    const before=await api(studio),out=[],selfFirst=await api(own+'/studio');
    const request=(state,op,extra={})=>({v:1,op,rev:state.rev,stationAt:state.stationAt,...extra});
    const save=(draft,state=before)=>request(state,'save',{draft});
    const raw=async(label,packet,where=studio)=>{
      const response=await fetch('/api/'+where,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(packet)});
      out.push([label,response.status]);
    };
    const demo={title:'航行 🌊',parts:[{text:'石階與潮汐。',score:'rain'},{text:'',score:'midnight'},{text:'又遇見月亮。',score:''}]};
    const extend=extra=>({...demo,parts:[{...demo.parts[0],...extra}]});
    await raw('no content',request(before,'finish'));
    await raw('version',{...save(demo),v:2});
    await raw('forged host',{...save(demo),host:'piano'});
    await raw('forged role',save(extend({who:'piano'})));
    await raw('link',save(extend({url:'https://example.invalid'})));
    await raw('remote',save(extend({score:'https://example.invalid'})));
    await raw('unknown',save(extend({score:'toString'})));
    await raw('too long',save(extend({text:'🌊'.repeat(321)})));
    await raw('title',save({...demo,title:'題'.repeat(49)}));
    await raw('too many',save({...demo,parts:Array(13).fill(demo.parts[0])}));
    await raw('room stamp',{...save(demo),stationAt:0});
    const empty=await api(studio,save(extend({text:'  ',score:''})));
    await raw('blank',request(empty,'finish'));
    await raw('discard',request(empty,'discard'));
    const discarded=await api(studio,request(empty,'discard',{confirm:true}));
    const state=await api(studio,save(demo,discarded));
    const also=await api(own+'/studio',save(extend({text:'🌊'.repeat(320)}),selfFirst));
    const personal=await api(own+'/studio',request(also,'finish'));
    await raw('stale draft',save(extend({text:'不該存下'}),discarded));
    const pending=request(state,'finish');
    await raw('swap',{...pending,draft:extend({text:'變更'})});
    const count=()=>db.get('SELECT COUNT(*) n FROM an_shows WHERE room=?',id).n;
    const blocked=YWAngelRoom.fmStudio({db,current:()=>false},id,pending);
    const denied=YWAngelRoom.fmStudio({db,current:()=>true,bad:()=>true},id,pending);
    const original=count();
    let fail='';
    // Cause a write after inserting the show to fail. The insert must roll
    // back and the unconsumed draft must still be readable.
    const faulty=new Proxy(db,{get(x,k){
      if(k==='setSetting')return (name,value)=>{
        if(name===key)throw Error('simulated quota');
        return x.setSetting(name,value);
      };
      return Reflect.get(x,k,x);
    }});
    try{
      db.tx(()=>YWAngelRoom.fmStudio({db:faulty,current:()=>true,id:()=> 'test_fail',now:()=>Date.now()},id,pending));
    }catch(e){fail=e.message;}
    const unchanged=original===count()&&JSON.stringify(state)===JSON.stringify(await api(studio));
    const pair=await Promise.all([api(studio,pending),api(studio,pending)]);
    const sid=pair[0].episode;
    const hidden=db.get('SELECT * FROM an_shows WHERE id=?',sid);
    const entry=await api(path+'/episode/'+sid);
    const library=await api(path+'/library');
    const marked=await api(path+'/library',{id:sid,at:entry.at,i:1,rev:library.rev,op:'mark'});
    const find=async text=>(await api(path+'/search',{text})).items.map(x=>[x.id,x.i]);
    const byText=await find('遇見月亮'),byScore=await find('午夜留聲機');
    const next=await api(studio,save({title:'第二份',parts:[{text:'下一集',score:''}]},pair[0]));
    const retry=await api(studio,pending);
    await api('an/fm/shows/'+sid,{},'DELETE');
    await raw('removed episode',pending);
    const noSearch=await find('遇見月亮'),noMarks=await api(path+'/library');
    await api('an/fm/shows/'+sid+'/restore',{});
    const recovered=await api(path+'/library');
    const difference=count()-original;
    db.run("UPDATE an_accounts SET mine=0 WHERE id='piano'");
    await raw('other author',request(next,'finish'));
    db.run("UPDATE an_accounts SET mine=1 WHERE id='piano'");
    await api('an/rooms/'+id+'/close',{});
    const closed=await api(studio);
    await raw('closed',request(next,'finish'));
    await raw('closed write',save(demo,next));
    const separate=await api('an/rooms/'+other+'/fm/studio');
    const ownShow=await api(own+'/episode/'+personal.episode);
    db.setSetting(key,{v:998});
    await raw('unsupported',request(next,'discard',{confirm:true}));
    const future=db.getSetting(key,null);
    const charged=db.getSetting('an:fm.st',null);
    YWAngel.rollbackStep(db,'fm');
    return {out,before,blocked:blocked.status,denied:denied.status,fail,unchanged,difference,pair,sid,
      hidden,entry,demo,byText,byScore,marked,noMarks,noSearch,recovered,next,retry,closed,
      separate,ownShow,future,cleared:db.getSetting(key,null),charged,calls:sim.calls};
  },main);
  const r=results;
  assert.deepEqual(r.out,[['no content',400],['version',400],['forged host',400],['forged role',400],['link',400],
    ['remote',400],['unknown',400],['too long',400],['title',400],['too many',400],['room stamp',409],
    ['blank',400],['discard',400],['stale draft',409],['swap',400],['removed episode',409],['other author',403],
    ['closed',409],['closed write',409],['unsupported',409]]);
  assert.deepEqual(r.before.scores,trackNames);
  assert.equal(r.before.draft,null);assert.equal(r.separate.draft,null);
  assert.equal(r.blocked,409);assert.equal(r.denied,400);
  assert.equal(r.fail,'simulated quota');assert.equal(r.unchanged,true);assert.equal(r.difference,1);
  assert.deepEqual(r.pair.map(x=>x.episode),[r.sid,r.sid]);
  assert.deepEqual(r.pair.map(x=>x.repeated).sort(),[false,true]);
  assert.equal(r.pair[0].draft,null);assert.equal(r.pair[1].draft,null);
  assert.equal(r.hidden.host,'me');assert.equal(r.hidden.gen,'user');
  for(const part of JSON.parse(r.hidden.segs)){
    assert.equal(part.who,'me');assert.equal(part.text,undefined);assert.equal(part.song,undefined);
  }
  assert.equal(r.entry.host.id,'me');assert.equal(r.entry.genLabel,'我自編');
  assert.deepEqual(r.entry.segs.map(x=>[x.who,x.text,x.genLabel,x.song?.score||'']),
    r.demo.parts.map(x=>['me',x.text,'我自編',x.score]));
  assert.deepEqual(r.byText,[[r.sid,2]]);assert.deepEqual(r.byScore,[[r.sid,1]]);
  assert.equal(r.marked.marks[0].song,'午夜留聲機 · ANGEL FM');
  assert.deepEqual(r.noMarks.marks,[]);assert.deepEqual(r.noSearch,[]);
  assert.deepEqual(r.recovered.marks,r.marked.marks);
  assert.equal(r.retry.repeated,true);assert.equal(r.retry.episode,r.sid);
  assert.deepEqual(r.retry.draft,r.next.draft);assert.equal(r.closed.open,false);
  assert.deepEqual(r.closed.draft,r.next.draft);
  assert.equal(r.ownShow.segs[0].text,'🌊'.repeat(320));
  assert.deepEqual(r.future,{v:998});assert.equal(r.cleared,null);
  assert.equal(r.calls,0);assert.equal(r.charged,null);
  console.log('Custom FM. Draft, live authorization, private captions, failed receipt rollback, concurrent finish, search, trash, no generation.');
});
