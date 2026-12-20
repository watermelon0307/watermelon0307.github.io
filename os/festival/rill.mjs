// ANGEL Live. Stable catalog ordinals are the wire format for v1.
// Never splice in a caption, name, model output or a user-supplied media URL.
export const requests=[
  '能不能飛高一點？','來一段轉圈吧！','想聽一場小雨。','可以看看星星嗎？',
  '想去海底旅行。','可以來點安靜的嗎？','能替大家打個拍子嗎？','下一站是哪裡？'
];
export const lines=[
  '這裡是潮汐信箱，我是漣漣。今晚的信，從哪片海來？',
  '聽，海風把第一個音符送到了。',
  '兩幕之間有一小片海。跟我游一圈吧。',
  '先讓故事在這裡停靠，接著聽聽浪聲。',
  '岔路到了。把你想走的方向投給舞台吧。',
  '這一頁翻過去，風也會換個方向。',
  '謝謝今晚來信的各位。末班潮水，要出發了。',
  '燈要暗了。我們把最後一個音符留在海上。',
  '抱緊你的帽子，我們往雲尖去！','向上，再向上。看見月亮的背面了嗎？',
  '這一圈，從尾巴尖開始！','一、二、三，跟著潮水轉一圈。',
  '雨滴在小鼓上跳舞，聽見了嗎？','借一把雲做傘。雨點就是伴奏。',
  '我把海水舀起來，裡面有一整個星座。','數到第三顆星時，請抬頭。',
  '下潛！珊瑚把路燈都點亮了。','深海的窗裡，藏了多少藍色的小房間？',
  '我們輕一點，讓浪花先說。','把聲音放輕，聽聽水面的回音。',
  '左邊一下，右邊一下，輪到大家了！','尾巴當指揮棒。跟著這三拍出發。',
  '下一站還在霧裡，先跟著亮光走。','我的地圖只畫到這裡，下一站交給故事。'
];
export const moves=['乘風','翻身','潛游','搖擺'];
export const skies=['星灣','晴潮','雨港'];
export const scores=['玻璃琴','浪花鼓','夜航曲'];
export const seconds=9;
export const question=line=>line<8?-1:Math.floor((line-8)/2);
export const sample=()=>({line:0,move:0,sky:0,score:0,ai:false});
const number=(x,n)=>Number.isSafeInteger(x)&&x>=0&&x<n;
const options={line:lines,move:moves,sky:skies,score:scores};
export const validPlan=p=>!!p&&Object.entries(options).every(([k,o])=>number(p[k],o.length));
export const validSignal=p=>validPlan(p)&&typeof p.ai==='boolean'&&typeof p.at==='string'&&Number.isFinite(Date.parse(p.at));
export const validRequests=a=>Array.isArray(a)&&a.length===8&&a.every(x=>number(x,Number.MAX_SAFE_INTEGER));
export function validAir(f) {
  return (f.signals==null||Array.isArray(f.signals)&&f.signals.length>0&&f.signals.length<=4&&f.signals.every(validSignal))&&
    (f.requested==null||number(f.requested,8))&&(f.counts?.requests==null||validRequests(f.counts.requests));
}
export function selectable(counts) {
  const out=[0,1,2,3,4,5,6,7];
  counts?.forEach((amount,i)=>{if(amount>0&&i<8)out.push(8+i*2,9+i*2);});
  return out;
}
// Pair the answers with the corresponding performance. Manual direction
// remains possible, e.g. the same movement at a different time of day.
export function arrange(plan,line){
  const p={...plan,line,ai:false};
  switch(question(line)){
    case 0:p.move=0;p.sky=1;break;
    case 1:p.move=1;break;
    case 2:p.sky=2;p.score=1;break;
    case 3:p.sky=0;break;
    case 4:p.move=2;break;
    case 5:p.score=2;break;
    case 6:p.move=3;p.score=1;break;
    case 7:p.move=0;break;
  }
  return p;
}
export function packet(show,tab,pid,plan){
  const base={p_show:show.id,p_rev:show.rev,p_tab:tab,p_pid:pid,p_confirm:true};
  if(Number.isInteger(plan)&&plan>=-1&&plan<requests.length)
    return {...base,p_op:'request',p_line:plan,p_move:0,p_sky:0,p_score:0,p_ai:false};
  if(!validPlan(plan)||typeof plan.ai!=='boolean')throw Error('STALE');
  return {...base,p_op:'cast',p_line:plan.line,p_move:plan.move,p_sky:plan.sky,p_score:plan.score,p_ai:plan.ai};
}

const guard=(ok,code='STALE')=>{if(!ok)throw Error(code);};
const approved=['mode','provider','model','char','bound','honoured'];
export async function identify(W,signal){
  const {route}=await W.api('/api/ai/design',{signal});
  guard(['own','official'].includes(route?.mode)&&route.provider&&route.model,'rill_model');
  return Object.fromEntries(approved.filter(k=>Object.hasOwn(route,k)).map(k=>[k,route[k]]));
}
// Compile a valid shortlist locally. A small model only needs to select
// one letter, and cannot compose an unreviewed line or read an unseen cut.
export function program(show){
  const f=show.frames.at(-1),counts=show.totals?.requests;
  guard(show.work.mine&&show.phase==='live'&&show.enrolled&&f&&validRequests(counts));
  const candidates=counts.some(Boolean)?selectable(counts).slice(8):
    f.exit==='choose'?[2,3,4,5]:f.exit==='end'?[3,5,6,7]:f.pos===1?[0,1,2,3]:[1,2,3,5];
  const menu={};
  for(const id of candidates)for(let i=0;i<(candidates.length<=6?2:1);i++){
    const preset={move:(id+i)%4,score:(id+2*i)%3,sky:(id+i)%3};
    const p=arrange(preset,id);
    if(!Object.values(menu).some(o=>o.line===id&&p.move===o.move&&p.score===o.score&&p.sky===o.sky))
      menu[String.fromCharCode(65+Object.keys(menu).length)]={...p,ai:true};
  }
  return menu;
}
// Rebuild from primitive enums/counts. Exclude freeform fields, the whole
// script, performer identity, private contacts and any unseen choices.
export function forModel(show){
  const menu=program(show),f=show.frames.at(-1);
  const pick=(s,choices)=>{guard(choices.includes(s));return s;};
  const data={
    location:pick(f.set,['twilight','library','coast','sky','station','plain']),
    mood:pick(f.feeling,['neutral','happy','angry','sad','surprised','shy','relaxed','think']),
    cue:pick(f.exit,['next','choose','line','end']),
    requests:requests.map((r,i)=>[r,show.totals.requests[i]]).filter(x=>x[1]),
    options:Object.fromEntries(Object.entries(menu).map(([key,p])=>[key,
      [lines[p.line],moves[p.move],skies[p.sky],scores[p.score]].join('／')]))
  };
  return {
    system:'你為全年齡節目的飛行魟魚漣漣選擇一段串場。優先回應最多觀眾的點播，再配合場景和心情選擇台詞、動作與配樂。只從 options 中挑一項。只輸出所選的大寫英文字母，不加標點、說明或其他文字。不要呼叫工具。',
    prompt:JSON.stringify(data)
  };
}
export function interpret(text,menu){
  const key=typeof text==='string'?text.trim():'';
  guard(/^[A-P]$/.test(key)&&Object.hasOwn(menu,key),'rill_empty');
  return menu[key];
}
export async function direct(W,show,expectedRoute,signal,current){
  const valid=()=>guard(!signal.aborted&&current());
  valid();
  const result=await W.api('/api/ai/design',{signal,body:{
    ...forModel(show),expectedRoute,distinctRoutes:true,fast:true,maxTokens:200,timeoutMs:48000
  }});
  valid();
  guard(result&&!result.truncated&&approved.every(k=>result.route?.[k]===expectedRoute[k]),'rill_empty');
  return interpret(result.text,program(show));
}
