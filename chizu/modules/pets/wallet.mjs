// 寵物帳本（Mofu Wallet）：看的是「收支」裡寵物的部分，記一次兩邊都有。理賠是收入。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addMonths } from '../../core/time.mjs';
import { fmtDate } from './day.mjs';
import * as L from '../ledger/data.mjs';
import {ReceiptPicture,useReceiptWriter} from '../ledger/receipt-photo.mjs';
import {isOn} from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Input, Field, Select, Seg, DateField, sheet, prompt, toast, pickFiles, loadCSS, cx } from '../../core/ui.mjs';
import * as D from './data.mjs';
import { Frame } from './ui.mjs';
import { Num } from './forms.mjs';

const CAT = Object.fromEntries(D.COSTS.map(([id, name, icon, tint]) => [id, { id, name, icon, tint }]));
export function money(n,cur=L.base()){
  const symbol=cur==='TWD'?'NT$':cur==='CNY'&&cur===L.base()?'¥':cur==='JPY'&&L.base()==='CNY'?'JPY':L.curOf(cur).sign.trim();
  return L.displayMoney(n,cur,symbol+' ');
}
const inBase=e=>(e.refundOf?-1:1)*(L.inBase(e)??0);
export const sumCost=rows=>rows.reduce((n,e)=>n+(e.type==='out'||e.refundOf?inBase(e):0),0);
const linked=e=>e.refundOf||e.claim||e.reimbursement||e.orderId||e.fixId||e.items?.length||e.projectId||e.checked||
  L.feeParent(e)||L.linkedFees(e.id).length||L.refundsOf(e.id).length||!L.editable(e);
export function Wallet({ pet: p }) {
  const pane = usePane(), many = D.pets().length > 1, [m, setM] = useState(today().slice(0, 7)), [who, setWho] = useState(many ? 'all' : 'one'), [yr, setYr] = useState(false);
  const [limit,more]=useState(80);
  if(!D.walletReady())return html`<${Frame} title="寵物帳本" en="MOFU WALLET" pick=${false}>
    <section class="mf-box"><p>寵物帳本與起司錢包共用收支。請先開啟錢包、解鎖並顯示金額。</p>
      <${Btn} icon="wallet" onClick=${()=>pane.go(isOn('ledger')?'#/ledger':'#/apps')}>${isOn('ledger')?'打開起司錢包':'管理應用'}</${Btn}>
    </section></${Frame}>`;
  const from = yr ? m.slice(0, 4) + '-01-01' : m + '-01', to = yr ? m.slice(0, 4) + '-12-31' : m + '-31', l = D.costs(who === 'all' ? null : p.id, from, to).filter((e) => who === 'all' || e.petId === p.id || !e.petId).sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '')), out = l.filter(e=>e.type==='out'||e.refundOf), all = sumCost(l), claim = l.filter(e=>e.type==='in'&&!e.refundOf).reduce((a, e) => a + inBase(e), 0), by = D.COSTS.map(([id]) => ({ ...CAT[id], n: sumCost(out.filter((e) => (e.petCat || 'other') === id)) })).filter((x) => x.n).sort((a, b) => b.n - a.n), bud = settings.get('pets.budget', 0), turn = (k) => setM(yr ? `${+m.slice(0, 4) + k}${m.slice(4)}` : addMonths(m + '-01', k).slice(0, 7)), pays = new Map();
  const missing=l.filter(e=>L.inBase(e)==null).length,positive=by.reduce((n,c)=>n+Math.max(0,c.n),0);
  if (D.people().length) for (const e of out) pays.set(e.payer || D.me(), (pays.get(e.payer || D.me()) || 0) + inBase(e)); const mons = yr ? Array.from({ length: 12 }, (_, i) => sumCost(out.filter((e) => +e.date.slice(5, 7) === i + 1))) : [], mx = Math.max(...mons, 1);
  const setBudget = async () => { const v = await prompt({ title: '每月預算', privateArea:'money', value: bud || '', placeholder: '例如 5000', type: 'number' }); if(v==null||!D.walletReady())return;
    if(!Number.isFinite(+v)||+v<0||+v>1e12||L.round(+v)!==+v)return toast('請核對金額和幣別的小數位數');
    settings.set('pets.budget',+v||undefined); };
  return html`<${Frame} title="寵物帳本" en="MOFU WALLET" pick=${false} actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openCost({ petId: who === 'one' ? p.id : null })}>記一筆</${Btn}>`} more=${() => [{ label: '每月預算', icon: 'target', run: setBudget }, { label: '記理賠', icon: 'shield', run: () => openCost({ petId: p.id, type: 'in' }) }, { label: '固定採買', icon: 'arrows-clockwise', run: () => pane.go('#/ledger/fixed') }, { label: '打開收支', icon: 'wallet', run: () => pane.go('#/ledger') }]}>
    <div class="mf-bar"><${IconBtn} n="caret-left" label=${yr ? '前一年' : '上個月'} onClick=${() => turn(-1)} /><b class="mf-when">${yr ? `${m.slice(0, 4)} 年` : `${+m.slice(0, 4)} 年 ${+m.slice(5)} 月`}</b><${IconBtn} n="caret-right" label=${yr ? '後一年' : '下個月'} onClick=${() => turn(1)} /><span class="sp" />${many && html`<${Seg} size="s" label="看誰的" value=${who} options=${[{ v: 'all', label: '全部' }, { v: 'one', label: D.nameOf(p) }]} onChange=${setWho} />`}<${Seg} size="s" label="看多久" value=${yr} options=${[{ v: false, label: '月' }, { v: true, label: '年' }]} onChange=${setYr} /></div>
    <div class="mf-two is-wide"><div class="mf-col"><section class="mf-box mf-wa"><small>${yr ? '這一年的花費' : `${+m.slice(5)} 月寵物支出`}</small><p class="mf-big"><b>${money(all)}</b></p>${missing>0&&html`<p class="mf-quiet">${missing} 筆缺匯率，沒有計入。</p>`}${claim > 0 && html`<p class="mf-quiet">理賠收回 ${money(claim)}，實際 ${money(all - claim)}</p>`}${!yr && (bud ? html`<button type="button" class="mf-bud" onClick=${setBudget}><i class=${all > bud ? 'is-over' : ''}><u style=${{ width: Math.max(0,Math.min(100,(all/bud)*100)) + '%' }} /></i><span>${all > bud ? `超過預算 ${money(all - bud)}` : `預算還有 ${money(bud - all)}`}</span></button>` : html`<${Btn} size="s" kind="plain" icon="target" onClick=${setBudget}>設每月預算</${Btn}>`)}
        ${yr && all > 0 && html`<div class="mf-week7 is-12">${mons.map((n, i) => html`<button type="button" key=${i} aria-label=${`${i + 1} 月：${money(n)}`} onClick=${() => { setM(`${m.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`); setYr(false); }}><i><u style=${{ height: n ? Math.max(4, (n / mx) * 100) + '%' : '2px' }} /></i><span>${i + 1}</span></button>`)}</div>`}
        ${by.length > 0 && html`<ul class="mf-cat">${by.map((c) => html`<li key=${c.id} class=${'t-' + c.tint}><span class="mf-ic"><${Icon} n=${c.icon} /></span><span>${c.name}<i><u style=${{ width: Math.max(0,c.n)/(positive||1)*100 + '%' }} /></i></span><b>${money(c.n)}</b></li>`)}</ul>`}</section>${pays.size > 1 && html`<section class="mf-box"><header><h3>誰付的</h3></header><ul class="mf-list is-flat">${[...pays].map(([n, v]) => html`<li key=${n}><span><b>${n}</b></span><em>${money(v)}</em></li>`)}</ul></section>`}</div>
    <div class="mf-col"><section class="mf-box"><header><h3>明細</h3><span class="cz-side">${l.length ? `${l.length} 筆` : ''}</span></header>${l.length ? html`<ul class="mf-list">${l.slice(0, limit).map((e) => { const c = CAT[e.petCat] || CAT.other, w = store.peek(e.petId); return html`<li key=${e.id}><button type="button" onClick=${() => linked(e)?pane.go('#/ledger/'+e.id):openCost({ id: e.id })}><span class=${'mf-ic t-' + (e.type === 'in' ? 'matcha' : c.tint)}><${Icon} n=${e.type === 'in' ? 'shield' : c.icon} /></span><span><b>${e.title || c.name}</b><small>${[fmtDate(e.date), e.refundOf&&'退款', many && (w ? D.nameOf(w) : '共同'), e.shop, D.people().length && e.payer].filter(Boolean).join('・')}</small></span><em class=${e.type === 'in' ? 'is-in' : ''}>${e.type === 'in' ? '+' : ''}${money(e.amount, e.currency)}</em></button></li>`; })}</ul>` : html`<p class="mf-quiet">這段時間沒有寵物的花費。</p>`}${l.length>limit&&html`<${Btn} onClick=${()=>more(limit+80)}>顯示更多</${Btn}>`}
    <p class="mf-quiet">只列未分冊的個人交易，退款扣回原支出。</p></section></div></div></${Frame}>`;
}
export const openCost = (o = {}) => sheet(({ close }) => html`<${Cost} ...${o} close=${close} />`, { title: o.id ? '改這一筆' : o.type === 'in' ? '記理賠' : '寵物花費', icon: 'wallet', size: 'm', privateArea:'money' }).done;
function Cost({ id, petId = null, type = 'out', init, close }) {
  const original=useRef(id&&store.peek(id)),writer=useReceiptWriter();
  const o=original.current,pets=D.pets(),[v,set]=useState(()=>o?{...o}:{type,title:'',amount:'',currency:L.base(),
    petCat:type==='in'?'medical':'food',petId,date:today(),shop:'',payer:D.me(),receipt:null,...init});
  const up=patch=>set(previous=>({...previous,...patch})),[scanning,setB]=useState(false);
  const busy=scanning||writer.busy,claim=v.type==='in',who=[D.me(),...D.people().map(x=>x.name)];
  // 隱藏金額後，退場中的面板與尚未完成的辨識都不能恢復舊草稿。
  const revoked=useRef(false);
  const current=()=>!revoked.current&&writer.live()&&D.walletReady()&&(!id||store.get(id)===o&&D.petExpense(o)&&!linked(o));
  if(!current())revoked.current=true;
  if(revoked.current)return html`<p>這筆交易或錢包狀態已變更，請關閉後重新開啟。</p>`;
  const scan=async()=>{
    if(busy)return;
    setB(true);
    try{
      const [file]=await pickFiles({accept:'image/*'});
      if(!file||!current())return;
      const [{scanPhotos}]=await Promise.all([import('../ledger/scan-photo.mjs'),loadCSS(new URL('../ledger/style.css',import.meta.url).href)]);
      if(!current())return;
      const attach=row=>{if(current())up({receipt:row.receipt});};
      scanPhotos([file],'photo',rows=>{
        if(!current()||!rows.length)return;
        const r=rows[0];
        if(rows.length!==1||r.currency&&r.currency!==v.currency||r.type&&r.type!==v.type){
          attach(r);return toast('已附上收據，請手動核對金額、幣別和收支方向。');
        }
        up({receipt:r.receipt,...(r.title&&{title:r.title.slice(0,60)}),...(r.shop&&{shop:r.shop.slice(0,40)}),
          ...(r.amount>0&&{amount:r.amount}),...(r.date&&r.date<=today()&&{date:r.date})});
        toast('讀好了，請對一下金額',{icon:'check'});
      },attach);
    }catch(e){toast(e.message||'讀不到照片，請重新選擇。',{tone:'warn'});}
    finally{if(writer.live())setB(false);}
  };
  const save=()=>{
    if(!current()||busy)return;
    const amount=+v.amount;
    if(!(amount>0))return toast('金額還沒填');
    const item={id,type:v.type,title:(v.title||'').trim()||(claim?'保險理賠':CAT[v.petCat]?.name),amount,
      currency:v.currency||L.base(),category:claim?v.category||null:'pet',petCat:claim?'claim':v.petCat,
      petId:v.petId||null,date:v.date,shop:(v.shop||'').trim(),payer:v.payer,receipt:v.receipt,
      ...(o&&{rate:o.rate,rateTo:o.rateTo,note:o.note,account:o.account})};
    writer.save([item],([entry])=>{
      D.saveCost(entry);
      toast('記好了，收支也看得到',{undo:true,icon:'check'});
      close();
    },current);
  };
  return html`<form class="mf-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><${Field} label=${claim ? '理賠金額' : '多少錢'}><${Num} value=${v.amount} unit=${v.currency && v.currency !== 'TWD' ? v.currency : '元'} label="金額" onInput=${(amount) => up({ amount })} /></${Field}>${!claim && html`<${Field} label="哪一類"><div class="mf-goods">${D.COSTS.map(([k, n, ic]) => html`<button type="button" key=${k} aria-pressed=${v.petCat === k} class=${cx(v.petCat === k && 'is-on')} onClick=${() => up({ petCat: k })}><${Icon} n=${ic} /><span>${n}</span></button>`)}</div></${Field}>`}
    <div class="mf-line"><${Field} label="買什麼"><${Input} value=${v.title} placeholder="可以不填" maxlength="60" onInput=${(title) => up({ title })} /></${Field}><${Field} label=${claim ? '保險公司' : '在哪裡'}><${Input} value=${v.shop} placeholder="可以不填" maxlength="40" onInput=${(shop) => up({ shop })} /></${Field}></div><${Field} label="日期"><${DateField} value=${v.date} clear=${false} max=${today()} onChange=${(date) => up({ date })} /></${Field}>${pets.length > 1 && html`<${Field} row label="給誰"><${Select} size="s" value=${v.petId || ''} label="給誰" options=${[{ v: '', label: '共同' }, ...pets.map((p) => ({ v: p.id, label: D.nameOf(p) }))]} onChange=${(x) => up({ petId: x || null })} /></${Field}>`}${who.length > 1 && html`<${Field} row label="誰付的"><${Select} size="s" value=${v.payer || D.me()} label="誰付的" options=${who.map((n) => ({ v: n, label: n }))} onChange=${(payer) => up({ payer })} /></${Field}>`}
    <div class="mf-ph">${v.receipt && html`<span><${ReceiptPicture} photo=${v.receipt}/><button type="button" aria-label="拿掉收據" onClick=${() => up({ receipt: null })}><${Icon} n="x" /></button></span>`}<button type="button" class="is-add" disabled=${busy} onClick=${scan}><${Icon} n="scan-line" /><i>${busy ? '讀取中' : '拍收據'}</i></button></div><footer class="mf-form-f">${o && html`<${Btn} kind="danger" icon="trash" onClick=${() => { if(!current()||!L.drop(o))return toast('請先在起司錢包核對這筆交易。'); toast('刪掉了', { undo: true, icon: 'trash' }); close(); }}>刪除</${Btn}>`}<span class="sp" /><${Btn} kind="primary" type="submit" disabled=${busy}>存起來</${Btn}></footer></form>`;
}
