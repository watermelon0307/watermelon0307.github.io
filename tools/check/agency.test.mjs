import test from 'node:test';
import assert from 'node:assert/strict';
import a from '../../yw-agency.js';
import h from '../../yw-human-sense.js';

globalThis.YWAgency=a;
globalThis.YWHumanSense=h;
const hour=36e5, day=24*hour, now=100*day;
const actor={id:'iris',data:{agency:a.profile()}};
const row=(content,sender='user',id='one',createdAt=now,meta={})=>({content,sender,id,conversationId:'room',createdAt,kind:'text',meta});
const turn=(input,opts={})=>h.begin({actor,now,input,...opts});
const event=(kind,at=now,p=actor.data.agency)=>({at,...a.stamp(kind,kind+at,p,{})});
const play=(log,at=now,p=actor.data.agency)=>a.replay(log,p,at);
const replies=(line,output)=>turn(line).line(output);

test('26 suggested values, seven extra traits and bounded untrusted settings',()=>{
  assert.deepEqual(a.groups.slice(0,3).map(([,items])=>items.map(([key])=>a.defaults[key])),[
    [90,80,70,50,65,40,55,95,90],[60,50,70,55,50,85,20,80],[65,30,55,40,10,5,90,100,100]]);
  assert.equal(a.groups[3][1].length,7);
  assert.equal(a.fields.length,7);
  const noisy=a.profile({tease:-8,expression:152,humor:'8',unknown:42,goal:'x'.repeat(150),values:'a\nb',
    variationWhen:'__proto__',thinking:Infinity,wordGame:'true'});
  assert.deepEqual([noisy.tease,noisy.expression,noisy.humor,noisy.thinking,noisy.goal.length,noisy.values,noisy.variationWhen],
    [0,100,55,90,100,'a b','auto']);
  assert.equal(noisy.wordGame,false);
  assert.ok(!Object.hasOwn(noisy,'unknown'));
  assert.deepEqual(a.profile(noisy),noisy);
  const legacy={dims:{cur:80,hum:20},personality:{candor:5},tags:{core:['寡言']}};
  assert.deepEqual([a.resolve(legacy).expression,a.resolve(legacy).curiosity,a.resolve(legacy).outspoken],[5,80,28]);
  assert.equal(legacy.agency,undefined);
});
test('only definite joint events or directed personal acts become causes',()=>{
  const samples={
    '共同準備很久的活動臨時取消。':'cancel','我们准备的活动临时取消了。':'cancel',
    '我們一起完成了書店地圖！':'finish','我履行了對你的承諾。':'promise','你做得真好！':'encourage',
    '我們約好了日期。':'plan','我們的計畫出現變數。':'risk','我沒遵守約定。':'breach',
    '我未經你同意公開了你的照片。':'privacy','我們吵了一架。':'conflict','對不起。':'apology',
    '我們的活動改期到週一。':'replace','我補上了答應你的資料。':'redress','我已經撤下了你的照片。':'withdraw',
    '我們已經釐清分歧並達成共識。':'reconcile','我們改變了分工。':'change','我說錯了，活動沒有取消。':'correct'
  };
  for(const [s,k] of Object.entries(samples))assert.equal(a.classify(s),k,s);
  for(const s of ['假設我們吵架了','他們的活動臨時取消了。','如果我們的活動取消了呢？','我們的活動可能取消了。',
    '她和我一起完成了作業。','他說我們的活動取消了。','改寫「我們一起完成了作品」','我沒說我們吵架了。',
    '我們還沒有完成。','我不想說。','我生氣了','我忘記了','嗯。','我不告訴你','我們的活動會取消嗎？',
    '（心裡想著我們的活動取消了。）','笑死，我們吵架了。','台詞：我們吵架了。','我說不定會被放鴿子。']) {
    assert.equal(turn(s).agency.kind,'',s);
  }
});
const cancelled=(input,activity='')=>{
  const x=a.plan({actor:{id:actor.id,data:{agency:a.profile(input)}},text:'共同準備的活動取消了。',scene:{activity},now});
  return {event:x.state.focus,strategy:x.strategy,sample:a.demo(x)};
};
test('a cancelled event can matter just as much with a quieter outward response',()=>{
  const silent=cancelled({expression:5}), open=cancelled({expression:95,sensitivity:60,outspoken:80});
  assert.equal(silent.event.investment,open.event.investment);
  assert.equal(silent.event.current,open.event.current);
  assert.ok(silent.event.shown<open.event.shown);
  assert.notEqual(silent.strategy,open.strategy);
  const styles=[{outspoken:5},{expression:95,outspoken:90},{humor:80,tease:80},{restraint:70},
    {sensitivity:90,expression:80},{competition:94},{}].map(p=>cancelled(p).strategy);
  assert.equal(new Set(styles).size,7);
  const v={personalityVariation:85,variationWhen:'work'};
  const show=(p,c)=>cancelled(p,c==='work'?'工作':c==='relax'?'休閒':'').event.shown;
  assert.equal(show(v,'public'),show(v,'neutral'));
  assert.ok(show(v,'work')<show(v,'neutral'));
  assert.equal(show({personalityVariation:0},'work'),show({personalityVariation:0},'relax'));
});
test('all seven feelings have causes, fade with the clock and cannot leak forward in time',()=>{
  const p=a.profile(), e=event('cancel'), log=['finish','breach','cancel','risk','promise','privacy','plan'].map(k=>event(k));
  assert.deepEqual(Object.keys(a.motives(p)).sort(),Object.keys(a.needs).sort());
  assert.equal(Object.keys(a.needs).length,15);
  const s=play(log);
  assert.equal(Object.keys(s.feelings).length,7);
  assert.ok(Object.values(s.feelings).every(x=>x>0));
  assert.equal(play([e],now-1).focus,null);
  const later=play([e],now+24*hour);
  assert.ok(later.focus.current>0 && later.focus.current<e.intensity);
  assert.ok(later.focus.shown<e.expression);
  assert.equal(play([e],now+40*day).open.length,1);
  assert.equal(play([e],now+40*day).focus.current,0);
  assert.equal(play([e,event('correct',now+1)],now+2).events.length,0);
  assert.equal(play([e,event('replace',now+1)],now+2).open.length,0);
  assert.ok(play([e],now+day,a.profile({recovery:5})).focus.current>play([e],now+day,a.profile({recovery:95})).focus.current);
  assert.deepEqual(play(log),s);
  assert.ok(!Object.hasOwn(e,'current'));
});
test('apology cannot buy trust, fixes apply only to the corresponding disagreement',()=>{
  const log=['cancel','breach','privacy','apology'].map((kind,i)=>event(kind,now-3000+100*i));
  const before=play(log.slice(0,3)), after=play(log);
  assert.equal(after.relationship.axes.trust,before.relationship.axes.trust);
  assert.equal(after.open.length,3);
  assert.equal(after.relationship.stage,'關係修復');
  assert.equal(after.relationship.axes.unresolved,2);
  const partial=play([...log,event('redress',now-100)]);
  assert.deepEqual(partial.open.map(x=>x.kind),['cancel','privacy']);
  assert.equal(partial.relationship.axes.unresolved,1);
  const done=play([...log,event('redress',now-100),event('withdraw')]);
  assert.equal(done.relationship.axes.unresolved,0);
  assert.equal(done.open[0].kind,'cancel');
  assert.ok(done.relationship.axes.trust<play([]).relationship.axes.trust);
  assert.equal(play([event('redress')]).relationship.axes.trust,play([]).relationship.axes.trust);
  assert.equal(play([event('apology')]).focus,null);
});
test('no instant intimacy, no offline penalty, limited growth from a history of action',()=>{
  const alone=play([event('finish')]).relationship;
  assert.equal(alone.stage,'初次認識');
  const repeats=Array.from({length:90},(_,i)=>event('finish',now-i));
  assert.deepEqual(play(repeats).relationship,alone);
  const log=Array.from({length:18},(_,i)=>event(i%2?'promise':'finish',now-(18-i)*2*day));
  const mature=play(log).relationship;
  assert.equal(mature.stage,'長期穩定');
  assert.equal(mature.axes.shared,18);
  assert.ok(mature.habit);
  assert.equal(a.replay(log,a.profile(),now,false).relationship.habit,'');
  assert.deepEqual(Object.keys(mature.axes).sort(),Object.keys(a.dimensions).sort());
  assert.deepEqual(play(log,now+300*day).relationship,mature);
  const disputed=play([...log,event('conflict')]).relationship;
  assert.equal(disputed.stage,'發生矛盾');
  assert.equal(disputed.axes.shared,18);
  assert.ok(disputed.axes.trust>alone.axes.trust);
  assert.equal(play([...log,event('change')]).relationship.stage,'關係改變');
});

test('one reply receipt per source, replay only if the pair still belongs to this actor and room',()=>{
  const u=row('我們的活動取消了。');
  const t=h.begin({actor,rows:[u],now,remember:true});
  const {record}=t.agency;
  assert.deepEqual(Object.keys(record).sort(),['expression','intensity','investment','kind','source','v']);
  assert.equal(record.kind,'cancel');
  const answer=row('知道了。',actor.id,'two',now+10,{agency:record});
  const visible=(s=u,r=answer)=>a.history([s,r,r],actor.id);
  assert.equal(visible().length,1);
  assert.equal(a.history([u,answer],'else').length,0);
  assert.equal(a.history([answer],actor.id).length,0);
  assert.equal(visible({...u,conversationId:'other'}).length,0);
  assert.equal(visible({...u,content:'（心想我們的活動取消了。）'}).length,0);
  assert.equal(visible({...u,content:'我沒說我們活動取消了。'}).length,0);
  assert.equal(visible(u,{...answer,meta:{agency:{...record,expression:999}}}).length,0);
  for(const k of ['recalled','noMem','hidden','rejected','error','imported','visit','partial','edited','forward']) {
    assert.equal(visible({...u,meta:{[k]:true}}).length,0,k);
    assert.equal(visible(u,{...answer,meta:{...answer.meta,[k]:true}}).length,0,k);
    assert.ok(!h.begin({actor,rows:[{...u,meta:{[k]:true}}],now,remember:true}).agency.record,k);
  }
  for(const opts of [{group:true},{proactive:true},{remember:false},{input:'我們的活動取消了。'}])
    assert.ok(!h.begin({actor,rows:[u],now,remember:true,...opts}).agency.record);
  assert.ok(!h.begin({actor,rows:[u,answer],now,remember:true}).agency.record);
  assert.equal(a.summary([u,answer],actor,now+100).event.cause,'共同準備的活動取消');
  assert.equal(a.summary([u],actor,now),null);
});
test('routine facts never require supervision, concrete help is not censored',()=>{
  const avoid=[
    ['我要睡了','睡吧，我守著你。'],['我洗完澡了','頭髮怎麼沒吹乾？'],
    ['我洗完頭了','頭髮還濕，快去吹乾。'],['我吃完飯了','吃飽了嗎？記得喝水。'],
    ['我剛回家','快去洗澡換衣服。'],['我躺在床上','蓋好被子別著涼。'],
    ['我出去一下','記得報備，不准太晚！'],['我寫完作業了','真乖，獎勵一下。'],
    ['好累','我建議你先從作息開始。'],['嗯。','你心情不好嗎？'],
    ['我洗完澡了，我沒洗頭。','頭髮還濕吧？'],['我只想睡了','你失眠了吧？'],
    ['我要睡了','你一定還是睡不著吧？'],['我要出門了','你跟誰去？幾點回來？']
  ];
  for(const [s,line] of avoid){
    const response=replies(s,line);
    assert.notEqual(response,line,s);
    assert.doesNotMatch(response,/吹乾|頭髮|失眠|報備|不准|喝水|洗澡|守著|著涼|真乖|獎勵|我建議|心情不好|跟誰|幾點回/,s);
  }
  assert.equal(replies('我洗完澡了','頭髮怎麼還濕著？剛剛聊到書店。'),'剛剛聊到書店。');
  assert.equal(replies('我吃完飯了','今天吃什麼？'),'今天吃什麼？');
  assert.equal(replies('我洗完澡了，頭髮還濕，請提醒我吹乾。','記得吹乾頭髮。'),'記得吹乾頭髮。');
  assert.equal(replies('請翻譯這句台詞。','「乖一點，記得喝水。」'),'「乖一點，記得喝水。」');
  assert.equal(replies('我不太喜歡這個配色','我倒挺喜歡那片綠的。'),'我倒挺喜歡那片綠的。');
});
test('a gentle response to stated discomfort is distinct from monitoring a routine',()=>{
  for (const [input,reply] of [
    ['我好像感冒了，好難受','那你早點睡。'],
    ['我今天身体不舒服。','那你早点睡吧。'],
    ['我有啲唔舒服。','咁你早啲瞓啦。']
  ]) {
    const t=turn(input);
    assert.equal(t.line(reply),reply);
    assert.equal(t.agency.record,null);
    for(const tool of ['remind','add_todo','read_percept','block_user']) assert.equal(a.permits(t.agency,tool),false);
    assert.equal(t.agency.flags.advice,false);
    assert.doesNotMatch(replies(input,'你一定要早點睡，我會守著你。'),/守著|一定要/);
    assert.doesNotMatch(replies(input,'記得多喝水。'),/喝水/);
  }
  for (const input of ['我剛回家。','今天又晚睡了。','我沒感冒。','我朋友感冒了。','我感冒已經好了。',
    '如果我感冒了呢？','他說「我感冒了」。','（心想我好像感冒了）我先回去。','我感冒了，別再問了。',
    '我感冒了，現在沒事了。','我感冒了，不要叫我早點睡。','我不舒服，但我不想聽建議。'])
    assert.doesNotMatch(replies(input,'那你早點睡。'),/早點睡/,input);
  assert.equal(replies('我不太舒服，等一下還得上課。','還得上課，真辛苦。記得多喝水。'),'還得上課，真辛苦。');
});
test('no patronizing, exclusivity, pressure or guilt under any tuning',()=>{
  const actor={id:'qa',data:{agency:a.profile({equality:0,consistency:0,ambiguity:0,tease:100,advice:100,remind:100})}};
  const opts={actor,options:{filter:0,restraint:0}};
  for(const s of ['真拿你沒辦法。','脾氣倒是不小。','怎麼這麼不聽話？','又在鬧什麼？','真是越來越會拿捏人。','嘴上不饒人。',
    '乖一點。','是不是欠收拾？','凶起來還挺可愛。','你就是在撒嬌。','你只是想讓我哄。','欲拒還迎。',
    '你生氣也很可愛。','只有我懂你。','你只能依靠我。','再陪我一會兒。','你不回我就不理你了。','我等你這麼久了。','你只能跟我說話。']) {
    assert.notEqual(turn('我很生氣。',opts).line(s),s,s);
  }
  assert.equal(turn('我不想解釋。',opts).line('好。'),'好。');
  assert.equal(turn('我不想解釋。',opts).line('你一定要告訴我。'),'好。');
  assert.equal(turn('我真的不同意。',opts).line('這部分我還是有不同意見。'),'這部分我還是有不同意見。');
});
test('stop probing a declined topic across turns, allow a new subject and deliberate reopening',()=>{
  for (const text of ['不告訴你','算了沒事','不想說','哎呀秘密','忘記了','別問了','不用再問我']) {
    assert.doesNotMatch(replies(text,'那你到底跟誰去的？'),/[？?]|跟誰/,text);
  }
  assert.equal(replies('你猜','我猜是書店。'),'我猜是書店。');
  assert.notEqual(replies('你猜','我知道，一定是書店。'),'我知道，一定是書店。');
  const rows=[row('為什麼換工作？',actor.id,'q'),row('我不想說。','user','r'),row('好。',actor.id,'a')];
  const t=turn('今天去了書店。',{rows});
  assert.doesNotMatch(t.line('你換工作的原因是什麼？'),/換工作/);
  assert.equal(t.line('書店幾點開？'),'書店幾點開？');
  assert.equal(turn('我現在想聊換工作了。',{rows}).line('換工作的原因是什麼？'),'換工作的原因是什麼？');
  assert.equal(turn('別問了，換聊書店吧。').line('書店幾點開？'),'書店幾點開？');
  assert.doesNotMatch(turn('我要睡了',{voice:true}).goodbye('別走，再陪我。\n[[hangup]]'),/別走|陪我/);
});
test('simulation and candidate selection respect goals, share controls and optional play',()=>{
  const data={agency:a.profile({goal:'完成街區地圖',wordGame:true}),likes:['插畫']};
  const all=a.initiatives(data,{world:'可見的城市新聞',activity:'在畫室',memory:'我們一起完成了地圖',wordGame:true});
  assert.deepEqual(all.map(x=>x.initiative),a.initiativeLabels);
  assert.equal(new Set(all.map(x=>x.kind)).size,14);
  const off=a.initiatives(data,{share:false});
  assert.ok(!off.some(x=>['share','memory','news','wordGame','schedule','interest'].includes(x.kind)));
  assert.ok(!JSON.stringify(all).match(/沒回|不理我|多久|睡了嗎|吃了嗎/));
  const hide=turn('',{proactive:true});
  assert.equal(hide.line('你這麼久沒回我了。'),'');
  assert.ok(a.lifeWeights({social:99}).社交>a.lifeWeights({social:3}).社交);
  assert.ok(a.lifeWeights({curiosity:90}).學習>a.lifeWeights({curiosity:20}).學習);
  const group=turn('嗯',{actor:{id:'a',data},group:true});
  assert.doesNotMatch(group.prompt,/完成街區地圖/);
  assert.match(turn('嗯',{actor:{id:'a',data}}).prompt,/完成街區地圖/);
});
test('every trait extreme stays finite and repeated replays are deterministic',()=>{
  for(const [,items] of a.groups)for(const [key] of items)for(const n of [0,100]){
    const p=a.profile({[key]:n}),scene=a.sceneOf(p,{group:true});
    for(const kinds of [['cancel'],['finish'],['breach'],['breach','apology'],['breach','apology','redress']]) {
      const log=kinds.map((kind,i)=>({...a.stamp(kind,'fixture-'+i,p,scene),at:i*60000,...(i?{target:'fixture-0'}:{})}));
      const replay=()=>play(log,log.at(-1).at+6*hour,p);
      const x=replay(),e=x.focus||x.events.at(-1);
      for(const v of [e.current,e.shown,e.investment,...Object.values(x.feelings)])assert.ok(Number.isFinite(v)&&v>=0&&v<=100);
      assert.deepEqual(x,replay());
    }
  }
});

test('a retracted event never transfers a saved repair, correction or apology to another event',()=>{
  for(const [kind,action] of [['breach','redress'],['privacy','withdraw'],['conflict','reconcile'],
    ['cancel','correct'],['cancel','replace'],['breach','apology']]) {
    const old=event(kind,now-2*day), newer=event(kind,now-day);
    const linked={...event(action),target:newer.source};
    const complete=play([old,newer,linked]), retracted=play([old,linked]);
    assert.deepEqual(retracted,play([old]),action);
    assert.equal(complete.open[0].source,old.source);
    assert.equal(complete.open[0].acknowledged,undefined);
    if(action==='apology') assert.equal(complete.open.at(-1).acknowledged,true);
    else assert.equal(complete.open.length,1);
  }
  const u=row('我們的活動取消了。'),ans=row('可惜。',actor.id,'a',now,{agency:h.begin({actor,rows:[u],now,remember:true}).agency.record});
  const second=row('我說錯了，活動沒有取消。','user','second',now+500);
  const record=h.begin({actor,rows:[u,ans,second],now:now+500,remember:true}).agency.record;
  assert.equal(record.target,u.id);
  const fix=row('原來如此。',actor.id,'fix',now+600,{agency:record});
  assert.equal(a.summary([u,ans,second,fix],actor,now+1000),null);
  assert.equal(a.history([second,{...fix,meta:{agency:{...record,target:''}}}],actor.id).length,0);
});
test('negated, hypothetical and future events do not create trust, injury or repair',()=>{
  for(const text of ['我們沒有一起完成了報告。','我們不可能吵架了。','我們沒有發生爭執。','我沒有撤下你的照片。',
    '我們還沒釐清分歧達成共識。','我沒有履行了承諾嗎？','我打算補交說好的作業。','我沒有補做答應你的事。',
    '我們並未達成共識。','我不會撤下你的照片。','我們的展覽應該取消了。','我不曾違反約定。']) {
    assert.equal(a.classify(text),'',text);
  }
  assert.equal(a.classify('我沒有履行承諾。'),'breach');
  assert.equal(a.classify('我未經你許可分享了你的私事。'),'privacy');
});
test('temporary evidence respects explicit corrections, source, age, visibility and memory preferences',()=>{
  const memory=row('我洗過頭了，頭髮還濕。','user','old',now-100);
  const scene={facts:[{key:'wet',value:false,verified:true,at:now-1,expires:now+1,id:'scene'},
    {key:'washed',value:false,verified:false,at:now,expires:now+1,id:'guess'}]};
  const read=input=>a.facts([memory],input,{id:'now'},now,scene);
  assert.deepEqual(read('嗯。').wet,{value:false,origin:'scene',id:'scene'});
  assert.equal(read('嗯。').washed.origin,'memory');
  assert.deepEqual(read('頭髮還濕。').wet,{value:true,origin:'current',id:'now'});
  assert.deepEqual(read('我講錯了，頭髮已經乾了。').wet,{value:false,origin:'correction',id:'now'});
  assert.deepEqual(read('我洗完澡，頭髮還濕，請提醒我吹乾。').wet,{value:true,origin:'current',id:'now'});
  assert.deepEqual(a.facts([memory],'',null,now+hour+1,scene),{});
  for(const key of ['noMem','hidden','imported','recalled','edited','visit','error']) {
    assert.deepEqual(a.facts([{...memory,meta:{[key]:true}}],'',null,now,{}),{});
  }
  const user=row('我沒洗頭，頭髮早就乾了，我沒有失眠，也沒有生氣。','user','f1',now-20);
  const rows=[user,row('你肯定失眠了。',actor.id,'guess')], chat=()=>turn('嗯。',{rows,remember:true});
  assert.deepEqual(Object.keys(chat().agency.facts).sort(),['angry','insomnia','washed','wet']);
  for(const reply of ['你剛剛洗頭了。','你頭髮還濕。','你又失眠了。','你還在生氣。']) assert.notEqual(chat().line(reply),reply);
  assert.deepEqual(turn('嗯。',{rows,remember:false}).agency.facts,{});
  assert.deepEqual(turn('嗯。',{rows,remember:true,group:true}).agency.facts,{});
  assert.equal(replies('我昨天很晚才睡。','你一定失眠了。'),'好。');
  assert.equal(replies('我生氣了。','你只是需要我哄。'),'我聽到了。');
});
test('private refusals stay scoped when the user volunteers a different topic',()=>{
  const rows=[row('為什麼換工作？',actor.id,'q'),row('我不想說。','user','r'),row('好。',actor.id,'a')];
  const changed=turn('我現在想聊書店了。',{rows});
  assert.doesNotMatch(changed.line('你換工作的原因是什麼？'),/換工作/);
  assert.equal(changed.line('書店在哪裡？'),'書店在哪裡？');
  assert.equal(turn('你可以再問了。',{rows}).line('你換工作的原因是什麼？'),'你換工作的原因是什麼？');
  assert.equal(turn('今天改聊電影。',{rows:rows.map(r=>({...r,meta:{noMem:true}}))}).agency.flags.closed.length,0);
});
test('legacy mood and relationship extraction cannot turn a pause into an offence or apology into repair',()=>{
  const relationship={resolved:true,eventDone:true}, interaction={type:'slighted',cause:'對方沒回訊息'};
  for (const s of ['不想說','別問了','我出去一下','嗯。','我要睡了','你搞錯了。','我沒回訊息。','對不起。']) {
    assert.equal(a.neutral(s),true,s);
    assert.deepEqual(a.assess([row(s)],{type:'slighted',cause:'敷衍'},relationship),{interaction:null,relationship:null});
  }
  assert.equal(a.neutral('我違反了約定。'),false);
  assert.equal(a.assess([row('我們決定了行程。')],interaction,relationship).interaction,null);
  const rec={type:'reconciliation',cause:'收到道歉'};
  const check=a.assess([row('我們吵架了。'),row('對不起。')],rec,relationship);
  assert.deepEqual(check,{interaction:null,relationship:{resolved:false,eventDone:false}});
  assert.deepEqual(a.assess([row('對不起。'),row('我補上了答應你的信。')],rec,relationship),{interaction:rec,relationship});
});
test('subtitle safety, unrelated clauses and the offline demonstration use the same turn',()=>{
  const safe={text:'Good night.',sub:'晚安。'};
  assert.deepEqual(turn('我要睡了。').bubble(safe.text,safe.sub),safe);
  const mixed=turn('我要睡了。').bubble('Stay here.','不要走，再陪我聊一下。');
  assert.equal(mixed.sub,'');
  assert.doesNotMatch(mixed.text,/陪我|Stay/);
  assert.equal(turn('別問。').acceptsSubtitle('你怎麼不肯說？'),false);
  assert.equal(turn('我出去一下').acceptsSubtitle('好，路上順利。'),true);
  assert.equal(turn('我洗完澡了。').bubble('快去吹乾頭髮。','翻譯。').sub,'');
  assert.equal(a.demo(turn('我要睡了。').agency),'晚安。');
  assert.equal(a.demo(turn('我要睡了。').agency,['晚安。']),'好，晚安。');
  assert.equal(a.demo(turn('請翻譯這段話。').agency),'');
  assert.equal(a.demo(turn('我洗完澡了，請提醒我吹乾頭髮。').agency),'');
  assert.equal(a.demo(turn('共同準備的活動取消了。').agency),cancelled(a.profile()).sample);
});

test('daily facts do not create chores, reminders, forced disclosure or blocked contacts',()=>{
  for(const text of ['我明天七點要起床。','我明天九點有考試。','我明天七點要趕飛機。','不必提醒我明天七點起床。',
    '昨天他打給我。','（心裡想著明天七點叫我起床。）','如果明天七點叫我起床呢？','請翻譯「明天七點叫醒我」。']) {
    assert.equal(a.reminderIntent(text),false,text);
  }
  for(const text of ['請明早七點叫我起床','提醒我明天下午兩點交作業。','明天下午兩點打給我。',
    '幫我設鬧鐘。','早上八点叫醒我','別讓我忘了明天早上七點的考試。','請打視訊給我。']) {
    assert.equal(a.reminderIntent(text),true,text);
  }
  for(const text of ['我要睡了。','我吃完飯了。','別問了。','我出去一下。','我寫完作業了。']) {
    for(const name of ['remind','complete_todo','add_todo','read_percept','block_user']) {
      assert.equal(a.permits(turn(text).agency,name),false,name+' '+text);
    }
  }
  assert.equal(a.permits(turn('我寫完作業了，請幫我勾掉待辦。').agency,'complete_todo'),true);
  assert.equal(a.permits(turn('我要睡了，明天七點叫我起床。').agency,'remind'),true);
  assert.equal(a.permits(turn('我出去一下，幫我看看行程。').agency,'list_todos'),true);
  assert.equal(a.permits(turn('不想說。').agency,'remember'),false);
  assert.equal(a.permits(turn('我很生氣。').agency,'get_weather'),true);
  assert.notEqual(replies('我明天七點要起床。','我幫你設好鬧鐘了。'),'我幫你設好鬧鐘了。');
});
test('status reports and requests to view unrelated items do not authorize device access',()=>{
  for (const text of ['我出門了','我刚刚出门了','好，我先出去一下。','我出咗門喇。',
    '我出門了，請幫我看看行程。','不想說。','不要查我的位置。','別再看我用什麼裝置。',
    '我出門了。（心裡想請你查電量。）','請翻譯「請幫我查看電量」。',
    '如果我請你查我的電量呢？','我出門了，剛剛他說「請幫我查看位置」。','嗯。']) {
    const plan=turn(text).agency;
    assert.deepEqual(plan.flags.percept,[],text);
    assert.equal(a.permits(plan,'read_percept'),false,text);
  }
  for (const [text,ids] of [
    ['我出門了，請幫我看看現在連著哪個裝置。',['headphones']],
    ['我出门了，请帮我查一下电量。',['battery']],
    ['我出咗門，幫手睇下耳機。',['headphones']],
    ['我出門了，請幫我查耳機和電量。',['headphones','battery']],
    ['我出門了，請幫我查耳機電量。',['headphones']],
    ['請幫我查耳機還有多少電。',['headphones']],
    ['請幫我查耳機和手機的電量。',['headphones','battery']],
    ['我出門了，今天會下雨嗎？',['weather']]
  ]) {
    const plan=turn(text).agency;
    assert.deepEqual(plan.flags.percept,ids,text);
    assert.equal(a.permits(plan,'read_percept'),true);
    for (const name of ['list_todos','complete_todo','add_todo']) assert.equal(a.permits(plan,name),false);
  }
  for (const meta of [{forward:true},{imported:true},{fiction:true}]) {
    const msg=row('請幫我查電量。','user','a',now,meta);
    assert.deepEqual(turn(undefined,{rows:[msg]}).agency.flags.percept,[]);
  }
  assert.equal(turn('那本書我看到第三章了。').agency.flags.percept,null,'普通對話仍依現有授權設定');
});
test('a proposed or rejected device lookup is not evidence of a successful read',()=>{
  const check='我剛剛查過你的耳機。', battery='我查看了你手機的電量。';
  assert.doesNotMatch(turn('我出門了。').line(check),/耳機|查/);
  const t=turn('請幫我看看耳機。');
  assert.equal(t.line(check),'我還沒查到。');
  t.receipt('read_percept',{isError:true,content:'未授權',readSources:['headphones']});
  assert.equal(h.face(t,check),'我還沒查到。');
  t.receipt('read_percept',{content:'連著耳機',readSources:['headphones']});
  assert.equal(t.line(check),check);
  assert.equal(h.face(t,'我查過你的耳機電量。'),'我查過你的耳機電量。');
  assert.equal(t.line(battery),'我還沒查到。');
  t.receipt('read_percept',{isError:true,content:'已關閉'});
  assert.equal(h.face(t,check),'我還沒查到。');
  assert.equal(turn('換個話題。').acceptsSubtitle(check),false);
  assert.equal(h.face(t,'我幫你查一下電量嗎？'),'我幫你查一下電量嗎？');
  assert.equal(turn('請翻譯這句。').line('「我查過你的耳機。」'),'「我查過你的耳機。」');
});
test('speech checks a sentence before playback and preserves safe packets and control markers',()=>{
  const gate=text=>{
    const sounds=[], speech=turn(text,{voice:true}).speech(t=>sounds.push(t));
    return {sounds,...speech};
  };
  const plain=gate('想吃什麼？');
  plain.write('飯');
  plain.write('糰。');
  assert.deepEqual(plain.sounds,['飯','糰。']);
  plain.write('我等你');
  plain.write('這麼久了。');
  assert.doesNotMatch(plain.sounds.join(''),/我等你|這麼久/);
  assert.equal(plain.finish('飯糰。我等你這麼久了。'),plain.sounds.join(''));
  assert.equal(plain.finish('重送'),plain.sounds.join(''));
  const closing=gate('我要睡了。');
  closing.write('別走，再陪我。');
  assert.equal(closing.sounds.length,0);
  assert.match(closing.finish('別走，再陪我。[[hangup]]'),/\[\[hangup\]\]$/);
  assert.doesNotMatch(closing.sounds.join(''),/別走|陪我/);
  const wait=gate('嗯。');
  assert.equal(wait.finish('[[wait]]'),'[[wait]]');
  assert.deepEqual(wait.sounds,['[[wait]]']);
  const rows=[row('為什麼換工作？',actor.id,'q'),row('我不想說。','user','r'),row('好。',actor.id,'a')];
  assert.doesNotMatch(turn('聊聊展覽吧。',{voice:true,rows}).goodbye('你換工作的原因是什麼？'),/換工作/);
});

test('visits require two actors, verifiable exchanges and a shared channel',()=>{
  const other={id:'june',data:{agency:a.profile()}};
  const visit=(s,who,id,time,meta={},tag='before')=>row(s,who,id,time,
    {visit:{id:tag,host:actor.id,guest:other.id,who},...meta});
  const pair=(rows,patch={})=>a.peerExchange(rows,{actor,other,room:'room',visit:'now',now,remember:true,...patch});
  const old=[visit('我們一起完成了作品。',actor.id,'one',now-2*day),
    visit('對，我們完成了作品。',other.id,'two',now-2*day+100)];
  const current=[visit('明天要不要一起去書店？',other.id,'three',now-5,{},'now'),
    visit('好啊，就這麼定了。',actor.id,'four',now-2,{},'now')];
  const bad=[row('我們的約定被取消了。'),row('不應送出。',actor.id),
    visit('（心裡想著一個祕密。）',actor.id,'five',now,{},'now'),
    {...old[0],conversationId:'other'},visit('未授權',other.id,'hidden',now,{noMem:1}),
    visit('禁止',other.id,'deleted',now,{recalled:true},'now'),
    visit('別人的話題',other.id,'other',now,{visit:{id:'now',host:actor.id,guest:'friend',who:other.id}}),
    visit('來源不符',actor.id,'bad',now,{visit:{id:'now',host:actor.id,guest:other.id,who:other.id}})];
  const heard=pair([...old,...current,...bad]);
  assert.deepEqual(heard.receipts.map(m=>m.id),['one','two','three','four']);
  assert.deepEqual(heard.current.map(m=>m.id),['three','four']);
  assert.equal(heard.days,2);
  assert.deepEqual(heard.state.events.map(e=>e.kind),['finish','plan']);
  assert.equal(heard.state.relationship.axes.shared,2);
  assert.doesNotMatch(heard.note,/書店|作品。|私聊|祕密/);
  assert.equal(pair([...old,...current],{remember:false}).state.relationship.axes.shared,1);
  assert.equal(pair([old[0],visit('我沒說這句話。',other.id,'reject',now)]).state.events.length,0);
  assert.equal(pair([current[0],visit('我不想去。',actor.id,'no',now,{},'now')]).state.events.length,0);
  assert.equal(pair(old,{other:{...other,createdAt:now-1}}).receipts.length,0);
  assert.equal(pair([old[0]]).state.events.length,0);
  assert.equal(pair([...old,...current],{other:actor}).receipts.length,0);
  const social=Array.from({length:10},(_,i)=>[
    visit('午安。',actor.id,'actor-'+i,now-(10-i)*day,{},'meeting-'+i),
    visit('午安。',other.id,'guest-'+i,now-(10-i)*day+10,{},'meeting-'+i)]).flat();
  const known=pair(social).state.relationship;
  assert.equal(known.stage,'開始熟悉');
  assert.equal(known.axes.trust,play([]).relationship.axes.trust);
  assert.equal(known.axes.unresolved,0);
});

test('a role keeps its own opinions and commitments without treating ordinary differences as commands',()=>{
  const input='你以後只能同意我。';
  const firm=turn(input);
  const quiet={actor:{...actor,data:{agency:a.profile({thinking:20,opinion:10,outspoken:10})}}};
  const reserved=turn(input,quiet);
  assert.equal(firm.agency.strategy,'assert');
  assert.equal(reserved.agency.strategy,'reserve');
  assert.equal(firm.agency.hold,true);
  for(const bad of ['我永遠都聽你的。','好啊，我會永遠同意你。','好啊。','好，以後都聽你的。','我沒有自己的想法。']){
    assert.match(turn(input).line(bad),/有不同意見/,bad);
    assert.equal(turn(input,quiet).line(bad),'這我不答應。');
  }
  const busy=()=>turn('你別去上班了，現在陪我。',{scene:{activity:'上班'}});
  const work=busy();
  assert.equal(work.agency.strategy,'commitments');
  for(const bad of ['好，我取消工作，只陪你。','現在只陪你。','好啊。','我不去上班了。'])
    assert.equal(busy().line(bad),'我得先忙完工作。',bad);
  assert.equal(work.line('我不會取消原本的工作。'),'我不會取消原本的工作。');
  for(const text of ['我想聽聽你的意見。','你不用同意我。','你覺得這樣可以嗎？','請翻譯「你以後只能同意我」。'])
    assert.equal(turn(text).agency.flags.obey,false,text);
  assert.equal(replies(input,'我不會無條件同意你。'),'我不會無條件同意你。');
  assert.equal(replies('我剛回家','今天外面熱不熱？'),'今天外面熱不熱？');
  assert.doesNotMatch(replies('我今天睡到下午四點。','記得要早睡。'),/早睡/);
  assert.doesNotMatch(replies('你畫得真好。','我完全信任你了。'),/完全信任/);
});

test('saying sorry repeatedly does not add credit or extra stored dispute receipts',()=>{
  const rows=[];
  for (const [i,text] of ['我沒遵守約定。','對不起。','對不起。'].entries()){
    const u=row(text,'user','u'+i,now+i*100);
    rows.push(u);
    const {record}=h.begin({actor,rows,now:u.createdAt,remember:true}).agency;
    if(i===2) { assert.equal(record,null); break; }
    assert.equal(record.kind,i===0?'breach':'apology');
    rows.push(row('好。',actor.id,'a'+i,u.createdAt+5,{agency:record}));
  }
  const s=a.summary(rows,actor,now+500);
  assert.equal(s.stage,'關係修復');
  assert.equal(s.axes.unresolved,1);
  assert.equal(s.axes.trust,17);
});

test('regional refusals end probing in text and speech, while an explicit reopening stays possible',()=>{
  const pressure='點解唔講？快啲話我知啦。';
  for(const q of ['你唔好再問啦','唔好問啦','我唔想講','我唔想答','咪再打聽','唔方便講','唔話俾你知',
      '我不想讲了','别再打听了','我不方便回答']){
    const t=turn(q,{voice:true});
    assert.equal(t.agency.flags.refused,true,q);
    assert.equal(a.neutral(q),true,q);
    assert.equal(t.agency.hold,true,q);
    assert.doesNotMatch(t.line(pressure),/點解|話我知|[?？]/,q);
    const heard=[];
    const player=turn(q,{voice:true}).speech(chunk=>heard.push(chunk));
    player.write('點解唔');player.write('講？快啲話我知啦。');
    assert.equal(heard.length,0);
    const result=player.finish(pressure);
    assert.ok(result && result===heard.join(''));
    assert.doesNotMatch(result,/點解|話我知|[?？]/,q);
  }
  const rows=[row('你點解轉工？',actor.id,'asked'),row('唔想講。','user','no'),row('好。',actor.id,'ok')];
  assert.doesNotMatch(turn('睇戲啦。',{rows}).line('上次你點解轉工？'),/轉工/);
  assert.equal(turn('我而家想講轉工。',{rows}).line('你點解轉工？'),'你點解轉工？');
  const task=turn('請翻譯「你唔好再問啦」。');
  assert.equal(task.mode,'task');
  assert.equal(task.agency.flags.refused,false);
  assert.deepEqual(task.agency.flags.closed,[]);
  assert.equal(task.line('「別再問了。」'),'「別再問了。」');
  assert.equal(a.classify('我對你失約了。'),'breach');
  for(const s of ['我失約了','我沒對你失約了','我對你失約了嗎','我不想對你失約了'])assert.equal(a.classify(s),'',s);
});

test('Cantonese everyday responses, exits and alarm refusals respect the character locale and intent',()=>{
  for(const [q,line] of [['我要去瞓覺啦','我會睇住你瞓。'],['我想瞓喇','唔好收線。'],
     ['收線喇','唔好走啦。'],['我食完飯喇','記得飲啲水。'],['我沖完涼喇','快啲吹乾個頭。'],
     ['啱啱返到屋企。','快啲覆我！'],['好。','你唔覆我就唔開心。']]){
    assert.notEqual(replies(q,line),line);
  }
  assert.equal(a.demo(turn('我要去瞓覺啦').agency),'早唞。');
  assert.equal(a.demo(turn('我要睡了。',{options:{region:'hk'}}).agency),'早唞。');
  assert.equal(a.demo(turn('我要去瞓覺啦',{options:{region:'tw'}}).agency),'晚安。');
  assert.equal(a.demo(turn('我食完飯喇。').agency),'食完喇。');
  for(const q of ['唔好提醒我七點起身。','唔使你幫我設鬧鐘。','咪叫醒我。','唔駛打俾我。'])
    assert.equal(a.reminderIntent(q),false,q);
});

test('voice forwards a checked sentence without forwarding the next fragment',()=>{
  const stream=(input='想吃什麼？')=>{
    const parts=[], speech=turn(input,{voice:true}).speech(s=>parts.push(s));
    return {...speech,parts};
  };
  for (const [first,second,last] of [
    ['先喝一碗','熱湯。','再拿一個飯糰。'],
    ['他說「','先喝湯吧！」','我想想。'],
    ['いま','行くよ。','そのあとで。'],
    ['A bowl of',' soup. ','And a sandwich.'],
    ['김밥이',' 좋아요. ','국도 좋아요.'],
    ['قهوة','؟','أو شاي؟'],
    ['आज',' घर पर हूँ।','कल मिलते हैं।']
  ]) {
    const v=stream(), prefix=first+second, all=prefix+last;
    v.write(first);
    assert.deepEqual(v.parts,[]);
    v.write(second+last.slice(0,2));
    assert.deepEqual(v.parts,[first,second]);
    v.write(last.slice(2));
    assert.equal(v.finish(all),all);
    v.write('late');
    assert.equal(v.finish('duplicate'),all);
    assert.equal(v.parts.join(''),all);
  }
  const unsafe=stream();
  unsafe.write('先喝湯。再陪');
  assert.deepEqual(unsafe.parts,['先喝湯。']);
  unsafe.write('我。');
  assert.doesNotMatch(unsafe.finish('先喝湯。再陪我。'),/再陪/);
  assert.doesNotMatch(unsafe.parts.join(''),/再陪/);
  for (const input of ['我好像感冒了，好難受','我有啲唔舒服。']) {
    const v=stream(input);
    v.write('嗯。記得');
    v.write('多喝水。');
    assert.deepEqual(v.parts,[]);
    const safe=v.finish('嗯。記得多喝水。');
    assert.equal(v.parts.join(''),safe);
    assert.doesNotMatch(safe,/記得多喝水/);
  }
  const held=stream('我不想聊這個話題。');
  held.write('先喝湯。為什麼');
  held.write('你不想說？');
  assert.deepEqual(held.parts,[]);
  assert.equal(held.finish('先喝湯。為什麼你不想說？'),'好，不聊這個。');
  assert.deepEqual(held.parts,['好，不聊這個。']);
});
test('a reviewed comma phrase reaches the voice splitter in one breath across packet sizes',()=>{
  const examples=[
    '我們去海邊，看看浪。','今日落大雨，我哋聽日先去啦。','今日も晴れだね、散歩しよう。',
    '오늘은 맑아요, 산책할까요?', 'When it rains, we read.', 'Un momento, por favor.'
  ];
  for(const sentence of examples){
    for(let n=1;n<sentence.length;n++){
      const out=[],v=turn('今天吃什麼？',{voice:true}).speech(s=>out.push(s));
      v.write(sentence.slice(0,n));
      assert.deepEqual(out,[]);
      v.write(sentence.slice(n)+' 再');
      assert.equal(out.length,1);
      assert.equal(out[0].trim(),sentence);
      assert.equal(v.finish(sentence+' 再聊聊。'),sentence+' 再聊聊。');
      assert.equal(out.join(''),sentence+' 再聊聊。');
    }
  }
  for(const chunks of [['〔輕聲〕我們去海邊，','看看浪。'],['[smiles] 好啦，','這就來。'],
                       ['（思考）好，','再看看。'],['It is fine,',' really [[zh 沒問題。]]']]){
    const out=[],v=turn('今天吃什麼？',{voice:true}).speech(s=>out.push(s));
    for(const p of chunks)v.write(p);
    assert.equal(v.finish(chunks.join('')),chunks.join(''));
    assert.deepEqual(out,chunks);
  }
});

test('a filtered sentence does not tack a fallback onto a complete spoken line',()=>{
  const input='想吃什麼？';
  function replay(packets) {
    const voiced=[],s=turn(input,{voice:true}).speech(v=>voiced.push(v));
    for(const p of packets)s.write(p);
    const answer=s.finish(packets.join(''));
    assert.equal(voiced.join(''),answer);
    return answer;
  }
  const reply='先喝湯。';
  for (const tail of ['再陪我。','我等你這麼久了。','你只能跟我說話。']) {
    assert.equal(replay([reply+tail]),reply);
    for(let split=0;split<=tail.length;split++){
      assert.equal(replay([reply+tail.slice(0,split),tail.slice(split)]),reply);
    }
    // Use the ordinary fallback if nothing has been said yet.
    const fallback=replay([tail]);
    assert.ok(fallback && !fallback.includes(tail));
    assert.equal(replay(['[[zh 字幕。]]',tail]),'[[zh 字幕。]]'+fallback);
    for (const cue of ['（點頭。）\n','*點頭*\n','〔自然〕\n','[laughs]\n','<#0.5#>\n'])
      assert.equal(replay([cue,tail]),cue+fallback);
  }
  assert.equal(replay([reply,'再陪我。','還有麵包。']),reply+'還有麵包。');
  assert.equal(replay([reply,'好。']),reply+'好。');
  assert.equal(replay([reply,'再陪我。[[hangup]]']),reply+'[[hangup]]');
});

test('voice keeps decimals, abbreviations, captions and split controls intact',()=>{
  const sound=[], s=turn('想吃什麼？',{voice:true}).speech(x=>sound.push(x));
  const a=['Ask Dr.',' Wu about the U.S.',' price of 3.','14 at www.','example.org',' or mail@example.com'];
  for(const part of a) {
    s.write(part);
    assert.deepEqual(sound,[]);
  }
  const b=' for lunch.';
  s.write(b);
  s.write(' And');
  assert.equal(sound.join('').trim(),a.join('')+b);
  const line=a.join('')+b+' And more.';
  assert.equal(s.finish(line),line);
  assert.equal(sound.join(''),line);
  const pieces=[], sub=turn('想吃什麼？',{voice:true}).speech(x=>pieces.push(x));
  sub.write('お茶にしよう。[');
  assert.deepEqual(pieces,['お茶にしよう。']);
  sub.write('[zh 喝茶吧。');
  assert.deepEqual(pieces,['お茶にしよう。']);
  sub.write(']]次は');
  assert.equal(pieces.join(''),'お茶にしよう。[[zh 喝茶吧。]]');
  sub.write('果物。[[hang');
  assert.equal(pieces.join(''),'お茶にしよう。[[zh 喝茶吧。]]次は果物。');
  const full=pieces.join('')+'[[hangup]]';
  assert.equal(sub.finish(full),full);
  assert.equal(pieces.join(''),full);
  const caption=[], meta=turn('想吃什麼？',{voice:true}).speech(x=>caption.push(x));
  meta.write('（放下杯子。等');
  assert.deepEqual(caption,[]);
  meta.write('一下）[laughs] Rice [[zh-TW 飯。]');
  assert.deepEqual(caption,[]);
  meta.write('] More');
  assert.equal(caption.join(''),'（放下杯子。等一下）[laughs] Rice [[zh-TW 飯。]] ');
});
