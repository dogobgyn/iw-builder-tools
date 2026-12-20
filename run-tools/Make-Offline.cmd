@echo off
setlocal
if "%~1"=="" (
 echo Drop an IW Run Archive JSON onto this file.
 pause
 exit /b 1
)
where py >nul 2>&1
if errorlevel 1 (
 python "%~dp0archive.py" "%~f1" --offline
) else (
 py -3 "%~dp0archive.py" "%~f1" --offline
)
pause
