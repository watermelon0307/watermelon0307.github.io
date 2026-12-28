import {exportLedger,action,openSafe} from './deferred.mjs';
import {html,useState,useRef} from '../../core/lib.mjs';
import {settings} from '../../core/settings.mjs';
import {usePane} from '../../core/router.mjs';
import {Icon,IconBtn,Btn,Empty,Search,Input,Field,Seg,Row,List,confirm,toast,useSort,moveIn,menu,sheet} from '../../core/ui.mjs';
import {openEntry} from './form.mjs';
import {openScan,openBatch} from './capture.mjs';
import {shut} from './lock.mjs';
import {smart} from './navigation.mjs';
import {checkedLabel} from './bank-model.mjs';
import {maxPins,arrange,groupsOf,matchingIds,toolById} from './tool-list.mjs';

const openUtility=action(()=>import('./utilities.mjs'),'openUtility');
const layout=()=>arrange(settings.get('ledger.toolkit'));
const change=patch=>{if(!shut())settings.set('ledger.toolkit',arrange({...layout(),...patch}));};
const utilities=new Set(['calculator','exchange','discount','unit','work']);

function launch({id,route},go){
  if(shut())return;
  if(utilities.has(id))return openUtility(id);
  switch(id){
    case 'add':return openEntry();
    case 'scan':return openScan('photo');
    case 'move':return openEntry({type:'move'});
    case 'batch':return openBatch([]);
    case 'voice':return smart('voice');
    case 'safe':return openSafe();
    case 'export':return exportLedger();
    case 'genesis':return go(null);
    default:return go(...route);
  }
}
function useGo(at){
  const pane=usePane();
  return (tab,args)=>pane.go(tab?at(tab,args):'#/genesis');
}

export function QuickTools({at}){
  const go=useGo(at),{pins}=layout();
  return html`<div class="le-quick le-favourites" role="group" aria-label="常用工具">
    ${pins.map(id=>{
      const tool=toolById.get(id);
      return html`<button type="button" class=${id==='add'?'is-add':''} key=${id} onClick=${()=>launch(tool,go)}>
        <i><${Icon} n=${tool.icon}/></i><span>${tool.short}</span>
      </button>`;
    })}
    <button type="button" onClick=${()=>go('toolbox')}><i><${Icon} n="layout-grid"/></i><span>全部工具</span></button>
  </div>`;
}

function pin(tool,target){
  const {pins,hidden}=layout(),id=tool.id;
  if(pins.includes(id)){change({pins:pins.filter(k=>k!==id)});return;}
  const add=next=>{change({pins:next,hidden:hidden.filter(k=>k!==id)});toast('已將「'+tool.short+'」釘選到首頁');};
  if(pins.length===maxPins){
    return menu(target,pins.map(key=>({label:toolById.get(key).short,icon:toolById.get(key).icon,
      run:()=>add(pins.map(k=>k===key?id:k))})),{title:'首頁已滿，選擇要換下的捷徑'});
  }
  add([...pins,id]);
}

function place(tool){
  function Folder({close}){
    const {folders}=layout(),all=[...new Set(Object.values(folders))];
    const [value,set]=useState(folders[tool.id]||''),[issue,warn]=useState('');
    function save(raw){
      try{
        const name=checkedLabel(raw).trim();
        change({folders:{...layout().folders,[tool.id]:name}});
        close();
      }catch(e){warn(e.message);}
    }
    return html`<form class="le-form" onSubmit=${e=>{e.preventDefault();save(value);}}>
      <${Field} label="資料夾名稱"><${Input} aria-label="資料夾名稱" value=${value} maxlength="16" placeholder="例如　出國旅行" onInput=${set}/></${Field}>
      ${all.length>0&&html`<div class="le-acts">${all.map(name=>html`<${Btn} key=${name} size="s" onClick=${()=>set(name)} icon="folder">${name}</${Btn}>`)}</div>`}
      <p class="cz-dim">選擇現有資料夾或輸入新名稱。移出最後一個工具時會收起空資料夾。</p>
      ${issue&&html`<p role="alert">${issue}</p>`}
      <footer><${Btn} kind="plain" onClick=${()=>save('')}>回原分類</${Btn}><span class="sp"/><${Btn} kind="primary" type="submit" disabled=${!value.trim()}>移到資料夾</${Btn}></footer>
    </form>`;
  }
  return sheet(Folder,{title:'整理「'+tool.name+'」',size:'s'});
}

function PinButton({tool,pinned}){
  return html`<${IconBtn} n=${pinned?'pin-off':'pin'} label=${(pinned?'取消釘選':'釘選')+tool.name} on=${pinned} onClick=${e=>pin(tool,e.currentTarget)}/>`;
}

function ToolMatches({ids,config,go}){
  return html`<section class="le-card le-tool-matches">
    <h2 role="status">找到 ${ids.length} 個工具</h2>
    <${List}>${ids.map(id=>{
      const t=toolById.get(id),folder=config.folders[id];
      return html`<${Row} key=${id} icon=${t.icon} title=${t.name} sub=${folder?folder+' · '+t.hint:t.hint}
        onClick=${()=>launch(t,go)} end=${html`<${PinButton} tool=${t} pinned=${config.pins.includes(id)}/>`}/>`;
    })}</${List}>
  </section>`;
}

function SortList({ids,field,config}){
  const ref=useRef();
  const reorder=(id,index)=>{
    if(field==='pins')return change({pins:moveIn(ids,id,index)});
    // 搜尋時只交換符合的項目，其他工具保持原位。
    const next=moveIn(ids,id,index);let i=0;
    change({order:config.order.map(k=>ids.includes(k)?next[i++]:k)});
  };
  useSort(ref,{handle:'.le-tool-handle',onSort:({id,index})=>reorder(id,index)});
  return html`<div class="le-sort-tools" data-list=${field} ref=${ref}>
    ${ids.map((id,i)=>{
      const t=toolById.get(id),pinned=config.pins.includes(id),hidden=config.hidden.includes(id);
      const move=e=>menu(e.currentTarget,[
        i&&{label:'往上移',icon:'arrow-up',run:()=>reorder(id,i-1)},
        i<ids.length-1&&{label:'往下移',icon:'arrow-down',run:()=>reorder(id,i+1)},
        field!=='pins'&&{label:'移到資料夾',icon:'folder',run:()=>place(t)},
        field!=='pins'&&{label:hidden?'顯示工具':'隱藏工具',icon:hidden?'eye':'eye-off',run:()=>change({hidden:hidden?config.hidden.filter(k=>k!==id):[...config.hidden,id]})}
      ].filter(Boolean),{title:t.name});
      return html`<div data-id=${id} key=${id} class=${hidden?'is-hidden':''}>
        <span class="le-tool-handle" aria-hidden="true"><${Icon} n="grip-vertical"/></span>
        <div><b>${t.name}</b>${field!=='pins'&&html`<small>${hidden?'已隱藏 · ':''}${config.folders[id]||t.group}</small>`}</div>
        <${PinButton} tool=${t} pinned=${pinned}/>
        <${IconBtn} n="dots-three" label=${'整理'+t.name} onClick=${move}/>
      </div>`;
    })}
  </div>`;
}

export function Toolbox({at}){
  const [q,setQ]=useState(''),[mode,setMode]=useState('browse');
  const go=useGo(at),config=layout(),searching=!!q.trim();
  const matches=matchingIds(config,q);
  const ids=mode==='browse'?matches.filter(id=>!config.hidden.includes(id)):matches;
  const reset=async()=>{if(await confirm({title:'回到預設排列？',text:'移除工具資料夾，重設捷徑、排序和隱藏項目。所有財務資料會保留。',ok:'重設排列'})&&!shut())settings.set('ledger.toolkit',undefined);};
  const search=html`<${Search} value=${q} placeholder="搜尋工具、用途或資料夾" onInput=${setQ}/>`;
  const empty=html`<${Empty} icon="search" title="找不到符合的工具"
    text=${mode==='browse'?'也可以到「整理」查看隱藏的工具。':'試試「照片卡面」、「收據」或「待繳」。'}
    action=${searching&&html`<${Btn} onClick=${()=>setQ('')}>清除搜尋</${Btn}>`}/>`;
  return html`<div class="le-toolbox le-main">
    <${Seg} label="工具箱模式" value=${mode} block onChange=${setMode} options=${[{v:'browse',label:'全部工具'},{v:'sort',label:'整理'},{v:'pins',label:'首頁捷徑'}]}/>
    ${mode!=='pins'&&search}
    ${mode==='browse'?(!ids.length?empty:searching?html`<${ToolMatches} ids=${ids} config=${config} go=${go}/>`:
      groupsOf(config).map(g=>html`<details key=${g.key} class="le-card le-tool-group" open=${!g.folder}>
      <summary>${g.folder&&html`<${Icon} n="folder"/>`}${g.name} <small>${g.items.length}</small></summary>
      <div>${g.items.map(t=>html`<button type="button" key=${t.id} onClick=${()=>launch(t,go)}>
        <i><${Icon} n=${t.icon}/></i><span>${t.name}</span>
      </button>`)}</div>
    </details>`)):html`
      <section class="le-card">
        <header><h2>${mode==='pins'?'已釘選 '+config.pins.length+' / '+maxPins:'排列與顯示'}</h2><${Btn} kind="plain" size="s" onClick=${reset}>恢復預設</${Btn}></header>
        <p class="cz-dim">按住左側拖曳，或點右側選單移動。${mode==='pins'?'可在「整理」釘選其他工具。「全部工具」會保留在首頁。':'同分類內依這裡的順序排列。隱藏工具也會取消釘選。'}</p>
        ${mode==='pins'?html`<${SortList} key="pins" field="pins" ids=${config.pins} config=${config}/><${Btn} icon="pin" onClick=${()=>setMode('sort')}>選擇首頁工具</${Btn}>`:
          ids.length?html`<${SortList} key="all" field="order" ids=${ids} config=${config}/>`:empty}
      </section>
    `}
  </div>`;
}
