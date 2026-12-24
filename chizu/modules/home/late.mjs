// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { B, L, N, P, S, T, kit } from './life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs')), ours = kit(() => import('./family-tools.mjs'), () => import('./say.mjs')).run;

export const tools = [
  T('add_chore', '加家事', 'create', 'house', '加一件固定要做的家事。title 可以直接寫「每兩週洗廁所」「每週一四倒垃圾」，會自己讀出多久一次。who 給兩個以上的名字就會輪流。', P({ title: S('做什麼'), every_days: N('幾天一次'), who: L('誰做', { type: 'string' }) }, ['title']), { keywords: '打掃 輪流 每週', match: say('add'), brief: (a) => a.title, run: run('addChore') }),
  T('chore_done', '家事做好了', 'update', 'check', '記下一件家事做好了，下次的日子重新算，並輪到下一個人。', P({ name: S('哪一件'), who: S('誰做的，不填就是輪到的人') }, ['name']), { tick: true, keywords: '倒垃圾了 洗好了 拖完地', match: say('done'), brief: (a) => a.name, preview: run('seeChore'), run: run('choreDone') }),
  T('chores_today', '今天的家事', 'read', 'list-checks', '今天有哪些家事可以做、輪到誰。給 name 就只查那一件。', P({ name: S('只查這一件') }), { keywords: '輪到誰 家務', match: say('today'), run: run('choresToday') }),
  T('home_info', '問家裡的事', 'read', 'info', '查家裡記的電話、垃圾車時間、設備型號與維修電話。Wi-Fi 只會說名稱並打開卡片，不會說出密碼。', P({ what: S('要問什麼，例如 管理室電話') }), { keywords: 'Wi-Fi 電話 垃圾車 管理室', match: say('ask'), run: run('homeInfo') }),
  T('part_changed', '濾網耗材換好了', 'update', 'fan', '記下設備的濾網、濾心等耗材已經洗好或換好。', P({ gear: S('哪一台設備'), item: S('哪一樣，例如 濾網') }, ['gear']), { keywords: '洗濾網 換濾心', match: say('part'), brief: (a) => a.gear, preview: run('seePart'), run: run('partDone') }),
  T('log_repair', '記維修', 'create', 'wrench', '記一筆設備的維修紀錄，沒有這台設備會自動加。', P({ gear: S('哪一台'), what: S('修了什麼'), cost: N('花了多少'), date: S('哪天 YYYY-MM-DD'), service: S('誰修的') }, ['gear', 'what']), { keywords: '壞了 修理 師傅', match: say('repair'), brief: (a) => a.gear, run: run('logRepair') }),
  T('family_week', '我們家這七天', 'read', 'house', '看家裡這七天的安排：家庭行事曆的日程、家人的生日、輪到誰做家事、要買的東西。', P({}), { keywords: '家庭 家人 全家 這週 安排', match: say('week'), run: ours('week') }),
  T('add_family_event', '加家裡的日程', 'create', 'calendar-plus', '把一件事加進「家庭」行事曆，家人看得到內容。text 寫一句話，例如「週六中午 12 點全家聚餐」。沒說清楚哪天、幾點時不要自己決定，先問。', P({ text: S('什麼時候、什麼事'), title: S('text 沒說是什麼事時的名稱'), date: S('text 沒說哪天時用哪一天，YYYY-MM-DD'), start: S('text 沒說幾點時用幾點，HH:mm'), allDay: B('是不是整天') }, ['text']), { keywords: '家庭行事曆 聚餐 回診', match: say('ourEvent'), brief: (a) => a.text, run: ours('addFamilyEvent') }),
  T('share_family_week', '把這七天傳給家人', 'read', 'share-2', '打開「給家人看」：傳文字和連結、QR、.ics，或連全家共用的行事曆。只打開畫面，使用者按了才會傳出去。', P({}), { keywords: '分享 家人 傳給', match: say('share'), run: ours('share') })
];
