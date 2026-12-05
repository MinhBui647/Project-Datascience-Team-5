@echo off
setlocal
chcp 65001 >nul
set "PYTHONIOENCODING=utf-8"
set "PYTHONUNBUFFERED=1"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_crawlers.ps1" %*
set "crawler_exit=%ERRORLEVEL%"
if not "%crawler_exit%"=="0" (
    echo.
    echo [!] Crawler ket thuc voi ma loi %crawler_exit%.
) else (
    echo.
    echo [OK] Crawler hoan tat thanh cong.
)
if not defined CRAWLER_NO_PAUSE pause
exit /b %crawler_exit%
