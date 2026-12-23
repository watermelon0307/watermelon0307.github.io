// #/sticky 第一面牆（或上次看的那面）　#/sticky/<牆> 　?at=<便利貼> 走到那一張　?new=1 直接寫一張
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Page, Empty, Btn } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { ensureHome, wallOf, walls } from './data.mjs';
import { Wall } from './wall.mjs';

const Gone = () => html`<${Page} title="便利貼牆"><${Empty} icon="search-x" title="找不到這面牆" text="可能已經刪除，或還沒同步到這台裝置。" action=${html`<${Btn} onClick=${() => go('#/sticky', { replace: true })}>看其他的牆</${Btn}>`} /></${Page}>`;
/** 先開上次看的那面；人在某個空間裡，就開那個空間自己的牆 */
function firstWall() {
  const old = store.peek(settings.peek('sticky.last')), last = old && !old.deletedAt ? old : null, here = settings.peek('space', null);
  return (here && last?.spaceId !== here && walls().find((w) => w.spaceId === here)) || last || ensureHome();
}
export default function StickyView({ path = [], query = {} }) {
  const at = query.at && store.peek(query.at), [first] = useState(() => (path[0] ? null : ((at && wallOf(at)) || firstWall()).id)), id = path[0] || first, wall = store.get(id);
  useEffect(() => { if (wall && !wall.deletedAt) settings.set('sticky.last', id); }, [id]);
  if (!wall || wall.deletedAt || wall.kind !== 'wall') return html`<${Gone} />`; return html`<${Wall} key=${id} id=${id} at=${query.at} fresh=${query.new} />`;
}
