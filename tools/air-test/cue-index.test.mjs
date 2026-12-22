import assert from 'node:assert/strict';
import test from 'node:test';
import {episodeCues,findCues,parseCue,publicCue} from '../../os/air/cue-index.mjs';
import {storyList} from '../../os/air/letters.mjs';
const rows=storyList().flatMap(e=>episodeCues(e.id));
test('every issue has a one-based public link for every timed cue and no extra parameters',()=>{
  assert.equal(rows.length,84);
  assert.equal(new Set(rows.map(r=>publicCue(r.id,r.index))).size,84);
  for(const {id,story,index,from,line,role} of rows){
    const url=new URL(publicCue(id,index));
    assert.equal(url.origin,'https://watermelon0307.github.io');
    assert.equal(url.pathname,'/docs/'+story.slug+'.html');
    assert.equal(url.search,'');assert.equal(url.hash,'#cue='+(index+1));
    assert.equal(parseCue(id,url.hash),index);
    assert.equal(from,story.cues[index].from);
    assert.equal(role,story.cues[index].role||'旁白');
    assert(line.length);
  }
});
test('malformed or unrelated fragments and unpublished indexes are ignored',()=>{
  for(const hash of [0,{},null,undefined,'','#','42','#cue=-1','#cue=+4','#cue=０２','#cue=01','#cue=0','#cue=4.0',
    '#cue=41 ','#cue=41%20','#cue=42?x','#cue=42&v=1','#cue=43','#cue=3#cue=1','#cue=1\n','#cue=__proto__']){
    assert.equal(parseCue('tide3',hash),null);
  }
  for(const [id,n] of [['tide1',12],['tide2',30],['tide3',42],['tide3',-1],['tide3',0.5],
    ['tide3','2'],['tide3','__proto__'],['__proto__',0],['',0],['tide3?x',0]]){
    assert.equal(publicCue(id,n),'');
  }
  assert.deepEqual(episodeCues('other'),[]);
  assert.equal(parseCue('tide1','#cue=13'),null);
  assert.equal(parseCue('tide2','#cue=31'),null);
  assert.equal(parseCue(null,'#cue=1'),null);
});
test('filter text, SFX and speaker inside allowed episodes; script spelling, punctuation and empty terms',()=>{
  assert.equal(findCues(rows,'').length,84);
  assert.equal(findCues(rows,'','旁白').length,12);
  assert.equal(findCues(rows,'','音效').length,12);
  assert.equal(findCues(rows,'','廣播').length,3);
  assert.equal(findCues(rows,'','郵差','tide1').length,0);
  assert.equal(findCues(rows,'','','tide2').length,30);
  for(const phrase of ['郵差 海','邮差　海','  郵差。  海！  ']){
    const results=findCues(rows,phrase);
    assert.equal(results.length,4);
    assert(results.every(r=>r.line.includes('海')&&r.role==='郵差'));
  }
  for(const phrase of ['輕一點','轻一点','轻，一点','馆员 轻一点','館員｜輕一點']){
    assert.deepEqual(findCues(rows,phrase).map(r=>r.index),[41]);
  }
  assert(findCues(rows,'郵差').some(r=>r.role==='氣象員'));
  assert.equal(findCues(rows,'郵差 海','氣象員').length,2);
  assert.equal(findCues(rows,'電臺')[0].index,0);
  assert.equal(findCues(rows,'水壶','音效')[0].id,'tide3');
  assert.deepEqual(findCues(rows,'水壶','郵差'),[]);
  assert.deepEqual(findCues(rows,'，。！'),[]);
  assert.deepEqual(findCues(rows,'尚未發行的故事'),[]);
});
test('chapter and score fallback keeps one position per match and respects scope',()=>{
  const music=findCues(rows,'海岸讯号');
  assert.deepEqual(music.map(x=>[x.id,x.index,x.chapterMatch]),[['tide1',9,true],['tide3',21,true]]);
  assert.deepEqual(findCues(rows,'海岸訊號','','tide1'),music.slice(0,1));
  assert.equal(findCues(rows,'书签就是车票')[0].chapter,'書籤就是車票');
  assert.equal(findCues(rows,'三點山頂有海').every(r=>!r.chapterMatch),true);
});
