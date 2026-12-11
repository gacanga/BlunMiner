@echo off
setlocal
cd /d "%~dp0"
REM Balance of the miner wallet (from the local chain cache).
node\node.exe client.mjs balance %*
echo.
pause
