import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trackNames} from '../../os/air/music.mjs';
import {introCopy,songCard,write} from '../../os/air/program.mjs';
import {setlist,actorSelect,preview,draftPrompt} from '../../os/air/views.mjs';
import {view} from '../../os/air/poll.mjs';

const show={id:'show',phase:'live',me:'h',host:true,scope:'station',owner:'h',
  cursor:'c0',edition:4,mix:{v:1},now:'2027-01-01T12:00:00Z',
  poll:{v:1,stage:'closed',round:1,tracks:['pool','rain'],counts:[4,0],queued:'pool'}};
const actor={cid:'uid_private',name:'舟',created:4,bio:'PRIVATE',relation:'private'};
const deck={cue:{track:'paper'},queue:['pool']};
const seat={mine:true,active:true,id:'g',ticket:'a',until:'2027-01-01T12:00:20Z'};
const fan={...show,host:false,me:'g'};
const writer={...fan,duet:{v:1,seat}};
const containsIntro=body=>/data-act="intro"/.test(body.html);
test('entries respect the actual seat and which track was adopted',()=>{
  for(const s of [fan,{...writer,muted:true},{...writer,now:seat.until},{...show,muted:true}]){
    assert(!containsIntro(view(s,deck)));
    assert(!containsIntro(setlist(s,deck)));
  }
  for(const s of [writer,show]){
    const calls=x=>[...x.html.matchAll(/data-act="intro" data-id="(\w+)"/g)].map(m=>m[1]);
    assert.deepEqual(calls(view(s,deck)),['pool']);
    assert.deepEqual(calls(setlist(s,deck)),['paper','pool']);
    assert.deepEqual(calls(view({...s,poll:{...s.poll,queued:undefined}},deck)),[]);
    assert.deepEqual(calls(setlist(s,{cue:null,queue:[]})),[]);
  }
});
test('only allowlisted title and colour, name and explicit edits enter model input',()=>{
  for(const lang of ['zh-Hant','zh-Hans','ja','ko','en']){
    globalThis.WarmthI18n={lang:()=>lang};
    for(const track of Object.keys(trackNames)){
      const info=songCard(track);
      assert(Object.isFrozen(info));
      assert.deepEqual(Object.keys(info).sort(),['sound','title']);
      assert(info.sound&&info.title);
      if(lang==='en')assert(!/[一-龥]/.test(info.sound+info.title));
      const material=introCopy(actor,track,'  海星  ','平實',lang);
      const data=JSON.parse(material.prompt);
      assert.deepEqual(data,{track:info,presenter:actor.name,style:'平實',theme:'海星'});
      assert.doesNotMatch(JSON.stringify(material),/uid_private|PRIVATE/);
      const cue={track,...info};
      const menu=actorSelect([actor],cue);
      assert(!menu.html.includes('name="method"'));
      const brief=preview(actor,{route:{mode:'own'},excerpt:'PRIVATE'},cue);
      assert(brief.html.includes(info.sound));
      assert(!brief.html.includes('PRIVATE'));
      const content=introCopy(actor,track,'<tag>','<p>hello</p>',lang);
      const review=draftPrompt({cue,content,preview:{route:{mode:'own'}}}).html;
      assert.match(review,/introReview/);
      assert.match(review,/&lt;tag&gt;/);
      assert.match(review,/&lt;p&gt;hello&lt;\/p&gt;/);
      assert.doesNotMatch(review,/<tag>|<p>hello/);
    }
  }
  delete globalThis.WarmthI18n;
  for(const key of ['__proto__','toString','constructor',{},['rain'],'',null])assert.throws(()=>songCard(key));
  assert.throws(()=>introCopy(actor,'pool','','','bogus'));
  assert.throws(()=>introCopy(actor,'pool','x'.repeat(241),'','ko'));
  assert.throws(()=>introCopy(actor,'pool','','x'.repeat(361),'ja'));
});
test('permission loss before generation does not call even the character endpoint',async()=>{
  let calls=0;
  const s={show:writer,call:async()=>fan,time:()=>Date.parse(show.now)};
  await assert.rejects(write({W:{api:()=>{calls++;}},s,show:writer,actor,preview:{},
    content:introCopy(actor,'pool','','','en'),signal:new AbortController().signal,current:()=>true}),/CHANGED/);
  assert.equal(calls,0);
});
