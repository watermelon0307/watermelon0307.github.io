// 保留原本的咒術迴戰單獨建置指令。
process.argv.splice(2,0,'jjk');
await import('./build.mjs');
