// 加一個日子、改一個日子。樣式直接看小圖挑，看到的就是做出來的樣子。
import { html } from '../../core/lib.mjs';
import { askPermission, permission } from '../../core/notify.mjs';
import { today } from '../../core/time.mjs';
import { Btn, cx, loadCSS, menu, toast } from '../../core/ui.mjs';
import { lunarLine } from '../countdown/days.mjs';
import { pickPhoto } from '../countdown/photo.mjs';
import { openForm } from '../home/life/form.mjs';
import { pickFromAlbum } from '../album/pick.mjs';
import { shownOf } from '../album/data.mjs';
import { Face } from './face.mjs';
import { STYLES } from './paint.mjs';
import { TYPES, save, typeOf } from './data.mjs';

const HINT = { love: '和小安在一起', birthday: '媽媽的生日', wedding: '結婚', pet: '橘子來家裡', home: '搬進新家', start: '開始學琴', miss: '阿公', other: '第一次見面' };
export const REMIND = [{ v: 0, label: '當天' }, { v: 1, label: '前一天' }, { v: 3, label: '前三天' }, { v: 7, label: '前一週' }, { v: 30, label: '前一個月' }];
/** 選照片：相冊裡的，或直接從裝置拿 */
export function photoMenu(anchor, onPick, onDrop) {
  loadCSS(new URL('../album/style.css', import.meta.url).href); menu(anchor, [{ label: '從相冊挑', icon: 'images', run: async () => { const [o] = (await pickFromAlbum({ multiple: false, title: '挑一張' })) || []; if (o) onPick(shownOf(o)); } }, { label: '從裝置選、拍一張', icon: 'camera', run: async () => { try { const id = await pickPhoto({ max: 2000 }); if (id) onPick(id); } catch (e) { toast(e.message, { tone: 'bad' }); } } }, ...(onDrop ? [{ label: '拿掉照片', icon: 'trash-2', danger: true, run: onDrop }] : [])]);
}
const Look = ({ d, set }) => html`<div class="ks-look"><div class="ks-look-t"><span>樣子</span><${Btn} size="s" icon="image" onClick=${(e) => photoMenu(e.currentTarget, (id) => set({ photo: [{ blobId: id }] }), d.photo?.length && (() => set({ photo: [] })))}>${d.photo?.length ? '換照片' : '放照片'}</${Btn}></div><div class="ks-styles" role="radiogroup" aria-label="樣子">${STYLES.map((s) => html`<button type="button" key=${s.v} role="radio" aria-checked=${d.style === s.v} class=${cx(d.style === s.v && 'is-on')} onClick=${() => set({ style: s.v })}><${Face} a=${{ ...d, title: d.title || HINT[d.type], date: d.date || today() }} style=${s.v} /><small>${s.label}</small></button>`)}</div></div>`;

export async function editDay(old, more = {}) {
  const t0 = typeOf(old || more), start = old ? { ...old, lunar: !!old.lunar } : { type: 'love', title: '', date: null, count: t0.count, first: true, photo: [], remind: [0, 1], big: true, lunar: false, note: '', style: 'full', ...more };
  const made = await openForm({
    title: old ? '改這一天' : '加一個日子', icon: 'heart', ok: old ? '儲存' : '放進紀念冊', value: start, fields: [
      { id: 'type', label: '哪一種', type: 'opts', cols: 4, options: TYPES, change: (v, d) => { const t = typeOf({ type: v }), was = typeOf(d); return { count: t.count, first: !!t.first, ...(d.style === was.style && !old && { style: t.style }) }; } }, { id: 'title', label: '', type: 'node', render: ({ d, set }) => html`<label class="ks-name"><span>名稱</span><input class="ks-in" value=${d.title} placeholder=${HINT[d.type]} aria-label="名稱" onInput=${(e) => set({ title: e.currentTarget.value })} /></label>` },
      { id: 'date', label: '哪一天', type: 'date', required: '選一下日期', quick: false, hint: (d) => (d.date ? lunarLine(d.date) : '') }, { id: 'lunar', label: '每年照農曆過', type: 'toggle', when: (d) => ['birthday', 'miss', 'other'].includes(d.type) },
      { id: 'look', label: '', type: 'node', render: (p) => html`<${Look} ...${p} />` }, { id: 'count', label: '大數字寫什麼', type: 'seg', options: [{ v: 'since', label: '過了幾天' }, { v: 'next', label: '還有幾天' }] }, { id: 'remind', label: '每年提醒', type: 'multi', options: REMIND, hint: (d) => (d.personId && d.type === 'birthday' ? '這個生日由聯絡人提醒' : '') },
      { id: 'note', label: '一句話', type: 'area', placeholder: '想記得的事' }, { id: 'first', label: '當天算第 1 天', type: 'toggle', more: true, when: (d) => d.count === 'since' }, { id: 'big', label: '滿 100、1000 天也提醒', type: 'toggle', more: true, when: (d) => d.count === 'since' }, { id: 'color', label: '顏色', type: 'dots', more: true }
    ],
    save: ({ look, ...d }) => { if (!d.title?.trim()) d.title = d.type === 'birthday' ? '生日' : typeOf(d).label; const keys = ['type', 'title', 'date', 'lunar', 'photo', 'style', 'count', 'remind', 'note', 'first', 'big', 'color', 'personId']; return save(old?.id, Object.fromEntries(keys.filter((k) => d[k] !== undefined).map((k) => [k, d[k]]))); }
  });
  if (made?.id) { toast(old ? '改好了' : '放進紀念冊了', { undo: true }); if ((made.remind?.length || made.big) && permission.peek() === 'default') askPermission(); } return made;
}

