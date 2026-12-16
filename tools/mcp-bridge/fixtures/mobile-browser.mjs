import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
export function mobileBrowser() {
  return process.env.WARMTH_MOBILE_ENGINE === 'webkit'
    ? pw.webkit.launch({ executablePath: process.env.WEBKIT_PATH || undefined })
    : pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
}
export function mobileOptions(width) {
  return {
    viewport: {width: Number(process.env.WARMTH_PHONE_WIDTH) || width, height: 812},
    isMobile:true, hasTouch:true, serviceWorkers:'block', reducedMotion:'reduce',
  };
}
