// 影音：影音庫、播放頁、做成檔案、關鍵畫面、專輯與節目。
import { html } from '../../core/lib.mjs';
import { Later } from './late.mjs';
import Home from './home.mjs';
import Room from './room.mjs';
const PAGES = { make: () => import('./make.mjs'), frames: () => import('./frames.mjs') };
export default function Media({ path, query }) {
  const [id, sub] = path;
  if (!id) return html`<${Home} query=${query} />`;
  if (id === 'album') return html`<${Later} key=${'album' + query.k} name="mda-album" load=${() => import('./album.mjs')} query=${query} />`;
  return PAGES[sub]
    ? html`<${Later} key=${sub + id} name=${'mda-' + sub} load=${PAGES[sub]} mediaId=${id} query=${query} />`
    : html`<${Room} id=${id} query=${query} />`;
}
