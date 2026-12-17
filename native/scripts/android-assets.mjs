// AGP 9.4 AssetItem and MergedAssetWriter remove the final ".gz" and
// decompress one layer. Keep the filenames and exact bytes the WebView
// requests by adding a disposable layer in Capacitor's Android copy only.
import {existsSync, lstatSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync, gunzipSync} from 'node:zlib';

function* archives(root, dir='') {
  for (const entry of readdirSync(join(root,dir),{withFileTypes:true})) {
    const path=join(dir,entry.name);
    if (entry.isDirectory()) yield* archives(root,path);
    else if (entry.isFile() && /\.gz$/i.test(path)) yield path;
  }
}

export function prepareAndroidAssets(platform, nativeRoot) {
  if (platform!=='android') return 0;
  const root=realpathSync(nativeRoot);
  const web=join(root,'www'), output=join(root,'android/app/src/main/assets/public');
  if (realpathSync(web)!==web || realpathSync(output)!==output) throw Error('封裝路徑不符');
  const plan=[];
  for (const file of archives(web)) {
    if (/\.gz\.gz$/i.test(file)) throw Error('重複的壓縮副檔名 '+file);
    const source=join(web,file), copied=join(output,file), wrapped=copied+'.gz';
    const data=readFileSync(source);
    if (data[0]!==0x1f || data[1]!==0x8b) throw Error('無效的 gzip 檔案 '+file);
    const pending=existsSync(copied), ready=existsSync(wrapped);
    if (!pending && !ready) throw Error('未複製到 Android '+file);
    if (pending && (realpathSync(copied)!==copied || !lstatSync(copied).isFile() || !readFileSync(copied).equals(data))) {
      throw Error('Android 副本不符 '+file);
    }
    // A second invocation or a previous interruption is harmless if both
    // the name and the bytes match. Never wrap a pre-existing wrapper.
    if (ready && (realpathSync(wrapped)!==wrapped || !lstatSync(wrapped).isFile() ||
        !gunzipSync(readFileSync(wrapped),{maxOutputLength:data.length}).equals(data))) {
      throw Error('Android 外層內容不符 '+file);
    }
    plan.push({source,copied,wrapped,pending,ready});
  }
  for (const {source,copied,wrapped,pending,ready} of plan) {
    if (!ready) {
      // Level 0 avoids trying to compress an already compressed model.
      const data=readFileSync(source);
      writeFileSync(wrapped,gzipSync(data,{level:0}),{flag:'wx'});
      if (!gunzipSync(readFileSync(wrapped),{maxOutputLength:data.length}).equals(data)) throw Error('外層驗證失敗');
    }
    if (pending) unlinkSync(copied);
  }
  return plan.length;
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const platform=process.env.CAPACITOR_PLATFORM_NAME;
  const count=prepareAndroidAssets(platform,fileURLToPath(new URL('../',import.meta.url)));
  if (platform==='android') console.log('[android-assets] 保留 '+count+' 個 gzip 檔案的原始路徑與內容');
}
