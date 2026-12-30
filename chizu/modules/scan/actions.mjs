import {confirm,copyText,download} from '../../core/ui.mjs';
import {newId} from '../../core/id.mjs';
import {photo,imageType,videoType,changeImage} from './image.mjs';
import {edit} from './editor.mjs';
import {selected,move,fits,LIMIT,listSource,shortList} from './model.mjs';
import {safeName} from '../voice/transcript.mjs';
import {seek} from '../chat/media.mjs';

export function operations({room,run,player,pane,done}){
  const read=()=>room.data.peek();
  const update=room.update;
  async function replace(next,live,patch={},cleared=false){
    const before=read();
    fits(next);
    const old=selected(before.pages),now=selected(next);
    const changes=old.length!==now.length||old.some((p,i)=>p.blob!==now[i].blob);
    // 一旦選取範圍不同，就不能悄悄帶入先前影像的辨識結果。
    if(before.answer&&changes&&!cleared&&!await confirm({
      title:'清除這組辨識結果？',text:'勾選的畫面或順序將改變，請先保存需要的結果。逐頁文字仍會保留。',ok:'繼續',cancel:'返回',danger:true
    }))return false;
    if(!live()||before!==read())return false;
    update({pages:next,...(changes&&{answer:''}),...patch});
    return true;
  }
  function append(rows,live){
    const {pages,number}=read();
    if(!rows.length)return;
    return replace([...pages,...rows],live,{current:rows[0].id,number:number+rows.length,dirty:true,removed:null});
  }
  async function accept(files,live,signal,progress){
    const {clip,pages,number,videos}=read();
    const movies=files.filter(videoType),photos=files.filter(f=>!videoType(f)&&imageType(f));
    if(photos.length+movies.length!==files.length)throw Error('請選擇圖片或影片，字幕可在開啟影片後匯入。');
    if(movies.length>1)throw Error('一次請選一部影片。');
    if(photos.length+pages.length>LIMIT)throw Error('剩下 '+(LIMIT-pages.length)+' 個位置，請分批加入。');
    if(movies[0]&&!movies[0].size)throw Error('影片檔案是空的。');
    if(movies[0]&&clip&&!await confirm({title:'換一部影片？',text:'已擷取的畫面會保留。播放器和字幕將換成新的內容。',ok:'更換'}))return;
    const next=[];
    for(const f of photos){
      if(!live())return;
      progress('處理圖片 '+(next.length+1)+' / '+photos.length);
      next.push(await photo(f,'圖片 '+(number+next.length+1)));
      fits([...pages,...next]);
    }
    if(!live()||next.length&&!await append(next,live))return;
    if(live()&&movies.length)update({
      clip:{file:movies[0],id:newId('clip'),name:'本機影片',number:videos+1},videos:videos+1,cues:[]
    });
  }
  function act(action,target){
    return run('更新畫面',async live=>{
      const {pages,current,removed,answer}=read();
      const i=pages.findIndex(p=>p.id===current);
      const page=pages[i];
      if(action==='undo'){
        if(!removed)return;
        const next=pages.slice();
        next.splice(removed.index,0,removed.page);
        await replace(next,live,{current:removed.page.id,removed:null});
        return;
      }
      if(!page)return;
      if(action==='left'||action==='right'){
        await replace(move(pages,i,i+(action==='right'?1:-1)),live,{dirty:true});return;
      }
      if(action==='remove'){
        const next=pages.filter(p=>p!==page);
        await replace(next,live,{removed:{index:i,page},current:next[Math.min(i,next.length-1)]?.id||null});
        return;
      }
      if(action==='toggle'||action==='all'){
        const all=action==='all',checked=all?!pages.every(p=>p.checked):!target.checked;
        await replace(pages.map(p=>all||p===target?{...p,checked}:p),live);
        return;
      }
      const willClear=!!(page.text.trim()||answer&&page.checked);
      const changed=action==='rotate'?await changeImage(page,'rotate'):await edit(page,action,live,willClear);
      if(!changed||!live())return;
      await replace(pages.map(p=>p===page?changed:p),live,{dirty:true},action!=='rotate');
    });
  }
  function select(id){
    if(room.controller)return;
    const {clip,pages}=read();
    const entry=pages.find(p=>p.id===id);
    if(!entry)return;
    update({current:id});
    if(clip&&clip.id===entry.clip&&player.current)
      run('定位畫面',live=>seek(player.current,entry.time,live));
  }
  function reviewList(part){
    return run('整理中',async(live,signal)=>{
      const before=read(),prior=before.review[part];
      const source=listSource(before.pages,before.answer,part);
      if(!shortList(source))return;
      if(prior?.done&&!await confirm({title:'重新整理這份清單？',text:'已處理過這份清單，重新建立可能造成重複。',ok:'重新整理'}))return;
      const {openCapture}=await import('../../shell/capture.mjs');
      const current=()=>live()&&read().pages===before.pages&&read().answer===before.answer;
      if(!current())return;
      const onDraft=(text,done=false)=>{
        if(current())update({review:{...read().review,[part]:{text,done}}});
      };
      const text=prior&&!prior.done?prior.text:source;
      await openCapture({text,list:true,onDraft,signal})?.done;
    });
  }
  function deliver(kind,text){
    const before=read(),pages=selected(before.pages),{title}=before;
    if(!pages.length)return;
    const name=safeName(title,'影像筆記');
    return run('準備輸出',async(live,signal,progress)=>{
      const valid=()=>live()&&before===read();
      if(kind==='images')return done({pages});
      if(kind==='source'){
        if(!text.trim()||text.length>500000)throw Error('內容需在 50 萬字以內，請分批加入。');
        return done({name:title.trim()||'影像筆記',text});
      }
      if(kind==='copy'){
        if(!await copyText(text))throw Error('無法複製，請改用下載文字。');
        return '已複製文字。';
      }
      if(kind==='txt'){
        download(text,name+'.txt','text/plain;charset=utf-8');
        return '已開始下載文字。';
      }
      if(kind==='pictures'||kind==='pdf'){
        const {imagePDF,folder}=await import('./output.mjs');
        if(!valid())return;
        const pdf=kind==='pdf',one=pages.length===1;
        progress(pdf?'製作 PDF':'整理圖片');
        const blob=pdf?await imagePDF(pages,valid):one?pages[0].blob:await folder(pages,valid);
        if(!valid())return;
        const ext=pdf?'pdf':!one?'zip':blob.type==='image/png'?'png':'jpg';
        download(blob,name+'.'+ext);
        return '已開始下載 '+ext.toUpperCase()+'。';
      }
      const {sendText,saveNote,draftPictures}=await import('./destination.mjs');
      if(!valid())return;
      if(kind==='media')sendText(pane,text,title);
      if(kind==='note')await saveNote({text,title,pane},valid);
      if(kind==='chat')await draftPictures(room,pane,valid);
    });
  }
  return {append,accept,select,act,deliver,reviewList};
}
