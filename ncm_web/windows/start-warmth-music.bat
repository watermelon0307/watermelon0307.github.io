@echo off
chcp 65001 >nul
title 餘溫音樂伺服器
setlocal
rem 餘溫「網易雲音樂」伺服器：放在家裡的 Windows 電腦，用 Tailscale Funnel 開公開網址，大家都能掃碼登入
rem 雙擊執行。視窗要一直開著（可以縮到最小）；關掉視窗＝伺服器停止

set "DIR=%USERPROFILE%\warmth-ncm"
if not exist "%DIR%" mkdir "%DIR%"
cd /d "%DIR%"

py -3 --version >nul 2>nul
if not errorlevel 1 goto havepy
echo.
echo [1/4] 這台電腦還沒有 Python，現在幫你安裝。跳出視窗問要不要允許時，按「是」。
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
echo [2/4] 下載最新的伺服器程式...
curl.exe -fsSL -o server.py.new "https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/ncm_web/server.py"
if errorlevel 1 goto dlfail
curl.exe -fsSL -o cloud.py.new "https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/main/ncm_web/cloud.py"
if errorlevel 1 goto dlfail
move /y server.py.new server.py >nul
move /y cloud.py.new cloud.py >nul
goto keys
:dlfail
if exist server.py if exist cloud.py goto keysold
echo 下載失敗：請確認這台電腦有連上網路，再雙擊一次。
pause
exit /b
:keysold
echo 下載失敗，先用上次下載的版本。

:keys
if not exist key.txt py -3 -c "import secrets; open('key.txt','w').write(secrets.token_urlsafe(32))"
set /p NCM_TOKEN_KEY=<key.txt
set "NCM_ALLOW_ORIGINS=https://watermelon0307.github.io"
set "NCM_HOST=127.0.0.1"
set "PORT=8787"
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"

echo [3/4] 開公開網址（Tailscale Funnel）...
where tailscale >nul 2>nul
if errorlevel 1 goto notailscale
echo 如果下面出現一個網址要你開啟（Funnel is not enabled...），按住 Ctrl 點那個網址，在網頁上按 Enable，再回來這裡。
tailscale funnel --bg 8787
echo.
echo ===== 把下面這個 https://....ts.net 網址傳給 Claude =====
tailscale funnel status
echo =========================================================
goto run
:notailscale
echo 還沒裝 Tailscale：幫你打開下載頁。裝好、登入之後，把這個視窗關掉，再雙擊一次這個檔案。
start "" "https://tailscale.com/download/windows"
pause
exit /b

:run
echo.
echo [4/4] 伺服器啟動中。這個視窗要一直開著（可以縮到最小），電腦也不要睡眠。
py -3 cloud.py
echo.
echo 伺服器停止了。要重新開，再雙擊一次這個檔案。
pause
