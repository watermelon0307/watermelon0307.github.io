// 聽得懂的說法。只有很確定才自己接，模糊的留給芝芝判斷。
const FROM = [['notion', /notion/i], ['obsidian', /obsidian/i], ['logseq', /logseq/i], ['mubu', /幕布|opml/i], ['flomo', /flomo|浮墨/i], ['memos', /memos/i], ['keep', /google ?keep|\bkeep\b/i], ['ics', /行事曆|日曆|\.?ics/i], ['csv', /csv|試算表/i], ['warmth', /餘溫/], ['markdown', /markdown|\.md/i], ['chizu', /備份檔/]];
const TO = [['markdown', /markdown|筆記|obsidian/i], ['ics', /行事曆|日曆|日程|ics/i], ['csv', /csv|表格|試算表|excel/i]];
const RULES = {
  backup_now: (t) => (/^(?:請|幫我|現在|馬上|立刻|順便)*(?:把)?(?:全部|所有|資料|內容|東西)?(?:的)?(?:全部|都)?(?:備份)(?:一下|起來|一次|吧|資料|全部)*[。!！]?$/.test(t) ? {} : null),
  sync_now: (t) => (/^(?:請|幫我|現在|馬上|立刻)*(?:跟|和)?(?:別台|其他裝置|手機|平板|電腦|裝置)?(?:同步)(?:一下|一次|吧|裝置|資料)*[。!！]?$/.test(t) ? {} : null),
  sync_obsidian: (t) => (/(?:筆記).{0,6}(?:同步|寫|存|放|送)(?:到|進|去)?.{0,4}obsidian|obsidian.{0,4}同步/i.test(t) ? {} : null),
  list_backups: (t) => (/^(?:列出|看看|查看|顯示|有哪些|有什麼|我有哪些)(?:我的|所有|全部)?(?:的)?備份$|^.{0,5}備份.{0,3}(?:有哪些|列表|清單|紀錄|記錄)$|^(?:上次|最近).{0,4}(?:什麼時候)?.{0,2}備份.{0,6}$/.test(t) ? {} : null),
  restore_backup: (t) => { const m = /^(?:請|幫我)?(?:從備份|用備份)(?:裡)?(?:還原|救回|找回|放回)(?:來)?(.*)$/.exec(t) || /^(?:請|幫我)?(?:還原|回復)(?:最近的?|上次的?|昨天的?)?備份$/.exec(t); const find = m?.[1]?.replace(/^[「『"]|[」』"]$|[。!！]$/g, '').trim(); return m ? (find ? { find } : {}) : null; },
  import_data: (t) => { if (!/匯入|搬進|搬過來|搬家|導入/.test(t) || t.length > 40) return null; const from = FROM.find(([, re]) => re.test(t))?.[0]; return from ? { from } : /^(?:我要|我想|幫我|請)?(?:匯入|搬家|導入)(?:資料|東西|別的 ?app(?:的)?(?:資料)?)?$/i.test(t) ? {} : null; },
  // 只說日程、行事曆的交給日程自己的匯出：那邊會問給誰用，給別人看的會遮掉「只有我」的；這裡的是整份備份，什麼都寫
  export_data: (t) => { if (!/匯出|導出|帶走/.test(t) || t.length > 30 || /流程|外觀|主題|畫布|這則|這篇|圖片|pdf/i.test(t)) return null; const f = TO.find(([, re]) => re.test(t))?.[0]; if (f === 'ics' && !/備份|資料|帶走/.test(t)) return null; return f ? { format: f } : /(?:全部|所有|整個|資料|備份)/.test(t) ? { format: 'all' } : null; }
};
export const matchTool = (name) => (text) => { const args = RULES[name](String(text || '').trim()); return args ? { args, score: 0.92 } : null; };
