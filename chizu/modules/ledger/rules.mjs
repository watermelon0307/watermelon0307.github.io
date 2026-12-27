import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {usePane} from '../../core/router.mjs';
import {today} from '../../core/time.mjs';
import {Btn,Input,Field,DateField,Select,sheet,toast,confirm,Toggle,useMore} from '../../core/ui.mjs';
import {bookShut,shut} from './lock.mjs';
import {books} from './split.mjs';
import {events,operations,actionsFor,saveRule,listRules,previewRule,applyRule,suggestions,suggests,setSuggestion,skipToday} from './rule-data.mjs';
import {origins} from './review-data.mjs';
import * as L from './data.mjs';

const options=map=>Object.entries(map).map(([v,label])=>({v,label}));
const choices=[
  {title:'整理電子收據',event:'pending',source:'mail',action:'tag',label:'電子收據'},
  {title:'每月房租',event:'monthly',action:'draft',day:1,subject:'房租'},
  {title:'續費前提醒',event:'renew',action:'show',lead:7},
  {title:'銀行流水分類',event:'pending',source:'bank',action:'change'},
  {title:'月末收支',event:'monthEnd',action:'show'}
];
const alert=e=>toast(e.message,{tone:'warn'});
const canShow=r=>!shut()&&(!r?.bookId||L.editable(r));
const summary=r=>{
  const criteria=[r.source&&origins[r.source],r.account&&L.accOf(r.account)?.title,r.shop&&'商家 '+r.shop,
    r.tag&&'標籤 '+r.tag,r.category&&L.catOf(r.category,r.type).name,r.min!=null&&'至少 '+L.fmt(r.min),r.max!=null&&'至多 '+L.fmt(r.max),
    r.event==='monthly'&&'每月 '+r.day+' 日',r.event==='renew'&&'未來 '+r.lead+' 天'].filter(Boolean);
  return [events[r.event],...criteria,operations[r.action]+(r.action==='change'?'「'+L.catOf(r.assign,r.type).name+'」':r.action==='tag'?'「'+r.label+'」':'')].join(' · ');
};
function Editor({close,value}){
  const [v,set]=useState({type:'out',event:'pending',action:'tag',lead:7,day:1,...value});
  const patch=part=>set(old=>({...old,...part})),op=actionsFor(v.event);
  const field=(key,label,props={})=>html`<${Field} label=${label}><${Input} value=${v[key]??''} aria-label=${label}
    maxlength="50" onInput=${n=>patch({[key]:n})} ...${props}/></${Field}>`;
  const pick=(key,label,list,more)=>html`<${Field} row label=${label}><${Select} size="s" label=${label}
    options=${list} value=${v[key]||''} onChange=${n=>patch({[key]:n,...more?.(n)})}/></${Field}>`;
  const submit=e=>{
    e.preventDefault();
    try{
      if(value?.id&&value.version!==store.get(value.id)?.version)throw Error('規則有更新，請重新開啟。');
      saveRule(v,value?.id);close();toast('規則已儲存，請試跑查看結果。',{undo:true});
    }catch(e){alert(e);}
  };
  const cats=L.cats(v.type).map(o=>({v:o.id,label:o.name}));
  const single=books().filter(b=>b.solo&&!bookShut(b)&&b.role!=='view');
  const conditional=['pending','entries'].includes(v.event);
  if(!canShow(v)||L.veiled())return html`<p>請先解鎖並顯示金額。</p>`;
  return html`<form class="le-form le-rule-editor" onSubmit=${submit}>
    ${field('title','規則名稱')}
    ${pick('event','處理對象',options(events).filter(o=>!value?.bookId||o.v!=='renew'),event=>({
      action:actionsFor(event)[0],source:'',account:'',bookId:event==='renew'?null:v.bookId
    }))}
    ${v.event!=='renew'&&!value?.id&&single.length>0&&pick('bookId','指定帳本',[{v:'',label:'個人紀錄'},...single.map(b=>({v:b.id,label:b.title}))],()=>({account:''}))}
    ${(conditional||v.event==='monthly')&&pick('type','收支方向',options({out:'支出',in:'收入'}),()=>({category:'',assign:''}))}
    ${v.event==='pending'&&pick('source','帳單來源',[{v:'',label:'全部來源'},...options(origins)])}
    ${v.event!=='monthEnd'&&!store.get(v.bookId)?.financeProject&&pick('account','指定帳戶',[{v:'',label:v.event==='monthly'?'不指定':'所有帳戶'},...L.accounts()
      .filter(a=>!L.isPoint(a.currency)&&a.type!=='due').map(a=>({v:a.id,label:a.title}))])}
    ${conditional&&html`<p class="cz-dim">下列條件必須同時符合。留空就不限，金額以 ${L.base()} 計算。</p>
      <div class="le-fields">${field('min','最低金額',{inputmode:'decimal'})}${field('max','最高金額',{inputmode:'decimal'})}
        ${field('shop','商家包含')}${field('tag','已有標籤')}</div>
      ${pick('category','原本分類',[{v:'',label:'不限'},...cats])}`}
    ${v.event==='monthly'&&html`<div class="le-fields">${field('day','每月幾號',{inputmode:'numeric',maxlength:2})}
      ${field('amount','金額（'+L.base()+'）',{inputmode:'decimal'})}</div>${field('subject','帳單名稱')}
      <p class="cz-dim">該月沒有這一天時，使用月底。只建立草稿，入帳前仍需確認。</p>`}
    ${v.event==='renew'&&field('lead','未來幾天內續費（0 至 90 天）',{inputmode:'numeric',maxlength:2})}
    ${op.length>1?pick('action','符合時',op.map(k=>({v:k,label:operations[k]}))):html`<p>${operations[op[0]]}</p>`}
    ${['change','draft'].includes(v.action)&&pick('assign','套用分類',[{v:'',label:'請選擇'},...cats])}
    ${v.action==='tag'&&field('label','新標籤')}
    <footer><${Btn} onClick=${()=>close()}>取消</${Btn}><span class="sp"/><${Btn} type="submit" kind="primary">儲存規則</${Btn}></footer>
  </form>`;
}
const edit=value=>sheet(({close})=>html`<${Editor} close=${close} value=${value}/>`,{title:value?.id?'修改規則':'新增規則',icon:'workflow',size:'s'});

function Preview({snapshot,close,at}){
  const {rows,r,date,warn}=snapshot,pane=usePane(),isDraft=r.action==='draft',report=r.action==='show';
  const [n,more]=useMore(rows.length,50),[ids,set]=useState(()=>new Set(rows.slice(0,500).map(x=>x.id)));
  if(!canShow(r)||L.veiled())return html`<p>請先解鎖並顯示金額。</p>`;
  const flip=id=>{const next=new Set(ids);if(!next.delete(id))next.add(id);set(next);};
  const run=async()=>{
    if(!await confirm({title:'確認套用規則？',text:'將處理 '+ids.size+' 筆。'+(isDraft?'請至待確認中心核對。':'可在完成後復原這次修改。'),ok:'確認套用'}))return;
    try{
      if(L.veiled())return;
      const count=applyRule(snapshot,ids);close();
      toast('已處理 '+count+' 筆',{undo:true});
      if(isDraft)pane.go(at('review'));
    }catch(e){alert(e);close();}
  };
  const total=L.total(rows);
  return html`<div class="le-form le-rule-preview">
    <p class="cz-dim">${date} · ${summary(r)}</p>
    ${warn&&html`<p role="status">${warn}</p>`}
    ${rows.length===0?html`<p>沒有需要處理的帳單。</p>`:html`
      ${report&&r.event==='monthEnd'&&html`<dl class="le-pairs">
        <div><dt>收入</dt><dd>${L.fmt(total.in)}</dd></div><div><dt>支出</dt><dd>${L.fmt(total.out)}</dd></div>
        <div><dt>結餘</dt><dd>${L.fmt(total.net)}</dd></div></dl>
        ${total.miss>0&&html`<p class="cz-dim">缺少匯率的 ${total.miss} 筆沒有計入。</p>`}`}
      ${!report&&!isDraft&&html`<div class="le-acts">
        <${Btn} size="s" onClick=${()=>set(new Set())}>取消全選</${Btn}>
        <${Btn} size="s" onClick=${()=>set(new Set(rows.slice(0,500).map(x=>x.id)))}>${rows.length>500?'選前 500 筆':'全部選取'}</${Btn}>
      </div>`}
      <div>${rows.slice(0,n).map(x=>html`<div key=${x.id||date} class="le-row is-still">
        <span class="le-row-t"><b>${L.nameOf(x)}</b><small>${x.next||x.date} · ${L.catOf(x.category,x.type).name}</small></span>
        <b>${L.fmt(x.amount,x.currency)}</b>
        ${!isDraft&&!report&&html`<${Toggle} on=${ids.has(x.id)} onChange=${()=>flip(x.id)} label=${'選取'+L.nameOf(x)}/>`}
      </div>`)}${more}</div>`}
    <footer><${Btn} onClick=${()=>close()}>關閉</${Btn}><span class="sp"/>
      ${!report&&rows.length>0&&html`<${Btn} kind="primary" onClick=${run} disabled=${!ids.size||ids.size>500}>套用 ${ids.size} 筆</${Btn}>`}
    </footer>
  </div>`;
}
export function Rules({at}){
  const [date,change]=useState(today()),rows=listRules(),pane=usePane(),matches=suggestions();
  const view=snapshot=>sheet(({close})=>html`<${Preview} snapshot=${snapshot} close=${close} at=${at}/>`,
    {title:snapshot.r.title+(snapshot.suggested?' · 今日建議':' · 試跑結果'),size:'s',icon:'workflow'});
  const preview=r=>{
    try{
      const snapshot=previewRule(r.id,date);
      view(snapshot);
    }catch(e){alert(e);}
  };
  const remove=async r=>{
    if(await confirm({title:'刪除這條規則？',text:'已套用的變更與帳單會保留。',ok:'刪除',danger:true})&&L.editable(store.get(r.id))){
      store.remove(r.id,{label:'刪除規則'});toast('已移到回收站',{undo:true});
    }
  };
  return html`<div class="le-main le-rules">
    <section class="le-card">
      <header><h2>我的財務規則</h2><${Btn} icon="plus" kind="primary" disabled=${L.veiled()} onClick=${()=>edit()}>新增規則</${Btn}></header>
      <p class="cz-dim">開啟「顯示建議」後，進入錢包就會比對條件。變更由你確認，不會在背景執行或扣款。</p>
      ${L.veiled()?html`<p>請先顯示金額再編輯或試跑。</p>`:html`<${Field} row label="試跑日期">
        <${DateField} label="試跑日期" value=${date} onChange=${change} clear=${false}/></${Field}>
        <div class="cz-chips">${choices.map(x=>html`<button key=${x.event+x.title} type="button" class="cz-chip" onClick=${()=>edit(x)}>${x.title}</button>`)}</div>`}
    </section>
    ${matches.length>0&&html`<section class="le-card le-rule-matches">
      <header><h2>今日建議</h2><small>${today()}</small></header>
      ${matches.map(x=>html`<div class="le-acts" key=${x.id}>
        <span class="sp">${x.r.title} · ${x.rows.length} 筆</span>
        <${Btn} size="s" kind="plain" onClick=${()=>skipToday(x.id)}>今天略過</${Btn}>
        <${Btn} size="s" onClick=${()=>view(x)}>查看建議</${Btn}>
      </div>`)}
    </section>`}
    ${rows.map(r=>html`<section class="le-card" key=${r.id}>
      <header><h2>${r.title}</h2><${Btn} icon="play" disabled=${L.veiled()} onClick=${()=>preview(r)}>試跑</${Btn}></header>
      <${Field} row label="顯示建議" hint=${r.event==='monthEnd'?'帳務月的最後一天':r.event==='monthly'?'本月指定日期起':'有符合條件的資料時'}>
        <${Toggle} label=${r.title+' · 顯示建議'} on=${suggests(r.id)} disabled=${L.veiled()} onChange=${on=>setSuggestion(r.id,on)}/>
      </${Field}>
      <p>${summary(r)}</p><p class="cz-dim">${store.get(r.bookId)?.title||'個人紀錄'}${r.lastRun&&' · 上次處理 '+r.lastRun.count+' 筆'}</p>
      <div class="le-acts"><${Btn} size="s" disabled=${L.veiled()} onClick=${()=>edit(r)}>修改規則</${Btn}><${Btn} size="s" kind="plain" onClick=${()=>remove(r)}>刪除規則</${Btn}></div>
    </section>`)}
    <div class="le-acts"><${Btn} onClick=${()=>pane.go(at('audit'))}>操作歷史</${Btn}><${Btn} onClick=${()=>pane.go(at('review'))}>待確認帳單</${Btn}></div>
  </div>`;
}
