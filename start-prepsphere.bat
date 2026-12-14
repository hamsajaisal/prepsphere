@echo off
title PREPSPHERE — Competitive Exam Platform
echo.
echo  Starting PREPSPHERE local server...
echo  Keep this window open while using the app.
echo  Press Ctrl+C or close this window when you are done.
echo.
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo  Node.js was not found on this computer.
  echo  Please install Node.js LTS from https://nodejs.org and try again.
  pause
  exit /b 1
)
node tools\server.js
pause
