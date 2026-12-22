// Private listening and the portable player use the same music-only packet.
// There is no autoplay on import. Captions never enter the draft or export.
import {trackNames,lengthMs,albumTracks} from './music.mjs';
import {validPacket,serialize} from './program-file.mjs';

const catalogue=Object.keys(trackNames);
const listName='晴雨之間・自選歌單';
// Keep the wire order independent of any future sorting of the catalogue.
const codes=['rain','sunrise','pool','kite','midnight','garden','orbit','paper','signal'];
export function listCode(ids){
  const selected=albumTracks(ids);
  if(!selected||!selected.every(k=>codes.includes(k)))fault('invalid_program');
  return 'FM1-'+selected.map(k=>codes.indexOf(k)+1).join('');
}
export function fromCode(text){
  if(typeof text!=='string'||!/^FM1-[1-9]{1,9}$/i.test(text.trim()))return null;
  return albumTracks(Array.from(text.trim().slice(4),n=>codes[Number(n)-1]));
}
const same=(a,b)=>a.length===b.length&&a.every((k,i)=>k===b[i]);
const fault=code=>{throw Error(code);};
export function scoreSelection(doc){
  const ids=doc.parts.map(p=>p.score).filter(Boolean);
  if(!ids.length)fault('no_music');
  const keys=albumTracks([...new Set(ids)]);
  if(!keys)fault('invalid_program');
  return {keys,repeated:ids.length-keys.length,textOnly:doc.parts.length-ids.length};
}
export function readSelection(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length>65536)fault('invalid_program');
  let doc;
  try{doc=validPacket(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));}catch{}
  if(!doc)fault('invalid_program');
  return scoreSelection(doc);
}
export function listText(selection){
  const keys=albumTracks(selection);
  if(!keys)fault('invalid_program');
  return serialize({title:listName,parts:keys.map(score=>({text:'',score}))});
}

const errors={
  read_failed:'裝置無法讀取這份檔案。歌單已保留，可以改貼歌單碼或 .fm.json 文字。',
  invalid_code:'請貼上 FM1- 開頭的歌單碼，每個數字只能用一次。',
  invalid_program:'請選擇有效的 .fm.json 歌單或節目，檔案上限 64 KB。',
  no_music:'這份節目只有文字，沒有原創配樂。',
  file_changed:'檔案已有變動，請重新讀取。',
  missing_file:'檔案已移除，請重新選擇。',
  name_conflict:'已有同名檔案，請換一個名字。原檔已保留。',
  out_of_space:'餘溫檔案空間不足。仍可下載歌單。',
  PLAYLIST_NAME:'請用 1 至 48 字命名，不含斜線或換行。'
};
const summary=keys=>{
  const seconds=keys.length*lengthMs/1000;
  return keys.length+' 首　·　'+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
};

export function mountAlbumList(panel,{on,current,likes,apply,library,shared}){
  panel.innerHTML=`
    <summary>自排歌單</summary>
    <section>
      <p>每首可選一次。排好後按「套用歌單」再播放。關閉電台前可另存歌單。</p>
      <div class="af-add"><select data-song aria-label="選擇原創曲"></select>
        <button type="button" data-add>加入</button></div>
      <div class="af-actions">
        <button type="button" data-favourites>加入收藏曲</button>
        <button type="button" data-browse>讀取檔案</button>
        <button type="button" data-paste>貼上歌單</button>
        <input type="file" hidden data-file accept=".json,application/json">
        ${library?'<button type="button" data-open-files>餘溫檔案</button>':''}
      </div>
      <div data-library hidden></div>
      <div data-paste-panel hidden>
        <label>歌單碼或 .fm.json 文字<textarea data-pasted maxlength="65537" placeholder="例如 FM1-91" rows="2" spellcheck="false" autocomplete="off"></textarea></label>
        <div class="af-actions"><button type="button" data-decode>預覽選曲</button><button type="button" data-no-paste>取消</button></div>
      </div>
      <div data-review hidden>
        <p data-reviewed></p><div class="af-actions">
          <button type="button" data-listen hidden>套用並播放</button>
          <button type="button" data-accept>加到末尾</button>
          <button type="button" data-decline>取消</button>
        </div>
      </div>
      <p data-list-info role="status"></p>
      <p data-list-error role="alert"></p>
      <strong data-duration></strong>
      <div data-songs></div>
      <div class="af-actions">
        <button type="button" data-use>套用歌單</button>
        <button type="button" data-export>歌單碼與下載</button>
        ${library?'<button type="button" data-new-file>另存到餘溫</button>':''}
      </div>
      <div data-code-panel hidden>
        <p>歌單碼與連結只含曲序。貼上前可先核對，收件者不會自動播放。</p>
        <label>歌單碼<input type="text" data-code readonly></label>
        <label>免登入收聽連結<textarea data-link readonly rows="3" spellcheck="false"></textarea></label>
        <p>點一下選取，再用裝置的複製功能。</p>
      </div>
      <a data-desktop-download hidden></a>
      ${library?`<div data-naming hidden>
        <p>另存歌單名與曲序，不含字幕、收藏狀態或播放位置。開啟雲端備份時可能一併備份。</p>
        <input data-name placeholder="歌單名稱" aria-label="餘溫歌單檔名" maxlength="48" type="text">
        <div class="af-actions"><button type="button" data-save>新增檔案</button><button type="button" data-back>取消</button></div>
      </div>`:''}
    </section>`;
  const node=k=>panel.querySelector('[data-'+k+']');
  const file=node('file'),album=node('song'),rows=node('songs'),message=node('list-info'),warn=node('list-error');
  const review=node('review'),libraryPane=node('library'),naming=node('naming'),download=node('desktop-download');
  let draft=[],pending,writing,href,busy=false;
  const live=()=>!busy&&current()&&panel.open;
  function reset(){
    if(href)URL.revokeObjectURL(href);
    href='';download.hidden=true;download.removeAttribute('href');
    if(naming)naming.hidden=true;
    node('code-panel').hidden=true;node('code').value=node('link').value='';
    message.textContent=warn.textContent='';
  }
  function paint(){
    node('listen').hidden=!pending||!!pending.row||draft.length>0;
    album.replaceChildren();
    for(const k of catalogue)if(!draft.includes(k))album.add(new Option(trackNames[k],k));
    album.disabled=node('add').disabled=draft.length===catalogue.length;
    node('use').disabled=node('export').disabled=!draft.length;
    if(library)node('new-file').disabled=!draft.length;
    node('duration').textContent=draft.length?summary(draft):'尚未選曲';
    rows.replaceChildren();
    draft.forEach((id,i)=>{
      const row=document.createElement('div'),label=document.createElement('span');
      label.textContent=(i+1)+'　'+trackNames[id];
      row.append(label);
      for(const [key,text,title] of [['up','↑','上移'],['down','↓','下移'],['remove','移除','移除']]){
        const b=document.createElement('button');
        b.type='button';b.textContent=text;b.dataset.edit=key;b.dataset.key=id;
        b.setAttribute('aria-label',title+trackNames[id]);
        b.disabled=(key==='up'&&!i)||(key==='down'&&i===draft.length-1);
        row.append(b);
      }
      rows.append(row);
    });
  }
  function append(keys){
    const added=keys.filter(k=>!draft.includes(k));
    if(!added.length){message.textContent='這些曲目已在歌單裡。';return;}
    reset();draft=draft.concat(added);paint();
    message.textContent='已加入 '+added.length+' 首。';
  }
  function hideFiles(){
    pending=null;review.hidden=true;node('reviewed').textContent='';
    node('paste-panel').hidden=true;node('pasted').value='';node('listen').hidden=true;
    libraryPane.replaceChildren();libraryPane.hidden=true;
  }
  function preview(value,row){
    hideFiles();pending={...value,row};
    const {keys,repeated,textOnly}=value;
    node('reviewed').textContent='只取配樂　·　'+keys.map(k=>trackNames[k]).join('、')+
      '。忽略所有字幕、'+repeated+' 首重複曲和 '+textOnly+' 段純文字。';
    node('listen').hidden=!!row||draft.length>0;
    review.hidden=false;
  }
  async function work(label,task){
    if(!live())return;
    warn.textContent='';message.textContent=label;
    busy=true;
    const section=panel.querySelector('section');
    section.inert=true;section.setAttribute('aria-busy','true');
    try{
      await task();
    }catch(e){
      if(current()){
        message.textContent='';
        warn.textContent=Object.hasOwn(errors,e?.code)?errors[e.code]:Object.hasOwn(errors,e?.message)?
          errors[e.message]:'無法完成，歌單已保留，可以再試一次。';
      }
    }finally{
      busy=false;
      section.inert=false;section.removeAttribute('aria-busy');
    }
  }
  function browse(cursor=0){
    return work('讀取餘溫歌單…',async()=>{
      hideFiles();
      const result=await library.list(cursor);
      if(!current())return;
      const action=(text,run)=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=text;b.addEventListener('click',run);
        libraryPane.append(b);
      };
      for(const row of result.items)action(row.title,()=>work('正在預覽…',async()=>{
        const value=scoreSelection(await library.read(row));
        if(!current())return;
        message.textContent='';preview(value,row);
      }));
      if(cursor)action('回到第一頁',()=>browse());
      if(result.next!=null)action('下一頁',()=>browse(result.next));
      action('關閉檔案清單',()=>{if(live()){message.textContent='';hideFiles();}});
      message.textContent=result.items.length?'選擇檔案可預覽曲目。':'本頁找不到可用的 .fm.json。';
      libraryPane.hidden=false;
    });
  }
  on(rows,'click',event=>{
    const b=event.target.closest('[data-edit]');
    if(!live()||!b||b.disabled)return;
    const {edit,key}=b.dataset;
    const at=draft.indexOf(key);
    if(at<0)return;
    reset();
    const next=at+(edit==='up'?-1:1);
    if(edit==='remove')draft.splice(at,1);
    else if(next>=0&&next<draft.length)[draft[at],draft[next]]=[draft[next],draft[at]];
    paint();
    const again=rows.querySelector('[data-key="'+key+'"][data-edit="'+edit+'"]:enabled');
    const nearby=rows.children[Math.min(at,rows.childElementCount-1)];
    (again||nearby?.querySelector('[data-edit=remove]')||album).focus({preventScroll:true});
    message.textContent=trackNames[key]+(edit==='remove'?'已移除':'移到第 '+(next+1)+' 首');
  });
  on(node('add'),'click',()=>{if(live()&&catalogue.includes(album.value))append([album.value]);});
  on(node('favourites'),'click',()=>{
    if(!live())return;
    const keys=catalogue.filter(k=>likes().includes(k));
    if(!keys.length){message.textContent='可先在播放器按愛心收藏曲目。';return;}
    append(keys);
  });
  on(node('browse'),'click',()=>{if(live())file.click();});
  on(file,'change',()=>{
    const source=file.files[0];
    file.value='';
    if(!source)return;
    work('檢查檔案…',async()=>{
      hideFiles();
      if(!/\.fm\.json$/i.test(source.name)||source.size>65536)fault('invalid_program');
      let bytes;
      try{bytes=await source.arrayBuffer();}catch{fault('read_failed');}
      const value=readSelection(new Uint8Array(bytes));
      if(!current())return;
      preview(value);message.textContent='';
    });
  });
  on(node('paste'),'click',()=>{
    if(!live())return;
    hideFiles();message.textContent=warn.textContent='';
    node('paste-panel').hidden=false;node('pasted').focus();
  });
  on(node('no-paste'),'click',()=>{if(live()){hideFiles();warn.textContent='';}});
  on(node('decode'),'click',()=>work('檢查歌單…',()=>{
    const raw=node('pasted').value;
    if(raw.trim().startsWith('{'))preview(readSelection(new TextEncoder().encode(raw)));
    else{
      const keys=fromCode(raw);
      if(!keys)fault('invalid_code');
      preview({keys,repeated:0,textOnly:0});
    }
    message.textContent='';
  }));
  for(const k of ['code','link'])on(node(k),'click',()=>node(k).select());
  on(node('listen'),'click',()=>{
    if(!live()||!pending||pending.row||draft.length)return;
    const copy=pending.keys.slice();
    if(!apply(copy,true))return;
    draft=copy.slice();
    hideFiles();reset();paint();
    panel.open=false;
  });
  on(node('accept'),'click',()=>work('核對選曲…',async()=>{
    if(!pending)return;
    const {keys,repeated,textOnly,row}=pending;
    if(row){
      const latest=scoreSelection(await library.read(row));
      if(!current())return;
      if(!same(keys,latest.keys)||latest.textOnly!==textOnly||latest.repeated!==repeated)fault('file_changed');
    }
    if(!current())return;
    hideFiles();append(keys);
  }));
  on(node('decline'),'click',()=>{
    if(live()){hideFiles();message.textContent=warn.textContent='';}
  });
  on(node('use'),'click',()=>{
    if(!live()||!draft.length)return;
    if(!apply(draft.slice()))return;
    hideFiles();panel.open=false;
  });
  on(node('export'),'click',()=>{
    if(!live()||!draft.length)return;
    reset();
    const code=listCode(draft);
    node('code').value=code;
    node('link').value='https://watermelon0307.github.io/docs/angel-fm.html#mix='+code;
    node('code-panel').hidden=false;
    try{
      const bytes=new Blob([listText(draft)],{type:'application/json'});
      href=URL.createObjectURL(bytes);download.href=href;
      download.textContent='下載 '+draft.length+' 首選曲　·　.fm.json';
      download.download=listName+'.fm.json';
      download.hidden=false;
      message.textContent='檔案只含固定標題和曲序，沒有音檔或字幕。';
    }catch{warn.textContent='這個瀏覽器無法下載檔案。可以複製歌單碼。';}
    const url=node('link');
    url.style.height='auto';
    url.style.height=(url.scrollHeight+3)+'px';
    node('code-panel').scrollIntoView({block:'nearest'});
  });
  if(library){
    on(node('open-files'),'click',()=>browse());
    on(node('new-file'),'click',()=>{
      if(!live()||!draft.length)return;
      reset();naming.hidden=false;node('name').focus();
    });
    on(node('back'),'click',()=>{if(live())reset();});
    on(node('save'),'click',()=>work('正在新增檔案…',async()=>{
      const copy=library.prepare(node('name').value,draft.slice());
      // Keep the same operation ID if an acknowledgement is lost.
      if(!writing||writing.name!==copy.name||writing.copy.text!==copy.copy.text)writing=copy;
      const receipt=await library.save(writing);
      if(!current())return;
      if(!receipt?.id)fault('missing_receipt');
      writing=null;naming.hidden=true;
      message.textContent='已另存到餘溫檔案。';
    }));
  }
  paint();
  if(typeof shared==='string'&&shared.startsWith('#mix=')){
    panel.open=true;
    const keys=fromCode(shared.slice(5));
    if(keys)preview({keys,repeated:0,textOnly:0});
    else warn.textContent=errors.invalid_code;
    panel.scrollIntoView({block:'start'});
  }
  return {
    destroy(){
      reset();hideFiles();writing=null;draft=[];
      panel.replaceChildren();
    }
  };
}
