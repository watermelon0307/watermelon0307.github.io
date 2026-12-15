import {norm} from './commands.mjs';

export function library(roles,worlds,ja,ko,starter) {
  const names={},banks={};
  for(const lang of starter){
    names[lang.id]=lang.n;
    if(lang.id==='ja'||lang.id==='ko')continue;
    const words=lang.units.flatMap(u=>u.items).filter(t=>!t.lines&&t.w&&t.m);
    banks[lang.id]=words.map(({id,w,m},i)=>{
      const options=[...new Set(words.filter(t=>t.w!==w&&t.m!==m).map(t=>t.m))];
      const o=Array.from({length:3},(_,k)=>options[(i+k)%options.length]), a=(i*7+w.length)%4;
      o.splice(a,0,m);
      return {id,q:'「'+w+'」的意思是？',o,a,e:w+' · '+m};
    });
  }
  banks.ja=ja.q.filter(t=>['intro','N5'].includes(t.lv));
  banks.ko=ko.q.filter(t=>[0,1].includes(t.lv)&&t.c!=='special');
  for(const key of ['ja','ko'])banks[key]=banks[key].map(({id,q,ps,o,a,e})=>({id,q,ps,o,a,e}));
  return {roles,worlds,names,banks};
}

export function learn(p,name,arg,lib,seed){
  const {banks,names}=lib;
  p.study??={total:0,correct:0,mistakes:[]};
  const h=p.study, wrong=h.mistakes;
  if(name==='學習報告')return '語伴學院 · 答對 '+h.correct+' / '+h.total+' 題，還有 '+wrong.length+' 題可以複習。';
  if(name==='學習'){
    const codes=Object.keys(names), key=codes.find(k=>[k,norm(names[k]),norm(names[k].replace(/文$/,'語'))].includes(norm(arg)));
    if(!key)return '語伴學院 · 選擇語言\n'+codes.map(k=>'/學習 '+names[k]+' · '+banks[k].length+' 題').join('\n');
    const pool=banks[key];
    const picked=pool[seed%pool.length];
    h.current={key,id:picked.id};
  }else if(name==='錯題本'){
    if(!wrong.length)return '目前沒有錯題。輸入 /學習 選擇語言。';
    h.current=wrong[0];
  }
  const task=h.current, card=banks[task?.key]?.find(t=>t.id===task.id);
  if(!card)return '請先用 /學習 日文 等指令出題。';
  const letters='ABCDEFGH';
  if(name!=='答題')return [names[task.key],card.ps,card.q,...card.o.map((t,i)=>letters[i]+'  '+t),'/答題 A'].filter(Boolean).join('\n');
  const answer=arg.toUpperCase();
  const index=/^\d$/.test(answer)?Number(answer)-1:answer.length===1?letters.indexOf(answer):-1;
  if(index<0||index>=card.o.length)return '請輸入 /答題 和選項字母。';
  h.total++;
  h.mistakes=wrong.filter(x=>x.key!==task.key||x.id!==task.id);
  if(index===card.a)h.correct++;else h.mistakes.push(task);
  delete h.current;
  return (index===card.a?'答對了！':'已收進錯題本。')+'正解是 '+letters[card.a]+' · '+card.o[card.a]+'\n'+card.e+'\n/學習 '+names[task.key]+'　/錯題本';
}
