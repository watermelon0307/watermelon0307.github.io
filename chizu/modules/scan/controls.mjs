import {html,Fragment} from '../../core/lib.mjs';
import {Btn,Field,Input,Area,Select} from '../../core/ui.mjs';
import {PrintChoice} from '../../connect/print-choice.mjs';
import {looksPaid} from '../../connect/photo-text.mjs';
import {isOn,quicks} from '../../core/registry.mjs';
import {options,permission,provider,destination} from './recognize.mjs';
import {labelOf,selected,sheetText,listSource,shortList,MAX_TEXT,VISION_LIMIT} from './model.mjs';

function Receipt({room,page,busy,run}){
  if(page.recorded)return html`<small role="status">${page.recorded}</small>`;
  if(!page.checked||!looksPaid(page.text)||!isOn('ledger'))return null;
  const receipt=quicks.get('ledger')?.review;
  if(!receipt)return null;
  async function review(live,signal){
    const before=room.data.peek();
    const active=()=>live()&&room.data.peek()===before&&isOn('ledger');
    if(!active()||before.current!==page.id||!before.pages.includes(page))return;
    const result=await receipt.open(page.text.trim(),{
      owner:room.owner,signal,active,receipt:{localOCR:!!page.localOCR}
    });
    if(!active()||!result)return;
    const recorded=result==='pending'?'已存到待確認':'已記帳';
    room.update({pages:before.pages.map(p=>p===page?{...p,recorded}:p)});
  }
  return html`<div class="im-line">
    <${Btn} disabled=${busy} icon="wallet" onClick=${()=>run('核對收據',review)}>核對這張收據</${Btn}>
    <small>只核對本頁文字，不附照片。</small>
  </div>`;
}

export function Words({room,page,run,busy,pane,standalone}){
  const data=room.data.value,{pages,question,answer,task}=data;
  const count=selected(pages).length,valid=count>0&&count<=VISION_LIMIT;
  const disabled=busy||!count,permit=permission(),p=provider();
  const read=async(active,signal,progress)=>{
    const {readLocal}=await import('./recognize.mjs');
    return readLocal(room,active,progress);
  };
  const see=async(active,signal,progress)=>{
    const {see}=await import('./recognize.mjs');
    return see(room,active,signal,progress);
  };
  return html`<section class="im-card" aria-label="讀字與辨識">
    <div class="im-title"><b>逐頁文字</b><small>${labelOf(page,pages)}${!page.checked&&html`<span> · <span>未勾選</span></span>`}</small></div>
    <${Area} rows=${4} maxLength=${MAX_TEXT} aria-label="逐頁文字" value=${page.text} disabled=${busy}
      placeholder="輸入這張圖的內容，或讀取畫面上的字。"
      onInput=${text=>room.update({pages:pages.map(p=>p===page?{...p,text,localOCR:false}:p),dirty:true})}/>
    ${standalone&&html`<${Receipt} room=${room} page=${page} busy=${busy} run=${run}/>`}
    <${PrintChoice} disabled=${busy} unsupported=${html`<small>這個瀏覽器目前無法在裝置讀字，可直接輸入或貼上文字。</small>`}>
      <${Btn} icon="scan" disabled=${disabled} onClick=${()=>run('準備裝置讀字',read)}>裝置讀字 · ${count} 張</${Btn}>
    </${PrintChoice}>
    <div class="im-sep"></div>
    <div class="im-title"><b>AI 看圖</b><small>${count} / ${VISION_LIMIT}</small></div>
    ${!permit||!p?html`<small>${!permit?'知識類的 AI 讀取權限已關閉。':'請先在模型中心設定可看圖的模型。'}</small>
      ${standalone&&html`<div class="im-line">
        ${!permit&&isOn('settings')&&html`<${Btn} size="s" disabled=${busy} onClick=${()=>pane.go('#/settings/safe')}>權限與金鑰</${Btn}>`}
        ${!p&&isOn('agents')&&html`<${Btn} size="s" disabled=${busy} onClick=${()=>pane.go('#/agents/models')}>模型中心</${Btn}>`}
      </div>`}`:html`
      <${Select} value=${task} options=${options} onChange=${v=>room.update({task:v})} disabled=${busy} label="辨識方式"/>
      <${Area} value=${question} onInput=${v=>room.update({question:v})} rows=${2} maxLength=${2000}
        disabled=${busy} aria-label="看圖提問" placeholder=${task==='question'?'想知道畫面裡的什麼？':'補充要求（選填）'}/>
      <small>${destination(p)} · <span>${count>VISION_LIMIT?'請減少到六張以內。':'先看預覽，確認後才送出。'}</span></small>
      <${Btn} icon="sparkle" disabled=${busy||!valid||task==='question'&&!question.trim()} onClick=${()=>run('準備預覽',see)}>預覽辨識內容</${Btn}>`}
    ${answer&&html`<${Field} label="辨識結果">
      <${Area} rows=${7} aria-label="辨識結果" disabled=${busy} value=${answer}
        onInput=${text=>room.update({answer:text,dirty:true})}/>
    </${Field}>`}
  </section>`;
}

function ListReview({room,busy,reviewList}){
  const {pages,answer,review}=room.data.value;
  const texts=listSource(pages,answer,'pages'),result=listSource(pages,answer,'answer');
  if(!texts&&!result)return null;
  function action(part,label,text){
    if(!shortList(text))return;
    const state=review[part];
    return html`<div class="im-line">
      ${texts&&result&&html`<small>${label}</small>`}
      <${Btn} size="s" disabled=${busy} icon="list-checks" onClick=${()=>reviewList(part)}>
        ${state?.done?'重新整理清單':state?'繼續整理':'分行整理'}</${Btn}>
    </div>`;
  }
  return html`<section class="im-card im-review" aria-label="核對清單">
    <div class="im-title"><b>待辦、日程與收支</b></div>
    ${action('pages','逐頁文字',texts)}
    ${action('answer','辨識結果',result)}
    <small>${texts&&!shortList(texts)||result&&!shortList(result)
      ?'一次可整理 32 行、2,000 字。請減少勾選或分段整理。'
      :'只整理文字，核對後才會儲存。'}</small>
  </section>`;
}

export function Export({room,busy,goal,deliver,reviewList}){
  const {pages,title,answer}=room.data.value;
  const rows=selected(pages),n=rows.length;
  const text=sheetText(pages,answer);
  const locked=busy||!n,off=locked||!text;
  const actions=[
    ['pdf','file-pdf','存成 PDF'],['pictures','download',n===1?'下載圖片':'下載圖片包']
  ];
  return html`<${Fragment}>${!goal&&html`<${ListReview} room=${room} busy=${busy} reviewList=${reviewList}/>`}
  <section class="im-card" aria-label="輸出">
    <div class="im-title"><b>${goal==='text'?'整理文字':'輸出'}</b><small>已選 ${n} 張</small></div>
    <${Input} value=${title} maxLength=${96} placeholder="影像筆記標題" aria-label="影像筆記標題" disabled=${busy}
      onInput=${title=>room.update({title})}/>
    ${goal==='text'&&html`<${Btn} kind="primary" icon="check" disabled=${off} onClick=${()=>deliver('source',text)}>加入來源</${Btn}>`}
    <div class="im-line">
      ${actions.map(([key,icon,label])=>html`<${Btn} key=${key} icon=${icon} disabled=${locked} onClick=${()=>deliver(key)}>${label}</${Btn}>`)}
      ${!goal&&isOn('chat')&&html`<${Btn} icon="chat-circle" disabled=${locked||n>VISION_LIMIT}
        onClick=${()=>deliver('chat')}>帶圖去對話</${Btn}>`}
    </div>
    <small>圖片與 PDF 只包含勾選的畫面。${!goal&&html`<span> 對話草稿一次最多六張。</span>`}</small>
    <div class="im-line">
      ${!goal&&isOn('notes')&&html`<${Btn} icon="notebook" disabled=${off} onClick=${()=>deliver('note',text)}>存文字筆記</${Btn}>`}
      ${!goal&&isOn('media')&&html`<${Btn} icon="file-text" disabled=${off} onClick=${()=>deliver('media',text)}>去整理文字</${Btn}>`}
      <${Btn} icon="copy" disabled=${off} onClick=${()=>deliver('copy',text)}>複製文字</${Btn}>
      <${Btn} icon="download" disabled=${off} onClick=${()=>deliver('txt',text)}>下載文字</${Btn}>
    </div>
    <small>${text?'文字包括勾選頁面的內容與辨識結果。':'讀字或輸入內容後，就能匯出文字。'}</small>
  </section></${Fragment}>`;
}
