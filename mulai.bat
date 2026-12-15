@echo off
cd /d "%~dp0"
title KW - Konoha Wrestling
where node >nul 2>nul || (echo Node.js belum terpasang. Unduh di https://nodejs.org lalu jalankan lagi. & pause & exit /b 1)
if not exist node_modules call npm install
if not exist public\game.js call npm run build
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server/index.js
pause
