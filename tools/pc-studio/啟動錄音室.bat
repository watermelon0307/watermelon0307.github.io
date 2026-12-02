@echo off
rem Warmth Studio: start the home-PC cover studio (see README.md)
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-studio.ps1" %*
if errorlevel 1 pause
