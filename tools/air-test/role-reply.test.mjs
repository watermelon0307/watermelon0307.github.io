import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as box from '../../os/air/questions.mjs';
import {replyCopy,write} from '../../os/air/program.mjs';
import * as v from '../../os/air/views.mjs';

const show={inbox:1,id:'hidden-show',cursor:'old',me:'private-me',owner:'private-me',host:true,
  edition:2,phase:'live',scope:'only-me',rev:8,name:'private-room',title:'private-title'};
const pair={question:{kind:'question',name:'private-name',author:'private-who',mine:false,seq:4,
  text:'<b>Private listener words</b>',at:'2026-12-21T00:01:00Z'},answer:null};
const data={v:1,id:show.id,cursor:show.cursor,me:show.me,filter:'all',focus:4,items:[pair],more:false};
const actor={name:'舟',cid:'hidden-actor',created:4,thoughts:'PRIVATE',show,pair};
const route={mode:'own',provider:'test',model:'radio',char:'ok'};
const preview={route,excerpt:'private voice'};
const content=replyCopy(actor,'  海邊的早晨  ','像寫明信片','zh-Hant');

test('The actual prompt contains only deliberate presenter, style and host notes',()=>{
  for(const locale of ['zh-Hant','zh-Hans','ja','ko','en']){
    const line=replyCopy(actor,'  海邊的早晨  ','像寫明信片',locale);
    assert.deepEqual(JSON.parse(line.prompt),{presenter:'舟',notes:'海邊的早晨',style:'像寫明信片'});
    assert.match(line.system,/JSON/);
    assert.match(line.system,/繁體中文|简体中文|日本語|한국어|English/);
    const check=v.draftPrompt({preview,content:line,letter:true}).html;
    assert.match(check,/data-brief/);
    assert.doesNotMatch(line.prompt,/private|hidden-/i);
    assert.doesNotMatch(check,/private-name|private voice|hidden-|private-who/i);
    assert.match(check,/海邊的早晨/);
    assert.match(check,/data-act="generate"/);
  }
  for(const args of [[null,'a','','ja'],[actor,'','','ja'],[actor,'a',null,'en'],[actor,pair,'','en'],
    [actor,'a','s'.repeat(361),'en'],[actor,'a'.repeat(241),'','ko'],[actor,'a','','constructor']])
    assert.throws(()=>replyCopy(...args),/REQUIRED/);
  const html=v.preview(actor,preview,null,true).html;
  assert.match(html,/回信重點/);
  assert.doesNotMatch(html,/private voice|Private listener words/);
});

test('Only a live host sees a role option. The byline survives editing, archival and text normalization',()=>{
  for(const data of [{phase:'ended'},{muted:true},{host:false},{me:'other'},{inbox:null}])
    assert.doesNotMatch(box.list({...show,...data},{items:[pair],stack:[]}).html,/qRole/);
  assert.match(box.list(show,{items:[pair],stack:[]}).html,/data-act="qRole"/);
  const result=box.signed(show,pair,actor,'  清晨\n  第一班車  ');
  assert.equal(result.p_text,'〔AI · 舟〕 清晨   第一班車');
  assert.equal(result.p_question,4);
  assert(!JSON.stringify(result).includes(pair.question.author));
  assert(!JSON.stringify(result).includes(actor.cid));
  const max=640-box.signature(actor).length-1;
  assert.equal(box.signed(show,pair,actor,'a'.repeat(max)).p_text.length,640);
  assert.throws(()=>box.signed(show,pair,actor,'a'.repeat(max+1)),/LINK_AIR_INPUT/);
  for(const name of ['','\u2066abc','\u202e','abc\n','x'.repeat(33),'〔誤導〕'])
    assert.throws(()=>box.signature({name}),/role_permission/);
  for(const raw of ['','  ','\u202etest'])assert.throws(()=>box.signed(show,pair,actor,raw),/LINK_AIR_INPUT/);
  const html=box.letter(pair,{actor,text:'</textarea><img>'}).html;
  assert.doesNotMatch(html,/<img>|<b>Private/);
  assert.match(html,/〔AI · 舟〕/);
  const rendered=box.review(show,pair,result.p_text).html;
  assert.match(rendered,/〔AI · 舟〕/);
});

test('Source checks reject a different author, changed text, another cursor, an answer or a missing question',async()=>{
  const s={call:async(name,args)=>{
    assert.equal(name,'questions');
    assert.deepEqual(args,{p_show:show.id,p_me:show.me,p_cursor:show.cursor,p_focus:4,p_filter:'all',p_before:null});
    return packet;
  }};
  let packet=data;
  await box.verifySource(s,show,pair);
  const question=pair.question;
  const answer={...question,seq:5,kind:'note',author:show.owner,mine:true};
  for(const altered of [{items:[]},{items:[{question,answer}]},{cursor:'new'},...['author','text','at'].map(k=>
    ({items:[{question:{...question,[k]:k==='at'?'2026-12-22T01:00:00Z':'replaced'},answer:null}]}))]){
    packet={...data,...altered};
    await assert.rejects(()=>box.verifySource(s,show,pair));
  }
});

test('An unavailable question blocks inference. Withdrawal during inference discards the draft',async()=>{
  let blocked=0,checks=0,calls=0;
  const s={show,call:async name=>{
    if(name==='state')return {same:true,id:show.id,cursor:show.cursor};
    assert.equal(name,'questions');
    return ++checks===blocked?{...data,items:[]}:data;
  }};
  const W={api:async(path,opt)=>{
    if(path.startsWith('/api/core/stage/actors/'))return {id:actor.cid,name:actor.name,createdAt:4,excerpt:preview.excerpt};
    assert.equal(path,'/api/ai/design');
    assert.equal(opt.body.prompt,content.prompt);
    assert(!JSON.stringify(opt.body).includes('private-name'));
    calls++;
    return {route,text:'海邊的風很輕。'};
  }};
  const tryWrite=()=>write({W,s,show,actor,preview,content,current:()=>true,
    signal:new AbortController().signal,verifySource:view=>box.verifySource(s,view,pair)});
  blocked=1;
  await assert.rejects(tryWrite(),/LINK_AIR_ENTRY/);
  assert.equal(calls,0);
  checks=0;blocked=2;
  await assert.rejects(tryWrite(),/LINK_AIR_ENTRY/);
  assert.equal(calls,1);
  checks=0;blocked=0;
  assert.equal((await tryWrite()).text,'海邊的風很輕。');
  assert.equal(calls,2);assert.equal(checks,2);
});
