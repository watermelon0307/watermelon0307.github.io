// 從逐人撰寫的五行人物稿與雙向關係表，更新餘溫公開角色庫。
import fs from 'node:fs';
import {bindLibrary,readLibrary,storeLibrary} from './library.mjs';
import {attachPortrayals,portrayalText} from './portrayals.mjs';
import {extendCards} from './extend.mjs';
import assert from 'node:assert/strict';
import {applyLegacyProfiles} from './legacy-profiles.mjs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const read=p=>fs.readFileSync(p,'utf8').trim();
const packs=JSON.parse(read('tools/roles/series.json'));
const worlds=JSON.parse(read('roles/worlds.json'));
function indexWorld(card,series){
  if(worlds[series]?.anime)card.showcase.animeBook=series;
  else delete card.showcase.animeBook;
}
const selected=process.argv.slice(2).find(arg=>!arg.startsWith('-'));
const check=process.argv.includes('--check');
assert(!selected || Object.hasOwn(packs,selected), '未知作品');
const original=fs.readFileSync('index.app.js','utf8');
let src=original;
// Decode the entire roster once. Later packs may refer to an earlier pack.
const library=readLibrary(original);
let list=library.cards;
const outputs=new Map();
function buildPack(series,pack) {
  const {title,en,author}=pack;
  const input='tools/roles/'+series;
  const existing=src.match(/const wosLibRel = (.*);/)[1];
  const rel=JSON.parse(existing);
  const links=read(input+'-rel.txt').split('\n').map(s=>s.split('|'));
  const related=new Map();
  for(const [key,oldId] of Object.entries(pack.related||{})){
    const old=list.find(c=>c.id===oldId);
    assert(old && old.source?.work===title && !oldId.startsWith('official_'+series+'_'),oldId);
    related.set(key,old);
  }
  const id=k=>related.get(k)?.id || 'official_'+series+'_'+k;
  const cards=new Map(), images=[];
  const dialogues=new Map();
  if(pack.dialogues)for(const block of read(input+'-dialogue.txt').slice(1).split('\n@')){
    const [key,...rows]=block.split('\n');
    const pairs=rows.map(s=>s.split('|'));
    assert(!dialogues.has(key) && pairs.length===3 && pairs.every(row=>row.length===2&&row.every(Boolean)),key);
    dialogues.set(key,pairs);
  }
  for(const block of read(input+'.txt').slice(1).split('\n@')){
    const rows=block.split('\n').map(s=>s.split('|'));
    assert.deepEqual(rows.map(r=>r.length),[12,3,4,4,3]);
    const [[key,name,gender,age,occupation,stage,appearance,pic,aliases,tags,contrast,stats],
      [relation,likes,dislikes],[past,turn,analysis,secret],[intro,notes,phrases,guard],[opening,response,terms]]=rows;
    const [rational,humor,empathy,clingy,candor]=stats.split(',').map(Number);
    const [ep,num]=pic.split('_').map(Number);
    const missing=pack.pending?.[key];
    assert.equal(pic==='-',!!missing,'請明確登記缺圖狀態 '+key);
    const side=pack.portraitSide?.[key],format=pack.imageFormats?.[key]||pack.imageFormat||'jpg';
    assert(!side || ['left','right'].includes(side));
    const avatar=missing?'':'/avatars/'+series+'-'+key+(side?'-'+side:'')+'.'+format;
    if(!missing){
      const source=pack.sources?.[pic] || pack.images.replaceAll('{episode}',ep).replaceAll('{number}',num)
        .replaceAll('{ep}',String(ep).padStart(2,'0')).replaceAll('{no}',String(num).padStart(2,'0'));
      const label=pack.labels?.[pic] || '第 '+ep+' 集・'+num;
      assert(!/NaN/.test(source+label) && source.startsWith('https://'));
      const image=fs.readFileSync('.'+avatar);
      const actual=image.readUInt16BE()===0xffd8?'jpg':
        image.toString('ascii',0,4)==='RIFF' && image.toString('ascii',8,12)==='WEBP'?'webp':
        image.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':null;
      assert.equal(actual,format,avatar);
      images.push('| '+name+' | '+avatar+' | ['+label+']('+source+') |');
    }
    const lexicon=terms.split('/').map(t=>t.split('='));
    // 保留每位角色五行的稿件格式。故事欄以字面上的 \n 分段，圖鑑和聊天共用同一份經歷。
    const paragraphs = (...parts) => {
      const lines=parts.flatMap(s=>s.split('\\n'));
      assert(lines.every(p=>p && p===p.trim() && !p.startsWith('#')),name+' 分段格式');
      return lines.join('\n');
    };
    const background=paragraphs(past,turn), persona=paragraphs(analysis);
    const neverDo=[guard,'只走適齡的朋友、同伴或原設定關係，不發展曖昧或成人互動。不代替對方表達意願。','依照本卡時間點，只談親身知道的事。其他角色的回憶不會自動成為自己的記憶。'];
    const speech={catchphrases:phrases.split('/'),emojis:[],length:'medium',callUser:'',notes};
    const data={gender,age,occupation,appearance,relation,background,persona,likes:likes.split(','),dislikes:dislikes.split(','),
      landmines:[dislikes.split(',')[0]],secrets:[{text:secret,revealed:false}],neverDo,
      personality:{rational,humor,empathy,clingy,candor},speech,voice:{provider:'',voiceId:'',language:'zh-TW',desc:notes},
      voiceSamples:[intro,response,opening],opening,tagline:response,activeness:Math.round(30+humor/3),
      ...(pack.homeStyle?{homeStyle:pack.homeStyle}:{}),district:stage,tags:{core:[title,...tags.split(',')],contrast},
      schoolLock:!!pack.students?.includes(key) || (!!age&&Number(age)<18),growth:{enabled:true,track:'bond'},circle:[],
      systemExtra:['《'+title+'》'+name+'｜'+stage,occupation,appearance,'經歷與動機',background,
        '二創詮釋',persona,contrast,secret,'初遇關係',relation,'自我介紹示例',intro,'語感',notes,phrases,
        '用詞',...lexicon.map(x=>x.join('：')),'防 OOC',...neverDo].join('\n')};
    const card={id:id(key),name,avatar,aliases:aliases.split(',').filter(a=>a!==name),cat:pack.category||'fantasy',nation:pack.nation||'',library:true,fan:true,
      fanNote:name+'出自'+(pack.credit||author+'原作')+'《'+title+'》。本卡為非官方二創，含劇情資訊。心理詮釋、數值、喜好延伸、與使用者的關係及台詞均為創作。劇照權利歸原權利人。',
      source:{type:pack.origins?.[key]||'anime',work:title,en},showcase:{traits:[['理性',rational],['幽默',humor],['共情',empathy],['直率',candor]],lexicon},data};
    Object.assign(card.showcase,{world:pack.world,selfIntro:intro,speaking:notes,boundary:guard});
    indexWorld(card,series);
    // 外貌、其他篇章和推算值只供讀者參考，不能用來分級或當作角色當前的歲數。
    const ageNote = pack.ageNotes?.[key];
    if (ageNote) {
      assert(!age && typeof ageNote === 'string' && ageNote.length <= 48, name + ' 年齡與時期說明重複或過長');
      card.showcase.ageNote = ageNote;
    }
    const profile=pack.profiles?.[key];
    const game=card.source.type==='game';
    if(profile){
      const {birthday,birthNote,height,blood,cast,zhCast}=profile;
      assert(!(birthday && birthNote), '生日與存疑日期不能並存 '+key);
      if(birthday){
        const date=new Date('2000-'+birthday+'T00:00:00Z');
        assert(Number.isFinite(date.getTime()) && date.toISOString().slice(5,10)===birthday,key);
        data.birthday=birthday;
      }
      assert(!blood || /^(A|AB|B|O)$/.test(blood),key);
      const facts=[['生日',birthNote],['身高',height],['血型',blood&&blood+' 型']].filter(([,v])=>v);
      // 配音只署名，不當作角色記憶或語音模型。
      if(facts.length)data.systemExtra+=(game?'\n遊戲人物資料\n':'\n動畫人物資料\n')+facts.map(pair=>pair.join('　')).join('\n');
      card.showcase.profile=[...facts];
      if(zhCast)card.showcase.profile.push(['中文配音',zhCast]);
      if(cast)card.showcase.profile.push(['日語配音',cast]);
      if(profile.portraitNote) {
        assert(!missing && !data.systemExtra.includes(profile.portraitNote),key);
        card.showcase.profile.push(['頭像來源',profile.portraitNote]);
      }
    }
    if(card.source.type==='virtual')card.fanNote=card.fanNote.replace('劇照權利','歌手形象圖權利');
    if(game){
      card.fanNote=card.fanNote.replace('劇照權利','遊戲圖片權利');
      data.tags.core.splice(1,0,'遊戲版');
      if(pack.editions){
        const matches=pack.editions.filter(code=>card.aliases.includes(code));
        assert.equal(matches.length,1,name+' 必須對應一個遊戲版本');
        card.showcase.edition=matches[0];
        const title=worlds[series]?.[matches[0]]?.name;
        assert(title, name+' 缺少遊戲版本名稱');
        card.showcase.editionTitle=title;
      }
    }
    if(missing){
      card.fanNote=card.fanNote.replace('劇照權利歸原權利人。',missing+'。');
      card.showcase.pendingAvatar=missing;
    }
    const still=pack.stills?.[key];
    if (still) {
      assert.match(still.url,/^https:\/\/www\.madoka-magica\.com\/tv\/story\/SYS\/CONTENTS\/story_\d+_photo_\d+$/);
      assert(Number.isInteger(still.episode) && still.episode>0 && Number.isInteger(still.number) && still.number>0);
      assert(read('THIRD_PARTY_NOTICES.md').includes('('+still.url+')'),name+' 劇照來源');
      card.showcase.stillRef=still;
    }
    // 本人當時知道、讀者在後續篇章才得知的經歷，和當期可讀的故事分開。
    const reveal=pack.reveals?.[key];
    if (reveal) {
      assert(typeof reveal==='string' && !reveal.includes('\n') && !background.includes(reveal),name+' 後續揭露格式');
      data.secrets.push({text:reveal,revealed:false});
      data.systemExtra+='\n以下是後續篇章才揭露、此時本人已知的往事。不要主動揭露，不預設對方或其他人知道。\n'+reveal;
    }
    if(pack.dialogues){
      const dialogue=dialogues.get(key);
      assert(dialogue,key);
      card.showcase.dialogue=dialogue;
      data.systemExtra+='\n以下為二創語氣示範，並非已發生的記憶。請理解用意後自然回應，不照抄。\n'+dialogue.map(([q,a])=>'問：'+q+'\n答：'+a).join('\n');
    }
    assert(stats.split(',').length===5 && Object.values(data.personality).every(n=>Number.isInteger(n)&&n>=0&&n<=100));
    assert(!cards.has(key) && !related.has(key)); cards.set(key,card);
  }
  assert.equal(cards.size,pack.count);
  for (const [key,text] of Object.entries(pack.reveals || {})) {
    assert(text && cards.get(key)?.data.secrets[1]?.text===text,series+' 後續揭露找不到人物 '+key);
  }
  for (const key of Object.keys(pack.ageNotes || {})) assert(cards.get(key)?.showcase.ageNote, series + ' 年齡說明找不到角色 ' + key);
  assert(Object.keys(pack.imageFormats||{}).every(k=>cards.has(k)));
  assert(Object.keys(pack.profiles||{}).every(k=>cards.has(k)));
  assert(Object.keys(pack.pending||{}).every(k=>cards.has(k)));
  if(pack.dialogues)assert.equal(dialogues.size,cards.size+Object.keys(pack.reviewed||{}).length);
  const pairs=new Set();
  for(const [a,b,role,x,y] of links){
    const pair=[a,b].sort().join(':');
    assert(a!==b && cards.has(a) && (cards.has(b)||related.has(b)) && x && y && role && !pairs.has(pair),pair);
    pairs.add(pair);
    for(const [self,other,line] of [[a,b,x],[b,a,y]]){
      // 舊卡由關係頁顯示反向連結，不改寫原作者的人物圈或對話指令。
      if(related.has(self))continue;
      const d=cards.get(self).data, name=(cards.get(other)||related.get(other)).name;
      d.circle.push({name,role,personaLine:line});
      d.systemExtra+='\n'+name+'（'+role+'）｜'+line;
    }
  }
  const additions=[];
  extendCards({list,pack,series,dialogues,book:additions,images});
  for(const row of Object.values(pack.reviewed || {}))indexWorld(list.find(c=>c.id===row.id),series);
  const ids=new Set([...cards.values()].map(c=>c.id));
  // 在原位置更新，讓逐部重建不改變其他作品的順序和索引。
  const byId=new Map([...cards.values()].map(c=>[c.id,c]));
  const merged=list.map(old=>{
    const card=byId.get(old.id);
    if(!card)return old;
    assert(old.name===card.name && old.source?.work===title,old.id);
    byId.delete(old.id);
    return card;
  }).concat([...byId.values()]);
  const refersTo=new Set([...related.values()].map(c=>c.id));
  const managed=([a,b])=>ids.has(a)&&(ids.has(b)||refersTo.has(b));
  const first=rel.findIndex(managed);
  const relations=rel.filter(pair=>!managed(pair));
  relations.splice(first<0?relations.length:first,0,...links.map(([a,b,,x,y])=>[id(a),id(b),x,y]));
  list=merged;
  src=src.replace(existing,()=>JSON.stringify(relations));
  console.log(images.join('\n'));
  const book=['# '+title+'｜餘溫角色設定集','本集含原作劇透。人物經歷依各卡標示的時間點整理。性格分析、自我介紹及對話示例為二創。'+(pack.imageCredit||'頭像採動畫官網劇照')+'，來源見 [第三方資料說明](../THIRD_PARTY_NOTICES.md)。'];
  for(const c of cards.values()){
    const d=c.data;
    assert(d.circle.length>0,c.name);
    const game=c.source.type==='game';
    book.push('## '+c.name,c.avatar?(game?'![遊戲角色圖](..':c.showcase.profile?.some(([label])=>label==='頭像來源')?'![角色圖](..':'![劇照](..')+c.avatar+')':'**待補頭像**　'+c.showcase.pendingAvatar+'。',d.tags.core.map(t=>'「'+t+'」').join(' ')+' · '+d.tags.contrast,
      [d.gender,c.showcase.ageNote || (d.age&&d.age+' 歲'),d.occupation,d.district].filter(Boolean).join(' · '),
      ...(c.showcase.profile?[(game?'**遊戲人物資料**　':c.source.type==='virtual'?'**歌手資料**　':'**動畫人物資料**　')+[...(d.birthday?[['生日',d.birthday.split('-').map(Number).join(' 月 ')+' 日']]:[]),...c.showcase.profile].map(x=>x.join(' ')).join(' · ')]:[]),
      d.appearance,
      '### 故事背景',...d.background.split('\n'),'### 人格與內心',...d.persona.split('\n'),d.secrets[0].text,
      '偏好｜'+d.likes.join('、')+'\n\n介意｜'+d.dislikes.join('、'),
      ...(d.secrets.length>1?['### 本人已知的往事（後續篇章劇透）',d.secrets[1].text]:[]),
      ...portrayalText(c),
      '### 人物關係',d.circle.map(x=>'- **'+x.name+'**（'+x.role+'）　'+x.personaLine).join('\n'),
      '### 說話風格與示例（二創）','**自我介紹**　'+d.voiceSamples[0],'**開場白**　'+d.opening,
      '**語言習慣**　'+d.speech.notes,d.speech.catchphrases.map(t=>'「'+t+'」').join(' '),
      ...(c.showcase.dialogue?['### 對話示例（二創）', ...c.showcase.dialogue.map(([q,a])=>'**你**　'+q+'\n\n**'+c.name+'**　'+a)]:[]),
      '### 世界觀詞條',c.showcase.lexicon.map(([term,body])=>'- **'+term+'**　'+body).join('\n'),
      '**防 OOC**　'+d.neverDo.join(''));
  }
  if(additions.length)book.push('---');
  if(additions.length)book.splice(2,0,'**原有角色增補說明**　設有兩種頭像的角色沿用原卡的時間線、背景與人物關係。原卡中的生日、年齡、身高等細節未逐項獲官方確認。');
  book.push(...additions);
  const md=book.join('\n\n')+'\n', path='docs/characters-'+series+'.md';
  if(check) assert.equal(fs.readFileSync(path,'utf8'),md);
  else outputs.set(path,md);
}
for(const [series,pack] of Object.entries(packs)){
  if(!selected || selected===series)buildPack(series,pack);
}
// 《鬼滅之刃》《黑執事》沿用舊卡，不套用整套新卡模板。
if(!selected){
  const notes=JSON.parse(read('tools/roles/brief-ages.json'));
  const briefs=new Map([['鬼滅之刃','kny'],['黑執事','blackbutler']]);
  for(const c of list.filter(c=>c.fan && c.library && briefs.has(c.source?.work))){
    indexWorld(c,briefs.get(c.source.work));
    const note=notes[c.id];
    if(note){
      assert(!c.data.age && typeof note==='string' && note.length<=48,c.name);
      c.showcase.ageNote=note;
      delete notes[c.id];
    } else assert(!c.showcase?.ageNote,c.name+' 的年齡說明須先核對');
  }
  assert.deepEqual(Object.keys(notes), [], '找不到原有角色');
}
// 含未編入設定集的舊卡。只更新展示資料，不改動玩家存檔或各版本的人設欄位。
const cards=list;
applyLegacyProfiles(cards, read('tools/roles/legacy-profiles.txt'));
attachPortrayals(cards);
let archive=library;
src=storeLibrary(src,library,JSON.stringify(cards),{onPack:next=>{archive=next;}});
const html=fs.readFileSync('index.html','utf8'), sw=fs.readFileSync('sw.js','utf8');
const [nextHTML,nextSW]=bindLibrary(html,sw,library,archive);
if(check)assert(src===original,'角色庫未更新，請執行 node tools/roles/build.mjs');
else {
  if(archive.file!==library.file) {
    // Publish complete immutable data before changing any references. Never
    // overwrite a previously released pack or remove it during a rebuild.
    if(fs.existsSync(archive.file))assert(fs.readFileSync(archive.file).equals(archive.packed),'角色包內容不相符');
    else fs.writeFileSync(archive.file,archive.packed,{flag:'wx'});
  }
  for(const [path,md] of outputs)fs.writeFileSync(path,md);
  if(nextHTML!==html)fs.writeFileSync('index.html',nextHTML);
  if(nextSW!==sw)fs.writeFileSync('sw.js',nextSW);
  if(src!==original)fs.writeFileSync('index.app.js',src);
}
await import('./catalog.mjs');
