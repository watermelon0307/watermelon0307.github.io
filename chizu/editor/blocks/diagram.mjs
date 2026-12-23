// 流程圖：打字就會自動排好。時序圖、類別圖也是同一塊，看第一行怎麼寫。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { useSize, download, cx } from '../../core/ui/hooks.mjs';
import { sheet, toast } from '../../core/ui/overlay.mjs';
import { defineBlock } from '../registry.mjs';
import { readDiagram, isBlank, sayDiagram } from './diagram-read.mjs';
import { CodeArea } from './code.mjs';
import { Box, Tool, More, Wait, Offline, useHeavy, useNear, copy } from './kit.mjs';

const load = () => import('./diagram-draw.mjs');
const HINT = { flow: '開始 --> 準備材料\n準備材料 --> {夠嗎？}\n{夠嗎？} -- 夠 --> 開工\n{夠嗎？} -- 不夠 --> 去買', sequence: '小明->>芝芝: 幫我找資料\n芝芝-->>小明: 找到了', class: 'class 動物 {\n  名字\n  叫()\n}\n動物 <|-- 貓' };

function DiagramBlock({ block, update, api, readOnly, selected }) {
  const box = useRef(), text = block.content || '', model = useMemo(() => readDiagram(text), [text]), blank = isBlank(model), near = useNear(box), [D, err, again] = useHeavy('diagram', load, near && !blank), dim = useSize(box), narrow = (dim?.w || 800) < 560;
  const [edit, setEdit] = useState(false), good = useRef(null), typing = !readOnly && (edit || blank), bad = model.bad[0];
  const out = useMemo(() => { if (!D || blank) return null; try { return (good.current = D.drawDiagram(model, { narrow })); } catch (e) { console.warn(e); return good.current; } }, [D, model, narrow]);
  const solid = () => D.solidSvg(out.svg, box.current), name = '流程圖';
  const png = async () => { try { download(await D.svgToPng(solid(), out.w, out.h, { bg: D.solidSvg('var(--surface)', box.current) }), name + '.png'); } catch { toast('圖片沒有存成功，再試一次', { tone: 'bad' }); } };
  const more = () => [{ label: '存成圖片', icon: 'download', run: png }, { label: '存成 SVG', icon: 'file-code', run: () => download(solid(), name + '.svg', 'image/svg+xml') }, { label: '複製文字', icon: 'copy', run: () => copy(text) }];
  const zoom = () => sheet(() => html`<div class="eb-dw-z" dangerouslySetInnerHTML=${{ __html: out.svg }} />`, { title: '放大看', size: 'full' });
  return html`<${Box} kind="dia" ...${{ selected, readOnly }} tools=${out && html`<${Tool} n="pencil" label="改文字" on=${edit} onClick=${() => setEdit(!edit)} /><${Tool} n="maximize-2" label="放大看" onClick=${zoom} /><${More} items=${more} />`}>
    <div ref=${box}>${err && !blank ? html`<${Offline} what="流程圖" again=${again} />` : out && !blank ? html`<div class=${cx('eb-dw', bad && typing && 'is-old')} style=${{ '--w': Math.round(out.w) + 'px' }} role="img" aria-label=${sayDiagram(model)} onDblClick=${() => !readOnly && setEdit(true)} dangerouslySetInnerHTML=${{ __html: out.svg }} />` : !blank && html`<${Wait} h=${160} />`}
      ${typing && html`<${CodeArea} value=${text} api=${api} id=${block.id} wrap label="流程圖的文字" placeholder=${HINT.flow} onInput=${(content) => { setEdit(true); update({ content }, { label: '改流程圖', merge: 'dia' + block.id }); }} />
        ${blank && text.trim() ? html`<p class="eb-tip is-pre">${`例如\n${HINT[model.kind]}`}</p>` : bad && html`<p class="eb-err" role="note">第 ${bad.line} 行看不懂：${bad.text}</p>`}`}</div></${Box}>`;
}
defineBlock({ type: 'diagram', name: '流程圖', group: 'visual', icon: 'workflow', keywords: 'diagram flowchart mermaid uml 流程 步驟 架構', View: DiagramBlock, toText: (b) => sayDiagram(readDiagram(b.content)), turnInto: ['code'], from: (b) => ({ content: b.content || '' }),
  variants: [{ id: 'diagram', name: '流程圖', icon: 'workflow', fields: null }, { id: 'sequence', name: '時序圖', icon: 'arrow-left-right', keywords: 'sequence uml 先後 互動', fields: { content: 'sequenceDiagram\n' } }, { id: 'classes', name: '類別圖', icon: 'boxes', keywords: 'class uml 物件 繼承', fields: { content: 'classDiagram\n' } }] });
