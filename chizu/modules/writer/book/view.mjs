// 整本一起看：小說是時間線、出場、伏筆；劇本是場景表、台詞；文章是參考資料。檢查和統計每一種都有。
import { html } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { usePlace } from '../../../ai/context.mjs';
import { Page, Seg, Btn } from '../../../core/ui.mjs';
import { bookName, lastPart, partsOf, urlOf } from '../data.mjs';
import { RefList } from '../refs.mjs';
import { TimeLine, Cast, Clues } from './threads.mjs';
import { Scenes, Lines } from './scenes.mjs';
import { Checks } from './checks.mjs';
import { Stats } from './stats.mjs';

const VIEWS = { time: ['時間線', TimeLine], cast: ['出場', Cast], clues: ['伏筆', Clues], scenes: ['場景', Scenes], lines: ['台詞', Lines], refs: ['參考資料', ({ book }) => html`<div class="wr-bk-refs"><${RefList} book=${book} /></div>`], check: ['檢查', Checks], stats: ['統計', Stats] };
export const viewsOf = (book) => (book.form === 'article' ? ['refs', 'check', 'stats'] : book.style === 'short' ? ['stats', 'check'] : book.form === 'script' ? ['scenes', 'lines', 'cast', 'check', 'stats'] : ['time', 'cast', 'clues', 'check', 'stats']);
export function WholeBook({ book, tab }) {
  const pane = usePane(), views = viewsOf(book), at = views.includes(tab) ? tab : views[0], parts = partsOf(book.id), View = VIEWS[at][1], back = () => pane.go(urlOf(book.id, lastPart(book, parts)?.id)); usePlace({ title: `《${bookName(book)}》的${VIEWS[at][0]}`, ids: [book.id] });
  return html`<${Page} title=${bookName(book)} back=${back} tabs=${html`<${Seg} label="看什麼" value=${at} onChange=${(v) => pane.go(`#/writer/${book.id}/all/${v}`, { replace: true })} options=${views.map((v) => ({ v, label: VIEWS[v][0] }))} />`} actions=${html`<${Btn} icon="feather" onClick=${back}>回去寫</${Btn}>`} class="wr-all"><${View} key=${at} book=${book} parts=${parts} /></${Page}>`;
}
