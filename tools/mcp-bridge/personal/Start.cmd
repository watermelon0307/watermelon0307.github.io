@echo off
setlocal
chcp 65001 >nul
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22+ from https://nodejs.org/ and reopen this window.
  pause
  exit /b 1
)
node.exe "%~dp0start.mjs"
if errorlevel 1 pause
