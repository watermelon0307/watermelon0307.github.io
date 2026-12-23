// 原始內容：從別的地方帶進來、芝芝還不會顯示的格式，一個字都不改地留著。
import { html, useState } from '../../core/lib.mjs';
import { toast } from '../../core/ui/overlay.mjs';
import { defineBlock } from '../registry.mjs';
import { CodeArea } from './code.mjs';
import { Box, Tool, copy } from './kit.mjs';
import { langOf } from './tokens.mjs';

const TURN = { html: async (t) => (await import('../../fmt/html.mjs')).htmlToBlocks(t), md: async (t) => (await import('../../fmt/md.mjs')).mdToBlocks(t).blocks, markdown: (t) => TURN.md(t) };
function RawBlock({ block, update, api, readOnly, selected }) {
  const text = block.content || '', [all, setAll] = useState(false), long = readOnly && text.length > 2000 && !all, turn = TURN[String(block.format || '').toLowerCase()];
  const go = async () => { try { const got = await turn(text), list = Array.isArray(got) ? got : got?.blocks; if (!list?.length) throw new Error('空的'); api.replace([block.id], list, { label: '轉成一般內容' }); } catch (e) { console.warn(e); toast('這段轉不過去，先原樣留著', { tone: 'warn' }); } };
  return html`<${Box} kind="code" class="is-raw" ...${{ selected, readOnly }}><header class="eb-ch"><span>原始內容${block.format ? `（${block.format}）` : ''}</span><i />
      ${!readOnly && turn && text.trim() && html`<${Tool} n="wand-sparkles" label="轉成一般內容" text="轉成一般內容" onClick=${go} />`}<${Tool} n="copy" label="複製" onClick=${() => copy(text)} /></header>
    <${CodeArea} value=${long ? text.slice(0, 2000) : text} lang=${langOf(block.format)} readOnly=${readOnly} wrap api=${api} id=${block.id} label="原始內容" placeholder="貼上要原樣保留的內容" onInput=${(content) => update({ content }, { merge: 'code' + block.id, label: '打字' })} />
    ${long && html`<button type="button" class="eb-more" onClick=${() => setAll(true)}>展開全部</button>`}</${Box}>`;
}
defineBlock({ type: 'raw', name: '原始內容', group: 'more', icon: 'file-code', keywords: 'raw html source 原樣', View: RawBlock, toText: (b) => b.content || '', turnInto: ['code'], from: (b) => ({ content: b.content || '' }) });
