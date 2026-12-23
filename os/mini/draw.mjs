import { css, h, btn } from '../social/kit.mjs';
import { desk } from './draw/desk.mjs';
await css(import.meta.url, './draw.css');
export default { open(app, item) { app.page((v) => { v.title('共同畫板'); v.draw(() => [btn('新的', async () => { const p = app.store.add('canvas', { title: '', data: { mode: 'free', paper: 'white', size: 'tall', La1: { n: '圖層一', o: 100, z: 1 } } }); await p; desk(app, p.id); }), app.store.list('canvas').map((c) => btn(c.title || c.id, () => desk(app, c.id), { key: c.id }))]); }); if (item) desk(app, item); } };
