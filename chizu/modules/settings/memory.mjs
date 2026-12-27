import { html, useState } from '../../core/lib.mjs';
import { me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { areaOf, readState, setRead, writeState, setWrite } from '../../core/privacy.mjs';
import { routeOf, titleOf, canLeave } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Section, List, Field, Area, Input, Select, Toggle, Btn, IconBtn, Row, Search, sheet, toast, confirm, menu, DateField, pickFiles, pickObject, useMore } from '../../core/ui.mjs';
import { host } from '../notes/memo.mjs';
import * as M from '../../ai/memory.mjs';

const visible = x => !!x && !x.locked && !x.secret && !x.deletedAt && !x.private && !x.encrypted;
const projects = () => store.all('project',{archived:false}).filter(visible);
const access = [['noPrompt','回答時引用'],['noSearch','記憶工具與語意搜尋'],['noShare','手動分享與匯出']];
const fail = e => toast(e.message, { tone:'bad' });
async function storeChecked(input,owner){
  if(owner!==me.peek().id)throw new Error(M.changed);
  const other=M.conflicts(input);
  if (other.length&&!(await confirm({title:'可能有衝突的記憶',text:other.map(o=>o.text).join('／'),ok:'停用舊的並儲存',cancel:'返回修改'})))return false;
  if(owner!==me.peek().id)throw new Error(M.changed);
  M.saveChecked(input,other);
  return true;
}
function forget(m){
  const owner=me.peek().id;
  try{
    const undo=M.forget(m);
    toast('已忘掉',{action:{label:'復原',run:()=>{
      try{
        if(owner!==me.peek().id)throw new Error(M.changed);
        if(!undo())toast('已復原，因有同主題記憶而暫時停用。');
      }catch(e){fail(e);}
    }}});
  }catch(e){fail(e);}
}
function edit(old = {}) {
  const owner=me.peek().id;
  sheet(({close}) => html`<${Editor} owner=${owner} old=${old} close=${close} />`, { title:old.id ? '修改記憶' : '新增記憶', icon:'brain' });
}
function Editor({old,close,owner}) {
  const [v,set] = useState({ type:'一般', ...old, tags:(old.tags||[]).join('、') });
  const patch = change => set(data => ({...data,...change}));
  const source = store.get(v.source), valid = visible(source)&&canLeave(source);
  if (owner!==me.value.id) return null;
  async function save() {
    try {
      const input = { ...v, ...M.prepare(v), at:v.at };
      if(!await storeChecked(input,owner))return;
      close(); toast('已儲存記憶');
    } catch(e) { fail(e); }
  }
  return html`<div class="cz-form">
    <${Field} label="記憶內容"><${Area} value=${v.text} auto rows=${3} maxlength="1500" onInput=${text=>patch({text})} /></${Field}>
    <${Field} label="記憶分類"><${Select} label="記憶分類" value=${v.type} options=${M.types} onChange=${type=>patch({type})} /></${Field}>
    <${Field} label="主題" hint="相同主題有新內容時會先問你。"><${Input} value=${v.key} onInput=${key=>patch({key})} /></${Field}>
    <${Field} label="標籤"><${Input} value=${v.tags} placeholder="用逗號分隔" onInput=${tags=>patch({tags})} /></${Field}>
    <${Field} label="資料夾"><${Input} value=${v.folder} onInput=${folder=>patch({folder})} /></${Field}>
    <${Field} label="專案"><${Select} label="專案" value=${v.project || ''} onChange=${project=>patch({project})}
      options=${[{v:'',label:'無'},...projects().map(o=>({v:o.id,label:titleOf(o)}))]} /></${Field}>
    <${Field} row label="到期日"><${DateField} label="到期日" value=${v.until} onChange=${until=>patch({until})} placeholder="長期" /></${Field}>
    <${Field} row label="私密記憶" hint="不交給模型、工具或起司罐匯出。"><${Toggle} label="私密記憶" on=${!!v.private} onChange=${value=>patch({private:value})} /></${Field}>
    ${!v.private&&html`<details class="se-memory-access"><summary>使用範圍</summary>
      ${access.map(([key,label])=>html`<${Field} key=${key} row label=${label}>
        <${Toggle} label=${label} on=${!v[key]} onChange=${value=>patch({[key]:!value})} />
      </${Field}>`)}
      <small class="cz-dim">停用或到期後，回答和記憶工具都無法讀取這條記憶。</small>
    </details>`}
    <${Field} label="記憶來源"><div class="cz-chips">
      ${valid && html`<${Btn} onClick=${()=>{ close(); go(routeOf(source)); }}>${titleOf(source)}</${Btn}>`}
      <${Btn} onClick=${async e=>{const o=await pickObject(e.currentTarget,{title:'記憶來源'});if(o)patch({source:o.id});}}>選擇來源</${Btn}>
      ${v.source&&!valid&&html`<span class="cz-dim">來源已移除或不可讀取</span>`}
      ${v.source && html`<${Btn} onClick=${()=>patch({source:null})}>移除</${Btn}>`}
    </div></${Field}>
    <${Btn} kind="primary" disabled=${!v.text?.trim()} onClick=${save}>儲存</${Btn}>
  </div>`;
}
async function chart(list) {
  const owner=me.peek().id;
  const {GraphView} = await import('../../graph/view.mjs');
  if(owner!==me.peek().id)return;
  try {M.verify(list);} catch(e){return fail(e);}
  const data = M.network(list);
  for (const o of projects()) if (list.some(m => m.project === o.id)) data.nodes.push({id:'project:'+o.id,title:titleOf(o),icon:'kanban'});
  data.edges = data.edges.filter(e => data.nodes.some(n=>n.id===e.from));
  sheet(() => html`<div style="height:65dvh"><${GraphView} ...${data} options=${{colorBy:'group',labels:true}} onOpen=${n=>{const m=list.find(x=>x.id===n.id);if(m)edit(m);}} /></div>`, { title:'記憶海圖',size:'l' });
}
async function transfer() {
  const owner=me.peek().id;
  const [file] = await pickFiles({accept:'.json,.md,.markdown'});
  if (!file) return;
  try {
    if (file.size > 4000000) throw new Error('檔案太大，請先分段。');
    const list = M.decode(await file.text(), !file.name.toLowerCase().endsWith('.json'));
    const {chooseMemories}=await import('./memory-pick.mjs');
    if(owner===me.peek().id)chooseMemories('import',list);
  } catch(e) { fail(e); }
}
async function pick(mode,rows,options) {
  const owner=me.peek().id;
  try {
    const picker=await import('./memory-pick.mjs');
    if(owner!==me.peek().id)throw new Error(M.changed);
    if(mode==='fromMemo')picker.fromMemo();else picker.chooseMemories(mode,rows,options);
  } catch(e) { fail(e); }
}
async function semantic(q,list) {
  const owner=me.peek().id;
  const {embedder}=await import('../../ai/embed.mjs'), p=embedder();
  if(!p)return toast('請先在模型中心設定向量模型。');
  if(!q.trim()||owner!==me.peek().id)return;
  let address;
  try {address=new URL(p.base).origin;} catch {return toast('請確認向量模型的服務網址。');}
  const valid=()=>owner===me.value.id&&readState(areaOf('mind'))!=='off'&&JSON.stringify(embedder())===JSON.stringify(p);
  await pick('vector',list,{destination:p.name+' · '+address+' · '+p.embedModel,query:q,valid,
    async run(rows) {
      const guard=()=>{if(!valid())throw new Error(M.changed);M.verify(rows,M.searchable);};
      try {
        const {embed}=await import('../../ai/providers.mjs');
        guard();
        const [a,...vecs]=await embed(p,[q,...rows.map(x=>x.text)],guard);
        guard();
        if(!a?.length||vecs.length!==rows.length||[a,...vecs].some(v=>v.length!==a.length||!v.every(Number.isFinite)))
          throw new Error('搜尋結果不完整，請再試一次。');
        const cos=b=>b.reduce((sum,x,i)=>sum+x*a[i],0)/(Math.hypot(...a)*Math.hypot(...b)||1);
        const top=rows.map((m,i)=>({m,score:cos(vecs[i])})).sort((a,b)=>b.score-a.score).slice(0,10);
        sheet(()=>{
          try{guard();}catch{return html`<p>${M.changed}</p>`;}
          return html`<${List}>${top.map(({m})=>html`<${Row} key=${m.id} title=${m.text} onClick=${()=>edit(m)} />`)}</${List}>`;
        },{title:'語意搜尋',privateArea:'mind'});
      }catch(e){fail(e);}
    }
  });
}
export function Memory() {
  const area = areaOf('mind'), on = readState(area)!=='off', all=M.memories();
  const [q,set] = useState(''), [type,choose]=useState('全部'), [show,reveal]=useState(false);
  const [status,setStatus]=useState('全部狀態');
  const allowed=m=>status==='全部狀態'||(status==='已到期'?M.expired(m):status==='已停用'?m.off:status==='私密記憶'?m.private:M.usable(m));
  const base=all.filter(m=>(show||!m.private)&&allowed(m)&&(type==='全部'||(m.type||'一般')===type));
  const list = M.relevant(q,base), [n,mark]=useMore(list.length);
  function more(e) {
    menu(e.currentTarget, [
      {label:'記憶海圖',icon:'network',disabled:!list.length,run:()=>chart(list)},
      {label:'語意搜尋',icon:'brain',disabled:!on || !q.trim(),run:()=>semantic(q,base)},
      {label:show?'隱藏私密記憶':'顯示私密記憶',icon:'shield-check',run:()=>{if(show&&status==='私密記憶')setStatus('全部狀態');reveal(!show);}},
      {label:'匯入記憶',icon:'file',run:transfer},
      ...(host()?[
        {label:'從餘溫備忘錄加入',icon:'notepad',run:()=>pick('fromMemo')},
        {label:'複製到餘溫備忘錄',icon:'copy',disabled:!list.some(M.shareable),run:()=>pick('memo',list)}
      ]:[]),
      ...[false,true].map(md=>({label:md?'匯出 Markdown':'匯出 JSON',icon:'download',disabled:!list.some(m=>!m.private&&!m.noShare),run:()=>pick(md?'md':'json',list)}))
    ]);
  }
  return html`<${Section} title="記憶" action=${html`<div class="cz-chips"><${Btn} size="s" icon="plus" onClick=${()=>edit()}>新增</${Btn}><${IconBtn} size="s" n="dots-three" label="記憶管理" onClick=${more}/></div>`}>
    <${List}>
    <${Field} row label="回答時使用記憶"><${Toggle} on=${on} label="回答時使用記憶" onChange=${v=>setRead(area,v?'allow':'off')} /></${Field}>
    ${on && html`<${Field} row label="聊天時自動記住" hint="只記你要求記住的事"><${Select} size="s" label="聊天時自動記住" value=${writeState(area)} options=${[{v:'allow',label:'直接記'},{v:'ask',label:'先問我'},{v:'off',label:'不記'}]} onChange=${v=>setWrite(area,v)} /></${Field}>`}
    <div class="cz-chips"><${Search} placeholder="搜尋記憶、資料夾或標籤" value=${q} onInput=${set}/></div>
    <div class="se-memory-filter">
      <${Select} size="s" value=${type} label="記憶分類" options=${['全部',...M.types]} onChange=${choose}/>
      <${Select} size="s" value=${status} label="記憶狀態" options=${['全部狀態','使用中','已停用','已到期',...(show?['私密記憶']:[])]} onChange=${setStatus}/>
      <small>${list.length} 條記憶</small>
    </div>
    ${list.slice(0,n).map(m=>html`<${Row} key=${m.id} title=${m.text} sub=${[m.private && '私密記憶',M.expired(m)&&'已到期',m.off&&'已停用',!m.private&&access.some(([k])=>m[k])&&'限制使用',m.type,m.folder,m.tags?.map(x=>'#'+x).join(' '),m.at&&fmtAgo(m.at)].filter(Boolean).join('・')}
      onClick=${()=>edit(m)} end=${html`<${Toggle} on=${!m.off && !M.expired(m) && !m.private} disabled=${!on||m.private||M.expired(m)} label=${`使用「${m.text.slice(0,40)}」`} onChange=${v=>storeChecked({...m,off:!v},me.peek().id).catch(fail)} />
      <${IconBtn} n="trash" label=${`忘掉「${m.text.slice(0,40)}」`} onClick=${()=>forget(m)}/>`} />`)}
    ${mark}
    </${List}>
  </${Section}>`;
}
