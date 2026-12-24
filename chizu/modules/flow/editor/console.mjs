// UI-010 控制台：下面那一條。平常說能不能跑；執行時說到哪一步，打開看每一步的紀錄，要確認的直接在這裡按。
import { html, useState, useEffect, useRef } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Btn, IconBtn, Icon, cx } from '../../../core/ui.mjs';
import { cancelRun, stateInfo, estimate } from '../../../flow/index.mjs';
import { ended } from '../live.mjs';
import { AskBox } from '../run.mjs';
import { clock, fmtMs, coinText } from '../parts.mjs';

export function Console({ doc, run, onClear, onGo, pct }) {
  const pane = usePane(), [open, setOpen] = useState(false), log = useRef(), auto = useRef(false), list = doc.issues.value.filter((x) => !x.perms), errs = list.filter((x) => x.level === 'error'), going = run && !ended(run), ask = run && Object.entries(run.nodes).filter(([, s]) => s.status === 'approval'), f = doc.flow.value, name = (k) => f.nodes.find((n) => n.id === String(k || '').split('.').pop())?.name, failed = run && ['failed', 'timed_out'].includes(run.status);
  useEffect(() => { if (failed || ask?.length) setOpen(true); else if (auto.current) setOpen(false); auto.current = !!ask?.length; }, [failed, ask?.length]); useEffect(() => { if (log.current) log.current.scrollTop = 1e6; }, [run?.log?.length, open]);
  const cost = estimate(f).perRun[1], st = run && stateInfo(run.status), say = run ? (going ? (ask.length ? '等你確認' : `${run.mode === 'draft' ? '試跑' : '執行'}中${pct ? `・${pct}` : ''}`) : `${run.mode === 'draft' ? '試跑' : '執行'}${st.name}・${fmtMs(run.ms)}${run.cost ? '・' + coinText(run.cost) : ''}`) : errs.length ? `${errs.length} 個地方要設定` : list.length ? `可以執行，有 ${list.length} 個提醒` : f.nodes.length ? `可以執行${cost ? `・每次最多 ${coinText(cost)}` : ''}` : '先加一個步驟';
  const can = run || list.length > 0;
  return html`<section class=${cx('fe-con', open && can && 'is-open')} aria-label="控制台"><header><button type="button" class="fe-con-t" disabled=${!can} aria-expanded=${open && !!can} onClick=${() => setOpen(!open)}><span class=${'t-' + (run ? st.tone : errs.length ? 'bad' : list.length ? 'warn' : 'ok')}><${Icon} n=${run ? st.icon : errs.length ? 'circle-alert' : list.length ? 'triangle-alert' : 'circle-check'} /></span><span role="status">${say}</span>${can && html`<${Icon} n=${open ? 'chevron-down' : 'chevron-up'} />`}</button>
      ${going ? html`<${Btn} size="s" icon="square" onClick=${() => cancelRun(run.id)}>停止</${Btn}>` : run && html`${failed && html`<${Btn} size="s" onClick=${() => pane.go('#/flow/doctor/' + run.id)}>看怎麼修</${Btn}>`}<${Btn} size="s" kind="plain" onClick=${() => pane.go('#/flow/run/' + run.id)}>看結果</${Btn}><${IconBtn} n="x" size="s" label="清掉執行狀態" onClick=${() => { setOpen(false); onClear(); }} />`}</header>
    ${open && can && html`<div class="fe-con-b cz-scroll" ref=${log}>${ask?.length > 0 && ask.map(([k, s]) => html`<${AskBox} key=${k} run=${run} k=${k} s=${s} />`)}
      ${run ? html`<ol class="fe-log">${(run.log || []).slice(-200).map((l, i) => html`<li key=${i} class=${'is-' + l.level}><time>${clock(l.at)}</time>${name(l.node) ? html`<button type="button" onClick=${() => onGo(String(l.node).split('.').pop())}>${name(l.node)}</button>` : html`<span>流程</span>`}<p>${l.text}</p></li>`)}</ol>` : html`<ul class="fe-iss">${list.map((x, i) => html`<li key=${i} class=${x.level === 'error' ? 't-bad' : 't-warn'}><${Icon} n=${x.level === 'error' ? 'circle-alert' : 'triangle-alert'} /><button type="button" disabled=${!x.node} onClick=${() => onGo(x.node, x.field)}>${x.node === 'trigger' ? '觸發：' : name(x.node) ? `${name(x.node)}：` : ''}${x.text}</button>${x.fix && html`<${Btn} size="s" onClick=${() => doc.set(x.fix.apply(doc.f))}>${x.fix.label}</${Btn}>`}</li>`)}</ul>`}</div>`}</section>`;
}
