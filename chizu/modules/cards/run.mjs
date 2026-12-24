// 複習：一次一張。點一下翻面，四個答案；鍵盤 1～4 與空白鍵；翻面後往左滑是忘了、往右滑是記得。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go, goBack, canBack, useBare, link } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Icon, Kbd, Input, isTouch, reduced, useLatest, matchKey, inField, loadCSS, menu, toast, cx } from '../../core/ui.mjs';
import { play } from '../../core/sound.mjs';
import { stopSpeak } from '../../core/speech.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Session, optOf } from './session.mjs';
import { gradesOf, buryCards, pauseCards, tree } from './data.mjs';
import { Face, Rich, Say, say, langOfCard, sideText } from './face.mjs';
import { answersOf, plainText, checkAnswer } from './model.mjs';
import { today } from '../../core/time.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export const GRADES = [{ v: 1, label: '忘了', tone: 'strawberry' }, { v: 2, label: '有點難', tone: 'caramel' }, { v: 3, label: '記得', tone: 'matcha' }, { v: 4, label: '很熟', tone: 'sea' }];
const ASK = { type: '打出答案', listen: '聽聽看，是什麼意思', spell: '拼拼看', choice: '選出答案' };
// 複習幾乎都用鍵盤：卡片一放上畫面就要聽得到。useHotkey 是畫完才掛上去，機器忙的時候會晚一兩百毫秒，這段時間按的空白鍵就不見了。
// 規則和 useHotkey 一樣：輸入框裡只有帶 mod 的才算、別人處理過的不再處理。keys：{ 'space': fn, 'mod+z': fn, … }
function useKeys(keys) {
  const f = useLatest(keys);
  useLayoutEffect(() => { const h = (e) => { if (e.isComposing || e.defaultPrevented) return; const k = Object.keys(f.current).find((c) => matchKey(e, c)); if (!k || (!k.includes('mod') && inField(e.target))) return; e.preventDefault(); f.current[k](e); }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
}

export default function Run({ query = {}, inPane }) {
  useBare(!inPane); const [, draw] = useState(0), run = useRef(null); if (!run.current) run.current = new Session(optOf(query)); const s = run.current;
  const card = s.id ? store.get(s.id) : null, [open, setOpen] = useState(false), [said, setSaid] = useState(null), at = useRef(Date.now()), busy = useRef(false);
  const close = () => { stopSpeak(); canBack() ? goBack() : go(link('cards', query.deck || []), { replace: true }); };
  const fresh = (back = false) => { stopSpeak(); document.activeElement?.blur?.(); setOpen(back); setSaid(null); at.current = Date.now(); draw((n) => n + 1); };
  useEffect(() => { if (s.id && (!card || card.deletedAt)) { s.skip(); fresh(); } }, [!card || !!card.deletedAt]);   // 在旁邊把這張刪掉了
  const auto = settings.get('cards.autoplay', true); useEffect(() => { if (!card) return; if (!open && card.type === 'listen') say(card.front, { lang: langOfCard(card), id: 'run', quiet: true }); else if (auto && !open && /\[sound:/.test(card.front)) say(card.front, { id: 'run', quiet: true }); else if (auto && open && /\[sound:/.test(card.back)) say(card.back, { id: 'run', quiet: true }); }, [s.step, open]);
  const flip = (to = true, how = null) => { if (how) setSaid(how); if (to && !open) play('tap'); setOpen(to); };
  const grade = (g) => { if (!open || busy.current || !s.id) return; s.grade(g, Date.now() - at.current); if (!s.id) play('done'); fresh(); };
  const undo = () => { if (s.undo()) fresh(true); };
  const edit = async () => { const c = store.peek(s.id); if (!c) return; const { openEditor } = await import('./edit.mjs'); await openEditor(c).done; draw((n) => n + 1); };
  const later = () => { buryCards([s.id], today()); s.skip(); fresh(); toast('這張明天再看', { undo: true }); }, pause = () => { pauseCards([s.id], true); s.skip(); fresh(); toast('這張先暫停，之後可以在牌組裡恢復', { undo: true }); };
  const more = (e) => menu(e.currentTarget, [{ label: '編輯這張', icon: 'pencil', keys: 'e', run: edit }, { label: '念出來', icon: 'volume-2', keys: 'r', run: () => say(open ? sideText(card, 'a') : card.front, { lang: langOfCard(card), id: 'run' }) }, '-', { label: '明天再看', icon: 'moon', run: later }, { label: '暫停這張', icon: 'circle-pause', run: pause }, card.noteId && store.peek(card.noteId) && { label: '看這張的出處', icon: 'file-text', run: () => go('#/notes/' + card.noteId) }].filter(Boolean));
  const turn = () => { if (!card) return; open ? grade(said?.grade || 3) : flip(); };
  useKeys({ space: turn, enter: turn, ...Object.fromEntries(GRADES.map((g) => [g.v, () => grade(g.v)])), z: undo, 'mod+z': undo, e: () => card && edit(), r: () => card && say(open ? sideText(card, 'a') : card.front, { lang: langOfCard(card), id: 'run' }), escape: close });
  const list = useMemo(() => (card && open ? gradesOf(card) : []), [s.step, open]);
  return html`<div class=${cx('kr', inPane && 'in-pane')} role=${inPane ? 'region' : 'dialog'} aria-label="複習">
    <header><${IconBtn} n="x" label="離開複習" onClick=${close} /><div class="kr-bar" role="progressbar" aria-valuemin="0" aria-valuemax=${s.total} aria-valuenow=${s.done} aria-label="今天的進度"><i style=${{ width: (s.total ? (s.done / s.total) * 100 : 100) + '%' }} /></div>${card && html`<span class="kr-left">還有 <b>${s.left}</b></span>`}<${IconBtn} n="undo-2" label="退一張" disabled=${!s.past.length} onClick=${undo} />${card && html`<${IconBtn} n="ellipsis" label="更多" onClick=${more} />`}</header>
    ${card ? html`<main><${Flip} key=${s.step} card=${card} open=${open} left=${s.left} said=${said} onFlip=${flip} onGrade=${grade} /></main>
      <footer>${s.leech && html`<${Leech} id=${s.leech} onDone=${() => { s.leech = null; draw((n) => n + 1); }} />`}${open ? html`<div class="kr-g" role="group" aria-label="記得嗎">${GRADES.map((g, i) => html`<button type="button" key=${g.v} class=${cx('t-' + g.tone, (said?.grade || 3) === g.v && 'is-like')} onClick=${() => grade(g.v)}><b><i />${g.label}</b><small>${list[i]?.label || ''}</small>${!isTouch.value && html`<kbd>${g.v}</kbd>`}</button>`)}</div>`
        : ['type', 'spell', 'choice'].includes(card.type) ? html`<${Btn} kind="plain" block onClick=${() => flip(true, { giveUp: true, grade: 1 })}>想不起來，看答案</${Btn}>` : html`<${Btn} kind="primary" size="l" block onClick=${() => flip()}>看答案${!isTouch.value && html` <${Kbd}>空白鍵</${Kbd}>`}</${Btn}>`}</footer>`
      : html`<${Done} s=${s} query=${query} onClose=${close} onMore=${(opt) => { run.current = new Session({ ...s.opt, ...opt }); fresh(); }} />`}
  </div>`;
}

// ---------- 一張卡 ----------
function Flip({ card, open, left, said, onFlip, onGrade }) {
  const ref = useRef(), g = useRef(null), seen = useRef(false); if (open) seen.current = true;
  const down = (e) => { if (e.button || e.target.closest('button,a,input,textarea,[data-keep]')) return; g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; };
  const move = (e) => {
    const p = g.current; if (!p || p.id !== e.pointerId) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.on) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2 || !isTouch.value) return; p.on = true; try { ref.current.setPointerCapture(e.pointerId); } catch { /* 手指已經離開 */ } }
    p.dx = dx; const el = ref.current; el.classList.add('is-drag'); el.style.setProperty('--dx', dx + 'px'); el.style.setProperty('--tilt', (reduced.value ? 0 : dx / 26) + 'deg'); el.dataset.to = open && Math.abs(dx) > 46 ? (dx < 0 ? 'no' : 'yes') : '';
  };
  const up = (e) => {
    const p = g.current; g.current = null; const el = ref.current; if (!p || !el) return; el.classList.remove('is-drag'); const far = Math.abs(p.dx || 0) > Math.min(110, el.offsetWidth * 0.28), clear = () => { el.style.removeProperty('--dx'); el.style.removeProperty('--tilt'); el.dataset.to = ''; };
    if (!p.on) { if (e.type === 'pointerup' && !String(getSelection())) onFlip(!open); return; } if (!far || e.type !== 'pointerup') return clear(); if (!open) { clear(); onFlip(true); return; }
    const to = p.dx < 0 ? 1 : 3; if (reduced.value) return onGrade(to); el.classList.add('is-gone'); el.style.setProperty('--dx', Math.sign(p.dx) * (innerWidth * 0.9) + 'px'); setTimeout(() => onGrade(to), 170);
  };
  const deck = tree().path(card.deckId);
  return html`<div class=${cx('kr-card', open && 'is-open', left > 1 && 'has-1', left > 2 && 'has-2')} ref=${ref} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
    <div class="kr-in">
      <section class="kr-f" inert=${open || undefined} aria-hidden=${open}><small class="kr-at">${ASK[card.type] || deck}</small><div class="kr-mid"><${Ask} card=${card} open=${open} said=${said} onAnswer=${(a) => onFlip(true, a)} /></div>${card.hint && html`<${Hint} text=${card.hint} />`}</section>
      <section class="kr-f kr-b" inert=${!open || undefined} aria-hidden=${!open}>${seen.current && html`<${Back} card=${card} said=${said} />`}</section>
    </div><span class="kr-no" aria-hidden="true">忘了</span><span class="kr-yes" aria-hidden="true">記得</span>
  </div>`;
}
const Hint = ({ text }) => { const [on, set] = useState(false); return on ? html`<div class="kr-hint"><${Rich} text=${text} /></div>` : html`<button type="button" class="kr-hint" onClick=${() => set(true)}><${Icon} n="lightbulb" />提示</button>`; };

// 正面：看題目、聽、打字、選、拼
function Ask({ card, open, said, onAnswer }) {
  const lang = langOfCard(card);
  if (card.type === 'listen') return html`<${Say} text=${card.front} lang=${lang} size="l" id="run" label="再聽一次" />`;
  if (card.type === 'type') return html`<${Face} card=${card} side="q" /><${Typing} open=${open} lang=${lang} onDone=${(v) => onAnswer({ typed: v, ...checkAnswer(v, card.back) })} />`;
  if (card.type === 'spell') return html`<${Face} card=${card} side="q" />${lang && html`<${Say} text=${card.back} lang=${lang} id="run" label="聽發音" />`}<${Tiles} word=${answersOf(card.back)[0] || ''} off=${open} onDone=${(v) => onAnswer({ typed: v, ...checkAnswer(v, card.back) })} />`;
  if (card.type === 'choice') return html`<${Face} card=${card} side="q" /><${Choices} card=${card} said=${said} off=${open} onDone=${onAnswer} />`;
  return html`<${Face} card=${card} side="q" />`;
}
function Typing({ onDone, open, lang }) { const [v, set] = useState(''), ref = useRef(); useEffect(() => { if (!open && !isTouch.value) ref.current?.focus(); }, []); return html`<form class="kr-type" onSubmit=${(e) => { e.preventDefault(); if (v.trim()) { ref.current?.blur(); onDone(v); } }}><${Input} inputRef=${ref} value=${v} onInput=${set} placeholder="打在這裡" aria-label="你的答案" lang=${lang || undefined} autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck=${false} enterkeyhint="done" disabled=${open} /><${Btn} kind="primary" type="submit" disabled=${!v.trim() || open}>對答案</${Btn}></form>`; }
export const shuffled = (list, seed = Math.random()) => { const a = list.slice(); let s = Math.floor(seed * 2147483647) || 1; const r = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 一個字母一個字母拼：點字母或直接打字，刪除鍵退一個
export function Tiles({ word, onDone, off }) {
  const letters = useMemo(() => { const l = [...word].filter((c) => /\S/.test(c)), order = l.map((_, i) => i); let o = shuffled(order); for (let k = 0; k < 6 && l.length > 1 && o.every((x, i) => l[x] === l[i]); k++) o = shuffled(order); return o.map((i) => l[i]); }, [word]), [got, set] = useState([]);
  const put = (i) => { if (off || got.includes(i)) return; const n = [...got, i]; set(n); if (n.length === letters.length) setTimeout(() => onDone(n.map((x) => letters[x]).join('')), 240); }, back = () => set((g) => g.slice(0, -1));
  useEffect(() => { const h = (e) => { if (off || e.metaKey || e.ctrlKey || e.isComposing) return; if (e.key === 'Backspace') { e.preventDefault(); back(); return; } if (e.key.length !== 1 || !/\p{L}/u.test(e.key)) return; const i = letters.findIndex((c, k) => !got.includes(k) && c.toLowerCase() === e.key.toLowerCase()); if (i >= 0) { e.preventDefault(); e.stopPropagation(); put(i); } }; addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true); }, [got, off]);
  return html`<div class="kr-spell" data-keep><div class="kr-slots" onClick=${back} aria-label="拼到這裡，點一下退一個">${letters.map((_, i) => html`<i key=${i} class=${got[i] != null ? 'is-on' : ''}>${got[i] != null ? letters[got[i]] : ''}</i>`)}</div><div class="kr-tiles">${letters.map((c, i) => html`<button type="button" key=${i} disabled=${off || got.includes(i)} onClick=${() => put(i)}>${c}</button>`)}</div></div>`;
}
function Choices({ card, said, off, onDone }) {
  const order = useMemo(() => shuffled((card.options || []).map((_, i) => i)), [card.id]), many = (card.answer || []).length > 1, [sel, set] = useState([]), right = new Set(card.answer || []);
  const done = (l) => { const ok = l.length === right.size && l.every((i) => right.has(i)); onDone({ picked: l, ok, grade: ok ? 3 : 1 }); }, tap = (i) => { if (off) return; if (many) return set((l) => (l.includes(i) ? l.filter((x) => x !== i) : [...l, i])); set([i]); setTimeout(() => done([i]), 200); };
  return html`<div class="kr-opts" data-keep>${order.map((i) => html`<button type="button" key=${i} class=${cx(sel.includes(i) && 'is-on')} disabled=${off} aria-pressed=${sel.includes(i)} onClick=${() => tap(i)}><${Rich} text=${card.options[i]} /></button>`)}${many && html`<${Btn} kind="primary" disabled=${!sel.length || off} onClick=${() => done(sel)}>對答案</${Btn}>`}</div>`;
}

// 背面：題目縮小在上面，答案是主角
function Back({ card, said }) {
  const lang = langOfCard(card), q = card.type === 'cloze' || card.type === 'mask' ? null : card.front, spoken = ['listen', 'type', 'spell'].includes(card.type) || lang;
  return html`${q && html`<div class="kr-q"><${Rich} text=${q} side="q" /></div>`}<div class="kr-mid">${said?.parts ? html`<${Compare} r=${said} />` : card.type === 'choice' ? html`<div class="kr-opts is-done">${card.options.map((o, i) => html`<div key=${i} class=${cx(card.answer.includes(i) ? 'is-ok' : said?.picked?.includes(i) && 'is-bad')}><${Icon} n=${card.answer.includes(i) ? 'check' : said?.picked?.includes(i) ? 'x' : 'minus'} /><${Rich} text=${o} /></div>`)}</div>` : html`<${Face} card=${card} side="a" />`}
    ${said?.parts && plainText(card.back) !== said.best && html`<${Rich} text=${card.back} class="is-s" />`}${spoken && card.type !== 'choice' && html`<${Say} text=${card.type === 'listen' ? card.front : ['type', 'spell'].includes(card.type) || !store.peek(card.deckId)?.lang ? card.back : card.front} lang=${lang} id="run" />`}${card.extra && html`<${Rich} text=${card.extra} class="kr-extra" />`}</div>`;
}
// 打的和答案差在哪：多打的劃掉，漏掉的標起來
export const Compare = ({ r }) => html`<div class="kr-cmp"><p class=${r.ok ? 'is-ok' : r.near ? 'is-near' : 'is-bad'}><${Icon} n=${r.ok ? 'check' : r.near ? 'equal-approximately' : 'x'} />${r.ok ? '對了' : r.near ? '差一點' : '不對'}</p>${r.ok ? html`<b>${r.best}</b>` : html`<b>${r.parts.map((p, i) => (p.op === 'del' ? html`<s key=${i}>${p.text}</s>` : p.op === 'add' ? html`<ins key=${i}>${p.text}</ins>` : p.text))}</b><span>答案是 ${r.best}</span>`}</div>`;

function Leech({ id, onDone }) { const c = store.get(id); if (!c) return null; return html`<div class="kr-leech"><span>「<b>${plainText(c.front).slice(0, 16)}</b>」忘了 ${c.srs?.lapses || 0} 次，改寫一下會比較好記</span><${Btn} size="s" onClick=${async () => { const { openRewrite } = await import('./rewrite.mjs'); await openRewrite(id).done; onDone(); }}>改寫</${Btn}><${IconBtn} n="x" size="s" label="先不要" onClick=${onDone} /></div>`; }

// ---------- 看完了 ----------
function Done({ s, onClose, onMore }) {
  const { n, kept } = s.sum, next = s.tomorrow(), early = !!(s.opt.ahead || s.opt.ids);
  return html`<main class="kr-done"><${Chizu} state="rest" size=${132} label="" /><h1>${n ? (early ? '這些看完了' : '今天的看完了') : early ? '沒有可以提早看的' : '今天沒有要複習的'}</h1><p>${n ? `看了 ${n} 次，${kept === n ? '每一次都記得' : `記得 ${kept} 次`}。` : ''}${next ? `明天有 ${next} 張。` : '明天沒有要複習的。'}</p>
    <${Btn} kind="primary" size="l" onClick=${onClose}>好</${Btn}><div class="kr-more">${s.rest.old > 0 && html`<${Btn} kind="plain" onClick=${() => onMore({ ahead: 0.5, more: 0 })}>還有 ${s.rest.old} 張到期的，一起看完</${Btn}>`}${!early && s.rest.fresh > 0 && html`<${Btn} kind="plain" onClick=${() => onMore({ more: Math.min(10, s.rest.fresh), ahead: 0 })}>再學 ${Math.min(10, s.rest.fresh)} 張新的</${Btn}>`}${!early && next > 0 && html`<${Btn} kind="plain" onClick=${() => onMore({ ahead: 1, more: 0 })}>先看明天的</${Btn}>`}</div></main>`;
}
