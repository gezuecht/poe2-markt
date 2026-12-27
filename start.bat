@echo off
chcp 65001 >nul
title PoE2-Markt
cd /d "%~dp0"
set "NODE=node"
if exist "%~dp0node\node.exe" set "NODE=%~dp0node\node.exe"
if "%NODE%"=="node" where node >nul 2>nul
if errorlevel 1 (
  echo Node.js wurde nicht gefunden.
  pause
  exit /b 1
)
"%NODE%" server.mjs --oeffnen
if errorlevel 1 pause
