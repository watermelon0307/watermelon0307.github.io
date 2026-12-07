// 商店版（Google Play）專用：把高風險權限與服務從 AndroidManifest.xml 拿掉。
// 只在 store-release.yml 裡、編譯前跑；自己裝的 APK（app-build.yml）不跑這支，功能完全不變。
// 拿掉的項目（Play 每一項都要另外填聲明＋示範影片，第一版先不申請）：
//   無障礙服務 ScreenTextService、通知監聽 WarmthNotificationListener、裝置管理員 WarmthAdminReceiver、
//   SYSTEM_ALERT_WINDOW、PACKAGE_USAGE_STATS、REQUEST_IGNORE_BATTERY_OPTIMIZATIONS
// 用法：node native/scripts/store-manifest.mjs [manifest 路徑]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] || path.join(here, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
let xml = fs.readFileSync(file, 'utf8');

const services = ['.screen.ScreenTextService', '.device.WarmthNotificationListener'];
const receivers = ['.device.WarmthAdminReceiver'];
const perms = ['SYSTEM_ALERT_WINDOW', 'PACKAGE_USAGE_STATS', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS'];

function cut(tag, name) {
  const re = new RegExp('[ \\t]*<' + tag + '\\b(?:(?!</' + tag + '>)[\\s\\S])*?android:name="' + name.replace(/\./g, '\\.') + '"[\\s\\S]*?</' + tag + '>\\s*\\n?', 'm');
  if (!re.test(xml)) throw new Error('manifest 裡找不到 <' + tag + '> ' + name + '（AndroidManifest.xml 改過？請同步這支腳本）');
  xml = xml.replace(re, '');
}
services.forEach((n) => cut('service', n));
receivers.forEach((n) => cut('receiver', n));
for (const p of perms) {
  const re = new RegExp('[ \\t]*<uses-permission\\b[^>]*android\\.permission\\.' + p + '"[^>]*/>\\s*\\n?', 'm');
  if (!re.test(xml)) throw new Error('manifest 裡找不到權限 ' + p);
  xml = xml.replace(re, '');
}
// 檢查：不能還剩任何一項
for (const n of [...services, ...receivers, ...perms]) {
  if (xml.includes(n.replace(/^\./, '')) && !/<!--/.test('')) {
    // 註解裡提到名稱不算；只看標籤
    const tagHit = new RegExp('<(service|receiver|uses-permission)\\b[^>]*' + n.replace(/\./g, '\\.')).test(xml);
    if (tagHit) throw new Error('還有殘留：' + n);
  }
}
fs.writeFileSync(file, xml);
console.log('商店版 manifest：已移除 ' + (services.length + receivers.length) + ' 個元件、' + perms.length + ' 個權限');
