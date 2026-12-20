// AI can narrate or offer a hint, never decide a move. The only inputs are
// immutable game text and the consent-checked public board for this revision.
import {privateModel} from '../shared/private-model.mjs';
import {languages,dossier,clock} from './casefiles.mjs';

const instructions=Object.freeze({
  recap:'Give a concise recap with one unanswered question. Keep observations separate from theories.',
  hint:'Offer one indirect hint or a question that would distinguish possibilities. Do not solve the puzzle.',
  scene:'Read this as a short in-world radio introduction. End by inviting the team to investigate. Invent no facts.'
});
const language=['Traditional Chinese','Simplified Chinese','Japanese','Korean','English'];
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const number=(n,limit)=>Number.isInteger(n)&&n>=0&&n<limit;
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
function need(ok,code='case_consent'){
  if(!ok)throw Object.assign(Error(code),{code,status:409});
}
const sequence=(xs,max)=>Array.isArray(xs)&&xs.length<=max&&xs.every(
  (x,i)=>number(x?.id,max)&&(!i||xs[i-1].id<x.id)
);
function prepare(board,{lang,style}) {
  need(exact(board,['phase','story','evidence','interviews']));
  const {story,phase,evidence,interviews}=board;
  need(number(story,3)&&['search','radio'].includes(phase)&&
    sequence(evidence,6)&&sequence(interviews,12)&&(phase==='radio'||!interviews.length));
  const item=dossier(story,lang),marks=new Set(),times=new Set();
  const shared=evidence.map(e=>{
    need(exact(e,['id','stamp','mark'])&&number(e.stamp,6)&&number(e.mark,10));
    need(!marks.has(e.mark)&&!times.has(e.stamp));
    marks.add(e.mark);times.add(e.stamp);
    return [item.objects[e.id],clock(story,e.stamp),e.mark];
  });
  const heard=interviews.map(q=>{
    need(exact(q,['id','reply'])&&number(q.reply,3));
    return [item.questions[q.id],item.answers[q.reply]];
  });
  const context={case:item.title,premise:item.brief,stage:phase,shared};
  if(phase==='search')context.order=item.hint;
  else Object.assign(context,{sites:item.sites,theories:item.reasons,heard});
  const system='You are the radio guide of a fictional, family-friendly mystery. Reply in '+
    language[languages.indexOf(lang)]+'. Use only the public observations given. No personal data, links or tools. '+
    'Never provide a code, correct location, culprit, ballot or solution. At most four short sentences. '+instructions[style];
  return {system,prompt:JSON.stringify(context)};
}

export function open(host) {
  const model=privateModel(host,{
    scope:'casebook/1',
    async pick(source,signal){
      const check=()=>need(host.account()===source.user,'profile_changed');
      check();
      const data=await host.board({game:source.game,rev:source.rev,user:source.user},signal);
      check();
      return {input:prepare(data,source)};
    },
    preview:({input})=>({...input}),
    answer:(_,text)=>({text})
  });
  function request(b,signal){
    need(host.current()===true,'profile_changed');
    if(b?.op==='discard')return model.discard(b.ticket);
    if(b?.op==='ask')return model.ask(b,signal);
    need(exact(b,['op','game','rev','user','style','lang'])&&b.op==='review'&&
      typeof b.user==='string'&&uuid.test(b.user)&&typeof b.game==='string'&&uuid.test(b.game)&&
      number(b.rev,1000000)&&b.rev>0&&languages.includes(b.lang)&&
      typeof b.style==='string'&&Object.hasOwn(instructions,b.style),'case_input');
    const {game,rev,user,style,lang}=b;
    return model.review({game,rev,user,style,lang},signal);
  }
  return Object.freeze({request});
}
