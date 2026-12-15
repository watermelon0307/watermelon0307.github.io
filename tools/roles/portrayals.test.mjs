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
const seen=new Set();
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
  for(const prompt of [ctx.trialSys(c),ctx.Zl(opts),ctx.OpA(opts)]){
    for(const line of [basis,reaction,guard,d.district,d.speech.notes,...d.neverDo]){
      assert(prompt.includes(line),card.id+' 缺少 '+line);
    }
    assert.equal(prompt.split(reaction).length,2,card.id);
  }
  assert.equal(JSON.stringify(character),before,card.id);
  const edited=patch=>ctx.ywFanPrompt({...character,data:{...character.data,...patch}});
  for(const key of ['persona','background','district','activeVersion'])assert(!edited({[key]:'自訂'}).direction,card.id);
  assert(!ctx.ywFanPrompt({...character,kind:'custom'}).direction);
  assert.deepEqual(edited({neverDo:['自己的界線']}).data.neverDo,['自己的界線']);
}
assert(seen.size>0);
console.log(seen.size+' 張二創卡的試聊、私聊、群聊、版本與自訂設定檢查通過');
