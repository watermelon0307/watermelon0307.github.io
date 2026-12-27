// 消費地圖只從手帳取點位。交易不帶位置，未標記的明細可從這裡補寫。
import {html,useRef,useState} from '../../core/lib.mjs';
import {tr} from '../../core/lang.mjs';
import {usePane} from '../../core/router.mjs';
import {store} from '../../core/store.mjs';
import {settings} from '../../core/settings.mjs';
import {titleOf} from '../../core/registry.mjs';
import {Btn,Icon,Search,Select,Seg} from '../../core/ui.mjs';
import * as L from './data.mjs';
import {books} from './split.mjs';
import {homePrice} from './short-price.mjs';
import {Photos} from './journal.mjs';
import {editStory} from './journal-lines.mjs';
import {RecordPages} from './records.mjs';
import {LocalAtlas,placeZoom} from './place-picker.mjs';
import {placeRows,placeTotals,normalPlace,pinKey} from './place-data.mjs';

const eligible=b=>L.readable(b)&&!b.locked&&!b.secret;
const match=(row,q)=>!q||[row.place,L.nameOf(row.e),row.e.shop].some(v=>normalPlace(v).includes(q));

function Area({m,book,all,at}){
  const [term,search]=useState(''),[chosen,set]=useState(''),[mode,change]=useState('');
  const pane=usePane(),map=useRef(),top=useRef(),scope=book?.id||null;
  const [from,to]=all?[null,null]:L.monthSpan(m);
  const expenses=L.pick({book:scope,from,to,type:'out'}).filter(e=>!L.isPoint(e.currency)&&(!e.bookId||eligible(store.get(e.bookId))));
  const pages=store.where('moneyday',d=>eligible(d)&&(!from||d.date>=from&&d.date<=to));
  const q=normalPlace(term);
  const rows=placeRows(expenses,pages,scope).filter(r=>match(r,q));
  const {points,amount,count,miss}=placeTotals(rows,L.inBase);
  const point=points.find(p=>p.id===chosen);
  const pending=rows.length-count;
  const tab=mode||(count?'marked':'empty');
  const list=tab==='empty'?rows.filter(r=>!r.pin):point?point.rows:rows.filter(r=>r.pin);
  const focus=(id,fly=false)=>{
    const p=points.find(x=>x.id===id);
    set(p?.id||'');change('marked');
    if(p&&fly)map.current?.flyTo(p.lat,p.lng,placeZoom(p));
    if(!p)map.current?.fit();
  };
  const switchMode=v=>{change(v);set('');map.current?.fit();};
  const goDay=r=>pane.go(at('journal',{book:r?r.scope:scope,day:r?.date}));
  const edit=row=>editStory(row.e,row.scope,Photos,!row.pin);
  const price=(n,lost,total)=>lost&&lost===total?'—':homePrice(n);
  return html`<div class="le-atlas-pair">
    <section class="le-card le-places-map" ref=${top}>
      <header>
        <div><small>${tr('已標記支出')} · ${L.base()}</small><b class="le-place-amount">${price(amount,miss,count)}</b></div>
        <div class="le-map-count"><span>${points.length} 個區域</span><small>${count} 筆</small></div>
      </header>
      ${miss>0&&html`<p class="le-warn">${miss} 筆缺匯率，未計入合計。</p>`}
      <${LocalAtlas} label="消費地圖" handle=${map} open=${id=>focus(id)} reset=${()=>set('')} selected=${point?.id}
        points=${points.map(p=>({id:p.id,lat:p.lat,lng:p.lng,title:p.title,tone:p.id===chosen?'caramel':'cheese'}))}/>
      ${!points.length&&html`<p class="cz-dim">${q?'沒有符合的標記。':'挑一筆支出，標記去過的地方。'}</p>`}
      ${points.length>0&&html`<div class="le-map-filter">
        <${Select} size="s" label="查看區域" value=${point?.id||''} onChange=${id=>focus(id,true)}
          options=${[{v:'',label:'所有區域'},...points.map(p=>({v:p.id,label:(p.names.size?p.title:tr(p.title))+' · '+tr(p.rows.length+' 筆')}))]}/>
        ${point&&html`<b>${price(point.amount,point.miss,point.rows.length)}</b>`}
      </div>`}
      <small class="cz-dim">依我的分攤額計算，未扣退款。只顯示自己標記的區域。</small>
    </section>
    <section class="le-card le-places-list">
      <header><h2>消費地點</h2><${Btn} kind="plain" size="s" icon="calendar-days" onClick=${()=>goDay()}>消費日曆</${Btn}></header>
      <${Search} value=${term} maxlength="80" placeholder="搜尋地點、商家或交易" aria-label="搜尋消費地點"
        onInput=${text=>{search(text);set('');change('');map.current?.fit();}}/>
      <${Seg} block size="s" label="地點篩選" value=${tab}
        options=${[{v:'marked',label:`已標記 ${count}`},{v:'empty',label:`未標記 ${pending}`}]} onChange=${switchMode}/>
      ${point&&html`<div class="le-place-current">
        <b><span translate=${point.names.size?'no':null}>${point.title}</span> · ${tr(point.rows.length+' 筆')}</b>
        <${Btn} kind="plain" size="s" icon="x" onClick=${()=>focus('')}>所有區域</${Btn}>
      </div>`}
      ${!list.length&&html`<div class="le-place-blank">
        <${Icon} n="map-pin"/>
        <p>${q?'沒有符合的交易。':!rows.length?'這段時間沒有支出。':tab==='marked'?'還沒有標記地點。':'支出都已標記。'}</p>
        ${q?html`<${Btn} size="s" onClick=${()=>{search('');switchMode(tab);}}>清除搜尋</${Btn}>`:
          rows.length?html`<${Btn} size="s" onClick=${()=>switchMode(tab==='marked'?'empty':'marked')}>${tab==='marked'?'看看未標記':'查看標記'}</${Btn}>`:
          html`<${Btn} size="s" onClick=${()=>goDay()}>到日曆補登</${Btn}>`}
      </div>`}
      <${RecordPages} key=${tab+'_'+chosen+'_'+q} list=${list} size=${30} bottom=${false}
        show=${items=>html`<div class="le-map-rows">${items.map(r=>{
          const e=r.e,name=L.nameOf(e);
          return html`<div class="le-place-row" key=${e.id}>
            <button type="button" class="le-place-open" onClick=${()=>goDay(r)}>
              <span><b translate=${e.title?'no':null}>${name}</b><small translate="no">${e.date}${e.shop&&e.shop!==name&&' · '+e.shop}</small></span>
              <b>${homePrice(L.mine(e),e.currency)}</b>
            </button>
            <div class="le-place-options">
              ${r.pin?html`<button type="button" class="le-pin-label" aria-label=${'在地圖查看 '+(r.place||name)}
                onClick=${()=>{focus(pinKey(r.pin),true);top.current?.scrollIntoView({block:'nearest'});}}>
                <${Icon} n="map-pin"/><span translate=${r.place?'no':null}>${r.place||'手動標記'}</span>
              </button>`:html`<small translate="no">${r.place}</small>`}
              <${Btn} kind="plain" size="s" icon=${r.pin?'pencil-line':'map-pin'} aria-label=${(r.pin?'編輯':'標記')+name+'地點'} onClick=${()=>edit(r)}>
                ${r.pin?'編輯心得':'標記地點'}
              </${Btn}>
            </div>
          </div>`;})}</div>`}/>
    </section>
  </div>`;
}
export function SpendingMap({m,query,at}){
  const pane=usePane();
  if(L.veiled())return html`<section class="le-card le-place-blank">
    <${Icon} n="eye-off"/><p>隱藏金額時也會收起地點。</p>
    <${Btn} onClick=${()=>settings.set('ledger.veil',false)}>顯示金額</${Btn}>
  </section>`;
  const available=books().filter(eligible),book=available.find(b=>b.id===query.book),all=query.span==='all';
  if(query.book&&!book)return html`<section class="le-card">
    <p>找不到這本帳，或是帳本已上鎖。</p>
    <${Btn} onClick=${()=>pane.go(at('map'),{replace:true})}>我的收支</${Btn}></section>`;
  const go=(bookId,span)=>pane.go(at('map',{book:bookId,span:span==='all'?'all':''}),{replace:true});
  return html`<div class="le-main le-spend-map">
    <div class="le-map-filter">
      <${Select} size="s" label="帳本" value=${book?.id||''} onChange=${id=>go(id,query.span)}
        options=${[{v:'',label:'我的收支'},...available.map(b=>({v:b.id,label:titleOf(b)}))]}/>
      <${Seg} size="s" label="地圖期間" value=${all?'all':'month'} onChange=${span=>go(query.book,span)}
        options=${[{v:'month',label:'單月'},{v:'all',label:'全部'}]}/>
    </div>
    <${Area} key=${[m,query.book,query.span].join('|')} m=${m} book=${book} all=${all} at=${at}/>
  </div>`;
}
