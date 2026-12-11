@echo off
setlocal
cd /d "%~dp0"
REM Lists the NVIDIA GPUs (numbers to use in config.txt, gpus = ...).
node\node.exe client.mjs list %*
echo.
pause
