// #/slides 清單　#/slides/new 新增　#/slides/<id> 編輯（?at=第幾張）　…/play 播放　…/speaker 演講者視窗　#/slides/remote 手機當遙控器
import { html } from '../../core/lib.mjs';
import { Page, Empty, Btn } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { deckOf } from './deck.mjs';
import SlidesList from './list.mjs';
import NewDeck from './new.mjs';
import { Editor } from './editor.mjs';
import { Play } from './play.mjs';
import { Speaker } from './speaker.mjs';
import { Remote } from './remote.mjs';

const home = () => go('#/slides', { replace: true });
const Gone = () => html`<${Page} title="簡報" back=${home}><${Empty} icon="search-x" title="找不到這份簡報" text="可能已經刪除，或還沒同步到這台裝置。" action=${html`<${Btn} onClick=${home}>回清單</${Btn}>`} /></${Page}>`;
export default function SlidesView({ path = [], query = {} }) {
  const [id, page] = path;
  if (!id) return html`<${SlidesList} />`;
  if (id === 'new') return html`<${NewDeck} key=${JSON.stringify(query)} query=${query} />`;
  if (id === 'remote') return html`<${Remote} query=${query} />`;
  if (!deckOf(id)) return html`<${Gone} />`;
  if (page === 'play') return html`<${Play} key=${id} id=${id} query=${query} />`;
  if (page === 'speaker') return html`<${Speaker} key=${id} id=${id} query=${query} />`;
  return html`<${Editor} key=${id} id=${id} query=${query} />`;
}
