// 選會聽聲音的模型。名稱看不出來的（自己架的、改過名字的）讓使用者指定一次，之後都記得。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Btn, Icon, Input, Select, Spinner, cx, sheet } from '../../core/ui.mjs';
import { listModels } from '../../ai/providers.mjs';
import { earsOf, rememberEar } from './engine/speech.mjs';

/** 打開選單 → { provider, model }，沒選回 undefined */
export const pickEar = (now) => sheet(({ close }) => html`<${Pick} now=${now} close=${close} />`, { title: '用哪個模型聽', size: 's' }).done;
function Pick({ now, close }) {
  const list = earsOf(),
    [pid, setPid] = useState(now?.provider.id || list[0]?.id),
    [name, setName] = useState(now?.model || ''),
    [models, setModels] = useState(null),
    p = list.find((x) => x.id === pid);
  useEffect(() => {
    let on = true;
    setModels(null);
    if (p)
      listModels(p).then(
        (l) => on && setModels(l),
        () => on && setModels([])
      );
    return () => {
      on = false;
    };
  }, [pid]);
  const hits = (models || []).filter((m) => !name.trim() || `${m.id} ${m.name}`.toLowerCase().includes(name.trim().toLowerCase())),
    done = () => {
      const ear = { provider: p, model: name.trim() };
      rememberEar(ear);
      close(ear);
    };
  return html`<div class="mda-form">${list.length > 1 && html`<${Select} value=${pid} onChange=${setPid} label="哪個連線" options=${list.map((x) => ({ v: x.id, label: x.name }))} />`}<${Input} value=${name} onInput=${setName} placeholder="模型名稱" clear aria-label="模型名稱" onEnter=${() => name.trim() && done()} />
    ${!models ? html`<p class="mda-hint"><${Spinner} />正在問「${p?.name}」有哪些模型</p>` : models.length > 0 ? html`<ul class="mda-models">${hits.slice(0, 60).map((m) => html`<li key=${m.id}><button type="button" class=${cx(m.id === name && 'is-on')} onClick=${() => setName(m.id)}><span>${m.name}</span>${m.id === name && html`<${Icon} n="check" />`}</button></li>`)}</ul>` : html`<p class="mda-hint">「${p?.name}」沒有列出模型。照它的說明文件，把語音轉文字的模型名稱打進來。</p>`}
    <${Btn} kind="primary" size="l" block disabled=${!name.trim()} onClick=${done}>用這個</${Btn}></div>`;
}
