@echo off
title Roguewalker
rem Starts the Roguewalker duel test and opens it in your browser. Keep this window open while you play.
cd /d "%~dp0app"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo First start: installing packages, this takes a minute...
  call npm install --no-fund --no-audit
  if errorlevel 1 goto failed
)

rem Rebuild when the game has never been built, or when any source file is newer than the build.
set NEEDBUILD=0
if not exist dist\index.html set NEEDBUILD=1
if %NEEDBUILD%==0 (
  powershell -NoProfile -Command "$b=(Get-Item 'dist\index.html').LastWriteTime; if ((Get-ChildItem src,public,index.html,vite.config.ts -Recurse -File | Where-Object { $_.LastWriteTime -gt $b }).Count) { exit 1 }"
  if errorlevel 1 set NEEDBUILD=1
)
if %NEEDBUILD%==1 (
  echo Building the game...
  call npx vite build --logLevel warn
  if errorlevel 1 goto failed
)

node launcher\serve.mjs 8140
pause
exit /b 0

:failed
echo Something went wrong (see above).
pause
exit /b 1
