@echo off
REM Double-click to start BookVault. Keep this window open while you use the app.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies, first run only...
  call npm install || goto :fail
)
echo Building the app (picks up any code changes)...
call npm run build || goto :fail
echo.
echo BookVault is starting. Open on this PC:  http://localhost:3000
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=*" %%b in ("%%a") do echo On your phone/tablet (same Wi-Fi):  http://%%b:3000
echo.
call npm run start
goto :eof

:fail
echo Something went wrong. See the messages above.
pause
