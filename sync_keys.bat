@echo off
title LUNA AI - Cloud Sync Setup Tool
echo ==================================================
echo  Starting LUNA AI Cloud Sync Setup...
echo ==================================================
echo.
cd flutter_app
C:\Users\adnaa\flutter\bin\dart.bat run bin/sync_env.dart
cd ..
pause
