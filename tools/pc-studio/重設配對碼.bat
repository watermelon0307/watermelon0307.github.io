@echo off
rem Warmth Studio: make a new pairing code (the iPhone must enter the new one)
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-studio.ps1" -ResetToken
