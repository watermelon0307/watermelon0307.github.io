"use strict";
/* Private attachments. Load only after a click. Never open an untrusted file as a page. */
window.WarmthLinkMedia = function ({L,S,el,add,action,openSheet,closeSheet,fail,toast,queue,status,setPanel}) {
  const accepts = { 'audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a','audio/mpeg':'mp3',
    'video/webm':'webm','video/mp4':'mp4','image/gif':'gif','image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf',
    'application/zip':'zip','text/plain':'txt','text/markdown':'md' };
  function read(file) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(new Error('讀取檔案失敗'));
      reader.readAsDataURL(file);
    });
  }
  async function send(C,file,name) {
    if (!file?.size || file.size>5242880) throw new Error('請選擇 5 MB 以內的非空附件');
    let mime=file.type.split(';')[0];
    if (file.name?.endsWith('.md')) mime='text/markdown';
    if (!Object.hasOwn(accepts,mime)) throw new Error('支援 MP3、MP4、WebM、OGG、GIF、PDF、ZIP、TXT 和 MD');
    const data=await read(file);
    if (C===S.chat) queue('asset','',{name:name || file.name,mime,data});
  }
  function files() {
    const C=S.chat;
    const input=el('input',{type:'file',accept:Object.keys(accepts).join(',')+',.md'});
    input.onchange=()=>{
      const file=input.files[0];
      if (!file || S.chat!==C) return;
      setPanel('');
      if (file.type.startsWith('image/') && file.type!=='image/gif') {
        openSheet('傳送原圖',[
          el('p.lk-p',{text:'原始檔案可能包含位置和裝置資訊。使用「圖片」可改傳壓縮版本。'}),
          action('確認傳送原檔',async()=>{await send(C,file);closeSheet();})
        ]);
      } else send(C,file).catch(fail);
    };
    input.click();
  }
  // Previously saved names can be empty or consist only of an extension
  // on servers whose alphanumeric collation omits the original alphabet.
  // Keep the stored attachment intact. Use the validated MIME for downloads.
  function label(meta) {
    const name=String(meta?.name||'').trim();
    if (name&&!/^(?:[._ -]+|\.[a-zA-Z0-9]{1,9})$/.test(name)) return name;
    const kind=String(meta?.mime||'').split('/')[0];
    return ({audio:'語音訊息',video:'影片',image:'圖片'})[kind]||'附件';
  }
  async function asset(id,signal) {
    const {mime,data,name}=await L.rpc('asset',{p_id:id},signal);
    if (!Object.hasOwn(accepts,mime)) throw new Error('無法讀取附件');
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const ext=accepts[mime], playable=/^(audio|video|image)\//.test(mime);
    const url=URL.createObjectURL(new Blob([bytes],{type:playable?mime:'application/octet-stream'}));
    return {url,mime,name:label({mime,name}).replace(/\.[^.]*$/,'')+'.'+ext,playable};
  }
  async function view(button,{lookup,signal}={}) {
    const C=S.chat;
    if (button.disabled) return;
    button.disabled=true;
    try {
      const a=await asset(Number(button.dataset.id),signal);
      const release=()=>URL.revokeObjectURL(a.url);
      if (S.chat!==C || !button.isConnected || signal?.aborted) { release();return; }
      const body=el('div.lk-media');
      if (a.playable) {
        const tag=a.mime.startsWith('image/')?'img':a.mime.split('/')[0];
        add(body,el(tag,{src:a.url,controls:true,playsinline:true,alt:a.name}));
      } else add(body,el('p.lk-p',{text:'只下載你信任的檔案，請先確認來源。'}));
      add(body,el('a.wk-btn',{href:a.url,download:a.name,text:'下載附件'}));
      openSheet(a.name,body,{onClose:release,lookup});
    } finally {button.disabled=false;}
  }
  function record() {
    const C=S.chat;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('目前裝置無法錄音');
    const chunks=[], caption=el('p.lk-p',{text:'準備麥克風…'}),body=el('div',null,caption);
    let stream,rec,timer,cancelled=false,blob;
    function stop() {
      clearInterval(timer);
      if (rec?.state==='recording') rec.stop();
      stream?.getTracks().forEach(t=>t.stop());
      status(C,'stop');
    }
    function cancel() {
      cancelled=true;stop();
      document.removeEventListener('wos:before-update',keep);
      for (const ev of ['wos:covered','wos:hidden','visibilitychange']) document.removeEventListener(ev,cancel);
      if (body.isConnected) caption.textContent='錄音已取消';
    }
    function keep(event) { if (!cancelled && body.isConnected) event.preventDefault(); }
    openSheet('錄製語音',body,{onClose:cancel});
    document.addEventListener('wos:before-update',keep);
    for (const ev of ['wos:covered','wos:hidden','visibilitychange']) document.addEventListener(ev,cancel);
    navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{
      stream=s;
      if (cancelled || !body.isConnected || S.chat!==C) return stop();
      rec=new MediaRecorder(stream);
      rec.ondataavailable=e=>{if (e.data.size) chunks.push(e.data);};
      rec.onstop=()=>{
        if (cancelled || C!==S.chat) return;
        blob=new Blob(chunks,{type:rec.mimeType});
        caption.textContent='已停止錄音，確認後才會送出。';
        body.replaceChildren(caption,action('送出錄音',async()=>{
          if (cancelled) return;
          await send(C,blob,'語音訊息'); closeSheet();setPanel('');
        }));
      };
      rec.start();status(C,'recording');
      const start=Date.now();
      caption.textContent='錄音中 · 最長 60 秒';
      add(body,action('停止錄音',stop));
      timer=setInterval(()=>{
        const seconds=Math.floor((Date.now()-start)/1000);
        caption.textContent='錄音中 · '+seconds+' / 60 秒';
        if (seconds>=60) stop(); else if (seconds%4===0) status(C,'recording');
      },1000);
    }).catch(()=>{cancel();caption.textContent='無法錄音，請確認麥克風權限。';});
  }
  return {files,record,send,asset,view,label};
};
