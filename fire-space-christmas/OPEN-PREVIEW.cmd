@echo off
title FIRE SPACE - Vista previa local
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo No se encontro Python en este equipo.
  echo Instala Python 3 o usa la pagina publicada en internet.
  echo.
  pause
  exit /b 1
)
python open_preview.py
if errorlevel 1 (
  echo.
  echo La vista previa se detuvo con un error. Revisa el mensaje de arriba.
  echo.
  pause
)
