import {html} from '../../../core/lib.mjs';
import {newId} from '../../../core/id.mjs';
import {Btn,sheet} from '../../../core/ui.mjs';
import {finished,blank} from '../draft.mjs';
import {fits} from '../model.mjs';
import {guard} from './analyse.mjs';
import {raster} from './output.mjs';
import {slices} from './breaks.mjs';

// 只帶已合成的像素及尺寸。不要帶入來源物件、原圖名稱、草稿或舊的文字資料。
export async function pagesFor(art,out,live,progress){
  const pages=[];
  for await(const part of slices(art,out,live)){
    const i=pages.length;
    guard(live);
    progress('製作圖片 '+(i+1)+' / '+out.parts.length);
    const {blob,width,height}=await raster(art,out,part,live);
    guard(live);
    pages.push({id:newId('scan'),name:'拼接成品 '+(i+1),blob,width,height,checked:true,time:null,text:'',hidden:false});
    fits(pages);
  }
  return pages;
}

export async function prepare(room,art,out,live,progress){
  guard(live);
  const target=finished.sessionFor(room.id,room.owner);
  try{
    const previous=target.data.peek();
    const active=()=>live()&&target.live()&&target.data.peek()===previous;
    if(previous.dirty||previous.pages.length){
      const choice=await sheet(({close})=>html`<div class="ls-form">
        <b>影像工具已有上一份拼接成品。</b>
        <small>取代後會清除該份成品的暫存編輯與文字。</small>
        <${Btn} onClick=${()=>close('resume')}>查看上一份</${Btn}>
        <${Btn} onClick=${()=>close('replace')} kind="danger">取代上一份</${Btn}>
        <${Btn} onClick=${()=>close()} kind="ghost">取消</${Btn}>
      </div>`,{title:'拼接成品',size:'s',privateArea:'know'}).done;
      guard(active);
      if(!choice)return false;
      if(choice==='resume')return true;
    }
    const pages=await pagesFor(art,out,active,progress);
    guard(active);
    target.update({...blank(),pages,current:pages[0].id,number:pages.length});
    return true;
  }finally{finished.leave(target);}
}
