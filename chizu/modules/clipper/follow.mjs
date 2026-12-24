// 「有變動時提醒我」：做成一條自動化，什麼時候看、怎麼提醒之後都改得到。
import { store } from '../../core/store.mjs';
import { looksFeed } from './url.mjs';

export async function followFlow({ title, url }) {
  const { blankFlow, addNode, startMode } = await import('../../flow/index.mjs');
  // 給的是 RSS 就看有沒有新文章，比整份比對準。只有「通知自己」一步，執行方式照步驟決定（startMode）：不然每次有變動都要先按確認才會提醒
  const feed = looksFeed(url), f = blankFlow({ title: `《${title.slice(0, 24)}》${feed ? '有新文章' : '有變動'}時提醒`, trigger: feed ? { type: 'rss', url } : { type: 'web.changed', url, everyMinutes: 360 }, ...startMode() });
  const { id, createdAt, updatedAt, ...rest } = addNode(f, 'notification.send', { name: '提醒我', params: { channel: 'app', title: `${title.slice(0, 40)} ${feed ? '有新的' : '有變動'}`, body: feed ? '{{trigger.title}}' : '{{trigger.summary}}' } }).flow; return store.create('flow', { ...rest, enabled: false, granted: [], lastRun: null }, { label: '有變動時提醒' });
}
