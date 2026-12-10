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
2. **MySQL Server 8.0+** ativo:
   - **Windows (CMD/PowerShell):** verifique nos *Serviços do Windows* (`services.msc`) ou execute `sc query MySQL80` (CMD) / `Get-Service *mysql*` (PowerShell).
   - **Linux:** `sudo systemctl status mysql`
3. **Apache Tomcat 10.1 ou 11** *(obrigatório devido ao namespace `jakarta.servlet`; versões 9 ou inferiores não são compatíveis)*
4. **Apache Maven** (`mvn -version`) configurado no `PATH` do sistema

---

## 1. Configuração do Banco de Dados (MySQL)

> **Obrigatório:** antes de iniciar a aplicação pela primeira vez, você **deve criar o banco de dados `unibiblio` e populá-lo** utilizando exatamente os scripts da pasta `docs/database/`:
> - [`docs/database/schema.sql`](docs/database/schema.sql): cria o banco `unibiblio`, tabelas, chaves estrangeiras e índices.
> - [`docs/database/seed.sql`](docs/database/seed.sql): insere os usuários de teste, livros, exemplares e empréstimo de exemplo.

Execute os scripts na ordem abaixo conforme o seu sistema operacional e terminal:

### Windows (CMD)

```bat
mysql -u root -p --default-character-set=utf8mb4 < docs\database\schema.sql
mysql -u root -p --default-character-set=utf8mb4 < docs\database\seed.sql
```

### Windows (PowerShell)

*(No PowerShell o operador `<` é reservado; utilize `Get-Content` com pipe ou `cmd /c`)*:

```powershell
Get-Content -Encoding UTF8 -Raw docs\database\schema.sql | mysql -u root -p --default-character-set=utf8mb4
Get-Content -Encoding UTF8 -Raw docs\database\seed.sql | mysql -u root -p --default-character-set=utf8mb4
```

### Linux (Bash)

```bash
# Confira o caminho exato dos arquivos .sql, se necessário
find docs -name "*.sql"

# Crie o banco/tabelas e popule os dados de teste
mysql -u root -p --default-character-set=utf8mb4 < docs/database/schema.sql
mysql -u root -p --default-character-set=utf8mb4 < docs/database/seed.sql
```

### Credenciais de Conexão com o Banco

A classe [`src/main/java/config/ConnectionFactory.java`](src/main/java/config/ConnectionFactory.java) centraliza a criação do `DataSource` MySQL, dando precedência às variáveis de ambiente (`DB_URL`, `DB_USER`, `DB_PASSWORD`) e utilizando como fallback o arquivo `src/main/resources/db.properties` (`db.url`, `db.user`, `db.password`).

Valores típicos para ambiente local:
- **URL (`DB_URL`):** `jdbc:mysql://localhost:3306/unibiblio?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
- **Usuário (`DB_USER`):** `root`
- **Senha (`DB_PASSWORD`):** `SUA_SENHA_MYSQL` *(ajuste para a senha configurada no seu MySQL local; caso deseje consultar ou alterar a resolução de conexão, verifique `src/main/java/config/ConnectionFactory.java`)*

Configure **uma** das duas opções antes de iniciar o Tomcat:

1. **Via variáveis de ambiente no terminal (recomendado):**

   - **Windows (CMD):**
     ```bat
     set "DB_URL=jdbc:mysql://localhost:3306/unibiblio?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
     set "DB_USER=root"
     set "DB_PASSWORD=sua_senha_mysql"
     ```
   - **Windows (PowerShell):**
     ```powershell
     $env:DB_URL = "jdbc:mysql://localhost:3306/unibiblio?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
     $env:DB_USER = "root"
     $env:DB_PASSWORD = "sua_senha_mysql"
     ```
   - **Linux (Bash):**
     ```bash
     export DB_URL="jdbc:mysql://localhost:3306/unibiblio?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
     export DB_USER="root"
     export DB_PASSWORD="sua_senha_mysql"
     ```

2. **Ou via arquivo `src/main/resources/db.properties`** *(ignorado pelo Git)*:
   ```properties
   db.url=jdbc:mysql://localhost:3306/unibiblio?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC
   db.user=root
   db.password=sua_senha_mysql
   ```

---

## 2. Execução Rápida pelo Terminal (`start.bat` / `start.sh`)

A raiz do projeto possui scripts prontos que compilam o projeto via Maven (`clean package`), removem o deploy anterior do Tomcat, copiam `target/unibiblio.war` para `webapps/`, aguardam a aplicação responder e abrem automaticamente o navegador em `http://localhost:8080/unibiblio/inicio.html`.

### Windows

O script `start.bat` utiliza a variável de ambiente `TOMCAT_DIR` (ou `CATALINA_HOME`), caso definida; se nenhuma estiver configurada, utiliza por padrão `C:\apache-tomcat-10.1.60` (editável no topo de `start.bat`).

- **No CMD:**
  ```bat
  :: Opcional: defina apenas se o Tomcat estiver em outro diretório
  set "TOMCAT_DIR=C:\caminho\do\apache-tomcat-10.1"
  start.bat
  ```

- **No PowerShell:**
  ```powershell
  # Opcional: defina apenas se o Tomcat estiver em outro diretório
  $env:TOMCAT_DIR = "C:\caminho\do\apache-tomcat-10.1"
  .\start.bat
  ```

### Linux

Ajuste `TOMCAT_DIR` no arquivo `start.sh` se necessário e execute:

```bash
chmod +x start.sh
./start.sh
```

---

## 3. Compilação e Implantação Manual (Alternativa)

Caso prefira executar cada etapa manualmente sem os scripts de inicialização:

### Passo 1 — Compilar e empacotar (`target/unibiblio.war`)

Na raiz do projeto (onde está o `pom.xml`), execute:

```bash
mvn clean package
```

*(Caso utilize Maven Wrapper em um ambiente que contenha `mvnw`/`mvnw.cmd`, use `./mvnw clean package` no Linux ou `mvnw.cmd clean package` no Windows.)*

Ao concluir com `BUILD SUCCESS`, o pacote será gerado em `target/unibiblio.war`.

### Passo 2 — Implantar e iniciar o Tomcat

- **Windows (CMD):**
  ```bat
  :: Substitua C:\caminho\do\tomcat pelo diretório do seu Tomcat 10.1/11
  rmdir /s /q C:\caminho\do\tomcat\webapps\unibiblio 2>nul
  del /f /q C:\caminho\do\tomcat\webapps\unibiblio.war 2>nul
  copy /y target\unibiblio.war C:\caminho\do\tomcat\webapps\

  :: Inicia o servidor exibindo os logs no terminal
  C:\caminho\do\tomcat\bin\catalina.bat run
  ```

- **Windows (PowerShell):**
  ```powershell
  $TOMCAT = "C:\caminho\do\tomcat"
  Remove-Item "$TOMCAT\webapps\unibiblio", "$TOMCAT\webapps\unibiblio.war" -Recurse -Force -ErrorAction SilentlyContinue
  Copy-Item target\unibiblio.war "$TOMCAT\webapps\"

  & "$TOMCAT\bin\catalina.bat" run
  ```

- **Linux (Bash):**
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

---

## Relatório de Design Patterns Aplicados

A arquitetura do backend do UniBiblio (`src/main/java`) é organizada em camadas (`servlet` → `service` → `dao` → `model` + `config`) e aplica padrões de projeto consolidados para garantir baixo acoplamento, atomicidade nas operações de banco de dados e padronização da API REST.

### 1. DAO (Data Access Object)

- **Categoria:** Padrão Arquitetural de Persistência (*Core J2EE Patterns*).
- **Implementação no UniBiblio (`src/main/java/dao/`):**
  - [`EmprestimoDAO`](src/main/java/dao/EmprestimoDAO.java)
  - [`UsuarioDAO`](src/main/java/dao/UsuarioDAO.java)
  - [`ExemplarDAO`](src/main/java/dao/ExemplarDAO.java)
  - [`ReservaDAO`](src/main/java/dao/ReservaDAO.java)
  - [`MultaDAO`](src/main/java/dao/MultaDAO.java)
  - *(além de [`LivroDAO`](src/main/java/dao/LivroDAO.java) e [`PagamentoDAO`](src/main/java/dao/PagamentoDAO.java))*
- **Funcionamento no código-fonte:**
  - Todo SQL (`PreparedStatement`), execução de queries e conversão de `ResultSet` para objetos de domínio do pacote `model` ficam restritos às classes DAO, mantendo as camadas `service` e `servlet` completamente livres de SQL e acoplamento com colunas do banco.
  - Em `EmprestimoDAO`, consultas baseadas em `BASE_SELECT` (com `INNER JOIN` entre `emprestimos`, `usuarios`, `exemplares` e `livros`) são convertidas pelo método `mapearEmprestimo(ResultSet rs)` no grafo completo `Emprestimo` → `Aluno` + `Exemplar` → `Livro`, expondo operações expressivas como `buscarAtivoPorExemplar`, `buscarAtivosPorAluno`, `buscarAtrasados` e `inserir(Connection, Emprestimo)`.
  - Em `UsuarioDAO`, `mapearUsuario(ResultSet rs)` encapsula o mapeamento polimórfico (*Single Table Inheritance*) da tabela `usuarios`, instanciando `Aluno`, `Bibliotecario` ou `Administrador` conforme o `enum Perfil`.
  - Em `ExemplarDAO`, operações específicas de concorrência como `reservarParaEmprestimo(Connection, String)` encapsulam o `UPDATE` condicional (`WHERE codigo_barras = ? AND status IN ('DISPONIVEL', 'RESERVADO')`), enquanto `ReservaDAO` (`buscarProximaAtivaPorLivro`, `mapearReserva`) e `MultaDAO` (`existePendentePorAluno`, `buscarPorEmprestimoId`, `listarTodas`) isolam fila de reservas e registros financeiros.
- **Benefícios arquiteturais:**
  - Separação clara entre persistência e regra de negócio.
  - Facilidade de manutenção de queries e suporte a testes unitários das classes de serviço via injeção de dependência nos construtores dos DAOs.

### 2. Facade (GoF — Estrutural)

- **Categoria:** Padrão Estrutural (*Gang of Four*).
- **Implementação no UniBiblio (`src/main/java/service/`):**
  - Principalmente [`EmprestimoService`](src/main/java/service/EmprestimoService.java), atuando como fachada para [`EmprestimoServlet`](src/main/java/servlet/EmprestimoServlet.java) e [`ReservaService`](src/main/java/service/ReservaService.java) (complementada por `AcervoService`, `AuthService` e `FinanceiroService`).
- **Funcionamento no código-fonte:**
  - Os Servlets não precisam conhecer nem coordenar diretamente múltiplos DAOs, controle transacional ou serviços auxiliares; uma única chamada de alto nível na fachada executa todo o fluxo de negócio:
  - **`EmprestimoService.registrarEmprestimo(int alunoId, String codigoBarras)`:** unifica em uma operação simples para o `EmprestimoServlet` a busca do aluno (`UsuarioDAO.buscarAlunoPorId`), a validação de inadimplência (`validarInadimplencia`, consultando `MultaDAO` e `EmprestimoDAO`), a busca do exemplar (`ExemplarDAO.buscarPorCodigoBarras`) e a transação atômica que reserva o exemplar (`ExemplarDAO.reservarParaEmprestimo`) e grava o novo `Emprestimo` (`EmprestimoDAO.inserir`).
  - **`EmprestimoService.registrarDevolucao(String codigoBarras)`:** abstrai um subsistema complexo composto por 5 DAOs e 2 serviços auxiliares atrás de uma única interface que devolve `ComprovanteDevolucao`. Internamente, localiza o empréstimo ativo (`EmprestimoDAO.buscarAtivoPorExemplar`), executa em transação a baixa do empréstimo (`EmprestimoDAO.atualizar`), gera multa se houver atraso via `FinanceiroService.gerarMulta`, percorre a fila de reservas do livro (`ReservaDAO.buscarProximaAtivaPorLivro`) expirando reservas vencidas ou atendendo a próxima válida, atualiza o status do exemplar (`ExemplarDAO.atualizarStatus`) para `RESERVADO` ou `DISPONIVEL`, e consolida o comprovante e seu PDF via `ComprovantePdfService` (`gerarComprovanteDados` e `gerarPdfBytes`).
- **Benefícios arquiteturais:**
  - Reduz drasticamente o acoplamento da camada HTTP (`servlet`) aos detalhes internos de persistência e regras de negócio.
  - Garante consistência das regras de negócio (inadimplência, multas, fila de reservas e emissão de comprovante) em um ponto único e reutilizável.

### 3. Template Method / Execute Around (GoF — Comportamental)

- **Categoria:** Padrão Comportamental (*Gang of Four* / idiomático em Java com interfaces funcionais).
- **Implementação no UniBiblio:**
  - [`ApiServlets`](src/main/java/servlet/ApiServlets.java) (classe base abstrata herdada por `AuthServlet`, `LivroServlet`, `ExemplarServlet`, `ReservaServlet`, `EmprestimoServlet` e `MultaServlet`).
  - [`TransactionManager`](src/main/java/config/TransactionManager.java) (utilizado por toda a camada `service`).
- **Funcionamento no código-fonte:**
  - **Em `ApiServlets`:** estende `HttpServlet` definindo o fluxo padronizado do ciclo de vida das requisições REST para todos os Servlets concretos. O método `exigirAutenticado(HttpServletRequest, HttpServletResponse, Perfil...)` padroniza a checagem de sessão (`SESSION_USER_KEY`) e autorização por perfil (`401`/`403`), enquanto `executar(HttpServletResponse, AcaoHttp)` recebe o passo variável via interface funcional `@FunctionalInterface AcaoHttp` (*Execute Around*) e aplica o algoritmo fixo de tratamento de exceções e mapeamento de status HTTP (`IllegalArgumentException` → `400`, `IllegalStateException` → `409`, `SecurityException` → `403`, `Exception` → `500` com log via `registrarErroInterno`), apoiado pelos utilitários comuns `lerJson`, `enviarJson`, `enviarPdf` e `enviarErro`.
  - **Em `TransactionManager`:** os métodos `executarEmTransacao(TrabalhoTransacional<T>)` e `executarSemRetorno(TrabalhoSemRetorno)` encapsulam o algoritmo invariável de transação JDBC: obtém a conexão via `ConnectionFactory.getConnection()` em `try-with-resources`, salva `autoCommitOriginal`, define `conn.setAutoCommit(false)`, invoca o callback `trabalho.executar(conn)`, executa `conn.commit()` no sucesso ou `fazerRollbackSeguro(conn, ex)` em qualquer falha, e restaura o estado original em `finally` via `restaurarAutoCommitSeguro(conn, autoCommitOriginal)`.
- **Benefícios arquiteturais:**
  - Elimina duplicação de boilerplate HTTP (`try/catch`, serialização Jackson com suporte a `LocalDate`, cabeçalhos e validação de sessão) em todos os Servlets e de gerenciamento manual de `commit`/`rollback`/`close` em todos os serviços.
  - Assegura comportamento uniforme de erros na API REST e integridade transacional ACID em todas as operações críticas de escrita.
