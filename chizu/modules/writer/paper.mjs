// 寫字的紙：章名、內文、場景一段接一段。橫排與直排共用。
import { html, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Icon, Note, menu, prompt, cx } from '../../core/ui.mjs';
import { BlockEditor } from '../../editor/index.mjs';
import { ensureFont } from '../../core/fonts.mjs';
import { savePart, partName, statusOf, STATUS, addPart, urlOf, FACES, lookNow, unitOf, isSolo } from './data.mjs';
import { upright } from './upright.mjs';
import { childrenOf, flat } from './tree.mjs';
import { partMenu } from './outline.mjs';
import { finishReview, dropReview } from './review.mjs';
import { ScriptText } from './script/view.mjs';
import { Shots } from './script/shots.mjs';

/** 章名直接在紙上打。用可編輯的一行而不是輸入框：輸入框在比較舊的瀏覽器不能直排 */
export function Title({ value, placeholder, onSave, onDown, vertical, level = 1, auto }) {
  const ref = useRef();
  useLayoutEffect(() => { const el = ref.current; if (el.textContent !== (value || '') && (document.activeElement !== el || !el.textContent)) el.textContent = value || ''; }, [value]);
  useEffect(() => { if (auto) ref.current.focus(); }, []);
  const next = vertical ? 'ArrowLeft' : 'ArrowDown', before = (e) => { if (/^format/.test(e.inputType)) e.preventDefault(); else if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') { e.preventDefault(); onDown?.(); } };
  useEffect(() => { const el = ref.current; el.addEventListener('beforeinput', before); return () => el.removeEventListener('beforeinput', before); });
  return html`<div ref=${ref} class=${'wr-title is-' + level} contenteditable="true" role="textbox" aria-label=${placeholder} data-ph=${placeholder} enterkeyhint="next" spellcheck=${false} onInput=${(e) => { const t = e.currentTarget.textContent.replace(/\s*\n\s*/g, ' '); if (!t) e.currentTarget.textContent = ''; onSave(t); }}
    onPaste=${(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' ').trim()); }} onKeyDown=${(e) => { if (!e.isComposing && e.key === next) { e.preventDefault(); onDown?.(); } }} />`;
}
const META = [['when', '故事時間', 'clock', '例如：第三天傍晚、1987 年夏天'], ['place', '地點', 'map-pin', '例如：老家的廚房'], ['pov', '誰的視角', 'user-round', '例如：林雨晴']];
const askMeta = async (part, [key, label, , placeholder]) => { const t = await prompt({ title: label, value: part[key], placeholder }); if (t !== null) store.update(part.id, { [key]: t.trim() }, { label: `改${label}` }); };
function Meta({ part, book }) {
  const st = statusOf(part), has = META.filter(([k]) => part[k]), rest = META.filter(([k]) => !part[k]);
  return html`<div class="wr-meta"><button type="button" onClick=${(e) => menu(e.currentTarget, STATUS.map((s) => ({ label: s.name, checked: s.id === part.status, run: () => store.update(part.id, { status: s.id }, { label: `改成${s.name}` }) })))}><i class=${'wr-st is-' + st.id} />${st.name}</button>
    ${has.map((m) => html`<button type="button" key=${m[0]} onClick=${() => askMeta(part, m)}><${Icon} n=${m[2]} />${part[m[0]]}</button>`)}
    ${book.form === 'novel' && rest.length > 0 && html`<button type="button" class="is-add" aria-label="加上時間、地點、視角" title="加上時間、地點、視角" onClick=${(e) => menu(e.currentTarget, rest.map((m) => ({ label: m[1], icon: m[2], run: () => askMeta(part, m) })))}><${Icon} n="plus" /></button>`}</div>`;
}
/** 一段可以寫的內文。reg(id, api) 讓外面找得到每一段的編輯器 */
function Text({ book, part, reg, tail, placeholder, onLeave, vertical }) {
  const api = useRef(null), review = part.review, blocks = review?.blocks || part.blocks, key = part.id + (review ? ':r' : '');
  useEffect(() => { reg(part.id, () => api.current); return () => reg(part.id, null); }, [part.id]);
  const save = (next, info) => (review ? store.update(part.id, { review: { ...store.peek(part.id).review, blocks: next } }, info) : savePart(part.id, next, info));
  if (book.form === 'script' && book.style === 'short') return html`<${Shots} part=${part} />`;
  if (book.form === 'script') return html`<${ScriptText} key=${key} book=${book} part=${part} blocks=${blocks} onChange=${save} apiRef=${api} tail=${tail} />`;
  return html`<div class="wr-text" ref=${useVertical(vertical, api)} onClickCapture=${(e) => { const a = e.target.closest?.('a[href^="cite:"]'); if (!a) return; e.preventDefault(); e.stopPropagation(); const [rid] = a.getAttribute('href').slice(5).split('#'), r = (book.refs || []).find((x) => x.id === rid); if (r) menu(a, [{ label: '看這個來源', icon: 'book-marked', run: () => import('./refs.mjs').then((m) => m.openRef(book, r)) }], { title: r.title }); }}><${BlockEditor} key=${key} noteId=${key} blocks=${blocks} onChange=${save} apiRef=${api} placeholder=${placeholder} label=${partName(book, part)} tail=${vertical ? 0 : tail} onLeave=${onLeave} /></div>`;
}
// 直排：方向鍵交給瀏覽器照直排的方向走（編輯器的上下左右是照橫排算的），再自己把游標捲進畫面
function useVertical(on, api) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current; if (!on || !el) return undefined;
    const keys = (e) => { if (/^Arrow/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey && !api.current?.surface.popup.peek()) e.stopPropagation(); };
    const follow = () => requestAnimationFrame(() => { const s = api.current?.surface, box = el.closest('.wr-scroll'); if (!s || !box || document.activeElement !== s.root) return; const r = s.caretRect(), b = box.getBoundingClientRect(); if (!r) return; const mid = s.opts.typewriter ? r.left - (b.left + b.width / 2) : r.left < b.left + 60 ? r.left - b.left - 60 : r.right > b.right - 60 ? r.right - b.right + 60 : 0; if (Math.abs(mid) > 1) box.scrollBy({ left: mid, behavior: 'instant' }); });
    el.addEventListener('keydown', keys, true); document.addEventListener('selectionchange', follow);
    return () => { el.removeEventListener('keydown', keys, true); document.removeEventListener('selectionchange', follow); };
  }, [on]);
  return ref;
}
export function Paper({ book, parts, part, reg, fresh, focus }) {
  const pane = usePane(), look = lookNow(), vertical = book.form === 'novel' && !!book.vertical, face = FACES.find((f) => f.v === look.font) || FACES[0], scenes = childrenOf(parts, part.id).filter((p) => p.type === 'scene'), flow = [part, ...scenes], apis = useRef(new Map());
  const chapters = flat(parts).map((r) => r.part).filter((p) => p.type === 'chapter'), at = chapters.findIndex((p) => p.id === part.id), next = chapters[at + 1], article = book.form === 'article', solo = article || (isSolo(book, parts) && !part.title);
  useEffect(() => { if (look.font === 'hand') ensureFont('hand'); }, [look.font]);
  const mine = (id, get) => { if (get) apis.current.set(id, get); else apis.current.delete(id); reg?.(id, get); }, apiOf = (p) => p && apis.current.get(p.id)?.(), jump = (i, where) => apiOf(flow[i])?.focus(null, where);
  const leave = (i) => (dir) => { const to = dir === 'up' ? i - 1 : i + 1; if (!flow[to]) return false; jump(to, dir === 'up' ? 'end' : 'start'); return true; };
  const rename = (p) => (title) => store.update(p.id, { title }, { label: '改名字', merge: 'title:' + p.id });
  return html`<article class=${cx('wr-paper', 'is-' + book.form, vertical && 'is-v', look.indent && !article && book.form === 'novel' && 'is-in', part.review && 'is-rev')} style=${{ '--wf': vertical ? upright(face.css) : face.css, '--ws': look.size + 'px', '--wl': look.lead, '--ww': look.width + 'em' }}>
    ${part.review && html`<${Note} tone="info" icon="message-square-diff" action=${html`<${Btn} size="s" kind="primary" onClick=${() => finishReview(part.id)}>看差異</${Btn}><${Btn} size="s" kind="plain" onClick=${() => dropReview(part.id)}>放棄</${Btn}>`}>審閱中，現在改的都是建議，原稿沒有動。</${Note}>`}
    <header class="wr-head"><${Title} key=${part.id} value=${solo ? book.title : part.title} vertical=${vertical} auto=${fresh} placeholder=${article ? '題目' : solo ? '片名' : partName({ ...book }, { ...part, title: '' }, parts)} onSave=${solo ? (title) => store.update(book.id, { title }, { label: '改題目', merge: 'title:' + book.id }) : rename(part)} onDown=${() => jump(0, 'start')} />${!article && html`<${Meta} part=${part} book=${book} />`}</header>
    ${flow.map((p, i) => html`<section key=${p.id} class=${cx(i > 0 && 'wr-scene')} data-part=${p.id}>
      ${i > 0 && html`<header class="wr-sc"><${Title} value=${p.title} level=${2} vertical=${vertical} placeholder=${`場景 ${i}`} onSave=${rename(p)} onDown=${() => jump(i, 'start')} /><${Meta} part=${p} book=${book} /><${IconBtn} n="ellipsis" size="s" label="場景的選單" onClick=${(e) => partMenu(e.currentTarget, book, p, pane)} /></header>`}
      <${Text} book=${book} part=${p} reg=${mine} vertical=${vertical} tail=${i === flow.length - 1 ? undefined : 0} onLeave=${flow.length > 1 ? leave(i) : undefined} placeholder=${article ? '從這裡開始寫，按 / 插入' : i ? '這個場景發生什麼' : '從這裡開始寫'} /></section>`)}
    ${!article && html`<footer class="wr-end">${next ? html`<button type="button" onClick=${() => pane.go(urlOf(book.id, next.id))}><small>下一${unitOf(book)}</small><b>${partName(book, next, parts)}</b></button>` : html`<${Btn} kind="plain" icon="plus" onClick=${() => { const x = addPart(book, 'chapter', { after: part.id }); pane.go(urlOf(book.id, x.id, { new: 1 })); }}>下一${unitOf(book)}</${Btn}>`}</footer>`}
    <${Bridge} focus=${focus} /></article>`;
}
// 從別的地方跳進來：捲到那個場景或那一塊
function Bridge({ focus }) {
  useEffect(() => { if (!focus) return undefined; const t = setTimeout(() => { const el = document.querySelector(`[data-part="${CSS.escape(focus)}"]`) || document.querySelector(`.wr-paper [data-id="${CSS.escape(focus)}"]`); el?.scrollIntoView({ block: 'start', inline: 'start' }); }, 80); return () => clearTimeout(t); }, [focus]);
  return null;
}
