@echo off
rem Opens a small window that shows how much of this PC the Treadline host uses.
start "" powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0load-monitor.ps1"
