// 年度回顧和現金流：分析頁的另外兩張。
import { html, useState } from '../../core/lib.mjs';
import { today, addDays, diffDays, fmtDate, fmtShort } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Seg, Empty, Btn, IconBtn, Icon, Toggle, cx, useMore } from '../../core/ui.mjs';
import { BarChart, LineChart, Heatmap } from '../../charts/index.mjs';
import * as L from './data.mjs';
import * as I from './insight.mjs';
import {useTrial} from './cash-trial.mjs';
import {currentDay} from './rollover.mjs';
import { YearJournal } from './year-journal.mjs';
import { Entry, CatIcon, iconFor } from './parts.mjs';
import { Card, tone, Rank, Two, CatLine } from './cards.mjs';

export function Year({ y }) {
  const pane = usePane(), ys = I.yearsWith(), now = +today().slice(0, 4), r = I.year(y), was = ys.includes(y - 1) ? L.total(L.pick({ from: `${y - 1}-01-01`, to: y === now ? addDays(`${y - 1}${today().slice(4)}`, 0) : `${y - 1}-12-31` })) : null, go = (v) => pane.go(`#/ledger/stats?v=year${v === now ? '' : `&y=${v}`}`, { replace: true }), keep = r.t.in > 0 ? r.t.net / r.t.in : null, veil = L.veiled();
  const nav = html`<div class="le-ynav"><${IconBtn} n="caret-left" size="s" label="前一年" disabled=${y <= ys.at(-1)} onClick=${() => go(y - 1)} /><b>${y} 年</b><${IconBtn} n="caret-right" size="s" label="後一年" disabled=${y >= now} onClick=${() => go(y + 1)} /><span class="sp" />${r.list.length > 0 && html`<${Btn} size="s" icon="printer" onClick=${() => import('./export.mjs').then((m) => m.printYear(y))}>印出</${Btn}>`}</div>`;
  if (!r.list.length) return html`${nav}<${Empty} face="empty" icon="calendar-days" title=${`${y} 年沒有紀錄`} />`;
  const diff = was?.out > 0 ? r.t.out - was.out : 0, facts = [r.top && ['花最多的月份', r.top.label, L.fmt(r.top.out)], r.low && ['花最少的月份', r.low.label, L.fmt(r.low.out)], r.often && ['最常買', r.often.name, `${r.often.n} 次，共 ${L.fmt(r.often.amount)}`], r.shops[0] && ['最常花錢的店', [...r.shops].sort((a, b) => b.n - a.n)[0].name, `${[...r.shops].sort((a, b) => b.n - a.n)[0].n} 次`], r.quiet && ['連續沒花錢', `${r.quiet.n} 天`, `${fmtShort(r.quiet.from)} – ${fmtShort(r.quiet.to)}`], ['記了', `${r.t.n} 筆`, `平均一天 ${L.fmt(r.t.out / Math.max(1, r.days))}`]].filter(Boolean);
  const head = html`<section class="le-sum" key="h"><div><p>${y === now ? '今年到現在花了' : '這一年花了'}</p><b>${L.fmt(r.t.out)}</b>${diff !== 0 && html`<p class="le-vs">比前一年同期${diff > 0 ? '多' : '少'} ${L.fmt(Math.abs(diff))}</p>`}</div><dl><div><dt>收入</dt><dd>${L.fmt(r.t.in)}</dd></div><div><dt>${r.t.net < 0 ? '多花' : '存下'}</dt><dd class=${r.t.net < 0 ? 'is-neg' : ''}>${L.fmt(Math.abs(r.t.net))}${keep > 0 ? `（${Math.round(keep * 100)}%）` : ''}</dd></div></dl></section>`;
  const heat = html`<${Card} key="heat" title="每天花多少" say=${`有 ${r.spentDays} 天花了錢`} class="is-wide"><${Heatmap} data=${r.heat} year=${y} valueName="支出" format=${veil ? () => '••' : 'number'} stats=${false} table=${false} bare onPick=${(d) => d.date && pane.go(`#/ledger?m=${L.monthKey(d.date)}`)} /></${Card}>`;
  const month = html`<${Card} key="m" title="每個月"><${BarChart} direction="vertical" data=${r.months.filter((m) => m.n || m.k <= L.monthKey())} x="label" series=${[{ key: 'in', name: '收入', color: tone('matcha') }, { key: 'out', name: '支出', color: tone('cheese') }]} height=${210} valueLabels="none" format=${veil ? () => '••' : 'number'} table=${!veil} bare /></${Card}>`;
  const cats = html`<${Card} key="c" title="花在哪裡" class="is-cats">${r.cats.slice(0, 6).map((g) => html`<${CatLine} key=${g.cat.name} g=${g} top=${r.cats[0].amount} more=${`${g.n} 筆`} />`)}</${Card}>`;
  const fact = html`<${Card} key="f" title="這一年"><dl class="le-facts">${facts.map(([a, b, c]) => html`<div key=${a}><dt>${a}</dt><dd><b>${b}</b><small>${c}</small></dd></div>`)}</dl></${Card}>`;
  const more = [r.shops.length > 1 && html`<${Rank} key="s" title="商家" list=${r.shops} />`, html`<${Two} key="t" half=${r.half} />`, r.big.length > 2 && html`<${Card} key="b" title="最大的幾筆" class="is-list">${r.big.map((e) => html`<${Entry} key=${e.id} e=${e} day />`)}</${Card}>`];
  return html`${nav}${head}<${YearJournal} r=${r}/><div class="le-gapy">${heat}</div>${pane.size === 'wide' ? html`<div class="le-stats is-two"><div>${cats}${more[0]}${more[2]}</div><div>${fact}${month}${more[1]}</div></div>` : html`<div class="le-stats">${fact}${month}${cats}${more}</div>`}`;
}

export function Flow(){
  const pane=usePane(),[days,setD]=useState(30),[usual,setU]=useState(false);
  const T=currentDay(),trial=useTrial(days,T),f=I.flow(days,{usual,trial:trial.events});
  const veil=L.veiled(),low=f.low.v<f.start,wide=pane.size==='wide';
  const [n,more]=useMore(f.ev.length,24);
  const go=route=>pane.go('#/ledger/'+route);
  const main=html`<section class="le-card le-worth le-forecast">
    <header><h2>未來現金流</h2><${Seg} size="s" label="看多久" value=${days} options=${[30,60,90].map(v=>({v,label:v+' 天'}))} onChange=${v=>{trial.reset();setD(v);}}/></header>
    ${f.none?html`<p class="cz-dim">尚未設定可動用的帳戶。下方列出預計收付，補上餘額後即可推估。</p>
      <${Btn} icon="wallet" onClick=${()=>go('accounts')}>管理帳戶</${Btn}>`:html`
      <small>${fmtDate(f.to)} · 預估可用餘額${trial.events.length?' · 試算':''}</small>
      <p class=${cx('le-big',!veil&&f.end<0&&'is-neg')}>${L.fmt(f.end)}</p>
      ${low&&!veil&&html`<p class=${f.low.v<0?'le-warn':'le-say'}>最低約 ${L.fmt(f.low.v)}，出現在 ${fmtShort(f.low.date)}</p>`}
      ${!veil&&html`<${LineChart} data=${f.line} x="date" series=${[{key:'value',name:'預估餘額',color:tone('sea')}]}
        area zero=${f.low.v<0} height=${185} valueLabels="none" format="number" table=${false} bare/>`}
    `}
    <dl class="le-dl">
      <div><dt>目前可動用</dt><dd>${L.fmt(f.start)}</dd></div>
      <div><dt>預計流入</dt><dd>+${L.fmt(f.in)}</dd></div>
      <div><dt>預計流出</dt><dd>−${L.fmt(f.out)}</dd></div>
      <div><dt>平常花費</dt><dd>${f.d?html`<span class="le-line">${usual?'−'+L.fmt(f.per*days):'不算'}
        <${Toggle} on=${usual} label="算進平常花費" onChange=${setU}/></span>`:'需至少 14 天的紀錄'}</dd></div>
    </dl>
    ${trial.panel}
    ${f.miss>0&&html`<p class="le-warn">${f.miss} 筆未設定匯率，未計入預估。</p>`}
    ${f.undated>0&&html`<p class="le-warn">${f.undated} 筆卡費缺少結帳日或繳款日，未計入。</p>`}
    ${f.truncated>0&&html`<p class="le-warn">有超過 400 期尚未確認的安排，僅列出前 400 期。</p>`}
    ${L.missingEntries()&&html`<p class="le-warn">預估未計入上鎖的交易與相關卡費。</p>`}
    <details><summary>預估方式</summary>
      <p class="cz-dim">從現金、銀行、電子支付和外幣帳戶起算，加入預計收付、報銷、借還款與待繳卡費。逾期安排視為今天收付，信用卡消費依繳款日列計。帳戶間移動只計算進出上述帳戶的差額。</p>
      <p class="cz-dim">${f.d?'最近 '+f.d.n+' 天的非固定支出平均每天 '+L.fmt(f.per||f.d.v)+'。':''}這是依紀錄推算的金額，無法代表即時銀行餘額。</p>
    </details>
    <div class="le-acts"><${Btn} size="s" icon="calendar-clock" onClick=${()=>go('bills')}>待繳帳單</${Btn}>
      <${Btn} size="s" icon="banknote" onClick=${()=>go('income')}>收入管理</${Btn}></div>
  </section>`;
  const list=html`<section class="le-card le-day le-upcoming">
    <header><h2>收付時間軸</h2><small>${f.ev.length} 筆</small></header>
    ${f.ev.slice(0,n).map((e,i)=>html`<button type="button" class="le-row" key=${i} onClick=${()=>go(e.route)}>
      ${e.sub?html`<${CatIcon} c=${iconFor(e.sub)}/>`:html`<span class="le-ci t-cheese"><${Icon} n=${e.icon}/></span>`}
      <span class="le-row-t"><b translate=${e.trial?'no':null}>${e.name}</b><small>${fmtDate(e.date)}${e.trial?' · 試算':''}${e.date<T?' · 待核對':e.date===T?' · 今天':''}</small></span>
      <span class=${cx('le-a',e.v>0&&'is-in')}><b>${e.hidden?'••••':(e.v>0?'+':'−')+L.fmt(Math.abs(e.v))}</b></span></button>`)}
    ${more}
    ${!f.ev.length&&html`<p class="le-nil">這段時間尚無預定收付。</p>`}
  </section>`;
  return wide?html`<div class="le-two is-flow"><div class="le-main">${main}</div><aside>${list}</aside></div>`:
    html`<div class="le-main">${main}${list}</div>`;
}
