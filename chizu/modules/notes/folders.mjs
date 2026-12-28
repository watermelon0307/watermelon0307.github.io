// 側欄、清單、單篇筆記共用的資料夾操作。移動筆記不需要先載入編輯器。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { toast, prompt } from '../../core/ui.mjs';
import { folders } from './data.mjs';

export const moveTo = (ids, folderId) => { const f = folderId && store.peek(folderId); store.updateMany(ids, { folderId: folderId || null }, { label: f ? `放進「${titleOf(f)}」` : '拿出資料夾' }); toast(f ? `放進「${titleOf(f)}」` : '拿出資料夾了', { undo: true }); };
export const folderItems = (ids, cur) => [...folders.peek().list.map(({ f, depth }) => ({ label: titleOf(f), icon: 'folder', checked: f.id === cur, sub2: depth, run: () => moveTo(ids, f.id), style: depth })), folders.peek().list.length > 0 && '-', cur !== null && ids.some((i) => store.peek(i)?.folderId) && { label: '拿出資料夾', icon: 'folder-output', run: () => moveTo(ids, null) }, { label: '新的資料夾', icon: 'folder-plus', run: async () => { const t = (await prompt({ title: '新的資料夾', placeholder: '資料夾名稱', ok: '建立並放進去' }))?.trim(); if (!t) return; store.tx(`放進新資料夾「${t}」`, () => { const f = store.create('folder', { title: t }); store.updateMany(ids, { folderId: f.id }); }); toast(`放進「${t}」`, { undo: true }); } }].filter(Boolean);
