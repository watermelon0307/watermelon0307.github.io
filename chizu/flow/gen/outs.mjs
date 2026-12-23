// 「結果放哪」→ 節點：存成筆記、加到某一則、建立待辦、寄信、傳到服務、備份、通知。
import { nodeType } from '../registry.mjs';
import { contentOf } from './bench.mjs';
import { sendSpec, SERVICE_NAME, connectionId, partOf, sourceSpec } from './steps.mjs';
import { fold } from './words.mjs';

const DAY = '{{current_date | date:"M月D日"}}';
const BACK = { notes: ['notes'], files: ['files'], prompts: ['notes', 'other'] };                    // 沒寫就是全部
const byName = (list, name) => { const f = fold(name || ''); return (f && ((list || []).find((x) => fold(x.title || '') === f) || (list || []).find((x) => fold(x.title || '').includes(f)))) || null; };
// 觸發器帶來的東西用它自己的名字當標題；定時跑的用「做什麼 日期」
export function titleFor(b) {
  const s = b.root.subject, name = b.title || (b.parts.length > 1 ? `${b.root.often || ''}整理` : b.parts[0]?.label) || '整理結果';
  return s?.title && !['flow', 'record'].includes(s.kind) ? (['file', 'note', 'event'].includes(s.kind) ? `${s.title} ${b.title || '整理'}` : s.title) : `${name} ${DAY}`;
}
// 通知裡放一句看得懂的摘要：有數字的列數字，沒有就說做好了
function briefOf(b) { if (b.brief) return b.brief; const list = b.parts.map((p) => p.brief).filter(Boolean).slice(0, 3); return list.length ? list.join('、') : b.root.subject?.title || '點開看內容'; }

// 「提醒我喝水」→「記得喝水」；本來就是一句話的照原樣
const remember = (say) => (/^(?:記得|要|該|別|不要|可以|今天|明天)/.test(say) || say.length > 12 ? say : `記得${say}`);

const OUT = {
  note(b, o) {
    const folder = byName(b.ctx.folders, o.folder); if (o.folder && !folder) b.note(`找不到「${o.folder}」這個資料夾，先放在最外層；啟用前可以在「存成筆記」那一步選。`);
    const id = b.then('note.create', { id: 'note', name: '存成筆記', params: { title: titleFor(b), content: contentOf(b), ...(folder && { folderId: folder.id }), ...(b.tags && { tags: b.tags }) } }); if (id) b.made = id; return id;
  },
  append(b, o) {
    const s = b.root.subject, same = /原本|同一則|這則|那則|筆記(?:的)?(?:最?後面|下面|裡面?)/.test(o.which || ''), hit = byName(b.ctx.notes, o.name);
    const noteId = hit?.id || (same && s?.kind === 'note' ? s.id : ''), content = s && !b.sections.length && !b.parts.length ? `- ${s.title}` : contentOf(b);
    if (noteId) return b.then('note.append', { id: 'append', name: o.name ? `加到「${o.name}」` : '加到筆記後面', params: { noteId, content } });
    // 還沒有那一則：每次新增一則同名的（同一天只留一則），並告訴使用者可以改成選一則
    const name = o.name || (/日記/.test(o.which || '') ? '日記' : '每日筆記'); b.note(`還沒有「${name}」這則筆記，先設成新增一則同名的；想一直加在同一則，把這一步換成「加到筆記」並選好是哪一則。`);
    const id = b.then('note.create', { id: 'note', name: `寫進「${name}」`, params: { title: o.name ? name : `${name} ${DAY}`, content } }); if (id) b.made = id; return id;
  },
  task(b, o) {
    if (b.did?.includes('待辦')) return null; const s = b.root.subject;
    return b.then('task.create', { id: 'newtask', name: '建立待辦', params: { title: o.title || `${b.label ? `［${b.label}］` : ''}${s?.title || b.title || '看一下整理結果'}`, ...(s?.link ? { note: s.link } : b.sections.length || b.parts.length ? { note: contentOf(b) } : {}) } });
  },
  event(b) {
    const id = b.then('ai.extract', { id: 'plans', name: '找出時間和地點', params: { input: contentOf(b), what: 'events' } }); if (!id) return null;
    const loop = b.then('logic.foreach', { id: 'each', name: '每個行程', params: { list: `{{${id}.items}}`, max: 10 } });
    b.add('event.create', { id: 'newevent', name: '加到行事曆', params: { title: '{{item.title}}', start: '{{item.startAt | default:item.start}}', end: '{{item.endAt | default:item.end}}' }, after: [], parent: loop }); return loop;
  },
  record(b, o) {
    const hit = byName(b.ctx.collections, o.name); if (!hit) b.ask({ id: 'collection', text: o.name ? `找不到「${o.name}」資料庫，要寫進哪一個？` : '要寫進哪一個資料庫？', options: (b.ctx.collections || []).slice(0, 5).map((c) => ({ label: c.title, value: c.id })) });
    const id = hit?.id || b.root.answers.collection || ''; return b.then('record.save', { id: 'record', name: hit ? `寫進「${hit.title}」` : '寫進資料庫', params: { collectionId: id, values: { 標題: b.root.subject?.title || titleFor(b), ...(b.sections.length && { 內容: contentOf(b) }) } } });
  },
  file(b, o) {
    const f = (o.format || '').toLowerCase(), ext = b.ext || (f === 'csv' ? 'csv' : f === 'json' ? 'json' : /txt|純文字/.test(f) ? 'txt' : 'md'), list = b.parts[0]?.list; let content = contentOf(b);
    if (['csv', 'json'].includes(ext) && list) { const id = b.then('data.transform', { id: 'table', name: ext === 'csv' ? '排成表格' : '排成 JSON', params: { list, as: ext } }); content = `{{${id}.text}}`; }
    b.filed = true; return b.then('file.write', { id: 'export', name: ext === 'srt' ? '存成字幕檔' : '存成檔案', params: { name: `${titleFor(b)}.${ext}`, content } });
  },
  inbox: (b) => b.then('inbox.add', { id: 'inbox', name: '放進收件箱', params: { text: contentOf(b) } }),
  snapshot: (b) => b.then('snapshot.create', { id: 'snapshot', name: '存一份快照', params: { label: `自動快照 ${DAY}` } }),
  mail(b, o) {
    const mine = /^我(?:自己)?$/.test(o.who || ''), me = b.ctx.connections?.find((c) => c.mail), to = o.to || b.root.answers.mail || (mine ? me?.account || '' : '');
    if (!to) b.ask({ id: 'mail', text: mine || !o.who ? '要寄到哪個信箱？' : `「${o.who}」的信箱是？`, input: 'email', options: me?.account ? [{ label: `寄給自己（${me.account}）`, value: me.account, best: mine }] : [] });
    return b.then('mail.send', { id: 'mail', name: o.who && !mine ? `寄給${o.who}` : '寄出去', params: { connection: me?.id || '', to, subject: titleFor(b), body: contentOf(b) } });
  },
  service(b, o) {
    const spec = sendSpec(o.service, contentOf(b), titleFor(b), b.ctx);
    if (!spec || !nodeType(spec.type)) { b.note(`芝芝還不能直接傳到 ${SERVICE_NAME[o.service] || o.service}，先改成通知你。`); return OUT.notify(b, {}); }
    return b.then(spec.type, spec);
  },
  backup(b, o) {
    const service = { nas: 'webdav', 'google-drive': 'gdrive' }[o.target] || o.target, local = ['folder', 'device'].includes(service), id = local ? service : connectionId(b.ctx, service) || b.root.answers.backup || '';
    if (!o.target && !id) { const list = (b.ctx.connections || []).filter((c) => c.files).slice(0, 3).map((c) => ({ label: c.name, value: c.id })); b.ask({ id: 'backup', text: '要備份到哪裡？', options: [...list, { label: '這台電腦的資料夾', value: 'folder' }, { label: '下載到這台裝置', value: 'device', best: !list.length }].map((x, i) => (list.length && !i ? { ...x, best: true } : x)) }); }
    else if (!id) b.note(`還沒連上 ${SERVICE_NAME[service] || service.toUpperCase()}${o.target === 'nas' ? '（NAS 走 WebDAV）' : ''}，到「應用連接」連好之後，在「備份」那一步選它。`);
    const what = { files: '附件', notes: '筆記', prompts: '提示詞' }[o.what] || '全部資料';
    const run = b.then('backup.run', { id: 'backup', name: `備份${what}`, params: { target: id, ...(BACK[o.what] && { what: BACK[o.what] }), incremental: !o.full } }); if (run) b.brief = `{{${run}.text}}`; b.title ||= `${what}備份`; return run;
  },
  notify(b, o) {
    const s = b.root.subject, say = o.say, made = b.made && !say, reading = o.voice && !say, site = b.parts.find((p) => p.of === 'web'), first = b.parts[0];
    const content = contentOf(b), counted = made || b.filed || b.brief, name = b.title || b.did?.join('、') || '';
    const title = say ? remember(say) : b.alert && site ? `${b.alert} 有狀況` : counted || b.did ? `${name || '整理'}好了` : b.parts.length === 1 && !b.sections.length ? first.label : s && !b.sections.length ? s.title : name || '芝芝整理好了';
    const body = say ? s?.title || (first ? first.text : '') : s && title === s.title && !b.sections.length ? s.brief ?? s.text : b.alert && site ? '回應：{{web.status | default:"連不上"}}'.replace('web', site.id) : reading ? content : counted || b.did ? briefOf(b) : content;
    const open = made ? `#/notes/{{${b.made}.noteId}}` : b.filed ? '#/files' : { note: '#/notes/{{trigger.noteId}}', task: '#/tasks', event: '#/calendar' }[s?.kind];
    return b.then('notification.send', { id: 'notify', name: o.voice ? '唸給我聽' : say ? `提醒我${say.slice(0, 12)}` : '通知我', params: { title, body, channel: o.voice ? 'voice' : o.system ? 'system' : 'app', ...(open && { open }) } });
  }
};
// 先存好再通知，通知才點得進去；寄出去的放在存好之後
const ORDER = ['note', 'append', 'record', 'task', 'event', 'file', 'inbox', 'snapshot', 'backup', 'service', 'mail', 'notify'];
const CALM = new Set(['notify']);
export function deliver(b, outs) {
  const list = outs.filter((o) => OUT[o.kind]).sort((a, c) => ORDER.indexOf(a.kind) - ORDER.indexOf(c.kind)), done = [];
  for (const { from, ...step } of b.extra) { const id = b.add(step.type, { ...step, after: [from] }); if (id) { done.push(id); b.ends = b.ends.map((x) => (x === from ? id : x)); } }
  b.extra = []; b.settle();
  for (const o of list) { const id = OUT[o.kind](b, o); if (id) done.push(id); }
  return done;
}
/** 只有通知和讀取的流程，不必每次都先問過 */
export const isCalm = (outs, b) => !b.did && outs.every((o) => CALM.has(o.kind));
/** 加一份資料進來；已經有同一份就直接用 */
export function addSource(b, s, { after = [] } = {}) {
  const spec = sourceSpec(s, b.ctx); if (!spec) return null;
  const same = b.root.nodes.find((n) => n.type === spec.type && JSON.stringify(n.params.range ?? n.params.scope ?? n.params.url ?? '') === JSON.stringify(spec.params.range ?? spec.params.scope ?? spec.params.url ?? ''));
  if (same) { if (spec.type === 'weather.forecast') same.params.days = Math.max(same.params.days || 1, spec.params.days || 1); return { ...partOf(spec, same.id), of: s.kind, id: same.id }; }
  const id = b.add(spec.type, { ...spec, after }); return id ? { ...partOf(spec, id), of: s.kind, id, url: s.url } : null;
}
