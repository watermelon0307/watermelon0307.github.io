# 舊 iPhone／iPad 相容（iOS 15、16）

主程式是打包好的 `index.app.js`（2026-12-05 起從 `index.html` 拆出來，見 `tools/app-bundle/split.mjs`）。打包時如果帶進比較新的語法，iOS 16.3 以前的 Safari 會**整段 script 都不跑**，畫面只剩黑的。
2026-11-30 起就有兩種：

- 正規表示式的後顧 `(?<=…)`／`(?<!…)`（iOS 16.4 才支援）
- three.js 的 `class X { static { … } }`（iOS 16.4 才支援）

每次換上新打包的主程式（或更新 `vendor/three/three.min.js`）之後跑一次：

```sh
npm i --no-save esbuild
node tools/app-bundle/split.mjs          # 新打包的如果又是內嵌在 index.html 的單一檔，先拆出來
node tools/compat/ios-compat.mjs index.html index.app.js vendor/three/three.min.js
```

它會把 `index.app.js` 和 index.html 裡每段內嵌 script 轉成 Safari 15 看得懂的語法，並在 `<head>` 最前面放 `ios-shim.js`：
只在不支援後顧的瀏覽器上，建立失敗的 RegExp 改用拿掉後顧的版本（比對稍微寬鬆，不會黑屏）；新的瀏覽器完全不受影響。重跑結果一樣。
