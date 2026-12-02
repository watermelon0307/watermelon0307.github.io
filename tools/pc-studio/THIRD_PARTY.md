# 錄音室用到的第三方程式與模型

**這個資料夾只有餘溫自己寫的程式。** 下面這些都是 `install.ps1` 在她的電腦上安裝時才下載的，沒有放進餘溫的倉庫，也不從餘溫的網站散布。
錄音室以「獨立的程式」（子程序）呼叫 Seed-VC、分離、RVC，不把它們的程式碼併進來。

| 名稱 | 用途 | 授權 | 從哪裡來 |
|---|---|---|---|
| Seed-VC（Plachtaa） | 歌聲換聲（44.1 kHz、F0 條件、零樣本） | **GPL-3.0** | `https://github.com/Plachtaa/seed-vc`，固定 commit `51383efd921027683c89e5348211d93ff12ac2a8` |
| Seed-VC 的模型 `DiT_seed_v2_uvit_whisper_base_f0_44k_bigvgan_pruned_ft_ema_v2.pth` | 同上 | 以原作者的 Hugging Face 頁為準（`Plachta/Seed-VC`） | Seed-VC 第一次執行時自動下載 |
| RMVPE（`lj1995/VoiceConversionWebUI` 的 `rmvpe.pt`） | 音高擷取 | 以原作者頁為準（RVC 專案為 MIT） | 同上 |
| CAM++（`funasr/campplus`） | 音色特徵 | 以原作者頁為準 | 同上 |
| BigVGAN v2 44 kHz（`nvidia/bigvgan_v2_44khz_128band_512x`） | 聲碼器 | 以 NVIDIA 頁為準（MIT） | 同上 |
| Whisper small（`openai/whisper-small`） | 內容特徵 | 以原作者頁為準（MIT） | 同上 |
| audio-separator（nomadkaraoke） | 人聲／伴奏分離 | MIT | PyPI `audio-separator[cpu]==0.48.0` |
| 分離模型 `vocals_mel_band_roformer.ckpt`（退路 `model_bs_roformer_ep_317_sdr_12.9755.ckpt`） | 同上 | 以模型原作者為準（audio-separator 的模型清單列有出處） | audio-separator 第一次執行時自動下載 |
| infer-rvc-python（R3gm） | RVC 換聲（選用，`-WithRVC`） | MIT | PyPI `infer-rvc-python==1.3.1` |
| PyTorch／torchaudio | 深度學習執行環境 | BSD-3-Clause | `https://download.pytorch.org/whl/<cu118／cu126／cu128>` |
| uv（Astral） | 安裝 Python、建虛擬環境 | MIT 或 Apache-2.0 | GitHub releases `0.13.8` |
| Python | 執行環境 | PSF | uv 管理的 CPython 3.10、3.11 |
| FFmpeg（gyan.dev essentials 版） | 解碼、切片、移調、AAC 編碼 | GPL-3.0（該版本含 GPL 元件） | `https://www.gyan.dev/ffmpeg/builds/`（退路：BtbN GitHub 版） |
| FastAPI、Starlette、uvicorn、python-multipart、numpy、soundfile、qrcode | 錄音室伺服器 | MIT／BSD／Apache-2.0 | PyPI（版本見 `requirements-server.txt`） |
| librosa、scipy、transformers、huggingface-hub、descript-audio-codec 等 | Seed-VC 需要的套件 | 各自授權（ISC、BSD、Apache-2.0、MIT…） | PyPI（版本見 `install.ps1` 的 `$SEEDVC_DEPS`） |

## 使用上的提醒

- 換聲的結果只給她自己聽：餘溫不提供分享、下載；電腦上的檔案存到 iPhone 後就刪掉。
- 參考音是用她自己做的 ElevenLabs 聲音念的。ElevenLabs 條款對「把產生的聲音拿去給其他模型當參考」的原文，這一輪沒有讀到（網站連不到）；目前的用法是只在她自己的電腦、只給自己聽。
- 市售歌只能翻唱給自己聽：送出前要勾「只供個人聆聽」。
