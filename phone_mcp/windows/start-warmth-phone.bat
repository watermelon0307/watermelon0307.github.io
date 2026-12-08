@echo off
chcp 65001 >nul
title 餘溫手機 MCP
setlocal
rem 餘溫「手機 MCP」：讓 TA 看得到你手機上開了什麼 App、今天用了多久，也能幫你鎖 App（要搭配 iPhone 捷徑和 Jomo）
rem 放在家裡的 Windows 電腦，用 Tailscale Funnel 開公開網址（8443 埠，不會和音樂伺服器打架）
rem 雙擊執行。視窗要一直開著（可以縮到最小）；關掉視窗＝伺服器停止

set "DIR=%USERPROFILE%\warmth-phone"
if not exist "%DIR%" mkdir "%DIR%"
cd /d "%DIR%"

py -3 --version >nul 2>nul
if not errorlevel 1 goto havepy
echo.
echo [1/5] 這台電腦還沒有 Python，現在幫你安裝。跳出視窗問要不要允許時，按「是」。
where winget >nul 2>nul
if errorlevel 1 goto nowinget
winget install -e --id Python.Python.3.12 --accept-source-agreements --accept-package-agreements
echo.
echo Python 裝好了。請把這個黑色視窗關掉，再雙擊一次這個檔案。
pause
exit /b
:nowinget
echo 自動安裝不能用，幫你打開 Python 官網：按黃色的 Download 按鈕下載、安裝（一路按下一步）。
start "" "https://www.python.org/downloads/windows/"
echo 裝好之後，把這個視窗關掉，再雙擊一次這個檔案。
pause
exit /b

:havepy
echo [2/5] 下載最新的伺服器程式...
curl.exe -fsSL -o server.py.new "https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/phone_mcp/server.py"
if errorlevel 1 goto dlfail
curl.exe -fsSL -o requirements.txt.new "https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/phone_mcp/requirements.txt"
if errorlevel 1 goto dlfail
move /y server.py.new server.py >nul
move /y requirements.txt.new requirements.txt >nul
goto deps
:dlfail
if exist server.py goto depsold
echo 下載失敗：請確認這台電腦有連上網路，再雙擊一次。
pause
exit /b
:depsold
echo 下載失敗，先用上次下載的版本。

:deps
echo [3/5] 準備執行環境（第一次會比較久）...
if not exist ".venv\Scripts\python.exe" py -3 -m venv .venv
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto pipfail
goto keys
:pipfail
echo 套件安裝失敗：請確認有連上網路，再雙擊一次。Python 需要 3.11 以上。
pause
exit /b

:keys
if not exist token.txt ".venv\Scripts\python.exe" -c "import secrets; open('token.txt','w').write(secrets.token_urlsafe(24))"
set /p PHONE_UPLOAD_TOKEN=<token.txt
set "PHONE_MCP_DATA_DIR=%DIR%\data"
set "PHONE_MCP_TIMEZONE=Asia/Taipei"
set "PHONE_MCP_HOST=127.0.0.1"
set "PHONE_MCP_PORT=18770"
set "PHONE_MCP_ALLOWED_ORIGINS=https://watermelon0307.github.io"
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"

echo [4/5] 開公開網址（Tailscale Funnel，8443 埠）...
where tailscale >nul 2>nul
if errorlevel 1 goto notailscale
for /f "usebackq delims=" %%h in (`powershell -NoProfile -Command "try { ((tailscale status --json | ConvertFrom-Json).Self.DNSName).TrimEnd('.') } catch { '' }"`) do set "PHONE_MCP_PUBLIC_HOSTS=%%h"
if "%PHONE_MCP_PUBLIC_HOSTS%"=="" goto nohost
echo 如果下面出現一個網址要你開啟（Funnel is not enabled...），按住 Ctrl 點那個網址，在網頁上按 Enable，再回來這裡。
tailscale funnel --bg --https=8443 18770
(
echo 餘溫手機 MCP —— 這兩行等一下要貼到兩個地方：
echo.
echo   1. 餘溫 App → 萬物互聯 → 工具市集 →「我的手機（Phone MCP）」→ 一鍵新增
echo      （連線方式保持「瀏覽器直連」，把網址換成下面這行，貼上 Token，按「測連線」）
echo      網址：https://%PHONE_MCP_PUBLIC_HOSTS%:8443/mcp
echo      Token：%PHONE_UPLOAD_TOKEN%
echo.
echo   2. iPhone 捷徑的「取得 URL 內容」
echo      App 開關：https://%PHONE_MCP_PUBLIC_HOSTS%:8443/event
echo      上傳截圖：https://%PHONE_MCP_PUBLIC_HOSTS%:8443/upload
echo      螢幕時間：https://%PHONE_MCP_PUBLIC_HOSTS%:8443/screen-time
echo      鎖定指令：https://%PHONE_MCP_PUBLIC_HOSTS%:8443/command
echo      標頭 Authorization 的值：Bearer %PHONE_UPLOAD_TOKEN%
echo.
echo Token 等於密碼：只傳給自己（例如 LINE Keep），不要貼到群組或給別人。
echo 要換一組新的：關掉伺服器視窗，刪掉 %DIR%\token.txt，再雙擊啟動檔。
) > "%DIR%\手機MCP設定.txt"
start "" notepad "%DIR%\手機MCP設定.txt"
echo.
echo 網址和 Token 寫在剛剛打開的記事本裡（%DIR%\手機MCP設定.txt）。
goto run
:nohost
echo 讀不到這台電腦的 Tailscale 名稱：請確認 Tailscale 已登入（右下角圖示是連線狀態），再雙擊一次。
pause
exit /b
:notailscale
echo 還沒裝 Tailscale：幫你打開下載頁。裝好、登入之後，把這個視窗關掉，再雙擊一次這個檔案。
start "" "https://tailscale.com/download/windows"
pause
exit /b

:run
echo.
echo [5/5] 伺服器啟動中。這個視窗要一直開著（可以縮到最小），電腦也不要睡眠。
".venv\Scripts\python.exe" -m uvicorn server:app --host 127.0.0.1 --port 18770
echo.
echo 伺服器停止了。要重新開，再雙擊一次這個檔案。
pause
