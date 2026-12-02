@echo off
rem Starts The Grand Quiz with phone play: a small local server (Windows PowerShell, nothing to install) that
rem opens the game in your browser and lets phones on the same Wi-Fi join. Close the server window to stop it.
rem To play without phones, open index.html directly instead.
start "The Grand Quiz server" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\server.ps1"
