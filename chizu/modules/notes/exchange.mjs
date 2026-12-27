import {html,useState,useEffect,useRef} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {usePane} from '../../core/router.mjs';
import {Page,Section,List,Row,Btn,Select,Field,Input,Note,Search,toast,confirm,copyText} from '../../core/ui.mjs';
import {connections,serviceOf} from '../../connect/index.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {acceptsNote,labels} from './exchange-plan.mjs';
import {browse,compare,apply,isDirectory,canSend} from './exchange-data.mjs';

const open=id=>'#/notes/'+id;
const buttonText=(p,k,c)=>k==='push'?(p.remote?'用芝芝版本更新檔案':'新增到'+(isDirectory(c)?'目錄':' '+serviceOf(c.service).name)):
  k==='pull'?(p.local?'用外部版本更新芝芝':'匯入芝芝'):k==='copy'?'另存新筆記':'配對版本';
const message=(p,c,k)=>{
  if(k==='copy')return '在芝芝另外建立一份筆記，兩端的原文都會保留。';
  if(k==='pair')return '只在裝置上記住兩個版本的對應關係。';
  if(k==='pull')return p.local?'會更新這篇筆記的文字，更新前保留本機版本。':'在芝芝建立一篇筆記，保留外部原檔。';
  return [p.remote?'會覆蓋此處的檔案。「'+p.path+'」':'會建立新的筆記。','送到「'+c.name+'」 · '+p.local.length+' 字。'].join('');
};
function Choices({plan:p,c,submit,clear,busy}){
  const n=p.id?store.get(p.id):null;
  if(p.id&&!acceptsNote(n))return html`<${Note}>筆記已移除或上鎖，請重新整理。</${Note}>`;
  const actions=[];
  if(p.canPair)actions.push('pair');
  if(p.kind!=='same'&&!p.canPair){
    if(p.canPull&&p.kind!=='push')actions.push('pull');
    if(p.canPush&&p.kind!=='pull')actions.push('push');
    if(p.remote&&(p.local||!p.canPull))actions.push('copy');
  }
  const conflict=p.kind==='conflict'||p.kind==='missing';
  const block=(name,text)=>html`<section class="cs-line"><b>${name} · ${text.length} 字</b><pre dir="auto">${text}</pre>
    <div class="cs-row"><${Btn} size="s" onClick=${async()=>{if(await copyText(text))toast('已複製');}}>複製${name}</${Btn}></div>
  </section>`;
  return html`<${Section} title=${labels[p.kind]} action=${html`<${Btn} size="s" disabled=${busy} onClick=${clear}>重新挑選</${Btn}>`}>
    <div class="cs-stack">
      <small>${c.name}${p.path&&' / '+p.path}${p.link&&' · 上次對照 '+new Date(p.link.at).toLocaleDateString()}</small>
      ${conflict&&html`<${Note} tone="warn">請先對照內容。要保留兩個版本時，可以另存新筆記。這裡不會刪除原檔。</${Note}>`}
      ${p.doc?.literal&&html`<${Note}>這份 Markdown 含進階語法或外部媒體。只會以程式碼區塊另存完整原文。</${Note}>`}
      <div class="cs-grid">${p.local&&block('芝芝原文',p.local)}${p.remote&&block('外部原文',p.remote.text)}</div>
      ${p.local&&!canSend(c)&&html`<small>要送出內容，請先到第三方連接開啟對應的權限。</small>`}
      ${p.remote&&p.link&&isDirectory(c)&&!p.remote.etag&&html`<small>服務未提供檔案版本，暫時無法安全覆寫。</small>`}
      ${p.existing&&html`<small>同一份內容已傳過，先核對服務中的筆記。</small>`}
      <div class="cs-row">${actions.map((k,i)=>html`<${Btn} key=${k} kind=${i===0&&!conflict?'primary':'default'} disabled=${busy}
        onClick=${()=>submit(k)}>${buttonText(p,k,c)}</${Btn}>`)}</div>
    </div>
  </${Section}>`;
}
function Work({c}){
  const pane=usePane(),dirs=isDirectory(c),[dir,setDir]=useState(''),[remote,list]=useState(null),[p,preview]=useState(null);
  const [busy,progress]=useState(''),[issue,tell]=useState(''),[q,filter]=useState(''),[loc,origin]=useState('local');
  const [size,more]=useState(20),ctrl=useRef(null),alive=useRef(true);
  const allowed=c.service==='folder'||!localOnly();
  useEffect(()=>()=>{alive.current=false;ctrl.current?.abort();},[]);
  const local=store.all('note',{archived:false}).filter(acceptsNote);
  const canRead=c.allow.includes('read')&&c.service!=='flomo';
  const rows=(loc==='local'?local.map(n=>({name:n.title||n.excerpt?.slice(0,48)||'未命名',localId:n.id})):
    (remote?.items||[]).filter(n=>!n.id||acceptsNote(store.get(n.id)))).filter(n=>n.name.toLowerCase().includes(q.trim().toLowerCase()));
  function clear(){preview(null);list(null);filter('');more(20);tell('');}
  function stop(){ctrl.current?.abort();}
  async function run(title,fn){
    if(ctrl.current)return;
    const ctr=new AbortController();ctrl.current=ctr;
    tell('');progress(title);
    try{await fn(ctr.signal);}
    catch(e){if(!ctr.signal.aborted&&alive.current)tell(e.message);}
    finally{if(ctr===ctrl.current){ctrl.current=null;if(alive.current)progress('');}}
  }
  const scan=(path=dir,cursor='')=>run('讀取中',async signal=>{
    const data=await browse(c,{dir:path,cursor,signal});
    if(signal.aborted)return;
    list(data);setDir(path);filter('');more(20);origin('remote');
  });
  const pick=row=>{
    if(row.dir)return scan(row.path);
    return run('對照中',async signal=>{
      const data=await compare(c,{id:row.localId,path:row.path,dir,signal});
      if(!signal.aborted)preview(data);
    });
  };
  const submit=async mode=>{
    if(!await confirm({title:buttonText(p,mode,c)+'？',text:message(p,c,mode),ok:'確認執行',danger:!!p.local&&!!p.remote&&['pull','push'].includes(mode)}))return;
    if(!alive.current)return;
    return run('套用中',async signal=>{
      const note=await apply(c,p,mode,{signal});
      if(signal.aborted)return;
      clear();origin('local');
      toast(mode==='pair'?'已配對':'已完成對照',{action:{label:'查看筆記',run:()=>pane.go(open(note.id))}});
    });
  };
  if(!allowed)return html`<${Note}>純本機模式下，只能對照這台電腦的資料夾。</${Note}>`;
  return html`<div class="cs-work cs-stack">
    ${p?html`<${Choices} c=${c} plan=${p} busy=${!!busy} clear=${()=>{clear();origin('local');}} submit=${submit}/>`:html`
      <section class="cs-line">
        <b>${dirs?'Markdown 目錄':c.service==='memos'?'Memos 私人備忘':'Flomo 單向傳送'}</b>
        <small>${dirs?'每次只讀取指定層的檔名。預覽時會開啟該篇 Markdown，比較雙邊的變更。':
          c.service==='memos'?'每頁只顯示私人備忘。可帶回芝芝，或把本機筆記新增到 Memos。':'預覽只會讀取本機筆記。確認後才會送到 Flomo。'}</small>
        ${dirs&&html`<${Field} label="子目錄"><${Input} disabled=${!!busy} value=${dir} placeholder="留空使用連線根目錄"
          onInput=${v=>{setDir(v);list(null);}}/></${Field}>`}
        <div class="cs-row">
          <${Btn} size="s" disabled=${!!busy} kind=${loc==='local'?'primary':'default'} onClick=${()=>{origin('local');filter('');more(20);}}>芝芝筆記</${Btn}>
          ${canRead&&html`<${Btn} size="s" kind=${loc==='remote'?'primary':'default'} disabled=${!!busy} onClick=${()=>scan()}>${dirs?'讀取目錄':'讀取 Memos'}</${Btn}>`}
          ${loc==='remote'&&dirs&&dir&&html`<${Btn} size="s" disabled=${!!busy} onClick=${()=>scan(dir.split('/').slice(0,-1).join('/'))}>上一層</${Btn}>`}
        </div>
        ${loc==='local'&&html`<small>只會列出一般文字筆記。鎖定內容、附件及複雜區塊不會送出。${dirs?'預覽時會檢查目錄內是否有同名檔案。':''}</small>`}
      </section>
      <${Search} value=${q} placeholder="尋找筆記" onInput=${filter}/>
      ${rows.length?html`<${List}>${rows.slice(0,size).map(row=>html`<${Row} key=${row.localId||row.path} title=${row.name}
        icon=${row.dir?'folder':'notepad'} sub=${row.dir?'開啟目錄':row.id?'已配對 · 預覽變更':'預覽對照'} onClick=${()=>{if(!busy)pick(row);}}/>`)}</${List}>`:
        html`<${Note}>${q?'沒有符合的名稱。':loc==='local'?'這裡還沒有能對照的文字筆記。':'此頁沒有可對照的內容。'}</${Note}>`}
      ${rows.length>size&&html`<${Btn} onClick=${()=>more(size+20)}>顯示更多</${Btn}>`}
      ${loc==='remote'&&remote?.cursor&&html`<${Btn} disabled=${!!busy} onClick=${()=>scan(dir,remote.cursor)}>下一頁</${Btn}>`}
    `}
    ${busy&&html`<div class="cs-row" role="status">${busy}${busy!=='套用中'&&html`<${Btn} size="s" onClick=${stop}>停止</${Btn}>`}</div>`}
    ${issue&&html`<${Note} tone="bad">${issue}</${Note}>`}
  </div>`;
}
export function Exchange({connId}){
  const pane=usePane(),list=connections.value.filter(c=>['memos','flomo','folder','webdav'].includes(c.service));
  const [id,select]=useState(connId||list[0]?.id),c=list.find(x=>x.id===id);
  return html`<${Page} title="筆記對照" back=${true} class="cs-page" actions=${html`<${Btn} size="s" icon="plug" onClick=${()=>pane.go('#/agents/services')}>管理連線</${Btn}>`}>
    ${list.length?html`<div class="cs-stack">
      <${Field} label="使用連線"><${Select} label="使用連線" value=${id} onChange=${select} options=${list.map(x=>({v:x.id,label:x.name,sub:serviceOf(x.service).name}))}/></${Field}>
      ${c&&html`<${Work} key=${JSON.stringify([c.id,c.config,c.allow])} c=${c}/>`}
    </div>`:html`<${Note}>請到管理連線加入 Obsidian 資料夾、WebDAV、Memos 或 Flomo。手機也能從筆記設定匯入 Markdown。</${Note}>`}
  </${Page}>`;
}
