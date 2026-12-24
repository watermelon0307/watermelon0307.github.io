// UI-001 自動化首頁：一句話、三個數字、今天的軌道、需要你處理的事、我的工作流。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, dateOf, timeOf } from '../../core/time.mjs';
import { headEnd, Btn, IconBtn, Icon, Seg, Toggle, Note, popover, menu, toast, cx } from '../../core/ui.mjs';
import { push, whyNot, enablePush } from '../../core/notify.mjs';
import { live, missed, runMissed, skipMissed, runStats, runsSig, stateInfo } from '../../flow/index.mjs';
import { StudioBack } from '../../shell/studio.mjs';
import { phone } from '../../shell/state.mjs';
import { usePlace } from '../../ai/context.mjs';
import { ended } from './live.mjs';
import { flows, flowOf, FlowIcon, State, groupName, triggerText, nextText, dayAt, useRuns, useLater, turn, launch, openMenu } from './parts.mjs';
import { DayLine } from './dayline.mjs';
import { FirstTime } from './first.mjs';

// ---------- 三個數字 ----------
const hours = (m) => (m < 60 ? [Math.round(m), '分'] : [(m / 60).toFixed(m < 600 ? 1 : 0).replace(/\.0$/, ''), '小時']);
const SavedWhy = () => html`<div class="fs-why"><b>節省時間怎麼算？</b><p>最近 30 天每次成功的執行，把做完的步驟加起來：每一步算你自己動手大約要花的時間（打開、複製、貼上、存檔）。預覽和失敗的不算。</p><p>這是估計值，只用來看趨勢。</p></div>`;
function Numbers({ on, runs }) {
  const n = runsSig.value, stats = useLater(() => runStats({ days: 30 }), [n]), ran = (runs || []).filter((r) => r.mode === 'live' && dateOf(r.startedAt) === today()).length, [v, u] = hours(stats?.savedMinutes || 0);
  return html`<dl class="fs-nums"><div><dt>運行中</dt><dd>${on}</dd></div><div><dt>今日執行</dt><dd>${ran}</dd></div>
    <div><dt>節省時間<button type="button" class="fs-q" aria-label="節省時間怎麼算" onClick=${(e) => popover(e.currentTarget, () => html`<${SavedWhy} />`)}><${Icon} n="info" /></button></dt><dd>${v}<small>${u}</small></dd></div></dl>`;
}

// ---------- 需要你處理的事：有事才出現 ----------
const seen = () => settings.get('flow.seen', []);
const markSeen = (id) => settings.set('flow.seen', (l = []) => [id, ...l].slice(0, 60));
// 每條流程只看最近一次：後來又成功了，就不用再提以前的失敗
function lastFailed(runs) {
  const done = new Set(), out = [];
  for (const r of runs || []) { if (r.mode !== 'live' || !ended(r) || done.has(r.flowId)) continue; done.add(r.flowId); if (r.status === 'failed' || r.status === 'timed_out') out.push(r); }
  return out.filter((r) => !seen().includes(r.id));
}
const nodeName = (run, key) => { const id = String(key || '').split('.').pop(); return run.flow?.nodes?.find((n) => n.id === id)?.name || ''; };
function Todo({ runs }) {
  const pane = usePane(), late = missed.value, waits = [...live.value.values()].map((s) => s.value).filter((r) => r.status === 'approval'), broken = lastFailed(runs), [all, setAll] = useState(false);
  const rows = [
    ...waits.map((r) => ({ key: r.id, tone: 'cocoa', icon: 'shield-check', title: `${r.name}等你確認`, sub: nodeName(r, Object.keys(r.nodes).find((k) => ['approval', 'unknown'].includes(r.nodes[k].status))), acts: html`<${Btn} size="s" onClick=${() => pane.go('#/flow/run/' + r.id)}>查看</${Btn}>` })),
    late.length > 0 && { key: 'late', tone: 'cheese', icon: 'clock-alert', title: `芝芝關著的時候，錯過了 ${late.length} 次`, sub: [...new Set(late.map((m) => flowOf(m).title))].slice(0, 3).join('、') + `・最近一次 ${dayAt(late.at(-1).at)}`, acts: html`<${Btn} size="s" onClick=${async () => { const n = late.length; await runMissed(late); toast(`正在補做 ${n} 次`); }}>補做</${Btn}><${Btn} size="s" kind="plain" onClick=${() => skipMissed(late)}>略過</${Btn}>` },
    ...broken.map((r) => ({ key: r.id, tone: 'bad', icon: 'circle-alert', title: `${r.name}${r.status === 'failed' ? '沒有成功' : '超過時間，停下來了'}`, sub: `${dayAt(r.startedAt)}・${r.error?.message || nodeName(r, r.error?.node) || '看看是哪一步'}`, acts: html`<${Btn} size="s" onClick=${() => pane.go('#/flow/doctor/' + r.id)}>看原因</${Btn}><${IconBtn} n="x" size="s" label="知道了，不用再提醒" onClick=${() => markSeen(r.id)} />` }))
  ].filter(Boolean);
  if (!rows.length) return null;
  return html`<section class="fs-todo" aria-label="需要你處理">${rows.slice(0, all ? 99 : 3).map((x) => html`<div key=${x.key} class=${'t-' + x.tone}><${Icon} n=${x.icon} /><span><b>${x.title}</b><small>${x.sub}</small></span><footer>${x.acts}</footer></div>`)}
    ${rows.length > 3 && !all && html`<button type="button" class="cz-more" onClick=${() => setAll(true)}>還有 ${rows.length - 3} 件</button>`}</section>`;
}
// 只講一次：網頁關掉就不會自己跑
function Honest() {
  const [busy, set] = useState(false), off = settings.get('flow.told', false), can = !push.value.on && !whyNot();
  if (off || !flows().some((f) => f.enabled)) return null;
  const remind = async () => { set(true); try { await enablePush(); toast('到點時會推播提醒你', { tone: 'ok' }); settings.set('flow.told', true); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); };
  return html`<div class="fs-told"><${Note} icon="info"><b>芝芝開著的時候才會自動執行。</b>關著時錯過的，下次打開會列出來，要不要補做由你決定。<footer>${can && html`<${Btn} size="s" busy=${busy} onClick=${remind}>到點時推播提醒我</${Btn}>`}<${Btn} size="s" kind="plain" onClick=${() => settings.set('flow.told', true)}>知道了</${Btn}></footer></${Note}></div>`;
}

// ---------- 我的工作流 ----------
const lastText = (f) => (f.lastRun ? html`<${State} s=${f.lastRun.status} label=${dayAt(f.lastRun.at)} />` : html`<span class="fs-none">還沒跑過</span>`);
function FlowRow({ f }) {
  const pane = usePane(), [busy, set] = useState(false), sub = [triggerText(f), groupName(f)].filter(Boolean).join(' · ');
  const preview = async () => { set(true); await launch(f, pane, { mode: 'draft' }); set(false); };
  return html`<li class=${cx('fs-flow', !f.enabled && 'is-off')} onContextMenu=${(e) => { e.preventDefault(); openMenu(e, f, pane); }}>
    <a href=${'#/flow/edit/' + f.id} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go('#/flow/edit/' + f.id); }}><${FlowIcon} flow=${f} /><span><b>${f.title || '未命名的自動化'}</b><small>${sub}</small></span></a>
    <span class="fs-next">${f.enabled ? html`<i class="fs-lit" />` : html`<${Icon} n="pause" />`}${nextText(f)}</span><span class="fs-last">${lastText(f)}</span>
    <${Btn} size="s" class="fs-pre" busy=${busy} onClick=${preview}>執行預覽</${Btn}><${Toggle} on=${f.enabled} label=${`啟用「${f.title}」`} onChange=${(v) => turn(f, v, pane)} /><${IconBtn} n="ellipsis" label="更多" class="fs-dots" onClick=${(e) => openMenu(e.currentTarget, f, pane)} /></li>`;
}
const byNext = (a, b) => (b.enabled ? 1 : 0) - (a.enabled ? 1 : 0) || (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || a.title.localeCompare(b.title, 'zh-Hant');
function MyFlows({ list }) {
  const pane = usePane(), [show, setShow] = useState('all'), on = list.filter((f) => f.enabled), pick = show === 'on' ? on : show === 'off' ? list.filter((f) => !f.enabled) : list;
  const rows = pick.slice().sort(byNext), max = 8;
  return html`<section class="fs-mine"><header><h2>我的工作流</h2><${Seg} size="s" label="篩選" value=${show} onChange=${setShow} options=${[{ v: 'all', label: '全部', count: list.length }, { v: 'on', label: '已啟用', count: on.length }, { v: 'off', label: '已暫停', count: list.length - on.length }]} /></header>
    ${rows.length ? html`<ul class="fs-flows">${rows.slice(0, max).map((f) => html`<${FlowRow} key=${f.id} f=${f} />`)}</ul>` : html`<p class="fs-quiet">${show === 'on' ? '目前沒有啟用中的。把右邊的開關打開就會開始。' : '沒有暫停的，都在運作。'}</p>`}
    <footer><${Btn} kind="plain" size="s" iconEnd="caret-right" onClick=${() => pane.go('#/flow/list')}>${rows.length > max ? `還有 ${rows.length - max} 條，全部管理` : '全部管理'}</${Btn}></footer></section>`;
}

// ---------- 整頁 ----------
// 側欄看得到「建立自動化」時，這裡就放一句話的輸入框，不重複同一顆按鈕；手機、並排的格子和很窄的時候放按鈕
function Begin({ main }) {
  const pane = usePane(), [text, set] = useState(''), t = text.trim(), start = () => pane.go('#/flow/new' + (t ? '?text=' + encodeURIComponent(t) : ''));
  if (!main || phone.value || pane.size === 'narrow') return html`<div class="fs-go"><${Btn} kind="primary" size="l" icon="plus" onClick=${start}>建立自動化</${Btn}><${Btn} size="l" icon="layout-grid" onClick=${() => pane.go('#/flow/quick')}>快捷執行</${Btn}></div>`;
  return html`<form class="fs-ask" onSubmit=${(e) => { e.preventDefault(); start(); }}><${Icon} n="sparkles" /><input value=${text} onInput=${(e) => set(e.currentTarget.value)} placeholder="每天晚上備份所有筆記" aria-label="想讓什麼自動完成" enterkeyhint="go" /><button type="submit">建立自動化</button></form>`;
}
export default function Home() {
  const pane = usePane(), list = flows(), [runs, error] = useRuns({ days: 3, limit: 400 }), main = pane.id === 'main';
  usePlace({ title: '自動化首頁', ids: list.slice(0, 5).map((f) => f.id) });
  const more = (e) => menu(e.currentTarget, [{ label: '快捷執行面板', icon: 'layout-grid', run: () => pane.go('#/flow/quick') }, { label: '匯入流程檔', icon: 'import', run: () => pane.go('#/flow/list?import=1') }, { label: '費用與預算', icon: 'coins', run: () => pane.go('#/flow/budget') }, { label: '自動化設定', icon: 'settings', run: () => pane.go('#/flow/settings') }]);
  return html`<div class="cz-page fs-home"><div class="cz-pb cz-scroll"><div class="fs-in">
    <header class="fs-hero"><div class="fs-top">${main && phone.value && html`<${StudioBack} />`}<p>CHIZU / FLOW STUDIO</p><span class="sp" /><${IconBtn} n="ellipsis" label="更多" onClick=${more} />${headEnd.value && html`<${headEnd.value} />`}</div>
      <h1>讓日常自動運轉。</h1><p>把重複的事情交給芝芝。</p>${list.length > 0 && html`<${Begin} main=${main} />`}</header>
    ${list.length === 0 ? html`<${FirstTime} />` : html`
      <div class="fs-panel"><${Numbers} on=${list.filter((f) => f.enabled).length} runs=${runs} /><${DayLine} runs=${runs || []} go=${pane.go} /></div>
      ${error && html`<${Note} tone="warn">執行紀錄暫時讀不到：${error.message}</${Note}>`}
      <${Todo} runs=${runs} /><${Honest} /><${MyFlows} list=${list} />`}
  </div></div></div>`;
}
