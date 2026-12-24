// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { B, L, N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs')), D = 'YYYY-MM-DD', which = S('哪一趟，不填就是最近的');

export const tools = [
  T('plan_trip', '開一趟旅行', 'create', 'luggage', '開一本新的旅行：去哪裡、哪天到哪天。會同步到日程，並照天數、天氣、目的起草行李清單。日期不確定就不要填。', P({ place: S('去哪裡，好幾個地方用、隔開'), title: S('名稱，不填就用地名'), start: S(`哪天出發 ${D}`), end: S(`哪天回來 ${D}`), days: N('去幾天，沒有 end 時用'), budget: N('預算（台幣）'), purpose: L('去做什麼', { type: 'string', enum: ['城市走走', '海邊玩水', '爬山', '露營', '泡湯', '滑雪', '出差', '看表演', '帶小孩', '帶毛孩'] }) }, ['place']), { keywords: '去玩 自由行 規劃行程', match: say('plan'), brief: (a) => [a.place, a.start?.slice(5).replace('-', '/')].filter(Boolean).join('・'), run: run('planTrip') }),
  T('packing_list', '行李清單', 'create', 'backpack', '看某一趟的行李還有什麼沒裝，也可以加東西（add）。還沒有清單會照天數、天氣、目的自動起草。', P({ trip: which, add: L('要加的東西', { type: 'string' }), redraft: B('照最新天氣再起草一次') }), { keywords: '打包 要帶什麼', match: say('pack'), brief: (a) => a.add?.join('、') || a.trip || '看行李', run: run('packingList') }),
  T('pack_item', '行李裝好了', 'update', 'check', '把行李清單上的東西勾起來，表示已經裝進去了。', P({ trip: which, done: L('裝好的東西', { type: 'string' }) }, ['done']), { keywords: '裝進行李 收好了', match: say('packed'), brief: (a) => [].concat(a.done || []).join('、'), preview: run('seePack'), run: run('packItem') }),
  T('add_trip_stop', '加旅行的地點', 'create', 'map-pin', '把想去的景點、店家加進某一趟。有日期就排進那天，有時間也會出現在日程。', P({ trip: which, title: S('去哪裡'), date: S(`哪天 ${D}`), time: S('幾點 HH:mm'), note: S('備註') }, ['title']), { keywords: '景點 想去', match: say('stop'), brief: (a) => a.title, run: run('addStop') }),
  T('add_ticket', '加票券', 'create', 'ticket', '把機票、火車票、住宿、門票加進旅行。text 可以放整封訂位信，會自己讀出航班、時間、代號。', P({ trip: which, text: S('整封訂位信或簡訊'), type: S('種類', { enum: ['flight', 'train', 'stay', 'show', 'bus', 'ship', 'car'] }), title: S('名稱，例如 長榮 BR178'), from: S('從'), to: S('到'), date: S(`哪天 ${D}`), at: S('幾點 HH:mm'), toDate: S(`到達或退房 ${D}`), toAt: S('到達或退房時間 HH:mm'), code: S('訂位代號'), seat: S('座位') }), { keywords: '機票 高鐵 飯店 訂房', match: say('booking'), inbox: inbox('booking', '放進旅行', 'ticket'), brief: (a) => a.title || '訂位信', run: run('addTicket') }),
  T('trip_info', '看旅行', 'read', 'map', '某一趟還有幾天、某天去哪裡、還有什麼沒弄好。', P({ trip: which, date: S(`只看哪天 ${D}`) }), { keywords: '行程 倒數', match: say('info'), run: run('tripInfo') }),
  T('trip_spend', '旅行花了多少', 'read', 'wallet', '某一趟一共花了多少、花在哪、預算還剩多少。', P({ trip: which }), { keywords: '花費 預算', match: say('spent'), run: run('tripSpend') })
];
