@echo off
setlocal
cd /d "%~dp0.."
python dashboard\start_dashboard.py %*
if errorlevel 1 (
  echo.
  echo [LOI] Khong the khoi dong EPL Forecast Lab. Kiem tra Python va Node.js (>= 20).
  pause
)
