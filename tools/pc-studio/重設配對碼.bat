@echo off
rem Warmth Studio: make a new pairing code for the studio page on this PC
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-studio.ps1" -ResetToken
