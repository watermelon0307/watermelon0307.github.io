// 筆記與知識：11～20，另有官方的「知識花園」
import { template, n, daily, weekly, iff, write, part, parts, save, tell, openNote, V, DAY } from './kit.mjs';

const NOTE = '{{trigger.title}}\n\n{{trigger.text}}';
const kinds = (def) => ({ id: 'kinds', label: '分成哪幾類', type: 'tags', default: def, required: true });

export const NOTES = [
  template({
    id: 'knowledge-garden', title: '知識花園', sub: '自動整理筆記', desc: '寫完一則筆記，自動想標籤、找出相關的筆記並連起來。動手前先給你看。', group: 'notes', icon: 'sprout', official: true,
    vars: [V.number('tags', '最多幾個標籤', 3, { max: 8 }), V.number('links', '最多連幾則', 5, { max: 20 })],
    steps: (v) => ({ mode: 'approval', trigger: { type: 'note.created' }, nodes: [
      n('words', 'ai.extract', '想幾個標籤', { input: NOTE, what: 'keywords' }), n('related', 'notes.similar', '找相關的筆記', { noteId: '{{trigger.noteId}}', limit: Number(v.links) }),
      n('tag', 'note.tag', '加上標籤', { noteId: '{{trigger.noteId}}', tags: `{{words.items | limit:${Number(v.tags)}}}` }, 'words'), n('check', 'logic.if', '如果有相關的', iff('{{related.count}}', 'gt', 0), 'related'),
      n('links', 'note.append', '把關聯寫進筆記', { noteId: '{{trigger.noteId}}', content: '## 相關筆記\n{{related.text}}' }, 'check:true')
    ] })
  }),
  template({
    id: 'smart-tags', no: 11, title: '智能標籤', sub: '推薦新筆記標籤', desc: '新筆記寫好後，從內容挑幾個標籤，你同意才加上去。', group: 'notes', icon: 'tags',
    vars: [V.number('tags', '最多幾個標籤', 3, { max: 8 })],
    steps: (v) => ({ mode: 'approval', trigger: { type: 'note.created' }, nodes: [n('words', 'ai.extract', '從內容想標籤', { input: NOTE, what: 'keywords' }), n('tag', 'note.tag', '加上標籤', { noteId: '{{trigger.noteId}}', tags: `{{words.items | limit:${Number(v.tags)}}}` }, 'words')] })
  }),
  template({
    id: 'sort-ideas', no: 12, title: '筆記分類', sub: '整理靈感收件箱', desc: '每天把新的靈感筆記分好類，加上分類標籤，之後比較好找。', group: 'notes', icon: 'layers',
    vars: [V.tag('靈感'), kinds(['作品', '學習', '生活', '工作', '其他']), V.time('21:00')],
    steps: (v) => ({ mode: 'approval', trigger: daily(v.time), nodes: [
      n('ideas', 'notes.search', '讀取新的靈感', { tags: [v.tag], days: 1, limit: 30 }), n('check', 'logic.if', '如果有新的', iff('{{ideas.count}}', 'gt', 0), 'ideas'), n('each', 'logic.foreach', '每一則', { list: '{{ideas.notes}}', max: 30 }, 'check:true'),
      n('kind', 'ai.classify', '看看是哪一類', { input: '{{item.title}}\n\n{{item.text}}', options: v.kinds }, [], { parent: 'each' }), n('tag', 'note.tag', '加上分類標籤', { noteId: '{{item.id}}', tags: '{{kind.label}}' }, 'kind', { parent: 'each' }),
      n('notify', 'notification.send', '通知我', tell('靈感分好類了', '整理了 {{ideas.count}} 則', '#/notes'), 'each')
    ] })
  }),
  template({
    id: 'related-notes', no: 13, title: '知識關聯', sub: '尋找相關筆記', desc: '新筆記寫好後，找出內容相近的舊筆記，把連結加在最後面。', group: 'notes', icon: 'link',
    vars: [V.number('links', '最多幾則', 5, { max: 20 })],
    steps: (v) => ({ mode: 'approval', trigger: { type: 'note.created' }, nodes: [
      n('related', 'notes.similar', '找相關的筆記', { noteId: '{{trigger.noteId}}', limit: Number(v.links) }), n('check', 'logic.if', '如果有找到', iff('{{related.count}}', 'gt', 0), 'related'), n('links', 'note.append', '把連結加在最後面', { noteId: '{{trigger.noteId}}', content: '## 相關筆記\n{{related.text}}' }, 'check:true')
    ] })
  }),
  template({
    id: 'concept-cards', no: 14, title: '知識卡片', sub: '提取重要概念', desc: '學習筆記寫好後，挑出重要的名詞與解釋，做成可以複習的卡片。', group: 'notes', icon: 'graduation-cap',
    vars: [V.tag('學習')],
    steps: (v) => ({ trigger: { type: 'note.created', tags: [v.tag] }, nodes: [
      n('facts', 'ai.extract', '挑出重要概念', { input: NOTE, what: 'facts' }), n('check', 'logic.if', '如果有概念', iff('{{facts.count}}', 'gt', 0), 'facts'), n('cards', 'cards.create', '做成卡片', { list: '{{facts.items}}', noteId: '{{trigger.noteId}}' }, 'check:true'),
      n('notify', 'notification.send', '通知我', tell('做好 {{cards.count}} 張卡片', '來自「{{trigger.title}}」', '#/cards'), 'cards')
    ] })
  }),
  template({
    id: 'web-clip', no: 15, title: '網頁剪藏', sub: '整理文章及來源', desc: '訂閱的網站有新文章時，抓出重點，連同來源存成一則筆記。', about: '需要網站的 RSS 網址。大部分部落格在網址後面加 /feed 就是。有些網站不讓瀏覽器直接讀，第一次執行會告訴你怎麼處理。', group: 'notes', icon: 'rss',
    vars: [{ id: 'url', label: 'RSS 網址', type: 'text', required: true, placeholder: 'https://…/feed' }, V.folder()],
    steps: (v) => ({ trigger: { type: 'rss', url: v.url }, nodes: [
      n('summary', 'ai.summarize', '抓出重點', { input: '{{trigger.title}}\n\n{{trigger.text}}', length: 'points' }), n('note', 'note.create', '存成筆記', save('{{trigger.title}}', '{{summary.text}}\n\n來源：[{{trigger.title}}]({{trigger.link}})', v, { tags: ['剪藏'] }), 'summary')
    ] })
  }),
  template({
    id: 'reading-notes', no: 16, title: '讀書摘要', sub: '生成閱讀筆記', desc: '寫下讀書心得後，整理成重點、想法和可以實際做的事，接在原本的筆記後面。', group: 'notes', icon: 'book-open',
    vars: [V.tag('讀書')],
    steps: (v) => ({ mode: 'approval', trigger: { type: 'note.created', tags: [v.tag] }, nodes: [
      n('notes', 'ai.generate', '整理成閱讀筆記', write('整理成閱讀筆記，分三段：書裡說了什麼（最多五點）、我的想法、接下來可以做的一件事。', NOTE)), n('append', 'note.append', '接在筆記後面', { noteId: '{{trigger.noteId}}', content: '{{notes.text}}' }, 'notes')
    ] })
  }),
  template({
    id: 'knowledge-weekly', no: 17, title: '知識週報', sub: '回顧新增知識', desc: '每週把寫過的筆記串成一份回顧：學到什麼、哪些可以連在一起。', group: 'notes', icon: 'library',
    vars: [V.day(7), V.time('20:00'), V.folder()],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('notes', 'notes.search', '讀取這週的筆記', { days: 7, limit: 50 }), n('check', 'logic.if', '如果這週有寫', iff('{{notes.count}}', 'gt', 0), 'notes'),
      n('report', 'ai.generate', '寫知識週報', write('寫一份知識週報：這週記了哪些主題、最值得記住的三件事、哪些筆記可以連在一起、下週可以往哪裡深入。提到筆記時寫出它的名稱。', '{{notes.text}}'), 'check:true'),
      n('note', 'note.create', '存成筆記', save(`知識週報 ${DAY}`, '{{report.text}}', v, { tags: ['週報'] }), 'report'), n('notify', 'notification.send', '通知我', tell('這週的知識週報好了', '整理了 {{notes.count}} 則筆記', openNote()), 'note')
    ] })
  }),
  template({
    id: 'orphan-notes', no: 18, title: '孤立筆記', sub: '找出缺少關聯的筆記', desc: '每週列出還沒有連到任何地方的筆記，方便你補上關聯。', group: 'notes', icon: 'unlink',
    vars: [V.day(6), V.time('10:00')],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('notes', 'notes.search', '找沒有連結的筆記', { orphan: true, limit: 50, detail: 'title' }), n('check', 'logic.if', '如果有孤立的', iff('{{notes.count}}', 'gt', 0), 'notes'), n('note', 'note.create', '列成清單', save('還沒有關聯的筆記', '{{notes.text}}'), 'check:true'),
      n('notify', 'notification.send', '通知我', tell('{{notes.count}} 則筆記還沒有關聯', '點開看是哪幾則', openNote()), 'note')
    ] })
  }),
  template({
    id: 'notes-backup', no: 19, title: '筆記備份', sub: '備份新增及修改內容', desc: '每天晚上只備份改過的筆記，速度快，也不佔空間。', group: 'notes', icon: 'archive',
    vars: [V.target(), V.time('23:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [n('backup', 'backup.run', '備份改過的筆記', { target: v.target, what: ['notes'], incremental: true })] })
  }),
  template({
    id: 'dedupe-notes', no: 20, title: '資料去重', sub: '提出重複筆記合併建議', desc: '每週找出內容差不多的筆記，建議哪一則留下、哪些可以合併。只提建議，不會動你的筆記。', group: 'notes', icon: 'copy',
    vars: [V.day(6), V.time('11:00')],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('notes', 'notes.search', '讀取全部筆記', { limit: 500, detail: 'short' }), n('same', 'data.dedupe', '找出差不多的', { list: '{{notes.notes}}', by: 'title', like: true }, 'notes'), n('check', 'logic.if', '如果有重複的', iff('{{same.removed}}', 'filled'), 'same'),
      n('advice', 'ai.generate', '寫合併建議', write('這些筆記和別的筆記內容很像。依主題列出可以合併的組合，建議留下哪一則、把哪些段落搬過去。每組最多兩句話。', parts(part('可能重複的', '{{same.removed | list}}'), part('留下來的', '{{same.items | limit:60 | list}}'))), 'check:true'),
      n('note', 'note.create', '存成筆記', save(`筆記合併建議 ${DAY}`, '{{advice.text}}'), 'advice'), n('notify', 'notification.send', '通知我', tell('找到 {{same.removed | count}} 則可能重複的筆記', '點開看合併建議', openNote()), 'note')
    ] })
  })
];
