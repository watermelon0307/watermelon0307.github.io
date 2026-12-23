// 思考室：先寫下要想的事，再選一種問法
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, IconBtn, Icon, Area, Empty, Section, List, Row, menu, objectMenu, cx } from '../../core/ui.mjs';
import { answered, begin, treeOf, wayOf, WAYS } from './ways.mjs';
import { Session } from './session.mjs';
import { Free } from './free.mjs';
import { Related } from './radar.mjs';

function Home() {
  const pane = usePane(), [topic, setTopic] = useState(''), [err, setErr] = useState(false), all = store.all('thought', { archived: false }), open = all.filter((t) => t.state !== 'done'), done = all.filter((t) => t.state === 'done').slice(0, 20);
  usePlace({ title: '思考室', ids: all.slice(0, 30).map((t) => t.id) });
  const start = (way) => { if (!topic.trim()) { setErr(true); document.querySelector('.th-topic textarea')?.focus(); return; } pane.go('#/thinking/' + begin(topic, way).id); };
  return html`<${Page} title="思考室" class="th">
    <div class=${cx('th-topic', err && 'is-err')}><${Area} value=${topic} onInput=${(v) => { setTopic(v); setErr(false); }} rows=${2} max=${6} auto aria-label="在想什麼事" placeholder="在想什麼事？" />${err && html`<p role="alert">先寫下要想的事，一句話就好。</p>`}</div>
    ${topic.trim().length > 3 && html`<${Related} text=${topic} />`}
    <div class="th-ways" role="group" aria-label="用哪一種問法">${WAYS.map((w) => html`<button type="button" key=${w.id} onClick=${() => start(w.id)}><${Icon} n=${w.icon} /><span><b>${w.name}</b><small>${w.for}</small></span><${Icon} n="chevron-right" /></button>`)}</div>
    ${open.length > 0 && html`<${Section} title="想到一半"><${List}>${open.map((t) => html`<${Row} key=${t.id} icon=${wayOf(t.way).icon} title=${titleOf(t)} sub=${`${wayOf(t.way).name}・${t.way === 'free' ? `${treeOf(t.tree).length} 個點子` : `答了 ${answered(t).length}／${t.steps.length} 題`}・${fmtAgo(t.updatedAt)}`} onClick=${() => pane.go('#/thinking/' + t.id)} end=${html`<${IconBtn} n="ellipsis" size="s" label="更多" onClick=${(e) => menu(e.currentTarget, objectMenu(t, { hide: ['open', 'dup', 'copy', 'tags'] }))} />`} />`)}</${List}></${Section}>`}
    ${done.length > 0 && html`<${Section} title="想過的"><${List}>${done.map((t) => html`<${Row} key=${t.id} icon=${wayOf(t.way).icon} title=${titleOf(t)} sub=${t.gist || wayOf(t.way).name} onClick=${() => pane.go(t.noteId && store.peek(t.noteId) && !store.peek(t.noteId).deletedAt ? '#/notes/' + t.noteId : '#/thinking/' + t.id)} />`)}</${List}></${Section}>`}</${Page}>`;
}
function One({ id }) {
  const t = store.get(id);
  if (!t || t.deletedAt) return html`<${Page} title="思考室" back><${Empty} icon="lightbulb" title="這一次的思考不在了" text="可能已經移到垃圾桶。" action=${html`<a class="cz-btn is-soft" href="#/thinking"><span>回思考室</span></a>`} /></${Page}>`;
  return t.way === 'free' ? html`<${Free} t=${t} />` : html`<${Session} t=${t} />`;
}
export default function Thinking({ path }) { return path[0] ? html`<${One} key=${path[0]} id=${path[0]} />` : html`<${Home} />`; }
