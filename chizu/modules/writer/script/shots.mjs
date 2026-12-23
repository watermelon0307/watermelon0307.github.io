// 短影片腳本：一列一個鏡頭（秒數、畫面、旁白、字幕）。寬的地方是表格，手機是一張一張。
import { html, useRef } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Btn, IconBtn, Area, Icon, menu, toast, useSort, cx } from '../../../core/ui.mjs';
import { newBlockId } from '../../../fmt/blocks.mjs';
import { saveShots } from '../data.mjs';
import { newShot, shotTime, sayTime } from './format.mjs';
import { fmtSec } from './time.mjs';

export function Shots({ part }) {
  const shots = part.shots || [], ref = useRef(), wide = usePane().size === 'wide', live = useRef(); live.current = shots; let at = 0;
  const save = (list, label) => saveShots(part.id, list, label), put = (id, patch) => save(live.current.map((s) => (s.id === id ? { ...s, ...patch } : s))), total = shotTime(shots);
  useSort(ref, { handle: '.wr-sh-n', onSort: ({ id, index }) => { const me = live.current.find((s) => s.id === id), rest = live.current.filter((s) => s.id !== id); rest.splice(index, 0, me); save(rest, '調整鏡頭順序'); } });
  const add = (i = shots.length) => { const s = newShot(), l = [...shots]; l.splice(i, 0, s); save(l, '加一個鏡頭'); setTimeout(() => ref.current?.querySelector(`[data-id="${s.id}"] textarea`)?.focus(), 60); };
  const drop = (id) => { save(shots.filter((s) => s.id !== id), '刪除鏡頭'); toast('刪掉了', { undo: true }); };
  return html`<div class=${cx('wr-shots', wide && 'is-table')}>
    <p class="wr-sh-sum"><b>${fmtSec(total)}</b> 共 ${shots.length} 個鏡頭</p>
    ${wide && shots.length > 0 && html`<div class="wr-sh is-head" aria-hidden="true"><span>鏡頭</span><span>秒</span><span>畫面</span><span>旁白</span><span>字幕</span><span /></div>`}
    <div ref=${ref} data-list="shots">${shots.map((s, i) => { const from = at, need = sayTime(s); at += +s.sec || 0; return html`<div key=${s.id} data-id=${s.id} class="wr-sh">
      <button type="button" class="wr-sh-n" aria-label=${`第 ${i + 1} 個鏡頭，按住可以拖曳`}><b>${i + 1}</b><small class="num">${fmtSec(from)}</small></button>
      <label class="wr-sh-s"><input type="number" inputmode="decimal" min="0" step="0.5" value=${s.sec} aria-label="幾秒" onInput=${(e) => put(s.id, { sec: Math.max(0, +e.target.value || 0) })} /><span>秒</span></label>
      <label class="wr-sh-v"><span>畫面</span><${Area} rows=${1} value=${s.view} onInput=${(view) => put(s.id, { view })} placeholder="看到什麼" /></label>
      <label class="wr-sh-w"><span>旁白</span><${Area} rows=${1} value=${s.say} onInput=${(say) => put(s.id, { say })} placeholder="說什麼" />${need > (+s.sec || 0) && html`<small class="is-warn"><${Icon} n="clock" />念完大約要 ${need} 秒<button type="button" onClick=${() => put(s.id, { sec: Math.ceil(need * 2) / 2 })}>改成 ${Math.ceil(need * 2) / 2} 秒</button></small>`}</label>
      <label class="wr-sh-c"><span>字幕</span><${Area} rows=${1} value=${s.cap} onInput=${(cap) => put(s.id, { cap })} placeholder=${s.say ? '和旁白一樣就不用寫' : '畫面上的字'} /></label>
      <${IconBtn} n="ellipsis" size="s" label=${`第 ${i + 1} 個鏡頭的選單`} onClick=${(e) => menu(e.currentTarget, [{ label: '後面加一個', icon: 'plus', run: () => add(i + 1) }, { label: '複製一份', icon: 'copy', run: () => { const l = [...shots]; l.splice(i + 1, 0, { ...s, id: newBlockId() }); save(l, '複製鏡頭'); } }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => drop(s.id) }])} /></div>`; })}</div>
    <${Btn} icon="plus" onClick=${() => add()}>加一個鏡頭</${Btn}></div>`;
}
