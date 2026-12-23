// 審閱模式：改的時候原稿不動，改動先當成建議，最後一段一段決定要不要。
import { html } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { snapshot } from '../../../core/versions.mjs';
import { diffBlocks, summarizeDiff } from '../../../text/diff.mjs';
import { reviewEdit } from '../../../editor/index.mjs';
import { Btn, Icon, toast, confirm } from '../../../core/ui.mjs';
import { excerptOf, nameOf } from '../data.mjs';

export function startReview(note) { store.update(note.id, { review: { blocks: note.blocks || [], at: new Date().toISOString() } }, { label: '開始審閱', keepTime: true }); toast('改吧，原稿不會動'); }
export const saveReview = (id, blocks, info) => store.update(id, { review: { ...store.peek(id).review, blocks } }, info);
export function ReviewBar({ note }) {
  const sum = summarizeDiff(diffBlocks(note.blocks || [], note.review.blocks || [])), any = sum.add + sum.del + sum.edit + sum.move > 0;
  const end = (patch, label) => store.update(note.id, { review: null, ...patch }, { label });
  const look = async () => {
    try {
      const got = await reviewEdit({ title: nameOf(note), before: note.blocks || [], after: note.review.blocks || [] });
      if (!got) return;
      await snapshot(note.id, '接受建議之前', { force: true });
      end({ blocks: got, excerpt: excerptOf(got) }, '接受建議'); toast('審閱完成了', { undo: true });
    } catch (e) { console.error(e); toast('比對的畫面沒有載入成功，檢查一下網路再試一次。', { tone: 'warn' }); }
  };
  const quit = async () => { if (!any || (await confirm({ title: '不要這些建議？', text: `${sum.text}，會全部丟掉，原稿不變。`, ok: '丟掉', danger: true }))) end({}, '結束審閱'); };
  return html`<div class="nt-review"><${Icon} n="message-square-diff" /><span><b>審閱中</b>${any ? sum.text : '原稿不會動，改動先當成建議'}</span><${Btn} size="s" kind="plain" onClick=${quit}>${any ? '全部不要' : '結束'}</${Btn}>${any && html`<${Btn} size="s" onClick=${look}>看建議</${Btn}>`}</div>`;
}
