@echo off
title Ignis
cd /d "%~dp0"
call "%~dp0ambiente.cmd"
if not exist "node_modules\.bin\electron-vite.cmd" (
  echo Primeira vez: instalando dependencias no pendrive. Isso leva alguns minutos...
  call npm install || (echo Falhou a instalacao. & pause & exit /b 1)
)
call npm run dev
