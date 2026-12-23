// 應用連接的總出口。Flow、備份與同步、匯入、信件、日曆訂閱都從這裡 import；載入時把每個服務的動作登錄成 Flow 的節點（service.<服務>.<動作>）。
//
//   connections（signal，元件裡讀 .value 會自動更新）　connection(id)　connectionsFor({ service, can })　can：files 能存檔案、mail 能寄信、calendar、message、feed
//   addConnection(serviceId, { name, config, secrets, allow, folder })→連線（先測通才存；測不通丟 ConnectError）
//   updateConnection(id, { name, allow, config, secrets, folder })　dropConnection(id)→{ flows, revoked }（機密一起刪）　testConnection(id)→{ ok, who, note, warn } 或 { ok:false, error }
//   runAction(connId, 'create_issue', { title }, { signal, log })→輸出　filesOf(connId)→{ list, get, put, putMany, remove, mkdir }　usesOf(connId)→哪些流程在用　onUses(fn)（備份、同步登記自己也在用）
//   requestWith(connId, { url, method, headers, json })→用那個連線的身分送請求
// 出錯一律是 ConnectError：message 白話原因、steps 接下來怎麼做、code 固定代號（見 errors.mjs）、copy 可以直接貼到伺服器的設定。
export * from './registry.mjs';
export * from './connections.mjs';
export { ConnectError, fail, canRetry } from './errors.mjs';
export { request, checkUrl } from './http.mjs';
export { readFeed, parseFeed, feedsIn, feedVia, setFeedVia, FEED_VIA } from './feed.mjs';
export { signIn, takeReturn, keepTokens, redirectUri, PROVIDERS } from './oauth.mjs';
export { relayUrl, relayHost, setRelay } from './relay.mjs';
export { canPickFolder, pickFolder, folderReady } from './folder.mjs';
export { listenTopic, readTopic } from './services/ntfy.mjs';
export { readFlomo, toNotes } from './flomo-import.mjs';

import './services/webdav.mjs';
import './services/folder.mjs';
import './services/gdrive.mjs';
import './services/dropbox.mjs';
import './services/onedrive.mjs';
import './services/s3.mjs';
import './services/obsidian.mjs';
import './services/notion.mjs';
import './services/flomo.mjs';
import './services/memos.mjs';
import './services/gcal.mjs';
import './services/caldav.mjs';
import './services/gmail.mjs';
import './services/telegram.mjs';
import './services/discord.mjs';
import './services/ntfy.mjs';
import './services/rss.mjs';
import './services/homeassistant.mjs';
import './services/github.mjs';
import './services/ollama.mjs';
import './services/mcp.mjs';
import './services/http.mjs';
