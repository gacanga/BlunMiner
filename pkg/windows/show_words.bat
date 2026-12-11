@echo off
setlocal
cd /d "%~dp0"
REM Shows the 9 recovery words of the miner wallet. Keep them secret and offline.
node\node.exe client.mjs words %*
echo.
pause
