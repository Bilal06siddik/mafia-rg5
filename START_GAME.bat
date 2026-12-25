@echo off
setlocal
cd /d "%~dp0"
echo.
echo   MAFIA RG5
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 22 LTS from nodejs.org first.
  pause
  exit /b 1
)
rem Installs on the first start, and again when an update needs new packages.
call npm ls --depth=0 >nul 2>nul
if errorlevel 1 (
  echo Installing what the game needs. This can take a few minutes...
  call npm install
  if errorlevel 1 (
    echo Installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo Building and starting the game. Keep this window open while you play.
start "" /min cmd /c "timeout /t 12 >nul & start http://localhost:3001"
call npm run play
pause
