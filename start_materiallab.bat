@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js to run the MaterialLab launcher.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  if not exist "node_modules\vite\bin\vite.js" (
    echo The static build is missing. Run npm ci and npm run build first.
    pause
    exit /b 1
  )
  call npm run build
  if errorlevel 1 exit /b 1
)
start "MaterialLab local server" cmd /c "node scripts\serve-local.js"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:4173/"
endlocal
