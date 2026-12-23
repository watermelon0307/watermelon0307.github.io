// 一組指令：像貼在螢幕旁邊的小抄。按一下就複製，下面一行說明它在做什麼、要小心什麼。
import { html, useState, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { snapshot } from '../../core/versions.mjs';
import { Page, Icon, IconBtn, Btn, Input, Area, EditText, TagField, menu, objectMenu, useSort, toast } from '../../core/ui.mjs';
import { cmdsOf, newCmd, parseCmds } from './data.mjs';
import { dangersOf } from './danger.mjs';
import { Tokens, Risks, quickCopy } from './parts.mjs';
import { common } from './one.mjs';

function Edit({ c, done, cancel, fresh }) {
  const [cmd, setCmd] = useState(c.cmd), [say, setSay] = useState(c.say || ''), box = useRef(), save = () => (cmd.trim() ? done({ ...c, cmd: cmd.trim(), say: say.trim() }) : cancel()), out = (e) => { if (!box.current?.contains(e.relatedTarget)) save(); };
  useLayoutEffect(() => { box.current?.querySelector('textarea')?.focus({ preventScroll: true }); }, []);
  const paste = (e) => { const t = e.clipboardData?.getData('text/plain') || ''; if (!fresh || cmd || !t.trim().includes('\n') || /\\\s*$/m.test(t)) return; const l = parseCmds(t); if (l.length > 1) { e.preventDefault(); done(l); } };   // 一次貼好幾行就變成好幾個
  return html`<li class="sn-ed" ref=${box} onFocusOut=${out} onKeyDown=${(e) => { if (e.key === 'Escape') { e.stopPropagation(); cancel(); } }}><${Area} class="is-code" value=${cmd} rows=${1} aria-label="指令" placeholder="指令，用 \${名稱} 留空格" spellcheck=${false} autocapitalize="off" onInput=${setCmd} onPaste=${paste} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); box.current.querySelector('input').focus(); } }} /><${Input} value=${say} placeholder="在做什麼" aria-label="說明" onInput=${setSay} onEnter=${save} /></li>`;
}
export function CmdSet({ s, back }) {
  const pane = usePane(), narrow = pane.size === 'narrow', rows = cmdsOf(s), list = useRef(), [edit, setEdit] = useState(null), put = (cmds, label) => { snapshot(s.id, '改之前'); store.update(s.id, { cmds }, { label }); };
  useSort(list, { handle: '.sn-grip', onSort: ({ id, to, index }) => { const l = rows.filter((c) => c.id !== id), me = rows.find((c) => c.id === id); if (!me) return; l.splice(index ?? to, 0, me); put(l, '換順序'); } });
  const done = (c) => { setEdit(null); if (Array.isArray(c)) put([...rows, ...c], '加指令'); else if (rows.some((x) => x.id === c.id)) { const old = rows.find((x) => x.id === c.id); if (old.cmd !== c.cmd || old.say !== c.say) put(rows.map((x) => (x.id === c.id ? c : x)), '改指令'); } else put([...rows, c], '加指令'); };
  const drop = (c) => { put(rows.filter((x) => x.id !== c.id), '拿掉指令'); toast('拿掉了', { undo: true }); }, move = (c, d) => { const i = rows.indexOf(c), l = rows.slice(); l.splice(i, 1); l.splice(i + d, 0, c); put(l, '換順序'); };
  const act = (e, c, i) => menu(e.currentTarget, [{ label: '改', icon: 'pencil-line', run: () => setEdit(c.id) }, { label: '往上移', icon: 'arrow-up', disabled: !i, run: () => move(c, -1) }, { label: '往下移', icon: 'arrow-down', disabled: i === rows.length - 1, run: () => move(c, 1) }, '-', { label: '拿掉', icon: 'trash-2', danger: true, run: () => drop(c) }]);
  return html`<${Page} class="sn-one sn-set" back=${narrow ? back : undefined} title=${html`<${EditText} value=${s.title} placeholder="沒有名稱的指令集" onSave=${(title) => store.update(s.id, { title }, { label: '改名' })} />`} more=${() => [...common(s), '-', ...objectMenu(s, { hide: ['open', 'rename', 'tags', 'copy'] })]}>
    <div class="sn-meta"><${TagField} value=${s.tags || []} onChange=${(tags) => store.update(s.id, { tags }, { label: '標籤' })} /></div>
    <ol class="sn-cmds" ref=${list} data-list="cmds">${rows.map((c, i) => (edit === c.id ? html`<${Edit} key=${c.id} c=${c} done=${done} cancel=${() => setEdit(null)} />` : html`<li key=${c.id} data-id=${c.id}><button type="button" class="sn-cmd" aria-label=${`複製：${c.cmd}`} onClick=${(e) => quickCopy(e.currentTarget, s, c.cmd, 'bash')}><code><${Tokens} text=${c.cmd} lang="bash" /></code>${c.say && html`<p>${c.say}</p>`}</button><span class="sn-cmd-a"><${Icon} n="grip-vertical" class="sn-grip" /><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => act(e, c, i)} /></span><${Risks} list=${dangersOf(c.cmd, 'bash')} /></li>`))}
      ${edit === 'new' && html`<${Edit} key="new" c=${newCmd()} fresh done=${done} cancel=${() => setEdit(null)} />`}</ol>
    ${edit !== 'new' && html`<${Btn} icon="plus" onClick=${() => setEdit('new')}>加指令</${Btn}>`}${rows.length > 0 && html`<p class="sn-hint">按一下就複製。</p>`}</${Page}>`;
}
