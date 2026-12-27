import {html,useEffect,useRef,useState} from '../../core/lib.mjs';
import {settings} from '../../core/settings.mjs';
import {today} from '../../core/time.mjs';
import {usePane} from '../../core/router.mjs';
import {Btn,Icon,IconBtn,reduced} from '../../core/ui.mjs';
import {isBank,linkedId} from './bank-model.mjs';
import {netPosition} from './position.mjs';
import {pending} from './review-data.mjs';
import * as L from './data.mjs';

const objects=[
  ['accounts','保險櫃','wallet','資產總覽'],['desk','起司貓','sparkles','芝芝財務助手'],
  ['funds','存錢罐','piggy-bank','起司存錢罐'],['bank','皮夾','credit-card','銀行卡包'],
  ['journal','手帳','notebook-pen','消費手帳'],['review','收據機','receipt','待確認帳單']
];
function detail(id,veil,goal){
  if(veil)return '已隱藏金額';
  switch(id){
    case 'accounts':{
      const {worth}=netPosition();
      return (worth.miss?'有匯率待補，已知淨資產 ':'淨資產 ')+L.fmt(worth.n);
    }
    case 'funds':return goal?'首個目標已存 '+L.fmt(goal.have)+'，進度 '+Math.floor(goal.p*1000)/10+'%':'設定目標後，存錢罐會慢慢裝滿。';
    case 'desk':return '查詢花費、訂閱與儲蓄進度。';
    case 'bank':{
      const cards=new Set(L.accounts().filter(isBank).map(linkedId));
      return cards.size?'共 '+cards.size+' 張卡片':'新增第一張卡，設計自己的卡面。';
    }
    case 'journal':{
      const rows=L.pick({from:today(),to:today()});
      return rows.length?'今天有 '+rows.length+' 筆紀錄':'為今天的消費加上照片與心情。';
    }
    case 'review':{
      const n=pending().length;
      return n?'還有 '+n+' 筆等你核對':'目前沒有待確認的帳單。';
    }
  }
}

export function BankRoom({at}){
  const pane=usePane(),veil=L.veiled(),still=reduced.value;
  const [key,select]=useState('desk'),[mode,setMode]=useState('loading');
  const canvas=useRef(null),handle=useRef(null);
  const f=!veil&&L.funds().find(v=>!v.done),goal=f&&L.fundOf(f),progress=goal?.p||0;
  const [,,icon,page]=objects.find(([id])=>id===key);
  const params=useRef(null);
  params.current=[key,progress,still];
  useEffect(()=>{
    let closed=false;
    const close=()=>{handle.current?.dispose();handle.current=null;};
    const fail=()=>{if(!closed){close();setMode('still');}};
    import('./bank-scene.mjs').then(({buildRoom})=>{
      if(closed||!canvas.current)return;
      handle.current=buildRoom(canvas.current,select,fail,()=>{if(!closed)setMode('ready');});
      handle.current.set(...params.current);
    }).catch(fail);
    return ()=>{closed=true;close();};
  },[]);
  useEffect(()=>{handle.current?.set(key,progress,still);},[key,progress,still]);
  const action=n=>()=>handle.current?.action(n);
  return html`<div class="le-room" data-mode=${mode}>
    <section class="le-room-stage">
      <header><span lang="en">CHEESE BANK</span>
        <${IconBtn} n=${veil?'eye-off':'eye'} label=${veil?'顯示金額':'遮住金額'} onClick=${()=>settings.set('ledger.veil',veil?undefined:true)}/>
      </header>
      ${mode==='still'?html`<div class="le-room-fallback" role="img" aria-label="起司貓的小金庫"></div>`:html`
        <canvas ref=${canvas} tabIndex="0" aria-label="起司銀行立體場景，可用方向鍵轉動視角，或用下方按鈕選擇物件"></canvas>`}
      ${mode==='loading'&&html`<small role="status">正在佈置小金庫…</small>`}
      <footer>
        ${mode==='ready'?html`<small>拖曳旋轉，點選物件</small>
          <div>
            <${IconBtn} n="minus" label="縮小場景" size="s" onClick=${action('-')}/>
            <${IconBtn} n="plus" label="放大場景" size="s" onClick=${action('+')}/>
            <${IconBtn} n="arrow-counter-clockwise" label="重設視角" size="s" onClick=${action('Home')}/>
          </div>`:mode==='still'&&html`<small>靜態模式，請用按鈕選擇物件。</small>`}
      </footer>
    </section>
    <section class="le-room-panel">
      <nav aria-label="選擇銀行物件">${objects.map(([id,label,pic])=>html`
        <button type="button" key=${id} aria-pressed=${id===key} onClick=${()=>select(id)}><${Icon} n=${pic}/>${label}</button>`)}</nav>
      <div class="le-card">
        <div aria-live="polite" aria-atomic="true">
          <h2>${page}</h2>
          <p>${detail(key,veil,goal)}</p>
        </div>
        <${Btn} kind="primary" icon=${icon} iconEnd="caret-right" aria-label=${'開啟'+page} onClick=${()=>pane.go(at(key))}>開啟</${Btn}>
      </div>
    </section>
  </div>`;
}
