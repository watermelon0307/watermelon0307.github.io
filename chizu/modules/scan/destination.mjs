import {me} from '../../core/account.mjs';
import {isOn} from '../../core/registry.mjs';
import {newId} from '../../core/id.mjs';
import {store} from '../../core/store.mjs';
import {confirm,toast} from '../../core/ui.mjs';
import {selected,labelOf,VISION_LIMIT} from './model.mjs';
import {sendText as send} from '../media/transfer.mjs';

export const sendText=(pane,text,title)=>send(pane,'scan',text,title);

export async function saveNote({text,title,pane},live){
  if(!text.trim()||!isOn('notes'))return;
  if(text.length>500000)throw Error('文字超過 50 萬字，請分批選取。');
  const [{makeNote},{newBlock}]=await Promise.all([import('../notes/data.mjs'),import('../../fmt/blocks.mjs')]);
  if(!live()||!isOn('notes'))return;
  // 掃描到的網址、標記和類似指令的內容都按純文字保存。
  const blocks=text.split(/\n{2,}/).map(content=>newBlock('paragraph',{content}));
  const saved=store.tx('儲存影像筆記',()=>makeNote({title:title.trim()||'影像筆記',blocks}));
  toast('已存成文字筆記',{undo:true,action:{label:'打開',run:()=>pane.go('#/notes/'+saved.id)}});
}
export async function draftPictures(room,pane,live){
  const before=room.data.peek(),pages=selected(before.pages);
  if(!isOn('chat'))throw Error('請先開啟芝芝對話。');
  if(pages.length<1||pages.length>VISION_LIMIT)throw Error('一次可帶入一到六張圖片。');
  const [{session,current},{compose,changeDraft,readable,timingDocument}]=await Promise.all([import('../chat/session.mjs'),import('../chat/drafts.mjs')]);
  if(!live()||!isOn('chat'))return;
  const s=session(),draft=compose(s).data,was=draft.peek();
  if(s.temporary)throw Error('臨時對話不儲存圖片，請先切回一般對話。');
  if(s.busy.peek())throw Error('請等目前的回答結束再加入圖片。');
  if(pages.length+was.imgs.length>VISION_LIMIT)throw Error('對話草稿已有 '+was.imgs.length+' 張圖片，合計最多六張。');
  const yes=await confirm({title:'加入目前的對話草稿？',text:'加入 '+pages.length+' 張已勾選的圖片'+(pages.some(p=>p.time!=null)?'與對應時間':'')+'。原本的草稿會保留，要按下送出才會交給芝芝。',ok:'加入草稿'});
  if(!live()||!yes)return;
  if(!isOn('chat')||s!==current.peek()||s.busy.peek()||s.temporary||was!==draft.peek()||room.data.peek()!==before||
    s.id&&!readable(store.peek(s.id)))throw Error('對話或來源已改變，請重新確認。');
  const added=pages.map(({blob})=>({id:newId('blob'),blob}));
  const imgs=[...was.imgs,...added];
  const time=timingDocument(added,pages.map(p=>p.time==null?'':labelOf(p,pages)));
  changeDraft(s,{imgs,...(time&&{docs:[...was.docs,time]})});
  if(draft.peek().imgs!==imgs)throw Error('無法更新對話，請稍後再試。');
  pane.go('#/chat');
}
