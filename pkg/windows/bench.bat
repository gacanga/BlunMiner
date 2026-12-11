@echo off
setlocal
cd /d "%~dp0"
REM Measures the hash rate of the selected GPUs for 60 seconds. Stop the miner first.
node\node.exe client.mjs bench 60 %*
echo.
pause
