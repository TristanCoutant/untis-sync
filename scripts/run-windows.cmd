@echo off
rem Entrypoint for the Windows Task Scheduler: one sync run, output goes to logs\sync.log.
setlocal
cd /d "%~dp0.."
if not exist "logs" mkdir "logs"
echo ===== %DATE% %TIME% ===== >> "logs\sync.log"
node src\sync.js >> "logs\sync.log" 2>&1
exit /b %ERRORLEVEL%
