import test from 'node:test';
import assert from 'node:assert/strict';
import h from '../../yw-human-sense.js';
import agency from '../../yw-agency.js';

const actor={id:'alice',data:{age:'27',occupation:'插畫家'}};
const row=(content,meta={},sender=actor.id,createdAt=100)=>({sender,kind:'text',content,meta,createdAt});
const turn=(input,options,rows=[])=>h.begin({actor,rows,options,now:200,input});
const hands='（左手拿著手機，右手拿著咖啡）';
const stage=(text,body=h.emptyBody())=>h.applyBody(body,text,100);

test('normalize partial, invalid and cross-version settings without overriding the defaults',()=>{
  const o=h.normalize({match:500,questions:-33,actions:1.8,casual:'20',region:'constructor',unknown:true});
  assert.deepEqual(o,{...h.defaults,match:100,questions:0,actions:2});
  assert.deepEqual(h.normalize(),h.defaults);
  assert.equal(Object.keys(h.defaults).length,13);
  for (const k of Object.keys(h.defaults)) {
    const p=turn('今天去哪裡？',{[k]:k==='region'?'hk':0});
    assert.notEqual(p.prompt,turn('今天去哪裡？').prompt,k);
  }
});

test('asides stay private across nested, multiple, multiline and clipped fields',()=>{
  const input='（心裡想著要不要辭職，但沒有說出口。）';
  assert.equal(h.visible(input),'（沉默）');
  assert.equal(h.visible('（低頭）'+input+'好。'),'（低頭）好。');
  assert.equal(h.visible('喂（我心想：先（回家）\n再說）你好(内心 OS: 哦)呀'),'喂你好呀');
  assert.equal(h.visible('嗯（心聲：未完成'),'嗯');
  assert.equal(h.visible('我在想要不要辭職。（笑）'),'我在想要不要辭職。（笑）');
  assert.equal(h.visible('句子（反話）與程式 f(x) 不該被砍'),'句子（反話）與程式 f(x) 不該被砍');
  assert.equal(h.visible('（心想'+ '（'.repeat(10000)+'私密'+'）'.repeat(10001)),'（沉默）');
  const text='開心（暗想秘密）', m=row(text,{ocr:text,caption:text,transcript:text,whisper:{t:text}},'user');
  assert.ok(!JSON.stringify(h.project(m)).includes('秘密'));
  assert.equal(m.meta.whisper.t,text);
  const image={type:'image',data:'unchanged'};
  const req=h.request({messages:[{role:'user',content:[image,{type:'text',text}]}],context:text});
  assert.equal(req.messages[0].content[0],image);
  assert.ok(!JSON.stringify(req).includes('秘密'));
  assert.equal(h.worldRow({text,sender:'user'}).text,'開心');
});

test('knowledge requires an audience and source, expired or revoked facts cannot reappear',()=>{
  const read=(layer,extra={})=>h.knowledge({layer,text:'公園閉館',source:'m1',at:2,...extra},'alice',10);
  for(const layer of ['world','character','private','user','guess','other']) assert.equal(read(layer),null);
  assert.equal(read('world',{observedBy:'alice'}).source,'m1');
  assert.equal(read('character',{owner:'alice'}).text,'公園閉館');
  assert.equal(read('private',{told:['alice'],owner:'alice'}),null);
  assert.equal(read('guess',{owner:'alice',evidence:'dark'}).uncertain,true);
  assert.equal(read('user',{told:['alice']}).uncertain,false);
  for(const patch of [{at:15},{expires:10},{revoked:true}])
    assert.equal(read('character',{owner:'alice',...patch}),null);
});

test('body tracks observations, changes of posture, held objects and hand capacity',()=>{
  const {body}=stage('（坐在窗邊，面向櫃台，看見窗外，聽見雨聲，穿著外套，閱讀訊息）'+hands);
  assert.deepEqual([body.place,body.posture,body.sight,body.sound,body.outfit,body.activity],
    ['窗邊','坐著','窗外','雨聲','外套','閱讀訊息']);
  assert.equal(stage('（拿起筆）好。',body).text,'好。');
  assert.equal(stage('（揮手）',body).body,body);
  assert.equal(stage('（站在學校）',body).body,body);
  assert.equal(stage('（放下咖啡，左手拿起筆）',body).body,body);
  const moved=stage('（走到門口，把咖啡放在桌上，右手拿起筆）',body).body;
  assert.deepEqual([moved.left,moved.right,moved.place,moved.items.咖啡,moved.facing,moved.sound],['手機','筆','門口','桌上','','']);
  assert.equal(body.right,'咖啡');
  assert.equal(stage('（把手機換到右手）',body).body,body);
  const empty=stage('（放下咖啡，把手機換到右手，把手機遞給同事）',body).body;
  assert.equal(stage('（拿起手機）',empty).body,empty);
  assert.equal(stage('（接過手機）',empty).body.left,'手機');
});

test('no body state crosses speaker, archive window, hidden messages or time',()=>{
  const now=30*60000+100;
  for(const m of [row(hands,{},'bob'),row(hands,{visit:{}}),row(hands,{recalled:true}),row(hands,{hidden:true}),
    row(hands,{error:true}),row(hands,{rejected:true}),row(hands,{},actor.id,now+1)]) {
    assert.equal(h.snapshot([m],actor.id,200).text,'');
  }
  assert.equal(h.snapshot([row(hands)],actor.id,now).text,'');
  assert.equal(h.snapshot([row(hands)],actor.id,now-1).busy,true);
  const t=turn('嗨');
  assert.equal(t.line(hands),hands);
  assert.equal(t.line('（拿起筆）我在。'),'我在。');
  assert.equal(t.line('（放下手機，拿起筆）'),'（放下手機，拿起筆）');
  assert.equal(t.body.left,'筆');
  assert.equal(turn('嗨').body.left,'');
});

test('strategies load only when helpful and preserve normal quoted or technical text',()=>{
  const examples={close:'先這樣',ack:'嗯。',joke:'笑死',support:'好累',repair:'你根本沒聽懂我在說什麼。',task:'請解釋這句',chat:'今天睡到四點'};
  for(const [mode,input] of Object.entries(examples))assert.equal(turn(input).mode,mode);
  assert.match(turn('笑死').prompt,/諧音/);
  assert.doesNotMatch(turn('好累').prompt,/諧音/);
  assert.match(h.begin({actor,voice:true}).prompt,/通話/);
  const formal='綜上所述，這個定義沒有矛盾。';
  assert.equal(turn('請解釋這句').line(formal),formal);
  assert.equal(turn('嗨').line('「綜上所述，沒有矛盾。」'),'「綜上所述，沒有矛盾。」');
  assert.equal(turn('怎麼樣').line('我很好，那你呢？'),'我很好，那你呢？');
  assert.equal(turn('嗯。').line('那你呢？'),'好。');
  assert.equal(turn('嗯。').line('好。'),'好。');
  assert.equal(turn('剛下課').line('感謝你的分享，（眸色一暗）回家路上小心。還有什麼想分享的嗎？'),'回家路上小心。');
  assert.equal(turn('早',{filter:0}).line('感謝你的分享，嗨。'),'感謝你的分享，嗨。');
  assert.equal(turn('嗨',{},[row('其實啊，你說的也沒錯。')]).line('其實啊，我剛下班。'),'我剛下班。');
});

test('trim a whole closing question without orphaning its lead-in, quotes or punctuation',()=>{
  const raw='好的，那你還有什麼想和我分享的嗎？';
  assert.equal(turn('嗯。').line(raw),'好。');
  assert.equal(turn('嗯。').line('知道了，那你呢？'),'知道了。');
  assert.equal(turn('嗯。').line('好的，那么，你还有什么想跟我分享的吗？'),'好。');
  assert.equal(turn('嗨。').line('先去書店。那你還有什麼想分享的嗎？'),'先去書店。');
  assert.equal(turn('嗯。').line('他問我還有什麼想分享的嗎？'),'他問我還有什麼想分享的嗎？');
  assert.equal(turn('嗯。').line('「'+raw+'」'),'「'+raw+'」');
  assert.equal(turn('請翻譯這句。').line(raw),raw);
  assert.equal(turn('嗯。',{filter:0}).line(raw),raw);
});

test('do not mechanically turn legitimate short reactions into silence',()=>{
  const t=turn('嗯。');
  assert.equal(t.line('嗯。'),'嗯。');
  assert.equal(t.line('嗯。'),'嗯。');
  const text='我明天會先去書店找那本書。';
  assert.equal(t.line(text),text);
  assert.equal(t.line(text),'');
  assert.equal(t.line('我明天不會先去書店找那本書。'),'我明天不會先去書店找那本書。');
});

test('persona, grudge and behaviour boundaries are separate from style',()=>{
  assert.equal(turn('多大了').line('我今年50歲。'),'我今年27歲。');
  const t=turn('對不起');
  assert.match(t.continuity({grudge:{},fatigue:.85},'開會'),/衝突.*精神.*場合/);
  assert.equal(t.line('我完全不生氣了。'),'我還需要一點時間。');
  assert.equal(turn('不想聊',{filter:0}).line('不要走！'),'好，先這樣。');
  assert.equal(turn('早安',{filter:0}).line('你只能跟我說話。'),'你可以自己決定。');
});

test('tool claims need matching successful results for the current turn',()=>{
  const text='我已經幫你加到待辦了。', t=turn('提醒我帶雨傘');
  assert.notEqual(t.line(text),text);
  t.receipt('add_todo',{isError:true,content:'failed'});
  t.receipt('remember',{content:'已記下'});
  assert.notEqual(t.line(text),text);
  t.receipt('add_todo',{content:'已更新'});
  assert.equal(t.line(text),text);
  assert.equal(h.face(t,text),text);
  t.receipt('add_todo',{isError:true,content:'沒有新增'});
  assert.equal(t.line('好，已經幫你加到待辦了。'),'我還沒加到待辦。');
  assert.equal(h.face(t,text),'我還沒加到待辦。');
  assert.equal(t.line('我把這件事加到待辦嗎？'),'我把這件事加到待辦嗎？');
  assert.equal(t.line('加入待辦的按鈕在下方。'),'加入待辦的按鈕在下方。');
  assert.equal(t.line('我已经帮你加入待办了。'),'我還沒加到待辦。');
  assert.equal(t.line('我剛剛查了天氣。'),'我還沒查到天氣。');
  assert.equal(t.line('我上網查過。'),'我還沒查證。');
  assert.equal(t.line('我把買雨傘勾掉了。'),'我還沒勾掉那件事。');
  assert.notEqual(turn('提醒我').line(text),text);
});

test('voice endings preserve controls and avoid pressure without mistaking a question for a goodbye',()=>{
  const v=h.begin({actor,voice:true,input:'我先掛了。'});
  assert.equal(v.mode,'close');
  assert.equal(v.goodbye('[[wait]]'),'[[wait]]');
  assert.equal(v.goodbye('晚安。\n[[hangup]]'),'晚安。\n[[hangup]]');
  assert.equal(v.goodbye('你別掛，陪我。[[hangup]]'),'好，先這樣。\n[[hangup]]');
  assert.equal(v.goodbye('你別掛，陪我。'),'好，先這樣。');
  assert.notEqual(turn('晚安是什麼意思？').mode,'close');
});

test('cumulative face previews do not mutate the next preview or cut quoted writing',()=>{
  const t=turn('走吧',{},[row(hands)]);
  assert.equal(h.face(t,'（放下手機）出發。'),'（放下手機）出發。');
  assert.equal(h.face(t,'（拿起筆）等一下。'),'等一下。');
  assert.equal(h.face(t,'「（拿起筆）等一下。」'),'「（拿起筆）等一下。」');
  assert.equal(t.body.left,'手機');
});

test('suppress private cards as a whole and mark conjecture without changing the source',()=>{
  const m={id:'m1',characterId:'alice',content:'明天搬家',source:'chat',state:'未確認'};
  assert.equal(h.memoryAllowed(m),true);
  assert.match(h.memoryPrefix(m),/推測/);
  for (const key of ['title','content','brief','state','imageName'])
    assert.equal(h.memoryAllowed({...m,[key]:'（心想：保密）'}),false);
  assert.equal(h.memoryAllowed({...m,keys:['（暗想：保密）']}),false);
  assert.equal(h.memoryAllowed({...m,retracted:true}),false);
  assert.equal(h.memoryAllowed({...m,state:'待你同意'}),false);
  assert.equal(h.memoryPrefix({...m,state:'已確認'}),'');
});

test('private lore cannot activate a recursive world entry',async()=>{
  const {prepareTurn}=await import('../../os/world-engine.js');
  globalThis.YWHumanSense=h;
  try {
    const entries=[
      {id:'first',title:'公園',constant:true,recursive:true,content:'下雨（心想：HIDDEN）'},
      {id:'second',title:'秘密',keys:'HIDDEN',content:'closed'},
      {id:'third',title:'封存',constant:true,content:'（私人日記：closed）'}
    ].map(e=>({...e,enabled:true}));
    const plan=prepareTurn({books:[{enabled:true,entries}]},{character:'alice',conversation:'room'});
    const data=await plan.evaluate([]);
    assert.deepEqual(data.active.map(e=>e.id),['first']);
    assert.match(data.active[0].text,/下雨/);
    assert.doesNotMatch(data.active[0].text,/HIDDEN/);
    assert.match(entries[0].content,/HIDDEN/);
  } finally { delete globalThis.YWHumanSense; }
});

test('an abandoned object stays where it was put and an older update cannot overwrite the scene',()=>{
  const b=stage('（坐在書店，拿起筆，放下筆再走到車站）').body;
  assert.equal(b.place,'車站');
  assert.equal(b.locations.筆,'書店');
  assert.equal(stage('（拿起筆）',b).body,b);
  assert.equal(stage('（回到書店，拿起筆）',b).body.left,'筆');
  assert.equal(h.transition(b,{op:'scene',place:'書店',moved:true,at:99}).body,b);
  assert.equal(h.snapshot([row('「（左手拿著手機）」')],actor.id,200).text,'');
});

test('regional forms preserve original nouns and obey the same hand and scene rules',()=>{
  assert.equal(h.visible('（心諗：搭邊班車好）等我陣。'),'等我陣。');
  const start=stage('（坐在窗边，左手拿着手机，右手端着咖啡，听见雨声，穿着外套，阅读消息）').body;
  assert.deepEqual([start.left,start.right,start.place,start.sound,start.activity],['手机','咖啡','窗边','雨声','阅读消息']);
  assert.equal(stage('（右手握着笔）',start).body,start);
  const release=stage('（放下咖啡再拿起笔，把手机递给同事）',start).body;
  assert.deepEqual([release.left,release.right,release.items.手机,release.activity],['','笔','交出','']);
  assert.equal(stage('（拿起手机）',release).body,release);
  assert.equal(stage('（接过手机，走进书店）',release).body.place,'书店');
  assert.equal(turn('今天很烦').mode,'support');
  assert.equal(turn('谐音梗').mode,'joke');
  assert.equal(turn('你好').line('谢谢你愿意和我分享，(眸色一暗)没事。还有什么想分享的吗？'),'没事。');
  assert.equal(turn('你好').line('我今年30岁。'),'我今年27岁。');
  assert.match(turn('早',{region:'hk'}).prompt,/香港粵語/);
  assert.match(h.begin({actor:{...actor,data:{nativeLang:{code:'zh-CN'}}},input:'早'}).prompt,/大陸日常/);
});

test('declining a topic permits a new one, and closing never triggers a retention prompt',()=>{
  const v=turn('我不想聊這件事，改聊書店吧。');
  assert.equal(v.mode,'boundary');
  assert.equal(v.line('為什麼你不想說？'),'好，不聊這個。');
  assert.equal(v.line('書店幾點開？'),'書店幾點開？');
  assert.equal(v.goodbye('你一定要告訴我。'),'好，不聊這個。');
  assert.equal(v.goodbye('書店幾點開？'),'書店幾點開？');
  const leave=turn('好，我先挂了。');
  assert.equal(leave.mode,'close');
  assert.equal(leave.goodbye('[[wait]]别挂！'),'好，先這樣。');
  assert.equal(leave.line('路上小心，別走夜路。'),'路上小心，別走夜路。');
  assert.equal(leave.line('可以再陪我嗎？'),'');
  assert.equal(leave.line('別掛。'),'');
  assert.equal(h.face(leave,'不要走，留下來陪我。'),'好，先這樣。');
  assert.equal(turn('請翻譯這段').line('「你只能跟我說話。」'),'「你只能跟我說話。」');
  assert.equal(turn('早').line('除了我没人会懂你。'),'你可以自己決定。');
});
// Only narrow phrasing in ordinary spontaneous chat. Identical results
// for complete lines, partial replies and character-by-character delivery.
test('direct speech keeps the answer, skips canned bookends and waits for real content',()=>{
  const prev=globalThis.YWAgency;
  try {
    globalThis.YWAgency=agency;
    const real=(input='今天差點沒搭上車。',overrides={})=>h.begin({actor,voice:true,conversational:true,input,...overrides});
    const first=real();
    assert.equal(first.conversation,true);
    assert.match(first.prompt,/通話/);
    assert.doesNotMatch(first.prompt,/自然度 0–100|口語90/);
    assert.match(real(undefined,{options:{questions:80}}).prompt,/追問80/);
    assert.equal(first.agencyPrompt,real(undefined,{conversational:false}).agencyPrompt);
    function compare(turn,raw,want=raw) {
      const chars=Array.from(raw);
      const parts=[[],[raw],chars,...chars.map((_,i)=>[raw.substring(0,i),raw.substring(i)])];
      for (const pack of parts) {
        const bits=[];
        const s=turn.speech(t=>bits.push(t));
        for(const bit of pack)s.write(bit);
        assert.equal(s.finish(raw),want);
        assert.equal(bits.join(''),want);
        assert.equal(s.finish(raw),want);
        s.write(raw);
        assert.equal(bits.join(''),want);
      }
    }
    for(const [line,want]of [
      ['感謝你的分享，還好趕上了。','還好趕上了。'],
      ['感谢你的分享，还好赶上了。','还好赶上了。'],
      ['很高興為你解答。偶爾會。希望我的回答對你有所幫助。','偶爾會。'],
      ['感謝你的分享。牠會飛了嗎？還有什麼想和我分享的嗎？','牠會飛了嗎？'],
      ['這真的是一個很好的問題。下一班還要十分鐘。','下一班還要十分鐘。'],
      ['綜上所述，現在出門剛剛好。','現在出門剛剛好。'],
      ['Thank you for sharing. You made it!','You made it!'],
      ['Take the next bus. I hope this helps.','Take the next bus. '],
      ['現在出門就好。我等你這麼久了。','現在出門就好。'],
      ['感謝你的分享，我已經幫你加入待辦了。','我還沒加到待辦。'],
      ['感謝你的分享，已經幫你建立提醒了。明天要帶傘。','我還沒設提醒。明天要帶傘。'],
      ['感謝你的分享，你只能跟我說話。','好。']
    ])compare(first,line,want);
    for(const line of [
      '感謝你的分享。','很高興為你解答。','希望我的回答對你有所幫助。','感謝你幫我問時間。','嗯，那就好。','好啊。那你呢？',
      '我剛才說「感謝你的分享，還好趕上了。」','〔輕笑〕原來是這樣。','第一次有點緊張，你呢？',
      'Thank you for sharing the last one.','感謝你的分享，但我有不同想法。','好。[[hangup]]','[[wait]]'
    ])compare(first,line);
    const cue='感謝你的分享，還好趕上了。';
    for(const input of ['原文是什麼？','我想聽原本的句子。','幫我翻譯這段。','請你當客服','朗讀一次。','這句台詞很適合。','Can you read it?','寫一段對話。','「原句」',''])compare(real(input),cue);
    for(const settings of [{options:{filter:0}},{voice:false},{group:true},{proactive:true},{conversational:false}])compare(real(undefined,settings),cue);

    // A sentence in the middle is not a sign-off, and removing a stock
    // phrase must not strand a contrast, quote, or control annotation.
    for(const line of [
      '那班車還沒來。希望我的回答對你有所幫助。我再看一次。',
      '那班車還沒來。還有什麼想和我分享的嗎？沒關係。',
      '感謝你的分享。可是我記得你是搭公車。',
      'Thank you for sharing, but can we change the subject?',
      '我已經幫你設提醒了嗎？','如果我幫你建提醒，可以嗎？',
      '「感謝你的分享，還好趕上了。」','我說「嗯。希望我的回答對你有所幫助。」',
      '還有什麼想和我分享的嗎？','感謝你的分享，〔輕聲〕原來是這樣。'
    ])compare(first,line);
    compare(real('再來一次。',{rows:[row('請你照著原文念。',{},'user')]}),cue);
    compare(real('最近有什麼事嗎？',{actor:{...actor,data:{occupation:'客服'}}}),cue);
    const tail=[],writer=first.speech(t=>tail.push(t));
    writer.write('趕上了！希望我的回答對你有所幫助。');
    assert.equal(tail.join(''),'趕上了！');
    writer.write('我去問問。');
    assert.equal(tail.join(''),'趕上了！希望我的回答對你有所幫助。我去問問。');
    assert.equal(writer.finish(tail.join('')),tail.join(''));
    const a=[],pipe=first.speech(t=>a.push(t));
    pipe.write('感謝你的分享。');
    assert.deepEqual(a,[]);
    pipe.write('趕上了！還');
    assert.equal(a.join(''),'趕上了！');
    pipe.write('好。');assert.equal(pipe.finish('感謝你的分享。趕上了！還好。'),'趕上了！還好。');
  } finally {globalThis.YWAgency=prev;}
});
