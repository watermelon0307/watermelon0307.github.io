// 月份頁：花了多少、和上個月同一天比、預算還剩多少、每天的長短、花在哪裡、每一筆。點任何一塊就看到明細，左右滑換月份。
import { html, useMemo, useRef } from '../../core/lib.mjs';
import { fmtDate, today } from '../../core/time.mjs';
import { BarChart } from '../../charts/bar.mjs';
import { Btn, Card, Empty, Icon, IconBtn, Progress, Section, cx, menu, toast, loadCSS } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Prop } from '../../mascot/index.mjs';
import { base, budgetOf, entries, myCats, nameOf, rates } from './data.mjs';
import { catIcon, catName } from './cats.mjs';
import { dueIn } from './due.mjs';
import { money, num } from './money.mjs';
import { pay, pending, skip } from './plan.mjs';
import { Days } from './list.mjs';
import { budgetState, costOf, daysIn, isOut, monthKey, shiftMonth, sumUp, versus } from './sums.mjs';
import { askAmount } from './ask.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const monthName = (key, now = today()) => `${key.slice(0, 4) === now.slice(0, 4) ? '' : key.slice(0, 4) + ' 年 '}${+key.slice(5)} 月`;
const to = (key, q) => `#/ledger/month/${key}${q ? '?' + new URLSearchParams(q) : ''}`;

export function MonthNav({ value, onChange }) {
  const now = monthKey(today()),
    list = Array.from({ length: 18 }, (_, i) => shiftMonth(now, -i));
  return html`<div class="lg-nav"><${IconBtn} n="caret-left" label="上個月" onClick=${() => onChange(shiftMonth(value, -1))} /><button type="button" onClick=${(e) => menu(e.currentTarget, list.map((k) => ({ label: monthName(k), checked: k === value, run: () => onChange(k) })))}>${monthName(value)}<${Icon} n="caret-down" size=${16} /></button><${IconBtn} n="caret-right" label="下個月" disabled=${value >= now} onClick=${() => onChange(shiftMonth(value, 1))} /></div>`;
}
/** 左右滑換月份：橫的比直的多很多才算，圖表和輸入框上不搶 */
function useSwipe(go) {
  const s = useRef(null),
    g = useRef(go);
  g.current = go;
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      s.current = e.touches.length === 1 && t.clientX > 28 && !e.target.closest('input,.cz-seg') ? [t.clientX, t.clientY] : null;
    },
    onTouchEnd: (e) => {
      if (!s.current) return;
      const t = e.changedTouches[0],
        x = t.clientX - s.current[0],
        y = t.clientY - s.current[1];
      s.current = null;
      if (Math.abs(x) > 64 && Math.abs(x) > Math.abs(y) * 2.2) g.current(x < 0 ? 1 : -1);
    }
  };
}

/** 等你確認的：到了日子才出現，按了才記 */
export function Waiting({ list = pending() }) {
  const ok = async (d) => {
    try {
      const amount = d.amount || (await askAmount(`${d.title}這次多少錢`, d.currency));
      if (!amount) return;
      pay(d, { amount });
      toast(`記下了 ${d.title}`, { undo: true, icon: 'check' });
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
  };
  const more = (e, d) =>
    menu(e.currentTarget, [
      {
        label: '這次金額不一樣',
        icon: 'pencil',
        run: async () => {
          const n = await askAmount(`${d.title}這次多少錢`, d.currency, d.amount);
          if (n) {
            pay(d, { amount: n });
            toast(`記下了 ${d.title} ${money(n, d.currency)}`, { undo: true, icon: 'check' });
          }
        }
      },
      {
        label: '這次跳過',
        icon: 'x',
        run: () => {
          skip(d);
          toast(`這次的「${d.title}」跳過了`, { undo: true });
        }
      }
    ]);
  if (!list.length) return null;
  return html`<ul class="lg-wait">${list.map((d) => html`<li key=${d.key}><span><b>${d.title}</b><small>${[d.amount ? `${d.type === 'in' ? '收入 ' : ''}${money(d.amount, d.currency)}` : '金額每次不同', dueIn(d.date, today())].join('・')}</small></span><${Btn} size="s" onClick=${() => ok(d)}>${d.type === 'in' ? '收到了' : '記下'}</${Btn}><${IconBtn} n="dots-three" size="s" label=${`${d.title}的其他選項`} onClick=${(e) => more(e, d)} /></li>`)}</ul>`;
}
function Hero({ sum, vs, state, name, onBudget }) {
  const b = base();
  return html`<div class="lg-hero"><p class="lg-cap">${name}花了</p><p class="lg-total"><b>${num(sum.out)}</b><span>${b === 'TWD' ? '元' : b}</span></p>
    <p class="lg-sub">${[vs && (vs.diff === 0 ? `和上個月${vs.live ? '同一天' : ''}一樣` : `比上個月${vs.live ? '同一天' : ''}${vs.diff > 0 ? '多' : '少'} ${money(Math.abs(vs.diff), b)}`), sum.in > 0 && `收入 ${money(sum.in, b)}`].filter(Boolean).join('・') || (sum.count ? '' : '這個月還沒有記帳')}</p>
    ${state?.total ? html`<button type="button" class="lg-budget" onClick=${onBudget}><${Progress} value=${state.total.used} max=${state.total.limit} label="預算用了多少" /><span>${state.total.left >= 0 ? html`預算還有 <b>${money(state.total.left, b)}</b>` : html`比預算多 <b>${money(-state.total.left, b)}</b>`}</span><small>${state.days ? `剩 ${state.days} 天${state.perDay ? `，一天 ${num(state.perDay)}` : ''}` : ''}</small></button>` : html`<button type="button" class="lg-link" onClick=${onBudget}><${Icon} n="target" size=${18} />設定每月預算</button>`}
    ${sum.foreign.length > 0 && html`<p class="lg-hint">${sum.foreign.map((f) => money(f.amount, f.currency)).join('、')} 還沒有匯率，沒算進去。<a href="#/settings/ledger">填匯率</a></p>`}</div>`;
}
/** 一筆特別大的（房租、學費）會把其他天壓成一條線，抽出來另外寫在圖下面。→ { days, big:[帳] } */
export function daily(key, list, rates, now = today()) {
  const cost = (e) => costOf(e, rates) || 0,
    rows = list.filter(isOut).sort((a, b) => cost(b) - cost(a)),
    big = [],
    tallest = (l) => Math.max(0, ...sumUp(l, rates).days.values());
  while (rows.length > 3 && big.length < 3 && cost(rows[0]) > tallest(rows.slice(1)) * 2.5) big.push(rows.shift());
  const days = sumUp(rows, rates).days;
  return {
    big,
    days: Array.from({ length: daysIn(key) }, (_, i) => {
      const date = `${key}-${String(i + 1).padStart(2, '0')}`;
      return { date, value: date > now ? null : Math.round(days.get(date) || 0) };
    })
  };
}
export const Bars = ({ data, every = 'day', onPick, height = 128, labels = 'max' }) => html`<div class="lg-chart"><${BarChart} bare table=${false} legend=${false} data=${data} x="date" every=${every} series=${[{ key: 'value', name: '花了', color: 'var(--lg-bar)' }]} format="number" height=${height} valueLabels=${labels} onPick=${onPick} /></div>`;

function Where({ sum, state, open }) {
  const mine = myCats(),
    top = sum.cats[0]?.value || 1,
    limits = new Map((state?.cats || []).map((c) => [c.name, c]));
  return html`<div class="lg-where">${sum.cats.map((c) => { const l = limits.get(c.name); return html`<button type="button" key=${c.name} onClick=${() => open(c.name)}><${Icon} n=${catIcon(c.name, 'out', mine)} size=${20} /><span class="lg-where-n">${c.name}<small>${l ? (l.left >= 0 ? `還有 ${num(l.left)}` : `多 ${num(-l.left)}`) : `${Math.round((c.value / (sum.out || 1)) * 100)}%`}</small></span><b class="lg-n">${num(c.value)}</b><i style=${{ '--v': Math.max(0.012, c.value / top) }}></i></button>`; })}</div>`;
}

/** 從一整個月點進來：某個分類或某一天 */
function Part({ k, cat, day, list }) {
  const r = rates(),
    mine = list.filter((e) => (cat ? isOut(e) && catName(e.category) === cat : String(e.date).slice(0, 10) === day)),
    all = entries(),
    pane = usePane(),
    trend = useMemo(
      () =>
        cat
          ? Array.from({ length: 12 }, (_, i) => {
              const m = shiftMonth(k, i - 11);
              return {
                date: m + '-01',
                value: Math.round(
                  sumUp(
                    all.filter((e) => monthKey(e.date) === m && isOut(e) && catName(e.category) === cat),
                    r
                  ).out
                )
              };
            })
          : [],
      [all, cat, k]
    ),
    sum = sumUp(mine, r);
  return html`<div class="lg-part"><p class="lg-cap">${cat ? `${monthName(k)}的${cat}` : fmtDate(day, { week: true })}</p><p class="lg-total"><b>${num(sum.out)}</b><span>${base() === 'TWD' ? '元' : base()}</span></p><p class="lg-sub">${mine.length} 筆</p>
    ${cat && trend.filter((t) => t.value).length > 1 && html`<${Card}><${Bars} data=${trend} every="month" height=${120} onPick=${(d) => { const m = trend[d.index]?.date.slice(0, 7); if (m) pane.go(to(m, { cat }), { replace: true }); }} /></${Card}>`}
    ${mine.length ? html`<${Days} list=${mine} />` : html`<p class="lg-hint">這裡沒有記帳。</p>`}</div>`;
}

export function MonthPage({ k = monthKey(today()), query = {}, active, wide }) {
  const pane = usePane(),
    all = entries(),
    r = rates(),
    t = today(),
    list = useMemo(() => all.filter((e) => monthKey(e.date) === k), [all, k]),
    sum = useMemo(() => sumUp(list, r), [list, r.base, r.of]),
    vs = versus(all, k, t, r),
    state = budgetState(budgetOf(k), sum, k, t),
    move = (n) => {
      const next = shiftMonth(k, n);
      if (next <= monthKey(t)) pane.go(to(next), { replace: true });
    },
    swipe = useSwipe(move),
    wait = k === monthKey(t) ? pending() : [];
  usePlace({
    title: `記帳・${query.cat || query.day || monthName(k)}`,
    ids: [],
    kinds: ['expense'],
    text: sum.out ? `${monthName(k)}花了 ${num(sum.out)}：${sum.cats.slice(0, 8).map((c) => `${c.name} ${num(c.value)}`).join('、')}` : ''
  });
  if (query.cat || query.day) return html`<${Part} k=${k} cat=${query.cat} day=${query.day} list=${list} />`;
  const nothing = !all.length,
    chart = daily(k, list, r);
  return html`<div class=${cx('lg-month', wide && 'is-wide')} ...${swipe}><${MonthNav} value=${k} onChange=${(m) => pane.go(to(m), { replace: true })} />
    <div class="lg-cols" key=${k}><div class="lg-col">
      <${Hero} sum=${sum} vs=${vs} state=${state} name=${k === monthKey(t) ? '這個月' : monthName(k)} onBudget=${() => pane.go('#/ledger/budget')} />
      ${wait.length > 0 && html`<${Section} title="等你確認" note=${`${wait.length} 筆`}><${Card}><${Waiting} list=${wait} /></${Card}></${Section}>`}
      ${sum.out > 0 && html`<${Section} title="每一天"><${Card}><${Bars} data=${chart.days} onPick=${(d) => { const day = `${k}-${String(d.index + 1).padStart(2, '0')}`; if (sum.days.get(day)) pane.go(to(k, { day })); }} />${chart.big.length > 0 && html`<p class="lg-hint lg-big-ones">另外有 ${chart.big.map((e, i) => html`${i ? '、' : ''}<a href=${'#/ledger/' + e.id}>${nameOf(e)} ${num(costOf(e, r))}</a>`)}，沒畫在圖上</p>`}</${Card}></${Section}><${Section} title="花在哪裡"><${Card}><${Where} sum=${sum} state=${state} open=${(cat) => pane.go(to(k, { cat }))} /></${Card}></${Section}>`}
    </div><div class="lg-col">${list.length ? html`<${Section} title="每一筆" note=${`${list.length} 筆`}><${Days} list=${list} active=${active} /></${Section}>` : html`<${Empty} small art=${html`<${Prop} name="wallet" size=${88} />`} title=${nothing ? '還沒有記過帳' : `${monthName(k)}沒有記帳`} text=${nothing ? '按幾個數字就能記一筆。以前記在別的地方的，可以帶進來。' : k === monthKey(t) ? '' : '補記的時候，把日期改成那一天就好。'} action=${nothing ? html`<${Btn} icon="upload" onClick=${() => pane.go('#/ledger/import')}>匯入以前的帳</${Btn}>` : undefined} />`}</div></div></div>`;
}
