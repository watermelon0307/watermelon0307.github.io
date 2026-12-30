// 工作室只處理這次勾選的來源。主畫面檢視中的那一份不一定要納入整理。
export const modes=['重點摘要','版本比較','會議紀錄','課堂筆記','研究報告','雙語翻譯','簡報大綱','程式解釋','根據來源回答'];
export const empty=()=>({
  rows:[],index:0,draft:'',includeDraft:true,mode:modes[0],question:'',title:'',
  result:'',tags:[],tasks:[],selected:[],previous:null,stale:false,generated:false,
  dirty:false,deck:{current:null},received:{}
});
export function sources(data){
  const files=data.rows.filter(f=>f.included!==false&&f.text.trim());
  if(data.includeDraft&&data.draft.trim())files.push({text:data.draft,name:'補充文字'});
  return files;
}
export function append(data,rows){
  const fresh=rows.filter(row=>row?.text?.trim());
  if(!fresh.length)return {};
  return {title:data.title||fresh[0].name,index:data.rows.length,rows:[...data.rows,...fresh]};
}
export function remove(data,index){
  const rows=data.rows.filter((_,i)=>i!==index);
  const next=index<data.index?data.index-1:Math.min(data.index,rows.length-1);
  return {rows,index:Math.max(0,next)};
}
export function previous({result,tags,tasks,selected,generated,stale}){
  return result.trim()?{result,tags,tasks,selected,generated,stale}:null;
}
export function revise(before,patch){
  const next={...before,...patch};
  if('dirty' in patch)return next;
  const changed=['rows','draft','includeDraft','question','mode'].some(k=>k in patch&&patch[k]!==before[k]);
  if(changed){
    // 保留手動校對的結果，避免舊來源中的建議被誤存到另一份文件。
    next.stale=!!next.result.trim()&&(before.stale||before.generated);
    next.previous=null;
    next.tasks=[];next.selected=[];next.tags=[];
    if(!next.result.trim())next.deck={current:null};
  }
  if('result' in patch&&!next.result.trim()){
    next.generated=false;next.stale=false;next.tasks=[];next.selected=[];next.tags=[];
  }
  if(changed||['title','result','tags','selected'].some(k=>k in patch)){
    next.dirty=!!(next.rows.length||next.draft||next.title||next.result||next.question);
  }
  return next;
}
