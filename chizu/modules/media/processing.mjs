import {html} from '../../core/lib.mjs';
import {confirm,toast} from '../../core/ui.mjs';
import {isOn} from '../../core/registry.mjs';
import {nowISO} from '../../core/time.mjs';
import {frames,consent} from '../chat/media.mjs';
import {scanImage,withSource} from '../../ai/scan.mjs';
import {pickProvider} from '../../ai/providers.mjs';

export const fail=e=>toast(e.message,{tone:'bad'});
export async function readSources(picked,active,signal){
  const list=[];
  const {videoType,imageType}=await import('../scan/image.mjs');
  for(let i=0;i<picked.length;i++){
    if(!active())break;
    const f=picked[i];
    try{
      const video=videoType(f);
      if(video||imageType(f)){
        await import('../scan/module.mjs');
        if(!active())break;
        if(isOn('scan')){
          const {review}=await import('../scan/view.mjs');
          const initial=[f];
          while(!video&&initial.length<24&&picked[i+1]&&imageType(picked[i+1]))initial.push(picked[++i]);
          if(active())list.push(await review({goal:'text',active,initial}));
        }else if(!video){
          const text=await scanImage('逐行轉錄印刷與手寫文字，保留順序。不清楚的地方標明無法辨識。',{file:f,json:false,active,signal});
          if(text)list.push({name:f.name,text});
        }else{
          const {images,note}=await frames(f,6,active),p=pickProvider('vision');
          if(!active())break;
          if(!p||p.vision===false)throw Error('請設定可看圖的模型，或另附字幕。');
          const text=await withSource({provider:p,active,signal},async({canSend,check,signal})=>{
            if(!await confirm({title:'辨識影片畫面？',text:f.name+' · 6 → '+p.name,ok:'傳送',signal}))return;
            const {complete,confirmBudget}=await import('../../ai/agent.mjs');
            check();
            return complete({use:'vision',provider:p,area:'know',images,signal,canSend,budgetCheck:confirmBudget,
              prompt:note.text+'。請逐張描述可見內容並整理時間軸，勿推測聲音與未見內容。'});
          });
          if(text&&active())list.push({name:f.name,text:note.text+'\n'+text});
        }
      }else{
        const {readFile}=await import('../chat/files.mjs');
        if(active())list.push(await readFile(f,(service,name)=>consent(service,name,signal),active,signal));
      }
    }catch(e){if(active())fail(e);}
  }
  return list;
}

// 檔名只出現在本機核對與引用清單。模型收到的來源名稱是順序編號。
function preview(p,mode,files,question,signal){
  let host='';
  try{host=new URL(p.base).host;}catch{/* 裝置或內建連線沒有網址 */}
  return confirm({title:'允許送出這些來源？',text:mode+' → '+[p.name,p.model,host].filter(Boolean).join(' · '),
    body:html`<div class="studio-confirm">
      <small>只送出以下文字和補充要求。原始檔案與檔名留在這裡。模型服務可能收費。</small>
      ${question&&html`<p translate="no">${question}</p>`}
      ${files.map((f,i)=>html`<details key=${i}>
        <summary><span translate="no">[${i+1}] ${f.name}</span> · <span>${f.text.length} 字</span></summary>
        <pre translate="no" data-private>${f.text}</pre>
      </details>`)}
    </div>`,ok:'傳送',signal});
}
async function ask(files,mode,question,active,signal){
  const p=pickProvider('write');
  if(!p)throw Error('請先在模型中心設定文字模型。');
  return withSource({use:'write',provider:p,signal,active},async({canSend,check,signal:stop})=>{
    const [{wrapData},{complete,confirmBudget}]=await Promise.all([import('../../ai/context.mjs'),import('../../ai/agent.mjs')]);
    check();
    const layout=mode==='簡報大綱'?'第一行用 # 寫總標題，每一頁用 ## 開頭標示標題，其後每個重點各寫一行。':
      mode==='版本比較'?'[1] 是原稿，[2] 是新稿。請依此方向列出新增、移除與修改。':'';
    const prompt=mode+'。'+layout+question+'\n僅根據以下資料，使用 [1]、[2] 等編號標明出處。不能確定的說明缺少哪些證據。\n'+
      files.map((f,i)=>wrapData('['+(i+1)+']',f.text)).join('\n');
    if(prompt.length>(p.context||(p.type==='warmth'?9000:60000)))throw Error('附件超出模型可讀範圍，請減少附件或分段送出。');
    if(!await preview(p,mode,files,question,stop))return;
    check();
    return complete({provider:p,prompt,area:'know',signal:stop,canSend,budgetCheck:confirmBudget});
  });
}
export async function generate(files,{mode,question,trim=false,interval=0},ai,active,signal){
  if(!files.length||!active())return;
  const localQuestion=!ai&&mode==='根據來源回答';
  if(mode==='版本比較'&&files.length!==2)throw Error('版本比較請勾選兩份來源。');
  if(files.reduce((n,f)=>n+f.text.length+1,-1)>500000)throw Error('文字超過 50 萬字，請先分段。');
  let output;
  const references=[];
  if(ai){
    output=await ask(files,mode,question,active,signal);
    if(output===undefined)return;
  }else if(localQuestion){
    if(!isOn('brain'))throw Error('請先開啟知識問答。');
    const {fileAnswer}=await import('../brain/library.mjs');
    if(!active())return;
    output=await fileAnswer(files,question,signal,references);
  }
  if(!active())return;
  const {runReport}=await import('./run-report.mjs');
  if(!active())return;
  const input=files.map(({name,text,stats})=>({name,text,stats}));
  const extra=await runReport(input,{mode,now:nowISO(),trim,interval,extrasOnly:ai||localQuestion},signal);
  if(!active())return;
  if(!ai&&!localQuestion)output=extra.text;
  if(typeof output!=='string'||!output.trim())throw Error('沒有收到整理結果，請確認來源再試。');
  return {
    tasks:extra.tasks,selected:[],tags:extra.tags,comparison:extra.comparison,
    references:localQuestion?references:extra.references,
    result:ai?output+'\n\n'+files.map((f,i)=>'['+(i+1)+'] '+f.name).join('\n'):output,
    generated:true,stale:false
  };
}
