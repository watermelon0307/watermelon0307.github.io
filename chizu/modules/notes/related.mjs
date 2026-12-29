import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Check, Icon, sheet, toast } from '../../core/ui.mjs';
import { nameOf } from './data.mjs';
import { connectPairs, connectionData, scopeFor, stillCurrent, uniquePairs } from './related-data.mjs';
import { compare } from './related-run.mjs';

function Related({ scope, open, close, done, valid }) {
  const [pairs, setPairs] = useState(null), [chosen, setChosen] = useState(new Set());
  const [failed, setFailed] = useState(false), [attempt, retry] = useState(0), saved = useRef(false);
  // 其他分頁同步、移動資料夾或上鎖都可能發生在等待期間。過期的結果連一幀也不顯示。
  store.all('note');
  const current = stillCurrent(scope, valid);
  useEffect(() => {
    if (!current) { setPairs(null); setChosen(new Set()); setFailed(false); return; }
    const ctrl = new AbortController();
    const run = async () => {
      try {
        const data = await connectionData(scope, ctrl.signal);
        if (ctrl.signal.aborted || !stillCurrent(scope, valid)) return;
        const groups = await compare(data, ctrl.signal);
        if (!ctrl.signal.aborted && stillCurrent(scope, valid)) setPairs(uniquePairs(groups, data.linked));
      } catch {
        if (!ctrl.signal.aborted) setFailed(true);
      }
    };
    const timer = setTimeout(run);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [current, attempt]);
  if (saved.current) return null;
  if (!current) return html`<p role="status">筆記已變動。請回到清單重新比對。</p>`;
  if (failed) return html`<div class="nt-related"><p role="alert">無法完成比對，筆記都還在原處。</p>
    <${Btn} onClick=${() => { setFailed(false); retry(x => x + 1); }}>再試一次</${Btn}></div>`;
  const visit = note => { if (stillCurrent(scope, valid)) { close(); open(note); } };
  const select = pair => setChosen(old => {
    const next = new Set(old);
    if (next.has(pair)) next.delete(pair); else next.add(pair);
    return next;
  });
  const save = () => {
    if (saved.current || !chosen.size) return;
    try {
      if (!connectPairs(scope, [...chosen], valid)) return toast('筆記已變動，請重新比對');
    } catch { return toast('無法建立關聯，已取消這次變更', { tone: 'bad' }); }
    saved.current = true;
    close();
    done?.();
    toast(`已連起 ${chosen.size} 組筆記`, { undo: true });
  };
  const row = pair => {
    const notes = [scope.get(pair.from), scope.get(pair.to)], on = chosen.has(pair);
    return html`<li class=${on ? 'is-on' : ''} key=${JSON.stringify([pair.from, pair.to])}>
      <div><${Check} label=${'選取' + notes.map(nameOf).join('和')} on=${on} onChange=${() => select(pair)} />
        <button type="button" class="nt-why" aria-pressed=${on} onClick=${() => select(pair)}>${pair.why}</button></div>
      ${notes.map(note => html`<button type="button" class="nt-related-note" key=${note.id} onClick=${() => visit(note)}>
        <${Icon} n="note" /><span>${nameOf(note)}</span><${Icon} n="chevron-right" /></button>`)}
    </li>`;
  };
  return html`<div class="nt-related">
    <p>本機比對 ${scope.size} 篇，略過上鎖、唯讀和封存筆記。</p>
    ${!pairs ? html`<p role="status">正在找共同主題…</p>`
      : !pairs.length ? html`<p role="status">還沒找到適合連起來的筆記。可以試試有相同標籤的幾篇。</p>`
      : html`<p role="status">找到 ${pairs.length} 組。點標題看原文，勾選要連起來的筆記。</p>
        <ul>${pairs.map(row)}</ul>
        <footer><${Btn} kind="primary" block disabled=${!chosen.size} onClick=${save}>建立關聯${chosen.size ? ' · ' + chosen.size + ' 組' : ''}</${Btn}></footer>`}
  </div>`;
}

export function openRelated(notes, open, done, valid) {
  const scope = scopeFor(notes);
  if (!stillCurrent(scope, valid)) return toast('筆記已變動，請重新比對');
  if (scope.size < 2) return toast('需要至少兩篇可編輯且未封存的筆記');
  return sheet(({ close }) => html`<${Related} scope=${scope} open=${open} close=${close} done=${done} valid=${valid} />`, { title: '找出相關筆記' });
}
