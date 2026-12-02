#Requires -Version 5.1
<#
  餘溫 WARMTH · 家裡電腦錄音室　一鍵安裝（Windows 10／11＋NVIDIA 顯示卡）

  做的事（全部裝在 %LOCALAPPDATA%\WarmthStudio，不需要系統管理員、不改系統的 Python）：
    1. 檢查 Windows、NVIDIA 驅動與 CUDA 版本、硬碟空間
    2. 放好錄音室的程式（從同一個資料夾，或從 https://watermelon0307.github.io/tools/pc-studio/ 下載）
    3. 下載 uv（Python 安裝工具，MIT／Apache-2.0）、ffmpeg（gyan.dev 的 Windows 版，GPL）
    4. 用 uv 裝 Python 3.11／3.10，建三個虛擬環境：
         studio ：錄音室伺服器＋人聲分離（audio-separator，MIT）＋PyTorch（配合你的顯示卡）
         seedvc ：Seed-VC 歌聲換聲（GPL-3.0，從 GitHub 下載固定版本，不在餘溫的倉庫裡）
         rvc    ：RVC 換聲（選用，加 -WithRVC；infer-rvc-python，MIT）
    5. 下載模型並各試跑一次（第一次要下載好幾 GB）
    6. 雲端信箱：不用任何網路設定（不用 Tailscale）。第一次啟動時在錄音室頁面用餘溫的帳號登入一次，
       之後電腦一開機，錄音室就自己去她 Supabase 裡的信箱拿 iPhone 放進來的歌
    7. 桌面捷徑「餘溫錄音室」；要的話也可以開機自動啟動

  用法（在 PowerShell 裡）：
    powershell -NoProfile -ExecutionPolicy Bypass -File install.ps1 [-WithRVC] [-Autostart] [-NoAutostart] [-SkipModels] [-AllowCPU]
  重跑一次就是「修復／更新」：已經裝好的部分會跳過。
#>
param(
  [switch]$WithRVC,
  [switch]$Autostart,
  [switch]$NoAutostart,
  [switch]$SkipModels,
  [switch]$AllowCPU,
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'WarmthStudio'),
  [string]$Source = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
$Host.UI.RawUI.WindowTitle = '安裝餘溫錄音室'

# ---------------------------------------------------------------- 固定版本（改版本只改這裡）
$SITE          = 'https://watermelon0307.github.io/tools/pc-studio'
$UV_VERSION    = '0.13.8'
$UV_ZIP        = "https://github.com/astral-sh/uv/releases/download/$UV_VERSION/uv-x86_64-pc-windows-msvc.zip"
$UV_SHA256     = '529e78a9cec6cd7e3e014f7ecd8bda0c113969d4ed0f2efeedb85c30943325b8'   # 官方 release 附的 .sha256（12/02 核對）
$FFMPEG_ZIP    = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'
$FFMPEG_ZIP2   = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip'
$SEEDVC_COMMIT = '51383efd921027683c89e5348211d93ff12ac2a8'
$SEEDVC_ZIP    = "https://github.com/Plachtaa/seed-vc/archive/$SEEDVC_COMMIT.zip"
$SEEDVC_INFER_SHA256 = '58f97976804a8eb8bb4d33e73beeab792f86a5ab2ca83c1319a23da1e71e80a6'   # 這個 commit 的 inference.py（GitHub 的 zip 本身不保證每次一樣，所以核對裡面的主程式）
$TORCH         = '2.7.1'
$TORCHVISION   = '0.22.1'
$SEPARATOR     = 'audio-separator[cpu]==0.48.0'
$RVC_PKG       = 'infer-rvc-python==1.3.1'
$SEEDVC_DEPS   = @('scipy==1.13.1', 'librosa==0.10.2', 'huggingface-hub>=0.28.1,<1.0', 'munch==4.0.0', 'einops==0.8.0',
                   'descript-audio-codec==1.0.0', 'transformers==4.46.3', 'soundfile==0.12.1', 'numpy==1.26.4',
                   'hydra-core==1.3.2', 'pyyaml', 'python-dotenv', 'matplotlib', 'tqdm', 'pydub==0.25.1')
$BAT_START     = "$([char]0x555F)$([char]0x52D5)$([char]0x9304)$([char]0x97F3)$([char]0x5BA4).bat"   # 啟動錄音室.bat
$BAT_RESET     = "$([char]0x91CD)$([char]0x8A2D)$([char]0x914D)$([char]0x5C0D)$([char]0x78BC).bat"   # 重設配對碼.bat
# （.bat 檔名用字碼寫，避免不同語系的 Windows 讀錯檔名）
$APP_FILES     = @('server.py', 'pipeline.py', 'cloudbox.py', 'requirements-server.txt', 'start-studio.ps1', 'README.md', 'THIRD_PARTY.md',
                   'engines/separate.py', 'engines/rvc_convert.py', 'engines/fake.py',
                   'web/index.html', 'web/app.js', 'web/app.css', 'web/favicon.svg', $BAT_START, $BAT_RESET)

$App    = Join-Path $InstallDir 'app'
$Bin    = Join-Path $InstallDir 'bin'
$Envs   = Join-Path $InstallDir 'env'
$SeedVC = Join-Path $InstallDir 'seed-vc'
$FFDir  = Join-Path $InstallDir 'ffmpeg'
$Log    = Join-Path $InstallDir 'install-log.txt'

New-Item -ItemType Directory -Force -Path $InstallDir, $App, $Bin, $Envs | Out-Null
try { Start-Transcript -Path $Log -Force | Out-Null } catch { }

function Say([string]$t) { Write-Host $t }
function Step([string]$n, [string]$t) { Write-Host ''; Write-Host "[$n] $t" -ForegroundColor Cyan }
function Good([string]$t) { Write-Host "    好了：$t" -ForegroundColor Green }
function Warn([string]$t) { Write-Host "    注意：$t" -ForegroundColor Yellow }
function Quit([string]$t) {
  Write-Host ''
  Write-Host "沒有裝完：$t" -ForegroundColor Red
  Write-Host "完整紀錄在：$Log"
  try { Stop-Transcript | Out-Null } catch { }
  Read-Host '按 Enter 關閉這個視窗'
  exit 1
}

function Fetch([string]$url, [string]$out) {
  $dir = Split-Path -Parent $out
  if ($dir) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $curl = Join-Path $env:SystemRoot 'System32\curl.exe'
  if (Test-Path $curl) {
    & $curl -fL --retry 3 --retry-delay 2 -o $out $url
    if ($LASTEXITCODE -eq 0 -and (Test-Path $out)) { return }
  }
  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $out
}

# 下載的檔案核對 SHA-256（不一樣就不用）
function HashOf([string]$file) { return (Get-FileHash -Algorithm SHA256 -Path $file).Hash.ToLowerInvariant() }
function HashOk([string]$file, [string]$want) { return ((HashOf $file) -eq $want.ToLowerInvariant()) }
# 從同一個來源附的 .sha256 清單找這個檔的雜湊（找不到回空字串）
function ListedHash([string]$listUrl, [string]$name) {
  $tmpList = Join-Path $env:TEMP 'warmth-sha256.txt'
  try { Fetch $listUrl $tmpList } catch { return '' }
  foreach ($line in (Get-Content $tmpList)) {
    $parts = ($line.Trim() -split '\s+')
    if ($parts.Count -ge 1 -and $parts[0] -match '^[0-9a-fA-F]{64}$' -and ($parts.Count -eq 1 -or $parts[-1].TrimStart('*') -eq $name)) { return $parts[0].ToLowerInvariant() }
  }
  return ''
}

function Run([string]$what, [string]$exe, [string[]]$argv) {
  & $exe @argv
  if ($LASTEXITCODE -ne 0) { Quit "$what 失敗（代碼 $LASTEXITCODE）。網路不穩的話，重新執行一次安裝就會從斷掉的地方接著裝。" }
}

Say ''
Say '  餘溫錄音室　安裝'
Say '  ─────────────────────────────────────────────'
Say "  安裝位置：$InstallDir"
Say '  第一次大約要下載 8–12 GB，視網路速度要 20 分鐘到 1 小時。中途可以去做別的事，不要關這個視窗。'

# ---------------------------------------------------------------- 1. 檢查電腦
Step '1/8' '檢查這台電腦'
if (-not [Environment]::Is64BitOperatingSystem) { Quit '需要 64 位元的 Windows 10 或 11。' }
$os = [Environment]::OSVersion.Version
if ($os.Major -lt 10) { Quit '需要 Windows 10 或 11。' }
Good ("Windows " + $os.ToString())

$drive = (Get-Item $InstallDir).PSDrive
$freeGB = [math]::Floor($drive.Free / 1GB)
if ($freeGB -lt 15) { Quit "硬碟 $($drive.Name): 只剩 $freeGB GB，至少要 15 GB（建議 25 GB）。清出空間再重新執行。" }
Good "硬碟 $($drive.Name): 還有 $freeGB GB"

$smi = $null
foreach ($p in @((Join-Path $env:SystemRoot 'System32\nvidia-smi.exe'), 'C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe')) {
  if (Test-Path $p) { $smi = $p; break }
}
if (-not $smi) { $c = Get-Command nvidia-smi -ErrorAction SilentlyContinue; if ($c) { $smi = $c.Source } }

$torchIndex = 'cpu'
$vramMB = 0
$gpuName = ''
if ($smi) {
  $line = (& $smi --query-gpu=name,memory.total,driver_version,compute_cap --format=csv,noheader,nounits 2>$null | Select-Object -First 1)
  if (-not $line) { $line = (& $smi --query-gpu=name,memory.total,driver_version --format=csv,noheader,nounits 2>$null | Select-Object -First 1) }
  $head = (& $smi 2>$null) -join "`n"
  $parts = @()
  if ($line) { $parts = $line.Split(',') | ForEach-Object { $_.Trim() } }
  $gpuName = if ($parts.Count -gt 0) { $parts[0] } else { 'NVIDIA' }
  $vramMB = if ($parts.Count -gt 1) { [int][double]$parts[1] } else { 0 }
  $driver = if ($parts.Count -gt 2) { $parts[2] } else { '?' }
  $cc = 0.0
  if ($parts.Count -gt 3) { [double]::TryParse($parts[3], [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$cc) | Out-Null }
  $cuda = [version]'0.0'
  if ($head -match 'CUDA Version:\s*([\d.]+)') { $cuda = [version]$Matches[1] }
  Good "顯示卡 $gpuName（$([math]::Round($vramMB / 1024, 1)) GB），驅動 $driver，最高支援 CUDA $cuda"
  if ($cc -ge 12.0) {
    if ($cuda -lt [version]'12.8') { Quit '你的顯示卡是 RTX 50 系列，驅動要更新到支援 CUDA 12.8 以上的版本：到 https://www.nvidia.com/zh-tw/drivers/ 下載最新的 Game Ready 或 Studio 驅動，裝好重開機再執行一次。' }
    $torchIndex = 'cu128'
  } elseif ($cuda -ge [version]'12.6') {
    $torchIndex = 'cu126'
  } elseif ($cuda -ge [version]'11.8') {
    $torchIndex = 'cu118'
    Warn '顯示卡驅動有點舊，先用 CUDA 11.8 版；之後更新驅動、重跑安裝會比較快。'
  } else {
    Quit '顯示卡驅動太舊（CUDA 低於 11.8）：到 https://www.nvidia.com/zh-tw/drivers/ 更新驅動，重開機再執行一次。'
  }
  if ($vramMB -gt 0 -and $vramMB -lt 4000) { Warn '顯示卡記憶體不到 4 GB，換聲可能會失敗；錄音室會自動用「省記憶體」模式。' }
} else {
  if (-not $AllowCPU) { Quit '找不到 NVIDIA 顯示卡的驅動（nvidia-smi）。請到 https://www.nvidia.com/zh-tw/drivers/ 安裝驅動，重開機再執行一次。沒有 NVIDIA 顯示卡也想試（會非常慢），可以加 -AllowCPU。' }
  Warn '沒有 NVIDIA 顯示卡：用 CPU 跑，一首歌可能要做很久。'
}

# ---------------------------------------------------------------- 2. 程式檔
Step '2/8' '放好錄音室的程式'
if (-not $Source) { $Source = $PSScriptRoot }
$local = $Source -and (Test-Path (Join-Path $Source 'server.py')) -and ((Resolve-Path $Source).Path -ne (Resolve-Path $App).Path)
foreach ($f in $APP_FILES) {
  $dst = Join-Path $App ($f -replace '/', '\')
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dst) | Out-Null
  if ($local) {
    $src = Join-Path $Source ($f -replace '/', '\')
    if (Test-Path $src) { Copy-Item -Force $src $dst; continue }
  }
  $url = $SITE + '/' + (($f.Split('/') | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/')
  try { Fetch $url $dst } catch { Quit "下載 $f 失敗：$($_.Exception.Message)" }
}
# 自己也放一份，之後可以從 app 資料夾重跑安裝（修復）
if ($PSCommandPath -and (Test-Path $PSCommandPath)) {
  $me = Join-Path $App 'install.ps1'
  if ((Resolve-Path $PSCommandPath).Path -ne $me) { Copy-Item -Force $PSCommandPath $me }
}
Good "程式放在 $App"

# ---------------------------------------------------------------- 3. uv、ffmpeg
Step '3/8' '下載工具（uv、ffmpeg）'
$uv = Join-Path $Bin 'uv.exe'
$uvOk = $false
if (Test-Path $uv) { $v = (& $uv --version 2>$null); if ($v -match [regex]::Escape($UV_VERSION)) { $uvOk = $true } }
if (-not $uvOk) {
  $zip = Join-Path $env:TEMP "uv-$UV_VERSION.zip"
  try { Fetch $UV_ZIP $zip } catch { Quit "下載 uv 失敗：$($_.Exception.Message)。網路不穩的話，重新執行一次安裝。" }
  if (-not (HashOk $zip $UV_SHA256)) {
    Remove-Item -Force $zip -ErrorAction SilentlyContinue
    Quit '下載的 uv 跟官方公布的檔案對不上（可能下載壞了）。重新執行一次安裝；一直這樣的話，把 install-log.txt 傳給 Claude。'
  }
  $tmp = Join-Path $env:TEMP "uv-$UV_VERSION"
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  Expand-Archive -Force $zip $tmp
  $found = Get-ChildItem -Recurse -Path $tmp -Filter 'uv.exe' | Select-Object -First 1
  if ($found) { Copy-Item -Force $found.FullName $uv }
  Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
}
if (-not (Test-Path $uv)) { Quit '找不到 uv.exe。' }
Good ("uv " + ((& $uv --version) -replace '^uv\s+', ''))

$ffmpeg = Join-Path $FFDir 'ffmpeg.exe'
if (-not (Test-Path $ffmpeg)) {
  $sys = Get-Command ffmpeg -ErrorAction SilentlyContinue
  if ($sys) {
    New-Item -ItemType Directory -Force -Path $FFDir | Out-Null
    Copy-Item -Force $sys.Source $ffmpeg
    $probe = Join-Path (Split-Path -Parent $sys.Source) 'ffprobe.exe'
    if (Test-Path $probe) { Copy-Item -Force $probe (Join-Path $FFDir 'ffprobe.exe') }
  } else {
    $zip = Join-Path $env:TEMP 'warmth-ffmpeg.zip'
    # ffmpeg 兩個來源都是「最新版」，沒辦法事先寫死雜湊：改成跟來源自己附的 .sha256 核對（防下載壞掉）
    $ffOk = $false
    try {
      Fetch $FFMPEG_ZIP $zip
      $want = ListedHash ($FFMPEG_ZIP + '.sha256') 'ffmpeg-release-essentials.zip'
      if (-not $want) { Warn 'gyan.dev 沒有附核對碼，這個 ffmpeg 沒有核對。'; $ffOk = $true }
      elseif (HashOk $zip $want) { $ffOk = $true }
      else { Warn 'gyan.dev 的 ffmpeg 跟它附的核對碼對不上，改從 GitHub 下載。' }
    } catch { Warn 'gyan.dev 下載失敗，改從 GitHub 下載。' }
    if (-not $ffOk) {
      try { Fetch $FFMPEG_ZIP2 $zip } catch { Quit "下載 ffmpeg 失敗：$($_.Exception.Message)" }
      $want = ListedHash 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/checksums.sha256' 'ffmpeg-master-latest-win64-gpl.zip'
      if ($want -and -not (HashOk $zip $want)) { Remove-Item -Force $zip -ErrorAction SilentlyContinue; Quit '下載的 ffmpeg 跟 GitHub 附的核對碼對不上（可能下載壞了）。重新執行一次安裝。' }
      if (-not $want) { Warn 'GitHub 的 ffmpeg 沒拿到核對碼，這個 ffmpeg 沒有核對。' }
    }
    $tmp = Join-Path $env:TEMP 'warmth-ffmpeg'
    if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
    Expand-Archive -Force $zip $tmp
    New-Item -ItemType Directory -Force -Path $FFDir | Out-Null
    foreach ($n in @('ffmpeg.exe', 'ffprobe.exe')) {
      $f = Get-ChildItem -Recurse -Path $tmp -Filter $n | Select-Object -First 1
      if ($f) { Copy-Item -Force $f.FullName (Join-Path $FFDir $n) }
    }
    Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
  }
}
if (-not (Test-Path $ffmpeg)) { Quit '找不到 ffmpeg.exe。' }
Good 'ffmpeg'
$env:PATH = "$FFDir;$Bin;$env:PATH"

# ---------------------------------------------------------------- 4. Python 與虛擬環境
$env:UV_PYTHON_INSTALL_DIR = Join-Path $InstallDir 'python'
$env:UV_CACHE_DIR = Join-Path $InstallDir 'cache\uv'
$env:UV_LINK_MODE = 'copy'
$torchUrl = "https://download.pytorch.org/whl/$torchIndex"

function MakeEnv([string]$name, [string]$pyver) {
  $dir = Join-Path $Envs $name
  $py = Join-Path $dir 'Scripts\python.exe'
  if (-not (Test-Path $py)) { Run "建立 $name 環境" $uv @('venv', '--python', $pyver, $dir) }
  return $py
}
function TorchOk([string]$py) {
  $out = (& $py -c "import torch,sys; print(torch.__version__, torch.cuda.is_available())" 2>$null)
  return $out
}

Step '4/8' '裝 Python 與錄音室伺服器（studio 環境）'
Run '下載 Python' $uv @('python', 'install', '3.11', '3.10')
$pyStudio = MakeEnv 'studio' '3.11'
Run '安裝伺服器套件' $uv @('pip', 'install', '--python', $pyStudio, '-r', (Join-Path $App 'requirements-server.txt'))
Say "    安裝 PyTorch $TORCH（$torchIndex，約 2.5 GB）……"
Run '安裝 PyTorch' $uv @('pip', 'install', '--python', $pyStudio, "torch==$TORCH", "torchaudio==$TORCH", '--index-url', $torchUrl)
Run '安裝人聲分離' $uv @('pip', 'install', '--python', $pyStudio, $SEPARATOR)
$t = TorchOk $pyStudio
if ($torchIndex -ne 'cpu' -and $t -notmatch 'True') { Warn "PyTorch 看不到顯示卡（$t）。通常是驅動要更新；先繼續裝。" } else { Good "PyTorch $t" }

# ---------------------------------------------------------------- 5. Seed-VC
Step '5/8' '裝 Seed-VC 歌聲換聲（seedvc 環境）'
$svInfer = Join-Path $SeedVC 'inference.py'
$stamp = Join-Path $SeedVC '.warmth-commit'
$have = ''
if (Test-Path $stamp) { $have = (Get-Content $stamp -Raw).Trim() }
if (-not (Test-Path $svInfer) -or $have -ne $SEEDVC_COMMIT) {
  $zip = Join-Path $env:TEMP 'warmth-seedvc.zip'
  try { Fetch $SEEDVC_ZIP $zip } catch { Quit "下載 Seed-VC 失敗：$($_.Exception.Message)" }
  $tmp = Join-Path $env:TEMP 'warmth-seedvc'
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  Expand-Archive -Force $zip $tmp
  $inner = Get-ChildItem -Path $tmp -Directory | Select-Object -First 1
  $innerInfer = Join-Path $inner.FullName 'inference.py'
  if (-not (Test-Path $innerInfer) -or -not (HashOk $innerInfer $SEEDVC_INFER_SHA256)) {
    Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
    Quit '下載的 Seed-VC 跟指定的版本對不上（可能下載壞了）。重新執行一次安裝；一直這樣的話，把 install-log.txt 傳給 Claude。'
  }
  # 保留已經下載的模型（checkpoints），只換程式
  $keep = Join-Path $SeedVC 'checkpoints'
  $keepTmp = Join-Path $InstallDir 'checkpoints.keep'
  if (Test-Path $keep) { Move-Item -Force $keep $keepTmp }
  if (Test-Path $SeedVC) { Remove-Item -Recurse -Force $SeedVC }
  Move-Item $inner.FullName $SeedVC
  if (Test-Path $keepTmp) { Move-Item -Force $keepTmp $keep }
  Set-Content -Path $stamp -Value $SEEDVC_COMMIT -Encoding ASCII
  Remove-Item -Recurse -Force $tmp, $zip -ErrorAction SilentlyContinue
}
Good "Seed-VC（$($SEEDVC_COMMIT.Substring(0, 7))，GPL-3.0）放在 $SeedVC"
$pySeed = MakeEnv 'seedvc' '3.10'
Say "    安裝 PyTorch $TORCH……"
Run '安裝 PyTorch（Seed-VC）' $uv @('pip', 'install', '--python', $pySeed, "torch==$TORCH", "torchaudio==$TORCH", '--index-url', $torchUrl)
Run '安裝 Seed-VC 需要的套件' $uv (@('pip', 'install', '--python', $pySeed) + $SEEDVC_DEPS)

# ---------------------------------------------------------------- 6. RVC（選用）
$pyRvc = ''
Step '6/8' 'RVC（選用）'
if ($WithRVC) {
  try {
    $pyRvc = MakeEnv 'rvc' '3.10'
    Run '安裝 PyTorch（RVC）' $uv @('pip', 'install', '--python', $pyRvc, "torch==$TORCH", "torchaudio==$TORCH", "torchvision==$TORCHVISION", '--index-url', $torchUrl)
    & $uv pip install --python $pyRvc 'setuptools<=80.6.0' $RVC_PKG 'soundfile'
    if ($LASTEXITCODE -ne 0) { throw "infer-rvc-python 裝不起來（代碼 $LASTEXITCODE）" }
    New-Item -ItemType Directory -Force -Path (Join-Path $InstallDir 'rvc-models') | Out-Null
    Good "RVC 裝好了。模型放在 $(Join-Path $InstallDir 'rvc-models')\<名字>\（一個 .pth，可以再加一個 .index）"
  } catch {
    $pyRvc = ''
    Warn "RVC 沒裝起來（不影響 Seed-VC）：$($_.Exception.Message)"
  }
} else {
  Say '    跳過（要用自己的 RVC 模型時，重新執行安裝並加上 -WithRVC）。'
}

# ---------------------------------------------------------------- 設定檔
$cfgPath = Join-Path $InstallDir 'studio.json'
$cfg = @{}
if (Test-Path $cfgPath) {
  try { $old = Get-Content $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json; foreach ($p in $old.PSObject.Properties) { $cfg[$p.Name] = $p.Value } } catch { }
}
$cfg['engine'] = 'real'
$cfg['python_sep'] = $pyStudio
$cfg['python_svc'] = $pySeed
$cfg['seedvc_dir'] = $SeedVC
$cfg['ffmpeg'] = $ffmpeg
if ($pyRvc) { $cfg['python_rvc'] = $pyRvc } elseif ($cfg.ContainsKey('python_rvc') -and -not (Test-Path ([string]$cfg['python_rvc']))) { $cfg.Remove('python_rvc') }
if (-not $cfg.ContainsKey('port')) { $cfg['port'] = 9011 }
if (-not $cfg.ContainsKey('low_vram')) { $cfg['low_vram'] = 'auto' }
$json = $cfg | ConvertTo-Json -Depth 4
[System.IO.File]::WriteAllText($cfgPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Good "設定寫在 $cfgPath"

# ---------------------------------------------------------------- 7. 模型
Step '7/8' '下載模型並試跑'
if ($SkipModels) {
  Warn '跳過（-SkipModels）。之後重跑安裝就會補下載。'
} else {
  Say '    第一次要下載分離模型（約 0.9 GB）與 Seed-VC 的模型（約 2–3 GB），請耐心等。'
  $env:PYTHONIOENCODING = 'utf-8'
  & $pyStudio (Join-Path $App 'server.py') --prepare
  if ($LASTEXITCODE -ne 0) { Warn '有模型沒有準備好（看上面的訊息）。網路問題的話，重新執行安裝就會接著下載。' } else { Good '模型都準備好了' }
}

# ---------------------------------------------------------------- 8. 捷徑
Step '8/8' '捷徑'
Say '    不用設定網路：錄音室只聽這台電腦（127.0.0.1），跟 iPhone 之間經過你自己 Supabase 的雲端信箱。'
$desk = [Environment]::GetFolderPath('Desktop')
$bat = Join-Path $App $BAT_START
$shell = New-Object -ComObject WScript.Shell
$lnkName = "$([char]0x9918)$([char]0x6EAB)$([char]0x9304)$([char]0x97F3)$([char]0x5BA4).lnk"   # 餘溫錄音室.lnk
$lnk = $shell.CreateShortcut((Join-Path $desk $lnkName))
$lnk.TargetPath = $bat
$lnk.WorkingDirectory = $App
$lnk.Description = 'Warmth Studio'
$lnk.Save()
Good "桌面多了一個「$($lnkName -replace '\.lnk$', '')」"

$startup = [Environment]::GetFolderPath('Startup')
$auto = Join-Path $startup $lnkName
$want = $false
if ($Autostart) { $want = $true }
elseif (-not $NoAutostart) {
  $ans = Read-Host '要不要開機後自動啟動錄音室？（輸入 Y 再按 Enter＝要；直接按 Enter＝不要）'
  $want = ($ans -match '^[Yy]')
}
if ($want) {
  $l2 = $shell.CreateShortcut($auto)
  $l2.TargetPath = $bat
  $l2.WorkingDirectory = $App
  $l2.Arguments = '-AtLogon'
  $l2.WindowStyle = 7
  $l2.Save()
  Good '開機後會自動啟動（縮小在工作列；還沒登入時才會打開錄音室頁面）'
} elseif (Test-Path $auto) {
  Remove-Item -Force $auto
  Say '    已經取消開機自動啟動。'
}

Say ''
Say '  ─────────────────────────────────────────────'
Say '  裝好了。'
Say "  ・雙擊桌面的「$($lnkName -replace '\.lnk$', '')」啟動；瀏覽器會打開錄音室頁面。"
Say '  ・第一次：在頁面右邊「雲端信箱」用餘溫的帳號登入一次（跟 iPhone 上同一個帳號）。'
Say '  ・之後只要電腦開機、錄音室開著，iPhone 放進信箱的歌就會自己拿來做。'
Say "  ・安裝紀錄：$Log"
try { Stop-Transcript | Out-Null } catch { }
$go = Read-Host '現在就啟動錄音室嗎？（直接按 Enter＝好；輸入 N＝先不要）'
if ($go -notmatch '^[Nn]') { Start-Process -FilePath $bat -WorkingDirectory $App }
