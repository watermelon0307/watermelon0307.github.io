// 內建範例「動漫收藏館」：一份完整的應用規格，也是寫規格時可以照著看的例子。
import { addDays, today } from '../../core/time.mjs';
import { stampAll } from '../stamp.mjs';

const spec = {
  format: 'chizu-app/1', name: '動漫收藏館', desc: '收藏每一部喜歡的故事', icon: 'clapperboard', color: 'caramel', version: '1.0.0', author: '芝芝',
  theme: { id: 'auto' }, nav: { type: 'bottom', items: [{ page: 'home', label: '收藏', icon: 'library' }, { page: 'watching', label: '接著看', icon: 'circle-play' }, { page: 'stats', label: '統計', icon: 'chart-pie' }] },
  tables: [{
    id: 'works', name: '作品', icon: 'clapperboard', titleName: '名稱', fields: [
      { id: 'type', name: '類型', type: 'select', options: [{ id: 'anime', name: '動畫', color: 'sea' }, { id: 'film', name: '電影', color: 'taro' }, { id: 'series', name: '影集', color: 'cocoa' }, { id: 'manga', name: '漫畫', color: 'strawberry' }], def: '動畫' },
      { id: 'status', name: '狀態', type: 'select', options: [{ id: 'want', name: '想看', color: 'caramel' }, { id: 'watching', name: '觀看中', color: 'sea' }, { id: 'done', name: '已看完', color: 'matcha', done: true }], def: '想看' },
      { id: 'score', name: '評分', type: 'rating', max: 5 },
      { id: 'cover', name: '封面', type: 'image' },
      { id: 'seen', name: '看到第幾集', type: 'number', min: 0, unit: '集' },
      { id: 'total', name: '總集數', type: 'number', min: 0, unit: '集' },
      { id: 'tags', name: '標籤', type: 'tags' },
      { id: 'finished', name: '看完那天', type: 'date' },
      { id: 'note', name: '心得', type: 'longtext' }
    ],
    rows: [
      { title: '原創動畫 A', type: '動畫', status: '已看完', score: 5, seen: 12, total: 12, tags: ['冒險', '友情'], finished: addDays(today(), -9) },
      { title: '幻想物語 B', type: '電影', status: '觀看中', tags: ['奇幻'] },
      { title: '星空故事 C', type: '動畫', status: '想看', total: 24, tags: ['治癒'] }
    ]
  }],
  vars: [{ id: 'q', name: '搜尋字', type: 'text', value: '' }, { id: 'tab', name: '狀態篩選', type: 'text', value: '' }, { id: 'order', name: '排序', type: 'text', value: '最近加入', keep: true }],
  pages: [
    { id: 'home', title: '收藏', icon: 'library', header: 'none', children: [
      { id: 'welcome', type: 'heading', props: { level: 1, text: '我的動漫收藏館', sub: '收藏每一部喜歡的故事。' }, style: { mt: 16 } },
      { id: 'numbers', type: 'stats', name: '三個數字', props: { items: [{ label: '全部收藏', value: '{{works.count}}' }, { label: '已看完', value: '{{works.by.status.已看完}}', tone: 'matcha' }, { label: '想看', value: '{{works.by.status.想看}}', tone: 'caramel' }] }, on: { click: [{ do: 'set', var: 'tab', value: '{{if(event.value == "全部收藏", "", event.value)}}' }] } },
      { id: 'find', type: 'search', bind: 'vars.q', props: { placeholder: '找名稱、標籤或心得' }, show: '{{works.count > 0}}' },
      { id: 'bar', type: 'row', name: '篩選列', props: { justify: 'between', wrap: false, gap: 8 }, show: '{{works.count > 0}}', children: [
        { id: 'tabs', type: 'filter', bind: 'vars.tab', props: { table: 'works', field: 'status', options: [{ id: '已看完', name: '已看完' }, { id: '觀看中', name: '觀看中' }, { id: '想看', name: '想看' }], all: '全部', look: 'chips' }, aria: '看哪一種狀態', style: { grow: true } },
        { id: 'sorter', type: 'sort', bind: 'vars.order', props: { options: ['最近加入', '評分高到低', '名稱'] }, aria: '排序' }
      ] },
      { id: 'wall', type: 'cards', name: '收藏牆', data: { table: 'works', filter: { status: '{{vars.tab}}' }, search: '{{vars.q}}', sort: [{ field: '{{if(vars.order == "評分高到低", "score", if(vars.order == "名稱", "title", "createdAt"))}}', dir: '{{if(vars.order == "名稱", "asc", "desc")}}' }] },
        props: { title: '{{item.title}}', sub: '{{item.type}}', image: '{{item.cover}}', badge: '{{item.status}}', rating: '{{item.score}}', look: 'poster', min: 140, empty: '沒有符合的作品' }, show: '{{works.count > 0}}', motion: { stagger: true },
        on: { click: [{ do: 'go', page: 'work', params: { id: '{{item.id}}' } }] } },
      { id: 'first', type: 'empty', show: '{{works.count == 0}}', props: { title: '收下第一部作品吧', text: '看完的、想看的，都放在這裡。', art: 'cheese', action: '新增作品' }, on: { click: [{ do: 'open', dialog: 'add' }] } },
      { id: 'plus', type: 'float', props: { icon: 'plus', text: '新增作品' }, show: '{{works.count > 0}}', on: { click: [{ do: 'open', dialog: 'add' }] } }
    ] },
    { id: 'watching', title: '接著看', icon: 'circle-play', width: 'narrow', children: [
      { id: 'now', type: 'repeat', name: '正在看的', data: { table: 'works', filter: { status: '觀看中' }, sort: [{ field: 'updatedAt', dir: 'desc' }] }, props: { gap: 24, empty: '現在沒有在看的作品' }, children: [
        { id: 'now_row', type: 'row', props: { gap: 12, wrap: false }, children: [
          { id: 'now_pic', type: 'image', props: { src: '{{item.cover}}', alt: '{{item.title}}', ratio: '3/4' }, show: '{{item.cover.count > 0}}', style: { w: '72' } },
          { id: 'now_text', type: 'stack', props: { gap: 4 }, style: { grow: true }, children: [
            { id: 'now_title', type: 'heading', props: { level: 3, text: '{{item.title}}', sub: '{{if(item.total > 0, "共 " & item.total & " 集", item.type)}}' } },
            { id: 'now_bar', type: 'progress', props: { label: '看到第 {{item.seen + 0}} 集', value: '{{item.seen + 0}}', max: '{{item.total}}', tone: 'sea' }, show: '{{item.total > 0}}' }
          ] }
        ] },
        { id: 'now_do', type: 'row', props: { gap: 8 }, children: [
          { id: 'now_next', type: 'button', props: { text: '多看一集', icon: 'plus' }, on: { click: [
            { do: 'update', table: 'works', id: '{{item.id}}', values: { seen: '{{item.seen + 1}}' }, as: 'now' },
            { do: 'if', if: '{{now.total > 0 and now.seen >= now.total}}', then: [{ do: 'run', action: 'finish', args: { id: '{{now.id}}' } }], else: [{ do: 'notify', text: '「{{now.title}}」看到第 {{now.seen}} 集' }] }
          ] } },
          { id: 'now_done', type: 'button', props: { text: '看完了', icon: 'check' }, on: { click: [{ do: 'run', action: 'finish', args: { id: '{{item.id}}' } }] } }
        ] }
      ] },
      { id: 'next', type: 'section', props: { title: '下一部看什麼', note: '{{works.by.status.想看}} 部想看' }, show: '{{works.by.status.想看 > 0}}', children: [
        { id: 'next_list', type: 'list', data: { table: 'works', filter: { status: '想看' }, limit: 6 }, props: { title: '{{item.title}}', sub: '{{item.type}}', image: '{{item.cover}}' }, on: { click: [{ do: 'go', page: 'work', params: { id: '{{item.id}}' } }] }, children: [
          { id: 'next_go', type: 'button', props: { text: '開始看', size: 's' }, on: { click: [{ do: 'update', table: 'works', id: '{{item.id}}', values: { status: '觀看中' } }, { do: 'notify', text: '開始看「{{item.title}}」' }] } }
        ] }
      ] }
    ] },
    { id: 'stats', title: '收藏統計', icon: 'chart-pie', children: [
      { id: 'st_top', type: 'split', props: { ratio: '1:1', gap: 24 }, children: [
        { id: 'st_donut', type: 'donut', props: { title: '收藏進度', unit: '部' }, data: { table: 'works', group: 'status', calc: 'count' }, on: { click: [{ do: 'set', var: 'tab', value: '{{event.value}}' }, { do: 'go', page: 'home' }] } },
        { id: 'st_kind', type: 'bar', props: { title: '各種類型', unit: '部' }, data: { table: 'works', group: 'type', calc: 'count' } }
      ] },
      { id: 'st_done', type: 'progress', props: { label: '看完的作品', value: '{{works.by.status.已看完}}', max: '{{works.count}}', unit: ' 部', tone: 'matcha' }, show: '{{works.count > 0}}' },
      { id: 'st_best', type: 'section', props: { title: '最喜歡的' }, children: [
        { id: 'st_rank', type: 'ranking', data: { table: 'works', filter: { score: { gte: 1 } } }, props: { title: '{{item.title}}', field: 'score', top: 5, unit: ' 分', empty: '評過分的作品會排在這裡' }, on: { click: [{ do: 'go', page: 'work', params: { id: '{{item.id}}' } }] } }
      ] }
    ] },
    { id: 'work', title: '{{record.title}}', of: 'works', nav: false, width: 'narrow', children: [
      { id: 'w_state', type: 'segment', bind: 'record.status', props: { label: '看到哪裡了' }, on: { change: [{ do: 'if', if: '{{event.value == "已看完"}}', then: [{ do: 'update', table: 'works', id: '{{record.id}}', values: { finished: '{{today}}', seen: '{{record.total}}' } }] }] } },
      { id: 'w_score', type: 'rating', bind: 'record.score', props: { label: '評分', max: 5 } },
      { id: 'w_info', type: 'detail', props: { table: 'works', record: '{{params.id}}', fields: ['title', 'type', 'cover', 'seen', 'total', 'tags', 'finished'], edit: true, title: false } },
      { id: 'w_note', type: 'textarea', bind: 'record.note', props: { label: '心得', placeholder: '看完想說的話', rows: 4 } },
      { id: 'w_del', type: 'button', props: { text: '刪除這部作品', icon: 'trash-2', kind: 'danger' }, style: { align: 'start', mt: 8 }, on: { click: [{ do: 'delete', table: 'works', id: '{{params.id}}', confirm: '要刪除「{{record.title}}」嗎？', as: 'gone' }, { do: 'back' }, { do: 'notify', text: '已刪除「{{gone.title}}」' }] } }
    ] }
  ],
  dialogs: [{ id: 'add', title: '新增作品', size: 'm', children: [{ id: 'add_form', type: 'form', props: { table: 'works', fields: ['title', 'type', 'status', 'cover'], submit: '加入收藏' }, on: { done: [{ do: 'close' }, { do: 'notify', text: '已加入「{{event.item.title}}」' }] } }] }],
  actions: [{ id: 'finish', name: '標成看完', args: ['id'], steps: [
    { do: 'update', table: 'works', id: '{{args.id}}', values: { status: '已看完', finished: '{{today}}' }, as: 'work' }, { do: 'update', table: 'works', id: '{{args.id}}', if: '{{work.total > 0}}', values: { seen: '{{work.total}}' } }, { do: 'sound', name: 'done' }, { do: 'notify', text: '「{{work.title}}」看完了' }
  ] }],
  automations: [{ id: 'weekly', name: '每週收藏整理', desc: '星期日晚上告訴你這週看了什麼', flow: {
    trigger: { type: 'repeat', every: 'week', days: [7], time: '20:30' },
    nodes: [
      { id: 'look', type: 'data.query', name: '看收藏', params: { collectionId: 'table:works', limit: 200 }, dependsOn: [] },
      { id: 'tell', type: 'notification.send', name: '告訴我', params: { title: '動漫收藏館', body: '目前收藏 {{look.count}} 部作品，打開看看下一部要看什麼。', channel: 'app' }, dependsOn: ['look'] }
    ]
  } }],
  assistant: { name: '館員', greeting: '想找哪一部？也可以叫我幫你加作品。', prompt: '你是這個動漫收藏館的館員，幫使用者找作品、推薦下一部要看的，語氣輕鬆簡短。只能從收藏裡推薦。', can: { read: true, create: true, update: true, delete: true, external: false }, suggest: ['下一部看哪個好？', '我最喜歡哪一類？'] }
};
export default stampAll(spec);
