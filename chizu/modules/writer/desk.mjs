// 書桌：上次寫到哪裡、其他作品。
import { html, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Img, Empty, Options, menu, toast, useFileDrop, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { books, partsOf, lastPart, lastLine, partName, bookName, wordsOf, urlOf, wroteOn, typed, unitOf, isSolo } from './data.mjs';
import { fmtCount } from './count.mjs';
import { styleOf } from './script/format.mjs';
import { openNew, openImport, openBook } from './open.mjs';
import { serifStands } from './upright.mjs';

const size = (b, parts) => { const n = parts.filter((p) => p.type === 'chapter').length, w = wordsOf(parts); return [b.form !== 'article' && n > 1 && `${n} ${unitOf(b)}`, `${fmtCount(w)} 字`].filter(Boolean).join('・'); };
/** 書封。小說直排書名、劇本像劇本的封面、文章像一張紙，一眼分得出來 */
export function Cover({ book, big }) {
  const name = bookName(book);
  return html`<span class=${cx('wr-cv', 'is-' + book.form, !book.cover && 't-' + (book.color || { novel: 'taro', script: 'sea', article: 'caramel' }[book.form]), big && 'is-big', book.cover && 'has-pic', [...name].length > 9 && 'is-long', book.form === 'novel' && !serifStands() && 'is-flat')} aria-hidden="true">
    ${book.cover ? html`<${Img} id=${book.cover} alt="" />` : html`<b>${name}</b>${book.form === 'script' ? html`<small>${styleOf(book.style).name}劇本</small>` : book.author && html`<small>${book.author}</small>`}`}</span>`;
}
const START = [{ v: 'novel', label: '小說', icon: 'book-open-text', sub: '章節、人物、伏筆' }, { v: 'script', label: '劇本', icon: 'clapperboard', sub: '影視、舞台、漫畫' }, { v: 'article', label: '文章', icon: 'file-text', sub: '報告、引用、註腳' }];
export function Desk() {
  const pane = usePane(), box = useRef(), list = books(), now = list[0]; typed.value; useFileDrop(box, ({ files }) => files?.length && openImport(files));
  const more = [{ label: '匯入', icon: 'download', hint: 'Word、TXT、EPUB…', run: () => openImport() }, { label: '比較兩份文件', icon: 'git-compare', run: () => pane.go('#/writer/compare') }];
  if (!now) return html`<${Page} title="寫作室" more=${more}><div ref=${box} class="wr-first"><h2>想寫什麼？</h2><${Options} label="想寫什麼" cols=${pane.size === 'narrow' ? 1 : 3} row=${pane.size === 'narrow'} value=${null} onChange=${(form) => openNew({ form })} options=${START} />
      <p><button type="button" onClick=${() => openImport()}><${Icon} n="download" />已經寫了一些？把 Word 或 TXT 匯進來</button></p></div></${Page}>`;
  const parts = partsOf(now.id), part = lastPart(now, parts), today = wroteOn(list), goal = now.goal?.day, line = lastLine(part), open = () => pane.go(urlOf(now.id, part?.id));
  const menuOf = (e, b) => menu(e, [{ label: '作品設定', icon: 'sliders-horizontal', run: () => openBook(b.id) }, { label: '匯出', icon: 'share', run: () => import('./out/sheet.mjs').then((m) => m.openExport(b.id)) }, { label: '收起來', icon: 'archive', run: () => { store.update(b.id, { archived: true }, { label: '收起作品' }); toast('收起來了，在「更多」可以找回', { undo: true }); } }], { title: bookName(b) });
  const shut = store.all('manuscript').filter((b) => b.archived);
  return html`<${Page} title="寫作室" more=${[...more, shut.length > 0 && { label: `收起來的（${shut.length}）`, icon: 'archive', sub: shut.map((b) => ({ label: bookName(b), run: () => store.update(b.id, { archived: false }, { label: '放回書桌' }) })) }].filter(Boolean)} actions=${html`<${IconBtn} n="plus" label="新作品" onClick=${() => openNew()} />`}><div ref=${box} class="wr-desk">
    <section class="wr-now"><button type="button" class="wr-now-c" tabindex="-1" onClick=${open}><${Cover} book=${now} big /></button>
      <div><p class="wr-now-b">${isSolo(now, parts) ? (now.form === 'article' ? '文章' : styleOf(now.style).name + '劇本') : bookName(now)}</p><h2>${partName(now, part, parts) || '還沒有章節'}</h2>
        ${line ? html`<blockquote>${line}</blockquote>` : html`<p class="wr-now-q">這裡還是空的。</p>`}
        <footer><${Btn} kind="primary" size="l" icon="feather" onClick=${open}>接著寫</${Btn}><span>${today ? `今天寫了 ${fmtCount(today)} 字` : size(now, parts)}${goal && today ? html`<i class="wr-bar" role="img" aria-label=${`今天的目標 ${goal} 字`}><i style=${{ width: Math.min(100, today / goal * 100) + '%' }} /></i>` : ''}</span></footer></div></section>
    <section class="wr-shelf" aria-label="作品">${list.map((b) => html`<div key=${b.id} class="wr-bk"><button type="button" onClick=${() => pane.go(urlOf(b.id))} onContextMenu=${(e) => { e.preventDefault(); menuOf(e, b); }}><${Cover} book=${b} /><strong>${bookName(b)}</strong><small>${size(b, partsOf(b.id))}</small></button><${IconBtn} n="ellipsis" size="s" label=${`「${bookName(b)}」的選單`} onClick=${(e) => menuOf(e.currentTarget, b)} /></div>`)}
      <div class="wr-bk"><button type="button" onClick=${() => openNew()}><span class="wr-cv is-new" aria-hidden="true"><${Icon} n="plus" size=${22} /></span><strong>新作品</strong></button></div></section></div></${Page}>`;
}
