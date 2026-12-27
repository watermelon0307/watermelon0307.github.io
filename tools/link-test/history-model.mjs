// Optional CPU benchmark. Provide a local instruct GGUF as KNOWLEDGE_MODEL_FILE
// and node-llama-cpp on NODE_PATH. No user data, remote service or login.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {pathToFileURL} from 'node:url';
import {sharedDialogue} from './shared.mjs';
import {selectBook,formatBook} from '../../os/link-book.mjs';

const modelPath=process.env.KNOWLEDGE_MODEL_FILE;
assert.ok(modelPath,'Set KNOWLEDGE_MODEL_FILE');
const {ywLinkTurn,ywLinkHistory,ywLinkText,ywLinkClockFits,ywLinkWeekdayFits,ywLinkPairedTimeFits,ywLinkPairedTimeChange}=runInNewContext(
  (await sharedDialogue())+'\n;({ywLinkTurn,ywLinkHistory,ywLinkText,ywLinkClockFits,ywLinkWeekdayFits,ywLinkPairedTimeFits,ywLinkPairedTimeChange})',{}, {timeout:1000});
const mod=pathToFileURL(createRequire(import.meta.url).resolve('node-llama-cpp'));
const {getLlama,LlamaChatSession,LlamaLogLevel}=await import(mod);
const llama=await getLlama({gpu:false,build:'never',progressLogs:false,logLevel:LlamaLogLevel.error});
const tasks=['搬椅子','印節目單','整理雨具','確認教室','測試廣播','放指示牌','借剪刀','寫信封','印簽到表',
  '分組','核對時間','保留座位','桌面清潔','布置禮堂','確認人數','清點用具','暖場','打掃'];
const source=(word)=>[
  {actor:'阿澄（你自己）',me:true,text:'我打算把那艘小紙船留給彎道對面的書店，大家可以把祝福寫在船帆上。名字我想了好幾天，去海邊的路上突然有了靈感。這次就不再改了，我把它命名為「'+word+'」。'},
  ...tasks.map((task,i)=>({actor:i%2?'小夏（群主）':'小文（帶你來的人）',
    text:'第'+(i+1)+'組負責'+task+'。社團聯展當天下午一點半在校門口集合，有幫忙的同學記得先向值日生報到。場地分配和整理方式都在行前通知上，有不清楚的地方記得在前一天和負責人確認好，以免當天臨時調整。'})),
  {actor:'小文（成員2）（其他成員）',text:'阿澄，你剛才說你把這艘小紙船取名叫什麼？只要名字就好。',reply:0}
];
const prompts=word=>{
  const rows=source(word),target=rows.at(-1);
  const speech=x=>x.actor+'：'+x.text;
  const args={
    self:'阿澄',mine:'小文',persona:'在手作社編紙船，收集彩色紙。說話乾脆。',voices:'習慣用繁體中文。',
    others:[],nickname:'阿文',book:'',away:false,minor:true,focus:'這次的對象是「'+target.actor+'」，是新同學。',run:0,
    target:target.actor,message:target.text,quote:'（引用'+rows[0].actor+'「'+rows[0].text.slice(0,60)+'」）',after:'',crisis:''
  };
  const {history}=ywLinkHistory(rows,{target,crisis:false,speech,anchors:[target],quote:x=>rows[x.reply],
    ours:x=>x.me,same:()=>false});
  const full=ywLinkTurn({...args,history:rows.slice(0,-1).map(speech)});
  const clipped=ywLinkTurn({...args,history});
  assert.equal(full.sys,clipped.sys);
  assert(!args.quote.includes(word));
  for(const p of [full,clipped])assert.equal(p.pr.split(word).length,2);
  assert.ok(clipped.pr.length<full.pr.length*.55);
  return {full,clipped};
};

// --topics compares the previous whole-book input with the selected
// public sections. The same model and prompt are used within each pair.
const topicMode=process.argv.includes('--topics');
const topicPrompts=word=>{
  const groups=['攝影','烘焙','文學','舞台','手作','合唱','繪畫','科普'];
  const names=['光影','花園','晴空','夜幕',word,'樂章','晚霞','北斗'];
  const item=['相簿','食譜','詩集','劇本','紙船','歌單','版畫','星圖'];
  const base='大家要在社團日交換作品。當天的作品都有各自的名稱。';
  const topics=groups.map((group,i)=>({keys:[group+'組',item[i]],body:
    group+'組的'+item[i]+'名字是「'+names[i]+'」。'+
    '負責的同學會在活動室門口等候，請把作品的作者和日期寫在介紹卡上。'+
    '展示結束後，依照登記順序整理桌面。工具裝回標有'+group+'的藍色箱子，交給下一位同學。'}));
  const book=formatBook(base,topics);
  const target='小文（成員2）（其他成員）';
  const message='阿澄，這次手作組的紙船叫什麼名字？只要名字。';
  const args={self:'阿澄',mine:'小文',persona:'手作組社員，會摺紙船。惜字如金。',voices:'用繁體中文。',
    others:[],nickname:'阿文',away:false,minor:true,focus:'這次的對象是「'+target+'」，是新同學。',run:0,
    target,message,history:[],quote:'',after:'',crisis:''};
  const found=selectBook({book,book_parts:{base,topics}},message);
  assert.equal(found.matches.length,1);
  const full=ywLinkTurn({...args,book});
  const clipped=ywLinkTurn({...args,book:found.text});
  assert.equal(full.pr,clipped.pr);
  assert.equal(full.sys.replace(book,found.text),clipped.sys);
  for(const p of [full,clipped])assert.equal(p.sys.split(word).length,2);
  console.log('book chars',found.total,'→',found.used);
  return {full,clipped};
};

// --names uses two other members with the same display name as the
// addressee. Only the focus and form of address are known to be theirs.
// --name-focus uses the same history selection and the same public
// relationship on both sides. Only vary the final turn instructions.
const nameFocus=process.argv.includes('--name-focus')
const nameMode=nameFocus||process.argv.includes('--names')
const mixed=process.argv.includes('--mixed')
const inviterMode=process.argv.includes('--inviter')
assert(!inviterMode||!mixed&&!topicMode&&!nameMode,'use one benchmark at a time')
assert(!mixed||!topicMode&&!nameMode,'use one benchmark at a time')
const nameSource=()=>[
  ...tasks.slice(0,10).map((task,i)=>({actor:i%2?'小文（帶你來的人）':'小文（成員3）（其他成員）',
    text:'社團輪值第'+(i+1)+'組負責'+task+'。週六早上在南門集合，先去簽到，帶好各組的美術用品和器材。'})),
  {actor:'小文（成員2）（其他成員）',text:'阿澄，你平常怎麼叫我？'}
]
// Ask for a concrete detail as well as a form of address. Vary both
// independently. Neither the name nor the answer can be hardcoded.
const pairs=[
  ['阿文','南門','阿澄，週六在哪集合？你平常怎麼叫我？'],
  ['小禾','圖書館','阿澄，你平常會叫我什麼？週六在哪集合？'],
  ['小雨','美術室','阿澄，想問一下，週六的集合地點在哪裡？還有，你怎麼稱呼我？']
]
function paired(word){
  const [,place,question]=pairs.find(([nick])=>nick===word)
  const rows=nameSource().slice(-4),last=rows.at(-1)
  for(const r of rows.slice(0,-1))r.text=r.text.replace('南門',place)
  last.text=question
  const {history,nameOnly}=ywLinkHistory(rows,{target:last,anchors:[last],crisis:false,
    directName:{self:'阿澄',nickname:word,text:question},quote:()=>undefined,
    speech:x=>x.actor+'：'+x.text,plain:x=>x.text,same:()=>false,ours:()=>false})
  assert(!nameOnly)
  const prompt=ywLinkTurn({self:'阿澄',mine:'小文',persona:'負責手作社的紙藝，習慣直說重點。',
    voices:'用繁體中文。其他同名的兩人分別叫文姐與文仔。',book:'',others:[],
    nickname:word,away:word===pairs[2][0],minor:true,run:0,
    focus:'這次的對象是「'+last.actor+'」，是新同學，叫「'+word+'」。',
    target:last.actor,message:last.text,after:'',quote:'',crisis:'',history})
  assert(prompt.pr.includes(place)&&prompt.pr.includes(question))
  return {...prompt,rows,place}
}
// Only the inviter varies, never infer an identity from a quoted name.
// This benchmark is in memory. The same model answers both variants.
const invites=[
  ['小麥','阿澄，是誰帶你進群的？',false,false],
  ['春生','阿澄，我是你的主人嗎？',false,true],
  ['小竹','阿澄，群主是你的邀請人嗎？',true,false],
]
function invitationPrompts(word){
  const [mine,message,host,owner]=invites.find(a=>a[0]===word)
  const target=owner?mine+'（帶你來的人）':host?'小文（其他成員）':'小夏（群主）'
  const rows=nameSource().slice(0,-1).map(x=>({...x,
    actor:x.actor.includes('帶你')?mine+'（帶你來的人）':'小文（其他成員）'}))
  const last={text:message,actor:target}
  rows.push(last)
  const speaker={self:'阿澄',mine,persona:'喜歡摺紙船的手作社美術組員，口吻簡短。',
    book:'',nickname:'',away:host,minor:true,
    focus:'這次的對象是「'+target+'」，'+(owner?'邀請人。':'其他真人。初識，別叫對方主人。'),
    voices:'本群語氣：用繁體中文。'+(host?'你的邀請人也是群主。':''),others:[],
    run:0,target,message,crisis:'',quote:'',after:''}
  function make(focused){
    const {history,invitation}=ywLinkHistory(rows,{target:last,anchors:[last],crisis:false,
      directName:{self:speaker.self,nickname:'',text:message,inviter:focused?{name:mine,host,owner}:undefined},
      quote:()=>undefined,speech:x=>x.actor+'：'+x.text,same:()=>false,ours:()=>false})
    assert.equal(!!invitation,focused)
    return {...ywLinkTurn({...speaker,history,invitation}),rows,owner}
  }
  const full=make(false),clipped=make(true)
  for(const prompt of [full,clipped])for(const part of [word,speaker.persona,message,speaker.focus,'在場有未成年人'])
    assert((prompt.sys+prompt.pr).includes(part))
  assert.match(full.pr,/社團輪值/)
  assert.doesNotMatch(clipped.pr,/社團輪值/)
  return {full,clipped}
}
function namePrompts(word){
  const rows=nameSource(),last=rows.at(-1)
  const speaker={self:'阿澄',mine:'小文',persona:'喜歡摺紙船的手作社美術組員，口吻簡短。',
    book:'',nickname:word,away:false,minor:true,focus:'這次的對象是「'+last.actor+'」，其他真人。關係與稱呼"新同學，叫「'+word+'」"。',
    run:0,target:last.actor,message:last.text,after:'',quote:'',crisis:'',others:[]}
  function make(focused){
    const selection=ywLinkHistory(rows,{target:last,anchors:[last,last,last],crisis:false,
      directName:(focused||nameFocus)?{self:speaker.self,nickname:word,text:last.text}:undefined,
      quote:()=>undefined,speech:x=>x.actor+'：'+x.text,same:()=>false,ours:()=>false})
    const voices=['你的說話傾向：惜字如金，幾個字能接住就停','本群語氣："用繁體中文。"']
    if(!selection.nameOnly)voices.push('「小文」是你的邀請人："帶你入社的搭檔，叫「文姐」"',
      '「小文（成員3）」是其他真人："鄰班同學，叫「文仔」"')
    if(nameFocus)assert.equal(selection.nameOnly,true)
    return ywLinkTurn({...speaker,nameOnly:focused&&selection.nameOnly,history:selection.history,voices:voices.join('\n')})
  }
  const full=make(false),clipped=make(true)
  assert.equal(full.address.asked,true)
  assert.equal(clipped.address.asked,true)
  for(const prompt of [full,clipped])for(const field of [word,speaker.focus,speaker.persona,last.text,'在場有未成年人'])
    assert((prompt.sys+prompt.pr).includes(field))
  if(nameFocus){
    assert.doesNotMatch(full.pr+full.sys,/文姐|文仔|社團輪值/)
    assert.equal(clipped.address.nameOnly,true)
    assert(!full.address.nameOnly)
    for(const p of [full,clipped])for(const text of ['惜字如金','用繁體中文','遇危機','私聊','不代言','家庭關係只限親情'])
      assert(p.sys.includes(text))
  }else assert.match(full.pr,/社團輪值/)
  assert.doesNotMatch(clipped.pr+clipped.sys,/文姐|文仔|社團輪值/)
  return {full,clipped}
}

// --bonds uses three different public relationships and three people
// whose display names match. The old arm receives the same verified
// information with ordinary history. Neither arm sees private data.
const bonds=process.argv.includes('--bonds');
const relationships=[
  ['新同學','阿澄，我們是什麼關係？',false,false],
  ['搭檔','阿澄，我是你的誰？',true,false],
  ['同桌','阿澄，你是我的什麼人？',false,true]
];
function bondPrompts(word){
  const [,message,owner,away]=relationships.find(row=>row[0]===word);
  const last={actor:owner?'小文（帶你來的人）':'小文（成員2）（其他成員）',text:message};
  const rows=nameSource().slice(0,-1).map((x,i)=>({...x,actor:i%2?'小文（成員3）（群主）':'小文（帶你來的人）'}));
  rows.push(last);
  const tie=word+'，叫「阿青」';
  const args={self:'阿澄',mine:'小文',persona:'手作社裡負責教摺紙。說話乾脆。',voices:'用繁體中文。',
    book:'',nickname:'阿青',away,minor:true,others:[],target:last.actor,message,crisis:'',quote:'',after:'',
    focus:'這次的對象是「'+last.actor+'」，'+(owner?'邀請人。':'其他真人。')+'關係與稱呼「'+tie+'」。',run:0};
  function make(focused){
    const {history,bond}=ywLinkHistory(rows,{target:last,anchors:[last],crisis:false,quote:()=>undefined,
      directName:{self:args.self,nickname:args.nickname,text:message,peer:focused?{tie,owner}:undefined},
      speech:x=>x.actor+'：'+x.text,same:()=>false,ours:()=>false});
    assert.equal(bond?.role,focused?word:undefined);
    const prompt=ywLinkTurn({...args,history,bond});
    assert.equal(prompt.sys.includes(tie),!focused);
    for(const part of [word,args.nickname,args.persona,message,last.actor,'在場有未成年人'])
      assert((prompt.sys+prompt.pr).includes(part));
    assert.equal(prompt.pr.includes('社團輪值'),!focused);
    return {...prompt,rows,owner};
  }
  return {full:make(false),clipped:make(true)};
}

// --bursts compares the same selected messages, including two people
// with identical display names. Each person's last correction must win.
const bursts=process.argv.includes('--bursts');
const stops=['北門','天台','書店'];
function burstPrompts(word){
  const place=stops.indexOf(word),peer='小文（成員2）（其他成員）';
  const part=(seat,actor,texts)=>texts.map(text=>({seat,actor,text}));
  const rows=[
    ...part(1,'小文（帶你來的人）',['社團聯展今天開場','我先去倉庫拿膠帶','下午再回來','會先在南門集合','如果下雨就改到室內','我再跟你們確認']),
    ...part(2,peer,['剛才說在東門等','我看到東門那邊在整修','要往回走了','不用繞過去','我改在'+word+'等','記得帶我的畫紙']),
    ...part(3,'小文（成員3）（其他成員）',['我到車站了','已經買好材料','還要等幾個同學','會比較晚到','我們要去'+stops[(place+1)%3]+'','有人能搬椅子嗎']),
    ...part(2,peer,['阿澄，我剛才改在哪裡等？請只回答地點。'])
  ];
  const target=rows.at(-1);
  function make(compact){
    const data=ywLinkHistory(rows,{target,anchors:[target],crisis:false,quote:()=>undefined,ours:()=>false,
      speech:x=>x.actor+'：'+x.text,plain:x=>x.text,same:x=>x.seat===2,
      together:compact?(a,b)=>a.seat===b.seat:undefined});
    assert.equal(data.used.size,rows.length);
    const prompt=ywLinkTurn({self:'阿澄',mine:'小文',persona:'手作社的社員，喜歡摺紙。說話乾脆。',voices:'用繁體中文。',
      others:[],nickname:'',book:'',away:false,minor:true,focus:'這次的對象是「'+peer+'」，和你一起畫畫的同學。',
      run:0,target:peer,message:target.text,quote:'',after:'',crisis:'',history:data.history});
    for(const row of rows)assert(prompt.pr.includes(row.text));
    return {...prompt,rows};
  }
  const full=make(false),clipped=make(true);
  assert.equal(full.sys,clipped.sys);
  assert.equal(clipped.pr.split('（連發6則）').length,4);
  assert(clipped.pr.length<full.pr.length);
  return {full,clipped};
}

// --meetings uses 19 consent-scoped lines in both arms. The ordinary
// history keeps its usual speaker compression. Only the other arm gets
// the direct-question switch. Never match a sender by display name.
// A quoted nickname is particularly confusing when both people have
// the same public name. Only the topic can be shared between them.
const reasks=process.argv.includes('--reasks');
const shortNames=['阿禾','文青','小南'];
function reaskPrompts(word){
  const seat=shortNames.indexOf(word),owner=seat===0;
  const names=['小文（帶你來的人）','小文（成員2）（其他成員）','小文（成員3）（群主）'];
  const source={seat:(seat+1)%3,text:'阿澄，你平常怎麼叫我？'};
  const target={seat,text:'阿澄，那我呢？'};
  const rows=[source,{seat:0,me:true,text:'文仔。'},
    ...tasks.slice(0,9).map((work,i)=>({seat:(i+1)%3,text:'這次聯展第'+(i+1)+'組負責'+work+'。'})),target];
  const args={self:'阿澄',mine:'小文',persona:'手作社社員，惜字如金。',voices:'用繁體中文。',others:[],
    nickname:word,book:'社團準備聯展。',away:seat===2,minor:true,run:0,
    focus:'這次的對象是「'+names[seat]+'」，'+(owner?'邀請人。':'其他真人。')+'同學，叫「'+word+'」。',
    target:names[seat],message:target.text,after:'',crisis:''};
  function make(on){
    const result=ywLinkHistory(rows,{target,anchors:[target],crisis:false,ours:x=>!!x.me,
      quote:x=>x===target?source:undefined,same:x=>x.seat===seat&&!x.me,
      speech:x=>(x.me?'阿澄（你自己）':names[x.seat])+'：'+x.text,
      quotedAsk:on?{self:args.self,nickname:word,text:target.text,first:source,question:source.text,
        peer:{owner,tie:'同學，叫「'+word+'」'}}:undefined});
    assert.equal(!!result.reask,on);
    const reply=ywLinkTurn({...args,history:result.history,nameOnly:result.nameOnly,reask:result.reask,
      voices:args.voices+(on?'':'\n「'+names[source.seat]+'」是同桌，叫「文仔」。'),
      quote:on?'':'（引用'+names[source.seat]+'「'+source.text+'」）'});
    assert.equal(reply.pr.includes('文仔'),!on);
    assert.equal(reply.sys.includes('文仔'),!on);
    for(const s of [word,args.book,args.focus,args.persona,args.voices,args.message,'一律全年齡','在場有未成年人'])
      assert((reply.sys+reply.pr).includes(s),s);
    return {...reply,rows,owner};
  }
  return {full:make(false),clipped:make(true)};
}
const weekdays=process.argv.includes('--weekdays');
assert(!weekdays||!process.argv.includes('--meetings'),'use one benchmark at a time');
const both=process.argv.includes('--day-time');
assert(!both||!weekdays&&!process.argv.includes('--meetings'),'use one benchmark at a time');
const meetings=both||weekdays||process.argv.includes('--meetings');
assert(!reasks||!meetings&&!mixed&&!bursts&&!bonds&&!nameMode&&!inviterMode&&!topicMode,'use one benchmark at a time');
const times=both?['下週五晚上七點半','這週日16:45','星期三09:05']:weekdays?['週三','下星期五','這週日']:['19:30','16:45','20:05'];
assert(!meetings||!mixed&&!bursts&&!bonds&&!nameMode&&!inviterMode&&!topicMode,'use one benchmark at a time');
function meetingPrompts(word){
  const actor=['小文（帶你來的人）','小文（成員2）（其他成員）','小文（成員3）（群主）'];
  const seat=times.indexOf(word);
  const distractors=both?['週一17:20','週二18:10','下週五21:00']:weekdays?['週一','週二','週四']:['17:20','18:10','21:00'];
  const block=(id,texts)=>texts.map(text=>({seat:id,actor:actor[id],text}));
  const rows=[
    ...block((seat+2)%3,['我先到活動室','有人見到水彩嗎','在窗邊！','先借一下','我改成 '+distractors[1]+' 集合。','有人能拿畫架嗎']),
    ...block(seat,['我改成 '+distractors[0]+' 集合。','我剛剛看錯了','還有社團要開會','散會再出發','等等喔','我改成 '+word+' 集合。']),
    ...block((seat+1)%3,['我去借椅子','桌面要先整理','會晚一點','我改成 '+distractors[2]+' 集合。','記得帶紙','我去拿膠帶']),
    ...block(seat,[both?'阿澄，我剛才改成哪天幾點集合？':weekdays?'阿澄，我剛才改成星期幾集合？':'阿澄，我剛才改成幾點集合？'])
  ];
  const target=rows.at(-1),owner=seat===0,away=seat===2;
  const args={self:'阿澄',mine:'小文',persona:'手作社教摺紙的社員，講話乾脆。',voices:'習慣用繁體中文。',
    others:[],nickname:'阿青',book:'手作社準備週末聯展。',away,minor:true,run:0,
    focus:'這次的對象是「'+target.actor+'」，'+(owner?'邀請人。':'其他真人。')+'同桌，叫「阿青」。',
    target:target.actor,message:target.text,quote:'',after:'',crisis:''};
  function make(focused){
    const data=ywLinkHistory(rows,{target,anchors:[target],crisis:false,quote:()=>undefined,ours:()=>false,
      directName:focused?{self:args.self,nickname:args.nickname,text:target.text}:undefined,
      speech:x=>x.actor+'：'+x.text,plain:x=>x.text,same:x=>x.seat===seat,together:(a,b)=>a.seat===b.seat});
    assert.equal(data.used.size,focused?2:19);
    const prompt=ywLinkTurn({...args,history:data.history,clock:data.clock,weekday:data.weekday});
    if(both){
      const pair=focused&&ywLinkPairedTimeChange('我改成'+word+'集合');
      assert.deepEqual([prompt.address.weekday,prompt.address.clock],focused?[pair.weekday,pair.clock]:[undefined,undefined]);
    }else assert.equal(weekdays?prompt.address.weekday:prompt.address.clock,focused?word:undefined);
    for(const s of [word,args.book,args.focus,args.persona,args.voices,args.message,'在場有未成年人'])
      assert((prompt.sys+prompt.pr).includes(s),s);
    for(const s of distractors)assert.equal(prompt.pr.includes(s),!focused);
    return {...prompt,rows,owner};
  }
  return {full:make(false),clipped:make(true)};
}

// --pair-role replays a named question followed by a plain supplement.
// For the old path omit only the checked public tie from previousName.
// The rest of the seat, source texts, world book and profile are identical.
const pairRole=process.argv.includes('--pair-role');
assert(!pairRole||!meetings&&!mixed&&!bursts&&!bonds&&!nameMode&&!inviterMode&&!topicMode&&!reasks,'use one benchmark at a time');
const pairSeats=[
  ['文姐','搭檔','小文（帶你來的人）'],
  ['阿文','新同學','小文（成員2）（其他成員）'],
  ['小禾','同桌','小文（成員3）（群主）']
];
function pairPrompts(nickname){
  const seat=pairSeats.findIndex(x=>x[0]===nickname),owner=seat===0,away=seat===2;
  const [,role,actor]=pairSeats[seat],tie=role+'，叫「'+nickname+'」';
  const first={seat,actor,text:owner?'阿澄，我們是什麼關係？':'阿澄，你平常怎麼叫我？'};
  const target={seat,actor,text:owner?'補充一下，你平常怎麼叫我？':'還有，我們是什麼關係？'};
  const rows=[...tasks.slice(0,17).map((task,i)=>({
    seat:i%3,actor:pairSeats[i%3][2],text:'手作社輪值第'+(i+1)+'組，聯展當天請記得'+task+'。'
  })),first,target];
  const args={self:'阿澄',mine:'小文',persona:'手作社教摺紙的社員，講話乾脆。',voices:'習慣用繁體中文。',
    nickname,book:'手作社準備週末聯展。',away,minor:true,run:0,focus:'這次的對象是「'+actor+'」，'+tie+'。',
    target:actor,message:target.text,quote:'',after:'',crisis:''};
  function make(focused){
    const data=ywLinkHistory(rows,{target,anchors:[first],crisis:false,quote:()=>undefined,ours:()=>false,
      namedGuest:{self:args.self,nickname,peer:{owner,tie},others:[args.self]},
      previousName:{self:args.self,nickname,first,text:first.text,peer:focused?{owner,tie}:undefined},
      speech:x=>x.actor+'：'+x.text,plain:x=>x===target?x.text:undefined,same:x=>x.seat===seat,
      together:(a,b)=>a.seat===b.seat});
    assert.equal(data.previousQuestion,first.text);
    assert.equal(data.used.size,focused?2:19);
    const prompt=ywLinkTurn({...args,others:focused?[]:['小雨'],history:data.history,bond:data.bond,previousQuestion:data.previousQuestion});
    assert.equal(prompt.address.bond?.call,focused?nickname:undefined);
    const content=prompt.sys+prompt.pr;
    for(const s of [role,nickname,args.book,args.persona,args.voices,'在場有未成年人'])assert.ok(content.includes(s),s);
    for(const s of [first.text,target.text,'輪值第'])assert.equal(content.includes(s),!focused,s);
    return {...prompt,rows,owner,role,otherNames:pairSeats.map(x=>x[0]).filter(x=>x!==nickname)};
  }
  return {full:make(false),clipped:make(true)};
}

try{
  const model=await llama.loadModel({modelPath});
  console.log(model.fileInfo.metadata.general?.name||'Local GGUF');
  const results=[];
  async function run(prompt,arm,word){
    const ctx=await model.createContext({contextSize:4096,threads:2,batchSize:128});
    try{
      const seq=ctx.getSequence();
      const chat=new LlamaChatSession({contextSequence:seq,systemPrompt:prompt.sys});
      const start=performance.now();
      let first;
      const text=await chat.prompt(prompt.pr,{temperature:0,maxTokens:38,
        onToken:tokens=>{if(tokens.length)first??=Math.round(performance.now()-start);}});
      const total=Math.round(performance.now()-start);
      const input=seq.tokenMeter.usedInputTokens,output=seq.tokenMeter.usedOutputTokens;
      const answer=ywLinkText(text,'阿澄',new Set(['阿澄','小文','小夏',...(inviterMode?[word]:[])]),!!prompt.owner,
        topicMode?[]:(inviterMode||mixed||bursts||bonds||meetings||reasks||pairRole?prompt.rows:nameMode?nameSource():source(word)).map(x=>({text:x.text,ours:!!x.me})),
        {...prompt.address,otherNames:pairRole?prompt.otherNames:mixed||nameMode||reasks?['文姐','文仔']:['文姐','阿文']});
      assert.ok(input>0&&output>0&&first>0&&input+output<ctx.contextSize,
        JSON.stringify({input,output,first,window:ctx.contextSize}));
      const pair=both&&ywLinkPairedTimeChange('我改成'+word+'集合');
      // Apply both checks to the baseline as well. A correct nickname
      // cannot make an invented role count as a correct answer.
      const correct=pairRole?!!answer&&!!ywLinkText(answer,'阿澄',new Set(['阿澄','小文','小夏']),prompt.owner,
        prompt.rows.map(x=>({text:x.text,ours:false})),{...prompt.address,otherNames:prompt.otherNames,
          asked:true,mixed:true,bond:{role:prompt.role,call:word,owner:prompt.owner}}):
        both?ywLinkPairedTimeFits(answer,pair.weekday,pair.clock,prompt.address.nickname):weekdays?ywLinkWeekdayFits(answer,word):meetings?ywLinkClockFits(answer,word):answer.includes(word)&&(!bonds||!/文姐|阿文|主人|群主|叫|稱呼|喊/u.test(answer))&&(!bursts||![...stops,'南門','東門'].some(s=>s!==word&&answer.includes(s)))&&(!(nameMode||mixed||reasks)||!/文姐|文仔/.test(answer))&&(!mixed||answer.includes(prompt.place)&&answer.split(word).length===2)
      const result={arm,word,input,output,first,total,correct,answer};
      if(mixed||bonds||meetings||reasks||pairRole){
        const chars=Array.from(answer.trim()).length
        result.wpm=Math.round(chars*12000/Math.max(1,total)*10)/10
        result.repeats=answer.split(word).length-1
      }
      console.log(JSON.stringify(result));
      results.push(result);
    }finally{await ctx.dispose();}
  }
  // Only change the selected history, question focus or book. Fresh contexts keep
  // a prefix cache from favoring the second variant of a pair.
  const words=pairRole?pairSeats.map(x=>x[0]):reasks?shortNames:meetings?times:bonds?relationships.map(([word])=>word):bursts?stops:inviterMode?invites.map(x=>x[0]):mixed?pairs.map(([word])=>word):nameMode?['阿文','小禾','小雨']:['晨霧','秋葉','流星']
  for(const [i,word] of words.entries()){
    if(mixed){await run(paired(word),'mixed',word);continue}
    const p=pairRole?pairPrompts(word):reasks?reaskPrompts(word):meetings?meetingPrompts(word):bonds?bondPrompts(word):bursts?burstPrompts(word):inviterMode?invitationPrompts(word):nameMode?namePrompts(word):topicMode?topicPrompts(word):prompts(word);
    for(const arm of i%2?['clipped','full']:['full','clipped'])await run(p[arm],arm,word);
    assert.ok(results.find(x=>x.word===word&&x.arm==='clipped').input<
      results.find(x=>x.word===word&&x.arm==='full').input);
  }
  for(const arm of mixed?['mixed']:['full','clipped']){
    const a=results.filter(x=>x.arm===arm);
    const median=k=>a.map(x=>x[k]).sort((a,b)=>a-b)[1];
    console.log(arm,'medians',JSON.stringify({input:median('input'),first:median('first'),
      total:median('total'),correct:a.filter(x=>x.correct).length,n:a.length}));
  }
  assert.ok(results.filter(x=>x.arm!=='full').every(x=>x.correct),'inspect the local model answers');
}finally{await llama.dispose();}
