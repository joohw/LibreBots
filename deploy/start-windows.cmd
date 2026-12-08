@echo off
echo ========================================
echo Multi-Agent Platform - Windows Startup
echo ========================================
echo.

cd %~dp0\..

echo Checking Docker...
docker --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Docker is not running or not installed
    echo Please start Docker Desktop and try again
    pause
    exit /b 1
)

echo Docker is running
echo.

echo Building echo runtime...
call deploy\build-echo-runtime.cmd
if errorlevel 1 (
    echo Failed to build echo runtime
    pause
    exit /b 1
)

echo.
echo Starting all services...
docker compose --profile web up -d

echo.
echo Waiting for services to start (30 seconds)...
timeout /t 30 /nobreak >nul

echo.
echo Checking service status...
docker compose ps

echo.
echo ========================================
echo Platform is starting!
echo ========================================
echo.
echo Web UI: http://localhost:5173
echo API: http://localhost:3000
echo Magpie: http://localhost:3430
echo.
echo View logs: docker compose logs -f
echo Stop services: docker compose down
echo.
pause
