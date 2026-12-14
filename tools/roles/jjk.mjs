// 從逐人撰寫的五行人物稿與雙向關係表，更新餘溫內嵌角色庫。
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const read=p=>fs.readFileSync(p,'utf8').trim();
const src=fs.readFileSync('index.app.js','utf8');
const encoded=src.match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/)[1];
const list=JSON.parse(Buffer.from(encoded,'base64'));
const existing=src.match(/const wosLibRel = (.*);/)[1];
const rel=JSON.parse(existing);
const links=read('tools/roles/jjk-rel.txt').split('\n').map(s=>s.split('|'));
const id=k=>'official_jjk_'+k;
const cards=new Map(), images=[];
for(const block of read('tools/roles/jjk.txt').slice(1).split('\n@')){
  const rows=block.split('\n').map(s=>s.split('|'));
  assert.deepEqual(rows.map(r=>r.length),[12,3,4,4,4]);
  const [[key,name,gender,age,occupation,stage,appearance,pic,aliases,tags,contrast,stats],
    [relation,likes,dislikes],[past,turn,persona,secret],[intro,notes,phrases,guard],[opening,scene,response,terms]]=rows;
  const [rational,humor,empathy,clingy,candor]=stats.split(',').map(Number);
  const [ep,num]=pic.split('_').map(Number);
  const avatar='/avatars/jjk-'+key+'.jpg';
  assert.equal(fs.readFileSync('.'+avatar).readUInt16BE(),0xffd8);
  images.push('| '+name+' | '+avatar+' | [第 '+ep+' 集・'+num+'](https://jujutsukaisen.jp/images/episodes/'+ep+'-'+num+'.jpg) |');
  const lexicon=terms.split('/').map(t=>t.split('='));
  const background=past+'\n'+turn;
  const neverDo=[guard,'只走適齡的朋友、同伴或原設定關係，不發展曖昧或成人互動。不代替對方表達意願。','依照本卡時間點，只談親身知道的事。其他角色的回憶不會自動成為自己的記憶。'];
  const speech={catchphrases:phrases.split('/'),emojis:[],length:'medium',callUser:'',notes};
  const data={gender,age,occupation,appearance,relation,background,persona,likes:likes.split(','),dislikes:dislikes.split(','),
    landmines:[dislikes.split(',')[0]],secrets:[{text:secret,revealed:false}],neverDo,
    personality:{rational,humor,empathy,clingy,candor},speech,voice:{provider:'',voiceId:'',language:'zh-TW',desc:notes},
    voiceSamples:[intro,response,opening],opening,tagline:response,activeness:Math.round(30+humor/3),
    homeStyle:'japanese',district:stage,tags:{core:['咒術迴戰',...tags.split(',')],contrast},
    schoolLock:!!age&&Number(age)<18,growth:{enabled:true,track:'bond'},circle:[],
    systemExtra:['《咒術迴戰》'+name+'｜'+stage,occupation,appearance,'經歷與動機',background,
      '二創詮釋',persona,contrast,secret,'初遇關係',relation,'自我介紹示例',intro,'語感',notes,phrases,
      '日常短篇示例（未發生，不當作共同記憶）',scene,response,'用詞',...lexicon.map(x=>x.join('：')),'防 OOC',...neverDo].join('\n')};
  const card={id:id(key),name,avatar,aliases:aliases.split(',').filter(a=>a!==name),cat:'fantasy',nation:'日本',library:true,fan:true,
    fanNote:name+'出自芥見下下原作《咒術迴戰》。本卡為非官方二創，含劇情資訊。心理詮釋、數值、喜好延伸、與使用者的關係及台詞均為創作。劇照權利歸原權利人。',
    source:{type:'anime',work:'咒術迴戰',en:'Jujutsu Kaisen'},showcase:{traits:[['理性',rational],['幽默',humor],['共情',empathy],['直率',candor]],lexicon},data};
  assert(!cards.has(key)); cards.set(key,card);
}
assert.equal(cards.size,11);
for(const [a,b,role,x,y] of links){
  for(const [self,other,line] of [[a,b,x],[b,a,y]]){
    const d=cards.get(self).data, name=cards.get(other).name;
    d.circle.push({name,role,personaLine:line});
    d.systemExtra+='\n'+name+'（'+role+'）｜'+line;
  }
}
const ids=new Set([...cards.values()].map(c=>c.id));
const merged=list.filter(c=>!ids.has(c.id)).concat([...cards.values()]);
const relations=rel.filter(([a,b])=>!ids.has(a)||!ids.has(b)).concat(links.map(([a,b,,x,y])=>[id(a),id(b),x,y]));
const next=src.replace(encoded,()=>Buffer.from(JSON.stringify(merged)).toString('base64')).replace(existing,()=>JSON.stringify(relations));
if(process.argv.includes('--check'))assert(next===src,'角色庫未更新');
else fs.writeFileSync('index.app.js',next);
console.log(images.join('\n'));
const book=['# 咒術迴戰｜餘溫角色設定集','本集含原作劇透。故事依各卡標示時間點撰寫。性格分析、初遇、獨白、日常短篇與對話為二創，並非原作台詞。頭像採動畫官網劇照，來源見 [第三方資料說明](../THIRD_PARTY_NOTICES.md)。'];
for(const c of cards.values()){
  const d=c.data;
  book.push('## '+c.name,'![劇照](..'+c.avatar+')',d.tags.core.map(t=>'「'+t+'」').join(' ')+' · '+d.tags.contrast,
    [d.gender,d.age&&d.age+' 歲',d.occupation,d.district].filter(Boolean).join(' · '),d.appearance,
    '### 故事背景',...d.background.split('\n'),'### 人格與內心',d.persona,d.secrets[0].text,
    '偏好｜'+d.likes.join('、')+'\n\n介意｜'+d.dislikes.join('、'),
    '### 人物關係',d.circle.map(x=>'- **'+x.name+'**（'+x.role+'）　'+x.personaLine).join('\n'),
    '### 初遇與對話',d.relation,'**自我介紹**　'+d.voiceSamples[0],'**開場白**　'+d.opening,
    '**語言習慣**　'+d.speech.notes,d.speech.catchphrases.map(t=>'「'+t+'」').join(' '),
    '### 日常短篇',d.systemExtra.split('共同記憶）\n')[1].split('\n用詞')[0].replace('\n','\n\n> '),
    '### 世界觀詞條',c.showcase.lexicon.map(([term,body])=>'- **'+term+'**　'+body).join('\n'),
    '**防 OOC**　'+d.neverDo.join(''));
}
const md=book.join('\n\n')+'\n', path='docs/characters-jjk.md';
if(process.argv.includes('--check')) assert.equal(fs.readFileSync(path,'utf8'),md);
else fs.writeFileSync(path,md);
