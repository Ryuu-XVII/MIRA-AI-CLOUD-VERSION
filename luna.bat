@echo off
title LUNA Core Console — Flutter Desktop Launcher
echo ========================================
echo  LUNA Core - System Startup (Flutter Native)
echo ========================================
echo.

REM Step 1: Check .env configuration (Optional)
echo [1/3] Checking .env configuration...
set CLOUD_MODE=0

if not exist ".env" (
    echo [INFO] .env file is missing. Launching LUNA in Cloud Sync Mode.
    set CLOUD_MODE=1
) else (
    REM Load .env values
    for /f "usebackq tokens=1,2 delims==" %%a in (`findstr /v "^#" .env`) do (
        set %%a=%%b
    )
)

if "%GEMINI_API_KEY%"=="" (
    echo [INFO] No local API keys found in .env. Launching LUNA in Cloud Sync Mode.
    set CLOUD_MODE=1
)

if "%CLOUD_MODE%"=="0" (
    echo [OK] Loaded local API Keys from .env
)

REM Step 2: Locate Flutter SDK
echo [2/3] Checking Flutter SDK...
set FLUTTER_PATH=C:\Users\adnaa\flutter\bin\flutter.bat

if not exist "%FLUTTER_PATH%" (
    REM Try global PATH fallback
    where flutter >nul 2>&1
    if %errorlevel% equ 0 (
        set FLUTTER_PATH=flutter
        echo [OK] Using global Flutter SDK from PATH
    ) else (
        echo [!!] Flutter SDK not found!
        echo Expected Flutter SDK at: C:\Users\adnaa\flutter
        echo Please ensure it is extracted and moved there.
        pause
        exit /b
    )
) else (
    echo [OK] Found Flutter SDK at: %FLUTTER_PATH%
)

echo.
REM Step 3: Run the Flutter app natively on Windows
echo [3/3] Launching Native LUNA Core Console...
echo.
cd flutter_app

if "%CLOUD_MODE%"=="1" (
    echo [INFO] Running in CLOUD SYNC MODE
    "%FLUTTER_PATH%" run -d windows
) else (
    echo [INFO] Running in LOCAL KEYS MODE
    "%FLUTTER_PATH%" run -d windows ^
      --dart-define=GEMINI_API_KEY=%GEMINI_API_KEY% ^
      --dart-define=ELEVENLABS_API_KEY=%ELEVENLABS_API_KEY% ^
      --dart-define=ELEVENLABS_VOICE_ID=%ELEVENLABS_VOICE_ID%
)
