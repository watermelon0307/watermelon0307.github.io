// 餘溫的後端函式共用：哪些網站、App 可以呼叫（CORS）——審計 H4
//
// - 網站：各函式自己的 *_ORIGINS（例如 RELAY_ORIGINS）或共用的 WARMTH_ORIGINS，逗號分隔；都沒設＝https://watermelon0307.github.io
// - App：iOS 的 Capacitor 來源是 capacitor://localhost，Android 是 https://localhost（舊版是 http://localhost），Ionic 是 ionic://localhost
// - 自己電腦上測試：http(s)://localhost、127.0.0.1（任何埠）
//
// localhost 這幾個來源只會出現在使用者自己的裝置上（別的網站拿不到這個來源），所以一律允許。
// 以前每支函式各寫一份，有的只允許 http://localhost：iOS App 呼叫不到官方模型，Android 呼叫不到 OCR、轉送等函式。

export const SITE = "https://watermelon0307.github.io";
export const APP_ORIGIN = /^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|capacitor:\/\/localhost|ionic:\/\/localhost)$/;

// 第一個有填的設定（例如 get("RELAY_ORIGINS")、get("WARMTH_ORIGINS")）→ 允許的網站清單
export function siteList(...conf: (string | undefined | null)[]): string[] {
  const raw = conf.map((c) => String(c ?? "").trim()).find(Boolean) || SITE;
  return raw.split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
}

export function originOk(origin: string, sites: string[]): boolean {
  return !!origin && (sites.includes(origin) || APP_ORIGIN.test(origin));
}
