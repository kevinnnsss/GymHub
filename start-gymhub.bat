@echo off
chcp 65001 >nul
title GymHub Launcher

echo ==========================================
echo   Dang khoi dong du an GymHub...
echo ==========================================
echo.

if exist "%LOCALAPPDATA%\Microsoft\dotnet\dotnet.exe" set "PATH=%LOCALAPPDATA%\Microsoft\dotnet;%PATH%"
set "GYMHUB_REDIS=%LOCALAPPDATA%\GymHub\Redis\Redis-8.12.2-Windows-x64-msys2"
if exist "%GYMHUB_REDIS%\redis-server.exe" (
    "%GYMHUB_REDIS%\redis-cli.exe" -h 127.0.0.1 -p 6379 ping 2>nul | findstr /x PONG >nul
    if errorlevel 1 start "GymHub Redis" /min /D "%GYMHUB_REDIS%" "%GYMHUB_REDIS%\redis-server.exe" --bind 127.0.0.1 --port 6379 --protected-mode yes
) else (
    where docker >nul 2>&1
    if not errorlevel 1 docker compose -f "%~dp0docker-compose.yml" up -d redis
)
echo [1/2] Khoi dong Backend API (http://localhost:8080)...
start "GymHub Backend (API :8080)" /D "%~dp0gymhub-api" cmd /k "dotnet run --project GymHub.API"

echo [2/2] Khoi dong Frontend Web (http://localhost:5173)...
start "GymHub Frontend (Web :5173)" /D "%~dp0gymhub-web" cmd /k "npm run dev"

echo.
echo Dang cho server khoi dong (5 giay)...
timeout /t 5 /nobreak >nul

echo Dang mo trinh duyet tai http://localhost:5173 ...
start "" "http://localhost:5173"

echo.
echo Hoan tat! De tat du an, chi can dong 2 cua so Backend va Frontend.
timeout /t 3 /nobreak >nul
