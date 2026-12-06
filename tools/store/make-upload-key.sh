#!/usr/bin/env bash
# 產生 Google Play 的「上傳金鑰」（只在你自己的電腦跑；需要 Java 的 keytool，裝了 Android Studio 或 Java 21 就有）
#
#   bash tools/store/make-upload-key.sh
#
# 會在「你的家目錄/warmth-keys/」產生：
#   upload.jks          上傳金鑰檔（自己備份：隨身碟＋雲端硬碟各一份；弄丟要去 Play Console 申請重設上傳金鑰）
#   upload.jks.b64.txt  同一個檔轉成的一行文字，整段複製貼到 GitHub Secrets 的 PLAY_UPLOAD_KEYSTORE_BASE64
# 密碼只有你知道，請記在密碼管理器。
# 不要把這些檔案放進倉庫、不要傳到聊天裡（native/.gitignore 已經擋掉 *.jks）。
set -euo pipefail
command -v keytool >/dev/null || { echo "找不到 keytool：請先安裝 Android Studio 或 Java 21"; exit 1; }
DIR="${WARMTH_KEY_DIR:-$HOME/warmth-keys}"
mkdir -p "$DIR"; chmod 700 "$DIR"
KS="$DIR/upload.jks"
if [ -e "$KS" ]; then echo "已經有 $KS 了，不覆蓋（要重做請先自己移走舊檔）"; exit 1; fi
ALIAS="${WARMTH_KEY_ALIAS:-upload}"
read -r -s -p "設定金鑰密碼（至少 8 個字元，輸入時不會顯示）：" PW; echo
read -r -s -p "再輸入一次：" PW2; echo
[ "$PW" = "$PW2" ] || { echo "兩次不一樣"; exit 1; }
[ "${#PW}" -ge 8 ] || { echo "太短了"; exit 1; }
read -r -p "名字或暱稱（會寫進憑證，是公開的，可以隨便填）：" CN
keytool -genkeypair -keystore "$KS" -storetype PKCS12 -alias "$ALIAS" -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass "$PW" -keypass "$PW" -dname "CN=${CN:-Warmth}, O=Warmth" >/dev/null 2>&1
chmod 600 "$KS"
if base64 --help 2>&1 | grep -q -- '-w'; then base64 -w0 "$KS" > "$KS.b64.txt"; else base64 -i "$KS" | tr -d '\n' > "$KS.b64.txt"; fi
chmod 600 "$KS.b64.txt"
echo
echo "完成。到 GitHub 倉庫 → Settings → Secrets and variables → Actions → New repository secret，新增四個："
echo "  PLAY_UPLOAD_KEYSTORE_BASE64   = $KS.b64.txt 的全部內容（用文字編輯器打開、全選複製）"
echo "  PLAY_UPLOAD_KEYSTORE_PASSWORD = 剛剛設定的密碼"
echo "  PLAY_UPLOAD_KEY_ALIAS         = $ALIAS"
echo "  PLAY_UPLOAD_KEY_PASSWORD      = 剛剛設定的密碼（同一個）"
echo "憑證指紋（公開資訊，可以留著對照）："
keytool -list -v -keystore "$KS" -storepass "$PW" -alias "$ALIAS" 2>/dev/null | grep -E "SHA256:" || true
echo "記得備份 $KS 與密碼。Secrets 加好之後，$KS.b64.txt 可以刪掉。"
