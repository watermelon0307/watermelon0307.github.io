// 創作工坊的入口：網址第一段決定去哪一頁。
import { html } from '../../core/lib.mjs';
import { Lazy } from '../home/life/kit.mjs';
import { Home } from './home.mjs';

const PAGES = {
  w: () => import('./work.mjs').then((m) => m.WorkRoute), who: () => import('./who.mjs').then((m) => m.WhoRoute), lore: () => import('./world.mjs').then((m) => m.LoreRoute),
  design: () => import('./gdd.mjs').then((m) => m.DesignRoute), live: () => import('./live.mjs').then((m) => m.LiveRoute), video: () => import('./video.mjs').then((m) => m.VideoRoute),
  spark: () => import('./spark.mjs').then((m) => m.Spark), deals: () => import('./rights.mjs').then((m) => m.DealsRoute)
};
export default function Creator({ path = [], query = {} }) {
  const [at, ...rest] = path;
  return PAGES[at] ? html`<${Lazy} key=${at + (rest[0] || '')} load=${PAGES[at]} path=${rest} query=${query} />` : html`<${Home} />`;
}
