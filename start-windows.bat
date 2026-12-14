@echo off
rem Double-click to start RTI Compare. Close this window to stop.
cd /d "%~dp0"
where python >nul 2>nul && (python server.py & goto :eof)
where py >nul 2>nul && (py server.py & goto :eof)
echo Python was not found. Install Python from https://www.python.org/downloads/
pause
