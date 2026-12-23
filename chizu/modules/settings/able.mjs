// 這個瀏覽器做得到什麼：逐項偵測。做不到的講原因和可以怎麼辦，做得到的一行帶過。
import { html, useAsync } from './use.mjs';
import { canListen, canSpeak, localReady } from '../../core/speech.mjs';
import { whyNot, permission } from '../../core/notify.mjs';
import { db } from '../../core/db.mjs';
import { settings } from '../../core/settings.mjs';
import { Skeleton, loadCSS } from '../../core/ui.mjs';
import { canBio } from './lock.mjs';
import { Group, Line, State } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const UA = navigator.userAgent, ios = /iPhone|iPad/.test(UA) || (/Mac/.test(UA) && navigator.maxTouchPoints > 1), android = /Android/.test(UA), hand = ios || android;
const home = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function browserName() { const m = [[/Edg\/(\d+)/, 'Edge'], [/OPR\/(\d+)/, 'Opera'], [/SamsungBrowser\/(\d+)/, '三星瀏覽器'], [/Firefox\/(\d+)/, 'Firefox'], [/(?:Chrome|CriOS)\/(\d+)/, 'Chrome'], [/Version\/([\d.]+).*Safari/, 'Safari']].find(([r]) => r.test(UA)), os = ios ? (/iPad|Mac/.test(UA) ? 'iPad' : 'iPhone') : android ? 'Android' : /Windows/.test(UA) ? 'Windows' : /Mac/.test(UA) ? 'macOS' : /CrOS/.test(UA) ? 'ChromeOS' : /Linux/.test(UA) ? 'Linux' : '其他系統'; return `${m ? `${m[1]} ${UA.match(m[0])[1]}` : '其他瀏覽器'}，${os}`; }
const media = navigator.mediaDevices;
// [名稱, 做得到什麼, 檢查, 做不到時：原因與替代]
export const CHECKS = [
  ['home', '從主畫面打開', () => home(), ios ? '在 Safari 按分享，選「加入主畫面」。加了才收得到通知。' : /Firefox/.test(UA) && !android ? '電腦版 Firefox 沒有這個功能。用 Chrome 或 Edge 打開，可以裝成單獨的視窗。' : '到瀏覽器選單，選「安裝」或「加到主畫面」。'],
  ['offline', '沒有網路也能打開', async () => 'serviceWorker' in navigator && !!(await navigator.serviceWorker.getRegistration()), '離線檔案還沒準備好。連著網路重新打開一次；無痕視窗不能用。'],
  ['keep', '資料不會被自動清掉', async () => (await db.estimate()).persisted, '到「資料與儲存」請瀏覽器保留，也記得存一份備份。'],
  ['notify', '系統通知', () => permission.peek() === 'granted' || (permission.peek() === 'default' && !whyNot()), whyNot() || '看著芝芝時一樣會在畫面裡提醒。'],
  ['push', '關著也提醒', () => 'PushManager' in window && 'serviceWorker' in navigator && !whyNot(), ios ? '要先加到主畫面，從主畫面打開才有。' : '這個瀏覽器不支援推播。把日程加進手機的行事曆。'],
  ['listen', '用說的打字', () => canListen(), '用手機鍵盤上的麥克風，一樣可以說話打字。'],
  ['listen2', '不連網也能聽寫', () => localReady(settings.peek('voice.lang', 'zh-TW')), '聲音會送到瀏覽器廠商辨識。介意的話改用鍵盤聽寫。'],
  ['speak', '把文字念出來', () => canSpeak(), '用系統的朗讀：選取文字後按「朗讀」。'],
  ['record', '錄音', () => !!media?.getUserMedia && typeof MediaRecorder === 'function', '用手機的錄音 App 錄好，再把檔案放進來。'],
  ['camera', '用相機掃描', () => !!media?.getUserMedia, '先拍照，再從相簿選。'],
  ['screen', '錄下螢幕和電腦的聲音', () => !!media?.getDisplayMedia && !hand, hand ? '手機瀏覽器都不行。用手機內建的螢幕錄影，再把影片放進來。' : '換 Chrome 或 Edge 就可以。'],
  ['folder', '直接存進電腦的資料夾', () => 'showDirectoryPicker' in window, hand ? '手機上改用下載，或存到雲端硬碟。' : '只有 Chrome 和 Edge 可以。這裡改用下載。'],
  ['share', '分享到別的 App', () => !!navigator.share, '改用複製連結或下載。'],
  ['sharein', '從別的 App 分享進來', () => android && home(), ios ? 'iPhone 和 iPad 不開放網頁接收分享。複製後貼進收件箱。' : android ? '加到主畫面以後，分享清單裡就會有芝芝。' : '把檔案拖進視窗，或直接貼上。'],
  ['float', '浮在其他視窗上面', () => 'documentPictureInPicture' in window, hand ? '手機瀏覽器都不行。' : '只有電腦版的 Chrome 和 Edge 可以。'],
  ['awake', '讓螢幕保持亮著', () => 'wakeLock' in navigator, '到裝置的顯示設定，把自動關螢幕的時間調長。'],
  ['gpu', '在裝置上跑 AI 模型', () => !!navigator.gpu, '用雲端模型，或連到電腦上的 Ollama。'],
  ['bio', '用指紋或臉部開鎖', () => canBio(), '用數字或圖形密碼。'],
  ['paste', '讀剪貼簿', () => !!navigator.clipboard?.readText, '自己貼上就好。']
];
export const runChecks = () => Promise.all(CHECKS.map(async ([id, name, test, alt]) => { let ok = false; try { ok = !!(await test()); } catch { /* 問不到就當作沒有 */ } return { id, name, ok, alt }; }));
export default function Able() {
  const [all] = useAsync(runChecks, []); if (!all) return html`<${Skeleton} lines=${6} />`;
  const no = all.filter((x) => !x.ok), yes = all.filter((x) => x.ok);
  return html`<p class="st-say">${browserName()}。${all.length} 項裡有 ${yes.length} 項可以用。</p>
    ${no.length > 0 && html`<${Group} title="不能用，或還沒準備好">${no.map((x) => html`<${Line} key=${x.id} title=${x.name} sub=${x.alt} />`)}</${Group}>`}
    <${Group} title="可以用">${yes.map((x) => html`<${Line} key=${x.id} title=${x.name}><${State}>可以</${State}></${Line}>`)}</${Group}>`;
}
