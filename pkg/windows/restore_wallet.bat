@echo off
setlocal
cd /d "%~dp0"
REM Replaces the miner wallet by one restored from 9 recovery words.
node\node.exe client.mjs restore %*
echo.
pause
