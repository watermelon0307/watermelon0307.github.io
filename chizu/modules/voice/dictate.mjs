// 聽寫：一張紙、一顆麥克風。說話時字就出現，停下來想也不會斷；說完變成筆記、待辦日程、重點、心智圖。
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { runTool } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { LANGS, canSpeak } from '../../core/speech.mjs';
import { Area, Btn, Chip, Icon, IconBtn, Select, confirm, copyText, cx, prompt, sheet, toast, useHotkey } from '../../core/ui.mjs';
import { Shell } from './shell.mjs';
import { begin, change, fresh, hearing, openPaper, paper, rest, sayWho, type } from './doc.mjs';
import { titleOf } from './outline.mjs';
import { PANELS } from './results.mjs';
import { paras, people, setWho, splitWho } from './tidy.mjs';
import { useWhere } from './where.mjs';
import { Words } from './words.mjs';

export const micKey = (on, busy, onClick, more = {}) => html`<button type="button" class=${cx('vc-key', on && 'is-on', more.quiet && !on && 'is-quiet')} aria-label=${on ? '說完了' : more.label || '開始說'} aria-pressed=${on} disabled=${busy} onClick=${onClick}><${Icon} n=${on ? 'square' : 'mic'} fill=${on} /></button>`;
/** 存成筆記：整理過重點就放在最前面，誰說的用粗體 */
async function toNote(p) {
  const [{ createNote }, { newBlock }, { mdToBlocks }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs'), import('../../fmt/md.mjs')]), d = p.digest, md = [], put = (h, l) => { if (l?.length) md.push(`## ${h}`, l.join('\n')); }; if (d) { if (d.summary) md.push(d.summary); put('重點', d.points.map((x) => '- ' + x.text)); put('決定', d.decisions.map((x) => '- ' + x.text)); put('待辦', d.tasks.map((x) => `- [${x.added ? 'x' : ' '}] ${x.title}`)); if (md.length) md.push('## 全文'); }
  const said = p.text.split('\n').map((l) => splitWho(l).text).join('\n'), lines = p.text.split('\n').map((l) => { const { who, text } = splitWho(l); return newBlock('paragraph', { content: who ? `**${who}**：${text}` : text }); }); return createNote({ title: titleOf(said) || '說的筆記', blocks: [...(md.length ? mdToBlocks(md.join('\n\n')).blocks : []), ...lines], source: 'voice' }, { label: '聽寫存成筆記' });
}
/** 誰說的：先點名字，再點那一段。辨識聽不出是誰，所以由你來標 */
function Names({ text, name, setName }) {
  const known = [...new Set([...settings.get('voice.people', []), ...people(text)])], add = async () => { const n = (await prompt({ title: '誰在說話', placeholder: '名字', ok: '加入' }))?.trim().replace(/[：:\s]/g, '').slice(0, 12); if (n) { settings.set('voice.people', (l = []) => [...new Set([...l, n])].slice(-12)); setName(n); } };
  return html`<div class="vc-names" role="group" aria-label="誰說的">${known.map((n) => html`<${Chip} key=${n} on=${name === n} onClick=${() => setName(n)}>${n}</${Chip}>`)}<${Chip} icon="plus" onClick=${add}>${known.length ? '加人' : '加上說話的人'}</${Chip}></div>`;
}
function Paper({ p, h, area, who, name, onTap }) {
  const end = useRef(); useLayoutEffect(() => { if (h) end.current?.scrollIntoView({ block: 'nearest' }); }, [p.text, h?.tail]);
  if (h) { const before = p.text.slice(0, h.at), after = p.text.slice(h.at), last = before.slice(before.lastIndexOf('\n') + 1), swap = h.who && splitWho(last).who !== h.who, join = !h.tail || !last ? '' : swap ? '\n' : /[\s，。？！、]$/.test(before) ? '' : '，'; return html`<div class="vc-paper is-hear" aria-live="polite" onClick=${onTap}>${p.text || h.tail ? html`${before}<span class="vc-tail">${join}${h.tail && swap ? `${h.who}：` : ''}${h.tail}</span><i class="vc-caret" ref=${end} />${after}` : html`<span class="vc-tail">正在聽，慢慢說</span>`}</div>`; }
  if (who && p.text) return html`<div class="vc-paper is-who">${paras(p.text).map((l) => html`<button type="button" key=${l.i} onClick=${() => { if (!name) return toast('先點上面的名字'); type(setWho(p.text, l.i, l.who === name ? '' : name)); }}><b>${l.who || '　'}</b><span>${l.text}</span></button>`)}</div>`;
  return html`<${Area} class="vc-paper" areaRef=${area} value=${p.text} onInput=${type} max=${1e6} rows=${3} placeholder=${settings.peek('voice.used', false) ? '想到什麼就說' : '按下面的麥克風，想到什麼就說。停下來想沒關係，會一直聽。'} aria-label="聽寫的內容" />`;
}
export default function Dictate() {
  const pane = usePane(), wide = pane.size === 'wide', p = paper.value, h = hearing.value, area = useRef(), lang = settings.get('voice.lang', 'zh-TW'), where = useWhere(lang), [panel, setPanel] = useState(''), [name, setName] = useState(''), [ed, setEd] = useState(false), can = where.kind !== 'none' && where.kind !== 'shut', tidy = settings.get('voice.tidy', true);
  useEffect(() => { openPaper(); return () => rest(); }, []); useEffect(() => { if (h) { setPanel(''); setEd(false); } }, [!!h]);
  const talk = async () => { if (h) return rest(); const el = area.current, at = el && document.activeElement === el && el.selectionStart < p.text.length && el.selectionStart > 0 ? el.selectionStart : undefined; settings.set('voice.used', true); try { await begin({ at, lang }); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  useHotkey('alt+v', talk, { allowInput: true }); if (!p) return html`<${Shell} tab="" />`; const text = p.text.trim(), who = p.multi && !h && !ed, note = p.saved && store.get(p.saved), saved = note && !note.deletedAt;
  const save = async () => { if (saved) return pane.go('#/notes/' + note.id); try { const n = await toNote(paper.peek()); change({ saved: n.id }); toast('存成筆記了', { undo: true, action: { label: '打開', run: () => pane.go('#/notes/' + n.id) } }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const inbox = async () => { try { const r = await runTool('add_inbox', { text, from: 'voice' }, { source: 'user' }); fresh(); toast(r.message || '放進收件箱了', { undo: true }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const view = (id, close) => { const X = PANELS[id]; return html`<${X.V} text=${text} value=${paper.value.digest} onChange=${(digest) => change({ digest })} done=${close} />`; }, open = (id) => { if (wide) setPanel(panel === id ? '' : id); else sheet(({ close }) => view(id, close), { title: PANELS[id].title, size: id === 'mind' ? 'l' : 'm' }); };
  const more = [{ label: '自動補標點、分段', checked: tidy, run: () => settings.set('voice.tidy', !tidy) }, { label: '有好幾個人說話', checked: p.multi, run: () => change({ multi: !p.multi }) }, { label: '常聽錯的字', icon: 'book-a', run: () => { const el = area.current, picked = el ? el.value.slice(el.selectionStart, el.selectionEnd).slice(0, 20) : ''; sheet(() => html`<${Words} from=${picked} />`, { title: '常聽錯的字', size: 's' }); } }, '-', { label: '複製', icon: 'copy', disabled: !text, run: async () => { if (await copyText(p.text)) toast('複製好了'); } }, canSpeak() && { label: '唸給我聽', icon: 'volume-2', disabled: !text, run: async () => { const { read } = await import('./reader.mjs'); read({ text: p.text, title: '剛剛說的' }); pane.go('#/voice/read'); } }, { label: '清掉重來', icon: 'eraser', danger: true, disabled: !text, run: async () => { if (saved || (await confirm({ title: '清掉這一張？', text: '還沒存成筆記，清掉就找不回來。', ok: '清掉', danger: true }))) fresh(); } }].filter(Boolean);
  const foot = h ? html`<div class="vc-foot is-hear">${p.multi && html`<${Names} text=${p.text} name=${h.who} setName=${sayWho} />`}${micKey(true, false, talk)}<small>${where.short || where.text}</small></div>`
    : text ? html`<div class="vc-foot is-done"><div class="vc-turn">${Object.entries(PANELS).map(([id, x]) => html`<button type="button" key=${id} class=${cx(panel === id && 'is-on')} aria-pressed=${panel === id} onClick=${() => open(id)}><${Icon} n=${x.icon} /><span>${x.title}</span></button>`)}<button type="button" onClick=${inbox}><${Icon} n="tray" /><span>收件箱</span></button></div><div class="vc-go"><${Btn} kind=${panel && wide ? undefined : 'primary'} class="vc-main" size="l" icon=${saved ? 'arrow-up-right' : 'notebook-pen'} onClick=${save}>${saved ? '打開筆記' : '存成筆記'}</${Btn}>${can && micKey(false, false, talk, { quiet: true, label: saved ? '說新的一段' : '接著說' })}</div></div>`
    : html`<div class="vc-foot"><${Select} label="說話的語言" size="s" value=${lang} onChange=${(v) => settings.set('voice.lang', v)} options=${LANGS.map(([v, label]) => ({ v, label }))} />${can && micKey(false, false, talk)}<small>${where.text}</small></div>`;
  return html`<${Shell} tab="" more=${more} class=${cx('vc-dict', panel && 'has-side')} foot=${foot}>${p.multi && !h && text && html`<div class="vc-whobar"><${Names} text=${p.text} name=${name} setName=${(n) => setName(name === n ? '' : n)} /><${IconBtn} n="pencil" size="s" on=${ed} label=${ed ? '回去標誰說的' : '改字'} onClick=${() => setEd(!ed)} /></div>`}<div class="vc-desk"><${Paper} p=${p} h=${h} area=${area} who=${who} name=${name} onTap=${() => { rest(); setTimeout(() => area.current?.focus(), 400); }} />${panel && !h && html`<aside class="vc-side" key=${panel}><header><h2>${PANELS[panel].title}</h2><${IconBtn} n="x" size="s" label="關掉" onClick=${() => setPanel('')} /></header>${view(panel, () => setPanel(''))}</aside>`}</div></${Shell}>`;
}
