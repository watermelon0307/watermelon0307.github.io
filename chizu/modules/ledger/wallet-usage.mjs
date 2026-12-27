// 只顯示餘溫回覆的方案、餘額和這台裝置的用量收據。沒有回覆的費用不當成零元。
import {html,useState,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {Btn,Icon,Seg,Field,Input} from '../../core/ui.mjs';
import {api,coins,me} from '../../core/account.mjs';
import {usePane} from '../../core/router.mjs';
import {settings} from '../../core/settings.mjs';
import {isOn} from '../../core/registry.mjs';
import {today} from '../../core/time.mjs';
import {usedIn} from '../../ai/limits.mjs';
import {walletTasks,amount,receipts,statusText} from '../../ai/charges.mjs';
import {providers,pickProvider,isLocal,localOnly} from '../../ai/providers.mjs';
import {modelCost} from './model-cost.mjs';
import {veiled} from './data.mjs';
const units=n=>n.toLocaleString('zh-TW');
const summary=r=>!r.official?(r.local?'本機':'自訂服務'):r.paid!=null?units(r.paid)+' 虹幣':
  r.hold!=null?'預扣 '+units(r.hold):r.status==='complete'?'額度或費用未列明':statusText[r.status];
const when=d=>new Date(d).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hour12:false});

function Official({owner}){
  const [plan,update]=useState(null),[error,show]=useState(''),[busy,set]=useState(false);
  const request=useRef(),pane=usePane(),local=localOnly();
  useLayoutEffect(()=>()=>request.current?.abort(),[owner,local]);
  async function sync(){
    if(!owner||busy||localOnly()||veiled())return;
    const controller=new AbortController(),{signal}=controller;
    request.current=controller;
    const alive=()=>owner===me.peek().id&&!signal.aborted&&!localOnly()&&!veiled();
    const get=async path=>{
      const r=await api(path,{signal});
      if(!r.ok)throw Error();
      return r.json();
    };
    set(true);show('');
    try{
      const [q,w]=await Promise.allSettled([get('/quota'),get('/wallet')]);
      if(!alive())return;
      const info=q.value,bal=amount(w.value?.coins);
      const until=info?.via==='pass'?info.passUntil:info?.tierUntil;
      if(bal!=null)coins.value=bal;
      update({name:typeof info?.name==='string'?info.name.slice(0,62):'',
        until:Number.isFinite(Date.parse(until))?new Date(until).toLocaleDateString('zh-TW'):'',
        at:new Date(),bal});
      if(!info?.name||bal==null)show('未能核對'+(!info?.name&&bal==null?'方案和餘額':!info?.name?'方案':'餘額')+'，請稍後再試。');
    }finally{if(request.current===controller&&!signal.aborted)set(false);}
  }
  const balance=owner&&!local?(plan?plan.bal:coins.value):null;
  return html`<section class="le-card">
    <header><h2>餘溫會員</h2>${owner&&!local&&html`<${Btn} size="s" busy=${busy} onClick=${sync} icon="refresh-cw">核對餘額</${Btn}>`}</header>
    <dl class="le-pairs">
      <div><dt>帳號</dt><dd>${owner?me.value.name||'已登入':'本機模式'}</dd></div>
      ${!local&&owner&&html`<div><dt>目前方案</dt><dd>${plan?.name||'尚未核對'}</dd></div>
        ${plan?.until&&html`<div><dt>方案到期</dt><dd>${plan.until}</dd></div>`}
        <div><dt>虹幣餘額</dt><dd>${balance!=null?units(balance)+' 虹幣':'尚未核對'}</dd></div>`}
    </dl>
    ${error&&html`<p role="alert">${error}</p>`}
    <p class="cz-dim">${local?'已啟用純本機模式。':!owner?'登入餘溫後可核對會員方案及虹幣。':
      plan?.at?'查詢時間 '+when(plan.at)+'。虹幣與現金資產分開統計。':'核對時只查詢餘溫會員和虹幣資料，不會傳送帳本。'}</p>
    <${Btn} size="s" icon="user" onClick=${()=>pane.go('#/settings/account')}>帳號設定</${Btn}>
  </section>`;
}

function MoneyLimit(){
  const [n,set]=useState(()=>String(settings.get('ai.limits',{}).day?.coins||'')),[saved,mark]=useState(false);
  const used=usedIn('day',{skip:id=>isLocal(providers().find(p=>p.id===id)||{})});
  const cap=settings.get('ai.limits',{}).day?.coins;
  function save(e){
    e.preventDefault();
    if(veiled()||n&&!/^\d{1,9}$/.test(n))return;
    settings.set('ai.limits',(v={})=>({...v,day:{...v.day,coins:+n||0}}));
    mark(true);
  }
  return html`<section class="le-card"><header><h2>每日虹幣預算</h2></header>
    <p>今天已用 ${units(used.coins)}${cap?' / '+units(+cap):''} 虹幣</p>
    <form onSubmit=${save} class="le-coin-limit">
      <${Field} label="所有芝芝 AI 任務共用">
        <${Input} aria-label="每日虹幣上限" value=${n} inputmode="numeric" maxlength="9" placeholder="不設上限"
          onInput=${x=>{if(/^\d{0,9}$/.test(x)){set(x);mark(false);}}}/>
      </${Field}>
      <${Btn} type="submit" size="s">儲存上限</${Btn}>
    </form>
    <p class="cz-dim" role="status">${saved?'設定已儲存。':''}留空或填 0 表示不限制。依本機使用紀錄判斷，預估超額會詢問，達到上限就暫停新請求。</p>
  </section>`;
}

export function WalletUsage(){
  const owner=me.value.id,pane=usePane(),[period,choose]=useState('month'),[more,expand]=useState(false);
  if(veiled())return html`<section class="le-card">已隱藏會員資料、金額及用量。顯示金額後再查看。</section>`;
  const rows=receipts(owner).filter(r=>Object.hasOwn(walletTasks,r.walletTask)&&
    (period==='all'||(period==='day'?r.day===today():r.day.startsWith(today().slice(0,7)))));
  const missing=rows.filter(r=>r.status==='pending').length,paid=rows.reduce((v,r)=>v+(r.paid??0),0);
  return html`<div class="le-profile le-wallet-usage">
    <div class="le-main">
      <${Official} key=${owner+':'+localOnly()} owner=${owner}/>
      <${MoneyLimit} key=${owner}/>
      <section class="le-card"><header><h2>使用方式</h2></header>
        <p>手動記帳、卡片管理、基礎統計、帳單匯入與匯出不消耗虹幣。用完虹幣後，已建立的資料仍可查閱。</p>
        <p class="cz-dim">自訂報表、共同帳本、卡面與規則目前開放本機使用。沒有另行開通或扣款。</p>
      </section>
    </div>
    <div class="le-main">
      <section class="le-card">
        <header><h2>錢包 AI 用量</h2></header>
        <${Seg} block label="用量期間" value=${period} onChange=${v=>{choose(v);expand(false);}}
          options=${[{v:'day',label:'今天'},{v:'month',label:'本月'},{v:'all',label:'全部'}]}/>
        <p>已結算 ${units(paid)} 虹幣 · ${rows.length} 次請求</p>
        ${missing>0&&html`<p class="le-warn">${missing} 筆待核對。預扣額不計入已結算金額。</p>`}
        <dl class="le-pairs">${rows.slice(0,more?rows.length:6).map(r=>html`<div key=${r.id}>
          <dt>${walletTasks[r.walletTask]}<small>${when(r.at)} · ${statusText[r.status]}</small></dt><dd>${summary(r)}</dd>
        </div>`)}</dl>
        ${rows.length>6&&html`<${Btn} size="s" onClick=${()=>expand(!more)}>${more?'收合':'查看全部請求'}</${Btn}>`}
        <p class="cz-dim">從本機保留的最近 250 次芝芝請求中，列出有標記的錢包任務。官方交易以餘溫回覆為準。</p>
        ${isOn('agents')&&html`<${Btn} size="s" icon="receipt" onClick=${()=>pane.go('#/agents/usage')}>所有用量與交易明細</${Btn}>`}
      </section>
      <section class="le-card"><header><h2>費用試算</h2></header>
        ${['vision','write'].map(use=>{
          const p=pickProvider(use);
          return html`<div><h3><${Icon} n=${use==='vision'?'scan-line':'chart-line'}/> ${use==='vision'?'照片辨識':'報告和雜誌'}${p?' · '+p.name:''}</h3>
            <p class="cz-dim">${modelCost(p,use)}</p></div>`;
        })}
        <p class="cz-dim">以同模型近期同類任務估計單次用量。長文可能需要多次請求。</p>
      </section>
    </div>
  </div>`;
}
