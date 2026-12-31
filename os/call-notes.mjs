// Loaded only when the caller opens the memory drawer. The dialogue
// service has no access to this list or any unsaved text.
const esc=text=>String(text??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icon=(action,name,style="")=>'<button type="button" data-note="'+action+'" class="'+style+'">'+esc(name)+'</button>';
const stamp=t=>new Date(t).toLocaleDateString("zh-TW",{year:"numeric",month:"numeric",day:"numeric"});
const encode=encodeURIComponent;
export function openNotes(api,night) {
  const {id,charId}=api.state,controller=new AbortController(),signal=controller.signal;
  const active=()=>!signal.aborted&&window.YWIdn?.isCurrent?.()!==false&&
    api.state.id===id&&api.state.charId===charId&&!api.viewHidden&&!document.hidden;
  const data=()=>active()&&window.WarmthCallContext?.notes?.(id,charId);
  const node=document.createElement("dialog");
  node.className="wcp wcp-memos"+(night?" night":"");
  node.setAttribute("aria-labelledby","wcp-memos-title");
  node.innerHTML='<div class="wcp-grip"></div><div class="wcp-title"><div><h2 id="wcp-memos-title">通話記憶</h2><small>CALL NOTES</small></div>'+
    '<button type="button" data-note="close" aria-label="關閉筆記">×</button></div>'+
    '<div class="wcp-body"></div><div class="wcp-feedback" role="status" hidden></div>';
  const body=node.querySelector(".wcp-body"),footer=node.querySelector("[role=status]");
  const status=text=>{footer.textContent=text;footer.hidden=!text;};
  let model,channel,edit,action="",saving=false;
  function close() {
    if(signal.aborted)return;
    controller.abort();
    model=channel=edit=null;
    if(node.open)node.close();
    node.remove();body.replaceChildren();
  }
  function list(message) {
    model=data();
    if(!model)return close();
    status(message||"");
    channel=api.noteChannel?.();
    edit=null;action="";
    const title='<h3 class="wcp-heading">'+esc(model.name)+
      '<small>'+(model.auto?"已開啟自動記憶":"自動記憶已關閉")+'</small></h3>';
    if(!model.enabled){
      body.innerHTML=title+'<div class="wcp-block"><div class="wcp-stack">已尊重這段對話的記憶設定。<small>角色長期記憶關閉、靜默或記憶隔離時，通話筆記不會載入。</small></div></div>';
      return;
    }
    body.innerHTML=title+'<div class="cn-actions">'+icon("write","＋ 新增筆記","primary")+
      (model.recent?icon("last","整理我說的上一句"):"")+'</div>'+
      '<p class="wcp-note">筆記只加入這個角色的記憶。聊天中的通話逐字稿會另外保留。</p>'+
      (channel?'<p class="wcp-note">即時通話只帶入你指定的一則筆記，切換語言時仍可參考。</p>':"")+
      (model.rows.length?'<h3 class="wcp-heading">最近的筆記<small>'+model.rows.length+' 則</small></h3>':"")+
      model.rows.map((r,index)=>{
        const chosen=channel?.selected===r.id;
        return '<article class="wcp-block" data-row="'+index+'"><div class="wcp-stack">'+
          '<div class="wcp-line"><small>'+stamp(r.createdAt)+'</small><small>'+(chosen?"這通電話已帶入":r.state==="通話筆記"?"手動記下":"通話")+'</small></div>'+
          '<div class="cn-content" dir="auto">'+esc(r.content)+'</div><div class="cn-actions">'+
          (channel?icon(chosen?"unset":"choose",chosen?"停止帶入":"本次帶入"):"")+
          icon("edit","編輯")+icon("delete","刪除","danger")+'</div></div></article>';
      }).join("");
    body.scrollTop=0;
    if(message)node.querySelector("button")?.focus({preventScroll:true});
  }
  function open(actionName,item) {
    edit=item;action=actionName;status("");
    const confirm=action==="delete"||action==="choose";
    const title=action==="delete"?"永久刪除這則記憶？":action==="choose"?"帶入這通即時語音？":item?"編輯筆記":"新增筆記";
    const note=action==="delete"?"會一併刪除歷史版本。已送出的內容和通話逐字稿不受影響。":
      action==="choose"?"後續提問會將這則筆記傳給 OpenAI Realtime，直到停止帶入、編輯筆記或結束通話。":
      "確認後加入「"+model.name+"」的記憶，日後可在不同語言的對話中參考。";
    const label=action==="delete"?"永久刪除":action==="choose"?"同意帶入":"確認儲存";
    body.innerHTML='<h3 class="wcp-heading">'+title+'</h3><div class="wcp-block"><div class="wcp-stack">'+
      (confirm?'<div class="cn-content" dir="auto">'+esc(edit.content)+'</div>':
      '<textarea autocorrect="off" autocomplete="off" maxlength="500" spellcheck="false" dir="auto" aria-label="筆記內容" rows="5" placeholder="想讓這個角色記住什麼？"></textarea>')+
      '<small>'+esc(note)+'</small></div></div><div class="cn-actions">'+icon("cancel","取消")+
      icon("confirm",label,action==="delete"?"danger":"primary")+'</div>';
    body.scrollTop=0;
    const field=node.querySelector("textarea");
    if(field) {
      field.value=item?.content||(action==="last"?model.recent:"");
      field.focus();field.setSelectionRange(field.value.length,field.value.length);
    } else node.querySelector('[data-note="cancel"]').focus();
  }
  async function commit() {
    const fresh=data();
    if(!fresh?.enabled)return list("請重新核對記憶設定。");
    if(edit&&!fresh.rows.some(r=>r.id===edit.id&&r.content===edit.content&&r.state===edit.state&&r.createdAt===edit.createdAt))
      return status("這則記憶已變更，請先取消並核對內容。");
    if(action==="choose")return list(channel?.apply(edit)?"已帶入這通電話。":"連線已變更，尚未帶入。");
    const del=action==="delete",field=node.querySelector("textarea"),text=field?.value.trim();
    if(!del&&!text){field?.focus();return status("請填寫筆記。");}
    const url=edit?"/api/memories/"+encode(edit.id)+(del?"?hard=1&characterId="+encode(charId):""):
      "/api/calls/"+encode(id)+"/notes";
    const payload={callId:id,characterId:charId,content:text,original:edit?{content:edit.content,state:edit.state,scope:""}:undefined};
    status(del?"正在刪除…":"正在儲存…");
    saving=true;body.inert=true;
    try {
      const r=await fetch(url,{method:del?"DELETE":edit?"PUT":"POST",cache:"no-store",signal,
        ...del?{}:{headers:{"content-type":"application/json"},body:JSON.stringify(payload)}});
      if(!active())return close();
      const result=await r.json();
      if(!active())return close();
      if(!r.ok)return status(result.error||"尚未更新，請再試一次。");
      if(edit&&channel?.selected===edit.id)channel.apply(null);
      list(del?"已刪除通話記憶。":"已儲存筆記。");
    } catch {
      if(active())status("尚未完成，請檢查本機儲存空間。");
    } finally {saving=false;body.inert=false;}
  }
  const back=()=>{if(!saving)action?list():close();};
  node.onclick=e=>{
    const b=e.target.closest("button");
    if(!b||saving)return;
    if(!active())return close();
    const a=b.dataset.note;
    if(a==="close")return back();
    if(a==="cancel")return list();
    if(a==="confirm")return void commit();
    if(a==="unset"){channel?.apply(null);return list("已停止帶入。");}
    if(a==="write"||a==="last")return open(a);
    const item=model?.rows?.[b.closest("[data-row]")?.dataset.row];
    if(item)open(a,item);
  };
  node.oncancel=e=>{e.preventDefault();back();};
  node.onclose=close;
  for(const name of ["yw:owner-leaving","yw:call-end","visibilitychange","yw:call-visibility"])
    document.addEventListener(name,()=>{if(name==="yw:owner-leaving"||name==="yw:call-end"||!active())close();},{signal});
  window.addEventListener("pagehide",close,{signal});
  document.body.append(node);
  try{list();if(!signal.aborted)node.showModal();}catch(e){close();throw e;}
  return close;
}
