// AI 中心只載入正在看的分頁。例如開模型設定時，不必等所有助手與用量圖表。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, cx, Btn, Note, Skeleton, ReloadBtn } from '../../core/ui.mjs';
import { tabs, sectionAt } from './sections.mjs';

const options = tabs.map(({ v, label }) => ({ v, label }));
const ready = new Map(), failures = new Map();
async function fetchSection(tab) {
  const url = new URL(tab.file + '.mjs', import.meta.url);
  const attempt = failures.get(tab.file) || 0;
  if (attempt) url.searchParams.set('retry', attempt);
  try {
    const mod = await import(url.href);
    if (!mod[tab.name]) throw new Error(tab.name);
    const result = { View:mod[tab.name] };
    ready.set(tab.v, result);
    failures.delete(tab.file);
    return result;
  } catch {
    failures.set(tab.file, attempt + 1);
    return { error:true };
  }
}

function SectionView({ tab, connId }) {
  const [result, set] = useState(() => ready.get(tab.v));
  const [tries, repeat] = useState(0);
  useEffect(() => {
    if (ready.has(tab.v)) { set(ready.get(tab.v)); return; }
    // 切頁後舊分頁即使較晚完成，也不能蓋掉已經填到一半的表單。
    let live = true;
    fetchSection(tab).then(data => { if (live) set(data); });
    return () => { live = false; };
  }, [tab, tries]);
  if (!result) return html`<div role="status" aria-busy="true" aria-label=${'正在載入' + tab.label}><${Skeleton} lines=${5} /></div>`;
  if (result.error) return html`<${Note} tone="bad" action=${tries
    ? html`<${ReloadBtn} size="s">重新載入</${ReloadBtn}>`
    : html`<${Btn} size="s" onClick=${() => { set(null); repeat(n => n + 1); }}>重試</${Btn}>`}>
    ${tab.label}暫時無法載入。請確認連線，或先使用其他分頁。
  </${Note}>`;
  return html`<${result.View} connId=${connId} />`;
}

export default function AICenter({ path }) {
  const pane = usePane(), tab = sectionAt(path[0]);
  const section = html`<${SectionView} key=${tab.v} tab=${tab} connId=${path[1]} />`;
  if (tab.full) return section;
  const switcher = html`<${Seg} label="AI 中心" value=${tab.v} block=${pane.size === 'narrow'}
    onChange=${v => pane.go('#/agents/' + v, { replace:true })} options=${options} />`;
  return html`<${Page} title="AI 中心" class=${cx('ag', 'is-' + tab.v)} tabs=${switcher}>
    ${tab.v === 'connect' && html`<div class="cs-row">
      <${Btn} icon="store" onClick=${() => pane.go('#/agents/market')}>MCP 市集</${Btn}>
      <${Btn} icon="plug" onClick=${() => pane.go('#/agents/services')}>第三方連接</${Btn}>
      <${Btn} icon="notepad" onClick=${() => pane.go('#/agents/exchange')}>筆記對照</${Btn}>
    </div>`}
    ${section}
  </${Page}>`;
}
