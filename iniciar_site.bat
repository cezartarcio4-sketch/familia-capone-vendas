@echo off
title Servidor Local - Cosa Nostra
echo ===================================================
echo             SINDICATO COSA NOSTRA
echo ===================================================
echo.
echo [*] Iniciando o servidor local na porta 8080...
echo [*] Abrindo o painel da mafia no seu navegador...
echo.
echo [!] Para fechar o site, basta fechar esta janela do terminal.
echo.
echo ===================================================

:: Abre o navegador padrao no localhost
start http://localhost:8080

:: Inicia o servidor Python
python -m http.server 8080

pause
