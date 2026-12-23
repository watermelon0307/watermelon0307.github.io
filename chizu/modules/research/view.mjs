// 研究室的入口：題目清單、文獻庫、一個題目、一份來源、溯源。
import { html } from '../../core/lib.mjs';
import { Home } from './home.mjs';
import { Room } from './room.mjs';
import { SourcePage } from './source.mjs';
import { Trace } from './trace.mjs';

export default function Research({ path = [], query = {} }) {
  const [a, b] = path; if (a === 's' && b) return html`<${SourcePage} key=${b} id=${b} query=${query} />`; if (a === 'trace') return html`<${Trace} key=${b || ''} id=${b} />`;
  return a && a !== 'library' ? html`<${Room} key=${a} id=${a} tab=${b || ''} query=${query} />` : html`<${Home} tab=${a || ''} query=${query} />`;
}
