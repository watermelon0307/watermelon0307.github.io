// 一則一則整理：畫面上只有一張紙條。做了決定就換下一張，最後說整理了什麼。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { useBare, usePane } from '../../core/router.mjs';
import { Page, IconBtn, Btn, Progress, cx, reduced, toast, useLatest, matchKey, inField, hasLayer } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { fresh } from './data.mjs';
import { Content, Decide } from './sorter.mjs';

const HOW = { keep: '留著', later: '晚點再看', toss: '丟掉' };
export function Focus({ close }) {
  const pane = usePane(), [ids, setIds] = useState(() => fresh.peek().map((o) => o.id).reverse()), [i, setI] = useState(0), [out, setOut] = useState(''), log = useRef([]), box = useRef(); useBare(pane.size === 'narrow');
  // 整理的時候又進來新的，接在後面
  const now = fresh.value; useEffect(() => { const more = now.map((o) => o.id).filter((x) => !ids.includes(x)); if (more.length) setIds((l) => [...l, ...more.reverse()]); }, [now.length]);
  const left = ids.slice(i).filter((x) => store.get(x)?.state === 'new' && !store.peek(x).deletedAt), o = left[0] && store.peek(left[0]), total = log.current.length + left.length;
  const gone = (text, r) => { log.current.push({ id: o.id, text, ...r }); const n = () => { setOut(''); setI(ids.indexOf(o.id) + 1); box.current?.scrollTo?.(0, 0); }; if (reduced.peek()) n(); else { setOut(r.how || 'go'); setTimeout(n, 170); } };
  const undo = () => { const l = log.current.pop(); if (!l) return; if (l.undoId) store.undoStep(l.undoId); setI(Math.max(0, ids.indexOf(l.id))); toast('回到上一則'); };
  const live = useLatest({ undo, close }); useEffect(() => { const h = (e) => { if (hasLayer() || e.isComposing || e.defaultPrevented) return; if (e.key === 'Escape') { e.preventDefault(); if (inField(e.target)) e.target.blur(); else live.current.close(); } else if (matchKey(e, 'mod+z') || (e.key === 'z' && !inField(e.target))) { if (inField(e.target)) return; e.preventDefault(); e.stopPropagation(); live.current.undo(); } }; document.addEventListener('keydown', h, true); return () => document.removeEventListener('keydown', h, true); }, []);
  const head = html`<div class="ib-prog"><${Progress} value=${log.current.length} max=${total || 1} label="整理了多少" /><small>${o ? `${log.current.length + 1} / ${total}` : ''}</small></div>`;
  if (!o) { const by = new Map(); for (const l of log.current) { const k = l.how ? HOW[l.how] : kindInfo(store.peek(l.ids?.[0])?.kind).name; by.set(k, (by.get(k) || 0) + 1); } return html`<${Page} class="ib-focus" title="" actions=${html`<${IconBtn} n="x" label="關閉" onClick=${close} />`} end=${false}><div class="ib-fin"><${Face} mood="happy" size=${96} /><h2>${log.current.length ? '整理完了' : '沒有要整理的'}</h2>${log.current.length > 0 && html`<p>${[...by].map(([k, n]) => `${k} ${n} 則`).join('、')}</p>`}<div>${log.current.length > 0 && html`<${Btn} icon="undo-2" onClick=${undo}>回到上一則</${Btn}>`}<${Btn} kind="primary" onClick=${close}>回收件箱</${Btn}></div></div></${Page}>`; }
  return html`<${Page} class="ib-focus" scrollRef=${box} title=${head} back=${false} actions=${html`<${IconBtn} n="undo-2" label="回到上一則" disabled=${!log.current.length} onClick=${undo} /><${IconBtn} n="x" label="關閉" onClick=${close} />`} end=${false}><div class=${cx('ib-f1', out && 'to-' + out)} key=${o.id}><div class="ib-card"><${Content} o=${o} big /></div><${Decide} o=${o} gone=${gone} keys=${!out} /></div>
    ${pane.size !== 'narrow' && html`<p class="ib-hint"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 選去處　<kbd>Enter</kbd> 放進去　<kbd>4</kbd> 留著　<kbd>5</kbd> 晚點　<kbd>6</kbd> 丟掉　<kbd>Z</kbd> 上一則</p>`}</${Page}>`;
}
