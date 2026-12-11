@echo off
setlocal
cd /d "%~dp0"
REM Checks every selected GPU against the CPU reference (takes a few seconds).
node\node.exe client.mjs test %*
echo.
pause
