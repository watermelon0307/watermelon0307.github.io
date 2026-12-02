# 餘溫 Android App 的簽章（選擇性）

**不設定也能用。** 沒有設定時，GitHub Actions 用一把「debug 簽章」建 APK，存在 Actions 的快取裡；
`android.yml` 每 5 天會自動讀一次這把簽章，讓它不會因為 7 天沒用被清掉。新版 APK 直接安裝就會覆蓋舊版、資料都在。

不管有沒有設定，建出來的都是 release 版（不是 debuggable：別人不能用電腦連進 App 裡的網頁、也不能讀 App 存的資料）。

下面幾種情況建議設正式簽章：

- **長期用、怕被冒充**：debug 簽章的密碼是大家都知道的 `android`，又存在 Actions 快取裡；能在這個倉庫跑 workflow 的人（例如被核准執行的外部 PR）拿得到它，就能簽出一個「看起來是餘溫更新」的 APK 蓋過她的 App。正式簽章只在 Secrets 裡，別人拿不到。
- 想要一把永遠不會不見的簽章（快取萬一被清掉，新版就得先解除安裝舊版才裝得上——裝之前要先「設定 → 備份到檔案」）。
- 之後想上架到應用程式商店。

## 怎麼設定（要一台有 Java 的電腦，做一次就好）

1. 在電腦上產生金鑰庫（密碼自己取，**記下來、不要給任何人、不要放進倉庫**）：

   ```bash
   keytool -genkeypair -v -keystore warmth-release.jks -alias warmth -keyalg RSA -keysize 4096 -validity 36500
   ```

   它會問名字、組織之類的，隨便填（只有妳看得到）。沒有 `keytool` 的話裝 Android Studio 或任何 JDK 21。

2. 把金鑰庫轉成一行文字：

   - macOS／Linux：`base64 -i warmth-release.jks | tr -d '\n' > warmth-release.b64`
   - Windows PowerShell：`[Convert]::ToBase64String([IO.File]::ReadAllBytes("warmth-release.jks")) > warmth-release.b64`

3. 到 GitHub 倉庫 **Settings → Secrets and variables → Actions → New repository secret**，新增四個：

   | 名稱 | 內容 |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | `warmth-release.b64` 檔案裡那一整行 |
   | `ANDROID_KEYSTORE_PASSWORD` | 第 1 步設的金鑰庫密碼 |
   | `ANDROID_KEY_ALIAS` | `warmth` |
   | `ANDROID_KEY_PASSWORD` | 第 1 步設的金鑰密碼（沒有另外設就跟金鑰庫密碼一樣） |

4. 到 **Actions → Android APK → Run workflow** 建一次。之後的 APK 都用這把正式簽章。

5. **第一次換成正式簽章時**，手機上的舊版（debug 簽章）要先「備份到檔案」→ 解除安裝 → 裝新的 → 「從備份還原」。之後就都能直接覆蓋安裝。

把 `warmth-release.jks` 和密碼另外存一份在安全的地方（例如密碼管理器）。弄丟了就只能換一把新的，手機上又要重裝一次。
