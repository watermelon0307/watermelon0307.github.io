// 指令、快捷盤和操作提示共用一份目錄。權限仍由接收端逐次判斷。
export const groups = {
  日常: '菜單 幫助 我的 簽到 背包 成就 設定 狀態 綁定餘溫 解除綁定 通知設定 功能搜索 訊息同步 轉交',
  角色: '聊天 角色列表 召喚 切換 角色資料 角色日程 角色心情 角色日記 角色茶話會 角色問答 角色語音 角色世界書 結束聊天',
  記憶: '記憶列表 記住 記憶搜索 今日回憶 記憶海圖 記憶管理 人格設定 回覆模式 回覆長度 模型切換 世界書載入 新會話',
  社交: '今日運勢 今日人設 今日身份 今日搭子 摸摸 戳戳 送花 送禮 誇誇 群友印象 群聊日報 群聊金句 趣味稱號 生成表情包 接龍 投票 隨機選擇',
  遊戲: '遊戲大廳 創建房間 加入房間 準備 開始遊戲 退出遊戲 猜動漫 猜角色 禁語派對 劇本殺 TRPG 排行榜 作答 行動',
  創作: '創作 畫圖 頭像 表情包 GIF 寫故事 寫文案 角色設計 世界觀 劇本生成 語音 音效 翻譯 潤色 提示詞優化',
  學習: '學習 答題 錯題本 學習報告',
  工具: 'MCP 工具列表 工具搜索 工作流 執行工作流 任務列表 任務進度 停止任務 搜索 文件搜索 文件摘要 郵件摘要 日曆 提醒 定時任務 開發任務 構建狀態 工具權限 操作日誌',
  群組: '群規 群公告 群活動 活動報名 管理面板 功能開關 黑名單 白名單 關鍵詞設定 冷卻設定 安靜模式 群聊記憶開關 數據清除 故障報告 版本更新'
};
export const shortcuts = '菜單 聊天 角色 簽到 我的 背包 翻譯 語音 搜索 記憶 世界書 MCP 工作流 任務 提醒 設定 幫助 學習 遊戲大廳 創作 今日運勢 群活動 排行榜 管理面板'.split(' ');
const alias = {help:'幫助',menu:'菜單',菜单:'菜單',功能選單:'菜單',角色:'角色列表',記憶:'記憶列表',世界書:'角色世界書',任務:'任務列表',签到:'簽到',打卡:'簽到',簽到打卡:'簽到',搜尋:'搜索',查詢:'搜索',抽題:'學習',出題:'學習',語伴學院:'學習',日語:'學習',答:'答題',建立房間:'創建房間',遊戲:'遊戲大廳',幫忙:'幫助',說明:'幫助',選單:'菜單',狀態查詢:'狀態',翻译:'翻譯'};
const convert = Object.fromEntries('讯訊 转轉 镜鏡 灯燈 师師 面麵 递遞 拆拆 门門 配配 传傳 终終 团團 网網 暂暫 称稱 欧歐 韩韓 东東 请請 练練 还還 单單 帮幫 签簽 设設 状狀 态態 绑綁 余餘 温溫 关關 键鍵 词詞 唤喚 换換 资資 料料 记記 问問 语語 书書 结結 束束 忆憶 复覆 长長 度度 载載 会會 运運 势勢 礼禮 夸誇 报報 号號 龙龍 随隨 机機 选選 择擇 游遊 戏戲 厅廳 创創 间間 准準 备備 开開 动動 漫漫 对對 剧劇 杀殺 画畫 图圖 头頭 写寫 计計 观觀 译譯 润潤 优優 化化 执執 务務 进進 邮郵 历曆 时時 发發 构構 权權 志誌 规規 组組 报報 名名 黑黑 白白 冷冷 却卻 静靜 数數 据據 学學 习習 题題 错錯 触觸 简簡 详詳 细細 极極 简簡 启啟 删刪 除除 参參 与與 积積 分分 认認 证證 众眾 见見 给給 为為 几幾 来來 说說 话話 么麼 个個 想想 体體 该該 让讓 传傳 风風 台臺 录錄 谁誰'.split(' ').map(s=>[s[0],s[1]]));
export const norm = value => Array.from(String(value||'').normalize('NFKC').toLowerCase().trim(), c=>convert[c]||c).join('');
export const commands = Object.entries(groups).flatMap(([category, names])=>names.split(' ').map(name=>({name,category})));
const byName = new Map(commands.map(c=>[norm(c.name),c]));
for (const [k,v] of Object.entries(alias)) byName.set(norm(k),byName.get(norm(v)));
export const findCommand = q => byName.get(norm(q));
export const admin = '管理面板 功能開關 黑名單 白名單 關鍵詞設定 冷卻設定 安靜模式 群聊記憶開關'.split(' ');
export const privateOnly = '綁定餘溫 解除綁定 通知設定 訊息同步 轉交'.split(' ');
export const usage = {
  訊息同步:'開／關',轉交:'給管理員的訊息',幫助:'分類或頁碼',功能搜索:'關鍵詞',設定:'暱稱 名字',通知設定:'開／關／勿擾 22-08',
  角色列表:'名稱或頁碼',召喚:'角色名',切換:'角色名',聊天:'想說的話',角色問答:'問題',角色語音:'內容',角色茶話會:'第二位角色名',
  記住:'內容',記憶搜索:'關鍵詞',記憶管理:'刪除 編號／編輯 編號 內容',人格設定:'對話偏好',回覆模式:'極簡／日常／詳細／故事',回覆長度:'20–600',世界書載入:'作品名',模型切換:'模型名稱',
  今日搭子:'參加／退出／配對',群友印象:'公開 自我介紹／撤回',群聊金句:'收錄 自己的話／撤回',接龍:'主題或接續內容',投票:'題目 | 選項一 | 選項二，或選項編號',隨機選擇:'選項一 選項二',
  創建房間:'遊戲名',加入房間:'房號',作答:'答案',行動:'選項或內容',翻譯:'目標語言 內容',學習:'語言',答題:'A／B／C／D',工具搜索:'關鍵詞',執行工作流:'名稱 參數',任務進度:'編號',停止任務:'編號',
  提醒:'HH:MM 內容',定時任務:'HH:MM 內容（每日提醒）',功能開關:'分類 開／關',黑名單:'加入／移除 @成員',白名單:'加入／移除 @成員',關鍵詞設定:'關鍵詞 回覆／刪除',冷卻設定:'秒數',安靜模式:'開／關',群聊記憶開關:'開／關',數據清除:'確認',故障報告:'問題描述'
};
for (const n of '摸摸 戳戳 送花 送禮 誇誇'.split(' ')) usage[n]='@成員';
for (const n of '生成表情包 畫圖 頭像 表情包 GIF 寫故事 寫文案 角色設計 世界觀 劇本生成 語音 音效 潤色 提示詞優化 搜索 文件搜索 文件摘要 開發任務'.split(' ')) usage[n]='內容';
export const label = n => '/'+n+(usage[n]?' '+usage[n]:'');
export function parse(text, addressed = false) {
  const raw = String(text||'').trim().replace(/^＠?(?:餘溫|余温|warmth)(?:[，,：:\s]+|$)/i,'').replace(/^@\s*(?:餘溫|余温|warmth)\s*/i,'');
  const [word,...rest] = raw.replace(/^[／/]/,'').split(/\s+/);
  let item = findCommand(word), arg = rest.join(' ');
  if (!item) {
    const q = norm(raw).replace(/^(請|请)?(幫我|我要|我想|能不能|可以)?/, '').replace(/[！!？?。]$/,'');
    const natural = [
      [/^(?:每天|今天)?(?:打卡|簽到)(?:吧|一下)?$/, '簽到'], [/^(?:有什麼功能|怎麼玩|使用說明|打開菜單)$/, '菜單'],
      [/^(?:看看|看|查看)?(?:我的)?背包$/, '背包'], [/^(?:換成|召喚|我想和|找)(.+?)(?:聊天|說話)?$/, '召喚'],
      [/^(?:學|練習|考我)(日語|日文|英語|英文|韓語|韓文|中文|法文|德文|廣東話|西班牙文)$/, '學習'],
      [/^(?:查看|看看)?(?:我的)?(?:今天|今日)運勢$/, '今日運勢']
    ];
    for (const [re,name] of natural) {
      const m = q.match(re);
      if (m) { item = findCommand(name); arg = m[1]||''; break; }
    }
    const remember = raw.match(/^(?:請|请)?(?:幫我|帮我)?(?:記住|记住)[：:\s]*(.+)/);
    if (remember) { item=findCommand('記住'); arg=remember[1]; }
  }
  if (!item && addressed && !/^[／/]/.test(raw)) return {...findCommand('聊天'),arg:raw};
  return item ? {...item,arg} : null;
}
export function directory(query='') {
  const q = norm(query);
  const list = commands.filter(c=>!q || /^\d+$/.test(q) || norm(c.name+' '+c.category).includes(q));
  const pages = Math.max(1,Math.ceil(list.length/14)), page = Math.min(pages,Math.max(1,Number(q)||1));
  const names = list.slice((page-1)*14, page*14).map(c=>label(c.name));
  return (names.length ? names.join('\n') : '找不到符合的指令') + (pages>1 ? '\n第 '+page+' / '+pages+' 頁 · /幫助 頁碼' : '');
}
