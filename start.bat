@echo off
setlocal
cd /d "%~dp0"
title Twitch Chat Overlay
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or is not in PATH.
  echo Install it from https://nodejs.org , restart the computer and run this file again.
  pause
  exit /b 1
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing components. This can take a few minutes, please wait...
  if exist node_modules rmdir /s /q node_modules
  call npm install --no-audit --no-fund > install-log.txt 2>&1
  if errorlevel 1 goto fail_install
)
if not exist "node_modules\electron\dist\electron.exe" goto fail_install
call npm start
if errorlevel 1 (
  echo.
  echo [ERROR] The program stopped with an error. Copy the text above and send it to the author.
  pause
  exit /b 1
)
exit /b 0

:fail_install
echo.
type install-log.txt
echo.
echo [ERROR] Installation failed. The details are above and in install-log.txt in this folder.
echo Send that text or file to the author.
pause
exit /b 1
