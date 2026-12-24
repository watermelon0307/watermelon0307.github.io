// window.chizu：在瀏覽器主控台、書籤小程式裡用的入口。做的事都走工具與復原紀錄，和按按鈕一樣可以復原。
import { store } from '../../core/store.mjs';
import { toolList, runTool, kinds, kindInfo } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const kindOk = (k) => { if (!kinds.has(k)) throw new Error(`沒有「${k}」這個種類。用 chizu.kinds() 看有哪些`); };
export const api = {
  help() { return 'chizu.tools()：有哪些工具\nchizu.run("create_task", { title: "買牛奶" })：執行工具\nchizu.kinds()、chizu.list("note")、chizu.get(id)\nchizu.create("note", { title })、chizu.update(id, { title })、chizu.remove(id)\nchizu.on((e) => …)：內容有變時通知，回傳停止的函式\nchizu.open("#/tasks")：打開頁面\nchizu.undo()：復原一步'; },
  tools: () => toolList().map((t) => ({ name: t.name, title: t.title, desc: t.desc, perm: t.perm, params: t.params })), run: (name, args = {}) => runTool(name, args, { source: 'user' }),
  kinds: () => [...kinds.values()].map((k) => ({ kind: k.kind, name: k.name })), list: (kind) => structuredClone(kind ? store.all(kind) : store.everything()), get: (id) => structuredClone(store.peek(id) || null),
  create(kind, data = {}) { kindOk(kind); return structuredClone(store.create(kind, data, { label: `新增${kindInfo(kind).name}（主控台）` })); }, update(id, data) { if (!store.peek(id)) throw new Error('找不到這個編號'); store.update(id, data, { label: '修改（主控台）' }); return structuredClone(store.peek(id)); }, remove: (id) => { store.remove([].concat(id)); return true; },
  on: (fn) => store.on(fn), open: (h) => go(h), undo: () => store.undo(), redo: () => store.redo()
};
