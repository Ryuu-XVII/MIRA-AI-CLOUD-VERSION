@echo off
REM MIRA Core Flutter Launcher
REM Runs the Flutter Windows app with API keys from .env

REM Load .env values
for /f "tokens=1,2 delims==" %%a in ('findstr /v "^#" ..\.env') do set %%a=%%b

REM Launch Flutter
flutter run -d windows ^
  --dart-define=GEMINI_API_KEY=%GEMINI_API_KEY% ^
  --dart-define=ELEVENLABS_API_KEY=%ELEVENLABS_API_KEY% ^
  --dart-define=ELEVENLABS_VOICE_ID=%ELEVENLABS_VOICE_ID%
