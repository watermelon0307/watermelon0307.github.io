// 快捷鍵中心：看得到全部、找得到、改得動；撞到別人或瀏覽器不給用時說清楚。
import { html, useState, useLayoutEffect, useRef } from '../../core/lib.mjs';
import { commandList, modules, defineCommand, tools } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { Search, Seg, Btn, Kbd, Icon, Empty, dialog, confirm, toast, showKey, useMore, cx, loadCSS } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { comboOf, tidy, keysOf, flowKeys, judge, setKeys, bindable, toolCommand } from './keymap.mjs';
import { has } from '../../core/find.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function Recorder({ c, close }) {
  const [combo, set] = useState(''), box = useRef(), own = settings.get('keys.custom', {})[c.id], now = keysOf(c), r = combo ? judge(combo, c.id) : null;
  useLayoutEffect(() => {
    // 錄的時候先攔下來，不然按到現有的快捷鍵會真的執行。畫面一出來就要開始攔，不能等到畫完之後
    const h = (e) => { if (e.target.closest?.('button') && (e.key === 'Enter' || e.key === ' ')) return; const k = comboOf(e); if ((k === 'esc' || k === 'tab' || k === 'shift+tab') || e.isComposing) return; e.preventDefault(); e.stopImmediatePropagation(); if (k) set(k); };
    window.addEventListener('keydown', h, true); box.current?.focus(); return () => window.removeEventListener('keydown', h, true);
  }, []);
  const save = (take) => { if (take) setKeys(take.id, ''); if (c.tool) defineCommand(toolCommand(tools.get(c.id.slice(5)))); setKeys(c.id, [].concat(c.keys || []).map(tidy)[0] === combo && [].concat(c.keys).length === 1 ? undefined : combo); close(); toast(take ? `「${take.title}」的快捷鍵讓給「${c.title}」了` : `${showKey(combo)}：${c.title}`); };
  return html`<div class="st-rec"><output ref=${box} tabindex="0" class=${cx(combo && 'is-on')} aria-live="polite">${combo ? showKey(combo) : html`<span>按下想用的鍵，例如 ${showKey('alt+k')}</span>`}</output>
    <p class=${cx(r?.level === 'bad' && 'is-bad')}>${r ? r.text : now.length ? `現在是 ${now.map(showKey).join(' 或 ')}` : '現在沒有快捷鍵'}</p>
    <div class="cz-form" style=${{ width: '100%', gap: '8px' }}>${r?.other && !r.other.flow ? html`<${Btn} kind="primary" block onClick=${() => save(r.other)}>換給這個用</${Btn}>` : html`<${Btn} kind="primary" block disabled=${!r || r.level === 'bad'} onClick=${() => save()}>儲存</${Btn}>`}
      ${now.length > 0 && html`<${Btn} kind="plain" block onClick=${() => { setKeys(c.id, ''); close(); }}>不用快捷鍵</${Btn}>`}${own !== undefined && c.keys && html`<${Btn} kind="plain" block onClick=${() => { setKeys(c.id, undefined); close(); }}>用預設的 ${[].concat(c.keys).map(showKey).join(' 或 ')}</${Btn}>`}</div></div>`;
}
const change = (c) => dialog(({ close }) => html`<${Recorder} c=${c} close=${close} />`, { title: c.title });

export default function Keys() {
  const pane = usePane(), [q, setQ] = useState(''), [all, setAll] = useState('mine'), custom = settings.get('keys.custom', {}), k = q.trim().toLowerCase();
  const known = commandList(), ids = new Set(known.map((c) => c.id)), list = [...known, ...bindable().map(toolCommand).filter((c) => !ids.has(c.id))], flows = flowKeys();
  const hit = (c) => !k || has(`${c.title} ${c.keywords || ''} ${modules.get(c.module)?.name || ''} ${keysOf(c).map(showKey).join(' ')} ${keysOf(c).join(' ')}`, k);
  const shown = list.filter((c) => (k || all === 'all' || keysOf(c).length || custom[c.id] === '') && hit(c)), [max, mark] = useMore(shown.length, 80);
  const groups = new Map(); for (const c of shown.slice(0, max)) { const g = c.tool ? '芝芝會做的事' : modules.get(c.module)?.name || '到處都能用'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
  const names = [...groups.keys()].sort((a, b) => (b === '到處都能用') - (a === '到處都能用') || (a === '芝芝會做的事') - (b === '芝芝會做的事'));
  const row = (c) => { const now = keysOf(c); return html`<button type="button" class="st-line is-tap has-lead" key=${c.id} onClick=${() => change(c)}><span class="st-lead"><${Icon} n=${c.icon || 'command'} /></span><span class="st-t"><b>${c.title}</b></span><span class="st-c"><span class=${cx('st-key', !now.length && 'is-none')}>${now.length ? now.slice(0, 2).map((x) => html`<${Kbd} key=${x}>${showKey(x)}</${Kbd}>`) : '沒有'}</span></span></button>`; };
  const reset = async () => { if (!(await confirm({ title: '全部換回預設的快捷鍵？', text: `你改過 ${Object.keys(custom).length} 個，會一起換回來。`, ok: '換回預設' }))) return; const old = custom; settings.set('keys.custom', undefined); toast('快捷鍵都換回預設了', { action: { label: '復原', run: () => settings.set('keys.custom', old) } }); };
  return html`<div class="st-keys"><header data-set="keylist"><${Search} value=${q} onInput=${setQ} placeholder="找一個動作，或按鍵" /><${Seg} label="顯示哪些" value=${all} options=${[{ v: 'mine', label: '有快捷鍵的' }, { v: 'all', label: '全部' }]} onChange=${setAll} /></header>
    ${names.map((g) => html`<section key=${g}><h2>${g}</h2><div class="st-lines">${groups.get(g).map(row)}</div></section>`)}
    ${flows.length > 0 && !k && html`<section><h2>自動化</h2><div class="st-lines">${flows.map((f) => html`<button type="button" class="st-line is-tap has-lead" key=${f.id} onClick=${() => pane.go('#/flow/edit/' + f.id)}><span class="st-lead"><${Icon} n=${f.icon} /></span><span class="st-t"><b>${f.title}</b><small>在流程裡改</small></span><span class="st-c"><span class="st-key"><${Kbd}>${showKey(f.keys)}</${Kbd}></span></span></button>`)}</div></section>`}
    ${!shown.length && html`<${Empty} small icon="keyboard" title="沒有找到" text="試試別的說法，或切到「全部」。" />`}${mark}
    <div class="st-foot" data-set="keyreset">${Object.keys(custom).length > 0 && html`<${Btn} size="s" onClick=${reset}>全部換回預設</${Btn}>`}<${Btn} size="s" kind="plain" icon="workflow" onClick=${() => pane.go('#/flow/quick')}>按一個鍵跑一整套動作</${Btn}></div></div>`;
}
