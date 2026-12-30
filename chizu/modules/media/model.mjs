// 工作室只處理這次勾選的來源。主畫面檢視中的那一份不一定要納入整理。
export const modes=['重點摘要','版本比較','時間軸與章節','會議紀錄','課堂筆記','研究報告','雙語翻譯','簡報大綱','程式解釋','根據來源回答'];
export const empty=()=>({
  rows:[],index:0,draft:'',includeDraft:true,mode:modes[0],question:'',title:'',
  result:'',tags:[],tasks:[],selected:[],previous:null,stale:false,generated:false,
  comparison:null,reverse:false,trim:false,references:[],interval:0,
  dirty:false,deck:{current:null},received:{}
});
export function sources(data){
  const files=data.rows.filter(f=>f.included!==false&&f.text.trim());
  if(data.includeDraft&&data.draft.trim())files.push({text:data.draft,name:'補充文字'});
  return data.mode==='版本比較'&&data.reverse&&files.length===2?[files[1],files[0]]:files;
}
export function append(data,rows){
  const fresh=rows.filter(row=>row?.text?.trim());
  if(!fresh.length)return {};
  return {title:data.title||fresh[0].name,index:data.rows.length,rows:[...data.rows,...fresh]};
}
export function pairDraft(data,docs){
  const rows=data.rows.map(row=>({...row,included:false}));
  const slots=[];
  for(const file of docs){
    let i=rows.findIndex(row=>!row.included&&row.name===file.name&&row.text===file.text);
    if(i===-1)i=rows.push({...file})-1;
    rows[i].included=true;
    slots.push(i);
  }
  return {rows,index:slots[0],title:data.title||docs[0].name,mode:'版本比較',reverse:slots[0]>slots[1],
    includeDraft:!data.draft.trim(),trim:false};
}
export function remove(data,index){
  const rows=data.rows.filter((_,i)=>i!==index);
  const next=index<data.index?data.index-1:Math.min(data.index,rows.length-1);
  return {rows,index:Math.max(0,next)};
}
export function previous({result,tags,tasks,selected,generated,stale,comparison,references}){
  return result.trim()?{result,tags,tasks,selected,generated,stale,comparison,references}:null;
}
export function revise(before,patch){
  const next={...before,...patch};
  if('dirty' in patch)return next;
  const changed=['rows','draft','includeDraft','question','mode','reverse','trim','interval'].some(k=>k in patch&&patch[k]!==before[k]);
  if(changed){
    // 保留手動校對的結果，避免舊來源中的建議被誤存到另一份文件。
    next.stale=!!next.result.trim()&&(before.stale||before.generated);
    next.previous=null;
    next.comparison=null;next.references=[];
    next.tasks=[];next.selected=[];next.tags=[];
    if(!next.result.trim())next.deck={current:null};
  }
  if('result' in patch&&!next.result.trim()){
    next.generated=false;next.stale=false;next.tasks=[];next.selected=[];next.tags=[];
    next.comparison=null;next.references=[];
  }
  if(changed||['title','result','tags','selected'].some(k=>k in patch)){
    next.dirty=!!(next.rows.length||next.draft||next.title||next.result||next.question);
  }
  return next;
}
