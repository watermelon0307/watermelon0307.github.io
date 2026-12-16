// 直接檢查三種聊天組出的提示，不連線也不呼叫模型。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import hub from '../../os/hub-data.js';

const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const app=read('index.app.js');
const views=read('os/hub-views.js');
const cards=JSON.parse(Buffer.from(app.match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/)[1],'base64'));
const part=(s,start,end)=>{
  const a=s.indexOf(start), b=s.indexOf(end,a+1);
  assert(a>=0 && b>a,start);
  return s.slice(a,b);
};
const blank=()=>'', none=()=>[];
const ctx={
  Bn:file=>file==='official-characters.json'?cards:{}, zA:()=>null,
  ywPMSheet:()=>({core:[]}), ywPMEmoji:blank, ywPMSpeech:none, ywPMExamples:blank,
  m$:none,p$:none,ywKinTone:none,ywKinShort:blank,ywVirtLine:blank,ywLoadSoft:'',ywLoadCanonFor:blank,
  ywNL:{zl:blank,grp:blank},nJ:blank,clip:hub.clip,S:{raw:{}}
};
runInNewContext([
  part(app,'const ywFanCards =','const Va ='),
  part(app,'function MB(e, A)','function ea(e)'),
  part(app,'const ywAttach =','function HpA(e)'),
  part(app,'function wosLibList(e)','function wosAddOfficials('),
  part(views,'function trialSys(c)','function trialSend(')
].join('\n'),ctx);
const data=ctx.shA();
const raw=ctx.wosLibList({data});
const catalog=JSON.parse(read('roles/catalog.json'));
const games=new Map(catalog.filter(c=>c.edition).map(c=>[c.id,c.edition]));
const versions=new Set(games.values());
const checkedGames=new Set();
const seen=new Set();
let annotated=0, unknown=0;
for(const card of cards){
  const id=card.form?.base || card.id;
  const d=card.data;
  const character={id,kind:'official',name:card.name,data:{...d,activeVersion:card.form?.id,
    district:ctx.MB(d.district,40),neverDo:ctx.uh(d.neverDo,3,80)}};
  const settings=ctx.ywFanPrompt(character);
  if(!card.fan){
    assert(!settings.direction && !card.showcase?.portrayal,card.id);
    continue;
  }
  const before=JSON.stringify(character);
  const {basis,reaction,guard}=card.showcase.portrayal;
  assert(!seen.has(reaction),card.id);
  seen.add(reaction);
  const row=raw.find(r=>r.id===card.id), c=hub.fromOfficial(row);
  ctx.S.raw[c.id]=row;
  const opts={character,user:{},relations:[],rules:[],scene:'chat'};
  const expectedAge=hub.fanAge(card.id,d.age,card.showcase.ageNote);
  const edition=games.get(card.id);
  const historical=card.id==='official_daki';
  if (card.showcase.ageNote) annotated++;
  if (!expectedAge) unknown++;
  for(const prompt of [ctx.trialSys(c),ctx.Zl(opts),ctx.OpA(opts)]){
    for(const line of [basis,reaction,guard,d.district,d.speech.notes,...d.neverDo]){
      assert(prompt.includes(line),card.id+' 缺少 '+line);
    }
    assert.equal(prompt.split(reaction).length,2,card.id);
    const labels=prompt.match(/遊戲本篇〔[A-Z0-9]+〕/g) || [];
    assert.deepEqual(labels,edition ? ['遊戲本篇〔'+edition+'〕'] : [],card.id+' 遊戲版別');
    if(edition) {
      assert(prompt.includes('不混用動畫、其他代或衍生作'),card.id);
      assert(prompt.includes('不替玩家決定未選的分歧'),card.id);
      checkedGames.add(card.id);
    }
    if (!d.age || historical) {
      const age=expectedAge || '本篇歲數待核對';
      assert.equal(prompt.split(age).length,2,card.id+' 年齡時期缺漏或重複 '+age);
      assert(prompt.includes('未明的歲數不要推定'),card.id);
      if(historical) assert.doesNotMatch(prompt,/年齡：13|墮姬，13歲/);
    } else {
      assert(!prompt.includes('未明的歲數不要推定'),card.id);
    }
  }
  assert.equal(JSON.stringify(character),before,card.id);
  const edited=patch=>ctx.ywFanPrompt({...character,data:{...character.data,...patch}});
  for(const key of ['persona','background','district','activeVersion']){
    const changed=edited({[key]:'自訂'});
    assert(!changed.direction && !changed.ageContext,card.id);
    if(edition) {
      const custom={...opts,character:{...character,data:{...character.data,[key]:'自訂'}}};
      for(const prompt of [ctx.Zl(custom),ctx.OpA(custom)]) assert(!prompt.includes('遊戲本篇〔'),card.id);
    }
  }
  assert(!edited({age:'自訂歲數'}).ageContext,card.id);
  assert(!edited({birthday:'自訂生日'}).ageContext,card.id);
  assert.equal(settings.data.age,d.age,card.id);
  assert.equal(settings.data.schoolLock,d.schoolLock,card.id);
  if(!d.age || historical) {
    const custom={...opts,character:{...character,data:{...character.data,age:'自訂歲數'}}};
    for(const prompt of [ctx.Zl(custom),ctx.OpA(custom)]) {
      assert(prompt.includes('年齡：自訂歲數'),card.id);
      assert(!prompt.includes('未明的歲數不要推定'),card.id);
    }
  }
  assert(!ctx.ywFanPrompt({...character,kind:'custom'}).direction);
  assert.deepEqual(edited({neverDo:['自己的界線']}).data.neverDo,['自己的界線']);
}
assert(seen.size>0);
assert(games.size>=19 && versions.size>=6);
assert.deepEqual(checkedGames,new Set(games.keys()));
console.log(checkedGames.size+' 名遊戲角色、'+versions.size+' 個版別的三種聊天及自訂設定通過');
assert(annotated>0);
assert.equal(unknown,0,'每張二創卡均須有歲數或時期說明');
console.log(annotated+' 張年齡或時期說明、'+unknown+' 張歲數待核對及墮姬人類時期通過三種聊天檢查');
console.log(seen.size+' 張二創卡的試聊、私聊、群聊、版本與自訂設定檢查通過');
