// 計算：一行一個算式，右邊就是結果。可以取名字、帶單位，後面的行接著用。
import { html, useMemo, useRef } from '../../core/lib.mjs';
import { useNow, cx } from '../../core/ui/hooks.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { popover, toast } from '../../core/ui/overlay.mjs';
import { nowISO } from '../../core/time.mjs';
import { evaluateNote, NOTE_HELP } from '../../calc/calcnote.mjs';
import { rateBook } from '../../modules/calc/rates.mjs';
import { defineBlock, createBlock } from '../registry.mjs';
import { Box, Tool, leaveKeys, copy } from './kit.mjs';

const bare = (t) => t.replace(/^([−-]?[\d,]+(?:\.\d+)?)/, (n) => n.replace(/,/g, '').replace('−', '-'));      // 複製出去的數字不帶千分位，才能貼進試算表
export const calcLines = (text) => evaluateNote(text, { now: nowISO(), rates: rateBook().values });

function Help({ onPick, close }) {
  return html`<ul class="eb-help">${NOTE_HELP.map((h) => html`<li key=${h.title}><button type="button" onClick=${() => { onPick(h.example); close(); }}><small>${h.title}</small><code>${h.example}</code><b>${h.result}</b></button></li>`)}</ul>`;
}
const HINT = '機票 = 12000\n飯店 3200 * 3\n總和';
export function CalcPaper({ text, onInput, readOnly, onKeyDown, areaRef }) {
  const minute = Math.floor(+useNow(60000) / 60000), book = rateBook(), rows = useMemo(() => calcLines(text), [text, book, minute]), ghost = !text && !readOnly, lines = (ghost ? HINT : text).split('\n');
  return html`<div class="eb-cp"><div class=${cx('eb-cp-m', ghost && 'is-ghost')}>${lines.map((line, i) => { const r = rows[i] || {}; return html`<div key=${i} class=${cx('eb-cp-l', r.kind && 'is-' + r.kind)}><span aria-hidden=${readOnly ? undefined : 'true'}>${line || '\u200b'}</span>
      ${r.kind === 'value' ? html`<button type="button" class=${r.name ? 'is-named' : ''} title="複製" onClick=${() => copy(bare(r.display))}>${r.display}</button>` : r.kind === 'error' ? html`<button type="button" class="is-bad" aria-label=${r.error} title=${r.error} onClick=${() => toast(r.error, { icon: 'circle-alert' })}><${Icon} n="circle-alert" /></button>` : null}</div>`; })}</div>
    ${!readOnly && html`<textarea ref=${areaRef} class="eb-cp-t" value=${text} data-enter="" aria-label="算式" placeholder=${HINT} spellcheck=${false} autocapitalize="off" autocomplete="off" autocorrect="off" onInput=${(e) => onInput(e.currentTarget.value)} onKeyDown=${onKeyDown} />`}</div>`;
}
function CalcBlock({ block, update, api, readOnly, selected }) {
  const text = block.content || '', area = useRef(), put = (content) => update({ content }, { merge: 'calc' + block.id, label: '改算式' });
  const key = (e) => { if (e.isComposing || leaveKeys(e, api, block.id)) return; if (e.key === 'Backspace' && !text) { e.preventDefault(); api.replace([block.id], [createBlock('paragraph')]); } };
  const all = () => { const rows = calcLines(text); return text.split('\n').map((l, i) => (rows[i]?.kind === 'value' ? `${l} → ${rows[i].display}` : l)).join('\n'); };
  return html`<${Box} kind="calc" ...${{ selected, readOnly }} tools=${html`<${Tool} n="copy" label="連結果一起複製" onClick=${() => copy(all())} /><${Tool} n="circle-help" label="可以怎麼寫" onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${Help} close=${close} onPick=${(t) => { put(text.trim() ? text.replace(/\n*$/, '\n') + t : t); area.current?.focus(); }} />`, { width: 330 })} />`}>
    <${CalcPaper} text=${text} readOnly=${readOnly} areaRef=${area} onInput=${put} onKeyDown=${key} /></${Box}>`;
}
defineBlock({ type: 'calc', name: '計算', group: 'math', icon: 'calculator', keywords: 'calculator calc sum 算式 計算機 加總 記帳 單位換算', View: CalcBlock, turnInto: ['code', 'math'], from: (b) => ({ content: b.content || '' }),
  toText: (b) => { const text = b.content || '', rows = calcLines(text); return text.split('\n').map((l, i) => (rows[i]?.kind === 'value' && !l.includes(rows[i].display) ? `${l} = ${rows[i].display}` : l)).join('\n'); } });
