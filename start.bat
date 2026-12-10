@echo off
chcp 65001 >nul
setlocal EnableExtensions

:: ============================================================================
:: UniBiblio - Script de inicialização para Windows (CMD / PowerShell)
:: Equivalente ao start.sh (Linux)
:: ============================================================================

:: Diretório padrão do Apache Tomcat 10.1/11 (ajuste se necessário)
set "DEFAULT_TOMCAT_DIR=C:\apache-tomcat-10.1.60"
set "URL=http://localhost:8080/unibiblio/inicio.html"

:: Prioriza TOMCAT_DIR, depois CATALINA_HOME e por fim o caminho padrão
if not defined TOMCAT_DIR if defined CATALINA_HOME set "TOMCAT_DIR=%CATALINA_HOME%"
if not defined TOMCAT_DIR set "TOMCAT_DIR=%DEFAULT_TOMCAT_DIR%"
set "TOMCAT_DIR=%TOMCAT_DIR:"=%"
if not defined TOMCAT_DIR set "TOMCAT_DIR=%DEFAULT_TOMCAT_DIR%"
if "%TOMCAT_DIR:~-1%"=="\" set "TOMCAT_DIR=%TOMCAT_DIR:~0,-1%"

if not exist "%TOMCAT_DIR%\bin\catalina.bat" (
    echo.
    echo [ERRO] Diretório do Apache Tomcat não encontrado ou inválido:
    echo        "%TOMCAT_DIR%"
    echo.
    echo        O arquivo esperado "%TOMCAT_DIR%\bin\catalina.bat" não existe.
    echo        Ajuste DEFAULT_TOMCAT_DIR no topo do arquivo start.bat ou defina
    echo        a variável de ambiente TOMCAT_DIR ou CATALINA_HOME com o caminho correto.
    echo.
    exit /b 1
)

cd /d "%~dp0"

if not defined DB_URL if not exist "src\main\resources\db.properties" (
    echo.
    echo [AVISO] A variável de ambiente DB_URL não está definida e o arquivo
    echo         "src\main\resources\db.properties" não foi encontrado.
    echo         Caso não tenha configurado o banco no Tomcat, defina DB_URL, DB_USER e DB_PASSWORD
    echo         ou crie "src\main\resources\db.properties" antes de acessar o sistema.
    echo.
)

echo [1/4] Compilando e empacotando o projeto via Maven...
if exist "mvnw.cmd" (
    call mvnw.cmd clean package
) else (
    where mvn >nul 2>&1
    if errorlevel 1 (
        echo [ERRO] Comando "mvn" não encontrado no PATH e "mvnw.cmd" não existe na raiz do projeto.
        echo        Instale o Apache Maven e adicione-o ao PATH do Windows antes de continuar.
        exit /b 1
    )
    call mvn clean package
)
if errorlevel 1 (
    echo [ERRO] Falha na compilação Maven. Verifique os logs acima.
    exit /b 1
)

if not exist "target\unibiblio.war" (
    echo [ERRO] O pacote "target\unibiblio.war" não foi encontrado após o build.
    exit /b 1
)

echo [2/4] Removendo deploy anterior e copiando unibiblio.war para "%TOMCAT_DIR%\webapps\"...
if exist "%TOMCAT_DIR%\webapps\unibiblio" (
    rmdir /s /q "%TOMCAT_DIR%\webapps\unibiblio"
)
if exist "%TOMCAT_DIR%\webapps\unibiblio.war" (
    del /f /q "%TOMCAT_DIR%\webapps\unibiblio.war"
)
copy /y "target\unibiblio.war" "%TOMCAT_DIR%\webapps\" >nul
if errorlevel 1 (
    echo [ERRO] Não foi possível copiar "target\unibiblio.war" para "%TOMCAT_DIR%\webapps\".
    exit /b 1
)

echo [3/4] Iniciando verificador em segundo plano para abrir "%URL%"...
where powershell >nul 2>&1
if errorlevel 1 (
    echo [AVISO] PowerShell não encontrado; acesse manualmente %URL% após o Tomcat iniciar.
    goto :iniciar_tomcat
)
start "" /b powershell -NoProfile -ExecutionPolicy Bypass -Command "$u='%URL%'; for($i=0; $i -lt 120; $i++){ try { $null = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop; Start-Process $u; break } catch {} Start-Sleep -Seconds 1 }"

:iniciar_tomcat
echo [4/4] Iniciando Apache Tomcat - pressione Ctrl+C para encerrar...
call "%TOMCAT_DIR%\bin\catalina.bat" run
