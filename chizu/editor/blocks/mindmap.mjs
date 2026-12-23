// 心智圖：內容就是一段縮排的文字，圖由 graph/mind.mjs 畫，捲到附近才載入。
import { html, useRef, useState } from '../../core/lib.mjs';
import { toast } from '../../core/ui/overlay.mjs';
import { blocksToText } from '../../fmt/blocks.mjs';
import { defineBlock } from '../registry.mjs';
import { Box, More, Wait, Offline, HeightGrip, useHeavy, useNear } from './kit.mjs';

const load = () => import('../../graph/mind.mjs');
function MindBlock({ block, update, api, readOnly, selected }) {
  const box = useRef(), handle = useRef(), near = useNear(box), [G, err, again] = useHeavy('mind', load, near), [live, setLive] = useState(null), h = live ?? (block.h || 360), look = { structure: block.structure || 'both', look: block.look || 'soft' };
  const items = () => [
    { label: '存成圖片', icon: 'download', run: () => Promise.resolve(handle.current?.save?.('png')).catch(() => toast('圖片沒有存成功，再試一次', { tone: 'bad' })) },
    { label: '變成清單', icon: 'list-tree', run: () => { handle.current?.commit?.(); toList(api, api.block(block.id) || block); } }
  ];
  const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) api.selectBlocks([block.id]); };
  return html`<${Box} kind="mind" ...${{ selected, readOnly }} tools=${G && html`<${More} items=${items} />`}><div ref=${box} class="eb-mm" style=${{ height: h + 'px' }} onKeyDown=${readOnly ? undefined : key} data-live="">
      ${err ? html`<${Offline} what="心智圖" again=${again} />` : !G ? html`<${Wait} h=${h} />` : html`<${G.MindMap} value=${block.content || ''} readOnly=${readOnly} handle=${handle} label="心智圖" options=${{ ...look, tones: block.tones, spacing: block.spacing, textScale: block.textScale, embed: true }} onOptions=${(p) => update(p, { label: '心智圖的樣子' })} onChange=${(content) => update({ content }, { label: '改心智圖', merge: 'mind' + block.id })} />`}</div>
    ${!readOnly && html`<${HeightGrip} h=${h} min=${240} max=${1200} onLive=${setLive} onDone=${(v) => update({ h: v }, { label: '調整高度', merge: 'h' + block.id })} />`}</${Box}>`;
}
const linesOf = (text) => String(text || '').split('\n').filter((l) => l.trim()).map((l) => ({ in: Math.min(6, Math.floor(/^[ \t]*/.exec(l)[0].replace(/\t/g, '  ').length / 2)), t: l.replace(/^\s*(?:[-*+]\s+|\d+[.)]\s+)?/, '') }));
async function toList(api, b) { const { createBlock } = await import('../registry.mjs'); api.replace([b.id], linesOf(b.content).map((l) => createBlock('bullet', { content: l.t, indent: l.in })), { label: '變成清單' }); }
defineBlock({ type: 'mindmap', name: '心智圖', group: 'visual', icon: 'network', keywords: 'mindmap brainstorm tree 樹狀圖 發想 組織圖 魚骨圖', View: MindBlock, toText: (b) => b.content || '', turnInto: ['code'], from: (b) => ({ content: b.content ?? blocksToText([b]) }) });
