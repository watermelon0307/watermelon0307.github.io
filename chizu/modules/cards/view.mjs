import { html,useState,useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { toISO,fmtRelDay,fmtDate,fmtShort,hm,toDate } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { isOn } from '../../core/registry.mjs';
import { Page,Btn,Icon,IconBtn,Empty,Search,Seg,menu,download,useNow } from '../../core/ui.mjs';
import { error } from '../living/common.mjs';
import { fold,tabs,filterCards } from './model.mjs';
import { shelf,url,getCard,stamp,check } from './data.mjs';
import { deckForm,cardForm,removeOne,expense } from './edit.mjs';
import { Study,Detail,Star,dueLabel } from './study.mjs';
import { importCards } from './import.mjs';

const counts=(all,key)=>all.reduce((n,p)=>n+(typeof p[key]==='number'?p[key]:p[key].length),0);
function IndexCards(){
  return html`<svg class="fc-art" viewBox="0 0 168 112" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g stroke="currentColor" stroke-width="1.7">
      <rect x="8" y="25" width="122" height="74" rx="11" fill="var(--fc-mint)"/>
      <rect x="16" y="16" width="124" height="76" rx="11" fill="var(--fc-bloom)"/>
      <rect x="24" y="7" width="126" height="78" rx="11" fill="var(--surface)"/>
      <path d="M49 8v76" stroke="var(--fc-pink)"/>
      <path d="M36 29h2m-2 17h2m-2 17h2" stroke-width="5"/>
      <path d="M61 28h52m-52 14h72m-72 14h38m-38 14h29" opacity=".36"/>
      ${settings.get('mascot.show',true)&&html`<g>
      <path d="M105 74c0-7 1-16 3-20s11 4 14 6a35 35 0 0 1 19 0c4-3 12-10 14-6 2 5 2 15 3 20 4 18-8 24-27 24-18 0-30-5-26-24Z" fill="var(--fc-gold)"/>
      <path d="M124 60l1 6m6-7v7m6-6-1 6M115 78v1m31-1v1m-20 3q2 5 5 0 3 5 5 0"/>
      <path d="M120 99v-2a7 7 0 1 0-14 0v2q2 7 14 0Zm36 0v-2a7 7 0 1 0-14 0v2q2 7 14 0Z" fill="var(--surface)"/>
      </g>`}
    </g></svg>`;
}
function Week({days}){
  const max=Math.max(2,...days.map(d=>d.count));
  return html`<figure class="fc-week"><figcaption><b>七日到期</b><small>不含新卡</small></figcaption>
    <ol>${days.map((d,i)=>html`<li key=${d.date}><b>${d.count}</b>
      <i style=${{height:(d.count/max)*44+3+'px'}}/><small title=${d.date}>
        ${i?html`<time datetime=${d.date}><span class="fc-date">${fmtShort(d.date)}</span>
          <span class="fc-day">${d.date.endsWith('-01')?fmtShort(d.date):Number(d.date.slice(-2))}</span></time>`:'今天'}
      </small></li>`)}</ol>
  </figure>`;
}
function Intro({create,open}){
  return html`<div class="fc-intro"><${IndexCards}/><h2>建立第一個卡組</h2>
    <p>把單字、課堂重點或常忘的細節寫在卡片上。每次翻面後自己評分，芝芝會依照記得的程度排好下次複習。</p>
    <div class="lv-row"><${Btn} icon="plus" kind="primary" onClick=${create}>建立卡組</${Btn}>
      <${Btn} icon="upload" onClick=${()=>importCards({open})}>批量製卡</${Btn}></div>
    ${isOn('notes')&&html`<${Btn} kind="plain" icon="note" onClick=${()=>importCards({open,start:'note'})}>從筆記製卡</${Btn}>`}
  </div>`;
}
function Summary({plans,deck,go}){
  const due=counts(plans,'due'),reviewed=counts(plans,'reviewed'),fresh=counts(plans,'newDue');
  const days=plans[0].days.map((d,i)=>({date:d.date,count:plans.reduce((s,p)=>s+p.days[i].count,0)}));
  const later=plans.map(p=>p.later).filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b))[0];
  return html`<section class="fc-summary" data-tone=${deck?.color||'cheese'}>
    <div><small>${deck?'每日新卡 '+deck.perDay+' 張':fmtDate(new Date())}</small>
      <h2>${due?'待複習 '+due+' 張':'目前沒有待複習的卡片'}</h2>
      <small class="fc-status">${due>0&&html`<span>舊卡 ${due-fresh} 張</span><span>新卡 ${fresh} 張</span>`}<span>今天已看 ${reviewed} 張</span></small>
      ${!due&&later&&html`<small>下次複習 · ${fmtRelDay(later)} ${hm(toDate(later))}</small>`}
      <div class="lv-row">${due>0&&html`<${Btn} kind="primary" icon="play" onClick=${()=>go(url(deck)+'?mode=review')}>開始複習</${Btn}>`}
        <${Btn} icon="repeat" disabled=${!plans.some(p=>p.cards.some(c=>!c.suspended))} onClick=${()=>go(url(deck)+'?mode=practice')}>自由練習</${Btn}></div>
    </div>
    <${Week} days=${days}/>
  </section>`;
}
function Shelf({plans,open,create,go}){
  const [q,find]=useState('');
  if(!plans.length)return html`<${Intro} create=${create} open=${open}/>`;
  const results=plans.filter(p=>fold(p.deck.title+' '+p.deck.desc).includes(fold(q))||filterCards(p,q,0).length>0);
  return html`<${Summary} plans=${plans} go=${go}/>
    <header class="lv-row"><h2>我的卡組</h2><span class="sp"/>
      <${Btn} icon="upload" size="s" onClick=${()=>importCards({open})}>批量製卡</${Btn}></header>
    <${Search} aria-label="搜尋卡組或卡片" value=${q} onInput=${find} placeholder="搜尋卡組或卡片"/>
    <div class="fc-decks">${results.map(({deck,cards,due,fresh})=>html`
      <button type="button" key=${deck.id} class="fc-deck" data-tone=${deck.color} onClick=${()=>open(deck)}>
        <header><${Icon} n="cards-three"/><small>共 ${cards.length} 張卡</small><span class="sp"/>
          ${due.length>0&&html`<b>待複習 ${due.length}</b>`}</header>
        <strong translate="no">${deck.title}</strong>${deck.desc&&html`<small translate="no" class="fc-desc">${deck.desc}</small>`}
        <footer><small>已學 ${cards.filter(c=>c.srs?.lastReview).length} 張 · 新卡 ${fresh} 張</small><${Icon} n="caret-right"/></footer>
      </button>`)}
    </div>
    ${!results.length&&html`<${Empty} icon="cards" title="沒有符合的卡組"/>`}`;
}
const fileNames={csv:'CSV',tsv:'TSV',json:'JSON'};
async function exportSet(deck,format){
  const owner=stamp();
  try{
    const {exportCards}=await import('./exchange.mjs');
    check(owner);
    const p=shelf(undefined,null,deck.id)[0];
    if(!p?.cards.length)return;
    const name=p.deck.title.replace(/[\\/:?"*<>|]/g,'-');
    download(exportCards(p.cards,format),name+'.'+format,format==='json'?'application/json':format==='csv'?'text/csv;charset=utf-8':'text/tab-separated-values;charset=utf-8');
  }catch(e){error(e);}
}
function Deck({plan:p,go}){
  const {deck,cards}=p,[q,find]=useState(''),[tab,tabTo]=useState(0),[limit,more]=useState(40);
  const matches=filterCards(p,q,tab);
  const settings=e=>menu(e.currentTarget,[
    {label:'卡組設定',icon:'gear-six',run:()=>deckForm(null,deck)},
    isOn('notes')&&{label:'從筆記製卡',icon:'note',run:()=>importCards({deck,start:'note'})},
    isOn('ledger')&&{label:'學習支出',icon:'wallet',run:()=>expense(deck)},
    cards.length>0&&{label:'匯出卡片',icon:'download',sub:Object.keys(fileNames).map(f=>({label:fileNames[f],run:()=>exportSet(deck,f)}))},
    '-',{label:'移除卡組',icon:'trash',danger:true,run:()=>removeOne(deck,()=>go('#/cards'))}
  ],{title:deck.title});
  return html`<${Page} title=${html`<span translate="no">${deck.title}</span>`} back=${()=>go('#/cards')} actions=${html`<${IconBtn} n="dots-three" label="卡組選單" onClick=${settings}/>`}>
    <div class="lv-body fc-home">
      ${deck.desc&&html`<p translate="no" class="fc-desc">${deck.desc}</p>`}
      ${cards.length>0&&html`<${Summary} plans=${[p]} deck=${deck} go=${go}/>`}
      <div class="lv-row">
        <${Btn} icon="plus" kind=${cards.length?'soft':'primary'} onClick=${()=>cardForm(deck)}>新增卡片</${Btn}>
        <${Btn} icon="upload" onClick=${()=>importCards({deck})}>批量製卡</${Btn}>
        ${isOn('notes')&&!cards.length&&html`<${Btn} icon="note" kind="plain" onClick=${()=>importCards({deck,start:'note'})}>從筆記製卡</${Btn}>`}
      </div>
      ${!cards.length?html`<div class="fc-intro"><${IndexCards}/><h2>準備第一張卡片</h2><p>正面放問題，背面寫答案。也可以直接貼一份雙欄清單。</p></div>`:html`
        <${Search} value=${q} placeholder="搜尋正面、背面或提示" onInput=${v=>{find(v);more(40);}}/>
        <${Seg} label="篩選卡片" value=${tab} options=${tabs.map((label,v)=>({v,label}))} onChange=${v=>{tabTo(v);more(40);}}/>
        <div class="lv-list fc-list">${matches.slice(0,limit).map(c=>html`
          <div class="lv-line" key=${c.id}>
            <button type="button" class="lv-open" onClick=${()=>go(url(deck,c))}>
              <span><b translate="no" dir="auto">${c.front}</b>
              <small>${c.suspended?'已暫停':p.due.includes(c)&&c.srs?.lastReview?'待複習':dueLabel(c)} · 複習 ${c.srs?.reps||0} 次</small></span>
            </button><${Star} c=${c}/>
          </div>`)}
          ${!matches.length&&html`<${Empty} title="沒有符合的卡片" icon="cards"/>`}
        </div>
        ${matches.length>limit&&html`<${Btn} onClick=${()=>more(n=>n+40)}>顯示更多</${Btn}>`}`}
    </div>
  </${Page}>`;
}
export default function Cards({path=[],query={}}){
  const pane=usePane(),now=toISO(useNow(30000)),[id,cardId]=path;
  const go=href=>pane.go(href),open=deck=>go(url(deck)),create=()=>deckForm(open);
  useEffect(()=>{if(query.new==='1'){pane.go('#/cards',{replace:true});create();}},[query.new]);
  const plans=shelf(now,null,id),deck=id&&plans[0]?.deck,card=getCard(cardId);
  if(id&&!deck||cardId&&(!card||card.deckId!==id))return html`
    <${Page} title="知識卡" back=${()=>go('#/cards')}><${Empty} title="找不到卡組或卡片" icon="cards-three"/></${Page}>`;
  if(card)return html`<${Detail} key=${card.id} card=${card} deck=${deck} close=${()=>open(deck)}/>`;
  if(['review','practice'].includes(query.mode))return html`<${Study} key=${stamp()+':'+id+':'+query.mode}
    plans=${plans} deck=${deck} practice=${query.mode==='practice'} close=${()=>open(deck)}/>`;
  if(deck)return html`<${Deck} key=${id} plan=${plans[0]} go=${go}/>`;
  return html`<${Page} title="知識卡" actions=${plans.length?html`<${IconBtn} n="plus" label="建立卡組" onClick=${create}/>`:null}>
    <div class="lv-body fc-home"><${Shelf} plans=${plans} open=${open} go=${go} create=${create}/></div>
  </${Page}>`;
}
