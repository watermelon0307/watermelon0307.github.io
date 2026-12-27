// 讓背景程式的入口留在芝芝的離線範圍，沿用與餘溫共用的 PDF.js。
// 不支援模組 Worker 的瀏覽器也可透過相同入口載入主執行緒後備實作。
export { WorkerMessageHandler } from '../../vendor/pdfjs/pdf.worker.min.mjs';
