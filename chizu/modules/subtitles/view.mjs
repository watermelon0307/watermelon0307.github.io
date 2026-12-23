// 字幕組：#/subtitles｜#/subtitles/<影音>｜#/subtitles/image/<圖片>
import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Later } from '../media/late.mjs';
loadCSS(new URL('../media/style.css', import.meta.url).href);                          // 播放器的樣子和影音頁共用
const PAGES = { home: () => import('./home.mjs'), desk: () => import('./editor.mjs'), image: () => import('./image.mjs') };
export default function View({ path = [], query = {} }) { const [a, b] = path, name = !a ? 'home' : a === 'image' ? 'image' : 'desk'; return html`<${Later} key=${name + (b || a || '')} name=${'sbt-' + name} load=${PAGES[name]} mediaId=${a === 'image' ? b : a} query=${query} />`; }
