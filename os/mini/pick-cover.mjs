// 面板開著的時候要去另一頁挑照片：選照片的頁面會被面板蓋住，所以先把面板收到一邊，挑完再拿回來（寫到一半的字都還在）。
import { pickPhotos } from './album-photos.mjs';
/** 回傳檔案編號；沒挑回 null */
export async function pickCover(app, l) {
  const st = app.stage, i = st.layers.indexOf(l), parts = [l.body.closest('.so-sheet'), l.dim].filter(Boolean); if (i >= 0) st.layers.splice(i, 1); for (const x of parts) x.style.display = 'none'; if (st.top) st.top.el.inert = false;
  try { return (await pickPhotos(app, { title: '封面', max: 1, ok: '用這張' }))?.[0]?.id || null; } finally { if (l.open) { st.layers.push(l); for (const x of parts) x.style.display = ''; if (st.top) st.top.el.inert = true; } }
}
/** 放進共同日程之後的提示：兩個人的聊天室要對方點頭才算數 */
export const booked = (app, e, old) => app.toast(e.state === 'ask' ? '等' + app.room.title + '確認' : old ? '日程更新了' : '放進日程了', { action: { label: '查看', run: () => app.open('calendar', e.id) } });
