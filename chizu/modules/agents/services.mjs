import {specFor} from '../../connect/project-source.mjs';
import {html,useState,useEffect,useRef} from '../../core/lib.mjs';
import {usePane} from '../../core/router.mjs';
import {Page,Section,List,Row,Btn,Icon,Input,Select,Field,Toggle,Note,Search,loadCSS,sheet,toast,confirm} from '../../core/ui.mjs';
import {serviceList,serviceOf,connections,defaultAllow,fieldsOf,levelsOf,splitValues,
  addConnection,updateConnection,dropConnection,testConnection,usesOf,handle} from '../../connect/index.mjs';
import {pickFolder,canPickFolder,folderReady} from '../../connect/folder.mjs';
import {flomoURL} from '../../connect/services/flomo.mjs';
import {checkUrl} from '../../connect/http.mjs';
import {localOnly} from '../../ai/providers.mjs';

const accepts=c=>['folder','webdav','memos','flomo'].includes(c.service);
const desc=c=>c.config.url?new URL(c.config.url).hostname:c.config.gateway?new URL(c.config.gateway).origin+' 轉接至 '+specFor(c.service)?.host:specFor(c.service)?.host||serviceOf(c.service)?.name;
const subtitle=c=>{
  const status=c.status;
  let id='';
  if(c.config.url)try{id=desc(c);}catch{}
  const name=serviceOf(c.service)?.name;
  return [name,id,status?.warn||(status?.ok?'已測試':status?.message||'未測試')].filter(Boolean).join(' · ');
};
const initial=s=>Object.fromEntries(s.auth.fields.map(f=>[f.id,f.default??'']));
function Permissions({s,allow,set}){
  return html`<div class="cs-perms"><b>允許這個連線</b>
    ${levelsOf(s).map(({id,name,does})=>html`<${Field} row key=${id} label=${name} hint=${does.join('、')}>
      <${Toggle} label=${name} on=${allow.includes(id)} onChange=${v=>set(v?[...allow,id]:allow.filter(x=>x!==id))}/>
    </${Field}>`)}
  </div>`;
}
function Setup({s,c,close}){
  const [values,write]=useState(()=>initial(s)),[name,rename]=useState(c?.name||''),[busy,setBusy]=useState(false);
  const [folder,pick]=useState(null),[allow,set]=useState(c?.allow||defaultAllow(s)),[issue,say]=useState('');
  const used=c?usesOf(c.id):[],ref=useRef(true);
  useEffect(()=>()=>{ref.current=false;},[]);
  const fill=(k,v)=>{write(o=>({...o,[k]:v}));say('');};
  async function browse(){
    try{const h=await pickFolder();if(h){pick(h);if(!name.trim())rename(h.name);}}catch(e){say(e.message);}
  }
  async function save(){
    setBusy(true);say('');
    try{
      if(!c){
        if(s.auth.folder&&!folder)throw Error('請先選一個要連接的資料夾。');
        const active=Object.fromEntries(fieldsOf(s,values).map(f=>[f.id,values[f.id]]));
        const {config,secret}=splitValues(s,active);
        for(const f of fieldsOf(s,values)){
          if(f.type==='url'&&config[f.id]){
            const u=checkUrl(config[f.id]);
            if(u.search||u.hash)throw Error('請移除網址中的查詢與機密資訊。');
          }
        }
        if(s.id==='flomo')flomoURL(secret.link);
        if(Object.values(secret).some(v=>v&&(name.includes(v)||Object.values(config).some(value=>value===v))))throw Error('連線名稱和公開欄位不能含有機密。');
        await addConnection(s.id,{name,config,secrets:secret,folder,allow,test:false});
      }else{
        if(used.length&&allow.some(v=>!c.allow.includes(v))&&!await confirm({title:'要擴大這個連線的權限？',text:'使用此連線的流程也可能受影響。',ok:'儲存權限'}))return;
        if(!ref.current)return;
        await updateConnection(c.id,{name,allow});
      }
      close();toast('已儲存連線');
    }catch(e){say(e.message);}
    finally{setBusy(false);}
  }
  async function remove(){
    if(!await confirm({title:'中斷「'+c.name+'」？',text:'移除這台裝置上的權杖和配對紀錄。先前同步的內容會保留。'+(used.length?'有 '+used.length+' 個項目仍在使用。':''),ok:'中斷連線',danger:true}))return;
    if(!ref.current)return;
    setBusy(true);
    try{await dropConnection(c.id);close();toast('已中斷連線');}catch(e){say(e.message);}finally{setBusy(false);}
  }
  const supported=!s.auth.folder||canPickFolder();
  return html`<div class="cz-form cs-setup">
    <p>${s.prep||s.desc}</p>
    <${Field} label="連線名稱"><${Input} value=${name} onInput=${rename} placeholder=${s.name} maxLength=${80}/></${Field}>
    ${!c&&s.auth.folder&&(supported?html`<${Btn} icon="folder" onClick=${browse}>${folder?.name||'選擇 Obsidian 或本機資料夾'}</${Btn}>`:
      html`<${Note} tone="warn">此瀏覽器無法選取資料夾。可以使用 WebDAV，或在筆記設定匯入 Markdown 壓縮檔。</${Note}>`)}
    ${!c&&fieldsOf(s,values).map(f=>html`<${Field} key=${f.id} label=${f.label} hint=${typeof f.hint==='function'?f.hint(values):f.hint}>
      ${f.type==='select'?html`<${Select} label=${f.label} options=${f.options} value=${values[f.id]} onChange=${v=>fill(f.id,v)}/>`:
        html`<${Input} type=${f.secret?'password':f.type==='url'?'url':'text'} value=${values[f.id]} placeholder=${f.placeholder}
          onInput=${v=>fill(f.id,v)} autocomplete=${f.secret?'new-password':'off'} spellcheck="false" autocapitalize="off"/>`}
    </${Field}>`)}
    <${Permissions} s=${s} allow=${allow} set=${set}/>
    ${used.length>0&&html`<small>使用中 · ${used.map(u=>u.title).join('、')}</small>`}
    <small>${c?'切換帳號或更換機密時，請另建連線。':'儲存時不傳送資料。測試及對照由你手動開始。'}${s.auth.folder?'資料夾僅在這台裝置上可用。':'權杖與密碼保存在本機機密管理。'}</small>
    ${issue&&html`<${Note} tone="bad">${issue}</${Note}>`}
    <div class="cs-row">
      ${c&&html`<${Btn} kind="danger" disabled=${busy} onClick=${remove}>中斷連線</${Btn}>`}
      <${Btn} kind="primary" disabled=${!c&&!supported} busy=${busy} onClick=${save}>${c?'儲存權限':'加入連線'}</${Btn}>
    </div>
  </div>`;
}
export const webdavSettings=c=>setup(serviceOf('webdav'),c);
const setup=(s,c)=>sheet(({close})=>html`<${Setup} s=${s} c=${c} close=${close}/>`,{title:c?'管理連線':'連接 '+s.name,size:'m'});
function Saved({c}){
  const s=serviceOf(c.service),pane=usePane(),[busy,set]=useState(false);
  async function test(){
    set(true);
    try{
      if(c.service!=='flomo'&&!c.allow.includes('read'))throw Error('請先開啟讀取權限。');
      if(c.service==='folder')await folderReady(await handle(c).folder(),{ask:true});
      else if(c.service!=='flomo'){
        if(localOnly())throw Error('純本機模式下無法測試遠端服務。');
        if(!await confirm({title:'測試「'+c.name+'」？',text:'會使用已儲存的憑證向 '+desc(c)+' 查詢狀態，不會新增資料。',ok:'測試連線'}))return;
      }
      const result=await testConnection(c.id);
      if(!result.ok)throw result.error;
      toast(result.warn||result.note||'連線正常');
    }catch(e){toast(e.message,{tone:'warn'});}
    finally{set(false);}
  }
  if(!s)return null;
  return html`<article class="cs-line">
    <header><${Icon} n=${s.icon}/><b>${c.name}</b></header>
    <small>${subtitle(c)}</small>
    <div class="cs-row">
      <${Btn} size="s" onClick=${()=>setup(s,c)}>權限與設定</${Btn}>
      <${Btn} size="s" busy=${busy} onClick=${test}>${c.service==='flomo'?'檢查格式':'測試連線'}</${Btn}>
      ${specFor(c.service)&&html`<${Btn} kind="primary" size="s" disabled=${!c.allow?.includes('read')||localOnly()}
        onClick=${()=>import('./project-inbox.mjs').then(m=>m.importProject(c))}>選取匯入</${Btn}>`}
      ${accepts(c)&&html`<${Btn} size="s" kind="primary" onClick=${()=>pane.go('#/agents/exchange/'+c.id)}>對照筆記</${Btn}>`}
    </div>
  </article>`;
}
export function Services(){
  const pane=usePane(),saved=connections.value;
  const labels={folder:'Obsidian 與本機資料夾'},[term,search]=useState('');
  const find=(...values)=>values.join(' ').toLowerCase().includes(term.trim().toLowerCase());
  const installed=saved.filter(c=>find(c.name,labels[c.service],serviceOf(c.service)?.name,c.config.target));
  const services=serviceList().filter(s=>find(s.name,labels[s.id],s.desc,s.group,s.id));
  const choices=[
    ['日曆與提醒事項','calendar','Google Calendar、Outlook 與 iOS 的 Apple Calendar 和 Apple 提醒事項',async()=>{
      const [m]=await Promise.all([import('../calendar/remote.mjs'),loadCSS(new URL('../calendar/style.css',import.meta.url).href)]);
      return m.remoteCalendar();
    }],
    ['電子收據','receipt','Gmail、Outlook · 只選取要放進起司錢包的郵件',()=>import('../ledger/incoming.mjs').then(m=>m.incoming())],
    ['雲端檔案','folder','Google Drive、OneDrive、Dropbox · 前往工作室，按「從雲端選取」',()=>pane.go('#/media')],
    ['雲端帳單','wallet','Google Drive、OneDrive、Dropbox · 匯入起司錢包',async()=>{
      const [m,k]=await Promise.all([import('../ledger/io.mjs'),import('../ledger/lock.mjs'),loadCSS(new URL('../ledger/style.css',import.meta.url).href)]);
      await k.ready;if(k.shut())return toast('請先解鎖起司錢包。');
      if(localOnly())return toast('純本機模式下無法讀取雲端帳單。');
      return m.cloudStatement();
    }]
  ].filter(([title,,desc])=>find(title,desc));
  const open=async action=>{try{await action();}catch(e){toast(e?.message||'此服務暫時無法開啟。');}};
  return html`<${Page} title="第三方連接" class="cs-page" back=${true}>
    <${Search} value=${term} onInput=${search} placeholder="搜尋連接與服務"/>
    ${!choices.length&&!services.length&&!installed.length&&html`<${Note}>找不到相符的連接。</${Note}>`}
    ${(!term||installed.length>0)&&html`<${Section} title="我的連線" note=${installed.length?String(installed.length):''}>
      ${installed.length?html`<div class="cs-grid">${installed.map(c=>html`<${Saved} key=${c.id} c=${c}/>`)}</div>`:
        html`<${Note}>先選擇要連接的服務。建立後可以逐一設定權限，或在這裡中斷連線。</${Note}>`}
    </${Section}>`}
    ${choices.length>0&&html`<${Section} title="單次選取" note="使用時另行授權">
      <${List}>${choices.map(([title,icon,sub,action])=>html`<${Row} key=${title} title=${title} sub=${sub} icon=${icon} onClick=${()=>open(action)}/>`)}</${List}>
    </${Section}>`}
    ${services.length>0&&html`<${Section} title="新增連線"><${List}>
      ${services.slice().sort((a,b)=>(a.group==='notes'?0:1)-(b.group==='notes'?0:1)).map(s=>
        html`<${Row} key=${s.id} icon=${s.icon} title=${labels[s.id]||s.name} sub=${s.desc} onClick=${()=>setup(s)}/>`)}
    </${List}></${Section}>`}
    <${Section} title="筆記與備份"><${List}>
      <${Row} icon="notepad" title="筆記對照" sub="帶入選定的內容，確認後再送出或修改" onClick=${()=>pane.go('#/agents/exchange')}/>
      <${Row} icon="hard-drive" title="資料同步與備份" sub="整個工作區的備份與還原" onClick=${()=>pane.go('#/sync')}/>
    </${List}></${Section}>
  </${Page}>`;
}
