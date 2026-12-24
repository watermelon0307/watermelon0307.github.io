// 檔案庫：一座檔案櫃。抽屜裡是大家放的檔案，拉開就看得到；沒有收的先擺在桌上的公文盤。
// 資料的樣子寫在 files/model.mjs。分工：send 放進來、take 拿出去、probe 先看一眼、acts 改名搬動、
// pile 一疊檔案、room 櫃子、drawer 抽屜、paper 一個檔案、open 全螢幕看、chat 從聊天加入、space 空間與剛刪掉的。
import { css } from '../social/kit.mjs';

export default {
  async open(app, item) {
    const [{ room }, { drawer }, { openFile }, { box }] = await Promise.all([import('./files/room.mjs'), import('./files/drawer.mjs'), import('./files/paper.mjs'), import('./files/acts.mjs'), css(import.meta.url, './files.css')]);
    room(app); if (!item) return;
    const x = app.store.get(item), b = box(app);
    if (x?.kind === 'folder' && b.at(x.id)) drawer(app, x.id);
    else if (x && b.file(x.kind === 'version' ? x.parent : x.id)) openFile(app, x.kind === 'version' ? x.parent : x.id);
    else app.toast('這個檔案已經被刪掉了');
  },
  brief(app) {
    const n = app.store.list('file').length, v = app.store.list('version').sort((a, b) => b.made - a.made)[0];
    return v ? '最近放的是「' + v.title + '」，一共 ' + n + ' 個檔案' : '';
  }
};
