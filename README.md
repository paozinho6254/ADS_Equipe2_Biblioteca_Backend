# UniBiblio — Sistema de Gestão de Biblioteca Universitária

Aplicação web em camadas para controle de acervo físico, exemplares, reservas, empréstimos, devoluções com emissão de comprovante em PDF, cálculo automático de multas e relatórios gerenciais.

## Tecnologias Utilizadas

- **Backend:** Java 21, Jakarta Servlet API 6.0, JDBC puro, Jackson Databind
- **Frontend:** HTML5, CSS3 e JavaScript (Fetch API)
- **Banco de Dados:** MySQL 8.0+
- **Servidor de Aplicação:** Apache Tomcat 10.1 ou 11
- **Build:** Apache Maven 

---

## Pré-requisitos

Antes de iniciar, certifique-se de ter instalado na máquina:

1. **JDK 21** (`java -version`)
2. **MySQL Server 8.0+** ativo (`sudo systemctl status mysql`)
3. **Apache Tomcat 10.1 ou 11** *(obrigatório devido ao namespace `jakarta.servlet`; versões 9 ou inferiores não são compatíveis)*

---

## 1. Configuração do Banco de Dados (MySQL)

Localize os scripts SQL do projeto e execute o `schema.sql` (estrutura das tabelas) seguido do `seed.sql` (massa de dados inicial):

```bash
# Confira o caminho exato dos arquivos .sql, se necessário
find docs -name "*.sql"

# Crie o banco/tabelas e popule os dados de teste
mysql -u root -p < docs/database/schema.sql
mysql -u root -p < docs/database/seed.sql
```

### Credenciais de Conexão com o Banco

Por padrão, a classe `config.ConnectionFactory` utiliza:
- **URL:** `jdbc:mysql://localhost:3306/unibiblio?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
- **Usuário:** `root`
*Aqui lembre de mudar a senha para a configurada da máquina, vá em config/ConnectionFactory.java*
- **Senha:** `SUA_SENHA_MYSQL`

Caso utilize outra senha ou usuário no MySQL local, defina as variáveis de ambiente antes de iniciar o Tomcat (ou crie um arquivo `src/main/resources/db.properties` com `db.url`, `db.user` e `db.password`):

```bash
export DB_URL="jdbc:mysql://localhost:3306/unibiblio?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
export DB_USER="root"
export DB_PASSWORD="sua_senha_mysql"
```

---

## 2. Compilação e Empacotamento (Maven)

Na raiz do projeto (onde está o `pom.xml`), gere o pacote `unibiblio.war`:

```bash
chmod +x mvnw
./mvnw clean package
```

Ao concluir com `BUILD SUCCESS`, o arquivo será gerado em `target/unibiblio.war`.

---

## 3. Implantação e Execução no Tomcat

Copie o `.war` gerado para a pasta `webapps/` da sua instalação do Tomcat e inicie o servidor:

```bash
# Substitua /caminho/do/tomcat pelo diretório do seu Tomcat 10.1/11
rm -rf /caminho/do/tomcat/webapps/unibiblio /caminho/do/tomcat/webapps/unibiblio.war
cp target/unibiblio.war /caminho/do/tomcat/webapps/

# Inicia o servidor exibindo os logs no terminal
/caminho/do/tomcat/bin/catalina.sh run
```

---

## 4. Acesso e Usuários de Teste

Com o Tomcat em execução, acesse no navegador:

- **URL de Login:** `http://localhost:8080/unibiblio/inicio.html`

Utilize uma das contas pré-cadastradas pelo `seed.sql`:

| Perfil | E-mail | Senha | Cenário Pré-configurado |
| :--- | :--- | :--- | :--- |
| **Administrador** | `admin@unibiblio.edu.br` | `admin123` | Acesso gerencial e relatório de atrasos |
| **Bibliotecário** | `bibliotecario@unibiblio.edu.br` | `bibli123` | Gestão de acervo, empréstimos, devoluções e multas |
| **Aluno (Regular)** | `maria.silva@aluno.edu.br` | `aluno123` | Sem pendências; apto para novos empréstimos |
| **Aluno (Inadimplente)** | `joao.santos@aluno.edu.br` | `aluno123` | Possui exemplar `EX-0003` em atraso (testa bloqueio de inadimplência) |