#!/usr/bin/env bash
set -e

TOMCAT_DIR="/home/paozinho_roru/Documentos/apache-tomcat-10.1.60"
URL="http://localhost:8080/unibiblio/inicio.html"

# 1. Gera o WAR atualizado e copia para o Tomcat
mvn clean package
rm -rf "$TOMCAT_DIR/webapps/unibiblio" "$TOMCAT_DIR/webapps/unibiblio.war"
cp target/unibiblio.war "$TOMCAT_DIR/webapps/"

# 2. Aguarda o Tomcat responder na porta 8080 e abre o navegador em segundo plano
(
  until curl -s -o /dev/null "$URL"; do
    sleep 1
  done
  xdg-open "$URL" >/dev/null 2>&1 &
) &

# 3. Inicia o Tomcat
"$TOMCAT_DIR/bin/catalina.sh" run