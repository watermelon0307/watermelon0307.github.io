// These are the same public, per-work settings that the Warmth catalogue displays.
// Select the exact heading inside the work. Never allow adjacent characters,
// later revelations or unreleased card fields to spill into a prompt.
export function readProfile(role,source){
  const blocks=source.replace(/\r/g,'').split(/^## /m).slice(1);
  const matches=blocks.filter(s=>s.startsWith(role.name+'\n'));
  if(matches.length!==1)return;
  const entry=matches[0].split('\n---\n')[0];
  const [intro,...sections]=entry.split(/^### /m);
  const part=name=>(sections.find(s=>s.split('\n')[0]===name)||'').slice(name.length).trim();
  const field=(name,lines=entry)=>lines.split('\n').find(s=>s.startsWith('**'+name+'**'))?.slice(name.length+4).trim()||'';
  const background=part('故事背景').slice(0,1500);
  // Later paragraphs include the things the character likes and dislikes.
  const persona=part('人格與內心').slice(0,640);
  if(!background||!persona)return;
  if(role.brief)return {background,persona,circle:[],terms:[],examples:[]};
  const voice=field('語言習慣').slice(0,220);
  const limits=field('防 OOC').slice(0,330);
  if(!voice||!limits)return;
  const circle=Array.from(part('人物關係').matchAll(/^- \*\*([^*\n]+)\*\*（(.+?)）　(.+)$/gm),m=>
    [m[1],m[2].slice(0,60),m[3].slice(0,160)]);
  const terms=Array.from(part('世界觀詞條').matchAll(/^- \*\*([^*\n]+)\*\*　(.+)$/gm),m=>
    [m[1],m[2].slice(0,150)]);
  const examples=[];
  for(const line of part('對話示例（二創）').split('**你**').slice(1)){
    const [question,answer]=line.split('**'+role.name+'**');
    if(question?.trim()&&answer?.trim())examples.push([question.trim().slice(0,120),answer.trim().slice(0,240)]);
  }
  const lines=intro.split('\n').map(s=>s.trim()).filter(Boolean);
  const index=lines.findIndex(s=>!s.startsWith('「')&&s.includes(' · '));
  const identity=lines[index]?.slice(0,250);
  const appearance=index<0?undefined:lines.slice(index+1).find(s=>!s.startsWith('**')&&!s.startsWith('!['))?.slice(0,200);
  const bio=(field('動畫人物資料',intro)||field('遊戲人物資料',intro))
    .split(' · ').filter(s=>/^(生日|身高|血型)/.test(s)).join(' · ').slice(0,110);
  const phrases=part('說話風格與示例（二創）').split('\n').find(s=>s.startsWith('「'))?.slice(0,180);
  return {identity,bio,appearance,background,persona,voice,phrases,limits,circle,terms,examples,
    motives:field('人物依據').slice(0,160),reaction:field('情境反應').slice(0,160),
    guard:field('防 OOC 提醒').slice(0,160),phrasing:field('開場白').slice(0,120)};
}

// The URL depends only on the deployed catalogue. Requests carry no QQ data.
// Cache public material briefly; a network or format failure leaves the bundled card intact.
const publishedBooks=new Map();
export async function currentProfile(lib,id,now=Date.now()){
  const fallback=lib?.profiles?.[id];
  if(!lib?.liveProfiles||!fallback)return fallback;
  const role=lib.roles.find(r=>r.id===id);
  if(!role||!/^[a-z0-9_-]+$/.test(role.book))return fallback;
  const cached=publishedBooks.get(role.book);
  if(cached?.until>now)return cached.cards[id]||fallback;
  try{
    const url='https://watermelon0307.github.io/docs/characters-'+role.book+'.md';
    const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(1800)});
    if(!r.ok||Number(r.headers.get('content-length'))>300000)throw Error('catalogue');
    const doc=await r.text();
    if(doc.length>200000||!doc.startsWith('# '+role.title+'｜'))throw Error('work');
    const cards={};
    for(const row of lib.roles.filter(r=>r.book===role.book)){
      const p=readProfile(row,doc);
      if(p)cards[row.id]=p;
    }
    if(!cards[id])throw Error('card');
    publishedBooks.set(role.book,{until:now+600000,cards});
    return cards[id];
  }catch{
    const cards=cached?.cards||{};
    publishedBooks.set(role.book,{until:now+60000,cards});
    return cards[id]||fallback;
  }
}
