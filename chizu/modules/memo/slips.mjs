// 便簽的動作：撕掉、拿回來、變成筆記或待辦、過期清理
import { store } from '../../core/store.mjs';
import { addDays, nowISO, today, dateOf } from '../../core/time.mjs';
import { newBlock } from '../../fmt/blocks.mjs';

export const COLORS = [['cheese', '黃'], ['strawberry', '粉'], ['sea', '藍'], ['matcha', '綠'], ['gray', '白']];
export const onPad = () => store.all('memo').filter((m) => !m.tornAt);
export const torn = () => store.all('memo').filter((m) => m.tornAt).sort((a, b) => b.tornAt.localeCompare(a.tornAt));
export const tear = (id) => store.update(id, { tornAt: nowISO() }, { label: '撕掉便簽' });
export const putBack = (id) => store.update(id, { tornAt: null }, { label: '拿回便簽' });
const lines = (m) => m.content.split('\n').map((x) => x.replace(/^[-*・•]\s*/, '').trim()).filter(Boolean);
/** 變成筆記：多行短句當清單，其他一行一段；原本那張撕掉 */
export function toNote(m) {
  const all = lines(m), list = all.length > 2 && all.every((x) => x.length < 24);
  return store.tx('便簽變成筆記', () => { const [title, ...rest] = list ? ['便簽', ...all] : all, n = store.create('note', { title: title.slice(0, 80), blocks: rest.map((content) => newBlock(list ? 'bullet' : 'paragraph', { content })), excerpt: rest.join(' ').slice(0, 80), links: [{ to: m.id, rel: '來源' }] }); tear(m.id); return n; });
}
/** 變成待辦：一行一件 */
export function toTasks(m) { return store.tx('便簽變成待辦', () => { const out = lines(m).slice(0, 50).map((title) => store.create('task', { title: title.slice(0, 200), links: [{ to: m.id, rel: '來源' }] })); tear(m.id); return out; }); }
/** 撕掉超過 30 天的移到垃圾桶 */
export function sweep() { const old = torn().filter((m) => dateOf(m.tornAt) < addDays(today(), -30)); if (old.length) store.remove(old.map((m) => m.id), { undo: false }); return old.length; }
