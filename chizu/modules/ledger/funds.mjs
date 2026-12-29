import {HiddenForm} from './hidden-form.mjs';
import {monthlyTarget} from './recurring.mjs';
import {checkedLabel} from './bank-model.mjs';
// 存錢目標：存到多少，像素小屋就蓋到哪裡。只記「為了這件事放了多少」，不會自己動到帳戶；要轉帳可以一起記。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, addMonths, fmtShort } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Input, Seg, Field, DateField, sheet, confirm, toast, cx } from '../../core/ui.mjs';
import { DECO, drawSite } from '../../pixel/deco.mjs';
import { Pic, DecoPic } from '../habits/scene.mjs';
import { season } from '../habits/world.mjs';
import * as L from './data.mjs';
import { usePlanCheck } from './plan-form.mjs';
import { AccSelect } from './form.mjs';
import { Jar, PixelJar, Trim, openDistribution } from './savings.mjs';
import { shut } from './lock.mjs';
import { moneyValue } from './calc.mjs';

const LOOKS = ['jar','pixelJar','cabin', 'cafe', 'lighthouse', 'tent', 'greenhouse', 'windmill', 'observatory', 'pethouse', 'library', 'studio'], lookOf = (f) => (['jar','pixelJar'].includes(f.look)||DECO[f.look]?f.look:'jar');
const Site = ({ f, p, scale = 1.5 }) => lookOf(f)==='pixelJar'?html`<${PixelJar} p=${p} scale=${scale} f=${f}/>`:lookOf(f)==='jar'?html`<${Jar} p=${p} scale=${scale}/>`:(p >= 1 ? html`<${DecoPic} id=${lookOf(f)} scale=${scale} />` : html`<${Pic} k=${lookOf(f) + Math.round(p * 40) + season()} make=${() => drawSite(lookOf(f), p, { season: season() })} scale=${scale} />`);
const readAmount=v=>moneyValue(v,L.base())??0;
const say = (f, x) => (f.done ? '用掉了' : x.p >= 1 ? '存到了' : `還差 ${L.fmt(x.left)}`);

export function Funds1({ f }) { const x = L.fundOf(f); return html`<button type="button" class=${cx('le-fund', f.done && 'is-done')} onClick=${() => openFund(f.id)}><span class="le-fund-p"><${Site} f=${f} p=${x.p} scale=${1} /></span><span class="le-fund-t"><b>${titleOf(f)}</b><small>${L.fmt(x.have)} / ${L.fmt(f.goal)}</small><span class="le-bar is-thin" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(x.p * 100)} aria-label="存了幾成"><i style=${{ width: x.p * 100 + '%' }} /></span><small>${Math.round(1000*x.p)/10}% · ${say(f, x)}</small></span></button>`; }
export function Funds({standalone=false}) {
  const l = L.funds(), on = l.filter((f) => !f.done), off = l.filter((f) => f.done), card = (f) => html`<${Funds1} key=${f.id} f=${f} />`;
  return html`<section class="le-grp le-funds"><header><h2>存錢目標</h2>${on.length>1&&html`<${Btn} size="s" kind="plain" onClick=${openDistribution}>多目標分配</${Btn}>`}${!standalone&&on.length>0&&html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => editFund()}>加目標</${Btn}>`}</header>${on.length ? html`<div class="le-fund-l">${on.map(card)}</div>` : html`<button type="button" class="le-acc0" onClick=${() => editFund()}><${Icon} n="piggy-bank" /><span>想存什麼？加一個起司存錢罐</span></button>`}${off.length > 0 && html`<details class="le-old"><summary>完成的 ${off.length} 個</summary><div class="le-fund-l">${off.map(card)}</div></details>`}</section>`;
}

export const openFund = (id) => sheet(({ close }) => html`<${Fund} id=${id} close=${close} />`, { title: titleOf(store.peek(id)), icon: 'piggy-bank', size: 'm', side: true }).done;
export function Fund({ id, close, initial = '' }) {
  const check=usePlanCheck(), f=L.planView(store.get(id));
  const [amt,set]=useState(initial), [way,setW]=useState(1), [from,setF]=useState(null);
  if(!f||f.archived||f.deletedAt||shut())return null;
  const n=readAmount(amt), x=L.fundOf(f);
  const acc=L.accounts().filter(a=>a.currency===L.base()&&a.type!=='due'), to=acc.find(a=>a.id===f.account);
  const put=()=>{
    if(!check(f)||f.done||!(n>0))return;
    const source=acc.find(a=>a.id===from);
    if(from&&(!to||!source||source===to||!check(to,source)))return toast('請選擇與主要幣別相同的帳戶。');
    const v=way*n;
    try{
      const log=L.fundMove(f,v);
      store.tx(v>0?`存 ${L.fmt(n)}`:`拿出 ${L.fmt(n)}`,()=>{
        store.update(id,{logs:[...(f.logs||[]),log]});
        if(from)L.save({type:'move',amount:n,account:v>0?from:to.id,to:v>0?to.id:from,title:`${v>0?'存':'拿出'}：${titleOf(f)}`});
      });
      set('');
      const reached=x.p<1&&L.savedOf(store.peek(id))>=f.goal;
      toast(reached?`「${titleOf(f)}」存到了`:v>0?`存了 ${L.fmt(n)}`:`拿出 ${L.fmt(n)}`,{undo:true,icon:'check-circle'});
    }catch(err){toast(err.message,{tone:'warn'});}
  };
  const drop=i=>{
    if(!check(f))return;
    const logs=f.logs.filter((_,k)=>k!==i),left=L.savedOf({...L.rawPlan(f),logs});
    if(!Number.isFinite(left)||left<0)return toast('拿掉這筆後會小於零，請先核對取出紀錄。');
    store.update(id,{logs},{label:'拿掉一筆存錢紀錄'});
    toast('拿掉了',{undo:true});
  };
  const displayLog=g=>{
    const currency=g.currency||L.planOrigin(f);
    const value=currency===L.base()?L.fmt(Math.abs(g.n)):L.displayMoney(Math.abs(g.n),currency,currency+' ');
    return (g.n>0?'+':'−')+value;
  };
  return html`<div class="le-one"><div class="le-fund-b"><${Site} f=${f} p=${x.p} scale=${2.5} /></div><section class="le-one-h is-mid"><p class="le-big">${L.fmt(x.have)}<small> / ${L.fmt(f.goal)}</small></p><p class="le-say">${f.done ? `${fmtShort(f.done)} 完成` : [say(f, x), x.each > 0 && `每個月存 ${L.fmt(x.each)}，${fmtShort(f.due)} 前剛好`].filter(Boolean).join('・')}</p></section>
    ${lookOf(f)==='pixelJar'&&html`<${Trim} f=${f}/>`}
    ${!f.done && html`<form class="le-put" onSubmit=${(e) => { e.preventDefault(); put(); }}><${Seg} size="s" label="存還是拿" value=${way} options=${[{ v: 1, label: '存進去' }, { v: -1, label: '拿出來' }]} onChange=${setW} /><${Input} inputmode="decimal" value=${amt} placeholder="多少" aria-label="多少" onInput=${set} /><${Btn} type="submit" kind="primary" disabled=${!(n > 0)}>${way > 0 ? '存' : '拿'}</${Btn}></form>${to && acc.length > 1 && html`<${Field} row label=${way > 0 ? '一起記轉帳，從' : '一起記轉帳，到'} hint=${`另一邊是「${titleOf(to)}」`}><${AccSelect} unit=${L.base()} none="不用記" value=${from} not=${to.id} onChange=${setF} /></${Field}>`}`}
    ${f.logs?.length > 0 && html`<section><h3>紀錄</h3><ul class="le-ls is-del">${f.logs.map((g, i) => ({ g, i })).reverse().map(({ g, i }) => html`<li key=${i}><span>${fmtShort(g.at)} ${g.note||''}</span><b class=${g.n < 0 ? 'is-neg' : ''}>${displayLog(g)}</b><${IconBtn} n="x" size="s" label="拿掉這筆" onClick=${() => drop(i)} /></li>`)}</ul></section>`}
    <footer class="le-acts"><${Btn} icon="pencil-simple" onClick=${() => { close(); editFund(id); }}>改</${Btn}><span class="sp" />${f.done ? html`<${Btn} onClick=${() => store.update(id, { done: null }, { label: '繼續存' })}>繼續存</${Btn}>` : html`<${Btn} onClick=${() => { store.update(id, { done: today() }, { label: `完成「${titleOf(f)}」` }); toast('放進完成的', { undo: true, icon: 'check-circle' }); }}>完成了</${Btn}>`}</footer></div>`;
}

export const editFund = (id) => sheet(({ close }) => html`<${Edit} id=${id} close=${close} />`, { title: id ? '改目標' : '存錢目標', icon: 'piggy-bank', size: 'm' }).done;
function Edit({ id, close }) {
  const check=usePlanCheck(()=>id&&store.peek(id));
  const f = id && L.planView(store.get(id)), [v, setV] = useState({ title: f?.title || '', due: f?.due || null, look: f ? lookOf(f) : 'jar', account: f?.account || null }), [goal, setG] = useState(f ? String(f.goal) : ''), [had, setH] = useState(''), n = readAmount(goal), h = readAmount(had), up = (p) => setV((x) => ({ ...x, ...p })), good = v.title.trim() && n > 0 && h>=0;
  if(id&&L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const save = () => { if (!good||!check()||id&&(!f||f.deletedAt||f.archived||L.veiled())) return; try{checkedLabel(v.title);}catch(e){return toast(e.message,{tone:"warn"});} const o = { ...v, title: v.title.trim(), ...(n!==f?.goal&&{goal:n,goalUnit:L.base()}) }; const x = id ? (store.update(id, o, { label: `改「${o.title}」` }), store.peek(id)) : store.create('fund', { ...o, logs: h > 0 ? [{ at: today(), n: h, note: '開始時就有的' }] : [] }, { label: `加目標「${o.title}」` }); toast(id ? '改好了' : `開始存「${o.title}」`, { undo: true, icon: 'check-circle' }); close(x); };
  const drop = async () => { if (check()&&await confirm({ title: `刪除「${f.title}」？`, text: '帳戶裡的錢和記過的帳都不會動。', ok: '刪除', danger: true })&&check()) { store.remove(id, { label: `刪除「${f.title}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); } };
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); save(); }}><${Field} label="為了什麼"><${Input} auto=${!id} value=${v.title} maxlength="24" placeholder="例如：沖繩旅行、新相機" onInput=${(title) => up({ title })} /></${Field}><${Field} label="要存多少"><${Input} inputmode="decimal" value=${goal} placeholder="0" onInput=${setG} /></${Field}>${!id && html`<${Field} label="現在已經有" hint="沒有就空著"><${Input} inputmode="decimal" value=${had} placeholder="0" onInput=${setH} /></${Field}>`}<${Field} row label="想在哪天前存到" hint=${n > h && v.due > today() ? `每個月約 ${L.fmt(monthlyTarget(n-(f?L.savedOf(f):h),Math.ceil((Date.parse(v.due)-Date.parse(today()))/2628e6),L.base()))}` : ''}><${DateField} size="s" value=${v.due} placeholder="不設" min=${today()} max=${addMonths(today(), 240)} onChange=${(due) => up({ due })} /></${Field}>${L.accounts().length > 0 && html`<${Field} row label="錢放在哪" hint="選了就能順便記轉帳"><${AccSelect} unit=${L.base()} value=${v.account} onChange=${(account) => up({ account })} /></${Field}>`}<${Field} label="存錢罐外觀"><div class="le-looks" role="radiogroup" aria-label="存錢罐外觀">${LOOKS.map((k) => html`<button type="button" key=${k} role="radio" aria-checked=${v.look === k} aria-label=${k==='jar'?'起司罐':k==='pixelJar'?'像素存錢罐':DECO[k].name} class=${v.look === k ? 'is-on' : ''} onClick=${() => up({ look: k })}>${k==='pixelJar'?html`<${PixelJar} p=${.6} scale=${.75}/>`:k==='jar'?html`<${Jar} p=${.6} scale=${.75}/>`:html`<${DecoPic} id=${k} scale=${1} />`}</button>`)}</div></${Field}><footer>${id && html`<${Btn} kind="plain" icon="trash" onClick=${drop}>刪除</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!good}>${id ? '儲存' : '開始存'}</${Btn}></footer></form>`;
}
