@echo off
title NexaSales - Sistema Profissional de Gestao de Vendas
cd /d "%~dp0"
echo Iniciando servidor NexaSales em http://localhost:5500 ...
start "" "http://localhost:5500"
npm start
pause
