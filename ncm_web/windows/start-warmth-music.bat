@echo off
chcp 65001 >nul
title 餘溫音樂伺服器
setlocal
rem 餘溫「網易雲音樂」伺服器：放在家裡的 Windows 電腦，用 Tailscale Funnel 開公開網址，大家都能掃碼登入
rem 雙擊執行。視窗要一直開著（可以縮到最小）；關掉視窗＝伺服器停止
rem
rem 固定版本（2026-12-09 審計 M12）：只下載下面這一個 commit 的 server.py、cloud.py，而且比對 SHA-256，對不上就不用。
rem 以前每次啟動都抓 main 的最新版直接執行：任何能推上 main 的人都能在這台電腦上跑程式。
rem 要更新伺服器程式：把 REV 換成新的 commit、兩個 SHA 換成那個 commit 的檔案雜湊（算法見 ncm_web/README.md「家裡的 Windows 電腦」），
rem 再把這個檔案換到家裡那台電腦上。
set "REV=ffb7060c262dc198c9bb3da31250b9d10177e113"
set "SHA_SERVER=be60dccf70ed5027f5414901e9bec22b922ed6c53798b9936933ffd30779aa46"
set "SHA_CLOUD=aaca362c5369c0b4c6bbed4359c6e12ceae08113db9ec76671edb36ccbe8439a"
set "RAW=https://raw.githubusercontent.com/watermelon0307/watermelon0307.github.io/%REV%/ncm_web"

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
call :verify server.py %SHA_SERVER%
if errorlevel 1 goto fetch
call :verify cloud.py %SHA_CLOUD%
if errorlevel 1 goto fetch
echo [2/4] 伺服器程式已經是固定的版本（%REV:~0,7%），不用重新下載。
goto keys
:fetch
echo [2/4] 下載固定版本的伺服器程式（%REV:~0,7%）...
curl.exe -fsSL -o server.py.new "%RAW%/server.py"
if errorlevel 1 goto dlfail
curl.exe -fsSL -o cloud.py.new "%RAW%/cloud.py"
if errorlevel 1 goto dlfail
call :verify server.py.new %SHA_SERVER%
if errorlevel 1 goto badhash
call :verify cloud.py.new %SHA_CLOUD%
if errorlevel 1 goto badhash
move /y server.py.new server.py >nul
move /y cloud.py.new cloud.py >nul
goto keys
:badhash
del /q server.py.new cloud.py.new 2>nul
echo 下載到的檔案跟這個啟動檔記的雜湊對不上，不使用（可能被改過，或啟動檔記錯了版本）。
goto useold
:dlfail
del /q server.py.new cloud.py.new 2>nul
echo 下載失敗。
:useold
if exist server.py if exist cloud.py goto keysold
echo 這台電腦也沒有之前下載的版本：請確認有連上網路，再雙擊一次；一直不行就把這個畫面傳給 Claude。
pause
exit /b
:keysold
echo 先用上次下載的版本（這一份沒有比對過雜湊）。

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
exit /b

:verify
rem %1＝檔名、%2＝應該要的 SHA-256；對得上回 0，否則回 1（用 Windows 內建的 PowerShell Get-FileHash 算）
if not exist "%~1" exit /b 1
set "GOT="
for /f "usebackq delims=" %%h in (`powershell -NoProfile -NonInteractive -Command "(Get-FileHash -Algorithm SHA256 -LiteralPath '%~1').Hash"`) do set "GOT=%%h"
if /i "%GOT%"=="%~2" exit /b 0
exit /b 1
