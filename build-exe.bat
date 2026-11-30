@echo off
setlocal
cd /d "%~dp0"
title Twitch Chat Overlay - build exe
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or is not in PATH.
  pause
  exit /b 1
)
call npm install --no-audit --no-fund
if errorlevel 1 goto fail
call npm run dist
if errorlevel 1 goto fail
echo.
echo Done. The exe is in the dist folder.
pause
exit /b 0

:fail
echo.
echo [ERROR] Build failed. Copy the text above and send it to the author.
pause
exit /b 1
