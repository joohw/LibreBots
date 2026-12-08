@echo off
echo Building echo runtime for Windows...
echo.

cd %~dp0\..\runtimes\echo

echo Installing dependencies...
call npm install
if errorlevel 1 (
    echo Failed to install dependencies
    exit /b 1
)

echo Building TypeScript...
call npm run build
if errorlevel 1 (
    echo Failed to build
    exit /b 1
)

echo Building Docker image...
docker build -t multi-agent/echo-runtime:latest .
if errorlevel 1 (
    echo Failed to build Docker image
    exit /b 1
)

echo.
echo Echo runtime built successfully!
echo.
