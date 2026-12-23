// 翻譯：文字（打開就是）、文件、對話、收藏、固定譯名。
import { html } from '../../core/lib.mjs';
import { Lazy } from '../calc/parts.mjs';
import Text from './text.mjs';
const PAGES = { doc: () => import('./doc.mjs'), talk: () => import('./talk.mjs'), saved: () => import('./saved.mjs'), terms: () => import('./terms.mjs') };
export default function Translate({ path, query }) { const page = path[0] || ''; return PAGES[page] ? html`<${Lazy} key=${page} id=${'tr-' + page} load=${PAGES[page]} path=${path.slice(1)} query=${query} />` : html`<${Text} query=${query} />`; }
