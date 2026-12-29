// 五個分頁保留原有網址。開啟記帳表單不會遺失目前的月份或篩選。
import {screen,viewImports,exportLedger,receiveNote,openSafe} from './deferred.mjs';
import { html, useLayoutEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { offlineNote } from '../../shell/state.mjs';
import { paperOf,paperStyle,walletShapes } from './papers.mjs';
import { Icon, Btn, Field, Select, Toggle, menu, sheet, hasLayer } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { localOnly } from '../../ai/providers.mjs';
import { store } from '../../core/store.mjs';
import { validDate } from './checks.mjs';
import { today } from '../../core/time.mjs';
import { targetOf,activeTarget,targetLabel } from './capture-target.mjs';
import { openEntry } from './form.mjs';
import { openScan, Capture } from './capture.mjs';
import { openCats, openPrefs } from './manage.mjs';
import { lock, close, shut } from './lock.mjs';
import * as L from './data.mjs';

const pages = [
  ['home','首頁','house'], ['list','帳單','receipt'], ['stats','分析','chart-pie'],
  ['accounts','資產','wallet'], ['me','我的','user-round']
];
const parents = {
  presets:'list',toolbox:'me',usage:'me',security:'me',audit:'me',rules:'me',income:'stats',forecast:'stats',bills:'accounts',orders:'list',invoices:'list',giftcard:'accounts',
  closing:'stats',review:'list',import:'list',bank:'accounts',room:'accounts',credit:'accounts',match:'accounts',
  widgets:'me', map:'stats', library:'stats', desk:'stats', costs:'stats', journal:'list', items:'list', fixed:'accounts', funds:'accounts',
  acc:'accounts', dues:'accounts', books:'me', book:'me', recycle:'me', budget:'home'
};
export const currentPage = key => parents[key] || key;
export const themes = [
  ['cheese','起司','#ffca56'],['mint','薄荷','#97cfb8'],['cream','奶油','#edc888'],['sakura','櫻花','#e9b2c3'],
  ['forest','森林','#4c7867'],['night','暗黑','#30383e'],['pixel','像素','#9987cf'],['minimal','極簡','#b0b5b9']
];
const theme=()=>settings.get('ledger.appearance','cheese');
const Papers=screen(()=>import('./paper-design.mjs'),'Papers');
const color=jacket=>paperOf(jacket?.paper||settings.get('ledger.customPaper','mint'));
const shape=jacket=>walletShapes.find(x=>x.id===(jacket?.shape||settings.get('ledger.customShape')))?.id||'default';
export const themeClass=jacket=>jacket||theme()==='custom'?'le le-swatch le-shape-'+shape(jacket)+
  (['ink','sea'].includes(color(jacket).id)?' le-night':''):'le le-'+(themes.find(([key])=>key===theme())?.[0]||'cheese');
export const themeStyle=jacket=>jacket||theme()==='custom'?paperStyle(color(jacket).id):undefined;
function CustomDesign(){
  const now=color(), change=(k,v)=>{settings.set('ledger.'+k,v);settings.set('ledger.appearance','custom');};
  return html`<details class="le-design" open=${theme()==='custom'}>
    <summary>自訂配色與卡片</summary>
    <${Papers} paper=${theme()==='custom'?now.id:''} tint=${id=>change('customPaper',id)}/>
    <${Field} label="卡片樣式" row><${Select} label="卡片樣式" value=${shape()} options=${walletShapes.map(s=>({v:s.id,label:s.name}))}
      onChange=${id=>change('customShape',id)}/></${Field}>
  </details>`;
}
export function smart(mode,scope=null) {
  if (!activeTarget(scope)) return;
  return sheet(({close})=>{
    const visible=activeTarget(scope);
    useLayoutEffect(()=>{if(!visible)close();},[visible]);
    return visible?html`<div class="le-main le-smart">
    ${scope&&html`<strong>${targetLabel(scope)} · ${scope.currency}</strong>`}
    <p>${mode==='voice'?'請說出日期、用途和金額，也可以用鍵盤輸入。':'輸入消費內容，或貼上你選取的訊息。先在本機分筆，確認後才會儲存。'}</p>
    <${Capture} preview scope=${scope} voice=${mode==='voice'} done=${close}/>
  </div>`:null;
  }, { title:mode==='voice'?'語音記帳':'AI 記帳助手', icon:mode==='voice'?'mic':'sparkles', size:'m' });
}
export function MoneyBar({ tab, at, m, day:fromDay, calendar, account:fromAccount, bookId:fromBook, focus }) {
  const bookId=tab==='costs'?focus?.value:fromBook;
  const account=focus&&tab!=='costs'?focus.value:fromAccount;
  const book=bookId&&store.get(bookId);
  const day=calendar?calendar.value:fromDay;
  const scope=targetOf(bookId,account,day);
  const ready=()=> (!calendar||!!day&&calendar.value===day)&&(!focus||!!focus.value&&focus.value===(bookId||account))&&
    !(tab==='map'&&(book?.secret||book?.locked))&&activeTarget(scope,{manual:true});
  const pane=usePane(), selected=currentPage(tab), hold=useRef(null), blocked=useRef(false);
  const clear=()=>{ clearTimeout(hold.current); hold.current=null; };
  useLayoutEffect(()=>clear,[bookId,account,tab,day,m]);
  const show=target=>{
    if (!ready() || hasLayer() || !target?.isConnected || blocked.current) return;
    blocked.current=true; clear();
    if(book&&!book.solo){
      if(!L.editable({bookId:book.id}))return;
      return menu(target,[
        {label:'記一筆分帳',icon:'users',run:add},
        {label:'共用收據',icon:'receipt',run:()=>import('./book-proof-page.mjs').then(m=>m.shareReceipts(book))},
        {label:'匯入更新',icon:'download',run:()=>import('./book-files.mjs').then(m=>m.readBook())}
      ],{title:book.title});
    }
    if(!activeTarget(scope))return add();
    menu(target,[
      {label:'拍照記帳',icon:'camera',run:()=>openScan('photo',null,scope)},
      {label:'語音記帳',icon:'mic',run:()=>smart('voice',scope)},
      {label:'AI 記帳',icon:'sparkles',run:()=>smart('text',scope)},
      {label:'匯入帳單',icon:'upload',run:()=>import('./io.mjs').then(x=>activeTarget(scope)&&x.importCSV(null,scope||{}))},
      {label:'交易範本',icon:'copy',run:()=>pane.go(at('presets',{book:bookId,acc:account,day:scope?.date}))}
    ], {title:'快速記帳'});
  };
  const down=e=>{
    if (e.button!==0 || !e.isPrimary) return;
    clear(); blocked.current=false;
    const target=e.currentTarget;
    hold.current=setTimeout(()=>show(target),450);
  };
  const add=()=>{
    if (!ready()) return;
    const date=day && validDate(day) && L.monthKey(day)===m ? day : m===L.monthKey()?today():L.monthSpan(m)[1];
    const a=account && L.accOf(account);
    if(book&&!L.editable({bookId:book.id}))return;
    openEntry({date,...(book&&{bookId:book.id}),...(a&&!a.closed&&{account:a.id,currency:a.currency})});
  };
  return html`<nav class="le-bottom" aria-label="起司錢包">
    ${pages.map(([key,label,icon])=>html`<button type="button" key=${key} aria-current=${selected===key?'page':null}
      onClick=${()=>pane.go(at(key))}><${Icon} n=${icon}/><span>${label}</span></button>`)}
    <button type="button" disabled=${!ready()} class="le-fab" aria-label="快速記帳" aria-haspopup="menu" title=${ready()?"記一筆。長按或按向下鍵展開記帳方式":"請先選擇可記帳的帳本或帳戶"}
      onPointerDown=${down} onPointerLeave=${clear} onPointerUp=${clear} onPointerCancel=${clear}
      onContextMenu=${e=>{e.preventDefault();show(e.currentTarget);}}
      onKeyDown=${e=>{ if(e.key==='ArrowDown'||e.key==='ContextMenu'||(e.key==='F10'&&e.shiftKey)) {e.preventDefault();blocked.current=false;show(e.currentTarget);} }}
      onClick=${e=>{clear(); if(!blocked.current||e.detail===0)add();blocked.current=false;}}><${Icon} n="plus"/></button>
  </nav>`;
}
export function Links({links,label,at}) {
  const pane=usePane();
  return html`<nav class="le-links" aria-label=${label}>${links.map(([id,text,icon,params])=>html`<button type="button" key=${id} onClick=${()=>pane.go(at(id,params))}><${Icon} n=${icon}/><span>${text}</span></button>`)}</nav>`;
}

export function MyWallet({at,sections}) {
  const pane=usePane(), veil=L.veiled(), pick=settings.get('ledger.appearance','cheese'), open=(key,q)=>()=>pane.go(at(key,q));
  const group=(title,rows)=>html`<section class="le-card le-options"><h2>${title}</h2>
    ${rows.filter(Boolean).map(([name,icon,run,desc])=>html`<button type="button" key=${name} onClick=${run}>
      <${Icon} n=${icon}/><div><b>${name}</b>${desc&&html`<small>${desc}</small>`}</div><${Icon} n="caret-right"/>
    </button>`)}
  </section>`;
  return html`<div class="le-profile">
    <div class="le-main">
      ${group('我的帳本',[
        ['全部工具','layout-grid',open('toolbox'),'整理首頁捷徑、工具資料夾與排序'],
        ['獨立錢包','wallet',()=>import('./launch.mjs').then(m=>m.walletEntry()),offlineNote.value||'加到主畫面，直接開啟小金庫'],
        ['帳本與多人分帳','book-open',open('books'),'切換帳本、成員、預算與分帳'],
        ['會員與虹幣','coins',open('usage'),'查詢餘額、錢包 AI 用量和每日預算'],
        ['預算管理','wallet',open('budget')],['收支分類','shapes',()=>openCats('out')],
        ['幣別與結算日','sliders-horizontal',openPrefs],['到期提醒','bell',()=>pane.go('#/settings/alerts')]
      ])}
      <section class="le-card"><header><h2>錢包主題</h2></header><div class="le-palettes">
        ${themes.map(([key,name,color])=>html`<button type="button" key=${key} aria-pressed=${pick===key} onClick=${()=>settings.set('ledger.appearance',key)}>
          <i style=${{background:color}}>${pick===key&&html`<${Icon} n="check"/>`}</i><span>${name}</span>
        </button>`)}
      </div><small class="cz-dim">僅套用在起司錢包。暗黑主題可固定深色。</small><${CustomDesign}/>
        <${Field} row label="精簡首頁" hint="收起收入、支出與結餘，可隨時展開。">
          <${Toggle} label="精簡首頁" on=${settings.get('ledger.compact',true)}
            onChange=${on=>settings.set('ledger.compact',on?undefined:false)}/>
        </${Field}>
      </section>
    </div>
    <div class="le-main">
      ${group('資料與隱私',[
        ['資料與安全','shield-check',open('security'),'裝置、帳號、AI 權限、備份與同步'],
        [veil?'顯示金額':'遮住金額',veil?'eye':'eye-off',()=>settings.set('ledger.veil',veil?undefined:true)],
        lock.value.on && ['現在上鎖','lock',close],['隱私與備份','shield-check',openSafe,'密碼鎖、加密備份與還原'],
        ['收據、對話與付款通知','mail',()=>receiveNote(),localOnly()?'選擇電子郵件檔或貼上文字':'Gmail、Outlook、本機郵件檔或文字'],
        !localOnly()&&['從雲端匯入帳單','folder',()=>import('./io.mjs').then(x=>x.cloudStatement()),'Google Drive、OneDrive、Dropbox'],
        ['錢包小組件','layout-grid',open('widgets'),'預覽、樣式與今日佈局'],
        ['快速記帳捷徑','nfc',()=>import('../living/tag.mjs').then(x=>x.openTag('#/ledger?new=out','快速記帳捷徑',()=>!shut()))],
        ['財務自動化','workflow',open('rules'),'建立規則、試跑與檢視變更'],
        ['操作歷史','history',open('audit'),'這部裝置的新增、修改和刪除'],
        ['匯入與撤銷紀錄','history',()=>viewImports()],
        ['匯出帳單','download',()=>exportLedger()],
        ['錢包回收站','trash',open('recycle')]
      ])}
      <section class="le-card le-dir"><h2>錢包工具</h2><${Links} label="錢包工具" links=${sections} at=${at}/></section>
      <${Btn} icon="house" kind="plain" onClick=${()=>pane.go('#/today')}>回芝芝首頁</${Btn}>
    </div>
  </div>`;
}
