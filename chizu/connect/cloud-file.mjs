import { localOnly } from '../ai/providers.mjs';
import { readPicker } from './read-picker.mjs';
import { limitedBody } from './read-once.mjs';
import { drives,maxFile,filesAt,obtain } from './cloud-catalog.mjs';

// 分享連結僅在取得內容的當下使用，絕不把 Microsoft 或 Dropbox 的帳戶權杖傳到檔案主機。
async function download(url,signal,allowed){
  if(signal.aborted||localOnly()||!allowed())throw Error('已取消讀取。');
  const ac=new AbortController(),stop=()=>ac.abort(),t=setTimeout(stop,45000);
  signal.addEventListener('abort',stop,{once:true});
  try{
    const result=await fetch(url,{signal:ac.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
    if(!result.ok)throw Error();
    return await limitedBody(result,maxFile);
  }catch{throw Error('無法直接取得檔案，請確認大小或改用本機檔案。');}
  finally{clearTimeout(t);signal.removeEventListener('abort',stop);}
}
export function cloudFile(target='studio',allowed=()=>true){
  return readPicker({title:target==='bill'?'選取雲端帳單':'選取雲端檔案',icon:'folder',providers:drives,allowed,
    action:'授權查看檔案清單',empty:'未找到支援的檔案或資料夾。',
    description:s=>'允許讀取'+(s.provider==='google'?' Google Drive ':s.name)+'的檔案。先看名稱和大小，選取後才下載。僅顯示資料夾與相容的'+(target==='bill'?'帳單':'文件、圖片與影音檔')+'，每份上限 25 MB。',
    list:(s,read)=>filesAt(s,read,{},target),
    browse:(s,read,row)=>filesAt(s,read,row,target),
    select:(s,read,row,signal)=>obtain(s,read,row,url=>download(url,signal,allowed))});
}
