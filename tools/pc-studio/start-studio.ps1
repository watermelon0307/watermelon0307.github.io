#Requires -Version 5.1
<#
  啟動餘溫錄音室（「啟動錄音室.bat」會呼叫這支）
    1. 確認已經安裝好
    2. Tailscale：讀這台電腦的名字，用 tailscale serve 讓 https://<電腦名>.<tailnet>.ts.net 轉到 127.0.0.1:9011
       （只有登入同一個 Tailscale 帳號的裝置連得到；網站是 https，所以 iPhone 只能連 https 的網址）
    3. 打開配對頁（配對碼、QR 碼），然後在這個視窗跑伺服器。關掉視窗＝停止錄音室。

  參數：-ResetToken 重設配對碼；-NoBrowser 不要自動打開配對頁（開機自動啟動時用）
#>
param([switch]$ResetToken, [switch]$NoBrowser)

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
  Write-Host '如果錄音室正開著，關掉再重新啟動，新的配對碼才會生效。'
  Read-Host '按 Enter 關閉'
  exit 0
}

$port = 9011
try {
  $c = Get-Content (Join-Path $InstallDir 'studio.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($c.port) { $port = [int]$c.port }
} catch { }

# 已經開著了：不要開第二個，打開配對頁就好
$busy = $null
try { $busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue } catch { }
if ($busy) {
  Write-Host "錄音室已經開著了（埠 $port）。幫你打開配對頁。"
  Start-Process "http://127.0.0.1:$port/"
  Start-Sleep -Seconds 3
  exit 0
}

# ---------------------------------------------------------------- Tailscale
$ts = $null
foreach ($p in @((Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'), (Join-Path ${env:ProgramFiles(x86)} 'Tailscale\tailscale.exe'))) {
  if ($p -and (Test-Path $p)) { $ts = $p; break }
}
if (-not $ts) { $cmd = Get-Command tailscale -ErrorAction SilentlyContinue; if ($cmd) { $ts = $cmd.Source } }

$public = ''
if (-not $ts) {
  Note '這台電腦沒有 Tailscale：iPhone 會連不到錄音室。到 https://tailscale.com/download/windows 安裝，用跟 iPhone 同一個帳號登入。'
} else {
  $st = $null
  try { $st = ((& $ts status --json 2>$null) | Out-String) | ConvertFrom-Json } catch { }
  if (-not $st -or $st.BackendState -ne 'Running') {
    Note 'Tailscale 沒有連上：點螢幕右下角的 Tailscale 圖示 → Log in（或 Connect），用跟 iPhone 同一個帳號。連上之後關掉這個視窗、重新啟動錄音室。'
  } else {
    $dns = ([string]$st.Self.DNSName).TrimEnd('.')
    if ($dns) { $public = "https://$dns" }
    $cur = ((& $ts serve status 2>&1) | Out-String)
    if ($cur -notmatch "127\.0\.0\.1:$port" -and $cur -notmatch "localhost:$port") {
      Write-Host '設定 Tailscale 的 https 網址（tailscale serve）……'
      $out = Join-Path $env:TEMP 'warmth-ts-serve.out.txt'
      $err = Join-Path $env:TEMP 'warmth-ts-serve.err.txt'
      Remove-Item -Force $out, $err -ErrorAction SilentlyContinue
      $proc = Start-Process -FilePath $ts -ArgumentList @('serve', '--bg', "$port") -NoNewWindow -PassThru -RedirectStandardOutput $out -RedirectStandardError $err
      $done = $proc.WaitForExit(20000)
      $txt = ''
      foreach ($f in @($out, $err)) { if (Test-Path $f) { $txt += [string](Get-Content $f -Raw -ErrorAction SilentlyContinue) } }
      if (-not $done) {
        $m = [regex]::Match($txt, 'https://login\.tailscale\.com/\S+')
        if ($m.Success) {
          Note '第一次要在 Tailscale 網站按一下「啟用」（讓這台電腦有 https 網址）。已經幫你打開那一頁，按好之後這裡會自己繼續。'
          Start-Process $m.Value
          $done = $proc.WaitForExit(300000)
        }
      }
      if (-not $done) {
        try { $proc.Kill() } catch { }
        Note "tailscale serve 沒有完成，iPhone 可能連不到。訊息：$txt"
        $public = ''
      } elseif ($proc.ExitCode -ne 0) {
        Note "tailscale serve 失敗：$txt"
        Note '常見原因：Tailscale 管理頁（https://login.tailscale.com/admin/dns）的 MagicDNS 或 HTTPS Certificates 沒有打開。'
        $public = ''
      } else {
        Write-Host "好了：$public"
      }
    }
  }
}
if ($public) { $env:STUDIO_PUBLIC_URL = $public }

# ---------------------------------------------------------------- 配對頁（伺服器起來之後才開）
if (-not $NoBrowser) {
  Start-Job -ScriptBlock {
    param($u)
    for ($i = 0; $i -lt 60; $i++) {
      try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 -Uri $u | Out-Null; Start-Process $u; return } catch { Start-Sleep -Milliseconds 500 }
    }
  } -ArgumentList "http://127.0.0.1:$port/" | Out-Null
}

# ---------------------------------------------------------------- 伺服器（在這個視窗跑；關掉視窗就停）
& $py $server
$code = $LASTEXITCODE
if ($code -ne 0) {
  Stop-Here "錄音室停下來了（代碼 $code）。看上面的訊息；常見原因：埠 $port 被別的程式佔用、安裝不完整（重跑安裝）。"
}
