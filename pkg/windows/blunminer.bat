@echo off
setlocal
cd /d "%~dp0"
title BlunMiner - Blokun (BLUN) GPU miner
REM BlunMiner - solo GPU miner for Blokun (BLUN). Settings: config.txt
REM Close this window (or press Ctrl+C) to stop.
:loop
node\node.exe client.mjs mine %*
echo.
echo The miner stopped. Restarting in 15 seconds - close this window to quit.
timeout /t 15 /nobreak >nul
goto loop
