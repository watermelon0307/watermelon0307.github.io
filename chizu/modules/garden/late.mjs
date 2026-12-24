// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));

export const tools = [
  T('add_plant', '加一盆植物', 'create', 'sprout', '把一盆植物加進花園。species 寫種類（例如 龜背芋），會自動算出多久澆一次水。', P({ name: S('叫它什麼'), species: S('種類'), place: S('放在哪裡'), since: S('哪天來的 YYYY-MM-DD') }, ['name']), { keywords: '新植物 盆栽 買了一盆', match: say('add'), inbox: inbox('add', '加進花園', 'sprout'), brief: (a) => a.name, run: run('addPlant') }),
  T('water_plant', '澆水', 'update', 'droplet', '記下植物澆過水了，下次澆水的日子會重新算。不給 name 就是今天要澆的全部澆好了。', P({ name: S('哪一盆，不填就是今天要澆的全部'), date: S('哪天澆的 YYYY-MM-DD，不填是今天') }), { tick: (a) => !!a.name, keywords: '澆花 澆好了 喝水', match: say('water'), brief: (a) => a.name || '今天要澆的', preview: run('seeWater'), run: run('water') }),
  T('plants_today', '今天要澆誰', 'read', 'sprout', '今天有哪些植物要澆水；給 name 就只查那一盆下次什麼時候澆。', P({ name: S('只查這一盆') }), { keywords: '澆水 哪些植物', match: say('todayPlants'), run: run('todayPlants') }),
  T('plant_log', '記植物的照顧', 'create', 'clipboard-list', '記一筆施肥、換盆、修剪、不對勁或隨手記。', P({ name: S('哪一盆'), kind: S('做了什麼', { enum: ['feed', 'repot', 'prune', 'sick', 'note'], description: 'feed 施肥、repot 換盆、prune 修剪、sick 不對勁、note 隨手記' }), note: S('備註'), date: S('哪天 YYYY-MM-DD') }, ['name', 'kind']), { keywords: '施肥 換盆 修剪 長蟲 黃葉', match: say('log'), brief: (a) => a.name, run: run('log') })
];
