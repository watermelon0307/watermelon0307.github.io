// 打開一個應用。執行畫面在 genesis/screen.mjs；這裡把「問助手」接到專屬助手，把「更多」換成這個應用能做的所有事。
import { html, useEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { menu, sheet } from '../../../core/ui.mjs';
import { AppScreen } from '../../../genesis/index.mjs';
import { helperOf } from './assist.mjs';

export const askHelper = async (id) => { const { HelperChat } = await import('./helper.mjs'), h = helperOf(store.peek(id)); return sheet(({ close }) => html`<${HelperChat} id=${id} close=${close} />`, { title: h.name, size: 'm', cls: 'is-talk' }); };
export default function Run({ id, path, query }) {
  const pane = usePane(), title = store.get(id)?.title, go = (to) => () => pane.go(`#/genesis/${to}/${id}`);
  useEffect(() => { if (title && document.documentElement.dataset.solo) document.title = title; }, [title]);      // 自己一個視窗時，外殼不會幫忙寫標題
  const more = (e) => menu(e, [{ label: '改造', icon: 'wand-sparkles', hint: '說想改哪裡', run: go('edit') }, { label: '用編輯器打開', icon: 'pencil-ruler', run: go('build') }, { label: '應用設定', icon: 'settings-2', run: go('apps') }, { label: '分享與匯出', icon: 'share', run: go('publish') }, '-', { label: '我的應用', icon: 'layout-grid', run: () => pane.go('#/genesis/apps') }], { title: store.peek(id)?.title });
  const take = (e) => { const ask = e.target.closest?.('.gn-ask'), dots = !ask && e.target.closest?.('.gn-head [aria-label="更多"]'); if (!ask && !dots) return; e.stopPropagation(); e.preventDefault(); if (ask) askHelper(id); else more(dots); };
  return html`<div class="ge-run" onClickCapture=${take}><${AppScreen} id=${id} path=${path} query=${query} /></div>`;
}
