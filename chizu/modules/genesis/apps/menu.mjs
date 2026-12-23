// 一個應用能做的事：桌面長按、右鍵、管理清單的「更多」都用這一份。
import { go } from '../../../core/router.mjs';
import { confirm, toast } from '../../../core/ui.mjs';
import { specOf } from '../../../genesis/install.mjs';
import { isPinned, togglePin, myApps } from './list.mjs';
import { onToday, toggleToday, removeApp } from './data.mjs';

/** 開新視窗：只有這個應用，沒有芝芝的外殼 */
/** 自己一個視窗：沒有側欄和底下那排，只有這個應用 */
export const openAlone = (id) => window.open(`${location.pathname}?solo=genesis#/genesis/app/${id}`, '_blank', 'noopener');
export async function askRemove(a) { const n = (specOf(a)?.tables || []).filter((t) => !t.kind).length; if (!(await confirm({ title: `刪除「${a.title}」？`, text: n ? '應用和裡面的資料會一起移到垃圾桶，30 天內救得回來。' : '會移到垃圾桶，30 天內救得回來。', ok: '刪除', danger: true, icon: 'trash-2' }))) return false; removeApp(a.id); toast(`已刪除「${a.title}」`, { undo: true }); return true; }
export async function appMenu(a) {
  const to = (p) => () => go(`#/genesis/${p}/${a.id}`), today = await onToday(a.id).catch(() => false);
  return [{ label: '打開', icon: 'app-window', run: to('app') }, { label: '單獨開一個視窗', icon: 'external-link', run: () => openAlone(a.id) }, '-', { label: '改造', icon: 'wand-sparkles', hint: '說想改哪裡', run: to('edit') }, { label: '用編輯器打開', icon: 'pencil-ruler', run: to('build') }, { label: '設定', icon: 'settings-2', run: to('apps') }, { label: '分享與匯出', icon: 'share', run: to('publish') }, '-',
    { label: '放在側欄', icon: 'panel-left', checked: isPinned(a.id), run: () => togglePin(a.id) }, { label: '放在今日頁', icon: 'sun', checked: today, run: async () => { const on = await toggleToday(a.id, myApps().map((x) => x.id)); toast(on ? '放到今日頁了' : '從今日頁拿掉了'); } }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => askRemove(a) }];
}
