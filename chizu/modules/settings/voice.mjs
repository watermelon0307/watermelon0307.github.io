// 語音：聽寫用哪個語言、朗讀用誰的聲音和多快。
import { html, useAsync } from './use.mjs';
import { settings } from '../../core/settings.mjs';
import { LANGS, canListen, canSpeak, voices, speak, stopSpeak, speaking, localReady } from '../../core/speech.mjs';
import { Select, Slider, Btn, toast } from '../../core/ui.mjs';
import { Group, Line } from './parts.mjs';

const SAMPLE = { zh: '早安。今天有三件事，先整理收件箱，下午兩點開會。', yu: '早晨。今日有三件事，下晝兩點開會。', ja: 'おはようございます。今日の予定は三つです。', ko: '좋은 아침이에요. 오늘은 할 일이 세 개 있어요.', en: 'Good morning. You have three things to do today.' };
const cut = (name) => name.replace(/^(Microsoft|Google|Apple)\s*/, '').replace(/\s*\(.*\)$|\s+-\s+.*$/g, '').trim() || name;
export default function Voice() {
  const lang = settings.get('voice.lang', 'zh-TW'), base = lang.slice(0, 2), rate = settings.get('voice.rate', 1), pick = settings.get('voice.pick', {}), only = settings.get('ai.localOnly', false), on = speaking.value?.id === 'try';
  const [all] = useAsync(voices, []), [local] = useAsync(() => localReady(lang), [lang]);
  const list = (all || []).filter((v) => v.lang.slice(0, 2).toLowerCase() === base && (!only || v.localService)).sort((a, b) => (b.lang.replace('_', '-') === lang) - (a.lang.replace('_', '-') === lang));
  const play = () => { if (on) return stopSpeak(); speak(SAMPLE[base] || SAMPLE.zh, { id: 'try', lang }).catch((e) => toast(e.message, { tone: 'warn' })); };
  const hear = !canListen() ? '這個瀏覽器沒有聽寫。用手機鍵盤上的麥克風，一樣可以說話打字。' : local ? '這個語言可以不連網辨識，聲音不會離開裝置。' : only ? '純本機模式開著，這個語言要連網才能聽寫，所以先停用。' : '聽寫時，瀏覽器會把聲音送到它的廠商辨識。';
  return html`<${Group}><${Line} id="lang" title="說話的語言" sub=${hear}><${Select} label="說話的語言" value=${lang} options=${LANGS.map(([v, label]) => ({ v, label }))} onChange=${(v) => { stopSpeak(); settings.set('voice.lang', v); }} /></${Line}></${Group}>
    <${Group} title="朗讀" action=${canSpeak() && html`<${Btn} size="s" icon=${on ? 'square' : 'play'} onClick=${play}>${on ? '停' : '試聽'}</${Btn}>`}>${canSpeak() ? html`
      <${Line} id="speaker" title="用誰的聲音" sub=${!all ? '正在找這台裝置上的聲音' : list.length ? '' : '這台裝置沒有這個語言的聲音，可以到系統的語音設定下載。'} bad=${!!all && !list.length}>${list.length > 0 && html`<${Select} label="用誰的聲音" value=${pick[base] || ''} options=${[{ v: '', label: '自動挑一個' }, ...list.map((v) => ({ v: v.voiceURI, label: cut(v.name), sub: v.localService ? '裝置上的' : '要連網' }))]} onChange=${(v) => { stopSpeak(); settings.set('voice.pick', { ...pick, [base]: v || undefined }); }} />`}</${Line}>
      <${Line} id="rate" title="多快" wide><${Slider} label="朗讀速度" min=${0.6} max=${2} step=${0.1} value=${rate} format=${(v) => v.toFixed(1) + ' 倍'} onChange=${(v) => settings.set('voice.rate', v)} /></${Line}>` : html`<${Line} title="這個瀏覽器不能朗讀" sub="可以用系統內建的朗讀：選取文字後按「朗讀」。" />`}</${Group}>`;
}
