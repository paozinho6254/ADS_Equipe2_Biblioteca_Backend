-- =============================================================================
-- UniBiblio — DDL MySQL 8.0
-- Alinhado com ConnectionFactory, DAOs JDBC, CoreDomain, FinancialContext e RNs
-- =============================================================================

-- caso necessário
-- DROP DATABASE IF EXISTS unibiblio;

CREATE DATABASE IF NOT EXISTS unibiblio
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE unibiblio;

-- -----------------------------------------------------------------------------
-- Herança de Usuario (Aluno, Bibliotecario, Administrador) via Single Table
-- Inheritance (tabela única discriminada por `perfil`).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
    id INT NOT NULL AUTO_INCREMENT,
    nome VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL,
    senha_hash VARCHAR(255) NOT NULL,
    perfil ENUM('ALUNO', 'BIBLIOTECARIO', 'ADMINISTRADOR') NOT NULL,
    matricula VARCHAR(30) NULL,
    curso VARCHAR(120) NULL,
    endereco VARCHAR(255) NULL,
    CONSTRAINT pk_usuarios PRIMARY KEY (id),
    CONSTRAINT uk_usuarios_email UNIQUE (email),
    CONSTRAINT uk_usuarios_matricula UNIQUE (matricula),
    CONSTRAINT chk_usuarios_aluno_obrigatorios CHECK (
        perfil <> 'ALUNO'
        OR (matricula IS NOT NULL AND curso IS NOT NULL AND endereco IS NOT NULL)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Catálogo de Livros (RN03)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS livros (
    id INT NOT NULL AUTO_INCREMENT,
    titulo VARCHAR(200) NOT NULL,
    isbn VARCHAR(20) NOT NULL,
    autor_principal VARCHAR(150) NOT NULL,
    ano_publicacao INT NOT NULL,
    CONSTRAINT pk_livros PRIMARY KEY (id),
    CONSTRAINT uk_livros_isbn UNIQUE (isbn)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Exemplares Físicos (RN04) — chave natural `codigo_barras`
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS exemplares (
    codigo_barras VARCHAR(50) NOT NULL,
    livro_id INT NOT NULL,
    status ENUM('DISPONIVEL', 'RESERVADO', 'EMPRESTADO', 'DANIFICADO', 'PERDIDO')
        NOT NULL DEFAULT 'DISPONIVEL',
    CONSTRAINT pk_exemplares PRIMARY KEY (codigo_barras),
    CONSTRAINT fk_exemplares_livro FOREIGN KEY (livro_id)
        REFERENCES livros (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Reservas de Livros (RN05, RN06)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservas (
    id INT NOT NULL AUTO_INCREMENT,
    data_reserva DATE NOT NULL,
    data_expiracao DATE NOT NULL,
    status ENUM('ATIVA', 'ATENDIDA', 'EXPIRADA', 'CANCELADA')
        NOT NULL DEFAULT 'ATIVA',
    aluno_id INT NOT NULL,
    livro_id INT NOT NULL,
    CONSTRAINT pk_reservas PRIMARY KEY (id),
    CONSTRAINT fk_reservas_aluno FOREIGN KEY (aluno_id)
        REFERENCES usuarios (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT fk_reservas_livro FOREIGN KEY (livro_id)
        REFERENCES livros (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Empréstimos de Exemplares (RN07, RN08, RN09)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS emprestimos (
    id INT NOT NULL AUTO_INCREMENT,
    data_inicio DATE NOT NULL,
    data_prevista DATE NOT NULL,
    data_devolucao DATE NULL,
    status ENUM('ATIVO', 'DEVOLVIDO_NO_PRAZO', 'DEVOLVIDO_COM_ATRASO')
        NOT NULL DEFAULT 'ATIVO',
    aluno_id INT NOT NULL,
    codigo_barras VARCHAR(50) NOT NULL,
    CONSTRAINT pk_emprestimos PRIMARY KEY (id),
    CONSTRAINT fk_emprestimos_aluno FOREIGN KEY (aluno_id)
        REFERENCES usuarios (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,
    CONSTRAINT fk_emprestimos_exemplar FOREIGN KEY (codigo_barras)
        REFERENCES exemplares (codigo_barras)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Multas por Atraso (RN11) — 0..1 por Empréstimo
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS multas (
    id INT NOT NULL AUTO_INCREMENT,
    emprestimo_id INT NULL,
    dias_atraso INT NOT NULL,
    valor DECIMAL(10, 2) NOT NULL,
    status ENUM('PENDENTE', 'PAGA')
        NOT NULL DEFAULT 'PENDENTE',
    CONSTRAINT pk_multas PRIMARY KEY (id),
    CONSTRAINT uk_multas_emprestimo UNIQUE (emprestimo_id),
    CONSTRAINT fk_multas_emprestimo FOREIGN KEY (emprestimo_id)
        REFERENCES emprestimos (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Pagamentos de Multas (RN12) — 0..1 por Multa
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pagamentos (
    id INT NOT NULL AUTO_INCREMENT,
    multa_id INT NOT NULL,
    valor_pago DECIMAL(10, 2) NOT NULL,
    data_pagamento DATE NOT NULL,
    modalidade ENUM('PIX', 'DINHEIRO') NOT NULL,
    CONSTRAINT pk_pagamentos PRIMARY KEY (id),
    CONSTRAINT uk_pagamentos_multa UNIQUE (multa_id),
    CONSTRAINT fk_pagamentos_multa FOREIGN KEY (multa_id)
        REFERENCES multas (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Índices auxiliares para consultas frequentes dos DAOs
-- -----------------------------------------------------------------------------
CREATE INDEX idx_exemplares_livro_status ON exemplares (livro_id, status);
CREATE INDEX idx_reservas_livro_status_fila ON reservas (livro_id, status, data_reserva, id);
CREATE INDEX idx_reservas_aluno_livro_status ON reservas (aluno_id, livro_id, status);
CREATE INDEX idx_emprestimos_aluno_status ON emprestimos (aluno_id, status);
CREATE INDEX idx_emprestimos_exemplar_status ON emprestimos (codigo_barras, status);
CREATE INDEX idx_emprestimos_status_prevista ON emprestimos (status, data_prevista);
