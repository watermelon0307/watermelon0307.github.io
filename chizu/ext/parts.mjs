// 把外掛的一個零件放到畫面上：小工具、區塊、預覽都用這裡。壞掉時只有這一格顯示「出錯了」，可以再試一次。
//   <ExtPart run={() => runExt('pomodoro')} part="week" props={{ size:'m', cfg }} setCfg={…} />
//   widgetFor(外掛 id, 小工具) → 今日頁用的元件　blockFor(外掛 id, 區塊) → 編輯器用的 View
import { html, useEffect, useRef, useState } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { today } from '../core/time.mjs';
import { usePane } from '../core/router.mjs';
import { Btn, Icon, Skeleton } from '../core/ui.mjs';
import { cleanTree } from './ui-check.mjs';
import { Tree } from './ui.mjs';
import { runExt, extOf, forgive } from './run.mjs';

const onScreen = (el) => { if (!el || document.hidden) return false; const r = el.getBoundingClientRect(); return r.bottom > -200 && r.top < innerHeight + 200 && r.width > 0; };
export function ExtBad({ error, onRetry, id }) {
  const pane = usePane(), line = error.line ? `（程式第 ${error.line} 行）` : '';
  return html`<div class="xv-bad" role="alert"><b><${Icon} n="triangle-alert" size=${18} />${error.kind === 'off' ? '這個外掛關著' : '這個外掛出錯了'}</b><p>${error.message}${error.message.startsWith('第') ? '' : line}</p><div class="cz-btns">${onRetry && error.kind !== 'off' && html`<${Btn} size="s" onClick=${onRetry}>再試一次</${Btn}>`}${id && html`<${Btn} size="s" kind="plain" onClick=${() => pane.go('#/store/ext/' + id)}>看這個外掛</${Btn}>`}</div></div>`;
}
export function ExtPart({ run, id, kind = 'widget', part, props, setCfg, update, onError }) {
  const [tree, setTree] = useState(null), [bad, setBad] = useState(null), [slip, setSlip] = useState(''), [turn, again] = useState(0), box = useRef(), view = useRef(null), hooks = useRef({}), sent = useRef(''), key = JSON.stringify(props || {});
  hooks.current = { setCfg, update, onError }; const fail = (e) => { setBad(e); hooks.current.onError?.(e); };
  useEffect(() => {
    let live = true, off = () => {}, timer = 0, wait = 0, day = today(); setBad(null); setSlip(''); sent.current = key; const quiet = (p) => p.catch((e) => { if (live && e.kind !== 'closed') setSlip(e.message); });
    const paint = (t) => { if (!live) return; try { setTree(cleanTree(t)); setBad(null); } catch (e) { fail(e); } };
    run().then((s) => s.open(kind, part, props || {}, { paint, error: (e) => live && fail(e), cfg: (p) => hooks.current.setCfg?.(p), update: (p, o) => hooks.current.update?.(p, o) })).then((v) => {
      if (!live) return v.close(); view.current = v; if (v.every > 0) timer = setInterval(() => { if (onScreen(box.current)) quiet(v.tick()); }, Math.max(1, v.every) * 1000);
      const again = () => { clearTimeout(wait); wait = setTimeout(() => live && quiet(v.fresh()), 350); }, back = () => { if (!document.hidden && day !== today()) { day = today(); again(); } };
      const stop = v.watch.length ? store.on((e) => { if (e.changes?.some((c) => v.watch.includes((c.after || c.before)?.kind)) || (e.type === 'remote' && e.ids?.some((x) => v.watch.includes(store.peek(x)?.kind)))) again(); }) : () => {}; document.addEventListener('visibilitychange', back); off = () => { stop(); clearTimeout(wait); document.removeEventListener('visibilitychange', back); };
    }).catch((e) => live && e.kind !== 'closed' && fail(e));
    return () => { live = false; clearInterval(timer); off(); view.current?.close(); view.current = null; };
  }, [run, kind, part, turn]);
  useEffect(() => { if (view.current && sent.current !== key) { sent.current = key; view.current.set(props || {}).catch((e) => setSlip(e.message)); } }, [key]);
  const send = (name, value) => { if (name) view.current?.event(name, value).then(() => setSlip(''), (e) => { if (e.kind !== 'closed') setSlip(e.message); }); };
  return html`<div class="xv" ref=${box} data-ext=${id}>${bad ? html`<${ExtBad} error=${bad} id=${id} onRetry=${() => { if (id) forgive(id); setTree(null); again(turn + 1); }} />` : tree ? html`<${Tree} node=${tree} send=${send} />` : html`<div class="xv-wait"><${Skeleton} lines=${2} /></div>`}${!bad && slip && html`<p class="xv-slip" role="alert">${slip}</p>`}</div>`;
}
const runners = new Map();
export const runnerOf = (extId) => { if (!runners.has(extId)) runners.set(extId, () => runExt(extId)); return runners.get(extId); };
export const widgetFor = (extId, w) => function ExtWidget({ size, cfg, setCfg, title }) { const hash = extOf(extId)?.hash; return html`<section class="xv-w"><header><h3>${title || w.name}</h3></header><${ExtPart} key=${hash} id=${extId} run=${runnerOf(extId)} part=${w.id} props=${{ size, cfg: cfg || {} }} setCfg=${setCfg} /></section>`; };
export const blockFor = (extId, b) => function ExtBlock({ block, update, readOnly }) {
  const rec = extOf(extId), pane = usePane(); if (!rec?.on) return html`<div class="xv-off"><${Icon} n="puzzle" size=${20} /><span>這一塊是「${rec?.title || extId}」的，${rec ? '現在關著' : '已經移除了'}。內容還在。</span><${Btn} size="s" onClick=${() => pane.go('#/store/ext/' + extId)}>${rec ? '打開' : '看看'}</${Btn}></div>`;
  return html`<${ExtPart} key=${rec.hash} id=${extId} run=${runnerOf(extId)} kind="block" part=${b.id} props=${{ block: block.data || {}, readOnly: !!readOnly }} update=${readOnly ? undefined : (p, o) => { update({ data: { ...block.data, ...p }, ...(typeof o?.text === 'string' ? { content: o.text.slice(0, 20000) } : {}) }, { merge: 'ext' + block.id }); }} />`;
};
