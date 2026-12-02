#Requires -Version 5.1
<#
  啟動餘溫錄音室（「啟動錄音室.bat」會呼叫這支）
    1. 確認已經安裝好
    2. 在這個視窗跑錄音室（只聽這台電腦 127.0.0.1:9011；不用任何網路設定）
    3. 打開錄音室頁面（網址帶著配對碼，頁面讀完就從網址列拿掉）
       錄音室登入過餘溫帳號的話，會自己去雲端信箱拿 iPhone 放進來的歌。關掉視窗＝停止錄音室。

  參數：-ResetToken 重設配對碼；-NoBrowser 不要打開頁面；-AtLogon 開機自動啟動用（還沒登入時才打開頁面）
#>
param([switch]$ResetToken, [switch]$NoBrowser, [switch]$AtLogon)

$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
try { $Host.UI.RawUI.WindowTitle = '餘溫錄音室' } catch { }

$App = $PSScriptRoot
$InstallDir = Split-Path -Parent $App
$py = Join-Path $InstallDir 'env\studio\Scripts\python.exe'
$server = Join-Path $App 'server.py'
$env:PYTHONIOENCODING = 'utf-8'
$env:PYTHONUTF8 = '1'
$env:PATH = (Join-Path $InstallDir 'ffmpeg') + ';' + $env:PATH

function Note([string]$t) { Write-Host $t -ForegroundColor Yellow }
function Stop-Here([string]$t) { Write-Host ''; Note $t; Read-Host '按 Enter 關閉這個視窗'; exit 1 }

if (-not (Test-Path $py) -or -not (Test-Path $server)) { Stop-Here '錄音室還沒裝好：請先執行安裝（看 README 的「第 2 步」）。' }

if ($ResetToken) {
  & $py $server --reset-token
  Write-Host '如果錄音室正開著，關掉再重新啟動，新的配對碼才會生效；錄音室頁面會請你輸入新的配對碼。'
  Read-Host '按 Enter 關閉'
  exit 0
}

$port = 9011
try {
  $c = Get-Content (Join-Path $InstallDir 'studio.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($c.port) { $port = [int]$c.port }
} catch { }

# 已經開著了：不要開第二個，打開頁面就好
$busy = $null
try { $busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue } catch { }
if ($busy) {
  Write-Host "錄音室已經開著了（埠 $port）。幫你打開錄音室頁面。"
  $tok = ((& $py $server --show-token) | Out-String).Trim()
  Start-Process "http://127.0.0.1:$port/#t=$tok"
  Start-Sleep -Seconds 3
  exit 0
}

# ---------------------------------------------------------------- 錄音室頁面（伺服器起來之後由它自己打開）
$open = @('--open')
if ($NoBrowser) { $open = @() }
elseif ($AtLogon) { $open = @('--open-if-needed') }

# ---------------------------------------------------------------- 伺服器（在這個視窗跑；關掉視窗就停）
& $py $server @open
$code = $LASTEXITCODE
if ($code -ne 0) {
  Stop-Here "錄音室停下來了（代碼 $code）。看上面的訊息；常見原因：埠 $port 被別的程式佔用、安裝不完整（重跑安裝）。"
}
