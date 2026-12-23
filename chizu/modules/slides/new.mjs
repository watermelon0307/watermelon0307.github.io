// 新增簡報：先選內容從哪裡來，文字和筆記會先排成大綱給人改，再變成投影片。
import { html, useState, useMemo, useRef, useEffect } from '../../core/lib.mjs';
import { Page, Btn, Options, Field, Area, Input, Icon, Seg, toast, pickObject, pickFiles, cx, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { BlockEditor } from '../../editor/index.mjs';
import { aiReady } from '../../ai/agent.mjs';
import { RATIOS, newSlide, layoutOf } from './model.mjs';
import { LOOKS } from './looks.mjs';
import { Thumb } from './page.mjs';
import { createDeck } from './deck.mjs';
import { TemplateGrid } from './list.mjs';
import { list as templates, templateOf } from './templates.mjs';
import { textToDraft, noteToDraft, draftToBlocks, blocksToDraft, draftToSlides } from './outline.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 停下來一會兒才跟上的值：打字時右邊的預覽不用每個字都重排 */
export function useLater(value, ms) { const [v, set] = useState(value); useEffect(() => { const t = setTimeout(() => set(value), ms); return () => clearTimeout(t); }, [value]); return v; }
const WAYS = [{ v: 'text', label: '貼上文字', icon: 'clipboard-text' }, { v: 'note', label: '一則筆記', icon: 'notebook' }, { v: 'template', label: '範本', icon: 'squares-four' }, { v: 'blank', label: '空白', icon: 'square' }];
/** 八套主題，用同一張封面比較 */
export function LookPicker({ value, ratio, title, onPick }) {
  const slides = useMemo(() => [newSlide('cover', { title: title || '標題會長這樣', sub: '副標題', by: '名字' })], [title]);
  return html`<div class="sl-looks" role="radiogroup" aria-label="主題">${LOOKS.map((t) => html`<button type="button" role="radio" aria-checked=${value === t.id} key=${t.id} class=${cx('sl-look', value === t.id && 'is-on')} onClick=${() => onPick(t.id)}><${Thumb} deck=${{ slides, ratio, look: { theme: t.id } }} i=${0} /><b>${t.name}</b><small>${t.desc}</small></button>`)}</div>`;
}
const ratioOptions = RATIOS.map((r) => ({ v: r.v, label: r.label, sub: r.sub, node: html`<i class="sl-ratio" style=${{ aspectRatio: `${r.w}/${r.h}`, [r.w > r.h ? 'width' : 'height']: '26px' }} />` }));
export const RatioPicker = ({ value, onChange }) => { const w = usePane().size === 'narrow' ? 3 : 5; return html`<${Options} value=${value} onChange=${onChange} cols=${w} options=${ratioOptions} />`; };

export default function NewDeck({ query = {} }) {
  const pane = usePane(), start = query.template && templateOf(query.template), [way, setWay] = useState(start ? 'template' : query.note ? 'note' : 'text'), [text, setText] = useState(query.text || ''), [note, setNote] = useState(query.note || ''), [tpl, setTpl] = useState(start?.id || templates[0].id);
  const [title, setTitle] = useState(query.title || ''), [theme, setTheme] = useState(start?.theme || 'cream'), [ratio, setRatio] = useState((start || {}).make?.().ratio || '16:9'), [draft, setDraft] = useState(null), [busy, setBusy] = useState(''), noteObj = note && store.get(note), narrow = pane.size === 'narrow';
  const done = (o) => pane.go('#/slides/' + o.id, { replace: true }), make = (slides, name) => done(createDeck({ title: name, slides, ratio, look: { theme } }));
  const toOutline = (d) => { if (!d.draft.length) { toast('裡面沒有找到可以排的文字', { tone: 'warn' }); return; } setDraft({ title: title.trim() || d.title, sub: d.sub, blocks: draftToBlocks(d) }); };
  const next = () => {
    if (way === 'blank') return make([newSlide('cover', { title: title.trim() })], title.trim());
    if (way === 'template') { const o = templateOf(tpl).make({ title: title.trim() }); return make(o.slides, title.trim() || o.title); }
    if (way === 'note') { if (!noteObj) return toast('先選一則筆記', { tone: 'warn' }); return toOutline(noteToDraft(noteObj)); }
    if (!text.trim()) return toast('先貼上文字，或選一個檔案', { tone: 'warn' }); toOutline(textToDraft(text));
  };
  const file = async () => { const [f] = await pickFiles({ accept: '.pptx,.md,.markdown,.txt,.docx' }); if (!f) return; const m = await import('./import.mjs'); if (/\.pptx$/i.test(f.name)) return m.openFile(f); try { setText(await m.readText(f)); if (!title) setTitle(f.name.replace(/\.[^.]+$/, '')); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const write = async () => { setBusy('ai'); try { const { writeOutline } = await import('./help.mjs'); setText(await writeOutline(text)); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(''); };
  if (draft) return html`<${Outline} draft=${draft} set=${setDraft} ratio=${ratio} theme=${theme} back=${() => setDraft(null)} onDone=${(slides, name) => make(slides, name)} />`;
  const label = { text: '下一步：看大綱', note: '下一步：看大綱', template: '用這個範本', blank: '建立簡報' }[way];
  return html`<${Page} title="新增簡報" back foot=${html`<${Btn} kind="primary" size="l" block onClick=${next}>${label}</${Btn}>`} class="sl-new"><div class="sl-form">
    <${Field} label="內容從哪裡來"><${Options} value=${way} onChange=${setWay} cols=${narrow ? 2 : 4} options=${WAYS} /></${Field}>
    ${way === 'text' && html`<${Field} label="文字" hint="標題會變成一張，條列會變成重點，太長會自動分頁。"><${Area} value=${text} onInput=${setText} rows=${8} max=${360} placeholder=${'# 標題\n\n## 第一張\n- 重點\n- 重點'} /><div class="sl-row"><${Btn} icon="folder-input" onClick=${file}>選檔案</${Btn}>${aiReady() && html`<${Btn} icon="sparkle" busy=${busy === 'ai'} disabled=${!text.trim()} onClick=${write}>${text.trim().length < 60 ? '照這個題目寫大綱' : '整理成大綱'}</${Btn}>`}</div></${Field}>`}
    ${way === 'note' && html`<${Field} label="筆記"><button type="button" class="sl-pick" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['note'], title: '選一則筆記' }); if (o) setNote(o.id || o); }}><${Icon} n="notebook" /><span>${noteObj ? titleOf(noteObj) : '選一則筆記'}</span><${Icon} n="caret-down" size=${16} /></button></${Field}>`}
    ${way === 'template' && html`<${Field} label="範本"><${TemplateGrid} value=${tpl} onPick=${(t) => { setTpl(t.id); setTheme(t.theme); setRatio(t.make().ratio); }} /></${Field}>`}
    <${Field} label="標題"><${Input} value=${title} onInput=${setTitle} placeholder="不寫也可以，之後再改" onEnter=${next} /></${Field}>
    ${way !== 'template' && html`<${Field} label="主題"><${LookPicker} value=${theme} ratio=${ratio} title=${title} onPick=${setTheme} /></${Field}>`}
    <${Field} label="比例"><${RatioPicker} value=${ratio} onChange=${setRatio} /></${Field}>
  </div></${Page}>`;
}

/** 大綱：左邊改字，右邊馬上看到會變成哪幾張 */
export function Outline({ draft, set, ratio, theme, look = { theme }, back, onDone, label }) {
  const pane = usePane(), [tab, setTab] = useState('edit'), blocks = useLater(draft.blocks, 220), api = useRef(), [busy, setBusy] = useState(false);
  const slides = useMemo(() => draftToSlides({ ...blocksToDraft(blocks, { title: draft.title || ' ' }), title: draft.title, sub: draft.sub }, { ratio, look }), [blocks, draft.title, draft.sub, ratio, look.theme]), deck = useMemo(() => ({ title: draft.title, slides, ratio, look }), [slides]);
  const shorten = async () => { setBusy(true); try { const { shortenOutline } = await import('./help.mjs'); const next = await shortenOutline(draft.blocks); if (next) set({ ...draft, blocks: next }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const edit = html`<div class="sl-ol-e"><input class="sl-ol-t" value=${draft.title} placeholder="簡報標題" aria-label="簡報標題" onInput=${(e) => set({ ...draft, title: e.target.value })} /><${BlockEditor} blocks=${draft.blocks} onChange=${(b) => set((d) => ({ ...d, blocks: b }))} apiRef=${api} toolbar="none" placeholder="小標題＝一張投影片，條列＝重點" label="大綱" /></div>`;
  const view = html`<div class="sl-ol-v">${slides.map((s, i) => html`<figure key=${s.id}><${Thumb} deck=${deck} i=${i} /><figcaption><b>${i + 1}</b>${layoutOf(s.lay).name}</figcaption></figure>`)}</div>`;
  return html`<${Page} title="大綱" back=${back} wide class="sl-ol" flush actions=${aiReady() && html`<${Btn} icon="sparkle" busy=${busy} onClick=${shorten}>精簡文字</${Btn}>`} tabs=${pane.size === 'narrow' && html`<${Seg} block value=${tab} onChange=${setTab} options=${[{ v: 'edit', label: '改大綱' }, { v: 'view', label: `預覽 ${slides.length} 張` }]} />`} foot=${html`<${Btn} kind="primary" size="l" block onClick=${() => onDone(slides, draft.title.trim())}>${label || `排成 ${slides.length} 張投影片`}</${Btn}>`}>
    <div class="sl-ol-g">${pane.size === 'narrow' ? (tab === 'edit' ? edit : view) : html`${edit}${view}`}</div>
  </${Page}>`;
}
