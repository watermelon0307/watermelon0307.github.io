// 寫作室的入口：#/writer 書桌｜#/writer/compare 比較兩份文件｜#/writer/<作品> 寫字的地方｜#/writer/<作品>/all/<分頁> 整本一起看
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Empty, Btn, Skeleton, useAsync } from '../../core/ui.mjs';
import { BOOK } from './data.mjs';
import { Desk } from './desk.mjs';
import { Room } from './room.mjs';

const Lazy = ({ load, name, ...props }) => { const [m, err] = useAsync(load, []); return m ? html`<${m[name]} ...${props} />` : html`<${Page} headless>${err ? html`<${Empty} small icon="wifi-off" title="這一頁沒有載入" text="連上網路再打開一次。" />` : html`<${Skeleton} lines=${6} />`}</${Page}>`; };
export default function Writer({ path = [], query = {} }) {
  const pane = usePane(), [id, at, tab] = path;
  if (!id) return html`<${Desk} />`;
  if (id === 'compare') return html`<${Lazy} key="compare" load=${() => import('./compare.mjs')} name="ComparePage" query=${query} />`;
  const book = store.get(id);
  if (!book || book.kind !== BOOK || book.deletedAt) return html`<${Page} title="寫作室" back><${Empty} title="找不到這個作品" text=${book?.deletedAt ? '它在垃圾桶裡，可以放回來。' : '它可能已經刪掉了。'} action=${html`<${Btn} onClick=${() => pane.go(book?.deletedAt ? '#/trash' : '#/writer')}>${book?.deletedAt ? '打開垃圾桶' : '回寫作室'}</${Btn}>`} /></${Page}>`;
  if (at === 'all') return html`<${Lazy} key="all" load=${() => import('./book/view.mjs')} name="WholeBook" book=${book} tab=${tab} />`;
  return html`<${Room} key=${id} book=${book} partId=${at} query=${query} />`;
}
