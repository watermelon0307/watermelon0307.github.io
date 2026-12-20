// Explicit local imports. The ensemble receives only a reviewed sequence
// of score IDs. No album cursor, script text or file title crosses into it.
import {trackNames} from '../air/music.mjs';
import {listPrograms,readProgram,musicCopy,saveCopy} from '../air/program-file.mjs';

function ensure(current){
  if(!current())throw Error('changed_account');
}
const canonical=Object.keys(trackNames);
const same=(a,b)=>a.length===b.length&&a.every((item,i)=>item===b[i]);
export function combineMusic(first,added){
  if(!Array.isArray(first)||!Array.isArray(added)||!added.length||
    first.length>canonical.length||added.length>12||
    ![...first,...added].every(k=>canonical.includes(k)))throw Error('invalid_program');
  return [...new Set([...first,...added])];
}
export async function collectMusic(AN,current,row){
  ensure(current);
  if(!row){
    const result=await AN.api('/api/an/fm/album');
    ensure(current);
    if(result?.v!==1||!Array.isArray(result.likes)||!result.likes.every(k=>canonical.includes(k))||
       result.likes.length!==new Set(result.likes).size)throw Error('invalid_album');
    const keys=canonical.filter(k=>result.likes.includes(k));
    if(!keys.length)throw Error('empty_album');
    return {keys,repeated:0,onlyText:0};
  }
  const doc=await readProgram(AN.W,row);
  ensure(current);
  const ids=doc.parts.map(p=>p.score).filter(Boolean);
  if(!ids.length)throw Error('no_music');
  const keys=combineMusic([],ids);
  return {keys,repeated:ids.length-keys.length,onlyText:doc.parts.length-ids.length};
}
export async function acceptMusic(AN,current,preview,row,prior){
  const latest=await collectMusic(AN,current,row);
  ensure(current);
  if(!same(preview.keys,latest.keys)||preview.onlyText!==latest.onlyText||preview.repeated!==latest.repeated)
    throw Error(row?'file_changed':'album_changed');
  return combineMusic(prior,latest.keys);
}

const messages={
  changed_account:'身分已變更，請重開電台。',
  empty_album:'「晴雨之間」還沒有收藏。可以先在這裡自己選曲。',
  invalid_album:'無法辨識收藏，原紀錄已保留。',
  album_changed:'收藏已經變動，請回到選曲重新讀取。',
  file_changed:'這份檔案已有變動，請回到檔案清單重新選取。',
  missing_file:'這份檔案已移除，請重新選取。',
  invalid_program:'請使用餘溫的 .fm.json 節目或歌單。',
  no_music:'這份檔案只有文字，沒有原創配樂。',
  name_conflict:'已有同名檔案。原檔會保留，請換一個檔名。',
  out_of_space:'虛擬檔案空間不足，原有選曲已保留。',
  PLAYLIST_NAME:'請用 1 至 48 字命名，不含斜線或換行。'
};

export function library({AN,body,status,actions,button,alive,lock,stop,top,error,pick,selected,titles}){
  let list,source,preview,copy;
  const current=()=>alive()&&AN.W?.isCurrentProfile?.()!==false;
  async function work(label,fn){
    stop();error('');lock(true);status.textContent=label;
    try{
      ensure(current);
      await fn();
    }catch(e){
      if(!alive())return;
      status.textContent='選曲未變動';
      error(Object.hasOwn(messages,e?.message)?messages[e.message]:'無法核對檔案或收藏。請檢查目前身分，再試一次。');
    }finally{if(alive())lock(false);}
  }
  function files(cursor=0){
    work('讀取檔案中…',async()=>{
      list=await listPrograms(AN.W,cursor);
      ensure(current);
      status.textContent='虛擬檔案';
      body.innerHTML='<p>選擇一份節目或歌單</p><small>只取原創曲序，略過字幕。不會改動原檔、收藏或電台草稿。</small>'+
        '<div class="fm-e-files">'+list.items.map((item,i)=>button('read',item.title+' · 第 '+item.rev+' 版','data-row="'+i+'"')).join('')+'</div>'+
        (list.items.length?'':'<p>這一頁沒有可讀的 .fm.json 檔案。</p>')+
        actions(button('return','回到選曲')+(list.cursor?button('prev','上一頁'):'')+(list.next===null?'':button('next','下一頁')));
      top();
    });
  }
  function compare(row){
    work('讀取曲目中…',async()=>{
      const got=await collectMusic(AN,current,row);
      ensure(current);
      preview=got;source=row;
      const {keys,repeated,onlyText}=preview;
      const merge=combineMusic(selected,keys);
      const longer=merge.length>selected.length;
      status.textContent=row?'核對節目配樂':'核對收藏';
      body.innerHTML='<p>'+AN.esc(row?row.title:'《晴雨之間》我的收藏')+'</p>'+
        '<p data-incoming>'+AN.esc(titles(keys))+'</p>'+
        '<small>'+(row?'不帶入稿件。略過 '+onlyText+' 個純文字段落和 '+repeated+' 首重複曲目。':'沿用專輯曲序。')+
        '確認後只改變本場選曲。</small>'+
        (selected.length?'<fieldset><legend>接在後面的結果</legend><div data-merged>'+AN.esc(titles(merge))+
          '</div><small>'+(longer?'會多 '+(merge.length-selected.length)+' 首，已選曲目不重複。':'這幾首都選過了。')+'</small></fieldset>':'')+
        actions(button('return','回到選曲')+(row?button('files','重選檔案'):button('likes','重讀收藏'))+
          (selected.length&&longer?button('append','確認接在後面','class="is-main"'):'')+
          button('replace',selected.length?'以這份取代本場選曲':'確認帶入曲序',selected.length?'':'class="is-main"'));
      top();
    });
  }
  function apply(add){
    work('重新核對…',async()=>{
      const ids=await acceptMusic(AN,current,preview,source,add?selected:[]);
      ensure(current);
      selected.splice(0,selected.length,...ids);
      preview=null;source=null;list=null;
      pick();
      status.textContent='已帶入 '+selected.length+' 首';
    });
  }
  function save(){
    stop();error('');
    status.textContent='另存私人歌單';
    body.innerHTML='<p data-saving>'+AN.esc(titles(selected))+'</p>'+
      '<label>歌單名稱<input data-list-name maxlength="48" autocomplete="off" placeholder="輸入檔名"></label>'+
      '<small>建立新的 .fm.json 虛擬檔案，只含歌單名稱與曲序。角色、留言、字幕和短評不會存入。開啟雲端備份時，可能一併備份。</small>'+
      actions(button('return','取消')+button('write','確認另存','class="is-main"'));
    top();
  }
  function write(){
    const input=body.querySelector('[data-list-name]');
    if(!input)return;
    work('儲存中…',async()=>{
      const next=musicCopy(input.value,selected);
      if(!copy||copy.copy.text!==next.copy.text)copy=next;
      const result=await saveCopy(AN.W,copy.copy,copy.name);
      ensure(current);
      copy=null;
      pick();
      status.textContent='已另存私人歌單';
      AN.toast('已另存 '+result.title);
    });
  }
  return (op,b)=>{
    switch(op){
      case 'likes':compare(null);break;
      case 'files':files();break;
      case 'prev':files(Math.max(0,list.cursor-50));break;
      case 'next':if(list.next!=null)files(list.next);break;
      case 'read':if(list.items[b.dataset.row])compare(list.items[b.dataset.row]);break;
      case 'append':if(preview)apply(true);break;
      case 'replace':if(preview)apply(false);break;
      case 'save':if(selected.length)save();break;
      case 'write':write();break;
      case 'return':preview=source=list=null;pick();break;
    }
  };
}
