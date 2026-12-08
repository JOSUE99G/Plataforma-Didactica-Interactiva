@echo off
REM ============================================================
REM  Plataforma Didactica - Laboratorio de Robotica (UCE)
REM  Doble clic para iniciar el servidor local del aula.
REM  Requiere Node.js LTS instalado una sola vez.
REM ============================================================
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo.
    echo  ERROR: no se encontro Node.js.
    echo  Instalalo una sola vez desde https://nodejs.org ^(version LTS^)
    echo  y vuelve a ejecutar este archivo.
    echo.
    pause
    exit /b 1
)

echo Iniciando la plataforma del laboratorio...
echo Los estudiantes entran en http://localhost:8080
echo ^(o con la direccion IP de la red que muestra el servidor^)
echo.

node servidor-laboratorio.js

echo.
echo El servidor se detuvo.
pause
