// 訂閱簿：一個月、一年實際花多少，接下來三十天哪天會扣，想取消的放在最上面。
import { html, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { WEEK, addDays, diffDays, fmtShort, startOfWeek, today, weekday } from '../../core/time.mjs';
import { Btn, Card, Empty, Icon, IconBtn, List, Page, Row, Section, Tile, confirm, cx, menu, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { accountName, base, entries } from '../ledger/data.mjs';
import { cycleOf, perYear } from '../ledger/cycles.mjs';
import { comingDates, dueIn } from '../ledger/due.mjs';
import { money, num } from '../ledger/money.mjs';
import { pending, roll } from '../ledger/plan.mjs';
import { Days } from '../ledger/list.mjs';
import { Waiting } from '../ledger/month.mjs';
import { quitHelp } from './services.mjs';
import { rise, setSub, subOf, subs, totals } from './data.mjs';
import { openSub } from './form.mjs';
import { loadCSS } from '../../core/ui.mjs';

loadCSS(new URL('../ledger/style.css', import.meta.url).href);
const clip = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s),
  price = (s) => (s.amount == null ? '沒填金額' : s.currency === base() ? num(s.amount) : money(s.amount, s.currency));
const when = (s, t) =>
  s.off
    ? '已停'
    : s.state === 'trial' && s.trial
      ? `試用到 ${fmtShort(s.trial)}・${dueIn(s.trial, t)}`
      : s.next
        ? `${cycleOf(s.cycle).label}・${fmtShort(s.next)} 扣（${dueIn(s.next, t)}）`
        : cycleOf(s.cycle).label;

/** 三十天的格子：哪天會扣、扣多少，一眼看出擠在哪幾天 */
function Grid({ list, open }) {
  const t = today(),
    end = addDays(t, 30),
    from = startOfWeek(t),
    n = Math.ceil((diffDays(from, end) + 1) / 7) * 7,
    by = new Map();
  for (const s of list) for (const d of comingDates(s, t, end)) (by.get(d) || by.set(d, []).get(d)).push(s);
  const pick = (e, l) =>
    l.length === 1
      ? open(l[0])
      : menu(
          e.currentTarget,
          l.map((s) => ({ label: s.title, icon: s.icon, hint: price(s), run: () => open(s) }))
        );
  return html`<div class="sb-grid" role="group" aria-label="接下來三十天的扣款">${Array.from({ length: 7 }, (_, i) => html`<span key=${'w' + i} class="sb-w">${WEEK[weekday(addDays(from, i)) % 7]}</span>`)}${Array.from({ length: n }, (_, i) => { const d = addDays(from, i), l = by.get(d) || [], out = d < t || d > end, sum = l.reduce((a, s) => a + (s.currency === base() ? s.amount || 0 : 0), 0), day = +d.slice(8), name = day === 1 || (i === 0 && !out) ? fmtShort(d) : day; return l.length ? html`<button type="button" key=${d} class=${cx('sb-d has', d === t && 'is-today')} aria-label=${`${fmtShort(d)}：${l.map((s) => s.title).join('、')}`} onClick=${(e) => pick(e, l)}><small>${name}</small><span><${Icon} n=${l[0].icon} size=${18} />${l.length > 1 ? html`<i>${l.length}</i>` : ''}</span><em>${sum ? num(Math.round(sum)) : ''}</em></button>` : html`<span key=${d} class=${cx('sb-d', out && 'is-out', d === t && 'is-today')}><small>${name}</small></span>`; })}</div>`;
}
/** 怎麼取消：網址、步驟，取消完按一下 */
function Quit({ s }) {
  const help = quitHelp(s.title),
    url = s.url || help.url,
    steps = (s.steps || help.steps).split('\n').filter(Boolean),
    stop = () => {
      setSub(s.id, { state: 'off', quit: false }, `「${s.title}」已經取消`);
      toast(`「${s.title}」停了，不再算進每月花費`, { undo: true, icon: 'check' });
    };
  return html`<div class="sb-quit">${steps.map((p, i) => html`<p key=${i}>${p}</p>`)}<div class="sb-acts">${url && html`<a class="cz-btn is-soft sz-m" href=${url} target="_blank" rel="noopener noreferrer"><${Icon} n="external-link" /><span>打開取消的頁面</span></a>`}<${Btn} icon="check" onClick=${stop}>已經取消了</${Btn}></div></div>`;
}
const drop = async (s, pane) => {
  if (await confirm({ title: `刪掉「${s.title}」？`, text: '記過的帳會留著。只是不訂了的話，標成「已經取消」就好，還查得到。', ok: '刪掉', danger: true })) {
    store.remove([s.id], { label: `刪掉訂閱「${s.title}」` });
    toast('刪掉了', { undo: true });
    pane.go('#/subs', { replace: true });
  }
};

function One({ s }) {
  const pane = usePane(),
    t = today(),
    up = rise(s),
    paid = entries().filter((e) => e.subId === s.id),
    wait = pending().filter((d) => d.what === 'sub' && d.id === s.id),
    more = (e) =>
      menu(e.currentTarget, [
        { label: '改內容', icon: 'pencil', run: () => openSub(s) },
        s.off
          ? {
              label: '又開始訂了',
              icon: 'repeat',
              run: () => {
                setSub(s.id, { state: 'on', next: s.next < t ? t : s.next }, '重新訂閱');
                toast('又開始算了', { undo: true });
              }
            }
          : {
              label: '已經取消了',
              icon: 'check',
              run: () => {
                setSub(s.id, { state: 'off', quit: false }, `「${s.title}」已經取消`);
                toast('停了，不再算進每月花費', { undo: true });
              }
            },
        '-',
        { label: '刪掉', icon: 'trash-2', danger: true, run: () => drop(s, pane) }
      ]);
  return html`<${Page} key=${s.id} title=${s.title} back actions=${html`<${IconBtn} n="dots-three" label="更多" onClick=${more} />`} class="lg sb"><div class="sb-one">
    <div class="sb-top"><${Tile} n=${s.icon} size=${52} /><div><p class="lg-total"><b>${s.amount == null ? '—' : num(s.amount)}</b><span>${s.currency === 'TWD' ? '元' : s.currency}・${cycleOf(s.cycle).label}</span></p><p class="lg-sub">${s.off ? '已經停了' : [s.state === 'trial' && s.trial ? `試用到 ${fmtShort(s.trial)}（${dueIn(s.trial, t)}）` : s.next && `下次 ${fmtShort(s.next)}（${dueIn(s.next, t)}）`, s.amount > 0 && s.cycle !== 'year' && `一年 ${money(Math.round(perYear(s.amount, s.cycle)), s.currency)}`, s.account && accountName(s.account)].filter(Boolean).map((x, i, l) => html`<span>${x}${i < l.length - 1 ? '・' : ''}</span>`)}</p></div></div>
    <div class="sb-acts">${!s.off && html`<${Btn} icon=${s.quit ? 'undo-2' : 'log-out'} onClick=${() => { setSub(s.id, { quit: !s.quit }, s.quit ? '還是留著' : '標成想取消'); if (!s.quit) toast('標好了，扣款前會提醒你', { undo: true }); }}>${s.quit ? '還是留著' : '想取消'}</${Btn}>`}<${Btn} icon="pencil" onClick=${() => openSub(s)}>改內容</${Btn}></div>
    ${wait.length > 0 && html`<${Section} title="等你確認"><${Card}><${Waiting} list=${wait} /></${Card}></${Section}>`}
    ${s.quit && !s.off && html`<${Section} title="怎麼取消"><${Card}><${Quit} s=${s} /></${Card}></${Section}>`}
    ${s.prices.length > 1 && html`<${Section} title="價格" note=${up ? `上次${up.diff > 0 ? '漲' : '降'}了 ${num(Math.abs(up.diff))}（${Math.round(Math.abs(up.rate) * 100)}%）` : undefined}><${Card}><ol class="sb-price">${[...s.prices].reverse().map((p, i, a) => { const prev = a[i + 1], diff = prev && prev.cur === p.cur ? p.amount - prev.amount : 0; return html`<li key=${p.from + i}><span>${p.from.replaceAll('-', '/')} 起</span><b class="lg-n">${num(p.amount)}</b><small>${diff ? (diff > 0 ? '+' : '−') + num(Math.abs(diff)) : ''}</small></li>`; })}</ol></${Card}></${Section}>`}
    ${s.note && html`<${Section} title="備註"><p class="sb-note">${s.note}</p></${Section}>`}
    ${paid.length > 0 && html`<${Section} title="扣過的" note=${`${paid.length} 次`}><${Days} list=${paid} /></${Section}>`}</div></${Page}>`;
}

export default function Subs({ path = [], query = {} }) {
  const pane = usePane(),
    t = today(),
    one = path[0] && subOf(path[0]);
  usePlace({ title: one ? one.title : '訂閱簿', ids: one ? [one.id] : subs().slice(0, 40).map((s) => s.id) });
  useEffect(() => {
    roll();
  }, []);
  useEffect(() => {
    if (query.new) {
      pane.go('#/subs', { replace: true });
      openSub();
    }
  }, [query.new]);
  if (path[0]) return one ? html`<${One} s=${one} />` : html`<${Page} title="訂閱簿" back class="lg sb"><${Empty} small icon="repeat" title="這個訂閱不在了" action=${html`<${Btn} onClick=${() => pane.go('#/subs', { replace: true })}>看全部訂閱</${Btn}>`} /></${Page}>`;
  const all = subs(),
    on = all.filter((s) => !s.off).sort((a, b) => (a.next || '9').localeCompare(b.next || '9')),
    off = all.filter((s) => s.off),
    quit = on.filter((s) => s.quit),
    sum = totals(on),
    wait = pending().filter((d) => d.what === 'sub'),
    open = (s) => pane.go('#/subs/' + s.id),
    wide = pane.size !== 'narrow' && pane.width > 760,
    end = addDays(t, 30),
    soon = on.reduce((a, s) => a + comingDates(s, t, end).length * (s.currency === base() ? s.amount || 0 : 0), 0);
  const row = (s) => {
    const up = rise(s),
      hot = up && up.diff > 0 && diffDays(up.at, t) <= 120;
    return html`<${Row} key=${s.id} class="lg-row" icon=${s.icon} title=${s.title} sub=${[when(s, t), hot && `漲了 ${num(up.diff)}`].filter(Boolean).join('・')} meta=${html`<span class="lg-n">${price(s)}</span>`} onClick=${() => open(s)} />`;
  };
  const add = html`<${IconBtn} n="plus" label="新增訂閱" onClick=${() => openSub()} />`;
  if (!all.length) return html`<${Page} title="訂閱簿" actions=${add} class="lg sb"><${Empty} art=${html`<${Chizu} state="read" size=${128} label="" />`} title="有哪些東西每個月自動扣款？" text="記下來就看得到一年總共多少，扣款前也會先提醒你。" action=${html`<${Btn} kind="primary" size="l" icon="plus" onClick=${() => openSub()}>新增訂閱</${Btn}>`} /></${Page}>`;
  return html`<${Page} key="all" title="訂閱簿" actions=${add} class="lg sb"><div class=${cx('sb-cols', wide && 'is-wide')}><div>
    <div class="lg-hero"><p class="lg-cap">平均一個月</p><p class="lg-total"><b>${num(sum.month)}</b><span>${sum.base === 'TWD' ? '元' : sum.base}</span></p><p class="lg-sub">一年 ${money(sum.year, sum.base)}・${on.length} 個訂閱</p>${sum.foreign.length > 0 && html`<p class="lg-hint">${sum.foreign.slice(0, 2).map((s) => clip(s.title, 14)).join('、')}${sum.foreign.length > 2 ? ` 等 ${sum.foreign.length} 個` : ''} 還沒有匯率，沒算進去。<a href="#/settings/ledger">填匯率</a></p>`}</div>
    ${wait.length > 0 && html`<${Section} title="扣款了嗎"><${Card}><${Waiting} list=${wait} /></${Card}></${Section}>`}
    <${Section} title="接下來 30 天" note=${soon ? `會扣 ${money(Math.round(soon), base())}` : undefined}><${Card}><${Grid} list=${on} open=${open} /></${Card}></${Section}></div><div>
    ${quit.length > 0 && html`<${Section} title="想取消的"><${Card}><${List}>${quit.map(row)}</${List}></${Card}></${Section}>`}
    <${Section} title=${quit.length ? '其他' : '全部'}>${on.length > quit.length ? html`<${Card}><${List}>${on.filter((s) => !s.quit).map(row)}</${List}></${Card}>` : html`<p class="lg-hint">沒有其他訂閱。</p>`}</${Section}>
    ${off.length > 0 && html`<${Section} title="已經停的"><${Card}><${List}>${off.map(row)}</${List}></${Card}></${Section}>`}</div></div></${Page}>`;
}
