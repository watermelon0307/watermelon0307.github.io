// 權限：助手和自動化要動東西時，哪些可以直接做。用量：這台裝置記的次數與自己訂的上限。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { PERMS, PERM_DEFAULT, toolList, tools } from '../../core/registry.mjs';
import { me, quota, coins, openWarmth } from '../../core/account.mjs';
import { providers } from '../../ai/providers.mjs';
import { UNITS, SPANS, usedIn, byDay } from '../../ai/limits.mjs';
import { Section, List, Row, Field, Input, Seg, Select, Btn, IconBtn, Note, menu, useAsync } from '../../core/ui.mjs';

const DO = [{ v: 'allow', label: '直接做' }, { v: 'ask', label: '先問' }, { v: 'deny', label: '不行' }];
const SAY = { read: '搜尋與讀取內容', create: '新增待辦、筆記、日程', update: '修改已有的內容', delete: '丟進垃圾桶', share: '產生分享內容', external: '連到外部服務與 MCP' };
export function Perms() {
  const cls = settings.get('perm.class', {}), own = settings.get('perm.tool', {}), names = Object.keys(own);
  const setTool = (n, v) => { const o = { ...own }; if (v) o[n] = v; else delete o[n]; settings.set('perm.tool', Object.keys(o).length ? o : undefined); };
  const add = (e) => { const by = new Map(); for (const t of toolList()) if (!own[t.name] && t.perm !== 'read') by.set(t.name, t); return menu(e.currentTarget, [...by.values()].slice(0, 80).map((t) => ({ label: t.title, hint: PERMS[t.perm], run: () => setTool(t.name, 'ask') })), { title: '單獨設定哪一個' }); };
  return html`<${Section} title="分類權限"><${List}>${Object.entries(PERMS).map(([k, n]) => html`<${Field} key=${k} row label=${n} hint=${SAY[k]}><${Seg} size="s" label=${n} value=${cls[k] || PERM_DEFAULT[k]} options=${DO} onChange=${(v) => { const o = { ...cls, [k]: v }; if (v === PERM_DEFAULT[k]) delete o[k]; settings.set('perm.class', Object.keys(o).length ? o : undefined); }} /></${Field}>`)}</${List}></${Section}><p class="cz-dim">付款、寄信、一次動 5 筆以上，永遠會先問。</p>
  <${Section} title="單獨設定" action=${html`<${Btn} size="s" icon="plus" onClick=${add}>新增</${Btn}>`}>${names.length ? html`<${List}>${names.map((n) => html`<${Field} key=${n} row label=${tools.get(n)?.title || n}><span class="ag-two"><${Select} size="s" label=${tools.get(n)?.title || n} value=${own[n]} options=${DO} onChange=${(v) => setTool(n, v)} /><${IconBtn} n="x" size="s" label="改回分類的設定" onClick=${() => setTool(n)} /></span></${Field}>`)}</${List}>` : html`<p class="cz-dim">有例外時才需要，例如某個工具永遠先問。</p>`}</${Section}>
  <${Section} title="紀錄"><${List}><${Row} icon="list" title="操作紀錄" sub="誰做了什麼，可以復原" href="#/dev/log" /><${Row} icon="eye" title="AI 看得到什麼" sub="哪些種類不給看" href="#/settings/privacy" /></${List}></${Section}>`;
}

const num = (n) => Math.round(n).toLocaleString('en-US');
export function Usage() {
  const day = usedIn('day'), month = usedIn('month'), days = byDay(14), sum = (r) => Object.entries(r).reduce((n, [k, v]) => n + (k === 'day' ? 0 : v), 0), top = Math.max(1, ...days.map(sum)), limits = settings.get('ai.limits', {}), list = providers().map((p) => ({ p, u: usedIn('month', { only: p.id }) })).filter((x) => x.u.calls), signed = me.value.signedIn, [q, bad] = useAsync(() => (signed ? quota() : null), [signed]);
  const put = (span, unit, v) => settings.set('ai.limits', { ...limits, [span]: { ...limits[span], [unit]: +v || undefined } });
  return html`<dl class="ag-sum">${[['今天', day], ['這個月', month]].map(([t, u]) => html`<div key=${t}><dt>${t}</dt><dd><b>${num(u.calls)}</b> 次</dd><small>${u.tokens ? `${num(u.tokens)} token` : '還沒有用到 token'}${u.coins ? `・${num(u.coins)} 虹幣` : ''}</small></div>`)}</dl>
  ${month.calls > 0 && html`<div class="ag-bars" role="img" aria-label=${`最近 14 天，最多一天 ${num(top)} 次`}>${days.map((r) => html`<i key=${r.day} title=${`${r.day.slice(5).replace('-', '/')}　${num(sum(r))} 次`} style=${{ '--h': sum(r) / top }} />`)}</div><p class="ag-axis"><span>${days[0].day.slice(5).replace('-', '/')}</span><span>今天</span></p>`}
  ${list.length > 0 && html`<${Section} title="各個模型" note="這個月"><${List}>${list.map(({ p, u }) => html`<${Row} key=${p.id} icon="cpu" title=${p.name} sub=${`平均 ${(u.ms / u.calls / 1000).toFixed(1)} 秒`} meta=${`${num(u.calls)} 次`} />`)}</${List}></${Section}>`}
  <${Section} title="上限" note="到了就先停，本機模型不算">${SPANS.map((s) => html`<div class="ag-lim" key=${s.id}><b>${s.name}</b>${UNITS.map((u) => html`<label key=${u.id}><${Input} type="number" min="0" inputmode="numeric" value=${limits[s.id]?.[u.id] ? String(limits[s.id][u.id]) : ''} placeholder="不限" aria-label=${`${s.name}${u.name}上限`} onInput=${(v) => put(s.id, u.id, v)} /><small>${u.name}</small></label>`)}</div>`)}</${Section}>
  <${Section} title="餘溫額度">${signed ? html`<${List}><${Row} icon="cat" title=${q?.name || '官方芝芝 AI'} sub=${bad ? '現在讀不到，等一下再看' : q ? `今天對話 ${num(q.used?.chat || 0)}${q.limits?.chat ? ` / ${num(q.limits.chat)}` : ''}` : '讀取中'} meta=${coins.value != null ? `虹幣 ${num(coins.value)}` : ''} onClick=${() => openWarmth('Store.html', '#usage')} /></${List}>` : html`<${Note} action=${html`<${Btn} size="s" onClick=${() => openWarmth('Settings.dc.html')}>去登入</${Btn}>`}>登入後才看得到額度。</${Note}>`}</${Section}>`;
}
