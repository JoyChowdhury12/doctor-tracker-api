@echo off
REM Restores git history from history.bundle and pushes to GitHub, then cleans up.
cd /d "%~dp0"
git init -q -b main
git fetch -q history.bundle main
git reset -q --mixed FETCH_HEAD
git remote remove origin 2>nul
git remote add origin https://github.com/JoyChowdhury12/doctor-tracker-api.git
git push -u origin main
if errorlevel 1 (
  echo.
  echo Push failed. Fix the error above and run this file again.
  pause
  exit /b 1
)
del history.bundle
echo.
echo Done! doctor-tracker-api is on GitHub.
pause
(goto) 2>nul & del "%~f0"
