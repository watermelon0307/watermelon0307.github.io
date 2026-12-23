// 帶走：在這台裝置上打包成檔案，不經過網路。
import { html, useState } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO } from '../../core/time.mjs';
import { Page, Btn, Field, Options, Note, Progress, download, toast, isPhone } from '../../core/ui.mjs';
import { packAll, packMarkdown, packICS, packCSV, ALL, sizeText } from '../../sync/index.mjs';
import { PassFields, passReady, showCode, Switch, Oops } from './bits.mjs';

const KINDS = [{ v: 'all', label: '全部', icon: 'archive', sub: '一個檔，之後可以放回來' }, { v: 'markdown', label: '筆記', icon: 'file-text', sub: 'Markdown，Obsidian 打得開' }, { v: 'ics', label: '日程', icon: 'calendar-days', sub: '.ics，行事曆都能匯入' }, { v: 'csv', label: '表格', icon: 'table', sub: 'CSV，待辦、記帳、資料庫' }];
const MAKE = { markdown: packMarkdown, ics: packICS, csv: packCSV };
export default function Export() {
  const pane = usePane(), [kind, setKind] = useState('all'), [seal, setSeal] = useState(false), [secret, setSecret] = useState(false), [files, setFiles] = useState(true), [pass, setPass] = useState(''), [again, setAgain] = useState(''), [tried, setTried] = useState(false), [run, setRun] = useState(null), [bad, setBad] = useState(null), [done, setDone] = useState(null), all = kind === 'all', pick = (v) => { setKind(v); setDone(null); setBad(null); };
  const save = async () => {
    setTried(true); setBad(null); setDone(null); if (all && seal && !passReady(pass, again)) return; setRun({ text: '打包', at: 0.05 });
    try { const r = all ? await packAll({ parts: files ? ALL : ALL.filter((x) => x !== 'files'), secret: seal && secret, password: seal ? pass : '', report: setRun }) : await MAKE[kind](); settings.set('sync.exported', nowISO()); if (r.code) await showCode(r.code, r.name); download(r.blob, r.name); setDone(r); toast('存到下載資料夾了', { tone: 'ok' }); } catch (e) { setBad(e); } setRun(null);
  };
  return html`<${Page} title="帶走" class="sy sy-narrow" back=${() => pane.go('#/sync')}><div class="cz-form sy-form">
    <${Field} label="帶走什麼"><${Options} label="帶走什麼" cols=${isPhone.value ? 2 : 4} value=${kind} onChange=${pick} options=${KINDS} /></${Field}>
    ${all && html`<div><${Switch} label="連附件一起" on=${files} onChange=${setFiles} /><${Switch} label="加密" hint=${seal ? '' : '沒有加密的檔案，拿到的人都打得開'} on=${seal} onChange=${(v) => { setSeal(v); if (!v) setSecret(false); }} />${seal && html`<${Switch} label="連私密的也放" hint="健康、上鎖的筆記、密碼箱" on=${secret} onChange=${setSecret} />`}</div>`}
    ${all && seal && html`<${Note} tone="warn" icon="key-round"><b>忘記通關密語，這個檔就真的打不開</b><p>先記在別的地方。</p></${Note}><${PassFields} ...${{ pass, setPass, again, setAgain, tried }} />`}
    ${bad && html`<${Oops} e=${bad} />`}${run && html`<div class="sy-going"><${Progress} value=${run.at || 0} label=${run.text} /></div>`}
    <${Btn} kind="primary" size="l" block icon="download" busy=${!!run} onClick=${save}>存下來</${Btn}>
    ${done && html`<p class="sy-quiet sy-center">${done.name}・${done.count} 項${done.files ? `・${done.files} 個${kind === 'csv' ? '表格' : '附件'}` : ''}・${sizeText(done.blob.size)}${done.hidden ? `。有 ${done.hidden} 項私密的沒有放進去` : ''}</p>`}
  </div></${Page}>`;
}
