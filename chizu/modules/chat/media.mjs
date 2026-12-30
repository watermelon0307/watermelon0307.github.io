import { prompt, confirm, toast } from '../../core/ui.mjs';
import { localOnly } from '../../ai/providers.mjs';

const ready = (v, event) => new Promise((resolve,reject) => {
  const clear = () => { clearTimeout(timer); v.removeEventListener(event, finish); v.removeEventListener('error', fail); };
  const finish = () => { clear(); resolve(); };
  const fail = () => { clear(); reject(new Error('無法讀取畫面，請上傳截圖或字幕。')); };
  const timer = setTimeout(fail, 15000);
  v.addEventListener(event, finish); v.addEventListener('error', fail);
});
async function frame(v, name) {
  const k = Math.min(1, 1280 / Math.max(v.videoWidth,v.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth*k); c.height = Math.round(v.videoHeight*k);
  c.getContext('2d').drawImage(v,0,0,c.width,c.height);
  const b = await new Promise(ok => c.toBlob(ok,'image/jpeg',0.87));
  if (!b) throw new Error('取得畫面失敗，請改附截圖。');
  return new File([b], name, { type: b.type });
}
const video = () => Object.assign(document.createElement('video'), { muted: true, playsInline: true });
export async function screenshot() {
  if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('這個瀏覽器不能分享畫面，請改附截圖。');
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  const v = video();
  try {
    const loaded = ready(v,'loadeddata');
    v.srcObject = stream;
    await Promise.all([loaded,v.play()]);
    return await frame(v,'screen.jpg');
  } finally { stream.getTracks().forEach(t => t.stop()); v.srcObject = null; }
}
export async function frames(file, count) {
  const v = video(), url = URL.createObjectURL(file), images = [], stamps = [];
  try {
    const loaded = ready(v,'loadedmetadata'); v.src = url; await loaded;
    if (!Number.isFinite(v.duration) || !v.duration) throw new Error('讀不到影片長度，請改附截圖或字幕。');
    for (let i=0; i<count; i++) {
      const at = (i + .5) * v.duration / count;
      const seeked = ready(v,'seeked'); v.currentTime = at; await seeked;
      stamps.push(at.toFixed(1) + 's');
      images.push(await frame(v,'frame-' + i + '.jpg'));
    }
    return { images, note: { name: file.name, text: '影片抽樣畫面，未含音訊。依序為 ' + stamps.join('、') } };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
export async function webPage() {
  if (localOnly()) return toast('純本機模式請附上已儲存的網頁檔。');
  const input = await prompt({ title: '閱讀網頁', placeholder: 'https://', ok: '讀取' });
  if (!input) return;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
    if (/^(.*\.)?(youtube\.com|youtu\.be|bilibili\.com|b23\.tv|xiaohongshu\.com|xhslink\.com)$/.test(url.hostname)) {
      toast('請附上影片、字幕、截圖或貼上文字。'); return;
    }
    const {articleAt}=await import('../living/web.mjs');
    if(localOnly())return toast('純本機模式請附上已儲存的網頁檔。');
    const article=await articleAt(url);
    return { name: article.title || url.host, text: url.origin + url.pathname + '\n' + article.text };
  } catch { toast('網頁無法直接讀取，請上傳網頁檔、截圖或貼上文字。', { tone: 'warn' }); }
}
export const consent = (service, name) => confirm({ title: '將錄音送去轉文字？', text: name + ' → ' + service, ok: '傳送' });
