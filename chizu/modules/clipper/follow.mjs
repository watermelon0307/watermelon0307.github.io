// 「有變動時提醒我」：做成一條自動化，什麼時候看、怎麼提醒之後都改得到。
import { store } from '../../core/store.mjs';

export async function followFlow({ title, url }) {
  const { blankFlow, addNode } = await import('../../flow/index.mjs');
  const f = blankFlow({ title: `《${title.slice(0, 24)}》有變動時提醒`, trigger: { type: 'web.changed', url, everyMinutes: 360 } });
  const { id, createdAt, updatedAt, ...rest } = addNode(f, 'notification.send', { name: '提醒我', params: { channel: 'app', title: `${title.slice(0, 40)} 有變動`, body: '{{trigger.summary}}' } }).flow; return store.create('flow', { ...rest, enabled: false, granted: [], lastRun: null }, { label: '有變動時提醒' });
}
