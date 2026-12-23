// 寫字的地方：左邊大綱、中間一張紙、右邊需要時才打開的人物與筆記。手機上左右兩邊都收成面板。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { IconBtn, Btn, Empty, Page, menu, popover, sheet, toast, Seg, Slider, Toggle, Field, useHotkey, isTouch, cx } from '../../core/ui.mjs';
import { outlineOf } from '../../editor/index.mjs';
import { partsOf, lastPart, partName, bookName, urlOf, touch, addPart, flushTyped, wroteOn, typed, splitPart, FACES, LOOK, lookNow, setLook, unitOf, isSolo, wordsOf } from './data.mjs';
import { fmtCount } from './count.mjs';
import { Outline, Headings } from './outline.mjs';
import { Paper } from './paper.mjs';
import { store } from '../../core/store.mjs';
import { Side, tabsOf } from './side.mjs';
import { startReview, addComment } from './review.mjs';
import { sayLength, fmtSec } from './script/time.mjs';
import { lengthOf, shotTime, styleOf } from './script/format.mjs';
import { openBook } from './open.mjs';

const root = () => document.documentElement;
// 專心寫：只留一張紙。全螢幕要不到也沒關係，至少把旁邊的東西收起來
function useQuiet(on, set) {
  const full = useRef(false);
  useEffect(() => {
    if (!on) return undefined; root().classList.add('wr-full'); const el = root(); el.requestFullscreen?.().then(() => { full.current = true; }).catch(() => {});
    const out = () => { if (!document.fullscreenElement && full.current) set(false); }; document.addEventListener('fullscreenchange', out);
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && !document.querySelector('.cz-over :is(.cz-pop-w, .cz-sheet)')) set(false); }; document.addEventListener('keydown', key);                        // 手機沒有全螢幕，外接鍵盤的 Esc 要自己接
    return () => { document.removeEventListener('fullscreenchange', out); document.removeEventListener('keydown', key); root().classList.remove('wr-full'); if (full.current && document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); full.current = false; };
  }, [on]);
}
function LookPanel({ book }) {
  const l = lookNow();
  return html`<div class="wr-look"><${Field} label="字體"><${Seg} block label="字體" value=${l.font} onChange=${(font) => setLook({ font })} options=${FACES.map(({ v, label }) => ({ v, label }))} /></${Field}>
    <${Field} label="字的大小"><${Slider} label="字的大小" min=${15} max=${28} step=${1} value=${l.size} onChange=${(size) => setLook({ size })} format=${(v) => v + ' px'} /></${Field}>
    <${Field} label="行距"><${Slider} label="行距" min=${1.5} max=${2.8} step=${0.1} value=${l.lead} onChange=${(lead) => setLook({ lead: Math.round(lead * 10) / 10 })} format=${(v) => (+v).toFixed(1)} /></${Field}>
    ${!book.vertical && html`<${Field} label="一行幾個字"><${Slider} label="一行幾個字" min=${24} max=${52} step=${2} value=${l.width} onChange=${(width) => setLook({ width })} format=${(v) => v + ' 字'} /></${Field}>`}
    ${book.form === 'novel' && html`<${Field} label="段首空兩格" row><${Toggle} label="段首空兩格" on=${l.indent} onChange=${(indent) => setLook({ indent })} /></${Field}>`}
    <${Field} label="打字時停在畫面中間" row><${Toggle} label="打字時停在畫面中間" on=${settings.get('editor.typewriter', false)} onChange=${(v) => settings.set('editor.typewriter', v)} /></${Field}><${Field} label="只亮正在寫的這一段" row><${Toggle} label="只亮正在寫的這一段" on=${settings.get('editor.focus', false)} onChange=${(v) => settings.set('editor.focus', v)} /></${Field}>
    <${Btn} kind="plain" size="s" onClick=${() => setLook(LOOK)}>字體和行距回到原本的樣子</${Btn}></div>`;
}
export function Room({ book, partId, query }) {
  const pane = usePane(), parts = partsOf(book.id), asked = parts.find((p) => p.id === partId), part = asked?.type === 'scene' ? parts.find((p) => p.id === asked.parentId) : asked || lastPart(book, parts), narrow = pane.size === 'narrow', wide = pane.size === 'wide', article = book.form === 'article';
  const apis = useRef(new Map()), at = useRef(null), scroll = useRef(), [quiet, setQuiet] = useState(false), out = settings.get('writer.out', true) && !article, side = settings.get('writer.side', ''), one = narrow || !wide; typed.value;
  useBare(narrow || quiet); useQuiet(quiet, setQuiet);
  useEffect(() => { if (part) touch(book, part.id); }, [part?.id]); useEffect(() => flushTyped, []);
  useEffect(() => { if (scroll.current && asked?.type !== 'scene' && !query?.at) scroll.current.scrollTo(0, 0); at.current = null; }, [part?.id]);
  // 記住最後停在哪一段：按「在這裡切開」「留言」的時候，選單已經把焦點拿走了
  useEffect(() => { const f = () => { for (const [id, get] of apis.current) if (get()?.surface?.root === document.activeElement) at.current = id; }; document.addEventListener('focusin', f); return () => document.removeEventListener('focusin', f); }, []);
  const reg = (id, get) => { if (get) apis.current.set(id, get); else apis.current.delete(id); }, apiNow = () => apis.current.get(at.current)?.() || apis.current.get(part?.id)?.(), partNow = () => parts.find((p) => p.id === at.current) || part;
  const setSide = (v) => settings.set('writer.side', v || undefined), goPart = (p) => p && pane.go(urlOf(book.id, p.id));
  useHotkey('mod+shift+f', () => setQuiet((x) => !x), { allowInput: true });
  if (!part) return html`<${Page} title=${bookName(book)} back><${Empty} title="這本還沒有章節" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => goPart(addPart(book))}>加一${unitOf(book)}</${Btn}>`} /></${Page}>`;

  const heads = article ? outlineOf(part.blocks) : [], openOut = () => { const s = sheet(({ close }) => (article ? html`<${Headings} list=${heads} onGo=${(id) => { close(); setTimeout(() => apiNow()?.scrollTo(id), 260); }} />` : html`<${LiveOutline} book=${book} cur=${part} onGo=${(p) => { close(); goPart(p); }} onJump=${(id) => { close(); setTimeout(() => apiNow()?.scrollTo(id), 260); }} />`), { title: bookName(book), size: 'm' }); return s; };
  const sideName = article ? '參考資料和筆記' : '人物和筆記', firstTab = tabsOf(book)[0].v;
  const openSide = (tab) => (one ? sheet(() => html`<${LiveSide} book=${book} part=${part} tab=${tab} api=${apiNow} />`, { title: sideName, side: !narrow }) : setSide(tab));
  const zhi = async (e) => { const anchor = e?.currentTarget || e; (await import('./zhi.mjs')).openZhi(anchor, { book, part: partNow(), api: apiNow() }); };
  const cut = async (type) => { const p = partNow(), id = apiNow()?.surface?.sel?.focus.id, x = id && splitPart(book, p, id, type); if (!x) return toast('把游標放在要切開的那一段（不能是第一段）'); if (type === 'chapter') goPart(x); toast('切好了', { undo: true }); };
  const all = (tab) => pane.go(`#/writer/${book.id}/all/${tab}`), rev = !!part.review;
  const more = (e) => menu(e.currentTarget, [
    { label: '字體與打字', icon: 'a-large-small', run: () => popover(e.currentTarget, () => html`<${LookPanel} book=${book} />`, { width: 300 }) },
    ...(narrow ? [{ label: sideName, icon: article ? 'book-marked' : 'users-round', run: () => openSide(firstTab) }] : []),
    { label: '白噪音', icon: 'waves', run: () => import('../noise/quick.mjs').then((m) => m.openNoise(e.currentTarget)) }, '-',
    { label: '念給我聽', icon: 'audio-lines', run: () => import('./read.mjs').then((m) => m.openRead(book, part)) },
    book.style !== 'short' && { label: '整理標點與錯字', icon: 'spell-check', run: () => import('./tidy-view.mjs').then((m) => m.openTidy(book, part)) },
    article && { label: '自動排版', icon: 'wand-sparkles', run: () => import('./tidy-view.mjs').then((m) => m.openLayout(part)) },
    book.style !== 'short' && (rev ? { label: '看建議修改', icon: 'message-square-diff', run: () => import('./review.mjs').then((m) => m.finishReview(part.id)) } : { label: '審閱模式', icon: 'message-square-diff', hint: '改的先變成建議', run: () => startReview(part.id) }),
    book.style !== 'short' && { label: '在這裡留言', icon: 'message-circle-plus', run: async () => { if (await addComment(partNow().id, apiNow()?.surface)) openSide('notes'); } },
    book.form !== 'article' && book.style !== 'short' && { label: '從這裡切開', icon: 'scissors', sub: [{ label: `切成下一${unitOf(book)}`, run: () => cut('chapter') }, book.form === 'novel' && { label: '切成下一個場景', run: () => cut('scene') }].filter(Boolean) }, '-',
    { label: { novel: '時間線、出場、伏筆', script: '場景表與台詞', article: '參考資料' }[book.form], icon: 'chart-gantt', run: () => all(article ? 'refs' : book.form === 'script' ? 'scenes' : 'time') },
    { label: '檢查一致性', icon: 'list-checks', run: () => all('check') }, { label: '統計', icon: 'chart-column', run: () => all('stats') },
    { label: '和別的版本比較', icon: 'git-compare', run: () => pane.go(`#/writer/compare?a=${part.id}`) }, { label: '版本紀錄', icon: 'history', run: () => import('../history/index.mjs').then((m) => m.openHistory(part.id)) }, '-',
    { label: '匯出', icon: 'share', run: () => import('./out/sheet.mjs').then((m) => m.openExport(book.id, part.id)) }, { label: '作品設定', icon: 'sliders-horizontal', run: () => openBook(book.id) }
  ].filter(Boolean));
  const scenes = parts.filter((p) => p.parentId === part.id && p.type === 'scene'), words = part.words + scenes.reduce((n, p) => n + p.words, 0), today = wroteOn([book]), goal = book.goal?.day, time = book.form !== 'script' ? '' : book.style === 'short' ? fmtSec(shotTime(part.shots)) : book.style === 'comic' ? '' : words ? sayLength(lengthOf(part.blocks)) : '';
  const count = html`<span class="wr-cnt">${fmtCount(words)} 字${time ? `・${time}` : ''}${today > 0 ? html`<i>今天 ${fmtCount(today)}${goal ? ` / ${fmtCount(goal)}` : ''}</i>` : ''}</span>`;
  const vertical = book.form === 'novel' && book.vertical, chapters = parts.filter((p) => p.type === 'chapter').length, solo = !article && isSolo(book, parts);
  return html`<div class=${cx('wr-room', wide && out && !quiet && 'has-out', article && wide && heads.length > 0 && !quiet && 'has-out', wide && side && !quiet && 'has-side', quiet && 'is-quiet', isTouch.value && 'is-touch')}>
    ${wide && !quiet && (out || (article && heads.length > 0)) && html`<aside class="wr-out" aria-label="大綱"><h2>${article ? '大綱' : bookName(book)}${!article && chapters > 1 && html`<small>${fmtCount(wordsOf(parts))} 字</small>`}</h2>${article ? html`<${Headings} list=${heads} onGo=${(id) => apiNow()?.scrollTo(id)} />` : html`<${Outline} book=${book} parts=${parts} cur=${part} onGo=${goPart} onJump=${(id) => apiNow()?.scrollTo(id)} />`}</aside>`}
    <section class="wr-main">
      <header class="wr-top">${quiet ? html`<span class="sp" />${count}<${IconBtn} n="waves" label="白噪音" onClick=${(e) => { const a = e.currentTarget; import('../noise/quick.mjs').then((m) => m.openNoise(a)); }} /><${Btn} kind="plain" icon="minimize-2" onClick=${() => setQuiet(false)}>離開</${Btn}>`
        : html`<${IconBtn} n="arrow-left" label="回到寫作室" onClick=${() => pane.go('#/writer')} />${wide && !article ? html`<${IconBtn} n="panel-left" label=${out ? '收起大綱' : '打開大綱'} on=${out} onClick=${() => settings.set('writer.out', !out)} />` : null}
          ${!wide ? html`<button type="button" class="wr-crumb" onClick=${openOut}><b>${article ? bookName(book) : partName(book, part, parts)}</b><small>${article ? (heads.length ? `${heads.length} 個標題` : '大綱') : solo ? styleOf(book.style).name + '劇本' : bookName(book)}</small></button>` : html`<span class="sp" />`}
          ${!narrow && count}<${IconBtn} n="sparkles" label="請芝芝" class="t-ai" onClick=${zhi} />${!narrow && html`<${IconBtn} n="maximize-2" label="專心寫" onClick=${() => setQuiet(true)} /><${IconBtn} n="panel-right" label=${sideName} on=${wide && !!side} onClick=${() => (wide && side ? setSide('') : openSide(side || firstTab))} />`}
          <${IconBtn} n="ellipsis" label="更多" onClick=${more} />`}</header>
      <div class=${cx('wr-scroll', vertical && 'is-v')} ref=${scroll} onWheel=${vertical ? sideways : undefined}><${Paper} key=${part.id} book=${book} parts=${parts} part=${part} reg=${reg} fresh=${!!query?.new && !narrow} focus=${asked?.type === 'scene' ? asked.id : query?.at} />${narrow && html`<p class="wr-foot">${count}</p>`}</div>
    </section>
    ${wide && side && !quiet && html`<aside class="wr-side" aria-label=${sideName}><${Side} book=${book} part=${part} parts=${parts} tab=${side} onTab=${setSide} api=${apiNow} /></aside>`}</div>`;
}
// 直排的時候，滑鼠滾輪往下就是往左讀下去
function sideways(e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) { e.currentTarget.scrollLeft -= e.deltaY; } }
function LiveOutline({ book, ...rest }) { return html`<${Outline} book=${book} parts=${partsOf(book.id)} ...${rest} />`; }
// 手機的面板是另外打開的：作品要現拿，不然剛加的人物、來源要關掉再開才看得到
function LiveSide({ book, part, tab, api }) { const [at, set] = useState(tab), b = partsOf(book.id); return html`<${Side} book=${store.get(book.id) || book} part=${b.find((p) => p.id === part.id) || part} parts=${b} tab=${at} onTab=${set} api=${api} plain />`; }
