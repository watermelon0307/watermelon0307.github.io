// 多選時底下那一條：移動、標籤、合併，其他收進更多。
import { html } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { IconBtn, Btn, menu, toast } from '../../../core/ui.mjs';
import { askMove, askTags, askMerge, askExport, askDeep, askType, askColor, doArchive, doTrash } from '../acts.mjs';
import * as ops from '../ops.mjs';
import { useExt } from '../ext.mjs';

export function BatchBar({ picked, all, onChange, narrow }) {
  const ids = [...picked], n = ids.length, share = useExt('share'), types = useExt('types'), notes = ids.map((id) => store.peek(id)).filter(Boolean), done = () => onChange(null), full = n > 0 && n === all.length;
  const pins = notes.length > 0 && notes.every((x) => x.pinned), stored = notes.length > 0 && notes.every((x) => x.archived);
  const every = { label: full ? '全不選' : '全選', icon: 'list-checks', run: () => onChange(new Set(full ? [] : all)) };
  const more = (e) => { const at = e.currentTarget; return menu(at, [
    narrow && every, narrow && '-',
    { label: pins ? '取消釘選' : '釘選', icon: 'pin', run: () => { ops.pin(ids, !pins); done(); } },
    { label: '顏色', icon: 'palette', run: () => askColor(at, ids) },
    types.convertNote && { label: '換成別種筆記', icon: 'shapes', run: () => askType(at, ids) }, '-',
    share.openShare && { label: '分享', icon: 'share-2', run: () => share.openShare(ids) },
    { label: '匯出', icon: 'download', run: () => askExport(at, ids) }, '-',
    { label: stored ? '取消封存' : '封存', icon: 'archive', run: () => { doArchive(ids); done(); } },
    { label: '深度封存', icon: 'package', run: async () => { await askDeep(ids); done(); } },
    { label: '移到垃圾桶', icon: 'trash-2', danger: true, run: () => { doTrash(ids); done(); } }
  ].filter(Boolean)); };
  const act = (icon, label, run) => html`<${IconBtn} n=${icon} label=${label} disabled=${!n && icon !== 'ellipsis'} onClick=${run} />`;
  return html`<div class="nt-batch" role="toolbar" aria-label="選取的筆記"><b>${n ? `${n} 則` : '選幾則'}</b>${!narrow && html`<${Btn} kind="plain" size="s" onClick=${every.run}>${every.label}</${Btn}>`}<span class="sp" />
    ${act('folder-input', '移到資料夾', async (e) => { if (await askMove(e.currentTarget, ids)) done(); })}${act('tag', '標籤', () => askTags(ids))}${act('git-merge', '合併', async () => { if (n < 2) return toast('選兩則以上才能合併'); if (await askMerge(ids)) done(); })}${!narrow && act('trash-2', '移到垃圾桶', () => { doTrash(ids); done(); })}${act('ellipsis', '更多', more)}<${IconBtn} n="x" label="結束選取" onClick=${done} /></div>`;
}
