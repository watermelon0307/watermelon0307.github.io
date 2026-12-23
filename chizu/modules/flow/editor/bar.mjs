// 上方工具列：返回、名稱、版本、儲存狀態、檢查結果、試跑、執行、啟用、更多。窄的時候只留最常用的。
import { html } from '../../../core/lib.mjs';
import { store, saveState } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { Btn, IconBtn, Icon, EditText, Toggle, Seg, menu, popover, dialog, toast, cx, showKey } from '../../../core/ui.mjs';
import { TRIGGER, validate, cancelRun, versionsOfFlow } from '../../../flow/index.mjs';
import { toggleAI } from '../../../shell/ai.mjs';
import { turn, askPerms, flowMenu, copyFlow, saveFile, dayAt } from '../parts.mjs';
import { nodeInfo } from '../node-card.mjs';
import { fixIssue } from './props.mjs';

const SAVE = { saved: ['cloud-check', '已儲存'], saving: ['cloud-upload', '儲存中'], error: ['cloud-alert', '沒有存成功'] };
function Saved({ short }) { const [icon, text] = SAVE[saveState.value] || SAVE.saved, bad = saveState.value === 'error'; return html`<span class=${cx('fe-save', bad && 'is-bad')} role="status" title=${bad ? '瀏覽器沒有存成功，可能是空間滿了。先不要關掉這一頁。' : text}><${Icon} n=${icon} />${!short && html`<span>${text}</span>`}</span>`; }

// ---------- 檢查結果 ----------
/** 能自動修的一次修好。修一項可能讓另一項消失，所以每修一次就重新檢查 */
export function fixAll(s) {
  const before = s.issues.peek().filter((x) => x.fix).length; let n = 0;
  s.edit('修好檢查出來的問題', (f) => { const tried = new Set(); for (let x; (x = validate(f).find((y) => y.fix && !tried.has(y.node + y.text))) && n < 60; n++) { tried.add(x.node + x.text); f = x.fix.apply(f); } return f; });
  s.check(); if (before) toast(`已修好 ${before} 個地方`, { tone: 'ok', action: { label: '復原', run: s.undo } });
}
function Issues({ s, pane, close }) {
  const flow = s.flow.value, list = s.issues.value, can = list.filter((x) => x.fix), go = (x) => { close(); s.show(x.node || TRIGGER, { at: x.field }); };
  return html`<div class="fe-iss-p"><header><b>${list.length ? `有 ${list.length} 個地方要看一下` : '都沒有問題'}</b>${can.length > 1 && html`<${Btn} size="s" icon="wand-sparkles" onClick=${() => fixAll(s)}>能修的一次修好</${Btn}>`}</header>
    ${!list.length && html`<p class="fe-hint">可以執行了。先試跑一次，會送出或修改的步驟只給你看結果，不會真的做。</p>`}
    <ul>${list.map((x) => { const n = x.node && (x.node === TRIGGER ? TRIGGER : flow.nodes.find((y) => y.id === x.node)), i = n && nodeInfo(flow, n); return html`<li key=${x.key}><button type="button" class="fe-is-b" onClick=${() => (x.perms ? (close(), askPerms(flow)) : go(x))}><${Icon} n=${x.level === 'error' ? 'circle-alert' : 'info'} class=${x.level === 'error' ? 'is-bad' : 'is-warn'} /><span><b>${i?.name || '整條流程'}</b><small>${x.text}</small></span></button>${x.fix ? html`<${Btn} size="s" onClick=${() => fixIssue(s, x)}>${x.fix.label}</${Btn}>` : x.open ? html`<${Btn} size="s" onClick=${() => { close(); pane.go(x.open.path); }}>${x.open.label}</${Btn}>` : x.perms && html`<${Btn} size="s" onClick=${() => { close(); askPerms(flow); }}>看權限</${Btn}>`}</li>`; })}</ul></div>`;
}
function Check({ s, pane, short }) {
  const list = s.issues.value, bad = list.filter((x) => x.level === 'error').length, n = bad || list.length, text = bad ? `${bad} 個問題` : n ? `${n} 個提醒` : '沒有問題';
  return html`<button type="button" class=${cx('fe-chk', bad ? 't-bad' : n ? 't-warn' : 't-ok')} aria-label=${`檢查結果：${text}`} title=${text} onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${Issues} s=${s} pane=${pane} close=${close} />`, { width: 360, cls: 'fe-pick-pop' })}><${Icon} n=${bad ? 'circle-alert' : n ? 'info' : 'circle-check'} />${short ? n > 0 && html`<b>${n}</b>` : html`<span>${text}</span>`}</button>`;
}

// ---------- 版本、更多 ----------
async function versions(at, s, pane, save) {
  const list = (await versionsOfFlow(s.id).catch(() => [])).slice(0, 5);
  menu(at, [{ label: '把現在這樣存成一個版本', icon: 'bookmark-plus', hint: showKey('mod+s'), run: save }, ...(list.length ? ['-', ...list.map((v) => ({ label: `V${v.version}　${v.note || v.changes?.[0]?.text || ''}`.trim(), hint: dayAt(v.at), icon: 'history', run: () => pane.go('#/flow/versions/' + s.id) }))] : []), '-', { label: '看全部版本，或回到以前', icon: 'git-branch', run: () => pane.go('#/flow/versions/' + s.id) }], { title: '版本' });
}
const KEYS = [['/', '加一步'], ['方向鍵', '移動選到的步驟'], ['Tab', '走到下一個步驟'], ['Enter', '打開設定'], ['shift+F10', '這一步的選單，可以接線'], ['Delete', '刪除'], ['mod+c', '複製，可以貼到別條流程'], ['mod+v', '貼上'], ['mod+d', '再來一份'], ['mod+a', '全選'], ['mod+g', '組成群組'], ['mod+z', '復原'], ['mod+shift+z', '重做'], ['mod+s', '存成一個版本'], ['mod+enter', '執行'], ['F', '看全部'], ['space', '按住可以拖曳畫布']];
export const showKeys = () => dialog(() => html`<dl class="fe-keys">${KEYS.map(([k, t]) => html`<div key=${k}><dt>${t}</dt><dd><kbd>${k.includes('+') || k === 'space' ? showKey(k) : k}</kbd></dd></div>`)}</dl>`, { title: '鍵盤操作', size: 's' });

function more(e, s, pane, { save, small, view, setView }) {
  const flow = s.flow.peek(), base = flowMenu(flow, pane), of = (...names) => base.filter((x) => names.includes(x.label)), panel = (what) => { if (small) { s.sheet.value = what; return; } if (what === 'flow') s.choose([]); s.tab.value = what === 'vars' ? 'vars' : 'props'; s.pin.value = true; s.setSide(true); };
  menu(e, [
    ...(small ? [{ label: '復原', icon: 'undo-2', disabled: !s.past.peek().length, run: s.undo }, { label: '重做', icon: 'redo-2', disabled: !s.future.peek().length, run: s.redo }, '-'] : [{ label: view === 'steps' ? '改看畫布' : '改看步驟清單', icon: view === 'steps' ? 'workflow' : 'list', run: () => setView(view === 'steps' ? 'canvas' : 'steps') }]),
    { label: '流程設定', icon: 'sliders-horizontal', run: () => panel('flow') }, { label: '變數', icon: 'variable', run: () => panel('vars') }, { label: '自動排列', icon: 'wand-sparkles', run: s.tidy }, '-',
    { label: '存成一個版本', icon: 'bookmark-plus', hint: small ? undefined : showKey('mod+s'), run: save }, ...of('版本歷史', '執行紀錄', '分享'), '-',
    ...of('放進快捷面板', '從快捷面板拿掉'), { label: '複製一份來改', icon: 'copy', run: () => { const n = copyFlow(store.peek(s.id)); pane.go('#/flow/edit/' + n.id); toast(`已複製成「${n.title}」，先停用著`); } }, { label: '匯出流程檔', icon: 'download', hint: '不含任何金鑰', run: () => saveFile(flow) }, !small && { label: '鍵盤操作', icon: 'keyboard', run: showKeys }, '-', ...of('刪除')
  ].filter(Boolean), { title: flow.title });
}

export function Top({ s, play, save, view, setView }) {
  const pane = usePane(), small = pane.size === 'narrow', mid = pane.size === 'mid', flow = s.flow.value, active = s.active.value, run = s.run.value;
  const runBtn = active ? html`<${Btn} icon="square" class="fe-run" onClick=${() => { cancelRun(run.id); toast('已停止'); }}>停止</${Btn}>` : html`<${Btn} kind="primary" icon="play" class="fe-run" title=${`執行（${showKey('mod+enter')}）`} onClick=${() => play('live')}>執行</${Btn}>`;
  const on = html`<label class="fe-on"><${Toggle} on=${!!flow.enabled} size="s" label="啟用這條流程" onChange=${(v) => turn(flow, v, pane)} />${!mid && html`<span>${flow.enabled ? '啟用中' : '未啟用'}</span>`}</label>`;
  const views = html`<${Seg} size="s" value=${view} options=${small ? [{ v: 'steps', label: '步驟' }, { v: 'canvas', label: '畫布' }] : [{ v: 'canvas', icon: 'workflow', title: '畫布' }, { v: 'steps', icon: 'list', title: '步驟清單' }]} onChange=${setView} label="檢視方式" />`;
  return html`<header class="fe-top"><${IconBtn} n="arrow-left" label="回到我的工作流" onClick=${() => pane.go('#/flow/list')} />
      <div class="fe-top-t"><${EditText} tag="h1" value=${flow.title} placeholder="還沒取名" onSave=${(title) => title && s.edit('改名', (f) => ({ ...f, title }))} /><button type="button" class="fe-ver" title="版本" onClick=${(e) => versions(e.currentTarget, s, pane, save)}>V${flow.version}</button>${!small && html`<${Saved} short=${mid} />`}</div>
      ${!small && views}<${Check} s=${s} pane=${pane} short=${small || mid} />${!small && html`<${Btn} icon="eye" class="fe-dry" title="試跑：會送出、修改、刪除的步驟只預覽，不真的做" disabled=${active} onClick=${() => play('draft')}>${mid ? null : '試跑'}</${Btn}>`}${runBtn}${!small && on}
      ${!small && html`<${IconBtn} n="sparkles" class="is-ai" label="芝芝助理" onClick=${() => toggleAI()} />`}<${IconBtn} n="ellipsis" label="更多" onClick=${(e) => more(e, s, pane, { save, small, view, setView })} /></header>
    ${small && html`<div class="fe-sub">${views}<i class="fe-gap" /><${Btn} size="s" kind="plain" icon="eye" disabled=${active} onClick=${() => play('draft')}>試跑</${Btn}>${on}</div>`}`;
}
