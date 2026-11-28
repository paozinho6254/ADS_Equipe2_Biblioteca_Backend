-- =============================================================================
-- UniBiblio — Massa de Dados Inicial (Seed)
-- Credenciais de teste (hashes SHA-256 compatíveis com Usuario.gerarHash):
--   admin@unibiblio.edu.br          -> senha: admin123
--   bibliotecario@unibiblio.edu.br  -> senha: bibli123
--   maria.silva@aluno.edu.br        -> senha: aluno123 (regular)
--   joao.santos@aluno.edu.br        -> senha: aluno123 (inadimplente - atraso)
-- =============================================================================

USE unibiblio;

-- Usuários (1 Administrador, 1 Bibliotecário, 2 Alunos)
INSERT INTO usuarios (id, nome, email, senha_hash, perfil, matricula, curso, endereco) VALUES
(1, 'Carlos Administrador', 'admin@unibiblio.edu.br',
 '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
 'ADMINISTRADOR', NULL, NULL, NULL),
(2, 'Ana Bibliotecária', 'bibliotecario@unibiblio.edu.br',
 'cbba1e9abd34c6c0b419589c1a483f38fc6c7913afe0268f143be4b54dfbb460',
 'BIBLIOTECARIO', NULL, NULL, NULL),
(3, 'Maria Silva', 'maria.silva@aluno.edu.br',
 'fd5675ae2e933b4070e682938203dcbb978966909cf03f3d9c4f271ad1b3107b',
 'ALUNO', '20260001', 'Ciência da Computação', 'Rua das Flores, 120 - Centro'),
(4, 'João Santos', 'joao.santos@aluno.edu.br',
 'fd5675ae2e933b4070e682938203dcbb978966909cf03f3d9c4f271ad1b3107b',
 'ALUNO', '20260002', 'Engenharia de Software', 'Av. Universitária, 450 - Campus');

-- Livros (2 títulos)
INSERT INTO livros (id, titulo, isbn, autor_principal, ano_publicacao) VALUES
(1, 'Engenharia de Software Moderna', '978-65-00-00001-1', 'Marco Tulio Valente', 2020),
(2, 'Clean Code: A Handbook of Agile Software Craftsmanship', '978-0-13-235088-4', 'Robert C. Martin', 2008);

-- Exemplares físicos
INSERT INTO exemplares (codigo_barras, livro_id, status) VALUES
('EX-0001', 1, 'DISPONIVEL'),
('EX-0002', 1, 'DISPONIVEL'),
('EX-0003', 2, 'EMPRESTADO'),
('EX-0004', 2, 'DISPONIVEL');

-- Empréstimo ativo vencido para o aluno João Santos (id=4) testar bloqueio de inadimplência (RN07 / UC9)
-- e relatório gerencial de atrasos (RN14 / UC14).
INSERT INTO emprestimos (id, data_inicio, data_prevista, data_devolucao, status, aluno_id, codigo_barras) VALUES
(1, DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_SUB(CURDATE(), INTERVAL 3 DAY), NULL, 'ATIVO', 4, 'EX-0003');

