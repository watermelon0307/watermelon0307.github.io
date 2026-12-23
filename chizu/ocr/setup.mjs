// 讀圖的設定：圖裡主要是什麼字、先下載起來、讀不清楚時要不要交給自己接的模型。截圖、掃描儀都從這裡開。
import { html, useState, useEffect } from '../core/lib.mjs';
import { Options, List, Row, Btn, Toggle, Field, sheet, toast, useAsync } from '../core/ui.mjs';
import { settings } from '../core/settings.mjs';
import { LANGS, languages, fetchLang, langsReady, mainLang, canRead, canAsk, askFirst } from './index.mjs';

const size = (n) => `${(n / 1048576).toFixed(1)} MB`,
  SHORT = { chi_tra: '繁體中文', chi_sim: '簡體中文', eng: '英文', jpn: '日文', kor: '韓文' };
function Setup() {
  const main = mainLang(),
    ask = askFirst.get(),
    [list, setList] = useState(null),
    [busy, setBusy] = useState(null),
    [model] = useAsync(canAsk, []);
  const look = async () => {
    const core = (await langsReady()).length > 0;
    setList((await languages()).map((l) => ({ ...l, ready: core && l.ready })));
  };
  useEffect(() => {
    look();
  }, []);
  const need = (list || []).filter((l) => !l.ready && (l.id === main || l.id === 'eng')),
    mb = need.reduce((n, l) => n + l.bytes, 0) + (list?.some((l) => l.ready) ? 0 : 2857601);
  const get = async () => {
    try {
      for (const [i, l] of need.entries()) await fetchLang(l.id, { onProgress: (k) => setBusy((i + k) / need.length) });
      toast('下載好了，沒有網路也能讀圖');
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    } finally {
      setBusy(null);
      look();
    }
  };
  if (!canRead()) return html`<p class="ocr-say">這個瀏覽器不能在裝置上讀圖，更新到新版就可以了。</p>`;
  return html`<div class="cz-form">
    <${Field} label="圖裡主要是什麼字" hint="英文和數字會一起讀"><${Options} label="主要的語言" cols=${3} value=${main} options=${LANGS.map((l) => ({ v: l.id, label: SHORT[l.id] }))} onChange=${(v) => settings.set('ocr.lang', v)} /></${Field}>
    <${List}>
      <${Row} title="沒有網路也能讀" sub=${!list ? '看看下載了沒' : need.length ? `還要下載 ${size(mb)}` : '已經下載好了'} end=${need.length ? html`<${Btn} size="s" busy=${busy !== null} onClick=${get}>${busy !== null ? `${Math.round(busy * 100)}%` : '下載'}</${Btn}>` : null} />
      ${model && html`<${Row} title="讀不清楚時請模型看" sub="圖會傳給你自己接的模型" end=${html`<${Toggle} on=${ask} label="讀不清楚時請模型看" onChange=${askFirst.set} />`} />`}
    </${List}>
  </div>`;
}
export const openReadSetup = () => sheet(() => html`<${Setup} />`, { title: '讀圖的語言', size: 's' });
