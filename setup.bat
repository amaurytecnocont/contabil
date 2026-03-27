@echo off
echo Instalando dependencias do sistema...
npm install

echo Verificando instalacao do Python...
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo Python nao encontrado. Por favor, instale o Python 3.x manualmente.
    echo Tentando baixar instalador...
    powershell -Command "Invoke-WebRequest https://www.python.org/ftp/python/3.11.4/python-3.11.4-amd64.exe -OutFile python_installer.exe"
    echo Instalador baixado como python_installer.exe. Execute-o para continuar.
) else (
    echo Python ja esta instalado.
)

echo Setup concluido!
pause
