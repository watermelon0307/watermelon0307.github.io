// 一則訊息的全文：整頁、大字、寬行距。字級記在這台裝置。
import { h, iconBtn, avatar, copy, time, name } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { rich, ready } from './view.mjs';
const SIZES = [17, 19, 21, 15.5];
/** o：{ text, act, who:{id,nick,avatar}, title, at, full(stage, 表格) } */
export async function openRead(stage, o) {
  await ready(); const mem = cache('ri.size'); let size = mem.get() || 17;
  return stage.push((v) => {
    v.title(o.title || '全文');
    v.right(iconBtn('type', '字的大小', () => { size = mem.set(SIZES[(SIZES.indexOf(size) + 1) % SIZES.length]); v.redraw(); }), iconBtn('copy', '複製', async () => stage.toast((await copy(o.text)) ? '複製好了' : '這個瀏覽器不讓複製')));
    v.el.classList.add('ri-readv');
    const body = rich(o.text, { act: o.act, loose: true, open: (fn) => fn(stage), full: o.full, px: 390 });
    v.draw(() => h('article.ri-read', { style: { '--ri-size': size + 'px' } }, o.who && h('header', avatar(o.who, 36), h('span', h('b', name(o.who.nick)), o.at && time.at(o.at))), body));
  });
}
