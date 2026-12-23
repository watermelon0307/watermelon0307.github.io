// WebDAV：NAS、Nextcloud、堅果雲。備份與同步最常用的一種。
import { defineService } from '../registry.mjs';
import { davFiles, propfind, tidyUrl, kid, textIn } from '../dav.mjs';
import { fileActions, sizeText } from '../filein.mjs';
import { fail } from '../errors.mjs';

const isDefault = (u) => /^\/(index\.php\/?.*|apps\/.*|login\/?.*)?$/.test(u.pathname);
// 使用者通常貼的是平常打開的網址；各家的 WebDAV 位址有固定寫法，幫忙補好
function tidy(c) {
  c.url = tidyUrl(c.url || (c.kind === 'jianguoyun' ? 'https://dav.jianguoyun.com/dav/' : ''));
  const u = new URL(c.url);
  if (/(^|\.)jianguoyun\.com$/.test(u.hostname)) { c.url = 'https://dav.jianguoyun.com/dav/'; c.relay = true; }   // 堅果雲不讓網頁連，只能走使用者自己的轉接
  else if (c.kind === 'nextcloud' && (isDefault(u) || /\/remote\.php\/(web)?dav\/?$/.test(u.pathname))) c.url = `${u.origin}/remote.php/dav/files/${encodeURIComponent(c.user)}/`;
  return c;
}
async function test(conn) {
  const body = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:quota-available-bytes/></d:prop></d:propfind>';
  const [self] = await propfind(conn, conn.config.url, { depth: 0, body, timeout: 20 });
  if (self?.props && !kid(kid(self.props, 'resourcetype'), 'collection')) throw fail('url', '這個網址是一個檔案，不是資料夾', { steps: ['改貼資料夾的網址'] });
  const left = +textIn(self?.props, 'quota-available-bytes');
  return { who: conn.config.user || new URL(conn.config.url).hostname, note: left > 0 ? `還有 ${sizeText(left)}` : '' };
}
export default defineService({
  id: 'webdav', name: 'WebDAV', icon: 'hard-drive', group: 'files', desc: '備份到自己的 NAS、Nextcloud 或堅果雲', keywords: 'nas nextcloud 堅果雲 群暉 synology 備份 同步',
  how: 'direct', cors: 'needs-setup', prep: '伺服器要先開放這個網頁連線',
  why: '網頁要連自己的伺服器，伺服器得先說「可以」。多半要在 NAS 或反向代理加幾行設定，芝芝會給你可以直接貼的內容。',
  auth: {
    type: 'basic',
    fields: [
      { id: 'kind', label: '哪一種', type: 'select', default: 'nextcloud', options: [{ v: 'nextcloud', label: 'Nextcloud' }, { v: 'synology', label: '群暉 NAS' }, { v: 'jianguoyun', label: '堅果雲' }, { v: 'other', label: '其他' }] },
      { id: 'url', label: '網址', type: 'url', required: true, when: (c) => c.kind !== 'jianguoyun', placeholder: 'https://cloud.example.com', hint: (c) => ({ nextcloud: '貼平常打開 Nextcloud 的網址就好，後面會自動補上', synology: '像 https://你的網域:5006/資料夾/，要用 https 那個埠號', other: '伺服器說明裡的 WebDAV 位址' })[c.kind] },
      { id: 'user', label: '帳號', type: 'text', required: true, placeholder: '登入用的帳號' },
      { id: 'password', label: '應用程式密碼', type: 'secret', secret: true, required: true, hint: (c) => ({ nextcloud: '設定 → 安全性 → 裝置與連線，建立一組應用程式密碼', jianguoyun: '帳戶資訊 → 安全選項 → 第三方應用管理，新增一組', synology: '有開兩步驟驗證的話，要用另外一個帳號' })[c.kind] || '不要用平常登入的密碼，能另外產生就另外產生' },
      { id: 'folder', label: '放在哪個資料夾', type: 'text', default: '芝芝', hint: '沒有的話會自動建立' }
    ],
    help: [
      { text: '在伺服器產生一組「應用程式密碼」，不要用平常登入的那組。之後要停用時，只要撤銷這一組。' },
      { when: (c) => c.kind === 'nextcloud', text: '管理員在 Nextcloud 安裝「WebAppPassword」這個應用程式，把下面這個網址加進允許來源。', copy: 'origin' },
      { when: (c) => c.kind === 'jianguoyun', text: '堅果雲沒有開放網頁直接連，也沒有地方可以設定。要用「自己的轉接」，或在電腦上用堅果雲的同步資料夾，改接「本地資料夾」。', open: { label: '設定自己的轉接', to: 'relay' } },
      { when: (c) => ['synology', 'other'].includes(c.kind), text: '在伺服器前面的反向代理加上這段設定，讓芝芝的網頁可以連。', recipe: 'dav' }
    ]
  },
  corsHelp: { kind: 'dav', steps: ['在伺服器加上下面的設定。瀏覽器會先送一個不帶帳密的 OPTIONS，伺服器要直接回 204', '已經加過的話，再檢查一次帳號密碼：很多伺服器在帳密錯的時候不會帶這些標頭', '改不了伺服器設定時，用「自己的轉接」'] },
  errors: {
    401: { message: '帳號或應用程式密碼不對', steps: ['帳號注意大小寫；Nextcloud 用的是使用者名稱，不是顯示名稱', '有開兩步驟驗證時，一定要用應用程式密碼'] },
    404: { message: '伺服器在，但沒有這個位置', steps: ['確認網址裡的使用者名稱和資料夾', '照上面選對「哪一種」，網址會自動補好'], code: 'notfound' },
    405: { message: '這個網址不是 WebDAV 的位置', steps: ['網址通常會有 /dav、/remote.php/dav 或 /webdav 這一段', '群暉要先在套件中心安裝 WebDAV Server'], code: 'url' }
  },
  other: [{ title: '自己的轉接', text: '伺服器改不了設定時用', open: 'relay' }, { title: '本地資料夾', text: '電腦上有同步資料夾時，直接讀寫那個資料夾', open: 'folder' }],
  tidy, test, files: davFiles, actions: fileActions(davFiles)
});
